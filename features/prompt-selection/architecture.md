# Prompt selection

## Overview

Lets a person choose which prompts an evaluation runs: tick one or more CivicDataSpace prompt libraries,
and optionally pick and edit single prompts from them. It is part of the evaluation page, for makers and for
evaluators (`app/[locale]/dashboard/ai-maker/[orgId]/evaluations/components/NewEvaluationContent.tsx`), and
talks only to ParakhAPI. The rules about what runs live in the backend, described in its
`apps/model_audits/architecture.md`; this feature shows the same answer before Run is pressed.

## Submodule map

| Piece                                                           | Triggered by                                              |
| --------------------------------------------------------------- | --------------------------------------------------------- |
| The choice and its saving (`hooks/use-prompt-selection.ts`)     | opening the evaluation page                               |
| The list of chosen libraries (`components/ChosenLibraries.tsx`) | ticking a library in the page's table                     |
| The picker (`components/PromptPickerDialog.tsx`)                | "Choose prompts" on a library                             |
| The picked prompts (`components/PickedPromptsTable.tsx`)        | having picked at least one                                |
| Typed prompts as text (`utils/typed-prompts.ts`)                | "Add your own prompts", and opening a draft that has some |

---

## Submodule: the choice and its saving

### Trigger

`usePromptSelection({ auditId, orgId })`, called once by the evaluation page and passed down.

### Purpose

One owner for the libraries and picks. They used to be saved with the rest of the form and restored from three
places, one of them the browser's storage, and those copies could disagree.

### Flow (English)

1. Load what was saved, once. Until it has loaded, nothing can be changed or saved.
2. Show every change at once, and save the whole choice three seconds after the last one.
3. Send saves one at a time. A change made during a save is sent after it, so an older save never lands last.
4. Leaving the page or closing the picker saves straight away. Closing the tab with something unsaved asks first.
5. Run saves what the page shows and waits; if that fails, nothing runs.
6. A new evaluation has no id yet: its choice is kept and sent once it has one.

### Helpers

- `utils/one-save-at-a-time.ts` — `saveOneAtATime(save, pauseMs, onState)`: the pause, the order and what is unsaved.
- `utils/picks.ts` — tick, untick, edit, drop; `selectionProblem` (why it can't run), `describeRun` and
  `describeLibraryRun` (what will run), `columnsChecksNeed`.
- `utils/share-out.ts` — `shareOut(limit, available)`, the same split as the backend's `share_out`. Change both together.

### Data contract

Reads and writes `testDatasetIds` and `pickedPrompts` of `updateAudit`. No other code writes either.

### Data store

n/a — the backend stores it. Nothing is kept in the browser's storage.

### Failure modes & reruns

- **The saved choice didn't load:** a message with "Try again"; the libraries can't be ticked and Run is off. An
  empty answer counts as a failed load, because saving over it would wipe the person's picks.
- **A save fails:** the reason with "Try again", the choice stays on the page, and Back stays on the page too.
- **The evaluation itself is still opening, or didn't open in full** (or its checks didn't load): the page says
  so and never saves over the draft, on Back or otherwise. It used to replace the stored settings with a blank or
  default page.
- **Two tabs:** the last save wins.

### Load & cost

One request per pause in the changes; each carries the whole choice, up to 2 MB.

### Security

Prompts are shown as plain text everywhere, never as HTML or markdown. A failed request logs its address, message
and status, never what was sent (`lib/request-error.ts`), and only the backend's own words decide whether
someone is signed out, so a prompt containing "unauthorized" can't sign anyone out.

### Outside-systems contract

No contract change: the browser never calls CivicDataSpace for this.

---

## Submodule: the screens

### Trigger

A library is ticked in the "Select prompt libraries" table.

### Purpose

Shows what each library will run, and lets a person pick, edit and drop prompts.

### Flow (English)

1. Each chosen library has a line: how many of its first prompts will run, or how many were picked.
2. "Choose prompts" opens the picker: ten rows a page (up to a hundred), a search in the prompt or one other text
   column, a box per prompt and one for the whole page. Ticks stay when the page or the search changes.
3. At the limit, no more can be ticked, and the picker says why.
4. Picked prompts are listed below the libraries, each with Edit and Remove, marked "Edited" once changed, and
   marked when a check needs an answer it lacks.
5. "Use the first prompts instead", removing a library, or unticking it asks before dropping picks. Unpicking a
   prompt someone reworded asks too.
6. Run is off while the choice can't run, with the reason in words. A library nothing was picked from must have
   loaded, because a run fails on one that is gone; a library with picks runs from its picks.
