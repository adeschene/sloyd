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

- **Production: `23c8dc4e` (merge of `tenons-r10`), bundle `index-D_TFajmo.js`, CSS `index-QzqspeGu.css`, SCHEMA 44** (code review R10 and S3, fu 881, deployed 2026-11-24; detail: `docs/rounds.md`).
- **Rollback:** to `eaf1de18` (brings back R10's defects), `8735984d` (R9's print defects), `d3219460` (the cleat-strip false flag), `ceb1ba78` (the mutual lap) or any build back to `366547dd` is free (no schema change) — but one before `5433d84c` re-saves every project it opens (L3); the nearest refusing boundary is `9f20152f` (schema 43): export first. Bundles, reasons, older boundaries: `docs/rounds.md`; runbook: `DEPLOYMENT.local.md`.
- **NEXT (2026-11-24):** R11 (`docs/code-review-2026-11-22.md` §5); owed: fu 879's sliver rest and one-level cycles (ask first), the hangs clauses' copy review; fu 877 F1, F3 and fu 872 (d) ask first. Other work: `docs/rounds.md`.
- **The deployed commit trails `HEAD`** (docs-only commits are not unreleased work): check what a later commit touches before reading `git log` as pending.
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
rather than assumed. On the DEV server, test projects a check creates are LEFT in place (the user's ruling, 2026-10-17); never clear the dev profile wholesale either (it holds the user's API key and projects). Paid Generate/joinery runs for testing are approved up to 10 per feature
without asking (the user's ruling, 2026-10-22); ask before an 11th. The key never goes into chat or a committed file.

**Rollback cost is a schema question.** Rolling back past a schema bump strands every project saved since;
export first. A round with no schema change costs nothing to roll back.

## Architecture

Static single-page app. No server, no database, no backend API, no env vars. **One
outbound call**: Generate/joinery call `api.anthropic.com` from the browser with the
user's own key, stored only in `sloyd.llm.v1`; the CSP's
`connect-src` allows only that origin.

**The plain-JSON document is the source of truth; the Three.js scene is derived from it
and is never authoritative.** A document is
`{ version, name, units, stock, guides, boards, instances, definitions, shapes, materials, bandTypes, hardwareTypes, hardware, views, dimensions }`.
Dragging computes a number, writes it to the document, and the scene re-renders — never
the reverse. That keeps undo, save/load and export simple. **A board's `position` is its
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
   store, import `document` directly; `panels` also imports the `storage` singleton.

**The `→ units` edge rule: a module imports `units` when it produces a string a person
reads off the page, and not otherwise.** Which files take it: `docs/module-map.md` ("The `→ units` edge, file by file"); do not generalise to "everything under
`document` imports `formatLength`". A TYPE-only import of `Units` is not an edge, nor is `gridDensity.ts`' `isMetric`.

**Storage seam:** all persistence — autosave, export, import — goes through
`StorageAdapter`, imported only from `storage/index.ts` (fu 8; `storage/seam.test.ts` guards it). Nothing else touches
`localStorage` or the filesystem; a desktop build would be a second implementation.

### Versioning

Every load path (open, import, autosave-restore) runs `migrateDocument` before the
document is trusted. `CURRENT_VERSION` is **44** (deployed 2026-11-10; FF and H9 biscuit sizes; each step and its harm one version back: `docs/versioning.md`). Steps run one version at a time, in
order, on RAW data before `validateBoard` (inv 11) — except v10→v11 and v11→v12, which run after.
The step table (what each step adds, validates, drops, refuses; the harm one version back) is `docs/versioning.md`;
update it with every bump.

- **A bump exists for the refusal gate, not for upgrading** — absent fields default
  regardless. Argue *your* field's harm; don't inherit another bump's argument. A content-keyed
  refusal (an unknown kind or segment type) needs no bump.
- **v8's and v12's steps are NOT idempotent** (they mirror): the `d.version < 8` and `d.version < 12` guards stop a re-mirror on every load.
- **v10→v11 runs after validation**, guarded by `d.version < 11`, before `repairTree` (`docs/versioning.md`); `link` is read only below v11. `validateShapes`' drops and `repairTree` run on every load (inv 46).
- **Size limits** (R7, D3): `caps.ts` `capFault` refuses a file past them before `repairTree`; the store refuses an edit that would cross one and `createProject` a project past one (never save what cannot open). Values: `docs/versioning.md`.
- A malformed entry is DROPPED; a faulted but well-formed one is KEPT (holes, curves, profiles,
  bands, and rectangular cuts since R4 (C), alike).

## Where things live

The annotated tree, file by file, is `docs/module-map.md` — keep it current when a file is added
or its role changes; where a file's own doc comment is its single source of truth, **read it there.** The ONE homes:

| Concern | Home |
|---|---|
| lengths ↔ text | `units/length.ts` (inv 52); nominal names `units/nominal.ts` |
| schema, load, migrate, ids | `document/types.ts`, `document.ts` (inv 11, 33), `ids.ts` |
| turns, extents | `document/geometry.ts` `axisFrame` (inv 44, 2) |
| composition, walk, write-back | `frames.ts`, `tree.ts`, `treeEdit.ts` (inv 46) |
| shapes / links | `shapes.ts`, `links.ts`, `linksToShapes.ts` (inv 45) |
| rectangular cuts | `cuts.ts` (inv 40) |
| angle cuts | `angleCuts.ts`; AI `angleWorld.ts` / `taperWorld.ts` (inv 48, 59) |
| holes | `holes.ts`, `holeFaults.ts`, tilt `holeTilt.ts`, `holeRebase.ts`, `legSockets.ts`, stretchers `stretchers.ts`; cam `camBolt.ts` `camPartners`, `camJoint.ts`; AI `holeWorld.ts` (inv 50, 60) |
| curves | `curves.ts`; AI `curveWorld.ts`, `curveDesignFaults.ts` (inv 53) |
| edge profiles | `profiles.ts`, `profilePath.ts`, `sweep.ts` and kin; AI `profileWorld.ts` (inv 48, 53) |
| hardware | `hardwareModel.ts`, `hardware.ts` (inv 55) |
| edge banding | `bandModel.ts`, `banding.ts`; AI `bandWorld.ts` (inv 54) |
| box joints | `boxJoints.ts`, `boxJointText.ts`, `resizeEnd.ts`; write-back `treeEdit.ts` `writeBackParts`; Refine/Repair `fingerClaim.ts` (inv 61) |
| corner joints (shared) | `cornerPlan.ts`; keep predicate `leanKeep.ts` `cornerJointed`; `jointClear.ts`, `jointOverlap.ts` (inv 61, 62) |
| dovetails | `dovetails.ts`, layout and J span `dovetailModel.ts` (`dovetailSpan`), `cornerPlan.ts` (inv 62) |
| lean | `lean.ts`, `levelEnds.ts`, `worldBounds.ts` (inv 57, 59) |
| aprons, dowel joints | `aprons.ts` (both joints), `apronText.ts`; `dowelJoints.ts`; entering bore `holeFaults.ts` `cutEntry` (inv 66) |
| rect tenons, mortises | `rectTenons.ts`, `mortises.ts`; the joint `mortiseJoints.ts`; hand grow `tenonGrow.ts`, fit `mortiseFit.ts`; text `rectTenonText.ts` (inv 67) |
| miter slots, splines | `miterSlots.ts`, `miterSlotFaults.ts` (`throughSlotPieces`); joint, planner, halves `splines.ts`; text `splineText.ts`; `hulls.ts`; `panels/SplineMiters.tsx` (inv 68) |
| dowelled miters | `dowelledMiters.ts`, `dowelText.ts`; `panels/DowelMiters.tsx` (inv 50, 66) |
| miter keys | `miterKeys.ts` (`keyPrism`), `miterKeyFaults.ts`; joint, planner, halves `keyedMiters.ts`; text `keyText.ts`; `panels/KeyMiters.tsx` (inv 69) |
| biscuits |  size table `biscuitModel.ts`; stop allowance `splines.ts` `allowanceFor`; lens `miterSlots.ts` `biscuitLens`; joint `splines.ts` `biscuitJoints`; planner, again, remove `biscuits.ts`; text `biscuitText.ts`; count `hardware.ts`; two rows `biscuitRows.ts`; Plans key `slotJointKeys.ts`; `panels/BiscuitMiters.tsx` (invs 55, 68; helpers: `docs/module-map.md`) |
| butt biscuits | `biscuitSlots.ts` (`stockFace`), decider `biscuitSlotFaults.ts`; lens core `miterSlots.ts` `lensOn`; `meets` `miterSlotFaults.ts` `slotMeets`; joint `biscuitJoints`; planner, again, remove `biscuits.ts`; `panels/BiscuitJoints.tsx` (inv 70; helpers: `docs/module-map.md`) |
| round tenons, the joint | `roundTenons.ts`, `tenonJoints.ts`, `tenonText.ts`; tolerances `checkTolerances.ts` (inv 58) |
| bodies and edges | `bodies.ts`, `seams.ts`, `outline.ts` (inv 16, 48) |
| refusals of joinery/Repair; Refine's carry | `featureCarry.ts` (inv 56), `joints/tapers.ts` `joineryRefusal` |
| cut list, nesting, Buying | `cutlist.ts`, `nesting.ts`, `purchase.ts` (glue-ups `gluePlan`), `materials.ts` (inv 18, 19, 22, 23, 49) |
| align / space evenly | `align.ts`, `alignText.ts`; store `alignItems`, `distributeItems`; `panels/AlignSection.tsx` (inv 25) |
| stretch (parametric resize) | `stretch.ts` `stretchPlan`, `stretchPart.ts`, `cuts.ts` `stretchCut`, `stretchText.ts`; `panels/StretchSection.tsx` (inv 64) |
| part labels | `labels.ts` (strings, sticker geometry), `panels/LabelsSheet.tsx` |
| construction lines | `lineModel.ts`, `snapPoints.ts`, `lineFaces.ts`, `visibleGuides`, store `moveGuideLine` (invs 24, 25) |
| placed dimensions | `placedDims.ts`, `planDims.ts` `packPlaced` (inv 65); live sizes `viewport/liveDims.ts` (fu 258) |
| saved views | `document/views.ts`, `viewCamera.ts`, `ViewsFooter.tsx` (invs 43, 47) |
| weight | `weight.ts`; text `units/quantity.ts` (inv 63) |
| drawings | `drawing.ts` `drawView` (inv 47), `plans.ts`, `section.ts` (inv 51) |
| X-ray view | store `xray`/`setXray` (view state), `viewport/xray.ts` `fadedFor`, `ViewportControls.tsx` |
| design checks / AI | `designCheck.ts` (inv 38, 39), `generated.ts`, `generate/` (inv 41) |
| state | `store/store.ts` (inv 4, 24, 34, 42–47), `visibility.ts` (inv 43) |
| persistence | `storage/` only, through `storage/index.ts` (invs 7, 29–31) |
| viewport | `viewport/` — NO unit tests by design except the pure helpers and perf/watertight guards |
| panels | `panels/` — one section per feature, each over a pure refusal module |

**Test-only modules** (never import one — it re-registers its suite): the `*Fixtures.ts` and `*Fixture.ts` files, `meshCases.ts`, `holesSquareCases.ts`; list in `docs/module-map.md`.

### Per-file rules not covered by an invariant

**Rules, kept in full in `docs/module-map.md` ("Per-file rules") — read a file's entry there before editing it** (the file list heads that section). A new one goes there.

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
   must write nothing on an untouched blur; its test asserts the error state too.
6. **`add_header` does not merge across nginx levels** — `security-headers.conf` is
   `include`d in every block.
7. **`autoSave` must never throw**; it reports via `storage.available`.
8. **Names are unique among SIBLINGS** (the parts and assemblies of one container),
   enforced at add, duplicate, the name commit, Group, Ungroup and `migrateDocument`. Any
   new call site adding a part passes its name through `uniqueName`. New assemblies are
   `Assembly N`. **The separator glyph `›` is reserved: `cleanName` turns it into `>` where a
   name is WRITTEN (`renameItem`, Generate), and PROHIBITION: never in `uniqueName`,
   `dedupeNames` or on load** (why: the full text, fu 227).
9. **`NameField` commits once, on blur or Enter — never per keystroke**; an emptied name
   reverts; `onCommit` returns the *stored* name.
10. **The gizmo clamp writes `size` before `updateMatrixWorld`, never `handle.scale`
    after**; two-sided, with a floor (`GIZMO_MIN_CAP_INCHES`).
11. **Migration steps run on raw data, before `validateBoard`, in version order**, because
    the validator's fallbacks are legal-but-wrong values. Upgrade first, validate second
    (the exceptions, v10→v11 and v11→v12, are in Versioning).
12. **Grain textures are cached and never disposed; per-board variation lives in the `uv`
    attribute, never on the texture.** Offset is zeroed on a `fit` axis.
13. *Retired in v3* (the reason: `docs/invariants.md`). Number kept.
14. **`bandRadius` is `hypot(d, k·delta)`**; u is seamless by that, v by folding about the
    pith line. `grainTexture.ts`'s `woodCut` comment is the statement — agree with it.
15. **Anything memoising on what `boardUVs` reads keys on `boardUVSignature`, never a
    hand-written field list.** The signature is the same for every solid of a board, so
    don't cache per solid on it alone. A dep entry over a value nothing subscribes to is
    the same failure. It includes every hole row and curve. Bands are NOT in it: BoardMesh's memos add
    `bandViewSignature`, because a band type edit keeps the board object.
16. **Edge lines come from `boardEdges` (`edgesOf`'s three-way choice), not from the solids. A marker or line must sit on a feature that is actually drawn.** No facet lines: a
    hole draws rims, never wall facets; a curve its outline, a through line only at a SHARP vertex; a stopped profile's run-out, a swept profile and
    a round tenon's round side draw none. **A run-out joins only faces of its own path end**. **The fast swept edge path skips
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
25. **Exact moves are never rounded to the drag grid (`SNAP_INCHES`, or 1 mm in a metric project — `snapToGrid`)**: snap move, click-placed guide, a crossing of two AXIS lines, a typed line edit and an axis line's hit on a square face (the plane's own constant),
    ray-typed guide, axis-placed guide, copy in a row (k·step from the original), align and space evenly (from the first, never a running position), stretch (`δ` once, inv 64). Round what a free drag produced, nothing else; a free drag of a LEANING part
    rounds the DELTA, never a corner (`dragTarget`, inv 57). **A drag rounds only the axes it MOVED; an unmoved axis stays exact, and a still press writes nothing** (D5).
26. **`grabbed` is a `BoardSnapPoint`**, so a guide-owned grab cannot be constructed. Do
    not add a runtime owner-type guard to `commitSnapMove`; the self-snap guard's
    `target.owner.type === 'board'` check is real and stays. `tapeAnchor`/`tapeHover` are
    wide `SnapPoint`s on purpose.
27. **Every window-level shortcut lives in `App`'s ONE keydown effect; any new `window`
    listener takes the modal flag (`modalOpen`) explicitly**, because `inert` cannot reach
    a window listener. `Viewport` gets it as `shortcutsSuspended`. The modifier test is
    part of the condition, not an early return, or Ctrl+Z is swallowed. `TapeReadout`'s own
    X/Y/Z branch is forced, not redundant.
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
    `docs/invariants.md`. `/` in an id is re-minted, except a band or hardware type's (`takeRefId`: uses reference it; L8). A guide with no id is dropped; a construction line (axis or oblique) shares `guides`' scope. Face biscuit slots share ONE scope per part with `miterSlots` (inv 70).
    References (`Instance.definition`, `ShapedBoard.shape`) are resolved by DROPPING the
    duplicate or the dangling part, never by re-minting. A future field pointing at a board by id
    breaks the single-pass repair — except `views[].hidden`, a hint never repaired, and so is a placed dimension's `part` (inv 65).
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
    slots (spline or biscuit, miter or face) and kerfs of a recognised joint (invs 58, 66–70). **A built tenon's wood, tip included, is never a contact.**
    A LEANING part's only contacts are its LEVEL faces (±Y within 1e-9).
39. **Support means HELD: every part off the floor is resting, between (≥ 50% coverage of
    both faces of X or Z) or lapped (a broad face; a top contact only under the stated
    one-level conditions), and the piece must not tip.** **PROHIBITION: do not drop (c),
    the coverage threshold, or either half of the top-face clause.** One fault, one report.
    `groundedSet` is the ONE grounding walk. **Held WITHOUT me (D6):** in the outer test, (a)'s part below counts only if it reaches the floor
    without the part, and (c)'s SIDE lap only under the top-face guard; the inner one-level test stays unguarded, and when (c)'s side lap or (d) asks it, a top contact counts if the part above reaches the floor without both parts and is held without the partner (`innerTop`, R8b: the cleat under a top); the top-face clause's own inner test is as before. A LEANING part is supported only by RESTING on
    its level faces, or by a joint (d): nothing is held "between" or lapped onto one; an unlevelled one is not grounded. **(d) JOINED (inv 58): a seated tenon (or a dowel, mortise, spline, key or biscuit joint, miter or face, invs 66–70) holds either of its two
    parts, ONLY toward the floor** (`groundedWithout(i)`), any part, no coverage threshold; in the outer test NOT by a partner held only THROUGH the part (held with it, not without it, one level: N1-d, T7g amended; a partner that hangs anyway still holds, so the peg in a hanging shelf is not blamed).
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
    parts BEFORE `runJoinery` (inv 56); a conflicting joined Refine comes back UNJOINED, never joined over it.
42. **A group move rounds the GROUP's min corner once and adds one delta
    (`moveGroupTo` → `translateBoards`); one selected part keeps the separate single-part
    path.** Do not unify them; do not round inside `translateBoards`. `selectionPatch` is
    the ONE writer of a user's selection change. A selection change mid-drag ends the
    gizmo's gesture and commits nothing. With `guideSelectionPatch` it is a PAIR, the ONE writer: parts OR guides
    (the rest: the full text). A group with a LEANING part rounds the delta instead (inv 57). `moveGroupTo`'s `moved` mask: an unmoved axis moves 0 (D5).
43. **Hidden-ness is view state with one gate, and a hide moves nothing.** The user's hide
    actions (parts and guides) go through `applyHidden` (one entry per run, the SAME `doc`, no autosave); `goToView` too, its own undo entry. `selectionPatch`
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
    equality by `sameShared` only — never loosen it; `linkPlan` the ONE Link decider. Shared-field edits are written to the
    Shape. A one-user shape dissolves. **`Board.link`, `repairLinks`, `dissolveSingletons` and `mates` propagation must not
    come back.** `mirrored` is OWN; `lean`, `tenons`, `dovetails`, `rectTenons`, `mortises`, `miterSlots`, `miterKeys` and `biscuitSlots` are SHARED (an empty list is a removal, never stored),
    and a shape-mate's patch never carries any of them.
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
    explode offset is a render-time translation, never written back. **Drawings:** `drawView` takes lines from `boardEdges`
    and `holeDrawingSegments`, occluders from the HOLE-FREE `worldBodies` (ONE exception: a head's inner ring seen into the head along its axis is not hidden by its own part, R9); ONE facing test (`EDGE_ON`). Non-curved drawings
    are byte-for-byte unchanged (`drawingIdentity`).
48. **`boardBodies` is the ONE place angle cuts, curves, profiles, round tenons, dovetails and rect tenons become geometry, and bodies
    stay CONVEX; `pocketCells` is stock minus RECTANGULAR cuts only.** Anything that draws, edges,
    occludes or probes reads bodies (through `partGeometry`); anything that describes or joins
    rectangular cuts stays on `pocketCells`. A body no feature touches keeps its object/bytes. **A SWEPT profile's
    kept wood is BUILT, never its waste subtracted.** **The design schema defines part, direction and `vec3` ONCE in
    `$defs`; angle kinds and curves share ONE item shape (`angles`); a new design-form feature joins an existing item shape
    where it can — each new SHAPE costs grammar (fu 322).** The wire form is not the internal form (`toWireDesign`).
49. **A custom material's KIND is in its id** (`m-s-…`, `m-v-…`, `m-p-…`); a stored `kind` that
    disagrees drops the entry, and nothing may change a stored material's kind. Label, colour,
    sheet size and density come only from a `MaterialCatalog` (`catalogOf(doc)`) — no global registry. **A
    document carries exactly the custom materials its parts, shapes and band types use**
    (`pruneMaterials` on load and in `edit()`); every path that makes a project from another carries them.
    Generate's schema stays byte-identical. Nominal names only on an EXACT section match (metric: the same whole mm); drawings keep
    actual dimensions.
50. **`holes.ts` is the ONE place holes become geometry; `boardBodies` stays hole-free and
    convex. `holeFaults` is the ONE strict-rule decider.** An add is refused on any fault, an edit only
    when it ADDS one; a fault a later edit causes is KEPT, noted, never clamped. **`holeTilt.ts` is the ONE home of
    tilt math**; square rows keep their paths byte for byte. **A tilted row's faults are EXACT or CONSERVATIVE, never
    under-reported.** ONE homes: `legSockets.ts` (sockets), `boreRow` (bore core), `cutEntry` (a bore entering through
    an end cut's face: a TILTED one judged on its wood piece, never the stored mouth; slot, kerf and mortise deciders read the
    stored mouth, CONSERVATIVE; the square branch byte for byte), `drawsAsBox` (BoxGeometry routing). **Generate and
    Refine AUTHOR holes through `holeWorld.ts`, the ONE converter** (untouched rows EXACT; a strict model fault KEPT and flagged).
    **A curved part's mesh is WATERTIGHT**; a shaped part is ONE geometry (`partMesh`), never memoised on the shared bodies.
    **Rebuild performance breaks silently**; perf guards are the MINIMUM of 9, lowered only, never raised. **A HEAD:**
    `headReach`/`headProblem` the ONE depth/legality homes; **a head and a tilt are refused TOGETHER**; **faults PER PIECE,
    exact for a counterbore, CONSERVATIVE for a countersink, never under-reported**. **Cam pairs: `camPartners` the ONE
    recogniser (by SHAPE), `holeFaults`' meets-hole search the ONE exemption site, an edit SEPARATING a pair refused;
    `camJointPlan` the ONE two-part planner, nothing stored.**
51. **The section cut is view state with ONE writer (`setSection`), never in the document, undo or
    autosave** (a saved view copies it); reset only where `explode` is. One shared `THREE.Plane` clips on the GPU (no geometry
    rebuild). **Caps come only from `sectionCaps`** (board-local; bores subtracted). **Picking and snapping read only `keptBySection`**,
    guides exempt. Never hand out the local-cap cache's arrays. On the Plans sheet the section drawing comes
    only from `drawView`'s `section` option, always of the ASSEMBLED piece; a sheet with no section is byte-for-byte unchanged.
52. **A length becomes text — and text becomes a length — only through `units/length.ts`, with the
    DOCUMENT's own `Units`.** Stored values are inches always; a units switch moves no number.
    Imperial output is byte-for-byte as before (one ruled change). Metric: whole mm, a bare
    typed number is mm, holes to 0.1 mm via `holeLengthText`, free drags via `snapToGrid`. Imperial on
    purpose: trade sizes, Generate's limits, model-facing text. Drawings read BARE mm with one `Dimensions in mm` note.
53. **`curves.ts` is the ONE place curves become outlines; `curveFaults` is the ONE fault decider.**
    A `CurveCut` is a closed WASTE outline of lines and MINOR arcs (`rise` OR `radius`, the other
    derived, never written back). Authoring refuses an ADDED fault; one a resize causes is KEPT and
    noted. **A curved part's edges are BUILT.** **Every edit is refused when an arc would pass a half circle.** An unknown
    segment `type` refuses the document. **Edge profiles are stored as `ProfileCut`s and every reader goes through
    `geometryBoard`** (the ONE straight-fallback decision); `profileFaults` the ONE profile fault decider, `profilePath.ts`
    the ONE path home; an edit that ADDS a fault to ANY profile is refused. **Generate and Refine AUTHOR curves and profiles
    through `curveWorld.ts` and `profileWorld.ts`, the ONE converters** (untouched ones return EXACTLY; a strict fault is
    KEPT and fed back); what Refine carries is decided once on the ORIGINAL (`carriedFeatures`).
54. **`banding.ts` is the ONE place band numbers are computed**, numbers-only.
    **The model is the FINISHED size; the cut list prints the CORE**; bodies are untouched. **A faulted band
    adds nothing.** Authoring refuses an ADDED fault; a later one is KEPT. **Generate and Refine AUTHOR bands
    through `bandWorld.ts`, the ONE converter**, except on a part whose ORIGINAL had curves (invs 53, 56); `cornerRule`
    is always carried. A strip, tape run and glue line count only the VISIBLE run (`visibleRun`). A band-free document is byte for byte as before. The viewport paints
    a band by MOVING triangles, never by recolouring a slot; `glueLines` is the ONE glue-line geometry.
55. **`hardware.ts` is the ONE place hardware is counted** (`placementsOf`; hidden
    parts count). **Hardware never groups the cut list, never touches geometry, and every Definition copy carries
    it**; `hardware` is SHARED (inv 45). **`holderHardware` returns STORED arrays, never `resolveBoard`'s copy**. **A hole row's hardware is LINKED, never recognised:** a part's entry may name one of its own
    rows (`row`), its `count` then PER HOLE; `hardware.ts` multiplies by the row's `count` at read time and nothing stores the product.
    **PROHIBITION: never store a linked count's product. `per hole × row.count` is computed only in `hardware.ts`.** `edit()` prunes a link whose row is
    gone; links exist only on parts. **A BISCUIT type (`HardwareType.biscuit`, ONE marked per size) is counted, not linked:** `hardwareTotals` adds one
    derived `Biscuit joints` line, the PAIRS of its size in `biscuitJoints`, miter and face (every copy, hidden parts too), read now in `hardware.ts`; `hardwareUsedBy` counts
    a use while any slot of its size is stored, either kind, joined or not (BI-R17), so the dialog's delete refusal protects it; no marked type, no matcher run; the dialog carries the marker. **PROHIBITION: never store a biscuit count or any counted total; a biscuit type's count is computed only in `hardware.ts`, from `biscuitJoints`, and its size is declared on the slots, never recognised from their shape.**
56. **Refine keeps a featured part's posture and rotation by ONE decision, `keptFrame` (the prohibition below).** The carry (`featureCarry.ts`, by flat name, in the ORIGINAL frame) lands before `migrateDocument` and before `linkByRole`. **PROHIBITION: do not `orient` a part with carried curves, carried profiles or carried bands, nor a part whose only frame features are holes, authored curves and/or authored profiles and bands whose returned box keeps every world extent's rank against the original's (ties allowed both ways) AND still has a smallest extent on the original's thickness axis unless that thickness was not the original's smallest (the ONE decision is `keptFrame` in `convertPart`), and do not move the carry after `migrateDocument` or `linkByRole`.**
    A leaning, tilted-row, round-tenoned or compound-cut part is KEPT exactly (`keepsExactly`); one in an assembly refuses
    Refine, as does a joined Refine. A box-jointed, dovetailed, headed, rect-tenoned, mortised, slotted, keyed or face-biscuited part is kept
    exactly with its ASSEMBLY whole (`keptWhole`, read ONLY at Refine's keep sites, never joining `cornerJointed` itself).

57. **A lean is placement, and `lean.ts` is its ONE home.** `Board.lean` (SHARED) stores turn-0 SLOPES, only when non-zero,
    only on an UPRIGHT part. **A lean-free document is byte for byte as before.** `position` stays the PRE-lean min corner;
    the lean turns about the PIVOT (the top's centre), which a resize keeps. **Mirrors flip it by `leanFlip` only.** Every
    part→world crossing composes it; extents come from `partBounds` (**a leaning part's pre-lean box is never presented as its
    extent**; no box fast path). Drags round the DELTA. Level the ends is never automatic. Checks extended, never weakened;
    joinery and Repair refuse, Refine keeps; the cut list ignores it.

58. **A round tenon is a STORED feature of a part's end, and `roundTenons.ts` is its ONE home**.
    `Board.tenons?` (at most one per end; a typed tenon never changes `length`). **A tenon-free part has NO `tenons` key — never `[]`, never
    `undefined` — and is byte for byte as before.** **`tenonFaults` is the ONE fault decider** (CONSERVATIVE): an add refuses any
    fault, an edit only an ADDED one, a later one is KEPT and noted; **a faulted tenon builds nothing** (`builtTenons`). A tenoned end is square or carries ONE end miter, the tip. **The joint**
    is `tenonJoints.ts` `seatedIn` (every condition: `docs/invariants.md`; a HEADED, cam-pair or FAULTED bore seats nothing). **Support is never granted by proximity.** A stretcher is held by inv 39 (d) (inv 60).

59. **A lean may be SQUARE-SET (`square: true`): `leanMap` is `m = T`, never twisted**. A first
    lean is square-set; a Set change on a holed part is refused when τ ≠ 0. **A two-slope square-set leg's level ends are COMPOUND
    miters** (`across`, end miters only: the full text). A document without either is
    byte for byte as before. **Every reader is correct or refuses** (`hasCompoundCut` the ONE predicate).

60. **A stretcher is an ordinary part with two round tenons in two BLIND sockets; `stretchers.ts` is the ONE planner (Add, Fit);
    nothing about one is stored** (a stretcher-free project is byte for
    byte as before; inv 39 (d) holds it). Its legs are FOUND every time. Its axis is EXACTLY axis-aligned; `L` and `S` round DOWN to
    the grid, socket depth UP to `tenonStep`; any socket fault refuses the WHOLE action, judged without the cam-pair exemption. Every refusal before `edit()`; ONE undo
    entry, none for a fitted rung's Fit. Fit re-fits the CLOSURE.

61. **A box joint is ORDINARY rectangular cuts; `boxJoints.ts` is the ONE layout, the ONE recogniser and the ONE planner, and they
    are each other's inverse** (no schema change; box-joint-free is byte for byte as before). The recogniser reads SHAPE.
    **One layout per corner, exact complements to 1e-9**; compare PLANNED parameters, never recognised ones. **The write-back
    is `writeBackParts` (`keepWorld`), never `mapWorld`; its link post-condition refuses a split link.** Every refusal before
    `edit()`; ONE undo entry. **Joinery leaves the size and place of any box-jointed part alone; Refine keeps box-jointed parts
    and ASSEMBLIES whole; finger sets are claimed BEFORE the gate** (`fingerClaim.ts`; Repair too); a joined Refine fixes every
    NEW site touching a kept part as BUTT and **(c)** returns the design UNJOINED when the
    re-join would change a kept part. **PROHIBITION: do not claim finger sets after the gate, do not force a recorded joint into a
    kept part butt, and do not drop the (c) guard.** Every keep/leave-alone site reads `cornerJointed`.

62. **A dovetail is a STORED parametric feature of a part's end; `dovetails.ts` is the ONE fault decider (`dovetailFaults`),
    the ONE view-curve source and the ONE planner (via `cornerPlan.ts`); the ONE layout is `dovetailLayout` (`dovetailModel.ts`),
    over the ONE J span `dovetailSpan`.** **A dovetail-free document is byte for byte as before: no `dovetails` key —
    never `[]`, never `undefined`**. **One layout per corner, an exact partition** (to 1e-9). **Authoring refuses ANY fault;
    a later one is KEPT and noted; a faulted dovetail builds NOTHING.** **Every reader is correct or refuses** (`notClear` the
    ONE clear predicate). Joinery leaves its size and place alone, Refine keeps it (and its assembly) whole, Repair never
    changes it. **`dovetailCornerStyle` is the ONE tails-side, lap, lip and edges decision**; a lap not inside the pin part
    refuses before any mutation. Re-plan keeps the stored count, pin width, tail side and kind.

63. **`weight.ts` is the ONE place weight is computed**: the wood the MODEL keeps times the catalog's density, holes
    ignored, solid edging at its BAND's density. Every copy and hidden part counts; the cut list's total is exactly the sum
    of its groups. **A material with no density makes every total say it is partial and name it; nothing weighed reads
    `not known` — never a silent undercount.** `partMass` and every check never read density. **A JOINED slot's or kerf's
    wood comes off its part and its spline or key is weighed at its own `material`'s density** (`jointFills`, the ONE fills source).

64. **`stretch.ts` `stretchPlan` is the ONE stretch decider** (preview and action); nothing stored. The min side is fixed;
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
    `cutEntry` the ONE recogniser of a bore entering through an end cut's face** (inv 50); **`dowelledMiters.ts` `dowelPlan` is
    the ONE planner of Dowel the miters** (pairs ASSERTED against `dowelJoints`). Dowel-free is byte for byte as before, but for
    inv 50's entering bore. Every refusal before `edit()`; ONE undo entry, none for a fitted apron's Fit; Fit re-fits the
    CLOSURE, which holds ONE joint kind, an apron reversed along its run in its OWN direction (its twin, `halfTurnInPlace`; R5b): only an axis swing refuses.

67. **A rect tenon and a mortise are STORED features; `rectTenons.ts` and `mortises.ts` are each one's ONE home and ONE
    fault decider; `mortiseJoints.ts` `seatedInMortise` is the ONE recogniser.** A project with neither is byte for byte as before (no key, never `[]` or `undefined`). A
    tenon is BUILT inside the stock and a faulted one builds NOTHING; the mortise is hole-like (NOT in the bodies), faults
    CONSERVATIVE; a through mortise stores NO `depth`. Every reader correct or refuses. `mortiseFit.ts` the ONE fitting planner,
    `stepUsable` the ONE haunch-step test. **ONE exemption: the step piece may break out through the receiver's END and nowhere else.** **PROHIBITION: do not widen the exemption to a second face or to the main piece, and do not drop it from `off-flat`'s mouth tests.** **PROHIBITION: a haunched tenon seats ONLY in a stepped mortise on the `width ↔ long` pairing, and a stepped mortise seats ONLY a haunched tenon; never relax either half, and never plan a plain mortise for a haunched tenon.**

68. **A miter slot is a STORED feature of a part's mitered end; `miterSlots.ts` is its ONE home, `miterSlotFaults` its ONE fault
    decider (CONSERVATIVE), `splines.ts` `splineJoints` the ONE recogniser and `splinePlan` the ONE planner.** Slot-free is byte
    for byte as before (no key, never `[]` or `undefined`). Hole-like; **written only through `withMiterSlots`**. Authoring refuses
    ANY fault, an edit one it ADDS; a fault a later edit causes is KEPT and noted; a faulted slot joins nothing; never joined by
    proximity. The spline is DERIVED, never stored. Planner: refusals before `edit()`, ONE undo entry, output ASSERTED.
    **THROUGH:** `isThroughSlot` the ONE predicate, `slotPrism` the ONE reader; its own rule, gated on the flag: a width-face floor corner the ONE
    zero-skin exemption, a rectangular cut region the ONE `meets` waiver (`throughSlotPieces`). **PROHIBITION: do not widen inv 67's haunch exemption, or any existing fault rule, to let a through slot pass: the through rule
    is gated on the flag, the width-face exemption is the WIDTH zero-skin clause only, and the region waiver is for rectangular cuts only.**
    **PROHIBITION: never store a through slot's run (`station`, `long`) and never pair a through slot with a stopped one (C3).** Its spline blank is
    ROUNDED UP (never short). `material?`: on both slots of a pair or neither.
    **Rounding (D8, R5):** a planner rounds from a reference every placement shares: a FRAME run from its LONG POINT, a CASE run each inset from its NEARER end (`symmetricRound`, a lone middle item exact); Key keeps KM-R6.
    **BISCUIT slot (`biscuit?: '0'|'10'|'20'|'H9'|'FF'`, schema 42; H9 and FF schema 44, face frames):** a STOPPED slot (never through, no `material`) whose floor is a MINOR circular arc; `isBiscuitSlot` the ONE
    predicate, `biscuitLens` the ONE reader of its curved shape (a miter entry point over the ONE lens core `lensOn`, shared with face slots, inv 70): the JUDGED (circumscribed) lens read by every fault test, its own and every other decider's
    (CONSERVATIVE, through `slotHull`/`slotPlanes`) and by the planner's stops, the DRAWN (inscribed) lens by everything drawn or cut away (lines, `arcOutline`,
    `slotVoid` caps, the diagram). **PROHIBITION: do not read a biscuit slot's floor as flat where anything is drawn or cut away, and do not judge it on the drawn lens: the judged (circumscribed) lens is read by every fault test, the drawn (inscribed) lens by everything drawn or cut away, and `biscuitLens` is the ONE reader of both.** `size` adds the biscuit's fit and the minor arc; every judged vertex is a FLOOR vertex (R5). **PROHIBITION: do not widen any existing fault rule (an exemption, a zero-skin clause, a waiver) to let a biscuit slot pass, and do not exempt any judged vertex from the floor test: every vertex of the judged lens, the chord ends included, is a FLOOR vertex (R5).**
    It pairs only with a slot of its own size; `splineJoints` never returns it, `biscuitJoints` is THE recogniser (holds toward the floor, inv 39 (d); inv 38). **PROHIBITION: never pair a biscuit slot with a spline slot or with a biscuit slot of another size, and never let `splineJoints` return a biscuit pair.**
    `biscuitPlan` (`biscuits.ts`) the ONE planner (the spline planner's steps factored): one size per action, the slide rounded from its edge, the count by the PLANNED
    gap (BI-R9–R13); the marked type is made in the SAME `edit()` (inv 55); refusals both ways; weight unchanged. **FACE-FRAME SIZES (`'FF'`, `'H9'`, schema 44, fu 848):** the size table carries each size's own blade radius `r` and kerf (`biscuitSpec`); the three standard rows are bit for bit as before. **Auto walks `AUTO_BISCUIT_SIZES` (`#20, #10, #0`) and NEVER picks FF or H9; a picked one plans as a picked #0 does** (both panels list all five, `[...BISCUIT_SIZES].reverse()`). `allowanceFor(rules, size)` (`splines.ts`) is the ONE stop-allowance rule: `rules.small` (the wall; metric 1 mm) for FF and H9, `rules.allowance` for the rest. Words: `biscuitText.ts`. **Again and Remove (fu 836/852):** `biscuitAgainPlan` (miters) and `removeBiscuitsPlan(…, 'miter')` are the ONE homes of Biscuit again / Remove biscuits for miter biscuit slots; a slot list shared with an UNSELECTED world part refuses the whole action (C9). Full text: `docs/invariants.md`. **DOUBLED ROWS (fu 833, no schema change; `biscuitRows.ts`):** a thick miter (1 1/2", 38 mm, both sides) takes TWO rows, Rows Auto/1/2; **doubled rows are symmetric (one fence setting `c` from each across edge, on the grid), share one run, one set of stations and one size, keep a web of at least `WEB` between them, and are confirmed slot by slot by the ONE decider; the single row is byte for byte as before.** Rows 2 that cannot fit refuses the whole action; `finishSlotPlan` (Spline, Biscuit the miters) and `buttBiscuitPlan` assert each slot against ITS partner by WORLD MOUTH CENTRE (not `keyPlan`: fu 868). Again keeps rows (`PlanScope.rowsFor`).

69. **A miter key kerf is a STORED feature of a part's mitered end; `miterKeys.ts` its ONE home (`keyPrism` the ONE geometry
    reader), `miterKeyFaults` its ONE decider (CONSERVATIVE, plain containment, NO zero-skin rule), `keyedMiters.ts` `keyJoints`
    the ONE recogniser and `keyPlan` the ONE planner.** Key-free is byte for byte as before (no key, never `[]` or `undefined`).
    Otherwise as inv 68 (hole-like, `withMiterKeys`). A kerf follows the corner's EDGE; never a scarf. The key is DERIVED; its
    blank is listed rounded UP, weighed at its material only when one is stored.

70. **A face biscuit slot is a STORED feature on one of a part's six stock faces (`Board.biscuitSlots?`, schema 43); `biscuitSlots.ts` its ONE
    home (`stockFace` the ONE face frame), `biscuitSlotFaults` its ONE decider (CONSERVATIVE, every judged vertex a floor vertex), `lensOn` the ONE
    lens core under `biscuitLens` and `faceBiscuitLens`, `biscuitJoints` THE recogniser, `buttBiscuitPlan` the ONE planner.** Face-slot-free is
    byte for byte as before (no key, never `[]` or `undefined`). Hole-like; written only through `withBiscuitSlots` (size-independent order,
    objects kept); mirrors are flag flips; SHARED (inv 45); ids in ONE scope with `miterSlots` (inv 33). The ENTRY face is the slot's MOUTH
    PLANE (`floorBreaksBox`'s `entry`: only the far face is zero skin on that dimension; every vertex still tested; BB-R5, approved by the user
    2026-11-06). **PROHIBITION: `floorBreaksBox`'s `entry` is passed only by `biscuitSlotFaults`, only for the slot's own mouth face; never widen it to a miter, through or kerf caller, or to a second face.** `meets` through ONE `slotMeets`: miter slots, kerfs and face slots see each other both ways. Face pairs: the same size,
    opposed normals, mouths coinciding within `TOUCH`, separate `kind: 'face'` entries after the miter joints; held toward the floor (inv 39 (d)),
    counted with the miter pairs (inv 55). **PROHIBITION: never pair a face slot with a miter slot or with a slot of another size, and never widen a fault rule to let a face slot pass.**
    Biscuit the joints: whole-action refusals before `edit()`, every per-joint condition (a planned decider fault included) SKIPPED and named,
    ONE undo entry, the output ASSERTED. Dovetails and box joints refuse a slot ON the jointed end (`endRefusal`); `resizeEnd` rebases every other
    face slot (`rebaseBiscuitSlots`, fu 857); they and Dowel the miters (fu 858) confirm every face slot on the TRIAL parts
    (`faceSlotJointRefusal`). **Again and Remove:** `buttAgainPlan` and `removeBiscuitsPlan(…, 'face')`, the same C9 refusal. **DOUBLED ROWS (fu 851, no schema change):** a thick joint takes two rows of face slots by inv 68's rule (symmetric, one run, one size, a `WEB` between, each slot confirmed by `biscuitSlotFaults`; single row byte for byte as before); a joint where Rows 2 does not fit is SKIPPED and named; `buttPickSmall` names only the sizes that fit in the FF/H9 tail. Full text: `docs/invariants.md`.

## Commands

```bash
npm install
npm run dev        # Vite dev server; use --port <n> to avoid collisions
npm test           # Vitest, currently 15877 tests (2 todo) across 478 files (timing guards: re-run quiet)
npm run build      # tsc -b && vite build — this is the typecheck gate
docker compose up -d --build    # deploy (see DEPLOYMENT.local.md first)
```

`npm test` does **not** typecheck; run `npm run build` before claiming anything compiles.

## Open follow-ups

**`docs/follow-ups.md` is authoritative** (1–881). Every entry's LAST `**Status:**` line governs
(numbers 24, 25, 97, 131, 157, 158 each name two entries, never renumber).
When an entry's status changes, change it here too; read an entry whole.

- **Feature-sized (need a spec; ask first where marked):** every round's residue: `docs/follow-ups.md`, "Feature-sized set (moved from CLAUDE.md)".
- **Owed to the user, not code** (by eye, a real print, paid runs; 654: Plans session) and the cosmetic 33: `docs/follow-ups.md`, "Owed to the user (index)".
- **Open by decision:** ask first: 349, 389, 413, 417, 429, 433; do not re-open unasked: 163's residue, 431. Full set: `docs/follow-ups.md`, "Open by decision (index)".
- **Open, per round** (with ask-first and by-eye marks): `docs/follow-ups.md`, "Open, per round (index)".
- **Read before touching:** 26a before the viewport (software GL hides shader behaviour); invs 38, 41 and fu 180–206
  before `generate/joints/`; 322 before any `DESIGN_SCHEMA` change (one live compile); 76 (hatch vs cross-hatch: the
  legend carries it).

## Deployment

Static files served by nginx from a multi-stage image (`docker compose up -d --build`), SPA fallback.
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
  or a "cannot exceed" property (six plan-supplied tests in one round could not fail, fu 155).
- **A remedy a follow-up NAMES is a hypothesis.** Ask: is it possible, is the problem
  reachable, does it address the actual cause? Measure before adopting (fu 140, 160).
- **This file is the rules; `docs/history.md` is the record.** When a round ships: update the
  Status block's production line and rollback line, and `docs/rounds.md`'s rollback table (no per-round bullets
  here — they go in `docs/rounds.md`'s Status log, with a row in its table); write a new invariant or a change to one
  in FULL in `docs/invariants.md` and CONDENSED here (every PROHIBITION verbatim in both); keep
  `docs/module-map.md` and `docs/versioning.md` current. Put the narrative in `docs/history.md`.
  Keep this file under ~60KB: when it grows, move detail out, not rules.
