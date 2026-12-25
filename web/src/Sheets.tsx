import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { api, ApiError, type BookDTO, type SearchResultDTO, type SeriesView, type Shelf } from './api';
import type { Shelves } from './shelves';
import { finishedLine, plain, SHELF_LABELS, SHELF_ORDER, seriesCaption, today } from './format';
import { coverFromFile } from './coverFile';
import { BackIcon, ChevronDown, CloseIcon, PictureIcon, PlusIcon, SearchIcon } from './Icons';
import { Jacket, Strip, Thumb } from './Library';
import { OwlFace } from './Owl';

export interface Actions {
  move: (book: { id: number; title: string }, shelf: Shelf) => Promise<void>;
  setFinished: (book: { id: number; title: string }, date: string) => Promise<void>;
  remove: (book: { id: number; title: string }) => Promise<void>;
  addFromOpenLibrary: (openLibraryId: string, shelf: Shelf) => Promise<boolean>;
  addManual: (input: Parameters<typeof api.addManual>[0], cover?: Blob | null) => Promise<boolean>;
  /** Gives a book your own cover, or with null goes back to the one it had. */
  setCover: (book: { id: number; title: string }, jpeg: Blob | null) => Promise<void>;
  say: (text: string) => void;
}

/** A dialog that slides in from the right, or up from the bottom on a phone. */
function Sheet({ labelledBy, onClose, children }: { labelledBy: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus() ?? ref.current?.querySelector<HTMLElement>('button')?.focus();
    // The page behind stays put. Making up for the scrollbar keeps it from jumping sideways.
    const page = document.documentElement;
    const bar = window.innerWidth - page.clientWidth;
    page.style.overflow = 'hidden';
    if (bar > 0) document.body.style.paddingRight = `${bar}px`;
    return () => {
      page.style.overflow = '';
      document.body.style.paddingRight = '';
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  // Heard on the whole page: a button that goes away when pressed leaves nothing in the sheet focused.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <>
      <div
        ref={ref}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
      >
        <div className="grab" aria-hidden="true" />
        <div className="closer">
          <button className="iconbtn" type="button" aria-label="Close" onClick={onClose}><CloseIcon /></button>
        </div>
        {children}
      </div>
      <button className="scrim" type="button" aria-label="Close" tabIndex={-1} onClick={onClose} />
    </>
  );
}

function Loading() {
  return (
    <div className="peek" aria-label="Loading" role="status"><OwlFace size={72} /></div>
  );
}

function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    load()
      .then((d) => live && (setData(d), setError(null)))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, error };
}

/** A button that asks for a picture: the photo library, camera or files on a phone. */
function PictureButton({ label, disabled, onPicture, onProblem }: {
  label: string;
  disabled?: boolean;
  onPicture: (jpeg: Blob) => void | Promise<void>;
  onProblem: (message: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button className="btn ghost small" type="button" aria-disabled={disabled} onClick={() => !disabled && input.current?.click()}>
        <PictureIcon />
        {label}
      </button>
      <input
        ref={input}
        className="vh"
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden="true"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // So the same file can be picked again.
          if (!file) return;
          let jpeg: Blob;
          try {
            jpeg = await coverFromFile(file);
          } catch (err) {
            return onProblem((err as Error).message);
          }
          await onPicture(jpeg);
        }}
      />
    </>
  );
}

// ---------- book ----------

