# Through Splines and the Spline Material (fu 767, fu 770) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A miter slot may be THROUGH (schema 40): it runs the whole miter face and out through both width faces, including
through a rabbet. Spline the miters cuts through slots on request, and the spline shows as wood at the edges. Any spline,
stopped or through, may be of a picked material, which is listed, bought and weighed as that material.

**Architecture:**
- **Two new optional keys on `MiterSlot`.** `through?: true` (with the stopped-only keys `stationFrom`/`station`/`long` absent)
  and `material?: string`. Everything is gated on presence, so a project without either is byte for byte as before.
- **Geometry stays in `miterSlots.ts`.** `slotPrism` gains the through branch (a parallelepiped bounded by the width faces).
  `throughSlotPieces` subtracts rectangular cut regions into convex pieces.
- **The decider stays `miterSlotFaults.ts`.** It gains the through rule.
- **The joint, the spline and the planner stay in `splines.ts`.** It gains condition 0, the through blank, the per-part spline
  fills used for weight, and `throughSplineHalves` for the viewport.
- **Weight** (`weight.ts`, `cutlist.ts`) adds each part's spline fills where a material is stored. **Buying** (`purchase.ts`)
  gains spline-only materials.

**Tech Stack:** TypeScript, Vitest, React, react-three-fiber. The viewport has no unit tests by design, except pure helpers.

**Spec:** `docs/superpowers/specs/2026-11-04-sloyd-through-splines-design.md` (APPROVED 2026-11-04). Its §§ and calls C1–C16 are
cited below. Read it, and chunk 1's spec `2026-11-03-sloyd-splined-miters-design.md` with its Amended SM-R1–R17. Before touching
their areas, read in `docs/invariants.md` invs 18, 40, 43, 44, 45, 46, 48, 49, 51, 63, 67 and 68, plus `docs/module-map.md`'s
per-file rules for every file you modify.

## Global Constraints

- **Branch:** `through-splines` off master (`2c569cea` or later). Merge locally with `--no-ff` at the end; no PRs.
- **SCHEMA 40.** `CURRENT_VERSION` goes 39 → 40. The 39→40 step adds nothing.
  - `docs/versioning.md` row, in spec §7's words: "a build one version back would drop every through slot on load and on save",
    and a stopped slot's `material` silently.
  - The rollback boundary becomes `f2095c1a` (refuses 40).
- **Identity (G5).**
  - A stopped slot has no `through` key (never `false`, never `undefined`).
  - A slot with no picked material has no `material` key.
  - Every existing snapshot, sha pin and exact weight test stays unchanged, in particular `cutlist.splines.test.ts`'s
    `withSplines.pounds toBe plain.pounds` and `drawingIdentity`.
- **Stored shape (spec §3).**
  - A through slot is exactly `{ id, end, through: true, insetFrom, inset, short, depth }` plus an optional `material`.
  - A stopped slot is chunk 1's nine keys plus an optional `material`.
  - The planner writes `insetFrom: 'min'` (C13) and the same `material` on both slots of a pair, or neither.
- **Tolerances.** Geometry agreement to 1e-9. `TOUCH` for faces and mouths. `HOLE_EPS` on every plane, and on the width-face
  exemption.
- **Rounding.** The through blank's `long` is rounded UP to the grid: 1/16", or 1 mm in a metric project, the planner's
  `AutoRules.per`. It is computed in each part's OWN face frame (§5.1, C9), never from world corners. Nothing else new is rounded.
- **Copy.** All new strings go in `src/document/splineText.ts`. The spec's drafts are the starting text and are copy-review
  candidates.
- **Refusals and undo.** Every refusal is decided before `edit()`, and there is one undo entry per action.
- **Mutate every refusal and exemption test** (drop the rule, see red). Record each mutation in the task's commit message.
- **Gates.** `npm run build` is the typecheck gate. Run `npm test` alone before each code commit; re-run a timing-guard file quietly
  if it flakes.

## Review Focus

1. **Widening a through-splined frame's rails** (Properties width). The slot stays through and follows the face. Both parts
   widened alike stay a joint; one widened alone breaks condition 3 and the rail reads unsupported. Test in Task 6.
