'use client';

import React, { createContext, useContext, useMemo, useState } from 'react';
import { IconPencil, IconTrash } from '@tabler/icons-react';
import type { ColumnDef } from '@tanstack/react-table';
import { DataTable, Icon, Tag, Text } from 'opub-ui';
import EditPromptRowSheet from '@/app/[locale]/dashboard/ai-maker/[orgId]/evaluations/components/EditPromptRowSheet';
import type { SelectOption } from '@/app/[locale]/dashboard/ai-maker/[orgId]/evaluations/components/types';
import type { NeededColumns, PickedPrompt } from '../types/prompt-selection';
import { hasMissingValue } from '../utils/picks';
import styles from './prompt-selection.module.scss';

const ROWS_PER_PAGE = 10;

type PickedPromptsTableProps = {
  picks: PickedPrompt[];
  /** Library names by id; shown only when prompts come from more than one */
  titles: Record<string, string>;
  needs: NeededColumns;
  checkOptions: SelectOption[];
  onEdit: (pick: PickedPrompt, words: { testInput: string; expectedOutput: string | null }) => void;
  onRemove: (pick: PickedPrompt) => void;
};

/** The prompts picked for this evaluation. Editing one changes the evaluation's copy, not the library. */
export function PickedPromptsTable(props: PickedPromptsTableProps) {
  const { picks, titles, needs, checkOptions, onEdit, onRemove } = props;
  const [page, setPage] = useState({ limit: ROWS_PER_PAGE, offset: 0 });
  const [editing, setEditing] = useState<PickedPrompt | null>(null);

  // Stay on a page that exists when its last prompt is removed
  const lastOffset = Math.max(0, Math.floor((picks.length - 1) / page.limit) * page.limit);
  const shown = useMemo(
    () => ({ limit: page.limit, offset: Math.min(page.offset, lastOffset) }),
    [page, lastOffset]
  );
  const rows = useMemo(() => picks.slice(shown.offset, shown.offset + shown.limit), [picks, shown]);

  const list = useMemo(
    () => ({ titles, needs, onOpen: setEditing, onRemove }),
    [titles, needs, onRemove]
  );
  const isMixed = picks.some((pick) => pick.datasetId !== picks[0].datasetId);

  // The sheet edits a row of the "add your own prompts" table; it must stay the same object while open
  const sheetRow = useMemo(
    () =>
      editing && {
        id: editing.rowKey,
        input: editing.testInput,
        expectedOutput: editing.expectedOutput ?? '',
        category: '',
        riskType: '',
        selected: true,
      },
    [editing]
  );

  return (
    <div className={styles.pickedTable}>
      <Text as="h3" variant="headingSm">
        Picked prompts
      </Text>
      <PickedList.Provider value={list}>
        <DataTable
          rows={rows}
          columns={isMixed ? COLUMNS_WITH_LIBRARY : COLUMNS}
          hideSelection
          withServer
          totalRows={picks.length}
          paginationState={shown}
          onPaginationChange={setPage}
          hideFooter={picks.length <= ROWS_PER_PAGE}
        />
      </PickedList.Provider>
      <EditPromptRowSheet
        row={sheetRow}
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        categoryOptions={checkOptions}
        onSubmit={(_id, { input, expectedOutput }) =>
          editing && onEdit(editing, { testInput: input, expectedOutput })
        }
      />
    </div>
  );
}

type List = Pick<PickedPromptsTableProps, 'titles' | 'needs' | 'onRemove'> & {
  onOpen: (pick: PickedPrompt) => void;
};

// Read by the cells themselves, so the table's columns never change: a changed column makes the table
// replace its cells, and the keyboard would lose its place at every save
const PickedList = createContext<List>({
  titles: {},
  needs: {},
  onOpen: () => {},
  onRemove: () => {},
});

function ExpectedAnswer({ pick }: { pick: PickedPrompt }) {
  const { needs } = useContext(PickedList);
  if (hasMissingValue(pick, needs)) {
    return (
      <Text variant="bodySm" color="critical">
        Needs an expected answer
      </Text>
    );
  }
  return <div className={styles.promptText}>{pick.expectedOutput || '–'}</div>;
}

function LibraryName({ id }: { id: string }) {
  return <>{useContext(PickedList).titles[id] ?? 'Prompt library'}</>;
}

function RowButtons({ pick }: { pick: PickedPrompt }) {
  const { onOpen, onRemove } = useContext(PickedList);
  return (
    <div className="custom-prompt-row-actions">
      <button
        type="button"
        aria-label={`Edit prompt: ${pick.testInput}`}
        onClick={() => onOpen(pick)}
        className="custom-prompt-action-button"
      >
        <Icon source={IconPencil} size={18} />
      </button>
      <button
        type="button"
        aria-label={`Unpick prompt: ${pick.testInput}`}
        onClick={() => onRemove(pick)}
        className="custom-prompt-action-button custom-prompt-delete-button"
      >
        <Icon source={IconTrash} size={18} />
      </button>
    </div>
  );
}

const PROMPT: ColumnDef<PickedPrompt> = {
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
};
const ANSWER: ColumnDef<PickedPrompt> = {
  accessorKey: 'expectedOutput',
  header: 'Expected answer',
  enableSorting: false,
  cell: ({ row }) => <ExpectedAnswer pick={row.original} />,
};
const LIBRARY: ColumnDef<PickedPrompt> = {
  id: 'library',
  header: 'Library',
  enableSorting: false,
  cell: ({ row }) => <LibraryName id={row.original.datasetId} />,
};
const BUTTONS: ColumnDef<PickedPrompt> = {
  id: 'actions',
  header: '',
  enableSorting: false,
  cell: ({ row }) => <RowButtons pick={row.original} />,
};
const COLUMNS = [PROMPT, ANSWER, BUTTONS];
const COLUMNS_WITH_LIBRARY = [PROMPT, ANSWER, LIBRARY, BUTTONS];
