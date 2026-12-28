# Prompt selection

## Overview

Lets a person put together the prompts an evaluation runs: from one or more CivicDataSpace prompt libraries, and
prompts of their own, in one selection with one limit (user, 2026-12-24). It is part of the evaluation page, for makers
and for evaluators (`app/[locale]/dashboard/ai-maker/[orgId]/evaluations/components/NewEvaluationContent.tsx`), and
talks only to ParakhAPI. The rules about what runs live in the backend, described in its
`apps/model_audits/architecture.md`; this feature shows the same answer, in the same words, before Run is pressed.

## Submodule map

| Piece                                                           | Triggered by                                             |
| --------------------------------------------------------------- | -------------------------------------------------------- |
| The choice and its saving (`hooks/use-prompt-selection.ts`)     | opening the evaluation page                              |
| A library's first prompts (`hooks/use-first-prompts.ts`)        | ticking a library in the page's table                    |
| The chosen libraries (`components/ChosenLibraries.tsx`)         | having ticked at least one                               |
| The box to choose prompts (`components/PromptPickerDialog.tsx`) | "Choose prompts" on a library                            |
| The selected prompts (`components/SelectedPrompts.tsx`)         | always there: counts, own prompts, editing, the download |

---

## Submodule: the choice and its saving

### Trigger

`usePromptSelection({ auditId, orgId })`, called once by the evaluation page and passed down.

### Purpose

One owner for the libraries and every selected prompt. They used to be saved with the rest of the form and restored from three
places, one of them the browser's storage, and those copies could disagree.

### Flow (English)

1. Load what was saved, once. Until it has loaded, nothing can be changed or saved.
2. Show every change at once, and save the whole choice three seconds after the last one.
3. Send saves one at a time. A change made during a save is sent after it, so an older save never lands last.
4. Leaving the page or closing the box saves straight away. Closing the tab with something unsaved asks first.
5. Run saves what the page shows and waits; if that fails, nothing runs.
6. A new evaluation has no id yet: its choice is kept and sent once it has one.
7. A draft from before this has its person's own prompts saved as text. They open as selected prompts, and the first
   save clears that text, so they can't come back beside themselves.

### Helpers

- `lib/one-save-at-a-time.ts` — `saveOneAtATime(save, pauseMs, onState)`: the pause, the order and what is unsaved. The
  rest of the page (name, modules, metrics) saves itself the same way, through `hooks/use-save-changes.ts`.
- `utils/choice.ts` — keeps libraries and prompts in step: picking a prompt chooses its library, and removing the last
  one of a library stops using it.
- `utils/picks.ts` — tick, untick, reword, a person's own prompt, `describePicks` ("First 20 prompts", "7 picked"), and
  `selectionProblem` (why it can't run).
- `utils/check-needs.ts` — how many prompts each check gets, and which check would get none.
- `utils/typed-prompts.ts` — `readTypedPrompts(text)`, for older drafts.

### Data contract

Reads and writes `testDatasetIds` and `pickedPrompts` of `updateAudit`. No other code writes either. A person's own
prompt has no `datasetId` and a key made up here. `method` is set while a library's picks are its first, last or random
ones, and cleared for the whole library once one is ticked or unticked by hand. `configuration.pastedTestCases`, the
older drafts' text, is read once and cleared, never written.

### Data store

n/a — the backend stores it. Nothing is kept in the browser's storage.

### Failure modes & reruns

- **The saved choice didn't load:** a message with "Try again"; the libraries can't be ticked and Run is off. An
  empty answer counts as a failed load, because saving over it would wipe the person's picks.
- **A save fails:** the reason with "Try again", the choice stays on the page, and Back stays on the page too.
- **The evaluation itself is still opening, or didn't open in full** (or its checks didn't load): the page says
  so and never saves over the draft, on Back or otherwise. It used to replace the stored settings with a blank or
  default page.
