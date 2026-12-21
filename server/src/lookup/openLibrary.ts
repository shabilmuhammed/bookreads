import { getJson, type FetchLike } from './http.js';
import { pickSeriesHint, type SeriesHint } from './seriesString.js';

export interface SearchCandidate {
  openLibraryId: string;
  title: string;
  authors: string[];
  firstPublishYear: number | null;
  coverUrl: string | null;
  pageCount: number | null;
  isbn13: string | null;
}

export interface WorkDetails {
  openLibraryId: string;
  title: string;
  authors: string[];
  description: string | null;
  coverUrl: string | null;
  pageCount: number | null;
  isbn13: string | null;
  /** The series most of the work's editions name, if any. */
  seriesHint: SeriesHint | null;
}

interface SearchResponse {
  docs?: SearchDoc[];
}

interface SearchDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  number_of_pages_median?: number;
  isbn?: string[];
}

interface Work {
  title?: string;
  description?: string | { value?: string };
  covers?: number[];
  authors?: { author?: { key?: string } }[];
}

interface Author {
  name?: string;
  personal_name?: string;
}

interface Editions {
  entries?: Edition[];
}

interface Edition {
  series?: string[];
  number_of_pages?: number;
  isbn_13?: string[];
  covers?: number[];
  languages?: { key?: string }[];
}

export interface OpenLibraryOptions {
  fetch: FetchLike;
  userAgent: string;
  baseUrl?: string;
  coversUrl?: string;
  timeoutMs?: number;
}

const WORK_ID = /^OL\d+W$/;

export class OpenLibrary {
  private readonly base: string;
  private readonly covers: string;

  constructor(private readonly opts: OpenLibraryOptions) {
    this.base = opts.baseUrl ?? 'https://openlibrary.org';
    this.covers = opts.coversUrl ?? 'https://covers.openlibrary.org';
  }

  private get<T>(path: string) {
    return getJson<T>(this.opts.fetch, `${this.base}${path}`, {
      provider: 'Open Library',
      userAgent: this.opts.userAgent,
      timeoutMs: this.opts.timeoutMs ?? 8000,
    });
  }

  coverUrl(coverId: number | undefined | null): string | null {
    return coverId && coverId > 0 ? `${this.covers}/b/id/${coverId}-L.jpg` : null;
  }

  async search(query: string, limit: number): Promise<SearchCandidate[]> {
    const fields = 'key,title,author_name,first_publish_year,cover_i,number_of_pages_median,isbn';
    const res = await this.get<SearchResponse>(
      `/search.json?q=${encodeURIComponent(query)}&limit=${limit}&fields=${fields}`,
    );
    return (res?.docs ?? []).flatMap((doc) => {
      const id = doc.key?.replace('/works/', '');
      if (!id || !WORK_ID.test(id) || !doc.title) return [];
      return [
        {
          openLibraryId: id,
          title: doc.title,
          authors: doc.author_name ?? [],
          firstPublishYear: doc.first_publish_year ?? null,
          coverUrl: this.coverUrl(doc.cover_i),
          pageCount: doc.number_of_pages_median ?? null,
          isbn13: firstIsbn13(doc.isbn ?? []),
        },
      ];
    });
  }

  /** A work with its authors' names and what its editions say about pages, ISBN, cover and series. */
  async work(workId: string): Promise<WorkDetails | null> {
    if (!WORK_ID.test(workId)) return null;
    const [work, editions] = await Promise.all([
      this.get<Work>(`/works/${workId}.json`),
      this.get<Editions>(`/works/${workId}/editions.json?limit=50`),
    ]);
    if (!work?.title) return null;

    const authorKeys = (work.authors ?? [])
      .map((a) => a.author?.key)
      .filter((k): k is string => !!k && /^\/authors\/OL\d+A$/.test(k))
      .slice(0, 4);
    const authors = await Promise.all(authorKeys.map((k) => this.get<Author>(`${k}.json`)));

    const entries = editions?.entries ?? [];
    const english = entries.filter((e) => e.languages?.some((l) => l.key === '/languages/eng'));
    const preferred = english.length ? english : entries;

    return {
      openLibraryId: workId,
      title: work.title,
      authors: authors.map((a) => a?.name ?? a?.personal_name).filter((n): n is string => !!n),
      description: cleanDescription(work.description),
      coverUrl:
        this.coverUrl(work.covers?.find((c) => c > 0)) ??
        this.coverUrl(preferred.flatMap((e) => e.covers ?? []).find((c) => c > 0)),
      pageCount: median(preferred.map((e) => e.number_of_pages).filter((n): n is number => !!n && n > 0)),
      isbn13: firstIsbn13(preferred.flatMap((e) => e.isbn_13 ?? [])),
      // Translations carry their own series names ("Harry Potter, Band"), so read English
      // editions first, then editions with no language given, and never other languages.
      seriesHint:
        pickSeriesHint(english.flatMap((e) => e.series ?? [])) ??
        pickSeriesHint(entries.filter((e) => !e.languages?.length).flatMap((e) => e.series ?? [])),
    };
  }
}

/** Open Library descriptions often end in source links and "Contains" lists; keep the prose. */
export function cleanDescription(raw: Work['description']): string | null {
  const text = typeof raw === 'string' ? raw : raw?.value;
  if (!text) return null;
  const cleaned = text
    .replace(/\r\n?/g, '\n')
    .split(/\n-{3,}\n?/)[0]!
    .replace(/^\s*\[\d+\]:\s*\S+.*$/gm, '')
    .replace(/\(\[[^\]]*\]\[\d+\]\)/g, '')
    .replace(/\[([^\]]+)\]\[\d+\]/g, '$1')
    .replace(/\[([^\]]+)\]\((?:https?:)?[^)]+\)/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned || null;
}

function firstIsbn13(isbns: string[]): string | null {
  for (const raw of isbns) {
    const digits = raw.replace(/[^0-9]/g, '');
    if (digits.length === 13 && /^97[89]/.test(digits)) return digits;
  }
  return null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}
