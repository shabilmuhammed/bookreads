# Shabil Reads

A personal library for the books you have read, are reading and want to read. Books from the
same series stack into one card on each shelf; standalone books get their own card. A Stats
tab counts the books you finish each year.

The interface was designed first on a canvas (screens, palette and type). This repository holds
the web app in `web/` (React) and the API in `server/`.

## Running it

```bash
npm install
npm run db:seed      # optional: the sample library from the design, 29 books
npm run build        # builds the web app into web/dist
npm start            # the app and its API on http://127.0.0.1:8787
```

While working on the code, run `npm run dev:api` and `npm run dev:web` in two terminals and open
http://127.0.0.1:5173; Vite reloads on every change and forwards `/api` to the API.

On a phone the app shows a bottom bar and sheets that slide up; on a computer, top tabs and side
sheets. If the API has an `API_TOKEN`, the app asks for it once and keeps it in the browser.
Books without a cover get a stand-in cover in the palette's colours. Any book can have a cover of
your own: open it and choose Change cover, or add a picture when you enter a book by hand.

## Server

TypeScript on Node 22, with [Hono](https://hono.dev) for HTTP and SQLite through
[Drizzle](https://orm.drizzle.team) and libSQL. The database is a single file by default, and the
same code runs against a hosted [Turso](https://turso.tech) database by changing `DATABASE_URL`.

```bash
npm test
npm run typecheck    # server and web
```

Settings live in `server/.env` (copy `server/.env.example`). The ones that matter most:

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT`, `HOST` | `8787`, `127.0.0.1` | Where the API listens. |
| `DATABASE_URL` | `file:server/data/shabil-reads.db` | A local file, or a `libsql://` Turso URL with `DATABASE_AUTH_TOKEN`. |
| `API_TOKEN` | unset | When set, every route except `/api/health` needs `Authorization: Bearer <token>`. Set it before the API is reachable from anywhere but your own machine. |
| `LOOKUP_USER_AGENT` | generic | Wikidata and Open Library ask apps to identify themselves. Wikimedia's policy asks for a contact address, and requests without one get stricter rate limits, so add one here. |
| `TZ` | system | The time zone used when a book is stamped as started or finished today. |

Behind an HTTPS proxy, run Node with `NODE_USE_ENV_PROXY=1` so outgoing lookups use it.

### Where book data comes from

- **Search, covers, overviews and page counts:** [Open Library](https://openlibrary.org).
- **Series:** [Wikidata](https://www.wikidata.org), through its regular API at
  `www.wikidata.org`. The book's item (matched by its Open Library id) says which series it
  belongs to and its number in it, and the series' other numbered members fill in the volumes you
  have not added yet. Requests go out one at a time, as Wikimedia asks, and a search checks the
  series of its top six results in two requests. If Wikidata answers "too many requests", the
  server stops asking for as long as it is told to and uses the fallback below meanwhile.
- **When Wikidata has nothing:** the series most of the book's Open Library editions name, such as
  "Earthsea Cycle (2)". Publisher lines like "Penguin classics" are left out.
- **Manual entry** works for anything neither source knows, including putting a book in a series
  by hand. Series names are matched loosely, so "The Earthsea Cycle" joins an existing "Earthsea".

### API

All routes are under `/api` and speak JSON.

| Route | What it does |
| --- | --- |
| `GET /library` | The three shelves as cards, newest activity first. A series card holds that series' books on the shelf, front book first, and a `strip` with every known volume and its state (`read`, `reading`, `to_read`, `not_added`). |
| `GET /books?shelf=` | Books, optionally from one shelf (`to_read`, `reading`, `read`). |
| `GET /books/:id` | One book. |
| `POST /books` | Add a book: `{ "source": "openlibrary", "openLibraryId": "OL59801W", "shelf": "to_read" }` looks it up and finds its series; `{ "source": "manual", "title": …, "authors": […], "series": { "name": …, "position": 2 } }` takes what you give it. The answer has the book and a `placement` such as "The Tombs of Atuan joined your Earthsea stack in To read." |
| `PATCH /books/:id` | Change shelf, dates, details or series. Moving to Reading stamps today as the start date, moving to Read stamps today as the finish date, moving back to To read clears both, unless you send dates yourself. |
| `POST /covers` | Store a cover: the body is a JPEG of up to 2 MB, and the answer is `{ "uploadedCover": "<name>" }`. Send that `uploadedCover` when adding a book by hand or in a `PATCH` to use it; `null` goes back to the cover from before. |
| `DELETE /books/:id` | Remove a book. |
| `GET /series/:id` | A series with every known volume, whether it is in the library, and counts by state. |
| `GET /stats` | Books and pages finished per year, from the first finished book to this year, with this year's change from last year. |
| `GET /search?q=&limit=` | Open Library results, with the series of the top few, whether you already have each book, and how many books of its series you already have on each shelf. |
| `GET /health` | `{ "ok": true }`, never behind the token. |

Duplicates are refused with 409: the same Open Library work, or the same title by the same
author, however either is written.

Errors come back as `{ "error": "<code>", "message": … }` with status 400 (`invalid_request`, plus
`issues` per field), 401, 404 (`not_found`), 409 (`conflict`, with `existingId`) or 502
(`lookup_failed`, when Open Library or Wikidata cannot be reached).

### Not done yet

- Re-reads: a book has one start and one finish date, and moving it back to To read clears them.
- Covers from Open Library and Google Books are links, not stored copies.
- A picture you uploaded stays in storage after you replace it or remove the book.
- There are no user accounts; the optional token protects a single library.

## Deploying on Vercel

The live copy runs on Vercel as project `shabil-reads`. `vercel.json` builds the web app into `web/dist` and sends every `/api/*` request to one function, `api/index.ts`, which runs `server/src/vercel.ts`.

Vercel Functions keep no files, so the SQLite database is one file in a private Vercel Blob store (`shabil-reads-library`). Each function instance keeps a copy in `/tmp`, downloads it again when its ETag changes, and writes it back after every change, only if the ETag still matches. That suits one person's library; it is not built for many people editing at once.

Settings on the project: `BLOB_READ_WRITE_TOKEN` (set by the Blob store), `API_TOKEN` (the app asks for it once per browser before showing the library), `CORS_ORIGIN`.

## How covers stay fast

- Book and series panels open from the library already on the page, without another request.
- Once the library has loaded, the browser quietly downloads the covers that are not on screen yet (skipped when the reader has asked to save data).
- Open Library covers are served from `/covers/ol/<id>.jpg` (`api/cover.ts`), because their own address forwards to archive.org, which is slow. Vercel's CDN and the browser keep each one for a year.
- Google Books covers load straight from Google. Google marks them private with a one-day limit, so only the reader's browser keeps them, never this server.
- Covers you upload are shrunk to at most 800 × 1200 in the browser, then stored as files next to the library (`server/data/covers` on your own machine, the Blob store on Vercel) and served from `/covers/my/<name>.jpg`. The name comes from the picture, so it is cached for a year too. The book's usual cover is kept underneath, and Google Books checks never replace yours.
- The last library is kept in the browser and shown at once on the next visit while the fresh one loads.
