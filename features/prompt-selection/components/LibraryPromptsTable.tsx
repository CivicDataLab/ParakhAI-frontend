'use client';

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Checkbox,
  DataTable,
  Text,
  type ColumnFilterConfig,
  type TableFiltersState,
} from 'opub-ui';
import type { LibraryRow } from '../types/prompt-selection';
import { columnId, type FilterableColumn } from '../utils/find-rows';
import styles from './prompt-selection.module.scss';
import { UsedColumnHeading } from './UsedColumnHeading';

const FIRST_PAGE = { limit: 25, offset: 0 };

type LibraryPromptsTableProps = {
  columns: string[];
  /** How many of the first columns the evaluation uses; they stand out */
  usedColumns: number;
  filterable: FilterableColumn[];
  /** The prompts that fit the search and the filters */
  found: LibraryRow[];
  ticked: string[];
  /** No more prompts can be selected */
  isFull: boolean;
  filters: TableFiltersState;
  onFiltersChange: (filters: TableFiltersState) => void;
  onTick: (rows: LibraryRow[]) => void;
  onUntick: (rowKeys: string[]) => void;
};

/** A library's prompts with all its columns, a page at a time, to tick. Only the rows scroll. */
export function LibraryPromptsTable(props: LibraryPromptsTableProps) {
  const { columns, usedColumns, filterable, found, ticked, isFull, filters, onTick, onUntick } =
    props;
  const frame = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(FIRST_PAGE);

  // Whatever changes the prompts that fit starts again at the first page, and each page at its top
  const offset = page.offset < found.length ? page.offset : 0;
  useEffect(() => setPage((now) => ({ ...now, offset: 0 })), [found]);
  useEffect(() => {
    const scroller = frame.current?.querySelector('.opub-DataTable > div');
    if (scroller) scroller.scrollTop = 0;
  }, [found, page]);
  const rows = useMemo(() => found.slice(offset, offset + page.limit), [found, offset, page.limit]);

  const ticks = useMemo(
    () => ({ rows, ticked: new Set(ticked), isFull, onTick, onUntick }),
    [rows, ticked, isFull, onTick, onUntick]
  );
  const tableColumns = useMemo(() => toColumns(columns, usedColumns), [columns, usedColumns]);
  const tableFilters = useMemo(() => filterable.map(toFilter), [filterable]);
  const shownPage = useMemo(() => ({ limit: page.limit, offset }), [page.limit, offset]);

  // The window stops the wheel everywhere outside itself, and a filter's list opens outside it
  const letFilterScroll = (event: React.SyntheticEvent) => {
    if (!frame.current?.contains(event.target as Node)) event.stopPropagation();
  };

  // A filter closes when the keyboard's place leaves it, but not when another filter's button is pressed:
  // that button keeps its click to itself. So its press moves the place there at once
  const closeOtherFilter = (event: React.PointerEvent) => {
    const button = (event.target as Element).closest('button[aria-haspopup="dialog"]');
    if (button instanceof HTMLElement) button.focus({ preventScroll: true });
  };

  return (
    <div
      ref={frame}
      className={`${styles.libraryTable} ${usedColumns > 1 ? styles.withAnswers : ''}`}
      onPointerDown={closeOtherFilter}
      onWheel={letFilterScroll}
      onTouchMove={letFilterScroll}
    >
      <Ticks.Provider value={ticks}>
        <DataTable
          rows={rows}
          columns={tableColumns}
          hideSelection
          withServer
          totalRows={found.length}
          filters={tableFilters}
          showFilterChips
          filterState={filters}
          onFiltersChange={props.onFiltersChange}
          paginationState={shownPage}
          onPaginationChange={setPage}
          emptyState={<Text variant="bodyMd">No prompts match.</Text>}
        />
      </Ticks.Provider>
    </div>
  );
}

type TickState = Pick<LibraryPromptsTableProps, 'isFull' | 'onTick' | 'onUntick'> & {
  /** The page of prompts on screen */
  rows: LibraryRow[];
  ticked: Set<string>;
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
  const tickedHere = rows.filter((row) => ticked.has(row.rowKey));
  const isDone = tickedHere.length > 0 && (tickedHere.length === rows.length || isFull);
  return (
    <Checkbox
      name="pickPage"
      labelHidden
      checked={isDone || (tickedHere.length > 0 && 'indeterminate')}
      disabled={!isDone && (isFull || rows.length === 0)}
      onChange={() => (isDone ? onUntick(tickedHere.map((row) => row.rowKey)) : onTick(rows))}
    >
      {isDone ? 'Unpick the prompts on this page' : 'Pick every prompt on this page'}
    </Checkbox>
  );
}

function PromptBox({ row }: { row: LibraryRow }) {
  const { ticked, isFull, onTick, onUntick } = useContext(Ticks);
  const isTicked = ticked.has(row.rowKey);
  return (
    <Checkbox
      name={`pick-${row.rowKey}`}
      labelHidden
      checked={isTicked}
      disabled={isFull && !isTicked}
      onChange={() => (isTicked ? onUntick([row.rowKey]) : onTick([row]))}
    >
      {`Pick prompt: ${row.testInput}`}
    </Checkbox>
  );
}

const toColumns = (names: string[], usedColumns: number): ColumnDef<LibraryRow>[] => [
  {
    id: 'tick',
    enableSorting: false,
    header: () => <PageBox />,
    cell: ({ row }) => <PromptBox row={row.original} />,
  },
  ...names.map((name, place): ColumnDef<LibraryRow> => ({
    id: columnId(names, usedColumns, place),
    accessorFn: (row) => row.values[place],
    header:
      place < usedColumns
        ? () => <UsedColumnHeading name={name} used={names.slice(0, usedColumns)} />
        : name,
    enableSorting: false,
    cell: ({ row }) => (
      <div className={place < usedColumns ? styles.promptText : styles.otherText}>
        {row.original.values[place] || '–'}
      </div>
    ),
  })),
];

const toFilter = ({ id, values }: FilterableColumn): ColumnFilterConfig =>
  values
    ? {
        columnId: id,
        type: 'multiSelect',
        options: values.map((value, place) => ({
          label: value || '(empty)',
          value: String(place),
        })),
      }
    : { columnId: id, type: 'text' };
