/**
 * Finding prompts in a library's table: which columns can be filtered and how, and which rows fit.
 *
 * A column with 2 to 50 different short values is filtered by choosing among them; a longer one, and
 * the prompt, by words it contains. A column that says the same everywhere has no filter. Filters are
 * in the shape the table component gives them, with chosen values as places in the list ("0,2"),
 * because it joins them with commas and a value can hold one.
 */
import type { TableFiltersState } from 'opub-ui';
import type { LibraryRow, LibraryTable } from '../types/prompt-selection';

const MOST_CHOICES = 50;
const LONGEST_CHOICE = 60;

export const IN_ALL_COLUMNS = '';

/**
 * What the table knows a column by. A used one goes by its name, because the table names its filter after
 * the id when the heading holds more than words. The others go by their place: a library can have a column
 * of its own with the same name.
 */
export const columnId = (columns: string[], usedColumns: number, place: number) =>
  place < usedColumns ? columns[place] : `c${place}`;

export type FilterableColumn = {
  id: string;
  place: number;
  /** What it can be, empty last; null when words are asked for instead */
  values: string[] | null;
};

type Question = {
  search: string;
  /** A column's place, or IN_ALL_COLUMNS */
  searchIn: string;
  filters: TableFiltersState;
};

const inOrder = (one: string, other: string) =>
  Number(one === '') - Number(other === '') ||
  one.localeCompare(other, undefined, { numeric: true });

export function filterableColumns(table: LibraryTable): FilterableColumn[] {
  const { columns, usedColumns } = table;
  return columns.flatMap((_name, place) => {
    const values = Array.from(new Set(table.rows.map((row) => row.values[place])));
    if (values.length < 2) return [];
    const canChoose =
      place > 0 &&
      values.length <= MOST_CHOICES &&
      values.every((value) => value.length <= LONGEST_CHOICE);
    return [
      {
        id: columnId(columns, usedColumns, place),
        place,
        values: canChoose ? values.sort(inOrder) : null,
      },
    ];
  });
}

const contains = (value: string, words: string) => value.toLowerCase().includes(words);

/** The rows that fit the search and every filter, in the library's order. */
export function findRows(
  table: LibraryTable,
  columns: FilterableColumn[],
  { search, searchIn, filters }: Question
): LibraryRow[] {
  const tests: Array<(row: LibraryRow) => boolean> = [];

  const words = search.trim().toLowerCase();
  if (words && searchIn === IN_ALL_COLUMNS) {
    tests.push((row) => row.values.some((value) => contains(value, words)));
  } else if (words) {
    tests.push((row) => contains(row.values[Number(searchIn)], words));
  }

  for (const { field, value } of filters) {
    const column = columns.find(({ id }) => id === field);
    if (!column) continue;
    const { place, values } = column;
    if (values) {
      const wanted = new Set(value.split(',').map((choice) => values[Number(choice)]));
      tests.push((row) => wanted.has(row.values[place]));
    } else {
      const part = value.toLowerCase();
      tests.push((row) => contains(row.values[place], part));
    }
  }
  return tests.length === 0
    ? table.rows
    : table.rows.filter((row) => tests.every((fits) => fits(row)));
}
