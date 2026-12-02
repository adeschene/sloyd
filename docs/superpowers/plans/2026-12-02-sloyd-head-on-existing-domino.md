# Head-on: Existing Mortise and Domino (fu 922 + 923) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A planned mortise head-on to an existing one is shortened to clear it; a Domino head-on to a shop-made mortise keeps its depth while the shop side shortens.

**Architecture:** Two additions to `corners()` in `looseTenonPlan.ts`: an existing-mortise pass before the planned pairs, and a one-Domino case in fu 907's head-on branch; the final `short` application takes the least.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-sloyd-head-on-existing-domino-design.md` (approved 2026-12-02).

## Global Constraints

- No schema change; existing mortises are never changed; square corners, oblique pairs and documents without a head-on meet are byte for byte as before.
- Head-on: `dot(axis_e, axis_m) ≤ −1 + 1e-9`, mouths facing (`D > 0`). Existing: blind (`depth` stored) and untilted.
- Existing pass: `h = min(e.h0, floorGrid(D − m.depth − c − TOUCH))`, applied only when `h ≥ hMin`.
- One Domino: shop `h = floorGrid(D − 2c − TOUCH − hDomino)`; under `hMin` → the square rule's Domino skip return.
- Expected numbers derived by hand in comments; mutate each new test once.

## Review Focus

1. An existing mortise met by a planned one that ALSO meets something else: untouched (step 8).
2. An existing THROUGH mortise head-on: untouched.
3. Doubled rows against an existing head-on mortise: one depth per side.
4. Metric: floors to whole mm.
5. Again on both joints of a pair still splits evenly (fu 907 unchanged).

---

### Task 1: The existing-mortise pass and the one-Domino split

**Files:** Modify `src/document/looseTenonPlan.ts` (`corners()`); Test `src/document/looseTenons.headOn.test.ts` (flip the Domino test, add the rest).

- [ ] **Step 1: Failing tests** (the spec's worked cases, each with its derivation):
  - `Again on Post + Left shelf of a planned 2" pair: Left stored 1", Right keeps 15/16"` (through `looseAgainPlan`, `applyLooseTenons`, `sound`).
  - `the second joint planned later on a 2" post: 7/8" stored` (plan `['M','A']`, apply, then plan `['M','B']`).
  - `the second joint later on a 3/4" side: still skipped by step 8` (reason starts `its mortise in`… as `looseFaultReason`).
  - FLIP `a Domino 8x40 on one side`: 2 joints, the post's Domino mortise `0.787 + 1/16`, the shop one 13/16.
  - `a 1" post, Domino left, shop right: the later joint skipped in Domino words` (`looseMeetsDomino` or `dominoWouldMeet`).
  - `two Dominos head-on still skip`.
  - `metric 45 mm post, second joint later: whole mm` — existing 27 mm stored; `floorGrid(45 − 27 − 2 − 0.79375 = 15.2)` = 15 mm, stored 17 mm.
  - `doubled 1 1/2" shelf added later against an existing doubled side on a 1 3/4" post: one depth per side`.
- [ ] **Step 2:** `npx vitest run src/document/looseTenons.headOn.test.ts` — FAIL.
- [ ] **Step 3: Implement** per the spec; the existing pass identifies the sole cause by `meets` with and without `m` (a trial board without `m`, `withMortises`).
- [ ] **Step 4:** Run the file, then `npx vitest run src/document/looseTenon src/document/looseAgain src/store/store.looseTenons` — PASS. Mutations (spec list) each fail a test.
- [ ] **Step 5:** `npm run build`; commit `feat(fu 922, 923): head-on clears an existing mortise; a Domino keeps its depth`.

### Task 2: Docs, gate, browser

- [ ] **Step 1:** `docs/invariants.md` inv 71 corner rule (both clauses), `docs/follow-ups.md` 922 and 923 BUILT, `CLAUDE.md` test count; `npm run build`; `npm test` green; commit.
- [ ] **Step 2:** Browser (the user's Chrome, dev server, the `Head-on mortises check` project or a new one): both planned on the 2" post, then Again on Post + Left shelf: `Loose-tenoned 1 joint again.`, Left 1", Right 15/16". Record in `docs/browser-verification-head-on-existing.md`; commit.
