/**
 * The prompts a person types on the page, as the text that is saved with the draft and sent to run.
 *
 * One prompt per line, its parts separated by commas: prompt, expected answer, category, risk type.
 * A part holding a comma, a quote or a line break is written in double quotes, with its own quotes
 * doubled. The backend reads the text the same way (apps/model_audits/services/pasted_prompts.py),
 * so what the page shows is what runs. Drafts saved before parts were quoted can still be read.
 */

export type TypedPrompt = {
  input: string;
  expectedOutput: string;
  category: string;
  riskType: string;
};

const writePart = (part: string) =>
  /[",\r\n]/.test(part) ? `"${part.replace(/"/g, '""')}"` : part;

const partsOf = ({ input, expectedOutput, category, riskType }: TypedPrompt) => [
  input,
  expectedOutput,
  category,
  riskType,
];

/** The prompts as text; rows with nothing in them are left out. */
export const writeTypedPrompts = (prompts: TypedPrompt[]): string =>
  prompts
    .map(partsOf)
    .filter((parts) => parts.some((part) => part.trim()))
    .map((parts) => parts.map(writePart).join(', '))
    .join('\n');

// One part and what ends it: quoted (with whatever follows the closing quote), or plain
const PART = /[^\S\r\n]*(?:"((?:[^"]|"")*)(?:"|$)([^,\r\n]*)|([^,\r\n]*))(,|\r\n|\r|\n|$)/y;

/** The prompts in the text; lines with nothing in them are left out. */
export function readTypedPrompts(text: string): TypedPrompt[] {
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
    .filter((parts) => parts.some(Boolean))
    .map(([input = '', expectedOutput = '', category = '', riskType = '']) => ({
      input,
      expectedOutput,
      category,
      riskType,
    }));
}
