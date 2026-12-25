import { and, count, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { coverUrl as googleCoverUrl } from '../lookup/googleBooks.js';
import type { Db } from '../db/index.js';
import type {
  BookDTO,
  CoverSource,
  Card,
  LibraryView,
  Placement,
  SeriesView,
  Shelf,
  Stats,
  StripItem,
  VolumeState,
  YearStats,
} from '../api-types.js';
import { SHELVES } from '../api-types.js';
import { books, series, seriesVolumes, type BookRow, type SeriesRow, type SeriesVolumeRow } from '../db/schema.js';
import { ConflictError, InvalidRequestError, NotFoundError } from './errors.js';
import { uploadUrl } from './uploads.js';
import { datesForShelf, localDate, SHELF_LABELS, seriesNameKey } from './rules.js';

export interface SeriesVolumeInput {
  position: number;
  title: string;
  wikidataId?: string | null;
  openLibraryId?: string | null;
}

export interface SeriesInput {
  name: string;
  wikidataId?: string | null;
  /** The series' known volumes. When given, they replace the stored list. */
  volumes?: SeriesVolumeInput[];
}

export interface NewBook {
  title: string;
  authors: string[];
  description?: string | null;
  coverUrl?: string | null;
  coverSource?: CoverSource | null;
  googleBooksId?: string | null;
  /** Name of an uploaded cover, shown instead of coverUrl. */
  uploadedCover?: string | null;
  /** Set when the cover lookup has run, so the background check skips the book. */
  coverCheckedAt?: string | null;
  pageCount?: number | null;
  isbn13?: string | null;
  openLibraryId?: string | null;
  wikidataId?: string | null;
  series?: (SeriesInput & { position: number | null }) | null;
  shelf: Shelf;
  startedAt?: string | null;
  finishedAt?: string | null;
}

export interface BookPatch {
  title?: string;
  authors?: string[];
  description?: string | null;
  coverUrl?: string | null;
  /** Name of an uploaded cover; null goes back to the cover from before. */
  uploadedCover?: string | null;
  pageCount?: number | null;
  shelf?: Shelf;
  startedAt?: string | null;
  finishedAt?: string | null;
  /** Put the book in a series by name (null takes it out of any series). */
  series?: { name: string; position: number | null } | null;
}

type Shelves<T> = Record<Shelf, T>;

const emptyShelves = <T>(make: () => T): Shelves<T> => ({ to_read: make(), reading: make(), read: make() });

export class LibraryService {
  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private stamp() {
    const now = this.now();
    return { iso: now.toISOString(), today: localDate(now) };
  }

  // ---------- series ----------

  /** Finds or creates a series, matching on Wikidata id first and then on its name. */
  async upsertSeries(input: SeriesInput): Promise<SeriesRow> {
    const name = input.name.trim();
    if (!name) throw new InvalidRequestError('A series needs a name');
    const nameKey = seriesNameKey(name) || name.toLowerCase();
    const wikidataId = input.wikidataId ?? null;

    let row: SeriesRow | undefined;
    if (wikidataId) {
      row = (await this.db.select().from(series).where(eq(series.wikidataId, wikidataId)).limit(1))[0];
    }
    if (!row) {
      const sameName = await this.db.select().from(series).where(eq(series.nameKey, nameKey));
      row = sameName.find((s) => !wikidataId || !s.wikidataId || s.wikidataId === wikidataId);
      if (row && wikidataId && !row.wikidataId) {
        row = (await this.db.update(series).set({ wikidataId }).where(eq(series.id, row.id)).returning())[0];
      }
    }
    if (!row) {
      row = (
        await this.db
          .insert(series)
          .values({ name, nameKey, wikidataId, createdAt: this.stamp().iso })
          .returning()
      )[0];
    }
    if (!row) throw new Error('Could not save the series');

    if (input.volumes && input.volumes.length > 0) {
      const byPosition = new Map<number, SeriesVolumeInput>();
      for (const v of input.volumes) if (!byPosition.has(v.position)) byPosition.set(v.position, v);
      const seriesId = row.id;
      await this.db.batch([
        this.db.delete(seriesVolumes).where(eq(seriesVolumes.seriesId, seriesId)),
        this.db.insert(seriesVolumes).values(
          [...byPosition.values()].map((v) => ({
            seriesId,
            position: v.position,
            title: v.title,
            wikidataId: v.wikidataId ?? null,
            openLibraryId: v.openLibraryId ?? null,
          })),
        ),
      ]);
    }
    return row;
  }

  async findSeries(match: { wikidataId?: string | null; name?: string | null }): Promise<SeriesRow | null> {
    if (match.wikidataId) {
      const row = (await this.db.select().from(series).where(eq(series.wikidataId, match.wikidataId)).limit(1))[0];
      if (row) return row;
    }
    if (match.name) {
      const key = seriesNameKey(match.name);
      if (key) {
        const row = (await this.db.select().from(series).where(eq(series.nameKey, key)).limit(1))[0];
        if (row) return row;
      }
    }
    return null;
  }

  // ---------- books ----------

  async findByOpenLibraryId(openLibraryId: string): Promise<BookRow | null> {
    return (await this.db.select().from(books).where(eq(books.openLibraryId, openLibraryId)).limit(1))[0] ?? null;
  }

  /** A book already in the library with this Open Library id, or with the same title by the same author. */
  async findDuplicate(input: { title: string; authors: string[]; openLibraryId?: string | null }): Promise<BookRow | null> {
    if (input.openLibraryId) {
      const byId = await this.findByOpenLibraryId(input.openLibraryId);
      if (byId) return byId;
    }
    const titleKey = bookTitleKey(input.title);
    const authorKeys = new Set(input.authors.map(personKey));
    const rows = await this.db.select().from(books);
    return (
      rows.find(
        (r) =>
          bookTitleKey(r.title) === titleKey &&
          (authorKeys.size === 0 || r.authors.length === 0 || r.authors.some((a) => authorKeys.has(personKey(a)))),
      ) ?? null
    );
  }

  async addBook(input: NewBook): Promise<{ book: BookDTO; placement: Placement }> {
    const existing = await this.findDuplicate(input);
    if (existing) throw new ConflictError(`${existing.title} is already in your library`, existing.id);
    const { iso, today } = this.stamp();
    const seriesRow = input.series ? await this.upsertSeries(input.series) : null;
    const dates = datesForShelf(
      input.shelf,
      { shelf: null, startedAt: null, finishedAt: null },
      { startedAt: input.startedAt, finishedAt: input.finishedAt },
      today,
    );

    let joinedStack = false;
    if (seriesRow) {
      const mates = await this.db
        .select({ id: books.id })
        .from(books)
        .where(and(eq(books.seriesId, seriesRow.id), eq(books.shelf, input.shelf)))
        .limit(1);
      joinedStack = mates.length > 0;
    }

    const row = (
      await this.db
        .insert(books)
        .values({
          title: input.title.trim(),
          authors: input.authors.map((a) => a.trim()).filter(Boolean),
          description: input.description ?? null,
          coverUrl: input.coverUrl ?? null,
          coverSource: input.coverUrl ? (input.coverSource ?? 'manual') : null,
          googleBooksId: input.coverUrl ? (input.googleBooksId ?? null) : null,
          uploadedCover: input.uploadedCover ?? null,
          coverCheckedAt: input.coverCheckedAt ?? null,
          pageCount: input.pageCount ?? null,
          isbn13: input.isbn13 ?? null,
          openLibraryId: input.openLibraryId ?? null,
          wikidataId: input.wikidataId ?? null,
          seriesId: seriesRow?.id ?? null,
          seriesPosition: seriesRow ? (input.series?.position ?? null) : null,
          shelf: input.shelf,
          addedAt: iso,
          startedAt: dates.startedAt,
          finishedAt: dates.finishedAt,
          updatedAt: iso,
        })
        .returning()
    )[0];
    if (!row) throw new Error('Could not save the book');

    const book = toDTO(row, seriesRow ? new Map([[seriesRow.id, seriesRow]]) : new Map());
    return { book, placement: placementFor(book, joinedStack) };
  }

  async getBook(id: number): Promise<BookDTO> {
    const row = (await this.db.select().from(books).where(eq(books.id, id)).limit(1))[0];
    if (!row) throw new NotFoundError('Book');
    return toDTO(row, await this.seriesById(row.seriesId ? [row.seriesId] : []));
  }

  async listBooks(shelf?: Shelf): Promise<BookDTO[]> {
    const rows = shelf
      ? await this.db.select().from(books).where(eq(books.shelf, shelf))
      : await this.db.select().from(books);
    const seriesMap = await this.seriesById([...new Set(rows.flatMap((r) => (r.seriesId ? [r.seriesId] : [])))]);
    return rows.sort(shelfOrder).map((r) => toDTO(r, seriesMap));
  }

  async updateBook(id: number, patch: BookPatch): Promise<BookDTO> {
    const current = (await this.db.select().from(books).where(eq(books.id, id)).limit(1))[0];
    if (!current) throw new NotFoundError('Book');
    const { iso, today } = this.stamp();
    const shelf = patch.shelf ?? current.shelf;

    if (shelf !== 'read' && patch.finishedAt) {
      throw new InvalidRequestError('Only a book on the Read shelf can have a finish date');
    }
    if (shelf === 'to_read' && patch.startedAt) {
      throw new InvalidRequestError('A book on the To read shelf has no start date');
    }

    const dates =
      patch.shelf && patch.shelf !== current.shelf
        ? datesForShelf(shelf, current, { startedAt: patch.startedAt, finishedAt: patch.finishedAt }, today)
        : {
            startedAt: patch.startedAt !== undefined ? patch.startedAt : current.startedAt,
            finishedAt: patch.finishedAt !== undefined ? patch.finishedAt : current.finishedAt,
          };
    if (shelf === 'read' && !dates.finishedAt) {
      throw new InvalidRequestError('A book on the Read shelf needs a finish date');
    }

    let seriesFields: { seriesId: number | null; seriesPosition: number | null } | undefined;
    if (patch.series === null) {
      seriesFields = { seriesId: null, seriesPosition: null };
    } else if (patch.series) {
      const s = await this.upsertSeries({ name: patch.series.name });
      seriesFields = { seriesId: s.id, seriesPosition: patch.series.position };
    }

    const row = (
      await this.db
        .update(books)
        .set({
          ...(patch.title !== undefined && { title: patch.title.trim() }),
          ...(patch.authors !== undefined && { authors: patch.authors.map((a) => a.trim()).filter(Boolean) }),
          ...(patch.description !== undefined && { description: patch.description }),
          ...(patch.coverUrl !== undefined && {
            coverUrl: patch.coverUrl,
            coverSource: patch.coverUrl ? ('manual' as const) : null,
            googleBooksId: null,
            uploadedCover: null,
            // A cover you set yourself stays; clearing it lets the cover check look again.
            coverCheckedAt: patch.coverUrl ? iso : null,
          }),
          ...(patch.uploadedCover !== undefined && { uploadedCover: patch.uploadedCover }),
          ...(patch.pageCount !== undefined && { pageCount: patch.pageCount }),
          ...seriesFields,
          shelf,
          startedAt: dates.startedAt,
          finishedAt: dates.finishedAt,
          updatedAt: iso,
        })
        .where(eq(books.id, id))
        .returning()
    )[0];
    if (!row) throw new NotFoundError('Book');
    if (seriesFields && current.seriesId && current.seriesId !== seriesFields.seriesId) {
      await this.dropSeriesIfUnused(current.seriesId);
    }
    return toDTO(row, await this.seriesById(row.seriesId ? [row.seriesId] : []));
  }

  /**
   * Books whose cover has not been checked with Google Books yet, most recent first, the
   * order the library shows them in.
   */
  async booksNeedingCoverCheck(limit: number): Promise<BookRow[]> {
    return this.db
      .select()
      .from(books)
      .where(isNull(books.coverCheckedAt))
      .orderBy(desc(sql`coalesce(${books.finishedAt}, ${books.startedAt}, ${books.addedAt})`), desc(books.id))
      .limit(limit);
  }

  async countBooksNeedingCoverCheck(): Promise<number> {
    const [row] = await this.db.select({ n: count() }).from(books).where(isNull(books.coverCheckedAt));
    return row?.n ?? 0;
  }

  /** Record the outcome of a cover check: a new cover, or just that the check ran. */
  async setCover(
    id: number,
    cover: { coverUrl: string; coverSource: CoverSource; googleBooksId: string | null } | null,
  ): Promise<void> {
    const { iso } = this.stamp();
    await this.db
      .update(books)
      .set({ ...(cover ?? {}), coverCheckedAt: iso, ...(cover && { updatedAt: iso }) })
      .where(eq(books.id, id));
  }

  async deleteBook(id: number): Promise<void> {
    const row = (await this.db.delete(books).where(eq(books.id, id)).returning())[0];
    if (!row) throw new NotFoundError('Book');
    if (row.seriesId) await this.dropSeriesIfUnused(row.seriesId);
  }

  /** Removes a series that no book uses and that has no known volume list of its own. */
  private async dropSeriesIfUnused(seriesId: number) {
    const used = await this.db.select({ id: books.id }).from(books).where(eq(books.seriesId, seriesId)).limit(1);
    if (used.length) return;
    const volumes = await this.db
      .select({ id: seriesVolumes.id })
      .from(seriesVolumes)
      .where(eq(seriesVolumes.seriesId, seriesId))
      .limit(1);
    if (volumes.length) return;
    await this.db.delete(series).where(eq(series.id, seriesId));
  }

  // ---------- views ----------

  /** The three shelves as cards: books of one series on one shelf share a card, others get their own. */
  async library(): Promise<LibraryView> {
    const { rows, seriesMap, volumesBySeries } = await this.loadAll();
    const byShelf = emptyShelves<BookRow[]>(() => []);
    for (const r of rows) byShelf[r.shelf].push(r);

    const shelves = emptyShelves<Card[]>(() => []);
    for (const shelf of SHELVES) {
      const groups: BookRow[][] = [];
      const bySeries = new Map<number, BookRow[]>();
      for (const r of byShelf[shelf].sort(shelfOrder)) {
        if (r.seriesId === null) {
          groups.push([r]);
          continue;
        }
        const group = bySeries.get(r.seriesId);
        if (group) group.push(r);
        else {
          const fresh = [r];
          bySeries.set(r.seriesId, fresh);
          groups.push(fresh);
        }
      }
      shelves[shelf] = groups.map((group) => {
        const first = group[0]!;
        if (first.seriesId === null) {
          return { key: `book:${first.id}`, kind: 'book', books: [toDTO(first, seriesMap)], series: null };
        }
        const s = seriesMap.get(first.seriesId)!;
        const sorted = [...group].sort(byPosition);
        const volumes = volumesBySeries.get(s.id) ?? [];
        return {
          key: `series:${s.id}:${shelf}`,
          kind: 'series',
          books: sorted.map((r) => toDTO(r, seriesMap)),
          series: {
            id: s.id,
            name: s.name,
            positions: sorted.map((r) => r.seriesPosition),
            total: volumes.length || null,
            strip: buildStrip(volumes, rows.filter((r) => r.seriesId === s.id)).map(({ book: _book, ...item }) => item),
          },
        };
      });
    }
    return {
      shelves,
      counts: {
        to_read: byShelf.to_read.length,
        reading: byShelf.reading.length,
        read: byShelf.read.length,
        all: rows.length,
      },
    };
  }

  /** A series with all its known volumes and where each one stands. */
  async getSeries(id: number): Promise<SeriesView> {
    const s = (await this.db.select().from(series).where(eq(series.id, id)).limit(1))[0];
    if (!s) throw new NotFoundError('Series');
    const members = await this.db.select().from(books).where(eq(books.seriesId, id));
    const volumes = await this.db.select().from(seriesVolumes).where(eq(seriesVolumes.seriesId, id));
    const seriesMap = new Map([[s.id, s]]);
    const strip = buildStrip(volumes, members);
    const counts: Record<VolumeState, number> = { read: 0, reading: 0, to_read: 0, not_added: 0 };
    for (const v of strip) counts[v.state] += 1;
    return {
      id: s.id,
      name: s.name,
      wikidataId: s.wikidataId,
      total: volumes.length || null,
      counts,
      volumes: strip.map(({ book, ...item }) => ({ ...item, book: book ? toDTO(book, seriesMap) : null })),
    };
  }

  /** Books finished per year, from the first finished book to this year. */
  async stats(): Promise<Stats> {
    const rows = await this.db.select().from(books).where(eq(books.shelf, 'read'));
    const currentYear = this.now().getFullYear();
    const finished = rows
      .filter((r): r is BookRow & { finishedAt: string } => !!r.finishedAt)
      .map((r) => ({ row: r, year: Number(r.finishedAt.slice(0, 4)), month: Number(r.finishedAt.slice(5, 7)) }));

    const firstYear = finished.length ? Math.min(...finished.map((f) => f.year)) : null;
    const lastYear = Math.max(currentYear, ...finished.map((f) => f.year));
    const years: YearStats[] = [];
    if (firstYear !== null) {
      for (let year = lastYear; year >= firstYear; year--) {
        const inYear = finished
          .filter((f) => f.year === year)
          .sort((a, b) => a.row.finishedAt.localeCompare(b.row.finishedAt) || a.row.id - b.row.id);
        years.push({
          year,
          count: inYear.length,
          pages: sumPages(inYear.map((f) => f.row)),
          books: inYear.map((f) => ({
            id: f.row.id,
            title: f.row.title,
            authors: f.row.authors,
            pageCount: f.row.pageCount,
            finishedAt: f.row.finishedAt,
            month: f.month,
          })),
        });
      }
    }
    const thisYear = years.find((y) => y.year === currentYear);
    const lastYearStats = years.find((y) => y.year === currentYear - 1);
    return {
      currentYear,
      thisYear: {
        year: currentYear,
        count: thisYear?.count ?? 0,
        pages: thisYear?.pages ?? 0,
        changeFromLastYear: lastYearStats ? (thisYear?.count ?? 0) - lastYearStats.count : null,
      },
      totals: { count: finished.length, pages: sumPages(finished.map((f) => f.row)), since: firstYear },
      years,
    };
  }

  /** How many books of a series are in the library, for search results ("joins your Earthsea stack"). */
  async seriesPresence(seriesId: number, shelf?: Shelf): Promise<number> {
    const where = shelf
      ? and(eq(books.seriesId, seriesId), eq(books.shelf, shelf))
      : eq(books.seriesId, seriesId);
    return (await this.db.select({ id: books.id }).from(books).where(where)).length;
  }

  /** Library books matching Open Library ids, for marking search results already owned. */
  async booksByOpenLibraryIds(ids: string[]): Promise<Map<string, BookRow>> {
    if (ids.length === 0) return new Map();
    const rows = await this.db.select().from(books).where(inArray(books.openLibraryId, ids));
    return new Map(rows.map((r) => [r.openLibraryId!, r]));
  }

  async countBooks(): Promise<number> {
    return (await this.db.select({ id: books.id }).from(books)).length;
  }

  async clear(): Promise<void> {
    await this.db.batch([this.db.delete(books), this.db.delete(seriesVolumes), this.db.delete(series)]);
  }

  private async loadAll() {
    const [rows, allSeries, volumes] = await Promise.all([
      this.db.select().from(books),
      this.db.select().from(series),
      this.db.select().from(seriesVolumes),
    ]);
    const seriesMap = new Map(allSeries.map((s) => [s.id, s]));
    const volumesBySeries = new Map<number, SeriesVolumeRow[]>();
    for (const v of volumes) {
      const list = volumesBySeries.get(v.seriesId);
      if (list) list.push(v);
      else volumesBySeries.set(v.seriesId, [v]);
    }
    return { rows, seriesMap, volumesBySeries };
  }

  private async seriesById(ids: number[]): Promise<Map<number, SeriesRow>> {
    if (ids.length === 0) return new Map();
    const rows = await this.db.select().from(series).where(inArray(series.id, ids));
    return new Map(rows.map((s) => [s.id, s]));
  }
}

// ---------- helpers ----------

function toDTO(r: BookRow, seriesMap: Map<number, SeriesRow>): BookDTO {
  const s = r.seriesId ? seriesMap.get(r.seriesId) : undefined;
  return {
    id: r.id,
    title: r.title,
    authors: r.authors,
    description: r.description,
    // Google covers are built from the volume id, so their size can change in one place.
    coverUrl: r.uploadedCover
      ? uploadUrl(r.uploadedCover)
      : r.coverSource === 'google' && r.googleBooksId
        ? googleCoverUrl(r.googleBooksId)
        : r.coverUrl,
    coverSource: r.uploadedCover ? 'upload' : r.coverSource,
    googleBooksId: r.googleBooksId,
    pageCount: r.pageCount,
    isbn13: r.isbn13,
    openLibraryId: r.openLibraryId,
    wikidataId: r.wikidataId,
    shelf: r.shelf,
    addedAt: r.addedAt,
    startedAt: r.startedAt,
    finishedAt: r.finishedAt,
    series: s ? { id: s.id, name: s.name, position: r.seriesPosition } : null,
  };
}

function placementFor(book: BookDTO, joinedStack: boolean): Placement {
  const shelfLabel = SHELF_LABELS[book.shelf];
  if (!book.series) {
    return { shelf: book.shelf, series: null, message: `${book.title} has its own card in ${shelfLabel}.` };
  }
  // "your Broken Earth stack" reads better than "your The Broken Earth stack".
  const name = book.series.name.replace(/^the\s+/i, '');
  return {
    shelf: book.shelf,
    series: { ...book.series, joinedStack },
    message: joinedStack
      ? `${book.title} joined your ${name} stack in ${shelfLabel}.`
      : `${book.title} starts a new ${name} stack in ${shelfLabel}.`,
  };
}

/** Newest activity first: last finished on Read, last started on Reading, last added on To read. */
function activityKey(r: BookRow): string {
  if (r.shelf === 'read') return r.finishedAt ?? r.updatedAt;
  if (r.shelf === 'reading') return r.startedAt ?? r.addedAt;
  return r.addedAt;
}

function shelfOrder(a: BookRow, b: BookRow): number {
  return activityKey(b).localeCompare(activityKey(a)) || b.id - a.id;
}

function byPosition(a: BookRow, b: BookRow): number {
  return (a.seriesPosition ?? Number.POSITIVE_INFINITY) - (b.seriesPosition ?? Number.POSITIVE_INFINITY) || a.id - b.id;
}

/** Every known volume of a series, merged with the library's books in it, in series order. */
function buildStrip(volumes: SeriesVolumeRow[], members: BookRow[]): (StripItem & { book: BookRow | null })[] {
  const used = new Set<number>();
  const items: (StripItem & { book: BookRow | null })[] = [...volumes]
    .sort((a, b) => a.position - b.position)
    .map((v) => {
      const book =
        members.find(
          (b) =>
            !used.has(b.id) &&
            ((v.openLibraryId && b.openLibraryId === v.openLibraryId) ||
              (v.wikidataId && b.wikidataId === v.wikidataId)),
        ) ?? members.find((b) => !used.has(b.id) && b.seriesPosition === v.position);
      if (book) used.add(book.id);
      return {
        position: v.position,
        title: book?.title ?? v.title,
        pageCount: book?.pageCount ?? null,
        state: book ? book.shelf : 'not_added',
        bookId: book?.id ?? null,
        openLibraryId: book?.openLibraryId ?? v.openLibraryId,
        book: book ?? null,
      };
    });
  for (const b of members) {
    if (used.has(b.id)) continue;
    items.push({
      position: b.seriesPosition,
      title: b.title,
      pageCount: b.pageCount,
      state: b.shelf,
      bookId: b.id,
      openLibraryId: b.openLibraryId,
      book: b,
    });
  }
  return items.sort((a, b) => (a.position ?? Number.POSITIVE_INFINITY) - (b.position ?? Number.POSITIVE_INFINITY));
}

function sumPages(rows: BookRow[]): number {
  return rows.reduce((total, r) => total + (r.pageCount ?? 0), 0);
}

/** Title for duplicate checks: case, punctuation, accents and a leading article ignored. */
function bookTitleKey(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^(the|a|an) /, '');
}

/** An author's name for duplicate checks: "N. K. Jemisin" and "N.K. Jemisin" match. */
function personKey(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, '');
}
