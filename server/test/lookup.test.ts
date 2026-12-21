import { describe, expect, it } from 'vitest';
import { BookLookup } from '../src/lookup/index.js';
import { cleanDescription, OpenLibrary } from '../src/lookup/openLibrary.js';
import { Wikidata } from '../src/lookup/wikidata.js';
import { fakeFetch, openLibraryRoutes, wikidataRoutes } from './helpers.js';

const userAgent = 'ShabilReads-test';

describe('Open Library', () => {
  it('turns search results into candidates', async () => {
    const ol = new OpenLibrary({ fetch: fakeFetch(openLibraryRoutes), userAgent });
    const [first] = await ol.search('the tombs of atuan', 3);
    expect(first).toEqual({
      openLibraryId: 'OL59801W',
      title: 'The Tombs of Atuan',
      authors: ['Ursula K. Le Guin'],
      firstPublishYear: expect.any(Number),
      coverUrl: 'https://covers.openlibrary.org/b/id/6633403-L.jpg',
      pageCount: 171,
      isbn13: expect.stringMatching(/^97[89]\d{10}$/),
    });
  });

  it('reads a work with its author, pages, ISBN and the series its editions name', async () => {
    const ol = new OpenLibrary({ fetch: fakeFetch(openLibraryRoutes), userAgent });
    const work = await ol.work('OL59801W');
    expect(work).toMatchObject({
      openLibraryId: 'OL59801W',
      title: 'The Tombs of Atuan',
      authors: ['Ursula K. Le Guin'],
      coverUrl: 'https://covers.openlibrary.org/b/id/6633403-L.jpg',
      pageCount: 192,
      isbn13: '9781473208469',
      seriesHint: { name: 'Earthsea Cycle', position: 2 },
    });
    expect(work?.description).toMatch(/^Arha's isolated existence/);
  });

  it('takes the series name from English editions, not from translations', async () => {
    const lang = (code: string) => [{ key: `/languages/${code}` }];
    const editions = (entries: object[]) => (url: URL) => {
      if (url.pathname === '/works/OL82560W.json') return { title: 'Harry Potter and the Goblet of Fire', authors: [] };
      if (url.pathname === '/works/OL82560W/editions.json') return { entries };
      return undefined;
    };
    const mixed = [
      { series: ['Harry Potter, Band 4'], languages: lang('ger') },
      { series: ['Harry Potter, Band 4'], languages: lang('ger') },
      { series: ['Silsilat Hārī Būtir ; 4'], languages: lang('ara') },
      { series: ['Harry Potter ; 4'], languages: lang('eng') },
    ];
    const ol = new OpenLibrary({ fetch: fakeFetch(editions(mixed)), userAgent });
    expect((await ol.work('OL82560W'))?.seriesHint).toEqual({ name: 'Harry Potter', position: 4 });

    const foreignOnly = new OpenLibrary({ fetch: fakeFetch(editions(mixed.slice(0, 3))), userAgent });
    expect((await foreignOnly.work('OL82560W'))?.seriesHint).toBeNull();
  });

  it('answers null for a work that does not exist', async () => {
    const ol = new OpenLibrary({ fetch: fakeFetch(openLibraryRoutes), userAgent });
    expect(await ol.work('OL1W')).toBeNull();
  });

  it('strips source links from descriptions', () => {
    const raw = 'A wizard returns.\r\n\r\n([source][1])\r\n\r\n----------\r\n**Contains**\r\n\r\n  [1]: https://example.org';
    expect(cleanDescription(raw)).toBe('A wizard returns.');
    expect(cleanDescription({ value: 'Plain [text][2] here.' })).toBe('Plain text here.');
    expect(cleanDescription('**A SEASON OF ENDINGS HAS BEGUN.**\n\nIt starts with the great red rift.')).toBe(
      'A SEASON OF ENDINGS HAS BEGUN.\n\nIt starts with the great red rift.',
    );
  });
});

describe('Wikidata', () => {
  it('finds the series, the number and every numbered volume', async () => {
    const wd = new Wikidata({ fetch: fakeFetch(wikidataRoutes), userAgent });
    const found = await wd.seriesForOpenLibraryWork('OL59801W');
    expect(found).toMatchObject({ wikidataId: 'Q116546', name: 'Earthsea', position: 2, bookWikidataId: 'Q2070380' });
    expect(found!.volumes.map((v) => [v.position, v.title])).toEqual([
      [1, 'A Wizard of Earthsea'],
      [2, 'The Tombs of Atuan'],
      [3, 'The Farthest Shore'],
      [4, 'Tehanu'],
      [5, 'The Other Wind'],
    ]);
    expect(found!.volumes[0]!.openLibraryId).toBe('OL59852W');
  });

  it('answers null for a book in no series', async () => {
    const wd = new Wikidata({ fetch: fakeFetch(wikidataRoutes), userAgent });
    expect(await wd.seriesForOpenLibraryWork('OL123W')).toBeNull();
  });
});

describe('BookLookup', () => {
  it('prefers Wikidata’s series and its full volume list', async () => {
    const fetch = fakeFetch(openLibraryRoutes, wikidataRoutes);
    const lookup = new BookLookup(new OpenLibrary({ fetch, userAgent }), new Wikidata({ fetch, userAgent }));
    const book = await lookup.book('OL59801W');
    expect(book).toMatchObject({ wikidataId: 'Q2070380', series: { name: 'Earthsea', position: 2, source: 'wikidata' } });
    expect(book!.series!.volumes).toHaveLength(5);
  });

  it('falls back to the series Open Library editions name when Wikidata cannot be reached', async () => {
    const fetch = fakeFetch(openLibraryRoutes, (url) => {
      if (url.host === 'www.wikidata.org') throw new Error('offline');
      return undefined;
    });
    const lookup = new BookLookup(new OpenLibrary({ fetch, userAgent }), new Wikidata({ fetch, userAgent }));
    const book = await lookup.book('OL59801W');
    expect(book!.series).toEqual({ name: 'Earthsea Cycle', position: 2, wikidataId: null, volumes: [], source: 'openlibrary' });
  });

  it('checks series for the top search results', async () => {
    const fetch = fakeFetch(openLibraryRoutes, wikidataRoutes);
    const lookup = new BookLookup(new OpenLibrary({ fetch, userAgent }), new Wikidata({ fetch, userAgent }), {
      seriesChecksPerSearch: 2,
    });
    const results = await lookup.search('the tombs of atuan', 3);
    expect(results.map((r) => [r.title, r.seriesChecked, r.series?.position ?? null])).toEqual([
      ['The Tombs of Atuan', true, 2],
      ['The Earthsea Trilogy', true, null],
      ['A Wizard of Earthsea/The Tombs of Atuan', false, null],
    ]);
  });

  it('answers a search without series when the checks run out of time', async () => {
    const slow = fakeFetch(openLibraryRoutes);
    const fetch = async (input: string, init?: RequestInit) => {
      if (input.includes('wikidata')) await new Promise((r) => setTimeout(r, 200));
      return slow(input, init);
    };
    const lookup = new BookLookup(new OpenLibrary({ fetch, userAgent }), new Wikidata({ fetch, userAgent }), {
      searchSeriesBudgetMs: 20,
    });
    const results = await lookup.search('the tombs of atuan', 3);
    expect(results.every((r) => !r.seriesChecked && r.series === null)).toBe(true);
  });
});

describe('Wikidata manners', () => {
  it('sends one request at a time, and looks up several books in one search', async () => {
    const inner = fakeFetch(wikidataRoutes);
    let inFlight = 0;
    let most = 0;
    const fetch = async (input: string, init?: RequestInit) => {
      inFlight += 1;
      most = Math.max(most, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      try {
        return await inner(input, init);
      } finally {
        inFlight -= 1;
      }
    };
    const wd = new Wikidata({ fetch, userAgent });
    const found = await wd.seriesForOpenLibraryWorks(['OL59801W', 'OL59855W', 'OL1W']);
    expect(most).toBe(1);
    expect([...found].map(([id, f]) => [id, f.series?.position ?? null])).toEqual([
      ['OL59801W', 2],
      ['OL59855W', 3],
      ['OL1W', null],
    ]);
    const searches = inner.calls.filter((u) => u.includes('haswbstatement%3AP648'));
    expect(searches).toHaveLength(1);
  });

  it('stays quiet for as long as a 429 asks, without calling again', async () => {
    let calls = 0;
    const fetch = async () => {
      calls += 1;
      return new Response('', { status: 429, headers: { 'Retry-After': '42' } });
    };
    const wd = new Wikidata({ fetch, userAgent });
    await expect(wd.seriesForOpenLibraryWork('OL59801W')).rejects.toMatchObject({ status: 429, retryAfterMs: 42_000 });
    await expect(wd.seriesForOpenLibraryWork('OL59801W')).rejects.toMatchObject({ status: 429 });
    expect(calls).toBe(1);
  });
});
