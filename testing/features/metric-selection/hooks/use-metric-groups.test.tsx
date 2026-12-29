import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMetricGroups } from '@/features/metric-selection/hooks/use-metric-groups';
import { ANSWER, GROUPS } from '../samples';

const request = vi.fn();
vi.mock('@/lib/graphql-client', () => ({ useGraphQL: () => ({ request }) }));

const open = () => renderHook(() => useMetricGroups('org-1')).result;

describe('loading the metrics', () => {
  beforeEach(() => {
    request.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('asks for the model’s type and scope, and gives the groups back', async () => {
    request.mockResolvedValue(ANSWER);
    const metrics = open();
    expect(metrics.current.loadState).toBe('waiting');
    await act(async () => {
      expect(await metrics.current.load('TRANSLATION', 'HEALTHCARE')).toEqual(GROUPS);
    });
    expect(metrics.current).toMatchObject({ groups: GROUPS, loadState: 'ready' });
    const [, variables, options] = request.mock.calls[0];
    expect(variables).toEqual({ modelType: 'TRANSLATION', domain: 'HEALTHCARE' });
    expect(options).toEqual({ organization: 'org-1' });
  });

  it('makes nothing up when they could not be loaded, and can try again', async () => {
    request.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(ANSWER);
    const metrics = open();
    await act(async () => void expect(await metrics.current.load('T', '')).toBeNull());
    expect(metrics.current).toMatchObject({ groups: [], loadState: 'failed' });
    await act(async () => void (await metrics.current.load('T', '')));
    expect(metrics.current).toMatchObject({ groups: GROUPS, loadState: 'ready' });
  });

  it('keeps the last one asked for, whichever answers first', async () => {
    let answerFirst: (answer: typeof ANSWER) => void = () => {};
    request
      .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
      .mockResolvedValueOnce(ANSWER);
    const metrics = open();
    await act(async () => {
      const first = metrics.current.load('TEXT_GENERATION', '');
      await metrics.current.load('TRANSLATION', '');
      answerFirst({ metricsByModelType: [GROUPS[1]] });
      expect(await first).toBeNull();
    });
    expect(metrics.current.groups).toEqual(GROUPS);
  });
});
