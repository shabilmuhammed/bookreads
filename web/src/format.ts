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
  return `Books ${known.slice(0, -1).join(', ')} and ${known[known.length - 1]}${of}`;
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

/** Wada colours for cover stand-ins: [field, type, mark]. Every pair reads at 3:1 or better. */
const C = {
  paper: '#ECF7F2', dsg: '#112F2C', slate: '#34454C', cob: '#96D1AA', tq: '#B5DECC', gp: '#F48067',
  oo: '#D6B43E', ol: '#837E31', vi: '#4F4086', pp: '#B71F57', gb: '#099197', sb: '#97ACC8',
  rg: '#788860', lgy: '#C7D14F', sea: '#00B49B', ca: '#78CDD0',
};
const COMBOS: [string, string, string][] = [
  [C.dsg, C.paper, C.cob], [C.pp, C.paper, C.oo], [C.gp, C.dsg, C.lgy], [C.slate, C.paper, C.cob],
  [C.vi, C.paper, C.gp], [C.sea, C.dsg, C.paper], [C.ol, C.paper, C.oo], [C.rg, C.dsg, C.lgy],
  [C.paper, C.dsg, C.gp], [C.oo, C.dsg, C.pp], [C.ca, C.dsg, C.vi], [C.lgy, C.dsg, C.gp],
  [C.tq, C.dsg, C.slate], [C.sb, C.dsg, C.gp], [C.cob, C.dsg, C.gp], [C.gb, C.dsg, C.lgy],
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

/**
 * A stand-in cover for a book with no cover image. Books of one series share a layout;
 * `avoid` keeps the cover from vanishing into the shelf colour behind it.
 */
export function jacketLook(title: string, seriesId: number | null, avoid?: string): JacketLook {
  const h = hash(title);
  let combo = COMBOS[h % COMBOS.length]!;
  if (avoid && combo[0].toLowerCase() === avoid.toLowerCase()) combo = COMBOS[(h + 5) % COMBOS.length]!;
  const layout = LAYOUTS[seriesId !== null ? seriesId % LAYOUTS.length : (h >>> 4) % LAYOUTS.length]!;
  return { bg: combo[0], fg: combo[1], mark: combo[2], layout };
}

export const BAND_COLOURS: Record<Shelf, string> = { reading: '#96D1AA', to_read: '#ECF7F2', read: '#112F2C' };
