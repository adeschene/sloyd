# Joinery tolerates miter slots, key kerfs and face biscuit slots — Implementation Plan (fu 970)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add joinery, Repair and a joined Refine stop refusing projects with spline slots, key kerfs or face biscuit slots; joinery leaves those parts' size and place alone, keeps pockets off the slots, never re-joins an already-biscuited contact; plus fu 905 round 1's residue (a), (c), (d).

**Architecture:** Round 1's machinery, widened: `recipes.ts`' local `jointed` and `featureZones.ts`' pre-call `leftAlone` gain the slot family; `watchFeatures`' bore rule gains slot/kerf boxes beside mortise boxes; `alreadyJoined.ts` `narrowSites` gains face-biscuit pairs beside loose pairs; `unjoin.ts` `sameJoined` starts comparing stored joint features; `fingerClaim.ts`' re-join guard splits corner-jointed parts (unchanged) from other kept parts (pockets may be re-cut).

**Tech Stack:** TypeScript, Vitest. `npm run build` is the typecheck gate (`npm test` does not typecheck).

**Spec:** `docs/superpowers/specs/2026-12-08-sloyd-joinery-tolerates-slots-design.md` (approved 2026-12-08). Round 1's spec, `docs/superpowers/specs/2026-12-07-sloyd-joinery-tolerates-mortises-design.md`, is the pattern this follows.

## Global Constraints

- Branch `joinery-tolerates-slots` off `master`; merge later with `git merge --no-ff`, never a PR. Stage explicit paths; never `git stash`.
- Every commit ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- A project with none of the three features is byte for byte as before on every path (runJoinery, Repair, Refine, the estimate). Every existing suite green unchanged, except tests that pinned the three refusals, which are REWRITTEN, not deleted.
- No schema change; no `DESIGN_SCHEMA` change (fu 322); `cornerJointed` itself is NOT widened (inv 56); no fault rule (`miterSlotFaults`, `miterKeyFaults`, `biscuitSlotFaults`, `mortiseFaults`) is touched (invs 68, 70 PROHIBITIONS).
- Biscuit slot geometry for any judgement: the JUDGED lens (`biscuitLens(…, 'judged')`, `faceBiscuitLens(…, 'judged')`), never the drawn one (inv 68).
- Mutate every test justified by a refusal, an ordering or a "cannot exceed" property (CLAUDE.md): revert the code line it pins, watch it go red, restore. Record each mutation in the commit body.
- Text: no length in any new string, so no `→ units` import (CLAUDE.md edge rule).
- Test-only modules are never imported by production code; the new fixture module is `*Fixtures.ts` and goes on `docs/module-map.md`'s test-only list.

## Review Focus

