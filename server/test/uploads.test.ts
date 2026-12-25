import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/http/app.js';
import { folderCovers, MAX_UPLOAD_BYTES } from '../src/library/uploads.js';
import type { Lookup } from '../src/lookup/index.js';
import { jpeg, makeLibrary, memoryCovers } from './helpers.js';

const GOOGLE = { coverUrl: 'https://books.google.com/x', coverSource: 'google' as const, googleBooksId: 'VOL', coverChecked: true };
let ctx: Awaited<ReturnType<typeof makeLibrary>>;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  ctx = await makeLibrary();
  const lookup = { coversEnabled: true, cover: async () => GOOGLE } as unknown as Lookup;
  app = createApp({ library: ctx.library, lookup, covers: memoryCovers() });
});
afterEach(() => ctx.cleanup());

const send = (method: string, url: string, body: unknown) =>
  app.request(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const upload = (bytes: Uint8Array<ArrayBuffer>) =>
  app.request('/api/covers', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: bytes });
const uploaded = async (bytes: Uint8Array<ArrayBuffer>) => ((await (await upload(bytes)).json()) as { uploadedCover: string }).uploadedCover;

describe('uploaded covers', () => {
  it('replaces a cover, serves the picture, and brings the old cover back when removed', async () => {
    const { book } = (await (await send('POST', '/api/books', { source: 'manual', title: 'Verity' })).json()) as any;
    expect(book.coverSource).toBe('google');

    const name = await uploaded(jpeg(800, 1200));
    const changed = (await (await send('PATCH', `/api/books/${book.id}`, { uploadedCover: name })).json()) as any;
    expect(changed).toMatchObject({ coverUrl: `/covers/my/${name}.jpg`, coverSource: 'upload' });

    const picture = await app.request(changed.coverUrl);
    expect(picture.headers.get('content-type')).toBe('image/jpeg');
    expect(picture.headers.get('cache-control')).toContain('immutable');
    expect(new Uint8Array(await picture.arrayBuffer())).toEqual(jpeg(800, 1200));

    const back = (await (await send('PATCH', `/api/books/${book.id}`, { uploadedCover: null })).json()) as any;
    expect(back).toMatchObject({ coverUrl: book.coverUrl, coverSource: 'google' });
  });

  it('adds a book by hand with a cover, which the background check does not replace', async () => {
    const name = await uploaded(jpeg(600, 900));
    const res = await send('POST', '/api/books', { source: 'manual', title: 'My zine', uploadedCover: name });
    expect(res.status).toBe(201);
    const { book } = (await res.json()) as any;
    expect(book.coverUrl).toBe(`/covers/my/${name}.jpg`);

    await app.request('/api/covers/check', { method: 'POST' });
    expect(await ctx.library.getBook(book.id)).toMatchObject({ coverUrl: `/covers/my/${name}.jpg`, coverSource: 'upload' });
  });

  it('keeps an uploaded cover when other details change', async () => {
    const name = await uploaded(jpeg(600, 900));
    const { book } = (await (await send('POST', '/api/books', { source: 'manual', title: 'My zine', uploadedCover: name })).json()) as any;
    expect(await (await send('PATCH', `/api/books/${book.id}`, { shelf: 'reading' })).json()).toMatchObject({ coverSource: 'upload' });
  });

  it('refuses files that are not a JPEG, and ones that are too large', async () => {
    expect((await upload(new TextEncoder().encode('<svg onload="alert(1)">') as Uint8Array<ArrayBuffer>)).status).toBe(400);
    expect((await upload(new Uint8Array(0))).status).toBe(400);
    expect((await upload(jpeg(9000, 9000))).status).toBe(400);
    const heavy = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    heavy.set(jpeg(800, 1200));
    expect((await upload(heavy)).status).toBe(413);
  });

  it('accepts only names that an upload gave', async () => {
    const { book } = (await (await send('POST', '/api/books', { source: 'manual', title: 'Verity' })).json()) as any;
    expect((await send('PATCH', `/api/books/${book.id}`, { uploadedCover: '../../secret' })).status).toBe(400);
    expect((await app.request(`/covers/my/${'0'.repeat(32)}.jpg`)).status).toBe(404);
    expect((await app.request('/covers/my/abc.jpg')).status).toBe(400);
  });

  it('keeps covers in a folder', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'covers-'));
    const store = folderCovers(path.join(dir, 'new'));
    expect(await store.read('a')).toBeNull();
    await store.save('a', jpeg(2, 3));
    expect(new Uint8Array((await store.read('a'))!)).toEqual(jpeg(2, 3));
    rmSync(dir, { recursive: true });
  });
});
