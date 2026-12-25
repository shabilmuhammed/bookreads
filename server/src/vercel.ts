/**
 * The API as a Vercel Function.
 *
 * Vercel Functions keep no files between instances, so the SQLite database
 * lives in a private Vercel Blob store as one file. Each instance keeps a
 * copy in /tmp, checks the stored ETag before each request and downloads the
 * file again when another instance has changed it. After a request that
 * changes the library (opening it can too, when covers are checked), the file
 * goes back to Blob, written only if the ETag still matches, so one instance
 * cannot overwrite another's newer copy.
 *
 * Preview deployments set DATABASE_BLOB_PATH to their own file and
 * DATABASE_SEED_BLOB_PATH to the production one: a preview starts from a copy
 * of the real library and never writes to it.
 * Requests run one at a time inside an instance. This suits one reader's
 * library, not a busy multi-user site.
 */
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { BlobPreconditionFailedError, get, put } from '@vercel/blob';
import { Hono } from 'hono';
import { loadConfig } from './config.js';
import { openDatabase } from './db/index.js';
import { createApp } from './http/app.js';
import { blobCovers } from './library/blobCovers.js';
import { LibraryService } from './library/service.js';
import { createLookup } from './lookup/index.js';

const BLOB_PATH = process.env.DATABASE_BLOB_PATH ?? 'shabil-reads.db';
const SEED_PATH = process.env.DATABASE_SEED_BLOB_PATH || null;
const LOCAL_FILE = '/tmp/shabil-reads.db';
const MIGRATIONS = path.join(process.cwd(), 'server', 'drizzle');

const config = loadConfig();
const lookup = createLookup({
  fetch: globalThis.fetch,
  userAgent: config.userAgent,
  googleBooksApiKey: config.googleBooksApiKey,
});

interface Open {
  app: Hono;
  close: () => void;
  changes: () => Promise<number>;
}

let current: Open | null = null;
/** ETag of the Blob copy that the local file matches; null before the first upload. */
let etag: string | null = null;
let queue: Promise<unknown> = Promise.resolve();

async function openLocal(): Promise<Open> {
  const { db, close, changes } = await openDatabase(`file:${LOCAL_FILE}`, undefined, MIGRATIONS);
  const app = createApp({
    library: new LibraryService(db),
    lookup,
    covers: blobCovers(),
    apiToken: config.apiToken,
    corsOrigin: config.corsOrigin,
  });
  return { app, close, changes };
}

/** Make the local file match the Blob copy, downloading only when it changed. */
async function sync(): Promise<Open> {
  const found = await get(BLOB_PATH, {
    access: 'private',
    useCache: false,
    ...(current && etag ? { ifNoneMatch: etag } : {}),
  });
  if (current && found?.statusCode === 304) return current;
  if (current && !found && etag === null) return current;

  current?.close();
  current = null;
  await rm(LOCAL_FILE, { force: true });
  await rm(`${LOCAL_FILE}-journal`, { force: true });
  if (found?.statusCode === 200) {
    await writeFile(LOCAL_FILE, Buffer.from(await new Response(found.stream).arrayBuffer()));
    etag = found.blob.etag;
  } else {
    etag = null;
    // First run of a preview: start from a copy of the seed library, read only.
    const seed = SEED_PATH && SEED_PATH !== BLOB_PATH ? await get(SEED_PATH, { access: 'private', useCache: false }) : null;
    if (seed?.statusCode === 200) {
      await writeFile(LOCAL_FILE, Buffer.from(await new Response(seed.stream).arrayBuffer()));
    }
  }
  current = await openLocal();
  return current;
}

async function upload(open: Open): Promise<void> {
  // Close so every page is on disk, then reopen for the next request.
  open.close();
  current = null;
  const bytes = await readFile(LOCAL_FILE);
  try {
    const result = await put(BLOB_PATH, bytes, {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/vnd.sqlite3',
      cacheControlMaxAge: 60,
      ...(etag ? { ifMatch: etag } : {}),
    });
    etag = result.etag;
  } catch (error) {
    etag = null; // Download afresh next time.
    throw error;
  }
  current = await openLocal();
}

/** vercel.json sends /api/<route> to this function as /api?__route=<route>. */
function originalRequest(request: Request): Request {
  const url = new URL(request.url);
  const route = url.searchParams.get('__route');
  if (route === null) return request;
  url.searchParams.delete('__route');
  url.pathname = `/api/${route}`;
  return new Request(url, request);
}

async function handle(incoming: Request): Promise<Response> {
  const request = originalRequest(incoming);
  const open = await sync();
  const before = await open.changes();
  const response = await open.app.fetch(request);
  if (response.ok && (await open.changes()) > before) {
    try {
      await upload(open);
    } catch (error) {
      const conflict = error instanceof BlobPreconditionFailedError;
      console.error('Saving the library to Blob failed', error);
      return Response.json(
        {
          error: conflict ? 'conflict' : 'storage_failed',
          message: conflict
            ? 'The library changed somewhere else at the same moment. Reload and try again.'
            : 'The change could not be saved. Try again.',
        },
        { status: conflict ? 409 : 503 },
      );
    }
  }
  return response;
}

const app = new Hono();
app.all('*', (c) => {
  const run = queue.then(() => handle(c.req.raw));
  queue = run.catch(() => undefined);
  return run;
});

export default app;
