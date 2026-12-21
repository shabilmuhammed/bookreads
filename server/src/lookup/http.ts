export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export class LookupError extends Error {
  constructor(
    readonly provider: string,
    message: string,
    readonly status?: number,
    options?: { cause?: unknown; retryAfterMs?: number },
  ) {
    super(message, options);
    this.name = 'LookupError';
    this.retryAfterMs = options?.retryAfterMs;
  }

  /** How long the service asked us to wait, when it answered 429 Too Many Requests. */
  readonly retryAfterMs: number | undefined;
}

/** GETs JSON from an outside service. A 404 comes back as null; any other failure throws LookupError. */
export async function getJson<T>(
  fetchImpl: FetchLike,
  url: string,
  opts: { provider: string; userAgent: string; timeoutMs: number; accept?: string },
): Promise<T | null> {
  let res: Response;
  try {
    res = await fetchImpl(url, {
      headers: { 'User-Agent': opts.userAgent, Accept: opts.accept ?? 'application/json' },
      signal: AbortSignal.timeout(opts.timeoutMs),
    });
  } catch (err) {
    throw new LookupError(opts.provider, `${opts.provider} did not answer`, undefined, { cause: err });
  }
  if (res.status === 404) return null;
  if (res.status === 429) {
    const seconds = Number(res.headers.get('retry-after'));
    throw new LookupError(opts.provider, `${opts.provider} asked us to slow down`, 429, {
      retryAfterMs: Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 60_000,
    });
  }
  if (!res.ok) throw new LookupError(opts.provider, `${opts.provider} answered ${res.status}`, res.status);
  try {
    return (await res.json()) as T;
  } catch (err) {
    throw new LookupError(opts.provider, `${opts.provider} sent something that is not JSON`, res.status, { cause: err });
  }
}

/** A small in-memory cache with a time limit per entry. */
export class TtlCache<V> {
  private readonly entries = new Map<string, { value: V; expires: number }>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries = 500,
  ) {}

  get(key: string): V | undefined {
    const hit = this.entries.get(key);
    if (!hit) return undefined;
    if (hit.expires < Date.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return hit.value;
  }

  set(key: string, value: V): void {
    if (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
    this.entries.set(key, { value, expires: Date.now() + this.ttlMs });
  }
}
