# Sloyd — Head-on mortises: clear an existing one, and shorten beside a Domino (fu 922 + 923)

Date 2026-12-02. **No schema change.** Follows fu 907 (`2026-12-01-sloyd-head-on-mortises-design.md`). Approved by the user 2026-12-02 as
sketched in chat (one number corrected here: the Again example gives 15/16", not 7/8").

## Why

Fu 907 shortens two PLANNED head-on mortises evenly. Two gaps remain (its final review): a mortise ALREADY in the post is not planned, so
Loose tenon again on one joint of a pair, or adding the second joint later, plans a full-depth mortise that touches it and step 8 skips
the joint with a misleading `would meet another mortise …` (fu 922); and a head-on pair with a Domino on one side skips the later joint
even where the shop-made side alone could shorten, which the square rule already allows (fu 923).

## What (in `looseTenonPlan.ts` `corners()`, step 7)

- **fu 922, an existing mortise is fixed.** Before the planned pairs, each planned SHOP-MADE entry `e` on part `b` that meets exactly one
  EXISTING mortise `m` on `b` and nothing else (`e` meets with `m`, and does not without it), where `m` is blind and untilted and
  head-on to `e` (axes exactly opposed, mouths facing, `D` apart), is shortened alone: `h = min(e.h0, floorGrid(D − m.depth − c −
  TOUCH))`, ONLY when `h ≥ hMin` (else nothing changes and step 8 judges it as today). The existing mortise is never changed. The
  shortened `h` is set on the entry and recorded in `short` (so C9's one depth per doubled side reads it), and the final application of
  `short` takes the LEAST (`Math.min(e.h, h)`). A planned Domino against an existing mortise: unchanged (step 8, as today).
- **fu 923, a Domino stays at its depth; the shop-made side takes the rest.** In fu 907's head-on branch, exactly ONE Domino: the shop
  entry `h = floorGrid(D − 2c − TOUCH − hDomino)` (`hDomino` the Domino entry's `h0`); under `hMin` returns the square rule's Domino
  skip (`part`, `shopMade`: `looseMeetsDomino` / `dominoWouldMeet`); else into `short` and `pairs` as fu 907. Two Dominos: unchanged
  (skip).

Worked (imperial, `c` 1/16", `TOUCH` 1/32"):
- 2" post, both shelves planned (15/16" each), Again on Post + Left shelf: Left `min(1, floorGrid(2 − 15/16 − 1/16 − 1/32 = 0.969))` =
  15/16, stored 1"; Right keeps 15/16".
- 2" post, Left planned alone first (1 1/16" stored), then Right: `floorGrid(2 − 17/16 − 1/16 − 1/32 = 0.844)` = 13/16, stored 7/8".
- 3/4" middle side, Left first (5/8" stored), then Right: `floorGrid(0.031)` = 0 < 3/8: unchanged, step 8 skips as today.
- 1 3/4" post, Domino 8x40 left (20 mm + 1/16" = 0.85"), shop right, planned together: shop `floorGrid(1.75 − 1/8 − 1/32 − 0.787 =
  0.806)` = 3/4, stored 13/16"; both joints.
- 1" post, the same: `floorGrid(0.057)` = 0 < 3/8: the later joint skipped in Domino words.

## Approaches

1. **Existing fixed, new one takes the room (chosen).** Never rewrites what the user did not select; closed form.
2. Re-plan the partner too (re-split evenly): changes a joint outside the selection, which Again's rules forbid.
3. Leave as is and reword the message: the joint still cannot be re-planned alone.

## Tests and checks

The five worked cases; fu 907's `a Domino 8x40 on one side` test FLIPS (both joints; the Domino's depth unchanged; shop 13/16"); two
Dominos head-on still skip; doubled rows against an existing mortise keep one depth per side. Mutate: drop the existing-mortise pass;
drop `Math.min` in the final application; drop the Domino branch. Inv 71's corner-rule text gains both clauses; fu 922 and 923 close.
Browser: the 2" post, both planned, then Again on Post + Left shelf: `Loose-tenoned 1 joint again.`, Left 1", Right 15/16".
