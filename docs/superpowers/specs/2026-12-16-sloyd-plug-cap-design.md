# Sloyd — a plug's section cap in the plug's own wood (fu 1100 (a))

Date 2026-12-16. The user picked fu 1100 (a) from Claude's list ("1100 (a) plug section cap (Recommended)"). No schema change (70);
rollback free. No new words (no copy review). Every call below is Claude's. Supersedes fu 1085's spec non-goal "a section cap
in the plug's own colour". **Status:** built and DEPLOYED 2026-12-16 (merge `92e7b951`, `index-CpUrlVEd.js`; the glue line added on the user's eye, then "merge and deploy"); the Plans half (h) DEPLOYED 2026-12-16 (merge `0ce2fc23`, `index-DNwM8hJJ.js`); `docs/follow-ups.md` 1100 governs.

## 1. Measured (before)

Since fu 1085 a plugged counterbore is solid in the section cap (`boredPieces` → `openPieces`), so the cap over a plug is the
part's own wood in the part's one flat colour, even when the row picks a contrasting `plugMaterial` (walnut in maple). The plug's
FACE (`plugFacesMesh`) is drawn in the picked wood; cut through, the plug vanishes into the part.

## 2. The design

1. **`SectionCap` gains an optional `plugs?: { material: string; pieces: V3[][] }[]`** (`section.ts`): the parts of the cap that
   lie inside a plug whose wood is NOT the part's own, grouped by that wood. The key is ABSENT when there are none, so every
   document without such a plug gets byte for byte today's cap. `pieces` and `outline` are unchanged in every case (the plug
   stays inside the cap's area): Plans (`drawing.ts`), cap snaps (`capSnaps.ts`), `localCapPieces` and the glue seams read
   exactly what they read today. The plug's edge is not in `outline` (an outline corner would be a new cap snap point, inv 51);
   it is `plugLines` (item 5).
2. **Which plugs:** exactly `plugFacesMesh`'s — `pluggedEnds` (inv 50's ONE decider: a faulted hole draws open), the piece by
   `pieceRole` (`'head'`, `'exit'`), the wood `row.plugMaterial ?? board.material`; a plug in the part's own wood joins no group
   (its cap is the part's colour already, as today).
3. **How:** after every bore, mortise, slot and kerf is subtracted, each final cap piece is split by each such plug piece's
   `holePrism`: inside = the piece clipped by every plane. So a void crossing the plug (another bore) stays out of it. Flat path:
   board-local, cached with the cap (`LOCAL_CAPS`, frozen); leaning path: board-local before `toPivot`, then wound as the pieces
   are. `sectionCaps` maps every plug point into new world arrays (no cached point leaves the module). Gated on `hasPlugs`.
4. **Viewport (`BoardMesh.tsx`):** each group is filled (`capFill`) OVER the unchanged cap fill, coplanar, pulled one step further
   forward (`polygonOffset` −2/−2 against the cap's −1/−1), colour `catalog.color(wood) × CAP_DARKEN`, the cap's handlers,
   `PART_MESH_DATA`, emissive and shadow side. Not drawn on a FADED part (one faded colour throughout, as the plug's face; two
   coplanar transparent layers would darken the plug).
5. **The glue line (added after the user's eye, 2026-12-16: "no way to see the same-colour plugs when sectioned"):**
   `SectionCap.plugLines?: [V3, V3][]`, the outline round EVERY plug's part of the cap, the part's own wood included:
   `unionOutline` over that plug's split pieces (so a void crossing the plug is gone round), per plug. Absent when the plane
   meets no plug. It reads no material, so `capKey` is not widened for it. BoardMesh draws it with the cap's outline (the same
   `lineSegments`, lift and colour, faded or not); never in `outline`, so `capSnaps` reads nothing new.

## 3. Non-goals (recorded in fu 1100)

- Plans: ~~the hatched section draws no plug edge~~ (built as fu 1100 (h), 2026-12-16, the user's pick: `drawView`'s
  `CapDrawing.plugLines`, `SectionBlock` draws it at a part edge's weight, 1.5, between the visible lines and the cap outline)
  ~~and no second hatch~~ (built as fu 1100 (j), 2026-12-16, the user's pick: `SectionCap.plugPieces`, every plug's part of
  the cap, projected as `CapDrawing.plugPolys`; `SectionBlock` lays paper over the part's hatch there, then the plug's own,
  `plugHatches`: the part's hatch at the other angle (45°/135°, same spacing), or the other spacing at that angle where a cap
  touching the plug's glue line already uses it; Claude's calls).
- ~~An outline at the plug's edge in the viewport cap.~~ Built as `plugLines` (§2.5), drawn only.

## 4. Verification

Unit (`plugDrawn.test.ts`, each mutated red): an axial plane's plug area = the head's rectangle and `pieces`/`outline` unchanged;
a cross plane within the head depth; exit, both, wood grouping; absent for unplugged, unpicked (or the part's own wood) and
faulted rows; leaning part; a `plugMaterial` change on the same id; a mutated returned piece does not leak. Browser on dev in the
user's Chrome (`docs/browser-verification-plug-cap.md`), on a duplicate of `fu 1085 plugs drawn check`; the colour is the user's eye.
