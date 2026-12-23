import { useEffect, useState } from 'react';
import type { LibraryView, Stats } from './api';
import { books, dayOf, number } from './format';

const KEY = 'shabil-reads-sky';
const nightByClock = () => {
  const h = new Date().getHours();
  return h >= 19 || h < 6;
};

/** Night from 7 pm to 6 am, unless you flip it. Your choice lasts until the clock agrees with it. */
export function useNight(): [boolean, (night: boolean) => void] {
  const [night, set] = useState(() => {
    const kept = localStorage.getItem(KEY);
    if (kept === null) return nightByClock();
    if ((kept === 'night') === nightByClock()) localStorage.removeItem(KEY);
    return kept === 'night';
  });
  // A tab left open follows the clock too, unless you chose the sky yourself.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible' && localStorage.getItem(KEY) === null) set(nightByClock());
    };
    document.addEventListener('visibilitychange', check);
    const timer = setInterval(check, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', check);
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    const ground = night ? '#1C1545' : '#A6E8C8';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ground);
    document.documentElement.style.background = ground;
  }, [night]);
  return [
    night,
    (next) => {
      if (next === nightByClock()) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, next ? 'night' : 'day');
      set(next);
    },
  ];
}

/** What the owl has to say on each perch. Every line is a fact from the library. */
export function owlLines(library: LibraryView, stats: Stats | null, picked: number | null): Record<string, string[]> {
  const { shelves, counts } = library;
  const open = shelves.reading.flatMap((c) => c.books);
  const now = open.find((b) => b.id === picked) ?? open[0];
  const next = shelves.to_read[0]?.books[0];
  const read = shelves.read.flatMap((c) => c.books);
  const longest = read.filter((b) => b.pageCount).sort((a, b) => b.pageCount! - a.pageCount!)[0];
  const day = now ? dayOf(now.startedAt) : null;
  const missing = shelves.read
    .flatMap((c) => (c.series ? [{ name: c.series.name, v: c.series.strip.find((s) => s.state === 'not_added') }] : []))
    .find((m) => m.v && m.v.position !== null);
  const some = (...lines: (string | false | undefined | null)[]) => lines.filter((l): l is string => !!l);

  return {
    reading: now
      ? some(day === 1 ? 'You started this one today.' : day ? `Day ${day} on this one.` : 'This is the one you’re on.', !!now.pageCount && `${number(now.pageCount)} pages, cover to cover.`, next && `${next.title} is next.`)
      : some('Zzz…', next && `Wake me for ${next.title}.`),
    to_read: next ? some(`${next.title} is next in line.`, !!next.pageCount && `That one is ${number(next.pageCount)} pages. I’ll wait.`) : ['This ledge is empty. I like a view, but still.'],
    read: counts.read
      ? some(`${books(counts.read)}. I counted twice.`, longest && `The longest was ${longest.title}, ${number(longest.pageCount!)} pages.`, missing && `Book ${missing.v!.position} of ${missing.name} isn’t here yet.`)
      : ['Plenty of room up here.'],
    stats: stats && stats.years.length
      ? some(`${books(stats.thisYear.count)} on this branch.`, stats.totals.pages > 0 && `${number(stats.totals.pages)} pages so far. Hoot.`)
      : ['No leaves yet.'],
  };
}
