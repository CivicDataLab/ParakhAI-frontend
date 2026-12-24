import React from 'react';
import { TooltipProvider } from '@radix-ui/react-tooltip';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PickedPrompt } from '@/features/prompt-selection/types/prompt-selection';
import NewEvaluationContent from '@/app/[locale]/dashboard/ai-maker/[orgId]/evaluations/components/NewEvaluationContent';
import { act, fireEvent, render, screen, waitFor, within } from '@/testing/utils';

// The evaluation page with a saved draft, from opening it to running or leaving it. Only the network,
// the session and the router are faked.

const push = vi.fn();
const request = vi.fn();
const graphql = { request, isAuthenticated: true, isLoading: false };
const router = { push };
let searchParams = new URLSearchParams({ auditId: '7' });

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => searchParams,
  useParams: () => ({ locale: 'en' }),
  usePathname: () => '/',
}));
vi.mock('@/lib/graphql-client', () => ({ useGraphQL: () => graphql }));
vi.mock('@/hooks/use-app-session', () => ({ useAppSession: () => ({ user: { name: 'Asha' } }) }));
vi.mock('@/app/[locale]/dashboard/ai-maker/[orgId]/OrganizationContext', () => ({
  useOrganization: () => ({ organization: { name: 'Acme' } }),
}));

const pick = (n: number, datasetId = 'a'): PickedPrompt => ({
  datasetId,
  rowKey: `key-${n}`,
  testInput: `Prompt ${n}`,
  expectedOutput: null,
  edited: false,
});
const library = (id: string, title: string) => ({
  id,
  title,
  description: '',
  promptMetadata: { domain: 'AGRICULTURE' },
  resources: [
    {
      id: `file-${id}`,
      name: 'file',
      noOfEntries: 6000,
      schema: [{ fieldName: 'test_input', format: 'STRING' }],
    },
  ],
});
const LIBRARIES = [library('a', 'Farming'), library('b', 'Health'), library('c', 'Law')];

type Choice = { testDatasetIds: string[]; pickedPrompts: PickedPrompt[] } | null;
let choice: Choice;
let pasted: string;
let needed: string[];
let answers: Record<string, () => unknown>;

const DRAFT = () => ({
  id: '7',
  name: 'My evaluation',
  status: 'DRAFT',
  auditType: 'TECHNICAL_AUDIT',
  evaluationMode: 'BULK',
  auditObjective: 'Check it',
  auditScope: 'AGRICULTURE',
  modelSnapshot: { name: 'M', domain: 'AGRICULTURE', version: { id: 1, version: '1' } },
  modelId: 'model-1',
  modelVersionId: 1,
  modelName: 'M',
  modules: ['SAFETY'],
  metrics: ['TOXICITY'],
  testDatasetIds: ['stale'],
  configuration: { pastedTestCases: pasted },
  createdAt: null,
  completedAt: null,
});

/** What the backend answers, by the operation's name. */
const ANSWERS: typeof answers = {
  GetAudit: () => ({ audit: DRAFT() }),
  GetPromptChoice: () => ({ audit: choice }),
  MetricsByModelType: () => ({
    metricsByModelType: [
      {
        name: 'SAFETY',
        displayName: 'Safety',
        metrics: [{ name: 'TOXICITY', displayName: 'Toxicity', mandatoryInputs: needed }],
      },
    ],
  }),
  AuditDomainOptions: () => ({ auditDomainOptions: [] }),
  GetPromptDatasetsPage: () => ({ promptDatasetsPage: { totalCount: 3, items: LIBRARIES } }),
  UpdateAudit: () => ({ updateAudit: { success: true, message: 'ok', audit: { id: '7' } } }),
  SavePromptChoice: () => ({ updateAudit: { success: true, message: 'ok' } }),
  RunAudit: () => ({ runAudit: { success: true, message: 'ok', audit: { id: '7' } } }),
};

const nameOf = (query: string) => /(?:query|mutation)\s+(\w+)/.exec(query)?.[1] ?? '';
const sent = (operation: string) =>
  request.mock.calls.filter(([query]) => nameOf(query) === operation).map(([, v]) => v?.input ?? v);
const operations = () => request.mock.calls.map(([query]) => nameOf(query));

const runButton = () => screen.getByRole('button', { name: /Run Evaluation/ });
const line = (name: string) => screen.findByRole('listitem', { name });
const tickBox = (name: string) => screen.findByRole('checkbox', { name: `Select ${name}` });

async function open() {
  const page = render(
    <TooltipProvider>
      <NewEvaluationContent orgId="org-1" />
    </TooltipProvider>
  );
  await screen.findByRole('checkbox', { name: 'Select Farming' });
  await waitFor(() => expect(operations()).toContain('GetPromptChoice'));
  return page;
}
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));

