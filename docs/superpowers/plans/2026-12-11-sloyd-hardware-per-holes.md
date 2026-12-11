# One per N holes (fu 666) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A hole-row hardware link may count `count` items per group of `per` holes, rounded up per row, stored as `HardwareUse.per` (schema 55).

**Architecture:** One optional field on a link; the ONE product `linkedCount` (`src/document/hardware.ts`) becomes `count × ⌈row.count / (per ?? 1)⌉`, so every reader (cut list, Buying, weight, Plans, Properties, Holes) follows without a second rule. The loader keeps a well-formed `per` and drops a malformed entry; a v54 build would silently drop `per` (4× overcount), hence the bump. The Holes panel's Takes block gets a second whole-number field.

**Tech Stack:** TypeScript, React, Zustand, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-11-sloyd-hardware-per-holes-design.md`

## Global Constraints

- `per` is absent, or an integer in [2, `HARDWARE_COUNT_MAX`] (999), and only on an entry with `row`. `per: 1` is NEVER stored; a `per` key is never `undefined`.
- A document with no `per` is byte for byte as before in every COMPUTED output (link line, Takes total, cut list, Buying, Plans, weight, stored entries). The one deliberate exception is Task 4's count-field label (`<name> per hole` → `<name> count`), a copy-review item.
- The product is computed ONLY in `linkedCount` (inv 55 PROHIBITION: never store a linked count's product).
- `CURRENT_VERSION` 55, document-level, no migration step.
- Copy (field labels, `, rounded up`) is a draft for the copy review (a new fu entry), shown to the user before merge.
- Branch `followups-2026-12-11c` (exists, has the spec commit). Stage explicit paths; never `git stash`.
- `npm run build` before claiming anything compiles; mutate each new test once (make the code wrong, see red, restore).

## Review Focus

1. **The row's hole count changes after `per` is set** — the total follows (6 → 8 holes at per 4: 2 → 2; 9 holes: 3). Pinned in Task 1.
2. **A linked Shape / a definition placed twice** — `hardwareTotals` counts `per`-grouped links once per placement, same as per-hole links. Pinned in Task 1.
3. **Duplicate a part / role-link re-keying** (`store.ts:2078`, `roleLinks.ts:108`) — the copy keeps `per` against its re-minted row id. Pinned in Task 3.
4. **Editing the count keeps `per`; editing `per` keeps the count; `per` back to 1 removes the key** (no `per` key left, `sameHardware` equal to a never-grouped link). Pinned in Task 3.
5. **A malformed `per` in a file** (0, 1, 1.5, "4", 1000, on a typed entry) drops the entry, never clamps; a v55 file is refused by the v54 check (`version: 56` refused here). Pinned in Task 2.

---

### Task 1: The field and the one product

**Files:**
- Modify: `src/document/types.ts:670-674` (`HardwareUse`)
- Modify: `src/document/hardwareModel.ts:9-37` (`HARDWARE_FIELDS`, `copyHardwareUse`, `withHardwareLink`)
- Modify: `src/document/hardware.ts:28-34` (`linkedCount`), `:431-435` (`linkLineText`)
- Modify: `src/document/treeEdit.ts:670` (`groupSignature`'s hardware term `${u.type}:${u.count}` → add `per`, e.g. `${u.type}:${u.count}:${u.per ?? 1}`; `row` stays out, as now: hole ids differ between users)
- Checked, no change needed (all go through `copyHardwareUse` or spread `...u`): `shapes.ts:53`, `links.ts:71,105`, `generated.ts:588,789`, `treeEdit.ts:711,713`, `treeOps.ts:231,359,361`, `treeRepair.ts:54`, `featureCarry.ts:129`, `roleLinks.ts:108`, `store.ts:2078`. `hardwareUseText`'s `(n from holes)` reads `fromHoles`, which sums `linkedCount`: no change.
- Test: `src/document/hardwareModel.test.ts`, `src/document/hardware.test.ts`

**Interfaces:**
- Produces: `HardwareUse.per?: number`; `withHardwareLink(uses, type, row, count: number | null, per?: number): HardwareUse[]` — `per` omitted KEEPS the existing link's `per`; `per === 1` removes it; `count === null` removes the link. `linkedCount(holes, u): number` (same signature). `linkLineText` (same signature).

- [ ] **Step 1: Failing tests** in `hardwareModel.test.ts` (describe `per (fu 666)`):
  - `copyHardwareUse({ type: 'h', count: 1, row: 'r', per: 4 })` toEqual the same; `copyHardwareUse({ type: 'h', count: 1, row: 'r' })` has no `per` key (`'per' in x` false).
  - `sameHardware([{…per: 4}], [{…per: 2}])` false; `canonicalHardware` keeps `per`.
  - `withHardwareLink([], 'h', 'r', 1, 4)` → `[{ type: 'h', count: 1, row: 'r', per: 4 }]`; then `withHardwareLink(that, 'h', 'r', 2)` → `per` still 4, count 2; then `withHardwareLink(that, 'h', 'r', 2, 1)` → no `per` key.

  In `hardware.test.ts` (describe `per (fu 666)`), with the file's `row(n)` helper:
  - `linkedCount([row(8)], { type: 'h3', count: 1, row: 'r1', per: 4 })` = 2; `row(6)` = 2; `row(9)` = 3; `row(1)` = 1; `count: 2, per: 4, row(6)` = 4; no `per`, `row(6)` = 6.
  - `linkLineText(screw, { type: 'h3', count: 1, row: 'r1', per: 4 }, row(8), 'ROW')` = `'Screw — 1 per 4 holes × 8 holes = 2 (row: ROW)'`; with `row(6)` = `'Screw — 1 per 4 holes × 6 holes = 2, rounded up (row: ROW)'`; the two existing per-hole expectations (lines 259–260) unchanged.
  - `groupSignature` (exercise it through its public caller `regroupShapes`, or the nearest existing test of it): two otherwise identical users whose links differ only in `per` are NOT grouped into one Shape.
  - `hardwareTotals`: a part linking `per: 4` to an 8-hole row, placed twice (in a definition placed twice, or two Shape users — reuse the file's existing placement fixture) totals 4, its use line `each` 2.

- [ ] **Step 2: Run** `npx vitest run src/document/hardwareModel.test.ts src/document/hardware.test.ts` — expect FAIL (`per` unknown / wrong counts).

- [ ] **Step 3: Implement.** Add `per?: number` to `HardwareUse` with a doc comment (holes per group; absent = per hole; only on a link; never 1). Add `per: true` to `HARDWARE_FIELDS`. `copyHardwareUse` spreads `per` only when defined. `withHardwareLink` reads the existing link's `per` when the argument is omitted and stores it only when > 1. `linkedCount`: `u.count * Math.ceil(row.count / (u.per ?? 1))`, doc comment updated (rounded UP per row, fu 666). `linkLineText`: with `per`, `per ${u.per} holes` in place of `per hole`, and `, rounded up` after the total when `row.count % u.per !== 0`; without `per`, the string is unchanged.

- [ ] **Step 4: Run** the same command — PASS. Then `npm run build` — PASS (tsc checks only that `HARDWARE_FIELDS` lists every key; it does NOT catch a literal that rebuilds an entry field by field — that is what the checked list above is for). Mutate: replace `Math.ceil` with `Math.floor`, see the `row(6)` and `row(9)` cases fail, restore.

- [ ] **Step 5: Commit** `git add src/document/types.ts src/document/hardwareModel.ts src/document/hardware.ts src/document/hardwareModel.test.ts src/document/hardware.test.ts` — `fu 666: HardwareUse.per, counted per group of holes, rounded up per row`.

### Task 2: Load and schema 55

**Files:**
- Modify: `src/document/document.ts:1234-1252` (`validateHardware`), `:399-404` (v55 note, `CURRENT_VERSION = 55`)
- Modify: every test pinning the current version or "newer" literal (`grep -rln "toBe(54)\|version: 55" src`; the v54 commit `e8cb3afe` bumped them the same way: current 54→55, newer 55→56)
- Modify: `docs/versioning.md` (the 54→55 row, harm stated as in the spec's Load bullet)
- Test: `src/document/hardwareLoad.test.ts`

**Interfaces:**
- Consumes: Task 1's `HardwareUse.per`.

- [ ] **Step 1: Failing tests** in `hardwareLoad.test.ts` (describe `per (schema 55, fu 666)`, on the file's `v(...)` helper with a part holding one 8-hole row): a link with `per: 4` survives `migrateDocument` with `per: 4`; each of `per: 0`, `1`, `1.5`, `'4'`, `1000`, `null` drops the entry (other entries kept); `per: 4` on a TYPED entry (no `row`) drops it; a link with no `per` loads with no `per` key; `migrateDocument(raw({ version: 56 }))` throws `DocumentError`; a fresh `createDocument` has `version` 55.

- [ ] **Step 2: Run** `npx vitest run src/document/hardwareLoad.test.ts` — FAIL.

- [ ] **Step 3: Implement.** In `validateHardware`: when `u.per !== undefined`, require `u.row !== undefined` and `Number.isInteger(u.per) && u.per >= 2 && u.per <= HARDWARE_COUNT_MAX`, else `continue`; push `per` only when present. Add the v55 paragraph above `CURRENT_VERSION` (field, harm a v54 build does, document-level, no step) and set 55. Bump the pinned literals. Add the versioning.md row.

- [ ] **Step 4: Run** `npx vitest run src/document` — PASS; `npm run build` — PASS. Mutate: drop the `u.row` requirement, see the typed-entry case fail, restore.

- [ ] **Step 5: Commit** explicit paths — `fu 666: schema 55, a link's per is loaded and a malformed one drops the entry`.

