# CLAUDE.md — Sloyd

> A woodworking-focused 3D modelling/planning web app — a purpose-built alternative to
> using SketchUp for shop projects.
>
> **This file holds the rules that govern new work, condensed.** Detail lives in maintained
> reference files:
>
> | File | Holds |
> |---|---|
> | `docs/invariants.md` | the FULL text of every invariant (condensed below; read the full one before touching its area) |
> | `docs/module-map.md` | the annotated source tree, file by file, and the per-file rules (in full) |
> | `docs/versioning.md` | the full migration table (what each loader step validates and drops) |
> | `docs/rounds.md` | the rounds table, the Status log, the rollback table by schema boundary |
> | `docs/follow-ups.md` | every follow-up; authoritative |
> | `docs/history.md` | the record (narratives); not maintained |
>
> Precedence: `docs/follow-ups.md` wins on any follow-up's status (the list below is a summary).
> A mismatch between a condensed rule here and its full text in `docs/invariants.md`,
> `docs/module-map.md` or `docs/versioning.md` is a bug: read both and reconcile — never trim the
> full text to match the summary. Over `docs/history.md` (unmaintained), this file wins.

---

## What Sloyd is

Modelling and planning for woodworking projects: lay out a build's parts in 3D, see
how they fit, and get the bench numbers (dimensions, cut list). Not a
general-purpose CAD tool — the domain assumptions (boards, stock thickness, fractional
inches) are the point. The name: `README.md`. What it does today: `docs/rounds.md`.

## Status

- **Production: `c3a9fc40` (master, merge of `followups-2026-12-12c`, fu 1044), bundle `index-BFYY-iIm.js`, CSS `index-CwQGxs7Y.css`, SCHEMA 55** (2026-12-12; `docs/rounds.md`).
- **Rollback:** to `0e7c53ec` (`index-CePPFm8m.js`) or any build back to `d2e591af` (`index-Bahk16AO.js`), all schema 55, costs no project (the list: `docs/rounds.md`), but a build before `0e7c53ec` drops the remembered Iron-on veneer in the band library (fu 1039) and loses it if it saves that library; any build before it (nearest `0d9eb01e`, `index-m2FC0Lmf.js`, schema 54) REFUSES every project saved at 55: export first.
- **NEXT:** the ask-first set. Owed: `docs/follow-ups.md` "Owed to the user (index)". From 2026-12-13: 946 (D18); from 2026-12-14: 1045 (D18).
- **The deployed commit trails `HEAD`** (docs-only commits are not unreleased work): check a later commit's files before calling it pending.
- **Do not re-propose** two declined items: CSV/clipboard export and name run-collapsing (`Leg 1..4`).

### The deployment rule

