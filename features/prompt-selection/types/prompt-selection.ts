/** Why a library's prompts can or can't be listed, as the backend's `promptDatasetRows` answers it. */
export type PromptRowsStatus = 'OK' | 'NOT_AVAILABLE' | 'CANNOT_BE_LISTED' | 'FAILED';

/** One prompt of a library, as it stands there. `rowKey` recognises it by its content. */
export type LibraryRow = {
  rowKey: string;
  testInput: string;
  expectedOutput: string | null;
  /** One per column of the library's table; empty when it has nothing there */
  values: string[];
};

/** A library's prompts with every column: the prompt first, then its expected answer if it has one. */
export type LibraryTable = {
  status: PromptRowsStatus;
  columns: string[];
  /** How many of the first columns an evaluation uses: the prompt, and the expected answer if there is one */
  usedColumns: number;
  rows: LibraryRow[];
  /** The library is longer than can be listed */
  hasMore: boolean;
};

/** Which prompts to take from a list. */
export type PickMethod = 'FIRST' | 'LAST' | 'RANDOM';

/** The evaluation's own copy of a library's prompt, as the person left it, or a prompt of their own. */
export type PickedPrompt = {
  /** Null for a person's own prompt */
  datasetId: string | null;
  rowKey: string;
  testInput: string;
  expectedOutput: string | null;
  edited: boolean;
  /** Set while a library's picks are its first, last or random prompts */
  method: PickMethod | null;
};

export type PromptWords = { testInput: string; expectedOutput: string | null };

/** The libraries an evaluation uses, in the order they were chosen, and every prompt selected for it. */
export type PromptChoice = {
  libraryIds: string[];
  picks: PickedPrompt[];
};

/** A chosen check, and the columns it can't do without besides the prompt. */
export type Check = { name: string; label: string; needs: string[] };
