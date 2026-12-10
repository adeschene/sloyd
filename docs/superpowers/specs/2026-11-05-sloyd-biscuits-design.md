# Biscuits (fu 769) — design

Status: APPROVED 2026-11-05 ("Approved, continue"). Builder check taken 2026-11-05: it ran the slot decider on real mitered
boards and raised four questions, settled as my calls C5 (revised), C11–C13. The user picked this round ("Biscuits (fu 769)") and
skipped the design questions ("skip the questions"), so every decision below is **my call** unless quoted, with what it costs if
wrong (§11). Production `8cc50b87`, schema 41. **SCHEMA 42** (§8).

Read first: the splined miters spec (`2026-11-03-sloyd-splined-miters-design.md`, SM-R1–R17), the through splines spec
(`2026-11-04-sloyd-through-splines-design.md`, TS-R1–R16: the `through` flag is this round's precedent), the keyed miters spec
(`2026-11-04-sloyd-keyed-miters-design.md`, KM-R1–R12: the refusals both ways), the dowelled miters spec, and the hardware-from-holes
spec (`2026-11-01-sloyd-hardware-from-holes-design.md`, inv 55). Governing invariants: 68 (the slot, which this round extends),
55 (hardware, which gains one clause), and 33, 38, 39 (d), 40, 41, 44, 45, 46, 47, 48, 49, 51, 56, 63, 64.

## 1. What and why

A biscuit joint is the plate joiner's joint. The joiner's 100 mm (4") blade plunges into each mating face and cuts a slot shaped
like a circular segment (a lens). A compressed beech biscuit, an oval wafer 4 mm thick, is glued half into each slot, and the
glue swells it tight. Biscuits are bought by size, in boxes. Three sizes cover nearly all furniture work:

| Size | Biscuit (L × W × T) | Slot depth (joiner setting) | Slot length at the face (100 mm blade) |
|---|---|---|---|
| #0  | 47 × 15 × 4 mm | 8 mm    | 54.3 mm (2√(2·50·8 − 8²)) |
| #10 | 53 × 19 × 4 mm | 10 mm   | 60.0 mm |
| #20 | 56 × 23 × 4 mm | 12.3 mm | 65.7 mm |

Sources: Lamello's size listing (biscuit sizes, a 100 × 4 mm cutter) and Makita's PJ7000 manual (the depth table 8 / 10 / 12.3 mm).
Other brands' depths differ by up to 0.5 mm (Einhell 12.5, GMC 10.5 and 12); Sloyd uses the Makita/Lamello set. The slot is
deliberately longer than the biscuit: that side-to-side play is how biscuits forgive layout.

Biscuits reinforce and align a miter that has little long-grain glue area: picture frames and mitered boxes and cases. Sloyd
already joins a miter with a hidden spline, a through spline, keys or dowels (invs 66, 68, 69). It cannot biscuit one, and a
biscuited frame's cut list and buying list should count the biscuits. fu 769 has been open since splined miters.

**Scope: miters only (C2).** Biscuits are used at least as often on butt, edge-to-edge and T joints (a carcase side to a top, a
face frame, a glued-up top). Those need a slot on a square end or on a long face, not on a miter, so they need different
placement. They are the first follow-up (§10). This round builds the slot shape, the joint, the counting and the planner on
the miter, where every other piece (`slotFace`, `miterCorners`, the slot decider, the recogniser) already exists.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) **A biscuit slot**: a STOPPED miter slot (inv 68) whose floor is a circular arc, marked by a new optional field
  `MiterSlot.biscuit` (the size) (schema 42, C1). It is hole-like and never in the bodies.
- (G2) **The biscuit joint**: two fault-free biscuit slots of ONE size whose mouths coincide on two coinciding miter faces (§6).
  It holds either part toward the floor (inv 39 (d)). One biscuit is a joint.
- (G3) **Biscuit the miters**: on the multi-selection panel, beside Spline / Key / Dowel the miters. One action finds every mitered
  corner among the selected parts, cuts N matching biscuit slots across each, makes sure the project has a hardware type for that
  size, and makes ONE undo entry. Every refusal comes before `edit()`.
- (G4) **Biscuits are counted as hardware**: the size's hardware type totals one biscuit per joined pair, in the cut list's
  Hardware section, Buying and the Plans Hardware table, all through `hardwareTotals` (inv 55, §7).
- (G5) **Identity**: a biscuit-free project is byte for byte as before in every reader. No `biscuit` key on a slot or a hardware
  type, never `undefined`.

**Non-goals** (follow-ups, §10)
- Biscuits on butt, edge and T joints (the first follow-up). Two biscuits side by side across a thick miter ("doubled").
- Other sizes (FF, H9, S6, Duplex, Lamello P-System clips) and other blade diameters. The three sizes above only.
- Weighing biscuits, or taking a slot's wood out of the weight (§6, C7).
- Biscuit the miters again after a resize. A slot keeps its numbers, and a caused fault is KEPT and noted (inv 68).
- Joint callouts naming biscuits; a biscuit fill in section caps or on the Plans sheet.
- Generate and Refine authoring biscuits (fu 322); joinery choosing biscuits.
- Editing a biscuit slot in Properties. Rows are read-only with Remove (the spline spec's C6).

**Anti-goals**
- A biscuit granted by proximity (inv 58). Two slots that only roughly line up are not a joint.
- Two biscuit slots read as a SPLINE joint (a phantom spline in the Splines block and Buying). Two spline slots read as biscuits.
- A count that double-counts: one biscuit fills two slots.
- Hardware counted by GUESSING from a slot's shape (inv 55's reason for "linked, never recognised"). The size is declared on the
  slot by the user's action and read back, never inferred from the numbers.
- Any change to a project with no biscuit slot (G5).

## 3. The stored form (schema 42)

```ts
export type BiscuitSize = '0' | '10' | '20';

export interface MiterSlot {
  // … every existing field, unchanged in meaning …
  /** Present only on a BISCUIT slot (schema 42): the size of the biscuit it takes. A biscuit slot is STOPPED (never `through`),
   *  carries no `material` (a biscuit is bought, not cut), and its floor is a circular arc (§3.1), not a plane. */
  biscuit?: BiscuitSize;
}
```

On a biscuit slot the stopped slot's fields keep their meanings exactly:
- `stationFrom`, `station`, `long`: the MOUTH's run along the face's u. `long` is the arc's chord, the slot length at the face.
- `insetFrom`, `inset`, `short`: the mouth's place and width along v. `short` is the cutter's width, 4 mm.
- `depth`: the slot's DEEPEST point, square to the face from the face, at the middle of the run.

### 3.1 The floor

In the plane of the blade (spanned by u and n), the slot's outline is the circular segment cut off by the chord: the chord is the
mouth's run `[x0, x0 + long]` at depth 0, and the arc passes through the chord's two ends and the point `depth` deep at its middle.
Its radius is DERIVED, never stored: `r = (long²/4 + depth²) / (2·depth)`. The planner writes `long` as the chord of a 50 mm
radius at `depth`, so `r` reads back 50 mm to rounding. The arc is always a MINOR arc, since `depth < long/2` for every size
(inv 53's rule, kept by `size` below). The slot is that segment swept along v over `[y0, y0 + short]`: a convex prism.

**`biscuitLens(b, s, kind)`** (in `miterSlots.ts`) is the ONE reader of a biscuit slot's curved shape, part-local, in two kinds
over ONE angular sampling of the arc (the builder picks the step from `curves.ts`' arc sampling, so drawn arcs agree):
- **`'drawn'`**: the chord plus vertices ON the arc (an inscribed polygon), swept along v. What a person sees.
- **`'judged'`**: the chord plus the intersections of the arc's TANGENTS at the same samples (a circumscribed polygon), swept along
  v. It CONTAINS the true lens, so a test on it never under-reports (CONSERVATIVE, inv 68), and it is within a hair of the arc.

**`slotPrism`** keeps returning the slot's MOUTH and its box (a flat floor at `depth`); its mouth is the biscuit slot's mouth
exactly.

**Which reader each consumer uses (C5)**, stated once (builder check Q1: on the box, a 2" frame at 45° takes only a #0 and a 1.5"
frame nothing, while a #10 physically clears a 2" frame, because the arc is 0 deep at the chord's ends):
- **The judged lens**: every fault test, this slot's own (`miterSlotFaults`' `breaks-out` and `meets`, below) and every other
  decider's `meets` against it: `slotHull` and `slotPlanes` return the judged lens's hull and planes for a biscuit slot, so holes,
  kerfs, other slots and tenons see the lens through the readers they already call. The planner's stops (§8.2) are computed on
  its vertices.
- **The drawn lens**: everything drawn or cut away: viewport lines, drawing segments (`holeDrawingSegments`), section caps
  (`sectionCaps` subtracts it), the part diagram's figure. A biscuit slot drawn with a flat floor is a defect.
- **Neither**: weight (§6) and the bodies (hole-like, inv 48).

### 3.2 Rules on the field

- **Field table** (inv 40): `MITER_SLOT_FIELDS` gains `biscuit`. The cut list groups slots by it, so a #10 and a #20 slot never
  share a row.
- **Mirrors** (inv 44): `biscuit` never flips. `mirrorMiterSlot` and `lowerMiterSlots` copy it unchanged.
- **Links** (inv 45): it rides on `miterSlots`, which is already SHARED.
- **Canonical form**: through `withMiterSlots`, unchanged. `biscuit` is written after `depth`, and it is present only on a biscuit
  slot (G5).
- **Load** (`validateMiterSlots`): a `biscuit` outside `'0' | '10' | '20'` DROPS THE SLOT (a malformed entry, never a guessed
  size), and so does `biscuit` on a `through` slot. A `material` on a biscuit slot drops the `material` field only (the
  unknown-material rule). A biscuit slot whose numbers do not take its biscuit is KEPT and faulted `size` (below): well formed,
  faulted.
- **Every copy site** that names `miterSlots` must carry the field. `copyMiterSlot`, `miterSlotValues`, `sameMiterSlot` and the
  planner's `agree` are silent if they miss it, so each needs an explicit test.

### 3.3 Faults (`miterSlotFaults`, the ONE decider, unchanged in order)

A biscuit slot is judged by the stopped slot's rules, in the same order, with its corners read off the JUDGED lens instead of
the box (a branch gated on `biscuit`, as the through branch is gated on `through`):
- `size`: the stopped slot's clauses, plus the biscuit must fit its slot (`long ≥ L`, `depth ≥ W/2` and `short ≥ T` for its size's
  `L × W × T`, each to 1e-9), plus the arc must be minor (`depth < long/2`).
- `no-miter`, `off-face`: unchanged (they read the mouth, which is the same).
- `breaks-out`: the stopped slot's terms over the judged lens's vertices: every vertex inside the stock box and on no angle
  cut's removed side (the face's own miter included, at `HOLE_EPS`, C9 there); every vertex that is NOT a mouth corner is a
  FLOOR vertex for `floorBreaksBox` (zero skin breaks through), with `through` false, so no exemption is reachable.
- `meets`: the stopped slot's terms with `slotHull`'s judged-lens hull, and the box test (`boxOf` over the judged vertices) for
  zones, features and bands.

A biscuit slot is never through, so the through rule and its exemptions (inv 68's PROHIBITION) are not reached. **No existing rule
is widened**: the lens is a tighter CONTAINING shape for the same rules, never an exemption. A slot without `biscuit` is judged
byte for byte as before.

## 4. What a schema-41 build does with it (the harm that sets the bump)

`validateMiterSlots` at 41 builds each slot from known keys, so it DROPS `biscuit` and KEEPS the slot as a plain stopped slot with
a flat floor. Two matched biscuit slots then pass `isSplinePair`: the joint becomes a hidden-spline joint, the Splines block lists a
2 1/2"-long spline blank per biscuit, Buying buys wood for it, the drawings show flat floors, and the next save writes it so.
`validateHardwareTypes` at 41 drops the type's `biscuit` marker (§7), so the biscuit type counts nothing and falls out of the cut
list. That is silent corruption, worse than a drop. **Bump to 42.**

## 5. Geometry and drawing (invs 16, 47, 48, 51)

- **Hole-like.** `boardBodies` stays slot-free and convex (inv 48), and so do contact, overlap and footprint.
- **Lines** (`miterSlotLines`, biscuit branch): the mouth's rectangle on the face, and the arc on each of the two v-walls (the
  lens outline at `y0` and at `y0 + short`). No lines across the curved floor (inv 16: no facet lines, as a curve). A faulted
  slot's lines are clipped to the stock (SM-R5). Drawings take them through `holeDrawingSegments`; biscuit-free drawings are
  byte for byte unchanged (`drawingIdentity`).
- **Section** (inv 51): `sectionCaps` subtract the lens.
- **Snap points**: as a stopped slot's (the mouth's corners), with no floor point.
- **Viewport**: a biscuit is hidden inside the glued joint and is not drawn as a solid (a hidden spline is not drawn either). X-ray
  shows the slot lines.
