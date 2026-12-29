import { Button, Text } from 'opub-ui';
import styles from './prompt-selection.module.scss';

/** Something went wrong: what, in plain words, and a way to try again when there is one. */
export function Problem({
  children,
  onRetry,
}: {
  children: React.ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div role="alert" className={styles.problem}>
      <Text variant="bodySm" color="critical">
        {children}
      </Text>
      {onRetry && (
        <Button kind="tertiary" size="slim" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
