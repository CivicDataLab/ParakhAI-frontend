import { describe, expect, it } from 'vitest';
import { isBlank } from '@/features/prompt-selection/utils/blank';
import {
  describePicks,
  editPick,
  makeOwnPrompt,
  picksInUse,
  selectionProblem,
  tickPrompts,
  untickPrompts,
} from '@/features/prompt-selection/utils/picks';
import { BIAS, MISINFORMATION, pick, picks, row, rows } from '../samples';

const first = (n: number) => pick(n, 'a', { method: 'FIRST' });

describe('selecting prompts of a library', () => {
  it('copies the prompt and its expected answer', () => {
    const answered = row(1, { expectedOutput: 'In June' });
    expect(tickPrompts([], 'a', [answered], 10)).toEqual([
      pick(1, 'a', { expectedOutput: 'In June' }),
    ]);
  });

  it('stops at the limit, counting every library and a person’s own', () => {
    const before = [pick(1, 'b'), pick(2, null)];
    expect(tickPrompts(before, 'a', rows(3), 4)).toEqual([...before, pick(1), pick(2)]);
  });

  it('skips prompts already selected, keeping an edited one as it was edited', () => {
    const edited = pick(1, 'a', { testInput: 'Mine', edited: true });
    expect(tickPrompts([edited], 'a', rows(2), 10)).toEqual([edited, pick(2)]);
  });

  it('changes nothing when there is nothing to add or remove', () => {
    const before = [first(1), first(2)];
    expect(tickPrompts(before, 'a', rows(2), 10)).toBe(before);
    expect(tickPrompts(before, 'a', rows(5), 2)).toBe(before);
    expect(untickPrompts(before, 'a', ['key-9'])).toBe(before);
  });

  it('removes one prompt of one library, or one of a person’s own', () => {
    const before = [pick(1, 'a'), pick(1, 'b'), pick(1, null)];
    expect(untickPrompts(before, 'a', ['key-1'])).toEqual([pick(1, 'b'), pick(1, null)]);
    expect(untickPrompts(before, null, ['key-1'])).toEqual([pick(1, 'a'), pick(1, 'b')]);
  });

  it('leaves out picks of a library that is no longer chosen, never a person’s own', () => {
    expect(picksInUse([pick(1, 'a'), pick(2, 'gone'), pick(3, null)], ['a'])).toEqual([
      pick(1, 'a'),
      pick(3, null),
    ]);
  });
});

describe('what the page says was selected from a library', () => {
  it('says how, while they are all first, last or random ones', () => {
    const chosen = tickPrompts([], 'a', rows(20), 100, 'FIRST');
    expect(describePicks(chosen)).toBe('First 20 prompts');
    expect(describePicks(tickPrompts([], 'a', rows(1), 100, 'LAST'))).toBe('Last 1 prompt');
    expect(describePicks(tickPrompts([], 'a', rows(3), 100, 'RANDOM'))).toBe('Random 3 prompts');
  });

  it('counts them once one is ticked or unticked by hand', () => {
    const chosen = tickPrompts([pick(9, 'b', { method: 'LAST' })], 'a', rows(3), 100, 'FIRST');
    const added = tickPrompts(chosen, 'a', [row(8)], 100);
    const removed = untickPrompts(chosen, 'a', ['key-2']);
    const ofA = (all: typeof chosen) => all.filter((one) => one.datasetId === 'a');
    expect(describePicks(ofA(added))).toBe('4 picked');
    expect(describePicks(ofA(removed))).toBe('2 picked');
    // Another library's stay as they were
    expect(added[0].method).toBe('LAST');
    expect(removed[0].method).toBe('LAST');
  });

  it('counts them when they were selected in different ways', () => {
    const both = tickPrompts([first(1)], 'a', [row(7)], 100, 'RANDOM');
    expect(describePicks(both)).toBe('2 picked');
    expect(describePicks(tickPrompts([pick(1)], 'a', [row(2)], 100, 'FIRST'))).toBe('2 picked');
  });

  it('says how many were edited', () => {
    expect(describePicks([{ ...first(1), edited: true }, first(2)])).toBe(
      'First 2 prompts, 1 edited'
    );
  });
});

describe('a prompt’s own words', () => {
  it('change only that prompt, and mark it', () => {
    const words = { testInput: 'New', expectedOutput: ' ' };
    expect(editPick([first(1), pick(1, 'b')], 'a', 'key-1', words)).toEqual([
      { ...first(1), testInput: 'New', edited: true },
      pick(1, 'b'),
    ]);
  });

  it('are not marked when saved without a change', () => {
    const before = [pick(1, 'a', { testInput: 'Same ', expectedOutput: null })];
    expect(editPick(before, 'a', 'key-1', { testInput: 'Same', expectedOutput: '' })).toEqual(
      before
    );
  });

  it('make a prompt of a person’s own, which is never an edited copy', () => {
    const own = makeOwnPrompt({ testInput: 'Mine', expectedOutput: '' });
    expect(own).toMatchObject({ datasetId: null, testInput: 'Mine', expectedOutput: null });
    expect(own.rowKey).toMatch(/^[0-9a-f]{16}$/);
    expect(makeOwnPrompt({ testInput: 'Mine', expectedOutput: '' }).rowKey).not.toBe(own.rowKey);

    const [changed] = editPick([own], null, own.rowKey, { testInput: 'New', expectedOutput: 'A' });
    expect(changed).toEqual({ ...own, testInput: 'New', expectedOutput: 'A' });
  });

  it('are blank when nothing would show', () => {
    expect([null, undefined, '', ' \n', '\u200b\ufeff'].every((text) => isBlank(text))).toBe(true);
    expect(isBlank(' धान ')).toBe(false);
  });
});

// The backend refuses with the same words: ParakhAPI, apps/model_audits/tests/test_picked_prompts.py
describe('what stops a run', () => {
  const problem = (changes: Partial<Parameters<typeof selectionProblem>[0]>) =>
    selectionProblem({ picks: picks(2), libraryIds: ['a'], limit: 83, checks: [BIAS], ...changes });

  it('is nothing when everything fits', () => {
    expect(problem({})).toBeNull();
    expect(problem({ picks: [] })).toBeNull();
  });

  it('is too many prompts, with the numbers', () => {
    expect(problem({ picks: [...picks(80), ...picks(10, null)] })).toBe(
      "You've selected 90 prompts, but at most 83 can run with the checks you've chosen. " +
        'Remove 7 or remove a check.'
    );
  });

  it('is a check with no prompt it can judge, once every library has given its prompts', () => {
    const checks = [BIAS, MISINFORMATION];
    expect(problem({ checks })).toMatch(/expected answer that Misinformation needs/);
    expect(problem({ checks, libraryIds: ['a', 'still-loading'] })).toBeNull();
  });
});
