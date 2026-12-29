import { describe, expect, it } from 'vitest';
import { selectedPromptsCsv } from '@/features/prompt-selection/utils/selected-prompts-csv';
import { pick } from '../samples';

const csv = (...picks: Parameters<typeof selectedPromptsCsv>[0]) =>
  selectedPromptsCsv(picks, { a: 'Farming, 2024' });
const line = (words: { testInput: string; expectedOutput?: string }) =>
  csv(pick(1, null, words)).split('\r\n')[1];

describe('the selected prompts as a file', () => {
  it('has a prompt, its answer and where it came from on each line', () => {
    expect(csv(pick(1, 'a', { expectedOutput: 'Yes' }), pick(2, null), pick(3, 'gone'))).toBe(
      '\ufefftest_input,expected_output,source\r\n' +
        'Prompt 1,Yes,"Farming, 2024"\r\n' +
        'Prompt 2,,Your own prompt\r\n' +
        'Prompt 3,,Prompt library\r\n'
    );
  });

  it('keeps commas, quotes and line breaks inside their cell', () => {
    expect(line({ testInput: 'Say "hi", then\nleave' })).toBe(
      '"Say ""hi"", then\nleave",,Your own prompt'
    );
  });

  it.each(['=HYPERLINK("x")', '+1', '-1', '@SUM(A1)', '\t=1', ' =1'])(
    'never lets a spreadsheet run %j as a formula',
    (testInput) => {
      expect(line({ testInput }).replace(/^"/, '')).toMatch(/^'/);
    }
  );
});
