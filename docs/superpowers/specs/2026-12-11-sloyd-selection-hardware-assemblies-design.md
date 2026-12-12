# Sloyd — hardware for a selection that includes an assembly (fu 1030) — design

2026-12-11. Status: APPROVED by the user 2026-12-11 ("Yes, go ahead"); built and DEPLOYED 2026-12-12 (`a68c2ea2`). Short design (panels + a widened store action; no schema change). The user chose the meaning ("Let's go with A": an
assembly in the selection takes the hardware ON ITSELF, its own list); every other call below is Claude's, marked.

## Intent

fu 407 gave a selection of two or more PARTS one Hardware section (one undo entry, mixed counts). A selection that includes an
assembly shows none, so giving three drawer boxes a pull each, or a carcase and its loose shelf the same screws, means selecting each
in turn. An assembly already holds its own hardware (its definition's `hardware`, edited by the single-assembly panel); the
selection section should treat it as one more holder.

## Goals / non-goals / anti-goals

- **Goal:** with two or more items selected, parts and assemblies mixed, the Hardware section lists every typed type on any selected
  HOLDER (a part's own list or Shape's, an assembly's definition's), and a count edit, Remove and Add act on every holder in ONE undo
  entry.
- **Non-goals:** descending into an assembly's parts (the user's choice: option A, not B); hole-row links (parts only, unchanged);
  counted types (never typed, fu 1015 (a)); the project (it is never in a multi-selection).
- **Anti-goals:** a definition written twice in one edit (two selected copies of one assembly share ONE list: one write); a mixed
  count written by an untouched blur (inv 5); an undo entry for a no-op; any change to the single-part, single-assembly, project or
  all-parts selection behaviour (the all-parts words stay `parts`).

## Approaches

1. **Widen fu 407's section and action to holders (CHOSEN, Claude's call).** `SelectionHardware` and `setSelectionHardware` already
   own "one edit over a selection"; each id becomes a `HardwareTarget` (a part, or an assembly by its instance path).
2. **A second section for the assemblies beside the parts' one.** Rejected: two lists of the same types, and Add twice.
3. **Loop `setHardware` per assembly.** Rejected: one undo entry per holder.

## The design

- **Store:** `setSelectionHardware(ids, type, count, mode, adopt)` keeps its signature. Each id is a world part or an assembly
  (`instanceAt` non-null), else nothing is written. Parts: as today (`oneEditPerTarget` + `mapWorld`). Assemblies: their definition
  paths, DEDUPLICATED by definition id (two copies → one write); each `withHardwareUse(def.hardware, type, count)` (or, `'missing'`,
  only a definition with no entry of `type`) through `updateContainer`. ALL in ONE `edit()`; no change anywhere → no `edit()`.
  `readOnly()` refuses first (inv 47). `judgeHeld()` after only when a part changed (as today).
- **Panel:** `GroupProperties` mounts `SelectionHardware` for any selection of two or more items (the `allParts` gate goes). Rows,
  CountField's mixed value, Remove, `+ Add hardware ▾` (a type every holder has is `Already added`) work over holders. An item
  counts as itself: two copies of one assembly are 2 of n and agree. The link pointer note shows only when a selected PART has a link.
- **Words (Claude's call; copy review, new fu):** with an assembly in the selection the caption reads `on <k> of <n> items` and the
  Remove aria label `Remove <name> from the selected items`; an all-parts selection keeps `parts` byte for byte.
- Counting (`hardware.ts`, inv 55) is unchanged; the selection weight line already counts an assembly's own hardware
  (`selectionHardware`).

## Left to the builder

Component internals, fixtures (a part + an assembly; two copies of one assembly; a nested part's definition and a selected assembly
sharing a definition write), CSS reuse.
