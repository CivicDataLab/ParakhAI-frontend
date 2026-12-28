'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useGraphQL } from '@/lib/graphql-client';
import { saveOneAtATime, type SaveState } from '@/lib/one-save-at-a-time';
import { GET_PROMPT_CHOICE, SAVE_PROMPT_CHOICE } from '../api/prompt-selection-queries';
import type {
  LibraryRow,
  PickedPrompt,
  PickMethod,
  PromptChoice,
  PromptWords,
} from '../types/prompt-selection';
import { addLibrary, addPicks, removeLibrary, removePicks, takePicks } from '../utils/choice';
import { editPick, makeOwnPrompt, picksInUse } from '../utils/picks';
import { readTypedPrompts } from '../utils/typed-prompts';

const SAVE_PAUSE_MS = 3000;
const NOTHING_CHOSEN: PromptChoice = { libraryIds: [], picks: [] };
const LOAD_FAILED = "The libraries and prompts saved for this evaluation couldn't be loaded.";
const SAVE_FAILED = "Your prompts couldn't be saved. Please try again.";

type SavedChoice = {
  testDatasetIds: string[];
  pickedPrompts: PickedPrompt[];
  configuration?: { pastedTestCases?: string } | null;
};
type Unsaved = { auditId: string; choice: PromptChoice };

/**
 * Docs: ../architecture.md
 *
 * The libraries and selected prompts of one evaluation: loaded once, changed on the page, and saved
 * together a moment after the last change. Nothing else in the app writes them.
 *
 * Until the saved choice has loaded, nothing can be changed or saved, so a failed load can never
 * overwrite what is stored. A new evaluation has nothing to load, and is first saved once it exists.
 */
