# Placed dimensions in Save image (fu 622) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Save image's clean frame shows placed dimensions as on screen: lines from the scene, values painted onto the capture.

**Architecture:** `PlacedDims`' derivation becomes one pure function shared by the viewport and the capture. A pure layout turns
each drawn dimension into a label box in device pixels; `Capture` copies the WebGL canvas into a 2D canvas in the same task as
`gl.render`, paints the boxes, and saves that canvas. No labels → today's path, unchanged.

**Tech Stack:** TypeScript, React, @react-three/fiber, three, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-12-sloyd-dims-in-save-image-design.md`

## Global Constraints

- No schema change; no document, store or autosave change.
- Label look = `.dim-label` (styles.css:1892): `font: 600 12px/1.3 var(--font-num)`, `padding: 1px 5px`, `border: 1px solid
  var(--dim-placed)`, text `var(--dim-placed)`, fill `var(--surface)`, `border-radius: var(--radius)`. Tokens read with
  `tokenColor` (`dimDraw.ts`).
- Positions through `projectorFor` (`projector.ts`, the ONE projector), CSS px × `gl.getPixelRatio()`.
- Text through `formatLength(value, doc.units)` only (inv 52).
- Not in the image: live Sizes, the hover emphasis, anything while exploded (`explode !== 0`), a dimension with an anchor part hidden.
- `npm run build` clean (exports guard: every new export has a production importer; `src/layers.test.ts`).

## Review Focus

- Pixel ratio 2–3 (every real screen here): boxes land at the projected point × ratio, font and padding scaled — layout test with ratio 2.
- A dimension whose midpoint is behind the camera or past the far plane: no box (no mirrored label) — layout test with a null projection.
- Metric projects: the label reads `formatLength(value, 'mm')`'s string — layout test in mm.
- Exploded at the moment of capture: no lines and no labels — Viewport condition plus browser check.
- A dimension on a hidden part: absent from screen and image alike — derivation test.

---

### Task 1: The shared derivation and the label layout (pure)

**Files:**
- Create: `src/viewport/dimLabels.ts`
- Modify: `src/viewport/PlacedDims.tsx` (its `drawn` memo body moves out; the `Drawn` interface moves out)
- Test: `src/viewport/dimLabels.test.ts`

**Interfaces:**
- Produces:
  - `export interface DrawnDim { id: string; seg: [P, P]; legPts: [P, P]; value: number; ticks: [P, P][]; mid: P; leg: boolean }` (today's `Drawn`, `P = [number, number, number]`)
  - `export function placedDimsDrawn(doc: SloydDocument, hiddenIds: readonly string[]): DrawnDim[]` — exactly today's memo body.
  - `export interface LabelBox { text: string; x: number; y: number; w: number; h: number }` — device px, `x`/`y` the top-left.
  - `export function layoutDimLabels(dims: readonly DrawnDim[], units: Units, project: Projector, ratio: number, measure: (text: string) => number): LabelBox[]` — `measure` returns the text's width in DEVICE px at the scaled font.
  - Constants (module-private unless Task 2 needs them): `FONT_PX = 12`, `LINE = 1.3`, `PAD_X = 5`, `PAD_Y = 1`, `BORDER = 1`.

- [ ] **Step 1: Write the failing tests** in `src/viewport/dimLabels.test.ts`:
  - `placedDimsDrawn`: build a document with two parts and two dimensions (use `placedDims.test.ts`' fixture builders, never import a `*Fixture(s).ts` module that registers a suite; copy the smallest builder needed). Assert: both drawn with nothing hidden; with one part's id in `hiddenIds`, the dimension anchored on it is absent and the other kept; a dimension whose anchor part is deleted (detached) is absent.
  - `layoutDimLabels` with `project = (at) => ({ x: at[0] * 10, y: at[1] * 10, depth: 0 })`, `measure = (t) => t.length * 14`, one dim with `mid = [3, 4, 0]`, `value = 2`:
    - ratio 1, units `'in'`: `text === formatLength(2, 'in')`; `w === measure(text) + 12`; `h === 12 * 1.3 + 4`; `x + w / 2 === 30`; `y + h / 2 === 40`.
    - ratio 2: `x + w / 2 === 60`, `y + h / 2 === 80`, `w === measure(text) + 24`, `h === (12 * 1.3 + 4) * 2`.
    - units `'mm'`: `text === formatLength(2, 'mm')`.
    - a projector returning `null`: `[]`.
- [ ] **Step 2: Run** `npx vitest run src/viewport/dimLabels.test.ts` — FAIL (module missing).
- [ ] **Step 3: Implement** `dimLabels.ts` (imports `document` and `units`; `Projector` type from `snapPick.ts`). Move the memo body verbatim; `PlacedDims` calls `placedDimsDrawn(doc, hiddenIds)` inside its `useMemo` (same deps).
- [ ] **Step 4: Run** the test file and `npx vitest run src/viewport src/layers.test.ts src/exports.test.ts` — PASS.
- [ ] **Step 5: Mutate** (each must fail a test, then revert): drop `× ratio` on the position; drop the `- w/2` centring; skip the hidden filter; drop the null check.
- [ ] **Step 6: Commit** `fu 622: placedDimsDrawn and the label layout, pure`.

### Task 2: The clean frame draws the lines and the capture paints the labels

**Files:**
- Modify: `src/viewport/dimLabels.ts` (add the painter)
- Modify: `src/viewport/PlacedDims.tsx` (a `clean` prop)
- Modify: `src/viewport/Viewport.tsx:275-320` (`Capture`) and `:674-675` (the mount)
- Test: `src/viewport/dimLabels.test.ts`

**Interfaces:**
- Consumes: Task 1's `placedDimsDrawn`, `layoutDimLabels`, `LabelBox`.
- Produces: `export function paintDimLabels(ctx: CanvasRenderingContext2D, boxes: readonly LabelBox[], ratio: number): void` — sets `ctx.font = \`600 ${12 * ratio}px ${fontNum}\``, fills each rounded box with `--surface`, strokes it `1 * ratio` wide in `--dim-placed` with radius `parseFloat(--radius) * ratio` (0 if unparsable), and fills the text centred (`textAlign 'center'`, `textBaseline 'middle'`) in `--dim-placed`. Tokens via `tokenColor`; `--font-num` fallback `'monospace'`.

