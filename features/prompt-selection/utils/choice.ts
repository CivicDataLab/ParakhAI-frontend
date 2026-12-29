/**
 * Keeps an evaluation's libraries and its selected prompts in step: a library is used as soon as a
 * prompt is picked from it, and no longer once the last of its prompts is removed. One that was only
 * ticked has no prompts yet; `use-first-prompts` gives it its first ones. A change that changes
 * nothing gives back the same choice.
 */
import type { LibraryRow, PickMethod, PromptChoice } from '../types/prompt-selection';
import { takePrompts, tickPrompts, untickPrompts } from './picks';

export const addLibrary = (choice: PromptChoice, id: string): PromptChoice =>
  choice.libraryIds.includes(id) ? choice : { ...choice, libraryIds: [...choice.libraryIds, id] };

export const removeLibrary = ({ libraryIds, picks }: PromptChoice, id: string): PromptChoice => ({
  libraryIds: libraryIds.filter((chosen) => chosen !== id),
  picks: picks.filter((pick) => pick.datasetId !== id),
});

/** Pick these prompts of a library, up to the limit all prompts share. */
export function addPicks(
  choice: PromptChoice,
  id: string,
  rows: LibraryRow[],
  limit: number,
  method?: PickMethod | null
): PromptChoice {
  const picks = tickPrompts(choice.picks, id, rows, limit, method);
  return picks === choice.picks ? choice : { ...addLibrary(choice, id), picks };
}

/** Pick exactly the `taken` ones among a library's prompts `shown`, up to the limit all prompts share. */
export function takePicks(
  choice: PromptChoice,
  id: string,
  shown: LibraryRow[],
  taken: LibraryRow[],
  limit: number,
  method: PickMethod | null
): PromptChoice {
  const picks = takePrompts(choice.picks, id, shown, taken, limit, method);
  return picks === choice.picks ? choice : { ...addLibrary(choice, id), picks };
}

/** Remove selected prompts of one library, or of the person's own when `id` is null. */
export function removePicks(
  choice: PromptChoice,
  id: string | null,
  rowKeys: string[]
): PromptChoice {
  const picks = untickPrompts(choice.picks, id, rowKeys);
  if (picks === choice.picks) return choice;
  const isLeft = picks.some((pick) => pick.datasetId === id);
  return id === null || isLeft ? { ...choice, picks } : removeLibrary(choice, id);
}
