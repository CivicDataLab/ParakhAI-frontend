'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { Button, DataTable, Spinner, Text, Tooltip } from 'opub-ui';
import { LIBRARY_FIELDS } from '@/features/prompt-selection/api/prompt-selection-queries';
import { useChosenLibraries } from '@/features/prompt-selection/api/use-chosen-libraries';
import { mayDropLibrary } from '@/features/prompt-selection/components/ask-first';
import { ChosenLibraries } from '@/features/prompt-selection/components/ChosenLibraries';
import { LibraryBox, LibraryTicksContext } from '@/features/prompt-selection/components/LibraryBox';
import { Problem } from '@/features/prompt-selection/components/Problem';
import { PromptLimit } from '@/features/prompt-selection/components/PromptLimit';
import { SelectedPrompts } from '@/features/prompt-selection/components/SelectedPrompts';
import type { PromptSelection } from '@/features/prompt-selection/hooks/use-prompt-selection';
import { chosenChecks } from '@/features/prompt-selection/utils/check-needs';
import {
  toLibrary,
  type Library,
  type RawLibrary,
} from '@/features/prompt-selection/utils/library';
import { librariesWithoutPicks, selectionProblem } from '@/features/prompt-selection/utils/picks';
import { Icons } from '@/components/icons';
import { useGraphQL } from '@/lib/graphql-client';
import { stripMarkdown, toTitleCase } from '@/utils';
import type { SelectOption } from './types';

const MAX_TASKS_PER_EVALUATION = 250;

interface TestCasesProps {
  /** Organization whose DataSpace prompt datasets to load (route org or assignment org). */
  orgId: string;
  /** The chosen libraries and every selected prompt, shared with the page that runs them. */
  promptSelection: PromptSelection;
  domain?: string | null;
  selectedModules: Record<string, boolean>;
  selectedMetrics: Record<string, SelectOption[]>;
  onRunAudit: () => Promise<boolean>;
  isRequestingAudit: boolean;
}

// One page of prompt datasets (server-side pagination) with the total count
const PROMPT_DATASETS_PAGE_QUERY = `
  query GetPromptDatasetsPage($limit: Int, $offset: Int, $domain: String, $search: String) {
    promptDatasetsPage(limit: $limit, offset: $offset, domain: $domain, search: $search) {
      totalCount
      items {
        ${LIBRARY_FIELDS}
      }
    }
  }
`;

const PROMPT_LIBRARY_PAGE_SIZE = 10;

