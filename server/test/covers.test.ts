import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkCovers } from '../src/library/covers.js';
import type { LibraryService } from '../src/library/service.js';
import { authorsMatch, coverUrl, GoogleBooks, jpegSize, titleMatch } from '../src/lookup/googleBooks.js';
import { pickCover, type CoverChoice, type Lookup } from '../src/lookup/index.js';
import { makeLibrary } from './helpers.js';

/** The start of a JPEG: just enough for its frame header to give a size. */
function jpeg(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, // a short APP0 segment to skip
    0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03,
    0, 0, 0, 0, 0, 0, 0, 0, 0,
  ]);
}

const volume = (id: string, title: string, authors: string[], opts: { language?: string; publisher?: boolean; subtitle?: string } = {}) => ({
  id,
  volumeInfo: {
    title,
    subtitle: opts.subtitle,
    authors,
    language: opts.language ?? 'en',
    imageLinks: {
      thumbnail: `http://books.google.com/books/${opts.publisher ? 'publisher/' : ''}content?id=${id}&zoom=1`,
    },
  },
});

/** Answers Google Books searches with `items`, and covers by volume id from `images`. */
function googleFetch(items: object[], images: Record<string, Uint8Array | 'placeholder'>) {
  const calls: string[] = [];
  const fetch = async (input: string) => {
    calls.push(input);
    const url = new URL(input);
    if (url.host === 'www.googleapis.com') return Response.json({ items });
    const id = decodeURIComponent(url.pathname.split('/').pop()!);
    const image = images[id];
    if (!image) return new Response('nope', { status: 404 });
    if (image === 'placeholder') return new Response(new Uint8Array([0x89, 0x50]), { headers: { 'content-type': 'image/png' } });
    return new Response(image, { headers: { 'content-type': 'image/jpeg' } });
  };
  return Object.assign(fetch, { calls });
}

const google = (fetch: ReturnType<typeof googleFetch>) => new GoogleBooks({ fetch, apiKey: 'test-key', userAgent: 'test' });

