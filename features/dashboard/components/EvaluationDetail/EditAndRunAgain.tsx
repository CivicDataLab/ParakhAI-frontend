'use client';

import { useState } from 'react';
import { Button, Dialog, Text } from 'opub-ui';
import { ACTION_BUTTON, PRIMARY_BUTTON } from './EvaluationActions';
import { useReopenEvaluation } from './hooks/use-reopen-evaluation';

type EditAndRunAgainProps = {
  auditId: string;
  orgId?: string;
  /** Where the evaluation opens as a draft */
  draftHref: string;
  /** Answers the failed run saved, which editing clears */
  answersSaved: number;
};

/**
 * The button a failed evaluation has in place of Submit: opens it again as a draft, asking first when saved
 * answers would be lost. Docs: ../../architecture.md
 */
const EditAndRunAgain = ({ auditId, orgId, draftHref, answersSaved }: EditAndRunAgainProps) => {
  const [isAsking, setIsAsking] = useState(false);
  const { reopen, isOpening, problem } = useReopenEvaluation({ auditId, orgId, draftHref });

  const confirm = () => {
    setIsAsking(false);
    void reopen();
  };
  const answers = answersSaved === 1 ? '1 answer' : `${answersSaved} answers`;

  return (
    <div className="flex w-full flex-col items-end gap-3 pt-4">
      {problem && (
        <div role="alert">
          <Text variant="bodyMd" color="critical">
            {problem}
          </Text>
        </div>
      )}
      <Button
        kind="secondary"
        disabled={isOpening}
        onClick={() => (answersSaved > 0 ? setIsAsking(true) : void reopen())}
        className={`${ACTION_BUTTON} ${PRIMARY_BUTTON}`}
      >
        {isOpening ? 'Opening...' : 'Edit and run again'}
      </Button>

      <Dialog open={isAsking} onOpenChange={setIsAsking}>
        <Dialog.Content
          title="Edit and run again?"
          footer={
            <div className="flex w-full items-center justify-end gap-3">
              <Button kind="secondary" onClick={() => setIsAsking(false)}>
                Cancel
              </Button>
              <Button kind="primary" onClick={confirm}>
                Clear and edit
              </Button>
            </div>
          }
        >
          <Text variant="bodyMd">
            {`The failed run saved ${answers} from the model. Editing clears ${
              answersSaved === 1 ? 'it' : 'them'
            }. Your settings and prompts stay as they are.`}
          </Text>
        </Dialog.Content>
      </Dialog>
    </div>
  );
};

export default EditAndRunAgain;
