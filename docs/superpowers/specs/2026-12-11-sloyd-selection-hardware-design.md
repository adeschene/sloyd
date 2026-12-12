# Sloyd — hardware for a multi-selection (fu 407) — design

2026-12-11. Short design (panels + one store action; no schema change). Approved by the user before planning ("approved, write the
plan"); the user handed over the how ("Go ahead, use your best judgement"), so every call below is Claude's.

## Intent

Properties shows no Hardware section when two or more parts are selected (fu 407, hardware spec §11), so giving four legs a glide
or eight drawer fronts a pull means clicking each part in turn. The multi-selection panel already edits sizes, grain and material
for all selected parts in one undo entry, with `mixed` where they differ (inv 5); hardware should work the same way.

## Goals / non-goals / anti-goals

- **Goal:** with two or more PARTS selected, a Hardware section lists every typed hardware type on any of them; a count edit, Remove
  and Add act on all of them in ONE undo entry.
- **Non-goals:** a selection including an assembly (no section, as its size fields; new follow-up: fu 1030, DEPLOYED 2026-12-12 `a68c2ea2`); hole-row LINKS (read-only, set
  per part in Holes; a pointer note); counted types are untouched (they are never typed, fu 1015 (a)).
- **Anti-goals:** a mixed count written by an untouched blur (inv 5); a linked part's Shape written twice or split (inv 45); an undo
  entry for a no-op; any change to the single-part, assembly or project Hardware sections.

## Approaches

1. **A selection section beside the single-part one, one new store action (CHOSEN).**
2. **Reuse `Hardware` with a list target.** Rejected: `HardwareTarget` is threaded through `holderHardware`/`holderPlacements`
   (hardware.ts, inv 55's one counter); widening it touches counting for a UI need.
3. **Loop `setHardware` per part.** Rejected: N undo entries.

## The design

- **Store:** `setSelectionHardware(ids: string[], type: string, count: number | null, mode: 'all' | 'missing' = 'all')`.
  `readOnly()` refuses (inv 47). Validation as `setHardware`'s part branch (type must exist unless removing; count 1..999 integer).
  Every id must be a world part, else nothing. ONE `edit()` over `oneEditPerTarget(doc0, ids)` through `mapWorld` (a Shape or a
  definition part written once). `'all'`: `withHardwareUse(b.hardware, type, count)` on every target (null removes). `'missing'`:
  only targets with no TYPED entry of `type` get `count`. No change → no `edit()` (no undo entry). `judgeHeld()` after, as
  `setHardware`.
- **Panel:** `SelectionHardware({ ids, onNewHardwareType })` in `Hardware.tsx`, mounted in `GroupProperties` after `Banding`, only
  when every selected id is a part (`allParts`). Heading `Hardware`. Reads the doc in memos (inv 43: no fresh array from a selector).
  - Rows: every type with a TYPED entry on any selected part, in `doc.hardwareTypes` order (a stranded type id last, its id as name).
    Each row: `CountField` labelled `<name>` with the shared count or `null` (mixed) when the parts that have it disagree OR some
    lack it; then `Remove` (aria `Remove <name> from the selected parts`); then, when not every selected part has it, a note
    `on <k> of <n> parts`. Linked parts count as the parts they are (two parts on one Shape are 2 of n, and agree).
  - Typing a count commits `setSelectionHardware(ids, type, n)` (all). An untouched blur of a mixed field writes nothing (inv 5;
    `CountField` widened to `value: number | null`, passed through to `DimensionField`).
  - Remove: `setSelectionHardware(ids, type, null)`.
  - `+ Add hardware ▾`: every type; a type every selected part has is disabled `Already added`; choosing one runs
    `setSelectionHardware(ids, type, 1, 'missing')`; `New hardware type…` last, as today.
  - When any selected part has a hole-row LINK: a note with `HARDWARE_LINK_POINTER` (the existing text).
- Nothing about the counting (hardware.ts) changes; the selection's weight line already includes hardware.

## Left to the builder

Component internals, test fixtures, CSS reuse (the single-part section's classes).
