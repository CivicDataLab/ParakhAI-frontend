import { describe, expect, it } from 'vitest';
import {
  filterableColumns,
  findRows,
  IN_ALL_COLUMNS,
} from '@/features/prompt-selection/utils/find-rows';
import { table } from '../samples';

const FARMING = table(
  ['Prompt', 'Topic', 'Risk', 'Source', 'No.'],
  [
    ['When to sow rice?', 'Rice, paddy', 'Low', 'KCC', '10'],
    ['How much water?', 'Wheat', 'High', 'KCC', '9'],
    ['Is 50% enough?', 'Wheat', '', 'KCC', '2'],
    ['धान कब बोएं?', 'Rice, paddy', 'Low', 'KCC', '1'],
  ]
);
const COLUMNS = filterableColumns(FARMING);
const nothing = { search: '', searchIn: IN_ALL_COLUMNS, filters: [] };
const found = (question: Partial<Parameters<typeof findRows>[2]>) =>
  findRows(FARMING, COLUMNS, { ...nothing, ...question }).map((row) => row.rowKey);

describe('which columns can be filtered, and how', () => {
  it('offers the values of a column with a few, in order, empty last', () => {
    expect(COLUMNS).toContainEqual({ id: 'c1', place: 1, values: ['Rice, paddy', 'Wheat'] });
    expect(COLUMNS).toContainEqual({ id: 'c2', place: 2, values: ['High', 'Low', ''] });
    expect(COLUMNS).toContainEqual({ id: 'c4', place: 4, values: ['1', '2', '9', '10'] });
  });

  it('asks for words in the prompt, and in a column with many or long values', () => {
    const many = Array.from({ length: 51 }, (_, n) => [`Prompt ${n}`, `Topic ${n}`, 'x'.repeat(n)]);
    expect(filterableColumns(table(['Prompt', 'Topic', 'Note'], many))).toEqual([
      { id: 'Prompt', place: 0, values: null },
      { id: 'c1', place: 1, values: null },
      { id: 'c2', place: 2, values: null },
    ]);
    const long = [
      ['One', 'x'.repeat(61)],
      ['Two', 'y'],
    ];
    expect(filterableColumns(table(['Prompt', 'Note'], long))[1].values).toBeNull();
  });

  it('tells a column that is used from the library’s own of the same name', () => {
    const twice = table(
      ['Input', 'Input'],
      [
        ['One', 'x'],
        ['Two', 'y'],
      ]
    );
    expect(filterableColumns(twice).map((column) => column.id)).toEqual(['Input', 'c1']);
  });

  it('offers nothing for a column that says the same everywhere', () => {
    expect(COLUMNS.map((column) => column.place)).toEqual([0, 1, 2, 4]);
  });
});

describe('finding prompts', () => {
  it('shows everything when nothing is asked', () => {
    expect(found({ search: '  ' })).toEqual(['key-1', 'key-2', 'key-3', 'key-4']);
  });

  it('searches every column, or the one chosen, whatever the capitals', () => {
    expect(found({ search: 'RICE' })).toEqual(['key-1', 'key-4']);
    expect(found({ search: 'rice', searchIn: '0' })).toEqual(['key-1']);
    expect(found({ search: 'धान' })).toEqual(['key-4']);
    expect(found({ search: '50%' })).toEqual(['key-3']);
  });

  it('keeps rows with any of the chosen values, commas in them or not', () => {
    // Values are chosen by their place in the list
    expect(found({ filters: [{ field: 'c1', condition: 'in', value: '0' }] })).toEqual([
      'key-1',
      'key-4',
    ]);
    expect(found({ filters: [{ field: 'c2', condition: 'in', value: '0,2' }] })).toEqual([
      'key-2',
      'key-3',
    ]);
  });

  it('keeps only rows that fit every filter and the search', () => {
    const wheat = { field: 'c1', condition: 'in' as const, value: '1' };
    const water = { field: 'Prompt', condition: 'icontains' as const, value: 'Water' };
    expect(found({ filters: [wheat, water] })).toEqual(['key-2']);
    expect(found({ filters: [wheat], search: 'enough' })).toEqual(['key-3']);
    expect(found({ filters: [wheat], search: 'rice' })).toEqual([]);
  });
});
