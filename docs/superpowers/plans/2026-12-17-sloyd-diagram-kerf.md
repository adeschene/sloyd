# A wedged round tenon's kerf on the part diagram — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The cut-list part diagram draws a wedged round tenon's kerf: two solid chords on its end view, and a dashed outline down to the kerf bottom on every side view.

**Architecture:** `src/document/diagram.ts` computes the polylines per view, in board inches, on `DiagramTenon.kerf`. `src/panels/PartDiagram.tsx` maps them through the view's X/Y and strokes them. No schema, no text.

**Tech Stack:** TypeScript, React, Vitest (+ Testing Library for the panel).

**Spec:** `docs/superpowers/specs/2026-12-17-sloyd-diagram-kerf-design.md` (approved 2026-12-17). Read §4 first: every formula below is from it.

## Global Constraints

- The direction is read ONLY through `kerfTheta(t)` (`roundTenons.ts`, inv 58). The normal is `n = (cos θ, sin θ)` and the in-plane direction `k = (−sin θ, cos θ)`, both in (width, thickness).
- Half-width `w = wedgeKerf / 2`. With `u = +1` (max end) or `−1` (min end), the kerf bottom is `xb = shoulderAt(b, t) + u·(length − wedgeDepth)`, and the radius at a station is `ρ(x) = D/2 − tenonSlope(t)·|x − shoulder|`.
- Reach: `m(ρ) = ρ` when `ρ·|n·l| ≤ w`, else `m(ρ) = w·|n·l| + √(ρ² − w²)·|k·l|`. Here `l` is the side view's `vertical` dimension as a unit vector in (width, thickness).
- A kerf exists only on a BUILT tenon (`builtTenons`) with `wedges`, `wedgeDepth`, `wedgeKerf` and `wedgeSpread` all present (the `roundKerf` guard). Otherwise there is NO `kerf` key, and every other diagram stays byte for byte as it is (`diagramIdentity.test.ts`, every `toEqual` in `diagram.test.ts`).
- `KERF_EDGE_POINTS = 16` sample stations per edge on a TAPERED tenon. A straight tenon's edge is two points.
- End view: solid, class `cutlist-diagram-tenon`. Side view: dashed, new class `cutlist-diagram-kerf` (`stroke-dasharray: 3 2`, like `.cutlist-diagram-hole-side`).
- No new export unless a production module imports it (`src/exports.test.ts`). `panels` computes no geometry.

## Review Focus

1. A min-end tenon: the kerf runs from `xb` toward 0, not toward L. Pinned in Task 1, test "a min-end tenon".
2. A turned kerf whose `n·l` is small but nonzero: it falls in the `m = ρ` branch, not a NaN or a slot. Pinned in Task 1, test "the m = ρ branch".
3. A compound-ish mitered end, where the extreme point's DEPTH coordinate decides the stop: pinned in Task 2, test "the extreme point's depth".
4. An edge whose miter passes the kerf bottom draws nothing, and no polyline runs backward. Pinned in Task 2, test "an edge that does not reach".
5. The vUp flip on a min end view or side view: the panel maps the kerf exactly as it maps the tenon's own lines. Pinned in Task 3, test "min end".

---

### Task 1: the kerf on end views and square-ended side views

**Files:**
- Modify: `src/document/diagram.ts` (`DiagramTenon`, about line 273; the tenon block, about line 948)
- Create: `src/document/diagramKerf.test.ts`

**Interfaces:**
- Consumes: `kerfTheta`, `shoulderAt`, `tenonSlope`, `builtTenons` from `./roundTenons`.
- Produces: `DiagramTenon.kerf?: [number, number][][]`, polylines in the view's (h, v) board inches. The order is fixed:
  - END view: `[chord at n·q = −w, chord at n·q = +w]`. Each chord runs from t = −s to t = +s along k, with `s = √(R² − w²)` and `R = ρ(xb)`. A point is `(W/2, T/2) + (±w)·n + t·k`, with h the width component and v the thickness component.
  - SIDE view: `[bottom, low edge, high edge]`.
    - `bottom` = `[[xb, V/2 − m(ρ(xb))], [xb, V/2 + m(ρ(xb))]]`.
    - `low edge` runs from `xb` to the stop, at `v = V/2 − m(ρ(x))`. `high edge` is the same at `V/2 + m(ρ(x))`.
    - V is `b[view.vertical]`. The stop is the part's end (L on max, 0 on min) in this task.

