# Stretch along a dovetailed corner's joint line (fu 547, v1: dovetails)

Date: 2026-12-19. Status: BUILT on `stretch-dovetails-547` (stacked on `stretch-rows-546`), not merged. Decisions are Claude's
calls under the user's "use your best judgement" / "Your calls are fine; keep working on follow-ups" (2026-12-19).

## Problem

Stretch refuses any dovetailed part when the stretch runs along the corner's joint line J (`dovetailsAcross`), so a dovetailed
drawer box cannot be made taller. fu 547 names a remedy: re-plan the corner through `cornerPlan.ts` for both mates in lockstep.

## Measured (before designing)

A probe relaxed the refusal for `dim !== d` and stretched four drawers (through, half-blind, lipped, uneven: Front 7 over 6"
sides, `plainMax 1`) along Y to 8" and 4.5": in every case the four corners PARTITION exactly (`expectPartition`), no dovetail
fault, no misfit, with every stored field kept. The layout (`dovetailLayout`) is derived from the part's J span with the stored
count, slope, pin, lap, lip and margins, so a corner whose two mates grow by the same δ re-lays ITSELF: the remedy's re-plan is
not needed (inv 62: `dovetails.ts` decides, `dovetailLayout` lays out; nothing new decides).

The probe also showed that the misfit decider does NOT catch a Front stretched alone (0 misfits), so the lockstep gate cannot be
read off `dovetailMisfits`: it is a rule of its own.

## Rules

- **R1. Along J passes.** In `stretchPart`, a dovetail whose `dim` is not `d` (so `d` is its J: `d` is never the thickness)
  no longer refuses; its entry is kept as stored. A dovetail along `d` is judged as before (its zone on `d` must not cross).
- **R2. Mates in lockstep.** In `stretchPlan`, after the walk: for every grown part and each of its dovetails whose `dim` is
  not the part's stretched dimension, every world part carrying a partner (`dovetailPartners`, followed to its fixed point) must
  be grown too; else refused naming the first part and its mate:
  `<part>'s dovetails meet <mate>, which would not stretch with it — select both, or move the line.` One δ, one line: a grown
  mate's J grows by the same amount at the same world line, and a mate spans the line exactly when its shared span does.
  *Amended after review:* R2 runs AFTER the copies and links post-conditions, so a definition placed twice gets the copies
  sentence (Make Unique), not one naming its own copy as the mate.
- **R3. No new fault.** A grown part whose across-J dovetail gains a fault it did not have (a shrink making the tails too
  narrow for their count) is refused: `<part> would be too narrow for its dovetails — stretch less, or Dovetail the corners
  again with fewer tails.`
- **R4. Count kept.** The stored tail count is kept (the tails widen or narrow with the span) — Claude's call: the count is the
  user's (typed, or accepted from the auto value) and a stretch changes size, not design; Dovetail the corners again re-derives it.

## Non-goals (record-only residue)

- Box joints along J still refuse (`boxJointsAcross`): fingers are stored CUTS laid out for one span (inv 61); re-laying them
  needs the planner (`boxJointPlan` with the set's finger width and phase). A later round.
- Copies and links are unchanged (inv 64: refused, never split).

## Tests

`stretch.test.ts`: the dovetailed drawer heightened 6 → 8 at y 3 (all four grow, partition at every corner, entries equal);
shrunk to 4.5; half-blind, lipped and uneven drawers heightened; the Front alone refused naming Side left (R2); a shrink
making the tails too narrow refused (R3); deepening and widening unchanged. Mutations: R2 off, R3 off, R1's `dim === d` guard.
