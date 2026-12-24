import React from 'react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PromptPickerDialog } from '@/features/prompt-selection/components/PromptPickerDialog';
import type { PickedPrompt } from '@/features/prompt-selection/types/prompt-selection';
import { describePicks, tickPrompts, untickPrompts } from '@/features/prompt-selection/utils/picks';
import { fireEvent, render, screen, waitFor, within } from '../../../utils';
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
      onTick={(rows, method) => setPicks((now) => tickPrompts(now, 'a', rows, limit, method))}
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
  });

  it('shows every column, the prompt and its answer first, and reads the library once', async () => {
    render(<Picker />);
    await box(1);
    const headers = screen.getAllByRole('columnheader').map((header) => header.textContent);
    expect(headers.slice(1)).toEqual(['Prompt', 'Expected answer', 'S.No.', 'Topic']);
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

  it('selects the first 20, or the last or random ones', async () => {
    render(<Picker />);
    await box(1);
    take({});
    expect(picked.map((one) => one.rowKey)).toEqual(ITEMS.slice(0, 20).map((one) => one.rowKey));
    expect(describePicks(picked)).toBe('First 20 prompts');

    fireEvent.click(button("Clear this library's 20"));
    expect(picked).toEqual([]);
    take({ method: 'LAST', count: '2' });
    expect(picked.map((one) => one.rowKey)).toEqual(['key-59', 'key-60']);

    fireEvent.click(button("Clear this library's 2"));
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

  it('adds to what is picked, and goes no further than the limit allows', async () => {
    render(<Picker limit={30} start={[pick(1), ...somePicks(4, null)]} />);
    await box(1);
    expect(howMany('How many (up to 25)')).toHaveValue(20);
    fireEvent.change(howMany(), { target: { value: '26' } });
    expect(button('Select')).toHaveAttribute('aria-disabled', 'true');
    take({ count: '25' });
    expect(picked).toHaveLength(30);
    expect(picked[5].rowKey).toBe('key-2');
    expect(button('Select')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText(/most that can run/)).toBeInTheDocument();
  });

  it('takes only from the prompts that match, and says so as picked by hand', async () => {
    render(<Picker />);
    await box(1);
    await filterTopic('Wheat');
    await waitFor(() => expect(howMany('How many (up to 30)')).toBeInTheDocument());
    take({ count: '3' });
    expect(picked.map((one) => one.rowKey)).toEqual(['key-2', 'key-4', 'key-6']);
    expect(describePicks(picked)).toBe('3 picked');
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
