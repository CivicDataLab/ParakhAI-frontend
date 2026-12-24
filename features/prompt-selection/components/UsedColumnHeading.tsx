'use client';

import React, { useCallback, useState } from 'react';
import { IconInfoCircle } from '@tabler/icons-react';
import { Icon, Tooltip } from 'opub-ui';
import styles from './prompt-selection.module.scss';

type UsedColumnHeadingProps = {
  name: string;
  /** Every column the evaluation uses, this one among them */
  used: string[];
};

/**
 * The heading of a column the evaluation uses, with an icon that says only those are used. The words show
 * when the icon is pointed at or reached with the keyboard, and when it is pressed, for touch screens.
 */
export function UsedColumnHeading({ name, used }: UsedColumnHeadingProps) {
  const [isOpen, setIsOpen] = useState(false);

  // The table repeats a heading as the title of its column's filter, where the name is enough
  const [isInTable, setIsInTable] = useState(false);
  const findPlace = useCallback(
    (heading: HTMLElement | null) => setIsInTable(Boolean(heading?.closest('th'))),
    []
  );

  // A tooltip closes when its icon is pressed, unless the press is taken here
  const open = (event: React.MouseEvent) => {
    event.preventDefault();
    setIsOpen(true);
  };

  const columns = `${used.join(' and ')} ${used.length > 1 ? 'columns are' : 'column is'}`;
  return (
    <span ref={findPlace} className={styles.usedHeading}>
      {name}
      {isInTable && (
        <Tooltip
          solo
          delayDuration={200}
          open={isOpen}
          onOpenChange={setIsOpen}
          content={`Only the ${columns} used for the evaluation.`}
        >
          <button
            type="button"
            className={styles.info}
            aria-label={`About the ${name} column`}
            onClick={open}
          >
            <Icon source={IconInfoCircle} size={16} color="subdued" />
          </button>
        </Tooltip>
      )}
    </span>
  );
}