**Production is verified by loading the page only.** Sloyd has no server-side state:
`localStorage` in the user's browser *is* their project; exercising a feature on
production would overwrite it with nothing to restore from. So new behaviour is verified
against the **dev server** in the USER's own Chrome (a MobaXterm tunnel to `localhost:5199`, Claude driving
claude-in-chrome, the user watching on real hardware), and
the deploy is confirmed by **bundle hash** at the edge and in-network, plus the edge's
**CSP header** (`connect-src 'self' https://api.anthropic.com`), which the dev server does
not send. On PRODUCTION, `localStorage` is confirmed cleared in the verifying browser afterward, checked
rather than assumed. On the DEV server, test projects a check creates are LEFT in place; never clear the dev profile wholesale either (it holds the user's API key and projects). Paid Generate/joinery runs for testing are approved up to 10 per feature
without asking; ask before an 11th. The key never goes into chat or a committed file.

**Rollback cost is a schema question.** Rolling back past a schema bump strands every project saved since;
export first. A round with no schema change costs nothing to roll back.

## Architecture

Static single-page app: no server, database, backend API or env vars. **One
outbound call**: Generate/joinery call `api.anthropic.com` from the browser with the
user's own key, stored only in `sloyd.llm.v1`; the CSP's
`connect-src` allows only that origin.

**The plain-JSON document is the source of truth; the Three.js scene is derived from it
and is never authoritative.** Its top-level fields: `docs/module-map.md`.
Dragging writes a number to the document and the scene re-renders — never the reverse. **A board's `position` is its
min corner**, not its centre (inv 2).

### Layer order

Each layer depends only on the ones before it:
1. **`units`** — imports nothing. `length.ts` (fractional inches), `quantity.ts`.
2. **`document`** — schema, geometry, tree, validation, versioned migration.
3. **`store`** (Zustand + snapshot undo/redo) and **`storage`** (the `StorageAdapter` seam).
4. **`llm`** — the provider seam (`LlmClient`, opaque `LlmMessage`). Imports NOTHING from
   the app.
5. **`generate`** — prompt and run loop; imports only `document` and `llm`.
6. **`viewport`** (react-three-fiber) and **`panels`** (React) — read/write through the
   store, import `document` directly; `panels` also imports the `storage` singleton, and `generate`/`llm` for the AI
   dialogs. `src/layers.test.ts` guards the order (runtime imports); `src/exports.test.ts` fails a new export no
   production module imports (today's set: `src/exports.allow.json`, which only shrinks).

**The `→ units` edge rule: a module imports `units` when it produces a string a person
reads off the page, and not otherwise.** Which files take it: `docs/module-map.md` ("The `→ units` edge, file by file"); do not generalise to "everything under
`document` imports `formatLength`". A TYPE-only import of `Units` is not an edge, nor is `gridDensity.ts`' `isMetric`.

**Storage seam:** all persistence — autosave, export, import — goes through
`StorageAdapter`, imported only from `storage/index.ts` (`storage/seam.test.ts` guards it). Nothing else touches
`localStorage` or the filesystem; a desktop build would be a second implementation.

### Versioning

Every load path (open, import, autosave-restore) runs `migrateDocument` before the
document is trusted. `CURRENT_VERSION` is **55**. Steps run one version at a time, in
order, on RAW data before `validateBoard` (inv 11), but for two (below).
The step table (each step and its harm) is `docs/versioning.md`; update it with every bump.

- **A bump exists for the refusal gate, not for upgrading** — absent fields default
  regardless. Argue *your* field's harm; don't inherit another bump's argument. A content-keyed
  refusal (an unknown kind or segment type) needs no bump.
- **v8's and v12's steps are NOT idempotent** (they mirror): the `d.version < 8` and `d.version < 12` guards stop a re-mirror on every load.
- **v10→v11 and v11→v12 run after validation**; v10→v11 is guarded by `d.version < 11`, before `repairTree` (`docs/versioning.md`); `link` is read only below v11. `validateShapes`' drops and `repairTree` run on every load (inv 46).
- **Size limits** (R7, D3): `caps.ts` `capFault` refuses a file past them before `repairTree`; the store refuses an edit that would cross one and `createProject` a project past one (never save what cannot open). Values: `docs/versioning.md`.
- A malformed entry is DROPPED; a faulted but well-formed one is KEPT (holes, curves, profiles, bands, rectangular cuts alike).

## Where things live

The annotated tree, file by file, is `docs/module-map.md` — keep it current when a file is added
or its role changes; where a file's own doc comment is its single source of truth, **read it there.** **The ONE homes,
concern by concern, are the table at the top of `docs/module-map.md`**. Read it before adding code to a concern.

**Test-only modules** (never import one — it re-registers its suite): the `*Fixture(s).ts` files, `meshCases.ts`, `holesSquareCases.ts`; list in `docs/module-map.md`.

**Per-file rules** not covered by an invariant are kept in full in `docs/module-map.md` ("Per-file rules"): read a file's entry there before editing it; a new one goes there.

## Invariants — break these and things fail in confusing ways

Each cost real debugging. **Do not renumber them** (cited from code, specs and `docs/follow-ups.md`). Condensed; **the full text is
`docs/invariants.md`** — read it before working in an area, and change both when one changes.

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
    a round tenon's round side and a ROUND rect tenon's arc (`rectTenonSmoothPair`, both paths; silhouettes from its stadium) draw none. **A run-out joins only faces of its own path end**. **The fast swept edge path skips
    edges but never faces**.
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
    mortised, slotted, kerfed or face-slotted part is LEFT ALONE**; no pocket meets a mortise, slot or kerf; a loose-tenoned or face-biscuited contact is never sent (`narrowSites`). **Joinery writes a loose tenon ONLY through
    `looseTenonPlan`/`applyLooseTenons`** (inv 71), at chosen contacts only; a skip is a note and repair feedback, never an introduced problem.
42. **A group move rounds the GROUP's min corner once and adds one delta
    (`moveGroupTo` → `translateBoards`); one selected part keeps the separate single-part
    path.** Do not unify them; do not round inside `translateBoards`. `selectionPatch` is
    the ONE writer of a user's selection change. A selection change mid-drag ends the
    gizmo's gesture and commits nothing. With `guideSelectionPatch` it is a PAIR, the ONE writer: parts OR guides
    (the rest: the full text). A group with a LEANING part rounds the delta instead (inv 57). `moveGroupTo`'s `moved` mask: an unmoved axis moves 0.
43. **Hidden-ness is view state with one gate, and a hide moves nothing.** The user's hide
    actions (parts and guides) go through `applyHidden` (one entry per run, the SAME `doc`, no autosave); `goToView` too, its own undo entry (its selection after the hide, through `selectionPatch`). `selectionPatch`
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
    Select; `setExplode` is the one writer. The UI lock is `EditLock`'s disabled `<fieldset>` around EDITING regions only; the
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
    Generate's schema stays byte-identical. Nominal names only on an EXACT section match across the grain, off Buying's footprint (none for end grain; metric: the same whole mm); drawings keep
    actual dimensions.
50. **`holes.ts` is the ONE place holes become geometry; `boardBodies` stays hole-free and
    convex. `holeFaults` is the ONE strict-rule decider.** An add is refused on any fault, an edit only
    when it ADDS one; a fault a later edit causes is KEPT, noted, never clamped. **`holeTilt.ts` is the ONE home of
    tilt math**; square rows keep their paths byte for byte. **A tilted row's faults are EXACT or CONSERVATIVE, never
    under-reported.** ONE homes: `legSockets.ts`, `boreRow`, `cutEntry` (square or TILTED: the full text; the recogniser: inv 66),
    `drawsAsBox`. **Generate and Refine AUTHOR holes through `holeWorld.ts`, the ONE converter.**
    **A curved part's mesh is WATERTIGHT**; a shaped part is ONE geometry (`partMesh`), never memoised on the shared bodies.
    **Rebuild performance breaks silently**; perf guards are the MINIMUM of 9 (`curvesPerf` repeats a round over its bound, at most 3), lowered only, never raised. **A HEAD:**
    `headReach`/`headProblem` the ONE homes; **a head and a tilt are refused TOGETHER**; **faults PER PIECE,
    exact for a counterbore, CONSERVATIVE for a countersink, never under-reported**. **Cam pairs: `camPartners` the ONE recogniser (by SHAPE), `holeFaults`' meets-hole search
    the ONE exemption site, an edit SEPARATING a pair refused; `camGroove` the ONE floor-window point home; `camJointPlan` the ONE planner, nothing stored; `camJoints` the ONE joined recogniser, `camJointStaleFrom` B's stale reader.**
51. **The section cut is view state with ONE writer (`setSection`), never in the document, undo or
    autosave** (a saved view copies it); reset only where `explode` is. One shared `THREE.Plane` clips on the GPU (no geometry
    rebuild). **Caps come only from `sectionCaps`** (board-local; bores subtracted). **Picking and snapping read only `keptBySection`**,
    guides exempt; cap snap points come only from `sectionSnapPointsFor` (drawn sharp lines crossing the plane, at an outline CORNER; a bore's centre cut across; none on a leaning part). Never hand out the local-cap cache's arrays. On the Plans sheet the section drawing comes
    only from `drawView`'s `section` option, always of the ASSEMBLED piece; a sheet with no section is byte-for-byte unchanged.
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
54. **`banding.ts` is the ONE place band numbers are computed**, numbers-only.
    **The model is the FINISHED size; the cut list prints the CORE**; bodies are untouched. **A faulted band
    adds nothing.** Authoring refuses an ADDED fault; a later one is KEPT. **Generate and Refine AUTHOR bands
    through `bandWorld.ts`, the ONE converter**, except on a part whose ORIGINAL had curves (invs 53, 56); `cornerRule`
    is always carried. A strip, tape run and glue line count only the VISIBLE run (`visibleRun`). A band-free document is byte for byte as before. The viewport paints
    a band by MOVING triangles, never by recolouring a slot; `glueLines` is the ONE glue-line geometry.
55. **`hardware.ts` is the ONE place hardware is counted** (`placementsOf`; hidden
    parts count). **Hardware never groups the cut list, never touches geometry, and every Definition copy carries
    it**; `hardware` is SHARED (inv 45). A selection's hardware is `selectionHardware`, here too. **`holderHardware` returns STORED arrays, never `resolveBoard`'s copy**. **A hole row's hardware is LINKED, never recognised:** an entry may name one of its part's
    rows (`row`), its `count` then PER HOLE, or per group of `per` holes (schema 55).
    **PROHIBITION: never store a linked count's product. `per group × ⌈row.count / per⌉` is computed only in `hardware.ts` (a group is `per` holes, absent = 1, rounded UP per row).** `edit()` prunes a link whose row is
    gone; links exist only on parts. **A BISCUIT type (ONE marked per size) is counted, not linked:** a derived `Biscuit joints` line from `biscuitJoints`, miter and face; a type is in use while any slot of its size is stored.
    **PROHIBITION: never store a biscuit count or any counted total; a biscuit type's count is computed only in `hardware.ts`, from `biscuitJoints`, and its size is declared on the slots, never recognised from their shape.**
    **A DOMINO type:** a derived `Domino joints` line of the pairs `dominoOf` calls Dominos. **PROHIBITION: never store a Domino count; it is computed only in `hardware.ts`, and its size is declared on the mortises, never recognised from their shape.**
    **A DOWEL type** (a diameter): a derived `Dowel joints` line, one per PAIR `dowelPairings` returns (one or more). **PROHIBITION: never store a dowel count; it is computed only in `hardware.ts`, from `dowelPairings`, and a dowel type's diameter is declared on the type, never recognised from a part's shape.**
    **A CAM type** (`cam: true`, ONE per document): a derived `Cam locks` line, one set per drilled fitting of every `camPairRows` pair, joined or not, every placement; added in the same edit by `addCamJoint` and the Cam lock preset, never linked. **PROHIBITION: never store a cam fitting count; it is computed only in `hardware.ts`, from `camPairRows`.** The Hinge cup links its type in ONE edit; no hole picker offers a counted type (`isCountedType`). A NEW marked type's price, pack size and (biscuit, cam) weight may be filled from the browser's remembered joint hardware, in `edit()` only (`withRememberedHardware`); never a count.

56. **Refine keeps a featured part's posture and rotation by ONE decision, `keptFrame`.** The carry (by flat name, in the ORIGINAL frame) lands before `migrateDocument` and before `linkByRole`. **PROHIBITION: do not `orient` a part with carried curves, carried profiles or carried bands, nor a part whose only frame features are holes, authored curves and/or authored profiles and bands whose returned box keeps every world extent's rank against the original's (ties allowed both ways) AND still has a smallest extent on the original's thickness axis unless that thickness was not the original's smallest and that axis is still a smallest among the axes the original tied with it (the ONE decision is `keptFrame` in `convertPart`), and do not move the carry after `migrateDocument` or `linkByRole`.**
    A leaning, tilted-row, round-tenoned or compound-cut part is KEPT exactly (`keepsExactly`); one in an assembly refuses
    Refine, as does a joined Refine. A box-jointed, dovetailed, headed, rect-tenoned, mortised, slotted, keyed or face-biscuited part is kept
    exactly with its ASSEMBLY whole (`keptWhole`, read ONLY at Refine's keep sites, never joining `cornerJointed` itself). A part
    DOWELLED to a kept part is kept too, with its Shape's users (`joinedKeep`, a fixed point; fu 682).

57. **A lean is placement, and `lean.ts` is its ONE home.** `Board.lean` (SHARED) stores turn-0 SLOPES, only when non-zero,
    only on an UPRIGHT part. **A lean-free document is byte for byte as before.** `position` stays the PRE-lean min corner;
    the lean turns about the PIVOT (the top's centre), which a resize keeps. **Mirrors flip it by `leanFlip` only.** Every
    part→world crossing composes it; extents come from `partBounds` (**a leaning part's pre-lean box is never presented as its
    extent**; no box fast path). Drags round the DELTA. Level the ends is automatic ONLY as the leg follow (a lean or section edit on a leg levelled before it; skipped, never refused). Checks extended, never weakened;
    joinery and Repair refuse, Refine keeps; the cut list ignores it.

58. **A round tenon is a STORED feature of a part's end, and `roundTenons.ts` is its ONE home**.
    `Board.tenons?` (at most one per end; a typed tenon never changes `length`). **A tenon-free part has NO `tenons` key — never `[]`, never
    `undefined` — and is byte for byte as before.** **`tenonFaults` is the ONE fault decider** (CONSERVATIVE): an add refuses any
    fault, an edit only an ADDED one, a later one is KEPT and noted; **a faulted tenon builds nothing** (`builtTenons`). A tenoned end is square or carries ONE end miter, the tip. **The joint**
    is `seatedIn` (every condition: `docs/invariants.md`; a HEADED, cam-pair or FAULTED bore seats nothing). **Support is never granted by proximity.** A stretcher is held by inv 39 (d) (inv 60).

59. **A lean may be SQUARE-SET (`square: true`): `leanMap` is `m = T`, never twisted**. A first
    lean is square-set; a Set change on a holed part is refused when τ ≠ 0. **A two-slope square-set leg's level ends are COMPOUND
    miters** (`across`, end miters only: the full text). A document without either is
    byte for byte as before. **Every reader is correct or refuses** (`hasCompoundCut` the ONE predicate).

60. **A stretcher is an ordinary part with two round tenons in two BLIND sockets; `stretchers.ts` is the ONE planner (Add, Fit);
    nothing about one is stored but a TYPED tenon depth** (a stretcher-free project is byte for
    byte as before; inv 39 (d) holds it). Its legs are FOUND every time. Its axis is EXACTLY axis-aligned; `L` and `S` round DOWN to
    the grid, socket depth UP to `tenonStep` (a typed depth bored EXACT); any socket fault refuses the WHOLE action, judged without the cam-pair exemption. Every refusal before `edit()`; ONE undo
    entry, none for a fitted rung's Fit. Fit re-fits the CLOSURE (every shape-mate too).

61. **A box joint is ORDINARY rectangular cuts; `boxJoints.ts` is the ONE layout, the ONE recogniser and the ONE planner, and they
    are each other's inverse** (box-joint-free is byte for byte as before). The recogniser reads SHAPE.
    **One layout per corner, exact complements to 1e-9**; compare PLANNED parameters, never recognised ones. **The write-back
    is `writeBackParts` (`keepWorld`), never `mapWorld`; its link post-condition refuses a split link.** Every refusal before `edit()`; ONE undo entry. **Joinery leaves the size and place of any box-jointed part alone; Refine keeps box-jointed parts
    and ASSEMBLIES whole; finger sets are claimed BEFORE the gate**; a joined Refine fixes every
    NEW site touching a kept part as BUTT and **(c)** returns the design UNJOINED when the
    re-join would change a kept part (`changedKept`; one not box-jointed or dovetailed may have joinery POCKETS re-cut). **PROHIBITION: do not claim finger sets after the gate, do not force a recorded joint into a
    kept part butt, and do not drop the (c) guard.** Every keep/leave-alone site reads `cornerJointed`. **Printing readers read the CORNER: `fingerCorners` is the ONE pairing; the partner never supplies a number; presence-only readers keep `fingerSets`.** **`boxJointMisfits` is THE misfit decider (the full text), notes only. PROHIBITION: never decide a box-joint misfit through `fingerCorners`, and never make it a check kind.** **A corner planner MOVES a part only through `kind.restored` (the misfit retry), never by proximity** (inv 62 too). **`meetsEnd` is THE orphan test (notes only); deciders keep ENGAGED corners; a restore keeps the face TOWARD the other part.**

62. **A dovetail is a STORED parametric feature of a part's end; `dovetails.ts` is the ONE fault decider (`dovetailFaults`),
    the ONE view-curve source and the ONE planner; the ONE layout is `dovetailLayout`,
    over the ONE J span `dovetailSpan`.** **A dovetail-free document is byte for byte as before: no `dovetails` key —
    never `[]`, never `undefined`**. **One layout per corner, an exact partition** (to 1e-9). **Authoring refuses ANY fault;
    a later one is KEPT and noted; a faulted dovetail builds NOTHING.** **Every reader is correct or refuses** (`notClear` the
    ONE clear predicate). Joinery leaves its size and place alone, Refine keeps it (and its assembly) whole, Repair never
    changes it. **`dovetailCornerStyle` is the ONE tails-side, lap, lip and edges decision**; a lap not inside the pin part
    refuses before any mutation. Re-plan keeps the stored count, pin width, tail side and kind. **`dovetailMisfits` is THE misfit decider; its readers are notes only, never a check kind.** A part is MOVED only through `kind.restored` (inv 61). Orphans: inv 61's `meetsEnd`. **`dovetailPartners` is the ONE set Remove takes.**

63. **`weight.ts` is the ONE place weight is computed**: the wood the MODEL keeps times the catalog's density, holes
    ignored, solid edging at its BAND's density. Every copy and hidden part counts; the cut list's WOOD total is exactly the sum
    of its groups. **Hardware is a separate term** (`hardwareWeight`, `hardwareTotals`' counts × a type's `weight`; never a Domino or dowel type), added by the project line, Plans and Properties only. **A material with no density, or a hardware type in use with no weight (or an unmarked biscuit size or cam pair), makes every total say it is partial and name it; nothing weighed reads
    `not known` — never a silent undercount.** `partMass` and every check never read density, except the tip check, ONLY through `tipDensities` (else by volume, byte for byte; the full text). **A JOINED slot's or kerf's
    wood comes off its part and its spline or key is weighed at its own `material`'s density** (`jointFills`, the ONE fills source); an EMPTY one only comes off, as does every fault-free BISCUIT slot (its biscuit is hardware); a
    loose tenon swaps EQUAL volumes at the tenon's material (inv 71), a round one its stadium section, exact. Buying's weights: `weightByMaterial` (the SAME terms, summing to `weightOf`), the stock BOUGHT only by `stockWeight`/`stockWeights` (the full text).

64. **`stretchPlan` is the ONE stretch decider** (preview and action); nothing stored. The min side is fixed;
    everything past the line moves `+δ` exactly. A spanning part grows on `d`, never on its thickness. Features follow their
    side one at a time through each kind's own rebase helper, or refuse. Every refusal before `edit()`; ONE undo entry.
    Copies and links refuse; they are never split. Write-back is keepWorld.
    **PROHIBITION: do not stretch a feature with `resizeEnd`'s rebase (it keeps far features in the world, which breaks every joint
    past the line), and do not let `writeBackParts` split a definition or a Shape silently.**

65. **A placed dimension stores WHAT it measures, never its value: two anchors and a world axis.** `placedDims.ts` holds the
    ONE resolver (`resolveAnchor`) and the ONE snap-point→anchor converter (`anchorFor`: `null` when the part is gone, never a
    silent `{at}`). A lattice anchor is a FRACTION of its part's size; other part anchors are LOCAL; guide or offset anchors are
    world points. A `part` is a hint resolved at read time, never repaired on load (inv 33); Group/Ungroup re-key it in the same
    edit. A detached anchor never re-attaches to another part; a detached dimension is drawn nowhere, and the list and the sheet
    SAY so. Dimension-free sheets and drawings are byte for byte as before. **PROHIBITION: never store a dimension's value, and
    never resolve an anchor anywhere but `resolveAnchor`.**

66. **An apron is an ordinary `on-edge` part with end miters and single-hole dowel rows; `aprons.ts` is the ONE planner (Add apron, Fit);
    nothing about one is stored.** Its length is EXACT. **`dowelJoints.ts` is THE dowel-joint recogniser;
    `cutEntry` the ONE recogniser of a bore entering through an end cut's face** (inv 50); **`dowelPlan` is
    the ONE planner of Dowel the miters** (pairs ASSERTED against `dowelJoints`); `dowelAgainPlan`/`removeDowelsPlan` (`dowelAgain.ts`) the Again/Remove homes (Remove takes pairs whole and never splits a Shape; the rest: the full text). Dowel-free is byte for byte as before, but for
    inv 50's entering bore. Every refusal before `edit()`; ONE undo entry, none for a fitted apron's Fit; Fit re-fits the
    CLOSURE, which holds ONE joint kind, an apron reversed along its run in its OWN direction: only an axis swing refuses.
    **A LOOSE apron**: Add's `Loose tenon` joint frames the apron, then joins BOTH contacts through `looseTenonPlan` (never a
    second layout), ALL OR NOTHING; legs in a copied assembly get it IN the assembly. LINKED legs: a UNION in the Shape (the full text). `apronOf` reads loose pairs ONLY from `looseTenonJoints` and
    throws on a loose end without `doc`. Fit keeps the apron's mortises EXACTLY and moves each used leg mortise IN PLACE;
    never another apron's pair, never a cut tenon's claim; the recogniser ASSERTED.

67. **A rect tenon and a mortise are STORED features; `rectTenons.ts` and `mortises.ts` are each one's ONE home and ONE
    fault decider; `seatedInMortise` is the ONE recogniser.** Joinery leaves both alone (inv 41; it may loose-tenon them, inv 71). A project with neither is byte for byte as before (no key, never `[]` or `undefined`). A
    tenon is BUILT inside the stock and a faulted one builds NOTHING; the mortise is hole-like (NOT in the bodies), faults
    CONSERVATIVE (a curve or profile by the rect cuts' rule, closed at the floor and open in plane, fu 1023); a through mortise stores NO `depth`. `mortiseFit.ts` the ONE fitting planner, `stepUsable` the ONE haunch-step test. One joint per mortise across kinds. **ONE exemption: the step piece may break out through the receiver's END and nowhere else.** **PROHIBITION: do not widen the exemption to a second face or to the main piece, and do not drop it from `off-flat`'s mouth tests.** **PROHIBITION: a haunched tenon seats ONLY in a stepped mortise on the `width ↔ long` pairing, and a stepped mortise seats ONLY a haunched tenon; never relax either half, and never plan a plain mortise for a haunched tenon.**
    **ROUND ENDS**: `ends: 'round'` (shop-made only) or any Domino; `roundEnded` the ONE predicate (never tilted), `stadiumRings` the ONE stadium home. Faults, pairs and overlaps JUDGE the rectangle; everything drawn or cut away reads the stadium (`mortisePrism` is the DRAWN prism); **PROHIBITION: never judge a fault, a pair or an overlap on the stadium, and never draw or cut a round-ended mortise as its rectangle.**
    **ROUND CUT TENONS**: `RectTenon.ends: 'round'`; `tenonHalfSpaces` the ONE section home (the haunch reads the rectangle); tenon faults judge the rectangle, `round-haunch` a fault. Seating and the `round-shape` fault: the full text. **PROHIBITION: never let a round tenon seat in a square mortise or a square tenon in a round one, and never judge a tenon fault on the stadium.**

68. **A miter slot is a STORED feature of a part's mitered end; `miterSlots.ts` is its ONE home, `miterSlotFaults` its ONE fault
    decider (CONSERVATIVE), `splineJoints` the ONE recogniser and `splinePlan` the ONE planner.** Slot-free is byte
    for byte as before (no key, never `[]` or `undefined`). Hole-like; **every list kept canonical** (`withMiterSlots`; the mirror and copies keep order). Authoring refuses
    ANY fault, an edit one it ADDS (a band type's thickness edit too, for slots, kerfs, face slots and mortises: fu 781); a later fault is KEPT and noted; a curve or profile TOUCHING meets (fu 780); a faulted slot joins nothing; never joined by
    proximity. Joinery leaves a slotted part alone; no pocket meets a slot (inv 41). The spline is DERIVED, never stored; its blank ROUNDED UP. `material?`: on both slots of a pair or neither. **THROUGH:** `isThroughSlot` the ONE predicate, `slotPrism` the ONE reader; its rule is gated on the flag. **PROHIBITION: do not widen inv 67's haunch exemption, or any existing fault rule, to let a through slot pass: the through rule
    is gated on the flag, the width-face exemption is the WIDTH zero-skin clause only, and the region waiver is for rectangular cuts only.**
    **PROHIBITION: never store a through slot's run (`station`, `long`) and never pair a through slot with a stopped one (C3).**
    **BISCUIT slot (`biscuit?`):** a STOPPED slot (never through, no `material`) whose floor is a MINOR circular arc; `isBiscuitSlot` the ONE
    predicate, `biscuitLens` the ONE reader. **PROHIBITION: do not read a biscuit slot's floor as flat where anything is drawn or cut away, and do not judge it on the drawn lens: the judged (circumscribed) lens is read by every fault test, the drawn (inscribed) lens by everything drawn or cut away, and `biscuitLens` is the ONE reader of both.** **PROHIBITION: do not widen any existing fault rule (an exemption, a zero-skin clause, a waiver) to let a biscuit slot pass, and do not exempt any judged vertex from the floor test: every vertex of the judged lens, the chord ends included, is a FLOOR vertex (R5).**
    `biscuitJoints` is THE recogniser. **PROHIBITION: never pair a biscuit slot with a spline slot or with a biscuit slot of another size, and never let `splineJoints` return a biscuit pair.**
    `biscuitPlan` the ONE planner; Auto NEVER picks FF or H9; `allowanceFor` the ONE stop-allowance rule; `biscuitAgainPlan` and
    `removeBiscuitsPlan(…, 'miter')` the ONE Again/Remove homes; `splineAgainPlan`/`removeSplinesPlan` the spline ones (`miterAgain.ts`); Again changes a corner's kind or material only on an explicit choice; `As now` (`KEEP`) keeps them. Across is a planner input written as `inset` (case corners only), never stored. **Doubled rows are symmetric, share one run, one set of stations and one size, keep a web of at least `WEB`, and are confirmed slot by slot by the ONE decider; the single row is byte for byte as before.**

69. **A miter key kerf is a STORED feature of a part's mitered end; `miterKeys.ts` its ONE home (`keyPrism` the ONE geometry
    reader), `miterKeyFaults` its ONE decider (CONSERVATIVE, plain containment, NO zero-skin rule), `keyJoints`
    the ONE recogniser and `keyPlan` the ONE planner** (`keyAgainPlan`/`removeKeysPlan` the Again/Remove homes; Key again's material likewise, fu 792). Key-free is byte for byte as before (no key, never `[]` or `undefined`).
    Otherwise as inv 68 (hole-like, `withMiterKeys`, left alone by joinery). A kerf follows the corner's EDGE; never a scarf. The key is DERIVED; its
    blank is listed rounded UP, weighed at its material only when one is stored.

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

## Commands

```bash
npm install
npm run dev        # Vite dev server; use --port <n> to avoid collisions
npm test           # Vitest, currently 19292 tests (3 todo) across 651 files (timing guards: re-run quiet)
npm run build      # tsc -b && eslint src && vite build — the typecheck and hooks gate (D11; `npm run lint:deps` reports only)
```

`npm test` does **not** typecheck; run `npm run build` before claiming anything compiles.

## Open follow-ups

**`docs/follow-ups.md` is authoritative** (1–1047). Every entry's LAST `**Status:**` line governs
(numbers 24, 25, 97, 131, 157, 158 each name two entries, never renumber).
When an entry's status changes, change it here too; read an entry whole.

- **Indexes in `docs/follow-ups.md`:** "Feature-sized set"; "Owed to the user (index)"; "Open, per round (index)".
- **Open by decision:** ask first: 389; 349 FIXED 2026-12-12 (branch `cap-snaps`); 417 FIXED and DEPLOYED 2026-12-11 (`f1d36891`); do not re-open unasked: 163's residue, 431. Full set: `docs/follow-ups.md`, "Open by decision (index)".
- **Read before touching:** 26a before the viewport; invs 38, 41 and fu 180–206 before `generate/joints/`; 322 before any
  `DESIGN_SCHEMA` change; 76 (hatch vs cross-hatch: the legend carries it).

## Deployment

Static files served by nginx from a multi-stage image (`docker compose up -d --build`). Base images are pinned by tag and digest: a refresh is a deliberate edit (steps in the `Dockerfile`).
No bind mounts, volumes or `.env`. Scaffolding: `docs/module-map.md`.
**Everything host-specific is in `DEPLOYMENT.local.md` (gitignored); read it
before deploying.** Verify per the deployment rule above.

## Working agreements

- Build incrementally: small v1, then widen. Prefer shipping a narrow thing that works.
- Design docs: `docs/superpowers/specs/<date>-sloyd-<slug>-design.md` (plans beside them; live checks
  `docs/browser-verification-<slug>.md`); read the latest before changing behaviour.
- **No pull requests.** Commit to `master`, or branch and merge locally
  (`git merge --no-ff`, verify the merged tree, delete the branch).
- TDD where it pays; `units` is tested hardest (wrong measurements waste lumber). **The r3f
  viewport has no unit tests by design — verify it in a real browser.**
- A review finding that conflicts with a plan or spec is a human decision; don't resolve it
  silently either way.
- Prefer closing latent bugs over deferring them, including future-platform ones.
- **Plan-, spec-, brief- and reviewer-supplied code and justifications have been wrong
  more than ten times** (fixtures passing for the wrong reason, bounds derived from the code
  under test, constants whose justification doesn't reproduce). Fix the code, not the
  expectation; escalate when an expectation itself looks wrong.
- **Mutate the test, don't just run it**, for anything justified by an ordering, a refusal
  or a "cannot exceed" property.
- **A remedy a follow-up NAMES is a hypothesis.** Ask: is it possible, is the problem
  reachable, does it address the actual cause? Measure before adopting.
- **This file is the rules; `docs/history.md` is the record.** When a round ships: update the
  Status block's production line and rollback line, and `docs/rounds.md`'s rollback table (no per-round bullets
  here — they go in `docs/rounds.md`'s Status log, with a row in its table); write a new invariant or a change to one
  in FULL in `docs/invariants.md` and CONDENSED here (every PROHIBITION verbatim in both); keep
  `docs/module-map.md` and `docs/versioning.md` current. Put the narrative in `docs/history.md`.
  Keep this file under ~60KB: when it grows, move detail out, not rules.