7. A saved draft with typed prompts and no libraries opens on the typed prompts, not on an empty list of libraries.

The tables' columns never change while they are on screen: the cells read what changes from a context. A changed
column makes the table replace its cells, and someone using the keyboard would lose their place at every tick.

### Helpers

- `api/use-library-rows.ts` — `useLibraryRows(question)`, one page of prompts, kept five minutes; `useSettledText`.
- `api/use-chosen-libraries.ts` — `useChosenLibraries(orgId, ids)`, the details of each chosen library.
- `components/LibraryBox.tsx` — the tick box in the page's table of libraries, and the context it reads.
- `utils/library-files.ts` — what a library's files allow: `canPickFrom`, `canAllRun`, `missingColumns`.
- `EditPromptRowSheet`, from the evaluation page's playground, edits a picked prompt.

### Data contract

`promptDatasetRows` answers with a status; `FAILED` is treated as an error so it is never kept.

### Data store

n/a — react-query's memory only.

### Failure modes & reruns

A page that doesn't load: "Prompts couldn't be loaded." with "Try again". A library DataSpace can't list one by one
says so and still runs whole. A library whose details don't load can be retried or removed, and runs only if prompts were picked from it.

### Load & cost

One request per page or search, after a 300 ms pause in typing.

### Security

As above. DataSpace's own error text is never shown.

### Outside-systems contract

No contract change.

---

## Submodule: typed prompts as text

### Trigger

Typing prompts under "Add your own prompts", and opening a draft that has some.

### Purpose

The draft stores typed prompts as text, and a run sends that same text. The page and the backend must read it the same
way, or the page shows one prompt and another runs.

### Flow (English)

1. One prompt per line: prompt, expected answer, category, risk type, separated by commas.
2. A part with a comma, a quote or a line break in it is written in double quotes. Before, "Rice, wheat or maize?" was
   cut at its first comma.

### Helpers

`utils/typed-prompts.ts` — `writeTypedPrompts(prompts)`, `readTypedPrompts(text)`. The backend's counterpart is
`apps/model_audits/services/pasted_prompts.py`; change both together.

### Data contract

`configuration.pastedTestCases` on the draft, and `customTestInputs` when running.

### Data store

n/a — the backend stores it.

### Failure modes & reruns

Drafts saved before parts were quoted are read as they always were, so one cut at a comma stays cut.

### Load & cost

n/a — no outside calls.

### Security

Shown as plain text.

### Outside-systems contract

No contract change.

---

## Tests

- **Unit:** the split, picking within the limit, editing, reasons and wording, the order of saves, typed prompts
  written and read back (`testing/features/prompt-selection/utils/`).
- **Hook:** loading, a failed load, saving, a new evaluation, leaving (`testing/features/prompt-selection/hooks/`).
- **Components:** the picker's states, the page box, blank and repeated prompts, the keyboard keeping its place, the
  chosen libraries
  (`testing/features/prompt-selection/components/`).
- **Page:** restoring a draft, running, everything that blocks a run, a refused run, Back, a draft that didn't open (`testing/app/…/NewEvaluationContent.test.tsx`).
- **Client:** what a failed request logs, and who is signed out (`testing/lib/graphql-client.test.ts`).
- **In a browser:** n/a — by a person, below.

### LLM-judge points

n/a — all assertions are deterministic.

### Visual checklist

For a maker, and again for an evaluator opening an accepted assignment; at desktop and phone width:

- [ ] The libraries table: tick two, untick one; the lines below follow.
- [ ] A library's line: the run count, both buttons, and a long title wrapping cleanly.
- [ ] The picker while loading, with prompts, with no match, after a failed page, and at the limit.
- [ ] Long prompts and Hindi text in the picker and the picked list.
- [ ] Editing a prompt: the panel opens, saves, and the row shows "Edited".
- [ ] A check that needs answers: rows without one are marked, Run is off, and adding the answer turns it on.
- [ ] "Not saved yet", "Saving…" and "Saved" next to the heading.
- [ ] Reload the page: the same libraries, picks and edits.
- [ ] Keyboard only: tick, page, search, close the picker; focus returns to the button that opened it.
- [ ] A run that fails while loading prompts: the banner gives the reason and doesn't blame the model.

### Deploy order

After the backend, which adds the fields this uses.

---

## Limitations & future work

- The picker lists a library's first file with prompts only; every real library has one file.
- No "first / last / random N" picking and no combined filters: a hundred rows a page and one search cover it for now.
- Order comes from DataSpace, which promises none, so a row can move between pages. Ticks follow the prompt's
  content, so none is lost.
- Two tabs on one draft overwrite each other.
