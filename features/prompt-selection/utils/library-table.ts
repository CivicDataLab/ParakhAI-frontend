import type { LibraryTable, PromptRowsStatus } from '../types/prompt-selection';

/** A library's prompts as the backend's `promptDatasetRows` gives them. */
export type RawLibraryTable = {
  status: PromptRowsStatus;
  columns: string[];
  promptColumn: string | null;
  expectedOutputColumn: string | null;
  hasMore: boolean;
  items: Array<{ rowKey: string; values: Array<string | null> }>;
};

/**
 * The library's table with the prompt first, then its expected answer, then every other column in the
 * library's own order. The prompt and answer get the names the rest of the page uses for them; another
 * column with one of those names is marked, so it is clear which one runs.
 */
export function toLibraryTable(raw: RawLibraryTable): LibraryTable {
  const { status, columns, promptColumn, expectedOutputColumn, hasMore, items } = raw;
  const special = [promptColumn, expectedOutputColumn].filter((name) => name !== null);
  const others = columns.filter((name) => !special.includes(name));
  const given = ['Prompt', 'Expected answer'].slice(0, special.length);
  const isGiven = (name: string) =>
    given.some((one) => one.toLowerCase() === name.trim().toLowerCase());
  const places = [...special, ...others].map((name) => columns.indexOf(name));

  return {
    status,
    columns: [...given, ...others.map((name) => (isGiven(name) ? `${name} (not used)` : name))],
    rows: items.map(({ rowKey, values }) => {
      const ordered = places.map((place) => values[place] ?? '');
      const expectedOutput = (expectedOutputColumn !== null && ordered[1]) || null;
      return { rowKey, testInput: ordered[0], expectedOutput, values: ordered };
    }),
    hasMore,
  };
}

/** Why there is nothing to pick from, in words for the person; null when there is. */
export function whyEmpty({ status, rows }: LibraryTable): string | null {
  if (status === 'NOT_AVAILABLE') return "This library isn't available on CivicDataSpace any more.";
  if (status === 'CANNOT_BE_LISTED') return "This library's prompts can't be listed.";
  return rows.length === 0 ? 'This library has no prompts.' : null;
}
