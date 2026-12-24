import { describe, expect, it } from 'vitest';
import {
  canPickFrom,
  canRunWhole,
  missingColumns,
  promptCount,
  searchableColumns,
  toLibrary,
} from '@/features/prompt-selection/utils/library-files';

const file = (names: string[], noOfEntries?: number, format = 'STRING') => ({
  id: names.join(),
  name: 'file',
  noOfEntries,
  schema: names.map((fieldName) => ({ fieldName, format })),
});
const library = (...resources: ReturnType<typeof file>[]) =>
  toLibrary({ id: 'a', title: 'Farming', resources });

const NEEDS = { expected_output: ['Misinformation'] };

describe('what a library holds', () => {
  it('can be picked from when one of its files has prompts', () => {
    expect(canPickFrom(library(file(['notes']), file(['test_input'])))).toBe(true);
    expect(canPickFrom(library(file(['instruction', 'input', 'output'])))).toBe(true);
    expect(canPickFrom(library(file(['input', 'output'])))).toBe(false);
    expect(canPickFrom(library())).toBe(false);
  });

  it('reads the output of an instruction file as the expected answer', () => {
    expect(missingColumns(library(file(['instruction', 'input', 'output'])), NEEDS)).toEqual([]);
  });

  it('names the checks a library has no column for', () => {
    expect(missingColumns(library(file(['test_input'])), NEEDS)).toEqual([
      { column: 'expected_output', checks: ['Misinformation'] },
    ]);
  });

  it('needs one file with every column: two halves do not make a whole', () => {
    const needs = { expected_output: ['A'], context: ['B'] };
    const halves = library(
      file(['test_input', 'expected_output']),
      file(['test_input', 'context'])
    );
    expect(missingColumns(halves, needs)).toHaveLength(1);
    const whole = library(file(['test_input']), file(['test_input', 'expected_output', 'context']));
    expect(missingColumns(whole, needs)).toEqual([]);
  });

  it('can run whole only with prompts and every needed column', () => {
    expect(canRunWhole(library(file(['test_input'])), {})).toBe(true);
    expect(canRunWhole(library(file(['test_input'])), NEEDS)).toBe(false);
    expect(canRunWhole(library(file(['notes'])), {})).toBe(false);
    // Nothing is known about this file, so it isn't ruled out
    expect(canRunWhole(library(file([])), {})).toBe(true);
  });

  it('counts the prompts of its prompt files, and says 0 when one was never counted', () => {
    expect(promptCount(library(file(['notes'], 9), file(['test_input'], 60)))).toBe(60);
    expect(promptCount(library(file(['test_input'], 60), file(['test_input'], 0)))).toBe(0);
  });

  it('offers the other text columns of the file that is listed', () => {
    const mixed = library({
      ...file([]),
      schema: [
        { fieldName: 'test_input', format: 'STRING' },
        { fieldName: 'Topic', format: 'STRING' },
        { fieldName: 'year', format: 'INTEGER' },
      ],
    });
    expect(searchableColumns(mixed)).toEqual(['Topic']);
  });
});
