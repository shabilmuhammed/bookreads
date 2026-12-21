import type { SeriesVolumeInput } from '../library/service.js';
import { TtlCache, type FetchLike } from './http.js';
import { OpenLibrary, type SearchCandidate, type WorkDetails } from './openLibrary.js';
import { Wikidata } from './wikidata.js';

export interface FoundSeries {
  name: string;
  position: number | null;
  wikidataId: string | null;
  /** The full list of volumes, when Wikidata knows it. */
  volumes: SeriesVolumeInput[];
  source: 'wikidata' | 'openlibrary';
}

export interface FoundBook extends Omit<WorkDetails, 'seriesHint'> {
  wikidataId: string | null;
  series: FoundSeries | null;
}

export interface SearchResult extends SearchCandidate {
  series: FoundSeries | null;
  /** False when the series check ran out of time; adding the book checks again. */
  seriesChecked: boolean;
}

export interface Lookup {
  search(query: string, limit: number): Promise<SearchResult[]>;
  book(openLibraryId: string): Promise<FoundBook | null>;
}

export interface BookLookupOptions {
  /** How many of the top search results get a series check. */
  seriesChecksPerSearch?: number;
  /** How long a search waits for those checks before answering without them. */
  searchSeriesBudgetMs?: number;
}

export class BookLookup implements Lookup {
  private readonly searches = new TtlCache<SearchCandidate[]>(10 * 60_000);
  private readonly works = new TtlCache<WorkDetails | null>(24 * 60 * 60_000);
  private readonly seriesByWork = new TtlCache<{ wikidataId: string | null; series: FoundSeries | null }>(24 * 60 * 60_000);

  constructor(
    private readonly openLibrary: OpenLibrary,
    private readonly wikidata: Wikidata,
    private readonly opts: BookLookupOptions = {},
  ) {}

  async search(query: string, limit: number): Promise<SearchResult[]> {
    const key = `${query.toLowerCase()}|${limit}`;
    let candidates = this.searches.get(key);
    if (!candidates) {
      candidates = await this.openLibrary.search(query, limit);
      this.searches.set(key, candidates);
    }
    const checks = this.opts.seriesChecksPerSearch ?? 5;
    const budget = this.opts.searchSeriesBudgetMs ?? 4000;
    const outOfTime = Symbol('timeout');
    const deadline = new Promise<typeof outOfTime>((resolve) => setTimeout(() => resolve(outOfTime), budget).unref?.());

    return Promise.all(
      candidates.map(async (c, i) => {
        if (i >= checks) return { ...c, series: null, seriesChecked: false };
        const found = await Promise.race([this.wikidataSeries(c.openLibraryId), deadline]);
        if (found === outOfTime) return { ...c, series: null, seriesChecked: false };
        return { ...c, series: found.series, seriesChecked: true };
      }),
    );
  }

  /**
   * Everything needed to add a book: details from Open Library, and its series from Wikidata,
   * or from the series its Open Library editions name when Wikidata has none.
   */
  async book(openLibraryId: string): Promise<FoundBook | null> {
    let work = this.works.get(openLibraryId);
    if (work === undefined) {
      work = await this.openLibrary.work(openLibraryId);
      this.works.set(openLibraryId, work);
    }
    if (!work) return null;
    const { seriesHint, ...details } = work;
    const fromWikidata = await this.wikidataSeries(openLibraryId);
    const series: FoundSeries | null =
      fromWikidata.series ??
      (seriesHint
        ? { name: seriesHint.name, position: seriesHint.position, wikidataId: null, volumes: [], source: 'openlibrary' }
        : null);
    return { ...details, wikidataId: fromWikidata.wikidataId, series };
  }

  /** Wikidata's answer for one work. A failed lookup counts as "no series" and is not cached. */
  private async wikidataSeries(openLibraryId: string): Promise<{ wikidataId: string | null; series: FoundSeries | null }> {
    const cached = this.seriesByWork.get(openLibraryId);
    if (cached) return cached;
    try {
      const found = await this.wikidata.seriesForOpenLibraryWork(openLibraryId);
      const result = found
        ? {
            wikidataId: found.bookWikidataId,
            series: {
              name: found.name,
              position: found.position,
              wikidataId: found.wikidataId,
              volumes: found.volumes,
              source: 'wikidata' as const,
            },
          }
        : { wikidataId: null, series: null };
      this.seriesByWork.set(openLibraryId, result);
      return result;
    } catch (err) {
      console.warn(`Series lookup for ${openLibraryId} failed: ${(err as Error).message}`);
      return { wikidataId: null, series: null };
    }
  }
}

export function createLookup(opts: { fetch: FetchLike; userAgent: string } & BookLookupOptions): BookLookup {
  const { fetch, userAgent, ...rest } = opts;
  return new BookLookup(new OpenLibrary({ fetch, userAgent }), new Wikidata({ fetch, userAgent }), rest);
}
