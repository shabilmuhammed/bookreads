import type { BookDTO, Card, LibraryView, SeriesView, Stats, VolumeState } from './api';

/** Everything on the page by id, so a book or series opens without asking the server again. */
export interface Shelves {
  books: Map<number, BookDTO>;
  series: Map<number, SeriesView>;
}

export function indexShelves(library: LibraryView | null): Shelves {
  const books = new Map<number, BookDTO>();
  const series = new Map<number, SeriesView>();
  if (!library) return { books, series };
  const cards: Card[] = Object.values(library.shelves).flat();
  for (const card of cards) for (const book of card.books) books.set(book.id, book);
  for (const { series: s } of cards) {
    if (!s || series.has(s.id)) continue;
    const counts: Record<VolumeState, number> = { read: 0, reading: 0, to_read: 0, not_added: 0 };
    for (const v of s.strip) counts[v.state] += 1;
    const volumes = s.strip.map((v) => ({ ...v, book: v.bookId === null ? null : (books.get(v.bookId) ?? null) }));
    series.set(s.id, { id: s.id, name: s.name, wikidataId: null, total: s.total, counts, volumes });
  }
  return { books, series };
}

const KEY = 'shabil-reads-shelves-v1';
interface Kept {
  library: LibraryView;
  stats: Stats;
}

/** The shelves as they were last time, shown at once while the fresh ones load. */
export function lastShelves(): Kept | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Kept | null;
    return kept?.library?.shelves?.read && kept.library.counts && kept.stats?.thisYear && kept.stats.years ? kept : null;
  } catch {
    return null;
  }
}

export function keepShelves(kept: Kept | null): void {
  try {
    if (kept) localStorage.setItem(KEY, JSON.stringify(kept));
    else localStorage.removeItem(KEY);
  } catch {
    // No room, or storage is off: the next visit just waits for the server.
  }
}
