/** The checks a type of model can be given, by module. The bulk page and the playground ask for the same. */
export const METRICS_BY_MODEL_TYPE_QUERY = `
  query MetricsByModelType($modelType: String!, $domain: String!) {
    metricsByModelType(modelType: $modelType, domain: $domain) {
      name
      displayName
      metrics {
        name
        displayName
        description
        mandatoryInputs
      }
    }
  }
`;

export type MetricsByModelType = {
  metricsByModelType: Array<{
    name: string;
    displayName?: string | null;
    metrics?: Array<{
      name: string;
      displayName?: string | null;
      description?: string | null;
      mandatoryInputs?: string[] | null;
    }> | null;
  }> | null;
};
