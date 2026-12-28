'use client';

import React, { useState } from 'react';
import { Button, Dialog, Icon, Sheet, Text, TextField } from 'opub-ui';
import { Icons } from '@/components/icons';
import type { PickedPrompt } from '../types/prompt-selection';
import { isBlank } from '../utils/blank';
import styles from './prompt-selection.module.scss';

const PRIMARY = '!rounded-[8px] !border-none !bg-primaryPurple2 !text-white hover:!bg-[#6849EE]';

type Words = { testInput: string; expectedOutput: string };
type FormProps = { onSubmit: (words: Words) => void; onClose: () => void };

/** The words in a form, and why they can't be used yet. A prompt is needed, an answer is not. */
function usePromptForm(start: Words, { onSubmit, onClose }: FormProps) {
  const [words, setWords] = useState(start);
  const [error, setError] = useState<string>();

  const submit = () => {
    if (isBlank(words.testInput)) {
      setError('Write a prompt');
      return;
    }
    onSubmit({
      testInput: words.testInput.trim(),
      expectedOutput: words.expectedOutput.trim(),
    });
    onClose();
  };
  const change = (changed: Partial<Words>) => {
    setWords((now) => ({ ...now, ...changed }));
    setError(undefined);
  };
  return { words, error, change, submit };
}

function PromptFields({ words, error, change }: ReturnType<typeof usePromptForm>) {
  return (
    <div className={styles.fields}>
      <TextField
        name="testInput"
        label="Prompt"
        requiredIndicator
        multiline={4}
        maxHeight={240}
        value={words.testInput}
        onChange={(testInput) => change({ testInput })}
        error={error}
      />
      <TextField
        name="expectedOutput"
        label="Expected answer (optional)"
        multiline={4}
        maxHeight={240}
        value={words.expectedOutput}
        onChange={(expectedOutput) => change({ expectedOutput })}
      />
    </div>
  );
}

/** Write a prompt of one's own. Shown only while it is open, so it always starts empty. */
export function AddPromptDialog(props: FormProps) {
  const form = usePromptForm({ testInput: '', expectedOutput: '' }, props);
  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <Dialog.Content title="Add your own prompt">
        <PromptFields {...form} />
        <div className={styles.formButtons}>
          <Button kind="secondary" onClick={props.onClose} className="!rounded-[8px]">
            Cancel
          </Button>
          <Button kind="primary" onClick={form.submit} className={PRIMARY}>
            Add prompt
          </Button>
        </div>
      </Dialog.Content>
    </Dialog>
  );
}

/** Reword a selected prompt. This changes the evaluation's copy, never the library. */
export function EditPromptSheet({ pick, ...props }: FormProps & { pick: PickedPrompt }) {
  const { testInput, expectedOutput } = pick;
  const form = usePromptForm({ testInput, expectedOutput: expectedOutput ?? '' }, props);
  return (
    <Sheet open onOpenChange={(open) => !open && props.onClose()}>
      <Sheet.Content side="right" size="wide" className={styles.sheet}>
        <div className={styles.sheetHeader}>
          <Text as="h2" variant="headingLg">
            Edit prompt
          </Text>
          <Button kind="tertiary" onClick={props.onClose} aria-label="Close">
            <Icon source={Icons.cross} size={20} color="default" />
          </Button>
        </div>
        <div className={styles.sheetBody}>
          <PromptFields {...form} />
        </div>
        <div className={styles.sheetFooter}>
          <Button kind="secondary" onClick={props.onClose} className="!rounded-[8px]">
            Cancel
          </Button>
          <Button kind="primary" onClick={form.submit} className={PRIMARY}>
            Save
          </Button>
        </div>
      </Sheet.Content>
    </Sheet>
  );
}
