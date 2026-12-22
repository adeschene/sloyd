# Sloyd — invariants, condensed

> Moved out of `CLAUDE.md` on 2026-12-12, unchanged. This is the middle tier of three:
> `CLAUDE.md` carries each invariant's one-line headline and every PROHIBITION verbatim;
> this file carries each one condensed; `docs/invariants.md` carries the FULL text (find inv N with
> `grep -n '^N\. ' docs/invariants.md`; it is ~700KB, read the range, not the file).
> Keep all three in step: when an invariant changes, change its full text first, then its condensed
> text here, then its headline (and any PROHIBITION, verbatim) in `CLAUDE.md`. A mismatch is a bug:
> reconcile, never trim the full text to match a summary. **Never renumber.**

Each cost real debugging. The numbers are cited from code, specs and `docs/follow-ups.md`.

1. **The document is the source of truth.** No component holds geometry state not derived
   from it; nothing writes a Three.js transform as a way of recording a change.
2. **`position` is the min corner.** `boardCenter` bridges to centre-origin meshes.
   `reorientedPosition` is the only home of the reorient pivot and takes the whole patch
   (post-patch extents). Feature fields (which: the full text) are absent from the reorient predicate (they move nothing),
   so they have their own store actions; a LEANING part's resize or turn keeps its pivot instead (inv 57). A future tool that moves *and* turns in one gesture must carry its own `position`
   in the same patch.
3. **The `dragging` ref guard in `Gizmo.tsx`**: never sync the document into the proxy
   mid-drag (jitter/drift); the pre-drag capture-phase resync keeps it.
4. **Gesture snapshots are lazy** — taken on the first `edit()` in a gesture, never in
   `beginGesture()`, or undo gets no-op entries.
5. **A field with a local draft (`DimensionField`, `NameField`) skips adopting external
   changes while focused, so blur must resync from the stored value and must not commit
   when untouched.** Stored values are exact; display rounds. A MIXED field (`value: null`)
   must write nothing on an untouched blur; its test asserts the error state too. **A settled field shows the STORED
   value**; a typed field owns its refusal (R7; R13).
6. **`add_header` does not merge across nginx levels** — `security-headers.conf` is
   `include`d in every block.
7. **`autoSave` must never throw**; it reports via `storage.available`.
8. **Names are unique among SIBLINGS** (the parts and assemblies of one container),
   enforced at add, duplicate, the name commit, Group, Ungroup and `migrateDocument`. Any
   new call site adding a part passes its name through `uniqueName`. New assemblies are
   `Assembly N`. **The separator glyph `›` is reserved: `cleanName` turns it into `>` where a
   name is WRITTEN (`renameItem`, Generate), and PROHIBITION: never in `uniqueName`,
   `dedupeNames` or on load** (why: the full text).
9. **`NameField` commits once, on blur or Enter — never per keystroke**; an emptied name
   reverts; `onCommit` returns the *stored* name.
10. **The gizmo clamp writes `size` before `updateMatrixWorld`, never `handle.scale`
    after**; two-sided, with a floor (`GIZMO_MIN_CAP_INCHES`).
11. **Migration steps run on raw data, before `validateBoard`, in version order**, because
    the validator's fallbacks are legal-but-wrong values. Upgrade first, validate second
    (the two exceptions: Versioning).
12. **Grain textures are cached and never disposed; per-board variation lives in the `uv`
    attribute, never on the texture.** Offset is zeroed on a `fit` axis.
13. *Retired in v3* (the reason: `docs/invariants.md`). Number kept.
14. **`bandRadius` is `hypot(d, k·delta)`**; u is seamless by that, v by folding about the
    pith line. `grainTexture.ts`'s `woodCut` comment is the statement — agree with it.
15. **Anything memoising on what `boardUVs` reads keys on `boardUVSignature`, never a
    hand-written field list.** The signature is the same for every solid of a board, so
    don't cache per solid on it alone. A dep entry over a value nothing subscribes to is
    the same failure. It includes every hole row and curve. Bands are NOT in it: BoardMesh's memos add
    `bandViewSignature`, because a band type edit keeps the board object; a mortised or slotted part adds `bandReadSignature` (a faulted band too); key and spline halves key on `halvesSignature`, never the map's identity.
16. **Edge lines come from `edgesOf`'s three-way choice (read as `partGeometry(b).edges`; `boardEdges` is its uncached test seam), not from the solids. A marker or line must sit on a feature that is actually drawn.** No facet lines: a
    hole draws rims, never wall facets; a curve its outline, a through line only at a SHARP vertex; a stopped profile's run-out, a swept profile,
    a round tenon's round side, a ROUND rect tenon's arc (`rectTenonSmoothPair`, both paths; silhouettes from its stadium) and a TAPERED round tenon's cone (`tenonSmoothPair`; silhouettes `taperedTenonSilhouettes`) draw none. **A run-out joins only faces of its own path end**. **The fast swept edge path skips
    edges but never faces**. Glue seams (fu 562) are NOT edges: they come only from `glueSeams.ts` (a stored glue-up's strip planes sliced through the part's own bodies), sit only on the part's surface, and are never part of `edges`, `visible` or `hidden`. Their snap points (fu 1075, seam snaps spec) come only from `capSnaps.ts`' `sectionSnapPointsFor`: a corner where a drawn sharp line crosses a seam at a turn of it, or at an open end (an end band), and an edge-mid at the middle of a straight run between two of those; never from a bore's rim or wall.
    Two curves' tangent joins on ONE line (a turned rung's four, a bullnose) are smooth too: no line along it (`smoothLines`, fu 477).
17. **UVs are parent-relative and `FIT` resolves against the board, not the solid**, so
    figure runs continuously across a cut.
18. **On the cut list, stock dimensions collapse at display precision; cuts match
    EXACTLY.** Round what is bought, never what is machined.
19. **`LABEL_SIZE` has one home (the `<svg>` attribute); CSS never sets a font-size on
    diagram text, and `--font-num` must stay monospace.** The measured string and the drawn
    string must be the same string: assemble it in the module that builds it
    (`nesting.ts`, `diagram.ts`), never in the component. A non-ASCII glyph must be
    measured in a browser before it is trusted. Hole and curve notes are HTML notes under the
    figure, never measured SVG labels.
20. **`depthField.ts` is not `pocketCells`**: it assigns max depth per cell in 2D; it does
    not drop cells. An agreement test must assert the value the derivation computes, not
    just where it is non-zero.
21. **The empty-solids placeholder stays a mesh, not a wireframe** — a part you can see is
    a part you can click. Test by clicking the middle of a ghost face.
22. **`nesting.ts`'s fits-test carries an epsilon** because one side is computed (a running
    sum). Apply the tolerance that matches the arithmetic you actually have.
23. **The shelf-height guard is the SOLE enforcer of guillotine cuttability.** A test of a
    "cannot exceed its container" property must bound against a value the code under test
    does not produce.
24. **A held point (`grabbed`, `tapeAnchor`, `tapeHover`) holds a world position, so
    anything that moves the boards under it must drop it**, through `dropHeldIfGone`
    (guard-first). Three reasons to clear: the world moved; the feature underneath went
    (point-precise, `===`, AFTER `edit()`); the user retargeted (`grabbed` only, via `selectionPatch`).
    - **PROHIBITION: no selection write may clear `tapeAnchor` or `tapeHover`.**
    - `clearGuides` clears both tape fields; that licence is not to be extended.
    - At `updateBoard`, `grabbed` keeps a board-precise clause and the tape fields are point-precise; change neither.
    - The enumeration lives only at `tapeHover`'s declaration in `store.ts`; never restate it.
    - Guide ownership is `ownedByGuide`, never `owner.id` alone; `moveGuideLine` and `removeGuide` drop through ONE helper, `dropHeldOwnedBy`.
    - A held CAP point (fu 349) is judged under the CURRENT section, after an edit and on `setSection`. **PROHIBITION: never judge held points on a section change against anything but `sectionSnapPointsFor`, and never let a section change clear a point its part's `snapPointsFor` offers.**
25. **Exact moves are never rounded to the drag grid (`SNAP_INCHES`, or 1 mm in a metric project — `snapToGrid`)**: snap move, click-placed guide, a crossing of two AXIS lines, a typed line edit and an axis line's hit on a square face (the plane's own constant),
    ray-typed guide, axis-placed guide, copy in a row (k·step from the original), align and space evenly (from the first, never a running position; equal centres from the first centre; align to the floor, a value or a guide; a typed gap or pitch from the lowest), stretch (`δ` once, inv 64). Round what a free drag produced, nothing else; a free drag of a LEANING part
    rounds the DELTA, never a corner (`dragTarget`, inv 57). **A drag rounds only the axes it MOVED; an unmoved axis stays exact, and a still press writes nothing**.
26. **`grabbed` is a `BoardSnapPoint`**, so a guide-owned grab cannot be constructed. Do
    not add a runtime owner-type guard to `commitSnapMove`; the self-snap guard's
    `target.owner.type === 'board'` check is real and stays. `tapeAnchor`/`tapeHover` are
    wide `SnapPoint`s on purpose.
27. **Every window-level shortcut lives in `App`'s ONE keydown effect; any new `window`
    listener takes the modal flag (`modalOpen`) explicitly**, because `inert` cannot reach
    a window listener. `Viewport` gets it as `shortcutsSuspended`. The modifier test is
    part of the condition, not an early return, or Ctrl+Z is swallowed. `TapeReadout`'s own
    X/Y/Z branch is forced, not redundant. Text entry is what is TYPED into; the guard is
    `keepsKey`.
28. **`TapeReadout` stays unconditionally mounted** (it owns `tapeTyped`'s anchor-loss
    clear), and typed capture APPENDS. The displayed text and the next keystroke's effect
    must not disagree.
29. **`autoSave(id, doc)` takes the id as an argument, never adapter state.** The
    `activeId` dep entry is load-bearing (the edit-wins restore path, which makes a NEW project); do not remove it.
    **A load is not a save** (`committed`); a failed write is kept and blocks a switch (`writeFailed`); the rest: the full text.
    Every switch FLUSHES the pending write first. The pending record is `{ write, timer }`
    with `write` a thunk capturing the matched pair. **PROHIBITION: do not split it into
    refs, read `activeId` back in the flush, or put the id or doc back on the record.**
30. **`sloyd.autosave.v1` is never deleted and never written after adoption; adoption fires
    only when the index key is ABSENT** (raw `getItem`, before parsing). An unusable or
    newer index refuses and writes nothing (read-only, banner shown). A missing `activeId`
    or empty `projects` is not adoption.
