# Stretch re-lays a hole row at its pitch (fu 546) — design

Date 2026-12-19. Status: Claude's calls under the user's "work on follow-up tasks, even those marked ask-first, and use your best
judgement" (2026-12-19) and "keep working on follow-ups"; BUILT on branch `stretch-rows-546`.

## Problem

`stretchPart` refuses any hole row whose bores straddle the stretch line (`<part>'s hole row crosses the stretch line — move
the line.`). A shelf-pin row running a bookcase side's full height makes every heightening stretch of that side refuse,
wherever the line goes (`stretch.test.ts`, "heightened with full-height pin rows").

## Design (Claude's calls)

- **R1. Which rows.** A row whose `along` is the stretched part dimension `d`, `count ≥ 2`, `pitch > 0`, whose bores
  (`holeRegion` on `d`, every bore of the row) each lie wholly on one side of the BAND (the line on a grow, the removed wood
  on a shrink), never across a band edge. Any other crossing row refuses as today.
- **R2. A whole number of pitches.** `m = round(|δ| / pitch)`, accepted when `|m·pitch − |δ|| ≤ 1e-9` and `m ≥ 1`. The holes on
  each side keep their places in the wood (near ones fixed, far ones moving `δ` with the far end), so the gap between the two
  holes either side of the line grows or shrinks by exactly `m` pitches: the row stays ONE row at its pitch.
  - A grow: `count + m`. A shrink: the bores wholly inside the removed band are dropped (no bore across its edges). *Amended at
    build:* the rule is general: every kept hole's distance from the row's own end is computed (near and far as above) and the
    kept set must lie on ONE lattice of the pitch; the new row runs from the least to the greatest, every lattice point a hole.
    So a shrink may also trim a row's first or last bores, and the station becomes the least kept distance.
  - `station` is unchanged whichever end it is stored from: its first hole is the one nearest that end, which keeps its
    distance to that end (near end fixed; far end moving with its holes).
- **R3. Otherwise refused**, the pitch named: `<part>'s hole row crosses the stretch line — stretch by a whole number of its
  <pitch> pitch, or move the line.` (`stretchText.ts`, units through `formatLength`, inv 52). A line through a bore keeps the
  old sentence (moving the line is the only remedy).
- **R4. Nothing else changes.** Counts derived from `count` (hardware, inv 55; the cut list's hole callouts) follow on their own;
  every other feature's rule is unchanged; the size limits are the store's (`edit`'s cap gate). *Amended after review:* not
  for a re-laid row's count: `capFault` counts a row past `HOLE_COUNT_MAX` as NONE (and the loader drops it), so the gate
  cannot see it; `relay` refuses it (`rowTooLong`, one landing exactly on 500 passes). And a count change is not silent:
  `StretchPlan.rows` lists every row whose count changed, the preview names them (`Side's hole row 16 → 18 holes`, a repeat
  `×n`, `1 hole` singular). An imperial project's metric pitch that no fraction at its precision reaches is named in mm too
  (`1-1/4" (32 mm)`), since a length field reads `32mm` in either units.
- **Non-goals (record-only):** a row's mate (a dowel row paired with another part, a cam row) is not re-planned with it; when
  both mates are stretched at one line they re-lay alike, otherwise the pairing is the user's to redo, as with any stretch that
  moves one half of a joint. Rows across `d` (`along ≠ d`) whose bores straddle the line still refuse.

## Tests

`stretchPart.test.ts`: grow and shrink by whole pitches, both `alongFrom` ends, a turned part, a non-multiple (the pitch
sentence), a line through a bore (the old sentence), a shrink band holding the wrong number of bores. `stretch.test.ts`: the
full-height bookcase heightens with its pin rows re-laid. Mutations: the multiple test, the band count, the count update.
