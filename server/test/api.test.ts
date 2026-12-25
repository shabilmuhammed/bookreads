import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/http/app.js';
import { BookLookup } from '../src/lookup/index.js';
import { OpenLibrary } from '../src/lookup/openLibrary.js';
import { Wikidata } from '../src/lookup/wikidata.js';
import { fakeFetch, makeLibrary, memoryCovers, openLibraryRoutes, wikidataRoutes } from './helpers.js';

let ctx: Awaited<ReturnType<typeof makeLibrary>>;
let app: ReturnType<typeof createApp>;

function lookup() {
  const fetch = fakeFetch(openLibraryRoutes, wikidataRoutes);
  return new BookLookup(new OpenLibrary({ fetch, userAgent: 'test' }), new Wikidata({ fetch, userAgent: 'test' }));
}

beforeEach(async () => {
  ctx = await makeLibrary();
  app = createApp({ covers: memoryCovers(), library: ctx.library, lookup: lookup() });
});
afterEach(() => ctx.cleanup());

const read = async (res: Response | Promise<Response>): Promise<any> => (await res).json();

const json = (body: unknown, method = 'POST') => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

describe('API', () => {
  it('adds a book found on Open Library and files it under its series', async () => {
    const wizard = await app.request(
      '/api/books',
      json({ source: 'manual', title: 'A Wizard of Earthsea', authors: ['Ursula K. Le Guin'], series: { name: 'Earthsea', position: 1 } }),
    );
    expect(wizard.status).toBe(201);

    const res = await app.request('/api/books', json({ source: 'openlibrary', openLibraryId: 'OL59801W', shelf: 'to_read' }));
    expect(res.status).toBe(201);
    const body = await read(res);
    expect(body.seriesSource).toBe('wikidata');
    expect(body.book).toMatchObject({ title: 'The Tombs of Atuan', pageCount: 192, wikidataId: 'Q2070380' });
    expect(body.placement.message).toBe('The Tombs of Atuan joined your Earthsea stack in To read.');

    const library = await read(app.request('/api/library'));
    const card = library.shelves.to_read[0];
    expect(card.series.total).toBe(5);
    expect(card.series.strip.map((s: { state: string }) => s.state)).toEqual(['to_read', 'to_read', 'not_added', 'not_added', 'not_added']);
  });

  it('answers 409 for a book already in the library', async () => {
    await app.request('/api/books', json({ source: 'openlibrary', openLibraryId: 'OL59801W' }));
    const again = await app.request('/api/books', json({ source: 'openlibrary', openLibraryId: 'OL59801W' }));
    expect(again.status).toBe(409);
    expect(await read(again)).toMatchObject({ error: 'conflict', existingId: expect.any(Number) });
  });

  it('answers 409 when the Open Library book is already there from a manual entry', async () => {
    const manual = await read(app.request('/api/books', json({ source: 'manual', title: 'The Tombs of Atuan', authors: ['Ursula K. Le Guin'] })));
    const res = await app.request('/api/books', json({ source: 'openlibrary', openLibraryId: 'OL59801W' }));
    expect(res.status).toBe(409);
    expect(await read(res)).toMatchObject({ existingId: manual.book.id });
  });

  it('marks search results the library already has, and the series they would join', async () => {
    await app.request('/api/books', json({ source: 'manual', title: 'A Wizard of Earthsea', series: { name: 'Earthsea', position: 1 } }));
    const res = await app.request('/api/search?q=the%20tombs%20of%20atuan&limit=3');
    expect(res.status).toBe(200);
    const [tombs] = (await read(res)).results;
    expect(tombs).toMatchObject({
      openLibraryId: 'OL59801W',
      inLibrary: null,
      series: { name: 'Earthsea', position: 2, total: 5 },
      librarySeries: { name: 'Earthsea', onShelves: { to_read: 1, reading: 0, read: 0 } },
    });
  });

  it('moves a book to Read and counts it in this year’s stats', async () => {
    const { book } = await read(app.request('/api/books', json({ source: 'manual', title: 'Circe', pageCount: 393, shelf: 'reading' })));
    const moved = await app.request(`/api/books/${book.id}`, json({ shelf: 'read' }, 'PATCH'));
    expect(await read(moved)).toMatchObject({ shelf: 'read', finishedAt: '2026-12-21' });
    const stats = await read(app.request('/api/stats'));
    expect(stats.thisYear).toMatchObject({ year: 2026, count: 1, pages: 393 });
  });

  it('explains what is wrong with a request', async () => {
    const res = await app.request('/api/books', json({ source: 'manual', title: '', shelf: 'done' }));
    expect(res.status).toBe(400);
    const body = await read(res);
    expect(body.error).toBe('invalid_request');
    expect(body.issues.map((i: { path: string }) => i.path).sort()).toEqual(['shelf', 'title']);

    const badCover = await app.request('/api/books', json({ source: 'manual', title: 'X', coverUrl: 'javascript:alert(1)' }));
    expect(badCover.status).toBe(400);
  });

  it('answers 404 for missing books and routes', async () => {
    expect((await app.request('/api/books/999')).status).toBe(404);
    expect((await app.request('/api/nope')).status).toBe(404);
  });

  it('deletes a book', async () => {
    const { book } = await read(app.request('/api/books', json({ source: 'manual', title: 'Gone' })));
    expect((await app.request(`/api/books/${book.id}`, { method: 'DELETE' })).status).toBe(204);
    expect((await app.request(`/api/books/${book.id}`)).status).toBe(404);
  });

  it('answers 502 when Open Library cannot be reached', async () => {
    const offline = async () => {
      throw new Error('offline');
    };
    const down = createApp({
      covers: memoryCovers(),
      library: ctx.library,
      lookup: new BookLookup(new OpenLibrary({ fetch: offline, userAgent: 't' }), new Wikidata({ fetch: offline, userAgent: 't' })),
    });
    const res = await down.request('/api/search?q=le%20guin');
    expect(res.status).toBe(502);
    expect(await read(res)).toEqual({ error: 'lookup_failed', message: 'Open Library did not answer' });
  });
});

