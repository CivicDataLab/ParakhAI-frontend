import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveOneAtATime } from '@/features/prompt-selection/utils/one-save-at-a-time';

const WAIT = 3000;

/** A save whose answers the test gives by hand. */
function fakeServer() {
  const answers: Array<(ok: boolean) => void> = [];
  const save = vi.fn<(state: string) => Promise<boolean>>(
    () => new Promise((resolve) => answers.push(resolve))
  );
  return { save, answer: (ok: boolean) => answers.shift()!(ok) };
}
const settle = () => vi.advanceTimersByTimeAsync(0);

describe('saveOneAtATime', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('makes one save of ten quick changes, with the newest state', async () => {
    const { save } = fakeServer();
    const saver = saveOneAtATime(save, WAIT, vi.fn());
    for (let n = 1; n <= 10; n += 1) saver.schedule(`state ${n}`);
    await vi.advanceTimersByTimeAsync(WAIT - 1);
    expect(save).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(save.mock.calls).toEqual([['state 10']]);
  });

  it('never has two saves on their way: a change during one is sent after it, newest first', async () => {
    const { save, answer } = fakeServer();
    const saver = saveOneAtATime(save, WAIT, vi.fn());
    saver.schedule('one');
    await vi.advanceTimersByTimeAsync(WAIT);
    saver.schedule('two');
    saver.schedule('three');
    await vi.advanceTimersByTimeAsync(WAIT);
    expect(save.mock.calls).toEqual([['one']]);

    answer(true);
    await settle();
    expect(save.mock.calls).toEqual([['one'], ['three']]);
  });

  it('flush sends what is waiting now and answers once everything is saved', async () => {
    const { save, answer } = fakeServer();
    const saver = saveOneAtATime(save, WAIT, vi.fn());
    saver.schedule('one');
    const first = saver.flush();
    saver.schedule('two');
    const done = vi.fn();
    void saver.flush().then(done);

    answer(true);
    await settle();
    expect(done).not.toHaveBeenCalled();
    answer(true);
    await settle();
    expect(done).toHaveBeenCalledWith(true);
    expect(await first).toBe(true);
  });

  it('flush with nothing waiting is a success and sends nothing', async () => {
    const { save } = fakeServer();
    expect(await saveOneAtATime(save, WAIT, vi.fn()).flush()).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });

  it('keeps a state that could not be saved, so trying again sends it', async () => {
    const { save, answer } = fakeServer();
    const saver = saveOneAtATime(save, WAIT, vi.fn());
    saver.schedule('one');
    const first = saver.flush();
    answer(false);
    expect(await first).toBe(false);
    expect(saver.hasUnsaved()).toBe(true);

    const second = saver.flush();
    answer(true);
    expect(await second).toBe(true);
    expect(save.mock.calls).toEqual([['one'], ['one']]);
    expect(saver.hasUnsaved()).toBe(false);
  });

  it('still sends a newer state after an older one failed', async () => {
    const { save, answer } = fakeServer();
    const saver = saveOneAtATime(save, WAIT, vi.fn());
    saver.schedule('one');
    const done = saver.flush();
    saver.schedule('two');
    answer(false);
    await settle();
    answer(true);
    expect(await done).toBe(true);
    expect(save.mock.calls).toEqual([['one'], ['two']]);
  });

  it('counts a save that throws as a failed one', async () => {
    const saver = saveOneAtATime(vi.fn().mockRejectedValue(new Error('down')), WAIT, vi.fn());
    saver.schedule('one');
    expect(await saver.flush()).toBe(false);
  });

  it('says where it stands', async () => {
    const { save, answer } = fakeServer();
    const say = vi.fn();
    const saver = saveOneAtATime(save, WAIT, say);
    saver.schedule('one');
    void saver.flush();
    answer(false);
    await settle();
    void saver.flush();
    answer(true);
    await settle();
    expect(say.mock.calls.flat()).toEqual(['unsaved', 'saving', 'failed', 'saving', 'saved']);
  });
});
