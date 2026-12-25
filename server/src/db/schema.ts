import { sql } from 'drizzle-orm';
import { check, index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { COVER_SOURCES, SHELVES } from '../api-types.js';

export { SHELVES, type Shelf } from '../api-types.js';

/** A series a book can belong to, such as Earthsea. */
export const series = sqliteTable(
  'series',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    /** Normalised name used to match series found without a Wikidata id. */
    nameKey: text('name_key').notNull(),
    wikidataId: text('wikidata_id'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [uniqueIndex('series_wikidata_id_idx').on(t.wikidataId), index('series_name_key_idx').on(t.nameKey)],
);

/** The known volumes of a series, whether or not they are in the library. */
export const seriesVolumes = sqliteTable(
  'series_volumes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    seriesId: integer('series_id')
      .notNull()
      .references(() => series.id, { onDelete: 'cascade' }),
    position: real('position').notNull(),
    title: text('title').notNull(),
    wikidataId: text('wikidata_id'),
    openLibraryId: text('open_library_id'),
  },
  (t) => [uniqueIndex('series_volumes_series_position_idx').on(t.seriesId, t.position)],
);

export const books = sqliteTable(
  'books',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    title: text('title').notNull(),
    authors: text('authors', { mode: 'json' }).$type<string[]>().notNull(),
    description: text('description'),
    coverUrl: text('cover_url'),
    coverSource: text('cover_source', { enum: COVER_SOURCES }),
    googleBooksId: text('google_books_id'),
    /** Name of a cover the reader uploaded. It is shown instead of coverUrl, which stays as it was. */
    uploadedCover: text('uploaded_cover'),
    /** When Google Books was last asked for a cover; null means not yet. */
    coverCheckedAt: text('cover_checked_at'),
    pageCount: integer('page_count'),
    isbn13: text('isbn13'),
    /** Open Library work id, such as OL59863W. */
    openLibraryId: text('open_library_id'),
    wikidataId: text('wikidata_id'),
    seriesId: integer('series_id').references(() => series.id, { onDelete: 'set null' }),
    seriesPosition: real('series_position'),
    shelf: text('shelf', { enum: SHELVES }).notNull(),
    addedAt: text('added_at').notNull(),
    /** Calendar dates as YYYY-MM-DD. */
    startedAt: text('started_at'),
    finishedAt: text('finished_at'),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    uniqueIndex('books_open_library_id_idx').on(t.openLibraryId),
    index('books_shelf_idx').on(t.shelf),
    index('books_series_idx').on(t.seriesId),
    check('books_shelf_check', sql`${t.shelf} in ('to_read', 'reading', 'read')`),
  ],
);

export type BookRow = typeof books.$inferSelect;
export type SeriesRow = typeof series.$inferSelect;
export type SeriesVolumeRow = typeof seriesVolumes.$inferSelect;