2. **A mirrored copy of a through-splined box** (`copyMirrored`). The corners are still through joints. A width mirror flips no
   flag on a through slot, and the stored form has no `stationFrom`. Test in Task 2 (stored form) and Task 6 (joint).
3. **Removing the last walnut spline.** A custom spline material used only by slots is pruned when the last such slot goes
   (`pruneMaterials` in `edit()`), and kept while any slot uses it. Test in Task 2.
4. **A metric project, through.** Depth in whole mm, and the blank's long rounded UP to a whole mm. Test in Task 7.
5. **Undo after a through Spline the miters with a picked material.** One step leaves no `miterSlots` key and no stray custom
   material. Test in Task 7.

---

### Task 1: The stored form, loader, field table, schema 40

**Files:**
- Modify:
  - `src/document/types.ts`: `MiterSlot`, spec §3;
  - `src/document/document.ts`: `validateMiterSlots` ~800, `CURRENT_VERSION` ~327 and its harm comment;
  - `src/document/miterSlots.ts`: `MITER_SLOT_FIELDS`, `miterSlotValues`, `sameMiterSlot`, `copyMiterSlot`, `withMiterSlots`'
    order, `mirrorMiterSlot`, `lowerMiterSlots`, `miterSlotSignature`;
  - `docs/versioning.md`.
- Test: `src/document/miterSlots.test.ts`, `src/document/miterSlots.mirror.test.ts`, new `src/document/document.v40.test.ts`

**Interfaces:**
- Produces in `types.ts`, `MiterSlot` with:
  - `through?: true`;
  - `stationFrom?`, `station?`, `long?` (stopped only);
  - `material?: string` (a material id).
- Produces in `miterSlots.ts`:
  - `isThroughSlot(s: Pick<MiterSlot, 'through'>): boolean`, the ONE predicate;
  - `MITER_SLOT_FIELDS` gains `through` and `material`, still satisfying the table;
  - `miterSlotValues` appends each PRESENT key by name, `HOLE_FIELDS`' head-key pattern. A slot without the new keys returns
    exactly today's string.
- The rest of the codebase stops compiling wherever it reads `s.station`, `s.long` or `s.stationFrom` as numbers. Fix each site
  in the task that owns it. Within this task, a site outside these files may use a narrowing helper
  `stoppedRun(s): { stationFrom, station, long }`, which throws on a through slot. A TODO comment names the owning task. Task 11
  greps that every such TODO is gone.

- [ ] **Step 1: Write the failing tests.**
  - The loader round-trips a through slot, and a stopped slot with `material`.
  - The loader DROPS each of:
    - `through: false`;
    - `through: 'yes'`;
    - a through slot carrying `station` (and, separately, `long`, `stationFrom`);
    - a stopped slot lacking `long`.
  - An unknown `material` id DROPS the KEY and keeps the slot. "Unknown" means not a built-in and not in the document's
    `materials`, judged as a part's material is in `validateBoard`.
  - `miterSlotValues` on a chunk-1 slot equals the hard-coded chunk-1 string.
  - A schema-39 fixture loads to the same bytes. A document at 41 is refused.
  - **Mirrors** on `chiralPart`, a through slot: along `width` the slot is unchanged, with no `stationFrom` key added; along
    `length` and `thickness` it flips. `lowerMiterSlots` inverts it exactly, and `material` is carried.
  - Field-table mutation: dropping `through` or `material` from the table fails `tsc` and changes `sameMiterSlot`.
- [ ] **Step 2: Run** `npx vitest run src/document/miterSlots.test.ts src/document/miterSlots.mirror.test.ts src/document/document.v40.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `withMiterSlots` sorts by `end`, then the stopped slots by `station`. A through slot sorts first at its end; it is alone there
    when fault-free.
  - Bump to 40 and add the versioning row.
- [ ] **Step 4: Run** the files and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(splines): through slots and the spline material stored (schema 40, fu 767, 770)`.

### Task 2: The silent sites, re-walked; `materialUses`

