# Sloyd — placed dimensions in Save image (fu 622)

**Date:** 2026-12-12 · **Status:** approved by the user 2026-12-12 ("yes, approved — go ahead"). A small change: no schema change.

## Intent

Save image's clean frame leaves placed dimensions out: their values are drei `Html` labels (DOM over the canvas), which
`toBlob` on the WebGL canvas never captures, so the placed-dimensions round left the whole dimension out rather than save a line
with no number (placed-dimensions spec, Amended ruling 9). A saved image should carry the dimensions the screen shows.

**Goals:** a Save image of a project with placed dimensions shows each one as on screen: segment, ticks, dashed leg and its value
in a label box. **Non-goals:** live Sizes (selection chrome, stays out); the hover emphasis (chrome); dimensions in Plans (already
there); a "leave dimensions out" option (Claude's call: not now; a follow-up if missed). **Anti-goals:** a line in the image
without its number; the image and the screen disagreeing on which dimensions show; any change to how the viewport draws them.

## Approaches

1. **Paint the labels onto the capture (picked).** After the clean render, copy the WebGL canvas into a 2D canvas, paint each
   label (text, box, border) at its projected position scaled by the pixel ratio, and save that. No dependency; the look matches.
2. Text as 3D objects (sprites / SDF text): world-sized, a different look, a font pipeline. Rejected.
3. Rasterising the DOM (html-to-image): a dependency, unreliable over WebGL. Rejected.

## Design

- **One derivation.** `PlacedDims`' `drawn` memo body becomes a pure function (e.g. `placedDimsDrawn(doc, hiddenIds)` in
  `viewport/` or `document/placedDims.ts` per the module map's homes), read by both `PlacedDims` and the capture. The same skips
  apply: detached, value null, an anchor's part hidden.
- **When.** The clean frame draws `PlacedDims` (lines, without hover emphasis and without `Html` labels) under the same condition
  the screen uses (`explode === 0`), and the capture paints their labels. Exploded: none, as on screen.
- **Label layout (pure, unit-tested).** For each drawn dimension: project `mid` with the ONE projector (`projectorFor`), skip a
  null projection (off camera), multiply by the renderer's pixel ratio; the text is `formatLength(value, units)`; the box is the
  measured text plus the CSS's padding (1px × 5px) and 1px border, centred on the point (drei's `center`).
- **Paint.** Colours from the CSS tokens (`--dim-placed` for text and border, `--surface` for the fill, `tokenColor` as
  `dimDraw.ts` does), font `600 12px` in `--font-num` scaled by the pixel ratio, corner radius `--radius`. The 2D canvas is the
  WebGL canvas's size; `drawImage` the WebGL canvas first, in the same task as `gl.render` (the drawing buffer is not preserved).
  With no labels to paint the capture stays as today (the WebGL canvas's `toBlob`).
- **Draw order:** labels over everything (on screen they are DOM over the canvas).

## Left to the builder

Where the pure functions live (module map's homes; the `→ units` edge rule: the module producing the label string imports `units`);
the exact shape of the paint helper; the `exports` and `layers` guards.

## Verification

Unit tests for the derivation (shared skips) and the layout (projection, pixel ratio, centring, off-camera skip), each mutated.
Browser (the user's Chrome, dev server): a project with placed dimensions (one with a leg, one with a hidden anchor part), Save
image in perspective and an ortho view: the labels sit where the screen shows them, look the same, and the hidden one is absent;
exploded, none; a project without dimensions saves as before.