- **Plans**: a `Biscuit slot` row in the Plans key (`featureKeys.ts` kind `'biscuit'` beside `'slot'`, gated on presence; draft
  `Biscuit slot #<size>`).

## 6. The biscuit joint and the recogniser (`splines.ts`)

`isSplinePair`'s condition 0 grows: two slots pair only when both are THROUGH or neither (as now) **and** their `biscuit` fields are
EQUAL (both absent, or the same size). So a spline slot never pairs with a biscuit slot, and a #10 never pairs with a #20.

- **`splineJoints(flat)`** returns only pairs WITHOUT `biscuit`, so every spline reader (the Splines block, `splineFills`,
  `throughSplineHalves`, the cut list's spline lines) is unchanged by construction.
- **`biscuitJoints(flat)`**, new, returns the pairs WITH `biscuit`, with the same structure, the same matching order, first match
  wins, each slot used once. Both are one matcher with a filter (the builder factors it). `BiscuitJoint { a, b, pairs: { sa, sb,
  size }[] }`.
- **Support** (inv 39 (d)): `partners` gains `a ↔ b` per biscuit joint, toward the floor only. Inv 38's list of exceptions to
  "holes are ignored" names biscuit slots beside spline slots.
- **Weight (C7)**: unchanged. A biscuit slot's wood is not subtracted and the biscuit is not added (hardware has no weight yet,
  fu 522). Subtracting the void alone would undercount, which inv 63 forbids. A beech #20 biscuit weighs about 2 g, close to the
  wood it replaces. `splineFills` skips biscuit pairs because `splineJoints` does.