/** The overview. A long one is cut short, so the shelf buttons stay near the top. */
function About({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 520;
  return (
    <div className="bk-about">
      <p className={long && !open ? 'cut' : undefined}>{text}</p>
      {long && <button className="textbtn" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Read more'}</button>}
    </div>
  );
}

export function BookSheet({
  id, shelves, version, actions, onClose, onBack, onSeries,
}: {
  id: number;
  shelves: Shelves;
  version: number;
  actions: Actions;
  onClose: () => void;
  onBack: (() => void) | null;
  onSeries: (seriesId: number) => void;
}) {
  const known = shelves.books.get(id);
  const { data: fetched, error } = useLoad<BookDTO | null>(() => (known ? Promise.resolve(null) : api.book(id)), [id, version, !known]);
  const book = known ?? fetched;
  const series = book?.series ? shelves.series.get(book.series.id) : undefined;
  const [confirming, setConfirming] = useState(false);
  const [covering, setCovering] = useState(false);
  const setCover = async (jpeg: Blob | null) => {
    setCovering(true);
    await actions.setCover(book!, jpeg);
    setCovering(false);
  };

  return (
    <Sheet labelledBy="bk-title" onClose={onClose}>
      <div className="sheet-top">
        {onBack && book?.series && (
          <button className="btn ghost" type="button" onClick={onBack}>
            <BackIcon />
            {book.series.name.replace(/^the\s+/i, '')}
          </button>
        )}
      </div>
      {error && !book && <p className="empty">{error}</p>}
      {!book && !error && <Loading />}
      {book && (
        <>
          <div className={`bk-head s-${book.shelf}`}>
            <Jacket book={{ title: book.title, authors: book.authors, coverUrl: book.coverUrl, seriesId: book.series?.id ?? null }} now />
            <div className="bk-id">
              <h2 id="bk-title">{book.title}</h2>
              <p>{book.authors.join(', ')}</p>
              {book.shelf === 'read' && <p>{finishedLine(book.finishedAt)}</p>}
              {book.coverSource === 'google' && book.googleBooksId && (
                <a
                  className="credit"
                  href={`https://books.google.com/books?id=${encodeURIComponent(book.googleBooksId)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Cover from Google Books
                </a>
              )}
            </div>
          </div>
          <div className="cover-tools">
            <PictureButton label={covering ? 'Saving…' : book.coverUrl ? 'Change cover' : 'Add a cover'} disabled={covering} onPicture={setCover} onProblem={actions.say} />
            {book.coverSource === 'upload' && (
              <button className="textbtn" type="button" disabled={covering} onClick={() => setCover(null)}>Remove my cover</button>
            )}
          </div>
          {book.series && (
            <div className="series" style={{ marginTop: 22 }}>
              {series && <Strip name={series.name} strip={series.volumes} />}
              <p className="cap">
                {seriesCaption([book.series.position], series?.total ?? null)} · {book.series.name}
              </p>
              {!onBack && (
                <button className="textbtn" type="button" style={{ alignSelf: 'flex-start' }} onClick={() => onSeries(book.series!.id)}>
                  See the whole series
                </button>
              )}
            </div>
          )}
          {book.description && <About text={plain(book.description)} />}
          <p className="lab" id="bk-shelf" style={{ marginTop: book.description ? 0 : 26 }}>Shelf</p>
          <div className="seg" role="group" aria-labelledby="bk-shelf">
            {SHELF_ORDER.map((s) => (
              <button key={s} type="button" aria-pressed={book.shelf === s} onClick={() => book.shelf !== s && actions.move(book, s)}>
                {SHELF_LABELS[s]}
              </button>
            ))}
          </div>
          {book.shelf === 'read' && (
            <div className="date-row">
              <label className="lab" htmlFor="bk-finished" style={{ margin: 0 }}>Finished on</label>
              <input
                id="bk-finished"
                className="input"
                type="date"
                max={today()}
                defaultValue={book.finishedAt ?? ''}
                key={book.finishedAt}
                onChange={(e) => e.target.value && e.target.value !== book.finishedAt && actions.setFinished(book, e.target.value)}
              />
            </div>
          )}
          <div className="sheet-actions">
            {confirming ? (
              <>
                <span>Remove {book.title} from your library?</span>
                <button className="btn" type="button" onClick={() => actions.remove(book)}>Remove</button>
                <button className="textbtn" type="button" onClick={() => setConfirming(false)}>Keep it</button>
              </>
            ) : (
              <button className="textbtn danger" type="button" onClick={() => setConfirming(true)}>Remove from library</button>
            )}
          </div>
        </>
      )}
    </Sheet>
  );
}

// ---------- series ----------

export function SeriesSheet({
  id, shelves, version, actions, onClose, onBook,
}: {
  id: number;
  shelves: Shelves;
  version: number;
  actions: Actions;
  onClose: () => void;
  onBook: (bookId: number) => void;
}) {
  const known = shelves.series.get(id);
  const { data: fetched, error } = useLoad<SeriesView | null>(() => (known ? Promise.resolve(null) : api.series(id)), [id, version, !known]);
  const series = known ?? fetched;
  const author = series?.volumes.find((v) => v.book)?.book?.authors ?? [];
  const summary = series
    ? [
        series.counts.read && `${series.counts.read} read`,
        series.counts.reading && `${series.counts.reading} reading`,
        series.counts.to_read && `${series.counts.to_read} to read`,
        series.counts.not_added && `${series.counts.not_added} not added`,
      ]
        .filter(Boolean)
        .join(', ')
    : '';

  return (
    <Sheet labelledBy="sr-title" onClose={onClose}>
      <div className="sheet-top">
        {author.length > 0 && <p className="muted by">Series by {author.join(', ')}</p>}
      </div>
      {error && !series && <p className="empty">{error}</p>}
      {!series && !error && <Loading />}
      {series && (
        <>
          <h2 id="sr-title" className="sr-name">{series.name}</h2>
          <div style={{ marginTop: 24 }}>
            <Strip name={series.name} strip={series.volumes} big />
          </div>
          <p className="cap" style={{ marginTop: 14 }}>
            {series.volumes.length} books: {summary}
          </p>
          <ul className="legend" aria-hidden="true">
            <li><span className="spine read" />Read</li>
            <li><span className="spine reading" />Reading</li>
            <li><span className="spine" />To read</li>
            <li><span className="spine none" />Not added</li>
          </ul>
          <ol className="vols">
            {series.volumes.map((v, i) => (
              <li className="vol" style={{ '--i': i } as CSSProperties} key={`${v.position}-${v.bookId ?? i}`}>
                <div>
                  {v.book ? (
                    <Thumb book={{ title: v.book.title, authors: v.book.authors, coverUrl: v.book.coverUrl, seriesId: series.id }} />
                  ) : (
                    <div className="ghostcover" aria-hidden="true">{v.position ?? '?'}</div>
                  )}
                </div>
                <div style={{ minWidth: 0 }}>
                  <p className="vol-n">
                    {v.position !== null ? `Book ${v.position}` : 'Unnumbered'}
                    {v.pageCount ? ` · ${v.pageCount} pages` : ''}
                  </p>
                  {v.book ? (
                    <button className="vol-t" type="button" onClick={() => onBook(v.book!.id)}>{v.title}</button>
                  ) : (
                    <p className="vol-t">{v.title}</p>
                  )}
                </div>
                <div>
                  {v.book ? (
                    <span className="selectwrap">
                      <select
                        className="pick"
                        value={v.book.shelf}
                        aria-label={`Shelf for ${v.title}`}
                        onChange={(e) => actions.move(v.book!, e.target.value as Shelf)}
                      >
                        {SHELF_ORDER.map((s) => <option key={s} value={s}>{SHELF_LABELS[s]}</option>)}
                      </select>
                      <ChevronDown />
                    </span>
                  ) : (
                    <button
                      className="btn ghost"
                      type="button"
                      aria-label={`Add ${v.title} to To read`}
                      onClick={() =>
                        v.openLibraryId
                          ? actions.addFromOpenLibrary(v.openLibraryId, 'to_read')
                          : actions.addManual({ title: v.title, authors: author, series: { name: series.name, position: v.position }, shelf: 'to_read' })
                      }
                    >
                      <PlusIcon size={16} />
                      Add
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </Sheet>
  );
}

// ---------- add ----------

function whereItGoes(r: SearchResultDTO, shelf: Shelf): string {
  if (!r.series) return r.seriesChecked ? 'Gets its own card.' : '';
  const short = r.series.name.replace(/^the\s+/i, '');
  if (r.librarySeries && r.librarySeries.onShelves[shelf] > 0) return `Joins your ${short} stack.`;
  if (r.librarySeries) return `Grouped with your other ${short} books.`;
  return `Starts a new ${short} stack.`;
}

function seriesNote(r: SearchResultDTO): string | null {
  if (!r.series) return r.seriesChecked ? 'Not part of a series.' : null;
  if (r.series.position === null) return `In ${r.series.name}.`;
  return `Book ${r.series.position}${r.series.total ? ` of ${r.series.total}` : ''} in ${r.series.name}.`;
}

export function AddSheet({
  initialQuery, actions, onClose, onOpenBook,
}: {
  initialQuery: string;
  actions: Actions;
  onClose: () => void;
  onOpenBook: (id: number) => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [shelf, setShelf] = useState<Shelf>('to_read');
  const [results, setResults] = useState<SearchResultDTO[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'searching' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  const [adding, setAdding] = useState<string | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setStatus('idle');
      setResults(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setStatus('searching');
      api
        .search(q, controller.signal)
        .then(({ results }) => {
          setResults(results);
          setStatus('done');
        })
        .catch((e: Error) => {
          if (e.name === 'AbortError') return;
          setError(e instanceof ApiError && e.status === 502 ? 'Open Library did not answer. Try again in a moment, or add the book by hand below.' : e.message);
          setStatus('error');
        });
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const add = async (r: SearchResultDTO) => {
    setAdding(r.openLibraryId);
    await actions.addFromOpenLibrary(r.openLibraryId, shelf);
    setAdding(null);
  };

  return (
    <Sheet labelledBy="add-title" onClose={onClose}>
      <div className="sheet-top">
        <h2 id="add-title">Add a book</h2>
      </div>
      <label className="lab" htmlFor="add-q">Title, author or ISBN</label>
      <div className="field">
        <SearchIcon />
        <input id="add-q" type="search" autoComplete="off" data-autofocus value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <p className="lab" id="add-to" style={{ marginTop: 22 }}>Add to</p>
      <div className="seg" role="group" aria-labelledby="add-to">
        {SHELF_ORDER.map((s) => (
          <button key={s} type="button" aria-pressed={shelf === s} onClick={() => setShelf(s)}>{SHELF_LABELS[s]}</button>
        ))}
      </div>

      <div aria-live="polite">
        {status === 'idle' && <p className="search-note">Search Open Library. Books from a series you already have join their stack.</p>}
        {status === 'searching' && !results && (
          <div style={{ marginTop: 24 }}>
            <Loading />
          </div>
        )}
        {status === 'error' && <p className="search-note">{error}</p>}
        {status === 'done' && results?.length === 0 && <p className="search-note">No match for “{query.trim()}”. Try another spelling, or add it by hand below.</p>}
      </div>

      {results && results.length > 0 && status !== 'error' && (
        <ul className="results" style={{ opacity: status === 'searching' ? 0.55 : 1 }}>
          {results.map((r, i) => (
            <li className="res" style={{ '--i': i } as CSSProperties} key={r.openLibraryId}>
              <Thumb book={{ title: r.title, authors: r.authors, coverUrl: r.coverUrl, seriesId: null }} />
              <div className="res-body">
                <div>
                  <p className="res-t">{r.title}</p>
                  <p className="res-meta">{[r.authors.slice(0, 2).join(', '), r.firstPublishYear].filter(Boolean).join(' · ')}</p>
                </div>
                {(seriesNote(r) || (!r.inLibrary && whereItGoes(r, shelf))) && (
                  <p className="cap">
                    {seriesNote(r)} {!r.inLibrary && <strong>{whereItGoes(r, shelf)}</strong>}
                  </p>
                )}
                {r.inLibrary ? (
                  <button className="textbtn" type="button" onClick={() => onOpenBook(r.inLibrary!.bookId)}>
                    On your shelf: {SHELF_LABELS[r.inLibrary.shelf]}
                  </button>
                ) : (
                  <button className="btn" type="button" disabled={adding !== null} onClick={() => add(r)}>
                    <PlusIcon />
                    {adding === r.openLibraryId ? 'Adding…' : `Add to ${SHELF_LABELS[shelf]}`}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <ManualForm shelf={shelf} initialTitle={query} actions={actions} open={status === 'error' || (status === 'done' && results?.length === 0)} />
    </Sheet>
  );
}

function ManualForm({ shelf, initialTitle, actions, open }: { shelf: Shelf; initialTitle: string; actions: Actions; open: boolean }) {
  const [busy, setBusy] = useState(false);
  const [cover, setCover] = useState<{ jpeg: Blob; url: string } | null>(null);
  useEffect(() => () => void (cover && URL.revokeObjectURL(cover.url)), [cover]);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    const pages = Number(text('pages'));
    const position = Number(text('position'));
    setBusy(true);
    await actions.addManual({
      title: text('title'),
      authors: text('authors').split(',').map((a) => a.trim()).filter(Boolean),
      pageCount: pages > 0 ? Math.round(pages) : null,
      series: text('series') ? { name: text('series'), position: position > 0 ? position : null } : null,
      shelf,
    }, cover?.jpeg);
    setBusy(false);
  };
  return (
    <details className="manual" open={open || undefined}>
      <summary>Can’t find it? Add it by hand</summary>
      <form className="form" onSubmit={submit}>
        <label className="full">
          Title
          <input className="input" name="title" required defaultValue={initialTitle} />
        </label>
        <label className="full">
          Author <span className="hint">separate several with commas</span>
          <input className="input" name="authors" />
        </label>
        <label>
          Pages
          <input className="input" name="pages" type="number" min={1} inputMode="numeric" />
        </label>
        <span />
        <label>
          Series <span className="hint">if any</span>
          <input className="input" name="series" />
        </label>
        <label>
          Book number
          <input className="input" name="position" type="number" min={0} step="any" inputMode="decimal" />
        </label>
        <div className="full cover-field" role="group" aria-label="Cover">
          <div className="cover-pick" aria-hidden="true">{cover && <img src={cover.url} alt="" />}</div>
          <div className="cover-tools">
            <p className="lab">Cover <span className="hint">optional</span></p>
            <PictureButton
              label={cover ? 'Change image' : 'Upload image'}
              disabled={busy}
              onPicture={(jpeg) => setCover({ jpeg, url: URL.createObjectURL(jpeg) })}
              onProblem={actions.say}
            />
            {cover && <button className="textbtn" type="button" disabled={busy} onClick={() => setCover(null)}>Remove</button>}
          </div>
        </div>
        <div className="full">
          <button className="btn" type="submit" disabled={busy}>
            <PlusIcon />
            {busy ? 'Adding…' : `Add to ${SHELF_LABELS[shelf]}`}
          </button>
        </div>
      </form>
    </details>
  );
}
