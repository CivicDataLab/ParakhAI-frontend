import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFirstPrompts } from '@/features/prompt-selection/hooks/use-first-prompts';
import type { PromptSelection } from '@/features/prompt-selection/hooks/use-prompt-selection';
import type { PromptChoice } from '@/features/prompt-selection/types/prompt-selection';
import { addPicks } from '@/features/prompt-selection/utils/choice';
import { pick, picks } from '../samples';

const request = vi.fn();
vi.mock('@/lib/graphql-client', () => ({
  useGraphQL: () => ({ request, isAuthenticated: true }),
}));

const table = (count: number, status = 'OK') => ({
  status,
  columns: ['test_input'],
  promptColumn: 'test_input',
  expectedOutputColumn: null,
  hasMore: false,
  items: Array.from({ length: count }, (_, n) => ({
    rowKey: `key-${n + 1}`,
    values: [`Prompt ${n + 1}`],
  })),
});
let libraries: Record<string, ReturnType<typeof table> | Error>;

function open(start: PromptChoice, limit = 100, loadState = 'ready') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <React.StrictMode>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </React.StrictMode>
  );
  return renderHook(
    () => {
      const [choice, setChoice] = React.useState(start);
      const tick = (...args: Parameters<PromptSelection['tick']>) =>
        setChoice((now) => addPicks(now, ...args));
      const selection = { ...choice, loadState, tick } as PromptSelection;
      return { ...choice, first: useFirstPrompts('org-1', selection, limit) };
    },
    { wrapper }
  );
}
const picked = (result: { current: PromptChoice }, id: string) =>
  result.current.picks.filter((one) => one.datasetId === id);

describe('a library that was ticked and not opened', () => {
  beforeEach(() => {
    libraries = { a: table(50), b: table(5) };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    request.mockReset();
    request.mockImplementation(async (_query, { datasetId }) => {
      const answer = libraries[datasetId];
      if (answer instanceof Error) throw answer;
      return { promptDatasetRows: answer };
    });
  });

  it('starts with its first 20 prompts, or all of a smaller one', async () => {
    const { result } = open({ libraryIds: ['a', 'b'], picks: [] });
    expect(result.current.first).toMatchObject({ a: { problem: null }, b: { problem: null } });
    await waitFor(() => expect(result.current.first).toEqual({}));
    expect(picked(result, 'a')).toEqual(picks(20, 'a', { method: 'FIRST' }));
    expect(picked(result, 'b')).toEqual(picks(5, 'b', { method: 'FIRST' }));
  });

  it('leaves a library alone that has prompts picked, and does not read it', async () => {
    const { result } = open({ libraryIds: ['a', 'b'], picks: [pick(9)] });
    await waitFor(() => expect(picked(result, 'b')).toHaveLength(5));
    expect(picked(result, 'a')).toEqual([pick(9)]);
    expect(request.mock.calls.map(([, variables]) => variables.datasetId)).not.toContain('a');
  });

  it('takes what room is left, and says when there is none', async () => {
    const start = { libraryIds: ['a', 'b'], picks: picks(8, null) };
    const { result } = open(start, 10);
    await waitFor(() => expect(picked(result, 'a')).toHaveLength(2));
    await waitFor(() => expect(result.current.first.b.problem).toMatch(/no room left/));
    expect(picked(result, 'b')).toEqual([]);
  });

  it('says why nothing could be taken, and tries again', async () => {
    libraries = { a: new Error('down'), b: table(0), c: table(0, 'NOT_AVAILABLE') };
    const { result } = open({ libraryIds: ['a', 'b', 'c'], picks: [] });
    await waitFor(() => expect(result.current.first.a.problem).toMatch(/couldn't be loaded/));
    expect(result.current.first.b.problem).toMatch(/has no prompts/);
    expect(result.current.first.b.retry).toBeUndefined();
    expect(result.current.first.c.problem).toMatch(/isn't available on CivicDataSpace/);

    libraries.a = table(3);
    act(() => result.current.first.a.retry?.());
    await waitFor(() => expect(picked(result, 'a')).toHaveLength(3));
  });

  it('waits until what was saved has loaded', async () => {
    const { result } = open({ libraryIds: ['a'], picks: [] }, 100, 'loading');
    await act(async () => {});
    expect(result.current.first).toEqual({});
    expect(request).not.toHaveBeenCalled();
  });
});
