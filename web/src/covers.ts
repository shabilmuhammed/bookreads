import { BASE } from './api';

const OPEN_LIBRARY = /^https:\/\/covers\.openlibrary\.org\/b\/id\/(\d{1,12})-[SML]\.jpg$/;

/**
 * Where to load a cover from, best first. Open Library covers come through our own server,
 * which can cache them; their own address stays as a fallback. Google Books asks for its
 * covers to be kept by the reader's browser only, so those load straight from Google.
 */
export function coverSources(url: string): string[] {
  if (url.startsWith('/covers/my/')) return [`${BASE}${url}`];
  const id = OPEN_LIBRARY.exec(url)?.[1];
  return id ? [`${BASE}/covers/ol/${id}.jpg`, url] : [url];
}

/** Finished downloads. Holding the image keeps it ready to paint at once. */
const ready = new Map<string, HTMLImageElement>();
export const isReady = (src: string) => ready.has(src);
export const noteReady = (src: string, img: HTMLImageElement) => void ready.set(src, img);

const wanted: string[] = [];
const seen = new Set<string>();
let busy = 0;

function next(): void {
  while (busy < 4 && wanted.length > 0) {
    const [src, ...others] = coverSources(wanted.shift()!);
    busy += 1;
    const fetchFrom = (from: string, rest: string[]) => {
      const img = new Image();
      img.fetchPriority = 'low';
      img.decoding = 'async';
      img.onload = () => {
        ready.set(from, img);
        busy -= 1;
        next();
      };
      img.onerror = () => {
        const [other, ...more] = rest;
        if (other) return fetchFrom(other, more);
        busy -= 1;
        next();
      };
      img.src = from;
    };
    fetchFrom(src!, others);
  }
}

/**
 * Quietly downloads covers that are not on screen yet, such as those behind spines, so they
 * are there when a book is opened. Skipped when the reader has asked to save data.
 */
export function warmCovers(urls: (string | null)[], limit = 150): void {
  const link = (navigator as { connection?: { saveData?: boolean } }).connection;
  if (link?.saveData) return;
  for (const url of urls) {
    if (!url || seen.has(url) || seen.size >= limit) continue;
    seen.add(url);
    wanted.push(url);
  }
  const idle = (window as { requestIdleCallback?: (run: () => void, o: { timeout: number }) => void }).requestIdleCallback;
  if (idle) idle(next, { timeout: 1500 });
  else setTimeout(next, 300);
}
