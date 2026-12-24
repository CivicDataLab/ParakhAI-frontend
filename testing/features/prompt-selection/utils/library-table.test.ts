import { describe, expect, it } from 'vitest';
import { toLibraryTable, whyEmpty } from '@/features/prompt-selection/utils/library-table';

const answer = (changes = {}) => ({
  status: 'OK' as const,
  columns: ['S.No.', 'expected_output', 'test_input', 'Topic'],
  promptColumn: 'test_input',
  expectedOutputColumn: 'expected_output',
  hasMore: false,
  items: [{ rowKey: 'k1', values: ['1', 'In June', 'When to sow?', 'Rice'] }],
  ...changes,
});

describe('a library as the browser holds it', () => {
  it('puts the prompt and its answer first, then every other column in its own order', () => {
    expect(toLibraryTable(answer())).toEqual({
      status: 'OK',
      columns: ['Input', 'Expected Output', 'S.No.', 'Topic'],
      usedColumns: 2,
      hasMore: false,
      rows: [
        {
          rowKey: 'k1',
          testInput: 'When to sow?',
          expectedOutput: 'In June',
          values: ['When to sow?', 'In June', '1', 'Rice'],
        },
      ],
    });
  });

  it('has no column of answers when the library has none', () => {
    const table = toLibraryTable(
      answer({
        columns: ['test_input', 'Topic'],
        expectedOutputColumn: null,
        items: [{ rowKey: 'k1', values: ['When to sow?', null] }],
      })
    );
    expect(table.columns).toEqual(['Input', 'Topic']);
    expect(table.usedColumns).toBe(1);
    expect(table.rows[0]).toMatchObject({ expectedOutput: null, values: ['When to sow?', ''] });
  });

  it('writes column names as titles, and keeps two that would read the same apart', () => {
    const names = ['Prompt', 'Category', 'test_input', 'category', 'test_id', 'SourceFile'];
    const more = ['Risk_Type (Original)', 'FAQ link', 'विषय', '_', 'résumé'];
    const { columns } = toLibraryTable(
      answer({ columns: [...names, ...more], expectedOutputColumn: null, items: [] })
    );
    expect(columns).toEqual([
      'Input',
      'Prompt',
      'Category',
      'category',
      'Test Id',
      'Source File',
      'Risk Type (Original)',
      'FAQ Link',
      'विषय',
      '_',
      'Résumé',
    ]);
  });

  it('is empty when the library cannot be listed', () => {
    const nothing = { columns: [], promptColumn: null, expectedOutputColumn: null, items: [] };
    expect(toLibraryTable(answer({ status: 'CANNOT_BE_LISTED', ...nothing }))).toEqual({
      status: 'CANNOT_BE_LISTED',
      columns: [],
      usedColumns: 0,
      hasMore: false,
      rows: [],
    });
  });

  it('says why there is nothing in it', () => {
    const reason = (changes: object) => whyEmpty(toLibraryTable(answer(changes)));
    expect(reason({})).toBeNull();
    expect(reason({ items: [] })).toBe('This library has no prompts.');
    expect(reason({ status: 'CANNOT_BE_LISTED', items: [] })).toMatch(/can't be listed/);
    expect(reason({ status: 'NOT_AVAILABLE', items: [] })).toMatch(/isn't available/);
  });
});
