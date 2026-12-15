import { describe, expect, it } from 'vitest';
import { describeRunProgress, getRunStep } from '@/features/dashboard/utils/evaluation';

describe('getRunStep', () => {
  it('names each step of a bulk run with its position', () => {
    expect(getRunStep('IN_PROGRESS', 'GENERATING_RESPONSES', false)).toEqual({
      label: 'Generating model responses',
      number: 1,
      total: 3,
    });
    expect(getRunStep('IN_PROGRESS', 'EVALUATING_RESPONSES', false)?.number).toBe(2);
    expect(getRunStep('IN_PROGRESS', 'SUMMARISING_RESULTS', false)?.number).toBe(3);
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
  it("shows the whole run's percentage with the step it is on", () => {
    const step = getRunStep('IN_PROGRESS', 'GENERATING_RESPONSES', false);
    expect(describeRunProgress(step, 18)).toBe(
      'Evaluation Progress : 18% · Generating model responses (step 1 of 3)'
    );
  });

  it('names the last step while the results are summarised', () => {
    const step = getRunStep('IN_PROGRESS', 'SUMMARISING_RESULTS', false);
    expect(describeRunProgress(step, 95)).toBe(
      'Evaluation Progress : 95% · Summarising results (step 3 of 3)'
    );
  });

  it('says the run is waiting to start before a worker picks it up', () => {
    expect(describeRunProgress(getRunStep('QUEUED', null, false), 0)).toBe(
      'Evaluation Progress : 0% · Waiting to start'
    );
  });

  it('keeps the plain percentage when there is no step', () => {
    expect(describeRunProgress(null, 55)).toBe('Evaluation Progress : 55%');
  });
});
