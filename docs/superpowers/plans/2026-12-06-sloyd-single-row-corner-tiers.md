# Corner tiers for single-row joints and head-on pairs (fu 949, fu 950) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `shopStagger`'s tiers (stagger at width, else narrow and stagger) rescue a skipped SINGLE-ROW later joint (fu 949) and a
skipped HEAD-ON pair (fu 950), and nothing that joins today changes.

**Architecture:** All behaviour is in `src/document/looseTenonPlan.ts` step 7 (`shopStagger` and clause (b)'s stored-mortise
filter in `corners()`), plus the skip words in `src/document/looseTenonText.ts`. Three gates change: gate 1 (rows), gate 1b (an
Auto-doubled joint C10 would retry), gate 2 (head-on). Scans against production gate the merge.

**Tech Stack:** TypeScript, Vitest. Branch `single-row-corner-tiers`, off master at the commit that adds this plan.

**Spec:** `docs/superpowers/specs/2026-12-06-sloyd-single-row-corner-tiers-design.md`. Read it whole first, including "Builder check".

## Global Constraints

- No schema change. Inv 71. Numbers closed form; `mortiseFaults` only confirms (never searched over).
- **Rule A (the user's ruling): every layout that joins today plans byte for byte as before.** A scanned row with fewer joints, a
  changed plan where production joined every joint, or planned → refused, is a STOP: report it, never re-pin it.
- Typed Rows 2: byte for byte as before EXCEPT head-on pairs (fu 950 is any Rows).
- New words, exactly (`looseTenonText.ts`, typed-2 text unchanged):
  - single row, Auto width: `…, and the joint isn't long enough to offset them clear (try a thinner tenon)`
  - single row, typed Width: `…, and the joint isn't long enough to offset them clear (try a narrower Width)`
  - single row, shared part `P`: `…, and the joint isn't long enough to offset them clear, and P's tenons can't be made narrower because it shares its mortises with other parts (unlink it or make it unique first)`
- Re-pins only where this plan names them; each re-pinned test's comment says "by ruling (fu 949)" or "(fu 950)" and gives the old value.
- Stage explicit paths. Never `git stash`. Never `vitest -u`. `npm run build` before claiming anything compiles.
- Merge `--no-ff` locally, no PR. **Deploy only on the user's own "merge and deploy".**

## Review Focus

1. **An Auto-doubled joint on a Shape target the later joint touches** (fu 938 I1's retry set) with a single-row later joint: gate 1b
   must return today's skip so C10 retries it. Task 2, test (e).
2. **A typed-Width single row** whose tier 1 fails: no narrowing, the `(try a narrower Width)` words. Task 2, test (c).
3. **A head-on pair where one side is a Domino** (fu 923): keeps its path (the Domino branch returns before `shopStagger`). Task 3, test (d).
4. **Again after a staggered single-row/head-on plan**: re-made, not skipped, fault-free. Task 4.
5. **Metric units**: a head-on 19 mm divider staggers with whole-mm-grid starts (`onGrid`-style check in mm). Task 3, test (e).

---

### Task 1: Single-row skip words

**Files:**
- Modify: `src/document/looseTenonText.ts:120-132`
- Test: `src/document/looseTenonText.test.ts` (add a `describe('fu 949 single-row no-room words')`)

**Interfaces:**
- Produces: `export type LooseNoRoom = 'rows' | 'width' | 'single' | 'single-width' | { shared: string; single?: true };`
  `looseNoRoomToStagger(other, part, why)` and `looseNoRoomPastStored(part, why)` unchanged in signature.

- [ ] **Step 1: Write the failing tests** — for each of `'single'`, `'single-width'`, `{ shared: 'Rail 2', single: true }`, assert
  `looseNoRoomToStagger('Front apron – Front left leg', 'Front left leg', why)` equals
  `its loose tenons would meet the Front apron – Front left leg joint's mortises inside Front left leg` + the Global Constraints tail
  for that case; and `looseNoRoomPastStored('Post', 'single')` = `its loose tenons would meet a mortise already in Post, and the joint isn't long enough to offset them clear (try a thinner tenon)`.
  Plus: `'rows'`, `'width'`, `{ shared: 'Rail 2' }` return exactly today's strings (copy today's into the test as literals).
- [ ] **Step 2:** `npx vitest run src/document/looseTenonText` — FAIL (type error / wrong string).
- [ ] **Step 3:** widen `LooseNoRoom` and `noRoomTail` to the three new cases; doc comment cites fu 949 and "copy review owed (fu 960)".
- [ ] **Step 4:** the test passes; `npx vitest run src/document/looseTenon` all green.
- [ ] **Step 5: Commit** `feat(fu 949): single-row no-room words`.

### Task 2: Gate 1 (rows), gate 1b (C10's retry set), readmit carry

**Files:**
- Modify: `src/document/looseTenonPlan.ts` — `shopStagger` (~l.693–778): its doc comment, the `typed2` gate (l.710), the `why`
  and return (l.776–777).
- Create: `src/document/looseTenons.singleRowTiers.test.ts`
- Modify (re-pins): `src/document/looseTenons.plan.test.ts` ("would meet (square, too shallow once cleared): 1" legs, centred 1/2"
  aprons", l.182); `src/document/looseTenons.cornerStagger.test.ts` ("Rows Auto and Rows 1 at every matrix size", l.62; "a gate
  that fails (Rows 1 or Auto) keeps today's path against the stored joint", l.509).

**Interfaces:**
- Consumes: Task 1's `LooseNoRoom`.
- Produces: inside `looseTenonPlan`, `const c10Retries = (later: number, earlier: number): boolean` — true when `earlier >= 0 &&
  autoDoubled.has(earlier)`, or some live entry `e` with `e.joint !== later`, `autoDoubled.has(e.joint)`, `shared(byId.get(e.s.b.id)!)`
  and `targetOf(e.s.b.id)` among the later joint's entries' targets. It MUST read the same set the step 7–8 loop's retry pushes
  (`looseTenonPlan.ts` ~l.1187–1196); put a comment at both sites naming the other.

Fixtures for the new test file: `plumbTable(centred, { leg, apron })` (`looseTenonFixtures.ts`) with every apron's `width` set to `A`
and `position[1] = 28 − A`; and `mixedTable(legW, tx, tz, A, centred)` copied from `docs/superpowers/plans/949-scan/table-diff.probe.ts.txt`'s `tbl`.
Assert `sound(doc, p)` (every mortise fault-free, `looseTenonJoints` = `p.joints`) and no unpaired mortise on every plan.

- [ ] **Step 1: Write the failing tests** in `looseTenons.singleRowTiers.test.ts`:
  - (a) 1" legs, 3/4" × 4" centred aprons, Rows 1 and Rows Auto: `p.joints === 8` (master 4), `p.skipped` empty; every planned
    mortise `long` 1-1/8" (spike value; if the code gives another, verify by hand against the closed form and pin that), depths
    7/8" and 1-1/16" (stored, incl. clearance).
  - (b) 1" legs, 3/4" × 2" centred aprons: 4 joints, every skip reason `looseNoRoomToStagger(<earlier>, <leg>, 'single')`.
  - (c) as (a) with `width: 2` typed: tier 1 only; if it skips, the reason uses `'single-width'`; pin what the code gives.
  - (d) gate 1b: `mixedTable(1.5, 1.5, 0.75, 4, true)`, Rows Auto: the plan equals master's exactly — front/back retried single,
    2" wide, leg mortises 9/16" and 7/16" deep (stored), `p.doubled === 0`. Write master's plan as literals (take them from
    master BEFORE Step 3; record the command in the test comment).
  - (e) gate 1b's Shape-target half: the same table with the four legs linked (`linkByRole`, one role) — byte for byte master's
    plan (literal snapshot taken on master). If no layout separates (e) from (d) (both pass without the Shape half), say so in
    the test comment and keep it as a guard.
  - (f) readmit: a Rows 1 corner whose earlier joint is later skipped for its own cause re-admits the later one as on master. If
    no fixture reaches it in 30 minutes of trying, write `it.todo('fu 953 readmit on a single-row no-room skip: no fixture found')`
    and report it.
- [ ] **Step 2:** `npx vitest run src/document/looseTenons.singleRowTiers` — (a), (b), (c) FAIL; (d), (e) PASS (they pin today).
- [ ] **Step 3: Implement** in `shopStagger`:
  - gate 1: `if (!typed2.has(later)) return today;` → `if (autoDoubled.has(later)) return today;`
  - gate 1b, right after: `if (!typed2.has(later) && c10Retries(later, earlier)) return today;`
  - `why`: with `const one = !typed2.has(later)`: `!autoWidth.has(later) ? (one ? 'single-width' : 'width') : sharedOn ?
    { shared: sharedOn.s.b.name, ...(one ? { single: true } : {}) } : one ? 'single' : 'rows'`.
  - the no-room return adds `readmit: true` when `one && readmit && earlier >= 0`.
  - doc comment: the gates as the spec states them (fu 949), rule A, gate 1b's reason (the builder check's 42 layouts).
