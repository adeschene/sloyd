# Haunched Tenons (chunk 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A rect tenon can carry a HAUNCH at one width edge (to the edge or stopped short), and a mortise a matching STEP, made together by Mortise to fit and by Add apron's new `Haunched` choice, kept by Fit the apron again.

**Architecture:** Flat optional field groups on `RectTenon` (`haunchFrom?`, `haunchInset?`, `haunchLength?`) and `Mortise` (`haunchSide?`, `haunchLong?`, `haunchDepth?`). Each haunch is a SECOND convex piece ADJACENT to the existing one: on the tenon, a strip prism beside the tenon's width face from the shoulder; on the mortise, a strip prism past the section's long end from the entry face. The existing piece is untouched, so a haunch-free part is byte for byte as before. Faults stay in `rectTenonFaults` / `mortiseFaults` (per piece, one named exemption); the joint stays `seatedInMortise`.

**Tech Stack:** TypeScript, Vitest, React, react-three-fiber (viewport: no unit tests by design except pure helpers and the watertight/perf guards).

**Spec:** `docs/superpowers/specs/2026-11-03-sloyd-through-haunched-tenons-design.md` — chunk 2 = §4.3, §5 (haunch), §6.1–§6.3 (haunch), §7.1 (`haunch`), §7.2, §7.3 (haunch words), §8, §9. Its *Amended (build)* TT-R1–R9 (chunk 1, approved) stand. Read inv 67 in `docs/invariants.md` (with its chunk-1 through/wedges clause) and `docs/module-map.md`'s per-file rules for every file you touch.

## Global Constraints

