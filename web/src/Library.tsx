import { useState, type CSSProperties, type ReactNode } from 'react';
import type { BookDTO, Card, LibraryView, StripItem } from './api';
import { books, dayOf, jacketLook, number, plain, seriesCaption, spineClass, spineLook, spineTitle, spineWidth, stripLabel, thickness } from './format';
import { PlusIcon } from './Icons';
import { Perch } from './Owl';
import { Branch, Edge, Sky } from './Scene';

type Look = { title: string; authors: string[]; coverUrl: string | null; seriesId: number | null };

const lookOf = (b: BookDTO): Look => ({ title: b.title, authors: b.authors, coverUrl: b.coverUrl, seriesId: b.series?.id ?? null });
const nth = (i: number) => ({ '--i': i }) as CSSProperties;

/** A cover: the real one when we have it, otherwise a stand-in in the app's colours. */
export function Jacket({ book }: { book: Look }) {
  const [broken, setBroken] = useState(false);
  if (book.coverUrl && !broken) {
    return (
      <div className="jacket photo" aria-hidden="true">
        <img src={book.coverUrl} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} />
      </div>
    );
  }
  const look = jacketLook(book.title, book.seriesId);
  const v4 = look.layout === 'v4';
  return (
    <div className={`jacket ${look.layout}`} style={{ background: look.bg, color: look.fg }} aria-hidden="true">
      <span className="mk" style={{ background: v4 ? 'transparent' : look.mark, borderColor: v4 ? look.mark : 'transparent' }} />
      <span className="t">{book.title}</span>
      <span className="a">{book.authors[0] ?? ''}</span>
    </div>
  );
}

export const Thumb = ({ book }: { book: Look }) => <div className="thumb"><Jacket book={book} /></div>;

/** The series marker: one little spine per volume, wider for longer books. */
export function Strip({ name, strip, big }: { name: string; strip: StripItem[]; big?: boolean }) {
  return (
    <div className={big ? 'strip big' : 'strip'} role="img" aria-label={stripLabel(name, strip)}>
      {strip.map((s, i) => (
        <span key={`${s.position}-${s.bookId ?? i}`} className={spineClass(s.state)} style={{ width: spineWidth(s.pageCount) }} />
      ))}
    </div>
  );
}

/** The owl's cushion, for shelves where it would otherwise have to stand. */
const Seat = ({ id }: { id: string }) => (
  <div className="seat" aria-hidden="true">
    <Perch id={id} />
    <svg viewBox="0 0 120 30"><path d="M9 7q51-8 102 0-5 9 0 18-51 6-102 0 5-9 0-18Z" fill="var(--cushion)" /><path d="M30 24q30 4 60 0" fill="none" stroke="var(--cushion-2)" strokeWidth="3" strokeLinecap="round" /><g fill="#FFC629"><circle cx="7" cy="6" r="4.5" /><circle cx="113" cy="6" r="4.5" /><circle cx="7" cy="26" r="4" /><circle cx="113" cy="26" r="4" /></g></svg>
  </div>
);

// ---------- Reading: the branch ----------

