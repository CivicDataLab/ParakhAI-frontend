import { useState } from 'react';
import { TooltipProvider } from '@radix-ui/react-tooltip';
import { describe, expect, it, vi } from 'vitest';
import type { MetricsLoadState } from '@/features/metric-selection/types/metrics';
import EvaluateOutputSection, {
  createEvaluationIssueRow,
  type EvaluationIssueRow,
} from '@/app/[locale]/dashboard/ai-maker/[orgId]/evaluations/components/manual-evaluation/EvaluateOutputSection';
import { GROUPS } from '@/testing/features/metric-selection/samples';
import { fireEvent, render, screen, within } from '@/testing/utils';

// Marking an answer in the playground: which metric each issue is about

const onRetry = vi.fn();
const issue = (fields: Partial<EvaluationIssueRow> = {}) => ({
  ...createEvaluationIssueRow(),
  ...fields,
});

function Section({
  first,
  state = 'ready',
}: {
  first: EvaluationIssueRow[];
  state?: MetricsLoadState;
}) {
  const [rows, setRows] = useState(first);
  return (
    <TooltipProvider>
      <EvaluateOutputSection
        issueRows={rows}
        metricGroups={GROUPS}
        metricsState={state}
        onRetryMetrics={onRetry}
        onIssueRowsChange={setRows}
        onAddIssue={() => {}}
        onSave={() => {}}
        onGenerateReason={async () => {}}
      />
    </TooltipProvider>
  );
}

const issues = () => screen.getAllByRole('radiogroup').map((each) => within(each));

describe('the metric of an issue', () => {
  it('is one of all the metrics, by module', () => {
    render(<Section first={[issue()]} />);
    const [first] = issues();
    expect(first.getAllByRole('radio')).toHaveLength(3);
    fireEvent.click(first.getByRole('radio', { name: 'Caste Bias' }));
    expect(first.getByRole('radio', { name: 'Caste Bias' })).toBeChecked();
    fireEvent.click(first.getByRole('radio', { name: 'Gender Bias' }));
    expect(first.getByRole('radio', { name: 'Caste Bias' })).not.toBeChecked();
  });

  it('is not offered to another issue', () => {
    render(<Section first={[issue({ issueType: 'WRONG' }), issue()]} />);
    const [first, second] = issues();
    expect(first.getByRole('radio', { name: 'Misinformation' })).toBeChecked();
    expect(second.queryByRole('radio', { name: 'Misinformation' })).toBeNull();
    expect(second.getAllByRole('radio')).toHaveLength(2);
  });

  it('gets no reason from the AI when it needs an expected answer', () => {
    const rows = [
      issue({ issueType: 'WRONG', severity: 'LOW' }),
      issue({ issueType: 'GENDER', severity: 'LOW' }),
    ];
    render(<Section first={rows} />);
    const [wrong, gender] = screen.getAllByRole('button', { name: /Generate with AI/ });
    expect(wrong).toBeDisabled();
    expect(gender).toBeEnabled();
  });

  it('can be loaded again', () => {
    render(<Section first={[issue()]} state="failed" />);
    expect(screen.queryByRole('radio')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
