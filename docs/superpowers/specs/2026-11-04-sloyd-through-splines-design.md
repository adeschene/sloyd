# Through splines (fu 767, splined miters chunk 2) — design

Status: APPROVED 2026-11-04 ("Approved, continue"). **Build: Amended (build) TS-R1–TS-R15 APPROVED by the user 2026-11-04 (by eye: "Everything looks okay, go ahead and merge/deploy"; browser check 12 PASS).** Builder check taken 2026-11-04: it EXECUTED §4 and §5.1 on the real
modules and the `splineFixtures` frame, box and scarf, and raised four questions, all settled as my calls (C9–C12). A second check (§4a, §6a) raised four more, settled as C13 (revised),
C15, C16, and the `materialUses` and drawing-path notes, and caught §4's stale `meets` bullet. **The user's rulings on the first hand-over (2026-11-04):** "Add a spline
material" (fu 770 joins this round, §6a) and, on refusing a rabbeted frame, "it seems like a splined picture frame should be
possible" (a through slot opens into a rectangular cut, §4a). The user chose this round ("Through splines (fu 767)") and asked to skip the
design questions ("skip the questions"), so every decision below is **my call** unless quoted, with what it costs if wrong (§10).
Production `f2095c1a`, schema 39. **SCHEMA 40** (§7).

Read first: the splined miters spec (`2026-11-03-sloyd-splined-miters-design.md`), all of it, including its Amended (build) list
(SM-R1–R17). This round is a variant of that feature and changes none of its rules for stopped slots. Governing invariant: 68.
Precedent for the stored shape: the through mortise (inv 67, fu 710: `through?: true`, NO stored `depth`, `mortiseDepth` the
ONE reader).

## 1. What and why

Chunk 1's slot is STOPPED: both ends stay inside the miter face, so the spline is hidden. The commonest spline on a box or
case is the **through spline**. The kerf runs the full length of the miter face and out through both edges, the spline is
glued in, and its ends are trimmed flush. At each edge the spline shows as a thin stripe across the joint line. On a mitered box
(a case miter, the spline running top to bottom) you see it at the top and bottom edges. On a frame miter you see it at the
inside and outside edges of the corner.

Two things chunk 1 could not do follow from that:
- the slot runs out of the wood at its two ends, which chunk 1's decider faults (`off-face`, `breaks-out`);
- the spline is visible at the edges, so it must be drawn as wood, which chunk 1 never does (C2: no spline solid anywhere).

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) **A through miter slot**: `MiterSlot.through?: true` (schema 40). The slot runs the whole face along u and out through both
  of the part's WIDTH faces. It stores no `stationFrom`, `station` or `long`, so a width resize or an angle edit keeps it through.
  It is still hole-like and still judged by `miterSlotFaults`, the ONE decider, with its own rule for the two width faces (§4).
- (G2) **The through spline joint**: two fault-free through slots whose faces coincide, as chunk 1's joint (§5). A through slot
  never pairs with a stopped one.
