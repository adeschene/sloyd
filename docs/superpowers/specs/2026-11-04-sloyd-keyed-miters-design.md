# Keyed miters (fu 768) — design

Status: APPROVED 2026-11-04 ("approved"). Builder check taken 2026-11-04: it EXECUTED §3 and §7.1 on the real modules and the `splineFixtures`
frame and box (θ exact at 45°, 60°, 30°; the two parts' triangles coincide to 6.7e-16; a mixed frame/case corner passes once
`splineDifferentWays` is skipped; a scarf's edges are `U` apart) and raised three questions, settled as my calls C11–C13. The user picked this round ("Keyed miters (fu 768)") and skipped the design questions ("skip the
questions"), so every decision below is **my call** unless quoted, with what it costs if wrong (§11). Production `6cf976fc`,
schema 40 (copy review fu 789 merged `8ff7fcac`, not deployed: strings only). **SCHEMA 41** (§8).

Read first: the splined miters spec (`2026-11-03-sloyd-splined-miters-design.md`) with its Amended list (SM-R1–R17), and the
through splines spec (`2026-11-04-sloyd-through-splines-design.md`) with TS-R1–R16. This round is their sibling: a new stored
feature beside `MiterSlot`, built from the same parts (`slotMiter`, `slotFace`, `miterCorners`' candidate test, the hull and
piece math in `hulls.ts`, the spline material, the halves drawn as wood). It changes no rule for slots on a key-free part; on
a keyed part the slot side sees kerfs (C12). Governing invariant: 68
(the nearest relative), and 38, 39 (d), 40, 41, 44, 45, 46, 47, 48, 49, 50, 51, 56, 63, 64.

## 1. What and why

A keyed miter is the other common way to reinforce a miter, and the decorative one. The frame or box is glued up first. Then
it rides a cradle over the table saw, corner down, and the blade saws a kerf straight into the outside corner, square to the
corner's edge. A thin key (often a contrasting species) is glued into each kerf and trimmed flush. The key shows on both
outside faces as a thin stripe running in from the corner.

- On a **picture frame** (frame miters, the corner's edge running through the frame's thickness) the kerf is parallel to the
  frame's face. There are usually one or two keys across the thickness.
- On a **mitered box** (case miters, the corner's edge running up the box's height) the kerf is level. There are usually two
  to four keys up the corner.

Today Sloyd can splice a miter with a hidden or through spline (inv 68), but not key one. A keyed box or frame is one of the
commonest small projects, and its cut list needs the keys.

The geometry differs from a slot (spline spec §2, fu 768): a slot is a prism with its floor parallel to the miter face. A key
kerf is a slab square to the corner's edge, cut in from the outside corner to a depth. In each part the kerf is a TRIANGULAR
prism bounded by the miter face, the part's outside face and the kerf's bottom (§3).

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) **A miter key kerf**: a new stored feature of a part's mitered end, `Board.miterKeys` (schema 41). It is hole-like, never in
  the bodies. It has ONE home (`miterKeys.ts`) and ONE CONSERVATIVE fault decider (`miterKeyFaults`, in `miterKeyFaults.ts`, the
  SM-R1 split that avoids the import cycle).
- (G2) **The key joint**: two fault-free kerfs in two parts whose miter faces coincide and whose kerfs coincide (§6). It is a
  joint that holds either part toward the floor (inv 39 (d), a FIFTH kind of `partners` entry). One key is a joint.
- (G3) **Key the miters**: on the multi-selection panel, below Spline the miters. One action finds every mitered corner among the
  selected parts, saws N matching kerfs across each, picks a key material, and makes ONE undo entry. Every refusal comes before
  `edit()`.
- (G4) **The key is wood**: drawn as wood in the viewport (it shows), listed in the cut list's Keys block, bought by Buying, and
  weighed at its own material (§6).
- (G5) **Identity**: a key-free project is byte for byte as before in every reader. No `miterKeys` key, never `[]`, never
  `undefined`.

