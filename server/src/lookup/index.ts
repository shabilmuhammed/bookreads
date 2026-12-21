import type { CoverSource } from '../api-types.js';
import type { SeriesVolumeInput } from '../library/service.js';
import { GoogleBooks, type CoverQuery, type GoogleCover } from './googleBooks.js';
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

export interface FoundBook extends Omit<WorkDetails, 'seriesHint'>, CoverChoice {
  wikidataId: string | null;
  series: FoundSeries | null;
}

export interface CoverChoice {
  coverUrl: string | null;
  coverSource: CoverSource | null;
  googleBooksId: string | null;
  /** True when Google Books answered, so the background cover check can skip this book. */
  coverChecked: boolean;
}

/**
 * Which cover to show: a sharp Google Books cover, else the cover we already have
 * (Open Library's or one set by hand), else Google's small thumbnail.
 */
export function pickCover(
  google: GoogleCover | null,
  current: { url: string | null; source: CoverSource | null },
): Omit<CoverChoice, 'coverChecked'> {
  const fromGoogle = (g: GoogleCover) => ({ coverUrl: g.url, coverSource: 'google' as const, googleBooksId: g.volumeId });
  if (google?.sharp) return fromGoogle(google);
  if (current.url) return { coverUrl: current.url, coverSource: current.source, googleBooksId: null };
  if (google) return fromGoogle(google);
  return { coverUrl: null, coverSource: null, googleBooksId: null };
}

export interface SearchResult extends SearchCandidate {
  series: FoundSeries | null;
  /** False when the series check ran out of time; adding the book checks again. */
  seriesChecked: boolean;
}

interface CachedSeries {
  wikidataId: string | null;
  series: FoundSeries | null;
}

export interface Lookup {
  search(query: string, limit: number): Promise<SearchResult[]>;
  book(openLibraryId: string): Promise<FoundBook | null>;
  /** True when a Google Books API key is set. */
  readonly coversEnabled: boolean;
  /** The cover to use for a book, given the cover it has now. */
  cover(book: CoverQuery, current: { url: string | null; source: CoverSource | null }): Promise<CoverChoice>;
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
  private readonly seriesByWork = new TtlCache<CachedSeries>(24 * 60 * 60_000);
  private readonly googleCovers = new TtlCache<GoogleCover | null>(24 * 60 * 60_000);

  constructor(
    private readonly openLibrary: OpenLibrary,
    private readonly wikidata: Wikidata,
    private readonly opts: BookLookupOptions = {},
    private readonly googleBooks: GoogleBooks | null = null,
  ) {}

  get coversEnabled(): boolean {
    return this.googleBooks !== null;
  }

  async cover(book: CoverQuery, current: { url: string | null; source: CoverSource | null }): Promise<CoverChoice> {
    if (!this.googleBooks) return { ...pickCover(null, current), coverChecked: false };
    const key = `${book.isbn13 ?? ''}|${book.title.toLowerCase()}|${book.authors.join(',').toLowerCase()}`;
    let found = this.googleCovers.get(key);
    if (found === undefined) {
      try {
        found = await this.googleBooks.cover(book);
        this.googleCovers.set(key, found);
      } catch (err) {
        console.warn(`Cover lookup failed: ${(err as Error).message}`);
        return { ...pickCover(null, current), coverChecked: false };
      }
    }
    return { ...pickCover(found, current), coverChecked: true };
  }

  async search(query: string, limit: number): Promise<SearchResult[]> {
    const key = `${query.toLowerCase()}|${limit}`;
    let candidates = this.searches.get(key);
    if (!candidates) {
      candidates = await this.openLibrary.search(query, limit);
      this.searches.set(key, candidates);
    }

    const known = new Map<string, CachedSeries>();
    const missing: string[] = [];
    for (const c of candidates.slice(0, this.opts.seriesChecksPerSearch ?? 6)) {
      const cached = this.seriesByWork.get(c.openLibraryId);
      if (cached) known.set(c.openLibraryId, cached);
      else missing.push(c.openLibraryId);
    }
    if (missing.length > 0) {
      const outOfTime = Symbol('timeout');
      const budget = this.opts.searchSeriesBudgetMs ?? 4000;
      let timer: NodeJS.Timeout | undefined;
      const deadline = new Promise<typeof outOfTime>((resolve) => {
        timer = setTimeout(() => resolve(outOfTime), budget);
      });
      // A batch that misses the deadline keeps going and fills the cache for the next search.
      const found = await Promise.race([this.wikidataBatch(missing), deadline]);
      clearTimeout(timer);
      if (found !== outOfTime && found) for (const [id, value] of found) known.set(id, value);
    }

    return candidates.map((c) => {
      const hit = known.get(c.openLibraryId);
      return { ...c, series: hit?.series ?? null, seriesChecked: !!hit };
    });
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
    const [fromWikidata, cover] = await Promise.all([
      this.wikidataSeries(openLibraryId),
      this.cover(details, { url: details.coverUrl, source: details.coverUrl ? 'openlibrary' : null }),
    ]);
    const series: FoundSeries | null =
      fromWikidata.series ??
      (seriesHint
        ? { name: seriesHint.name, position: seriesHint.position, wikidataId: null, volumes: [], source: 'openlibrary' }
        : null);
    return { ...details, ...cover, wikidataId: fromWikidata.wikidataId, series };
  }

  /** Wikidata's answer for one work. A failed lookup counts as "no series" and is not cached. */
  private async wikidataSeries(openLibraryId: string): Promise<CachedSeries> {
    const cached = this.seriesByWork.get(openLibraryId);
    if (cached) return cached;
    const found = await this.wikidataBatch([openLibraryId]);
    return found?.get(openLibraryId) ?? { wikidataId: null, series: null };
  }

  /** Wikidata's answers for several works, cached one by one. Null when Wikidata could not answer. */
  private async wikidataBatch(openLibraryIds: string[]): Promise<Map<string, CachedSeries> | null> {
    try {
      const found = await this.wikidata.seriesForOpenLibraryWorks(openLibraryIds);
      const out = new Map<string, CachedSeries>();
      for (const [id, { bookWikidataId, series }] of found) {
        const value: CachedSeries = {
          wikidataId: bookWikidataId,
          series: series
            ? { name: series.name, position: series.position, wikidataId: series.wikidataId, volumes: series.volumes, source: 'wikidata' }
            : null,
        };
        this.seriesByWork.set(id, value);
        out.set(id, value);
      }
      return out;
    } catch (err) {
      console.warn(`Series lookup failed: ${(err as Error).message}`);
      return null;
    }
  }
}

export function createLookup(
  opts: { fetch: FetchLike; userAgent: string; googleBooksApiKey?: string | undefined } & BookLookupOptions,
): BookLookup {
  const { fetch, userAgent, googleBooksApiKey, ...rest } = opts;
  return new BookLookup(
    new OpenLibrary({ fetch, userAgent }),
    new Wikidata({ fetch, userAgent }),
    rest,
    googleBooksApiKey ? new GoogleBooks({ fetch, userAgent, apiKey: googleBooksApiKey }) : null,
  );
}
