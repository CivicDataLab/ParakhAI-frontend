'use client';

import { Text } from 'opub-ui';
import { describeRunProgress, type RunStep } from '@/features/dashboard/utils/evaluation';
import ProgressBar from '@/components/common/ProgressBar';

type EvaluationProgressSectionProps = {
  /** The whole run's progress, shown as one bar */
  progressPercent: number;
  /** The step the run is on; null shows the plain percentage */
  step: RunStep | null;
};

const EvaluationProgressSection = ({ progressPercent, step }: EvaluationProgressSectionProps) => {
  const text = describeRunProgress(step, progressPercent);
  return (
    <div className="mb-8 flex flex-col gap-2">
      <Text variant="bodySm" className="text-gray-600 block">
        Evaluation results will load once the evaluation is completed.
      </Text>
      <Text variant="bodySm" className="text-gray-600 block">
        {text}
      </Text>
      <ProgressBar value={progressPercent} max={100} color="highlight" size="small" />
    </div>
  );
};

export default EvaluationProgressSection;
