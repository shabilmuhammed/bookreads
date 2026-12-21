import { useState, type CSSProperties } from 'react';
import type { BookDTO, Card, LibraryView, Shelf, StripItem } from './api';
import {
  BAND_COLOURS, books, jacketLook, SHELF_LABELS, seriesCaption, spineClass, spineWidth, stripLabel,
} from './format';
import { PlusIcon } from './Icons';

type Look = { title: string; authors: string[]; coverUrl: string | null; seriesId: number | null };

const lookOf = (b: BookDTO): Look => ({ title: b.title, authors: b.authors, coverUrl: b.coverUrl, seriesId: b.series?.id ?? null });

/** A cover: the real one when Open Library has it, otherwise a stand-in in Wada colours. */
export function Jacket({ book, avoid }: { book: Look; avoid?: string }) {
  const [broken, setBroken] = useState(false);
  if (book.coverUrl && !broken) {
    return (
      <div className="jacket photo" aria-hidden="true">
        <img src={book.coverUrl} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} />
      </div>
    );
  }
  const look = jacketLook(book.title, book.seriesId, avoid);
  const v4 = look.layout === 'v4';
  return (
    <div className={`jacket ${look.layout}`} style={{ background: look.bg, color: look.fg }} aria-hidden="true">
      <span className="mk" style={{ background: v4 ? 'transparent' : look.mark, borderColor: v4 ? look.mark : 'transparent' }} />
      <span className="t">{book.title}</span>
      <span className="a">{book.authors[0] ?? ''}</span>
    </div>
  );
}

export function Thumb({ book }: { book: Look }) {
  return (
    <div className="thumb">
      <Jacket book={book} />
    </div>
  );
}

function Pile({ card, shelf, justAdded }: { card: Card; shelf: Shelf; justAdded: number | null }) {
  const front = card.books[0]!;
  const backs = card.books.slice(1, 3).reverse();
  return (
    <div className="pile">
      {backs.map((b) => {
        const depth = card.books.indexOf(b);
        const look = jacketLook(b.title, b.series?.id ?? null, BAND_COLOURS[shelf]);
        return (
          <span
            key={b.id}
            className={`back b${depth}${b.coverUrl ? ' photo' : ''}${b.id === justAdded ? ' drop' : ''}`}
            style={b.coverUrl ? { backgroundImage: `url("${b.coverUrl}")` } : { background: look.bg }}
            aria-hidden="true"
          />
        );
      })}
      <Jacket book={lookOf(front)} avoid={BAND_COLOURS[shelf]} />
    </div>
  );
}

export function Strip({ name, strip, justAdded, big }: { name: string; strip: StripItem[]; justAdded?: number | null; big?: boolean }) {
  return (
    <div className={big ? 'strip big' : 'strip'} role="img" aria-label={stripLabel(name, strip)}>
      {strip.map((s, i) => (
        <span
          key={`${s.position}-${s.bookId ?? i}`}
          className={spineClass(s.state) + (s.bookId !== null && s.bookId === justAdded ? ' new' : '')}
          style={{ width: spineWidth(s.pageCount) }}
        />
      ))}
    </div>
  );
}

function SeriesBlock({ card, justAdded }: { card: Card; justAdded: number | null }) {
  const s = card.series!;
  return (
    <div className="series">
      <Strip name={s.name} strip={s.strip} justAdded={justAdded} />
      <p className="cap">
        {seriesCaption(s.positions, s.total)} · <em>{s.name}</em>
      </p>
    </div>
  );
}

const indexStyle = (i: number) => ({ '--i': i }) as CSSProperties;

interface BandProps {
  cards: Card[];
  justAdded: number | null;
  onOpen: (card: Card) => void;
}

