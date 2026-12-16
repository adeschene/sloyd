# Sloyd — glue seams as snap points and tape targets (fu 1075)

Date 2026-12-16. The user picked fu 1075 from Claude's list ("1075 seams as snap points (Recommended)"). No schema change (70);
every call below is Claude's (the user delegates design calls; recorded here with the reason). **Status:** built and DEPLOYED
2026-12-16 (merge `afea6ce5`, `index-CQJQ4mhN.js`; the user: "Looks right; merge and deploy"); `docs/follow-ups.md` 1075 governs.

## 1. Measured (before)

A stored glue-up's seams (`glueSeams`, fu 562) are drawn on the part and on Plans but offer no snap point: Move cannot grab or
land on one and Tape cannot measure to one (e.g. a strip's width, a hole's distance from a seam).

## 2. The design

1. **Home: `capSnaps.ts`' `sectionSnapPointsFor`**, the ONE reader Move, Tape and the store's held-point survival take (invs 24,
   51). Seam points join its result with a section on or off. Not `snapPointsFor` itself: `glueSeams` reaches `snapPoints.ts` through
   `section.ts`, so that import would add a module cycle where the snap lattice is built; `capSnaps.ts` already sits above both.
   (Plans' placed-dimension anchors, inv 65, do not read seam points in v1.)
2. **Which points, per seam plane** (part-local, the plane `across = u` that `glueSeams` slices):
   - a **corner** where one of the part's DRAWN SHARP lines (`partGeometry().edges`, and a mortise's drawn edges, as the cap
     snaps take them) crosses the plane, kept only on the seam and at a TURN of it (two incident seam segments not parallel), so a
     bore's or an arc's facets offer nothing (inv 16's rule, as the cap snaps);
   - a **corner** at an OPEN end of the seam (one incident segment): where the seam is clipped to the core at an end band
     (inv 54), on the band's glue line;
   - an **edge-mid** at the middle of every straight run of the seam whose two ends are both offered (the seam's middle on a
     face, the middle of an end face's seam line).
   Not offered (v1): where a seam meets a bore rim or runs down a bore wall (a rim is not a sharp line; facets).
3. **Kinds:** the existing `corner` and `edge-mid` (marker colours unchanged); owner the part. A point equal to one already offered
   (the lattice, a feature, a cap point) is not repeated: a seam at the part's middle adds nothing.
4. **World:** `toWorld` (the lean included, so a leaning part's seams snap where they are drawn). Cached part-locally on the
   frozen seam array (`glueSeams`' cache keys on the geometry, the strip count and the core), so a move recomputes only the map.
5. **Held points (inv 24):** the store already judges a held point against `sectionSnapPointsFor`, so a held seam point is
   dropped when its seam moves (a strip count or band change) and survives a section change.

## 3. Non-goals (recorded in fu 1075)

- Seam points on Plans' placed dimensions (`resolveAnchor`, inv 65).
- Where a seam meets a bore rim, a bore wall's seam lines.
- A distinct marker colour for a seam point.

## 4. Verification

Unit (`seamSnaps.test.ts`, each mutated red): a plain top's two off-centre seams add 8 points each, the middle seam none (all
lattice); a turned part's world positions from hand-derived local points; end bands give open-end corners and no end-face
line; a face hole adds nothing at its rim; the points survive a section on; a non-glued part adds nothing. Store: a held seam
point is dropped when the strip count changes. Browser on dev in the user's Chrome (`docs/browser-verification-seam-snaps.md`).
