import { IconAlertCircleFilled } from '@tabler/icons-react';
import { Text } from 'opub-ui';
import styles from './prompt-selection.module.scss';

/** The yellow box that says how many prompts the evaluation can run, and why there is a limit. */
export function PromptLimit({ limit }: { limit: number }) {
  return (
    <div className={styles.limit}>
      <IconAlertCircleFilled size={18} className={styles.limitIcon} aria-hidden />
      <div>
        <Text as="p" variant="bodySm" fontWeight="semibold">
          {`Maximum test cases for your current selection: ${limit} input prompts`}
        </Text>
        <Text as="p" variant="bodySm">
          This limit adjusts based on how many sub-modules you&apos;ve chosen.
        </Text>
        <Text as="p" variant="bodySm">
          The test case limit helps keep evaluations efficient and reliable.
        </Text>
      </div>
    </div>
  );
}