31. **Write the project key, verify it reads back, THEN commit the index — in one
    primitive, `writeVerifiedProject`.** `autoSave` refuses an id with no index row. Every
    mutation reads through `readIndexForWrite` and refuses on an unusable index;
    `deleteProject` refuses before touching the project key, and hands back the first survivor that LOADS (read
    synchronously), never a blank stand-in; a key whose row failed to commit is removed.
32. **Every adopting handler bumps ONE `switchToken`; the last to start owns the
    outcome.** Never decline a second click. The token check sits on the same side as the
    persisted-id write (hence `createProject(…, { activate: false })` then
    `setActiveProject`). `onDeleteProject` is the documented exception; `deleteProject`'s
    index writes stay synchronous with its read. A switch blocked by a failed flush is not a decline (token first).
33. **Duplicate ids are repaired on LOAD by `takeId`; the FIRST keeps its id**, the later
    is re-minted (never all of them), and `seen.add` lives inside `takeId`. Scopes per id kind:
    `docs/invariants.md`. `/` in an id is re-minted, except a band or hardware type's (`takeRefId`). A guide with no id is dropped; a construction line (axis or oblique) shares `guides`' scope.
    References (`Instance.definition`, `ShapedBoard.shape`) are resolved by DROPPING the
    duplicate or the dangling part, never by re-minting. A future field pointing at a board by id
    breaks the single-pass repair — except `views[].hidden` and `views[].selection`, hints never repaired, and so is a placed dimension's `part` (inv 65).
34. **`gesturing`/`gestureSnapshotTaken` are store state so `replaceDocument` can reset
    them — the only reset.** **PROHIBITION: they must not join `restore`'s clear list, and
    no component may read either.** A test of this asserts an undo entry, never a flag.
