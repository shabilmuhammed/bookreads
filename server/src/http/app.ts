import { serveStatic } from '@hono/node-server/serve-static';
import { zValidator } from '@hono/zod-validator';
import { Hono, type Context } from 'hono';
import { bearerAuth } from 'hono/bearer-auth';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import * as z from 'zod';
import { SHELVES, type SearchResultDTO, type Shelf } from '../api-types.js';
import { checkCovers } from '../library/covers.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '../library/errors.js';
import type { LibraryService } from '../library/service.js';
import { MAX_UPLOAD_BYTES, saveUpload, UPLOAD_NAME, type CoverStore } from '../library/uploads.js';
import { LookupError, type FetchLike } from '../lookup/http.js';
import type { Lookup } from '../lookup/index.js';
import { openLibraryCover, uploadedCover } from './cover.js';

export interface AppDeps {
  library: LibraryService;
  lookup: Lookup;
  /** Where covers the reader uploads are kept. */
  covers: CoverStore;
  /** When set, /api routes other than /api/health need `Authorization: Bearer <token>`. */
  apiToken?: string | undefined;
  corsOrigin?: string;
  /** Used to fetch Open Library covers. */
  fetch?: FetchLike;
  /** Folder of the built web app (web/dist), served for every path outside /api. */
  webRoot?: string | undefined;
}

const date = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'Use a YYYY-MM-DD date');
const shelf = z.enum(SHELVES);
const title = z.string().trim().min(1).max(500);
const authors = z.array(z.string().trim().min(1).max(200)).max(20);
const description = z.string().max(20_000).nullable();
const coverUrl = z.url({ protocol: /^https?$/ }).max(2000).nullable();
/** The name POST /covers answered with. */
const uploaded = z.string().regex(UPLOAD_NAME, 'Upload the cover first');
const pageCount = z.number().int().positive().max(100_000).nullable();
const seriesRef = z.object({
  name: z.string().trim().min(1).max(300),
  position: z.number().positive().max(10_000).nullable(),
});

const addFromOpenLibrary = z.object({
  source: z.literal('openlibrary'),
  openLibraryId: z.string().regex(/^OL\d+W$/, 'An Open Library work id looks like OL59863W'),
  shelf: shelf.default('to_read'),
  startedAt: date.nullish(),
  finishedAt: date.nullish(),
});

const addManual = z.object({
  source: z.literal('manual'),
  title,
  authors: authors.default([]),
  description: description.optional(),
  coverUrl: coverUrl.optional(),
  uploadedCover: uploaded.nullish(),
  pageCount: pageCount.optional(),
  isbn13: z.string().regex(/^97[89]\d{10}$/, 'An ISBN-13 is 13 digits starting 978 or 979').nullish(),
  series: seriesRef.nullish(),
  shelf: shelf.default('to_read'),
  startedAt: date.nullish(),
  finishedAt: date.nullish(),
});

const patchBook = z
  .object({
    title,
    authors,
    description,
    coverUrl,
    /** Null goes back to the cover the book had before. */
    uploadedCover: uploaded.nullable(),
    pageCount,
    shelf,
    startedAt: date.nullable(),
    finishedAt: date.nullable(),
    series: seriesRef.nullable(),
  })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, 'Send at least one field to change');

const idParam = z.object({ id: z.coerce.number().int().positive() });