1. A LINKED (Shape) slotted part: `flatDocument` resolves the Shape's slots onto every user, so every user is left alone and every user's slots are watched — Task 3 pins it.
2. A definition copy (instance) with a slotted part: twin placements share one `cuts` array in the flat document; a pocket ruled out on one twin must be ruled out on both — Task 2 pins it.
3. A part with BOTH a mortise and spline slots: `leftAloneReason` picks the rect-joint sentence (first in order), and the slot boxes are still watched after the mortise boxes — Task 2 and Task 3 pin it.
4. A biscuited carcase where a side ALSO has a plain contact to a shelf: only the biscuited contacts are fixed; the shelf site is still sent — Task 4 pins it.
5. A joined Refine whose kept mortised part LOSES a non-joinery cut (a user's rabbet) in the re-join still comes back unjoined — Task 7 pins it.

---

### Task 0: Branch and fixtures

**Files:**
- Create: `src/generate/joints/slotJoineryFixtures.ts` (test-only)
- Test: `src/generate/joints/slotJoineryFixtures.test.ts`

**Interfaces:**
- Produces (each returns a fresh `SloydDocument`, every slot/kerf made by the real planner and applied through its apply function, never hand-written):
  - `splinedFrameWithPanel()`: `splineFixtures.ts` `frameParts()` + `splinePlan`/apply over `FRAME`, plus a plain panel inside the frame touching the top and bottom rails (2 sites, dado only).
  - `splinedBoxBottomUnder()`: `boxParts(0.75)` + splines on all four corners, plus a plain 3/4" bottom UNDER the four walls (4 rabbet sites).
  - `keyedBoxBottomUnder()`: the same box + `keyPlan`/apply kerfs, bottom under.
  - `splinedBoxWithDivider()`: the splined box, a plain bottom BETWEEN the walls and a plain divider spanning front to back.
  - `biscuitCarcase()`: a butt-jointed four-part carcase (two sides, top, bottom) joined by `buttBiscuitPlan`/apply, plus a plain shelf and a plain divider touching the slotted parts (8 sites).
  - `biscuitMiterFrameWithPanel()`: `biscuitFixtures.ts` `biscuitFrame()` plus a plain panel.

- [ ] **Step 1:** `git switch -c joinery-tolerates-slots`.
- [ ] **Step 2: Write `slotJoineryFixtures.test.ts`, pinning that each fixture reproduces the measurement (2026-12-08):**
  - every fixture: `joineryRefusal('joinery', …)` is non-null today (the refusal fires);
  - `splinedFrameWithPanel`: `findSites` gives 2 sites, panel entering; `applyJoints` with a dado at depth `ranges.dadoDepth[1]` at one site leaves `miterSlotFaults` reporting `meets` on that rail and `splineJoints` dropping from 4 to 2;
  - `splinedBoxBottomUnder`: 4 rabbet sites; one rabbet with the others butt trims the walls, `splineJoints` 4 → 0;
  - `biscuitCarcase`: 8 sites; `biscuitJoints` face pairs = 8;
  - every mitered corner in every fixture makes NO site (`findSites` never pairs two mitered parts at their miter) — the pin the spec asks for.
- [ ] **Step 3:** Build the fixtures until Step 2 passes. If a measured number does not reproduce, stop and report (the spec's measurement is the premise).
- [ ] **Step 4:** Commit `test(joinery): fu 970 slot fixtures, pinned to the measurement`.

### Task 1: The read-back sees joint features (spec D5)

**Files:**
- Modify: `src/generate/joints/unjoin.ts` (`sameJoined`)
- Test: `src/generate/joints/unjoin.features.test.ts` (new)

**Interfaces:**
- Produces: `sameJoined(a, b)` additionally requires, per part, `sameStoredFeatures(p, q)` for `mortises`, `rectTenons`, `miterSlots`, `miterKeys`, `biscuitSlots` (a local helper: absent ≡ absent; same length and order; per entry the same keys, strings/booleans exact, numbers within `GATE_TOLERANCE` via the existing `same`).

- [ ] **Step 1: Write the failing tests.** For each of the five kinds: take a joined document over a fixture carrying it (Task 0's fixtures with a plain part joined by `applyJoints`; for mortises and rect tenons, the stool fixture `stoolFixture.ts`), copy it, shift ONE stored entry's position field by 0.25 (a slot's `station`, a kerf's `at`, a face slot's `station`, a mortise's station field, a rect tenon's shoulder or offset field), and assert `sameJoined(joined, shifted) === false`; a control asserts `sameJoined(joined, structuredClone(joined)) === true`.
- [ ] **Step 2:** Run `npx vitest run src/generate/joints/unjoin.features.test.ts`. Expected: the five shift cases FAIL (the probe's finding: the gate passes them today), the control passes.
- [ ] **Step 3:** Implement. Ruling recorded in the commit: numbers within `GATE_TOLERANCE`, not bit-exact as the spec says, because `resizeAt` re-anchors mortises and face slots arithmetically and the gate's other numbers already use that tolerance; a 1/4" move is 10^6 tolerances away.
- [ ] **Step 4:** Run the new file, then `npx vitest run src/generate`. Expected: all green (no existing round trip moves a feature).
- [ ] **Step 5:** Commit `fix(joinery): the read-back gate compares stored mortises, tenons, slots and kerfs (fu 970 D5)`.

### Task 2: Pockets kept off slots and kerfs (spec D3)

**Files:**
- Modify: `src/generate/joints/featureZones.ts` (cache, `boreHit`, early gate), `src/document/ruledOutText.ts` (`FeatureWord`, verb)
- Test: `src/generate/joints/featureZones.slots.test.ts` (new)

**Interfaces:**
- Produces: `FeatureWord` gains `'spline slots' | 'biscuit slots' | 'key kerfs'` (all take `are`: replace the verb test with a `PLURAL` set of `holes`, `mortises` and the three). A per-part `SlotCache` beside `MortiseCache`: `(part) => { word: FeatureWord; region: Region }[] | null`, read once per `featureAllowed` call off the part as `flatDocument` gave it.
  - Region per entry = the axis-aligned box of the feature's vertices in board-local coordinates (`boxOf`-style min/max per `DIMENSION_ORDER`, as `mortiseRegion`): a spline miter slot's `slotPrism` mouth + floor (word `spline slots`); a biscuit miter slot's `biscuitLens(b, s, 'judged')` near + far + mouth (`biscuit slots`); a kerf's `keyPrism` near + far (`key kerfs`); a face slot's `faceBiscuitLens(b, s, 'judged')` (`biscuit slots`).
  - A feature whose reader returns null (no usable miter, a bad kerf line) gets the WHOLE stock box `[0, length] × [0, width] × [0, thickness]` as its region (spec: degenerate rules every pocket kind into that part out).
- `boreHit` checks slot regions AFTER mortises, moved by the same running shift; returns the entry's word.
- The early gate (`featureAllowed`'s first line) adds `hasMiterSlots(b) || hasMiterKeys(b) || hasBiscuitSlots(b)`.

- [ ] **Step 1: Write the failing tests** (call `featureAllowed(flat, findSites(flat))` directly; the refusal is irrelevant here):
  - `splinedFrameWithPanel`: both sites lose `dado`; the ruled-out entries name the rail, word `spline slots`; `ruledOutLine` reads `Panel → Top: left as a butt — Top's spline slots are in the way of every joint.` (names as the fixture has them).
  - `splinedBoxBottomUnder`: `rabbet` ruled out at all four sites, word `spline slots`.
  - `splinedBoxWithDivider`, `keyedBoxBottomUnder`'s non-meeting kinds and `biscuitMiterFrameWithPanel`: whatever the measurement showed harmless stays allowed (assert the exact `allowed` lists equal what `featureAllowed` returns with the slot rule removed — compute that baseline once in the test by stripping the slots from a copy).
  - `biscuitCarcase` sites 5–8 (shelf, divider): kinds whose pocket meets a face slot are ruled out with `biscuit slots`; the rest kept.
  - A degenerate kerf (a copy of `keyedBoxBottomUnder` with one kerf's `line` changed so `keyPrism` returns null): every pocket kind into that wall is ruled out.
  - Review Focus 2: the splined frame inside a Definition used twice; both copies' panel sites lose `dado`.
  - Review Focus 3: a rail with a mortise AND spline slots; a pocket meeting only the slots is ruled out with `spline slots`.
  - Byte for byte: a slot-free fixture's `featureAllowed` result is `toBe` the input `sites` array (the early return).
- [ ] **Step 2:** Run `npx vitest run src/generate/joints/featureZones.slots.test.ts`. Expected: FAIL (nothing ruled out today).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it, then `npx vitest run src/generate src/document`. Expected: green.
- [ ] **Step 5:** Mutate: remove the slot check from `boreHit` → the frame and box tests go red; remove the early-gate clause → the same; restore.
- [ ] **Step 6:** Commit `feat(joinery): pockets kept off miter slots, key kerfs and face biscuit slots (fu 970 D3)`.

### Task 3: Slotted parts left alone (spec D2)

**Files:**
- Modify: `src/generate/joints/recipes.ts` (`jointed`, `leftAloneReason`), `src/generate/joints/featureZones.ts` (pre-call `leftAlone`), `src/document/slotJointText.ts` (new; the sentence)
- Test: `src/generate/joints/recipes.slots.test.ts` (new)

**Interfaces:**
- Produces: `slotJointedLeftAlone(part: string, b: Pick<Board, 'miterSlots' | 'miterKeys' | 'biscuitSlots'>): string` = `` `${part} has ${what}, so joinery leaves its size and place alone` ``, `what` the FIRST kind the part has in this order: a spline miter slot → `spline slots`; a biscuit miter slot → `biscuit slots`; a kerf → `key kerfs`; a face slot → `biscuit slots`. Throws on a part with none (as `rectJointWords`).
- `recipes.ts`: `const jointed = (b) => cornerJointed(b) || hasRectTenons(b) || hasMortises(b) || hasMiterSlots(b) || hasMiterKeys(b) || hasBiscuitSlots(b)`; `leftAloneReason` order: box joints, dovetails, rect tenon/mortise (when it has either), then `slotJointedLeftAlone`.
- `featureZones.ts` `leftAlone(s)`: the same five-way test (round 1's two plus the three).

- [ ] **Step 1: Write the failing tests:**
  - `biscuitCarcase` sites 1–4 (side entering top/bottom): every `GROWS_OR_MOVES_E` kind is ruled out pre-call, `leftAlone: true`; `ruledOutLine` reads `Left → Bottom: left as a butt — Left has biscuit slots, so joinery leaves its size and place alone.`
  - `keyedBoxBottomUnder` (kerfs clear of the rabbet pocket — assert first that Task 2 rules nothing out there): `applyJoints` with ONE rabbet and the others butt is refused with the left-alone sentence of the trimmed wall (`… has key kerfs, so …`), and the walls are unchanged in the result. If Task 2 already rules the rabbet out on this fixture, find the measured alternative (the bottom between the walls entering a keyed wall at a mortise-tenon site, grown entering part = the plain part, receiver keyed: assert only a pocket) and ledger a ruling; the spec requires SOME fixture pinning the post-call refusal.
  - Grow skip: a slotted ENTERING part at a site where the pre-call is bypassed (call `applyJoints` directly with `mortise-tenon`): result `skipped` with the slot sentence.
  - Review Focus 1: a linked (Shape) pair of slotted walls; every user is left alone.
  - Review Focus 3: a part with a mortise and spline slots gets the rect-joint sentence.
  - `slotJointedLeftAlone`'s four words, and its throw.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run, then `npx vitest run src/generate src/document`. Expected: green.
- [ ] **Step 5:** Mutate each widened clause of `jointed` and of `leftAlone` (drop `hasBiscuitSlots`, then `hasMiterKeys`, then `hasMiterSlots`): each drop turns at least one test red. Restore.
- [ ] **Step 6:** Commit `feat(joinery): parts with miter slots, key kerfs or face biscuit slots are left alone (fu 970 D2)`.

### Task 4: Already biscuited (spec D4)

**Files:**
- Modify: `src/generate/joints/alreadyJoined.ts` (`narrowSites`), `src/generate/run.ts` (`ruledOutLines`, `sent`, `joineryShape`/`joineryEstimateUsd` callers), `src/App.tsx` (lines ~118–149), `src/document/ruledOutText.ts`
- Test: `src/generate/joints/alreadyBiscuited.test.ts` (new)

**Interfaces:**
- `NarrowedSites` gains `biscuited: number[]` (site ids, site order). A site whose `enter`/`receive` (either order) are the `a`/`b` of a `biscuitJoints(flat)` entry with at least one `kind: 'face'` pair is fixed as butt, its ruled-out entries removed, its id in `biscuited`. Called only when `flat.boards.some(hasBiscuitSlots)`; otherwise `biscuited: []` and no call (byte for byte). Precedence: a site in `loose` is not also put in `biscuited`.
- `alreadyBiscuitedLine(enter, receive)` = `` `${enter} → ${receive}: left as it is — already biscuited.` `` (Claude's call at planning: the spec's draft words "already joined with biscuits" follow round 1's DRAFT; round 1's copy review fu 972 settled its line as `already loose-tenoned`, so this matches the settled form. Ledger it.)
- Wherever `loose` means "not sent / not priced" (`sent`, the estimate's `loose` argument, App's `joineryEstimateUsd` call), pass `[...loose, ...biscuited]`; `ruledOutLines` takes `biscuited` and pushes `alreadyBiscuitedLine` at the same place as the loose line. `usesLoose` is unchanged (it is about loose pairs only).

- [ ] **Step 1: Write the failing tests:** `narrowSites` over `biscuitCarcase`: `biscuited` = the four side↔top/bottom site ids, those sites `allowed: ['butt']`, none of them in `ruledOut`; the shelf and divider sites unchanged from `featureAllowed`'s result (Review Focus 4). `ruledOutLines` (export it for the test if it is not, or test through `runJoinery` with the scripted client the existing `looseBuild.test.ts` uses) gives four `already biscuited` lines. `joineryShape` for the carcase counts only the sites that are sent. A biscuit-free document: `biscuited` is `[]` and `biscuitJoints` is never called (spy).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run, then `npx vitest run src/generate src/document`. Expected: green.
- [ ] **Step 5:** Mutate: drop the `biscuited` ids from the not-sent list → the estimate test goes red. Restore.
- [ ] **Step 6:** Commit `feat(joinery): a contact already joined with face biscuits is never sent (fu 970 D4)`.

### Task 5: The three refusals come off (spec D1)

**Files:**
- Modify: `src/generate/joints/tapers.ts` (remove `splineRefusal`, `keyRefusal`, `faceSlotRefusal`, `SPLINE_TEXT`; `joineryRefusal`'s chain and its doc comment), `src/generate/joints/repair.ts:6,134`, `src/generate/refine.ts:18,99-107`, `src/document/keyText.ts` (`KEY_REFUSAL`), wherever `FACE_SLOT_REFUSAL` lives, `slotKindWord` if it becomes dead
- Test: rewrite the tests that pinned the three refusals (`grep -rln "splineRefusal\|keyRefusal\|faceSlotRefusal\|can't join a part with a .* miter\|biscuit slot yet\|key kerf yet" src`)

- [ ] **Step 1:** Rewrite each pinning test to the new behaviour (a splined/keyed/face-biscuited project: `joineryRefusal` returns null; Repair and a joined Refine proceed). Add end-to-end `runJoinery` tests with the scripted client over `splinedBoxWithDivider` (bottom and divider joined; `splineJoints` still 4; slots identical) and `biscuitCarcase` (shelf and divider joined; 8 face pairs; four `already biscuited` lines).
- [ ] **Step 2:** Run them. Expected: FAIL (refused).
- [ ] **Step 3:** Remove the three steps and their dead texts; renumber prose that cites the chain's step order ("SIXTH step" etc.) in words. `npm run build` must pass (the exports test catches a dead export).
- [ ] **Step 4:** Run `npx vitest run src/generate src/document src/exports.test.ts`. Expected: green.
- [ ] **Step 5:** Commit `feat(joinery): splined, keyed and face-biscuited projects are no longer refused (fu 970 D1)`.

### Task 6: Residue (a) — corner-jointed entering parts ruled out before the call

**Files:**
- Modify: `src/generate/joints/featureZones.ts` (`leftAlone` adds `cornerJointed`; its comment loses "Box-jointed and dovetailed parts are not")
- Test: `src/generate/joints/featureZones.cornerJointed.test.ts` (new)

- [ ] **Step 1: Measure first.** Write a throwaway script (scratch, not committed) running `featureAllowed` before and after the change over every box-joint and dovetail fixture (`boxJointsUnevenFixtures.ts`, `dovetailFixtures.ts`, and the fixtures in `boxJoints*.test.ts`/`dovetail*.test.ts` that reach joinery). For each changed site, check with `applyJoints` that today the kind was SKIPPED after the call (`skipped` carries `leftAloneReason`). Record the list in the ledger. If any changed site today JOINS (applies without a skip), STOP and report: that is a regression, not the residue (spec D2).
- [ ] **Step 2:** Write the tests pinning the measured list: each site's grow/move kinds ruled out pre-call with `leftAlone: true` and the box-joint/dovetail sentence.
- [ ] **Step 3:** Run. Expected: FAIL.
- [ ] **Step 4:** Implement; run `npx vitest run src/generate`. Expected: green, except tests that pinned the old post-call skip, rewritten to the pre-call (list them in the commit body).
- [ ] **Step 5:** Mutate: drop `cornerJointed` from `leftAlone` → red. Restore.
- [ ] **Step 6:** Commit `feat(joinery): box-jointed and dovetailed entering parts ruled out before the call (fu 970 residue a)`.

### Task 7: Residue (d) — a kept part's joinery pockets may be re-cut (spec D6)

**Files:**
- Modify: `src/generate/joints/fingerClaim.ts` (`changedBoxJointed` → `changedKept`), `src/generate/run.ts:363-407`
- Test: `src/generate/joints/changedKept.test.ts` (new); existing `changedBoxJointed` tests renamed, unchanged in substance

**Interfaces:**
- Produces: `changedKept(original: SloydDocument, refinedPlain: SloydDocument, joined: SloydDocument, names: readonly string[], drop = 0): string | null`. Per name, `p` = original's flat part, `q` = joined's:
  - `cornerJointed(p)`: exactly today's test (finger sets, dovetails, size, position with `drop`, cuts as a set).
  - otherwise: size and position (with `drop`) as today; `mortises`, `rectTenons`, `miterSlots`, `miterKeys`, `biscuitSlots`, `dovetails` and `holes` equal to `p`'s exactly (JSON); and every cut of the REFINED PLAIN part `r` (refinedPlain's flat part of that name) is in `q.cuts` as a multiset (ids ignored; reuse `sameCutSet`'s cut equality). Extra cuts in `q` are the re-join's and are allowed.
- `run.ts` passes `refined` (the plain design `runJoinery` was given) as `refinedPlain`.

- [ ] **Step 1: Write the failing tests:**
  - A joined Refine fixture (follow `rectTenonsRefine.test.ts`' shape): a kept MORTISED post; a rail entering it with a dado whose rail section changes in the refined design. `changedKept` returns null (today `changedBoxJointed` returns the post's name).
  - The same with a kept BOX-JOINTED part instead: returns its name (inv 61 (c), unchanged).
  - The mortised post's mortise moved 1/4" in `joined`: returns the name.
  - Review Focus 5: the refined plain post has a user's rabbet cut that `joined` lacks: returns the name.
  - The post resized in `joined`: returns the name.
- [ ] **Step 2:** Run. Expected: the first FAILS; the rest pass or fail per today's code (record which).
- [ ] **Step 3:** Implement; update `run.ts`.
- [ ] **Step 4:** Run `npx vitest run src/generate`. Expected: green.
- [ ] **Step 5:** Mutate: make the non-corner branch call the corner branch → the first test red; drop the plain-cut subset check → Review Focus 5 red. Restore.
- [ ] **Step 6:** Commit `feat(refine): a kept part's joinery pockets may be re-cut; corner-jointed parts unchanged (fu 970 residue d)`.

### Task 8: Property, full gate and docs

**Files:**
- Modify: `src/generate/joints/unjoin.property.test.ts`; `docs/invariants.md`, `CLAUDE.md`, `docs/module-map.md`, `docs/follow-ups.md`, `docs/versioning.md` (no change expected: confirm), `docs/browser-verification-joinery-tolerates-slots.md` (new)

- [ ] **Step 1:** `unjoin.property.test.ts`: add a slotted member to a family where the generator allows (a splined box or biscuited carcase with generated plain parts), proving any `applyJoints` output reads back through `gateUnjoin`. Run it.
- [ ] **Step 2:** `npm test` (re-run timing guards quietly if they flake under load) and `npm run build`. Expected: green; record the test and file counts.
- [ ] **Step 3: Docs** (rules in full in `docs/invariants.md`, condensed in CLAUDE.md, PROHIBITIONS verbatim and unchanged):
  - Inv 41: the refusal list loses miter slots, key kerfs and face biscuit slots; "joinery leaves alone" gains them; no pocket meets one; an already-biscuited contact is never sent; corner-jointed entering parts ruled out pre-call.
  - Invs 68, 69, 70: one line each (left alone; no pocket meets it).
  - Inv 61 (c): the guard's split; corner-jointed parts unchanged.
  - `docs/module-map.md`: tapers.ts, recipes.ts, featureZones.ts, alreadyJoined.ts, run.ts, unjoin.ts, fingerClaim.ts, new `slotJointText.ts`, test-only `slotJoineryFixtures.ts` on the list.
  - `docs/follow-ups.md` (each Status line INSIDE its entry): 970 CLOSED (lean and compound refusals kept by decision, invs 57 and 59; round tenons → 460; (b) record-only; (c) closed by measurement); 460 gains a line that `tenonRefusal` is its to lift; two new record-only entries: a per-site depth cap so a pocket's shallow depths survive a feature (every feature, spec D3), and a miter slot/kerf rebase in `resizeEnd`/`resizeAt` (spec non-goals). Update CLAUDE.md's NEXT/record-only lists.
  - `docs/browser-verification-joinery-tolerates-slots.md`: the spec's two browser rows (splined box + bottom + divider; biscuited carcase + shelf), paid runs within the 10 approved, owed to the user's eye.
- [ ] **Step 4:** Commit `docs: fu 970 invariants, module map, follow-ups and browser check`.
