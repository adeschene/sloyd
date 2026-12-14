# End-grain parts by the piece: single blocks and the two-glue-up method (fu 561, fu 274) — design

Short design. Date 2026-12-14. Builds on the glue-ups spec (strips) and fu 558–560 (price, lamination, scarfs).

## Intent

In by-the-piece Buying an end-grain part (`grain: 'thickness'`) is refused today:
`Board (1-1/2" × 12" × 16") has end grain — not priced as pine stock`. A woodworker makes a small one from one board
(a block crosscut from it, grain up) and a large one, a cutting board, in two glue-ups: a long-grain panel, crosscut into
strips, the strips turned end grain up and glued side by side. Buying should buy that wood and say how. Board-foot Buying
prices volume and is untouched.

**Goals:** a single block where one board holds it (closes fu 274); otherwise the two-glue-up method (fu 561).
**Non-goals:** patterns (checkerboards, offsets); a mixed-species panel; choosing the panel's thickness by price (recorded);
anything stored; the cut list, Plans, Labels, viewport. **Anti-goal:** any long-grain part changing (only end-grain parts were
refused, so nothing else moves).

## Approaches

- A, the two-glue-up method only. B, **A plus single blocks (the user's pick)**.

## The design

Notation: `T` the part's thickness (its grain axis, the board's height); its face `length × width`; `E = 1/4"`
(`END_GRAIN_ALLOWANCE`, a constant: flattening both end-grain faces); the project's glue allowances and kerf.

**1. A single block.** The block becomes a long-grain stand-in part `{ thickness: min(face), width: max(face), length: T + E,
grain: 'length' }` (the shorter face side on the stock's thickness), id `${part.id}#glue:1`, name `${part.name} block`. If the
existing placement finds it a board (`thick.find(…fitsIn…)`, i.e. not `too thick`, `too wide` or `too long`), it is placed there
like any part, with today's planing note for it (`Mallet head block: plane 3-1/2" stock to 3"` from a 4x4), after the note
`Mallet head (5" × 3" × 3"): end grain — cut one block 3" × 3" × 5-1/4" across a board, grain up`. Its reason being anything
else, go to 2.

**2. The two-glue-up method.** The panel's width runs along the LONGER face side `F` (fewer crosscut strips), the strips
stack along the shorter `S`. The panel's thickness is a listed thickness `t`:
- strips: `N = ⌈(S + glueWidth) / t⌉` (each strip, turned up, adds `t`; the glue width allowance trues the edges after the
  second glue-up), each `T + E` wide;
- the panel: `F + glueWidth` wide, `t` thick, `N·(T + E) + (N − 1)·kerf + glueLength` long; when that is longer than every
  size at `t`, it is split into the fewest `K` equal panels (`⌈N/K⌉` strips each, the last fewer is fine: each panel is sized
  for `⌈N/K⌉`) that fit, at most `GLUE_MAX_STRIPS`.
- **Which `t` (Claude's call):** the thickest listed thickness no thicker than a strip's width `T + E` (blocks about as wide
  as the board is tall), else the thinnest; only thicknesses where the panel can be bought (it fits a board, or the existing
  strip glue-up takes it) count.
- Each panel is a long-grain stand-in part (`${part.id}#glue:p${k}`, `${part.name} panel ${k} of ${K}`, or `${part.name} panel`
  when K = 1, `grain: 'length'`, no features) placed by the EXISTING flow, so a panel too wide for every board is itself glued
  from strips (with fu 558's price choice for those strips), exactly as a long-grain part. Panels are never scarfed or
  laminated (they are sized to fit).
- The note: `Board (1-1/2" × 12" × 16"): end grain — glue a long-grain panel 1-1/2" × 16-1/8" × 17-3/4", crosscut 9 strips
  1-3/4" wide, turn them end grain up and glue them side by side`; with K > 1, `glue 2 long-grain panels …, crosscut 9 strips`.
  The panel's own notes (strips, planing) follow it.

**Refusal.** When no thickness gives a panel that can be bought: `Board (…) fits no pine stock — end grain, and no panel can
be glued up for it` (end grain stays refused in its one note today otherwise unchanged).

**Worked example** (default pine; 3/4", 1-1/2", 3-1/2"): Board 1-1/2" × 12" × 16", kerf 1/8. Single block: min face 12" thicker
than every stock → no. Panel: strip width 1-3/4"; thickest ≤ 1-3/4" is 1-1/2": N = ⌈12.125 / 1.5⌉ = 9; panel 16-1/8" wide,
9 × 1.75 + 8 × 0.125 + 1 = 17-3/4" long; wider than every 2× (11-1/4") → the existing glue-up: 2 strips 8-3/16" × 18-3/4".

**Rollback.** No schema change; free (end-grain parts refused again).

## Claude's calls, for checking

1. `END_GRAIN_ALLOWANCE` 1/4" on the height, a constant.
2. The panel's thickness: the thickest listed ≤ `T + 1/4"` (about-cube blocks), not by price.
3. The panel's width along the longer face side.
4. A too-long panel splits into equal panels rather than being scarfed.
5. Copy: the block and panel notes and the refusal above.
