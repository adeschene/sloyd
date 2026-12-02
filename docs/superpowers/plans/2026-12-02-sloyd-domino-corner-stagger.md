# Domino corner stagger Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a later DOMINO joint whose Dominos would meet another mortise inside a shared part is moved along its run (staggered) until it misses, instead of being skipped (fu 932 M3).

**Architecture:** all in `looseTenonPlan.ts` step 7 (`corners()`): a closed-form shift per later joint (a `shift` map beside `short`), applied to every entry of that joint on both sides, re-judged by the pass and confirmed by step 8 and the step 10 assertion as today. Apron Add inherits it through `looseTenonPlan`; it passes the linked legs it flattened (`plainOf`) so the planner does not stagger on them.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-sloyd-domino-corner-stagger-design.md`

## Global Constraints

- No schema change; a shop-made-only document plans byte for byte as before (every existing shop-made test green, untouched).
- Only a DOMINO later joint is staggered; never the earlier joint, never an existing mortise; a Domino is never shortened (C12).
- The shift is closed form (blocker intervals along the run), a multiple of the grid `1/r.per`, least `|s|`; tie → world +Y when the run has a vertical component, else toward `L`'s side-A run start in its stored frame. Never a search over `mortiseFaults`.
- Every shifted entry stays inside `L`'s usable run (`stops` kept).
- No stagger on a part whose storage another part shares (a Shape user or a definition copy), nor in `opts.noStagger`.
- New copy (draft, copy review owed) lives in `looseTenonText.ts`: stagger-failed `its Dominos would meet the <earlier> joint's Dominos inside <part>, and there isn't room along the joint to set them past (try a shorter size)` (Claude's call during planning: KEEP the shorter-size hint, since a shorter Domino can clear by depth — the 8x40/8x50 fixture shows it; spec amended); the linked tail `— unlink <part> to stagger them` on today's Domino skip when the part is shared.

## Review Focus

1. A shift that lands the later Domino over a CUT or band strip on either part (the stops bound the run, but a stop from the other row could differ) — expect step 8 to skip it, never a faulted mortise written.
2. A later joint with Count 2 / doubled rows: one block shift for every entry; the pair assertion holds (mouths coincide on both sides).
3. A mirrored or `dir = −1` side: the shift reads reversed on that side; the assertion would throw otherwise.
4. The re-run after a skip resets shifts as well as depths (a corner whose partner went keeps the CENTRED layout).
5. Metric document: the grid step is 1 mm (`r.per = 25.4`) and pinned numbers are whole mm.

Each has a test in the owning task below.

---

### Task 1: the stagger for planned corners (clause a)

**Files:**
- Modify: `src/document/looseTenonPlan.ts` (`LooseOpts`, `planOnce` steps 6–7, `corners()`, the skip loop)
- Modify: `src/document/looseTenonText.ts` (`dominoNoRoomToStagger(other, part)`, `dominoLinkedTail(part)`)
- Test: `src/document/looseTenons.stagger.test.ts` (new); flip the Domino skip tests in `looseTenons.dominoPlan.test.ts` that now stagger

**Interfaces:**
- Produces: `LooseOpts.noStagger?: ReadonlySet<string>` (part ids, world); `dominoNoRoomToStagger(other: string, part: string): string`; `dominoLinkedTail(part: string): string` (appended to `dominoWouldMeet` with `' — '`).

- [ ] **Step 1: tests** (`looseTenons.stagger.test.ts`, fixture `plumbTable(true, { leg })` corner FL+AF+AL as `dominoPlan`'s `corner()`):
  - `8x50 at a corner: both joints, the later staggered by the least grid step that clears, up` — `p.joints === 2`, `p.skipped` `[]`; the later joint's two mortises' world centres differ from the earlier's in Y by exactly `ceilGrid(W + TOUCH)` (the earlier centred, unchanged), both halves of the later pair coincide (`looseTenonJoints` finds 2 joints after apply); every mortise fault-free.
  - `the earlier joint is never moved` — the earlier joint's mortises equal (1e-9) the ones a plan of that joint alone gives.
  - `no room: a narrow apron skips in the new words` — apron width under `2W + TOUCH + stops` → `skipped[0].reason === dominoNoRoomToStagger(earlier, 'Front left leg')`.
  - `a mixed corner, Domino later: staggered; shop-made later: unchanged (skipped, looseMeetsDomino)`.
  - `Count 2 / doubled rows shift as one block` (Review Focus 2); `a mirrored apron side` (Review Focus 3); `metric: whole mm` (5).
  - `a skip resets the shift` (4): a three-joint part where the stagger joint's partner is skipped by another rule keeps the centred layout.
  - `cut in the way` (1): a rectangular cut on the apron where the shift lands → skipped by step 8, nothing faulted written.
- [ ] **Step 2:** run `npx vitest run src/document/looseTenons.stagger.test.ts` — FAIL (later joint skipped).
- [ ] **Step 3: implement.** In `corners()`, where the square or head-on branch returns a Domino skip (`part` set) and the LATER joint's entries are Dominos and neither `noStagger` nor shared storage covers the part: compute `s` (spec "The shift"): blockers = every other mortise on the part (other live entries at current `h`, and stored mortises) whose section across the run axis overlaps a later entry's (grown by TOUCH); forbidden centre intervals `[a − TOUCH − W/2, b + TOUCH + W/2]`; allowed run `[usableStart + W/2, usableEnd − W/2]` per entry (side A's `stops`); least `|s|` on the grid with every entry allowed; tie per Global Constraints. Store `shift.set(L, s)` and restart the pass; entries keep `x0` (unshifted) and `x = x0 + s·(side dir)` is set at each pass start (with `h = h0`). A joint already shifted that the rule would skip again: skip (`dominoWouldMeet`). No `s`: skip with `dominoNoRoomToStagger`. `skipTaken` clears `shift`. Record each joint's run-start and usable bounds in the Entry (or a per-joint map) at step 6.
- [ ] **Step 4:** flip `looseTenons.dominoPlan.test.ts`' `8x50 …`, `two 14x140s …` and final review #4's Domino branch to the stagger outcome (or the no-room sentence where the run is short); every other test unchanged. Run the two files: PASS.
- [ ] **Step 5:** mutate: drop the restart; shift only side A (assertion throws); drop the usable bound; swap the tie — each fails a test. Restore. Commit `feat(fu 932 M3): stagger a later Domino joint at a corner`.

### Task 2: a planned Domino against an EXISTING mortise (clause b), and Add apron

**Files:**
- Modify: `src/document/looseTenonPlan.ts` (the existing-mortise pass)
- Modify: `src/document/aprons.ts` (`loosePlan`: pass `noStagger` = the flattened Shape-user legs)
- Test: `src/document/apronLoose.test.ts`

- [ ] **Step 1: tests:**
  - `four 5x30 aprons one at a time: 8 joints` (`addLooseApron(..., { domino: '5x30' })` ×4 on `table()`).
  - `one at a time equals all at once` — the world mortises (sorted, 1e-9, ids aside) of the four-Add document equal those of Loose tenon the joints with 5x30 on four hand-placed plain aprons.
  - `a 5x30 second apron is staggered up, the first unchanged` — first leg mortise `toBe` the stored object; the new centre `ceilGrid(W + TOUCH)` higher.
  - `linked legs (turnedLinkedTableDocument): the second 5x30 apron at a corner refuses with the unlink tail; nothing written`.
  - `Fit after a leg move keeps the stagger` (`apronRefitPlan`).
- [ ] **Step 2:** run — FAIL.
- [ ] **Step 3:** in the existing-mortise pass, a DOMINO entry meeting one existing blind untilted mortise (square or head-on) is handed to the same stagger (the existing mortise a blocker); else as today. In `aprons.ts` pass `noStagger` with the Shape-user leg ids it flattened.
- [ ] **Step 4:** run `npx vitest run src/document/apronLoose.test.ts src/document/looseTenons` — PASS. Mutate: drop clause (b) (one-at-a-time fails); drop `noStagger` (the linked test fails). Commit.

### Task 3: docs, full gate

- [ ] inv 71's corner rule gains the stagger clause (full in `docs/invariants.md`; condensed in CLAUDE.md inv 71: `**A later Domino that would meet is STAGGERED** along its run (fu 932 M3), never on linked legs`); `docs/follow-ups.md` fu 932 M3 closed by this; new fu 935 (copy review of the two sentences) and fu 936 (Domino stagger on linked legs, ask first); `docs/module-map.md` if a helper is added; the spec's copy line amended (shorter-size hint kept).
- [ ] `npm test` (all green; timing guards re-run quiet) and `npm run build`. Commit.

### Task 4: browser check (dev server, the user's Chrome)

- [ ] `docs/browser-verification-domino-corner-stagger.md`: a fresh project, four legs, four 5x30 aprons one at a time (each Add succeeds; X-ray shows the offset Dominos at each corner); a duplicate, all four aprons by Loose tenon the joints (8 joints); a 2" apron's refusal sentence. By eye owed to the user.
