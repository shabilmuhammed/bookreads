import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from '../src/db/index.js';
import { LibraryService } from '../src/library/service.js';
import type { FetchLike } from '../src/lookup/http.js';

const fixturesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');

export function fixture(name: string): unknown {
  return JSON.parse(readFileSync(path.join(fixturesDir, name), 'utf8'));
}

/** A library on a throwaway SQLite file, with a clock the test controls. */
export async function makeLibrary(start = '2026-12-21T10:00:00') {
  const dir = mkdtempSync(path.join(tmpdir(), 'shabil-reads-test-'));
  const { db, close } = await openDatabase(`file:${path.join(dir, 'test.db')}`);
  let now = new Date(start);
  const library = new LibraryService(db, () => now);
  return {
    library,
    setNow: (iso: string) => {
      now = new Date(iso);
    },
    cleanup: () => {
      close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

export type Route = (url: URL) => unknown | undefined;

/** A fetch that answers from fixtures. Unknown URLs get a 404, and every URL asked for is recorded. */
export function fakeFetch(...routes: Route[]): FetchLike & { calls: string[] } {
  const calls: string[] = [];
  const fn = async (input: string) => {
    calls.push(input);
    const url = new URL(input);
    for (const route of routes) {
      const body = route(url);
      if (body !== undefined) {
        return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
    }
    return new Response('not found', { status: 404 });
  };
  return Object.assign(fn, { calls });
}

/** Open Library routes for The Tombs of Atuan, from real responses. */
export const openLibraryRoutes: Route = (url) => {
  if (url.host !== 'openlibrary.org') return undefined;
  if (url.pathname === '/search.json') return fixture('ol-search-tombs.json');
  if (url.pathname === '/works/OL59801W.json') return fixture('ol-work-OL59801W.json');
  if (url.pathname === '/works/OL59801W/editions.json') return fixture('ol-editions-OL59801W.json');
  if (url.pathname === '/authors/OL31353A.json') return fixture('ol-author-OL31353A.json');
  return undefined;
};

/** Wikidata API routes for The Tombs of Atuan and the Earthsea series. */
export const wikidataRoutes: Route = (url) => {
  if (url.host !== 'www.wikidata.org') return undefined;
  const p = url.searchParams;
  if (p.get('action') === 'query' && p.get('srsearch') === 'haswbstatement:P648=OL59801W') {
    return fixture('wd-search-P648-OL59801W.json');
  }
  if (p.get('action') === 'query' && p.get('srsearch') === 'haswbstatement:P179=Q116546') {
    return fixture('wd-search-P179-Q116546.json');
  }
  if (p.get('action') === 'query') return { batchcomplete: true, query: { search: [] } };
  if (p.get('action') === 'wbgetentities') {
    const all = fixture('wd-entities-earthsea.json') as { entities: Record<string, unknown> };
    const ids = (p.get('ids') ?? '').split('|');
    return { entities: Object.fromEntries(ids.filter((id) => all.entities[id]).map((id) => [id, all.entities[id]])) };
  }
  return undefined;
};
