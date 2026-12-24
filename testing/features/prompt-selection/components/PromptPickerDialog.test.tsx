import React from 'react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PromptPickerDialog } from '@/features/prompt-selection/components/PromptPickerDialog';
import type { PickedPrompt } from '@/features/prompt-selection/types/prompt-selection';
import {
  describePicks,
  takePrompts,
  tickPrompts,
  untickPrompts,
} from '@/features/prompt-selection/utils/picks';
import { act, fireEvent, render, screen, waitFor, within } from '../../../utils';
import { BIAS, MISINFORMATION, pick, picks as somePicks } from '../samples';

const request = vi.fn();
vi.mock('@/lib/graphql-client', () => ({
  useGraphQL: () => ({ request, isAuthenticated: true }),
}));

const TOPICS = ['Rice, paddy', 'Wheat'];
/** 60 prompts: "Prompt 1" is about rice, "Prompt 2" about wheat, and so on; every third has an answer. */
const ITEMS = Array.from({ length: 60 }, (_, n) => ({
  rowKey: `key-${n + 1}`,
  values: [`${n + 1}`, `Prompt ${n + 1}`, TOPICS[n % 2], n % 3 === 0 ? `Answer ${n + 1}` : null],
}));
const answer = (changes: object = {}) =>
  request.mockResolvedValue({
    promptDatasetRows: {
      status: 'OK',
      columns: ['S.No.', 'test_input', 'Topic', 'expected_output'],
      promptColumn: 'test_input',
      expectedOutputColumn: 'expected_output',
      hasMore: false,
      items: ITEMS,
      ...changes,
    },
  });

let picked: PickedPrompt[] = [];
const onClose = vi.fn();
function Picker({ limit = 83, start = [] }: { limit?: number; start?: PickedPrompt[] }) {
  const [picks, setPicks] = React.useState(start);
  picked = picks;
  return (
    <PromptPickerDialog
      orgId="org-1"
      library={{ id: 'a', title: 'Farming' }}
      picks={picks}
      limit={limit}
      checks={[BIAS, MISINFORMATION]}
      onTick={(rows) => setPicks((now) => tickPrompts(now, 'a', rows, limit))}
      onTake={(shown, taken, method) =>
        setPicks((now) => takePrompts(now, 'a', shown, taken, limit, method))
      }
      onUntick={(rowKeys) => setPicks((now) => untickPrompts(now, 'a', rowKeys))}
      onClose={onClose}
    />
  );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const box = (n: number) => screen.findByRole('checkbox', { name: `Pick prompt: Prompt ${n}` });
const pageBox = () =>
  screen.findByRole('checkbox', { name: /^(Pick every prompt|Unpick the prompts) on this page$/ });
const nextPage = () => fireEvent.click(button(/next page/i));
const searchFor = (value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: 'Search prompts' }), { target: { value } });
const shown = () =>
  screen
    .getAllByRole('checkbox', { name: /^Pick prompt/ })
    .map((one) => one.closest('tr')?.querySelectorAll('td')[1].textContent);
const howMany = (name: string | RegExp = /^How many/) => screen.getByRole('spinbutton', { name });

/** Fill in how many to take, and how, and press Select. */
function take({ method, count }: { method?: string; count?: string }) {
  if (method) fireEvent.change(screen.getByLabelText('Take'), { target: { value: method } });
  if (count) fireEvent.change(howMany(), { target: { value: count } });
  fireEvent.click(button('Select'));
}
async function filterTopic(value: string) {
  fireEvent.click(button('Filter Topic'));
  fireEvent.click(await screen.findByRole('checkbox', { name: value }));
  fireEvent.click(button('Apply'));
}