export function ReadingBand({ cards, count, justAdded, onOpen, onFinish }: BandProps & { count: number; onFinish: (b: BookDTO) => void }) {
  return (
    <section style={{ background: '#96D1AA', color: '#112F2C' }} aria-labelledby="h-reading">
      <div className="wrap band">
        <div className="band-label">
          <h2 id="h-reading">Reading</h2>
          <p className="muted">{books(count)}</p>
        </div>
        <div className="now">
          {cards.map((card, i) => {
            const front = card.books[0]!;
            return (
              <article className="now-item" style={indexStyle(i)} key={card.key}>
                <Pile card={card} shelf="reading" justAdded={justAdded} />
                <div className="text">
                  <h3>
                    <button className="hit" type="button" onClick={() => onOpen(card)}>{front.title}</button>
                  </h3>
                  <span className="by muted">{front.authors.join(', ')}</span>
                  {front.description && <p className="about">{front.description}</p>}
                  {card.series && <SeriesBlock card={card} justAdded={justAdded} />}
                  <button className="btn ghost" type="button" onClick={() => onFinish(front)}>Mark as read</button>
                </div>
              </article>
            );
          })}
          {cards.length === 0 && <p className="empty">Nothing open right now. Start one from To read.</p>}
        </div>
      </div>
    </section>
  );
}

export function ShelfBand({
  shelf, cards, count, justAdded, onOpen, limit,
}: BandProps & { shelf: 'to_read' | 'read'; count: number; limit?: number }) {
  const [showAll, setShowAll] = useState(false);
  const dark = shelf === 'read';
  const visible = limit && !showAll ? cards.slice(0, limit) : cards;
  return (
    <section
      className={dark ? 'dark' : undefined}
      style={{ background: BAND_COLOURS[shelf], color: dark ? '#ECF7F2' : '#112F2C' }}
      aria-labelledby={`h-${shelf}`}
    >
      <div className="wrap band">
        <div className="band-label">
          <h2 id={`h-${shelf}`}>{SHELF_LABELS[shelf]}</h2>
          <p className="muted">{books(count)}</p>
        </div>
        <div>
          <div className="grid">
            {visible.map((card, i) => {
              const front = card.books[0]!;
              return (
                <article className="card" style={indexStyle(i)} key={card.key}>
                  <Pile card={card} shelf={shelf} justAdded={justAdded} />
                  <h3>
                    <button className="hit" type="button" onClick={() => onOpen(card)}>{front.title}</button>
                  </h3>
                  <span className="by muted">{front.authors.join(', ')}</span>
                  {front.description && <p className="about">{front.description}</p>}
                  {card.series && <SeriesBlock card={card} justAdded={justAdded} />}
                </article>
              );
            })}
          </div>
          {cards.length === 0 && <p className="empty">Nothing on this shelf yet.</p>}
          {limit && cards.length > limit && (
            <button className="btn ghost more" type="button" onClick={() => setShowAll((v) => !v)}>
              {showAll ? `Show the ${limit} most recent` : `Show all ${count} read books`}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

export function LibraryBands({
  library, shelf, justAdded, onOpen, onFinish, onAdd,
}: {
  library: LibraryView;
  shelf: Shelf | 'all';
  justAdded: number | null;
  onOpen: (card: Card) => void;
  onFinish: (b: BookDTO) => void;
  onAdd: () => void;
}) {
  const { shelves, counts } = library;
  if (counts.all === 0) {
    return (
      <section className="welcome">
        <div className="state">
          <h2>Your shelves are empty</h2>
          <p>Add a book you are reading, one you finished, or one you mean to start. Books from the same series will stack up on their own.</p>
          <button className="btn" type="button" onClick={onAdd}>
            <PlusIcon /> Add your first book
          </button>
        </div>
      </section>
    );
  }
  const show = (s: Shelf) => shelf === 'all' || shelf === s;
  return (
    <main>
      {show('reading') && (
        <ReadingBand cards={shelves.reading} count={counts.reading} justAdded={justAdded} onOpen={onOpen} onFinish={onFinish} />
      )}
      {show('to_read') && <ShelfBand shelf="to_read" cards={shelves.to_read} count={counts.to_read} justAdded={justAdded} onOpen={onOpen} />}
      {show('read') && (
        <ShelfBand shelf="read" cards={shelves.read} count={counts.read} justAdded={justAdded} onOpen={onOpen} limit={10} />
      )}
    </main>
  );
}
