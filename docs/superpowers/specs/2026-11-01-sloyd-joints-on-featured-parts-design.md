# Joints on featured parts — design (fu 486, fu 498)

**Date:** 2026-11-01. **Status:** APPROVED by the user 2026-11-01 ("Approved, write the plan"). Plan: `docs/superpowers/plans/2026-11-01-sloyd-joints-on-featured-parts.md` (its plan difference on §3.4 is reported there). **Schema:** none (stays 35; §8).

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
