import { useState, type CSSProperties } from 'react';
import type { Stats } from './api';
import { books, MONTHS, number } from './format';
import { Seat } from './Library';
import { Perch } from './Owl';

/** Longer books grow bigger leaves. */
const leafSize = (pages: number | null) => Math.round(26 + ((Math.min(Math.max(pages ?? 300, 150), 800) - 150) / 650) * 16);

function change(n: number | null, lastYear: number): string {
  if (n === null) return '';
  if (n === 0) return `The same as in ${lastYear}`;
  return `${Math.abs(n)} ${n > 0 ? 'more' : 'fewer'} than in ${lastYear}`;
}

export function StatsView({ stats, onOpenBook }: { stats: Stats; onOpenBook: (id: number) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const { thisYear, totals, years } = stats;
  const selected = years.find((y) => y.year === (picked ?? thisYear.year)) ?? years[0];

  return (
    <main className="stats" aria-labelledby="h-stats">
      <div className="wrap">
        <div className="tally">
          <h2 id="h-stats" className={thisYear.count > 99 ? 'wide' : undefined}><span className="big">{thisYear.count}</span> {thisYear.count === 1 ? 'book' : 'books'} finished in {thisYear.year}</h2>
          <ul>
            {thisYear.changeFromLastYear !== null && <li>{change(thisYear.changeFromLastYear, thisYear.year - 1)}</li>}
            <li><b>{number(thisYear.pages)}</b> pages this year</li>
            {totals.since && <li><b>{number(totals.pages)}</b> pages and <b>{totals.count}</b> books since {totals.since}</li>}
          </ul>
        </div>
        {years.length === 0 ? (
          <div className="bare">
            <p className="empty">Finish a book, or add one you have read with its finish date, and a tree will grow here with a leaf for each one.</p>
            <div className="hillock"><Seat id="stats" /></div>
          </div>
        ) : (
          <div className="grove">
            <section aria-labelledby="h-tree">
              <h3 id="h-tree">Every book is a leaf</h3>
              <p className="sub">Bigger leaves are longer books. Pick a branch to see that year.</p>
              <div className="tree">
                <svg className="crown" viewBox="0 0 200 130" aria-hidden="true">
                  <path d="M40 104C16 106 2 92 5 74 7 60 18 52 30 52 28 28 48 12 70 17 82 2 116 0 128 18c22-3 40 12 38 32 18 2 30 14 28 30-2 18-18 26-34 23-10 16-34 20-48 8-16 14-56 12-72-7Z" fill="var(--leaf-1)" />
                  <path d="M48 66q10-12 22-6M104 40q12-8 22 2M126 82q12-6 20 4M76 90q12-6 20 2" fill="none" stroke="var(--hill-1)" strokeWidth="5" strokeLinecap="round" />
                </svg>
                <div className="mound" aria-hidden="true" />
                <div className="trunk" aria-hidden="true" />
                {years.map((y, row) => {
                  const on = y.year === selected?.year;
                  return (
                    <div className={on ? 'limb on' : 'limb'} key={y.year} style={{ '--row': row } as CSSProperties}>
                      <button className="yr" type="button" aria-pressed={on} aria-label={`${y.year}: ${books(y.count)}, ${number(y.pages)} pages`} onClick={() => setPicked(y.year)}>{y.year}</button>
                      <div className="twig">
                        {y.books.map((b, i) => (
                          <button
                            key={b.id}
                            className={i % 2 ? 'lf down' : 'lf'}
                            type="button"
                            style={{ '--s': `${leafSize(b.pageCount)}px`, '--i': i } as CSSProperties}
                            aria-label={`${b.title} by ${b.authors.join(', ')}, finished ${MONTHS[b.month - 1]} ${y.year}`}
                            onClick={() => onOpenBook(b.id)}
                          >
                            <i />
                            <span className="tip" aria-hidden="true">
                              <strong>{b.title}</strong>
                              {[b.authors[0], MONTHS[b.month - 1], b.pageCount ? `${number(b.pageCount)} pages` : null].filter(Boolean).join(' · ')}
                            </span>
                          </button>
                        ))}
                        {row === 0 && <Perch id="stats" />}
                      </div>
                      <p className="cnt" aria-hidden="true">{y.count}</p>
                    </div>
                  );
                })}
              </div>
            </section>
            {selected && (
              <section className="year-card" aria-labelledby="h-year" key={selected.year}>
                <h3 id="h-year">{selected.year}</h3>
                <p className="sub">{books(selected.count)} · {number(selected.pages)} pages</p>
                {selected.count === 0 ? (
                  <p className="empty">Nothing finished in {selected.year}.</p>
                ) : (
                  <ol className="ylist">
                    {selected.books.map((b, i) => (
                      <li style={{ '--i': i } as CSSProperties} key={b.id}>
                        <span className="m">{MONTHS[b.month - 1]}</span>
                        <span>
                          <button type="button" onClick={() => onOpenBook(b.id)}>{b.title}</button>
                          <span className="au">{b.authors.join(', ')}</span>
                        </span>
                        <span className="pg">{b.pageCount ? number(b.pageCount) : ''}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