describe('the box to choose prompts of a library', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    onClose.mockReset();
    request.mockReset();
    answer();
    // A tooltip measures itself, which the test browser can't do
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows every column, the prompt and its answer first, and reads the library once', async () => {
    render(<Picker />);
    await box(1);
    const headers = screen.getAllByRole('columnheader').map((header) => header.textContent);
    expect(headers.slice(1)).toEqual(['Input', 'Expected Output', 'S.No.', 'Topic']);
    expect(screen.getByText('Answer 1')).toBeInTheDocument();
    nextPage();
    searchFor('Prompt 7');
    await box(7);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('keeps ticks while paging and searching', async () => {
    render(<Picker />);
    fireEvent.click(await box(2));
    nextPage();
    fireEvent.click(await box(30));
    searchFor('prompt 2');
    expect(await box(2)).toBeChecked();
    expect(picked.map((one) => one.rowKey)).toEqual(['key-2', 'key-30']);
    expect(screen.getByText('2 of 83 prompts selected')).toBeInTheDocument();
    expect(screen.getByText('81 left')).toBeInTheDocument();
  });

  it('searches every column, or one', async () => {
    render(<Picker />);
    await box(1);
    searchFor('58');
    await waitFor(() => expect(shown()).toEqual(['Prompt 58']));
    // "Answer 58" and "Prompt 58" are not in the column of topics
    fireEvent.change(screen.getByLabelText('Search in'), { target: { value: '3' } });
    expect(await screen.findByText('No prompts match.')).toBeInTheDocument();
    searchFor('');
    expect(await box(1)).toBeInTheDocument();
  });

  it('filters a column by its values, and back', async () => {
    render(<Picker />);
    await box(1);
    await filterTopic('Rice, paddy');
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: /Prompt 2$/ })).toBeNull());
    expect(await box(1)).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    expect(screen.getByText('Topic: Rice, paddy')).toBeInTheDocument();

    fireEvent.click(button('Clear all'));
    expect(await box(2)).toBeInTheDocument();
  });

  it('lets a filter’s own list be scrolled, though it opens outside the window', async () => {
    render(<Picker />);
    await box(1);
    fireEvent.click(button('Filter Topic'));
    const choice = await screen.findByRole('checkbox', { name: 'Wheat' });
    expect(screen.getByRole('dialog', { name: /Farming/ })).not.toContainElement(choice);
    // False would mean the turn of the wheel was cancelled
    expect(fireEvent.wheel(choice, { deltaY: 40 })).toBe(true);
  });

  it('closes a filter as soon as another one is opened', async () => {
    const user = userEvent.setup();
    render(<Picker />);
    await box(1);
    await user.click(button('Filter Topic'));
    await screen.findByRole('checkbox', { name: 'Wheat' });
    await user.click(button('Filter S.No.'));
    expect(await screen.findByPlaceholderText('Contains…')).toBeVisible();
    expect(screen.queryByRole('checkbox', { name: 'Wheat' })).toBeNull();

    // Its own button still closes it
    await user.click(button('Filter S.No.'));
    await waitFor(() => expect(screen.queryByPlaceholderText('Contains…')).toBeNull());
  });

  it('says beside the columns that are used that only those are', async () => {
    render(<Picker />);
    await box(1);
    const text = 'Only the Input and Expected Output columns are used for the evaluation.';
    expect(screen.getAllByRole('button', { name: /^About/ })).toHaveLength(2);

    act(() => button('About the Input column').focus());
    expect(await screen.findByRole('tooltip')).toHaveTextContent(text);
    act(() => button('Done').focus());
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());

    // A press opens it too, for a screen without a pointer to hold over it
    await userEvent.click(button('About the Expected Output column'));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(text);
  });

  it('names one column when the library has no expected answers', async () => {
    answer({ expectedOutputColumn: null });
    render(<Picker />);
    await box(1);
    act(() => button('About the Input column').focus());
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Only the Input column is used for the evaluation.'
    );
  });

  it('keeps the name of a used column on its filter, without the icon', async () => {
    render(<Picker />);
    await box(1);
    await userEvent.click(button('Filter Input'));
    const value = await screen.findByRole('textbox', { name: /value/i });
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(screen.getAllByRole('button', { name: /^About/, hidden: true })).toHaveLength(2);
    fireEvent.change(value, { target: { value: 'Prompt 7' } });
    fireEvent.click(button('Apply'));
    await waitFor(() => expect(shown()).toEqual(['Prompt 7']));
    expect(screen.queryByText(/\bc0\b/)).toBeNull();
    expect(button('Filter Expected Output')).toBeInTheDocument();
  });

  it('selects the first 20, or the last or random ones instead', async () => {
    render(<Picker />);
    await box(1);
    take({});
    expect(picked.map((one) => one.rowKey)).toEqual(ITEMS.slice(0, 20).map((one) => one.rowKey));
    expect(describePicks(picked)).toBe('First 20 prompts');

    take({ method: 'LAST', count: '2' });
    expect(picked.map((one) => one.rowKey)).toEqual(['key-59', 'key-60']);
    take({ method: 'RANDOM', count: '9' });
    expect(new Set(picked.map((one) => one.rowKey)).size).toBe(9);
    expect(describePicks(picked)).toBe('Random 9 prompts');
  });

  it('selects with Enter, and not with the arrows that change how many', async () => {
    render(<Picker />);
    await box(1);
    const arrows = howMany().parentElement?.querySelectorAll('button') ?? [];
    expect(arrows.length).toBeGreaterThan(0);
    arrows.forEach((arrow) => fireEvent.click(arrow));
    expect(picked).toEqual([]);

    fireEvent.change(howMany(), { target: { value: '3' } });
    fireEvent.keyPress(howMany(), { key: 'Enter', code: 'Enter', charCode: 13 });
    expect(picked).toHaveLength(3);
  });

  it('counts what is already picked here, so the whole library can be taken when it fits', async () => {
    render(<Picker limit={125} start={[...somePicks(20), ...somePicks(63, 'b')]} />);
    await box(1);
    // 42 are left, and 20 of these are already picked: all 60 fit
    expect(screen.getByText('42 left')).toBeInTheDocument();
    expect(howMany('How many (up to 60)')).toBeInTheDocument();
    take({ count: '22' });
    expect(picked).toHaveLength(85);
    expect(describePicks(picked.filter((one) => one.datasetId === 'a'))).toBe('First 22 prompts');
  });

  it('goes no further than the room other prompts leave', async () => {
    render(<Picker limit={30} start={[pick(1), ...somePicks(4, null)]} />);
    await box(1);
    expect(howMany('How many (up to 26)')).toHaveValue(20);
    fireEvent.change(howMany(), { target: { value: '27' } });
    expect(button('Select')).toHaveAttribute('aria-disabled', 'true');
    take({ count: '26' });
    expect(picked).toHaveLength(30);
    expect(screen.getByText(/most that can run/)).toBeInTheDocument();
  });

  it('takes among the prompts that match, and keeps those picked under another filter', async () => {
    render(<Picker />);
    await box(1);
    await filterTopic('Wheat');
    await waitFor(() => expect(howMany('How many (up to 30)')).toBeInTheDocument());
    take({ count: '3' });
    expect(picked.map((one) => one.rowKey)).toEqual(['key-2', 'key-4', 'key-6']);
    expect(describePicks(picked)).toBe('3 picked');

    fireEvent.click(button('Clear all'));
    await filterTopic('Rice, paddy');
    take({ count: '2' });
    expect(picked.map((one) => one.rowKey)).toEqual(['key-2', 'key-4', 'key-6', 'key-1', 'key-3']);
  });

  it('can still take fewer when too many are selected', async () => {
    render(<Picker limit={10} start={somePicks(25)} />);
    await box(1);
    expect(screen.getByText('25 of 10 prompts selected')).toBeInTheDocument();
    expect(screen.getByText('15 extra')).toBeInTheDocument();
    expect(screen.queryByText(/most that can run/)).toBeNull();
    expect(howMany('How many (up to 10)')).toHaveValue(10);
    take({});
    expect(picked).toHaveLength(10);
  });

  it('stops at the limit, and unticking frees a place', async () => {
    render(<Picker limit={2} />);
    fireEvent.click(await box(1));
    fireEvent.click(await box(2));
    expect(await box(3)).toBeDisabled();
    fireEvent.click(await box(1));
    expect(await box(3)).toBeEnabled();
  });

  it('ticks a whole page up to the limit, then unticks it', async () => {
    render(<Picker limit={30} />);
    fireEvent.click(await pageBox());
    expect(picked).toHaveLength(25);
    nextPage();
    await box(26);
    fireEvent.click(await pageBox());
    expect(picked).toHaveLength(30);
    fireEvent.click(await pageBox());
    expect(picked).toHaveLength(25);
  });

  it('counts how many prompts each check gets', async () => {
    render(<Picker />);
    await box(1);
    take({ count: '6' });
    const counts = screen.getByRole('list', { name: 'Prompts for each check' });
    expect(within(counts).getByText('Gender Bias: 6')).toBeInTheDocument();
    expect(within(counts).getByText('Misinformation: 2')).toBeInTheDocument();
  });

  it('keeps the keyboard on the prompt just ticked', async () => {
    render(<Picker />);
    (await box(2)).focus();
    fireEvent.click(await box(2));
    expect(await box(2)).toHaveFocus();
  });

  it('closes with Done, however far the prompts are scrolled', async () => {
    render(<Picker />);
    fireEvent.click(button('Done'));
    expect(onClose).toHaveBeenCalled();
  });

  it('says when a library is longer than can be listed', async () => {
    answer({ hasMore: true });
    render(<Picker />);
    expect(await screen.findByText(/first 60 prompts are listed/)).toBeInTheDocument();
  });

  it.each([
    [{ status: 'NOT_AVAILABLE', items: [] }, /isn't available on CivicDataSpace/],
    [{ status: 'CANNOT_BE_LISTED', items: [] }, /can't be listed/],
    [{ items: [] }, /has no prompts/],
  ])('says why there is nothing to pick from', async (changes, words) => {
    answer(changes);
    render(<Picker />);
    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Select' })).toBeNull();
  });

  it('offers to try again when the prompts did not load', async () => {
    answer({ status: 'FAILED', items: [] });
    render(<Picker />);
    expect(await screen.findByText(/couldn't be loaded/)).toBeInTheDocument();
    answer();
    fireEvent.click(button('Try again'));
    expect(await box(1)).toBeInTheDocument();
  });
});
