# A picked plug wood (fu 1084): schema 67 — design

**Date:** 2026-12-15. **Follow-up:** 1084 (fu 573 decision B). **Status:** the user picked 1084 as the next follow-up, then
"Design and wording approved, build it yourself" on the design in chat. Finer calls below are Claude's, marked, with reasons.
One schema bump (66 → 67): rolling back past it refuses every project saved at 67; export first.

## Why

fu 573 derives every plug (`plugs.ts` `plugsOf`) from the part's own wood. Two cases go wrong:

- contrasting plugs (walnut in maple) are common shop practice, and the Plugs block should name the wood the builder cuts them from;
- a sheet-good part (plywood, MDF) makes plugs "of" that sheet, which a plug cutter cannot make a face-grain plug from.

## Goals, non-goals, anti-goals

- **Goal:** a plugged counterbore row may name its plugs' wood; the Plugs block's rows take it; absent, the part's own (today).
- **Non-goals:** weight (holes are ignored in weight, inv 63); Buying (plugs are not packed, fu 573 decision C); the bench line
  (stays `, plugged`; the Plugs block names the wood: Claude's call, the fu 1067 rule of naming the wood only where the piece is
  listed); drawing the plug (fu 1085); a plug in the exit counterbore (fu 1087); Generate/Refine authoring (the design form does
  not carry `plug` at all); a note on an UNPICKED sheet-good part's plugs (fu 1072's analogue; a new follow-up if wanted).
- **Anti-goals:** a stored plug count, size or product (inv 55's spirit); any document without a picked plug wood changing, byte
  for byte, except `version`.

## Approaches

1. **On the hole row, beside `plug` (picked).** `HoleRow.plugMaterial`: one row, one plug size, one wood; rides every row copy
   (rows are copied whole) and links (holes are a shared field: a Shape's rows serve every user).
2. **On the part.** Cannot tell two plugged rows of one part apart (maple plugs on the top, walnut on the side).
3. **Document-wide.** Too coarse; a project mixes plug woods.

## Design

### 1. The stored field

`HoleRow.plugMaterial?: string`: a SOLID material id (`materialKind(id) === 'solid'`), present only beside `plug: true`, only when
picked. Absent means the part's own wood; never written for `Same as the part`. A pick equal to the part's current material IS
stored (it stays when the part's material changes later: the wedge and peg rule, fu 1053, 1067).

- `HOLE_FIELDS` gains `plugMaterial: true` (the type-checked table, inv 40), and `holeRowValues` prefixes it with its key name as
  it does `plug` (so a picked row never equals an unpicked one, and the cut list's "same cut" sees a pick change).
- `materialUses` (materials.ts) counts it for parts', definitions' parts' and Shapes' rows (inv 49: `pruneMaterials` keeps a custom
  wood a plug uses).

### 2. Load and the bump (66 → 67)

- **The bump's harm, argued for this field:** `validateHoleRows` rebuilds each row key by key, so a schema-66 build loads a 67
  project, drops `plugMaterial` without a word, and its next autosave erases the pick for good (the Plugs block silently goes back
  to the part's wood). So a 67 file must be refused by a 66 build. No step (absent means no pick).
- **Validation** (`validateHoleRows`, given the loader's `known` material set):
  - `plugMaterial` present and not a string: the ROW is malformed and dropped (`plug`'s and `point`'s rule);
  - a string on a row that does not keep `plug: true`: a stray key, dropped (the row kept; `plug`'s own stray rule);
  - a string that is not a known material id, or a known id that is not solid: the row loads WITHOUT the key (fu 900, 1067).

### 3. The writer (store)

`plugged` (store.ts, the ONE plug rule for `addHoleRows` and `updateHoleRows`) also decides the wood:

- whenever the row it returns has no plug (unticked, or cleared with its counterbore), `plugMaterial` goes too: the wood goes with
  the plug, so a re-plug starts at `Same as the part`;
- a `plugMaterial` that is new or changed (not the stored row's) and not a solid material in the document's catalog is REFUSED:
  `A plug is cut from solid wood.` (approved wording);
- `storedHead` lists `plugMaterial`, so an explicit `undefined` (the panel's `Same as the part`) removes the key.

### 4. The panel

The Holes row's `Plugged` checkbox gains, while ticked, a `Plug wood` select: `Same as the part` (value `''`), then the catalog's
SOLID materials in catalog order (Claude's call, as `Peg wood`: listing plywood would offer the very mistake it fixes). Its value is
the row's `plugMaterial`, `''` when absent or no longer in the catalog. A change goes through the row's `set` (a refusal shows on
the row, ruling R7). Words (approved): `Plug wood`, `Same as the part`.

### 5. The plugs

`plugsOf`: `material: r.plugMaterial ?? b.material`. The Plugs block already collapses rows by material (inv 18) and names it by
the catalog's label; nothing else changes.

### 6. Tests and checks

Load rules (§2: malformed, stray, unknown, sheet; a 66 document loads byte-identical but `version`); the store (a pick stored, a
sheet id and an unknown id refused, unticking and a head change clear the wood, `Same as the part` removes the key, an unrelated
edit of a row keeps it); `holeRowValues`/`sameHoleRow` see a pick; `materialUses`; `plugsOf` and the Plugs block (a picked wood's
rows, an unpicked row unchanged); the panel (shown only when plugged, solid woods only, store and clear). Browser check on the dev
server: pick Walnut on a plugged row of a maple part; the Plugs row says Walnut; reload keeps it; untick clears it.

## Rollback

Schema 67: any earlier build (nearest `809b6f9d`, `index-Cg84i23U.js`, schema 66) refuses every project saved at 67. Export first.
