import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChosenLibrary } from '@/features/prompt-selection/api/use-chosen-libraries';
import { ChosenLibraries } from '@/features/prompt-selection/components/ChosenLibraries';
import type { PromptSelection } from '@/features/prompt-selection/hooks/use-prompt-selection';
import type { PickedPrompt } from '@/features/prompt-selection/types/prompt-selection';
import { toLibrary } from '@/features/prompt-selection/utils/library-files';
import { fireEvent, render, screen, within } from '../../../utils';

vi.mock('@/lib/graphql-client', () => ({
  useGraphQL: () => ({ request: vi.fn(), isAuthenticated: true }),
}));

const chosen = (id: string, title: string, names = ['test_input'], entries = 6000) => ({
  id,
  state: 'ready' as const,
  retry: vi.fn(),
  library: toLibrary({
    id,
    title,
    resources: [
      {
        id: 'f',
        name: 'f',
        noOfEntries: entries,
        schema: names.map((fieldName) => ({ fieldName, format: 'STRING' })),
      },
    ],
  }),
});
const pick = (n: number, datasetId = 'a', changes: Partial<PickedPrompt> = {}): PickedPrompt => ({
  datasetId,
  rowKey: `key-${n}`,
  testInput: `Prompt ${n}`,
  expectedOutput: null,
  edited: false,
  ...changes,
});

const selection = (changes: Partial<PromptSelection> = {}): PromptSelection => ({
  libraryIds: ['a', 'b'],
  picks: [],
  loadState: 'ready',
  saveState: 'saved',
  saveError: null,
  retryLoad: vi.fn(),
  addLibrary: vi.fn(),
  removeLibrary: vi.fn(),
  tick: vi.fn(),
  untick: vi.fn(),
  edit: vi.fn(),
  clearPicks: vi.fn(),
  flush: vi.fn(async () => true),
  saveNow: vi.fn(async () => null),
  ...changes,
});

const NEEDS = { expected_output: ['Misinformation'] };
const show = (
  state: PromptSelection,
  libraries: ChosenLibrary[],
  needs = {},
  problem: string | null = null
) =>
  render(
    <ChosenLibraries
      orgId="org-1"
      selection={state}
      libraries={libraries}
      limit={100}
      needs={needs}
      checkOptions={[]}
      problem={problem}
    />
  );
const item = (name: string) => screen.getByRole('listitem', { name });

