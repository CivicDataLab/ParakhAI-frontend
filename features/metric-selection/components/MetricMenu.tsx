'use client';

import { Button, Checkbox, Text } from 'opub-ui';
import type { MetricGroup } from '../types/metrics';
import styles from './metric-selection.module.scss';
import { MetricGroups } from './MetricGroups';

type MetricMenuProps = {
  groups: MetricGroup[];
  /** The names of the chosen metrics */
  chosen: string[];
  onChange: (chosen: string[]) => void;
  /** Why the evaluation can't run with this choice */
  problem?: string;
};

const namesIn = (group: MetricGroup) => group.metrics.map((metric) => metric.name);

/**
 * The metrics of a bulk evaluation. Nothing is chosen for a person: one press adds or removes a metric,
 * and a module's metrics, or all of them, can be chosen or cleared together.
 */
export function MetricMenu({ groups, chosen, onChange, problem }: MetricMenuProps) {
  const all = groups.flatMap(namesIn);
  const add = (names: string[]) =>
    onChange(all.filter((name) => chosen.includes(name) || names.includes(name)));
  const remove = (names: string[]) => onChange(chosen.filter((name) => !names.includes(name)));
  const hasAll = (names: string[]) => names.every((name) => chosen.includes(name));

  const button = (text: string, label: string, onClick: () => void) => (
    <Button
      kind="tertiary"
      variant="interactive"
      size="slim"
      accessibilityLabel={label}
      onClick={onClick}
    >
      {text}
    </Button>
  );

  return (
    <section aria-label="Metrics">
      <div className={styles.header}>
        <Text variant="bodyMd" fontWeight="medium">
          Metrics<span className="required-asterisk">*</span>
        </Text>
        <div className={styles.headerActions}>
          <Text variant="bodySm" color="subdued" aria-live="polite">
            {`${chosen.length} of ${all.length} selected`}
          </Text>
          {!hasAll(all) && button('Select all', 'Select all metrics', () => add(all))}
          {chosen.length > 0 && button('Clear', 'Clear all metrics', () => remove(all))}
        </div>
      </div>
      {problem && (
        <Text variant="bodySm" color="critical" role="alert">
          {problem}
        </Text>
      )}
      <MetricGroups
        groups={groups}
        isChosen={(metric) => chosen.includes(metric.name)}
        action={(group) => {
          const names = namesIn(group);
          if (names.length < 2) return null;
          return hasAll(names)
            ? button('Clear', `Clear ${group.displayName}`, () => remove(names))
            : button('Select all', `Select all of ${group.displayName}`, () => add(names));
        }}
        choice={(metric) => (
          <Checkbox
            name={metric.name}
            checked={chosen.includes(metric.name)}
            onChange={(isTicked) => (isTicked ? add([metric.name]) : remove([metric.name]))}
          >
            {metric.displayName}
          </Checkbox>
        )}
      />
    </section>
  );
}
