import type { Shelf, VolumeState } from './api';

export const SHELF_LABELS: Record<Shelf, string> = { to_read: 'To read', reading: 'Reading', read: 'Read' };
export const SHELF_ORDER: Shelf[] = ['to_read', 'reading', 'read'];

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const number = (n: number) => n.toLocaleString('en-GB');
export const books = (n: number) => `${n} ${n === 1 ? 'book' : 'books'}`;

export function finishedLine(date: string | null): string | null {
  if (!date) return null;
  const [y, m] = date.split('-');
  return `Finished in ${FULL_MONTHS[Number(m) - 1]} ${y}`;
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "Book 2 of 3", "Books 1 and 2 of 4", or "Book 2" when the series length is unknown. */
export function seriesCaption(positions: (number | null)[], total: number | null): string {
  const known = positions.filter((p): p is number => p !== null);
  if (known.length === 0) return 'In the series';
  const of = total ? ` of ${total}` : '';
  if (known.length === 1) return `Book ${known[0]}${of}`;
  const last = known[known.length - 1]!;
  const run = known.length > 2 && known.every((p, i) => i === 0 || p === known[i - 1]! + 1);
  return run ? `Books ${known[0]} to ${last}${of}` : `Books ${known.slice(0, -1).join(', ')} and ${last}${of}`;
}

export function spineClass(state: VolumeState): string {
  if (state === 'read') return 'spine read';
  if (state === 'reading') return 'spine reading';
  if (state === 'not_added') return 'spine none';
  return 'spine';
}

export const spineWidth = (pages: number | null) => Math.max(6, Math.round((pages ?? 320) / 30));

const STATE_WORDS: Record<VolumeState, string> = { read: 'read', reading: 'reading', to_read: 'to read', not_added: 'not added' };

export function stripLabel(name: string, strip: { position: number | null; state: VolumeState }[]): string {
  return `${name}: ${strip.map((s) => `${s.position !== null ? `book ${s.position}` : 'a book'} ${STATE_WORDS[s.state]}`).join(', ')}`;
}

/** Colours for cover stand-ins: [field, type, mark]. Every pair reads at 4.5:1 or better. */
const C = {
  ink: '#241A4D', paper: '#FFF6DC', mint: '#A6E8C8', sun: '#FFC629', sea: '#00866B', sky: '#7CD3E8',
  berry: '#C2265F', violet: '#5B48B5', orange: '#FF9A3D', lime: '#CFE05A', rose: '#FFB3C7',
};
const COMBOS: [string, string, string][] = [
  [C.berry, C.paper, C.sun], [C.sea, C.paper, C.lime], [C.sky, C.ink, C.berry], [C.orange, C.ink, C.paper],
  [C.violet, C.paper, C.rose], [C.lime, C.ink, C.violet], [C.rose, C.ink, C.berry], [C.sun, C.ink, C.sea],
  [C.paper, C.ink, C.orange], [C.mint, C.ink, C.berry], [C.ink, C.paper, C.sun],
];
const LAYOUTS = ['v1', 'v2', 'v3', 'v4'] as const;

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export interface JacketLook {
  bg: string;
  fg: string;
  mark: string;
  layout: (typeof LAYOUTS)[number];
}

/** A stand-in cover for a book with no cover image. Books of one series share a layout. */
export function jacketLook(title: string, seriesId: number | null): JacketLook {
  const h = hash(title);
  const combo = COMBOS[h % COMBOS.length]!;
  const layout = LAYOUTS[seriesId !== null ? seriesId % LAYOUTS.length : (h >>> 4) % LAYOUTS.length]!;
  return { bg: combo[0], fg: combo[1], mark: combo[2], layout };
}

/** A series' spines all wear one colour, so the set reads as a set. */
export function spineLook(seriesId: number): { bg: string; fg: string; mark: string } {
  const sets = [COMBOS[0]!, COMBOS[7]!, COMBOS[1]!, COMBOS[3]!, COMBOS[2]!, COMBOS[5]!, COMBOS[6]!];
  const [bg, fg, mark] = sets[seriesId % sets.length]!;
  return { bg, fg, mark };
}

/** How thick a book stands on the shelf, from its page count. */
export const thickness = (pages: number | null) => Math.round(24 + Math.min(Math.max((pages ?? 320) - 150, 0), 800) / 38);

/** "Harry Potter and the Goblet of Fire" on a Harry Potter spine only needs "Goblet of Fire". */
export function spineTitle(title: string, series: string): string {
  const name = series.replace(/^the\s+/i, '');
  if (title.toLowerCase().startsWith(name.toLowerCase())) {
    const rest = title.slice(name.length).replace(/^[\s:,–-]+/, '').replace(/^and the\s+/i, '');
    if (rest.length > 2) return rest;
  }
  return title;
}

/** Overviews from Open Library sometimes keep their Markdown, and end in a bare "(source)". */
export const plain = (text: string) =>
  text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[-*]\s+/gm, '• ')
    .replace(/(\*{1,2}|_{1,2})(\S(?:.*?\S)?)\1/g, '$2')
    .replace(/\s*(?:\(source\)|\n\s*source)\s*$/i, '')
    .trim();

/** Day 1 is the day the book was started. */
export function dayOf(startedAt: string | null): number | null {
  if (!startedAt) return null;
  const n = Math.round((Date.parse(today()) - Date.parse(startedAt.slice(0, 10))) / 86_400_000) + 1;
  return n >= 1 ? n : null;
}