describe('ChosenLibraries', () => {
  beforeEach(() => void vi.spyOn(window, 'confirm').mockReset().mockReturnValue(true));

  it('says what will run from each library', () => {
    show(selection({ picks: [pick(1), pick(2, 'a', { edited: true })] }), [
      chosen('a', 'Farming'),
      chosen('b', 'Health'),
    ]);
    expect(within(item('Farming')).getByText('2 picked, 1 edited')).toBeInTheDocument();
    expect(within(item('Health')).getByText('First 98 prompts')).toBeInTheDocument();
  });

  it('asks before removing a library that has picks', () => {
    const state = selection({ picks: [pick(1)] });
    vi.mocked(window.confirm).mockReturnValue(false);
    show(state, [chosen('a', 'Farming'), chosen('b', 'Health')]);

    fireEvent.click(screen.getByRole('button', { name: 'Remove Farming' }));
    expect(state.removeLibrary).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Health' }));
    expect(state.removeLibrary).toHaveBeenCalledWith('b');
    expect(window.confirm).toHaveBeenCalledTimes(1);
  });

  it('goes back to the first prompts only after asking', () => {
    const state = selection({ picks: [pick(1)] });
    show(state, [chosen('a', 'Farming')]);
    fireEvent.click(screen.getByRole('button', { name: 'Use the first prompts instead' }));
    expect(window.confirm).toHaveBeenCalled();
    expect(state.clearPicks).toHaveBeenCalledWith('a');
  });

  it('a library that could not be loaded can be tried again or removed, and keeps its picks', () => {
    const retry = vi.fn();
    const state = selection({ picks: [pick(1)] });
    show(state, [{ id: 'a', state: 'failed', retry }]);

    const line = item('Prompt library');
    expect(within(line).getByText(/couldn't be loaded/)).toBeInTheDocument();
    expect(within(line).getByText('1 picked')).toBeInTheDocument();
    fireEvent.click(within(line).getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
    fireEvent.click(within(line).getByRole('button', { name: 'Remove Prompt library' }));
    expect(state.removeLibrary).toHaveBeenCalledWith('a');
  });

  it('names the check an untouched library has no column for, but not once prompts are picked', () => {
    const { unmount } = show(selection(), [chosen('a', 'Farming')], NEEDS);
    expect(screen.getByText(/has no expected answers, which Misinformation needs/)).toBeVisible();
    unmount();
    show(selection({ picks: [pick(1)] }), [chosen('a', 'Farming')], NEEDS);
    expect(screen.queryByText(/has no expected answers/)).toBeNull();
    expect(screen.getByText('Needs an expected answer')).toBeInTheDocument();
  });

  it('does not offer to choose from a library without prompt columns', () => {
    show(selection(), [chosen('a', 'Notes', ['notes'])]);
    expect(screen.queryByRole('button', { name: /Choose prompts/ })).toBeNull();
    expect(screen.getByText(/has no prompts that can run/)).toBeInTheDocument();
  });

  it('says when it is not known whether prompts can be listed', () => {
    show(selection(), [chosen('a', 'Unread file', [])]);
    expect(screen.queryByRole('button', { name: /Choose prompts/ })).toBeNull();
    expect(screen.getByText(/can't be listed one by one/)).toBeInTheDocument();
  });

  it('edits a picked prompt in the sheet', async () => {
    const state = selection({ picks: [pick(1)] });
    show(state, [chosen('a', 'Farming')]);
    fireEvent.click(screen.getByRole('button', { name: 'Edit prompt: Prompt 1' }));
    fireEvent.change(await screen.findByRole('textbox', { name: /^Input/ }), {
      target: { value: 'New words' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(state.edit).toHaveBeenCalledWith('a', 'key-1', {
      testInput: 'New words',
      expectedOutput: '',
    });
  });

  it('shows a failed save with its reason and tries again', () => {
    const state = selection({ saveState: 'failed', saveError: 'Too long.' });
    show(state, [chosen('a', 'Farming')]);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Too long.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(state.flush).toHaveBeenCalled();
  });

  it('shows a failed save even when the last library was removed', () => {
    show(selection({ saveState: 'failed', saveError: 'Too long.', libraryIds: [] }), []);
    expect(screen.getByRole('alert')).toHaveTextContent('Too long.');
  });

  it('asks before dropping a prompt someone reworded', () => {
    const state = selection({ picks: [pick(1, 'a', { edited: true }), pick(2)] });
    vi.mocked(window.confirm).mockReturnValue(false);
    show(state, [chosen('a', 'Farming')]);

    fireEvent.click(screen.getByRole('button', { name: 'Unpick prompt: Prompt 1' }));
    expect(state.untick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Unpick prompt: Prompt 2' }));
    expect(state.untick).toHaveBeenCalledWith('a', ['key-2']);
    expect(window.confirm).toHaveBeenCalledTimes(1);
  });

  it('keeps the keyboard in the picked list when a save changes the page', () => {
    const libraries = [chosen('a', 'Farming')];
    const props = { orgId: 'org-1', libraries, limit: 100, checkOptions: [], problem: null };
    const state = selection({ picks: [pick(1)] });
    const { rerender } = render(<ChosenLibraries {...props} selection={state} needs={{}} />);
    const edit = screen.getByRole('button', { name: 'Edit prompt: Prompt 1' });
    edit.focus();
    rerender(
      <ChosenLibraries {...props} libraries={[...libraries]} selection={{ ...state }} needs={{}} />
    );
    expect(screen.getByRole('button', { name: 'Edit prompt: Prompt 1' })).toHaveFocus();
  });

  it('says what blocks the run', () => {
    show(selection(), [chosen('a', 'Farming')], {}, 'Unpick 7.');
    expect(screen.getByRole('alert')).toHaveTextContent('Unpick 7.');
  });

  it('shows a failed load instead of an empty choice', () => {
    const state = selection({ loadState: 'failed', libraryIds: [] });
    show(state, []);
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Try again' }));
    expect(state.retryLoad).toHaveBeenCalled();
  });
});