- **The page is rebuilt on the spot** (a developer's code change does it): the choice is asked for again. It used to get
  the answer from when the page was opened, and saved that over newer changes.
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

## Submodule: a library's first prompts

### Trigger

A chosen library that nothing is picked from: it was just ticked, or an older draft left it so.

### Purpose

Ticking a library is enough to use it: it starts with its first 20 prompts, or fewer when it or the room left is
smaller (user, 2026-12-24). They are ordinary picks, so a person sees them, and can reword, remove or download them.

### Flow (English)

1. Read each such library's prompts.
2. Pick the first 20 of each as they arrive, while there is room.
3. Until then the library's line says "Loading prompts…" and Run is off.

### Helpers

- `api/use-library-tables.ts` — `useLibraryTables(orgId, ids)`: a library's prompts with every column, kept five minutes.
- `utils/library-table.ts` — `toLibraryTable(answer)`, `whyEmpty(table)`.
- `utils/take-rows.ts` — `takeRows(method, count, rows)`: the first, last or random ones, in the library's order.

### Data contract

`promptDatasetRows` answers with a status; `FAILED` is treated as an error so it is never kept.

### Data store

n/a — react-query's memory only.

### Failure modes & reruns

A library that is gone, can't be listed, has no prompts, or finds no room says so, and Run stays off until it is removed
(or there is room). One that didn't load can be tried again. Picking the same prompts twice changes nothing.

### Load & cost

One request per library ticked; the box then opens without another. The largest library on dev is 6,000 prompts and
1.85 MB before compression.

### Security

As above. DataSpace's own error text is never shown.

### Outside-systems contract

No contract change.

---

## Submodule: the screens

### Trigger

The page's table of libraries, "Choose prompts", "Add your own prompt".

### Purpose

Shows what will run, how much more fits and what each check gets, and lets a person change it.

### Flow (English)

1. A yellow box says how many prompts fit with the chosen modules, above the libraries (user, 2026-12-24).
   Each chosen library has a line saying what was picked: "First 20 prompts", or "7 picked, 1 edited".
2. "Choose prompts" opens the box: every column of the library, a search in all of them or one, a filter on each column
   that has more than one value, 25 rows a page (up to a hundred), and a tick per prompt or for the page.
3. "Take" makes the first, last or random so many the ones selected here, 20 unless changed (user, 2026-12-24: adding to
   what was selected was confusing). It works on the prompts that match the search and filters, and leaves the
   library's other selected prompts alone, so 10 can be taken from each topic in turn. It goes up to all that match, or
   to the room that prompts from elsewhere leave.
4. Only the rows scroll. The search, the page buttons, the counts and Done stay in sight.
5. "Clear this library's 20" empties this library. If it is still empty when the box closes, it is no longer used.
6. Selected prompts are listed with where each came from, to edit or remove. "Add your own prompt" adds one, with an
   optional expected answer. "Download CSV" gives all of them, with the column names a prompt library uses.
7. The counts say how many are selected, how many are left or, in red, extra, and how many each check gets. Changing the
   modules or metrics never removes a selected prompt, even when fewer fit. A prompt without an expected
   answer is left out of Misinformation, not refused, and its row says so.
8. Run is off with nothing selected, with too many, while a library loads, or when a chosen check would get no prompts,
   with the reason in words.
9. Removing asks first when it would lose words someone wrote, or a library's prompts that were picked by hand.

The tables' columns never change while they are on screen: the cells read what changes from a context. A changed
column makes the table replace its cells, and someone using the keyboard would lose their place at every tick.

### Helpers

- `utils/find-rows.ts` — `filterableColumns(table)`, `findRows(table, columns, question)`. A column with 2 to 50 short
  values is filtered by choosing among them, others by words.
- `utils/selected-prompts-csv.ts`, `utils/save-as-file.ts` — the download. A cell a spreadsheet would run as a formula
  starts with an apostrophe.
- `components/PromptLimit.tsx` — the yellow box.
- `components/SelectionSummary.tsx` — the counts, on the page and in the box.
- `components/PromptForms.tsx` — writing and rewording a prompt.
- `components/LibraryBox.tsx` — the tick box in the page's table of libraries, and the context it reads.
- `api/use-chosen-libraries.ts` — the name of each chosen library.

### Data contract

n/a — see the choice and its saving.

### Data store

n/a.

### Failure modes & reruns

A library that doesn't load: "Prompts couldn't be loaded." with "Try again". One whose name doesn't load keeps its picks
and still runs.

### Load & cost

None while searching, filtering or paging: 10,000 rows of 11 columns are searched in 5 ms (measured 2026-12-24).

### Security

As above. The download guards against formulas, since a library's text is anyone's.

### Outside-systems contract

No contract change.

### Things to know about opub-ui

- `Dialog.Content` gives its `className` to the inside of the window. The window's size is set in `styles/globals.css`, by
  the `data-prompt-picker` attribute.
- A column filter opens outside the window: it needs its own place in front of it (`styles/globals.css`), and
  `LibraryPromptsTable` lets its list scroll, which the window would stop.
- An open filter doesn't close when another filter's button is pressed, because that button keeps its click to itself.
  `LibraryPromptsTable` moves the keyboard's place to the button, which closes it.
- The table names a filter after its column's heading only when that is plain text, and after the column's id otherwise.
  Input and Expected Output have an icon in theirs, so their ids are their names (`columnId`).
- A filter's pop-up repeats the heading as its title and starts at the first button in it. `UsedColumnHeading` leaves its
  icon out there, or the tooltip would open over the filter.
- A tooltip opens behind the window unless it is given a place in front (`styles/globals.css`).
- The table's bar of page buttons shrinks, and gets a scrollbar, unless it is told not to.
- The arrows of a number field are buttons that would submit a form, so `TakePrompts` isn't one.
- A filter's chosen values come back joined by commas, so they are sent as places in the list.

---

## Tests

- **Unit:** finding, filtering and taking prompts; how many each check gets; selecting within the limit; what the page
  says was picked; reasons in the backend's words; the download; older drafts' text; the order of saves
  (`testing/features/prompt-selection/utils/`).
- **Hooks:** loading, a failed load, saving, a new evaluation, leaving; a library's first prompts
  (`testing/features/prompt-selection/hooks/`).
- **Components:** the box and everything in it, the chosen libraries, the selected prompts, the keyboard keeping its place
  (`testing/features/prompt-selection/components/`).
- **Page:** restoring a draft, running, everything that blocks a run, a refused run, Back, a draft that didn't open (`testing/app/…/NewEvaluationContent.test.tsx`).
- **Client:** what a failed request logs, and who is signed out (`testing/lib/graphql-client.test.ts`).
- **In a browser:** n/a — by a person, below. Tests can't see layout, scrolling or what is in front of what.

### LLM-judge points

n/a — all assertions are deterministic.

### Visual checklist

For a maker, and again for an evaluator opening an accepted assignment; at desktop and phone width:

- [ ] Tick two libraries: each line says "Loading prompts…", then "First 20 prompts". Untick one; its line and prompts go.
- [ ] A library's line with a long title wraps cleanly, and its buttons don't move as prompts change.
- [ ] The box: only the rows scroll; the search, the page buttons, the counts and Done stay in sight, also in a low window.
- [ ] A library with many columns scrolls sideways, with the headings and the tick boxes staying put.
- [ ] A column's filter opens in front of the box, its list scrolls with the wheel, and the chosen filter shows above the table.
- [ ] Opening a second filter closes the first at once; the bar with the page buttons has no scrollbar of its own.
- [ ] The yellow box above the chosen libraries; its number follows the chosen metrics.
- [ ] Change a metric, wait a second and reload: the change is still there.
- [ ] A search or filter that finds nothing still shows the headings and the filters.
- [ ] In the box, the heading row is light violet with a line under it, also at the left above the tick boxes. The cells of
      Input and Expected Output are very light yellow, also in IndicSafe, which has its own "Prompt".
- [ ] The icon beside Input and Expected Output says only those are used, in front of the box, on pointing, by keyboard and
      on a press.
- [ ] "Download CSV" and "Add your own prompt" sit side by side at the right of the "Selected prompts" heading, the same
      size, with a gap between them; on a phone they wrap without touching.
- [ ] In the selected prompts, the prompt and answer are wide and From is narrow; on a phone the table scrolls.
- [ ] Choose more metrics than the prompts fit: every prompt stays, and the extra ones are counted in red.
- [ ] Take first, last and random; a number too high turns the field red and Select off.
- [ ] At the limit: boxes off, the reason shown, "Clear this library's …" frees places.
- [ ] The box while loading and after a library that failed to load.
- [ ] Selected prompts: libraries' and own together, long prompts, Hindi, "Edited", "Not used for Misinformation".
- [ ] The counts wrap cleanly with many checks.
- [ ] Add and edit a prompt; the expected answer can stay empty.
- [ ] The CSV opens in a spreadsheet with Hindi intact.
- [ ] Only prompts without answers and Misinformation chosen: Run is off with the reason; adding an answer turns it on.
- [ ] "Not saved yet", "Saving…" and "Saved" next to the buttons.
- [ ] Reload the page: the same libraries, prompts and edits. An older draft with typed prompts shows them once.
- [ ] Keyboard only: tick, page, search, filter, take, close the box; focus returns to the button that opened it.
- [ ] A run that fails while loading prompts: the banner gives the reason and doesn't blame the model.

### Deploy order

After the backend, which adds the fields this uses.

---

## Limitations & future work

- A library's first file with prompts is listed, up to 10,000 rows; every real library has one file and fewer rows.
- First and last follow the order DataSpace lists rows in, which has been the file's own so far but isn't promised.
- A person can't choose which checks a prompt is for: every check gets every prompt it can use (user, 2026-12-24: later).
- Own prompts are written one at a time; there is no upload.
- Two tabs on one draft overwrite each other.