## 7. Counting biscuits (inv 55)

```ts
export interface HardwareType {
  // … id, name, packSize, pricePerPack …
  /** Present only on a project's BISCUIT type (schema 42): this type counts the biscuits of that size from the biscuit joints. */
  biscuit?: BiscuitSize;
}
```

- **One marked type per size.** On load, a later type marking an already-marked size loses its marker (the type is kept). The
  marker is never shown as a field, and the user cannot set or clear it. The Hardware dialog shows the marked type with one line
  (draft: `Counted from the biscuit joints`).
- **The dialog keeps the marker** (builder check Q3): `panels/hardwareTypesDraft.ts` `fromDraft` carries `biscuit` through on a
  kept row (today it rebuilds `{ id, name, packSize, pricePerPack }` and would strip it on any Save), and `sameHardwareType`
  compares it (so a lost marker is a change, never a silent no-op). Each gets a test that fails without it.
- **Deleting a marked type**: `hardwareUsedBy` counts the type's biscuit joints as uses (one holder, `Biscuit joints`), so the
  dialog's existing refusal (`Used by N — remove it from them first`) fires while any joint of that size exists. With every biscuit
  slot of that size removed, the type deletes like any other. No new rule: the existing one, fed the real use.
- **The count**: `hardwareTotals` adds, for a marked type, ONE where-used line (draft holder `Biscuit joints`) whose count is the
  number of biscuit PAIRS of that size in `biscuitJoints(flatDocument(doc))`. The flat document holds every placement, so a copy
  counts per copy, and hidden parts count (inv 43). The count adds to any typed placements of the same type, which keep working.
  Nothing stores the count (inv 55's PROHIBITION, extended: never store a counted total).
- **Gated** (G5): with no marked type, `hardwareTotals` never builds the flat document or runs the matcher, so a biscuit-free
  project's totals are the same object path as before (the memo is unchanged).
- **Why recognised, not linked** (C6). The hardware-from-holes spec refused to RECOGNISE hardware from a hole's shape: a 35 mm
  bore might not be a hinge cup. Here nothing is guessed. The size is DECLARED on both slots by the user's action, and the count
  reads it back off joints that `biscuitJoints` already finds for support. A link (`HardwareUse.row` naming a slot) would put one
  link per biscuit on one side of each pair, and removing that side's slot would lose the count while its partner stayed. The
  joint is the natural unit: one joined pair, one biscuit. The same shape would count dowels from `dowelJoints` (fu 821, 677) and
  is recorded there.
- **Unjoined biscuit slots count nothing.** Two slots that come apart (a part moved) take no biscuit until they line up again.
  The cut list still prints each part's slots (§9).
- **Inv 55 gains one clause** (in full in `docs/invariants.md`, condensed in CLAUDE.md): a BISCUIT type (`HardwareType.biscuit`)
  is counted from the biscuit joints, one per joined pair, read now in `hardware.ts`, never stored; it is the one counted, not
  linked, hardware, and its size is declared on the slots, never recognised from their shape.

## 8. Biscuit the miters

### 8.1 Corners and fields

The corners are `miterCorners(flat, ids)`, the spline action's, with its refusals: a leaning part, a compound or offset miter,
ratios that differ, a frame end against a case end (the slot runs along u, as a spline's), an end in two corners. The panel
section shows when it finds a corner, with `N mitered corners`.

- **Size**: Auto (default), `#0`, `#10`, `#20`.
- **Count**: Auto (default), or 1 to 8.

No kerf, depth or material fields: the size sets the slot, and a biscuit is bought.

### 8.2 The numbers (closed form, never a search over the decider)

Per corner, in each side's own face frame, as the spline planner's step 4:
- **Across (v)**: `short` = 4 mm. The slot is centred on the shared face's v when the size's depth fits there (`depthLimit`, the
  spline planner's wall, 1/16" or 2 mm, to the thickness faces on both sides). When it does not, the slot SLIDES along v toward
  the side that loosens the binding limit, by the least amount that fits (each limit is linear in `y0`, so closed form), keeping
  the mouth at least one wall inside the face's edge. No such place: the size does not fit. (Builder check Q2: centred, a 3/4"
  mitered box at 45° fits only a #0; the binding face is the inside one, so sliding toward the outside corner, where the wood
  behind the face is deeper, is what a woodworker does with the fence. The builder MEASURES which sizes fit 3/4" and 1/2" boxes
  and records them in the plan; §12's expectations follow the measurement.) The slid `y0` is rounded to the NEAREST grid step
  in part `a`'s stored frame, then re-checked.
- **The available run**: the shared run less the spline planner's Auto stops at both ends (`stopNeed` plus the allowance, and
  `regionNeed` for rectangular cut regions), computed over the JUDGED lens's vertices for the size (each linear in the stop, as
  the box corners are now).
- **Auto size**: the largest of #20, #10, #0 that fits the across test and whose `long` fits the available run once. None fits:
  refuse (draft: `The miter between <A> and <B> is too small for a #0 biscuit.`). A typed size that does not fit refuses the same
  way, naming that size.
- **Auto count**: `round(run / 4")` (100 mm metric), at least 1, at most 8, then reduced while `N·long + (N − 1)·gap > run`, with
  `gap` 1/4" (6 mm). A typed count that does not fit refuses (draft: `The miter between <A> and <B> is too short for N #<size>
  biscuits.`).
- **Spacing**: even. Biscuit `i` of `N` is centred at `stop0 + run·(2i + 1)/(2N)`, and its `station` (the centre less `long/2`) is
  rounded to the NEAREST grid step (1/16", 1 mm) in part `a`'s stored frame (KM-R6), so equal corners write bitwise-equal slots.
- **The slot numbers**: `long` and `depth` from §1's table, stored in inches (`mm / 25.4`), the same values in imperial and
  metric projects (the joiner's settings do not change with the display; `long` is not rounded to the grid).

### 8.3 The plan (`biscuitPlan(doc, ids, fields)`, pure) and the action

`splinePlan`'s steps 1–3 and 5–8, every rule (factored, not copied): the stored form per side (`worldSlot0`'s flag flips, with
`biscuit` added and no `material`), every slot confirmed by `miterSlotFaults`, one storage target per group, the definition-boundary
rule, the link post-condition, and the recogniser ASSERTION, here against `biscuitJoints` (every planned corner a joint with one
pair per slot, or the planner throws). Then:
- **The hardware type**: when no type is marked with the chosen size, the plan adds one, `#<size> biscuits` (draft), pack size
  100, price none, marked, appended to `hardwareTypes`. It is written in the SAME `edit()` as the slots, so one undo removes both.
  An existing marked type is reused as it is (its name, pack and price are the user's).
- **ONE undo entry**; exploded is a silent no-op (SM-R8).

**Refusals, both ways** (one sentence per part, before `edit()`):
- Biscuit the miters refuses an end that already has slots (`already splined`), kerfs (`already keyed`), an entering bore
  (`already dowelled`) or biscuit slots (`already biscuited; remove its biscuit slots first`).
- Spline the miters refuses an end with biscuit slots with the biscuit words (today its slot test would say `already splined`,
  which is wrong for a biscuit). Key the miters and Dowel the miters refuse an end with biscuit slots with the biscuit words.
- Any planned slot fault, named by kind in the decider's order (draft: `The biscuit slot in the miter at <Part>'s length <end> end
  would run into another cut, hole or joint.`).

The success note: `Biscuited N corners, M biscuits each` (`Biscuited N corners` when Auto gives corners different counts, KM-R8).
All strings go in a new `biscuitText.ts`, for a copy review after the build.

**Properties**: the Miter slots list shows a biscuit slot as its own read-only row (draft: `#20 biscuit slot, <station> from the
width min side`) with Remove.

## 9. Every other reader

| Reader | Rule |
|---|---|
| Cut list, part lines | a biscuit slot line (draft `N #<size> biscuit slots in the miter at the length <end> end`; the size is the joiner's setting, so no depth is printed). The Splines block never lists biscuits (§6) |
| Cut list, Hardware; Buying; Plans Hardware table | the marked type's total, through `hardwareTotals` (§7) |
| Joinery, Repair, a joined Refine (inv 41) | refuse, as for any slot (`joineryRefusal` already refuses slots), with BISCUIT words when every slot on the part is a biscuit slot (`has biscuited miters`, draft; builder check Q4: today the words say `splined miters`) |
| Refine (inv 56) | kept whole, as a slotted part (`keptWhole` reads `hasMiterSlots`); the kept-list words in `leanKeep.ts` (its four `splined miters` sites) name biscuits the same way |
| Stretch (inv 64) | as a slotted part |
| Level the ends, angle edits, resizes | slots keep their numbers; a caused fault is KEPT and noted |
| Box joint / Dovetail the other end | as a slotted part |
| Part diagram | the HTML note under the figure names the biscuit slots (inv 19) |
| Design checks | a faulted biscuit slot reports as `slot-fault`, its message naming a biscuit slot |
| Generate | unchanged; its schema is byte-identical (fu 322) |

**Every site that names `miterSlots`** (about 36 files today: `grep -rln "miterSlots\|slotPrism\|isThroughSlot" src`): the builder
walks each and decides whether it reads the floor (it needs the lens, §3.1), copies or compares a slot (it carries `biscuit`, §3.2),
pairs slots (§6), or reads only the box or the mouth (no change). The decision for each goes in the plan.

**Inv 68 grows** (condensed and full): a BISCUIT slot (`biscuit` present) is a STOPPED slot whose floor is a minor circular arc;
`biscuitLens` the ONE reader of its curved shape: the JUDGED (circumscribed) lens read by every fault test, its own and every other
decider's (CONSERVATIVE, through `slotHull`/`slotPlanes`), the DRAWN (inscribed) lens by everything drawn or cut away; no existing
fault rule widened; it pairs only with a slot of its own size, and `splineJoints` never returns it. **No new invariant**: biscuits are
slots (C1).

## 10. Follow-ups to file with this round

Biscuits on butt, edge-to-edge and T joints (first); doubled biscuits across a thick miter; other sizes and blades (FF, H9, Duplex,
clips); biscuit weight with hardware weight (fu 522); Biscuit the miters again; joint callouts naming biscuits; a biscuit fill in
section caps and on Plans; Generate and joinery authoring biscuits; counting dowels from dowel joints by the same shape (fu 821);
a hole or kerf refused by a biscuit slot's box but clear of its arc (record-only until seen); the copy review of this round's
strings.

## 11. What it costs if wrong (my calls)

- **C1, a flag on `MiterSlot`, not a new feature.** A biscuit slot's fields mean exactly what a stopped slot's do; only the floor
  differs. Keys took a new feature because their fields meant different things (KM C1). The flag reuses every slot site (links,
  mirrors, load, ids, joinery and Refine refusals) and the through flag set the precedent. *Cost if wrong:* every reader that
  treats the floor as flat draws or caps a box; §3.1's reader table and the site walk are the guard.
- **C2, miters only.** Butt, edge and T biscuits are common, maybe commoner. *Cost if wrong:* a woodworker biscuiting a carcase
  finds nothing yet; that is the next round.
- **C3, the size table** (Lamello sizes, Makita depths, a 100 mm blade). *Cost if wrong:* a slot 0.2 to 0.5 mm off a given brand's
  setting. The joiner sets itself by the size, so the bench is unaffected.
- **C4, Auto size the largest that fits, Auto count about one per 4" (100 mm), gaps of 1/4" (6 mm).** Defaults the user types over.
- **C5, faults on a circumscribed lens, drawing on an inscribed one** (builder check Q1). Still CONSERVATIVE (the judged lens
  contains the arc), and it lets a #10 into a 2" frame, which the box would refuse. *Cost if wrong:* a branch in the decider
  gated on `biscuit`; a slot without it is unchanged.
- **C11, the slot slides across the face to fit its depth** (builder check Q2). A centred slot would make every 3/4" box a #0.
  *Cost if wrong:* the slot sits off the face's middle; the bench reads `inset` as it does for any slot.
- **C12, a marked type is "used" by its joints** (builder check Q3), so the existing delete refusal protects it.
- **C13, biscuit words at the joinery and Refine sites now**, not left to the copy review (builder check Q4): `splined miters` on a
  biscuited part is wrong, not merely unpolished.
- **C6, counted from the joints through a marked type, not linked.** Exact (one per joined pair), never double-counts, and gives
  price, pack and the Plans table for free. It extends inv 55 with one clause. *Cost if wrong:* if the user wants to link biscuits
  by hand instead, the marked type can stay and a link added later; nothing stored would change.
- **C7, weight unchanged.** About 2 g per biscuit against the wood it replaces.
- **C8, the planner creates `#<size> biscuits`, pack 100, no price.** *Cost if wrong:* one type the user renames or reprices.
- **C9, schema 42.** Rolling back past it strands every project saved since; export first. A 41 build would turn biscuits into
  phantom splines (§4).
- **C10, one where-used line, `Biscuit joints: N`, not one per part.** A biscuit belongs to a pair, not to one part.

## 12. Verification

- **Unit (TDD)**: `biscuitLens` (both kinds) on frame and case miters at 45° and 30°, both ends, every flag (`chiralPart`), the arc through the
  chord's ends and the depth point, `r` = 50 mm from the planned numbers; the box contains the lens; `size`'s biscuit clauses, each
  mutated; load (an unknown size or a through biscuit dropped; a material dropped from the slot only; a too-short slot kept and
  faulted); `isSplinePair` condition 0 (spline vs biscuit, #10 vs #20, each refused); `splineJoints` excludes biscuit pairs and
  `biscuitJoints` finds them, mirrored and across assemblies; support; `hardwareTotals` (one per pair, copies counted, hidden
  counted, a duplicate marker dropped on load, typed placements added, no marked type is identical; the dialog's Save keeps the
  marker; delete refused while joints exist); `biscuitPlan` (Auto size, slide and count on 1.5", 2" and 2 1/2" frames and 1/2" and
  3/4" boxes, 4" and 12" tall, each expected value MEASURED from the formulas first and written into the plan, never assumed; each
  refusal before `edit()`, both ways; the type created
  once and reused; one undo entry; the recogniser assertion; the link post-condition); lines and section caps follow the arc; G5
  identity across every reader; the 41 → 42 migration and the refusal of 43. Mutate each test that guards an ordering or a
  refusal.
- **Browser** (the user's Chrome on the dev server, `localhost:5199`): a 2 1/2" picture frame biscuited Auto (the size the plan
  measured) and a 12" mitered box of 3/4" stock biscuited Auto; the slot lines and arcs in X-ray, a section through a slot, explode; the cut list's part
  lines and Hardware row; Buying; the Plans key and Hardware table; one undo removes the slots and the new type. The by-eye items go
  to the user.
- **Build and suite**: `npm run build`, the full suite, perf guards quiet.

## Amended (build)

Rulings and differences from the build (2026-11-05, branch `biscuits` off master `e81d91b0`, commits `e81d91b0..61ec208d`, 9 code tasks each
reviewed clean, then the final review's fix wave (R16, R17); the controller's ledger `.superpowers/sdd/2026-11-05-sloyd-biscuits/progress.md`, the measured table in
`.superpowers/sdd/2026-11-05-sloyd-biscuits/task-10-brief.md`). **Status: APPROVED by the user 2026-11-05** ("approved"), after the deploy (merged `13a4f3fd`, deployed
`index-DCBDQ72R.js`; browser check `docs/browser-verification-biscuits.md` 12/12 PASS, by eye approved). Each line says what was decided, why, and what it costs if wrong.
Inv 68 and inv 55 (`docs/invariants.md`) state the build.

- **BI-R1–R4 (process, pre-flight and Tasks 3–7).** R1: `biscuitText.ts` is created by Task 3 (its first user), Task 6 adds to it (a plan
  ordering slip). R2: the Plans key text for a biscuit slot lives in `biscuitText.ts` (all new sentences there). R3: `diagram.ts`' biscuit
  bench note is Task 4's; Task 9 only confirmed. R4: the store action `biscuitMiters` mirrors the key action's signature and return.
  *Cost if wrong:* a moved function or a rename.
- **BI-R5 (Task 3): on a biscuit slot EVERY judged-lens vertex is a FLOOR vertex for `floorBreaksBox`, the chord ends (= the four mouth
  corners) included.** The builder's first cut treated the mouth corners as mouth vertices, so a chord end on a box face (station 0) passed
  where the stopped slot's rule faults it (zero skin breaks through); the chord ends are where the floor meets the face, so they ARE the
  floor's ends. Restores SM-R3's verdict at station 0 and is CONSERVATIVE (§3.3: "no rule widened"). *Cost if wrong:* a biscuit slot
  touching a face edge is refused (the planner's stops keep it off anyway).
- **BI-R6 (Task 3): `store.ts`' `slotRefusal` passes the slot so a biscuit edit refusal is worded for a biscuit slot** (outside Task 3's
  file list, but the sentence would otherwise name a spline); tested. *Cost if wrong:* none.
- **BI-R7 (Task 3, done in Task 9): `miterSlotLine`'s `— check:` words go with the cut-list words** (one shared `checked`, now in
  `checkedText.ts`). *Cost if wrong:* none.
- **BI-R8 (Task 6): the "Hardware dialog" of §7 is `MaterialsDialog` (with `hardwareTypesDraft.ts`), not `Hardware.tsx`**; the marked-row note
  (`Counted from the biscuit joints`) and the dialog tests live there. *Cost if wrong:* none (the plan named the wrong file).
- **BI-R9 (Task 7): the slid inset is rounded as a DISTANCE FROM THE EDGE IT SLIDES TOWARD, not in part `a`'s stored frame (replaces §8.2's
  "rounded to the NEAREST grid step in part `a`'s stored frame").** Measured: the stored-frame rounding made the size depend on the world
  order of the two parts and gave equal box corners different fence settings and dropped sizes. A physical reference is the same on every
  corner (one fence setting, the woodworker's practice) and is mirror-stable because geometry defines it, not flags; KM-R6's half-step
  concern across mirrors does not arise. *Cost if wrong:* a slot up to half a step off the least slide.
- **BI-R10 (Task 7): one size per action, the largest that fits EVERY corner** (§8.1 has one Size field). *Cost if wrong:* a mixed-size
  selection gets the smaller size everywhere.
- **BI-R11 (Task 7): the count fits when the PLANNED gap `run/N − long` is at least 1/4" (6 mm)** (keys' C13 precedent), replacing §8.2's
  `N·long + (N − 1)·gap ≤ run`. With even spacing the gap between slots is `run/N − long`; the spec's form tests the wrong spacing. *Cost
  if wrong:* one fewer biscuit than the formula on some runs. The gap is judged on the unrounded centres, so a written gap can be up to a
  step below 1/4" after the stations round (record-only, fu 842). *Amended 2026-12-10 (fu 842):* the gaps between the WRITTEN
  (rounded) stations are judged too, from the one station function the write reads; Auto drops a biscuit while they fall short, a
  typed Count refuses (`biscuitTooShort`). A 1/16" scan found 13 typed layouts (frames, boxes, carcases) writing 3.6–3.8/16".
- **BI-R12 (Task 7): extra corner sentences beyond §8's drafts are accepted into `biscuitText.ts` for the copy review; the created type's
  name passes through `uniqueName`** (an unmarked type already named `#10 biscuits` is left alone, the new one is `#10 biscuits 2`). *Cost
  if wrong:* a type the user renames.
  *[Correction 2026-11-06 (butt biscuits, BB-R14): the example was a slip. `uniqueName` writes `#10 biscuits (1)` (inv 8's house
  form), as the shipped `biscuitPlan` does (the same call; `biscuits.butt.test.ts` pins it for the butt planner); the ruling is otherwise
  unchanged.]*
- **BI-R13 (Task 7, fix round 1): the slide distance is rounded to the NEAREST grid step that keeps BOTH the wall (`depthLimit`, 1/16",
  2 mm) and the mouth a wall inside the face's edge; if the nearest fails, the step the other way; if neither holds, that size does not
  fit** (Auto moves to the next size; a typed size refuses). §8.2 says the Auto wall binds, and rounding must not undo it (a typed #10 on a
  3/4" box at the nearest step 7/16 left 0.051"; it takes 3/8, 0.0951"). *Cost if wrong:* a slot up to one step further than the least slide.
- **BI-R14 (Task 7): R9's one fence setting is PER CORNER**: equal corners share one; a mixed-thickness selection gets one per stock
  (the physical need). Doc and inline comments corrected. *Cost if wrong:* a wording fix.
- **BI-R15 (Task 8, words in Task 9): the Properties biscuit row names its end** (`… in the miter at the length <end> end`), fu 789 A's
  rule that two slots on one part never read alike; the brief's draft omitted it. *Cost if wrong:* a longer row.
- **BI-R16 (final review, controller ruling): a SLID slot prints its fence setting.** When a biscuit slot is not centred across its face (to
  1e-9), the cut-list line, the part diagram's note and the Properties row add the distance from the face edge it slid toward, in the house
  form `<d> from the thickness <min|max> side` (`units/length.ts`, the document's units): `1 #20 biscuit slot, 5/16" from the thickness max
  side, in the miter at the length min end`; the row puts it after the station. The number is `miterSlots.ts` `biscuitFence` (numbers only,
  either `insetFrom` encoding); the words are `biscuitText.ts`'. A centred slot prints nothing extra (byte for byte as before). The cut list
  groups by it exactly (inv 18), so slots at different settings never share a line. Why: a woodworker reading a line with no setting
  centres the fence, and a centred #20 does not fit a 3/4" box (C11's cost line assumed the inset is read). *Cost if wrong:* a longer line.
- **BI-R17 (final review, controller ruling): a marked type is "used" while ANY biscuit slot of its size is stored, joined or not**
  (`hardwareUsedBy`: on a project part, a definition's part placed or not, or a Shape), replacing §7's "while any joint of that size exists".
  Otherwise moving a rail apart, deleting the type and moving it back would leave the joint uncounted with no way to recreate the marker
  (§7's own sentence, "With every biscuit slot of that size removed, the type deletes", reads as a slot gate). `hardwareTotals` still
  counts only the joined pairs. *Cost if wrong:* a type that cannot be deleted while an unjoined slot remains.

**Measured Auto values (re-measured 2026-11-05 under R9–R13, through the planner itself, every corner; 3/4" frames 12" outside, 12 × 16
boxes, 45°):** 1 1/2" frame refused for every size (a #0 needs a 2.14" chord against a 2.12" face); 2" frame #10 × 1 (#20 refused), centred
(0.2963" from each edge), station 1/4; 2 1/2" frame #20 × 1 centred, station 1/2; 1/2" box, 4": #10 × 1 slid to 1/16" from the edge (#20
refused); 1/2" box, 12": #10 × 3; 3/4" box, 4": #20 × 1 slid to 5/16" (typed #10: 3/8", R13's other step); 3/4" box, 12": #20 × 3; metric
3/4" box, 4": #20 × 1 slid 7 mm (8 mm would leave under 2 mm; #10: 10 mm); a mirrored instance of the 3/4" box agrees with the plain one
(stored min-flagged). Every planned layout is fault-free and every corner a `biscuitJoints` joint, one pair per slot. The least wall left
to a thickness face: 0.0661" (1/2" box, #10), 0.0753" (3/4" box, #20), 0.0951" (3/4" box, typed #10), 2.58 mm metric (#20).

**Differences from the text above, recorded (not rulings):** §8.2's rounding frame ("part `a`'s stored frame") is replaced by R9/R13;
§8.2's count formula by R11; §7's "Hardware dialog" is `MaterialsDialog` (R8); §8.3's Properties draft gains the end (R15) and, with
§9's lines, a slid slot's fence setting (R16); §7's delete gate is the slots, not the joints (R17); the planner's
refusals add sentences beyond §8.3's drafts (R12); a centred metric slot's inset is not whole mm (§8.2 as written: it is centred, the
mm rule is for the slid stop and the stations); `b`'s stored station is off-grid when its run opposes `a`'s (as KM-R6: rounded in `a`'s
frame once); `agree`'s biscuit comparison cannot be mutation-tested, because one plan writes every linked part. Task 2's `section.ts`
switch to the DRAWN lens is the `slotVoid` helper (§3.1). Residue: follow-ups 831–846 (`docs/follow-ups.md`), the copy review fu 831.

## Amended (code review R5, 2026-11-22; D8 narrowed, the user's ruling)

Station rounding was replaced where its reference was not shared by every placement (code review M2, M4: two placements of one
part, one turned or mirrored, or either part as side `a`, planned different numbers and the action refused "linked, but their corners
would give …"). §8.2's "its `station` … rounded to the NEAREST grid step in part `a`'s stored frame (KM-R6)" now reads: on a FRAME corner each slot's distance from the LONG POINT is rounded (as Spline and Dowel the miters; the bench text reads from it); on a CASE corner each inset from its NEARER run end (`symmetricRound`), a lone middle slot exactly centred. BI-R9 (the slide across) is unchanged. Full text: `docs/invariants.md` inv 68; fu 875.