**Non-goals** (follow-ups, §10)
- Angled (tilted) keys, the decorative crossing pattern. v1 kerfs are square to the corner's edge.
- Keys on a corner that also has a spline. The decider's `meets` refuses a kerf that runs into a slot. Remove one first.
- A kerf through a chamfered, profiled, banded or rounded corner edge. Each is refused (`breaks-out` or `meets`).
- Keys on a compound or offset miter, on a leaning part, or on a collinear scarf (§7.1).
- Key the miters again after a resize. A kerf keeps its numbers, and a caused fault is KEPT and noted.
- A key's fill in section caps or on the Plans sheet (as through splines, fu 796). Joint callouts naming keys.
- Generate and Refine authoring keys (fu 322). Joinery choosing keys.
- Editing a kerf in Properties. Rows are read-only with Remove (the spline spec's C6).

**Anti-goals**
- A key granted by proximity. Two kerfs that only roughly line up are not a joint (inv 58).
- A key missing from the cut list, Buying or the weight.
- Widening any slot rule, inv 67's haunch exemption or any existing fault rule to let a kerf pass. Kerfs get their own decider.
- Any change to a project with no kerf (G5).

## 3. The stored form: `MiterKey` (schema 41)

```ts
/** A key kerf sawn square into the outside corner of the miter at one end of the part's length (keyed miters spec §3, schema 41). */
export interface MiterKey {
  id: string;                    // inv 33: scope per board (per Shape for a Shape), as slots
  end: 'min' | 'max';            // which end of `length`; that end's ONE usable end miter
  line: 'width' | 'thickness';   // the dimension the corner's edge runs along (the miter's other cross dimension)
  from: CutFrom;                 // the side of `line` that `at` is measured from
  at: number;                    // from that side to the kerf's near face, along `line` (≥ 0)
  kerf: number;                  // the kerf's width along `line` (> 0)
  depth: number;                 // how far in from the corner's edge, measured ON the miter face, square to the edge (> 0)
  material?: MaterialId;         // the key's material, present only when picked (the spline material's rule, through splines §6a)
}
```

**The corner's edge.** A usable end miter (`slotMiter`: one single-slope end miter, `face 'length'`, no `across`, `miterFields`
non-null) slopes along one cross dimension, `c.along`. The LONG POINT is the side of `c.along` where the miter removes no wood
(`depthAt` 0). There the miter face meets the part's OUTSIDE face (the `c.along` face on the long-point side) in a straight
edge, the corner's edge. It runs along the other cross dimension, which must equal `line`: `thickness` on a frame miter
(`c.along === 'width'`), `width` on a case miter. Storing `line` makes the mirror rule a plain flag flip (below). A kerf whose
`line` disagrees with its miter has no frame and is faulted `no-miter`.

