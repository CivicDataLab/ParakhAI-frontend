'use client';

import React, { useState } from 'react';
import { Button, Select, TextField } from 'opub-ui';
import type { PickMethod } from '../types/prompt-selection';
import styles from './prompt-selection.module.scss';

const USUAL_COUNT = 20;
const METHODS: Array<{ value: PickMethod; label: string }> = [
  { value: 'FIRST', label: 'First' },
  { value: 'LAST', label: 'Last' },
  { value: 'RANDOM', label: 'Random' },
];

type TakePromptsProps = {
  /** The most that can be selected, counting those that already are */
  most: number;
  onTake: (method: PickMethod, count: number) => void;
};

/** Select the first, last or random so many prompts. */
export function TakePrompts({ most, onTake }: TakePromptsProps) {
  const [method, setMethod] = useState<PickMethod>('FIRST');
  const [typed, setTyped] = useState<string | null>(null);

  const shown = typed ?? String(Math.min(USUAL_COUNT, most));
  const count = Number(shown);
  const isAllowed = Number.isInteger(count) && count >= 1 && count <= most;

  const take = () => {
    if (!isAllowed) return;
    onTake(method, count);
    setTyped(null);
  };

  return (
    // Not a form: the arrows beside the number would submit it
    <div className={styles.take}>
      <div className={styles.takeMethod}>
        <Select
          name="takeMethod"
          label="Take"
          value={method}
          options={METHODS}
          onChange={(value) => setMethod(value as PickMethod)}
        />
      </div>
      <div className={styles.takeCount}>
        <TextField
          name="takeCount"
          label={`How many (up to ${most})`}
          type="number"
          min={1}
          max={most}
          value={shown}
          disabled={most === 0}
          error={typed !== null && !isAllowed}
          onChange={setTyped}
          onEnter={take}
        />
      </div>
      <Button kind="secondary" disabled={!isAllowed} onClick={take} className="!rounded-[8px]">
        Select
      </Button>
    </div>
  );
}
