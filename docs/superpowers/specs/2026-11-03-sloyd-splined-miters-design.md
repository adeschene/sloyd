# Splined miters (fu 276, chunk 1: hidden splines) — design

Status: APPROVED 2026-11-03 ("approved, go ahead"). The user chose this round ("Splined/biscuited miters (fu 276)") and asked to
skip the design questions ("Skip the questions, just write the design"), so every decision below is **my call** unless quoted,
with what it costs if wrong (§11). Builder check taken twice 2026-11-03: the first (three questions, all settled as my calls) overturned the draft's "a slot is a
`Mortise`" (§11 C1); the second EXECUTED §3's frame on the real `miterCut`/`keptHalfSpace`/`endCutOf` (orthonormal to 0, mouth on
the face to 1.8e-15, mirrors exact) and raised seven builder questions, all settled below as my calls (C9–C15). This text
reflects both passes. Production `a2871fb1`, schema 38. **SCHEMA 39** (§8).

Read first: the apron tenons spec (`2026-11-02-sloyd-apron-tenons-design.md`) §3.3–§3.4 (the stored `Mortise` and its CONSERVATIVE
fault decider, the pattern §4 follows), the aprons spec (`2026-11-02-sloyd-aprons-design.md`) §3.4 (`cutEntry`, a bore entering
through an end miter's face) and §5.1 (`dowelJoints`, the recogniser pattern §6 follows). Governing invariants: 38 and 39 (d) (the
joint), 40 (field table), 41 (joinery), 44 and 45 (mirrors, links), 48 and 50 (hole-like features), 56 (Refine), 63 (weight), 64
(Stretch), 67 (the nearest relative, unchanged).

## 1. What and why

A miter is a glued end-grain joint with nothing holding it. Sloyd models a miter as two angle cuts that meet, and the design
check treats that honestly: inv 38's "a sloped face is never a contact", pinned by the user's ruling in
`taperChecks.test.ts` ("the top rail of an upright mitered frame, held only by its miters, is reported"). Stand a mitered
frame on its edge, or put a mitered lid on a box or a mitered top on a case, and the check says

> Top rail is not connected to the floor through touching parts.

and there is nothing the user can do about it except change the joint. In the shop the answer is to reinforce the miter: a
spline, biscuits, dowels, a loose tenon or keys. fu 276 has been open for the joint kinds since 2026-10-16.

This round adds the **hidden spline**: a slot cut square into each of the two miter faces, stopped short of the edges, and a
thin piece of wood glued into both. It is the most general of the five reinforcements. A short one is a loose tenon (a
Domino); a long one runs nearly the whole face; it works on a frame miter (across the width) and a case miter (across the
thickness) alike. The stored slot is the primitive a through spline and a biscuit can extend later (§10).

**Correction to what I told the user at the start of this session:** I said fu 680 (reusing `cutEntry`'s entering bore) made
dowelled miters "close to free". It doesn't. `cutEntry` recognises only an UNTILTED bore along the part's length. A dowel
crossing a miter must be square to the miter plane, which is tilted by the miter angle in each part's frame. Dowelled miters
need a tilted entering bore, a follow-up of their own (§10).

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) **A miter slot**: a new stored feature of a part's mitered end (`Board.miterSlots`, schema 39). It is a rectangular
  slot whose mouth lies ON the miter face and whose floor is PARALLEL to it, at a typed wood depth. It is hole-like, never in
  the bodies, and has ONE home and ONE CONSERVATIVE fault decider (`miterSlots.ts`, `miterSlotFaults`).
- (G2) **The spline joint**: two fault-free slots in two parts, facing each other across the two coinciding miter faces,
  their mouths coinciding. This is a joint (`splineJoints`, §6) that holds either part toward the floor (inv 39 (d), the fourth
  kind of `partners` entry). The upright frame in §1 checks clean once splined.
- (G3) **Spline the miters**: on the multi-selection panel, beside Box joint / Dovetail the corners. One action finds every
  mitered corner among the selected parts (`miterCorners`, §7.1) and cuts N matching slots in both faces of each, sizes Auto
  or typed. Every refusal comes before `edit()`. ONE undo entry.
- (G4) **The spline is wood to cut**: the cut list prints a Splines block (count, size, material, `grain across the joint`), and
  Buying buys it. Each slotted part's line names its slots in shop words.
- (G5) **Identity**: a slot-free project is byte for byte as before in every reader. It has no `miterSlots` key, never `[]`
  and never `undefined` (inv 58's and 67's rule).

**Non-goals** (each filed as a follow-up, §10)
- **Through splines** (the slot running out through both edges, the table-saw box spline). The slot's own fault decider can
  take a `through` flag later. That would be its own rule, not a widening of inv 67's haunch exemption. v1 is stopped only, because a
  through spline shows at the edges and must then be drawn as wood (§6), and v1 draws no spline.
