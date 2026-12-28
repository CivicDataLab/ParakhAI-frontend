import { describe, expect, it } from 'vitest';
import {
  checksLeftOut,
  checksWithoutPrompts,
  chosenChecks,
  countPerCheck,
} from '@/features/prompt-selection/utils/check-needs';
import { BIAS, MISINFORMATION, pick } from '../samples';

const withAnswer = (n: number) => pick(n, 'a', { expectedOutput: 'Yes' });
const ACCURACY = { name: 'ACCURACY', label: 'Accuracy', needs: ['expected_output'] };
const GROUNDING = { name: 'GROUNDING', label: 'Grounding', needs: ['expected_output', 'context'] };

describe('the chosen checks', () => {
  it('are those of chosen modules, each once, with what they need besides the prompt', () => {
    const bias = { value: 'BIAS', label: 'Gender Bias', mandatoryInputs: ['test_input'] };
    const wrong = {
      value: 'MISINFORMATION',
      label: 'Misinformation',
      mandatoryInputs: ['test_input', 'actual_output', 'expected_output'],
    };
    expect(
      chosenChecks(
        { SAFETY: true, FACTS: true, OTHER: false },
        { SAFETY: [bias], FACTS: [bias, wrong], OTHER: [{ value: 'X', label: 'X' }] }
      )
    ).toEqual([BIAS, MISINFORMATION]);
  });
});

describe('how many prompts each check gets', () => {
  it('counts the prompts it can judge', () => {
    const selected = [withAnswer(1), pick(2), pick(3, null, { expectedOutput: ' \u200b' })];
    expect(countPerCheck(selected, [BIAS, MISINFORMATION, GROUNDING])).toEqual([
      { name: 'BIAS', label: 'Gender Bias', count: 3 },
      { name: 'MISINFORMATION', label: 'Misinformation', count: 1 },
      { name: 'GROUNDING', label: 'Grounding', count: 0 },
    ]);
  });

  it('names the checks that leave a prompt out', () => {
    expect(checksLeftOut(pick(1), [BIAS, MISINFORMATION])).toEqual(['Misinformation']);
    expect(checksLeftOut(withAnswer(1), [BIAS, MISINFORMATION])).toEqual([]);
  });
});

// The backend refuses with the same words: ParakhAPI, apps/model_audits/tests/test_check_needs.py
describe('a check that would judge nothing', () => {
  it('is no problem when every check has a prompt, or nothing is selected yet', () => {
    expect(checksWithoutPrompts([withAnswer(1), pick(2)], [BIAS, MISINFORMATION])).toBeNull();
    expect(checksWithoutPrompts([], [MISINFORMATION])).toBeNull();
  });

  it('is named, with what to do', () => {
    expect(checksWithoutPrompts([pick(1)], [BIAS, MISINFORMATION])).toBe(
      'None of your prompts has the expected answer that Misinformation needs. ' +
        'Add a prompt with one, or remove that check.'
    );
    expect(checksWithoutPrompts([pick(1)], [MISINFORMATION, ACCURACY])).toBe(
      'None of your prompts has the expected answer that Misinformation and Accuracy need. ' +
        'Add a prompt with one, or remove those checks.'
    );
  });

  it('can only be removed when a person has no way to add what it needs', () => {
    expect(checksWithoutPrompts([withAnswer(1)], [GROUNDING])).toBe(
      'None of your prompts has the expected answer and context that Grounding needs. ' +
        'Remove that check.'
    );
  });
});
