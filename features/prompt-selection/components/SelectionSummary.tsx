import { Text } from 'opub-ui';
import type { Check, PickedPrompt } from '../types/prompt-selection';
import { checksLeftOut, countPerCheck } from '../utils/check-needs';
import styles from './prompt-selection.module.scss';

type SelectionSummaryProps = { picks: PickedPrompt[]; limit: number; checks: Check[] };

/** How many prompts are selected, how many more fit or are extra, and how many each check will judge. */
export function SelectionSummary({ picks, limit, checks }: SelectionSummaryProps) {
  const left = limit - picks.length;
  const wontRun = picks.filter(
    (pick) => checks.length > 0 && checksLeftOut(pick, checks).length === checks.length
  ).length;

  return (
    <div className={styles.summary}>
      <div role="status" className={styles.count}>
        <Text variant="bodyMd" fontWeight="semibold">
          {picks.length} of {limit} prompts selected
        </Text>
        <Text variant="bodyMd" color={left >= 0 ? 'subdued' : 'critical'}>
          {left >= 0 ? `${left} left` : `${-left} extra`}
        </Text>
      </div>
      {checks.length > 0 && (
        <ul aria-label="Prompts for each check" className={styles.checks}>
          {countPerCheck(picks, checks).map(({ name, label, count }) => (
            <li key={name}>
              <Text variant="bodySm">
                {label}: {count}
              </Text>
            </li>
          ))}
        </ul>
      )}
      {wontRun > 0 && wontRun < picks.length && (
        <Text as="p" variant="bodySm" color="critical">
          {wontRun} won&apos;t run without an expected answer.
        </Text>
      )}
    </div>
  );
}
