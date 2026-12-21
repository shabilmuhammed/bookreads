import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import * as schema from './schema.js';

const defaultMigrationsFolder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../drizzle');

export async function openDatabase(url: string, authToken?: string, migrationsFolder = defaultMigrationsFolder) {
  if (url.startsWith('file:') && !url.includes(':memory:')) {
    mkdirSync(path.dirname(url.slice('file:'.length)), { recursive: true });
  }
  const client = createClient(authToken ? { url, authToken } : { url });
  await client.execute('PRAGMA foreign_keys = ON');
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  /** Rows changed through this connection since it opened, for noticing writes. */
  const changes = async () => Number((await client.execute('SELECT total_changes() AS n')).rows[0]?.n ?? 0);
  return { db, close: () => client.close(), changes };
}

export type Db = Awaited<ReturnType<typeof openDatabase>>['db'];
