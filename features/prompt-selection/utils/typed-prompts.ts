import type { PromptWords } from '../types/prompt-selection';
import { isBlank } from './blank';

// One part and what ends it: quoted (with whatever follows the closing quote), or plain
const PART = /[^\S\r\n]*(?:"((?:[^"]|"")*)(?:"|$)([^,\r\n]*)|([^,\r\n]*))(,|\r\n|\r|\n|$)/y;

/**
 * The prompts of an older draft, which saved a person's own prompts as text: one per line, the prompt
 * and then its expected answer. A part holding a comma, a quote or a line break is in double quotes,
 * except in the oldest drafts. The backend reads the text the same way, for pages that still send it
 * (apps/model_audits/services/pasted_prompts.py). Lines without a prompt are left out.
 */
export function readTypedPrompts(text: string): PromptWords[] {
  const lines: string[][] = [[]];
  PART.lastIndex = 0;
  for (let end = ','; end !== '';) {
    const [, quoted, rest = '', plain = '', next] = PART.exec(text) ?? ['', '', '', '', ''];
    lines[lines.length - 1].push(
      (quoted === undefined ? plain : quoted.replace(/""/g, '"') + rest).trim()
    );
    if (next !== ',' && next !== '') lines.push([]);
    end = next;
  }
  return lines
    .map(([testInput = '', expectedOutput = '']) => ({ testInput, expectedOutput }))
    .filter(({ testInput }) => !isBlank(testInput));
}
