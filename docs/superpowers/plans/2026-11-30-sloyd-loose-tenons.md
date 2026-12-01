# Loose Tenons (fu 674) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Loose (floating) tenons: a recogniser for two facing blind mortises as one joint, a derived tenon in the cut list and
weight, and a `Loose tenon the joints` planner over square butt contacts.

**Architecture:** Nothing new is stored: each half is an inv 67 `Mortise`. A new `src/document/looseTenons.ts` holds the ONE
recogniser (`looseTenonJoints`, run after `mortiseJoints`), the derived tenon (`looseTenonOf`), the fills, and the ONE planner
(`looseTenonPlan`), which reuses `buttJoints` and the butt planner's document-rule helpers. Support, weight and the cut list read
the recogniser; a store action and a multi-selection panel section drive the planner.

**Tech Stack:** TypeScript, React 19, Zustand, Vitest 5 (jsdom), Vite.

**Spec:** `docs/superpowers/specs/2026-11-30-sloyd-loose-tenons-design.md` (APPROVED 2026-11-30). Read it whole first, then BB
(`2026-11-06-sloyd-butt-biscuits-design.md`) §8 and AT (`2026-11-02-sloyd-apron-tenons-design.md`) §3.3, §5.1.

## Global Constraints

- **No schema change.** `CURRENT_VERSION` stays 44; no type in `types.ts` gains a field.
- **G5 identity:** a document with no recognised loose pair is byte for byte as before in EVERY reader (checks, cut list, weight,
  Buying, drawings). Every new path is gated: no part with a candidate mortise → no scan, `[]`, no new key (never `[]` or
  `undefined` on a result object: the `splines`/`keys` precedent).
- `mortiseFaults` is NOT widened (inv 67 PROHIBITIONs verbatim). No existing fault rule is widened.
- One joint per mortise: `mortiseJoints` claims first (C4).
- Planner: every whole-action refusal before `edit()`; per-joint conditions SKIP and are named; ONE undo entry; exploded/gesturing
  a silent no-op (`readOnly()`); output ASSERTED against `looseTenonJoints` (throw on mismatch).
- Values (imperial / metric): thickness list `1/4, 5/16, 3/8, 1/2` in / `5, 6, 8, 10` mm; Auto `T ≤ across/3`, else the smallest
  whose walls fit; walls `1/8"` / `3 mm` each side across; `h = min(1", extent − wall − c)` / `min(25 mm, …)`, floored to the grid,
  skip under `3/8"` / `9 mm`; clearance `c = mortiseClearance(units)` (`1/16"` / `2 mm`), stored `depth = h + c`; Count Auto
  `round(run / spacing)`, 1..24, spacing `6"`/`150 mm` end joints, `8"`/`200 mm` edge joints; end margin `1/4"` / `6 mm` plus
  BB's cut and band stops; gap `g = 1/4"` / `6 mm`; Auto `W = min(2", (usable − (N−1)·g)/N)` / `50 mm`, floored to the grid; skip
  when `W < 2T`.
- Station rounding: inv 68's rule, `splines.ts` `symmetricRound` (each placement from its nearer run end, a lone middle exact).
- Every user-visible string lives in `src/document/looseTenonText.ts` (drafts; a copy review follows the build).
- Test-only fixtures go in `src/document/looseTenonFixtures.ts` (never imported by production code; add it to `docs/module-map.md`'s
  test-only list).
- `npm run build` (tsc + eslint + vite) must pass before any "compiles" claim; `npm test` does not typecheck.
- Mutate every test that guards an ordering, a refusal or a pairing (CLAUDE.md; record each mutation in the commit message).
- Commit to a branch `loose-tenons` off master; stage explicit paths (never `git add -A`, never `git stash`).

## Review Focus

1. **A mirrored or turned part** (an instance across a mirror, a quarter-turned stile): the two mortises' mouths must still
   coincide bit for bit and the recogniser must pair them. Task 4 pins a mirrored-instance frame.
2. **Two joints into one leg** (centred aprons and flush aprons): both joints must survive with shortened leg-side depths, never a
   `meets` fault and never one silently dropped. Task 5 pins both placements.
3. **A selection holding an already loose-tenoned joint** (the user presses the button twice): the second run must skip it as
   already joined, change nothing, add no undo entry. Task 5 and Task 6 pin it.
