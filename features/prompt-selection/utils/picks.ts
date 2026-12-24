/**
 * The rules for selecting prompts: ticking and unticking a library's, taking so many, a person's own, rewording one,
 * what the page says was picked, and what would stop a run.
 *
 * Every function returns new values and changes nothing it was given; ticking or unticking nothing
 * gives back the same list. `selectionProblem` follows the same rules, in the same words, as the
 * backend's `picked_prompts_problem`, which has the last say when Run is pressed.
 */
import type {
  Check,
  LibraryRow,
  PickedPrompt,
  PickMethod,
  PromptWords,
} from '../types/prompt-selection';
import { isBlank } from './blank';
import { checksWithoutPrompts } from './check-needs';

const METHOD_WORDS: Record<PickMethod, string> = { FIRST: 'First', LAST: 'Last', RANDOM: 'Random' };

const sameWords = (one: string | null, other: string | null) =>
  (one ?? '').trim() === (other ?? '').trim();

const isPick = (pick: PickedPrompt, datasetId: string | null, rowKey: string) =>
  pick.datasetId === datasetId && pick.rowKey === rowKey;

/** Once a library's picks are changed by hand, they are no longer its first, last or random ones. */
const forgetMethod = (picks: PickedPrompt[], datasetId: string | null) =>
  picks.map((pick) =>
    pick.datasetId === datasetId && pick.method ? { ...pick, method: null } : pick
  );

/** The picks with these rows added, up to the limit; rows already picked are skipped. */
export function tickPrompts(
  picks: PickedPrompt[],
  datasetId: string,
  rows: LibraryRow[],
  limit: number,
  method: PickMethod | null = null
): PickedPrompt[] {
  const picked = new Set(picks.filter((p) => p.datasetId === datasetId).map((p) => p.rowKey));
  const added = rows
    .filter((row) => !picked.has(row.rowKey))
    .slice(0, Math.max(limit - picks.length, 0))
    .map(({ rowKey, testInput, expectedOutput }) => ({
      datasetId,
      rowKey,
      testInput,
      expectedOutput,
      edited: false,
      method,
    }));
  if (added.length === 0) return picks;
  return [...(method ? picks : forgetMethod(picks, datasetId)), ...added];
}

/**
 * The picks with exactly the `taken` ones among the prompts `shown`: those already picked stay as they
 * are, the others shown go. What was picked of the library and isn't shown stays too.
 */
export function takePrompts(
  picks: PickedPrompt[],
  datasetId: string,
  shown: LibraryRow[],
  taken: LibraryRow[],
  limit: number,
  method: PickMethod | null
): PickedPrompt[] {
  const going = picksLost(picks, datasetId, shown, taken).map((pick) => pick.rowKey);
  const next = tickPrompts(untickPrompts(picks, datasetId, going), datasetId, taken, limit, method);
  const isMarked = next.every((pick) => pick.datasetId !== datasetId || pick.method === method);
  return isMarked
    ? next
    : next.map((pick) => (pick.datasetId === datasetId ? { ...pick, method } : pick));
}

/** The library's picks that go when only `taken` stay picked among the prompts `shown`. */
export function picksLost(
  picks: PickedPrompt[],
  datasetId: string,
  shown: LibraryRow[],
  taken: LibraryRow[]
): PickedPrompt[] {
  const going = new Set(shown.map((row) => row.rowKey));
  taken.forEach((row) => going.delete(row.rowKey));
  return picks.filter((pick) => pick.datasetId === datasetId && going.has(pick.rowKey));
}

export function untickPrompts(
  picks: PickedPrompt[],
  datasetId: string | null,
  rowKeys: string[]
): PickedPrompt[] {
  const left = picks.filter((pick) => !rowKeys.some((rowKey) => isPick(pick, datasetId, rowKey)));
  return left.length === picks.length ? picks : forgetMethod(left, datasetId);
}

/** The picks that run: a person's own, and those whose library is still chosen. */
export const picksInUse = (picks: PickedPrompt[], libraryIds: string[]) =>
  picks.filter(({ datasetId }) => datasetId === null || libraryIds.includes(datasetId));

const answerOrNull = (text: string | null) => (isBlank(text) ? null : text);

/** A prompt of a person's own, with a key made up for it: two may have the same words. */
export function makeOwnPrompt({ testInput, expectedOutput }: PromptWords): PickedPrompt {
  const bytes = Array.from(crypto.getRandomValues(new Uint8Array(8)));
  return {
    datasetId: null,
    rowKey: bytes.map((byte) => byte.toString(16).padStart(2, '0')).join(''),
    testInput,
    expectedOutput: answerOrNull(expectedOutput),
    edited: false,
    method: null,
  };
}

/** The picks with one reworded; a library's prompt is marked as edited only if its words changed. */
export function editPick(
  picks: PickedPrompt[],
  datasetId: string | null,
  rowKey: string,
  words: PromptWords
): PickedPrompt[] {
  const { testInput } = words;
  const expectedOutput = answerOrNull(words.expectedOutput);
  return picks.map((pick) => {
    if (!isPick(pick, datasetId, rowKey)) return pick;
    if (sameWords(pick.testInput, testInput) && sameWords(pick.expectedOutput, expectedOutput)) {
      return pick;
    }
    return { ...pick, testInput, expectedOutput, edited: datasetId !== null };
  });
}

/** What was picked from one library, given its picks: "First 20 prompts", or "7 picked, 1 edited". */
export function describePicks(picks: PickedPrompt[]): string {
  const { length } = picks;
  const method = picks[0]?.method;
  const how =
    method && picks.every((pick) => pick.method === method)
      ? `${METHOD_WORDS[method]} ${length} ${length === 1 ? 'prompt' : 'prompts'}`
      : `${length} picked`;
  const edited = picks.filter((pick) => pick.edited).length;
  return edited > 0 ? `${how}, ${edited} edited` : how;
}

const tooMany = (selected: number, limit: number) =>
  selected > limit
    ? `You've selected ${selected} prompts, but at most ${limit} can run with the checks you've chosen. ` +
      `Remove ${selected - limit} or remove a check.`
    : null;

/** The chosen libraries nothing is picked from yet: their first prompts are still to be read. */
export const librariesWithoutPicks = (picks: PickedPrompt[], libraryIds: string[]) =>
  libraryIds.filter((id) => !picks.some((pick) => pick.datasetId === id));

/** Why the selected prompts can't run, in words for the person; null when nothing is wrong with them. */
export function selectionProblem(choice: {
  picks: PickedPrompt[];
  libraryIds: string[];
  limit: number;
  checks: Check[];
}): string | null {
  const { picks, libraryIds, limit, checks } = choice;
  const isWaiting = librariesWithoutPicks(picks, libraryIds).length > 0;
  return tooMany(picks.length, limit) ?? (isWaiting ? null : checksWithoutPrompts(picks, checks));
}
