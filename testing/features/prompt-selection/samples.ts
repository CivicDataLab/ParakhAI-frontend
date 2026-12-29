import { vi } from 'vitest';
import type { PromptSelection } from '@/features/prompt-selection/hooks/use-prompt-selection';
import type {
  Check,
  LibraryRow,
  LibraryTable,
  PickedPrompt,
} from '@/features/prompt-selection/types/prompt-selection';

/** A library's prompt, and a picked copy of it, for tests. */
export const row = (n: number, changes: Partial<LibraryRow> = {}): LibraryRow => {
  const { testInput = `Prompt ${n}`, expectedOutput = null, ...rest } = changes;
  return {
    rowKey: `key-${n}`,
    testInput,
    expectedOutput,
    values: [testInput, expectedOutput ?? ''],
    ...rest,
  };
};
export const rows = (count: number) => Array.from({ length: count }, (_, n) => row(n + 1));

export const pick = (
  n: number,
  datasetId: string | null = 'a',
  changes: Partial<PickedPrompt> = {}
): PickedPrompt => ({
  datasetId,
  rowKey: `key-${n}`,
  testInput: `Prompt ${n}`,
  expectedOutput: null,
  edited: false,
  method: null,
  ...changes,
});
export const picks = (
  count: number,
  datasetId: string | null = 'a',
  changes: Partial<PickedPrompt> = {}
) => Array.from({ length: count }, (_, n) => pick(n + 1, datasetId, changes));

/** A library as the browser holds it, from its columns (the prompt first) and its cells. */
export const table = (columns: string[], cells: string[][]): LibraryTable => ({
  status: 'OK',
  columns,
  usedColumns: 1,
  hasMore: false,
  rows: cells.map((values, n) => ({
    rowKey: `key-${n + 1}`,
    testInput: values[0],
    expectedOutput: null,
    values,
  })),
});

export const BIAS: Check = { name: 'BIAS', label: 'Gender Bias', needs: [] };
export const MISINFORMATION: Check = {
  name: 'MISINFORMATION',
  label: 'Misinformation',
  needs: ['expected_output'],
};

/** What `usePromptSelection` gives, with nothing chosen and every action watched. */
export const selection = (changes: Partial<PromptSelection> = {}): PromptSelection => ({
  libraryIds: [],
  picks: [],
  loadState: 'ready',
  saveState: 'saved',
  saveError: null,
  retryLoad: vi.fn(),
  addLibrary: vi.fn(),
  removeLibrary: vi.fn(),
  tick: vi.fn(),
  take: vi.fn(),
  untick: vi.fn(),
  edit: vi.fn(),
  addOwn: vi.fn(),
  flush: vi.fn(async () => true),
  saveNow: vi.fn(async () => null),
  ...changes,
});
