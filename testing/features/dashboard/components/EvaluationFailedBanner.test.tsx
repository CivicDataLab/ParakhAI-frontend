import React from 'react';
import { describe, expect, it } from 'vitest';
import EvaluationFailedBanner from '@/features/dashboard/components/EvaluationFailedBanner';
import { render, screen } from '../../../utils';

describe('EvaluationFailedBanner', () => {
  it('does not blame the model when the prompts could not be loaded', () => {
    const reason = 'The prompt library "Farming" couldn\'t be loaded from CivicDataSpace.';
    render(
      <EvaluationFailedBanner
        errorDetails={null}
        errorMessage={`Failed to load audit tests: ${reason}`}
      />
    );
    expect(screen.getByText(/prompts couldn't be prepared/)).toBeInTheDocument();
    expect(screen.getByText(reason)).toBeInTheDocument();
    expect(screen.queryByText(/returned a response from the model/)).toBeNull();
  });

  it('still explains a model that never answered', () => {
    render(<EvaluationFailedBanner errorDetails={null} errorMessage="No successful tests" />);
    expect(screen.getByText(/returned a response from the model/)).toBeInTheDocument();
    expect(screen.getByText('No successful tests')).toBeInTheDocument();
  });
});
