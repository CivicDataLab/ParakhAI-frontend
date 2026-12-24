import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePromptSelection } from '@/features/prompt-selection/hooks/use-prompt-selection';
import type { LibraryRow, PickedPrompt } from '@/features/prompt-selection/types/prompt-selection';

const request = vi.fn();
vi.mock('@/lib/graphql-client', () => ({
  useGraphQL: () => ({ request, isAuthenticated: true }),
}));

const PAUSE = 3000;
const row = (n: number): LibraryRow => ({
  rowKey: `key-${n}`,
  testInput: `Prompt ${n}`,
  expectedOutput: null,
  searchedValue: null,
});
const pick = (n: number, datasetId = 'a'): PickedPrompt => ({
  datasetId,
  rowKey: `key-${n}`,
  testInput: `Prompt ${n}`,
  expectedOutput: null,
  edited: false,
});

type Saved = { testDatasetIds: string[]; pickedPrompts: PickedPrompt[] } | null;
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

  it('saves libraries and picks together, once, after a pause', async () => {
    const { result } = await openReady();
    act(() => result.current.tick('b', [row(5)], 100));
    act(() => result.current.untick('a', ['key-1']));
    expect(result.current.saveState).toBe('unsaved');
    await act(() => vi.advanceTimersByTimeAsync(PAUSE));

    expect(saves()).toEqual([
      { auditId: '7', testDatasetIds: ['a', 'b'], pickedPrompts: [pick(5, 'b')] },
    ]);
    expect(result.current.saveState).toBe('saved');
  });

  it('drops the picks of a library that is removed', async () => {
    const { result } = await openReady();
    act(() => result.current.removeLibrary('a'));
    expect(result.current.libraryIds).toEqual(['b']);
    expect(result.current.picks).toEqual([]);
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
