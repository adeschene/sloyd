# Holes open at an edge (fu 331) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a hole row may be marked `open: true`; each straight headless hole of it may then cross ONE edge of its face as an
intended notch, judged, drawn, snapped and worded as one.

**Architecture:** one flag on `HoleRow`, copied onto each `Hole` by `holeInstances`. ONE geometric predicate
`openNotch(board, h)` (which edge a hole opens at) is read by every drawing reader; the fault exemption in `holeFaults`
adds the part-dependent conditions (band, cam pair, end-cut entry). `holeInStock` is unchanged, so every renderer keeps
the clipped path; the line readers clip to the stock box and add the notch's side-face lines.

**Tech Stack:** TypeScript, Vitest, React, react-three-fiber.

**Spec:** `docs/superpowers/specs/2026-12-15-sloyd-open-holes-design.md`

## Global Constraints

- `CURRENT_VERSION` 68 → 69; no migration step; `docs/versioning.md` row 68→69.
- `open` is present only as `true`; a closed row has NO `open` key; nothing about the notch is stored.
- Legal only with no `tiltAlong`/`tiltAcross`, no `head`, no `point` (`openPlain`).
- Checkbox: `Open at the edge`. Refusal: `Only a straight hole into a flat face, with no head or point, can be open at the edge.`
- Bench line suffix: `, open at <edgeName(e)>` (distinct edges of one row joined with ` and `), before any `— check:`.
- Plans key line suffix (hole key line only): `, open at the edge`.
- A document without `open` is unchanged in meaning, drawing and words.

## Review Focus