- Branch `haunched-tenons` off master (`7ca594bc` or later); merge locally `--no-ff` at the end (no PRs).
- **Schema: the haunch fields join schema 38** (chunk 1 is merged but NOT deployed; production is `c772d815`, schema 37), so `CURRENT_VERSION` stays 38 and the 37→38 row in `docs/versioning.md` gains the haunch fields and spec §8's chunk-2 harm argument. If chunk 1 is deployed before this branch merges, Task 1 instead bumps to 39 with its own row (check the Status line of `CLAUDE.md` before starting).
- **A project without the new fields is byte for byte as before**: no new key ever written as `undefined`, `0` (except `haunchInset`, where 0 is a real value meaning "to the edge"), `false` or `[]`; `rectTenonValues` / `mortiseValues` / `geometryKey` strings unchanged for such parts (append a new field only when PRESENT, by name — as chunk 1 did); `leanFreeChecks.test.ts` sha pins and `drawingIdentity` unchanged; a haunch-free tenon's and mortise's bodies, shapes, mesh and lines are the SAME objects/arrays as before.
- Tenon group all-or-none: `haunchFrom` ∈ {`min`, `max`} (a WIDTH side of the part), `haunchInset ≥ 0` (from that side's PART face to the haunch's outer face; 0 = to the edge), `haunchLength > 0` (from the shoulder toward the tip, its far end parallel to the shoulder).
- Mortise group all-or-none: `haunchSide` ∈ {`min`, `max`} (which end of the frame's `long` edge, flag-relative), `haunchLong > 0` (past the section's long end), `haunchDepth > 0` (along the axis from the entry face). The haunch pocket is always blind, in a through mortise too.
- Defaults (spec §6.1, rounded to the grid, metric whole mm): haunch toward world-UP when the part's width runs within 45° of vertical, else the larger width shoulder (tie: `max`); stops short 0; length a third of the tenon's length rounded DOWN, at least one grid step. Add apron `Haunched` defaults OFF; on: toward world-UP, inset 0, the same length rule. Mortise to fit / Add apron: `haunchDepth = haunchLength + mortiseClearance`.
- **Haunch matching is BOTH or NEITHER** (spec §5): pairing `width ↔ long` only; same world side; world width = `haunchLong` within 1e-9; `haunchLength ≤ haunchDepth + TOUCH`.
- **The ONE break-out exemption** (spec §7.1, builder check): the mortise's HAUNCH piece may leave through the receiver's END (square, or its ONE end miter: `endCutOf`'s rule) of the stock dimension its long step points nearest to — `breaks-out` AND the two mouth tests of `off-flat` at that end — and nowhere else; an overshoot past that end is legal. The main piece gets no exemption.
- Hand mortises get NO haunch fields in the panel (shown read-only); a haunch comes only from Mortise to fit or Add apron, and every edit keeps it.
- Every refusal decided before `edit()`; one undo entry per action; refused while exploded or gesturing (`readOnly()`).
- Lengths to text only through `units/length.ts`, in `rectTenonText.ts` (the ONE text home); planners stay numbers-only (TT-R5's rule). New words are copy-review candidates (fu 756).
- **No new decider**; mutate every refusal/exemption test (drop the rule → red) and record it.
- `npm run build` is the typecheck gate; run `npm test` ALONE before each code commit (timing guards flake under load: re-run that file quiet).

## Review Focus

1. **A width resize of a haunched apron**: `haunchInset` 0 stays at the edge (the haunch widens with the part), the tenon stays built, the joint becomes unseated (the mortise step no longer matches) and the check says so. Test in Task 2.
2. **A haunched apron on a leg whose top is LEVEL with the apron's top**: the mortise's haunch piece leaves exactly through the leg's top end; no fault; seated. And on a leg taller than the apron: blind step, no fault. Test in Task 6.
3. **Mirror-linked legs** (a Shape used mirrored): the mortise's `haunchSide` flips so the step points up on both legs; both seat. Test in Task 1 (flags) and Task 6 (seat).
4. **Removing the haunch from a seated tenon**: the joint unseats (both-or-neither), Mortise to fit's readout says the receiver's old mortise no longer fits (Remove it first), never "meets another mortise". Test in Task 5.
5. **A haunched AND wedged through tenon**: kerfs stay inside the main tenon (the haunch strip is never kerfed), bodies convex, volume exact. Test in Task 2.

---

### Task 1: Stored fields, loader, tables, mirrors, schema

**Files:**
- Modify: `src/document/types.ts`, `src/document/document.ts` (`validateRectTenons`, `validateMortises`), `src/document/rectTenons.ts` (`RECT_TENON_FIELDS`, `rectTenonValues`, `mirrorRectTenons`), `src/document/mortises.ts` (`MORTISE_FIELDS`, `mortiseValues`, `mirrorMortise`), `docs/versioning.md`
- Test: `src/document/document.test.ts`, `src/document/rectTenons.test.ts`, `src/document/mortises.test.ts`

**Interfaces:**
- Produces: `RectTenon` gains `haunchFrom?: CutFrom; haunchInset?: number; haunchLength?: number`; `Mortise` gains `haunchSide?: CutFrom; haunchLong?: number; haunchDepth?: number`; `hasHaunch(t: Pick<RectTenon, 'haunchFrom'>): boolean`, `hasStep(m: Pick<Mortise, 'haunchSide'>): boolean`.

- [ ] **Step 1: Failing tests.** Loader round-trips both groups; DROPS a partial group, `haunchFrom: 'top'`, `haunchInset: -0.1`, `haunchLength: 0`, `haunchLong: 0`, `haunchDepth: -1`; KEEPS a well-formed faulted one (`haunchLength ≥ length`). Field-free `rectTenonValues` / `mortiseValues` strings equal their current strings (hard-coded); the field-table mutation loops cover the six new keys. Mirrors on `chiralPart`: `mirrorRectTenons` along WIDTH flips `haunchFrom` and keeps `haunchInset`/`haunchLength`; along length/thickness keeps them; `mirrorMortise` along each dimension flips `haunchSide` exactly when the frame's world `long` direction reverses (assert by comparing the haunch piece's WORLD centre before/after with `mortiseFrame` — this pins the flag convention; Task 3 reuses it); each `lower…` is the exact inverse. A 37 project and a chunk-1 38 project load to the same JSON bytes as before.
- [ ] **Step 2: Run** the three files — FAIL.
- [ ] **Step 3: Implement** per the constraints (append by name when present). Version per Global Constraints; extend the 37→38 versioning row (or add 38→39) with spec §8's chunk-2 harm sentence verbatim.
- [ ] **Step 4: Run** the files, `npm run build` — PASS.
- [ ] **Step 5: Commit** `feat(tenons): haunch fields stored on tenons and mortises (fu 709)`.

### Task 2: The tenon's haunch — fault, bodies, text

**Files:**
- Modify: `src/document/rectTenons.ts` (`RectTenonFault` gains `'haunch'`, after `'wedges'`, before `'clear'`; new `haunchHalfSpaces`), `src/document/bodies.ts` (the tenon step), `src/document/rectTenonText.ts`
- Test: `src/document/rectTenons.test.ts`, `src/document/weight.test.ts`, `src/document/rectTenonText.test.ts`

**Interfaces:**
- Produces: `haunchHalfSpaces(b: Pick<Board, Dimension | 'angleCuts'>, t: RectTenon): Plane[] | null` — the haunch strip's six half-spaces (shoulder, the haunch-end plane = the shoulder moved `haunchLength` toward the tip, the tenon's width face on `haunchFrom`'s side, the outer plane `haunchInset` in from the part's `haunchFrom` face, the tenon's two thickness faces); null without a haunch.

- [ ] **Step 1: Failing tests.**
  - `rectTenonFaults` gains `haunch` for: `haunchLength ≥ length`; the haunch's width (`shoulder on that side − haunchInset`) ≤ 0; a haunch-end corner outside the stock (an end miter steep enough). A to-the-edge haunch (`haunchInset: 0`) on a tenon whose shoulders are both > 0 is fault-FREE (the zero-shoulder rule is unchanged for the tenon itself: a tenon with `widthInset: 0` still faults `size`).
  - `clear`: a hole in the haunch strip's region faults `clear` (confirm the existing full-width slab already covers it; if it does, the test pins it).
  - Bodies: a haunched tenon builds the haunch-free twin's bodies (equal by geometry: same face vertices) plus ONE haunch strip piece; each convex; total wood = haunch-free twin's + haunch width × thickness × haunchLength to 1e-9; no body crosses the tenon's width face inside the haunch zone except as the shared boundary. A haunch-free tenon's bodies are unchanged (identity through the old code path, as chunk 1's kerf-free branch).
  - Haunched + 2 kerfs: kerfs only in the main tenon; the strip one piece; convex; volume exact (Review Focus 5).
  - Width resize of a haunched tenon with `haunchInset: 0`: the strip's outer face stays on the part's face (Review Focus 1, geometry half).
  - Text: `Tenon … — length includes it, haunched 3/8" long to the <face words> edge` and `…, haunched 3/8" long, stopping 1/4" short of the <face words> edge` (face words: Holes' `edgeName` kin; copy review); metric whole mm; a haunch-free line unchanged byte for byte.
  - Weight up by exactly the strip volume × density.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** In `buildBodies`' tenon step, after the existing end-side section clip (and its kerf split), add the strip: the end-side body clipped by `haunchHalfSpaces`, tagged `rtenon`. Kerfs never touch it.
- [ ] **Step 4: Run** plus the perf guards (MINIMUM of 9, never raised) — PASS.
- [ ] **Step 5: Commit** `feat(tenons): the tenon's haunch (spec §4.3, §7)`.

### Task 3: The mortise's step — geometry, faults, every hole-like reader

**Files:**
- Modify: `src/document/mortises.ts` (`MortiseShape` gains `haunch?: { mouth: [V3, V3, V3, V3]; bottom: [V3, V3, V3, V3] }`; `mortiseShapes`; `mortiseFaults` per piece; `mortiseLines`; `insideMortise`; `inMortiseAir`; `mortiseRegion`/`shapeRegion` cover both pieces; new `stepPrism(s)`), `src/viewport/grainTiling.ts` (`mortisesMesh`, `mortisedFace`, `mergeHoledPlanes`), `src/viewport/BoardMesh.tsx`, `src/document/holeDrawing.ts`, `src/document/snapPoints.ts`, `src/document/section.ts`, `src/document/lineFaces.ts`, `src/document/cuts.ts` (probe), `src/document/rectTenonText.ts` (`mortiseText`)
- Test: `src/document/mortises.test.ts`, `src/viewport/mortiseWatertight.test.ts`, `src/document/holeDrawing.test.ts`, `src/document/snapPoints.test.ts`, `src/document/section.test.ts`

**Interfaces:**
- Produces: `MortiseShape.haunch` (absent on a step-free mortise — then the shape is the SAME as before); `stepPrism(s: MortiseShape): Plane[] | null` (the step piece's half-spaces, memoised per shape); `mortiseLines(...)` gains `step: [V3, V3][]` (the step piece's outer outline, minus the edge it shares with the main mouth; `[]` without a step).

- [ ] **Step 1: Failing tests.**
  - Shape: the step piece shares the main section's long-end face over `[0, haunchDepth]`; its mouth on the entry face (face coordinate exact); its bottom parallel to the face; on a tilted/twisted mortise it follows the frame (`long`, `short`, axis).
  - Faults per piece: a step piece leaving through a SIDE face → `breaks-out`; leaving through the receiver's END on its long direction (square end, and an end miter) → no fault, including its mouth corners past that end's edge (the `off-flat` exemption); an OVERSHOOT past that end → no fault; the MAIN piece leaving through that same end → `breaks-out` (no exemption). `meets` per piece: a bore through the step only → `meets`; the two pieces of one mortise never meet each other. Mutate the exemption → its test red.
  - Mesh: a stepped mortise in a leg is WATERTIGHT (blind, through + step, and the step leaving through the top end), no face over the step's mouth, the shared wall open over `[0, haunchDepth]`.
  - Lines/drawings: the combined mouth outline (main mouth + step mouth minus the shared edge, which is NOT drawn); a step-free mortise's lines are the exact same arrays as before.
  - Snaps: the step mouth's outer corners; none on the shared edge's interior. Probe: a point in the step is air.
  - Section cap: the step subtracted.
  - Text: `mortiseText` adds `, stepped <haunchLong> more at the <end words> end, <haunchDepth> deep` (copy review); step-free unchanged.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** The step is a second convex piece beside the main one (spec §4.3); every reader that iterates a mortise's prism iterates both pieces, the shared face interior. Follow the counterbore precedent's piece-by-piece reading (`holePieces`, grainTiling's step quads) where it fits.
- [ ] **Step 4: Run** plus the perf guards quiet — PASS.
- [ ] **Step 5: Commit** `feat(tenons): the mortise's step, judged and drawn per piece (spec §4.3, §7)`.

### Task 4: The joint — both or neither

**Files:**
- Modify: `src/document/mortiseJoints.ts` (`seatedInMortise` condition 7; `withoutRectTenon` excludes the strip too)
- Test: `src/document/mortiseJoints.test.ts`, `src/document/designCheck.test.ts`

- [ ] **Step 1: Failing tests.** A haunched tenon in a matching stepped mortise: seated; a haunched tenon in a plain mortise: NOT seated; a plain tenon in a stepped mortise: NOT seated; wrong side (the step at the bottom): not seated; turned pairing (`width ↔ short`) with a haunch: not seated; `haunchLength` > `haunchDepth + TOUCH`: not seated; world width ≠ `haunchLong` by 2e-9: not seated. The design check of a four-legged table with four haunched apron tenons in stepped mortises (built by hand fixtures): no `overlap`, no `unsupported`. Mutate each sub-condition and record.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(tenons): a haunched tenon seats only in its stepped mortise (spec §5)`.

### Task 5: `mortiseFor` and Mortise to fit plan the step

**Files:**
- Modify: `src/document/aprons.ts` (`WorldTenon` gains `haunch?: { dir: V3; width: number; depth: number }` — the world direction from the section's centre toward the haunch along `up`, its world width, `haunchDepth`; `mortiseFor` writes `haunchSide`/`haunchLong`/`haunchDepth`), `src/document/mortiseFit.ts`, `src/document/rectTenonText.ts`
- Test: `src/document/mortiseFit.test.ts`, `src/document/aprons.test.ts`

- [ ] **Step 1: Failing tests.** Mortise to fit on a haunched rail tenon into a plumb post: a stepped mortise, `width ↔ long` forced (even where HT-R8's twist rule would pick the other pairing), `haunchDepth = haunchLength + clearance`, seated. On a raked leg (chunk 1's raked fixture, haunched): stepped, tilted, seated; a pairing past the tilt bound refuses in AT's words. A haunched flat rail whose width runs across the post's face refuses (spec §10 item 14: `mortiseFitTooSteep`'s or a new sentence; copy review). Review Focus 4: a seated haunched tenon whose haunch is then removed → readout `<part>'s mortise in <receiver> no longer fits its tenon — remove it, then Mortise to fit.` (new, copy review), not `meets`. Readout: `Cuts a … mortise in <Receiver>, stepped …` (copy review). Through + haunched: the main piece through, the step blind.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(tenons): Mortise to fit cuts the step for a haunched tenon (spec §6.2)`.

### Task 6: Add apron `Haunched`, Fit the apron again keeps it

**Files:**
- Modify: `src/document/aprons.ts` (`TenonApronOptions` gains `haunched?: boolean`; `tenonPlan`; Fit again's keep), `src/panels/` Add apron section (the `Haunched` checkbox under `Joint: Mortise and tenon`), `src/document/apronText.ts`
- Test: `src/document/aprons.test.ts`, the Add apron panel test

- [ ] **Step 1: Failing tests.** Add apron with `Haunched` on the stool fixture (plumb and the square-set raked legs): each apron tenon gets a haunch toward world-UP, `haunchInset` 0, length a third of the tenon length rounded down (≥ grid); each leg mortise gets the matching step; all seated; the check clean. On legs level with the apron's top: the step leaves through the leg top, no fault (Review Focus 2); on taller legs: a blind step. Mirror-linked legs: both seat, the step up on both (Review Focus 3). `Haunched` off: output byte for byte today's (JSON equal to the current plan). Fit the apron again after a leg move keeps the haunch fields exactly and re-plans the steps; a no-op re-fit changes nothing; it never drops a haunch (a case it cannot keep refuses, naming the feature).
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(tenons): Add apron's Haunched, kept by Fit again (spec §6.3)`.

### Task 7: Panel, store, Level the ends, resize

**Files:**
- Modify: `src/store/store.ts` (`RectTenonInput` gains the haunch group, written only when present; `updateMortise` keeps a mortise's step fields and writes keys in field order), `src/panels/RectTenons.tsx` (the `Haunch` select: None / toward <the width face on min> / toward <the width face on max>, Holes' face words; `Haunch length`; `Haunch stops short` (0 = to the edge); defaults per Global Constraints; the stored mortise's step read-only in the bench line's words), `src/document/levelEnds.ts`, `src/document/holeRebase.ts`
- Test: `src/store/rectTenonActions.test.ts`, `src/store/mortiseActions.test.ts`, `src/panels/RectTenons.test.tsx`, `src/document/levelEnds.test.ts`, `src/document/tenonGrow.test.ts`

- [ ] **Step 1: Failing tests.** Add/edit a tenon with a haunch stores the group; None removes all three keys; a Length SHRINK to `≤ haunchLength` is refused with the `haunch` words; a grow keeps `haunchLength` (from the fixed shoulder). Defaults: on an on-edge apron the select picks the top side; on a flat rail the larger shoulder. A mortise edit (station) keeps `haunchSide`/`haunchLong`/`haunchDepth` exactly. `resizeEnd`/`rebaseMortises`: a stepped mortise keeps its world pieces to 1e-9. Level the ends on a leg with a stepped mortise whose step leaves through the end being levelled refuses (`LEVEL_CUTS_MORTISE`); a step clear of that end is carried. Every control shows its refusal (chunk 1's lesson); locked while exploded.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS); `npm test` ALONE, `npm run build`.
- [ ] **Step 5: Commit** `feat(tenons): Haunch in the Tenons section; Level the ends and resize keep steps (spec §6.1, §8)`.

### Task 8: Records and the browser check

**Files:**
- Modify: `docs/invariants.md` (inv 67's haunch clause in FULL, incl. the one exemption), `CLAUDE.md` (inv 67 condensed; keep the file ≤ 60000 bytes by moving detail, never rules), `docs/module-map.md`, `docs/versioning.md` (already in Task 1: verify), `docs/follow-ups.md` (fu 709 closed or narrowed; new: sloped haunches, a haunch filling a panel groove, a haunch on the thickness side; fu 714 widened; copy-review entry for the new words; residue), `docs/feature-gaps.md`, `docs/rounds.md`, the spec's *Amended (build)* block (chunk 2's rulings, TT-R10…)
- Create: `docs/browser-verification-haunched-tenons.md`

- [ ] **Step 1:** Write the records.
- [ ] **Step 2:** Browser check on the dev server in the user's Chrome (spec §9 chunk 2): a four-legged table by Add apron with `Haunched`; the leg top shows the haunch slot (legs level with the apron top); the check passes; X-ray shows the step; section view through a leg; Plans key lines; the Haunch select on a hand rail + Mortise to fit into a post; remove a haunch → the readout; undo/redo exact after each action. Record PASS/FAIL per row.
- [ ] **Step 3: Commit** `docs: haunched tenons (chunk 2) records`.
- [ ] **Step 4:** Whole-branch review, then merge `--no-ff` to master on the user's word, verify the merged tree, delete the branch. Deploying chunks 1 and 2 together ships schema 38 once (rollback to `c772d815` refuses projects saved at 38 — export first).
