import { loadConfig } from './config.js';
import { openDatabase } from './db/index.js';
import { LibraryService } from './library/service.js';
import { SAMPLE_BOOKS, SAMPLE_SERIES } from './sample.js';

/** Fills an empty library with the design's sample books. `--reset` replaces whatever is there. */
const reset = process.argv.includes('--reset');
const config = loadConfig();
const { db, close } = await openDatabase(config.databaseUrl, config.databaseAuthToken);
const library = new LibraryService(db);

const existing = await library.countBooks();
if (existing > 0 && !reset) {
  console.log(`The library already has ${existing} books. Run "npm run db:seed -- --reset" to replace them with the sample.`);
} else {
  if (reset) await library.clear();
  for (const s of SAMPLE_SERIES) await library.upsertSeries(s);
  // Added in reverse so the newest-first shelves show them in the design's order.
  for (const book of [...SAMPLE_BOOKS].reverse()) await library.addBook(book);
  console.log(`Added ${SAMPLE_BOOKS.length} sample books in ${SAMPLE_SERIES.length} series and on their own.`);
}
close();
