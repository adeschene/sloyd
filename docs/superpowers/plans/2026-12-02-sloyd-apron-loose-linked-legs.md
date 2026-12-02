# Loose Aprons on Linked Legs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add apron's `Loose tenon` joint works on Shape-linked legs: the leg mortises go into the Shape as a union, exact matches are reused, and a union that would meet inside a leg is cleared by searching the typed Depth.

**Architecture:** Everything stays in `src/document/aprons.ts` `loosePlan`. It plans on a trial in which each Shape-user leg is a plain part, with its contact's unpaired mortises (the reuse candidates) removed. It then writes the union leg by leg on the real document and judges every added mortise on every Shape user. If that fails, it re-plans with a typed Depth, from Auto down to the planner's `3/8"` floor. `apronRefitPlan` gets one fix: a member that claims a key it already holds must agree.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-sloyd-apron-loose-linked-legs-design.md` (approved 2026-12-02). Read it whole first.

## Global Constraints

- No schema change. Nothing new is stored.
- Inv 71: layouts come only from `looseTenonPlan`; pairs only from `looseTenonJoints`. The depth search varies ONLY the planner's typed `depth` field.
- Add on legs with no Shape is byte for byte as fu 674. Every test in `apronLoose.test.ts` passes unchanged except the two that pin `apronLooseLinked` (reworded; see Task 1).
- Every refusal comes before any write. One undo entry per Add; none for a fitted apron's Fit.
- New sentences go in `apronText.ts` as drafts for a copy review.
- `npm run build` before every commit. Mutate each new test once. Stage explicit paths; never `git stash`.
- Branch `apron-loose-linked` off `master`; merge only on the owner's word.

## Review Focus

1. **An image breaking ANOTHER apron's pair on a link-mate.** A new shared mortise lands on Back left and meets the side apron's mortise there. Expected: that depth fails, and the search goes shallower or refuses. Test: Task 1, "four aprons on quarter-turned legs".
2. **Reuse with a different Domino, material or ends.** It must never reuse. Test: Task 1.
3. **Unlinked legs unchanged.** The full fu 674 suite.
4. **One stored mortise used at both ends of one apron, then Fit.** Expected: agree, or refuse `apronClosureDisagrees`. Test: Task 2.
5. **A Shape user inside a definition placed twice.** Expected: refuse `apronLooseLinked` with the copy words. Test: Task 1.

---

### Task 1: Add on linked legs (union, reuse, depth search)

**Files:**
- Modify: `src/document/aprons.ts` (`loosePlan` and its helpers); `src/document/apronText.ts`: reword `apronLooseLinked`; new `apronLooseDifferentMortise` and `apronLooseLinkedMeet`.
- Modify: `src/document/apronLooseFixture.ts`: new `quarterTurnedLinkedTableDocument()`.
- Test: `src/document/apronLoose.test.ts`; `src/store/store.aprons.test.ts` (one undo test).

**Interfaces:**
- Produces:
  - `apronLooseDifferentMortise(leg: string): string`: `` `${leg} already has a different mortise there — remove it first.` ``
  - `apronLooseLinkedMeet(leg: string): string`: `` `${leg}'s linked copies would get mortises that meet inside it, even at the shallowest loose tenon — turn the copies so their inside faces match, or unlink it.` ``
  - `apronLooseLinked(leg: string)` reworded: `` `${leg} is a copy that shares its mortises with the other copies, so a loose-tenoned apron would cut the same mortise in each — make it unique first.` ``
  - `quarterTurnedLinkedTableDocument()`: the plain table's four legs, each turned (0/90/180/270, chosen in code) so that the world directions of its local `+width` and `−thickness` faces point toward its two neighbours (`Front right`/`Back left` for `Front left`, and so on), then `linkByRole` with one role. The fixture asserts this with a self-check that throws.

