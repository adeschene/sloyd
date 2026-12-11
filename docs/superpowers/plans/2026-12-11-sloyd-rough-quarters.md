# Rough lumber in quarters (fu 271) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a board-foot material is, by default, bought as rough lumber in quarter classes (4/4, 5/4 … 16/4), each part from the thinnest class that surfaces to it, tallied at the class's nominal thickness.

**Architecture:** Buying only. `purchase.ts` gains the class table, the setting (`rough?: false` on the board-foot arm of `MaterialBuying`, in the browser's shop settings, never the document) and a rough branch of `buildPurchase`'s board-foot arm. The Materials dialog gains one checkbox. No schema change; the cut list is untouched.

**Tech Stack:** TypeScript, React, Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-11-sloyd-rough-quarters-design.md`

## Global Constraints

- Setting: `rough?: false` on `{ mode: 'board-foot' }`. ABSENT = rough ON (the default). Only `false` is ever stored. `validateBuying` keeps `rough: false`; any other stored value reads as absent.
- Class table `QUARTERS`, exactly (name, tally inches, surfaced inches): `4/4` 1 13/16; `5/4` 1.25 17/16; `6/4` 1.5 21/16; `8/4` 2 28/16; `10/4` 2.5 35/16; `12/4` 3 44/16; `16/4` 4 60/16.
- A thickness's class is the FIRST whose surfaced thickness satisfies `thickEnough(surfaced, t, units)` (the existing helper: `t ≤ surfaced + EPS` imperial; whole mm metric). None → no class.
- Class line text: `<Label> — <class> (<t1>, <t2> parts): buy <B> bd ft (<N> bd ft net × <w>) · <price>` — the finished thicknesses distinct, ascending, `formatLength(t, doc.units)`, joined `, `; the `buy … · price` tail exactly as today's `line()` builds it. With folded thin pieces: `foldedStockLabel(<class label>, what)` (today's helper).
- Volumes: a group's bought-before-waste volume is `(g.stockInches / g.thickness) × tally`. A folded thin piece adds its NET volume (today's rule). A thin-piece thickness with no host class line gets its own line at its own class, tallied: label `<kind>StockLabel(\`${label} ${class}\`, t, units)` (e.g. `Walnut 4/4 — 1/4" splines`); with no class at all, today's own line at net.
- Too thick (no class): the group keeps today's exact line (`g.label`, net at its own thickness), and the entry's `notes` gain once per such group: `<g.label>: thicker than 16/4, priced at its own thickness`.
- Line order: class lines ascending by class, then too-thick group lines (ascending thickness), then own thin-piece lines in today's order (splines, keys, loose tenons).
- `rough: false`: every Buying output byte for byte as before.
- `bought` (fu 995) adds each line's `buy` (after waste), as today's `line()` does.
- Every Buying string is assembled in `purchase.ts` (inv 19's spirit: the module that builds it).
- UI: checkbox label `Rough lumber (4/4, 5/4, 8/4…)`, `aria-label={\`${label}: rough lumber\`}`, checked unless the stored value is `false`. Unchecking stores `rough: false`; checking stores no key. An untouched dialog Save writes back exactly what was stored.
- Existing tests that assert board-foot lines or bought volumes: a test ABOUT board-foot pricing gets the new rough expectation (recomputed by hand in a comment); a test about something else (folding, glue-ups, bands, bought weight) adds `rough: false` to its shop entry to keep its numbers, with a one-line comment `// fu 271: finished-thickness pricing, as this test was written`.

## Review Focus

1. A part exactly at a class's surfaced thickness (13/16") is that class; a hair over (13/16" + 1/64") is the next — boundary tested both sides.
2. A part thicker than 16/4's 3-3/4" is never dropped: today's line plus the note.
3. A spline-only (or key-only, loose-only) material, rough on: its own class line, tallied, not dropped and not net.
4. `rough: false` is byte-for-byte today's Buying — asserted on a fixture with parts, folded splines and a too-thick part.
5. A stored `rough: 'no'` / `true` / `0` reads as ON and the next save writes no `rough` key; an untouched dialog Save keeps `rough: false`.

---

### Task 1: The classes, the setting and the rough Buying lines

**Files:**
- Modify: `src/document/purchase.ts` (types ~line 20, `validateBuying` ~85, `buildPurchase` board-foot arm ~497–535)
- Create: `src/document/purchaseRough.test.ts`
- Modify (expectations only, per Global Constraints): `src/document/purchase.test.ts`, `src/document/purchaseBands.test.ts`, `src/document/purchaseBought.test.ts`, `src/document/cutlist.looseTenons.test.ts`, `src/panels/CutList.test.tsx`, `src/panels/CutList.splineIdentity.test.tsx`, any other test the full run turns red for this reason only.

**Interfaces:**
- Produces: `export interface Quarter { name: string; tally: number; surfaced: number }`; `export const QUARTERS: readonly Quarter[]`; `export function quarterFor(thickness: number, units: Units): Quarter | null`; `MaterialBuying` board-foot arm `{ mode: 'board-foot'; pricePerBoardFoot: number | null; wasteFactor: number; rough?: false }`; `export const isRough = (b: MaterialBuying) => b.mode === 'board-foot' && b.rough !== false`.

- [ ] **Step 1: Write the failing tests** in `src/document/purchaseRough.test.ts` (reuse `purchase.test.ts`' `docOf`/`shopWith` pattern; copy the small helpers, never import a test file):
  - `quarterFor(13/16, IMPERIAL)` → `4/4`; `quarterFor(13/16 + 1/64, IMPERIAL)` → `5/4`; `quarterFor(0.25)` → `4/4`; `quarterFor(3.75)` → `16/4`; `quarterFor(3.75 + 1/64)` → `null`; metric (`{ display: 'metric-mm', precision: 16 } as Units`, as the metric purchase tests build it; there is no exported METRIC): `quarterFor(21/25.4, metric)` → `4/4` (21 mm vs 13/16" = 20.64 mm, both 21 whole mm).
  - Default (no `rough` key) walnut 48 × 6 × 3/4 at $10, waste 1.3: lines `['Walnut — 4/4 (3/4" parts): buy 2.60 bd ft (2.00 bd ft net × 1.3) · $26.00']` (288 in² × 1" = 288 in³ = 2 bd ft), cost 26.
  - Two parts 3/4" and 5/8" plus one 1-1/2" (6/4 surfaces 1-5/16" < 1-1/2" → 8/4): two lines, `Walnut — 4/4 (5/8", 3/4" parts): …` then `Walnut — 8/4 (1-1/2" parts): …`, volumes by hand in comments.
  - Too thick: a 4" part → line `Walnut — 4": buy …` (net at 4") and `notes` contains `Walnut — 4": thicker than 16/4, priced at its own thickness` once.
  - Folded splines: an oak mitered pair with 1/8" splines (copy `purchase.test.ts` ~line 745's fixture) rough on → `Oak — 4/4 (3/4" parts) with the 1/8" splines: buy …`, net = parts' tallied volume + splines' NET volume.
  - Spline-only material rough on: its own line `<Label> 4/4 — 1/8" splines`, tallied at 1".
  - `rough: false` on the three fixtures above: `toEqual` today's literal lines (write them out from today's format; the fold one `Oak — 3/4" with the 1/8" splines: …`).
  - `validateShop`: `rough: false` kept; `rough: true`, `'no'`, `0` → entry valid with no `rough` key.
  - `bought`: the default walnut case reports `2.60 × 144` in³ for walnut.
- [ ] **Step 2: Run** `npx vitest run src/document/purchaseRough.test.ts` — Expected: FAIL (`quarterFor` not exported).
- [ ] **Step 3: Implement** the interfaces above in `purchase.ts`; in the board-foot arm, when `isRough(buying)` bucket `groups` by `quarterFor(g.thickness, doc.units)` and build lines per Global Constraints, reusing `line()`, `foldedPart`, `foldedStockLabel` and the `thin` table; the host for a thin thickness `t` is the thinnest class line whose `surfaced` passes `thickEnough(surfaced, t, units)`. When not rough, the existing code path runs unchanged (keep it textually untouched where possible).
- [ ] **Step 4: Run** the new file — PASS. Then `npm test` — fix every red test per the Global Constraints rule (pricing tests: new expectation; others: `rough: false` + the comment). Mutation: change `QUARTERS[0].surfaced` to `12/16` and confirm the boundary test fails; restore.
- [ ] **Step 5: Run** `npm run build` — clean.
- [ ] **Step 6: Commit** `fu 271: rough lumber in quarters for board-foot Buying` (explicit paths).

### Task 2: The Materials dialog checkbox

**Files:**
- Modify: `src/panels/MaterialsDialog.tsx` (`Draft` ~85, `toDraft` ~92, `fromDraft` ~112, `switchMode` ~181, the board-foot block ~313)
- Test: `src/panels/MaterialsDialog.test.tsx`, `src/panels/materialsRoundTrip.r13.test.tsx`

**Interfaces:**
- Consumes: Task 1's `MaterialBuying` board-foot `rough?: false`.

- [ ] **Step 1: Write the failing tests:**
  - `MaterialsDialog.test.tsx`: `Walnut: rough lumber` is checked by default; uncheck + Save stores walnut `{ mode: 'board-foot', …, rough: false }`; with stored `rough: false` it renders unchecked, check + Save stores an entry with `'rough' in entry === false`.
  - `materialsRoundTrip.r13.test.tsx`: an untouched Save keeps a stored `rough: false` exactly and keeps an absent key absent.
  - Switching walnut to By the piece and back keeps its rough setting (as the existing "keeps a material's settings" test does for price).
- [ ] **Step 2: Run** both files — FAIL.
- [ ] **Step 3: Implement:** `Draft` board-foot gains `rough: boolean`; `toDraft` sets `rough: b.rough !== false`; `fromDraft` spreads `...(d.rough ? {} : { rough: false as const })`; `switchMode`'s fresh board-foot draft has `rough: true`; the checkbox `<label><input type="checkbox" …/> Rough lumber (4/4, 5/4, 8/4…)</label>` after Waste factor, `aria-label` per Global Constraints.
- [ ] **Step 4: Run** both files and `src/panels` — PASS; `npm run build` clean.
- [ ] **Step 5: Commit** `fu 271: the Materials dialog's rough lumber checkbox`.

### Task 3: Docs

**Files:** `docs/module-map.md` (purchase.ts and MaterialsDialog entries), `docs/follow-ups.md`, `CLAUDE.md` (test count line only).

- [ ] **Step 1:** module-map: `purchase.ts` gains `QUARTERS`/`quarterFor`/`isRough` and the rough board-foot lines (one sentence, the class-line text); MaterialsDialog its checkbox.
- [ ] **Step 2:** follow-ups.md (locate each entry before inserting; a Status line goes INSIDE its entry): fu 271 `**Status:** BUILT 2026-12-11 on branch \`followups-2026-12-11d\` (NOT merged): …`; the Feature-sized index line's `271` gets `(BUILT 2026-12-11, branch \`followups-2026-12-11d\`)`; new entries at the file's end, numbered from the last entry + 1: resawing thin parts from one board; an editable surfacing table; quarters for by-the-piece stock; a copy review listing `Rough lumber (4/4, 5/4, 8/4…)`, the class line `Walnut — 4/4 (5/8", 3/4" parts)`, the own line `Walnut 4/4 — 1/8" splines`, the note `thicker than 16/4, priced at its own thickness` (open, to show the user before merge).
- [ ] **Step 3:** CLAUDE.md `npm test` line: the new totals from a full run.
- [ ] **Step 4: Commit** `docs: fu 271 docs and copy review`.
