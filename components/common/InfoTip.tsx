'use client';

import React, { useState } from 'react';
import { IconInfoCircle } from '@tabler/icons-react';
import { Icon, Tooltip } from 'opub-ui';
import styles from './info-tip.module.scss';

type InfoTipProps = {
  /** What the icon is about, for people who can't see what it stands beside */
  label: string;
  content: string;
};

/**
 * An icon that explains what it stands beside. The words show when it is pointed at or reached with the
 * keyboard, and when it is pressed, for touch screens.
 */
export function InfoTip({ label, content }: InfoTipProps) {
  const [isOpen, setIsOpen] = useState(false);

  // A tooltip closes when its icon is pressed, unless the press is taken here
  const open = (event: React.MouseEvent) => {
    event.preventDefault();
    setIsOpen(true);
  };

  return (
    <Tooltip solo delayDuration={200} open={isOpen} onOpenChange={setIsOpen} content={content}>
      <button type="button" className={styles.info} aria-label={label} onClick={open}>
        <Icon source={IconInfoCircle} size={16} color="subdued" />
      </button>
    </Tooltip>
  );
}
