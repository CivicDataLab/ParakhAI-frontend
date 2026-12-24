import React from 'react';
import { describe, expect, it } from 'vitest';
import EarlierRuns from '@/features/dashboard/components/EarlierRuns';
import EvaluationFailedBanner from '@/features/dashboard/components/EvaluationFailedBanner';
import type { FailedRun } from '@/features/dashboard/types/audit';
import { render, screen } from '../../../utils';

const run = (runNumber: number, changes: Partial<FailedRun> = {}): FailedRun => ({
  runNumber,
  why: `Reason ${runNumber}`,
  whatToDo: `Fix ${runNumber}`,
  answersSaved: 0,
  failedAt: '2026-12-24T09:30:00Z',
  ...changes,
});

describe('EvaluationFailedBanner', () => {
  it('says what went wrong and what to do about it', () => {
    render(<EvaluationFailedBanner failedRun={run(1)} />);
    expect(screen.getByText('What went wrong')).toBeInTheDocument();
    expect(screen.getByText('Reason 1')).toBeInTheDocument();
    expect(screen.getByText('What you can do')).toBeInTheDocument();
    expect(screen.getByText('Fix 1')).toBeInTheDocument();
  });

  it('still says it failed when no reason came with it', () => {
    render(<EvaluationFailedBanner failedRun={undefined} />);
    expect(screen.getByText('Evaluation failed')).toBeInTheDocument();
    expect(screen.queryByText('What went wrong')).toBeNull();
  });
});

describe('EarlierRuns', () => {
  it('lists each failed run with when and why', () => {
    render(<EarlierRuns runs={[run(1), run(2, { failedAt: null })]} />);
    expect(screen.getByText('Earlier runs')).toBeInTheDocument();
    expect(screen.getByText(/^Run 1 failed on 24 Dec 2026/)).toBeInTheDocument();
    expect(screen.getByText('Run 2 failed')).toBeInTheDocument();
    expect(screen.getByText('Reason 2')).toBeInTheDocument();
  });

  it('shows nothing for an evaluation that never failed', () => {
    const { container } = render(<EarlierRuns runs={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
