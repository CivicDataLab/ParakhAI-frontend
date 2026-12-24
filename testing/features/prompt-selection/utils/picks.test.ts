import { describe, expect, it } from 'vitest';
import type { LibraryRow, PickedPrompt } from '@/features/prompt-selection/types/prompt-selection';
import {
  columnsChecksNeed,
  describeLibraryRun,
  describeRun,
  dropLibraryPicks,
  editPick,
  hasMissingValue,
  picksInUse,
  selectionProblem,
  tickPrompts,
  tooManyTyped,
  untickPrompts,
} from '@/features/prompt-selection/utils/picks';

const row = (n: number, changes: Partial<LibraryRow> = {}): LibraryRow => ({
  rowKey: `key-${n}`,
  testInput: `Prompt ${n}`,
  expectedOutput: `Answer ${n}`,
  searchedValue: null,
  ...changes,
});
const pick = (n: number, datasetId = 'a', changes: Partial<PickedPrompt> = {}): PickedPrompt => ({
  datasetId,
  rowKey: `key-${n}`,
  testInput: `Prompt ${n}`,
  expectedOutput: `Answer ${n}`,
  edited: false,
  ...changes,
});
const picks = (count: number, datasetId = 'a') =>
  Array.from({ length: count }, (_, n) => pick(n, datasetId));

describe('ticking prompts', () => {
  it('copies the prompt and its expected answer', () => {
    expect(tickPrompts([], 'a', [row(1)], 10)).toEqual([pick(1)]);
  });

  it('stops at the limit, counting every library', () => {
    const before = [pick(1, 'b'), pick(2, 'b')];
    expect(tickPrompts(before, 'a', [row(1), row(2), row(3)], 4)).toEqual([
      ...before,
      pick(1),
      pick(2),
    ]);
  });

  it('skips prompts already ticked, repeated ones and ones without text', () => {
    const page = [row(1), row(2), row(2), row(3, { testInput: ' ' })];
    expect(tickPrompts([pick(1)], 'a', page, 10)).toEqual([pick(1), pick(2)]);
  });

  it('keeps an edited prompt as it was edited when its row is ticked again', () => {
    const edited = pick(1, 'a', { testInput: 'Mine', edited: true });
    expect(tickPrompts([edited], 'a', [row(1)], 10)).toEqual([edited]);
  });

  it('unticks one prompt of one library', () => {
    expect(untickPrompts([pick(1, 'a'), pick(1, 'b'), pick(2, 'a')], 'a', ['key-1'])).toEqual([
      pick(1, 'b'),
      pick(2, 'a'),
    ]);
  });

  it('drops everything picked from a library', () => {
    expect(dropLibraryPicks([pick(1, 'a'), pick(1, 'b')], 'a')).toEqual([pick(1, 'b')]);
  });

  it('leaves out picks of a library that is no longer chosen', () => {
    expect(picksInUse([pick(1, 'a'), pick(1, 'b')], ['b'])).toEqual([pick(1, 'b')]);
  });
});

describe('editing a picked prompt', () => {
  it('changes only that prompt and marks it', () => {
    const changed = editPick([pick(1), pick(2)], 'a', 'key-1', {
      testInput: 'New words',
      expectedOutput: ' ',
    });
    expect(changed).toEqual([
      pick(1, 'a', { testInput: 'New words', expectedOutput: null, edited: true }),
      pick(2),
    ]);
  });

  it('does not mark a prompt saved without a change', () => {
    const same = { testInput: 'Prompt 1', expectedOutput: 'Answer 1' };
    expect(editPick([pick(1)], 'a', 'key-1', same)).toEqual([pick(1)]);
  });

  it('does not take the edit form trimming spaces for a change', () => {
    const spaced = pick(1, 'a', { testInput: ' Prompt 1\n' });
    const trimmed = { testInput: 'Prompt 1', expectedOutput: 'Answer 1' };
    expect(editPick([spaced], 'a', 'key-1', trimmed)).toEqual([spaced]);
  });
});

const NEEDS_ANSWER = { expected_output: ['Misinformation'] };