**Files:**
- Modify:
  - `src/document/links.ts`: `sharedOf`, `sharedPatch`, `sameShared`;
  - `src/document/shapes.ts`;
  - `src/document/treeEdit.ts`: `valueOf`, `changedKeys`, `withShapeFeatures`, `lowerOwnMirror`, `storedValue`, `groupSignature`,
    the deep copy;
  - `src/document/treeOps.ts`, `src/document/frames.ts`;
  - `src/document/materials.ts`: `materialUses`.
- Test: `src/document/treeEdit.miterSlots.test.ts`, `src/document/links.test.ts`, `src/document/materials.test.ts`

**Interfaces:**
- `materialUses(doc)` adds every slot `material` on `doc.boards`, every definition's boards and every Shape's `miterSlots`.

- [ ] **Step 1: Write the failing tests.** Each uses a through slot carrying `material`. Chunk 1's §9.1 list:
  - a mirrored instance's write-back stores the lowered form (no `stationFrom` appears);
  - Link and `resolveBoard` carry both keys;
  - `sameShared` reads a through slot and a stopped slot of equal numbers as DIFFERENT;
  - `groupSignature` distinguishes through from stopped, and `material` from none;
  - Group and Ungroup never share the array.
  - `pruneMaterials` KEEPS a custom material used only by one slot (on a part; on a Shape; in a definition) and drops it once that
    slot is removed. This is Review Focus 3.
- [ ] **Step 2: Run** the three files. Expected: FAIL where a site spreads or compares field by field.
- [ ] **Step 3: Implement** each failing site with an explicit branch.
- [ ] **Step 4: Run** the files, `npm run build`, then the full `npm test` (identity).
- [ ] **Step 5: Commit** `feat(splines): through slots and spline materials through links, write-back and pruning`.

### Task 3: The through prism, the hull fix, `throughSlotPieces`

**Files:**
- Modify: `src/document/miterSlots.ts`
- Test: `src/document/miterSlots.frame.test.ts`, new `src/document/miterSlots.through.test.ts`

**Interfaces:**
- `slotPrism(b, s)`, through branch (spec §4):
  - The mouth is `[0, U] × [b0, b0 + short]` in (u, v), with `b0` from `inset`/`insetFrom`.
  - Each floor corner is that mouth corner moved `depth` along n and then along u onto ITS width plane: the plane the mouth
    corner lies on, width 0 for the −u corners and `b.width` for the +u corners. That shift is `depth · (n·e_W) / (u·e_W)`
    taken negative, so the floor corner's width coordinate equals the mouth corner's.
  - The corner order is `SIGNS`' order, as now.
- `slotHull(b, s)` passes `sub(floor[0], mouth[0])` as the wall-edge axis to `hullOf`, for EVERY slot. For a stopped slot that is
  `depth·n`. The separating-axis test only uses directions, so stopped results are unchanged; the existing tests pin it.
- `throughSlotPieces(b: Board, s: MiterSlot): ConvexPiece[]` where `ConvexPiece = { planes: Plane[]; verts: V3[]; volume: number }`:
  - Start from the prism as six planes (`prismPlanes` without the push).
  - For each rectangular region of `stockChecks(b).regions` whose box touches the prism's box, replace every piece `P` by
    `P ∩ outside(face i) ∩ inside(faces 1..i−1)` for the region's six faces i, dropping empty pieces.
  - A piece's `verts` are the intersection points of every three of its planes that satisfy all of them (to 1e-12). Its `volume`
    is from the hull of `verts`, tetrahedra from its centroid.
  - For a stopped slot, or when no region touches, the result is one piece, the prism.