1. A half-hole (centre exactly ON the edge): exempt, drawn as a half circle; both crossing points at the circle's ends of the chord. Test in Task 3 and Task 4.
2. An open row whose part is later resized so a hole crosses a SECOND edge (a corner): the fault comes back, and the drawing readers fall back to today's (no notch lines). Test in Task 3.
3. Unticking `Open at the edge` on a crossing row is allowed (not refused as an added fault). Test in Task 6.
4. An open hole on a banded side: faulted, yet still drawn as a notch (the geometric predicate ignores bands: Claude's call, the drawing is the truth of the cut). Test in Task 3.
5. A row of open holes with pitch whose middle holes do not cross: only crossing holes get notch lines. Test in Task 4.

---

### Task 1: The flag, the loader, schema 69

**Files:** `src/document/types.ts` (HoleRow `open?: true` after `exitPlug`), `src/document/holes.ts` (HOLE_FIELDS `open: true`;
`holeRowValues` key-prefix list gains `open`; `Hole.open?: true` set by `holeInstances` only when `row.open === true && openPlain(row)`;
export `openPlain(r: Omit<HoleRow,'id'>): boolean`), `src/document/document.ts` (`validateHoleRows`: `open` not undefined and
not `true` → drop the ROW; `true` but `!openPlain` → drop the KEY; `CURRENT_VERSION = 69`; v69 comment). Test: `src/document/openHole.load.test.ts`.

- [ ] Tests: kept on a plain row; `open: 1`/`false`/`'yes'` drops the row; stray on a tilted, headed or pointed row drops the key
  (row kept); a 68 document round-trips byte-identical but `version`; a version-70 file refused; `holeInstances` sets `open` only
  for an open plain row; `holes.test.ts`' every-field map gains `open: true`.
- [ ] Bump version literals: newer-version literals 69→70 FIRST, then current `toBe(68)`→`toBe(69)` (fu 1084's lesson).
- [ ] Implement; run the load test and `src/document/holes.test.ts`; commit.

### Task 2: The store refusal

**Files:** `src/store/store.ts`: `export const HOLE_OPEN_NOT_PLAIN` (the refusal above); in `addHoleRows`/`updateHoleRows`,
beside `plugged`, a row with `open === true && !openPlain(row)` is refused with it. Test: `src/store/store.openHole.test.ts`.

- [ ] Tests: add an open plain row (stored with `open: true`); add open+head, open+tilt, open+point refused; adding a head,
  tilt or point to a stored open row refused; removing `open` (update without the key) stored without the key.
- [ ] Implement; run; commit.

### Task 3: The predicate and the fault exemption

**Files:** `src/document/holeFaults.ts`.
- `export function crossedEdges(board: Board, h: Hole): { dim: Dimension; side: CutFrom }[]` — every in-plane side the bore's
  circle passes (same tests as `pieceBreaksOut`, both sides of both dims, `HOLE_EPS`).
- `export function openNotch(board: Board, h: Hole): { dim: Dimension; side: CutFrom } | null` — `h.open`, untilted, headless,
  no point, no `mate`, exactly one crossed edge, and the centre within `[-HOLE_EPS, board[dim] + HOLE_EPS]` on that dim. Pure
  geometry of the hole and the part's dimensions (memo-safe under `geometryKey`).
- In `holeFaults`, the edge `breaks-out` is skipped when `openNotch(board, h)` returns an edge AND no band of `board.bands`
  sits on that side (`band.side.across === dim && band.side.from === side`) AND `!camRowIds(board).has(row.id)` AND `e === null`.

- [ ] Tests (`src/document/openHole.faults.test.ts`): finger pull across `width max` → no faults; half-hole → none; centre past the
  edge → `breaks-out`; corner (two edges) → `breaks-out`; banded side → `breaks-out` and `openNotch` still returns the edge; a
  closed row unchanged; `holeInStock` false for an open notch; a through open notch → none; a cam-paired open row keeps it.
- [ ] Mutation pass on each of the four exemption conditions and the centre test.
- [ ] Implement; run; commit.

### Task 4: Lines in the 3D view and the part edges

**Files:** `src/document/holeFaults.ts` (`cutHoleRims`), `src/document/holes.ts` or a new `src/document/openNotch.ts` for
`notchLines(board: Board, h: Hole, edge): [V3, V3][]` (Claude: new file if `holes.ts` would import `holeFaults`), `src/document/bodies.ts`
(`withoutRunOutSlots` generalised to also cut by every open notch's `holePrism`).
- `cutHoleRims` for an `openNotch` hole: `holeRims(h)` segments clipped (`clipSegment`) to the stock box, plus `notchLines`.
- `notchLines`: the two points where the mouth ring (48-gon, `holeRing(h, 0)`) crosses the edge plane, the same on the far ring
  (`holeRing(h, h.depth)`); an axial segment per side (mouth crossing → far crossing); stopped: the floor chord between the two far
  crossings. (Through: the far ring's crossings are on the far face; no chord — the far face's own edge, cut by the prism, is gone,
  so add the far chord too? NO: the far face shows the same notch outline as the entry face; its rim is the clipped far ring.)
- Body edges: every segment inside an open notch's prism is cut away (the stock edge across the mouth, the far edge if through).

- [ ] Tests (`src/document/openHole.lines.test.ts`): rims all within the stock box (1e-9); no body edge has a midpoint strictly
  inside the notch prism; stopped notch: 3 notch lines (2 axial + chord), through: 2; row of 3 with only the end hole crossing
  → notch lines only for it; a closed row's rims and edges byte-identical to before.
- [ ] Implement; run; commit.

### Task 5: Plans, the cut-list diagram, snaps

**Files:** `src/document/holeDrawing.ts` (an open notch's rims and walls clipped to the stock box, its `notchLines` added as
rims), `src/document/diagram.ts` (`DiagramHole` gains `open?: { dim: Dimension; side: CutFrom }`; a `DiagramHoleSide` drawn in
the crossed side's existing view gains `open: true`), `src/panels/PartDiagram.tsx` (an open hole's circle clipped to the outline
(SVG `clipPath`), the outline's stroke masked inside the circle, the centre cross only when the centre is inside or on the
outline; an `open` side drawn solid), `src/document/snapPoints.ts` (per open notch the exact circle crossings at the mouth and,
stopped, the floor: `c_j ± √(r² − (e − c_i)²)`), `src/document/holeText.ts` (bench line suffix), `src/document/featureKeys.ts`
(hole key line suffix; part of the grouping text).

- [ ] Tests: Plans lines within the stock box; diagram view carries `open`; side `open` only in the crossed side's view; snaps
  lie on the edge plane and on the circle; bench line `Hole 1-1/2" dia., 3/8" deep in the thickness max face, …, open at the width max side`
  (exact words from the test); key line `, open at the edge`; a row crossing nothing reads as before.
- [ ] Implement; run; commit.

### Task 6: The panel

**Files:** `src/panels/Holes.tsx`: checkbox `Open at the edge` (id `hole-open-${row.id}`), shown when `openPlain(row)` or
`row.open`; `cleanHead`'s key list gains `open`?? NO: `open` is not a head key — leave it. In `attempt`: a cam row
(`camRowIds(board)`) or a row with an end-cut entry (`entryInWood(board, next) !== undefined` or the `cutEntry` of its first
hole) refused with `HOLE_OPEN_NOT_PLAIN` when `next.open` and `!row.open`; an edit whose ONLY change is removing `open` skips the
add-a-fault test. Test: `src/panels/Holes.open.test.tsx`.

- [ ] Tests: tick stores `open: true`; untick on a crossing row stored without the key and no refusal; moving an open row's
  station across one edge accepted; the same on a closed row refused (existing words); tick on a headed row hidden; on a cam row refused.
- [ ] Implement; run; commit.

### Task 7: Records and the browser check

- [ ] `docs/versioning.md`, `docs/module-map.md`, `docs/invariants*.md` (inv 50 one clause: an open notch), follow-ups (331 BUILT;
  new record-only entry for §6's conservative over-reports), `docs/browser-verification-open-holes.md`.
- [ ] Full suite in a detached worktree; `npm run build`.
- [ ] Browser check per spec §9 on the dev server.
