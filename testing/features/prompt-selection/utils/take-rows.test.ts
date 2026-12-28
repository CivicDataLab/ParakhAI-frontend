import { describe, expect, it } from 'vitest';
import { takeRows } from '@/features/prompt-selection/utils/take-rows';
import { rows } from '../samples';

const keys = (taken: ReturnType<typeof takeRows>) => taken.map((row) => row.rowKey);

describe('taking some of a list of prompts', () => {
  it('takes the first or the last, in their order', () => {
    expect(keys(takeRows('FIRST', 2, rows(5)))).toEqual(['key-1', 'key-2']);
    expect(keys(takeRows('LAST', 2, rows(5)))).toEqual(['key-4', 'key-5']);
  });

  it('takes no more than there are', () => {
    for (const method of ['FIRST', 'LAST', 'RANDOM'] as const) {
      expect(keys(takeRows(method, 9, rows(3)))).toEqual(['key-1', 'key-2', 'key-3']);
      expect(takeRows(method, 0, rows(3))).toEqual([]);
    }
  });

  it('takes random ones, each once, in their order', () => {
    const always = (number: number) => () => number;
    expect(keys(takeRows('RANDOM', 2, rows(5), always(0)))).toEqual(['key-1', 'key-2']);
    expect(keys(takeRows('RANDOM', 2, rows(5), always(0.99)))).toEqual(['key-1', 'key-5']);
  });

  it('gives every prompt about the same chance', () => {
    const times: Record<string, number> = {};
    for (let turn = 0; turn < 5000; turn += 1) {
      keys(takeRows('RANDOM', 2, rows(5))).forEach((key) => (times[key] = (times[key] ?? 0) + 1));
    }
    // 2 of 5 taken 5000 times is 2000 each; 200 is more than five standard deviations away
    Object.values(times).forEach((count) => expect(Math.abs(count - 2000)).toBeLessThan(200));
    expect(Object.keys(times)).toHaveLength(5);
  });
});
