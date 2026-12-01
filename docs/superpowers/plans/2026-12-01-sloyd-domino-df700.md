# DF 700 Domino Sizes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the eight DF 700 Domino sizes to the catalogue (schema 46) and group the Tenon select by machine.

**Architecture:** `dominos.ts` is the ONE table; every reader (planner, loader gate, hardware, cut list, Plans, Properties) is
table-driven, so the change is rows plus a `machine` field, the bump, and the panel's `<optgroup>`s.

**Tech Stack:** TypeScript, Vitest, React 19.

**Spec:** `docs/superpowers/specs/2026-12-01-sloyd-domino-df700-design.md` (and, for context, `2026-12-01-sloyd-dominos-design.md`).

## Global Constraints

- Branch `domino-df700` off `master`; merge locally `--no-ff`; explicit paths staged; never `git stash`.
- New rows (mm, t × w × l): 8×22×80, 8×22×100, 10×24×80, 10×24×100, 12×26×100, 12×26×140, 14×28×100, 14×28×140; keys `'8x80' | '8x100' | '10x80' | '10x100' | '12x100' | '12x140' | '14x100' | '14x140'`, table order as listed, after the DF 500 six.
- `machine: 'DF 500' | 'DF 700'` on every row; the six existing rows `DF 500`.
- `CURRENT_VERSION` 45 → **46**, no step. A schema-45 document loads byte for byte but for `version`.
- Option text unchanged (`Domino 12 × 140`); group labels `DF 500`, `DF 700` live in `looseTenonText.ts`.
- `npm run build` and `npm test` green before each code commit (timing guards: re-run quiet).

## Review Focus

1. A 45 file holding DF 500 Dominos still loads with every mark and marker (the bump changed nothing for them). Test in Task 1.
2. A DF 700 size on stock too thin for it is SKIPPED with the existing sentence, never planned into a break-out (14 × 100 on a 3/4" rail). Test in Task 1.
3. Two 14 × 140s into one leg from two rails at one height skip the later joint (`dominoWouldMeet`). Test in Task 1.

---

### Task 1: The rows, the bump, the loader

**Files:**
- Modify: `src/document/dominos.ts` (rows, `machine`), `src/document/types.ts:366` (`DominoSize`), `src/document/document.ts` (`CURRENT_VERSION` 46, the v46 comment after v45's), `docs/versioning.md` (the 45→46 row; CURRENT_VERSION paragraph), every test pinning 45 as current (→ 46) and the "newer file" fixtures (46 → 47)
- Test: `src/document/dominos.test.ts`, `src/document/dominoLoad.test.ts`, `src/document/looseTenons.dominoPlan.test.ts`

**Interfaces:**
- Produces: `dominoMachine(size: DominoSize): 'DF 500' | 'DF 700'` in `dominos.ts` (only the panel imports it); `DOMINO_SIZES` unchanged in shape (14 sizes).

- [ ] **Step 1: Failing tests.**
  - `dominos.test.ts`: `DOMINO_SIZES` equals the fourteen keys in order; `dominoDims('14x140')` → `14/25.4`, `28/25.4`, `140/25.4` (`toBe`); `dominoDims('12x100').width` `toBe(26/25.4)`; `dominoMachine('8x50')` `'DF 500'`, `dominoMachine('8x80')` `'DF 700'`; the existing invariants (`thickness < width`, `width ≥ 2·thickness`) hold for all fourteen.
  - `dominoLoad.test.ts`: a v46 doc with a mortise and a marker for each of the eight new sizes keeps both; a v45 doc with a `5x30` pair and its marker loads with the marks and marker and equals its input but for `version` (Review Focus 1); a v47 doc refuses.
  - `looseTenons.dominoPlan.test.ts`: on a frame of 1-3/4" × 4" stock, `14x100` plans with `short` `toBe(14/25.4)`, `long` `toBe(28/25.4)`, depth `toBe(50/25.4 + c)` and `dominoOf` `'14x100'`; on the existing 3/4" door fixture `14x100` is skipped with `looseTooThin` (Review Focus 2); a leg with two rails at one height at `14x140` skips the later joint with `dominoWouldMeet` (Review Focus 3).
- [ ] **Step 2: Run** `npx vitest run src/document/dominos.test.ts src/document/dominoLoad.test.ts src/document/looseTenons.dominoPlan.test.ts` — FAIL.
- [ ] **Step 3: Implement.** The rows and `machine`; the union; the bump and its comment (harm one version back: a 45 build's gate drops a mortise naming a new size and a marker's size, and the next autosave erases them); the versioning row (nearest refusing boundary: the production commit at merge time, schema 45).
- [ ] **Step 4: Run** the three files, then `npm run build` and `npm test` — PASS.
- [ ] **Step 5: Commit** `feat(fu 916): the DF 700 Domino sizes (schema 46)`.

### Task 2: The Tenon select grouped by machine

**Files:**
- Modify: `src/panels/LooseTenons.tsx:70`, `src/document/looseTenonText.ts` (`LOOSE_GROUP_DF500 = 'DF 500'`, `LOOSE_GROUP_DF700 = 'DF 700'`)
- Test: `src/panels/LooseTenons.test.tsx`

- [ ] **Step 1: Failing test.** The select's children are `Shop-made` (an `<option>`), then an `<optgroup label="DF 500">` holding the six DF 500 names in table order, then `<optgroup label="DF 700">` holding the eight; picking `Domino 14 × 140` passes `domino: '14x140'` to the run. Update the existing option-list assertion to the fourteen names.
- [ ] **Step 2: Run** `npx vitest run src/panels/LooseTenons.test.tsx` — FAIL.
- [ ] **Step 3: Implement** the groups from `DOMINO_SIZES` filtered by `dominoMachine`.
- [ ] **Step 4: Run** it, `npm run build`, `npm test` — PASS.
- [ ] **Step 5: Commit** `feat(fu 916): the Tenon select grouped DF 500 / DF 700`.

### Task 3: Records and the browser check

**Files:** `docs/invariants.md` and `CLAUDE.md` (inv 71's "DF 500 range" wording, `CURRENT_VERSION` 46, the test count; CLAUDE.md under 60000 bytes), `docs/follow-ups.md` (fu 916 BUILT; residue if any), `docs/module-map.md` (`dominos.ts` line), `docs/browser-verification-domino-df700.md` (new).

- [ ] **Step 1:** Records.
- [ ] **Step 2:** Browser check on the dev server in the user's Chrome, in a NEW project: (1) the Tenon select shows the two groups; (2) a frame of 1-3/4" stock at `Domino 14 × 100`: mortises planned, Hardware `Dominos 14 × 100`, no Loose tenons block; (3) the same at `14 × 140` on a 3/4" door: skipped as too thin. Record PASS/FAIL.
- [ ] **Step 3: Commit** `docs(fu 916): records and browser check`.
