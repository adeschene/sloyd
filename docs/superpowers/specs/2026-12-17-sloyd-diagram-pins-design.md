# Sloyd — drawbore pin bores on the part diagram (fu 1105) — design

Short design (small change). Approved by the user 2026-12-17 ("Design approved, write it up and build it").

## 1. Intent

A drawbore pin's bore is bored at the bench, but no part diagram shows it: the cut-list part diagram draws holes only from
`board.holes`, and a pin bore (`tenonPinHoles`, `mortisePinHoles`, gathered by `pinHoles` in `drawbore.ts`) rides
`partGeometry().holes` only (inv 50, inv 67). The bench line names the pin; the diagram should show where it goes.

## 2. Goals, non-goals, anti-goals

- Goal: every drawn pin bore (`pinHoles(stored)`) appears on its part's diagram exactly as a hole row's bore does: a circle
  (or ellipse) down its axis, a depth box across it.
- Goal (the user's ruling, "Open its view (Recommended)"): a pin OPENS the view of the face its bit enters, as a hole row
  opens its entry view. A mortise pin enters from a face other than the mortise's mouth, usually not otherwise shown.
- Non-goal: no notes, no new words, no labels (the bench line already names the pin); no schema change.
- Anti-goal: a pin must never become a `board.holes` row or reach a fault reader (`drawbore.ts`' rule).
- Anti-goal: a part with no drawn pin gets a byte-identical diagram (no `pinHoles` call, no new keys, same view order).

## 3. Approaches

- **A (chosen): feed `pinHoles(stored)` into `buildDiagrams`' existing hole drawing** as extra instances keyed `pin:<id>`,
  with the hole row's view rule. Reuses every circle, ellipse and depth-box path; no new geometry.
- B: draw pins inside the rect-tenon and mortise lines. Duplicates bore geometry, and misses the mortise pin's entry face
  (the mortise only opens its mouth's view). Rejected.
- C: synthesize `HoleRow`s for pins. Violates the never-a-row rule and would attach hole notes. Rejected.

## 4. Design

- Gate: only when the stored part has a pinned rect tenon (`rectTenons` with `pinDiameter`) or a pinned mortise
  (`pinDiameter`), call `pinHoles(stored)`; otherwise nothing changes.
- View opening: after the hole rows' and mortises' entry views, each pin opens `${h.axis}|${h.dir > 0 ? 'min' : 'max'}` (its
  entry face; tenon: thickness from its min cheek; mortise: its `pinFrom`). (Amended in the build: `buildDiagrams` sorts its
  views by face, then min before max, at the end, so a new view takes its sorted place; no existing view moves relative to
  another.)
- Drawing: the entry view gets the circle; a THROUGH pin's exit view gets its circle when that view exists; every other view
  gets the depth box, as `buildDiagrams` draws a hole row's. A stopped mortise pin draws its blind box. A pair is two
  instances (index 0, 1). Only what `pinHoles` returns is drawn (clean pins on built tenons), so no new decider.
- Keys: `row: 'pin:<feature id>'`, `index` the bore's. No hole note: the notes pass reads `board.holes` only (amended in the
  build: a guard against marking pins was dead, its mutation survived, and was removed). A view a pin opens still carries the
  note of any hole ROW whose depth box it draws (a row's own rule).
- No cam mate, head, point, taper or tilt applies to a drawn pin (a tilted mortise pin is a `mortisePinFaults` fault and is
  not drawn); the plain-bore branches are the ones taken.

## 5. Left to the builder

The exact place in `buildDiagrams` the pins join the instance loops; names of any helper; test file layout
(`src/document/diagramPins.test.ts` suggested). Browser verification on the dev server in the user's Chrome, recorded in
`docs/browser-verification-diagram-pins.md`.
