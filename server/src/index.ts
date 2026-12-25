import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { loadConfig } from './config.js';
import { openDatabase } from './db/index.js';
import { createApp } from './http/app.js';
import { LibraryService } from './library/service.js';
import { folderCovers } from './library/uploads.js';
import { createLookup } from './lookup/index.js';

const config = loadConfig();
const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
const { db, close } = await openDatabase(config.databaseUrl, config.databaseAuthToken);

const app = createApp({
  library: new LibraryService(db),
  lookup: createLookup({
    fetch: globalThis.fetch,
    userAgent: config.userAgent,
    googleBooksApiKey: config.googleBooksApiKey,
  }),
  covers: folderCovers(config.coversFolder),
  apiToken: config.apiToken,
  corsOrigin: config.corsOrigin,
  webRoot: existsSync(path.join(webRoot, 'index.html')) ? webRoot : undefined,
});

const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
  console.log(`Shabil Reads is on http://${info.address}:${info.port}/ (API under /api)`);
  if (!config.apiToken && config.host !== '127.0.0.1' && config.host !== 'localhost') {
    console.warn('API_TOKEN is not set: anyone who can reach this address can change the library.');
  }
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close();
    close();
    process.exit(0);
  });
}
