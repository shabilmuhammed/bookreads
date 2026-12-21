import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConflictError, InvalidRequestError } from '../src/library/errors.js';
import type { LibraryService } from '../src/library/service.js';
import { makeLibrary } from './helpers.js';

let library: LibraryService;
let setNow: (iso: string) => void;
let cleanup: () => void;

beforeEach(async () => {
  ({ library, setNow, cleanup } = await makeLibrary());
});
afterEach(() => cleanup());

const earthsea = {
  name: 'Earthsea',
  volumes: [
    { position: 1, title: 'A Wizard of Earthsea' },
    { position: 2, title: 'The Tombs of Atuan' },
    { position: 3, title: 'The Farthest Shore' },
  ],
};

describe('adding books', () => {
  it('gives a standalone book its own card', async () => {
    const { book, placement } = await library.addBook({ title: 'Piranesi', authors: ['Susanna Clarke'], shelf: 'to_read' });
    expect(book.series).toBeNull();
    expect(placement.message).toBe('Piranesi has its own card in To read.');
  });

  it('starts a stack, then grows it, for books of one series on one shelf', async () => {
    await library.upsertSeries(earthsea);
    const first = await library.addBook({
      title: 'A Wizard of Earthsea', authors: ['Ursula K. Le Guin'], shelf: 'to_read', series: { name: 'Earthsea', position: 1 },
    });
    expect(first.placement.message).toBe('A Wizard of Earthsea starts a new Earthsea stack in To read.');

    const second = await library.addBook({
      title: 'The Tombs of Atuan', authors: ['Ursula K. Le Guin'], shelf: 'to_read',
      series: { name: 'The Earthsea Cycle', position: 2 },
    });
    expect(second.placement.series).toMatchObject({ name: 'Earthsea', joinedStack: true });
    expect(second.placement.message).toBe('The Tombs of Atuan joined your Earthsea stack in To read.');

    const { shelves } = await library.library();
    expect(shelves.to_read).toHaveLength(1);
    const card = shelves.to_read[0]!;
    expect(card.kind).toBe('series');
    expect(card.books.map((b) => b.title)).toEqual(['A Wizard of Earthsea', 'The Tombs of Atuan']);
    expect(card.series).toMatchObject({ name: 'Earthsea', positions: [1, 2], total: 3 });
    expect(card.series!.strip.map((s) => s.state)).toEqual(['to_read', 'to_read', 'not_added']);
  });

  it('refuses the same Open Library work twice', async () => {
    const book = { title: 'Circe', authors: ['Madeline Miller'], shelf: 'read' as const, openLibraryId: 'OL17360870W' };
    await library.addBook(book);
    await expect(library.addBook(book)).rejects.toBeInstanceOf(ConflictError);
  });

  it('refuses a book already there under the same title and author, however it is written', async () => {
    const first = await library.addBook({ title: 'The Fifth Season', authors: ['N. K. Jemisin'], shelf: 'read', finishedAt: '2025-08-15' });
    await expect(
      library.addBook({ title: 'Fifth Season', authors: ['N.K. Jemisin'], shelf: 'to_read', openLibraryId: 'OL17363125W' }),
    ).rejects.toMatchObject({ existingId: first.book.id });
    // Same title, different author: a different book.
    await expect(library.addBook({ title: 'The Fifth Season', authors: ['Someone Else'], shelf: 'to_read' })).resolves.toBeTruthy();
  });

  it('drops a leading "The" from the series name in the message', async () => {
    await library.addBook({ title: 'The Obelisk Gate', authors: [], shelf: 'to_read', series: { name: 'The Broken Earth', position: 2 } });
    const { placement } = await library.addBook({
      title: 'The Stone Sky', authors: [], shelf: 'to_read', series: { name: 'The Broken Earth', position: 3 },
    });
    expect(placement.message).toBe('The Stone Sky joined your Broken Earth stack in To read.');
  });

  it('stamps today as the finish date for a book added straight to Read', async () => {
    const { book } = await library.addBook({ title: 'Beloved', authors: ['Toni Morrison'], shelf: 'read' });
    expect(book.finishedAt).toBe('2026-12-21');
  });
});

