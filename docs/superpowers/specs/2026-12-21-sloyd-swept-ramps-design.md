# Sloyd — ramp and lamb's tongue stops on swept runs (fu 1134 (b))

Date: 2026-12-21. Status: BUILT on branch `swept-ramps-1134b`, not merged, not deployed. Claude's pick under "Choose another
feature-sized follow-up and build it"; every ruling (S1–S8) is Claude's call under the user's standing "use your best
judgement", recorded with its reason.

## 1. The problem

A stopped chamfer's `Stops` may be `Ramp` (fu 893) or `Lamb's tongue` (fu 1134 (a)) only on a STRAIGHT one-side run. On a
swept run (a stopped chamfer following a shaped side, or running round a corner from one side to another), the ramp is the
authoring fault `ramp-swept` / `tongue-swept` and the stop builds the router's run-out. A chamfer stopped on two sides of
a table top's corner, or on the straight part of an arched apron, cannot have hand-cut stops.

## 2. Rulings

- **S1. Where a ramp may stand.** A ramp or tongue builds at every b2 STOP (a user's Start or Stop on a swept path) whose
  MODEL chord (Q12, the outline chord the stop lies on) is STRAIGHT, on the judged path and on the built path (Q13's zone may
  move a stop to the next vertex inward, onto another chord). A stop on an ARC chord keeps the fault, with new words (S7).
  *Why straight only:* a hand-cut ramp is a flat paring; on a curved edge a flat ramp along the chord either leaves the
  arris (convex edge) or ends in a pocket short of it (concave edge, about L²/2R deep: 0.04" for a 1/2" ramp on a 3" radius).
  Neither is what a woodworker cuts there, and a ramp that follows the curve is not convex per slab (inv 48). Residue S8.
- **S2. B1 stations keep the router.** A swept run's B1 `station` end (a THROUGH end that rounds a corner arc, stopping at
  its far tangent point) is not a user's stop; it keeps a2's run-out, as a through end on a straight run has no ramp.
- **S3. The geometry** (`runout.ts` `stopRampPieces`): fu 893's ramp and 1134 (a)'s tongue slabs, written in the stop's
  frame instead of a2's: x = F·(q − at) past the stop, s = N·(q − at) in from the chord, t the depth. The same convex pieces
  (a tetrahedron per section piece, or the tongue's slabs), the same `stopScale`, the same flat ramp faces and named tongue
  faces. On a straight one-side run the two forms agree (pinned).
- **S4. The probes.** `sweptAirTester`: past a ramped stop the air is the ramp's (`inRamp` in the frame); the band's
  rounded end cap past that stop is NOT air (the router's cutter covered it, a ramp does not). The conservative footprint
  tests (`sweptWasteMeets`, `sweptWasteMeetsBox`) run each stop's line out by max(BEARING + reach, L).
- **S5. Shading.** `stopRunoutNormals` takes the stop's ramp: a tongue's named faces read the true surface's normal in the
  frame (T4's formula with x, s from the frame); a ramp's faces are plain cuts (flat), as on a straight run.
- **S6. A fallen-back stop keeps the router (fu 893 D3 unchanged).** A swept-shaped stop that falls back to straight (Q10)
  builds the router's run-out, never a ramp. *Why:* the first draft built the ramp there (a straight build, where a ramp is
  exact), but `profilesFinal.test.ts`' D3 pin showed the fallen-back row still carries the swept judgement's
  `ramp-swept` (its stop on an arc): it would have built a ramp while saying it needs a straight edge. fu 1134 (f) stays.
- **S7. Words** (owed to a copy review, fu 1145): a two-side run's bench line ends `(stopped, ramped)` / `(stopped, lamb's
  tongue)` as a one-side run's does (it said `(stopped)` whatever the stops); a swept key `, stopped, ramped` /
  `, stopped, lamb's tongue` (it said `, stopped`). The fault: `has a ramp stop on a curve, which needs a straight edge`
  (tongue: `has a lamb's tongue stop on a curve, …`); the row's refusal `A ramp stop needs a straight edge — use Routed stops
  where a stop falls on a curve.` (tongue alike); the curve edit's `<Name> has a ramp stop on a curve, which needs a straight
  edge — set its Stops to Routed first.`
- **S8. No schema change.** The stored form is unchanged (`runout` on a chamfer with a station end, D7). An older build reads a
  swept ramp as today: the fault, and the router's run-out; the stored ramp survives its round trip. A bump exists for the
  refusal gate; nothing here is misread silently, so none.

## 3. Non-goals (fu 1144)

(a) A ramp or tongue that follows a curved edge. (b) A ramp at a B1 station. (c) A fallen-back swept stop's ramp (1134 (f), S6).
Not here either: a typed ramp length (1134 (c)), a different stop at each end (1134 (d)).
