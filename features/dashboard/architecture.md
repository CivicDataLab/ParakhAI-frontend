# Evaluation page — a failed evaluation, and running it again

## Overview

The page of one evaluation (`components/EvaluationDetail/`), for makers and evaluators: its details, progress,
results, review and downloads. This doc covers one part in full: **what a failed evaluation shows, and how it is
edited and run again**. The rest isn't described yet. The page talks only to ParakhAPI, whose side is in its
`apps/model_audits/architecture.md`, "a run that fails, and running it again".

## Submodule map

| Piece                                                                    | Triggered by                                                    |
| ------------------------------------------------------------------------ | --------------------------------------------------------------- |
| Why it failed (`components/EvaluationFailedBanner.tsx`)                  | an evaluation that stands failed; a draft that failed before    |
| Earlier failed runs (`components/EarlierRuns.tsx`)                       | any evaluation with a failed run besides the one shown above it |
| "Edit and run again" (`components/EvaluationDetail/EditAndRunAgain.tsx`) | an evaluation that stands failed                                |

---

## Submodule: a failed evaluation

### Trigger

Opening an evaluation whose status is failed, or watching one fail while the page is open.

### Purpose

A person should learn why it failed and what they can do, in words that need no knowledge of the platform's
code, and get back to work on the same evaluation in one click (user, 2026-12-24).

### Flow (English)

1. Show "What went wrong" and "What you can do", both worded by the backend.
2. "Edit and run again" sits where Submit is on other evaluations. "Back to List" stays at the top, as elsewhere.
3. When the failed run had saved answers from the model, ask first: editing clears them.
4. Turn the evaluation back into a draft and open it in place of this page, so the browser's Back goes to the list.
5. The draft shows which run failed, when, why and what to do, above its settings.
6. From then on, whatever its status, the evaluation lists its earlier failed runs under its details.

### Helpers

- `EvaluationDetail/hooks/use-reopen-evaluation.ts`: `useReopenEvaluation({ auditId, orgId, draftHref })` gives
  `reopen`, `isOpening` and `problem`. The button is off while it is opening.
- `utils/evaluation.ts`: `describeFailedRun(run)`, "Run 1 failed on 24 Dec 2026, 3:00 pm";
  `getDraftHref(listHref, audit, isMaker)`, where a draft opens. An evaluator's page also needs the model.

### Data contract

`failedRuns` of the `audit` query (`FAILED_RUN_FIELDS`, type `FailedRun`), oldest first; the last one is the
current failure while the evaluation stands failed. `errorMessage` isn't shown for a failed evaluation.

### Data store

n/a — the backend stores it.

### Failure modes & reruns

- **It can't be opened again:** the reason above the button, which can be pressed again. A network error's own
  text is never shown, because it can carry the whole response.
- **Another tab opened it already:** the backend says yes again, and the draft opens.
- **No reason came with it:** only "Evaluation failed", and the button.

### Load & cost

One request. The new run costs what a first run does.

### Security

Reasons are shown as plain text. The backend decides who may open it again; the button alone gives nothing.

### Outside-systems contract

No contract change: the browser never calls CivicDataSpace for this.

### Tests

- **Component:** the reason, the way out and no raw error; one "Back to List" and no Submit; opening for a maker and
  for an evaluator; asking first, changing one's mind and going on; one request for several clicks; a refusal and a
  lost connection; earlier runs on a completed and on a failed evaluation
  (`testing/features/dashboard/components/`). The draft's side is in the evaluation page's own test.
- **Against a real backend, and in a browser:** not done; see the checklist.

### LLM-judge points

n/a — all assertions are deterministic.

### Visual checklist

As a maker and as an evaluator, at desktop and mobile width:

- A failed evaluation: the two parts are easy to tell apart, a reason with several lines keeps them, and the
  button sits at the bottom right with nothing beside it.
- The question before clearing answers fits a phone, and its buttons don't wrap badly.
- "Opening..." doesn't move the button.
- The draft: the reason sits between the name and the settings without pushing them out of sight.
- A completed evaluation with one and with three earlier failed runs.

### Deploy order

Backend first: the page asks for a field an older backend doesn't have. Roll back the frontend first.

---

## Limitations & future work

- Prompts added by uploading a file aren't stored, so they have to be uploaded again. Typed ones are kept.
- An evaluation in draft that is opened by its old address still shows the evaluation page, not the draft.
