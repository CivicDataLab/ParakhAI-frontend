'use client';

import React, { useCallback, useState } from 'react';
import { Button, Spinner, Text } from 'opub-ui';
import type { ChosenLibrary } from '../api/use-chosen-libraries';
import { useFirstPrompts, type FirstPrompts } from '../hooks/use-first-prompts';
import type { PromptSelection } from '../hooks/use-prompt-selection';
import type { Check, LibraryRow, PickedPrompt, PickMethod } from '../types/prompt-selection';
import { describePicks, picksLost } from '../utils/picks';
import { mayDropEdits, mayDropLibrary } from './ask-first';
import { Problem } from './Problem';
import styles from './prompt-selection.module.scss';
import { PromptPickerDialog } from './PromptPickerDialog';

type ChosenLibrariesProps = {
  orgId: string;
  selection: PromptSelection;
  libraries: ChosenLibrary[];
  limit: number;
  checks: Check[];
};

/**
 * The chosen libraries, what is picked from each, and the box to choose their prompts in.
 * Docs: ../architecture.md
 */
export function ChosenLibraries(props: ChosenLibrariesProps) {
  const { orgId, selection, libraries, limit, checks } = props;
  const { picks, tick, take, untick } = selection;

  // A library that was only ticked starts with its first prompts
  const firstPrompts = useFirstPrompts(orgId, selection, limit);

  // The library whose box is open. It is kept here, because removing its last prompt there takes the
  // library off the list, and the box must stay open
  const [open, setOpen] = useState<{ id: string; title: string } | null>(null);
  const openId = open?.id;
  const onTick = useCallback(
    (rows: LibraryRow[]) => openId && tick(openId, rows, limit),
    [openId, tick, limit]
  );
  const onTake = (shown: LibraryRow[], taken: LibraryRow[], method: PickMethod | null) => {
    if (openId && mayDropEdits(picksLost(picks, openId, shown, taken))) {
      take(openId, shown, taken, limit, method);
    }
  };
  const onUntick = useCallback(
    (rowKeys: string[]) => {
      const going = picks.filter((p) => p.datasetId === openId && rowKeys.includes(p.rowKey));
      if (openId && mayDropEdits(going)) untick(openId, rowKeys);
    },
    [openId, picks, untick]
  );
  const close = () => {
    setOpen(null);
    void selection.flush();
  };

  return (
    <>
      {libraries.length > 0 && (
        <section aria-labelledby="chosen-libraries">
          <Text as="h3" id="chosen-libraries" variant="headingMd">
            Chosen libraries
          </Text>
          <ul className={styles.libraries}>
            {libraries.map((chosen) => {
              const picked = picks.filter((pick) => pick.datasetId === chosen.id);
              const name = nameOf(chosen);
              return (
                <LibraryLine
                  key={chosen.id}
                  chosen={chosen}
                  picked={picked}
                  first={firstPrompts[chosen.id]}
                  onChoose={() => setOpen({ id: chosen.id, title: name })}
                  onRemove={() =>
                    mayDropLibrary(picked, name) && selection.removeLibrary(chosen.id)
                  }
                />
              );
            })}
          </ul>
        </section>
      )}

      {open && (
        <PromptPickerDialog
          orgId={orgId}
          library={open}
          picks={picks}
          limit={limit}
          checks={checks}
          onTick={onTick}
          onTake={onTake}
          onUntick={onUntick}
          onClose={close}
        />
      )}
    </>
  );
}

const nameOf = ({ library }: ChosenLibrary) => library?.title || 'Prompt library';

type LibraryLineProps = {
  chosen: ChosenLibrary;
  picked: PickedPrompt[];
  /** How its first prompts are coming along, while nothing is picked from it */
  first?: FirstPrompts;
  onChoose: () => void;
  onRemove: () => void;
};

function LibraryLine({ chosen, picked, first, onChoose, onRemove }: LibraryLineProps) {
  const name = nameOf(chosen);
  const isLoading = picked.length === 0 && !first?.problem;
  return (
    <li className={styles.library} aria-label={name}>
      <div className={styles.libraryName}>
        <Text variant="bodyMd" fontWeight="semibold">
          {name}
        </Text>
      </div>
      <div className={styles.libraryPicked} role="status">
        {isLoading && <Spinner size={16} />}
        <Text variant="bodySm">{isLoading ? 'Loading prompts…' : describePicks(picked)}</Text>
      </div>
      <div className={styles.libraryActions}>
        <Button kind="secondary" size="slim" onClick={onChoose} className="!rounded-[8px]">
          Choose prompts
        </Button>
        <Button
          kind="tertiary"
          size="slim"
          variant="critical"
          aria-label={`Remove ${name}`}
          onClick={onRemove}
        >
          Remove
        </Button>
      </div>

      {chosen.state === 'failed' && (
        <div className={styles.libraryNote}>
          <Problem onRetry={chosen.retry}>
            This library&apos;s name couldn&apos;t be loaded.
          </Problem>
        </div>
      )}
      {first?.problem && (
        <div className={styles.libraryNote}>
          <Problem onRetry={first.retry}>
            {first.problem}{' '}
            {first.retry
              ? 'Try again, or remove it to run the evaluation.'
              : 'Remove it to run the evaluation.'}
          </Problem>
        </div>
      )}
    </li>
  );
}
