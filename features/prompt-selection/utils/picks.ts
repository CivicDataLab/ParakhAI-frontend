/**
 * The rules for picking prompts one by one: ticking and unticking, editing a picked copy, what the
 * chosen checks need, what would stop a run, and what each library will run.
 *
 * Every function returns new values and changes nothing it was given. `selectionProblem` follows the
 * same rules, in the same words, as the backend's `picked_prompts_problem`, which has the last say
 * when Run is pressed.
 */
import type { LibraryRow, NeededColumns, PickedPrompt } from '../types/prompt-selection';
import { shareOut } from './share-out';

type CheckOption = { label: string; mandatoryInputs?: string[] };
type Library = { id: string; promptCount?: number };

/** What a column is called on the page. */
export const columnLabel = (column: string) =>
  column === 'expected_output' ? 'expected answer' : column.replace(/_/g, ' ');

// Characters that show nothing and that trim() leaves in place
const INVISIBLE = /[\u200b\u200c\u200d\u2060\ufeff]/g;

/** True when the text would show as nothing. */
export const isBlank = (text?: string | null) => !text?.replace(INVISIBLE, '').trim();

const sameWords = (one: string | null, other: string | null) =>
  (one ?? '').trim() === (other ?? '').trim();

const isPick = (pick: PickedPrompt, datasetId: string, rowKey: string) =>
  pick.datasetId === datasetId && pick.rowKey === rowKey;

/** The picks with these rows added, up to the limit; rows already picked, repeated or empty are skipped. */
export function tickPrompts(
  picks: PickedPrompt[],
  datasetId: string,
  rows: LibraryRow[],
  limit: number
): PickedPrompt[] {
  const next = [...picks];
  for (const { rowKey, testInput, expectedOutput } of rows) {
    if (next.length >= limit) break;
    if (isBlank(testInput) || next.some((pick) => isPick(pick, datasetId, rowKey))) continue;
    next.push({ datasetId, rowKey, testInput, expectedOutput, edited: false });
  }
  return next;
}

export const untickPrompts = (picks: PickedPrompt[], datasetId: string, rowKeys: string[]) =>
  picks.filter((pick) => !rowKeys.some((rowKey) => isPick(pick, datasetId, rowKey)));

export const dropLibraryPicks = (picks: PickedPrompt[], datasetId: string) =>
  picks.filter((pick) => pick.datasetId !== datasetId);

/** The picks whose library is still chosen: the only ones that run. */
export const picksInUse = (picks: PickedPrompt[], libraryIds: string[]) =>
  picks.filter((pick) => libraryIds.includes(pick.datasetId));

/** The picks with one of them reworded; it is marked as edited only if its words changed. */
export function editPick(
  picks: PickedPrompt[],
  datasetId: string,
  rowKey: string,
  words: { testInput: string; expectedOutput: string | null }
): PickedPrompt[] {
  const { testInput } = words;
  const expectedOutput = isBlank(words.expectedOutput) ? null : words.expectedOutput;
  return picks.map((pick) => {
    if (!isPick(pick, datasetId, rowKey)) return pick;
    if (sameWords(pick.testInput, testInput) && sameWords(pick.expectedOutput, expectedOutput)) {
      return pick;
    }
    return { ...pick, testInput, expectedOutput, edited: true };
  });
}

/** What the checks chosen in the chosen modules can't do without, besides the prompt. */
export function columnsChecksNeed(
  selectedModules: Record<string, boolean>,
  selectedMetrics: Record<string, CheckOption[]>
): NeededColumns {
  const needs: NeededColumns = {};
  for (const [module, checks] of Object.entries(selectedMetrics)) {
    if (!selectedModules[module]) continue;
    for (const { label, mandatoryInputs = [] } of checks) {
      for (const column of mandatoryInputs) {
        if (column === 'test_input') continue;
        needs[column] = [...(needs[column] ?? []).filter((name) => name !== label), label];
      }
    }
  }
  return needs;
}

/** A pick has a prompt and an expected answer, so any other column a check needs is always missing. */
const lacks = (pick: PickedPrompt, column: string) =>
  column !== 'expected_output' || isBlank(pick.expectedOutput);

export const hasMissingValue = (pick: PickedPrompt, needs: NeededColumns) =>
  Object.keys(needs).some((column) => lacks(pick, column));

const tooManyPicks = (picked: number, limit: number) =>
  picked > limit
    ? `You've picked ${picked} prompts, but at most ${limit} can run with the checks you've chosen. ` +
      `Unpick ${picked - limit} or remove a check.`
    : null;