4. **Linked parts / Definition copies** (two identical rails sharing a Shape): the planner must write one target per group or
   refuse whole, never split a link. Task 5 pins a linked pair of rails.
5. **Editing a paired mortise** from anywhere (Properties field, or a store call): refused, never silently separating the joint.
   Task 7 pins the store refusal, not just the read-only UI.

---

### Task 1: End-face mortises (new ground)

**Files:**
- Test: `src/document/mortises.endFace.test.ts` (new)
- Modify (only if a test exposes a defect): `src/document/mortises.ts`

**Interfaces:** Consumes inv 67's `mortiseFrame`, `mortiseFaults`, `mortiseLines`, `mirrorMortise`, `lowerMortises`, the section-cap
and snap readers as they are. Produces nothing new — a guarantee that `face: 'length'` mortises behave.

- [ ] **Step 1: Write the tests.** A 30" × 3" × 3/4" rail, mortise `{ face: 'length', from: 'max', along: 'width', alongFrom: 'min',
  station: 1.5, acrossFrom: 'min', inset: 0.375, long: 2, short: 0.25, depth: 1.0625 }`:
  - `mortiseFrame`: centre `[30, 1.5, 0.375]`, axis `[-1, 0, 0]`, mouth corners all at x = 30 exactly, bottom at x = 28.9375.
  - `mortiseFaults` → `[]`; each clause reached by a mutation of the input: `long: 4` → `off-flat`; `depth: 31` → `breaks-out`;
    `inset: 0.1` (wall under 0) → `off-flat`; a second mortise overlapping → `meets`; an end miter on `max` (`angleCuts` miter on
    face `length`) → `off-flat`.
  - `mirrorMortise(m, 'length')` then its `lower…` inverse returns the input exactly (`chiralPart`-style asymmetric numbers).
  - lines (`mortiseLines`) lie on the x = 30 plane for the mouth; section caps of a section through x = 29.5 subtract the prism;
    the mouth corners are snap points (follow how `mortises.test.ts` asserts each for a face mortise).
- [ ] **Step 2: Run** `npx vitest run src/document/mortises.endFace.test.ts`. Expected: PASS (or a real defect: fix it in
  `mortises.ts` with the test as the witness, and say so in the commit).
- [ ] **Step 3: Mutate** one assertion per clause (e.g. flip `from` to `min`) and see each fail; restore.
- [ ] **Step 4: Commit** `test(fu 674): end-face mortises — frame, faults, mirror, lines, caps, snaps`.

### Task 2: The recogniser and the derived tenon

**Files:**
- Create: `src/document/looseTenons.ts`, `src/document/looseTenonFixtures.ts`
- Test: `src/document/looseTenons.joints.test.ts`

**Interfaces:**
- Consumes: `mortiseJoints(doc: FlatDocument): MortiseJoint[]`, `mortiseFaults`, `mortiseFrame`, `isThrough`, `hasStep`,
  `mortiseDepth`, `mortiseClearance(units)`, `TOUCH`, the world helpers used by `seatedInMortise` (`toWorld`/`world`, `worldDir`).
- Produces:
  ```ts
  export interface LoosePair { ma: string; mb: string }            // mortise ids on parts a and b
  export interface LooseJoint { a: number; b: number; pairs: LoosePair[] }   // board indices into flat.boards, a < b
  export function looseTenonJoints(flat: FlatDocument): LooseJoint[];
  export interface LooseTenon { thickness: number; width: number; length: number; material: string }
  export function looseTenonOf(flat: FlatDocument, j: LooseJoint, k: number): LooseTenon;   // unrounded
  export function hasLooseCandidates(flat: FlatDocument): boolean; // the gate: two different parts each with a blind, step-free mortise
  ```
- Fixtures (`looseTenonFixtures.ts`): `doorFrame(units?)` — two 30" × 2 1/2" × 3/4" stiles, two rails between them, end ↔ edge,
  mortise pairs hand-written as the planner would write them; `rawPair()` — one rail + one stile, one pair; helpers to perturb.

- [ ] **Step 1: Write the failing tests** (`looseTenons.joints.test.ts`):
  - `rawPair()` → one joint, one pair, `a < b`, ids as written.
  - turned pairing (the stile's mortise stored with `long`/`short` swapped and `along` turned) → still paired.
  - `long` off by `1e-6` → `[]`; mouths offset by `TOUCH + 1e-6` along the run → `[]`; offset by `TOUCH / 2` → paired.
  - axes parallel (both pointing the same way: one mortise moved to the stile's far edge) → `[]`.
  - a through mortise, a stepped one, a faulted one (`depth` past the stock) → never a half.
  - a mortise seating a cut `RectTenon` (`apronTenonsFixture`) plus a facing empty mortise → the seated one is not paired (C4);
    `mortiseJoints` unchanged.
  - each mortise used once: three mortises with coincident mouths → one pair, first in world order.
  - a mirrored instance of the door frame (an `Instance` with a mirror, `treeFixtures`) → every pair found.
  - gate: a document with mortises on only ONE part → `looseTenonJoints` returns `[]` and `mortiseFaults` is never called (spy).
  - `looseTenonOf` on `rawPair()` with depths 1.0625 and 1.0625: `{ thickness: 0.25, width: 2, length: 2, material: <rail's> }`.
- [ ] **Step 2: Run** `npx vitest run src/document/looseTenons.joints.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement** in `looseTenons.ts`, spec §6 conditions 1–4 in that order, world order of parts, stored order of
  mortises, first match wins; `taken` seeded from `mortiseJoints`' mortise ids (only when some part has a built rect tenon, as
  `designCheck` gates). Material = `flat.boards[j.a].material` (C6).
- [ ] **Step 4: Run** → PASS. **Mutate**: drop condition 1's direction test; drop the `taken` seed; loosen 1e-9 to 1e-3 — each
  must fail a test; restore.
- [ ] **Step 5: Commit** `feat(fu 674): looseTenonJoints — THE recogniser, the derived tenon`.

### Task 3: Support (inv 39 (d)) and overlap (inv 38)

**Files:**
- Modify: `src/document/designCheck.ts` (the `partners` block, ~line 1040)
- Test: `src/document/designCheck.loose.test.ts`

**Interfaces:** Consumes `looseTenonJoints`, `hasLooseCandidates` (Task 2).

- [ ] **Step 1: Tests:** the door frame stood on the stiles' ends: no `hangs` for either rail; remove one rail's pair → that rail
  hangs (message as today); a rail held ONLY through a part held only through it (held-without-me) → hangs as for every (d) kind
  (copy BB's support test shape); no `overlap` from a pair; the `leanFreeChecks.test.ts` sha pins unchanged (run it).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement:** `const loose = hasLooseCandidates(doc) ? looseTenonJoints(doc) : []`, `loose.length > 0` joins the
  `partners` non-null condition, each joint pushes `a↔b` as the spline joints do. Add the comment naming the seventh kind.
- [ ] **Step 4: Run** this test + `npx vitest run src/document/designCheck` → PASS. **Mutate**: push only `a→b` → a test fails.
- [ ] **Step 5: Commit** `feat(fu 674): a loose tenon holds toward the floor (inv 39 (d))`.

### Task 4: Weight, cut list, Buying

**Files:**
- Modify: `src/document/weight.ts` (`jointFills`), `src/document/cutlist.ts` (a `looseTenons` block after `keys`), the Buying
  reader(s) of `keys` pieces (grep `isKeyPiece` and `.keys` across `src`; each site gets the loose analogue)
- Modify: `src/document/looseTenons.ts` (`looseFills`), `src/document/looseTenonText.ts` (create; the row line)
- Test: `src/document/cutlist.looseTenons.test.ts`, `src/document/weight.looseTenons.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function looseFills(flat: FlatDocument): Map<string, { volume: number; material: string }[]>; // looseTenons.ts
  export interface LooseTenonRow { key: string; number: number; qty: number; length: number; width: number; thickness: number; material: string; line: string; pieceIds: string[] }
  export interface CutListLooseTenons { rows: LooseTenonRow[]; pieces: Board[] }   // cutlist.ts; CutList gains `looseTenons?`
  export const isLooseTenonPiece: (id: string) => boolean;                          // tag '#loose:'
  export function looseTenonRowLine(qty: number, t: LooseTenon, materialLabel: string, units: Units): string; // looseTenonText.ts
  ```
- Row line draft: `4 × 2" × 2" × 1/4", Pine, loose tenons` (qty × length × width × thickness, then material) — follow
  `keyRowLine`'s formatting helpers exactly.

- [ ] **Step 1: Tests (cut list):** the door frame (4 pairs, equal) → ONE row of 4, `length` = `hA + hB` rounded UP to the grid
  (`ceilToTick`), `grain: 'length'`, numbered after the last row (after Splines and Keys when present); two sizes → two rows,
  exact; metric fixture → whole mm; hidden part and every Definition copy count; identity: a loose-free cut list has no
  `looseTenons` key (`'looseTenons' in result === false`); an unpaired mortise lists no row.
- [ ] **Step 2: Tests (weight):** same-material door frame weighs EXACTLY what the same frame with no mortises weighs
  (`weightOf` deep-equal); an oak stile with a walnut rail: the stile's group changes by `pounds(T·W·hB, walnut) − pounds(T·W·hB,
  oak)` and the total is the sum of groups; a rail material with no density → `unweighed` names it.
- [ ] **Step 3: Run** both → FAIL.
- [ ] **Step 4: Implement:** `looseFills` pushes ONLY side B's engaged volume `T × W × hB` (`hB = mb.depth − c`) at A's material,
  and only when `b.material !== a.material` (side A's swap is zero: spec §5); `jointFills` appends it gated on
  `hasLooseCandidates`. `looseTenonsOf(doc, last)` mirrors `keysOf` (pieces as plain `Board`s, `'#loose:<n>.<i>'` ids, sorted by
  material label, then size descending). Buying packs the pieces wherever it packs key pieces.
- [ ] **Step 5: Run** → PASS, plus `npx vitest run src/document/cutlist src/document/weight` (identity suites). **Mutate**: flip
  the material guard to `===` and see the walnut test fail; use `mb.depth` (not `− c`) and see the exact-delta test fail.
- [ ] **Step 6: Commit** `feat(fu 674): loose tenons in the cut list, Buying and weight (equal-volume swap)`.

### Task 5: The planner

**Files:**
- Modify: `src/document/biscuits.ts` — EXPORT (no behaviour change) `faceBlocked` and `stockBox` for reuse; nothing else moves
  (recorded call: import, not a new `buttContacts.ts`).
- Modify: `src/document/looseTenons.ts` — the planner; `src/document/looseTenonText.ts` — its strings
- Test: `src/document/looseTenons.plan.test.ts`, `src/document/looseTenons.measure.test.ts`

**Interfaces:**
- Consumes: `buttJoints(flat, ids): ButtJoint[] | string`, `ButtJoint`/`FaceSide` (`biscuits.ts`), `faceBlocked(s, wall,
  bandTypes)`, `cutStops`/`runBox`/`regionNeed` (`splines.ts`), `symmetricRound`, `oneTargetPerGroup`, `outsideDefinition`,
  `linkSplit`, `writePlanned`, `sideAt`, `mirrorDim`, `mirrorMortise`, `withMortises`, `mortisesOf`, `mortiseFaults`, and the five
  existing deciders `miterSlotFaults`, `miterKeyFaults`, `biscuitSlotFaults`, `rectTenonFaults`, `tenonFaults`.
- Produces:
  ```ts
  export interface LooseFields { thickness: number | null; width: number | null; depth: number | null; count: number | null } // null = Auto
  export interface LoosePlan { parts: Map<string, Board>; joints: number; skipped: { a: string; b: string; reason: string }[]; skippedIds: [string, string][] }
  export const LOOSE_COUNT_MAX = 24;
  export function looseTenonPlan(doc: SloydDocument, ids: readonly string[], f: LooseFields): LoosePlan | string;
  export function applyLooseTenons(doc: SloydDocument, plan: LoosePlan): SloydDocument;   // writePlanned; plan with no parts → doc itself
  export function worldMortise0(doc: SloydDocument, s: FaceSide, centre: { x: number; y: number }, size: { long: number; short: number; depth: number }, id: string): Mortise;
  ```
  `worldMortise0` is `worldFaceSlot0`'s mortise analogue: `x`, `y` are the CENTRE in the face's (u, v) coordinates; a part seen
  across an odd number of mirrors along `along` stores `station = U − x` with `alongFrom: 'max'`, along the third dimension
  `inset = V − y` with `acrossFrom: 'max'`, else `'min'`; fields in `Mortise`'s declared order; no tilt, twist, step, `through`.

**Algorithm (spec §7.2, in this order, per joint `j` of `buttJoints`):**
1. `faceBlocked(A) ?? faceBlocked(B)` (wall 1/8" / 3 mm) → skip with its sentence; also skip a contact holding a recognised
   loose half (`looseAlreadyJoined`) — `faceBlocked` already names mortises, so assert which sentence wins in a test.
2. across = `A.q[1] − A.q[0]`; `T` typed, else the thickness rule (largest ≤ across/3, else smallest with `across − T ≥ 2·wall`);
   skip `looseTooThin` when `across − T < 2·wall`.
3. per side `h = typed ?? floorGrid(min(1", s.b[s.face] − wall − c))`; skip `looseTooShallow` when either `< 3/8"`.
4. stops: `cutStops` over a `runBox(s, y0, T, h + c)` per side, band strips as BB, plus the end margin, ceil to the grid; usable =
   run − stops.
5. `N` typed, else `min(24, max(1, round(run / spacing)))` (spacing by `j.kind.startsWith('end')`); `W` typed, else
   `floorGrid(min(2", (usable − (N−1)·g)/N))`; skip `looseTooShort` when `W < 2T` or `N·W + (N−1)·g > usable + EPS`.
6. starts `stop0 + usable·(2i+1)/(2N) − W/2`, rounded by `symmetricRound(usable, starts, W, roundToGrid)` in A's STORED frame
   (the butt planner's `flip` rule), B from the same world distance; centre across exactly (`(q0+q1)/2`).
7. Corners: per part, all planned mortises (every live joint) confirmed TOGETHER. For two planned mortises on one part whose
   `mortiseFaults` (on the part with both) reports `meets` and whose axes are perpendicular (`|dot| < 1e-9`): each one's
   part-side `h` becomes `floorGrid(near − c − TOUCH)`, `near` = the least distance along its own axis from its mouth to the OTHER
   (original) prism's corners; the partner side keeps its own depth. Still meeting, or `h < 3/8"`, or not perpendicular → skip
   the LATER joint (world order), `looseWouldMeet(other)`.
8. Confirm loop (BB step 4's shape): each part's planned mortises by `mortiseFaults` with every live new mortise on the part,
   AND every existing miter slot, kerf, face slot, rect tenon and round tenon on the trial part by its own decider — a fault the
   original part did not have (kind-level, as `addedMortiseFaults`) skips that joint (`looseFaultReason`), repeat until clean.
9. Document rules: `oneTargetPerGroup` (stored form through `mirrorMortise` when `sideAt`; `agree` = flags equal, numbers within
   1e-9), `outsideDefinition`, `writePlanned`, `linkSplit` — each refusal returns its sentence (whole action).
10. ASSERT: on `flatDocument(after)`, every live joint's planned pairs are in `looseTenonJoints` between the joint's two parts,
    matched by world mouth centre within `TOUCH`, or `throw new Error('looseTenonPlan: <a> and <b> are not a loose-tenon joint')`.

- [ ] **Step 1: Measure first** (`looseTenons.measure.test.ts`, kept as a pinned record): run the planner on the door frame
  (2 1/2" rails, 3/4" stock), a carcase (3/4" side to top, a 1/2" divider), a 30" top of three boards edge to edge, and a plumb
  table with 1 3/4" legs and plain 3/4" × 4" aprons (flush and centred); write the Auto T, h per side, N, W per joint into the
  plan's Amended block and pin them as expectations. Expected by the spec's arithmetic (verify, don't trust): door frame
  `T = 1/4"`, `N = 1`, rail end `h = 1"`, stile edge `h = 1"`, `W = 2"`; divider `T = 1/4"`; centred table legs shortened to
  `h = 5/8"` both sides of the leg.
- [ ] **Step 2: Planner tests** (`looseTenons.plan.test.ts`): each skip sentence (thin, shallow, short, already joined, already
  loose-tenoned on a second run, would meet, an added slot/tenon fault via a face biscuit slot just inside the run); each
  whole-action refusal (a leaning part; a linked pair of rails whose two placements disagree; a joint across a Definition)
  returns a string and `applyLooseTenons` is never reached; the assertion throws when a test double breaks a pair; typed
  fields (`T = 3/8"` on 3/4" stock skips as too thin); a metric project; a mirrored instance (Review Focus 1); the linked pair of
  rails that DOES agree writes one target; Count typed 3 on a 4" apron skips as too short.
- [ ] **Step 3: Run** → FAIL.
- [ ] **Step 4: Implement** `looseTenonPlan`, `applyLooseTenons`, `worldMortise0` and the text constants (drafts:
  `looseTooThin = 'too thin for a loose tenon'`, `looseTooShallow = 'too shallow for a loose tenon'`, `looseTooShort = 'too short
  for a loose tenon'`, `looseAlreadyJoined = 'already loose-tenoned; remove its mortises first'`, `looseWouldMeet(other) =
  \`would meet the ${other} joint's mortise\``, `LOOSE_NO_JOINT`, `LOOSE_COUNT`, and `looseTenonedNote(joints, skipped)` →
  `Loose-tenoned N joints.` then one `Skipped <a> – <b>: <reason>.` per skip).
- [ ] **Step 5: Run** → PASS; `npx vitest run src/document/biscuits` (the exports changed nothing). **Mutate**: the corner rule's
  `floorGrid` → `roundGrid`; drop the trial re-confirmation; drop the assertion — each must fail a test.
- [ ] **Step 6: Commit** `feat(fu 674): Loose tenon the joints — the planner (looseTenonPlan)`.

### Task 6: The store action

**Files:**
- Modify: `src/store/store.ts` (type + action beside `biscuitButts`)
- Test: `src/store/store.looseTenons.test.ts`

**Interfaces:**
- Produces: `looseTenonButts: (ids: string[], f: LooseFields) => { joints: number; skipped: number; note: string } | string | null`
  — `biscuitButts`' body with `looseTenonPlan` / `applyLooseTenons` / `looseTenonedNote`; `judgeHeld()` after the edit.

- [ ] **Step 1: Tests:** one undo removes every planned mortise (document deep-equals the original); a plan that skips every
  joint writes nothing and adds no undo entry; a second press on a loose-tenoned frame (Review Focus 3) → `joints: 0`, no undo
  entry; exploded → `null`, document unchanged; a stale id → `null`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(fu 674): store — looseTenonButts, one undo entry`.

### Task 7: Panels and the paired-mortise refusal

**Files:**
- Create: `src/panels/LooseTenons.tsx`; Test: `src/panels/LooseTenons.test.tsx`
- Modify: `src/panels/Properties.tsx` (render `<LooseTenons ids={…} />` right after `<BiscuitJoints … />`, inside the same
  `EditLock`), `src/panels/RectTenons.tsx` (`StoredMortise`), `src/store/store.ts` (`updateMortise`), `looseTenonText.ts`
- Test: `src/panels/RectTenons.loose.test.tsx`, `src/store/store.looseTenons.test.ts` (extend)

**Interfaces:**
- Consumes: `buttJoints`, `LOOSE_COUNT_MAX`, `looseTenonButts`, `looseTenonJoints`, `AutoField` (`SplineMiters.tsx`).
- Produces: `export function LooseTenons({ ids }: { ids: string[] }): JSX.Element | null`; `export function loosePartnerOf(flat:
  FlatDocument, partId: string, mortiseId: string): string | null` (`looseTenons.ts`, the partner's display name or null).

- [ ] **Step 1: Tests (panel):** hidden for one part or no offered joint; heading `Loose tenons`, `N butt joints`, four Auto
  fields (Thickness, Width, Depth as lengths through `DimensionField`'s contract; Count 1–24 parse like `BiscuitJoints`'s),
  button `Loose tenon the joints`; a refusal shown verbatim with the button disabled; the success note shown; a field change
  clears notes; inside `EditLock` (disabled when exploded).
- [ ] **Step 2: Tests (Properties + store):** a paired mortise's row reads `for a loose tenon into <partner>` (draft text
  `looseMortiseRow(partner)`), shows its numbers read-only (no inputs), keeps Remove; removing it leaves the partner's row editable;
  `updateMortise` on a paired mortise returns `LOOSE_MORTISE_LOCKED` (draft `This mortise is half of a loose tenon; remove it and
  loose tenon the joint again.`) and changes nothing (Review Focus 5); an unpaired mortise edits as before.
- [ ] **Step 3: Run** → FAIL. **Step 4: Implement** (the store gate reads `loosePartnerOf` on the flat document before any
  mutation). **Step 5: Run** → PASS, plus `npx vitest run src/panels`.
- [ ] **Step 6: Commit** `feat(fu 674): Loose tenons section; a paired mortise is read-only and its edit refused`.

### Task 8: Invariants and records

**Files:** `docs/invariants.md` (new inv 71, full; amend 38, 39 (d), 63, 67 as spec §9), `CLAUDE.md` (inv 71 condensed, every
PROHIBITION verbatim; 38/39/63/67 condensed lines; Commands' test count), `docs/module-map.md` (`looseTenons.ts`,
`looseTenonText.ts`, the fixture in the test-only list, the ONE-homes table), `docs/follow-ups.md` (fu 674 narrowed: plumb plain
aprons done via the planner, the Apron section's joint left; file spec §11's follow-ups as new numbers 898+), the spec's
*Amended (build)* block (Task 5's measurements and any ruling).

- [ ] **Step 1:** write the docs. **Step 2:** `grep -n "PROHIBITION" CLAUDE.md docs/invariants.md` — inv 71's appears in both
  verbatim. **Step 3: Commit** `docs(fu 674): inv 71; invs 38, 39, 63, 67 widened; module map; follow-ups`.

### Task 9: Whole-branch verification

- [ ] **Step 1:** `npm run build` → exit 0 (tsc, eslint incl. the hooks lint, vite).
- [ ] **Step 2:** `npm test` → all pass (timing guards: re-run quiet if a perf guard trips under load); record the new count.
- [ ] **Step 3:** `src/layers.test.ts` and `src/exports.test.ts` pass (`looseTenons.ts` imports only `document`-layer modules; no
  new export without a production importer; `exports.allow.json` does not grow).
- [ ] **Step 4:** write `docs/browser-verification-loose-tenons.md` (spec §14's browser list, PENDING), for the run in the user's
  Chrome on `localhost:5199` after review.
- [ ] **Step 5: Commit** `docs(fu 674): browser verification checklist`.

## Amended (build)

**Task 5, Step 1 — Measured Auto values** (`looseTenonPlan` on the fixtures; pinned in `src/document/looseTenons.measure.test.ts`).
Every value equals the brief's hand arithmetic; no planner defect.

| Fixture | T | h (A side / B side) | N | W | stations (centres) |
|---|---|---|---|---|---|
| Door frame, 2 1/2" rails, 3/4" stock | 1/4" | rail end 1" / stile edge 1" | 1 | 2" | rail 1 1/4"; stiles 4 1/4", 25 3/4" |
| Door frame, metric (63 × 19 mm) | 6 mm | 25 / 25 mm | 1 | 50 mm | rail 31.5 mm, inset 9.5 mm |
| Carcase sides into bottom and top (3/4") | 1/4" | side end 1" / broad face 9/16" | 2 | 2" | 47/16", 133/16" |
| 1/2" divider into bottom and top | 1/4" (walls exactly 1/8") | 1" / 9/16" | 2 | 2" | 47/16", 133/16" |
| 30" top, three boards edge to edge | 1/4" | 1" / 1" | 4 (round(30/8)) | 2" | 63/16", 181/16", 299/16", 417/16" |
| Plumb table, plain 3/4" × 4" aprons, FLUSH | 1/4" | apron 1" / leg 1" (no corner meets) | 1 | 2" | apron 2", leg 26" |
| Same, aprons CENTRED | 1/4" | apron 1" / leg 5/8" (corner rule, both leg mortises) | 1 | 2" | as above |

**Task 5 substitutions and calls:**
- The brief's "typed T = 3/8" on 3/4" stock skips as too thin" is wrong arithmetic (3/4 − 3/8 = 3/8 ≥ 2 × 1/8): measured, it fits
  (pinned as the control); the too-thin typed test uses 9/16". Ruling 2: Count typed 6 on the 4" apron (typed 5 fits: the control).
- "A linked pair of rails whose placements disagree" cannot be built from the door frame (linked rails share every section number,
  and a rail moved proud is no longer offered, so it reaches the link post-condition instead): the disagree test links the two
  STILES (mortises on opposite edges); the proud-rail case is kept as the `looseLinkSplit` test.
- `looseAlreadyJoined` is judged BEFORE `faceBlocked` (whose probe would name the mortises `already joined`).
- Corner rule: a corner is two planned mortises that meet only each other (neither meets anything alone); after a skip the rule
  re-runs from the unshortened depths, so the earlier joint's mortise returns to full depth (Claude's call).
- The planner module is `src/document/looseTenonPlan.ts` (Ruling 6); `stockBox` is not exported (unused; Ruling 1); a cut no stop
  clears skips with a new draft, `looseInTheWay`.
