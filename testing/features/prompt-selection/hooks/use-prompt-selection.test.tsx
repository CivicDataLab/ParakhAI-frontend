import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePromptSelection } from '@/features/prompt-selection/hooks/use-prompt-selection';
import type { PickedPrompt } from '@/features/prompt-selection/types/prompt-selection';
import { pick, row } from '../samples';

const request = vi.fn();
vi.mock('@/lib/graphql-client', () => ({
  useGraphQL: () => ({ request, isAuthenticated: true }),
}));

const PAUSE = 3000;
type Saved = {
  testDatasetIds: string[];
  pickedPrompts: PickedPrompt[];
  configuration?: { pastedTestCases?: string } | null;
} | null;
let saved: Saved | Error;
let saveAnswer: () => Promise<unknown>;
const accepted = async () => ({ updateAudit: { success: true, message: 'ok' } });

const saves = () =>
  request.mock.calls.filter(([query]) => query.includes('mutation')).map(([, v]) => v.input);

function open(auditId: string | null = '7') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(({ id }) => usePromptSelection({ auditId: id, orgId: 'org-1' }), {
    wrapper,
    initialProps: { id: auditId },
  });
}

async function openReady(auditId: string | null = '7') {
  const page = open(auditId);
  await waitFor(() => expect(page.result.current.loadState).toBe('ready'));
  return page;
}

