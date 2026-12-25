'use client';

import { Spinner, Text } from 'opub-ui';
import type { MetricGroup, MetricsLoadState } from '../types/metrics';
import styles from './metric-selection.module.scss';
import { MetricMenu } from './MetricMenu';
import { MetricsNotLoaded } from './MetricsNotLoaded';

type BulkMetricsProps = {
  groups: MetricGroup[];
  loadState: MetricsLoadState;
  /** The names of the chosen metrics */
  chosen: string[];
  onChange: (chosen: string[]) => void;
  onRetry?: () => void;
  problem?: string;
};

/** The metrics part of the bulk evaluation page: the menu, or what stands there until it can be shown. */
export function BulkMetrics({ loadState, onRetry, ...menu }: BulkMetricsProps) {
  if (loadState === 'waiting') return null;
  if (loadState === 'failed') return <MetricsNotLoaded onRetry={onRetry} />;
  if (loadState === 'loading') {
    return (
      <div className={styles.loading}>
        <Spinner />
        <Text variant="bodySm" color="subdued">
          Loading metrics…
        </Text>
      </div>
    );
  }
  if (menu.groups.length === 0) {
    return <Text variant="bodyMd">There are no metrics for this type of model yet.</Text>;
  }
  return <MetricMenu {...menu} />;
}
