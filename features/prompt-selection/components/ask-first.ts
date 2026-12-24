/** Ask before throwing away what a person did to prompts that are about to be removed. */
import type { PickedPrompt } from '../types/prompt-selection';

/** Before prompts are removed: words someone wrote can't be brought back. */
export function mayDropEdits(picks: PickedPrompt[]): boolean {
  const reworded = picks.filter((pick) => pick.edited).length;
  if (reworded === 0) return true;
  const what = reworded === 1 ? 'a prompt' : `${reworded} prompts`;
  return window.confirm(`Your changes to ${what} will be lost. Continue?`);
}

/** Before a whole library is removed: its first, last or random prompts are easily picked again. */
export function mayDropLibrary(picks: PickedPrompt[], name: string): boolean {
  if (picks.every((pick) => pick.method !== null && !pick.edited)) return true;
  const what = picks.length === 1 ? 'The prompt' : `The ${picks.length} prompts`;
  return window.confirm(`${what} you picked from ${name} will be removed. Continue?`);
}
