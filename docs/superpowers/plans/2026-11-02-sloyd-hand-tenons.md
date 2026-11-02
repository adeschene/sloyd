# Hand-placed mortise and tenon (fu 712) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make rectangular tenons and mortises authorable on any part (Tenons and Mortises sections), add Mortise to fit, and close fu 735, with no schema change.

**Architecture:** Every refusal is an existing ONE decider (`rectTenonFaults`, `mortiseFaults`, `seatedInMortise`) or an existing store gate (`rectTenonHit`, `holesZoneRefusal`, `legRefusal`), worded. Two new pure modules: `document/tenonGrow.ts` (Add tenon / a Length edit grows the part through `resizeEnd`, written back with `writeBackParts`) and `document/mortiseFit.ts` (the Mortise to fit planner over `aprons.ts` `mortiseFor`). The store gains five actions; `panels/RectTenons.tsx` becomes the authoring UI.

**Tech Stack:** TypeScript, React, Zustand, Vitest. `npm test`, `npm run build` (the typecheck gate).

**Spec:** `docs/superpowers/specs/2026-11-02-sloyd-hand-tenons-design.md` (APPROVED 2026-11-02). Background: `docs/superpowers/specs/2026-11-02-sloyd-apron-tenons-design.md` ("AT"); CLAUDE.md inv 25, 41, 44–47, 50, 61, 64, 67; `docs/module-map.md`'s per-file rules for every file touched.

## Global Constraints

- **No schema change.** `CURRENT_VERSION` stays 37; the design schema byte for byte; a project that never uses the new actions is byte for byte as before.
- Every action: `if (readOnly() || get().gesturing) return null;` first; every refusal decided BEFORE `edit()`; exactly ONE `edit()` (one undo entry); a no-op edit pushes no entry (inv 4); `judgeHeld()` after (inv 24).
- Lengths to and from text only through `units/length.ts` with the document's `Units` (inv 52). Defaults rounded with the grid helpers the Apron section uses.
- Authoring refuses ANY fault; an edit refuses only an ADDED fault; a fault a later edit caused is KEPT and noted, never clamped (inv 67).
- A list that empties REMOVES its key (`withRectTenons`, `withMortises`): never `[]`, never `undefined`.
- Ids from `nextId()` (inv 33). Shared fields written once to the Shape through the existing write-back (inv 45/46). Never `board[dim] - u` at a call site (inv 44).
- The grow is EXACT: the shoulder lands on the old end to 1e-9; nothing rounded (inv 25).
- Constants reused, never duplicated: `MORTISE_CLEARANCE`/`mortiseClearance` and `defaultTenon` (aprons.ts), `legRefusal` (stretchers.ts).
- Copy beyond the spec's quoted sentences lives in `document/rectTenonText.ts` (one home, as the bench lines); a copy review follows.

## Review Focus

1. A tenon added at the `min` end of a TURNED part (rotation ≠ 0, or `on-edge`/`upright` posture): the shoulder must land exactly on the old world end, not the old `max` end. Test in Task 3.
2. Editing a tenon's Length down then up again returns the part to the same length and position (no drift). Test in Task 3.
3. Mortise to fit when a hidden part is the receiver: it still fits (hidden parts are in the checks, inv 43). Test in Task 5.
4. An edit of a mortise whose stored tilt/twist came from Add apron: Station/Inset change, slopes and twist kept exactly. Test in Task 4.
5. Exploded view: every new section is inside `EditLock` and every action refuses (inv 47). Test in Task 6.

---

### Task 1: Tenon offsets and the added-fault rule (`rectTenons.ts`)

**Files:**
- Modify: `src/document/rectTenons.ts`
- Test: `src/document/rectTenons.test.ts` (extend)

