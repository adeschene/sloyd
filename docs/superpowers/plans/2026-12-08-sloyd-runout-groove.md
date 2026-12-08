# Run-out groove read-back (fu 493) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refine reads and re-cuts a dado whose groove runs out past the entering panel to the receiver's end, so a drawer
joined first and cornered second is no longer refused.

**Architecture:** A recorded `dado` choice gains an internal `runOut` list of ends; the dado recipe extends the groove to
the receiver's face at those ends; `gateUnjoin` tries a run-out reading only when today's reading does not prove.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-08-sloyd-runout-groove-design.md`

## Global Constraints

- No schema change; nothing stored changes shape (a groove is an ordinary `Cut`).
- `runOut` is produced ONLY by the read-back: never on the model's wire (joinery schema and parser unchanged), never by
  `defaultChoice`.
- Every design whose strict reading proves today reads and re-joins byte for byte as before (the run-out reading is a
  fallback, inv 41's exact gate unchanged).
- Run-out only along the RECEIVER's length axis (world), only to the receiver's own face (within `EPS`), recorded per end;
  `dado` only.
- Branch `runout-groove`; stage explicit paths; no `git stash`.

## Review Focus

1. A design that proves today (cabinet rabbets, half-laps, trimmed-back dados): must be unchanged — Task 2's fallback-only
   test plus the existing `unjoin` property and refine-joined suites.
2. One corner cut only (one end runs out): must read `runOut: ['max']` or `['min']` alone — Task 2 test.
3. A groove past the panel but short of the receiver's end: still refused — Task 2 test.
4. A run-out on an axis that is not the receiver's length: still refused — Task 2 test (a groove run out across the
   receiver's width).
5. A re-opened kept joint (the chooser replaces the dado): `changedKept` returns the drawer unjoined, never wrong — not a new
   path; covered by the existing (c) guard tests.

---

### Task 1: The dado recipe cuts a run-out

**Files:**
- Modify: `src/generate/joints/recipes.ts` (`JointChoice`, `dado`, the `'dado'` case and its `intoDovetails` probe)
- Test: `src/generate/joints/runOut.test.ts` (new)

**Interfaces:**
- Produces: `JointChoice.runOut?: readonly ('min' | 'max')[]` (world ends along the receiver's length axis);
  `RecordedJoint.choice` carries it unchanged (it is `Omit<JointChoice, 'site'>`).

- [ ] **Step 1: Failing tests** in `runOut.test.ts`, on a 13" Front (x 0..13) and a 12" bottom (x 0.5..12.5) entering it
  along Z (the probe's drawer, `findSites` + `applyJoints`):
  - `dado` with `depth: 0.1875`, no `runOut`: the Front's groove spans x 0.5..12.5 (stopped 1/2" at each end).
  - `runOut: ['min', 'max']`: the groove spans x 0..13 (`stopMin` and `stopMax` 0 along length).
  - `runOut: ['max']`: x 0.5..13. `runOut: ['min']`: x 0..12.5.
  - On a dovetailed 13" Front (pins at both ends) the `['min','max']` dado is applied, not skipped (the through-groove
    exemption of `dovetailCutRefusal`).
- [ ] **Step 2:** Run `npx vitest run src/generate/joints/runOut.test.ts`; expect the run-out cases to FAIL.
- [ ] **Step 3:** Implement: `dado` (and `dadoBoxes`' caller for the `intoDovetails` probe) take `runOut`; for each end set
  the groove's span on `axisDimensions(R).indexOf('length')`'s world axis to R's face at that end. No `runOut`: unchanged.
- [ ] **Step 4:** Run the test (PASS), then `npx vitest run src/generate` (all pass).
- [ ] **Step 5:** Commit `recipes.ts` and the test.

### Task 2: The read-back reads a run-out (fallback only)

**Files:**
- Modify: `src/generate/joints/unjoin.ts` (`readOnce`, `readWith`, `gateUnjoin`, the §3.1 ambiguity comment)
- Test: `src/generate/runOutRefine.test.ts` (new; scripted-model pattern of `dovetailsRefine.test.ts`)

**Interfaces:**
- Consumes: Task 1's `runOut`.
- Produces: `readOnce(flat, exclude, runOut: boolean)`; `readWith(flat, prefer, runOut = false)`; `readJoints` unchanged
  (strict).

- [ ] **Step 1: Failing tests** through `runRefine` with the model echoing the plain design:
  - Join the bottom (default choices), then cut the corners — through, half-blind, lipped dovetails, box joints: not refused;
    `joints.notJoined` undefined; `joints.kept` 2; every drawer part equal to the joined input but for cut ids; dovetails
    intact.
  - One corner (Front ↔ Left) cut: Refine not refused; the Front's recorded dado has one run-out end.
  - Hand-cut: a plain drawer (no corners) whose Front groove is lengthened by hand to run out at one end, and at both ends: not refused.
  - Still refused (`GATE_REFUSAL`): the groove lengthened past the panel but stopping 1/4" short of the Front's end; a
    groove whose pocket runs past the overlap across the Front's WIDTH.
  - Fallback only: on `joinedCase` (the cabinet fixture) `gateUnjoin`'s result equals `readJoints`' strict one, and no joint
    carries `runOut`.
- [ ] **Step 2:** Run; expect the Refine cases to FAIL with `GATE_REFUSAL`.
- [ ] **Step 3:** Implement: in `readOnce`'s grow pass with `runOut` true, a pocket may extend past `O` only on R's length
  axis, only to R's face at that end, and only when there is no waste cut (a dado); record the ends on the choice.
  `gateUnjoin`: read strictly; if that does not prove, read with `runOut` and use it when it proves; the rabbet-preference
  loop reads in the mode chosen.
- [ ] **Step 4:** Run the new tests, then `npx vitest run src/generate src/document` (all pass).
- [ ] **Step 5: Mutate.** Drop the read side (never set `runOut`), then the recipe side (ignore `runOut`): each turns a
  Refine test red. Restore.
- [ ] **Step 6:** Commit `unjoin.ts` and the test.

### Task 3: Docs

- [ ] `docs/module-map.md` (`unjoin.ts`, `recipes.ts` entries), `docs/follow-ups.md` (fu 493 status; residue), the spec's
  build amendments if any; full suite and `npm run build`; commit by explicit paths.
