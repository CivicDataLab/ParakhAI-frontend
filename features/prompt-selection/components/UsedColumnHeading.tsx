'use client';

import React, { useCallback, useState } from 'react';
import { InfoTip } from '@/components/common/InfoTip';
import styles from './prompt-selection.module.scss';

type UsedColumnHeadingProps = {
  name: string;
  /** Every column the evaluation uses, this one among them */
  used: string[];
};

/** The heading of a column the evaluation uses, with an icon that says only those are used. */
export function UsedColumnHeading({ name, used }: UsedColumnHeadingProps) {
  // The table repeats a heading as the title of its column's filter, where the name is enough
  const [isInTable, setIsInTable] = useState(false);
  const findPlace = useCallback(
    (heading: HTMLElement | null) => setIsInTable(Boolean(heading?.closest('th'))),
    []
  );

  const columns = `${used.join(' and ')} ${used.length > 1 ? 'columns are' : 'column is'}`;
  return (
    <span ref={findPlace} className={styles.usedHeading}>
      {name}
      {isInTable && (
        <InfoTip
          label={`About the ${name} column`}
          content={`Only the ${columns} used for the evaluation.`}
        />
      )}
    </span>
  );
}
