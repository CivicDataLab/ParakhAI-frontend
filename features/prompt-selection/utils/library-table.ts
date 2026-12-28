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
 * library's own order. Those two are named for what an evaluation does with them, since a library can have
 * another column called "Prompt"; the others get their own names, written as titles.
 */
export function toLibraryTable(raw: RawLibraryTable): LibraryTable {
  const { status, columns, promptColumn, expectedOutputColumn, hasMore, items } = raw;
  const special = [promptColumn, expectedOutputColumn].filter((name) => name !== null);
  const others = columns.filter((name) => !special.includes(name));
  const used = ['Input', 'Expected Output'].slice(0, special.length);
  const places = [...special, ...others].map((name) => columns.indexOf(name));

  return {
    status,
    columns: others.reduce(withTitle, used),
    usedColumns: used.length,
    rows: items.map(({ rowKey, values }) => {
      const ordered = places.map((place) => values[place] ?? '');
      const expectedOutput = (expectedOutputColumn !== null && ordered[1]) || null;
      return { rowKey, testInput: ordered[0], expectedOutput, values: ordered };
    }),
    hasMore,
  };
}

/** "test_id" as "Test Id" and "SourceFile" as "Source File"; capitals that are there stay. */
const asTitle = (name: string) =>
  name
    .replace(/_/g, ' ')
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    .trim()
    .replace(/(^|[\s(/-])(\p{Ll})/gu, (_all, before, letter) => before + letter.toUpperCase());

/** The titles with this column's added; its own name instead when another column already has the title. */
function withTitle(titles: string[], name: string): string[] {
  const title = asTitle(name);
  return [...titles, title && !titles.includes(title) ? title : name];
}

/** Why there is nothing to pick from, in words for the person; null when there is. */
export function whyEmpty({ status, rows }: LibraryTable): string | null {
  if (status === 'NOT_AVAILABLE') return "This library isn't available on CivicDataSpace any more.";
  if (status === 'CANNOT_BE_LISTED') return "This library's prompts can't be listed.";
  return rows.length === 0 ? 'This library has no prompts.' : null;
}
