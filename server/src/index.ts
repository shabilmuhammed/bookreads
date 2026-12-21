import { serve } from '@hono/node-server';
import { loadConfig } from './config.js';
import { openDatabase } from './db/index.js';
import { createApp } from './http/app.js';
import { LibraryService } from './library/service.js';
import { createLookup } from './lookup/index.js';

const config = loadConfig();
const { db, close } = await openDatabase(config.databaseUrl, config.databaseAuthToken);

const app = createApp({
  library: new LibraryService(db),
  lookup: createLookup({ fetch: globalThis.fetch, userAgent: config.userAgent }),
  apiToken: config.apiToken,
  corsOrigin: config.corsOrigin,
});

const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
  console.log(`Shabil Reads API listening on http://${info.address}:${info.port}/api`);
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
