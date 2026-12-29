import React from 'react';
import { TooltipProvider } from '@radix-ui/react-tooltip';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EvaluationDetail from '@/features/dashboard/components/EvaluationDetail';
import { act, fireEvent, render, screen, waitFor, within } from '@/testing/utils';

// A failed evaluation's page, from why it failed to opening it again. Only the network, the session, the
// router and the parts for other states are faked.

const replace = vi.fn();
const request = vi.fn();
const graphql = { request, isAuthenticated: true, isLoading: false };
const router = { replace };

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useParams: () => ({ locale: 'en' }),
  usePathname: () => '/',
}));
vi.mock('@/lib/graphql-client', () => ({ useGraphQL: () => graphql }));
vi.mock('@/app/[locale]/dashboard/ai-maker/[orgId]/OrganizationContext', () => ({
  useOrganization: () => ({ organization: { name: 'Acme' } }),
}));
vi.mock(
  '@/app/[locale]/dashboard/ai-maker/[orgId]/evaluations/components/manual-evaluation',
  () => ({ default: () => null })
);
vi.mock('@/features/dashboard/components/AuditResultsList', () => ({ default: () => null }));

const RUN_1 = {
  runNumber: 1,
  why: 'The model did not answer.',
  whatToDo: 'Wait a while, then run it again.',
  answersSaved: 0,
  failedAt: '2026-12-24T09:30:00Z',
};
const FAILED = {
  id: '7',
  name: 'My evaluation',
  status: 'FAILED',
  auditType: 'TECHNICAL_AUDIT',
  evaluationMode: 'BULK',
  modelId: 'model-1',
  modelVersionId: 3,
  modelName: 'M',
  modules: ['SAFETY'],
  metrics: ['TOXICITY'],
  configuration: {},
  errorMessage: 'No successful AuditTest objects found',
  createdAt: '2026-12-24T09:00:00Z',
  completedAt: '2026-12-24T09:30:00Z',
  failedRuns: [RUN_1],
};

let audit: Record<string, unknown>;
let reopened: () => unknown;
const reopenings = () => request.mock.calls.filter(([query]) => /reopenFailedAudit/.test(query));

beforeEach(() => {
  vi.clearAllMocks();
  audit = FAILED;
  reopened = () => ({ reopenFailedAudit: { success: true, message: 'ok' } });
  request.mockImplementation(async (query: string) =>
    /reopenFailedAudit/.test(query) ? reopened() : { audit, auditSummaries: [], auditResults: [] }
  );
});

const open = (props: Partial<React.ComponentProps<typeof EvaluationDetail>> = {}) =>
  render(
    <TooltipProvider>
      <EvaluationDetail
        evaluationId="7"
        orgId="org-1"
        backLink="/en/dashboard/ai-maker/org-1/evaluations"
        backLinkText="Back to List"
        {...props}
      />
    </TooltipProvider>
  );
const editButton = () => screen.findByRole('button', { name: 'Edit and run again' });
const settle = () => act(() => new Promise((done) => setTimeout(done, 0)));

describe('a failed evaluation', () => {
  it('says why and what to do, and never shows the raw error', async () => {
    open();
    expect(await screen.findByText(RUN_1.why)).toBeInTheDocument();
    expect(screen.getByText(RUN_1.whatToDo)).toBeInTheDocument();
    expect(screen.queryByText(/AuditTest/)).toBeNull();
    // This failure is the one shown above, not an earlier one
    expect(screen.queryByText('Earlier runs')).toBeNull();
  });

  it('has one way back to the list, where other evaluations have theirs', async () => {
    open();
    await editButton();
    expect(screen.getAllByText('Back to List')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull();
  });

  it('opens as a draft of the same evaluation, in one click when nothing would be lost', async () => {
    open();
    fireEvent.click(await editButton());
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/en/dashboard/ai-maker/org-1/evaluations/new?auditId=7')
    );
    expect(reopenings()).toHaveLength(1);
    expect(reopenings()[0].slice(1)).toEqual([{ auditId: '7' }, { organization: 'org-1' }]);
  });

  it("opens an evaluator's draft with the model it is for", async () => {
    open({ orgId: undefined, backLink: '/en/dashboard/auditor/evaluations' });
    fireEvent.click(await editButton());
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith(
        '/en/dashboard/auditor/evaluations/new?auditId=7&modelId=model-1&versionId=3'
      )
    );
  });

  it('asks first when answers were saved, and does nothing when the person changes their mind', async () => {
    audit = { ...FAILED, failedRuns: [{ ...RUN_1, answersSaved: 12 }] };
    open();
    fireEvent.click(await editButton());
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/12 answers/)).toBeInTheDocument();
    expect(reopenings()).toHaveLength(0);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(reopenings()).toHaveLength(0);

    fireEvent.click(await editButton());
    const again = await screen.findByRole('dialog');
    fireEvent.click(within(again).getByRole('button', { name: 'Clear and edit' }));
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
    expect(reopenings()).toHaveLength(1);
  });

  it('sends one request however often it is clicked', async () => {
    let finish: (answer: unknown) => void = () => {};
    reopened = () => new Promise((done) => (finish = done));
    open();
    const button = await editButton();
    fireEvent.click(button);
    fireEvent.click(button);
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Opening...' }));
    expect(reopenings()).toHaveLength(1);
    await act(async () => finish({ reopenFailedAudit: { success: true, message: 'ok' } }));
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it.each([
    {
      when: 'it was refused',
      answer: () => ({ reopenFailedAudit: { success: false, message: 'Refresh the page.' } }),
      message: 'Refresh the page.',
    },
    {
      when: 'the network failed',
      answer: () => {
        throw new Error('GraphQL Error (Code: 502): {"response":"AuditTest"}');
      },
      message: "The evaluation couldn't be opened for editing. Please try again.",
    },
  ])('stays on the page and says why when $when', async ({ answer, message }) => {
    reopened = answer;
    open();
    fireEvent.click(await editButton());
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
    expect(await editButton()).toBeInTheDocument();
  });
});

describe('other evaluations', () => {
  it('shows the runs that failed before a completed one, and no edit button', async () => {
    audit = { ...FAILED, status: 'COMPLETED', errorMessage: '' };
    open();
    expect(await screen.findByText('Earlier runs')).toBeInTheDocument();
    expect(screen.getByText(/^Run 1 failed on/)).toBeInTheDocument();
    expect(screen.queryByText('Evaluation failed')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit and run again' })).toBeNull();
  });

  it('keeps the earlier failures apart from the current one', async () => {
    audit = { ...FAILED, failedRuns: [RUN_1, { ...RUN_1, runNumber: 2, why: 'The new reason.' }] };
    open();
    expect(await screen.findByText('The new reason.')).toBeInTheDocument();
    expect(screen.getByText(/^Run 1 failed on/)).toBeInTheDocument();
    expect(screen.queryByText(/^Run 2 failed/)).toBeNull();
  });
});
