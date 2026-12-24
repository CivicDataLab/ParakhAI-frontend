/** Why a library's prompts can or can't be listed, as the backend's `promptDatasetRows` answers it. */
export type PromptRowsStatus = 'OK' | 'NOT_AVAILABLE' | 'CANNOT_BE_LISTED' | 'FAILED';

/** One prompt of a library, as it stands there. `rowKey` recognises it by its content. */
export type LibraryRow = {
  rowKey: string;
  testInput: string;
  expectedOutput: string | null;
  searchedValue: string | null;
};

export type LibraryRowsPage = {
  status: PromptRowsStatus;
  totalCount: number;
  items: LibraryRow[];
};

/** The evaluation's own copy of a library's prompt, as the person left it. */
export type PickedPrompt = {
  datasetId: string;
  rowKey: string;
  testInput: string;
  expectedOutput: string | null;
  edited: boolean;
};

/** The libraries an evaluation uses, in the order they were chosen, and the prompts picked from them. */
export type PromptChoice = {
  libraryIds: string[];
  picks: PickedPrompt[];
};

/** Columns, besides the prompt, that the chosen checks can't do without: column → names of those checks. */
export type NeededColumns = Record<string, string[]>;

export type SaveState = 'saved' | 'unsaved' | 'saving' | 'failed';
