import type { PickedPrompt } from '../types/prompt-selection';

/** Where a selected prompt came from, given the names of the libraries. */
export const sourceOf = (pick: PickedPrompt, titles: Record<string, string>) =>
  pick.datasetId === null ? 'Your own prompt' : (titles[pick.datasetId] ?? 'Prompt library');

// A spreadsheet runs a cell that starts like this as a formula; an apostrophe keeps it text
const LIKE_A_FORMULA = /^\s*[=+\-@]/;

function cell(text: string): string {
  const safe = LIKE_A_FORMULA.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/**
 * The selected prompts as a CSV file, one per line, with the column names a prompt library uses. It
 * starts with the mark that makes Excel read it as UTF-8, or Hindi would come out garbled.
 */
export const selectedPromptsCsv = (picks: PickedPrompt[], titles: Record<string, string>): string =>
  '\ufeff' +
  [
    ['test_input', 'expected_output', 'source'],
    ...picks.map((pick) => [pick.testInput, pick.expectedOutput ?? '', sourceOf(pick, titles)]),
  ]
    .map((line) => `${line.map(cell).join(',')}\r\n`)
    .join('');
