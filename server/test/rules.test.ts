import { describe, expect, it } from 'vitest';
import { datesForShelf, seriesNameKey } from '../src/library/rules.js';
import { parseSeriesString, pickSeriesHint } from '../src/lookup/seriesString.js';

const today = '2026-12-21';
const none = { shelf: null, startedAt: null, finishedAt: null };

describe('datesForShelf', () => {
  it('stamps today when a book is started or finished', () => {
    expect(datesForShelf('reading', { ...none, shelf: 'to_read' }, {}, today)).toEqual({ startedAt: today, finishedAt: null });
    expect(datesForShelf('read', { shelf: 'reading', startedAt: '2026-11-02', finishedAt: null }, {}, today)).toEqual({
      startedAt: '2026-11-02',
      finishedAt: today,
    });
  });

  it('keeps dates that were given', () => {
    expect(datesForShelf('read', none, { finishedAt: '2024-03-09' }, today)).toEqual({ startedAt: null, finishedAt: '2024-03-09' });
  });

  it('clears both dates when a book goes back to To read', () => {
    expect(datesForShelf('to_read', { shelf: 'read', startedAt: '2026-01-01', finishedAt: '2026-02-01' }, {}, today)).toEqual({
      startedAt: null,
      finishedAt: null,
    });
  });
});

describe('seriesNameKey', () => {
  it('matches the same series written different ways', () => {
    const keys = ['Earthsea', 'The Earthsea Cycle', 'earthsea cycle', 'Earthsea series'].map(seriesNameKey);
    expect(new Set(keys)).toEqual(new Set(['earthsea']));
    expect(seriesNameKey('The Chronicles of Narnia')).toBe(seriesNameKey('Narnia'));
    expect(seriesNameKey('Remembrance of Earth’s Past')).toBe(seriesNameKey("Remembrance of Earth's Past"));
  });

  it('keeps different series apart', () => {
    expect(seriesNameKey('The Broken Earth')).not.toBe(seriesNameKey('Earthsea'));
  });
});

describe('parseSeriesString', () => {
  it.each([
    ['Earthsea Cycle (2)', 'Earthsea Cycle', 2],
    ['Earthsea Cycle: Book 2', 'Earthsea Cycle', 2],
    ['Earthsea cycle -- 1', 'Earthsea cycle', 1],
    ['Neapolitan novels ; bk. 2', 'Neapolitan novels', 2],
    ['The Broken Earth #3', 'The Broken Earth', 3],
    ['Övärlden-cykeln #2', 'Övärlden-cykeln', 2],
    ['The Wheel of Time, vol. 4', 'The Wheel of Time', 4],
  ])('reads %s', (raw, name, position) => {
    expect(parseSeriesString(raw)).toEqual({ name, position });
  });

  it('keeps a name without a number', () => {
    expect(parseSeriesString('The Earthsea Trilogy')).toEqual({ name: 'The Earthsea Trilogy', position: null });
  });

  it('ignores notes with no name', () => {
    expect(parseSeriesString('#2')).toBeNull();
    expect(parseSeriesString('   ')).toBeNull();
  });
});

describe('pickSeriesHint', () => {
  it('takes the numbered series most editions agree on', () => {
    // As listed on Open Library's editions of The Tombs of Atuan.
    const notes = [
      'Övärlden-cykeln #2',
      'Earthsea Cycle (2)',
      'Earthsea Cycle (2)',
      'Earthsea Cycle (2)',
      'Earthsea Cycle: Book 2',
      'The Earthsea Trilogy',
    ];
    expect(pickSeriesHint(notes)).toEqual({ name: 'Earthsea Cycle', position: 2 });
  });

  it('skips publisher lines and catalogue numbers', () => {
    expect(pickSeriesHint(['Penguin modern classics ; 12', 'Ace science fiction', 'Gollancz SF masterworks ; 214'])).toBeNull();
  });
});