### Task 3: Store action

**Files:**
- Modify: `src/store/store.ts:659` (type), `:4121-4135` (`setHoleHardware`)
- Test: `src/store/hardware.store.test.ts` (it already exercises `setHoleHardware`)

**Interfaces:**
- Consumes: `withHardwareLink(…, per?)` (Task 1).
- Produces: `setHoleHardware(boardId: string, rowId: string, type: string, count: number | null, per?: number): void` — `per` omitted keeps the stored `per`; `per` must be an integer in [1, `HARDWARE_COUNT_MAX`] (1 removes it) or the call does nothing; `per` with `count === null` is ignored.

- [ ] **Step 1: Failing tests:** link at count 1 then `setHoleHardware(id, row, type, 1, 4)` stores `per: 4` with ONE undo entry (undo restores no `per`); `setHoleHardware(id, row, type, 3)` keeps `per: 4`; `…, 3, 1` leaves no `per` key; `per` 0, 1.5, 1000 store nothing (no undo entry); a `per: 4` link survives Group then Ungroup, and Make unique / Link (`linksToShapes`) on two users; **duplicate** the part (the store's duplicate action used at `store.ts:2078`) and the copy's link has `per: 4` on its new row id; on a Shape's two users the edit reaches the Shape once (`hardware` shared, inv 45) and `hardwareTotals` counts both users.

- [ ] **Step 2: Run** the test file — FAIL.

- [ ] **Step 3: Implement** the extra parameter: validate `per` beside `count`, pass it to `withHardwareLink`. Update the action's doc comment.

- [ ] **Step 4: Run** the file and `npx vitest run src/store` — PASS; `npm run build` — PASS. Mutate: pass `undefined` for `per` always, see the `per: 4` case fail, restore.

- [ ] **Step 5: Commit** explicit paths — `fu 666: setHoleHardware takes a per`.

### Task 4: The Takes block

**Files:**
- Modify: `src/panels/Holes.tsx:67-94` (`TakesBlock`), `set`'s type and the call site that passes `setHoleHardware`
- Test: `src/panels/Holes.test.tsx` (describe `the Takes block`, line 1066)

**Interfaces:**
- Consumes: `setHoleHardware(…, per?)` (Task 3), `linkedCount` (Task 1).

Copy (DRAFT, to the copy review): each link row reads `[count] <name> per [per] holes` — the count field's accessible label `<name> count` (was `<name> per hole`), then a `CountField` labelled `<name>: holes per group`, value `u.per ?? 1`, max `HARDWARE_COUNT_MAX`, invalid text `Enter a whole number, 1 to 999`, visible text between and after as `per` / `holes` (`hole` when the value is 1). The `Takes … in all` total is unchanged in form (it reads `linkedCount`).

- [ ] **Step 1: Failing tests:** update the two existing tests' label from `Screw per hole` to `Screw count` (only the label; every value and total unchanged); new test: on the file's 21-hole fixture, link Screw, set `Screw: holes per group` to 4 and blur → `Takes 6 Screw in all` (⌈21/4⌉ = 6) and the store's link has `per: 4`; set it to 1 → `Takes 21 Screw in all` and no `per` key; typing 0 shows `Enter a whole number, 1 to 999` and stores nothing; changing `Screw count` to 2 with `per` 4 → `Takes 12 Screw in all`.

- [ ] **Step 2: Run** `npx vitest run src/panels/Holes.test.tsx` — FAIL.

- [ ] **Step 3: Implement** the second field in `TakesBlock` (`set` gains the optional `per` argument).

- [ ] **Step 4: Run** the file, then `npx vitest run src/panels` — PASS; `npm run build` — PASS.

- [ ] **Step 5: Commit** explicit paths — `fu 666: the Takes block's holes-per-group field`.

### Task 5: Docs and the browser check

**Files:**
- Modify: `docs/invariants.md` and `CLAUDE.md` inv 55: the PROHIBITION `per hole × row.count is computed only in hardware.ts` becomes `per group × ⌈row.count / per⌉ is computed only in hardware.ts` (a group is `per` holes, absent = 1, rounded UP per row) — the SAME words in both files (CLAUDE.md requires every PROHIBITION verbatim in both). The Status block's schema line stays until deploy.
- Modify: `docs/module-map.md` (`hardware.ts`, `hardwareModel.ts`, `Holes.tsx` entries)
- Modify: `docs/follow-ups.md` — fu 666's Status line INSIDE its entry (locate it first), and a new copy-review entry (next free number) listing the drafts: `<name> count`, `<name>: holes per group`, `per`/`holes`, `, rounded up`
- Create: `docs/browser-verification-followups-2026-12-11c.md`

- [ ] **Step 1:** Write the doc changes; the CLAUDE.md test count from a full `npm test` run.
- [ ] **Step 2:** Full `npm test` (re-run quiet on timing guards) and `npm run build` — both PASS; record the counts.
- [ ] **Step 3:** Browser check on the dev server in the user's Chrome (a NEW dev project, never production): a part with an 8-hole row, link a type, set holes per group 4 → Takes `2`, Hardware panel link line `… 1 per 4 holes × 8 holes = 2 …`; change the row to 6 holes → `= 2, rounded up`; cut list Hardware and Buying show 2; reload → kept; Plans hardware table shows 2. Record PASS/FAIL per row in the verification doc.
- [ ] **Step 4: Commit** explicit paths — `docs: fu 666 docs, copy review and browser check`.
