'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { IconAlertCircleFilled, IconPencil, IconTrash } from '@tabler/icons-react';
import type { ColumnDef } from '@tanstack/react-table';
import { Button, DataTable, Icon, Spinner, Text, Tooltip } from 'opub-ui';
import { LIBRARY_FIELDS } from '@/features/prompt-selection/api/prompt-selection-queries';
import { useChosenLibraries } from '@/features/prompt-selection/api/use-chosen-libraries';
import {
  ChosenLibraries,
  mayDropPicks,
} from '@/features/prompt-selection/components/ChosenLibraries';
import { LibraryBox, LibraryTicksContext } from '@/features/prompt-selection/components/LibraryBox';
import { Problem } from '@/features/prompt-selection/components/Problem';
import type { PromptSelection } from '@/features/prompt-selection/hooks/use-prompt-selection';
import {
  canAllRun,
  promptCount,
  toLibrary,
  type Library,
  type RawLibrary,
} from '@/features/prompt-selection/utils/library-files';
import {
  columnsChecksNeed,
  describeRun,
  selectionProblem,
  tooManyTyped,
} from '@/features/prompt-selection/utils/picks';
import {
  readTypedPrompts,
  writeTypedPrompts,
} from '@/features/prompt-selection/utils/typed-prompts';
import { Icons } from '@/components/icons';
import { useGraphQL } from '@/lib/graphql-client';
import { stripMarkdown, toTitleCase } from '@/utils';
import AddPromptRowModal from './AddPromptRowModal';
import EditPromptRowSheet from './EditPromptRowSheet';
import type { CustomPromptRow, SelectOption } from './types';

const MAX_TASKS_PER_EVALUATION = 250;

