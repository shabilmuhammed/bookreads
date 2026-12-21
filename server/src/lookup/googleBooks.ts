import { getJson, LookupError, type FetchLike } from './http.js';

const API = 'https://www.googleapis.com/books/v1/volumes';
/**
 * Sharp on a phone screen (a card is about 200 CSS pixels wide), at roughly half the bytes of
 * 800 px; Google scales the image to fit inside this box.
 */
const COVER_SIZE = 'w600-h900';
/** Below this height an image is Google's small catalogue thumbnail (128 px wide). */
const SHARP_MIN_HEIGHT = 500;
/** Book covers are portrait; square images are audiobook and CD covers. */
const MIN_ASPECT = 1.2;
/** Editions that are a different thing from the book itself. */
const DERIVATIVE =
  /\b(graphic novel|audio ?book|audio cd|unabridged|abridged|compact discs?|summary|study guide|sparknotes|cliffsnotes|workbook|colou?ring book|box(ed)? set|collection set|omnibus|screenplay|illustrated edition)\b/;

export interface GoogleCover {
  url: string;
  volumeId: string;
  /** False for the small thumbnail Google has for books without publisher artwork. */
  sharp: boolean;
}

export interface CoverQuery {
  title: string;
  authors: string[];
  isbn13?: string | null;
}

interface Volume {
  id?: string;
  volumeInfo?: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    language?: string;
    imageLinks?: Record<string, string>;
  };
}

export interface GoogleBooksOptions {
  fetch: FetchLike;
  apiKey: string;
  userAgent: string;
  timeoutMs?: number;
  /** How many matching volumes to try before giving up on a sharp cover. */
  maxProbes?: number;
}

/**
 * Finds a cover on Google Books. Matches on ISBN first, then on title and author, keeps
 * English editions only, and downloads each candidate image to skip Google's
 * "image not available" placeholder and to tell sharp covers from small thumbnails.
 */
export class GoogleBooks {
  constructor(private readonly opts: GoogleBooksOptions) {}

  async cover(book: CoverQuery): Promise<GoogleCover | null> {
    const candidates = (await this.candidates(book)).slice(0, this.opts.maxProbes ?? 3);
    // Probe the best few at once, then take the best-ranked sharp one.
    const probed = await Promise.all(candidates.map((id) => this.probe(id)));
    return probed.find((p) => p?.sharp) ?? probed.find((p) => p !== null) ?? null;
  }

  /**
   * Volume ids that match the book: exact title matches before ones that only share the main
   * title (a series' later books often do), and publisher editions, which carry real artwork,
   * before catalogue records.
   */
  private async candidates(book: CoverQuery): Promise<string[]> {
    const queries: string[] = [];
    if (book.isbn13) queries.push(`isbn:${book.isbn13}`);
    const author = surname(book.authors[0]);
    queries.push(`intitle:${book.title}${author ? ` inauthor:${author}` : ''}`);

    const seen = new Set<string>();
    const ranked: { id: string; score: number; order: number }[] = [];
    for (const q of queries) {
      const url = `${API}?q=${encodeURIComponent(q)}&printType=books&maxResults=10&key=${encodeURIComponent(this.opts.apiKey)}`;
      const body = await getJson<{ items?: Volume[] }>(this.opts.fetch, url, {
        provider: 'Google Books',
        userAgent: this.opts.userAgent,
        timeoutMs: this.opts.timeoutMs ?? 6000,
      });
      for (const v of body?.items ?? []) {
        const info = v.volumeInfo;
        if (!v.id || !info?.imageLinks || seen.has(v.id)) continue;
        if (info.language && info.language !== 'en') continue;
        const tier = titleMatch(book.title, info.title ?? '', info.subtitle);
        if (tier === 0) continue;
        if (!authorsMatch(book.authors, info.authors ?? [])) continue;
        seen.add(v.id);
        const art = Object.values(info.imageLinks).some((u) => u.includes('/publisher/content'));
        ranked.push({ id: v.id, score: tier * 2 + (art ? 1 : 0), order: ranked.length });
      }
      if (ranked.some((r) => r.score === 5)) break;
    }
    return ranked.sort((a, b) => b.score - a.score || a.order - b.order).map((r) => r.id);
  }

