'use client';

import React, { createContext, useContext, useMemo, useState } from 'react';
import { IconPencil, IconTrash } from '@tabler/icons-react';
import type { ColumnDef } from '@tanstack/react-table';
import { DataTable, Icon, Tag, Text } from 'opub-ui';
import type { Check, PickedPrompt } from '../types/prompt-selection';
import { checksLeftOut } from '../utils/check-needs';
import { sourceOf } from '../utils/selected-prompts-csv';
import styles from './prompt-selection.module.scss';

const ROWS_PER_PAGE = 10;

type SelectedPromptsTableProps = {
  picks: PickedPrompt[];
  /** Library names by id */
  titles: Record<string, string>;
  checks: Check[];
  onEdit: (pick: PickedPrompt) => void;
  onRemove: (pick: PickedPrompt) => void;
};

/** Every prompt selected for this evaluation, a page at a time, to reword or remove. */
export function SelectedPromptsTable(props: SelectedPromptsTableProps) {
  const { picks, titles, checks, onEdit, onRemove } = props;
  const [page, setPage] = useState({ limit: ROWS_PER_PAGE, offset: 0 });

  // Stay on a page that exists when its last prompt is removed
  const lastOffset = Math.max(0, Math.floor((picks.length - 1) / page.limit) * page.limit);
  const shown = useMemo(
    () => ({ limit: page.limit, offset: Math.min(page.offset, lastOffset) }),
    [page, lastOffset]
  );
  const rows = useMemo(() => picks.slice(shown.offset, shown.offset + shown.limit), [picks, shown]);
  const list = useMemo(
    () => ({ titles, checks, onEdit, onRemove }),
    [titles, checks, onEdit, onRemove]
  );

  return (
    <SelectedList.Provider value={list}>
      <DataTable
        rows={rows}
        columns={COLUMNS}
        hideSelection
        withServer
        totalRows={picks.length}
        paginationState={shown}
        onPaginationChange={setPage}
        hideFooter={picks.length <= ROWS_PER_PAGE}
      />
    </SelectedList.Provider>
  );
}

// Read by the cells themselves, so the table's columns never change: a changed column makes the table
// replace its cells, and the keyboard would lose its place at every save
const SelectedList = createContext<Omit<SelectedPromptsTableProps, 'picks'>>({
  titles: {},
  checks: [],
  onEdit: () => {},
  onRemove: () => {},
});

/** The expected answer, and which checks leave the prompt out because it has none. */
function ExpectedAnswer({ pick }: { pick: PickedPrompt }) {
  const { checks } = useContext(SelectedList);
  const leftOut = checksLeftOut(pick, checks);
  const isLeftOutOfAll = leftOut.length === checks.length;
  return (
    <>
      <div className={styles.promptText}>{pick.expectedOutput || '–'}</div>
      {leftOut.length > 0 && (
        <Text as="p" variant="bodySm" color={isLeftOutOfAll ? 'critical' : 'subdued'}>
          {isLeftOutOfAll
            ? "Won't run without an expected answer"
            : `Not used for ${leftOut.join(' and ')}`}
        </Text>
      )}
    </>
  );
}

function Source({ pick }: { pick: PickedPrompt }) {
  return <>{sourceOf(pick, useContext(SelectedList).titles)}</>;
}

function RowButtons({ pick }: { pick: PickedPrompt }) {
  const { onEdit, onRemove } = useContext(SelectedList);
  return (
    <div className="custom-prompt-row-actions">
      <button
        type="button"
        aria-label={`Edit prompt: ${pick.testInput}`}
        onClick={() => onEdit(pick)}
        className="custom-prompt-action-button"
      >
        <Icon source={IconPencil} size={18} />
      </button>
      <button
        type="button"
        aria-label={`Remove prompt: ${pick.testInput}`}
        onClick={() => onRemove(pick)}
        className="custom-prompt-action-button custom-prompt-delete-button"
      >
        <Icon source={IconTrash} size={18} />
      </button>
    </div>
  );
}

const COLUMNS: ColumnDef<PickedPrompt>[] = [
  {
    accessorKey: 'testInput',
    header: 'Prompt',
    enableSorting: false,
    cell: ({ row: { original: pick } }) => (
      <>
        <div className={styles.promptText}>{pick.testInput}</div>
        {pick.edited && (
          <span className={styles.edited}>
            <Tag>Edited</Tag>
          </span>
        )}
      </>
    ),
  },
  {
    accessorKey: 'expectedOutput',
    header: 'Expected answer',
    enableSorting: false,
    cell: ({ row }) => <ExpectedAnswer pick={row.original} />,
  },
  {
    id: 'source',
    header: 'From',
    enableSorting: false,
    cell: ({ row }) => <Source pick={row.original} />,
  },
  {
    id: 'actions',
    header: '',
    enableSorting: false,
    cell: ({ row }) => <RowButtons pick={row.original} />,
  },
];