- [ ] **Step 4:** the new file passes. Then `npx vitest run src/document/looseTenon` — expect exactly these failures, nothing else:
  plan.test l.182 and cornerStagger l.62 and l.509. Any other failure: STOP and report.
- [ ] **Step 5: Re-pin** the three: l.182 → 8 joints, no skips (old: 4, `would meet …`); l.62's snapshot → the rows that change are
  ONLY skip-word changes or skip → join (assert by diffing the old literal against the new before replacing; report the diff in the
  commit message); l.509 → the stored-joint corner now staggers (pin the plan the code gives, `sound`).
- [ ] **Step 6: Mutate:** restore the `typed2` gate → (a) fails; drop gate 1b → (d) fails; drop the readmit carry → (f) fails (or
  note it cannot, if (f) is a todo). Revert each.
- [ ] **Step 7:** `npm test` green; `npm run build` clean.
- [ ] **Step 8: Commit** `feat(fu 949): single-row joints take the corner tiers; C10's retry first (gate 1b)`.

### Task 3: Gate 2 (head-on pairs)

**Files:**
- Modify: `src/document/looseTenonPlan.ts` — `shopStagger`'s square test (l.717–720) and clause (b)'s filter (l.849).
- Test: `src/document/looseTenons.singleRowTiers.test.ts` (a `describe('head-on (fu 950)')`)
- Modify (re-pins): `looseTenons.plan.test.ts` l.157 ("would meet (not square): shelves into both faces of a 3/4" side");
  `looseTenons.headOn.test.ts` l.113 ("a 3/4" middle side") and l.173 ("the second joint later on a 1 1/2" post … step 8 skips it");
  `looseTenons.cornerStagger.test.ts` l.81 ("head-on … with Rows 2 typed: master's plan") and l.533 ("a HEAD-ON stored mortise
  keeps today's path").

**Interfaces:**
- Consumes: Task 2's gates (head-on single rows need gate 1).
- Produces: `const squareOrHeadOn = (u: V3, v: V3): boolean` (`|dot| < 1e-9 || dot ≤ −1 + 1e-9`) used at both sites.

Fixture: `post(d, t, w)` from `docs/superpowers/plans/949-scan/matrix.probe.ts.txt`.

- [ ] **Step 1: Write the failing tests:**
  - (a) `post(0.75, 0.75, 11.25)`, Rows 1 and Auto, T Auto: 2 joints (master 1), each mortise at its `h0` (stored depths 5/8" in
    the post, 1-1/16" in the shelves; spike values), tenons 1-3/4" (spike; verify by hand), the later joint's stations shifted.
  - (b) `post(0.75, 0.75, 2)`: 1 joint, the skip in `'single'` words.
  - (c) typed Rows 2, `post(0.75, 1.5, 11.25)`: 2 joints at 1-3/4" (builder check's number; pin what the code gives).
  - (d) Domino on one side (fu 923's 1" post fixture in `looseTenons.headOn.test.ts` l.76): unchanged skip words.
  - (e) metric: a 19 mm post, 19 mm shelves 286 mm wide (`units` metric-mm): 2 joints, every mouth start on the whole-mm grid.
  - (f) clause (b): plan Left shelf alone on `post(1.5, 0.75, 11.25)`, apply, then the Right shelf alone: 2 joints recognised, the
    second staggered (master: step 8's skip, the headOn.test l.173 case).
- [ ] **Step 2:** run — (a), (c), (e), (f) FAIL; (b) fails on words or joins; (d) passes.
- [ ] **Step 3: Implement** `squareOrHeadOn` at both sites; update `shopStagger`'s doc comment and clause (b)'s comment (fu 950).
- [ ] **Step 4:** new tests pass; the only `looseTenon*` failures are the five named re-pins. Any other: STOP.
- [ ] **Step 5: Re-pin** the five to the new plans (each: old value in the comment, `sound`). l.533's and l.81's titles change to
  say they stagger.
- [ ] **Step 6: Mutate:** square-only at `shopStagger` → (a) fails; square-only at clause (b) only → (f) fails. Revert.
- [ ] **Step 7:** `npm test` green; `npm run build` clean. **Commit** `feat(fu 950): head-on pairs take the corner tiers`.

### Task 4: Readers — Again, Add apron, Fit

**Files:**
- Test: `src/document/looseTenons.singleRowTiers.test.ts` (a `describe('readers')`)
- Modify: none expected. If a test fails, STOP and report (a code change here is outside the spec).

- [ ] **Step 1: Write the tests:**
  - Again, single row: Task 2 (a)'s table, Rows 1, planned and applied; `looseAgainPlan` on one leg and its two aprons → re-made
    (`joints` 2, no skip), `sound`.
  - Again, head-on: Task 3 (a) applied; Again on the Right shelf + Post → 1 joint re-made, fault-free.
  - Add apron: 1" UNLINKED legs, first apron added (`apronPlan` with `LOOSE_TABLE`'s fields, 3/4" × 4") and applied, then the
    square second apron at the same leg: planned, not refused (master refuses: pin master's refusal text in the comment), `sound`.
  - Fit: then resize the second apron's width by 1/2" and Fit: the leg mortise stays clear of the first apron's (`sound`, joints
    recognised); pin what Fit gives (kept or refused in words) — never a meet.
- [ ] **Step 2:** run; all pass (no code change). Mutate: restore the `typed2` gate → the Add apron test refuses. Revert.
- [ ] **Step 3: Commit** `test(fu 949, 950): Again, Add apron and Fit over staggered single-row and head-on joints`.

### Task 5: Scans (the merge gate)

**Files:** results into `docs/superpowers/plans/949-scan/README.md` ("Results").

- [ ] **Step 1:** two trees outside the repo: production `af1e4e25` and the branch tip (`git archive`, `node_modules` symlinked).
- [ ] **Step 2:** `953-scan/scan.sh` on both (probe `953-scan/probe.test.ts.txt` as `src/document/zzprobe3.test.ts`; edit `S=` to
  this session's scratchpad), plus `PROBE_ROWS=1` and `PROBE_ROWS=auto` runs of `four` and `again`; compare with `cmp3.py`.
- [ ] **Step 3:** `949-scan/matrix.probe.ts.txt` on both trees, Rows 1 and Auto, with and without `AGAIN=1`; compare by `k`.
- [ ] **Step 4:** `949-scan/table-diff.probe.ts.txt` in the branch tree with production's planner as `looseTenonPlan0.ts`.
- [ ] **Step 5: Pass rule:** 0 `FEWER`, 0 `JOINED-ALL-TODAY-CHANGED`, 0 planned → refused, 0 faults, 0 strays, 0 throws, everywhere.
  Every changed row is skip → join or a skip-word change. Anything else: STOP and report with examples.
- [ ] **Step 6:** write the counts (per run: equal / more / word-only) in the README; commit `docs(fu 949, 950): scans`.

### Task 6: Docs and the browser check

**Files:**
- Modify: `docs/invariants.md` (inv 71, the fu 947 paragraph: "a later SINGLE-ROW or TYPED-2 shop-made joint at a SQUARE or
  HEAD-ON corner…", gate 1b, rule A), `CLAUDE.md` (inv 71's condensed fu 947 clause, the same words), `docs/module-map.md`
  (`looseTenonPlan.ts`, `looseTenonText.ts`, the new test file), `docs/follow-ups.md` (949 and 950: BUILT, not merged; new **960**
  copy review of the single-row words, record-only until reviewed; **961** test (iii)'s typed-2-only prediction of a single-row
  later joint's stagger, ask first), CLAUDE.md's ask-first list (drop 949, 950; add 961), `docs/rounds.md` row (not merged).
- Create: `docs/browser-verification-single-row-corner-tiers.md` (rows: (1) 1" legs, 3/4" × 4" aprons, Rows Auto → 8 joints,
  X-ray a leg; (2) a 3/4" divider with 3/4" × 11-1/4" shelves both sides → 2 joints, X-ray; (3) cut list lists the narrowed size;
  rows 1–2 X-ray by eye owed to the user).

- [ ] **Step 1:** edit the docs; every PROHIBITION verbatim in both inv files; CLAUDE.md stays under ~60KB.
- [ ] **Step 2:** `npm test` (update CLAUDE.md's test count) and `npm run build`.
- [ ] **Step 3: Commit** `docs(fu 949, 950): inv 71, follow-ups 960–961, module map, browser check`.
- [ ] **Step 4:** run the browser check on the dev server in the user's Chrome (per `CLAUDE.md`'s deployment rule; never clear the
  dev profile); record PASS/FAIL per row; commit.
