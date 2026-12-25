export type Metric = {
  name: string;
  displayName: string;
  /** What the check looks for, shown beside its name. Empty until the server has one */
  description: string;
  /** What a prompt must bring for this check, such as an expected answer */
  mandatoryInputs: string[];
};

/** The metrics of one module, such as "Bias and Fairness" */
export type MetricGroup = { name: string; displayName: string; metrics: Metric[] };

/** A chosen metric, in the form the evaluation page keeps */
export type ChosenMetric = { value: string; label: string; mandatoryInputs?: string[] };

/** `waiting`: nothing has been asked for yet, as no model is known */
export type MetricsLoadState = 'waiting' | 'loading' | 'ready' | 'failed';
