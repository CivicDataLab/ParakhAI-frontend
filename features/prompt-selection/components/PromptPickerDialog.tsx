'use client';

import React, { useMemo, useState } from 'react';
import { Button, Dialog, Select, Spinner, Text, TextField, type TableFiltersState } from 'opub-ui';
import { useLibraryTables } from '../api/use-library-tables';
import type {
  Check,
  LibraryRow,
  LibraryTable,
  PickedPrompt,
  PickMethod,
} from '../types/prompt-selection';
import { filterableColumns, findRows, IN_ALL_COLUMNS } from '../utils/find-rows';
import { whyEmpty } from '../utils/library-table';
import { takeRows } from '../utils/take-rows';
import { LibraryPromptsTable } from './LibraryPromptsTable';
import { Problem } from './Problem';
import styles from './prompt-selection.module.scss';
import { SelectionSummary } from './SelectionSummary';
import { TakePrompts } from './TakePrompts';

type PickingProps = {
  /** Every prompt selected for the evaluation, from anywhere: they share one limit */
  picks: PickedPrompt[];
  limit: number;
  onTick: (rows: LibraryRow[]) => void;
  /**
   * Of the prompts `shown`, pick exactly the `taken` ones. `method` is set when that makes them the
   * library's first, last or random prompts
   */
  onTake: (shown: LibraryRow[], taken: LibraryRow[], method: PickMethod | null) => void;
  onUntick: (rowKeys: string[]) => void;
};

type PromptPickerDialogProps = PickingProps & {
  orgId: string;
  library: { id: string; title: string };
  checks: Check[];
  onClose: () => void;
};

/**
 * Choose prompts of one library: find them by searching and filtering, then tick them or take so many
 * at once. Ticks belong to the evaluation, not to this window, so closing it loses nothing.
 * Docs: ../architecture.md
 */
export function PromptPickerDialog(props: PromptPickerDialogProps) {
  const { orgId, library, checks, onClose, ...picking } = props;
  const { picks, limit, onUntick } = picking;

  // Every prompt of the library, and which of them are ticked
  const [{ data: table, isError, isFetching, refetch }] = useLibraryTables(orgId, [library.id]);
  const ticked = useMemo(
    () => picks.filter((pick) => pick.datasetId === library.id).map((pick) => pick.rowKey),
    [picks, library.id]
  );
  const nothing = table && whyEmpty(table);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      {/* The attribute sizes the window itself: styles/globals.css */}
      <Dialog.Content
        title={`Choose prompts from ${library.title}`}
        large
        data-prompt-picker=""
        className={styles.picker}
      >
        {table && !nothing ? (
          <PickFromTable table={table} ticked={ticked} {...picking} />
        ) : (
          <div className={styles.message}>
            {nothing && <Text variant="bodyMd">{nothing}</Text>}
            {isError && !isFetching && (
              <Problem onRetry={() => void refetch()}>Prompts couldn&apos;t be loaded.</Problem>
            )}
            {!table && isFetching && (
              <>
                <Spinner />
                <Text variant="bodySm">Loading prompts…</Text>
              </>
            )}
          </div>
        )}

        <div className={styles.pickerFooter}>
          <div>
            <SelectionSummary picks={picks} limit={limit} checks={checks} />
            {picks.length === limit && (
              <Text as="p" variant="bodySm" color="subdued">
                That is the most that can run with the checks you&apos;ve chosen.
              </Text>
            )}
          </div>
          <div className={styles.headerButtons}>
            {ticked.length > 0 && (
              <Button kind="tertiary" onClick={() => onUntick(ticked)}>
                {`Clear this library's ${ticked.length}`}
              </Button>
            )}
            <Button
              kind="primary"
              onClick={onClose}
              className="!rounded-[8px] !border-none !bg-primaryPurple2 !text-white hover:!bg-[#6849EE]"
            >
              Done
            </Button>
          </div>
        </div>
      </Dialog.Content>
    </Dialog>
  );
}

type PickFromTableProps = PickingProps & { table: LibraryTable; ticked: string[] };

/** Search, filter and take, above the prompts that fit. */
function PickFromTable(props: PickFromTableProps) {
  const { table, ticked, picks, limit, onTick, onTake, onUntick } = props;
  const [search, setSearch] = useState('');
  const [searchIn, setSearchIn] = useState(IN_ALL_COLUMNS);
  const [filters, setFilters] = useState<TableFiltersState>([]);

  // The prompts that fit the search and the filters
  const filterable = useMemo(() => filterableColumns(table), [table]);
  const found = useMemo(
    () => findRows(table, filterable, { search, searchIn, filters }),
    [table, filterable, search, searchIn, filters]
  );
  const isNarrowed = found.length < table.rows.length;

  // Taking so many replaces what is ticked among those found, so only the other prompts use up room
  const tickedHere = useMemo(() => {
    const isTicked = new Set(ticked);
    return found.filter((row) => isTicked.has(row.rowKey)).length;
  }, [found, ticked]);
  const room = limit - (picks.length - tickedHere);
  const most = Math.max(0, Math.min(room, found.length));
  const take = (method: PickMethod, count: number) =>
    onTake(found, takeRows(method, count, found), isNarrowed ? null : method);

  return (
    <>
      <div className={styles.tools}>
        <div className={styles.search}>
          <div className={styles.searchText}>
            <TextField
              name="promptSearch"
              label="Search prompts"
              value={search}
              maxLength={200}
              onChange={setSearch}
            />
          </div>
          <div className={styles.searchIn}>
            <Select
              name="promptSearchIn"
              label="Search in"
              value={searchIn}
              options={[
                { value: IN_ALL_COLUMNS, label: 'All columns' },
                ...table.columns.map((label, place) => ({ value: String(place), label })),
              ]}
              onChange={setSearchIn}
            />
          </div>
        </div>
        <TakePrompts most={most} onTake={take} />
      </div>

      {table.hasMore && (
        <Text as="p" variant="bodySm" color="subdued">
          This library is very long: its first {table.rows.length} prompts are listed.
        </Text>
      )}

      <LibraryPromptsTable
        columns={table.columns}
        usedColumns={table.usedColumns}
        filterable={filterable}
        found={found}
        ticked={ticked}
        isFull={picks.length >= limit}
        filters={filters}
        onFiltersChange={setFilters}
        onTick={onTick}
        onUntick={onUntick}
      />
    </>
  );
}
