import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { api, ApiError, token, type BookDTO, type Card, type LibraryView, type Shelf, type Stats } from './api';
import { SHELF_LABELS } from './format';
import { BooksIcon, PlusIcon, SearchIcon, TreeIcon } from './Icons';
import { LibraryPage } from './Library';
import { owlLines, useNight } from './nest';
import { Owl, OwlArt, OwlFace } from './Owl';
import { MoonIcon, SunIcon } from './Scene';
import { warmCovers } from './covers';
import { indexShelves, keepShelves, lastShelves } from './shelves';
import { AddSheet, BookSheet, SeriesSheet, type Actions } from './Sheets';
import { StatsView } from './Stats';

type View = 'library' | 'stats';
type SheetState =
  | { kind: 'book'; id: number; fromSeries: number | null }
  | { kind: 'series'; id: number }
  | { kind: 'add'; query: string }
  | null;

const viewFromHash = (): View => (window.location.hash === '#/stats' ? 'stats' : 'library');

/** A handful of leaves drifts down when you finish a book. */
const Leaves = () => (
  <div className="falling" aria-hidden="true">
    {Array.from({ length: 16 }, (_, i) => <i key={i} style={{ '--i': i, '--x': `${(i * 61) % 100}%`, '--d': `${((i * 7) % 10) / 9}s` } as CSSProperties} />)}
  </div>
);

