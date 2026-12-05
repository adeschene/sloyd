# Shop-made corner stagger (fu 947) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a square corner of two shop-made loose-tenon joints, the later one TYPED Rows 2, that today skips the later joint is
instead staggered along its run (tier 1), or narrowed and staggered (tiers 2/3), or skipped in new words.

**Architecture:** all in `looseTenonPlan.ts` step 7 (`corners()`), beside the Domino stagger (`dominoSkip`/`staggerOf`). New
per-settle state `width` (joint → narrowed W) beside `shift`; entries gain `long0`. Two new skip sentences in `looseTenonText.ts`.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-sloyd-shop-made-corner-stagger-design.md` (APPROVED 2026-12-05). Read it, and
`2026-12-02-sloyd-domino-corner-stagger-design.md` (the Domino stagger this mirrors), and CLAUDE.md inv 71.

**Branch:** `shop-corner-stagger` off master. No schema change.

## Global Constraints

- Byte for byte unchanged wherever a plan joins today; every existing test stays green UNTOUCHED.
- Gates for every tier (all must hold, else today's path): the LATER joint's Rows TYPED 2 (`opts?.rowsFor?.(j) ?? f.rows` === 2);
  the pair SQUARE (`Math.abs(dot(axisP, axisQ)) < 1e-9`); no `domino` on either entry; the meeting part not `unstaggered(b)`; no
  `e.reuse` entry in the later joint; the later joint not yet in `shift` or `width` this settle.
- Narrowing only on an Auto width (`!size && f.width === null` at layout time); candidates `W' = W − 2k / r.per`, k = 1, 2, …,
  while `W' ≥ 2T − EPS` (T = the entry's `short`); each station keeps its CENTRE (`x0`); `long = W'`.
- Tier choice: tier 1 first; else the better of tier 2 (narrow L) and tier 3 (narrow E and L to one W', E planned now, Auto width,
  not yet narrowed) by the LARGER smaller-width, a tie to tier 2. E is never moved. A stored mortise is never moved or narrowed.
- `staggerOf` is judged with every entry at its UNSHORTENED `h0` (at shortened depths nothing meets and it returns 0: measured).
- A narrowed joint's stagger bounds: `{ lo: lo − d, hi: hi + d }`, `d = (W − W') / 2` (its starts move in by `d`).
- `skipTaken` clears `width` with `shift`.
- Skip copy (drafts, copy review owed; fu 935's shape):
  `looseNoRoomToStagger(other, part)` = `` `its loose tenons would meet the ${other} joint's mortises inside ${part}, and the joint isn't long enough to offset them clear (try Rows 1)` ``;
  `looseNoRoomPastStored(part)` = `` `its loose tenons would meet a mortise already in ${part}, and the joint isn't long enough to offset them clear (try Rows 1)` ``.
- Inv 71: numbers closed form; `mortiseFaults` only confirms (step 8 still runs and may skip). No search over `mortiseFaults`.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; stage explicit paths; never `git stash`.

## Review Focus

1. A table planned with Rows Auto or Rows 1 at a corner must give exactly master's mortises (the gate is typed 2 only) — Task 1's snapshot.
2. A typed Width must never be narrowed, even when that leaves the joint skipped — Task 2.
3. After a stagger restarts the pass, a THIRD joint the moved one now meets (a T-leg with three rails) must be caught, not written over — Task 1.
4. Narrowed stations must stay on the grid (start at a multiple of `1 / r.per`) — Task 2.
5. Loose tenon again on one joint of a staggered corner must re-make it fault-free, not skip it — Task 3.

---

### Task 1: Tier 1, stagger a typed-2 shop-made square corner at its width

**Files:**
- Modify: `src/document/looseTenonPlan.ts` (layout loop ~l.395–430: record `typed2`, `autoWidth`, `long0`; `corners()` pairs judgement ~l.701–705; skip-message branch ~l.775–778)
- Modify: `src/document/looseTenonText.ts` (two sentences, after `dominoNoRoomPastStored`)
- Create: `src/document/looseTenons.cornerStagger.test.ts`
- Create (generated, committed): `src/document/__snapshots__/looseTenons.cornerStagger.test.ts.snap`

**Interfaces:**
- Produces: `looseNoRoomToStagger(other: string, part: string): string`, `looseNoRoomPastStored(part: string): string` (text);
  in `planOnce`: `typed2: Set<number>`, `autoWidth: Set<number>`, `width: Map<number, number>`, `Entry.long0: number`;
  `Corner` gains `shopNoRoom?: true`; a helper `shopStagger(later: number, earlier: number, b: Board, other?: string, part?: string): Corner`
  (Task 1: tier 1 only; Task 2 adds tiers 2/3; Task 3 calls it from clause (b) with `earlier = -1`).
- Test fixture (in the test file, not exported): `railTable(width: number, thickness: number): SloydDocument` — unlinked
  `linkedTableDocument(false)` plus four rails named `Rail 0..3` from `apronPlan(base, pairNamed(base, a, b), { ...LOOSE_TABLE, width, thickness })`,
  mortises deleted, as `looseTenons.linked.test.ts`' `railsAt` (copy it). `rows2(t: number | null)` the fields with `rows: 2`.

- [ ] **Step 1: Write the byte-for-byte snapshot test and generate it on unchanged code**

```ts
it('Rows Auto and Rows 1 at every matrix size: exactly master\'s plan (snapshot taken before the change)', () => {
  for (const w of [1.5, 3, 4, 5, 6, 8]) for (const t of [1, 1.5]) for (const rows of [null, 1] as const) {
    const d = railTable(w, t);
    const lp = looseTenonPlan(d, worldParts(d).map((b) => b.id), { ...FIELDS, rows });
    expect(typeof lp === 'string' ? lp : { joints: lp.joints, skipped: lp.skipped, mortises: worldParts(applyLooseTenons(d, lp)).map((b) => [b.name, mortisesOf(b)]) })
      .toMatchSnapshot(`${w}x${t} rows ${rows}`);
  }
});
```
Also snapshot the existing behaviour of: a Rows-2 Domino (`5x30`) table at 8"; a linked turn-0 Rows-2 table (`linkedTableDocument(true)`
+ rails, 8"); the head-on case of `looseTenons.headOn.test.ts` ("a 3/4" middle side…", reuse its fixture call) with `rows: 2` typed.
Run `npx vitest run src/document/looseTenons.cornerStagger.test.ts` on UNCHANGED code; commit the test and the `.snap` file alone
(`test(fu 947): master's plans snapshotted`).

- [ ] **Step 2: Write the failing tier-1 tests**

```ts
it('8" rails, Rows 2 typed: 8 of 8, fault-free, every mortise at full depth, the later joint moved 2-1/16" up', ...)
// thickness 1/4 and Auto; thickness of rail 1, 1-1/4, 1-1/2. Assert lp.joints === 8, lp.skipped === [], every mortise of every
// part mortiseFaults === [] after applyLooseTenons, every leg mortise depth === the unshortened depth (1" + clearance), and for
// Front left: the side rail's (Rail 2) mortise centres sit 2.0625" above the front rail's (Rail 0) along world Y.
it('1-1/2" rails, Rows 2 typed: no room, the later joint skipped in the new words', ...)
// skipped reason === looseNoRoomToStagger('Rail 0 – Front left', 'Front left') (the earlier joint's name as nameOfJoint gives it).
it('a third rail into the same leg face at the moved joint\'s height: caught after the restart, never written over', ...)
// add a fifth rail meeting Front left below Rail 0 such that the staggered Rail 2 joint would meet it; expect a skip, fault-free result.
```
Run: expect FAIL (8" gives 4 joints; the reason is `would meet …`).

- [ ] **Step 3: Implement**

- `looseTenonText.ts`: the two sentences, verbatim from Global Constraints, each with a doc comment citing fu 947.
- Layout loop: `if (typed === 2) typed2.add(joint)`; `if (!size && f.width === null) autoWidth.add(joint)`; entries get `long0: W`.
- Top of `corners()`: `e.long = width.get(e.joint) ?? e.long0` beside the existing `e.h`/`e.x` reset. `skipTaken`: `width.clear()`.
- `staggerOf`: read the bounds through `boundsOf(L)` = `runBounds.get(L)` widened by `d` when `width.has(L)` (Global Constraints).
- `shopStagger`: gates (Global Constraints) else return today's `{ later, earlier }` (with `part`/`other` only where today's
  caller set them); set every entry's `h = h0`; `s = staggerOf(later, b)`; non-null, non-zero → `shift.set(later, s)`, return
  `'restart'`; else `{ later, earlier, part, shopNoRoom: true, other? }`.
- Pairs judgement: when the pair fails and both entries are shop-made, return `shopStagger(L, E, targetBoard(targetOf(p.s.b.id)), undefined, laterName)` where L/E are today's (blamed) pair; square-ness and the other gates inside `shopStagger`.
- Skip branch: `bad.shopNoRoom` → `looseNoRoomToStagger(other, bad.part)` before the Domino branches.

- [ ] **Step 4: Run**

`npx vitest run src/document/looseTenons.cornerStagger.test.ts src/document/looseTenons*.test.ts src/document/apronLoose.test.ts` — all PASS, the snapshot unchanged.

- [ ] **Step 5: Mutate** (each must turn a test red; revert after): drop the `h = h0` reset (8" → 4 joints); drop the typed-2 gate
(snapshot fails); drop the square gate (head-on snapshot fails); drop `width.clear()`… (Task 2's leak test, note it there).
Record the results in the commit message.

- [ ] **Step 6: Commit** `feat(fu 947): tier 1, a typed-2 shop-made corner staggers its later joint`

### Task 2: Tiers 2 and 3, narrow to fit

**Files:**
- Modify: `src/document/looseTenonPlan.ts` (`shopStagger`)
- Test: `src/document/looseTenons.cornerStagger.test.ts`

**Interfaces:**
- Consumes: Task 1's `shopStagger`, `width`, `autoWidth`, `boundsOf`, `long0`.
- Produces: `shopStagger` with tiers 2/3 (same signature).

- [ ] **Step 1: Failing tests** — Rows 2 typed, thickness 1/4" (T), every joint fault-free after apply, 8 of 8. Pinned numbers,
derived by hand from the closed form (usable = rail width − 1/2", E centred, `TOUCH` 1/32", grid 1/16", W steps 1/8"; the
implementer re-derives and escalates on a mismatch rather than editing the expectation):

| rail | tier | E width | L width | L shift (up) |
|---|---|---|---|---|
| 3" | 3 | 3/4" | 3/4" | 13/16" |
| 4" | 3 (beats tier 2's 2" + 5/8") | 1-1/8" | 1-1/8" | 1-3/16" |
| 5" | 3 (beats 2" + 1-1/8") | 1-3/8" | 1-3/8" | 1-7/16" |
| 6" | 3 (beats 2" + 1-5/8") | 1-3/4" | 1-3/4" | 1-13/16" |
| 8" | 1 | 2" | 2" | 2-1/16" |

Also: `typed Width 2": 4" rails skip the side rails in looseNoRoomToStagger words, nothing narrowed`; `every narrowed mouth's
start along the run is a multiple of 1/16"`; (tier 2 winning is pinned in Task 3 (ii), where E is stored); `a skip after narrowing leaves no narrowed width
on the replanned joints` (a corner narrowed, then a later skip of an unrelated joint: the corner's widths re-derived, same result
as planning without the unrelated joint).

- [ ] **Step 2: Run, expect FAIL** (3"–6" give 4 joints).

- [ ] **Step 3: Implement** in `shopStagger`, after tier 1 fails: tier 2 (if `autoWidth.has(L)`): largest candidate W' with
`staggerOf(L, b)` non-zero at `width[L] = W'` (entries' `long` set accordingly, `h = h0`); tier 3 (if `earlier >= 0`,
`autoWidth.has(E)`, `!width.has(E)`, E's entries shop-made): largest W' from `min(W_E, W_L)` with `width[E] = width[L] = W'`.
Pick by larger smaller-width (tier 2's is `min(W_E, W'_2)`), tie tier 2; restore `width`/`long` of the rejected trial; set
the winner's `width` and `shift`, return `'restart'`. Neither → `shopNoRoom`.

- [ ] **Step 4: Run** the file and every `looseTenons*` / `apronLoose*` test: PASS, snapshot unchanged.

- [ ] **Step 5: Mutate**: drop tier 3 (3" → 4 joints); strict order instead of the comparison (4" pins fail); odd steps `W − k/r.per`
(grid test fails); drop `width.clear()` in `skipTaken` (the leak test fails); drop the `autoWidth` gate (typed Width test fails).

- [ ] **Step 6: Commit** `feat(fu 947): tiers 2 and 3, narrow to fit at a corner`

### Task 3: Clause (b), a stored mortise; Loose tenon again

**Files:**
- Modify: `src/document/looseTenonPlan.ts` (the existing-mortise pass, `if (h < r.hMin - EPS) continue;` ~l.630; the stored skip branch ~l.763)
- Test: `src/document/looseTenons.cornerStagger.test.ts`

**Interfaces:** Consumes `shopStagger(later, -1, b, storedJointName(byId.get(e.s.b.id)!, hit[0]), e.s.b.name)`.

- [ ] **Step 1: Failing tests**: (i) an 8" table where Rail 0 – Front left is already loose-tenoned with 2 rows (stored), then
`looseTenonPlan` on Rail 2 – Front left only, Rows 2 typed: joined, its leg mortises 2-1/16" up, fault-free, the stored mortises
unchanged byte for byte; (ii) the same on 4" rails: tier 2 only (E stored at 2"): L at 5/8", shift per the closed form; (iii) the
same on 1-1/2" rails: skipped as `looseNoRoomToStagger('Rail 0 – Front left', 'Front left')`; an unpaired stored mortise instead:
`looseNoRoomPastStored('Front left')`; (iv) Loose tenon again (`looseAgainPlan`) on the 8" table's staggered Rail 2 – Front
left after the full plan: re-made (not kept, not skipped), fault-free.

- [ ] **Step 2: Run, expect FAIL.**

- [ ] **Step 3: Implement**: where a shop-made entry's shortening falls under `hMin` and every hit is square (no head-on `near`)
and gates hold, `return shopStagger(e.joint, -1, b, …)`; the stored skip branch maps `shopNoRoom` to `looseNoRoomToStagger(other, part)` /
`looseNoRoomPastStored(part)`.

- [ ] **Step 4: Run** the loose-tenon, apron and Again suites: PASS, snapshot unchanged.

- [ ] **Step 5: Mutate**: drop the clause-(b) call (test i red).

- [ ] **Step 6: Commit** `feat(fu 947): clause (b), stagger past a stored mortise`

### Task 4: Docs and the gate

**Files:** `docs/invariants.md` (inv 71 full text: the shop-made stagger clause), `CLAUDE.md` (inv 71 condensed: one sentence
after the Domino stagger: "**A later TYPED-2 SHOP-MADE joint at a square corner that would skip** (fu 947) is staggered the same
way at full depth, or narrowed (Auto width only, both joints of a corner to one width when both are planned) and staggered; else
skipped in its own words."; the test count), `docs/module-map.md` (`looseTenonPlan.ts`, `looseTenonText.ts` entries),
`docs/follow-ups.md` (fu 947 status BUILT; new entries: 948 copy review of the two sentences (ask first), 949 the tiers for
single-row and Auto joints (ask first), 950 head-on pairs (ask first), 951 linked legs with typed 2 (ask first)).

- [ ] **Step 1:** write the docs.
- [ ] **Step 2:** `npm test` (all green; note the new count) and `npm run build` (clean).
- [ ] **Step 3:** commit `docs(fu 947): inv 71, module map, follow-ups 948–951`.
