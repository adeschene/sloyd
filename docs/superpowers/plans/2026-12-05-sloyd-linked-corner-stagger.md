# Linked corners: the face rule and one width per linked set (fu 951) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Linked tables (Shape-linked legs and/or rails) with Rows TYPED 2 and shop-made loose tenons join every corner joint wherever
the same table unlinked does, fault-free, with no stray mortise.

**Architecture:** All product code is in `src/document/looseTenonPlan.ts` (`planOnce`). (A) fu 936's face rule is widened to typed-2
shop-made entries on Shape users. (B) A new `fixedWidth` map gives every linked SET (typed-2, shop-made, Auto-width joints connected
through a Shape) ONE width `W'`, chosen in closed form before step 7. (C) fu 947's tier 1 refuses when a later joint has an entry on a
definition copy.

**Tech Stack:** TypeScript, Vitest (`npm test`), `npm run build` (tsc + eslint + vite) as the typecheck gate.

**Spec:** `docs/superpowers/specs/2026-12-05-sloyd-linked-corner-stagger-design.md` (approved 2026-12-05, the user's ruling "always
offset"). The spike that measured the target numbers: `docs/superpowers/plans/951-spike/` (`spike.diff` is NOT product code: its width
was found by searching plan outcomes, which inv 71 forbids; the product rule is closed form).

## Global Constraints

