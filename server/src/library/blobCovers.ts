import path from 'node:path';
import { get, put } from '@vercel/blob';
import type { CoverStore } from './uploads.js';

const folderOf = (databasePath: string) => path.posix.join(path.posix.dirname(databasePath), 'covers');

/**
 * Covers in the private Vercel Blob store, in a folder next to the library file. A preview
 * writes to its own folder and only reads the live one, as it does with the library.
 */
export function blobCovers(env: NodeJS.ProcessEnv = process.env): CoverStore {
  const own = folderOf(env.DATABASE_BLOB_PATH ?? 'shabil-reads.db');
  const folders = [...new Set([own, ...(env.DATABASE_SEED_BLOB_PATH ? [folderOf(env.DATABASE_SEED_BLOB_PATH)] : [])])];
  return {
    async save(name, bytes) {
      await put(`${own}/${name}.jpg`, Buffer.from(bytes), {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'image/jpeg',
      });
    },
    async read(name) {
      for (const folder of folders) {
        const found = await get(`${folder}/${name}.jpg`, { access: 'private' });
        if (found?.statusCode === 200) return new Uint8Array(await new Response(found.stream).arrayBuffer());
      }
      return null;
    },
  };
}
