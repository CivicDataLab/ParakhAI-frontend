import { describe, expect, it } from 'vitest';
import { readTypedPrompts } from '@/features/prompt-selection/utils/typed-prompts';

const prompt = (testInput: string, expectedOutput = '') => ({ testInput, expectedOutput });

describe('prompts typed on an older page', () => {
  it('are read whole, with commas, quotes and line breaks in them', () => {
    // The same text is read in ParakhAPI, apps/model_audits/tests/test_pasted_prompts.py
    const text = '"Rice, wheat or maize?", "First line\nSecond ""line""", , \nNext, , , ';
    expect(readTypedPrompts(text)).toEqual([
      prompt('Rice, wheat or maize?', 'First line\nSecond "line"'),
      prompt('Next'),
    ]);
  });

  it('are read from drafts saved before parts were quoted', () => {
    expect(readTypedPrompts('One, 1, HEALTH, LOW\n\n  Two \n"Rice" is good, yes')).toEqual([
      prompt('One', '1'),
      prompt('Two'),
      prompt('Rice is good', 'yes'),
    ]);
  });

  it('are left out when they have no prompt, which never ran', () => {
    expect(readTypedPrompts(' \n, An answer alone\nOne')).toEqual([prompt('One')]);
    expect(readTypedPrompts('')).toEqual([]);
  });
});
