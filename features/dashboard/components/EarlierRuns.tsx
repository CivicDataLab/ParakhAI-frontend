'use client';

import { Text } from 'opub-ui';
import type { FailedRun } from '@/features/dashboard/types/audit';
import { describeFailedRun } from '@/features/dashboard/utils/evaluation';

/** The runs of this evaluation that failed before the one the page shows. */
const EarlierRuns = ({ runs }: { runs: FailedRun[] }) => {
  if (runs.length === 0) return null;
  return (
    <section className="mb-8" aria-label="Earlier runs">
      <Text variant="bodyMd" fontWeight="bold" className="text-gray-900 mb-2 block">
        Earlier runs
      </Text>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {runs.map((run) => (
          <li key={run.runNumber}>
            <Text variant="bodyMd" fontWeight="semibold" className="text-gray-900 block">
              {describeFailedRun(run)}
            </Text>
            <Text variant="bodyMd" className="text-gray-600 block whitespace-pre-wrap">
              {run.why}
            </Text>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default EarlierRuns;
