# Pointed hole bottoms (fu 334) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A blind hole row may store `point: true`; a straight, blind, unpaired pointed hole is judged, printed and drawn with a 118° twist-bit cone past its full-diameter depth.

**Architecture:** The point is one more convex piece of the hole (`holePieces` → `[head?, bore, point?]`), a frustum with `tip = 0`, so every reader that already draws a countersink's frustum draws it, and every fault rule that reads `holeEnvelope` judges it conservatively as a cylinder to the tip. `holeInstances` marks the point row-locally (blind, straight); cam pairing removes it (`dropPairedPoints`), so `pointHonoured` is decided in one place per path.

**Tech Stack:** TypeScript, Vitest, React, three.js (react-three-fiber).

**Spec:** `docs/superpowers/specs/2026-12-14-sloyd-pointed-bottoms-design.md`

## Global Constraints

- Schema 61 → 62; the step adds nothing. `HoleRow.point?: true` — a flat row has NO `point` key (never `false`, never `undefined`).
- `validateHoleRows`: `point` present and not `true` drops the ROW; a `point` on a through, tilted or cam-paired row is KEPT on load.
- `coneReach(diameter) = (diameter / 2) / Math.tan(59 * Math.PI / 180)` (118° point). `depth` keeps meaning the full-diameter depth.
- Honoured only on a row that is blind (numeric depth), straight (`!isTilted(row)`), and not cam-paired (`camRowIds`). An end-entering bore is always tilted (`woodEntry` requires `tiltedHole`), so "straight" excludes it. Unhonoured points are ignored everywhere: drawn, judged and printed flat.
- `too-deep` on a pointed hole: `depth + coneReach > board[face] − HOLE_EPS` (the existing closed `≥` form).
- Bench line: `<d> dia × <depth> deep, pointed (tip <t>)`, `t = depth + coneReach` through `holeLengthText(·, units, 'diameter')` after rounding UP to the document's display precision. Unhonoured: no clause.
- Fault note (row, pointed too-deep): `the point runs through the {face}`; short form: `point runs through`.
- Properties: a `Bottom` select, options `Flat` / `Pointed (twist bit)`, shown only where honoured; an unhonoured stored point shows the row note `The point is kept but not used on this hole (only a straight blind hole takes one)`.
- A part with no honoured point: byte-identical geometry, drawings, diagrams, text and keys (`holeFaultsIdentity.snapshot.json` and kin unchanged).
- Presets unchanged (flat). Generate/Refine untouched.
- Invariant 50 gains one sentence (Task 5); inv 48 (bodies convex, hole-free) unchanged.

## Review Focus

1. A headed (countersunk) pointed hole — three pieces: the head, bore and cone join without a doubled rim or a gap, in the viewport, section and Plans.
2. A pointed row whose holes sit in a dado floor or under an angle cut (`off-flat`), and a pointed hole beside another hole whose cone passes within the other's radius: refused by the envelope, not missed.
3. A pointed row later made through, tilted, or paired as a cam bolt: draws, judges and prints flat; turning it back restores the point; nothing is dropped.
4. The section plane through a pointed hole's axis, and one just past the tip: the cap shows a triangle below the bore, then nothing.
5. A metric project: a 6 mm × 9 mm pointed hole (coneReach 1.80 mm, tip 10.80 mm) passes in 12 mm stock, faults in 10 mm stock, and its line prints `tip 11 mm` (rounded up).

Each line's test is in the owning task (marked RF1–RF5).

---

### Task 1: The stored point, schema 62, and the point mark on a hole

**Files:**
- Modify: `src/document/types.ts` (HoleRow), `src/document/holes.ts` (HOLE_FIELDS, `Hole.point`, `coneReach`, `holeInstances`, `copyHoleRow`/`mirrorHoleRow` if they enumerate keys), `src/document/document.ts` (`CURRENT_VERSION = 62`, `validateHoleRows`), `src/document/camBolt.ts` (`dropPairedPoints`, `withMates`, `pointHonoured`)
- Test: `src/document/holePoint.test.ts` (new); every test pinning `CURRENT_VERSION`/`version` 61 → 62 (as fu 556 T1 did: `grep -rln "toBe(61)" src`)

