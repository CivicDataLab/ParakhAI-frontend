/**
 * The metrics to choose from, and the ones chosen.
 *
 * What a person chooses is metrics. A module counts as chosen when one of its metrics is, so there is
 * never a module without a metric, or a metric whose module isn't chosen.
 */
import { toTitleCase } from '@/utils';
import type { MetricsByModelType } from '../api/metrics-query';
import type { ChosenMetric, MetricGroup } from '../types/metrics';

const readable = (name: string) => toTitleCase(name.replace(/_/g, ' '));

/** The server's answer as groups to show. A module without metrics offers nothing, so it's left out. */
export function readGroups(answer: MetricsByModelType | null | undefined): MetricGroup[] {
  return (answer?.metricsByModelType ?? [])
    .map((module) => ({
      name: module.name,
      displayName: module.displayName || readable(module.name),
      metrics: (module.metrics ?? []).map((metric) => ({
        name: metric.name,
        displayName: metric.displayName || readable(metric.name),
        description: metric.description || '',
        mandatoryInputs: metric.mandatoryInputs ?? [],
      })),
    }))
    .filter((group) => group.metrics.length > 0);
}

/** The metrics with these names, by module. Names the groups don't offer are left out. */
export function chooseMetrics(
  groups: MetricGroup[],
  names: string[]
): Record<string, ChosenMetric[]> {
  const chosen: Record<string, ChosenMetric[]> = {};
  for (const group of groups) {
    const metrics = group.metrics.filter((metric) => names.includes(metric.name));
    if (metrics.length === 0) continue;
    chosen[group.name] = metrics.map(({ name, displayName, mandatoryInputs }) => ({
      value: name,
      label: displayName,
      mandatoryInputs,
    }));
  }
  return chosen;
}

export const chosenNames = (chosen: Record<string, ChosenMetric[]>): string[] =>
  Object.values(chosen).flatMap((metrics) => metrics.map((metric) => metric.value));

/** The groups without these metrics, and without a group that has none left. */
export const withoutMetrics = (groups: MetricGroup[], names: string[]): MetricGroup[] =>
  groups
    .map((group) => ({
      ...group,
      metrics: group.metrics.filter((metric) => !names.includes(metric.name)),
    }))
    .filter((group) => group.metrics.length > 0);
