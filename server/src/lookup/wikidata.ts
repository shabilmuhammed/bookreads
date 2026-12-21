import { getJson, TtlCache, type FetchLike } from './http.js';

export interface WikidataVolume {
  position: number;
  title: string;
  wikidataId: string;
  openLibraryId: string | null;
}

export interface WikidataSeries {
  wikidataId: string;
  name: string;
  position: number | null;
  bookWikidataId: string;
  volumes: WikidataVolume[];
}

interface SearchResponse {
  query?: { search?: { title?: string }[] };
}

interface EntitiesResponse {
  entities?: Record<string, Entity>;
}

export interface Entity {
  id?: string;
  missing?: unknown;
  labels?: Record<string, { value?: string } | undefined>;
  claims?: Record<string, Statement[] | undefined>;
}

interface Statement {
  mainsnak?: Snak;
  qualifiers?: Record<string, Snak[] | undefined>;
  rank?: string;
}

interface Snak {
  snaktype?: string;
  datavalue?: { value?: unknown };
}

export interface WikidataOptions {
  fetch: FetchLike;
  userAgent: string;
  endpoint?: string;
  timeoutMs?: number;
  /** How many requests may be in flight at once. */
  concurrency?: number;
}

const QID = /^Q\d+$/;
const OL_WORK = /^OL\d+W$/;
const PART_OF_SERIES = 'P179';
const SERIES_ORDINAL = 'P1545';
const OPEN_LIBRARY_ID = 'P648';

/**
 * Finds the series a book belongs to through Wikidata's API: the item whose Open Library id
 * (P648) is the work, its "part of the series" (P179) statement and that statement's
 * "series ordinal" (P1545), then every numbered member of the same series.
 */
export class Wikidata {
  private readonly endpoint: string;
  private active = 0;
  private readonly waiting: (() => void)[] = [];
  private readonly volumeCache = new TtlCache<{ name: string; volumes: WikidataVolume[] }>(24 * 60 * 60_000);

  constructor(private readonly opts: WikidataOptions) {
    this.endpoint = opts.endpoint ?? 'https://www.wikidata.org/w/api.php';
  }

  private async api<T>(params: Record<string, string>): Promise<T | null> {
    const limit = this.opts.concurrency ?? 4;
    if (this.active >= limit) await new Promise<void>((resolve) => this.waiting.push(resolve));
    this.active += 1;
    try {
      const query = new URLSearchParams({ ...params, format: 'json', formatversion: '2' });
      return await getJson<T>(this.opts.fetch, `${this.endpoint}?${query}`, {
        provider: 'Wikidata',
        userAgent: this.opts.userAgent,
        timeoutMs: this.opts.timeoutMs ?? 6000,
      });
    } finally {
      this.active -= 1;
      this.waiting.shift()?.();
    }
  }

  /** Items that carry a statement, found through the search index (`haswbstatement`). */
  private async itemsWith(property: string, value: string, limit: number): Promise<string[]> {
    const res = await this.api<SearchResponse>({
      action: 'query',
      list: 'search',
      srsearch: `haswbstatement:${property}=${value}`,
      srlimit: String(limit),
      srprop: '',
    });
    return (res?.query?.search ?? []).map((r) => r.title ?? '').filter((t) => QID.test(t));
  }

  private async entities(ids: string[]): Promise<Record<string, Entity>> {
    const out: Record<string, Entity> = {};
    for (let i = 0; i < ids.length; i += 50) {
      const res = await this.api<EntitiesResponse>({
        action: 'wbgetentities',
        ids: ids.slice(i, i + 50).join('|'),
        props: 'labels|claims',
        languages: 'en|mul',
      });
      Object.assign(out, res?.entities ?? {});
    }
    return out;
  }

  async seriesForOpenLibraryWork(workId: string): Promise<WikidataSeries | null> {
    if (!OL_WORK.test(workId)) return null;
    const found = await this.itemsWith(OPEN_LIBRARY_ID, workId, 3);
    if (found.length === 0) return null;
    const entities = await this.entities(found);

    for (const id of found) {
      const statement = bestSeriesStatement(entities[id]);
      if (!statement) continue;
      const { name, volumes } = await this.seriesVolumes(statement.seriesId);
      return {
        wikidataId: statement.seriesId,
        name,
        position: statement.position ?? volumes.find((v) => v.wikidataId === id)?.position ?? null,
        bookWikidataId: id,
        volumes,
      };
    }
    return null;
  }