export function App() {
  const [view, setViewState] = useState<View>(viewFromHash);
  const [night, setNight] = useNight();
  const [party, setParty] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const page = useRef<HTMLDivElement>(null);
  const [kept] = useState(lastShelves);
  const [library, setLibrary] = useState<LibraryView | null>(kept?.library ?? null);
  const [stats, setStats] = useState<Stats | null>(kept?.stats ?? null);
  /** True once the server has answered, so what is on screen is not from last time. */
  const [fresh, setFresh] = useState(false);
  const asked = useRef(0);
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
    if (e instanceof ApiError && e.status === 401) keepShelves(null);
    if (e instanceof ApiError && e.status === 401) setProblem({ kind: 'token', message: 'This library is locked. Enter its access token.' });
    else if (e instanceof ApiError) setProblem({ kind: 'offline', message: e.message });
    else throw e;
  }, []);

  const load = useCallback(async () => {
    const turn = ++asked.current;
    try {
      const [lib, st] = await Promise.all([api.library(), api.stats()]);
      setProblem(null);
      setFresh(true);
      if (turn !== asked.current) return; // A newer request is on its way; let that one win.
      setLibrary(lib);
      setStats(st);
      keepShelves({ library: lib, stats: st });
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
  useEffect(() => {
    if (!fresh || coverCheck.current) return;
    coverCheck.current = true;
    void (async () => {
      try {
        for (let round = 0; round < 20; round++) {
          const { checked, remaining } = await api.checkCovers();
          if (checked > 0) await load();
          if (checked === 0 || remaining === 0) break;
        }
      } catch {
        // Covers are a nicety; the library works without them.
      }
    })();
  }, [fresh, load]);

  const shelves = useMemo(() => indexShelves(library), [library]);
  // Covers behind spines and further down the page are fetched ahead of time, so opening a book is instant.
  useEffect(() => {
    if (fresh) warmCovers([...shelves.books.values()].map((b) => b.coverUrl));
  }, [fresh, shelves]);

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
        if (s === 'read') setParty((n) => n + 1);
        notify(s === 'read' ? `${book.title} is finished and on the shelf.` : s === 'reading' ? `${book.title} is on the branch. Happy reading.` : `${book.title} moved to ${SHELF_LABELS[s]}.`, book.id);
      }),
    setFinished: (book, date) =>
      change(async () => {
        await api.update(book.id, { finishedAt: date });
        notify(`Finish date for ${book.title} saved.`);
      }),
    setCover: (book, jpeg) =>
      change(async () => {
        const uploadedCover = jpeg && (await api.uploadCover(jpeg)).uploadedCover;
        await api.update(book.id, { uploadedCover });
        notify(jpeg ? `${book.title} has a new cover.` : `Your cover for ${book.title} is removed.`);
      }),
    say: notify,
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
    addManual: async (input, jpeg) => {
      let ok = false;
      await change(async () => {
        const res = await api.addManual(jpeg ? { ...input, ...(await api.uploadCover(jpeg)) } : input);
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

  const reading = library?.counts.reading ?? 0;
  const mood = night ? 'awake' : reading === 0 ? 'asleep' : 'drowsy';

  return (
    <div className={`root ${night ? 'night' : 'day'}`}>
      <div className={`app on-${view}`} ref={page} inert={sheet !== null}>
        <header className="wrap head">
          <a className="mark" href="#/" aria-label="Shabil Reads, library">
            <OwlFace size={44} />
            <span>Shabil Reads</span>
          </a>
          <h1 className="vh">{view === 'stats' ? 'Reading stats' : 'Library'}</h1>
          <nav className="views" aria-label="Views">
            <button type="button" aria-pressed={view === 'library'} onClick={() => setView('library')}><BooksIcon /><span>Library</span></button>
            <button type="button" aria-pressed={view === 'stats'} onClick={() => setView('stats')}><TreeIcon /><span>Stats</span></button>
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
            <input id="hq" type="text" placeholder="Title, author or ISBN" value={headerQuery} onChange={(e) => setHeaderQuery(e.target.value)} />
            <button className="btn small" type="submit"><PlusIcon />Add</button>
          </form>
          <button className="sunmoon" type="button" aria-label={night ? 'Switch to day' : 'Switch to night'} onClick={() => setNight(!night)}>
            <span key={String(night)}>{night ? <MoonIcon /> : <SunIcon />}</span>
          </button>
        </header>

        {problem?.kind === 'offline' && !library && (
          <div className="state">
            <div className="state-owl"><OwlArt mood="asleep" /></div>
            <h2>The library is not answering</h2>
            <p>{problem.message} Check that the server is running, then try again.</p>
            <button className="btn" type="button" onClick={() => void load()}>Try again</button>
          </div>
        )}

        {!problem && !library && (
          <div className="state"><div className="peek" role="status" aria-label="Opening your library"><OwlFace size={96} /></div></div>
        )}

        {problem?.kind === 'offline' && library && (
          <p className="wrap notice" role="alert">
            These are your shelves from last time. {problem.message} <button className="textbtn" type="button" onClick={() => void load()}>Try again</button>
          </p>
        )}
        {library && view === 'library' && (
          <LibraryPage
            library={library}
            picked={picked}
            onPick={setPicked}
            justAdded={justAdded}
            onOpen={openCard}
            onBook={(id) => setSheet({ kind: 'book', id, fromSeries: null })}
            onFinish={finish}
            onStart={(b) => actions.move(b, 'reading')}
            onAdd={openAdd}
          />
        )}
        {stats && view === 'stats' && (
          <StatsView stats={stats} onOpenBook={(id) => setSheet({ kind: 'book', id, fromSeries: null })} />
        )}
        {library && (
          <footer className="wrap credits">
            Covers from <a href="https://openlibrary.org" target="_blank" rel="noreferrer">Open Library</a> and{' '}
            <a href="https://books.google.com" target="_blank" rel="noreferrer">Google Books</a>
          </footer>
        )}

        {library && <Owl key={view} host={page} mood={mood} lines={owlLines(library, stats, picked)} cheer={toast?.n ?? 0} />}

        <nav className="tabbar" aria-label="Views">
          <button type="button" aria-pressed={view === 'library'} onClick={() => setView('library')}><BooksIcon size={24} /><span>Library</span></button>
          <button className="tab-add" type="button" aria-label="Add a book" onClick={openAdd}><PlusIcon size={26} /></button>
          <button type="button" aria-pressed={view === 'stats'} onClick={() => setView('stats')}><TreeIcon size={24} /><span>Stats</span></button>
        </nav>
      </div>

      {sheet?.kind === 'book' && (
        <BookSheet
          key={sheet.id}
          id={sheet.id}
          shelves={shelves}
          version={version}
          actions={actions}
          onClose={() => setSheet(null)}
          onBack={sheet.fromSeries !== null ? () => setSheet({ kind: 'series', id: sheet.fromSeries! }) : null}
          onSeries={(id) => setSheet({ kind: 'series', id })}
        />
      )}
      {sheet?.kind === 'series' && (
        <SeriesSheet
          key={sheet.id}
          id={sheet.id}
          shelves={shelves}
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

      {party > 0 && <Leaves key={party} />}
      <div aria-live="polite" role="status">
        {toast && (
          <div className="toast" key={toast.n}>
            <span className="toast-owl"><OwlFace size={46} /></span>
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
    <div className="root day">
      <div className="state">
        <OwlFace size={96} />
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
