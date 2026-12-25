# Metric selection

## Overview

Where a person says what an evaluation checks: the metrics of a bulk evaluation, and in the playground the metric an
issue is about. Both show the same thing, every metric in sight under the name of its module, each with a tooltip that
says what it looks for (user, 2026-12-25). It talks only to ParakhAPI, which decides which metrics a type of model has and
writes the tooltips (`apps/model_audits/modules/metric_descriptions.py` there).

## Submodule map

| Piece                                                 | Triggered by                                                               |
| ----------------------------------------------------- | -------------------------------------------------------------------------- |
| Loading the metrics (`hooks/use-metric-groups.ts`)    | opening an evaluation, and "Try again"                                     |
| The bulk menu (`components/BulkMetrics.tsx`)          | the evaluation page, `NewEvaluationContent.tsx`                            |
| The metric of an issue (`components/IssueMetric.tsx`) | marking an answer as failed, `manual-evaluation/EvaluateOutputSection.tsx` |

---

## Submodule: loading the metrics

### Trigger

`useMetricGroups(orgId)`; the page calls its `load(modelType, scope)` once it knows both.

### Flow (English)

1. Ask the server for the metrics of this type of model and scope.
2. Turn the answer into groups to show, one per module. A module without metrics is left out.
3. If it fails, say so and offer to try again. No metrics are ever made up: the page used to show a default list with
   names the server doesn't know, and a run with those could only fail.
4. Of two loads, only the last one asked counts.

A saved draft loads its metrics while it opens. If that fails, the draft doesn't open and nothing of it is saved over.

---

## Submodule: the bulk menu

### Flow (English)

1. A new evaluation starts with nothing chosen (user, 2026-12-25: choosing a module used to choose all its metrics, and people
   had to take out the ones they didn't want).
2. One press adds or removes a metric. "Select all" and "Clear" do it for a module or for everything.
3. Without a metric the evaluation doesn't run, and the menu says to choose one.
4. A draft opens with the metrics it saved. One that is no longer on offer is dropped, and nothing takes its place.

### Helpers

- `utils/metric-groups.ts` — `readGroups` (the server's answer as groups), `chooseMetrics` (names to the chosen metrics by
  module), `chosenNames`, `withoutMetrics`.
- `components/MetricGroups.tsx` — the shared layout; the bulk menu puts checkboxes in it, an issue radio buttons.
- `components/common/InfoTip.tsx` — the icon with a tooltip, also used by the prompt tables.

### Data contract

The page keeps `Record<module, ChosenMetric[]>` with only modules that have a chosen metric, so the `modules` it saves with
`updateAudit` always follow from the `metrics`. `mandatoryInputs` travels along for the counts in
`features/prompt-selection/utils/check-needs.ts`.

---

## Submodule: the metric of an issue

An issue is about one metric, and a metric already used by another issue isn't offered again. The AI's help to write the
reason is off for a metric that needs an expected answer, which the playground doesn't have.

---

## Testing

`npx vitest run metric-selection EvaluateOutputSection NewEvaluationContent`

### To check by eye

- [ ] Bulk page: all metrics in sight, module names at the left, metrics beside them; on a phone the names go above.
- [ ] The whole rounded shape can be pressed, with a visible change when chosen; the info icon only opens its tooltip.
- [ ] Tooltips on pointing, by keyboard and on a press; long ones stay inside the window.
- [ ] No info icon where the server has no description yet.
- [ ] "Select all" and "Clear" for one module and for all; the count follows, and so does the number in the yellow box.
- [ ] Run with nothing chosen: the message stands under the heading.
- [ ] Choose, wait a second, reload: the same metrics are chosen.
- [ ] Playground: mark an answer as failed; the metrics take the full width above severity, reason and ideal output.
- [ ] Playground: a second issue doesn't offer the first one's metric.
- [ ] Keyboard only: Tab and Space in the bulk menu, arrow keys in the playground; the focus is easy to see.

### Deploy order

Works with today's backend. The tooltips show once the backend has the descriptions and has run `sync_registry`, which
every deploy does; the list is cached there for up to an hour.

---

## Limitations & future work

- Every chosen metric is checked on every prompt it can use; choosing metrics per prompt is for later (user, 2026-12-24).
