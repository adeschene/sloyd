# A plug in the far-side counterbore (fu 1087): schema 68 — design

**Date:** 2026-12-15. **Follow-up:** 1087 (fu 572 non-goal). **Status:** Claude picked 1087 as the next logical follow-up; the
user: "Design and wording approved, build it yourself". Finer calls are Claude's, marked. One schema bump (67 → 68): rolling back
past it refuses every project saved at 68; export first.

## Why

A through bolt counterbored on both faces (a bed bolt, a knock-down trestle) can plug only its mouth counterbore (`plug`, fu 573);
the far one is plugged by hand and never reaches the cut list.

## Goals, non-goals, anti-goals

- **Goal:** a row's far-side counterbore may take a plug; each hole of the row then adds a second plug blank to the Plugs block.
- **Non-goals:** the Bolt and nut preset stays unplugged (the nut must stay reachable); weight, Buying, drawings (fu 573's
  decisions C, D; fu 1085); a plug in a countersink (either end); a second plug wood per row.
- **Anti-goals:** a stored plug count (inv 55's spirit); any document without `exitPlug` changing, byte for byte, but `version`.

## Approaches

1. **A flat `exitPlug?: true` beside the exit keys (chosen).** fu 572's flat-key rule (`copyHoleRow`'s spread, `===` compares).
2. **`plug: 2` or `plug: 'both'`.** One key for two facts; cannot say "far side only" under a countersunk mouth. Rejected.
3. **A nested `exit: { …, plug }`.** Breaks the flat-key rule. Rejected.

## Design

1. **Stored:** `HoleRow.exitPlug?: true`, legal only where `exitHead === 'counterbore'`. `HOLE_FIELDS` and `holeRowValues`'
   key-name list gain it (inv 40).
2. **One wood per row (Claude's call):** `plugMaterial` is every plug of the row's wood, now legal beside `plug` OR `exitPlug`
   (both plugs are cut from one stock for one part; a mixed pick is rare). The `Plug wood` select shows whenever either end is
   plugged.
3. **Load (67 → 68), `validateHoleRows`:** `exitPlug` other than `true` (or absent) drops the ROW; `true` on a row that keeps no
   exit counterbore is a stray, dropped (the row kept); `plugMaterial` is kept when the row keeps `plug` or `exitPlug`. **Harm a
   67 build would do:** it rebuilds each row key by key and drops `exitPlug`, so the far plugs leave the cut list and the next
   autosave erases them. No step.
4. **Store (`plugged`):** `exitPlug: true` without an exit counterbore is refused, `Only a far-side counterbore takes a far
   plug.` (approved), unless the stored row had a plugged exit counterbore and the edit removes it: then the far plug is cleared
   (the plug goes with its counterbore, fu 573's ruling). The wood is stripped when NEITHER plug remains. `storedHead` lists
   `exitPlug`.
5. **Plugs (`plugsOf`):** per row, after the mouth's plugs, one far plug per hole: `exitHeadDiameter`, `ceilToGrid(exitHeadDepth +
   PLUG_PROUD)`, the row's `plugMaterial` else the part's. The Plugs block collapses equal blanks already.
6. **Panel:** under `Far depth`, a checkbox `Far side plugged`; the `Plug wood` select follows the Plugged box, or the Far side
   plugged box when only the far end is plugged.
7. **Bench line:** `…, far side 7/8" counterbore × 1/2" deep, plugged` (approved).

## Tests and checks

Load rules (kept, non-true drops the row, stray, wood kept beside an exit plug only; a 67 document byte-identical but
`version`); store (tick, untick, refusal on a row without an exit, cleared with the exit counterbore, the wood kept by either plug
and stripped with the last); `plugsOf` (two blanks per hole, the far blank's size, the wood on both); the bench line; the panel
(shown with an exit only; ticking stores; the wood select under a countersunk mouth). Browser check on the dev server.

## Rollback

Schema 68: any earlier build (nearest `7d40e69d`, `index-BUP29n15.js`, schema 67) refuses every project saved at 68. Export first.
