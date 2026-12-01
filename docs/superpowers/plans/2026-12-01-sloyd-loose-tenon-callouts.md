# Loose tenon callouts and drawn-as-wood Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Plans key names a joined loose-tenon pair as its joint, and the viewport draws each joined mortise's tenon half as wood (fu 904 + 909).

**Architecture:** Plans widens the existing slot joint lookup (`slotJointKeys.ts`) with a `'loose-tenon'` kind and a `'mortise'` id
family fed from `looseTenonJoints`, and routes `partFeatures`' mortise loop through the slot callouts' `walk`/`settle` path. The
viewport gets `looseTenonHalves(flat)` (`keyHalves`' shape), merged into Viewport's `splineHalves` memo; BoardMesh is untouched. A
perf guard measures the memo's cost on a tenoned-apron table (blind mortises, no loose pair) and a loose-tenoned frame.

**Tech Stack:** TypeScript, React 19, react-three-fiber / three 0.187, Vitest 5.

**Spec:** `docs/superpowers/specs/2026-12-01-sloyd-loose-tenon-callouts-design.md` (approved 2026-12-01). Read it, then
`CLAUDE.md` invs 45, 50 (perf guards), 67, 71, and `docs/module-map.md`'s entries for `slotJointKeys.ts`, `featureKeys.ts`,
`looseTenons.ts` before starting.

## Global Constraints

- No schema change; `CURRENT_VERSION` stays 44.
- A loose-free document, and every unjoined or faulted mortise, is byte for byte as before: key text, tags, true axis, order;
  the viewport's `splineHalves` map (the shared `NO_SPLINE_HALVES` when nothing is drawn).
- Pairs come ONLY from `looseTenonJoints` (inv 71 prohibition: never pair by proximity). No second recogniser.
- Joint words (draft, to the copy review): `Loose tenon, <n> <mortise|mortises> <W> × <T>, <depth> deep`, `W = max(long, short)`,
  `T = min(long, short)`, `depth` THIS part's mortise depth, lengths through `formatLength(…, units)` (inv 52).
- Grouping place for a mortise: `${face}:${from}`.
- Half = the mortise's prism from the mouth to `h = depth − mortiseClearance(units)`, built through `convexPiece(planes)`;
  material `looseTenonOf(flat, j, k).material` (part A = the lower world index) on BOTH halves.
- Section shows a void (through splines C12 ruling). No section cap fill, no Plans drawing change, no BoardMesh change.
- Perf guards: minimum of 9, bound 3 × the quiet median rounded up, lowered only, never raised (inv 50).
- Copy lives in `looseTenonText.ts`; `src/exports.test.ts` fails an export no production module imports.
- Commit to `master` directly or a local branch merged `--no-ff`; never `git stash`; stage explicit paths.

## Review Focus

1. A Shape or Definition whose copies are joined in one place and not another: the key must fall back to the plain mortise line
   (pinned in Task 1).
2. A mirrored instance: its mortise order can differ; the joint must still be recognised as the same set (pinned in Task 1).
3. A part carrying both a joined mortise and an unjoined one (or a faulted one): only the joined one takes joint words, the rest keep
   their lines and positions (pinned in Task 2).
4. Metric projects: `mm` words in the joint line (pinned in Task 2).
5. A tenoned-apron table with blind mortises and no loose pair: no visible drag cost and no halves drawn (pinned in Tasks 3 and 4).

---

### Task 1: The lookup knows loose-tenon mortises

**Files:**
- Modify: `src/document/slotJointKeys.ts`
- Test: `src/document/slotJointKeys.test.ts`

**Interfaces:**
- Consumes: `looseTenonJoints(flat): LooseJoint[]`, `hasLooseCandidates(flat): boolean` (`looseTenons.ts`); `mortisesOf(b)` (`mortises.ts`).
- Produces: `SlotJointKind = 'spline' | 'miter-biscuit' | 'face-biscuit' | 'key' | 'loose-tenon'`;
  `SlotFamily = 'slot' | 'key' | 'mortise'`; `planSlotJoints(doc, container)(partId, mortiseId, 'mortise')` returns
  `{ kind: 'loose-tenon', slots: [mortise ids of this part at one face:from] }` or undefined.

- [ ] **Step 1: Write the failing tests** (new `describe('planSlotJoints: loose tenons (fu 904)')`), on
  `doc = { ...createDocument('Door frame'), boards: doorFrame().boards }` (`looseTenonFixtures.ts`):
  - every one of the 8 mortises returns `{ kind: 'loose-tenon', slots: [itsOwnId] }` (`sl-b`, `sl-t`, `sr-b`, `sr-t`, `rb-0`,
    `rb-1`, `rt-0`, `rt-1`; each stile's two mortises meet two different rails, so they are two joints).
  - asked with family `'slot'` or `'key'`, a mortise id returns undefined.
  - break one pair: `withMortisePatch(doorFrame(), 2, 'rb-0', { station: <rb-0's station> + 0.1 })` → `rb-0` and `sl-b` undefined,
    the other six unchanged.
  - a mortise seated by a cut tenon is not loose: on `tenonStoolDocument()` (`apronTenonsFixture.ts`) every leg mortise returns
    undefined for `'mortise'`.
  - every copy agrees: a Definition placed twice where only one placement has a partner (build it with `treeFixtures.ts`' helpers
    as the existing "every copy agrees" describe does) → undefined; with both placements joined → the joint.
  - a mirrored instance of a joined pair still keys the joint (as the existing mirrored-copy test does for face slots).
  - a loose-free document: the lookup's answers for every slot and kerf on the existing fixtures are unchanged (the existing
    suite passing is the check; add nothing).
- [ ] **Step 2: Run** `npx vitest run src/document/slotJointKeys.test.ts` — Expected: the new tests FAIL (undefined, or a type error on `'mortise'`).
- [ ] **Step 3: Implement.** Widen the two types. In `copyJoints`, inside `side`, a `'loose-tenon'` kind reads
  `mortisesOf(b).map((m) => ({ id: m.id, place: `${m.face}:${m.from}` }))` with family `'mortise'`; after the key joints, when
  `hasLooseCandidates(flat)`, for each `looseTenonJoints(flat)` entry call `side(j.a, j.pairs.map((p) => p.ma), 'loose-tenon')`
  and `side(j.b, …p.mb…)`. In `groupJoints` add `...mortisesOf(b).map(… ['mortise', m.id])`. Update the module's doc comment
  (it now covers loose mortises; still a reader, never a recogniser).
- [ ] **Step 4: Mutate.** Drop the `hasLooseCandidates` gate: all tests still pass (it is an optimisation). Remove the
  `groupJoints` mortise line: the joined tests FAIL. Group by `face` alone: still pass (record why: one recogniser entry meets on one
  plane). Restore.
- [ ] **Step 5: Run** the file and `npx vitest run src/document src/panels` — Expected: PASS.
- [ ] **Step 6: Commit** `feat(fu 904): the slot joint lookup reads loose-tenon mortise pairs`.

### Task 2: The Plans key words

**Files:**
- Modify: `src/document/looseTenonText.ts`, `src/document/featureKeys.ts` (`partFeatures`, the mortise loop and `walk`/`settle`)
- Test: `src/document/featureKeys.test.ts`, `src/panels/PlansSheet.test.tsx`

**Interfaces:**
- Consumes: Task 1's lookup through the existing `slotJointOf` parameter.
- Produces: `looseTenonKeyText(mortises: readonly Mortise[], units: Units): string` in `looseTenonText.ts`.

- [ ] **Step 1: Write the failing tests** in `featureKeys.test.ts` (new describe, fu 904), calling `partFeatures(b, IMPERIAL, [], undefined, slotJointOf)`:
  - door frame's Bottom rail with a lookup built by `planSlotJoints(doc, null)`: two features of text
    `Loose tenon, 1 mortise 2" × 1/4", 1-1/16" deep`, each with its one existing tag `featureTag('rail-b', 'mortise', 'rb-0')`
    (resp. `rb-1`) and the same `trueAxis` as without the lookup.
  - a part with two mortises on one face in one joint (build it: `withMortisePatch` adding a second pair on `rb-0`'s face and the
    stile's, or a `looseTenonPlan` with Count 2 on `plainDoorFrame()`) → ONE feature `Loose tenon, 2 mortises 2" × 1/4", …`, both tags.
  - a faulted mortise (patch its depth past the stock) never takes joint words, even with a lookup stubbed to return a joint for it:
    its text is `mortiseText(...) + FAULT_SUFFIX`.
  - a mixed part: one joined and one unjoined mortise; the unjoined line is byte for byte `partFeatures` without the lookup, and the
    order of features in the list is unchanged except the joined line's words.
  - metric: `doorFrame(METRIC)` → `Loose tenon, 1 mortise 50 × 6, 27 deep` — read the exact metric `formatLength` output off
    `formatLength(mm(50), units)` in the test rather than hand-typing the suffix.
  - pinned byte-for-byte: for `tenonedLeg` (`jointCalloutFixtures.ts`) and `squareStoolLegs`, `partFeatures` with and without
    `planSlotJoints` deep-equal the pre-change output (capture with a literal `toEqual` of the current output before Step 3).
  - `PlansSheet.test.tsx`: a door frame document renders a key line containing `Loose tenon, 1 mortise`.
- [ ] **Step 2: Run** `npx vitest run src/document/featureKeys.test.ts src/panels/PlansSheet.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** `looseTenonKeyText` (the Global Constraints' words; count word from `mortises.length`, sizes and depth from
  the first member). In `partFeatures`, run the mortises through `walk` with family `'mortise'`, kind `'mortise'`, faulted by
  `mortiseFaults(geometryBoard(b), m, bandTypes).length > 0` (the board the old loop judged on), trueAxis as the old `push` computed
  it, member `{ mortise: m }`; `jointText`'s `'loose-tenon'` case calls `looseTenonKeyText`. Keep the settled mortise features at the
  mortises' old position in `out` (after curves, before `...joints`). Whether `walk` takes a `trueAxis` argument or the mortise path
  builds its feature with the old `push` shape is the builder's choice; the pinned tests decide.
- [ ] **Step 4: Mutate.** Remove the `faulted` short-circuit for mortises: the fault test FAILS. Swap `W`/`T`: the words test FAILS.
- [ ] **Step 5: Run** `npm test` (re-run timing guards quietly if they flake) and `npm run build` — Expected: PASS, build clean.
- [ ] **Step 6: Commit** `feat(fu 904): Plans keys a loose-tenon pair as its joint`.

### Task 3: Tenon halves drawn as wood

**Files:**
- Modify: `src/document/looseTenons.ts`, `src/viewport/Viewport.tsx` (the `splineHalves` memo)
- Test: `src/document/looseTenons.halves.test.ts` (new)

**Interfaces:**
- Consumes: `mortiseShapes(b)`, `mortiseClearance(units)`, `prismPlanes`-style half-spaces or `convexPiece(planes)` (`hulls.ts`), `looseTenonOf`.
- Produces: `looseTenonHalves(flat: FlatDocument): Map<string, { pieces: ConvexPiece[]; material: string }[]>` (by flat board id).

- [ ] **Step 1: Write the failing tests:**
  - `looseTenonHalves(doorFrame())`: 4 entries of 2 halves (stiles) and 2 rails of 2 halves; each piece's `verts` span, in the
    part's local frame, exactly `2 × 1/4 × (1 1/16 − c)` (`c = mortiseClearance(IMPERIAL)`), starting at the mouth plane and
    running inward (assert the min/max along the mortise axis against the mouth's coordinate, to 1e-9); `volume` equals
    `2 · 0.25 · (depth − c)` to 1e-9.
  - `rawPair()` (oak rail first, so part A): both halves' `material === 'oak'`; swapping the board order makes both `'pine'`.
  - a part turned 90 (`rotation: 90`) and a mirrored copy (`mirrorPart`): halves still `T × W × (depth − c)` (volume) and inside
    their mortise (every vert inside `mortisePrism` with tolerance).
  - no candidates (`flatDocument(plainDoorFrame())`) → an empty map.
  - `tenonStoolDocument()` (blind mortises seated by cut tenons, no loose pair) → an empty map.
- [ ] **Step 2: Run** `npx vitest run src/document/looseTenons.halves.test.ts` — Expected: FAIL (not exported).
- [ ] **Step 3: Implement** `looseTenonHalves`: gate on `hasLooseCandidates`; for each joint and pair, each side's `MortiseShape` by id;
  the half's 8 corners are `mouth[i]` and `mouth[i] + (bottom[i] − mouth[i]) · h / depth`; its planes through the house prism
  builder (the one `mortisePrism` uses), then `convexPiece(planes)`; null → no piece (never throw). In Viewport's memo add a
  cheap test on the world `boards` (some part carries a blind, step-free mortise: export the gate's `blindPlain` predicate or a
  `hasBlindMortise(b)` helper from `looseTenons.ts`) to the early return, so a document without one still gets `NO_SPLINE_HALVES`, and merge `looseTenonHalves(flat)` into the map as `keyHalves` is merged. Update the memo's comment.
- [ ] **Step 4: Mutate.** Drop `− c`: the extent test FAILS. Use part B's material: the material test FAILS.
- [ ] **Step 5: Run** `npm test`, `npm run build` — Expected: PASS.
- [ ] **Step 6: Commit** `feat(fu 909): loose tenon halves drawn as wood`.

### Task 4: Measure the memo; guard it

**Files:**
- Create: `src/viewport/looseHalvesPerf.test.ts`
- Maybe modify: `src/document/looseTenons.ts` (a cache, only if the measurement calls for it)

- [ ] **Step 1: Write the guard** in `keysPerf.test.ts`' style (minimum of 9 after 3 warm-ups, one part moved by `tick · 1e-6` per
  run, `LOOSE_PERF_LOG=1` prints minima) for the Viewport memo's work (`flatDocument` then `looseTenonHalves`) on: (a)
  `tenonStoolDocument()` (blind mortises, no loose pair), (b) `looseCarcase({ divider: true })` loose-tenoned by `looseTenonPlan` at
  Auto. A fixture test pins (a) has candidates but no joints, and (b)'s joint count.
- [ ] **Step 2: Measure** on a quiet machine (`uptime` 1-min load ≲ 1; run the file alone, seven runs). Record the numbers in the
  file's header comment. If (a)'s minimum exceeds 2 ms or (b)'s 5 ms, add a cache (a `WeakMap` per flat-board array keyed on each
  part's fault-free mortise ids, as `cleanKerfIds` does for kerfs) and re-measure; otherwise record "no cache needed" and why.
- [ ] **Step 3: Set bounds** = 3 × median rounded up. If a cache was added, mutate it out and show the guard FAILS; record that.
- [ ] **Step 4: Run** `npx vitest run src/viewport/looseHalvesPerf.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `test(fu 909, 910): loose halves drag cost measured and guarded`.

### Task 5: Docs, follow-ups, browser check

**Files:**
- Modify: `docs/invariants.md` (inv 71), `CLAUDE.md` (inv 71 condensed; test count), `docs/module-map.md`, `docs/follow-ups.md`
  (904, 909 status; 910's measurement; a new copy review entry for `looseTenonKeyText`), `docs/rounds.md` (row, when shipped)
- Create: `docs/browser-verification-loose-tenon-callouts.md`

- [ ] **Step 1:** Inv 71 gains, in full and condensed: "The Plans key and the viewport read pairs only from `looseTenonJoints`: the key's
  joint words through `slotJointKeys.ts` (kind `loose-tenon`, family `mortise`), the halves through `looseTenonHalves` (part A's
  material, depth less the clearance)." Module map: both files' entries. Follow-ups: 904 and 909 BUILT (commit ids); 910 records Task
  4's numbers; new entry: the copy review of `looseTenonKeyText` (and fu 904's draft "2 tenons" vs "2 mortises").
- [ ] **Step 2:** Write the browser check list (the user's Chrome over the tunnel, dev server `localhost:5199`, claude-in-chrome; dev test
  projects left in place): (1) a door frame loose-tenoned Auto; Plans key shows `Loose tenon, 1 mortise …` on each part; (2) X-ray
  shows each tenon half in its part, coloured as part A's wood (name part A from the document's order); (3) exploded: each part carries
  its half; (4) section cut through a joint: a void (expected, C12); (5) a two-material pair: part A's wood on both halves; (6) remove
  one mortise: the partner's key line returns to `Mortise …` and the halves vanish; (7) a tenoned-apron table: no halves, no lag on a
  drag. By eye (owed to the user): the halves' look.
- [ ] **Step 3: Run** the check with the user, record PASS/FAIL per item in the file.
- [ ] **Step 4: Commit** `docs(fu 904, 909): invariant 71, module map, follow-ups, browser check`.
