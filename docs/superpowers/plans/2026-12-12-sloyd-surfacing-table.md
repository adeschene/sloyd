# Editable rough-sizes table (fu 1027) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One shop-wide, editable table of rough sizes (bought thickness → planed thickness) replaces the fixed `QUARTERS` in Buying.

**Architecture:** `ShopSettings.surfacing?` (absent = standard), validated by `validateShop`, merged by `mergeShop`, read by
`buildPurchase`. A `Rough sizes` section in Lumber & prices edits it; one pure rule (`surfacingFault`) judges it for both.

**Tech Stack:** TypeScript, React, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-12-sloyd-surfacing-table-design.md`

## Global Constraints

- No document schema change. Shop settings only (`storage` seam unchanged: the table rides in `ShopSettings`).
- ABSENT `surfacing` = `STANDARD_SURFACING` = today's seven rows, exactly: 4/4 1 → 13/16; 5/4 1.25 → 17/16; 6/4 1.5 → 21/16;
  8/4 2 → 28/16; 10/4 2.5 → 35/16; 12/4 3 → 44/16; 16/4 4 → 60/16.
- A project's Buying with no stored table is byte-identical to today's.
- Copy, exactly: section `Rough sizes`; fields `Bought`, `Planed to`; buttons `Add rough size`, `Reset to standard`, row remove
  aria-label `Remove rough size <n>`; refusals `Each planed thickness must be less than its bought thickness.`,
  `Two rough sizes are bought at the same thickness.`, `Keep at least one rough size.`; note `<label>: thicker than <name>, priced
  at its own thickness`.
- Lengths parse and print through `units/length.ts` only (inv 52).

## Review Focus

- A table whose planed sizes do not rise with the bought ones (5/4 planed to 1/2"): a part takes the smallest bought size that holds it — `buildPurchase` test.
- A metric shop: a 27 mm row names itself `27 mm`, and the Bought field parses `27` as mm — `roughName` and dialog tests.
- An older build's stored settings (no `surfacing`) and a damaged table (`surfaced >= tally`, a string): standard used; damaged → `ok` false — `validateShop` tests.
- Two dialogs' Saves: an untouched table never overwrites a table stored since open (`mergeShop` unchanged branch) — test.
- Reset to standard then Save: the stored field is removed, not written as the standard — dialog test.

---

### Task 1: The model, the rule and Buying

**Files:** Modify `src/document/purchase.ts`; Test `src/document/purchase.surfacing.test.ts`

**Interfaces — Produces:**
- `export interface RoughSize { tally: number; surfaced: number }`
- `export const STANDARD_SURFACING: readonly RoughSize[]`
- `ShopSettings.surfacing?: RoughSize[]`
- `export function surfacingFault(rows: readonly RoughSize[]): string | null` — the three refusal strings above, in that order of checking: empty → `Keep at least one rough size.`; any `surfaced >= tally` → the first; a duplicate tally → the second. (Non-finite / ≤ 0 values are the parser's, Task 2; `validateShop` drops them.)
- `export function roughName(tally: number, units: Units): string`
- `mergeShop(fresh, saved, changed, surfacingChanged = false)`: `surfacingChanged` → `saved.surfacing` (absent removes it), else `fresh.surfacing`.
- `quarterFor(thickness, units, table)` (private) and the rough loop read `shop.surfacing ?? STANDARD_SURFACING`, sorted by tally.

- [ ] **Step 1: Failing tests**: `surfacingFault` (each message; a valid table → null); `roughName(1.75, IMPERIAL) === '7/4'`, `roughName(27 / 25.4, METRIC) === formatLength(27/25.4, METRIC)`; `validateShop` (no `surfacing` → none, ok; valid unsorted → sorted; `surfaced >= tally` or a non-number → dropped, ok false); `mergeShop` both branches; `buildPurchase` on a rough walnut part 1-1/4" thick: standard → line at `6/4`; with a `{tally: 1.75, surfaced: 1.5}` row added → `7/4`; with 5/4 planed to `1/2` and the rest standard, a 7/8" part → `6/4` (4/4's 13/16 and 5/4's 1/2 cannot hold it); a 5" part with the standard table → note `… thicker than 16/4 …`, with the table ending at 8/4 → `thicker than 8/4`; no table → lines deep-equal to a run with `surfacing: [...STANDARD_SURFACING]`.
- [ ] **Step 2: Run** `npx vitest run src/document/purchase.surfacing.test.ts` — FAIL.
- [ ] **Step 3: Implement.** `Quarter` and `QUARTERS` go; the name is `roughName(row.tally, doc.units)` wherever `q.name` was read.
- [ ] **Step 4: Run** it and `npx vitest run src/document/purchase` — PASS (existing Buying tests unchanged).
- [ ] **Step 5: Mutate**: `<` → `<=` in the planed rule; the sort dropped; `surfacingChanged` ignored; the note's name hard-coded. Each must fail a test.
- [ ] **Step 6: Commit** `fu 1027: a shop surfacing table in ShopSettings, read by Buying`.

### Task 2: The Rough sizes section

**Files:** Create `src/panels/roughSizes.ts` (pure draft helpers) and `src/panels/RoughSizes.tsx`; Modify `src/panels/MaterialsDialog.tsx`; Test `src/panels/roughSizes.test.ts`, `src/panels/MaterialsDialog.roughSizes.test.tsx`

**Interfaces — Consumes** Task 1. **Produces:**
- `export interface RoughDraft { id: string; tally: string; surfaced: string }`
- `export function toRoughDrafts(rows: readonly RoughSize[], units: Units): RoughDraft[]` (fields through `formatLengthBare`)
- `export function parseRoughDrafts(drafts: readonly RoughDraft[], units: Units): { rows: RoughSize[] } | { invalid: Set<string> } | { refused: string }` — unparsable/≤ 0 fields → `invalid` (draft id + `:tally`/`:surfaced`); else `surfacingFault` → `refused`; else rows sorted by tally.
- `RoughSizes({ drafts, units, onChange, disabled })`.

- [ ] **Step 1: Failing tests**: `parseRoughDrafts` each branch, metric parse; the dialog: the section shows the standard seven; edit `Planed to` of row 1 to `1` → the first refusal shown and Save disabled; `Add rough size` adds a row; `Remove rough size 2` removes it; `Reset to standard` restores seven; Save with a changed table → `onSave`'s `shop.surfacing` is the sorted rows; Save untouched → `shop` has no `surfacing` key; Reset then Save on a shop that had a table → no `surfacing`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** The dialog holds the drafts, its open-time JSON (as `openBuying`), passes `surfacingChanged` to `mergeShop`; a table equal to the standard is saved as absent; the refusal joins `refused`/`shownRefusal`.
- [ ] **Step 4: Run** the two files and `npx vitest run src/panels/MaterialsDialog` — PASS.
- [ ] **Step 5: Mutate**: the equal-to-standard → absent rule; the refusal not gating Save; `surfacingChanged` always true.
- [ ] **Step 6: Commit** `fu 1027: Rough sizes in Lumber & prices`.

### Task 3: Docs and the browser check

- [ ] `docs/module-map.md` (purchase.ts, the new panel files), `docs/follow-ups.md` fu 1027 Status in its entry, a copy-review entry for the strings above, residue if any.
- [ ] `npm test`, `npm run build`.
- [ ] Browser check in the user's Chrome (dev server): `docs/browser-verification-surfacing-table.md`, per the spec's Verification.
