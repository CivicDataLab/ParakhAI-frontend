'use client';

import { useEffect } from 'react';
import { useLibraryTables } from '../api/use-library-tables';
import { whyEmpty } from '../utils/library-table';
import { librariesWithoutPicks } from '../utils/picks';
import { takeRows } from '../utils/take-rows';
import type { PromptSelection } from './use-prompt-selection';

const FIRST_PROMPTS = 20;

/** Why a library has given no prompts, in words for the person; no problem means it is loading. */
export type FirstPrompts = { problem: string | null; retry?: () => void };

/**
 * Docs: ../architecture.md
 *
 * A library that was ticked and not opened starts with its first 20 prompts, or fewer when it or the
 * room left is smaller. Answers how that stands for each chosen library nothing is picked from yet.
 */
export function useFirstPrompts(
  orgId: string,
  { libraryIds, picks, loadState, tick }: PromptSelection,
  limit: number
): Record<string, FirstPrompts> {
  // Read the prompts of the libraries nothing is picked from
  const waiting = loadState === 'ready' ? librariesWithoutPicks(picks, libraryIds) : [];
  const answers = useLibraryTables(orgId, waiting);

  // Pick the first ones as soon as they are there. A library with picks is no longer waiting, and
  // ticking the same prompts again changes nothing, so this settles by itself
  useEffect(() => {
    waiting.forEach((id, place) => {
      const table = answers[place].data;
      if (table) tick(id, takeRows('FIRST', FIRST_PROMPTS, table.rows), limit, 'FIRST');
    });
  });

  const isFull = picks.length >= limit;
  return Object.fromEntries(
    waiting.map((id, place): [string, FirstPrompts] => {
      const { data, isError, isFetching, refetch } = answers[place];
      if (isError && !isFetching) {
        return [
          id,
          { problem: "This library's prompts couldn't be loaded.", retry: () => void refetch() },
        ];
      }
      const noRoom = isFull ? 'There is no room left for this library.' : null;
      return [id, { problem: data ? (whyEmpty(data) ?? noRoom) : null }];
    })
  );
}
