# Rect tenons on the cut-list part diagram (fu 1104) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** every built rect tenon opens its end view on the cut-list part diagram and is drawn there and on every side view (shoulder, cheeks, haunch, kerfs).

**Architecture:** `diagram.ts` builds `DiagramView.rectTenons` (polylines in the view's board inches, solid `lines` and dashed `hidden`) from `rectTenons.ts`' own geometry; `PartDiagram.tsx` maps and strokes them, as it does the round kerf (fu 1099 (i)).

**Tech Stack:** TypeScript, React (SVG), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-17-sloyd-rect-tenon-diagram-design.md`

## Global Constraints

- Branch `rect-tenon-diagram-1104` off master; merge only on the user's explicit "merge and deploy".
- No schema change, no new words, no new dimension labels; the bench line unchanged.
- A diagram of a part without a built rect tenon is unchanged byte for byte; a faulted tenon draws and opens nothing.
- Geometry only from `rectTenons.ts` (`builtRectTenons`, `shoulderPlane`, `sectionOf`, `tenonSectionRing`, `kerfSlabs`, `kerfBottomPlane`, `hasHaunch`; the haunch span as `haunchCorners` builds it). No geometry in `panels`.
- Side views draw the slice at the tenon's centre in depth (`tipStations`' convention).
- Solid lines `cutlist-diagram-tenon`, hidden `cutlist-diagram-kerf` (both exist in `styles.css`).
- Stage explicit paths; never `git stash`.

## Review Focus

1. A miter whose slope shows in the view (thickness view, miter `along: 'width'`): shoulder and tip slant; the width view shifts by the depth `m`.
2. A round-ended (`ends: 'round'`) tenon's kerf walls clipped to the faceted stadium on the end view.
3. A faulted tenon (e.g. `size`) opens no end view and draws nothing; a part with both round and rect tenons keeps both.
4. A min-end tenon (`u = −1`): cheeks run from the shoulder toward 0.
5. Existing suites whose fixtures carry rect tenons now see an extra end view: each such change must be the new view, nothing else.

## Fixture (Tasks 1 and 2)

A 20 × 5 × 1 apron (length × width × thickness), `createBoard({ id: 'apron', name: 'Apron', length: 20, width: 5, thickness: 1, rectTenons: [T] })`, with
`T: RectTenon = { id: 't', end: 'max', length: 1.5, width: 3, widthFrom: 'min', widthInset: 1, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.25 }`:
section y ∈ [1, 4], z ∈ [0.25, 0.75]; shoulder x = 18.5, tip 20. Views: `length|max` (h width, v thickness), `thickness|*` (h length, v width), `width|*` (h length, v thickness). A width view is opened in tests by a hole row on the width face, e.g. the kerf test's `bore` with `inset: 0.5, diameter: 0.25` (station 8, clear of the tenon zone).

Variants: haunch `{ haunchFrom: 'min', haunchInset: 0.25, haunchLength: 0.5 }` (strip y ∈ [0.25, 1], x 18.5 → 19); wedges `{ wedges: 2, wedgeDepth: 1, wedgeKerf: 1/8 }` (gaps [1.9375, 2.0625], [2.9375, 3.0625]; kerf bottom x = 19); miter `angleCuts: [{ id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [5, 1]] }]`. Probed at planning (2026-12-17, probe deleted): every variant above is fault-free (`rectTenonFaults` = []), each opens only `thickness|min` today, and the miter's shoulder is x = 18.5 − y/5 (x(2.5) = 18), so the miter numbers below hold.

---

### Task 1: `DiagramView.rectTenons` in `diagram.ts`

**Files:**
- Modify: `src/document/diagram.ts` (types near `DiagramTenon`; view opening near line 667–732; drawing near line 1035)
- Test: `src/document/diagramRectTenon.test.ts` (new)

**Interfaces:**
- Produces: `export interface DiagramRectTenon { end: 'min' | 'max'; lines: [number, number][][]; hidden?: [number, number][][] }` and `DiagramView.rectTenons?: DiagramRectTenon[]` (doc comment citing fu 1104 and spec §4). Present only on a view with one or more.

- [ ] **Step 1: Write the failing tests** (match polylines by content: a helper that sorts each set's polylines by their coordinates, then compares with `toBeCloseTo(…, 12)`; closed rings end at their first point):
  - `square end: end view draws the section ring` → `length|max` lines = `[[[1,0.25],[4,0.25],[4,0.75],[1,0.75],[1,0.25]]]`, no `hidden` key.
  - `square end: thickness view draws the shoulder and cheeks` → `thickness|min`: `[[18.5,0],[18.5,5]]`, `[[18.5,1],[20,1]]`, `[[18.5,4],[20,4]]`.
  - `square end: width view` (with the bore) → `width|min`: `[[18.5,0],[18.5,1]]`, `[[18.5,0.25],[20,0.25]]`, `[[18.5,0.75],[20,0.75]]`.
  - `min end` (`end: 'min'`) → `thickness|min`: `[[1.5,0],[1.5,5]]`, `[[1.5,1],[0,1]]`, `[[1.5,4],[0,4]]`; and the end view is `length|min`.
  - `haunch: thickness view adds the step` → also `[[18.5,0.25],[19,0.25]]`, `[[19,0.25],[19,1]]`; `end view adds the strip` → also `[[0.25,0.25],[1,0.25],[1,0.75],[0.25,0.75],[0.25,0.25]]`; `width view draws no haunch` → exactly the square-end width set.
  - `wedges: end view walls` → also four lines `[[y,0.25],[y,0.75]]` for y ∈ {1.9375, 2.0625, 2.9375, 3.0625}; `thickness view slots` → per gap [lo, hi]: `[[19,lo],[20,lo]]`, `[[19,hi],[20,hi]]`, `[[19,lo],[19,hi]]` (solid); `width view hidden bottoms` → `hidden` = two `[[19,0.25],[19,0.75]]`, `lines` the square-end set.
  - `miter (slope in the thickness view)` → `thickness|min`: `[[18.5,0],[17.5,5]]`, `[[18.3,1],[19.8,1]]`, `[[17.7,4],[19.2,4]]`; `width|min` (depth m = 2.5): `[[18,0],[18,1]]`, `[[18,0.25],[19.5,0.25]]`, `[[18,0.75],[19.5,0.75]]`.
  - `round ends: kerf walls clipped to the stadium` → tenon `{ width: 1, widthInset: 2, ends: 'round', wedges: 3, wedgeDepth: 1, wedgeKerf: 1/8 }`: the wall at y = 2.1875 has both ends ON the `tenonSectionRing` polygon (point-on-segment within 1e-12) and spans strictly less than 0.5; the wall at y = 2.4375 spans 0.5 to 1e-12; the end view's first polyline is the ring, closed.
  - `faulted tenon draws and opens nothing` → `widthInset: 0` (`size`): no `length|max` view, no view has a `rectTenons` key.
  - `no rect tenon: diagrams unchanged` → a 20 × 5 × 1 board with a cut and a hole: `JSON.stringify(buildDiagrams(b))` has no `rectTenons` substring, and its view keys equal the same board's before the change (pin by listing them).
  - `round and rect tenons together` → round tenon on `min` (diameter 0.5, length 1) and rect on `max`: `length|min` has `tenons`, `length|max` has `rectTenons`, `thickness|min` has both.

- [ ] **Step 2: Run** `npx vitest run src/document/diagramRectTenon.test.ts` — Expected: FAIL (no `rectTenons`; no end view), except the "unchanged" and "faulted" cases, which pass now (they are guards; mutate later).

- [ ] **Step 3: Implement.**
  - `const rects = builtRectTenons(stored); for (const t of rects) ensure('length', t.end);` beside the round tenons' `ensure`.
  - The side-view rule: `if ((tenons.length > 0 || rects.length > 0) && …) ensure('thickness', 'min');`.
  - Module-private `rectTenonLines(b: Board, t: RectTenon, v: DiagramView): DiagramRectTenon` per spec §4. Station on a plane at `(y, z)`: `x = −(n₁y + n₂z + d)/n₀`; tip station = shoulder station `+ u·t.length`; kerf bottom from `kerfBottomPlane`; side view depth index `di = 3 − vi`, `m` = midpoint of `sectionOf`'s span on that axis; kerf walls on the end view clipped by intersecting the line `y = c` with `tenonSectionRing`'s edges (min and max z of the crossings). Points are built in board coordinates `[x, y, z]` and projected `[p[hi], p[vi]]`.
  - After the round tenons' block: for every view, `here = rects.filter((t) => v.face !== 'length' || v.from === t.end)`; when non-empty, `v.rectTenons = here.map(...)`.

- [ ] **Step 4: Run** the new file — Expected: PASS. Then `npx vitest run src/document/diagram src/document/cutlist src/document/sweep src/document/profiles src/document/curveText src/document/holeCutEntry src/exports.test.ts src/layers.test.ts` — Expected: PASS, or failures only where a fixture carries a rect tenon and gained exactly the end view / `rectTenons` (update those expectations, each with a comment citing fu 1104; any other failure is a bug).

- [ ] **Step 5: Mutate** (each must turn a test red, then revert): drop `+ u·length`'s `u`; use the board's mid-depth instead of the tenon's (`b[depth]/2`); skip the clip; drop the `builtRectTenons` filter (use `rectTenonsOf`).

- [ ] **Step 6: Commit** `src/document/diagram.ts src/document/diagramRectTenon.test.ts` (+ any updated suites) — "fu 1104: rect tenons on the part diagram (diagram.ts)".

### Task 2: `PartDiagram.tsx` strokes them

**Files:**
- Modify: `src/panels/PartDiagram.tsx` (after the round tenons' block, ~line 488)
- Test: `src/panels/PartDiagram.rectTenon.test.tsx` (new; follow `PartDiagram.kerf.test.tsx`'s render setup)

**Interfaces:** Consumes `DiagramView.rectTenons` from Task 1.

- [ ] **Step 1: Failing tests:** for the fixture with wedges, `length|max` renders 5 `polyline.cutlist-diagram-tenon` (ring + 4 walls) and no `polyline.cutlist-diagram-kerf`; `thickness|min` renders 3 + 6 tenon polylines; `width|min` renders 3 tenon and 2 kerf polylines; with `vUp` (the `max` side view) the v coordinates flip (pin one point's y against `top + (view.v − v)·sy` by reading two rendered points' order); a board with no rect tenon renders none.
- [ ] **Step 2: Run** `npx vitest run src/panels/PartDiagram.rectTenon.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement:** `{(view.rectTenons ?? []).map((t) => <g key={`rect:${t.end}`}>…</g>)}` with each `lines` polyline `className="cutlist-diagram-tenon"` and each `hidden` one `"cutlist-diagram-kerf"`, points through the same `X`/`Y` maps as the round block.
- [ ] **Step 4: Run** it and `npx vitest run src/panels/PartDiagram` — Expected: PASS. `npm run build` — Expected: exit 0.
- [ ] **Step 5: Commit** — "fu 1104: PartDiagram draws rect tenons".

