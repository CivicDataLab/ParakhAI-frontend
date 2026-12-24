import { describe, expect, it } from 'vitest';
import { shareOut } from '@/features/prompt-selection/utils/share-out';

// The backend splits the same way: keep this table and the one in its test_prompt_limit.py identical
const SPLITS: Array<[number, number[], number[]]> = [
  [100, [6000, 6000], [50, 50]],
  [100, [6000, 6000, 6000], [34, 33, 33]],
  [100, [5, 6000], [5, 95]],
  [100, [20, 30, 6000], [20, 30, 50]],
  [100, [10, 20], [10, 20]],
  [100, [0, 6000], [0, 100]],
  [1, [9, 9], [1, 0]],
  [0, [9], [0]],
  [-5, [9], [0]],
  [100, [], []],
];

describe('shareOut', () => {
  it.each(SPLITS)('splits %i prompts between libraries of %j as %j', (limit, available, shares) => {
    expect(shareOut(limit, available)).toEqual(shares);
  });

  it('treats a library of unknown size as big enough for its share', () => {
    expect(shareOut(100, [Infinity, 5, Infinity])).toEqual([48, 5, 47]);
  });
});
