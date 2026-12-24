import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChosenLibrary } from '@/features/prompt-selection/api/use-chosen-libraries';
import { ChosenLibraries } from '@/features/prompt-selection/components/ChosenLibraries';
import type { PromptSelection } from '@/features/prompt-selection/hooks/use-prompt-selection';
import { fireEvent, render, screen, waitFor, within } from '../../../utils';
import { BIAS, pick, picks, selection } from '../samples';

const request = vi.fn();
vi.mock('@/lib/graphql-client', () => ({
  useGraphQL: () => ({ request, isAuthenticated: true }),
}));

const serve = (count: number, status = 'OK') =>
  request.mockResolvedValue({
    promptDatasetRows: {
      status,
      columns: ['test_input'],
      promptColumn: 'test_input',
      expectedOutputColumn: null,
      hasMore: false,
      items: Array.from({ length: count }, (_, n) => ({
        rowKey: `key-${n + 1}`,
        values: [`Prompt ${n + 1}`],
      })),
    },
  });
const chosen = (id: string, title: string): ChosenLibrary => ({
  id,
  state: 'ready',
  retry: vi.fn(),
  library: { id, title, testCaseCount: 6000 },
});
const FARMING = chosen('a', 'Farming');
const show = (state: PromptSelection, libraries = [FARMING], limit = 100) =>
  render(
    <ChosenLibraries {...{ orgId: 'org-1', selection: state, libraries, limit }} checks={[BIAS]} />
  );
const item = (name: string) => within(screen.getByRole('listitem', { name }));

describe('the chosen libraries', () => {
  beforeEach(() => {
    vi.spyOn(window, 'confirm').mockReset().mockReturnValue(true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    request.mockReset();
    serve(50);
  });

  it('say what was picked from each', () => {
    const state = selection({
      libraryIds: ['a', 'b'],
      picks: [...picks(20, 'a', { method: 'FIRST' }), pick(1, 'b', { edited: true })],
    });
    show(state, [FARMING, chosen('b', 'Health')]);
    expect(item('Farming').getByText('First 20 prompts')).toBeInTheDocument();
    expect(item('Health').getByText('1 picked, 1 edited')).toBeInTheDocument();
  });

  it('start with their first 20 prompts, and say so while those load', async () => {
    const state = selection({ libraryIds: ['a'] });
    show(state);
    expect(item('Farming').getByText('Loading prompts…')).toBeInTheDocument();
    await waitFor(() => expect(state.tick).toHaveBeenCalled());
    const [id, rows, limit, method] = vi.mocked(state.tick).mock.calls[0];
    expect([id, rows.length, limit, method]).toEqual(['a', 20, 100, 'FIRST']);
  });

  it('say why nothing could be picked, and that the run waits for it', async () => {
    serve(0, 'CANNOT_BE_LISTED');
    show(selection({ libraryIds: ['a'] }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      "This library's prompts can't be listed. Remove it to run the evaluation."
    );
    expect(item('Farming').queryByText('Loading prompts…')).toBeNull();
  });

  it('open to choose prompts, and save when that is done', async () => {
    const state = selection({ libraryIds: ['a'], picks: [pick(1)] });
    show(state);
    fireEvent.click(item('Farming').getByRole('button', { name: 'Choose prompts' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(await within(dialog).findByRole('checkbox', { name: 'Pick prompt: Prompt 2' }));
    expect(state.tick).toHaveBeenCalledWith(
      'a',
      [expect.objectContaining({ rowKey: 'key-2' })],
      100
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
    expect(state.flush).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('ask before taking others drops a prompt someone reworded', async () => {
    const edited = pick(5, 'a', { edited: true });
    const state = selection({ libraryIds: ['a'], picks: [pick(1), edited] });
    show(state);
    fireEvent.click(item('Farming').getByRole('button', { name: 'Choose prompts' }));
    await screen.findByRole('checkbox', { name: 'Pick prompt: Prompt 1' });
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '3' } });

    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/changes to a prompt will be lost/));
    expect(state.take).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    const [id, , taken, limit, method] = vi.mocked(state.take).mock.calls[0];
    expect([id, taken.length, limit, method]).toEqual(['a', 3, 100, 'FIRST']);
  });

  it('stay open to choose from when the last prompt is removed there', async () => {
    const props = { orgId: 'org-1', limit: 100, checks: [BIAS] };
    const { rerender } = render(
      <ChosenLibraries
        {...props}
        libraries={[FARMING]}
        selection={selection({ libraryIds: ['a'], picks: [pick(1)] })}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Choose prompts' }));
    await screen.findByRole('checkbox', { name: 'Pick prompt: Prompt 1' });
    rerender(<ChosenLibraries {...props} libraries={[]} selection={selection()} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Pick prompt: Prompt 1' })).not.toBeChecked();
  });

  it('ask before losing prompts picked by hand or reworded, not ones that are easily picked again', () => {
    const state = selection({
      libraryIds: ['a', 'b', 'c'],
      picks: [
        pick(1),
        pick(1, 'b', { method: 'FIRST' }),
        pick(1, 'c', { method: 'LAST', edited: true }),
      ],
    });
    vi.mocked(window.confirm).mockReturnValue(false);
    show(state, [FARMING, chosen('b', 'Health'), chosen('c', 'Law')]);
    for (const name of ['Farming', 'Health', 'Law']) {
      fireEvent.click(screen.getByRole('button', { name: `Remove ${name}` }));
    }
    expect(vi.mocked(state.removeLibrary).mock.calls).toEqual([['b']]);
    expect(window.confirm).toHaveBeenCalledTimes(2);
  });

  it('keep their picks when their name could not be loaded, and can be tried again', () => {
    const retry = vi.fn();
    const state = selection({ libraryIds: ['a'], picks: [pick(1)] });
    show(state, [{ id: 'a', state: 'failed', retry }]);
    const line = item('Prompt library');
    expect(line.getByText('1 picked')).toBeInTheDocument();
    expect(line.getByText(/name couldn't be loaded/)).toBeInTheDocument();
    fireEvent.click(line.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });
});