- [ ] **Step 1: Write failing tests** (`describe('Add apron, Loose tenon, on LINKED legs (fu 931)')`):
  - `quarter-turned linked legs: four aprons one at a time, every leg mortise used`:
    - Add front, back, left, right in that order.
    - `looseTenonJoints` has 8 joints.
    - Every mortise of every leg occurrence is in a pair.
    - The front apron's leg mortises have depth `1/2 + 1/16` (pinned; if the measured value differs, STOP and report).
  - `the link note names the link-mates`: the front apron's plan `notes` contains `apronMortiseLinkNote('Back left')` and `apronMortiseLinkNote('Back right')`.
  - `unturned linked legs: four aprons; the unused mortises sit on outside faces`: on `linkedTableDocument(true)`, 8 joints; every leg occurrence has 4 mortises, 2 unpaired.
  - `half-turned linked legs (turnedLinkedTableDocument): four aprons; each leg ends with 3 mortises, one unused`.
  - `two legs linked only to each other`: link `Front left` and `Front right` alone (`linkByRole` over those two). Add plans; 2 joints.
  - `a reuse candidate of another size refuses`: on quarter-turned legs, after the front apron, change the shared mortise that the back apron would reuse so it is `long: 1.5` instead (through `mapWorld` + `withMortises` on `Back left`). Adding the back apron returns `apronLooseDifferentMortise(<leg>)`, and the document is unchanged.
  - `a Domino never reuses a shop-made mortise, and reuses a same-size Domino`:
    - front apron shop-made, back apron `domino: '5x30'`: refuses with `apronLooseDifferentMortise` or `apronLooseLinkedMeet` (a Domino is never shortened);
    - front and back both `5x30` on quarter-turned legs: the back apron reuses (the Shape's mortise count is unchanged by the back Add), OR refuses `apronLooseLinkedMeet` if 5×30 can't clear the corner. Pin whichever the code gives, after checking it by hand against the geometry, and record it in the ledger.
  - `a Shape user inside a definition placed twice still refuses`: group the four legs, place the group twice (the store's own actions on a test store, or the tree helpers the existing definition tests use), and Add on one copy's front legs: `apronLooseLinked('Front left')`.
  - Store: `one undo entry on linked legs` (`addApron` on quarter-turned legs, then `undo()` restores the doc).
  - Update the two existing `apronLooseLinked` expectations (the fu 674 "linked legs refuse" test and the store/panel refusal tests): linked legs now PLAN. Move the refusal expectation to the definition-copy case.
- [ ] **Step 2: Run** `npx vitest run src/document/apronLoose.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** per spec §4, in `loosePlan`:
  1. **The shared check:** refuse `apronLooseLinked` only when a leg's `storageKey` is shared with another world occurrence (a definition placed twice). Shape sharing passes.
  2. **The trial:** each Shape-user leg is stored as `plainOf(resolved leg)` (`shape` dropped); write it with the same tree helper the store's `unlinkBoards` uses (export a document-level helper if needed, and keep the store calling it). The reuse candidates are found per leg from the trial's `buttJoints` for the apron↔leg joint: `looseOldMortises(j, claimed)` on the leg's side, minus any in a `looseTenonJoints` pair. They are removed from the trial leg.
  3. `planAt(depth: number | null)`:
     - call the planner with `depth`, `only` and all or nothing as today;
     - then the union write on the REAL document plus the apron, leg by leg (read the second leg after the first's write). Each planned leg mortise either REUSES an existing mortise of that leg occurrence that `mortisesAgree` with it (flags exact, numbers 1e-9, `domino`/`material`/`ends` exact), or is appended through `mapWorld`;
     - then judge `mortiseFaults` on every mortise ADDED to any world part (compare each part's resolved mortise ids before and after), and assert `looseTenonJoints` pairs both apron ends with their legs.
     - Returns the `ApronPlan` (`legs` via `legsByTarget`, notes as today) or a failure kind: `'different'` when the only faulting added mortise sits where a removed reuse candidate was, else `'meet'`.
  4. **The search:** no Shape-user leg means `planAt(null)` alone, byte for byte as before. Otherwise try `planAt(null)`. On a failure, read the planned Auto half-depth `h0` (the leg-side mortise depth minus `mortiseClearance`) and try typed `h0 − k·grid` for k = 1, 2, … while `≥ 3/8"` (9 mm); the grid is the planner's (`1/16"`, or `1/25.4` metric). A Domino plan is never searched. The first success wins. Otherwise refuse `apronLooseDifferentMortise(leg)` if the Auto attempt failed `'different'`, else `apronLooseLinkedMeet(leg)`; the leg named is the first one carrying a faulting added mortise.
- [ ] **Step 4: Run** `apronLoose.test.ts`, `aprons.test.ts`, the store and panel apron suites, and `looseTenon*`. Expected: PASS. Run `npm run build`: clean.
- [ ] **Step 5:** Mutate (skip the reuse branch; search depths upward; drop the link-mate fault pass). Each must go red. **Commit** `feat(fu 931): loose aprons on linked legs — union, reuse, and a depth search when the union meets`.

### Task 2: Fit on linked legs, and one apron agreeing with itself

**Files:** `src/document/aprons.ts` (`apronRefitPlan`'s `claim` call sites); test `src/document/apronLoose.test.ts`.

- [ ] **Step 1: Write failing tests:**
  - `Fit on quarter-turned linked legs: a fitted apron writes nothing` (after four aprons).
  - `moving one leg: the apron using the shared mortise through another leg joins the closure`: move `Front right` 1/8" up (Y), then Fit the front apron. It either re-fits every member consistently (all 8 joints paired afterwards) or refuses `apronClosureDisagrees`; assert whichever the closure rule gives, after deriving it by hand.
  - `one stored mortise at both ends of one apron`: on legs where the front apron's two leg mortises are one stored mortise (quarter-turned legs: check with `holesKey` and ids that it is so; if not, build the case with two legs linked only to each other and turned 180), move `Front right` 1/8" sideways in Z. Expected: `apronClosureDisagrees([...])` naming the apron. Never a silent single-end write.
- [ ] **Step 2: Run.** Expected: the self-claim test FAILS (today `by === p` skips the check).
- [ ] **Step 3: Implement.** In the loose claim branch (and the tenon one, which shares the gap), when `claim` returns `p` itself, compare the stored-so-far mortise with the new plan through `mortisesAgree`, and on disagreement `return disagree(p, p)`. Make `disagree` name a single apron once.
- [ ] **Step 4: Run** all apron suites; `npm run build`.
- [ ] **Step 5:** Mutate (remove the self check), then **commit** `fix(fu 931): Fit refuses when one apron needs one shared mortise in two places`.

### Task 3: Docs and the browser check

- [ ] Inv 66's LOOSE clause, in full and condensed: linked legs are a union with reuse; the depth search over the typed Depth; definition copies refuse. Module map. Fu 931: a Status line, closed for Shapes, definition copies open. Fu 932 (M4): closed. A new copy-review follow-up for the three sentences. Record the CLAUDE.md test count after `npm test`.
- [ ] Browser check, `docs/browser-verification-apron-loose-linked-legs.md`, on the dev server in the user's Chrome:
  1. a quarter-turned linked table, four loose aprons one at a time, each with its readout and size;
  2. the link note;
  3. a Fit after a leg moves;
  4. an unturned linked table with its outside mortises visible;
  5. the definition-copy refusal;
  6. by eye, owed to the user.
- [ ] **Commit** `docs(fu 931): …`.
