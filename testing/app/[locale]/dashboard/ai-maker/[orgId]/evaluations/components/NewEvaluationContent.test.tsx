import React from 'react';
import { TooltipProvider } from '@radix-ui/react-tooltip';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PickedPrompt } from '@/features/prompt-selection/types/prompt-selection';
import NewEvaluationContent from '@/app/[locale]/dashboard/ai-maker/[orgId]/evaluations/components/NewEvaluationContent';
import { pick, picks } from '@/testing/features/prompt-selection/samples';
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

const library = (id: string, title: string) => ({
  id,
  title,
  description: '',
  promptMetadata: { domain: 'AGRICULTURE' },
  resources: [{ id: `file-${id}`, noOfEntries: 6000 }],
});
const LIBRARIES = [library('a', 'Farming'), library('b', 'Health'), library('c', 'Law')];

/** 30 prompts per library; only those of "Health" have expected answers. */
const rowsOf = (datasetId: string) => ({
  status: 'OK',
  columns: ['test_input', 'expected_output'],
  promptColumn: 'test_input',
  expectedOutputColumn: 'expected_output',
  hasMore: false,
  items: Array.from({ length: 30 }, (_, n) => ({
    rowKey: `key-${n + 1}`,
    values: [`Prompt ${n + 1}`, datasetId === 'b' ? 'Yes' : null],
  })),
});

