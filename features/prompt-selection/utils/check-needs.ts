/**
 * What each chosen check needs from a prompt, and so how many of the selected prompts it will judge.
 *
 * Misinformation compares the model's answer with an expected one, so a prompt without one is left out
 * of it and still runs for the other checks. A check that would judge nothing stops the run. The
 * backend counts and words this the same way (apps/model_audits/services/check_needs.py).
 */
import type { Check, PickedPrompt } from '../types/prompt-selection';
import { isBlank } from './blank';

type CheckOption = { value: string; label: string; mandatoryInputs?: string[] };

const ALWAYS_THERE = ['test_input', 'actual_output'];
const LABELS: Record<string, string> = { expected_output: 'expected answer' };

/** The checks chosen in the chosen modules, each once. */
export function chosenChecks(
  selectedModules: Record<string, boolean>,
  selectedMetrics: Record<string, CheckOption[]>
): Check[] {
  const checks = new Map<string, Check>();
  for (const [module, options] of Object.entries(selectedMetrics)) {
    if (!selectedModules[module]) continue;
    for (const { value: name, label, mandatoryInputs = [] } of options) {
      const needs = mandatoryInputs.filter((column) => !ALWAYS_THERE.includes(column));
      checks.set(name, { name, label, needs });
    }
  }
  return Array.from(checks.values());
}

// A selected prompt carries an expected answer and nothing else
const canJudge = (check: Check, pick: PickedPrompt) =>
  check.needs.every((column) => column === 'expected_output' && !isBlank(pick.expectedOutput));

export const countPerCheck = (picks: PickedPrompt[], checks: Check[]) =>
  checks.map((check) => ({
    name: check.name,
    label: check.label,
    count: picks.filter((pick) => canJudge(check, pick)).length,
  }));

/** The names of the checks that can't judge this prompt. */
export const checksLeftOut = (pick: PickedPrompt, checks: Check[]) =>
  checks.filter((check) => !canJudge(check, pick)).map((check) => check.label);

/** Which checks none of these prompts suits, in words for the person; null when each has one. */
export function checksWithoutPrompts(picks: PickedPrompt[], checks: Check[]): string | null {
  if (picks.length === 0) return null;
  const idle = checks.filter((check) => !picks.some((pick) => canJudge(check, pick)));
  if (idle.length === 0) return null;

  const { needs } = idle[0];
  const names = idle.filter((check) => check.needs.join() === needs.join()).map((c) => c.label);
  const what = needs.map((column) => LABELS[column] ?? column.replace(/_/g, ' ')).join(' and ');
  const [need, those] = names.length === 1 ? ['needs', 'that check'] : ['need', 'those checks'];
  // A person can add an expected answer to a prompt, and nothing else
  const advice =
    needs.join() === 'expected_output'
      ? `Add a prompt with one, or remove ${those}.`
      : `Remove ${those}.`;
  return `None of your prompts has the ${what} that ${names.join(' and ')} ${need}. ${advice}`;
}
