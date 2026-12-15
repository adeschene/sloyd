# Sloyd — plugs as cut-list pieces (fu 573)

**Date:** 2026-12-15. **Follow-up:** 573 (counterbores spec non-goal). **Status:** approved 2026-12-15 ("Design and wording approved, build it yourself"; decisions A–D and the clearing rule as recommended); built on `plugs-573`.

## 1. Why this one

The point follow-ups are closed (1082 stays record-only). Of the open hole features, 573 is the common shop case: a screw
counterbored and plugged. The Counterbored screw preset already says it "takes a 3/8" plug", but nothing in Sloyd counts
the plugs or lists them. Pegs (fu 1057) are the template: derived pieces in their own cut-list block, never stored.

## 2. What the person does

A counterbore row gets one more control under its head fields: a **Plugged** checkbox. It is stored on the row as
`plug: true`, legal only on a counterbore (countersinks and headless rows: the loader drops a stray key, the store refuses
it). **SCHEMA 64:** the loader rebuilds a row from the keys it knows, so an older build would silently drop `plug` on its next
save. Rolling back past this round strands projects saved at 64: export first.

**Decision A (preset):** the Counterbored screw preset turns Plugged on, since its own text says it takes a plug.
Recommended: yes.

## 3. The pieces

`plugs.ts`, ONE home, nothing counted is stored (inv 55's spirit): one plug per hole of every plugged counterbore row (hidden
parts and every Definition copy count, as pegs):
- diameter: the counterbore's `headDiameter` (a plug cutter of that size);
- length: `ceilToGrid(headDepth + 1/8")` (it stands proud, then is trimmed flush);
- wood: the part's own.

**Decision B (wood):** v1 takes the part's wood. A picked plug wood (contrasting walnut plugs in maple, as fu 1067 did for
pegs) is the first follow-up. Recommended: the part's wood now.

## 4. Where they show

- **Cut list:** a numbered `Plugs` block after Pegs, rows collapsed by blank and wood.
- **Bench line:** the counterbore text gains `, plugged`.
- **Buying:** NOT packed. Plugs are cut from offcuts of any stock thicker than the plug, and two dozen ⅜" plugs take about
  4 square inches. **Decision C:** recommended as described; packing them as pegs are is the alternative.
- **Weight:** unchanged (holes are ignored in weight already, inv 63).
- **Drawing:** v1 draws the counterbore OPEN as today, in the viewport, X-ray, section, Plans and the part diagram.
  **Decision D:** drawing the plug flush (the finished face showing a circle, the head filled) touches every hole reader. It
  is recorded as the second follow-up. Recommended: the open counterbore in v1.
- **Generate and Refine:** unchanged. A part with a head is kept as stored by Refine (`hasHeads`), so its plugs ride with it.

## 5. Words (for your approval)

- The Properties checkbox: `Plugged`.
- The bench line: `3/8" counterbore × 3/8" deep, plugged`.
- The block heading: `Plugs`.
- A Plugs row: `12 × 3/8" dia × 1/2" long, Walnut, cut with a 3/8" plug cutter; glue in with the grain matched, trim flush`.
- The store's refusal (a plug on anything but a counterbore): `Only a counterbore takes a plug.`

## 6. Tests and checks

- **Unit:**
  - the loader keeps `plug` on a counterbore and drops it elsewhere, plus the v63→v64 step;
  - the store refuses a plug on a countersink or a headless row, and clears it when the head is removed or changed to a
    countersink;
  - `plugsOf`: counts, sizes, grid rounding, Definition copies;
  - the Plugs block's numbering after Pegs;
  - the bench line;
  - the Properties checkbox.
- **Mutation:** every new test.
- **Browser (dev):** a plugged screw row; the Plugs block and the bench line.

## 7. Not in scope

A plug in a countersink (tapered plugs), a picked plug wood (B), a drawn plug (D), plugs in Buying (C), and the design
form learning `plug`.
