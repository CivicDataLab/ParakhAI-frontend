/** What the app asks about a prompt library: shared by the list of libraries and the chosen ones. */
export const LIBRARY_FIELDS = `
  id
  title
  description
  promptMetadata {
    domain
  }
  resources {
    id
    name
    noOfEntries
    schema {
      fieldName
      format
    }
  }
`;

export const GET_LIBRARY = `
  query GetPromptLibrary($datasetId: ID!) {
    promptDataset(datasetId: $datasetId) {
      ${LIBRARY_FIELDS}
    }
  }
`;

export const GET_LIBRARY_ROWS = `
  query GetPromptLibraryRows(
    $datasetId: UUID!
    $search: String
    $searchIn: String
    $limit: Int!
    $offset: Int!
  ) {
    promptDatasetRows(
      datasetId: $datasetId
      search: $search
      searchIn: $searchIn
      limit: $limit
      offset: $offset
    ) {
      status
      totalCount
      items {
        rowKey
        testInput
        expectedOutput
        searchedValue
      }
    }
  }
`;

export const GET_PROMPT_CHOICE = `
  query GetPromptChoice($auditId: ID!) {
    audit(auditId: $auditId) {
      testDatasetIds
      pickedPrompts {
        datasetId
        rowKey
        testInput
        expectedOutput
        edited
      }
    }
  }
`;

export const SAVE_PROMPT_CHOICE = `
  mutation SavePromptChoice($input: UpdateAuditInput!) {
    updateAudit(input: $input) {
      success
      message
    }
  }
`;
