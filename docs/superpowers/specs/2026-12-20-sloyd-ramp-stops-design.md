# Sloyd — ramp stops for stopped chamfers (design)

Date: 2026-12-20. Follow-up 893 (a hand-cut stop for a stopped chamfer: a ramp, a lamb's tongue), NARROWED to the ramp.
Status: DEPLOYED 2026-12-20 (merge `3cc2e41e`, `index-WbCwIgAj.js`, SCHEMA 78; owed: the look, the copy review fu 1135). Claude's pick under the user's "Choose another feature-sized follow-up and build it"; **every ruling below is
*Claude's call*, recorded with its reason for the user's review** (memory: delegates decisions; record them).

## 1. Purpose

A stopped chamfer (stopped chamfers spec, fu 275) ends in the router's run-out: a 45° bit with a 1/4" bearing swung out of
the cut leaves a conical end (C2). Hand-tool work stops a chamfer with a chisel instead: a flat RAMP that rises from the
chamfer's full width at the stop to nothing at the arris. Sloyd cannot draw, cut-list or plan that today.

## 2. Rulings

- **D1 — A ramp is a chamfer profile's stop kind, stored as `runout: 'ramp'` on the `ProfileCut`; absent is the router's
  run-out** (*Claude's call*). Chamfer only: the ramp is the section scaled down to the arris, which is a convex solid only for
  a convex section (the chamfer's triangle); a roundover's or cove's waste is not convex. Both stopped ends of the run take
  it (one key per profile; a different stop at each end is residue). A lamb's tongue (curved) is residue.
- **D2 — The ramp's shape: beyond each station by x in [0, L], the waste is the chamfer section scaled toward the arris by
  (1 − x/L)**: a tetrahedron (a convex body, inv 48), its one new face the ramp plane from the chamfer face's width at the
  station to the arris at L. **L = 2 × the chamfer's larger leg**, derived, never stored (*Claude's call*: a usual chisel
  ramp, 1/2" for a 1/4" chamfer; a typed ramp length is residue). The station stays where the full section ends, as for the
  router (inv 72's "stations stay"): the ramp lies beyond it, as the run-out does.
- **D3 — Straight sides only.** A ramp on a run that is SWEPT (`isSwept`: it follows a shaped side, or runs onto two sides) is
  an AUTHORING profile fault, `ramp-swept`, decided in `profileFaults` (inv 53's ONE decider): authoring refuses it as an
  added fault; a stored one (a later curve edit) is KEPT and noted, and builds the router's run-out (the swept builder
  `sweep.ts` is untouched). Reason: the swept stops' frames and pieces are a separate machine (b2); teaching it the ramp is
  residue. *Amended (build, measured):* `ramp-swept` is judged only in the authoring judgement (never the straight one nor
  `stopFallsBack`'s phase 1, as C4's `chamfer-full`), so a ramp never changes whether a stop falls back: on a tight arch
  the routed and the ramp stop both fall back (first draft: the ramp's fault blocked the fallback, building the stop swept
  and `too-tight`); a fallen-back ramp stop's view span carries no `ramp`, so it builds the router's run-out, its view
  faults a2's; the stored profile keeps `ramp-swept` for the row (`profilesFinal.test.ts`). A stored swept ramp comes from an import, and
  probably from a resize or stretch that moves a station onto a curve (unmeasured; fu 1134 (f)).
- **D4 — The view carries it: `CurveSpan.ramp` (= L), set ONLY by `profileSpan`** for a chamfer with `runout: 'ramp'`. Every
  reader of a span that applies a run-out branches on it, beside `square`: `runoutPieces` (one convex piece per stop),
  `profileWasteTester`/`profileWasteContains` (the independent oracle), `profileAirTester`, `runoutReach` (= L, so the
  hole and feature-region judges and the run-out allowance read it). A ramp piece's planes carry no `curve`, `runout` or
  section-edge tag: the ramp is a plane cut, so it creases against the chamfer and the part's faces and takes a flat normal
  (no revolved-normal code reads it). `curveValues` appends `,ramp:L`, so geometry keys and cut-list rows split on it.
- **D5 — Identity:** `runout` joins `PROFILE_FIELDS` (the `satisfies` table, inv 40), so `sameProfile`, links, the cut list,
  mirrors (`mirrorProfile` keeps it: the ramp is symmetric) and `unjoin`'s compare all read it.
- **D6 — Schema 78** (*Claude's call*, measured): a v77 build's `validateProfiles` rebuilds a chamfer from its known keys, so it
  KEEPS the chamfer and silently DROPS `runout`: the model shows the router's cone where the user chose a ramp (different
  wood beyond each stop) and a re-save loses the choice. That silent change of what is cut is the refusal gate's harm. The
  step itself changes nothing (absent means the router). Cost: rollback below 78 strands every project saved at 78.
- **D7 — Loader:** `runout` other than `'ramp'`, on a kind other than chamfer, or on a run with no station end, is malformed:
  the profile is DROPPED (the depth-on-the-wrong-kind precedent). **Store:** `addProfiles`/`updateProfile` normalise first
  (`keptRunout`): an edit that makes the run End to end or changes the kind drops the key, so no build writes a malformed one.
  *Amended (fu 1134 (a), schema 80, lamb's tongue spec T7):* `'tongue'` is a second legal value, and an UNKNOWN `runout` string now
  REFUSES the project (content-keyed, `refuseProfile`) instead of dropping the profile; a non-string `runout` is still malformed.
- **D8 — Words** (*Claude's call*, owed to a copy review). *Amended (browser check):* the Plans key (`featureKeys.ts`) reads
  `Chamfer 1/4", stopped, ramped` (it read `, stopped` alone, found on the Plans sheet). The Profiles row gains a `Stops` select, `Routed` | `Ramp`, shown
  for a chamfer whose run is Stopped; the profile line's stop words read `(stopped, ramped)` for a ramp; the fault
  `ramp-swept`: "has ramp stops, which need a straight edge" (refusal: "… a ramp stop needs a straight edge — use Routed
  stops on a shaped edge.").
- **D9 — Generate and Refine:** no `DESIGN_SCHEMA` change (fu 322): the model never authors a ramp. Refine keeps a stored ramp
  only where it keeps the stored profile; a profile the model returns is rebuilt from the wire and comes back Routed (pinned
  by a test either way; recorded).

## 3. Verification

- Unit: the oracle (waste iff (s, t)/(1 − x/L) in the section), pieces sampled against it, reach, the air tester; loader keep
  and drop cases; the store's normalisation; `ramp-swept`; identity split; mirror; schema step; the panel's Stops select.
- Mutations: the scale direction, L, the chamfer-only gate, the reach, the swept fault, the store normalisation.
- Browser (the user's Chrome, dev server): a stopped chamfer on a leg switched Routed → Ramp; edge lines at the ramp (inv 16),
  shading, Plans and part diagram words, the cut list; a curved side's refusal. The look is owed to the user's eye.

## 4. Residue

A lamb's tongue; a typed ramp length; a different stop at each end; ramps on swept runs (b2's machine); Generate/Refine
authoring a ramp.