describe('moving books between shelves', () => {
  it('records when a book was started and finished', async () => {
    const { book } = await library.addBook({ title: 'The Road', authors: ['Cormac McCarthy'], shelf: 'to_read' });
    setNow('2026-12-01T09:00:00');
    const started = await library.updateBook(book.id, { shelf: 'reading' });
    expect(started).toMatchObject({ shelf: 'reading', startedAt: '2026-12-01', finishedAt: null });
    setNow('2026-12-20T21:00:00');
    const finished = await library.updateBook(book.id, { shelf: 'read' });
    expect(finished).toMatchObject({ shelf: 'read', startedAt: '2026-12-01', finishedAt: '2026-12-20' });
  });

  it('refuses a finish date on a book that is not finished', async () => {
    const { book } = await library.addBook({ title: 'The Road', authors: [], shelf: 'reading' });
    await expect(library.updateBook(book.id, { finishedAt: '2026-01-01' })).rejects.toBeInstanceOf(InvalidRequestError);
  });

  it('splits a stack across shelves and shows each volume’s state on the strip', async () => {
    await library.upsertSeries(earthsea);
    const a = await library.addBook({ title: 'A Wizard of Earthsea', authors: [], shelf: 'read', series: { name: 'Earthsea', position: 1 } });
    await library.addBook({ title: 'The Tombs of Atuan', authors: [], shelf: 'reading', series: { name: 'Earthsea', position: 2 } });
    const { shelves } = await library.library();
    expect(shelves.read[0]!.series!.positions).toEqual([1]);
    expect(shelves.reading[0]!.series!.strip.map((s) => s.state)).toEqual(['read', 'reading', 'not_added']);

    const view = await library.getSeries(a.book.series!.id);
    expect(view.counts).toEqual({ read: 1, reading: 1, to_read: 0, not_added: 1 });
    expect(view.volumes[2]).toMatchObject({ title: 'The Farthest Shore', state: 'not_added', book: null });
  });

  it('can take a book out of a series and drops a series nobody uses', async () => {
    const { book } = await library.addBook({ title: 'Odd one', authors: [], shelf: 'to_read', series: { name: 'Guessed Series', position: 1 } });
    const moved = await library.updateBook(book.id, { series: null });
    expect(moved.series).toBeNull();
    expect(await library.findSeries({ name: 'Guessed Series' })).toBeNull();
  });
});

describe('shelf order', () => {
  it('puts the most recently finished book first on Read', async () => {
    await library.addBook({ title: 'Older', authors: [], shelf: 'read', finishedAt: '2024-05-01' });
    await library.addBook({ title: 'Newer', authors: [], shelf: 'read', finishedAt: '2026-02-01' });
    const { shelves, counts } = await library.library();
    expect(shelves.read.map((c) => c.books[0]!.title)).toEqual(['Newer', 'Older']);
    expect(counts).toEqual({ to_read: 0, reading: 0, read: 2, all: 2 });
  });
});

describe('stats', () => {
  it('counts books and pages per year, newest year first, with empty years kept', async () => {
    await library.addBook({ title: 'A', authors: [], pageCount: 300, shelf: 'read', finishedAt: '2026-03-02' });
    await library.addBook({ title: 'B', authors: [], pageCount: 200, shelf: 'read', finishedAt: '2026-01-15' });
    await library.addBook({ title: 'C', authors: [], pageCount: 400, shelf: 'read', finishedAt: '2024-07-30' });
    await library.addBook({ title: 'D', authors: [], pageCount: 999, shelf: 'reading' });

    const stats = await library.stats();
    expect(stats.years.map((y) => [y.year, y.count, y.pages])).toEqual([
      [2026, 2, 500],
      [2025, 0, 0],
      [2024, 1, 400],
    ]);
    expect(stats.years[0]!.books.map((b) => [b.title, b.month])).toEqual([
      ['B', 1],
      ['A', 3],
    ]);
    expect(stats.thisYear).toEqual({ year: 2026, count: 2, pages: 500, changeFromLastYear: 2 });
    expect(stats.totals).toEqual({ count: 3, pages: 900, since: 2024 });
  });

  it('is empty but well formed for a new library', async () => {
    const stats = await library.stats();
    expect(stats).toMatchObject({ years: [], totals: { count: 0, pages: 0, since: null }, thisYear: { count: 0 } });
  });
});
