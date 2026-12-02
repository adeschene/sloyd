# Apron Loose Tenon Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `Loose tenon` joint in the Apron section. Add places the apron and loose-tenons both ends through THE loose planner, `apronOf` recognises a loose apron, and Fit the apron again re-fits it.

**Architecture:** All apron logic stays in `src/document/aprons.ts`: `apronPlan` dispatches `joint: 'loose'` to a new `loosePlan`, `apronOf` gains a third kind, and `apronRefitPlan` gains a loose member kind. Add calls `looseTenonPlan` on a trial document holding the framed apron. Fit keeps the apron's mortises and moves each used leg mortise in place. The panel shares the loose-tenon picks with `LooseTenons.tsx` through one new component.

**Tech Stack:** TypeScript, React, Zustand, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-sloyd-apron-loose-tenon-design.md` (approved 2026-12-02). Read it whole before Task 1. Section numbers below (§) are the spec's.

## Global Constraints

- No schema change. `CURRENT_VERSION` stays 49. Nothing new is stored.
- Inv 71: `looseTenonPlan` is the ONE planner, and pairs are read ONLY from `looseTenonJoints`. Never copy layout arithmetic, never pair by proximity.
- Inv 41: every refusal is decided before any `edit()`. ONE undo entry per action.
- Inv 66: a re-fit closure holds ONE joint kind. A fitted apron writes nothing.
- Every new sentence lives in `src/document/apronText.ts` as a draft for the copy review. `aprons.ts` takes no `→ units` edge.
- A document with no loose apron must be byte for byte as before. Every existing suite passes unchanged.
- `npm test` does not typecheck: run `npm run build` before claiming a task compiles.
- Mutate each new test once: break the line it pins and see it go red, then restore (working agreements, fu 155).
- Commit with explicit paths (never `git add -A`, never `git stash`). Each commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Work on branch `apron-loose-tenon` off `master`. Merge with `--no-ff` only on the owner's word.

## Review Focus

1. **A second apron on the same leg.** The front and side aprons both meet `Front left`. Adding the second must not move or claim the first's leg mortise, and Fit of either must leave the other's pair intact. Tests: Task 1 (adds two aprons at one leg) and Task 4 (Fit with a neighbour).
2. **Linked legs.** Turned linked copies plan. Unturned linked copies refuse with `looseLinkedDisagree` and write nothing. Tests: Task 1.
3. **A fitted apron writes nothing.** A Fit on a seated loose apron returns empty patches and mortise lists equal to the stored ones, so the store makes no undo entry. Tests: Task 4.
4. **A Domino apron keeps its size through Fit,** and its hardware type is added once. A second Domino apron of the same size adds no second type. Tests: Tasks 1, 2, 4.
5. **A hand-made loose apron** (Loose tenon the joints on a plain part) is found by `apronOf` and fits. Tests: Task 3, plus Task 4's stale case on it.

---

### Task 1: Add a loose apron (the plan)

**Files:**
- Modify: `src/document/aprons.ts`: `LooseApronOptions`, `ApronPlan.newTypes?`, `apronPlan` dispatch, new `loosePlan`.
- Modify: `src/document/apronText.ts`: `apronLooseNoJoint`.
- Create: `src/document/apronLooseFixture.ts` (TEST-ONLY; add it to `docs/module-map.md`'s test-only list in Task 6).
- Test: `src/document/apronLoose.test.ts` (new).

**Interfaces:**
- Produces:
  - `export interface LooseApronOptions { joint: 'loose'; top: number; width: number; thickness: number; domino: DominoSize | null; material: string | null; ends: 'round' | null }`
  - `apronPlan(doc, legIds, o: ApronOptions | TenonApronOptions | LooseApronOptions, keep?, except?)`
  - `ApronPlan.newTypes?: HardwareType[]` (present only on the loose branch when non-empty)
  - `apronLooseNoJoint(leg: string): string`
- Fixture (`apronLooseFixture.ts`):
  - `LOOSE_TABLE: LooseApronOptions = { joint: 'loose', top: 28, width: 3, thickness: 0.75, domino: null, material: null, ends: null }`
  - `addLooseApron(doc, a: string, b: string, o?: Partial<LooseApronOptions>): SloydDocument`: throws on refusal. Writes as the store does: `applyApronPlan` from `apronTenonsFixture.ts`, then appends `newTypes`.
  - `turnedLinkedTableDocument(): SloydDocument`: `linkedTableDocument(false)` with `Front right` and `Back right` at `rotation: 180`, then all four linked by `linkByRole` with one role.

- [ ] **Step 1: Write the failing tests** in `apronLoose.test.ts`, on `linkedTableDocument(false)`:
  - `adds a shop-made loose apron between Front left and Front right`:
    - plan not a string;
    - the apron is `on-edge`, length 27 (13.5 − (−15) − 1.5), no `holes`, no `angleCuts`;
    - it has 2 mortises, one on each `length` end face;
    - each leg's `mortises` list has 1;
    - after `applyApronPlan`, `looseTenonJoints` of the flat document has exactly 2 joints, each between the apron and one leg.
  - `goes through THE planner`: the apron's and legs' mortises equal what `looseTenonPlan` writes for a hand-inserted plain apron (`createBoard` with the plan's own apron fields, mortises stripped) selected with both legs at Auto, compared with `agree`-style 1e-9 numbers and exact flags.
  - `the Auto size on a 3/4" x 3" apron is one 1/4" x 2" tenon per end`: `looseTenonOf` gives `thickness 1/4`, `width 2`, one pair per joint. If the numbers differ, STOP and report: do not change the expectation.
  - `a Domino apron marks both halves and adds one type`: `domino`: the 5 × 30 key of `DOMINOS` (read its exact spelling in `dominos.ts`). Every mortise has `domino` set to it, and `plan.newTypes.length === 1`. A second Domino apron (`Back left`–`Back right`) of the same size, written on top, has `newTypes` undefined or empty.
  - `material and round ends reach both halves`: `material` = a catalog id other than the legs' and `ends: 'round'` put `material` and `ends: 'round'` on all 4 mortises.
  - `a second apron at the same leg leaves the first's pair alone`: add the front apron, then `Front left`–`Back left`. Front left has 2 mortises, its first stored object unchanged (`toBe`), and `looseTenonJoints` has 4 joints.
  - `turned linked legs plan; unturned linked legs refuse`: on `turnedLinkedTableDocument()` the front apron plans. On `linkedTableDocument(true)` the plan is exactly the planner's `looseLinkedDisagree([...])` string. Assert it with `toMatch(/linked/)` and that the document is unchanged. (The builder check derived this refusal from `oneTargetPerGroup`, splines.ts, without running it. If the unturned table PLANS instead, or the turned one refuses, STOP and report: it changes spec §5.3.)
  - `refusals in order`:
    - `top: 0` gives `APRON_SIZE_POSITIVE`;
    - a leaning leg (set `lean` on `Front left`) gives `looseLeaning('Front left')`;
    - a non-square pair (`Front left`, `Back right`) gives the frame's existing sentence (`apronFrame`'s);
    - a thickness of `0.3` (too thin for the planner's walls) gives the planner's skip reason for the first joint, and the reason contains `Front left` or `Front right`.
- [ ] **Step 2: Run** `npx vitest run src/document/apronLoose.test.ts`. Expected: FAIL (the `joint: 'loose'` type is missing or the plan is wrong).
- [ ] **Step 3: Implement `loosePlan(doc, legIds, o: LooseApronOptions): ApronPlan | string`** in `aprons.ts`, with `apronPlan` dispatching to it when `o.joint === 'loose'`. Follow the refusals in the order of spec §5.2.
  - The apron `base`: build it exactly as the dowel branch does, with no holes.
  - The trial: `insertItems(doc, container, { boards: [base] })`.
  - `only`: keep the joints whose two world ids are `{apronAt, legA}` or `{apronAt, legB}`, with `apronAt = joinPath(container, base.id)`.
  - Fewer than two such joints found by `buttJoints(flatDocument(trial), ids)` refuses `apronLooseNoJoint(<first leg without one>)`. Any `skipped` refuses with `skipped[0].reason`.
  - Convert to `ApronPlan`:
    - `apron` = `plan.parts.get(apronAt)` with `id: base.id`;
    - `legs` = one `StretcherLeg` per leg storage target (`holesKey`): `{ id, holes: leg.holes (unchanged), mortises: [...mortisesOf(plan.parts.get(id))] }`;
    - `notes` = `apronMortiseLinkNote(name)` for each other world part whose resolved mortises differ after applying;
    - `stagger: 0`; `newTypes` only when non-empty.
  - `apronLooseNoJoint = (leg: string) => `${leg} has no face the apron's end sits square against — it can't take a loose tenon.``
- [ ] **Step 4: Run** `npx vitest run src/document/apronLoose.test.ts src/document/aprons.test.ts`. Expected: PASS, with the apron suite unchanged.
- [ ] **Step 5:** Mutate each new test once (for example, drop `only`, drop `material` from the fields), see it go red, restore. Run `npm run build`: no errors.
- [ ] **Step 6: Commit** `feat(fu 674): Add apron plans a loose-tenoned apron through looseTenonPlan`.

### Task 2: The store writes a loose apron

**Files:**
- Modify: `src/store/store.ts` (`addApron`, the `o` type).
- Test: `src/store/store.aprons.test.ts` (append a `describe('Add apron, Loose tenon')`).

**Interfaces:**
- Consumes: Task 1's `LooseApronOptions` and `ApronPlan.newTypes`.
- Produces: `addApron(legIds, o: ApronOptions | TenonApronOptions | LooseApronOptions): string | null`.

- [ ] **Step 1: Write failing tests:**
  - `one undo entry`: after `addApron` with the loose options, `undo()` restores the prior `doc` (`toBe` the document before).
  - `the Domino type lands in the same edit`: `hardwareTypes` gains one entry with `domino` set, and one undo removes both the apron and the type.
  - `a refusal writes nothing`: the unturned linked table returns the string and `doc` is unchanged (`toBe`).
  - `the new apron is selected`: `selectedIds` equals `[apronWorldId]`.
- [ ] **Step 2: Run** `npx vitest run src/store/store.aprons.test.ts`. Expected: FAIL (types are not added).
- [ ] **Step 3: Implement.** Widen `addApron`'s `o` type. Inside the existing `edit`, after `mapWorld`, append `plan.newTypes` to `hardwareTypes` when present. Nothing else changes: the zone and slot checks already run over `plan.legs`' mortises.
- [ ] **Step 4: Run** the store and apron suites. Expected: PASS. Run `npm run build`: clean.
- [ ] **Step 5: Commit** `feat(fu 674): addApron writes a loose apron and its Domino type in one edit`.

### Task 3: `apronOf` recognises a loose apron, and the readout

**Files:**
- Modify: `src/document/aprons.ts`:
  - `endKind` gains `'loose'`;
  - new `FoundLooseApron`, `looseLegAtEnd` and `looseEndMortises`;
  - `apronOf` gains a `units: Units` parameter.
- Modify: `src/document/apronText.ts` (`apronReadout`'s loose branch, `ApronReadoutFields`).
- Modify: the callers `src/panels/Apron.tsx:155` and `src/store/store.ts` (`fitApron`), and `apronRefitPlan`'s internal calls (pass `doc.units`).
- Test: `src/document/apronLoose.test.ts`.

**Interfaces:**
- Produces:
  - `apronOf(world, apron, bandTypes: readonly BandType[] | undefined, units: Units): FoundApron | null`
  - `FoundLooseApron`: `{ joint: 'loose'; ends: [Mortise[], Mortise[]]; tenon: { thickness: number; width: number; length: number; count: [number, number]; domino: DominoSize | null; round: boolean } }`, plus `FoundApronBase`.
  - `FoundApron = FoundDowelApron | FoundTenonApron | FoundLooseApron`
- `looseEndMortises(apron, from)`: the apron's blind, step-free mortises with `face === 'length'` and `from === from`, in stored order.

- [ ] **Step 1: Write failing tests:**
  - `finds a loose apron`: on Task 1's front apron, `apronOf(...)` has `joint 'loose'`, legs `[Front left, Front right]` in min-end order, `seated: true`, `top 28`, `offset 0`, `tenon.thickness 1/4`, `tenon.width 2`, `count [1, 1]`.
  - `finds a hand-made loose apron (spec §6.4)`: insert a plain on-edge part at the same frame, run `looseTenonPlan` on it and both legs, and apply it with `applyLooseTenons`. `apronOf` is `joint 'loose'` and seated.
  - `stale after a leg moves`: move `Front right` +2 in X. The apron is `joint 'loose'`, `seated: false`, and the legs are still both found.
  - `mixed ends are a plain part`: strip the `max` end's mortises from the apron. `apronOf` is null.
  - `a dowelled or tenoned apron is unchanged`: the existing apron suites pass with only the added `units` argument.
  - `the readout` (verbatim):
    - `apronReadout('Front left','Front right', found, units)` equals `Between Front left and Front right, top at 28" · loose tenons 1/4" × 2" × <L> at each end`. `<L>` is `formatLength` of the pair's derived length: compute it once in the test from `looseTenonOf`, never hand-type it.
    - A Domino apron reads `… · Domino <dominoName(size)> at each end`.
    - A round shop-made apron reads `… · round-ended loose tenons …`.
    - A count of 2 reads `2 loose tenons … at each end`.
- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement** per spec §6.1.
  - `endKind` order: tenons, then dowels, then `'loose'` (at least one `looseEndMortises`).
  - Run `looseTenonJoints({ boards: world, units, bandTypes: bandTypes ?? [] } as FlatDocument)` ONLY in the loose branch. Check `FlatDocument`'s required fields in `tree.ts` and build exactly those.
  - A seated end: every end mortise is in a pair, all of them with ONE other part, which is upright.
  - A stale end: `looseLegAtEnd`, modelled on `tenonLegAtEnd`. Each end mortise's axis comes from its `mortiseFrame` centre (through `toWorld`), going outward. The reach is that part's deepest blind plain mortise.
  - Fill `tenon` from `looseTenonOf` on the first seated pair. When stale, fill it from the apron's own first mortise: thickness = min(long, short), width = max, length = 2·depth − 2c.
  - Readout copy: use the spec §6.2 shapes exactly.
- [ ] **Step 4: Run** all apron suites plus `src/panels/Apron.test.tsx`. Expected: PASS. Run `npm run build`: clean.
- [ ] **Step 5:** Mutate (drop the upright check; pair by mouth distance instead of `looseTenonJoints`, and see the hand-made or mixed test catch it). Then **commit** `feat(fu 674): apronOf finds a loose-tenoned apron; the readout names its tenons`.

### Task 4: Fit the apron again on a loose apron

**Files:**
- Modify: `src/document/aprons.ts`:
  - `apronRefitPlan`: the loose member, the pool widened, the loose re-plan, the claim branch, and the assertion;
  - new `usedLooseMortise` and `moveLegMortise`.
- Modify: `src/document/looseTenonPlan.ts`: export the canonical-form helper extracted from `worldMortise0` as `canonicalWorldMortise` (same body, only exported; `worldMortise0` calls it).
- Modify: `src/document/apronText.ts`: `apronLooseUnpaired`.
- Test: `src/document/apronLoose.test.ts`; `src/store/store.aprons.test.ts` (one store test).

**Interfaces:**
- Consumes: Task 3's `FoundLooseApron` and `looseEndMortises`.
- Produces:
  - `apronLooseUnpaired(apron: string, leg: string): string`: `` `${apron}'s loose tenon wouldn't meet its mortise in ${leg} — move ${leg} back, or remove the loose tenons and join it again.` ``
  - `ApronMember` gains `loose?: [(Mortise | null)[], (Mortise | null)[]]` (the leg mortise each apron end mortise uses, by end, in `looseEndMortises` order).

- [ ] **Step 1: Write failing tests** (front apron from Task 1, unless stated otherwise):
  - `a fitted apron writes nothing`: `apronRefitPlan` gives every patch's `length`, `position` and `angleCuts` as the stored objects. `legs` either carries no `mortises` key, or carries lists whose every element `toBe` the stored one.
  - `legs moved apart`: move `Front right` +2 X, then Fit.
    - The apron length is 29.
    - The apron's mortises are the stored objects (`toBe`).
    - `Front right`'s mortise has the same id, `face`, `from`, `along`, `alongFrom`, `acrossFrom`, `long`, `short` and `depth`, and `looseTenonJoints` pairs both ends again.
    - `Front left`'s mortise is the stored object.
  - `Domino and material survive`: same as above on a Domino apron with a picked material. The leg mortise keeps `domino` and `material`.
  - `a neighbour's pair is never taken`: front and side aprons both on `Front left`. Move `Front left` −1 Z and Fit the front apron.
    - The side apron's leg mortise on `Front left` keeps its id.
    - The result after the patch still pairs the side apron. If the side apron is in the closure, both re-fit and both pair.
  - `two equally near candidates refuse`: add a duplicate of the used leg mortise with the same mouth (a new id), unpair it by moving the leg, and the result is `apronAmbiguousMortise('Front right')`.
  - `a leg that can't take the moved mortise refuses`: shrink `Front right` to width 0.5 so the moved mortise breaks out. The result is `apronMortiseFaulted('Front right', …)` (`toMatch(/^Front right's mortise/)`), and nothing is written.
  - `the assertion refuses rather than throwing`: build a case where the moved leg mortise faults clean but does not pair (for example, a cut rect tenon of another part seated in the target place). Expect `apronLooseUnpaired`. If no such document can be built, write that in the task report with the reason. Do not drop the check.
  - `a hand-made loose apron fits`: Task 3's hand-made fixture, leg moved, fitted, pairs.
  - `a missing leg mortise is cut fresh`: delete `Front right`'s mortise, then Fit. A new mortise is appended in `canonicalWorldMortise`'s form at the apron mortise's own depth, and it pairs.
  - Store: `fitApron on a fitted loose apron makes no undo entry`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement** per spec §7.
  - `memberOf`: for `joint 'loose'`, call `usedLooseMortise` for each end mortise. The candidates are the leg's blind plain mortises, excluding:
    - any in a `looseTenonJoints` pair whose other part is not the apron (`except`, which is the apron alone at this stage, as the tenon branch does);
    - any in `claimedMortises`.
    Same section (either pairing, 1e-9), same `domino` and `ends`, `facing`, nearest mouth; a tie returns `{ tied }`.
    Keys use `mkeyOf`. A used mortise that does not pair goes in `stale`.
  - Pool: add parts with any `mortisesOf(b).length > 0`.
  - Re-plan: for a loose member, do NOT call `apronPlan`. Call `apronFrame(legs[0], legs[1], { top, width, thickness, offset: f.offset }, units, names)`. The planned apron is `{ ...apron, length: frame.length, position: frame.position }` (mortises kept). Then, per end mortise, the leg mortise is `moveLegMortise(legAfter, old, apronMortiseWorldCentre)`, which is `old` with only `station` and `inset` re-solved through `fromWorld` against `old`'s flags. When `old` is null, use `canonicalWorldMortise` at the apron mortise's depth with a fresh id.
  - The claim loop: add a loose branch shaped like the tenon branch (`mortisesAgree` keeps the stored object).
  - The fault pass: loose leg mortises are judged with `mortiseFaults` (`placedM`).
  - The assertion, after the fault pass: on `after`, every loose member's end mortises are in `looseTenonJoints` pairs with its found leg. Otherwise return `apronLooseUnpaired`.
- [ ] **Step 4: Run** all apron and store suites. Expected: PASS. Run `npm run build`: clean.
- [ ] **Step 5:** Mutate (drop the `claimedMortises` exclusion; rebuild via `mortiseFor` instead of moving in place, and see "writes nothing" go red; drop the assertion). Then **commit** `feat(fu 674): Fit the apron again re-fits a loose apron, its mortises kept and the leg's moved in place`.

### Task 5: The panel

**Files:**
- Create: `src/panels/LooseTenonPicks.tsx`.
- Modify: `src/panels/LooseTenons.tsx` (use it), `src/panels/Apron.tsx` (the loose joint), `src/document/apronText.ts` (`APRON_JOINTS.loose = 'Loose tenon'`).
- Test: `src/panels/Apron.test.tsx`; the existing `LooseTenons` tests must pass unchanged.

**Interfaces:**
- Produces: `export function LooseTenonPicks({ value, onChange }: { value: Pick<LooseFields, 'domino' | 'material' | 'ends'>; onChange: (next: Pick<LooseFields, 'domino' | 'material' | 'ends'>) => void })`. It renders the three `.field` divs exactly as `LooseTenons.tsx:68-102` does today (ids via `useId`, the catalog reset during render, Ends disabled and showing Round under a Domino).

- [ ] **Step 1: Write failing tests** in `Apron.test.tsx`:
  - the Joint select offers `Loose tenon`;
  - choosing it shows Tenon, Tenon material and Mortise ends, and hides Dowels, Offset and Tenon length;
  - Add apron with a Domino picked calls the store and the new apron's mortises carry the size;
  - a refusal (unturned linked table) shows as the alert;
  - switching the joint clears the alert.
- [ ] **Step 2: Run** `npx vitest run src/panels/Apron.test.tsx src/panels/LooseTenons*.test.tsx`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** Extract `LooseTenonPicks` (move the markup, don't rewrite it); `LooseTenons` renders it in the same grid position. `Apron.tsx`:
  - state `picks` (`{ domino: null, material: null, ends: null }`);
  - for `joint === 'loose'`, render `<LooseTenonPicks>` after Thickness;
  - `add()` builds `{ joint: 'loose', top, width, thickness, ...picks }`;
  - `offsetBad` only for `'tenons'`;
  - the `onAdded` notes come from the plan, as today.
- [ ] **Step 4: Run** every panel suite. Expected: PASS. Run `npm run build`: clean (eslint hooks included).
- [ ] **Step 5: Commit** `feat(fu 674): the Apron section's Loose tenon joint; LooseTenonPicks shared with Loose tenon the joints`.

### Task 6: Docs and the browser check

**Files:** `docs/invariants.md` (inv 66, full), `CLAUDE.md` (inv 66 condensed, the test count), `docs/module-map.md` (aprons.ts, Apron.tsx, LooseTenons.tsx, LooseTenonPicks.tsx, apronLooseFixture.ts test-only), `docs/follow-ups.md`, `docs/browser-verification-apron-loose-tenon.md` (new).

- [ ] **Step 1: Inv 66.** Add the LOOSE apron clause per spec §8, in full and condensed. State the linked-leg rule (the ONE planner's step 9) and Fit's keep-and-move rule.
- [ ] **Step 2: Follow-ups.**
  - fu 674: append a `**Status:**` line saying narrowed: the Apron section's Loose tenon done; raked legs still open.
  - New entries, numbered after the highest existing (930 if free; check):
    - the copy review of every new string (`Loose tenon`, the readout's loose clauses, `apronLooseNoJoint`, `apronLooseUnpaired`);
    - the linked-legs union policy, ask first;
    - the build's record-only minors.
  - Update CLAUDE.md's "Open follow-ups" and the feature-sized index line for 674.
- [ ] **Step 3: Run** `npm test` (the whole suite; re-run once quietly if a timing guard flakes) and `npm run build`. Record the test count in CLAUDE.md's Commands line.
- [ ] **Step 4: Browser check** on the dev server, in the user's Chrome over the tunnel (`localhost:5199`), on a DUPLICATE of a test project, never clearing the profile. Rows:
  1. Four plumb legs: add a shop-made loose apron; mortises and drawn tenons visible.
  2. Domino 5 × 30: the Hardware line counts it.
  3. Round ends: the apron's mortises round.
  4. Move a leg: the stale note, Fit, the readout returns, and the mortise ids are unchanged (read through the store in the console).
  5. Undo removes the Add in one step.
  6. A refusal sentence shows on linked unturned legs.
  7. By eye (owed to the user): the look of the joint.

  Record PASS/FAIL per row in the new doc.
- [ ] **Step 5: Commit** `docs(fu 674): inv 66 loose aprons; module map; follow-ups; browser check`.