### Task 3: Records

- [ ] `docs/module-map.md`: the `diagram.ts` entry names `rectTenons` / `DiagramRectTenon`.
- [ ] `docs/follow-ups.md`: a `**Status:**` line INSIDE entry 1104 (BUILT on the branch, not merged); the "Open, per round (index)" line's "its residue 1104 … record-only" updated; a new entry **1105** after 1104: "Drawbore pin bores are not drawn on the part diagram (fu 1104 non-goal)", record-only, ask first. `CLAUDE.md`: 1–1104 → 1–1105.
- [ ] `docs/history.md`: one paragraph.
- [ ] Commit — "fu 1104: records; fu 1105 recorded".

### Task 4: Verify

- [ ] Full suite in a detached worktree at the branch head (symlinked `node_modules`), log to the scratchpad; `npm run build`.
- [ ] Browser (dev server `localhost:5199`, the user's Chrome): on a DUPLICATE of an existing project with an apron (or a new test project, left in place), add a rect tenon with a haunch and wedges; the cut list's row shows the end view (ring, strip, walls), the thickness view (shoulder, cheeks, step, slots), and a width view if one exists (dashed bottoms); an untenoned part's diagram unchanged; no console errors. Record in `docs/browser-verification-rect-tenon-diagram.md`, commit.
- [ ] Final whole-branch review (opus), fix pass per the executing skill, then the finish.