- **Keyed miters** (kerfs sawn across the assembled corner's outside, keys trimmed flush). The kerf crosses both parts from the
  outside edge, so the geometry is different. **Dowelled miters** (a tilted `cutEntry`, fu 680 redefined). **Biscuits** (the
  plate cutter's slot is a circular segment; counting biscuits needs a hardware link to a slot).
- Generate and Refine authoring a slot (fu 322: any `DESIGN_SCHEMA` change is its own round). Joinery choosing a spline.
- A spline material other than the part's, or a glue clearance (§6).
- Compound miters (`across` set), offset miters (`miterFields` null) and miters not at an end of `length`.
- Re-planning: "Spline the miters again" after a resize or an angle edit. The slots keep their stored numbers, and a fault is
  KEPT and noted.

**Anti-goals** (would make this a failure even if it works)
- A spline granted by proximity: two slots that only roughly line up are not a joint (inv 58: support is never granted by proximity).
- A spline missing from the cut list or Buying: it is wood the user must rip and cut.
- Any change to a project with no slot (G5). No change to any existing feature's faults when the part has no slot.

## 3. The stored form: `MiterSlot` (schema 39)

```ts
/** A stopped slot square into the miter face at one end of the part's length (splined miters spec §3, schema 39). */
export interface MiterSlot {
  id: string;            // inv 33: scope per board (per Shape for a Shape), as tenons
  end: 'min' | 'max';    // which end of `length`; that end's ONE end miter is the face
  stationFrom: CutFrom;  // the side of the WIDTH dimension `station` is measured from
  station: number;       // along the face's long axis u, from that edge of the face to the slot's near end (> 0: stopped)
  long: number;          // the slot's length along u (> 0)
  insetFrom: CutFrom;    // the side of the THICKNESS dimension `inset` is measured from
  inset: number;         // along the face's across axis v, from that edge of the face to the slot's near side (> 0)
  short: number;         // the kerf, along v (> 0)
  depth: number;         // the WOOD depth, square to the face, from the face (> 0); the floor is parallel to the face
}
```

**The face frame** (`slotFace(b, end)`, with `slotPrism(b, s)` the slot's prism over it: the ONE readers of a slot's geometry; named `slotFrame(b, s)` in the draft, SM-R13). The face is the kept face of the end's ONE end
miter (`endCutOf`'s rule). It must be a single-slope miter with `face 'length'`, `from === s.end`, no `across`, and
`miterFields` non-null. Otherwise the slot has no face and is faulted `no-miter` (§4). The face is a rectangle:
- **u**, the long axis: the in-face direction square to the part's `thickness` axis. On a frame miter (`miter.along ===
  'width'`) that is the face's diagonal; on a case miter (`miter.along === 'thickness'`), the width. Its sign is fixed so u
  points from `stationFrom`'s side toward the other side of the width.
- **v**, the across axis: in the face, square to u. Its sign points from `insetFrom`'s side of the thickness toward the other.
- **n**, inward: the kept half-space's normal (`keptHalfSpace`), into the wood.

The slot's mouth is the rectangle `[station, station + long] × [inset, inset + short]` in (u, v), measured from the face's
corner on (`stationFrom`, `insetFrom`). Its floor is that rectangle moved `depth` along n. The slot is the convex prism between
them. Every number is measured ON the face, so the slot means the same thing at any miter angle. That is the builder check's
Q1, which a `Mortise` (mouth on a stock face, floor parallel to it) could not express.

**Field table** (inv 40): `MITER_SLOT_FIELDS`, every field but `id`, `satisfies Record<Exclude<keyof MiterSlot, 'id'>, true>`.
The cut list groups by it as a multiset, ids ignored.

**Mirrors** (inv 44, by FLAG FLIPS only, each with its exact `lower…` inverse):
- along `length`, flip `end`;
- along `width`, flip `stationFrom`;
- along `thickness`, flip `insetFrom`.

The face's own frame follows the mirrored miter, because `mirrorAngleCut` already flips the miter's flags. Tests use
`chiralPart`, never a symmetric fixture.

**Links** (inv 45): `miterSlots` is SHARED (`LINK_FIELDS`). It is never carried in a shape-mate's patch (fu 505/672's list
gains it), an empty list is a removal, and the key present as `undefined` REMOVES it (inv 46).

**Load** (`validateMiterSlots`): DROPPED, never clamped, when it is not an object, has an unknown `end`/`stationFrom`/`insetFrom`,
or a number is non-finite or not positive (`station` and `inset` are ≥ 0 on load, so a faulted 0 is kept; the planner never
writes 0). `takeId` repairs duplicates (inv 33). A faulted but well-formed slot is KEPT.

## 4. `miterSlotFaults` — the ONE decider, CONSERVATIVE

Faults in this order:
- `size`: a number non-finite or not positive (`station`, `inset` ≥ 0).
- `no-miter`: the end has no usable miter (§3). When this fires, stop: there is no prism.
- `off-face`: a mouth corner outside the face rectangle (tangent allowed), or on any OTHER angle cut's removed side.
- `breaks-out`: a prism corner outside the stock box or on any angle cut's removed side, with zero skin allowed at the box, as
  holes' `tooDeep` does. The face's own miter is included, at `HOLE_EPS` (C9): the mouth corners lie ON it to rounding
  (−1.8e-15 was measured on a third of flag combinations), so a strict test would fault the planner's own output.
- `meets`: the prism (as a hull, the separating-axis test `mortises.ts` uses) meets any bore (`boreHull`), any mortise piece,
  another slot, a rectangular cut region, a dovetail or finger zone, a round or rect tenon zone, or a curve, profile or band
  (`featureMeetsBox`, `bandRegions`). Touching counts as meeting, and the feature boxes are the whole prism's (inv 67's rule).
  *Amended 2026-12-11 (fu 780):* the curve and profile term was built OPEN at tangency (`featureMeetsBox`), against this rule;
  `slotMeets` now reads the closed `featureTouchesBox`, so touching counts here too. Mortises keep the open test (fu 1023).
  *Amended 2026-12-11 (fu 1023):* mortises now read `featureFloorMeetsBox`, closed on their face axis and open in plane (their own
  `boxMeets` rule for rectangular cuts), not the slots' fully closed test.
  *Amended 2026-12-11 (fu 781):* a band TYPE's thickness edit that ADDS a slot fault is now refused in Materials & prices
  (`bandRowRefusal`); it was KEPT and noted before.

Authoring (the planner) refuses ANY fault. A fault a later edit causes (a resize, an angle edit, a feature added beside it) is
KEPT and noted on Properties and the cut list. A faulted slot is still drawn, red as a faulted mortise is, and joins nothing (§6).

**The other deciders see slots**: `holeFaults`' meets search, `mortiseFaults`' `meets` and every Add-feature refusal that
judges "what this edit ADDS" gain one term: the edit is refused when it ADDS a fault to any slot (`addedMiterSlotFaults`, the
`addedMortiseFaults` pattern). Each term is gated on `miterSlots` being present, so a slot-free part's faults are byte for byte
as before (G5), pinned by the existing fault snapshots.

## 5. Geometry and drawing (invs 16, 47, 48, 50, 51)

- **Hole-like.** `boardBodies` stays slot-free and convex (inv 48), and so do contact, overlap, footprint and weight (§9).
- **Lines** (`miterSlotLines`): the mouth rectangle on the face, which is a real wood edge. The floor and the four walls are drawn
  where `mortiseLines` draws a mortise's (the same visibility rule). Drawings take them as `holeDrawingSegments` takes holes
  (inv 47's sources gain them; a slot-free drawing is byte for byte as before, `drawingIdentity`).
- **Section** (inv 51): `sectionCaps` subtract the slot prism, as bores are subtracted.
- **Snap points**: the mouth's corners and centre (on drawn wood, inv 16), never the floor.
- **Viewport**: the slot draws as lines in the mesh's edge set. X-ray shows it.
- **Plans**: a `Spline slot` row in the key. Joint callouts get a `Spline` tag, unless the key's layout needs the copy review first
  (the builder may defer the tag and record it).

## 6. `splineJoints` — the ONE recogniser (`splines.ts`, new)

`splineJoints(doc: FlatDocument): SplineJoint[]`, in the world (`worldParts`, so mirrors and assemblies are composed). First
match wins, as `dowelJoints` does, and each slot is used once. Parts `a < b` are joined through slot `sa` on `a` and `sb` on `b` when:
1. both slots are fault-free (`miterSlotFaults` empty);
2. the two faces coincide in the world: their kept normals opposite to 1e-9, their planes within `TOUCH` (the faces touch);
3. the two mouths' world corners coincide as sets within `TOUCH` (so `long` and `short` agree to within `TOUCH`, and the
   slots face each other). The checks' contact tolerance, never a looser one.

A `SplineJoint { a, b, pairs: { sa, sb }[] }` needs ONE pair or more. One glued spline is a joint, as one seated rect tenon is (C3).

**The spline** is derived from each pair, never stored, and is not a part:
- `long` × (`sa.depth + sb.depth`) × `short`, exact (inv 18: machined, never rounded);
- its material is part `a`'s (C4), its grain across the joint.

Readers of the joint:
- **The checks** (inv 39 (d)): `partners` gains `a ↔ b` per joint, toward the floor only (`groundedWithout`). Inv 38's list of
  joints that are the exception to "holes are ignored" gains a fourth: a spline joint's slots. The spline is no body, so
  nothing else in the checks changes.
- **The cut list**: a `Splines` block after Hardware, one row per distinct (material, long, width, short), exact, each
  `N × <long> × <width> × <short>, <material>, grain across the joint`. Each slotted part's own line prints
  `spline slot <long> × <short>, <depth> deep, in the <end> miter`. The words go to the copy review.
- **Buying** (`purchase.ts`): each spline is a piece of its material, packed as any part (glue-ups and nesting take it unchanged).
- **Weight** (inv 63, C7): unchanged. A slot is hole-like and is not subtracted, and the spline that fills it is not added. For
  the same material that is exactly right. A spline of another material is a follow-up, along with that material choice.
- **Plans, viewport**: no spline solid in v1. It is hidden inside the joint by definition; the slot lines show where it is.

## 7. Spline the miters

### 7.1 Finding the corners (`miterCorners(flat, ids)`, `splines.ts`)

`miterCorners` considers the selected parts as world parts, so a corner across assemblies counts. A corner is every unordered
pair `(A, B)` where:
- each part has a usable end miter (§3);
- the two ratios are equal to 1e-9;
- their kept planes coincide (§6's condition 2);
- the two face rectangles overlap in that plane with positive area.

The two parts' u axes (§3) must be parallel in the world, to 1e-9. A corner where one member's miter is frame-type and the
other's case-type (one part modelled with its thickness larger than its width) has orthogonal u axes. It is refused with
"<A> and <B>'s miters would run their slots different ways", never passed on to fail the recogniser assertion. The corner's
**shared face** is that overlap. A collinear pair (a 45° scarf splice) passes these conditions and counts as a corner
(C11 takes both parts' stops). Each end belongs to at most one corner; an end matching two others refuses
("<name>'s <end> miter meets two parts").

### 7.2 The fields

`Spline the miters` sits in the multi-selection panel under the corner actions. It is shown when `miterCorners` is non-empty and
says `N mitered corners`. Fields, each Auto or typed, in the document's units (inv 52):
- **Count** (default 1, 1 to 8): N slots of equal length with equal gaps along the shared face's u. Count 1 is a long spline;
  more are loose tenons.
- **Kerf** (`short`): 1/8" (3 mm).
- **Depth**, each side, decided FIRST (C10): Auto = `min(T/2, 1/2")`, cut back to the deepest that leaves 1/16" (2 mm) of wall to
  the faces the slot's v-walls approach (the thickness faces on a frame miter; the inside and outside faces on a case miter),
  then rounded DOWN to 1/16" (1 mm). `T` is the thinner part's thickness. Measured: 3/8" on 3/4" stock at 45° (frame and
  case; the case leaves 0.0656" of wall), 3/16" on a 1/2" case side.
- **Stops**, TWO values, one at each end of the shared face's u run, decided SECOND from that depth (C11): Auto at each end =
  the least that keeps BOTH parts' slots clear of their stock faces there (the larger of the two parts' needs), plus 1/8"
  (3 mm), rounded UP to 1/16" (1 mm). Measured on 3/4" frame stock, depth 3/8": 1/2" at the long-point end and 1/8" at the
  other at 45°, 3/8" and 1/8" at 30°. Typing one stop leaves the other Auto.
- **Count > 1** (C12): N slots of equal length with N − 1 gaps each equal to one slot's length (as much wood as slot), so
  each slot is `(run − stopA − stopB) / (2N − 1)` long.
- **Across**: centred on the shared face's v. Not a field in v1.

The Auto values are closed form over the prism's corners (every limit is a plane, so each is linear in depth and stop). They
are never a search over the decider. The planner then confirms every slot with `miterSlotFaults`, which stays the ONE decider.

### 7.3 The plan (`splinePlan(doc, ids, fields)`, pure)

For each corner, the plan writes one slot per gap in each part's own frame (§3) such that the pair is a spline joint by
`splineJoints`. That is **asserted in the planner** and pinned by test (the stretcher precedent: the recogniser checks the
planner's output). The shared face's u and v map to each part's own `station`/`inset` by that part's flags.
- **Refusals**, every one before `edit()`, one sentence per part (inv 41's style):
  - ratios that differ;
  - a compound or offset miter;
  - a leaning part;
  - any slot fault, named by kind in the decider's order;
  - an end that already has slots ("already splined; remove its slots first", C5);
  - exploded (inv 47).
- **Links and copies**: the slots go to the STORAGE target through `writeBackParts` (keepWorld, inv 46). All of a Shape's users
  must want the same shape-local slots, or the action refuses and never splits the link (inv 61's link post-condition, reused).
  A definition copy's slots appear in every copy, which is right: every copy has the same corner.
- **Canonical form** (C13): the planner writes every slot with `stationFrom: 'min'` and `insetFrom: 'min'`, and a part's
  `miterSlots` in order of (`end` min first, then `station`). The four flag choices all express the same slot, so without one
  form `MITER_SLOT_FIELDS`, the cut-list multiset, `sameShared` and `groupSignature` would read equal slots as different. A
  Shape end reached from two corners is accepted when the two planned slots agree to 1e-9 (planned values, never recognised
  ones: inv 61's rule), and the first is written.
- **A partner outside a definition** (C14): a corner whose two parts sit in different definition copies, or where one is in a
  definition and the other is not, is refused ("<A>'s partner is outside <definition>, so its other copies would get a
  slot with no spline"), unless every copy's corner is splined by the same plan.
- ONE undo entry for all corners. On success the panel notes `Splined N corners, M slots each`.

The **Miter slots** list in Properties shows each slot read-only, with Remove (C6). Editing one side would break the pair silently.

## 8. Schema 39 (the argument the versioning rule asks for)

A bump exists for the refusal gate, so the question is what a schema-38 build (`a2871fb1`) does with a schema-39 document.
`validateBoard` builds each part from known keys only, so 38 **drops `miterSlots` silently**. The user sees the slots vanish,
the frame read `unsupported` again, and the Splines block go. A save at 38 then writes the part without them. That is data loss
with no notice, which the gate exists to stop. **Bump to 39.** The `38 → 39` step adds and validates nothing beyond the new
key's validator (absent defaults to none). `docs/versioning.md` gets its row: "a build one version back would drop every miter
slot on load and on save". **Rollback**: `a2871fb1` refuses projects saved at 39; export first. `c772d815` becomes the
next-older boundary, and the rollback table in `docs/rounds.md` gets the row.

## 9. Every other reader

| Reader | Rule |
|---|---|
| Joinery, Repair, a joined Refine (inv 41) | a new `joineryRefusal` step after the tenon-or-mortise one, document-wide as the others: "Add joinery can't join a part with a splined miter yet: <names>." (C8) |
| Refine (inv 56) | `keptWhole` gains `hasMiterSlots`; the part and its assembly are kept whole, and the kept-list words name the slots |
| Stretch (inv 64) | a spanning part with a slot refuses whole (`stretchPart`, as mortises); a part wholly on one side moves as a placement |
| Lean | the planner refuses a leaning part. A part leaned later keeps its slots, which the decider judges in the part frame (a lean moves nothing in it) |
| Level the ends, angle edits, resizes | slots keep their numbers; a caused fault is KEPT and noted |
| Hardware, labels | unchanged |
| Generate | never authors one; its schema is byte-identical (fu 322). Refine keeps slotted parts whole, so no slot reaches the model |
| Box joint / Dovetail the corners on a slotted part's OTHER end (`boxJoints.ts:292`, `dovetails.ts:551` `featureOf`) | refused, as a mortise is today ("an end move would leave them behind"); C15 |
| Part diagram (`diagram.ts`) | an HTML note under the figure lists the slots (inv 19's note rule); no slot polygon in v1 |
| Design checks' feature messages | a faulted slot reports as `slot-fault`, beside `hole-fault` (one fault, one report) |

### 9.1 Every site the new key reaches (the second builder check's list; `tsc` catches only the first three)

Caught by `tsc`: `LINK_FIELDS` (`links.ts`), `_shapeMatchesTable`, `_sharedPrimitives`. **Silent, each needs an explicit
branch and a test**, because each falls through to a generic `b[k]` read or a spread:
- `links.ts` `sharedOf` (a Link would drop the slots), `sharedPatch` (deep copy; `[]` is a removal), `sameShared` (compare by
  `MITER_SLOT_FIELDS` in order with ids, never by reference);
- `shapes.ts` `resolveBoard` (a skip line, so a slot-free shaped part has no key: G5);
- `treeEdit.ts`:
  - **`valueOf` (the most dangerous)**: without a `lowerMiterSlots` branch, a mirrored instance's slots are stored with
    world-hand flags and the joint silently stops being recognised;
  - `changedKeys`, `withShapeFeatures`, `lowerOwnMirror`, `storedValue` (ABSENT on removal), `groupSignature` (id-free, in order),
    and the deep copy;
- `treeOps.ts` Group and Ungroup copies (never share one array);
- `frames.ts`' composition (`mirrorMiterSlots` at the mirrored-instance step);
- `document.ts`' `validateBoard` return list (`validateMiterSlots`);
- `boxJoints.ts` and `dovetails.ts` `featureOf` (C15).

`roleLinks.alignedTo` is unreachable (Refine keeps slotted parts whole); it is listed so the builder knows that is deliberate.

## 10. Follow-ups to file with this round

- Through splines (a `through` flag, drawn as wood at the edges).
- Keyed miters.
- Dowelled miters: a tilted entering bore, the `cutEntry` twin (fu 680 redefined).
- Biscuits: the lens slot, and hardware linked to a slot.
- A spline material, its weight, and a glue clearance.
- Spline the miters again.
- An across offset (a case spline nearer the heel).
- Splines drawn as solids in X-ray.
- Generate authoring splines.
- Joinery choosing a spline.

## 11. What it costs if wrong (my calls)

- **C1, a new feature, not a `Mortise`.** The draft's `Mortise` form failed the builder check. `mortiseFrame` puts a mortise's
  floor parallel to its stored face, here the `length` end plane, so on a frame miter one end of the slot is a full slot-length
  deeper than the other. Fixing that inside `mortiseFrame` would change what existing stored mortises mean, which needs a bump
  anyway. A dedicated feature costs the bump and a new home, but every number is measured on the face, no mortise reader
  branches, and joinery's words name the slot. If wrong, the cost is one more feature home to maintain.
- **C2, slots are hole-like** (not in the bodies). The checks, contact and weight stay byte for byte. A spline therefore never
  shows as wood. That is right for hidden splines and is the reason through splines wait.
- **C3, one spline is a joint**, as one rect tenon is. If two are wanted, it is a constant.
- **C4, the spline's material is part `a`'s.** Plywood splines are common; a field is a follow-up.
- **C5, no re-plan over existing slots.** Remove and run the action again.
- **C6, slot fields are read-only.**
- **C7, weight unchanged** (builder check Q2): the draft added the spline's weight on top of a part whose slot was never
  subtracted, which counted the wood twice.
- **C8, joinery refuses a whole document with a slot** (builder check Q3), as it does for tenons and mortises today. Exempting
  mitered ends from joinery is a follow-up if it bites.
- **C9, the own-miter test at `HOLE_EPS`.** Without it the planner faults itself at random.
- **C10–C12, Auto order and sizes.** Depth first, then two stops, then the count rule. Each is a default the user can type over.
- **C13, one canonical flag form and order.** If a Shape's users want different-looking but equal slots, they still compare equal.
- **C14, refuse a corner that crosses a definition's boundary.** The alternative would print slots with no spline in other copies.
- **C15, no corner joint on a slotted part's other end.** This is mortises' rule. Lifting it means rebasing slots on an end move.
- **Stopped only in v1.** The table-saw through spline is the commonest box spline; it is chunk 2's natural first job.

## 12. Verification

- **Unit (TDD)**:
  - `slotFace` / `slotPrism` on frame and case miters at 45° and 30°;
  - `miterSlotFaults`, each kind mutated;
  - G5 identity across every fault decider and reader;
  - mirrors by flag flips on `chiralPart` with exact inverses;
  - links (SHARED, no shape-mate patch);
  - load (drop vs keep);
  - `splineJoints`, each condition mutated, mirrored, across assemblies;
  - `miterCorners`;
  - `splinePlan`: the recogniser assertion, each refusal before `edit()`, the link post-condition, one undo entry;
  - the upright frame of `taperChecks.test.ts` splined checks clean, while unsplined it still reports (both pinned);
  - a mitered box with a mitered lid;
  - the cut list's Splines block and Buying;
  - weight identity;
  - the v38 → v39 migration and the refusal of 40.
- **Browser** (the user's Chrome on the dev server, `localhost:5199`):
  - a picture frame and a mitered box, each splined in one action;
  - the slot lines on the miter faces in the viewport, X-ray and section;
  - the Plans sheet;
  - the cut list's Splines block;
  - one undo.

  The by-eye list goes to the user.
- **Build and suite**: `npm run build` (the typecheck gate), the full suite, perf guards quiet.

## Amended (build)

Rulings and differences from the build (2026-11-03, branch `splined-miters` off `847d09b2`, commits `29eb513b..9b102ab3`, 10 code
tasks each reviewed; the controller's ledger `.superpowers/sdd/2026-11-03-sloyd-splined-miters/progress.md`). **Status: awaiting the
user's approval.** Each line says what was decided, why, and what it costs if wrong. Inv 68 (`docs/invariants.md`) states the build.

- **SM-R1 (Task 4): the decider lives in `miterSlotFaults.ts`, not `miterSlots.ts`** (§2 G1, §4). It reads mortises, holes and the joint
  zones, which reach `frames.ts`, which imports `miterSlots.ts`: an import cycle otherwise. `miterSlots.ts` keeps the fault KIND type.
  *Cost if wrong:* one more file; every reader imports the decider from there.
- **SM-R2 (Task 4): EVERY plane is tested at `HOLE_EPS`**, not only the face's own miter (§4, C9), as mortises' are. *Cost if wrong:* a
  corner within 1e-9 past another angle cut's plane reads as inside (never under 1e-9 of real wood).
- **SM-R3 (Task 4): a FLOOR corner on a box face is `breaks-out`** (zero skin breaks through), following holes' `tooDeep` code, which
  faults zero skin; §4's "with zero skin allowed at the box" misread it. *Cost if wrong:* a slot exactly to a face is refused rather than
  allowed.
- **SM-R4 (Task 4): which edits are guarded** (§4 "every Add-feature refusal that judges what this edit ADDS", §9 "angle edits … KEPT").
  `updateAngleCut` is NOT guarded (§9 binds over the plan's list: an edited chamfer may run into a slot, kept and noted); `addAngleCuts`
  IS (adding a chamfer into a slot is an Add); Mortise to fit, Add stretcher, Add apron, Bore leg sockets, Add joint (cam), Fit the
  stretcher again and Fit the apron again are guarded too (the Fit actions differentially, so a fault the re-fit leaves is kept). A band
  TYPE's thickness edit is not guarded; a fault it causes is KEPT (fu 781). *Cost if wrong:* a few extra refusals on rare layouts.
- **SM-R5 (Task 5): a faulted slot draws as a faulted mortise does today: clipped to the stock, in the ordinary edge colour, NOT red**
  (§4's "red as a faulted mortise is" rested on a false premise: a faulted mortise is not red). *Cost if wrong:* a faulted slot is less
  visible in the viewport; Properties, the cut list and the checks still note it.
- **SM-R6 (Task 6): a kept slot fault is reported as `slot-fault` inside `checkDesign`** (beside the other checks), not in
  `evaluateDesign` where `hole-fault` is; no model authors a slot, and `problemKey` keys it by message. *Cost if wrong:* joinery's paths
  see a fault kind they never cause (unreachable after C8's refusal).
- **SM-R7 (Task 7): the metric depth cap is 12 mm** (1/2" rounded down; §7.2 gave no mm value). *Cost if wrong:* a 12 vs 13 mm default.
- **SM-R8 (Task 7): exploded makes Spline the miters return null, a silent no-op** (Box joint the corners' precedent), not a sentence;
  the panel is disabled by `EditLock` anyway. *Cost if wrong:* none visible.
- **SM-R9 (Task 7): the typed stops are PHYSICAL per corner** (§7.2 measures stops physically; fields keyed to document order would land
  a typed stop on different ends at different corners). A frame-type corner: `stops[0]` at the LONG POINT (outside) end, `stops[1]` at the
  short point; a case-type corner: `stops[0]` at the run end LOWER along the world axis the run is nearest to; a collinear scarf: part
  `a`'s long point. The panel's labels `Stop at the long point` / `Stop at the other end`, with the case meaning stated under them.
  *Cost if wrong:* a typed stop's end differs from what the user meant on case corners (Auto unaffected).
- **SM-R10 (Task 9): Buying buys splines in board-foot and sheet modes too, a line per thickness** (the anti-goal "a spline missing from
  Buying" binds), and the Splines rows are NUMBERED after the last part row. *Cost if wrong:* tiny board-foot lines and a whole sheet at the
  spline thickness (fu 786); a numbering the copy review may change (fu 777).
- **SM-R11 (Task 9 fix round): the planner snaps each slot's `long` DOWN to the grid (1/16", 1 mm) and the remainder joins the second
  stop**, so equal corners write bitwise-equal slots (metric Auto produced longs 1 ulp apart, giving duplicate Splines rows; inv 18 forbids
  fuzzy grouping, so the fix is at the source). §7.2's `(run − stopA − stopB) / (2N − 1)` is the length BEFORE the snap. *Cost if wrong:*
  slots up to one grid step shorter than the exact fit.
- **SM-R12 (Tasks 2, 5): slots are written only through `withMiterSlots`, in the C13 canonical order, and `groupSignature` and
  `lowerMiterSlots` compare in that order (no sort of their own)**; the joint callouts' `Spline` tag (§5) is DEFERRED (fu 778).
  *Cost if wrong:* a writer bypassing `withMiterSlots` would read equal Shapes as different.
- **SM-R13 (Task 3): `slotFrame(b, s)` is built as `slotFace(b, end)` (the face: corner, u, v, n, U × V) and `slotPrism(b, s)` (the mouth
  and floor)**, with `slotMiter(b, end)` the usable-miter test and `slotHull` / `slotPlanes` over the prism; §3 and §12 now say so. `endCutOf`
  moved to `angleCuts.ts` (re-exported by `roundTenons.ts`) and the mortise hull math to `hulls.ts`, so `miterSlots.ts` needs no cycle.
  *Cost if wrong:* names only.

- **SM-R14 (final review fix wave): Auto's stops also clear RECTANGULAR CUT REGIONS** (§7.2's "clear of their stock faces" widened: on
  a 4-part 3/4" frame rabbeted 3/8" × 3/8" at the inside back edge, the commonest picture frame, Auto refused "would run into another
  cut…"). (a) A region the slot run's box would touch (`stockChecks`' regions, the ones the decider's `meets` reads) is one more
  closed-form limit along u: the least stop putting every prism corner at that end past the region's far side on one dimension u moves
  along (linear in the stop; still never a search over the decider), taken at the run end that clears it with the smaller stop and over
  BOTH parts, as the other limits are; then the allowance and the rounding as before. On the rabbeted frame: 11/16" at the inside
  (`(3/8)·√2 + 1/8` up to 1/16"), 1/2" at the long point. A region no end clears within the run, or whose stop leaves no slot, refuses
  naming its part (`A cut in <part> sits where the spline slots would go, and no stop clears it — move or remove the cut first.`).
  (b) A planned slot that `meets` something toward one end of its run (its two halves judged by the decider: a diagnosis of the planned
  slot, not a search) says which stop to raise (`… would run into another cut, hole or joint — raise the stop at the long point.` /
  `… at the other end.`); else §7.3's sentence. Copy drafts, to the copy review (fu 777). *Cost if wrong:* Auto's stops longer than the
  user wanted on cut parts (typed stops still override).

- **SM-R15 (Task 12; the user's ruling 2026-11-04, browser checks 3 and 4): a selected part's LINE colour is chosen by contrast.**
  The selected line was `#c8955a` on every part, nearly lit pine, so every line on a selected light part's faces (hole rims, mortise
  mouths, miter slots) vanished. `edgeContrast.ts` `selectedEdgeColor(color)` takes whichever of `#4a3520` (dark) and `#c8955a` (light)
  has the higher WCAG contrast ratio against the part's colour (a tie: dark); every built-in wood takes the dark line but walnut
  (pine 6.18 : 1.42, oak 4.60 : 1.06, MDF 4.19 : 1.04, cherry 2.15 : 2.02 — close). The emissive glow keeps `#c8955a`. *Cost if
  wrong:* the selected outline reads darker than before on light woods (the user judges by eye).
- **SM-R16 (Task 12; the user's ruling 2026-11-04, "Feature lines on top"): in X-ray only, the SELECTED part's FEATURE lines (hole
  rims, mortise mouth/step/exit, miter slot mouth/walls/floor) draw on top** — no depth test, after everything faded — in the selected
  line colour; its body edges and glue lines stay depth-tested (a live preview with every line on top also showed the hidden back
  edges). BoardMesh splits its one edge geometry into `edges` and `featureLines` (one build; the same segments, inv 16); outside X-ray
  the feature lines take exactly the edges' material. View state only (invs 43, 47); a section still clips them (inv 51). *Cost if
  wrong:* a selected part's hidden feature lines (a far rim, a buried slot) show through in X-ray, which is the point. *Amended by
  fu 830 (2026-12-08, the user's pick):* hole rims leave the on-top set (a faulted hole's stay); X-ray shows those holes as faint voids.
- **SM-R17 (copy review fu 777; the user's approval 2026-11-04, items A–I): the wording.** An end is named `the miter at <Part>'s length
  <end> end` everywhere (the bench line, the refusals, the checks' note); Buying's spline note reads `resaw or plane … stock to …, then cut
  the splines across its grain`; the success note counts `splines`; the frame-against-case refusal names each part's across dimension; the
  two-parts refusal says to select only the pair; the too-short refusal says `slots`; the case-miter note says `the first stop is at the
  lower end`; the definition refusal names the other copies and the remedy. Strings only (all in `splineText.ts`); no behaviour changes.

## Amended (code review R5, 2026-11-22; D8 narrowed, the user's ruling)

Station rounding was replaced where its reference was not shared by every placement (code review M2, M4: two placements of one
part, one turned or mirrored, or either part as side `a`, planned different numbers and the action refused "linked, but their corners
would give …"). On a CASE corner with both stops Auto, the snap's remainder is split between the two ends (each slot's inset from its nearer stop rounded down), where it used to join the `stops[1]` end (the lower WORLD end decides which that is). A frame corner (the long point) and a typed stop are unchanged. Full text: `docs/invariants.md` inv 68; fu 875.
