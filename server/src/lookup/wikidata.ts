import { getJson, LookupError, TtlCache, type FetchLike } from './http.js';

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

/** What Wikidata says about one Open Library work: its item, if it has one, and its series. */
export interface WorkSeries {
  bookWikidataId: string | null;
  series: WikidataSeries | null;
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
 *
 * Wikimedia asks API clients to send one request at a time, and answers bursts with
 * 429 Too Many Requests; after one, this client stays quiet for as long as it was asked to.
 */
export class Wikidata {
  private readonly endpoint: string;
  private queue: Promise<unknown> = Promise.resolve();
  private quietUntil = 0;
  private readonly volumeCache = new TtlCache<{ name: string; volumes: WikidataVolume[] }>(24 * 60 * 60_000);

  constructor(private readonly opts: WikidataOptions) {
    this.endpoint = opts.endpoint ?? 'https://www.wikidata.org/w/api.php';
  }

  /** Runs requests strictly one after another. */
  private api<T>(params: Record<string, string>): Promise<T | null> {
    const run = async () => {
      if (Date.now() < this.quietUntil) {
        throw new LookupError('Wikidata', 'Wikidata asked us to slow down', 429);
      }
      const query = new URLSearchParams({ ...params, format: 'json', formatversion: '2' });
      try {
        return await getJson<T>(this.opts.fetch, `${this.endpoint}?${query}`, {
          provider: 'Wikidata',
          userAgent: this.opts.userAgent,
          timeoutMs: this.opts.timeoutMs ?? 6000,
        });
      } catch (err) {
        if (err instanceof LookupError && err.retryAfterMs) this.quietUntil = Date.now() + err.retryAfterMs;
        throw err;
      }
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** Items carrying any of the given statements, through the search index (`haswbstatement`). */
  private async itemsWith(property: string, values: string[], limit: number): Promise<string[]> {
    if (values.length === 0) return [];
    const res = await this.api<SearchResponse>({
      action: 'query',
      list: 'search',
      srsearch: `haswbstatement:${values.map((v) => `${property}=${v}`).join('|')}`,
      srlimit: String(Math.min(limit, 50)),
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
    return (await this.seriesForOpenLibraryWorks([workId])).get(workId)?.series ?? null;
  }

  /**
   * The series of several works at once: one search finds all their items and one request reads
   * them, then each series' volumes are read once (and cached), however many works share it.
   */
  async seriesForOpenLibraryWorks(workIds: string[]): Promise<Map<string, WorkSeries>> {
    const ids = [...new Set(workIds.filter((w) => OL_WORK.test(w)))];
    const result = new Map<string, WorkSeries>(ids.map((w) => [w, { bookWikidataId: null, series: null }]));
    const items = await this.itemsWith(OPEN_LIBRARY_ID, ids, ids.length * 3);
    if (items.length === 0) return result;
    const entities = await this.entities(items);

    const statementByWork = new Map<string, { item: string; seriesId: string; position: number | null }>();
    for (const item of items) {
      const entity = entities[item];
      const works = stringValues(entity, OPEN_LIBRARY_ID).filter((v) => result.has(v));
      const statement = bestSeriesStatement(entity);
      for (const work of works) {
        if (statement && !statementByWork.has(work)) statementByWork.set(work, { item, ...statement });
        const entry = result.get(work)!;
        if (!entry.bookWikidataId || statement) entry.bookWikidataId = item;
      }
    }

    for (const [work, statement] of statementByWork) {
      const { name, volumes } = await this.seriesVolumes(statement.seriesId);
      result.set(work, {
        bookWikidataId: statement.item,
        series: {
          wikidataId: statement.seriesId,
          name,
          position: statement.position ?? volumes.find((v) => v.wikidataId === statement.item)?.position ?? null,
          bookWikidataId: statement.item,
          volumes,
        },
      });
    }
    return result;
  }

  /** A series' name and its numbered members, one per position. */
  async seriesVolumes(seriesId: string): Promise<{ name: string; volumes: WikidataVolume[] }> {
    if (!QID.test(seriesId)) return { name: seriesId, volumes: [] };
    const cached = this.volumeCache.get(seriesId);
    if (cached) return cached;
    const members = await this.itemsWith(PART_OF_SERIES, [seriesId], 50);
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

/** The book's series statement: preferred rank first, then a numbered one. */
export function bestSeriesStatement(entity: Entity | undefined): { seriesId: string; position: number | null } | null {
  const candidates = statements(entity, PART_OF_SERIES)
    .map((st) => ({ seriesId: entityValue(st.mainsnak), position: ordinal(st), preferred: st.rank === 'preferred' }))
    .filter((c): c is { seriesId: string; position: number | null; preferred: boolean } => !!c.seriesId);
  candidates.sort(
    (a, b) => Number(b.preferred) - Number(a.preferred) || Number(b.position !== null) - Number(a.position !== null),
  );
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

function stringValues(entity: Entity | undefined, property: string): string[] {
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