/** Validation that answers 400 with the problems listed, field by field. */
function valid<T extends z.ZodType, Target extends 'json' | 'query' | 'param'>(target: Target, schema: T) {
  return zValidator(target, schema, (result, c) => {
    if (!result.success) {
      return c.json(
        {
          error: 'invalid_request',
          issues: result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
        400,
      );
    }
  });
}

export function createApp({ library, lookup, covers, apiToken, corsOrigin = '*', fetch = globalThis.fetch, webRoot }: AppDeps) {
  const api = new Hono();

  api.get('/health', (c) => c.json({ ok: true }));

  if (apiToken) api.use('*', bearerAuth({ token: apiToken }));

  api.get('/library', async (c) => c.json(await library.library()));

  /** Checks a few covers with Google Books; the web app calls it in the background. */
  api.post('/covers/check', async (c) => c.json(await checkCovers(library, lookup)));

  /** Stores a cover picture and answers with its name, to be given to a book. */
  api.post(
    '/covers',
    bodyLimit({
      maxSize: MAX_UPLOAD_BYTES,
      onError: (c) => c.json({ error: 'too_large', message: 'That picture is too large' }, 413),
    }),
    async (c) => c.json({ uploadedCover: await saveUpload(covers, new Uint8Array(await c.req.arrayBuffer())) }, 201),
  );

  api.get('/books', valid('query', z.object({ shelf: shelf.optional() })), async (c) =>
    c.json({ books: await library.listBooks(c.req.valid('query').shelf) }),
  );

  api.get('/books/:id', valid('param', idParam), async (c) => c.json(await library.getBook(c.req.valid('param').id)));

  api.post('/books', valid('json', z.discriminatedUnion('source', [addFromOpenLibrary, addManual])), async (c) => {
    const body = c.req.valid('json');
    if (body.source === 'manual') {
      const given = body.coverUrl ?? null;
      const cover = given
        ? { coverUrl: given, coverSource: 'manual' as const, googleBooksId: null, coverChecked: true }
        : body.uploadedCover
          ? // Shown at once; the background check finds the book's usual cover later.
            { coverUrl: null, coverSource: null, googleBooksId: null, coverChecked: false }
          : await lookup.cover({ title: body.title, authors: body.authors, isbn13: body.isbn13 ?? null }, { url: null, source: null });
      const result = await library.addBook({
        title: body.title,
        authors: body.authors,
        description: body.description ?? null,
        coverUrl: cover.coverUrl,
        coverSource: cover.coverSource,
        googleBooksId: cover.googleBooksId,
        uploadedCover: body.uploadedCover ?? null,
        coverCheckedAt: cover.coverChecked ? new Date().toISOString() : null,
        pageCount: body.pageCount ?? null,
        isbn13: body.isbn13 ?? null,
        series: body.series ? { name: body.series.name, position: body.series.position } : null,
        shelf: body.shelf,
        startedAt: body.startedAt,
        finishedAt: body.finishedAt,
      });
      return c.json(result, 201);
    }

    const existing = await library.findByOpenLibraryId(body.openLibraryId);
    if (existing) throw new ConflictError(`${existing.title} is already in your library`, existing.id);
    const found = await lookup.book(body.openLibraryId);
    if (!found) throw new NotFoundError('That book on Open Library');
    const sameBook = await library.findDuplicate(found);
    if (sameBook) throw new ConflictError(`${sameBook.title} is already in your library`, sameBook.id);
    const { series, coverChecked, ...details } = found;
    const result = await library.addBook({
      ...details,
      coverCheckedAt: coverChecked ? new Date().toISOString() : null,
      series: series
        ? { name: series.name, position: series.position, wikidataId: series.wikidataId, volumes: series.volumes }
        : null,
      shelf: body.shelf,
      startedAt: body.startedAt,
      finishedAt: body.finishedAt,
    });
    return c.json({ ...result, seriesSource: series?.source ?? null }, 201);
  });

  api.patch('/books/:id', valid('param', idParam), valid('json', patchBook), async (c) =>
    c.json(await library.updateBook(c.req.valid('param').id, c.req.valid('json'))),
  );

  api.delete('/books/:id', valid('param', idParam), async (c) => {
    await library.deleteBook(c.req.valid('param').id);
    return c.body(null, 204);
  });

  api.get('/series/:id', valid('param', idParam), async (c) => c.json(await library.getSeries(c.req.valid('param').id)));

  api.get('/stats', async (c) => c.json(await library.stats()));

  api.get(
    '/search',
    valid(
      'query',
      z.object({
        q: z.string().trim().min(2, 'Type at least two characters').max(200),
        limit: z.coerce.number().int().min(1).max(20).default(10),
      }),
    ),
    async (c) => {
      const { q, limit } = c.req.valid('query');
      const results = await lookup.search(q, limit);
      const owned = await library.booksByOpenLibraryIds(results.map((r) => r.openLibraryId));
      const enriched = await Promise.all(
        results.map(async (r): Promise<SearchResultDTO> => {
          const mine = owned.get(r.openLibraryId);
          let librarySeries: { id: number; name: string; onShelves: Record<Shelf, number> } | null = null;
          if (r.series) {
            const s = await library.findSeries({ wikidataId: r.series.wikidataId, name: r.series.name });
            if (s) {
              const onShelves = { to_read: 0, reading: 0, read: 0 } as Record<Shelf, number>;
              for (const sh of SHELVES) onShelves[sh] = await library.seriesPresence(s.id, sh);
              librarySeries = { id: s.id, name: s.name, onShelves };
            }
          }
          return {
            openLibraryId: r.openLibraryId,
            title: r.title,
            authors: r.authors,
            firstPublishYear: r.firstPublishYear,
            coverUrl: r.coverUrl,
            pageCount: r.pageCount,
            inLibrary: mine ? { bookId: mine.id, shelf: mine.shelf } : null,
            series: r.series
              ? { name: r.series.name, position: r.series.position, total: r.series.volumes.length || null, source: r.series.source }
              : null,
            seriesChecked: r.seriesChecked,
            librarySeries,
          };
        }),
      );
      return c.json({ results: enriched });
    },
  );

  const app = new Hono();
  app.use('/api/*', cors({ origin: corsOrigin, allowHeaders: ['Content-Type', 'Authorization'] }));
  app.route('/api', api);
  app.get('/covers/ol/:file{\\d+\\.jpg}', (c) => openLibraryCover(c.req.param('file').slice(0, -4), fetch));
  app.get('/covers/my/:file{[0-9a-f]+\\.jpg}', (c) => uploadedCover(c.req.param('file').slice(0, -4), covers));
  if (webRoot) {
    const files = serveStatic({
      root: webRoot,
      onFound: (path, c) => {
        // Vite fingerprints everything under /assets, so those files never change.
        c.header('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
    app.get('*', (c, next) => (c.req.path.startsWith('/api/') ? next() : files(c, next)));
  }
  app.notFound((c) => c.json({ error: 'not_found', message: 'No such route' }, 404));
  app.onError((err, c) => errorResponse(err, c));
  return app;
}

function errorResponse(err: Error, c: Context) {
  if (err instanceof HTTPException) return err.getResponse();
  if (err instanceof NotFoundError) return c.json({ error: 'not_found', message: err.message }, 404);
  if (err instanceof ConflictError) {
    return c.json({ error: 'conflict', message: err.message, existingId: err.existingId }, 409);
  }
  if (err instanceof InvalidRequestError) return c.json({ error: 'invalid_request', message: err.message }, 400);
  if (err instanceof LookupError) return c.json({ error: 'lookup_failed', message: err.message }, 502);
  console.error(err);
  return c.json({ error: 'internal', message: 'Something went wrong' }, 500);
}
