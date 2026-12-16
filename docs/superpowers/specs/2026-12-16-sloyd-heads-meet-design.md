# Sloyd: heads that meet, drawn as their true shape (fu 1091)

Date 2026-12-16. Branch `heads-meet-1091`. No schema change, no new words. The user: "go ahead with 1091", then "True shape
everywhere". **Status:** built and DEPLOYED 2026-12-16 (merge `707cc190`, `index-B5pjA7lB.js`; the user checked the sections by eye,
"Sections look right; merge and deploy"); `docs/follow-ups.md` 1091 governs.

## 1. The problem (measured 2026-12-16)

A headed through row with a far-side counterbore (fu 572) whose entry reach + exit reach ≥ the face dimension is kept as
`too-deep` ("the counterbores meet inside the <face>"). The panel refuses an edit that would make the heads meet; such a row
appears only after a resize (a part made thinner). Its void is the UNION of the two heads (the bore has no length). Fixture:
3/4" part, 11/32" bore, 3/8"-deep entry counterbore, 1/2"-deep far counterbore (the overlap runs 1/4" to 3/8" up from the far
face), entered from thickness max.

| Reader | Equal heads (7/8", 7/8") | Entry wider (1", 7/8") | Exit wider (7/8", 1") | Countersink entry (7/8" 82°, far 7/8") |
|---|---|---|---|---|
| `holeRims` (viewport lines) | rings at both inner ends, on a smooth wall (facet lines, inv 16) | the exit's step ring sits in the head's air; the R₂ ring at the entry floor is missing | mirrored | the cone's far ring (r, at 0.444") floats in the exit's air; the crease ring is missing |
| mesh (`grainTiling.ts`) | 96 unmatched edges (a clean row: 0) | 96; the narrow wall runs on into the wide head's air, no step annulus (a gap you can see through) | mirrored | 96 |
| `headedLines` (Plans) | as `holeRims` (fu 577 (1)'s clamp only) | as `holeRims` | as `holeRims` | as `holeRims` |
| part diagram side view | both boxes drawn whole, overlapping | the same | the same | the same |
| floor snaps | entry floor at 3/8" offered (no floor there) | entry floor offered (correct, by luck) | entry floor offered (wrong); the exit floor (correct) withheld | none |
| X-ray void (`holeVoid`) | each head closed: two discs in air | the same | the same | the same |
| section caps (by reading `section.ts`, not measured) | correct: each piece's prism subtracted in turn = the union | correct | correct | correct |

fu 572's spec ruled the mesh's "two walls only" and the void's "each closed" for this case; this round revises that ruling.

## 2. The ONE decider: `headsMeet(h)` (holes.ts, inv 50)

Null unless the hole has an entry head and an exit and its bore has no length (`h.depth − head.reach − exit.reach ≤ HOLE_EPS`,
the test every reader uses today). Otherwise the union's decomposition along the axis, `t` from the entry face (0) to the far
face (`T = h.depth`):

- `at`: the junction. Let `b = max(T − d₂, 0)` (the exit's floor), `c(t)` the entry head's radius at `t` (R₁ for a
  counterbore; a countersink's cone, R₁ to r over its reach).
  - counterbore, R₁ > R₂: `at = min(d₁, T)` (the entry's floor; the exit runs on to it inside the wider head's air);
  - counterbore, R₁ < R₂, or equal: `at = b` (the exit's floor);
  - countersink: `at = b` when `c(b) ≤ R₂`, else where the cone narrows to R₂, `d₁(R₁ − R₂)/(R₁ − r)` (≤ T).
- `near`: the entry head cut to depth `at` (a cone's `tip` becomes `c(at)`), or null when `at ≤ HOLE_EPS`.
- `far`: the exit cut to depth `T − at`, or null when that is ≤ HOLE_EPS.
- `step`: `{ outer, inner, toward: 'entry' | 'exit' }` when the radii at `at` differ by more than HOLE_EPS (a floor annulus,
  facing the wider side's mouth); else null.
- `crease`: true when the radii agree but the near piece is a cone (the cone meets the cylinder at an angle: one ring).
  Two cylinders of one radius: no ring at all (one smooth wall).

The union of `near` and `far` is exactly the union of the stored head and exit (what each loses lies inside the other).
`holePieces` is NOT changed: faults, hulls and every judging reader keep today's pieces. `headsMeet` is for what is drawn
and snapped.

## 3. Readers

- `holeRims`: the mouth ring (of `near`, or of `far` when `near` is null), the far mouth ring (of `far`, or `near`'s clamped
  far ring when `far` is null), the step's two rings at `at`, or the crease ring. Nothing else.
- `headedLines`: the same rings, and each piece's wall silhouettes (cylinder or cone) over its own span. Junction rings carry
  `into` along the axis from the mouth whose side they face (R9: seen into that head, the part's wood does not hide them; a
  crease toward the entry).
- Mesh: `near`'s wall (or cone), `far`'s wall, the step annulus index-aligned between the junction rings facing its mouth;
  the entry face opens on whichever piece reaches `t = 0`, the far face on whichever reaches `T`. Watertight.
- X-ray void: `near` with its mouth cap, `far` with its mouth cap, the step annulus as one cap; no other cap.
- Part diagram (`diagram.ts` boxes, `PartDiagram.tsx`): the head box over `[0, at]`, the exit box over `[at, T]`, the step's
  two short lines at `at` (outer to inner) when there is one; a cone's walls end at `c(at)`.
- Snaps: the step's centre when there is a step (a drawn ring's centre: the hole-centre exception), at `at`; otherwise no
  floor centre. A held floor snap that a resize withdraws is dropped (inv 24; a store test).
- Section: unchanged (§1).
- Part diagram FACE views (added in the build, Claude's call): there is no bore, so a face view's `r` is the union's narrowest
  opening (the step's inner ring, or the one radius) and `headR` that face's mouth ring only when wider. `r` is draw-only (the
  circle; the notes come from the row's text).
- X-ray: `drawsVoid` draws only holes `holeInStock` passes, and a meeting row is out of stock (measured), so `holeVoid`'s union
  is unreachable from the viewport today; it is corrected anyway (the ONE void).

## 4. Claude's calls

- Equal radii draw as one wall: no ring where the heads overlap (there is no edge in the wood).
- The crease ring is `into`-tagged toward the entry (the cone side; from the far side it lies on the wall it grazes).
- `holePieces` unchanged (above); `headsMeet` sits beside it in holes.ts.
- Where the radii agree the mesh's two walls end on ONE ring (the far piece's end): defensive (Float32 positions absorb the
  double's ulp; the mutation survives, recorded in the test).

## 5. Verification

Unit tests for the decider (each case of §2) and for rims, drawings, diagram, snaps, void, and the mesh's watertightness,
each mutation-tested. A browser check on dev in the user's Chrome: unequal heads seen up the exit (no gap, no ring in air),
equal heads (one wall), the countersink case. Record `docs/browser-verification-heads-meet.md`.
