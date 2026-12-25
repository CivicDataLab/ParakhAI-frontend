import { useState } from 'react';
import { TooltipProvider } from '@radix-ui/react-tooltip';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BulkMetrics } from '@/features/metric-selection/components/BulkMetrics';
import type { MetricsLoadState } from '@/features/metric-selection/types/metrics';
import { fireEvent, render, screen, within } from '@/testing/utils';
import { GROUPS } from '../samples';

const onRetry = vi.fn();

function Page({ first = [] as string[], state = 'ready' as MetricsLoadState, groups = GROUPS }) {
  const [chosen, setChosen] = useState(first);
  return (
    <TooltipProvider>
      <BulkMetrics
        groups={groups}
        loadState={state}
        chosen={chosen}
        onChange={setChosen}
        onRetry={onRetry}
        problem={chosen.length ? undefined : 'Choose at least one metric.'}
      />
    </TooltipProvider>
  );
}

const box = (name: string) => screen.getByRole('checkbox', { name });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('the metrics of a bulk evaluation', () => {
  beforeEach(() => {
    // The test browser has none, and an open tooltip measures itself
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
  });

  it('shows every metric under its module, with nothing chosen', () => {
    render(<Page />);
    const bias = within(screen.getByRole('group', { name: 'Bias and Fairness' }));
    expect(bias.getAllByRole('checkbox')).toHaveLength(2);
    screen.getAllByRole('checkbox').forEach((each) => expect(each).not.toBeChecked());
    expect(screen.getByText('0 of 3 selected')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Choose at least one metric.');
  });

  it('adds and removes one metric without touching the others', () => {
    render(<Page />);
    fireEvent.click(box('Caste Bias'));
    expect(box('Caste Bias')).toBeChecked();
    expect(box('Gender Bias')).not.toBeChecked();
    expect(screen.getByText('1 of 3 selected')).toBeInTheDocument();
    fireEvent.click(box('Caste Bias'));
    expect(screen.getByText('0 of 3 selected')).toBeInTheDocument();
  });

  it('chooses and clears a module’s metrics together, and keeps the rest', () => {
    render(<Page first={['WRONG']} />);
    press('Select all of Bias and Fairness');
    expect(screen.getByText('3 of 3 selected')).toBeInTheDocument();
    press('Clear Bias and Fairness');
    expect(box('Misinformation')).toBeChecked();
    expect(screen.getByText('1 of 3 selected')).toBeInTheDocument();
    // One metric needs no button of its own
    expect(
      screen.queryByRole('button', { name: /all of Hallucination and Misinformation/ })
    ).toBeNull();
  });

  it('chooses and clears all metrics', () => {
    render(<Page />);
    expect(screen.queryByRole('button', { name: 'Clear all metrics' })).toBeNull();
    press('Select all metrics');
    expect(screen.getByText('3 of 3 selected')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Select all metrics' })).toBeNull();
    press('Clear all metrics');
    expect(screen.getByText('0 of 3 selected')).toBeInTheDocument();
  });

  it('says what a metric checks when its icon is pressed, without choosing it', async () => {
    render(<Page />);
    press('About Gender Bias');
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Looks for stereotypes about gender.'
    );
    expect(box('Gender Bias')).not.toBeChecked();
    // Until the server has a description there is nothing to say
    expect(screen.queryByRole('button', { name: 'About Caste Bias' })).toBeNull();
  });

  it('says so when the metrics could not be loaded, and tries again', () => {
    render(<Page state="failed" />);
    expect(screen.getByRole('alert')).toHaveTextContent("The metrics couldn't be loaded.");
    expect(screen.queryByRole('checkbox')).toBeNull();
    press('Try again');
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('shows no menu while loading, before a model is known, or when there are none', () => {
    const { rerender, container } = render(<Page state="loading" />);
    expect(screen.getByText('Loading metrics…')).toBeInTheDocument();
    rerender(<Page state="waiting" />);
    expect(container).toBeEmptyDOMElement();
    rerender(<Page groups={[]} />);
    expect(screen.getByText(/no metrics for this type of model/)).toBeInTheDocument();
  });
});
