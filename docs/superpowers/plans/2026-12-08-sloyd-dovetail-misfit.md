# Dovetail misfit notes (fu 514) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A dovetail whose stored depth no longer matches its partner says so in its part's Dovetails section and on the cut
list. One decider finds these cases.

**Architecture:** A pure decider `dovetailMisfits(boards)` lives in `src/document/dovetails.ts`. It pairs corners with the
planner's own `cornerCandidate` and the dovetail kind (lip-aware), and compares each end's stored `depth` with the depth the
planner would write today. Two readers consume it: `DovetailsPart` (one note per misfit) and `buildCutList` (one optional
sheet warning, absent when there is none). The design check, Generate, the row keys, setup lines and benches are untouched.

**Tech Stack:** TypeScript, React, Vitest. No schema change.

**Spec:** `docs/superpowers/specs/2026-12-08-sloyd-dovetail-misfit-design.md` (approved 2026-12-08). Read it first.

## Global Constraints

- No `checkDesign` change, no new `Violation` kind, no `DESIGN_SCHEMA` change, no schema bump.
- Byte for byte: a dovetail-free document and a document whose dovetails all fit produce the same `CutList` as today, with no
  `dovetailMisfits` key (never `[]`, never `undefined`), the same row keys, setup lines and benches. The Dovetails section
  shows no new note.
