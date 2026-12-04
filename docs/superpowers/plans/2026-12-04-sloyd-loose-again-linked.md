# Loose tenon again over linked parts (fu 941) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `Loose tenon again` re-plans joints on linked (Shape) parts through the union, keeping, and naming, any joint whose re-plan would change a mortise another joint or a cut tenon shares through the storage.

**Architecture:** `looseAgainPlan` (`src/document/looseAgain.ts`) stops passing `noUnion` (removed from `LooseOpts`). Its fixed point gains an outcome check: after a pass that skips nothing, the plan is applied to the trial and every PROTECTED mortise (outside loose pairs' halves and cut-tenon claims) must still have an exact twin on its world part; J joints sharing a broken one's (storage group, id) move to the kept set and the loop re-runs. `extra` is filtered against the ORIGINAL document's recognised pairs and reaches Again's note.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-sloyd-loose-again-linked-design.md`

## Global Constraints

- No schema change; an unlinked Again is byte for byte as before (every existing `looseTenons.again.test.ts` / `looseAgain.test.ts` case passes unchanged).
- Every refusal stays before any mutation; ONE undo entry (store unchanged but for the note).
- Sentences live only in `looseTenonText.ts` (drafts; copy review fu 945).
- Branch `loose-again-linked`; merge `--no-ff` to master; no deploy without the user's "merge and deploy".
- `npm run build` before claiming it compiles; mutate every new test.

## Review Focus

1. A partial Again on Auto (legs + one rail, quarter-turned) must keep NOTHING: the exact-twin rebuild is harmless (Task 2 test).
2. A picked material on a partial Again changes a shared mortise without breaking recognition: must keep (Task 2 test).
3. Domino joints keep their size on Again, so a typed Width must not break a shared Domino mortise (Task 2 test: qt 5x30 typed keeps nothing).
4. Add apron tables (fu 931 depths) and the fu 940 mix: full Again re-plans 8 (Task 1 tests).
5. `extra` must not report joints that existed before (Task 1 test, qt partial Auto: `extra` absent).

---

### Task 1: Again plans the union; `noUnion` removed; `extra` filtered and noted

**Files:**
- Modify: `src/document/looseAgain.ts` (drop `noUnion: true`; filter `extra`)
- Modify: `src/document/looseTenonPlan.ts` (remove `noUnion` from `LooseOpts` and its three reads; update the `offsetFaces` comment)
- Modify: `src/document/looseTenonText.ts` (`looseAgainNote(joints, skipped, doubled = 0, extra = [])`, the same `, and N more through linked parts: …` tail as `looseTenonedNote`)
- Modify: `src/store/store.ts` (`looseTenonAgain` passes `plan.extra`)
- Test: `src/document/looseTenons.linked.test.ts`, `src/document/looseTenons.plan.test.ts`, `src/document/looseTenons.stagger.test.ts`, `src/document/looseTenonText.test.ts` (or wherever `looseAgainNote` is tested)

**Interfaces:**
- Produces: `looseAgainNote(joints: number, skipped: readonly {a,b,reason}[], doubled?: number, extra?: readonly (readonly [string, string])[]): string`.

- [ ] **Step 1: Failing tests** in `looseTenons.linked.test.ts`, new `describe('Loose tenon again over linked parts (fu 941)')`:
  - for each of `ARRANGEMENTS` × `[null, '5x30']`, on (a) `applied(withRails(make()), domino).after`, (b) `make()` with `addLooseApron` over all four `PAIRS` (`{ domino }` when Domino), (c) the fu 940 mix (`orderA`'s doc, then `applied(…)` over all): `looseAgainPlan(doc, ALL, FIELDS(domino))` is a plan with `joints === 8`, `skipped === []`, no `extra`; applied, `looseTenonJoints` has 8, every leg's `localSig` alike, `faultFree`.
  - qt partial (legs + `Rail 0`, Auto, shop-made): a plan, `joints === 2`, `extra` undefined.
  - Flip the two `unchanged: … Again …` snapshots (lines ~488 and ~501) to these expectations (delete them; the new cases cover them).
  - `looseAgainNote(2, [], 0, [['Front left', 'Rail 2']])` equals `'Loose-tenoned 2 joints again, and 1 more through linked parts: Front left – Rail 2.'`
- [ ] **Step 2: Run** `npx vitest run src/document/looseTenons.linked.test.ts` — the full-Again cases FAIL with the `looseLinkedDisagree` string.
- [ ] **Step 3: Implement.** Remove `noUnion` (type, `spares`/`cands`, `unionShape`). In `looseAgainPlan`, compute `before = new Set(pair keys of looseTenonJoints(flatDocument(doc)) by world ids)` once; on the returned plan set `extra` to the planner's `extra` filtered to name pairs whose ids are not in `before` (map names back through `flatDocument(doc)`; omit the key when empty). Store: `looseAgainNote(plan.joints, plan.skipped, plan.doubled, plan.extra)`.
- [ ] **Step 4: The `noUnion` tests.** `looseTenons.plan.test.ts` "noUnion (Loose tenon again's)…": rewrite to the union's outcome on the same two docs (measure; pin `joints`/`skipped` or the refusal it gives) or delete if `looseTenons.linked.test.ts` already pins it — say which in the commit. `looseTenons.stagger.test.ts` "LINKED legs … noUnion": keep the union half (8 joints), drop the `noUnion` half; `dominoLinkedMeet`'s literal expectation stays (still reachable from Add apron's `noStagger`).
- [ ] **Step 5: Run** `npx vitest run src/document/looseTenon* src/document/looseAgain* src/store` — PASS. Mutation: restore `noUnion: true` in Again → the full-Again cases fail; drop the `before` filter → the qt partial `extra` case fails.
- [ ] **Step 6: Commit** `feat(fu 941): Loose tenon again plans the union over linked parts; noUnion removed; extra filtered and noted`.

### Task 2: Keep a joint whose re-plan would change a shared mortise

**Files:**
- Modify: `src/document/biscuits.ts` (export `storageGroupOf(doc: SloydDocument, id: string): string`, `stripPerGroup`'s `groupOf` lifted out; `stripPerGroup` uses it)
- Modify: `src/document/looseAgain.ts` (the outcome check in the fixed point)
- Modify: `src/document/looseTenonText.ts` (three reasons)
- Test: `src/document/looseTenons.linked.test.ts`, `src/document/looseTenonText.test.ts`

**Interfaces:**
- Consumes: Task 1's union Again.
- Produces (`looseTenonText.ts`; each is a skip REASON, `LOOSE_AGAIN_KEPT` appended by `looseAgainPlan` as today):
  - `looseAgainSharesJoint(part: string, a: string, b: string)` → `` `its mortise in ${part} also serves ${a} – ${b} through the shared part; select that joint too, or make the part unique` ``
  - `looseAgainSharesKept(part: string, a: string, b: string)` → `` `its mortise in ${part} also serves ${a} – ${b}, which is kept` ``
  - `looseAgainSharesTenon(part: string, tenonPart: string)` → `` `its mortise in ${part} also holds ${tenonPart}'s tenon through the shared part` ``

- [ ] **Step 1: Failing tests** (new cases in the Task 1 describe):
  - qt `withRails` table loose-tenoned shop-made; Again over legs + `Rail 0` with `{ width: 1, thickness: 0.25 }`: every joint the plan re-plans leaves each PROTECTED mortise (every half of the 6 outside pairs, by world part) with an exact twin after applying (helper `twinned(before, after, protectedHalves)` comparing every `Mortise` field but `id`, numbers to 1e-9); `looseTenonJoints` still 8; `skipped` non-empty, each reason ending `LOOSE_AGAIN_KEPT` and built from `looseAgainSharesJoint(...)` (pin the exact list with an inline snapshot after a first run, then READ it: the parts named must be the rails the spike measured, `Rail 2`/`Rail 3` on `Front left`/`Front right`).
  - The same with `{ material: <a catalog material id> }`, shop-made and `5x30`: kept, twins hold.
  - The same selection on Auto (shop-made and `5x30`) and qt `5x30` typed Width/Thickness: `skipped === []`.
  - Closure: a fixture where the planner itself skips one J joint (e.g. qt partial selection with a typed `count` too large for one rail only, or a rail resized so its joint faults — pick one the builder can make fault for ONE joint) and another J joint shares its mortise: both kept; the second's reason is `looseAgainSharesKept`.
  - Cut tenon: a linked-leg table where one leg's union mortise also seats a rect tenon on another leg (build: loose-tenon the linked table, then give an unselected rail a `RectTenon` seated in the twin mortise on a mate, as `mortiseJoints` recognises); Again with a typed width over legs + the loose rail: that loose joint kept with `looseAgainSharesTenon`, the rect tenon still seated after.
  - Definition placed twice (`placedTwiceTableDocument`, loose-tenoned with both copies selected, if the first pass allows it; else build the copies' joints by hand): a partial Again with a typed width keeps by `storageKey` group exactly as by Shape — or, if C9 refuses every partial selection there, pin that refusal and say so.
  - Unit: the three sentences equal the strings above for sample names.
- [ ] **Step 2: Run** — the typed and material cases FAIL (twins broken, nothing skipped).
- [ ] **Step 3: Implement** in `looseAgainPlan`:
  - Before the loop: `flat0 = flatDocument(doc)`; PROTECTED = for every `looseTenonJoints(flat0)` pair NOT both-sided in the selection's jobs, each half `{ part: worldId, m: Mortise, other: [aName, bName], pairKey }`; plus every `mortiseJoints(flat0)` claim `{ part, m, tenonPart: name }`. A pair whose part-pair key is a job's `key` is not protected while that job is in J; it IS protected once the job is kept (recompute per pass from `J`).
  - In the loop, when `plan.skipped.length === 0`: `after = applyLooseTenons(trial, plan)`; broken = protected items whose `part` in `worldParts(after)` has no mortise agreeing with `m` (all fields but `id`, numbers within `EPS`). If none: return as today. Else for each broken item, the J jobs having an old mortise `o` with `storageGroupOf(doc, o.id) === storageGroupOf(doc, item.part)` and `m.id === item.m.id` move to `kept` (reason: tenon → `looseAgainSharesTenon`; a pair whose joint is a kept job → `looseAgainSharesKept`; else `looseAgainSharesJoint`; `part` = the broken item's part name; + `LOOSE_AGAIN_KEPT`); none found → `throw new Error('looseAgainPlan: a shared mortise broke with no joint sharing it')`. `continue`.
- [ ] **Step 4: Run** `npx vitest run src/document/looseTenon* src/document/looseAgain* src/document/biscuit*` — PASS. Mutations, each must fail a test: skip the twin check; drop the claims from PROTECTED; key by world part id instead of `storageGroupOf`; drop the per-pass recompute (kept jobs' pairs unprotected).
- [ ] **Step 5: Commit** `feat(fu 941): Again keeps a joint whose re-plan would change a mortise shared through the storage`.

### Task 3: Docs, build, browser

**Files:** `docs/invariants.md` (inv 71), `CLAUDE.md` (inv 71 condensed: replace "Again keeps today's refusal (`noUnion`)" with "Again plans the union too, keeping (and naming) a joint whose re-plan would change a mortise another joint or a cut tenon shares through the storage"), `docs/module-map.md` (`looseAgain.ts`, `biscuits.ts` `storageGroupOf`), `docs/follow-ups.md` (941 BUILT; 942's `extra` record-only line closed; new 945 copy review), `docs/browser-verification-loose-again-linked.md`.

- [ ] **Step 1:** `npm run build` — passes. `npm test` — all pass (re-run timing guards quietly if one flakes); record the count.
- [ ] **Step 2:** Docs as listed; commit `docs(fu 941): …`.
- [ ] **Step 3:** Browser check on the dev server in the user's Chrome (dev profile, a DUPLICATE of `Linked loose table (quarter-turned)`): Again over everything → `Loose-tenoned 8 joints again.`; Again over legs + one apron with a typed width → the kept lines shown, joints intact; no console error. Record in the verification doc.
