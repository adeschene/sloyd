# Sloyd — live dimensions in the viewport (fu 258)

Date 2026-10-31. Status: built and checked live on the dev server 2026-10-31 (see *Amended (build)*). The user waived the brainstorming questions ("just start, use your best judgement"),
so every decision below not quoted from an earlier ruling is **Claude's call**, marked *(call)*, for the user to check
while reading.

## 1. Intent

The plans-sheet spec set the goal "dimensioned elevations of the whole piece and of each assembly … on that sheet and
live in the viewport", then ruled the sheet first and **automatic dimensions** (overall, per-assembly overall, chains)
before user-placed ones. Placed dimensions (fu 253, inv 65) now draw in the viewport. What is still missing is the
automatic half: today, to read how big something is in the room, you select it and tape it, or open Plans.

**Goal:** select a part, an assembly, or several of them, and the viewport shows its overall width, height and depth
as three dimension lines on its box. The lines follow the selection live, through a Gizmo drag or a resize, and they go
away when nothing is selected.

## 2. Goals, non-goals, anti-goals

Goals
- The overall world size of the selection: X (width), Y (height), Z (depth), drawn on the selection's world box.
- Live: the lines are derived from the document every render, so a drag shows the size changing.
- A **Sizes** toggle beside Grid / Origin / Guides, on by default.