**Interfaces:**
- Produces:
  - `tenonOffset(size: number, from: CutFrom, inset: number, dim: number): number` — the signed offset of the section's centre from the stock's centre along that dimension, positive toward the `max` face: `from === 'min' ? inset + size/2 − dim/2 : dim/2 − inset − size/2`.
  - `tenonPlace(size: number, offset: number, dim: number): { from: CutFrom; inset: number }` — its inverse; `from: 'min'` for `offset <= 0`, else `'max'`, `inset` the shoulder on that side: `(dim − size)/2 − |offset|`. The flag names the side whose shoulder shrinks, so the barefaced limit (fu 717) reads as `inset → 0`. Tests use dyadic sizes so the round trip is exact.
  - `rectTenonClearHits(b: Board, t: RectTenon): string[]` — what `clear` met, as keys: each `TenonFeature` from `featuresMeeting` plus `'tenon' | 'dovetail' | 'box'` for the joint zones; empty iff `clear` is not in `rectTenonFaults(b, t)`. Factor the zone out of `rectTenonFaults` into a private `clearZone(b, t)` so both read ONE zone.
  - `addedRectTenonFaults(before: Board, after: Board, end: RectTenon['end']): string[]` — keys `kind` for `size|end|length` and `clear|<hit>` per clear hit; returns the keys of `after`'s tenon at `end` not present for `before`'s (none before ⇒ all).

- [ ] **Step 1: Write the failing tests**

```ts
describe('tenonOffset / tenonPlace', () => {
  it('round-trips exactly for 0, ±1/8, both flags', () => {
    for (const off of [0, 1 / 8, -1 / 8, 3 / 32]) {
      const p = tenonPlace(0.25, off, 0.75);
      expect(tenonOffset(0.25, p.from, p.inset, 0.75)).toBe(off === 0 ? 0 : off);
    }
  });
  it('centred is min-side with equal shoulders', () => expect(tenonPlace(0.25, 0, 0.75)).toEqual({ from: 'min', inset: 0.25 }));
  it('mirrors by flag flip: flipping from negates the offset', () =>
    expect(tenonOffset(0.25, 'max', 0.125, 0.75)).toBe(-tenonOffset(0.25, 'min', 0.125, 0.75)));
});
describe('addedRectTenonFaults', () => {
  it('a tenon already meeting a hole, edited to also meet a curve, ADDS clear|curve', () => { /* fixture: rail 12×3×3/4 with a hole in the max tenon zone; after adds an arch there */ expect(added).toEqual(['clear|curve']); });
  it('an edit keeping the same hit adds nothing', () => expect(addedRectTenonFaults(b, b2, 'max')).toEqual([]));
  it('a tenon absent before adds all its faults', () => expect(addedRectTenonFaults(plain, withBad, 'max')).toContain('size'));
});
```

- [ ] **Step 2: Run, expect FAIL** — `npx vitest run src/document/rectTenons.test.ts` → "tenonOffset is not exported".
- [ ] **Step 3: Implement the four functions** in `rectTenons.ts`; `rectTenonFaults`' behaviour and order unchanged (its existing tests stay green).
- [ ] **Step 4: Run, expect PASS**; mutate: make `addedRectTenonFaults` key on kind only → the `clear|curve` test fails. Restore.
- [ ] **Step 5: Commit** `feat(tenons): offset helpers and the added-fault rule for rect tenons (fu 712)`

---

### Task 2: `resizeEnd` keeps mortises in place (fu 721's remedy)

**Files:**
- Modify: `src/document/mortises.ts` (add `rebaseMortises`), `src/document/resizeEnd.ts:26-30`
- Test: `src/document/mortises.test.ts` (extend)

**Interfaces:**
- Produces: `rebaseMortises(b: Board, d: Dimension, end: CutFrom, amount: number): void` — `rebaseHoles`' rule: `station += amount` when `m.along === d && m.alongFrom === end`; `inset += amount` when the across dimension is `d` and `acrossFrom === end`; slopes and twist untouched (flag-relative). A mortise entering the moving end (`face === d && from === end`) is left as it is (it is in a tenon's zone and faults the tenon; the grow refuses before reaching it — Task 3).

