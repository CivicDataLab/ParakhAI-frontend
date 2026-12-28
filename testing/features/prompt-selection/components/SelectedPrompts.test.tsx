import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SelectedPrompts } from '@/features/prompt-selection/components/SelectedPrompts';
import type { PromptSelection } from '@/features/prompt-selection/hooks/use-prompt-selection';
import type { Check } from '@/features/prompt-selection/types/prompt-selection';
import { fireEvent, render, screen, waitFor, within } from '../../../utils';
import { BIAS, MISINFORMATION, pick, picks, selection } from '../samples';

const show = (
  state: PromptSelection,
  { checks = [BIAS], limit = 125, problem = null as string | null } = {}
) => (
  <SelectedPrompts {...{ selection: state, titles: { a: 'Farming' }, checks, limit, problem }} />
);
const rowOf = (text: string) => screen.getByText(text).closest('tr') as HTMLElement;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const type = (name: RegExp, value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });

describe('the selected prompts', () => {
  beforeEach(() => void vi.spyOn(window, 'confirm').mockReset().mockReturnValue(true));
  afterEach(() => vi.unstubAllGlobals());

  it('lists prompts of libraries and a person’s own together, with where each came from', () => {
    render(show(selection({ picks: [pick(1), pick(2, null)] })));
    expect(within(rowOf('Prompt 1')).getByText('Farming')).toBeInTheDocument();
    expect(within(rowOf('Prompt 2')).getByText('Your own prompt')).toBeInTheDocument();
  });

  it('counts what is selected, what is left, and what each check gets', () => {
    const checks = [BIAS, MISINFORMATION];
    render(
      show(selection({ picks: [pick(1, 'a', { expectedOutput: 'Yes' }), pick(2)] }), { checks })
    );
    expect(screen.getByText('2 of 125 prompts selected')).toBeInTheDocument();
    expect(screen.getByText('123 left')).toBeInTheDocument();
    expect(screen.getByText('Gender Bias: 2')).toBeInTheDocument();
    expect(screen.getByText('Misinformation: 1')).toBeInTheDocument();
    expect(within(rowOf('Prompt 2')).getByText('Not used for Misinformation')).toBeInTheDocument();
    expect(within(rowOf('Prompt 1')).queryByText(/Not used/)).toBeNull();
    expect(screen.queryByText(/won't run/)).toBeNull();
  });

  it('says which prompts none of the checks can use', () => {
    const state = selection({ picks: [pick(1, 'a', { expectedOutput: 'Yes' }), pick(2)] });
    render(show(state, { checks: [MISINFORMATION] }));
    expect(screen.getByText(/^1 won't run/)).toBeInTheDocument();
    expect(within(rowOf('Prompt 2')).getByText(/Won't run without/)).toBeInTheDocument();
  });

  it('says how many too many are selected', () => {
    render(show(selection({ picks: picks(3) }), { limit: 2, problem: 'Remove 1.' }));
    expect(screen.getByText('3 of 2 prompts selected')).toBeInTheDocument();
    expect(screen.getByText('1 extra').className).toMatch(/critical/);
    expect(screen.getByRole('alert')).toHaveTextContent('Remove 1.');
  });

  it('adds a person’s own prompt, whose expected answer is optional', async () => {
    const state = selection();
    render(show(state, { checks: [MISINFORMATION] }));
    fireEvent.click(button('Add your own prompt'));
    type(/^Prompt/, ' Is it safe? ');
    fireEvent.click(button('Add prompt'));
    await waitFor(() =>
      expect(state.addOwn).toHaveBeenCalledWith({ testInput: 'Is it safe?', expectedOutput: '' })
    );
  });

  it('does not add an empty prompt', async () => {
    const state = selection();
    render(show(state));
    fireEvent.click(button('Add your own prompt'));
    type(/^Expected answer/, 'Yes');
    fireEvent.click(button('Add prompt'));
    expect(await screen.findByText('Write a prompt')).toBeInTheDocument();
    expect(state.addOwn).not.toHaveBeenCalled();
  });

  it('adds none when no more can run', () => {
    render(show(selection({ picks: picks(2) }), { limit: 2 }));
    expect(button('Add your own prompt')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('0 left')).toBeInTheDocument();
  });

  it.each([
    ['a', 'Prompt 1'],
    [null, 'Prompt 1'],
  ])('rewords a prompt of %s', async (from, words) => {
    const state = selection({ picks: [pick(1, from)] });
    render(show(state));
    fireEvent.click(button(`Edit prompt: ${words}`));
    await screen.findByRole('textbox', { name: /^Prompt/ });
    type(/^Prompt/, 'New words');
    fireEvent.click(button('Save'));
    expect(state.edit).toHaveBeenCalledWith(from, 'key-1', {
      testInput: 'New words',
      expectedOutput: '',
    });
  });

  it('asks before removing a prompt someone reworded, and only then', () => {
    const state = selection({ picks: [pick(1, 'a', { edited: true }), pick(2)] });
    vi.mocked(window.confirm).mockReturnValue(false);
    render(show(state));
    fireEvent.click(button('Remove prompt: Prompt 1'));
    expect(state.untick).not.toHaveBeenCalled();
    fireEvent.click(button('Remove prompt: Prompt 2'));
    expect(state.untick).toHaveBeenCalledWith('a', ['key-2']);
    expect(window.confirm).toHaveBeenCalledTimes(1);
  });

  it('downloads every selected prompt, not only the page shown', async () => {
    const files: Blob[] = [];
    vi.stubGlobal('URL', {
      createObjectURL: (file: Blob) => `blob:${files.push(file)}`,
      revokeObjectURL: vi.fn(),
    });
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click(
      this: HTMLAnchorElement
    ) {
      names.push(this.download);
    });
    render(show(selection({ picks: picks(15) })));
    const download = button('Download CSV');
    expect(download.querySelector('svg')).not.toBeNull();
    expect(download.className).toMatch(/kindSecondary/);
    // Just above the table, below the buttons beside the heading
    const { DOCUMENT_POSITION_FOLLOWING: AFTER } = Node;
    expect(button('Add your own prompt').compareDocumentPosition(download)).toBe(AFTER);
    expect(download.compareDocumentPosition(screen.getByRole('table'))).toBe(AFTER);
    fireEvent.click(download);
    expect(names).toEqual(['selected-prompts.csv']);
    expect((await files[0].text()).trim().split('\r\n')).toHaveLength(16);
  });

  it('has nothing to download, and no table, before anything is selected', () => {
    render(show(selection()));
    expect(screen.queryByRole('button', { name: 'Download CSV' })).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText('0 of 125 prompts selected')).toBeInTheDocument();
  });

  it('shows a failed save with its reason and tries again', () => {
    const state = selection({ saveState: 'failed', saveError: 'Too long.' });
    render(show(state));
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Too long.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(state.flush).toHaveBeenCalled();
  });

  it('keeps the keyboard in the list when a save changes the page', () => {
    const state = selection({ picks: [pick(1)] });
    const checks: Check[] = [BIAS];
    const { rerender } = render(show(state, { checks }));
    button('Edit prompt: Prompt 1').focus();
    rerender(show({ ...state, saveState: 'saving' }, { checks: [...checks] }));
    expect(button('Edit prompt: Prompt 1')).toHaveFocus();
  });
});
