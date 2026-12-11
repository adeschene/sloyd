# Hardware for a selection that includes an assembly (fu 1030) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the multi-selection Hardware section (fu 407) also appears, and edits, when the selection includes assemblies; an assembly
takes the hardware on its OWN list (its definition's `hardware`), never on its parts.

**Architecture:** widen `setSelectionHardware` (store) to accept assembly ids (instance paths) beside part ids, writing parts through
`mapWorld` as today and each DISTINCT definition through `updateContainer`, all in one `edit()`. Widen `SelectionHardware`
(Hardware.tsx) to read holders (a part's typed entries, or an assembly's definition list) and mount it for any 2+ selection.

**Tech Stack:** TypeScript, React, Zustand, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-11-sloyd-selection-hardware-assemblies-design.md`

## Global Constraints

- No schema change; `hardware.ts` (inv 55's counter) is not touched.
- ONE undo entry per action; no `edit()` when nothing changes; `readOnly()` refuses first (inv 47).
- Two selected copies of one assembly → their definition written ONCE.
- Words, only when an assembly is in the selection: caption `on <k> of <n> items`, Remove aria `Remove <name> from the selected items`.
  An all-parts selection keeps `on <k> of <n> parts` / `Remove <name> from the selected parts` byte for byte.
- Single-part, single-assembly and project Hardware sections unchanged.

## Review Focus

1. An assembly AND a part inside the same definition selected together: both writes land (part entry in `d.boards`, assembly entry
   in `d.hardware`) in one edit — pinned in Task 1.
2. Two copies of one assembly + a root part: one definition write; the panel reads the copies as agreeing (no `on k of n` note when
   all have it) — pinned in Tasks 1 and 2.
3. A NESTED assembly path (`i1/i2`) selected beside a root part writes `d2.hardware` — pinned in Task 1.
4. A stranded type on an assembly's list can be removed with `null`, not set — pinned in Task 1.
5. `'missing'` skips an assembly that already has the type and leaves its count — pinned in Task 1.

---

### Task 1: Store — `setSelectionHardware` takes assemblies

**Files:**
- Modify: `src/store/store.ts` (`setSelectionHardware`, ~line 4151; its doc comment ~line 662)
- Test: `src/store/selectionHardware.store.test.ts`

**Interfaces:**
- Produces: `setSelectionHardware(ids: string[], type: string, count: number | null, mode?: 'all' | 'missing', adopt?: HardwareType)`
  — signature unchanged; an id may now be a world part id OR an assembly path (`instanceAt(doc, id) !== null`). Any other id → no write.

- [ ] **Step 1: Replace the test `a non-part id (an instance) is refused`** with the tests below, using `assemblyDoc()` from
  `../document/treeFixtures` (root part `r1`; assembly `i1` → `d1` holding `b1`, `b2` and nested `i2` → `d2` holding `b3`), with
  `hardwareTypes: TYPES` added. Helper `defHw = (id) => s().doc.definitions.find((d) => d.id === id)!.hardware`.
  - `an assembly and a part: one undo entry, the assembly's OWN list` — `(['r1','i1'], 'h-hinge', 2)`: `hw('r1')` and `defHw('d1')`
    equal `[{type:'h-hinge',count:2}]`; `b1`, `b2` (world ids `i1/b1`, `i1/b2`) hardware stays `[]`; past +1; undo → doc `toBe` before.
  - `a nested assembly path writes its own definition` — `(['r1','i1/i2'], 'h-screw', 3)`: `defHw('d2')` = `[{type:'h-screw',count:3}]`, `defHw('d1')` = `[]`.
  - `an assembly and a part inside it compose in one edit` — `(['i1','i1/b2'], 'h-hinge', 4)`: `defHw('d1')` and `hw('i1/b2')` both
    `[{type:'h-hinge',count:4}]`; past +1.
  - `two copies of one assembly: the definition is written once` — add `{...i1, id:'i9', name:'Drawer (1)'}` to `instances`;
    `(['i1','i9','r1'], 'h-hinge', 1)`: `defHw('d1')` = `[{type:'h-hinge',count:1}]` (length 1), past +1.
  - `'missing' keeps an assembly's existing count` — `setHardware({kind:'assembly',path:'i1'}, 'h-hinge', 3)` first;
    `(['r1','i1'], 'h-hinge', 1, 'missing')`: `defHw('d1')` = `[{type:'h-hinge',count:3}]`, `hw('r1')` = `[{type:'h-hinge',count:1}]`.
  - `refusals and no-ops with an assembly` — unknown id `(['r1','nope'], …)`, exploded (`setExplode(0.5)`), and a repeat of an applied
    count: doc `toBe` unchanged, past unchanged.
  - `a stranded type on an assembly is removable, not settable` — `d1.hardware = [{type:'h-gone',count:2}]` in the fixture;
    `(['r1','i1'], 'h-gone', 3)` → no change; `(['r1','i1'], 'h-gone', null)` → `defHw('d1')` = `[]`.

- [ ] **Step 2: Run** `npx vitest run src/store/selectionHardware.store.test.ts` — Expected: the new tests FAIL (assembly ids refused).

- [ ] **Step 3: Implement.** Partition `ids` into part ids (in `worldParts(doc0)`) and assembly paths (`instanceAt(doc0, id)`); any id in
  neither → return. Distinct definitions: first path per `definitionAt(doc0, p)!.id`. Inside ONE `edit((doc) => …)`: apply the
  existing `mapWorld` part pass (skip it when there are no part ids), then for each kept path `updateContainer(doc, path, …)` with
  `withHardwareUse(c.hardware, type, count)` (`'missing'`: skip when `c.hardware.some((u) => u.type === type)`). `edit()` already drops a
  no-op by document IDENTITY, but `updateContainer` always builds a new document: call it only for a definition whose
  `withHardwareUse` result is not `sameHardware` as its stored list, so a no-op returns the same object and adds no undo entry.
  `judgeHeld()` only when a part id was given. Update the action's doc comment (fu 1030: an assembly takes it on its own list,
  written once per definition).