describe('usePromptSelection', () => {
  beforeEach(() => {
    saved = { testDatasetIds: ['a', 'b'], pickedPrompts: [pick(1)] };
    saveAnswer = accepted;
    request.mockReset();
    request.mockImplementation(async (query: string) => {
      if (query.includes('mutation')) return saveAnswer();
      if (saved instanceof Error) throw saved;
      return { audit: saved };
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows what was saved, and loading alone saves nothing', async () => {
    const { result, unmount } = await openReady();
    expect(result.current.libraryIds).toEqual(['a', 'b']);
    expect(result.current.picks).toEqual([pick(1)]);

    await act(() => vi.advanceTimersByTimeAsync(PAUSE * 2));
    unmount();
    expect(saves()).toEqual([]);
  });

  it('asks again when the page is rebuilt on the spot, and never brings an older choice back', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    let page: ReturnType<typeof usePromptSelection> | undefined;
    function Page() {
      page = usePromptSelection({ auditId: '7', orgId: 'org-1' });
      return null;
    }
    const build = (n: number) => (
      <QueryClientProvider client={client}>
        <Page key={n} />
      </QueryClientProvider>
    );
    const { rerender } = render(build(1));
    await waitFor(() => expect(page?.loadState).toBe('ready'));
    act(() => page?.tick('b', [row(5)], 100));
    await act(() => vi.advanceTimersByTimeAsync(PAUSE));
    saved = { testDatasetIds: ['a', 'b'], pickedPrompts: [pick(1), pick(5, 'b')] };

    rerender(build(2));
    await waitFor(() => expect(page?.loadState).toBe('ready'));
    expect(page?.picks).toEqual([pick(1), pick(5, 'b')]);
  });

  it('saves libraries and picks together, once, after a pause', async () => {
    const { result } = await openReady();
    act(() => result.current.tick('b', [row(5)], 100));
    act(() => result.current.untick('a', ['key-1']));
    expect(result.current.saveState).toBe('unsaved');
    await act(() => vi.advanceTimersByTimeAsync(PAUSE));

    // Nothing is left of the first library, so it isn't used any more
    expect(saves()).toEqual([
      { auditId: '7', testDatasetIds: ['b'], pickedPrompts: [pick(5, 'b')] },
    ]);
    expect(result.current.saveState).toBe('saved');
  });

  it('drops the picks of a library that is removed', async () => {
    const { result } = await openReady();
    act(() => result.current.removeLibrary('a'));
    expect(result.current.libraryIds).toEqual(['b']);
    expect(result.current.picks).toEqual([]);
  });

  it('chooses a library as soon as a prompt of it is picked', async () => {
    const { result } = await openReady();
    act(() => result.current.tick('c', [row(1), row(2)], 100, 'FIRST'));
    expect(result.current.libraryIds).toEqual(['a', 'b', 'c']);
    expect(result.current.picks.slice(1)).toEqual([
      pick(1, 'c', { method: 'FIRST' }),
      pick(2, 'c', { method: 'FIRST' }),
    ]);
  });

  it('does not choose a library, or save, when there is no room for its prompts', async () => {
    const { result } = await openReady();
    act(() => result.current.tick('c', [row(1)], 1));
    act(() => result.current.untick('a', ['key-9']));
    act(() => result.current.addLibrary('a'));
    expect(result.current.libraryIds).toEqual(['a', 'b']);
    expect(result.current.saveState).toBe('saved');
  });

  it('keeps a person’s own prompts beside the libraries', async () => {
    const { result } = await openReady();
    act(() => result.current.addOwn({ testInput: 'Mine', expectedOutput: 'Yes' }));
    act(() => result.current.removeLibrary('a'));
    const [own] = result.current.picks;
    expect(result.current.picks).toHaveLength(1);
    expect(own).toMatchObject({ datasetId: null, testInput: 'Mine', expectedOutput: 'Yes' });

    act(() => result.current.edit(null, own.rowKey, { testInput: 'New', expectedOutput: null }));
    expect(result.current.picks).toEqual([{ ...own, testInput: 'New', expectedOutput: null }]);
    act(() => result.current.untick(null, [own.rowKey]));
    expect(result.current.picks).toEqual([]);
    expect(result.current.libraryIds).toEqual(['b']);
  });

  it('turns prompts typed on an older page into selected ones, once', async () => {
    const configuration = { pastedTestCases: 'Typed one, Yes\nTyped two' };
    saved = { testDatasetIds: ['a'], pickedPrompts: [pick(1)], configuration };
    const { result, unmount } = await openReady();
    expect(result.current.picks.map((one) => one.testInput)).toEqual([
      'Typed one',
      'Typed two',
      'Prompt 1',
    ]);
    expect(result.current.picks[0]).toMatchObject({ datasetId: null, expectedOutput: 'Yes' });

    // The old text goes with the first save, so it can't come back beside them
    saveAnswer = async () => ({ updateAudit: { success: false, message: 'Not now.' } });
    await act(() => result.current.saveNow('7'));
    saveAnswer = accepted;
    await act(() => result.current.saveNow('7'));
    await act(() => result.current.saveNow('7'));
    expect(saves().map((save) => save.configuration)).toEqual([
      { pastedTestCases: '' },
      { pastedTestCases: '' },
      undefined,
    ]);
    const { picks } = result.current;
    unmount();

    // Even if the text is still there, they don't come twice
    saved = { testDatasetIds: ['a'], pickedPrompts: picks, configuration };
    const again = await openReady();
    expect(again.result.current.picks).toEqual(picks);
  });

  it('counts only picks of chosen libraries, so old ones never take a place', async () => {
    saved = { testDatasetIds: ['a'], pickedPrompts: [pick(1), pick(2, 'gone')] };
    const { result } = await openReady();
    expect(result.current.picks).toEqual([pick(1)]);
  });

  it.each([
    ['the request fails', new Error('down')],
    ['the evaluation comes back empty', null],
  ])('never saves when %s, and can try again', async (_name, answer) => {
    saved = answer;
    const { result, unmount } = open();
    await waitFor(() => expect(result.current.loadState).toBe('failed'));

    act(() => result.current.addLibrary('c'));
    act(() => result.current.tick('c', [row(1)], 100));
    expect(await act(() => result.current.saveNow('7'))).toMatch(/loaded/);
    expect(result.current.libraryIds).toEqual([]);
    expect(saves()).toEqual([]);

    saved = { testDatasetIds: ['a'], pickedPrompts: [] };
    act(() => result.current.retryLoad());
    await waitFor(() => expect(result.current.loadState).toBe('ready'));
    expect(result.current.libraryIds).toEqual(['a']);
    unmount();
    expect(saves()).toEqual([]);
  });

  it('keeps what could not be saved, says why, and saves it on trying again', async () => {
    const { result } = await openReady();
    saveAnswer = async () => ({ updateAudit: { success: false, message: 'Too long.' } });
    act(() => result.current.tick('a', [row(2)], 100));
    expect(await act(() => result.current.flush())).toBe(false);
    expect(result.current.saveState).toBe('failed');
    expect(result.current.saveError).toBe('Too long.');
    expect(await act(() => result.current.saveNow('7'))).toBe('Too long.');
    expect(result.current.picks).toEqual([pick(1), pick(2)]);

    saveAnswer = accepted;
    expect(await act(() => result.current.flush())).toBe(true);
    expect(result.current.saveError).toBeNull();
    expect(saves().at(-1).pickedPrompts).toEqual([pick(1), pick(2)]);
  });

  it('does not ask for a sign-in that would not help when CivicDataSpace is down', async () => {
    const { result } = await openReady();
    const message = 'Authentication required';
    saveAnswer = async () => ({ updateAudit: { success: false, message } });
    act(() => result.current.addLibrary('c'));
    await act(() => result.current.flush());
    expect(result.current.saveError).toMatch(/couldn't be saved. Please try again/);
  });

  it('writes what the page shows before a run, even when nothing changed', async () => {
    const { result } = await openReady();
    expect(await act(() => result.current.saveNow('7'))).toBeNull();
    expect(saves()).toEqual([
      { auditId: '7', testDatasetIds: ['a', 'b'], pickedPrompts: [pick(1)] },
    ]);
  });

  it('sends a waiting save when the page is left', async () => {
    const { result, unmount } = await openReady();
    act(() => result.current.addLibrary('c'));
    unmount();
    await vi.advanceTimersByTimeAsync(0);
    expect(saves()).toHaveLength(1);
    expect(saves()[0].testDatasetIds).toEqual(['a', 'b', 'c']);
  });

  it('warns before the tab is closed only while something is unsaved', async () => {
    const { result } = await openReady();
    const close = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(close()).toBe(false);
    act(() => result.current.addLibrary('c'));
    expect(close()).toBe(true);
    await act(async () => void (await result.current.flush()));
    expect(close()).toBe(false);
  });

  it('starts empty on a new evaluation and saves once it exists', async () => {
    const { result, rerender } = await openReady(null);
    act(() => result.current.addLibrary('a'));
    await act(() => vi.advanceTimersByTimeAsync(PAUSE));
    expect(request).not.toHaveBeenCalled();

    rerender({ id: '9' });
    await act(() => vi.advanceTimersByTimeAsync(PAUSE));
    expect(result.current.libraryIds).toEqual(['a']);
    expect(saves()).toEqual([{ auditId: '9', testDatasetIds: ['a'], pickedPrompts: [] }]);
  });

  it('saves an earlier choice at once, and once, when the page has just created the evaluation', async () => {
    const { result, rerender } = await openReady(null);
    act(() => result.current.addLibrary('a'));
    expect(await act(() => result.current.flush('9'))).toBe(true);
    rerender({ id: '9' });
    await act(() => vi.advanceTimersByTimeAsync(PAUSE));
    expect(saves()).toEqual([{ auditId: '9', testDatasetIds: ['a'], pickedPrompts: [] }]);
  });
});
