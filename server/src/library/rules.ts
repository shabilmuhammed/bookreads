import type { Shelf } from '../db/schema.js';

export const SHELF_LABELS: Record<Shelf, string> = {
  to_read: 'To read',
  reading: 'Reading',
  read: 'Read',
};

/** Today's date as YYYY-MM-DD in the server's time zone (set TZ to change it). */
export function localDate(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface ShelfDates {
  startedAt: string | null;
  finishedAt: string | null;
}

/**
 * The start and finish dates a book should have once it sits on `shelf`.
 * Dates given explicitly win; otherwise starting a book stamps today as its start,
 * finishing it stamps today as its finish, and putting it back on To read clears both.
 */
export function datesForShelf(
  shelf: Shelf,
  current: ShelfDates & { shelf: Shelf | null },
  explicit: Partial<ShelfDates>,
  today: string,
): ShelfDates {
  switch (shelf) {
    case 'to_read':
      return { startedAt: null, finishedAt: null };
    case 'reading':
      return {
        startedAt: pick(explicit.startedAt, current.shelf === 'to_read' ? null : current.startedAt) ?? today,
        finishedAt: null,
      };
    case 'read':
      return {
        startedAt: pick(explicit.startedAt, current.startedAt),
        finishedAt: pick(explicit.finishedAt, current.shelf === 'read' ? current.finishedAt : null) ?? today,
      };
  }
}

function pick(explicit: string | null | undefined, fallback: string | null): string | null {
  return explicit !== undefined ? explicit : fallback;
}

const DROPPED_WORDS = new Set([
  'the', 'a', 'an', 'series', 'cycle', 'saga', 'trilogy', 'quartet', 'quintet',
  'novels', 'novel', 'sequence', 'chronicles', 'books', 'book',
]);

/**
 * A key that lets "The Earthsea Cycle", "Earthsea" and "earthsea cycle" land on one series,
 * used only for series that have no Wikidata id to match on.
 */
export function seriesNameKey(name: string): string {
  const words = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/&/g, ' and ')
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !DROPPED_WORDS.has(w));
  while (words[0] === 'of') words.shift();
  return words.join(' ');
}
