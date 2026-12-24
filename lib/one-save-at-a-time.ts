/** How what the page shows stands against what is stored. */
export type SaveState = 'saved' | 'unsaved' | 'saving' | 'failed';

/**
 * Saves a state that keeps changing, without ever having two saves on their way.
 *
 * `schedule(state)` waits for a pause in the changes and then saves the newest state. A change made
 * while a save is on its way is sent after it, so an older state can never arrive last. `flush()`
 * saves what is waiting now and answers whether everything is saved. A state that couldn't be saved
 * is kept, and the next `flush()` or change tries again; nothing retries on its own.
 *
 * `save` answers whether it worked (throwing counts as no); `onState` hears each change of standing.
 */
export function saveOneAtATime<State>(
  save: (state: State) => Promise<boolean>,
  pauseMs: number,
  onState: (state: SaveState) => void
) {
  let waiting: { state: State } | null = null;
  let running: Promise<boolean> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** Send the newest state, then any newer one that arrived meanwhile. */
  async function sendAll(): Promise<boolean> {
    let ok = true;
    while (waiting) {
      const sent = waiting;
      waiting = null;
      onState('saving');
      ok = await save(sent.state).catch(() => false);
      if (!ok && !waiting) {
        waiting = sent;
        break;
      }
    }
    onState(ok ? 'saved' : 'failed');
    return ok;
  }

  function flush(): Promise<boolean> {
    clearTimeout(timer);
    if (running) return running;
    if (!waiting) return Promise.resolve(true);
    running = sendAll().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    schedule(state: State) {
      waiting = { state };
      onState('unsaved');
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), pauseMs);
    },
    flush,
    hasUnsaved: () => waiting !== null || running !== null,
  };
}
