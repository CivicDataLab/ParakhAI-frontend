export type SelectOption = { value: string; label: string; mandatoryInputs?: string[] };

export type Module = {
  name: string;
  displayName: string;
  description: string;
  metrics: Array<{
    name: string;
    displayName: string;
    description: string;
    mandatoryInputs?: string[];
  }>;
};
