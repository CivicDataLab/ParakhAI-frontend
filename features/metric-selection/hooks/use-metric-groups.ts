import { useCallback, useRef, useState } from 'react';
import { useGraphQL } from '@/lib/graphql-client';
import { METRICS_BY_MODEL_TYPE_QUERY, type MetricsByModelType } from '../api/metrics-query';
import type { MetricGroup, MetricsLoadState } from '../types/metrics';
import { readGroups } from '../utils/metric-groups';

/**
 * The metrics on offer for a type of model, and whether they could be loaded.
 *
 * `load` gives back the groups, or null when they couldn't be loaded or a later load took its place. It
 * never makes any up: a metric the server doesn't know would only fail later, when the evaluation runs.
 */
export function useMetricGroups(orgId: string) {
  const { request } = useGraphQL();
  const [groups, setGroups] = useState<MetricGroup[]>([]);
  const [loadState, setLoadState] = useState<MetricsLoadState>('waiting');
  const lastAsked = useRef(0);

  const load = useCallback(
    async (modelType: string, domain: string): Promise<MetricGroup[] | null> => {
      lastAsked.current += 1;
      const asked = lastAsked.current;
      setLoadState('loading');
      try {
        const answer = await request<MetricsByModelType>(
          METRICS_BY_MODEL_TYPE_QUERY,
          { modelType, domain },
          { organization: orgId }
        );
        if (asked !== lastAsked.current) return null;
        const loaded = readGroups(answer);
        setGroups(loaded);
        setLoadState('ready');
        return loaded;
      } catch (error) {
        console.error('Error loading the metrics:', error);
        if (asked === lastAsked.current) setLoadState('failed');
        return null;
      }
    },
    [orgId, request]
  );

  return { groups, loadState, load };
}
