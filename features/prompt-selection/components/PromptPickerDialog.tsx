'use client';

import React, { createContext, useContext, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { Button, Checkbox, DataTable, Dialog, Select, Spinner, Text, TextField } from 'opub-ui';
import { useLibraryRows, useSettledText } from '../api/use-library-rows';
import type { LibraryRow, PickedPrompt } from '../types/prompt-selection';
import { searchableColumns, type Library } from '../utils/library-files';
import { isBlank } from '../utils/picks';
import { Problem } from './Problem';
import styles from './prompt-selection.module.scss';

const FIRST_PAGE = { limit: 10, offset: 0 };
const IN_THE_PROMPT = '';

type PromptPickerDialogProps = {
  orgId: string;
  library: Library;
  /** Every prompt picked for the evaluation, from any library: they share one limit */
  picks: PickedPrompt[];
  limit: number;
  onTick: (rows: LibraryRow[]) => void;
  onUntick: (rowKeys: string[]) => void;
  onClose: () => void;
};

/** Pick prompts of one library, a page at a time. Ticks belong to the evaluation, not to this window. */
export function PromptPickerDialog(props: PromptPickerDialogProps) {
  const { orgId, library, picks, limit, onTick, onUntick, onClose } = props;
  const [search, setSearch] = useState('');
  const [searchIn, setSearchIn] = useState(IN_THE_PROMPT);
  const [page, setPage] = useState(FIRST_PAGE);

  // The page of prompts to show, once typing has paused
  const settledSearch = useSettledText(search);
  const rows = useLibraryRows({
    orgId,
    datasetId: library.id,
    search: settledSearch,
    searchIn: (settledSearch && searchIn) || null,
    ...page,
  });

  // Which of them are ticked, and whether there is room for more
  const ticked = useMemo(
    () => new Set(picks.filter((pick) => pick.datasetId === library.id).map((pick) => pick.rowKey)),
    [picks, library.id]
  );
  const isFull = picks.length >= limit;
  const ticks = useMemo(
    () => ({ rows: rows.data?.items ?? [], ticked, isFull, onTick, onUntick }),
    [rows.data, ticked, isFull, onTick, onUntick]
  );

  const searchFor = (change: () => void) => {
    change();
    setPage((now) => ({ ...now, offset: 0 }));
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Content title={`Choose prompts from ${library.title}`} large limitHeight>
        <div className={styles.search}>
          <div className={styles.searchText}>
            <TextField
              name="promptSearch"
              label="Search prompts"
              value={search}
              maxLength={200}
              onChange={(text) => searchFor(() => setSearch(text))}
            />
          </div>
          <div className={styles.searchIn}>
            <Select
              name="promptSearchIn"
              label="Search in"
              value={searchIn}
              options={[
                { value: IN_THE_PROMPT, label: 'Prompt' },
                ...searchableColumns(library).map((name) => ({ value: name, label: name })),
              ]}
              onChange={(name) => searchFor(() => setSearchIn(name))}
            />
          </div>
        </div>

        <div className={styles.page} aria-busy={rows.isFetching}>
          <Ticks.Provider value={ticks}>
            <PageOfPrompts rows={rows} page={page} onPageChange={setPage} />
          </Ticks.Provider>
        </div>

        <div className={styles.footer}>
          <div role="status">
            <Text variant="bodyMd" fontWeight="semibold">
              {picks.length} of {limit} picked
            </Text>
            {isFull && (
              <Text as="p" variant="bodySm" color="subdued">
                That is the most that can run with the checks you&apos;ve chosen. Untick a prompt to
                pick another.
              </Text>
            )}
          </div>
          <Button
            kind="primary"
            onClick={onClose}
            className="!rounded-[8px] !border-none !bg-primaryPurple2 !text-white hover:!bg-[#6849EE]"
          >
            Done
          </Button>
        </div>
      </Dialog.Content>
    </Dialog>
  );
}

type PageOfPromptsProps = {
  rows: ReturnType<typeof useLibraryRows>;
  page: { limit: number; offset: number };
  onPageChange: (page: { limit: number; offset: number }) => void;
};

/** The table, or why there is none. */
function PageOfPrompts({ rows, page, onPageChange }: PageOfPromptsProps) {
  const { data, isError, isFetching, isPreviousData, refetch } = rows;

  // The column searched in is shown beside the prompt and its answer
  const searchedColumn = data?.search ? data.searchIn : null;
  const columns = useMemo(
    () => (searchedColumn ? [...COLUMNS, searchedIn(searchedColumn)] : COLUMNS),
    [searchedColumn]
  );

  if (isError && !isFetching) {
    return (
      <div className={styles.message}>
        <Problem onRetry={() => void refetch()}>Prompts couldn&apos;t be loaded.</Problem>
      </div>
    );
  }
  if (!data) {
    return (
      <div className={styles.message}>
        <Spinner />
        <Text variant="bodySm">Loading prompts…</Text>
      </div>
    );
  }

  const nothing = whyNothing(data.status, data.totalCount, data.search);
  if (nothing) {
    return (
      <div className={styles.message}>
        <Text variant="bodyMd">{nothing}</Text>
      </div>
    );
  }
  return (
    <div className={isPreviousData ? styles.loading : undefined}>
      <DataTable
        rows={data.items}
        columns={columns}
        hideSelection
        withServer
        totalRows={data.totalCount}
        paginationState={page}
        onPaginationChange={onPageChange}
      />
    </div>
  );
}

function whyNothing(status: string, totalCount: number, search: string): string | null {
  if (status === 'NOT_AVAILABLE') return "This library isn't available on CivicDataSpace any more.";
  if (status === 'CANNOT_BE_LISTED') {
    return "This library's prompts can't be listed one by one. It can still run with its first prompts.";
  }
  if (totalCount > 0) return null;
  return search ? `No prompts match "${search}".` : 'This library has no prompts.';
}

type TickState = {
  /** The page of prompts on screen */
  rows: LibraryRow[];
  ticked: Set<string>;
  isFull: boolean;
  onTick: (rows: LibraryRow[]) => void;
  onUntick: (rowKeys: string[]) => void;
};

// Read by the boxes themselves, so the table's columns never change: a changed column makes the table
// replace its cells, and the keyboard would lose its place at every tick
const Ticks = createContext<TickState>({
  rows: [],
  ticked: new Set(),
  isFull: false,
  onTick: () => {},
  onUntick: () => {},
});

/** Picks every prompt on the page; when no more can be picked, unpicks those picked on it. */
function PageBox() {
  const { rows, ticked, isFull, onTick, onUntick } = useContext(Ticks);
  const usable = rows.filter((row) => !isBlank(row.testInput));
  const tickedHere = usable.filter((row) => ticked.has(row.rowKey));
  const isDone = tickedHere.length > 0 && (tickedHere.length === usable.length || isFull);
  return (
    <Checkbox
      name="pickPage"
      labelHidden
      checked={isDone || (tickedHere.length > 0 && 'indeterminate')}
      disabled={!isDone && (isFull || usable.length === 0)}
      onChange={() => (isDone ? onUntick(tickedHere.map((row) => row.rowKey)) : onTick(usable))}
    >
      {isDone ? 'Unpick the prompts on this page' : 'Pick every prompt on this page'}
    </Checkbox>
  );
}

function PromptBox({ row }: { row: LibraryRow }) {
  const { ticked, isFull, onTick, onUntick } = useContext(Ticks);
  const isTicked = ticked.has(row.rowKey);
  const isEmpty = isBlank(row.testInput);
  return (
    <Checkbox
      name={`pick-${row.rowKey}`}
      labelHidden
      checked={isTicked}
      disabled={isEmpty || (isFull && !isTicked)}
      onChange={() => (isTicked ? onUntick([row.rowKey]) : onTick([row]))}
    >
      {isEmpty ? 'Empty prompt' : `Pick prompt: ${row.testInput}`}
    </Checkbox>
  );
}

const text = (value: string | null) => <div className={styles.promptText}>{value || '–'}</div>;

const COLUMNS: ColumnDef<LibraryRow>[] = [
  {
    id: 'tick',
    enableSorting: false,
    header: () => <PageBox />,
    cell: ({ row }) => <PromptBox row={row.original} />,
  },
  {
    accessorKey: 'testInput',
    header: 'Prompt',
    enableSorting: false,
    cell: ({ row }) => text(row.original.testInput),
  },
  {
    accessorKey: 'expectedOutput',
    header: 'Expected answer',
    enableSorting: false,
    cell: ({ row }) => text(row.original.expectedOutput),
  },
];

const searchedIn = (column: string): ColumnDef<LibraryRow> => ({
  accessorKey: 'searchedValue',
  header: column,
  enableSorting: false,
  cell: ({ row }) => text(row.original.searchedValue),
});
