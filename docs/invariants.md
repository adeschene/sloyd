# Sloyd — invariants, full text

> Split out of `CLAUDE.md` on 2026-10-20. This is the **full current text** of every invariant;
> `docs/invariants-condensed.md` carries each one condensed, and `CLAUDE.md` one line each (since
> 2026-12-12); every PROHIBITION is verbatim in all three. Keep them in step: when an invariant
> changes, change it here, then its condensed text, then its line. **Never renumber** — the
> numbers are cited from code comments, specs and `docs/follow-ups.md`. The text as it stood
> before the 2026-10-07 trim (with worked examples) is in `docs/history.md`.


Each cost real debugging. **Do not renumber them** — the numbers are cited from code
comments, specs and `docs/follow-ups.md`. These are condensed; the full text with its
worked examples is in `docs/history.md` ("Removed from CLAUDE.md, 2026-10-07").

1. **The document is the source of truth.** No component holds geometry state not derived
   from it; nothing writes a Three.js transform as a way of recording a change.
2. **`position` is the min corner.** `boardCenter` bridges to centre-origin meshes.
   `reorientedPosition` is the only home of the reorient pivot and takes the whole patch
   (post-patch extents). `grain` and `cuts` are absent from the reorient predicate, so cut
   edits have their own store actions. A future tool that moves *and* turns in one gesture
   must carry its own `position` in the same patch.
    `angleCuts` and `holes` are absent from the reorient predicate too (a slope or a bore moves nothing), and so are
    `curves` and `profiles`, and `bands` and `cornerRule` (a band moves nothing).
    `lean` is absent too: a lean moves no min corner (`position` is the PRE-lean box's, inv 57), and it has its own store actions
    (`setLean`, `levelEnds`). On a LEANING part a resize or turn keeps the PIVOT instead of the corner (`pivotKeptPosition`, inv 57).
    `tenons` is absent too (round tenons, schema 24, inv 58): a tenon moves no min corner and never changes the part's length, so it
    has its own store actions (`addTenon`, `updateTenon`, `removeTenon`). Bore leg sockets' Tenon the legs grows or shortens a leg on
    purpose, and its plan carries the leg's `length` AND `position` in one patch (Level the ends' shape, `levelPlan`).
    `dovetails` is absent too (dovetails, schema 26, inv 62): a dovetail moves no min corner, and it has its own store actions
    (`dovetailCorners`, `removeDovetail`). Dovetail the corners runs parts out on purpose, and writes each part's full after-state,
    size AND position, through `writeBackParts` with `keepWorld` (inv 61's write-back).
3. **The `dragging` ref guard in `Gizmo.tsx`**: never sync the document into the proxy
   mid-drag (jitter/drift). The capture-phase pointerdown resync (review 2026-11-22, V1) runs BEFORE a drag starts and keeps
   the guard: it moves the proxy only while `dragging` is false, so a field blurred by the press does not leave three-stdlib
   copying a stale start.
4. **Gesture snapshots are lazy** — taken on the first `edit()` in a gesture, never in
   `beginGesture()`, or undo gets no-op entries.
5. **A field with a local draft (`DimensionField`, `NameField`) skips adopting external
   changes while focused, so blur must resync from the stored value and must not commit
   when untouched.** Stored values are exact; display rounds. A MIXED field (`value: null`)
   must write nothing on an untouched blur; its test asserts the error state too.
   **A SETTLED field shows the STORED value (code review R13, P3):** a store action that declines silently (a size limit,
   R7; the explode gate) returns void like success and never changes `value`, so the adopt effect never runs; DimensionField
   therefore re-reads `value` once after every commit the caller took (a commit counter, not a ref: the commit's own
   `setText` is skipped when the typed text is already its formatted form). Every draft field adopts a change of its SHOWN
   value (a units switch) unless mid-edit — `AutoField` and Dovetails' `LengthField` key the effect on the shown text, since
   their formatter is a new function each render. A typed field owns its refusal (ruling R7): the sentence is the field's
   error, the typed text kept, until its own next commit, an external change of its value, or Escape; the cut rows too
   (R13, the user's ruling 2026-11-24). Escape in a field is the field's: a sheet's window Escape listener skips text entry.
6. **`add_header` does not merge across nginx levels** — `security-headers.conf` is
   `include`d in every block.
7. **`autoSave` must never throw**; it reports via `storage.available`.
8. **Names are unique among SIBLINGS** (the parts and assemblies of one container),
   enforced at add, duplicate, the name commit, Group, Ungroup and `migrateDocument`. Any
   new call site adding a part passes its name through `uniqueName`. New assemblies are
   `Assembly N`. So paths, and `flatDocument`'s names, are unique. **The separator glyph `›` is
   reserved: `cleanName` turns it into `>` where a name is WRITTEN (`renameItem`, Generate), and
   PROHIBITION: never in `uniqueName`, `dedupeNames` or on load** — a flat document names parts
   "Front › Leg" by construction and runs through `migrateDocument` (fu 227).
9. **`NameField` commits once, on blur or Enter — never per keystroke**; an emptied name
   reverts; `onCommit` returns the *stored* name.
10. **The gizmo clamp writes `size` before `updateMatrixWorld`, never `handle.scale`
    after**; two-sided, with a floor (`GIZMO_MIN_CAP_INCHES`).
11. **Migration steps run on raw data, before `validateBoard`, in version order**, because
    the validator's fallbacks are legal-but-wrong values. Upgrade first, validate second
    (the exceptions, v10→v11 and v11→v12, are in Versioning).
12. **Grain textures are cached and never disposed; per-board variation lives in the `uv`
    attribute, never on the texture.** Offset is zeroed on a `fit` axis.
13. *Retired in v3* (`axisDimensions` is single-sourced; since v8 derived from `axisFrame`,
    inv 44). Number kept.
14. **`bandRadius` is `hypot(d, k·delta)`**; u is seamless by that, v by folding about the
    pith line. `grainTexture.ts`'s `woodCut` comment is the statement — agree with it.
15. **Anything memoising on what `boardUVs` reads keys on `boardUVSignature`, never a
    hand-written field list.** The signature is the same for every solid of a board, so
    don't cache per solid on it alone. A dep entry over a value nothing subscribes to is
    the same failure. It includes every hole row (BoardMesh's memo keys on it) and every curve (its
    id and `CURVE_FIELDS` values, as `geometryKey` does) — profiles included, through `geometryBoard` (as chunk 1's curves); a swept profile (b1) appends its own suffix to the signature,
    `geometryKey` and the cut list's, only when the view holds one. Bands are NOT in `boardUVSignature`: BoardMesh's geometry and
    edge memos add `bandViewSignature(board, bandTypes)` (`viewport/bandFaces.ts`: each unfaulted band's side, kind, thickness and
    solid material, plus the corner rule once a glue line exists; `''` with none), because a band type edit keeps the board object.
    A mortise's, miter slot's, key kerf's or face slot's clean/faulted reading reads EVERY band, a faulted one included, which
    neither signature covers: BoardMesh adds `bandReadSignature(board, bandTypes)` (`bandFaces.ts`, by value, `''` with no band)
    to the meshes of a mortised part and to the lines of a part with any of the four, `''` otherwise (fu 724). The spline, key and
    loose-tenon half meshes key on `halvesSignature` (`viewport/halvesSignature.ts`: materials and part-local vertices, exact),
    never on the halves map's identity, which Viewport rebuilds per document (fu 814).
    Rectangular tenons and mortises (inv 67): the signature appends an `rt:` term for a BUILT rect tenon only (a faulted one is the
    plain part's) and an `mt:` term for every stored mortise (faulted ones are drawn too), each only when present, so a part with
    neither keeps its signature byte for byte.
16. **Edge lines come from `edgesOf`'s three-way choice (the cell grid's `pocketEdges`, or `bodyEdges` once a part has angle
    cuts, or `curvedEdges` for a curved part), read through `partGeometry(b).edges`, not from the solids.** (Cleanup round,
    fu 889: every drawer reads the cached `partGeometry(b).edges`; `boardEdges` is the same `edgesOf` on the same geometry
    board, uncached, and only tests call it.) General
    rule: a marker or line must sit on a feature that is actually drawn. A hole draws its rim on its entry face (and exit
    face when through) and, when blind, its bottom rim (a crease); its wall draws no facet lines. The exception: a hole's
    centre snap point sits in air (the mouth is air to `stockProbe`) — it is the centre of a drawn rim.
    A curve draws its outline on every plane square to its `through` and a line along `through` only at
    a SHARP outline vertex judged on the true arc — no facet lines, none at a tangent end or a bow's crown; a smooth
    point's line is suppressed per INTERVAL (where its wings are that curve's chord faces and the tangent-continuing face),
    never as a whole line, or a real crease where another feature meets the tangent point is erased. An arc's centre snap
    point may sit in air (the hole-centre exception, extended; a centre off the face is not offered); ends are `'corner'`,
    the crown `'edge-mid'`, the centre `'face-center'` (P5). The waste is air to `stockProbe` except a point ON an arc or
    on a straight side off the face boundary (P3: the middle of an arched edge is gone, an arc's end is kept).
    A stopped profile's run-out draws no facet lines: `bodyEdges`' `smoothPair` suppresses a stretch whose two wings are faces of
    ONE stopped profile, at least one a run-out face, on the same section edge or adjacent ones at a smooth section vertex
    (`profileEdge`, built and parsed only by `profileEdgeName`/`profileEdgeOf`); the stop's real creases stay. At each stop the
    profile's arc ends on the stop plane are `'corner'`s (P17); the spanned waste is air to `stockProbe` via `profileAirTester` (P3).
    A SWEPT profile (b1) draws no facet lines either way (`sweptSmoothPair`, `sweptEdges.ts`): none ACROSS the path between two
    chords of one arc at a smooth outline vertex (equal section runs), none ALONG it between two arc chords of its section, and no
    tangent line where a smooth section vertex meets the part's own broad or side face (a roundover's, as chunk 1 never draws); a
    cove's or bead's junction is sharp, a crease. A crease runs along the path at each SHARP section vertex. A B1a mitre draws a
    line only between DIFFERING sections (`profileValues` but id and run), never between equal ones, whatever the chord parity. A
    bead's quirk wall at the reach is its own tagged section face (`WALL_MARGIN`), never 52 facet lines. A swept profile's edges
    are BUILT from its section faces' tags (pinned equal to `bodyEdges` over the bodies on 25 fixtures). Arc ends and crowns lying
    in swept waste are not offered as snap points; swept waste is air to `stockProbe` (`sweptAirTester`, read on the BUILT path).
    A b2 STOP's run-out draws no facet lines either (its facets join each other, and its band at its OWN stop plane); its outline
    on the broad and side faces is drawn. **A run-out joins only faces of its own path end** — its own facets, or the band of that
    end's path chord (`sweep` 0 or n − 1), the end read off `BodyFace.stop` and the path, never the bare `runout` tag (a stop and a
    B1 station on one run can share one): where two passes of one run meet, whatever their end kinds, the crease is drawn. **The
    fast swept edge path skips edges but never faces, and decides a line between two section faces only where both cover the same
    stretch** (`coveredBothSides`); anything else, and every face an overlap piece cuts (`BodyFace.overlap`), is judged by
    `bodyEdges` with every face (a dropped face or a plane-only match drew phantom lines at T-junctions and stops). The fast path makes no candidate of a face the part's other bodies cover completely (`faceCover`); it stays a wing (chunk c2).
    A ROUND TENON (inv 58) draws its shoulder ring, its tip's outline and, in drawings, its silhouettes — never a seam or facet
    line on its round side (its two view curves meet only at smooth outline vertices, inv 48). Its shoulder ring's centre is a snap
    point though it sits in the tenon's WOOD (not put to `touchesStock`): the hole-centre exception, for the centre of a drawn ring.
    A DOVETAIL (inv 62) draws its sockets' straight outlines (every vertex sharp, so each is a real edge, no facet line); its snap
    points are every corner of every socket outline it draws (`dovetailCorners`, read off the view curves' own outlines,
    `socketOutlines`; dovetails spec, Amended 2026-11-29, DC-1, fu 870): a tails part's end-face and FLOOR corners on both
    thickness faces, a pins part's wide corners on the outside face (a half-blind pin's on the LAP plane) and narrow corners on
    the INSIDE face at both run stations (a lipped pin's at its shoulder and baseline, plus its rabbets' drawn corners, inv 62),
    each on wood (never a half pin's cut-away J-face corner, never a rabbet's air corner); the sockets are air to `stockProbe`, so no lattice point is offered in one. No exception to "on a drawn feature".
    A RECTANGULAR TENON (inv 67) draws its bodies' edges (`edgesOf` routes a part with a built one to the bodies path); its snap
    points are its section's four corners at the shoulder and four at the tip plus the shoulder face's four outer corners
    (`rectTenonCorners`, all body vertices; ruling: they lie on drawn edges, where a woodworker measures a shoulder from), and its
    waste — past the shoulder and outside the section — is air to `stockProbe` (`rectTenonWaste`, strict: the shoulder face and
    the tenon's surface stay wood), so the lattice offers no end-face point in the air beside a tenon. A ROUND rect tenon
    (`ends: 'round'`, fu 926) draws its shoulder and tip outlines (its stadium rings) and NO facet line on its round side: ONE
    smooth rule for both edge paths (`rectTenonSmoothPair`, `bodies.ts`) — two faces of one tenon (`rtenon` tag), both parallel to
    the length axis, turning by at most one chord (`2π / HOLE_SEGMENTS`), meet without a line; a square tenon's sides turn by 90°
    and never qualify, and a part with no round tenon never installs the rule (byte for byte as before). A TAPERED round tenon (fu
    449) takes the same rule widened (`tenonSmoothPair`): two `ttenon` faces of one tenon whose normals lean off the length axis by
    the cone's facet slope (1e-9), turning by at most one chord; its sides on paper come from the true cone
    (`taperedTenonSilhouettes`), its edges are tagged as the tenon and lifted off its own wood (`taperedEdgeLift`). Its suppressed facets are
    NOT recorded as profile joins (dropped before `joinsOf`); its Plans silhouettes come from its own stadium
    (`rectTenonSilhouettes`, `rectTenonDrawing.ts`, the round mortise's generator rule). Its snap points are its two APEXES and its
    section CENTRE at the shoulder and at the tip, plus the shoulder face's four outer corners (the section's rectangle corners are
    in air on a stadium). A MORTISE (inv 67) draws
    its mouth outline only, no wall facets (a faulted one's lines clipped to the stock and every angle cut's kept side,
    `mortiseLines`); its snap points are the mouth's four corners and its centre (the hole-centre exception: the centre sits in
    air, offered only when it lies on the stock), and its prism is air to `stockProbe` and to `lineFaces` through `inMortiseAir`
    (open across the section, closed at the caps: the mouth is air, as `insideHole`).
    Glue seams (fu 562) are NOT edges: they come only from `glueSeams.ts` (a stored glue-up's strip planes sliced through the part's own bodies), sit only on the part's surface, and are never part of `edges`, `visible` or `hidden`. Their snap points (fu 1075, seam snaps spec) come only from `capSnaps.ts`' `sectionSnapPointsFor`: a corner where a drawn sharp line crosses a seam at a turn of it, or at an open end (an end band), and an edge-mid at the middle of a straight run between two of those; never from a bore's rim or wall.
    Two curves whose tangent joins fall on ONE line (fu 477, round stock spec R4: a turned rung's four roundovers, a bullnose's two) leave
    no flat between them: `smoothLines` adds the pair of their own chord faces there, so no line runs along the join. Only a pair
    whose OTHER faces are one plane counts; every other part's edges are byte for byte what they were. Plans still draws such a part's
    long outline: it is the arcs' silhouettes (`silhouetteLines`), which those lines used to double.
17. **UVs are parent-relative and `FIT` resolves against the board, not the solid**, so
    figure runs continuously across a cut.
18. **On the cut list, stock dimensions collapse at display precision; cuts match
    EXACTLY.** Round what is bought, never what is machined.
19. **`LABEL_SIZE` has one home (the `<svg>` attribute); CSS never sets a font-size on
    diagram text, and `--font-num` must stay monospace.** The measured string and the drawn
    string must be the same string: assemble it in the module that builds it
    (`nesting.ts`, `diagram.ts`), never in the component. A non-ASCII glyph must be
    measured in a browser before it is trusted. A hole row's diagram label is its bench line (`holeLine`) as an HTML
    note under the figure, as angle cuts' notes are — never a measured SVG label (holes spec §4.3, amended). A curve's notes
    are HTML notes too, built by `curveLineEntries` (one note per entry, four equal corners one note).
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
    (guard-first shape). Three reasons to clear: the world moved (undo/redo when the
    restored doc is a DIFFERENT object, `replaceDocument`, delete/update); the feature
    underneath went (point-precise, `===`, called AFTER `edit()`); the user retargeted
    (`grabbed` only, via `selectionPatch`).
    - **PROHIBITION: no selection write may clear `tapeAnchor` or `tapeHover`.**
    - `clearGuides` clears both tape fields; that licence is not to be extended.
    - At `updateBoard`, `grabbed` keeps a board-precise clause and the tape fields are
      point-precise. Deleting the former or adding one for the latter breaks behaviour that
      only the "keeps" tests catch.
    - The enumeration lives only at `tapeHover`'s declaration in `store.ts`; never restate it.
    - **A guide-owned point may be a line CROSSING** (construction lines, schema 31): `SnapOwner` is `{ type: 'guide'; id; cross? }`, `cross`
      present only on a crossing (`id` the first line in array order, `cross` the second), and a slid point on one line is owned by that line
      alone. "Owned by guide G" is `ownedByGuide` (`id === G || cross === G`), never `owner.id === G` alone: `removeGuide`'s anchor and
      hover clauses use it, so removing either line of a held crossing drops it and removing a third line leaves it. `sameSnapPoint` compares
      `cross` too. Lines never move, so removal is the only way a line leaves a held point stale; no new held field.
    - **A lean edit moves the world under a held point** (splayed legs, inv 57): `setLean` and `levelEnds` end in `judgeHeld()`, the
      same point-precise path a resize takes (`updateBoards`), because a leaning part's snap points are its lean-mapped lattice. No
      board-precise tape clause was added for it.
    - **A held point may carry `board` or `base`** (construction lines round 2, schema 32). A LINE-FACE hit (`kind: 'line-face'`) is owned by
      its LINE with the part it sits on in `SnapOwner.board`: it depends on two things, so it is dropped when either changes. The line
      going or being edited drops it through `ownedByGuide` with no new clause; the part moving or changing drops it through the same
      point-precise judgement a board-owned point gets (`judgeHeld`/`dropHeldIfGone`, called AFTER `edit()`): it survives when the same
      line's `lineFaceHits` on that part, recomputed on the post-edit document, still include it (`sameSnapPoint` compares `board` too).
      `deleteBoards` drops it when its part goes, and `rekeyHeld` re-keys `owner.board`. A STEPPED anchor (`kind: 'offset'`, Shift+Enter
      in the tape readout) carries `base`, the ROOT feature point the steps started from (never itself stepped; `owner` a copy of the
      base's owner): it survives exactly as long as its base would, so every held-point judgement reads `heldRoot(p)` (`p.base ?? p`) and
      the part it depends on is `heldBoard(p)`; `rekeyHeld` re-keys both the point and its base, and `sameSnapPoint` compares `base`.
      A stepped anchor is only ever `tapeAnchor`: never a hover, a grab or a candidate. **`moveGuideLine` (typing a line's
      coordinates) and `removeGuide` drop every held point owned by the line through ONE shared helper, `dropHeldOwnedBy`**, before
      `edit()`, so the two cannot drift apart. The enumeration at `tapeHover`'s declaration gains its sentences there only.
    - **A held point may be a section CAP point** (cap snaps, fu 349, inv 51): board-owned, from `sectionSnapPointsFor`, which BEGINS
      with `snapPointsFor` whatever the section. Its survival reads the CURRENT `section`: `dropHeldIfGone` judges a board-owned point
      against `sectionSnapPointsFor(board, section)` (so an edit that keeps a held cap corner keeps it), and `setSection` ends in
      `dropCapPointsIfGone`, the same point-precise judgement under the NEW section of each held point ON the previous plane ("the feature underneath went"), clearing
      `tapeAxis` with the anchor. Because the list begins with `snapPointsFor`, only a CAP-only point can go there: a lattice or
      feature point is never cleared by a section change, so `goToView` (which calls `setSection`) clears no such anchor (inv 43's
      prohibition holds), and a held point on the removed side stays, as before. **PROHIBITION: never judge held points on a section
      change against anything but `sectionSnapPointsFor`, and never let a section change clear a point its part's `snapPointsFor`
      offers.**
25. **Exact moves are never rounded to the drag grid (`SNAP_INCHES`, or 1 mm in a metric project — `snapToGrid`)**: snap move, click-placed guide,
    ray-typed guide, axis-placed guide, copy in a row (copy k = original + k·step·sign,
    never from the previous copy), and align and space evenly (align spec: each item's own exact world delta, one edit, never
    through `moveGroupTo`; an inner item placed from the FIRST item's max, never a running position; equal centres, fu 535: each inner
    CENTRE placed at the first's centre + j·pitch, never a running position; align to a target, fu 534: every item's edge onto the
    floor's 0, a typed value or a guide's own coordinate, exact; a typed gap or pitch, fu 536: every item placed from the LOWEST along
    the axis, never a running position), and stretch (inv 64:
    `δ` computed once and added to every number past the line, in imperial and metric alike). Round what a free drag
    produced, nothing else.
    **Construction lines (schema 31) add two entries:** a CROSSING OF TWO AXIS LINES is exact (`lineCrossings`: the two lines agree on the third axis by `===`,
    every value read straight from a stored coordinate, no epsilon, no arithmetic), and a point SLID along a line (`pickOnLine`) rounds only its
    coordinate ALONG the line, through `snapToGrid` (1/16" or 1 mm), the other two staying the line's own, exact; a Move to a slid target moves by
    the exact delta to that rounded point. A line itself is placed exactly (`tapeLineFor`/`canonicalLine`, `at[axis] = 0`).
    **Round 2 (schema 32) changes and adds entries.** A crossing involving an OBLIQUE line is COMPUTED, not exact: the lines cross when
    their closest approach is under `CROSS_TOLERANCE` (1e-6"), at the midpoint of that segment; parallel lines never cross. A point
    slid along an oblique line rounds its DISTANCE FROM `at` through `snapToGrid` (the only free coordinate; its world coordinates
    `at + t·u` are computed and cannot be on the world grid). A typed line edit (`moveGuideLine`) stores the typed value EXACTLY, canonicalised
    (`at[axis] = 0`). An AXIS line's face hit on a face SQUARE to it (the face plane's normal ±that axis) is exact: its coordinate along the axis
    is the plane's own constant, ASSIGNED and never computed back through `t` (`a + (c − a)` is not always `c`), the other two the line's
    stored values; every other face hit is computed. Shift+Enter's step is `offsetPoint` from the root: exact arithmetic from typed numbers, never rounded.
    **A free drag of a LEANING part rounds the drag DELTA, never a corner** (`dragTarget`, Gizmo.tsx; splayed legs §6.2, inv 57): its
    pre-lean corner is off-grid after Level the ends, and its real-bounds corner would move the seat joint. A snap onto a leaning
    part's point moves the moving part by an exact world delta, unrounded, as before.
    **A free drag rounds ONLY THE AXES IT MOVED (review 2026-11-22, D5).** three-stdlib zeroes the drag's offset on every axis outside
    the handle's, so an unmoved axis has a delta of exactly 0 and keeps its stored coordinate EXACTLY, off the grid or not (a snap
    move's result, a typed position, 23/32" stock); a moved axis rounds as before (the corner, or the delta for a leaning part). A
    press with no travel writes nothing. Every gizmo commit is the mouse-down corner READ FROM THE STORE plus the drag's delta
    (`dragTarget`'s `moved`; a group passes `moved` to `moveGroupTo`). An on-grid part behaves byte for byte as before.
26. **`grabbed` is a `BoardSnapPoint`**, so a guide-owned grab cannot be constructed. Do
    not add a runtime owner-type guard to `commitSnapMove`; the self-snap guard's
    `target.owner.type === 'board'` check is real and stays. `tapeAnchor`/`tapeHover` are
    wide `SnapPoint`s on purpose.
27. **Every window-level shortcut lives in `App`'s ONE keydown effect; any new `window`
    listener takes the modal flag (`modalOpen`) explicitly**, because `inert` cannot reach
    a window listener. `Viewport` gets it as `shortcutsSuspended`. The modifier test is
    part of the condition, not an early return, or Ctrl+Z is swallowed. `TapeReadout`'s own
    X/Y/Z branch is forced, not redundant.
    **Text entry is only what a person TYPES into (code review R13, P4, decision D13):** text-like inputs (text, search,
    email, url, tel, password, number), textareas and editable content (`isTextEntry`). The window guard is `keepsKey`: text
    entry keeps every key; a focused SELECT keeps unmodified printable keys and arrows only; a checkbox, radio or slider keeps
    nothing (they keep focus after a change, and once swallowed Ctrl+Z, Delete and Escape).
28. **`TapeReadout` stays unconditionally mounted** (it owns `tapeTyped`'s anchor-loss
    clear), and typed capture APPENDS. The displayed text and the next keystroke's effect
    must not disagree.
29. **`autoSave(id, doc)` takes the id as an argument, never adapter state.** The
    `activeId` dep entry is load-bearing (the edit-wins restore path: an edit that beats the
    restore becomes a NEW project, and a second edit made while that project is being created
    is armed only by `activeId` changing); do not remove it.
    Every switch FLUSHES the pending write first. The pending record is `{ write, timer }`
    with `write` a thunk capturing the matched pair. **PROHIBITION: do not split it into
    refs, read `activeId` back in the flush, or put the id or doc back on the record.**
    **A load is not a save (review 2026-11-22, D1):** `committed` holds what storage holds for
    the open project — the document last LOADED into it or last WRITTEN to it (by the write
    thunk, on success) — and autosave arms only when the screen differs from it. Boot, opening
    a row and every other adoption write nothing; an undo back to the last write writes
    nothing; an undo back to the loaded document AFTER a write is written (compare with the
    last write, never only the last load). An edit that beats the restore is never written
    into the restored project's slot. **A failed write is kept (D2):** `autoSave` resolves its
    own verdict; a failed flush keeps the record and retries it, and Open, New, Import and
    Duplicate refuse while it fails (Delete does not: it frees room, and a background delete
    retries at once). The failure is App state for the open project (`writeFailed`), never
    read off `available`, which any later write sets true. `pagehide` and the page going hidden
    flush, and `p.write()` is called before any await so the flush is synchronous on this
    adapter (X1). Another tab writing or removing the open project (`watchProject`) stops this
    tab saving it until the project is opened again (X2).
30. **`sloyd.autosave.v1` is never deleted and never written after adoption; adoption fires
    only when the index key is ABSENT** (raw `getItem`, before parsing). An unusable or
    newer index refuses and writes nothing (read-only, banner shown). A missing `activeId`
    or empty `projects` is not adoption.
31. **Write the project key, verify it reads back, THEN commit the index — in one
    primitive, `writeVerifiedProject`.** `autoSave` refuses an id with no index row. Every
    mutation reads through `readIndexForWrite` and refuses on an unusable index;
    `deleteProject` refuses before touching the project key. A project key whose index row
    could not be committed is removed (`createProject`, `adopt`, `addUntitledProject`; review
    L6). Deleting the open project hands back the first survivor that LOADS, read
    synchronously (`readProjectNow`) so its index write stays in the run of its read; an
    unreadable one is skipped and kept as stored, never returned as a blank stand-in, and when
    none loads a fresh Untitled joins them (review L1).
32. **Every adopting handler bumps ONE `switchToken`; the last to start owns the
    outcome.** Never decline a second click. The token check sits on the same side as the
    persisted-id write (hence `createProject(…, { activate: false })` then
    `setActiveProject`). `onDeleteProject` is the documented exception; `deleteProject`'s
    index writes stay synchronous with its read. A switch blocked by a failed flush (inv 29) is
    not a decline: the token is bumped BEFORE the flush, so a later click flushes again and
    wins if the write lands. Every adoption goes through `adoptProject`.
33. **Duplicate ids are repaired on LOAD by `takeId`; the FIRST keeps its id**, the later
    is re-minted (never all of them), and `seen.add` lives inside `takeId`. Scopes: part and instance ids per
    container; definition and shape ids per document; cut ids per board (per shape for a
    shape), and so angle-cut, hole, curve, round-tenon (schema 24, inv 58) and dovetail ids (schema 26, inv 62); profile ids share the part's CURVE scope (curves validated first), so the
    geometry view never holds two curves with one id. Rectangular-tenon ids (schema 37, inv 67) share the ROUND tenons' scope (one
    `seen` set, round tenons validated first, so a Plans tag `featureTag(id, 'tenon', tid)` never names two tenons; the store mints both
    through the global `nextId()`); mortise ids are their own per-board (per-Shape) scope, and so are miter slot ids (schema 39, inv 68) and miter key ids (schema 41, inv 69, a scope apart from slots'). Face biscuit slot ids (schema 43, inv 70) share the MITER SLOTS' scope: ONE `seen` set per board (per Shape) across `miterSlots` and `biscuitSlots`, the miter slots validated first, so the first keeps its id and the slot deciders' self-exclusion by id (`o.id !== s.id`) never skips another slot, and a Plans tag `part:biscuit:<id>` never names two slots. Band type ids per document (one `seen` set; the built-in's id fixed);
    bands carry no id (keyed by side); saved-view ids per document (one `seen` set, `validateViews`). `/` in an id is re-minted — except a band type's or hardware type's id (`takeRefId`, code review L8, 2026-11-22): `Band.type` and `HardwareUse.type` reference it, and `/` separates only occurrence paths, which a type id never stands in, so re-minting it left every use dangling; a DUPLICATE type id is still re-minted (the banding and hardware specs' §2.3). A guide with no id is dropped. A construction line (schema 31) is a guide, so a line and a point share the one `guides` scope (one `seen` set, `validateGuides`); a duplicate line is kept by content and its id re-minted. An OBLIQUE line (schema 32, `to`) shares that scope too: all three kinds (point, axis line, oblique line) run through the one `validateGuides` and the one `seen` set. References
    (`Instance.definition`, `ShapedBoard.shape`) are resolved by DROPPING the duplicate or
    the dangling part, never by re-minting, so nothing is rewritten. A future field pointing
    at a board by id breaks the single-pass repair. **`views[].hidden` is exempt: it is a hint, never a reference** — load never
    repairs it, a missing id is skipped on restore, and Group/Ungroup re-key it in the same edit (saved views spec §2). **`views[].selection`
    (schema 50, fu 540) is exempt the same way:** a hint, never repaired on load; an id naming no item is dropped on going to the view, and
    Group/Ungroup re-key it in the same edit by `hidden`'s rule. **A placed dimension's anchor `part` (schema 33, inv 65) is exempt the same way:** a hint resolved at read time, never repaired or dropped
    on load (a missing part detaches the dimension), re-keyed by Group/Ungroup in the same edit; dimension ids go through `takeId` in their own scope.
34. **`gesturing`/`gestureSnapshotTaken` are store state so `replaceDocument` can reset
    them — the only reset.** **PROHIBITION: they must not join `restore`'s clear list, and
    no component may read either.** A test of this asserts an undo entry, never a flag.
35. **`FACE_AXES` carries each UV axis's SIGN, applied BEFORE the swap**, in the table
    itself, read back off a real `BoxGeometry` (three of twelve axes run backwards). A UV
    test must check an interior number (`uv − position/tileInches` constant per board), not
    only extremes.
    A SLOPED face (angle cuts) takes the plan of the world axis its normal is nearest, a tie going to the cut's `face`
    (a miter reads as end grain, a taper as long grain); `bodyMesh` reads UVs off vertex world offsets through the same plans.
    A curve's chord face takes the plan of its nearest world axis too; around an arc the plan switches
    partway, and the grain seam there is ACCEPTED (the user's ruling, recorded with fu 336 for a texture/shader session).
36. **Generation never adopts a project**: `createProject(doc, { activate: false })` and
    nothing else. "Open when done" must call `openProject`.
37. **The generation history is append-only; `LlmMessage` is opaque so it stays that way.**
    Assistant turns go back verbatim (thinking and fallback blocks included); do not
    "clean" them.
38. **`overlap` and joinery's blockers/trims are measured between SOLIDS via `worldSolids`**, never
    `solidWorldBox`; `worldSolids` are pocket-cell BOXES, angle cuts ignored (the drawings occlude with
    `worldBodies` instead, inv 47). **A pair with a tapered part is measured on real bodies** (fu 302: the
    intersection of the two parts' world bodies via `clipConvex`, its extents reported as today's box overlap; only when
    their boxes overlap; `worldBodyFaces` is the checks' body crossing, pinned against `worldBox`), and
    **the tip check weighs a tapered part by its real bodies** (fu 303, `partMass`); an untapered pair's overlap and an
    untapered part's weight (a notched part included: its box) are byte-for-byte as before. **Held/hangs contacts, grounding's `connected` and the tip footprint read
    `contactSolids` when a part is tapered** (a tapered part counts only where it is still flat); a pair of
    untapered parts keeps its BOXES in `connected`, and an untapered part keeps its box as its footprint,
    byte-for-byte. Contact reads `contactSolids` for any ANGLED part (`isAngled`): a taper's flat wood as before, then every
    miter, bevel and chamfer splits it around its touched box (`touchedRegion`/`splitRegion`), so a sloped face is never a
    contact (the user's ruling: a miter does not hold). `faceContacts` stays on boxes. Joinery refuses any angle cut running
    into a joint (`joineryRefusal`); Refine accepts every kind in standard form (`worldTapers`, `worldAngles`) and refuses the rest (`'taper-form'`, `'angle-form'`). Do not raise `TOUCH` to make joints
    pass; do not drop the check. **Holes are ignored** by overlap, held/hangs, tip, contact and grounding: a hole never
    decides support — with SEVEN exceptions, each a JOINT: a seated round tenon (below, inv 58), a dowel joint (below, inv 66), a
    seated rectangular tenon in a mortise (below, inv 67), a spline joint's matched miter slots (below, inv 68), a key joint's
    matched key kerfs (below, inv 69), a biscuit joint's matched biscuit slots (inv 68: `biscuitJoints`, the same size on both; a
    FACE biscuit slot's pair on two opposed stock faces, inv 70, is the same exception) and a loose-tenon joint's paired mortises
    (below, inv 71).
    **A LEANING part (splayed legs §7, inv 57) is measured on its real, leaned bodies:** a pair with a leaning part always takes the
    real-bodies overlap path (`worldBodyFaces`, now in `leanContacts.ts` with the lean composed; gated on the leaning part's REAL
    bounds, never its pre-lean solids, and never falling back to boxes), even with no angle cut; `partMass` weighs leaned bodies (the
    box path only for `!isAngled && !leans`). Its boxes for too-small, too-large and the nearest-part distance are `partBounds`;
    `faceContacts` (joinery's sites) keeps the pre-lean boxes, since joinery refuses a leaning document. Its contacts are only its
    LEVEL faces (`levelFaces`: leaned body faces whose world normal is ±Y within `LEVEL_EPS` = 1e-9, which admits float error only —
    a 0.5° slope is not a contact, mutation-tested), matched against another part's level face within `TOUCH` in y with real plan
    overlap (`overlapArea` > `REST_AREA` = 1e-9 sq in, against the ~1e-15 slivers of an edge-only meeting); its pre-lean boxes make no
    contact (`touching` is `[]`). Every walk is gated on `leaning`, computed once: a lean-free document takes today's expressions,
    and its check results are pinned byte for byte (`leanFreeChecks.test.ts`, a sha of every violation over eight fixtures).
    **A seated ROUND TENON is THE FIRST EXCEPTION to "holes are ignored"** (round tenons spec §5, inv 58; `tenonJoints.ts`): a part's
    bodies stay hole-free (inv 50), so a bore still never decides an overlap, a contact, the footprint or the weight — except that a
    single bore a seated tenon fills (`seatedIn`) makes that tenon a JOINT. Nothing else about a hole reaches the checks. A joint's
    tenon is not measured against its socket's part: that pair's bodies are cut at the tenon's shoulder (`withoutTenon`, the
    shoulder's kept half-space), so a shoulder pushed into the seat is still an overlap and every other pair is measured as before.
    A tenon that is NOT seated but runs where a single bore of the other part is (`tenonMeetsBore`: a bore on its axis it enters by
    more than `TOUCH`, or one of its diameter on another line within the two radii) gets the overlap's hint ` — its round tenon
    doesn't match the socket there` (`TENON_HINT`), the tenoned part named first. **A part with a BUILT tenon is measured on its real
    bodies** (`realBodied` = `isAngled(b) || builtTenons(b).length > 0`, read wherever `isAngled` chose real bodies: the overlap path,
    `contactSolids`, `partMass`); a part whose tenons are all faulted builds none and checks exactly as its tenon-free twin (ruling
    T7h). **A built tenon's wood, its tip disc included, is never a contact** (ruling T7f): not a rest, not the floor, not grounding's
    `connected`, not the tip footprint. An unleaned part reads `contactRegions` trimmed to its shoulders (as a taper's stations), and
    its floor test is that trimmed wood (`stands`, replacing the box's `min[1] <= TOUCH` wherever a floor test is made, only for a
    part with a built tenon); a leaning part reads `checkedLevelFaces` (its leaned bodies cut at every shoulder, then `levelFaces`'
    rule). `levelFaces` itself keeps the tips (Bore leg sockets finds legs by them). So a part standing only on a foot tenon's tip is
    not on the floor. One scan (`anyTenon`): a document with no built tenon takes every path above unchanged.
    **A DOWEL JOINT is THE SECOND EXCEPTION to "holes are ignored"** (aprons spec §5.1, inv 66; `dowelJoints.ts`, THE recogniser): two
    or more dowel pairs between the same two parts (a pair: two single blind headless bores, in no cam pair, of one diameter, coaxial
    by `boreAlongAxis`, facing, their mouth centres within `TOUCH`, an entering bore's mouth on its cut plane) make a JOINT. It joins its
    two parts in `partners` beside the tenon joint (inv 39 (d)) and NOTHING else reaches the checks: bodies stay hole-free (inv 50), so
    overlap, contact, the footprint and the weight do not change, and the tenon-only paths (`withoutTenon`, `pairBodies`, the hint,
    `stands`) stay gated on `anyTenon` alone. An apron's end lies on its leg's sloped face, and a sloped face is never a contact. A
    document with no dowel pair passes `partners` and `joint` exactly as before (`leanFreeChecks.test.ts`, by sha).
    **A SEATED RECTANGULAR TENON is THE THIRD EXCEPTION to "holes are ignored"** (apron tenons spec §5.1, inv 67; `mortiseJoints.ts`,
    THE recogniser `seatedInMortise`): a mortise is hole-like (bodies stay mortise-free, inv 50), and the one way it reaches the
    checks is as the seat of a built tenon. A mortise joint is the third kind of `partners` entry (inv 39 (d)). **A seated tenon's
    wood is excluded from overlap against its mortise's part ONLY** (`pairBodies`: that pair's tenoned bodies clipped to the
    shoulder's kept side, `withoutRectTenon`, the plane through the shoulder's outer corners mapped to the world, its sense from a
    mapped point on the kept side); against any other part, or unseated, it is wood like any other and an overlap is reported. **A
    part with a BUILT rect tenon is `realBodied`**, and **its tenon's wood is never a contact, seated or not**: `contactRegions` trims
    the length span at the shoulder's INNERMOST stock corner (exact on a square shoulder; on an oblique one conservative — the sliver
    of real wood behind the shoulder is given up, never air claimed), `stands` reads that trimmed wood (a post standing only on a
    foot tenon is not on the floor), and a leaning part's `checkedLevelFaces` cuts its bodies at each shoulder. One scan (`anyRect`)
    widens the gates (`partners`, `sideBodies`, `stands`), and `mortised = anyRect ? mortiseJoints(doc) : []`; `anyTenon` still
    means ROUND tenons only (`mismatch` and `TENON_HINT` untouched). A document with no rect tenon takes every path as before
    (`leanFreeChecks.test.ts`: the eight fixtures' sha reused, and a mortised-only frame pinned by its own sha taken before the change).
    **A SPLINE JOINT is THE FOURTH EXCEPTION to "holes are ignored"** (splined miters spec §6, inv 68; `splines.ts`, THE recogniser
    `splineJoints`): a miter slot is hole-like (bodies stay slot-free) and the spline no body and no part, so the one way a slot
    reaches the checks is as half of a matched pair, which joins its two parts in `partners` (inv 39 (d)) and does nothing else:
    overlap, contact, the footprint and the weight do not change, and a sloped miter face is still never a contact (a splined frame
    is held by its joints, not its miters). A slot's KEPT faults are listed after every other check, one `slot-fault` per slot and
    fault kind (`ViolationKind` gains `'slot-fault'`; `problemKey` keys it by message, as `hole-fault`). One scan (`anySlot`): a
    slot-free document passes `partners` and `joint` exactly as before.
    **A KEY JOINT is THE FIFTH EXCEPTION** (keyed miters spec §6, inv 69; `keyedMiters.ts`, THE recogniser `keyJoints`), on the
    spline joint's terms word for word: a key kerf is hole-like (bodies stay kerf-free) and the key no body and no part, so a kerf
    reaches the checks only as half of a matched pair, which joins its two parts in `partners` (inv 39 (d)) and does nothing else
    (overlap, contact, the footprint unchanged; a sloped miter face still never a contact). A kerf's KEPT faults are listed after the
    slot faults, one `key-fault` per kerf and fault kind (`ViolationKind` gains `'key-fault'`, also keyed in `assemblyChecks.ts` and
    `generate/run.ts`). One scan (`anyKey`): a key-free document passes `partners` and `joint` exactly as before.
    **A BISCUIT JOINT is THE SIXTH EXCEPTION** (biscuits spec §6, inv 68; `splines.ts`, THE recogniser `biscuitJoints`), on the spline
    joint's terms word for word: a biscuit slot is hole-like (bodies stay slot-free) and the biscuit no body and no part, so a biscuit
    slot reaches the checks only as half of a matched pair of ONE size (never paired with a spline slot, which `splineJoints` keeps),
    which joins its two parts in `partners` (inv 39 (d)) and does nothing else (overlap, contact, the footprint and the weight
    unchanged; a sloped miter face still never a contact). Its KEPT faults are `slot-fault`s naming a biscuit slot. It rides the
    spline joint's one scan (`anySlot`): a slot-free document passes `partners` and `joint` exactly as before.
    **A FACE biscuit pair is the same sixth exception** (butt biscuits spec §6, inv 70): a face biscuit slot is hole-like and reaches
    the checks only as half of a face pair of `biscuitJoints` (two fault-free face slots of ONE size on two parts' opposed faces,
    mouths coinciding within `TOUCH`; never paired with a miter slot), which joins its two parts in `partners` and does nothing else.
    Its KEPT faults are `slot-fault`s naming a biscuit slot, after the miter slot faults and before the kerf faults. The joint list is
    built when `anySlot || anyFaceSlot` (`designCheck.ts`; `anySlot` alone never reached a face-only carcase, and it still gates the
    spline readers alone), so a document with no slot of either kind passes `partners` and `joint` exactly as before.
    **A LOOSE-TENON JOINT is THE SEVENTH EXCEPTION** (loose tenons spec §6, inv 71; `looseTenons.ts`, THE recogniser
    `looseTenonJoints`), on the key joint's terms: a mortise is hole-like (bodies stay mortise-free, inv 50) and the loose tenon no
    body and no part, so a mortise reaches the checks as a loose half only when it is half of a recognised pair (two fault-free,
    blind, step-free mortises on two parts, not claimed by a seated cut tenon, axes antiparallel, sections equal in either pairing,
    mouths coinciding within `TOUCH`), which joins its two parts in `partners` (inv 39 (d)) and does nothing else: overlap, contact,
    the footprint and `partMass` do not change (nothing was ever measured on a mortise; the pair's two mortises are already exempt as
    holes, and no tenon solid exists to overlap). A faulted mortise is never a loose half; whatever reported it before reports it as
    today. One gate (`hasLooseCandidates`: two different parts each with a blind, step-free mortise; no
    fault or geometry read): a document without one passes `partners` and `joint` exactly as before (`designCheck.loose.test.ts`;
    the `leanFreeChecks.test.ts` shas unchanged).
    **A part with a BUILT DOVETAIL is measured on its real bodies too** (dovetails spec §5.3, the user's ruling 2026-10-27, inv 62):
    `realBodied` = `isAngled(b) || builtTenons(b).length > 0 || builtDovetails(b).length > 0`, so a dovetailed corner's two
    interpenetrating boxes never read as overlap (its bodies partition the corner). Its contacts (`contactRegions`' last step,
    `dovetailContacts`) are the wood behind each baseline plus, per tail or pin and half pin, the box INSCRIBED at its narrowest J
    span (a tail's baseline span, a pin's outside-face span) over the dovetail's depth — never over-claiming wood: the angled cheeks
    are never a contact, the two parts' inscribed boxes only touch, and a tail's flat underside rests on the pin part's wood behind
    its baseline. Its floor test stays the box's (`stands` is a tenon and curve rule). A part whose dovetails are all faulted builds none and
    checks exactly as its dovetail-free twin; a dovetail-free document's results are unchanged. No new kind of support (inv 39).
    **Half-blind (schema 27, inv 62):** a half-blind pin part's pin boxes are the through ones (each pin's narrowest J span — at the
    lap plane, the same bounds as the outside plane — over the whole thickness: the part in front of the lap plane is lap wood, so
    nothing is over-claimed), and it gains ONE contact box for the lap slab (the whole J span, the run `depth`, the
    thickness from the outside face to the lap plane), where the tails' end faces rest; no tested verdict depends on that box
    (removing it fails only its own presence test; kept as the spec asks, it never over-claims). A half-blind drawer on the floor and a carcass with a
    half-blind top check clean.
    **Lipped (schema 34, inv 62):** a lipped pin part's tail and pin boxes are shifted `L` in from the end (the run span
    `[E − σ(L + depth), E − σL]`, at `dovetailSpan`'s offset on J), the behind trim reads `dovetailRun` (`depth + L`), the lap-slab box
    runs from the baseline to the END face (the lip is real wood), and on a part with J lips the behind regions are SPLIT around each
    J rabbet's air (the J lip's wood beside it stays a contact). No new kind of support: a lipped drawer checks clean with each edge
    choice, and `All round` on the floor (its bottom lip below y = 0) is pinned clean.
    **Uneven corners (schema 35, inv 62):** a part with plain margins gains ONE contact box per margin: the margin's J band (`[0, j0]` or
    `[j1, b[J]]` from `dovetailSpan`) × the joint's run (baseline to the end face, or to the shoulder on a lipped pins entry, the end-most
    `lip` of rabbet air left out — the lap strip there is already the lap slab's, which spans the whole J) × the whole thickness,
    intersected with the untrimmed regions; even entries add nothing. It is real wood, so it is a contact; the spec's reason ("the drawer's
    only floor contact") was wrong — the wood behind the baseline keeps the whole J, so a plain front stands on its middle anyway (Amended
    (build) UC-SD1). Pinned: a FOOTED drawer (notched along its bottom between the baselines, so the end plain bands are the only floor
    contacts) checks clean, and removing the boxes fails it for THROUGH (on half-blind and lipped the lap slab holds the floor; those are
    pinned by sampled points over the plain bands); a through TAILS Hi's plain band is a contact; no two uneven parts interpenetrate by
    more than 1e-9. No new kind of support.
    **A part with CURVES is measured on its real bodies too** (AI-curves spec §2, B3, B5, B8; fu 363): `realBodied` also holds when
    `b.curves.length > 0` (`boardBodies` builds every curve, faulted or not, inv 48, so no filter), so a pair with a curved part
    takes the real-bodies overlap path, `partMass` weighs the kept wood (a curve's waste is no longer wood), and contact,
    grounding's `connected` and the tip footprint read `contactSolids`. `contactRegions` gains a CURVE step, after the angle-cut
    step and before the dovetail step: each curve's WASTE BOUNDING BOX in stored (u, v), over the TRUE arcs (`curves.ts`
    `wasteBounds`: an arc's extreme points where it bows outward, not only its chord ends; clipped to the face), through the whole
    `through` dimension, is split out of every region by `splitRegion` (`face`/`from` an edge the box reaches, exact for all three
    presets; a box reaching no edge — an inner cut-out of an imported waste — takes the shallowest strip, an under-count, B8).
    Contact regions are boxes and never over-claim WOOD: every curved face and all the air is excluded, at the cost of the flat wood
    inside the box (a top resting across a bow's strip reads less coverage, never more). One KNOWN over-claim comes from the box's
    face: the region above an arch's waste box starts at the crown's height, so a part flush with that plane under the arch is
    connected to the arched part (and HELD when that face is its broad face) although it touches only the crown line (no realistic
    furniture case; the controller's ruling, Task 1). The exact cover for both is fu 630. **The floor test (B3):** `stands` is
    built when any part has a built tenon OR a curve (`anyTenon || anyCurve`), and a curved part stands only where its
    `contactSolids` reach the floor, so a bow or a full-length arch on a bottom edge is not on the floor and a bracket-foot
    cut-out stands on its feet; a curve-free, tenon-free document builds no `stands`. **A leaning curved part (B5)** takes
    `checkedLevelFaces`' body path and skips every face tagged `curve` (`BodyFace.curve`; `worldBodyFaces` carries that tag and no
    other), so a level arc chord is never a contact. The skip is conservative: it drops every cap a curve's clip makes, a straight
    line of a non-preset waste inside the face too (spec Amended (build) A1). `levelFaces` itself skips a `curve`-tagged face too
    (fu 633, 2026-12-09: it had kept them, so Bore leg sockets and Level the ends could find or level a leg by an arc chord). A curve-free part takes every path above unchanged: the Shaker table's checks
    are pinned before and after (`designCheck.curves.test.ts`), and `designCheckPerf.test.ts` guards a curved hall table's
    `checkDesign` (40 ms, the MINIMUM of 9, inv 50).
39. **Support means HELD: every part off the floor is resting, between (≥ 50% coverage of
    both faces of X or Z) or lapped (a broad face; a top contact only under the stated
    one-level conditions), and the piece must not tip.** **PROHIBITION: do not drop (c),
    the coverage threshold, or either half of the top-face clause.** One fault, one report.
    `groundedSet` is the ONE grounding walk. Known limits: follow-up 176.
    **HELD WITHOUT ME (decision D6, code review R8, fu 879): what holds a part must be held without it.** In the OUTER test of
    `isHeld` (the one `hangsMessage` asks, `allowTop`): **(a)** a part UNDER it counts only when that part reaches the floor
    without it (`groundedWithout(i)`, the walk's seed asked first) — no more, because a load on a hanging part is that part's
    fault (a crate on a hanging shelf is not blamed; a shelf resting on a strip that hangs from a post leaves the STRIP blamed);
    **(c)** a contact on a SIDE broad face counts only under the top-face clause's own guard (the part lapped is on the floor,
    or reaches it without this part AND meets (a), (b) or (c) one level down with this part removed) — a lap is symmetric, so
    it cannot tell which part carries which, and two panels lapped to each other hold neither (this closes fu 176's mutual lap).
    The INNER one-level test (`allowTop` false) keeps (a) and (c) unguarded, exactly as the top-face clause's inner test always
    ran: that is what bounds the recursion (two strips under a hanging shelf blame only the shelf). **THE CLEAT UNDER A TOP (R8b,
    the user's option 1, 2026-11-24):** the inner test never counted a TOP contact, so D6's side-lap guard flagged a strip glued
    to the side of a cleat screwed up under a table top (the cleat is held only by its top face) — a sound design D6 newly flagged,
    deployed in `d3219460` and caught in R8b by a fixture no suite or stored design had. Now, when D6's side lap or N1-d's joint
    asks the inner test (`innerTop`), a top contact on the partner's broad face counts when the part above reaches the floor
    without BOTH parts (`groundedWithout(i, without)`, the walk with two parts skipped) AND is held without the partner by the
    inner test with no top contact — bounded, two levels at most. The top-face clause's OWN inner test (`innerTop` false) is
    exactly as before, so a crate wedged under a held cap still holds no shelf under it (one level only, its pinned test): a
    screwed cleat and a wedged crate are the same geometry, and only the clauses D6 and N1-d guarded take the wider test. (b), (d), the coverage
    threshold and both halves of the top-face clause are unchanged; D6 strengthens (a) and (c) and drops nothing, so the
    PROHIBITION stands as written. A part that fails with something under it or lapped to it SAYS so (`hangsMessage`:
    `<parts>, under it, reach(es) the floor only through it`; `<parts>, on its broad face, is/are not held without it.`); a part
    that failed before D6 had neither, so its sentence is byte for byte as before. **Rejected (D6's hypothesis):** a centre-
    over-the-rests rule for a sliver rest. As stated it cannot bite a flat part (its underside is its broad face, so (c) holds
    it); extended to (c)'s underside it flagged 20 checks, three on joinery inputs the tests call sound, and a glued lap does
    carry an overhang. A sliver rest (fu 176, N1's diving board) stays a known limit.
    **A leaning part takes part in support only by RESTING (splayed legs §7.2, inv 57)** — or, since round tenons, by a seated
    tenon's joint (clause (d) below): through its level faces it touches the floor
    (`floor[i]`: a level down face at |y| ≤ TOUCH; the hangs skip and the tip floor read it), rests on a part below and holds a part
    resting on it (`rests`, added as axis-1 contacts flagged `rest`); `groundedSet` stays the ONE walk (for a pair with a leaning part
    it joins on `rests` either way; a leaning part seeds it only from `floor`). In `isHeld` a leaning part passes by (a) only, and an
    unleaned part's (b) and (c) skip `rest` contacts, so **nothing is held "between" leaning parts or lapped onto a leaning part's
    side** in chunk 1 (aprons and stretchers between splayed legs report unsupported or hangs until chunk 3; fu 438). A leaning part
    resting on another leaning part follows the same level-face-on-level-face rule. A grounded leaning part off the floor reports the
    existing `hangs` sentence (fu 439). An unlevelled leg touches the floor at an edge or corner, so it is not grounded; its fault (and
    `shown`) adds `; it leans, and its foot is not level: Level the ends`. The tip footprint of a leaning part is its floor polygons
    THEMSELVES (`feet(i)`: one zero-size box per polygon vertex, so the hull is exactly the feet's; never their bounding boxes, which
    passed a three-leg stance that tips — final review I1, fu 444). For every UNLEANED pair clause (c), the coverage
    threshold and both halves of the top-face clause run untouched (as amended by D6 above for (a) and (c)), so the PROHIBITION above stands as written.
    **(d) JOINED (round tenons spec §5.2, inv 58): a seated tenon holds a part, only toward the floor.** A seated tenon (`tenonJoints`)
    joins its part and its socket's part (`partners`, either way round), and either is held by the other — but only when that
    partner reaches the floor WITHOUT the part being judged (`groundedWithout(i).has(o)`, the top-face clause's own guard; ruling
    T7g), so two parts never hold each other up off the ground and a peg in a hanging shelf holds nothing. **A CAM-AND-BOLT JOINT holds too
    (fu 605, 2026-12-10, the eighth kind of `partners` entry):** `camJoint.ts` `camJoints(doc)` lists every EXACTLY joined joint (A's
    whole pair at the end and every bolt's planned B bore present: `joinedAt`, the SAME predicate as `camJointPlan`'s ALREADY refusal,
    pinned by an agreement test), gated on a stored cam pair; a STALE or partial joint holds nothing (never by proximity, inv 58). **HELD WITHOUT ME THROUGH A
    JOINT (code review R8b, N1-d, fu 879; ruling T7g amended by the user, 2026-11-24):** in the OUTER test a partner that reaches the
    floor without the part still does not hold it when the partner is held ONLY THROUGH it — held WITH the part but not WITHOUT it,
    each by the inner one-level test (`isHeld(o, …, without, allowTop = false)`), a partner on the floor (the walk's seed, lean-aware)
    always holding. Why: a joint, like a lap (D6), has no direction, and `groundedWithout` alone let two panels dowelled face to face,
    each only end-butted to a post, hold each other up with nothing reported. A partner that hangs WITH the part too is its own fault
    and still holds it (one fault, one report: the peg seated in a hanging shelf is not blamed, as (a)'s load on a hanging part is
    not; the user's ruling, 2026-11-24, keeps the peg unblamed). The inner test keeps (d) unguarded, which bounds the recursion; so,
    as for D6, a ring of three or more parts joined to each other and to nothing that holds them is not caught (one level). A newly
    flagged part's sentence names each such partner: `<names>, joined to it, is|are not held without it.`, after the lap's clause and
    leaving out a partner the lap already names. The inner test it asks takes the cleat-under-a-top rule above (`innerTop`): a
    block dowelled up into a cleat screwed under a held top is held. **A dowel joint (inv 66) is
    the second kind of `partners` entry**, pushed both ways as a tenon joint is, with exactly the same rule (only toward the floor, any
    part, no coverage threshold); **a mortise joint (inv 67: a rect tenon seated by `seatedInMortise`; one seated tenon is a joint)
    is the THIRD kind**, pushed both ways with the same rule; **a spline joint (inv 68: matched fault-free miter slots on two parts'
    coinciding miter faces, `splineJoints`; one pair is a joint) is the FOURTH kind**, pushed both ways with the same rule; **a key
    joint (inv 69: matched fault-free key kerfs on two parts' coinciding miter faces, `keyJoints`; one pair is a joint) is the FIFTH
    kind**, pushed both ways with the same rule; **a biscuit joint (inv 68: matched fault-free biscuit slots of ONE size on two parts'
    coinciding miter faces, `biscuitJoints`, never a spline joint; one pair is a joint) is the SIXTH kind**, pushed both ways with the
    same rule, and so is a FACE biscuit pair (inv 70: two face slots of ONE size on two parts' opposed stock faces, mouths coinciding
    within `TOUCH`, a separate `biscuitJoints` entry of `kind: 'face'`; never paired with a miter slot; one pair is a joint); **a
    loose-tenon joint (inv 71: two fault-free blind mortises on two parts, not claimed by a seated cut tenon, axes antiparallel, mouths
    coinciding within `TOUCH`, `looseTenonJoints`; one pair is a joint) is the SEVENTH kind**, pushed both ways with the same rule
    (`designCheck.ts`' `loose`, gated on `hasLooseCandidates`), only
    toward the floor, any part, no coverage threshold; `partners` and `joint` are built when there is a built round tenon, a dowel pair, a mortise joint, a spline joint, a
    biscuit joint, a key joint or a loose-tenon joint. `without` is excluded as
    for every clause. (d) is a full alternative to (a)–(c), for ANY part, leaning or not, with no coverage threshold (that belongs to
    the contact clauses), and it is asked BEFORE the leaning rule in `isHeld`, so **a leaning part is held by a joint too** (its own
    tenon or one seated in it), not only by resting. `groundedSet` stays the ONE walk: its `joint` predicate connects a seated pair,
    asked before the leaning rule's `rests`, so a joint grounds a leaning part too; a leaning part still SEEDS the walk only from
    `floor` (an unlevelled one is still not grounded). It is ADDED: (a), (b), (c), the coverage threshold and both halves of the
    top-face clause run exactly as before. The top-face clause's floor test reads `stands[o]` for a part `o` with a built tenon (round or rectangular, inv 67) or a curve (its
    shoulder- or curve-trimmed wood, ruling T7f, AI-curves B3) and `boxes[o].min[1] <= TOUCH` otherwise, unchanged. The tip check still judges the whole
    piece: a joint does not stop a piece tipping. A document with no built tenon and no dowel pair passes `partners` and `joint` as
    null (and with no built tenon or curve, `stands`) and takes every walk as before. Known limits: first match wins (fu 461); a leaning leg standing only on a foot tenon gets the
    `Level the ends` hint, which would not help (fu 462).
    **The sliver rest (fu 879 S1, 2026-11-30; spec `docs/superpowers/specs/2026-11-30-sloyd-support-sliver-cycles-design.md`):** ADDED
    after the per-part test, which runs exactly as before (`isHeld`'s clauses are factored into `heldClauses`, read by `isHeld` and by
    `holdingContacts`: ONE decision). A part the test passes, NOT leaning, and NOT held by (b) or (d), is judged on the contacts the
    OUTER test's (a) and (c) accept (`holdingContacts`) — none of them a VERTICAL lap (a side contact on X or Z: never a sliver, the
    user's ruling after the final review; a stile glued up a panel's edge) — on each horizontal axis (X, Z; the vertical never) the footprint is the hull of
    those contacts that lie ALONG it (`c.axis !== axis`; an axis none lies along is not judged), `s` its length, `o` the larger overhang
    past it. It is reported `'hangs'` when, on some axis, the CENTRE of the part and everything it ALONE carries (`carriedCentre`, box
    volume as weight) lies outside the footprint AND `o > SLIVER_RATIO · s` (`SLIVER_RATIO = 3`). No sliver report when the whole piece
    is reported `'tips'` (one fault, one report). A holding contact with no rectangle (a leaning part's rest) is never judged. Why the
    centre and the carried load (the user's rulings during the build): the ratio alone flagged a balanced top on a 3/4" spine (every
    pedestal table) and a rail balanced by a part lying across its far end; the centre alone was rejected in R8a (the glued stool seat:
    8" past a 4" lap passes the ratio).
    **The loops (fu 879 C1, 2026-11-30, the same spec):** ADDED after the per-part test and the sliver rule. `heldFromFloor` grows a
    held set from a seed — the parts on the floor and EVERY part already reported or skipped (`'hangs'`, overlapping, outside the
    grounding walk: one fault, one report) — adding a part held through parts already in it: (a) or (c) by `holdingContacts`
    restricted to them; (d) a joint partner in it; (b) both faces of an X or Z pair covered `HELD_COVERAGE` by parts in it, where a ROW
    of parts butted end to end on that axis (facing faces covered each way) whose two outer faces are so covered joins whole (two
    blocks in a row between posts). Among the parts it never reaches, `loopsOf` finds the strongly connected components (two parts or
    more) of the HOLDS graph `j → i` (a rest, a side contact on X or Z, a broad-face lap that is not `i`'s top — a part above never
    holds the one below — or a joint). A loop is reported (`'hangs'`, naming its parts, one per loop) unless ANOTHER loop explains it
    (the pass, with that loop counted as held, reaches all of it: loads lapped to each other on a loop's panel, a hanger under it); two
    that explain each other report the lower-indexed. Rulings made in the build (recorded in fu 879): the sliver rule is NOT re-run
    inside the pass, and "root loops only" was tried and replaced (a hanger under a loop hid it).
40. **Anything deciding "same cut" derives from `CUT_GEOMETRY_FIELDS` (`cuts.ts`), checked
    against `Cut` by `satisfies`.** Do not replace the table with a list in a function body
    or add an exclusion without a written reason. `cutsThatRemoveStock` decides which cuts
    are compared; the resulting row split on exact dimensions is correct — do not round.
    Angle cuts have their own table, `ANGLE_CUT_FIELDS` (`angleCuts.ts`), every field but `id` — `kind` INCLUDED — exact.
    Hole rows have `HOLE_FIELDS` (`holes.ts`), every field but `id`, exact — except a count-1 row's ignored `pitch`,
    which `holeRowValues` reads as 0 (fu 338, the user's ruling 2026-10-15): the cut list groups by them as a multiset, ids ignored (`holeSignature`); `sameShared` compares rows in order,
    ids included, as it does cuts and angle cuts. `linkByRole` aligns a member's hole-row ids to the representative's (`alignedTo`), only when `sameHoleRow` matches row for row, and (AI-profiles) its profile ids, only when `sameProfile` matches in stored order; never loosen `sameShared`. A hardware link (`HardwareUse.row`, schema 36, inv 55) is re-pointed through the SAME row pairing (`relinked`); a turned or mirrored candidate's rows are re-stored one by one so a link FOLLOWS ITS ROW, never its id (`followRows`; hardware-from-holes spec, Amended A5).
    Curves have `CURVE_FIELDS` (`curves.ts`, `satisfies`), every field but `id`, exact, the segment list
    compared field by field in order: the cut list groups by them as a multiset, ids ignored; `sameShared` in order, ids included.
    Profiles have `PROFILE_FIELDS` (`profiles.ts`, `satisfies`), every field but `id`, exact, `run` structurally; the cut list groups
    them through the geometry view (as curves); `sameShared` in order, ids included.
    Bands have `BAND_FIELDS` (`bandModel.ts`, `satisfies`: `side`, `type`), exact; the cut list keys by `bandSignature` (the corner
    rule appended ONLY where `bandsMeetAtCorner` holds, the one case its words depend on it; final review 1); `sameShared` in canonical order.
    Round tenons have `TENON_FIELDS` (`roundTenons.ts`, `satisfies`: `end`, `diameter`, `length`), exact (`tenonValues`, `-0` told
    apart from 0): `sameTenon`; the cut list keys by `tenonSignature` (exact, order-independent, ids ignored, over the STORED tenons,
    appended to `rowKey` only when the part has one); `sameShared` compares in order, ids included (Task 1 review I1); `alignedTo`
    adopts the representative's tenon ids only when `sameTenon` matches end for end (canonical order). `geometryKey` reads a built
    tenon through its view curves (`geometryBoard`, inv 48).
    Dovetails (schema 26, inv 62) have `DOVETAIL_FIELDS` (`dovetailModel.ts`, `satisfies`: every field but `id` — `dim`, `end`,
    `role`, `count`, `slope`, `pin`, `depth`, `outside`, and since `lap` (27), `lip` and `lipEdges` (34)), exact (`dovetailValues`, `-0` told apart from 0, an absent `outside` never
    equal to a present one; an absent `lap`, `lip` or `lipEdges` omitted, so older row keys are unchanged): `sameDovetail`; the cut list keys by `dovetailSignature` (exact, order-independent, ids ignored, over
    the STORED dovetails, appended to `rowKey` only when the part has one), exactly as tenons; `sameShared` compares in order, ids
    included; `alignedTo` adopts the representative's ids only when `sameDovetail` matches in canonical order. `geometryKey` reads a
    built dovetail through its view curves.
    A compound miter's `across` (square-set legs, schema 25, inv 59) is `ANGLE_CUT_FIELDS`' LAST entry: `angleCutValues` flattens it
    to `[rise, from]` as it does `points` (pushed raw, an object would compare by identity), and an absent one adds NOTHING, so a
    single-slope cut's values — the cut list's row key, `geometryKey`, the UV signature, `groupSignature` — are byte for byte as
    before; `sameAngleCut` tells cuts apart by `rise`, by `from` and by whether `across` is present. `sortAngleCuts` compares up to
    the shorter values list, then sorts the shorter first, so it stays antisymmetric once lists can differ in length.
    Hole rows' `HOLE_FIELDS` also lists the head (counterbores, schema 30): `head`, `headDiameter`, `headDepth`, `headAngle`, all exact;
    `holeRowValues` appends each PRESENT head key's NAME then its value in `HOLE_KEYS` order, so a headless row's values are unchanged
    and a counterbore never equals a countersink of the same numbers (the cut list never groups a headed row with a headless one).
    Rectangular tenons (schema 37, inv 67) have `RECT_TENON_FIELDS` (`rectTenons.ts`, `satisfies`: every field but `id`; its later
    keys, the wedges, the haunch and `ends` (schema 49, fu 926), appended BY NAME only when present, so an older tenon's string is unchanged) and mortises
    `MORTISE_FIELDS` (`mortises.ts`, `satisfies`: every field but `id`, the three optional slopes included), exact (`rectTenonValues`,
    `mortiseValues`: `-0` told apart from 0, an absent `tiltAlong`/`tiltAcross`/`twist` reading `undefined`, never equal to a number):
    `sameRectTenon`, `sameMortise`; the cut list keys by `rectTenonSignature` / `mortiseSignature` (exact, order-independent, ids
    ignored, over the STORED lists, appended to `rowKey` only when the part has one), exactly as round tenons; `sameShared` compares in
    order, ids included; `groupSignature` carries their sorted values. Fit the apron again compares a planned mortise with a stored one
    by `MORTISE_FIELDS` at 1e-9 (`mortisesAgree`, an absent slope read as 0), never exact equality on independently computed numbers;
    Level the ends' no-op test likewise (`changesNothing`, `sameStoredFit`).
    Miter slots (schema 39, inv 68) have `MITER_SLOT_FIELDS` (`miterSlots.ts`, `satisfies`: every field but `id`), exact
    (`miterSlotValues`: `-0` told apart from 0): `sameMiterSlot`; the cut list keys by `slotRowSignature` (the multiset, ids ignored,
    appended to `rowKey` only when the part has one); `sameShared` compares in order, ids included; `groupSignature` carries the
    values IN STORED ORDER, unsorted, which is sound only because every list is canonical (`withMiterSlots`, inv 68's C13 rule). The
    planner compares two planned slot lists at 1e-9 (`splines.ts` `agree`, planned values: inv 61's rule).
    Miter keys (schema 41, inv 69) have `MITER_KEY_FIELDS` (`miterKeys.ts`, `satisfies`: every field but `id`; `material` appended by
    name only when present), exact (`miterKeyValues`): `sameMiterKey`; the cut list keys by `keyRowSignature` (the multiset, ids
    ignored, appended to `rowKey` only when the part has one); `sameShared` in order with ids; canonical lists (`withMiterKeys`). The
    planner compares two planned kerf lists at 1e-9 (planned values, inv 61's rule).
    Face biscuit slots (schema 43, inv 70) have `BISCUIT_SLOT_FIELDS` (`biscuitSlots.ts`, `satisfies`: every field but `id`), exact
    (`biscuitSlotValues`, `-0` told apart): `sameBiscuitSlot`; the cut list's ROW key appends `biscuitSlots:` (the multiset over every
    field, ids ignored, only when the part has one), while a part LINE groups by every field but `station` plus the kept faults and
    prints every centre (ruling BB-R21: nothing machined is merged, inv 18); `sameShared` in order with ids; canonical lists
    (`withBiscuitSlots`, size-independent, BB-R3). The planner compares planned face slots at 1e-9 (`agreeFace`).
41. **Joinery has one converter (`pocketFor`), never adopts, and is blamed only for what it
    caused.** `pocketFor` is tested against the box in every pose, stores via
    `storedAsShape`. Problems compare by `kind` + `parts`, never message text. Every
    refusal is decided before ANY mutation, and every `resize` is pre-checked by
    `cutIntoEnd`. Joinery accepts tapers and refuses, through the ONE decider `joineryRefusal` (`joints/tapers.ts`), any
    site whose patch lies on tapered wood (`taperConflicts`; `start` itself allowed, compared with a 1e-9 float tolerance,
    inv 22) — and, for a miter, bevel or chamfer, any site whose patch its touched box overlaps by more than TOUCH
    (`angleConflicts`), except a cut on the ENTERING part of an end-into-face site that runs straight through the joined end
    and clears the tenon's section (`clearsTenon`), and a MITER on the receiving part of a face-against-edge (rabbet) site (the
    rabbet runs out through the mitered end); on that growing part a cut measured along or into the growth that removes
    wood at the joined end refuses however small (final review I2: the rebase keeps its line fixed while the part grows). One sentence per part (`jointRefusal`). `resize` re-anchors angle cuts
    measured from the moving end (`rebaseAngleCuts`, fu 307), and `readJoints`' `resizeAt` undoes it exactly (the gate's
    round trip). Sites stay on box contacts on purpose. **Joinery on a holed project rules joint kinds out per site before the call** (`featureAllowed`, `joints/featureZones.ts`, spec §3): one trial `applyJoints` per (site, kind), watched through `JoinWatch`, narrows a site's `allowed` where the kind's zone (the mortise or tenon, a dado or its stop, a lap notch, a rabbet pocket or its trim) meets a hole (`holeRegion`); a rabbet unit and a part's half-lap set are trialled TOGETHER and ruled out at every member (their recipes only run as a set); a stopped dado is trialled once per stop end, an end whose trial conflicts is DROPPED from the site's `stopEnds`, and the kind is ruled out only when no end clears (the user's ruling 2026-10-22, "Offer clear ends", chunk 3, reversing chunk 1's "ruled out whole"; for every feature, one decider; the site message, `parseChoices` and `validChoice` read the narrowed `stopEnds`; a narrowed end writes no summary line); a skipped trial rules nothing out; a hole takes no run-through exception at a trimmed end. The sites a feature narrowed to butt only are withheld from the call (a site `allowedFor` already makes butt-only is sent as before), and the dialog says why (`ruledOutText`, one line per site). `defaultJoint` respects `allowed`. `resize` re-anchors holes measured from the moving end (`rebaseHoles`), and `readJoints`' `resizeAt` undoes it exactly; `sameJoined` compares a part's holes in stored order within `GATE_TOLERANCE` (a hole number goes out as `x + L` and back as `(x + L) - L`, which need not be bitwise `x`), and its angle cuts likewise (`sameAngleCuts`, fu 413, 2026-12-09: `readJoints` takes off the tenon length it READS from the geometry, a few ulps from the one applied, so a metric-tenoned rail's taper came back an ulp off and the exact clause refused 231 of 2,886 such rails; `sameAngleCut` itself stays exact for links and the cut list, inv 40). The gate's moved-hole check is pinned through `sameJoined`, because a hole moved after joining round-trips through `gateUnjoin` unchanged. The unjoin gate (`sameJoined`) compares a part's cuts as a MULTISET (`sameCutSet`; order is not geometry, still exact at 1e-9; angle cuts stay in order). **Refine carries the features onto its plain parts BEFORE `runJoinery`, and `runJoinery` re-joins with these same feature zones and rebases** (refine-features spec §6; inv 56; the done view's `carried` list is computed plain-to-plain BEFORE joining, because joinery grows tenons and every joined part would read as resized). A joined Refine is refused up front (`plainForRefine`, `'angle-joint'`) when the original's angle cut already runs into a joint; a result the model leaves conflicting comes back UNJOINED (`JointsSummary.notJoined`), never joined over an angle cut.
    **Joinery on a curved or profiled project (joinery-features chunk 2) rules kinds out the same way**, through the same `featureAllowed` trials, with the zone tests in `document/featureRegions.ts` (`shapedFeatures`, `featureMeetsBox`, `featureTouchesEnd`, `runsOutThrough`, `crossSectionOverlaps`) over `rectOverlapsWaste` / `wasteOnSegment` (curves.ts) and `sweptWasteMeetsBox` (sweep.ts). **The watch judges a curve or profile in the ORIGINAL frame** (P5): on `flat.boards[part]`, the part before the trial, never on a mid-trial board (`geometryBoard` and `sweptWaste` are memoised per object, so a view of a mutated board is stale); a cut box or trim slab is moved into that frame by subtracting the sum of the part's min-end growths so far. Holes keep judging the board as it stands. Tests are open (touching passes) for curves, straight profiles and a stopped profile's span widened by `runoutReach`; a swept profile keeps the conservative footprint (touching included). A growing kind (mortise-tenon, dado, stopped-dado) is ruled out when a feature touches the joined end with positive area (`wasteOnSegment` > 1e-9 across the grown dimension, its `through` extent reaching that end, or a swept box form meeting the face): a curve or straight profile that only MEETS the growing end (not running through it) is exempt along the length when its waste on the end face (a 1e-6 slab, in the original frame) stays out of the tenon's section, open (fu 415, the user's ruling 2026-10-22: a default bow keeps its tenon; a deeper bow or a rounded corner past the shoulder does not; swept profiles keep the rule). **The run-through exception is decided per growing face** (P7): a curve or straight profile with `through === 'length'` that runs out through the GROWING face (a plain curve always; a view curve with a `span` unless that end is a stop) is not a conflict when its waste in (width, thickness) does not overlap the tenon section (open); swept profiles take none; a run-through feature at a TRIMMED end never conflicts (it is shortened with the part). `resize` re-anchors curves and profiles measured from the moving end (`rebaseCurves`, `rebaseProfiles`), `readJoints`' `resizeAt` undoes them within `GATE_TOLERANCE` (as for holes: `(x + L) - L` need not be bitwise `x`); **an arc stored exactly at the half-circle bound (`rise === chord / 2`, the Half-round notch, or `radius === chord / 2`, judged the loader's way) is re-stored at the bound of its NEW chord, and any other shifted arc the loader would now drop is clamped to that bound** (final review C1: a shifted chord can come back an ulp short, and the closing `migrateDocument` would drop the whole curve with no note); and `sameJoined` compares them structurally in stored order (`sameCurves`, `sameProfiles`, driven by `CURVE_FIELDS` / `PROFILE_KEYS`). `joineryRefusal` never refused a curve (`curvedRefusal` is deleted: Refine now carries curves, inv 56); Repair accepts curved and profiled projects, and Generate and Refine author profiles (inv 53; only those of a part whose ORIGINAL had curves or a two-side run stay carried, inv 56). Words (`ruledOutText`): `curve` and `<kind> profile`, the verb `are` after `holes` and `is` otherwise; the failure dialog is `FEATURE_CHECK_FAILED`.
    **Joinery on a banded project (joinery-features chunk 3) rules kinds out the same way**, through the same `featureAllowed` trials; Repair accepts banded projects, and Generate and Refine author bands (inv 54; only the bands of a part whose ORIGINAL had curves stay carried, inv 56). A band's region is its strip (`document/featureRegions.ts` `bandRegions`): the band TYPE's thickness in from its side × the side's full ORIGINAL run × the part's thickness, tape included — only a thickness-0 tape has no region — judged AS STORED (P10: `bandFaults` not read; a band whose type is missing is skipped), in the ORIGINAL frame like curves (P9: each watched box or slab moved by the running min-end shift, so a tenon's cheek and shoulder waste in new wood never meets a long-edge band). A pocket conflicts when its box meets a strip (open). **A growth** conflicts with a band ON the growing end (tape included); a band running along the length is exempt when the trial is a dado or stopped dado (the user's ruling: an edged shelf is housed whole), or it has no region, or its strip clears the tenon section's `[shoulder, w − shoulder]` in width (open); a growth through the thickness meets every band (defensive). **A trim** conflicts with a band on the trimmed end (tape included); a band running along the trimmed dimension is shortened with the part and never does; any other strip conflicts when it meets the slab. The feature word is `edge band`, verb `is`. **A stopped dado's smallest inset clears a receiver band** (the user's ruling 2026-10-22, "Fix now"; `sites.ts` `bandClearance` inside `rangesOf().inset`): at a stop end beside a strip on R's side facing it, the minimum is raised to the strip's far edge less E's stop-end face (the band's thickness when flush, `t − g` set back by `g`), snapped up to 1/16 with today's 1/4 as the floor; when that passes the maximum the range is today's and the trial rules the kind out. The trial, `validChoice` and the site message all read `rangesOf`, so they agree; a band-free receiver's range is byte for byte as before. Bands store no number, so there is no rebase and `resizeAt` is untouched; `sameJoined` compares `bands` (`sameBands`) and `cornerRule` exactly.
    **A leaning part is refused, never joined (splayed legs §8, inv 57):** `joineryRefusal(entry, doc, flat?, sites?)` takes the caller
    (`JoineryEntry`: `'joinery' | 'repair' | 'refine'`) as its FIRST, required argument and runs `leaningRefusal` first — the first
    leaning part in flat order, one verbatim sentence per caller (`Add joinery can't join a leaning part yet: <name>.`, `Repair can't
    join a leaning part yet: <name>.`, `Refine can't keep joints with a leaning part yet: <name>.`) — then the taper and angle rules.
    Repair and a joined Refine call `leaningRefusal` directly (still the one decider: `joineryRefusal`'s first step), each BEFORE a
    box-based step of its own: Repair refuses only when the document leans AND some part has cuts (a leaning document with no cuts
    is "nothing to repair", Ruling R1; the Joinery dialog always runs Repair), and `plainForRefine` decides it right after the
    "no cuts → plain" return and BEFORE `gateUnjoin` (reason `'lean-joint'`, counted as joined; the gate's box read-back would
    otherwise answer first). A joined Refine also refuses up front when any part has a TILTED hole row (angled holes Ruling T11a,
    inv 56: such a part is kept exactly, which a re-join cannot promise): `plainForRefine` decides it in the same place, BEFORE
    `gateUnjoin` (`Refine can't keep a part with angled holes in a joined project yet: <name>.`, reason `'lean-joint'`).
    **A part with a ROUND TENON was refused, never joined (round tenons spec §9, inv 58), by the decider's SECOND step, until fu 460
    (below: now LEFT ALONE; `tenonRefusal` and `TENON_TEXT` deleted). As written:**
    `joineryRefusal` runs `leaningRefusal`, then `tenonRefusal(entry, flat)` — the first part in flat order carrying any stored
    tenon (`hasTenons`: a faulted one counts; a flat part is resolved, so a Shape's tenon counts for every user), one verbatim
    sentence per caller (`Add joinery can't join a part with a round tenon yet: <name>.`, `Repair can't join a part with a round
    tenon yet: <name>.`, `Refine can't keep joints with a part with a round tenon yet: <name>.`) — then the taper and angle rules.
    v1: the whole document is refused; a later chunk can rule kinds out per site instead (fu 460). Repair calls `leaningRefusal ??
    tenonRefusal` with the same "some part has cuts" gate; `plainForRefine` calls `tenonRefusal` after `leaningRefusal` and BEFORE
    the tilted-row check (ruling T10c, matching `joineryRefusal`'s order), reason `'lean-joint'`. Needed because `shapedFeatures`
    reads `profileView` (a tenon's waste is no shaped feature), so `featureAllowed` would not see a tenon.
    **A part with a COMPOUND end cut is refused, never joined (square-set legs spec §4, inv 59), by the decider's SECOND and last step** (its
    third when written; the spline, key and face slot steps inserted before it were removed by fu 970, and the round-tenon step before it by fu 460, below): `joineryRefusal` runs `leaningRefusal`, then `compoundRefusal(entry, flat)` — the first part in flat order
    for which `hasCompoundCut` holds (a flat part is resolved, so a Shape's cut counts for every user), one verbatim sentence per
    caller (`Add joinery can't join a part with a compound end cut yet: <name>.`, `Repair can't join a part with a compound end cut
    yet: <name>.`, `Refine can't keep joints with a part with a compound end cut yet: <name>.`) — then the taper and angle rules.
    Repair calls `leaningRefusal ?? compoundRefusal` under the same "some part has cuts" gate; `plainForRefine` calls
    it right after `leaningRefusal` and BEFORE the tilted-row check and `gateUnjoin`, reason `'lean-joint'`. Only Level the ends makes a
    compound cut, on a leaning part the first step already refuses, so this step fires only after Clear lean. It is why
    `rebaseAngleCuts` (field by field) and the box-based read-back never see one: every production entry to `applyJoints` and
    `readJoints` sits behind one of the three calls.
    **A part with a RECTANGULAR TENON or a MORTISE is LEFT ALONE, never refused (fu 905 round 1, spec
    `2026-12-07-sloyd-joinery-tolerates-mortises-design.md`, D1–D5; it replaced apron tenons spec §6's whole-project refusal,
    `rectJointRefusal` and its `RECT_JOINT_TEXT`, deleted).** Add joinery, Repair and a joined Refine run on such a project and join the
    other contacts; the decider's other steps keep their order (the steps after it each moved up one; fu 970 removed spline, key and face slot, below). **(D2) Left alone:** `recipes.ts`' LOCAL `jointed` is
    `cornerJointed(b) || hasRectTenons(b) || hasMortises(b)` (`cornerJointed` itself is NOT widened, inv 56), so every existing site
    covers such a part with no new branch: a grow of it (mortise-tenon, dado, stopped dado) is skipped; a rabbet unit whose panel or a
    carried rider would move, or whose trimmed part is one, is refused; a half-lap that would move it is refused. `leftAlone` words it
    by kind, the box-joint and dovetail sentences first, then `rectTenonText.ts` `rectJointedLeftAlone`: `<part> has <what>,
    so joinery leaves its size and place alone`, `<what>` by the part's STORED count (copy review fu 972; `rectTenonText.ts`'
    `rectJointWords` the ONE home of these words): `a mortise` / `mortises` / `a tenon` / `tenons`, both kinds `tenons and mortises`.
    `recipes.ts` `leftAloneReason` (exported) is THE left-alone sentence: the skip reason and the pre-call's note alike. A faulted tenon or mortise counts; a Shape's count for every user (`flatDocument`
    resolves them). A pocket cut INTO such a receiver stays allowed (D3 decides where). Why: a resize changes the part around the tenons and
    mortises laid out on it (`resizeEnd` keeps a mortise in the wood, fu 721, but its joint was planned on the old size) and changes a
    tenoned part's length; a move takes a tenon or mortise off its partner.
    **Pre-call (D2):** `featureAllowed` decides by trial, and a trial D2 skips rules nothing out, so a grow site on a left-alone part
    would be sent and skipped only after the call. So, BEFORE any trial, at a site whose ENTERING part has a rect tenon or a mortise,
    every kind in `GROWS_OR_MOVES_E` is ruled out (`featureZones.ts`, unexported, `satisfies Record<TrialKind, boolean>`: every
    non-butt kind today, so a new kind does not compile until it is decided there): part = that part, the entry MARKED `leftAlone`
    (`RuledOut`'s and `RuledOutLine`'s own form, never a `FeatureWord`; copy review fu 972), its line THE left-alone sentence:
    `<enter> → <receive>: left as a butt — <part> has <what>, so joinery leaves its size and place alone.` (a box-jointed or dovetailed
    one that also has a tenon or mortise reads its own sentence first, as after the call: fu 971 (a) closed). A pocket or trim
    meeting a mortise is a COLLISION and keeps `<part>'s mortises are in the way …`. Its early-return gate reads
    `hasRectTenons` too (and, since fu 970, `cornerJointed` and the slot family). A box-jointed or dovetailed ENTERING part had no pre-call
    rule in round 1 (sent and skipped after the call); fu 970 residue (a) added it (below). A carried rider or a trimmed third part stays a post-call refusal (fu 978 (n); was fu 970 (b)). **(D3) Pockets:** `featureAllowed`'s mortise rule
    (`boreHit`: holes, then mortises, judged on the part as `flatDocument` gave it and shifted into the trial's frame, as curves and
    bands are) is now REACHED by the dialog and `runJoinery`: it rules a kind out where a POCKET meets a receiver's mortise or a trim's
    slab meets one; its growing-end check is a backstop behind the pre-call. A seated cut tenon's wood lies inside its mortise, so a
    pocket meets the mortise first. **(D4) Already loose-tenoned:** a site whose two parts share a recognised LOOSE PAIR across that
    contact (`looseTenonJoints`, inv 71; the pair's `{a, b}` is the site's `{enter, receive}` in either order) is fixed as butt, never
    sent and never priced, and noted in its own words at the ruled-out line's place: `<enter> → <receive>: left as it is — already
    loose-tenoned.` (`ruledOutText.ts` `alreadyLooseLine`; copy review fu 972). ONE helper, `alreadyJoined.ts` `narrowSites(doc, flat, found)`
    (`doc` and the result's `usesLoose` since fu 905 round 2, below):
    `featureAllowed`, then ONE recogniser call only when some part `hasMortises` (otherwise the same `sites` array, nothing called);
    used by `runJoinery`, `joineryShape` (the estimate, `joineryEstimateUsd(…, sites?, joinedAlready?, usesLoose?)`, `joinedAlready` = `[...loose, ...biscuited]` since fu 970) and the dialog (`App.tsx`). `run.ts`
    `sent` keeps out of the call and the price a loose site the finder itself offered only butt (a receiver under 1/4" deep), which
    `leftButt` alone would send. The dialog's site LIST keeps loose sites, as it keeps feature-left-butt ones. A faulted half, or a cut
    tenon's claimed mortise, fixes nothing; a seated CUT tenon makes no site at all (its stock overlaps its partner; pinned, so a site
    finder that starts finding one fails loudly). Precedence: already loose-tenoned first; another joint's mortise in the way keeps the
    ruled-out line. **(D5) Read-back:** `readJoints`' `resizeAt` re-anchors mortises (`rebaseMortises`) and face biscuit slots
    (`rebaseBiscuitSlots` through `withBiscuitSlots`) exactly as `resizeEnd` does, its exact inverse (a latent bug closed in this
    round: before it, a grown-then-mortised part's mortise came back 1" off and `sameJoined`, which then compared no mortise, could not
    see it; fu 970 D5 made it compare them, below). A part joinery GREW and a tenon or mortise was later added to is refused by the existing proofs, no new guard: Refine's gate
    (the re-join leaves it alone, so `sameJoined` fails: `GATE_REFUSAL`) and Repair's (`REPAIR_REFUSAL`); measured with D2's widening
    removed, both round trips are now exact, so both refusals are CONSERVATIVE (pinned, `mortisedReadBack.test.ts`). A MORTISED
    RECEIVER reads back (`unjoin.property.test.ts`).
    **Joined Refine's (c) note (fu 905 final review):** a tenoned or mortised part is `keptWhole` (inv 56), so a joined Refine whose
    re-join would change it comes back UNJOINED (inv 61 (c)); `run.ts` `joinChangedText` words it by the part's own kind (box joints,
    dovetails, heads, then tenons or mortises) or, for a plain part of a kept assembly, the assembly's first kind in the same order:
    `leanKeep.ts` `tenonJoinChanged`, `Joinery would have changed <part>, which Refine keeps as it is for its <kinds>, so the
    design comes back unjoined.`, `<kinds>` (copy review fu 972) the part's own by count, no article (`mortise` / `mortises` / `tenon` /
    `tenons` / `tenons and mortises`, `rectJointedNoun`), or a plain part's kept assembly's, plural (`tenons` / `mortises` /
    `tenons and mortises`, `rectJointKindsNoun`) (before the fix the box-joint sentence, false for it; pinned, `rectTenonsRefine.test.ts`).
    **Joinery CHOOSES a loose tenon (fu 905 round 2; spec `2026-12-07-sloyd-joinery-chooses-loose-tenons-design.md` and its *Amended
    (implementation)* block; no schema change).** `loose-tenon` is a seventh `JointKind` (`JOINTS` order `mortise-tenon, dado,
    stopped-dado, rabbet, half-lap, loose-tenon, butt`), offered only at an `end-into-face` site. **Joinery writes a `Mortise` ONLY
    through `looseTenonPlan` + `applyLooseTenons` (inv 71's ONE planner), AFTER the box recipes, at CHOSEN contacts only; a skip is a
    note and repair feedback, never an introduced problem.** It never writes a mortise itself, and `pocketFor` never makes a loose one.
    - **Offered (D1):** `allowedFor` adds the kind at every `end-into-face` site with NO static threshold; the pre-call TRIAL is the gate
      (the planner's skips are exactly its minimums). `narrowSites(doc, flat, found)` returns `{ sites, ruledOut, loose, usesLoose }` (and `biscuited` since fu 970):
      after `featureAllowed` and the already-loose fix (round 1's D4, above), `alreadyJoined.ts` `looseTrial` withholds `loose-tenon`, with NO
      ruled-out line (a kind not offered is not news), at a site whose entering or receiving part is a DEFINITION COPY (`splines.ts`
      `definitionCopy`, `outsideDefinition`'s own per-part test, one predicate; both parts inside one copied definition included; a
      definition placed once is no copy), or whose two parts do not meet at exactly ONE `ButtJoint` (`contactOf`: none, two or more,
      or a lean refusal). Every other offering site goes into ONE `looseTenonPlan(doc, ids, LOOSE_AUTO, { only })` on the ORIGINAL
      document, links as they stand, `only` those sites' contacts (`samePair`, by the two world ids in either order); a site whose
      contact the plan skips loses the kind. A whole-action string, or a plan that does not account for every site (the guard:
      joined + skipped ≠ the set, read as a refusal), trials each site ALONE, then the survivors together once; any string or skip
      withholds it. A link-only refusal therefore withholds the kind, though the build could unlink (fu 974). `usesLoose` is the
      existing recogniser call's pair count > 0, never a second call (`looseTenonJoints` runs at most once per narrowing outside
      the planner). featureZones never judges `loose-tenon`: it is NOT a `TrialKind`, `GROWS_OR_MOVES_E` is unchanged, the box-trial
      loop skips it as it skips butt; so the kind SURVIVES at a left-alone part's sites, and the left-alone PARTIAL form
      `<enter> → <receive>: <kinds> ruled out — <part> has <what>, so joinery leaves its size and place alone.` is now reachable.
      `run.ts` `leftButt` ignores the raw site's `loose-tenon`, so a site the finder offered only butt and the trial leaves butt is
      still sent, as before.
    - **The call (D3):** `choose.ts`' prompt gains one joint line and one rule of thumb (verbatim in fu 973); `siteMessage(doc, sites,
      usesLoose)` opens with `The design already uses loose tenons.` once when the document has ANY recognised loose pair; the model
      gives no size (`parseChoices` ignores one); `defaultChoice` / `defaultJoint` never return it. Generate's `DESIGN_SCHEMA` is
      byte-identical; the joinery prompt and `JOINT_SCHEMA` change for every run (the estimate reads them).
    - **The build (D4, `generate/joints/looseBuild.ts` `buildLoose(tree, flat, sites, choices)`):** `applyJoints` treats a
      `loose-tenon` choice as butt (no `applied` entry); after `writeBackFlat` + `migrateDocument`, the chosen sites are planned
      TOGETHER first on the POST-BOX tree (contacts read from its own flat, its part ids ASSERTED to line up with the sites'; `only` the
      union of `alreadyJoined.ts` `chosenContact`; `LOOSE_AUTO`), links as they stand: four linked legs all loose plan as ONE union and
      stay one Shape (fu 938). **No mortise is written to a part no chosen site names, nor AT a contact no chosen site names**
      (`strays`: (a) a written part no chosen site names; (b) a NEW mortise whose face is an unchosen contact's side face and whose
      MOUTH overlaps that contact's rectangle; `LoosePlan.extra` counts as a stray, never a note). A union mortise on a CHOSEN part
      away from every contact (a linked leg's outside face) is accepted: the Loose tenon panel's fu 938 behaviour. On a stray or a
      link refusal (`looseLinkedDisagree`, `looseLinkSplit`) the chosen Shape users that share a Shape with the evidence are unlinked
      (`treeEdit.ts` `unlinkParts`, inv 45: each keeps its resolved fields) and the plan is made again, then every chosen Shape user;
      a stray still there is a refusal (`a linked part would get a mortise where no loose tenon was chosen`), and ONLY a stray with
      no Shape user written THROWS (the planner broke `only`). A plan whose joints plus its skips at the set's chosen contacts do
      not account for every site is a refusal too (`the loose tenon plan did not account for this joint`, the trial's fail safe), so
      the fallback and its skip notes take over and `assertRecognised` never throws inside a paid run. A build that UNLINKED any
      chosen Shape user (one that landed in the returned doc) adds ONE note, `<names> unlinked: joinery gave them loose tenons their
      linked parts do not have.` (`looseTenonText.ts` `looseUnlinked`; the chosen parts' flat names in flat order, `A, B and C`;
      in `notes` only, never in `skipped`). A whole-action refusal of the together plan plans each site ALONE, in
      site order, on the running result (only a joined site advances it, so an unlink made for a skipped site is not kept). Every
      refusal or skip leaves its site butt (in `applied` as `butt`) with the note `<enter> → <receive>: left as a butt — <reason>.`
      (the planner's skip reason, or its refusal sentence without the period; `they do not meet at one face` when the post-box
      contact is not one, unreachable today) and the repair line `Site <N>: the loose tenon could not be made (<reason>); choose
      another joint.` (`jointsRepairMessage(v, skippedLoose)`; with none, byte for byte as before). A skip never joins `violations`
      and never counts toward "fewest"; a skip ALONE earns no retry (`runRepairLoop` stops at 0 violations; the trial makes a build
      skip rare). Joined sites enter `applied` as `loose-tenon` (the dialog's summary: `loose tenon` / `loose tenons`). The checks
      (`checkDesign`, introduced problems) read the result WITH the loose tenons (the flat of the loose doc when it changed, else
      today's flat check, byte for byte). ASSERTED (inv 71): `looseTenonJoints` recognises a pair between every joined site's two
      parts. **A run whose choices contain no `loose-tenon` writes the same document as before, byte for byte** (`buildLoose` returns
      `tree` itself and never calls the planner).
    - **Read-back, Refine, Repair (D5):** nothing new. `readJoints` reads cuts, so a joinery-made pair is never recorded; it travels as
      a hand-made one (round 1's D2 leaves its parts alone, its D4 fixes the contact as butt on the next run). Rollback is free (an older build
      reads the pairs as hand-made).
    **A part with a MITER SLOT, a MITER KEY kerf or a FACE biscuit slot is LEFT ALONE, never refused (fu 970, spec
    `2026-12-08-sloyd-joinery-tolerates-slots-design.md`, D1–D6; it replaced splined miters spec §9 C8's, keyed miters spec §9's and butt
    biscuits spec §9's whole-project refusals, `splineRefusal`, `keyRefusal`, `faceSlotRefusal` and their `SPLINE_TEXT`, `KEY_REFUSAL`,
    `FACE_SLOT_REFUSAL`, deleted).** Add joinery, Repair and a joined Refine run on such a project and join the other contacts; the
    decider's chain was then lean, round tenon, compound, then the taper and angle rules (since fu 460: lean, compound, then the taper and angle rules; Repair's and `plainForRefine`'s the same order).
    Mitered corners make no site (their boxes overlap), with splines, keys or biscuits: pinned, so a site finder that starts finding
    them fails loudly. **(D2) Left alone:** `recipes.ts`' LOCAL `jointed` is `cornerJointed(b) || hasRectTenons(b) || hasMortises(b) ||
    hasMiterSlots(b) || hasMiterKeys(b) || hasBiscuitSlots(b)` (`cornerJointed` itself is NOT widened, inv 56), so round 1's sites cover
    the slot family with no new branch (a grow skipped; a rabbet unit that would move or trim it refused — the measured harm: one rabbet
    of a bottom under a splined box trims the walls 4 → 3 1/2, lifts them 1/2" and breaks all four splines; a half-lap that would move it
    refused). `leftAloneReason` words it after the box-joint, dovetail and rect-joint sentences: `slotJointText.ts`
    `slotJointedLeftAlone`, `<part> has <what>, so joinery leaves its size and place alone`, `<what>` EVERY kind STORED, in the order
    spline slots, biscuit slots (a biscuit-in-miter slot and a face slot are one kind), key kerfs, each by its stored count (`a spline
    slot` for one, `spline slots` for more), joined `a, b and c` (copy review fu 970, the user's picks, as fu 972's `rectJointWords`);
    a faulted one counts; a Shape's for every user. The pre-call `leftAlone` (featureZones) reads the same three (and, residue (a), `cornerJointed`: a
    box-jointed or dovetailed ENTERING part's `GROWS_OR_MOVES_E` kinds are ruled out before any trial, marked `leftAlone`, never sent or
    priced; measured: every changed site was skipped after the call before, none joined), and the early-return gate reads all of them.
    **(D3) Pockets:** `featureAllowed`'s `boreHit` judges a receiver's stored miter slots, key kerfs and face biscuit slots after holes
    and mortises, each by the box of its ONE reader's shape, CONSERVATIVE: `slotPrism`, a biscuit slot's JUDGED lens (`biscuitLens(…,
    'judged')`, never the drawn one, inv 68), `keyPrism`, the face slot's judged lens; read once per call off the part as `flatDocument`
    gave it, moved by the running shift. A reader that returns null (a degenerate shape) gives the WHOLE stock box: every pocket kind
    into that receiver is ruled out, the feature never ignored. A hit rules the whole KIND out at the site, as every feature rule does
    (a rabbet unit is trialled at its smallest and largest depth together, so a shallow rabbet that would clear is lost too: a per-site
    depth cap is a follow-up for every feature, fu 976). Words `spline slots`, `biscuit slots`, `key kerfs` (`ruledOutText.ts`
    `FeatureWord`, all in `PLURAL`, verb `are`). **No pocket meets a slot, kerf or face slot.** **(D4) Already biscuited:** a site whose
    two parts are the `a`/`b` of a `biscuitJoints` entry with a FACE pair (inv 70; either order) is fixed as butt, never sent, never
    priced, its ruled-out entries removed, noted `<enter> → <receive>: left as it is — already biscuited.` (`ruledOutText.ts`
    `alreadyBiscuitedLine`; copy review per fu 972's form). In `narrowSites` (`biscuited`), the recogniser called only when some part
    `hasBiscuitSlots` (else `biscuited: []`, nothing called); a site already `loose` is not also biscuited (loose first). `run.ts` keeps
    `[...loose, ...biscuited]` out of the call and the price (`joinedAlready`); the dialog passes the same to the estimate. **(D5)
    Read-back:** `unjoin.ts` `sameJoined` also requires `sameStoredFeatures` for each part's `mortises`, `rectTenons`, `miterSlots`,
    `miterKeys` and `biscuitSlots`: present in both or absent in both, the same length, numbers within `GATE_TOLERANCE` (`resizeAt` re-anchors
    mortises and face slots arithmetically), ids IGNORED (minted, inv 33). Before it a slot, kerf, face slot, mortise or rect tenon
    shifted 1/4" passed `gateUnjoin`. `resizeEnd`/`resizeAt` do NOT rebase miter slots or kerfs (D2 forbids the trims that would need
    it; fu 977); this comparison catches one that slips through. **(D6) A joined Refine's guard** is `fingerClaim.ts`
    `changedKept(original, refinedPlain, joined, names, drop)` (was `changedBoxJointed`): inv 61 (c).
    **A part with a ROUND TENON is LEFT ALONE, never refused (fu 460, spec `2026-12-20-sloyd-joinery-tolerates-round-tenons-design.md`,
    D1–D6; it replaced round tenons spec §9's whole-project refusal, `tenonRefusal` and `TENON_TEXT`, deleted).** Add joinery, Repair
    and a joined Refine run on such a project (a plumb table with Add stretcher's rungs; a hand-typed tenon) and join the other contacts;
    the chain is lean, compound, then the taper and angle rules. **(D2) Left alone:** `jointed` also reads `hasTenons(b)` (measured
    harm: a mortise and tenon or a dado grows the entering part and moves its tenon off its end, at the tenon's end faulting it), as do
    the pre-call `leftAlone` and the early-return gate; `leftAloneReason` words it after the rect-joint sentence and before the slot one:
    `tenonText.ts` `roundTenonedLeftAlone`, `<part> has a round tenon, so joinery leaves its size and place alone` (`round tenons` for
    more than one); a faulted tenon counts; a Shape's for every user. **(D3) Pockets:** `boreHit` judges a part's round tenons after its
    slots, each by its ZONE, `tenonZone` (THE zone: the end slab from the shoulder to the end over the full section; CONSERVATIVE, as any
    cut there faults the tenon, `tenonFaults`' `meets-feature`), read off the part as `flatDocument` gave it, moved by the running shift;
    word `round tenons` (`PLURAL`, verb `are`). **No pocket meets a tenon's zone.** **(D4) Seats:** no recipe unseats a seated tenon
    (measured: a grown socket holder's bores re-anchor with `resizeEnd`; a rung's box stops at its shoulders, so it makes no site with
    its legs; a MOVE of a socket holder (a half-lap, a rabbet panel) is refused by the existing move guard, `moving <part> would drive
    it into <rung>`, since the rung's box includes its tenons and so reaches into each socket); pinned per kind and site
    (`joineryRoundTenons.test.ts`), so a recipe that moves a socket holder without its bores fails. A loose tenon is never planned
    at a tenon's end or zone: `looseTenonPlan` reads the tenon as a joint already on that face ("already joined"; measured and
    pinned, unchanged). **(D5)** `sameJoined` also compares `tenons` (`sameStoredFeatures`; defensive: no read-back path changes
    one today). **(D6)** `changedKept`'s `featuresKey` includes `tenons`, and `run.ts`' `guardedKept` adds every round-tenoned
    kept root part (`hasTenons`; not `keptWhole`, which also decides which assemblies are kept), so a re-join that changed one comes
    back unjoined.
42. **A group move rounds the GROUP's min corner once and adds one delta
    (`moveGroupTo` → `translateBoards`); one selected part keeps the separate single-part
    path.** Do not unify them; do not round inside `translateBoards`. `selectionPatch` is
    the ONE writer of a user's selection change. A selection change mid-drag ends the
    gizmo's gesture and commits nothing.
    **Guides (selectable guides, fu 591, spec §3.2): `selectionPatch` and `guideSelectionPatch` are a PAIR, and the pair is the ONE
    writer; a selection is parts OR guides, never both** (`selectedIds` / `selectedGuideIds`, two fields because ids are unique only
    per kind, inv 33, and every part reader treats `selectedIds` as parts). A NON-EMPTY part write clears the guide selection; an
    EMPTY one leaves it alone (the store re-asserts an empty part selection internally: `applyHidden`, `restore`, `deleteBoards`,
    `edit()`'s callbacks), so the user's "select nothing" (`selectBoard(null)`, the viewport miss) clears BOTH
    explicitly; Escape's last rung clears the guide selection (`selectGuides([])`), and so does turning guides off (App's
    `onToggleGuides`; spec *Amended (build)* B4: nothing drawn, nothing selected). A NON-EMPTY guide write is `selectionPatch([])` plus the guides, so it carries every part-selection
    change's drops (`grabbed`, `stretchGuide`). The guide half keeps only ids of existing, unhidden guides, once each, in order;
    `openPath` filters no guide, and a guide selection never closes an open assembly. **Opening an assembly clears a guide selection**
    (fu 596, the user's ruling 2026-12-09: entering starts with nothing selected, as leaving selects only the assembly it leaves;
    `openAssembly` writes `guideSelectionPatch([])` only when there is one to clear). Never touches `tapeAnchor`/`tapeHover` (inv 24).
    **A placed dimension (fu 618) is the third kind, one at a time and never beside the others:** `selectedDimension`, written by
    `selectDimension`; a non-empty part or guide write, `selectBoard(null)`, `openAssembly`, an explode and a new document clear it, and every
    write of the document or of the hidden set keeps it only while it is drawn (`keptDimension`, `dimensionShown`).
    **A group with any LEANING part rounds the DELTA instead** (`delta = snap(minCorner − bounds.min)` over `partsBounds`; splayed
    legs §6.2, inv 57): its real min corner is not a grid point, and rounding it would lift a levelled foot off the floor. Still one
    delta through `translateBoards`, never rounded inside it; a lean-free group is unchanged byte for byte.
    **Only the axes the drag moved (review 2026-11-22, D5):** `moveGroupTo`'s `moved` mask zeroes the delta on every other axis, so
    a group's off-grid coordinate on an axis the drag did not move stays exact (inv 25). The default (every axis) keeps other callers
    unchanged.
43. **Hidden-ness is view state with one gate, and a hide moves nothing.** The user's hide
    actions (four for parts, three for guides) go through `applyHidden` (one entry per run, the SAME `doc`, no autosave); others only
    reconcile. `selectionPatch` drops hidden ids — do not move that to callers. A hide is
    refused while `gesturing`. **PROHIBITION: no hide or show may clear `tapeAnchor` or
    `tapeHover`.** Never return `visibleBoards`' array (or anything built from it) from a selector — a fresh array every store write
    re-renders every frame; filter in a memo or handler. A selector may reduce it to a PRIMITIVE (the Section toggle's
    "any part visible", fu 351).
    Hidden parts are still in the cut list, joinery, checks, export and autosave.
    Consecutive hide/show toggles share ONE undo entry (the run is the top of `past`, by identity;
    any edit, gesture snapshot, undo or redo ends it; a run back at its start leaves no entry).
    A saved view STORES a copy of the hidden set in `doc.views`; the live hidden set stays view state.
    **Going to a saved view (`goToView`) also goes through `applyHidden`; it ends any hide run first, so it is its own undo entry** (none when the
    hidden set already matches). **The capture loop (fu 541) also goes through `applyHidden`, in its NO-HISTORY mode** (`history`
    false: the sets and both selection halves written through the same writers, `past`, `future` and the hide run untouched), both to
    show each view (`showViewForCapture`) and to put the user's view back (`restoreViewSnapshot`): a capture is not an edit, and a loop
    through `goToView` would push an entry per view and clear redo. Never write `hiddenIds` past the gate for it. A view saved at schema 50 (fu 540) then writes its selection through `selectionPatch` (AFTER the hide, so a
    part the view hides is never selected; an id naming no item dropped first) and sets X-ray only over a selection that survived; a view
    saved before 50 carries neither and leaves both alone.
    **Guides (fu 591, spec §3.4–3.5): `applyHidden(next, nextGuides)` is the ONE writer of BOTH `hiddenIds` and `hiddenGuideIds`.**
    The three guide actions are `hideSelectedGuides`, `hideOtherGuides` and `setGuideHidden`; `showAll` shows both sets as one entry; `HistoryEntry` carries `hiddenGuideIds` beside `hiddenIds`, still the SAME `doc`. Part and guide toggles share ONE
    run (back at its start only when BOTH sets are); a guide hide is refused while `gesturing`. The PROHIBITION above covers a
    guide hide or show: do NOT reach for `dropHeldOwnedBy` there. `restore`, `edit()` (`removeGuides`, `clearGuides`) only reconcile
    the guide set against the guides that exist; `replaceDocument` resets it. **Saved views are board-only**: `goToView` and
    `saveView` never read or write `hiddenGuideIds`. A hidden guide is never selected (`guideSelectionPatch` drops it), never drawn
    and never snapped to — no candidate it owns, no crossing involving a hidden line, no line-face hit of one — through ONE filter,
    `visibility.ts` `visibleGuides`, which every drawing or snapping reader of `doc.guides` uses (`GuideMarkers`, `GuideLines`,
    TapeTool, MoveTool / `moveCandidates`, `GuidePicker`). The selector rule above applies to it: filter in a memo. Hidden guides
    stay in the Guides list (dimmed, select disabled), the document, autosave, export and the Plans sheet's construction lines.
44. **`axisFrame` is the ONE turn table; every part↔world crossing goes through its helpers**
    (`toWorldOffset`, `fromWorldOffset`, `spanToWorldOffset`, `spanFromWorldOffset`,
    `endFacing`). **Never `board[dim] - u` at a call site.** Nothing branches on
    `rotation`'s value except `axisFrame`, the migrations, `generated.ts`'s `orient` and
    Properties' Turn select. The one legitimate hand
    reflection is `mirrorCutAlong` (clip first, one sum, no snap); do not tidy it onto the
    helpers. Flat and upright keep the pre-v8 mapping at turn 0; on-edge reverses thickness
    (fu 215, v12), so every posture shares ONE hand and a posture change no longer mirrors
    cuts. Equivariance tests use `chiralPart`, never a symmetric fixture; mutate any new one.
    In `boardUVs` the reflection is per geometry axis, before inv 35's sign and swap. Generate's
    converter (`orient`) encodes at 0° or 90°; role linking may store any quarter turn that leaves the world part unchanged
    (`turnCandidates`, fu 301; every kind re-stored through `taperWorld`/`angleWorld` with the part's own slopes). The composition is the second caller of `mirrorCutAlong` (`mirrorCut`,
    moved verbatim to `mirrorCut.ts`): a mirrored frame reflects a part (`mirrorPart`: turn
    negated, cuts along the posture's turn-0 X dimension, min corner reflected).
    An angle cut reflects by a FLAG FLIP (`mirrorAngleCut`: `from` if `face` is the mirrored dimension, `alongFrom` if
    `along` is) — never arithmetic on stations; `lowerAngleCuts` is its exact inverse and is written back only when the user
    edited it or a d0-moving posture change re-reflected it (`changedKeys`), never as a shared world array.
    A hole row reflects by flag flips too (`mirrorHoleRow`: `from`, `alongFrom` or `acrossFrom`, whichever of face, along
    and across is the mirrored dimension); `lowerHoles` is its exact inverse, reusing an untouched stored array.
    **A row's tilt (schema 23) is FLAG-RELATIVE and flips with the flags** (`tiltAlong` toward the far end from `alongFrom`,
    `tiltAcross` toward the far side from `acrossFrom`; `holeTilt.ts`): `mirrorHoleRow` spreads the row, so the slopes ride
    every flip unchanged and the bit reflects with no arithmetic (a `from` flip reverses the axial component, an `alongFrom` or
    `acrossFrom` flip the lateral one). Never negate or re-derive a stored slope across a mirror.
    A curve reflects by flag flips too (`mirrorCurveCut`: `uFrom` when u is the mirrored dimension,
    `vFrom` when v is, nothing when `through` is) — never arithmetic on coordinates, and `side` never flips (it is defined on
    STORED numbers); `lowerCurves` is its exact inverse, reusing an untouched stored array. Pinned with `chiralCurved`.
    A profile reflects by flag flips too (`mirrorProfile`: `face` through the thickness, a side's `from` along its `across`; an End to
    end run keeps min→max; a station run's ends swap on EVERY mirror, since a reflection reverses travel round the face);
    `lowerProfiles` is its exact inverse, reusing an untouched stored array. A two-side run (b2) swaps Start and Stop on every
    mirror too, each end's flags flipped by its own side (Q20; pinned with `chiralTwoSide`, and 3600 runs × 3 mirrors in review).
    A band reflects by a flag flip too (`mirrorBands`: `side.from` when `side.across` is the mirrored dimension; `cornerRule`
    never flips); `lowerBands` is its exact inverse, reusing an untouched stored array.
    **A part-level mirror (mirrored links, schema 21, fu 432) reflects by the SAME flag flips along `mirrorDim`:**
    `mirrorFeatures` (frames.ts; `mirrorPart`'s feature half — cuts, angle cuts, hole rows, curves, profiles, bands; sizes,
    posture, turn, position, material, grain, `cornerRule` and hardware untouched) is what `resolveBoard` applies to a mirrored
    user, and `lowerOwnMirror` (treeEdit.ts: `lowerCuts`, `lowerAngleCuts`, `lowerHoles`, `lowerCurves`, `lowerProfiles`,
    `lowerBands` against the Shape's OWN arrays, `withShapeFeatures`) is its exact inverse, so an untouched feature comes back
    as the Shape's own object. Rectangular cuts are the one exception to bit-exactness: they reflect through `mirrorCut`, which
    is size-based and not bit-exact twice on a non-dyadic size — which is why `mirrorCandidates` offers no mirror unless the
    part's cuts survive two mirrors exactly, and why joinery's regroup judges membership by exact resolution (inv 46).
    `mirrorInPlace` (`mirrorFeatures` + the turn negated: M_x R(r) = R(−r) M_d0, box unchanged) is the checkbox's operation
    for a part at chain turn 0, kept for tests; the store's `mirrorLinkedPart` writes the general world-X form itself (inv 46).
    **A lean reflects by `leanFlip` too** (splayed legs §3.4, inv 57: the turn-0 X slope negated, the facing dimension kept — the
    same flip whatever the part's turn, because `mirrorPart` reflects along `mirrorDim` and negates the turn): `mirrorFeatures`
    applies it, `lowerLean` is its exact inverse (a value-equal result maps back to the stored object). It conjugates the whole leaned
    rotation (`S · m · S`); never re-derive a twist from flipped slopes. A quarter turn needs nothing: the lean is stored at turn 0 and
    `worldSlopes` turns it (`rotateVec(b.rotation, …)`, `setLean` back through `inverseTurn`). Pinned with an asymmetric lean (both
    slopes non-zero and unequal), rake = splay and the seam leans. `leanFlip` keeps `square` (square-set legs, schema 25, inv 59;
    by conditional spread, so a turned lean gains no key); a square-set map is `T` alone, already mirror-equivariant (`S · T · S`
    is the flipped lean's tilt), so it conjugates with no seam case.
    **A compound miter reflects by a FLAG FLIP too** (square-set legs spec §3.1, inv 59): `mirrorAngleCut` flips `from` along
    `face`, `alongFrom` along `along`, and — the only change along the THROUGH dimension — `across.from` (a single-slope cut runs
    straight through it and is unchanged); a fresh `across` object every time, an involution. `lowerAngleCuts` needed no change (it
    round-trips through `mirrorAngleCut` and `sameAngleCut`, both of which read `across`). Pinned with mixed-flag fixtures (an
    `across.from` differing from both `from` and `alongFrom`) and a levelled square stool mirrored without a re-level.
    **A round tenon reflects by a FLAG FLIP too** (round tenons spec §3.1, inv 58: `mirrorTenons`): a mirror along the LENGTH swaps
    each tenon's `end` and re-sorts (`min` first); across the width or thickness nothing moves and the SAME array comes back. It is its
    own inverse; `lowerTenons` lowers through one mirror (an untouched tenon maps back to the stored object, an untouched list to the
    stored array; a draft with none adds no key). `mirrorFeatures` applies it (a part's own mirror and a mirrored instance's step);
    `lower` and `lowerOwnMirror` lower it. Pinned with a chiral leg (a tenon on one end only) inside a mirrored instance: the legs are
    still seated in the world.
    **A dovetail reflects by a FLAG FLIP too** (dovetails spec §3.4, inv 62: `mirrorDovetails`): along its own `dim` its `end` swaps,
    along the thickness a pins entry's `outside` swaps, along J nothing (the layout is a palindrome) but a lipped pins entry's
    `lipEdges` (`min` ↔ `max`; `both` or absent: the SAME object; schema 34); when no entry moves the SAME
    array comes back, else it is re-sorted into canonical order. Its own inverse; `lowerDovetails` lowers through one mirror (an
    untouched entry maps back to the stored object, an untouched list to the stored array; a draft with none adds no key).
    `mirrorFeatures`, `lower` and `lowerOwnMirror` apply it as they do tenons.
    **A rectangular tenon and a mortise reflect by FLAG FLIPS too** (apron tenons spec §3, inv 67): `mirrorRectTenons` swaps each
    `end` along the length (re-sorted, `min` first) and flips `widthFrom` along the width, `thicknessFrom` along the thickness;
    `mirrorMortise` flips `from`, `alongFrom` or `acrossFrom`, whichever of face, along and across is the mirrored dimension, and every
    number stays (the slopes and `twist` are flag-relative; `mortiseFrame`'s `σ` is the product of the three flags' signs, so the
    section's turn reflects with no arithmetic). Each is its own inverse; `lowerRectTenons` / `lowerMortises` lower through one mirror
    (an untouched entry maps back to the stored object, an untouched list to the stored array; a draft with none adds no key).
    `mirrorFeatures`, `lower` and `lowerOwnMirror` apply them. Pinned with `chiralPart` over three postures, three dimensions and
    all-min / all-max flags; the corners are compared as a set, so `σ`'s overall sign is a convention (the test pins its dependence on
    every flag, and Add apron's `mortiseFor` round trip pins the sign the planner writes).
45. **A link is a SHAPE its users point to; shared fields are stored once.** `LINK_FIELDS`
    is the ONE shared/own table (classify an optional own field with care, fu 231).
    `resolveBoard` is the ONE place a shape is read into a part. `linksToShapes` is the ONE
    label→shape builder, with two callers (the v10→v11 step and generation's `linkByRole`);
    both judge equality by `sameShared` only. `linkByRole` aligns a member's angle-cut ids to the representative's (only when
    `sameAngleCut` matches; never loosen `sameShared`) and may re-turn a member through `turnCandidates` first. Shared-field edits are written to the Shape (`applyWorldEdits`); the only propagation left is `shapeMates`
    re-pivoting posture. `linkPlan` is the ONE Link decider. A one-user shape dissolves
    (users counted as STORED parts). Joinery keeps sharing where cuts are identical by
    geometry. **`Board.link`, `repairLinks`, `dissolveSingletons` and `mates` propagation
    must not come back.** `curves` and `profiles` are SHARED in `LINK_FIELDS` (arrays, so excluded from `_sharedPrimitives`' primitive check as cuts, angle cuts and holes are), and so are `bands` (an array)
    and `cornerRule` (a REQUIRED primitive — an optional shared field fails `_sharedPrimitives`' tsc check, so `'long'` is stored, P1).
    **A link may be used MIRRORED (schema 21, fu 432).** `mirrored` is an OWN field (`LINK_FIELDS.mirrored = 'own'`) of a SHAPED
    stored part only, stored only as `true`: the loader drops it from a plain part and any other value; `plainOf` and Ungroup's
    plain path strip it; `withoutFlag` gives a shaped record without it. `resolveBoard` applies it (`mirrorFeatures`, inv 44) and
    keeps `mirrored: true` on the resolved part so a writer lowers through it; everything downstream reads an ordinary Board.
    Unlink and every dissolve store the RESOLVED board, so a mirrored user becomes a plain part in its own hand, nothing moved.
    Unlink's ONE document function is `treeEdit.ts` `unlinkParts(doc, ids)` (fu 905 round 2): the store's Unlink calls it, and so
    does joinery's loose build (inv 41); a Shape left one user dissolves, one left none is pruned (S2).
    `linkByRole` tries, per representative, the part itself, then its turn candidates, then its MIRROR candidates
    (`mirrorCandidates`: the part and each turn candidate with `mirrorFeatures` applied, turn KEPT, flagged — so the candidate
    resolves to the part's own world; none when its rectangular cuts do not survive two mirrors exactly), each put in the
    representative's list order first (`inOrderOf`, only on an exact one-to-one match) and judged by `alignedTo`. Unmirrored
    always first, so a symmetric part is never stored mirrored. **Only when none of them matches EXACTLY**, the same candidates in the
    same order (the part and its turns, then its mirrors) are SETTLED onto the representative's hole rows (`settledOnto`, fu 877 F1:
    two parts converted separately from one world part can store `L − u` an ulp apart): rows paired one to one by nearness (a mirror
    keeps its list's order; a mirror candidate goes through `inOrderOf` first, for its other lists), `station` and `inset` within `EPS`
    (`SETTLED_HOLE_KEYS`: the only distances a re-store computes in the part's own frame) and every other field EQUAL, each row taking
    its partner's numbers with its own id (a hardware link follows its ROW, inv 55), so each hole centre moves by at most √2·`EPS`;
    `alignedTo` and `sameShared` then judge it, unloosened. An exact match always wins, so an exactly-linking design is unchanged.
    Holes only: a thickness-through arch and a stopped roundover were probed and do not drift. `linksToShapes` keeps the flag on the shaped record it writes;
    a mirror candidate left in no SHARED Shape is restored to the ORIGINAL part, so no plain part carries reflected features or
    the flag. `sameShared` is unchanged — the candidate is already in the representative's hand. `linkPlan` treats a user of
    the source's own Shape with the OTHER flag as unchanged (`mirrorMate`: its mirror image by design). Link writes the Shape
    from the source's EXISTING Shape fields when the source is shaped (exact, never re-lowered), else its plain fields; a member
    already on the source's Shape keeps its flag, every other member (plain, or another Shape's user) takes the SOURCE's flag
    (a mirrored pair joining another Shape by Link loses its mirror relation; fu 435).
    **`lean` is SHARED** (splayed legs §3.1, inv 57; an optional object, so excluded from `_sharedPrimitives`' primitive check): four
    linked legs share one lean, which each user's own turn and mirror flag turn outward. `sameShared` compares it by value (`x`, `z`,
    `face` exact, and `square` since schema 25, inv 59, as `lowerLean` does; `groupSignature` appends `,square` only when present, so
    `writeBackFlat` splits a Shape whose users differ only in `square`; absent equals only absent); `sharedOf` and `sharedPatch` copy it (a removal stays `{ lean: undefined }`, key
    present — inv 46's removal convention); `resolveBoard` gives each user a FRESH `{ ...lean }`, flipped for a mirrored user;
    `groupSignature` carries its value form. A shape-mate's patch never carries `lean`, `tenons` or `dovetails` (mates exist only to
    re-pivot posture; each would lower the target's world value through its own flip and the edits would disagree; `tenons` and
    `dovetails` joined `lean` 2026-11-02, fu 505). **Since fu 672 (2026-12-09) the rule is a POSITIVE list: a shape-mate's patch carries
    ONLY `MATE_KEYS` (`posture`, `length`, `width`, `thickness`), what moves its min corner** (the reorient pivot, inv 2, and a leaning
    mate's kept pivot, inv 57); every feature list and every other shared field reaches a mate through the target's ONE write into
    the Shape. A probe had found `holes`, `cuts`, `angleCuts`, `curves`, `profiles` and `bands` each throwing a disagreeing edit across a
    mirror through `updateBoard` (latent: no production caller sent one). A new shared field is never a mate key unless it moves a min corner.
    **Since fu 1002 (2026-12-09) the same holds for TARGETS: one target per Shape (the first in the ids' order) carries the shared
    keys; a LATER target of the same Shape gets its OWN fields and `MATE_KEYS` only (`ownPatch` + `mateOnly`), exactly as a mate**, so a
    feature list sent to both users of a mirrored link (`updateBoards(['a', 'b'], …)`) writes the Shape once (latent: Properties never
    sends a feature list through `updateBoards`). `setLean` and `levelEnds` write a Shape's
    lean, length and angle cuts ONCE, through the first selected (or the clicked) user.
    **`tenons` is SHARED** (round tenons spec §3.1, inv 58; an optional list, so excluded from `_sharedPrimitives`' primitive check):
    four linked legs share one tenon list, stored once on the Shape, a FRESH copy per user (`copyTenon`). Never stored empty:
    `sharedOf` copies it only when present; `sharedPatch` reads a present `[]` or `undefined` as a REMOVAL (the write-back stores it as
    a deleted key, `storedValue`'s `ABSENT`, never `tenons: []` or `tenons: undefined`); `sameShared` compares in order, ids included,
    every field exact (`sameTenon`); `resolveBoard` copies it; `groupSignature` carries its sorted `tenonValues`. `turnCandidates`
    never turns a tenoned part (through `keepsExactly`, inv 56): its tenons name ends of the STORED length, so a turn that reverses the
    length in the world would carry each to the other world end. Bore leg sockets' Tenon the legs writes a Shape's tenons, length,
    angle cuts and holes ONCE, through the group's first leg, and each other storage target only its own position (`fitLegs`).
    **`dovetails` is SHARED** (dovetails spec §3.4, inv 62; an optional list, excluded from `_sharedPrimitives` as `tenons` is), with
    every rule above for `tenons` word for word: `copyDovetail`, never stored empty, a present `[]` or `undefined` a REMOVAL,
    `sameShared` in order with ids (`sameDovetail`), `resolveBoard` copies it, `groupSignature` carries its sorted `dovetailValues`.
    `turnCandidates` never turns a dovetailed part (through `keepsExactly`, inv 56): its dovetails name ends of the STORED dimensions.
    Dovetail the corners writes linked users through `writeBackParts` (inv 61); its link post-condition refuses a split Shape.
    **`rectTenons` and `mortises` are SHARED** (apron tenons spec §3, inv 67; optional lists, excluded from `_sharedPrimitives` as
    `tenons` is), with every rule above for `tenons` word for word: `copyRectTenon` / `copyMortise`, never stored empty, a present `[]`
    or `undefined` a REMOVAL, `sameShared` in order with ids (`sameRectTenon`, `sameMortise`), `resolveBoard` copies them (a mirrored
    user through `mirrorFeatures`), `groupSignature` carries their sorted values. **A shape-mate's patch never carries either** (the
    store strips both beside `lean`, `tenons` and `dovetails`; fu 505's rule). `turnCandidates` never turns a part carrying either
    and role linking skips it (both ask `keepsExactly`, inv 56). Add apron and Fit write a leg Shape's mortises ONCE (`legsByTarget`);
    the linked mates gain the mortise too (`<Part> got this mortise too, through its link.`), and a linked leg's existing mortise is
    REUSED when the planned tenon would be seated in it (`seatedInMortise`, never exact equality: off the fixture's coordinates the
    numbers differ by ulps; Amended (build) AT-SD3).
    **`miterSlots` is SHARED** (splined miters spec §3, inv 68; an optional list, excluded from `_sharedPrimitives` as `tenons` is),
    with every rule above for `tenons` word for word: `copyMiterSlot`, never stored empty, a present `[]` or `undefined` a REMOVAL,
    `sameShared` in order with ids (`sameMiterSlot`), `resolveBoard` copies it (a skip line when absent; a mirrored user through
    `mirrorFeatures`), `groupSignature` carries its values in stored (canonical) order. **A shape-mate's patch never carries it** (the
    store strips it beside `lean`, `tenons`, `dovetails`, `rectTenons` and `mortises`; fu 505's rule, fu 672's list). Spline the miters
    writes a Shape's slots ONCE through `writeBackParts`, refusing when its users would want different slots or the write would split
    the link. **`miterKeys` is SHARED the same way** (keyed miters spec §3, inv 69): `copyMiterKey`, never stored empty, `[]` or
    `undefined` a removal, `sameShared` by `sameMiterKey`, `resolveBoard` copies it (a skip line when absent), never on a shape-mate's
    patch; Key the miters writes a Shape's kerfs once. **`biscuitSlots` is SHARED the same way** (butt biscuits spec §3.1, inv 70; in
    `LINK_FIELDS`, excluded from `_sharedPrimitives`): `copyBiscuitSlot`, never stored empty, `[]` or `undefined` a removal (`sharedPatch`),
    `sameShared` by `sameBiscuitSlot` in order with ids, `resolveBoard` copies it (a skip line when absent; a mirrored user through
    `mirrorFeatures`), `groupSignature` carries its values in stored (canonical) order, never on a shape-mate's patch (the store strips
    it beside the other feature lists); Biscuit the joints writes a Shape's slots once through `writeBackParts`, refusing when its users
    would want different slots or the write would split the link.
46. **The tree has ONE composition (`placeBoard`/`placeInstance`), ONE walk
    (`worldParts`), and every edit is written back through `treeEdit.ts`**, changed fields
    only, a moved position lowered as a delta. Path names come only from `flatDocument`.
    - **Two write-back rules: a Properties edit keeps the stored local position; joinery
      passes `keepWorld`.** Do not unify; a new caller picks one.
    - Group moves nothing (identity frame); Ungroup is exact for direct child parts only.
    - Joinery runs on `flatDocument`, maps back by index; anything reading sites/joints uses
      the flat document.
    - `regroupShapes` groups a shape's users by geometry (`groupSignature`): cut ORDER is ignored (joinery appends mortises in site order, a turned user's list differs). A user joins a group only when the group's Shape, resolved through the user's OWN mirror flag, reproduces its shared fields EXACTLY (mirrored links, fu 432) — never a hash of lowered fields, which `mirrorCut`'s ulp would split; among unflagged users this is the old exact comparison. A group's Shape is its founder's fields (first in document order) when the founder is unflagged; a flagged founder takes the fields (and so the cut ids) of the first later UNflagged user it resolves against, else its own fields lowered through its flag (`lowerOwnMirror` against the ORIGINAL Shape). A user keeps its flag (read by storage key off the markers BEFORE joinery's results are written, `flaggedKeys`); a group of one is stored with its own fields and no flag. Residue (fu 435): a group whose users are ALL mirrored splits when joinery adds a new metric cut. `splitAssemblies` compares placements the same way (fu 316); the definition keeps the first placement's record.
    - A selection is one level (`isCovered` is the ancestor test).
    - Write-back keys on the STORAGE target (`storageKey`); disagreeing edits throw, so the
      store sends one edit per target (`oneEditPerTarget`). An edit in a definition moves
      every copy, so held points are re-judged (`judgeHeld`) and hidden ids/held points are
      re-keyed under every placement (`rekeyEverywhere`); a hidden assembly that Ungroup dissolves
      lifts to its children under every placement (`Lift`, fu 229) — a re-key, not a fifth hide writer.
    - Make Unique copies one level and keeps ids. A twin placement of a selected part is
      never a Move target. `writeBackFlat` splits definitions shallowest-first by deepest
      placement.
    - **A mirrored instance (schema 13) is a step inside the ONE composition**
      (`placeBoard`/`placeInstance` reflect first); write-back is its exact inverse (`lower`:
      positions as deltas, turn negated, `lowerCuts` reuses an untouched stored cut object).
      A Properties resize keeps the stored cuts; with `keepWorld` (joinery) cuts are
      re-mirrored at the new size. `setMirrored`/`mirroredCopy`/`replaceKeepingBox` (with
      `placedBox`) change handedness while preserving the placed box; Ungroup lifts a shaped
      part through a mirror as plain. World→local vectors go through
      `toLocal(containerLinear(…))`, never a hand-written turn. Refine refuses a mirrored
      assembly. **Across a mirror:** `linkPlan` refuses a picked part on the other side, or a
      member whose STORED part has no occurrence on the source's side (`mirroredAt`; a live
      mirrored copy of a same-side part is fine); `postureRefusal` refuses a d0-moving posture
      change (flat/on-edge ↔ upright) when a user of the Shape has no occurrence on the edited
      part's side. Both decided before any mutation, one decider shared by store and panel.
      Link builds the Shape once from the source's STORED fields, never the world part, and
      writes members' OWN fields only (each lowered alone); a shared posture write goes
      through `sameSideFirst` before `oneEditPerTarget`, so a Shape is never lowered through
      two parities in one edit.
    - **The side of a mirror is the container chain's parity XOR the part's own `mirrored` flag** (`sideAt`, tree.ts; mirrored
      links, fu 432). It decides how a shared edit is lowered: `postureRefusal`, `sameSideFirst` and the store's `sideOfShape`
      (and Link's `sameSideFirst` side: the source's `sideAt`). A mirrored user inside a mirrored assembly is on the unmirrored
      side (two mirrors cancel). `linkPlan`'s `LINK_ACROSS_MIRROR` refusal stays on ASSEMBLY parity (`mirroredAt`): a part's
      own flag never refuses a Link. `lowerEdit` lowers a mirrored user's features once more through its own flag
      (`lowerOwnMirror`, inv 44), comparing against the Shape's own arrays, never the resolved (mirrored) ones.
    - **The Mirrored checkbox** (Properties, a SHAPED part only; `mirrorLinkedPart`) reflects the part left to right across
      WORLD X in place: the flag flipped and the stored turn set to `inverseTurn(2a + r)`, `a` the container chain's turn
      (M_x R(2a + r) = R(−(2a + r)) M_d0; the same for a mirrored chain); position kept, so the box is unchanged. Written to the
      stored record, never through `updateBoard` (the flag is own). One undo entry; refused while exploded (inv 47). A stored
      part shared by placements at different chain turns reflects across world X for the SELECTED occurrence only.
    - **A lean is lowered exactly through every turn and mirror on the path** (splayed legs §3.4, inv 57): `lowerLean` applies
      `leanFlip` once per mirror (each mirrored instance, plus the part's own flag in `lowerOwnMirror`); `withShapeFeatures` carries
      `shape.lean`. **Removing a lean:** a patch whose `lean` key is present with value `undefined` deletes the stored key everywhere
      (`storedValue` reads it ABSENT, the Shape path included); scoped to `lean`, and to `tenons` and `dovetails` (`storedValue`, inv 45, 62), and to `rectTenons`, `mortises`, `miterSlots` and `miterKeys` (invs 67, 68, 69; a mirrored instance's kerfs lowered through `lowerMiterKeys`) — any other key set to `undefined` is still a write.
      A leaning part's resize lowers a position delta alongside the size (`pivotKeptPosition`, inv 57): a third case beside the two
      write-back rules, per user for a shared size. Level the ends writes the shared length and cuts once and each storage target's
      own position (`oneEditPerTarget`).
47. **Exploded is read-only.** `explode > 0` means the model cannot change: `edit()`, `undo` and `redo` are the
    gate; **a saved-view write (`saveView`, `updateView`, `renameView`, `deleteView`) is the one document write allowed while exploded; it goes through
    `editViews` (`edit`'s `viewsOnly`) and touches only `views`; undo and redo stay refused while exploded;** any action with side effects outside `edit()` also refuses at entry (`readOnly()`: re-key, Group,
    Ungroup, guide and board deletes (`removeGuides` included, fu 591), `moveGuideLine` (a line's typed coordinates), `addBoard`); `setTool` refuses all but Select; `renameItem` returns the
    stored name. `setExplode` is the one writer, and leaving 0 goes only through `setTool('select')`. How the parts move apart is
    `explodeMode` (`'centre'`, the default, or `'joints'`, fu 257): view state with ONE writer, `setExplodeMode`, never in the
    document, undo or a saved view; every reader passes it to `explodeOffsets`, whose cache keys on `mode|amount`. In `'joints'` a
    part's directions come only from `jointDirections`: the named recognisers (invs 58, 61, 62, 66–71, `camJointEnds`), then
    `housings.ts` for the pairs none of them joins (fu 1142: dados, rabbets, laps, cut tenons, told from `worldSolids`, and where those boxes meet though the wood does not, a raised panel in its grooves, from `contactSolids`, fu 1240; read by
    the explode ONLY, it decides no check and no support); `pullOf` opens no joint by more than one reach. **`setExplode` above 0 clears
    the guide selection** (selectable guides spec §7): guides are not drawn or picked while exploded (`GuidePicker` mounts with
    `GuideMarkers`/`GuideLines` under `showGuides && explode === 0`) and the Guides list's eyes sit inside `EditLock`. The
    UI lock is a `<fieldset class="edit-lock" disabled>` with `display: contents` (layout-transparent), placed by `EditLock`
    around EDITING regions only (fu 262): the ActionBar sits outside it and disables its own non-`view` actions (Hide others,
    Select copies stay live), as do Select linked and the guides footer's disclosure. The explode
    offset is a render-time translation, never written back (inv 1). `drawView` TAGS each segment with the feature it is
    drawn for (`Seg2.feature`, absent otherwise); the tag changes nothing else. A band (edge banding chunk 2) tags its glue lines
    and every untagged outline edge lying on its side's plane `<part>:band:<band type id>` (a corner edge on two planes: the first
    side in `BAND_SIDES` order; a curve or angle tag always wins); drawn only when `drawView` gets `opts.bandTypes`, and PlanFigure's
    trio cache is keyed on band types THEN parts. Drawings take lines from `partGeometry(b).edges` and hole
    lines from `holeDrawingTagged` (`holeDrawingSegments` is its untagged form, read only by tests; one list, one hidden-line pass), and occluders from `worldBodies` (each body CLOSED: a box, or its faces as half-spaces): a ray along a seam between
    solids is inside. The exploded set is
    lifted so its lowest part never goes below the assembled lowest point. Occluders are the HOLE-FREE bodies: you
    cannot see through a hole (a rule, not an accident; a through-bore's far rim seen down its axis is hidden, pinned).
    **ONE exception, a head's inner ring (code review R9, the user's ruling 2026-11-24):** the mouth of every piece past a
    headed hole's head — a counterbore's step ring r, a countersink's cone foot r — carries the bore's unit axis (`into`,
    `holeDrawing.ts`), and seen INTO the head along that axis (`seenIntoHead`: into · toward <= -(1 - 1e-9)) its OWN part's
    bodies hide none of it: the sight line runs up the head's open void, so it is drawn solid as drafting draws it; every
    other part still hides it, and `visibleOnly` keeps it in that view only. Every other line, every other view and every
    headless part are byte for byte as before. Not to be widened to a bore's far rim or to an oblique view (the void's
    silhouette is not computed).
    **A curved part's drawing edges come through `curveDrawEdges`** (inv 53): each model chord drawn as a
    fine path on the true arc, but **visibility is judged on the MODEL chord** (the path only changes what is drawn; the
    visible/hidden split is chunk 1's), and a view whose direction lies in the outline's plane (**edge-on**) keeps the model
    chords unrefined (a 96-chord arc folds back over itself). A chord split by another feature keeps its split end on the
    chord (Q4). **Curved surfaces' silhouettes come from `silhouetteLines`** (a line along `through` at each smooth model
    vertex whose faces turn opposite ways to the view, clipped to the part's bodies — fu 375: never through another cut's air), each probed from **4×`DRAW_EPS` along the outward normals of the
    viewer-facing adjacent faces** — never lifted toward the viewer (a fixed lift failed gentle bows) and never probed from the
    vertex itself (DRAW_EPS grazing reads it hidden). Facing is ONE test (`EDGE_ON` 1e-9, `facing()`) for the product test and the
    lift alike (fu 386: an odd-chord arc's 45° chord read facing by one and edge-on by the other). **Every model edge of a curved part
    carries a probe lift** (`curveEdgeLifts`): ALONG the view by `min(1e-3, PROBE / n·toward)` of its most viewer-facing face, so an
    edge on a shallow face (n·toward ≲ 0.25) is not hidden by its own DRAW_EPS-grown body, while grazing OTHER wood still hides; the
    drawn line never moves. A lift along the face normals (silhouettes' rule) stepped an end line off its grazing plane — not here. **So does every edge of a LEANING part** (`ownWoodLift`, the same
    along-view rule, from the faces whose plane holds the edge, normals turned by the lean; splayed legs §6.2): a lean makes every face
    oblique to every view. (Without it a 14.3° leg drew 5.6" of 15" in Plan; OTHER wood still hides it, pinned.) `leanLifts`
    (drawing.ts) finds the faces by board-local plane membership; on a curved leaning part it is only the fallback where
    `curveEdgeLifts` returns none. `silhouetteLines` and `curveEdgeLifts` take the WORLD `view.toward`: since `toWorld` composes the
    lean, every direction they compare against it is already leaned (the spec's `inverseDir` mapping would lean twice; it is the
    pinned mutation).
    **A stopped profile** (profile runs a2): its band's silhouettes are clipped to its span; its run-outs' contours come from
    `runoutSilhouettes` (facet chains, the same fu 386 facing rule — skipped only when the product is > 0, edge-on counts), and
    `curveEdgeLifts` covers run-out edges too. Run-out lines are the MODEL's chords (P19; fine paths are fu 392(1)).
    **A swept profile** (b1, B8): a crease along a PATH arc is drawn as a fine path at `DRAWING_CURVE_TOLERANCE` (a crease is held
    by a section face, on an arc chord, along it); the profile's arcs across the sweep, its silhouettes along a path arc and its
    run-outs stay MODEL chords (P19 extended; a silhouette may read coarser than the crease beside it on a real print). Its
    surfaces' silhouettes are facet chains (fu 386's facing rule). On a part with a swept profile each edge is lifted by the most
    viewer-facing face of its OWN body (a thin wedge body's faces sit at n·toward 0.04–0.05; the part-wide rule hid two cove
    creases in Iso). On an edge both tag, the swept profile's tag wins over the corner curve's (the corner keeps an anchor
    elsewhere). Non-swept drawings are byte-for-byte unchanged (`drawingIdentity`, now with a curved + a2 + straight scene).
    **A b2 stop** on paper: its run-out lines are MODEL chords and its contours facet chains, as a2's; every run-out model edge
    carries its profile's `curve` tag (the feature key); the part diagram's inner offset line ends on each stop's plane, with no
    run-out arc and no end-view hatch (Q24).
    **A leaning part on paper** (splayed legs §6.2, inv 57): `worldBodies` never takes the box path for it (R3) and turns its plane
    normals by the lean; `boardBox` reads `partBounds` (the drawing bounds, `sMax`, the section skip); dimension chains read real
    extents. A keyed leaning part gets ONE HTML note under the figure per sheet (inv 19; `leanNote` / `leanNotes`, featureKeys.ts,
    following `keyed`), from WORLD slopes at 0.1°: `<name>: rake 8.0° toward the front, splay 12.0° toward the right — resultant
    14.3° on a 33.5° sightline`; a component that READS `0.0°` after rounding prints `rake 0.0°` with no direction words (a turned
    stored 0 comes back −0). Lean-free drawings are byte for byte unchanged (`drawingIdentity`). The Lean section sits inside
    `EditLock`; `setLean` and `levelEnds` return null and change nothing while exploded or gesturing (no copy).

    **Rectangular tenons and mortises on paper (inv 67):** a rect tenon's edges come from `boardEdges` like any body's and are tagged
    `'tenon'` by GEOMETRY (`rectTenonTagger`, `onRectTenonSurface`: on the end's side of the shoulder, inside all four section sides
    and on one — never by the face's `rtenon` tag, which the main body's shoulder cap carries across the whole section), after an angle
    tag (ruling R2). A mortise is a hole-like pass (`mortiseDrawingSegments` beside `holeDrawingSegments`, inv 50), tagged `'mortise'`,
    occluded by the mortise-free bodies. Drawings with neither are byte for byte as before (pinned by hash on the pre-change tree).
48. **`boardBodies` is the ONE place angle cuts become geometry (and curves, profiles, round tenons and dovetails, below); `pocketCells` is stock minus RECTANGULAR cuts only.**
    Anything that draws, edges, occludes or probes stock reads bodies (through the `partGeometry` cache); anything that
    describes or joins rectangular cuts (`cutShape`, joinery, the cut list's pocket lines) stays on `pocketCells`. A body no
    angle cut clips keeps the box path byte-for-byte (`body.box`). Joinery and Repair stay box-based and accept
    every kind, refusing only an angle cut running into a joint (inv 41). Generate and Refine read and write every kind in
    WORLD words — `tapers` (`taperWorld.ts`, through `taperCut`) and `miters`/`bevels`/`chamfers` (`angleWorld.ts`, through
    `miterCut`/`bevelCut`/`chamferCut`) — recognised STRUCTURALLY (`isStandardTaper`, `worldAngles`); Refine refuses, before
    any call, a cut it cannot describe or the converter would reject on the re-encoded part (`'taper-form'`, `'angle-form'`),
    and keeps untouched angles exactly through the exact-angle map (`angleRatiosOf`: degree value → slope, and each cut's own
    stored depth by degree value AND run, fu 877 F2, so a second cut at one angle over another run is not re-stored an ulp off). **The design schema defines the part,
    the direction and `vec3` ONCE in `$defs`; the four angle kinds share ONE item shape (`angles`); curves (`arch`, `bow`, `corner`) are kinds of the `angles`
    item. A new design-form feature joins an existing item shape where it can — each new SHAPE costs grammar (fu 322).** (`vec3` since AI-bands: the inline form
    with the `bands` item was refused; the hole, band and profile items added no other `$def`.) The API refuses a schema whose
    compiled grammar grows too large (measured 2026-10-14: the inline form with the three angle arrays was refused; 2026-10-23:
    the cost is the number of distinct object SHAPES, not characters — the four angle arrays plus `profiles` were refused at
    3,452 chars, one merged `angles` array plus `profiles` compiled at 2,805, AI-profiles spec R1). **The wire form is not the
    internal form** (AI-profiles spec R2, R6.4): the model reads and writes `angles` (`WorldAngle`: `kind`, `dirs`, `toward`,
    `values`); `parseDesign` splits it by kind, in array order, into the TS-only `tapers` / `miters` / `bevels` / `chamfers` every
    converter, the exact-angle map, `diffDesigns` and `turnCandidates` read, and `toWireDesign` (generated.ts, the ONE
    serialiser, for `refineMessage` and the estimate) merges them back — tapers, miters, bevels, chamfers, each in its own order,
    a chamfer's ignored `toward` written as `dirs[0]` — so an echo round-trips. A wrong count of `dirs` or `values` for its kind is
    recorded at parse in the TS-only `angleFaults` and rejects the PART in `convertPart` (reason `'taper'` when any taper entry
    faulted, else `'angle'`; e.g. `has a miter with 2 directions; a miter takes 1`) — a chamfer without two faces, once a
    whole-response refusal, now rejects only its part. **Curves join the `angles` item** (AI-curves spec §3.1–§3.2, fu 363):
    three enum values on the existing shape, no new shape and no new `$def` (`ANGLE_KINDS`; `ANGLE_COUNTS` arch 2 dirs / 3 values,
    bow 2 / 1, corner 2 / 1). `parseDesign` splits them, in array order, into the TS-only `GeneratedPart.curves` (`WorldCurve`:
    `kind`, `dirs`, `values`; `toward` ignored; `[]` when none), which `curveWorld.ts` converts (inv 53); `toWireDesign` writes them
    after the chamfers, `toward` as `dirs[0]`. A wrong count rejects the part with reason `'curve'` (`isCurveFault`: the text starts
    `has an arch ` / `has a bow ` / `has a corner `); the reason order is a taper fault, then a curve fault, then `'angle'`. Its live
    compile is recorded in fu 322. `contactSolids` is the second, narrower reader of angle cuts and of curves (inv 38): box-valued,
    never over-claiming wood.
    `boardBodies` is the ONE place curves become bodies too, and bodies stay CONVEX: each curve's waste
    is CLIPPED by its chords' half-planes when the kept wood is convex (`curvePlan`: every arc bows into the waste, every
    straight side lies on the face boundary, AND the arcs form ONE run with the wood convex at every off-boundary vertex and
    arc–arc join — the
    strengthened P6; without that guard two arcs meeting in a reflex wood corner lost real wood), else SPLIT along the
    waste's ear-clipped convex pieces, merged across diagonals while convex (`convexPieces`, fu 368); a body that shares no volume with a piece stays whole
    (`subtractPieces`, `DISJOINT_VOLUME` — a plane test alone missed 18 of 274 empty pairs), and a split waste's diagonals are peeled
    LAST (`splitPieces`: a diagonal's extension otherwise cuts wood the waste never reaches). Both give the
    same wood (volume and containment, pinned). A chord face carries `curve: <id>`. A body no curve touches is unchanged.
    A STOPPED profile's waste is its band between the stops plus, beyond each stop, `runoutPieces` (`runout.ts`, THE run-out
    geometry: the section revolved about the bit's axis `BEARING` 1/4" outside the edge, in INSCRIBED sectors so the run-out meets
    the band at the station with no step), subtracted as convex pieces; faces carry `runout: 'lo'|'hi'` and `profileEdge`.
    **A SWEPT profile's kept wood is BUILT, never its waste subtracted** (`sweep.ts`, b1, Q3; subtracting cost 2–9× the budget): the
    path's truncated straight skeleton to the reach (a swallowed chord collapses, its neighbours rejoin) × the kept section's convex
    pieces as bands, plus the rest of the outline in convex pieces, full thickness; together they tile outline × thickness. The FIRST
    swept profile starts from the part's CURVE-FREE cells (cuts and angle cuts applied) and the through-thickness curves are NOT
    applied again (the outline carries them; starting after them made an arch's 16 slices 160 bodies); a cell no piece reaches is
    DROPPED, a body inside one piece keeps its object. Each further swept profile intersects the bodies it meets, then every other
    curve as today, then a B1 station's run-out (`sweptRunouts`, a2's `runoutPieces`). A wall at the reach (a bead's quirk) is held
    inside the band by `WALL_MARGIN` 1/64" (its own tagged face, not a rest slab). A faulted swept profile builds nothing
    (`builtSwept`) and is neither air nor a hole fault. Tags: a vertical plane on an outline chord carries `curve: <id>`; a section
    face `profileEdge` and `sweep: <segment>`.
    **A b2 stop's run-out is built in its station's MODEL-chord frame** (`stopRunoutPieces`: a2's inscribed sectors about
    `stopAxis`, `BEARING` outside along −N, Q12 — the band is built on chords, so the true arc's tangent would step at the station),
    subtracted after B1's run-outs. A stop NEVER clips the band (the skeleton's stop ray ends it in the stop plane), and a B1 station
    clips only its own END of it (from that end to the first face wholly kept): a whole-band clip deleted a wrapping run's own
    band where it re-entered the half-plane (deployed b1 byte-identical on 450 End to end parts). Where an open run's two ends come
    within reach round one corner, the overlap takes BOTH chords' kept sections — the router cuts both passes, so the wood is their
    INTERSECTION (`SweptPlan.bands`, `restMore`; not a fault).
    **A ROUND TENON's waste is built through the same path** (round tenons spec §7, inv 58), so `boardBodies` stays the ONE place and
    bodies stay convex: `geometryBoard` appends each BUILT tenon's two VIEW curves (`tenonViewCurves`: the section minus the tenon's
    disc, as two overlapping outlines each missing one quadrant, every arc minor, so the round side is one inscribed polygon whose
    every vertex is some outline's SMOOTH vertex — no seam line, inv 16; ids `tenon/<id>/a|b`, which no loaded id can equal, since
    `takeId` re-mints a `/`) after everything else, with a SQUARE span (`CurveSpan.square`, `squareSpan`): a plain wall at the
    shoulder, no run-out, the end side open so the end's miter (applied first) clips the tip. Every reader of a span that would apply
    a profile's run-out (`stoppedPieces`, `curvedEdges`' stopped map, `stockProbe`, `intoCurve`, `throughExtent`) asks `squareSpan`
    first. VIEW-ONLY: never stored or validated; a faulted tenon builds nothing (`builtTenons`, memoised per board object, frozen).
    `shapedFeatures` reads `profileView`, never `geometryBoard`, so a tenon is never a feature of itself. A tenon's view curves are
    not curves to the user: the cut list's curve signature, bench lines, feature keys, drawing tags, the diagram's curve layers and
    snap points all skip `squareSpan` curves; the tenon draws and keys itself (inv 58).
    **A DOVETAIL's waste is built through the same path** (dovetails spec §3.5, Spec difference 1, inv 62): `geometryBoard` appends
    each BUILT dovetail's square-span VIEW curves (`dovetailViewCurves`: one straight-sided outline per socket, a tails part's
    through the thickness, a pins part's through its run dimension with one square stop at the baseline; ids
    `dovetail/<id>/<k>`; a lipped pins part adds its end rabbet `dovetail/<id>/rabbet` and J rabbets `dovetail/<id>/rabbet-<min|max>`,
    schema 34) AFTER the round tenons' — the JOINT views (`jointViews`; `profileView` returns the view without them, so
    judging a joint never reads its own waste). The rules above for a tenon's view curves hold for a dovetail's word for word
    (VIEW-ONLY, `squareSpan` first, never a curve to the user, `builtDovetails` memoised and frozen); a dovetail draws its own
    edges (straight outlines: every vertex sharp, so the edges are drawn and no segment is curve-tagged) and offers its own snap
    corners (`dovetailCorners`, inv 16). A dovetail-free part's geometry view is unchanged.
    **A COMPOUND miter is one plane through the same path** (square-set legs spec §4, inv 59): `keptHalfSpace` adds the across term
    (`n[through] = −rise · sign(across.from)`, the offset less `rise · (ct − T/2)`, normalised by `hypot(1, k, rise)`; the
    single-slope path is textually unchanged), so bodies stay convex and every plane reader — bodies, `stockProbe`, snapping's
    `onSlope`, hole faults, drawing tags, the diagram's polygons — follows. `depthAt` stays the single-slope line on the centre;
    `depthAtCross` is the full depth and `deepestCorner` (all four section corners, either sign of a code-built `rise`) the
    greatest, read by `angleCutRemovesNothing`, `overruns` and `deepestDepth`, so a compound cut biting at one across corner only
    removes stock and is listed; `touchedRegion` reads its deepest cross line (the points shifted by |rise|·T/2, the through
    dimension still full). A single-slope cut takes every old expression unchanged (`compoundCut.test.ts` pins 12 such cases
    against literals captured before any reader changed). Generate and Refine have no word for it: `worldAngles` returns null
    for a part with any `across` cut and `angleRatiosOf` skips one (ruling T6b), and such a part is kept exactly (inv 56).

    **A RECTANGULAR TENON is BUILT in `buildBodies`' own LAST step** (apron tenons spec §3.2, inv 67), not through `geometryBoard`'s
    view curves (an oblique shoulder cannot be extruded through a dimension). For each BUILT tenon (`builtRectTenons`, judged on
    `profileView`) every body is split by the shoulder plane: `clip(B, shoulder)` kept whole, and `clip(B, ¬shoulder)` intersected
    with the tenon's four section half-spaces (`tenonHalfSpaces`); every new face is tagged `rtenon: id` (`BodyFace.rtenon`, which
    `clip` copies onto its caps). The tenon lies INSIDE the stored length, so every piece stays convex and the stock box stays the
    outer limit; a body the shoulder plane does not cut keeps its object and its `box`; a part with no key never enters the step
    (`clipAll` is not used: it hard-codes a `curve` tag). A FAULTED tenon builds nothing: the part reads as plain stock to its end.
    `geometryKey` appends `|rt:<id>:<values>` for BUILT tenons only (a faulted one shares its plain twin's key and cache entry);
    `edgesOf` routes a part with a built tenon to the bodies path, away from `pocketEdges`; `drawsAsBox` is false for every body of one
    (inv 50). **A MORTISE is NOT in the bodies** (inv 50).
49. **A custom material's KIND is in its id** (`m-s-…` solid, `m-v-…` veneered sheet, `m-p-…` plain sheet), so
    `isSheetGood`, `grainFamily`, `hasGrain` and shop validation read it off the id with no catalog; a stored `kind` that
    disagrees with its id drops the entry, and nothing may change a stored material's kind (only an UNSAVED new dialog row
    has a kind select). Label, colour, sheet size and DENSITY (weight, schema 28: lb/ft³, fixed on a built-in, optional on a custom material — a
    malformed stored density drops the FIELD, never the material, so no part turns pine) come only from a `MaterialCatalog` (`catalogOf(doc)`) — no global
    registry: a background Refine or joinery run reads its own document's. **A document carries exactly the custom
    materials its parts, shapes and band types use** (a solid band type's material is kept, inv 54): `pruneMaterials` runs at the end of the load and inside `edit()` (same object
    when nothing goes, inv 4); a part change that adopts a library material does it in the SAME edit
    (`updateBoards(…, adopt)`, `applyMaterials`). Every path that makes a project from another carries them; Refine's
    converter gets them BEFORE `migrateDocument` (`designToDocument(…, { materials })`), or they become pine. Generate's
    schema stays byte-identical (built-in catalog, fixture-pinned); Refine's adds the project's ids (fu 322: a per-project
    grammar, compiled live 2026-10-14). The library and prices are browser state: undo reverts a project's copy only.
    **`materialUses` counts a miter slot's spline `material`** (through splines, schema 40): a part's own slots, a definition's boards' and a
    shape's (the slots are SHARED, inv 45), so a custom spline material is carried and never pruned while a slot names it, and a slot
    naming an unknown id drops the key on load (judged as a part's material is). **It counts a miter key's `material` the same way**
    (keyed miters, schema 41, inv 69: a part's own kerfs, a definition's boards' and a shape's), so a key-only material is carried and
    bought. **It counts a mortise's picked loose-tenon `material` the same way** (fu 900, schema 47, inv 71: a part's own mortises, a
    definition's boards' and a shape's), so a tenon-only material is carried, bought and never pruned while a mortise names it.
    **Nominal names** (chunk 2) show only for a material whose catalog entry is `nominal` (pine; a custom solid with the
    switch), only on an EXACT section match, the section being the thickness and the extent ACROSS the grain, read off the footprint Buying uses (`grainFootprint`: the width, or the LENGTH when the grain runs across; end grain, which Buying does not price, has none; code review R12, decision D13) (in a METRIC project: both sides read the same whole mm, fu 354 — a 38 × 89 mm part is a
    2×4; Buying and sheet nesting likewise fit a metric part when it READS no more than the stock at whole mm — `fitsStock`, one
    rounding with the fields (`mmTicks`); shelves stay exact, inv 23), and on a cut-list row only when EVERY board on it is that section; drawings
    keep actual dimensions. The switch never touches a stored material's prices. **A project's prices (fu 265, schema 79) follow its materials**: `pruneMaterials` drops a dropped custom material's `prices` entry with it (a built-in's price is kept, used or not), and every path that carries the materials carries the prices (`projectPrices.ts` is their ONE home; `buildPurchase`'s `projectShop` the ONE place they enter Buying). A SIZED price (fu 1136 (a), schema 81) is a solid's price per board of one stock size, keyed by the size as the stock table reads it (`sameSize`, 1/64"), never by a browser's stock id; `projectShop` writes it into every stock entry of that size, so the packer and every price reader take it as the browser's. **GLASS (fu 1232 (b), schema 93)**: the built-in `glass`, known only by `isGlass` (`types.ts`): `sheet-plain` in kind (never strips, pegs, plugs or edging) with NO `sheet`, so it is never nested: bought cut to size by the square foot (`MaterialBuying` `area`). See-through in the viewport only (`BoardMesh`). Never a spline, key, loose tenon or wedge (`woodIds`), never joined by joinery (`findSites`); Generate's schema never lists it, Refine's only when the project has some (`hasGlass`, fu 322).

50. **`holes.ts` is the ONE place holes become geometry (`holeInstances`, through `boardHoles` and `partGeometry`'s
    frozen `holes`); `boardBodies` stays hole-free and convex**, so every `Body` reader (`clip`, `clipConvex`, `bodyEdges`,
    occluders, contact) keeps its convexity assumption. **`holeFaults` is the ONE strict-rule decider** (`breaks-out`,
    `off-flat` — zero skin at a cut's floor counts —, `meets-hole`, `too-deep`, and since schema 23 `too-shallow`; exact closed
    forms, tangent passes): an add
    is refused on any fault, an edit only when it ADDS a (hole, kind) fault the stored row lacks (so a row a resize faulted
    can be edited back), decided before any mutation; a fault a later edit causes is KEPT, noted, drawn approximately,
    never clamped or trimmed. Fault words have one home (`holeFaultText`; `distinctFaults` counts too-deep and too-shallow once, `faultKey` keys both per
    row). **Generate
    and Refine AUTHOR holes through `holeWorld.ts`, the ONE converter** (AI-holes, spec 2026-10-23): the design carries a `holes` array in WORLD words (`WorldHoleRow`: `face`, `diameter`, `depth`, `through`, `offset` (a vec3 from the part's `at`, the first centre, on the face plane), `toward`, `count`, `pitch`, `bottom` (`flat` | `twist` | `brad`, fu 1081, in place of fu 1078's boolean `point`: the STORED field both ways, `twist` ↔ `true`, `brad` ↔ `'brad'`, `flat` ↔ no key; its use stays `pointHonoured`'s)), and `holeRowsFor` turns them into stored `HoleRow`s. Its shape faults (the loader's own drop rules plus the 1/32 plane rule) reject the part with reason `'hole'`; a STRICT fault (`holeFaults`) from the model is KEPT and flagged (`holeDesignFaults`, in its own module, `'hole-fault'` violations; the message names the row's first centre, `problemKey` includes that message, and `collapseViolations` groups hole-faults by message minus the part-name prefix), never rejected and never clamped. Values snap to the nearer of 1/64 in and whole mm (`holeSnap`), applied to the STORED numbers (final review I1): the row's end and side are chosen from the model's raw numbers (a reversal in raw numbers), then the station (from the measured end), inset (from the measured side), depth, pitch and diameter are put on the grid — never the world offsets, or a row 37 mm from a part's far side stores an off-grid inset and metric mirrored sides never link. A value in the exact set is kept, and so is a distance whose world-offset source is in it, except that a COMPUTED distance within 1e-9 of its grid value takes the grid value (float drift such as `D − (D − 37 mm)`). Every stored number is then checked finite and within `MAX_MAGNITUDE` (geometry.ts; final review I2): a huge finite input would otherwise snap to Infinity and the loader would drop the row unseen; a failure rejects the part, reason `'hole'`. A canonical row is stored `alongFrom: 'min'` (or `'max'` when a loader-legal row cannot be expressed from min) and the across side is the nearer one, falling back to the far side, so every loader-kept row round-trips. **Untouched rows come back EXACTLY**: Refine reads each part's rows with `worldHoles`, and `PartCarry.originalHoles` (in the carried frame) feeds the exact-row swap, which restores the original stored row when `sameHoles` (centres compared as a SET; blind to the point) says the model changed nothing — only in a kept frame (inv 56) — with the MODEL's point applied (`withPoint`, fu 1078, the user's ruling; either bit, fu 1081: a point-only change keeps the row's id, links and order). When EVERY returned row is restored and the counts agree, the ORIGINAL stored order is kept (final review M3: Plans letters and the Holes panel follow `b.holes`' order); otherwise the rows are sorted canonically. Refine no longer carries holes as an opaque feature (inv 56); joinery rules out only the joint kinds whose zone a hole enters (inv 41); Repair accepts holed projects; `turnCandidates` re-stores a holed part per turn (inv 56).
    A part with no holes keeps its geometry byte-for-byte (the `BoxGeometry` path included; a part with no
    holes AND no curves (profiles count, through `geometryBoard`) — `drawsAsBox` is the ONE routing decision, `bodyMeshIdentity.test.ts` pins holed uncurved parts to
    master's bytes). `holeFaults`' `breaks-out` includes a hole meeting a curve's waste (`intoCurve`;
    touching is meeting; `holeInStock` counts it), keyed apart from an edge's (`faultKey` `:edge` / `:curve:<id>`, and
    `distinctFaults` on the SAME key, or a hole past an edge and in a curve could never be edited back). **A curved part's
    mesh is WATERTIGHT**: every body through `bodyMesh`, vertices welded (`CONFORM_EPS`), every part vertex strictly inside
    a face's edge inserted (the candidate's own object, never a projection), faces fanned from their CENTROID (a vertex-0
    fan's zero-area triangles are dropped and reopen the crack); a split curve's T-junctions otherwise show as pinholes in
    the shadow and on the cap. `curvesWatertight.test.ts` pins it (exact Float32 keys, every directed edge matched, the
    holes' mesh included) — stopped profiles' run-outs too (bead, thumbnail each facing, a bore beside a run-out), shaded smooth by
    `runoutNormals`, memoised on `partGeometry`'s FROZEN bodies (rebuilt per `bodyMesh` call, it failed the perf guard in a full run;
    `runoutMemo.test.ts` pins mesh and edge hashes), with a stopped ogee in `curvesPerf`. A SWEPT profile's mesh is watertight too
    (every b1 case, a hinge cup and two loops on one part included; its cap has no interior crack), shaded by `sweptNormals` — the
    true swept surface's, memoised per (view, profile), per face (a ~0.005 rad step at a tangent point, accepted); a B1 run-out cap
    takes the cutter's. Its rebuild guards (`curvesPerf`, MINIMUM of 9): the apron, notch and 1/2" roundover loop at 40 ms;
    the 2" roundover loop, thumbnail loop and B1 front back at 40 after chunk c1; after chunk c2 the bead loop 51, cove 48, ogee 61, two-side cove 48 and
    two loops 51 ms (never raised) — the worst of four minimums (alone twice, full twice) + 25%, lowered only, fu 393/394. Since fu 1015 (b)
    `curvesPerf`'s `minOf9` REPEATS a round whose minimum is over its bound, at most 3 rounds, keeping the LOWEST minimum (a contended
    moment under full-suite load; a real regression is over the bound in every round); the bounds are unchanged. **A shaped part is ONE geometry (`partMesh`),
    never memoised on the bodies (they are shared across poses and ids). An exact twin seam draws nothing without `minusCover` (`faceCover`), judged by area, grain and normals against the reference route (`twinSkip.test.ts`).** b2's
    STOPS are watertight too (every b2 fixture, the station runs, the 36 `cornerGap` rows and the 14 overlap cases, a bore beside a
    run-out; caps uncracked), shaded by `stopRunoutNormals` (the revolved normal, memoised on the frozen bodies as a2's), except a
    vertex ON the stop plane, which takes the band's normal (`sweptNormals`: the junction override, so band and run-out agree at
    1e-6); stop rows at 40 (chunk c1; the notch 60 before), the two-side cove 48 (chunk c2), `wrapFour` 40 ms (chunk c1, fu 394). **`sweptIdentity.test.ts` pins swept parts' bodies, edges, smooth joins, meshes, holes and caps byte for byte (54 fixtures, two lengths): a speed change keeps it green.** **A curved part's holed plane is drawn as ONE region** (fu 369: a split curve cuts the broad face
    into strips, so a mouth straddles them): every plane a CLEAN hole opens into is the union of its faces (`unionLoops`,
    chained), triangulated with the rings as holes — the wall's own ring vertices — and each triangle conformed; a plane a
    faulted hole reaches, or whose rings overlap, keeps the per-face `faceTriangles` path (residue, drawn approximately). A
    tilted bore's ring is judged on a conservative disc (`ringDisc`: the ellipse's centre on the plane, radius `r·|bit|`), so a
    clean tilted bore near a loop edge can take the per-face path too (accepted; an exact ellipse test is fu 451). **Rebuild performance —
    a resize drag rebuilds a holed part every frame; these break silently:** per-hole prisms and rings are memoised by
    the deep-frozen `Hole`'s IDENTITY (a WeakMap; an unfrozen hole computes fresh — never memoise one that can change);
    seam faces (what a coplanar, opposite-facing face of another body covers) are subtracted ONLY in holed bodies (and in EVERY body of a curved part, box cells included); a
    CLEAN hole's (`holeInStock`: no breaks-out — a curve's waste included —, off-flat, too-deep or too-shallow) wall and bottom are emitted UNCLIPPED, a faulted
    hole's clipped to the bodies; all of a part's holes are ONE geometry, one mesh (`holesMesh`), never a mesh per hole.
    `viewport/holesPerf.test.ts` guards it (≤40 ms per healthy case, ≤100 ms faulted, the MINIMUM of 9 runs — load only
    inflates a run; still wall-clock, fu 340). **On the Plans sheet** a rim is a `DRAWING_HOLE_SEGMENTS` (96)-gon (the viewport keeps
    `HOLE_SEGMENTS`, 48), except a rim whose plane is EDGE-ON to the view, which is ONE segment across its diameter — 96
    chords folded onto one line restart the dash and draw a hidden rim solid (chunk 2 R2). For a part with no holes `drawView` and
    `buildDiagrams` are byte-for-byte unchanged; its SVG path differs only by chaining (chunk 2 R2: within one part) — do not undo the chaining to
    "restore" it.
    **A bore may ENTER THROUGH AN END CUT'S FACE (aprons spec §3.4, inv 66; NO schema change): `cutEntry` (`holeFaults.ts`) is the ONE
    recogniser of that shape**, read off the stored row and cut, never a flag. Non-null exactly when the hole is SQUARE, headless and
    blind on the `length` face, its row is a SINGLE-HOLE row on the board (Amended (build): a row's holes share one stored depth but not
    one waste run), its end's END MITER (`endCuts`, the cut a tilted bore enters through) has its removed side reached (`squareReaches`;
    Amended fu 828, 2026-12-10: it was "exactly ONE angle cut's removed side is reached", which refused entry to a bore beside a bevel,
    chamfer or taper; every OTHER angle cut is now judged by off-flat over the bore's WOOD piece, `squareEntryOffFlat`, exact, so a
    taper reached only in the air run is no fault and one reached in the wood still is; an end with NO single end miter, `endMiterOf`
    null (chamfers beside the miter do not count, fu 1207 (a)), keeps the old count, so every bore that entered before still enters), that cut is an end miter at the bore's own end (`kind 'miter'`, `face 'length'`, `from` the bore's), and EVERY generator
    line crosses its plane strictly inside `(0, depth)` (closed form over the mouth disc, `HOLE_EPS` either side). A tilted bore, a row
    of several, a partial crossing and every bore off-flat today stay `off-flat` (a hand-made bore of exactly this shape kept with an
    `off-flat` note now reads clean: accepted, pinned; and since fu 828 a square bore beside a TAPER its wood clears, off-flat before
    because the taper's waste reached its air run, reads clean too: accepted, pinned in `holeFaults.tiltedEntry.test.ts`). For such a bore: `run` is the axial distance from the stored mouth (the stock end)
    to where the axis crosses the plane; `offFlat` skips that one cut (its run is air, `skip`); the stored `depth` is the run plus the
    in-wood depth, and every other fault is judged on the wood as for any bore; `holeInStock` is FALSE for it (its stored mouth lies in
    the waste, so the mesh takes the clipped path and no wall is drawn in air). **Every reader of a hole's mouth starts it on the cut
    plane:** `cutMouthT` (the axial offset, 0 for every other hole: snap points, the dowel joint's mouth), `slideToCut` (a ring point
    slid along the axis onto the plane), `cutHoleRims` (the viewport's rim lines), the drawings' hole pass (`cutMouthLines`: the slid
    ellipse, ONE segment when edge-on), the part diagram's side view (the bore starts on the cut plane). **Its bench line and Plans key
    print the depth FROM THE CUT FACE** (`entryInWood`, then `holeSizeText`'s `… deep from the end cut`, the ONE home of a hole's size
    text); every other hole's text is byte for byte as before.
    **A TILTED bore may enter too (dowelled miters, fu 680; NO schema change; spec `2026-11-04-sloyd-dowelled-miters-design.md` and its
    *Amended (build)* block).** `cutEntry`'s tilted branch (`tiltedEntryOf`) is a recogniser of its own shape; the square branch above is
    untouched and byte for byte as before (`cutEntrySquare.snapshot.json`; Add apron's bores are pinned by it). For a headless, blind,
    single-hole tilted bore on the `length` face it names the ENTERED cut first: the end miter at the bore's own end (`endMiterOf`, fu 1207 (a), read once
    in `stockChecks`; at most one), and NO other plane is a reason to refuse entry (a tilted bore's stored mouth often overhangs into air
    past an edge, where a chamfer or bevel would be "reached" by the air run alone; the fault rules judge every other plane on the wood).
    It enters when `n·bit > HOLE_EPS` (`bit` unnormalised, its face component ±1, so a parameter along it is AXIAL) and every generator
    crosses strictly inside `(HOLE_EPS, reach − HOLE_EPS)`: the axis at `run = −f0/(n·bit)`, a generator offset `w` at
    `run − n·w/(n·bit)`, so the disc spans `run ± r·‖n − (n·b̂)·b̂‖/(n·bit)` (the NORM form, never `r·√(1 − (n·b̂)²)`: a dowel square to its
    miter face has `n·b̂` = 0.9999999999999999 in floats and the root form's spread is above `HOLE_EPS`). **The stored mouth may lie OFF the
    stock face** (the axis back-projected through the miter's waste to the end plane: on a 45° frame miter a centred dowel lands on the
    end face's edge, one past the centre beyond it); the row keeps its stored form with `station` and `inset` ≥ 0 (the loader drops a negative
    one), and **no rule may read the stored mouth as wood.** **Every fault rule and every reader judges a tilted entering bore on its WOOD
    PIECE `P`** (`woodPiece`): the cylinder from the plane's crossing curve `E` (an ellipse; the cylinder cut by the miter's plane) to the
    bottom disc `D`; a linear function's extreme over `P` is over `E ∪ D` (convexity). `E`'s half-extent along `g` is
    `r·|h − (h·b̂)·b̂|` with `h = g − n·(g·b̂)/(n·b̂)`, exact. `breaks-out`: `P`'s box inside the stock on all three axes, tangent allowed
    (exact). `off-flat`: the entered cut skipped, every other angle cut's plane by the minimum over `E ∪ D` (exact), a rectangular cut by
    `P`'s box touching its region (CONSERVATIVE, as `tiltedOffFlat`); `into-curve` and the swept-profile test on `P`'s box
    (CONSERVATIVE); `too-deep` unchanged (the bottom disc); `too-shallow` not judged (the entry face is the miter, and the strict
    crossing condition is its analogue). `meets-hole` reads the capsule of `P` (axial `run − spread` to the far end; CONSERVATIVE). The
    slot, kerf and mortise deciders (`boreHull`, `boreMeetsMortise`) still read the whole bore from its STORED mouth: the air run can
    only over-report (CONSERVATIVE, accepted, fu 826). `holeInStock` stays false for every entering bore. Readers: `slideToCut` slides along
    the BIT (`q = p + s·bit`, `s = −(n·p + d)/(n·bit)`); rims (`cutHoleRims`), the drawings' hole pass and the part diagram draw the
    mouth ring slid onto the plane and walls from the plane, nothing in the waste (inv 16); `snapPoints` puts the mouth centre at
    `c + run·bit`; `cutMouthT` and the dowel joint's `dowelMouth` read `run` axially; the bench line prints the depth from the miter face
    along the bit, `(reach − run)·‖bit‖` (`entryWoodDepth`, the ONE formula, which Add apron's square bores also read, their result
    unchanged), and its POSITION on the miter face (`miterFacePlace` in `holeText.ts`, the ONE computation: from the long point along the
    slope, from the row's named side across it — never the stored mouth, the user's ruling DM-R9); a bore SQUARE to its miter face reads
    `… deep, bored square to the miter face at the length <end> end, <x> from the long point and <y> from the <dim> <side> side` (copy
    review fu 824). `hasEnteringBore` is the ONE test that an end already has one. A project with no tilted bore entering an end miter is
    byte for byte as before in every reader; the ONE ruled change: a stored tilted, single, blind, headless bore on the `length` face
    that enters by these conditions was faulted `off-flat` before and is now an entering bore (pinned).
    **A row may TILT (angled holes, schema 23; spec `2026-10-24-sloyd-angled-holes-design.md` and its *Amended (build)* block).**
    `HoleRow.tiltAlong` / `tiltAcross` are the bit's travel per inch of axial travel (along the face's normal), relative to the
    row's own flags (positive toward the far end from `alongFrom`, the far side from `acrossFrom`), stored only when non-zero,
    inside ONE bound (`withinTiltBound`: each |slope| ≤ 1 and the resultant ≤ 1, 45°, with lean.ts' `withinBound` allowance — `≤ 1 + 1e-9` on each
    and on the resultant, one rule for both bounds, so a 45° leg's socket survives a reload (final review F1); the loader drops a row past it and
    the store refuses with `HOLE_TILT_PAST_BOUND`). **`holeTilt.ts` is the ONE home of tilt math** (`bitVector`, `isTilted`,
    `tiltDegrees`, `tiltResultantDeg`, `tiltSightlineDeg`, `withinTiltBound`, `retilt`, `acrossOf`): degrees exist only in display
    and typed input; its two degree conversions restate `lean.ts`' (an import would cycle) and a test pins them equal. A `Hole`
    carries `bit` (`bitVector`, unnormalised: its face-axis component exactly ±1, so a square hole's is the face axis) and `reach`
    (the AXIAL length); a blind tilted row's `depth` is measured ALONG THE BIT. `retilt` is the edit rule: a changed `face` is a
    new bore (no tilt); a `from` flip on the same face reverses the bit, so both lateral slopes are negated (the bore keeps its
    angle through the wood; a zero stays absent, never -0; final review F2); any other flag or `along` change keeps the bit's
    board-local direction; a typed tilt is written directly. `HOLE_FIELDS`' values (`holeRowValues`) append each PRESENT tilt key's NAME then its value, so a square row's
    values are unchanged and a square row never equals a tilted one. **Every square row takes the code paths it always did**
    (`tiltedHole` gates each tilted branch; `holesSquare.snapshot.json`, captured before the change, pins square geometry).
    **A tilted row's faults are EXACT or CONSERVATIVE — they may over-report, never under-report**: the clean, UNCLIPPED mesh
    path trusts `holeInStock`, so an under-report draws a wall through air. The mouth and exit `off-flat` test reads the ring's
    true reach (`n·c − r·|n − dir(n·m)e_a|`), and `meets-hole`'s pair capsule (`capsuleOf`) runs `r·tanθ` past a face-flat end (the mouth's uphill tip).
    **`too-shallow`**: a blind tilted bore whose bottom disc reaches back to the entry face (`depth ≤ r·tanθ + HOLE_EPS`, depth
    along the bit; touching is the fault) — refused when an add or edit ADDS it, KEPT and noted when a later edit causes it, as
    every fault. A tilted ring lies on the face-parallel plane (an ellipse); its mesh is WATERTIGHT (`curvesWatertight.test.ts`
    holds tilted cases), and `holesPerf.test.ts` guards a seat of four tilted sockets under the same budgets. Drawings, part diagrams (a tilted mouth's ellipse a `<path>` of `TILT_ELLIPSE_POINTS`
    points in user units, its band slanted; a square hole's `<ellipse>` byte for byte as before), snap points (the exit centre `reach` along the bit), callouts
    and the bench line (`holeText.ts`: the angle off square and its sightline from the `along` dimension, or the end or side a
    one-plane tilt leans toward; a blind one ends `, depth measured along the bit`) all read the bit.
    **Bore leg sockets** (`legSockets.ts`, the ONE decider, pure; the store's `boreLegSockets(seatId, diameter)`): on an UNLEANED
    part with leaning parts standing under it (`legsUnder`: a leg's level top within `TOUCH` of the seat's down face, overlap
    above `REST_AREA`), one count-1 THROUGH row per leg on the leg's leaned axis, entering from the top (`socketRow`); every
    copy of the seat plans its own legs and the copies must agree (lowered stored rows as a multiset, flag-free, 1e-9; else
    `socketsDisagree`); a diameter at or above a leg's smaller section refuses (`socketTooWide`); a faulted socket is left out
    and named (`socketFaulted`; one past `withinTiltBound`, which the loader would drop, `socketTooSteep`, final review F1), the
    rest bored, refused only when none can be;
    a TILTED count-1 THROUGH row entering from the seat's top (`isSocketOf`'s entry: only a row `socketRow` could have written;
    final review M4) whose axis line passes through a leg top in the `TOUCH` band is that leg's stale socket
    (`staleSocketOf`, noted `socketStale` and replaced on the next press; a square row is never one); a matched leg whose socket
    has the pressed diameter (1e-9) is left alone, and one of ANOTHER diameter is re-bored at it IN PLACE (fu 453: `{ ...row,
    diameter }`, the id, flags and every other field kept), judged as a new socket is (`socketTooWide`, its faults); a re-bore that
    faults is named and keeps the old socket, which the leg still has. The Holes section's `Socket diameter` starts at the bored
    sockets' shared diameter (`boredDiameter`, else 1"), so a field reset on remount re-bores nothing.
    **Round tenons (schema 24, inv 58) extend Bore leg sockets.** `partAxis(b)` (`legSockets.ts`) is ANY part's world axis — the
    length's centre line through its placement and lean, `min` → `max`; a leaning part's is exactly the numbers `legAxis` always used,
    so socket rows are unchanged — and `legAxis` is `partAxis` pointing up, for a leaning part only. **`boreAlongAxis(holder, row,
    axis)` is the ONE coaxial test** (the bore's mouth centre on the line and its bit parallel to it, either way, both to 1e-9;
    through or blind, any face): `isSocketOf` adds its own narrower rule on it (a count-1 through bore from the seat's top) and the
    tenon joint's `seatedIn` adds its own (inv 58), so the two cannot drift. `boreEnds` is exported for the joint. **A tenoned leg
    also stands under the seat** (spec §6.3 as amended by ruling T9a): `legsUnder(world, seat)` finds a leaning part whose
    levelled top rests on a down face as before, OR whose top (`max`) end carries a tenon whose CENTRE SEGMENT — shoulder centre to tip
    centre, in the world — meets the seat's stock over one of its down-facing level faces (between that face and an up face above it,
    inclusive to `TOUCH`) with its axis meeting that down face's plane inside its outline (`tenonInSeat`), AND whose ends are level
    for the lean it has (`levelForLean(w)`, in `legsUnder` only: each recognised level cut's face level in the world to LEVEL_EPS;
    UNITS-FREE, fu 463). **`tenonInSeat` is the ONE predicate `legsUnder` and `staleSocketOf` share**
    (`staleSocketOf`'s callers have already found the leg, so it adds no level test; without the shared predicate a lowered seat's
    re-fit bored a second socket beside each old one and refused). A seat RAISED clear of the tips is not found, as an untenoned
    leg's is not. Being found grants no support (support is the joint's, inv 39 (d)). A units switch never loses a leg (fu 463,
    overturning ruling T9d: the test was `isLevelled`, which re-plans on the project's grid, so an imperial-levelled leg read
    unlevelled in metric; inv 52). `isLevelled` ("Level the ends would change nothing") stays the store's no-op guard only; the
    Lean section's stale note reads `levelledOnFloor` (`isLevelled` without the grid: the top cut present, `levelForLean`, and the
    foot's level face at world y 0 within 1e-9), so a resize or move that lifts the foot still shows it (a part whose mitered ends all lie on
    other parts' faces is left out, `miteredEndsOnFaces`, fu 1209 (b)). **Tenon the legs** (`socketPlan(doc, seatId, diameter,
    tenonLegs)`, the store's `boreLegSockets(seatId, diameter, tenonLegs?)`, the Holes panel's checkbox `Tenon the legs (replaces
    their top tenons)`, on by default): every leg that HAS its socket after the plan (bored now, or already bored) gets its TOP tenon
    fitted in the same `mapWorld` edit and undo entry (`fitTop` / `legTenonPlan`): the top through `levelPlan(leg, units, { topAt:
    the seat's top face })` (it SETS, not adds: the length change, either way, rounds UP to the drag grid, the tip plane exact, holes
    kept by `levelEndHoles`); the shoulder where the leg's highest section corner just clears the seat's underside; the tenon's
    diameter the socket ROW's, its length from the shoulder to the tip's centre rounded UP to `tenonStep` (1/64", 0.1 mm) with Level
    the ends' `roundUp`, so the shoulder only drops; the `max` tenon replaced (its id kept) or added, the `min` tenon never touched.
    Every copy and every storage group (a Shape's users, or one stored part's placements) is judged against its OWN seat; a member
    under no seat, or one storing a different fit (1e-9, ids ignored), refuses the whole action with `socketsDisagree` naming the
    copies; Level the ends' refusal for any leg refuses the whole action; a fit that faults (`tenonFaults`) is named in `note`
    (`<leg>'s tenon: <fault>`) and not written, its socket still bored; a fit that changes nothing writes nothing (inv 4). The write
    is Level the ends' shape: the shared fields once through the group's first leg, each other storage target its own position.
    Off, no leg is touched. The seat's Holes section adds the tenon twin of the stale note for a found leg whose top tenon is seated
    in none of the seat's bores (`staleTenonOf`, `tenonStale`: `<leg>'s tenon no longer fits its socket — Bore leg sockets again.`).
    **ONE bore core** (stretchers, inv 60): `boreRow(holder, face, from, mouth, dir, diameter, depth)` is the ONLY arithmetic that
    turns a world mouth and a world bit direction into a single-hole row (`fromWorld` of `mouth` and `mouth + dir`, scaled so the
    axial component is ±1, the lateral components stored as flag-relative slopes, a zero slope omitted; `along` by `othersOf`,
    the nearer end and side); the tilt bound is the caller's, which names the part. `socketRow` (a seat's THROUGH socket) and
    `rungSocketRow` (a rung's BLIND socket in a leg: the long face `rungEntryOf` picks — the leaned outward normal nearest the
    direction toward the other leg —, its mouth where the rung's axis crosses it, `faceCrossing`, the depth to the tip rounded
    UP to `tenonStep`) both call it, and so does `dowelLegRow` (aprons, inv 66: a dowel's BLIND bore along its world line, the depth
    along the bit stored EXACT, never rounded; `socketTooSteep` past the bound), so they cannot drift; `rungSocketRow` and
    `dowelLegRow` share ONE entry and mouth (`lineEntry`: `rungEntryOf`'s face, the bit along the line into the leg, the mouth where
    the line crosses the face; a line that misses it throws). Bore leg sockets' rows are unchanged (a pinned literal test).
    `faceCrossing` is the ONE line-meets-a-face test (`rungSocketRow` and stretchers' entry-face pre-check). `rungSocketRow`
    THROWS for a line that misses the face or a tip short of the mouth: its caller refuses first (ruling T1a).
    **A row may carry a HEAD: a counterbore or a countersink at its mouth (counterbores, schema 30; spec `2026-10-29-sloyd-counterbores-design.md`
    and its *Amended (build)* block).** Four flat optional scalars on `HoleRow` (`head`, `headDiameter`, `headDepth` for a counterbore only,
    `headAngle` 82 or 90 for a countersink only), present together or not at all; a headless row stores none and is byte for byte as before
    (`holesSquare.snapshot.json`, `bodyMeshIdentity`, `drawingIdentity`, `diagramIdentity`, `holesPerf`). A countersink's depth is DERIVED, never
    stored: `headReach` is its ONE home. **`headProblem` is the ONE legality decider** (`malformed`, `not-wider`, `too-deep`, `tilted`), shared
    by the loader (which DROPS the row, the part kept — dropping the head alone would drill a plain bore) and the store (`headRefusal`, one
    sentence each, before any mutation). **A head and a tilt are refused TOGETHER**, both ways (adding a head to a tilted row, tilting a headed
    row; `retilt` never applies to a headed row); a pocket screw is fu 569. **A headed bore is the union of two coaxial convex PIECES**
    (`holePieces`: the head, a cylinder of radius `R` or a frustum from `R` to `r` (`Hole.tip`), then the bore past it): the frozen `Hole`'s
    pieces are frozen and memoised by its identity like every prism and ring, `boardBodies` stays hole-free and convex, every reader of the
    whole headed hole's ring, prism or touches reads the pieces (the whole `Hole`'s own are bore-only by design). `holeEnvelope` is the pieces
    with `tip` dropped (a countersink's frustum as its mouth cylinder): the CONSERVATIVE form the fault checks read. **Faults are judged PER
    PIECE** (the head's radius over its own axial span, the bore's past it) and **may over-report, never under-report** (the unclipped clean mesh
    path trusts `holeInStock`): a counterbore is exact; **a countersink is CONSERVATIVE** in `breaks-out` into a curve, `off-flat` and `meets-hole`
    (judged as its mouth cylinder), exact against an edge (the mouth is the cone's widest ring). A through row's head reaching the far face is
    `too-deep` (touching counts), with its own words; a blind row's head is strictly shallower than its depth by legality. A faulted head is KEPT
    and noted after a resize, never clamped. The mesh is WATERTIGHT (`curvesWatertight.test.ts` holds headed cases), the countersink wall
    takes the cone's true normals, a counterbore adds a flat annulus and a countersink one junction ring (`radiusAt` is exact at both ends,
    so the cone's far ring IS the bore's mouth ring); section caps subtract the stepped profile; a counterbore adds its floor centre as a snap
    point. Drawings and part diagrams show the head rim and the step or cone; on the exploded iso (`visibleOnly`) only a clean headed hole's
    mouth rim is kept, as clean holes already omit walls and bottoms there (Task 6 ruling; fu 570). The bench line is `holeHeadText` (the
    ONE home of the head's words; metric prints whole mm, `9 mm`), the faults' words stay in `holeFaultText`. **Level the ends keeps the
    head's depth from the mouth** (`storableRow` checks the head after the change). **A headed row is never a socket** (`isSocketOf`,
    `staleSocketOf`) **and never seats a tenon** (inv 58). Generate's design schema is byte for byte unchanged and no head reaches the model
    (inv 56).
    **A row may carry a POINT: a twist bit's cone below a blind bore (pointed bottoms, schema 62, fu 334; spec
    `2026-12-14-sloyd-pointed-bottoms-design.md`).** One optional flag, `HoleRow.point?: true` (the loader keeps it only as `true`);
    `depth` stays the FULL-DIAMETER depth and the cone adds `coneReach(d) = (d/2) / tan 59°` (a 118° bit) beyond it. **The point is
    honoured only on a blind row (tilted or not since fu 1079) that is not cam-paired and does not enter through an end cut**:
    `pointCandidate(row)` (blind) is the row-local half; **`pointHonoured(board, row)` in `holeFaults.ts` is THE decider**
    (adding `camRowIds` — ANY hole of the row paired makes the whole row flat — and `rowEntry`, square or tilted); its body is
    `pointRefusal(board, row)` (fu 1083), which names WHICH test refused (`'shape' | 'cam' | 'end-cut'`, in that order) for
    Properties' note, and `pointHonoured` is `pointRefusal(...) === null`, so the words cannot disagree with the drawing; and
    **`honourPoints(board, holes)` is the ONE place instances lose a point**. Every instance reader outside `holes.ts` takes the
    part's holes as `honouredHoles(board)` (`partGeometry`, the part diagram, `stretchPart`, `featureZones`, mortise and
    miter-slot `meets`, `cuts.ts`, `cornerPlan`, `roundTenons`, the store's zone refusal), or through `honourPoints`
    (`holeFaults` only: it is private there, and `src/exports.test.ts` keeps it so); the raw `boardHoles` is read only in `holes.ts` and `holeFaults.ts` (`holePoint.honour.test.ts` guards it). A point not honoured is KEPT and
    ignored everywhere (drawn, judged and printed flat; Properties shows one note), never dropped. A pointed hole is a THIRD piece in
    `holePieces` (`[head?, bore, point]`, found by `pieceRole`, never by position): a frustum with `tip = 0`, `role: 'point'`;
    every multi-piece gate is "head OR point". `holeEnvelope` gives the point as FOUR stacked cylinders (fu 1080, spec `2026-12-14-sloyd-cone-envelope-design.md`: slice k
    over [k, k+1]·reach/4 at the cone's radius at its wider end, so it contains the cone and over-reaches by at most r/4), so every
    envelope rule is CONSERVATIVE; meets-hole builds each hole's envelope once per `holeFaults` call and skips a pair whose
    capsule boxes (`envelopeBox`) do not touch; **`too-deep` is `depth + coneReach > face − HOLE_EPS`** (the tip reaching the far face is a
    breakthrough) and carries `point: true`, worded "the point runs through the {face}". The mesh replaces the bottom disc with
    the cone (sharing the bore's far ring); X-ray, section caps, Plans (two hidden generators to the apex, none down the axis) and
    the part diagram (two lines to the apex; the bottom line stays) draw it. The bench line is `holeSizeText(…, pointed)`:
    `, pointed (tip …)` with the tip ROUNDED UP to the display grid (`ceilToTick`). Presets stay flat. Generate and Refine author
    the point through the design form's `point` (fu 1078; the prompt defaults it to false, and a too-deep whose tip alone
    breaks through reads `has a point that runs through the part`).
    **A BRAD POINT (schema 63, fu 1081; spec `2026-12-14-sloyd-brad-point-design.md`) is the same field's second value,
    `point: 'brad'`**: a flat floor at `depth` with a centre spur, a cone D/4 across and D/4 long (nominal). Every rule about
    WHERE a point is used (`pointCandidate`, `pointHonoured`, `pointRefusal`, `honourPoints`, the Bottom select, the notes) is the
    same for both bits. **`pointReach(row)` in `holes.ts` is the ONE reach** (`coneReach` for `true`, at the row's `pointAngle`, 135° or 90°, else 118°, fu 1082, schema 71; D/4 for `'brad'`), read by
    `holeInstances` (`Hole.point`) and the bench line; a brad hole also carries `Hole.pointRadius` (D/8; never on a piece, dropped
    with `point` by `honourPoints`), and its point piece starts at that radius on the floor, so the floor between is an ANNULUS:
    the mesh draws it as a counterbore's step (index-aligned rings, then the spur's cone), the X-ray void caps it, and section,
    Plans (the spur's generators from ±D/8; the floor line kept) and the part diagram (the point box ±pointRadius across) draw it
    from the piece. `holeEnvelope` judges the spur as a cylinder of ITS radius; `too-deep` is at the spur's tip, same words. The
    bench line reads `, brad point (tip …)`; the change list `now brad point` / `…, brad point`.
    **A POINT ON A TILTED ROW (fu 1079, NO schema change; spec `2026-12-14-sloyd-tilted-point-design.md`)** runs along the BIT
    from the bottom disc's centre (`holeBottom`'s ring is the twist cone's base), never along the face axis: the point piece's
    `centre` is that disc centre, `depth` its length along the bit and `reach` the same in the bit's own parameter. **A tilted
    point piece (and every envelope slice of it) STARTS on a ring square to the bit, never on the face-plane ellipse a tilted
    bore's mouth is**: every tilted reader of a piece's start asks `pieceRole` first (`ringOf`, `tiltedBox`, `tiltedPrismOf`'s
    start cap and tapered facets, `insideTilted`, `tiltedBreaksOut`, `tiltedOffFlat`'s start disc, `capsuleOf`'s mouth allowance,
    which a point slice does not take). `holeEnvelope`'s slices run along the bit. **Tilted `too-deep` is
    `reach + max(r·tanθ, point)/|bit| > face − HOLE_EPS`** (the bottom's downhill rim or the apex, whichever is deeper; past about
    31° a twist apex is the shallower). Plans draws the cone's TRUE silhouette (`tiltedPointLines`: the generators where
    `ρ̂ + (r/h)·b̂` is square to the view; none when the apex projects inside the base); the part diagram's tilted band carries
    `pointTri` (base points ±ρ on the band's normal, the apex). The bench line's tip is depth + reach, both along the bit.
    **A CAM PAIR (cam-and-bolt chunk 1, NO schema change; spec `2026-10-30-sloyd-cam-and-bolt-design.md` and its *Amended (build)*
    block): a blind face bore (the cam) and a blind edge bore (the bolt) in one part that meet on purpose.** **`camBolt.ts` is the ONE
    recogniser** (`camPartners(holes)`, on `Hole` instances, so count and pitch line up hole for hole; `camRole`, `camPairRows` (WHOLE
    pairs of rows), `camRowIds` (rows with ANY paired hole, memoised on the `holes` array AND the board's three dimensions — a resize
    keeping the array must not return a stale set), `withMates`): recognised by SHAPE, nothing stored. Spec §3.1's seven clauses (both
    square, headless and blind; perpendicular; the bolt's axis through the cam's to `HOLE_EPS`; the bolt's section STRICTLY inside the cam's
    depth, never its mouth plane, and its floor by THREE CASES (fu 599: `camFloorCase`, `δ = t + r − D`, `t` the bolt's centre measured from the cam's mouth along its axis; CLEAR `δ < −DIP_MIN`, TOUCHING `|δ| ≤ DIP_MIN`, DIPPING `δ > DIP_MIN`, all needing the centre line strictly above the floor, `t < D − DIP_MIN`; `DIP_MIN` = 1e-4"; a touching pair follows its rims, in every reader, the user's ruling); the bolt narrower; the bolt's whole bottom disc in the cam's air and its mouth outside it; one to
    one), every comparison CONSERVATIVE: a borderline pair is NOT a pair, so it stays a `meets-hole` fault (a NEAR MISS whose only failing
    clause is the bolt reaching the cam's floor is read by `camFloorPast` for the refusal's WORDS only, fu 599: the bolt past the floor's centre line, never a pair, never an
    exemption). **A DIPPING pair reads clause 6 on the INSCRIBED radius** (`s² + r² ≤ (R·cos(π/HOLE_SEGMENTS))² − HOLE_EPS`; clear and touching pairs keep `R`). **`camGroove` (holes.ts) is the ONE floor-window point home:** every exact point (P, P₁/P₂, Q₁/Q₂, the open loop) is computed ONCE there and read by every face, rim, drawing, diagram and void sharing it, `camGroove(mateHole(cam))` bit for bit `camGroove(bolt)`, a point within `FLOOR_SNAP` of a cam far-ring vertex being that vertex; a clear pair is byte for byte as before in every reader (`drawingIdentity`, `diagramIdentity`). **The exemption has ONE site**,
    `holeFaults`' meets-hole search, which skips the partner and KEEPS SEARCHING (a third bore meeting either still faults); every other
    rule judges each bore as before. An edit that breaks a pair ADDS a fault and is refused; **an edit that SEPARATES one (a paired hole still there,
    no longer paired, no fault added) is refused too (`separatesPair`, the user's ruling R11, 2026-10-30)**; a resize that unpairs one KEEPS
    the fault and notes it. **Planners never take the exemption** (`holeFaults(…, { camPairs: false })`: Bore leg sockets here, and stretchers, inv 60).
    `partGeometry` attaches each paired hole's partner as `Hole.mate` (`withMates`; an unpaired hole has NO `mate` key and is byte for
    byte as before); the partner's geometry is in the frozen `Hole`, so the per-hole memo cannot outlive a change to it. **The mesh is one
    void**: the bolt's wall runs from its mouth ring to the intersection loop (`camLoop`, closed form, index-aligned with the mouth ring)
    with no bottom; the cam's wall has a window triangulated in its unrolled plane with the loop as a hole; the loop's values are
    BIT-IDENTICAL from both sides (`camLoop(mateHole(cam))` is `camLoop(bolt)`, `Object.is`), so a CLEAN pair is watertight with no
    tolerance (`curvesWatertight.test.ts`: plain, curved, mirrored, beside a counterbore, two size-sweep cases). The FAULTED (clip) path is
    not watertight, as no faulted hole's is (fu 597). `holeRims` draws the bolt's mouth and loop, never a bottom; drawings end the bolt's
    silhouettes on the cam and break the cam's generator over the window, the loop drawn in every view (`holeDrawing.ts`); part diagrams
    end the bolt band on the cam's circle (`DiagramHoleSide.gap`). **Text:** a WHOLE pair prints ONE bench and cut-list line
    (`camPairLine`, metric depths at 0.1 mm); a partly paired row prints its own line; the Plans sheet keeps one key per ROW; `HOLE_FIELDS`
    untouched. **Editing:** a pair member's `along` cannot change (`CAM_PAIR_ALONG`); an `alongFrom`/`station`/`count`/`pitch` edit on a
    whole pair copies all four onto the partner in ONE `updateHoleRows` edit, judged as a pair, or refuses (`CAM_PAIR_PARTIAL`). Presets:
    Cam lock (`defaultCamLock`, two rows, one undo entry, withheld by the faults; null on a part whose broad face is `length`, and on stock 1/2" or thinner — the user's ruling R12) and Cam bolt
    bore (`defaultCamBoltBore`, an ordinary row). Level the ends, stretch and `rebaseHoles` never split a pair (pinned: the cam centre minus
    the bolt's BOTTOM centre per pair, exactly). Refine carries both rows exactly when untouched; a pair is not `keptWhole`.
    **THE TWO-PART JOINT (cam-and-bolt chunk 2, NO schema change; spec `2026-10-30-sloyd-cam-and-bolt-joint-design.md` and its *Amended (build)* block): `camJoint.ts` `camJointPlan` is the ONE two-part cam-and-bolt planner; every B bore is `boreRow`'s and coaxial with its bolt (`boreAlongAxis`) by test; nothing is stored.** `findCamJoint` finds A's end butting B's face (whole end inside the face, within `TOUCH`) and decides the refusals that need no layout; `camJointPlan` lays the fittings out with `defaultCamLock(b, end, count?, camFrom?)`, reuses what is there (A's whole pair ignores the typed count; a B bore already on the bolt's axis is not added twice), judges B's new bores with `holeFaults(…, { camPairs: false })` (a planner never takes the exemption) and returns the writes; `addCamJoint` writes them in ONE `edit()` through `mapWorld`, after every refusal. Its words are `camJointText.ts`'s alone. A's end is refused only for what changes the END itself (a round tenon, dovetails, box joints, an end angle cut, a curve reaching the end face, a profile along one of the end face's own edges); edge banding never refuses; `holeFaults` decides any real clash. Holes are stored once per Shape (`holesKey`: `shape:<id>` for a Shape user, else the storage target), so linked users share a row and the plan returns link notes; a B bore that reaches another part through its link must open against some part (within `TOUCH`), else the plan refuses naming that part (R18: a plain link of a carcass's sides puts it on the outside face). Two or more typed fittings on an end no wider than 2 × 37 mm refuse before `defaultCamLock` (R17: it would lay out a pitch the loader drops). More than one candidate joint refuses as none (never throws); the planner's three caller-bug throws are caught by the panel and the store (logged, nothing written). **Fit again (fu 602, no schema change; spec `2026-10-31-sloyd-cam-joint-fit-again-design.md` and its *Amended (build)* block): when A's whole pair is reused and planned B bores are missing, the planner looks for B's LOOSE bores (the planner's shape: single, square, headless, 5 × 12 mm, the same face and `from`; not a planned bore; coaxial with no cam bolt of ANY world part on ANY carrier of B's holes), and if they are the missing bores shifted by one common offset it adopts the NEAREST such set, moving each row IN PLACE (index and id kept, values the planned row's, nothing appended); two equally near sets refuse `CAM_JOINT_TWO_FITS`; a partial set is not a match. `moved` (ids, B's list order) joins the plan; check 8 and R18 judge a moved row as a new one (by value, the store's `newRows` rule), and a part that changes only by moved rows gets `camJointMovedNote`, one note per part. The store needed no change. `camJointStaleFits(doc, id)` is the ONE reader for "no longer lines up" (A's panel; kept when a plan moves rows or ties); the section relabels to `Fit the joint again` with a stale line and hides Cam face and Fittings on a fit or a tie.** **Joined and B's side (fu 605, 609, 2026-12-10):** `camJoints(doc)` is the ONE joined recogniser (`joinedAt`, shared with the planner's ALREADY refusal; inv 39 (d)); `camJointStaleFrom(doc, bId)` is B's stale reader (parts holding cam pairs, filtered by `candidatesFrom` before the planner runs), shown in B's own readout.

    **A MORTISE is hole-like (apron tenons spec §3.3, §5.2, inv 67): NOT in the bodies, so `boardBodies` stays mortise-free and
    convex.** `mortises.ts` is the ONE home of its geometry (`mortiseFrame`; `mortiseShapes`: every mortise without a `size` fault and
    with finite corners; `mortisePrism`, `holePrism`'s form, the caps pushed out by `PRISM_EPS`) and `mortiseFaults` the ONE fault
    decider (CONSERVATIVE, never under-reported; inv 67's order). `PartGeometry.mortises` is deep-frozen (a shared frozen `[]` with no
    key); `geometryKey` appends `|mt:` for every STORED mortise. **A mortised part's mesh is WATERTIGHT** (`mortiseWatertight.test.ts`,
    every directed edge matched, a round-tenoned leg and a curved part included): a face a mortise reaches goes through `mortisedFace`
    (every reaching ring and mouth cut as a hole, with the mouth's own corner arrays, when all lie strictly inside and pairwise clear;
    else the disjoint convex split, hole prisms then mortise prisms subtracted); `mortisesMesh` draws four wall quads and the bottom
    (flat explicit normals, holeMesh's facet rule for UVs and materials; a clean mortise whole, a faulted one clipped to every body); a
    CLEAN mouth is merged into its entry plane as one more hole (`mergeHoledPlanes`, judged EXACTLY against the loops, never by a
    bounding disc), and a curved part conforms a mortised face (`insertOnEdges`) before cutting it; `drawsAsBox` is false where a
    prism's box meets a body's box; a mortised body drops its seams. Drawings: `mortiseDrawingSegments` (mouth, walls, bottom; an
    edge-on outline ONE segment; under `visibleOnly` a clean mortise's mouth only; judged with the band types), tagged `'mortise'`.
    **`holeFaults` gains `meets-mortise`** (after `meets-hole`; `mortises.ts` `boreMeetsMortise`, `mortiseFaults`' own `boreHull` and
    `hullsMeet`; touching is meeting), so a new bore is refused against a mortise as the ONE strict hole decider must (a latent
    under-report for the stretcher, apron and cam planners, closed in the build); the planners treat it as a plain fault (no height
    search, unlike `meets-hole`). `holesZoneRefusal` takes an optional `mortises` list (`jointOverlap.ts` `mortiseZoneHit`, CLOSED with
    `HOLE_EPS` slack, `holeTouchesBox`'s form), and the kept-overlap notes name a mortise (`A mortise reaches …`). Level the ends and
    Tenon the legs CARRY mortises as they carry rows (`holeRebase.ts` `levelEndMortises`; `rebaseMortises`, `rebaseHoles`' twin;
    `storableMortise`, the loader's bounds; inv 57). Perf: a mortise-free part pays one property read per call.
    **Derived pin bores (fu 711, schema 57, drawbore pins spec D5):** `partGeometry(b).holes` also carries each built drawbore
    pin's bore (`drawbore.ts` `pinHoles`: a mortise's `pin:<id>` through the part, or blind `pinDepth` deep for a stopped pin, fu 1058,
    a built tenon's `pin:<id>` cheek to cheek), as
    `Hole`s every DRAWING reader takes (mesh, caps, snaps, X-ray; the cut-list part diagram reads `pinHoles` itself, fu 1105:
    drawn as a hole row's bore, opening its entry face's view, with no note). They are NEVER in `boardHoles` or `board.holes`, so no fault
    reader sees them; a pin's faults are its own feature's (inv 67). A reader that resolves `h.row` to a stored row must tolerate a
    `pin:` row. **A PAIR (fu 1063, schema 58, two pins spec T3):** a pinned half with `pinSpacing` carries TWO bores in one
    `pin:<id>` row, index 0 at `pinOffset − pinSpacing/2` and index 1 at `pinOffset + pinSpacing/2` in that half's own frame
    (`mortises.ts` `pinBoreOffsets`, read by `tenonPinHoles`/`mortisePinHoles`, the ONE homes); index 1 is a second instance of
    the row, never a mate (the cam pairing runs before the pins are appended), so every reader keyed on `row`/`index` reads it
    as one more bore of the same feature (one callout, two rims, two voids). **A STAGGERED pair (fu 1064, schema 59, pin stagger
    spec G3):** with `pinStagger`, each bore also sits at its OWN depth along the pin axis, index 0 at `pinAt − pinStagger/2` and
    index 1 at `pinAt + pinStagger/2` (`mortises.ts` `pinBores`, `pinBoreOffsets`' sibling and the ONE place a bore's `(offset, at)`
    is decided, read by both homes); the axis bore (`tenonPinAxis`/`mortisePinAxis`) stays at `pinAt`, the pair's midpoint.
    **A FAR-SIDE (EXIT) COUNTERBORE (fu 572, schema 65, far-side counterbore spec):** a through row with an entry head may carry
    `exitHead: 'counterbore'`, `exitHeadDiameter` and `exitHeadDepth` (measured from the EXIT face), present as all three or none.
    `headProblem` is the ONE decider of its legality, for the loader and the store alike: `malformed` (not all three, a kind other than
    `'counterbore'`, a bad number), then `exit-blind` (not a `through` row; judged BEFORE the entry reach test, so a Through-off seed
    depth never reads as `too-deep`), `exit-not-wider` (not wider than the bore), `exit-headless` (an exit without an entry head: one
    hole, one stored form); a tilted row stays refused (a head and a tilt are refused together, so an exit never rides a tilt). The
    exit is square (a headed row is square). `holeInstances` sets `Hole.exit` `{ radius, reach }` only for such a row, so every other
    hole gains no key. `holePieces` is `[head, bore, exit]`, the exit LAST (so `holeEnvelope(h)[0]` stays the entry head): a blind
    cylinder of radius R₂ entered from the FAR face (`dir` and `bit` reversed, its centre on that face), role `'exit'`, which every
    reader finds through `pieceRole` (`grainTiling`'s through-exit plane takes the exit piece when there is one, else the bore);
    `[0]` stays the entry head BY DESIGN, and readers of the entry head take it there (`holeFaults`' `tooDeep` reads
    `holeEnvelope(h)[0]`, `grainTiling`'s `mergeHoledPlanes` its entry plane's `ps[0]`; spec §5). The bore keeps `through: true` and runs from the entry step to the exit step (it draws no floor: the exit piece
    owns the far face); with the two heads meeting it is air (depth <= 0). **Too-deep is `entry reach + exit reach >= the face
    dimension`** (touching counts), in `holeFaults`' `tooDeep`; it is a kept fault like any other, worded "the counterbores meet
    inside the <face>" (`holeText`), and `headsRunText` is the ONE home of the panel's refusal sentence. Fu 577 (1): a head's and an
    exit's far ring are clamped to the hole's depth (`holeRims`, and `holeDrawing`'s `headedLines`), so on a faulted row no rim lies
    outside the stock on the face axis. `holeVoid` builds the exit's annulus (exit step ring to the bore's far ring, never a disc
    across the bore) and caps the exit mouth on the far face; heads that meet draw two closed heads and no bore. The store REFUSES
    (never clears) a Through-off or a Head-None edit on an exit row (`headRefusal(r, cur)` with `cur` the STORED row picks the
    sentence), and the loader DROPS a row whose exit is illegal, as it drops any illegal head. The exit piece is found
    by `pieceRole`; `exit-blind` is judged before the entry reach test. Plugs
    (fu 573) are the ENTRY counterbore only: an exit counterbore takes none (fu 1087).
    **OPEN HOLES (fu 331, schema 69):** a row's `open: true` (only on an `openPlain` row: no tilt, head or point) lets each
    hole cross ONE in-plane edge of its face as an intended notch. `openNotch` is THE predicate (exactly one crossed edge, the
    centre on the face along it, not a cam mate; pure geometry, so every drawing reader may read it); `holeFaults` skips that
    hole's EDGE `breaks-out` only when, besides, the row is not cam-paired and the bore does not enter through an end cut. A
    BANDED crossed side is a notch too (fu 1098 (b)): band first, then bore through band and core, as a mid-run rect notch;
    strips, tape runs and every band number unchanged. `holeInStock` is unchanged (an open notch is not in the stock: every renderer keeps the
    clipped path). Rims are clipped to the stock box and the notch's side-face lines added (`cutHoleRims`, `notchLines`, on
    the drawn polygon); the stock edges across the notch are cut (`edgesOf`); Plans clips likewise; snaps at the notch's
    corners sit on the EXACT circle. The whole-cylinder fault tests (meets-hole, meets-mortise, joinery blockers) judge
    the whole cylinder and never over-report for it (fu 1098 (a), measured: a notch meets anything past its edge inside the
    stock too, `openHole.meets.test.ts`). The one reader that compares against OTHER parts, D4.3's `holeAgainst`, reads a
    notch's box cut back to the part along its edge (`notchClipped`, fu 1098): its air reaches nothing. In X-ray a clean notch
    (no fault of its own) draws its void (`drawsVoid`, fu 1098 (e)): one piece cut back to the stock at its edge (`notchVoid`,
    the kept arcs between `notchLines`' crossings), CLOSED on the edge's plane by the walls' wrap-around quad, both caps kept
    (the ghost draws only back faces, so a piece left open there lost part of itself from some angles: the user's eye,
    2026-12-16); its rims go with the clean holes' (depth-tested).
    **A REAMED (TAPERED) row (fu 449, schema 70):** `HoleRow.taper` is the INCLUDED angle in degrees (0 < θ ≤ 20, `validTaper`),
    kept only on a `taperPlain` row (no head, exit head, point or open; a tilt allowed; never half of a cam pair: the store refuses with
    `TAPER_NOT_PLAIN`). `diameter` is the MOUTH's. The instance carries the derived slope `Hole.taper = tan(θ/2)` (never `tip`: every
    `tip` reader means a countersink or a point). `radiusAlong` (R − k·s, UNCLAMPED: a tilted bore's uphill mouth sits at s < 0,
    wider than R) is the ONE radius; `widest` the ONE bound the envelope and `tiltedBox` read; `farRadius` the printed far size;
    `closingRadius` the narrowest wall a fault reads. A cone that closes to under 1/64" is `too-deep` with `taper: true`.
    `coneSilhouettes` (over `coneGenerators`, the ONE silhouette rule a tapered tenon shares) is the ONE home of the cone's outline
    on paper and in the cut-list diagram. A reamed row is NO other joint's: dowels (`dowelRow`), cam pairs (`camBolt` `plain`, the
    cam planner's `existingBore`/`boreShaped`), stretchers' reuse, `sameHoles` (only at its angle); a part carrying one is
    `keptWhole` by Refine. Bore leg sockets reams from the seat's UNDERSIDE (`socketRow` with a taper; `rowEntry` decides a row's
    entry by its taper). A reamed bore ENTERING through its end cut (fu 1099 (e), no schema) is drawn as its cone: `slideToCut`
    slides a reamed bore's point along its OWN generator (`coneGenerator`, `holes.ts`, the ONE generator direction: `b̂ − k·ρ̂`),
    never along the axis, so the rims, the X-ray void, Plans (`taperedLines` with the entry) and the diagram's side band all sit
    on the cone the mesh cuts. Faults never slide (they judge the mouth cylinder).
    **A PLUGGED counterbore drawn (fu 1085, no schema):** a plugged counterbore end (`plug`, `exitPlug`) is drawn FILLED in the
    finished views (viewport, X-ray, section, Plans, snaps) through ONE decider, `pluggedEnds` (`openPieces`), in `holeFaults.ts`;
    the part diagram draws it open; a hole not in the stock draws open (a plug never hides a fault). Every finished-view reader opts
    in: `holeVoid` (the plugged piece omitted, the bore capped by a disc), `boredPieces` (section), `headedLines` (the mouth ring
    alone, never `into`-tagged), `cutHoleRims` (no step ring), the floor snaps, `holeMesh` (no wall or step; the bore closed by a
    disc facing into it) and `plugFacesMesh` (a flush disc on the face from the SAME ring vertices the face is cut by, the face's own
    UVs, the row's `plugMaterial` else the part's wood; on an END-grain face the plug shows LONG grain, fu 1100 (b): a face-grain
    slot and its own plan, `crossGrainPlan`, the wood's face tile with the grain along the face's longer side; so on EVERY face does a
    plug whose wood is of another family than the part's, fu 1100 (c): a picked solid wood in a sheet good, never the sheet's tiles). The two "is this point air?" readers read the same decider (fu 1100 (e)):
    guide-line face hits (`lineFaces.ts`) and the stock probe behind the lattice and pocket snaps (`cuts.ts` `stockProbe`) test
    `insideHole` against `airHoles(board, holes)`, which replaces a hole with a plugged end by its `openPieces`, so the plug's
    face and body are wood and the bore beyond it stays air. `holePieces`, `Hole`, faults, counts, joinery and `diagram.ts` never
    read a plug. `hasPlugs` gates the stock checks so an unplugged board pays nothing.
    **Heads that MEET drawn (fu 1091, no schema):** an exit row whose bore has no length (entry reach + exit reach ≥ the face
    dimension, a kept `too-deep`) is drawn and snapped as the UNION of its entry head and exit through ONE decider, `headsMeet`
    (`holes.ts`): `near` (the entry head cut to the junction `at`; a countersink's `tip` its radius there) and `far` (the exit cut
    back to it), either null when it has no length; a `step` annulus at `at` when the radii differ (facing the wider side's mouth),
    a `crease` ring where a cone meets the exit at its own radius; two cylinders of one radius are one smooth wall with no ring
    (inv 16). Readers: `holeRims` (and so `cutHoleRims`), `headedLines` (`meetLines`: junction rings `into`-tagged toward the mouth
    they face), the mesh (`holeMesh`'s union branch and `cuttingPieces`, watertight), `holeVoid`, the floor snaps (the step's
    centre only), `diagram.ts` (the side boxes end at `at`, `meet`; a face view's `r` is the union's narrowest opening, `headR` the
    mouth when wider) and `PartDiagram.tsx`. `holePieces`, faults, hulls and every judging reader keep the stored pieces; section
    caps were already the union (each piece's prism subtracted). A meeting row is never plugged (`pluggedEnds` is clean-only).
    **A socket row's PIN keys** (fu 1099 (d), schema 74: `pinDiameter`, `pinAt`, `pinAcross`, `pinFrom`) are never read by
    `holeFaults`, `holeInstances` or any hole reader: the pin's bore is `socketPinHole`, judged by `socketPinFaults` alone (inv 58).
    **A pin's CROSSING of its cavity** (fu 1122, pin crossings spec, no schema): where a drawn socket or mortise pin bore crosses
    its socket or mortise, `withCrossings` (`pinCrossings.ts`) is the ONE home of the two loops where its generators enter and
    leave the cavity's air (`Hole.crossing`, index-aligned with the pin's mouth ring, entry first), attached in `partGeometry`
    only, with the SAME arrays on the cavity (`Hole.windows` on the socket hole, `MortiseShape.windows`); built only when every
    generator pierces both walls strictly inside the cavity and, on a socket, its windows lay out on the socket's unrolled wall
    (`socketWindows`, the ONE layout: each loop within `WINDOW_HALF`, 75°, of its centre about the bit; clear of the drawn top and
    far rows at every loop vertex's own X), else nothing is attached and both are drawn as before, together. The pin deciders do
    NOT guarantee a crossing (a blind tilted socket whose pin reaches past its bottom at the wall; a wide pin in a reamed one).
    Readers, never re-solving it: the mesh (`holeMesh`: the pin's wall mouth → entry and exit → far only; `windowWall`
    triangulates `socketWindows`' layout, so it never falls back while the pin is trimmed; `mortisesMesh`'s `windowedWall` cuts it out of the cheek's plane, a stepped side merged into its L),
    watertight with no tolerance; the rims (`cutHoleRims`: each loop a closed rim, inv 16); the X-ray void (`holeVoid`: the pin's
    two wood pieces, open at the loops; the cavity's void whole, the cam's rule). Faults, deciders, caps and snaps are unchanged.
    Every hole and shape no pin crosses keeps its bytes. **Plans and the part diagram** (fu 1122 D6, pin crossings drawn spec, no
    schema) read the crossing only through `pinCrossings.ts`' three line solvers, built on the same per-generator solves as the
    loops (`socketRoots`, `mortiseHits`): `cavitySpan` (a line along the pin inside the cavity's air), `boreSpan` (a cavity
    line inside the pin's bore) and `crossingLoops` (the loops at a caller's segment count, Plans' 96; any generator failing
    falls back to the 48 `crossing` carries, never a second judgement). `Hole.crossing.cavity` names the socket or mortise
    crossed. Per printed line, a root past the cavity's span or the line's ends is clamped and a line with no root is drawn
    whole. Plans (`holeDrawingTagged`): a crossed pin's walls cut by `cavitySpan`, its two loops drawn as rims (a mortise
    loop seen edge-on as ONE segment, R2; a clean pin's left out under `visibleOnly`), a crossed socket's walls cut by
    `boreSpan`; mortise lines need no cut (every loop lies strictly inside its cheek, and no mortise line can enter the bore).
    The part diagram (`buildDiagrams` → `DiagramHoleSide.breaks`, axial `from`/`to` per wall; `PartDiagram` draws each wall
    without them): a crossed pin's band over the cavity, a crossed socket's band over the pin (its silhouettes from
    `coneSilhouettes`), no loop line; the cam pair's `gap` is untouched and never beside `breaks`.
51. **The section cut is view state with ONE writer (`setSection`), never in the document, undo or autosave; reset only
    where `explode` is (initial state, `replaceDocument`).** A saved view STORES a copy of the section in `doc.views`; the live section stays view state. One shared `THREE.Plane` (`viewport/sectionPlane.ts`) clips
    every part material (`clipShadows` too) and edge line on the GPU, so a slider move changes one uniform and rebuilds no
    part geometry. **Caps come only from `sectionCaps` (`document/section.ts`)**: board-local — a placed part's cut is one
    of its own axis planes (quarter turns, mirroring resolved by the composition; inv 44) — each convex body clipped by
    `clipConvex`, a body face lying ON the plane and facing the removed side capped too (a holed body's mesh drops seam
    faces; spec §3.1 as amended), every piece normalised to ONE winding before `minusPrism` (pocketCells merges cells, so
    clip caps and face caps mix; `unionOutline`'s cancellation needs one winding), bores subtracted, the outline the boundary
    of the union (built as the unbored pieces' union plus each ring when every bore the plane meets is cut across its axis,
    inside one piece, clear of the others — fu 348; else the union of the bored pieces). World cap pieces wind clockwise as the viewer sees them (board frames are improper): the cap fan rewinds
    each by its Newell normal before fanning, or a DoubleSide cap is lit from behind (in `viewport/capFill.ts`, which for a curved part also inserts the other pieces' vertices on each piece's
    edges and fans from the centroid — no specks; a part without curves fans byte-for-byte as before). **Since the real-hardware pass
    (fu 347, 2026-10-28):** the cap material casts with `shadowSide = BackSide` (a zero-thickness DoubleSide caster otherwise writes its
    own depth and self-shadows into speckle — invisible on software GL); the outline is lifted `CAP_LINE_LIFT` (0.01") toward the
    viewer, because the fill's polygonOffset pulls it forward and a line takes none (an outline ON the plane lost to its own fill); and
    its colour is `capOutlineColor` (`viewport/capOutline.ts`): the edge colour on a light cap, the cap lifted toward white on a dark one
    (sRGB lightness under 0.4: cherry, walnut). The cap material takes no clipping plane and
    is keyed on `faded`. **Picking and snapping read only `keptBySection`** (a raycast wrapper on part meshes; Move/Tape
    candidates), guide points exempt — guides are drawn unclipped. A LINE-FACE hit lies on a part, so it obeys `keptBySection` like a part's own point (`keepsCandidate`, reading `owner.board`); the lines themselves stay exempt. The per-part local-cap cache is hit only on the same
    `geometryKey` and the exact local plane coordinate; never hand out its arrays.
    **Cap snap points (fu 349, cap snaps spec) come only from `sectionSnapPointsFor` (`document/capSnaps.ts`)**: `snapPointsFor`
    and then, with a section on, where the part's DRAWN SHARP lines cross the plane — `partGeometry(b).edges` (no facet lines, inv 16)
    and each mortise's drawn rings and, square-ended, its walls (a step's too); a line lying IN the plane gives nothing (its sharp
    ends are the crossings of lines leaving it, its other ends a curve's facets) — kept only at a CORNER of `sectionCaps`' outline (a
    vertex where it turns: never inside a void, never mid-run), plus a square headless bore's centre where the plane cuts ACROSS it
    strictly between mouth and bottom (in air, the hole-centre exception), only when its ring there is on the outline. Board-local
    at the plane's own coordinate, mapped to world, the section axis ASSIGNED `s.at`. Deduped against the lattice (its point wins).
    None on a LEANING part, none while exploded (Move and Tape refuse). Both tools take them over the parts they already take
    `snapPointsFor` over, through `keepsCandidate`; held cap points: inv 24.
    **On the Plans sheet** (fu 256) the store's section is read as the sheet renders (never saved): the section drawing comes only
    from `drawView`'s `section` option — ONE hidden-line pass, every line clipped by `keptBySection`'s test, every occluder
    intersected with the kept half-space (a box stays a box, a planes body gains the plane), a part with no kept wood drawing
    nothing (even a face ON the plane) — and its caps only from `sectionCaps`, always of the ASSEMBLED piece (no explode
    offsets). A sheet with no section is byte-for-byte unchanged (`drawingIdentity.test`; no `caps` key).
    **A leaning part's caps** (splayed legs §6.2, inv 57) take `sectionCaps`' leaning path under BoardMesh's own gate (`leans` and a
    map): the world plane is carried into board-local terms through `inverseDir` and the part's axis frame, each body clipped by
    `clipConvex`, the cut faces outlined in the PIVOT frame (q = m·(pre-lean world − pivot), where the plane is axis-aligned again),
    and the result returned in leaned WORLD coordinates, explode offset included, always in new arrays — so BoardMesh draws a leaning
    part's cap as a SIBLING of its leaned group, at identity, never inside it. A face ON the plane facing the removed side is capped
    (a levelled foot under Top at 0). The cache slot adds the lean's `x`, `z`, `face` (exact), rotation, posture and the plane
    coordinate; BoardMesh's cap memo depends on `board.lean`. **A leaning part's bores are subtracted** (angled holes §6.2, lifting
    fu 437's residue): each cut face, still board-local, loses every bore's prism (`minusPrism`) BEFORE it is carried into the pivot
    frame; `localCapPieces` is null for it; points carry ~1e-15 off the plane.
    **A tilted bore** (angled holes §6.2) never takes fu 348's rings fast outline: when the plane meets its box (`holeRegion`) the
    outline is the union of the bored pieces (a slice of a tilted bore is an ellipse, or meets a slanted wall, a tilted bottom
    or a mouth off the plane); its prism is subtracted wherever the plane is within its box, which a steep bore's far mouth can
    carry past a square bore's `radius + depth` reach.

    **A MORTISE (inv 67) is subtracted from the caps as a bore is:** `buildLocalPieces` drops the rings fast outline when the plane
    meets a mortise's box (the outline is the pieces' union) and subtracts each prism near its box; `buildLeaningPieces` subtracts it
    board-local, before the pieces are carried into the pivot frame. A rect tenon needs nothing: its wood is in the bodies.
    **A MITER SLOT (inv 68) is subtracted the same way** (`slotPlanes`, its prism pushed out by `PRISM_EPS`); the local-cap cache keys on
    `capGeometryKey` (`geometryKey` plus `miterSlotSignature`, appended only for a slotted part, so every other key is as before).
    **A MITER KEY kerf (inv 69) likewise** (`keyPlanes`, the stock-lying walls pushed out by `PRISM_EPS`, the bottom exact; the void, no
    key fill: fu 805); `capGeometryKey` also appends `miterKeySignature` ('' for a key-free part).
    **A PLUG in a wood not the part's own (fu 1100 (a), plug-cap spec) is the cap's `plugs`:** `SectionCap.plugs` groups, by wood, the
    parts of the FINAL cap pieces (every bore, mortise, slot and kerf already subtracted) inside each plugged piece's `holePrism`
    (`insidePrism`, `holes.ts`, `minusPrism`'s complement), the plugged pieces chosen exactly as `plugFacesMesh` chooses the plug
    faces (`pluggedEnds`, inv 50's ONE decider; `pieceRole`), the wood `plugMaterial ?? material`; a plug in the part's own wood
    joins no group. The key is ABSENT when there are none, and `pieces` and `outline` are unchanged in every case (the plug is
    solid wood since fu 1085), so Plans, cap snaps, `localCapPieces` and the glue seams read what they read before. Cached frozen
    with the local cap, split board-local before `toPivot` on the leaning path, mapped into new arrays by `sectionCaps`. Whether a
    plug joins a group reads the PART's material, which `geometryKey` does not carry: both cache slots key on `capKey`, which
    appends the material only for a part with a row that picks a plug wood (every other key as before). BoardMesh
    fills each group OVER the cap's fill (`polygonOffset` −2 against the cap's −1), `catalog.color(wood) × CAP_DARKEN`, and not on
    a FADED part. **The glue line round EVERY plug, own wood included, is the cap's `plugLines`** (`unionOutline` over each plug's
    split pieces; absent when the plane meets no plug; no material read, so `capKey` is not widened): drawn with the cap's outline,
    NEVER in `outline`, so no cap snap point comes from a plug's edge. **The Plans section draws the same glue line (fu 1100 (h)):**
    `drawView`'s `CapDrawing.plugLines` (absent when none) is `plugLines` projected, drawn by `SectionBlock` at a part edge's
    weight between the visible lines and the heavy cap outline. **Every plug's part of the cap, own wood included, is the cap's
    `plugPieces` (fu 1100 (j))**: present exactly when `plugLines` is, no material read (so `capKey` is not widened), never in
    `pieces` or `outline`; `drawView` projects it as `CapDrawing.plugPolys`, and `SectionBlock` lays paper over the part's hatch
    there and hatches the plug as its own piece (`plugHatches`, `sectionView.ts`: the part's hatch at the other angle, or the
    other spacing at that angle when a cap touching the plug's glue line already uses it). **What FILLS a joint's slot on the cut (fu 796,
    805, 838) comes only from `insertCaps.ts`**: every JOINED spline (through or stopped), key, loose tenon (Domino) and biscuit, as
    `jointInserts(doc)`'s part-local halves (once per document object) cut by `insertCaps`; an unpaired or faulted slot stays a void. It
    is never in `sectionCaps`' pieces, outline, cache or snap points (it depends on the partner part). The solid is what the cap cut
    away: the drawn halves, a stopped slot's prism, a biscuit slot's DRAWN lens. BoardMesh draws it in the insert's own wood at the
    cap's shade, faded with its part (nothing lies under it); a biscuit's colour is a display constant there, never a material. Plans
    draws ONE toned piece per insert (`insertDrawings`: both halves together, no line where they meet), not a hatch, after the lines
    beyond and before the heavy outlines.
52. **A length becomes text — and text becomes a length — only through `units/length.ts`, with the DOCUMENT's own `Units`**
    (`formatLength`/`parseLength` take `Units`; there is no module- or browser-level unit setting, so a background run or a
    sheet formats with its own document). Stored values are inches always; a units switch (`setUnitsDisplay`, one edit,
    locked while exploded) moves no number. Imperial output is byte-for-byte what it was, but for two ruled changes. (1) A length that rounds to zero prints `0"`, never
    `-0"` (code review R15, N6, decision D13), as metric's `0 mm` always did. (2) Buying's plane note is omitted when stock and
    part READ the same, in either system (fu 359). Metric: whole mm (half away from
    zero after the fraction path's nudge), a bare typed number is mm (marks, fractions and feet stay inches — so switching
    units reinterprets a pending typed tape entry, preview and commit alike), hole diameter, depth (bore, end-cut and head; fu 1019, 1021) and pitch to 0.1 mm through
    `holeLengthText` (one home for the bench line, the Plans keys, the part-diagram notes and the fields, inv 19), stock collapsing at whole mm (inv 18), free drags
    on whole mm via `snapToGrid` (`Math.round(v * 25.4) / 25.4`, the SAME float a typed value stores). Field bounds are
    compared with a 1e-9 tolerance (inv 22): a metric max like `posDim − offset` is not exact. Imperial on purpose: the
    Materials dialog's sheet and stock sizes (trade units), Generate's limits, model-facing text (a design fault's `message`; the dialogs show its `shown` copy, mm to 0.1 — taper
    advice floored to whole mm — except `too-large`, which reads in the inches its limit was typed in; fu 355), `stockLengthText`
    (`8′`). Drawings (Plans sheet, part diagrams, nesting labels) read BARE mm via `formatLengthBare`, with one
    `Dimensions in mm` note in the sheet header, repeated in every printed page's top margin by the named page `metric-sheet`
    (`.sheet-metric`; an `@page` margin box, Chromium 131+ — a header group was measured not to repeat; fu 357); Buying reads parts in the project's units and trade sizes imperial with
    mm in brackets (`tradeLength`/`tradeSize`/`mmBracket`, one home); the grid ladder is 10 mm / 100 mm / 1 m.

53. **`curves.ts` is the ONE place curves become outlines; `curveFaults` is the ONE fault decider.** A
    `CurveCut` is a closed WASTE outline (`start`, then `line`/`arc` segments, the last ending EXACTLY at `start`, P1) in a
    face's stored (u, v) from named ends, cut clean through `through`; an arc is a MINOR arc fixed by `rise` OR `radius`
    (whichever was typed; the other derived, never written back), bowing toward `side` of its chord in STORED numbers. No
    stored kind: Arch/Notch/Bow/Corner are derived structurally (`deriveCurveKind`, which takes the part: a Bow measured from the
    MAX end, as a mirror leaves one, is a Bow only when it spans the part's whole `along` exactly, `bowFields`, fu 877 F3); a curve no row can represent renders,
    prints, and shows its line and Remove. Faults: `runs-off` (leaves the face rectangle; a too-deep curve reads this) and
    `cuts-through` (the kept face falls apart or empties), exact against the true arcs. Authoring refuses a fault an edit
    ADDS (or a hole it puts into the waste), decided before any mutation; **ADDS is per fault, not per kind (code review R14,
    the user's ruling 2026-11-24):** a runs-off is compared edge by edge (`runsOffEdges`, every edge passed; `curveFaults`
    itself still reports the first), so an edit onto an edge the stored curve does not pass is refused, naming it, while one
    that stays on the stored curve's edges is allowed; a profile's overlap is compared by WHICH profile it overlaps
    (`profileFaultKey`), every other profile fault by kind. + Add profile judges every STORED profile before and after, as a
    row edit does (`addedToStored`), never the preset's own faults alone; a fault a later resize causes is KEPT and noted
    (`… at this size.`, `— check: …`), never clamped. **Every edit, typed or selected, is refused when an arc would pass a
    half circle** (`pastHalfCircle`, exact), because the loader DROPS such an arc — silent loss. The loader alone holds an
    arc within 4 ulps of its coordinates past the bound TO the bound (a metric Half-round notch stored before 2026-10-22, whose
    rise was span / 2 against a chord of (start + span) − start), and `archCurve` stores a notch's rise as half its STORED chord. A
    Bow is stored at its edge's length when written and refit by every edit; a resize never stretches it (P2). **A curved
    part's edges are BUILT** (`curvedEdges`: `unionOutline` on the planes square to `through`, then `bodyEdges` on the rest
    with smooth lines dropped per interval), never `bodyEdges` over its slices (25 ms at 18 chords, 135 at 48). **An unknown
    segment `type` refuses the whole document** with the newer-version message (a spline needs no schema bump). Generate
    and Refine AUTHOR curves in world words (below; Refine carries only what no world form expresses, inv 56; profiles are AUTHORED,
    below, except on a part whose ORIGINAL had curves or on a two-side run); joinery rules out only the joint kinds whose zone one
    enters; Repair accepts them (inv 41); the design checks read a curved part's real bodies (inv 38). `viewport/curvesPerf.test.ts` guards the rebuild (≤40 ms per preset and a two-axis part,
    a hand-edited non-convex waste too since fu 368, the four-edge cove, bead and ogee tops since edge profiles (the ogee top back to 40 in chunk c1); MINIMUM of 9, wall-clock;
    a round over its bound is repeated, at most 3 rounds, the lowest minimum kept, fu 1015 (b)).
    **Edge profiles are stored as `ProfileCut`s** (`Board.profiles`, schema 18; profile runs a1): every geometry, word and fault
    reader (bodies, edges, drawings, silhouettes, snap points, stockProbe, diagrams, bench lines, keys, hole faults, the cut list,
    the mesh and UV signature) reads the part through `geometryBoard`, which presents each profile as the exact `CurveCut` chunk 1
    stored (`profileAsCurve`), so a profiles-only part is byte for byte chunk 1 (`profilesView.test.ts`). A NEW reader takes the view
    too. `profileFields` survives to recognise and migrate a profile curve on load. **A stopped profile is a SPANNED view curve**
    (P18: `span` view-only, read through `spanOf`; no span, chunk 1's bytes). Stations are stored per end from a named end of the run
    dimension, in `canonicalRun` order (P11), converted only by `endPos`; `profileFaults` (stop-off, overlap) is the ONE profile
    fault decider — authoring refuses an ADDED one (a Start past its Stop too), a fault a resize causes is KEPT and noted (`… at this
    size.`; an overlap's note never says so). A stopped profile never joins the four-edge collapse. A hole is judged against the
    band extended by `runoutReach` (P14).
    **A SWEPT profile lives in the view** (b1, Q1, Q2): `geometryBoard`'s `profiles` holds exactly the swept ones (a loop, or an
    End to end whose stretch is not its side's one straight segment, `isSwept`, judged on the STORED part), straight ones stay
    view curves byte for byte; every routing gate reads `shapedPart`. `profilePath.ts` is the ONE path home. **Path faults** (swept
    only; a straight profile keeps chunk 1's): `runs-off` (reach over half the face's smaller dimension, depth over the thickness,
    no path), `too-tight` (a convex path arc under the reach, R10; a concave one under `BEARING`, B5; an end chord the offset
    swallows; the offset front crossing itself, a narrow neck between two non-adjacent stretches — code review R7b, `skeleton.ts`
    `waveCrosses`, decided in `pathSkeleton` for the decider and the build alike); `overlap` on the path's `cover` (two End to end runs meeting in a B1a mitre only touch). A STATION run that FALLS
    BACK claims only its side's STRAIGHT chords (I2: a2's prism follows no curve; since b2 only a fallen-back one). **B1's ε (2·reach·tan(φ/2) past the tangent point) is
    construction only (`builtPath`)**: every fault, decision and the P14 hole reach reads the tangent point (`profilePath`); ε is
    taken only along a straight next side longer than 2ε. **The straight fallback** (the user's ruling, final review I1): an End
    to end (never a loop) whose swept faults are non-empty while its straight faults (chunk 1's `curveFaults`, a2's profile
    faults) are empty is built, drawn, worded and keyed EXACTLY as a2 built it (hashed against 65947fd) — ONE decision, in
    `geometryBoard`, read back by `runsStraight`; authoring still judges it swept (an ADDED swept fault refuses), so only a saved
    one or a resize falls back. b2 extends it to a one-side STATION run (Q10), which also falls back when following would ADD a
    fault to another profile (`harmFaults`, against b1's all-straight baseline), its note by cause (`fallbackCause`); **the decision
    order:** stops' fallbacks are decided FIRST (`stopFallsBack`, phase 1: every other profile by its shape, paths by stored
    presence; order-independent, no cycle), then every other judgement (phase 2) reads a fallen-back stop as straight, and B1a never
    mitres against it. A two-side run never falls back. **Curves refuses an edit that ADDS a profile fault**, naming the profile
    (`curveEditRefusal`), per profile, not pooled; the Profiles row refuses an edit that ADDS a fault to ANY profile on the part.
    **Stops on a turned path and two-side runs** (b2): a station is the outline point at its run-dimension coordinate on its side's
    stretch (`stationPoint`, on the MODEL chords); its run-out is built in that chord's frame (inv 48). A two-side run goes CCW from
    Start to Stop, kept as stored (never re-ordered), passing at most two whole sides between. It has no path, and is `stop-off`
    (decided before `runs-off`; refused on authoring, kept, faulted and built as nothing on load), when its walk would re-enter
    Start's side (or Stop's), its ends are one point, a `through` end is not where travel enters Start's side or leaves Stop's
    (Q17), or its stations are **CROSSED**: Stop's side stretch holds the first chord of Start's AND the walk from Start to Stop never
    leaves the corner arc the two sides share — a hop of a fraction of an inch the words would call two whole sides. A long-way run
    with ONE station on that shared arc is `stop-off` too (the re-entry rule counts the arc in both stretches; M1, for the user). Q13's end-chord zone (a stop snapped to the next
    convex vertex, `judgedPath`) and B1's ε are construction only: every fault, the cover and the overlap read the typed station. A swept profile opens its face's thickness view in the part diagrams and draws its inner offset
    line there (Q8). A path bug throws in every reader through `geometryBoard` (the fallback asks for the path).
    **Generate and Refine AUTHOR profiles in WORLD words through `profileWorld.ts`, the ONE converter** (AI-profiles, spec
    2026-10-23, fu 430 chunk 2): each part of the design carries a `profiles` array (`WorldProfile`: `edge`, the two faces
    meeting at the routed edge — exactly one broad face, the stored `face`, and one side —; `kind`, `size`, `fillet` (a bead's
    quirk, above 0), `depth` (a thumbnail's), `facing`, `allRound` (a loop) and `start`/`end`, world offsets from the part's `at`
    along the edge). `profilesFor` stores them canonically (`canonicalRun`; `sortProfiles` in PROFILE_FIELDS order), directions
    through `dirToLocal`/`localToDir` and stations through `fromWorldOffset`/`endFacing` (inv 44): an end EXACTLY 0 or EXACTLY the
    extent is THROUGH; within 1/32in of either is THROUGH only for a value not in the exact set (R6.2); anything else is a station
    measured from the NEARER end (ties `min`; a station past one end is measured from the other, so no position is a shape
    fault), on the hole grid (`holeSnap`) unless exact; `known` (the part's stored distances) keeps a turn's exact stations exact.
    A SHAPE fault — exactly the loader's drop rules plus the design form's edge rules (no broad face, the text naming the part's
    broad faces, R6.5; two broad faces; not two faces) — rejects the part, reason `'profile'`; a zero-length or reversed station
    run is not one (it stores, and is the strict `stop-off`). A STRICT fault is KEPT and flagged (`profileDesignFaults`,
    `'profile-fault'`, one per part, edge, kind and fault, a stopped run's span in `message` and `shown`; `problemKey` and
    `collapseViolations` key it by message, as hole- and band-faults), never rejected or clamped; `profileFaultKinds` is the ONE
    helper (`profileFaults`' kinds plus, for a straight run, `curveFaults`' `runs-off`/`cuts-through` — the panel's oversized-bit
    refusal, R6.1), read by `profileDesignFaults` and `carryText.faultKeys`. **Untouched entries return EXACTLY through the
    exact-entry map** (`restoreProfiles`, from `PartCarry.originalProfiles`, only in a kept frame, inv 56): a returned profile
    whose world form on the NEW part equals an original's (`sameWorldProfile`, stations within 1e-9; never `sameProfile` on the
    stored fields, whose station `from` the design form does not carry) is restored as stored, id and ends; so is one equal to an
    original's world form on the ORIGINAL part (the model echoed the old numbers onto a resized part; chunk 2 Ruling 10,
    spec §3.4 "a full-length run stays full-length"): its THROUGH ends follow the new extent and a stop keeps the end it is
    measured from (the accepted cost, Ruling 16: a stop the model meant to keep at the same world place on a resized part moves
    with its end, and the change list shows only the size). Every entry restored, the ORIGINAL order is kept. **Except a part
    whose ORIGINAL had curves, or any part with a two-side run: its profiles stay CARRIED** (inv 56; decided ONCE on the original
    by `carriedFeatures`, `featureCarry.ts`, AI-curves B1, B10 — `carriesProfiles` is read on an ORIGINAL board only, `twoSideRun`
    on a stored one; `documentToDesign` shows it `profiles: []`, `profileDesignFaults` skips a name in `carried.profiles` (an
    attempt's set from `carriedInResult`) or a `twoSideRun`, and any the model returns are ignored silently, R6.3). A part the model curves in this response keeps its
    profiles AUTHORED and judged (`profileFaults` reads `b.curves`). `turnCandidates` re-stores an authored part's profiles per turn (`worldProfiles` then `profilesFor` with an
    exact set and `known`; ids by index, then `alignedTo` adopts the representative's, inv 40). The done view's change list
    words profile changes (`diffDesigns` `'profiles'` lines: added, removed, or `now …` for size, fillet, depth, facing and run;
    a stop that stays stopped judged by its STORED ends, Ruling 14); the kind words have ONE home, `PROFILE_KIND_WORD`
    (`profiles.ts`; `PROFILE_KIND_LABEL` derives the panel's), Roman ogee keeping its capital.
    **Generate and Refine AUTHOR curves in WORLD words through `curveWorld.ts`, the ONE converter** (AI-curves, spec 2026-10-31,
    fu 363; untouched curves return EXACTLY; a strict fault is KEPT and fed back; a part with a curve no world form expresses
    keeps every curve carried; a part that already had curves keeps its profiles and bands carried, decided once on the ORIGINAL
    (`carriedFeatures`, B1, B10); an attempt's faults skip what IT carries (`carriedInResult`, by stored id, kept parts on their
    own records; final review I1)). `curvesFor(b, entries, exact?, known?)` stores the design's `arch`, `bow` and `corner` kinds of
    `angles` (inv 48) through the presets' writers (`archCurve`, `bowCurve`, `cornerCurve`), in `sortCurves` order;
    `worldCurves(b)` is the reverse (canonical order, the through direction written `+`, a corner's faces in DIRS order) and
    returns null for a curve no preset reads or a bow whose span is not its edge's length — that part's curves are CARRIED
    (`curvesCarried`); `sameWorldCurve` is THE exact-entry match (an arch's stations and rise within 1e-9, a bow's rise and a
    corner's radius exact). **An arch:** `dirs[0]` is its edge (the stored `side`), `dirs[1]`'s axis is `through` (its sign
    ignored), the third axis is `along`; its world stations cross through `fromWorldOffset` (inv 44) and are stored from the
    NEARER end (ties `min`; one past an end is measured from the other), on the hole grid unless exact; a rise within 1e-9 of half
    its own written span stores a Half-round notch (rise = half the STORED chord). `known` holds each stored arch's start, its
    arc's `to`, and `dim −` each (start alone lets a reversed far end drift an ulp). A bow is stored at its edge's length (P2); a
    corner's `uFrom`/`vFrom` come from its faces' sides. **A SHAPE fault** — the loader's drop rules judged on the STORED values
    (the half-circle through the loader's own `halfCircleSlack`; a rise past the bound by no more than the slack is HELD to it, as
    the loader holds it), a bad or same-axis direction pair, a non-finite or unstorable number, an end not past its start, a rise
    or radius not above 0, a span that rounds to 0, AND a curve `profileOf` would move into `profiles` on load (a corner through
    the length or width: `… round an edge with a profile (a roundover) instead`) — rejects the part, reason `'curve'`. **A STRICT
    fault** (`curveFaults`) is KEPT and fed back (`curveDesignFaults`, `'curve-fault'`, one per part, curve and fault kind:
    `message` in WORLD words throughout — the curve's edge, the end it runs past through `localToDir`, and its world values in
    decimal inches, so two curves of one kind on one edge key apart —, `shown` in bench words; `problemKey` and
    `collapseViolations` key it by message), never rejected or clamped; a name in `carried.curves` is skipped (its faults reach
    only `carriedSummary`). **Untouched curves return EXACTLY** (`restoreCurves`, from `PartCarry.originalCurves`, only in a kept
    frame, inv 56): a returned curve whose world form equals an original's on the NEW part, or on the ORIGINAL part (an echo
    onto a resized part keeps its stored `from` and `start`), is restored as stored — except a BOW, matched only on the new part,
    so an echoed bow follows the new length (B6); every curve restored, the original order is kept, else `sortCurves`. **The
    carried decision (B1, B10):** made on the ORIGINAL part, in `featureCarry.ts`. `carriedFeatures(original)` (`carriedAmong`
    over its flat parts) names the original's flat parts whose curves are carried (`curvesCarried`), whose profiles are carried
    (the original had curves or a two-side run) and whose bands are carried (the original had curves and bands); `run.ts`
    computes it once per Refine for `preexisting` (the original's own faults), and `carryText.faultKeys` and `diffDesigns` read
    it. **An ATTEMPT is judged by `carriedInResult(authored, kept)`** (final review I1, spec Amended A17), never by the original's
    names: it reads the converted design's per-part `carry` through the same predicates `convertPart` stores by
    (`curvesCarriedBy`, `profilesCarriedBy`, `bandsCarriedBy`; bands named only when there are some), resolved to the RESULT's flat
    names through `designToDocument`'s `authored` index, which keys each part's `carry` by the STORED ID it was minted with — so a
    placement the model adds to a carrying definition, or a second part it gives a carrying part's name (deduped by the load
    gate), is covered. Refine's KEPT parts never pass through the design and are judged on their own stored records
    (`carriedAmong` over the kept flat parts, `EvaluateOpts.keptCarried`). `evaluateDesign` passes the set to
    `profileDesignFaults`, `bandDesignFaults` and `curveDesignFaults`; Generate's design carries nothing, so nothing is carried. A curved
    original's profiles and bands stay carried even when the model removes every curve (it never saw them); a part the model
    curves in this response keeps them AUTHORED and judged. Showing them on an already-curved part is fu 631; a carried
    non-preset curve can still raise a check fault the model cannot see (fu 632). **Linking (B4, B11):** `alignedTo` re-keys
    curve ids to the representative's (index-wise `sameCurve`), and `turnCandidates` re-stores an arched-only part's curves per
    turn (`worldCurves` then `curvesFor` with the exact set and `known`, `archStations`; a turn whose curves fault gives no
    candidate); a part with carried curves takes no turn; one with curves AND profiles or bands turns since fu 634 (each feature
    re-stored on its world form; measured to build the same wood, edges and strips), and an arch stored
    from its FARTHER end cannot link through a turn (fu 635). **The change list:** `diffDesigns` `'curves'` lines (added,
    removed, `now <rise>`, `now from a to b` — a span line only when the stored key AND the world place or extent differ,
    Ruling 14's rule —; a notch that stays a notch never prints its rise; none for a carried part); `KEEP_LINE` names curves. The
    prompt describes arches, bows and rounded corners, to be used only when asked or when the named style plainly has them, and
    advises keeping edging and edge profiles off curved edges.
    **On paper:** `DRAWING_CURVE_TOLERANCE` 0.001" and `DRAWING_CURVE_SEGMENTS_MAX` 96 (`curveDrawing.ts`;
    inv 47 for edges and silhouettes). **Part diagrams:** the waste is hatched in the through-face view (clipped to the part); a
    curve opens its through face's MIN view only when neither side exists, decided after holes' entry views; a sharp-vertex
    line is drawn only in the view of a face the vertex lies on, never along the outline's own edges; notes are
    `curveLineEntries` (`{ ids, text }`; a view lists the entries any of whose ids it draws, a curve run wholly off its face
    still in the view it opened); a part with no curves keeps its diagrams byte-for-byte.
    **`chamfer-full` (stopped chamfers, fu 275):** a chamfer End to end on a straight side is the same wood as an Angles chamfer;
    `profileFaults` decides it as an AUTHORING fault (an add is refused, an edit only when it ADDS one, a later one is KEPT and noted),
    and it never changes what builds: the chamfer still builds as stored.
    **A Bow or Rounded corner between the shoulders (fu 417, 2026-12-11):** `shoulders.ts` is the ONE shoulder home
    (`endShoulder(b, d, end, edge)`, `runOf(b, d, edge)`, numbers-only, measured from `d`'s MIN; the shoulder is asked for ONE edge,
    the face the curve sits on). A shoulder is read off the part itself, from three sources. (a) The part's stock-removing
    rectangular cuts that reach the end face, span less than the whole of `d` (a cut spanning the whole of `d` is not an end cut,
    and is left out of the agreement set too) and reach the curve's edge: at least one, ALL sharing one inner bound along `d`, and
    the stock left in the end slab one rectangle (a tenon) or nothing. This admits joinery's mortise-tenon, a hand-cut tenon of
    that shape, a stopped dado's notch on the curve's edge and a hand end-rabbet on that edge alone; it refuses box-joint sockets
    (the remainder is in pieces), a full-length rabbet or groove along a long edge, a notch on the opposite edge and a half-lap that
    leaves the curve's edge whole. A plain dado leaves nothing on the rail, so it gives no shoulder. (b) A stored rect tenon (a
    square end), faulted or not; it is edge-blind on purpose (bowing into a tenon would fault it). (c) A stored round tenon (`shoulderAt`), faulted or not. Two sources that disagree give no
    shoulder at that end. A part with no cuts and no tenons has none, without work (the byte-for-byte path). **Where a curve
    sits** is `bowPlace` / `cornerPlace` in `curvePlace.ts`: a Bow reads `edge` (whole edge, no shoulder: today's Bow),
    `shoulders` (its extent, mapped to MIN-measured coordinates, equals `runOf` within `CURVE_EPS`, and the part has a shoulder),
    `across` (start 0, the extent passes a shoulder: a Bow added after joinery, or saved so; R9), `short` (start 0, the extent
    passes no shoulder and is not the whole edge: today's resize note, on a shoulder-free part or a part whose shoulder the Bow
    stays inside) or `literal` (a non-zero `start` that misses the run); a Rounded corner reads
    `corner`, `shoulder` (its offset along `start.dim` is `endShoulder` of that stored end, on the corner's OTHER edge, the face
    its arc meets) or `literal`. `bowFields` reads a Bow at any start offset and from either end (`BowFields.start`, present only
    when non-zero; `from: 'max'` no longer implies the whole edge), `cornerFields` a corner at an offset along u or v
    (`CornerFields.start`); both are `curves.ts` readers and never see a shoulder. **Same-numbers rule:** a shifted curve reads as
    a Bow or corner only when it lands on the shoulders EXACTLY; otherwise it is read literally, with its start stated, at its
    stored place. **Every Bow write takes the run** (`bowOnRun`, `defaultBowOnRun`, `defaultCornerOnRun`, `defaultCornersOnRun`,
    `curveAsOnRun`, in `curvePlace.ts`): a Rise, Through or Side edit, the Bow preset, a kind change to Bow and the corner writers
    write over `runOf` (shoulder to shoulder, or to the edge's end where an end has no shoulder), so no edit stretches a Bow across
    a tenon, and on a part with no shoulder the write is today's, to the byte. A Bow already over the run, rewritten at the same
    rise, comes back as the SAME stored numbers (the run's ends are stored as the stored ends when within `CURVE_EPS`), so it makes
    no undo entry. A LITERAL Bow or corner keeps its stored `start` and span under every edit; only the edited field changes. **A Radius edit keeps a
    corner's place (R10):** when the corner's flags are unchanged (`cornerOnRun`), its `start` is kept exactly as stored for every
    place, a no-`start` corner on a tenoned end included; only the Corner select, the presets and a kind change place a corner at the
    run's end.
    `bowCurve` / `cornerCurve` take an optional `start` (none: byte for byte as before). **Unjoin:** the writer stores the
    shoulder's own numbers, so `start - amount` is exactly 0 after unjoin and `gateUnjoin`'s exact curve comparison passes
    (measured on 18 imperial and metric cases, tenoned at either end and both: max |shoulder - start| = 0;
    `generate/joints/bowShoulders.test.ts`); unjoin and the gate are untouched. **Nothing about a shoulder is stored**: no field
    marks a curve as between the shoulders; it is derived on every read, so it follows an unjoin, a hand edit or a stretch.
    **The model-facing readers stay strict:** `curveWorld.ts`' `worldOf` returns null for a Bow or corner that bears a `start` or
    is short, as it did before this widening, so Generate's and Refine's design form, `curveDesignFaults.ts` and Refine's curve
    carry (`generated.ts` `restoreCurves`) produce byte-identical output (pinned by test). **PROHIBITION: `curves.ts` never imports
    `shoulders.ts` or `curvePlace.ts`** (the cycle `curves` -> `shoulders` -> `cuts` -> `curves` changed what the biscuit modules
    computed at load: 155 tests broke); every run-aware writer and reader of place lives in `curvePlace.ts`. **PROHIBITION: never
    store a shoulder or a "between the shoulders" marker, and never widen `worldOf` to a `start`-bearing curve.** A corner with a
    `start` never collapses (R11): four Rounded corners on a part tenoned at one end (two at the shoulder, two at the plain end),
    or at both ends, are separate lines, never "Round all four corners".
    **A chamfer's RAMP stops (fu 893, schema 78, spec `2026-12-20-sloyd-ramp-stops-design.md`) are `ProfileCut.runout: 'ramp'`,
    carried into the view ONLY by `profileSpan` as `CurveSpan.ramp` (the length L = 2 × the larger leg, derived, never stored).**
    Beyond each station by x in [0, L] the waste is the section scaled toward the arris by (1 − x/L): one convex tetrahedron per
    stop (inv 48), its planes untagged (a plain cut: it creases and takes a flat normal). Every reader of a span that applies a
    run-out branches on `ramp` beside `square`: `runoutPieces`, `profileWasteTester` (the oracle), `profileAirTester`,
    `runoutReach` (= L). Chamfer only, on a run with a station end (the loader DROPS any other; the store's add and update
    normalise through `keptRunout`; the Profiles row carries the stored key through every rebuilt edit). **On a swept-shaped or
    two-side run (fu 1134 (b), spec `2026-12-21-sloyd-swept-ramps-design.md`) a stop builds its ramp where the stop's model chord
    is STRAIGHT:** `stopRampPieces` in the stop's own frame (`StopFrame`: x along F away from the run, s along N in from the
    edge), the length and shape read ONLY through `stopRamp` (the reader `profileSpan` uses too); `sweptAirTester` applies the
    same scale past a ramped stop (no rounded band cap there) and the footprint tests reach max(reach + BEARING, L). A B1 station
    (a through end rounding a corner arc) keeps the router's run-out. A stop whose chord is an ARC on the judged OR the built path
    (`PathEnd.onArc`, set only by `stopEnd`) is the AUTHORING fault `ramp-swept` (decided on the shape in `profileFaults`, never
    in a straight or phase-1 judgement, so a ramp never changes a stop's fallback; a stored one is noted, that swept stop builds
    the router's, and a fallen-back one's view span carries no ramp; a fallen-back run with both stops straight carries it,
    since a2's straight ramp is exact there). `runout` is in `PROFILE_FIELDS` (inv 40) and `curveValues` appends `,ramp:L`.
    **A LAMB'S TONGUE (fu 1134 (a), schema 80, spec `2026-12-20-sloyd-lambs-tongue-design.md`) is `runout: 'tongue'`, carried by
    `profileSpan` as `CurveSpan.ramp` (L = 3 × the larger leg) WITH `CurveSpan.tongue: true`;** every ramp reader reads it as a ramp of
    that length, and only the shape asks `tongue`: `stopScale` is the ONE home of a hand stop's scale (the ramp's 1 − u, the
    tongue's (1 + cos πu)/2), `tongueSlabs` its slab count; `rampPieces` builds it as convex slabs (inv 48) whose chamfer-face planes
    carry their section-edge index, so a2's smooth-pair rule joins the slabs to each other and to the band (no facet line, inv 16),
    and `runoutNormals().lineNormals` gives the true surface's normal. On a swept run the ramp's rule holds (fu 1134 (b)): built on a straight stop chord, `tongue-swept` on an arc one.
    `curveValues` appends `,tongue` after `,ramp:L`. From schema 80 an unknown `runout` STRING refuses the project (`refuseProfile`).
    **A SPLINE segment (fu 364, spec `2026-12-21-sloyd-free-curves-design.md`) is built AS ITS CHORDS:** `localSegments` emits a
    stored `{ type: 'spline', to, through }` as consecutive `LocalSpline` pieces (`splinePoints`: the natural cubic through the
    previous point, `through` and `to`, chord-length parametrised, each knot exact, each chord's sagitta within `CURVE_TOLERANCE`,
    at most `SPLINE_CHORDS_MAX`), and every exact reader (distances, hits, waste, clip and split, faults, holes, joinery) reads
    them as straight pieces, so what is judged is what is built; only a join INSIDE one spline is smooth (`curveOutline.smooth`,
    no edge line, inv 16; shading interpolates the neighbours' normals). An outline the loader DROPS (a crossing, a fold onto a
    point, no area) is decided by ONE predicate, `outlineDropped`: the loader drops on it and `curveFaults` reports it, alone, as
    `crosses-itself` for a curve holding a spline, so no writer stores what a load would lose. The Free curve kind is read only by `freeFields`
    and written only by `freeCurve`. No profile or band follows a spline chord (`free-curve`; `OutlineChord.spline`).
    A TRACE on the next face (fu 366, compound curves spec C1–C6) — an Arch's, notch's or Free curve's twin reflected across the
    plane where the part's two cross dimensions swap — is written only by `tracedCurve` (through the kinds' own writers) and found
    only by `tracedTwin` (exact, `sameCurve`, on either diagonal: a mirrored leg's pair sits on the other); it is an ordinary
    curve, never a link. A trace that would fault on its part is withheld (no button), never offered and refused. A traced pair, both unfaulted, is ONE bench
    line, collapsed only in `curveLineEntries`.
    A HANDHOLD (fu 1146 (b), handholds spec H1–H10) — a slot with round ends cut right through a part, an INNER loop — is the
    stored form `[line, arc, line, arc]` with its arcs half circles bowing OUTWARD; it is written only by `handholdCurve` and read
    only by `handholdFields` (the writer's exact form, else null). The winding is the trap: arcs bowing inward build a rectangle
    with two half-round bites and NO fault, so no other code builds the loop. It has no side placement: no Kind select, no
    conversion to or from a side curve, no design form (a part holding one is carried).
    A RECESS (fu 365, recesses spec R1–R13, schema 82) is a handhold form carrying `recess: { face, depth }`: routed that deep into
    that face of `through`, its floor flat. `recessView` is THE place it becomes geometry (a square span marked `recess`), read by
    `boardBodies`, `holeFaults`, `snapPoints` and the part diagram; `jointSpan` (a square span NOT marked `recess`) is what those
    readers skip as a joint's waste, never `squareSpan`. A recess reaching the far face is `too-deep`; a mirror along `through`
    flips its face; a malformed one drops the WHOLE curve on load (dropping the field would cut it through).
    A CUT-OUT (fu 1150 (c), cut-outs spec C1–C12, schema 83) is a rounded rectangle: `[line, arc] × 4`, quarter arcs stored by
    `radius`, bowing outward by the handhold's winding rule; written ONLY by `cutoutCurve`, read ONLY by `cutoutFields`, and
    `cutoutFits` is THE bound (a radius above zero, each straight side longer than `CURVE_EPS`) shared by the row and the reader,
    so the loader never drops what the row stored. With `recess` it is a POCKET; the loader keeps a recess only on a handhold's
    or a cut-out's form. SQUARE CORNERS (fu 1154 (a), square corners spec S1–S9, schema 85) are a cut-out with radius exactly 0:
    four lines, never a zero-length arc, written by the same `cutoutCurve` and read by the same `cutoutFields` (the writer's
    exact form only; `cutoutFits` takes 0 or a radius above `CURVE_EPS`). Its corners are its snap points (each line's start;
    no other curve's lines offer any); a round floor on it is `floor-too-big`; `openingCurve` refuses it (a bearing cannot follow
    a sharp inside corner), and a run round it faults `square-opening`, decided by `squareOpening`.
    A PROFILE ROUND AN OPENING (fu 1150 (b), no schema change): a run `{ around: <curve id> }` round a handhold's or a cut-out's
    mouth. `openingCurve` (`profilePath.ts`) is THE predicate for what it may run round (a curve through the thickness, cut
    right through or recessed FROM the profile's face, a handhold or cut-out form, no curve fault); a run whose curve fails it is KEPT and faulted `no-opening`, one whose
    curve is gone is DROPPED on load. Its path is the opening's own chords (wound with the wood on the left), with an EMPTY
    `cover` and `opening` set: every path reader takes the chords from the path, never from `faceOutline`'s outer loop through
    `cover` (`sweptEdges.ts` read the cover and crashed the viewport on the first add). Every copy that mints fresh curve ids
    carries `around` to the copy's id (Duplicate and Copy in a row: `copyBoard`; `alignedTo` re-keys across parts); the tree's
    own copies keep ids. The rest of the face is `restPieces` (the outline's convex pieces minus the convex wave), so bodies stay
    convex (inv 48). ROUND A RECESS'S OR POCKET'S MOUTH (fu 1156 (a), no schema change): the opening's own region is one more
    `restPieces` piece (wood right through) and the curves loop then carves the pocket through `recessView`, as on a plain
    pocket; the run's depth DOWN THE WALL (`reachDepth(p)[1]`, never the reach) must be LESS than the recess's depth, else it
    is KEPT and faulted `past-floor` (builds nothing).
    RUNS ROUND OPENINGS THAT MEET (fu 1156 (c), (d), no schema change): two `{ around }` runs round ONE opening on one face
    are an `overlap` (each names the other; opposite faces are not; runs round different openings are never compared through
    the chord path, which shares no chord between them; their bands are, below). A run whose band, at the BUILT reach (`bandReach(keptSection)`),
    reaches ANOTHER opening open on its face (every other inner loop through the thickness, every recess open on that face;
    closed containment both ways, so touching meets: no wall) is KEPT and faulted `meets-opening` (builds nothing); the ONE
    test is `bandMeets` (profiles.ts). Convex band pieces against convex openings need no edge-crossing test: the band's wave
    holds the opening's corner or the opening holds the wave's. Every writer refuses what it would add (`profileAddRefusal`,
    `profileRefusal`, `curveEditRefusal`); an opening preset stopped only by a profile slides to a quarter (Curves, R6).
    BANDS THAT MEET (fu 1166 (a), (b), no schema change): a run round an opening whose front, at the profile's own reach
    (`openingFront`), overlaps the front of a run round ANOTHER opening on its face (`convexOverlap`; both are faulted), or comes
    nearer than an outer edge profile's reach to the outline that profile covers (`nearCover` over `coverage`, read straight
    where the profile falls back to straight), is KEPT and faulted `meets-profile` (builds nothing). Touching is allowed: a
    ridge is left, no wood is cut twice. The OUTER profile is never faulted for it, so no edge profile's judgement depends on a
    run round an opening, but for `harmFaults`: a stop that would meet the band only by FOLLOWING its curve runs straight.
    A ROUND FLOOR (fu 1158 (a), schema 84): a recess's `floor` (radius r) turns its walls into its floor on a quarter round
    (a core-box or bowl-and-tray bit). `recessView` carries it on the span (`CurveSpan.floor`); `floorPieces` (bodies.ts) is
    the ONE place it becomes geometry: each `splitPieces` cell stays ONE convex piece, every wall plane joined by that plane
    shifted inward along each chord of the quarter round (`arcChords` at the curve tolerance), the floor slab unchanged — no
    layers (inv 48). Its faces carry `cove: <curve id>`; two faces of one cove meet without a crease (`covePair`), stage 1
    of `curvedEdges` skips them, so a floored recess draws only its mouth (inv 16); its suppressed seams are NOT a profile's
    joins (`smoothJoins` leaves out a `cove` face, as it does a round tenon's: `profileSilhouettes` assumes a profile). The
    bound is `floorBound` (a handhold's width / 2, a cut-out's corner radius) and the depth: past either, KEPT and faulted
    `floor-too-big`, built as stored; every writer refuses it. A mouth profile's `past-floor` compares with depth − r.
    ROUND STOCK (fu 477, `docs/superpowers/specs/2026-12-22-sloyd-round-stock-design.md`) is no new kind of part and stores nothing of
    its own: `roundStock.ts` is its ONE home. `roundOf` recognises it on the geometry VIEW (straight profiles are its curves there, so a
    stored part and a diagram's view read alike): width = thickness and exactly four straight profiles along the length, one per long
    edge, each an unfaulted, unstopped roundover with no fillet and half the width (1e-9). `curveLineEntries` claims the four BEFORE a
    face's four edges and says them once (`Turn it round, 1" diameter, end to end`); the Plans key reads the entry's `round`. The store's
    one writer is `setRound` (turn, another diameter, square again): a new diameter keeps the part on its centre line in the WORLD
    (`resizedSection`), and every linked copy on its OWN (the section is the Shape's, the corner is not, inv 45), the legs following as for
    any section edit; a SEATED rung is re-fitted in the same edit (`writeRefit`, as a typed depth), since its shoulder cleared the legs at its
    old section only (measured: 1" to 1-1/4" stood 0.016" in a stool's leg, and no check said so); it refuses only a fault it ADDS. A
    long-edge chamfer whose flat lies outside the circle (an octagon's just touches it) is dropped by the turning; a bigger one is kept. Typing Width or Thickness alone leaves four ordinary roundovers.

54. **`banding.ts` is the ONE place band numbers are computed** (core size, strips, tape runs, faults; edge banding spec §3).
    The cut list, nesting, Buying, Properties' and the Materials dialog's refusals, and Curves' band refusal all read it;
    nothing else derives a band number. It imports `document` modules only (no `units`: `cutlist.ts` and `purchase.ts` format,
    inv 52), and its results are memoised per (part object, band types array object) and deep-frozen: never mutate them.
    **The model is the FINISHED size; the cut list prints the CORE** (the finished part minus its unfaulted bands'
    thicknesses; the corner rule never changes the core) — drawings, snaps, checks, section caps and every geometry reader
    stay on the finished part, and the bodies are untouched (splitting them is fu 397). Nesting lays out cores (`cutStock`,
    whose core copies carry `bands: []` so nothing subtracts twice). **A faulted band adds nothing** — no core reduction, no
    strip, no tape — and prints its band line with `— check: <words>` (`bandFaultText`, the one home); `too-thick` faults only
    the bands WITH thickness; a part with no `faceOutline` faults every band `no-side` (fu 396). Authoring refuses an ADDED
    (side, kind) fault, decided before any mutation (the Banding selects and `Band ▾`, the Materials dialog judged against the
    STORED band types, Curves naming the band — a preset that would add one is withheld); a fault a later edit causes is
    KEPT. **Bands are flag-flipped through mirrors** (`mirrorBands`/`lowerBands`, inv 44) and shared through links (inv 45).
    **Generate and Refine AUTHOR bands in WORLD words through `bandWorld.ts`, the ONE converter** (AI-bands, spec 2026-10-23, chunk 1): each part of the design carries a `bands` array (`WorldBand`: `edge`, a world direction, and `edging`, one of `edgingKeys(catalog, bandTypes)` — `veneer` (the built-in Iron-on), the project's other band types by id, then `solid <id>` for every solid material in the catalog — a closed enum in the schema, checked again by `parseDesign`). **`mintBandTypes` is ONE design-wide pass**, run in `designToDocument` before any part converts, against the catalog `parseDesign` judged the keys by (built-ins plus the project's customs): `veneer` is the built-in, a type id is itself, `solid <m>` reuses the project's first solid type of material `m` at 1/4in, else mints ONE `<Label> edging` (unique by `freeName`) however many keys name it; a Refine echo names type ids and mints nothing. **The type list is threaded through every path**: `designToDocument` always sets `bandTypes` (the minted list); plain Refine keeps `out.doc.bandTypes` and joined Refine `jo.result.doc.bandTypes`, never the original's (the load gate would drop every band naming a minted type). `bandsFor` stores the bands canonically, directions through `dirToLocal`/`localToDir` (inv 44); a SHAPE fault (an edge on the thickness axis — a broad face —, two edgings on one edge) rejects the part, reason `'band'`; a band FAULT (`bandFaults`) from the model is KEPT and flagged (`bandDesignFaults`, `'band-fault'` violations: the edge in world words in `message`, as the bench names it in `shown`; `problemKey` includes the message and `collapseViolations` groups band-faults by message minus the part-name prefix, as for holes), never rejected. Refine reads a part's bands with `worldBands`; an untouched band comes back exactly because canonical bands of the same sides and types ARE the stored ones (no exact-band map). **Except on a part whose ORIGINAL had curves: its bands stay CARRIED** by flat name in the original frame (inv 56; decided once on the original by `carriedFeatures`, AI-curves B1, B10, an attempt's
    faults through `carriedInResult`; `documentToDesign` shows it `bands: []`, and any the model returns are ignored and mint nothing), and **such carried bands are judged only by `carriedSummary`, never fed to the model** (`bandDesignFaults` skips a name in `carried.bands`; final review I1). A part the model curves in this response keeps its bands AUTHORED and judged (`bandFaults` reads `b.curves`). **`cornerRule` is CARRIED on every banded part** (it is not in the design). The done view's change list words band changes (`diffDesigns` `'bands'` lines, type names from the AFTER document). **joinery rules out only the joint kinds a
    band is in the way of (inv 41); Repair accepts them** (joinery-features chunk 3). **A strip, a tape run and a glue line
    count only the VISIBLE run** (`visibleRun(part, side, t)`, P12 as amended, the one decision, from the part's stored
    rectangular cuts with no knowledge of joints): a qualifying cut covers the part's whole thickness, touches the side and
    reaches THROUGH the band (`t` the band type's thickness, tape included; a thickness-0 tape: any positive depth), reaches
    an end of the run and has extent > 1e-9 along the run and across it; the run ends where such cuts end. A shortened end
    starts at `givesWay ? max(lo, tn) : lo` (`tn` the neighbour's thickness: a cut shallower along the run than the
    neighbour still gives way to it) and has no mitre and no mitre glue line; a run
    with nothing left after give-way makes no strip, tape run or glue line, and a mitre line whose core corner lies inside
    a removed stretch is not drawn (F1). Tape: a LINE chord is clipped against the qualifying rectangles, an ARC chord counts
    whole (an over-buy, fu 418). The core, faults and corner words are unchanged (a band with no visible run still reduces
    the core). So a tenoned edged rail buys its plain length, and a HAND notch at a banded end shortens its strip too (a
    change for existing documents, §4.4; no existing test's number moved). Under Mitred a corner is mitred only where a mitre can be cut: a corner where either band is shortened, or where a
    strip's mitred inner edge would be ≤ EPS, is joined as under Long there (`endModesOf`, fu 419). A strip row
    is numbered in the ONE series but carries no `boardIds` (its ids in `stripIds`): every reader of a row's parts must
    handle an empty list, and `planBalloons` SKIPS it (never a hidden part). A band-free document's cut list and Buying are
    byte for byte as before (`bandFreeIdentity.test.ts`, FIXED ids: `nesting.ts` breaks ties by id string).
    **On screen and on paper (chunk 2):** `glueLines` (`banding.ts`) is the ONE glue-line geometry (unfaulted SOLID bands only, both
    broad faces; a strip that runs through draws full length, one that gives way or any under Mitred core corner to core corner, a
    mitre line once — on the long strip when it is solid; since joinery-features chunk 3 every line follows the visible run, P14).
    It is the DECISION; what is DRAWN is `bandGlueLines` (`glueSeams.ts`, fu 1098 (b)): each run line is the seam plane sliced
    through the part's own bodies (`sliceOutline`) within the decided run, so it stops at a notch's, hole's or dado's rim and
    runs down its walls and over a floor, never across air (inv 16); a wall at a run end is not drawn; mitres as decided; an
    unbroken run draws exactly the decided lines. Plans and the viewport read `bandGlueLines`, never `glueLines`. The viewport paints a band by MOVING triangles that lie on the side's
    outline stretch into material groups 6+ (`bandedMesh`, float32 tolerance `8·2⁻²³·max(extents)`) — never by recolouring a
    material slot (a slot holds dado walls, hole facets and seams) — and leaves `bodyMesh`/`partMesh`/`boardBodies` untouched; a
    banded part's bodies all draw through `bodyMesh` (pinned equal to BoxGeometry's UVs). A faulted band paints, draws and marks
    nothing but is still keyed (` — check the cut list`) and noted. Band types reach `drawView`, `partFeatures` and
    `buildDiagrams` as an OPTIONAL argument; with none, every output is byte for byte as before. A banded part's diagram is drawn at
    the FINISHED size (fu 395(1)) with `bands` marks and `bandNotes` (the band line, then `coreNote`) on its first thickness view.

55. **`hardware.ts` is the ONE place hardware is counted** (hardware spec §3). A part's entry counts once per PLACEMENT (`holdersOf`'s own walk
    with `placementsOf`; its agreement with `worldParts` is pinned by the oracle test), an assembly's once per placement of its definition (`placementsOf`: a nested assembly counts once
    per placement of every ancestor), the project's once. **Hidden parts count** (inv 43: hidden-ness is view state) and `explode`
    changes nothing. Every reader — the cut list's Hardware section, Buying's Hardware block, Properties' copy note, the dialog's
    `Used by`, the weight's hardware term (inv 63, fu 522) — reads `hardwareTotals`/`hardwareUsedBy`; a SELECTION's hardware
    (Properties' weight) is `selectionHardware` (its covered holders' stored entries, each occurrence once, through `holderEach`), and the
    biscuit sizes paired with no marked type are `unmarkedBiscuitNames`, both in `hardware.ts`; nothing else counts. **Hardware never groups the cut list** (the row
    describes what is cut, inv 18), never touches geometry, bodies, edges, drawings or meshes (a document with no hardware types and
    no entries gives today's cut list, Buying, drawings and meshes byte for byte, `hardwareFreeIdentity.test.ts`), and never enters
    `boardUVSignature` (inv 15). `hardware` is a SHARED field in `LINK_FIELDS` (inv 45): stored once on the Shape, so two parts
    that differ only in hardware do not link, and `linkPlan`/`linkByRole` judge by `sameShared` alone. It has no mirror pair (no side,
    no position) and is absent from the reorient predicate (inv 2). Entries are at most one per (type, row) per holder in canonical order
    (ascending `type`, typed before linked, then `row`) and carry no id of their own; counts are whole, 1..`HARDWARE_COUNT_MAX` (999) and fields REFUSE out-of-range input,
    never clamp. **Every `Definition` copy carries `hardware`**: `copyDefinition` (joinery's split of a shared definition),
    `makeUniqueItem`, `repairTree` (runs on every load; losing the field strips assembly hardware after validation),
    `ungroupItem`; `generated.ts` and Group write `[]`. **Ungroup merges the dissolved assembly's hardware into its parent by adding
    counts per type, so every total is unchanged (inv 46), and is REFUSED when a merged count would exceed 999** (P1: the loader
    would drop it; the refusal is silent in the UI, fu 410). **Reads of a holder's list go through `holderHardware`, which returns the
    STORED array for every target, never `resolveBoard`'s copy**: a selector that returns a fresh array per call crashes React
    (`getSnapshot` must be cached; found live on a shaped part, `c9d5c08`) — return the stored array or a frozen empty one. **Hardware
    types** are per document (`hardwareTypes`, ids in the document id scope, inv 33), have no built-in, are KEPT when unused, are
    deleted only while no placed holder uses them (`Used by N`), and carry free-text names that are never parsed (no `units` edge,
    inv 52). Prices are dollars per pack in the document; Buying rounds packs up and leaves unpriced types out of the total.
    **Joinery and Repair accept hardware projects** (the write-back keeps `hardware` through changed-fields-only edits, inv 46);
    **Refine carries hardware on parts and assemblies** (by flat name; a PART's hardware is read from the RESOLVED flat part, so a shaped
    part's Shape hardware travels with it; only an ASSEMBLY's hardware reads the STORED document's definitions, P2: `flatDocument`
    empties `definitions`; inv 56) and carries types and the project's hardware into the refined project before `migrateDocument`. Generate
    never writes hardware (`DESIGN_SCHEMA` byte-identical, fu 322). Load order: materials, band types, hardware types, parts/shapes/
    definitions, the project's `hardware`, `pruneMaterials`.
    **A hole row's hardware is LINKED, never recognised (hardware from holes, schema 36; spec `2026-11-01-sloyd-hardware-from-holes-design.md`):** a part's
    entry may name one of its own rows (`row`, the row's id; a Shape's against the Shape's `holes`), its `count` then PER HOLE, or per group of `per` holes (`HardwareUse.per`, fu 666, schema 55: an integer 2..999, only on a link, ABSENT = per hole, never stored as 1; the loader drops an entry with a malformed `per` or a `per` on a typed one) (count 1..999, refused out of range);
    `hardware.ts` multiplies by the row's `count` at read time (`linkedCount` = `count × ⌈row.count / (per ?? 1)⌉`, rounded UP per row; the Hardware line reads `1 per 4 holes × 6 holes = 2, rounded up`; `groupSignature` carries `per`; the where-used text adds ` (N from holes)`, `fromHoles`) and nothing stores the product.
    **PROHIBITION: never store a linked count's product. `per group × ⌈row.count / per⌉` is computed only in `hardware.ts` (a group is `per` holes, absent = 1, rounded UP per row).** `row` is ABSENT on a typed entry, never
    `undefined`. Links exist ONLY on parts (a Board or a Shape): a definition's list and the project's never carry `row` (the loader drops it). `edit()`
    prunes a link whose row is gone (`pruneHardwareLinks`), in the same undo entry as the edit that removed the row. A plain copy's links follow its re-minted
    hole ids (`copyBoard`, a controller ruling at build (spec §6, Amended)). Refine keeps a link only on a RESTORED row (the same id) and `carriedSummary` names a dropped one,
    so a link never vanishes without notice. A LINKED count is never derived from hole geometry (dowel and cam types are COUNTED from recognised holes, never linked): the user links, the program multiplies. Generate never writes a link.
    - **A BISCUIT type is counted from the joints, not linked** (biscuits, fu 769; schema 42; spec C6). `HardwareType.biscuit?: '0' | '10' | '20' | 'H9' | 'FF'`
      marks a project's type that counts the biscuits of that size, ONE marked type per size (on load a later type marking an already-marked
      size loses its marker, the type is kept; the marker is never shown, set or cleared by the user: `hardwareTypesDraft.ts` `fromDraft` carries it
      through a kept row and `sameHardwareType` compares it, each pinned by a test). `hardwareTotals` adds, for a marked type, ONE derived
      where-used line, holder `Biscuit joints`, whose count is the number of PAIRS of that size in `biscuitJoints(flatDocument(doc))` (inv 68),
      added to any typed placements of the same type; every copy counts per copy, hidden parts count (inv 43), and an unjoined slot counts
      nothing. `hardwareUsedBy` counts a use while any STORED biscuit slot of that size exists, joined or not (ruling BI-R17: on a part of
      the project or of any definition, or on a Shape), so the dialog's existing delete refusal protects a marked type while its slots remain
      (a pair moved apart and back counts again, never with its type gone). With NO marked type, `hardwareTotals` never builds the flat document or runs the matcher (a biscuit-free project is the same
      path as before). It is the one hardware that is RECOGNISED rather than linked, and nothing is guessed: the size is DECLARED on both
      slots by the user's action and read back, never inferred from their numbers. **PROHIBITION: never store a biscuit count or any counted total; a biscuit type's count is computed only in `hardware.ts`, from `biscuitJoints`, and its size is declared on the slots, never recognised from their shape.**
      **Both kinds count** (butt biscuits spec §7, schema 43, inv 70): the `Biscuit joints` line counts the size's pairs in
      `biscuitJoints`, MITER and FACE (one biscuit per joined pair of either kind, one line per type, every copy and hidden parts
      included), and `hardwareUsedBy` counts a use while any biscuit slot of the size is stored, a miter biscuit slot or a FACE slot
      (`biscuitSlots`), joined or not, on a project part, a definition's part or a Shape. The gate is unchanged: no marked type, no
      matcher run. The PROHIBITION above binds both kinds as written.
      **Doubled joints are said, not stored** (fu 863): the `Biscuit joints` and `Domino joints` lines carry `rows` (`2 rows of 4 in each of 2 joints`,
      `biscuitRows.ts` `rowsNote`), read from the same pairs by `printedRows`, the Plans callouts' rule; absent when no joint is doubled, and the
      total is the pairs either way.
    **A DOMINO type (`HardwareType.domino`, ONE marked per size, schema 45, fu 899) is counted, not linked, as a biscuit type:** `hardwareTotals`
    adds one derived line, holder `Domino joints`, the recognised loose-tenon PAIRS `dominoOf` calls Dominos of that size (`dominoPairs`,
    every copy, hidden parts too, memoised per document); `hardwareUsedBy` counts a use while any mortise of that size is stored, joined or
    not (`hasDominoMortiseOf`: boards, definitions and Shapes), so the dialog's delete refusal protects it; no marked type, no `flatDocument`
    and no recogniser run (gated). **PROHIBITION: never store a Domino count; it is computed only in `hardware.ts`, and its size is declared on the mortises, never recognised from their shape.**
    **A DOWEL type (`HardwareType.dowel`, a DIAMETER in inches, ONE marked per diameter to 1e-9, schema 52, fu 677; the user's ruling: mark
    by diameter; dowel hardware spec §2) is counted, not linked:** `hardwareTotals` adds one derived line, holder `Dowel joints`, ONE dowel
    per dowel PAIR of that diameter from `dowelPairings` (`dowelJoints.ts`: every pairing of ONE or more pairs, so an apron with one dowel per
    end is counted although it is no dowel JOINT; every copy, hidden parts too; memoised; gated, no marked type, no `flatDocument` and no
    recogniser run); `hardwareUsedBy` counts a use while any single, blind, headless hole row of that diameter is stored (`hasDowelRowOf`).
    The planners that make pairs ADD the marked type (`newDowelType`, `<d> dowels`, pack 100, no price) in their SAME edit: Add apron (never
    Fit) and Dowel the miters. A type the user ALSO puts on a holder or links to a row is counted twice, as biscuits and Dominos (accepted).
    **PROHIBITION: never store a dowel count; it is computed only in `hardware.ts`, from `dowelPairings`, and a dowel type's diameter is declared on the type, never recognised from a part's shape.**
    **A CAM type (`HardwareType.cam: true`, ONE marked per DOCUMENT, a later one loses the mark on load, the type kept; schema 54, fu 600,
    the user's ruling R1: each DRILLED fitting is ONE set, cam + bolt, joined or not) is counted, not linked:** `hardwareTotals` adds one
    derived line, holder `Cam locks`, Σ over every placement of every part (project parts once, a definition's per `placementsOf`; Shapes
    resolved; hidden parts count) of `camPairRows`' cam-row counts (memoised; gated: no marked type, no part walked and no `camPairRows`
    call); `hardwareUsedBy` counts a use while any cam pair is stored (`hasCamPair`, placed or not). `addCamJoint` and the Cam lock preset
    ADD the marked type (`newCamType`, `Cam fittings`, pack 100, no price) in their SAME edit when none is marked, and never link a cam row
    to it (a link would count twice). Like the other derived lines it belongs to the project, never to a selection (`selectionHardware`).
    **PROHIBITION: never store a cam fitting count; it is computed only in `hardware.ts`, from `camPairRows`.**
    **The Hinge cup link (fu 665, 2026-12-10, the user's ruling R2; no schema change):** the Hinge cup preset links its row (`count: 1`
    per hole) to a type the user PICKS at add time (a project type, a new `Hinge` type from `HARDWARE_PRESETS`, or none); the row, the link
    and any new type land in ONE edit (`addHoleRows`' `link`); a type's name is never parsed.
    **Counted types are never linked from a hole picker (fu 1015 (a), (d), the user's ruling 2026-12-10):** `isCountedType` (a
    biscuit, Domino, dowel or cam marker) is the ONE predicate; a row's Takes and the Hinge cup link offer, and the Hinge default
    counts ("no types → New Hinge type"), only the OTHER types, so a cam joint's auto-created type never turns that default off. A
    link stored before the rule is still shown and removable, never dropped.
    **Remembered joint hardware (fu 1032, 2026-12-11; no schema change):** A NEW marked type's price, pack size and (biscuit, cam) weight may be filled from the browser's remembered joint hardware, in `edit()` only (`withRememberedHardware`); never a count. The store is `sloyd.jointHardware.v1` (`getJointHardware`/`setJointHardware`, `validateJointHardware`); matching is by marker (`sameMarker`, `rememberedFor`), never by id.
    **A bolt type DECLARES its length (fu 1093, schema 66; spec `2026-12-15-sloyd-bolt-length-design.md`):** `HardwareType.bolt`
    (`{ size: '5/16' | 'M8', length }`, inches) is written only by the Bolt and nut preset (a new, adopted or reused-undeclared bolt type)
    and by `relinkBolt`; it is a DECLARATION, not a counted marker (`isCountedType` false; the type is linked as any type is), kept
    through Materials & prices and the library, never shown or edited. `boltFit` (`boltHardware.ts`) is the ONE judgement of a linked
    bolt against its row (`'short'` below `Lmin`; `'long'` past `Lmax` AND past the preset's own pick; null otherwise or on a row no
    longer a bolt row), in the DECLARED size's table; the Holes note and `Use X bolts` read it. A type found by name that declares
    ANOTHER bolt is never reused for this one (its declaration wins over its name). A bolt's length is never recognised from a type's
    name (a type's name is still never parsed) or from a hole's shape; an undeclared type is never judged.

56. **A part Refine carries curves, carried profiles or carried bands onto keeps the original's posture and rotation (`frameFor`); a part whose only frame features are holes, authored curves and/or authored profiles and bands keeps it only while every world extent keeps its rank against the original's (ties allowed both ways) and its thickness's world axis is still a smallest extent (unless the original's thickness was not its smallest, and even then still a smallest among the axes the original TIED with it, fu 429). Never `orient` either otherwise.**
    The carry (`featureCarry.ts` `carryFromOriginal`, by FLAT NAME, onto the returned part in the ORIGINAL part's frame; refine-features spec
    §3) lands BEFORE `migrateDocument` (band types and hardware types through `designToDocument`'s `bandTypes` / `hardwareTypes` opts) and
    BEFORE `linkByRole`. `generated.ts` carries the facts as TS-only `PartCarry` / `AssemblyCarry` (never in `DESIGN_SCHEMA`, fu 322), and
    `convertPart` takes the frame from ONE decision, `keptFrame` (final review C1): the original's frame (`carry.frame`, set by `hasFrameFeatures`, which counts holes, curves, profiles and bands, never hardware) for a part with carried curves, carried profiles or carried bands (`carry.curves` is non-empty only when `curvesCarried`; `carry.profiles` only when the original `carriesProfiles`: curves or a run on two sides; `carry.bands` only when the original had curves and bands; AI-curves B2), always; for a part whose ONLY frame features are holes, authored curves and/or authored profiles and bands (all authored in world words, invs 50, 53, 54), only while EVERY world extent keeps its rank against the original's (`carry.frame.extents`): no pair of world axes strictly ordered one way in the original and strictly the other way in the result; a tie on either side may stay or swap (residual R1, superseding C1's thickness-only test) — AND (the tie clause, re-review) the world axis carrying `thickness` is still a smallest extent of the result (ties ok), unless the original's thickness was not a smallest extent of the original (an oddly encoded original, e.g. flat 20 x 1 x 3, stays as it was on an echo, fu 428 (9)) — AND (fu 429, 2026-12-09) that axis is still a smallest extent among the axes the ORIGINAL tied with it (`size[k] <= size[j]` for every `j` with `e[j] === e[k]`; implied by the first branch, so it bites only under the waiver): a flat L3 W1 T3 (world [3, 3, 1]) returned [3, 20, 1] was kept as L3 W1 T20 (20" stock), and is now oriented like its plain twin (upright L20 W3 T1). Without the tie clause an original tied at its smallest extent passes the rank rule whatever comes back: a 4 x 4 x 4 block returned 0.75 x 20 x 4 was kept as L 0.75, W 20, T 4 (4" stock), a 1.5 x 30 x 1.5 leg returned 1.25 x 30 x 1.5 kept width 1.25, thickness 1.5. Otherwise the model turned it: `orient` encodes it, the exact-row and exact-entry swaps are skipped (`restoreHoles` and `restoreProfiles` get no originals: their stored fields mean nothing in another frame), and its holes, bands and profiles convert from the model's world words in the new frame (a band names a world edge, so it lands on the same edge in either frame). (Without this, an upright 0.75 x 30 x 11.25 side returned lying flat was stored with thickness 11.25 and bought as 11-1/4" stock, silently; and a flat 30 x 12 shelf turned in plan was stored length 12, width 30, its grain across. A holes-only part resized so two extents swap rank — a tapered side widened past its length — is indistinguishable from a turn and is oriented like its plain twin, its taper's `along` fault fed back to the model: refine-features §3.2's "taper kept" guarantee covers only parts with carried curves, profiles or bands.) Holes are no longer a carried feature (AI-holes): the model writes them as world rows (inv 50), and so are a plain part's bands (AI-bands: authored in world words, inv 54) and the profiles of a part with no curves and no run on two sides (AI-profiles, inv 53), and curves a world form expresses (AI-curves, inv 53), so `carriedKinds` (curves only when `curvesCarried`, the profiles of a part `carriesProfiles` names, a CURVED part's bands, hardware; `carriedView` gives a part's counts as it sees them, and `carriedSummary` reads both sides through the ORIGINAL's `carriedKinds`) alone drives `featuredNote` (its wording unchanged: an authored part simply drops out), `featureTurned` and `carriedSummary`, and the done view's diff lists hole, band, profile and curve changes (`diffDesigns` `'holes'`, `'bands'`, `'profiles'` and `'curves'` lines, gated on `carriedFeatures(before)`; `KEEP_LINE` names curves, holes, edging and edge profiles). The carry gate stays on `featuredKinds` (every band and profile included), so `carryOf` copies `cornerRule` for every banded part but `bands` only for a curved one, `originalCurves` and `hadCurves` for every curved part but `curves` only when `curvesCarried`, and `originalProfiles` (the exact-entry map) for every profiled part but `profiles` only when `carriesProfiles`; `faultKeys(b, doc, kinds)` counts curve, profile and band faults only for a kind in `kinds` (AI-curves Task 8; hole keys unchanged). `turnCandidates` (`roleLinks.ts`) never turns a part with rectangular cuts, a two-side run (`twoSideRun`), carried curves, or curves together with any profile or band (AI-curves B4, B10; fu 634); an arched-only part is re-stored per turn through world forms (`worldCurves` then `curvesFor`, inv 53); a part with AUTHORED profiles is re-stored per turn through world forms (`worldProfiles` then `profilesFor` with an exact set and the part's own stored distances, `known`: a turn must not move a stop; ids by index, then `alignedTo` adopts the representative's), a BANDED part is re-stored per turn on the same world edges (`worldBands` then `bandsFor`; bands carry no ids), and a HOLED part is re-stored per turn through world forms (`worldHoles` then `holeRowsFor` with an EXACT set: the part's own numbers, never snapped, because a turn must not move a hole), and `alignedTo` aligns hole-row ids to the representative's. A resize keeps each feature at its STORED station, measured
    from the end or side it names; a fault the resize causes is KEPT, noted and never clamped, and only a fault the original did not already
    have is named. A featured part returned turned onto another face is a design fault fed to the repair loop (`'feature-turned'`, through
    `EvaluateOpts.extraFaults`, `featureTurned`; a quarter turn in plan of a part with carried curves, profiles or bands is NOT caught, fu 425 — a part whose only frame features are holes, authored curves and/or authored profiles and bands is not judged there: turned in plan or onto another face, it is caught by `keptFrame`'s rank rule and re-oriented). The done view lists every featured part not
    kept and every featured part to check (`carriedSummary`, `RefineOutcome.carried` `{ notKept, check }`, rendered in full in `RefineDialog`),
    computed plain-to-plain BEFORE `runJoinery`. The model is told which parts carry what in a USER-turn note (`featuredNote`, `refineMessage`'s
    `original` param), never in `SYSTEM_PROMPT`. `refineDesign.ts`' pre-checks judge a featured part in its own frame (`inOwnFrame`).
    **PROHIBITION: do not `orient` a part with carried curves, carried profiles or carried bands, nor a part whose only frame features are holes, authored curves and/or authored profiles and bands whose returned box keeps every world extent's rank against the original's (ties allowed both ways) AND still has a smallest extent on the original's thickness axis unless that thickness was not the original's smallest and that axis is still a smallest among the axes the original tied with it (the ONE decision is `keptFrame` in `convertPart`), and do not move the carry after `migrateDocument` or `linkByRole`.** The four Refine-only refusal modules and the `'holes' | 'curves' | 'bands' | 'hardware'` `RefusalReason`s are deleted;
    nothing may bring them back.
    **A LEANING part, or one with a TILTED hole row, is KEPT exactly as stored** (splayed legs §8, inv 57; angled holes §9 — the
    design form cannot describe a tilt, and re-storing a row in world words would drill it square): `keepsExactly(b)` (`leans(b)`
    or any `isTilted` row) is the ONE predicate and `keptParts(doc)` (`leanKeep.ts`) the ONE decision — every ROOT stored part
    whose resolved form `keepsExactly`, the Shapes those records reference, and their flat names; `turnCandidates` never turns
    such a part (it asks `keepsExactly` too). Kept parts are left
    out of `boxes()` and every taper/angle pre-check in `documentToDesign`; the model is told about them in the USER turn
    (`keptNote`: each one's real bounds through `partBounds`, and not to return those names), never in `SYSTEM_PROMPT` or
    `DESIGN_SCHEMA`. `designToDocument`'s `kept` opt drops a loose model part whose `clean(name)` is a kept flat name BEFORE
    conversion (returned as `replaced`, shown `Replaced by the kept part of the same name: <names>`), and puts the kept stored records
    in FIRST, verbatim, with their Shapes, BEFORE `migrateDocument` and `linkByRole` (the carry's slot, so the PROHIBITION above
    stands): first-wins (invs 8, 33) keeps their ids and names, and with no role `linkByRole` never judges them. **No floor shift is
    applied while any part is kept** (spec §8(b)'s second option): the result moves to the kept parts, never the reverse; a model
    part left below the floor stays there and the design checks report it. A kept part inside an assembly refuses Refine up
    front (`'lean-assembly'`, `leaningInAssembly`: `Refine can't keep a leaning part, a part with angled holes or a part with a round
    tenon inside an assembly yet — Ungroup it first: <name>.`, widened by ruling T10a; Refine rebuilds every definition, fu 441; a box-jointed part is the exception: its WHOLE assembly is kept instead, see the box-joint paragraph below), and a joined Refine refuses (`'lean-joint'`; box joints are claimed first and refuse nothing, see the same paragraph): a
    leaning part by `leaningRefusal` (inv 41), and — ruling T11a, because `runJoinery` re-joins the whole refined document, kept
    boards included — any part with a tilted row, BEFORE the gate (`Refine can't keep a part with angled holes in a joined project
    yet: <name>.`); joinery and Repair are unchanged by tilts. The model's note (`keptNote`) says why each is kept (it leans, has
    angled holes, has round tenons, has box joints, or a list of them: `whyKept`). The done view says `Kept exactly as is: <name> (<reasons>), …` — each kept name with only its own reasons (`keptWhy`: `leaning`, `angled holes`, `round tenon`, `compound end cut`, `box joints`, `dovetails`; a placement its assembly's kind), the copy review's wording (2026-10-27; it replaced `Kept as is (leans, angled holes or round tenons): <names>` and its box-joint and dovetail variants). Kept parts count toward the result's part caps (fu 442).
    **A part with a ROUND TENON is KEPT exactly too** (round tenons spec §9, inv 58): `keepsExactly(b)` is `leans(b)`, any `isTilted`
    row, or `hasTenons(b)` — read off the STORED list, so a faulted tenon is kept verbatim too; the design form has no word for a
    tenon (the design schema is unchanged, fu 322), so none reaches the model and none comes back squared. `turnCandidates` never
    turns one (through `keepsExactly`; one place decides it, Task 10 review). A joined Refine refuses one (`tenonRefusal`, inv 41,
    `Refine can't keep joints with a part with a round tenon yet: <name>.`), after the lean and BEFORE the tilted-row check (ruling
    T10c) — until fu 460: a joined Refine now keeps it exactly and guards it through the re-join (inv 41). `keptNote`'s header names round tenons only when one is kept (`These parts lean, have angled holes or have round tenons,
    …`; otherwise the old header), so a tenon-free prompt is byte for byte as before (ruling T10b).
    **A part with a COMPOUND end cut is KEPT exactly too** (square-set legs spec §4, inv 59): `keepsExactly(b)` also holds when
    `hasCompoundCut(b)`, so no world-word converter (`worldAngles`, `angleCutsFor`) ever reads one as a single-slope miter, and
    the knock-ons are a leaning part's: `turnCandidates` never turns one, and inside an assembly it refuses Refine (the existing
    `leaningInAssembly` sentence, unchanged). A compound cut exists only on a leg that leans or did (Clear lean keeps it), so the
    kept list, the done view and the assembly sentence keep their wording; `whyKept` names `has a compound end cut` only for a part
    kept for nothing else (a cleared leg), so a leaning leg's line is byte for byte as before; `keptNote`'s header is unchanged
    (fu 473). A joined Refine refuses one (`compoundRefusal`, inv 41, after the tenon and BEFORE the tilted-row check).

    **A part with a BOX JOINT is KEPT exactly too, and a box-jointed ASSEMBLY is kept WHOLE rather than refused** (box joints spec §7 and
    its Amended block, inv 61): `keepsExactly(b)` also holds when `fingerSets(b)` is non-empty (a private `keptForMoreThanFingers` is
    the other four kinds). A box-jointed root part is kept as a root part is; a definition with any such part is kept with every
    part in it, and every root placement of it, exactly as stored, put back FIRST (`designToDocument`, before the load gate; `names`
    stays root-only, `placements` holds the kept placements' names), and a loose part or a placement reusing a kept name is dropped
    and listed as replaced (a loose part's name compared TRIMMED against placement names, because the gate trims). A part kept ONLY for
    box joints inside an assembly does not hit `lean-assembly` (`leaningInAssembly` reads `keptForMoreThanFingers`); the other four
    kinds inside an assembly keep their refusal word for word (fu 492). A kept assembly's part linked outside the kept set refuses
    (`keptAssemblyLinkRefusal`, reason `lean-assembly`). The note names it (`whyKept`: `has box joints`; one line per kept placement,
    `"<placement>" is an assembly with box joints and is kept as is: <bounds>.`; the header gains `have box joints` only when one
    is kept) and the done view names the placement `(box joints)` (`RefineOutcome.leaning.why`, `keptWhy`; the copy review 2026-10-27).
    No floor shift is applied while a kept placement exists. A JOINED Refine does not refuse (unlike the tilted row): inv 61.

    **A part with a DOVETAIL is KEPT exactly too, and a dovetailed ASSEMBLY is kept WHOLE, exactly as a box-jointed one** (dovetails
    spec §7, inv 62): `keepsExactly(b)` = `keptForMoreThanFingers(b) || cornerJointed(b)`, and `cornerJointed(b)` (a recognised finger
    set OR a stored dovetail, faulted or not) is THE predicate every keep and leave-alone site reads (`keptParts`' kept definitions,
    joinery's size-and-place rule, the re-join guard's `guardedKept`). Everything in the box-joint paragraph above holds for it; the
    words name the kind: `whyKept` appends `has dovetails`; a kept placement's line says `an assembly with dovetails` (both kinds named,
    `box joints and dovetails`, when its definition holds both: `definitionKind` / `assemblyKind`); `keptNote`'s header gains `have
    dovetails` only when one is kept; `keptAssemblyLinkRefusal` words its sentence by the holding definition's kind; the done view's
    kept line names each kept part's own reasons, `dovetails` among them (`RefineOutcome.leaning.why`, `keptWhy`; the copy review,
    2026-10-27, replaced the fixed list and its `dovetails` flag). A dovetail-free document's notes are byte for byte as before.
    **A part with a headed hole row (counterbores, schema 30) is KEPT exactly, and its ASSEMBLY whole — the box-joint/dovetail route, NOT the
    tilt route** (the user's ruling 2026-10-29): `keptWhole(b)` (`leanKeep.ts`) = `cornerJointed(b) || hasHeads(b)` is read ONLY at Refine's keep
    sites (`keepsExactly`, `keptParts`' definitions filter, `run.ts`' `guardedKept`, the kept-list words `has counterbores or countersinks`);
    it does NOT join `cornerJointed` itself, whose other readers (joinery leaving size and place alone, Repair's `changedDovetailed`, the
    finger-set claim sites) keep their meaning, so joinery may still resize a headed part, its rows keeping their stations (faults kept, noted,
    inv 50). A headed root part is put in first, verbatim; a headed part inside an assembly keeps that assembly whole instead of refusing Refine;
    `turnCandidates` returns none for it (it asks `keepsExactly`). So no head reaches the model and none comes back plain. A model that cannot
    author a head is fu 571.

    **A part with a RECTANGULAR TENON or a MORTISE (schema 37, inv 67) is KEPT exactly, and its ASSEMBLY whole, the same route** (the
    user's ruling 2026-11-02, "keep them all for Refine"): `keptWhole(b)` = `cornerJointed(b) || hasHeads(b) || hasRectTenons(b) ||
    hasMortises(b)`, read only at the same keep sites; `cornerJointed` does not take them. A tenoned apron and its mortised legs are all
    kept, so the joint survives an unjoined Refine (fu 682 narrowed to dowelled aprons). The words: `keptWhy` `tenon` / `mortise`,
    `whyKept` `has tenons` / `has mortises`, `keptNote`'s header `have tenons` / `have mortises` (root parts and kept assemblies),
    `definitionKind` kinds `tenons` / `mortises`, and the linked-assembly refusal's generic sentence (`Refine can't keep an assembly with
    <kinds> whose parts are linked to parts outside it — Unlink first: <Part>.`). **A joined Refine keeps such a part too** (fu 905
    round 1, inv 41: the old up-front refusal, `rectJointRefusal`, is gone, because the re-join now leaves the part alone, D2; a part
    joinery GREW before the key was added is refused by the gate, `GATE_REFUSAL`, D5). `turnCandidates` and role linking skip such a part
    (`keepsExactly`). Kept parts never pass through the design or the converter, so neither key is ever rebuilt field by field.
    **A part with a MITER SLOT (schema 39, inv 68) is KEPT exactly, and its ASSEMBLY whole, the same route:** `keptWhole(b)` =
    `cornerJointed(b) || hasHeads(b) || hasRectTenons(b) || hasMortises(b) || hasMiterSlots(b) || hasMiterKeys(b) || hasBiscuitSlots(b)`, read only at the same
    keep sites. The words: `keptWhy` `splined miters`, `whyKept` `has splined miters`, `keptNote`'s header `have splined miters`,
    `definitionKind` kind `splined miters`. A joined Refine keeps it as it keeps a tenoned part (fu 970: no longer refused up front;
    the re-join leaves it alone, inv 41). So no slot reaches the model. **A part with a MITER KEY kerf (schema 41, inv 69) is kept the same way** (`hasMiterKeys` in `keptWhole`; the words
    `keyed miters`, `has keyed miters`, `have keyed miters`; a joined Refine keeps it, fu 970). So no kerf reaches the
    model. **A part with a FACE biscuit slot (schema 43, inv 70) is kept the same way** (`hasBiscuitSlots` in `keptWhole`; the kind
    word `biscuited joints` at `keptWhy`, `whyKept`, `definitionKind` and the `keptNote` header, `kindHasFaceBiscuits`, so a
    face-slot-free header is unchanged; a joined Refine keeps it, fu 970). `cornerJointed` does not read it.
    **A part DOWELLED to a kept part is KEPT too, with its Shape's other users (fu 682, 2026-12-10, the user's pick).** A dowel
    joint is a RELATION between two parts (`dowelJoints`, THE recogniser, inv 66), never a field of one, so it is not a clause of
    `keepsExactly` or `keptWhole` (both stay per part): `keptParts` adds it as `joinedKeep`, a FIXED POINT over the whole document
    from the units kept for their own reasons, a unit being a root part (`b:<id>`) or a definition with every root placement
    (`d:<id>`, the `keptWhole` route). Each round adds (1) the other side of every dowel joint with exactly one side kept (`dowel`)
    and (2) every other user of a Shape a unit ADDED there uses (`link`: a Shape goes back as stored, so its users stay together). A
    unit kept for its own reason is never added (its words are unchanged), and the Shape of one is never widened by this (its
    users already share its reasons, or `keptAssemblyLinkRefusal` refuses as before). Being a fixed point it is TRANSITIVE: the whole
    dowel-connected structure of a kept part is kept (moving any part of it would break a joint with a fixed part). A dowel joint
    in a structure with NO kept part adds nothing: hole rows have words, and a plain dowelled table is described as before. `KeptParts.joined` records each added unit's
    reason, empty when no dowel joint meets a kept part, so every reader is byte for byte as before then. Why (the entry's
    measurement): on a rake-0 stool no apron was kept, so a Refine that moved one left the kept legs' rows behind and broke the
    joint; on the square stool the aprons were kept only through a near-zero compound `across`, which a dropped or rounded
    `across` would silently lose. The words (copy, owed to the user): `keptWhy` `dowelled to a kept part` / `linked to a kept
    part`; `whyKept` `is dowelled to a kept part` / `is linked to a kept part` (a joined unit has no reason of its own); the
    `keptNote` header is UNCHANGED (fu 1007: dowel holes have words), and such units' lines follow the others under their own
    sentence (`JOINED_HEADER`), only when one is so kept; `definitionKind`
    `dowel joints` / `linked parts` for an assembly whose own parts name no kind (`kindIsJoined`). A joined Refine's re-join guard
    (inv 61 (c)) covers such a root part as it covers a `keptWhole` one, its sentence `tenonJoinChanged(name, 'dowel joints to a
    kept part' | 'link to a kept part')`, an assembly's by its kind.
57. **A lean is placement, and `lean.ts` is its ONE home** (splayed legs chunk 1, schema 22; spec
    `2026-10-24-sloyd-splayed-legs-design.md` §3–§8 and its *Amended (build)* block). `Board.lean` (`{ x, z, face, square? }`, a SHARED
    field, `LINK_FIELDS.lean = 'shared'`, so a Shape carries it too) stores two SLOPES — the foot's travel per inch of drop along X
    and Z, in the part's frame at rotation 0, before any mirror — and the facing dimension (`width` | `thickness`), chosen when a
    lean is first set (`chooseFace`: the smaller twist, width on a tie within 1e-9) and kept by later edits but a Turn (fu 1120 (c),
    leg turns spec D1, a RULE CHANGE: a part's Turn keeps its WORLD lean; `turnedLean` writes the world slopes turned back by the new
    turn and, on a quarter turn of a twisted lean, the other facing dimension, so the part spins about its own axis by exactly the
    turn, its axis, foot and joints in place; a seam-free lean stays seam-free; a LINKED leaning part's Turn is refused,
    `turnRefusal`, since its lean is on the Shape; an assembly's turn still turns everything in it rigidly); `square: true`
    (schema 25, inv 59) marks a SQUARE-SET lean, whose map ignores `face`. Degrees exist only in
    display and typed input (`slopeOf` / `degreesOf`; the `angleCuts.ts` field-conversion rule: a typed rake replaces only its own
    slope, so editing one never drifts the other). The resultant is `atan(hypot(x, z))` and the sightline `atan2(|wz|, |wx|)` on WORLD
    slopes (`worldSlopes`; rake 8°, splay 12° gives 14.2957° and 33.4724°, NOT `atan(8/12)`). Nothing else computes a lean: `leanMap`
    (the rotation `m = T · Ry(τ)` about the PIVOT — `m = T` for a square-set lean, inv 59 — the centre of the pre-lean box's top face; `apply` / `applyDir` / `inverse` /
    `inverseDir` on WORLD points of the pre-lean placement; null for no lean), `leans` (the cheap predicate), `withinBound`,
    `chooseFace`, `seamFree`, `leanFlip` and `pivotKeptPosition` all live there.
    - **A level part's SWING is the same map** (fu 475, schema 86; spec `2026-12-21-sloyd-diagonal-stretchers-design.md` D1–D7).
      `Board.swing` is the TANGENT of a flat or on-edge part's angle in plan past its quarter turn, the way `Rotation` turns, non-zero
      and within ±1; never on an upright part. It is OWN, not shared (`LINK_FIELDS`), as `rotation` is: linked braces sit at their own
      angles, and `mirrorFeatures` never touches it. `leanMap` turns it about the box's CENTRE on all three axes (`pivotOffset`;
      `partAxis` reads the pivot as a point on the axis), so a resize keeps the plan centre and the bottom. A mirror negates it
      (`mirrorSwing`, beside every `inverseTurn`); a quarter turn, the part's or an assembly's, leaves it. **`leans` means "off the
      world axes"** (`tilts` or `swings`), so whatever assumes a square part refuses or skips a swung one; `tilts` is a leaning leg,
      asked only by Bore leg sockets and its follow, Level the ends, the Lean section and the Turn that keeps a world lean. A posture
      change to upright is refused while the part, or a linked copy, has a swing. The loader drops a bad one, never the part. The
      words for a swung part come from `offAxisText.ts`.
    - **Stored only when non-zero, only on an UPRIGHT part, always seam-free.** The loader drops a lean on any other posture, a
      non-finite slope, a bound past `|x|, |z| ≤ 1` and `hypot ≤ 1` (1e-9), a bad `face` and a zero lean, and stores `seamFree(lean)`;
      it refuses nothing on content. **A zero lean is no lean**: `leanMap` returns null at `x === 0 && z === 0` (σ = atan2(0, 0)
      would spin the part 90°), so it takes the lean-free path. **A lean-free document is byte for byte as before** — every lean
      branch is gated on `leans` / `leanMap`, and every identity and perf test passes untouched.
    - **The seam is removed, not tolerated** (`seamFree`): a lean whose stored face would twist by exactly ±90° — `face 'width'` with
      `x === 0`, or `face 'thickness'` with `z === 0`, in the stored turn-0 frame — faces the OTHER dimension (twist 0), because a
      mirror maps a ±90° twist to itself while S · Ry(90°) · S = Ry(−90°). An exact equality on stored slopes, no tolerance; the
      stored face is re-chosen there, so a rake- or splay-only lean's features turn 90° about the leg's axis (the same box) when an
      edit lands exactly on it. `leanMap`, `setLean`, the loader and Level the ends all read the seam-free face. A sightline that
      crosses the seam through a sign change still spins the leg 180° about its own axis (spec §3.3: its ends are stale by then; fu 440).
    - **`position` keeps its meaning (inv 2): the min corner of the PRE-lean box.** The lean is applied after the placement, about the
      pivot; the composition (`placeBoard`, `placeInstance`, `cornerShift`) is unchanged, and a part from `worldParts` carries its lean
      in its own turn-0 frame, already mirror-flipped, so `leanMap(worldPart)` is its world map. Properties shows `Position is the part
      before its lean; it leans about the centre of its top.`
    - **Mirrors reflect a lean by `leanFlip` only** (the turn-0 X slope negated, the face kept; `0 - x` keeps +0; its own inverse):
      `mirrorFeatures` (a part's own mirror and a mirrored instance's step) applies it, `lowerLean` (treeEdit.ts) lowers through each
      mirror on the path, and a value-equal result maps back to the stored object. The whole map is CONJUGATED by the reflection
      (`leanMap(mirrored) = S · m · S`), never re-derived from flipped slopes (that is off by 180° whenever the face is on X).
      Equivariance tests use a lean with both slopes non-zero and unequal, plus rake = splay and the seam leans.
    - **R1 — every part→world crossing composes the lean:** `toWorld` (snapPoints.ts; `fromWorld` is its inverse — exact for an
      unleaned part, ~1e-15 of noise through a lean, so never feed it to an exact closed-span test where the pre-lean point is to
      hand), `worldBodyFaces` (leanContacts.ts), `worldBodies` (drawing.ts: vertices through `toWorld`, plane normals through
      `applyDir(placedDir(…))`), `sectionCaps`, and BoardMesh's `<group>` (one derived `leaned` memo, `T(t) · R(q)`; inv 1 — never
      written back). `cuts.ts` `solidWorldBox` / `pointToLocalXYZ` stay LEAN-FREE: they are group-relative, and the group carries the
      lean (composing there would lean twice). A leaning part's snap lattice is built and `stockProbe`-filtered in the pre-lean
      placement, where the closed spans are exact, then mapped.
    - **R2 — `partBounds` / `partsBounds` (worldBounds.ts) are the ONE real-bounds helper**: a leaning part's world box is the bound of
      its LEANED body vertices (a ghost part leans the box it draws, inv 21); lean-free they return `boardsBounds` itself. Every reader of
      world extent uses them: group move, Copy in a row, the section span and title, the Gizmo handle, framing, explode's centres and
      floor lift, dimension chains (`extentAlong`), the drawing's `boardBox`, the design checks' boxes, Refine's kept note. `boardsBounds`
      is the PRE-lean box. **A leaning part's pre-lean box (`position + boardExtents`, `boardsBounds`) is never presented as its
      extent.**
    - **R3 — the axis-aligned box fast paths are skipped for a leaning part:** drawing's `worldBodies` box path, the design checks'
      overlap path (always real bodies) and `partMass`'s box path.
    - **Edits.** `setLean(ids, world | null, opts?)` is one `edit()`, one undo entry; targets collapse to ONE per Shape (the first
      selected user: a Shape cannot hold one world lean on both sides of a mirror, and the others follow through it). A typed rake or
      splay replaces only its own WORLD slope, turned back by `inverseTurn` and lowered through each mirror; `keepSign` reads the
      numbers as magnitudes with each part's own world sign (a zero part takes +), and `rakeSign` / `splaySign` set a direction and
      keep each part's magnitude (the magnitude field and the direction select are SEPARATE controls). A zero result REMOVES the lean:
      a patch whose `lean` key is present with value `undefined` deletes the stored key everywhere (`sharedPatch`, the Shape,
      lowering). The refusals, decided for every target before `edit()`, in order: `Only an upright part can lean.`, `The lean can't pass 45° in
      all — reduce the rake or splay.`, and (angled holes §7) on a part WITH holes that already leans, a lean whose seam-free face
      differs from the stored one (`seamFree` re-choosing it would turn the holes a quarter turn about the length): `This lean would
      turn the part a quarter turn about its length, and its holes with it — keep both angles above 0, or remove the holes first.` A
      first lean on a holed part is not a re-choice and is allowed; Clear (`null`) is never refused. Since schema 25 (inv 59) a
      first lean is SQUARE-SET (`square: true`), a leaning part keeps its setting, the quarter-turn refusal above applies only when
      the old and new lean are both TURNED, and a Set change on a holed part is refused when it would turn the part
      (`Changing how this leg is set would turn it about its length and move its holes — remove the holes first.`). `setLean` and `levelEnds` return null and do nothing while `gesturing`
      or exploded (inv 47; no copy). A shape-mate's patch never carries `lean` (each mate would lower the target's world lean through
      its own flip and the write would disagree; nor `tenons` or `dovetails`, fu 505, inv 45). A leaning part takes hole rows like any other (angled holes §7; the
      row is in the part's own frame), and a posture change on a leaning part is refused in `postureRefusal` (`Clear the lean first — only
      an upright part can lean.`), the one decider the store and the Posture field share.
    - **A resize keeps the pivot** (`pivotKeptPosition` in `patchBoard`, when the part leans and a dimension or the turn changes; an
      explicit `position` wins): a length change moves the foot end, a width or thickness change is symmetric about the pivot, and
      a turn lands where `reorientedPosition` would. Shape mates each keep their own pivot. It is a third case beside inv 46's two
      write-back rules (the position is lowered as a delta as usual).
    - **A drag of a leaning part rounds the DELTA, never a corner** (inv 25, 42): `dragTarget(start, raw, units, leaning)` (Gizmo.tsx)
      gives `start + snap(raw − start)`, and `moveGroupTo` with any moving part leaning gives `delta = snap(minCorner − bounds.min)`
      over `partsBounds`. The pre-lean corner is off-grid after Level the ends, so rounding it would lift a levelled foot off the floor.
      A lean-free drag is unchanged.
    - **Level the ends is ordinary angle cuts** (`levelEnds.ts`: `levelPlan`, `isLevelled`, `levelForLean`, `levelledOnFloor`, `levelCutOf`; the store's `levelEnds(id)`, or several ids, all or nothing in ONE undo entry, fu 445 (1)).
      Both cuts are end miters (`kind 'miter'`, `face 'length'`) along `seamFree(lean).face` on a TURNED lean; on a SQUARE-SET
      lean each is ONE compound miter along the larger slope (ties within 1e-9: width), `across` the rest, none stored for a zero
      slope (inv 59); each end's length change is rounded UP to
      the drag grid, so the cut list prints a buyable blank and the stored lines are offset (`miterFields` null: the rows show the
      bench line and Remove only). The foot reaches the world floor (`y = 0`, whatever assembly the part is in). The TOP reference R is
      where an existing recognised top cut's plane meets the leaned axis (its centre station), its depth read along the lean the
      cut was LEVEL for (its own plane's slope: `1 / hypot(1, slope along, rise across)`, fu 1001 (a), 2026-12-09; the current
      lean's factor sank the top about 0.002" per lean cycle), else the pivot: a first levelling
      extends the top and moves the pivot up the axis; a re-level keeps the seat-joint height (exactly, after a lean edit too), so
      `levelPlan` is idempotent and a second press pushes no undo entry. The leg follow and Bore leg sockets pass `topAt` and never read R. ANY end miter, along width or thickness, is a recognised level cut and is replaced in place
      (ids kept; a seam-free face flip must never strand levelled ends); any other kind on an end refuses (`Remove the angle cut on the
      foot first.` / `… on the top first.`); a taper is not on an end and is kept. `R.y ≤ 1e-9` refuses (`The top of this part is at
      or below the floor.`). A shared leg (a Shape's users, or a definition's placements) is levelled in ONE edit: length and angle
      cuts written once through the clicked part, each storage target's own position from its own plan; users whose pivots differ
      in world Y by more than 1e-9 refuse (`These linked parts' tops are at different heights, so one length can't level them all:
      <names>.`). Re-levelling is automatic ONLY as the LEG FOLLOW (fu 436 + 448; `docs/superpowers/specs/2026-12-09-sloyd-leg-follow-design.md`):
      a LEAN edit (`setLean`, never Clear) or a SECTION edit (`width`/`thickness` through `updateBoards`, never inside a gesture) on a
      leg that is `levelledOnFloor` BEFORE it is re-levelled in the edit's own `edit()` (ONE undo entry) by the button's own planner
      (`levelDoc` in the store), at its OLD top height (`levelPlan`'s `topAt`) and moved across (x, z) so its axis meets that height
      where it did before (`meet`): a lean turns about the stock's top, above the cut, and without both the top and the joint with
      the seat would walk on every edit (measured). The BUTTON passes the same two for a SQUARE-SET leg whose cuts are level for
      another lean (`levelEnds.ts` `cutLean` reads that lean off the top cut; fu 1003 (a), 2026-12-09, the user's ruling): a turned
      lean's cut does not record its sightline, so the button plans a turned leg from R as above. The round-up slack may move between the two ends (at most one grid step of
      length; the wood between the floor and the top is the same). Each socket the leg HAD (`isSocketOf` before the edit) is re-bored
      INTO THE SAME ROW by `socketPlan`'s `follow` (paired before the edit, never by proximity after it; never adds a row), and a top
      tenon FITTED before the edit (`fittedTop`) is re-fitted with it; a hand-typed one is left alone. A follow
      that would refuse is SKIPPED, never the edit. Anything else — a length edit (levelling sets the length: it would undo the
      edit), any move, a seat edit, a leg already stale — leaves the ends stale, and the Lean section notes `Ends were levelled for a
      different lean — Level the ends again`.
      **Level the ends keeps holes where they are in the wood** (angled holes §7): `levelPlan` writes the rows re-anchored by
      `levelEndHoles` (`holeRebase.ts`) with the length and angle cuts (written once, through the clicked part). A station or inset measured
      from a moving end shifts by that end's change; a row ENTERING an end moves its mouth out with the face — a blind one deepens
      (by `e·|bit|` when tilted), and a TILTED row, through or blind, also slides its station and inset by `−e` times its slopes
      (ruling T9a: otherwise its line moves in the wood). Faults the new ends cause are KEPT (inv 50). When a re-anchored row
      would be unstorable (`storableRow`: a negative station or inset, a blind depth ≤ 0 — the loader would drop it silently)
      Level REFUSES (`LEVEL_CUTS_HOLE`: `Levelling the ends would cut away a hole — move it or remove it first.`; ruling T9b).
    - **The design checks are extended, never weakened** (invs 38, 39; leanContacts.ts): a leaning part's contact faces are its leaned
      bodies' faces whose world normal is ±Y within `LEVEL_EPS` (1e-9: float error only — a 0.5° slope never counts); it touches the
      floor, rests on a part or holds a part only through them (`overlapArea` > `REST_AREA`, 1e-9 sq in). An unlevelled leg is not
      grounded and its fault adds `; it leans, and its foot is not level: Level the ends`.
    - **Joinery, Repair and Refine never mangle a leaning part:** joinery and a joined Refine refuse it, Repair refuses it when any
      part has cuts (inv 41), and a plain Refine keeps it exactly (inv 56).
    - **Cut list, nesting and Buying are unchanged:** a lean is placement, like position, so two legs with the same stock and cuts
      share a row whatever their leans; the level cuts print as their usual bench lines.
    - **A leaning part is held by a seated tenon's joint too** (round tenons, schema 24, invs 39 (d), 58), not only by resting: a
      joint holds it and connects it in `groundedSet` when its partner reaches the floor without it. It still SEEDS grounding only
      from a level foot on the floor, and its contacts are its level faces cut at every built tenon's shoulder
      (`checkedLevelFaces`), so a tip disc never rests or stands. A leaning leg standing only on a foot tenon is not on the floor,
      and its fault still carries the `Level the ends` hint (fu 462).
    - **Level the ends on a tenoned end levels the tip** (spec §6.3): the end's one miter IS the tenon's tip (inv 58), replaced like
      any end miter; the tenon is kept at the end, its length unchanged (measured from the end's centre), so its shoulder rides with
      the end; a fault this causes is KEPT and noted, never refused. `levelPlan(world, units, { topAt })` takes a given world height
      for the top's reference instead of R (Bore leg sockets' Tenon the legs: the seat's top face); absent, R as always, value for
      value. `roundUp` is exported as THE one rounding rule (Tenon the legs' fitted tenon length rounds with it, to `tenonStep`).
    - Drawings, section caps and the Plans note: invs 47 and 51. Holes on a leaning part, sockets and tilts: inv 50 (angled
      holes, schema 23). Round tenons: inv 58 (schema 24). Square-set leans and compound level cuts: inv 59 (schema 25). Follow-ups:
      436–446; angled holes 447–456; round tenons 457–469; square-set legs 470–474.

    **Rectangular tenons and mortises (inv 67).** `setLean` refuses a rect-tenoned part (`<Part> has a tenon — remove it first.`,
    beside the dovetail and box-joint refusals; Clear is never refused); a mortised leg leans and keeps its mortises (board-local:
    nothing moves). **Level the ends CARRIES a mortised part's mortises** (`levelEndMortises`: a side-face mortise's station or inset
    measured from a moved end shifts by that end's amount; an end-face mortise deepens along its axis and, when tilted, shifts its
    crossing by `−e·slope`), so every world prism is kept (1e-9); `levelPlan` returns `mortises` only for a mortised part (a
    mortise-free plan is byte for byte as before) and refuses `LEVEL_CUTS_MORTISE` (`Levelling the ends would cut away a mortise —
    move it or remove it first.`) only for a mortise the loader would drop (`storableMortise`); a partly cut one is carried and KEPT
    with its fault (inv 50's rule). It refuses a RECT-TENONED part first (`levelRemoveTenons`, named by the caller's display name,
    `opts.name`): the tenon's shoulder is measured from the end that moves. Tenon the legs (`legSockets.ts` `fitTop`) carries the
    leg's mortises the same way and refuses a rect-tenoned leg in the same words. **`isLevelled` judges the ends' geometry** (it plans
    without the rect-tenon key, which no length, position or end cut reads), so a levelled tenoned or mortised leg reads levelled and
    Bore leg sockets still finds it. The store writes a Shape's mortises with its length and angle cuts, once. (The build first
    refused a mortised part; reversed, Amended (build) AT-SD2: the refusal stranded a leaned mortised leg unlevelled and broke Fit the
    apron again after a lean edit.)
58. **A round tenon is a STORED feature of a part's end, and `roundTenons.ts` is its ONE home** (splayed legs chunk 2b, schema 24;
    spec `2026-10-25-sloyd-round-tenons-design.md` and its *Amended (build)* block). `Board.tenons?: RoundTenon[]`, `RoundTenon =
    { id, end: 'min' | 'max', diameter, length }` in inches, at most one per end, canonical order `min` then `max` (`withTenons`).
    The tenon is COAXIAL with the length and centred on the section; its SHOULDER is square to the axis (a plane of constant length
    coordinate, `shoulderAt`); `length` runs along the axis from the shoulder to the END'S CENTRE, where the axis meets the end face,
    square or mitered. The tenon is inside the part's length: adding, editing or removing a typed tenon never changes `length` (the
    shoulder moves), so the cut list's length is still the blank (inv 18).
    - **A tenon-free part is byte for byte as before**: it has NO `tenons` key — never `[]`, never `undefined` (`withTenons` drops the
      key on an empty list; the loader, `sharedOf`, `resolveBoard`, every copy site and the write-back's `storedValue` keep it so);
      `geometryBoard`, `geometryKey`, `rowKey`, `boardUVSignature`, `drawsAsBox` and every design-check result are identical, and
      `bodyMeshIdentity`, `drawingIdentity`, `diagramIdentity`, `sweptIdentity`, `bandFreeIdentity` and every existing test pass
      unchanged.
    - **Load** (v24, `docs/versioning.md`): `validateTenons` DROPS a malformed tenon (not an object, an `end` other than `min`/`max`, a
      non-finite or non-positive `diameter` or `length`, a second one for an end: the first wins) and KEEPS a well-formed faulted one;
      ids per board (per Shape for a Shape) by `takeId` (inv 33), a `/` re-minted. Copies (`copyBoard`, Duplicate, copy in a row)
      re-mint ids. A schema-23 build refuses a 24 file.
    - **Shared and mirrored**: `tenons` is SHARED (inv 45); mirrors flip by flags (`mirrorTenons`: along the length the ends swap;
      across, nothing; inv 44). `TENON_FIELDS` (inv 40) is "same tenon".
    - **`tenonFaults(b, t)` is the ONE fault decider** (spec §3.2), faults in this order, one `meets-feature` per feature kind:
      `too-wide` (diameter at or above the smaller of width and thickness, 1e-9); `too-long` (the shoulders would meet or cross, at the
      centre, with the other end's STORED tenon read from `b`); `cut-reaches-shoulder` (the end's miter reaches the shoulder anywhere
      across the full section: its deepest corner depth ≥ the centre depth + length); `meets-feature` (another feature's region meets
      the ZONE, the end slab from the shoulder to the end over the full section, `tenonZone`, with positive extent on every
      dimension): a rectangular cut (`clippedRegion`), an angle cut other than the end's own miter (`touchedRegion`), any other cut on
      that end (`endCutOf` 'other'), a hole row (`holeRegion`), a curve or a profile (through `shapedFeatures` over `profileView`, the
      ONE geometry view: true arcs, run-outs, swept profiles; `featureMeetsBox`), a band (a long-edge band always; an end-edge band
      only on the tenon's own end — its thickness is in the band type, which the part does not carry). EXCEPT (fu 467) a STRAIGHT
      profile along the length (a view curve through `length`; never swept, never a plain curve, never an end-edge profile) whose
      waste lies wholly outside the section's centred disc of the tenon's diameter (`profileClearOfDisc`, `featureRegions.ts`:
      `circleMeetsWaste` false, so touching within CURVE_EPS still meets): the tenon turns that waste away and the finished wood is
      the same. Only `tenonFaults` passes the disc to `featuresMeeting`; a rect tenon's `clear` passes none and is unchanged. Bands
      are not exempted (their thickness is not on the part). **CONSERVATIVE**: boxes that
      may refuse a feature that just clears, never the reverse (the disc is exact, and the built tenon is inscribed in it). **The end's own cut** (`endCutOf`, spec §3.3): a tenoned end is
      square, or carries exactly ONE end miter (`kind 'miter'`, `face 'length'`, on that end — what Level the ends writes), which is
      the tenon's TIP; anything else on that end is a `meets-feature` (angle cut) fault. Copy has ONE home, `tenonText.ts`
      (`tenonFaultText`, verbatim: `A round tenon must be narrower than the part's section.` / `The tenons would meet — shorten one.` /
      `The end's cut reaches the shoulder — lengthen the tenon.` / `The tenon would run into <a rectangular cut | an angle cut | a
      hole | a curve | a profile | a band> — move it or remove it first.`).
    - **The holes rule**: an ADD is refused on ANY fault; an EDIT only when it ADDS one (`addedTenonFaults`, by `kind|feature`), so a
      tenon a later resize faulted can be edited toward fitting; a fault a later edit causes (a resize, a lean, a new cut, a feature
      added in the zone) is KEPT, noted (the Round tenons row shows `tenonFaultText` and `(and N more)`), never clamped. **A
      faulted tenon builds NOTHING** (`builtTenons`, the ONE "which tenons build" list, memoised per board object and frozen): no
      geometry, edges, caps, snap points, diagram or joint — only the bench line, which prints every STORED tenon.
    - **Geometry is inv 48's path** (`geometryBoard` appends each built tenon's two square-span view curves; bodies stay convex; no
      seam or facet line on the round side, inv 16). The mesh is WATERTIGHT (`curvesWatertight.test.ts`: a square end, a mitered
      tip, a leaning part); `curvesPerf` holds tenon cases under the existing budgets (the minimum of 9). Edges: the shoulder ring, the
      tip's outline (a circle, or an ellipse on a miter), silhouettes in drawings. Section caps come from the bodies (a seated tenon
      fills the seat's subtracted bore, so a cut shows two solids). **Snap points**: the tip's centre and the shoulder ring's centre
      ('face-center', on the axis; the shoulder centre sits in wood, inv 16's ring-centre exception), and no sloped-face corners on a
      tenon's round surface (`onTenonSurface`). **Drawings**: lines from the part's edges; only the segments that are the tenon's
      alone (the sides, silhouettes, the shoulder ring) carry the TENON's tag, `<part>:tenon:<id>` (`tenonHolding`; silhouettes through
      `tenonOfViewCurve`, the ONE reader of `tenon/<id>/a|b`); the mitered tip's outline lies in the miter's plane and KEEPS the
      miter's tag (ruling T6a), which wins. The leg's own square shoulder edge is on no tenon surface and carries none. The tenon is
      keyed on the Plans sheet (`partFeatures`: `Round tenon <d> dia × <L> long`, true across its axis; joint callouts spec, 2026-10-31,
      closing fu 457). **Part diagrams** (`DiagramTenon`: `end`,
      `diameter`, `shoulder`, and on a mitered end's side views `tip`, each side's station where its generator meets the miter plane,
      ruling T5d): the end view draws the tenon as a circle at the section's centre; every side view the shoulder line and the two
      sides; a tenoned part with no side view opens the thickness view. **The cut list**: the row's length is the blank, tenon
      included; one bench line per STORED tenon after the rectangular-cut lines and before the angle-cut lines (`tenonLine`, one home:
      `<d> round tenon, <t> long — at the length <min|max> end, shoulder <s> from the other end`, the diameter at hole precision
      `holeLengthText`, `<s>` measured to where the axis meets the far end's face; a faulted one ends ` — check: <first fault>` and
      `(and N more)`, ruling T6b); `rowKey` appends `tenonSignature` only when the part has one. The tenon's view curves are never
      shown as curves (no curve line, key, tag, diagram curve or curve snap).
    - **The joint** (`tenonJoints.ts`; spec §5, invs 38, 39): `seatedIn(a, t, b, row)` holds, in the WORLD (`worldParts` entries,
      so the parts may sit in different assemblies or under mirrors), when (1) `t` BUILDS; (2) `row` is a single bore (`count` 1) of
      another part; (3) its diameter equals the tenon's (1e-9: exact match, so a tenon 1/64" small is not seated); (4) it lies along
      `a`'s axis (`boreAlongAxis(b, row, partAxis(a))`, inv 50: through or blind, from any face); (5) the tenon ENTERS it — along the
      tenon's outward direction, the tenon (shoulder to the tip's furthest point) and the bore (mouth to far centre) share more than
      `TOUCH` (ruling T7a: otherwise a collinear bore further along the line would seat it); (6) in a BLIND bore no point of the tip
      passes the bottom's plane by more than `TOUCH` — the tip's FURTHEST point (`tipFarthest`: on a mitered tip the centre advanced
      by r·tan φ; on a COMPOUND tip, inv 59, the least depth over the disc, `max(0, centre − r·hypot(k, rise))` with `k` the along
      slope, never the least of ±r probes along each axis, which over-reports seating), never the centre alone; a through bore takes any tenon. `tenonJoints(doc)` lists every seated tenon in one pass,
      world order, each tenon against every other part's single bores in world and row order — **the FIRST match wins** (one joint per
      tenon; known limit fu 461). A tenon near a socket, in one of another size, or along another line is NOT a joint: its wood in the
      other part is an overlap, as today, with the mismatch hint (inv 38). **Support is never granted by proximity.**
    - **Edits** (store; the Properties section **Round tenons**, after Holes, `RoundTenons.tsx`): `addTenon(boardId, end, diameter,
      length)`, `updateTenon(boardId, tenonId, next)`, `removeTenon(boardId, tenonId)` on the WORLD part, written through `mapWorld`
      (a Shape's tenons once, a mirrored user's end lowered through its mirror; inv 46), one undo entry, held points re-judged
      (`judgeHeld`, inv 24). Every refusal is decided before `edit()`, as a sentence (ruling T8b: an action never reports success for
      doing nothing): the first fault's `tenonFaultText`; `This end already has a round tenon.` (`TENON_END_TAKEN`); `A round tenon
      can't change ends — remove it and add one at the other end.` (`TENON_END_FIXED`); `A round tenon's diameter and length must be
      more than zero.` (`TENON_SIZE_POSITIVE`, a size the loader would drop). Null and nothing done while exploded (inv 47) or
      gesturing, and for a stale id (the hole actions' convention); an unchanged edit pushes no entry (inv 4). The panel: one row per
      end (`Top`/`Bottom` on an upright part, `Length min end`/`Length max end` otherwise; ruling T8a); an end without one offers
      `Add round tenon` with the spec §4 default (`defaultTenon`: 1" or 25 mm, else the largest whole 1/8" or mm that is not
      `too-wide`; 1" or 25 mm long), WITHHELD with its fault shown when the store would refuse it (ruling T8c); an end with one shows
      Diameter (hole precision), Length, the readout `Shoulder <len> from the <other end word>` (`shoulderFromFarEnd`, the ONE home of
      that number) and, when seated, `Seated in <part>'s socket.` (`tenonJoints` over the flat document), the kept-fault note, Remove.
    - **Bore leg sockets tenons the legs** (inv 50: `partAxis`, `boreAlongAxis`, `tenonInSeat`, Tenon the legs, the stale tenon
      note). A fitted tenon's length rounds UP to `TENON_STEP` (`roundTenons.ts`: 1/64" imperial, 0.1 mm metric; `tenonStep(units)`
      reads only `units.display` through a TYPE-only `Units` import, so `roundTenons.ts` takes no `→ units` edge; `defaultTenon` takes
      a `metric` boolean for the same reason). `tenonText.ts` produces the strings and imports `units` (the edge rule).
    - **AI paths**: Generate is unchanged (the design schema is byte for byte the same, fu 322); Refine KEEPS a tenoned part exactly
      (`keepsExactly`, inv 56); joinery, Repair and a joined Refine leave a tenoned part's size and place alone and keep pockets off its
      zone (fu 460, inv 41; before it they refused the whole document, `tenonRefusal`, deleted).
      No path squares an end: a tenon is never lost silently.
    - **A stretcher** (inv 60) is a part whose two tenons are seated in blind sockets in two upright legs: it is held by clause
      (d) through those joints (each leg reaches the floor without it) — no clause, hint or reader is added for it (between
      leaning legs nothing is held "between", fu 438, and that stands). A stale rung (a lean edit after the Add) is reported as any unseated tenon is: an overlap with the
      mismatch hint.
    **A headed bore seats nothing (counterbores, schema 30):** `seatedIn` requires a headless row and `isSocketOf`/`staleSocketOf` skip a headed
    one — conservative, it can only report a part as unsupported, never grant support. Stretchers inherit both.
    **A cam-pair bore seats nothing (cam-and-bolt, no schema change):** `seatedIn` refuses a row with ANY paired hole (`camRowIds`, inv 50),
    and stretchers' `usedRow` skips one — conservative, as the headed bore; `staleTenonOf`, `holderOf` and the stretchers inherit it.
    **A FAULTED bore seats nothing (code review R10, the user's ruling 2026-11-24):** `seatedIn`'s seventh condition is a fault-free
    row (`holeFaults`, asked last), as `seatedInMortise` requires a fault-free mortise: a socket whose fault was KEPT after a later edit
    (inv 50) no longer joins, holds (inv 39 (d)) or lifts the overlap check; `staleTenonOf`, `holderOf` and the stretchers inherit it.
    **A TAPERED round tenon (fu 449, schema 70):** `RoundTenon.taper` (degrees, `validTaper`), `diameter` the SHOULDER's;
    `tenonSlope`/`tenonTip` derived, never stored. It is NOT a view curve: `geometryBoard` skips it and `bodies.ts` builds it, after
    rect tenons, as convex pieces (each body split at the shoulder, the end side intersected with `HOLE_SEGMENTS` cone facets,
    `taperedTenonPlanes`, tagged `ttenon`); `geometryKey` appends it (`|tt:`) only when one builds. A tip under 1/16" is the
    `taper-closes` fault. **Seating a reamed joint** (`seatedIn` 3a): both halves tapered at ONE angle (1e-9; a straight half and a
    tapered one never), the socket opening toward the shoulder, the shoulder outside the mouth, and the tenon's diameter at the
    mouth within `SEAT_TOL` = 1/64" of the socket's `diameter`. A straight pair seats exactly as before. The off-axis hint
    (`tenonMeetsBore`) matches a reamed pair by that one angle, never by diameter (the two never share one). The tenon's
    taper words (`tenonTaperWords`) are ONE string for the bench line and the Plans key, and its diameters print through
    `tenonDiameterText` (a tapered tenon's at 1/64" at least, since its shoulder is fitted to 1/64"; browser check row 9); `boardUVSignature` keys on a built
    tapered tenon (it is not in the view curves). Tenon the legs on a
    reamed seat fits the shoulder on the socket's cone, rounded to 1/64" (0.5 mm metric).
    **A WEDGED round tenon** (fu 1099 (b), wedged round tenons spec, schema 72) carries ONE kerf: `wedges: 1`, `wedgeDepth`,
    `wedgeKerf`, `wedgeSpread` (the part's own dimension the wedge spreads along: a round section has none of its own), all four
    or none, and the rect tenon's `wedgeMaterial`/`wedgeFat` beside them. `tenonFaults` decides it (`wedges`: depth below the
    length, kerf below the TIP's diameter, the exact bound for one central kerf; `wedge-fat`). A wedged tenon, straight or
    tapered, builds as BODIES, never as view curves (`bodyTenons`, a straight one a cone of slope 0): a view curve has one
    section and cannot carry a kerf; every "built as bodies" reader asks `bodyTenons` (`taperedTenons` retired; Refine's reason is its own local
    only). The kerf is `bodies.ts`' `roundKerf`, cut after every tenon (two convex slabs past the kerf bottom); its wood is
    `roundKerfWood` (weight's one reader; never an unwedged twin, which would build by the view-curve path). Its wedge is
    `wedges.ts`' (`wedgedRoundTenons`), as wide as the tenon at the kerf bottom; the grain note is `roundWedgeGrainRisks` over
    THE rule `wedgesAcrossGrain` (a through hole in a solid part only). Every place that rebuilds a tenon carries the group
    (`updateTenon`, Fit seat's `fitTop`); a turn or mirror needs no remap (a part-local dimension, no side).
    **The kerf's TURN** (fu 1099 (h), wedge angle spec, schema 73): `wedgeAngle?` (degrees, a number only beside a wedge group, no key
    when 0) turns the kerf about the tenon's axis. `foldKerf` is its ONE normaliser: it rounds to 0.1° BEFORE choosing the spread and
    folds the angle into (−45°, 45°] about the nearer spread; `kerfTheta` (`roundTenons.ts`) is the ONE reader of the kerf's direction
    (θ = a from +width for spread `width`, a + 90° for `thickness`), read by `roundKerf` and `wedgesAcrossGrain`; the stored angle is
    displayed (the bench words, the panel) and mirrored (`mirrorTenons`) as stored, never through `kerfTheta`.
    An absent angle builds today's planes exactly. The loader DROPS a tenon whose angle is malformed (not finite, beyond ±90°, or
    beside no wedge group) and folds a kept one; `updateTenon` bounds |a| ≤ 90 and folds; Fit seat keeps it; a mirror along width or
    thickness REVERSES the turn. A default or "Square to the grain" angle is STORED (`wedgeSquareTo`), never derived: it does not
    follow the seat when the seat or leg moves. `roundKerfWood` is angle-independent on a square tip and on any planar tip cut that
    does not reach the kerf bottom (measured); it changes only when the cut reaches into the kerf's depth.
    **A PIN through a round joint** (fu 1099 (d), round pins spec, schema 74) is each half's OWN bore, stored on each half: the
    tenon's `pinDiameter`, `pinAt` (from the shoulder toward the tip) and `pinAcross` (`'width'` or `'thickness'` of its own part;
    all three or none, else the loader drops the TENON), and the socket row's `pinDiameter`, `pinAt` (along the bit from the row's
    own mouth), `pinAcross` (a dimension, never the row's face) and `pinFrom` (all four or none, else the loader drops the ROW).
    A STAKED pin (fu 1106, staked pins spec, schema 76): the row may store `pinDepth` (a STOPPED bore from its `pinFrom` face;
    absent = right through; finite and positive, else the loader drops the ROW), and the tenon `pinTurn`/`pinTilt` (degrees: turned
    about its axis from `pinAcross` toward the other section dimension, then tilted toward the tip; `pinTurn` in (−45, 45],
    |`pinTilt`| < 45, else the loader drops the TENON; zero is ABSENT, so every square pin is byte-identical). `tenonPinDir` is the
    ONE reader of the direction; `foldPin` the ONE stored form of a pin LINE (a mirror flips signs and refolds, inv 44).
    The tenon's bore is `roundPinHole` (through, `roundMouths`: clipped to the round stock, so it carries no rim line, no stock
    probe and no mouth snap point in the viewport; on Plans its rims and wall ends are moved along the pin onto the tenon's round
    surface by `roundMouthOnSurface`, the true saddle mouths, fu 1110 (a); an oblique bore keeps the `Hole` contract, its bit along
    the pin, and its mouths are moved ALONG THE BORE, fu 1106) and is judged ONLY by `roundPinFaults` (`leaves-tenon`: within the
    tenon's reach, a wedge's kerf and a mitered tip read at the bore's two mouth points, an oblique pin by its extent along the axis,
    `R·|tan tilt| + r / cos tilt` (fu 1106's final review: `r·cos tilt` under-counted it), and at a cut tip by its two mouth rims
    carried onto the round surface and tested against the end plane; `too-wide`); the socket's is `socketPinHole`, judged ONLY by `socketPinFaults` (`socketPins.ts`:
    `not-plain`, `bad-axis`, `leaves-socket` (across the whole socket, fu 1122 (b), `leavesSocket`: the pin runs parallel to the
    faces the socket meets, so it must stay `r` inside the mouth face, `a·cos α > r`, and a through socket's far face, `(L − a)·cos α > r`,
    α the bit's angle from the face's normal; a blind floor, square to the bit, past its deepest point `a + R·|cot θ| + r / sin θ`
    (a reamed wall's `R₀ − k·s` solved for that point); on an untilted row the old axis tests `a ± r`; never more lenient than
    `a ± r / sin θ`, which missed the wall's `R·|cot θ|` and the face's `cos α`), `too-wide` (still on the axis's `r / sin θ` span),
    `stops-short` (a stopped pin must reach `socketPinFarWall` + one pin diameter), `breaks-out` (`MIN_PIN_SKIN` past its tip),
    `meets`; `tilted` retired by fu 1106; `meets` reads a tenon pin's bore on the same part too, round or rect, fu 1110 (c)). Two tenons in one world socket row refuse a pin in words
    that name the other (`ROUND_PIN_SHARED_SOCKET`, fu 1110 (b)). A pinned or drawbored round joint's PEG (fu 1108, schema 75) is
    derived in `pegsOf` (`pegs.ts`, one per joint, never stored), of the socket row's `pegMaterial` (a solid wood, written by
    `roundPinPlan` on every member row) else the socketed part's wood.
    **PROHIBITION: never judge a pin fault inside `tenonFaults`, `holeFaults` or `seatedIn`.** A pin never unseats, faults or reshapes its joint;
    a faulted pin is not gathered (`pinHoles`) and is noted in the part's line. The joint's pin is `roundPin` (`tenonJoints.ts`),
    measured in the WORLD between the bore LINES (fu 1106): `pinned` (coaxial), `drawbored` (straight SQUARE pins only, the
    socket's bore `0 < draw ≤ MAX_DRAW` (1/8") farther from the shoulder along the axis; an oblique pin takes no draw),
    `misaligned` (anything else, a fault on either half included) or `half`. The ONE
    writer is `setRoundPin` over `roundPinPlan` (`roundPinPlan.ts`): the CLOSURE over shared storage, the TARGET joint deciding,
    every other member worked through the world (a mirrored-side inconsistency is caught by re-reading every member and refused);
    a pin within 45° of the socket's axis (`ROUND_PIN_SQUARE`), a draw out of bound, on a reamed joint or on an oblique pin
    (`ROUND_PIN_OBLIQUE_DRAW`), a shared tenon whose one bore lands along no dimension of another member's socket part
    (`ROUND_PIN_TWO_PLACES`), and any ADDED pin fault refuse the whole action. Each member row stores its OWN `pinDepth` (the
    target's typed depth; every other row the target's bearing past its own far wall, snapped up to the grid; a row whose far wall
    is the target's stores the typed depth itself, fu 1116 (a)). The LEG FOLLOW (a lean or section edit, `followLegs`) re-pins
    through that same writer (`followPins`, fu 1113): every joint of an edited leg that read pinned or drawbored before and that
    the edit broke, with its old pin (a refused stopped depth tried once more at the side's stop for the stored pin); a re-pin
    still refused is SKIPPED, never refusing the edit (it misaligns and reads so). Turns and moves run no follow and carry no pin
    (they misalign and read so; fu 1106 K11). BORE LEG SOCKETS (`boreLegSockets`) re-pins through the same writer too
    (`followSocketPins`, fu 1118, re-bore pins spec): every joint seated after its re-bore that reads misaligned there, but one
    seated and not pinned or drawbored before the button; the pin kept on the LEG (`pinOnLeg`: the row's `pinAt` moved so the
    socket pin meets the tenon's, no draw: every joint it bores is staked), with the same stop retry and skip (`repinOne`). Both
    follows accept a re-pin only when the joint then READS pinned or drawbored (`repinOne`, fu 1118's browser check): a spec equal
    to the stored pin is the writer's no-op (the same document, no fault judged), so a stop left short is retried at the side's
    stop, not kept. A SEAT EDIT carries both (fu 1119, seat follow spec): the leg follow (`followLegs`) takes an edited part whose
    width, thickness or length changed and that carried, before the edit, a socket of some leg (`isSocketOf`) as a seat, re-bores
    every socket it had through `socketDoc` (the legs stay; a fitted top tenon re-fitted, a typed one or a mixed group left
    alone), then `followSocketPins` re-pins as Bore leg sockets does; a skipped group leaves the sockets stale (the panels' note).
    A seat's TURN or MOVE carries both too (fu 1117, seat turns spec): its world `position` or `rotation` changed (typed through
    `updateBoards`, or moved by `translateBoards` outside a gesture), each row re-bored at the leg it served BEFORE the edit, so a
    row and its pin stay with their leg (the button alone pairs by place: a 90° turn put the pins on the wrong legs); a turned
    seat's pin enters from the face now facing the same world way (`turnedSide`, through `axisFrame`, every re-bored pin row remapped
    before any re-pin, so a closure's rows agree); `followPlan` judges each
    re-bore where the other followed rows will be, dropping one faulting re-bore at a time. fu 1120 (b) (seat paths spec): so do an
    assembly's turn or mirror (`turnAssembly`, `mirrorAssembly`), a part's own mirror (`mirrorLinkedPart`), a Move of a seat
    grouped alone (its instance selected) and Align, distribute, pitch and space (`applyDeltas`): every caller hands `followLegs`
    its items' WORLD parts (`worldIdsUnder`: an instance path stands for every part under it); the seat gate also reads a
    REFLECTION (`sideAt` changed: a mirror may move no corner and turn nothing), and a seat only PLACED anew (its size unchanged)
    follows only when a row no longer sits on the leg it served, or a fitted tenon no longer reaches its top (each row read as the
    edit left it; a move exactly along parallel legs keeps every row coaxial), so a stool moved, turned or mirrored whole is the
    plain edit. A seat group whose re-bore is REFUSED has no pins followed: its rows are shared by every copy, and remapping
    their pin sides would break the copy that did not move (final review). The assembly and mirror paths follow SEATS only (`seatsOnly`): a reflection changes a
    leaning leg's world lean with no lean edit. A seat's own mirror needs a Shape, whose one row set serves every user, so its re-bore is
    refused unless every copy agrees (both layouts measured were refused: the plain mirror). A LEG's own edits follow too (fu 1120 (c), leg turns spec): its Turn keeps its WORLD lean
    (inv 57, `turnedLean`), so it follows as a lean edit (levelled, re-bored by the BEFORE pairing, re-pinned by `followPins`: the
    SEAT's half holds the pin, the tenon's keys re-derived to meet it); a linked leaning leg's Turn is refused (`turnRefusal`); its
    move (typed, Move, `moveGroupTo`, Align and spacing; its world position changed, its lean and section not, a BEFORE pairing
    broken by the seat's own test, `holds`) goes in its OWN set: never levelled, no mates, its rows re-bored and its pins kept on
    the LEG (`followSocketPins`, as the button); a linked part's own mirror (`mirrorLinkedPart`, no `seatsOnly`) follows as a lean
    edit. A leg moved off every seat follows to nothing (its re-bore refuses; fu 1121 and 1123 say what is left). Reverses fu 1117
    D4. An ASSEMBLY's turn or mirror carries its LEGS too (fu 1120 (c) residue, assembly-legs spec; amends `seatsOnly` above and
    fu 1120 (c) D5): a leaning leg among its world parts whose BEFORE pairing broke goes in the moved set (never levelled: the op
    is rigid; never a lean edit: re-levelled at its old top a reflected leg is dragged back under its old corner), unless it has a
    seated round tenon and every joint of it reads as it did (`legJointsKept`: a half turn of a stool whose diagonal legs share a
    pin re-bores nothing); its rows are re-bored by the BEFORE pairing and re-pinned kept on the leg; a carried joint the re-pin
    left NOT pinned has its row's side set, all such rows at once, to the NEAREST face on its tenon pin's world line (`lineSides`,
    `lineSpecs` nearest first: a quarter turn moves the pin off the row's stored side, a half turn leaves a staked pin's own side on
    the line but facing away, and one row at a time each re-pin meets its neighbours' stale pins), then re-pinned; a joint the
    re-pin left pinned keeps its face (a far-face pin keeps its world side). The carry is WHOLE OR NOTHING: a carried leg not
    standing in its row afterwards, or a carried joint pinned before and not pinned again (`lineJointsHeld`), and the follow
    runs again without legs: the op is written as before (stale, the button's to mend), never seated and misaligned.
    D5. A LINKED leg's typed move that would re-fit its ends is REFUSED (fu 1125, linked-height spec): the follow re-fits a seated
    leg with a fitted top (`fittedTop`) by `fitTop`, which keeps its length, slides it along its axis back to the seat and
    re-levels its end cuts; those cuts are on the Shape a copy shares, which did not move, so the follow would refuse and leave the
    leg stale. `movesRefusal` (`legSockets.ts`) is the ONE decider (fu 1126, linked-moves spec; `heightRefusal` its typed form,
    every id at one position): over the moved world parts and their new places, a part with a Shape another storage target uses,
    seated (paired BEFORE the move) in a seat's socket with a fitted top and still standing under that seat once every move is made
    (`legsUnder` after; one moved off the seat is skipped by the follow, linked or not), whose re-fit (`fitTop` against the seat at
    ITS new place) some copy would not store alike, `fitLegs`' own comparison (`storedFit`, `sameStoredFit`; each copy re-fitted
    where it will stand under whatever seat it stands under, `copyFit`; a copy under no seat disagrees). Read before any mutation,
    never inside a gesture (a gizmo drag is not followed, fu 1125 final review F1), by `updateBoards` and the Position fields
    (`PositionFields`), by `translateBoards` (the Move tool's `commitSnapMove`, which drops the grab and raises `moveNotice`,
    read only through `shownMoveNotice`; `moveGroupTo`) and by `applyDeltas` (Align, space evenly, pitch, gap; the Align section
    shows the returned sentence). A typed or moved X or Z that re-fits to the same ends, a hand-typed top, an unseated or unlinked
    leg, and a linked pair moved together are unaffected. Pinned against the unguarded follow by `store.linkedMovesMatrix.test.ts`
    (1,122 cases: every path, every subset of legs and the seat, linked and unlinked, a copy already stranded). Not modelled
    (record-only): the seat follow's whole-or-nothing refusal over a copy already off its socket when the SEAT moves too; a reamed
    copy under ANOTHER seat whose socket differs. Stretch runs the follow (fu 1126 residue, 2026-12-19): `stretchPlan` itself reads
    `movesRefusal` over its placed parts (`placedMoves`, `legSockets.ts`), so the preview shows the refusal the action returns, and
    the store's `stretchItems` writes `followLegs` over the selection's world parts (`worldIdsUnder`) in the stretch's one edit: a
    stretched seat re-bores its sockets under the legs that stayed (the seat follow), a leg moved past the line is re-bored with its
    seat (a moved leg), a leg moved off the seat is skipped; pinned by `store.stretchLegs.test.ts`. The refusal is reached by a
    stretch on Y whose line runs below a linked leg (a part under the floor selected with it: the leg moves up whole, fu 1125's
    height move); a 1,215-case scratch matrix over the stool's own parts (every subset of legs and the seat, X, Y and Z, grow and
    shrink, linked, unlinked, a copy nudged off) found no mismatch with the unguarded follow. And NO re-pin moves the pin of a joint that read pinned or drawbored going in (`keepsPinned` in `repinOne`: its state,
    draw and both halves' pin fields on the world parts, numbers within 1e-9); a re-pin that would is dropped, its joint left
    misaligned: a linked leg's re-pin rewriting its Shape's tenon keys moved its untouched copy's pin (measured, 270°). A
    re-pin refused there only because a closure partner that read pinned came back at another stop (`roundPinPlan` re-plans every
    member row's depth from the target's bearing, snapped up: 2-15/16" where the partner stored 3") is judged again with every such
    row's STORED `pinDepth` put back (`keptDepths`, fu 1127): the partner keeps its pin as it was, the target takes its new stop.
    Not followed: an assembly's turn or mirror of a leg (`seatsOnly`, kept), a posture change (a seat set upright or on edge has no
    legs under it), any edit inside a gesture.
    A seat ALREADY stale by a turn (a save from before fu 1117, or from before fu 1120 (b) by the paths above) has no BEFORE pairing, so Bore leg sockets
    pairs rows by place; the pin then follows the LEG (fu 1120 (a), stale-turn pins spec): `staleLegPins`, run by
    `boreLegSockets` before `followSocketPins` and also when the re-bore changed nothing, re-plans through the one writer the pin
    of every joint the press re-seated from stale (and, on the pressed seat only, a seated `half` pair: a pinned tenon over a
    bare row AND a pinned row under a bare tenon), from the tenon: its diameter and place (`legAt`), the side along the tenon
    pin's world line (the row's own side when on it, else the nearest face), depth and peg wood the row's or the displaced pins'
    (a stopped pool takes the side's own stop); a stray row half under a bare tenon is cleared first, never in a closure holding
    another pin; scoped to the pressed seat and a copy the re-bore rewrote.
    Carry: `TENON_FIELDS`/`HOLE_FIELDS`; a mirror flips a row's `pinFrom` along its `pinAcross` (the tenon's pin is symmetric
    through its axis); every re-bore and re-fit (`legSockets.ts`, Fit again) keeps the pin keys of what it replaces
    (`socketPinKeys`, `tenonPinKeys`); `updateTenon` keeps them; Refine keeps a pinned part whole (`keptWhole`).
    - **A SLOPED shoulder** (fu 478, schema 87; spec `2026-12-21-sloyd-fitted-shoulders-design.md` F1–F5). `slopeWidth` and
      `slopeThickness` on the tenon: how far its shoulder's station moves toward the length max end per inch across that dimension,
      measured from the part's centre; each finite, non-zero, within ±1.5; absent = square, byte for byte as before. `length` stays the
      tenon's length on its AXIS. **`shoulderStationAt` is the ONE reader of where the shoulder is off the axis**, `innerShoulderAt` its
      corner furthest from the end, `shoulderSides` the two half-spaces that split stock from tenon (bodies and `withoutTenon`, which
      must split where the wood was cut, or a flush shoulder reads as an overlap). Built as bodies (`buildsAsBodies`), never a view
      curve. Whatever asks "is this stock whole?" (the zone, two shoulders meeting, contact regions, a run between the shoulders) reads
      the innermost corner; whatever asks "does this stop inside the tenon?" (an end cut, a wedge's kerf, a pin's wall) reads the
      outermost one, which must itself stop short of the end (`shoulder-past-end`). A mirror along the length negates both, one across
      negates its own.

59. **A lean may be SQUARE-SET, and a square-set leg's level ends are COMPOUND miters** (splayed legs chunk 2c, schema 25; spec
    `2026-10-25-sloyd-square-set-legs-design.md` and its *Amended (build)* block). A square-set leg is tilted onto its slopes and
    never turned about its axis, so its faces stay within about 1° of the world axes (0.83° at rake 8°, splay 12°; a square leg
    leaning two ways cannot keep both exactly square), where a TURNED leg (chunk 1, inv 57) sits about 33.5° off them. Its foot
    and top are then a compound cut, sloping across both the width and the thickness. `lean.ts` stays the ONE home of the map
    (inv 57) and `angleCuts.ts` the ONE home of the compound depth.
    - **Stored forms.** `Lean.square?: true`, stored ONLY as `true` (absent is turned: every lean saved before schema 25); `face`
      keeps its meaning and is still stored (a square-set map ignores it; switching back to turned uses it). `AngleCut.across?:
      { rise, from }`, legal only on an END MITER (the RESOLVED kind `miter`, `face 'length'`): the depth also grows by `rise` per
      inch across `throughOf(c)`, measured from that dimension's CENTRE, increasing away from its `from` side. The full depth at
      station `s` (from `alongFrom`) and cross position `t` (from `across.from`, along the through dimension of size `T`) is
      `depthAtCross(c, b, s, t) = depthAt(c, s) + rise · (t − T/2)`; a cut with no `across` returns `depthAt(c, s)` itself, with no
      arithmetic added. **Anchored at the centre**, so the depth on the part's axis is the single-slope `depthAt` exactly and round
      tenons' `centreDepth` / `shoulderAt` stay exact (inv 58); a reader assuming a min-face anchor would be off by `rise · T/2`.
    - **Load** (v25, `docs/versioning.md`): `validateLean` keeps `square` only when it is `=== true` (any other value is dropped
      from the lean, which stays; `seamFree`'s spread carries it through a re-face). `validateAngleCuts` judges `across` on the
      RESOLVED kind (a missing kind on an end cut derives `miter` and keeps a good `across`) and DROPS THE CUT, the part kept, when
      `across` is not an object, sits on any other kind or face, has a `rise` that is not finite, ≤ 0 or above `1 + 1e-9` (the
      45° lean bound: a level cut's across slope never exceeds 1), or a `from` other than `min` / `max`; a good one is rebuilt field
      by field (stray keys dropped), an absent one stores no key. A schema-24 build refuses a 25 file. **A project saved before
      schema 25 is byte for byte as before**: no `square` or `across` key appears unless this round's paths write one, and every
      identity test (`bodyMeshIdentity`, `drawingIdentity`, `diagramIdentity`, `sweptIdentity`, `bandFreeIdentity`,
      `hardwareFreeIdentity`, `mirrorFreeIdentity`) passes unchanged.
    - **The map.** `leanMap` is `m = T` for a square-set lean (no `Ry(τ)`), `T · Ry(τ)` otherwise, the turned product unchanged
      byte for byte. `T` is mirror-equivariant alone, so mirror conjugation (inv 57) holds with no seam case. `leanTwist(b, l)` is
      the seam-free twist τ a TURNED lean `l` would apply (through `twistOf`, still the ONE twist computation; it never reads
      `l.square`); it is exactly `+0` for a rake-only or splay-only lean, where the two maps agree, and is compared exactly (ruling
      T3c). The leaning-cap key (`section.ts`) and BoardMesh's two memo dep lists carry `square`.
    - **The default and the Set** (`setLean`, store): a part that does not lean yet gets `square: true` (written only as `true`,
      never `false` or `undefined`); a leaning part keeps its own setting through rake and splay edits; a lean built directly
      (a loaded file, a fixture) keeps what it stores. `LeanWorld.square` is the Set change (ruling: a `setLean` patch field, no
      new action): alone it keeps both slopes bit for bit; on a part that does not lean it writes nothing; it may combine with a
      slope edit. On a holed leaning part a Set change is refused when the TURNED end's τ is not 0 — the old lean when leaving
      turned, the new one when entering it (ruling T3a: a combined Set and slope edit judges that same end) — verbatim `Changing how
      this leg is set would turn it about its length and move its holes — remove the holes first.` (`LEAN_SET_TURNS_HOLES`); with
      τ = 0 it is allowed. The face-flip refusal (`LEAN_TURNS_HOLES`, inv 57) applies only when the old and the new lean are both
      turned: a square-set lean's `face` never reaches the map, so its re-choice turns nothing. The no-op test (inv 4) compares
      `square`. One undo entry, one write per Shape, `judgeHeld()` at the end, null while gesturing or exploded, as inv 57. The
      Lean section's **Set** select (label `Set`; `Square to the sides` / `Turned to the lean (one-cut ends)`; `mixed`, disabled,
      when the selected leaning parts differ) calls `setLean(ids, { square })` through the section's `run`, so a refusal shows as
      an alert and the select stays on the stored value; a Set change leaves levelled ends stale (the existing note).
    - **Level the ends on a square-set leg** (`levelPlan`, spec §3.3): each end is ONE miter whose plane is the floor (or the
      top) plane exactly. `along` is the cross dimension whose world height changes faster under the map (`|m·dir|_y`, ties
      within 1e-9 to width); `points` is its single-slope line through the end's through CENTRE (`t = T/2`, so R, the top cut's
      centre depth, stays exact); `across = { rise: |s|, from: s > 0 ? 'min' : 'max' }`, `s` the depth's slope per inch across the
      through dimension (the foot's and the top's opposite), stored only when `|s| > 1e-9` — a rake- or splay-only square-set lean
      writes plain miters. Each dimension's world direction comes from `axisFrame` SIGNED by `reversed` (`dirOf`; unsigned, a
      leg turned 180° got the wrong `across.from`). The floor-normal throw stays for a TURNED lean only, whose plan (`t = 0`, no
      `across`) is byte for byte as before. Every other rule of inv 57 stands: lengths rounded UP, the top through R or `topAt`,
      holes kept in the wood, any end miter replaced in place, other end kinds refuse, one edit per Shape. `sameLevelLine`
      compares `across` (both absent, or the same `from` and a rise within 1e-9), so `isLevelled` and Bore leg sockets'
      `sameCuts` follow (`legSockets.ts` needed no change). On the square stool fixture every foot corner is at y = 0 exactly.
    - **Every reader of a compound miter is correct, or refuses** (spec §4; the survey's 24 silent readers): the plane, the
      deepest corner and the touched box (inv 48); the field table, values and copies (inv 40; `copyAngleCut` gives a fresh
      `across`); mirrors by flag flips (inv 44); a round tenon's tip by `max(0, centre − r·hypot(k, rise))` (inv 58). **Words**:
      the bench line (`angleLine`) `Compound miter at the length <min|max> end: <a>° across the <along>, <b>° across the
      <through>, long corner at the <along> <min|max> side and the <through> <min|max> side` (one decimal, display only; `<b>` is
      `miterDegrees(|rise|)`; the long corner is the end face's corner of least full depth, `compoundLongCorner`, so mirror twins
      print different rows; ruling TFa); `shortPointLine` from the four corners' full depths;
      the Plans feature key `Compound miter <a>° × <b>°` (along, then across, the chamfer's form; ruling T5a). **Part diagrams**:
      the wedge on BOTH cross faces' views, each side's polygon on its own face (`wedgeOn(board, h, face, at)`: the offset
      `n[face]·at + d`; a single-slope cut takes the old expression, so `diagramIdentity` holds), opening a face's min view (else
      its max view, for a cut biting at one corner) when neither exists, so an along face's view is added (ruling T5b; fu 472: a
      face whose only views show nothing draws the cut nowhere). **Authoring**: `miterFields` is null for one (the Angles row
      shows the bench line and Remove only, as a levelled offset miter does) and `miterCut` never writes one; only Level the ends
      makes a compound cut (fu 470 a hand-authored one; fu 471 a compound bevel, chamfer or taper).
    - **AI paths refuse or keep, never misread.** `hasCompoundCut(b)` (`angleCuts.ts`, in `document` so both `generate` and
      `leanKeep.ts` read it) is the ONE predicate. Joinery, Repair and a joined Refine refuse by `compoundRefusal`, the ONE
      decider's third step (inv 41); Refine keeps such a part exactly (`keepsExactly`, inv 56; model-facing reason `has a compound
      end cut`, ruling T6a); `worldAngles` returns null for any part with an `across` cut and `angleRatiosOf` skips one (ruling
      T6b, defence in depth: every caller then refuses, keeps or does not snap that degree). The design schema is byte for byte
      the same (fu 322).
    - **Clear lean keeps the compound cuts** (spec §4.1): the cleared part is a non-leaning part with a compound cut — its rows show
      the bench line and Remove, joinery refuses it, Refine keeps it.
    - Test-only fixtures (`stoolFixture.ts`): `squareStoolLegs` / `squareStoolDocument` (the chunk 1 stool square-set and levelled, its legs
      17.125 in long) and `clearedSquareStoolDocument` (the same after Clear lean). Follow-ups 470–474.
      **A compound miter is TYPED too (fu 470, spec `docs/superpowers/specs/2026-12-22-sloyd-typed-compound-miter-design.md`)**: on a part ON the world
      axes a miter row's `Tilt across the <other dimension>` writes `across` through `compoundCut` (its reader `compoundFields`, its inverse), the long
      corner at the end (`setIn` 0); 0 writes the plain miter, no key. `miterFields` stays null for one: every corner joint reads that. A part that
      `leans` keeps the line and the remove button. The rise is anchored at the CENTRE of the dimension it crosses, so a resize of that dimension
      moves the long corner off the end by `setIn`, which edits keep and `Cut to the long corner` clears; never re-anchor it silently. The two stored slopes are NOT
      saw settings: `sawSettings` is their ONE converter (the blade's tilt is square to the cut, `t / √(1 + w²)`), printed by `angleLine`.

60. **A stretcher is an ordinary part with two round tenons seated in two blind sockets; `stretchers.ts` is the ONE planner of
    Add stretcher and Fit the stretcher again, and nothing about a stretcher is stored but a TYPED tenon depth** (splayed legs chunk 3, fu 438; NO schema
    change then; fu 479, 2026-12-09, schema 51: `RoundTenon.depth`, below; spec `2026-10-25-sloyd-stretchers-design.md` and its *Amended (build)* and
    *Amended 2026-12-09* blocks). The rung is a `flat` part, its length
    along world X (turn 0) or Z (turn 90), its section the typed rung size (square), grain along the length, one `min` and one `max`
    `RoundTenon` (inv 58); its sockets are ordinary count-1 BLIND `HoleRow`s in the legs (a linked leg's on its Shape, inv 45).
    Which legs a rung joins is FOUND from the geometry every time (`rungLegAt`, `stretcherOf`), never stored. **A project without a
    stretcher is byte for byte as before**; no check, reader, drawing or loader changes (the rung is held by the existing joint,
    inv 39 (d), inv 58: support is never granted by proximity).
    - **The axis** (`rungLine`, spec §3.1): the points where the two legs' axes (`partAxis`, inv 50) cross `y = h`, `h` strictly
      between each axis's lowest and highest world Y by more than 1e-9 (else `<Leg> doesn't reach that height.`); they must differ in EXACTLY one of
      X and Z by more than 1e-6 (else `These legs aren't square to each other at that height — a stretcher must run straight along
      the front, back or sides.`), and the axis is then made EXACTLY axis-aligned — its cross coordinate the two points' midpoint,
      Y = h — so both sockets are bored along one exact line and the joints seat at 1e-9 by construction.
    - **A DIAGONAL** (fu 475, schema 86) is Add stretcher's alone: `rungLine` still refuses the pair, and Add apron relies on it;
      `lineBetween` then runs the line through the two legs' own axis points (`diagonalLine`, `RungLine.u`). The rung is a level part
      with a swing (`headingOf`: the exact ratio, never through degrees); a square line's numbers are byte for byte as before. T1a asks
      the SOCKET's mouth to lie on the leg's face, not the whole section, else the corner words. The shoulder clears the farthest wood of
      the leg inside the rung's section (`farthestWithin`): the leg's own edge can stand further out than all four corner lines. Fit
      again writes the turn and swing, and clears the swing when the legs are square again. The default height steps past a rung the
      new one would cross (`crossesRung`): an X's two diagonals share no leg.
    - **The fit** (`fitOn`, Add's and Fit's one computation): `D` the axis points' distance; the stock length `L` = `D` rounded
      DOWN to the drag grid (`snapStep`: 1/16", 1 mm, `floorToGrid`), centred, so each tip stops `(D − L)/2` short of its leg's
      axis; each end's shoulder station is the largest distance, over the four lines parallel to the axis through the section's
      corners, at which that line leaves the leg's LEANED bodies (`worldBodies`, R1; `bodySpans` the ONE line-vs-body clip,
      `cornerExits`); with a TYPED depth (below) each end first claims `mouth − depth` short of its axis and `L` is the rest of `D`
      rounded DOWN, the slack split evenly on the claimed tips (`fitOn`'s `want`; an untyped end claims 0, so a depth-free rung is
      byte for byte as before; no rung left: `<A> and <B> are too close for a rung with those depths.`); `S = D − sA − sB` rounded DOWN to the same grid, the slack split evenly, so the shoulder never enters a leg;
      each tenon the length that placement leaves, stored exact (the two sum to `L − S`). Before any station is measured, the
      section's centre line and four corner lines must cross each leg's entry face inside its rectangle and the tip must stop
      short of the centre line's crossing (`onEntryFace`, ruling T1a, through `faceCrossing`), else out of reach; a tenon whose
      length comes out ≤ 1e-9 is out of reach too. The shoulder stays SQUARE; the readout prints the gap (`gapOf` over
      `cornerExits`: the shoulder's distance less the nearest corner line's exit, the larger end's).
    - **The sockets** (`rungSocketRow`, inv 50's bore core): blind, along the exact axis, entering the leg's LONG face whose leaned
      outward normal is nearest the direction toward the other leg (`rungEntryOf`, first in `axisFrame` order on a tie), its mouth
      where the axis crosses that face, its bit along the axis, the tenon's diameter, its depth along the bit from the mouth to the
      tip ROUNDED UP to `tenonStep` (1/64", 0.1 mm) so the tip always seats — a TYPED depth is bored EXACTLY (the tip, rounded
      down, stops at or short of it; `rungSocketRow` throws if it would pass it). A leg already holding a row the planned tenon is
      `seatedIn` (inv 58's own test, never a looser tolerance) REUSES it — a linked mate's copy of a socket — unless that row
      already holds ANOTHER part's seated tenon in this leg (`holderOf`, THE held test, shared with Fit's `usedRow`): a second
      rung on the first refuses (`These legs already have a stretcher at that height: <Rung>.`, ruling TFa); a count-1 bore along the axis the tenon would enter by
      more than `TOUCH` but not be seated in refuses (`<Leg> already has a different socket there — remove it first.`); a socket
      past the tilt bound refuses (`socketTooSteep`, unreachable on any legal lean: the lean bound is the tilt bound); a socket with
      any `holeFaults` fault (THE decider, inv 50) refuses the WHOLE action, naming the leg (`<Leg>'s socket would <words> —
      choose a different height, or a smaller tenon.`, `socketFaultWords`) — unlike Bore leg sockets, which bores the rest. The
      second leg is judged on a trial document holding the first socket (two legs on one Shape carry both).
      **Planner sockets are checked WITHOUT the cam-pair exemption** (cam-and-bolt §6.4: `holeFaults(…, { camPairs: false })` in Add
      stretcher and Fit the stretcher again, as in Bore leg sockets, inv 50): a socket that would form a cam pair is a `meets-hole` socket
      fault, refused, and `defaultHeight`'s stepping steps over it. A planner never relies on the exemption.
    - **Add stretcher** (`stretcherPlan(doc, legIds, { height, size, diameter })`, the store's `addStretcher`): every refusal is
      decided before `edit()`, in this order: a height, rung size or tenon diameter not finite and more than zero (`A
      stretcher's height, rung size and tenon diameter must be more than zero.`; the loader would drop such a socket), a leg
      leaning TURNED with a non-zero twist (`leanTwist`; `Set <Leg> square to the
      sides first (Lean).`, spec Amended S1; a turned lean with zero twist is the square-set map and allowed), legs in different
      containers (`Select two legs in the same assembly.`), a leg reached through ANY mirrored instance on its chain (`A stretcher
      can't join a leg inside a mirrored copy yet: <Leg>.`), out of reach, not square, out of reach on the entry face, the tenons'
      faults (`tenonFaults`, inv 58; its first sentence), then per leg a taken row (TFa), a different socket, too steep, a
      socket fault. Then ONE
      `edit`: the rung inserted into the legs' container (named `uniqueName('Stretcher', …)` among that container's parts and
      assemblies, inv 8; the legs' material when they share one, else the default) and written to its world placement through
      `mapWorld` (inv 46's Properties rule, no `keepWorld`), each leg's holes in the same pass, ONE entry per storage target (a
      Shape once); the rung selected; `judgeHeld()` (inv 24). One undo entry; null and nothing done while exploded (inv 47) or
      gesturing (no sentence, as every sibling action; ruling T4a), and for a stale id. The plan's `notes` name every OTHER world
      part whose holes gained the row (`<Part> got this socket too, through its link.`); a rung added on one side of a linked
      stool bores the mates' sockets too, and the other side's rung then reuses them.
    - **Finding a stretcher** (`rungLegAt`, `stretcherOf`; a NEW predicate, not `tenonInSeat`): a tenon's leg is the FIRST part
      in world order, other than the rung, that is UPRIGHT and whose world bodies the tenon's centre segment (shoulder centre →
      tip centre) meets by more than `TOUCH`; a rung is a stretcher only when it is UNLEANED, its length LEVEL (along world X or
      Z), and its `min` and `max` tenons find two DIFFERENT legs. `seated` when both are `seatedIn` a row of their leg; otherwise
      it is stale. The legs are listed in TENON order (the `min` tenon's first; ruling T5b).
    - **Fit the stretcher again** (`refitPlan(doc, rungId)`, the store's `fitStretcher`; spec §6.3, §6.4): re-fits the CLOSURE —
      the rung, and every other stretcher that uses (seated in, or, stale, found at) a row a member uses, repeated until stable
      (ruling T3e: the safe side of §6.3's "moves"), ONE member per STORED rung (ruling T3d) — each at its OWN axis height
      through the same `legRefusal`, `rungLine`, `fitOn` and socket builder as Add, its own section and tenons. A stale tenon's
      row is the single blind bore of its diameter nearest its tip (bottom centre to tip centre), never a row another part's
      tenon is seated in; two equally near (1e-9) refuse (`<Leg> has two sockets this tenon could be in — remove one.`); a tenon
      with no row reuses one an earlier member just bored that it seats in, else a new one is bored (ruling T3b). It changes
      ONLY each rung's `length`, `position` and tenon lengths (ids kept by end) and moves each used row IN PLACE (index and id
      kept); a value within 1e-9 of the stored one is the stored one. Refusals, all before any write: the ambiguous tenon; per
      member its legs' checks, the axis, an axis now along the other world axis (`<Rung> would now run the other way — add it
      again.`), the fit, a rung now reversed along its axis (the same sentence), the tenons' faults, too steep; a shared row two members plan
      differently (to 1e-9; `These linked legs need their shared socket in different places: <rungs>.`); two LINKED rungs (one
      Shape, inv 45) whose patches, each lowered alone into the Shape, write different `length` or `tenons` (to 1e-9; `These linked
      stretchers need different lengths or ends: <rungs> — unlink them, then fit again.`) — agreeing ones write the Shape ONCE: the
      later keeps its FULL patch (its new extents feed `lower`'s turned-box correction), its shared values the first's exactly as
      it sees them (the first lowering resolved for it, mirror included) (aprons final fix wave); then,
      on the final rows, a different socket and a socket fault. **The closure also takes every SHAPE-MATE of a member** (another
      rung on its Shape, inv 45, on other legs; fu 479): their length and tenons are shared, so each is re-planned on its own legs
      and the linked-disagree refusal decides; before this a mate took the new length and tenons and kept its old place and sockets. One `mapWorld` edit, one undo entry, `judgeHeld()`; **a fitted rung's Fit pushes NO
      entry** (inv 4: the store's own no-change check by name — `length`, `position`, `tenons` — and any other patched key
      throws). `refitPlan` throws for a part that is not a stretcher; the store returns the internal `This part is not a
      stretcher.` first.
    - **The default height** (`defaultHeight`): one third of the LOWER leg's top (`axisTop`, its axis's highest world Y),
      snapped to the grid (`snapToGrid`), stepped up by 1-1/2" (40 mm) while a trial plan at the default rung size refuses with a
      `meets-hole` socket fault on either leg or a taken row (TFa: a second Add on one pair defaults to the next free
      height), at most 20 steps (no fixture reaches the cap, ruling T2b), then the last height
      tried.
    - **The UI**: the **Stretcher** section in the multi-selection panel when exactly two upright parts are selected (Height,
      Rung size, Tenon diameter, `Add stretcher`; a refusal is the section's alert; the Height default memoised on a pair
      signature, never on `gesturing`, inv 34; ruling T5c); the rung's own panel, under Round tenons, shows `Between <A> and <B>,
      <h> up · shoulder gap up to <g>` (`<g>` rounded UP to the display grid, `ceilToTick`: a bound never understated)
      when seated, else `No longer fits <A> and <B> — Fit the stretcher again.` and the button;
      the last Add's link notes show there while that rung is selected and the document is the Add's (ruling T5a). Copy has ONE
      home, `stretcherText.ts`, which imports `units` (the edge rule); `stretchers.ts` takes only a TYPE-only `Units` (its sentences, from
      `stretcherText.ts`, carry no length).
    - Joinery, Repair and Refine are unchanged (a tenoned part refuses or is kept, inv 41, 56); the design schema is byte for byte
      the same. Follow-ups 475–483.
    - **A typed tenon depth** (fu 479, schema 51; spec *Amended 2026-12-09*): `RoundTenon.depth?`, a stretcher tenon's depth into
      its leg FROM THE SOCKET'S MOUTH (where the rung's centre line crosses the entry face, `mouthAt`) to the tip; ABSENT — never
      `undefined` — means the default, to the leg's axis. It is the ONE stored thing about a stretcher, SHARED (inv 45: on a linked
      rung's Shape), in `TENON_FIELDS` (inv 40; `tenonValues` skips an absent key, so a depth-free tenon's string is as before); the
      loader DROPS a tenon whose present depth is not finite and > 0. **The floor** is `STRETCHER_MIN_DEPTH` = TOUCH + the LARGEST half grid
      step (1/16"): the slack split takes under half a step off a typed tip, so at the floor the tip still enters its leg by more
      than TOUCH and `rungLegAt` still finds the rung, on that fit and every later one (below it the rung stopped being a stretcher;
      found in the build). `fitOn` refuses a typed depth under it (`The tenon into <Leg> must go at least 1/16" deep.`, programmatic
      only: the field's `min` is the same constant and refuses first with `Must be at least 1/16"`). `<A> and <B> are too close for a
      rung with those depths.` is reached only by a Fit after the legs were moved INTO each other. Every re-fit reads it through `fitOn` (an Add makes tenons
      without one); it never changes a tenon's own `length` rule (inv 58). The readout of a SEATED rung shows one `Depth into <leg>`
      field per end (`stretcherEnds`: the typed depth, else the depth the rung SHOWS, `mouth − (tip·axis)`) and, when typed, the
      button `To the leg's axis` (its accessible name `Depth into <leg>: back to the leg's axis`); the store's `setStretcherDepth(rungId,
      end, depth | null)` writes it (`withTenonDepth`; the same value returns the same object, no entry, inv 4; not finite and > 0
      refuses with the size sentence) and re-fits the closure in the SAME edit (`writeRefit`, shared with `fitStretcher`): ONE
      undo entry, every refusal (the fit's, a socket fault past the leg's far side, linked mates disagreeing) before any write.
    - **Shared with Add apron (inv 66):** `rungLine` (the apron passes its own not-square sentence), `legRefusal` (its own mirrored-copy
      sentence), `bodySpans`, `floorToGrid`, `holesKey`, `rowsAgree` and `legsByTarget` (the ONE per-storage-target grouping of a plan's
      `legs`) are exported for it; a stretcher's results are byte for byte as before.
    - **A middle rung (H stretchers, fu 476, 2026-12-19, no schema change; spec `2026-12-19-sloyd-h-stretchers-design.md`)** is the
      same planner between two RAILS (`railsPair`: two unleaned, level parts each found as a stretcher between upright legs by
      `legsStretcherOf`, never `stretcherOf`, so the recursion is one level deep by construction). Only the LINE differs: every
      stretcher caller (`plan`, `defaultHeight`, `stretcherEnds`, `refitPlan`) goes through ONE dispatch, `lineBetween` — two
      rails → `railLine` (level at the height, square to the rails, each axis point in its rail's vertical centre plane, the station
      the middle of the rails' common SHOULDER span on Add, the rung's own on Fit, which refuses a section past either span),
      anything else → `rungLine`, unchanged and still Add apron's alone. `stretcherOf` is `legsStretcherOf` (the upright-first
      finder, unchanged) else `railsStretcherOf`: both tenons in two different rails (`railAt`, square to the rung) and NEITHER
      in an upright part — a rung of one kind or the other, never mixed. Two rails sharing one holes storage target whose shared
      row would land on the second rail's outer face refuse with their own words (`stretcherRailsLinked`). A re-fit of a rail
      does not carry its middle rung (no cascade: it reads stale and has its own Fit).
    - **Shoulders CUT TO THE LEGS** (fu 478, spec F6–F12) are an option of the same planner (`fitted`), nothing remembered but the slopes:
      a rung with a slope on either tenon IS a fitted one, and Fit again, a typed depth or a closure re-fit keeps it so (`isFitted`).
      Each shoulder is centred where the axis leaves its leg's entry face (`mouthAt`), EXACT and not on the grid (the overall length
      still floors), its slopes that face's plane in the rung's own frame (`faceGradient`, `slopesOn`; under 1e-9 none). When neither
      face is off square the plan is the square one exactly, so nothing is stored. `stretcherOf` says `flush` or `off` by comparing
      the stored shoulders with the ones the legs ask for now: `off` reads stale though the tenons may still sit in their sockets.
      Re-cutting moves a pinned tenon's `pinAt` with its shoulder, so the pin stays where it is in the leg. `setStretcherShoulders`
      re-cuts the rung and its Shape mates, never another rung of the closure. Planned tenon lengths, slopes and pin places are stored to
      1e-10 (`tidy`): the cut list matches EXACTLY (inv 18), and noise split two alike rungs into two rows. A middle (H) rung has the option only where a rail's
      face is off square, which `isRail` does not allow today.
    - **A ROUND rung (fu 477, round stock spec R5).** Add stretcher's `round` turns the rung (`turnedRound`, inv 53); every later reader knows it
      by `roundStock` in `sectionOf` (`Section.round`), so Add, Fit again and the readout cannot disagree. `cornerExits` takes the circle's
      nearest and farthest points on the leg's face exactly (the axis's crossing ± radius × the face's slope) where all of it lies on that
      face; past the leg's edge `farthestWithin` clips the leg by a polygon that goes ROUND the circle, never an inscribed one, which could let
      the shoulder into the leg. `onEntryFace` asks it of the circle, so a round rung can go where a square one's corners would hang off. Leaning
      one way only, a round rung's gap is the square one's (its diameter × the slope); leaning both ways it is less. Square rungs unchanged.

61. **A box joint is ORDINARY rectangular cuts; `boxJoints.ts` is the ONE layout, the ONE recogniser and the ONE planner, and they are
    each other's inverse** (box joints, dovetails chunk 1; NO schema change; spec `2026-10-26-sloyd-box-joints-design.md` and its
    *Amended (build)* block; the inverse RESTATED for uneven corners, fu 485: the Uneven clause below). Nothing is stored that says "box joint": a corner is two parts whose ends carry full-thickness
    notches (`Cut`: `face` the dimension running into the corner, `from` that end, `across: 'thickness'`, `stopMin: 0`,
    `stopMax: 0`, `offset`/`width` the segment along the part's `J` dimension), so an older build reads the same file as plain
    cuts. **A box-joint-free project is byte for byte as before**: no reader, check, drawing, loader or cut-list line changes for it
    (`CURRENT_VERSION` stays 25; every existing test passes unchanged).
    - **The layout** (`fingerLayout(H, w)`; spec, *Amended 2026-10-27*, the user's ruling after the build: equal fingers): `k = ⌊H/w⌋`
      (an `H` within 1e-9 of a multiple counts as that multiple), `r = H − k·w`; `r ≤ 1e-9`: `N = k`, every finger exactly `w`
      (`odd === width`); `r < w/4` (judged to 1e-9: an `r` within 1e-9 of `w/4` is `w/4`, not a sliver): `N = k`, the odd finger `w + r`
      (the sliver merged into its neighbour); else `N = k + 1`, the odd finger `r`. The odd finger is always `H − (N − 1)·w`, computed
      directly. `N` may be even on an EVEN corner (an uneven corner needs an odd `N`: the Uneven clause below). Null when `w` is not more than zero or `N < 4`. **At least four fingers** (five until fu 489, 2026-12-19): three read as a tenon to
      `findTenons` (`boxJoints.test.ts` pins that a three-segment set IS claimed as one, so the floor cannot be mutated away silently), and the
      reading is PART-LOCAL, so a floor of three would re-read every saved equal-thirds tenon and centred open slot as box joints (pinned:
      both read as no set). Four carries neither: each part of a four-finger corner leaves TWO rectangles of wood at its end.
      (The symmetric layout and its tie rule, spec difference 4, are gone: no tie arises.) `segment(l, k, oddEnd)` is computed
      directly from `w`, `odd` and `H`, never as a running sum, from the part-local J min with the odd segment at `oddEnd` (with no
      odd finger one formula, so both ends give the same bytes). A part with a finger at J's min is notched at EVEN `k`, the other at
      ODD `k`; each notch is the other part's thickness deep, exactly. **Where the odd finger goes:** full fingers start at the
      START edge — J's world MAX on every axis, so the odd finger is at J's world MIN: the BOTTOM for Y, the BACK for Z (+Z is the
      front, `drawing.ts`), the LEFT for X (ruled 2026-10-27 after review; the amendment's first reading put it at the visible
      front for Z) — and
      each part reads that edge in its OWN J terms (`endFacing`) and computes its segments directly from it, never by converting
      offsets through the world. **One layout per corner, exact complements** (to 1e-9): the two parts of a corner are cut from
      the ONE planned layout over the one shared J span, so they never overlap and leave no gap. Phase: the part whose run axis
      comes first in Z, X, Y takes a FINGER in the start-edge segment (with an even `N` it then has a notch at the other edge;
      `fingerAtMaxOf` is the parity); **Swap fingers** inverts it for every EVEN corner (an uneven corner's phase is fixed: below).
    - **On paper (joint callouts spec, 2026-10-31):** every edge of a recognised set's zone (`fingerSetZone`) that no angle cut or band
      tags, and that lies on no OTHER stock-removing cut's region (the set's own notches are its `cutIds`), carries `<part>:box:<dim>-<end>`, and the set is keyed (`Box joint, <N> fingers <w> wide`, the odd finger only when
      `oddEnd !== null` — a recognised set's numbers are printed, never compared). A part with no stored cuts skips the recogniser.
    - **The corner pairing (uneven-corners spec, Amended 2026-11-29, PR-1–PR-5, fu 869):** `fingerCorners(boards)` (`boxJoints.ts`) is the ONE
      box-joint corner pairing, over world parts: leaning parts never pair (inv 57); each end must sit FLUSH (to `TOUCH`) with the
      other part's OUTSIDE face (`flushWithFar`, read off `reach`'s own `CornerEnd.at`/`far`, never re-derived; fu 891, the user's ruling
      2026-11-29), so a part touching a neighbour's NEAR face is not a second partner (two drawers touching) and a side nudged more
      than `TOUCH` after planning keys as two lone ends. `flushWithFar` lives in `cornerPlan.ts` (the ONE predicate); the planner
      (`planCorners`, box joints and dovetails alike) keeps the slab test for finding corners, because before planning a butt end sits on
      its partner's NEAR face by design, and reads the predicate only to break a tie (`touchingNeighbours`, fu 891, Claude's call
      2026-11-30): an end in two or more candidates, exactly ONE holding it flush with its partner's outside face, keeps only that one, run
      right after the lean refusal and before the per-candidate tests (two drawers in two assemblies are not refused as `containers`); an
      end so left in no candidate refuses as two corners, never silently dropped. A selection with no end in two candidates is byte for
      byte as before (such an end always refused). Pass 1 (`fingerSetAt`) on both parts first, else the
      ONE choice with exactly one part peeled (`peeledSetAt`, only where pass 1 read no `span`) that confirms; two such choices, or none,
      pair nothing, and an end confirming at more than one corner pairs nothing there. The partner chooses between a part's own two readings
      and never supplies a number. `fingerCornerKeys.ts` is its ONE reader for the sheet: `planFingerSets` (the printed set of a STORED
      part's end only when EVERY world copy pairs there to the same reading, compared frame-free, and the answer re-read on the ASKING
      board in its own frame, never transported across frames, inv 44; R8) and `printedFingerSets` (the cut list's and diagrams' set; a
      cut-list row mixing paired and unpaired boards keeps today's line, decision 1 (a), and row agreement is id-free, inv 40).
    - **On paper, one tag per corner (joint callouts spec, Amended 2026-11-29, JC-1–JC-5, fu 638):** a box feature from a PAIRED end carries
      `fingerCorners`' corner key, and `planKeys` keys the two features of one corner as ONE instance only when the key line AND the corner
      key both match, by the corner, never by distance (two different corners with the same letter never merge); the key's `(N×)` counts
      corners, so a four-corner drawer reads `(4×)`. An unpaired end keys alone; dovetail corners keep two tags.
    - **The recogniser reads SHAPE, never stored fields** (`fingerSets(board)`, `fingerSetAt`): per length/width end, the
      stock-removing cuts open at that end and spanning the thickness, all the same depth, sorted along `P` with no overlap or gap,
      `N ≥ 4` (fu 489) alternating segments, every one the same width `w` (1e-9) except at most ONE END segment, any width in `(0, 1.25w)`
      (to 1e-9; two differing end segments are no set to this first pass; the second pass, the Uneven clause below, may still read the
      set inside them). It reports `fingerAtMin` (J's min segment carries a finger) and `oddEnd`
      (`'min' | 'max' | null`, null when every segment is `w`, and then `odd === width`), never anything world-relative. Re-stored notches (a resize
      re-faces a notch to the thickness face, `refaceFromEnd`) read back as the same set. A recognised width/depth may be an ulp off
      the planned value (exact for the usual cases, 1e-9 in general: Task 2's ruling), so nothing compares recognised numbers
      across boards exactly; the planner compares PLANNED parameters. A partial-thickness cut over the fingers does not stop
      recognition (the planner refuses to make that case, §3.5).
      **A corner cut belonging to the neighbouring end (fu 882 B-1, 2026-11-30):** a cut that also opens on an edge of `J` (a CORNER
      cut) is set aside at this end when its depth here is not the depth this end's NON-corner notches share AND its depth into that
      neighbouring end IS the depth the neighbour's non-corner notches share — on a part jointed at two neighbouring ends (files
      before 2026-11-02; the planner refuses it since fu 509) the other end's corner notch read as one of this end's broke both
      readings. Any other corner cut is read as ever; a part jointed at one end only reads exactly as before.
    - **The planner** (`boxJointPlan(doc, ids, { width, swap })`, `applyBoxJoints`, the store's `boxJointCorners`): finds every
      corner the selection makes in pairs (two parts meet when their end boxes interpenetrate along the run axis AND their `J` spans
      overlap beyond 1e-9), refuses before any mutation (`boxJointText.ts`, the ONE home of the words), runs both parts of a corner out
      to the other's OUTSIDE face (the run-out is exact, never grid-rounded, inv 25; `resizeEnd.ts` is the moved resize core,
      shared with joinery) and cuts the notches. Re-running re-plans in place: the old set is removed by cut ids, the new one added,
      ONE undo entry, none while exploded (inv 47) or gesturing, held points judged on the WRITTEN document (`judgeHeld`, inv 24).
      A lean or round tenon refuses (plain stock, `boxPlainStock`); since joints on featured parts an angle cut, curve, profile or
      band refuses only when it is not clear of the corner region after the move (the Featured clause below); a cut or hole in the
      corner region refuses (a groove or dado outside it is kept; a cross-end cut counts as in the way only when it runs across the
      run dimension, through).
    - **The write-back is `writeBackParts` (`treeEdit.ts`) with `keepWorld`**, never `mapWorld`: `mapWorld` misplaces a part that
      grows at its world-MAX end inside a turned assembly (inv 46's two write-back rules; a new caller picks one) and cannot
      take a position-only linked mate beside a representative's size change. Every selected world part goes in with its FULL
      after-state, ONE edit per storage key, Shapes made plain (marked) and regrouped by `regroupShapes`; the planner's
      **link post-condition** refuses (`boxLinkSplit`) any result that would split a Shape's users, and linked parts that would need
      different layouts refuse (`boxLinkedDisagree`). The linked signature carries the phase and the odd end SHAPE-LOCAL: through
      a user's `mirrored` flag when `mirrorDim` is J (the finger at J's min becomes the one at J's max, by parity; the odd end flips;
      no odd finger compares as null), and the Shape's own board is notched with the same flipped values when its representative
      is mirrored. So a mirrored user at Mirror's own inverse turn agrees. **Two linked cases REFUSE with an asymmetric layout**
      (an odd finger, or an even `N`), with the disagreement sentence, by ruling (2026-10-27): **a user mirrored along J at the
      SAME turn as its mate** (a reflection along J), and **UNMIRRORED users at opposite turns** (carcass sides linked at 90° and
      270°: each sees the Shape's J reversed). Both succeed when the layout is symmetric along J (odd `N`, no odd finger). A linked mate not selected refuses (`boxLinkedMate`); a part inside a mirrored
      copy refuses; a selection is always one container's siblings (`selectionPatch`), so the container refusal is
      defensive only.
    - **Joinery leaves the size and place of any box-jointed part alone** (`recipes.ts`): a site that would resize, trim, move or
      carry (a rabbet rider) a part with ANY recognised finger set, on whatever axis, is skipped, or its unit refused, with
      `<part> has box joints, so joinery leaves its size and place alone`, decided before any mutation (inv 41); a pocket INTO such
      a part stays allowed unless it reaches a finger set's zone (fu 662, as a dovetailed part's, inv 62: `intoCornerJoints`, a PROBE
      pocket judged by the store's own `fingerCutInZone`, so a set's own cuts and a groove running through the end by the set's depth
      join), skipped or its unit refused with the same sentence; a half-lap notch likewise. A skipped site is never a loss of the fingers.
    - **Joinery may CHOOSE a box joint, only through THE planner (fu 488, 2026-12-20).** `box-joint` is a joinery kind with no
      sizes (`boxAuto`: the thinnest part's `defaultFingerWidth`, `swap: false`). It is ADDED to a site's `allowed` by
      `narrowSites`' last step, `boxTrial` (`generate/joints/alreadyJoined.ts`; since fu 501 the ONE `cornerTrial` with `BOX`), at END-INTO-FACE sites only, where `boxJointPlan`
      joints that site's pair (the candidates planned TOGETHER, a pair offered when it is one of the plan's corners; each alone on a
      refusal), never where either part is `jointed` (`recipes.ts`, the left-alone predicate above) or a definition copy; never a
      ruled-out entry. `applyJoints` skips a chosen box joint; `buildBoxes` (`generate/joints/boxBuild.ts`; since fu 501 the ONE `buildCorners`, `cornerBuild.ts`, with `BOX`) writes it through
      `boxJointPlan` + `applyBoxJoints` after `applyJoints`, before the loose build: together when the plan's corners are EXACTLY the
      chosen pairs (the planner has no `only`), else per site; a refusal leaves the site butt with a note and a repair line, never a
      violation (inv 41). No finger layout is decided anywhere else. A joined Refine keeps such parts as it keeps hand-made ones
      (fu 1130: one that also took a joinery pocket comes back unjoined, the (c) guard; ask first).
    - **Refine keeps box-jointed parts and box-jointed ASSEMBLIES whole** (`keepsExactly`, `keptParts`; inv 56): the part (root) or
      the whole assembly, its definition (every part, jointed or not) and every placement, comes back exactly as stored,
      FIRST, before the load gate (so the first-wins repairs, invs 33 and 8, keep the user's names); a model loose part or
      placement reusing a kept name is dropped and listed as replaced. A kept Shape has only kept users: a kept assembly with a part
      linked to a part outside the kept set refuses (`keptAssemblyLinkRefusal`, `Unlink first`). The other kept kinds inside an
      assembly keep their refusal (fu 492). **Finger sets are claimed BEFORE the gate** (`fingerClaim.ts` `claimFingerSets`,
      `restoreFingerSets`): `gateUnjoin` and `readJoints` judge only the cuts left, and the claimed cuts (the same objects) go
      back after; **Repair claims them too** and refuses a result that breaks a set. A **joined** Refine still works: every
      NEW or unrecorded site touching a kept part is fixed as BUTT; a RECORDED joint into a kept part is kept as recorded (forcing it
      butt would drop the pocket the read-back took off the part); **(c) the guard**: after the re-join, a kept part (or any part of a kept
      assembly) whose finger sets, size or position differ from the original comes back UNJOINED with a `notJoined` reason
      (`boxJointJoinChanged`, inv 41's precedent), never joined over it; the gate changing a box-jointed part's sets refuses in words
      (`boxJointsThroughJoints`). **A groove run out by the corners (fu 493):** when the strict read-back does not prove,
      `gateUnjoin` reads once more letting a dado's groove run out to the receiver's face along its LENGTH axis (`unjoin.ts` `runOutEnds`:
      EXACT on every other axis, each end meeting the overlap or reaching the face); the recorded choice carries `JointChoice.runOut`
      (never from the model or `defaultChoice`), recipes.ts' `runOutGroove` re-cuts it, and `runJoinery` keeps it only while
      `runOutClear` (featureZones.ts) finds no feature in the run-out stretch, else the site is re-chosen. **A stopped dado (fu 986)**
      reads the same way with its ONE notch: its groove is the overlap less the notch's strip (`stopOf`, `withoutStrip`), and it never
      runs out at its own stop end (the read-back never records one; `runOutGroove` ignores one there). A KEPT stopped dado whose stop
      end the Refine-side site no longer offers (a corner lengthened the receiver past the panel, so not flush) is judged by
      `choose.ts` `keptStopSite` (the stop end inside the receiver's span, the part at least 1/2" along it, a plain dado still
      allowed) and `runOutClear`; `validChoice` and `findSites` are unchanged, so the model's offer and fresh choices are as before.
      A KEPT mortise-tenon, dado or stopped dado whose kind or stop end the FEATURE narrowing dropped (the trials judge every kind
      at the size that reaches furthest) is re-admitted from the un-narrowed site (`choose.ts` `keptFeatureSite`) and kept only
      when its OWN trial clears every feature and is not skipped (`featureZones.ts` `keptClear`), never at a loose or
      face-biscuited site (fu 421, 2026-12-09; reverses the joinery-features spec's "a dropped end is never kept" for KEPT joints);
      a re-admitted site gets no ruled-out summary line. A kept rabbet or half-lap is not re-admitted (fu 1004 (a)).
      A tenon that runs out is still refused (not reached by a corner planner). **The guard splits by part (fu 970 D6, the user's option 2; `fingerClaim.ts` `changedKept(original,
      refinedPlain, joined, names, drop)`, was `changedBoxJointed`):** a BOX-JOINTED or DOVETAILED kept part (`cornerJointed`) is judged
      exactly as before (finger sets, dovetails, size, world position less the drop, cuts as a multiset, `sameCutSet`); EVERY OTHER guarded kept part (a
      kept assembly's parts; a part kept for a tenon, mortise, slot, kerf or head) keeps its size, world position (less the drop) and its
      stored `mortises`, `rectTenons`, `miterSlots`, `miterKeys`, `biscuitSlots`, dovetails and holes EXACTLY (stored LIST order included; the field order inside one entry is not a change — every
      key compares by VALUE, `stableJson`, fu 493's browser check: the dovetail planner and the loader write a dovetail's fields in different
      orders, and a string compare sent a Refine straight after Dovetail back unjoined),
      and every cut of its form in the REFINED PLAIN design (what the re-join started from) is still present (a multiset, ids ignored,
      `sameCut`); an extra cut is one the re-join added, so only its joinery POCKETS may be re-cut. A guarded name missing from the
      refined plain design is named (conservative). The guard is not loosened for a corner-jointed part. **PROHIBITION: do not claim
      finger sets after the gate, do not force a recorded joint into a kept part butt, and do not drop the (c) guard.**
    - **The cut list and drawing never call a finger "a tenon" or print one notch per line**: `setupLines` claims each recognised set
      FIRST (one line per set, `fingerSetLine`), and `findTenons` and the per-cut lines run on the board without those cuts; the
      diagram opens the set's view, skips its cuts and notes the set (`fingerNotes`). Copy lives only in `boxJointText.ts`, which imports
      `units` (the edge rule); `boxJoints.ts` takes a TYPE-only `Units`. The design schema is byte for byte the same (Generate never
      authors a box joint). Follow-ups 484–496, 646–664.
    - **Since dovetails (inv 62) the corner planner is shared and the keep is wider** (no box-joint behaviour changed; every box-joint
      test passes unedited): corner finding, the run-out, the corner-region refusals, linked-Shape planning and the write-back moved
      unchanged to `cornerPlan.ts` (`planCorners`, `writeCorners`, `cutRunsThrough`; the shared sentences to `cornerText.ts`,
      re-exported from `boxJointText.ts` under their old names), and box joints is one `JointKind` of it. Every KEEP and LEAVE-ALONE
      site above reads `cornerJointed` (a finger set OR a stored dovetail); the finger CLAIM sites stay finger-only, so the
      PROHIBITION above is unchanged. ~~A dovetailed part refuses Box joint the corners with the plain-stock sentence (`dovetails`).~~
      Since fu 503 (mixed corner joints, 2026-12-19, spec `2026-12-19-sloyd-mixed-corner-joints-design.md`): see inv 62's Mixed clause.
    - **Uneven corners (fu 485, 2026-11-01; spec `2026-11-01-sloyd-uneven-corners-design.md` §4 and its *Amended (build)* block; no
      schema change).** The box-joint kind takes `JointKind.unevenCorners` (inv 62's Uneven clause: the shared heights test, `Corner.uneven
      = { hi, shared, below, above }`, a staggered pair refused with `cornerStaggered`). On an uneven corner the layout is
      `fingerLayout(H, w)` with `H` the SHARED span's length (Lo's whole J extent, whichever part is selected first); Lo is notched exactly as
      on an even corner; Hi's notches are the same segments offset by `base`, Hi's part-local margin at its J min (`notchCuts(…, base)`,
      `base = 0` byte for byte as before; on a Shape's own board mirrored along J, `baseAtMax`, by flag, never station arithmetic). The odd
      finger stays at the shared span's world-J MIN.
      - **The phase on an uneven corner (the user's ruling 2026-11-01, "Require odd count"):** Hi takes a NOTCH at BOTH edges of the shared
        span, at a plain edge and a flush one alike, so Hi never has a layout finger at either end of its joint and every wood end segment
        on Hi is plain wood. So **`N` must be ODD**: an even `N` refuses before any mutation with `<A> and <B> need an odd number of
        fingers, so <Hi> can hold <Lo>'s fingers at both edges; try <w′> fingers.` (`boxOddCount`; `w′` = `oddFingerWidth`, the nearest
        grid width below the typed one, stepping down the grid — 1/16" imperial, 1 mm metric, each candidate exactly `k / perInch` — to
        1/4" (6 mm) inclusive, the first with an odd layout; none: `…; try a different finger width.`, `boxOddCountAny`). The 2026-10-27
        ruling ("`N` may be even") is unchanged on every even corner. Hi takes `fingerAtMin: false`, Lo `true` (with `N` odd that holds at both edges in either J frame; `RUN_RANK` overruled
        on an uneven corner only; a drawer side running along Z already takes the finger at the start edge, so the common case comes
        out as before wherever `N` is odd). **Swap fingers leaves an uneven corner's phase alone** and the note says so (`<A> and <B> keep
        their fingers: <Hi>'s notches hold <Lo>'s fingers at the edge.`, `boxSwapKept`, before the plain lines); the even corners of the
        same selection swap.
      - **The recogniser's second pass** (`fingerSetAt`): pass 1 is today's reading, unchanged (`readSegments`), so every set that reads
        today reads exactly the same. When it returns nothing, pass 2 peels EVERY wood end segment (no order, no choice) and the set is
        what is left if it makes a set by today's rules with a NOTCH at both ends (an odd `N`); anything else is no set (the early
        refusals — fewer than two notches, a depth mismatch, touching notches — stay final). **`FingerSet.span?: [number, number]`**
        (part-local J) is present ONLY when pass 2 peeled something (pass 1 writes no `span` key, so an even set's object is
        unchanged); `layout.length` is the span's length and `fingerAtMin` is read at the span's min. `fingerSetZone` narrows J to the
        span (the drawing's tag), and `fingerSetLine` reads on it (`…, over the <J> from <x> to <y> (plain wood beyond); this part has a
        <finger|notch> at the <J> <edge> edge of the span.`).
      - **The inverse property, restated (spec §4.3, §9 item 2):** the recogniser returns exactly the planned cut ids, depth and notches;
        its layout and span equal the plan's except where every plain end is finger-shaped, and then it reads the same cuts as a longer
        set over the part's whole J. (Finger-shaped: the full sequence `[below?, planned segments…, above?]` meets today's end-segment
        rule — every interior segment exactly `w`, at most one end segment differing, in `(0, 1.25w)` — which includes the odd segment
        at Hi's flush board edge with the other margin exactly `w`: the Amended (build) block's UC-SD5.) That reading puts nothing in the
        wrong place: the claim, `removeAt`, `cornerJointed` and every keep site read the same set, and a re-plan re-derives the layout
        from the geometry, never from a reading, and no PRINTING reader shows that reading on a paired corner: the Plans key, the drawing's tag zone, the cut list's
        setup line and the part diagrams print `fingerCorners`' set, the partner choosing between the part's own pass-1 and peeled readings
        (fu 869); every presence-only reader keeps `fingerSets`. Proved over a family of
        128 cases from the inputs (`boxJoints.uneven.test.ts`, the test-only oracle `boxJointsUnevenFixtures.ts`; 56 read by pass 1, 72 by
        pass 2), and through the planner over turns, a J mirror and every selection order (`boxJoints.test.ts`); mutated (no pass 2,
        peeling one end, accepting a wood end, Hi fingered at its flush edge).
      - **Reclassification:** pass 2 reads patterns that read as nothing before, so a part notched by hand in such a pattern becomes
        box-jointed (`cornerJointed` true: Refine keeps it, joinery leaves it alone, dovetails and the cam joint refuse it). It never
        touches a part that reads today; two former "recognise nothing" fixtures are pinned as the sets they now are, each with its
        exact `span` (an even corner's set has none, so a planner shifting an edge notch on an even corner is still caught).
      - **Linked users** compare each uneven end's Shape-local margins (swapped through `flips.j`) in the generic `sigOf`'s toleranced
        tail at 1e-9 (inv 62's Uneven clause); the box kind's exact signature is unchanged. The two refusing linked cases above are
        unchanged. Every keep and leave-alone site (`cornerJointed`, `fingerClaim`, `recipes.ts`, Refine, Repair, `camJoint.ts`,
        dovetails' `featureOf`, `stretchPart`) is unchanged code, one uneven case pinned at each. Follow-ups 485 (closed), 646–655.
    - **Joints on featured parts — the Featured clause (fu 486, narrowed; 2026-11-01; spec
      `2026-11-01-sloyd-joints-on-featured-parts-design.md` and its *Amended (build)* block; no schema change).** A box-jointed part may
      carry an angle cut, curve, edge profile or edge band CLEAR of its joint. **The joint's kept wood intersects the features' kept
      wood** (proved by the two-way oracle, `featuredJointFixtures.ts` `expectIntersection`, case 6: hand-cut fingers and an arch; no
      geometry code changed, JF-SD1), and **an angle cut, curve, profile or band is judged by `jointClear.ts` `notClear`, the ONE
      predicate** (inv 62's Featured clause: the waste boxes, open and closed, the first zone). A set's zone is `fingerJointZones(b)`:
      one per recognised set, `fingerSetZone` over the set's WHOLE J (its `span` dropped, so an uneven set's plain wood is in it), with
      no slab (a box joint never has one). Every document with no part carrying both a finger set and one of the four kinds is byte for
      byte as before.
      - **The planner:** `featureOf` narrows to lean, round tenon and dovetails (the plain-stock sentence, unchanged; dovetails left it in
        fu 503, inv 62's Mixed clause); step 4 judges the
        four kinds after each end moves, after the cut and the hole, against the corner region, and the first not clear refuses with
        `boxFeatureInTheWay` (`<part> has <an angle cut | a curve | an edge profile | edge banding> where the fingers go — move or
        remove it first.`; `CLEAR_WORDS`, `cornerText.ts`).
      - **The store (a latent gap closed, spec §4.3):** before this round no add or edit path protected a box-jointed end (the probe: a
        partial rabbet across a fingered end was accepted, recognition intact; an edit of a set's own cut was accepted and broke it).
        Now, on a part with a recognised finger set and no dovetail: a stock-removing cut meeting a set's zone by more than 1e-9 refuses
        (`boxJoints.ts` `fingerCutInZone` in `cutZoneRefusal`; the set's OWN `cutIds` and a cut running straight through along the set's `dim`,
        `cutRunsThrough`, exempt), and a hole touching one refuses (`holesZoneRefusal`: hole rows, Add stretcher, Bore leg sockets),
        both with `boxMoveClear` (`<part> has box joints at that end — keep other features clear of the joint.`), judged on the
        after-state as dovetails' are (fu 661); the four kinds through `jointClearRefusal` (inv 62's Featured clause: zone by zone, an
        edit refused only for an ADDED hit); a lean, a round tenon, or Bore leg sockets' Tenon the legs on a box-jointed leg refuses with
        `boxRemoveFirst` (`<part> has box joints — remove them first.`). An edit of a set's OWN cut stays exempt and can still break
        recognition (fu 658).
      - **A feature a later edit brings into a finger zone is KEPT** (a resize, a stretch), its geometry the intersection, and noted
        in Properties' Cuts section (`BoxJointOverlapNotes`, `boxOverlapNotes`: `<Feature> reaches the box joints at the <dim> <end>
        end.`; since fu 506, 2026-11-02, a hole row and a stock-removing cut too, `A hole` / `A cut`, judged by the store's own add-time
        tests per zone — `holeTouchesBox`, `meetsRegion` over `clippedRegion` with the set's OWN cuts and `cutRunsThrough` by the set's
        depth exempt); a re-plan KEEPS it (fu 660, the user's ruling 2026-12-10, reversing JF-SD3: the planner exempts a feature already in the STORED zone at the same end, `keptAt` over `storedZones`, and judges anything else as a first plan does). Joinery, Refine and Repair are unchanged (`cornerJointed`); a joinery pocket INTO
        a box-jointed part's finger zone is skipped (fu 662, above): a pocket, rabbet or lap notch; the loose-tenon kind goes through `looseTenonPlan`, which judges no zone of its own (fu 1011). Fit the stretcher again refuses a socket it MOVES into a finger zone (fu 664), as Add
        stretcher does; a row it leaves where it was is not judged again. **Three-way, stored (fu 509, the user's ruling 2026-11-02):** step
        3 of `planCorners` also refuses (`copy.threeWay`) a part whose STORED joints of the kind (`JointKind.jointedDims`: finger sets'
        or dovetails' `dim`) are on a dimension other than this action's corner — before, the check read only the selection's corners,
        so a second action could joint a part's other dimension (reachable for both kinds; a dovetailed one then reported overlaps).
        A project already in that state is left as it is, and now refuses a re-plan on either dimension. The two orders give the same document or both refuse, pinned (fu 663, closed: arches,
        an end miter, solid edging and a profile at a moved end, an uneven corner's plain margin). Follow-ups 486 (narrowed), 656–664.
    **Headed parts widen the joined-Refine allowance (counterbores, schema 30):** a joined Refine is allowed when only corner-jointed and/or
    headed parts are kept, under the same guards: a NEW site touching a kept part is fixed as BUTT, a RECORDED joint stays as recorded, and
    **(c)** the design comes back UNJOINED when the re-join would change a kept part, with `headJoinChanged` as the sentence when the kept part is
    headed (the box-joint sentence would be false for it), and `tenonJoinChanged` when it has rect tenons or mortises (fu 905; inv 41);
    "change" for a part that is not box-jointed or dovetailed excludes a re-cut joinery pocket (fu 970 D6, above). **PROHIBITION: do not claim finger sets after the gate, do not force a recorded
    joint into a kept part butt, and do not drop the (c) guard.** A plain part in a mixed assembly takes the assembly's first kind's sentence.

    **Rectangular tenons and mortises (inv 67):** `featureOf` returns `'tenon'` for a rect tenon and `'mortises'` for a mortise, so Box
    joint the corners refuses either part (`<Part> has a tenon — box joints work on plain stock for now.`, `<Part> has mortises — …`):
    the corner planners test holes against the corner region but never mortises (fu 721; `resizeEnd` has rebased mortises since
    fu 721's remedy, so only the missing mortise test keeps this refusal). `rectTenonFaults`' `end` faults a rect tenon on a box-jointed end (`fingerJointZones`) and `clear` a
    zone reaching it; a mortise reaching a finger zone faults `off-flat`. A NEW mortise touching a box-joint zone refuses
    (`mortiseZoneHit`, closed; through `holesZoneRefusal`), and one a later edit brings there is noted (`A mortise reaches the box joints
    at …`). The cam joint refuses a rect-tenoned end (`camJoint.ts` `endFeature` → `'tenon'`).
    **Miter slots (inv 68):** `featureOf` returns `'miter slots'` for a slotted part (after mortises), so Box joint the corners refuses
    it on its OTHER end too (C15: an end move would leave the slots behind, as mortises); a slot reaching a finger zone faults `meets`.
    **Miter keys (inv 69):** likewise, `featureOf` returns `'miter keys'` for a keyed part (after slots); a kerf reaching a finger zone
    faults `meets`.
    **Face biscuit slots (inv 70; butt biscuits C10, BB-R22–R24):** NOT a per-part refusal (a carcase side biscuited on its broad face
    can still be box jointed). The planner refuses an END that carries a face slot ON its face (`face === dim && from === end`:
    `biscuitSlots.ts` `faceSlotsAtEnd`; fu 857 narrowed it from ON or SET OUT FROM, since `resizeEnd` now rebases every other face
    slot, `rebaseBiscuitSlots`, so a slot set out from either end keeps its world place), through `cornerPlan.ts`'s optional
    `JointKind.endRefusal(b, d, end, name)` hook (step 4, per end, on the original part; step 4b also reads every J face `moveJ` moves,
    as an end of the J dimension), worded by the ONE `biscuitText.ts` `faceSlotEndRefusal(joint)`. Then every face slot is confirmed on
    the TRIAL parts before `edit()` (`biscuitSlotFaults.ts` `faceSlotJointRefusal`, after `planCorners`): an ADDED fault refuses, an
    added `meets` with `faceSlotCutByJoint` (`The box joints would cut into <part>'s biscuit slot in the <face> — move or remove the
    slot first.`). The store's `slotRefusal` is NOT on this path, so the trial-part check is the backstop.
    **A finger set that no longer fits its partner (fu 980, 2026-12-08; no schema change):** `boxJointMisfits(boards)` (`boxJoints.ts`,
    WORLD parts) is THE misfit decider. It does NOT read `fingerCorners`: that pairing requires each set's depth to be the partner's
    thickness and each end flush with the partner's outside face, so it stops pairing exactly when a depth goes stale. A corner is
    the planner's own candidate test (`cornerCandidate`, kindless: a box joint has no stored lip) whose two ends' readings CONFIRM
    with the depth clauses dropped (`cornerReadings(…, false)`: the pairing's own reading choice and `confirms`, the same layout,
    world span and opposite phase, so a stale depth is still the SAME joint; `fingerCorners` keeps the depth clauses, byte for byte),
    leaning parts skipped (inv 57), less every corner whose ends do not both ENGAGE their partners (`engagedCorner`, fu 983: each
    part's slab overlaps the other's span on its thickness axis by more than `TOUCH`, as at every cut corner; a flush neighbouring
    drawer's part only touches an end face, and without it falsely named, or through a restored twin outvoted, a real corner), less
    `touchingNeighbours`' flush-neighbour candidates. When the candidate test finds none and the
    thickness axes differ, ONE retry pairs a twin of one part restored (`restoredToward`: keeping its face TOWARD the other part,
    the world min face or, on a copy mirrored or turned across that axis, the world max face, fu 982 (b); never the face away from
    it, which grows the twin into the other part's run, a phantom that engages, fu 979 review) to each distinct depth of the other's sets,
    accepted only when the readings confirm (depth-blind) AND the kept part's set at the found end was cut for EXACTLY the restored
    thickness: a Properties thinning of a MAX-position part pulls its far face in past the other end, where the planner finds no
    corner. Only the set whose partner was restored is `pastPartner` (both parts of one corner may be stale). A partner MOVED as well
    as resized is not found (fu 979's twin, a non-goal). `wanted` is the REAL partner's thickness, the depth a re-plan writes (an
    oracle test pins it); a misfit is `|depth − wanted| > 1e-9`, both directions. Its readers are NOTES only, never a check kind
    (inv 62's reasoning): the single-part Cuts section's note (`BoxJointMisfitNotes`, one per stale set, naming its partner and
    the set's finger width, `BoxJointMisfit.width`, fu 987, filtered by WORLD part) and the cut list's one sheet warning (`CutList.boxJointMisfits?`, absent when none). Row keys, setup lines and
    diagram notes keep the STORED depth (inv 18). A document whose box joints all fit is byte for byte as before. **PROHIBITION:
    never decide a box-joint misfit through `fingerCorners`, and never make it a check kind.**
    **A finger set NOTHING meets (fu 979, 2026-12-09; no schema change):** `boxJointOrphans(boards, of?)` (`boxJoints.ts`, WORLD
    parts) is THE orphan decider: a set is orphaned when no other part MEETS its end, through `meetsEnd` (`cornerPlan.ts`, THE
    meeting test, shared with dovetails): some part whose candidate corner with it holds that end and engages (`engagedCorner`),
    as they are or with ONE side restored toward the other (`restoredToward`): the other part to the set's depth, or this part to
    one of the other's set depths. So every end a misfit note reads is MET (orphans and misfits are mutually exclusive), and a
    corner whose partner is still there with its own joint removed is MET (silent, by decision). Leaning parts skipped. Notes only,
    never a check kind: the Cuts section's note per orphaned set naming its end (`boxJointOrphanNote`; deleting the notches is
    offered only when no other part shares the storage, `sharedOutsideSelection`) and the cut list's `CutList.boxJointOrphans?`
    sheet warning (absent when none). A document whose box joints are all met is byte for byte as before.
    **A corner past a thinned part is re-planned by MOVING the part (fu 982 (a), 2026-12-08; no schema change; spec
    `2026-12-08-sloyd-replan-past-thinned-design.md`):** `planCorners` step 3b (`moveOutPlan`) gives a selected pair
    `cornerCandidate` rejects (one part storing a joint of the kind, neither leaning) to `JointKind.restored`, the kind's misfit
    retry (box joints `restoredFingerCorner`, dovetails `restoredCorner`); a corner it returns names the thinned part, which moves
    along its thickness axis exactly onto the other end's `far` (the restored twin's outside face; outward only), and the corners are
    found on the moved part as on any other. Refusals, before any mutation: its corners disagree on the move; an UNSELECTED part
    (another occurrence of a selected part's storage is not one) holds a corner with it, recognised or restored; it carries a feature
    the kind refuses on plain stock (`featureOf`, judged first, so a part refused anyway is never told to move itself); a hole
    between ANY occurrence of its storage and another part, either way round (`holeAgainst`: a bore's world box within `TOUCH` of
    the other part; CONSERVATIVE, it may pair with something no recogniser reads; fu 989, 2026-12-09); a face biscuit joint the
    written plan no longer recognises (`lostJoint`, fu 989); and, on
    the written plan, a contact of ANY occurrence of its storage with any other part changes other than APART → TOUCHING (three
    states on `partBounds`). The success note names it (`MOVE_OUT_COPY.moved`). A selection with no restored corner plans byte for
    byte as before; the misfit notes are unchanged (their "move … first" stays true). **A corner planner MOVES a part only through
    `kind.restored`, never by proximity** (a back set in from the ends on purpose carries no joint cut for a thicker back).
    **A stretch re-lays a set through the layout (fu 547 residue, 2026-12-19; inv 64):** `relaidFingerCuts(set, length, start, idsFrom)` is the
    ONE re-lay: `fingerLayout` over the new J length at the set's own width, `notchCuts` with its depth, end and span start; the odd finger
    kept at its end, the other end's state kept; ids counted from `idsFrom` (the stored J min); `'short'` under four fingers (fu 489), `'even'` for a
    span-read set. Nothing else in `stretchPart` lays out fingers.
    - **Pins (fu 490, pinned box joints spec `2026-12-20-sloyd-pinned-box-joints-design.md`; NO schema change).** A pinned corner is TWO
      ORDINARY hole rows, one per part: a single plain (`plainRow`: no head, tilt, point, taper, plug, opening or pin key) THROUGH bore on
      the set's J face whose disc lies inside the set's zone (by its radius, on the set's `dim` and the thickness), at a set with no
      `span` (`boxPinSet`, part-local). `boxPins.ts` is its ONE home: `holeFaults` judges such a bore's off-flat with THAT set's own
      notches filled (`boxPinStock`; every other check and cut as any bore; `holeInStock`, the drawn wall, is unchanged: the wall stays
      clipped to the part); a box-pin bore at a set is that set's joint, never an overlap of its zone (`pinOfZone`: `zoneHits`, the
      corner planner's hole test, the store's `holesZoneRefusal`); `boxPinnedCorners` pairs the two bores at a `fingerCorners` corner
      (one diameter, coaxial by `boreAlongAxis`) and `pegs.ts` lists ONE peg per pinned corner (nothing counted is stored, inv 55);
      `boxPinPlan` writes them through `writeCorners` with the link post-condition. No misfit is decided here and nothing is a check kind.

62. **A dovetail is a STORED parametric feature of a part's end (schema 26; half-blind's `lap`, schema 27; lipped fronts' `lip` and `lipEdges`, schema 34; uneven corners' `plainMin` and `plainMax`, schema 35), and `dovetails.ts` is its ONE fault decider, ONE
    view-curve source and ONE planner; the ONE layout is `dovetailLayout` in the leaf `dovetailModel.ts`, laid over the ONE J span `dovetailSpan`** (dovetails chunk 2,
    through dovetails; spec `2026-10-27-sloyd-dovetails-design.md` and its *Amended (build)* block; half-blind dovetails, chunk 3, spec
    `2026-10-27-sloyd-half-blind-dovetails-design.md` and its *Amended (build)* block; lipped fronts, fu 516, spec
    `2026-10-31-sloyd-lipped-fronts-design.md` and its *Amended (build)* block; uneven corners, fu 485, spec
    `2026-11-01-sloyd-uneven-corners-design.md` and its *Amended (build)* block). `dovetails.ts` re-exports the
    layout and the span as their documented home; the leaf exists so the copy home `dovetailText.ts` and `boxJoints.ts` read them without an import
    cycle. `Board.dovetails?: Dovetail[]`, `Dovetail = { id, dim: 'length' | 'width', end: 'min' | 'max', role: 'tails' | 'pins',
    count, slope, pin, depth, outside?, lap?, lip?, lipEdges?, plainMin?, plainMax? }` (inches; `outside` on pins ONLY: the thickness face the pins are narrow on, the corner's
    outside face; `lap` half-blind ONLY, on BOTH entries of the corner, the same value, absent on a through one — never `0`, never
    `undefined`: below; `lip` lipped ONLY, on BOTH entries, the same value, only alongside `lap`; `lipEdges` (`'min' | 'max' | 'both'`)
    on a lipped PINS entry ONLY — absent means ends only; neither key ever `0` or `undefined`: the Lipped clause below; `plainMin`/`plainMax` on
    the TALLER part's entry of an uneven corner ONLY, part-local on J, each present only when > 1e-9 — never `0`, never `undefined`: the
    Uneven clause below), at most one per `(dim, end)`, canonical order length min, length max, width min, width max (`withDovetails`).
    The user's numbers are stored, never the outline: the slope `1:s` and the count `N` typed (or Auto), the pin `p` fixed by the
    project's units at planning (1/4", 6 mm: `pinWidth`, never typed), `depth` the OTHER part's thickness. Each part's geometry
    derives from its own feature and its own sizes only, so a part is self-describing.
    - **A dovetail-free document is byte for byte as before**: no `dovetails` key on any part or Shape — never `[]`, never
      `undefined` (`withDovetails` drops the key on an empty list; the loader, `sharedOf`, `sharedPatch`, `resolveBoard`, every copy
      site and the write-back's `storedValue` keep it so). `geometryBoard` reads a dovetail-free part exactly as before (the part
      itself, or its profile view),
      `rowKey` appends `dovetailSignature` only when the part has one, a row without a tails dovetail has no `benches` key (never
      `[]`), and every reader, check, drawing, mesh and cut-list line is unchanged (`CutList.dovetailIdentity.test.tsx`, and every
      existing identity test passes unedited).
    - **The layout** (`dovetailLayout(H, N, s, p)`, spec §3.2, the user's rule: hand-cut, half pins at both edges): `H` is the length
      of the dovetail's J span (`dovetailSpan(b, d)`, the Lipped clause below: the part's own J size along `jointLineOf(dim)`, the
      non-thickness dimension other than `dim`, for every entry that does not share the part's J lips and has no plain margins, the Uneven
      clause below); `Te = (H − (N + 1)·p) / N`; along J from the
      span's start at the OUTSIDE plane (the tail part's end face = the pin part's outside face): a half pin `p`, `N` tails `Te` separated by
      `N − 1` pins `p`, a half pin `p`. Every boundary is computed DIRECTLY (`p + k·(Te + p)` for tail `k`, never a running sum),
      except that the last tail's far edge IS the last half pin's near edge, `H − p` (one boundary, computed one way: a build
      ruling), and the last bound is `H` itself. Moving inward by `x`, every tail–pin boundary moves INTO its tail by `x / s`. **The
      layout is a palindrome along J**, so a turn or a mirror along J moves nothing. Every reader of a boundary (the view curves,
      the snap corners, the inscribed contact boxes, the bench drawings) takes it from `dovetailLayout`, never recomputed: the
      layout's bounds are layout-local (from 0), and every part-local reader offsets each by `dovetailSpan`'s start — exactly `+ 0`
      for every entry that does not share the part's J lips, so those outputs are byte for byte as before (the reader digests in
      `dovetailGeometry.test.ts`, captured before the change). **`Te`
      has ONE home, `dovetailTailWidth(H, N, p)`** (O(1), in the leaf), read by `dovetailLayout`, `dovetailFaults` and the cut-list
      line, so judging or printing a dovetail never builds its bounds array (final review, 2026-10-27). **The count is bounded:
      `DOVETAIL_COUNT_MAX` = 100** (as `HOLE_COUNT_MAX`): load drops more, the planner refuses a typed count over it and starts Auto at
      most at it, and the Tails field reads more as a parse error.
    - **`dovetailFaults(b, d)` is the ONE fault decider**, on the part's own sizes, faults in this order: `count` (not an integer
      ≥ 1), `slope` (outside [4, 12]), `lap` (half-blind, schema 27: a PINS entry with a `lap` not strictly inside its own thickness,
      `!(lap > 1e-9 && lap < thickness − 1e-9)`, NaN included; a tails entry's `lap` is a record only and never faults), `lip` (lipped fronts, schema 34: the Lipped clause below), `depth` (`depth ≥ b[dim]` — for a
      lipped PINS entry `depth + lip ≥ b[dim] − 1e-9`, a computed sum, inv 22, while through and half-blind keep the exact test —, OR with the part's other dovetail on the same `dim` the two RUNS
      (`dovetailRun`: `depth`, plus a lipped pins entry's `lip`) together reach `b[dim]` to 1e-9: the overlap is folded into `depth`, a build ruling) — and, since schema 35, `plain` between `lip` and `depth` (the Uneven clause below) —, `narrow` (a tail at its narrowest,
      `Te − 2·X/s`, narrower than a pin at its widest, `p + 2·X/s`, by more than 1e-9; `X` = `depth` for tails, the part's own
      `thickness − (lap ?? 0)` for pins — on a half-blind corner both are `tP − lap`; exactly equal passes). Copy lives only in `dovetailText.ts` (`dovetailFaultText`). **Authoring refuses
      ANY fault** (the planner: `narrow` through the count, a `lap` earlier at step 3a with the lap sentences, anything else `<part> is
      too short for its dovetails.`); a fault a later
      edit causes (a resize, a thickness change) is KEPT and noted in the part's Dovetails section, never clamped. **A faulted
      dovetail builds NOTHING** (`builtDovetails`, the ONE "which dovetails build" list, memoised per board OBJECT and frozen): the
      part reads as plain stock at that end — no geometry, snap corner, contact box or bench drawing — and only its cut-list line
      (every STORED dovetail is printed) and its fault note remain; the design check reports the misfit with the partner as overlap.
    - **Geometry is inv 48's path** (Spec difference 1: the round-tenon route, not new body code): `geometryBoard` appends each BUILT
      dovetail's waste as SQUARE-span VIEW curves (`dovetailViewCurves`, `CurveSpan.square`) after the round tenons'; ids
      `dovetail/<dovetail id>/<k>` (no loaded id holds `/`, inv 33). Tails: one curve per pin socket (half pins included), through
      the THICKNESS, widening by `depth / s` each side at the baseline; a half pin's board edge stays square. Pins: one curve per tail
      socket, through `dim` from the baseline to the end with ONE square stop at the baseline, narrowing by `thickness / s` each
      side from the `outside` face to the other; **half-blind (the STOPPED socket):** the same prism, its outline in (J, thickness)
      running from the LAP PLANE (`lap` in from the `outside` face, at the tail's outside-plane bounds) to the inside face, narrowing
      by `(thickness − lap) / s` each side — it touches the inside face and the end face only, and the lap slab is uncut wood (Task 1,
      the proof: no fallback was needed). Both describe the same prism. So bodies stay convex, the mesh is WATERTIGHT
      (`dovetailGeometry.test.ts`), `geometryKey` and `boardUVSignature` read the dovetail (inv 15), and every `squareSpan` reader
      skips it as a curve (the cut list's curve lines and signature, the diagram's curve layers, feature keys, `holeFaults`'
      `intoCurve`); the drawings tag no dovetail segment as a curve because every outline is straight (`curveDrawEdges` gives ids to
      ARC chords only; a future arc-bearing joint view would need the exclusion). Instead every edge of a BUILT dovetail's TAG zone
      (`dovetailTagZone`: `dovetailZone`, narrowed on J to the span only for an entry with plain margins, the Uneven clause; closed within DRAW_EPS) that no angle cut or band tags, and that lies on no rectangular cut's region (a
      through groove's edges stay the groove's), carries `<part>:dovetail:<id>`, and the dovetail is keyed on
      the Plans sheet (`Through dovetails, <N> tails, 1:<s>` / `Half-blind …, <lap> lap`, no role words so a corner's two parts share
      a letter; joint callouts spec, 2026-10-31, closing fu 502). **One layout per corner, an exact partition**: the two parts'
      world kept pieces inside the corner square fill it exactly and share no volume (to 1e-9: `dovetailGeometry.test.ts`
      across H, N, s, metric and imperial `p`, turned parts, swapped roles and both run dimensions, mutated; half-blind across laps
      too, with the lap slab the pin part's alone, `expectLapSlab`; the planner's tests through
      the test-only `dovetailFixtures.ts` `expectPartition`).
    - **Snap points** (inv 16; dovetails spec, Amended 2026-11-29, DC-1–DC-2, fu 870, superseding "at the OUTSIDE plane only"):
      a built dovetail offers every corner of every socket outline it draws (`dovetailCorners`, over the ONE `socketOutlines` that
      `dovetailViewCurves` also draws from, so the two cannot drift): a tails part's end-face corners (`bounds[1..2N]`; a half
      pin's outer corner only where it is not on the part's J face — air there; an uneven Hi part's plain margin keeps it) and
      FLOOR corners (`a1`, `c1`, the tails' shoulders), at both thickness faces; a pins part's wide corners on its `outside` face
      and narrow corners (`a + w`, `c − w`) on its INSIDE face, at the end and at the baseline — on wood by construction; the
      sockets are air to `stockProbe`, so nothing is offered in one. **A half-blind pin's wide corners sit on the LAP PLANE** (at
      the end face and at the baseline), never on the outside face, which is unbroken lap wood (its own outline corners stay
      offered: they are real wood; Task 1 ruling).
    - **Load** (v26, `docs/versioning.md`): `validateDovetails` DROPS a malformed entry, never the part (not an object, `dim` not
      length | width, `end` not min | max, `role` not tails | pins, `count` not an integer from 1 to `DOVETAIL_COUNT_MAX` (100), a non-finite or non-positive
      `slope`, `pin` or `depth`, a pins entry without `outside` min | max, a second one for a `(dim, end)`: the first in RAW order
      wins), drops a tails entry's stray `outside` (the entry kept), and KEEPS a well-formed faulted one (a slope of 1:20); ids per
      board (per Shape for a Shape) by `takeId`, a `/` re-minted. Copies (`copyBoard`, Duplicate, copy in a row) re-mint ids. A
      schema-25 build refuses a 26 file. No upgrade step (absent means none). **v27 (`lap`):** a present `lap` that is not finite and
      > 0 DROPS the ENTRY (the part kept); a valid one is copied as is on EITHER role, an absent one stores no key; a well-formed
      FAULTED lap (at or past the thickness) is KEPT and noted; a schema-26 build refuses a 27 file (it would rebuild each entry
      field by field, drop `lap` and load every half-blind corner as through). No upgrade step (absent means through).
    - **Shared and mirrored**: `dovetails` is SHARED in `LINK_FIELDS` (inv 45), exactly as `tenons`: stored once on the Shape, a fresh
      copy per user (`copyDovetail`), `sameShared` in order with ids, `groupSignature` its sorted `dovetailValues`, `alignedTo` adopts
      the representative's ids only when `sameDovetail` matches in canonical order; a key present as `[]` or `undefined` is a REMOVAL
      (inv 46). Every mirror is a FLAG FLIP (inv 44, `mirrorDovetails`, its own inverse; `lowerDovetails` lowers through one mirror,
      an untouched entry back to the stored object): along `dim` the `end` swaps, along the thickness a pins entry's `outside`
      swaps, along J nothing but a lipped pins entry's `lipEdges` (`min` ↔ `max`) and an entry's plain margins (`plainMin` ↔ `plainMax`, an
      absent one staying absent, both in ONE new object; schema 35) — an entry with neither: the SAME object, and the SAME array when no
      entry moves. `DOVETAIL_FIELDS` (inv 40, every field but `id`, `satisfies`) is "same dovetail":
      `sameDovetail`, the cut list's `dovetailSignature` (exact, order-independent, ids ignored, over the STORED dovetails). **`lap`
      is in `DOVETAIL_FIELDS`** (after `outside`; a half-blind side and a through side are different rows, and so are two laps), and
      **`dovetailValues` OMITS an absent `lap`** (a present one appends `|lap=<v>`), so every through row's key is byte for byte as
      before (pinned by literals). **`lap` flips under nothing** (a distance from `outside`, which already flips): `mirrorOne` was
      unchanged by it. `lip` and `lipEdges` follow `lap`'s pattern (in `DOVETAIL_FIELDS` after `lap`; `dovetailValues` appends
      `|lip=<v>`, then `|lipEdges=<v>`, each only when present), and `lip` flips under nothing; `plainMin` and `plainMax` likewise, after
      `lipEdges` (`|plainMin=<v>`, then `|plainMax=<v>`, each only when present), so every even corner's row key is byte for byte as before.
    - **The planner is the dovetail kind of the shared corner planner** (`dovetailPlan`, `applyDovetails`, the store's
      `dovetailCorners`; `cornerPlan.ts` holds box joints' corner finding, run-out, corner-region refusals, linked-Shape planning and
      `writeCorners`, factored out unchanged, inv 61, with its touching-neighbours tie-break, fu 891; the kind supplies `featureOf`, `removeAt`, `planCorner`, `addAt`, `signature`).
      Every refusal before any mutation, in order (`dovetailPlan`'s doc comment): the slope, then a typed count; then the shared
      planner's (a part in a mirrored copy; the corners and their refusals; then, step 3a, before any end moves, per corner a
      half-blind lap not strictly inside the pin part — `DOVETAIL_LAP_PARSE` or `dovetailTooThin`, below; per part end the plain-stock
      test, the run-out and the corner region's cut and hole), with each corner's too-narrow sentence (`planCorner`) before the linked checks (mate,
      disagreement, the link post-condition); then any other fault of a NEW dovetail (too short). ONE undo entry; none while exploded (inv
      47) or gesturing; held points judged on the written document (`judgeHeld`, inv 24). **Which part takes the tails**: box
      joints' `RUN_RANK` (the part whose run axis ranks first in Z, X, Y; a drawer's sides), Swap inverts. **Auto**: `N =
      min(DOVETAIL_COUNT_MAX, max(1, round(H / 1.5")))` (38 mm metric), lowered by one while `narrow` holds on either part; `N = 1`
      still faulting refuses (`… too narrow for even one tail at 1:<s> — try a shallower slope or a wider part.`; a count of 2 or more
      that faults: `… too narrow for <N> tails at 1:<s> — try fewer tails.`; every printed count reads `1 tail` / `<N> tails` through
      `tailWord`). **Re-plan (spec G3, change only what is asked)**: on a corner whose two ends already carry one tails
      and one pins dovetail (read off the ORIGINAL parts), a null count KEEPS the stored count (lowered as Auto only when the new
      slope faults it), the corner KEEPS its stored pin width (the current tails end's: a units switch alone never changes a joint;
      a new corner takes `pinWidth(doc.units)`; final review, 2026-10-27), the current tails part keeps the tails, and Swap flips
      relative to it. **Linked users**: the Shape-local
      signature (role, count, slope, pin, the pins' `outside` through the user's thickness flip, plus the generic run dimension,
      Shape-local end, depth and size) is compared exactly (sizes at 1e-9, inv 61's R-F1); a user mirrored along J at the SAME turn as
      its mate SUCCEEDS when the Shape takes the TAILS (the palindrome), unmirrored users at opposite turns and Mirror's own pair (a
      mirrored user at the inverse turn) succeed taking the PINS; **a user mirrored along J at the SAME turn whose Shape takes the PINS
      refuses** with the disagreement sentence (its pins would be narrow on its INSIDE face; a build ruling, fu 507;
      `dovetailPlan.test.ts`' carcass cases) — Swap (the linked parts take the tails) or Unlink. Write-back is `writeBackParts` (`keepWorld`), the link post-condition refuses a split link.
    - **Half-blind (dovetails chunk 3, schema 27; half-blind spec §3, §4).** The drawer-front joint: the pin part P keeps a LAP of
      solid wood in front of its sockets, measured from its outside face; the tail part T runs out to the LAP PLANE (`lap` inside P's
      outside face), not to that face. Both ends of a corner always carry the same kind (one `lap`, on both entries).
      - **The inset hook (`cornerPlan.ts`):** `JointKind.inset?(c, side, doc, nameOf)` was the first optional hook (box joints do not
        implement it, so their plans are byte for byte as before; lipped fronts added five more, the Lipped clause below). **Step 3a** of `planCorners`: per corner, side 0 then side 1,
        BEFORE any end moves, the kind gives the inset `L` (a string refuses; only `L > 0` is kept). Step 4 builds an inset end's
        `EndOp` with **`far` moved `L` back into the other part** (`far = e.far − e.side·L`: `moveEnd` lands a moving MIN face exactly
        on `far`, so moving only `size` would be wrong on the min side — mutated), the size computed from that `far` exactly as
        before, and `depth = e.depth − L`; an end with no inset takes the original three expressions. Every downstream reader (the
        exact run-out, inv 25; the corner region; the stored `depth`; the linked Shape's replay, which reuses the ops; the signature)
        reads those numbers. Consequence of the order: a lap refusal shows before step 4's plain-stock refusal on another part.
      - **`dovetailCornerStyle(c, doc, opts, nameOf)` is the ONE tails-side and lap decision** (exported; `inset` and `planCorner` both
        call it, so both read one answer): the tails side (the re-plan's current tails part, else `RUN_RANK`, then Swap); the kind
        from the `joint` option (`'keep'` default | `'through'` | `'half-blind'`; under `keep` a corner already dovetailed keeps its
        kind and **the PINS entry's `lap` decides** — present means half-blind, even when the tails entry disagrees; a new corner is
        through); the lap: a typed `lap` as typed (stored EXACTLY, inv 25), else a re-plan whose pins part is unchanged keeps the
        stored pins `lap`, else **`autoLap(P.thickness, units)`** = a third of the thickness rounded to 1/16" (whole mm metric), at
        least 1/8" (3 mm) — 3/4" → 1/4", 18 mm → 6 mm. So Swap on a half-blind corner re-chooses a blank lap by Auto against the NEW
        pin part. A typed lap ≤ 1e-9 or NaN refuses with `A lap must be a length more than 0.` (`DOVETAIL_LAP_PARSE`, also the Lap
        field's parse error); a lap ≥ `P.thickness − 1e-9` with `<part> is too thin for a <lap> lap.` (`dovetailTooThin`): the
        `lap` fault's own bounds, decided at step 3a, before any mutation. A lap typed while every corner ends up through is ignored
        (no key, the note silent on it).
      - **The planner reads the true extent:** `planCorner`'s `narrow` probe builds each side's trial `Dovetail` WITH the lap, so
        Auto counts and refuses on `X = tP − lap` (a 1-1/2" front at 1:4 takes 3 tails half-blind, 2 through). `addAt` spreads
        `lap` onto BOTH entries only when non-null (a through entry never gets the key); the kind's `signature` appends the lap, so
        linked users must agree on it; `DovetailPlan.corners[]` carries `lap: number | null`. A re-plan to `Through` moves each tail
        end back out by exactly `lap` (a side with two half-blind ends grows `2·lap`), and to `Half-blind` shortens it the same way.
      - **The words** (`dovetailText.ts`): the success note names the kind and the lap — one shared layout `Dovetailed <n> corners,
        half-blind: <N> tails, 1:<s>, <lap> lap.`, else per corner `<A> and <B>: <N> tails, 1:<s>, half-blind, <lap> lap.` (a mix of
        kinds or laps takes the per-corner form; a through corner's lines are byte for byte as before). `dovetailedLines`' `units`
        and `lap` are optional, and a layout with a lap and no units THROWS (no silent imperial default; a build ruling). The panel
        (`Dovetails.tsx`): a `Joint` select (`As they are` / `Through` / `Half-blind`) and a `Lap` field (blank is Auto, a length in
        the document's units, inv 5's draft rules; disabled for Through; a parse error disables the button unless Through). The
        store's `dovetailCorners(ids, slope, count, swap, joint = 'keep', lap = null)`: ONE undo entry, refused while exploded.
    - **What a dovetailed part may carry** (spec §3.6; widened by joints on featured parts, the Featured clause below): **a dovetailed
      part refuses any feature not clear of its joint (the ONE predicate), the show-face slab exempt; leans and round tenons refuse.**
      Still plain stock: a lean or round tenon refuses dovetails (`<part> has <…> — dovetails work on plain stock for
      now.`). (Until fu 503 a box joint did too, and Box joint the corners refused a dovetailed part: the Mixed clause below.)
    - **Mixed corner joints (fu 503, 2026-12-19; spec `2026-12-19-sloyd-mixed-corner-joints-design.md`; no schema change).** A part may
      carry box joints AND dovetails at the two ends of ONE dimension (a drawer side, tails at the front, fingers at the back), each
      planned, re-planned, recognised, judged, printed and stretched by its own kind exactly as alone (measured: either order, the
      sides or the front and back running out, half-blind and Ends-only lipped fronts, linked sides plain or mirrored, Stretch on
      every axis, all exact against each kind planned alone). Neither `featureOf` names the other kind. Four rules, each in the
      kinds, none in the readers: **R1** an end holding one kind refuses the other (`JointKind.endRefusal`, read before `removeAt`,
      which removes only its own kind: `boxOnDovetailEnd`, `dovetailOnBoxEnd`, the biscuit-slot sentence's form); **R2** a part
      holding the other kind on ANOTHER dimension refuses (step 3, the new optional `JointKind.crossDimRefusal`, after
      `jointedDims`' test; kept out of `jointedDims`, which also gates the restored retry, fu 982: `boxDovetailsTwoEdges`,
      `dovetailBoxTwoEdges`); **R3** a lipped corner's J move refuses on a part with a finger set (the dovetail kind's `endRefusal`
      asked for each J face that moves, step 4b; at that point any set is on another dimension, R2 having run:
      `dovetailLipsBesideBox`); **R4** Box joint the corners refuses a part whose stored dovetail `carriesJLips` (`boxBesideEdgeLips`).
      Without them (measured): R1 stored both kinds at one end; R2 ran a dovetailed Front's top face up into a lid (the sides 0.406"
      into it); R3 lost the box corner (1 → 0); R4 planned plain margins under a lip rabbet; each SILENT (no misfit, no check).
      **The net:** `dovetailPlan` writes its plan and refuses (`dovetailPartsBoxJoints`) when a box-joint corner that paired before
      (`fingerCorners`, by part ids and ends) no longer does (`partedBoxCorner`; a document with none is not written twice). No input
      reaches it past R1–R3 (with R3 switched off the lipped cases refuse through it: mutation-tested). The box planner has none:
      its guards are named instead (Claude's call): its run ends move, and R1, R2 and R4 leave a dovetail only at the other end of
      that dimension, an end feature `resizeEnd` keeps; a part moved whole is D4.3's (below); and a net would need the dovetail
      pairing (`storedCorners`, `dovetails.ts`), which `boxJoints.ts` cannot import without a cycle. **A part MOVED whole (fu 982's move-out, step 3b) carries its other end along** (review finding 1: a
      box re-plan moved a thinned Back off a sound dovetail; `featureOf` had been D4.3's guard): the optional `JointKind.crossJoints`
      (the other kind's word and ends) makes D4.3 refuse a moved part carrying any, naming the part meeting that end (`meetsEnd` as it
      stands; `MOVE_OUT_COPY.feature`), else `MOVE_OUT_COPY.carried`; CONSERVATIVE, as D4.3's holes.
      On a dovetailed part the Lean and Round tenons ADDS refuse (`<part> has dovetails — remove them first.`; a clear never does; Bore
      leg sockets' Tenon the legs too); an angle cut, curve, profile or band is judged by `notClear` (the Featured clause). **A cut or
      hole reaching a dovetailed end's ZONE** (`dovetailZones`: `dovetailRun` — `depth`, plus a lipped pins
      entry's `lip` — back from each STORED dovetail's end, the whole section, a faulted one included; then a J-lipped part's J
      strips, appended after the per-entry zones, the Lipped clause below) refuses on add or edit (`<part> has dovetails at that end
      — keep other features clear of the joint.`, `dovetailMoveClear`, widened from `… keep cuts and holes clear of the joint.` by joints
      on featured parts): `addCut`/`updateCut` (`dovetailCutRefusal`), `addHoleRows`/`updateHoleRow`, Add stretcher and
      Bore leg sockets (`holeTouchesBox`). A part that ALSO carries a finger set (hand-cut) is judged against both kinds, dovetails
      first: holes against every `jointZones` zone, cuts by `dovetailCutRefusal` then `fingerCutInZone` (code review R11, F2: the
      store returned after the dovetail check). **A cut running straight THROUGH that end along the dovetail's run is exempt**
      (`cutRunsThrough`, the corner planner's ONE predicate: a drawer bottom's groove). Half-blind changes neither: the zone is
      `depth` back, whole section, so a pins part's zone includes its lap, and the through-groove exemption holds on a half-blind
      pins part too (a build ruling: a groove deeper than `tP − lap` would breach the lap unrefused). Cuts and holes keep these
      helpers; the show-face slab exempts only the four kinds. So `holeFaults`, `holes.ts` and `stockProbe`
      never meet dovetail waste at an authoring path (a resize moving an existing hole into a zone is fu 506; `fitStretcher` has no
      zone check, fu 508). The void store actions that refuse now return `string | null` (Spec difference 2; since joints on featured
      parts `updateAngleCut`, `updateCurve` and `updateProfile` too) and each panel shows the sentence as its alert.
    - **The checks** (spec §5.3, the user's ruling; inv 38, 39): a part with a BUILT dovetail is `realBodied`, so overlap and
      `partMass` read its real bodies; `contactRegions` trims every region to the wood behind each baseline, then adds per tail (at
      its baseline span) or per pin and half pin (at its outside-face span) the box INSCRIBED at its narrowest J span over the
      dovetail's whole depth, intersected with the untrimmed regions. The angled cheeks are never contacts; the two parts'
      inscribed boxes only ever touch; a tail's flat underside rests on the pin part's wood behind its baseline. **No new kind of
      support** (inv 39 untouched): a dovetailed drawer on the floor and a carcass whose top takes the tails onto two sides check
      clean (`designCheck.dovetails.test.ts`). A part whose dovetails are all faulted checks exactly as its dovetail-free twin.
      **Half-blind:** the pins' inscribed boxes are unchanged (their narrowest span over the whole thickness; in front of the lap
      plane that is lap wood), plus ONE lap-slab box per built half-blind
      pins dovetail (whole J, run `depth`, outside face to lap plane; inv 38); a half-blind drawer (half-blind front, through back)
      and the carcass with a half-blind top check clean; a faulted half-blind front checks as its plain twin. **Lipped:** the
      Lipped clause below.
    - **Joinery, Refine and Repair** read ONE predicate, `cornerJointed(b)` (`leanKeep.ts`: a recognised finger set OR a stored
      dovetail, faulted or not), at every KEEP and LEAVE-ALONE site; the finger CLAIM sites (`fingerClaim.ts`, `refineDesign.ts`,
      `cutlist.ts`) stay finger-only — a dovetail is not a cut, so `gateUnjoin` never sees it and there is nothing to claim (pinned,
      `dovetailsRefine.test.ts`). **Joinery leaves a dovetailed part's size and place alone** (`<part> has dovetails, so joinery
      leaves its size and place alone`, decided before any mutation); **as box joints since fu 662, a pocket INTO a dovetailed part is skipped
      or refused when it reaches a dovetailed end's zone** (`intoCornerJoints`, was `intoDovetails`: a PROBE pocket judged by the store's
      `dovetailCutRefusal`, so a groove running through the end joins; since fu 662 a finger set's zone the same way, dovetails first, as
      the store's `cutZoneRefusal`), and a half-lap notch likewise. **Refine keeps dovetailed parts and dovetailed
      ASSEMBLIES whole** exactly as box-jointed ones (`keepsExactly`, `keptParts`, inv 56, 61), the words by kind (`has dovetails`,
      `"<placement>" is an assembly with dovetails …`, both kinds named when both); a joined Refine fixes new sites touching a kept
      part as butt, keeps a recorded joint as recorded, and the (c) guard (`changedKept`, `fingerClaim.ts`, was `changedBoxJointed`; its corner-jointed rule compares the dovetails too)
      returns the design UNJOINED with `Joinery would have changed <name>, which Refine keeps as it is for its dovetails, so the
      design comes back unjoined.` **Repair never changes a dovetailed part** (`changedDovetailed`: a result that would refuses the
      whole repair). Generate never authors a dovetail; the design schema and `toWireDesign` are byte for byte the same.
    - **Joinery may CHOOSE a dovetail, only through THE planner (fu 501, 2026-12-20), exactly as a box joint (inv 61, fu 488).**
      `dovetail` is a joinery kind with no sizes: THROUGH corners with Dovetail the corners' defaults (`DOVETAIL_AUTO`,
      `generate/joints/cornerKinds.ts`: slope `DEFAULT_DOVETAIL_SLOPE` 1:8, Auto count, `swap: false` so `dovetailCornerStyle`'s run
      rank picks the tails side, a drawer's sides). The ONE corner trial (`cornerTrial`, `alreadyJoined.ts`, run for `BOX` then
      `DOVETAIL`) ADDS it after `box-joint`, before `butt`, at END-INTO-FACE sites `dovetailPlan` dovetails (together first, each alone on
      a refusal), never at a `jointed` part or a definition copy, never a ruled-out entry. `applyJoints` skips it; the ONE corner build
      (`buildCorners`, `cornerBuild.ts`) writes it through `dovetailPlan` + `applyDovetails` after the box joints (whose corners
      `partedBoxCorner` keeps), before the loose build; a refusal is a butt with a note and a repair line, never a violation (inv 41).
      Lipped corners are never chosen (residue of fu 501). No dovetail layout is decided anywhere else.
    - **Joinery may CHOOSE a half-blind dovetail, the same way (fu 501's half-blind round, 2026-12-20).** `half-blind-dovetail` is a
      third corner kind (`HALF_BLIND`, `cornerKinds.ts`: `DOVETAIL_AUTO` with `joint: 'half-blind'`, lap Auto), its trial run after
      `DOVETAIL`'s and its build after the through dovetails (either order gives the same parts, measured). Which part takes the pins
      and so keeps the lap is `dovetailCornerStyle`'s alone: the trial records it on the offered site (`Site.lapIn`, from the plan's
      corner `tails`) and the site message prints `half-blind-dovetail (lap in <part>)`; the model never sets a Swap or a lap.
    - **The cut list** prints one line per STORED dovetail (`dovetailLine`, `dovetailText.ts`, after the finger-set lines and before
      the square-tenon lines; a faulted one still printed), and on the TAIL part's row only, beside its diagrams, the bench drawings
      (`dovetailBenches`, `dovetailBench.ts`: one pair per distinct fault-free tails layout, two equal ends one pair noted `both
      ends`; figure A the tail board's face, figure B the pin board's end grain, side by side at one scale, rendered by
      `DovetailBench.tsx`). Every string is assembled in `dovetailBench.ts` (inv 19), lengths through `formatLengthBare` (inv 52:
      bare mm in metric); the label size is PartDiagram's (each figure `FIG_W / VIEW_W` of the row); the chain is drawn in full only
      when every label fits its own span, else each distinct value once at its first span with the overall `H` on both figures.
      The pin part's row carries its line only. **Half-blind lines** (copy review owed, fu 518): tails `Half-blind dovetails — <N>
      <tail|tails>, 1:<s>, pins <p> at the narrow end, <depth> deep, at the <dim> <end> end; this part has the tails, each <Te> wide at
      the end.`; pins `…; this part has the pins, their narrow ends behind a <lap> lap on its thickness <outside> face.` — ONE
      template for both kinds (only the head word and the pins clause branch), a through line byte for byte as before. **Half-blind
      bench:** the bench's `layoutKey` includes the lap (a through and a half-blind tail end of one depth are two benches); figure B's
      pin-board thickness is `depth + lap`, its sockets run from the lap plane to the inside face, the chain sits at the lap plane, the
      ticks run down to it, a `.cutlist-bench-lap` band is drawn over `[0, lap]`, and a `lap <x>` label (`benchLap`,
      `formatLengthBare`) shares the outside face's label row; figure A is unchanged in form (its baseline at `tP − lap`); a through
      figure has no `lap` key. No third figure (spec §5.2; fu 517). Follow-ups 497–515 (fu 497 closed for the joint, its heights half
      in fu 485) and 516–521 (half-blind).
    - **Lipped (lipped fronts, fu 516, schema 34; spec `2026-10-31-sloyd-lipped-fronts-design.md` and its *Amended (build)* block).**
      The lipped (rabbeted) drawer front: **a lipped corner is a half-blind corner whose LAP is the lip's thickness**, and the pin part
      P runs on past the tail part T's outside face by the lip `L`, its end rabbeted; with `lipEdges` its J faces (part-local) do too.
      The rabbet depth is `tP − lap`, derived, never stored (one number describes the tails' length and the rabbet: spec §9.4). Every
      through, half-blind and dovetail-free document is byte for byte as before (the reader digests; no `lip` or `lipEdges` key
      anywhere — never `0`, never `undefined`). A lip goes only on the pin part; a lipped corner is always half-blind.
      - **Stored:** `lip` (> 0, inches) on BOTH entries of a lipped corner, the same value, only alongside `lap` (the tails entry's is
        a record: its line and the note read it; P's geometry, faults and zone read P's). `lipEdges` on the PINS entry only, part-local
        on J (`jointLineOf(dim)`): absent ends only, `min`/`max` one J face, `both` both. `lipOf(d)` (private) is the lip only on a
        PINS entry that also has `lap`, else 0; **`dovetailRun(d)` = `depth + lipOf(d)` is THE run length** every run reader takes (the
        zone, `dovetailCutRefusal`'s `cutRunsThrough`, the paired `depth` fault, the contacts' behind trim; `+ 0` elsewhere).
        `carriesJLips(d)` (a pins entry with `lipEdges`, `lip` and `lap`) and `dovetailJLips(b)` (`{ min, max }` from the FIRST stored
        entry carrying J lips) live in the leaf.
      - **Geometry** (inv 48's path; Task 1 the proof: no fallback needed, watertight, convex, the partition mutated): **the SHOULDER
        plane** is at `E − σL` (`E` the end face's run coordinate, `σ = +1` at a max end, `−1` at a min end), the plane of T's outside
        face. The sockets are half-blind's outline (lap plane to inside face) over the run span from the baseline `E − σ(L + depth)`
        to the shoulder, both stops square. **The end rabbet** is one more square-span view curve, `dovetail/<id>/rabbet`, through J
        over P's whole J (no stops), outline `[shoulder, E] × [inside face, lap plane]`. **The J rabbets** (`lipEdges`):
        `dovetail/<id>/rabbet-<min|max>`, one per lipped J face, through `dim` over the whole run, outline `[J face ∓ L, J face] ×
        [inside face, lap plane]`, built ONCE per part from **`dovetailJRabbetSource(b)`** (the first BUILT entry carrying J lips,
        matched by `(dim, end)`, never object identity; a build ruling: the `lip` fault makes every building J-lipped entry agree with
        the first stored). **`dovetailJStrips(b, dim)` is the ONE strip arithmetic** (each lipped J face's `L`-wide strip), read by the
        J rabbets, the corners, the zones, the contacts and the drawing. The end and J rabbets overlap at the corner and build convex
        and watertight as they are. The partition holds over the joint region; each rabbet is air in both parts, each lip P's wood
        alone (`dovetailFixtures.ts` `lippedCorner`, `expectLipRabbet`).
      - **The J span (`dovetailSpan(b, d)`, in the leaf, re-exported):** `[lips.min, b[J] − lips.max]` — the SHARED span, T's J extent —
        ONLY for an entry that itself SHARES the part's J lips (a pins entry on the source's `dim` with equal `lip`, `lap` and
        `lipEdges`); every other entry gets `[0, b[J]]`, so an alien entry beside a J-lipped one never inherits a shrunk span (fix
        round 2: the J-lipped entry faults and builds nothing). Every reader lays out over the span's length and offsets every bound by
        its start (the view curves, the corners' stations, `narrow`'s `Te`, the contacts' boxes, the cut-list `Te`, the bench's `H`
        through `benchHeight`).
      - **Faults:** `depth` is judged on `depth + lip` (above). **`lip`** (after `lap`, before `depth`; kept and noted, builds
        nothing; `FAULT_REASONS.lip`): a lipped PINS entry whose part's other lipped pins entry (found by `(dim, end)`)
        differs in `lip`, `lap`, `lipEdges` or its `outside` face (code review R11, F3, the user's ruling 2026-11-24: a Z-shaped front's
        corners lap OPPOSITE faces; `outside` absent reads `'min'`), OR whose span is ≤ 1e-9; and **the alien clause**: an entry carrying J lips faults when
        any other entry on the part is not a pins entry on the SAME `dim` sharing its `lip`, `lap`, `lipEdges` and `outside` (a tails, through,
        half-blind or other-`dim` entry; only the J-lipped entry faults, the alien builds on its whole J). The planner never produces
        `lip`; hand-edited files reach it. So the order is `count`, `slope`, `lap`, `lip`, `depth`, `narrow` (since schema 35 `count`, `slope`,
        `lap`, `lip`, `plain`, `depth`, `narrow`: the Uneven clause).
      - **Snap points** (inv 16): a lipped pin's socket corners sit on the lap plane at the shoulder and the baseline, never at `E`
        and never on the outside face; at each J face the end rabbet's drawn corners (`(E, lap)`, `(shoulder, inside)`,
        `(shoulder, lap)`; at a lipped J face `F` the first stays on `F` and the two shoulder corners sit at the rabbet's cheek
        `F ∓ L`); the J-rabbet source adds the J rabbet's drawn corners at a run end with
        no built end rabbet. Nothing is offered in a rabbet's air.
      - **Zone:** `dovetailRun` back from the end (the joint and the end rabbet); a J-lipped part appends each J strip (`L` wide,
        the whole run and thickness) AFTER the per-entry zones (index-by-entry callers, `dovetailCutRefusal` and `stretchPart`, are
        unaffected), and **a cut or hole meeting a J strip refuses with NO run-through exemption** (a groove along it would breach the
        lip). The J-strip ZONES come from the part's first STORED J-lipped pins entry, the J rabbets from the first BUILT one; the
        `lip` fault makes them agree on every document that builds, and a faulted part refuses more, not less: the J strips take NO
        slab unless every J-lipped entry shares one `lap` and `outside` (R11, F3; so no stored order, which a mirror re-sorts, picks a
        face). A faulted part whose J-lipped entries disagree on `lip`, `lipEdges` or `dim` still takes the strips' REGIONS from the first
        stored one (recorded, fu 882: order-dependent only on a faulted, hand-edited file). Readers follow: the store's cut and hole refusals, joinery's pocket skip (`recipes.ts`, through `dovetailCutRefusal`),
        `stretchPart`'s `dovetailsAcross`, and the drawing's callout tagging (`drawing.ts` `jointZones`: each J strip under the J-rabbet
        source's tag).
      - **The planner** (`cornerPlan.ts`; box joints implement none of these, so their plans are byte for byte as before): the
        optional `JointKind` members **`outset`** (step 3a, after `inset`: how far P's end runs PAST T's outside face; step 4 builds
        its `EndOp` with `far = e.far + e.side·L`, the size from that `far` — a moving MIN face lands exactly there, mutated — `depth =
        e.depth`, and **`EndOp.lip = L`**, present only when > 0; an end both inset and outset throws, a programming error),
        **`storedLip`** (the candidate test `reach` judges an end at `end − side·storedLip`: a re-plan finds a lipped front only
        through its STORED lip; a front overhanging by hand is still not a corner), **`agree`** (once over every corner, end of step
        3a: a per-corner hook cannot see whether a part's other end is re-planned in the same action), **`storedJLips`** (step 3's
        heights test `heightOn` judges each part's J span LESS its stored J lips, nothing else; a flush front taller than its sides
        refused with the heights sentence until uneven corners, fu 485: the Uneven clause) and **`jLips`** (per corner in step 3a, after `inset`/`outset`, before
        `agree`: P's J move, or null, or a refusal). `regionRun(op)` = `op.depth + (op.lip ?? 0)` is the corner region's run (the last
        `tT + L`: the joint and the rabbet) and `cutInTheWay`'s `cutRunsThrough` depth; `sigOf` appends the op's lip and the final J
        size. **The J move (step 4b):** after a part's run ends move, `moveJ` moves its world J faces EXACTLY to `[T0 − below, T1 +
        above]` through `resizeEnd` on J (features keep their world places; `resizeEnd`'s refusal reads the cut-in-the-way sentence;
        a face already on target is not moved). A part takes ONE J move, from its first corner; the corners' moves compare at 1e-9
        (`J`, `below`, `above`, `|Δlo|`, `|Δhi|`) and a real disagreement returns **`CornerCopy.lipsDisagree`** (a backstop past
        `agree`). **Every J strip the move leaves is judged like a corner region** (`jStrips`): a stored cut meeting one by more than
        1e-9 refuses with the cut sentence (no run-through exemption), a hole touching one with the hole sentence — `resizeEnd`'s
        rebase would otherwise extend a cut running out at the moving face into the new lip, under the J rabbet. Only P ever moves on
        J, on a lipped corner or one converted FROM lipped (the faces return to T's). The Shape's own board replays the outset through
        the same op and the J move with its sides flipped by `flips.j`; linked users compare the run and J sizes at 1e-9.
      - **`dovetailCornerStyle` gains `lip` and `lipEdges`** (still THE one answer; `inset`, `outset`, `jLips`, `agree` and
        `planCorner` all read it). In order: **FIRST, for every Joint**, a re-plan whose stored PINS entry has a lip and whose new
        tails side is that part refuses with the Swap sentence (`dovetailSwapLip`) (a stored
        re-plan only: a hand-made one-entry corner strands nothing); the kind (`joint` `'lipped'`, or `keep` with a stored pins lip);
        the lap and its refusals unchanged (Auto `autoLap`, a third: 1/2"-deep rabbet on a 3/4" front); the lip — a typed one ≤ 1e-9 or
        NaN refuses with `A lip must be a length more than 0.` (`DOVETAIL_LIP_PARSE`, also the Lip field's parse error), else typed
        (stored EXACTLY, inv 25), else kept when the pins end is unchanged, else **`autoLip(units)`** = 1/4" or 6 mm; the edges —
        `keep` keeps the stored pins entry's, `lipped` reads `lipEdges` (`'ends'` none, `'all'` both, `'ends-top'` P's face at world +Y
        through `endFacing`, never a branch on `rotation`, refusing with the top sentence (`dovetailTopNotUp`) when J is not world Y). **The planner reads an absent `lipEdges` as `'ends'`** (`ABSENT_LIP_EDGES`); the
        `'ends-top'` default lives in the store and the select (a build ruling). `agree` (`lipsAgree`, over each part's final
        entries: the planned ones plus stored ones at ends outside the action) refuses the disagree sentence (`dovetailLipsDisagree`) when its lipped pins entries differ in `lip`, `lap` or `lipEdges`, then the facing sentence (`dovetailLipsFacing`, R11 F3) when they lap different faces (a planned end's face is `pinsOutside`, a kept entry's its stored `outside`), then **mixing**: a part that
        would carry J lips may carry ONLY lipped pins dovetails on that `dim` (the mixing sentence, `dovetailLipMixing`; the planner twin of the alien clause). A front lipped at one end and plain or half-blind at the other
        with no J lips is allowed. Auto's `H` is P's J extent less its stored J lips; the pins `narrow` trial of a J-moving part is
        judged at its planned J size. `addAt` writes `lip` after `lap` on both entries and `lipEdges` (Shape-local, flipped under
        `flips.j`) on the pins entry, each only when non-null; the kind's `signature` appends both. **Conversions:** `As they are`
        keeps every lipped corner lipped with its lip, lap and edges (sizes within 1e-9); `Half-blind` or `Through` returns P's ends
        and J faces exactly to T's faces, no `lip` or `lipEdges` left (`removeAt` dropped the entry, and the rabbets with it); `Lipped`
        again restores the sizes exactly. A drawer-bottom groove through the front keeps its world place throughout.
      - **The checks** (inv 38): the tail and pin inscribed boxes span `[E − σ(L + depth), E − σL]` at the span's offset; the behind
        trim reads `dovetailRun`; the lap-slab box runs from the baseline to the END face (the lip is real wood); a J-lipped part's
        behind regions are SPLIT around each J rabbet's air (the J lip's wood stays a contact). No new kind of support: a lipped
        drawer (lipped front, through back) on the floor checks clean with each edge choice; `All round` on the floor puts the bottom
        lip below y = 0 and still checks clean (pinned, accepted: why `Ends and top` is the default); a faulted lipped front checks as
        its plain twin. **Overlay fronts need no code:** a half-blind drawer with a separate false front, broad face to broad face,
        checks clean on the floor and raised (inv 39 (c)) and has its own cut-list row (pinned in `designCheck.dovetails.test.ts`).
      - **The words** (`dovetailText.ts`; copy review owed): the Joint select gains `Lipped` (after `Half-blind`), a `Lip` field
        (blank Auto; enabled for Lipped and As they are) and a `Lip edges` select (`Ends and top` default, `All round`, `Ends only`;
        enabled for Lipped only). Success: `Dovetailed <n> corners, lipped half-blind: <N> tails, 1:<s>, <lap> lap, <lip> lip <where>.`
        or per corner `…, lipped half-blind, <lap> lap, <lip> lip <where>.`, `<where>` in WORLD terms (`lipWhere`: `on the ends`, `on
        the ends and top`, `on the ends and bottom`, `all round`, and `on the ends and one edge` for one edge on a horizontal J, a
        build ruling owed to the copy review). The pins line: half-blind's with the head `Lipped half-blind dovetails` and `; a <lip>
        lip past the joint, rabbeted <T − lap> deep on its thickness <inside> face at this end<edges>.` (`<edges>` `''`, ` and along
        its <J> <min|max> edge` or ` and along both <J> edges`, only for an entry sharing the part's J lips); the tails line takes the
        head only. The Plans callout head `Lipped half-blind dovetails, <N> tails, 1:<s>, <lap> lap, <lip> lip` (`featureKeys.ts`). The
        bench: no new figure (figure B is half-blind's, drawn at the shoulder); `layoutKey` appends `lip`, so a lipped end never merges
        with a half-blind one. The store's `dovetailCorners(ids, slope, count, swap, joint, lap, lip = null, lipEdges = 'ends-top')`:
        ONE undo entry, refused while exploded or gesturing.
      - **Load** (v34, `docs/versioning.md`): a present `lip` not finite and > 0, or on an entry with no `lap`, DROPS the ENTRY;
        `lipEdges` not `min`/`max`/`both`, on a tails entry, or on an entry with no valid `lip`, DROPS the ENTRY; a well-formed faulted
        one is KEPT and noted; absent stores no key. A schema-33 build refuses a 34 file. No upgrade step.
      - **Unchanged rules, one lipped case pinned at each:** Refine keeps a lipped part and its assembly whole, joinery leaves its size
        and place alone and skips a pocket reaching its zone (the rabbet included), Repair never changes it (`cornerJointed`,
        `changedDovetailed`), stretch refuses a line inside `dovetailRun`; weight, drawings and section caps read the bodies.
        Follow-ups 516 (built), 485 (re-worded; closed by uneven corners), and 639–645.
    - **Uneven corners (fu 485, 2026-11-01, schema 35; spec `2026-11-01-sloyd-uneven-corners-design.md` and its *Amended (build)*
      block).** A corner where one part's J span (less its stored J lips) CONTAINS the other's — a flush drawer front taller than its
      sides — is laid out over the SHARED span (the shorter part's whole J extent), and the taller part's wood past it is left PLAIN,
      running out to the same end as the joint. **Hi** is the taller part, **Lo** the shorter. Every even corner, and every dovetail-free
      and through/half-blind/lipped document without margins, is byte for byte as before (the reader digests; no `plainMin`/`plainMax`
      key anywhere — never `0`, never `undefined`).
      - **The heights test, per kind (`cornerPlan.ts`):** an optional `JointKind.unevenCorners: true` (dovetails and, since chunk 2,
        box joints; a kind without it is judged exactly as before, the heights sentence for ANY uneven pair). Step 3 reads each part's
        span through `heightOn` (unchanged): both ends within 1e-9 — EVEN, `c.uneven` absent (a front 1e-12 taller is even); one span
        containing the other (each end inside to 1e-9) — `c.uneven = { hi, shared: [Lo0, Lo1], below, above }` (world J; each margin `0`
        when ≤ 1e-9; **recorded so identical geometry stores IDENTICAL margins at any height** (the final review: the cut list compares
        them exactly, inv 40, and world subtractions split identical drawers' rows): one-sided, the non-zero margin is `HiJ − LoJ`, the
        two parts' STORED J sizes less their stored J lips, never world positions; two-sided, `below` is the world subtraction snapped to
        1/64" (imperial) or 0.1 mm = `k / 254"` (metric) when within 1e-9 of it, else raw, and `above` = `(HiJ − LoJ) − below`; spec
        Amended UC-SD4 as corrected, the rule at `Uneven`); else STAGGERED, refused with `cornerStaggered` (`<A> and <B> each run past the other along the joint; one of them has to cover
        the other's whole height.`). The candidate test (spans overlapping beyond 1e-9) is unchanged. `unevenMargins(hi, J, u)` is the ONE
        world→part-local margin mapping (through `endFacing(hi, J, −1)`; a key only when > 1e-9). **Every kind's `planCorner` takes its
        layout length from the shared span**, never `ea.part`'s whole J (the Auto count, `fingerLayout`'s `H`; read as Lo's stored J size
        less its stored J lips, never the world span's subtraction), so both selection orders
        plan alike to 1e-9. One plain line per uneven corner in the success note (`cornerPlainLine`, both kinds), after the jointed lines,
        immediately before the length lines. **Linked users** compare each end's Shape-local margins (swapped through `flips.j`) in
        `sigOf`'s TOLERANCED tail at 1e-9, beside the two sizes (a two-sided margin off the lattice is still a world subtraction:
        compared exactly it would false-refuse identical linked fronts at another world height); neither kind's own signature carries
        them, and the Shape stores the representative's. The run-out and the corner region are unchanged: Hi's plain wood runs out with its joint, and the
        region (the cut and hole refusals) stays the moved end's WHOLE J, plain wood included (conservative; fu 651).
      - **Stored (schema 35):** `plainMin?`, `plainMax?` (inches, > 1e-9, part-local on J = `jointLineOf(dim)`) on Hi's entry ONLY at the
        uneven corner's end, either role; Lo's entry is unchanged (its whole J IS the shared span), so each entry still says where on its
        own part its joint lies. Margins, not a span: a part resized along J keeps its plain wood and its layout stretches; a re-plan
        re-derives them from the geometry (a side made taller shrinks them; sides as tall as the front remove both keys). In
        `DOVETAIL_FIELDS` (inv 40), `dovetailValues` and the bench's `layoutKey` (each only when present, so an uneven end never merges
        with an even one); SHARED (inv 45); mirrors by flag flips (above). **Load:** each present one must be finite and > 1e-9, else the
        ENTRY is dropped (the part kept); no upgrade step; a schema-34 build refuses a 35 file (it would drop both and lay Hi's joint over
        its whole J).
      - **The span:** `dovetailSpan(b, d)` checks an entry's margins FIRST: `[plainMin ?? 0, b[J] − (plainMax ?? 0)]`; else the J-lips rule
        unchanged; else `[0, b[J]]` exactly. Every reader already lays out over the span and offsets by its start, so the geometry, snap
        corners, faults (`narrow` on the shared span), cut-list `Te` and bench `H` follow with no reader of their own (Task 1, the proof:
        the 1e-9 partition against Lo over the joint region with each plain band Hi's wood alone, convex and watertight bodies, section
        caps, no edge or snap point inside a plain band, socket corners offset exactly by `plainMin`; mutated).
      - **Fault `plain`** (after `lip`, before `depth`; kept and noted, builds nothing; `FAULT_REASONS.plain`, `the plain wood doesn't fit
        the part`): an entry with a margin where a present one is not finite and > 1e-9, or the span is ≤ 1e-9, or the entry or ANY entry
        on the part carries J lips (`carriesJLips`: one part cannot be shrunk on J twice). The planner never produces it. Order: `count`,
        `slope`, `lap`, `lip`, `plain`, `depth`, `narrow`.
      - **Who may be Hi (`dovetailCornerStyle`, still the ONE answer):** through, either role; **half-blind and lipped need the PINS on the
        taller part** — a taller tails part's end stops at the lap plane, its plain wood `lap` short of the corner. Refusals, all before
        any end moves, in order after the Swap-lip refusal: (1) **stored J lips on an uneven corner, whatever the Joint** (`<P> has lips on
        its top or bottom, so it must be exactly <T>'s height plus its lips; make the heights match that first.`, `dovetailStoredLipsUneven`; also when
        the SIDES were made taller: every Joint would give step 4b a move that trims or grows the front silently — before (2), or an
        All-round drawer would be told "Through first" and Through then refuse); (2) a taller TAILS part on half-blind or lipped
        (`<T> is taller than <P>, and a half-blind corner needs the pins on the taller part; try Swap tails and pins.`, `dovetailTailsTaller`; on a re-plan
        of a STORED lipped corner, where Swap itself refuses, `…; make the corner Through first, then use Swap tails and pins.`, `dovetailTailsTallerLipped`); (3) after
        the lap and lip parse rules, new or kept `lipEdges` on an uneven corner (`<P> stands past <T> along the joint; for lips on its top
        or bottom, make it <T>'s height first, or choose Ends only.`, `dovetailLipsOnTaller`). **`Ends only` lips on a taller front are
        allowed**: the end rabbet runs P's whole J, plain wood included. Step 4b never runs on an uneven corner (every case that would reach
        it refuses first). The mixing refusal stays (fu 649).
      - **Readers with code of their own:** the **tag zone** `dovetailTagZone` (the drawing's `jointZones`: J narrowed to the span ONLY for
        an entry with margins, so Hi's plain-wood edges are never tagged as the dovetail; every even entry, J-lipped ones included, keeps
        `dovetailZone` exactly; the REFUSAL zone `dovetailZone` stays whole J); the **contacts** (inv 38: one box per margin); the
        **cut-list line** (`; <a> plain at its <J> min edge`, `; <b> plain at its <J> max edge` or both, before the final period, every
        role and kind); the **bench key** (above). No new figure: both figures are drawn over the shared span.
      - **Unchanged rules, one uneven case pinned at each:** one undo entry, Undo and Redo exact, refused while exploded or gesturing (the
        store); Duplicate and Group keep the margins; Refine keeps an uneven dovetailed drawer whole, joinery leaves it alone and skips a
        pocket reaching its zone, Repair never changes it; stretch refuses a line across the joint on J and keeps the margins on another
        axis. Follow-ups 485 (closed), 646–655.
    - **Joints on featured parts — the Featured clause (fu 498, narrowed; 2026-11-01; spec
      `2026-11-01-sloyd-joints-on-featured-parts-design.md` and its *Amended (build)* block; no schema change).** A dovetailed part may
      carry an angle cut, curve, edge profile or edge band CLEAR of its joint, in either order: the lipped or half-blind drawer front with
      a roundover or thumbnail on its show face, a chest side with an arched foot cutout, a side dovetailed at one end and shaped at the
      other. Every document with no part carrying both a corner joint and one of the four kinds is byte for byte as before (every
      existing identity test passes unedited).
      - **The joint's kept wood intersects the features' kept wood:** a part carrying both is exactly the wood the joint alone keeps AND
        the wood the features alone keep (to 1e-9 by volume, pointwise on grids over the part and every joint zone, a watertight mesh,
        every edge on the surface; `featuredJointFixtures.ts` `expectIntersection` over eight admitted pairings — half-blind, lipped,
        through at one and both ends, box joints; a curve, a stopped swept profile, an end miter; turned; mirrored along J — mutated). It
        holds on the unchanged geometry (JF-SD1): the tails part's face outline does carry the `dovetail/…` view curves, and a swept
        profile built from it carves the tails itself. A KEPT overlap (below) is proved by a point grid aimed at the overlap
        (`expectKeptOverlap`; inclusion–exclusion volume does not apply to overlapping wastes, JF-SD8).
      - **A feature is judged by `jointClear.ts` `notClear(b, zones, bandTypes)`, the ONE predicate** for the four kinds, at the
        planner, the store and the kept-overlap note; nobody re-derives a zone test (cuts and holes keep their own helpers, above). A
        feature is clear when its waste meets no zone's EFFECTIVE box by more than 1e-9 on every dimension: an angle cut by
        `touchedRegion`; a curve and a straight or stopped profile's view curve by `featureMeetsBox` (OPEN); EVERY stored swept profile
        by `sweptWasteMeetsBox` (CLOSED and conservative: touching meets; a faulted one judged by its waste, never only `builtSwept`'s;
        one with no path, or whose judgement throws, MEETS every zone, JF-SD5); a band by its strip (`bandRegions`; zero-thickness tape
        has none and is never judged, JF-SD2). So at the slab boundary (a profile exactly `lap` deep) a swept profile refuses and a
        view-curve one passes (both pinned). Order: angle cuts, view curves, swept profiles, bands; each feature once, at its FIRST
        zone. Words `CLEAR_WORDS` (`cornerText.ts`, re-exported).
      - **Zones and the show-face slab:** `dovetailJointZones(b)`, one `JointZone { region, slab, dim, end }` per `dovetailZones` region in
        order (a J strip takes the first `carriesJLips` entry's `dim`, `end` and slab). **The slab** exists only on a PINS entry with
        `lap` (half-blind, lipped) strictly inside `T` (`lapInside`, the `lap` fault's ONE test: a FAULTED lap has no slab, the whole zone
        judged, code review R11 F1): `slabOn(T, lap, outside)` = `[T − lap, T]` for `outside: 'max'`, else `[0, lap]`, THE range;
        `effectiveZone` removes it from the zone's thickness (null when nothing is left). Never on a tails part, a through entry or a box
        joint, and a band is never inside it. Each zone takes its own entry's slab (JF-SD6). On an uneven corner the zone stays whole J
        and the slab includes the plain margins (a feature in a margin outside the slab refuses, fu 657).
      - **The planner** (`cornerPlan.ts`): `featureOf` narrows to lean, round tenon and the other corner kind; step 4, after each end's
        move (`resizeEnd` keeps every feature's world place) and after its cut and hole tests, judges the four kinds against
        `cornerRegion` with the slab of the PLAN (the optional `JointKind.slab`: the pins side of a lapped corner, `{ lap, outside:
        pinsOutside(c, tails) }` read from `dovetailCornerStyle`; `dovetails.ts` `pinsOutside` is THE outside-face derivation the dovetail kind's `planCorner` stores);
        step 4b's J strips likewise, with the slab, `dim` and `end` of the corner end whose `jLips` gave the move. **After every move
        of a part (its run ends and the J move), and again on a Shape's own board after its replay, a hole row or mortise the move left
        unstorable** (`storableRow`, `storableMortise`: a negative `station` or `inset`, which the loader DROPS) **refuses with
        `holeInTheWay`** (code review R11, A-1: a hole in the wood a half-blind inset or a TOUCH overrun trimmed off was stored at a
        negative station and vanished on the next load; `tenonGrow`'s and Level the ends' rule). A face slot is left to the kind's
        trial-part check (`faceSlotJointRefusal`, fu 857), which words it as a slot. An angle cut or curve wholly in the trimmed wood is
        kept (a curve with its `runs-off` fault, inv 53; an angle cut off the part with none: fu 882, recorded). The first not clear
        refuses with the kind's required `CornerCopy.featureInTheWay`: `dovetailFeatureInTheWay` (`<part> has <an angle cut | a curve |
        an edge profile | edge banding> where the dovetails go — move or remove it first.`). A turned front (90, 270) and a mirrored
        linked front take the slab on their real show face (pinned). **Order independence:** feature-then-joint and joint-then-feature give
        the same document (ids aside) or both refuse naming the same part — pinned for half-blind (the show-face loop, and its inside-face
        control refusing both ways) and through dovetails (the arch with a stopped swept roundover, a centred arch, an end miter, and a
        curve 1e-6 either side of a moved end's zone), for a LIPPED front (the show-face thumbnail, its inside-face control, a top-edge arch
        the J move rebases, a top-edge cove 1e-6 either side of the J strip's slab) and for box joints (JF-SD13, fu 663, closed). The planner
        judges `notClear` on a FRESH object after each move (`{ ...clone }`): the clone is moved in place and the views `notClear` reads are
        memoised per part object, so judging the clone itself read the part as before the move (found by those tests). A RE-PLAN keeps an
        overlap already in its STORED zone at the same end (fu 660, the user's ruling 2026-12-10, reversing JF-SD3): `planCorners` exempts
        exactly the features `keptAt` reads off the stored part through the kind's `storedZones` (`dovetailNotedZones`,
        `fingerNotedZones`, the zones the kept-overlap notes read, keyed `kind|id|dim|end`), at that end only; a feature in no stored
        zone, one only a deeper re-plan reaches, or a kept one reaching ANOTHER end's zone refuses as on a first plan, which is unchanged.
        `zoneHits` (`cornerPlan.ts`) is the ONE zone reading the notes and the exemption share. The Add presets on a corner-jointed part (Angles, Curves, Profiles) take the default
        placement, else its mirror along a jointed dim (the free end), whichever the store would take first (`jointOverlap.ts`
        `clearPlacement` over the store's own decider `addedJointHit`; JF-SD14); none clear, the default, refused as before.
      - **The store:** `addAngleCuts`, `addCurves`, `addProfiles`, `setBands`, and `updateAngleCut`, `updateCurve`, `updateProfile` (these
        three now `string | null`, the no-op guard first) go through `jointClearRefusal(doc, before, after)`, THE store helper for the four
        kinds, before `edit()`, over `jointOverlap.ts` `addedJointHit` (the ONE decider, also asked by the Add presets): judged ZONE BY ZONE over the part's dovetail and finger zones, keyed kind | id | zone; it refuses when the
        after-state has a key the before-state lacks (an add: any hit; an edit: only an ADDED one, so a kept overlap may go deeper into the
        SAME zone but not reach another; JF-SD4), with `dovetailMoveClear` or `boxMoveClear` by the zone's kind; `setBands` judges per id,
        first refusal wins, nothing written. A Shape-linked part is judged on the edited user's world part (its mates' zones are the
        same through the flag flips; pinned). Panels: the select's alert, or a typed field's own error (the refused text and focus kept,
        Escape restores the stored value, inv 5).
      - **Kept overlaps:** a feature a later edit (a resize, a stretch) brings into a zone is KEPT, never clamped, its geometry the
        intersection, and the part's Dovetails section notes it (`dovetailOverlapNotes`, `jointOverlap.ts`, a leaf: one line per feature
        per jointed end, judged zone by zone, a J strip's line deduped onto its entry's `dim`/`end`, a pathless swept profile at every
        end; `<Feature> reaches the dovetails at the <dim> <end> end.`, `dovetailOverlapNote`; computed in a memo, never a selector).
        Since fu 506 (2026-11-02; a Properties resize reached it, Stretch moves a feature with its side) a hole row and a stock-removing
        cut are noted the same way (`A hole` / `A cut`, the user's ruling), judged per zone as the store judges an add: `holeTouchesBox`;
        `meetsRegion` over `clippedRegion` with `cutRunsThrough` by the entry's RUN (`dovetailRun`) exempt, a J strip exempting nothing.
        Fit the stretcher again refuses a socket it MOVES into a dovetail zone (fu 508), as Add stretcher does. **Three-way, stored**
        (fu 509): inv 61's clause, the dovetail kind's `jointedDims` reading `dovetailsOf(b)`'s `dim`. The
        readers on a kept overlap: edges on the surface, watertight, the drawings (every drawn segment on the part's edges) and the cut
        list (the curve's line and the dovetail's).
      - **Readers unchanged, one case pinned at each** (`featuredJoints.readers.test.ts`): the checks (a dovetailed and a box-jointed chest,
        sides with arched feet, front and back raised so only the joint holds them: clean, floor contacts only at the feet; inv 38, 39
        untouched), weight (the intersection's volume × density), section caps (a lipped thumbnail front), the cut list (both lines; a band
        at an unjointed end), Refine (a lipped profiled front kept byte for byte). Perf: `featuredJointsPerf.test.ts` (a lipped front with a
        swept ogee, `partGeometry` and `partMesh`, the minimum of 9). Joinery, Refine, Repair and Generate are unchanged. Follow-ups 498
        (narrowed), 656–664.

    **Rectangular tenons and mortises (inv 67):** a rect tenon is a feature of an END: `rectTenonFaults`' `end` faults one on a
    dovetailed end (`dovetailJointZones`) and its `clear` reads the zone; `featureOf` refuses Dovetail the corners on a part with a rect
    tenon or mortises (`<Part> has a tenon|mortises — dovetails work on plain stock for now.`), for inv 61's reasons; a mortise reaching
    a dovetail zone faults `off-flat` (`mortiseFaults`); a new one touching a zone refuses (`mortiseZoneHit`, closed; Add apron and Fit
    refuse with the zone's own sentence, `dovetailMoveClear`), and one a later edit brings there is noted (`A mortise
    reaches the dovetails at …`).
    **Miter slots (inv 68):** `featureOf` refuses Dovetail the corners on a slotted part (`'miter slots'`, C15, inv 61's reason); a
    slot reaching a dovetail zone faults `meets`. **Miter keys (inv 69):** likewise (`'miter keys'`); a kerf reaching a dovetail zone
    faults `meets`. **Face biscuit slots (inv 70):** inv 61's face-slot END rule word for word (`endRefusal` with
    `faceSlotEndRefusal('dovetails')`, the lipped front's moved J faces included), and the trial-part check (`faceSlotJointRefusal`,
    after `dovetailPlan`'s own dovetail fault check, before `edit()`).
    **A dovetail that no longer fits its partner (fu 514, 2026-12-08; no schema change):** `dovetailMisfits(boards)` (`dovetails.ts`,
    WORLD parts) is THE misfit decider. A corner is the planner's own pairing (`cornerCandidate` with the dovetail kind, which reads
    stored lips: a kindless pairing misses a lipped corner), less every corner whose ends do not both engage (`engagedCorner`, fu 983,
    as box joints), less `touchingNeighbours`' flush-neighbour candidates (a
    `CornerEnd` answer drops every corner holding that end). When it finds none, ONE retry pairs a twin of one part restored
    (`restoredToward`: keeping its face toward the other part, fu 982 (b), fu 979 review) to the thickness the other's stored dovetail was
    cut for (pins: `depth`; tails: `depth + lap`), accepted only when
    both ends carry a stored tails/pins pair and the restored thickness reproduces the stored depth exactly: a Properties thinning of
    a MAX-position part pulls its far face in past the other end, where the candidate test finds no corner (`pastPartner: true`;
    the planner re-plans it by MOVING the part out through this same retry, inv 61's fu 982 (a) clause, which holds for dovetails
    word for word). Both ends must be fault-free (a faulted dovetail has its own note). `wanted` is the
    depth a re-plan writes, from the REAL partner's thickness: the pins end its partner's thickness, the tails end that less the
    stored PINS lap (`dovetailCornerStyle`'s `storedLap`); a misfit is `|depth − wanted| > 1e-9`, both directions. Its readers are
    NOTES only, never a check kind (`checkDesign` feeds Generate's repair loop and joinery's blame; an overshoot is already
    overlap): the Dovetails section's per-row note (`dovetailMisfitNote`, filtered by WORLD part: linked parts share dovetail ids)
    and the cut list's one sheet warning (`CutList.dovetailMisfits?`, absent when none). Row keys, setup lines and benches keep the
    STORED depth (inv 18). A document whose dovetails all fit is byte for byte as before. An oracle test pins `wanted` to what
    `dovetailPlan` writes in every style.
    **A dovetail NOTHING meets (fu 979, 2026-12-09; no schema change):** `dovetailOrphans(boards, of?)` (`dovetails.ts`, WORLD parts)
    is THE orphan decider, through inv 61's `meetsEnd` (with the dovetail kind, so a lipped corner pairs): a stored dovetail is
    orphaned when no other part meets its end, as it is or with one side restored toward the other (the other part to what this end
    was cut for, `cutForThickness` with its own stored lap; or this part to what the other's dovetails were cut for). Mutually
    exclusive with the misfit notes; a half-removed corner (the partner there, its own dovetail removed) is silent; a FAULTED dovetail
    is never reported (its fault note: one fault, one report). Notes only, never a check kind: the Dovetails row's note
    (`dovetailOrphanNote`; Remove is offered only when no other part shares the storage, `sharedOutsideSelection`) and the cut list's
    `CutList.dovetailOrphans?` sheet warning (absent when none). A document whose dovetails are all met is byte for byte as before.
    **Remove takes the JOINT (fu 504, 2026-12-09; no schema change):** `dovetailPartners(boards, id)` (`dovetails.ts`, WORLD parts) is
    THE set a dovetail's Remove takes: the dovetail, every stored dovetail paired with it at a corner, and through shared storage
    everything those reach, to a fixed point. It pairs through the misfit decider's OWN corner walk (`storedCorners`, never a second
    pairing), so a lipped corner pairs, a thinned partner is found by the restored retry, and a touching neighbour is never reached; a
    FAULTED partner is still followed. An end nothing meets takes only itself and its sharers. One `edit()`, one undo entry,
    written back through `mapWorld`. The row names the other parts it reaches before the click (`dovetailRemoveReach`).
63. **`weight.ts` is the ONE place weight is computed** (weight, schema 28 for the density; spec `2026-10-28-sloyd-weight-design.md`).
    A part's weight is the wood the MODEL keeps: the volume of `boardBodies` (read through `partGeometry`; a box body by its spans,
    any other by `bodyVolume`), memoised on the cached `PartGeometry` object (keyed by `geometryKey`, inv 15/50 — never a
    hand-written field list), times its material's density from the catalog (inv 49). **Holes are ignored** (`boardBodies` is
    hole-free, inv 50); a lean moves wood and never changes it. **Solid edging is weighed at its BAND's density** (inv 54: the model
    is the finished size and bodies are untouched by bands): a part's CORE is `woodVolume(finished part) − Σ solid strips`, each
    strip its FINISHED box (`finished` × band thickness × part thickness — never the cut blank `stripBoard`, whose allowances are trimmed off), so core + strips is the finished wood exactly; only the split between densities is
    approximate (a mitred corner's square is in both strip boxes); tape is weighed as core. The core is NEVER weighed on `cutStock`'s
    core-sized board (it keeps the finished part's features at their stored stations on a smaller blank). `weightOf` runs on the
    FLAT document (every Definition copy; hidden parts too, inv 43); `selectionWeight` weighs the named flat parts and their own
    strips. **The cut list sums a group's weight in the SAME visit as `stockInches`** — a part visit adds its core to its group, a
    strip visit its box to the strip's (the band material's) group — so the project total is EXACTLY the sum of the groups. **A
    material with no density makes every total say it is partial and name what it left out** (`no density` under a group's stock, `…, not counting Ash
    (no density)`, Properties' `…, not counting Ash`), and nothing weighed at all reads `not known` — never a silent undercount,
    never `about 0 lb`. `weight.ts` imports nothing from `units`; the strings are `cutlist.ts`' (`weightSentence`, the project
    line) and `units/quantity.ts`' (`formatWeight`: one decimal while under 10, whole from 10, `under 0.1 lb|kg` for what would print
    `0.0`; `approxWeight` the sentence form; `formatDensity`, `parseDensity`).
    **`partMass` and every design check never read density, with ONE exception: the tip check reads it only through `tipDensities`
    (fu 525)**, and only when the GROUNDED parts carry two or more distinct densities and every one is known; then each part's wood (box
    or real body) is weighed at its own material's density. Otherwise (one density throughout, or any grounded part without one) the
    tip check weighs by volume, byte for byte as before: never a guessed density for one part. The sliver rule (`carriedCentre`), edging
    and joint fills stay by volume in the checks. Generate's schema
    stays byte-identical (pinned by hash in `document.v28.test.ts`).

    **Rectangular tenons and mortises (inv 67):** a rect tenon's wood is weighed through the bodies (it is in them); a mortise is
    ignored, as holes are (an over-count of the pocket, about 0.1 in³ each on the stool; fu 715).

    **Splines (inv 68, through splines):** a spline with NO stored `material` changes nothing (the slot is not subtracted, the spline not
    added; exact for one material, so every existing splined project weighs as before). A JOINED slot whose pair stores a `material` takes
    its wood off its own part and adds the spline at the spline material's density: each slot adds `vol · (ρ_spline − ρ_part)` to its OWN
    part, by the slot's filled volume (`splineFills`: pairs whose `sa` stores a material only; a through slot's volume is its
    `throughSlotPieces`, a stopped one's the prism), applied in the SAME visit as the part's core (`fillDelta`, so the cut list's total is
    still exactly the sum of its groups). A spline material with NO density: the fill comes off at the PART's density, the project line and
    Properties name the material (`not counting <material>`), the part's group prints its number with no partial mark (spline wood belongs to
    the Splines rows, as an edging strip is its own piece), and the project total stays partial — never a silent undercount (TS-R9). An
    EMPTY slot — fault-free, in no spline pair — takes its wood off its part and adds nothing (fu 794, the user's
    pick 2026-12-10: `splineFills` lists it with `material: null`; `fillDelta` and `weightByMaterial` subtract it at the part's density,
    never a key of its own, never `unweighed`). **Every fault-free BISCUIT slot, miter or face, paired or not** (fu 835, schema 53, spec
    `2026-12-10-sloyd-hardware-weight-design.md` §5) is such a fill: its DRAWN lens area (inv 68, `biscuitLens`) times its kerf comes off
    its part, `material: null`, and the biscuit itself is weighed as HARDWARE (below); `jointFills`' slot gate opens for a face slot too.
    A FAULTED slot is not subtracted (its prism may leave the wood). A part whose own material has no density takes no delta.

    **Keys (inv 69, keyed miters):** the same rule. A JOINED kerf whose pair stores a `material` takes its wood off its own part and its
    half of the key is weighed at the key material's density, by the kerf's exact volume (`keyVolume`, `½·depth²·tan θ·kerf`;
    `keyFills`, `splineFills`' shape); with NO stored material the term is skipped (the net change would be zero, but only skipping it
    keeps the bits); a no-density key material comes off at the part's density and the total names it, partial; an EMPTY kerf
    (fault-free, in no key pair) takes its `keyVolume` off its part and adds nothing (fu 809, as fu 794); a FAULTED kerf is not
    subtracted. **`jointFills` (`weight.ts`) is the ONE fills source** for the cut list, `weightOf` and
    `selectionWeight`: `splineFills`, then `keyFills`, then `looseFills` (below), then `wedgeFills` (below), JOINED per part (a part
    may carry slots at one end, kerfs at the other and loose-tenon mortises on a face), each gated on its feature, so the three agree
    and a key-free, loose-free, wedge-free document computes exactly what it did.

    **Loose tenons (inv 71, fu 674):** an EQUAL-VOLUME swap (spec §5, C10). For each recognised pair, each joined mortise's ENGAGED
    wood `T × W × h` (`h` its stored depth less the clearance `c`, `mortiseClearance`; the clearance void is ignored, as a mortise is
    above) is weighed as the tenon's material: a pick both halves store alike, else part A's (the joint's first part in world order,
    C6; fu 900, `looseTenonOf`). A side whose own material IS the tenon's swaps like for like and adds NOTHING; any other side adds a
    fill (`looseFills`, `splineFills`' shape, on that side's own part, so the total is still exactly the sum of the groups through
    `fillDelta`; loose tenon material spec C4). A ROUND tenon (fu 898, `LooseTenon.round`: either half round-ended, a Domino
    always) swaps its STADIUM section, exactly `(W − T)·T + π·T²/4`, times `h` (a one-material project still adds nothing). With no pick the tenon is A's, so side A adds nothing and side B adds a fill ONLY when
    B's material differs from A's: a pick-free, same-material project weighs byte for byte as before (the early return skips the scan
    only when every part is one material AND no mortise stores a `material`, C11), and a loose-free one computes nothing (`jointFills`' third term gated on `hasLooseCandidates`). A tenon material with no density
    comes off at the part's density and the total names it, partial, as a key's (never a silent undercount). The cut list's
    `Loose tenons` block is never weighed itself (its weight is these fills).
    **Wedges (fu 751, wedge pieces spec, 2026-12-12):** a wedge fills the kerf it is driven into, so the kerfs' wood comes BACK.
    `wedgeFills` (`weight.ts`, private) gives each part with a BUILT wedged rect tenon (`hasWedges`: `builtRectTenons`, `wedges`
    set; every board of the flat document, copies and hidden parts included) ONE EMPTY fill (`material: null`) of NEGATIVE volume,
    `-(woodVolume(unwedged(b)) - woodVolume(b))` (`wedges.ts` `unwedged` strips the wedge keys): exactly the wood its kerfs carve, by
    construction, round ends (a kerf cuts only a chord of the stadium) and any tip or shoulder angle included. **An empty fill of
    negative volume restores wood the bodies carve: every fills reader is LINEAR in volume** (`fillDelta` and `weightByMaterial` take
    `-pounds(volume, own)` for an empty fill), so the wood comes back at the part's OWN density and a wedged part weighs exactly what
    its unwedged twin does (the wedges are the part's wood: no material of their own, nothing named). A part with no density: the fill
    adds nothing and names nothing (as `fillDelta` treats the part). A FAULTED wedged tenon draws no kerfs and takes no fill. The term
    is gated on `flat.boards.some(hasWedges)`, so a wedge-free document computes exactly what it did. This supersedes the
    through-tenons spec §10 item 9 for weight; the cut list's `Wedges` block is never weighed itself (its weight is this fill).
    **A picked wedge wood (fu 1053, schema 56, 2026-12-13)** adds, per BUILT wedged tenon whose `wedgeMaterial` differs from the part's,
    a SECOND fill `{ volume: V_t, material: wedgeMaterial }`, `V_t` that tenon's own kerf wood (`unwedged(b, t.id)`: that tenon alone
    unwedged). With the restoring fill it nets exactly `pounds(V_t, ρ_wedge)` in `fillDelta` and `weightByMaterial` alike; a wood with
    no density takes the wood off at the part's and is named (partial, never a silent undercount). With no pick, or a pick equal to the
    part's, there is no second fill: weighed exactly as before.
    **Drawbore pegs (fu 1057, drawbore pegs spec, 2026-12-13)** take NO term: a pin's bore is a hole, and holes never enter bodies
    (inv 50), so the model already keeps the bore's wood at the part's own density, which is what the peg puts back. The cut list's
    `Pegs` block is never weighed itself, and a pinned document weighs exactly what its unpinned twin does (`cutlist.pegs.test.ts`).
    A picked peg wood (`Mortise.pegMaterial`, schema 60, fu 1067) takes no term either: weighing it as itself would need a fill
    like the wedge wood's (fu 1071, record-only).
    **By material (fu 524, 2026-12-09):** Buying's per-material weight is `weightByMaterial` (`weight.ts`), `weightOf`'s SAME terms
    attributed to the material whose wood they are (a fill moved as `fillDelta` nets it); its known values sum to `weightOf` and its
    nulls are exactly `unweighed`. Never a second weighing. The Plans sheet prints the cut list's own project line over `weightOf`.
    **Hardware (fu 522, schema 53, the user's ruling 2026-12-10):** a HARDWARE term kept apart from the wood. `HardwareType.weight?`
    (POUNDS per piece; absent = not known) is weighed by `hardwareWeight(doc)`: Σ `total × weight` over `hardwareTotals` (inv 55, the ONE
    counter, on the STORED document, never a flat one), the derived biscuit lines included. **Domino- and dowel-marked types are never
    weighed nor named** (a Domino's wood is already the loose-tenon swap; a dowel's is the unsubtracted bore). **A type in use with no
    weight makes every total that adds hardware partial and names it** (`…, not counting Hinge (no weight)`; with a material too,
    `…, not counting Ash (no density) and Hinge (no weight)`; nothing weighed, `Weight: not known (Ash has no density and Hinge has no
    weight)`), and so does a biscuit size whose pairs have NO marked type (`unmarkedBiscuitNames`, named `#10 biscuits (no weight)`) and
    a placed cam pair with no marked cam type (`unmarkedCamNames`, named `Cam fittings (no weight)`; fu 600) — never a silent undercount.
    A cam type IS weighed (its Weight each), as a biscuit type is. `WeightSummary.unweighedHardware` carries those names, apart from `unweighed` (materials). The PROJECT line,
    the Plans line and Properties' selection weight are wood + hardware (`withHardware`); a selection adds only its holders' OWN stored
    entries (`selectionHardware`, each occurrence once; never the derived joint lines). **The cut list's WOOD total is exactly the sum of
    its groups**; `weightOf`, `weightByMaterial`, `stockWeight(s)` and Buying stay wood only. `weight.ts` still imports nothing from
    `units`; the per-piece text is `units/quantity.ts`' `massEachText`/`parseMassEach` (oz/lb, g/kg; a bare number is oz or g; refused
    at ≤ 0, non-finite or over 100 lb; under 0.1 reads `under 0.1 oz|g`).
    **Stock bought (fu 995, 2026-12-09):** the ONE weight that is not the wood the model keeps. `buildPurchase`'s optional `bought` map
    gives the VOLUME each material's lines buy (board feet `net × wasteFactor`, sheets × sheet area × the line's thickness, stock
    boards at their actual size); `stockWeight` (`weight.ts`) is the only place it becomes a weight. Read by Buying's "As bought" note
    alone, never by the cut list, `weightOf` or any check; the purchase is byte for byte as before. A part Buying could not place is
    not in it, and the note says so (never a silent undercount); no note without a density or with nothing bought. **Buying's total
    (fu 996):** `stockWeights` (`weight.ts`) is the ONE sum of the stock bought, every material that buys something, a material with
    no density adding nothing and NAMED (`unweighed`); `boughtTotalLine` names it and the parts not placed, and reads `not known`
    when nothing is weighed.
64. **`stretch.ts` `stretchPlan` is the ONE stretch decider** (parametric resize, "stretch"; spec
    `2026-10-28-sloyd-parametric-resize-design.md`), for both the panel's live preview and the store action (`stretchItems`): the two
    call it on the SAME three numbers (axis, size, line), so they cannot disagree. **Nothing is stored and there is no schema
    change**: a stretch is one geometric edit, and a document no stretch touched is byte for byte as before. Rollback is free.
    - **The min side is fixed, and everything past the line moves `+δ` exactly.** The items are `selectedIds` at one level (as
      Align's, `itemExtents`: leaned boxes, inv 57 R2; hidden parts inside a selected assembly included, inv 43). A size not more
      than 0 refuses first (`The size must be more than 0.`); then the line `s` must be STRICTLY inside the items' extent on world
      axis `k` (1e-9; else `The stretch line must be inside the selection.`); `δ = size − extent`, computed ONCE, and `|δ| ≤ 1e-9` is
      a no-op (null: no edit, no undo entry). Exact (inv 25): `δ` is added, never rounded to the drag grid, imperial or metric.
    - **A placement wholly on one side moves as a placement.** The walk is top-down in tree order (`itemPaths`): a node whose extent
      ends at the line (`max ≤ s + 1e-9`) STAYS, one starting at it (`min ≥ s − 1e-9`) MOVES whole, anything else SPANS. A spanning
      assembly is descended into (`childrenOf`); a spanning part goes to `stretchPart`, every OCCURRENCE separately. A moved assembly
      is ONE placement change; its definition is not edited, so its other copies are untouched. **On a shrink, a node that would
      MOVE but starts in the removed band, the line included** (`s ≤ min < s + |δ|`, Ruling 9: `min < s + |δ| − 1e-9`) refuses in the walk, in tree order
      (`<name> sits in the wood this shrink removes — move the line or shrink less.`, Rulings 7 and 9: it would land back past the line,
      off the typed size); one starting exactly at `s + |δ|` lands on the line. A shrink therefore never moves a part into the stayed side. The plan's `moves` list counts
      OCCURRENCES (the preview's `moves N`, the user sees each copy move: Ruling 4); the paths are deduped by STORAGE target
      (`itemKey`) before the ONE `translateItems`, so two placements of one definition moving the same inner node shift its record
      once.
    - **A spanning part grows on `d` and never on its thickness.** `stretchPart` (`stretchPart.ts`, pure) is the ONE place a
      spanning part grows: `d` is the part dimension world axis `k` maps to (`axisDimensions`, inv 44); the grown dimension is
      `was + δ`, `position` kept (the min corner is before the line). Its far end is the one facing world +k (`endFacing`), which a
      turn may make its MIN end; the line's station `u` is read through the turn (`fromWorldOffset`). Its refusals, IN THIS ORDER
      (Ruling 1 moved the corner joints ahead of the per-feature lists: a finger notch is a rectangular cut that `stretchCut` would
      otherwise grow silently, or refuse with the generic `cut` sentence): thickness (`<part> would get thicker — …`), lean (inv 57:
      a lean's resize keeps a pivot a crossing line can't honour; a leaning part that MOVES whole is fine), compound end cut (inv
      59, `hasCompoundCut`), too short (a shrink removing past the far end: `<part> is too short to shrink by <δ> at this line.`),
      finger sets (`fingerSets`), dovetails, rectangular cuts, angle cuts, hole rows, curves, curves-and-stopped-profiles, profiles, round
      tenons. **Since fu 547 (2026-12-19)** a dovetail along J (`dim !== d`) no longer refuses: its entry is kept and its layout
      re-derives from the grown span (measured: through, half-blind, lipped and uneven corners partition exactly); `stretchPlan`
      refuses unless every mate (`dovetailPartners`) grows too (`dovetailMateStays`; the misfit decider does not see a lone one),
      and `stretchPart` refuses a result that faults such a dovetail (`dovetailsTooNarrow`). The tail count is kept. **Since fu 547's residue (2026-12-19, box joints)** a finger
      set along J whose span the line crosses is RE-LAID over the grown span (`relaidFingerCuts`, `boxJoints.ts`, inv 61's layout: the finger
      width, depth, end and span start kept; the odd finger at its end, full fingers from the other, that end's finger-or-notch state kept,
      no odd finger: from J's world max; ids the set's own counted from the STORED J min, read through the mirror flag, an added notch
      `<id>~<n>`; the new notches take the LIST place of the set's first cut), its cuts out of the `stretchCut` pass; one wholly on one
      side follows its side; refused: a part jointed on both dims or a shrink not inside the span (`boxJointsAcross`), under four fingers (fu 489)
      (`boxJointsTooShort`), an even count on a span-read (uneven) set (`boxJointsOdd`). `stretchPlan`, after the copies and links
      post-conditions, keeps THE pairing: every `fingerCorners` corner holding a grown part before pairs after with the same partner
      (`boxJointMateStays` when the mate did not grow and is not selected, else `boxJointsAcross`), and an unpaired along-J set refuses
      (`boxJointsAcross`). The finger WIDTH is kept, so the count follows the span (as the planner lays it). Users of one Shape whose
      re-laid joints disagree refuse with `linkDiffers` (defensive; an asymmetric layout on a reflected user already splits the Shape).
    - **Features follow their side by the per-side rule, through each kind's own rebase helper, or refuse.** Every feature is judged
      in part terms on `d` against the BAND (`[u, u]` on a grow; the removed wood on a shrink, `[u, u + |δ|]` toward a max far end,
      `[u − |δ|, u]` toward a min one), its span from its ONE home (`cutRegion`, `touchedRegion`, `holeInstances`/`holeRegion`,
      `curveOutline`, `endPos`, `tenonZone`, `dovetailZones`, `fingerSets`), never re-derived. A span touching the band counts on the
      side its body is on. A feature wholly on the fixed side is NEAR and keeps its distance to the fixed end; one wholly toward the
      far end is FAR and keeps its distance to the moving end; anything else CROSSES. **The per-side rule:** each feature is rebased
      ONE AT A TIME, on a one-feature copy, by its kind's EXISTING per-feature helper — `rebaseAngleCuts`, `rebaseCurves`,
      `rebaseProfiles` (exported from `resizeEnd.ts`) and `rebaseHoles` (`holeRebase.ts`): a NEAR feature with `rebaseX(tmp, d, far,
      δ)` (its numbers measured from the far end gain `δ`), a FAR one with `rebaseX(tmp, d, opposite(far), δ)` (those measured from
      the fixed end gain `δ`). These helpers are the stretch's tools; what the prohibition below forbids is `resizeEnd`'s own
      PATTERN — rebasing a whole list against the moving end, which keeps far features fixed in the WORLD. Rectangular cuts take
      `stretchCut` (`cuts.ts`; their rebase is private to joinery and refaces cuts): a crossing cut grows its one length on `d`
      (`width` or `depth`; `across === d` has only end-measured stops), and on a shrink must cover the whole band, else
      `<part>'s cut crosses …`. Per kind:
      - **Prisms pass unchanged (Ruling 2):** an angle cut with `throughOf(c) === d` (a full-length edge chamfer or bevel) and a
        curve with `through === d` have no number on `d`; the stretch only lengthens the extrusion, so they never cross. An angle cut
        that removes nothing (`touchedRegion` null) is kept as it is.
      - A crossing angle cut (a taper's angle would change), hole row (the pitch can't stretch, follow-up S2), curve (an arc can't
        stretch) or profile station refuses: `<part>'s <word> crosses the stretch line — move the line.` A hole row's span is every
        bore's box; a row bored into an end face that moves is far and keeps its numbers. **Since fu 546 (2026-12-19)** a crossing
        row whose every bore lies wholly on one side of the band is RE-LAID at its pitch (`relay` in `stretchPart`): each hole kept
        in the wood (near fixed, far moving `δ` with the far end, a bore inside a shrink's removed wood dropped), the rest required
        on one lattice of the pitch (1e-9), the new row from the least to the greatest with every lattice point a hole (a grow's
        gap filled by whole pitches); off the lattice it refuses naming the pitch (`offPitch`); a bore across a band edge keeps the
        crossing sentence; past `HOLE_COUNT_MAX` it refuses (`rowTooLong`: the loader would drop the row and `capFault` counts it as
        none). The plan lists every row whose count changed (`StretchPlan.rows`) and the preview names them. A row's mate (a dowel
        or cam partner) is not re-planned with it; a filled hole landing in a cut the same stretch lengthened is a kept fault.
      - **Profiles are judged per STATION**: each station on a side running along `d` is judged by its position and rebased alone
        (a one-station probe through `rebaseProfiles`), so a run along `d` across the line grows by `δ`; `through` ends and `loop`
        runs need nothing. A part with curves and a STOPPED profile (any station: not `loop`, not `through` at both ends) refuses
        whole (a profile on a curved part follows the outline, whose stations the stretch does not re-trace); a curved part whose
        every profile is station-free passes, its path re-derived from the grown outline once no curve crosses (fu 550).
      - Round tenons: a tenoned part spanning across its section (`d !== 'length'`) refuses (`… round tenon is centred on its
        section …`); along the length the line must clear each `tenonZone`. A tenon is stored end-relative, so it follows its end.
      - **Corner joints** (box joints, inv 61; dovetails, inv 62) refuse when the line reaches a zone on `dim`; otherwise they follow
        their end unchanged. Along J (follow-up S3) they were refused until fu 547: dovetails re-lay themselves, box joints are re-laid
        (above), each with its mate.
      - Bands, hardware, `cornerRule`, grain, material, posture and rotation are unchanged (bands follow their side automatically).
      The faults rule (invs 50, 53, 54, 58, 62) is unchanged: a fault a followed feature takes is KEPT and noted, never clamped.
      A list nothing changes is the SAME array, an entry the SAME object; an absent `tenons`/`dovetails` key stays absent.
    - **Every refusal before `edit()`, and ONE undo entry.** The store's `stretchItems(axis, size, line)` refuses at entry while
      exploded (`readOnly()`, inv 47), mid-gesture, or with nothing selected (null, nothing written); a plan refusal returns its
      sentence and writes nothing. Otherwise ONE `edit(() => plan.doc)` (inv 4), `judgeHeld()` once after (inv 24), the selection
      unchanged.
    - **Copies and links refuse; they are never split.** After the write-back, EVERY occurrence of `worldParts(after)` must equal
      its expected world part within 1e-9 (a grown one its `stretchPart` result, one under a moved node its old self moved `δ`,
      any other unchanged) — the whole world compared, not spec §6's `subtreeSignature`. A mismatch names the nearest ancestor
      placement whose definition has two or more placements: `<assembly> has copies this stretch would change differently — Make
      Unique first.` Then cornerPlan's link post-condition, before `edit()`: every Shape with users in two or more storage keys still
      holds them all, else `<part> is linked to <other part>, which this stretch changes differently — Unlink first.` **Write-back
      is keepWorld** (inv 46): `writeBackParts` over the grown parts (one edit per storage key), then the ONE `translateItems`.
    - **The leg follow runs after the plan** (fu 1126 residue, inv 58): the store's `stretchItems` writes `followLegs` over the
      plan's document in the same edit, so a socket row past the line that served a leg which stayed is re-bored under that leg
      (not left `+δ` away), and a leg moved past the line off its socket is re-bored with its seat. A linked leg's move the follow
      would refuse is the PLAN's last refusal (`movesRefusal` over `placedMoves`, after the links post-condition), so the preview
      and the action still read one plan.
    - **The guide** (`stretchGuide`, `{ axis, at }`, a WORLD coordinate) is view state like `section` (inv 51): never in the
      document, undo or autosave; `setStretchGuide` its ONE writer (a non-finite `at` ignored). Cleared by a successful stretch, by
      `selectionPatch` when the selection actually CHANGES (an undo or redo that changes the selection clears it, Ruling 5; one that
      keeps it leaves it), by `setExplode` above 0, and by `replaceDocument`. The viewport draws it (`StretchGuide`) with no raycast,
      no depth write and no clipping plane, so it never steals a click or a snap.
    - Copy: `stretchText.ts` holds every sentence and the panel's words, and imports `units` (it prints lengths, the → units edge
      rule). `stretchPart.ts` and `stretch.ts` import no `units` value (`stretchPart.ts`' `Units` is TYPE-only).
    **PROHIBITION: do not stretch a feature with `resizeEnd`'s rebase (it keeps far features in the world, which breaks every joint
    past the line), and do not let `writeBackParts` split a definition or a Shape silently.**
    Follow-ups 545–555.

    **Rectangular tenons and mortises (inv 67):** a SPANNING part carrying a rect tenon, then one carrying mortises, refuses the whole
    stretch (`stretchPart`, after the compound refusal and before too short: `<Part> has tenons, so it can't be stretched — move the
    line off it.`, `<Part> has mortises, so …`); a part moving wholly moves as a placement, its features untouched. A per-feature
    rebase is fu 713.
    **Miter slots (inv 68):** a SPANNING part with a slot refuses the whole stretch likewise (`stretchPart`, after mortises: `<Part>
    has splined miters, so it can't be stretched — move the line off it.`); a part moving wholly moves as a placement.
    **Miter keys (inv 69):** likewise (`keyedAcross`: `<Part> has keyed miters, so it can't be stretched — move the line off it.`).
    **Face biscuit slots (inv 70):** likewise (`biscuitSlotsAcross`: `<Part> has biscuit slots, so it can't be stretched — move the line
    off it.`); a part wholly on one side moves with its slots as a placement.
65. **A placed dimension stores WHAT it measures, never its value: two anchors and a world axis, or `aligned`, or an angle's three (schema 33, 88, 89; fu 253; spec
    `2026-10-31-sloyd-placed-dimensions-design.md`).** `SloydDocument.dimensions: PlacedDimension[]` (`{ id, a, b, axis }`; always present,
    `[]` when none), each anchor exactly one of `{ part, frac }`, `{ part, local }`, `{ at }` (`types.ts`).
    - **`placedDims.ts` holds the ONE resolver, `resolveAnchor(parts, anchor)`, and the ONE converter the other way, `anchorFor(parts, p)`.**
      `parts` is `worldParts(doc)`, read once per render. `frac` is a fraction (0, ½ or 1) of each of the part's OWN dimensions, scaled by
      `geometryBoard`'s CURRENT size (the size the lattice uses), so it FOLLOWS a resize: a corner stays the corner. `local` is a station
      in the part's own space from its min corner, so it keeps its station under a resize, as the features it sits on do (inv 56). Both
      map through `toWorld` (inv 44, the lean composed, inv 57 R1), so both follow moves, turns, mirrors and leans. `{ at }` is a fixed
      world point (a guide point, a line, a crossing, a line-face hit, a stepped `offset`). A missing part resolves to `null`: the
      dimension is DETACHED.
    - **`anchorFor` decides by geometry, not by `kind`:** a board-owned point (`owner.type === 'board'`) whose every part coordinate is
      within `DIM_EPS` (1e-9) of 0, half or the full size is `frac`, else `local`; a hole centre that is also a lattice point is `frac`
      (spec call 10, accepted, fu 621). It returns `DimAnchor | null`: `null` for a board-owned point whose part is not in `parts`, NEVER a
      silent `{ at }` (Amended ruling 6). Guide-owned and `offset` points are `{ at }`. `resolveAnchor(anchorFor(p)) ≈ p.at` within 1e-9
      for every point `snapPointsFor` offers (board and cut points; Amended ruling 5), tested over turned, mirrored, leaning (`chiralPart`),
      holed and cut fixtures.
    - **A dimension turns with its parts (ruling 17, 2026-10-31; fu 629, 2026-12-10):** `axis` stays a WORLD axis, and
      `turnDimensions(before, after)`, run in the store's ONE `edit()`, remaps it through each end's part's old and new `axisDimensions`
      when an edit changes a frame (a turn, a posture, an assembly turned), ONLY when both ends are on parts and both parts remap it to
      the SAME axis (one part, or two turned together). When only one end's part turns, or an end is a world point, it keeps its axis
      (the user's ruling: turning it with one part printed a number along an axis nobody measured). It returns `after` itself when
      nothing changed (`edit()`'s no-op test).
    - **The value is never stored:** `dimensionValue` is `|resolve(b)[axis] − resolve(a)[axis]|`, formatted for display only (invs 18, 25,
      52); the interface has no value field. A resize changes the label.
    - **Keeping one: D in the Tape tool, no new tool.** D (in `App`'s ONE keydown effect, inv 27, `e.key` only) keeps the held anchor →
      hover as a dimension. Axis: the locked one; else the one world axis the points differ on by more than `DIM_EPS`; two or three with
      none locked refuses (`Lock an axis (X, Y or Z) to keep a dimension.`: guessing would print a number the user did not mean); a
      zero value refuses (`The two points are level along X.`); a typed distance pending in the box refuses (`Clear the typed distance to
      keep a dimension.`: the preview shows the offset point, and D would keep the raw hover). The ONE action is `keepTapeDimension()`
      (`store.ts`), called by App's branch and by TapeReadout's focused-box twin, which takes D only while the box is EMPTY (inv 27's
      forced pattern, as X/Y/Z and Escape: the window listener never sees a key typed in the box; inv 28: the hint offers D there). Every
      refusal is decided before `edit()` (inv 4). `addDimension` is ONE
      `edit()`, ONE undo entry, and touches neither the held points nor the selection (none of inv 24's three reasons applies), so a chain
      of dimensions can be kept from one anchor. The refusal is `tapeNotice`, which is SELF-INVALIDATING: `{ text, anchor, hover, axis, typed }`
      captures the held objects and the typed text it was raised against and `shownTapeNotice` (the ONE reader) returns its text only while
      `tapeAnchor` and `tapeHover` are still those objects (`===`), `tapeAxis` is equal and `tapeTyped` is equal (inv 28: typing or
      clearing the box re-answers D, so the notice goes); no site clears it, `setTapeTyped` included (Amended rulings 7, 16).
    - **Straight (aligned) dimensions (schema 88, fu 617):** `axis: 'aligned'` is the distance between the points, kept by Shift+D
      (`keepTapeDimension(true)`, both handlers), refused under an axis lock (the readout shows another number). It has no axis to turn
      (`turnDimensions` skips it). On Plans only where it reads TRUE; the lock refusal above now also names Shift+D.
    - **Angles (schema 89, fu 1204; spec `2026-12-22-sloyd-angle-dimensions-design.md`):** `{ id, axis: 'angle', apex, a, b }`, three anchors and no
      value or `view`. `angleOf` is the ONE reader: `detached` (a part gone), `flat` (a side on the corner, or the three in one line: an edit can
      bring them there and undo takes them back, so it is NEVER said to have lost its part), or the degrees and the three points. `anchorsOf`
      (`dimAnchors.ts`) is the ONE list of a dimension's anchors, the corner included: the re-key, Ungroup's taken paths and the shown test read
      it. No axis to turn (`turnDimensions` skips it). Prints in the one view BOTH its sides lie parallel to, in its own list of `ViewLines`
      (never packed in rows), else a note names it; a further one at the same corner is drawn wider (`ring`); its label is held on the page. In the viewport every arc has the SAME number of
      chords (`ARC_CHORDS`): `DimLine` rewrites points in place, and a drawn line cannot take another count.
      Kept with A in the Tape tool, the anchor its corner: `keepTapeAngle` is the ONE action behind both A handlers. The marked side is VIEW
      state, not a held point (inv 24): `tapeSide` keeps an ANCHOR and the `tapeAnchor` object it was marked against, read only through
      `shownTapeSide`; `setTapeAnchor` clears it, for a snap candidate is one cached object and the same corner picked again after Escape would
      bring the old side back.
    - **Where its line is drawn, and which row it asks for (schema 91, fu 616; spec `2026-12-22-sloyd-dimension-placing-design.md`):** two optional keys
      on a LENGTH, never on an angle, independent of each other; neither touches the value or an anchor. `offset` (a world vector) stands the
      viewport's line off its points: read ONLY through `offsetOf`, which takes out what runs along the dimension, and drawn only by
      `placedDimsDrawn` (the picker and Save image follow it), a dashed leg from each point. It is dragged on the dimension ALREADY selected
      (`GuidePicker`, numbers in `dimDrag.ts`; any other press orbits), one direction at a time, one gesture (inv 4), only the moved part
      rounded (inv 25). `turnDimensions` carries it through `axisFrame` when both ends' parts turned alike, a half turn included, which keeps the
      axis; else it keeps its place in the world. `row` (0 nearest) is a PREFERENCE on the sheet: `packPlaced` places the lines that ask first and packs
      the rest round them, and gives every preference up when one line would be left out. Never let a row cost a drawn dimension.
    - **The view it prints in (schema 88, fu 615):** `dimensionViews` is the ONE decider (X Front or Plan, Y Front or Side, Z Side or Plan,
      the first the default; aligned, those it is parallel to); `printView` reads the stored `view` through it, so one it cannot print in is
      IGNORED, never repaired; `setDimensionView` is the one writer and stores the default as no key. On load a `view` that is not one
      drops the KEY alone. The bump: an 87 build drops an aligned dimension and every `view`, silently.
    - **Load (`validateDimensions`)** DROPS a malformed entry (a non-string id, an `axis` outside x/y/z/aligned, an anchor that is none of the three
      shapes, a `frac` value outside 0/0.5/1, a non-finite number) and KEEPS a well-formed one whose part is gone. Ids by `takeId` in their
      own scope (inv 33). **A `part` is a hint, resolved at read time and never repaired or dropped on load** (the `views[].hidden`
      exception to inv 33). No v32→v33 step; the bump exists for the refusal gate (a 32 build would rebuild the document without
      `dimensions` and write the project back without them).
    - **Edits.** Group and Ungroup re-key every `part` with the same `rekey` in the SAME edit (`rekeyDimensions`, in `edit()`'s document, as
      `rekeyViews` does for `hidden`). Deleting a part leaves its dimensions detached and listed: safe ONLY because of TWO guarantees,
      each pinned by tests, so a different part never lands at a detached anchor's path; the store does not hunt dimensions down on every
      path that removes a part. (1) `nextId` never reuses an id (`id_<Date.now()>_<counter>`), so a NEW part never resolves one. (2) Ungroup
      KEEPS a child's id when it is free, and a shared definition's part ids are the same in every copy, so a flat path CAN come back (a
      deleted root `b1`, then Ungroup of a copy holding `b1`; or two copies, the first's ungrouped `b1` deleted, then the second ungrouped):
      `ungroupItem`'s `fresh()` therefore treats as TAKEN every id whose landing path, under any placement of the container, a dimension
      anchor names or lies under (a lifted assembly's parts), and re-mints it (Amended (build) ruling 13). An anchor on the moving child
      names its CURRENT path, never a landing path, so it re-keys onto the child as before. Every other path that puts an item in a new
      container mints its own id (Group's assembly, Duplicate, Copy in a row, Copy mirrored, Add stretcher) or keeps every path (Make
      Unique). Undoing the delete re-attaches. Duplicate, Copy in a row, Link, Stretch, Align, Joinery and
      Repair never copy, move or re-anchor a dimension (a joint that moves a `local` anchor's feature leaves it at its stored station).
      Generate's output starts with `dimensions: []` (the design schema is untouched); Refine's result starts with none (fu 619).
    - **Nothing disappears silently.** A detached dimension is drawn nowhere in the viewport; the list row reads `(part deleted)` (an end
      without a name reads `a deleted part`, Amended ruling 10) and stays deletable; the sheet's notes say `1 placed dimension not drawn —
      its part was deleted`. A dimension on a hidden part is not drawn in the viewport (draw-only, inv 43), reads `(hidden)` in the list and
      still prints. Not drawn while exploded; not drawn in Save image's clean frame (Amended ruling 9, fu 622: its labels are drei `Html`);
      not pickable and not a snap source (`raycast={() => null}`); the section cut does not clip it.
    - **The Plans sheet.** `placedDimLines(parts, dims, units)` (the label string is assembled THERE, inv 19: `formatLengthBare`, bare mm in
      metric, inv 52) sends each to its view (`printView`; Side's right is −Z), along the paper or up it; a slanted aligned one is drawn beside its
      points, and one no view shows at its true length is named in a note (`skewNote`). They
      print in the PIECE's trio only, always (no checkbox), on the same side as that axis's overall dimension, in rows beyond it
      (`packPlaced`, `panels/planDims.ts`): sorted by occupied start, a row reused when the gap is at least `DIM_LABEL_PAD`; a label that
      fits its span is centred in it, else it sits by ROOM (past `to`, else before `from`, else past `to` with the layout reserving the
      overhang, so no label clips: Amended ruling 3). **At most `PLACED_ROWS_MAX` (6) rows per band** (below and right of each view;
      the plan's column stands over the side view): a line that would open a 7th first sends the band's lines that share a datum onto RUNNING lines (`withRunning`, fu 623; kept only
      if fewer are then left out, a sheet that fits is untouched; circle at the datum, `runningNote`), and one still without a row is not
      drawn and the figure's notes name it (`noRoomNote`); one whose span or an anchor's
      projection lies off the piece gets paper of its own (`paperFor`, fu 624: the drawings' own bounds never move, the views stay in line; its rows clear
      their own ends only, `pastEdges`), and one farther off than `PLACED_REACH` (2) of the piece's largest size is not drawn and is noted (`offDrawingNote`;
      Amended ruling 4, decided before packing). `trioScale(parts, bandTypes, placed?, units?)` and `layoutTrio`'s rows count the rows in the scale, and
      `fitPlaced` re-packs at each new scale until the row counts hold (rows and reserves only grow, so it terminates). **A dimension-free
      project's sheet and drawings are byte for byte as before** (pinned; its file gains only `dimensions: []` and version 33).
    - **The `→ units` edge:** `placedDims.ts` imports `units/length` for `placedDimLines`' labels alone (`formatLengthBare`); the viewport
      and the list format the value with `formatLength`, the document's own `Units`.
    - **Left out on purpose (fu 616, 619, 1204):** assembly figures, dragging, radius/diameter (an anchor is a point, not a hole or curve),
      Refine carrying them, a typed offset, an ordinate style (built in part, fu 623).
    **PROHIBITION: never store a dimension's value, and never resolve an anchor anywhere but `resolveAnchor`.**
    Follow-ups 615–628, 1204.

66. **An apron is an ordinary `on-edge` part with end miters and single-hole dowel rows; `aprons.ts` is the ONE planner of Add apron
    and Fit the apron again, and nothing about an apron is stored** (fu 480, dowelled plumb aprons; NO schema change; spec
    `2026-11-02-sloyd-aprons-design.md` and its *Amended (build)* block). **A TENONED apron (fu 673, the apron tenons round, schema 37)
    is the same apron with a stored rectangular tenon on each end and a stored mortise in each leg** — ordinary stored features of
    inv 67; nothing about the apron AS SUCH is stored, and its legs are still found every time (the tenon branch, below). Which legs an apron joins is FOUND from the geometry every
    time (`apronOf`), never stored. **`dowelJoints.ts` is THE dowel-joint recogniser and the SECOND exception to "holes are ignored"
    (inv 38); `holeFaults.ts` `cutEntry` is the ONE recogniser of a bore entering through an end cut's face (inv 50).** **A project
    without a dowel pair passes the checks byte for byte as before** (`leanFreeChecks.test.ts` pins it by sha), **and one with no bore of
    the entering shape (`cutEntry` null for every hole) is byte for byte as before everywhere** — the one accepted change: a hand-made bore
    of exactly that shape, once kept with an `off-flat` note, now reads clean, draws its mouth on the cut plane and prints `… deep from the
    end cut` (inv 50); support is never granted by proximity.
    - **Dowels on the Plans key (fu 678; dowel hardware spec §4).** `dowelPairings` (`dowelJoints.ts`: every pairing of ONE or more
      pairs, by `dowelJoints`' own walk, which is it filtered to two or more) feeds the slot-joint lookup as kind `dowel`, family
      `hole`; a joined row keys `Dowel joint, <n> holes <size>` under its existing `hole` tag (no new tag kind); a faulted row never
      takes joint words; a dowel-free sheet is byte for byte as before.
    - **Add's typed set-back (fu 676, the user's ruling 2026-12-10) and shoulders (fu 708).** A set-back is the apron's distance
      INWARD from centred, toward the middle of the piece (`outsideSign`'s `pieceMiddle`), on every joint; it becomes the frame's signed
      offset ONLY through `addFrame`/`setBackOffset`, after the centred frame's own refusals, and refuses below 0 or on a lone pair whose
      centred apron passes within 1e-9 of that middle (no inside, `APRON_SET_BACK_NO_MIDDLE`), and in its own words when only the set-back frame
      refuses (past a leg's inside face, `APRON_SET_BACK_OFF_LEGS`, never the frame's height sentence); absent or 0 is byte for byte as before.
      Nothing about it is stored: Fit finds and keeps the offset as for any moved apron. The tenon branch's shoulders are read ONLY
      through `shouldersOf` (absent: `APRON_TOP_SHOULDER`, `APRON_BOTTOM_SHOULDER`, as before); below 0 refuses, none left for a tenon
      is the tenon `size` fault. The panel's defaults (`defaultLegDepth`, `defaultTenonLength`) still judge the CENTRED apron: a
      set-back's default may then refuse at Add (recorded, fu 1009).
    - **The frame** (`apronFrame`, spec §3.1, §3.3): the run is `rungLine` (inv 60, the ONE run function; the apron passes its own
      not-square sentence) at the mid-height `y_m = top − width`/2, made exactly axis-aligned; the apron is `on-edge`, unleaned, turned 0
      (along world X) or 90 (along Z), its section the typed width (vertical) by thickness (horizontal), centred on a plane `offset` from
      the axis points' midpoint (Add: 0; Fit again: the kept offset). **Each end cut IS the leg's entry face plane** (`rungEntryOf`,
      toward the other leg) taken into the apron's own frame (`fromWorld`): a single-slope end miter (`kind 'miter'`, `face 'length'`,
      `along 'width'`), with `across` (schema 25, inv 59; a positive `rise`, the direction in `from`) when the leg cants across the
      apron, and no cut on an end no section corner is deeper than 1e-9 into (an unleaned leg: a square end). **The stored `length` is the
      long-point distance, EXACT** (never rounded, inv 18: a rounded length would leave the cut off the face and the joint unseated), the
      position the min side's long point; no point of the apron lies inside a leg's wood (the cut on the face within 1e-9). Refusals, in
      order: out of reach (`rungLine`), not square, out of reach again (every corner of each end section must cross the leg's entry face
      inside its rectangle, `faceCrossing`, AND lie on the kept side of every leg angle cut, `keptHalfSpace`: a top flush with a levelled
      top reaches), and an end whose `across` rise would pass 1 (`apronEndTooSteep`; unreachable on any loadable lean, kept as a guard
      and tested on a built twisted leg). On the square stool the front apron's `across` is tiny (rise ≈ 0.0146): it comes only from the
      two tilts together.
    - **The dowels** (spec §3.4): N stations on the centre plane, each centred in one of N equal width bands, all shifted together by a
      stagger `s`; a centre closer than the dowel diameter `d` to the apron's top or bottom face refuses (`APRON_TOO_FEW`). **Every dowel
      hole is its own single-hole row** (`count: 1`): a row's holes share one depth, and on a raked leg or a cut end no one depth is true of
      N. The LEG rows come from `dowelLegRow` (inv 50: `lineEntry` and `boreRow`, the ONE bore core), along the dowel's world line into
      the entry face, tilted to run along it on a leaning leg (no tilt key on an unleaned one), the depth in leg along the bit stored
      EXACT, `apronTooSteep` past the ONE tilt bound. The APRON rows are square bores into its end along its length, each stored `depth`
      its own waste run (`cutEntry`) plus the typed depth in apron, so equal in-wood depths store unequal depths.
    - **The defaults** (spec §4; `APRON_*` constants): width 3" (75 mm), thickness 3/4" (19 mm), 2 dowels of 3/8" (10 mm), depth in apron 1"
      (25 mm); **Top** `defaultTop`, the lower of the two legs' highest world Y (`partBounds`, the lean included) rounded DOWN to the grid;
      **Depth in leg** `defaultLegDepth`: the deepest grid step at most 1" (25 mm) at which, on each leg, Add's bores at stagger 0 and a set
      planned THE SAME WAY from an ADJACENT long face at the same heights are all fault-free by `holeFaults` (both adjacent faces tried,
      a face past the tilt bound skipped; the smaller over the two legs; the cap when the frame refuses or Add's own bore is past the
      bound; one step when none clears) — 5/16" on the stool, 9 mm metric (Amended (build) ruling C1; it overrides the plan's simpler
      rule, which left the side aprons off-centre). The panel memoises both on the pair's signature (ruling T5c's rule).
    - **Add apron** (`apronPlan(doc, legIds, o, keep?, except?)`, the store's `addApron`): every refusal decided before `edit()`, in order:
      a size, diameter or depth not finite and more than zero, or a dowel count not a whole number of at least 1 (`APRON_SIZE_POSITIVE`);
      the legs' checks (`legRefusal`, inv 60's ONE helper, with the apron's mirrored-copy sentence); the frame; too few; then for each
      stagger shift (`keep`'s first, then 0, +g, −g, +2g, … while `|s| ≤ W/(2N) − d`): each leg bore's tilt bound; **reuse** — a planned
      apron bore that makes a dowel pair (`isDowelPair`) with an existing row of its leg REUSES that row unless another world part
      (outside `except`) already pairs with it (`apronTaken`: a second apron on the first), and a leg row lying on the dowel's line that the
      planned bore would overlap by more than `TOUCH` without pairing refuses (`apronDifferentHoles`; any other meeting falls to the
      faults and the stagger, Amended (build)); `holeFaults(…, { camPairs: false })` on each NEW leg row, judged on a trial document
      through `mapWorld` (a Shape two legs share carries both), refusing `apronLegBoreFaulted` — a `meets-hole` tries the next shift, and
      when none clears shift 0's sentence — then each apron row's own faults, refusing at once in the same sentence form naming the apron
      (ruling C2). The store adds the dovetail-zone check (`holesZoneRefusal`), then ONE `edit`: the apron inserted into the legs'
      container (`uniqueName('Apron', …)` among its parts and assemblies, inv 8; the legs' material when they share one, else the
      default; grain along the length) and written through `mapWorld`, each leg storage target's holes once (`legsByTarget`, shared with
      stretchers; a reused row leaves its list as it is), the apron selected, `judgeHeld()` (inv 24). One undo entry; null and nothing
      done while exploded (inv 47) or gesturing, and for a stale id. The plan's `notes` name every other world part whose holes gained a
      row (`<Part> got these holes too, through its link.`).
    - **The dowel joint** (`dowelJoints.ts`, spec §5.1): a **dowel pair** is two single, blind, headless bores in no cam pair
      (`dowelRow`) in two different world parts, of one diameter (1e-9), coaxial by `boreAlongAxis` (THE ONE coaxial test, inv 50), their
      world bits opposite, whose MOUTH centres (`dowelMouth`: on the cut plane for an entering bore, `cutMouthT`) lie within `TOUCH`. A
      through row takes no part. **A dowel JOINT is two or more pairs between the same two parts** (one dowel is a pivot). `dowelJoints`
      matches in world order, each row used once, the FIRST match wins (a row claimed by a pair of parts left with one dowel stays
      claimed), and compares only parts whose `partBounds` come within `TOUCH`. It is generic: any two parts so dowelled, by hand or by
      Add apron, are joined. **Checks:** a dowel joint is the second kind of `partners` entry (inv 39 (d): held and grounded ONLY toward
      the floor, any part, no coverage threshold), and nothing else — bodies stay hole-free (inv 50), so overlap, contact, footprint and
      weight are unchanged, and the tenon-only paths (`withoutTenon`, `pairBodies`, the hint, `stands`) stay gated on `anyTenon`. A sloped
      end cut is never a contact (inv 38). The square stool with four aprons at the defaults checks clean; one end left with one dowel
      reports the apron unsupported.
    - **Finding an apron** (`apronOf(world, apron)`, spec §6.2): an UNLEANED `on-edge` part whose length is level (along world X or Z),
      whose two ends carry the same number (at least one) of dowel rows (`endRows`: single blind headless square bores on its `length`
      face) of one diameter, each end finding an UPRIGHT leg (`legAtEnd`), two DIFFERENT parts. A leg is the first upright part in world
      order (not the apron) with which every row of the end makes a dowel pair (`seated`; for the dowelled apron also only when
      it is cut as framed, `cutAsFramed`: its world wood with only its end cuts is `apronFrame`'s for those legs, top, section
      and offset to 1e-9, judged in the WORLD, never on the cuts' flags, so a mirrored Shape user is judged by its wood; fu 705;
      a frame that refuses judges nothing; tenoned and loose aprons unchanged); once stale, the first upright part whose world
      bodies (`bodySpans`, the lean composed) EVERY row's axis meets by more than `TOUCH`, each axis carried from its mouth out of the
      apron by that part's leg depth — the deepest of its candidate rows (single blind bores of the dowel diameter in no cam pair), so a
      part with no candidate bore is no leg (Amended (build): an apron whose leg rows were all removed is a plain part). The dowel
      fields (count, diameter, depth in leg, depth in apron), the top, the offset and the stagger are read back from its rows (§6.4). The
      legs are listed min end first.
    - **Fit the apron again** (`apronRefitPlan(doc, apronId)`, the store's `fitApron`; spec §6.3, §6.4): re-fits the CLOSURE — the
      apron and every other apron using (pairing with, or, stale, found at, `usedRows`) a row a member uses, repeated, ONE member per
      STORED apron (stretchers rulings T3d, T3e) — each through THE add plan (`apronPlan`) at its own top, section and dowels, `keep` its
      found offset and stagger (re-searched only when the kept stagger now faults) and `except` the closure (ruling C5). A stale dowel's
      leg row is the candidate holding no other part's dowel, not taken by an earlier dowel of the end, whose mouth is nearest the apron
      row's mouth; two equally near (1e-9) refuse (`apronAmbiguous`). It changes ONLY each apron's `length`, `position`, end cuts (ids
      kept by end) and dowel rows (moved in place, ids kept by end and station), and moves each used leg row IN PLACE (index and id
      kept); a dowel with no row gets the planned one. Refusals, all before any write: an ambiguous dowel, a used row a round tenon is
      seated in (`apronClosureDisagrees`, the apron and the tenoned part named); per member its legs' checks, the run, a run now along the
      other world axis (`apronTurned`), then `apronPlan`'s refusals; a shared row two members plan differently (1e-9,
      `apronClosureDisagrees`); two LINKED aprons (one Shape, inv 45) whose patches, each lowered alone into the Shape, write
      different `length`, `angleCuts` or `holes` (1e-9, ids not compared; `apronLinkedDisagree`: `These linked aprons need different
      lengths or end cuts: <names> — unlink them, then fit again.`) — agreeing ones write the Shape ONCE: the later keeps its FULL
      patch (its new extents feed `lower`'s turned-box correction), its shared values the first's exactly as it sees them (the first
      lowering resolved for it, mirror included); on raked legs a front/back pair never agrees (the compound end miters'
      `across.from` mirrors); then, on the final rows, a hole fault on any moved leg row or member apron row. One `mapWorld` edit, one
      undo entry, `judgeHeld()`; **a fitted apron's Fit pushes NO entry** (inv 4: an unchanged part stays the same object). `apronRefitPlan`
      throws for a part that is not an apron; the store returns null for one first (the button shows only for a found apron).
    - **The UI** (`panels/Apron.tsx`): the **Apron** section in the multi-selection panel when exactly two upright parts are selected,
      beside Stretcher, inside its `EditLock` (Top, Width, Thickness, Dowels — a `CountField`, 1 to 8 —, Dowel diameter, Depth in leg,
      Depth in apron, `Add apron`, disabled while a field is refused; the store's refusal as the alert); the apron's own panel shows
      `Between <A> and <B>, top at <h> · <N> dowels <d> × <len> at each end` when seated (`<len>` = depth in leg + depth in apron), else
      `No longer fits <A> and <B> — Fit the apron again.` (`role="status"`) and the button; the last Add's link notes show there (ruling
      T5a). **Copy has ONE home, `apronText.ts`**, which imports `units` (the edge rule) and re-exports, never copies, the sentences it
      reuses (stretchers' out of reach, containers and turned leg; `socketFaultWords`' words; the tilt bound has its own words, `apronTooSteep`, fu 681); `aprons.ts` takes only a
      TYPE-only `Units`. A bore entering through a cut face prints `… deep from the end cut` (`holeSizeText`, inv 50).
    - **The tenon branch** (apron tenons spec §4; `joint: 'tenons'`, `TenonApronOptions`; `joint` absent or `'dowels'` is the dowel
      branch above, byte for byte, pinned). `apronFrame` is called UNCHANGED with the apron's own offset (ruling R1), then the stock
      grows by both tenons' lengths and its min corner moves back by the min tenon's along the run; **the end miters are left
      unchanged** (their points are depths from their own end, so the tip moves out with the stock and the shoulder lands on the leg's
      entry face plane, 1e-9). Each tenon: `thickness` typed (default the apron thickness ÷ 3 to the grid, `defaultTenon`: 1/4" for 3/4",
      6 mm for 19 mm); `width` = apron width − `APRON_TOP_SHOULDER` (1/2", 12 mm) − `APRON_BOTTOM_SHOULDER` (1/4", 6 mm), from the
      world-LOW side; `thicknessFrom` the OUTSIDE face's side with `thicknessInset = (T − t)/2 − offset` (flags through the frame,
      `dirOf`, never a branch on `rotation`). **Outside** (`outsideSign`) is the face away from the centre, at the apron's mid-height,
      of the axis points of every upright part in the legs' container; within 1e-9 of the centre plane it is −Z for an apron along X
      and +X for one along Z. The offset defaults to 1/8" (3 mm), range `0 ≤ offset < (T − t)/2`, EXCEPT that it defaults to 0 (`defaultTenonOffset`, Amended
      (build) AT-SD10) when a leg of the pair is LINKED to a mate whose apron's outside lies the other way in the shared frame:
      `linkedOutsideClash` is THE decider (each end's mortise planned centred and at a positive probe, written through the link by
      `mapWorld`, the shift of the copies' mouths on every other receiving part compared with that part's own outside; direction only,
      so the default and the refusal agree; the diagonally linked stool agrees, a plain table of four turn-0 legs linked as one Shape
      does not). Each mortise (`mortiseFor`): the
      tenon's world prism taken into the leg's frame — flags, station, inset and tilts through `boreRow` (the ONE bore core; its
      diameter unused), the twist solved through `mortiseFrame`'s own `e0`/`e1`/`σ`, zero slopes and twist omitted, null past the tilt
      bound; depth = tenon length + `mortiseClearance` (1/16", 2 mm; `mortises.ts` since fu 674). **Tenon length** (`defaultTenonLength`): the deepest grid step
      at most `APRON_TENON_LENGTH_CAP` (1-1/4", 32 mm) at which neither leg's planned mortise meets one planned the same way from the
      ADJACENT face at the same height, offset toward THAT apron's outside — **1/2" on the square stool at 1/8"** (3/8" centred;
      Amended (build) AT-SD1). Refusals, in order, all before `edit()`: sizes not finite and positive (`APRON_TENON_SIZE_POSITIVE`); no
      shoulder (`apronTenonFaulted(…, 'leave no shoulder')`); the offset out of range (`APRON_TENON_OFFSET_RANGE`); the legs' checks and
      the frame; on Add a typed offset above 0 that `linkedOutsideClash` refuses (`apronLinkedOutsides`, naming the leg and the mate);
      per end the tilt bound (`apronMortiseTooSteep`), then **reuse**: an existing leg mortise in which the planned tenon
      would be SEATED (`seatedInMortise`, the joint's own test, never exact equality; Amended (build) AT-SD3) is reused unless another
      part outside `except` is seated in it (`apronTaken`), and a same-face mortise the planned one meets without seating refuses:
      when a tenon is seated in it through ANY user of its storage target (`metMortise`; never "remove it first", which would take it
      from that user too, AT-SD10), `apronTaken`, or `apronLinkedOutsides` when seated only through a mate and `linkedOutsideClash`
      fires for the pair; else `apronDifferentMortise`; then `mortiseFaults` with the band types on a trial document (`apronMortiseFaulted`, its `meets` words
      telling another mortise from a hole), then `rectTenonFaults` (`apronTenonFaulted`). The store adds the zone check over the NEW
      mortises (`holesZoneRefusal`), then ONE edit writing each leg storage target's mortises once (`withMortises`, `legsByTarget`;
      `StretcherLeg.mortises` only where the plan wrote them); notes `<Part> got this mortise too, through its link.` The square stool
      with four tenoned aprons at the defaults has 8 seated joints and checks clean.
    - **Finding and fitting a tenoned apron** (spec §4.3): `apronOf(world, apron, bandTypes?)` returns a union by joint
      (`FoundDowelApron` | `FoundTenonApron`), and both ends must be the SAME kind (a built rect tenon, else dowel rows; mixed ends read
      as a plain part). A tenoned end's leg is the one its tenon is seated in; once stale, an upright with a mortise whose bodies the
      tenon's axis, carried from the shoulder centre, meets (`bodySpans`, > `TOUCH`), the reach that leg's deepest mortise. Its mortise
      is the seated one; once stale, the free mortise (seating no other part's tenon) of the tenon's section (either pairing, 1e-9)
      whose world axis lies within 45° of the tenon's run into the leg, NEAREST by the world distance from the tenon's SHOULDER centre to
      the mouth centre (Amended (build) AT-SD9); two within 1e-9 refuse (`apronAmbiguousMortise`). The found apron reads its `tenons`
      (min end first), `tenonOffset`, `side` and a per-end `clearance` (depth − length; an end with no free mortise takes the other's,
      neither is no apron). **Fit again**: the closure joins through a shared row OR a shared mortise (`holesKey#m:id`), so one closure
      holds ONE joint kind (Amended (build) AT-SD8). A tenoned member is planned with its found offset, its STORED tenons (ids, sizes,
      flags, insets; Add's size and offset checks are skipped and `rectTenonFaults` judges them) and each end's depth as found (the
      clearance kept); used mortises move in place, ids kept, the stored object kept when it agrees with the plan (`mortisesAgree`,
      1e-9); a tenon with no mortise gets the planned one appended; tenons are in a patch ONLY when the length search shortened one.
      **The length search** (fu 719, reversing Amended (build) AT-R11): when the kept tenons' re-fit refuses because a member's new mortise
      would meet another mortise (that refusal only, from a member's own plan), Fit tries again with every member's BLIND tenons capped at
      the deepest grid step below the closure's longest blind tenon, then one step less, down to one step: a shorter typed end is
      kept, never lengthened; a through tenon is never shortened; each moved mortise keeps its found clearance past its tenon (a still-seated one is reused, its clearance larger). The first cap that
      re-fits is the plan, its length on the plan (`shortened`) and told by the panel (`apronTenonsShortened`); none: the first refusal.
      Re-raking the stool's front legs 8° → 10° at the default 1/2" now fits the front closure at 7/16" (Add's own default at rake 10), and
      the sides then fit at their kept 1/2". `sharedPlansAgree` compares the tenons too (a guard; no case reaches it). A shared mortise planned differently by two members refuses: on one Shape, `apronLinkedDisagree` when their patches,
      each lowered alone, differ in shared values, else `apronLinkedTenons` when both are tenoned and their one shared tenon sits toward
      the outside of one and the inside of the other (`… — delete one, fit the other again, then add it back.`; unlinking alone does
      not resolve it, pinned), else `apronClosureDisagrees`. Backstops: `mortiseFaults` on every used mortise, `rectTenonFaults` on
      each member. Every re-fit refusal names the real apron (`keep.name`, the dowels' too). The store's `fitApron` passes new or moved
      mortises to the zone check; a fitted tenoned apron pushes NO entry.
    - **The tenon UI**: the Apron section's `Joint` select (aria-label `Apron joint`, `APRON_JOINTS`): `Dowels` (the default) or
      `Mortise and tenon`, which swaps the dowel fields for `Tenon`, `Offset` (its range alert re-judged on Tenon and Thickness edits,
      Add disabled while it shows; its default `defaultTenonOffset`, memoised per pair) and `Tenon length` (`defaultTenonLength`
      memoised per pair, at that offset); switching keeps the mounted fields'
      refusals. The readout: `… · tenons <t> × <w> × <L> at each end, offset <o> toward the <side>` (`apronSide`: +Z front, −Z back,
      +X right, −X left; unequal ends print `… at one end, … at the other`). Every new string lives in `apronText.ts`.
    - Joinery, Repair and Refine are unchanged for a dowelled apron; the design schema is byte for byte the same. Refine keeps an apron
      with a compound end cut exactly (`hasCompoundCut`, inv 56); a rake-free apron is described to the model like any part (spec §7's
      check, fu 682). A TENONED apron and its mortised legs are left alone by joinery (their size and place kept; Repair and a joined Refine follow, fu 905 round 1) and kept whole by Refine (inv 41, 56, 67).
      Follow-ups 673–706; the tenon branch's 707–734.
    - **Dowelled miters (fu 680; NO schema change; spec `2026-11-04-sloyd-dowelled-miters-design.md`).** **`dowelledMiters.ts` `dowelPlan` is the
      ONE planner of Dowel the miters, and nothing about a dowelled miter is stored beyond ordinary tilted hole rows** (a dowel square to the
      miter face is a single-hole row tilted by the miter angle, its bore a TILTED ENTERING bore, inv 50; the joint is `dowelJoints`, unchanged
      in its conditions; the pairs are never granted by proximity). Pure `(doc, ids, fields)`; every refusal BEFORE `edit()`, one sentence
      per part, in `keyPlan`'s order: typed fields, then the corners (`dowelCorners`: `cornerCandidates` with Key the miters' two changes,
      u axes need not be parallel and a collinear scarf is refused; a leaning part, a compound or offset miter, ratios that differ, a miter
      past 45°), an end already dowelled, splined or keyed, the layout (`dowelLayout`: Count, Diameter and Depth Auto or typed, EVEN
      spacing or, when even spacing's Auto depth is below the diameter, a PACKED row — a frame miter only —, too many, too thin), every
      planned row's fault by `holeFaults` (`camPairs: false`), one storage target per group, the link post-condition. **The planned pairs
      are ASSERTED**: `dowelJoints` on the planned document must return exactly the planned pairs for each corner, or the plan throws
      (a planner bug never ships a joint the checks do not see). ONE undo entry (`applyDowels`); exploded, a silent no-op; links and copies
      through `writeBackParts` (keepWorld). Positions are measured and rounded from a reference every placement shares (D8, narrowed, the user's
      ruling 2026-11-22, code review M4): along a FRAME miter's run from its LONG POINT (geometry); along a CASE miter's run, which has no long
      point, each centre's distance from its NEARER run end (`splines.ts` `symmetricRound`, a lone middle dowel exactly centred; it was the
      lower WORLD end, so two placements of one part, one turned over, planned differently); across a frame miter's thickness (measured from
      the lower world face) a row solved at the exact centre keeps it (`end / 2`, snapped bitwise on side b too, `snapFace`), and a case
      miter's across from its long point as before; the PACKED row keeps its slide direction. So equal corners write equal rows; each stored row's `station` and `inset` are chosen ≥ 0 (inv 50); a typed depth is judged by
      faults only. **Each dowel its own depth (fu 819, `DowelFields.each`; NO schema change; spec `2026-12-22-sloyd-dowel-depths-design.md`):**
      positions, count and the even / packed switch are decided exactly as for one depth; each dowel's depth is then its OWN least `depthLimit`
      over BOTH parts, rounded down, at most the typed depth or the cap (`DowelLayout.depths`, the two halves of one dowel always equal); one that
      reaches neither its diameter nor the typed depth refuses `dowelTooThin`. Spline the miters and Key the miters refuse an end that is dowelled, and Dowel the miters one that is splined or keyed
      (the both-ways rule). Words: `dowelText.ts`.
    - **Dowel again and Remove dowels (fu 818; follow-ups 2026-12-10h, NO schema change; spec
      `2026-12-10-sloyd-again-edits-and-dowels-design.md` §B):** `dowelAgain.ts` `dowelAgainPlan` is the ONE dowel re-planner and
      `removeDowelsPlan` the ONE remover (`removableDowelCount` its count over the SAME walk, `removeDrop`, nothing written: the panel's
      number). An end's DOWEL ROWS are `dowelEndRows(b, end)`: `dowelRow` rows (single, blind, headless, not cam) on the `length` face
      from that end with `entryWoodDepth` defined (entering through the end cut's face). **Dowel again**: `dowelCorners` over the
      selection (a finder refusal refuses, as Dowel the miters; NO mitered corner at all refuses `DOWEL_AGAIN_NO_CORNER`, or
      `DOWEL_AGAIN_APRON`, which points to Fit, when a selected part is an apron by `apronOf`: fu 1016 (e)); the DOWELLED corners are those where either end holds dowel rows, else
      `DOWEL_AGAIN_NOTHING`; C9 (`sharedOutsideSelection`) over their parts; a trial with those ends' dowel rows stripped per storage group
      (`stripPerGroup`); then `dowelPlan` on the trial through its scope seam `{ only, kept }` (`DowelScope`, `SplineScope`'s pattern: `only`
      applied right after the finder, BEFORE the already checks; `kept` merged over the fields per corner into `dowelLayout`; no scope:
      byte for byte as before); `assertCovers`. Where a field is Auto a corner KEEPS (`DowelKept`), from the first side holding rows: its
      diameter; its depth in the wood (`entryWoodDepth`), snapped onto the planner's OWN depth grid (`dowelDepthGrid(units)`: 1/16", or
      whole mm) ONLY when within `EPS` of a grid point (a read-back carries a few ulps of noise; an off-grid typed depth stays as read;
      a 1e-9 lattice moved whole-mm metric depths, inv 40); and its count, ONLY when within `DOWEL_COUNT_MIN`..`DOWEL_COUNT_MAX`
      (else Auto). A corner whose rows DIFFER in depth is kept `each` (fu 819), its deepest the most any may have; made one depth it takes the
      LEAST, whichever row is listed first; `each` ASKED for keeps no depth (fitted afresh). A KEPT depth takes the TYPED path: judged by the hole decider only, the Auto too-thin rule does not re-fire. Any
      planner refusal refuses the WHOLE action; dowelPlan's link post-condition and pair assertion still run. A leftover HEADED bore is
      not an entering bore, so it stays and the new rows meet it: refused by `holeFaults` ("would run into another hole"), not by
      `dowelAlready` (which fires only on a leftover entering bore that is not a dowel row, a cam row). **Remove dowels** (no finder: a
      leaning or compound corner would make it unreachable) takes both rows of every `dowelPairings` pair with a row on a selected part
      (wherever the partner is), plus each UNPAIRED `dowelEndRows` row on a selected part (a lone half, entering through an end cut, an
      orphan of a deleted part); **never an unpaired face bore (a shelf pin or screw), a cam row or a headed row**. An apron's dowels are
      dowel pairs and are taken (a dowel is a dowel; Fit then finds no apron and does nothing, checks report it hanging, inv 39 (d)).
      C9 over every part written, partners included; then **EVERY world part of a taken part's STORAGE GROUP is named too, with the
      group's union of row ids** (`storageGroupOf`), so a Shape's users and every placement agree, **a Shape is never split** (inv 45),
      and the `linkSplit` post-condition (`dowelLinkSplit`) runs on the written trial. Hardware links on removed rows are pruned by
      `edit()` (inv 55); Dowel types stay (their count is derived, so they read zero). Store `dowelMitersAgain` and `removeDowels`: decided
      before `edit()`, ONE `edit()`, ONE undo entry, `judgeHeld()` after, silent no-ops while exploded or gesturing, null for a stale id.
      The Dowel panel offers `Dowel again` / `Remove dowels` with the Remove count beside them while a selected part holds a
      `dowelEndRows` row (a cheap read, not the finder), even when no corner is found.
    - **A LOOSE apron** (fu 674 residue, the apron loose tenon round, spec `2026-12-02-sloyd-apron-loose-tenon-design.md`; NO schema
      change, rollback free): the same apron with a loose-tenon pair (inv 71: two blind mortises, nothing else stored) at each end face
      into its leg. **Add apron's `Loose tenon` joint** (`apronPlan` with `joint: 'loose'`, `loosePlan`) frames the apron exactly as the
      dowel branch does, then joins BOTH contacts through THE planner (`looseTenonPlan`, `only` the two apron↔leg joints) on a trial
      document holding it — never a second layout. Its picks are the planner's Tenon (shop-made or a Domino), Tenon material and Mortise
      ends; Thickness, Width, Depth, Count and Rows are Auto (Loose tenon again takes typed ones afterwards). Refusals before any write,
      in order: a size (`APRON_SIZE_POSITIVE`); the legs' checks; a leaning leg (`looseLeaning`); the frame; a leg the apron's end does not sit square against
      (`apronLooseNoJoint`); the planner's refusal; then **ALL OR NOTHING**: either joint skipped refuses (`apronLooseSkipped`, both parts
      named) — an apron joined at one end reads as a plain part. ONE `edit()`, a new Domino hardware type in it (inv 55).
      **An assembly placed more than once** (fu 931, definition copies, spec `2026-12-07-sloyd-apron-loose-copies-design.md`): the legs'
      checks keep both legs in ONE container reached through no mirror, so the apron goes INTO the assembly, as a dowel apron does, and
      every placement gets the apron and its joints (the planner sees one placement; the others are outside the plan); the other
      placements' legs get `apronMortiseLinkNote`. A copied leg takes the Shape users' Domino FACE RULE and no stagger (`offsetFaces`,
      `noStagger`; final review I1). The apron is built at its WORLD placement and added to its container through
      `mapWorld` (`insertAtWorld`), in the trial and in the union write: `insertItems` reads a position as LOCAL (an assembly off the
      origin refused, `apronLooseNoJoint`, before 2026-12-07).
      **LINKED legs** (fu 931, spec `2026-12-02-sloyd-apron-loose-linked-legs-design.md`): a Shape-user leg is planned STANDING ALONE
      (`plainOf`, placement unchanged) with its contact's unpaired, unclaimed mortises set aside as REUSE candidates; its new mortises
      are written into the Shape as a UNION, leg by leg (the second read after the first's write), an exact match (`mortisesAgree`:
      flags, numbers to 1e-9, Domino, material, ends) REUSED, never cut twice; every added mortise on every world part is judged
      (`mortiseFaults`) and the recogniser asserted. A union that faults (or, on linked legs, a planner skip) is SEARCHED shallower over
      the planner's typed half-depth only, from `hMax` down by grid steps to `3/8"` (9 mm) — the layout is still THE planner's — the
      first clearing depth wins (a Domino is never searched); none clearing refuses with the SHALLOWEST fault: a reuse candidate in the
      way that is not an exact match — `apronLooseInUse` (naming the apron) when another apron uses it through a link-mate (it is locked,
      `looseLockedMortises`), else `apronLooseDifferentMortise` (judged by the candidate's id on any link-mate, named on the leg that
      offered it) — else `apronLooseLinkedMeet` (named on the apron's own leg of that Shape). "Exact" is the SAME BOX (`sameBox`:
      `mortisesAgree` after writing both from their `'min'` sides; `sameMortiseBox` in `mortises.ts` since fu 940, shared with Loose
      tenon the joints), so a mirrored link-mate's flipped flags reuse. Unlinked legs are byte for byte as before.
      The link note names each link-mate. Loose tenon the joints keeps step 9's refusal.
      **Found** (`apronOf(world, apron, bandTypes, doc)`): an end's kind is a built rect tenon, else dowel rows, else blind step-free
      mortises on its `length` face from that end (`'loose'`); both ends one kind. Its pairs are read ONLY from `looseTenonJoints` (inv 71)
      over the world as a `FlatDocument`; **`apronOf` throws on a loose end without `doc`** (never a silent plain part). Seated: every end
      mortise paired, all with ONE upright part; stale: the first upright part with a blind step-free mortise whose bodies every end
      mortise's outward axis meets within its deepest mortise (`tenonLegAtEnd`'s reach). A hand-made loose apron (Loose tenon the joints
      on a plain part between two uprights) is an apron too — the accepted visible change. **Fit the apron again** keeps the apron's own
      mortises EXACTLY (the stored objects) and MOVES each used leg mortise IN PLACE: every flag, the section, depth, Domino mark, material,
      ends, index and id kept, only `station` and `inset` re-solved from the apron mortise's world mouth centre; never rebuilt through
      `mortiseFor` (whose nearer-end flags would rewrite a fitted apron). The used leg mortise (`usedLooseMortise`): its loose partner;
      once stale the nearest of the leg's blind step-free mortises of the same section, Domino mark and ends, facing, not taken by an
      earlier mortise of the end, NEVER one in a loose pair with a part outside the closure nor one a seated cut tenon claims; two equally
      near refuse (`apronAmbiguousMortise`); none: a new one cut at the apron mortise's depth (`'min'` flags). A loose member never
      shares a mortise with a tenoned one (inv 71), so a closure still holds ONE joint kind. A member that claims a stored mortise it
      already holds (one stored mortise serving BOTH ends of one apron, fu 931) must agree with itself (`mortisesAgree`), else
      `apronClosureDisagrees` naming the apron — the tenoned branch too, and the DOWELLED one for a stored row (fu 934). After the fault pass the recogniser is
      ASSERTED on the final document (`apronLooseUnpaired`). A fitted loose apron's Fit pushes no entry.
      **A THROUGH apron (fu 755, spec `docs/superpowers/specs/2026-12-20-sloyd-apron-through-design.md`)**: Add's tenon branch with `through: true` plans each end's mortise THROUGH
      (`mortiseFor`, `WorldTenon.through`) and gives that end's tenon the leg's depth along it, read by THE depth reader
      (`mortiseDepth`), so the tip lies flush with the far face, end by end; the typed `tenonLength` is not read (nor validated). A
      mortise with any tilt or twist refuses (`apronThroughLeaning`, naming the leg): a square tip cannot lie flush on a face it meets at
      an angle. Legs whose stored mortises are one (a link, one definition) refuse when the two ends' new through mortises meet
      there (`apronThroughShared`, judged on the final lists, only for this Add's own mortises; any other meet keeps its words): since
      fu 1131 one PLAIN hole serves both ends (the far tenon seats at its exit, inv 67, and the plan reuses the near end's), so what is
      left is a haunched pair, whose slot is cut from one face, or two holes that overlap without being one. `wedged` (read ONLY with `through`) adds `APRON_WEDGES` (2) kerfs at `wedgeDefaults`, THE kerf defaults (the Tenons
      section's too). A haunch stays blind in the through mortise. Absent or false, the plan is byte for byte the blind one. A stored
      mortise is reused, as for a blind Add, only when the planned tenon seats in it (`seatedInMortise`): a left-over through one is; a
      blind one there is met by the planned one and refuses (`apronDifferentMortise`). `apronOf`'s tenon kind reports `through` and `wedged` end by end;
      Fit again keeps both through `TenonKeep.depths: 'through'` (never through `o.through`).
      **An apron at an ANGLE IN PLAN (fu 679, spec `docs/superpowers/specs/2026-12-22-sloyd-diagonal-aprons-design.md`)**: legs not square to each
      other take one along the line between their axis points (`apronLine`: `rungLine`, and ONLY its not-square answer goes to
      `diagonalLine`, stretchers' ONE diagonal line), `on-edge`, turned to the nearer axis, with a `swing` (inv 57). `ApronFrame.u` (the
      run's unit direction, positive along `axis`) is set on a diagonal ALONE, and every number along or across a run is read and
      written through `runAt` / `crossAt` / `runPoint`: on a square run they are the array entries themselves, so a square apron is byte
      for byte as before; never index `p[axis]` in new code. Its box is placed by its CENTRE (`cornerAbout`, the swing's pivot). Its end
      planes are the legs' face planes, so a corner may OVERHANG a leg's edge without entering the leg: only the centre line must meet
      the entry face (`apronAtCorner`), the mouths are the joints' deciders' to judge. Dowels and blind tenons only: a loose one
      (`APRON_LOOSE_ANGLED`) and a through one, new or kept (`apronThroughAngled`), refuse. Two tenons entering ONE face at different
      angles that meet read `meets`, never "taken". The defaults read the REAL neighbour on a piece of exactly three uprights
      (`thirdLegFrame`), and on a diagonal the joints already in the leg. `apronOf` accepts a swung part (never loose-tenoned);
      `apronOffset` reads the end still seated when one leg moved across the run; Fit writes `swing`, and `undefined` when the legs are square
      again; an apron about to TURN leaves every hole it uses out of the planning document, those it still fits in the leg that stayed
      among them; a stale one's hole is looked for among those running its own way (`alongside`), its neighbour's being 60° off in the
      same face. Turned 90, a length runs toward −Z, so the `min` end is at the world MAX: a tenoned apron's corner moves back by the
      tenon at the world min, whichever end that is.
      On a piece whose legs share one store (`legsShared`: a link, one definition) a square apron's defaults judge the square neighbours
      BESIDE the real one: the shared leg also carries its mates' joints, on faces this pair never meets. The panel's memo key holds the
      third leg on a piece of exactly three uprights. A round-edged tenon refuses an angle (`APRON_ROUND_ANGLED`).
67. **A rectangular tenon and a mortise are STORED features of a part (schema 37: `Board.rectTenons?`, `Board.mortises?`);
    `rectTenons.ts` is the tenon's ONE home and ONE fault decider (`rectTenonFaults`), `mortises.ts` the mortise's ONE geometry home
    and ONE fault decider (`mortiseFaults`), and `mortiseJoints.ts` `seatedInMortise` the ONE recogniser of the joint — the THIRD
    exception to "holes are ignored" (inv 38) and the third kind of `partners` entry (inv 39 (d))** (fu 673, mortise-and-tenon aprons;
    spec `2026-11-02-sloyd-apron-tenons-design.md` and its *Amended (build)* block). **A project with neither key is byte for byte as
    before: no key on any part — never `[]`, never `undefined` — and its checks pinned by sha** (`leanFreeChecks.test.ts`), its cut
    list, drawings, mesh, Plans and Buying unchanged. **Every reader is correct or refuses** (the inv 59/62 rule), before any mutation.
    - **The stored tenon** (`RectTenon`: `id`, `end`, `length`, `width`/`widthFrom`/`widthInset`, `thickness`/`thicknessFrom`/
      `thicknessInset`): at most one per end, canonical order `min` first (`withRectTenons`; an empty list REMOVES the key); positions
      are a side flag plus an inset, never signed offsets, so a mirror is a flag flip (inv 44). **The tip is the part's END** (square,
      or its ONE end miter, single or compound: `endCutOf`) **and the shoulder is the tip plane moved `length` back along the length**
      (`shoulderPlane`: parallel to the tip, so shoulder to tip is exactly `length` along every line parallel to the length — the
      number a woodworker gauges; null on an end with no tip). So the stored `length` includes both tenons, and the end miter stays
      the ordinary stored `AngleCut`, describing tip and shoulder alike. `rectTenonFaults(b, t)`, in order: `size` (a size, the length
      or an inset not finite and positive, or **`inset + size` not strictly less than the dimension on either axis — a zero shoulder
      on EITHER side faults**: Amended (build) AT-SD6; since fu 1226 (b) a PLAIN tenon, one with no wedges, haunch, pin, round ends or mitered end, may be flush across the WIDTH, on one side or both,
      `mayBeFlush`, as a sliding dovetail's tail may; never across the thickness), `end` (an end `endCutOf` calls `'other'`, or one carrying a round tenon, a
      dovetail or a box joint), `length` (the shoulders cross, or a shoulder lies outside the part, judged at the four section corners
      and the axis), `clear` (`roundTenons.ts` `featuresMeeting`, shared, not copied: cuts, angle cuts, holes, curves, profiles, bands
      and mortises reaching the slab from the shoulder's extreme corner to the end; and any round-tenon, dovetail or box-joint zone).
      Judged on `profileView(b)` (the stored part's own features, without any joint's view curves): ONE basis, so the stored part and
      its geometry view share one frozen memo entry (`builtRectTenons`, the list of tenons that build). **A faulted tenon builds
      NOTHING** (the part reads as plain stock to its end); an add refuses any fault, a fault a later edit causes is KEPT and noted.
    - **The tenon's geometry is BUILT, inside the stock** (inv 48: `buildBodies`' own last step; every piece convex, the stock box the
      outer limit, an uncut body its own object). `geometryKey` and `boardUVSignature` take an `rt:` term for a BUILT tenon only; `edgesOf`
      takes the bodies path and `drawsAsBox` is false for a part with one; it is `realBodied` (inv 38). Its waste is air to `stockProbe`
      and its corners are snap points (inv 16); drawings tag its edges `'tenon'` by geometry (inv 47).
    - **The stored mortise** (`Mortise`: `id`, the entry `face`/`from`, `along`/`alongFrom`/`station`, `acrossFrom`/`inset` — holes'
      convention for the axis's crossing with the face —, `long`, `short`, `depth`, and `tiltAlong?`, `tiltAcross?`, `twist?`, each
      present only when non-zero): a BLIND rectangular pocket, oblique to its part. **Its axis is `holeTilt.ts`' `bitVector`** (its
      parameter narrowed to the fields it reads), normalised, never re-derived, so tilt words, the ONE 45° bound and the mirror flips
      are a tilted row's. **Its section** (`mortiseFrame`, the ONE frame): `e0` the flag-relative `along` direction made square to the
      axis, `e1 = axis × e0`, the long edge `cos θ·e0 + σ·sin θ·e1` with `θ = atan(twist)` and `σ = sign(from)·sign(alongFrom)·
      sign(acrossFrom)` (`sign('min') = 1`), the short edge `axis × long`. **The twist is STORED, never derived** (checked: in a leaning
      leg's own frame the world-vertical edge of a level apron's section is off the leg's length by the rake, and a lean is placement,
      inv 57, so a mortise defined against world vertical would break when the lean changes). The mouth is the section slid along the
      axis onto the face plane (the face coordinate assigned exactly, `-0` made `+0`); every generator line is `depth` long, so **the
      bottom is parallel to the face**. **A mortise is NOT in the bodies** (inv 50: hole-like — drawn, capped, snapped, probed and listed
      through the hole-like readers). `mortiseFaults(b, m, bandTypes?)`, in order: `size` (`long`, `short` or `depth` not finite and
      positive, or a non-finite station, inset, twist or slope), `tilt` (past the ONE bound, `withinTiltBound`), `off-flat` (a mouth
      corner past the face's edges or on an angle cut's removed side; the PRISM's box meeting a rectangular cut, a dovetail, box-joint
      or round-tenon zone, or a curve or profile — the whole prism, not the mouth, so a dado reaching the bottom from the far face is
      seen; or a band: with `bandTypes`, a banded entry face (tape included), a band of an unknown type, or a strip meeting the prism's
      box; without them, ANY band), `breaks-out` (a prism corner outside the stock box or past an angle cut's plane, or a bottom with
      zero skin), `meets` (the prism meets another mortise's prism or any hole piece's bounding prism, a separating-axis test; touching
      is meeting). CONSERVATIVE: never under-reported. A faulted mortise is still drawn (its lines clipped to the stock) but seats
      nothing; an add refuses any fault, one a later edit causes is KEPT and noted, except that a band TYPE's thickness edit (Materials
      & prices) that ADDS a fault to a mortise of a part using the type is refused (fu 781; inv 68's rule, `bandRowRefusal`). The
      curve-or-profile term reads `featureFloorMeetsBox` (fu 1023): the rectangular cuts' contact rule (`boxMeets`, the holes'),
      CLOSED on the face axis (a floor on a curve's or profile's waste is zero skin, a fault) and OPEN in the face's plane (a wall on
      the waste's edge passes, as beside a dado): the OPEN `featureMeetsBox` on the box grown 8·CURVE_EPS along the face axis only
      (never a closed outline test shrunk in plane: it takes lone float hits where a profile is tangent to the face). Until 2026-12-11 it
      read `featureMeetsBox` unextended and missed a floor tangency. Measured on the planners (`docs/superpowers/plans/1023-scan/`): no
      plan changed; only refusals that already refused now may name the other leg first. The reverse holds too: a round tenon's zone reached by
      a mortise faults the round tenon (`tenonFaults`' feature word `a mortise`), a rect tenon's `clear` reads mortises, and a bore
      meeting a mortise faults `meets-mortise` (inv 50).
    - **The joint** (`seatedInMortise(a, t, b, m, bandTypes?)`, in the WORLD, every point through `toWorld`, the lean composed): the
      tenon BUILT and the mortise fault-free (ANY fault unseats); the tenon's outward axis parallel to the mortise axis (1e-9) **and
      pointing the same way** (a DIRECTED axis: a tenon behind the mortise is not seated; Amended (build) AT-SD5); the section edges
      parallel and the sizes equal (1e-9) in **either pairing** (width ↔ long and thickness ↔ short, or the turned pairing: the same
      rectangle stored the other way round); the tenon's centre line within `TOUCH` of the mortise axis; the shoulder plane on the face
      plane (normals parallel, the shoulder centre within `TOUCH` of the face); `length ≤ depth + TOUCH`. **One seated tenon is a
      joint** (a rectangular tenon resists turning). `mortiseJoints(doc)` matches in world order, at most one joint per tenon and per
      mortise, passing the document's band types, and returns `[]` at once when no part has a mortise. The checks (inv 38, 39 (d)): a
      seated tenon's wood is excluded from overlap against its mortise's part ONLY (`withoutRectTenon`); every BUILT tenon's wood,
      seated or not, is never a contact; support is never granted by proximity.
      **One joint per mortise ACROSS KINDS (fu 674, inv 71):** a mortise is either the seat of a cut tenon or half of a loose tenon,
      never both. `mortiseJoints` claims FIRST (C4): `looseTenonJoints` runs it whenever some part has a built rect tenon and never
      pairs a mortise it returned. Nothing but Loose tenon the joints writes two facing mortises (Mortise to fit and Add apron write a
      mortise facing a TENON), so no existing project changes reading. A mortise half of a loose pair is READ-ONLY in Properties and
      `updateMortise` refuses its edit (`LOOSE_MORTISE_LOCKED`, before any mutation); Remove stays and removes that mortise only.
      `mortiseFaults` is not widened for it (both of this invariant's prohibitions stand as written).
    - **Every reader** (spec §6): load (`validateRectTenons`, `validateMortises`: a malformed entry DROPPED, a faulted well-formed one
      KEPT, a second tenon on one end dropped, a slope or twist stored as 0 dropped; ids per inv 33: rect-tenon ids share the round
      tenons' scope); versioning (36→37, document-level, no step: a 36 build silently drops both keys); links SHARED, never on a
      shape-mate's patch (inv 45); write-back, a key present as `undefined` REMOVES it (inv 46); mirrors by flag flips (inv 44); turn and
      posture: board-local, nothing moves; a Properties resize keeps stored values (a fault caused is KEPT and noted); same cut by
      `RECT_TENON_FIELDS` / `MORTISE_FIELDS` (inv 40); the mesh, caps, drawings, snaps and probes (invs 16, 47, 48, 50, 51); the cut list
      and the Plans key (`rectTenonText.ts`, the ONE text home, → units: `rectTenonLine` / `mortiseLine` the bench lines, judged with
      the band types, a faulted one's `— check:`; `rectTenonText` / `mortiseText` the key lines through `partFeatures` / `jointFeatures`,
      `featureTag(id, 'tenon' | 'mortise', …)`; a mortise's tilt words are `holeText.ts`' `tiltText` with the verb `chopped`); Properties
      (`panels/RectTenons.tsx`, after Round tenons: read-only lists, each line the bench line, with Remove — `removeRectTenon` /
      `removeMortise`, one undo entry, never refused, nothing while exploded or gesturing); weight (inv 63). **Refusals and keeps:**
      joinery leaves such a part's size and place alone and Repair and a joined Refine follow (fu 905 round 1, inv 41; the old
      whole-project refusal `rectJointRefusal` is gone); since fu 905 round 2 joinery may LOOSE-TENON such a part, only through inv 71's
      planner, which changes neither its size nor its place; an unjoined Refine keeps every such part exactly and its assembly whole (`keptWhole`, inv 56); a lean on a rect-tenoned part refuses, a mortised
      leg leans; Level the ends and Tenon the legs CARRY mortises and refuse a rect-tenoned part (inv 57); stretch refuses a spanning part
      with either (inv 64); box joints, dovetails and the cam joint refuse (invs 61, 62); a round tenon's add or edit is refused when it
      ADDS an `end` or `clear` fault to a rect tenon on the part (judged by `rectTenonFaults` itself; a fault already there is not
      blamed); a new mortise touching a joint zone refuses (`mortiseZoneHit`). Hardware, labels, Buying and placed dimensions are
      unchanged; Generate's schema is byte for byte the same, and the model never sees or writes either key.
    - **Who makes them:** Add apron with `Mortise and tenon` and Fit the apron again (inv 66's tenon branch), and BY HAND (below).
      Mitred tips where two mortises meet (fu 707), and the rest of the residue: follow-ups 707–749.
    - **Hand authoring (fu 712; spec `2026-11-02-sloyd-hand-tenons-design.md` and its *Amended (build)* block; no schema change).**
      The Tenons and Mortises sections (`panels/RectTenons.tsx`) author both on any part; the store actions are `addRectTenon`,
      `updateRectTenon`, `addMortise`, `updateMortise`, `mortiseToFit` (and the read-only twins `mortiseToFitCheck` and `addRectTenonCheck`).
      **Add tenon's readout and click share ONE decision too, `addRectTenonCheck`** (fu 749: the Add form's grow note becomes the refusal
      and Add is disabled; `addRectTenon` runs the same `planAddRectTenon` on a trial id first, so a refusal mints no id).
      **Add tenon and a tenon Length edit GROW the part** (`tenonGrow.ts` `growForTenon`, the ONE grow): the end face moves out by the
      tenon length through `resizeEnd` (exact, inv 25), so **the shoulder stays exactly where the end was** and the tenon's `length`
      is the grown stock. `resizeEnd` keeps every OTHER feature in the world; the end's own miter, which `resizeEnd` would keep in the
      world, is RESTORED to its stored numbers so it moves out with the end and becomes the TIP (the shoulder is then the tip plane
      moved `length` back, as stored). The grow reaches every world user of the part's Shape, each at its own end with the list
      reflected through its mirror (`sideAt`, `mirrorRectTenons`; inv 44), and every Definition copy (one edit per storage target);
      write-back is `keepWorld` (inv 46). Refused before any mutation: a LEANING part (square shoulders), a typed `resizeEnd`
      refusal (`EndCutIntoError`, a cut or feature the grown end would run into), and **a SHRINK on a tenon with a KEPT `clear`
      fault** (the trimmed band lies inside the tenon's zone, so with no clear fault nothing can be clipped; with one, `rebaseCuts`
      would clip or drop silently). A tenon EDIT cannot add a `length` or `clear` fault (the shoulder is fixed in the world, and the clear
      zone depends only on the shoulder), so those two EDIT refusals are unreachable and untested as reachable; Add tenon refuses either
      (tested, `rectTenonActions.test.ts`); an add refuses any fault, an edit only an ADDED
      one (`addedRectTenonFaults`, `faultOfKey`; a fault already there is not blamed).
      **`resizeEnd` now rebases mortises** (`holeRebase.ts` `rebaseMortises`, fu 721's remedy: the one rebase home, array-returning),
      pinned by a world-prism test; the corner planners still refuse a mortised part (fu 721, narrowed). A shrink that would drive a
      mortise's station or inset negative is refused through `storableMortise`.
      **An edit keeps an untouched dimension's stored placement:** `updateRectTenon` keeps the stored `from`/`inset` of a dimension
      whose size AND offset are exactly unchanged, so an edit of one dimension never flips a max flag or drifts a metric value through
      `tenonPlace` (the store seam, not the panel, owns it). A hand mortise edit keeps its slope and twist (`tiltAlong`, `tiltAcross`,
      `twist`) and its zone gate is DIFFERENTIAL (a zone hit already there is not blamed; `updateMortise`).
      **Hand mortises are square** (no slope, no twist: those come only from a planner and are kept by every edit).
      **Mortise to fit** (`mortiseFit.ts` `mortiseToFitPlan`, THE fitting planner) finds the receiver (the part whose face the
      shoulder plane lies on, matched by the shoulder plane's NORMAL, so a mitred shoulder on a raked leg finds its face) in the WORLD,
      plans the mortise through `mortiseFor` in **both section pairings** (the width edge as the mortise's long edge, else the
      thickness edge as `up` when the width edge gives a non-finite or larger-magnitude twist; a tie takes the width edge;
      `seatedInMortise` accepts either), and **refuses unless the result is SEATED**. **The readout and the click share ONE decision,
      `mortiseToFitCheck`** (plan plus the store's gates, `rectTenonHit` and `holesZoneRefusal`, editing nothing); `mortiseToFit` calls
      it and then edits, ONE undo entry. A receiver with Shape mates or copies is judged once and the mortise lands in all of them;
      a mirrored pair reads `already has its mortise` where the mate's copy seats the tenon. A receiver mortise that IS the planned one
      but shallower (a tenon lengthened after its fit, `shallowerTwin`) refuses with `MORTISE_FIT_SHALLOW`, never as meeting another
      mortise (fu 737). Its sentences are `rectTenonText.ts`' (`MORTISE_FIT_*`; the container sentence `mortiseFitContainers`,
      passed to `legRefusal`'s `containers` parameter).
      **Fit again** (fu 738; `mortiseRefitPlan`, the store's `mortiseRefitCheck` / `refitMortise`) puts `mortiseToFitPlan`'s mortise in the
      place of the receiver's EMPTY one, found from the geometry every time (`emptyMortise`; nothing stored ties a mortise to its tenon): on the
      face entered, the ONE the new mortise would `meet`, else the nearest of its size; several or a tie, none. **Empty means on every part that
      shares it** (no rect tenon seated there, this one in a linked copy included; no Domino's, no loose half). The id, a through hole's face
      (`enteredFrom`) and a pinned tenon's pin (`keepMortisePin`, then `carryDrawbore`) are kept. `keepMortisePin` turns the signs of
      `pinOffset` and `pinStagger` when the re-fit measures the mortise from the other end (fu 1186). Mortise to fit itself never removes one.
      **Cut to fit** (fu 739; `cutToFit.ts` `cutToFitPlan`, the ONE planner; the store's `cutToFitCheck` / `cutToFit`) is offered only while a
      built tenon's shoulder lies on NO face (`facesOnShoulder`, shared with Mortise to fit): it puts the shoulder on the stock face the tenon's
      CENTRE LINE meets nearest it, outward or back, that looks toward the part and lies past the part's other end or its shoulder. The end's
      miter is replaced (its id kept; none for a square face) and the length changed through `growForTenon`'s `tip`; the tenon's own numbers do
      not change and no mortise is cut. **The shoulder MOVES here**, so `growForTenon`'s promise (nothing in the trimmed band while the shoulder
      stays) does not hold: whatever lies between the new shoulder's deepest corner and the old end is refused first, on the part as it was.
      Over 45° either way is refused. A leaning part and one angled in plan stay refused (residue fu 1209).
      **An end with NO tenon** (fu 1209 (b); `cutEndToFitPlan`, the store's `cutEndToFitCheck` / `cutEndToFit`, offered in Angles' `+ Add` menu) is
      the same plan with the end as a tenon of no length over the whole section (`bareEnd`: geometry only, never stored or judged as a tenon).
      Not offered for an end with a joint of its own, on a face, in a housing, a mortise or a bore, or on a miter joint. ONE rule for a longer and a shorter end
      (`inTheWay`): from the deeper of the old and new end planes to the old end, only what runs along the part and OUT through that end may stand;
      anything else is refused, since `resizeEnd` keeps it in the world (a notch would become a dado, a bore be buried). The two ends are compared at
      all four corners. A leaning part IS taken: a lean turns about the box, so `growForTenon`'s `bare` puts each user's far end back where it was.
      One turned both ways is taken too (`containerRefusal`, not `legRefusal`). The Lean section's stale-level note skips a part whose mitered ends all lie on faces (`miteredEndsOnFaces`).
      **A curve or profile edit adding a mortise fault is refused** (fu 735): `panels/curveRefusal.ts` `mortiseRefusal` beside
      `holeRefusal`, judged by `mortiseFaults`, refusing only an ADDED fault, wired at every Curves and Profiles site.
      **Remove** (`removeRectTenon`) does not shorten the part (fu 740). **Exploded** locks both sections (`EditLock`, inv 47).
    - **Through mortises and wedge kerfs (schema 38; chunk 1 of spec `2026-11-03-sloyd-through-haunched-tenons-design.md` and its *Amended
      (build)* block TT-R1–TT-R7; fu 710; no PROHIBITION is new).** **A through mortise is `Mortise.through?: true` and stores NO `depth`**
      (`depth` is optional in the type, present iff not through; a flag with a depth, a flag that is not `true`, or neither flag nor a positive
      depth is a malformed entry and DROPPED on load). **`mortiseDepth(b, m)` is the ONE reader of a mortise's depth** (stored, or for a
      through one the axis length between the entry face's plane and the opposite face's plane, `b[face] / |axis[face]|`: every generator
      line the same length, so a tilted axis is exact); `isThrough` the one test. A thickness resize keeps a through mortise through
      (the depth follows the stock). **The exit mouth** is the section slid along the axis onto the OPPOSITE face's plane (assigned
      exactly, as the entry). Faults stay `mortiseFaults`' CONSERVATIVE set: the only exemption is the exit's own face, so the prism may
      reach the opposite face plane and no other; an exit past that face's edges reports `off-flat` and `breaks-out` as the entry does.
      Geometry (invs 16, 47, 50, 51): a TUNNEL mesh (two openings, four walls; WATERTIGHT, `grainTiling` watertight tests), BOTH mouths
      drawn, both mouths' corners and centres snap points, the cap opened from face to face, the drawing's two mouths visible from their own
      sides; `mortiseLines().exit` and `MortiseShape.through` carry it. **The joint has NO length condition in a through mortise** (spec §5):
      a flush, proud or short tenon is SEATED (condition 6 applies to a blind mortise only; the shoulder, centre line, axis, pairing and
      fault-free conditions stand). **`throughRelation(s)` (`mortiseJoints.ts`) is the ONE relation decider:** `flush` (the tenon's length
      within `TOUCH` of `mortiseDepth`), else `proud <by>` or `<by> short of the far face`, `by = |length - mortiseDepth|` along the axis;
      `mortiseJointsOf(boards, bandTypes)` the shared matcher; `relationKey(partId, tenonId)` the ONE lookup key (never hand-built).
      **The words print only where ONE part is described: Properties' tenon line and the Plans key. NEVER the cut list** (rows group by
      the stored fields alone, inv 40; `rectTenonLine` has no joint in reach). **TT-R3: the Plans key's relation is computed from the WHOLE
      document's world parts** (`planRelations(doc, container)`, mapped back to the keyed STORED tenon), never from one assembly's
      `parts` alone; when that stored tenon's world copies (Definition copies, Shape users) do not ALL stand in the same relation (kind and
      `by` within 1e-9), or any copy is unseated, the key prints NO relation words (a key line shared by copies in different relations
      describes no one part; Properties still shows each world part's own). **The Plans joint key (fu 714) reads seated pairs per TRIO
      through `trioMortiseTenons(parts, bandTypes)`, a reader of `mortiseJointsOf` over the trio's drawn parts (never a second
      recogniser, never proximity):** a pair whose BOTH halves the trio keys prints ONE line (`mortiseTenonKeyText`) on both halves, one
      instance per world joint (`corner: mt:<tenon part>|<tenon>|<mortise part>|<mortise>`); otherwise each half keeps its plain line.
    - **Wedge kerfs** (`RectTenon.wedges?: 1 | 2 | 3`, `wedgeDepth?`, `wedgeKerf?`: ALL THREE or none; a partial group, a count outside 1..3
      or a non-positive number is DROPPED on load; `RECT_TENON_FIELDS` carries all three, inv 40). The kerfs are planes NORMAL to the
      tenon's `width` edge spanning its full thickness, kerf k (1..n) centred at `width · k/(n+1)` from the tenon's min width face and
      `wedgeKerf` wide (`kerfSlabs(b, t)`: the `n + 1` wood slabs between kerfs and at the section's edges, `[]` for none), each running
      from the TIP back `wedgeDepth` (`kerfBottomPlane`: the tip plane moved `wedgeDepth` back, parallel to tip and shoulder, so the depth
      is exact along every length line, a mitred tip included). The wedges spread ALONG THE WIDTH (the apron's height), so they press a
      plumb leg's end-grain walls; never typed. **The `'wedges'` fault** (`rectTenonFaults`, after `length`, before `clear`; CONSERVATIVE):
      a count outside 1..3, a depth or kerf not finite and positive, `wedgeDepth >= length`, or a slab of no width (a kerf
      eating the wood between kerfs or at an edge). **A faulted tenon builds NOTHING** (as before); an edit is refused only when it ADDS a
      fault. **Bodies stay convex (inv 48):** between the tip plane and the kerf bottom the tenon body splits into `n + 1` convex slabs, the
      tenon below the kerf bottom stays one piece; a kerf-free tenon keeps its bytes; `geometryKey` and `boardUVSignature`'s `rt:` term take
      the three fields and the mortise's term takes `through`, a part without them keeping its key string byte for byte. Kerfs are air to
      `stockProbe` (`rectTenonWaste`, BUILT tenons only: strictly past the kerf bottom and strictly inside a gap between two of
      `kerfSlabs`' slabs; the kerf walls and bottom stay wood, so no lattice point is offered in a kerf; final review item 2) and draw their slab edges (from bodies); the wedges are NOT parts (not in the cut list's rows, Buying or weight; the tenon
      line says `— make <n> wedges per tenon`, TT-R4). **Wedges are not judged by the joint.**
    - **Authoring (spec §6).** The Tenons section's **Wedges select starts at `None`** (TT-R6: a new tenon is unwedged, so Add tenon's output
      is byte for byte as before; choosing a count fills the kerf defaults) and a stored tenon's Wedges select edits count, depth and kerf;
      the Mortises section's **Through checkbox** turns a mortise through (the stored blind depth is RESTORED when Through is turned
      off: the panel keeps it, `mortiseDepth` is derived) and its refusals, like the stored Wedges select's, are SHOWN in the field, never
      swallowed; Add tenon is not disabled by an unmounted kerf field's error flag; the Depth field of a through mortise reads the derived
      depth and a typed value is not silently ignored. **Mortise to fit** (`mortiseFit.ts`, still THE fitting planner; numbers only, no
      `→ units` edge): the RECEIVER is the part the tenon ENTERS past its shoulder, not the part holding its tip; it plans **three length
      bands** against the receiver's through depth `D` (`mortiseDepth`) and the clearance `c` (`mortiseClearance`): `L >= D - TOUCH`
      THROUGH (the tenon flush or proud); `L + c < D` BLIND, depth `L + c` (as before); between them it REFUSES with
      `MORTISE_FIT_BETWEEN` (lengthen by `D - L` for a through tenon, or shorten for a blind one). **TT-R5: a WEDGED tenon that does not plan through ALWAYS refuses `MORTISE_FIT_WEDGED_BLIND(D - L)`, checked BEFORE
      the between band** (a wedged tenon needs a through mortise, so "shorten for a blind one" is never valid advice for it).
      **TT-R8:** a BLIND receiver mortise at a planned THROUGH one's placement (`blindTwin`: `shallowerTwin`'s placement test, kind
      ignored; a tenon lengthened into the through band after a blind fit) refuses `MORTISE_FIT_NOW_THROUGH` (`<part>'s tenon now runs
      through <receiver> — tick Through on its mortise there, or remove that mortise first.`), never as meeting another mortise.
      `MORTISE_FIT_BETWEEN` and `MORTISE_FIT_WEDGED_BLIND` take NUMBERS plus `Units` and format inside `rectTenonText.ts` (TT-R5). The
      readout and the click still share `mortiseToFitCheck`. **Fit the apron again keeps both** (`TenonKeep.depths: number | 'through'`):
      a kept through mortise stays through (a reuse that keeps the kind, or a refusal: never a silent change of kind; **TT-R9:** with
      `keep.depths` a SEATED mortise is reused only when `isThrough` matches the kept depth's kind, else `apronDifferentMortise` naming
      the leg) and a kept tenon keeps
      its kerfs; Add apron has no `Through` option in chunk 1 (fu 755). **Every reader correct or refuses:** mirrors by flag flips
      (`through` and the kerfs are symmetric and need no flip); links SHARED (inv 45, as the rest of the
      two lists); Level the ends refuses a through mortise's length change unconditionally (conservative, spec §8); `resizeEnd` rebases the
      entry and the exit follows the stock; stretch refuses and joinery leaves the part alone (inv 41) as for any rect tenon or mortise; a lean refuses. `lineFaces` reads only
      `inMortiseAir`, closed at both caps (TT-R2). Rollback: a 37 build refuses a 38 file (the gate). Hygiene and the rest of the residue: fu 750–757.
    - **Haunched tenons (schema 38, folded into chunk 1's bump; chunk 2 of spec `2026-11-03-sloyd-through-haunched-tenons-design.md` and its
      *Amended (build)* block TT-R10–R17; fu 709 closed for SQUARE haunches; PROHIBITIONS below).** A haunch is a short extra piece of
      shoulder wood left at ONE width edge of a rect tenon, and the step its mortise needs to take it.
      **On `RectTenon`:** `haunchFrom: CutFrom` (the WIDTH side of the part it stands toward), `haunchInset` (>= 0, the distance from that
      side's face of the PART, not the tenon's, to the haunch's outer face: **0 is a real value, a haunch to the edge**, and a width
      resize keeps it AT the edge), `haunchLength` (> 0, from the shoulder toward the tip, its far end parallel to the shoulder). ALL THREE
      or none (a partial or malformed group is a malformed entry and DROPPED on load; none is stored as `undefined`, `0` or `false`);
      `hasHaunch` the one test, `RECT_TENON_FIELDS` carries all three (inv 40). Mirrors: along the width `haunchFrom` flips with
      `widthFrom` (inset and length are side-relative and stay); exact `lower…` inverses. **The strip is `haunchHalfSpaces(b, t)`**
      (`rectTenons.ts`, six half-spaces: the shoulder, the haunch's end, the tenon's width face and the outer face on `haunchFrom`'s side, the
      tenon's two thickness faces; null without a haunch or a tip): the stock BESIDE the tenon, kept as wood. `sectionOf` (exported) is the
      tenon's `[lo, hi]` across width and thickness. `rectTenonWaste` treats the strip as wood, `buildBodies` adds ONE convex piece (the strip
      clipped by shoulder and haunch-end planes, from the end's side body, already clipped by any end miter), and `geometryKey` /
      `boardUVSignature`'s `rt:` term take the three fields (a haunch-free tenon keeps its key string). **The `'haunch'` fault**
      (`rectTenonFaults`, after `wedges`, before `clear`; CONSERVATIVE): the group partial or malformed, `haunchLength >= length`, an inset
      not finite or negative, a haunch no wider than zero (the tenon's shoulder on that side less `haunchInset`), or a corner of the haunch's
      end outside the stock (a steep end miter, judged at the four corners). A faulted tenon builds NOTHING (as before); an edit is refused
      only when it ADDS a fault, so **a tenon Length SHRINK that would put `haunchLength` at or past the new length adds a `haunch` fault and
      is refused**. The zero-shoulder rule (AT-SD6) stands for a HAUNCHED tenon: its haunch may run to the edge, the tenon itself not (a plain one may be flush
      across its width, fu 1226 (b)). `clear` widens to the strip. The strip's corners are NOT in `rectTenonCorners` / `onRectTenonSurface` (fewer
      snaps, never a wrong one; fu 762).
      **On `Mortise`:** `haunchSide: CutFrom` (which end of the frame's `long` edge the step extends, FLAG-RELATIVE like the twist's sign:
      `max` is the `+long` end; mirrors never flip it, because `long` is itself flag-relative, pinned by a WORLD test on `chiralPart`),
      `haunchLong` (> 0, how far past the section's long end), `haunchDepth` (> 0, along the axis from the entry face; the step is blind even
      in a through mortise). ALL THREE or none (`hasStep`); `MORTISE_FIELDS` carries them (inv 40). **`stepCentre(b, m)` is the step piece's
      reference point: the CENTROID of its 8 corners** (its mouth slid onto the entry face, its bottom parallel to the face, as the main
      piece's; TT-R14); it PINS the flag convention and the joint reads it. **The step piece exists only when `stepUsable`** (the group present,
      finite and positive, and `haunchDepth` strictly less than `mortiseDepth`: TT-R10): ONE predicate for every reader; a step failing it is
      a kept `size` fault and is nowhere else (not judged, not in the box or the hulls, not air, not drawn). A through mortise's step that
      would reach the far face is therefore a `size` fault, never clamped (TT-R13).
      **A stepped mortise is TWO convex pieces** (the headed-bore precedent, inv 50): the main prism and the step prism (the same short edge,
      `haunchLong` past the main section's long end, `haunchDepth` deep). `mortiseFaults` judges each PIECE (`size`, `tilt` on the one axis,
      `off-flat` at its mouth, `breaks-out`, `meets` against other mortises and holes; the two pieces of one mortise never meet each other),
      reporting the kinds once. **THE ONE `breaks-out` EXEMPTION: the step piece may break out through the receiver's END and nowhere else.** The end is
      that of the stock dimension the step's long direction points NEAREST to (`stepToward`, `stepEnd`: square, or its ONE end miter,
      `endCutOf`'s rule); every other corner past a limit is `breaks-out`. **The exemption covers the step's two mouth tests in `off-flat`
      too** (a step-mouth corner past the entry face's edge AT that end, or on that end's miter's removed side, is not `off-flat`; without it
      `off-flat` would fault every pocket that runs out the end and the exemption would never change a result), and **a pocket that
      OVERSHOOTS the end** (the apron's top above the leg's top) is legal under it. The main piece gets NO exemption. TT-R11: the lateral
      faults of a step that overshoots are over-reported (CONSERVATIVE, never under-reported). A bore meeting either piece is
      `meets-mortise`, per piece. **PROHIBITION: do not widen the exemption to a second face or to the main piece, and do not drop it from
      `off-flat`'s mouth tests.**
      **A MORTISE IN A PANEL GROOVE (fu 759; spec `2026-12-22-sloyd-panel-groove-tenons-design.md`; no schema change).** Nothing is stored: `mortiseGroove(b, m)`
      (`mortises.ts`) is THE recogniser, off the cuts. The groove is the ONE plain rectangular cut on the mortise's own face and side (not undercut, the mortise
      not tilted or twisted, no Domino) whose floor holds the whole mouth, the step's too but for what the END exemption lets run out, and which is shallower than the
      mortise. `mortiseFaults` leaves that one region out of `off-flat`; every other test reads as before. `flatMortiseFaults` is the same decider WITHOUT it
      (a grooved mortise is `off-flat`): `aprons.ts` and `looseTenonPlan.ts` read it, and `looseTenons.ts` pairs no grooved mortise.
      **PROHIBITION: the groove exemption (fu 759) covers ONE cut, the one `mortiseGroove` names, and `off-flat` alone, never `breaks-out` or `meets`; never widen it to a second cut, a tilted mortise or a shaped edge, and never plan an apron or a loose tenon by it (`flatMortiseFaults`).**
      The stored depth stays from the FACE (so a groove cut before or after the mortise makes the same joint, and an over-deep one unseats it); what is DRAWN and cut away
      begins at the groove's floor (`mortiseShapes`), `MortiseShape.groove` naming the floor and walls. A line lying where a wall of the mortise goes straight on from the
      groove's is no edge (`flushEdge`, `mortiseLines`, `mouthLines`; the groove's own floor line goes over the mouth in `withoutRunOutSlots`). A step no
      deeper than the groove draws and cuts nothing: the groove IS the haunch's slot (Mortise to fit then stores `haunchDepth` = the groove's depth, compared, never
      matched). **The seat:** the shoulder stands on the face BESIDE the groove (`onKeptFace`, `standsBeside`: stock both sides of it, wood under its floor);
      `grooveSeatFault` refuses a tenon no longer than the groove is deep (`short`) or a shoulder with no stock beside it (`narrow`), at the mouth only. A
      pin's `leaves-mortise` is measured from the groove's floor. **The rail's own groove** running out through its tenoned end is no `clear` fault while its
      section misses the tenon and the haunch (`withoutOwnGrooves`, never for a tail): it ends in the shoulder's waste.
      **A WHOLE FRAME (fu 1223; spec `2026-12-22-sloyd-frame-and-panel-design.md`):** `panelFrames.ts` is its ONE recogniser (`panelFrameOf`: the selected parts are two stiles and the
      rails butted between them, each rail's WIDTH along the stiles, and nothing else; anything else is null, never a refusal) and planner (`panelFramePlan`, all or nothing). It stores nothing:
      grooves, tenons, mortises and panels are ordinary features and ordinary parts. Every mortise is `mortiseToFitPlan`'s. The grooves lie in the middle of the thickness every part shares; a
      stile running on past the outer rail gets a STOPPED groove ending at that rail's tenon and no haunch there; a tenon's inner edge lies ON the rail groove's floor (measured: no fault, one clean line).
      **A MUNTIN (fu 1226 (a); spec `2026-12-22-sloyd-muntins-design.md`)** is a selected part whose two whole ends lie on two rails (since fu 1230 (b), on any two parts that cross it: CROSS-PIECES below), its length along the stiles and its width along the rails
      (`PanelFrame.rows`): grooved on both edges, a tenon without a haunch at each end, a panel in every opening of its row. Its tenons are always Auto: no longer than the rails', and no longer than each rail's ROOM, which on a
      middle rail ends at the FLOOR of the groove in its far edge, and is halved (1/4" / 6 mm kept between) where another muntin's mortise from the other edge comes within that along the rail.
      **RABBETS (fu 1226 (c); spec `2026-12-22-sloyd-rabbeted-frames-design.md`):** `PanelFrameFields.held` chooses them. One ordinary cut per opening and member: the opening widened by the depth on every side, from the lip's line out
      through the member's OWN face (a thicker leg cut right through to it; where two frames share a leg their rabbets may meet at its inside corner, R10, and nothing else may be in the way), on the low side across the frame, on TOP of one lying flat. No haunch ever; each tenon a third of the
      shared thickness in its middle, 1/8" / 3 mm PAST the rabbet, so every mortise is in whole wood and `mortiseGroove` is null there (flush, the wall between would have no thickness).
      **STUBS (fu 1226 (b); spec `2026-12-22-sloyd-stub-frames-design.md`):** `PanelFrameFields.joints` `'stub'` (grooves only): every tongue as long as the groove is deep, flush with an outer rail's edge, no haunch and no mortise; the grooves run right along, or stop at the outer rail's edge
      where a leg or a horn runs on. `stubTenonsOf` (`stubTenons.ts`) is THE recogniser, never stored, read by the planner's last check and the Plans' key alone: the groove is air already, so no check, support rule or explode reads it.
      **RAISED PANELS (fu 1240; spec `2026-12-22-sloyd-raised-panels-design.md`):** `PanelFrameFields.shape` `'raised'` (grooves only): four ordinary chamfers (`raisedEdges`, the preset's own), one bevel for the whole frame, the slope reckoned so the panel is exactly as thick as its groove at the groove's MOUTH
      (never at its edge, which is thinner); its back on the groove's back wall. One face only: a panel raised on both touches its groove along lines alone and is held by nothing (fu 1241 (a)). Never glass.
      **CROSS-PIECES (fu 1230 (b); spec `2026-12-22-sloyd-cross-pieces-design.md`):** a muntin is any inner part with its two whole ends on two others, upright or across; an OPENING is found from the parts (right of each upright, between two level parts that follow each other there), one part on each side, never counted by rows.
      Seen from the front no two parts may cover one another, wherever they lie across the frame (a check of solids would pass a muntin in front of a rail). A tenon's room is asked of the part it goes INTO (its far groove unless a stile or an outer rail; half of it where one comes the other way close by, measured along THAT part); the uprights share one length and the cross-pieces another.
      **MITERED FRAMES (fu 1226 (d); spec `2026-12-22-sloyd-mitered-frames-design.md`):** `panelFrameOf` also finds exactly four parts, their thicknesses all along ONE world axis (without that a mitered carcass passes as a frame), joined by four miters (`findCorners`, the corner sections' own finder) whose
      two faces are whole and equal. One cut a part, its whole length, out through both miters; NO tenon or mortise is planned, and `Joints` and `Tenon length` are not read. Each end's own miter (`endMiterOf`) is set aside when a cut is judged against what is in its way, and nothing else is.
      The corners are joined by their own sections, before or after. The frame is still a frame once made, so the section's note is tied to the parts it was made for.
      **STOPS (fu 1232 (a); spec `2026-12-22-sloyd-glazing-stops-design.md`):** `PanelFrameFields.stops` (never with grooves): four ordinary strips an opening, filling its rabbets from the panel's back to the rabbeted face of the THINNEST part round that
      opening, mitered (long side outward) or square, in the first rail's wood; nothing records what they hold, and less than 1/8" / 4 mm of room refuses the frame.
      Linked parts are judged by RESULT (and a cut that came through a link is refused as linked before anything reads it as a feature in the way): each member ends with exactly the grooves and the MORTISES planned for it (linked rails with muntins at other places would otherwise be given each other's; a joint seated in a mortise the part already had cuts none and is not counted), every tenon seated, one that came through a link the very one planned (in a flat frame an upright can be linked to a cross-piece of another length), and no part outside the frame changed but another placement of its own parts.
      **A FLARE (fu 750, 753, schema 92; spec `2026-12-22-sloyd-flared-mortise-design.md`):** `Mortise.flare` is how much further EACH long end lies out at the far end (a through one's exit, a blind one's
      bottom) than at the mouth. `mortiseFrame` alone knows it (the widened corners slid along the axis onto the ENTRY face first, so a tilted one's bottom stays parallel to it), and the mortise stays ONE convex frustum:
      `prismPlanes` takes each wall's own generator, `mortiseHull` the two sloping edges, `insideMortise` the length at the point's own depth; a straight one is computed as it was, to the bit. Never on a stepped,
      round-ended or Domino mortise (`flare-shape`; the loader drops the entry). It seats a tenon at its MOUTH only (never at the exit, and `fromOtherFace` is null), is never half of a loose tenon, and is judged on the plan
      before it is cut (a pin's windows are read on the wall straight down from the mouth, `mortiseWalls`): Mortise to fit offers it for a wedged tenon only (`mayFlare`), where it also allows a BLIND one (fox wedging); both kinds of Fit again keep the old one's, wedged tenon or not (`withFlare`'s `kept`, `TenonKeep.flares`). A tenon whose
      width lies ACROSS the mortise's long edge takes none (its wedges spread the other way: `noFlare`, `flareAtWidth`). The wedges are sized to fill it in `wedges.ts` alone, only for a tenon `mortiseJointsOf` seats: a through
      one's at least as thick at the far face as the kerf opened to; a FOX one's no longer than its kerf and no thicker than that, every size rounded DOWN (`wedgeCut`), or the joint would never close.
      **Geometry (invs 15, 16, 47, 48, 50, 51):** the mortise is still NOT in the bodies. Every hole-like reader takes both pieces: the mesh
      (`grainTiling.ts`: a pocket with a step, WATERTIGHT; `mortiseWatertight.test.ts`), caps (each piece subtracted), probes (both pieces
      are air to `stockProbe`), snap points (both mouths' corners and centres), the Plans drawing (`holeDrawing.ts`) and the memo keys (the
      mortise's `rt:` term takes `through` and the three step fields; a step-free mortise keeps its string). **`mouthRing(s)` is the whole
      opening on the entry face as ONE quadrilateral** (the main mouth itself on a step-free mortise; a stepped one's main far corners and the
      step's outer ones, the shared corners lying on the ring's edges and NOT vertices). **`stepRoles(s, trimmed)` names the step's corners by
      ROLE per short side** (F, J, Fb, Jb, K, X, Xb), the one source for the mesh and the lines. **`mortiseLines(...).step`** draws the step's
      own edges; the step's inner edge, where the two mouths meet on a shared edge, is NOT drawn (a line sits on a feature that is actually
      drawn, inv 16).
      **A step that runs out through the end (`MortiseShape.haunch.end`, a fault-free step crossing the end plane) is TRIMMED onto the end
      and drawn EXACTLY to the trim, never clipped as a faulted one is** (`stepTrim`, `mortiseDrawState(b, s, bandTypes?)`: `clean`
      whole, `runsOut` trimmed, computed ONCE per mortise). **The run-out slot's edges are CLIPPED: `bodies.ts` `withoutRunOutSlots`** takes
      the part of each body edge segment lying inside a run-out step's prism (`stepPrism`, closed) OUT of `boardEdges`, so the viewport's lines
      and the Plans drawing alike show no stock edge across the air of the slot (inv 16: no line in air; Task 3 review, the user's ruling
      to close it in this chunk, TT-R12). A part with no run-out step gets the SAME array (no cost); a PARTIAL run-out (the end plane crossing
      the step's outer face diagonally, `stepTrim` null) still draws the stock edge across the notch, partly in air: recorded, fu 761.
      **The joint (condition 7 of `seatedInMortise`, BOTH OR NEITHER):** a haunched tenon is seated only in a stepped mortise and a stepped
      mortise seats only a haunched tenon. For a haunched pair: the section pairing is `width ↔ long` only (a haunch extends the tenon's
      width, so it extends the mortise's long edge; the turned pairing seats no haunched pair; pinned by a FAULT-FREE turned fixture, since a faulted mortise would seat nothing and hide the rule); the strip on the step's WORLD side (the strip's world centre on the `stepCentre` side of the axis); its world width equal to
      `haunchLong` to 1e-9; `haunchLength <= haunchDepth + TOUCH`. Removing a haunch from one side unseats the joint until the other is
      refitted: loud in the check. **A seated tenon's wood, the strip included, is excluded from overlap against its mortise's part only**
      (`withoutRunOutSlots`' sibling `withoutRectTenon`, the strip added); a built tenon's wood is never a contact.
      **Mortise to fit and `mortiseFor` plan the step** (one solver for the apron and Mortise to fit): a haunched tenon FORCES the
      `width ↔ long` pairing (HT-R8's twist-based choice yields to it; a flat rail whose width runs across the post's face, or a twist
      that is not finite, refuses in the existing words, never a plain mortise), `haunchLong` the strip's world width, `haunchSide` its
      side, `haunchDepth = haunchLength + c` (the clearance `c` the main depth leaves); a through-planned haunched tenon reaching the far
      face is refused by the step's `size` rule. A receiver mortise at the planned place differing only in its step refuses
      `MORTISE_FIT_STEP_CHANGED` (`stepTwin`, a haunch added to or removed from the tenon after the fit), never as meeting another
      mortise. **Add apron's `Haunched` (OFF by default; off keeps today's output byte for byte)** gives each apron tenon a haunch toward
      world-UP, `haunchInset` 0 (to the apron's top), `haunchLength` a third of the tenon's length rounded down (at least one grid step)
      (`haunchStrip`), and each leg's mortise the step; on a leg flush with the apron's top the pocket leaves through the leg's top (the
      exemption's reason). **Fit the apron again KEEPS the haunch** (every stored tenon field, `keep.tenons`) and re-steps each mortise
      through the SAME solver; where it cannot keep the haunch (a different mortise is in the way, or none can take it) it refuses
      `apronHaunchUnkept` naming the leg, and where a leg is turned so far that no mortise can take the strip's width `apronHaunchAngle`,
      never a plain mortise (TT-R15: the angle branch is untested, unreachable on an accepted leg posture, fu 763). A mortise with a tilt
      past the bound keeps `apronMortiseTooSteep` (its sentence), not the haunch refusal.
      **Authoring:** the Tenons section's **Haunch select starts at `None`** (TT-R16: a new tenon is unhaunched, so Add tenon's output stays
      byte for byte; choosing a side fills `haunchInset` 0 and a `haunchLength` of a third of the tenon's length rounded down, at least one
      grid step; the side options are `Toward the top edge` / `Toward the bottom edge` when the part's width runs within 45° of world vertical (`haunchOption`, read through the pre-lean `axisFrame`, inv 44; harmless, since leans are on upright parts only), else `Toward the width max side` / `… min side` in Holes' face words, the default side (`defaultHaunchSide`, which reads the WORLD part's frame) first, with `Tenon haunch length` and `Tenon haunch stops short by` fields; a stored tenon's
      edit keeps the group all-or-none (`withHaunchDefaults`) and reads the store's refusal in its field. **Hand mortises are square and
      carry no step** (a step, like a slope or a twist, comes only from a planner and is kept by every edit). **Level the ends** CARRIES a
      stepped mortise but REFUSES (conservative; `levelCutsStep`: `Levelling the ends would cut into a haunch slot at the top — level the legs before adding haunched aprons.`, `the bottom` or face words; every other cause keeps `LEVEL_CUTS_MORTISE`) when the step reaches an end (it leaves the stock there:
      `stepInStock`) or lies within the deepest level cut of an end, measured from the NEW end face (`stepLengthRange`); TT-R17: the
      `!stepInStock` clause is not separately mutatable (the cut-reach clause covers every fixture) and an END-FACE stepped mortise
      depends on `eF` rounding (fu 764). **`resizeEnd` / `rebaseMortises`** keep a step with its mortise (the pocket rebases with it), and a
      grow keeps a tenon's haunch from the shoulder (fixed in the world). Stretch, joinery (it leaves the part alone, inv 41), Repair, Refine, box joints, dovetails and
      the cam joint refuse or keep exactly as for any rect tenon or mortise; a lean on a rect-tenoned part refuses. **Cut list, Properties
      and the Plans key** (`rectTenonText.ts`): the tenon line `…, with a <x> haunch to the top edge` / `…, with a <x> haunch stopping <y> short of the bottom edge` (face words off a vertical width), the mortise line
      `…, with a <x> haunch slot at the top end, <depth> deep` (ONE `stepWords`; `bottom end`, or face words, off the step's world direction; no clause for a step that is not `stepUsable`, whose size fault reads `The haunch slot must be shallower than the mortise.`), Mortise to fit's readout the same (the slot before `, tilted`), the fault copy for `'haunch'`. **The CUT LIST says top / bottom only when EVERY member of a row gives the same vertical word** (the user's ruling 2026-11-03; the row key has no posture): otherwise the face words, by `buildCutList` passing the text no frame; words only, no row splits (`verticalWordsOf`). The haunch is NOT a
      part and adds nothing to Buying; weight counts the strip's wood (inv 63, from the bodies). Generate's schema is byte for byte the same.
      **PROHIBITION: a haunched tenon seats ONLY in a stepped mortise on the `width ↔ long` pairing, and a stepped mortise seats ONLY a
      haunched tenon; never relax either half, and never plan a plain mortise for a haunched tenon.** Rollback: a 37 build refuses a 38
      file (the gate; `docs/versioning.md`); a build without haunches would drop the haunch fields silently and the joint would still seat
      (both lost alike), which is why chunks 1 and 2 ship as ONE schema 38. Residue: fu 758–765.
      **Either direction (code review R5b, the user's ruling 2026-11-23; aprons spec §6.4 as written):** an apron that runs the other
      way along its run — turn 180 along X, 270 along Z, as a turned assembly or a turned copy of its definition places it, or one turned
      end for end in place — is re-fitted in ITS OWN direction: `apronRefitPlan` plans its TWIN (`frames.ts` `halfTurnInPlace`: the same
      wood at the turn half a turn on, every feature flipped along the turn-0 X and Z dimensions, inv 44; its own inverse, exactly) and
      turns the patch back before it is written; a centred square bore is the same bore under either `acrossFrom` (or, a single bore,
      `alongFrom`) flag, so the kept-row test is tie-aware (`tieNormal`, `boresAgree`). Only a run swung to the other world axis refuses.
      It used to refuse `… would now run the other way` on every reversed apron, even an untouched one, so turning an assembly 180°, or
      Fit from the copy that had not added the apron, refused (delete-and-add only moved the refusal to the other copy). An apron the
      world shows canonically (turn 0 along X, 90 along Z) plans exactly as before.
    - **Either face (fu 1131; spec `2026-12-22-sloyd-through-either-face-design.md`; no schema change).** One plain hole right through a part
      takes a tenon from either side, so `seatSide` (`mortiseJoints.ts`, THE decider of the side) returns `'mouth'`, `'exit'` or null: at
      the EXIT the mortise must be THROUGH and step-free and the tenon haunch-free (a step is cut from the mouth only; the haunch
      prohibition below is unchanged), the shoulder on the exit face's plane, every other condition as at the mouth. `mortiseFaults` is
      untouched. **`seatedInMortise` is GEOMETRY (`seatSide !== null`); which tenon HOLDS a hole is `mortiseJointsOf`'s claim**: every
      mouth seat first, in the old order, then each tenon's exit seats on what is left, so no joint recognised before fu 1131 moved, and
      two tenons entering ONE world mortise from its two faces are one joint. So Mortise to fit answers "already fits" at an exit only
      for the tenon holding the joint, and Fit again refuses (`apronTaken`) when a re-fitted placement's exit seat is held by another.
      One STORED mortise used in two linked legs is two world ones: Add apron's far end reuses the near end's. **A pin** is stored from
      the MOUTH as ever and never unseats the joint; anything comparing it with a tenon reads it from that tenon's shoulder through
      `pinAtShoulder` (`depth − at` at the exit, its own inverse), and `pinSense` turns a stagger's sign once more there. `setDrawbore`'s
      `at` is from the TARGET tenon's shoulder; `drawborePlan` decides each stored feature's place beside its offset, and a tenon two
      joints want bored at two places along itself refuses (`DRAWBORE_TWO_PLACES`). **`fromOtherFace` (`mortises.ts`)** is the same hole
      stored from its other face (`from` turned, `pinAt` and `pinStagger` with it; null when blind, stepped, tilted or twisted): Fit
      again writes a re-planned mortise from the face the stored one has (`enteredFrom`) BEFORE it carries the pin (`keepMortisePin`),
      or the pin's number would be read from the wrong face; the Plans key reads one joint's hole from its own tenon's (`asEntered`).
    - **Round ends (fu 898, schema 48; spec `2026-12-02-sloyd-round-ended-mortises-design.md`).** A mortise may be ROUND-ENDED: a stored
      `ends: 'round'` (shop-made, written only by the loose tenon planner on BOTH halves, never `'square'`, never `undefined`) or ANY
      Domino (round by its size: a Domino NEVER stores `ends`, the loader drops the key on one, C9). **`roundEnded` (`mortises.ts`) is the
      ONE predicate; a tilted or twisted mortise is never round-ended** (C10; the loader drops a mortise storing `ends` with a tilt, a
      twist or a step). **`stadiumRings` is the stadium's ONE home** (in `hulls.ts` since fu 926, beside `prismPlanes`): the LONGER section side's ends are half circles of radius
      `min(long, short) / 2`, chords with every vertex ON the arc (inscribed), `HOLE_SEGMENTS / 2` per end for the shape
      (`MortiseShape.round`) and `DRAWING_HOLE_SEGMENTS / 2` for drawings. **Every fault, pair, overlap, region and meets test JUDGES
      the RECTANGLE** (`MortiseShape.mouth`/`bottom`, `mortiseFaults`, `mortiseHulls`, `mortiseRegion`, the recognisers, the corner
      rule: the stadium lies inside it, so a fault is only ever over-reported, at the corner slivers, C1); **everything drawn or cut
      away reads the stadium** (`mortisePrism`, the DRAWN prism — the round rings or the MAIN rectangle, never `drawnMouth`, which is a
      stepped one's whole opening — so section caps, the mesh's mouths, walls and floor, `exitShape`, `inMortiseAir`'s probes, rim lines
      with NO wall lines, drawings with silhouette generators, the diagram, the snaps' two end apexes, and the drawn loose tenon).
      `prismPlanes` takes any convex ring (N sides, then the two caps); a rectangle's numbers are byte for byte as before. **A
      round-ended mortise seats no cut tenon** (`seatedInMortise`) — SUPERSEDED by fu 926 below: a Domino mortise seats no cut tenon,
      and otherwise ends are both or neither. Properties names a shop-made one `Round-ended mortise`. **PROHIBITION: never judge a
      fault, a pair or an overlap on the stadium, and never draw or cut a round-ended mortise as its rectangle.**
    - **Round cut tenons (fu 926, schema 49; spec `2026-12-02-sloyd-round-cut-tenons-design.md`).** A RECT tenon may be ROUND:
      `RectTenon.ends?: 'round'` (never `'square'`, never `undefined`; in `RECT_TENON_FIELDS`, inv 40; the loader drops a tenon with
      another value or with a haunch). Its section is the stadium on its rectangle (`tenonSectionRing`, from `stadiumRings`, now in
      `hulls.ts`, at `HOLE_SEGMENTS / 2` per end, the round mortise's own count and vertex angles, so a seated pair is flush);
      **`tenonHalfSpaces` is the ONE section home** (bodies, waste, the surface test), byte for byte as before on a square tenon; the
      haunch reads the rectangle (`rectSectionPlanes`). Tenon faults judge the rectangle (CONSERVATIVE); `round-haunch` (round with a
      haunch) is a fault. **Seating (`seatedInMortise`): a Domino mortise seats no cut tenon; otherwise `(t.ends === 'round') ===
      roundEnded(m)`, both or neither** (beside the haunch's rule). A mortise's `ends` may now be written by Properties (Add mortise
      and a stored mortise's `Mortise ends`), Mortise to fit and an apron's Fit (each copies the tenon's); **a round-ended mortise
      that is stepped, tilted or twisted is the `round-shape` fault** (decided first; added or edited into, refused), so nothing
      authored can reach the loader's drop. Mortise to fit refuses a round tenon whose mortise would tilt (`MORTISE_FIT_ROUND_TILTED`)
      and a mortise at the planned place whose ends differ (`MORTISE_FIT_ENDS_CHANGED`); an apron's Fit re-cuts that mortise with the
      tenon's ends. Text: `Round-edged tenon …`. **PROHIBITION: never let a round tenon seat in a square mortise or a square tenon in a
      round one, and never judge a tenon fault on the stadium.**
      **Drawbore pins (fu 711, schema 57, spec `2026-12-13-sloyd-drawbore-pins-design.md`):** a pin is each half's OWN bore:
      `RectTenon.pinDiameter`/`pinAt` (from the shoulder; centred on the width; cheek to cheek) and `Mortise.pinDiameter`/`pinAt`/
      `pinFrom` (from the mouth; centred on the long span; along the across dimension, right through the part); all keys or none.
      The draw is DERIVED (the mortise's `pinAt` read from the tenon's shoulder, `pinAtShoulder`, less `tenon.pinAt`), never stored. A pin's faults are its own deciders, `tenonPinFaults` and
      `mortisePinFaults`, NEVER kinds of `rectTenonFaults` or `mortiseFaults`: a pin gone wrong neither unbuilds the tenon nor
      unseats the joint, and no other decider reads a pin (a later hole or mortise reaching one faults the pin, noted). A faulted
      pin draws no bore. `drawbore(a, t, b, m)` (`mortiseJoints.ts`) recognises a seated pair: drawbored when both are pinned and
      clean, the diameters equal, the bores parallel and `0 < draw <= 1/8"`; otherwise misaligned, or pinned on one side only. A
      pin adds no holding (inv 39 unchanged). `setDrawbore` writes the CLOSURE of joints sharing a tenon's or mortise's storage
      (inv 45) in ONE edit, refusing an ADDED pin fault on any member; edits and Fit again keep the keys. Rejected: two hole rows
      (the dowel pattern), which would need exemptions keyed on another part's bore in `mortiseFaults`' conservative `meets`.
      **Two pins in one part (spec D11):** each half also stores an optional `pinOffset` (the mortise's along its long span, away
      from `alongFrom`; the tenon's across its width, away from `widthFrom`; finite, non-zero, only beside its group; mirror-
      invariant numbers, so a mirror flips only the flag). `mortisePinFaults`' `meets` also tests every OTHER pinned mortise's bore
      on the part, read RAW (`mortisePinHoles`' prisms, fu 1063; `mortisePinHole`'s before, never that pin's own decider: symmetric, no recursion), so a corner leg's two
      pins at one height each fault rather than cross; an offset past the flat run is `off-centre` on either decider. `drawbore`
      also needs the two axes to coincide in the world but for the draw (nothing ACROSS, 1e-6; the draw itself stays the stored
      one). The mortise's offset is authored (the panel's default staggers a corner pin by a quarter of the mortise,
      `defaultPinOffset`); the tenon's is COMPUTED by `setDrawbore` (`tenonPinOffsetFor`), never typed, and a closure that cannot
      put every member's bores on one axis is refused (`DRAWBORE_TWO_PLACES`).
      **Two pins per tenon (fu 1063, schema 58, spec `2026-12-13-sloyd-two-pins-design.md`):** each half also stores an optional
      `pinSpacing` (finite, > 0, centre to centre; only beside the pin group, written LAST; a malformed or orphan one drops the
      ENTRY, the pin group's rule, never the key alone, which would silently make a pair one pin). It has no sign and no frame, so a
      mirror never touches it. The pair is SYMMETRIC about `pinOffset` (`pinBoreOffsets`: `[o − s/2, o + s/2]`), so the offsets,
      their solvers and `DRAWBORE_TWO_PLACES` are unchanged: `drawbore` and `tenonPinOffsetFor`/`mortisePinOffsetFor` read the pair's
      CENTRE (`tenonPinAxis`/`mortisePinAxis`), never index 0 against index 0 (in a mirrored copy index 0 of one half meets index 1
      of the other), and a spacing mismatch (beyond 1e-9) reads `misaligned`. The deciders judge EVERY bore: `too-wide` reads
      `d + s` against the flat run, `off-centre` `|o| + s/2 + r`, a new `crowded` kind (both deciders; mortise after `off-centre`)
      when `s < d + MIN_PIN_SKIN` (1/16" of wood between the bores), and the mortise's `meets` tests each of its own bores
      against every other pinned mortise's EVERY bore, never against its own sibling. `setDrawbore`'s `spacing` writes the same
      `pinSpacing` on both halves of every closure member (absent: none, so a re-pin to one pin drops it); `keepPin`,
      `keepMortisePin`, `carryDrawbore`'s spec and `keepsEveryPin` carry or compare it exactly. The panel's default for Two
      (`defaultPinSpacing`: half the flat run on the grid; `defaultPairOffset`: the first wholly clean of `k · flat/16` on the
      grid, k = 0, +1, −1, …, ±4, preferring one that leaves every other UNPINNED mortise of the part that could take a pair room
      for one (fu 1065: a corner leg's first pair leans off centre exactly when a centred one would leave the other joint none), else
      the first clean, else 0) never stores a pair the user did not ask for: from None it pins ONE.
      **A staggered pair (fu 1064, schema 59, spec `2026-12-13-sloyd-pin-stagger-design.md`):** each half also stores an optional
      signed `pinStagger` (finite, non-zero; only beside `pinSpacing`, written LAST; a malformed or orphan one drops the ENTRY): the
      pair's `+` bore (away from `widthFrom` / `alongFrom`) sits that much FARTHER along the pin axis (from the shoulder / in from
      the mouth) than its `−` bore, and `pinAt` stays the MIDPOINT (`pinBores`: `pinAt ∓ g/2`), so one draw serves both bores. It is
      read in the `+` side's frame, which flips with the flag exactly as `pinOffset` does (inv 44), so a mirror keeps the number.
      `leaves-tenon`/`leaves-mortise` judge each bore at its OWN `at` (the nearer against the shoulder or mouth, the farther against
      the tip or bottom); `crowded`, `too-wide` and `off-centre` stay on the spacing and offsets alone; `meets` reads each bore's
      own prism. `drawbore` reads the halves' staggers as the SAME bores only when the tenon's is the mortise's times σ
      (`mortiseJoints.ts` `pinSense`, the ONE reading: +1 when the tenon's `+` width direction is the mortise's `+` long direction
      in the world, else −1; to 1e-9, absent = 0), else `misaligned`. `setDrawbore`'s `stagger` is the TARGET mortise's, in its own
      frame; `drawborePlan` decides every other half's beside its offset (a mortise not yet decided takes the spec's, or σ times
      its already-decided tenon's; a tenon takes σ times its mortise's) and refuses a member whose halves disagree after the write
      (`DRAWBORE_TWO_PLACES`; defensive: only a cycle of shared features with σ product −1 reaches it, which no planner builds).
      `keepPin`, `keepMortisePin`, `carryDrawbore`'s spec (the source MORTISE's) and `keepsEveryPin` carry or compare it. No
      default ever writes one: a new pair is in line, and Two → One drops it.
      **The stopped pin (fu 1058, spec `2026-12-13-sloyd-stopped-pin-design.md`; still schema 57, unshipped):** a mortise's optional
      `pinDepth` (finite, > 0, only beside the pin group; written after `pinOffset`; absent = right through) makes its bore BLIND,
      `pinDepth` deep from the `pinFrom` face (`mortisePinHoles`, fu 1063; `mortisePinHole` before: `depth = reach = pinDepth`, `through: false`, the same mouth); the
      tenon's bore is unchanged. A mirror never changes the number (it is measured from `pinFrom`'s face, which flips with the mirror,
      inv 44). Two new kinds on `mortisePinFaults` alone (after `off-centre`, before `tilted`; never `mortiseFaults`): `stops-short`,
      `pinDepth < pinFarWall + pinDiameter` (the peg must cross the tenon and bear in the far cheek for its own diameter; `pinFarWall`
      reads `mortiseFrame`'s corners), and `breaks-out`, `part[across] − pinDepth < MIN_PIN_SKIN` (1/16": the thinnest skin a drill
      stops in). `meets` reads a stopped bore's own prism, its own and every other pin's. Which part sits over a mouth of the bore is a
      NOTE, never a fault and never stored (`pinPlace.ts` `pinMouthCover`: another world part's `worldSolids` sharing volume with a
      1/32" slab on the face over the mouth's square; the joint's OWN tenon part is excluded whole, since `worldSolids` reads a tenoned
      part as its full section). The panel's default from None (`drawborePlan.ts` `defaultDrawborePlace`, after `defaultPinOffset`)
      judges the WHOLE closure (`drawboreClosure`, the ONE walk `drawborePlan` reads too) through `drawborePlan` itself, so the
      store never refuses it: bored from a side whose entry is uncovered on every member, `min` first (none such: the target's own
      rule, `defaultPinPlace`); stopped when any member's far mouth is covered, at the LARGEST `pinFarWall + d + 1/16"` (grid up) any
      member needs; right through when the plan refuses that depth (a member it would break out of). `setDrawbore`'s `depth` writes the same `pinDepth` on every closure member, each
      from its own `pinFrom` face; edits and Fit again keep it. On LINKED legs one stored mortise serves legs at both ends of its across
      axis, so one stored side cannot be outside on both: the other member's stopped pin enters under the other apron, and is noted.
      **The carry onto a NEW joint (fu 1062):** a planner that creates a seated joint sharing a tenon's or a mortise's storage with a
      DRAWBORED joint (Add apron onto a pinned leg Shape's mortise; Mortise to fit, or Fit again's new mortise, on a pinned shared
      tenon) pins it in the SAME edit (one undo entry): `drawborePlan.ts` `carryDrawbore(before, after)`. A joint is NEW when it is
      seated in `after` and its two halves' world ids and feature ids were not a seated joint of `before`; only a new joint that reads
      `half` is a target (a pre-existing half joint never is; one in the same closure as a new joint is pinned with it, as a
      member, as the user's own pin of any member would pin it), and only from a closure member (`drawboreClosure`, the ONE
      walk) that reads `drawbored` (a half has no draw to copy). The copy is `drawborePlan` TARGETING THAT SOURCE with its own spec
      read off its world halves (exactly what the plan writes on its target, so no frame is converted; every member, the new one
      included, is written by the plan's own D6/D11 rules). Accepted only when the plan does not refuse, keeps every pin already
      stored (offsets to 1e-9) and leaves the new joint drawbored; otherwise the new joint stays half (noted) and the action is NEVER
      refused for it. Only planners carry (`addApron`, `fitApron`, `mortiseToFit`): a hand-placed tenon or mortise, a move, a link,
      a paste or a duplicate that happens to seat a joint is a placement, and the user pins it (the list is `store.ts`' comment at
      `setDrawbore`).
    **SLIDING DOVETAILS (fu 500, schema 90).** A joint of two stored slopes on two features that were there already: the SOCKET is a rectangular
    cut with `Cut.undercut` (inches of undercut per inch of depth, on both walls beside its position axis; `width` is the MOUTH), the TAIL a rect tenon with
    `RectTenon.flare` (the same slope on both thickness faces; `thickness` is the TIP, `neckOf` the neck at the shoulder). `slidingJoints.ts` is the ONE recogniser
    (`slidingJointsOf`, `socketFaults`), `slidingDovetails.ts` the ONE planner (Sliding dovetail the joints, Remove: all or nothing, both halves together; Remove,
    from the section or either half's row (`removeSlidingHalf`), follows linked copies to a fixed point as fu 504's does, a plan refuses to leave one with half a joint), `slidingDovetailText.ts` the words. Rules: whatever judges what a cut RUNS INTO reads `reachedRegion` (the floor-wide box),
    whatever SHOWS or measures one reads `clippedRegion` (the mouth); the wedges become geometry only through `undercutPieces` (bodies stay convex, inv 48); a tail's WIDTH
    insets may be 0 and nothing else of the tenon rules is relaxed; a tail carries no wedges, haunch, round ends, pin or mitered end (`flare`), and never seats in a
    mortise; an undercut cut is never a finger notch, a tenon's shoulder or re-faced, and a Stretch across its width or depth is refused; both halves are read-only in
    Properties and the store. An undercut cut's key is added to a signature only when it has one (`cutKeysOf`), so every other cut's strings are byte for byte what
    they were. Refine keeps both parts whole and Joinery leaves them alone; Refine's gate and Repair set sockets aside before reading joints back (`claimedCutIds`, with the
    finger sets) and refuse when the read-back resized a part under one. The exploded view slides the joint out of the socket's open end (`slideWays`), never off the tail.

68. **A miter slot is a STORED feature of a part's mitered end (schema 39: `Board.miterSlots?`; `through` and `material`, schema 40); `miterSlots.ts` is its ONE home (the
    field table, the canonical order, the mirrors, the face frame and the prism), `miterSlotFaults.ts` `miterSlotFaults` its ONE fault
    decider (CONSERVATIVE), and `splines.ts` `splineJoints` the ONE recogniser of the SPLINE JOINT — the FOURTH exception to "holes are
    ignored" (inv 38) and the fourth kind of `partners` entry (inv 39 (d))** (fu 276 chunk 1, hidden splines; spec
    `2026-11-03-sloyd-splined-miters-design.md` and its *Amended (build)* block). **A slot-free project is byte for byte as before: no
    `miterSlots` key on any part — never `[]`, never `undefined` — and every reader takes its old path** (each new term gated on
    `hasMiterSlots`; the fault snapshots, `drawingIdentity`, the cut-list identity shas and `leanFreeChecks` unchanged). **Every reader is
    correct or refuses** (the inv 59/62/67 rule), before any mutation. **Support is never granted by proximity:** two slots that only
    roughly line up are not a joint.
    - **The stored slot** (`MiterSlot`: `id`, `end`, `stationFrom`, `station`, `long`, `insetFrom`, `inset`, `short`, `depth`): a
      rectangular slot square into the miter face at `end`, STOPPED (both ends inside the face), its floor PARALLEL to the face at the
      typed WOOD depth. Every number is measured ON the face, so a slot means the same thing at any miter angle (a `Mortise`, whose
      floor is parallel to a stock face, could not express it: spec C1). Positions are a side flag plus a distance, never signed
      offsets, so a mirror is a flag flip (inv 44): along `length` flip `end`, along `width` `stationFrom`, along `thickness`
      `insetFrom` (`mirrorMiterSlot`, its own inverse; `lowerMiterSlots` the write-back's inverse; `chiralPart` tests).
      `MITER_SLOT_FIELDS` (every field but `id`, `satisfies`; inv 40), exact (`miterSlotValues`: `-0` told apart from 0).
    - **ONE canonical form and order (C13).** The four flag choices express the same slot, so the planner writes every slot with
      `stationFrom: 'min'` and `insetFrom: 'min'`, and a part's list is in ONE order: `end` (`min` first), then `station`, a stable sort
      (`withMiterSlots`, which also REMOVES the key on an empty list). **Every path that writes a list keeps it canonical** (fu 815; inv
      69's wording): the loader, the planners and Remove write through `withMiterSlots`; the mirror (`mirrorMiterSlots`, hence
      `lowerMiterSlots`) re-sorts through `canonical` directly; every copy (Duplicate, a new Shape, the tree's and the write-back's copies)
      maps a stored list slot by slot (`copyMiterSlot`; Duplicate with a fresh id), so it stays canonical, order kept. Why it matters:
      `groupSignature` and `lowerMiterSlots` compare lists IN ORDER (no sort of their own), so a list stored out of canonical order would
      read two equal Shapes as different.
    - **The face frame** (`slotFace(b, end)`; `slotMiter(b, end)` the usable miter): the end's ONE end miter by `endMiterOf` (`angleCuts.ts`:
      whatever CHAMFERS stand beside it, fu 1207 (a): the definition of a usable miter, the same for every joint, no fault rule widened; a tenon's
      end still reads `endCutOf`), single-slope (`across` absent), `face 'length'`, `from === end`, `miterFields`
      non-null (not an offset line); else no face. `n` is the kept half-space's normal (into the wood); `u` (the long axis) is square
      to the thickness axis in the face, signed toward +width (on a frame miter the face's diagonal, on a case miter the width); `v` is
      ±(n × u) signed toward +thickness; `o` the face's (`min`, `min`) corner; `U × V` the face rectangle. EXACT orthogonality by
      construction (a single slope's n has an exact 0; u is not normalised on a frame miter, so every dot is a sum of exact zeros).
      **The prism** (`slotPrism(b, s)`): the mouth `[station, station + long] × [inset, inset + short]` in (u, v) from the face's corner on
      (`stationFrom`, `insetFrom`) (a `max` side measured from the far edge), the floor the mouth moved `depth` along n. `slotHull` (the
      separating-axis hull, `hulls.ts`), `slotPlanes` (the half-spaces `sectionCaps` subtracts, pushed out by `PRISM_EPS`).
    - **`miterSlotFaults(b, s, bandTypes?)`**, in order: `size` (`long`, `short` or `depth` not positive, `station` or `inset` negative,
      or a non-finite number; a non-finite number stops here); `no-miter` (no usable miter; stops: there is no prism); `off-face` (the
      mouth past the face rectangle, tangent allowed, or a mouth corner on any OTHER angle cut's removed side); `breaks-out` (a prism
      corner outside the stock box, tangent allowed; **a FLOOR corner on or past a box face — zero skin breaks through, holes'
      `tooDeep`**; or a corner on any angle cut's removed side, **the face's own miter INCLUDED**); `meets` (the hull meets a bore
      piece's `boreHull`, a mortise piece's hull or another slot's hull, touching included; or the WHOLE prism's box touches a
      rectangular cut region, a dovetail or finger zone, a round or rect tenon's zone, a curve or profile (`featureTouchesBox`: CLOSED,
      touching meets, fu 780; joinery, the planners' probes and round tenons keep the OPEN `featureMeetsBox`; mortises read `featureFloorMeetsBox`, closed at the floor and open in plane, fu 1023), or a band:
      with `bandTypes`, a band on the slot's own end, a band of unknown type or a strip touching the box; without them, ANY band);
      **and, on a part with key kerfs (keyed miters C12, inv 69), the hull meets a kerf's hull (`keyHull`)** — a term GATED on
      `miterKeys` being present, so a key-free part's slots are judged byte for byte as before. **Every plane is tested at `HOLE_EPS`** (C9: the mouth corners lie ON the own miter to rounding, −1.8e-15 measured, so a strict
      test would fault the planner's own output). CONSERVATIVE: may over-report, never under-report. The decider lives apart from
      `miterSlots.ts` because it reads mortises, holes and the joint zones, which reach `frames.ts`, which imports `miterSlots.ts`.
      `miterSlotInStock` (no `off-face`, `breaks-out` or `no-miter`) decides how a slot is drawn.
    - **Authoring refuses ANY fault; a fault a later edit causes is KEPT and noted** (the checks' `slot-fault`, one per slot and fault
      kind, as `hole-fault`, the slot named by its end and, when the end has more than one, its place there in stored order, `slot 2
      of 3` (fu 779: `problemKey` keys a slot-fault by message); the Plans key's faulted flag; and the bench line, `miterSlotLine(b, s,
      units, bandTypes)`, judged through `miterSlotFaults` on the stored part with the document's band types and noted ` — check:
      <phrase>` as `mortiseLine` notes one, on Properties' Miter slots list, the cut list's slot line and the part diagram's slot note,
      fu 787; a fault-free slot's line unchanged). **The other deciders see slots:** every Add-feature action and
      every edit that judges what it ADDS refuses when it ADDS a fault to any slot (`addedMiterSlotFaults`, `addedMortiseFaults`' pattern;
      the store's `slotRefusal`, gated on `hasMiterSlots`): adding or editing a rectangular cut, hole row, curve or profile, `addAngleCuts`,
      a round tenon add or edit, a rect tenon add, edit or grow, a mortise add or edit, Mortise to fit, banding, Bore leg sockets, Add
      stretcher and Fit the stretcher again, Add apron and Fit the apron again, Add joint (cam) — the Fit actions differentially, so a
      fault the re-fit leaves where it was is KEPT. **NOT guarded, a caused fault KEPT and noted:** `updateAngleCut` (an angle EDIT keeps the
      slots' numbers, spec §9), a resize (`updateBoards`) and Level the ends. **A band TYPE's thickness edit IS judged (fu 781,
      2026-12-11; it was unguarded before):** it reaches every part using the type at once, so the Materials dialog's
      `bandRowRefusal` refuses a Save that ADDS a fault to any mortise, miter slot, face slot or key kerf of such a part (the
      `added…Faults` helpers' `afterTypes`, the part unchanged, only the band types moved; kind-level, so a fault the part already
      has is KEPT), naming the part and the feature (`edgingMeetsText`); gated on the thickness changing, the one field a strip
      reads. **A faulted slot is still drawn** — as a faulted mortise is: its lines CLIPPED to the stock, in the ordinary edge colour,
      never red — **and joins nothing.**
    - **Geometry is hole-like** (invs 48, 50): `boardBodies` stays slot-free and convex, so contact, overlap, footprint and weight do not
      change (inv 63: for a spline with no `material` the slot is not subtracted and the spline not added, which is exact for one material; a JOINED slot with a picked `material` is weighed through `splineFills`). Lines (`miterSlotLines`;
      inv 16): the mouth outline on the miter face (a real wood edge), the four wall edges and the floor outline, a faulted slot's each
      clipped to the stock (no line in air); the viewport draws them with the hole rims and mortise lines in BoardMesh's `featureLines`
      (split from the body edges, same segments), and in X-ray the SELECTED part's feature lines draw on top, its body edges still
      depth-tested (SM-R16; amended by fu 830: a hole that `drawsVoid` keeps its rims depth-tested and shows as a faint void instead); a selected part's lines take `selectedEdgeColor`, by contrast with the wood (SM-R15); drawings take them through
      `miterSlotDrawingSegments` alone (tagged by slot id; `holeDrawingSegments` stays the holes' alone; occluders the slot-free bodies, so a clean slot's walls and
      floor are always hidden, inv 47). Section caps subtract the prism (inv 51; `capGeometryKey` appends `miterSlotSignature`, '' for a
      slot-free part). Snaps: the mouth's corners and its centre, never the floor (a faulted slot's clipped mouth ends, its centre only on
      the stock). Caches whose inputs a slot changes but whose keys do not read it append `miterSlotSignature` (`sectionCaps`' local
      caps; BoardMesh's edge and cap memos, `slotSig`); `boardUVSignature` does NOT take it (slots are not in the meshes, inv 15).
    - **The joint** (`splineJoints(flat)`, in the WORLD: every point through `toWorld`, mirrors and assemblies composed): parts `a < b`
      (world order) are joined through slot `sa` on `a` and `sb` on `b` when (1) both slots are fault-free (`miterSlotFaults` empty);
      (2) the faces coincide: kept normals opposite to 1e-9, `sb`'s face within `TOUCH` of `sa`'s plane; (3) the two mouths' world corners
      coincide as SETS within `TOUCH`, BOTH ways round (the reverse cover is load-bearing: a side of 2·`TOUCH` or less lets two corners
      of one mouth match one of the other). `TOUCH` is the checks' own contact tolerance, never a looser one. First match wins, each slot
      in at most ONE pair (as `dowelJoints`); only parts whose `partBounds` come within `TOUCH` are compared. **One pair is a joint**
      (C3). The checks (inv 38, 39 (d)): `partners` gains `a ↔ b`, toward the floor only (`groundedWithout`); nothing else changes, since
      the slot is no body and the spline is no part. ONE scan (`anySlot`): a slot-free document passes `partners` and `joint` as before.
    - **The spline is DERIVED, never stored, never a part** (`splineOf`): `sa.long` × (`sa.depth + sb.depth`) × `sa.short`, EXACT (inv
      18: machined, never rounded), part `a`'s material (C4), grain across the joint. The cut list prints a `Splines` block after
      Hardware (one row per EXACT (material, long, width, short), numbered after the last part row, `N × <long> × <width> × <short>,
      <material>, grain across the joint`); each slotted part's line prints its slots (`miterSlotLine`, `slotRowSignature` appended to
      `rowKey` only when the part has one: the multiset by `MITER_SLOT_FIELDS`, ids ignored). Buying buys every spline: by the piece
      packed with its material's parts, NEVER glued up from strips (`isSplinePiece` skips the glue-up path: a spline is one piece of
      cross-grain stock); board-foot and sheet modes on their own line per thickness (`<material> — <t> splines`).
      Never in `groups`, never weighed. The part diagram lists slots as HTML notes (inv 19); the Plans key keys each slot
      (`featureTag(id, 'slot', …)`, `Spline slot <long> × <kerf>, <depth> deep`, true edge-on to its miter face). A slot the ONE recogniser PAIRS is keyed as its JOINT instead (slot joint callouts, 2026-11-13: one feature per (part, joint) through `slotJointKeys.ts` `planSlotJoints`, its tags the slots' own, every world copy agreeing or the slot line): `Splined miter, N slots <long> × <kerf>, <depth> deep` / `Splined miter, through slot …` (`splinedMiterKeyText`; fu 778 closed).
    - **Spline the miters** (`splines.ts` `miterCorners`, `splinePlan`, `applySplines`; the store's `splineMiters`; the multi-selection
      panel's `panels/SplineMiters.tsx`): **ONE planner, every refusal before `edit()`, ONE undo entry.** A corner is two selected world
      parts' usable end miters whose kept planes coincide (§6's condition 2), with equal ratios (1e-9), whose face rectangles overlap with
      positive area and whose u axes are parallel (a frame-type miter against a case-type one refuses); an end in two corners refuses;
      a collinear scarf counts. Refusals, in order: the fields (Count a whole number 1..8; a typed kerf, depth or stop finite and > 0);
      the corners (a leaning part, a compound or offset miter, ratios that differ, frame against case, an end in two corners, none at
      all); an end already slotted (C5: remove its slots first) or already keyed (keyed miters C12: remove its keys
      first: until fu 802; since, a keyed end is planned round its kerfs, `keySlots.ts` `kerfStop`: a frame corner's Auto long-point stop
      is at least the kerf's depth plus the allowance, a case corner's kerf in the slot's way or under 1/4" (6 mm) of slot left refuses
      `splineKeysInTheWay`; Biscuit the miters likewise, but a layout already clear of the kerfs is KEPT
      (`pastKeys`: biscuits are centred in their run, so a stop raised for nothing would move them), `biscuitKeysInTheWay`); the values (run too short); every planned slot confirmed by
      `miterSlotFaults`, the ONE decider (named by kind); a Shape's users or a stored part's placements planning different slots
      (compared in stored form to 1e-9, planned values never recognised ones: inv 61's rule; the FIRST's written); a corner across a
      definition's boundary (C14) unless every placement on that side is splined by the same plan; the link post-condition (no Shape
      split, inv 61's). Exploded or gesturing: null, nothing done (the panel sits in `EditLock`). **The planner ASSERTS its output:**
      every planned corner is a `splineJoints` joint with one pair per slot, or it throws (the stretcher precedent). Values (C10–C12):
      kerf Auto 1/8" (3 mm); depth FIRST, Auto `min(T/2, 1/2")` (metric cap 12 mm) for the thinner part's `T`, cut back to leave 1/16"
      (2 mm) of wall to the thickness faces, rounded DOWN to the lattice (1/16", 1 mm); then TWO stops, **PHYSICAL per corner**:
      `stops[0]` at a frame-type corner's LONG POINT (the outside; a scarf: `a`'s long point), on a case-type corner at the run end
      LOWER along the world axis the run is nearest; `stops[1]` at the other end; each Auto the larger of the two parts' least clear stop
      plus 1/8" (3 mm), rounded UP. **The least clear stop clears the stock faces, every other angle cut AND every rectangular cut
      region (SM-R14: a rabbet at a frame's inside back edge)**: a region the slot run's box would touch (`stockChecks`' regions, what
      the decider's `meets` reads) is one more closed-form limit along u — the least stop putting every prism corner at that end past
      the region's far side on ONE dimension u moves along (linear; the end's corners bind), at the run end that clears it with the
      smaller stop — over BOTH parts; never a search over the decider. A region no end clears within the run, or whose stop leaves no
      slot, refuses naming its part (`splineCutInTheWay`). A planned slot that `meets` something toward ONE end of its run (its two
      halves judged by the decider, a diagnosis, not a search) names the stop to raise (`splineMeetsAt`: `raise the stop at the long
      point` / `at the other end`); else the plain fault sentence; then `long = (run − stop0 − stop1) / (2N − 1)` **SNAPPED DOWN to the lattice** (so equal corners write
      bitwise-equal slots and give ONE Splines row; inv 18 forbids fuzzy grouping), slot k placed from the `stops[0]` end at its stop
      plus `2k·long` (never a running sum, inv 25), the remainder joining `stops[1]` — on a FRAME corner (the long point) or with a TYPED stop;
      on a CASE corner with both stops Auto the remainder is split between the two ends, each slot's inset from its nearer stop rounded DOWN
      (`symmetricRound`; D8, narrowed, code review M4: a case corner's `stops[0]` end is the lower one in the WORLD, so two placements of one
      part, one turned over, laid the slots from opposite ends); centred across the shared face's v. Write-back
      through `writeBackParts` with `keepWorld` (inv 46), so every Definition copy and Shape user follows. The success note:
      `Splined N corners, M slots each`, from the counts the store's `splineMiters` returns (the panel never plans twice). **Properties' Miter slots list is read-only with Remove** (`removeMiterSlot`, C6: editing one
      side would break the pair silently; one undo entry, never refused, nothing while exploded or gesturing; the last removed drops the
      key). No re-plan in v1: a resize or angle edit keeps the slots' numbers and a caused fault is KEPT and noted.
    - **Every other reader:** load (`validateMiterSlots`: DROPPED, never clamped, when not an object, an unknown `end`/`stationFrom`/
      `insetFrom`, a non-finite or negative `station`/`inset`, or a non-finite or non-positive `long`/`short`/`depth`; `station` 0 and
      `inset` 0 load and are KEPT; a faulted well-formed slot KEPT; re-sorted canonically; ids per inv 33, their own per-board, per-Shape
      scope); versioning (38→39, document-level, no step: a 38 build would drop every slot silently); links SHARED, never on a shape-mate's
      patch (inv 45); write-back, a key present as `undefined` REMOVES it (inv 46); Group and Ungroup copy (never share one array);
      the mirrored-instance step of the composition (`mirrorMiterSlots`, inv 46). **Refusals and keeps:** joinery, Repair and a joined
      Refine LEAVE a slotted part's size and place alone and keep every pocket off its slots (fu 970, inv 41; C8's refusal,
      `splineRefusal`, is deleted); an unjoined Refine keeps every slotted part exactly and its assembly whole (`keptWhole` gains `hasMiterSlots`, inv 56;
      words `splined miters` / `has splined miters` / `have splined miters`); stretch refuses a SPANNING slotted part whole
      (`stretchPart`, `<Part> has splined miters, so it can't be stretched — move the line off it.`; inv 64); Box joint and Dovetail the
      corners refuse a slotted part (`featureOf` → `'miter slots'`, C15: an end move would leave them behind, as mortises; invs 61,
      62); the planner refuses a leaning part, and a part leaned later keeps its slots (judged in the part frame, which a lean does not
      move). Hardware, labels and placed dimensions are unchanged; Generate never authors a slot and its schema is byte for byte the
      same (fu 322); Refine keeps slotted parts whole, so no slot reaches the model.
    - **THROUGH slots and the spline material (schema 40; fu 767, 770; spec `2026-11-04-sloyd-through-splines-design.md` and its *Amended (build)*
      TS-R1–R15).** A THROUGH slot is `{ id, end, through: true, insetFrom, inset, short, depth }`: it stores NO `stationFrom`, `station` or
      `long` (so a width resize or an angle edit keeps it through) and runs the whole face along u, out through both of the part's WIDTH
      faces; a stopped slot has no `through` key — never `false`, never `undefined`. `isThroughSlot` is the ONE predicate; `stoppedRun` the
      narrowing helper that THROWS on a through slot (every caller is behind an `isThroughSlot` guard), so a missed site fails loudly.
      **`slotPrism` is the ONE reader of a through slot's geometry**: its mouth the whole face, its floor the mouth moved `depth` along n and
      SHEARED along u (`throughShear`, per end, so the floor corners land on the width faces); `slotHull` takes its wall-edge axis from
      `floor[0] − mouth[0]` for every slot (TS-R2). **Its own fault rule, gated on the flag**: a floor corner ON a width face is the ONE
      exemption from zero skin, and it skips only the WIDTH check of that corner (`floorBreaksBox`; the other four faces keep zero skin,
      TS-R3); a RECTANGULAR cut region is the ONE exemption from `meets` (the slot opens into a rabbet, groove, dado or notch: G7), its wood
      the prism minus every region (`throughSlotPieces`, in `miterSlotFaults.ts` beside the decider because `stockChecks` reaches
      `miterSlots.ts`: TS-R1; `ConvexPiece`, `convexPiece`, `piecesMinusBox` in the leaf `hulls.ts`), judged by the whole-mouth test (`meets`
      whenever no mouth is left in wood, an empty piece list included: TS-R4). **A SHAPED EDGE (fu 790, amending TS-R4's "rectangular cuts only"; Claude's
      call, 2026-12-22):** another angle cut, a curve or a profile may take the slot at the ENDS of its run, since the spline is glued in long and
      trimmed with the edge. `slotCore` (`miterSlotFaults.ts`) is the ONE decider: the stretch of the part's width that nothing shaped touches (an
      angle cut exactly, a curve or profile on slices, closed), ONE run of at least 1/4", else null and every term faults as before; so a taper that takes
      the floor along the whole run, or a cut-out across its middle, is still refused, and the mouth left beside a rectangular cut is measured on the
      core. What is drawn, snapped, filled and weighed is the prism inside the bodies, only through `slotSolids.ts` (`slotPieces`, `slotDrawing`,
      `throughSlotSnaps`; the clip itself `insideBodies.ts`, shared with `keySolids.ts`). A band, bore, tenon, mortise or zone still faults. **PROHIBITION: do not widen inv 67's haunch exemption, or any existing fault rule, to let a through slot pass: the through rule
      is gated on the flag, the width-face exemption is the WIDTH zero-skin clause only, and what may take a through slot's run is a rectangular cut or, at the run's ENDS only, a shaped edge that leaves it a core (`slotCore`, fu 790): nothing else.**
      **PROHIBITION: never store a through slot's run (`station`, `long`) and never pair a through slot with a stopped one (C3).** A
      through slot pairs only with a through slot (`splineJoints`' condition 0), both fault-free, faces and mouths coinciding as chunk 1's.
      **Lines and snaps (inv 16):** a through slot's lines are clipped by every rectangular region box GROWN past each stock face it reaches
      (`grownRegion`), so a rabbet's outer face (the stock's own face, air on both sides) is no wood edge, and a remainder whose free end lies in
      the closed box is dropped (`segmentMinusBox`: the `HOLE_EPS·√2` sliver on a 45° segment: TS-R14). **Its outline on the cut's own faces** (fu 791) is
      `slotDrawing`'s `openings` (`slotSolids.ts`): of the floor's and walls' outlines inside the bodies, the lines on exactly ONE face of a region the prism
      crosses (in the cut's corner it is the part's edge, or none where a wall is flush with the cut's bottom), each with the way its face looks; every
      drawing and the viewport add them, a no-hidden-line view only those turned to the viewer; no snap point. Snap corners come from the drawn mouth
      lines, the centre dropped inside a grown region (`inRegionClosed`); in no-hidden-line views the edges lying ON a width face (both endpoints on
      the SAME face, TS-R5) draw so an exploded isometric shows the spline's end (C11). Caps subtract the prism (C12); what fills it is `insertCaps.ts`'s (inv 51, fu 796).
      **The spline of a through pair** (`splineOf`): `long` × (`sa.depth + sb.depth`) × `short`, EXACT in the other two, and `long` is the
      OWN-FRAME union of the two parts' sheared floors, `U + max(0, sa, sb) − min(0, sa, sb)` over the `throughShear`s (never world
      corners; `throughSplineSpan` the unrounded number), **rounded UP to the grid** (C9: it is cut as a blank and trimmed flush, so it must
      never be short; inv 18's "never round what is machined" does not bind a blank). The cut list's row adds `, trim flush` and prints the
      blank never shorter than stored (rounded up at display precision: TS-R10); Buying packs a through piece at its rounded-up length, so
      nesting and board feet buy the blank cut (TS-R13). **The spline is DRAWN as wood** (viewport only; `throughSplineHalves(flat)`): per
      half, in each part's own group (so it explodes split at the joint, C4), each half the part's `throughSlotPieces` in board-local
      coordinates, in the spline's material's flat colour, `FrontSide` (TS-R11), a section's cut through it filled by `insertCaps.ts` (inv 51, fu 796). In X-ray the selected part's halves draw full in the spline's colour and its neighbours' fade; a faulted or unpaired through slot is an empty kerf, lines only. The viewport computes the halves
      once per document and only when some part has a through slot (inv 50: TS-R12).
      **Spline the miters, Through** (`splinePlan`): the panel's `Slots` select (`Stopped` default, chunk 1 byte for byte, or `Through`):
      one slot per side, Count and both stops hidden, Kerf and Depth as before; refuses unless both miter faces are whole and equal along u
      (`splineThroughLengths`); a through slot's non-`meets` fault keeps `splineFault`'s sentence, `meets` names its kind
      (`splineThroughMeets`: TS-R8); ONE undo entry, every refusal before `edit()`. A wider rail widened alone loses its corners (a through
      mouth spans the whole face: TS-R7).
      **The spline material (`MiterSlot.material?`, a material id, stopped and through alike):** present only when the user PICKED one
      (`Same as the part` stores nothing and is chunk 1's behaviour byte for byte), on BOTH slots of a pair or neither (never a joint
      condition: the joint is derived, not stored); picking an explicit species fixes it even when it equals a part's (C16). An unknown id
      on load drops the KEY and keeps the slot (judged as a part's is). `splineOf` takes `sa.material ?? part a's`; a spline-only material is
      listed, bought (C14) and weighed as itself; the panel resets a pick that leaves `catalogOf(doc).ids` (TS-R15). Both optional
      keys are in `sameMiterSlot`'s and the signature's reads (absent is absent, never `undefined`; fu 800: the lists are not yet derived from `MITER_SLOT_FIELDS`). Loads: a through entry
      carrying `station`, `long` or `stationFrom`, a `through` that is not `true`, or a stopped entry lacking any of the three is DROPPED
      (`validateMiterSlots`); a through slot sorts first at its end (C13).
    - **Every other reader sees a through slot** (each pinned by a through-slot test where it reads a stopped-only key): joinery, Repair and
      a joined Refine leave the part alone and keep pockets off the slot (fu 970; C8's refusal deleted); Refine keeps the part whole (`hasMiterSlots`); Stretch refuses a spanning part; box joints and dovetails
      refuse the other end (C15); a resize or angle edit keeps the slot with a caused fault KEPT and noted; the cut list's slot line,
      Properties (`miterSlotPropertiesLine`), the Plans key (`Through spline slot …`), the diagram's note, `miterSlotValues`,
      `miterSlotSignature`, `copyMiterSlot`, `mirrorMiterSlot`, `lowerMiterSlots`, the planner's `agree` and `storedForm`, `finiteSlot`;
      chunk 1's list of silent sites (spreads and generic reads: `links.ts`, `shapes.ts`, `treeEdit.ts`, `treeOps.ts`, `frames.ts`,
      `document.ts`) re-walked with a through slot. Versioning 39→40 (`docs/versioning.md`): a 39 build would drop every through slot on
      load and the next save writes the part without it.
    - **A BISCUIT slot** (schema 42: `MiterSlot.biscuit?: '0' | '10' | '20'` (schema 44 adds `'H9' | 'FF'`, below); fu 769; spec `2026-11-05-sloyd-biscuits-design.md` and its *Amended (build)*
      block BI-R1–R17). A STOPPED slot (never `through`, no `material`: a biscuit is bought) whose floor is a MINOR circular arc of the plate
      joiner's 100 mm blade, not a plane; its other fields mean exactly what a stopped slot's do (`long` the chord at the face, `depth` the
      deepest point at the run's middle, `short` the cutter's 4 mm). The arc's radius is DERIVED (`biscuitArcRadius`), never stored. Hole-like,
      never in the bodies (inv 48). `biscuitModel.ts` holds the size table (#0, #10, #20: Lamello's biscuits, Makita's depths; FF and H9 since schema 44, each row with its own blade radius and kerf) and THE predicate
      `isBiscuitSlot`. `MITER_SLOT_FIELDS` gains `biscuit` (inv 40: a #10 and a #20 slot never share a cut-list row); a mirror never flips it
      (`mirrorMiterSlot`, `lowerMiterSlots` copy it); it rides on the SHARED `miterSlots` (inv 45). Load (`validateMiterSlots`) DROPS a slot
      whose `biscuit` is unknown or that is also `through`, drops a `material` from a biscuit slot only, and KEEPS a slot too short for its
      biscuit, faulted `size`. A slot-free OR biscuit-free project is byte for byte as before: no `biscuit` key on a slot or a hardware
      type, never `undefined`.
    - **Two lenses, ONE reader.** `biscuitLens(b, s, kind)` (`miterSlots.ts`) is the ONE reader of a biscuit slot's curved shape (since
      butt biscuits, inv 70, a thin miter entry point over the ONE face-frame lens core `lensOn(f, mouth, long, depth, kind)`, which
      `faceBiscuitLens` shares; the hull, planes, void and lines are `lensHullOf`, `lensPlanesOf`, `lensVoidOf`, `lensLines`; the miter
      readers are pinned bit for bit, `miterSlots.lensIdentity.test.ts`), part-local, over
      ONE angular sampling (`BISCUIT_ARC_STEP`, the `curves.ts` chord rule at the blade's radius; the count rounded up to even so a sample
      falls on the middle). The **JUDGED** lens is circumscribed (the chord plus the intersections of the samples' tangents): it CONTAINS the true
      lens, so every test on it is CONSERVATIVE. Every fault test reads it, this slot's own (`miterSlotFaults`) and every other decider's
      `meets`: `slotHull` returns the judged lens's hull for a biscuit slot, so holes, kerfs, other slots and tenons
      see the lens through the reader they already call (`slotPlanes` has a judged-lens branch too, but no production caller
      reaches it with a biscuit slot: review M5, cleanup round fu 889); the planner's stops are computed on its vertices. The **DRAWN** lens is inscribed
      (vertices ON the arc): everything drawn or cut away reads it: `miterSlotLines` (the mouth, and the arc on each v-wall; no lines across the
      floor, inv 16), `holeDrawingSegments` (an arc whose plane is edge-on to the view is ONE segment, `arcOutline`), the section caps
      (`slotVoid`, inv 51), the part diagram's figure. Neither: weight and the bodies. **PROHIBITION: do not read a biscuit slot's floor as flat where anything is drawn or cut away, and do not judge it on the drawn lens: the judged (circumscribed) lens is read by every fault test, the drawn (inscribed) lens by everything drawn or cut away, and `biscuitLens` is the ONE reader of both.**
    - **The faults** (`miterSlotFaults`, the same ORDER): `size` adds the biscuit's fit (`long ≥ L`, `depth ≥ W/2`, `short ≥ T`, each to 1e-9)
      and the minor-arc rule (`depth < long/2`); `no-miter` and `off-face` read the mouth (the same); `breaks-out` takes the stopped slot's terms
      over the judged lens's vertices, and EVERY vertex of it, the chord ends (= the four mouth corners) included, is a FLOOR vertex for
      `floorBreaksBox` (BI-R5: the chord ends are where the floor meets the face, so a slot touching a face edge faults, as a stopped slot's
      does); `meets` takes the judged hull and the box of the judged vertices. A biscuit slot is never through, so the through rule and
      its exemptions are not reached. **PROHIBITION: do not widen any existing fault rule (an exemption, a zero-skin clause, a waiver) to let a biscuit slot pass, and do not exempt any judged vertex from the floor test: every vertex of the judged lens, the chord ends included, is a FLOOR vertex (R5).**
    - **The joint.** `isSplinePair`'s condition 0 requires EQUAL `biscuit` fields (both absent, or the same size) on top of "both through or neither".
      `splineJoints` returns only pairs WITHOUT `biscuit` (so every spline reader, the Splines block, `splineFills`, `throughSplineHalves`, is
      unchanged by construction); **`biscuitJoints` is THE recogniser of the BISCUIT JOINT**, the same structure and matching order from one
      matcher with a filter (`BiscuitJoint { a, b, pairs: { sa, sb, size }[] }`; since butt biscuits each pair also carries `kind:
      'miter' | 'face'`, and face pairs follow every miter joint as separate entries, inv 70, BB-R11–R12). It holds either part toward the floor (inv 39 (d)'s `partners`)
      and joins inv 38's list of exceptions to "holes are ignored" beside the spline slot. Never granted by proximity. **PROHIBITION: never pair a biscuit slot with a spline slot or with a biscuit slot of another size, and never let `splineJoints` return a biscuit pair.** Weight is
      UNCHANGED (inv 63: a biscuit slot's wood is not subtracted and the biscuit is not added; hardware has no weight, fu 522).
    - **FACE-FRAME SIZES** (schema 44; fu 848; spec `2026-11-10-sloyd-face-frame-biscuits-design.md`). `'FF'` (30 × 13 × 4 mm, blade r 25.4, depth 6.75) and
      `'H9'` (38 × 12 × 3 mm, blade r 39, depth 6.5) join `BISCUIT_SIZES` (`['20','10','0','H9','FF']`, every size the loader accepts); a slot,
      a hardware marker and a face slot may name either. `biscuitSpec` rows carry `r` and the kerf `k` (the slot's `short`); for the three
      standard sizes `r = 50` and `k = T`, so their numbers do not move by one bit. The bump exists for the refusal gate: a 43 build's size
      gate would DROP every slot naming FF or H9 silently. **Auto walks `autoBiscuitSizes(small)`: `20`, `10`, `0`, then only the small sizes
      the user ticked as the shop's (`BiscuitFields.small`, H9 then FF; fu 860); none ticked, it never picks FF or H9 (C3); a picked size plans as a picked #0 does** (one size per action, every joint judged at it). Both panels' Size selects list
      `Auto, FF, H9, #0, #10, #20` (`[...BISCUIT_SIZES].reverse()`; a test pins the six in order). **`allowanceFor(rules, size)` (`splines.ts`)
      is the ONE stop-allowance rule** read by both planners: `rules.small` (the wall, 1/16"; metric 1 mm, one grid step) for FF and H9, `rules.allowance`
      otherwise. On Auto, Biscuit the joints' `too narrow` skip adds ` — pick FF or H9 in Size`, decided by a flag on the layout result, never by
      text. Words: one size label (`biscuitSizeLabel`: `#0 #10 #20 FF H9`, no `#` on the two), `biscuitSizeWithArticle` (`an FF`).
    - **`biscuits.ts` `biscuitPlan` is the ONE planner of Biscuit the miters** (spec §8; the spline planner's steps 1–3 and 5–8 FACTORED, never
      copied: `findCorners`, `confirmSlots`, `finishSlotPlan`; every refusal before `edit()`, ONE undo entry, the output ASSERTED against
      `biscuitJoints`, one pair per slot). Closed-form numbers, never a search over the decider: ONE size per action, the largest of #20, #10, #0
      that fits EVERY corner (BI-R10); across, the slot is centred or SLIDES toward the side that loosens the binding wall, rounded as a DISTANCE
      FROM THE EDGE IT SLIDES TOWARD to the nearest grid step that keeps BOTH the wall and the mouth a wall inside the face's edge, else the
      step the other way, else that size does not fit (BI-R9, R13, R14: one fence setting per corner, mirror-stable); the count is
      `round(run / 4")`, 1 to 8, reduced until the PLANNED gap `run/N − long` is at least 1/4" (6 mm) (BI-R11); each slot rounded once from a
      reference both sides share (D8, narrowed, the user's ruling 2026-11-22, replacing "in part `a`'s stored frame", which made a part's grid
      station depend on whether it was side `a`, code review M2): on a FRAME corner its distance from the LONG POINT (as Spline and Dowel the
      miters; the bench text reads from it), on a CASE corner each inset from its NEARER run end (`symmetricRound`), a lone middle slot exactly
      centred. Key the miters keeps KM-R6 (part `a`'s stored frame): measured, it never disagreed. The plan adds the hardware type `#<size> biscuits` (pack 100, no price, marked) in the SAME `edit()` when no
      type is marked with the size (inv 55). Refusals both ways: an end with slots, kerfs, an entering bore or biscuit slots is refused by
      Biscuit the miters, and Spline, Key and Dowel the miters refuse an end with biscuit slots with the biscuit words (`biscuitText.ts`, the
      ONE home of the words, inv 19). Every other reader sees a biscuit slot as it sees a slot: joinery, Repair and a joined Refine leave the part's
      size and place alone and keep pockets off the slot's JUDGED lens (fu 970; their refusal is deleted; the left-alone word is
      `biscuit slots` when every miter slot on the part is a biscuit slot, `spline slots` if any is not), Refine keeps the part whole, Stretch refuses a spanning part, a resize
      or angle edit keeps the slot with a caused fault KEPT and noted, and the cut list's slot line, Properties' read-only row (which names
      its end, BI-R15), the Plans key (`'biscuit'` beside `'slot'`; a PAIRED slot keys as its joint, `Biscuited miter, N #S biscuits`, doubled `2 rows of N #S biscuits each` only for two equal rows, `printedRows`; `biscuitJointKeyText`, fu 837/865 closed), the diagram's note and the design checks (`slot-fault`) name it a biscuit
      slot; the row and the note print the slot's place on its miter face, every distance to its CENTRE, along the face's slope from the
      LONG POINT and the other way from a named stock side (copy review fu 831, superseding BI-R16's fence wording: `miterSlots.ts`
      `biscuitPlace`, numbers only, over `miterFacePoint`, the dowels' one long-point reading, fu 824 D), and the cut list's line a SLID
      group's across setting (`centres <d> from …`; the cut list groups by it exactly), a slot centred across printing no across setting. Versioning 41→42 (`docs/versioning.md`): a 41 build would drop `biscuit`, keep the slot as a flat-floored stopped slot, and read
      two matched slots as a phantom spline (a spline blank per biscuit in the cut list and Buying), and would drop the hardware type's marker.
    - Residue: follow-ups 831–846 (831 the copy review, closed 2026-11-05). The BI-R1–R17 block in the spec was APPROVED by the user 2026-11-05 (fu 844 closed by its fix wave).
    - Residue and the next chunks (dowelled miters, biscuits, a glue clearance, re-plan, through into a profile): follow-ups 680
      (redefined), 769–800 (767 and 770 closed 2026-11-04). Keyed miters (fu 768) are inv 69.

    - **Spline again, Remove splines and Across (fu 771, 772, R3; 2026-12-10, no schema change; spec
      `2026-12-10-sloyd-cam-support-again-actions-design.md` §3–§5):** `miterAgain.ts` `splineAgainPlan` is the ONE spline re-planner
      (`splinePlan` over a trial document with the selected corners' spline slots stripped per storage group, restricted by its scope;
      on Auto it keeps each corner's kerf, depth, count and an off-centre case slot's across place;
      `assertCovers`), `removeSplinesPlan` the ONE remover (every non-biscuit slot on the selected parts plus each one's `splineJoints`
      partner); both refuse linked storage outside the selection (C9) before any mutation; ONE undo entry. **Across** is a planner
      input, never a new stored field: the distance from a CASE miter's inside face to the slot, the same physical face on both parts,
      written through `worldSlot0` as `insetFrom`/`inset` (inv 44); Auto is centred, byte for byte as before; a FRAME corner (no inside
      face across it) refuses a typed Across; the Auto depth's wall rule is judged per side at the slot's actual place.
    - **As now: Spline again converts a corner's KIND and MATERIAL only on an explicit choice (fu 792, 793; follow-ups 2026-12-10h, no
      schema change; spec `2026-12-10-sloyd-again-edits-and-dowels-design.md` §A).** `SplineAgainFields.through` is `boolean | null` and
      `material` is `string | null | KEEP` (`miterAgain.ts` `KEEP`, a unique symbol, distinct from `null` = Same as the part and from any
      id). `through: null` (`As now`) keeps each corner's kind; a boolean CONVERTS every re-planned corner to it — stopped → through writes
      ONE through slot (no run stored, the PROHIBITION above), through → stopped takes the Count field, Auto being 1 (Spline the miters'
      default; no Auto count rule for splines). `material: KEEP` keeps each corner's own (on both halves or neither); `null` writes none
      (a picked wood is taken off); an id writes it on both halves. C3 holds because a conversion re-plans BOTH halves. The panel: the
      Slots and Material selects' first option, `As now` (`SPLINE_AS_NOW`, value `KEEP_VALUE`), shown ONLY while Again is offered (a
      selected part holds a spline slot) and the default then; the draft resets to Stopped / Same as the part when Again stops being
      offered, and RETURNS to `As now` when Again is offered again (a Remove then Undo keeps the kind and wood; the panel stays mounted; both
      adjusted during render, as the stale-material reset, which resets to `As now` while offered). Spline the miters reads
      `As now` as its old defaults (Stopped, Same as the part). Count and the stops stay shown unless Slots is Through.
      Again's success note is `splinedThroughNote` when Slots is Through, `splinedNote` otherwise (found in the browser check, 2026-12-10).
    - **Biscuit again and Remove biscuits (Biscuit again round, fu 836/852; spec `2026-11-10-sloyd-biscuit-again-design.md`, no schema change):**
      `biscuits.ts` `biscuitAgainPlan` (miters) and `buttAgainPlan` (joints) are the ONE re-planners (the fresh planners over a trial document
      with the old slots of the biscuited joints removed, restricted by `PlanScope`; Size Auto keeps each joint's size), and
      `removeBiscuitsPlan` the ONE remover (the selected parts' biscuit slots of the panel's kind plus each one's partner from
      `biscuitJoints`, written through the kind's ONE writer, the marked types KEPT; `removableBiscuitCount` is its count over the SAME walk,
      `removeDrop`, with nothing written, for the panels' number, read only while a selected part holds a slot of the kind, so a drag
      never builds the Remove plan per frame). Store: `biscuitMitersAgain`, `biscuitButtsAgain`,
      `removeBiscuits`, each decided before `edit()`, ONE `edit()`, `judgeHeld()` after, silent no-ops while exploded or gesturing.
      **A slot list shared with a world part that is not selected refuses the whole action (C9, `sharedOutsideSelection`, `biscuitAgainLinked`).**
    - **Doubled rows (doubled biscuits, fu 833; no schema change).** A thick miter takes TWO rows of biscuit slots across the shared miter
      face, Rows `Auto` (default), `1` or `2`: Auto doubles when the stock across the joint is at least 1 1/2" (38 mm) on both sides and two
      rows fit, per corner. **Doubled rows are symmetric (one fence setting `c` from each across edge of the shared span, centres at `q0 + c`
      and `q1 − c`, `c` ON THE GRID: the grid step inside the interval of values that keep every constraint, nearest `w/3`, the lower on a
      tie), share one run, one set of stations and one size (the joint's two stops are the larger of the two rows' at each end; the Count is
      per row, `2N` per joint), keep a web of at least `WEB` (1/8", 3 mm) between the kerfs, and are confirmed slot by slot by the ONE decider
      (`miterSlotFaults`, on the part with every new slot on it); the single row is byte for byte as before** (typed Rows 1 is exactly the
      old planner; a doubled miter does not slide, `c` moving inward is its only adjustment). When two rows do not fit a corner, Rows 2
      refuses the whole action naming the corner; never a silent fall back to one row. **THREE rows (fu 864, biscuits only, NO schema change;
      spec `2026-12-22-sloyd-three-biscuit-rows-design.md`) are typed, never Auto's:** the doubled rows, `c` nearest `w/4`, and a third down the
      EXACT middle (as a single row is), a web on each side of it; every other rule is the doubled rows', here and in inv 70. Its lines say `centred across` (`amid`), a single row's still nothing. A reader that prints
      or keeps three asks for it (`printedRows`, `rowsKept`, `rowsNote` with `most` 3); splines, loose tenons and Dominos do not. The helpers are `biscuitRows.ts` (`rowDistance`,
      `webBound`, `rowsNeed`, `rowsKept`) and, in the miter planner, `acrossBand`, `acrossY0` and `stockAcross`. The recogniser is unchanged
      (each row pairs with its own partner row); `finishSlotPlan` now asserts that every planned slot is paired with ITS planned
      partner, not only the pair count, matching a recognised pair to the planned slots by WORLD MOUTH CENTRE (`slotMouthCentres`, taken
      before a group rewrites slots into canonical order), never by id or list position. The check covers Spline the miters and Biscuit
      the miters (both through `finishSlotPlan`) and Biscuit the joints (`buttBiscuitPlan`'s own assertion, the same rule within `TOUCH`);
      NOT Key the miters: `keyPlan` has its own assertion, which still counts pairs only (fu 868). Biscuit again with Rows Auto keeps each
      corner's rows (`PlanScope.rowsFor`: two when the old slots stand at two or more distinct across places, read from side 0's old slots,
      or side 1's when side 0's end holds none, as Biscuit the joints again does); a typed Rows wins. On Rows Auto a typed Count must fit
      the two rows' run too: when their stops leave no room for it, the corner takes ONE row at the same size (the butt planner's rule). The success note names
      the size (fu 861). Residue: follow-ups 863-867.
    - **A double spline (fu 798, spec `2026-12-22-sloyd-double-splines-design.md`).** `SplineFields.rows` 2 plans two rows across the miter face, stopped or through
      (then TWO through slots at one end, each pairing its own); absent, null or 1 is byte for byte the single row. `rowPlaces` (`splines.ts`) lays them, over
      `biscuitRows.ts`' `rowDistance`: each the same distance from its own edge of the shared face, on the grid, wall and web as near equal as it allows AMONG the places
      that leave both rows 3/16" (5 mm) of depth (`depthLimit`); with none, an Auto depth refuses (`splineRowsTooThin`) and a typed one is the decider's. One kerf, one depth and
      one pair of stops for both rows, the stops clearing cuts and key kerfs in line with EITHER. Never with Across. Nothing about rows is stored: Spline again reads them
      off the slots' places (`rowsKept`), and derives a CASE corner's depth again when the number of rows changes (a frame corner keeps it).

69. **A miter key kerf is a STORED feature of a part's mitered end (schema 41: `Board.miterKeys?`); `miterKeys.ts` is its ONE home (the
    field table, the canonical order, the mirrors, the corner's edge and the prism, `keyPrism` the ONE reader of a kerf's geometry),
    `miterKeyFaults.ts` `miterKeyFaults` its ONE fault decider (CONSERVATIVE, plain containment at `HOLE_EPS`, NO zero-skin rule),
    `keyedMiters.ts` `keyJoints` the ONE recogniser of the KEY JOINT — the FIFTH exception to "holes are ignored" (inv 38) and the
    fifth kind of `partners` entry (inv 39 (d)) — and `keyPlan` the ONE planner** (fu 768; spec `2026-11-04-sloyd-keyed-miters-design.md`
    and its *Amended (build)* block KM-R1–R11). Inv 68's sibling, built from its parts (`slotMiter`, `slotFace`, the candidate test, the
    hulls, the spline material, the halves drawn as wood). **A key-free project is byte for byte as before: no `miterKeys` key on any
    part — never `[]`, never `undefined` — and every reader takes its old path** (each new term gated on `hasMiterKeys`, the slot
    decider's kerf term included). **Every reader is correct or refuses**, before any mutation. **Support is never granted by
    proximity:** two kerfs that only roughly line up are not a joint. **The KEY is DERIVED, never stored, never a part:** drawn as wood
    per half, listed rounded UP, weighed at its material only when one is stored.
    - **The stored kerf** (`MiterKey`: `id`, `end`, `line`, `from`, `at`, `kerf`, `depth`, `material?`): a slab sawn square into the
      outside corner of the miter at `end` (that end's ONE usable end miter, `slotMiter`'s rule), square to the corner's EDGE. The edge
      is where the miter face meets the part's OUTSIDE face at the LONG POINT (the side of the miter's slope dimension where the miter
      removes no wood); it runs along `line`: `thickness` on a frame miter, `width` on a case miter (`keyEdge(b, end)`: the edge point
      `p0`, the unit directions `l` along the edge, `e` in the miter face square to it, `w` in the outside face into the part, the face
      run `R` along `e`, the edge length `L`). A kerf whose `line` disagrees with its miter has no frame (`no-miter`). `at` runs from the
      `from` side of `line` to the kerf's near face, `kerf` is its width along `line`, `depth` how far in from the edge, measured ON the
      miter face square to the edge: every number is measured on the face or the edge, so a kerf means the same thing at any miter angle.
      `MITER_KEY_FIELDS` (every field but `id`, `satisfies`; inv 40), exact (`miterKeyValues`), `material` compared by name when present.
    - **The prism** (`keyPrism(b, k)`, part-local, closed form, six vertices, convex): the triangle P, Q = P + depth·e (on the miter face)
      and S = P + (depth / cos θ)·w (on the outside face), θ the wedge of wood at the long point between e and w, swept along `line` over
      `[a0, a0 + kerf]` (`a0 = at` from `min`, else `b[line] − at − kerf`); its bottom is square to e (the blade saws along the corner's
      bisector, which lies in the miter face). `keyHull` (hand-built with S − Q: `hullOf` would drop the bottom normal), `keyPlanes`
      (`sectionCaps`' half-spaces: the two stock-lying walls pushed by `PRISM_EPS`, or `push`; the bottom exact), `keyVolume`
      (`½·depth²·tan θ·kerf`; 0 with no prism) — KM-R3.
    - **ONE canonical order:** by `end` (`min` first) then `at`, stable (`canonical`, private to `miterKeys.ts`). Every path that
      writes a list keeps it: the loader, the planner (`applyKeys`, `storedKeys`) and Remove write through `withMiterKeys`, which sorts
      and REMOVES the key on an empty list (SM-R12's rule for slots); the mirror (`mirrorMiterKeys`, hence `lowerMiterKeys`) re-sorts
      through `canonical` directly; every copy (Duplicate, a new Shape, the tree's and the write-back's copies) maps a stored list kerf
      by kerf (`copyMiterKey`; Duplicate spreads it with a fresh id), so it stays canonical, order kept. **`from: 'min'` is the PLANNER's guarantee only** (C13: `worldKey0` picks the world flag so the STORED kerf
      lands on `min`); the loader keeps a file's `from: 'max'` as stored (a legal kerf, judged and drawn as any other). **Mirrors
      are flag flips** (inv 44; `mirrorMiterKey(s)`, `lowerMiterKeys` the write-back's exact inverse; `chiralPart` tests): along `length`
      flip `end`, along `line` flip `from`, along the third dimension nothing (the miter's own flags flip and the long point follows them).
    - **`miterKeyFaults(b, k, bandTypes?)`**, in order: `size` (`kerf` or `depth` not positive, `at` negative, or a non-finite number; a
      non-finite number stops here); `no-miter` (no usable miter at `end`, or `line` not its edge's dimension; stops: there is no prism);
      `off-face` (the run outside `[0, b[line]]`, tangent allowed, or `depth ≥ R` within `HOLE_EPS`, or a miter-face vertex on any OTHER
      angle cut's removed side); `breaks-out` (any of the six vertices outside the stock box, or on any angle cut's removed side, the end's
      own miter INCLUDED); `meets` (the hull meets a bore piece's `boreHull`, a mortise piece's hull, a miter slot's hull or another
      kerf's, touching included; or the prism's box touches a rectangular cut region, a dovetail or finger zone, a round or rect tenon's
      zone, a curve or profile (`featureTouchesBox`, closed, fu 780; since fu 804 on the kerf's bottom only, below) or a band (`bandsMeetSide`, the slot decider's rule; since butt biscuits all three slot deciders compose `meets` through ONE
      `miterSlotFaults.ts` `slotMeets`)). **Every plane is tested at
      `HOLE_EPS`. There is NO zero-skin rule for a kerf (C11):** a kerf is sawn in from the outside, so P lies ON two box faces (the outside
      face and the length end face, since `depthAt` is 0 at the long point) and S ON the outside face by construction — that is the kerf's
      own shape, not an exemption from a slot rule — and the slot decider's zero-skin clauses (`floorBreaksBox`) are never called; plain
      containment at `HOLE_EPS` is exact for a triangle sawn from outside (made strict, the planner's own kerfs fault: their edge vertices
      lie on the end face only to rounding). **An EASED corner (fu 804, eased keys spec):** the key is glued in and eased with the corner, so
      a curve or a profile may take the corner's edge and any wood above the kerf's BOTTOM; it is judged on `bottomBoxes` (Q to S over
      the run in 16 boxes, closed), never on the prism's box, through `slotMeets`' `bottom`, which ONLY `miterKeyFaults` passes: a slot
      never reads `bottom` (a through one has its own rule at its run's ends, `slotCore`, fu 790; inv 68, 70). An ANGLE CUT there (a corner chamfered through
      Angles, fu 1207 (a)) is held to the same bottom, exactly: its plane keeps the bottom's four corners (`endMiterOf` still finds the miter). CONSERVATIVE: may over-report, never under-report. The decider lives apart from `miterKeys.ts` (it reads mortises, holes and the
      joint zones, which reach `frames.ts`, which imports `miterKeys.ts`: SM-R1's reason). `miterKeyInStock` decides how a kerf is drawn.
    - **Authoring refuses ANY fault; a fault a later edit causes is KEPT and noted:** the checks' `key-fault` (one per kerf and fault kind,
      after the slot faults; `key kerf k of n` on a many-kerf end), the bench line (`miterKeyLine`) and the cut list's kerf line, each
      ` — check: <phrase>`. **The other deciders see kerfs as they see slots:** the store's `slotRefusal` guard also refuses an edit that
      ADDS a kerf fault (`addedMiterKeyFaults`, gated on `hasMiterKeys`), on the same guarded edits; `mortises.ts` and `holeFaults.ts` get
      no kerf term of their own, as they have none for slots (KM-R4). A resize, an angle edit and Level the ends keep the kerfs' numbers;
      a caused fault is KEPT and noted. A band type's thickness edit that ADDS a kerf fault is refused (fu 781, inv 68's rule). A faulted kerf draws clipped to the stock and joins nothing.
      **The slot side sees kerfs (C12):** `miterSlotFaults`' `meets` includes every kerf's hull, gated on `miterKeys` being present (inv
      68); Spline, Biscuit and Key the miters share an end since fu 802 (`keySlots.ts`); Dowel the miters and keys still refuse each other.
    - **Geometry is hole-like** (invs 48, 50): bodies stay kerf-free and convex, so contact, overlap and the footprint do not change.
      **What is left of a kerf in eased wood has ONE home, `keySolids.ts` (fu 804):** the prism inside the part's bodies (`kerfPieces`: the key
      halves; `kerfWood`: the weight), its lines (`kerfLineSet`: each wall's outline, following the easing's facets, the bottom's two edges, and
      what is left of the corner's edge; no line at a facet joint) and its snaps (`kerfSnaps`: the easing's ends, never a corner that is
      gone). Apart from `miterKeys.ts` because it reads bodies; a kerf nothing eases takes the old path. The section still subtracts the
      whole prism (removing air is harmless); depth and the key's blank are measured from the corner before it is eased.
      Lines (`miterKeyLineSet`, inv 16): the triangle at each end of the run and the three edges along `line` (on the edge, and at the bottom
      on the miter face and on the outside face); a faulted kerf's clipped to the stock. Drawings take them through
      `miterKeyDrawingSegments` beside the slots' (`featureTag(id, 'key', …)`; `holeDrawingSegments` unchanged, `drawingIdentity` for
      key-free drawings); in views without hidden lines the edges lying on the outside face draw. Section caps subtract the prism, the void
      with no key fill (inv 51; `capGeometryKey` and BoardMesh's memos append `miterKeySignature`, '' for a key-free part). Snaps: the
      vertices on the outside face and on the edge (drawn wood), never the bottom on the miter face (inside a glued joint).
    - **The joint** (`keyJoints(flat)`, in the WORLD, `splineJoints`' structure): parts `a < b` (world order) are joined through kerf `ka`
      on `a` and `kb` on `b` when (1) both are fault-free; (2) the miter faces coincide: kept normals opposite to 1e-9, planes within
      `TOUCH`; (3) the two kerfs' four MITER-FACE vertices coincide as SETS within `TOUCH`, both ways round (the reverse cover is
      load-bearing, `isSplinePair`'s reason), so the edges, the depths and the runs agree. First match wins, each kerf in at most ONE pair;
      only parts whose `partBounds` come within `TOUCH` are compared. **One pair is a joint** (C3). **A frame-type end may pair with a
      case-type end** (C9: the kerf follows the edge, not the face's u). `partners` gains `a ↔ b`, toward the floor only (inv 39 (d)).
    - **The key** (`keyOf`, per pair): the union of the two triangles, apex on the edge, height `ka.depth` along the bisector, base
      `ka.depth·tan θa + kb.depth·tan θb` (the true union; `2·depth·tan θ` on every joinable corner, KM-R5). Its BLANK is the bounding
      rectangle `base × height`, each **rounded UP** to the grid (1/16", 1 mm; `ceilToGrid`): a key is cut oversize and trimmed flush, so it
      is never short (C6, TS's C9 reasoning; inv 18's "never round what is machined" does not bind a blank), `ka.kerf` thick, in
      `ka.material ?? part a's material`, grain across the joint (KM-R9). The cut list's `Keys` block after Splines: one row per EXACT
      (material, base, height, kerf), `N × <base> × <height> × <kerf>, <material>, cut to a triangle, trim flush` (`ceilToTick` at display
      precision); each keyed part's line `N keys <kerf> wide, <depth> deep, in the miter at the length <end> end` (no part name: a row
      covers several parts, KM-R10), `keyRowSignature` appended to `rowKey` only when the part has one. Buying packs the blanks with
      their material by the piece, a key-only material its own entry, never glued up (`thinPiece`); board-foot and sheet lines
      `<material> — <t> keys`. Weight: inv 63 (`keyFills` through `jointFills`). **Drawn as wood** (viewport only, `keyHalves`): for every
      JOINED pair, each part's kerf prism as one convex piece, board-local, in the part's own group (it explodes, fades, hides and clips
      with its part), in the key's material's flat colour, `FrontSide`, merged into the through-spline halves' map; an unjoined or faulted
      kerf is an empty kerf, lines only. The Plans key: `Miter key <kerf>, <depth> deep`, no fill; a kerf the ONE recogniser PAIRS is keyed as its JOINT instead (slot joint callouts, 2026-11-13: one feature per (part, joint) through `slotJointKeys.ts` `planSlotJoints`, its tags the slots' own, every world copy agreeing or the slot line): `Keyed miter, N keys <kerf>, <depth> deep` (`keyedMiterKeyText`; fu 807 closed).
    - **Key the miters** (`keyCorners`, `keyPlan`, `applyKeys`; the store's `keyMiters`; `panels/KeyMiters.tsx`, below Spline the miters):
      **ONE planner, every refusal before `edit()`, ONE undo entry.** A corner is `cornerCandidates`' (Spline the miters' candidate test)
      WITHOUT its u-parallel refusal, and its two corner EDGES must coincide in the world (each of `b`'s edge ends within `TOUCH` of `a`'s
      edge line, overlapping with positive length: the EDGE RUN `L`); a collinear scarf has no outside corner and refuses (`keyScarf`).
      Refusals, in order: the fields (Count a whole number 1..8; a typed kerf or depth finite and more than zero; a picked material in the
      catalog); the corners (a leaning part, a compound or offset miter, ratios that differ, a scarf, an end in two corners, none at all);
      an end already keyed (a splined or biscuited one refused too, C8, until fu 802: now Auto depth stops the margin, 1/8" or 3 mm, short
      of a slot in line with the kerf, `slotBehindKerf`, and under 1/4" (6 mm) left refuses `keySlotInTheWay`; the margin equals the slot
      stop's allowance, so the two Agains never drift); per corner, `L < 2N·kerf` (C13: gaps of at least one kerf on the spacing planned) and a
      rectangular cut region leaving Auto no depth (`keyCutInTheWay`, KM-R7; a typed depth skips it); every planned kerf confirmed by
      `miterKeyFaults`, the ONE decider (named by kind); one storage target per group (planned values at 1e-9); a corner across a
      definition's boundary (C14 there); the link post-condition; then **the recogniser ASSERTION** (every planned corner a `keyJoints`
      joint with one pair per key, or the planner throws). Values (C4, C5): Count Auto `floor(L / 1.5")` (38 mm), clamped to 1..8; kerf
      Auto 1/8" (3 mm); depth Auto the deepest leaving 1/8" (3 mm) of face beyond the bottom over both parts, capped at 3/4" (19 mm),
      kept clear of every rectangular cut region in closed form (`regionDepth`, SM-R14's rule turned to depth, never a search over the
      decider), rounded DOWN to the grid; key i's near face at `L·(2i + 1)/(2N) − kerf/2`, rounded to the NEAREST grid step ONCE in part
      `a`'s STORED frame (KM-R6: the world frame split mirrored copies on half steps), then mapped into each side's line through world
      points and `fromWorld` (never a hand reflection). `material` on both kerfs of a corner or neither (`Same as the part` stores
      nothing). Written through `writePlanned` (`writeBackParts`, keepWorld; shared with `splinePlan`), so every Definition copy and
      Shape user follows. The success note `Keyed N corners, M keys each`, without `M` when Auto gave the corners different counts
      (`perCorner` null, KM-R8). Exploded or gesturing: nothing done. **Properties' `Miter keys` list is read-only with Remove**
      (`removeMiterKey`; one undo entry; the last removed drops the key). No re-plan in v1 (fu 806).
    - **Every other reader:** load (`validateMiterKeys`: DROPPED, never clamped, when not an object, an unknown `end`/`line`/`from`, a
      non-finite or negative `at` (0 kept), a non-finite or non-positive `kerf`/`depth`; an unknown `material` drops the FIELD and keeps
      the kerf; a faulted well-formed kerf KEPT; re-sorted canonically; ids per inv 33, their own per-board, per-Shape scope); versioning
      40→41 (document-level, no step: a 40 build drops every kerf on load and on save, `docs/versioning.md`); links SHARED, never on a
      shape-mate's patch (inv 45); write-back, a key present as `undefined` REMOVES it (inv 46; a mirrored instance's kerfs lowered through
      `lowerMiterKeys`); Group, Ungroup and Duplicate copy (Duplicate with fresh ids); the mirrored-instance step of the composition.
      **Refusals and keeps:** joinery, Repair and a joined Refine leave a keyed part's size and place alone and keep every pocket off
      its kerfs (`keyPrism`; fu 970, inv 41; `keyRefusal` deleted); an unjoined Refine keeps a
      keyed part exactly and its assembly whole (`keptWhole` gains `hasMiterKeys`, inv 56); Stretch refuses a SPANNING keyed part whole
      (`keyedAcross`, inv 64); Box joint and Dovetail the corners refuse a keyed part (`featureOf` → `'miter keys'`, invs 61, 62); the
      planner refuses a leaning part, and a part leaned later keeps its kerfs (judged in the part frame). The part diagram lists the kerfs
      as HTML notes (inv 19); `materialUses` counts kerf materials (inv 49). Hardware, labels and placed dimensions are unchanged; Generate
      never authors a kerf and its schema is byte for byte the same (fu 322).
    - Residue: follow-ups 801–813 (copy review 801).

    - **Key again and Remove keys (fu 806, R3; 2026-12-10, no schema change):** `miterAgain.ts` `keyAgainPlan` is the ONE key
      re-planner (`keyPlan` over a trial document with the selected corners' kerfs stripped per storage group; on Auto it keeps kerf
      and depth and re-derives the count), `removeKeysPlan` the ONE remover (every kerf on the selected parts plus each one's
      `keyJoints` partner); C9 refusal before any mutation; ONE undo entry. **Material is As now (fu 792, follow-ups 2026-12-10h):**
      `KeyAgainFields.material` is `string | null | KEEP`, as inv 68's Spline again: `KEEP` (the panel's `As now`, `KEY_AS_NOW`, shown only
      while Again is offered and the default then, returning to it when Again is offered again) keeps each corner's own, `null` takes a picked wood off, an id writes it on both halves.
      **A kerf edited in place (fu 810, RULED 2026-12-10 by the user, option (a)):** Key again keeps fu 806's Auto count rule, so a typed
      kerf, depth or material with Count on Auto may come back with a different number of keys; typing the Count too edits in place
      (both halves, count unchanged, the joint still recognised; pinned in `miterAgain.test.ts`).
70. **A face biscuit slot is a STORED feature on one of a part's six stock faces (schema 43: `Board.biscuitSlots?`); `biscuitSlots.ts` is
    its ONE home (the field table, the canonical order, the mirrors, `stockFace` the ONE face frame, the prism, the place), `biscuitSlotFaults.ts`
    `biscuitSlotFaults` its ONE fault decider (CONSERVATIVE, every judged vertex a floor vertex), `miterSlots.ts` `lensOn` the ONE lens core
    under `biscuitLens` (miter) and `faceBiscuitLens` (face), `splines.ts` `biscuitJoints` still THE recogniser (miter and face pairs), and
    `biscuits.ts` `buttBiscuitPlan` the ONE planner of Biscuit the joints** (fu 832; spec `2026-11-06-sloyd-butt-biscuits-design.md` and
    its *Amended (build)* block BB-R1–R29, approved by the user 2026-11-06). Inv 68's biscuit slot, generalised over a face frame and not
    copied: the lens, the joint's rule, the count and the planner's steps are the miter round's. **A face-slot-free project is byte for
    byte as before: no `biscuitSlots` key on any part or Shape — never `[]`, never `undefined` — and every reader takes its old path**
    (every new term gated on `hasBiscuitSlots`; `drawingIdentity`, `leanFreeChecks`, `holesSquare.snapshot.json`, the fault snapshots,
    the cut-list identity pins and every `biscuits*` test from the miter round unchanged; the miter lens readers pinned bit for bit,
    `miterSlots.lensIdentity.test.ts`). **Every reader is correct or refuses**, before any mutation. **Support is never granted by
    proximity.** **PROHIBITION: never pair a face slot with a miter slot or with a slot of another size, and never widen a fault rule to let a face slot pass.**
    - **The stored slot** (`BiscuitSlot`, fields in this order: `id`, `face`, `from`, `along`, `alongFrom`, `station`, `long`,
      `acrossFrom`, `inset`, `short`, `depth`, `biscuit`). `face` is the dimension the mouth's face is square to (`length` an END, `width`
      an EDGE, `thickness` a BROAD face), `from` which of its two faces; `along` the chord's direction (never `face`), `station` from the
      `alongFrom` side to the mouth's near end; `inset` from the `acrossFrom` side of the third dimension (`acrossDim`) to the mouth's
      near side; `long`, `short`, `depth` the stopped miter biscuit slot's numbers, stored in inches in every project (C2); `biscuit`
      REQUIRED. No `through`, no `material`. Hole-like, never in the bodies (inv 48). `BISCUIT_SLOT_FIELDS` (every field but `id`,
      `satisfies`; inv 40), `biscuitSlotValues` / `sameBiscuitSlot` / `copyBiscuitSlot` (built in the declared order).
    - **ONE canonical order, SIZE-INDEPENDENT** (BB-R3): `face` rank, `from`, `along` rank, `alongFrom`, `station`, then the remaining
      fields in declared order, stable. **Every path that writes a list keeps it canonical** (fu 815, as inv 68): the loader, the
      planner, Remove and the end rebase write through `withBiscuitSlots`, which keeps the slot OBJECTS (BB-R4) and REMOVES the key on an
      empty list; the mirror (`mirrorBiscuitSlots`, hence `lowerBiscuitSlots`) re-sorts through `canonical` directly; every copy
      (Duplicate, a new Shape, the tree's and the write-back's copies) maps a stored list slot by slot (`copyBiscuitSlot`), order kept. **Mirrors are flag flips** (inv 44;
      `mirrorBiscuitSlot(s)`, `lowerBiscuitSlots` the write-back's exact inverse; `chiralPart` tests): along `d`, `from` flips when
      `face === d`, `alongFrom` when `along === d`, `acrossFrom` when the third dimension is `d`; a mirror never flips `biscuit`.
    - **The face frame** (`stockFace(b, face, from, along)`, a `SlotFace`): `u` the unit axis of `along`, `v` of the third dimension,
      `n` the INWARD normal (`+` on a `min` face, `−` on a `max` face), `o` the face's corner at `along` 0 and third 0, `U`, `V` the
      part's extents; every component an exact 0 or ±1, built from literals (no `-0`), possibly left-handed (the lens core reads only
      `u` and `n`). The mouth is `mouthOn(f, a0, long, b0, short)` (the ONE stopped-mouth builder, shared with `slotPrism`), `a0`/`b0`
      from the stored side flags; the floor the mouth moved `depth` along `n` (`faceSlotPrism`).
    - **ONE lens core** (`lensOn(f, mouth, long, depth, kind)`, inv 68's lens body moved verbatim): `biscuitLens` (miter) is a thin
      entry point over `slotFace` and the stopped run, `faceBiscuitLens` over `stockFace`; the hull, planes, void and lines likewise
      (`lensHullOf`, `lensPlanesOf`, `lensVoidOf`, `lensLines`; `faceSlotHull`, `faceSlotPlanes`, `faceSlotVoid`, `faceSlotLines`).
      The JUDGED (circumscribed) lens is read by every fault test, the DRAWN (inscribed) lens by everything drawn or cut away: the
      same judged/drawn rule as inv 68's, binding a face slot read through `faceBiscuitLens` over the shared `lensOn` (inv 68's
      PROHIBITION is unchanged and names the miter reader).
    - **The faults** (`biscuitSlotFaults(b, s, bandTypes?)`, in order `size`, `off-face`, `breaks-out`, `meets`; every plane at
      `HOLE_EPS`; every term imported from `miterSlotFaults.ts`, none copied): `size` the miter biscuit slot's clauses exactly
      (`finiteSlot`, `biscuitMisfits`: the biscuit's fit and the minor arc); `off-face` the mouth inside the face rectangle `[0, U] × [0, V]`
      only (BB-R6); `breaks-out` every judged-lens vertex inside the stock box and on no angle cut's removed side, and **EVERY vertex is a
      FLOOR vertex** for `floorBreaksBox` (BI-R5, chord ends included). **The ENTRY face is the slot's MOUTH PLANE** (BB-R5,
      `floorBreaksBox`'s `entry`, passed only by the face decider): on the entry face's dimension only the FAR face counts as zero skin;
      every vertex is still tested for leaving the box on all three dimensions, for zero skin on the two in-plane dimensions and at the
      far face. A plain face has no own miter, so no own-miter exemption is reachable. *(BB-R5, an inv 68 PROHIBITION question, APPROVED by
      the user 2026-11-06: the reading is that the mouth plane is where the slot's wood begins, as a miter face is, not an exempted
      vertex.)* **PROHIBITION: `floorBreaksBox`'s `entry` is passed only by `biscuitSlotFaults`, only for the slot's own mouth face; never widen it to a miter, through or kerf caller, or to a second face.** (BB-R28) `meets` through `slotMeets`, the ONE composition of what a slot meets (bores, mortise pieces, miter slots, kerfs, other
      face slots, rectangular cut regions, dovetail, finger and tenon zones, curves and profiles (closed, `featureTouchesBox`, fu 780), bands through `bandsMeetSide` with `own`
      the slot's own end or edge, `null` on a broad face), self-excluded by id. **Miter slots, kerfs and face slots see each other both
      ways** (`slotMeets` serves `miterSlotFaults`, `miterKeyFaults` and `biscuitSlotFaults`), which is sound because miter and face slot
      ids share ONE scope per part (inv 33). **No existing rule is widened.** `biscuitSlotInStock` decides how a slot is drawn.
    - **Authoring refuses ANY fault; a fault a later edit causes is KEPT and noted.** The store's `slotRefusal` refuses an edit that ADDS
      a face slot fault (`addedBiscuitSlotFaults`, gated on `hasBiscuitSlots(after)`, after the miter slots and before the kerfs) with
      `biscuitSlotFaultSentence`'s face words; a resize keeps the numbers; a band type's thickness edit that ADDS a face slot fault
      is refused (fu 781, inv 68's rule). The checks report one `slot-fault` per face slot and fault kind
      (`faceSlotCheckNote`, `k of n` on a many-slot face, fu 779). A faulted slot draws clipped to the stock and joins nothing.
    - **The joint** (`biscuitJoints(flat)`): the miter pairs exactly as before, in the same order, with `kind: 'miter'`; then, only when
      some part has `biscuitSlots`, FACE pairs as separate `BiscuitJoint` entries (BB-R12): two fault-free face slots on two different
      parts, the SAME `biscuit`, opposed world normals, mouths whose four world corners coincide both ways within `TOUCH` (the miter
      matcher's `covered`, one `matchSlots` with separate slot lists, so a pair never mixes kinds), first match wins, each slot once.
      `BiscuitPair = { kind: 'miter' | 'face'; sa; sb; size }`, `sa`/`sb` slot IDS (BB-R11). It holds either part toward the floor
      (inv 39 (d)) and joins inv 38's exceptions; weight unchanged (inv 63).
    - **The count** (inv 55): `hardwareTotals`' `Biscuit joints` line counts the size's pairs of BOTH kinds; `hardwareUsedBy` counts a
      use while any biscuit slot of the size is stored, either kind. Nothing stores a count.
    - **Biscuit the joints** (`buttJoints`, `buttBiscuitPlan`, `applyButtBiscuits`; the store's `biscuitButts`;
      `panels/BiscuitJoints.tsx`, below Biscuit the miters): **ONE planner, every whole-action refusal before `edit()` (a leaning part,
      the link, definition and mirror rules), every per-joint condition SKIPPED and named (the user, 2026-11-06), ONE undo entry, the
      output ASSERTED against `biscuitJoints` (every planned joint a face pair, one pair per slot, by id set).** The miter planners'
      `finishSlotPlan` assertion counts MITER pairs only (`kind` `'miter'` or none), so a face entry never stands in for a corner (BB-R29). Joints from
      `faceContacts` among the selected parts: end ↔ broad face and end ↔ edge (A's whole end in the contact, within `TOUCH`), edge ↔
      edge and edge ↔ broad face (over the overlap; not offered when EITHER part is `THIN_PANEL`, 1/2", or thinner, by role as the
      joinery's `sites.ts`, BB-R25; the end classes are ungated, so an inset back's ends are still offered; approved as is by the user 2026-11-06); end ↔ end (fu 849) when
      EITHER part's whole end is in the contact, that part A, its biscuit stations rounded from the nearer edge (`symmetricRound`), so a like part turned about takes
      the same slots; a splice never stops a selection's other joints (`besideSplices`, both planners: a refusal is re-planned without the splices, each skipped and named),
      and a loose-tenoned one is skipped where a linked part's end would show an open mortise (`openLinkedEnd`); face ↔ face never. Skips read the CONTACT RECTANGLE, one wall deep (C8): already biscuited, shaped, joined, an edging on the
      face; then too thin (a part's extent along the normal under depth plus a wall, or the contact's SHORT side under the slot's
      width plus two walls, BB-R26), too narrow (the run between the stops under the chord), in the way, too short for a typed count; then a PLANNED decider fault (BB-R17). Numbers in closed
      form: `short` 4 mm centred EXACTLY across; Auto size the largest that fits EACH joint (C3); stops the miter planner's (`cutStops`
      with band strips as extra regions, C9; `autoStopNeed` over the judged lens; `Side.plain` exempts no miter); Auto count
      `round(avail / spacing)` over the span between the stops (BB-R18), 6" (150 mm) end joints, 8" (200 mm) edge joints, 1 to 24,
      reduced while the planned gap is under 1/4" (6 mm); stations rounded in part `a`'s stored frame, B written from the same world
      mouth (`worldFaceSlot0`, coincident to 1e-9, BB-R19). The marked type `#<size> biscuits` per size used is made in the SAME `edit()`
      through `uniqueName` (BB-R14). Words: `biscuitText.ts`.
    - **Every other reader:** load (`validateBiscuitSlots`: DROPPED when malformed — not an object, an unknown dimension or side,
      `along === face`, a non-finite or negative `station`/`inset`, a non-positive `long`/`short`/`depth`, a missing or unknown `biscuit`,
      an extra `through` or `material`; a misfit KEPT, faulted `size`; ids in ONE scope with the part's `miterSlots`, inv 33); versioning
      42→43 (`docs/versioning.md`); links SHARED, never on a shape-mate's patch (inv 45); write-back, a key present as `undefined` REMOVES
      it (inv 46); every copy site (Duplicate with fresh ids, Group, Ungroup, Make Unique, `copyDefinition`, `resolveBoard`). Lines (inv
      16): the mouth's rectangle and the drawn arc on each v-wall, no floor lines, through `biscuitSlotDrawingSegments` (tag `biscuit`,
      one Plans key row per size across kinds; a PAIRED face slot keys as its joint, `Biscuit joint, N #S biscuits`, fu 853 closed); section caps subtract `faceSlotVoid` (`capGeometryKey` appends `biscuitSlotSignature`);
      snaps the mouth corners and centre; the diagram's HTML note (BB-R9). The cut list: one line per group, `station` out of the key and
      every centre printed (BB-R21), the row key exact. Properties: a read-only `Biscuit slots` list with Remove (`faceBiscuitNote`,
      `faceSlotPlace`, BB-R20). Joinery, Repair and a joined Refine leave the part's size and place alone, keep every pocket off its slots' judged lenses and
      never send a contact already biscuited (fu 970, inv 41; `faceSlotRefusal` deleted); Refine keeps the part whole
      (`keptWhole`, `biscuited joints`, inv 56); Stretch refuses a spanning part (`biscuitSlotsAcross`, inv 64); dovetails and box joints
      refuse a slot ON the jointed end (`faceSlotsAtEnd`, BB-R22 narrowed by fu 857; the `JointKind.endRefusal` hook, BB-R23), and
      confirm every face slot on the TRIAL parts before `edit()` (`faceSlotJointRefusal`, BB-R24; invs 61, 62). **`resizeEnd` keeps
      every face slot in its world place** (fu 857: `biscuitSlots.ts` `rebaseBiscuitSlots`, `rebaseMortises`' rule — a `station`
      measured from the moved end along it, or an `inset` measured from it across, shifts by the amount; a slot ON a face of the moved
      dimension is never shifted; written through `withBiscuitSlots`, the stored array kept when nothing moves), so a slot set out from
      a jointed end is rebased, one the joint would cut is refused by the trial check (`meets`), and one a trim cuts off (a half-blind
      lap) by its `size` fault; `growForTenon` refuses a shrink leaving one unstorable (`storableBiscuitSlot`, the loader's `station`,
      `inset` ≥ 0). **Dowel the miters confirms every face slot on its trial parts too** (fu 858: `holeFaults` sees no face slot and
      its store action has no `slotRefusal`), with `faceSlotCutByJoint(…, 'dowel bores', …)`; Spline, Key and Biscuit the miters see face
      slots through their deciders' `slotMeets` (pinned, `dowels.faceBiscuits.test.ts`). Weight unchanged; Generate never authors one and its schema is byte for byte the same (fu 322).
    - Residue: follow-ups 847–859 (847 the copy review; 857 and 858 closed 2026-11-09).
    - **Biscuit again and Remove biscuits** (Biscuit again round): the face-slot kind of inv 68's clause above: `buttAgainPlan` re-plans the biscuited joints (a joint the re-plan skips keeps its old slots, by a fixed point; the note names it), `removeBiscuitsPlan(…, 'face')` removes a selected part's face slots and each one's partner; the same shared-storage refusal (C9); the panel `BiscuitJoints` shows both buttons only while a selected part holds a face slot.
    - **Doubled rows (doubled biscuits, fu 851; no schema change).** A thick butt, edge or T joint (the contact's short side at least
      1 1/2", 38 mm, on both sides) takes two rows of face slots, Rows `Auto`, `1` or `2`, by the same rule as inv 68's clause above:
      **doubled rows are symmetric (one fence setting `c` from each across edge of the contact, on the grid), share one run, one set of
      stations and one size, keep a web of at least `WEB` between them, and are confirmed slot by slot by the ONE decider
      (`biscuitSlotFaults`, in `buttBiscuitPlan`'s skip-and-retry loop); the single row, centred exactly, is byte for byte as before.** Rows
      are labelled by WORLD position (`row`), so a mirrored or opposed frame pairs each row with its own partner. A joint where two rows do
      not fit is SKIPPED and named on Rows 2 (never a silent single row); Auto with Size Auto never takes a smaller size just to double
      (`buttPickSmall`: the FF/H9 tail names only the sizes that fit, and is never offered on a typed Rows 2 or 3). Three rows: inv 68. `buttBiscuitPlan`'s assertion
      checks each planned slot against ITS planned partner (C9), by world mouth centre within `TOUCH`, never by id. Biscuit again keeps a joint's rows (a doubled glue-up thinned until row 2
      lies outside the contact is re-planned as one row; the stale faulted slot stays, see fu 866). Residue: follow-ups 863-867.

71. **A loose tenon is two ordinary blind MORTISES (inv 67) on two parts, mouths coinciding across a contact; nothing about it is
    stored but them (no schema change at fu 674; the Domino clause below adds `Mortise.domino`, schema 45). `looseTenons.ts` is its ONE home of recognition and derivation —
    `looseTenonJoints` THE recogniser (after `mortiseJoints`; one joint per mortise), `hasLooseCandidates` THE gate, `looseTenonOf` THE
    derived tenon, `looseFills` its weight fills, `looseLockedMortises` the paired-mortise lock — and
    `looseTenonPlan.ts` `looseTenonPlan` the ONE planner of Loose tenon the joints** (fu 674; spec
    `2026-11-30-sloyd-loose-tenons-design.md` and its *Amended (build)* block LT-R1–LT-R16). The planner has its own module (LT-R3,
    Ruling 6) so the recogniser stays a light leaf that `designCheck.ts`, `cutlist.ts` and `weight.ts` import without the planners'
    graph; every string is `looseTenonText.ts`' (copy draft). **A loose-free project is byte for byte as before in every reader**
    (checks, cut list, weight, Buying, drawings): every new path is gated on `hasLooseCandidates` (two DIFFERENT parts each carry a
    blind, step-free mortise; it reads no fault and no geometry), and without a recognised pair nothing is added — no `looseTenons`
    key on the cut list (never `[]`, never `undefined`), no fill, no `partners` entry. **Support is never granted by proximity.**
    **PROHIBITION: never pair a mortise that seats a cut tenon, never pair by proximity, and never widen `mortiseFaults` to let a planned mortise pass.**
    - **The recogniser** (`looseTenonJoints(flat)`, in the WORLD, every point through `toWorld`, the lean and a mirrored instance
      composed, directions as differences of mapped points). Candidates: mortises that are BLIND, step-free, fault-free
      (`mortiseFaults(b, m, flat.bandTypes)` empty) and NOT taken by a seated cut tenon — `mortiseJoints` claims FIRST (C4), and runs
      only when some part has a built rect tenon (as the design check gates it). Two candidates on two different parts pair when, in
      order: (1) their axes are ANTIPARALLEL (1e-9: each runs into its own part, away from the other); (2) their section edges are
      parallel and sizes equal (1e-9) in EITHER pairing (long ↔ long, or the turned pairing), as `seatedInMortise`'s condition 3;
      (3) their mouths' four world corners coincide BOTH WAYS within `TOUCH` (the reverse cover is load-bearing, as for slots); (4) each
      `depth > c` (`c = mortiseClearance(units)`, 1/16", 2 mm; its home is `mortises.ts` since this round, LT-R2). Parts in world order
      (`a < b`), `a`'s mortises in stored order against `b`'s; the first match wins and each mortise is used once, keyed by part index
      AND id (ids repeat across copies). A through, stepped, faulted or claimed mortise is never a loose half.
    - **The tenon is DERIVED, never stored** (`looseTenonOf`, UNROUNDED): thickness `T = min(ma.long, ma.short)` and width
      `W = max(…)` (LT-R1, Ruling 4: either pairing stores the same rectangle), length `L = ma.depth + mb.depth − 2c`, the material
      a pick both halves store alike, else part A's (the joint's lower world index, C6; the picked-material clause below), grain along
      `L`. No hardware (C3).
    - **The checks** (invs 38, 39 (d)): a recognised pair joins its two parts in `partners` (the SEVENTH kind, both ways, only toward
      the floor, no coverage threshold) and does nothing else; overlap, contact, the footprint and `partMass` are unchanged (mortises
      are hole-like; the tenon has no body).
    - **Weight** (inv 63): an EQUAL-VOLUME swap, `jointFills`' third term (`looseFills`): side A adds nothing; side B adds its
      engaged volume `T × W × (depth − c)` (a Domino pair's `T × W × l/2`, the table's, whatever the units: Dominos DA-R9) at A's material ONLY when B's material differs. A same-material project weighs as before.
      With a picked tenon material (fu 900) each side fills when the tenon's material differs from its own (inv 63).
    - **The cut list and Buying** (inv 18): a `Loose tenons` block after `Keys`, present only with a recognised pair; rows grouped by
      (material, BLANK length, `W`, `T`) — the blank `L` rounded UP to the grid (`ceilToGrid`, `keyOf`'s rule, never short), `W` and
      `T` exact — so two tenons with one blank are ONE row, never two identical lines (LT-R4, Ruling 7); numbered on in the one series
      after the Keys rows; every Definition copy and hidden part counts (inv 43). Pieces are plain `Board`s (`#loose:<row>.<k>`,
      `isLooseTenonPiece`, length rounded UP again to the display tick), packed by Buying as key pieces are (`thinPiece`: never glued
      up, a row's note said once; board-foot and sheet materials list them on their own `looseTenonStockLabel` line after the keys').
    - **Loose tenon the joints** (`looseTenonPlan(doc, ids, fields)`, pure; `applyLooseTenons`; the store's `looseTenonButts`;
      `panels/LooseTenons.tsx` below Biscuit the joints, two or more parts, inside `EditLock`). **ONE planner, every whole-action
      refusal before `edit()`, every per-joint condition SKIPPED and named, ONE undo entry, the output ASSERTED against
      `looseTenonJoints`.** The joints are `biscuits.ts` `buttJoints`, unchanged, and its contact test `faceBlocked` is imported, not
      copied (LT-R5). Whole-action refusals: a Count outside 1..24 (`LOOSE_COUNT`), no offered joint (`LOOSE_NO_JOINT`), a leaning part
      in a loose-tenon sentence (`looseLeaning`, LT-R6, Ruling 9: `buttJoints`' only refusal, re-said; any OTHER refusal from it throws,
      fu 908), and the link and definition rules (`oneTargetPerGroup`, `outsideDefinition`, `linkSplit`, in loose-tenon words; there is
      no mirror refusal: a mirrored part is written in its canonical stored form, `storedMortiseForm`).
      Per joint, in order: already loose-tenoned (judged BEFORE `faceBlocked`, which would call its mortises `already joined`);
      `faceBlocked` on either side; too thin; too shallow; a cut no stop clears (`looseInTheWay`); too short; then over every live joint
      together the corner rule (would meet), and every planned mortise confirmed by `mortiseFaults` with every live new mortise on its
      part, plus every existing miter slot, key kerf, face biscuit slot, rect tenon and round tenon on the TRIAL part re-confirmed by
      its OWN decider (C11) — an ADDED fault skips the joint, named by feature AND kind (LT-R7, Ruling 11), until none faults.
      Exploded or gesturing: a silent no-op (inv 47); a stale id: null; every joint skipped: the note, no `edit()`, no undo entry.
    - **The numbers are closed form, never a search over the decider** (spec §7.2; measured, plan Amended (build)): Thickness Auto the
      largest of `1/4, 5/16, 3/8, 1/2"` (`5, 6, 8, 10` mm) not over a third of the across, else the smallest whose `1/8"` (3 mm) walls
      fit; centred EXACTLY across. Half-depth `h = min(1", extent − wall − c)` (25 mm) per side, floored to the grid, skip under `3/8"`
      (9 mm); stored `depth = h + c`. Count Auto `round(run / spacing)`, 1..24, `6"`/`150 mm` end joints, `8"`/`200 mm` edge joints.
      Width Auto `min(2", (usable − (N−1)·g)/N)` (50 mm), `g` `1/4"` (6 mm), floored; usable = run less each end's stop (`cutStops`
      and `autoStopNeed` over the mortise prism, band strips as BB's, plus a `1/4"` (6 mm) margin, ceiled); skip when `W < 2T` or the row
      does not fit. Stations by **inv 68's rounding rule** (`symmetricRound`: each from its nearer run end, a lone middle exact) in A's
      STORED frame; B's mortise is written from the SAME world distance, so the mouths coincide; a mirrored part stores canonical flags
      (`worldMortise0`, `storedMortiseForm` through `mirrorMortise`, inv 44).
    - **The corner rule** (C9): two planned mortises on one part that meet ONLY each other and are SQUARE (axes perpendicular) are
      each shortened on that part to clear the other's ORIGINAL prism by `TOUCH` (floored to the grid; the partner side keeps its
      depth). **HEAD-ON** (fu 907, spec `2026-12-01-sloyd-head-on-mortises-design.md`): two meeting from opposite faces of a post
      (axes exactly opposed, mouths facing, `D` apart) are BOTH shortened evenly to `floorGrid((D − 2c − TOUCH) / 2)` (their `h0` are
      equal: one part, one axis), through the same `short` map and checks. **A Domino is never shortened:** with ONE Domino in a head-on
      pair the shop-made side takes the rest, `floorGrid(D − 2c − TOUCH − h_Domino)` (fu 923), and under `3/8"` the later joint is
      skipped in Domino words; two Dominos skip the later joint. **An EXISTING mortise is fixed** (fu 922, spec
      `2026-12-02-sloyd-head-on-existing-domino-design.md`; fu 940, several): a planned shop-made mortise that meets one or more existing
      mortises, each blind, untilted and head-on or square, and nothing else, is shortened alone to clear EVERY one (the least of the
      clearances below; fu 940, spec `2026-12-04-sloyd-loose-mix-linked-design.md`: before it, exactly one, so a turn-0 linked leg's two
      stored width-face mortises skipped a side rail; unlinked legs carrying two such mortises now join too, pinned; Add apron's trials too, so on linked shop-made tables a side apron now
      plans at Auto, its end mortises deeper, the user's ruling on final review I1, pinned). Each is cleared to `min(h0, floorGrid(D − existing depth − c − TOUCH))`, or SQUARE
      to it (axes perpendicular, fu 674's apron round, Ruling T1-a: a second apron at a corner leg) to `min(h0, floorGrid(near − c −
      TOUCH))`, `near` the least distance along its own axis from its mouth to the existing prism's corners (a planned square corner's
      measure), only when that leaves `3/8"` (else step 8 judges it); the existing mortise never changes (Loose tenon again on one joint
      of a pair, or the second joint added later). Under `3/8"` (9 mm), still meeting, or neither square nor head-on (oblique, or parallel) SKIPS the later
      joint in world order (`looseWouldMeet`), unless a SHOP-MADE square or head-on corner is staggered first (fu 947, 949, 950, below). After any skip the rule re-runs
      from the UNSHORTENED depths, so a corner whose partner went keeps its full depth.
      **A later Domino is STAGGERED** (fu 932 M3, spec `2026-12-02-sloyd-domino-corner-stagger-design.md`): where a Domino would make
      the rule skip the LATER joint and that joint is a Domino joint, (a) against a planned joint (square or head-on) or (b) against the
      part's STORED blind, untilted mortises (nothing else met), every mortise of the later joint, on both its parts and every station
      and row, moves along its run by ONE shift `s`, so its mouths still coincide: closed form, never a search over `mortiseFaults` —
      each PIECE of each other mortise on the part (`mortisePieceCorners`: the main prism and a usable step, the pieces `meets` judges;
      final review I1) whose section across the run overlaps an entry's (grown by `TOUCH`) forbids an open interval of
      `s`; the candidates are 0 and each interval's ends rounded OUTWARD to the grid; every station stays inside the usable run (its
      stops kept); the least `|s|` wins, a tie going UP the world when the run has a vertical component, else toward side A's run
      start in its STORED frame (the other end when A is mirrored along the run). The pass then re-runs with the shift (a joint is staggered once; skipped if it meets again), and step 8 and the
      assertion confirm. The earlier joint and every stored mortise never move; a Domino is never shortened. No stagger fits:
      `dominoNoRoomToStagger` (`dominoNoRoomPastStored` for an unpaired stored mortise). A SHOP-MADE later joint is staggered only under fu 947's gates (below),
      else it takes fu 922/923's paths. **No stagger on a part whose storage another world part shares** (a Shape's users, a definition's copies,
      and `opts.noStagger`, which Add apron passes for the Shape-user legs it plans standing alone): every corner of a four-corner loop
      would have to stagger the SAME face, which "later only" cannot give (the user's ruling 2026-12-02); such a corner skips in
      `dominoLinkedMeet` words (`dominoLinkedMeetStored`). The gate is the part where they MEET (the leg): a linked or copied APRON may
      be staggered, and step 9 (`oneTargetPerGroup`) keeps its group agreeing or refuses (Claude's call on final review M2: measured
      benign over 192 orders). Every skip clears the shifts with the depths (the rule re-runs from UNSHIFTED stations too). Planned
      together, or one apron at a time IN WORLD ORDER, a four-apron Domino table cuts the same mortises (pinned); in another order the
      apron added later is the one moved.
      **A later SINGLE-ROW or TYPED-2 SHOP-MADE joint at a SQUARE or HEAD-ON corner is staggered or narrowed too** (fu 947, spec
      `2026-12-04-sloyd-shop-made-corner-stagger-design.md`; widened to single rows by fu 949 and to head-on pairs by fu 950, spec
      `2026-12-06-sloyd-single-row-corner-tiers-design.md`; no schema): `shopStagger` is the ONE gate, tried only where today's path
      would skip the later joint (the pairs judgement in step 7; and clause (b), where fu 922/940's shortening past a STORED mortise
      falls under `hMin`). **Rule A** (the user's ruling 2026-12-06): every layout that joins every joint today plans byte for byte as
      before; a corner that today joins by shortening is never re-planned to a full-depth stagger. Gates: **gate 1** (fu 949) the LATER
      joint not Auto-DOUBLED in this pass (`autoDoubled`, per pass `planOnce`: typed Rows 2, typed Rows 1, Auto planned as one row and
      Auto retried single by C10 all pass; a doubled attempt keeps today's skip, so C10 retries it single exactly as before and only
      that retry may be staggered: tiering the doubled attempt would replace a single row that joins today); **gate 1b** (fu 949), for
      a later joint NOT typed 2 only (typed 2 byte for byte as before), C10 retries no joint because of this skip: `c10RetryJoints` is
      the ONE retry set (the EARLIER joint when it is Auto-doubled, then every Auto-doubled live joint with an entry on a Shape target
      the later joint touches, fu 938 I1), read by the step 7–8 loop's retry pushes and by `c10Retries` (the builder check measured 42
      plumb tables, a thick front apron doubled on Auto and thin sides, that join 8 of 8 today by C10's retry and that the tiers
      re-planned without it; its Shape half has no separating fixture, fu 963); **gate 2** (fu 950) the pair SQUARE or HEAD-ON
      (`squareOrHeadOn`, the ONE test: `|dot| < 1e-9` or `dot ≤ −1 + 1e-9`; any Rows, typed 2 included); no Domino on either planned
      entry and, for clause (b), EVERY stored mortise hit square or head-on to the entry (`squareOrHeadOn`) and none a Domino; the part where they meet not `unstaggered` (a Shape's users and a definition's copies are never
      staggered, fu 951); no re-used entry in the LATER joint (the earlier one's are not judged); the joint not already shifted, narrowed or
      face-offset (`fixedShift`, fu 936; since fu 951 a face-offset SHOP-MADE joint too, so it takes no tier 1 on its unshared side,
      as a Domino) this settle. **Tier 1:** the Domino stagger's closed form (`staggerOf`) at the joint's own width, judged at
      UNSHORTENED depths. Else, Auto width only: **tier 2** narrows the later joint alone, **tier 3** narrows both joints of the corner to ONE width
      (the earlier planned now, Auto width, the two Auto widths an EVEN number of grid steps apart); each candidate steps down by two grid
      steps (station centres kept, so starts stay on the grid) to a floor of 2T and keeps the first width at which the stagger is non-zero; the
      LARGER smaller-width wins, a tie going to tier 2 (unpinned: no fixture produces a tie). Clause (b) has no tier 3 (its earlier is a stored
      mortise, never narrowed). **Neither tier narrows a joint any of whose entries is on a part whose storage another world part shares**
      (`storageShared`, the storage half of `unstaggered`; final review C1): a narrowed mouth on a Shape user leaves its mate's, the union keeps
      both, they meet there and nothing pairs them (measured: joints master made skipped, a rail with 4 of 4 mortises unpaired); such a corner
      has tier 1, then the skip (since fu 951 a Shape user's joint is narrowed instead by its LINKED SET, once, before step 7: below; tiers
      2 and 3 still never narrow it). The winner's `width` and `shift` are set and the pass re-runs. The earlier and every stored mortise never move, and a stored mortise is never narrowed. No fit: the skip, in its own words,
      `looseNoRoomToStagger(other, part, why)` (`looseNoRoomPastStored(part, why)` for clause (b)), `why` the cause (copy review fu 948):
      `'rows'` (narrowing tried), `'width'` (Width typed, nothing narrowed), `{ shared }` (a part sharing its storage, never narrowed;
      since fu 951 it fires only where a linked set's test failed, or on a definition's copy); for a later joint NOT typed 2 (fu 949;
      their remedy is never Rows 1; copy reviewed, fu 960) `'single'` (`… offset them clear (type a thinner Thickness)`), `'single-width'`
      (`… (set Width to Auto, or type a narrower one)`) and `{ shared, single: true }` (the shared tail without `, or try Rows 1`); the
      shared tail follows a SEMICOLON in both (`…offset them clear; P's tenons can't be made narrower, since …`); each remedy is pinned
      to join (`looseTenons.singleRowTiers.test.ts`).
      Where the offset was not the obstacle (tier 1 meets a TILTED mortise, or finds nothing to clear at full depth: `staggerProbe`
      `'tilted'` or `0`) no tier is tried and the corner keeps today's path and words (defensive: 0 hits in a 792-case matrix, untested).
      A stored joint is NAMED as a planned one, the end part first (`storedJointName`, fu 948 (b); the Domino words too). A HEAD-ON pair (fu 950) is staggered only
      where fu 907's even split (or fu 922's shortening past a stored head-on mortise) falls under `hMin`: no uneven split helps (the two
      depths share one fixed sum); tier 1 judges at `h0`, where the two overlap, and the staggered pair re-runs at full depth (a 3/4"
      divider with 3/4" × 11-1/4" shelves both sides: 2 joints, both 1-3/4" by tier 3, 5/8" deep in the divider, the later shifted
      1-13/16"; a 1" leg with 3/4" × 4" centred aprons, Rows 1 or Auto: 8 of 8, every mortise 1-1/8" by tier 3). Tier 3 may narrow a
      PLANNED EARLIER joint on a layout that skipped on master: within rule A, which protects only a layout that joins every joint
      today (the controller's ruling 2026-12-06; fu 947's tier 3). A later joint NOT typed 2 keeps fu 953's re-admission wherever
      master gave it (master returned `today` at the old typed-2 gate): its no-room skip, its Domino return and its tilted-or-nothing-
      met return carry `today`'s `readmit` (the READMIT CARRY; no fixture reaches it, fu 963). Measured
      (`docs/superpowers/plans/949-scan/`, production `af1e4e25` against the branch): the 1,260-layout matrix 236 more (skip → join),
      64 skip-word only, the 4,008-layout table-diff 84 more, 46 skip-word only, the 953 harness equal on every run; 0 fewer, 0
      planned → refused, 0 faults, 0 strays, 0 throws. Loose tenon again re-makes a staggered corner (rows kept, width Auto; it may
      come back at a different width), EXCEPT Again on ONE side of a staggered head-on pair in a thin post (3/4"): the other side's
      full-depth mortise lies inside the face's 1/8" `faceBlocked` probe, so that joint is KEPT in words (`… is already joined — its old
      loose tenons are kept`), fault-free; `faceBlocked` is never widened; Again on both sides re-makes both (fu 962, record-only). Fu 942 I2's
      unlinked Rows-2 table now joins 8 of 8 (its pins changed by ruling). On linked or copied parts fu 947's tiers never NARROW; tier 1 may
      stagger a linked RAIL's joint (as the Domino stagger may a linked apron), so a linked table whose corners have room at full width (8"
      rails) joins 8 of 8 where master joined 4; linked LEGS are never staggered. Fu 947 alone left the rest at 4 of 8 (the skips in
      `looseNoRoomToStagger`'s shared-part words); since fu 951 a Shape user's typed-2 joints take the face rule and one width per linked
      set instead (below), and a definition's copies are as fu 947 left them.
      **The FACE RULE on linked legs** (fu 936, spec `2026-12-02-sloyd-domino-linked-faces-design.md`): on a part in `opts.offsetFaces`
      (Add apron's Shape-user legs, which it plans standing alone; NOTHING else passes it), a planned Domino entering a `thickness` face
      is offset along its run by `ceilGrid(W + TOUCH)` whenever that fits the usable run, toward the tie's side (up a leg; a fu 951
      shop-made joint goes DOWN, below), as a FIXED per-joint shift set before
      step 7 and never cleared by a skip; Dominos entering its `width` (or `length`) faces stay centred. Two adjacent sides of an upright
      leg are one of each, so every corner pairs a centred Domino with an offset one, and every Shape face is consistent: any add order
      gives the same mortises (pinned: all 24 orders, turn-0 and quarter-turned linked legs). Off the usable run it stays CENTRED
      (final review I1: never worse than before the rule; step 7 refuses only what really meets). A face-offset joint is never also staggered; one that still meets on the shared leg reads `dominoLinkedMeet`
      (the `linked` test precedes the "already shifted" one in `dominoSkip`). Every Shape user Loose tenon the joints plans takes the
      face rule too (fu 938, below).
      **And a TYPED-2 SHOP-MADE joint on a Shape user, with ONE width per linked set** (fu 951, spec
      `2026-12-05-sloyd-linked-corner-stagger-design.md` and its *Amendments during execution*; no schema; the user's pick, approach 1,
      and ruling "always offset"). `faceRuled` widens to a SHOP-MADE entry of a joint with Rows TYPED 2 entering a `thickness` face of a
      Shape user (never on `offsetFaces` alone: Add apron's rows are Auto), unless the joint has an entry on a definition's copy
      (`definitionShared`; fu 951 final review, fix (a): offset there, a turned copy's mortises disagreed and the whole action was
      refused where master planned 4). **Direction:** `faceDir` is the ONE home; a shop-made
      face-ruled entry on a run with a vertical component goes DOWN the world (fix round 5, the controller's ruling: up, the sides
      joined first sat where a narrower front rail's centred mortise goes, 320 two-action layouts fewer than master; down, none), the
      magnitude unchanged, `ceilGrid(Wj + TOUCH)`, `Wj` the joint's width after the set step (`fixedWidth`, else its layout's `W`); a run
      with no vertical component keeps `run.prefer`'s rule; a Domino keeps fu 936's. Kept through every skip, as fu 936's; off the usable
      run it stays centred (I1). **The set** (`linkedSets`, `setWidth`, before the face rule; closed form, NEVER a search over
      `mortiseFaults`, step 8 and the assertion confirm): a SET is a connected component of the live joints that are typed 2,
      shop-made and Auto width with an entry on a Shape user, two joined when they have entries on users of one Shape; a joint with an
      entry on a definition's copy (`definitionShared`) joins none (definition copies are a non-goal: they plan AT LEAST master's plan;
      linked-leg tables with definition-copy rails are handled, fu 951 final review),
      and neither does a `keepsSpare` joint (below). Sets are decided in order of their first joint. Each takes ONE NOMINAL width `W'`,
      stepping down from its LARGEST Auto `W` by one grid step (fu 954: from the smallest, as built, `at`'s parity put a wider member a
      step under a narrower member's `W` though nothing met it); each member takes `at(j, W')`, the largest width at most both its own
      `W` and `W'` an EVEN number of grid steps below its own `W` (starts stay on the grid), so members whose `W`s differ by an odd number
      of steps narrow ONE step apart (twins on a Shape come from one layout, so they share `W`, parity and width); the search ends when a
      member would fall under `2T`. The first nominal is the unnarrowed width, so nothing narrows where nothing needs to (true since fu 954).
      If no nominal passes all three tests below, the set takes the widths of the WIDEST nominal that passed (i) and (ii) and failed
      only (iii) (fu 955: (iii) only predicts tier 1 inside unshared parts, and step 7 still decides there). A nominal
      passes when, with the sets decided before at theirs, the members of sets NOT yet decided at their own `at(j, W')` (coupling: fu
      947's tier 3, both joints of a corner at one width), every face-ruled member shifted by `faceDir · ceilGrid(at + TOUCH)` and every
      entry at `h0` (FULL depth): (i) each shift lies in the member's usable run (`boundsOf` at its width); (ii) on each Shape target
      (read on its representative through `mOn`: `staggerProbe` and `runOn` look entries up by `targetOf`, so a non-Shape target is
      byte for byte as before) each shifted member's entries clear by `TOUCH` every SQUARE blocker that is an UNSHIFTED planned entry
      (the set's own, and since the final review's fix (b) any other: a pending set's, a definition copy's, a typed-width or Rows-1
      joint's, which stay centred outside every set) or a STORED mortise (an earlier action's), and a TILTED stored mortise overlapping across fails the test whatever its axis
      (defensive: no probed layout needs it under the down offset; unpinned); head-on blockers are not judged (a planned pair takes fu
      907's even split, a stored one fu 922's shortening; under `hMin` either takes fu 950's tiers at step 7); (iii) at each square corner where a member's entry meets another planned
      shop-made entry inside a part that is NOT shared (linked rails on unlinked legs), fu 947's tier 1 finds a non-zero stagger for the
      corner's LATER joint at `W'`, its gates held (typed 2, kept since fu 949: a single-row later joint is predicted "no" though step 7 may stagger it at tier 1; fu 961 MEASURED it
      not binding: opened to fu 949's gates it changed no scanned layout, every set it reached then failing the Shape-mate clearance below; not `unstaggered`, not shifted; a later joint on a definition's copy no longer fails it, fu 952 closed with fu 958), and that
      stagger keeps the later joint's entries on every Shape target clear by `TOUCH` of every other joint's entries there. Every trial
      is undone exactly. A member narrower than its `W` is recorded in `fixedWidth` (joint → width), set once, never cleared by
      `skipTaken`, read wherever `width` is (the reset at the top of `corners()`, `boundsOf`, the face rule); fu 947's tiers 2 and 3 never
      narrow it further, and its corners in unshared parts still take tier 1. **A set no width passes (i) and (ii) stays CENTRED** (`centred`; fix
      round 2, extending I1: offsetting it skipped more than master; fu 955 narrowed it from "no width passes" to this); the face rule leaves its members. **fu 940's spares win:** a
      shop-made joint whose CENTRED, full-width entries already match the spare mortises on every side that has them (`keepsSpare`,
      through `sparePicks`, the ONE match, which the match loop calls too) joins no set and is not offset: planned as before fu 951.
      Measured against master (six scans, one and two actions, Again, mixed widths, partial links, and the final review's
      definition-copy probe on linked, turned and quarter-turned legs): never fewer joints, 0 faults, 0 strays, 0 off-grid, except ONE
      order gap (sides first, then a 9" front with a narrow back: 4 + 0 against master's 4 + 2), CLOSED by fu 953's re-admission
      (below): 4 + 2 now, pinned as `sides first, then a 9" front and a narrow back: 4 + 2, master's plan (fu 953)`; the same layouts
      in one action 6 against master's 2. NOT reached by those probes: the FRONT and BACK rails one definition with a TURNED copy
      (fu 958: production refuses 272 such layouts master planned; open).
      **RE-ADMISSION** (fu 953, spec `2026-12-06-sloyd-corner-skip-readmit-design.md`): a joint skipped at step 7 ONLY for meeting
      another PLANNED joint (`Corner.readmit`: the planned branch, `earlier >= 0`, no part named; NOT the too-shallow branch, whose
      depth a third pair may have set; NOT `shopStagger`'s tilted-or-nothing-met return; NOT a pair with a Domino, final review I1;
      EXCEPT fu 949's readmit carry: a later joint NOT typed 2 keeps master's flag through `shopStagger`'s no-room skip, which names a
      part, and its Domino and tilted-or-nothing-met returns, unfixtured, fu 963)
      records that joint as its blamer (`blamedBy`); when the blamer is itself skipped, for any reason at step 7 or 8, every joint it
      blamed returns to `live`, its `skipped` entry withdrawn, and steps 7–8 go on from the unshortened depths, as after any skip. A
      re-admitted joint skipped again reports its NEW reason. A blamer is always EARLIER (`blamer < k`, asserted), so `live`, read with
      lower joints more significant, only decreases: the loop ends. Per pass (`planOnce`).
      **KEPT ONLY WHEN IT JOINS MORE** (final review, the Rows Auto reverse-flow scan): `looseTenonPlan` plans WITHOUT re-admission
      first (byte for byte as before fu 953, fu 942 I2's two passes and C10's retries included); only when that plan would have
      re-admitted a joint (`would`) does it plan WITH it (`planPasses(…, readmit: true)`), keeping that plan only when it joins MORE; a
      tie or a refusal keeps the first. At an equal count re-admission only SWAPS which joints survive (a re-admitted earlier joint
      wins a corner the first plan gave a later one), and a swapped table can do worse later (quarter-turned legs: Again on Auto
      re-plans the first table to 4 joints and keeps the swapped one at 2). So one action never joins fewer than without
      re-admission and differs from it only by joining more. A re-admitted Auto-doubled joint keeps the retry keys its withdrawn
      skip pushed (its own measured: no plan differs; the blamer's and the Shape-target keys not measured, record-only). Never a
      named-part (but fu 949's readmit carry), stored-mortise, depth or fault skip; Rows 1 re-admission is reasoned, not observed (no scanned Rows-1 layout
      re-admits). Measured: `docs/superpowers/plans/953-scan/`. At equal joint
      counts some mixed-width linked tables get narrower tenons than master, because (ii) judges at full depth (fu 954). Loose tenon
      AGAIN plans its own subset's set, so a re-planned joint of a narrowed set may come back at another width; fu 941 then keeps it and
      names it (pinned both ways). AGAIN with Rows AUTO keeps each joint's stored face placement (fu 957; `faceRuleFor`):
      Again passes the STORED rows through `rowsFor`, so they read as typed 2, and the stored document cannot tell Auto-doubled rows
      from typed ones; so the planner ASKS `LooseOpts.faceRuleFor(j, centred)` on the stripped trial, ONLY of a shop-made joint with an
      entry on a Shape user's `thickness` face (every other joint, and every Domino, gets `undefined`: today's behaviour), and Again
      passes it only when Rows is Auto (typed Rows 2 in Again keeps the face rule). **`faceOffset` is the ONE measure** (`looseTenonPlan.ts`):
      per side it compares the MEAN stored station along the run (the face rule's axis) with the MEAN centred station (`x0`), within
      1e-9; a side with no stored mortises never counts as offset; a side with stored mortises and no centred one counts as offset
      (nothing to compare: the planner's own rule stands); the joint is offset when any side is. The stored mortises Again hands it
      are the joint's OWN recognised halves (`looseTenonJoints`' pairs), all of the contact's old mortises when none is recognised (a
      lone half's offset still reads): a linked leg's Shape carries every corner's mortises, so another joint's half can sit inside
      this contact, and measured with it a centred joint read as offset and a second Again moved it (fu 957 final review; pinned:
      Again run twice is a no-op). A joint the answer calls
      CENTRED is not face-ruled and joins no linked set (it re-plans at the centre, as master); an offset one stays face-ruled and in
      its set. The mean, not each station: a typed-Count plan followed by Again on Auto read as offset per station. Measured by the
      Auto-then-Again scan (5,184 layouts per flow): 3,040 (Auto flow) and 4,032 (reverse flow) left as stored by Again (Auto flow: the same set as master), 0 fewer joints than master,
      0 faults, 0 strays; 17 quarter-turned-leg reverse-flow layouts keep the stored table, as master does, where fu 951 had joined
      more. Pinned in `looseTenons.linkedCornerStagger.test.ts`. Definition copies at a typed-2 corner: fu 952, CLOSED with fu 958 (2026-12-06):
      test (iii)'s definition clause is DROPPED. It was first kept because, without it, a TURNED copy refused the whole action; that
      refusal was step 9's order bug (below). With that fixed, dropping the clause plans more (the turned 6" copy 4 → 8; 80 `defs`
      layouts) and never fewer, fault-free, no stray; pinned `fu 952: a TURNED definition copy at a typed-2 corner joins all 8`.
      **Step 9's copies agree IN ANY ORDER** (fu 958, spec `2026-12-06-sloyd-turned-copy-agree-design.md`): `oneTargetPerGroup`
      (shared by invs 68–71's planners) matches each member's stored list against the representative's as a MULTISET: in order first,
      then item by item through the planner's own `same` on single items, each used once. Every member is still written the
      representative's list (its order and ids). A turned copy meets its joints end-reversed, and mortises are stored UNSORTED
      (`withMortises`; slots, kerfs and face slots are sorted by their writers, dowel rows by `canonical`), so its list came out
      reversed and the action was refused as "different mortises" (master at Rows 1; at Rows 2 once fu 951 made those joints
      plannable). A REAL disagreement (quarter-turned legs with a turn-0 copy keep different ENDS, each copy losing a different joint
      to the corner rule) refused until fu 959 (below).
      **A SKIP ON ONE COPY SKIPS EVERY COPY** (fu 959, spec `2026-12-07-sloyd-copy-symmetric-skips-design.md`): TWINS are the taken
      joints at one stored contact of a stored part several world copies share, compared in the STORED frame: the contact's rectangle
      (`r` along u, `q` along v) as a depthless mortise through `worldMortise0` and `storedMortiseForm` (flags exact, numbers within
      1e-6), so a MIRRORED copy's reflected face coordinates read as the stored ones (final review C1: keyed on world coordinates, a
      mirrored carcase's Left–Top and Right–Top merged and a plan the parent accepted lost 2 joints; pinned); a Shape's users are EXCLUDED (step 9 groups them by Shape and the union writes them one
      list, so a partly-live class there is not refused and must not start skipping). Classes by union-find (`classOf`, rooted at the
      least joint). The step 7–8 loop runs EXACTLY as before; only when it SETTLES (no corner, no fault) does `partTwin` find the first
      live joint, in joint order, with a skipped twin, skip it through `skipTaken` in the copies' words (`looseCopySkip`, naming the
      skipped twin), and the loop goes on. A twin skip blames nothing, so fu 953's termination argument holds unchanged (it drops `k`
      and re-admits only joints `k` blamed, each later). A plan whose classes are whole when the loop settles never reaches the step:
      byte for byte as before in THAT pass, skip order and words included. Across passes (final review M1): an alternative pass
      (fu 953's re-admission, fu 942 I2's `blameSetter`) that refused at step 9 before may now plan, and `looseTenonPlan` keeps it only
      when it joins MORE, so an action's output changes only by joining more (no scanned layout shows it). An EAGER class skip (twins dropped inside every `skipTaken`, a class
      re-admitted whole) was measured and REJECTED: it re-orders and re-words plans that work today (fu 951's definition-table
      snapshots) and needs a class-level gate on re-admission. Measured (`docs/superpowers/plans/959-scan/`): against production,
      every run equal except `defs` 204, `defsr1` 288, Rows Auto `defs` 344 and Domino `defs` 176 refused → planned; Again over `defs`
      204 refused → planned, and 7 quarter-turned rows whose Again refused now return a plan of 0 joints (the document unchanged,
      the skips named); against master 0 fewer, 0 planned → refused; 0 faults, 0 strays. Pinned in `looseTenons.turnedCopy.test.ts`
      and Q6 of `looseTenons.linkedCornerStagger.test.ts`. A joint skipped BEFORE step 7 on one copy only (a pre-taken skip) is not a
      twin and still refuses at step 9.
      **LINKED parts: the UNION** (fu 938, spec `2026-12-02-sloyd-loose-linked-legs-design.md`): steps 7–9 group planned entries by
      STORAGE TARGET. Every world user of one Shape is ONE target, judged on ONE representative (the Shape's first world user): every
      geometric field of a linked part is shared (inv 45), so what holds there holds on every user. Each entry's mortise is carried into
      the representative's frame through the stored form (`storedMortiseForm`, its own inverse); exact twins (one stored mortise planned
      by two joints: flags, numbers to 1e-9, Domino, material, ends) count ONCE in steps 7, 8 and 9. The corner rule (square, head-on,
      a Domino never shortened) and step 8 judge the target's whole union as one part's planned entries; a skip names the entry's OWN
      part. **Which joint a too-shallow corner skips** (fu 942 I2, spec `2026-12-04-sloyd-loose-linked-double-rows-design.md`, the
      user's "best of both"): step 7 records, per entry, the pair that SET its least depth (through C9's one depth per doubled side);
      when a SHAPE user is selected and the plan skipped anything, the plan is run again blaming that pair (`blameSetter`) instead of
      the first failing pair reached, and the plan that joins MORE is kept, a tie keeping the first. Neither greedy rule is best
      everywhere (the setter's wins on turn-0 linked legs with typed double rows, 2 → 4 joints; the first's on some mixed-row
      quarter-turned subsets), so the result never joins fewer than the first rule alone, and a plan with no Shape user selected is
      byte for byte as before. Step 9 writes the deduped union to EVERY world user (planned or not, raised into its own flags), so `oneTargetPerGroup`
      sees one list and the link post-condition holds; a definition-copy group is judged as before. A union mortise on a user with no
      joint there pairs nothing (an empty mortise, as Add apron leaves on turn-0 legs). **Loose tenon AGAIN plans the union too** (fu 941,
      spec `2026-12-04-sloyd-loose-again-linked-design.md`; `noUnion` removed): its strip covers EVERY world user of a Shape any dropped
      part uses (`writeBackParts` regroups users by their lists, so a partial strip SPLITS the link), and a mortise id names one STORED
      mortise across its storage group (`storageGroupOf`: a Shape, or every placement of one stored part), which two joints may share.
      In its fixed point: (1) the CLOSURE: a joint whose old mortise IS a kept joint's stored mortise is kept too
      (`looseAgainSharesKept`), but only a kept joint with a recognised loose pair of its OWN holds (fu 968): a kept job with none has
      no tenon to keep, its old mortise BORROWED (another joint's half, seen through a Shape's union or a definition's copies) or LONE
      (its partner deleted), so the joint owning or sharing it is not kept THROUGH it (it may still skip, or be kept by a guard or another closure); (2) the OUTCOME: after a pass that skips nothing, every GUARDED mortise (each half of a recognised loose
      pair not being re-planned, each mortise a cut tenon claims) must keep an EXACT twin (every field but `id`, numbers to 1e-9) on its
      own world part, else every joint sharing it is kept (`looseAgainSharesJoint`, `looseAgainSharesTenon`) and the pass re-runs (a
      broken guard no joint shares THROWS); (3) the link post-condition on the ORIGINAL document; (4) `extra` only for pairs not
      recognised before Again (the planner judges the stripped trial). Auto keeps nothing only where the re-plan rebuilds the shared
      mortise EXACTLY (quarter-turned tables; any full selection); on turn-0 and 180-turned linked tables a rail re-planned alone is
      shortened only against the stored side mortises (fu 922), comes out deeper than the evenly shortened shared one, and is KEPT
      (final review I1; selecting its twin rail too re-plans both). Add apron is unchanged
      (its trial `plainOf`s its legs). Pinned: turn-0, 180-turned, quarter-turned and mixed-mirrored linked tables, shop-made and
      5x30, 8 joints in any selection order; Dominos equal four Add aprons'. A union mortise that lands on an UNSELECTED part's unpaired
      mortise completes a joint nobody planned: it is kept and REPORTED (fu 942 M3, the user's option A): `LoosePlan.extra` names
      every pair recognised after the write that was neither planned nor recognised before, nor a definition COPY of a planned joint (its two
      parts' storage a planned joint's; final review I1), and the note says `, and N more through
      linked parts: A – B, …` (absent: no key), each pair a SELECTED part first, then an unlinked one, else the recogniser's order
      (copy review fu 943).
      **A SPARE union mortise is RE-USED** (fu 940, spec `2026-12-04-sloyd-loose-mix-linked-design.md`, the user's option A with the
      depth taken from the existing mortise): on a side whose world part is a Shape user, the candidates are
      `looseOldMortises`' at the contact less every mortise PAIRED ON THAT WORLD PART (by world id + mortise id: a Shape mortise paired on
      one user is spare on another); `faceBlocked` (never widened) judges the side WITHOUT them. After the face rule, before step 7, the
      side's planned entries must match its candidates ONE TO ONE, each by `sameMortiseBox` with depth set aside and then a Domino's or
      a typed depth EXACTLY, an Auto one at most `h0` (the stored depth is adopted); a matched entry takes the stored id and depth and
      IS a stored mortise: never appended, never shortened (fu 922's pass, the corner pairs, a doubled side's least), never staggered
      (its joint skips instead, naming the part whose mortise it uses: `dominoReusedMeet`, `dominoReusedMeetStored`; final review I2). Any other outcome skips the joint, `looseDifferentMortise` (`<part>
      already has a different mortise there through its link — match its size and depth, or unlink <part>`; copy reviewed, fu 944). A stored mortise is never moved, resized or re-minted.
      Unlinked parts and definition copies keep `faceBlocked`'s `already joined`, byte for byte. Pinned: Add apron then Loose tenon the
      joints joins 8/8 on turn-0, 180-turned, quarter-turned and mixed-mirrored linked tables, shop-made and 5x30, with the SAME leg
      mortises as the other order (`legSig`).
    - **The assertion:** every live joint's planned pairs are recognised loose pairs between its two parts, each matched by BOTH world
      mouth centres within `TOUCH` (never a count alone), each recognised pair used once; else the planner throws.
    - **A paired mortise** (Properties, `RectTenons.tsx`): its row reads `for a loose tenon into <partner>` and its fields are
      READ-ONLY (C5); Remove stays and removes that mortise only (the partner becomes an ordinary, editable mortise). The partner map is
      computed ONCE per mortise list in the parent (`looseLockedMortises`), never per row (LT-R9, Ruling 12). **The store refuses the
      edit too** (`updateMortise` → `LOOSE_MORTISE_LOCKED`, before any mutation; LT-R11), so no caller can silently separate a joint.
      **The lock covers the whole STORAGE GROUP:** a mortise is SHARED (inv 45), so the edit is written to the stored part and reaches
      every Shape user and every Definition placement; a mortise is locked when it is paired on ANY world part sharing the edited
      part's storage (the Shape's users, else `storageKey`), not only on the part itself. `looseLockedMortises(doc, partId)` is the
      ONE reader, read by BOTH the store gate and the panel's partner map, so a row is read-only exactly when the store would refuse
      (an unpaired user's row names its group-mate's partner). After a run the multi-selection section STAYS: `buttJoints` never
      filters joined contacts, so it offers the same joints, and a second press skips every one as `already loose-tenoned` (its note
      says so; LT-R10, Ruling 13).
    - **Named on Plans and drawn as wood** (fu 904, 909; spec `2026-12-01-sloyd-loose-tenon-callouts-design.md`). The Plans key and the
      viewport read pairs ONLY from `looseTenonJoints`, never a second recogniser. The key: `slotJointKeys.ts` reads the pairs as kind
      `loose-tenon`, family `mortise` (mortise ids their own scope, inv 33), each part's mortises grouped by `face:from`, joined only when
      every world copy agrees; `partFeatures` keys a joined mortise as `Loose tenon, <n> mortise(s) <T> × <W>, <depth> deep` (THIS
      part's depth; `looseTenonKeyText`, draft), a faulted one never takes joint words, an unjoined one keeps its line byte for byte.
      The viewport: `looseTenonHalves` (each joined mortise's prism from the mouth to `depth − c`, a Domino pair's to `l / 2` (DA-R9), ONE exact convex piece, the
      tenon's material on both halves, `looseTenonOf`'s, fu 900) merges into Viewport's `splineHalves` map, drawn as a key half is (inside the part's group: explode,
      hide, X-ray and the section plane follow; a section fills it through `insertCaps.ts`, inv 51, fu 796). A document with
      no blind, step-free mortise adds nothing. `looseTenonJoints` first runs an EXACT geometric pre-check (`someLoosePair`: no two
      blind, step-free mortises on two parts pass `isLoosePair` → `[]`, before any claim or fault), so a tenoned-apron table pays no
      `mortiseJoints` run per drag frame (`viewport/looseHalvesPerf.test.ts`).
    - **Every other reader** reads the two mortises as any mortise today (spec §8): drawings, section caps, X-ray, snaps, explode and
      Plans DRAWINGS draw them as mortises (no new line); joinery leaves a mortised part's size and place alone, never
      pockets into a mortise, and fixes a contact already joined by a recognised pair as butt, never sent (`narrowSites`, inv 41; fu 905
      round 1 removed the whole-project refusal), and since round 2 may CHOOSE a loose tenon, made by this planner (below); Refine keeps it whole (`keptWhole`); Stretch, Level the ends, box joints, dovetails and resizes treat it as a
      mortised part (a resize that separates a pair leaves two ordinary mortises; the check reports what then hangs). Generate is
      unchanged and its schema byte-identical (fu 322). A rolled-back build keeps both mortises and loses only what is derived.
    - **Loose tenon the joints again, and Remove loose tenons** (fu 901; spec `2026-12-01-sloyd-loose-tenon-again-design.md`; `looseAgain.ts`,
      its own module). A joint's OLD loose mortises are found by CONTACT (`looseOldMortises`: on the side's face, blind, step-free,
      mouth overlapping the contact rectangle, not claimed by a seated cut tenon, `claimedMortises`), never by the recogniser, since a
      resize may have broken the pairing. **A joint either of whose parts carries a STORED rect tenon on its contacting end is never
      touched, built, faulted or seated alike (C6).** Again (`looseAgainPlan`): every refusal before any planning (nothing loose; one old
      mortise in two joints, `looseAgainShared`; shared storage outside the selection, `looseAgainLinked`); then biscuits' FIXED POINT:
      `looseTenonPlan(trial, ids, f, { only, thicknessFor })` on the document without the old mortises of joint set J; a skipped joint
      leaves J and KEEPS its old mortises (named; `LOOSE_AGAIN_KEPT` only when it has a recognised loose pair of its own, fu 964 (a)); Thickness Auto KEEPS the old, Width, Count and Depth Auto
      re-derive. Remove (`removeLoosePlan`): no refusing finder (Remove biscuits' rule): the recognised pairs touching the selection,
      both halves, plus the contact candidates when `buttJoints` does not refuse. Both strip per STORAGE group (`stripPerGroup`) and are
      ONE `edit()`. Accepted limit (C7): a half whose pair is broken and whose mouth left every contact is found by neither (it is then
      an ordinary, unlocked mortise).
    - **A Domino is a loose tenon you BUY** (fu 899, schema 45; spec `2026-12-01-sloyd-dominos-design.md` and its *Amended (build)* block).
      `Mortise.domino?: DominoSize` (the DF 500 range `'4x20' '5x30' '6x40' '8x40' '8x50' '10x50'` and, since schema 46 (fu 916), the DF 700 range `'8x80' '8x100' '10x80' '10x100' '12x100' '12x140' '14x100' '14x140'`) is stored on BOTH halves of a pair the
      planner made for one; `dominos.ts` is the ONE table (`DOMINOS`, mm, private; `DOMINO_SIZES`; `dominoDims` in inches). **`dominoOf(flat, j, k)`
      (`looseTenons.ts`) is the ONE decision of which recognised pairs are Dominos: BOTH mortises carry the same size, the section matches the
      table exactly (T and W, either pairing, 1e-9), and each depth is at least `l / 2`; anything else (one half marked, two sizes, a hand-edited
      mismatch) is an ordinary loose tenon and stays cut stock (C10; a mismatch lists as cut stock silently, no fault note).** The mark is a
      declaration, the shape only confirms it. **A Domino's length is the table's, never the depths'** (`looseTenonOf` returns `L = l`, T and W
      from the table, part A's material), so a units switch (the clearance moves with the units) cannot un-Domino a joint. The planner
      (`LooseFields.domino`, `null` = shop-made, byte for byte as before) writes T, W from the table and depth `l/2 + c` on both halves; Thickness,
      Width and Depth are ignored. A joint is SKIPPED, before any decider, when either part is thinner along its mortise axis than
      `l/2 + c + wall` (`dominoTooThin`, C11); **the corner rule never shortens a Domino: where it would, the LATER joint is skipped
      (`dominoWouldMeet`, C12; a mixed Domino/shop-made corner skips the later joint too, never shortening the shop-made side)**,
      unless the later joint is a Domino joint that the corner rule STAGGERS (fu 932 M3, the corner rule above). The
      marked hardware type is made in the SAME `edit()` (`LoosePlan.newTypes`, `applyLooseTenons`; reused when one is marked with the size, else
      `Dominos 5 × 30`, pack 100, no price). Domino pairs leave the cut list's `Loose tenons` block and Buying (the block is absent when every
      pair is a Domino; `jointFills`' weight, inv 63, is untouched); the count is inv 55's. **A Domino mortise is read-only in Properties,
      paired or not** (C5: `updateMortise` refuses with `DOMINO_MORTISE_LOCKED`, after `LOOSE_MORTISE_LOCKED`; Remove still works); C5 means
      Properties edits: other write paths (Stretch, resize, write-back) keep a mortise's section and depth, and `dominoOf` re-checks both on
      every read, so nothing counts a Domino that does not fit. Properties' row reads `for a Domino 5 × 30 into <partner>` (`dominoMortiseRow(size,
      partner, via?)`, from `dominoOf`, never the mortise's own mark; an unpaired one `for a Domino 5 × 30 (its other half is gone)`). **Plans:** `slotJointKeys.ts`
      kind `'domino'` (family `mortise`) chosen through `dominoOf`; the line `Domino 5 × 30, <n> mortise(s)` (the size sets the cutter and the plunge; fu 915 C), and every mortise line (`mortiseText`) of a Domino mortise whose section matches its size reads `Mortise for a Domino 5 × 30 in …` (`dominoKeyText`); a
      Domino member never merges with a shop-made one. **Again** keeps a size only when BOTH sides hold old mortises, all marked alike (a lone
      half or a mixed joint re-plans as the panel says). **Panel:** a `Tenon` select above the fields (`Shop-made`, then `dominoName` of each size);
      a size hides Thickness, Width and Depth (their parse errors cleared, not blocking), Count stays. A Domino-free document is byte for byte
      as before (no `domino` key anywhere). Not Dominos: DF 700 sizes (fu 915), round-ended mortises (fu 898), an Auto size, weighing at beech.
    - **A picked tenon material** (fu 900, schema 47; spec `2026-12-01-sloyd-loose-tenon-material-design.md`). `Mortise.material?` (a
      material id in the document's catalog; an unknown id or a non-string drops the KEY on load, the mortise kept) is stored on BOTH
      halves of every pair Loose tenon the joints plans with a pick (`LooseFields.material`; `null` = `Same as the part`, no key,
      byte for byte as before). **`looseTenonOf` is the ONE reader (`pairMaterial`): both halves store one material → that (`picked`);
      otherwise part A's, never one side's pick (C2). The material is NEVER a joint condition** (`looseTenonJoints` unchanged) and
      applies to Domino pairs too (weight and drawn colour; a Domino never reaches the cut list). It joins `MORTISE_FIELDS` and
      `mortiseValues`' optional keys (inv 40: parts whose joints were planned with different materials are separate cut-list groups,
      C5) and `materialUses` (inv 49); copies must agree on it (`agreeMortises`, C9). **Again** keeps a joint's stored material when
      both sides hold old mortises all storing one material and the panel says `Same as the part` (`materialFor`, beside `dominoFor`);
      a panel pick replaces it; a kept (skipped) joint keeps its old mortises and their material. Properties names a STORED pick on a
      paired row (`LooseLock.material`, the catalog label after the partner, no article: `for a loose tenon into Left stile, in Maple`, C10, fu 921); Plans are unchanged (C6). The panel's
      `Tenon material` select lists `Same as the part` then the catalog, under a Domino too; a pick that leaves the catalog resets.
    - **Doubled rows** (fu 902, no schema change; spec `2026-12-01-sloyd-doubled-loose-tenons-design.md`, inv 68's rule). **Doubled
      rows are symmetric about the contact (one `c` from each across edge of the shared span, on the grid, the step nearest EQUAL wall
      and web, `w/3 − T/6`, through `rowDistance`'s `target`), share one run (each row's stops, the LARGER at each end), one set of
      stations, one size and one depth per side; Auto doubles only THICK joints (`w ≥ 1 1/2"`, 38 mm) where two SOUND rows fit
      (`T ≤ 2w/7`: wall and web each at least half the tenon); the single row is byte for byte as before.** `LooseFields.rows?`
      (`RowsField`: absent/`null` Auto, `1`, `2`) and `opts.rowsFor` (Again's kept rows; a 1 or 2 from it is TYPED). Auto's two-row
      thickness is the largest of the list that is sound, else the smallest; a Domino's thickness wins as always. **Auto never skips a
      joint because it doubled** (C10): a failure in steps 2–5 plans the single row inline; an Auto-doubled joint the corner rule or the
      decider skips is forced single, and so is an Auto-doubled EARLIER joint the corner rule names and any other Auto-doubled joint on a
      faulted part, and the whole plan re-run (`planOnce`, each pass forcing at least one more joint). A typed `2` skips
      (`looseTooThinRows`, `dominoTooThinRows`: the need `rowsNeed` ceiled to the grid). Rows are labelled in part A's frame and B's by
      world direction (`buttLayout`'s rule); the recogniser assertion pairs by station AND row. **The corner rule keeps ONE depth per
      side of a DOUBLED joint** (the least either row was shortened to, C9; a single row is per mortise, as before). Each part
      stores a station's two mortises in ITS OWN stored frame's across order, min side first (C11), so mirrored copies of one storage target
      store one list (a leg definition placed plain and mirrored refused on Auto without it: final review). `LoosePlan.doubled` feeds the notes' `in 2 rows` tail (biscuits' words).
      **Again** keeps rows on Rows Auto (`rowsKept` over side A's old mortises' `mortiseAcrossPlace`); a kept 2 that no longer fits keeps
      the old mortises. **Plans:** a loose or Domino joint whose part-side mortises pass `printedRows` keys `Loose tenon, 2 rows of <n>
      mortise(s) …` / `Domino 8 × 40, 2 rows of <n> mortise(s)`. The panel's `Rows` select (biscuits' words) sits after Count, under a
      Domino too.
    - **Round ends** (fu 898, schema 48; inv 67's round-ends clause). `LooseFields.ends` (`'round'` or absent/`null` square, byte for
      byte as before) writes `ends: 'round'` on both halves of every SHOP-MADE joint planned (a Domino never stores it: round by its
      size); `agreeMortises` compares it, so a definition's copies left with different ends refuse (`looseLinkedDisagree`); on a SHAPE, since fu 941, Again keeps those joints instead (the union holds one mortise; the closure keeps its sharer). **A pair's tenon is
      round when EITHER half is round-ended** (`looseTenonOf.round`, C6: a round tenon fits a square mortise; never a joint condition):
      drawn as the stadium built from each side's OWN rectangle (`looseTenonHalves`, flush in a round side's drawn air), weighed as the
      stadium (inv 63), listed as its rectangular blank with `, edges rounded` (round and square tenons of one size are two rows; Buying
      says `round over both edges to a half-round`, after the planing note or alone). **Again keeps each joint's ends** (both old halves all round →
      round; else square), whatever the panel says (`endsFor`, C5). The Plans key names `round-ended mortise(s)`. The panel's `Mortise ends`
      select (`Square`, `Round`) shows Round, disabled, under a Domino.
    - **Joinery is a second CALLER of the ONE planner, never a second planner** (fu 905 round 2, inv 41). Add joinery's pre-call trial
      (`alreadyJoined.ts` `looseTrial`) and its build (`looseBuild.ts` `buildLoose`) call `looseTenonPlan(doc, ids, LOOSE_AUTO,
      { only })` and `applyLooseTenons`, every field Auto (`LOOSE_AUTO`: shop-made, square ends, Rows Auto; no Domino, material or
      typed size), `only` exactly the chosen contacts (`chosenContact`). Joinery writes no `Mortise` itself and adds no layout,
      converter, recogniser or fault rule; the planner is unchanged. What it writes is an ordinary recognised pair (Again / Remove,
      the cut list, Plans, weight and the checks read it as a hand-made one), ASSERTED against `looseTenonJoints`. A linked part is
      unlinked (`treeEdit.ts` `unlinkParts`) only where the plan would write a mortise at a contact no chosen site names or to a part
      none names, or refuses for a link reason; a union mortise on a chosen part away from every contact is kept (fu 938).
    - Residue: follow-ups 898–911; fu 674 stays open for the Apron section's `Loose tenon` joint and raked legs.

72. **A proud allowance is what is CUT, never the model; `proud.ts` is its ONE home** (fu 487/499, proud ends spec
    `2026-12-19-sloyd-proud-ends-design.md`, schema 77). `stock.proud` (inches, [0, 1/4"), 0 = off, defaulted on load like `kerf`)
    lengthens each PROUD END: an end with a recognised finger set (`fingerSets`) or a stored THROUGH dovetail (no `lap`; a half-blind
    or lipped one stops in its sockets), and no band on that end (`proudEnds`, recognised, never stored). `cutSize` (the banding core,
    inv 54, plus the allowance per proud end on its dimension) and `proudCutStock` (`cutStock` with the same, the SAME array at 0 and
    the same part object where a part has none) are the ONE answers to "what is cut": the cut list's row size and row key, Buying and
    nesting, part labels' `Finished` line and the glue-up panel's strips read them; nothing else adds the allowance.
    - **The model is never changed**: no stored size, cut, joint or position moves; checks, joinery, weight, Plans and the part
      diagrams read the finished joint. Every station on the sheet is the model's, measured from the FINISHED end; the proud line
      says so (`proudText.ts` `proudLine`, after the part's joint lines), and that its drawings show the finished joint.
    - **What prints a CUT size agrees with the row** (final review): a banded part's diagram note (`coreNote`, `cut … before
      banding`) prints `cutSize`, taking the allowance from `cutlist.ts`. The dovetail bench (`dovetailBenches`) stays the FINISHED
      joint, called with the stored dovetail: its baseline is a mark from the finished end (the stations rule), and deepening it would
      re-slope every tail (measured: 40 values moved). The proud line says the part's drawings show the finished joint.
    - **The joint lines print the depth to CUT** at a proud end (finger sets, through dovetails: the stored depth plus the allowance,
      in `cutlist.ts` `setupLines` only); the diagrams' notes keep the finished depth.
    - **At 0 everything is byte for byte as before** (no proud line, no row or size change; the identity hashes hold).
