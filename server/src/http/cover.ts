import type { FetchLike } from '../lookup/http.js';

const YEAR = 31_536_000;
const MAX_BYTES = 4_000_000;

const refuse = (status: number, message: string) =>
  Response.json({ error: 'cover_unavailable', message }, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * An Open Library cover, served from our own address.
 *
 * Open Library answers with a redirect to archive.org, which can take seconds. A cover id
 * always means the same picture, so once fetched it can be cached for a year by the browser
 * and by the CDN in front of this server. Only numeric cover ids are accepted, so this
 * cannot be used to fetch anything else.
 */
export async function openLibraryCover(id: string, fetchImpl: FetchLike): Promise<Response> {
  if (!/^\d{1,12}$/.test(id)) return refuse(400, 'A cover id is a number');
  let upstream: Response;
  try {
    // default=false asks for a 404 instead of a blank picture when there is no cover.
    upstream = await fetchImpl(`https://covers.openlibrary.org/b/id/${id}-L.jpg?default=false`, { signal: AbortSignal.timeout(20_000) });
  } catch {
    return refuse(504, 'Open Library did not send the cover');
  }
  if (upstream.status === 404) return refuse(404, 'Open Library has no such cover');
  const type = upstream.headers.get('content-type') ?? '';
  if (!upstream.ok || !type.startsWith('image/')) return refuse(502, 'Open Library did not send a picture');
  const bytes = await upstream.arrayBuffer().catch(() => null);
  if (!bytes || bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) return refuse(502, 'Open Library did not send a usable picture');
  return new Response(bytes, {
    headers: {
      'Content-Type': type,
      'Cache-Control': `public, max-age=${YEAR}, s-maxage=${YEAR}, immutable`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
