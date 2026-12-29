'use client';

import { Text } from 'opub-ui';
import type { FailedRun } from '@/features/dashboard/types/audit';

type EvaluationFailedBannerProps = {
  failedRun?: FailedRun;
  title?: string;
};

const Part = ({ heading, children }: { heading: string; children: string }) => (
  <>
    <Text variant="bodyMd" fontWeight="semibold" className="text-gray-900 mb-1 block">
      {heading}
    </Text>
    <Text variant="bodyMd" className="text-gray-900 mb-4 block whitespace-pre-wrap">
      {children}
    </Text>
  </>
);

/** Why a run failed and what the person can do about it, both worded by the backend. */
const EvaluationFailedBanner = ({
  failedRun,
  title = 'Evaluation failed',
}: EvaluationFailedBannerProps) => (
  <div className="mb-8 mt-6">
    <Text variant="bodyMd" fontWeight="bold" className="mb-3 block text-[#DC2626]">
      {title}
    </Text>
    {failedRun && (
      <>
        <Part heading="What went wrong">{failedRun.why}</Part>
        <Part heading="What you can do">{failedRun.whatToDo}</Part>
      </>
    )}
  </div>
);

export default EvaluationFailedBanner;
