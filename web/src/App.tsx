import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, token, type BookDTO, type Card, type LibraryView, type Shelf, type Stats } from './api';
import { SHELF_LABELS } from './format';
import { PlusIcon, SearchIcon, SpinesMark, StatsIcon } from './Icons';
import { LibraryBands } from './Library';
import { AddSheet, BookSheet, SeriesSheet, type Actions } from './Sheets';
import { StatsView } from './Stats';

type View = 'library' | 'stats';
type SheetState =
  | { kind: 'book'; id: number; fromSeries: number | null }
  | { kind: 'series'; id: number }
  | { kind: 'add'; query: string }
  | null;

const viewFromHash = (): View => (window.location.hash === '#/stats' ? 'stats' : 'library');

export function App() {
  const [view, setViewState] = useState<View>(viewFromHash);
  const [shelf, setShelf] = useState<Shelf | 'all'>('all');
  const [library, setLibrary] = useState<LibraryView | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [problem, setProblem] = useState<{ kind: 'token' | 'offline'; message: string } | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [toast, setToast] = useState<{ n: number; text: string } | null>(null);
  const [justAdded, setJustAdded] = useState<number | null>(null);
  const [version, setVersion] = useState(0);
  const [headerQuery, setHeaderQuery] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const onHash = () => setViewState(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const setView = (v: View) => {
    window.location.hash = v === 'stats' ? '#/stats' : '#/';
    setSheet(null);
  };

  const fail = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) setProblem({ kind: 'token', message: 'This library is locked. Enter its access token.' });
    else if (e instanceof ApiError && e.status === 0) setProblem({ kind: 'offline', message: e.message });
    else throw e;
  }, []);

  const load = useCallback(async () => {
    try {
      const [lib, st] = await Promise.all([api.library(), api.stats()]);
      setLibrary(lib);
      setStats(st);
      setProblem(null);
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  useEffect(() => {
    void load();
  }, [load]);

  // Once the library is on screen, let the server look for better covers a few books at a
  // time, and show each batch as it lands. Stops when nothing is left or nothing changes.
  const coverCheck = useRef(false);
  const libraryShown = library !== null;
  useEffect(() => {
    if (!libraryShown || coverCheck.current) return;
    coverCheck.current = true;
    void (async () => {
      try {
        for (let round = 0; round < 20; round++) {
          const { checked, remaining } = await api.checkCovers();
          if (checked > 0) setLibrary(await api.library());
          if (checked === 0 || remaining === 0) break;
        }
      } catch {
        // Covers are a nicety; the library works without them.
      }
    })();
  }, [libraryShown]);

  const notify = (text: string, bookId?: number) => {
    clearTimeout(toastTimer.current);
    setToast((t) => ({ n: (t?.n ?? 0) + 1, text }));
    if (bookId !== undefined) setJustAdded(bookId);
    toastTimer.current = setTimeout(() => {
      setToast(null);
      setJustAdded(null);
    }, 4200);
  };

  /** Runs a change, then reloads everything and tells open sheets to reload too. */
  const change = async (work: () => Promise<void>) => {
    try {
      await work();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.body.existingId) {
        notify(e.message);
        setSheet({ kind: 'book', id: e.body.existingId, fromSeries: null });
        return;
      }
      if (e instanceof ApiError) {
        notify(e.body.issues?.[0]?.message ?? e.message);
        if (e.status === 401 || e.status === 0) fail(e);
        return;
      }
      throw e;
    }
    await load();
    setVersion((v) => v + 1);
  };

  const actions: Actions = {
    move: (book, s) =>
      change(async () => {
        await api.update(book.id, { shelf: s });
        notify(`${book.title} moved to ${SHELF_LABELS[s]}.`, book.id);
      }),
    setFinished: (book, date) =>
      change(async () => {
        await api.update(book.id, { finishedAt: date });
        notify(`Finish date for ${book.title} saved.`);
      }),
    remove: (book) =>
      change(async () => {
        await api.remove(book.id);
        setSheet(null);
        notify(`${book.title} is off your shelves.`);
      }),
    addFromOpenLibrary: async (openLibraryId, s) => {
      let ok = false;
      await change(async () => {
        const res = await api.addFromOpenLibrary(openLibraryId, s);
        ok = true;
        setSheet((cur) => (cur?.kind === 'add' ? null : cur));
        notify(res.placement.message, res.book.id);
      });
      return ok;
    },
    addManual: async (input) => {
      let ok = false;
      await change(async () => {
        const res = await api.addManual(input);
        ok = true;
        setSheet((cur) => (cur?.kind === 'add' ? null : cur));
        notify(res.placement.message, res.book.id);
      });
      return ok;
    },
  };

  const openCard = (card: Card) =>
    setSheet(card.series ? { kind: 'series', id: card.series.id } : { kind: 'book', id: card.books[0]!.id, fromSeries: null });
  const openAdd = () => setSheet({ kind: 'add', query: headerQuery.trim() || '' });
  const finish = (b: BookDTO) => actions.move(b, 'read');

  if (problem?.kind === 'token') return <TokenGate message={problem.message} onSaved={load} />;

  const counts = library?.counts;
  const chips: { id: Shelf | 'all'; label: string; n: number; key?: string }[] = counts
    ? [
        { id: 'all', label: 'All', n: counts.all },
        { id: 'reading', label: 'Reading', n: counts.reading, key: '#96D1AA' },
        { id: 'to_read', label: 'To read', n: counts.to_read, key: '#ECF7F2' },
        { id: 'read', label: 'Read', n: counts.read, key: '#112F2C' },
      ]
    : [];

  return (
    <div className="root">
      <div className="app" inert={sheet !== null}>
        <header className="wrap head">
          <a className="mark" href="#/" style={{ color: 'inherit', textDecoration: 'none' }} aria-label="Shabil Reads, library">
            <SpinesMark />
            <span>Shabil Reads</span>
          </a>
          <nav className="views" aria-label="Views">
            <button className="view" type="button" aria-pressed={view === 'library'} onClick={() => setView('library')}>
              <SpinesMark width={16} accent={false} /> <span>Library</span>
            </button>
            <button className="view" type="button" aria-pressed={view === 'stats'} onClick={() => setView('stats')}>
              <StatsIcon /> <span>Stats</span>
            </button>
          </nav>
          <form
            className="find"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              openAdd();
            }}
          >
            <SearchIcon />
            <label htmlFor="hq" className="vh">Add a book by title, author or ISBN</label>
            <input id="hq" type="text" placeholder="Add a book: title, author or ISBN" value={headerQuery} onChange={(e) => setHeaderQuery(e.target.value)} />
            <button className="btn" type="submit"><PlusIcon />Add</button>
          </form>
          <button className="btn add-short" type="button" onClick={openAdd}><PlusIcon />Add</button>
        </header>

        {problem?.kind === 'offline' && (
          <div className="state">
            <h2>The library is not answering</h2>
            <p>{problem.message} Check that the server is running, then try again.</p>
            <button className="btn" type="button" onClick={() => void load()}>Try again</button>
          </div>
        )}

        {!problem && !library && (
          <div className="state">
            <div className="loading-dots" role="status" aria-label="Opening your library"><span /><span /><span /></div>
          </div>
        )}

        {!problem && library && view === 'library' && (
          <>
            {counts!.all > 0 && (
              <div className="wrap chips" role="group" aria-label="Shelves">
                {chips.map((c) => (
                  <button key={c.id} className="chip" type="button" aria-pressed={shelf === c.id} onClick={() => setShelf(c.id)}>
                    {c.key ? <span className="key" style={{ background: c.key }} /> : <SpinesMark width={15} />}
                    <span>{c.label}</span>
                    <span className="n">{c.n}</span>
                  </button>
                ))}
              </div>
            )}
            <LibraryBands library={library} shelf={shelf} justAdded={justAdded} onOpen={openCard} onFinish={finish} onAdd={openAdd} />
            {counts!.all > 0 && (
              <footer className="wrap credits">
                Covers from <a href="https://openlibrary.org" target="_blank" rel="noreferrer">Open Library</a> and{' '}
                <a href="https://books.google.com" target="_blank" rel="noreferrer">Google Books</a>
              </footer>
            )}
          </>
        )}

        {!problem && stats && view === 'stats' && (
          <StatsView stats={stats} onOpenBook={(id) => setSheet({ kind: 'book', id, fromSeries: null })} />
        )}

        <nav className="tabbar" aria-label="Views">
          <button className="tb" type="button" aria-pressed={view === 'library'} onClick={() => setView('library')}>
            <SpinesMark width={21} accent={false} />
            <span>Library</span>
          </button>
          <button className="tb" type="button" aria-pressed={view === 'stats'} onClick={() => setView('stats')}>
            <StatsIcon size={22} />
            <span>Stats</span>
          </button>
        </nav>
      </div>

      {sheet?.kind === 'book' && (
        <BookSheet
          id={sheet.id}
          version={version}
          actions={actions}
          onClose={() => setSheet(null)}
          onBack={sheet.fromSeries !== null ? () => setSheet({ kind: 'series', id: sheet.fromSeries! }) : null}
          onSeries={(id) => setSheet({ kind: 'series', id })}
        />
      )}
      {sheet?.kind === 'series' && (
        <SeriesSheet
          id={sheet.id}
          version={version}
          actions={actions}
          onClose={() => setSheet(null)}
          onBook={(bookId) => setSheet({ kind: 'book', id: bookId, fromSeries: sheet.id })}
        />
      )}
      {sheet?.kind === 'add' && (
        <AddSheet
          initialQuery={sheet.query}
          actions={actions}
          onClose={() => setSheet(null)}
          onOpenBook={(id) => setSheet({ kind: 'book', id, fromSeries: null })}
        />
      )}

      <div aria-live="polite" role="status">
        {toast && (
          <div className="toast" key={toast.n}>
            <span className="dot" aria-hidden="true" />
            <span>{toast.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function TokenGate({ message, onSaved }: { message: string; onSaved: () => Promise<void> }) {
  const [value, setValue] = useState('');
  return (
    <div className="root">
      <div className="state">
        <SpinesMark width={40} />
        <h2>Shabil Reads</h2>
        <p>{message}</p>
        <form
          style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}
          onSubmit={(e) => {
            e.preventDefault();
            token.set(value.trim());
            void onSaved();
          }}
        >
          <label htmlFor="token" className="vh">Access token</label>
          <input id="token" className="input" style={{ width: 280 }} type="password" autoComplete="current-password" value={value} onChange={(e) => setValue(e.target.value)} />
          <button className="btn" type="submit">Open the library</button>
        </form>
      </div>
    </div>
  );
}