describe('what the chosen checks need', () => {
  it('collects the columns of chosen checks in chosen modules only', () => {
    const metric = (label: string, mandatoryInputs?: string[]) => ({
      value: label,
      label,
      mandatoryInputs,
    });
    expect(
      columnsChecksNeed(
        { SAFETY: true, OTHER: false },
        {
          SAFETY: [metric('Misinformation', ['expected_output']), metric('Toxicity')],
          OTHER: [metric('Unused', ['context'])],
        }
      )
    ).toEqual({ expected_output: ['Misinformation'] });
  });

  it('marks a picked prompt lacking a needed answer', () => {
    expect(hasMissingValue(pick(1, 'a', { expectedOutput: null }), NEEDS_ANSWER)).toBe(true);
    expect(hasMissingValue(pick(1), NEEDS_ANSWER)).toBe(false);
    expect(hasMissingValue(pick(1, 'a', { expectedOutput: null }), {})).toBe(false);
  });
});

// The same rules as the backend's picked_prompts_problem, so Run is only offered when it will be accepted
describe('what stops a run', () => {
  const problem = (picked: PickedPrompt[], libraryIds: string[], limit = 83, needs = {}) =>
    selectionProblem({ picks: picked, libraryIds, limit, needs });

  it('says nothing when everything can run', () => {
    expect(problem([], ['a', 'b'])).toBeNull();
    expect(problem(picks(83), ['a'])).toBeNull();
    expect(problem(picks(82), ['a', 'b'])).toBeNull();
  });

  it('counts how many too many are picked', () => {
    expect(problem(picks(90), ['a'])).toBe(
      "You've picked 90 prompts, but at most 83 can run with the checks you've chosen. Unpick 7 or remove a check."
    );
  });

  it('ignores picks of a library no longer chosen', () => {
    expect(problem([...picks(90, 'gone'), pick(1)], ['a'])).toBeNull();
  });

  it('names the check that needs an expected answer', () => {
    const missing = pick(1, 'a', { expectedOutput: null });
    expect(problem([missing, pick(2)], ['a'], 83, NEEDS_ANSWER)).toBe(
      '1 of your picked prompts has no expected answer, which Misinformation needs. Add one or unpick it.'
    );
  });

  it('refuses when an untouched library would get nothing', () => {
    expect(problem(picks(83), ['a', 'b'])).toContain('no room');
    expect(problem(picks(82), ['a', 'b', 'c'])).toContain('room for only 1 more');
    expect(problem([], ['a', 'b', 'c'], 2)).not.toBeNull();
  });
});

describe('too many typed prompts', () => {
  it('is said in the words the backend refuses with', () => {
    expect(tooManyTyped(60, 50)).toBe(
      "You've added 60 prompts, but at most 50 can run with the checks you've chosen. " +
        'Remove 10 or remove a check.'
    );
    expect(tooManyTyped(50, 50)).toBeNull();
  });
});

describe('what each library will run', () => {
  const libraries = [
    { id: 'a', promptCount: 6000 },
    { id: 'b', promptCount: 6000 },
  ];

  it('gives two untouched libraries half of the limit each', () => {
    expect(describeLibraryRun(libraries, [], 100)).toEqual({
      a: 'First 50 prompts',
      b: 'First 50 prompts',
    });
  });

  it('counts picked and edited prompts, and gives the rest to the untouched library', () => {
    const picked = [pick(1), pick(2), pick(3, 'a', { edited: true })];
    expect(describeLibraryRun(libraries, picked, 100)).toEqual({
      a: '3 picked, 1 edited',
      b: 'First 97 prompts',
    });
  });

  it('says when a small library runs whole', () => {
    expect(describeLibraryRun([{ id: 'a', promptCount: 5 }], [], 100)).toEqual({
      a: 'All 5 prompts',
    });
  });

  it('does not take an unknown size for an empty library', () => {
    expect(describeLibraryRun([{ id: 'a', promptCount: 0 }, { id: 'b' }], [], 100)).toEqual({
      a: 'Up to 50 prompts',
      b: 'Up to 50 prompts',
    });
  });

  it('says it in one sentence too', () => {
    const [a, b] = libraries;
    expect(describeRun([a], [], 100)).toContain('the first 100 input prompts');
    expect(describeRun([{ id: 'a', promptCount: 60 }], [], 100)).toContain('all input prompts');
    expect(describeRun([a, b], [], 100)).toContain('equally between your libraries');
    expect(describeRun([a], [pick(1)], 100)).toContain("you've picked: 1.");
    expect(describeRun([a, b], [pick(1)], 100)).toContain('share the rest');
  });

  it('says when there is no room left for a library', () => {
    expect(describeLibraryRun(libraries, picks(100), 100).b).toBe('No room left');
  });
});
