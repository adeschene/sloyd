# Joints on featured parts — design (fu 486, fu 498)

**Date:** 2026-11-01. **Status:** APPROVED by the user 2026-11-01 ("Approved, write the plan"). Plan: `docs/superpowers/plans/2026-11-01-sloyd-joints-on-featured-parts.md` (its plan difference on §3.4 is reported there). **Schema:** none (stays 35; §8). **Built 2026-11-01 on branch `featured-joints` (`614fb5ec..0923a11d`: the build `614fb5ec..d5998780`, its records, and the final review's fix wave `f37f6e10..0923a11d`; no schema change), merged `1fd271ac` and DEPLOYED 2026-11-01 (`index-CpLvMCxk.js`)**; the *Amended (build)* block at the end was APPROVED by the user 2026-11-01 ("Build record approved"). Browser check: `docs/browser-verification-featured-joints.md` (16/16, by eye passed).

## 0. What the user decided

- 2026-11-01: picked this round ("Joints on featured parts") from the feature-sized residue: fu 498 (dovetails on featured
  parts) and fu 486 (box joints on featured parts).
- 2026-11-01: "skip the questions, write the spec". So every decision below that isn't quoted from a follow-up or an
  invariant is **my call**. §9 lists them, the scope limits first.

## 1. What and why

Today Box joint the corners and Dovetail the corners refuse a part carrying a lean, an angle cut, a curve, an edge profile,
an edge band or a round tenon anywhere on it (`… work on plain stock for now.`). In the other order, a dovetailed part
refuses an ADD of any of those (`… has dovetails — remove them first.`). Rectangular cuts and holes already coexist with
both joints, as long as they stay clear of the jointed end (a through groove is exempt). That was a deliberate narrowing
(dovetails spec §3.6), because no reader had been taught the combination.

The wall this leaves is real. A dovetail-only piece with nothing else on it is rare:
- a lipped or half-blind drawer front with a roundover or thumbnail on its show face;
- a blanket chest or box whose dovetailed or box-jointed sides have an arched cutout for feet;
- a carcase side with a shaped or rounded bottom end, dovetailed to the top at its other end.

**The rule this round adds:** a feature may sit on a corner-jointed part **when its wood is clear of the joint**. That
generalises the rule cuts and holes already follow, through one shared predicate, in both orders. For half-blind and lipped
pin parts there is also a **show-face slab**: wood the joint never touches, so a face profile there is clear even inside the
end zone.

### 1.1 What v1 admits and what it still refuses (concrete pieces)

| Piece | v1 | Why |
|---|---|---|
| Lipped or half-blind drawer front, roundover / thumbnail / chamfer / ogee on the show-face edges (all four) | **admitted** | Its waste lies in the show-face slab (§3.2), which the joint never touches |
| Chest or box sides, box-jointed or dovetailed at both ends, an arched foot cutout in the bottom edge | **admitted** | The curve's waste is clear of both end zones |
| Carcase side dovetailed at its top end, a rounded corner or arch at its bottom end | **admitted** | Clear of the one zone |
| A part jointed at one end with a miter, bevel or end chamfer at its OTHER end | **admitted** | Clear |
| A stopped profile (fu 365's stops) ending short of the zone | **admitted** | Clear |
| A hole or rectangular cut clear of the zone | admitted (as today) | Unchanged |
| A box-jointed part gaining a cut, hole, curve, profile, angle cut or band IN the finger zone afterwards | **now refused** (was silently allowed) | §4.3: closes a latent gap |
| Drawer side with a roundover, chamfer or band along its top edge (the edge runs into the tails) | **refused** | A whole-edge feature along the run always reaches the zone; that needs "a feature running through the corner", fu 656 |
| A through-dovetailed or box-jointed front with a roundover on its face edges | **refused** | No slab: the fingers or tails reach the show face; fu 656 |
| Edge banding on any edge reaching a jointed end (a ply carcase's banded front edge, for example) | **refused** | Bands are whole-edge; fu 656 |
| A taper or other angle cut running the part's length | **refused** | Angle cuts can't stop (fu 275); fu 656 |
| A leaning part, or a part with a round tenon, at a corner joint | **refused** (as today) | Out of scope: no piece needs it; plain-stock sentence kept |
| A box joint and a dovetail on one part | **refused** (as today) | fu 503, unchanged |

**This falls short of the whole of fu 486/498.** The biggest remaining case is a feature running THROUGH the corner on both
parts: a top-edge roundover on a drawer side, banded ply box edges, a chamfered through-dovetailed box. That is fu 656, its
own round. It needs swept profiles and bands built across tails, pins and fingers, the run-out rules and the edge lines; a
clearance rule can't reach it. v1 gets the common show-face and shaped-part cases right and leaves that one honest.

## 2. Goals, non-goals, anti-goals

**Goals**
- G1. Box joint the corners and Dovetail the corners accept a part whose angle cuts, curves, edge profiles and edge bands
  are all **clear of the joint** (§3).
- G2. A corner-jointed part (box joints, through / half-blind / lipped dovetails, even or uneven corners) accepts an ADD or
  EDIT of those four features when the result is clear of the joint (§4).
- G3. **Order independence:** planning the joint on a featured part, and adding the feature to a jointed part, give the same
  document, or both refuse (§4.4).
- G4. Every reader is correct for the combinations admitted, or refuses (inv 62's rule): bodies, edges, meshes, UVs, the
  section caps, the drawings and Plans, the cut list and bench drawings, labels, weight, the checks (§5).
- G5. Byte for byte: any document with no part carrying both a corner joint and another of these features is unchanged, in
  every reader.

**Non-goals (recorded as follow-ups, §10)**
- A feature running through the corner (fu 656).
- Leans and round tenons on corner-jointed parts (stay refused).
- A box joint and a dovetail on one part (fu 503, unchanged).
- Features in an uneven corner's plain margins inside the zone. The refusal zone stays whole J (inv 62); only the slab
  exempts. fu 657.
- Any AI path: Generate never authors a corner joint, and Refine / joinery / Repair keep their present rules (§7).

**Anti-goals: the round fails if any of these ship**
- A swept profile anywhere on a dovetailed part follows the TAILS' outline (§3.4: the live bug that the narrowing hid).
- A part with a curve and a dovetail claims contact where it has no wood (inv 38: never over-claim).
- Two orders give two different documents.
- A box-jointed part silently loses its joint (cut-list line, Refine keep) because a later edit broke the finger set's shape.

## 3. The rule

### 3.1 The zone (unchanged) and the ONE predicate

**The zone** is the region each kind already keeps clear; nothing about it changes:
- dovetails: `dovetailZones` (each stored entry's `dovetailRun` back from its end, the whole section, plus the J strips of a
  lipped `lipEdges` part);
- box joints: the corner region of each recognised finger set (`depth` back, the whole section; `cornerRegion`'s shape, read
  from the set).

**ONE predicate** decides "clear of the joint" for every feature kind, in both orders and at every call site: the planner's
step 4, the store's add/edit paths and joinery's site probe. Its home is left to the builder (§11). It is a `clearOfJoint`
judgement taking the part (as it will be stored), the feature, and the joint's zones and slab.

A feature is **clear** when a CONSERVATIVE box of the wood it removes meets no zone by more than 1e-9 on every dimension. The
box may be larger than the waste, never smaller: it can over-refuse, never under-refuse (inv 50's rule for tilted rows). Per
kind:

| Feature | Its waste box (part-local) |
|---|---|
| Rectangular cut | `clippedRegion` (as today; the run-through exemption kept, §3.3) |
| Hole row | each hole's box, `holeTouchesBox` (as today) |
| Angle cut (taper, miter, bevel, chamfer, compound) | the box of the wood its kept half-space removes from the part's box |
| Curve (through or stopped) | the box of its waste outline across its through depth (a stopped curve: its span) |
| Edge profile (through, stopped, swept) | the box of its section swept along its path, its run-outs included |
| Edge band | its strip: the banded face's `band thickness` deep, over the edge's whole run |

An unknown or faulted feature is judged on its STORED box: a faulted feature builds nothing today but builds once fixed,
which is how the zone already treats a faulted dovetail.

### 3.2 The show-face slab (half-blind and lipped pin parts only)

A half-blind or lipped corner's PINS part (the drawer front) keeps a solid `lap`-thick slab behind its outside face. The
sockets stop short of it, the rabbet and J rabbets are cut behind it, and the tails part never enters it. For that part,
**a feature whose waste box lies wholly inside the slab is clear even where it meets the zone**:
- the slab is `[thickness − lap, thickness]` or `[0, lap]` on thickness, by the entry's `outside` face; the whole of the
  other two dimensions;
- on an uneven corner it includes the plain margins.

When a part's entries disagree on the slab (two lipped entries with different laps is already a `lip` fault), the slab is
the intersection, so it stays conservative.

The slab never applies to:
- a tails part;
- a through dovetail;
- a box joint;
- an edge band (a strip is never inside it: its depth is through the edge face, not the show face).

### 3.3 What stays as it is

- A rectangular cut running straight THROUGH a jointed end along the run (`cutRunsThrough`, the drawer bottom's groove)
  stays exempt. It is the only feature that may cross the zone. A J strip still has no exemption.
- Leans and round tenons: the plain-stock sentences, both orders.
- Box joints and dovetails on one part: the plain-stock sentences.

### 3.4 Geometry: the joint is applied LAST, and nothing follows its outline

**Definition** (the oracle every geometry test uses): the kept wood of a part carrying features F and a joint J **is exactly
the kept wood of the part with F alone, intersected with the kept wood of the part with J alone** (to 1e-9, by volume and by
pointwise membership on a sample).

The route is the builder's (§11), within inv 48:
- `boardBodies` stays the ONE place;
- bodies stay convex;
- a body no feature touches keeps its object and bytes.

**Required, whatever the route** (my reading of the code, to be confirmed by the builder's first test):
- `buildBodies` skips every through-thickness curve in `outlineCurves(view)` when the part has a swept profile, and `view`
  there is `geometryBoard`'s, which appends the dovetail view curves (and round tenons'). So on a dovetailed part a swept
  profile anywhere would be built along the TAILS' outline, and the tail curves would then be skipped.
- **A profile's path, a band's visible run and every feature's own derived geometry are computed on the JOINT-FREE view**
  (`profileView` of the stored part, as `tenonFaults` already reads it). The joint's view curves are never part of an
  outline any feature follows, and are always applied (never skipped).
- The test that pins this: a lipped front with a swept roundover on its show face, kept wood computed both ways (the
  definition above), and mutated (put the joint curves back into the skip set; the test must fail).

**Edges** (inv 16): a part's edge lines come from `boardEdges` on the combined bodies, as for any part. Every marker sits on
a drawn feature. A swept profile's edge lines stop where its wood stops. Because v1 admits only clear features, no edge
line crosses a joint's. The builder adds one edge-identity test per admitted pairing, as the dovetail round did.

**Meshes:** watertight (inv 50's test) for each admitted pairing. UVs: parent-relative, `FIT` against the board (inv 17), so
figure runs continuously across the joint, as today.

## 4. The two orders

### 4.1 Planning a joint on a featured part (the corner planner, `cornerPlan.ts`)

- **Step 4's `kind.featureOf`** narrows to lean, round tenon, and the other corner kind. Its copy keeps the plain-stock
  sentences for those three.
- **After each end moves** (`moveEnd` through `resizeEnd`, whose rebase keeps every feature's world place, as it does for
  cuts and holes today), the four feature kinds join the existing corner-region judgement. Order: a cut not running
  through, then a hole, then (new) an angle cut, a curve, an edge profile, an edge band, each through `clearOfJoint` with
  the slab of the end's planned style (`dovetailCornerStyle`; none for box joints).
  - **The slab at plan time comes from the PLAN, not from stored entries:** the half-blind or lipped corner being planned
    gives the pins part its slab before anything is written.
- The first feature not clear refuses with the new sentence (§6), naming the part and the feature.
- **4b's J move** (lipped `lipEdges`): its J strips judge the four kinds too, with no slab exemption *outside* the slab. A
  feature inside the slab stays clear: the J rabbet is behind it.
- **Bands and `resizeEnd`:** `resizeEnd` doesn't rebase bands (they are whole-edge, numbers-only). A band on an edge that
  moves is still that edge's band at its new length. It is judged after the move like the rest, so a band reaching the
  moved end refuses. Nothing new to rebase.

### 4.2 Adding or editing a feature on a dovetailed part (the store)

- The four `dovetailRemoveFirst` refusals for angle cuts, curves, profiles and bands are replaced by `clearOfJoint` on the
  edited part, with the part's stored slab. Lean and round tenon keep `dovetailRemoveFirst`.
- An add refuses when any new feature is not clear. An edit refuses only when it ADDS a not-clear feature (one that was
  clear, or new). This is the authoring pattern of invs 50, 53 and 54.
- Every refusal is decided before `edit()`, as today (SD2's `string | null` returns).
- **A feature brought into the zone by a later edit** (a resize, a stretch, a re-plan of the joint) is KEPT. Geometry stays
  correct by §3.4's definition, and the part's Dovetails section notes it: `<feature> reaches the dovetails at the <dim>
  <end> end.`, copy review owed. This mirrors "a fault a later edit causes is KEPT, noted, never clamped".
  - **The builder verifies the other readers stay correct for such a part, or refuse.** A STOP rule: if edges, drawings or
    the cut list cannot be made correct for a kept overlap at reasonable cost, bring it to the user rather than clamp or
    drop.

### 4.3 Adding or editing on a box-jointed part (the store) — a latent gap closed

A box joint is ordinary cuts, recognised by shape (`fingerSets`, inv 61). Today no add or edit path protects a box-jointed
end at all. A cut or hole added in the finger zone can change what `fingerSets` reads: the cut-list line, `cornerJointed`,
and so Refine's keep. A curve or profile there is accepted unjudged.

**The builder confirms the failure first with a test** (a stray rabbet across a fingered end, then `fingerSets` and
`cornerJointed`). Whether it fails or not, **this round protects box-jointed ends as dovetailed ones are protected**. The
user's standing preference is to close latent gaps.
- Every add or edit of a cut, hole, angle cut, curve, profile or band on a part with a recognised finger set is judged by
  `clearOfJoint` against each set's zone.
- The set's own `cutIds` are exempt, and so is `cutRunsThrough` (a groove), as at planning.
- An edit of one of the set's own cuts through the Cuts section is unchanged (the recogniser decides what it reads after,
  as today; fu 658 if it needs more).
- Lean and round tenon ADDs on a box-jointed part refuse with a box-joint twin of `dovetailRemoveFirst`.
- This is a **behaviour change** for box-jointed parts. A user who used to drop a cut into a finger zone is now refused.
  It is listed in §9.

### 4.4 Order independence (G3)

Required tests, for each admitted pairing in §1.1 and each kind: feature-then-joint and joint-then-feature give the same
stored document (ids aside), or both refuse with the same part named. Also mutate: take the slab away in one path only;
the test must fail.

## 5. What the readers see

- **Cut list** (inv 40): a row's identity already includes every feature's field table and `DOVETAIL_FIELDS`; a
  dovetailed, profiled front is one row per identical part, as today. Both lines print: the profile's line and the
  dovetail's. No new wording. **Banding:** a band clear of every zone is at an unjointed end; its strip length,
  `visibleRun` and the core are as for any part. Required: a cut-list test on a carcase side dovetailed at the top and
  banded only at its bottom end's edge (an admitted, if unusual, case).
- **Bench drawings** (dovetails spec §5.2) show the end region; a clear feature is outside it. Exception: the slab's
  profile on the pins part, which has no bench drawing. Unchanged.
- **Plans, part diagrams, sections** (invs 47, 51): drawn from bodies and `boardEdges`; correct by §3.4. Required: the
  section caps (`sectionCaps`) of a lipped profiled front cut through the joint.
- **Labels**: one per part, unchanged.
- **Weight** (inv 63): the kept wood from `boardBodies`, so it is correct by §3.4. Required: the weight of a dovetailed side
  with an arched foot equals its two-way intersection's volume × density.
- **Checks** (invs 38, 39): a dovetailed part and a curved part are each `realBodied`. `contactRegions` applies tapers,
  tenons, angle cuts, curves and dovetails in sequence, so it should already compose. **Required fixture, not assumed:** a
  dovetailed chest whose two sides have an arched foot cutout, standing on the floor: it stands only where the feet meet
  the floor, the front and back are held through the dovetails' inscribed boxes, and nothing claims contact under the
  arch. **STOP rule:** if it fails and fixing it would change what grants support, bring it to the user (an inv 39
  change). Also required: a box-jointed version of the same chest.
- **Snapping, picking, X-ray, explode, saved views:** read bodies; unchanged.

## 6. Copy (copy review owed; drafts)

- **Planner, a feature in the way:**
  - box joints: `<part> has <an angle cut | a curve | an edge profile | edge banding> where the fingers go — move or remove it first.`
  - dovetails: `<part> has <…> where the dovetails go — move or remove it first.`
  - These replace the plain-stock sentence for the four kinds. `boxCutInTheWay` and `dovetailCutInTheWay` keep their own
    sentences for rectangular cuts.
- **Store, dovetails:** `dovetailMoveClear` widens to `<part> has dovetails at that end — keep other features clear of the
  joint.` (it now covers six kinds, not two).
- **Store, box joints (new):** `<part> has box joints at that end — keep other features clear of the joint.` Also the lean
  and tenon refusal `<part> has box joints — remove them first.`
- **The kept-overlap note** (§4.2): `<feature> reaches the dovetails at the <dim> <end> end.` A box-joint twin is needed only
  if §4.3's builder finds a later edit can bring a feature into a finger zone. It can: a resize. So it gets one too:
  `<feature> reaches the box joints at the <dim> <end> end.`
- Every sentence lives in `boxJointText.ts` / `dovetailText.ts` / `cornerText.ts` (one home per sentence, as now). Lengths
  go through `units/length.ts` (inv 52); none here carries a length.

## 7. AI paths, joinery, Refine, Repair

Unchanged rules, verified on the new combinations:
- **Refine** keeps a corner-jointed part (and its assembly) exactly, features included (`keepsExactly`, `cornerJointed`).
  Required: a Refine of a project whose lipped front carries a show-face profile keeps the profile and the dovetails
  byte-for-byte, and the model sees the part as fixed.
- **Joinery** leaves a corner-jointed part's size and place alone. A site whose pocket reaches a zone is skipped (SD11).
  Unchanged.
- **Repair** never changes a corner-jointed part. Unchanged.
- **Generate**: the design schema and `toWireDesign` are byte for byte the same (fu 322).

## 8. Versioning: no schema bump (the harm, argued for this round)

No field is added; a combined part is existing fields in a new combination. **What a 35 build (`74269856`) does with a
project saved by this round:**
- It **loads** it: every field is valid at 35, so nothing is refused, dropped or rewritten.
- It **draws a combined part through its own readers**. For a dovetailed part with a swept profile, that may be the
  §3.4 bug: the profile swept around the tails, the tails' curves skipped. The bodies, mesh, drawings and weight are wrong
  until this build is back. A curve or angle cut combined with a dovetail goes through the 35 build's generic curve and
  plane composition; the builder records what it shows.
- On **save** it writes the same fields back. No joint or feature is lost; nothing is migrated.
- It refuses ADDs it never allowed, so the user can't edit those parts' features on it until this build is back.

So rolling back past this round costs a wrong picture of combined parts, never data. That is the no-bump case of
"a bump exists for the refusal gate, not for upgrading": no build one version back would destroy anything. **The builder
confirms by loading a combined fixture in the 35 build** (`git worktree` at `74269856`, a headless load and save round
trip: the stored document is identical after) and records the result in `docs/versioning.md`'s notes and the rollback
table (no refusing boundary added).

## 9. My calls (the user skipped the questions) — scope limits first

1. **Scope: "clear of the joint" plus the show-face slab, not features running through the corner.** It admits the
   lipped/half-blind front's face profile and shaped (curved, end-cut) parts. It refuses a drawer side's top-edge
   roundover, banded edges reaching a joint, and face profiles on through dovetails or box joints (fu 656). *Cost if wrong:*
   the round the user actually wanted is fu 656, and this one is groundwork for it (the predicate, §3.4's composition, the
   order tests all carry over).
2. **Leans and round tenons stay refused** on corner-jointed parts. *Cost:* none known; no piece in mind needs it.
3. **The slab only for half-blind and lipped PINS parts**, conservative (intersection of entries), plain margins included.
4. **Conservative waste boxes**: an over-refusal near the zone, never an under-refusal. *Cost:* a stopped profile or curve
   ending just short of the zone may refuse because its box's rounding reaches in; the user moves it.
5. **Box-jointed ends gain the add/edit protection dovetailed ones have**, cuts and holes included (§4.3). A behaviour
   change. *Cost if wrong:* a refusal where a user used to drop a cut into a finger zone (which could silently break the
   joint's recognition).
6. **A later edit that brings a feature into a zone is KEPT and noted**, not refused (§4.2). It follows invs 50/53/54's
   pattern, with a STOP rule if some reader can't be made correct.
7. **No schema bump** (§8): rollback costs a wrong picture, not data; confirmed by a round trip in the 35 build.
8. **The joint applied last; no feature ever follows a joint's outline** (§3.4). It fixes a bug the narrowing hid.

## 10. Records and follow-ups

- **Inv 61 and inv 62 change** (full text in `docs/invariants.md`, condensed in CLAUDE.md, every PROHIBITION verbatim in
  both):
  - inv 62's "a dovetailed part refuses dovetails on featured stock and every other feature's ADD" becomes "refuses any
    feature not clear of its joint (the ONE predicate), the show-face slab exempt; leans and round tenons refuse";
  - inv 61 gains the box-jointed protection;
  - both gain "the joint is applied last; no feature follows a joint's outline".
- `docs/module-map.md` (the predicate's home), `docs/versioning.md` (§8's no-bump note), `docs/rounds.md`,
  `docs/feature-gaps.md`'s Dovetails/box joints row.
- fu 486 and 498 become **narrowed**: v1 done for clear features, through-corner open as fu 656.
- **New follow-ups:**
  - 656: a feature running through the corner on both parts (top-edge profiles, banded edges, face profiles on through
    joints, full-length angle cuts);
  - 657: features in an uneven corner's plain margins;
  - 658: editing a finger set's own cut through the Cuts section;
  - plus whatever the build finds, from 659.

## 11. Tests the builder owes beyond the usual

- §3.4's two-way intersection oracle, per admitted pairing × kind (box joints; through / half-blind / lipped dovetails;
  even and uneven), turned parts and a mirrored linked pair (inv 44's `chiralPart`). Mutated.
- §4.4's order tests, mutated.
- The slab's boundary: a profile whose box is exactly the slab's depth passes, and 1e-6 deeper refuses. A tails part's
  identical profile refuses.
- Each refusal decided before ANY mutation, one test each (the store's and the planner's).
- §4.3's latent-gap test first (red or green, recorded), then the protection.
- §5's fixtures: the chest (dovetailed and box-jointed), weight, section caps, the banded-bottom side.
- Byte for byte: every existing identity test unchanged (G5).
- Watertight meshes per pairing. A perf guard: a lipped front with a swept ogee on its show face, `partGeometry` and
  `partMesh`, the minimum of 9 (inv 50), its bound set from a quiet median.
- Browser verification (the user's Chrome, dev server): the lipped front with a thumbnail; the chest with arched feet; one
  refusal of each kind in each order; the kept-overlap note after a resize; the Plans sheet of the chest by eye (owed to
  the user).

## 12. Left to the builder

- The predicate's name and home (`featureZones.ts` or a new leaf), so long as it is ONE.
- The body route for §3.4, within inv 48.
- Each kind's conservative waste box (reuse the existing region helpers where one exists).
- Exact UI wording beyond the quoted drafts (copy review owed).

## Amended (build)

Rulings and differences from the build (2026-11-01, branch `featured-joints`, commits `614fb5ec..d5998780`, then the final review's
fix wave `f37f6e10..0923a11d` (JF-SD7, JF-SD13 updated, JF-SD14 added); each record follows in its own commit; records in invs 61 and 62, and fu 486, 498, 656–664). **Status: APPROVED by the user 2026-11-01 ("Build record approved").** Each line says what
was built and what it costs if the call is wrong.

**Spec differences**
- **JF-SD1 — §3.4's "required" route was not built: no geometry code changed (the plan's difference).** §3.4 read the code as building
  a swept profile on a dovetailed part along the TAILS' outline, and required that no feature follow a joint's outline. Measured before
  the plan (a throwaway test on `f551c5b8`): `outlineCurves(geometryBoard(b))` does include the `dovetail/<id>/<k>` curves on a tails
  part, but the swept construction builds its kept wood from that same face outline, so the sweep itself carves the tails; the kept
  volume equals `vol(joint) + vol(feature) − vol(plain)` to 3e-14. On a pins part the sockets are not in the outline at all. Task 1's
  two-way intersection oracle (§3.4's definition: volume to 1e-9, a point grid over the part and every joint zone, a watertight mesh,
  edges on the surface) is GREEN on the unchanged code for all eight admitted pairings (half-blind, lipped, through at one and both ends,
  box joints; a curve, a stopped swept profile, an end miter; turned 90; mirrored along J), and mutated (the joint's view curves dropped
  on a featured part: red). So the anti-goal's premise was disproved, not fixed, and inv 62 states the rule as the definition ("the joint's
  kept wood intersects the features' kept wood"), not as "the joint is applied last; no feature follows a joint's outline" (§10).
  `bodies.ts`, `profiles.ts`, `sweep.ts` and every reader are unchanged (`git diff 614fb5ec..d5998780` is empty for them). *Cost if
  wrong:* a pairing outside the eight (a swept profile whose outline the tails cut in a way the sweep does not reproduce) would draw
  wrong; every admitted kind is covered at least once, and a later round adding a pairing re-runs the oracle.
- **JF-SD2 — zero-thickness tape is never judged (§1.1's band row, §3.1's band box).** `bandRegions` gives a 0-thick band no region (the
  joinery precedent), so iron-on tape on an edge running into a jointed end plans and adds; §1.1's "edge banding on any edge reaching a
  jointed end: refused" now means solid edging and thick tape (Task 3 ruling). *Cost if wrong:* a tape run over a finger or tail end is
  bought at the edge's full length (a few inches over), where the user may have expected a refusal.
- **JF-SD3 — a RE-PLAN of a joint over a feature in its zone REFUSES (§4.2 listed it as KEPT).** Dovetail (or Box joint) the corners
  again on a part with a kept overlap goes through the planner, the one decider, and refuses with the feature-in-the-way sentence; a
  re-plan is a deliberate joint action, unlike a resize or a stretch (Task 6 ruling; fu 660). *Cost if wrong:* a user with a kept
  overlap must move the feature before re-planning.
  **REVERSED 2026-12-10 (fu 660, the user's ruling "re-plan keeps it"):** a re-plan exempts a feature already in the part's STORED
  zone at the same end (`cornerPlan.ts` `keptAt` over the kind's `storedZones`), the "only ADDED" rule every other edit follows
  (JF-SD4's kind + id + zone); a first plan, a feature only the re-planned zone reaches and a kept one reaching another end refuse
  as before.
- **JF-SD4 — "only ADDED" is keyed on kind + id + ZONE (§4.2 said kind + id).** An edit refuses when the after-state has a feature not
  clear of a zone it was clear of before, judged zone by zone (`jointClearRefusal`); deeper into the SAME zone stays allowed (the
  kept-overlap rule). Keyed by kind + id alone, a kept overlap at one end could be edited to reach the other end's joint unrefused
  (Task 4 review, ruled and fixed). *Cost if wrong:* an edit of a kept-overlap feature that reaches a second joint now refuses.
- **JF-SD5 — a faulted swept profile with no path counts as MEETING every zone (§3.1: "judged on its STORED box").** `sweptWasteMeetsBox`
  returns false on a null path, which would read clear; so a pathless profile (or a judgement that throws) meets (Task 2 ruling), and
  the kept-overlap note lists it at EVERY jointed end (as built, Task 6). A faulted profile WITH a path is judged by its waste, every
  STORED swept profile (never `builtSwept`'s list, which drops faulted ones). *Cost if wrong:* a faulted profile anywhere on a jointed part
  refuses the joint until fixed, and its note can name an end it is not near (its own fault note says it is faulted).
- **JF-SD6 — each zone takes its OWN entry's slab (§3.2: "the intersection" when entries disagree).** Two lapped entries on one part
  disagree only through the `lip` fault; where they do, each zone uses its own entry's slab, and a J strip its lipped entry's
  (`dovetailJointZones`). Each zone has one entry, so this is §3.2's rule per zone (plan Global Constraints). *Cost if wrong:* none found.
- **JF-SD7 — cuts and holes keep their own helpers (§3.1: the ONE predicate "for every feature kind").** `notClear` judges the four new
  kinds; rectangular cuts stay on `dovetailCutRefusal` / the new `fingerCutRefusal` (`clippedRegion`, the run-through exemption) and holes
  on `holesZoneRefusal` (`holeTouchesBox`), as §3.1's table already gave them. Joinery's site probe is a POCKET, so it stays on
  `dovetailCutRefusal` (`intoDovetails`, §7 unchanged); joinery never adds the four kinds. The finger-cut judgement lives in
  `boxJoints.ts` `fingerCutInZone`, over the planner's own exported `meetsRegion` (the final fix wave, item 5: one home, no third
  re-derivation). *Cost if wrong:* a pocket into a finger zone through joinery stays allowed (fu 662).
- **JF-SD8 — kept overlaps have their own oracle (§3.4's definition, §4.2's STOP rule).** The volume clause `vol(both) = vol(joint) +
  vol(feature) − vol(plain)` is inclusion–exclusion and holds only when the two wastes are disjoint: true of every admitted pairing,
  false by construction for a kept overlap. The definition itself (kept wood = the intersection, pointwise) holds: 0 bad points on dense
  41³ grids in all four cases, meshes watertight, edges on the surface. So a kept overlap is checked by a point grid AIMED at the overlap
  (more than 0 points inside both wastes, 0 bad), watertight, edges on the surface; no additivity (`expectKeptOverlap`; Task 6 ruling;
  the STOP did not trip). The drawings and cut list of a kept overlap were checked in Task 7 (no throw, every drawn segment on the part's
  edges, the cut-list row prints the curve's line and the dovetail's). *Cost if wrong:* a volume error inside a kept overlap that no
  sampled point hits (dense aimed grids make that unlikely).
- **JF-SD9 — the lipped "Properties thickness edit" kept overlap is unreachable (the plan's Task 6).** A lap and a profile depth are both
  absolute, so no thickness edit brings a show-face profile past the slab; kept-overlap cases C and D (a show-face profile deeper than
  the lap) are hand-built. *Cost if wrong:* none.
- **JF-SD10 — §5's chest was built UNEVEN (front and back raised 2" above the floor).** Standing on the floor, an even chest's front and
  back are held by the floor, which proves nothing about the joint; raised 2" (the sides keep `plainMin` 2) they are held only through
  the dovetails' inscribed boxes or the fingers, which is what §5 asks to prove (both kinds; the floor contacts only at the feet, none
  under the arch). The even chest checked clean in a scratch run only (not committed). *Cost if wrong:* none known; the uneven chest
  exercises more (margins, arch and joint together).
- **JF-SD11 — §4.3's latent-gap probe was GREEN for the stray rabbet, and RED for an own-cut edit.** On `e2f64bdf`, a partial rabbet
  across a fingered end was accepted and did NOT break recognition (it does not span the thickness); an `updateCut` of one of the set's
  OWN cuts (depth 0.5 → 0.4) was accepted and DID break recognition (that end's set gone). The protection was built either way, as §4.3
  says; the own-cut edit stays exempt, as §4.3 says (fu 658). *Cost if wrong:* an own-cut edit can still silently unjoin a box-jointed
  end.
- **JF-SD12 — module homes (§12).** The predicate is `jointClear.ts` (`notClear`, `effectiveZone`, `slabOn`; imports no zone home); the
  zone providers `dovetailJointZones` (`dovetails.ts`) and `fingerJointZones` (`boxJoints.ts`, the set's WHOLE J, its `span` dropped, no
  slab); the kept-overlap note `jointOverlap.ts` (its own leaf: in `jointClear.ts` it would make a value cycle; Task 6 ruling); the
  feature words `CLEAR_WORDS` in `cornerText.ts` (a leaf, so the text modules' tables load with no cycle; Task 3). The box-joint note
  sits in Properties' Cuts section (`BoxJointOverlapNotes`): a box joint is cuts and has no single-part section. *Cost if wrong:* none.

- **JF-SD13 — §4.4's order tests: every admitted pairing, and the planner bug they found (fu 663, closed by the final fix wave).** §4.4
  requires feature-then-joint and joint-then-feature to give the same document, or both refuse naming the same part, "for each admitted
  pairing in §1.1 and each kind". Built in Task 4 for half-blind and through dovetails; the fix wave added (`featuredJoints.store.test.ts`)
  a LIPPED front (Ends and top: the show-face thumbnail; its inside-face control refusing both ways; a top-edge arch the J move rebases;
  a top-edge cove 1e-6 inside and outside the J strip's slab) and BOX JOINTS (a centred arch clear of both finger zones, an end miter and
  solid edging at the free end, an arch 1e-6 inside and outside the zone at a growing end, the in-zone control, edging and a profile on
  the max END's edge of a Front jointed at both ends, an uneven Pass 2 corner's plain-margin curve refusing both ways). Every refusal
  compares the exact sentences (`…FeatureInTheWay` against `…MoveClear`). Mutated: the planner's J-strip slab → null (red), the finger
  zones dropped from the store's `jointZones` (red). A CURVE 1e-6 inside a J strip is unreachable feature-first (the strip is the J
  move's new wood, and `resizeEnd`'s rebase keeps a curve's world place), so that boundary is pinned with a cove, which follows its
  edge. **The tests found a planner bug, fixed:** `planCorners` judged `notClear` on the clone it moves in place, and the views
  `notClear` reads (`geometryBoard`) are memoised per part object, so step 4b, and a part's SECOND end in step 4, read the part as it was
  before that move: a cove deeper than the lap on a lipped top edge, or a profile on a both-ends Front's max end edge, planned while the
  joint-first add refused. Each judgement now gets a fresh object (`{ ...clone }`). *Cost if wrong:* none known; a judgement on a fresh
  object rebuilds its view (a planner call, never per frame).
- **JF-SD14 — Add presets on a corner-jointed part take the free end (the final review's item 2; the controller's ruling (a)).** The
  Angles, Curves and Profiles Add presets on a corner-jointed part: the default placement when the store would take it, else its MIRROR
  along a jointed dim (flag flips, inv 44: Miter at the other end, Rounded corner at the other end's corner, a Taper from the other end;
  for Profiles the first fitting preset edge the store would take), judged by the store's own decider (`jointOverlap.ts` `addedJointHit`,
  moved out of `store.ts`, which words it; `clearPlacement`); none clear, the default, which the store refuses as before. A plain part's
  presets are byte for byte as before (no joint zone: the default, untouched). Banding is unchanged: its side sets (all edges, long edges,
  ends) are their own mirrors, so a refusal there stands. Pinned in `panels/jointedPresets.test.tsx` (a side dovetailed at length max: Miter at
  length min; box-jointed at min: the rounded corner at the max end; at max: the default corner; jointed at both ends: refused; plain:
  the default; Roundover on the free end's edge), mutated (`clearPlacement` returning the default: three red). *Cost if wrong:* a preset
  lands at the other end without a word (the row says where it is); a user who wanted the default sees the refusal only by moving it there.

**Ruling lines from the build ledger, each with its cost if wrong**
- **JF-R1 (Task 1):** case 6 MAY build its joint-only part with the box-joint planner when no hand-cut fixture exists (the oracle
  compares compositions of one joint, not a bound the planner produces, inv 23). Moot as built: `notchCuts(fingerLayout(5, 1))`, hand
  cut. *Cost:* a planner bug in fingers would have been invisible to case 6 (box joints' own tests pin it).
- **JF-R2 (Task 1):** the oracle's mutation is keyed on ANY feature (profiles, curves or angle cuts), not profiles only; the plan's
  wording could not reach cases 4 and 5. *Cost:* none (a stronger mutation).
- **JF-R3 (Task 1):** case 8 mirrors an UPRIGHT case 3 (`mirrorPart` on a flat part mirrors along length, the tails' own dim). *Cost:*
  J-mirror coverage on upright parts only.
- **JF-R4 (Task 1):** case 7 (turn 90) is part-local identical to case 1; the turned slab's face is owned by Tasks 3 and 4 (Review Focus
  1). *Cost:* a turned-slab bug caught later rather than there.
- **JF-R5 (Task 1):** case 2's feature is a VALID thumbnail, 3/8 × 3/16, strictly inside the 1/4 slab; the plan's `loop('p1', 3/16,
  'thumbnail')` is depth 0.25 ≥ size (dropped on load) and sits on the closed slab boundary. *Cost:* none (the plan's literal was a
  defect).
- **JF-R6 (Task 2):** the open-boundary test uses a cove: a roundover 1e-6 past the slab has waste ~1.7e-12 wide, under the 1e-9
  threshold. *Cost:* none. (The pathless-profile ruling is JF-SD5.)
- **JF-R7 (Task 3):** rotation 270 was added to the turned-front tests: at rotation 90 the show face stays on the same part-local face,
  so a hard-coded face would pass. *Cost:* none. (The tape ruling is JF-SD2.)
- **JF-R8 (Task 4):** a refused typed field keeps its text and focus (DimensionField's existing rule, holes chunk 1's R7), so the panel
  tests assert the stored value after Escape, not after blur. *Cost:* a user presses Escape to see the stored value after a refusal, as for
  every other refused field. (The zone-keyed rule is JF-SD4.)
- **JF-R9 (Task 6):** `jointOverlap.ts`, the kept-overlap cases' hand building, the re-plan refusal and the kept-overlap oracle: JF-SD12,
  JF-SD9, JF-SD3 and JF-SD8. The STOP check's "drawings and the cut list" on a kept overlap were carried into Task 7 rather than reopening
  Task 6. *Cost:* none.
- **JF-R10 (Task 6):** the note's lines are deduped on kind | id | dim | end (a lipped entry's J strip is named by that entry's dim and
  end); two different features of one kind at one end still print two identical lines (copy review, fu 659). *Cost:* a repeated line.
- **The plan's Global Constraints, as built:** no schema change (`CURRENT_VERSION` 35, no new field); every existing test passes
  unchanged except the ones whose assertions WERE the old refusals (`dovetailRemoveFirst` on the four kinds in
  `store.dovetailCorners.test.ts` and `Dovetails.test.tsx`, the plain-stock sentence for the four kinds in `dovetailPlan.test.ts` and
  `boxJoints.test.ts`, `dovetailMoveClear`'s old words; and `dovetailLine.test.ts`' copy-table probe, whose `'curve'` is no longer a
  `DovetailFeature`, now `'lean'`); leans, round tenons and a box joint with a dovetail stay refused, wording
  unchanged; every refusal before `edit()`, no undo entry.
- **No bump, confirmed (§8):** a project with case 2 (lipped front, show-face thumbnail) and case 3 (tails, arch and stopped swept
  roundover) loads, saves, loads and saves in the 35 build at `74269856` byte for byte (1710 bytes), equal to this branch's own
  migrated output, and its bodies have the same volumes there (68.4358… and 96.6539… in³): §8's "wrong picture" does not arise, since no
  geometry code changed (JF-SD1). Rolling back costs only behaviour, never data (`docs/versioning.md`): the refusals return, and
  box-jointed ends lose their protection.