/** Why the prompts a person typed can't all run, in the backend's words; null when they can. */
export const tooManyTyped = (typed: number, limit: number) =>
  typed > limit
    ? `You've added ${typed} prompts, but at most ${limit} can run with the checks you've chosen. ` +
      `Remove ${typed - limit} or remove a check.`
    : null;

function missingValues(picks: PickedPrompt[], needs: NeededColumns): string | null {
  for (const [column, checks] of Object.entries(needs)) {
    const missing = picks.filter((pick) => lacks(pick, column)).length;
    if (missing > 0) {
      const [have, them] = missing === 1 ? ['has', 'it'] : ['have', 'them'];
      const need = checks.length === 1 ? 'needs' : 'need';
      return (
        `${missing} of your picked prompts ${have} no ${columnLabel(column)}, which ${checks.join(' and ')} ${need}. ` +
        `Add one or unpick ${them}.`
      );
    }
  }
  return null;
}

function librariesLeftWithNothing(room: number, waiting: number): string | null {
  if (waiting <= room) return null;
  if (room === 0) {
    return (
      "Your picked prompts leave no room for the libraries you haven't picked from. " +
      'Unpick some prompts, or remove those libraries.'
    );
  }
  return (
    `There is room for only ${room} more, and you haven't picked from ${waiting} of your libraries. ` +
    'Remove some of those libraries, or unpick some prompts.'
  );
}

/** Why the evaluation can't run exactly what was chosen, in words for the person; null when it can. */
export function selectionProblem(choice: {
  picks: PickedPrompt[];
  libraryIds: string[];
  limit: number;
  needs: NeededColumns;
}): string | null {
  const { libraryIds, limit, needs } = choice;
  const picks = picksInUse(choice.picks, libraryIds);
  const untouched = libraryIds.filter((id) => !picks.some((pick) => pick.datasetId === id));
  return (
    tooManyPicks(picks.length, limit) ??
    missingValues(picks, needs) ??
    librariesLeftWithNothing(limit - picks.length, untouched.length)
  );
}

function describePicked(picks: PickedPrompt[]): string {
  const edited = picks.filter((pick) => pick.edited).length;
  return `${picks.length} picked${edited > 0 ? `, ${edited} edited` : ''}`;
}

function describeShare(share: number, size: number): string {
  if (share === 0) return 'No room left';
  const prompts = `${share} ${share === 1 ? 'prompt' : 'prompts'}`;
  if (size === Infinity) return `Up to ${prompts}`;
  return share === size ? `All ${prompts}` : `First ${prompts}`;
}

/** What the evaluation will run from its chosen libraries, in one sentence. */
export function describeRun(libraries: Library[], allPicks: PickedPrompt[], limit: number): string {
  const ids = libraries.map((library) => library.id);
  const picks = picksInUse(allPicks, ids);
  const untouched = libraries.filter(({ id }) => !picks.some((pick) => pick.datasetId === id));
  if (untouched.length === 0)
    return `ParakhAI will run the prompts you've picked: ${picks.length}.`;
  if (picks.length > 0) {
    return (
      "ParakhAI will run the prompts you've picked, and share the rest of the limit between the " +
      "libraries you haven't picked from."
    );
  }
  if (untouched.length > 1) return 'ParakhAI will share the limit equally between your libraries.';
  const size = untouched[0].promptCount || Infinity;
  return size <= limit
    ? 'ParakhAI will run all input prompts from the selected library.'
    : `ParakhAI will run the first ${limit} input prompts from the selected library.`;
}

/**
 * What will run from each chosen library, by library id. Libraries with nothing picked share what the
 * picks leave. DataSpace reports 0 prompts for a file it hasn't counted, so 0 means "unknown".
 */
export function describeLibraryRun(
  libraries: Library[],
  allPicks: PickedPrompt[],
  limit: number
): Record<string, string> {
  const ids = libraries.map((library) => library.id);
  const picks = picksInUse(allPicks, ids);
  const picksOf = (id: string) => picks.filter((pick) => pick.datasetId === id);

  const untouched = libraries.filter((library) => picksOf(library.id).length === 0);
  const sizes = untouched.map((library) => library.promptCount || Infinity);
  const shares = shareOut(limit - picks.length, sizes);

  const lines: Record<string, string> = {};
  for (const id of ids) lines[id] = describePicked(picksOf(id));
  untouched.forEach((library, place) => {
    lines[library.id] = describeShare(shares[place], sizes[place]);
  });
  return lines;
}
