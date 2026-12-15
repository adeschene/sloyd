# A bolt type declares its length (fu 1093) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Bolt and nut preset's bolt type stores `bolt: { size, length }` (schema 66); a Holes row whose linked bolt no longer fits shows a note and a `Use X bolts` button that relinks it.

**Architecture:** One field on `HardwareType`, validated field-by-field in both validators. `boltHardware.ts` stays the ONE home of bolt numbers: `boltLength` by declared size, a new `boltFit`, `boltHardwarePlan` declaring and skipping mismatched declarations, and `boltRelinkPlan` for the button. The store gains `relinkBolt` (one edit); `Holes.tsx`' `TakesBlock` renders the note from `holeText.ts` sentences.

**Tech Stack:** TypeScript, React, Zustand, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-15-sloyd-bolt-length-design.md` (approved: "Design and wording approved, build it yourself").

## Global Constraints

- `HardwareType.bolt?: { size: '5/16' | 'M8'; length: number }`, inches, finite > 0; never `undefined`; written after the markers, before `weight`.
- `isCountedType` and `sameMarker` unchanged (a declaration, not a marker).
- Copy, verbatim: `This ${L} bolt is now too short to take the washer and nut.` / `This ${L} bolt now stands out past the far counterbore.` / button `Use ${P} bolts`, aria-label `Use ${P} bolts on this row`. `L`, `P` via `formatLength(·, doc.units)`.
- A bolt type's NAME is formatted in the declared size's system: the document's units if of that system, else `'in'` for 5/16 and `'mm'` for M8.
- `CURRENT_VERSION` 66; no step; the v66 harm comment beside v65's.
- Nothing is ever read from a type's name (inv 55).

## Review Focus

1. A renamed stale type: the button must never relink a row to its own stale type, nor delete the only bolt link (Task 2 test `relink skips a type declaring another bolt`).
2. Units switch with a fitting bolt: no note; relink after a switch finds the preset's type by name (Task 2 tests `no note after a units switch`, `relink after a units switch reuses the inch type`).
3. A row edited to no longer be a bolt row (exit counterbore unticked): no note, no throw (Task 2 `boltFit null on a non-bolt row`).
4. A row linking a declared bolt AND the target already linked: stale link removed, existing kept with its count (Task 3 store test).
5. A Shape's placement: the relink edits where the row lives (Task 3 test via `oneEditPerTarget`, as `setHoleHardware`).

---

### Task 1: The field, the loader, schema 66

**Files:** Modify `src/document/types.ts` (HardwareType), `src/document/document.ts` (`validateHardwareTypes`, `validateHardwareLibrary`, v66 comment, `CURRENT_VERSION`), every test pinning 65 as current. Test: `src/document/boltDeclaration.load.test.ts` (new).

**Produces:** `HardwareType.bolt?: BoltDeclaration`, `export type BoltSize = '5/16' | 'M8'`, `export interface BoltDeclaration { size: BoltSize; length: number }` in `types.ts`.

- [ ] Tests: a v66 doc's type with a valid `bolt` round-trips; field dropped (type kept) for: non-object, unknown size, length 0 / -1 / NaN / string; extra keys stripped; `bolt` key order after markers before `weight`; library validator keeps a valid `bolt` and drops a malformed one; a 67 file is refused; `isCountedType({..., bolt})` is false.
- [ ] Run: `npx vitest run src/document/boltDeclaration.load.test.ts` → FAIL.
- [ ] Implement; bump to 66; fix every suite pinning 65 as current (`grep -rln "65" src --include=*.test.ts*` then run them).
- [ ] Run the touched suites → PASS. Commit.

### Task 2: The fit and the plans (`boltHardware.ts`)

**Files:** Modify `src/document/boltHardware.ts`, `src/document/holeText.ts` (`boltTypeName` takes the size). Test: `src/document/boltHardware.test.ts`.

**Consumes:** Task 1's types. **Produces:**
- `boltFit(row: HoleRow, T: number, decl: BoltDeclaration): 'short' | 'long' | null`
- `boltPick(row: HoleRow, T: number, size: BoltSize): number | null` (null when not a bolt row)
- `boltHardwarePlan(doc, row, faceDim, metric, library)` now returns `{ types, links, declare: { id: string; bolt: BoltDeclaration }[] }` (`declare` = existing project types that gain the declaration).
- `boltRelinkPlan(doc, board, rowId, staleTypeId, library): { types: HardwareType[]; declare: {id, bolt}[]; to: string } | null` (null when the stale type has no `bolt`, the row is not a bolt row, or the fit holds).
- `boltTypeName(length, units, size: BoltSize)` naming in the size's own system.

- [ ] Tests (5/16, hd 3/8, ed 1/2): T 1.5 → pick 1, `boltFit` of 1 null; T 2 → `'short'`, pick 1.5; T 1.25 → `'long'`, pick 0.75; a bolt equal to the proud fallback when the window is empty → null; at exactly `Lmin` → null (mutate the `- TOL`); `'long'` requires both clauses (mutate each away: a test where `> Lmax` but `<= pick` stays null); non-bolt row → null; M8 declaration in an inch doc judged with the M8 table. Plan: new bolt type carries `bolt`; nut/washer do not; library entry without `bolt` gains it, with its own keeps it; reused undeclared type appears in `declare`; a name-matched type declaring another bolt is skipped and a `uniqueName` type minted; relink after a units switch to mm reuses `5/16" × 1-1/2" hex bolts`.
- [ ] Run → FAIL. Implement. Run → PASS. Update the store's call site for the new return shape (declare applied in the same edit). Commit.

### Task 3: Store `relinkBolt` and the Holes note

**Files:** Modify `src/store/store.ts` (interface + `relinkBolt`; `addHoleRows` applies `declare`), `src/document/holeText.ts` (`boltFitText(fit, length, units)`, `boltUseLabel(pick, units)`), `src/panels/Holes.tsx` (`TakesBlock` gets the resolved board and library). Tests: `src/store/store.boltLength.test.ts`, `src/panels/Holes.boltLength.test.tsx`.

**Consumes:** Task 2. **Produces:** `relinkBolt(boardId: string, rowId: string, typeId: string): void`.

- [ ] Store tests: one undo restores; count and per kept; target already linked → stale link removed, existing kept; stale type kept in `hardwareTypes`; no-op (no undo entry) when the fit holds; read-only refused; Shape placement edits once per target.
- [ ] Panel tests: the exact sentences and button for short and long; no note when fitting, when the type has no `bolt`, after a units switch alone; clicking relinks and the note disappears.
- [ ] Run → FAIL; implement; → PASS; `npm run build` green. Commit.

### Task 4: Records

- [ ] inv 55 clause (full, condensed, CLAUDE.md line unchanged unless it needs it), `docs/versioning.md` 65→66 row, `docs/module-map.md` (`boltHardware.ts` entry, new tests), `src/exports.allow.json` untouched (new exports all imported). Full suite in a worktree; review; browser check `docs/browser-verification-bolt-length.md`; fu 1093 Status line.
