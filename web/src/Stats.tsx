import { useState, type CSSProperties } from 'react';
import type { Stats } from './api';
import { books, MONTHS, number } from './format';

const unitHeight = (pages: number | null) => Math.round(24 + ((Math.min(Math.max(pages ?? 300, 150), 620) - 150) / 470) * 20);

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
    <main>
      <section className="dark" style={{ background: '#112F2C', color: '#ECF7F2', minHeight: 'calc(100dvh - 92px)' }} aria-labelledby="h-stats">
        <div className="wrap band">
          <div className="band-label">
            <h2 id="h-stats">Stats</h2>
            <p className="muted">{totals.since ? `${books(totals.count)} since ${totals.since}` : 'Nothing finished yet'}</p>
          </div>
          {years.length === 0 ? (
            <p className="empty">Finish a book, or add one you have read with its finish date, and your years will show up here.</p>
          ) : (
            <div className="stats-body">
              <div className="kpis">
                <div className="kpi hero">
                  <p className="kv">{thisYear.count}</p>
                  <p className="kl">{thisYear.count === 1 ? 'book' : 'books'} finished in {thisYear.year}</p>
                  <p className="kd muted">{change(thisYear.changeFromLastYear, thisYear.year - 1)}</p>
                </div>
                <div className="kpi">
                  <p className="kv">{number(thisYear.pages)}</p>
                  <p className="kl">pages read in {thisYear.year}</p>
                </div>
                <div className="kpi">
                  <p className="kv">{number(totals.pages)}</p>
                  <p className="kl">pages read since {totals.since}</p>
                </div>
              </div>
              <div className="split">
                <div>
                  <h3 className="ch-t">Books finished each year</h3>
                  <p className="ch-s muted">Each block is one book, and taller blocks are longer books. Pick a year to see what you read.</p>
                  <div className="years">
                    {years.map((y) => {
                      const on = y.year === selected?.year;
                      return (
                        <div className={on ? 'yrow on' : 'yrow'} key={y.year}>
                          <button
                            className="ylab"
                            type="button"
                            aria-pressed={on}
                            aria-label={`${y.year}: ${books(y.count)}, ${number(y.pages)} pages`}
                            onClick={() => setPicked(y.year)}
                          >
                            {y.year}
                          </button>
                          <div className="shelf">
                            {y.books.map((b, i) => (
                              <button
                                key={b.id}
                                className="unit"
                                type="button"
                                style={{ height: unitHeight(b.pageCount), '--i': i } as CSSProperties}
                                aria-label={`${b.title} by ${b.authors.join(', ')}, finished ${MONTHS[b.month - 1]} ${y.year}`}
                                onClick={() => onOpenBook(b.id)}
                              >
                                <span className="tip" aria-hidden="true">
                                  <strong>{b.title}</strong>
                                  {[b.authors[0], `${MONTHS[b.month - 1]} ${y.year}`, b.pageCount ? `${b.pageCount} pages` : null]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              </button>
                            ))}
                          </div>
                          <p className="ycount" aria-hidden="true">{y.count}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
                {selected && (
                  <div>
                    <h3 className="ch-t">Finished in {selected.year}</h3>
                    <p className="ch-s muted">
                      {books(selected.count)} · {number(selected.pages)} pages
                    </p>
                    {selected.count === 0 ? (
                      <p className="empty">Nothing finished in {selected.year}.</p>
                    ) : (
                      <ol className="ylist">
                        {selected.books.map((b, i) => (
                          <li className="yli" style={{ '--i': i } as CSSProperties} key={b.id}>
                            <span className="m">{MONTHS[b.month - 1]}</span>
                            <span>
                              <button className="linkish" type="button" onClick={() => onOpenBook(b.id)}>{b.title}</button>
                              <span className="au">{b.authors.join(', ')}</span>
                            </span>
                            <span className="pg">{b.pageCount ? `${b.pageCount} pages` : ''}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
