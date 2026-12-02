# Loose tenon the joints over linked legs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Loose tenon the joints over parts linked as a Shape plans the UNION of every link-mate's mortises, judged by the planner's own corner and fault rules, and writes it once into the Shape (fu 938).

**Architecture:** in `looseTenonPlan.ts` `planOnce`, steps 7–9 group entries by STORAGE TARGET instead of world part: every planned Shape user's entries go to one target judged on ONE representative board (every geometric field of a linked part is shared, inv 45; only id, name, position, rotation and `mirrored` are a user's own), each entry's mortise carried into the representative's frame through the stored form (`storedMortiseForm`, its own inverse). Exact twins (the same stored mortise planned by two joints, e.g. quarter-turned legs) count once. Step 9 writes the deduped union to one user per Shape; `oneTargetPerGroup` stays for definition-copy groups. Shape users get the face rule (fu 936) automatically.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-sloyd-loose-linked-legs-design.md`

## Global Constraints

- No schema change. A plan with no Shape user carrying entries is byte for byte as before: every existing test green, untouched.
- Add apron unchanged (its trial `plainOf`s its legs, so they are no Shape users there): `apronLoose.test.ts` and `aprons.test.ts` green, untouched.
- `LooseOpts.noUnion?: true` restores today's behaviour (step 9 refuses a disagreeing Shape group); `looseAgainPlan` passes it.
- Never shorten a Domino; never move a stored mortise; never widen `mortiseFaults`; `oneTargetPerGroup` (shared with four planners) untouched.
- A skip or refusal names the entry's OWN world part, never the representative's (which may be an unselected link-mate).
- Messages: no new sentence (existing `looseWouldMeet`, `looseFaultReason`, `dominoLinkedMeet` words).

## Review Focus

1. A MIRRORED link-mate (`mirrored: true` user): its entries carried into the representative's frame and the union raised back into its flags — test `a mirrored link-mate: same joints as unlinked, union fault-free` (Task 1).
2. Exact twins from two joints: deduped in step 7 (never "meet each other"), in step 8 (no self-meet fault) and in step 9 (one stored mortise, ONE id) — the quarter-turned case pins it.
3. Twins shortened differently (e.g. one corner partner skipped): both kept, they meet, step 8 skips — never two near-equal mortises written. Test by a fixture where only one leg's twin has a corner partner (turn-0, three rails).
4. An unselected link-mate: receives the union (world mortises present), names never its own.
5. Selection order: the result as a multiset is identical for the ids reversed and shuffled.

---

### Task 1: the union in the planner

**Files:**
- Modify: `src/document/looseTenonPlan.ts` (`LooseOpts.noUnion`, `planOnce` steps 7–9, the face-rule pass)
- Modify: `src/document/looseAgain.ts` (pass `noUnion: true`)
- Test: `src/document/looseTenons.linked.test.ts` (new); fixtures from `apronLooseFixture.ts` (`turnedLinkedTableDocument`, `quarterTurnedLinkedTableDocument`) and `apronTenonsFixture.ts` (`linkedTableDocument(true)`); rails as `apronLoose.test.ts`' "one at a time cuts exactly what…" builds them (`apronPlan` on the UNLINKED table, `mortises` deleted, `insertItems`).

**Interfaces:**
- Produces: `LooseOpts.noUnion?: true`.

- [ ] **Step 1: tests** (`looseTenons.linked.test.ts`; helper `rails(doc, pairs, domino)` and `legSig(doc)` = each leg's world mortise centres/size/depth/domino, sorted, as `apronLoose.test.ts`' `legSig`):
  - for each of `turn0`, `turned180`, `quarter` × {shop-made, `5x30`}: four rails all selected → `typeof lp !== 'string'`, `lp.skipped` `[]`, `lp.joints === 8`; after `applyLooseTenons`, `looseTenonJoints` finds 8; every leg's `mortisesOf` length is 4, 3, 2 respectively and every mortise has `mortiseFaults(...) === []`; the four legs' stored-form lists are equal as multisets.
  - shop-made: every leg mortise `depth` equals the UNLINKED all-at-once plan's (9/16" + c as stored there).
  - 5x30: `legSig` equals four Add aprons' (`addLooseApron` ×4, `{ domino: '5x30' }`) in the same arrangement.
  - quarter 5x30: each leg's width-face centre world y 26.5, thickness-face 27.3125.
  - order-free: ids reversed and a fixed shuffle give the same `legSig` and joint count.
  - turn-0 TWO parallel rails (front, back), shop-made: 4 joints, each leg 2 opposite width-face mortises, both depth `floorGrid((1.5 − 2c − TOUCH)/2) + c` (the head-on rule), fault-free.
  - turn-0 THREE rails (front, back, left side), shop-made (Review Focus 3): no faulted mortise written; joints and skips pinned as measured.
  - an unselected link-mate: select only the front rail and its two legs on turn-0 → the back legs (unselected) carry both mortises in the world.
  - a mirrored link-mate (Review Focus 1): `turnedLinkedTableDocument` with the right legs `mirrored: true` (along their own `mirrorDim`) instead of turned 180, if `linkByRole` links it; else a hand-built Shape: 8 joints, fault-free, mirrored user's world mortises at the planned places.
  - unchanged: a definition placed twice (`placedTwiceTableDocument` + rails) still refuses with today's sentence; `looseAgainPlan` on a linked table (Again) returns today's result (pin it before the change).
- [ ] **Step 2:** run `npx vitest run src/document/looseTenons.linked.test.ts` — FAIL (step 9 refuses).
- [ ] **Step 3: implement.**
  - `targetOf(id)`: `shape:<id>` when the world part is a Shape user and `!opts?.noUnion`, else the id. `repOf(target)`: the first `world0` board in that Shape (world order).
  - `mOn(R, e)`: `mortiseOf(doc, e, c)` when `e.s.b.id === R.id`, else `storedMortiseForm(doc, R, storedMortiseForm(doc, e.s.b, [m]))[0]`.
  - `onPart()` keys by target; every reader in steps 7–8 (`withNew`, `meets`, frames in `corners()`, step 8's fault loop and `addedFeatureFault`) takes the target's representative and `mOn`. `withNew` drops an entry whose `mOn` mortise equals an earlier one's exactly (`agreeMortises`' fields, 1e-9); `corners()` skips a pair whose two mortises are exact twins.
  - Names in skips: `p.s.b.name` / the entry's own part (Global Constraints).
  - Face rule: a Shape user (union on) counts as in `offsetFaces`.
  - Step 9: for each Shape target, the deduped union in the stored form, ordered as today's C11 sort over all its entries, raised into ONE planned user (`storedMortiseForm(doc, user, …)`); that user alone goes in `fresh` for its Shape; `oneTargetPerGroup` runs over the rest. Ids: the first twin's.
  - `looseAgain.ts`: `noUnion: true`.
- [ ] **Step 4:** run the new file and `npx vitest run src/document/looseTenon src/document/apronLoose src/document/aprons` — PASS.
- [ ] **Step 5: mutate** (each must fail a test; restore): drop the twin dedupe in `withNew` (quarter fails); drop the face rule for Shape users (quarter 5x30 / turned180 5x30 fail); use `mortiseOf` instead of `mOn` in step 7 (turned180 or the mirrored test fails); `noUnion` ignored (the Again pin fails). Commit `feat(fu 938): Loose tenon the joints over linked legs, the union`.

### Task 2: docs and the full gate

- [ ] `docs/invariants.md` inv 71 (full): the linked clause — "On parts linked as a SHAPE (fu 938) the planner judges the UNION: every user's planned mortises on one representative in the stored frame, exact twins once, the corner and fault rules as on one part; written once into the Shape. Again keeps today's refusal (`noUnion`)."; CLAUDE.md inv 71 condensed: `**On LINKED parts** (fu 938) Loose tenon the joints plans the UNION, judged on one representative, written once.`
- [ ] `docs/follow-ups.md`: fu 938 status (built); new fu 940 (reuse an unpaired stored mortise at a contact / mixing Add apron and Loose tenon the joints on one linked table, ask first); fu 941 (Loose tenon again over linked legs, ask first). Spec "Amended": one representative judges every user (geometry shared), so the unselected-mate cut test became "receives the union".
- [ ] `npm test` (timing guards re-run alone) and `npm run build`. Commit.

### Task 3: browser check (dev server, the user's Chrome)

- [ ] `docs/browser-verification-loose-linked-legs.md`: a new project, quarter-turned linked legs, four plain rails placed by the store, select all, Loose tenon the joints (panel), Domino 5x30: 8 joints, no skip line; a duplicate with shop-made: 8 joints. By eye owed. Project left in place.