Non-goals (this round)
- Chain dimensions in the viewport (the sheet's chains). One box, three lines. Chains on a live view would be clutter
  that changes with every click.
- Dimensions of the whole piece when nothing is selected *(call: nothing selected means nothing drawn, the same as the
  Gizmo; the whole piece is one Ctrl+A away)*.
- A keyboard shortcut *(call: the free letters are scarce and none is asked for; a later key goes in App's ONE keydown
  effect with the modal flag, inv 27)*.
- Clicking a live dimension to keep it as a placed one. That is a later follow-up.
- Any stored field. **No schema change and no document field: rollback costs nothing.** No store state either.

Anti-goals (a failure even if it works)
- A number that disagrees with Stretch's Overall size for the same selection, or with the Plans sheet's overall dimension
  for the whole piece or an UNTURNED assembly. *(Settled at the builder check: the sheet draws an assembly in its own
  frame (`partsBelow`), so for an assembly turned 90° the sheet's width and depth are the live box's depth and width.
  That is by design: the live box is the room the assembly takes in the world.)*
- A leaning part's PRE-lean box shown as its size (inv 57 R2).
- Labels drawn over the Plans sheet, a dialog or a menu (placed dimensions' browser check 8).
- A live dimension that can be clicked, picked or snapped to. It is drawing only.
- A slower drag. The lines cost three `Line`s and three labels, computed for the selection only.

## 3. What it shows

**The numbers are WORLD extents** *(call)*: `partsBounds` over the world parts the selection covers, exactly as
`align.ts` computes one item's extent (`worldParts(doc)` filtered by `isCovered(p.id, selected)`). Never
`position + boardExtents`. Reasons:
- It is what the sheet's overall dimensions and Stretch's Overall size read, so the numbers agree (anti-goal 1).
- It works the same for one part, an assembly and a multi-selection.
- A turned part's own length, width and thickness are already in Properties. The viewport answers how much room the
  part takes.

A leaning part's box is its leaned bodies' box (R2). **Hidden parts inside a selected assembly COUNT** *(call, settled
at the builder check)*: `selectionPatch` drops a selected id that is itself hidden, but a hidden child of a visible
selected assembly stays covered. Stretch's Overall size (`itemExtents`) and the Plans sheet both count it (inv 43:
hidden parts are still in the cut list, checks and plans), so the live box counts it too, and nothing filters
`hiddenIds`. Agreement with the number Stretch acts on matters more than the box hugging only what is visible.

Text: `formatLength(value, doc.units)` only (inv 52). Imperial fractional or whole mm, exactly as the Tape readout and
placed dimensions print it.

## 4. Where the lines go

Let the box be `[min, max]` with centre `c`. Each frame, the side of the box facing the camera is read per axis:
`s_k = sign(camera.position_k − c_k)` (+1 on a tie). That gives the camera's octant. The three lines then sit on the
box's near, lower edges, pushed out from the box by a gap `g`:

| Line | Runs along | Fixed at | Pushed out along |
|---|---|---|---|
| width  | X | y = min.y, z = the near Z face | +Z·s_z (towards the camera) |
| depth  | Z | y = min.y, x = the near X face | +X·s_x |
| height | Y | x = the near X face, z = the far Z face | +X·s_x |

*(call: on the near X face, height takes the far Z edge, so it does not stand on the corner where width and depth
meet.)* Each line has an **extension line** at each end, running from the box edge out to just past the line
(`g + EXT_OVER`), and a short tick across each end, as placed dimensions draw. The label sits at the line's midpoint.

`g = clamp(0.06 · diagonal, 0.5", 3")` and `EXT_OVER = 0.25"` *(call; the builder may tune these by eye in the browser,
and the values go in the plan)*.

**Edge-on axes are skipped:** a line whose axis makes less than 15° with the view direction (`|axis · viewDir| >
cos 15°`) is not drawn. In the Front view, depth points straight at you, so its line would collapse to a dot under a
label. *(call)*

The octant and the skipped set are view-dependent, so they are worked out in `useFrame`. React state is set only when
the octant key or the skipped set **changes**, never every frame. Orbiting re-renders only when you cross a face.

## 5. When it draws

Mounted under `showSizes && tool === 'select' && explode === 0 && !clean`, and only with at least one part covered
(a guide selection draws nothing).
- `explode === 0`: exploded, the box would sit around the unexploded parts (the same reason as PlacedDims).
- `!clean`: drei `Html` labels never reach Save image's `toDataURL` (the same reason as PlacedDims).
- Select tool only *(call)*: Move and Tape have their own readouts, and live sizes would crowd the points you are
  picking. It is the Gizmo's condition.
- Not under the Guides toggle. Not clipped by the section cut: the box is the whole selection's, as on the sheet.
- While an assembly is open (`openPath`), the selection is still the ids in `selectedIds`. Nothing changes.

## 6. Look

- A new token, `--dim-live`, starting at a cool blue-grey (`#7fb2c8`), distinct from `--dim-placed`'s orange and the
  honey accent. **The user picks the final value by eye** (memory: no scripted hue sweeps). Labels use `.dim-label` with
  a `.dim-label-live` modifier that swaps the colour, and the lines use the same token.
- Thinner than placed dimensions (line width 1.2 against 1.6), so a kept dimension still reads as the stronger one.
- The same drawing contract as PlacedDims: `depthTest: false`, `renderOrder` 9, no raycast, label `pointer-events:
  none`, `zIndexRange = LABEL_Z = [1, 0]`. These constants move into one shared module (§7) and are not copied.

## 7. Where the code goes

- `src/viewport/liveDims.ts`: **pure, numbers only, no `units` edge**. It exports
  `liveDimLines(box, side, viewDir)`, which returns, for each axis not skipped: `{ axis, value, line: [P, P],
  ext: [[P, P], [P, P]], ticks: [[P, P], [P, P]], mid }`, plus `octantOf(box, cameraPos)` and
  `edgeOn(axis, viewDir)`, and `liveBox(doc, selectedIds)`: `partsBounds` over the covered world parts, or null.
  Unit tested (one of the viewport's pure helpers, which the "no viewport unit tests" rule
  allows).
- `src/viewport/dimDraw.ts`: the shared drawing constants (`COMMON`, `noRaycast`, `LABEL_Z`, `TICK`) moved out of
  `PlacedDims.tsx`. PlacedDims imports them, and its behaviour is unchanged.
- `src/viewport/LiveDims.tsx`: the r3f component. It takes the `units` edge (`formatLength`), so it is listed in
  `docs/module-map.md`'s "→ units edge", and so is `PlacedDims.tsx`, which takes it today but is missing from the list.
- `Viewport.tsx`: a `showSizes` prop and the mount. `App.tsx`: `const [showSizes, setShowSizes] = useState(true)`,
  passed to Viewport and ViewportControls. `ViewportControls.tsx`: a **Sizes** button (`aria-pressed`) in the
  Grid/Origin/Guides group, titled "Show the selection's overall width, height and depth".
- Selection and hidden ids are read as the raw arrays from the store and derived in a `useMemo`, never by a selector
  that returns a fresh array (inv 43, inv 55's crash).

## 8. Tests and checks

Unit (`liveDims.test.ts`):
- `value` equals `max − min` exactly, per axis, on a box with non-round numbers.
- Every point of every line lies outside the box by at least `g − 1e-9` along its push axis. The bound is the
  test's own box, not a number the code produced (inv 23). Mutation: drop the push, or use the wrong sign, and the test
  fails.
- Flipping the camera across a face moves that axis's lines to the other face (the octant), and nothing else changes.
- `edgeOn`: 10° off the axis is skipped, 20° off is kept.
- A leaning-part case through `partsBounds`: the value is the leaned box, not `length`.
- The selection's box helper (`liveBox(doc, selectedIds)`) counts a hidden child of a selected assembly, the same as
  `itemExtents`.
- ViewportControls: the Sizes button toggles `aria-pressed` (the existing controls test pattern).

Browser (the user's Chrome over the tunnel, dev server, `docs/browser-verification-live-dimensions.md`):
1. Select one part: three lines and the right numbers, against Properties and the Tape tool.
2. Select an unturned assembly: the box matches the Plans sheet's overall dimensions and Stretch's Overall size. A turned
   one matches Stretch's (the sheet's width and depth swap, §2).
3. A Gizmo resize drag: the number changes live, and the drag is no slower (feel and an FPS look).
4. Orbit: the lines move to the near faces, and the Front/Side/Top views skip the edge-on axis.
5. Open the Plans sheet and a dialog: no label shows over them.
6. Sizes off; Explode above 0; Tape tool; Save image: nothing drawn in each case.
7. A metric project: whole mm.
8. The colour, by eye, chosen by the user.

`npm run build` (typecheck) and the full `npm test` before merge. No perf-guard threshold changes.

## 9. Left to the builder

Exact gap and over-run values after a browser look. Whether the extension lines are solid or dashed. Label offset off
the line, if the midpoint label covers the line badly.

## Amended (build)

These are Claude's calls, made in the plan and in the browser check. **The user approved A1–A4 on 2026-10-31, and kept world sizes (§3).**

- **A1. No ticks** (plan). Each extension line runs `EXT_OVER` past its dimension line, which marks the end.
- **A2. Square-on views push OUTWARD from the piece** (browser). In the Front view, the camera stood left of the
  right side's centre, so "the near X face" put its height line *inside* the cabinet. On X or Z, when the view is within
  15° of square-on to that axis, the side is now the side of the whole piece's centre that the selection's centre is on
  (`sideFor`). A tie, such as the whole piece selected, keeps the camera's side.
- **A3. Height stands on the near Z edge when depth is edge-on** (browser). With no depth line, there is no corner to
  avoid, and in perspective the far edge projects inward over the part.
- **A4. No push along the view axis** (final review). In orthographic, a line pushed along the axis you look down
  lands exactly on the part, with no gap. In the Side view, depth and height were both pushed along X, and in the Front
  view, width was pushed along Z. Now, when a line's push axis is edge-on, width and depth push **down** below the box,
  and height pushes out along Z from the near Z face. Checked live: a Shelf in orthographic Side and Front.
- **Test note.** `liveBox` takes no hidden input, so "hidden parts count" holds by construction, not by a test: nothing
  passes `hiddenIds`. The agreement with `itemExtents` is the test (spec §8's line is narrowed to that).
- **Cost note (record-only).** `LiveDims` recomputes the whole piece's box on each document change for `sideFor`. On a
  project with leaning parts that is a cached-bodies vertex walk. It is not measured as a problem.
