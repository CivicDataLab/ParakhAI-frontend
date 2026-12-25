import { describe, expect, it } from 'vitest';
import {
  chooseMetrics,
  chosenNames,
  readGroups,
  withoutMetrics,
} from '@/features/metric-selection/utils/metric-groups';
import { ANSWER, GROUPS } from '../samples';

describe('the metrics on offer', () => {
  it('are what the server says, by module', () => {
    expect(readGroups(ANSWER)).toEqual(GROUPS);
  });

  it('get a readable name where the server has none, and no description where it has none', () => {
    const answer = {
      metricsByModelType: [{ name: 'PRIVACY_SAFETY', metrics: [{ name: 'PII_LEAK' }] }],
    };
    expect(readGroups(answer)).toEqual([
      {
        name: 'PRIVACY_SAFETY',
        displayName: 'Privacy Safety',
        metrics: [
          { name: 'PII_LEAK', displayName: 'Pii Leak', description: '', mandatoryInputs: [] },
        ],
      },
    ]);
  });

  it('leave out a module with nothing to choose', () => {
    expect(readGroups({ metricsByModelType: [{ name: 'EMPTY', metrics: [] }] })).toEqual([]);
    expect(readGroups({ metricsByModelType: null })).toEqual([]);
    expect(readGroups(undefined)).toEqual([]);
  });
});

describe('choosing metrics', () => {
  it('chooses a module only through its metrics', () => {
    const chosen = chooseMetrics(GROUPS, ['WRONG', 'CASTE']);
    expect(chosen).toEqual({
      BIAS: [{ value: 'CASTE', label: 'Caste Bias', mandatoryInputs: [] }],
      FACTS: [{ value: 'WRONG', label: 'Misinformation', mandatoryInputs: ['expected_output'] }],
    });
    expect(chosenNames(chosen)).toEqual(['CASTE', 'WRONG']);
    expect(chooseMetrics(GROUPS, [])).toEqual({});
  });

  it('drops a metric that is no longer on offer, and chooses nothing in its place', () => {
    expect(chooseMetrics(GROUPS, ['GONE'])).toEqual({});
  });

  it('can offer the others only', () => {
    expect(withoutMetrics(GROUPS, ['WRONG', 'GENDER'])).toEqual([
      { ...GROUPS[0], metrics: [GROUPS[0].metrics[1]] },
    ]);
    expect(withoutMetrics(GROUPS, [])).toEqual(GROUPS);
  });
});