- No schema change. No new user-facing sentence (no `looseTenonText.ts` change).
- Work on branch `linked-corner-stagger` off `master`; merge locally with `git merge --no-ff`; no pull request. Stage explicit paths; never `git stash`.
- Byte for byte unchanged: every UNLINKED plan; every plan with no typed-2 shop-made joint on a Shape user; Dominos; Add apron (`rows: null`).
- Numbers are closed form (inv 71): never choose a width or shift by calling `mortiseFaults`; step 8 only confirms.
- `TOUCH = 1/32` (`checkTolerances.ts`); imperial grid `r.per = 16`; face-rule shift `run.prefer * ceilGrid(W + TOUCH)` (8": `33/16`).
- Target widths (the spike's, every linked arrangement, rails 1" and 1-1/2", T 1/4" and Auto): 3" `0.75`, 4" `1.125`, 5" `1.375`, 6" `1.75`, 7" `2`, 8" `2`, 9" `1.375`, 10" `1.5`, 11" `1.625`, 12" `1.875`.
- A test that changes on purpose is named in its task before it is touched; any OTHER test that turns red is a finding: stop and report it, never re-baseline it silently.
- `npm test` does not typecheck: run `npm run build` before claiming anything compiles.

## Review Focus

1. **Two actions on a linked table** (front and back rails first, sides later): the user's reason for "always offset". Expect 8 joints
   in total at 8" rails. At 4" the first action cannot foresee the narrowing; pin what happens and say it plainly in the record (Task 5).
2. **A typed Width on a linked table:** never narrowed. Still offset by the face rule; where the offset doesn't fit, today's skip words (Task 3).
3. **Only some rails selected on a linked table** (fu 942 I2's subsets, fu 942 M3's `extra`): the set is formed from LIVE joints only.
   A union-completed extra must not leave a stray (Task 4's subset test).
4. **A mirrored Shape user** (`looseTenons.linked.test.ts` "a mirrored link-mate"): the face rule and the set width are judged through
   `mOn` in the representative's frame. Add the Rows-2 case to Task 4.
5. **Loose tenon again over part of a narrowed set:** kept and named by fu 941, never half-narrowed (Task 5).

---

### Task 1: Baseline snapshots and the stray counter (on master's code)

**Files:**
- Create: `src/document/looseTenons.linkedCornerStagger.test.ts`

**Interfaces:**
- Produces (module-local, in this test file; later tasks add `it`s here): `railTable(width: number, thickness: number, legs: 'unlinked' | 'linked' | 'turned' | 'quarter'): SloydDocument`;
  `linkRails(d: SloydDocument): SloydDocument` (Rail 0+1 one Shape, Rail 2+3 another, `linkByRole`); `strays(d: SloydDocument): number`;
  `planOf(d, f: LooseFields, opts?)`, `faultFree(d)`, `rows2(T: number | null): LooseFields`.
  Copy `railTable`'s body from `looseTenons.cornerStagger.test.ts`. For the legs' base, use `linkedTableDocument`,
  `turnedLinkedTableDocument` and `quarterTurnedLinkedTableDocument` (`apronLooseFixture.ts`).
  - `strays` counts, per storage key (a Shape's id, else the board), the stored mortises that no recognised loose pair
    (`looseTenonJoints`) uses on ANY world part of that key. The spike probe has it (`951-spike/probe.test.ts.txt`).

- [ ] **Step 1:** Create the branch: `git checkout -b linked-corner-stagger`.
- [ ] **Step 2:** Write `describe('byte for byte (fu 951): linked plans outside the change, master\'s snapshot')`.
  - For legs in `['linked', 'turned', 'quarter']`, with and without `linkRails`, rails `[3, 4, 8, 9]` × thickness `[1, 1.5]`, snapshot
    `written(d, f)` for each of:
    - `{ rows: null }`
    - `{ rows: 1 }`
    - `{ domino: '5x30', rows: 2 }`
    - `{ rows: 2, width: 1 }` (a typed Width: must stay master's where the face rule cannot reach; see Task 3)
  - `written` is `looseTenons.cornerStagger.test.ts`' helper (copy it).
  - Snapshot names carry every parameter.
- [ ] **Step 3:** Write `it('strays: master leaves none on the linked matrix')`: for the same tables with `rows2(0.25)`,
  `strays(applyLooseTenons(d, planOf(d, rows2(0.25)))) === 0`. (This pins that the counter reads 0 on today's 4-of-8 plans; Task 4
  relies on it.)
- [ ] **Step 4:** Mutate `strays` to count every unpaired mortise per board instead of per key: Step 3 must FAIL (the union's spares).
  Revert the mutation.
- [ ] **Step 5:** Run `npx vitest run src/document/looseTenons.linkedCornerStagger.test.ts`: PASS, snapshots written.
- [ ] **Step 6:** Commit: `git add src/document/looseTenons.linkedCornerStagger.test.ts src/document/__snapshots__/looseTenons.linkedCornerStagger.test.ts.snap && git commit -m "test(fu 951): master's linked plans snapshotted; the stray counter"`.

The `{ rows: 2, width: 1 }` snapshot is expected to CHANGE in Task 3, where the face rule offsets a typed Width. Task 3 re-takes it by name.
Every other snapshot here must stay green through Task 6.

### Task 2: Q6, no tier-1 shift into a definition's storage

**Files:**
- Modify: `src/document/looseTenonPlan.ts` (`shopStagger`, the gate line `if (unstaggered(b) || entries.some((e) => e.joint === later && e.reuse)) return today;`)
- Test: `src/document/looseTenons.linkedCornerStagger.test.ts`

**Interfaces:**
- Produces: `definitionShared(b: Board): boolean` (local in `planOnce`): `storageShared(b) && b.shape === undefined`.

- [ ] **Step 1:** Write `it('Q6: a later joint whose FAR side is a definition copy is never tier-1 shifted')`. The fixture: unlinked
  legs; the four `railTable(8, 1.5, 'unlinked')` rails; the two SIDE rails (Rail 2, Rail 3) made one definition placed twice.
  - Build the definition and placements like `apronLooseFixture.ts`' `placedTwiceTableDocument`; read it first.
  - With `rows2(0.25)`, assert no side-rail mortise moved off its unstaggered station (compare against `{ ...rows2(0.25), width: 2 }`
    with the shift forced to 0, or against the Rows-2 entries' `x0`; the builder picks the read that the test can actually observe),
    and `faultFree`.
  - If master already refuses this joint for another reason (`unstaggered` at the corner, a refusal on definition copies), the case
    cannot fail. Say so in the test's comment, keep it as a pin, and record in the commit message that Q6 is unreachable on this
    fixture.
- [ ] **Step 2:** Run it: expect FAIL on master (a shifted side-rail mortise), or the documented unreachability above.
- [ ] **Step 3:** Add `|| entries.some((e) => e.joint === later && definitionShared(byId.get(e.s.b.id)!))` to the gate.
- [ ] **Step 4:** Run the new file and `looseTenons.cornerStagger.test.ts`: PASS.
- [ ] **Step 5:** Commit: `fix(fu 951 Q6): no tier-1 shift into a definition's storage`.

### Task 3: A, the face rule for typed-2 shop-made joints on Shape users

**Files:**
- Modify: `src/document/looseTenonPlan.ts`: the face-rule loop (`for (const e of entries) { if (e.domino === undefined || …`), its comment, and `LooseOpts.offsetFaces`' doc comment.
- Test: `src/document/looseTenons.linkedCornerStagger.test.ts`, `src/document/looseTenons.linked.test.ts`, `src/document/looseTenons.cornerStagger.test.ts`

**Interfaces:**
- Consumes: `typed2`, `shared`, `boundsOf`, `fixedShift`, `runOn` (all existing, in `planOnce`).
- Produces: a shop-made entry is face-ruled iff `typed2.has(e.joint) && shared(e.s.b) && e.s.face === 'thickness'` (NOT on
  `opts.offsetFaces` alone). Its shift is `run.prefer * ceilGrid(Wj + TOUCH)` with `Wj = fixedWidth.get(e.joint) ?? e.long0`. Until
  Task 4, `Wj = e.long0`. The bounds come from `boundsOf(e.joint)`.

- [ ] **Step 1:** Write the tests:
  - `it('linked legs, 7" and 8" rails, Rows 2: 8 of 8, fault-free, no stray')`: for `'linked' | 'turned' | 'quarter'` × `[7, 8]` ×
    `[1, 1.5]` × `T [0.25, null]`. Each leg's thickness-face mortises are offset by `33/16` up the world from the width-face ones' station.
  - `it('linked legs, a typed Width 1": offset, never narrowed')`: assert every mortise `long === 1`, and that each thickness-face
    joint's stations are offset by `ceilGrid(1 + 1/32) = 17/16` when that fits.
- [ ] **Step 2:** Run: FAIL (4 of 8).
- [ ] **Step 3:** Widen the face-rule loop's skip condition to the Produces predicate. Read the shift and bounds as Produces says.
  Update both comments.
- [ ] **Step 4:** Run the whole loose-tenon suite: `npx vitest run src/document/looseTenon src/document/looseTenons src/document/apronLoose`.
  The expected red, each re-baselined BY NAME, with the comment updated to say fu 951:
  - `looseTenons.linked.test.ts` "fu 942 I2 … all four rails: unlinked joins 8 …, every linked arrangement 4" → every arrangement 8 at 8" rails.
  - "turn 0: the side rails are skipped" → nothing skipped (rename the `it`).
  - "rail subsets" → the new numbers (record the old ones in the comment).
  - "best of both" (quarter-turned, rails 0, 2, 3, front single, sides doubled) → the new count.
  - `looseTenons.cornerStagger.test.ts` byte-for-byte: `linked 8x1.5 rows 2 T …` snapshots.
  - Task 1's `{ rows: 2, width: 1 }` snapshots.

  Any other red test: STOP and report it.
- [ ] **Step 5:** Run the full loose-tenon suite again: PASS. Run `npm run build`: PASS.
- [ ] **Step 6:** Mutate: restore `e.domino === undefined ||` as the first clause. Step 1's tests must FAIL. Revert.
- [ ] **Step 7:** Commit (explicit paths, including the `.snap` files): `feat(fu 951 A): the face rule for typed-2 shop-made joints on Shape users`.

### Task 4: B, one width per linked set

**Files:**
- Modify: `src/document/looseTenonPlan.ts`:
  - a new `fixedWidth` map beside `fixedShift`;
  - the reset at the top of `corners()`;
  - `boundsOf`;
  - the face-rule loop's `Wj`;
  - a new set-width step placed BEFORE the face-rule loop;
  - `narrowable` (a Shape member never takes tier 2/3; replaces C1's comment);
  - `staggerProbe`'s target lookup (spec D).
- Test: `src/document/looseTenons.linkedCornerStagger.test.ts`, `src/document/looseTenons.cornerStagger.test.ts` (C1 block)

**Interfaces:**
- Consumes: Task 3's face-rule predicate; `autoWidth`, `typed2`, `live`, `entries`, `targetOf`, `mOn`, `targetBoard`, `boundsOf`, `staggerProbe`.
- Produces:
  - `fixedWidth: Map<number, number>` (joint → `W'`), set once, never cleared by `skipTaken`;
  - `linkedSets(): number[][]` (connected components, per spec B);
  - `setWidth(js: readonly number[]): number | null` (the largest passing `W'`, or null: not narrowed).
  - `e.long` reads `width.get(j) ?? fixedWidth.get(j) ?? e.long0` everywhere `width` is read today.

**`setWidth`'s test** (spec B (i)–(iii), closed form, NEVER `mortiseFaults`). For a candidate `W'`, with every member's `long` set to
`W'` and every face-ruled member shifted by `prefer * ceilGrid(W' + TOUCH)`:
- (i) each face-ruled member's shift lies in `boundsOf` at `W'`;
- (ii) on each Shape target, each offset station's box, through `mOn` on the representative, clears each centred station's box of the
  set by `TOUCH`, where the two are SQUARE (axes perpendicular). Head-on boxes are skipped. This is `staggerProbe`'s interval arithmetic
  at shift 0, with the candidate applied.
- (iii) at each corner a member meets inside a NON-shared part, `staggerProbe(member, part)` returns a non-zero number, every entry at `h0`.

Candidates come from the set's smallest Auto `W` downward by `2 / r.per`, keeping only those an even number of grid steps below EVERY
member's own `W`, down to `2T`. The first (unnarrowed) candidate passing means no narrowing.

Spec D: `staggerProbe` must find a Shape target's entries via `onPart().get(targetOf(b.id))`, reading boxes through `mOn(b, e)`. A
non-Shape target must stay byte for byte (Task 1's snapshots and the unlinked suite guard it).

- [ ] **Step 1:** Write `it('the matrix: every linked arrangement, rails 3"–12", 8 of 8, fault-free, no stray, the spike\'s widths')`.
  - Legs: `'linked' | 'turned' | 'quarter'`, each with and without `linkRails`; also `'unlinked'` WITH `linkRails`.
  - Rails 3–12 by 1, thickness `[1, 1.5]`, `T [0.25, null]`.
  - Assert `joints === 8`, `skipped === []`, `faultFree`, `strays === 0`, and every rail mortise `long` equals the Global Constraints
    table's width.
- [ ] **Step 2:** Write `it('shifts: 4" rails offset by ceilGrid(1.125 + 1/32) = 19/16; 9" by 23/16')`: assert, on turn-0 linked legs,
  each thickness-face station is offset from its width-face neighbour's by exactly those amounts. Cross-check them by hand against
  `ceilGrid` before running.
- [ ] **Step 3:** Write `it('a mirrored Shape user, Rows 2, 4" rails: 8 of 8, no stray')`: reuse `looseTenons.linked.test.ts`' "a
  mirrored link-mate" fixture with 4" rails.
- [ ] **Step 4:** Write `it('subsets: a linked set forms from LIVE joints; extras leave no stray')`: rail subsets `0,2`, `0,1,2`,
  `0,2,3` on turn-0 linked legs at 4". Assert `faultFree`, `strays === 0`, and `joints >=` master's (fu 942 I2's table).
- [ ] **Step 5:** Run: FAIL (4 of 8 at 3"–6" and 9"–12").
- [ ] **Step 6:** Implement `fixedWidth`, `linkedSets`, `setWidth` and spec D. Set `fixedWidth` for every member of each set where
  `setWidth` returns a width below the member's own. Change `narrowable`'s refusal to "no member entry on a Shape user or a definition
  copy" (unchanged in effect, recommented: the set has already narrowed).
- [ ] **Step 7:** Run the new file: PASS. Then rewrite the named C1 tests in `looseTenons.cornerStagger.test.ts` ("narrowing is never
  tried on a joint with an entry on a LINKED or copied part"):
  - the 3"–6" "rails linked in pairs … master's plan" cases → 8 of 8, faultFree, no stray; keep their unpaired check as a stray check;
  - "only Rail 2+3 linked" → the new outcome, pinned;
  - "only Rail 0+1 linked … tier 2" → the new outcome, pinned, with the old numbers in the comment.
- [ ] **Step 8:** Run `npm test`, then `npm run build`: PASS. Any other red test is a finding.
- [ ] **Step 9:** Mutations (each must turn a Step 1–4 test red; revert each):
  - narrow per joint instead of per set (`setWidth([j])` each);
  - drop the even-step filter (assert stations on the grid: add `(start * 16) % 1 === 0` to Step 1 if it is not already caught);
  - count head-on boxes in (ii) (the widths drop below the table);
  - drop spec D (back to `onPart().get(b.id)`).

  A mutation no test catches is reported in the commit message with the reason.
- [ ] **Step 10:** Commit: `feat(fu 951 B): one width per linked set, closed form`.

### Task 5: Again, two actions, definition copies

**Files:**
- Test: `src/document/looseTenons.linkedCornerStagger.test.ts`

- [ ] **Step 1:** Write `it('two actions, 8" rails: front and back first, then the sides: 8 joints in all, fault-free, no stray')`, on
  turn-0 and quarter-turned linked legs.
- [ ] **Step 2:** Write `it('two actions, 4" rails: pinned')`. Measure, then pin. Expected: the sides are skipped, because the first
  action's centred 2" mortises cannot move. Assert the skip words are today's (`looseNoRoomToStagger` or step 7's `would meet`), and
  `strays === 0`. If they join instead, pin that.
- [ ] **Step 3:** Write `it('Again over a whole narrowed set re-makes it at the same width')` and `it('Again over ONE joint of a
  narrowed set: kept and named (fu 941), every other mortise untouched')`, on 4" turn-0 linked legs, via `looseAgainPlan`. Read
  `looseTenons.linked.test.ts`' fu 941 block for the call shape.
- [ ] **Step 4:** Write `it('definition copies: legs as a definition placed twice plan exactly master\'s plan')`: Rows 2, 4" rails. Snapshot it,
  taking the snapshot from master first: `git stash` is forbidden, so use `git worktree add ../sloyd-master master`, run there, and copy
  the value in.
- [ ] **Step 5:** Run: PASS (these pin behaviour; no product change is expected). If one fails, it is a finding: stop and report it.
- [ ] **Step 6:** Commit: `test(fu 951): two actions, Again, definition copies`.

### Task 6: Docs

**Files:**
- Modify:
  - `docs/invariants.md`: inv 71, at fu 936's face-rule clause: "and a typed-2 SHOP-MADE joint on a Shape user; one width per linked
    set (`fixedWidth`, closed form, never `mortiseFaults`); a later joint with an entry on a definition copy is never shifted";
  - `CLAUDE.md` inv 71, condensed, same rule; keep the file under ~60KB;
  - `docs/module-map.md`, `looseTenonPlan.ts`' entry;
  - `docs/follow-ups.md`: fu 951's status `BUILT 2026-12-05 on branch linked-corner-stagger`, and a NEW follow-up (the next free number)
    "Definition copies at a typed-2 corner (fu 951)", open, ask first;
  - `docs/history.md`: the narrative;
  - `docs/browser-verification-linked-corner-stagger.md`: the spec's browser rows, unrun.

- [ ] **Step 1:** Write the doc changes above.
- [ ] **Step 2:** Update `npm test`'s count in CLAUDE.md's Commands block with the real numbers from a quiet `npm test` run.
- [ ] **Step 3:** Commit: `docs(fu 951): inv 71, module map, follow-ups, browser checklist`.

The merge, the browser check, and the deploy each wait for the user's own yes.
