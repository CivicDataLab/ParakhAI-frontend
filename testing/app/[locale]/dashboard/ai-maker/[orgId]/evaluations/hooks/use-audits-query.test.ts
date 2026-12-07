import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuditsQuery } from '@/app/[locale]/dashboard/ai-maker/[orgId]/evaluations/hooks/use-audits-query';

const request = vi.fn();
vi.mock('@/lib/graphql-client', () => ({
  useGraphQL: () => ({ request }),
}));

const lastRequestOffset = () => request.mock.calls.at(-1)?.[1]?.offset;

describe('useAuditsQuery', () => {
  beforeEach(() => {
    request.mockReset();
    request.mockResolvedValue({ audits: { data: [], totalItemsCount: 30 } });
  });

  it('resets to the first page when filters change', async () => {
    const { result } = renderHook(() => useAuditsQuery({ orgId: 'org-1', isReady: true }));
    await waitFor(() => expect(request).toHaveBeenCalled());

    // Move to page 2.
    act(() => result.current.setPagination({ limit: 10, offset: 10 }));
    await waitFor(() => expect(lastRequestOffset()).toBe(10));

    // Apply a status filter; the filtered result may have fewer than 10 rows.
    act(() =>
      result.current.setFilters([{ field: 'status', condition: 'exact', value: 'COMPLETED' }])
    );

    await waitFor(() => expect(result.current.pagination.offset).toBe(0));
    expect(lastRequestOffset()).toBe(0);
  });
});
