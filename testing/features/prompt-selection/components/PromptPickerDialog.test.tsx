import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PromptPickerDialog } from '@/features/prompt-selection/components/PromptPickerDialog';
import type { LibraryRow, PickedPrompt } from '@/features/prompt-selection/types/prompt-selection';
import { toLibrary } from '@/features/prompt-selection/utils/library-files';
import { tickPrompts, untickPrompts } from '@/features/prompt-selection/utils/picks';
import { fireEvent, render, screen, waitFor, within } from '../../../utils';

const request = vi.fn();
vi.mock('@/lib/graphql-client', () => ({
  useGraphQL: () => ({ request, isAuthenticated: true }),
}));

const LIBRARY = toLibrary({
  id: 'a',
  title: 'Farming',
  resources: [
    {
      id: 'f',
      name: 'file',
      noOfEntries: 25,
      schema: ['test_input', 'expected_output', 'Topic'].map((fieldName) => ({
        fieldName,
        format: 'STRING',
      })),
    },
  ],
});
const row = (n: number, changes: Partial<LibraryRow> = {}): LibraryRow => ({
  rowKey: `key-${n}`,
  testInput: `Prompt ${n}`,
  expectedOutput: `Answer ${n}`,
  searchedValue: null,
  ...changes,
});
const ALL = Array.from({ length: 25 }, (_, n) => row(n + 1));

/** Answers like the backend: a page of the rows holding the searched text. */
const serve = (rows: LibraryRow[]) =>
  request.mockImplementation(async (_query, { search, limit, offset }) => {
    const found = rows.filter((r) => !search || r.testInput.includes(search));
    const items = found.slice(offset, offset + limit);
    return { promptDatasetRows: { status: 'OK', totalCount: found.length, items } };
  });
const answer = (status: string) =>
  request.mockResolvedValue({ promptDatasetRows: { status, totalCount: 0, items: [] } });

let picked: PickedPrompt[] = [];
function Picker({ limit = 83, start = [] }: { limit?: number; start?: PickedPrompt[] }) {
  const [picks, setPicks] = React.useState(start);
  picked = picks;
  return (
    <PromptPickerDialog
      orgId="org-1"
      library={LIBRARY}
      picks={picks}
      limit={limit}
      onTick={(rows) => setPicks((now) => tickPrompts(now, 'a', rows, limit))}
      onUntick={(rowKeys) => setPicks((now) => untickPrompts(now, 'a', rowKeys))}
      onClose={() => {}}
    />
  );
}

const box = (n: number) => screen.findByRole('checkbox', { name: `Pick prompt: Prompt ${n}` });
const pageBox = () =>
  screen.findByRole('checkbox', { name: /^(Pick every prompt|Unpick the prompts) on this page$/ });
const nextPage = () => fireEvent.click(screen.getByRole('button', { name: /next page/i }));

