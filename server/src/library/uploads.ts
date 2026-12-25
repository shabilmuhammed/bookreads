import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { jpegSize } from '../lookup/googleBooks.js';
import { InvalidRequestError } from './errors.js';

/** Largest upload accepted. The web app shrinks pictures first, so its own are far smaller. */
export const MAX_UPLOAD_BYTES = 2_000_000;

/** A cover is named after its contents, so a name always means the same picture. */
export const UPLOAD_NAME = /^[0-9a-f]{32}$/;

/** Where an uploaded cover is served. */
export const uploadUrl = (name: string) => `/covers/my/${name}.jpg`;

/** Keeps uploaded covers as files of their own, apart from the library database. */
export interface CoverStore {
  save(name: string, bytes: Uint8Array): Promise<void>;
  read(name: string): Promise<Uint8Array<ArrayBuffer> | null>;
}

/** Checks that an upload is a JPEG of a sensible size, stores it and returns its name. */
export async function saveUpload(store: CoverStore, bytes: Uint8Array): Promise<string> {
  const size = jpegSize(bytes);
  if (!size || size.width < 1 || size.height < 1) throw new InvalidRequestError('That file is not a JPEG picture');
  if (size.width > 4000 || size.height > 4000) throw new InvalidRequestError('That picture is too large');
  const name = createHash('sha256').update(bytes).digest('hex').slice(0, 32);
  await store.save(name, bytes);
  return name;
}

/** Covers in a folder, for running on your own machine. */
export function folderCovers(folder: string): CoverStore {
  const file = (name: string) => path.join(folder, `${name}.jpg`);
  return {
    async save(name, bytes) {
      await mkdir(folder, { recursive: true });
      await writeFile(file(name), bytes);
    },
    async read(name) {
      try {
        return await readFile(file(name));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
    },
  };
}
