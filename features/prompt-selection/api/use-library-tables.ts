'use client';

import { useQueries } from '@tanstack/react-query';
import { useGraphQL } from '@/lib/graphql-client';
import { toLibraryTable, type RawLibraryTable } from '../utils/library-table';
import { GET_LIBRARY_ROWS } from './prompt-selection-queries';

const FIVE_MINUTES = 5 * 60 * 1000;

/**
 * Every prompt of these libraries, one answer per library, kept for five minutes. An answer that
 * DataSpace failed to give counts as an error, so it is never kept and can be asked for again.
 */
export function useLibraryTables(orgId: string, ids: string[]) {
  const { request, isAuthenticated } = useGraphQL();

  return useQueries({
    queries: ids.map((id) => ({
      queryKey: ['promptLibraryTable', orgId, id],
      queryFn: async () => {
        const answer = await request<{ promptDatasetRows: RawLibraryTable }>(
          GET_LIBRARY_ROWS,
          { datasetId: id },
          { organization: orgId }
        );
        if (answer.promptDatasetRows.status === 'FAILED') throw new Error('Prompts did not load');
        return toLibraryTable(answer.promptDatasetRows);
      },
      enabled: isAuthenticated,
      staleTime: FIVE_MINUTES,
      cacheTime: FIVE_MINUTES,
      refetchOnWindowFocus: false,
    })),
  });
}
