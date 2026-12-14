# Scarf joints for a part too long for every stock (fu 560) — design

Short design (a small change). Date 2026-12-14. Builds on `2026-10-29-sloyd-glue-ups-design.md` (strips),
`2026-12-14-sloyd-glue-thickness-by-price-design.md` (fu 558) and `2026-12-14-sloyd-face-lamination-design.md` (fu 559).

## Intent

In by-the-piece Buying, a part longer than every board it could come from is refused today:
`Rail (3/4" × 3" × 180") fits no pine stock — too long`. A woodworker scarfs it: equal pieces glued end to end on long
1:8 bevels, then trimmed. Buying should say so and buy the pieces. Board-foot (rough) Buying has no lengths and is untouched.

**Goals:** derive the scarfed length in Buying, as strips and layers are derived; pack and price the pieces with everything else.
**Non-goals:** a typed slope (the user's choice: fixed 1:8); finger joints; a part also too wide or too thick (stays refused);
anything stored; the cut list, Plans, Labels or the viewport.
**Anti-goal:** a part that gets a board today getting anything different (a long 3/4" shelf already planed from longer 2× stock keeps it).

## Approaches

- **A, a scarf at a fixed 1:8 slope (the user's pick).**
- B, a typed slope (a project setting, a schema bump). Not taken.
- C, finger joints (little overlap, needs a router or shaper bit). Not taken.

## The design

**When (mirrors glue-ups §3).** A part is a candidate exactly when today's reason is `too long`, it is not an edging strip and
not a thin piece. End grain is refused before this, as today.

**Constants.** `SCARF_SLOPE = 8` (each joint's lap is 8 × the part's thickness `T`: the pieces are planed to `T`, then scarfed).

**One plan per thickness `t`** at least as thick as the part (`thickEnough`), with `L`, `W` the grain footprint and the
project's glue allowances:
- `lap = SCARF_SLOPE · T`; a piece is `W + glueWidth` wide (true the edges after glue-up) and `T` thick (planed from `t`, as strips);
- with `N` pieces (N − 1 joints) each is `(L + glueLength + (N − 1) · lap) / N` long: together they make the part, both end trims
  and every lap;
- `N` is the fewest (≥ 2) whose piece fits the longest size at `t` that is wide enough for a piece (`fitsStock`), at most
  `GLUE_MAX_STRIPS` (24); a middle piece must hold two laps (`piece ≥ 2 · lap` when N ≥ 3), else that thickness has no plan.

**The default.** The fewest pieces (fewest joints); a tie goes to the thinner (less to plane). **By price:** fu 558's rule
unchanged: the other thicknesses go in `others`, thinner first, and a strictly cheaper whole purchase replaces the default.
The returned plan has the `GluePlan` shape, so the choice loop and the note splicing take it as they take strips and layers.

**The pieces.** Plain solid boards, never stored: id `${part.id}#glue:${k}`, name `${part.name} piece ${k} of ${N}`,
`grain: 'length'`, the part's material, `T` thick, no features. Exact (inv 18).

**The notes** (in the part's own place):
- `Rail (3/4" × 3" × 180"): scarf from 2 pieces, 3/4" × 3-1/8" × 93-1/2", 1:8 scarfs (6" laps) — no pine stock is 180" long`
- the planing note when `t` reads thicker than `T`, as for strips (`planeText`).

**Refusals** (after `fits no <material> stock — `):
- no thick-enough size is wide enough for a piece: `too long, and too wide to scarf`;
- otherwise (every thickness over the cap, or its pieces too short for two laps): `too long, and it would take more than 24 pieces to scarf`.

**Worked example** (default pine list, unpriced): Rail 3/4" × 3" × 180". At 3/4" (longest 96"): lap 6", N = 2 → (180 + 1 + 6)/2 =
93.5 ≤ 96. At 1-1/2" (144"): N = 2 → 93.5 as well (the lap is the part's). Tie → 3/4". No planing note.

**Rollback.** No schema change; free (the part reads `too long` again).

## Claude's calls, for checking

1. The lap is 8 × the PART's thickness (pieces are planed before scarfing), not the stock's.
2. Pieces carry the glue allowances: `glueLength` once for the whole part (both end trims), `glueWidth` on the width.
3. Default: fewest pieces, then thinner; price as fu 558.
4. A middle piece must hold two laps; short stock that cannot is a `too many` refusal.
5. Copy: `scarf from N pieces, …, 1:8 scarfs (<lap> laps)`, and the two refusals.
