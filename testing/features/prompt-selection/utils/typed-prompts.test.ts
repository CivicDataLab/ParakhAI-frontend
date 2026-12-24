import { describe, expect, it } from 'vitest';
import {
  readTypedPrompts,
  writeTypedPrompts,
} from '@/features/prompt-selection/utils/typed-prompts';

const prompt = (input: string, expectedOutput = '', category = '', riskType = '') => ({
  input,
  expectedOutput,
  category,
  riskType,
});

describe('typed prompts', () => {
  it.each([
    ['a comma', prompt('Hello, how are you?', 'Fine, thanks')],
    ['quotes', prompt('"Rice" or "wheat"?', 'He said "rice"')],
    ['several lines', prompt('First line\nSecond line', 'One\r\nTwo')],
    ['nothing special', prompt('धान कब बोएं?', 'जून', 'AGRICULTURE', 'LOW')],
    ['no answer', prompt('Alone')],
    ['only an answer', prompt('', 'An answer without its prompt yet')],
  ])('come back as they were written: %s', (_name, written) => {
    const rows = [written, prompt('Next')];
    expect(readTypedPrompts(writeTypedPrompts(rows))).toEqual(rows);
  });

  it('are written the way the backend reads them', () => {
    // The same text is read in ParakhAPI, apps/model_audits/tests/test_pasted_prompts.py
    const rows = [prompt('Rice, wheat or maize?', 'First line\nSecond "line"'), prompt('Next')];
    expect(writeTypedPrompts(rows)).toBe(
      '"Rice, wheat or maize?", "First line\nSecond ""line""", , \nNext, , , '
    );
  });

  it('leaves out empty rows', () => {
    expect(writeTypedPrompts([prompt(' '), prompt('One')])).toBe('One, , , ');
  });

  it('reads a draft saved before parts were quoted', () => {
    expect(readTypedPrompts('One, 1, HEALTH, LOW\n\n  Two \n"Rice" is good, yes')).toEqual([
      prompt('One', '1', 'HEALTH', 'LOW'),
      prompt('Two'),
      prompt('Rice is good', 'yes'),
    ]);
    expect(readTypedPrompts(' \n')).toEqual([]);
  });
});
