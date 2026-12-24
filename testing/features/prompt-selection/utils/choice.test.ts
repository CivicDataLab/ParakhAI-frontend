import { describe, expect, it } from 'vitest';
import {
  addLibrary,
  addPicks,
  removeLibrary,
  removePicks,
  takePicks,
} from '@/features/prompt-selection/utils/choice';
import { pick, picks, row, rows } from '../samples';

const START = { libraryIds: ['a'], picks: [pick(1), pick(5, null)] };

describe('the libraries and prompts of an evaluation, kept in step', () => {
  it('adds a library once, and removes it with what was picked from it', () => {
    expect(addLibrary(START, 'b').libraryIds).toEqual(['a', 'b']);
    expect(addLibrary(START, 'a')).toBe(START);
    expect(removeLibrary(START, 'a')).toEqual({ libraryIds: [], picks: [pick(5, null)] });
  });

  it('uses a library as soon as something is picked from it, and only then', () => {
    expect(addPicks(START, 'b', rows(1), 10)).toEqual({
      libraryIds: ['a', 'b'],
      picks: [...START.picks, pick(1, 'b')],
    });
    expect(addPicks(START, 'b', rows(1), 2)).toBe(START);
  });

  describe('taking so many of the prompts shown', () => {
    const first = (count: number) => picks(count, 'a', { method: 'FIRST' });
    const own = pick(9, null);

    it('leaves exactly those picked, whether that is more or fewer than before', () => {
      const start = { libraryIds: ['a'], picks: [...first(4), own] };
      const more = takePicks(start, 'a', rows(10), rows(6), 50, 'FIRST');
      expect(more.picks).toHaveLength(7);
      expect(more.picks).toEqual(expect.arrayContaining([...first(6), own]));
      expect(takePicks(start, 'a', rows(10), rows(2), 50, 'FIRST').picks).toEqual([
        ...first(2),
        own,
      ]);
      expect(takePicks(start, 'a', rows(10), rows(4), 50, 'FIRST')).toBe(start);
    });

    it('keeps what was picked among prompts that are not shown, as picked by hand', () => {
      const start = { libraryIds: ['a'], picks: first(2) };
      const shown = [row(7), row(8), row(9)];
      expect(takePicks(start, 'a', shown, shown.slice(0, 1), 50, null).picks).toEqual([
        pick(1),
        pick(2),
        pick(7),
      ]);
    });

    it('keeps the words of a prompt that stays, and leaves other libraries alone', () => {
      const reworded = pick(1, 'a', { testInput: 'Mine', edited: true });
      const start = { libraryIds: ['a', 'b'], picks: [reworded, pick(3), pick(3, 'b')] };
      expect(takePicks(start, 'a', rows(10), rows(1), 50, 'FIRST').picks).toEqual([
        { ...reworded, method: 'FIRST' },
        pick(3, 'b'),
      ]);
    });

    it('goes no further than the limit, which swapping prompts does not use up', () => {
      const start = { libraryIds: ['a', 'b'], picks: [...first(3), pick(1, 'b')] };
      const last = rows(10).slice(7);
      const swapped = takePicks(start, 'a', rows(10), last, 4, 'LAST');
      expect(swapped.picks.map((one) => one.rowKey)).toEqual(['key-1', 'key-8', 'key-9', 'key-10']);
      expect(takePicks(start, 'a', rows(10), rows(9), 4, 'FIRST')).toBe(start);
    });
  });

  it('stops using a library when its last prompt is removed', () => {
    const two = { ...START, picks: [pick(1), pick(2)] };
    expect(removePicks(two, 'a', ['key-1'])).toEqual({ libraryIds: ['a'], picks: [pick(2)] });
    expect(removePicks(two, 'a', ['key-1', 'key-2'])).toEqual({ libraryIds: [], picks: [] });
    expect(removePicks(two, 'a', ['key-9'])).toBe(two);
    expect(removePicks(START, null, ['key-5'])).toEqual({ libraryIds: ['a'], picks: [pick(1)] });
  });
});
