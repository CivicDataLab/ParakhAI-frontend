'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { REOPEN_FAILED_AUDIT_MUTATION } from '@/features/dashboard/api/evaluation-queries';
import { useGraphQL } from '@/lib/graphql-client';

const NOT_OPENED = "The evaluation couldn't be opened for editing. Please try again.";

type UseReopenEvaluationParams = { auditId: string; orgId?: string; draftHref: string };

/** Turns a failed evaluation back into a draft and goes to it; `problem` says why when that didn't work. */
export function useReopenEvaluation({ auditId, orgId, draftHref }: UseReopenEvaluationParams) {
  const { request } = useGraphQL();
  const router = useRouter();
  const [isOpening, setIsOpening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const stopWith = (reason: string) => {
    setIsOpening(false);
    setProblem(reason);
  };

  const reopen = async () => {
    setIsOpening(true);
    setProblem(null);
    try {
      const { reopenFailedAudit } = await request<{
        reopenFailedAudit: { success: boolean; message: string };
      }>(REOPEN_FAILED_AUDIT_MUTATION, { auditId }, orgId ? { organization: orgId } : undefined);
      if (!reopenFailedAudit.success) return stopWith(reopenFailedAudit.message || NOT_OPENED);
      // In place of this page, which has nothing to show any more. Stays "Opening..." until the draft is there
      router.replace(draftHref);
    } catch {
      // The error itself can carry the whole response, so it isn't shown
      stopWith(NOT_OPENED);
    }
  };

  return { reopen, isOpening, problem };
}
