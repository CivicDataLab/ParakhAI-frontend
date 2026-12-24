'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { Button, Spinner, Text } from 'opub-ui';
import type { SelectOption } from '@/app/[locale]/dashboard/ai-maker/[orgId]/evaluations/components/types';
import type { ChosenLibrary } from '../api/use-chosen-libraries';
import type { PromptSelection } from '../hooks/use-prompt-selection';
import type { LibraryRow, NeededColumns, PickedPrompt } from '../types/prompt-selection';
import { canPickFrom, hasNoPrompts, missingColumns, promptCount } from '../utils/library-files';
import { columnLabel, describeLibraryRun } from '../utils/picks';
import { PickedPromptsTable } from './PickedPromptsTable';
import { Problem } from './Problem';
import styles from './prompt-selection.module.scss';
import { PromptPickerDialog } from './PromptPickerDialog';

const SAVE_NOTES = { saved: 'Saved', unsaved: 'Not saved yet', saving: 'Saving…', failed: '' };

type ChosenLibrariesProps = {
  orgId: string;
  selection: PromptSelection;
  libraries: ChosenLibrary[];
  limit: number;
  needs: NeededColumns;
  checkOptions: SelectOption[];
  /** Why the choice can't run, in words for the person */
  problem: string | null;
};

/**
 * The chosen libraries, what will run from each, and the prompts picked from them.
 * Docs: ../architecture.md
 */
export function ChosenLibraries(props: ChosenLibrariesProps) {
  const { orgId, selection, libraries, limit, needs, checkOptions, problem } = props;
  const { picks, tick, untick, edit } = selection;
  const [pickingFrom, setPickingFrom] = useState<string | null>(null);

  // What each library will run, and its name
  const runs = describeLibraryRun(
    libraries.map(({ id, library }) => ({ id, promptCount: library && promptCount(library) })),
    picks,
    limit
  );
  const titles = useMemo(
    () => Object.fromEntries(libraries.map(({ id, library }) => [id, nameOf(library)])),
    [libraries]
  );

  const picking = libraries.find(({ id }) => id === pickingFrom)?.library;
  const onTick = useCallback(
    (rows: LibraryRow[]) => pickingFrom && tick(pickingFrom, rows, limit),
    [pickingFrom, tick, limit]
  );
  // Words someone wrote are only thrown away after asking
  const askAndUntick = useCallback(
    (libraryId: string, rowKeys: string[]) => {
      const reworded = picks.filter(
        (pick) => pick.edited && pick.datasetId === libraryId && rowKeys.includes(pick.rowKey)
      );
      if (mayDropEdits(reworded.length)) untick(libraryId, rowKeys);
    },
    [picks, untick]
  );
  const onUntick = useCallback(
    (rowKeys: string[]) => pickingFrom && askAndUntick(pickingFrom, rowKeys),
    [pickingFrom, askAndUntick]
  );
  const closePicker = () => {
    setPickingFrom(null);
    void selection.flush();
  };

  if (selection.loadState === 'loading') return <Spinner />;
  if (selection.loadState === 'failed') {
    return (
      <Problem onRetry={selection.retryLoad}>
        The libraries and prompts saved for this evaluation couldn&apos;t be loaded.
      </Problem>
    );
  }
  const failedSave = selection.saveState === 'failed' && (
    <Problem onRetry={() => void selection.flush()}>{selection.saveError}</Problem>
  );
  if (libraries.length === 0) return failedSave || null;

  return (
    <section aria-labelledby="chosen-libraries">
      <div className={styles.header}>
        <Text as="h3" id="chosen-libraries" variant="headingMd">
          Chosen libraries
        </Text>
        <Text variant="bodySm" color="subdued" role="status">
          {SAVE_NOTES[selection.saveState]}
        </Text>
      </div>

      <ul className={styles.libraries}>
        {libraries.map((chosen) => (
          <LibraryLine
            key={chosen.id}
            chosen={chosen}
            run={runs[chosen.id]}
            picked={picks.filter((pick) => pick.datasetId === chosen.id).length}
            needs={needs}
            onChoose={() => setPickingFrom(chosen.id)}
            onClear={() => selection.clearPicks(chosen.id)}
            onRemove={() => selection.removeLibrary(chosen.id)}
          />
        ))}
      </ul>

      {failedSave}

      {problem && <Problem>{problem}</Problem>}

      {picks.length > 0 && (
        <PickedPromptsTable
          picks={picks}
          titles={titles}
          needs={needs}
          checkOptions={checkOptions}
          onEdit={(pick: PickedPrompt, words) => edit(pick.datasetId, pick.rowKey, words)}
          onRemove={(pick: PickedPrompt) => askAndUntick(pick.datasetId, [pick.rowKey])}
        />
      )}

      {picking && (
        <PromptPickerDialog
          orgId={orgId}
          library={picking}
          picks={picks}
          limit={limit}
          onTick={onTick}
          onUntick={onUntick}
          onClose={closePicker}
        />
      )}
    </section>
  );
}