const TestCases: React.FC<TestCasesProps> = ({
  orgId,
  promptSelection,
  domain,
  selectedModules,
  selectedMetrics,
  onRunAudit,
  isRequestingAudit,
}) => {
  const { request, isAuthenticated } = useGraphQL();
  const [promptDatasets, setPromptDatasets] = useState<Library[]>([]);
  const [totalPromptDatasets, setTotalPromptDatasets] = useState(0);
  const [datasetsPagination, setDatasetsPagination] = useState({
    limit: PROMPT_LIBRARY_PAGE_SIZE,
    offset: 0,
  });
  const [librarySearch, setLibrarySearch] = useState('');
  const [debouncedLibrarySearch, setDebouncedLibrarySearch] = useState('');
  const [isLoadingDatasets, setIsLoadingDatasets] = useState(false);
  const [datasetsError, setDatasetsError] = useState<string | null>(null);
  const handleRunEvaluation = () => {
    void onRunAudit();
  };

  const selectedSubModuleCount = useMemo(
    () =>
      Object.entries(selectedModules).reduce((count, [moduleName, isSelected]) => {
        if (!isSelected) return count;
        const metrics = selectedMetrics[moduleName];
        return count + (Array.isArray(metrics) ? metrics.length : 0);
      }, 0),
    [selectedModules, selectedMetrics]
  );

  const maxInputPrompts =
    selectedSubModuleCount > 0
      ? Math.floor(MAX_TASKS_PER_EVALUATION / selectedSubModuleCount)
      : MAX_TASKS_PER_EVALUATION;

  // Debounce the library search so typing doesn't fire a request per keystroke
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedLibrarySearch(librarySearch.trim()), 300);
    return () => clearTimeout(timer);
  }, [librarySearch]);

  // Back to the first page when the domain, organization or search changes
  useEffect(() => {
    setDatasetsPagination((prev) => (prev.offset === 0 ? prev : { ...prev, offset: 0 }));
  }, [domain, orgId, debouncedLibrarySearch]);

  // Fetch the current page of prompt datasets (server-side pagination)
  useEffect(() => {
    if (!isAuthenticated || !orgId) return;

    let cancelled = false;
    const fetchPromptDatasets = async () => {
      try {
        setIsLoadingDatasets(true);
        setDatasetsError(null);

        const data = await request<{
          promptDatasetsPage: { totalCount: number; items: RawLibrary[] };
        }>(
          PROMPT_DATASETS_PAGE_QUERY,
          {
            limit: datasetsPagination.limit,
            offset: datasetsPagination.offset,
            domain: domain || null,
            search: debouncedLibrarySearch || null,
          },
          { organization: orgId }
        );
        if (cancelled) return;

        const page = data?.promptDatasetsPage;
        setPromptDatasets((page?.items || []).map(toLibrary));
        setTotalPromptDatasets(page?.totalCount || 0);
      } catch (error: any) {
        if (cancelled) return;
        const errorMessage = error?.message || 'Failed to load prompt datasets';
        setDatasetsError(errorMessage);
        console.error('Error fetching prompt datasets:', error);
      } finally {
        if (!cancelled) setIsLoadingDatasets(false);
      }
    };

    fetchPromptDatasets();
    return () => {
      cancelled = true;
    };
  }, [
    isAuthenticated,
    request,
    domain,
    orgId,
    datasetsPagination.limit,
    datasetsPagination.offset,
    debouncedLibrarySearch,
  ]);

  // The chosen libraries by name, and whether the selected prompts can run as they stand
  const { libraryIds, picks, loadState, addLibrary, removeLibrary } = promptSelection;
  const { libraries: chosenLibraries, remember } = useChosenLibraries(orgId, libraryIds);
  const titles = Object.fromEntries(
    chosenLibraries.flatMap(({ id, library }) => (library ? [[id, library.title]] : []))
  );
  const checks = useMemo(
    () => chosenChecks(selectedModules, selectedMetrics),
    [selectedModules, selectedMetrics]
  );
  const problem = selectionProblem({ picks, libraryIds, limit: maxInputPrompts, checks });
  const isReady = loadState === 'ready';
  const isWaiting = librariesWithoutPicks(picks, libraryIds).length > 0;
  const hasNothing = isReady && picks.length === 0 && !isWaiting;
  const isRunEvaluationDisabled =
    isRequestingAudit || !isReady || hasNothing || isWaiting || problem !== null;
  const runEvaluationButtonClassName = isRunEvaluationDisabled
    ? '!rounded-[8px] !cursor-not-allowed !border-none !bg-[#8c949d] !text-white hover:!bg-[#8c949d] hover:!text-white px-8 py-3 text-base font-bold'
    : '!rounded-[8px] !border-none !bg-primaryPurple2 px-8 py-3 text-base font-bold !text-white hover:!bg-[#6849EE] hover:!text-white';

  const handlePromptLibrarySelect = useCallback(
    (library: Library) => {
      if (!libraryIds.includes(library.id)) {
        remember(library);
        addLibrary(library.id);
        return;
      }
      const picked = picks.filter((pick) => pick.datasetId === library.id);
      if (mayDropLibrary(picked, library.title)) removeLibrary(library.id);
    },
    [libraryIds, picks, remember, addLibrary, removeLibrary]
  );
  const libraryTicks = useMemo(
    () => ({
      chosenIds: libraryIds,
      isLocked: !isReady,
      isFull: picks.length >= maxInputPrompts,
      onToggle: handlePromptLibrarySelect,
    }),
    [libraryIds, isReady, picks.length, maxInputPrompts, handlePromptLibrarySelect]
  );

  const promptDatasetColumns: ColumnDef<Library>[] = useMemo(
    () => [
      {
        id: 'select',
        header: '',
        enableSorting: false,
        cell: ({ row }) => <LibraryBox library={row.original} />,
      },
      {
        accessorKey: 'title',
        header: 'Name',
        enableSorting: true,
        cell: ({ row, getValue }) => {
          // Same host resolution as the Prompt Libraries cards: NEXT_PUBLIC_DATASPACE_URL
          // isn't passed to the build, so it rendered as "undefined/datasets/<id>" (#467).
          let host = process.env.NEXT_PUBLIC_DATASPACE_HOST?.replace(/\/$/, '');
          if (!host && process.env.NEXT_PUBLIC_AI_MAKER_URL) {
            try {
              host = new URL(process.env.NEXT_PUBLIC_AI_MAKER_URL).origin;
            } catch {
              host = process.env.NEXT_PUBLIC_AI_MAKER_URL.replace(/\/$/, '');
            }
          }
          if (!host) return getValue<string>();
          return (
            <a
              href={`${host}/datasets/${row.original.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary-purple hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              {getValue<string>()}
            </a>
          );
        },
      },
      {
        accessorKey: 'domain',
        header: 'Sector',
        cell: ({ getValue }) => {
          const value = getValue<string>();
          return value ? toTitleCase(value) : 'Sector Name';
        },
      },
      {
        accessorKey: 'testCaseCount',
        header: 'No. of Test Cases',
        // DataSpace reports 0 for a file it hasn't counted
        cell: ({ getValue }) => getValue<number>() || '--',
      },
      {
        accessorKey: 'description',
        header: 'Description',
        enableSorting: false,
        cell: ({ getValue }) => {
          const fullText = stripMarkdown(getValue<string>() || '').trim();
          if (!fullText) return '--';

          return (
            <Tooltip content={fullText}>
              <span className="text-gray-900 block max-w-[280px] truncate">{fullText}</span>
            </Tooltip>
          );
        },
      },
    ],
    []
  );

  return (
    <div className="mb-8 space-y-8">
      <div className="space-y-4">
        <Text variant="bodyMd" fontWeight="medium" className="test-cases-section-label">
          Test Cases and Prompts
          <span className="required-asterisk">*</span>
        </Text>
      </div>

      <div className="select-prompt-library-section mt-2">
        <div className="select-prompt-library-header">
          <Text variant="headingMd" className="select-prompt-library-heading block">
            Select from pre-made prompt libraries
          </Text>
          <div className="prompt-search-input select-prompt-library-search">
            <label htmlFor="promptLibrarySearch" className="sr-only">
              Search prompt libraries
            </label>
            <div className="prompt-search-box">
              <Icons.search size={18} className="prompt-search-icon" aria-hidden />
              <input
                id="promptLibrarySearch"
                type="text"
                value={librarySearch}
                placeholder="Search by name"
                onChange={(event) => setLibrarySearch(event.target.value)}
                className="prompt-search-field"
              />
              {librarySearch && (
                <button
                  type="button"
                  className="prompt-search-clear"
                  onClick={() => setLibrarySearch('')}
                  aria-label="Clear search"
                >
                  <Icons.cross size={16} aria-hidden />
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="test-cases-table">
          {isLoadingDatasets && promptDatasets.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-4 py-8">
              <Spinner />
              <Text variant="bodySm" className="text-gray-600">
                Loading prompt datasets...
              </Text>
            </div>
          ) : datasetsError ? (
            <div className="py-8 text-center">
              <Text variant="bodySm" className="text-red-600">
                {datasetsError}
              </Text>
            </div>
          ) : promptDatasets.length === 0 ? (
            <div className="py-8 text-center">
              <Text variant="bodySm" className="text-gray-600">
                {debouncedLibrarySearch
                  ? `No prompt libraries match "${debouncedLibrarySearch}".`
                  : 'No prompt libraries available for the selected domain. Please cancel this evaluation and start a new one for a different domain.'}
              </Text>
            </div>
          ) : (
            <div style={{ position: 'relative' }} aria-busy={isLoadingDatasets}>
              <LibraryTicksContext.Provider value={libraryTicks}>
                <DataTable
                  rows={promptDatasets}
                  columns={promptDatasetColumns}
                  hideSelection
                  withServer
                  totalRows={totalPromptDatasets}
                  paginationState={datasetsPagination}
                  onPaginationChange={setDatasetsPagination}
                  hideFooter={totalPromptDatasets <= PROMPT_LIBRARY_PAGE_SIZE}
                />
              </LibraryTicksContext.Provider>
              {/* Loader while fetching another page; the table stays mounted
                so its pagination state is kept. Inline styles because the
                Tailwind theme uses custom color/z-index tokens (no gray-*). */}
              {isLoadingDatasets && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    zIndex: 10,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '12px',
                    borderRadius: '4px',
                    backgroundColor: 'rgba(31, 41, 55, 0.5)',
                  }}
                >
                  <Spinner color="surface" />
                  <span style={{ color: '#ffffff', fontSize: '14px' }}>
                    Loading prompt datasets...
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {loadState === 'loading' && <Spinner />}
      {loadState === 'failed' && (
        <Problem onRetry={promptSelection.retryLoad}>
          The libraries and prompts saved for this evaluation couldn&apos;t be loaded.
        </Problem>
      )}
      {isReady && (
        <>
          <PromptLimit limit={maxInputPrompts} />
          <ChosenLibraries
            orgId={orgId}
            selection={promptSelection}
            libraries={chosenLibraries}
            limit={maxInputPrompts}
            checks={checks}
          />
          <SelectedPrompts
            selection={promptSelection}
            titles={titles}
            limit={maxInputPrompts}
            checks={checks}
            problem={problem}
          />
        </>
      )}

      {/* Navigation Buttons */}
      <div className="border-t border-gray-200 flex items-center justify-center gap-6 pt-8">
        <Button
          kind="primary"
          onClick={() => {
            if (!isRunEvaluationDisabled) {
              handleRunEvaluation();
            }
          }}
          disabled={isRunEvaluationDisabled}
          className={`run-evaluation-button ${runEvaluationButtonClassName}`}
        >
          <span className="run-evaluation-button__content">
            <span className="run-evaluation-button__label">
              {isRequestingAudit ? 'Running…' : 'Run Evaluation'}
            </span>
            <img
              src="/images/icons/circle-arrow-right.png"
              alt=""
              width={18}
              height={18}
              className="run-evaluation-button__icon"
              aria-hidden
            />
          </span>
        </Button>
      </div>
      {hasNothing && (
        <div className="mt-4 text-center">
          <Text variant="bodySm" className="text-red-600" color="critical">
            Please select or add at least one prompt.
          </Text>
        </div>
      )}
    </div>
  );
};

export default TestCases;
