/**
 * The shapes the API sends. Kept free of server code so the web app can import them as types.
 */

export const SHELVES = ['to_read', 'reading', 'read'] as const;
export type Shelf = (typeof SHELVES)[number];

export const COVER_SOURCES = ['google', 'openlibrary', 'manual'] as const;
export type CoverSource = (typeof COVER_SOURCES)[number];

export interface BookDTO {
  id: number;
  title: string;
  authors: string[];
  description: string | null;
  coverUrl: string | null;
  /** Where the cover came from; Google Books covers must be credited with a link. */
  coverSource: CoverSource | 'upload' | null;
  /** The Google Books volume the cover came from, for the credit link. */
  googleBooksId: string | null;
  pageCount: number | null;
  isbn13: string | null;
  openLibraryId: string | null;
  wikidataId: string | null;
  shelf: Shelf;
  addedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  series: { id: number; name: string; position: number | null } | null;
}

export type VolumeState = Shelf | 'not_added';

export interface StripItem {
  position: number | null;
  title: string;
  pageCount: number | null;
  state: VolumeState;
  bookId: number | null;
  /** The Open Library work, when known, so a missing volume can be added in one step. */
  openLibraryId: string | null;
}

export interface CardSeries {
  id: number;
  name: string;
  /** Positions of this card's books, front book first. */
  positions: (number | null)[];
  /** Number of volumes in the series, when the full list is known. */
  total: number | null;
  strip: StripItem[];
}

/** One card on a shelf: a standalone book, or the books of one series that sit on this shelf. */
export interface Card {
  key: string;
  kind: 'book' | 'series';
  books: BookDTO[];
  series: CardSeries | null;
}

export interface LibraryView {
  shelves: Record<Shelf, Card[]>;
  counts: Record<Shelf, number> & { all: number };
}

export interface Placement {
  shelf: Shelf;
  series: { id: number; name: string; position: number | null; joinedStack: boolean } | null;
  message: string;
}

export interface SeriesView {
  id: number;
  name: string;
  wikidataId: string | null;
  total: number | null;
  counts: Record<VolumeState, number>;
  volumes: (StripItem & { book: BookDTO | null })[];
}

export interface StatsBook {
  id: number;
  title: string;
  authors: string[];
  pageCount: number | null;
  finishedAt: string;
  month: number;
}

export interface YearStats {
  year: number;
  count: number;
  pages: number;
  books: StatsBook[];
}

export interface Stats {
  currentYear: number;
  thisYear: { year: number; count: number; pages: number; changeFromLastYear: number | null };
  totals: { count: number; pages: number; since: number | null };
  /** Every year from the first finished book to this year, newest first. */
  years: YearStats[];
}

export interface AddBookResponse {
  book: BookDTO;
  placement: Placement;
  /** Where the series came from, for books added from Open Library. */
  seriesSource?: 'wikidata' | 'openlibrary' | null;
}

export interface SearchResultDTO {
  openLibraryId: string;
  title: string;
  authors: string[];
  firstPublishYear: number | null;
  coverUrl: string | null;
  pageCount: number | null;
  inLibrary: { bookId: number; shelf: Shelf } | null;
  series: { name: string; position: number | null; total: number | null; source: 'wikidata' | 'openlibrary' } | null;
  /** False when the series check ran out of time; adding the book checks again. */
  seriesChecked: boolean;
  /** The library's copy of this book's series, with how many of its books sit on each shelf. */
  librarySeries: { id: number; name: string; onShelves: Record<Shelf, number> } | null;
}

export interface ApiErrorBody {
  error: 'invalid_request' | 'not_found' | 'conflict' | 'lookup_failed' | 'internal' | string;
  message?: string;
  existingId?: number;
  issues?: { path: string; message: string }[];
}
