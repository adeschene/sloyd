# CLAUDE.md — Sloyd

> A woodworking-focused 3D modelling/planning web app — a purpose-built alternative to
> using SketchUp for shop projects.
>
> **This file holds the rules that govern new work, in brief.** Detail lives in maintained
> reference files:
>
> | File | Holds |
> |---|---|
> | `docs/invariants-condensed.md` | every invariant condensed (one line each below; read its area's before touching it) |
> | `docs/invariants.md` | the FULL text of every invariant (~700KB: `grep -n '^N\. '` and read the range) |
> | `docs/module-map.md` | the annotated source tree, file by file, and the per-file rules (in full) |
> | `docs/versioning.md` | the full migration table (what each loader step validates and drops) |
> | `docs/rounds.md` | the rounds table, the Status log, the rollback table by schema boundary |
> | `docs/follow-ups.md` | every follow-up; authoritative |
> | `docs/history.md` | the record (narratives); not maintained |
>
> Precedence: `docs/follow-ups.md` wins on any follow-up's status (the list below is a summary).
> A mismatch between a rule here (or in `docs/invariants-condensed.md`) and its full text in `docs/invariants.md`,
> `docs/module-map.md` or `docs/versioning.md` is a bug: read both and reconcile — never trim the
> full text to match the summary. Over `docs/history.md` (unmaintained), this file wins.

---

## What Sloyd is

Modelling and planning for woodworking projects: lay out a build's parts in 3D, see
how they fit, and get the bench numbers (dimensions, cut list). Not a
general-purpose CAD tool — the domain assumptions (boards, stock thickness, fractional
inches) are the point. The name: `README.md`. What it does today: `docs/rounds.md`.

## Status

- **Production: `2e3986cb` (master: merge of `cutouts-1150c`: fu 1150 (c) narrowed, cut-outs and pockets), bundle `index-srb7JnoK.js`, CSS `index-C6JtDS78.css`, SCHEMA 83** (2026-12-21; `docs/rounds.md`).
- **Rollback:** NOT free. Any earlier build REFUSES every project saved at 83 (nearest `556a142d`, `index-Uypgx0J2.js`, schema 82): export first. Past it, schema 82 strands more (nearest `b3fb849f`, `index-CAY0qZkS.js`, schema 81; then `5f403873`, `7f8c8854`, `810a1739`, `09100e7a`, `e10e1710`, all schema 81), then 81 (nearest `7138e138`, `index-jvcJhjgs.js`, schema 80). Each older schema boundary strands more (80 `7138e138`, 79 `fca476db`, 78 `3cc2e41e`, 77 `94a25b56`, …): `docs/rounds.md`'s rollback table.
- **NEXT:** nothing asked-for is open. Owed: `docs/follow-ups.md` "Owed to the user (index)". Latest closures: 1150 (c) narrowed (cut-outs and pockets: a rounded-rectangle opening, through or routed) 2026-12-21, merge `2e3986cb`, SCHEMA 83 (residue 1154 record-only, copy and look review 1155 owed); 365 narrowed (curved recesses: a handhold routed to a depth) 2026-12-21, merge `556a142d`, SCHEMA 82 (residue 1152 record-only, copy and look review 1153 owed); 1146 (b) narrowed (handholds: an inner slot with round ends) 2026-12-21, merge `b3fb849f`, no schema change (residue 1150 record-only, copy and look review 1151 owed); 366 narrowed (compound curves: Trace on the next face) 2026-12-21, merge `5f403873`, no schema change (residue 1148 record-only, copy and look review 1149 owed); 364 narrowed (free curves) 2026-12-21, merge `7f8c8854`, no schema change (residue 1146 record-only, copy and look review 1147 owed); 1134 (b) (swept ramps) 2026-12-21, merge `810a1739` (copy review 1145 owed); 257 (explode along joints) 2026-12-21, merge `09100e7a` (copy and look review 1143 owed); 1136 (a) (piece prices) 2026-12-20, `e10e1710`, SCHEMA 81 (copy review 1141 owed). Every closure: `docs/rounds.md`.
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
document is trusted. `CURRENT_VERSION` is **83**. Steps run one version at a time, in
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

Each cost real debugging. **Do not renumber them** (cited from code, specs and `docs/follow-ups.md`).
Below is ONE line per invariant plus every PROHIBITION, verbatim. **Before working in an area, read
its invariants condensed in `docs/invariants-condensed.md`, and in full in `docs/invariants.md`**
(~700KB: `grep -n '^N\. ' docs/invariants.md` and read that range). Changing one: full text, then
condensed, then the line here (rule: Working agreements).

By area: storage/autosave 7, 29–32, 36; store/undo/selection 4, 24, 34, 42, 43, 47; snapping and moves 24–26, 42; fields and keys 5, 9,
27, 28; geometry/turns/tree 1, 2, 44–46, 48, 57, 59; viewport/gizmo/textures 3, 10, 12, 14–17, 21, 35, 51;
load/ids/names 8, 11, 33, 49; cut list/drawings/nesting 18–20, 22, 23, 52, 65; checks 38, 39; joinery and
Generate/Refine 37, 41, 56; features 40, 50, 53–55, 58, 60–64, 66–72; nginx 6.

1. **The document is the source of truth**; the scene is derived, never written back.
2. **`position` is the min corner**; `reorientedPosition` is the one reorient pivot.
3. **`Gizmo.tsx`'s `dragging` guard**: never sync the document into the proxy mid-drag.
4. **Gesture snapshots are lazy** (first `edit()`, never `beginGesture()`).
5. **Draft fields** skip external changes while focused, resync on blur, never commit untouched; a settled field shows the STORED value.
6. **`add_header` does not merge across nginx levels**: include `security-headers.conf` in every block.
7. **`autoSave` must never throw.**
8. **Names are unique among SIBLINGS** (`uniqueName`); `›` is reserved (`cleanName`).
   - **PROHIBITION: never in `uniqueName`, `dedupeNames` or on load**
9. **`NameField` commits once**, on blur or Enter.
10. **The gizmo clamp writes `size` before `updateMatrixWorld`**, never `handle.scale` after.
11. **Migration steps run on raw data, before `validateBoard`, in version order.**
12. **Grain textures are cached, never disposed**; per-board variation lives in the `uv` attribute.
13. *Retired in v3.* Number kept.
14. **`bandRadius` is `hypot(d, k·delta)`** (`grainTexture.ts`' `woodCut` comment).
15. **Memos over what `boardUVs` reads key on `boardUVSignature`** (+ `bandViewSignature`, `bandReadSignature`, `halvesSignature`).
16. **Edge lines come from `edgesOf`** (`partGeometry(b).edges`); a line sits only on a drawn feature; no facet lines. Glue seams are not edges: only `glueSeams.ts`; their snap points only from `sectionSnapPointsFor` (fu 1075).
17. **UVs are parent-relative; `FIT` resolves against the board.**
18. **Cut list: stock collapses at display precision; cuts match EXACTLY.**
19. **`LABEL_SIZE` has one home**; the measured string is the drawn string (built in `nesting.ts`/`diagram.ts`).
20. **`depthField.ts` is not `pocketCells`.**
21. **The empty-solids placeholder stays a mesh.**
22. **`nesting.ts`'s fits-test carries an epsilon.**
23. **The shelf-height guard is the SOLE enforcer of guillotine cuttability.**
24. **A held point (`grabbed`, `tapeAnchor`, `tapeHover`) holds a world position**: drop it through `dropHeldIfGone`.
   - **PROHIBITION: no selection write may clear `tapeAnchor` or `tapeHover`.**
   - **PROHIBITION: never judge held points on a section change against anything but `sectionSnapPointsFor`, and never let a section change clear a point its part's `snapPointsFor` offers.**
25. **Exact moves are never rounded to the drag grid**; round only what a free drag produced, only on the axes it moved.
26. **`grabbed` is a `BoardSnapPoint`.**
27. **Every window-level shortcut lives in `App`'s ONE keydown effect**; a new `window` listener takes `modalOpen`.
28. **`TapeReadout` stays unconditionally mounted**; typed capture APPENDS.
29. **`autoSave(id, doc)` takes the id as an argument**; a load is not a save; every switch flushes first.
   - **PROHIBITION: do not split it into refs, read `activeId` back in the flush, or put the id or doc back on the record.**
30. **`sloyd.autosave.v1` is never deleted or written after adoption**; adoption only when the index key is ABSENT.
31. **Write, verify, THEN commit the index: `writeVerifiedProject`.**
32. **Every adopting handler bumps ONE `switchToken`**; the last to start owns the outcome.
33. **Duplicate ids are repaired on LOAD by `takeId`; the FIRST keeps its id.**
34. **`gesturing`/`gestureSnapshotTaken` are store state; `replaceDocument` is the only reset.**
   - **PROHIBITION: they must not join `restore`'s clear list, and no component may read either.**
35. **`FACE_AXES` carries each UV axis's SIGN, applied BEFORE the swap.**
36. **Generation never adopts a project** (`createProject(doc, { activate: false })`).
37. **The generation history is append-only; `LlmMessage` is opaque.**
38. **`overlap` and joinery's blockers/trims are measured between SOLIDS via `worldSolids`**; holes ignored but for recognised joints.
39. **Support means HELD** (resting, between, lapped, joined); `groundedSet` is the ONE grounding walk.
   - **PROHIBITION: do not drop (c), the coverage threshold, or either half of the top-face clause.**
40. **"Same cut" derives from a field table checked by `satisfies`** (`CUT_GEOMETRY_FIELDS` and kin).
41. **Joinery has one converter (`pocketFor`), one decider (`joineryRefusal`), never adopts**; featured parts are left alone.
42. **A group move rounds the group's min corner once (`moveGroupTo` → `translateBoards`)**; `selectionPatch` is the ONE selection writer.
43. **Hidden-ness is view state with one gate (`applyHidden`); a hide moves nothing.**
   - **PROHIBITION: no hide or show may clear `tapeAnchor` or `tapeHover`.**
44. **`axisFrame` is the ONE turn table**; never `board[dim] - u` at a call site; features mirror by FLAG FLIPS.
45. **A link is a SHAPE its users point to** (`LINK_FIELDS`, `resolveBoard`, `linksToShapes`, `linkPlan`).
46. **The tree has ONE composition, ONE walk (`worldParts`); every edit goes back through `treeEdit.ts`.**
47. **Exploded is read-only** (`edit()`, `undo`, `redo` are the gate); drawings come from `drawView`.
48. **`boardBodies` is the ONE place angle cuts, curves, profiles and tenons become geometry; bodies stay CONVEX.**
49. **A custom material's KIND is in its id**; a document carries exactly the materials it uses (`pruneMaterials`), and their project prices (fu 265, `projectPrices.ts`; per board size by `sameSize`, never a stock id, fu 1136 (a)).
50. **`holes.ts` makes hole geometry; `holeFaults` is the ONE decider**; heads and cam pairs have their own ONE homes; drawbore pin bores ride `partGeometry().holes` only (the part diagram reads `pinHoles`, fu 1105). A pointed blind hole's cone (or brad spur) is its last piece (`holePieces`); `pointReach` its ONE reach (a twist cone at `pointAngle`, 135°/90°, else 118°, fu 1082); `pointHonoured` decides where a stored point is used. A far-side (exit) counterbore (fu 572, schema 65) is a third piece, role `'exit'`, found by `pieceRole` (`[0]` stays the entry head by design); `exit-blind` is judged before the entry reach test. An OPEN row's hole (fu 331, schema 69) may cross ONE edge of its face: `openNotch` is the ONE predicate; `holeInStock` is unchanged; its air reaches nothing in D4.3 (`notchClipped`, fu 1098). A REAMED row (fu 449, schema 70) carries `taper` (°); `radiusAlong`/`widest`/`coneSilhouettes`/`coneGenerator` its ONE homes; it matches no other joint; entering an end cut, `slideToCut` follows its generator (fu 1099 (e)). A PLUGGED counterbore end (fu 1085) is drawn FILLED in the finished views through ONE decider, `pluggedEnds` (`openPieces`, `airHoles` for guide hits and `stockProbe`, `holeFaults.ts`); the part diagram draws it open; a hole not in the stock draws open; a plug's top is long grain (`crossGrainPlan`, fu 1100 (b), (c)). Heads that MEET (fu 1091) are drawn and snapped as their UNION through ONE decider, `headsMeet` (`holes.ts`); `holePieces` and every judging reader unchanged. A pin's crossing of its socket or mortise (fu 1122) is ONE home, `withCrossings`; Plans and the part diagram read it only through `cavitySpan`, `boreSpan`, `crossingLoops` (fu 1122 D6).
51. **The section cut is view state with ONE writer (`setSection`)**; caps only from `sectionCaps`; a plug in another wood is its `plugs`, every plug's glue line its `plugLines`, every plug's piece its `plugPieces` (neither in `outline`) (fu 1100 (a), (j)).
52. **Length ↔ text only through `units/length.ts`, with the document's `Units`**; stored values are inches.
53. **`curves.ts` makes outlines, `curveFaults` decides**; profiles through `geometryBoard`; `shoulders.ts` the ONE shoulder home; a chamfer's RAMP stop (fu 893) is `CurveSpan.ramp`, set only by `profileSpan` (on a swept run built at a straight stop chord, `stopRampPieces`, read via `stopRamp`, fu 1134 (b)); a LAMB'S TONGUE (fu 1134 (a)) is a ramp with `CurveSpan.tongue`, its scale only `stopScale`; a SPLINE segment (fu 364) is built AS its chords (`LocalSpline`), a Free curve read only by `freeFields`, written only by `freeCurve`; a trace on the next face written only by `tracedCurve` (fu 366); a handhold (an inner loop) written only by `handholdCurve`, read only by `handholdFields` (fu 1146 (b)); a recess (a handhold form with `recess`) becomes geometry only through `recessView` (fu 365); a cut-out (a rounded rectangle) written only by `cutoutCurve`, read only by `cutoutFields`, bound by `cutoutFits`, a pocket with `recess` (fu 1150 (c)); `outlineDropped` is THE loader drop predicate (`crosses-itself`).
   - **PROHIBITION: `curves.ts` never imports `shoulders.ts` or `curvePlace.ts`**
   - **PROHIBITION: never store a shoulder or a "between the shoulders" marker, and never widen `worldOf` to a `start`-bearing curve.**
54. **`banding.ts` is the ONE place band numbers are computed**; the model is the FINISHED size, the cut list prints the CORE.
55. **`hardware.ts` is the ONE place hardware is counted**; nothing counted is ever stored.
   - **PROHIBITION: never store a linked count's product. `per group × ⌈row.count / per⌉` is computed only in `hardware.ts` (a group is `per` holes, absent = 1, rounded UP per row).**
   - **PROHIBITION: never store a biscuit count or any counted total; a biscuit type's count is computed only in `hardware.ts`, from `biscuitJoints`, and its size is declared on the slots, never recognised from their shape.**
   - **PROHIBITION: never store a Domino count; it is computed only in `hardware.ts`, and its size is declared on the mortises, never recognised from their shape.**
   - **PROHIBITION: never store a dowel count; it is computed only in `hardware.ts`, from `dowelPairings`, and a dowel type's diameter is declared on the type, never recognised from a part's shape.**
   - **PROHIBITION: never store a cam fitting count; it is computed only in `hardware.ts`, from `camPairRows`.**
56. **Refine keeps a featured part's posture and rotation by ONE decision, `keptFrame`**; the carry lands before `migrateDocument`.
   - **PROHIBITION: do not `orient` a part with carried curves, carried profiles or carried bands, nor a part whose only frame features are holes, authored curves and/or authored profiles and bands whose returned box keeps every world extent's rank against the original's (ties allowed both ways) AND still has a smallest extent on the original's thickness axis unless that thickness was not the original's smallest and that axis is still a smallest among the axes the original tied with it (the ONE decision is `keptFrame` in `convertPart`), and do not move the carry after `migrateDocument` or `linkByRole`.**
57. **A lean is placement; `lean.ts` is its ONE home**; `position` stays the PRE-lean min corner; a Turn keeps the WORLD lean (`turnedLean`; a linked one refused, fu 1120 (c)).
58. **A round tenon is a stored end feature; `roundTenons.ts` its ONE home**; tenon-free parts have NO `tenons` key. A TAPERED one (fu 449) is bodies, seated only at its angle within 1/64" at the mouth; a WEDGED one (fu 1099 (b)) is bodies too (`bodyTenons`), its kerf `roundKerf`; a wedge's turn is `wedgeAngle`, folded by `foldKerf`, its direction read only through `kerfTheta`. A PIN (fu 1099 (d)) is each half's own bore (`roundPinFaults`, `socketPinFaults`), recognised by `roundPin` (between bore lines), written by `setRoundPin` (the leg follow re-pins through it, `followPins`, fu 1113; a re-bore too, `followSocketPins`, fu 1118, and a seat edit, fu 1119, or its turn or move, fu 1117, or its mirror, an assembly's turn or mirror, Align and spacing, fu 1120 (b); a stale-turned seat's re-bore, `staleLegPins`, fu 1120 (a); a leg's own Turn, move or mirror, fu 1120 (c), or an assembly's, `lineSides`; a linked leg's move (typed, the Move tool, Align, spacing, Stretch) that would re-fit its ends unlike its copies refused, `movesRefusal`, fu 1125, fu 1126; no re-pin moves a pin that read pinned, `keepsPinned`, a partner's stored depth kept, `keptDepths`, fu 1127); a STAKED pin (fu 1106) stops in the socket (`pinDepth`) and crosses the tenon obliquely (`pinTurn`/`pinTilt`, read only by `tenonPinDir`).
   - **PROHIBITION: never judge a pin fault inside `tenonFaults`, `holeFaults` or `seatedIn`.**
59. **A square-set lean is `m = T`** (`leanMap`); compound end miters via `hasCompoundCut`.
60. **A stretcher is an ordinary part; `stretchers.ts` is the ONE planner**; only a typed tenon depth is stored; a middle (H) rung between two stretchers is the same planner (`lineBetween`, fu 476).
61. **A box joint is ordinary rectangular cuts; `boxJoints.ts` is layout, recogniser and planner**; write-back `writeBackParts` (`keepWorld`); a stretch re-lays a set only through `relaidFingerCuts`; a PIN is two ordinary through bores, `boxPins.ts` its ONE home (fu 490).
   - **PROHIBITION: do not claim finger sets after the gate, do not force a recorded joint into a kept part butt, and do not drop the (c) guard.**
   - **PROHIBITION: never decide a box-joint misfit through `fingerCorners`, and never make it a check kind.**
62. **A dovetail is a stored end feature; `dovetails.ts` decides, `dovetailLayout` lays out**; it shares a part with box joints only at the two ends of one dimension (fu 503).
63. **`weight.ts` is the ONE place weight is computed**; partial totals say so, never a silent undercount.
64. **`stretchPlan` is the ONE stretch decider**; everything past the line moves `+δ` exactly (then the leg follow, inv 58).
   - **PROHIBITION: do not stretch a feature with `resizeEnd`'s rebase (it keeps far features in the world, which breaks every joint past the line), and do not let `writeBackParts` split a definition or a Shape silently.**
65. **A placed dimension stores WHAT it measures**: two anchors and an axis (`placedDims.ts`).
   - **PROHIBITION: never store a dimension's value, and never resolve an anchor anywhere but `resolveAnchor`.**
66. **An apron is an ordinary part; `aprons.ts` plans it**; `dowelJoints.ts` recognises dowel joints, `cutEntry` entering bores.
67. **Rect tenons and mortises are stored features (`rectTenons.ts`, `mortises.ts`); `seatedInMortise` recognises.** A drawbore pin is each half's own bore, judged by its own decider, never a tenon or mortise fault; `drawbore` recognises.
   - **PROHIBITION: do not widen the exemption to a second face or to the main piece, and do not drop it from `off-flat`'s mouth tests.**
   - **PROHIBITION: a haunched tenon seats ONLY in a stepped mortise on the `width ↔ long` pairing, and a stepped mortise seats ONLY a haunched tenon; never relax either half, and never plan a plain mortise for a haunched tenon.**
   - **PROHIBITION: never judge a fault, a pair or an overlap on the stadium, and never draw or cut a round-ended mortise as its rectangle.**
   - **PROHIBITION: never let a round tenon seat in a square mortise or a square tenon in a round one, and never judge a tenon fault on the stadium.**
68. **A miter slot is a stored end feature (`miterSlots.ts`); `splineJoints`/`biscuitJoints` recognise, `splinePlan`/`biscuitPlan` plan.**
   - **PROHIBITION: do not widen inv 67's haunch exemption, or any existing fault rule, to let a through slot pass: the through rule is gated on the flag, the width-face exemption is the WIDTH zero-skin clause only, and the region waiver is for rectangular cuts only.**
   - **PROHIBITION: never store a through slot's run (`station`, `long`) and never pair a through slot with a stopped one (C3).**
   - **PROHIBITION: do not read a biscuit slot's floor as flat where anything is drawn or cut away, and do not judge it on the drawn lens: the judged (circumscribed) lens is read by every fault test, the drawn (inscribed) lens by everything drawn or cut away, and `biscuitLens` is the ONE reader of both.**
   - **PROHIBITION: do not widen any existing fault rule (an exemption, a zero-skin clause, a waiver) to let a biscuit slot pass, and do not exempt any judged vertex from the floor test: every vertex of the judged lens, the chord ends included, is a FLOOR vertex (R5).**
   - **PROHIBITION: never pair a biscuit slot with a spline slot or with a biscuit slot of another size, and never let `splineJoints` return a biscuit pair.**
69. **A miter key kerf is a stored end feature (`miterKeys.ts`)**; `keyJoints` recognises, `keyPlan` plans.
70. **A face biscuit slot is a stored face feature (`biscuitSlots.ts`)**; `buttBiscuitPlan` plans.
   - **PROHIBITION: `floorBreaksBox`'s `entry` is passed only by `biscuitSlotFaults`, only for the slot's own mouth face; never widen it to a miter, through or kerf caller, or to a second face.**
   - **PROHIBITION: never pair a face slot with a miter slot or with a slot of another size, and never widen a fault rule to let a face slot pass.**
71. **A loose tenon is two ordinary blind mortises; `looseTenons.ts` recognises (`looseTenonJoints`), `looseTenonPlan` plans**; Dominos via `dominos.ts`.
   - **PROHIBITION: never pair a mortise that seats a cut tenon, never pair by proximity, and never widen `mortiseFaults` to let a planned mortise pass.**
72. **A proud allowance is what is CUT, never the model; `proud.ts` is its ONE home** (`cutSize`, `proudCutStock`); stations stay from the finished end.

## Commands

```bash
npm install
npm run dev        # Vite dev server; use --port <n> to avoid collisions
npm test           # Vitest, currently 22694 tests (3 todo) across 863 files (timing guards: re-run quiet)
npm run build      # tsc -b && eslint src && vite build — the typecheck and hooks gate (D11; `npm run lint:deps` reports only)
```

`npm test` does **not** typecheck; run `npm run build` before claiming anything compiles.

## Open follow-ups

**`docs/follow-ups.md` is authoritative** (1–1155; ~1.5MB: find entry N with `grep -n '^\*\*N\. '`). Every entry's LAST `**Status:**` line governs
(numbers 24, 25, 97, 131, 157, 158 each name two entries, never renumber).
When an entry's status changes, change it here too; read an entry whole.

- **Indexes in `docs/follow-ups.md`:** "Feature-sized set"; "Owed to the user (index)"; "Open, per round (index)".
- **Open by decision:** ask first: 389; do not re-open unasked: 163's residue, 431. Full set: `docs/follow-ups.md`, "Open by decision (index)".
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
  in FULL in `docs/invariants.md`, CONDENSED in `docs/invariants-condensed.md`, and as ONE line here (every PROHIBITION
  verbatim in all three); keep
  `docs/module-map.md` and `docs/versioning.md` current. Put the narrative in `docs/history.md`.
  Keep this file under ~30KB: when it grows, move detail out (to the docs above), not rules.