Fixture for every test (the round tenons spec §8 leg): `createBoard({ id: 'leg', length: 20, width: 2, thickness: 2, tenons: [T] })`, with `T = { id: 't', end: 'max', diameter: 1, length: 3, wedges: 1, wedgeDepth: 2, wedgeKerf: 1/8, wedgeSpread: 'width' }`, so shoulder 17 and xb 18. It opens `length|max` and `thickness|min` (vertical = width, so l = (1, 0)). For a `width|min` view (l = (0, 1)), add the `bore` row from `diagram.test.ts`'s "every existing side view" test. Let `w = 1/16` and `s0 = √(0.25 − 1/256)`.

- [ ] **Step 1: Write the failing tests** in `src/document/diagramKerf.test.ts`. Compare with `toBeCloseTo(…, 12)` element-wise, using a small helper:
  - `the end view: two chords across the circle at the stored turn (straight, θ = 0)`: the `length|max` kerf is `[[[15/16, 1 − s0], [15/16, 1 + s0]], [[17/16, 1 − s0], [17/16, 1 + s0]]]`.
  - `a side view, the kerf edge-on: a slot 2w wide down the middle`: the `thickness|min` kerf is `[[[18, 15/16], [18, 17/16]], [[18, 15/16], [20, 15/16]], [[18, 17/16], [20, 17/16]]]`.
  - `a side view, the kerf facing it: a box the tenon's width` (`wedgeSpread: 'thickness'`): `[[[18, 0.5], [18, 1.5]], [[18, 0.5], [20, 0.5]], [[18, 1.5], [20, 1.5]]]`.
  - `a turned kerf (30°)`: `wedgeAngle: 30`, c = cos 30°, sn = sin 30°.
    - End view chords: the points `(1,1) + σ·w·(c, sn) + τ·s0·(−sn, c)`, with σ = −1 for the first chord and then +1, and τ = −1 then +1 within each.
    - Thickness view: `m = w·c + s0·sn`.
    - Width view (with the bore): `m = w·sn + s0·c`.
    - Both side views take the shape `[[[18, 1−m],[18, 1+m]], [[18, 1−m],[20, 1−m]], [[18, 1+m],[20, 1+m]]]`.
  - `the m = ρ branch`: `wedgeSpread: 'thickness', wedgeAngle: 3`. In the thickness view, `0.5·|cos 93°| ≤ 1/16`, so `m = 0.5`; assert the box values, and that no number is NaN.
  - `a min-end tenon`: `end: 'min'` gives shoulder 3 and xb 2. The `thickness|min` kerf is `[[[2, 15/16], [2, 17/16]], [[2, 15/16], [0, 15/16]], [[2, 17/16], [0, 17/16]]]`, and the `length|min` view has the same chords as the first test.
  - `a tapered tenon (6°)`: `taper: 6`, k6 = tan(3°), ρ(x) = 0.5 − k6·(x − 17).
    - End view: R = ρ(18), and the chords are at h = 1 ∓ w with v = 1 ∓ √(R² − w²).
    - Thickness view, turned 30°: each edge has 16 points with h equally spaced from 18 to 20. Each v is `1 ∓ (w·c + √(ρ(h)² − w²)·sn)`, and the bottom uses ρ(18).
  - `an unwedged tenon carries no kerf key`: the fixture minus the four wedge keys gives `Object.keys(view.tenons[0])` equal to `['end', 'diameter', 'shoulder']` on both views.

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/document/diagramKerf.test.ts`
Expected: FAIL (`kerf` undefined).

- [ ] **Step 3: Implement** a module-private `function tenonKerf(b: Board, t: RoundTenon, view: { face: Dimension; vertical: Dimension }): [number, number][][] | null` in `diagram.ts`, beside `tipStations`. Call it in the tenon block (line ~953) and spread `...(kerf ? { kerf } : {})` LAST into the object. Update `DiagramTenon`'s doc comment with the shapes above. The reach `m(ρ)` is one local helper used by both the bottom and the edges.

- [ ] **Step 4: Run the new tests and the identity suites**

Run: `npx vitest run src/document/diagramKerf.test.ts src/document/diagram.test.ts src/document/diagramIdentity.test.ts src/document/diagramCones.test.ts src/exports.test.ts`
Expected: PASS.

- [ ] **Step 5: Mutate.** Swap `|n·l|` and `|k·l|` in `m`: the turned and facing tests must fail. Drop `u`: the min-end test must fail. Restore both.

- [ ] **Step 6: Commit**

```bash
git add src/document/diagram.ts src/document/diagramKerf.test.ts
git commit -m "fu 1099 (i): the kerf on the part diagram's end and side views"
```

### Task 2: edges stop at a mitered end

**Files:**
- Modify: `src/document/diagram.ts` (`tenonKerf`)
- Modify: `src/document/diagramKerf.test.ts`

**Interfaces:**
- Consumes: `tenonKerf` (Task 1), `endCutOf`, and `keptHalfSpace` as `tipStations` uses them.
- Produces: the same `kerf` shape. On a mitered end each edge stops where its extreme point meets the end's plane. An edge that does not reach past `xb` is LEFT OUT, so the array is `[bottom]`, `[bottom, low]`, `[bottom, high]` or all three.

The extreme point in the section, about the centre:
- `ρ·sign·l` when `m = ρ`.
- Otherwise `sign·(w·sgn(n·l)·n + √(ρ² − w²)·sgn(k·l)·k)`, with sign −1 for the low edge and +1 for the high edge. Take `sgn(0) = 0`.

As the station x moves, its board point is `(x, W/2 + q_w, T/2 + q_t)`. Find where the plane value `h.n·p + h.d` changes sign on `[xb, end]`: wood at xb, waste past the end. Use 60 bisection steps; a closed form is not required because ρ in the square root makes it nonlinear.

Miter fixture (from `diagram.test.ts`'s "a mitered tip" test): `{ id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0.25], [2, 0.75]] }`. This gives shoulder 16.5 and xb 17.5, with depth(wd) = 0.25 + 0.25·wd at width coordinate wd.

- [ ] **Step 1: Write the failing tests:**
  - `a mitered end, the kerf edge-on (θ = 0): each edge stops at the miter`: `thickness|min` gives `[[[17.5, 15/16], [17.5, 17/16]], [[17.5, 15/16], [20 − depth(15/16), 15/16]], [[17.5, 17/16], [20 − depth(17/16), 17/16]]]`.
  - `a mitered end, the kerf facing the width view`: θ = 0 (`wedgeSpread: 'width'`) with the bore gives `width|min`. Its vertical is thickness, so n·l = 0, m = ρ, and the extreme point is at width 1. Both edges stop at `20 − depth(1) = 19.5`, and v is 0.5 and 1.5.
  - `the extreme point's depth`: `wedgeAngle: 30` in the `width|min` view, with `m = w·sn + s0·c`. The high edge's point has width coordinate `1 + (w·c − s0·sn)` and the low edge's `1 − (w·c − s0·sn)`, so they stop at `20 − depth(1 + (w·c − s0·sn))` and `20 − depth(1 − (w·c − s0·sn))` (to 9 places).
  - `a tapered tenon on a mitered end`: with `taper: 6` and θ = 0 (thickness view), each edge has 16 points from 17.5 to `20 − depth(1 ∓ w)` (m = w on the whole edge). The miter's plane is depth-free, so this is exact.
  - `an edge that does not reach`: miter `points: [[0, 0], [2, 2]]`, `wedgeDepth: 0.25`, `wedgeSpread: 'thickness'`, thickness view. The shoulder is 16 and xb 18.75. The high edge (v 1.5) would stop at 18.5 < xb, so it is left out. The kerf is `[bottom, low]`, and the low edge runs 18.75 → 19.5. First assert in the test that this tenon builds (`builtTenons(board)` has length 1); if it does not, pick the gentlest slope that builds and still passes xb, and note the choice in the report.
  - `a square end is unchanged`: Task 1's edge-on expectation still holds exactly.

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/document/diagramKerf.test.ts`
Expected: the miter tests FAIL (the edges run to 20).

- [ ] **Step 3: Implement** the stop inside `tenonKerf`, sampling a tapered edge on `[xb, stop]`.

- [ ] **Step 4: Run**

Run: `npx vitest run src/document/diagramKerf.test.ts src/document/diagram.test.ts src/document/diagramIdentity.test.ts`
Expected: PASS.

- [ ] **Step 5: Mutate.** Use the centre depth (q's depth set to 0) for the extreme point: "the extreme point's depth" must fail. Restore it.

- [ ] **Step 6: Commit**

```bash
git add src/document/diagram.ts src/document/diagramKerf.test.ts
git commit -m "fu 1099 (i): a kerf edge stops at a mitered end"
```

### Task 3: draw it, and the records

**Files:**
- Modify: `src/panels/PartDiagram.tsx` (the tenon map, about line 452)
- Modify: `src/styles.css` (beside `.cutlist-diagram-hole-side`, line ~1390)
- Create: `src/panels/PartDiagram.kerf.test.tsx` (the pattern of `PartDiagram.taper.test.tsx`)
- Modify (docs): `docs/module-map.md` (the `diagram.ts` and `PartDiagram` entries), `docs/follow-ups.md` (entry 1099's (i): a `**Status:** (i) BUILT …` line INSIDE entry 1099; a new entry **1104**, "Rect tenons are not drawn on the part diagram", record-only (ask first), with the 2026-12-17 measurement from spec §2, placed after entry 1103), `CLAUDE.md` (`1–1103` → `1–1104`), and `docs/history.md` (one paragraph)

**Interfaces:**
- Consumes: `DiagramTenon.kerf` (Tasks 1–2).
- Produces: in the tenon's `<g>`, one `<polyline>` per kerf polyline, mapped by the same `X`/`Y` as the tenon's lines. Class `cutlist-diagram-tenon` on an end view and `cutlist-diagram-kerf` on a side view. CSS: `.cutlist-diagram-kerf { fill: none; stroke: currentColor; stroke-width: 1; stroke-dasharray: 3 2; }`.

- [ ] **Step 1: Write the failing tests** (Task 1's fixture, θ = 0):
  - `end view: two solid kerf polylines`: `polyline.cutlist-diagram-tenon` has count 2, and each one's `points` equal the chord mapped through the outline (`X(h) = o.x + h/2·o.w`, and Y as in the taper test).
  - `side view: three dashed kerf polylines`: `polyline.cutlist-diagram-kerf` has count 3, mapped as above. The view's `line.cutlist-diagram-tenon` count stays 3.
  - `min end`: `end: 'min'`, side view `thickness|min` (vUp true), mapped with the vUp flip (`Y(v) = o.y + (2 − v)/2·o.h`).
  - `an unwedged tenon draws no polyline`: no `polyline` with either class.

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run src/panels/PartDiagram.kerf.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement** the polylines and the CSS rule.

- [ ] **Step 4: Run**

Run: `npx vitest run src/panels/PartDiagram.kerf.test.tsx src/panels/PartDiagram.test.tsx src/panels/PartDiagram.taper.test.tsx && npm run build`
Expected: PASS; build exit 0.

- [ ] **Step 5: Records.** Write the docs listed above. The follow-up line says BUILT on branch `diagram-kerf-1099i`, "Not merged or deployed".

- [ ] **Step 6: Commit**

```bash
git add src/panels/PartDiagram.tsx src/styles.css src/panels/PartDiagram.kerf.test.tsx docs/module-map.md docs/follow-ups.md docs/history.md CLAUDE.md
git commit -m "fu 1099 (i): PartDiagram draws the kerf; records; fu 1104 recorded"
```

### Task 4: browser check (controller)

On dev, in the user's Chrome: duplicate `fu 1099h kerf angle check` (leave it untouched) and open the cut list.
- Front right's diagram shows two chords on the end view, square to the seat's grain at its −34.3° turn.
- The side views show the dashed kerf down to 1-5/16".
- Typing 0 turns the chords, and the diagram follows.

Record the results in `docs/browser-verification-diagram-kerf.md` and commit. Then run the full suite in a detached worktree and the build.