35. **`FACE_AXES` carries each UV axis's SIGN, applied BEFORE the swap**, in the table
    itself, read back off a real `BoxGeometry`. A UV
    test must check an interior number (`uv − position/tileInches` constant per board), not
    only extremes. A sloped or chord face takes the plan of the world axis its normal is nearest
    (a tie to the cut's `face`).
36. **Generation never adopts a project**: `createProject(doc, { activate: false })` and
    nothing else. "Open when done" must call `openProject`.
37. **The generation history is append-only; `LlmMessage` is opaque so it stays that way.**
    Assistant turns go back verbatim (thinking and fallback blocks included); do not
    "clean" them.
38. **`overlap` and joinery's blockers/trims are measured between SOLIDS via `worldSolids`**
    (pocket-cell BOXES), never `solidWorldBox`; an ANGLED, CURVED or built-dovetail part is measured on real bodies
    (flat wood only — a sloped face is never a contact). Untapered results are byte-for-byte unchanged. Do not raise
    `TOUCH` to make joints pass; do not drop the check. **Holes are ignored** by every check, except the bores, mortises,
    slots (spline or biscuit, miter or face), kerfs and loose-tenon mortises of a recognised joint (invs 58, 66–71). **A built tenon's wood, tip included, is never a contact.**
    A LEANING part's only contacts are its LEVEL faces (±Y within 1e-9).
39. **Support means HELD: every part off the floor is resting, between (≥ 50% coverage of
    both faces of X or Z) or lapped (a broad face; a top contact only under the stated
    one-level conditions), and the piece must not tip.** **PROHIBITION: do not drop (c),
    the coverage threshold, or either half of the top-face clause.** One fault, one report.
    `groundedSet` is the ONE grounding walk. **Held WITHOUT me:** what holds a part must be held without it ((a)'s part below, (c)'s side lap; the
    inner test and `innerTop`: the full text). A LEANING part is supported only by RESTING on
    its level faces, or by a joint (d): nothing is held "between" or lapped onto one; an unlevelled one is not grounded. **(d) JOINED: a recognised joint (invs 58, 66–71; an EXACTLY joined cam-and-bolt joint, `camJoints`, never a stale one) holds either of its two
    parts, ONLY toward the floor** (`groundedWithout(i)`), any part, no coverage threshold; in the outer test NOT by a partner held only THROUGH the part (a partner that hangs anyway still holds).
    **SLIVER:** a part held only by HORIZONTAL (a)/(c) contacts (a vertical lap never) hangs when the centre of it and what it
    alone carries lies past its footprint AND it overhangs more than `SLIVER_RATIO` (3) × it; not when the piece tips; never a leaning part. **LOOPS:** unreached parts that hold each other up (SCCs of the holds graph) are one report per loop, unless
    another loop explains them (its loads).
40. **Anything deciding "same cut" derives from a field table checked by `satisfies`** —
    `CUT_GEOMETRY_FIELDS`, `ANGLE_CUT_FIELDS`, `HOLE_FIELDS`, `CURVE_FIELDS`, `PROFILE_FIELDS`, `BAND_FIELDS`, `TENON_FIELDS`, `DOVETAIL_FIELDS`, `RECT_TENON_FIELDS`, `MORTISE_FIELDS`, `MITER_SLOT_FIELDS`, `MITER_KEY_FIELDS`, `BISCUIT_SLOT_FIELDS` —
    every field but `id`, exact. Do not replace a table with a list in a function body or add an exclusion without
    a written reason. The cut list groups by them as a multiset, ids ignored; `sameShared` compares
    in order, ids included. `cutsThatRemoveStock` decides which cuts are compared; the resulting
    row split on exact dimensions is correct — do not round.
41. **Joinery has one converter (`pocketFor`), never adopts, and is blamed only for what it
    caused.** Problems compare by `kind` + `parts`, never message text. Every
    refusal is decided before ANY mutation, and every `resize` is pre-checked by
    `cutIntoEnd`. **ONE decider, `joineryRefusal(entry, …)`** (also called by Repair and a joined Refine). **A curve,
    profile or band is judged in the ORIGINAL frame, never on a mid-trial board.** Refine carries features onto its plain
    parts BEFORE `runJoinery` (inv 56); a conflicting joined Refine comes back UNJOINED, never joined over it. **A rect-tenoned,
    mortised, slotted, kerfed, face-slotted or round-tenoned part is LEFT ALONE** (fu 460: no whole-project round-tenon refusal); no pocket meets a mortise, slot, kerf or a round tenon's zone (`tenonZone`); no recipe unseats a seated tenon (pinned); a loose-tenoned or face-biscuited contact is never sent (`narrowSites`). **Joinery writes a loose tenon ONLY through
    `looseTenonPlan`/`applyLooseTenons`** (inv 71), at chosen contacts only; a skip is a note and repair feedback, never an introduced problem.
42. **A group move rounds the GROUP's min corner once and adds one delta
    (`moveGroupTo` → `translateBoards`); one selected part keeps the separate single-part
    path.** Do not unify them; do not round inside `translateBoards`. `selectionPatch` is
    the ONE writer of a user's selection change. A selection change mid-drag ends the
    gizmo's gesture and commits nothing. With `guideSelectionPatch` it is a PAIR, the ONE writer: parts OR guides
    OR one placed dimension (`selectDimension`, kept by `keptDimension` only while drawn, fu 618) (the rest: the full text). A group with a LEANING part rounds the delta instead (inv 57). `moveGroupTo`'s `moved` mask: an unmoved axis moves 0.
43. **Hidden-ness is view state with one gate, and a hide moves nothing.** The user's hide
    actions (parts and guides) go through `applyHidden` (one entry per run, the SAME `doc`, no autosave); `goToView` too, its own undo entry (its selection after the hide, through `selectionPatch`); the capture loop's show and restore (fu 541) through its NO-HISTORY mode. `selectionPatch`
    drops hidden ids — do not move that to callers. A hide is refused while `gesturing`. **PROHIBITION: no hide or show may clear `tapeAnchor` or
    `tapeHover`.** Never return `visibleBoards`' array (or anything built from it) from a selector; a selector may reduce
    it to a PRIMITIVE. Hidden parts are still in the cut list, joinery, checks, export and autosave. Consecutive hide/show
    toggles share ONE undo entry. A hidden guide is not drawn or snapped, through ONE `visibleGuides`.
44. **`axisFrame` is the ONE turn table; every part↔world crossing goes through its helpers**
    (`toWorldOffset` and kin). **Never `board[dim] - u` at a call site.** Nothing branches on
    `rotation`'s value except `axisFrame`, the migrations, `generated.ts`'s `orient` and
    Properties' Turn select. The one legitimate hand reflection is `mirrorCutAlong`; do not tidy it onto the helpers.
    Every posture shares ONE hand. **Every other feature reflects by FLAG FLIPS,
    never arithmetic on stations or coordinates**, each with an exact `lower…` inverse.
    Equivariance tests use `chiralPart` (and kin), never a symmetric fixture. A part's own mirror
    is the same flips along `mirrorDim`.
45. **A link is a SHAPE its users point to; shared fields are stored once.** `LINK_FIELDS` is the ONE shared/own
    table; `resolveBoard` the ONE place a shape is read into a part; `linksToShapes` the ONE label→shape builder, judging
    equality by `sameShared` only — never loosen it; `linkPlan` the ONE Link decider. Only when no candidate matches exactly, a twin's hole rows within `EPS`
    are SETTLED onto the representative's first (`settledOnto`, the full text; `sameShared` still judges). Shared-field edits are written to the
    Shape. A one-user shape dissolves. **`Board.link`, `repairLinks`, `dissolveSingletons` and `mates` propagation must not
    come back.** `mirrored` is OWN; `lean`, `tenons`, `dovetails`, `rectTenons`, `mortises`, `miterSlots`, `miterKeys` and `biscuitSlots` are SHARED (an empty list is a removal, never stored),
    and a shape-mate's patch carries ONLY what moves its min corner: `posture` and the three sizes; a LATER target of the same Shape is treated as a mate (one target per Shape carries the shared keys).
46. **The tree has ONE composition (`placeBoard`/`placeInstance`), ONE walk
    (`worldParts`), and every edit is written back through `treeEdit.ts`**, changed fields
    only, a moved position lowered as a delta. Path names come only from `flatDocument`.
    - **Two write-back rules: a Properties edit keeps the stored local position; joinery
      passes `keepWorld`.** Do not unify; a new caller picks one (a leaning part's resize is a third case, inv 57).
    - Write-back keys on the STORAGE target (`storageKey`), one edit per target; an edit in a definition moves every copy.
    - **A mirrored instance is a step inside the ONE composition**; write-back is its exact inverse (`lower`), and
      across a mirror a Link or posture edit refuses before any mutation. **A side is chain parity XOR the part's own flag (`sideAt`).**
    - A `lean` or feature-list key present as `undefined` REMOVES it (never stored).
47. **Exploded is read-only.** `explode > 0`: `edit()`, `undo` and `redo` are the gate (a saved-view write via `editViews`
    the one exception); actions with side effects outside `edit()` refuse at entry (`readOnly()`); `setTool` refuses all but
    Select; `setExplode` is the one writer; the mode (`explodeMode`, fu 257) is view state, one writer `setExplodeMode`, never in a
    saved view, passed by every reader to `explodeOffsets`; its directions come only from `jointDirections` (named recognisers, then `housings.ts`, which only the explode reads), no joint opening by more than one reach (`pullOf`, fu 1142). The UI lock is `EditLock`'s disabled `<fieldset>` around EDITING regions only; the
    explode offset is a render-time translation, never written back. **Drawings:** `drawView` takes lines from `partGeometry(b).edges`
    and `holeDrawingTagged`, occluders from the HOLE-FREE `worldBodies` (ONE exception, a head's inner ring: the full text); ONE facing test (`EDGE_ON`). Non-curved drawings
    are byte-for-byte unchanged (`drawingIdentity`).
48. **`boardBodies` is the ONE place angle cuts, curves, profiles, round tenons, dovetails and rect tenons become geometry, and bodies
    stay CONVEX; `pocketCells` is stock minus RECTANGULAR cuts only.** Anything that draws, edges,
    occludes or probes reads bodies (through `partGeometry`); anything that describes or joins
    rectangular cuts stays on `pocketCells`. A body no feature touches keeps its object/bytes. **A SWEPT profile's
    kept wood is BUILT, never its waste subtracted.** **The design schema defines part, direction and `vec3` ONCE in
    `$defs`; angle kinds and curves share ONE item shape (`angles`); a new design-form feature joins an existing item shape
    where it can — each new SHAPE costs grammar.** The wire form is not the internal form (`toWireDesign`).
49. **A custom material's KIND is in its id** (`m-s-…`, `m-v-…`, `m-p-…`); a stored `kind` that
    disagrees drops the entry, and nothing may change a stored material's kind. Label, colour,
    sheet size and density come only from a `MaterialCatalog` (`catalogOf(doc)`) — no global registry. **A
    document carries exactly the custom materials its parts, shapes, band types and slot, kerf and mortise picks use**
    (`pruneMaterials` on load and in `edit()`); every path that makes a project from another carries them.
    Generate's schema stays byte-identical. A project's prices follow its materials (fu 265: `pruneMaterials` drops a dropped custom's price; `projectPrices.ts` the ONE home, `projectShop` the ONE entry into Buying; a sized price, fu 1136 (a), is keyed by size via `sameSize`, never a stock id). Nominal names only on an EXACT section match across the grain, off Buying's footprint (none for end grain; metric: the same whole mm); drawings keep
    actual dimensions. **GLASS (fu 1232 (b), schema 93)**: the built-in `glass`, known only by `isGlass` (`types.ts`): `sheet-plain` in kind (never strips, pegs, plugs or edging) with NO `sheet`, so it is never nested: bought cut to size by the square foot (`MaterialBuying` `area`). See-through in the viewport only (`BoardMesh`). Never a spline, key, loose tenon or wedge (`woodIds`), never joined by joinery (`findSites`); Generate's schema never lists it, Refine's only when the project has some (`hasGlass`, fu 322).
50. **`holes.ts` is the ONE place holes become geometry; `boardBodies` stays hole-free and
    convex. `holeFaults` is the ONE strict-rule decider.** An add is refused on any fault, an edit only
    when it ADDS one; a fault a later edit causes is KEPT, noted, never clamped. **`holeTilt.ts` is the ONE home of
    tilt math**; square rows keep their paths byte for byte. **A tilted row's faults are EXACT or CONSERVATIVE, never
    under-reported.** ONE homes: `legSockets.ts`, `boreRow`, `cutEntry` (square or TILTED: the full text; the recogniser: inv 66),
    `drawsAsBox`. **Generate and Refine AUTHOR holes through `holeWorld.ts`, the ONE converter** (the form's `bottom`, flat/twist/brad, mirrors the stored field; `sameHoles` is blind to it and a matched row takes the model's, fu 1078, 1081). A POINT (`HoleRow.point`, `true` schema
    62 or `'brad'` schema 63, fu 1081) is honoured only on a blind row (tilted too, fu 1079: along the bit from the bottom disc, each piece starting square to the bit), not cam-paired and not entering an end cut (`pointHonoured`, `holeFaults.ts`, whose body `pointRefusal` names the reason for Properties' note, fu 1083;
    instances through `honourPoints` / `honouredHoles`, never the raw `boardHoles` outside `holes.ts`); not honoured, it is kept and ignored. It is a third piece (`pieceRole` `'point'`), judged as four stacked cylinders, each at the cone's wider radius (fu 1080); `pointReach` is the ONE reach (a twist cone at the row's `pointAngle`, 135° or 90°, else 118°, fu 1082), and a brad point's spur (D/4 by D/4) starts at `Hole.pointRadius` on the floor (an annulus between).
    **A curved part's mesh is WATERTIGHT**; a shaped part is ONE geometry (`partMesh`), never memoised on the shared bodies.
    **Rebuild performance breaks silently**; perf guards are the MINIMUM of 9 (`curvesPerf` repeats a round over its bound, at most 3), lowered only, never raised. **A HEAD:**
    `headReach`/`headProblem` the ONE homes; **a head and a tilt are refused TOGETHER**; **faults PER PIECE,
    exact for a counterbore, CONSERVATIVE for a countersink, never under-reported**. **Derived pin bores (fu 711) ride `partGeometry().holes` only (and the part diagram through `pinHoles`, fu 1105), never `boardHoles`; a PAIR (fu 1063) is two instances of one `pin:<id>` row, index 1 never a mate; a STAGGERED pair (fu 1064) places each at its own `(offset, at)` through `pinBores`, the axis bore at the midpoint.** **Cam pairs: `camPartners` the ONE recogniser (by SHAPE), `holeFaults`' meets-hole search
    the ONE exemption site, an edit SEPARATING a pair refused; `camGroove` the ONE floor-window point home; `camJointPlan` the ONE planner, nothing stored; `camJoints` the ONE joined recogniser, `camJointStaleFrom` B's stale reader.** **A FAR-SIDE (EXIT) COUNTERBORE (fu 572, schema 65):** `exitHead`/`exitHeadDiameter`/`exitHeadDepth` (all three or none, depth from the EXIT face) on a headed, through, square row; `headProblem` the ONE decider (`malformed`, then `exit-blind` BEFORE the entry reach test, `exit-not-wider`, `exit-headless`); `holePieces` is `[head, bore, exit]`, the exit LAST with role `'exit'`, **found by `pieceRole`**, while `[0]` stays the entry head BY DESIGN (`tooDeep`'s `holeEnvelope(h)[0]`, `mergeHoledPlanes`' `ps[0]`); the bore stays `through`, ends at the exit step, air when the heads meet; **too-deep is entry reach + exit reach >= the face dimension** (touching counts); fu 577 (1): head and exit far rings clamped to the hole's depth (`holeRims`, `headedLines`); `holeVoid`'s exit is an annulus, never a disc; the store REFUSES (never clears) a blind or headless edit on an exit row (`headRefusal(r, cur)`); plugs are entry only.
    - Pin crossings (fu 1122, no schema): `withCrossings` (`pinCrossings.ts`) the ONE home of a socket or mortise pin's two loops through its cavity (`Hole.crossing`; the same arrays as `Hole.windows` / `MortiseShape.windows`), set in `partGeometry` only, none unless every generator pierces both walls inside and (a socket) `socketWindows` lays the windows out (the ONE layout, `windowWall` only triangulates it); read by `holeMesh` (pin wall over wood, `windowWall`), `mortisesMesh` (`windowedWall`), `cutHoleRims`, `holeVoid` (pin pieces open at the loops, cavity void whole); faults, caps, snaps unchanged. Plans and the part diagram (fu 1122 D6) read it only through `cavitySpan`, `boreSpan`, `crossingLoops` (`Hole.crossing.cavity` names the cavity; per line: clamped, or whole when no root): Plans cuts a crossed pin's walls and a crossed socket's, draws the loops at 96 (a mortise loop edge-on as one segment; none under `visibleOnly` for a clean pin), mortise lines uncut (unreachable); the diagram's `DiagramHoleSide.breaks` (axial, per wall), the cam's `gap` untouched.
    - Reamed holes (fu 449, schema 70): `taper` (included °, `validTaper`) on a `taperPlain` row (no head, exit head, point, open); `diameter` the mouth's; `Hole.taper` = tan(θ/2), never `tip`; `radiusAlong` unclamped, `widest` the bound, `closingRadius` < 1/64" is `too-deep` (taper); `coneSilhouettes`/`coneGenerators` the ONE outline; matches no dowel, cam, stretcher reuse or `sameHoles` of another angle; `keptWhole`; Bore leg sockets reams from the underside (`rowEntry`). Entering through an end cut (fu 1099 (e)): `slideToCut` slides along the cone's own generator (`coneGenerator`), so every drawn reader sits on the cone; faults never slide.
    - Open holes (fu 331, schema 69): `open: true` on an `openPlain` row; `openNotch` THE predicate (one edge, centre on the face, no mate); the `breaks-out` exemption also needs no cam pair, no end-cut entry (a banded side is a notch too, fu 1098 (b)); `holeInStock` unchanged; rims clipped + `notchLines`, edges cut, Plans clipped, corner snaps exact; whole-cylinder tests never over-report for it (fu 1098 (a), measured); D4.3's `holeAgainst` cuts a notch's box back to the part (`notchClipped`, fu 1098); a clean notch's X-ray void is cut back at its edge and closed on that plane (`notchVoid`, `drawsVoid`, fu 1098 (e)).
    - Plugs drawn (fu 1085, no schema): a plugged counterbore end is drawn FILLED in the finished views (viewport, X-ray, section, Plans, snaps) through ONE decider, `pluggedEnds` (`openPieces`), in `holeFaults.ts`; the part diagram draws it open; a hole not in the stock draws open; `plugFacesMesh` the flush disc (face UVs, `plugMaterial` else the part's wood; on an end-grain face long grain, `crossGrainPlan`, fu 1100 (b), and on every face for a plug wood of another family than the part's, fu 1100 (c)); guide face hits and `stockProbe` read it too (`airHoles`, fu 1100 (e)): a plug is wood, the bore beyond it air.
    - Heads that meet drawn (fu 1091, no schema): an exit row with no bore length is drawn and snapped as the UNION through ONE decider, `headsMeet` (`holes.ts`: `near`, `far`, junction `at`, `step` annulus when the radii differ, `crease` for a cone; equal cylinders one wall, no ring); read by `holeRims`, `headedLines`, the mesh (watertight), `holeVoid`, floor snaps (the step's only), `diagram.ts`/`PartDiagram.tsx`; `holePieces` and every judging reader unchanged.
51. **The section cut is view state with ONE writer (`setSection`), never in the document, undo or
    autosave** (a saved view copies it); reset only where `explode` is. One shared `THREE.Plane` clips on the GPU (no geometry
    rebuild). **Caps come only from `sectionCaps`** (board-local; bores subtracted). **Picking and snapping read only `keptBySection`**,
    guides exempt; cap snap points come only from `sectionSnapPointsFor` (drawn sharp lines crossing the plane, at an outline CORNER; a bore's centre cut across; none on a leaning part). Never hand out the local-cap cache's arrays. On the Plans sheet the section drawing comes
    only from `drawView`'s `section` option, always of the ASSEMBLED piece; a sheet with no section is byte-for-byte unchanged.
    A plug in a wood not the part's own is the cap's `plugs` (fu 1100 (a)): the final pieces split by the plugged pieces'
    prisms (`pluggedEnds`), absent when none; the cap cache keys on the part's material too (`capKey`, plug-wood parts only); `pieces` and `outline` unchanged; BoardMesh fills it over the cap, not when faded. The glue line round EVERY plug (own wood too) is `plugLines`, drawn with the outline, never in `outline` (no snaps); the Plans section draws it too (`CapDrawing.plugLines`, fu 1100 (h)). Every plug's part of the cap (own wood too) is `plugPieces` (with `plugLines`, no material read, never in `pieces`/`outline`); Plans hatches it as its own piece (`CapDrawing.plugPolys`, `plugHatches`: the other angle, fu 1100 (j)). What fills a JOINED slot on the cut (splines, keys, loose tenons, biscuits; fu 796, 805, 838) comes only from `insertCaps.ts` (`jointInserts`, `insertCaps`), never in `sectionCaps`' pieces, outline, cache or snaps; Plans draws one toned piece per insert (`insertDrawings`).
52. **A length becomes text — and text becomes a length — only through `units/length.ts`, with the
    DOCUMENT's own `Units`.** Stored values are inches always; a units switch moves no number.
    Imperial output is byte-for-byte as before (two ruled changes; a zero prints `0"`, R15). Metric: whole mm, a bare
    typed number is mm, holes to 0.1 mm via `holeLengthText`, free drags via `snapToGrid`. Imperial on
    purpose: trade sizes, Generate's limits, model-facing text. Drawings read BARE mm with one `Dimensions in mm` note.
53. **`curves.ts` is the ONE place curves become outlines; `curveFaults` is the ONE fault decider.**
    A `CurveCut` is a closed WASTE outline of lines and MINOR arcs (`rise` OR `radius`, the other
    derived, never written back). Authoring refuses an ADDED fault; one a resize causes is KEPT and
    noted. **A curved part's edges are BUILT.** **Every edit is refused when an arc would pass a half circle.** An unknown
    segment `type` refuses the document. **Edge profiles are stored as `ProfileCut`s and every reader goes through
    `geometryBoard`** (the ONE straight-fallback decision); `profileFaults` the ONE profile fault decider, `profilePath.ts` the ONE path home; an edit that ADDS a fault to ANY profile is refused.
    **Generate and Refine AUTHOR curves and profiles through `curveWorld.ts` and `profileWorld.ts`, the ONE converters**;
    what Refine carries is decided once on the ORIGINAL (`carriedFeatures`).
    **`chamfer-full`** is an AUTHORING fault of `profileFaults`; it never changes what builds.
    **`shoulders.ts` is the ONE shoulder home; a Bow or corner reads between the shoulders only on an exact landing, else literally; every Bow write takes the run (`bowOnRun`); a Radius edit keeps a corner's `start`; a corner with a `start` never collapses.** **PROHIBITION: `curves.ts` never imports `shoulders.ts` or `curvePlace.ts`**. **PROHIBITION: never store a shoulder or a "between the shoulders" marker, and never widen `worldOf` to a `start`-bearing curve.**
    A chamfer's RAMP stops (fu 893, schema 78): `runout: 'ramp'`, into the view only by `profileSpan` as `CurveSpan.ramp`
    (L = 2 × the larger leg); every run-out reader branches on it beside `square`; chamfer with a station end only; on a
    swept run (fu 1134 (b)) built in the stop's frame (`stopRampPieces`, read through `stopRamp`) where the stop's chord is
    straight, the authoring fault `ramp-swept` where it is an arc (`PathEnd.onArc`, judged or built path); B1 stations keep the router's. A LAMB'S TONGUE (fu 1134 (a), schema 80): `runout: 'tongue'`, `CurveSpan.ramp`
    (3 × the leg) with `CurveSpan.tongue`; `stopScale` the ONE scale home; convex slabs whose chamfer faces carry their section
    edge (smooth joins, true normals); `tongue-swept` by the ramp's rule; an unknown `runout` string refuses the project.
    A `spline` segment (fu 364) is built AS ITS CHORDS (`LocalSpline`, `splinePoints`): every exact reader reads them
    straight; only joins inside one spline are smooth. `outlineDropped` is THE drop predicate: the loader drops on it, `curveFaults` names it `crosses-itself`. A Free curve: `freeFields`
    reads, `freeCurve` writes. No profile or band follows a spline chord (`free-curve`). A trace on the next face (fu 366): `tracedCurve`
    writes, `tracedTwin` finds (either diagonal); an ordinary curve, never a link; a traced unfaulted pair is ONE line (`curveLineEntries`).
    A handhold (fu 1146 (b), an inner loop): `handholdCurve` writes (arcs bow OUTWARD; inward builds bites with no fault),
    `handholdFields` reads; no Kind select, no design form. A recess (fu 365, schema 82): a handhold form with `recess` {face, depth};
    `recessView` is THE geometry view (bodies, holes, snaps, diagram); those readers skip `jointSpan`, never `squareSpan`.
    A cut-out (fu 1150 (c), schema 83): a rounded rectangle written only by `cutoutCurve`, read only by `cutoutFields`, bound
    by `cutoutFits` (row = reader = loader); with `recess`, a pocket. Square corners (fu 1154 (a), schema 85): radius 0, four
    lines, same writer and reader; corners snap; no round floor; `openingCurve` refuses it, a run round it is `square-opening`.
    A profile round an opening (fu 1150 (b)): run `{ around }`, `openingCurve` THE predicate (else `no-opening`, kept; a gone
    curve dropped); its path's `cover` is empty, so readers take the path's chords, never the outer loop; a copy minting curve ids
    re-keys `around` (`copyBoard`, `alignedTo`). Round a recess's or pocket's mouth (fu 1156 (a)) only on its own face; the
    opening is a `restPieces` piece, the pocket carved after (`recessView`); depth down the wall < the recess's (`past-floor`).
    Two runs round ONE opening on one face overlap (fu 1156 (c)); a band (at the built reach) reaching another opening open
    on its face, touching included, is `meets-opening`, kept, builds nothing; `bandMeets` the ONE test (fu 1156 (d)).
    A band round an opening running into ANOTHER profile's band on its face (round another opening, or on the outer edge) is
    `meets-profile` (touching allowed), kept, builds nothing; the outer edge profile is never faulted for it (fu 1166 (a), (b)).
    A round floor (`recess.floor`, fu 1158 (a)): ONE convex piece of tilted planes per cell, only through `floorPieces`;
    faces tagged `cove`, drawn only at the mouth (`covePair`), never a profile's joins; bound `floorBound` (`floor-too-big`, kept).
    ROUND STOCK (fu 477) is no part kind: `roundStock.ts` is its ONE home. Recognised, never stored (`roundOf`, on the geometry view): width =
    thickness and four plain End to end roundovers of half the width along the length. One bench line and key; written only by `setRound`, which
    re-fits a seated rung in the same edit (a larger section would stand in the leg) and drops a chamfer the turning takes away.

54. **`banding.ts` is the ONE place band numbers are computed**, numbers-only.
    **The model is the FINISHED size; the cut list prints the CORE**; bodies are untouched. **A faulted band
    adds nothing.** Authoring refuses an ADDED fault; a later one is KEPT. **Generate and Refine AUTHOR bands
    through `bandWorld.ts`, the ONE converter**, except on a part whose ORIGINAL had curves (invs 53, 56); `cornerRule`
    is always carried. A strip, tape run and glue line count only the VISIBLE run (`visibleRun`). A band-free document is byte for byte as before. The viewport paints
    a band by MOVING triangles, never by recolouring a slot; `glueLines` is the ONE glue-line geometry (the decision); `bandGlueLines` (`glueSeams.ts`, fu 1098 (b)) what is drawn: sliced through the bodies, never across air.
55. **`hardware.ts` is the ONE place hardware is counted** (`placementsOf`; hidden
    parts count). **Hardware never groups the cut list, never touches geometry, and every Definition copy carries
    it**; `hardware` is SHARED (inv 45). A selection's hardware is `selectionHardware`, here too. **`holderHardware` returns STORED arrays, never `resolveBoard`'s copy**. **A hole row's hardware is LINKED, never recognised:** an entry may name one of its part's
    rows (`row`), its `count` then PER HOLE, or per group of `per` holes (schema 55).
    **PROHIBITION: never store a linked count's product. `per group × ⌈row.count / per⌉` is computed only in `hardware.ts` (a group is `per` holes, absent = 1, rounded UP per row).** `edit()` prunes a link whose row is
    gone; links exist only on parts. **A BISCUIT type (ONE marked per size) is counted, not linked:** a derived `Biscuit joints` line from `biscuitJoints`, miter and face (it and the `Domino joints` line add `(2 rows of 4)` for doubled joints, `rowsNote`, fu 863); a type is in use while any slot of its size is stored.
    **PROHIBITION: never store a biscuit count or any counted total; a biscuit type's count is computed only in `hardware.ts`, from `biscuitJoints`, and its size is declared on the slots, never recognised from their shape.**
    **A DOMINO type:** a derived `Domino joints` line of the pairs `dominoOf` calls Dominos. **PROHIBITION: never store a Domino count; it is computed only in `hardware.ts`, and its size is declared on the mortises, never recognised from their shape.**
    **A DOWEL type** (a diameter): a derived `Dowel joints` line, one per PAIR `dowelPairings` returns (one or more). **PROHIBITION: never store a dowel count; it is computed only in `hardware.ts`, from `dowelPairings`, and a dowel type's diameter is declared on the type, never recognised from a part's shape.**
    **A CAM type** (`cam: true`, ONE per document): a derived `Cam locks` line, one set per drilled fitting of every `camPairRows` pair, joined or not, every placement; added in the same edit by `addCamJoint` and the Cam lock preset, never linked. **PROHIBITION: never store a cam fitting count; it is computed only in `hardware.ts`, from `camPairRows`.** The Hinge cup links its type in ONE edit; no hole picker offers a counted type (`isCountedType`). A NEW marked type's price, pack size and (biscuit, cam) weight may be filled from the browser's remembered joint hardware, in `edit()` only (`withRememberedHardware`); never a count. **A bolt type DECLARES its length** (`bolt: { size, length }`, schema 66, fu 1093; not a counted marker): `boltFit` is the ONE fit judgement, in the declared size's table; never recognised from a name or a hole; an undeclared type is never judged.
    A socket row's pin keys (fu 1099 (d)) are read by no hole reader; `socketPinFaults` alone judges the pin (inv 58).

56. **Refine keeps a featured part's posture and rotation by ONE decision, `keptFrame`.** The carry (by flat name, in the ORIGINAL frame) lands before `migrateDocument` and before `linkByRole`. **PROHIBITION: do not `orient` a part with carried curves, carried profiles or carried bands, nor a part whose only frame features are holes, authored curves and/or authored profiles and bands whose returned box keeps every world extent's rank against the original's (ties allowed both ways) AND still has a smallest extent on the original's thickness axis unless that thickness was not the original's smallest and that axis is still a smallest among the axes the original tied with it (the ONE decision is `keptFrame` in `convertPart`), and do not move the carry after `migrateDocument` or `linkByRole`.**
    A leaning, tilted-row, round-tenoned or compound-cut part is KEPT exactly (`keepsExactly`); one in an assembly refuses
    Refine, as does a joined Refine. A box-jointed, dovetailed, headed, rect-tenoned, mortised, slotted, keyed or face-biscuited part is kept
    exactly with its ASSEMBLY whole (`keptWhole`, read ONLY at Refine's keep sites, never joining `cornerJointed` itself). A part
    DOWELLED to a kept part is kept too, with its Shape's users (`joinedKeep`, a fixed point; fu 682).

57. **A lean is placement, and `lean.ts` is its ONE home.** `Board.lean` (SHARED) stores turn-0 SLOPES, only when non-zero,
    only on an UPRIGHT part. **A lean-free document is byte for byte as before.** `position` stays the PRE-lean min corner;
    the lean turns about the PIVOT (the top's centre), which a resize keeps. **A part's Turn keeps its WORLD lean** (`turnedLean`;
    the facing dimension swapped on a quarter turn of a twisted lean; a linked leaning part's Turn refused, `turnRefusal`; fu 1120 (c)).
    **Mirrors flip it by `leanFlip` only.** Every
    part→world crossing composes it; extents come from `partBounds` (**a leaning part's pre-lean box is never presented as its
    extent**; no box fast path). Drags round the DELTA. Level the ends is automatic ONLY as the leg follow (a lean or section edit on a leg levelled before it; skipped, never refused). Checks extended, never weakened;
    joinery and Repair refuse, Refine keeps; the cut list ignores it. **A level part's `swing`** (fu 475, schema 86: the tangent of its
    angle in plan past its quarter turn, OWN, never on an upright part) is the same map about the box's centre; a mirror negates it. `leans` =
    off the world axes (`tilts` a leaning leg, or `swings`): a planner that assumes a square part refuses both.

58. **A round tenon is a STORED feature of a part's end, and `roundTenons.ts` is its ONE home**.
    `Board.tenons?` (at most one per end; a typed tenon never changes `length`). **A tenon-free part has NO `tenons` key — never `[]`, never
    `undefined` — and is byte for byte as before.** **`tenonFaults` is the ONE fault decider** (CONSERVATIVE): an add refuses any
    fault, an edit only an ADDED one, a later one is KEPT and noted; **a faulted tenon builds nothing** (`builtTenons`). A tenoned end is square or carries ONE end miter, the tip. **The joint**
    is `seatedIn` (every condition: `docs/invariants.md`; a HEADED, cam-pair or FAULTED bore seats nothing). **A TAPERED tenon (fu 449) is bodies (`ttenon`), never a view curve; it seats only in a socket reamed at its angle, coaxial, opening toward the shoulder, agreeing at the mouth within 1/64"; `taper-closes` under a 1/16" tip.** **Support is never granted by proximity.** A stretcher is held by inv 39 (d) (inv 60). Joinery leaves a tenoned part's size and place alone and keeps pockets off its zone (fu 460, inv 41).
    A WEDGED one (fu 1099 (b), schema 72: `wedges: 1`, `wedgeDepth`, `wedgeKerf`, `wedgeSpread`, all or none) builds as bodies (`bodyTenons`, never view curves); its kerf is `roundKerf`, its wood `roundKerfWood`, its wedge `wedges.ts`', its grain note `roundWedgeGrainRisks`; `updateTenon` and `fitTop` carry the group. **The kerf's turn (fu 1099 (h), schema 73) is `wedgeAngle?`, folded into (−45°, 45°] by `foldKerf` (0.1° rounding first) and its direction read only through `kerfTheta` (the bench words, the panel and the mirror use the stored angle as stored); no key when 0; the loader drops a malformed one's tenon; a mirror along width or thickness reverses it; a default or squared angle is stored, never derived.**
    A PIN (fu 1099 (d), schema 74) is each half's own stored bore: the tenon's (`roundPinHole`, clipped, no rims) judged ONLY by `roundPinFaults`, the socket row's (`socketPinHole`) ONLY by `socketPinFaults`; `roundPin` recognises (pinned, drawbored ≤ 1/8" straight square pins only, misaligned, half) in the world, between the bore LINES; a STAKED pin (fu 1106, schema 76) is a stopped socket bore (`pinDepth`) and an oblique tenon bore (`pinTurn`/`pinTilt`, `tenonPinDir` its ONE reader, `foldPin` its ONE stored form), no draw; `setRoundPin`/`roundPinPlan` the ONE writer, over the closure, the target deciding (the leg follow re-pins through it, `followPins`, fu 1113, and so does Bore leg sockets' re-bore, `followSocketPins`, the pin kept on the leg, fu 1118; a seat's width, thickness or length edit re-bores its sockets and re-pins the same way, `followLegs`, fu 1119; and its typed turn or move (or a non-gesture move), each row kept with its leg and the pin's world side kept (`turnedSide`), fu 1117; likewise an assembly's turn or mirror, a part's own mirror (refused unless every copy of its Shape agrees), a Move of a seat grouped alone, Align or spacing and Stretch (fu 1126 residue), `followLegs` over the items' world parts (`worldIdsUnder`), a reflection read by the gate, a seat only placed anew following only when a row left its leg or a fitted tenon its top, a refused group's pins left alone, the assembly and mirror paths seats only (`seatsOnly`), fu 1120 (b); a seat already stale by a turn re-plans each re-seated pin from its LEG on Bore leg sockets, `staleLegPins`, fu 1120 (a); a LEG's own Turn (the seat holding the pin), move (its own set, the pin kept on the leg) or own mirror, fu 1120 (c); an ASSEMBLY's turn or mirror of its legs, each leg whose pairing broke in the moved set (unless every joint of a tenoned leg reads as it did, `legJointsKept`), re-bored and re-pinned on the leg, a joint left unpinned having its row's side set first, all at once, to the nearest face on the tenon pin's world line (`lineSides`), whole or nothing (`lineJointsHeld`: else the op alone), fu 1120 (c) residue; a LINKED leg's move (typed, the Move tool, a group move, Align, spacing, Stretch) whose re-fit its copies would not store alike REFUSED (`movesRefusal`, `heightRefusal` its typed form; judged as `fitLegs` judges, only for a leg still under its seat; not inside a gesture), fu 1125, fu 1126; a refused re-pin is skipped, and so is one that would move a pin that read pinned going in, `keepsPinned`, a partner's stored depth put back first, `keptDepths`, fu 1127); its peg (fu 1108, schema 75) derived in `pegsOf`, of the socket row's `pegMaterial` else the socketed part's wood. **PROHIBITION: never judge a pin fault inside `tenonFaults`, `holeFaults` or `seatedIn`.**
    A SLOPED shoulder (fu 478, schema 87: `slopeWidth`/`slopeThickness`, station change per inch from the centre; `length` stays on the axis) is bodies too (`buildsAsBodies`), read only through `shoulderStationAt`, `innerShoulderAt` (is the stock whole?) and `shoulderSides` (the split; `withoutTenon`'s too); its outermost corner stops short of the end (`shoulder-past-end`).

59. **A lean may be SQUARE-SET (`square: true`): `leanMap` is `m = T`, never twisted**. A first
    lean is square-set; a Set change on a holed part is refused when τ ≠ 0. **A two-slope square-set leg's level ends are COMPOUND
    miters** (`across`, end miters only: the full text). A document without either is
    byte for byte as before. **Every reader is correct or refuses** (`hasCompoundCut` the ONE predicate).
    **Typed too** (fu 470): `compoundCut`/`compoundFields` (`miterFields` stays null for one; a part that `leans` stays read-only); a resize
    leaves the long corner `setIn` off the end, never re-anchored silently; slopes are not saw settings: `sawSettings` converts.

60. **A stretcher is an ordinary part with two round tenons in two BLIND sockets; `stretchers.ts` is the ONE planner (Add, Fit);
    nothing about one is stored but a TYPED tenon depth** (a stretcher-free project is byte for
    byte as before; inv 39 (d) holds it). Its legs are FOUND every time. Its axis is EXACTLY axis-aligned; `L` and `S` round DOWN to
    the grid, socket depth UP to `tenonStep` (a typed depth bored EXACT); any socket fault refuses the WHOLE action, judged without the cam-pair exemption. Every refusal before `edit()`; ONE undo
    entry, none for a fitted rung's Fit. Fit re-fits the CLOSURE (every shape-mate too). A MIDDLE rung (H, fu 476) is the same planner
    between two RAILS (`railsPair`, rails found by `legsStretcherOf` only): ONE line dispatch `lineBetween` (`railLine` / `rungLine`,
    the latter unchanged and Add apron's); a DIAGONAL (fu 475) is `diagonalLine`, Add stretcher's alone, its rung a swung part whose
    shoulder clears the leg's own edge (`farthestWithin`); `stretcherOf` finds one kind or the other, never mixed; station from SHOULDER spans.
    Shoulders CUT TO THE LEGS (fu 478) are its `fitted` option: centred at `mouthAt`, exact, sloped to the leg's face (`slopesOn`); no slope on
    square faces, so then the square plan exactly; a rung with any slope IS fitted and every re-fit keeps it (`isFitted`); `flush`/`off` from `stretcherOf`.
    A ROUND rung (fu 477) is measured on its circle (`Section.round`, read off the rung by `sectionOf`): exact on the leg's face, past its
    edge by a polygon ROUND the circle (never an inscribed one); a square rung's numbers are as before.

61. **A box joint is ORDINARY rectangular cuts; `boxJoints.ts` is the ONE layout, the ONE recogniser and the ONE planner, and they
    are each other's inverse** (box-joint-free is byte for byte as before). The recogniser reads SHAPE.
    **One layout per corner, exact complements to 1e-9**; compare PLANNED parameters, never recognised ones. **The write-back
    is `writeBackParts` (`keepWorld`), never `mapWorld`; its link post-condition refuses a split link.** Every refusal before `edit()`; ONE undo entry. **Joinery leaves the size and place of any box-jointed part alone, and CHOOSES a box joint only through THE planner (fu 488: `cornerTrial(BOX)` adds `box-joint` at end-into-face sites the planner joints, never at a `jointed` part or a definition copy; `buildCorners(BOX)` writes it after `applyJoints`; no sizes from the model); Refine keeps box-jointed parts
    and ASSEMBLIES whole; finger sets are claimed BEFORE the gate**; a joined Refine fixes every
    NEW site touching a kept part as BUTT and **(c)** returns the design UNJOINED when the
    re-join would change a kept part (`changedKept`; one not box-jointed or dovetailed may have joinery POCKETS re-cut). **PROHIBITION: do not claim finger sets after the gate, do not force a recorded joint into a
    kept part butt, and do not drop the (c) guard.** Every keep/leave-alone site reads `cornerJointed`. **Printing readers read the CORNER: `fingerCorners` is the ONE pairing; the partner never supplies a number; presence-only readers keep `fingerSets`.** **`boxJointMisfits` is THE misfit decider (the full text), notes only. PROHIBITION: never decide a box-joint misfit through `fingerCorners`, and never make it a check kind.** **A corner planner MOVES a part only through `kind.restored` (the misfit retry), never by proximity** (inv 62 too). A stretch re-lays a set only through `relaidFingerCuts` (inv 64). **`meetsEnd` is THE orphan test (notes only); deciders keep ENGAGED corners; a restore keeps the face TOWARD the other part.**
    **A PIN (fu 490) is two ordinary through bores, one per part, `boxPins.ts` its ONE home** (`boxPinSet` part-local; off-flat judged with the set's own notches filled; a pin is its set's joint, never a zone overlap, `pinOfZone`; `boxPinnedCorners` pairs; one peg per pinned corner in `pegs.ts`).

62. **A dovetail is a STORED parametric feature of a part's end; `dovetails.ts` is the ONE fault decider (`dovetailFaults`),
    the ONE view-curve source and the ONE planner; the ONE layout is `dovetailLayout`,
    over the ONE J span `dovetailSpan`.** **A dovetail-free document is byte for byte as before: no `dovetails` key —
    never `[]`, never `undefined`**. **One layout per corner, an exact partition** (to 1e-9). **Authoring refuses ANY fault;
    a later one is KEPT and noted; a faulted dovetail builds NOTHING.** **Every reader is correct or refuses** (`notClear` the
    ONE clear predicate). Joinery leaves its size and place alone, and CHOOSES a dovetail only through THE planner (fu 501: `cornerTrial(DOVETAIL)` after the box trial, through corners with the dialog's defaults; `buildCorners(DOVETAIL)` after the box build; `HALF_BLIND` likewise after it, the site naming the planner's pin part as `lapIn`; never lipped), Refine keeps it (and its assembly) whole, Repair never
    changes it. **`dovetailCornerStyle` is the ONE tails-side, lap, lip and edges decision**; a lap not inside the pin part
    refuses before any mutation. Re-plan keeps the stored count, pin width, tail side and kind. **Box joints and dovetails share a part only at the two ends of ONE dimension** (fu 503): an end holding one kind refuses the other (`endRefusal`), the other kind on another dimension refuses (`crossDimRefusal`), and edge lips never meet box joints on one part; a part the move-out would move whole carrying the other kind refuses (`crossJoints`, D4.3); `dovetailPlan` refuses a plan that would part a box-joint corner (`partedBoxCorner`; the box planner has no net, its guards named in inv 62). **`dovetailMisfits` is THE misfit decider; its readers are notes only, never a check kind.** A part is MOVED only through `kind.restored` (inv 61). Orphans: inv 61's `meetsEnd`. **`dovetailPartners` is the ONE set Remove takes.**

63. **`weight.ts` is the ONE place weight is computed**: the wood the MODEL keeps times the catalog's density, holes
    ignored, solid edging at its BAND's density. Every copy and hidden part counts; the cut list's WOOD total is exactly the sum
    of its groups. **Hardware is a separate term** (`hardwareWeight`, `hardwareTotals`' counts × a type's `weight`; never a Domino or dowel type), added by the project line, Plans and Properties only. **A material with no density, or a hardware type in use with no weight (or an unmarked biscuit size or cam pair), makes every total say it is partial and name it; nothing weighed reads
    `not known` — never a silent undercount.** `partMass` and every check never read density, except the tip check, ONLY through `tipDensities` (else by volume, byte for byte; the full text). **A JOINED slot's or kerf's
    wood comes off its part and its spline or key is weighed at its own `material`'s density** (`jointFills`, the ONE fills source: spline, key, loose, wedge); an EMPTY one only comes off, as does every fault-free BISCUIT slot (its biscuit is hardware); a
    loose tenon swaps EQUAL volumes at the tenon's material (inv 71), a round one its stadium section, exact. A WEDGED part (fu 751)
    takes one EMPTY fill of NEGATIVE volume, its unwedged twin's wood less its own (`wedgeFills`): **an empty fill of negative volume
    restores wood the bodies carve; every fills reader is linear in volume**, so a wedged part weighs exactly its twin, at its own
    density (nothing, and nothing named, with none); a tenon's picked `wedgeMaterial` (fu 1053) adds a second fill of that tenon's own
    kerf wood at the picked wood, netting `pounds(V_t, ρ_wedge)`. Drawbore pegs (fu 1057) take no term: the bore never enters a body (inv 50), so a pinned part weighs its unpinned twin, a picked peg wood (fu 1067) included (fu 1071, record-only). Buying's weights: `weightByMaterial` (the SAME terms, summing to `weightOf`), the stock BOUGHT only by `stockWeight`/`stockWeights` (the full text).

64. **`stretchPlan` is the ONE stretch decider** (preview and action); nothing stored. The min side is fixed;
    everything past the line moves `+δ` exactly. A spanning part grows on `d`, never on its thickness. Features follow their
    side one at a time through each kind's own rebase helper, or refuse; a hole row the line runs between is re-laid at its pitch
    (fu 546: each hole kept in the wood, by whole pitches, else refused naming the pitch); a dovetail along its J re-lays
    itself, every mate grown with it (fu 547: `dovetailMateStays`, `dovetailsTooNarrow`); a box-joint set along its J is re-laid at its finger width
    (`relaidFingerCuts`, ids from the stored J min), every `fingerCorners` corner of a grown part still paired after (fu 547 residue:
    `boxJointMateStays`, `boxJointsTooShort`, `boxJointsOdd`). Every refusal before `edit()`; ONE undo entry. The store
    runs the leg follow (inv 58) in that edit: a stretched seat's sockets re-bored under the legs that stayed (fu 1126 residue).
    Copies and links refuse; they are never split. Write-back is keepWorld.
    **PROHIBITION: do not stretch a feature with `resizeEnd`'s rebase (it keeps far features in the world, which breaks every joint
    past the line), and do not let `writeBackParts` split a definition or a Shape silently.**

65. **A placed dimension stores WHAT it measures, never its value: two anchors and a world axis, or `aligned` (fu 617), or an angle's three (fu 1204).** `placedDims.ts` holds the
    ONE resolver (`resolveAnchor`) and the ONE snap-point→anchor converter (`anchorFor`: `null` when the part is gone, never a
    silent `{at}`). A lattice anchor is a FRACTION of its part's size; other part anchors are LOCAL; guide or offset anchors are
    world points. A `part` is a hint resolved at read time, never repaired on load (inv 33); Group/Ungroup re-key it in the same
    edit. A detached anchor never re-attaches to another part; a detached dimension is drawn nowhere, and the list and the sheet
    SAY so. `dimensionViews` decides which Plans views one can print in (fu 615); a stored `view` it cannot print in is ignored; an
    aligned one prints only at its true length, else a note says so. Where a length's line is drawn (fu 616): `offset`, read only through `offsetOf`, dragged by `GuidePicker` on the one ALREADY selected; its sheet `row` is a preference `packPlaced` gives up rather than leave a line out; an angle has neither. An angle is read only by `angleOf` (its points in one line is `flat`, never detached), its anchors
    only through `anchorsOf`; the Tape's marked side is view state read only by `shownTapeSide`. Dimension-free sheets and drawings are byte for byte as before. **PROHIBITION: never store a dimension's value, and
    never resolve an anchor anywhere but `resolveAnchor`.**

66. **An apron is an ordinary `on-edge` part with end miters and single-hole dowel rows; `aprons.ts` is the ONE planner (Add apron, Fit);
    nothing about one is stored.** Its length is EXACT. **`dowelJoints.ts` is THE dowel-joint recogniser;
    `cutEntry` the ONE recogniser of a bore entering through an end cut's face** (inv 50); **`dowelPlan` is
    the ONE planner of Dowel the miters** (pairs ASSERTED against `dowelJoints`; one depth per corner, or `each` dowel its own, both halves equal, fu 819); `dowelAgainPlan`/`removeDowelsPlan` (`dowelAgain.ts`) the Again/Remove homes (Remove takes pairs whole and never splits a Shape; the rest: the full text). Dowel-free is byte for byte as before, but for
    inv 50's entering bore. Every refusal before `edit()`; ONE undo entry, none for a fitted apron's Fit; Fit re-fits the
    CLOSURE, which holds ONE joint kind, an apron reversed along its run in its OWN direction: only an axis swing refuses.
    **A LOOSE apron**: Add's `Loose tenon` joint frames the apron, then joins BOTH contacts through `looseTenonPlan` (never a
    second layout), ALL OR NOTHING; legs in a copied assembly get it IN the assembly. LINKED legs: a UNION in the Shape (the full text). `apronOf` reads loose pairs ONLY from `looseTenonJoints` and
    throws on a loose end without `doc`. Fit keeps the apron's mortises EXACTLY and moves each used leg mortise IN PLACE;
    never another apron's pair, never a cut tenon's claim; the recogniser ASSERTED.
    **A THROUGH apron** (fu 755): `through` plans through mortises and tenons the leg's depth (`mortiseDepth`), flush, end by end;
    a tilting or twisting mortise refuses (`apronThroughLeaning`); legs sharing one Shape take ONE hole for both ends (fu 1131), but
    haunched, or overlapping without lining up, refuse (`apronThroughShared`); `wedged` only with it (2 kerfs, `wedgeDefaults`); absent = byte
    for byte blind; Fit keeps it via `TenonKeep.depths: 'through'`.
    **At an ANGLE IN PLAN** (fu 679): legs not square to each other, on `diagonalLine`, `on-edge` with a `swing`; `ApronFrame.u` on a
    diagonal ALONE and every number along or across the run through `runAt`/`crossAt`/`runPoint` (square = byte for byte as before;
    never `p[axis]`); placed by its CENTRE; a corner may overhang a leg's edge, the centre line must meet its face (`apronAtCorner`);
    loose and through refuse; defaults read the real third leg (`thirdLegFrame`) and, on a diagonal, the joints already there; Fit writes
    or clears `swing`, an apron about to turn leaving all its own holes out of the plan. Turned 90 the `min` end is at the world MAX.

67. **A rect tenon and a mortise are STORED features; `rectTenons.ts` and `mortises.ts` are each one's ONE home and ONE
    fault decider; `seatedInMortise` is the ONE recogniser.** Joinery leaves both alone (inv 41; it may loose-tenon them, inv 71). A project with neither is byte for byte as before (no key, never `[]` or `undefined`). A
    tenon is BUILT inside the stock and a faulted one builds NOTHING; the mortise is hole-like (NOT in the bodies), faults
    CONSERVATIVE (a curve or profile by the rect cuts' rule, closed at the floor and open in plane, fu 1023); a through mortise stores NO `depth`. The Plans joint key reads seated pairs per trio through `trioMortiseTenons`, a reader of `mortiseJointsOf` (fu 714): one line and one instance per world joint, only when the trio keys both halves. `mortiseFit.ts` the ONE fitting planner, `stepUsable` the ONE haunch-step test. One joint per mortise across kinds. **ONE `breaks-out` exemption: the step piece may break out through the receiver's END and nowhere else.** **PROHIBITION: do not widen the exemption to a second face or to the main piece, and do not drop it from `off-flat`'s mouth tests.** **IN A PANEL GROOVE (fu 759)**: `mortiseGroove` THE recogniser (one plain cut on the mortise's own face whose floor holds the whole mouth, shallower than it; derived, never stored); depth stays from the FACE, drawing starts at the floor; a step no deeper than the groove cuts nothing (the haunch fills the groove); the shoulder stands beside it (`onKeptFace`, `grooveSeatFault`); the rail's own groove may run out through its end clear of the tenon (`withoutOwnGrooves`). A whole frame is made only by `panelFramePlan` (`panelFrames.ts`, fu 1223: all or nothing, nothing stored, every mortise `mortiseToFitPlan`'s; linked parts judged by the result, grooves and mortises both; a muntin on any two parts of the frame that cross it (fu 1226 (a), 1230 (b)), its tenons as long as those leave room for, short of a far groove and of a muntin opposite; or in RABBETS, fu 1226 (c): one cut per opening and member from the lip out through its own face, no haunch, the tenons 1/8" past them in whole wood; two frames on one leg: their rabbets may meet at its inside corner, nothing else may be in the way; with RAISED panels, fu 1240: ordinary chamfers, as thick as the groove at its MOUTH; or grooved with STUBS, fu 1226 (b): tongues the groove alone holds, `stubTenonsOf` the recogniser; a PLAIN tenon may be flush across its width for it, `mayBeFlush`; CROSS-PIECES, fu 1230 (b): upright or level, openings found from the parts, none covering another from the front, a tenon's room asked of the part it goes into, one length for uprights and one for cross-pieces, a linked part's given tenon judged against its own; a MITERED frame, fu 1226 (d): four parts, their thicknesses along ONE axis (a carcass's miters are not one), `findCorners`' four whole equal miters; each part's cut its whole length, no tenon planned, only its own `endMiterOf` set aside as in the way; a rabbet's STOPS, fu 1232 (a), are ordinary strips behind the panel, out to the thinnest part round that opening). **A FLARE (fu 750, 753, schema 92)**: `Mortise.flare`, each long end's extra at the far end over the mouth; `mortiseFrame` alone knows it, the mortise stays ONE convex frustum (`prismPlanes`' own generator per wall, `mortiseHull`'s sloping edges), a straight one unchanged to the bit; never stepped, round-ended or a Domino (`flare-shape`); seats at the MOUTH only, `fromOtherFace` null, never a loose half; offered for a wedged tenon only (`mayFlare`; blind = fox wedging), kept by both Fit agains before judging, refused with the tenon's width across it (`flareAtWidth`); its wedges sized only in `wedges.ts`, a fox one's sizes rounded DOWN (`wedgeCut`). **PROHIBITION: the groove exemption (fu 759) covers ONE cut, the one `mortiseGroove` names, and `off-flat` alone, never `breaks-out` or `meets`; never widen it to a second cut, a tilted mortise or a shaped edge, and never plan an apron or a loose tenon by it (`flatMortiseFaults`).** **PROHIBITION: a haunched tenon seats ONLY in a stepped mortise on the `width ↔ long` pairing, and a stepped mortise seats ONLY a haunched tenon; never relax either half, and never plan a plain mortise for a haunched tenon.**
    **EITHER FACE (fu 1131)**: `seatSide` ('mouth' | 'exit' | null) is the seat's ONE decider: a haunch-free tenon also seats at the EXIT of a through, step-free mortise. `seatedInMortise` is geometry; `mortiseJointsOf` claims, every mouth first, then exits (one joint per world mortise). A mortise's pin is read from the tenon's shoulder through `pinAtShoulder` (`depth − at` at the exit, the stagger's sign turned in `pinSense`); `fromOtherFace` re-writes the same hole from its other face (Fit again keeps the stored `from`).
    **ROUND ENDS**: `ends: 'round'` (shop-made only) or any Domino; `roundEnded` the ONE predicate (never tilted), `stadiumRings` the ONE stadium home. Faults, pairs and overlaps JUDGE the rectangle; everything drawn or cut away reads the stadium (`mortisePrism` is the DRAWN prism); **PROHIBITION: never judge a fault, a pair or an overlap on the stadium, and never draw or cut a round-ended mortise as its rectangle.**
    **ROUND CUT TENONS**: `RectTenon.ends: 'round'`; `tenonHalfSpaces` the ONE section home (the haunch reads the rectangle); tenon faults judge the rectangle, `round-haunch` a fault. Seating and the `round-shape` fault: the full text. **PROHIBITION: never let a round tenon seat in a square mortise or a square tenon in a round one, and never judge a tenon fault on the stadium.**
    **FIT AGAIN (fu 738)**: `mortiseRefitPlan` puts Mortise to fit's mortise in the place of the receiver's EMPTY one (`emptyMortise`: the one it would run into, else the nearest of its size; several or a tie, none); empty on EVERY part sharing it; id, a through hole's face and a pinned tenon's pin kept (`keepMortisePin`: offset and stagger change sign when `alongFrom` does, fu 1186).
    **CUT TO FIT (fu 739)**: `cutToFitPlan` (`cutToFit.ts`, the ONE planner), only while the shoulder lies on no face: the end re-mitered so the shoulder lies on the stock face the tenon's centre line meets nearest, the length through `growForTenon`'s `tip`; what a shoulder moving BACK would run over is refused first; it cuts no mortise. An end with NO tenon: `cutEndToFitPlan` (fu 1209 (b)), leaning parts too, only what runs out through the end standing in its way unrefused (`inTheWay`).
    **DRAWBORE PINS (fu 711)**: each half's own bore (`pinDiameter`/`pinAt`, the mortise's `pinFrom`), the draw derived; `tenonPinFaults`/`mortisePinFaults`, never a tenon or mortise fault (a pin never unbuilds or unseats); `drawbore` recognises (D11: the axes coincide but for the draw); `setDrawbore` writes the shared-storage closure. D11: an optional `pinOffset` on each half (the mortise's authored, the tenon's COMPUTED); a mortise pin's `meets` reads every other pin's bore RAW (symmetric), so a corner leg's two pins never cross. fu 1058: an optional `pinDepth` on the mortise makes the pin STOPPED (blind from `pinFrom`; `stops-short` under far wall + one diameter, `breaks-out` within 1/16" of the far face, both `mortisePinFaults` only); a covered mouth (`pinPlace.ts` `pinMouthCover`, the joint's own tenon part excluded) is a NOTE, never a fault; the default from None (`defaultDrawborePlace`) judges the whole closure through `drawborePlan`: a side clear on every member, stopped at the largest depth any member needs when a far mouth is covered, else through. fu 1062: a planner (`addApron`, `fitApron`, `mortiseToFit`) that creates a NEW seated joint reading `half` on a closure with a drawbored member pins it in the same edit (`carryDrawbore`: `drawborePlan` targeting that member with its own spec); a refusal leaves it half and never refuses the action; a pre-existing half joint is never a target (only pinned as a member of a new joint's closure), and a half source or a placement (hand-placed feature, move, link, paste) is never carried. fu 1063: an optional `pinSpacing` on BOTH halves makes a symmetric PAIR about `pinOffset` (`pinBoreOffsets`); the recogniser and offset solvers read the pair's CENTRE, a spacing mismatch is `misaligned`; every bore is judged (`too-wide` `d + s`, `off-centre` `|o| + s/2 + r`, new `crowded` under `d + 1/16"`), and `meets` reads every other pin's every bore, never the sibling; a malformed spacing drops the entry. fu 1064: an optional signed `pinStagger` beside `pinSpacing` puts the `+` bore that much farther along the pin axis, `pinAt` the midpoint (`pinBores`, one draw for both), kept by a mirror as a number (inv 44); `leaves-*` judge each bore's own `at`; `drawbore` needs the tenon's stagger = σ × the mortise's (`pinSense`), else `misaligned`; `drawborePlan` decides each half's by σ beside its offset; every `pinSpacing` carrier carries it; no default writes one.
    **SLIDING DOVETAILS (fu 500)**: the socket is a rect cut with `undercut` (`width` the mouth), the tail a rect tenon with `flare` (`thickness` the tip, `neckOf` the neck). `slidingJoints.ts` recognises, `slidingDovetails.ts` plans (all or nothing; every Remove, a row's too (`removeSlidingHalf`), takes both halves and follows linked copies, fu 504). What judges a cut's reach reads `reachedRegion`, what shows it `clippedRegion`; wedges are geometry only through `undercutPieces`; only a tail's WIDTH insets may be 0; a tail seats in no mortise; an undercut cut is no finger notch or shoulder, never re-faced or stretched across; halves read-only; `claimedCutIds` sets sockets aside before a joint read-back.

68. **A miter slot is a STORED feature of a part's mitered end; `miterSlots.ts` is its ONE home, `miterSlotFaults` its ONE fault
    decider (CONSERVATIVE), `splineJoints` the ONE recogniser and `splinePlan` the ONE planner.** Slot-free is byte
    for byte as before (no key, never `[]` or `undefined`). Hole-like; **every list kept canonical** (`withMiterSlots`; the mirror and copies keep order). Authoring refuses
    ANY fault, an edit one it ADDS (a band type's thickness edit too, for slots, kerfs, face slots and mortises: fu 781); a later fault is KEPT and noted; a curve or profile TOUCHING meets (fu 780); a faulted slot joins nothing; never joined by
    proximity. Joinery leaves a slotted part alone; no pocket meets a slot (inv 41). The spline is DERIVED, never stored; its blank ROUNDED UP. `material?`: on both slots of a pair or neither. **THROUGH:** `isThroughSlot` the ONE predicate, `slotPrism` the ONE reader; its rule is gated on the flag; out of a shaped edge (fu 790) its core is `slotCore`'s, its wood, lines and snaps `slotSolids.ts`'; so is its outline on a rabbet's faces (`openings`, fu 791). **PROHIBITION: do not widen inv 67's haunch exemption, or any existing fault rule, to let a through slot pass: the through rule
    is gated on the flag, the width-face exemption is the WIDTH zero-skin clause only, and what may take a through slot's run is a rectangular cut or, at the run's ENDS only, a shaped edge that leaves it a core (`slotCore`, fu 790): nothing else.**
    **PROHIBITION: never store a through slot's run (`station`, `long`) and never pair a through slot with a stopped one (C3).**
    **BISCUIT slot (`biscuit?`):** a STOPPED slot (never through, no `material`) whose floor is a MINOR circular arc; `isBiscuitSlot` the ONE
    predicate, `biscuitLens` the ONE reader. **PROHIBITION: do not read a biscuit slot's floor as flat where anything is drawn or cut away, and do not judge it on the drawn lens: the judged (circumscribed) lens is read by every fault test, the drawn (inscribed) lens by everything drawn or cut away, and `biscuitLens` is the ONE reader of both.** **PROHIBITION: do not widen any existing fault rule (an exemption, a zero-skin clause, a waiver) to let a biscuit slot pass, and do not exempt any judged vertex from the floor test: every vertex of the judged lens, the chord ends included, is a FLOOR vertex (R5).**
    `biscuitJoints` is THE recogniser. **PROHIBITION: never pair a biscuit slot with a spline slot or with a biscuit slot of another size, and never let `splineJoints` return a biscuit pair.**
    `biscuitPlan` the ONE planner; Auto NEVER picks FF or H9 unless ticked as the shop's (`autoBiscuitSizes`, fu 860); `allowanceFor` the ONE stop-allowance rule; `biscuitAgainPlan` and
    `removeBiscuitsPlan(…, 'miter')` the ONE Again/Remove homes; `splineAgainPlan`/`removeSplinesPlan` the spline ones (`miterAgain.ts`); Again changes a corner's kind or material only on an explicit choice; `As now` (`KEEP`) keeps them. Across is a planner input written as `inset` (case corners only), never stored. **Doubled rows are symmetric, share one run, one set of stations and one size, keep a web of at least `WEB`, and are confirmed slot by slot by the ONE decider; the single row is byte for byte as before.** Three rows (biscuits, typed only, fu 864): the same, the third down the exact middle. A double spline (fu 798: `SplineFields.rows` 2, stopped or through) is laid by `rowPlaces` alone, one kerf, depth and pair of stops for both rows, never with Across; its rows are read off the slots, never stored.

69. **A miter key kerf is a STORED feature of a part's mitered end; `miterKeys.ts` its ONE home (`keyPrism` the ONE geometry
    reader), `miterKeyFaults` its ONE decider (CONSERVATIVE, plain containment, NO zero-skin rule), `keyJoints`
    the ONE recogniser and `keyPlan` the ONE planner** (`keyAgainPlan`/`removeKeysPlan` the Again/Remove homes; Key again's material likewise, fu 792). Key-free is byte for byte as before (no key, never `[]` or `undefined`).
    Otherwise as inv 68 (hole-like, `withMiterKeys`, left alone by joinery). A kerf follows the corner's EDGE; never a scarf. The key is DERIVED; its
    blank is listed rounded UP, weighed at its material only when one is stored. Keys and a spline or biscuits may share a miter (fu 802): the room each
    Auto leaves the other is `keySlots.ts`' alone (one gap both ways, so Again never drifts), never a fault rule. A curve or profile (`bottomBoxes`, passed to `slotMeets` by `miterKeyFaults` alone), or an
    angle cut (its plane keeps the bottom's four corners, fu 1207 (a)), may take the corner above the kerf's BOTTOM; what is left of the kerf and key only from `keySolids.ts` (fu 804; its clip `insideBodies.ts`).

70. **A face biscuit slot is a STORED feature on one of a part's six stock faces (`Board.biscuitSlots?`); `biscuitSlots.ts` its ONE
    home (`stockFace` the ONE face frame), `biscuitSlotFaults` its ONE decider (CONSERVATIVE, every judged vertex a floor vertex), `lensOn` the ONE
    lens core, `biscuitJoints` THE recogniser, `buttBiscuitPlan` the ONE planner.** Face-slot-free is
    byte for byte as before (no key, never `[]` or `undefined`). Hole-like; left alone by joinery, a biscuited contact never sent (inv 41); every list kept canonical (`withBiscuitSlots`; the mirror and copies keep order); mirrors are flag flips; SHARED (inv 45); ids in ONE scope with `miterSlots` (inv 33). **PROHIBITION: `floorBreaksBox`'s `entry` is passed only by `biscuitSlotFaults`, only for the slot's own mouth face; never widen it to a miter, through or kerf caller, or to a second face.** `meets` through ONE `slotMeets`. Face pairs: the same size,
    opposed normals, mouths within `TOUCH`. **PROHIBITION: never pair a face slot with a miter slot or with a slot of another size, and never widen a fault rule to let a face slot pass.**
    Planner: whole-action refusals before `edit()`, per-joint skips named, ONE undo entry, output ASSERTED. Again/Remove: `buttAgainPlan`, `removeBiscuitsPlan(…, 'face')`. Doubled rows: inv 68.

71. **A loose tenon is two ordinary blind MORTISES (inv 67) on two parts, mouths coinciding across a contact; nothing about it is stored
    but them. `looseTenons.ts` is its ONE home (`looseTenonJoints` THE recogniser, after `mortiseJoints`; `hasLooseCandidates` THE gate;
    the tenon DERIVED, `looseTenonOf`); `looseTenonPlan` the ONE planner.** Loose-free is byte for byte as before (no key, never `[]` or `undefined`).
    Never paired by proximity; joinery never sends a paired contact (inv 41); joinery is its second CALLER (Auto, `only` chosen contacts), never a second planner. Planner: refusals before `edit()`, per-joint skips named, ONE undo entry, output ASSERTED. A paired mortise is
    read-only on ANY part sharing its storage (`looseLockedMortises`). Plans and drawings read pairs ONLY from `looseTenonJoints`. Again/Remove never touch a stored rect tenon on the end.
    **PROHIBITION: never pair a mortise that seats a cut tenon, never pair by proximity, and never widen `mortiseFaults` to let a planned mortise pass.**
    **A Domino** is `Mortise.domino` on BOTH halves, `dominos.ts` the ONE table, `dominoOf` the ONE decision; read-only in Properties; never shortened (the later joint is skipped). **A picked tenon material**
    is `Mortise.material` on BOTH halves; `looseTenonOf` the ONE reader; never a joint condition.
    **An EXISTING mortise is fixed**: a new one meeting one or more, each head-on or SQUARE (a corner leg), is shortened alone to clear every one.
    **A later joint that would meet is STAGGERED** (a shop-made one narrowed too, else skipped); earlier and stored mortises never move (the full text). **LINKED legs: the FACE RULE** (`faceRuleFor`). **On LINKED parts Loose tenon plans the UNION** (the full text).
    **Doubled rows**: as inv 68's; Auto doubles only where two SOUND rows fit. **Round ends**: on both halves of SHOP-MADE joints (never a Domino); a pair's tenon is round when EITHER half is (`looseTenonOf.round`).

72. **A proud allowance is what is CUT, never the model; `proud.ts` is its ONE home** (`proudEnds`: finger-set and THROUGH-dovetail ends
    without an end band; `cutSize`/`proudCutStock`: core plus allowance, the same object at 0). Cut list rows, Buying, nesting, labels
    and glue-up strips read it; the joint lines print the depth to cut; one proud line (stations from the FINISHED end; diagrams finished).
    Nothing stored moves; at 0 byte for byte as before (fu 487/499, schema 77).
