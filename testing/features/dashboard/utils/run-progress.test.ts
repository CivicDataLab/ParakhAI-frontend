import { describe, expect, it } from 'vitest';
import { describeRunProgress, getRunStep } from '@/features/dashboard/utils/evaluation';

describe('getRunStep', () => {
  it('names each step of a bulk run with its position', () => {
    expect(getRunStep('QUEUED', 'GENERATING_RESPONSES', false)).toEqual({
      label: 'Generating model responses',
      number: 1,
      total: 3,
      showsPercent: true,
    });
    expect(getRunStep('IN_PROGRESS', 'EVALUATING_RESPONSES', false)?.number).toBe(2);
    expect(getRunStep('IN_PROGRESS', 'SUMMARISING_RESULTS', false)).toMatchObject({
      number: 3,
      showsPercent: false,
    });
  });

  it('says a queued run with no step yet is waiting to start', () => {
    expect(getRunStep('QUEUED', null, false)).toMatchObject({
      label: 'Waiting to start',
      number: null,
    });
  });

  it('shows no step for a playground evaluation or a run started before steps were recorded', () => {
    expect(getRunStep('QUEUED', null, true)).toBeNull();
    expect(getRunStep('IN_PROGRESS', 'EVALUATING_RESPONSES', true)).toBeNull();
    expect(getRunStep('IN_PROGRESS', null, false)).toBeNull();
  });
});

describe('describeRunProgress', () => {
  it("shows the step and that step's own percentage", () => {
    const step = getRunStep('QUEUED', 'GENERATING_RESPONSES', false);
    expect(describeRunProgress(step, 40)).toEqual({
      text: 'Step 1 of 3: Generating model responses · 40%',
      barValue: 40,
    });
  });

  it('fills the bar while the results are summarised, without a percentage', () => {
    const step = getRunStep('IN_PROGRESS', 'SUMMARISING_RESULTS', false);
    expect(describeRunProgress(step, 100)).toEqual({
      text: 'Step 3 of 3: Summarising results',
      barValue: 100,
    });
  });

  it('shows an empty bar while waiting to start', () => {
    expect(describeRunProgress(getRunStep('QUEUED', null, false), 0)).toEqual({
      text: 'Waiting to start',
      barValue: 0,
    });
  });

  it('keeps the plain percentage when there is no step', () => {
    expect(describeRunProgress(null, 55)).toEqual({
      text: 'Evaluation Progress : 55%',
      barValue: 55,
    });
  });
});