  /** A series' name and its numbered members, one per position. */
  async seriesVolumes(seriesId: string): Promise<{ name: string; volumes: WikidataVolume[] }> {
    if (!QID.test(seriesId)) return { name: seriesId, volumes: [] };
    const cached = this.volumeCache.get(seriesId);
    if (cached) return cached;
    const members = await this.itemsWith(PART_OF_SERIES, seriesId, 50);
    const entities = await this.entities([seriesId, ...members.filter((m) => m !== seriesId)]);

    const byPosition = new Map<number, WikidataVolume>();
    for (const id of members) {
      const entity = entities[id];
      const title = label(entity);
      if (!entity || !title) continue;
      for (const st of statements(entity, PART_OF_SERIES)) {
        if (entityValue(st.mainsnak) !== seriesId) continue;
        const position = ordinal(st);
        if (position === null) continue;
        const openLibraryId = stringValues(entity, OPEN_LIBRARY_ID).find((v) => OL_WORK.test(v)) ?? null;
        const existing = byPosition.get(position);
        // Prefer the member with an Open Library work id: it is the book, not an edition or adaptation.
        if (!existing || (!existing.openLibraryId && openLibraryId)) {
          byPosition.set(position, { position, title, wikidataId: id, openLibraryId });
        }
      }
    }
    const result = {
      name: tidySeriesName(label(entities[seriesId]) ?? seriesId),
      volumes: [...byPosition.values()].sort((a, b) => a.position - b.position),
    };
    this.volumeCache.set(seriesId, result);
    return result;
  }
}

/** The book's series statement: a numbered one if there is one, preferred rank first. */
export function bestSeriesStatement(entity: Entity | undefined): { seriesId: string; position: number | null } | null {
  const candidates = statements(entity, PART_OF_SERIES)
    .map((st) => ({ seriesId: entityValue(st.mainsnak), position: ordinal(st), preferred: st.rank === 'preferred' }))
    .filter((c): c is { seriesId: string; position: number | null; preferred: boolean } => !!c.seriesId);
  candidates.sort((a, b) => Number(b.preferred) - Number(a.preferred) || Number(b.position !== null) - Number(a.position !== null));
  const best = candidates[0];
  return best ? { seriesId: best.seriesId, position: best.position } : null;
}

/** "Earthsea series" reads better as "Earthsea" on a stack of books. */
export function tidySeriesName(name: string): string {
  const trimmed = name.replace(/\s+series$/i, '').trim();
  return trimmed || name;
}

function statements(entity: Entity | undefined, property: string): Statement[] {
  return (entity?.claims?.[property] ?? []).filter((st) => st.rank !== 'deprecated');
}

function entityValue(snak: Snak | undefined): string | null {
  const value = snak?.snaktype === 'value' ? snak.datavalue?.value : undefined;
  const id = typeof value === 'object' && value !== null ? (value as { id?: unknown }).id : undefined;
  return typeof id === 'string' && QID.test(id) ? id : null;
}

function stringValues(entity: Entity, property: string): string[] {
  return statements(entity, property).flatMap((st) => {
    const value = st.mainsnak?.snaktype === 'value' ? st.mainsnak.datavalue?.value : undefined;
    return typeof value === 'string' ? [value] : [];
  });
}

function ordinal(statement: Statement): number | null {
  for (const snak of statement.qualifiers?.[SERIES_ORDINAL] ?? []) {
    const value = snak.snaktype === 'value' ? snak.datavalue?.value : undefined;
    const n = typeof value === 'string' ? Number(value.trim()) : NaN;
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

function label(entity: Entity | undefined): string | null {
  const labels = entity?.labels ?? {};
  return labels.en?.value ?? labels.mul?.value ?? Object.values(labels).find((l) => l?.value)?.value ?? null;
}