- [ ] **Step 1: Failing test** — `'resizeEnd keeps every mortise's world prism (square, tilted, twisted) to 1e-9'`: a leg 28×1.5×1.5 with three mortises (one from AT's stool fixture with `tiltAlong`, `twist`), turned `rotation: 90`; for each side ±1 and amount 0.5, compare `mortiseShapes(worldPartBefore)` vertices with `mortiseShapes(after)` vertices in WORLD coordinates (`toWorld`), each within 1e-9.
- [ ] **Step 2: Run, expect FAIL** (the mortise moves with the min end).
- [ ] **Step 3: Implement** `rebaseMortises` and call it in `resizeEnd` after `rebaseHoles`.
- [ ] **Step 4: Run** the new test and `src/document/cornerPlan*.test.ts`, `src/document/boxJoints*.test.ts`, `src/document/dovetail*.test.ts` → PASS (corner planners still refuse mortised parts via `featureOf`; nothing else changes).
- [ ] **Step 5: Commit** `fix(mortises): resizeEnd rebases mortises (fu 721's remedy, needed by the tenon grow)`

---

### Task 3: The grow (`tenonGrow.ts`) and the store's tenon actions

**Files:**
- Create: `src/document/tenonGrow.ts`, `src/document/tenonGrow.test.ts`
- Modify: `src/store/store.ts` (actions `addRectTenon`, `updateRectTenon`; type entries beside `removeRectTenon` at :630), `src/document/rectTenonText.ts` (new sentences)
- Test: `src/store/rectTenonActions.test.ts` (new)

**Interfaces:**
- Consumes: Task 1, Task 2; `resizeEnd`, `writeBackParts`, `WorldEdit`, `worldParts`, `axisFrame`'s helpers (inv 44) to find the world axis `k` and `side` of a part end.
- Produces:
  - `growForTenon(doc: SloydDocument, boardId: string, end: RectTenon['end'], amount: number, tenons: (b: Board) => RectTenon[]): SloydDocument | string` — for the part and EVERY other world user of the same storage target that is a Shape mate (same `shape`, the end mapped through the user's own `mirrored` flag along length: `mirrored && mirrorDim === 'length'` flips it) — definition copies share storage and need one edit (`oneEditPerTarget`) — clone the world part, `resizeEnd(clone, k, side, amount)` at that end, set `rectTenons` via `withRectTenons(clone, tenons(clone))`, and return `writeBackParts(doc, edits)`. `amount` may be negative (a Length edit down). Refuses (returns the sentence) when the result's link post-condition finds a split Shape (the box joints' check, inv 61) or the part leans (`rectTenonLeaning(part)`).
  - Store: `addRectTenon(boardId: string, end: 'min'|'max', t: { length: number; width: number; thickness: number; widthOffset: number; thicknessOffset: number }): string | null` and `updateRectTenon(boardId: string, tenonId: string, t: same shape): string | null`.
- Order of refusals in `addRectTenon` (each a sentence from `rectTenonText.ts`): stale id → null; leaning → `rectTenonLeaning(name)` (`${part} leans — a tenon needs square shoulders; clear the lean first.`); end taken → `RECT_TENON_END_TAKEN`; then build the tenon (`tenonPlace` for each axis), grow with `growForTenon(doc, id, end, length, …)`, and judge `rectTenonFaults(grownWorldPart, t)` — any fault → `rectTenonFaultText(fault)`. `updateRectTenon`: grow by `next.length − cur.length` (0 ⇒ no resize), judge with `addedRectTenonFaults(before, after, end)`; a no-op returns null with no entry.

- [ ] **Step 1: Failing tests (`tenonGrow.test.ts`)**
  - `'max end: the world shoulder is the old world end, exact'` — rail 20×3×3/4 at [0,0,0]: after `growForTenon(…, 'max', 1, …)`, `length === 21`, `position` unchanged, world shoulder plane x = 20 exactly.
  - `'min end on a TURNED part (rotation 90, on-edge): position moves back, shoulder at the old min end'` — compare world bounds before/after via `partBounds`: the min face moved by exactly −1 along the part's world length axis; `toBe`, not `toBeCloseTo`.
  - `'other features stay in the world'` — a hole row and a curve on the rail; their world points before = after (to 1e-9).
  - `'an end miter at the grown end moves out with the end (it becomes the tip)'` — miter 10°: after grow, `endCutOf(after, 'max')` is that cut and the tip plane is 1 further out.
  - `'a mirror-linked rail pair: both grow at their own ends, the link survives'` — two users of one Shape, the second `mirrored` along length; after: still one Shape, each user's world shoulder on its old end.
  - `'a definition with two copies: one edit, both copies grown'`.
  - `'down then up returns the same length and position'` — Review Focus 2: grow −0.25 then +0.25; `length` and `position` `toBe` the originals.
- [ ] **Step 2: Failing tests (`rectTenonActions.test.ts`)**: add refuses each `RectTenonFault` kind with its text (size: `width` > stock; end: end carries a round tenon; length: `length` > half the stock with a tenon at the other end; clear: hole in the zone); add refuses a leaning part; add on a free end → one undo entry (`undo()` restores the doc `toEqual` before); update adding a clear hit refuses, an update keeping an existing kept fault succeeds; update Length 1 → 1.25 grows the part by exactly 0.25; refused while exploded and while gesturing.
- [ ] **Step 3: Run, expect FAIL.**
- [ ] **Step 4: Implement** `tenonGrow.ts` and the two actions. The store action computes the name with `nameOf` and goes through `edit(() => grownDoc)`.
- [ ] **Step 5: Run, expect PASS**; mutate: drop the Shape-mate loop → the linked-pair test fails (split link refusal); drop the leaning gate → its test fails. Restore.
- [ ] **Step 6: Commit** `feat(tenons): Add tenon and tenon edits grow the part, shoulder fixed (fu 712)`

---

### Task 4: The store's mortise actions

**Files:**
- Modify: `src/document/mortises.ts` (`addedMortiseFaults`), `src/store/store.ts` (`addMortise`, `updateMortise`)
- Test: `src/store/mortiseActions.test.ts` (new), `src/document/mortises.test.ts`

**Interfaces:**
- Produces:
  - `addedMortiseFaults(before: Board, after: Board, id: string): MortiseFault[]` — kinds of `after`'s mortise `id` not present for `before`'s (kind-level; record-only follow-up if per-feature is wanted).
  - `addMortise(boardId: string, m: { face: Dimension; from: CutFrom; along: Dimension; alongFrom: CutFrom; station: number; acrossFrom: CutFrom; inset: number; long: number; short: number; depth: number }): string | null` — no `tiltAlong`/`tiltAcross`/`twist` keys written.
  - `updateMortise(boardId: string, id: string, p: { station: number; inset: number; long: number; short: number; depth: number }): string | null` — every other stored key, including slopes and twist, copied from the stored mortise.
- Refusals in order: stale → null; `mortiseFaults(trial, m)` any (add) / `addedMortiseFaults` any (update) → `mortiseFaultText`; `rectTenonHit(board, trial)` (the existing helper, store.ts:826 — it already words `clear`; add a `MORTISE_MEETS_RECT` sentence if its current text names a round tenon); `holesZoneRefusal(doc, board, [], [m])` (dovetail/finger zones). Write through `mapWorld` as `removeMortise`.

- [ ] **Step 1: Failing tests** — add refuses each `MortiseFault` kind (size, off-flat: mouth past the edge, breaks-out: depth past the far face, meets: overlapping a hole); add refused when it reaches the part's own rect tenon zone (fixture: a mullion with a `max` tenon and a mortise near that end) — the tenon is still built after the refused call; update of an Add-apron mortise (AT stool fixture) changing `station` keeps `tiltAlong`, `tiltAcross`, `twist` `toBe` the stored values (Review Focus 4); update adding a fault refuses, keeping a kept one succeeds; one undo entry each.
- [ ] **Step 2: Run, expect FAIL.** **Step 3: Implement.** **Step 4: Run, expect PASS**; mutate: remove the `rectTenonHit` gate → the mullion test fails. Restore.
- [ ] **Step 5: Commit** `feat(mortises): Add and edit a mortise by hand (fu 712)`

---

### Task 5: Mortise to fit (`mortiseFit.ts`)

**Files:**
- Create: `src/document/mortiseFit.ts`, `src/document/mortiseFit.test.ts`
- Modify: `src/store/store.ts` (`mortiseToFit`), `src/document/rectTenonText.ts` (sentences, readout)

**Interfaces:**
- Consumes: `mortiseFor(leg, entry, w: WorldTenon)`, `WorldTenon`, `mortiseClearance` (aprons.ts); `seatedInMortise` (mortiseJoints.ts); `legRefusal` (stretchers.ts) for the turned-twist, container and mirrored-instance refusals, called with `[tenonPart, receiver]` and a mortise-to-fit mirrored sentence; `builtRectTenons`, `mortiseFaults`, `rectTenonHit`, `holesZoneRefusal` (via the store).
- Produces:
  - `export interface FitPlan { receiverId: string; mortise: Omit<Mortise, 'id'>; tilted: boolean; copies: number; linked: boolean }`
  - `mortiseToFitPlan(doc: SloydDocument, boardId: string, tenonId: string): FitPlan | string`
  - Store `mortiseToFit(boardId: string, tenonId: string): string | null` — re-runs the plan, then the store gates of Task 4 on the receiver's trial, then one `edit` through `mapWorld` adding `{ ...plan.mortise, id: nextId() }`.
- The receiver search (spec §5.1): world tenon from the tenon part's world frame — `centre` the shoulder centre, `into` the unit shoulder→tip direction, `up` the world direction of the tenon's `width` edge, `long = width`, `short = thickness`, `depth = length + mortiseClearance(units)`. Candidates: every OTHER world part (hidden included) with a stock face whose world plane contains the shoulder centre within `TOUCH` with the face's outward normal = −`into` to 1e-9, and whose kept wood contains the tip centre (`onStock` / `insideKept`). 0 → `MORTISE_FIT_NO_FACE(tenonName)`; ≥2 → `MORTISE_FIT_TWO(a, b)`; already seated (`seatedInMortise` true for an existing mortise) → `MORTISE_FIT_DONE(tenonName)`; faulted tenon → its fault text; `mortiseFor` null → `apronMortiseTooSteep`'s sentence form; then `mortiseFaults(trialReceiver, m)` any → its text; then `seatedInMortise(part, t, trialReceiver, m)` false → `MORTISE_FIT_INTERNAL` (`The mortise would not hold the tenon — please report this.`). `copies` = world copies of the receiver's definition (1 when none); `linked` = the receiver has Shape mates.

- [ ] **Step 1: Failing tests**
  - (a) door frame: stiles 30×3×3/4 upright at x=0 and x=17, rail 14×3×3/4 between them grown by a 1" `max` tenon into the right stile: plan finds the right stile, `mortise.depth === 1 + 1/16`, no slope keys, and after applying it `seatedInMortise` is true and `checkDesign` reports no `unsupported`/`overlap` for the rail once both ends are fitted.
  - (b) fixture: AT's stool leg (raked 8°) with a rail whose end miter was made by the apron planner's frame (use `apronFrame` to place it): plan has `tilted: true`, and seats.
  - (c) the rail moved 1/16" off the stile face → `MORTISE_FIT_NO_FACE`.
  - (d) two stiles overlapping at the face → `MORTISE_FIT_TWO`.
  - (e) mirror-linked stile pair: fit the right end; the left stile now carries the mirrored mortise; fitting the left end → `MORTISE_FIT_DONE`.
  - (f) rail and stile in different containers → `legRefusal`'s container sentence; a mirrored instance on the chain → its sentence.
  - (g) the receiver hidden (Review Focus 3) → still found and fitted.
  - (h) the receiver carries a rect tenon whose zone the new mortise reaches → refused by the store, tenon still built.
- [ ] **Step 2: Run, expect FAIL. Step 3: Implement. Step 4: Run, expect PASS**; mutate: drop the post-plan `seatedInMortise` check and make `mortiseFor`'s twist sign flip (temporarily) → (b) fails. Restore.
- [ ] **Step 5: Commit** `feat(tenons): Mortise to fit (fu 712)`

---

### Task 6: The Tenons and Mortises sections

**Files:**
- Modify: `src/panels/RectTenons.tsx`, `src/panels/RectTenons.test.tsx`; `src/document/rectTenonText.ts` (field labels, readouts)

**Interfaces:**
- Consumes: Tasks 1, 3, 4, 5 (`tenonOffset`, `tenonPlace`, `addRectTenon`, `updateRectTenon`, `addMortise`, `updateMortise`, `mortiseToFit`, `mortiseToFitPlan`), `defaultTenon`; face words and Along/Station/Inset controls from `panels/Holes.tsx` (factor the face/along selects into a shared component only if Holes' own tests stay green; otherwise import Holes' word helpers and build the selects here).
- Behaviour (spec §3, §4, §5.2):
  - Tenons: an Add form (End select of free ends; Thickness = `defaultTenon(T, units)`; Width = W − 1/2" (12 mm) rounded down to the grid; Length = min(1" (25 mm), length/3) rounded down; two signed offsets labelled by the face they push toward, 0 default) and, per stored tenon, the same five fields (commit on blur/Enter, inv 9-style: `DimensionField`), a shoulders readout (`rectTenonShoulders(b, t, units)` in `rectTenonText.ts`), a fault note when faulted, **Mortise to fit** with the plan's readout or refusal (button disabled on refusal), Remove.
  - Mortises: Add form (Face, Along, Station, Inset centred; Long 1" (25 mm), Short 1/4" (6 mm), Depth 1-1/16" (27 mm)), per stored mortise: Station, Inset, Long, Short, Depth editable, `mortiseLine` read-only (shows tilt/twist), fault note, Remove.
  - The plan readout is computed in a `useMemo` on `doc` (never a selector returning a fresh object, inv 43's rule). A refusal shows in the section's error line, as Holes does.
- [ ] **Step 1: Failing tests** (RTL): Add tenon with defaults on a 20×3×3/4 rail → store has one tenon, length 21; typing Width 4 shows the size refusal text and stores nothing; a stored tenon's Length edit 1 → 1.5 grows the part; Mortise to fit button on the door fixture adds a mortise to the stile and its readout names the stile; Add mortise with defaults on a stile; with `explode > 0` every control is disabled (Review Focus 5); a part with neither tenon nor mortise still renders both Add forms and the existing read-only tests are updated, not deleted.
- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS**, then `npm run build` → 0 errors.
- [ ] **Step 5: Commit** `feat(panels): Tenons and Mortises sections author both, Mortise to fit (fu 712)`

---

### Task 7: fu 735 — curves and profiles refuse an ADDED mortise fault

**Files:**
- Modify: `src/panels/curveRefusal.ts` (`mortiseRefusal`), `src/panels/Curves.tsx:213`, `src/panels/Profiles.tsx:140,414` (beside each `holeRefusal`), `src/document/rectTenonText.ts` (sentence)
- Test: `src/panels/curveRefusal.test.ts`

**Interfaces:**
- Produces: `mortiseRefusal(board: Board, after: Board): string | null` — for each mortise of `board`, `addedMortiseFaults(board, after, m.id)` (Task 4) non-empty → `Puts mortise <n> into <curve word> — move it first.` (n 1-based in stored order), else null. Called wherever `holeRefusal` is, ANDed the same way.
- [ ] **Step 1: Failing tests** — an arch whose waste reaches a leg's mortise mouth refuses with the sentence; the same arch on a leg whose mortise was ALREADY faulted by it is not refused (kept); a Profiles roundover on the mortised face's edge reaching the mouth refuses.
- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS**; mutate: drop the `Curves.tsx` call → the panel test fails.
- [ ] **Step 5: Commit** `fix(curves): refuse a curve or profile edit adding a mortise fault (fu 735)`

---

### Task 8: Records, full suite, browser check

**Files:**
- Modify: `docs/invariants.md` (inv 67 clause, full), `CLAUDE.md` (inv 67 condensed; Where-things-live row: `tenonGrow.ts`, `mortiseFit.ts`; test count), `docs/module-map.md`, `docs/follow-ups.md` (712, 735 closed; 721 narrowed: `resizeEnd` now rebases mortises; new residue: Fit again for a hand mortise, a shoulder-to-leg helper for raked legs, Remove shortening, per-feature mortise added faults), `docs/feature-gaps.md` row, `docs/rounds.md` (row when deployed)
- Create: `docs/browser-verification-hand-tenons.md`

- [ ] **Step 1:** Inv 67 clause (full text in `docs/invariants.md`, condensed in CLAUDE.md): "**Hand authoring (fu 712):** Add tenon and a tenon Length edit GROW the part through `resizeEnd` (`tenonGrow.ts`), the shoulder fixed exactly, every Shape user and copy alike; Mortise to fit (`mortiseFit.ts`) is the ONE fitting planner and refuses unless the result is SEATED (`seatedInMortise`). Hand mortises are square; slopes and twist come only from a planner and are kept by every edit."
- [ ] **Step 2:** `npm test` (quiet machine; re-run a timing guard before calling it a regression) → all pass; `npm run build` → 0 errors.
- [ ] **Step 3:** Write the browser checklist: (1) door frame by hand: two stiles, two rails, Add tenon ×4, Mortise to fit ×4 (the mirror-linked stile pair reads "already has its mortise"), the check clean, the cut list prints four tenons and four mortises; (2) Add mortise by hand, edit Station; (3) an apron's mortise station edit keeps its tilt (visible in the line); (4) an arch on a mortised leg refused (fu 735); (5) exploded: sections locked; (6) undo after each action restores exactly. Run it in the user's Chrome over the tunnel (localhost:5199), test projects left in place.
- [ ] **Step 4: Commit** `docs: hand-placed mortise and tenon (fu 712, 735) — records`