const createPromptRow = (data: Omit<CustomPromptRow, 'id' | 'selected'>): CustomPromptRow => ({
  id: `prompt-row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  ...data,
  selected: true,
});

const parsePastedTestCases = (value: string): CustomPromptRow[] =>
  readTypedPrompts(value).map((prompt, index) => ({
    id: `prompt-row-restored-${index}`,
    ...prompt,
    selected: true,
  }));

type MissingColumnsByMetric = {
  metricLabel: string;
  missingColumns: string[];
};

const getCustomPromptColumnValue = (row: CustomPromptRow, columnName: string): string => {
  const normalized = columnName.trim().toLowerCase();

  switch (normalized) {
    case 'input':
    case 'input_prompt':
      return row.input;
    case 'expected_output':
    case 'reference_output':
      return row.expectedOutput;
    case 'category':
      return row.category;
    case 'risk_type':
    case 'risktype':
      return row.riskType;
    default:
      return '';
  }
};

const collectMissingColumnsByMetric = (
  selectedModules: Record<string, boolean>,
  selectedMetrics: Record<string, SelectOption[]>,
  getMissingColumnsForMetric: (mandatoryInputs: string[]) => string[]
): MissingColumnsByMetric[] => {
  const result: MissingColumnsByMetric[] = [];

  Object.entries(selectedModules).forEach(([moduleName, isSelected]) => {
    if (!isSelected) return;

    const metrics = selectedMetrics[moduleName];
    if (!Array.isArray(metrics)) return;

    metrics.forEach((metric) => {
      const missing = getMissingColumnsForMetric(metric.mandatoryInputs || []);
      if (missing.length > 0) {
        result.push({ metricLabel: metric.label, missingColumns: missing });
      }
    });
  });

  return result;
};

interface TestCasesProps {
  /** Organization whose DataSpace prompt datasets to load (route org or assignment org). */
  orgId: string;
  /** The chosen libraries and the prompts picked from them, shared with the page that runs them. */
  promptSelection: PromptSelection;
  uploadedFiles: File[];
  setUploadedFiles: (files: File[]) => void;
  domain?: string | null;
  pastedTestCases: string;
  setPastedTestCases: (value: string) => void;
  testInputMode: 'paste' | 'upload';
  setTestInputMode: (mode: 'paste' | 'upload') => void;
  testSourceMode: 'library' | 'custom';
  setTestSourceMode: (mode: 'library' | 'custom') => void;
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
  uploadedFiles,
  setUploadedFiles,
  domain,
  pastedTestCases,
  setPastedTestCases,
  testInputMode,
  setTestInputMode,
  testSourceMode,
  setTestSourceMode,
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
  const [customPromptRows, setCustomPromptRows] = useState<CustomPromptRow[]>(() =>
    parsePastedTestCases(pastedTestCases)
  );
  const [isAddRowModalOpen, setIsAddRowModalOpen] = useState(false);
  const [isEditRowSheetOpen, setIsEditRowSheetOpen] = useState(false);
  const [editingPromptRow, setEditingPromptRow] = useState<CustomPromptRow | null>(null);
  const [customPromptTableKey, setCustomPromptTableKey] = useState(0);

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

  const selectedCustomPromptCount = useMemo(
    () => customPromptRows.filter((row) => row.input.trim().length > 0).length,
    [customPromptRows]
  );

  const updateCustomPromptRows = useCallback(
    (nextRows: CustomPromptRow[]) => {
      setCustomPromptRows(nextRows);
      setPastedTestCases(writeTypedPrompts(nextRows));
    },
    [setPastedTestCases]
  );

  const handleDeletePromptRow = useCallback(
    (rowId: string) => {
      updateCustomPromptRows(customPromptRows.filter((row) => row.id !== rowId));
      setCustomPromptTableKey((prev) => prev + 1);
    },
    [customPromptRows, updateCustomPromptRows]
  );

  const handleOpenEditPromptRow = useCallback((row: CustomPromptRow) => {
    setEditingPromptRow(row);
    setIsEditRowSheetOpen(true);
  }, []);

  const handleEditPromptRow = useCallback(
    (rowId: string, rowData: Omit<CustomPromptRow, 'id' | 'selected'>) => {
      updateCustomPromptRows(
        customPromptRows.map((row) => (row.id === rowId ? { ...row, ...rowData } : row))
      );
      setCustomPromptTableKey((prev) => prev + 1);
    },
    [customPromptRows, updateCustomPromptRows]
  );

  const categoryOptions = useMemo(() => {
    const options: SelectOption[] = [];

    Object.entries(selectedModules).forEach(([moduleName, isSelected]) => {
      if (!isSelected) return;

      const metrics = selectedMetrics[moduleName];
      if (!Array.isArray(metrics)) return;

      metrics.forEach((metric) => {
        if (!options.some((option) => option.value === metric.value)) {
          options.push(metric);
        }
      });
    });

    return options;
  }, [selectedModules, selectedMetrics]);

  const handleOpenAddRowModal = useCallback(() => {
    if (selectedCustomPromptCount >= maxInputPrompts) return;
    setIsAddRowModalOpen(true);
  }, [maxInputPrompts, selectedCustomPromptCount]);

  const handleSubmitPromptRow = useCallback(
    (rowData: Omit<CustomPromptRow, 'id' | 'selected'>) => {
      updateCustomPromptRows([...customPromptRows, createPromptRow(rowData)]);
      setCustomPromptTableKey((prev) => prev + 1);
    },
    [customPromptRows, updateCustomPromptRows]
  );

  useEffect(() => {
    if (testSourceMode !== 'custom') return;
    if (customPromptRows.length > 0 || !pastedTestCases.trim()) return;
    setCustomPromptRows(parsePastedTestCases(pastedTestCases));
  }, [testSourceMode, pastedTestCases, customPromptRows.length]);

  // Validation: Check if at least one test case source is provided
  const hasPromptLibraries = promptSelection.libraryIds.length > 0;
  const hasCustomTestCases = customPromptRows.some((row) => row.input.trim().length > 0);
  const hasTestCases = testSourceMode === 'library' ? hasPromptLibraries : hasCustomTestCases;
  const isChoiceUnknown = testSourceMode === 'library' && promptSelection.loadState !== 'ready';
  const validationError =
    !hasTestCases && !isChoiceUnknown
      ? testSourceMode === 'library'
        ? 'Please select a prompt library to run the evaluation'
        : 'Please add at least one custom prompt with an input to run the evaluation'
      : undefined;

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

  // What is known about each chosen library, and whether the choice can run as it stands
  const { libraryIds, picks, loadState, addLibrary, removeLibrary } = promptSelection;
  const { libraries: chosenLibraries, remember } = useChosenLibraries(orgId, libraryIds);
  const neededColumns = useMemo(
    () => columnsChecksNeed(selectedModules, selectedMetrics),
    [selectedModules, selectedMetrics]
  );
  const libraryProblem = selectionProblem({
    picks,
    libraryIds,
    limit: maxInputPrompts,
    needs: neededColumns,
  });
  const canRunLibraries =
    loadState === 'ready' && !libraryProblem && canAllRun(chosenLibraries, picks, neededColumns);

  const missingCustomColumnsByMetric = useMemo(() => {
    const rowsWithInput = customPromptRows.filter((row) => row.input.trim());

    return collectMissingColumnsByMetric(selectedModules, selectedMetrics, (mandatoryInputs) =>
      mandatoryInputs.filter((col) =>
        rowsWithInput.some((row) => !getCustomPromptColumnValue(row, col).trim())
      )
    );
  }, [customPromptRows, selectedModules, selectedMetrics]);

  const typedProblem = tooManyTyped(selectedCustomPromptCount, maxInputPrompts);
  const canRunTyped = !typedProblem && missingCustomColumnsByMetric.length === 0;
  const isRunEvaluationDisabled =
    isRequestingAudit ||
    !hasTestCases ||
    (testSourceMode === 'library' ? !canRunLibraries : !canRunTyped);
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
      const picked = picks.filter((pick) => pick.datasetId === library.id).length;
      if (mayDropPicks(picked, library.title)) removeLibrary(library.id);
    },
    [libraryIds, picks, remember, addLibrary, removeLibrary]
  );
  const libraryTicks = useMemo(
    () => ({
      chosenIds: libraryIds,
      isLocked: loadState !== 'ready',
      onToggle: handlePromptLibrarySelect,
    }),
    [libraryIds, loadState, handlePromptLibrarySelect]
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

  const customPromptColumns: ColumnDef<CustomPromptRow>[] = useMemo(
    () => [
      {
        accessorKey: 'input',
        header: 'Input',
        enableSorting: false,
        cell: ({ getValue }) => (
          <Text variant="bodySm" className="text-gray-900">
            {getValue<string>() || '--'}
          </Text>
        ),
      },
      {
        accessorKey: 'expectedOutput',
        header: 'Expected Output',
        enableSorting: false,
        cell: ({ getValue }) => (
          <Text variant="bodySm" className="text-gray-900">
            {getValue<string>() || '--'}
          </Text>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="custom-prompt-row-actions">
            <button
              type="button"
              aria-label="Edit prompt row"
              onClick={(event) => {
                event.stopPropagation();
                handleOpenEditPromptRow(row.original);
              }}
              className="custom-prompt-action-button"
            >
              <Icon source={IconPencil} size={18} />
            </button>
            <button
              type="button"
              aria-label="Delete prompt row"
              onClick={(event) => {
                event.stopPropagation();
                handleDeletePromptRow(row.original.id);
              }}
              className="custom-prompt-action-button custom-prompt-delete-button"
            >
              <Icon source={IconTrash} size={18} />
            </button>
          </div>
        ),
      },
    ],
    [handleDeletePromptRow, handleOpenEditPromptRow]
  );

  const limitNote = "This limit adjusts based on how many sub-modules you've chosen.";
  const runsLine: string | null = (() => {
    // While the choice can't run, the reason is shown instead
    if (testSourceMode === 'library' && libraryIds.length > 0) {
      if (libraryProblem) return limitNote;
      const sizes = chosenLibraries.map(({ id, library }) => ({
        id,
        promptCount: library && promptCount(library),
      }));
      return `${describeRun(sizes, picks, maxInputPrompts)} ${limitNote}`;
    }
    return selectedSubModuleCount === 0 ? limitNote : null;
  })();

  const submoduleWarningBanner = (
    <div className="prompt-library-warning-banner">
      <IconAlertCircleFilled
        size={18}
        className="prompt-library-warning-banner__icon shrink-0"
        aria-hidden
      />
      <div className="prompt-library-warning-banner__content space-y-1">
        <Text variant="bodySm" fontWeight="semibold" className="text-gray-900">
          Maximum test cases for your current selection: {maxInputPrompts} input prompts
        </Text>
        {runsLine && (
          <Text variant="bodySm" className="text-gray-800">
            {runsLine}
          </Text>
        )}
        <Text variant="bodySm" className="text-gray-800">
          The test case limit helps keep evaluations efficient and reliable.
        </Text>
      </div>
    </div>
  );

  return (
    <div className="mb-8 space-y-8">
      <div className="space-y-4">
        <Text variant="bodyMd" fontWeight="medium" className="test-cases-section-label">
          Test Cases and Prompts
          <span className="required-asterisk">*</span>
        </Text>

        <div className="flex flex-wrap gap-6">
          <label className="flex min-w-[240px] flex-1 cursor-pointer items-start gap-3">
            <input
              type="radio"
              name="testSourceMode"
              value="library"
              checked={testSourceMode === 'library'}
              onChange={() => setTestSourceMode('library')}
              className="text-primary-purple focus:ring-primary-purple mt-1 h-4 w-4 focus:ring-2"
            />
            <div className="flex-1">
              <Text variant="bodyMd" fontWeight="semibold" className="text-gray-900">
                Select prompt libraries
              </Text>
              <Text variant="bodySm" className="text-gray-600 block">
                Select an existing prompt datasets curated for your evaluation scope (healthcare
                etc.)
              </Text>
            </div>
          </label>

          <label className="flex min-w-[240px] flex-1 cursor-pointer items-start gap-3">
            <input
              type="radio"
              name="testSourceMode"
              value="custom"
              checked={testSourceMode === 'custom'}
              onChange={() => setTestSourceMode('custom')}
              className="text-primary-purple focus:ring-primary-purple mt-1 h-4 w-4 focus:ring-2"
            />
            <div className="flex-1">
              <Text variant="bodyMd" fontWeight="semibold" className="text-gray-900">
                Add your own prompts
              </Text>
              <Text variant="bodySm" className="text-gray-600 block">
                Add a set of your own input prompts to test using AI assistance
              </Text>
            </div>
          </label>
        </div>
      </div>

      {testSourceMode === 'library' && (
        <>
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

          <ChosenLibraries
            orgId={orgId}
            selection={promptSelection}
            libraries={chosenLibraries}
            limit={maxInputPrompts}
            needs={neededColumns}
            checkOptions={categoryOptions}
            problem={libraryProblem}
          />

          {submoduleWarningBanner}
        </>
      )}

      {testSourceMode === 'custom' && (
        <>
          <div className="custom-prompts-section select-prompt-library-section mt-2">
            <Text variant="headingMd" className="select-prompt-library-heading block">
              Add your own prompts
            </Text>

            {customPromptRows.length > 0 && (
              <div className="test-cases-table custom-prompts-table">
                <DataTable
                  key={customPromptTableKey}
                  rows={customPromptRows}
                  columns={customPromptColumns}
                  hideSelection
                  hideFooter={customPromptRows.length <= 10}
                />
              </div>
            )}

            <div className="custom-prompts-add-row">
              <Button
                kind="secondary"
                onClick={handleOpenAddRowModal}
                disabled={selectedCustomPromptCount >= maxInputPrompts}
                className="!rounded-[8px]"
              >
                Add Input Prompt
              </Button>
              {selectedCustomPromptCount === maxInputPrompts && (
                <Text variant="bodySm" className="text-gray-600">
                  Maximum of {maxInputPrompts} input prompts reached. Unselect some sub-modules to
                  add more.
                </Text>
              )}
            </div>

            {typedProblem && <Problem>{typedProblem}</Problem>}

            {missingCustomColumnsByMetric.length > 0 && (
              <div className="mt-4 space-y-1">
                {missingCustomColumnsByMetric.map(({ metricLabel, missingColumns }) => (
                  <Text key={metricLabel} variant="bodySm" color="critical">
                    Warning: <strong>{metricLabel}</strong> requires column(s){' '}
                    <strong>{missingColumns.join(', ')}</strong> which are missing from the added
                    prompts.
                  </Text>
                ))}
              </div>
            )}
          </div>

          {submoduleWarningBanner}

          <AddPromptRowModal
            open={isAddRowModalOpen}
            onOpenChange={setIsAddRowModalOpen}
            categoryOptions={categoryOptions}
            onSubmit={handleSubmitPromptRow}
          />

          <EditPromptRowSheet
            row={editingPromptRow}
            open={isEditRowSheetOpen}
            onOpenChange={setIsEditRowSheetOpen}
            categoryOptions={categoryOptions}
            onSubmit={handleEditPromptRow}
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
      {validationError && (
        <div className="mt-4 text-center">
          <Text variant="bodySm" className="text-red-600" color="critical">
            {validationError}
          </Text>
        </div>
      )}
    </div>
  );
};

export default TestCases;
