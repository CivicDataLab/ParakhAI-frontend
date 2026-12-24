'use client';

import React, { useCallback, useState } from 'react';
import { IconDownload } from '@tabler/icons-react';
import { Button, Icon, Text } from 'opub-ui';
import type { PromptSelection } from '../hooks/use-prompt-selection';
import type { Check, PickedPrompt } from '../types/prompt-selection';
import { saveAsFile } from '../utils/save-as-file';
import { selectedPromptsCsv } from '../utils/selected-prompts-csv';
import { mayDropEdits } from './ask-first';
import { Problem } from './Problem';
import styles from './prompt-selection.module.scss';
import { AddPromptDialog, EditPromptSheet } from './PromptForms';
import { SelectedPromptsTable } from './SelectedPromptsTable';
import { SelectionSummary } from './SelectionSummary';

const SAVE_NOTES = { saved: 'Saved', unsaved: 'Not saved yet', saving: 'Saving…', failed: '' };

type SelectedPromptsProps = {
  selection: PromptSelection;
  /** Library names by id */
  titles: Record<string, string>;
  limit: number;
  checks: Check[];
  /** Why the prompts can't run, in words for the person */
  problem: string | null;
};

/**
 * Every prompt the evaluation will run, from libraries and the person's own.
 * Docs: ../architecture.md
 */
export function SelectedPrompts(props: SelectedPromptsProps) {
  const { selection, titles, limit, checks, problem } = props;
  const { picks, saveState, untick } = selection;
  const [isAdding, setIsAdding] = useState(false);
  const [editing, setEditing] = useState<PickedPrompt | null>(null);

  const remove = useCallback(
    (pick: PickedPrompt) => mayDropEdits([pick]) && untick(pick.datasetId, [pick.rowKey]),
    [untick]
  );
  const download = () =>
    saveAsFile('selected-prompts.csv', selectedPromptsCsv(picks, titles), 'text/csv');

  return (
    <section aria-labelledby="selected-prompts">
      <div className={styles.header}>
        <Text as="h3" id="selected-prompts" variant="headingMd">
          Selected prompts
        </Text>
        <div className={styles.headerButtons}>
          <Text variant="bodySm" color="subdued" role="status">
            {SAVE_NOTES[saveState]}
          </Text>
          <Button
            kind="secondary"
            disabled={picks.length >= limit}
            onClick={() => setIsAdding(true)}
            className="!rounded-[8px]"
          >
            Add your own prompt
          </Button>
        </div>
      </div>

      <div className={styles.aboveTable}>
        <SelectionSummary picks={picks} limit={limit} checks={checks} />
        {picks.length > 0 && (
          <Button
            kind="secondary"
            size="slim"
            icon={<Icon source={IconDownload} size={16} color="highlight" />}
            onClick={download}
            className={`${styles.download} !rounded-[8px]`}
          >
            Download CSV
          </Button>
        )}
      </div>

      {saveState === 'failed' && (
        <Problem onRetry={() => void selection.flush()}>{selection.saveError}</Problem>
      )}
      {problem && <Problem>{problem}</Problem>}

      {picks.length > 0 && (
        <div className={styles.selectedTable}>
          <SelectedPromptsTable
            picks={picks}
            titles={titles}
            checks={checks}
            onEdit={setEditing}
            onRemove={remove}
          />
        </div>
      )}

      {isAdding && (
        <AddPromptDialog onSubmit={selection.addOwn} onClose={() => setIsAdding(false)} />
      )}
      {editing && (
        <EditPromptSheet
          pick={editing}
          onSubmit={(words) => selection.edit(editing.datasetId, editing.rowKey, words)}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}
