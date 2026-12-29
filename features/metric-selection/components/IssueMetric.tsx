'use client';

import { RadioGroup, RadioItem, Text } from 'opub-ui';
import type { MetricGroup } from '../types/metrics';
import { MetricGroups } from './MetricGroups';

type IssueMetricProps = {
  /** Tells this issue's choice from those of the other issues on the page */
  issueId: string;
  groups: MetricGroup[];
  /** The name of the chosen metric; empty until one is chosen */
  chosen: string;
  onChange: (name: string) => void;
};

/** In the playground: which one of the metrics an issue is about. */
export function IssueMetric({ issueId, groups, chosen, onChange }: IssueMetricProps) {
  return (
    <RadioGroup
      name={`issue-${issueId}`}
      title="Issue"
      titleHidden
      required
      value={chosen}
      onChange={(name) => onChange(name)}
    >
      <Text variant="bodyMd" fontWeight="medium" aria-hidden>
        Issue<span className="required-asterisk">*</span>
      </Text>
      <MetricGroups
        groups={groups}
        isChosen={(metric) => metric.name === chosen}
        choice={(metric) => <RadioItem value={metric.name}>{metric.displayName}</RadioItem>}
      />
    </RadioGroup>
  );
}
