# Hardware for a multi-selection (fu 407) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** with two or more parts selected, Properties shows a Hardware section whose count edits, Remove and Add act on every selected part in one undo entry.

**Architecture:** one store action `setSelectionHardware` (one `edit()` over `oneEditPerTarget` + `mapWorld`, as `setHardware`'s part branch) and one panel component `SelectionHardware` in `Hardware.tsx`, mounted in `GroupProperties`. `CountField` accepts a mixed (`null`) value. No schema change; hardware counting untouched.

**Tech Stack:** TypeScript, React, Zustand, Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-11-sloyd-selection-hardware-design.md`

## Global Constraints

- Store signature exactly: `setSelectionHardware: (ids: string[], type: string, count: number | null, mode?: 'all' | 'missing') => void` (default `'all'`).
- Refusals write nothing: `readOnly()`; a non-part id; `count !== null` with an unknown type or a count not an integer in 1..`HARDWARE_COUNT_MAX`. Removing a stranded type (no such type) is allowed, as `setHardware`.
- ONE undo entry per effective call; a call that changes nothing makes NO undo entry. A Shape (inv 45) or definition part (inv 46) is written once (`oneEditPerTarget`).
- `'missing'` writes only targets with no TYPED (`row === undefined`) entry of `type`; links are never touched by this action.
- UI strings: heading `Hardware`; count field label `<name>`; Remove aria `Remove <name> from the selected parts`, text `Remove`; note `on <k> of <n> parts`; Add button as the single-part section's (`+ Add hardware ▾`, menu items, `Already added`, `New hardware type…`); link note `HARDWARE_LINK_POINTER`.
- A mixed count field (`null`) shows DimensionField's mixed state and writes NOTHING on an untouched blur (inv 5).
- Selectors return stored values or primitives only (inv 43); derive rows in `useMemo`.
- The section mounts only when every selected id is a part (`allParts` in `GroupProperties`), after `<Banding … />`.
- `src/exports.allow.json` only shrinks; export only what a production module imports.

## Review Focus

1. An untouched blur on a mixed count writes nothing and makes no undo entry.
2. Two selected parts linked to one Shape: one write, one undo entry, both rows agree; `on k of n` counts both parts.
3. Two copies of the same definition part selected: written once (both copies change), one undo entry.
4. Typing the count every part already has: no undo entry.
5. A stranded type entry (its type deleted) on one part: the row shows the id as its name, Remove works, a count edit is refused.

---

### Task 1: The store action

**Files:**
- Modify: `src/store/store.ts` (interface ~line 961 beside `setHardware`; implementation beside `setHardware` ~4095)
- Create: `src/store/selectionHardware.store.test.ts` (copy fixture helpers from `src/store/hardware.store.test.ts`; never import a test file)

**Interfaces:**
- Produces: `setSelectionHardware(ids, type, count, mode = 'all')` per Global Constraints.

- [ ] **Step 1: Write the failing tests:** sets a count on three parts (one undo entry; undo restores all three); `'all'` overwrites differing counts; `'missing'` adds 1 only where absent and keeps an existing 3; `null` removes from all, and leaves a part's hole-row LINK of the same type untouched; refusals (unknown type, 0, 1000, 1.5, a non-part id, exploded `explode > 0`) change nothing and add no undo entry; a no-op (same count everywhere) adds no undo entry; two parts on one Shape: the Shape's `hardware` written once, both world parts read it; two copies of one definition part: one write, both copies change; a stranded type id can be removed with `null`.
- [ ] **Step 2: Run** `npx vitest run src/store/selectionHardware.store.test.ts` — FAIL.
- [ ] **Step 3: Implement** per Global Constraints, mirroring `setHardware`'s part branch (`withHardwareUse`, `sameHardware`, `judgeHeld`).
- [ ] **Step 4: Run** the file and `src/store/hardware.store.test.ts` — PASS; mutate: drop the `oneEditPerTarget` dedupe (map every id) and confirm the Shape test fails; restore. `npm run build` clean.
- [ ] **Step 5: Commit** `fu 407: setSelectionHardware, one undo entry for a selection's hardware`.

### Task 2: The section

**Files:**
- Modify: `src/panels/CountField.tsx` (`value: number | null`)
- Modify: `src/panels/Hardware.tsx` (add `export function SelectionHardware({ ids, onNewHardwareType }: { ids: string[]; onNewHardwareType: () => void })`)
- Modify: `src/panels/Properties.tsx` (`GroupProperties` gains `onNewHardwareType` from its caller, as the single-part panel gets `newHardware`; mounts `<SelectionHardware ids={selectedIds} onNewHardwareType={…} />` after `<Banding … />` inside `allParts`)
- Create: `src/panels/SelectionHardware.test.tsx`

**Interfaces:**
- Consumes: Task 1's `setSelectionHardware`.

- [ ] **Step 1: Write the failing tests** (render `Properties` or `GroupProperties` the way `Properties.test.tsx` renders a multi-selection): with no hardware only `+ Add hardware ▾`; Add `Screw` on 3 parts → every part `{type, count: 1}`, row `Screw` value `1`, no `on … of` note; one part at 3 and two at 1 → field shows mixed (empty value, placeholder as DimensionField's mixed) and focus + blur untouched writes nothing (store doc identical, no undo entry); type 2 + Enter → all three at 2, one undo entry; a type on 2 of 3 parts → note `on 2 of 3 parts`, the field mixed; Add that type from the menu → the third part gets 1, the others keep theirs; a type on every part is `Already added` (disabled); Remove (aria `Remove Screw from the selected parts`) → gone from all; a selected part with a hole-row link → the pointer note shows; a selection with an assembly → no `Hardware` heading in the group panel; the single-part panel's Hardware section unchanged (existing `Hardware.test.tsx` green).
- [ ] **Step 2: Run** the new file — FAIL.
- [ ] **Step 3: Implement** per Global Constraints and the spec's Panel section.
- [ ] **Step 4: Run** `src/panels` — PASS; `npm run build` clean (exports test included).
- [ ] **Step 5: Commit** `fu 407: the Hardware section for a multi-selection`.

### Task 3: Docs

**Files:** `docs/module-map.md` (store.ts action, Hardware.tsx's `SelectionHardware`, CountField's mixed value, Properties' group panel), `docs/follow-ups.md`, `CLAUDE.md` (the `npm test` count line only).

- [ ] **Step 1:** module-map entries as above.
- [ ] **Step 2:** follow-ups.md (locate each entry; a Status line goes INSIDE its entry): fu 407 `**Status:** BUILT 2026-12-11 on branch \`followups-2026-12-11e\` (NOT merged): …`; the Feature-sized index's `407` annotated; new entries after the last (1029): hardware for a selection that includes an assembly (ask first); a copy review listing `on <k> of <n> parts` and `Remove <name> from the selected parts` (open, to show the user before merge).
- [ ] **Step 3:** CLAUDE.md test count from a full `npm test`.
- [ ] **Step 4: Commit** `docs: fu 407 docs and copy review`.