function Nook({ cards, counts, picked, onPick, onOpen, onFinish, onAdd }: {
  cards: Card[];
  picked: number | null;
  onPick: (id: number) => void;
  counts: LibraryView['counts'];
  onOpen: (card: Card) => void;
  onFinish: (b: BookDTO) => void;
  onAdd: () => void;
}) {
  const open = cards.flatMap((card) => card.books.map((book) => ({ book, card })));
  const now = open.find((o) => o.book.id === picked) ?? open[0];
  const day = now ? dayOf(now.book.startedAt) : null;
  const facts = now
    ? [day && `Day ${day}`, now.book.pageCount && `${number(now.book.pageCount)} pages`, now.card.series && now.book.series && `${seriesCaption([now.book.series.position], now.card.series.total)}, ${now.card.series.name}`].filter(Boolean)
    : [];
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

  return (
    <section className="nook" id="reading" aria-labelledby="h-reading">
      <Sky />
      <div className="wrap nook-in">
        <div className="nook-text" key={now?.book.id ?? 'none'}>
          {now ? (
            <>
              <h2 id="h-reading"><span className="vh">Reading: </span>{now.book.title}</h2>
              <p className="by">{now.book.authors.join(', ')}</p>
              {facts.length > 0 && <ul className="facts">{facts.map((f) => <li key={String(f)}>{f}</li>)}</ul>}
              {now.book.description && <p className="about">{plain(now.book.description)}</p>}
              <div className="row">
                <button className="btn" type="button" onClick={() => onFinish(now.book)}>I finished it</button>
                <button className="btn ghost" type="button" onClick={() => onOpen({ ...now.card, series: null, books: [now.book] })}>Details</button>
              </div>
            </>
          ) : (
            <>
              <h2 id="h-reading">Nothing open right now</h2>
              <p className="about">The branch is free. Start something from To read, or add the book in your bag.</p>
              <div className="row"><button className="btn" type="button" onClick={onAdd}><PlusIcon /> Add a book</button></div>
            </>
          )}
        </div>
        <div className="stage">
          <div className="standing">
            {open.slice(0, 4).map(({ book }) => (
              <button
                key={book.id}
                type="button"
                className={book.id === now?.book.id ? 'stander on' : 'stander'}
                aria-label={book.id === now?.book.id ? `Open ${book.title}` : `Show ${book.title}`}
                onClick={() => (book.id === now?.book.id ? onOpen({ ...now.card, series: null, books: [book] }) : onPick(book.id))}
              >
                <Jacket book={lookOf(book)} />
              </button>
            ))}
            <Perch id="reading" />
          </div>
          <Branch />
        </div>
        <nav className="jumps" aria-label="Shelves">
          <button type="button" onClick={() => jump('to_read')}>To read <b>{counts.to_read}</b></button>
          <button type="button" onClick={() => jump('read')}>Read <b>{counts.read}</b></button>
        </nav>
      </div>
      <Edge to="var(--to-read)" />
    </section>
  );
}

// ---------- To read: covers facing out on a ledge ----------

function Ledge({ cards, count, justAdded, onOpen, onStart, onAdd }: {
  cards: Card[];
  count: number;
  justAdded: number | null;
  onOpen: (card: Card) => void;
  onStart: (b: BookDTO) => void;
  onAdd: () => void;
}) {
  return (
    <section className="ledge-band" id="to_read" aria-labelledby="h-to_read">
      <div className="wrap">
        <Heading id="h-to_read" title="To read" note={count ? `${books(count)} waiting` : 'Nothing waiting yet'} />
        <div className="ledge">
          {cards.map((card, i) => {
            const front = card.books[0]!;
            const rest = card.books.slice(1, 3);
            return (
              <article className={card.books.some((b) => b.id === justAdded) ? 'facing landed' : 'facing'} style={nth(i)} key={card.key}>
                <div className="face">
                  {rest.map((b, d) => <div className={`behind b${d + 1}`} key={b.id}><Jacket book={lookOf(b)} /></div>)}
                  <Jacket book={lookOf(front)} />
                </div>
                <div className="facing-text">
                  <h3><button className="hit" type="button" onClick={() => onOpen(card)}>{front.title}</button></h3>
                  <p className="by">{front.authors.join(', ')}</p>
                  {front.description && <p className="about">{plain(front.description)}</p>}
                  {card.series && (
                    <div className="series">
                      <Strip name={card.series.name} strip={card.series.strip} />
                      <p className="cap">{seriesCaption(card.series.positions, card.series.total)} · {card.series.name}</p>
                    </div>
                  )}
                  <button className="btn small above" type="button" onClick={() => onStart(front)}>Start reading</button>
                </div>
              </article>
            );
          })}
          <div className="facing spare">
            <button className="slot" type="button" onClick={onAdd}>
              <PlusIcon size={26} />
              <span>What’s next?</span>
            </button>
            <Seat id="to_read" />
          </div>
        </div>
      </div>
      <Edge to="var(--read)" flip />
    </section>
  );
}

// ---------- Read: the bookcase ----------