describe('API token', () => {
  it('guards every route except health when a token is set', async () => {
    const guarded = createApp({ covers: memoryCovers(), library: ctx.library, lookup: lookup(), apiToken: 'secret-token' });
    expect((await guarded.request('/api/health')).status).toBe(200);
    expect((await guarded.request('/api/library')).status).toBe(401);
    const ok = await guarded.request('/api/library', { headers: { Authorization: 'Bearer secret-token' } });
    expect(ok.status).toBe(200);
  });
});

describe('web app', () => {
  it('serves the built app outside /api and leaves /api alone', async () => {
    const { mkdtempSync, writeFileSync, mkdirSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const path = await import('node:path');
    const root = mkdtempSync(path.join(tmpdir(), 'shabil-web-'));
    writeFileSync(path.join(root, 'index.html'), '<!doctype html><title>Shabil Reads</title>');
    mkdirSync(path.join(root, 'assets'));
    writeFileSync(path.join(root, 'assets', 'app-1a2b.js'), 'console.log(1)');
    const withWeb = createApp({ covers: memoryCovers(), library: ctx.library, lookup: lookup(), webRoot: root });

    const page = await withWeb.request('/');
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('<title>Shabil Reads</title>');
    const asset = await withWeb.request('/assets/app-1a2b.js');
    expect(asset.headers.get('cache-control')).toContain('immutable');
    expect((await withWeb.request('/api/nope')).status).toBe(404);
    expect((await withWeb.request('/api/health')).status).toBe(200);
  });
});

describe('cover checks', () => {
  it('opens the library without waiting on Google Books, and checks covers on request', async () => {
    let asked = 0;
    const covers = {
      search: async () => [],
      book: async () => null,
      coversEnabled: true,
      cover: async () => {
        asked += 1;
        return { coverUrl: null, coverSource: null, googleBooksId: null, coverChecked: true };
      },
    };
    const withCovers = createApp({ covers: memoryCovers(), library: ctx.library, lookup: covers });
    await ctx.library.addBook({ title: 'Verity', authors: ['Colleen Hoover'], shelf: 'to_read' });

    expect((await withCovers.request('/api/library')).status).toBe(200);
    expect(asked).toBe(0);

    expect(await read(withCovers.request('/api/covers/check', { method: 'POST' }))).toEqual({ checked: 1, remaining: 0 });
    expect(asked).toBe(1);
  });
});

describe('Open Library covers', () => {
  const withFetch = (answer: () => Response | Promise<Response>) => {
    const asked: string[] = [];
    const fetch = async (url: string) => {
      asked.push(url);
      return answer();
    };
    return { asked, app: createApp({ covers: memoryCovers(), library: ctx.library, lookup: lookup(), fetch }) };
  };

  it('serves a cover from here with a year of caching', async () => {
    const { app: a, asked } = withFetch(() => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } }));
    const res = await a.request('/covers/ol/15105883.jpg');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('cache-control')).toMatch(/max-age=31536000.*immutable/);
    expect((await res.arrayBuffer()).byteLength).toBe(3);
    expect(asked).toEqual(['https://covers.openlibrary.org/b/id/15105883-L.jpg?default=false']);
  });

  it('never caches a failure', async () => {
    for (const answer of [
      () => new Response('no', { status: 404 }),
      () => new Response('<html>', { headers: { 'content-type': 'text/html' } }),
      () => Promise.reject(new Error('down')),
    ]) {
      const res = await withFetch(answer).app.request('/covers/ol/1.jpg');
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
  });

  it('only accepts cover numbers', async () => {
    const { app: a, asked } = withFetch(() => new Response('x'));
    for (const path of ['/covers/ol/..%2f..%2fetc.jpg', '/covers/ol/abc.jpg', '/covers/ol/1234567890123.jpg', '/covers/ol/https:%2f%2fexample.org.jpg']) {
      expect((await a.request(path)).status).toBeGreaterThanOrEqual(400);
    }
    expect(asked).toEqual([]);
  });
});
