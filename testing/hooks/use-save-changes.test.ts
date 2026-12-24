import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSaveChanges } from '@/hooks/use-save-changes';
import { act, renderHook } from '@/testing/utils';

type Props = { id: string | null; page: string };

let finish: ((isSaved: boolean) => void)[];
const sent: string[] = [];

/** A form whose every save waits until the test answers it with `answer`. */
function open(props: Props) {
  return renderHook(
    ({ id, page }: Props) =>
      useSaveChanges({
        id,
        page,
        save: (to) => {
          sent.push(`${to}: ${page}`);
          return new Promise<boolean>((resolve) => finish.push(resolve));
        },
      }),
    { initialProps: props }
  );
}
const wait = (ms = 1000) => act(() => vi.advanceTimersByTimeAsync(ms));
const answer = (isSaved: boolean) =>
  act(async () => {
    finish.shift()?.(isSaved);
    await vi.advanceTimersByTimeAsync(0);
  });

describe('saving a form by itself', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    finish = [];
    sent.length = 0;
  });
  afterEach(() => void vi.useRealTimers());

  it('saves nothing for what was there when it opened', async () => {
    const { rerender } = open({ id: null, page: 'loading' });
    rerender({ id: null, page: 'half loaded' });
    rerender({ id: '7', page: 'as stored' });
    await wait();
    expect(sent).toEqual([]);
  });

  it('saves the newest change once, after a pause', async () => {
    const { rerender, result } = open({ id: '7', page: 'A' });
    rerender({ id: '7', page: 'B' });
    await wait(300);
    rerender({ id: '7', page: 'C' });
    expect(result.current.hasUnsaved()).toBe(true);
    await wait();
    expect(sent).toEqual(['7: C']);
    await answer(true);
    expect(result.current.hasUnsaved()).toBe(false);
  });

  it('sends a change made during a save after it, also when it goes back to what was stored', async () => {
    const { rerender } = open({ id: '7', page: 'A' });
    rerender({ id: '7', page: 'B' });
    await wait();
    rerender({ id: '7', page: 'A' });
    await wait();
    expect(sent).toEqual(['7: B']);
    await answer(true);
    expect(sent).toEqual(['7: B', '7: A']);
  });

  it('keeps what could not be saved, and tries again with the next change', async () => {
    const { rerender, result } = open({ id: '7', page: 'A' });
    rerender({ id: '7', page: 'B' });
    await wait();
    await answer(false);
    await wait(10_000);
    expect(sent).toHaveLength(1);
    expect(result.current.hasUnsaved()).toBe(true);
    rerender({ id: '7', page: 'C' });
    await wait();
    expect(sent).toEqual(['7: B', '7: C']);
  });

  it('saves at once when asked, changed or not, and says whether it worked', async () => {
    const { result } = open({ id: '7', page: 'A' });
    const isSaved = result.current.saveNow('7');
    await answer(false);
    expect(await isSaved).toBe(false);
    expect(sent).toEqual(['7: A']);
  });

  it('sends what is waiting when the page goes', async () => {
    const { rerender, unmount } = open({ id: '7', page: 'A' });
    rerender({ id: '7', page: 'B' });
    unmount();
    await wait(0);
    expect(sent).toEqual(['7: B']);
  });
});