describe('PromptPickerDialog', () => {
  beforeEach(() => {
    request.mockReset();
    serve(ALL);
  });

  it('keeps ticks while paging and searching', async () => {
    render(<Picker />);
    fireEvent.click(await box(2));
    nextPage();
    fireEvent.click(await box(12));
    fireEvent.change(screen.getByRole('textbox', { name: 'Search prompts' }), {
      target: { value: 'Prompt 2' },
    });
    await waitFor(() => expect(request.mock.calls.at(-1)?.[1]).toMatchObject({ offset: 0 }));

    expect(await box(2)).toBeChecked();
    expect(picked.map((pick) => pick.rowKey)).toEqual(['key-2', 'key-12']);
    expect(screen.getByText('2 of 83 picked')).toBeInTheDocument();
  });

  it('stops at the limit, and unticking frees a place', async () => {
    render(<Picker limit={2} />);
    fireEvent.click(await box(1));
    fireEvent.click(await box(2));
    expect(await box(3)).toBeDisabled();
    expect(screen.getByText(/most that can run/)).toBeInTheDocument();

    fireEvent.click(await box(1));
    expect(await box(3)).toBeEnabled();
  });

  it('ticks a whole page up to the limit, then unticks it', async () => {
    render(<Picker limit={12} />);
    fireEvent.click(await pageBox());
    expect(picked).toHaveLength(10);
    nextPage();
    await box(11);
    fireEvent.click(await pageBox());
    expect(picked).toHaveLength(12);
    fireEvent.click(await pageBox());
    expect(picked).toHaveLength(10);
  });

  it('names the page box by what it will do', async () => {
    render(<Picker limit={10} />);
    expect(await pageBox()).toHaveAccessibleName('Pick every prompt on this page');
    fireEvent.click(await pageBox());
    expect(await pageBox()).toHaveAccessibleName('Unpick the prompts on this page');
  });

  it('keeps the keyboard on the box just ticked', async () => {
    render(<Picker />);
    for (const find of [() => box(3), pageBox]) {
      const target = await find();
      target.focus();
      fireEvent.click(target);
      expect(await find()).toHaveFocus();
    }
  });

  it('counts prompts picked from other libraries towards the limit', async () => {
    render(
      <Picker limit={2} start={[1, 2].map((n) => ({ ...row(n), datasetId: 'b', edited: false }))} />
    );
    expect(screen.getByText('2 of 2 picked')).toBeInTheDocument();
    expect(await box(1)).toBeDisabled();
  });

  it('says so when the library is empty', async () => {
    serve([]);
    render(<Picker />);
    expect(await screen.findByText('This library has no prompts.')).toBeInTheDocument();
  });

  it('describes the prompts on screen, not the ones still loading', async () => {
    render(<Picker />);
    await box(1);
    const search = screen.getByRole('textbox', { name: 'Search prompts' });
    fireEvent.change(search, { target: { value: 'zzz' } });
    await screen.findByText('No prompts match "zzz".');

    request.mockReturnValue(new Promise(() => {}));
    fireEvent.change(search, { target: { value: 'zz' } });
    await waitFor(() => expect(request.mock.calls.at(-1)?.[1]).toMatchObject({ search: 'zz' }));
    expect(screen.getByText('No prompts match "zzz".')).toBeInTheDocument();
  });

  it('keeps an edited prompt ticked', async () => {
    const edited = { ...row(1), datasetId: 'a', testInput: 'My own words', edited: true };
    render(<Picker start={[edited]} />);
    expect(await box(1)).toBeChecked();
  });

  it('shows a prompt as text, never as HTML', async () => {
    serve([row(1, { testInput: '<img src=x onerror="alert(1)">' })]);
    render(<Picker />);
    expect(await screen.findByText('<img src=x onerror="alert(1)">')).toBeInTheDocument();
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });

  it('does not offer a prompt without text', async () => {
    serve([row(1, { testInput: '' })]);
    render(<Picker />);
    expect(await screen.findByRole('checkbox', { name: 'Empty prompt' })).toBeDisabled();
  });

  it('searches in another column and shows it', async () => {
    request.mockImplementation(async (_query, { search, searchIn }) => {
      const items = [row(1, { searchedValue: search && searchIn ? 'Paddy' : null })];
      return { promptDatasetRows: { status: 'OK', totalCount: 1, items } };
    });
    render(<Picker />);
    await box(1);
    fireEvent.change(screen.getByRole('combobox', { name: 'Search in' }), {
      target: { value: 'Topic' },
    });
    expect(request).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByRole('textbox', { name: 'Search prompts' }), {
      target: { value: 'Prompt' },
    });
    expect(await screen.findByText('Paddy')).toBeInTheDocument();
    expect(request.mock.calls.at(-1)?.[1]).toMatchObject({ searchIn: 'Topic', search: 'Prompt' });
  });

  it('says when nothing matches', async () => {
    render(<Picker />);
    await box(1);
    fireEvent.change(screen.getByRole('textbox', { name: 'Search prompts' }), {
      target: { value: 'zzz' },
    });
    expect(await screen.findByText('No prompts match "zzz".')).toBeInTheDocument();
  });

  it('offers to try again after a failure', async () => {
    answer('FAILED');
    render(<Picker />);
    const alert = await screen.findByRole('alert');
    serve(ALL);
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await box(1)).toBeInTheDocument();
  });

  it.each([
    ['CANNOT_BE_LISTED', /can't be listed/],
    ['NOT_AVAILABLE', /isn't available/],
  ])('says why there is nothing to pick: %s', async (status, text) => {
    answer(status);
    render(<Picker />);
    expect(await screen.findByText(text)).toBeInTheDocument();
  });
});