type Choice = {
  testDatasetIds: string[];
  pickedPrompts: PickedPrompt[];
  configuration?: { pastedTestCases: string };
} | null;
let choice: Choice;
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
  configuration: { auditorName: 'Asha' },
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
        metrics: [
          { name: 'TOXICITY', displayName: 'Toxicity', mandatoryInputs: needed },
          { name: 'INSULTS', displayName: 'Insults' },
        ],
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
    choice = { testDatasetIds: ['a', 'b'], pickedPrompts: [pick(1), pick(1, 'b')] };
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
      if (answers[name]) return answers[name]();
      if (name === 'GetPromptLibrary') {
        return { promptDataset: LIBRARIES.find(({ id }) => id === variables.datasetId) ?? null };
      }
      return name === 'GetPromptLibraryRows'
        ? { promptDatasetRows: rowsOf(variables.datasetId ?? '') }
        : {};
    });
  });

  it('opens with every saved library ticked and what is picked from each', async () => {
    await open();
    expect(within(await line('Farming')).getByText('1 picked')).toBeInTheDocument();
    expect(within(await line('Health')).getByText('1 picked')).toBeInTheDocument();
    expect(await tickBox('Farming')).toBeChecked();
    expect(await tickBox('Health')).toBeChecked();
    expect(await tickBox('Law')).not.toBeChecked();
    expect(screen.getByText('2 of 250 prompts selected')).toBeInTheDocument();
    expect(operations()).not.toContain('SavePromptChoice');
  });

  it('starts a library that is only ticked with its first 20 prompts, and runs them', async () => {
    await open();
    await line('Farming');
    fireEvent.click(await tickBox('Law'));
    expect(await within(await line('Law')).findByText('First 20 prompts')).toBeInTheDocument();
    fireEvent.click(runButton());
    await waitFor(() => expect(sent('RunAudit')).toHaveLength(1));
    const { testDatasetIds, pickedPrompts } = sent('SavePromptChoice').at(-1);
    expect(testDatasetIds).toEqual(['a', 'b', 'c']);
    expect(pickedPrompts.slice(2)).toEqual(picks(20, 'c', { method: 'FIRST' }));
  });

  it('does not run while a library has given no prompts yet', async () => {
    answers.GetPromptLibraryRows = () => new Promise(() => {});
    choice = { testDatasetIds: ['a', 'b'], pickedPrompts: [pick(1)] };
    await open();
    expect(within(await line('Health')).getByText('Loading prompts…')).toBeInTheDocument();
    await expectRunBlocked();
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

  it('runs exactly what the page shows: saves it first', async () => {
    await open();
    await line('Farming');
    fireEvent.click(runButton());
    await waitFor(() => expect(sent('RunAudit')).toHaveLength(1));

    expect(sent('SavePromptChoice')).toEqual([
      { auditId: '7', testDatasetIds: ['a', 'b'], pickedPrompts: [pick(1), pick(1, 'b')] },
    ]);
    expect(sent('RunAudit')[0]).toEqual({ auditId: '7' });
    expect(operations().indexOf('SavePromptChoice')).toBeLessThan(operations().indexOf('RunAudit'));
    // Libraries are written in one place only
    expect(sent('UpdateAudit')[0]).not.toHaveProperty('testDatasetIds');
    expect(sent('UpdateAudit')[0].configuration).not.toHaveProperty('selectedPromptDatasetIds');
    expect(sent('UpdateAudit')[0].configuration).not.toHaveProperty('pastedTestCases');
  });

  it('does not run when the choice could not be saved', async () => {
    answers.SavePromptChoice = () => ({ updateAudit: { success: false, message: 'Too long.' } });
    await open();
    await line('Farming');
    fireEvent.click(runButton());
    expect(await screen.findAllByText('Too long.')).not.toHaveLength(0);
    expect(sent('RunAudit')).toEqual([]);
  });

  it('runs a person’s own prompts together with a library’s', async () => {
    await open();
    await line('Farming');
    fireEvent.click(screen.getByRole('button', { name: 'Add your own prompt' }));
    fireEvent.change(await screen.findByRole('textbox', { name: /^Prompt/ }), {
      target: { value: 'Rice, wheat or maize?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add prompt' }));
    expect(await screen.findByText('Your own prompt')).toBeInTheDocument();
    fireEvent.click(runButton());
    await waitFor(() => expect(sent('RunAudit')).toHaveLength(1));
    expect(sent('SavePromptChoice').at(-1).pickedPrompts).toEqual([
      pick(1),
      pick(1, 'b'),
      expect.objectContaining({ datasetId: null, testInput: 'Rice, wheat or maize?' }),
    ]);
  });

  it('runs a person’s own prompts alone', async () => {
    choice = { testDatasetIds: [], pickedPrompts: [pick(1, null)] };
    await open();
    await screen.findByText('Your own prompt');
    fireEvent.click(runButton());
    await waitFor(() => expect(sent('RunAudit')).toHaveLength(1));
  });

  it('opens with the saved metrics, and runs what is chosen now', async () => {
    await open();
    expect(screen.getByRole('checkbox', { name: 'Toxicity' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Insults' })).not.toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Insults' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Toxicity' }));
    await line('Farming');
    fireEvent.click(runButton());
    await waitFor(() => expect(sent('RunAudit')).toHaveLength(1));
    expect(sent('UpdateAudit').at(-1)).toMatchObject({ modules: ['SAFETY'], metrics: ['INSULTS'] });
  });

  it('does not run without a metric, and says so', async () => {
    await open();
    await line('Farming');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Toxicity' }));
    await expectRunBlocked();
    expect(screen.getByText('Choose at least one metric.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Insults' }));
    expect(screen.queryByText('Choose at least one metric.')).toBeNull();
  });

  it('chooses no metric for a person whose draft has none', async () => {
    answers.GetAudit = () => ({ audit: { ...DRAFT(), modules: [], metrics: [] } });
    await open();
    expect(await screen.findByText('0 of 2 selected')).toBeInTheDocument();
  });

  it('never saves over a draft whose metrics could not be loaded', async () => {
    answers.MetricsByModelType = () => Promise.reject(new Error('offline'));
    const { unmount } = await open();
    expect(await screen.findByText(/metrics couldn't be loaded/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    await expectRunBlocked();
    unmount();
    expect(sent('UpdateAudit')).toEqual([]);
  });

  it('does not run when nothing is selected', async () => {
    choice = { testDatasetIds: [], pickedPrompts: [] };
    await open();
    expect(await screen.findByText('Please select or add at least one prompt.')).toBeVisible();
    expect(runButton()).toHaveAttribute('aria-disabled', 'true');
    await expectRunBlocked();
  });

  it('blocks a run with more picks than can run', async () => {
    choice = {
      testDatasetIds: ['a'],
      pickedPrompts: picks(251),
    };
    await open();
    expect(await screen.findByText(/Remove 1 or remove a check/)).toBeInTheDocument();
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

  it('leaves prompts without an answer out of a check that needs one, and still runs', async () => {
    needed = ['expected_output'];
    choice = {
      testDatasetIds: ['a', 'b'],
      pickedPrompts: [pick(1), pick(1, 'b', { expectedOutput: 'Yes' })],
    };
    await open();
    expect(await screen.findByText('Toxicity: 1')).toBeInTheDocument();
    fireEvent.click(runButton());
    await waitFor(() => expect(sent('RunAudit')).toHaveLength(1));
  });

  it('blocks a run in which a check would get no prompts', async () => {
    needed = ['expected_output'];
    choice = { testDatasetIds: ['a'], pickedPrompts: [pick(1)] };
    await open();
    expect(
      await screen.findByText(/None of your prompts has the expected answer that Toxicity needs/)
    ).toBeVisible();
    await expectRunBlocked();
  });

  it('runs a library whose name could not be loaded', async () => {
    choice = { testDatasetIds: ['gone'], pickedPrompts: [pick(1, 'gone')] };
    await open();
    await screen.findByText(/name couldn't be loaded/);
    fireEvent.click(runButton());
    await waitFor(() => expect(sent('RunAudit')).toHaveLength(1));
  });

  it('lets no more libraries be ticked once no more prompts fit', async () => {
    choice = { testDatasetIds: ['a'], pickedPrompts: picks(250) };
    await open();
    await line('Farming');
    expect(await tickBox('Law')).toBeDisabled();
    expect(await tickBox('Farming')).toBeEnabled();
  });

  it('keeps the keyboard on the library just ticked', async () => {
    await open();
    await line('Farming');
    (await tickBox('Law')).focus();
    fireEvent.click(await tickBox('Law'));
    await line('Law');
    expect(await tickBox('Law')).toHaveFocus();
  });

  it('opens an older draft with its typed prompts beside its libraries', async () => {
    const configuration = { pastedTestCases: '"Rice, wheat or maize?", "Maize"' };
    choice = { testDatasetIds: ['a'], pickedPrompts: [pick(1)], configuration };
    await open();
    expect(await screen.findByText('Rice, wheat or maize?')).toBeInTheDocument();
    fireEvent.click(runButton());
    await waitFor(() => expect(sent('RunAudit')).toHaveLength(1));
    expect(sent('SavePromptChoice')[0].pickedPrompts).toHaveLength(2);
    expect(sent('SavePromptChoice')[0].configuration).toEqual({ pastedTestCases: '' });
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

  describe('saving the modules and metrics', () => {
    const MODULES = ['SAFETY', 'FAIRNESS'].map((name) => ({
      name,
      displayName: name === 'SAFETY' ? 'Safety' : 'Fairness',
      metrics: [
        {
          name: `${name}_CHECK`,
          displayName: name === 'SAFETY' ? 'Safety check' : 'Fairness check',
          mandatoryInputs: [],
        },
      ],
    }));
    const metricBox = (name: string) => screen.findByRole('checkbox', { name });
    const pause = () => act(async () => void (await new Promise((done) => setTimeout(done, 1000))));

    beforeEach(() => {
      answers.MetricsByModelType = () => ({ metricsByModelType: MODULES });
      const draft = { ...DRAFT(), modules: ['SAFETY'], metrics: ['SAFETY_CHECK'] };
      answers.GetAudit = () => ({ audit: draft });
    });

    it('saves them a moment after they change, without leaving the page', async () => {
      await open();
      fireEvent.click(await metricBox('Fairness check'));
      await waitFor(() => expect(sent('UpdateAudit')).toHaveLength(1), { timeout: 3000 });
      expect(sent('UpdateAudit')[0]).toMatchObject({
        auditId: '7',
        modules: ['SAFETY', 'FAIRNESS'],
        metrics: ['SAFETY_CHECK', 'FAIRNESS_CHECK'],
      });
    });

    it('saves them when the page is left by a link before that moment', async () => {
      const { unmount } = await open();
      fireEvent.click(await metricBox('Fairness check'));
      await settle();
      unmount();
      await settle();
      expect(sent('UpdateAudit')).toHaveLength(1);
      expect(sent('UpdateAudit')[0].modules).toEqual(['SAFETY', 'FAIRNESS']);
    });

    it.each(['TEXT_GENERATION', 'TRANSLATION'])(
      'shows what was saved for a %s model, and saves nothing just by opening it',
      async (modelType) => {
        const draft = { ...DRAFT(), modules: ['SAFETY'], metrics: ['SAFETY_CHECK'] };
        draft.modelSnapshot = { ...draft.modelSnapshot, modelType } as never;
        answers.GetAudit = () => ({ audit: draft });
        await open();
        await pause();
        expect(await metricBox('Safety check')).toBeChecked();
        expect(await metricBox('Fairness check')).not.toBeChecked();
        expect(sent('UpdateAudit')).toEqual([]);
      }
    );

    it('keeps every selected prompt when more are chosen than then fit, and says how many are extra', async () => {
      choice = { testDatasetIds: ['a'], pickedPrompts: picks(130) };
      await open();
      expect(await screen.findByText('130 of 250 prompts selected')).toBeInTheDocument();
      fireEvent.click(await metricBox('Fairness check'));
      expect(await screen.findByText('130 of 125 prompts selected')).toBeInTheDocument();
      expect(screen.getByText('5 extra')).toBeInTheDocument();
      await waitFor(() => expect(sent('UpdateAudit')).toHaveLength(1), { timeout: 3000 });
      expect(sent('SavePromptChoice')).toEqual([]);

      fireEvent.click(await metricBox('Fairness check'));
      expect(await screen.findByText('120 left')).toBeInTheDocument();
    });

    it('starts a new evaluation with none, and saves the ones then chosen', async () => {
      searchParams = new URLSearchParams({
        modelId: 'model-1',
        versionId: '1',
        name: 'Mine',
        evaluationMode: 'BULK',
        auditScope: 'AGRICULTURE',
      });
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
      expect(await screen.findByText('0 of 2 selected')).toBeInTheDocument();
      fireEvent.click(await metricBox('Fairness check'));
      await waitFor(
        () =>
          expect(sent('UpdateAudit').at(-1)).toMatchObject({
            auditId: '9',
            modules: ['FAIRNESS'],
            metrics: ['FAIRNESS_CHECK'],
          }),
        { timeout: 3000 }
      );
    });
  });

  it('says how many prompts fit, above the chosen libraries', async () => {
    await open();
    const limit = await screen.findByText(
      'Maximum test cases for your current selection: 250 input prompts'
    );
    const libraries = screen.getByRole('heading', { name: 'Chosen libraries' });
    expect(limit.compareDocumentPosition(libraries)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.queryByText(/The more checks you choose/)).toBeNull();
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

  it('a library that could not be loaded can be removed', async () => {
    choice = { testDatasetIds: ['a', 'gone'], pickedPrompts: [] };
    await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Prompt library' }));
    await waitFor(() =>
      expect(screen.queryByRole('listitem', { name: 'Prompt library' })).toBeNull()
    );
    await within(await line('Farming')).findByText('First 20 prompts');
    fireEvent.click(runButton());
    await waitFor(() => expect(sent('RunAudit')).toHaveLength(1));
    expect(sent('SavePromptChoice').at(-1).testDatasetIds).toEqual(['a']);
  });

  it('going back waits for the save', async () => {
    let finish: (answer: unknown) => void = () => {};
    answers.SavePromptChoice = () => new Promise((resolve) => (finish = resolve));
    await open();
    await line('Farming');
    fireEvent.click(screen.getByRole('button', { name: 'Remove Farming' }));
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