- [ ] **Step 1: Write the failing tests.** Use `splineFixtures`' frame (45°), the 30° frame, the box (case) and the scarf.
  - The through mouth equals a stopped slot's at `station 0, long U` to 1e-12.
  - Each floor corner's width coordinate is within `HOLE_EPS` of 0 or `b.width`.
  - On the case miter the floor is `mouth + depth·n` (no shear).
  - The prism volume equals `U · short · depth` to 1e-12.
  - **Hull:** a separated pair (a bore just clear of the sheared floor's corner) that `hullOf(..., n)` wrongly calls meeting, and
    the fixed axis calls clear. Mutate: restore n, see red.
  - **`throughSlotPieces`** on `rabbetedFrameParts()`, a centred 1/8" kerf at depth 3/8:
    - the piece volumes sum to `prism volume − overlap volume` (compute the overlap independently, as the rabbet box ∩ prism
      by direct integration in the face frame);
    - every vertex is outside the rabbet's open interior;
    - with no rabbet, one piece.
- [ ] **Step 2: Run** the files. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the files and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(splines): the through prism and its pieces through a rabbet`.

### Task 4: The through fault rule

**Files:**
- Modify: `src/document/miterSlotFaults.ts`, including `finiteSlot`
- Test: `src/document/miterSlots.faults.test.ts`

**Interfaces:**
- `miterSlotFaults(b, s, bandTypes)` for a through slot (spec §4, §4a):
  - `size`: `short` or `depth` not positive, `inset` negative, any number non-finite.
  - `off-face`: `inset + short > V + EPS`, or a mouth corner below another angle cut's plane.
  - `breaks-out`: today's test, except that the zero-skin clause skips a floor corner whose width coordinate is within `EPS` of
    0 or `b.width`. It still faults any corner past a width face by more than `EPS`.
  - `meets`: today's terms minus `checks.regions`, plus a fault when `throughSlotPieces` is non-empty but none of its pieces has
    a vertex on the mouth plane with positive mouth area left. The builder picks the exact test; the spec's case is the regions
    removing the whole mouth.
- A stopped slot's path is unchanged.

- [ ] **Step 1: Write the failing tests.**
  - The planned-shape through slot on the frame, box and scarf: no faults.
  - Each kind mutated: `inset` so that `inset + short > V`; a chamfer clipping the mouth corner (`off-face`); `depth` past the
    part (`breaks-out`); a bore across the kerf (`meets`).
  - **Width-face exemption:** the same floor corner pushed `2·EPS` past the width face is `breaks-out`. A STOPPED slot whose floor
    corner lies on a width face is still `breaks-out` (SM-R3 intact). Mutate: remove the exemption, see red on the clean case.
  - **Rabbet (§4a):**
    - a through slot across `rabbetedFrameParts`' rabbet has no fault;
    - a stopped slot there is still `meets`;
    - a region that removes the whole mouth is `meets`.
    - Mutate both ways.
  - `addedMiterSlotFaults` is unchanged for stopped slots (the existing tests).
- [ ] **Step 2: Run** the file. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the file, `npm run build`, then the full `npm test`.
- [ ] **Step 5: Commit** `feat(splines): the through fault rule, the width-face exemption and the rectangular-cut waiver`.

### Task 5: Lines, drawings, section, snap points

**Files:**
- Modify:
  - `src/document/miterSlots.ts`: `miterSlotLines`;
  - `src/document/holeDrawing.ts`: `miterSlotDrawingSegments` ~388;
  - the section-cap and snap-point slot readers (grep `slotPrism`, `slotPlanes`, `miterSlotLines`).
- Test: `src/document/miterSlots.lines.test.ts`, the drawing test beside `holeDrawing.ts`

**Interfaces:**
- `miterSlotLines(b, s, clean)`, through slot: the prism's segments, then each segment minus every rectangular region box (a
  segment minus a box is zero, one or two segments), in clean and faulted paths alike. A faulted slot is also clipped to the
  stock planes, as now.
- `miterSlotDrawingSegments` for a through slot always takes `miterSlotLines` (never the raw prism). With `visibleOnly`, it still
  draws the segments lying ON a width face (both endpoints within `HOLE_EPS` of width 0 or `b.width`): the u-end walls and the
  floor's u-end edges (C11).

- [ ] **Step 1: Write the failing tests.**
  - On the plain frame, through: the lines include both u-end walls, lying on the width faces.
  - On the rabbeted frame: no segment point lies inside the rabbet's open box.
  - `visibleOnly` includes the width-face segments for through and NOT for a stopped slot (unchanged).
  - `drawingIdentity` unchanged.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Section caps keep subtracting the whole prism (C12); confirm the through prism's planes reach them.
  Snap points stay mouth corners and centre.
- [ ] **Step 4: Run** the files, `npm run build`, then the full `npm test`.
- [ ] **Step 5: Commit** `feat(splines): through slot lines and drawings`.

### Task 6: The joint, the through blank, the material, the halves

**Files:**
- Modify: `src/document/splines.ts`: `isSplinePair`, `splineOf`, `worldSlot`; new `throughSplineHalves`, `splineFills`
- Modify: `src/document/cutlist.ts`: `splinesOf`, which needs the units for the round-up (`doc.units`)
- Test: `src/document/splines.joints.test.ts`, `src/document/cutlist.splines.test.ts`, new `src/document/splines.through.test.ts`

**Interfaces:**
- `isSplinePair` condition 0: `isThroughSlot(x) === isThroughSlot(y)`. `WorldSlot` carries `through`.
- `splineOf(doc, j, k)` returns `{ long, width, short, material, through }`:
  - `material = sa.material ?? a.material` (C16);
  - for a through pair, `long` is the §5.1 own-frame union, rounded UP: per side, its floor's u shift `s` signed in the shared
    world u (side a's u direction), so `long = ceilTo(U + max(0, sa, sb) − min(0, sa, sb))`, with `U` side a's;
  - a stopped pair is unchanged.
- `throughSplineHalves(flat: FlatDocument): Map<string, { pieces: ConvexPiece[]; material: string }[]>`: keyed by the flat
  board id; for through pairs only; the pieces are `throughSlotPieces` of that part's slot, board-local.
- `splineFills(flat: FlatDocument): Map<string, { volume: number; material: string }[]>`: keyed by the flat board id; ONLY pairs
  whose `sa` carries a `material`; each joined slot's filled volume.
  - Stopped: `long·short·depth`.
  - Through: the sum of `throughSlotPieces` volumes.
- The Splines row's line names the through spline `trim flush` (draft §5.1). Row key: `material`, `long`, `width`, `short` and
  `through`.

- [ ] **Step 1: Write the failing tests.**
  - Condition 0 mutated: a through and a stopped slot with equal mouths are no joint.
  - Blanks:
    - box (case), `long === W` exactly;
    - 45° frame, `long === ceilTo(U + depth)`;
    - scarf at ratio 1 and tan 30°, `long === ceilTo(U + sa + sb)` with the measured shears (2.8713 at ratio 1, unrounded);
    - four identical frame corners make ONE Splines row `4 × …`. Mutate: compute from world corners, see 3 rows.
  - Material: `sa.material` wins; absent falls back to part a's.
  - Review Focus 1: a through frame with both rails widened stays four joints; one rail widened alone loses its two corners
    (`unsupported` in `checkDesign`).
  - Review Focus 2: a `copyMirrored` through box keeps four joints.
  - The through-splined upright frame and box check clean.
  - `throughSplineHalves`: empty for stopped pairs and for an unpaired through slot; two halves per through pair, corners equal
    `slotPrism`'s.
  - `splineFills`: empty with no stored material (so weight is untouched); the rabbeted frame's through fill equals
    `throughSlotPieces`' volume sum.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the files, `npm run build`, then the full `npm test`.
- [ ] **Step 5: Commit** `feat(splines): through joints, the trim-flush blank, the spline material`.

### Task 7: The planner, Through and the material

**Files:**
- Modify:
  - `src/document/splines.ts`: `SplineFields`, `splinePlan`, `worldSlot0`, `storedForm`, `agree`;
  - `src/document/splineText.ts`: the new refusals and the note;
  - `src/store/store.ts`: `splineMiters` passes the fields through.
- Test: `src/document/splines.plan.test.ts`

**Interfaces:**
- `SplineFields` gains `through: boolean` and `material: string | null` (null means `Same as the part`).
- With `through`:
  - Count is forced to 1, and stops are ignored.
  - Depth Auto is unchanged.
  - Each side writes `{ end, through: true, insetFrom, inset, short, depth }` in stored form (the `sideAt` thickness flip as
    `worldSlot0` does now; no width flip).
  - `agree` compares the through form by `end`, `through`, `insetFrom`, the numbers and `material`.
- With `material`:
  - It is written on both sides' slots, stopped or through.
  - Refuse an id not in `catalogOf(doc)` with `SPLINE_MATERIAL_UNKNOWN`. This is unreachable from the panel; it is a guard.
- New text in `splineText.ts`:
  - `splineThroughLengths(a, b)`: spec §6's first refusal;
  - `splineThroughMeets(name, end, kind)`: §6's second, where `kind` is a short noun from the decider's diagnosis (`cut`, `hole`,
    `joint`, `edge profile`, `band`), or a generic sentence;
  - `splinedThroughNote(corners)`: `Splined N corners with through splines`.
- The u-run refusal: the two sides' face u runs (`r`) must each be the WHOLE face (`[0, U]` within `TOUCH`) and equal, else
  `splineThroughLengths`.

- [ ] **Step 1: Write the failing tests.**
  - Through on the frame, box, scarf and rabbeted frame: the recogniser assertion holds, and one undo entry.
  - The rabbeted frame, stopped, still gets SM-R14's stops (unchanged).
  - Each new refusal, mutated:
    - unequal widths at 45° give `splineThroughLengths`;
    - a bore across the kerf gives `splineThroughMeets`.
  - A typed count of 3 with through still writes one slot per side.
  - Material: both slots carry it; `null` writes no key. A two-species corner with `null` makes the spline part a's; with
    Walnut picked, both slots store walnut.
  - Review Focus 4: metric, through, depth in whole mm and the blank long a whole mm (via `splinesOf`).
  - Review Focus 5: undo leaves no `miterSlots` key and no custom spline material.
  - A Shape's two users get equal through slots (`agree`); a definition across the boundary refuses (C14), as stopped does.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the file, `npm run build`, then the full `npm test`.
- [ ] **Step 5: Commit** `feat(splines): Spline the miters cuts through slots and picks the spline material`.

### Task 8: Weight and Buying

**Files:**
- Modify: `src/document/weight.ts` (`summarise`, `weightOf`, `selectionWeight`), `src/document/cutlist.ts` (the per-piece weight
  ~553), `src/document/purchase.ts` (~439)
- Test: `src/document/weight.test.ts`, `src/document/cutlist.splines.test.ts`, `src/document/purchase.test.ts`

**Interfaces:**
- Weight (spec §6a, C13): a part's weight gains, per entry of `splineFills(flat).get(id)`, `pounds(volume, ρ_spline) −
  pounds(volume, ρ_part)`.
  - A spline material with no density adds that material to `unweighed`.
  - `summarise` takes the fills map. The cut list's per-piece weight takes the same map, so the total stays the sum of its groups.
- Buying: the material set is `list.groups`' materials ∪ `list.splines.pieces`' materials. A spline-only material is bought by
  its own mode (board foot, sheet, by the piece), with the existing per-thickness spline lines and notes.

- [ ] **Step 1: Write the failing tests.**
  - The existing exact equality (no material stored) is unchanged.
  - A maple frame with walnut splines:
    - each part's weight equals `woodVolume·ρ_maple/1728 + Σ fill·(ρ_walnut − ρ_maple)/1728`;
    - the cut list total equals the sum of its groups exactly;
    - `selectionWeight` of one rail equals its row.
  - A spline material without density names it in `unweighed`.
  - Buying a walnut-splined maple box in board-foot, sheet (a plywood spline) and by-the-piece modes: a line for the spline
    material in each. Mutate: drop the union, see the line vanish.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the files, `npm run build`, then the full `npm test`.
- [ ] **Step 5: Commit** `feat(splines): splines weighed and bought as their own material`.

### Task 9: The panel, Properties and the text readers

**Files:**
- Modify:
  - `src/panels/SplineMiters.tsx`: a `Slots` select (`Stopped` / `Through`) and a `Spline` material select (`Same as the part`,
    then `catalogOf(doc)`'s materials by label);
  - the Properties `Miter slots` list (grep `MITER_SLOTS_HEADING`);
  - `src/document/splineText.ts`: `miterSlotLine`, `miterSlotKeyText`, `slotFaultNote`, the diagram note.
- Test: `src/panels/SplineMiters.test.tsx`, `src/document/splineText.test.ts` (create if absent)

**Interfaces:**
- Through hides Count and both Stop fields, and the stops note. Kerf and Depth stay.
- New strings:
  - `SPLINE_FIELD_SLOTS = 'Slots'`, `SPLINE_SLOTS_STOPPED = 'Stopped'`, `SPLINE_SLOTS_THROUGH = 'Through'`;
  - `SPLINE_FIELD_MATERIAL = 'Spline'`, `SPLINE_MATERIAL_SAME = 'Same as the part'`.
- Bench line for a through slot: `Through spline slot <kerf>, <depth> deep, in the miter at <Part>'s length <end> end`. Plans key:
  `Through spline slot <kerf>, <depth> deep`. Properties: `Through slot <kerf>, <depth> deep`.
- A picked material is named in the Properties row (draft: `, <material> spline`).

- [ ] **Step 1: Write the failing tests.**
  - Panel:
    - Through hides the three fields;
    - submitting Through and Walnut calls `splineMiters` with `through: true, material: <walnut id>`;
    - the default submits `through: false, material: null`.
  - Text: each through line, hard-coded. The stopped lines are unchanged.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the files, `npm run build`, then the full `npm test`.
- [ ] **Step 5: Commit** `feat(splines): the Slots and Spline selects, through words`.

### Task 10: The spline drawn as wood (viewport)

**Files:**
- Modify: `src/viewport/BoardMesh.tsx` (draws its halves), the component that renders BoardMesh per part (a memo over
  `throughSplineHalves(flat)`, passed down per flat id)
- Test: none (viewport, by design). The pure helper is Task 6's.

**Interfaces:**
- BoardMesh takes `splineHalves?: { pieces: ConvexPiece[]; material: string }[]`. It defaults absent, and an absent prop renders
  exactly as now.
- Each piece is a convex mesh from its `verts` (a hull triangulation; the builder may use three's `ConvexGeometry`).
- The material's base colour comes from the catalog, flat with no texture, with
  `polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4`.
- The mesh sits inside the part's group, so explode, hide, X-ray fade and the section plane follow (spec §5.2).
- The memo keys on the document object, so there is no rebuild for a view-state change.

- [ ] **Step 1: Implement.**
- [ ] **Step 2:** `npm run build`, and the perf guards (`npx vitest run` on the perf files) are quiet.
- [ ] **Step 3: Commit** `feat(splines): through splines drawn as wood`.

### Task 11: Records, browser check, merge

**Files:**
- Modify:
  - `docs/invariants.md`: inv 68 in full, plus inv 63's and 49's additions (spec §8);
  - `CLAUDE.md`: inv 68, 63 and 49 condensed; the Status block; the homes table row for miter slots, adding `throughSlotPieces`;
  - `docs/module-map.md`, `docs/versioning.md`, `docs/rounds.md` (row, rollback table: `f2095c1a` refuses 40);
  - `docs/follow-ups.md`: fu 767 and 770 closed with branch and commit; new entries per spec §9; CLAUDE.md's open list;
  - `docs/feature-gaps.md`, the angled-parts row;
  - the spec's `## Amended (build)` list.
- Create: `docs/browser-verification-through-splines.md`

- [ ] **Step 1:** Grep that no `stoppedRun` TODO from Task 1 remains. Run `npm run build` and the full `npm test`.
- [ ] **Step 2:** Run the whole-branch review (`superpowers:requesting-code-review`) and fix its findings.
- [ ] **Step 3:** Browser check in the user's Chrome on `localhost:5199` (spec §11). Leave the test projects in place. The cases:
  - a walnut-through-splined mitered box;
  - a rabbeted picture frame;
  - edges, X-ray, section (void, C12) and exploded;
  - Plans and the cut list;
  - one undo;
  - the spline's shade, shown to the user and asked about.
- [ ] **Step 4:** Write the records. Merge `--no-ff` to master, verify the merged tree (`npm run build`, `npm test`), and delete
  the branch.