  /** Downloads a volume's cover to see whether it is real and how large it is. */
  private async probe(volumeId: string): Promise<GoogleCover | null> {
    const url = coverUrl(volumeId);
    let res: Response;
    try {
      res = await this.opts.fetch(url, {
        headers: { 'User-Agent': this.opts.userAgent },
        signal: AbortSignal.timeout(this.opts.timeoutMs ?? 6000),
      });
    } catch (err) {
      throw new LookupError('Google Books', 'Google Books did not send the cover', undefined, { cause: err });
    }
    if (!res.ok) return null;
    // Real covers are JPEGs; the "image not available" placeholder is a PNG.
    if (!(res.headers.get('content-type') ?? '').includes('jpeg')) return null;
    const size = jpegSize(new Uint8Array(await res.arrayBuffer()));
    if (!size || size.height < size.width * MIN_ASPECT) return null;
    return { url, volumeId, sharp: size.height >= SHARP_MIN_HEIGHT };
  }
}

/** A stable cover address: unlike the API's own links it carries no expiring token. */
export function coverUrl(volumeId: string): string {
  return `https://books.google.com/books/content/images/frontcover/${encodeURIComponent(volumeId)}?fife=${COVER_SIZE}&source=gbs_api`;
}

/** Width and height from a JPEG's frame header, or null if it is not a JPEG. */
export function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = bytes[i + 1]!;
    // Start-of-frame markers, except DHT (C4), JPG (C8) and DAC (CC).
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: (bytes[i + 5]! << 8) | bytes[i + 6]!, width: (bytes[i + 7]! << 8) | bytes[i + 8]! };
    }
    i += 2 + ((bytes[i + 2]! << 8) | bytes[i + 3]!);
  }
  return null;
}

function normalise(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^(the|a|an) /, '');
}

/**
 * Drops what catalogues add to a title: bracketed notes and volume labels, as in
 * "Diary of a Wimpy Kid (Diary of a Wimpy Kid #1)" or "Life is Strange Volume 1: Dust".
 */
function withoutLabels(title: string): string {
  return title
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\b(?:vol(?:ume)?|book|bk|part|no)\.?\s*\d+\b/gi, ' ')
    .replace(/#\s*\d+/g, ' ')
    .replace(/\s+([:,])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function mainTitle(title: string): string {
  return title.split(':')[0]!.trim();
}

/**
 * How well a Google Books title matches ours: 2 when the whole title is the same, 1 when the
 * main title is ("Verity" and "Verity: A Novel"), 0 when it is another book. With a subtitle
 * of our own ("Alex Ferguson: My Autobiography"), its words must be in Google's title too.
 * Editions that are something else, such as a graphic novel or an audiobook, never match.
 */
export function titleMatch(oursRaw: string, titleRaw: string, subtitleRaw?: string): 0 | 1 | 2 {
  const extra = normalise(`${titleRaw} ${subtitleRaw ?? ''}`).match(DERIVATIVE)?.[0];
  if (extra && !normalise(oursRaw).includes(extra)) return 0;
  const ours = withoutLabels(oursRaw);
  const title = withoutLabels(titleRaw);
  const subtitle = subtitleRaw ? withoutLabels(subtitleRaw) : '';
  const full = normalise(subtitle ? `${title}: ${subtitle}` : title);
  const own = normalise(ours);
  if (own === full) return 2;
  if (normalise(mainTitle(ours)) !== normalise(mainTitle(title))) return 0;
  const ownSubtitle = ours.includes(':') ? normalise(ours.slice(ours.indexOf(':') + 1)) : '';
  if (ownSubtitle && !ownSubtitle.split(' ').every((w) => ` ${full} `.includes(` ${w} `))) return 0;
  return 1;
}

function surname(name: string | undefined): string {
  const words = normalise(name ?? '').split(' ').filter(Boolean);
  return words.at(-1) ?? '';
}

/** True when one of our authors' surnames is among Google's authors, or we know no author. */
export function authorsMatch(ours: string[], theirs: string[]): boolean {
  if (ours.length === 0) return true;
  const names = ` ${theirs.map(normalise).join(' ')} `;
  return ours.some((a) => {
    const last = surname(a);
    return last !== '' && names.includes(` ${last} `);
  });
}