- Lengths become text only through `units/length.ts` with the document's `Units` (inv 52). The strings are assembled in
  `dovetailText.ts`, never in a component (inv 19's spirit).
- A fresh array is never returned from a Zustand selector. Compute in `useMemo` in the component (inv 43/55).
- The `→ units` edge rule: `dovetailText.ts` already imports `units`; `dovetails.ts` must not gain a `units` import for this.
- Tolerance: a misfit is `|stored − wanted| > EPS` (1e-9; `wanted` is a computed difference, inv 22).
- Commit to branch `dovetail-misfit` (created off master by the controller); stage explicit paths only; never `git stash`.
- `npm run build` must pass before any claim that it compiles (`npm test` does not typecheck).

## Review Focus

1. **A lipped corner.** A kindless `cornerCandidate` does not find it (measured). A test must go red when the kind is
   dropped from the pairing (Task 1, test "lipped").
2. **A faulted dovetail** (for example a half-blind pins part thinned until `lap >= thickness`). It already has a fault note
   and builds nothing, so it must not get a second, misfit note (Task 1, test "faulted").
3. **A part with dovetails at both ends, only one corner stale** (front thinned: each side's min end is stale, the max end at
   the back is not). Only the stale end is reported (Task 1, the table tests assert exact lists).
4. **A mirrored copy of a dovetailed assembly.** World parts read their dovetails through the mirror's flags, so the
   part-local `end` must match `endFacing` on the world board (Task 1, test "mirrored copy").
5. **Metric units.** The note and the warning print mm through `formatLength` (Task 2 and Task 3 each have one metric test).

---

### Task 1: The decider `dovetailMisfits`

**Files:**
- Modify: `src/document/dovetails.ts` (add the export near `builtDovetails`, plus a module-local pairing kind)
- Test: `src/document/dovetailMisfits.test.ts` (create)

**Interfaces:**
- Produces:
  ```ts
  export interface DovetailMisfit {
    part: string;      // world part id carrying the stale dovetail
    dovetail: string;  // that dovetail's id
    partner: string;   // world part id at the corner
    stored: number;    // its stored depth
    wanted: number;    // the depth a re-plan would write today
    lap: number | null; // the pins entry's lap when this is a TAILS end of a half-blind or lipped corner; else null
  }
  export function dovetailMisfits(boards: readonly Board[]): DovetailMisfit[];
  ```
  `boards` are WORLD parts: `worldParts(doc)` or a `FlatDocument`'s `boards`.

**The rule (decided; implement exactly):**
- Gate: keep only boards with `dovetailsOf(b).length > 0`. With fewer than two, return `[]` without pairing.
- For each unordered pair (in board order), `c = cornerCandidate(a, b, PAIRING)`, where `PAIRING = dovetailKind({ slope: 8,
  count: null, swap: false, joint: 'keep' })` (read `DovetailOptions` for any other required fields). `cornerCandidate` reads
  only `storedLip`, and that hook is opts-free; say so in a comment. Skip null.
- For each end `e` of `c.ends`: `dim = axisDimensions(e.part)[e.k]`, `end = endFacing(e.part, e.k, e.side)`, and its stored
  dovetail `d = dovetailsOf(e.part).find(x => x.dim === dim && x.end === end)`. Both ends must have one, with opposite
  `role`, and both must have `dovetailFaults(part, d).length === 0`; otherwise skip the corner.
- `wanted`: for the pins end, `e.depth` (the other part's thickness, `reach`'s own number). For the tails end,
  `e.depth − (pinsDovetail.lap ?? 0)`. The re-plan reads the stored PINS lap (`dovetailCornerStyle`, `storedLap`); this is
  the same inset `planCorners` applies.
- Report `{ part: e.part.id, dovetail: d.id, partner: other.part.id, stored: d.depth, wanted, lap }` when
  `Math.abs(d.depth − wanted) > EPS`. `lap` is `pins.lap ?? null` on the tails end, else `null`.
- Order: pairs in board order, then `c.ends` order.

- [ ] **Step 1: Write the failing tests** in `src/document/dovetailMisfits.test.ts`. Use `dovetailedDrawer` from
  `./jointCalloutFixtures` (ids `f b l r`; sides `l r` take the tails; front and back 3/4", sides 1/2"). Use a local helper
  `thick(doc, id, t)` that maps `doc.boards` to set one board's `thickness` (the min corner is kept, as Properties does).
  - `'a fitting drawer has none, in every style'`: `dovetailMisfits(worldParts(dovetailedDrawer({ joint })))` is `[]` for
    `'through'`, `'half-blind'`, `'lipped'`.
  - `'through, Front thinned to 1/2": each side's Front end, 3/4" stored, 1/2" wanted'`: the result is exactly two entries,
    `{ part: 'l', partner: 'f', stored: 0.75, wanted: 0.5, lap: null }` and the same for `'r'`, with `dovetail` the id of that
    side's dovetail at the Front's end (look it up; do not hard-code). The Back's ends are absent.
  - `'through, Side left thinned to 3/8": the Front's and Back's pins at Side left'`: exactly two entries, parts `f` and `b`,
    partner `l`, `stored: 0.5, wanted: 0.375, lap: null`.
  - `'half-blind, Front thinned to 5/8": tails wanted 3/8" (lap 1/4")'`: parts `l` and `r`, `stored: 0.5, wanted: 0.375,
    lap: 0.25`.
  - `'lipped'`: the same as half-blind on `dovetailedDrawer({ joint: 'lipped' })`, `wanted: 0.375, lap: 0.25`. Comment: this
    test is what goes red if the kind is dropped from the pairing.
  - `'thickened, both ways'`: Front to 1": sides `wanted: 1`; Side left to 3/4": `f` and `b` at `l`, `wanted: 0.75`.
  - `'faulted: a half-blind front thinned to its lap reports nothing for the front'`: half-blind, Front thickness `0.25`
    (lap 0.25, so the pins fault `lap`). The result has no entry with `part: 'f'`, and none for the sides at `f` (the corner is
    skipped because one end is faulted).
  - `'a re-plan clears it'`: thin the Front to 1/2", then `applyDovetails(doc, dovetailPlan(doc, ['f','b','l','r'], { slope: 8,
    count: 3, swap: false }))` (throw on a string). `dovetailMisfits` is `[]`.
  - `'mirrored copy'`: put the drawer's four boards in a definition placed twice, the second instance `mirrored: true` (see
    `Instance` in `types.ts` and how `treeEdit.test.ts` builds instances), and thin the definition's Front to 1/2". Each
    placement's two sides are reported once each (4 entries), and every `part` is a world id from `worldParts`.
  - `'a dovetail-free document pairs nothing'`: spy on nothing; just assert `[]` for `createDocument` plus two plain boards
    that do form a corner.
- [ ] **Step 2: Run them and confirm they fail.** `npx vitest run src/document/dovetailMisfits.test.ts`. Expected: FAIL,
  `dovetailMisfits` is not exported.
- [ ] **Step 3: Implement `DovetailMisfit` and `dovetailMisfits` in `src/document/dovetails.ts`** per the rule above. Add a
  JSDoc stating that it is THE misfit decider (inv 62), that the oracle is the planner's own corner pairing, and why the kind
  is needed (stored lips). Import `cornerCandidate` from `./cornerPlan` and `endFacing` and `axisDimensions` from
  `./geometry` if they are not already imported.
- [ ] **Step 4: Run them and confirm they pass.** Same command. Then mutate: replace `PAIRING` with no kind and confirm
  `lipped` goes red. Drop the `dovetailFaults` filter and confirm `faulted` goes red. Restore both.
- [ ] **Step 5: Perf guard.** Add `'perf: the decider on the dovetailed drawer stays under 3× its measured median'` in the
  same file. Use the minimum of 9 runs of `dovetailMisfits(worldParts(thinnedDrawer))`. Measure the median quiet first and
  write the bound as `3 × median`, with the measured number in a comment (inv 50: the minimum of 9, bound never raised).
- [ ] **Step 6: Do not run `src/exports.test.ts` yet**: the new export has no production importer until Task 2, which runs it.
- [ ] **Step 7: Commit.**
  `git add src/document/dovetails.ts src/document/dovetailMisfits.test.ts && git commit -m "feat(dovetails): dovetailMisfits, the one misfit decider (fu 514)"`

### Task 2: The Dovetails section note

**Files:**
- Modify: `src/document/dovetailText.ts` (one export)
- Modify: `src/panels/Dovetails.tsx` (`DovetailsPart`)
- Test: `src/document/dovetailText.test.ts` (append, or create if absent) and `src/panels/Dovetails.test.tsx` (append)

**Interfaces:**
- Consumes: `dovetailMisfits`, `DovetailMisfit` (Task 1).
- Produces: `export function dovetailMisfitNote(m: DovetailMisfit, partnerName: string, units: Units): string`.

**Copy (exact, Global Constraints apply; the copy review may change it later):**
- `lap === null`: `` `Cut ${L(stored)} deep for ${partner}, which is now ${L(wanted)} thick — select both parts and Dovetail them again.` ``
- `lap !== null`: `` `Cut ${L(stored)} deep for ${partner}, which now takes ${L(wanted)} (its lap ${L(lap)}) — select both parts and Dovetail them again.` ``

  `L` is `formatLength(x, units)`.

- [ ] **Step 1: Failing text tests.** `dovetailMisfitNote({ ...m, stored: 0.75, wanted: 0.5, lap: null }, 'Front',
  'imperial')` equals `Cut 3/4" deep for Front, which is now 1/2" thick — select both parts and Dovetail them again.` The lap
  form with `0.5, 0.375, 0.25` equals `Cut 1/2" deep for Front, which now takes 3/8" (its lap 1/4") — select both parts and
  Dovetail them again.` Metric: `stored 0.75, wanted 0.5` reads `Cut 19 mm deep for Front, which is now 13 mm thick — …`.
  Confirm the exact mm strings against `formatLength` before pinning (the `units` tests are authoritative).
- [ ] **Step 2: Run and see them fail.** `npx vitest run src/document/dovetailText.test.ts`.
- [ ] **Step 3: Implement `dovetailMisfitNote`.**
- [ ] **Step 4: Failing panel test** in `src/panels/Dovetails.test.tsx`, following that file's existing harness for
  `DovetailsPart`. Load `dovetailedDrawer()` with the Front thinned to 1/2" into the store (`replaceDocument`) and select
  `Side left`. Exactly one `role="status"` element has the note text naming `Front`. With the fitting drawer, no element
  matches `/select both parts and Dovetail them again/`.
- [ ] **Step 5: Implement in `DovetailsPart`.** Read `doc` with `useStore((s) => s.doc)`. Compute
  `useMemo(() => dovetailMisfits(worldParts(doc)).filter(m => m.part === board.id), [doc, board.id])` BEFORE the early return
  (hooks). Use `displayNames(doc)` for the partner name. Render each note as
  `<p className="field-note" role="status">` directly under its dovetail's row; match `m.dovetail` to the row's `d.id`.
  Check how the component maps rows (`list.map`) and place the note inside that row's fragment.
- [ ] **Step 6: Run** `npx vitest run src/panels/Dovetails.test.tsx src/document/dovetailText.test.ts src/document/dovetailMisfits.test.ts src/exports.test.ts src/layers.test.ts`.
  Expected: PASS.
- [ ] **Step 7: Commit** the four touched files with `feat(dovetails): a misfit note in the Dovetails section (fu 514)`.

### Task 3: The cut-list warning

**Files:**
- Modify: `src/document/cutlist.ts` (`CutList` type, `buildCutList`)
- Modify: `src/document/dovetailText.ts` (one export)
- Modify: `src/panels/CutList.tsx` (render in the header, after `list.notes`)
- Modify: the cut-list stylesheet that defines `.sheet-units-note` (find it with grep), adding `.sheet-warning`
- Test: `src/document/cutlist.dovetails.test.ts` (append), `src/panels/CutList.test.tsx` or the nearest existing CutList
  panel test (append)

**Interfaces:**
- Consumes: `dovetailMisfits` (Task 1).
- Produces: `CutList.dovetailMisfits?: string` (the whole warning sentence; the key is absent when there are none) and
  `export function dovetailMisfitWarning(groups: { partner: string; parts: string[] }[]): string`.

**Copy (exact):** `` `These dovetails no longer fit their partner, so their lines and bench drawings below show the old depth: ${list}. Dovetail those corners again before cutting.` ``
`list` joins one `` `${nameList(parts)} (at ${partner})` `` per group with `, `. Groups follow partner first-seen order, and
each group's parts are in first-seen order without duplicates. Use the existing `nameList` (it lives in
`src/panels/RepairNotice.tsx`; `document` must not import `panels`). Write an equivalent private joiner in `dovetailText.ts`
that gives `A`, `A and B`, `A, B and C`, and pin it against `nameList`'s output in a test.

- [ ] **Step 1: Failing tests** in `cutlist.dovetails.test.ts`:
  - `'a fitting drawer has no dovetailMisfits key'`: `'dovetailMisfits' in list` is false, in every style.
  - `'Front thinned: the warning names both sides at Front'`. The value equals
    `These dovetails no longer fit their partner, so their lines and bench drawings below show the old depth: Side left and Side right (at Front). Dovetail those corners again before cutting.`
  - `'rows, keys, setup lines and benches are unchanged by a misfit'`. Build the cut list of the thinned drawer, delete
    `dovetailMisfits`, and compare `groups` with the same drawer built through a document whose decider is bypassed. Simpler
    and sufficient: assert the Sides' row `setup` still contains `3/4" deep` and its `benches` length is unchanged. That
    pins that nothing was rewritten.
  - The names come from the FLAT document (path names): in an assembly `Drawer`, the warning reads `Drawer › Side left`
    (whatever `flatDocument` names them).
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.** In `buildCutList`, compute `dovetailMisfits(doc.boards)` once. Map ids to names through the
  flat boards' `name`. Group by partner and spread `...(text ? { dovetailMisfits: text } : {})` into the return object,
  after `looseTenons` and before `notes`. Then build the `dovetailMisfitWarning` text.
- [ ] **Step 4: Panel.** In `CutList.tsx`'s header, after the `list.notes` map:
  `{list.dovetailMisfits && <p className="sheet-warning" role="status">{list.dovetailMisfits}</p>}`. CSS `.sheet-warning`:
  the `.sheet-units-note` rules plus `font-weight: 600`; it must print (check the `@media print` block hides nothing new).
  Add a panel test: with the thinned drawer open, the sheet shows one `role="status"` element with the warning; with the
  fitting drawer, none.
- [ ] **Step 5: Run** the touched suites, then `npm test` (re-run quietly if only a timing guard fails) and `npm run build`.
  Expected: all pass. Record the new test total.
- [ ] **Step 6: Commit** the touched files with `feat(cutlist): warn when dovetails no longer fit their partner (fu 514)`.

### Task 4 (controller): Docs and browser check

Not dispatched; the controller does this after the final whole-branch review.

- [ ] `docs/invariants.md` inv 62: add the misfit clause in full. `dovetailMisfits` is THE misfit decider; its oracle is the
  planner's corner pairing with the kind; its readers are notes only, never a check kind; a fitting document is byte for
  byte as before. Add the same clause condensed to CLAUDE.md inv 62.
- [ ] `docs/module-map.md`: `dovetails.ts` (the decider) and `dovetailText.ts` (two strings).
- [ ] `docs/follow-ups.md`: fu 514's Status line goes to DEPLOYED once deployed. New entries: an orphaned dovetail (spec
  non-goal 3); box joints' stale fingers, to measure first (non-goal 4); the check-panel silence on a half-blind
  cut-through (Claude's call 1).
- [ ] `docs/browser-verification-dovetail-misfit.md` (spec §5), run on the dev server in the user's Chrome.
- [ ] CLAUDE.md test count.
