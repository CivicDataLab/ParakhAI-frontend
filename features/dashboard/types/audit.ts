export type RiskDistribution = Record<string, number>;

/** A run that failed, in the backend's words for the person who ran it. */
export type FailedRun = {
  runNumber: number;
  why: string;
  whatToDo: string;
  /** Model answers it had saved; opening the evaluation again clears them */
  answersSaved: number;
  failedAt: string | null;
};

export type Audit = {
  auditType: string;
  evaluationMode: string;
  auditScope?: string | null;
  auditObjective?: string | null;
  modelVersionId?: number | null;
  modelSnapshot?: any;
  id: string;
  name: string;
  modelId: string;
  modelName: string | null;
  status: string;
  modules: string[];
  metrics: string[];
  configuration: any;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  skippedTests: number;
  errorMessage: string | null;
  /** Oldest first; the last one is why the evaluation stands failed now */
  failedRuns: FailedRun[];
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  progressPercentage?: number | null;
  /** The step a bulk run is on (GENERATING_RESPONSES, EVALUATING_RESPONSES, SUMMARISING_RESULTS); null before it starts */
  progressStage?: string | null;
};

export type TestCase = {
  id: string;
  input: string;
  output: string;
  evaluationModule: string;
  evaluationMetric: string;
  riskSeverity: 'High' | 'Medium' | 'Low' | 'No risk';
  reason: string;
};

export type EvaluationDetailProps = {
  evaluationId: string;
  backLink: string;
  backLinkText?: string;
  orgId?: string;
};