export function usePromptSelection({ auditId, orgId }: { auditId: string | null; orgId: string }) {
  const { request, isAuthenticated } = useGraphQL();
  const [isNew] = useState(auditId === null);
  const [choice, setChoice] = useState(NOTHING_CHOSEN);
  const [isReady, setIsReady] = useState(isNew);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);

  // What the page shows this instant, for changes and saves made between two renders
  const latest = useRef({
    choice,
    isReady,
    auditId,
    request,
    hasNowhereToGo: false,
    // Prompts typed on an older page, saved as text: that text goes once they are saved as picks
    hasOldText: false,
    problem: null as string | null,
  });
  latest.current = { ...latest.current, isReady, auditId, request };

  const [saver] = useState(() =>
    saveOneAtATime<Unsaved>(
      async (unsaved) => {
        const { request: send, hasOldText } = latest.current;
        const problem = await sendChoice(send, orgId, unsaved, hasOldText);
        latest.current.problem = problem;
        latest.current.hasOldText = hasOldText && problem !== null;
        setSaveError(problem);
        return problem === null;
      },
      SAVE_PAUSE_MS,
      setSaveState
    )
  );

  // Load what was saved, once; an empty answer is a failed load, not an empty choice. Each opening of the
  // page asks for itself: an answer kept from an earlier one is older than what was saved since
  const opening = useId();
  const load = useQuery({
    queryKey: ['promptChoice', orgId, auditId, opening],
    queryFn: async () => {
      const answer = await request<{ audit: SavedChoice | null }>(
        GET_PROMPT_CHOICE,
        { auditId },
        { organization: orgId }
      );
      if (!answer.audit) throw new Error('Evaluation did not load');
      return answer.audit;
    },
    enabled: isAuthenticated && !isNew,
    staleTime: Infinity,
    cacheTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  useEffect(() => {
    if (!load.data || latest.current.isReady) return;
    const loaded = toChoice(load.data);
    latest.current.choice = loaded;
    latest.current.hasOldText = Boolean(load.data.configuration?.pastedTestCases);
    setChoice(loaded);
    setIsReady(true);
  }, [load.data]);

  /** Show the changed choice now and save it after the pause. */
  const change = useCallback(
    (next: (now: PromptChoice) => PromptChoice) => {
      const { isReady: canChange, auditId: id, choice: now } = latest.current;
      if (!canChange) return;
      const changed = next(now);
      if (changed === now) return;
      latest.current.choice = changed;
      setChoice(changed);
      if (id) saver.schedule({ auditId: id, choice: changed });
      else {
        latest.current.hasNowhereToGo = true;
        setSaveState('unsaved');
      }
    },
    [saver]
  );

  /** A choice made before the evaluation existed is saved once it does. */
  const sendEarlierChoice = useCallback(
    (createdId: string) => {
      if (!latest.current.hasNowhereToGo) return;
      latest.current.hasNowhereToGo = false;
      saver.schedule({ auditId: createdId, choice: latest.current.choice });
    },
    [saver]
  );
  useEffect(() => {
    if (auditId) sendEarlierChoice(auditId);
  }, [auditId, sendEarlierChoice]);

  // Leaving the page sends what is waiting; closing the tab asks first, since a send may not finish
  useEffect(() => {
    const askBeforeClosing = (event: BeforeUnloadEvent) => {
      if (!saver.hasUnsaved()) return;
      void saver.flush();
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', askBeforeClosing);
    return () => {
      window.removeEventListener('beforeunload', askBeforeClosing);
      void saver.flush();
    };
  }, [saver]);

  const actions = useMemo(
    () => ({
      addLibrary: (id: string) => change((now) => addLibrary(now, id)),
      removeLibrary: (id: string) => change((now) => removeLibrary(now, id)),
      tick: (id: string, rows: LibraryRow[], limit: number, method?: PickMethod | null) =>
        change((now) => addPicks(now, id, rows, limit, method)),
      /** Pick exactly the `taken` ones among the library's prompts `shown`. */
      take: (
        id: string,
        shown: LibraryRow[],
        taken: LibraryRow[],
        limit: number,
        method: PickMethod | null
      ) => change((now) => takePicks(now, id, shown, taken, limit, method)),
      /** Remove selected prompts of one library, or of the person's own when `id` is null. */
      untick: (id: string | null, rowKeys: string[]) =>
        change((now) => removePicks(now, id, rowKeys)),
      edit: (id: string | null, rowKey: string, words: PromptWords) =>
        change((now) => ({ ...now, picks: editPick(now.picks, id, rowKey, words) })),
      addOwn: (words: PromptWords) =>
        change((now) => ({ ...now, picks: [...now.picks, makeOwnPrompt(words)] })),
      /** Save what isn't saved yet, without waiting; answers whether everything is saved. */
      flush: (id: string | null = latest.current.auditId) => {
        if (id) sendEarlierChoice(id);
        return saver.flush();
      },
      /**
       * Save what the page shows, changed or not: a run must use exactly that. Answers what went
       * wrong in words for the person, or null when it is saved.
       */
      saveNow: async (id: string): Promise<string | null> => {
        if (!latest.current.isReady) return LOAD_FAILED;
        latest.current.hasNowhereToGo = false;
        saver.schedule({ auditId: id, choice: latest.current.choice });
        return (await saver.flush()) ? null : (latest.current.problem ?? SAVE_FAILED);
      },
    }),
    [change, saver, sendEarlierChoice]
  );

  const loadState = isReady ? 'ready' : load.isError && !load.isFetching ? 'failed' : 'loading';
  return {
    ...choice,
    ...actions,
    loadState: loadState as 'ready' | 'failed' | 'loading',
    retryLoad: () => void load.refetch(),
    saveState,
    saveError,
  };
}

export type PromptSelection = ReturnType<typeof usePromptSelection>;

/** What was saved, with prompts typed on an older page as prompts of the person's own. */
function toChoice({ testDatasetIds, pickedPrompts, configuration }: SavedChoice): PromptChoice {
  const picks = picksInUse(pickedPrompts, testDatasetIds);
  // The text can outlive the save that turned it into picks, so what is there already isn't added
  const isThere = ({ testInput }: PromptWords) =>
    picks.some((pick) => pick.datasetId === null && pick.testInput === testInput);
  const typed = readTypedPrompts(configuration?.pastedTestCases ?? '').filter(
    (words) => !isThere(words)
  );
  return { libraryIds: testDatasetIds, picks: [...typed.map(makeOwnPrompt), ...picks] };
}

/** Send one save; answers what went wrong in words for the person, or null when it is saved. */
async function sendChoice(
  request: ReturnType<typeof useGraphQL>['request'],
  orgId: string,
  { auditId, choice }: Unsaved,
  clearOldText: boolean
): Promise<string | null> {
  const input = {
    auditId,
    testDatasetIds: choice.libraryIds,
    pickedPrompts: choice.picks,
    ...(clearOldText && { configuration: { pastedTestCases: '' } }),
  };
  try {
    const answer = await request<{ updateAudit: { success: boolean; message: string } }>(
      SAVE_PROMPT_CHOICE,
      { input },
      { organization: orgId }
    );
    const { success, message } = answer.updateAudit;
    if (success) return null;
    // The backend also says this when it can't ask CivicDataSpace who is signed in, and signing in
    // again wouldn't help then
    return !message || message === 'Authentication required' ? SAVE_FAILED : message;
  } catch {
    // The client has already logged it
    return SAVE_FAILED;
  }
}
