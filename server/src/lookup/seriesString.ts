import { seriesNameKey } from '../library/rules.js';

export interface SeriesHint {
  name: string;
  position: number | null;
}

const KEYWORD = String.raw`(?:book|bk|volume|vol|v|number|no|part|pt)\.?`;
const SERIES_PATTERN = new RegExp(
  String.raw`^(.*?)[\s,;:–—-]*\(?\s*(?:${KEYWORD}\s*)?#?\s*(\d+(?:\.\d+)?)\s*\)?$`,
  'i',
);

/**
 * Reads an Open Library series note such as "Earthsea cycle -- 2", "Neapolitan novels ; bk. 1"
 * or "Remembrance of Earth's Past (3)".
 */
export function parseSeriesString(raw: string): SeriesHint | null {
  const text = raw.replace(/\s+/g, ' ').trim().replace(/[.,;:]+$/, '');
  if (!text) return null;
  const match = text.match(SERIES_PATTERN);
  const name = cleanName(match?.[1] ?? text);
  if (!/[a-z]/i.test(name)) return null;
  return { name, position: match ? Number(match[2]) : null };
}

function cleanName(name: string): string {
  return name
    .replace(/[\s,;:–—-]+$/, '')
    .replace(/^[\s(]+|[\s)]+$/g, '')
    .trim();
}

/** Publisher imprints and reprint lines that Open Library also files under "series". */
const PUBLISHER_LINE =
  /\b(classics?|library|edition|paperbacks?|collection|press|publishing|imprint|international|vintage|penguin|bantam|signet|everyman|tor|ace|del rey|harper|perennial|fiction special|science fiction|large print|book club|reader'?s|modern library|oxford|world's)\b/i;

/**
 * Picks the series most editions of a work agree on. Only numbered entries count, which
 * leaves out most publisher lines; numbers above 60 are treated as catalogue numbers.
 */
export function pickSeriesHint(notes: string[]): SeriesHint | null {
  const tally = new Map<string, { hint: SeriesHint; count: number }>();
  for (const note of notes) {
    const hint = parseSeriesString(note);
    if (!hint || hint.position === null || hint.position <= 0 || hint.position > 60) continue;
    if (PUBLISHER_LINE.test(hint.name)) continue;
    const key = `${seriesNameKey(hint.name)}#${hint.position}`;
    const entry = tally.get(key);
    if (entry) entry.count += 1;
    else tally.set(key, { hint, count: 1 });
  }
  let best: { hint: SeriesHint; count: number } | undefined;
  for (const entry of tally.values()) if (!best || entry.count > best.count) best = entry;
  return best?.hint ?? null;
}
