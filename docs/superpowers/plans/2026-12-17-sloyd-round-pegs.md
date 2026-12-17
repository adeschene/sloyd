# Round pin pegs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A pinned or drawbored round joint's peg is counted in the cut list's Pegs block, of a peg wood optionally picked in the Pin block and stored on the socket row (schema 75).

**Architecture:** `pegs.ts` `pegsOf` (the ONE home of a peg blank) also walks `tenonJoints`, reading `roundPin`; the pick is `HoleRow.pegMaterial`, validated by `validateHoleRows`, carried by `socketPinKeys`, written by `roundPinPlan` on every member socket row; the panel's `RoundPin` block gets a `Peg wood` select.

**Tech Stack:** TypeScript, React, Vitest (+ Testing Library).

**Spec:** `docs/superpowers/specs/2026-12-17-sloyd-round-pegs-design.md`

## Global Constraints

- `CURRENT_VERSION` 74 → **75**; no migration step (absent = the socketed part's wood).
- `pegMaterial` only beside the four socket pin keys, a KNOWN, SOLID material id; otherwise the KEY is dropped on load, the row kept.
- Peg blank: length `ceilToGrid(socketPinHole(b, r).depth + PEG_DRIVE, units)`, section `pinDiameter + PEG_OVER`, diameter `pinDiameter`; `PEG_DRIVE` = 1, `PEG_OVER` = 1/16 (pegs.ts's own constants).
- One peg per joint whose `roundPin(...).state` is `'pinned'` or `'drawbored'`; none for `'half'` or `'misaligned'`.
- Words (verbatim): select label `Peg wood`; first option `Same as the socketed part`; refusal `Pegs are split or ripped from solid wood: pick a solid wood or Same as the socketed part.`
- Never store a peg count or size (inv 55's spirit). No new cut-list block.

## Review Focus

1. A Shape placed four times, each copy pinned: four pegs (Definition copies count, inv 43). Test in Task 2.
2. Unpinning (None) strips `pegMaterial` with the group, so the wood is pruned when nothing else uses it. Test in Task 3.
3. Changing the pin's size or side in the panel keeps the picked wood. Test in Task 4.
4. A mirrored socket row (`mirrorHoleRow`) and a carried re-bore (`socketPinKeys`) keep the pick. Test in Task 1.
5. A rect peg and a round peg of the same wood and sizes collapse to one row of 2. Test in Task 2.

---

### Task 1: Schema 75, the stored pick

**Files:** Modify `src/document/types.ts` (HoleRow), `src/document/document.ts` (v75 comment, `CURRENT_VERSION`, `validateHoleRows` ~line 876), `src/document/materials.ts` (~lines 151, 164), `src/document/holes.ts` (`socketPinKeys`), `docs/versioning.md`. Test: create `src/document/roundPegs.load.test.ts`.

**Interfaces:** Produces `HoleRow.pegMaterial?: string`; `socketPinKeys` returns it too.

- [ ] Step 1: tests — `load keeps a solid known pegMaterial beside the pin group`; `drops the KEY (row and pin kept) when without the group / not a string / unknown / a sheet good`; `materials in use include it (board and Shape row)`; `socketPinKeys carries it`; `mirrorHoleRow keeps it`; `a version-75 file is refused by CURRENT_VERSION 74` (assert `CURRENT_VERSION === 75`).
- [ ] Step 2: run, expect FAIL.
- [ ] Step 3: implement; the loader key mirrors `plugWood` (`known.has`, `materialKind === 'solid'`), only when `pinKeys === 4`; v75 doc comment with the harm (a v74 build drops the key, `pruneMaterials` then the wood: pegs silently re-wooded); versioning.md row 74→75 and the line-9 summary.
- [ ] Step 4: run `npx vitest run src/document/roundPegs.load.test.ts src/document/roundPins.load.test.ts src/document/version` → PASS.
- [ ] Step 5: commit.

### Task 2: The count

**Files:** Modify `src/document/pegs.ts`, `src/document/cutlist.ts` (doc comment only: "pinned or drawbored round joints too"). Test: create `src/document/roundPegs.count.test.ts`.

**Interfaces:** Consumes `pegMaterial`. `pegsOf(flat)` unchanged signature; `hasPins(b)` true for a pinned socket row too.

- [ ] Step 1: tests — pinned 1 peg (length `ceilToGrid(depth+1)`, section d+1/16, material the socketed part's), drawbored 1, half 0, misaligned 0, picked wood used, a 4-copy Shape gives 4, a rect + round peg of equal wood/sizes collapse in `cutList(...)`'s Pegs block (count 2).
- [ ] Step 2: FAIL. Step 3: implement (rect pegs first, then round in `tenonJoints` order). Step 4: `npx vitest run src/document/roundPegs src/document/pegs src/document/cutlist` → PASS. Step 5: commit.

### Task 3: The writer

**Files:** Modify `src/document/roundPinPlan.ts` (`RoundPinSpec.pegMaterial?`, `unpinRow`, the row write ~line 178, `currentRoundPin` ~250), `src/document/tenonText.ts` (`ROUND_PIN_PEG_NOT_SOLID`). Test: `src/document/roundPinPlan.test.ts`.

**Interfaces:** Produces `RoundPinSpec = { …; pegMaterial?: string }`; `ROUND_PIN_PEG_NOT_SOLID` (the verbatim words, refused via `roundPinRefused(targetName, text)`).

- [ ] Step 1: tests — the pick written on every member row of a 4-copy closure; a re-pin without it strips it; None strips it; a sheet id and an unknown id refused (doc unchanged); `roundPinView(...).stored.pegMaterial` reports it.
- [ ] Step 2: FAIL. Step 3: implement (the refusal before planning). Step 4: `npx vitest run src/document/roundPinPlan src/store/store.roundPins` → PASS. Step 5: commit.

### Task 4: The panel

**Files:** Modify `src/panels/RoundTenons.tsx` (`RoundPin`), `src/document/tenonText.ts` (`ROUND_PIN_TEXT.pegWood`, `pegSame`). Test: `src/panels/RoundTenons.pin.test.tsx`.

- [ ] Step 1: tests — the select lists `Same as the socketed part` then the document's solid woods only; picking one stores it on the socket row; changing Pin size keeps it; a sheet-good socketed part with no pick shows the rect block's fu 1072 note (reuse its text constant).
- [ ] Step 2: FAIL. Step 3: implement (`send` already spreads `stored`, which now carries the wood). Step 4: `npx vitest run src/panels/RoundTenons` → PASS. Step 5: commit.

### Task 5: Records

Inv 58's pin paragraph (full, condensed; the CLAUDE.md line only if it changes), `docs/module-map.md` (round pins row: pegs in `pegs.ts`), CLAUDE.md `CURRENT_VERSION` 75, fu 1108 Status (built, not merged). Then full suite in a worktree, `npm run build`, final review (opus), browser check on dev.
