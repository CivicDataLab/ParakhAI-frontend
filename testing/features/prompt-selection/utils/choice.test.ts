import { describe, expect, it } from 'vitest';
import {
  addLibrary,
  addPicks,
  removeLibrary,
  removePicks,
} from '@/features/prompt-selection/utils/choice';
import { pick, rows } from '../samples';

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

  it('stops using a library when its last prompt is removed', () => {
    const two = { ...START, picks: [pick(1), pick(2)] };
    expect(removePicks(two, 'a', ['key-1'])).toEqual({ libraryIds: ['a'], picks: [pick(2)] });
    expect(removePicks(two, 'a', ['key-1', 'key-2'])).toEqual({ libraryIds: [], picks: [] });
    expect(removePicks(two, 'a', ['key-9'])).toBe(two);
    expect(removePicks(START, null, ['key-5'])).toEqual({ libraryIds: ['a'], picks: [pick(1)] });
  });
});
