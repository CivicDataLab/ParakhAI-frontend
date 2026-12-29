'use client';

import { Button, Text } from 'opub-ui';
import styles from './metric-selection.module.scss';

type MetricsNotLoadedProps = {
  /** Loads them again. Left out where the page itself says what to do */
  onRetry?: () => void;
};

/** Shown in place of the metrics when they couldn't be loaded. */
export function MetricsNotLoaded({ onRetry }: MetricsNotLoadedProps) {
  return (
    <div className={styles.notLoaded} role="alert">
      <Text variant="bodyMd">The metrics couldn&apos;t be loaded.</Text>
      {onRetry && (
        <Button kind="secondary" size="slim" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