**The kerf's triangle** (`keyPrism(b, k)`, the ONE reader of a kerf's geometry, part-local). Let:
- `P` = the point on the corner's edge at `line` coordinate `t`;
- `e` = the unit direction IN the miter face, square to the edge, pointing away from it (toward the short point);
- `w` = the unit direction IN the outside face, square to the edge, pointing into the part (toward the part's middle);
- `θ` = the angle between `e` and `w` (the wedge of wood at the long point: 45° on a 45° miter, 90° − the miter angle).

The kerf's cross-section is the triangle `P`, `P + depth·e` (on the miter face), `P + (depth / cos θ)·w` (on the outside face).
Its bottom is square to `e`, because the blade saws along the corner's bisector, which lies in the miter face. The kerf is that
triangle swept along `line` over `[a0, a0 + kerf]`, where `a0 = at` when `from` is `min`, else `b[line] − at − kerf`. Six
vertices, closed form, convex. Every number is measured on the face or on the edge, so a kerf means the same thing at any
miter angle. `e` reuses `slotFace`'s axes (`±u` on a frame miter, `±v` on a case miter). The builder derives the signs from
`slotFace` and the long-point side, and pins them on frame and case miters at 45° and 30°, both ends, every flag (`chiralPart`).

**The face run** `R`: the face's extent along `e` (`U` on a frame miter, `V` on a case miter). A kerf needs `depth < R`, or it
would saw the corner off.

**Field table** (inv 40): `MITER_KEY_FIELDS`, every field but `id`, `satisfies Record<Exclude<keyof MiterKey, 'id'>, true>`, with
`material` compared by name when present (`MITER_SLOT_FIELDS`' rule). The cut list groups by it as a multiset, ids ignored.

**Mirrors** (inv 44, flag flips only, each with an exact `lower…` inverse): along `length`, flip `end`; along `line`, flip `from`;
along the third dimension, nothing (the miter's own flags flip, and the long point follows them). `chiralPart` tests.

**Links** (inv 45): `miterKeys` is SHARED (`LINK_FIELDS`), never in a shape-mate's patch, an empty list is a removal, and the key
present as `undefined` REMOVES it (inv 46).

**Canonical form**: written only through `withMiterKeys`, with `from: 'min'`, in order of (`end` min first, then `at`). This is
SM-R12's rule for slots.

**Load** (`validateMiterKeys`): an entry is DROPPED when it is not an object, has an unknown `end`, `line` or `from`, or has a
number that is non-finite, or `kerf`/`depth` not positive, or `at` negative. An unknown `material` drops the key's `material`
field only. A faulted but well-formed kerf is KEPT. `takeId` repairs duplicate ids (inv 33).

## 4. `miterKeyFaults` — the ONE decider, CONSERVATIVE

Faults in this order (copying the slot decider's shape and its `HOLE_EPS` on every plane, SM-R2):
- `size`: a number non-finite, `kerf` or `depth` not positive, `at` negative.
- `no-miter`: no usable miter at `end`, or `line` is not its edge's dimension. Stop here: there is no prism.
- `off-face`: the kerf's run `[a0, a0 + kerf]` is not inside `[0, b[line]]`, or `depth ≥ R` (the bottom reaches the far edge of
  the face), or a vertex on the miter face lies on another angle cut's removed side.
- `breaks-out`: a vertex outside the stock box, or on any angle cut's removed side, each plane at `HOLE_EPS` (C11). There is
  **no zero-skin rule** for a kerf: a kerf is sawn in from the outside, so its edge vertices lie ON two box faces (the outside face
  and the length end face, since `depthAt` is 0 at the long point) and its outside-face vertices ON the outside face, by
  construction. That is the kerf's own shape, not an exemption from a slot rule, and the slot decider's zero-skin clauses
  (`floorBreaksBox`) are not called. A chamfer or roundover on the corner's edge puts `P` on a removed side, an outside-face
  vertex past the part's far end or into a chamfer along the outside face lies outside, so each is refused (CONSERVATIVE).
- `meets`: the prism's hull meets any bore (`boreHull`), mortise piece, miter slot, other kerf, rectangular cut region, dovetail or
  finger zone, round or rect tenon zone, or a curve, profile or band (the slot decider's list, inv 67's whole-prism boxes).
  Touching counts.

**The slot side sees kerfs (C12).** `miterSlotFaults`' `meets` gains one term, a kerf's hull, gated on `miterKeys` being present,
so a key-free part's slots are judged byte for byte as before. Spline the miters refuses an end that already has kerfs
(`already keyed; remove its keys first`, draft), mirroring §7.3's refusal the other way. Inv 68's condensed text gains the term.

Authoring refuses ANY fault. A fault a later edit causes is KEPT and noted on Properties and the cut list. A faulted kerf draws
clipped (SM-R5) and joins nothing. **The other deciders see kerfs**, as they see slots (SM-R4's list, the same edits guarded,
`addedMiterKeyFaults`), each term gated on `miterKeys` being present (G5).

## 5. Geometry and drawing (invs 16, 47, 48, 50, 51)

- **Hole-like.** `boardBodies` stays kerf-free and convex (inv 48), and so do contact, overlap and footprint.
- **Lines** (`miterKeyLines`): the triangle at each end of the kerf's run, and the three edges along `line` (on the edge, on the
  miter face at the bottom, on the outside face at the bottom). Clean kerfs draw their own corners; faulted ones are clipped to
  the stock (SM-R5). Drawings take them as `holeDrawingSegments` takes slots (`drawingIdentity` for key-free drawings). In views
  without hidden lines, draw the kerf's edges that lie on the outside face (they show), as TS's C11 does for through slots.
- **Section** (inv 51): `sectionCaps` subtract the kerf prism (the void, as through splines).
- **Snap points**: the kerf's vertices on the outside face and on the edge (drawn wood, inv 16), never the bottom on the miter
  face (inside a glued joint).
- **The key drawn as wood** (viewport only): `keyHalves(flat)`, the `throughSplineHalves` pattern. For every joined pair it
  returns each part's kerf prism, board-local, keyed by the part's world occurrence, with the key's material. `BoardMesh` draws
  them as through-spline halves are drawn (flat colour, `FrontSide`, polygon offset, inside the part's group, so a half explodes,
  fades, hides and clips with its part). An unjoined or faulted kerf is an empty kerf: lines only. The shade is checked by eye.
- **Plans**: a `Miter key` row in the Plans key (draft: `Miter key <kerf>, <depth> deep`). No fill.

## 6. `keyJoints` — the ONE recogniser (`keyedMiters.ts`)

`keyJoints(doc: FlatDocument): KeyJoint[]`, in the world, `splineJoints`' structure: parts `a < b`, first match wins, each kerf
used once. Kerf `ka` on `a` and `kb` on `b` pair when:
1. both are fault-free (`miterKeyFaults` empty);
2. the two miter faces coincide: kept normals opposite to 1e-9, planes within `TOUCH`;
3. the two kerfs' four MITER-FACE vertices coincide as sets within `TOUCH`, both ways round (`covered` both ways, the reason in
   `isSplinePair`'s comment). So the edges, the depths and the kerf runs agree.

`KeyJoint { a, b, pairs: { ka, kb }[] }` needs one pair or more.

**The key** is derived per pair, never stored, and is not a part. Its shape is the union of the two triangles: a triangle with
apex angle `2θ`, height `depth` (along the bisector) and base `2·depth·tan θ`, `kerf` thick.
- **Cut list** (`Keys` block, after Splines): one row per distinct (material, base, height, kerf). The blank is `base × height`,
  each rounded UP to the grid (1/16", 1 mm), since a key is cut oversize and trimmed flush (TS's C9 reasoning; never round down).
  Draft: `N × <base> × <height> × <kerf>, <material>, cut to a triangle, trim flush`. Each keyed part's own line prints
  `N keys <kerf> wide, <depth> deep, in the miter at <Part>'s length <end> end` (SM-R17's naming).
- **Material**: `ka.material ?? partA.material` (the spline's rule). The planner writes the same `material` on both kerfs, or neither.
  `materialUses` counts kerf materials on parts, Shapes and definitions (inv 49).
- **Buying**: the key blank is a piece of its material, packed as a spline is, including a key-only material (TS's C14).
- **Weight** (inv 63): a JOINED kerf's wood comes off its part and its half of the key is weighed at the key's material, by the
  kerf's exact volume (`½ · depth² · tan θ · kerf`, the triangle's area times the kerf), `keyFills` beside
  `splineFills`. With NO stored material the net change is zero (same density), so the weight stays byte for byte only if the
  code skips the term then. It must (G5 and the spline's C7). A no-density key material makes the total partial and names it.
  An unjoined kerf is not subtracted (an empty kerf, as an unjoined slot; recorded).
- **The checks** (inv 39 (d)): `partners` gains `a ↔ b` per joint, toward the floor only. Inv 38's list of exceptions to "holes
  are ignored" gains a fifth: a key joint's kerfs.

## 7. Key the miters

### 7.1 Finding the corners (`keyCorners(flat, ids)`)

`miterCorners`' candidate test (equal ratios to 1e-9, coinciding planes, overlapping faces, each end in at most one corner, the
same refusals for compound, offset and two-partner ends), with two changes:
- the two parts' u axes need NOT be parallel. A frame-type end meeting a case-type end (one part modelled with its thickness
  larger than its width) is still one corner, because the kerf is defined by the edge, not by u. The spline refusal
  `splineDifferentWays` does not apply.
- the two corner EDGES must coincide in the world (as a line, within `TOUCH`). A collinear scarf (each part's long point on the
  other's short point) has no outside corner and is refused: `<A> and <B> meet in a straight line, so there's no outside corner
  to key.` (draft).

The corner's **edge run** is the overlap of the two edges along the line. Every kerf sits inside it.

### 7.2 The fields

Shown when `keyCorners` is non-empty, with `N mitered corners`. Each field is Auto or typed, in the document's units (inv 52):
- **Count** (1 to 8): Auto = `floor(L / 1.5")` (38 mm), at least 1, at most 8, where `L` is the edge run. A 3/4" frame gets 1, a 4"
  box 2, a 6" box 4.
- **Kerf**: 1/8" (3 mm).
- **Depth**: Auto = the deepest that leaves 1/8" (3 mm) of face beyond the bottom (`R − depth`, over both parts), capped at 3/4" (19
  mm), rounded DOWN to 1/16" (1 mm). It also stays clear of rectangular cut regions (SM-R14's rule turned to depth, closed form,
  never a search over the decider). Measured from the formula: 9/16" on a 1/2" box at 45° (`R = 0.707`), 3/4" on a 3/4" box or a
  2" frame.
- **Spacing**: even. Key `i` of `N` is centred at `L·(2i + 1)/(2N)` along the run, and its near face `at` is rounded to the
  NEAREST grid step, so the bench numbers read clean and equal corners write bitwise-equal kerfs (SM-R11's reason). The rounding is
  done once, in the corner's own frame, before mapping to each part.
- **Key material**: `Same as the part` (default, stores nothing) or any catalog material (through splines §6a's select).

### 7.3 The plan (`keyPlan(doc, ids, fields)`, pure) and the action

As `splinePlan` (§7.3 of the spline spec, every rule): one kerf per key in each part's own frame, canonical form, **asserted**
by `keyJoints` in the planner; links and copies through `writeBackParts` (keepWorld) with the link post-condition; a partner
outside a definition refused (C14 there); ONE undo entry; exploded a silent no-op (SM-R8). Refusals, before `edit()`, one
sentence per part:
- ratios that differ; a compound or offset miter; a leaning part; a collinear scarf;
- an end that already has kerfs (`already keyed; remove its keys first`) or slots (`already splined; remove its slots first`: keys
  and splines on one miter are a non-goal);
- `N` keys not fitting the run: with §7.2's even spacing each gap between keys is `L/N − kerf`, so the plan refuses when that
  gap is less than one kerf, `L < 2N·kerf` (C13; draft: `The corner between <A> and <B> is too short for this many keys.`);
- any kerf fault, named by kind in the decider's order (draft: `The key kerf in the miter at <Part>'s length <end> end would run
  into another cut, hole or joint.`);
- a picked key material not in the project.

The success note: `Keyed N corners, M keys each` (draft). All strings go in `keyText.ts`, to a copy review after the build.

**Properties**: a `Miter keys` list on a keyed part, one read-only row per kerf (`Key <kerf> wide, <depth> deep, <at> from the
<side>`, draft) with Remove.

## 8. Schema 41

What does a schema-40 build (`6cf976fc`, or `8ff7fcac`) do with a schema-41 document? `validateBoard` builds each part from known
keys only, so it **drops `miterKeys` silently**. The keys vanish, the frame or box reads unsupported again, the Keys block goes, and
the next save writes the parts without them. That is silent data loss. **Bump to 41.** The `40 → 41` step adds nothing: absent
means no kerfs, and only the validator is new. `docs/versioning.md` gets the row ("a build one version back would drop every miter
key on load and on save"). **Rollback**: `6cf976fc` (and `8ff7fcac`) refuse projects saved at 41; export first. `docs/rounds.md`'s
table gets the row.

## 9. Every other reader

The splined miters spec's §9 table, applied to kerfs:

| Reader | Rule |
|---|---|
| Joinery, Repair, a joined Refine (inv 41) | refuse a document with a kerf, as with a slot (`joineryRefusal`, one more step) |
| Refine (inv 56) | `keptWhole` gains `hasMiterKeys`; the part and its assembly are kept whole; the kept-list words name the keys |
| Stretch (inv 64) | a spanning part with a kerf refuses whole; one wholly on one side moves as a placement |
| Lean | the planner refuses a leaning part; a part leaned later keeps its kerfs, judged in the part frame |
| Level the ends, angle edits, resizes | kerfs keep their numbers; a caused fault is KEPT and noted |
| Box joint / Dovetail the corners on the other end | refused, as for a slotted part (C15 there) |
| Part diagram | an HTML note under the figure lists the kerfs (inv 19) |
| Design checks | a faulted kerf reports as `key-fault`, beside `slot-fault` (SM-R6's placement) |
| Hardware, labels, Generate | unchanged; Generate's schema is byte-identical (fu 322) |

**Every site the new key reaches** (the spline spec's §9.1 list; `tsc` catches only the first three): `LINK_FIELDS`,
`_shapeMatchesTable`, `_sharedPrimitives`; then, silent and each needing an explicit branch and a test: `links.ts` `sharedOf`,
`sharedPatch`, `sameShared`; `shapes.ts` `resolveBoard`; `treeEdit.ts` `valueOf` (the dangerous one: a mirrored instance's kerfs
lowered through `lowerMiterKeys`), `changedKeys`, `withShapeFeatures`, `lowerOwnMirror`, `storedValue`, `groupSignature`, the deep
copy; `treeOps.ts` Group and Ungroup copies; `frames.ts`' mirrored-instance step; `document.ts` `validateBoard`; `boxJoints.ts` and
`dovetails.ts` `featureOf`; `materials.ts` `materialUses`. The builder re-walks every site that names `miterSlots` and decides
for each whether kerfs need the same branch (most do).

**Inv 68 grows a sibling.** A new invariant 69, in full in `docs/invariants.md` and condensed in CLAUDE.md: a miter key kerf is a
STORED feature of a part's mitered end (schema 41); `miterKeys.ts` its ONE home (`keyPrism` the ONE geometry reader),
`miterKeyFaults` its ONE decider (CONSERVATIVE, plain containment at `HOLE_EPS`, NO zero-skin rule), `keyJoints` the ONE recogniser and
`keyPlan` the ONE planner; key-free is byte for byte as before; the key is derived, drawn as wood per half, listed rounded UP,
weighed at its material when one is stored.

## 10. Follow-ups to file with this round

Angled keys; keys together with a spline on one miter; a kerf through a chamfered or rounded corner edge; Key the miters again;
the key as a fill in section caps and on Plans; joint callouts naming keys; Generate authoring keys; editing a kerf in place;
weighing an unjoined kerf as removed wood; the copy review of this round's strings.

## 11. What it costs if wrong (my calls)

- **C1, a new feature beside `MiterSlot`, not a slot flag.** A key's mouth touches the edge, and its far side is the outside face, not
  a floor parallel to the face. A `key` flag on `MiterSlot` would give `station`/`inset` different meanings by miter type. The cost is
  a second set of §9 sites, which a builder can walk from the slot's list.
- **C2, square kerfs only, `at`/`kerf`/`depth` with `line` stored.** Angled keys need a tilt; a follow-up. Storing `line` costs one
  field and makes mirrors a flag flip that never reads the miter.
- **C3, one key is a joint**, as one spline is.
- **C4, Auto count `floor(L / 1.5")`, depth 1/8" short of the face's far edge and at most 3/4", kerf 1/8".** Defaults the user types over.
- **C5, centres rounded to the grid.** A key may sit up to half a grid step off true centre.
- **C6, the key blank is the bounding rectangle of the triangle, rounded up.** Keys are usually cut from a strip as triangles; the
  row says so. If wrong, the row's numbers change, not the model.
- **C7, the key's weight by the kerf's volume, only when a material is stored.** The spline's C13 rule.
- **C8, keys and splines refuse each other on one miter.** Possible in the shop, rare; a follow-up.
- **C9, a frame-type end may key to a case-type end.** The splines refuse that pairing. Keys follow the edge, so it is safe.
- **C10, schema 41.** Rolling back past it strands every project saved since; export first.
- **C11, no zero-skin rule for kerfs** (builder check Q1). The kerf's edge vertex lies on two box faces by construction, so a slot-style
  zero-skin rule would need two exemptions, and a whole-vertex exemption would let a vertex in a chamfer pass. Plain containment at
  `HOLE_EPS` is exact for a triangle sawn from outside. If wrong: a kerf whose far vertex just touches a face passes (no wood is cut
  that the saw would not cut).
- **C12, slots see kerfs, gated** (builder check Q2). Without it, Spline the miters could cut slots through existing kerfs and join
  them as clean. The term is gated, so no existing project's slots change.
- **C13, the gap rule follows the spacing** (builder check Q3). Gaps of at least one kerf, judged on the spacing actually planned.
- **Observation (builder check):** with quarter-turn parts and equal ratios, every joinable key is at 45° (perpendicular parts' slopes
  are `r` and `1/r`). The general θ costs nothing and covers unjoined kerfs and any future non-square corner.

## 12. Verification

- **Unit (TDD)**: `keyPrism` on frame and case miters at 45° and 30°, both ends, every flag; `miterKeyFaults`, each kind mutated,
  including the planes' `HOLE_EPS` (made strict, the planner's own kerfs fault: their edge vertices lie on the end face to
  rounding) and a chamfer along the corner's edge; G5 identity across every reader;
  mirrors on `chiralPart` with exact inverses; links and every §9 site; load (drop vs keep); `keyJoints`, each condition mutated,
  mirrored, across assemblies; `keyCorners` (frame, box, mixed, scarf refused); `keyPlan` (the recogniser assertion, each refusal
  before `edit()`, the link post-condition, one undo entry); the upright frame of `taperChecks.test.ts` keyed checks clean while
  unkeyed it still reports; the Keys block and Buying (a key-only material bought); weight identity with no material and the
  exact delta with one; the 40 → 41 migration and the refusal of 42.
- **Browser** (the user's Chrome on the dev server, `localhost:5199`): a picture frame keyed with one walnut key per corner and a
  maple box keyed with three per corner; the keys drawn as wood, X-ray, explode, section (void); the cut list's Keys block and
  Buying; the Plans sheet; one undo. The by-eye list goes to the user (the key's shade among them).
- **Build and suite**: `npm run build`, the full suite, perf guards quiet.

## Amended (build)

Rulings and differences from the build (2026-11-04, branch `keyed-miters` off `173dfbd0`, commits `173dfbd0..32ffac3e`, 10 code tasks
each reviewed clean; the controller's ledger `.superpowers/sdd/2026-11-04-sloyd-keyed-miters/progress.md`). **Status: APPROVED by the user
2026-11-04** ("Yes, approve KM-R1-R11"; browser check 8 PASS, `docs/browser-verification-keyed-miters.md`). Each line says what was decided, why, and what it costs
if wrong. Inv 69 (`docs/invariants.md`) states the build.

- **KM-R1 (pre-flight): Task 7's level-kerfs test is "kerfs square to the corner's world edge"**, asserted on a box that stands with its
  corner edges vertical (the ±Y form is that box's instance); if `splineFixtures`' box is not built that way the implementer builds or
  turns one that is. *Cost if wrong:* none (a fixture choice).
- **KM-R2 (Task 1): `featureKeys.ts` (the Plans key's feature kinds) joins Task 5's files**: a kerf gets the drawing-key kind `'key'`
  beside slots' `'slot'`, gated on presence; Task 5 owns the drawing side and §5 puts a `Miter key` row in the Plans key. *Cost if
  wrong:* a Plans-key row built in Task 5 rather than Task 9.
- **KM-R3 (Task 3): the prism's helpers.** `keyPlanes` pushes only the two stock-lying walls (the mouth's analogue; the bottom exact,
  interior), its `push` parameter mirroring `prismPlanes`; `keyVolume` is 0 with no prism (no void); `keyHull` is hand-built with S − Q
  (`hullOf` would drop the bottom's normal); `p0` within `miterFields`' 1e-9. *Cost if wrong:* a 1e-7 section-cap difference at a kerf's
  bottom.
- **KM-R4 (Task 4): `mortises.ts` and `holeFaults.ts` get no kerf term.** They never read slots either; they see kerfs through the
  store's guard (`addedMiterKeyFaults` via `slotRefusal`), exactly as they see slots (§4's "as they see slots"). *Cost if wrong:* a hole
  or mortise fault list that does not name a kerf it meets (the kerf's own fault does).
- **KM-R5 (Task 6): the key's base is the true union, `ka.depth·tan θa + kb.depth·tan θb`**, over §6's `2·depth·tan θ`. Equal on every
  joinable corner (condition 3 and equal ratios). *Cost if wrong:* none observable.
- **KM-R6 (Task 6): key positions are rounded in part `a`'s STORED frame, not the world.** Rounding in the world split mirrored copies on
  half steps; tested. *Cost if wrong:* a key up to half a grid step off true centre on one side of a mirror, as C5 already allows.
- **KM-R7 (Task 6): a new refusal, `keyCutInTheWay`**: a rabbet at the corner's edge that leaves Auto no depth refuses, naming its
  part (SM-R14's precedent turned to depth; a typed depth skips it). Copy review owed (fu 801). *Cost if wrong:* a refusal where a typed
  depth would pass.
- **KM-R8 (Task 6, done in Task 8): when Auto gives corners different counts, `KeyPlan.perCorner` is `null`** and the success note
  drops "M keys each" (`Keyed N corners`). *Cost if wrong:* one note's wording.
- **KM-R9 (Task 9): a key blank's grain runs across the joint** (along the base, square to the miter plane), as a spline's: the shop
  rule for keys. *Cost if wrong:* Buying packs blanks the other way round.
- **KM-R10 (Task 9): the cut list's kerf line drops `<Part>'s`** (`N keys <kerf> wide, <depth> deep, in the miter at the length <end>
  end`): a row covers several parts, as the slot line's form. *Cost if wrong:* copy review wording (fu 801).
- **KM-R11 (after Task 10): Task 11 splits.** The records (docs) by an implementer first; then the final whole-branch review; then the browser
  check (the controller, in the user's Chrome); the merge waits for the user's by-eye approval (a merge is the user's call, the round
  precedent). *Cost if wrong:* none.

**Differences from the text above, recorded (not rulings):** §6's draft part line `in the miter at <Part>'s length <end> end` is built
without the part name (KM-R10); §7.2's "rounded … in the corner's own frame" is built relative to the edge run's start in `a`'s stored
line (fu 811). Residue: follow-ups 801–813 (`docs/follow-ups.md`). *Recorded 2026-12-10 (fu 811, Claude's call):* the run-relative
rule stands; an off-grid run start leaves the `at` of the part the run does not start at off the grid. Rounding the absolute line
coordinate was measured on raised pinwheels: it moved the untidy number to the partner and refused 19 linked layouts that plan today.
- **KM-R12 (copy review fu 801; the user's approval 2026-11-04, items A–E): the wording.** The bench line names the side's dimension
  (`<at> from the thickness min side`, the house's `the width max side` form); the rabbet refusal drops `or type a depth`; the edge-mismatch
  refusal is one sentence true of a scarf and of mismatched corners (`… don't share an outside corner edge, so there's nowhere to saw a
  key.`); the Plans note `Not keyed (no room)` reads `Not lettered (no room)` (fu 816); every other string kept as drafted. Strings only.

## Amended (code review R5, 2026-11-22; D8 narrowed, the user's ruling)

The other three miter planners' station rounding was replaced where its reference was not shared by every placement (code review M2,
M4). Measured: Key the miters never disagreed between placements, so KM-R6 (rounded in part `a`'s stored frame) stands unchanged. Full text: `docs/invariants.md` inv 69; fu 875.
