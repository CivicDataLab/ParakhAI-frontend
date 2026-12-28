'use client';

import { useEffect, useRef, useState } from 'react';
import { saveOneAtATime } from '@/lib/one-save-at-a-time';

const SAVE_PAUSE_MS = 700;

type SaveChanges = {
  /** Where to save to; null while nothing may be saved: it is still opening, or doesn't exist yet */
  id: string | null;
  /** Everything the form saves, as text, to tell whether it changed */
  page: string;
  /** Save what the form shows now; answers whether it worked, and tells the person when it didn't */
  save: (id: string) => Promise<boolean>;
};

/**
 * Saves a form by itself, a moment after each change, one save at a time.
 *
 * What the form shows when `id` first arrives is taken as what is stored, so opening saves nothing; what
 * has just been created is stored with `saveNow`.
 * What couldn't be saved is kept and goes with the next change. Leaving the page sends what is waiting.
 * `saveNow` saves at once, changed or not, after any save on its way, and answers whether it worked.
 */
export function useSaveChanges({ id, page, save }: SaveChanges) {
  const stored = useRef<string | null>(null);
  const latest = useRef({ page, save });
  latest.current = { page, save };

  const [saver] = useState(() =>
    saveOneAtATime<string>(
      async (to) => {
        const sent = latest.current;
        const isSaved = await sent.save(to);
        if (isSaved) stored.current = sent.page;
        return isSaved;
      },
      SAVE_PAUSE_MS,
      () => {}
    )
  );

  useEffect(() => {
    if (!id) return;
    stored.current ??= page;
    // While a save is on its way, a change back to what was stored is a change too
    if (page !== stored.current || saver.hasUnsaved()) saver.schedule(id);
  }, [id, page, saver]);

  useEffect(() => () => void saver.flush(), [saver]);

  const [actions] = useState(() => ({
    hasUnsaved: saver.hasUnsaved,
    saveNow: (to: string) => {
      saver.schedule(to);
      return saver.flush();
    },
  }));
  return actions;
}
