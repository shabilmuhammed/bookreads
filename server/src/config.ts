import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Config {
  port: number;
  host: string;
  /** libSQL URL: a local `file:` path, or a remote Turso `libsql://` URL. */
  databaseUrl: string;
  databaseAuthToken: string | undefined;
  /** When set, every /api route except /api/health needs `Authorization: Bearer <token>`. */
  apiToken: string | undefined;
  corsOrigin: string;
  /** Sent to Open Library and Wikidata, which ask clients to identify themselves. */
  userAgent: string;
  /** Folder for uploaded covers when running on your own machine. Vercel uses its Blob store. */
  coversFolder: string;
  /** Turns on Google Books covers. Without it, covers come from Open Library only. */
  googleBooksApiKey: string | undefined;
}

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: Number(env.PORT ?? 8787),
    host: env.HOST ?? '127.0.0.1',
    databaseUrl: env.DATABASE_URL ?? `file:${path.join(serverRoot, 'data', 'shabil-reads.db')}`,
    databaseAuthToken: env.DATABASE_AUTH_TOKEN || undefined,
    apiToken: env.API_TOKEN || undefined,
    corsOrigin: env.CORS_ORIGIN ?? '*',
    userAgent: env.LOOKUP_USER_AGENT ?? 'ShabilReads/0.1 (personal reading tracker)',
    coversFolder: env.COVERS_FOLDER ?? path.join(serverRoot, 'data', 'covers'),
    googleBooksApiKey: env.GOOGLE_BOOKS_API_KEY || undefined,
  };
}