describe('Google Books covers', () => {
  it('reads the size of a JPEG', () => {
    expect(jpegSize(jpeg(800, 1113))).toEqual({ width: 800, height: 1113 });
    expect(jpegSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
  });

  it('matches whole titles first, then main titles, and never another book', () => {
    expect(titleMatch('The Count of Monte Cristo', 'Count of Monte Cristo')).toBe(2);
    expect(titleMatch('Verity', 'Verity', 'A Novel')).toBe(1);
    expect(titleMatch('Hot Chocolate on Thursday', 'Hot Chocolate on Thursday: A Novel')).toBe(1);
    expect(titleMatch('Days at the Morisaki Bookshop', 'More Days at the Morisaki Bookshop')).toBe(0);
    expect(titleMatch('Gotham Central', 'Gotham Central Omnibus')).toBe(0);
    // Our subtitle has to be there: the same name before the colon is not enough.
    expect(titleMatch('Alex Ferguson: My Autobiography', 'Alex Ferguson', 'A Light in the North')).toBe(0);
    expect(titleMatch('Alex Ferguson: My Autobiography', 'ALEX FERGUSON MY AUTOBIOGRAPHY.')).toBe(2);
    expect(titleMatch('Life Is Strange: Dust', 'Life is Strange Volume 1: Dust')).toBe(2);
    expect(titleMatch('Life Is Strange: Dust', 'Life is Strange', 'Settling Dust')).toBe(1);
    // Catalogue labels do not count against a title; a later book's own name does.
    expect(titleMatch('Diary of a Wimpy Kid', 'Diary of a Wimpy Kid (Diary of a Wimpy Kid #1)')).toBe(2);
    expect(titleMatch('Diary of a Wimpy Kid', 'Diary of a Wimpy Kid (Bk 1)')).toBe(2);
    expect(titleMatch('Diary of a Wimpy Kid', 'Diary of a Wimpy Kid: Double Down (Book 11)')).toBe(1);
    // Another kind of edition.
    expect(titleMatch('A Game of Thrones', 'A Game of Thrones', 'The Graphic Novel')).toBe(0);
    expect(titleMatch('Harry Potter and the Goblet of Fire', 'Harry Potter and the Goblet of Fire', 'Unabridged')).toBe(0);
  });

  it('prefers the book with exactly our title over a later book that shares it', async () => {
    const fetch = googleFetch(
      [
        volume('BOOK11', 'Diary of a Wimpy Kid', ['Jeff Kinney'], { publisher: true, subtitle: 'Double Down' }),
        volume('BOOK1', 'Diary of a Wimpy Kid', ['Jeff Kinney'], { publisher: true }),
      ],
      { BOOK11: jpeg(782, 1200), BOOK1: jpeg(800, 1180) },
    );
    expect(await google(fetch).cover({ title: 'Diary of a Wimpy Kid', authors: ['Jeff Kinney'] })).toMatchObject({ volumeId: 'BOOK1' });
  });

  it('skips square images such as audiobook covers', async () => {
    const fetch = googleFetch(
      [volume('CD', 'Harry Potter and the Goblet of Fire', ['J. K. Rowling'], { publisher: true })],
      { CD: jpeg(800, 800) },
    );
    expect(await google(fetch).cover({ title: 'Harry Potter and the Goblet of Fire', authors: ['J.K. Rowling'] })).toBeNull();
  });

  it('matches authors by surname', () => {
    expect(authorsMatch(['J. K. Rowling'], ['J.K. Rowling'])).toBe(true);
    expect(authorsMatch(['Ed Brubaker'], ['Greg Rucka', 'Ed Brubaker'])).toBe(true);
    expect(authorsMatch(['Satoshi Yagisawa'], ['Eric Ozawa'])).toBe(false);
    expect(authorsMatch([], ['Anyone'])).toBe(true);
  });

  it('prefers a sharp publisher cover and skips the "image not available" placeholder', async () => {
    const fetch = googleFetch(
      [
        volume('CAT1', 'Hot Chocolate on Thursday', ['Michiko Aoyama']),
        volume('BLANK', 'Hot Chocolate on Thursday', ['Michiko Aoyama'], { publisher: true }),
        volume('PUB2', 'Hot Chocolate on Thursday', ['Michiko Aoyama'], { publisher: true, subtitle: 'A Novel' }),
      ],
      { CAT1: jpeg(128, 197), BLANK: 'placeholder', PUB2: jpeg(800, 1113) },
    );
    const found = await google(fetch).cover({ title: 'Hot Chocolate on Thursday', authors: ['Michiko Aoyama'] });
    expect(found).toEqual({ url: coverUrl('PUB2'), volumeId: 'PUB2', sharp: true });
    expect(fetch.calls[0]).toContain('key=test-key');
  });

  it('settles for a small thumbnail when nothing sharper exists', async () => {
    const fetch = googleFetch([volume('CAT1', 'Alex Ferguson', ['Alex Ferguson'], { subtitle: 'My Autobiography' })], {
      CAT1: jpeg(128, 197),
    });
    const found = await google(fetch).cover({ title: 'Alex Ferguson: My Autobiography', authors: ['Alex Ferguson'] });
    expect(found).toMatchObject({ volumeId: 'CAT1', sharp: false });
  });

  it('ignores translations and other books', async () => {
    const fetch = googleFetch(
      [
        volume('DE', 'Hot Chocolate on Thursday', ['Michiko Aoyama'], { language: 'de', publisher: true }),
        volume('SEQ', 'More Hot Chocolate on Thursday', ['Michiko Aoyama'], { publisher: true }),
        volume('OTHER', 'Hot Chocolate on Thursday', ['Someone Else'], { publisher: true }),
      ],
      { DE: jpeg(800, 1200), SEQ: jpeg(800, 1200), OTHER: jpeg(800, 1200) },
    );
    expect(await google(fetch).cover({ title: 'Hot Chocolate on Thursday', authors: ['Michiko Aoyama'] })).toBeNull();
  });

  it('picks a sharp Google cover, then the cover we have, then a Google thumbnail', () => {
    const ol = { url: 'https://covers.openlibrary.org/b/id/1-L.jpg', source: 'openlibrary' as const };
    const sharp = { url: 'g-sharp', volumeId: 'A', sharp: true };
    const thumb = { url: 'g-thumb', volumeId: 'B', sharp: false };
    expect(pickCover(sharp, ol)).toEqual({ coverUrl: 'g-sharp', coverSource: 'google', googleBooksId: 'A' });
    expect(pickCover(thumb, ol)).toEqual({ coverUrl: ol.url, coverSource: 'openlibrary', googleBooksId: null });
    expect(pickCover(thumb, { url: null, source: null })).toEqual({ coverUrl: 'g-thumb', coverSource: 'google', googleBooksId: 'B' });
    expect(pickCover(null, { url: null, source: null })).toEqual({ coverUrl: null, coverSource: null, googleBooksId: null });
  });
});

describe('checking covers of books already in the library', () => {
  let library: LibraryService;
  let cleanup: () => void;
  beforeEach(async () => {
    ({ library, cleanup } = await makeLibrary());
  });
  afterEach(() => cleanup());

  const fakeLookup = (answer: (title: string) => CoverChoice | 'down', enabled = true) => {
    const asked: string[] = [];
    const lookup = {
      coversEnabled: enabled,
      cover: async (book: { title: string }) => {
        asked.push(book.title);
        const a = answer(book.title);
        if (a === 'down') return { coverUrl: null, coverSource: null, googleBooksId: null, coverChecked: false };
        return a;
      },
    } as unknown as Lookup;
    return Object.assign(lookup, { asked });
  };

  it('stores better covers once and does not ask again', async () => {
    const { book: verity } = await library.addBook({ title: 'Verity', authors: ['Colleen Hoover'], shelf: 'read', finishedAt: '2023-05-01' });
    await library.addBook({ title: 'Piranesi', authors: ['Susanna Clarke'], shelf: 'to_read' });
    const lookup = fakeLookup((title) =>
      title === 'Verity'
        ? { coverUrl: 'https://books.google.com/x', coverSource: 'google', googleBooksId: 'VOL', coverChecked: true }
        : { coverUrl: null, coverSource: null, googleBooksId: null, coverChecked: true },
    );

    expect(await checkCovers(library, lookup)).toEqual({ checked: 2, remaining: 0 });
    // Google covers are served at one size, built from the volume id.
    expect(await library.getBook(verity.id)).toMatchObject({ coverUrl: coverUrl('VOL'), coverSource: 'google', googleBooksId: 'VOL' });
    expect(await checkCovers(library, lookup)).toEqual({ checked: 0, remaining: 0 });
    // Most recent first, as the library shows them: Piranesi was just added, Verity finished in 2023.
    expect(lookup.asked).toEqual(['Piranesi', 'Verity']);
  });

  it('leaves books for a later visit when Google Books is not answering', async () => {
    await library.addBook({ title: 'Verity', authors: ['Colleen Hoover'], shelf: 'to_read' });
    expect(await checkCovers(library, fakeLookup(() => 'down'))).toEqual({ checked: 0, remaining: 1 });
    expect(await library.booksNeedingCoverCheck(10)).toHaveLength(1);
  });

  it('does nothing without an API key', async () => {
    await library.addBook({ title: 'Verity', authors: ['Colleen Hoover'], shelf: 'to_read' });
    const lookup = fakeLookup(() => 'down', false);
    expect(await checkCovers(library, lookup)).toEqual({ checked: 0, remaining: 0 });
    expect(lookup.asked).toEqual([]);
  });

  it('keeps a cover set by hand', async () => {
    const { book } = await library.addBook({ title: 'Verity', authors: ['Colleen Hoover'], shelf: 'to_read' });
    await library.updateBook(book.id, { coverUrl: 'https://example.org/mine.jpg' });
    expect(await library.booksNeedingCoverCheck(10)).toHaveLength(0);
    expect(await library.getBook(book.id)).toMatchObject({ coverSource: 'manual', googleBooksId: null });
  });
});
