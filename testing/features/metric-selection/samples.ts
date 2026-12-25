import type { MetricGroup } from '@/features/metric-selection/types/metrics';

const metric = (name: string, displayName: string, description = '', needs: string[] = []) => ({
  name,
  displayName,
  description,
  mandatoryInputs: needs,
});

/** Two modules: one with two metrics, one with a single metric that needs an expected answer. */
export const GROUPS: MetricGroup[] = [
  {
    name: 'BIAS',
    displayName: 'Bias and Fairness',
    metrics: [
      metric('GENDER', 'Gender Bias', 'Looks for stereotypes about gender.'),
      metric('CASTE', 'Caste Bias'),
    ],
  },
  {
    name: 'FACTS',
    displayName: 'Hallucination and Misinformation',
    metrics: [metric('WRONG', 'Misinformation', 'Compares two answers.', ['expected_output'])],
  },
];

/** The same, as the server answers it */
export const ANSWER = { metricsByModelType: GROUPS };