- (G3) **Spline the miters, Through**: the panel gains a `Slots` select, `Stopped` (default, chunk 1's behaviour byte for byte)
  or `Through`. With Through, one slot per corner, Count and both Stop fields are hidden, Kerf and Depth work as now.
- (G4) **The spline is drawn as wood** in the viewport where it shows. The cut list prints the blank to cut (its length taken
  over the trimmed-flush shape, §5.1), and Buying buys it.
- (G6) **A spline material** (fu 770, the user's ruling): Spline the miters picks the spline's material, for stopped and through
  slots alike. `Same as the part` (the default) stores nothing and is chunk 1's behaviour byte for byte. Any other material is
  stored on both slots of the pair, and the spline is listed, bought and weighed as that material (§6a).
- (G7) **A through spline on a rabbeted frame** (the user's ruling): a through slot may run through a RECTANGULAR cut region (a
  rabbet, groove, dado or notch), opening into it, and the spline is trimmed flush there too (§4a).
- (G5) **Identity**: a project with no through slot is byte for byte as before in every reader (chunk 1's G5 widened). A stopped
  slot has no `through` key, never `false` and never `undefined`.

**Non-goals** (follow-ups, §9)
- A through slot running into a chamfer, bevel or other angle cut, an edge profile, a curve, a band or a bore. Each is still
  refused (`off-face`, `breaks-out`, `meets` as today). A rectangular cut is the one exception (G7). A picture frame with a
  roundover or chamfer on its edges is therefore refused (§10 C6; follow-up).
- A glue clearance (the slot wider than the spline; fu 770's other half) and changing a spline's material after the fact (Remove,
  then Spline again).
- The spline drawn in section caps, on the Plans sheet as a fill, or as wood when hidden (fu 773's other half).
- Keyed miters (fu 768), biscuits (769) and every other chunk 1 follow-up.

**Anti-goals**
- Widening inv 67's haunch exemption, or any existing fault rule, to let a through slot pass. Through gets its own rule, gated
  on the flag.
- A stopped slot, a slot-free part, or a document without a through slot changing in any reader (G5).
- A through slot drawn as solid wood when it has no partner. An unpaired or faulted through slot is an empty kerf, so lines only.

## 3. The stored form (schema 40)

```ts
export interface MiterSlot {
  id: string;
  end: 'min' | 'max';
  /** Present (and `true`) only on a THROUGH slot (schema 40): it runs the whole face along u and out through both width faces.
   *  Never `false`. A through slot stores no `stationFrom`, `station` or `long` (`slotPrism` derives its extent). */
  through?: true;
  stationFrom?: CutFrom;  // stopped slots only
  station?: number;       // stopped slots only
  long?: number;          // stopped slots only
  insetFrom: CutFrom;
  inset: number;
  short: number;
  depth: number;
}
```

The builder may type this as a union (stopped | through) instead, if that reads better. What is fixed is the stored shape:
a stopped slot has all three stopped-only keys and no `through`, and a through slot has `through: true` and none of them.

- **Load** (`validateMiterSlots`): a slot is DROPPED when `through` is present and not `true`, when it is through and carries any
  stopped-only key, or when it is not through and lacks one (chunk 1's rule). A faulted but well-formed slot is KEPT.
- **Field table** (inv 40): `MITER_SLOT_FIELDS` gains `through`. The stopped-only keys become optional. Each PRESENT key is
  compared by name (`HOLE_FIELDS`' head-key precedent), so a stopped slot's values string is byte for byte as before.
- **Canonical form** (C13): a through slot is written `{ id, end, through, insetFrom, inset, short, depth }`, `insetFrom: 'min'`.
  A through slot is alone at its end (any second slot there `meets` it), so the order rule (end, then station) needs no station
  for it.
- **Mirrors** (inv 44): along `width` a through slot has no `stationFrom` to flip, so nothing changes. `end` and `insetFrom` flip
  as before. Exact inverses as before; tests on `chiralPart`.
- **Links** (inv 45): unchanged. `miterSlots` is SHARED, and every site in chunk 1's §9.1 compares and copies the new key. Each
  of those sites gets a test with a through slot, because each falls through to a generic read or a spread.

## 4. Geometry and the fault rule

**The through prism** (`slotPrism`, still the ONE reader of a slot's geometry). It is the parallelepiped bounded by three pairs
of parallel planes, in the face frame (`slotFace`):
- n ∈ [0, depth] (the face, and the floor parallel to it);
- v ∈ [b0, b0 + short] (the kerf's walls; `b0` from `inset`/`insetFrom` as now);
- the part's width ∈ [0, b.width] (the two width faces).

Its mouth (n = 0) is `[0, U] × [b0, b0 + short]` on the face, the same quad chunk 1 builds for `station 0, long U`, because the
face's u ends lie on the width faces (`slotFace`'s `onFace(0, 0)` and `onFace(b.width, 0)`). Its floor is NOT `mouth + depth·n`.
On a frame miter the width faces are not square to u, so the floor is sheared along u. On a case miter they are square to u, and
the prism is the plain box. **Every reader that assumes the floor is the mouth moved along n must take the real floor**. Known:
`slotHull` passes n as the wall-edge direction to `hullOf`; a sheared prism needs `floor[0] − mouth[0]` (`prismPlanes` already
derives it that way). The builder lists the rest.

**`miterSlotFaults` for a through slot** (same order, same kinds; a stopped slot is judged exactly as now):
- `size`: `short` or `depth` not positive, `inset` negative, any number non-finite.
- `no-miter`: as now.
- `off-face`: `inset + short > V`, or a mouth corner on another angle cut's removed side. The u run is the face by construction.
- `breaks-out`: as now, with ONE exemption. A floor corner lying ON a width face (within `HOLE_EPS`) is not zero skin, because the
  through slot exits there by definition. Past a width face, at `HOLE_EPS`, it still breaks out, and every other face, the zero-skin
  rule on the other four box faces and every angle cut stay as they are. This rule belongs to through slots only. It is not a
  widening of inv 67's haunch exemption, and a stopped slot keeps SM-R3 unchanged.
- `meets`: as now, over the through prism's hull and box, EXCEPT rectangular cut regions (§4a). A through slot running into a
  chamfer or profile on an edge, a band on a width face, or a bore is faulted (non-goal; §10 C6).

**Lines** (`miterSlotLines`, inv 16): the mouth, the four walls and the floor, as now. A clean through slot's two u-end walls and
the floor's u-end edges lie ON the width faces, so they are drawn wood edges: the outline of the spline's end where it shows.

**Snap points**: the mouth's corners and centre, as now.

**Section** (inv 51): `sectionCaps` subtract the through prism as they do a stopped one (a void in the cap, as a hidden spline's
is today; fu 773).

### 4a. A through slot through a rectangular cut (G7)

The rabbeted picture frame: a 3/8" × 3/8" rabbet at the inside back edge, the commonest frame (SM-R14 measured it). A centred
through slot crosses the rabbet near the inside end of its run. In the shop the kerf just opens into the rabbet, and the spline is
trimmed flush to the rabbet's faces with the rest.

- **The rule (through slots only):** in `meets`, a rectangular cut region (`stockChecks`' `regions`) is NOT a fault for a through
  slot. Every other `meets` term stays: bores, mortises, other slots, dovetail and finger zones, tenon zones, curves, profiles,
  bands. A stopped slot is judged exactly as now (SM-R14's stops still clear regions).
- **One fault it still has:** when the regions remove the WHOLE mouth (no mouth area left in wood), there is no slot, so it is a
  `meets`. The builder states the test (for example, the mouth quad minus the regions' boxes has zero area).
- **The slot's wood** (`throughSlotPieces(b, s)`, `miterSlots.ts` or beside it): the through prism MINUS every rectangular cut
  region, split into convex pieces. Each region is an axis-aligned box in part-local coordinates. Prism minus box is the union of
  `prism ∩ outside(face i) ∩ inside(faces 1..i−1)` over the box's six faces, each convex; repeat per region. This is what the
  spline half fills (§5.2), what weight subtracts (§6a), and what the section subtracts (as before, the whole prism is fine: the
  region is air anyway).
- **Every line path:** this applies to `miterSlotLines` AND to `holeDrawing.ts` `miterSlotDrawingSegments`, which draws a clean
  slot straight from `slotPrism` (a rabbet-crossing through slot is clean).
- **No skin rule against a region (C15):** a rabbet face 0.002" short of the kerf wall passes, leaving a sliver. Recorded as a
  follow-up.
- **Lines:** a through slot's mouth, wall and floor segments are clipped to the kept wood, the box's planes AND minus every region
  (a segment minus a box is up to two segments), so no line is drawn in the rabbet's air. The kerf's outline on the rabbet's faces
  (where the spline shows there) is drawn by the spline half's mesh, not by lines (follow-up: the outline as lines, for drawings; BUILT 2026-12-22, fu 791: `slotDrawing`'s `openings`).
- **The joint** is unchanged: mouths compared as full quads (both parts are rabbeted alike on a real frame, and the mouth is the
  slot's position, not its wood). **The blank** (§5.1) is unchanged: it is cut before the rabbet trims it.
- **Auto Depth** is unchanged (the wall rule reads the thickness faces only).

## 5. The joint and the spline

`splineJoints` adds one condition: **both slots are through, or neither is** (condition 0). Every other condition is unchanged.
For two through slots, condition 3 (mouths coincide as sets within `TOUCH`) means the two faces' u runs coincide. A frame of
two different widths at the same angle therefore never joins through, and the planner refuses it first (§6).

### 5.1 The spline of a through pair (`splineOf`)

The trimmed spline is the union of the two prisms, part `a`'s and part `b`'s, in the world. The cut list's blank:
- **long**: the extent of that union along the shared face's u, rounded UP to the grid (1/16", 1 mm) (C9). It is computed in
  each part's OWN face frame, never from world corners: the face run `[0, U]` and each floor's u range (`[s, U + s]`, `s` its signed
  shear along the shared u), so the union is `[min(0, sa, sb), U + max(0, sa, sb)]`. The builder check measured world corners on
  four identical 45° corners giving three distinct values (3 rows for one frame); the own-frame form was bit-for-bit equal on all
  eight sides. On a case miter that is the part's width exactly. On a frame miter at 45° it is `U + depth`: both floors shear
  toward the SHORT point (the inside of the corner), by `depth` each at 45°. On a collinear scarf (C10) they shear in OPPOSITE
  directions, so it is `U + sa + sb` in magnitude (measured: `U + 2d` at ratio 1).
- **width**: `sa.depth + sb.depth`, as now;
- **short**: the kerf, as now;
- material: the slots' stored `material` (§6a), else part `a`'s (chunk 1's C4); grain across the joint, as now.

The Splines block row for a through spline says it is trimmed flush. Words to the copy review (draft:
`N × <long> × <width> × <short>, <material>, grain across the joint, trim flush`). Buying packs the blank as any spline.
**Weight**: §6a.

### 5.2 The spline drawn as wood (viewport only)

`throughSplineHalves(flat)` is a pure helper in `splines.ts`. For every joint pair of two through slots it returns two halves:
each part's through slot pieces (`throughSlotPieces`, §4a; one piece, the prism, when no region crosses it), board-local to that
part, keyed by the part's world occurrence, with the spline's material (§5.1). It draws nothing for a stopped pair, a faulted slot or an unpaired slot (anti-goal).

`BoardMesh` draws its halves as solid convex meshes in the spline material's colour, flat (no grain texture),
inside the part's group. So a half explodes with its part, fades with it in X-ray, hides with it (inv 43) and is clipped by the
section plane. The part's mesh is not cut (inv 48: bodies stay slot-free). The half therefore coincides with the part's width
faces where the spline shows, and wins there by a polygon offset toward the camera. Inside the wood the part's own faces hide
it. *(Amended 2026-12-16 by fu 1103: a FADED part's half draws BEFORE the part, at `FADED_HALF_RENDER_ORDER` -1.5, and takes no
polygon offset; the part's own +1/+1 already lets it win where they coincide, and the offset's slope term, near edge-on, hid the
ghost edge lines. An opaque half keeps the offset. Deployed `fb59c694`.)* The shade (the material's colour as is, or a step darker so it reads as cross grain) is judged by eye at the browser check:
I'll show the fixture and ask (memory: the user judges visual changes by eye).

The viewport has no unit tests by design. `throughSplineHalves` is unit-tested (pairs only, through only, the halves' corners
equal `slotPrism`'s, keyed right across assemblies and mirrors).

**Plans and drawings**: the spline's end shows as the slot outline on the edge (§4 lines). No fill (non-goal). In views drawn
without hidden lines (the exploded isometric), `miterSlotDrawingSegments` draws only a clean slot's mouth today; a THROUGH slot
also draws its edges that lie ON the width faces (the u-end walls and the floor's u-end edges), which are visible wood edges (C11).

## 6a. The spline material (G6, fu 770)

- **Stored**: `MiterSlot.material?: MaterialId`, present exactly when the user PICKED a material in the select, even one equal to
  either part's (C16). `Same as the part` stores nothing: the spline is part `a`'s material (chunk 1's C4) and follows an edit of
  it. A picked material is fixed. The planner writes the SAME value on both slots of a pair, or neither. `MITER_SLOT_FIELDS` gains it (present key by name). Mirrors,
  links and copies carry it as any shared field. Load: an unknown material id DROPS the key (the slot is kept, the spline falls back
  to part `a`'s material), as a part's unknown material falls back.
- **The spline's material** (`splineOf`): `sa.material ?? partA.material`. If the two slots disagree (a hand-edited file), part `a`'s
  slot wins and the joint still forms: the material is never a joint condition.
- **Custom materials (inv 49)**: `materialUses` counts every slot's `material`, so `pruneMaterials` keeps a custom material used only
  by splines, and every path that makes a project from another carries it.
- **The panel**: a `Spline` select in Spline the miters, listing `Same as the part` then every catalog material (built-in and the
  project's custom ones, `catalogOf(doc)`), the cut list's labels. Any kind is allowed: solid wood, plywood or MDF (plywood
  splines are common).
- **Cut list**: the Splines row names the spline's material, as now. Splines of two materials are two rows.
- **Buying**: a spline material that NO part uses (walnut splines in a maple box) is bought too. Today `purchase.ts` buys splines
  only inside a material that has a cut-list group (its comment says part `a`'s material "always a material with a group"). It gains
  a section for spline-only materials, priced as that material's other pieces would be (board foot, sheet or by the piece). This
  binds chunk 1's anti-goal: no spline missing from Buying.
- **Weight (inv 63; chunk 1's C7 kept where no material is stored)**: a joined slot with NO stored `material` is weighed as today
  (C7: not subtracted, the spline not added; byte for byte, `cutlist.splines.test.ts`' exact equality stands). A joined slot WITH
  a stored `material` adds to ITS OWN PART's weight `vol · (ρ_spline − ρ_part)`: its wood is the spline's, not the part's. `vol` is
  the wood the spline fills there, never the blank: `long·short·depth` for a stopped slot (fault-free, so wholly in wood), the
  summed volume of `throughSlotPieces` for a through one. Each half of a spline therefore weighs with its part (C13), so the cut
  list's total stays exactly the sum of its groups, the Splines rows carry no weight, and Properties' Weight (`selectionWeight`)
  follows each selected part with no joint lookup. A spline material with no density makes the total partial and names it (inv 63's
  rule). An UNJOINED slot is not subtracted (an empty kerf, as today; recorded).
- **`materialUses`** counts slot materials on parts, on Shapes (`shape.miterSlots`: slots are SHARED) and inside definitions.

## 6. Spline the miters, Through

`SplineFields` gains `through: boolean`. With `through`:
- **Count** is 1, and **Stops** do not apply (the panel hides both fields; the plan ignores them).
- **Kerf** Auto 1/8" (3 mm), and **Depth** Auto by chunk 1's rule (C10: `min(T/2, 1/2")`, cut back for the v-walls' 1/16" or 2 mm
  wall, rounded down). The rule does not depend on the u run, so it holds unchanged.
- **Across**: centred on the shared face's v, as now.
- The plan writes ONE through slot per part per corner (§3 canonical form), and still **asserts** that the pair is a joint by
  `splineJoints`.

**Refusals**, all before `edit()`. Each existing refusal still applies, and there are two new ones (copy drafts):
- the two faces' u runs differ (beyond `TOUCH`): `<A>'s and <B>'s miters are different lengths, so a through spline would stop
  inside one of them — use stopped slots.`
- any fault on a planned through slot (in practice `meets`): `The through slot in the miter at <Part>'s length <end> end would run
  into another cut, hole or joint — a through slot runs the whole miter, so use stopped slots or remove the <kind>.` SM-R14's
  "raise the stop" diagnosis does not apply (there are no stops). The builder may name the kind generically if naming it is
  awkward.

**The `Spline` material select** (§6a) applies to both Stopped and Through.

Everything else is chunk 1's: one undo entry, links and copies through `writeBackParts`, C14's definition rule, an end that
already has slots refuses, exploded is a silent no-op (SM-R8). The success note: `Splined N corners with through splines` (draft).

**Properties' Miter slots list**: a through slot reads `Through slot <kerf>, <depth> deep` with Remove (read-only, as C6).

**Cut list bench line**: `Through spline slot <kerf>, <depth> deep, in the miter at <Part>'s length <end> end` (SM-R17's naming).
**Plans key**: `Through spline slot <kerf>, <depth> deep`. Every new string goes in `splineText.ts`, to a copy review after the build.

## 7. Schema 40

What does a schema-39 build (`f2095c1a`) do with a schema-40 document? Its `validateMiterSlots` drops a slot missing `station`
or `long`, so every through slot vanishes on load and the next save writes the part without it. It also builds a slot from known
keys only, so a stopped slot's `material` is dropped silently and the spline reverts to the part's species. The frame reads unsupported
again. That is silent data loss, which the gate exists to stop. **Bump to 40.** The `39 → 40` step adds nothing (absent `through`
means stopped); only the validator widens. `docs/versioning.md` gets its row ("a build one version back would drop every through
slot on load and on save"). **Rollback**: `f2095c1a` refuses projects saved at 40; export first. `docs/rounds.md`'s table gets the
row, and CLAUDE.md's Status rollback line moves to it.

## 8. Every other reader

Unchanged in rule; each needs a through-slot test where it reads stopped-only keys:
- joinery, Repair, a joined Refine refuse (C8); Refine keeps the part whole (`hasMiterSlots`); Stretch refuses a spanning part;
  box joints and dovetails refuse the other end (C15);
- resize and angle edits keep the slot (now following the face), with a caused fault KEPT and noted;
- the cut list's slot line, Properties, the Plans key, the part diagram's note, `miterSlotValues`, `miterSlotSignature`,
  `copyMiterSlot`, `mirrorMiterSlot`, `lowerMiterSlots`, the planner's `agree` and `storedForm`, `finiteSlot`.

Making the stopped-only keys optional lets `tsc` find most of these. Chunk 1's §9.1 list of silent sites (spreads and generic
reads: `links.ts`, `shapes.ts`, `treeEdit.ts`, `treeOps.ts`, `frames.ts`, `document.ts`) is re-walked with a through slot.

**Inv 68** gains, in full in `docs/invariants.md` and condensed in CLAUDE.md: a THROUGH slot (schema 40) stores no station or long
and runs the whole face out through both width faces (`slotPrism` the ONE reader); a floor corner ON a width face is its ONE
exemption from zero skin, and a rectangular cut region its ONE exemption from `meets` (its wood `throughSlotPieces`); it pairs only
with a through slot; its spline is drawn as wood (`throughSplineHalves`), and the blank is the union's extent, rounded UP. A slot may
carry a spline `material` (both slots of a pair or neither; never a joint condition). Inv 63 gains: a JOINED slot's wood comes off
its part, and its spline is weighed at its own material's density. Inv 49 gains: `materialUses` counts slot materials.

## 9. Follow-ups to file

- A through slot running into a chamfer, bevel, edge profile or band (a frame with a moulded or chamfered edge).
- The kerf's outline on a rabbet's faces as drawn lines (for the Plans sheet), §4a.
- A glue clearance; changing a spline's material in place; weighing an unjoined slot as removed wood.
- A skin rule between a through slot and a rectangular region (C15).
- The spline as a fill in section caps and on the Plans sheet.
- Converting a slot between stopped and through in Properties (today: Remove, then Spline again).
- The copy review of this round's strings.

## 10. What it costs if wrong (my calls)

- **C1, `through?: true` with no stored run** (the through mortise's precedent). The slot follows a resize and stays through.
  If wrong (a user wanted a fixed-length slot), that is what stopped slots are for.
- **C2, the width faces are the exits.** `slotFace` already spans the full width, so the u ends are the width faces on frame and
  case miters alike. If a miter's face were trimmed by another cut, the slot is refused (`off-face`), never run into the cut.
- **C3, a through slot never pairs with a stopped one.** In the shop a through kerf in one part and a stopped one in the other is a
  mistake, not a joint.
- **C4, the spline drawn per half in each part's group.** It explodes with its parts, so an exploded view shows the spline split
  at the joint line. The alternative (one solid with part `a`) needs a joint-level mesh outside every part's group. If the split
  looks wrong by eye, that is a follow-up.
- **C5, the spline material on the slots, flat colour.** The user ruled the material in. Storing it on both slots (not on a joint
  record, which does not exist: the joint is recognised, never stored) keeps the joint derived. The viewport draws the half in the
  material's flat colour; the shade is judged by eye.
- **C6, rectangular cuts only.** The user ruled the rabbeted frame in. Rectangular regions are axis-aligned boxes, so the slot's
  wood stays a union of convex pieces. A chamfer or profile on a frame's edge is still refused; that is the next frame case to
  bite, filed as a follow-up.
- **C13, a picked spline material's weight goes with each half's part, by filled volume.** A walnut spline in maple makes C7's
  "unchanged" wrong, so each slot adds `vol · (ρ_spline − ρ_part)` to its own part. Weighing by the blank would count the
  trimmed-off wood; weighing in the Splines row would make Properties disagree with the cut list. Where no material is stored,
  C7 stands, so every existing splined project weighs exactly as before (G5). If wrong: a part row carries its spline halves' weight
  rather than a Splines row carrying it.
- **C15, no skin rule between a through slot and a region.** A sliver between the kerf and a rabbet is allowed (it sits behind the
  glass). The alternative is a wall rule per region face; a follow-up if it bites.
- **C16, `material` stored when picked.** Picking an explicit species fixes it even when it equals a part's; `Same as the part`
  follows part `a`. Which part is `a` is world order (chunk 1), and that only matters for `Same as the part` on a two-species corner.
- **C14, a spline-only material is bought.** Without it, walnut splines in a maple box would print in the cut list and go unbought.
- **C7, Count 1 for through.** Two through slots on one face are two parallel kerfs (a double spline). That is rare and is a
  follow-up.
- **C8, schema 40.** Rolling back past it strands every project saved since; export first.
- **C9, the blank rounded UP to the grid, computed per part.** A through spline is cut as a blank and trimmed flush, so its length
  is what you saw, not a machined size: inv 18's "never round what is machined" does not bind it, and it must never round DOWN (the
  blank would not reach the edge). The exact union measured three rows for one frame (builder check). If wrong: a blank up to one
  grid step longer than strictly needed.
- **C10, scarfs are in scope.** `findCorners` already treats a collinear scarf as a corner, and a through spline on a scarf splice is
  real. The own-frame formula signs each shear, so the scarf's opposite shears add. Tests include a scarf at ratio 1 and tan 30°.
- **C11, a through slot's width-face edges draw in no-hidden-line views.** Without it the exploded isometric shows no spline end.
- **C12, section shows a void.** The cap fill is fu 773's; the browser check expects the void.

## 11. Verification

- **Unit (TDD)**:
  - `slotPrism` for through slots on frame and case miters at 45° and 30°: the mouth equals chunk 1's `station 0, long U` mouth,
    and the floor corners lie on the width faces;
  - `slotHull` on a sheared prism: a SEPARATED pair that n as the wall direction wrongly calls meeting (the separating-axis test
    only over-reports with wrong axes, so the test must be of that shape);
  - `miterSlotFaults`: each kind mutated for a through slot, the width-face exemption mutated (a floor corner past the face
    faults; the same corner on a stopped slot still faults);
  - G5 identity across every reader (existing snapshots pass untouched);
  - load (each drop rule), mirrors on `chiralPart`, links, the treeEdit and treeOps sites;
  - `splineJoints` with condition 0 mutated; `splineOf`'s through blank on a case (W), frame 45° (`U + depth`, up to the grid)
    and scarf (opposite shears) corner, and four identical frame corners giving ONE Splines row;
  - `splinePlan` with `through`: the assertion, both new refusals, one undo entry, a definition and a linked pair;
  - `throughSplineHalves`; `throughSlotPieces` on the rabbeted frame (piece volumes summing to the prism's minus the overlap);
  - `miterSlotFaults` for a through slot across a rabbet: no `meets`; the regions removing the whole mouth: `meets`; a stopped slot
    across the same rabbet: still `meets` (mutated both ways);
  - the spline material: load (unknown id drops the key), `pruneMaterials` keeping a spline-only custom material, the Splines row,
    Buying of a spline-only material (board foot, sheet, by the piece), weight (part less slots, spline at its density; the total
    equal for same species; a density-less spline material named), the planner writing both slots or neither;
  - the upright mitered frame and a mitered box, through-splined, check clean;
  - the cut list's Splines row and Buying;
  - the v39 → v40 migration and the refusal of 41.
- **Browser** (the user's Chrome, dev server `localhost:5199`):
  - a mitered box with walnut splines, and a RABBETED picture frame, each through-splined in one action;
  - the spline showing as wood at the edges, in X-ray and exploded; in section, the half clipped by the plane and the cap's void
    (C12: the cap fill is a follow-up, so the cut face reads as a kerf, not wood);
  - the Plans sheet and the cut list;
  - one undo.
  The spline's shade goes to the user by eye.
- **Build and suite**: `npm run build`, the full suite, perf guards quiet.

## Amended (build)

Rulings and differences from the build (2026-11-04, branch `through-splines` off `b7444ede`, commits `b7444ede..3f29cd16`, 11 code
tasks each reviewed, a final whole-branch review and one fix wave; the controller's ledger
`.superpowers/sdd/2026-11-04-sloyd-through-splines/progress.md`). **Status: APPROVED by the user 2026-11-04 (by eye: "Everything
looks okay, go ahead and merge/deploy"; the spline's shade, the section's void, the rabbet's lines and X-ray judged on real hardware).**
Each line says what was decided, why, and what it costs if wrong. Inv 68 (`docs/invariants.md`) states the build.

- **TS-R1 (Task 3): `throughSlotPieces` lives in `miterSlotFaults.ts`; `ConvexPiece`, `convexPiece` and `piecesMinusBox` live in
  `hulls.ts`** (§4a says "or beside it"). `stockChecks` reaches `miterSlots.ts`, so importing it there is a cycle. *Cost if wrong:* one
  import path differs from the plan's Interfaces.
- **TS-R2 (Task 3): `slotHull` takes its wall-edge axis from `floor[0] − mouth[0]` for EVERY slot.** A stopped slot of depth at most
  1e-9 loses that hull edge, which can only over-report `meets`, and depth 0 already faults `size`. *Cost if wrong:* a degenerate
  stopped slot may gain a spurious `meets`.
- **TS-R3 (Task 4): the width-face exemption skips only the WIDTH zero-skin check of a through slot's floor corner**, not the whole
  corner: the other four faces keep zero skin (§4 as written; the plan's "skips a floor corner" was too wide). The spec governs. *Cost
  if wrong:* none found; stricter than the plan text.
- **TS-R4 (Task 4): the whole-mouth `meets` test runs whenever there is no `size` fault, including when `throughSlotPieces` is empty**
  (a region swallowing the prism: §4a's case). The plan's "non-empty" guard would have passed it. *Cost if wrong:* none.
- **TS-R5 (Task 5): `visibleOnly` through segments on a width face are those with BOTH endpoints on the SAME width face** (C11 means
  edges lying ON a width face; the plan's "within `HOLE_EPS` of 0 or `b.width`" would also take the floor's long edges, which span
  both faces and lie hidden inside the wood). *Cost if wrong:* none.
- **TS-R6 (Task 6): `throughSplineSpan` (the UNROUNDED own-frame union) is exported for tests**, so the world-corners mutation is
  observable (`ceil` hides it). *Cost if wrong:* one test-facing export.
- **TS-R7 (Task 6): "every part of a corner widened alike stays joined; one rail widened alone loses its corners."** A through mouth
  spans the whole face, so a wider rail's face can never match a narrower stile's. The plan's wording was wrong. *Cost if wrong:* none.
- **TS-R8 (Task 7): a through slot's non-`meets` planner fault (`breaks-out`, `off-face`, `size`) keeps chunk 1's `splineFault`
  sentence; only `meets` gets `splineThroughMeets`** ("would run into" is wrong for a break-out). Narrows §6's "any fault". *Cost if
  wrong:* the copy review sees it (fu 789).
- **TS-R9 (Task 8 review): a JOINED slot whose spline material has NO density subtracts its fill at the PART's density** (`fillDelta`),
  so the project line's "not counting <material>" is literally true. The part's group prints its number with no partial mark (the
  spline wood belongs to the Splines rows, as edging strips are their own pieces); the project total names the material (inv 63's
  never-silent rule held at the total). *Cost if wrong:* a group's number omits a sliver of spline wood with no mark at group level.
- **TS-R10 (Task 9): a through spline's blank `long` PRINTS never shorter than stored** (rounded UP at display precision, through
  `units/length.ts`): the stored number is rounded up to 1/16 and `formatLength` rounds to nearest, so a coarse display could print
  it short (C9 "never short"). *Cost if wrong:* a blank printed one display step longer than needed.
- **TS-R11 (Task 10 and its fix round): the spline halves are `FrontSide`**, so a section through one shows the kerf's void as §10
  C12 says. The builder first chose `DoubleSide` (spline-coloured inside faces); the review pointed at C12, the ruling was reversed,
  and `DoubleSide` was offered to the user at the browser check. The user kept the void. *Cost if wrong:* one line.
- **TS-R12 (Task 10 fix round): the viewport's halves memo skips `flatDocument` and `splineJoints` unless some world part has a
  through slot** (inv 50: drag frames run it for every document), returning one stable empty map. *Cost if wrong:* none.
- **TS-R13 (final review): Buying packs a THROUGH spline piece at its rounded-UP blank length**, not only its label, so nesting and
  board feet buy the blank you cut (C9). *Cost if wrong:* board feet over by at most 1/16" per through spline.
- **TS-R14 (final review fixes 1 and 2): a through slot's lines are minus every rectangular region GROWN past each stock face it reaches
  (`grownRegion`), so a rabbet's outer face (the stock's own face, air on both sides) is no wood edge; its snap corners come from
  the drawn mouth lines and its centre is dropped inside a grown region (`inRegionClosed`); `segmentMinusBox` drops a remainder
  whose free end lies in the closed box (a `HOLE_EPS·√2` sliver on a 45° segment).** §4a said "lines minus regions" and missed that
  a region box reaching the stock face leaves the face's own edge in air. *Cost if wrong:* a stray line or a snap in rabbet air.
- **TS-R15 (final review fix 6; a latent one): the panel resets a picked spline material that leaves `catalogOf(doc).ids`** (a deleted
  custom material would otherwise be submitted as a stale id). *Cost if wrong:* none.
- **Kept by decision, no ruling needed:** the spline's flat shade (C5; by eye 2026-11-04); the cap fill stays fu 773's (C12). Closed
  by this round: fu 767 and fu 770 (all but the glue clearance, fu 788). Residue: fu 788–800.
- **TS-R16 (copy review fu 789; the user's approval 2026-11-04, items A–E): the wording.** Properties' through row is the bench line
  (it names the end; two through slots on one part read apart); the bench line drops the part name, as the stopped line does; the
  refusals end `set Slots to Stopped`; a through slot meeting a curve or a box joint names it (`curve`, `box joint`), never `a cut`;
  the material select reads `Spline material`. Strings in `splineText.ts`, and the kind split in `splines.ts` `throughMeetsKind`.
