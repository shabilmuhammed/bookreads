// Vercel Function for /covers/ol/<id>.jpg and /covers/my/<name>.jpg (see vercel.json). It is separate from the API so
// covers never wait behind the library database, and Vercel's CDN keeps each answer.
import { openLibraryCover, uploadedCover } from '../server/src/http/cover.js';
import { blobCovers } from '../server/src/library/blobCovers.js';

export function GET(request: Request): Promise<Response> {
  const query = new URL(request.url).searchParams;
  const mine = query.get('my');
  return mine !== null ? uploadedCover(mine, blobCovers()) : openLibraryCover(query.get('id') ?? '', globalThis.fetch);
}
