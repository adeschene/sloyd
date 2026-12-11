# A Bow or Rounded corner between the shoulders (fu 417) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Bow or Rounded corner that joinery shifted onto a rail's shoulders reads as its preset again, and every Bow
write lands between the shoulders, never across a tenon.

**Architecture:** A new `document/shoulders.ts` finds each end's shoulder off the part's own features. Two things change in
`curves.ts`:
- The shape readers (`bowFields`, `cornerFields`) widen to any start offset.
- Two classifiers (`bowPlace`, `cornerPlace`) say whether a curve sits on the edge, on the run, across the shoulders or at a
  literal offset.

The writers (presets, kind change, row edits) write over the run. The model-facing readers keep today's strict reading.

**Tech Stack:** TypeScript, Vitest, React (panels). `npm test`, `npm run build`.

**Spec:** `docs/superpowers/specs/2026-12-11-sloyd-bow-between-shoulders-design.md` (APPROVED). Read it whole first,
including "Claude's calls".

## Global Constraints

- No schema change; `CURRENT_VERSION` stays 54. Nothing about a shoulder is stored.
- A document with no offset curve and no end shoulder is byte for byte as before in every output (inv 53's spirit; goal 5).
- Model-facing outputs are byte-identical: `curveWorld.ts` (`worldOf`, `worldCurves`), `curveDesignFaults.ts`, and
  `generated.ts` `restoreCurves` (spec D7).
- Layer order: `shoulders.ts` is in `document`, imports only `document` modules. Document-layer tests never import
  `generate/` (`src/layers.test.ts`).
- No change to `rebaseCurves`, joinery recipes, `unjoin.ts`, stretch or `resizeEnd` (spec Non-goals, D6a).
- Tolerance: `1e-9` for "the same bound" and "lands on the shoulder" unless Task 5's measurement says otherwise (spec D6).
- Wording in D5 is a PROPOSAL: put it in as written; it goes to the user's copy review before merge (Task 6).
- `npm run build` (tsc + eslint + vite) must pass. `npm test` does not typecheck.
- Work on branch `bow-between-shoulders` off `master`. Stage explicit paths. Never `git stash`.
- A new export must have a production importer, or `src/exports.test.ts` fails. Do NOT add to `src/exports.allow.json`: it
  only shrinks.

## Review Focus

1. **A Bow added BEFORE joinery, then a far-end tenon, then a Rise edit.** It must refit to the run and end at the far
   shoulder, not the grown edge. (Task 3, `curves.writers.test`)
2. **A rail with a hand end-rabbet on the curve's edge only (one cut, no tenon remainder issue).** It is admitted, as a
   single cut with one inner bound and one remaining rectangle. Pin that this is intended, so a later reviewer does not
   "fix" it. (Task 1)
3. **A metric rail (e.g. 457 mm) tenoned at both ends, Bow edited after joining, then `gateUnjoin`.** The gate must not
   refuse. (Task 5)
4. **Four Rounded corners on a part tenoned at one end.** Two corners are at the shoulder and two at the plain end. They
   must NOT collapse to "Round all four corners", because they are not the four corners of one rectangle; each keeps its
   own line. (Task 4)
5. **Undo noise.** Re-committing the same Rise on a Bow already on the run must make no undo entry: the written curve
   `sameCurve`s the stored one, so `updateCurve` sees no change. (Task 3)

---

### Task 1: `shoulders.ts`, the shoulder home

**Files:**
- Create: `src/document/shoulders.ts`
- Test: `src/document/shoulders.test.ts`
- Modify: `docs/module-map.md`: add a row to the ONE-homes table, and a file entry under `document/`.

**Interfaces:**
- Produces:
  - `export interface CurveEdge { dim: Dimension; side: CutFrom }` is the face a curve sits on.
  - `export function endShoulder(b: Board, d: Dimension, end: CutFrom, edge: CurveEdge): number | null` returns a local
    coordinate along `d`, measured from `d`'s min.
  - `export function runOf(b: Board, d: Dimension, edge: CurveEdge): { lo: number; hi: number; shouldered: boolean }`

**Rules** (spec D1, verbatim intent):
- **(a) Cuts.** From `cutsThatRemoveStock(b)`, take each cut's region (`cutRegion`) that satisfies all three:
  - along `d` it reaches the `end` face (min: `lo ≤ 1e-9`; max: `hi ≥ b[d] − 1e-9`);
  - it spans less than the whole of `d`;
  - on `edge.dim` it reaches `edge.side`'s face.

  Then:
  - With no such cut, (a) gives nothing.
  - Otherwise, every cut that reaches the `end` face along `d` must share ONE inner bound `s`, within 1e-9. This includes
    cuts that miss `edge`; a box joint's sockets disagree with nothing, but the next point catches them.
  - The stock left in the slab between `s` and the end must be zero or exactly one axis-aligned box. Compute it from
    `pocketCells(b)` restricted to the slab: the union of the remaining cells must equal its own bounding box.
  - If all of that holds, (a) gives `s`.
- **(b) Rect tenon.** When `d === 'length'` and `rectTenonAt(b, end)` exists, faulted or not, the shoulder is
  `end === 'min' ? t.length : b.length − t.length` on a square end. On an end with an angle cut, (b) gives nothing (Claude's
  call, under spec D1(b)'s "or null"; record it in the file's doc comment).
- **(c) Round tenon.** When `d === 'length'` and `tenonAt(b, end)` exists, faulted or not, the shoulder is `shoulderAt(b, t)`.
- **Combining.** If two or more sources give a value and they differ by more than 1e-9, the result is null. Otherwise it is
  the value from (a), else (b), else (c).
- **Fast path.** `b.cuts.length === 0 && !b.rectTenons && !b.tenons` returns null with no allocation.

- [ ] **Step 1: Write the failing tests.** Build parts with `createBoard`. Build cuts by hand, in the shape joinery's
  `tenonBoxes` makes: four wastes over the end slab, with cheeks `(t − tenon)/2` and shoulders `min(0.5, snap(w/4))`.
  `bandingVisible.test.ts` has a `tenonAt` cut helper to copy. Tests, each asserting the exact return value:
  - `shoulders: a joinery tenon at length min gives L` (rail 19 × 3.5 × 0.75, L = 1, edge width-min) → `1`.
  - `… at length max gives length − L` → `18`.
  - `… both ends: runOf is [1, 18], shouldered` → `{ lo: 1, hi: 18, shouldered: true }`.
  - `a stopped-dado notch on the curve's edge gives its inner bound`, and `the same notch on the opposite edge gives null`.
  - `a plain (uncut) end gives null; runOf is the whole edge, not shouldered` → `{ lo: 0, hi: 19, shouldered: false }`.
  - `box-joint sockets give null`: three sockets across the width at one end, depth 0.75, leaving fingers in pieces.
  - `a full-length rabbet along width-max gives null for a curve on width-min`, and the same for a curve along width.
  - `a single end rabbet on the curve's edge gives its bound` (Review Focus 2; the comment says it is intended).
  - `two end cuts with different depths give null`.
  - `a rect tenon (faulted or not) gives length − tenon length`; `a round tenon gives shoulderAt`.
  - `a rect tenon and cuts that disagree give null`.
  - `a metric rail (457 mm) tenoned 25 mm at both ends`: bounds equal `25/25.4` and `(457 − 25)/25.4` within 1e-9.
- [ ] **Step 2:** `npx vitest run src/document/shoulders.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** the three exports per the rules above. The doc comment states the edge-aware rule and its
  admits and refusals (spec D1(a) list).
- [ ] **Step 4:** Run the test again. Expected: PASS. Mutate it twice:
  - drop the "reaches `edge`" clause; the opposite-edge notch test must fail;
  - drop the one-box remainder test; the box-joint test must fail.

  Restore both.
- [ ] **Step 5: Commit.** `feat(shoulders): THE shoulder home (fu 417)`. `shoulders.ts` has no production importer until
  Task 2. If `exports.test.ts` fails, land Tasks 1 and 2 in one commit rather than touching the allow list.

### Task 2: Widen the readers and classify the place; keep model-facing paths strict

**Files:**
- Modify: `src/document/curves.ts`: `BowFields`, `bowFields`, `CornerFields`, `cornerFields`, `deriveCurveKind`,
  `curveKindChoice`, `curvePlacement`; new `bowPlace` and `cornerPlace`.
- Modify: `src/document/curveWorld.ts` (`worldOf`) and `src/document/generated.ts` (`restoreCurves`) only if Step 4's pin
  tests fail.
- Test: `src/document/curves.place.test.ts` (new); add pins to `curveWorld.test.ts` and `curveDesignFaults.test.ts`.

**Interfaces:**
- Consumes: `runOf`, `CurveEdge` (Task 1).
- Produces:
  - `BowFields` gains `start?: number`, present only when non-zero: the offset from the stored end, along `along`.
  - `bowFields(c, b)` reads the four-segment Bow shape at any `start` on the `along` coordinate (the across coordinate is 0),
    from either end. `from: 'max'` is present whenever the stored flag is max, at ANY start or span (spec D2 "From MAX").
    Its signature is unchanged.
  - `CornerFields` gains `start?: { dim: Dimension; at: number }`: one of u or v, non-zero.
  - `cornerFields(c)` reads the quarter circle at that offset. Its signature is unchanged.
  - `export type BowPlace = 'edge' | 'shoulders' | 'across' | 'short' | 'literal'`
  - `export function bowPlace(f: BowFields, b: Board): BowPlace`. Work in min-measured coordinates. The extent is
    `[lo, hi]` = `[start, start + span]`, mirrored when `from` is max. Run the checks in this order:
    1. `shouldered` and the extent equals `[run.lo, run.hi]` (1e-9) → `'shoulders'`.
    2. No `start`, `span === b[along]`, not shouldered → `'edge'`.
    3. No `start`, shouldered → `'across'`.
    4. No `start`, not shouldered, span short → `'short'` (today's resize case).
    5. Otherwise → `'literal'`.
  - `export type CornerPlace = 'corner' | 'shoulder' | 'literal'`
  - `export function cornerPlace(f: CornerFields, b: Board): CornerPlace`. With no `start` → `'corner'`. When
    `f.start.at` (min-measured) equals `endShoulder(b, f.start.dim, <that end>, <the corner's other edge>)` → `'shoulder'`.
    Else → `'literal'`.
- `curveKindChoice` and `curvePlacement` keep their signatures. `curvePlacement` keeps reading stored flags (inv 44).

- [ ] **Step 1: Write the failing tests** in `curves.place.test.ts`. Rail 19 × 3.5 × 0.75 with Task 1's hand tenon cuts.
  - `a Bow shifted by a min-end tenon reads as a Bow on the shoulders`: a Bow from `bowCurve` at span 18, shifted by
    `rebaseCurves(b, 'length', 'min', 1)`. Expect `bowFields` to equal `{ …, span: 18, start: 1 }` and `bowPlace` to be
    `'shoulders'`.
  - `… far-end tenon: start absent, place shoulders`.
  - `… both ends`.
  - `a MAX-measured Bow joined at each end and both reads shoulders`: use `mirrorCurveCut` on the Bow.
  - `a whole-edge Bow on a tenoned rail is across`.
  - `a start-0 short Bow on a plain rail is short`.
  - `a Bow at start 2 on a plain rail is literal`.
  - `a corner shifted by a min-end tenon is at the shoulder`, and `a corner at an offset no shoulder explains is literal`.
  - `deriveCurveKind reads all of these as bow / corner`.
  - Byte-for-byte: for every curve in `curveFixtures.ts` and `sweepFixtures.ts`, the widened `bowFields` and `cornerFields`
    return the same object as before, with no `start` key. Compare against literal expectations, not the code under test.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** In `bowFields`, the old `fromOf` whole-edge restriction goes. Keep the shape checks and
  measure every `to` relative to `start`. In `cornerFields`, allow exactly one non-zero start coordinate. The board
  parameter of `bowFields` is now unused: keep it, and add a doc line saying why (callers and the signature stay).
- [ ] **Step 4: Write the model-facing pins and see whether they fail.**
  - `curveWorld.test.ts`: `worldCurves` of a rail with a shifted Bow, a shifted corner and a MAX-measured short Bow equals
    TODAY's value. Capture that value on `master` before Step 3, as a literal. A shifted corner must give null, never a
    corner at the part's corner.
  - `curveDesignFaults.test.ts`: a fault on a shifted Bow still gives today's `kind: 'curve'` place.
  - `generated.ts`: a `restoreCurves` case with an original shifted Bow keeps today's match result.

  If a pin fails, change the CALLER, not the reader. In `worldOf`, treat a `start`-bearing result, or a `from: 'max'` Bow
  short of the whole edge, as null. In `restoreCurves`, give `deriveCurveKind` today's answer by treating a `start`-bearing
  Bow as not `'bow'`. Comment each site with "fu 417: model-facing, strict".
- [ ] **Step 5:** Run `npx vitest run src/document` and `npm run build`. Expected: PASS. Mutate: change the order of
  `bowPlace`'s checks so `'across'` runs before `'shoulders'`; the both-ends test must fail.
- [ ] **Step 6: Commit.** `feat(curves): read a shifted Bow or corner; bowPlace/cornerPlace (fu 417)`.

### Task 3: Writers take the run

**Files:**
- Modify: `src/document/curves.ts`: `bowCurve`, `bowAt`, `cornerAt`, `defaultBow`, `defaultCorner`, `defaultCorners`,
  `curveAs`.
- Modify: `src/panels/Curves.tsx`: the Bow `refit`, the corner select and the Radius edit.
- Test: `src/document/curves.writers.test.ts` (new).

**Interfaces:**
- `bowCurve(f: BowFields)` writes `start` when present: every u (or v) coordinate along `along` is offset by `start`. With
  no `start` its output is byte-identical to today's.
- `export function bowOnRun(f: BowFields, b: Board): Omit<CurveCut, 'id'>` is THE Bow writer over the run. It writes:
  - for a `literal` place, `f` as stored (start and span kept);
  - for anything else, the Bow over `runOf(b, f.along, edge)`, measured from `f.from ?? 'min'`.

  Same-numbers rule (spec D4, anti-goal 1): when the stored extent is within 1e-9 of the run, write the stored `start` and
  `span` exactly.
- `bowAt(b: Board, p)`, `cornerAt(b: Board, p)`, `defaultBow(b: Board)`, `defaultCorner(b: Board)` and
  `defaultCorners(b: Board)` take a full `Board`. The Bow goes over the run. The corner goes at the run's end on `along`:
  its `start` is `{ dim: along, at: shoulder distance from that end }` when shouldered, otherwise as today. `defaultCorners`
  applies the same rule to each corner along length. `meshCases.ts` already passes a full board.
- `cornerCurve(f)` writes `start` when present; with none it is byte-identical.

- [ ] **Step 1: Write the failing tests.**
  - `a Rise edit on a far-end-tenoned Bow ends at the far shoulder` (Review Focus 1). Add the Bow on an 18" rail. Write the
    far-tenon cuts by hand and grow `length` to 19 without rebasing, since the far end does not shift a min-measured Bow.
    Then `bowOnRun({ ...f, rise: 0.75 }, b)` spans `[0, 18]`, not `[0, 19]`.
  - `a Rise edit on a both-ends Bow keeps [1, 18]`.
  - `re-writing the same rise returns the stored numbers exactly`: `toEqual` the stored curve, with no ulp change (Review
    Focus 5).
  - `an across Bow (whole edge on a tenoned rail) moves onto the run at its next edit`.
  - `a literal Bow's Rise edit keeps start and span`.
  - `defaultBow on a tenoned rail spans the run; on a plain rail it is byte-identical to today's`. Capture today's literal
    first.
  - `defaultCorner on a min-tenoned rail sits at the shoulder`.
  - `curveAs('bow') from an Arch on a tenoned rail lands on the run`.
  - `a MAX-measured Bow on the run, re-written, keeps from: 'max' and its numbers`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** In `Curves.tsx`, `refit` becomes `(b) => bowOnRun(b, board)`. Corner edits (Corner select,
  Radius) keep `start` when the place is `literal`, and otherwise recompute it for the chosen corner from `runOf`.
- [ ] **Step 4:** Run the tests and `npm run build`. Expected: PASS. Mutate: remove the same-numbers rule; the
  "same rise" test must fail.
- [ ] **Step 5: Commit.** `feat(curves): Bow and corner writers take the run (fu 417)`.

### Task 4: What the person reads

**Files:**
- Modify: `src/document/curveText.ts`: `curveLineBase`, and the four-corner collapse in `curveLineEntries`.
- Modify: `src/document/featureKeys.ts`: the collapse, if it groups corners.
- Modify: `src/panels/Curves.tsx`: the notes and the row label.
- Test: `src/document/curveText.test.ts`, `src/document/featureKeys.test.ts` (or the Plans key test that exists).

**Copy** (spec D5, a proposal; `f` = `formatLength` with the document's units):
- Bench line, Bow:

  | Place | Line |
  |---|---|
  | `shoulders` | ``Bow ${edge} ${f(rise)} between the shoulders (radius ${r})${through}`` |
  | `literal` | ``Bow ${edge} ${f(rise)} from ${f(a)} to ${f(b)} from the ${along} ${from} ${end} (radius ${r})${through}`` |
  | `across` | ``Bow ${edge} ${f(rise)} across the shoulders (radius ${r})${through}`` |
  | `edge`, `short` | today's text, byte for byte |

- Bench line, corner:

  | Place | Line |
  |---|---|
  | `shoulder` | ``Round the corner of ${edgeName(u…)} and ${edgeName(v…)} at the ${along} ${from} shoulder to a ${f(r)} radius${through}`` |
  | `literal` | ``Round the corner of … ${f(at)} from the ${along} ${from} ${end} to a ${f(r)} radius${through}`` |

- Row notes:

  | Place | Note |
  |---|---|
  | `shoulders` | `Runs between the shoulders.` |
  | `across` | `Runs past the shoulders — change the Rise to refit it between them.` |
  | `literal` | ``Starts ${f(start)} from the ${along} ${from} ${end} — not on a shoulder; edits keep its place.`` |
  | `short` | today's note, byte for byte |

- Plans key: `Bow ${rise} over ${span}` and `Rounded corner, ${r} radius`. These are unchanged and now read.
- Four-corner collapse (Review Focus 4): only corners with no `start` collapse.

- [ ] **Step 1: Write the failing tests**, one per row above. Each asserts the exact string on a 19" imperial rail and one
  metric rail. Add a test that a plain-rail document's bench lines and keys are unchanged: compare against today's
  literals, captured first. Add the four-corner test.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Hole-fault and refusal words need no change: they follow `deriveCurveKind`. Add one test
  that a hole meeting a shifted Bow says "the bow".
- [ ] **Step 4:** Run `npx vitest run src/document src/panels` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(curves): bench line, row notes and keys for a Bow between the shoulders (fu 417)`.

### Task 5: Real joinery round trip and the D6 measurement

**Files:**
- Test: `src/generate/joints/bowShoulders.test.ts` (new). Reuse `curvesRebase.test.ts`'s `railAndLeg` and `tenon` pattern,
  copied locally; never import a test module.

- [ ] **Step 1: Write the tests.**
  - For each of the rail's min end, max end and both ends, in imperial (18") and metric (457 mm, 305 mm), and for a Bow
    measured from MIN and one from MAX:
    1. Join with `applyJoints` (mortise-tenon, L = 1, then 25 mm).
    2. Assert `bowPlace(bowFields(c, rail)!, rail) === 'shoulders'`.
    3. Then `bowOnRun({ …, rise: 0.4 }, rail)`, write it back onto the rail.
    4. Assert `'refused' in gateUnjoin(doc)` is false, and that the unjoined rail's Bow has no `start` and `span === length`
       exactly (spec D6a).
  - Record the largest `|shoulder − bow start|` seen across the sweep in a comment. That is the D6 measurement.
- [ ] **Step 2:** Run `npx vitest run src/generate/joints/bowShoulders.test.ts`.
  - If the gate refuses, or a `start` survives unjoin, fix `bowOnRun`. It stores the start from the rail's OWN shifted
    curve, or from the cut's `offset` arithmetic exactly as `pocketFor` wrote it. Unjoin and the gate stay unchanged.
  - If the measurement exceeds 1e-9, raise the tolerance in `shoulders.ts` and `bowPlace` to the measured bound × 10, with
    the measurement cited.
- [ ] **Step 3:** Run the full suite (`npm test`), re-running timing guards if they flake, then `npm run build`. Expected:
  PASS.
- [ ] **Step 4: Commit.** `test(joinery): a Bow between the shoulders survives unjoin (fu 417, D6a)`.

### Task 6: Records, copy review, browser check

**Files:**
- Modify: `docs/invariants.md` (inv 53, in full), `CLAUDE.md` (inv 53 condensed, and the test count), `docs/module-map.md`,
  `docs/follow-ups.md` (fu 417's Status, in its own entry), `docs/history.md` (narrative).
- Create: `docs/browser-verification-bow-between-shoulders.md`.

- [ ] **Step 1: Write the inv 53 addition**, in full in `invariants.md` and condensed in `CLAUDE.md`. Text:
  > **`shoulders.ts` is the ONE shoulder home; a Bow or Rounded corner reads between the shoulders only when it lands on
  > them exactly, else literally; every Bow write takes the run (`bowOnRun`); nothing about a shoulder is stored; the
  > model-facing readers stay strict.**
- [ ] **Step 2:** Bring Task 4's copy to the user for review. Change wording only on their answer.
- [ ] **Step 3: Browser check** on the dev server, in the user's Chrome over the tunnel (`localhost:5199`), on a DUPLICATE
  project. Never clear the dev profile. Check:
  1. a bowed rail, Add joinery with mortise-tenon at one end, then the Curves row, bench line and Plans key;
  2. the same at both ends;
  3. a Rise edit at the far end stays off the tenon;
  4. a Bow added after joinery shows the "past the shoulders" note, and a Rise edit moves it onto the run;
  5. a dadoed rail reads literally, and a Rise edit keeps its place;
  6. a rounded corner beside a tenon;
  7. undo after a same-value Rise commit makes no entry;
  8. a metric project.

  Record PASS or FAIL per check in the verification doc.
- [ ] **Step 4: Commit the records.** Then merge locally with `git merge --no-ff`, verify the merged tree with
  `npm test` and `npm run build`, and delete the branch. Deploy ONLY on the user's explicit "merge and deploy".
