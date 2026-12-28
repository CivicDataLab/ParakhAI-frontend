'use client';

import React from 'react';
import { Text } from 'opub-ui';
import { InfoTip } from '@/components/common/InfoTip';
import type { Metric, MetricGroup } from '../types/metrics';
import styles from './metric-selection.module.scss';

type MetricGroupsProps = {
  groups: MetricGroup[];
  isChosen: (metric: Metric) => boolean;
  /** The checkbox or radio button of a metric, with its name */
  choice: (metric: Metric) => React.ReactNode;
  /** What stands beside a group's name */
  action?: (group: MetricGroup) => React.ReactNode;
};

/** Every metric in sight at once, under the name of its module, each with a tooltip that says what it checks. */
export function MetricGroups({ groups, isChosen, choice, action }: MetricGroupsProps) {
  return (
    <div className={styles.groups}>
      {groups.map((group) => (
        <div key={group.name} role="group" aria-label={group.displayName} className={styles.group}>
          <div className={styles.groupName}>
            <Text variant="bodyMd" fontWeight="semibold">
              {group.displayName}
            </Text>
            {action?.(group)}
          </div>
          <div className={styles.metrics}>
            {group.metrics.map((metric) => (
              <div
                key={metric.name}
                className={`${styles.metric} ${isChosen(metric) ? styles.chosen : ''}`}
              >
                {choice(metric)}
                {metric.description && (
                  <InfoTip label={`About ${metric.displayName}`} content={metric.description} />
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
