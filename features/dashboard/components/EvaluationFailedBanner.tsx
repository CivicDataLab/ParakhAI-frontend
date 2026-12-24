'use client';

import { Text } from 'opub-ui';
import { formatAuditErrorDetails } from '@/features/dashboard/utils/evaluation';

// How the backend begins the reason when a run stopped before any prompt was sent to the model
const PROMPTS_NOT_LOADED = 'Failed to load audit tests: ';

type EvaluationFailedBannerProps = {
  errorDetails: unknown;
  errorMessage: string | null;
};

const EvaluationFailedBanner = ({ errorDetails, errorMessage }: EvaluationFailedBannerProps) => {
  const promptsNotLoaded = errorMessage?.startsWith(PROMPTS_NOT_LOADED);
  const errorText =
    formatAuditErrorDetails({ errorDetails, errorMessage }).replace(PROMPTS_NOT_LOADED, '') ||
    'No additional details available.';

  return (
    <div className="mb-8 mt-6">
      <Text variant="bodyMd" fontWeight="bold" className="mb-3 block text-[#DC2626]">
        Evaluation failed
      </Text>
      <Text variant="bodyMd" className="text-gray-900 mb-3 block">
        {promptsNotLoaded
          ? "The prompts couldn't be prepared, so nothing was evaluated."
          : 'None of the test cases returned a response from the model.'}
      </Text>
      <Text variant="bodyMd" className="text-gray-900 mb-4 block">
        {promptsNotLoaded
          ? 'Please check the reason below, then start a new evaluation.'
          : 'This may be caused by a temporary connectivity issue, server outage, or model unavailability. Please try a new evaluation after some time.'}
      </Text>
      <Text variant="bodyMd" fontWeight="semibold" className="text-gray-900 mb-1 block">
        Error details:
      </Text>
      <Text variant="bodyMd" className="text-gray-500 block whitespace-pre-wrap">
        {errorText}
      </Text>
    </div>
  );
};

export default EvaluationFailedBanner;
