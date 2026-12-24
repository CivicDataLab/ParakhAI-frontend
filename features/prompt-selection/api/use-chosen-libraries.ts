'use client';

import { useCallback } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useGraphQL } from '@/lib/graphql-client';
import { toLibrary, type Library, type RawLibrary } from '../utils/library-files';
import { GET_LIBRARY } from './prompt-selection-queries';

export type ChosenLibrary = {
  id: string;
  /** Missing while loading, or when it couldn't be loaded */
  library?: Library;
  state: 'loading' | 'ready' | 'failed';
  retry: () => void;
};

const keyOf = (orgId: string, id: string) => ['promptLibrary', orgId, id];

/**
 * What is known about each chosen library, in the order they were chosen. A draft stores only ids.
 * The backend answers an empty library both when it is gone and when DataSpace is down, so an empty
 * answer only counts as "couldn't be loaded".
 */
export function useChosenLibraries(orgId: string, ids: string[]) {
  const { request, isAuthenticated } = useGraphQL();
  const queryClient = useQueryClient();

  const answers = useQueries({
    queries: ids.map((id) => ({
      queryKey: keyOf(orgId, id),
      queryFn: async (): Promise<Library> => {
        const answer = await request<{ promptDataset: RawLibrary | null }>(
          GET_LIBRARY,
          { datasetId: id },
          { organization: orgId }
        );
        if (!answer.promptDataset) throw new Error('Library did not load');
        return toLibrary(answer.promptDataset);
      },
      enabled: isAuthenticated,
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
    })),
  });

  /** A library ticked in the list is already known, so it isn't asked for again. */
  const remember = useCallback(
    (library: Library) => queryClient.setQueryData(keyOf(orgId, library.id), library),
    [orgId, queryClient]
  );

  const libraries = ids.map((id, place): ChosenLibrary => {
    const { data, isError, isFetching, refetch } = answers[place];
    const state = data ? 'ready' : isError && !isFetching ? 'failed' : 'loading';
    return { id, library: data, state, retry: () => void refetch() };
  });
  return { libraries, remember };
}