- [ ] **Step 1: Write the failing test**: `paintDimLabels` against a recording fake ctx (an object with `fillText`, `fillRect`/`roundRect`, `stroke`, `fill`, `beginPath` spies and settable `font`, `fillStyle`, `strokeStyle`, `lineWidth`): for one box `{ text: '2"', x: 10, y: 20, w: 40, h: 20 }` at ratio 2, `fillText` is called once with `('2"', 30, 30)` and `lineWidth === 2`; with zero boxes nothing is drawn.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** `paintDimLabels`.
- [ ] **Step 4: `PlacedDims`** takes `clean: boolean`: when clean, no `Html` labels and no hover emphasis (width 1.6, leg 1, as un-hovered). Viewport mounts `{explode === 0 && <PlacedDims clean={clean} />}` (comment updated: the clean frame draws the lines; the capture paints the values).
- [ ] **Step 5: `Capture`** — after `gl.render(scene, camera)`, read `useStore.getState()`; if `explode === 0`, `boxes = layoutDimLabels(placedDimsDrawn(doc, hiddenIds), doc.units, projectorFor(camera, size.width, size.height), gl.getPixelRatio(), measure)`, where `measure` sets the 2D context's font first and returns `measureText(t).width`. If `boxes.length > 0`: a 2D canvas of `gl.domElement.width × height`, `drawImage(gl.domElement, 0, 0)`, `paintDimLabels`, then `toBlob(finish, 'image/png')` on that canvas — all in the same task as the render. Otherwise today's `gl.domElement.toBlob`. A missing 2D context falls back to today's path. Keep the try/catch → `finish(null)`.
- [ ] **Step 6: Run** `npx vitest run src/viewport` then `npm run build` — PASS, clean.
- [ ] **Step 7: Mutate**: drop the `explode === 0` gate (the browser check covers it; note if no unit test can), paint before `drawImage` (by eye), `lineWidth` not scaled (test fails).
- [ ] **Step 8: Commit** `fu 622: Save image paints placed dimensions' values`.

### Task 3: Docs and the browser check

- [ ] `docs/module-map.md`: `dimLabels.ts` (the shared derivation, layout, painter) and the `→ units` edge list gains it; `PlacedDims.tsx`'s entry and the Save image entry updated. The placed-dimensions spec's Amended ruling 9 gets a pointer to this spec.
- [ ] Full `npm test` and `npm run build`.
- [ ] Browser check in the user's Chrome (dev server), recorded in `docs/browser-verification-dims-in-save-image.md`: per the spec's Verification.
- [ ] `docs/follow-ups.md` fu 622 Status (in its entry), residue (a "leave dimensions out" option), copy: none new.
