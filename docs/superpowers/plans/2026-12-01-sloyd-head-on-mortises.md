# Head-on Loose-Tenon Mortises (fu 907) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Loose tenon the joints shortens two mortises that meet head-on in a post evenly, instead of skipping the later joint.

**Architecture:** One new branch in `corners()` (step 7 of `looseTenonPlan`), beside the square rule, writing into the same `short` map and `pairs` list so every existing check still runs.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-sloyd-head-on-mortises-design.md` (approved 2026-12-01).

## Global Constraints

- No schema change. Square corners, oblique pairs, Dominos and single-joint plans are byte for byte as before.
- Head-on: `dot(fp.axis, fq.axis) ≤ −1 + 1e-9` and `D = dot(fq.centre − fp.centre, fp.axis) > 0`.
- Split: each half-depth `floorGrid((D − 2c − TOUCH) / 2)` (`TOUCH` = 1/32", `c` = `mortiseClearance`, 1/16" imperial).
- A Domino on either side: the later joint skipped exactly as the square rule's Domino branch returns (`part`, `shopMade`).
- Expected numbers derived by hand in each test's comment; mutate each new test once.

## Review Focus

1. Two head-on pairs from doubled rows (fu 902): each side keeps one depth (C9 reads `short`).
2. A mortise in a head-on pair AND a square corner: the least depth wins (`short` min).
3. Metric (grid 1 mm): the split floors to whole mm.
4. Two parallel mortises from the SAME face (dot +1) that meet: still skip as today.
5. Again on a head-on pair re-plans the same depths.

---

### Task 1: The head-on split

**Files:**
- Modify: `src/document/looseTenonPlan.ts` (`corners()`, the `Math.abs(dot(fp.axis, fq.axis)) >= 1e-9` line)
- Test: `src/document/looseTenons.plan.test.ts` (flip the 2" post test), create `src/document/looseTenons.headOn.test.ts`

**Interfaces:** none new (internal branch).

- [ ] **Step 1: Failing tests.**
  - Flip `would meet (not square, though shortening would clear it): … 2" post` → rename `head-on (fu 907): shelves into both faces of a 2" post — both shortened to 7/8"`: `p.joints === 2`, no skips, post depths `[15/16, 15/16]` (`(2 − 1/8 − 1/32)/2 = 0.922 → 7/8`, + 1/16), `sound`.
  - `looseTenons.headOn.test.ts`:
    - `a 1 3/4" leg, rails into opposite faces: 13/16" each` (`(1.75 − 0.15625)/2 = 0.797 → 3/4`), both joints, `sound`.
    - `metric: a 45 mm post: whole mm` — c = 2 mm: h0 = min(25, 45 − 3 − 2) = 25, depths 27 + 27 > 45 meet; `(45 − 4 − 0.79375)/2 = 20.10 mm → 20 mm` half-depth, depth 22 mm each.
    - `a Domino 8x40 on one side`: the later joint skipped with `looseMeetsDomino` or `dominoWouldMeet` (as the square rule's branch decides), the earlier's depth unchanged.
    - `doubled rows head-on (1 1/2" rails into a 1 3/4" post's opposite faces)`: both joints planned, the post's mortises of each joint share one depth, 13/16".
    - `the 3/4" middle side still skips the later joint` (unchanged; already in `looseTenons.plan.test.ts`, keep it).
- [ ] **Step 2:** `npx vitest run src/document/looseTenons.headOn.test.ts src/document/looseTenons.plan.test.ts` — FAIL (the later joint skipped).
- [ ] **Step 3: Implement.** Before the non-square `return`, a head-on branch: compute `D`; a Domino on either side returns the square rule's Domino result (`part: b.name`, `shopMade`); else `h = floorGrid((D − 2 * c − TOUCH) / 2)`, set `short` for both (min with any existing), push `[p, q]` to `pairs`, `continue`. Update the step-7 doc comment (head-on clause) and `looseTenonPlan`'s header comment step 7.
- [ ] **Step 4:** Run the two files, then `npx vitest run src/document/looseTenon src/document/looseAgain src/store/store.looseTenons` — PASS. Mutate: delete the branch; drop `TOUCH` (2" post: 15/16 → depth 1", touching → skip). Each fails a test.
- [ ] **Step 5:** `npm run build` clean; commit `feat(fu 907): head-on loose-tenon mortises shorten evenly`.

### Task 2: Docs, gate, browser

**Files:** `docs/invariants.md` (inv 71: the corner rule's head-on clause), `CLAUDE.md` (inv 71 condensed only if it states the corner rule; the test count), `docs/follow-ups.md` (907 BUILT), create `docs/browser-verification-head-on-mortises.md`.

- [ ] **Step 1:** Write the docs; `npm run build`; `npm test` green (timing guards re-run alone if they flake); commit `docs(fu 907): …`.
- [ ] **Step 2:** Browser (the user's Chrome, dev server 5199, a new project left in place): a 2" post, two 3/4" shelves either side at one height; select all three, Loose tenon the joints: note `Loose-tenoned 2 joints.`, post mortises 15/16" deep; Loose tenon again keeps them. Record and commit.