async function expectRunBlocked() {
  fireEvent.click(runButton());
  await settle();
  expect(sent('UpdateAudit')).toEqual([]);
  expect(sent('RunAudit')).toEqual([]);
}

describe('an evaluation with chosen libraries', () => {
  beforeEach(() => {
    choice = { testDatasetIds: ['a', 'b'], pickedPrompts: [pick(1)] };
    pasted = '';
    needed = [];
    searchParams = new URLSearchParams({ auditId: '7' });
    answers = { ...ANSWERS };
    push.mockReset();
    window.localStorage.clear();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    request.mockReset();
    request.mockImplementation(async (query: string, variables: { datasetId?: string }) => {
      const name = nameOf(query);
      if (name === 'GetPromptLibrary') {
        return { promptDataset: LIBRARIES.find(({ id }) => id === variables.datasetId) ?? null };
      }
      return (answers[name] ?? (() => ({})))();
    });
  });

  it('opens with every saved library ticked and what each will run', async () => {
    await open();
    expect(within(await line('Farming')).getByText('1 picked')).toBeInTheDocument();
    expect(within(await line('Health')).getByText('First 249 prompts')).toBeInTheDocument();
    expect(await tickBox('Farming')).toBeChecked();
    expect(await tickBox('Health')).toBeChecked();
    expect(await tickBox('Law')).not.toBeChecked();
    expect(operations()).not.toContain('SavePromptChoice');
  });

  it('lets several libraries be ticked, and asks before dropping picks', async () => {
    await open();
    await line('Farming');
    fireEvent.click(await tickBox('Law'));
    expect(await line('Law')).toBeInTheDocument();

    vi.mocked(window.confirm).mockReturnValue(false);
    fireEvent.click(await tickBox('Farming'));
    expect(await line('Farming')).toBeInTheDocument();
    vi.mocked(window.confirm).mockReturnValue(true);
    fireEvent.click(await tickBox('Farming'));
    await waitFor(() => expect(screen.queryByRole('listitem', { name: 'Farming' })).toBeNull());
  });

  it('runs exactly what the page shows: saves it first, and sends no pasted prompts', async () => {
    pasted = 'An old pasted prompt';
    await open();
    await line('Farming');
    fireEvent.click(runButton());
    await waitFor(() => expect(sent('RunAudit')).toHaveLength(1));

    expect(sent('SavePromptChoice')).toEqual([
      { auditId: '7', testDatasetIds: ['a', 'b'], pickedPrompts: [pick(1)] },
    ]);
    expect(sent('RunAudit')[0]).toEqual({
      auditId: '7',
      customTestInputs: null,
      onlyCustomPrompts: false,
    });
    expect(operations().indexOf('SavePromptChoice')).toBeLessThan(operations().indexOf('RunAudit'));
    // Libraries are written in one place only
    expect(sent('UpdateAudit')[0]).not.toHaveProperty('testDatasetIds');
    expect(sent('UpdateAudit')[0].configuration).not.toHaveProperty('selectedPromptDatasetIds');
  });

  it('does not run when the choice could not be saved', async () => {
    answers.SavePromptChoice = () => ({ updateAudit: { success: false, message: 'Too long.' } });
    await open();
    await line('Farming');
    fireEvent.click(runButton());
    expect(await screen.findAllByText('Too long.')).not.toHaveLength(0);
    expect(sent('RunAudit')).toEqual([]);
  });

  it('runs pasted prompts alone, then the libraries again after a refusal', async () => {
    pasted = 'Hello, Hi';
    answers.RunAudit = () => ({ runAudit: { success: false, message: 'Not now', audit: null } });
    await open();
    await line('Farming');
    fireEvent.click(screen.getByRole('radio', { name: /Add your own prompts/ }));
    fireEvent.click(runButton());
    await waitFor(() => expect(sent('RunAudit')).toHaveLength(1));
    expect(sent('RunAudit')[0]).toMatchObject({ onlyCustomPrompts: true });
    expect(sent('RunAudit')[0].customTestInputs).toContain('Hello');

    fireEvent.click(screen.getByRole('radio', { name: /Select prompt libraries/ }));
    await waitFor(() => expect(runButton()).not.toHaveAttribute('aria-disabled', 'true'));
    fireEvent.click(runButton());
    await waitFor(() => expect(sent('RunAudit')).toHaveLength(2));
    expect(sent('SavePromptChoice').at(-1).testDatasetIds).toEqual(['a', 'b']);
  });

  it('blocks a run with more picks than can run', async () => {
    choice = {
      testDatasetIds: ['a'],
      pickedPrompts: Array.from({ length: 251 }, (_, n) => pick(n)),
    };
    await open();
    expect(await screen.findByText(/Unpick 1 or remove a check/)).toBeInTheDocument();
    await expectRunBlocked();
  });

  it('never shows or saves an empty choice when the saved one did not load', async () => {
    choice = null;
    const { unmount } = await open();
    expect(await screen.findByText(/saved for this evaluation couldn't be loaded/)).toBeVisible();
    await expectRunBlocked();
    expect(await tickBox('Farming')).toBeDisabled();
    unmount();
    expect(sent('SavePromptChoice')).toEqual([]);
  });

  it('blocks a run with a picked prompt that lacks an answer a check needs', async () => {
    needed = ['expected_output'];
    choice = { testDatasetIds: ['a'], pickedPrompts: [pick(1)] };
    await open();
    expect(
      await screen.findByText(/1 of your picked prompts has no expected answer/)
    ).toBeVisible();
    await expectRunBlocked();
  });

  it('blocks a run with an untouched library that lacks what a check needs', async () => {
    needed = ['expected_output'];
    choice = { testDatasetIds: ['a'], pickedPrompts: [] };
    await open();
    expect(await screen.findByText(/has no expected answers, which Toxicity needs/)).toBeVisible();
    await expectRunBlocked();
  });

  it('runs a library that could not be loaded only if prompts are picked from it', async () => {
    choice = { testDatasetIds: ['gone'], pickedPrompts: [pick(1, 'gone')] };
    const { unmount } = await open();
    await screen.findByText(/details couldn't be loaded/);
    fireEvent.click(runButton());
    await waitFor(() => expect(sent('RunAudit')).toHaveLength(1));
    unmount();

    request.mockClear();
    choice = { testDatasetIds: ['a', 'gone'], pickedPrompts: [pick(1)] };
    await open();
    await screen.findByText(/details couldn't be loaded/);
    await expectRunBlocked();
  });

  it('keeps the keyboard on the library just ticked', async () => {
    await open();
    await line('Farming');
    (await tickBox('Law')).focus();
    fireEvent.click(await tickBox('Law'));
    await line('Law');
    expect(await tickBox('Law')).toHaveFocus();
  });

  it('shows and sends a typed prompt whole, commas and all', async () => {
    pasted = '"Rice, wheat or maize?", "Maize"';
    await open();
    fireEvent.click(screen.getByRole('radio', { name: /Add your own prompts/ }));
    expect(await screen.findByText('Rice, wheat or maize?')).toBeInTheDocument();
    fireEvent.click(runButton());
    await waitFor(() => expect(sent('RunAudit')).toHaveLength(1));
    expect(sent('RunAudit')[0].customTestInputs).toBe(pasted);
  });

  it.each([
    ['did not open', 'GetAudit', () => ({ audit: null })],
    [
      'opened without its checks',
      'MetricsByModelType',
      () => {
        throw new Error('down');
      },
    ],
  ])('going back never saves over a draft that %s', async (_name, operation, reply) => {
    answers[operation] = reply;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <TooltipProvider>
        <NewEvaluationContent orgId="org-1" />
      </TooltipProvider>
    );
    expect(await screen.findByText(/couldn't be opened in full/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back to List/ }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(sent('UpdateAudit')).toEqual([]);
  });

  it('going back never saves over a draft that is still opening', async () => {
    answers.MetricsByModelType = () => new Promise(() => {});
    render(
      <TooltipProvider>
        <NewEvaluationContent orgId="org-1" />
      </TooltipProvider>
    );
    await waitFor(() => expect(operations()).toContain('MetricsByModelType'));
    await settle();
    fireEvent.click(screen.getByRole('button', { name: /Back to List/ }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(sent('UpdateAudit')).toEqual([]);
  });

  it('does not run a draft that opened without its checks', async () => {
    answers.MetricsByModelType = () => {
      throw new Error('down');
    };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await open();
    await line('Farming');
    fireEvent.click(runButton());
    await settle();
    expect(sent('UpdateAudit')).toEqual([]);
    expect(sent('RunAudit')).toEqual([]);
  });

  it('going back saves a draft that opened in full', async () => {
    await open();
    await line('Farming');
    fireEvent.click(screen.getByRole('button', { name: /Back to List/ }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(sent('UpdateAudit')[0]).toMatchObject({
      evaluationMode: 'BULK',
      metrics: ['TOXICITY'],
      auditObjective: 'Check it',
    });
  });

  it('going back saves a playground draft, which has no checks to load', async () => {
    answers.GetAudit = () => ({
      audit: { ...DRAFT(), evaluationMode: 'PLAYGROUND', modules: [], metrics: [] },
    });
    render(
      <TooltipProvider>
        <NewEvaluationContent orgId="org-1" />
      </TooltipProvider>
    );
    await waitFor(() => expect(operations()).toContain('GetPromptChoice'));
    await settle();
    fireEvent.click(screen.getByRole('button', { name: /Back to List/ }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(sent('UpdateAudit')[0]).toMatchObject({
      evaluationMode: 'PLAYGROUND',
      auditObjective: 'Check it',
    });
  });

  it('going back saves a new evaluation, once it has been created', async () => {
    searchParams = new URLSearchParams({ modelId: 'model-1', versionId: '1', name: 'Mine' });
    answers.GetAIModel = () => ({
      aiModel: { id: 'model-1', name: 'M', displayName: 'M', modelType: 'TEXT_GENERATION' },
    });
    answers.CreateBlankAudit = () => ({
      createBlankAudit: { success: true, message: 'ok', audit: { id: '9' } },
    });
    render(
      <TooltipProvider>
        <NewEvaluationContent orgId="org-1" />
      </TooltipProvider>
    );
    await settle();
    fireEvent.click(screen.getByRole('button', { name: /Back to List/ }));
    await waitFor(() => expect(sent('UpdateAudit')).not.toHaveLength(0));
    expect(sent('UpdateAudit')[0]).toMatchObject({ auditId: '9', name: 'Mine' });
  });

  it.each([
    { has: 'typed prompts and no libraries', libraries: [], opensOn: /Add your own prompts/ },
    { has: 'typed prompts and a library', libraries: ['a'], opensOn: /prompt librar/i },
  ])('opens a draft with $has on what it would run', async ({ libraries, opensOn }) => {
    pasted = 'Typed one';
    choice = { testDatasetIds: libraries, pickedPrompts: [] };
    render(
      <TooltipProvider>
        <NewEvaluationContent orgId="org-1" />
      </TooltipProvider>
    );
    await waitFor(() => expect(operations()).toContain('GetPromptChoice'));
    await settle();
    expect(screen.getByRole('radio', { name: opensOn })).toBeChecked();
  });

  it('says why the last run failed on a draft opened again', async () => {
    const failed = { runNumber: 1, answersSaved: 0, failedAt: '2026-12-24T09:30:00Z' };
    answers.GetAudit = () => ({
      audit: { ...DRAFT(), failedRuns: [{ ...failed, why: 'Too many.', whatToDo: 'Remove 10.' }] },
    });
    await open();
    expect(await screen.findByText('Too many.')).toBeInTheDocument();
    expect(screen.getByText('Remove 10.')).toBeInTheDocument();
    expect(screen.getByText(/^Run 1 failed on/)).toBeInTheDocument();
  });

  it('blocks a run with more typed prompts than can run, with the numbers', async () => {
    pasted = Array.from({ length: 251 }, (_, n) => `Typed ${n}`).join('\n');
    await open();
    fireEvent.click(screen.getByRole('radio', { name: /Add your own prompts/ }));
    expect(
      await screen.findByText(/You've added 251 prompts, but at most 250 can run/)
    ).toBeInTheDocument();
    await expectRunBlocked();
  });

  it('a library that could not be loaded can be removed', async () => {
    choice = { testDatasetIds: ['a', 'gone'], pickedPrompts: [] };
    await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Prompt library' }));
    await waitFor(() =>
      expect(screen.queryByRole('listitem', { name: 'Prompt library' })).toBeNull()
    );
    fireEvent.click(runButton());
    await waitFor(() => expect(sent('RunAudit')).toHaveLength(1));
    expect(sent('SavePromptChoice').at(-1).testDatasetIds).toEqual(['a']);
  });

  it('going back waits for the save', async () => {
    let finish: (answer: unknown) => void = () => {};
    answers.SavePromptChoice = () => new Promise((resolve) => (finish = resolve));
    await open();
    await line('Farming');
    fireEvent.click(await tickBox('Law'));
    fireEvent.click(screen.getByRole('button', { name: /Back to List/ }));
    await waitFor(() => expect(sent('SavePromptChoice')).toHaveLength(1));
    await settle();
    expect(push).not.toHaveBeenCalled();

    finish({ updateAudit: { success: true, message: 'ok' } });
    await waitFor(() => expect(push).toHaveBeenCalled());
  });

  it('going back stays on the page when the save fails', async () => {
    answers.SavePromptChoice = () => ({ updateAudit: { success: false, message: 'Too long.' } });
    await open();
    await line('Farming');
    fireEvent.click(await tickBox('Law'));
    fireEvent.click(screen.getByRole('button', { name: /Back to List/ }));
    expect(await screen.findByText('Too long.')).toBeInTheDocument();
    expect(screen.getByText(/couldn't be saved. Please try again/)).toBeInTheDocument();
    await settle();
    expect(push).not.toHaveBeenCalled();
  });
});
