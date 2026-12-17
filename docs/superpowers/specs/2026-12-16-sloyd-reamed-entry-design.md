# Sloyd — a reamed bore entering through an end cut, drawn as its cone (fu 1099 (e))

Date 2026-12-16. The user picked fu 1099 (e) ("1099 (e) reamed bore (Recommended)"). No schema change (70). **Status:** built and
DEPLOYED 2026-12-16 (merge `c681bd64`, `index-B01dTSYN.js`; the user: "Looks right; merge and deploy"); `docs/follow-ups.md` 1099 governs.

## 1. Measured (before)

A 20 × 3 × 3/4 part on edge, a 12° frame miter at its max end, one 3/8" blind row 2" deep in the length face at the miter's
centre station (the aprons/dowelled-miters fixture), `taper: 6`. Reachable: the store takes the taper (`taperRefusal` reads the row
only), `cutEntry` admits the bore (run 0.319"), and it carries no fault.

| Reader | Today |
|---|---|
| Mesh (`holeMesh`, clipped by the bodies) | the cone: radius 0.173" at the cut face narrowing to 0.083" at the bottom. Correct. |
| Plans (`holeDrawingTagged`) | the dispatch excludes an entering reamed bore from `taperedLines`: drawn as the straight 3/8" bore (`squareLines` with the cut mouth). WRONG. |
| Cut-list diagram side views (`diagram.ts`) | the same exclusion: the straight band. WRONG. |
| Viewport rims (`cutHoleRims`) and X-ray void (`holeVoid`) | the mouth ring (radius R at the stored mouth, in the waste) slid along the AXIS onto the cut plane: R across where the cone is ~R − k·run. Off the cone the mesh draws (≈0.017" here). WRONG. |
| Faults | judge the mouth cylinder (`holeEnvelope` drops `taper`); never call `slideToCut`. Unchanged by design. |

## 2. The fix

- **`slideToCut` (holeFaults.ts) slides a REAMED bore's point along its own generator**, the cone's straight line through it,
  so a point on the cone stays on it (as a tilted bore's slide along the bit keeps a point on its cylinder). The generator's
  direction is cone geometry, so it comes from `holes.ts` (`coneGenerator`, beside `radiusAlong`, the reader of the slope). A
  point on the axis (a mouth centre) slides along the bit, as before. A straight bore's two branches are unchanged byte for byte.
  Every reader of `slideToCut` then agrees with the mesh: rims, X-ray void, and the readers below.
- **Plans:** `taperedLines` takes the entry: the mouth is the ring slid onto the cut plane (edge-on, the ONE segment between its
  extreme vertices along the cut plane's in-plane line square to the view); each silhouette runs from where its generator meets
  the cut plane to the bottom. The dispatch's exclusion goes.
- **Diagram side views:** the cone band takes the entry the same way (each silhouette's mouth slid onto the cut plane); the
  exclusion goes.
- **The diagram's FACE view (residue, recorded):** a square entering reamed bore keeps the schematic circle; a tilted one's slid
  ellipse (`slidEllipse`) now takes cone-slid points, but its conjugate-diameter rule is exact only for a cylinder. MEASURED on the
  tilted fixture (`tiltAlong` 0.1, 6°), the largest distance from the true mouth to the drawn ellipse: 0.0195" before (the ring
  slid along the axis at R), 0.0059" after. Schematic; recorded under fu 1099 (e)'s status. **Built as fu 1099 (f), 2026-12-16:**
  every reamed bore whose face-view ring is not a circle (tilted on a face, its mouth and exit; any entering a cut, square
  included) draws the EXACT ellipse through the true ring (`ringEllipse`, `diagram.ts`: a conic least-squares fit, exact since a
  plane section of the cone, seen orthographically, is an ellipse), centred off the axis crossing (`DiagramHole.eh`, `ev`); the
  centre mark stays at the crossing. `slidEllipse` stays for straight tilted entering bores.

## 3. Verification

Unit tests per reader (`reamedEntry.test.ts`: Plans lines on the cone and in no waste, the mouth edge-on only when the CUT plane
is; diagram quad corners on the cut plane and on the cone; rims and void mouth on the cone and on the plane; `holeCutMesh.test.ts`:
every rim vertex on the cut face is a mesh vertex), each mutated red, the two removed exclusions put back included. A straight
entering bore's output is unchanged by construction (its `slideToCut` branches are byte for byte) and pinned by the existing
suites (`holeCutEntry`, `tiltedEntryReaders`, the dowelled-miter identity cases). Browser: the Plans
sheet and the cut list on dev, by the user's eye.
