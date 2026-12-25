import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from '../src/db/index.js';
import { LibraryService } from '../src/library/service.js';
import type { CoverStore } from '../src/library/uploads.js';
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

type FixtureEntity = { claims?: Record<string, { mainsnak?: { datavalue?: { value?: unknown } } }[]> };

/** The values a fixture entity holds for a property: strings, or item ids. */
function claimValues(entity: FixtureEntity, property: string): string[] {
  return (entity.claims?.[property] ?? []).flatMap((st) => {
    const v = st.mainsnak?.datavalue?.value;
    if (typeof v === 'string') return [v];
    if (v && typeof v === 'object' && typeof (v as { id?: unknown }).id === 'string') return [(v as { id: string }).id];
    return [];
  });
}

/**
 * Wikidata API routes for the Earthsea series, answered from real items (wd-entities-earthsea.json).
 * `haswbstatement:P=V|P=W` searches return the items holding any of those statements.
 */
export const wikidataRoutes: Route = (url) => {
  if (url.host !== 'www.wikidata.org') return undefined;
  const p = url.searchParams;
  const all = (fixture('wd-entities-earthsea.json') as { entities: Record<string, FixtureEntity> }).entities;
  if (p.get('action') === 'query') {
    const wanted = (p.get('srsearch') ?? '')
      .replace(/^haswbstatement:/, '')
      .split('|')
      .map((pair) => pair.split('=') as [string, string]);
    const hits = Object.keys(all).filter((id) => wanted.some(([prop, value]) => claimValues(all[id]!, prop).includes(value)));
    return { batchcomplete: true, query: { search: hits.map((title, pageid) => ({ ns: 0, title, pageid })) } };
  }
  if (p.get('action') === 'wbgetentities') {
    const ids = (p.get('ids') ?? '').split('|');
    return { entities: Object.fromEntries(ids.filter((id) => all[id]).map((id) => [id, all[id]])) };
  }
  return undefined;
};

/** Uploaded covers, kept in memory. */
export function memoryCovers(): CoverStore {
  const kept = new Map<string, Uint8Array<ArrayBuffer>>();
  return {
    save: async (name, bytes) => void kept.set(name, new Uint8Array(bytes)),
    read: async (name) => kept.get(name) ?? null,
  };
}

/** The start of a JPEG: just enough for its frame header to give a size. */
export function jpeg(width: number, height: number): Uint8Array<ArrayBuffer> {
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, // a short APP0 segment to skip
    0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03,
    0, 0, 0, 0, 0, 0, 0, 0, 0,
  ]);
}
