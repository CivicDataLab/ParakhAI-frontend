/** A prompt library, as the page's list shows it and the evaluation names it. */
export type Library = {
  id: string;
  title: string;
  description?: string;
  domain?: string;
  /** As DataSpace counts the library's first file; 0 when it hasn't */
  testCaseCount: number;
};

export type RawLibrary = {
  id: string;
  title: string;
  description?: string;
  promptMetadata?: { domain?: string };
  resources?: Array<{ id: string; noOfEntries?: number }>;
};

export const toLibrary = (raw: RawLibrary): Library => ({
  id: String(raw.id),
  title: raw.title,
  description: raw.description,
  domain: raw.promptMetadata?.domain,
  testCaseCount: raw.resources?.[0]?.noOfEntries || 0,
});