**Interfaces:**
- Produces: `HoleRow.point?: true`; `Hole.point?: number` (the cone's axial reach, set ONLY on a honoured-row-locally hole: blind and straight; absent key otherwise); `coneReach(diameter: number): number` (holes.ts); `pointCandidate(row: Pick<HoleRow,'point'|'depth'|'tiltAlong'|'tiltAcross'>): boolean` (holes.ts, row-local); `dropPairedPoints(holes: readonly Hole[]): Hole[]` (camBolt.ts: a hole `camPartners` pairs is copied without `point`; every other hole the SAME object, an array with nothing to drop returned as is); `pointHonoured(board: Board, row: HoleRow): boolean` (camBolt.ts: `pointCandidate(row) && !camRowIds(board).has(row.id)`) — the ONE decider for row-level readers (text, Properties); `withMates` applies `dropPairedPoints` first.

- [ ] **Step 1: Write the failing tests** (`holePoint.test.ts`)

```ts
it('coneReach is r / tan 59°', () => expect(coneReach(0.25)).toBeCloseTo(0.125 / Math.tan((59 * Math.PI) / 180), 12));
it('a pointed blind straight row marks every hole with its cone reach', () => {
  const hs = holeInstances(board(30, 11.25, 0.75), row({ point: true, diameter: 0.25, depth: 0.375, count: 3 }));
  for (const h of hs) expect(h.point).toBeCloseTo(coneReach(0.25), 12);
});
it('a flat row\'s holes have no point key', () => expect('point' in holeInstances(b, row({}))[0]!).toBe(false));
it('through and tilted rows carry no mark', () => { /* depth 'through' → no key; tiltAlong 0.2 → no key */ });
it('a cam-paired row loses the mark; an unpaired one keeps the same objects', () => {
  // defaultCamLock + defaultCamBoltBore on one board, both rows point: true
  expect(withMates(boardHoles(b)).filter((h) => 'point' in h)).toEqual([]);
  const solo = boardHoles(onlyPointed); expect(dropPairedPoints(solo)).toBe(solo);
});
it('pointHonoured: blind straight unpaired only', () => { /* true; false through; false tilted; false cam-paired; false no point */ });
it('load keeps point: true, drops a row with point: false / 1 / "yes", keeps point on a through row', () => { /* migrateDocument round trip */ });
it('a pointed row differs from its flat twin (HOLE_FIELDS)', () => expect(sameHoleRow(p, flat)).toBe(false));
it('this build writes 62', () => expect(CURRENT_VERSION).toBe(62));
```

- [ ] **Step 2: Run** `npx vitest run src/document/holePoint.test.ts` — Expected: FAIL (`coneReach` not exported; version 61).
- [ ] **Step 3: Implement** the Interfaces above. `validateHoleRows` copies `point: true` onto the rebuilt row (the `tilts` pattern); `HOLE_FIELDS` gains `point: true` (`holeRowValues` encodes absent as one value and `true` as another — follow its `head` encoding). Bump `CURRENT_VERSION`; no migration step body.
- [ ] **Step 4: Run** the new file, then `grep -rln "toBe(61)\|version: 61" src` and update each version pin to 62; run `npx vitest run src/document` — Expected: PASS.
- [ ] **Step 5: Mutate:** drop `point` from `HOLE_FIELDS` (expect `tsc` failure via `satisfies`, run `npx tsc -b`); accept `point: false` in the validator (the drop test goes red); skip `dropPairedPoints` in `withMates` (the cam test goes red). Restore.
- [ ] **Step 6: Commit** `fu 334 T1: HoleRow.point, schema 62, the point mark and its decider`.

### Task 2: The point piece, the envelope, and the strict rule

**Files:**
- Modify: `src/document/holes.ts` (`holePieces`/`piecesOf`, `holeEnvelope`, `holeRims`, `holeRegion`, `holeTouchesBox`, `insideHole`, the `frozen` check), `src/document/holeFaults.ts` (`tooDeep`, `holeFaults` applying `dropPairedPoints` to `[...mine, ...others]` before `camPartners`; the `[head, bore]` destructure at ~405 found by role)
- Test: `src/document/holePoint.faults.test.ts` (new)

**Interfaces:**
- Consumes: Task 1's `Hole.point`, `coneReach`, `dropPairedPoints`.
- Produces: `holePieces(h)` → `[head?, bore, point?]`. A hole with neither `head` nor `point` returns `[h]`, the same object. The point piece: `{ ...plain, centre: bore's far-end centre, radius: bore radius, tip: 0, depth: h.point, reach: h.point, through: false }`, no `head`/`point` keys; pieces carry a role so readers never index by position: `pieceRole(p: Hole): 'head' | 'bore' | 'point'` exported from holes.ts (a plain field `role?: 'head' | 'point'` set on pieces only, absent = bore, so a whole hole gains no key and identity snapshots hold); `holeEnvelope` and `holePieces` both treat a hole with `point` but no `head` as multi-piece. `holeEnvelope(h)` gives the point piece as a cylinder (`tip` dropped), so the envelope reaches `depth + point`. `holeRims(h)` for a pointed hole: mouth ring and the bore's bottom ring (the crease), no ring at the tip; with a head, as today plus that.

- [ ] **Step 1: Write the failing tests**

```ts
it('a 1/4 × 3/8 pointed hole passes in 1/2" stock', () => expect(faultsOf(stock(0.5), pointed)).toEqual([]));
it('and is too-deep in 7/16" stock (the tip at 0.4501)', () => expect(kinds(faultsOf(stock(7 / 16), pointed))).toContain('too-deep'));
it('the flat twin passes in 7/16"', () => expect(faultsOf(stock(7 / 16), flat)).toEqual([]));
it('the tip exactly on the back face faults (closed)', () => { /* stock = 0.375 + coneReach(0.25) */ });
it('RF2: a pointed hole whose cone reaches a dado floor is off-flat', () => { /* dado from the back face, floor at depth+point/2 */ });
it('RF2: two pointed holes face to face whose cones overlap meet', () => { /* from min and max, depths leaving < 2·point between */ });
it('RF1: a countersunk pointed hole is three pieces in order head, bore, point and its rims are not doubled', () => {
  const ps = holePieces(h); expect(ps.map(pieceRole)).toEqual(['head', 'bore', 'point']);
  expect(dedupedRimCount(holeRims(h))).toBe(holeRims(h).length);
});
it('holeRegion and insideHole reach the tip', () => { /* region's axial extent = depth + point; a point at depth + point/2 on the axis is inside */ });
it('a cam-paired pointed row is judged flat', () => { /* paired bolt in stock where only the cone would be too-deep: no too-deep */ });
it('identity: holeFaultsIdentity snapshot unchanged', () => { /* existing snapshot test runs green untouched */ });
```

- [ ] **Step 2: Run** `npx vitest run src/document/holePoint.faults.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** `tooDeep`: for an unheaded or headed blind hole with `point`, `h.depth + h.point > board[h.axis] - HOLE_EPS`. The box/inside gates `if (h.head)` become `holePieces(h).length > 1`. `frustumPrismOf` with `tip = 0`: the facet planes through two mouth vertices and the apex are well defined; guard any division by `tip`. `holeRing(p, p.depth)` of the point piece is degenerate: never emitted as a rim.
- [ ] **Step 4: Run** `npx vitest run src/document` — Expected: PASS (including every hole, mortise, miter-slot, key, stretch and joinery test).
- [ ] **Step 5: Mutate:** `>` to `>=` misplaced so the exact-tip test flips; drop the point piece from `holeEnvelope` (the dado and face-to-face tests go red); leave the `if (h.head)` gate (the region test goes red). Restore.
- [ ] **Step 6: Commit** `fu 334 T2: the point piece, the envelope and too-deep`.

### Task 3: Drawn — viewport, X-ray, section, Plans

**Files:**
- Modify: `src/viewport/grainTiling.ts` (the pieces gate at ~1029 `h.head ? …` → `holePieces(h).length > 1 ? …`; the headed wall at ~1559 by role; a point piece's wall is the cone with radial-ish normals, as the countersink's, and the bore's bottom disc is NOT drawn when the hole has a point), `src/viewport/xray.ts` if it builds voids from pieces, `src/document/section.ts` (`boredPieces` already filters by depth; verify the cone cap), `src/document/holeDrawing.ts` (~345 pieces loop: the point piece's two silhouette generators from the bore's far rim to the apex, hidden in elevations; no bottom rim line past the crease)
- Test: `src/document/holePoint.draw.test.ts` (new); `src/viewport/grainTiling.test.ts` additions

**Interfaces:**
- Consumes: Task 2's `holePieces`, `pieceRole`.

- [ ] **Step 1: Write the failing tests**

```ts
it('FRONT view of a pointed blind hole: two hidden generators meet at the apex at depth + point', () => {
  const d = drawView([part], FRONT); const apex = /* entry face − (0.375 + coneReach(0.25)) */;
  expect(hiddenSegsEndingAt(d, apex)).toHaveLength(2);
});
it('TOP (down the axis): no generators, the mouth rim only', () => {});
it('RF4: a section through the axis caps a triangle below the bore; past the tip, none', () => {
  // sectionCaps on a FRONT cut at the hole centre: the cap's outline has a vertex at the apex; a cut at centre + radius + 1e-3: no hole edge
});
it('mesh: a pointed hole has a cone wall and no bottom disc; a flat one keeps its disc', () => { /* grainTiling hole triangles */ });
it('identity: a part with no point draws byte-identical (drawView, sectionCaps, the hole mesh)', () => {});
```

- [ ] **Step 2: Run** `npx vitest run src/document/holePoint.draw.test.ts src/viewport/grainTiling.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** per Files.
- [ ] **Step 4: Run** `npx vitest run src/document src/viewport` — Expected: PASS.
- [ ] **Step 5: Mutate:** draw the bottom disc anyway (mesh test red); draw the generators visible (FRONT test red). Restore.
- [ ] **Step 6: Commit** `fu 334 T3: the cone drawn in the viewport, X-ray, section and Plans`.

### Task 4: Words and the part diagram, and the Bottom select

**Files:**
- Modify: `src/document/holeText.ts` (bench line clause; `too-deep` row and short notes for a honoured point), `src/document/diagram.ts` (`DiagramHoleSide.point?: { h: Span; v: Span }` — the cone's box beyond the bore's bottom; absent unless honoured; `bottomAt` unchanged), `src/panels/PartDiagram.tsx` (the side band ends in two lines to the apex, as the countersink's `cone` trapezoid), `src/panels/Holes.tsx` (the `Bottom` select and the unhonoured note), and the diagram/hole readers that call `holeInstances` directly (`diagram.ts` 551, 582; `stretchPart.ts` 133; `generate/joints/featureZones.ts` 34) through `dropPairedPoints` (per board, so a cam pair is flat there too)
- Test: `src/document/holeText.point.test.ts` (new), `src/document/diagram.point.test.ts` (new), `src/panels/Holes.point.test.tsx` (new)

**Interfaces:**
- Consumes: Task 1's `pointHonoured`, `coneReach`; `holeLengthText`; the document's display precision (the same grid `formatLength` rounds to — use the existing round-UP helper if one exists in `units/length.ts`, else add `ceilToPrecision(v, units)` there with its own tests, the units layer being tested hardest).

- [ ] **Step 1: Write the failing tests**

```ts
it('bench line: 1/4" dia × 3/8" deep, pointed (tip 1/2")', () => expect(holeSizeText(pointedRow, imperial16)).toBe('1/4" dia × 3/8" deep, pointed (tip 1/2")'));
// 0.375 + 0.0751 = 0.4501 → rounded UP to 1/16 → 1/2 (7/16 = 0.4375 < 0.4501)
it('RF5: metric 6 mm × 9 mm pointed prints tip 11 mm (10.80 up)', () => {});
it('an unhonoured point prints no clause', () => { /* through row with point: true */ });
it('too-deep row note on a pointed hole: "the point runs through the thickness"', () => {});
it('diagram: a pointed hole\'s side band carries point; a flat one has no key', () => {});
it('Holes panel: Bottom select on a blind straight row; hidden on a through row; the note on a through row that stores a point', () => {});
it('choosing Pointed is refused when the tip would break through (no mutation)', () => {});
it('RF3: a pointed row made through keeps point: true and shows the note; made blind again shows Pointed selected', () => {});
```

- [ ] **Step 2: Run** the three new files — Expected: FAIL.
- [ ] **Step 3: Implement.** The select writes `{ ...row, point: true }` or the row without the key (never `point: undefined`), through the panel's existing refuse-before-mutate edit path.
- [ ] **Step 4: Run** `npx vitest run src/document src/panels src/units` — Expected: PASS.
- [ ] **Step 5: Mutate:** round to nearest instead of up (the 1/2" test goes red: nearest 1/16 of 0.4501 is 7/16); write `point: undefined` on Flat (a `'point' in row` assertion goes red). Restore.
- [ ] **Step 6: Commit** `fu 334 T4: the bench line, the part diagram and the Bottom select`.

### Task 5: Records and the browser check

**Files:**
- Modify: `docs/versioning.md` (61→62 row: the harm is §3's silent strip), `docs/invariants.md` + `docs/invariants-condensed.md` + `CLAUDE.md` (inv 50 gains: "A pointed blind hole's cone is its last piece (`holePieces`); `pointHonoured` decides where a stored point is used."; CLAUDE.md `CURRENT_VERSION` is **62**), `docs/module-map.md` (holes.ts, camBolt.ts entries), `docs/follow-ups.md` (334 status; new entries: points on tilted rows, Refine carrying a point, exact cone tests, brad-point spurs, other bit angles), `docs/browser-verification-pointed-bottoms.md` (new)

- [ ] **Step 1:** `npm run build` — Expected: exit 0.
- [ ] **Step 2: Browser check** on dev in the user's Chrome (new project "fu 334 check: pointed bottoms", left in place): a 1/4 × 3/8 pointed hole in a 1/2" part (passes; cone visible inside in the viewport and X-ray); the same part at 7/16" (Properties refuses, the note reads as specified); a countersunk pointed screw hole; Section through the axis; Plans FRONT and the cut list's part diagram; console clean. The user judges the cone's shading by eye.
- [ ] **Step 3:** write the records above; commit `fu 334 T5: docs and the browser record`.