const nameOf = (library: ChosenLibrary['library']) => library?.title || 'Prompt library';

/** Ask before throwing away prompts someone picked, and maybe edited. */
export const mayDropPicks = (picked: number, name: string) =>
  picked === 0 ||
  window.confirm(
    `${picked === 1 ? 'The prompt' : `The ${picked} prompts`} you picked from ${name} will be dropped. Continue?`
  );

const mayDropEdits = (reworded: number) =>
  reworded === 0 ||
  window.confirm(
    `Your changes to ${reworded === 1 ? 'this prompt' : `${reworded} prompts`} will be lost. Continue?`
  );

type LibraryLineProps = {
  chosen: ChosenLibrary;
  run: string;
  picked: number;
  needs: NeededColumns;
  onChoose: () => void;
  onClear: () => void;
  onRemove: () => void;
};

function LibraryLine(props: LibraryLineProps) {
  const { chosen, run, picked, needs, onChoose, onClear, onRemove } = props;
  const { library, state, retry } = chosen;
  const name = nameOf(library);
  const isPickable = library && canPickFrom(library);
  // Picked prompts carry their own answers, so only an untouched library can lack a column
  const isUntouched = library && picked === 0;
  const cannotRun = isUntouched && hasNoPrompts(library);
  const missing = isUntouched && !cannotRun ? missingColumns(library, needs) : [];

  return (
    <li className={styles.library} aria-label={name}>
      <div className={styles.libraryName}>
        <Text variant="bodyMd" fontWeight="semibold">
          {name}
        </Text>
      </div>
      <div className={styles.libraryRun}>
        <Text variant="bodySm">{run}</Text>
      </div>
      <div className={styles.libraryActions}>
        {state === 'loading' && <Spinner size={16} />}
        {isPickable && (
          <Button kind="secondary" size="slim" onClick={onChoose} className="!rounded-[8px]">
            {picked > 0 ? 'Change prompts' : 'Choose prompts'}
          </Button>
        )}
        {picked > 0 && (
          <Button
            kind="tertiary"
            size="slim"
            onClick={() => mayDropPicks(picked, name) && onClear()}
          >
            Use the first prompts instead
          </Button>
        )}
        <Button
          kind="tertiary"
          size="slim"
          variant="critical"
          aria-label={`Remove ${name}`}
          onClick={() => mayDropPicks(picked, name) && onRemove()}
        >
          Remove
        </Button>
      </div>

      {state === 'failed' && (
        <div className={styles.libraryNote}>
          <Problem onRetry={retry}>
            This library&apos;s details couldn&apos;t be loaded.
            {picked === 0 && ' Try again, or remove it to run the evaluation.'}
          </Problem>
        </div>
      )}
      {cannotRun && (
        <Text variant="bodySm" color="critical" className={styles.libraryNote}>
          This library has no prompts that can run. Remove it to run the evaluation.
        </Text>
      )}
      {library && !isPickable && !cannotRun && (
        <Text variant="bodySm" color="subdued" className={styles.libraryNote}>
          This library&apos;s prompts can&apos;t be listed one by one.
        </Text>
      )}
      {missing.map(({ column, checks }) => (
        <Text key={column} variant="bodySm" color="critical" className={styles.libraryNote}>
          This library has no {columnLabel(column)}s, which {checks.join(' and ')}{' '}
          {checks.length === 1 ? 'needs' : 'need'}.{' '}
          {isPickable && column === 'expected_output'
            ? 'Choose prompts and add their answers, or remove the library.'
            : 'Remove the library or that check.'}
        </Text>
      ))}
    </li>
  );
}