- [ ] **Step 4: Run** the file again — Expected: all PASS. Mutate: (a) always call `updateContainer` → `refusals and no-ops with an
  assembly` FAILS (an undo entry for a repeat); (b) drop the part pass when an assembly is present → `an assembly and a part` FAILS.
  The per-definition dedup is a cost guard only (`withHardwareUse` is idempotent, so no test can see it); keep it, note it in the comment.

- [ ] **Step 5: Commit** `src/store/store.ts src/store/selectionHardware.store.test.ts` — `fu 1030: setSelectionHardware takes assemblies (own list, one write per definition)`.

### Task 2: Panel — the section over holders, mounted for mixed selections

**Files:**
- Modify: `src/panels/Hardware.tsx` (`SelectionHardware`, line 100)
- Modify: `src/panels/Properties.tsx` (`GroupProperties`: move `<SelectionHardware …/>` out of the `allParts &&` fragment, line ~574,
  still inside the outer `EditLock`, still after `Banding` for an all-parts selection)
- Test: `src/panels/SelectionHardware.test.tsx`

**Interfaces:**
- Consumes: Task 1's `setSelectionHardware` accepting assembly paths.
- Produces: `SelectionHardware({ ids, onNewHardwareType, hardwareLibrary })` — unchanged props.

- [ ] **Step 1: Replace the test `a selection with an assembly has no group Hardware section`** with (fixture: `assemblyDoc()` +
  `hardwareTypes: TYPES`, select `i1` then `r1`):
  - `a selection with an assembly shows the section; Add puts 1 on the part and on the assembly's own list` — Add `Screw`: `r1`'s
    hardware and `d1.hardware` = `[{type:'h-screw',count:1}]`, `b1`/`b2` unchanged; the field `Screw` reads `1`.
  - `with an assembly the caption counts items` — `d1.hardware = [{type:'h-hinge',count:2}]`: field `Hinge` mixed (placeholder `mixed`),
    text `on 1 of 2 items`; Remove button named `Remove Hinge from the selected items` empties `d1.hardware`.
  - `two copies of one assembly agree` — instances `i1` and a copy `i9` of `d1` (`d1.hardware` = Hinge ×2), select both: field `Hinge`
    reads `2`, no `on … of …` text, `+ Add hardware` → Hinge is `Already added`.
  - The existing all-parts tests stay untouched and must still see `parts`.

- [ ] **Step 2: Run** `npx vitest run src/panels/SelectionHardware.test.tsx` — Expected: the new tests FAIL.

- [ ] **Step 3: Implement.** In `SelectionHardware`, build `holders: (readonly HardwareUse[])[]` in a `useMemo` on `[doc, ids]`: per id,
  a world part's `hardware.filter((u) => u.row === undefined)`, else `definitionAt(doc, id)?.hardware ?? []` (an unknown id
  contributes nothing). Rows, `having`, `value` and `Already added` read `holders` (length `n`) in place of `parts`; `linked` still reads
  parts only. `noun = ids.every(isPart) ? 'parts' : 'items'` feeds the caption and the Remove aria label. Never return a fresh array
  from a selector (inv 43): keep reads in memos as now.

- [ ] **Step 4: Run** the panel file, then `npx vitest run src/panels src/store` — Expected: PASS. Mutate: hard-code `'parts'` → the
  `items` test FAILS; drop the move in Properties → the mixed-selection tests FAIL.

- [ ] **Step 5: Commit** `src/panels/Hardware.tsx src/panels/Properties.tsx src/panels/SelectionHardware.test.tsx` — `fu 1030: selection Hardware section for selections that include an assembly`.

### Task 3: Gate, docs, browser check

**Files:**
- Modify: `docs/follow-ups.md` (fu 1030 Status; new fu 1036 copy review, appended after fu 1035), `docs/module-map.md` (Hardware.tsx /
  store entry if it names "parts only"), the Owed index line for this round, `CLAUDE.md` test count line.
- Create: `docs/browser-verification-followups-2026-12-11h.md`

- [ ] **Step 1:** `npm test` (all) and `npm run build` — Expected: green; record the new test count.
- [ ] **Step 2:** fu 1030 `**Status:** BUILT 2026-12-11 on branch followups-2026-12-11h (NOT merged) …`; fu 1036: `Copy review: the words
  new in fu 1030` — `on <k> of <n> items`, `Remove <name> from the selected items`; `**Status:** open (to show the user before merge).`
- [ ] **Step 3:** Browser check on the dev server (user's Chrome, `localhost:5199`), on a DUPLICATE project: select an assembly + a part,
  Add a type, edit the count, Remove, undo; two copies of one assembly; Plans/cut list Hardware totals reflect the assembly entry ×
  placements. Record PASS/FAIL per check in the verification doc.
- [ ] **Step 4: Commit** the docs.