function Unit({ card, i, justAdded, onOpen, onBook }: { card: Card; i: number; justAdded: number | null; onOpen: (card: Card) => void; onBook: (id: number) => void }) {
  const front = card.books[0]!;
  const look = card.series ? spineLook(card.series.id) : null;
  const byId = new Map(card.books.map((b) => [b.id, b]));
  return (
    <article className={card.books.some((b) => b.id === justAdded) ? 'unit landed' : 'unit'} style={nth(i)}>
      <div className="stand">
        <button className="front" type="button" aria-label={card.series ? `Open the ${card.series.name} series` : `Open ${front.title}`} onClick={() => onOpen(card)}>
          <Jacket book={lookOf(front)} />
        </button>
        {card.series?.strip.filter((s) => s.bookId !== front.id).map((s, n) => {
          const book = s.bookId !== null ? byId.get(s.bookId) : undefined;
          if (book && look) {
            return (
              <button
                key={book.id}
                type="button"
                className="tome"
                style={{ width: thickness(s.pageCount), background: look.bg, color: look.fg, '--mark': look.mark } as CSSProperties}
                aria-label={`Open ${book.title}`}
                onClick={() => onBook(book.id)}
              >
                <span className="tome-t" style={{ '--len': spineTitle(book.title, card.series!.name).length } as CSSProperties}>{spineTitle(book.title, card.series!.name)}</span>
                {s.position !== null && <span className="tome-n">{s.position}</span>}
              </button>
            );
          }
          return <span key={`gap-${n}`} className={`gap ${s.state}`} title={`${s.title}: ${s.state === 'not_added' ? 'not added' : s.state === 'to_read' ? 'to read' : 'reading'}`}>{s.position ?? ''}</span>;
        })}
      </div>
      <div className="plate">
        <h3>{card.series && card.books.length > 1 ? card.series.name : front.title}</h3>
        <p>{card.series ? seriesCaption(card.series.positions, card.series.total) : front.authors[0]}</p>
      </div>
    </article>
  );
}

function Bookcase({ cards, count, justAdded, onOpen, onBook }: {
  cards: Card[];
  count: number;
  justAdded: number | null;
  onOpen: (card: Card) => void;
  onBook: (id: number) => void;
}) {
  const limit = 36;
  const [all, setAll] = useState(false);
  const shown = all ? cards : cards.slice(0, limit);
  const items: ReactNode[] = shown.map((card, i) => <Unit key={card.key} card={card} i={i} justAdded={justAdded} onOpen={onOpen} onBook={onBook} />);
  items.splice(Math.min(4, items.length), 0, <Seat key="seat" id="read" />);
  return (
    <section className="case-band" id="read" aria-labelledby="h-read">
      <div className="wrap">
        <Heading id="h-read" title="Read" note={count ? `${books(count)} finished` : 'The first one you finish goes here'} />
        <div className="case">{items}</div>
        {cards.length > limit && (
          <button className="btn more" type="button" onClick={() => setAll((v) => !v)}>{all ? 'Show fewer' : `Show all ${count}`}</button>
        )}
      </div>
    </section>
  );
}

const Heading = ({ id, title, note }: { id: string; title: string; note: string }) => (
  <header className="heading"><h2 id={id}>{title}</h2><p>{note}</p></header>
);

export function LibraryPage({ library, picked, onPick, justAdded, onOpen, onBook, onFinish, onStart, onAdd }: {
  library: LibraryView;
  /** Which open book is in front, when there are several. */
  picked: number | null;
  onPick: (id: number) => void;
  justAdded: number | null;
  onOpen: (card: Card) => void;
  onBook: (id: number) => void;
  onFinish: (b: BookDTO) => void;
  onStart: (b: BookDTO) => void;
  onAdd: () => void;
}) {
  const { shelves, counts } = library;
  return (
    <main>
      <Nook cards={shelves.reading} counts={counts} picked={picked} onPick={onPick} onOpen={onOpen} onFinish={onFinish} onAdd={onAdd} />
      <Ledge cards={shelves.to_read} count={counts.to_read} justAdded={justAdded} onOpen={onOpen} onStart={onStart} onAdd={onAdd} />
      <Bookcase cards={shelves.read} count={counts.read} justAdded={justAdded} onOpen={onOpen} onBook={onBook} />
    </main>
  );
}

