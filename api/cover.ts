// Vercel Function for /covers/ol/<id>.jpg (see vercel.json). It is separate from the API so
// covers never wait behind the library database, and Vercel's CDN keeps each answer.
import { openLibraryCover } from '../server/src/http/cover.js';

export function GET(request: Request): Promise<Response> {
  return openLibraryCover(new URL(request.url).searchParams.get('id') ?? '', globalThis.fetch);
}
