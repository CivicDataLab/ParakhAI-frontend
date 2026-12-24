/**
 * What a prompt library holds, read from the column names of its files.
 *
 * A file holds prompts when it has a `test_input` column, or the three columns of an instruction
 * file (`instruction`, `input`, `output`), whose `input` is the prompt and `output` the expected
 * answer. The backend decides the same way (apps/model_audits/services/prompt_columns.py). A library
 * can run when one of its files has every column the chosen checks need, and its first prompt file
 * is the one prompts are picked from.
 */
import type { NeededColumns, PickedPrompt } from '../types/prompt-selection';

export type RawLibrary = {
  id: string;
  title: string;
  description?: string;
  promptMetadata?: { domain?: string };
  resources?: Array<{
    id: string;
    name: string;
    noOfEntries?: number;
    schema?: Array<{ fieldName: string; format: string }>;
  }>;
};

export type Library = {
  id: string;
  title: string;
  description?: string;
  domain?: string;
  /** As DataSpace counts the library's first file; 0 when it hasn't */
  testCaseCount: number;
  files: Array<{ entries: number; columns: Array<{ name: string; isText: boolean }> }>;
};

const INSTRUCTION_COLUMNS = ['instruction', 'input', 'output'];

export const toLibrary = (raw: RawLibrary): Library => ({
  id: String(raw.id),
  title: raw.title,
  description: raw.description,
  domain: raw.promptMetadata?.domain,
  testCaseCount: raw.resources?.[0]?.noOfEntries || 0,
  files: (raw.resources ?? []).map((resource) => ({
    entries: resource.noOfEntries || 0,
    columns: (resource.schema ?? []).map(({ fieldName, format }) => ({
      name: fieldName,
      isText: format === 'STRING',
    })),
  })),
});

const namesOf = (file: Library['files'][number]) => file.columns.map((column) => column.name);

const isInstructionFile = (names: string[]) =>
  INSTRUCTION_COLUMNS.every((column) => names.includes(column));

const promptFiles = (library: Library) =>
  library.files.filter((file) => {
    const names = namesOf(file);
    return isInstructionFile(names) || names.includes('test_input');
  });

export const canPickFrom = (library: Library) => promptFiles(library).length > 0;

/** True when every file's columns are known and none holds prompts, so the library can't run at all. */
export const hasNoPrompts = (library: Library) =>
  library.files.length > 0 &&
  library.files.every((file) => file.columns.length > 0) &&
  !canPickFrom(library);

/** How many prompts the library has; 0 when one of its files was never counted. */
export function promptCount(library: Library): number {
  const counts = promptFiles(library).map((file) => file.entries);
  return counts.includes(0) ? 0 : counts.reduce((sum, count) => sum + count, 0);
}

/** The text columns, besides the prompt, of the file prompts are picked from. */
export function searchableColumns(library: Library): string[] {
  const file = promptFiles(library)[0];
  if (!file) return [];
  const prompt = isInstructionFile(namesOf(file)) ? 'input' : 'test_input';
  return file.columns.filter((c) => c.isText && c.name !== prompt).map((c) => c.name);
}

/** True when the library can run with its first prompts. */
export const canRunWhole = (library: Library, needs: NeededColumns) =>
  !hasNoPrompts(library) && missingColumns(library, needs).length === 0;

/**
 * True when every chosen library has something to run. One with picked prompts always does; any other
 * must have loaded, since a run fails for good on a library that is gone.
 */
export const canAllRun = (
  libraries: Array<{ id: string; library?: Library }>,
  picks: PickedPrompt[],
  needs: NeededColumns
) =>
  libraries.every(
    ({ id, library }) =>
      picks.some((pick) => pick.datasetId === id) ||
      (library !== undefined && canRunWhole(library, needs))
  );

/** The columns the chosen checks need that the library's best file lacks, with those checks' names. */
export function missingColumns(library: Library, needs: NeededColumns) {
  const lacking = (names: string[]) => {
    const has = isInstructionFile(names) ? [...names, 'expected_output'] : names;
    return Object.entries(needs)
      .filter(([column]) => !has.includes(column))
      .map(([column, checks]) => ({ column, checks }));
  };
  const files = promptFiles(library);
  if (files.length === 0) return lacking([]);
  return files
    .map((file) => lacking(namesOf(file)))
    .reduce((best, next) => (next.length < best.length ? next : best));
}
