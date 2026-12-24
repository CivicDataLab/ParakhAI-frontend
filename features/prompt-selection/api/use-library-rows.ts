'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useGraphQL } from '@/lib/graphql-client';
import type { LibraryRowsPage } from '../types/prompt-selection';
import { GET_LIBRARY_ROWS } from './prompt-selection-queries';

const SEARCH_PAUSE_MS = 300;

type RowsQuestion = {
  orgId: string;
  datasetId: string;
  search: string;
  searchIn: string | null;
  limit: number;
  offset: number;
};

/** The text once it has stopped changing for a moment, so typing doesn't ask at every key. */
export function useSettledText(text: string): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text.trim()), SEARCH_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}

/**
 * One page of a library's prompts. The page before stays on screen while the next one loads, and
 * pages already seen are kept for five minutes. A page DataSpace failed to give counts as an error,
 * so it is never kept and can be asked for again. The answer carries the search it belongs to, because
 * the page on screen can be the one before.
 */
export function useLibraryRows({ orgId, ...question }: RowsQuestion) {
  const { request, isAuthenticated } = useGraphQL();

  return useQuery({
    queryKey: ['promptLibraryRows', orgId, question],
    queryFn: async () => {
      const variables = { ...question, search: question.search || null };
      const answer = await request<{ promptDatasetRows: LibraryRowsPage }>(
        GET_LIBRARY_ROWS,
        variables,
        { organization: orgId }
      );
      if (answer.promptDatasetRows.status === 'FAILED') throw new Error('Prompts did not load');
      return {
        ...answer.promptDatasetRows,
        search: question.search,
        searchIn: question.searchIn,
      };
    },
    enabled: isAuthenticated,
    keepPreviousData: true,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}
