# Biscuits on butt, edge and T joints (fu 832) — design

Date: 2026-11-06. Follows the biscuits round (fu 769, `docs/superpowers/specs/2026-11-05-sloyd-biscuits-design.md`, deployed
`13a4f3fd`, schema 42, and copy review fu 831, `e955dd19`). Read that spec and its *Amended (build)* block (BI-R1–R17) first: this
round reuses its slot shape, its lens, its joint, its count and its planner steps, and changes none of them.

The user asked to skip the brainstorming questions (2026-11-06). Every choice below not quoted from the user is my call, marked
**C-n** in §12 with what it costs if wrong.

## 1. What and why

Biscuits go on a miter today. A woodworker uses them at least as often on square joints:

- **A carcase**: a side's square end on the underside of a top or the top of a bottom. A fixed shelf's end on a side's broad face
  (a T).
- **A glued-up top**: board edge to board edge, for alignment while clamping.
- **A face frame**: a rail's end on a stile's edge. Also the frame's back face on the carcase's front edges.

Each needs a slot on a SQUARE END, an EDGE or a BROAD FACE. A miter slot cannot say that. Its `end` names "that end's ONE end
miter", its face frame (`slotFace`) exists only on a usable miter, and its (u, v) are that miter's frame (§3, C1). So this round adds
a new stored feature, a **face biscuit slot**, placed on any of a part's six stock faces like a mortise. It also adds a planner,
**Biscuit the joints**, beside Biscuit the miters. The slot's shape (the lens), the joint's rule, the count and the planner's steps
are the miter round's, generalised over a face frame and not copied.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) **A face biscuit slot**: `Board.biscuitSlots?: BiscuitSlot[]` (schema 43), a lens-shaped slot on one stock face, hole-like,
  never in the bodies (inv 48).
- (G2) **The joint**: two fault-free face biscuit slots of ONE size on two parts, whose mouths coincide on two opposed faces in
  contact. It holds either part toward the floor (inv 39 (d)). One biscuit is a joint.
- (G3) **Biscuit the joints**: on the multi-selection panel. One action finds every square butt contact between selected parts
  (§8.1), cuts N matching slot pairs across each, makes sure the project has a marked hardware type for each size used, and makes
  ONE undo entry. Every refusal comes before `edit()`.
- (G4) **Counted**: face biscuit pairs count toward the same marked type per size as miter biscuits, through `hardwareTotals`
  (inv 55). One biscuit per joined pair, never stored.
- (G5) **Identity**: a project with no face biscuit slot is byte for byte as before in every reader. It has no `biscuitSlots` key:
  never `[]`, never `undefined`. A miter biscuit slot is read, drawn, judged and counted byte for byte as before.

**Non-goals** (follow-ups, §11)
- End-to-end butts (lengthening) and broad face to broad face (lamination). The planner does not offer them (§8.1).
- Face frames with rails under 2 1/2" wide. No size of the three fits (§8.2's table). They wait on FF and H9 (fu 834).
- An off-centre slot that sets a face frame proud of the case (a reveal); doubled slots across thick stock (fu 833); other sizes.
- Editing a face biscuit slot in Properties: rows are read-only with Remove, as miter biscuit slots.
- Biscuit the joints again after a resize (fu 836), joint callouts (fu 837), section and Plans fills, Generate and joinery
  authoring them (fu 839), weight (fu 835).

**Anti-goals**
- A joint granted by proximity (inv 58). Slots that only roughly line up are no joint.
- A face slot paired with a miter slot, or with a face slot of another size.
- A count that double-counts. One biscuit fills two slots.
- A size guessed from a slot's shape. The size is declared on the slot by the action and read back (inv 55).
- Any change to a project with no face biscuit slot (G5), or to how a miter biscuit slot behaves.

## 3. The stored form (schema 43)

```ts
/** A biscuit slot on one of a part's six stock faces (butt biscuits spec §3, schema 43): placed as a mortise is, its numbers as a
 *  stopped miter biscuit slot's. Hole-like (never in the bodies); its floor is the blade's minor circular arc. */
export interface BiscuitSlot {
  id: string;            // inv 33: scope per board (per Shape for a Shape), as miter slots
  face: Dimension;       // the dimension the mouth's face is square to: 'length' an END, 'width' an EDGE, 'thickness' a BROAD face
  from: CutFrom;         // which of that dimension's two faces
  along: Dimension;      // the chord's direction, one of the face's two in-plane dimensions (never `face`)
  alongFrom: CutFrom;    // the side of `along` that `station` is measured from
  station: number;       // to the mouth's near end along `along` (>= 0 on load; the planner writes > 0)
  long: number;          // the chord, the slot's length at the face (> 0)
  acrossFrom: CutFrom;   // the side of the third dimension that `inset` is measured from
  inset: number;         // to the mouth's near side along the third dimension (>= 0 on load)
  short: number;         // the cutter's width, 4 mm (> 0)
  depth: number;         // the deepest point, square to the face, into the wood (> 0)
  biscuit: BiscuitSize;  // the size it takes; REQUIRED (every face slot is a biscuit slot)
}
// Board: `biscuitSlots?: BiscuitSlot[]`, absent when none.
```

**The face frame (`stockFace(b, face, from, along)`, in a new `biscuitSlots.ts`)**: a `SlotFace` (`miterSlots.ts`'s type, unchanged)
whose `u` is the unit axis of `along`, `v` the unit axis of the third dimension, `n` the inward normal (`+` on a `min` face, `−` on
a `max` face), `o` the face's corner at `along` 0 and third 0, and `U`, `V` the part's extents on those dimensions. Every component
is an exact 0 or ±1, so every frame dot product is exact. The mouth is `[a0, a0 + long] × [b0, b0 + short]` in (u, v), where
`a0` is `station` measured from `alongFrom`'s side and `b0` is `inset` measured from `acrossFrom`'s side.

**The lens stays ONE reader (inv 68).** `biscuitLens` is generalised to build from a face frame and the slot's mouth numbers. The
miter entry point becomes a wrapper that passes `slotFace(b, end)` and the stopped run, and it returns the same points bit for bit
(a test compares a recorded fixture's lens). The face entry point passes `stockFace`. The same holds for the hull, the planes,
the void and the lines (`slotHull`, `slotPlanes`, `slotVoid`, `miterSlotLines`' biscuit branch). Each gets one face-frame core
and two thin entry points. The `'judged'` and `'drawn'` kinds keep their meanings and their readers (the biscuits spec §3.1, C5).

### 3.1 Rules on the field

- **Field table** (inv 40): `BISCUIT_SLOT_FIELDS`, every field but `id`, checked by `satisfies`. The cut list groups by it.
- **Canonical form**: through `withBiscuitSlots`, ordered by (`face`, `from`, then the mouth's centre along `along` from the
  min side). Fields are written in the declared order, and an empty list removes the key (G5).
- **Mirrors** (inv 44), by flag flips only. Along `d`: `from` flips when `face === d`, `alongFrom` when `along === d`,
  `acrossFrom` when the third dimension is `d`. The `lower…` inverse is exact. Tested on `chiralPart` and kin, never a symmetric
  fixture.
- **Links** (inv 45): `biscuitSlots` is SHARED. It joins `LINK_FIELDS`, and inv 45's list of shared feature lists (an empty list
  is a removal, never stored). A shape-mate's patch never carries it.
- **Ids** (inv 33): scope per board (per Shape for a Shape), as miter slots. A `/` re-mints, and the first keeps its id.
- **Load** (`validateBiscuitSlots`): DROP a malformed entry: a missing or non-finite number, `along === face`, an unknown
  `face`, `from`, `along` or `size`, or an extra `through` or `material` (a face slot has neither). KEEP a well-formed one whose
  numbers do not take its biscuit, faulted `size`.
- **Every copy and compare site** carries the list (`copy…`, `…Values`, `same…`, the planner's `agree`). Each gets an explicit
  test, because a missed copy fails silently.

### 3.2 Faults (`biscuitSlotFaults`, the ONE decider for a face slot)

The stopped miter biscuit slot's rules, in its order, over `stockFace` and the JUDGED lens. Every vertex is a FLOOR vertex
(BI-R5), and no exemption is reachable:
- `size`: the miter biscuit slot's `size` clauses exactly (positive finite numbers; the biscuit fits, `long ≥ L`,
  `depth ≥ W/2`, `short ≥ T`; the arc is minor, `depth < long/2`).
- `off-face`: the mouth inside the face's rectangle `[0, U] × [0, V]`.
- `breaks-out`: every judged-lens vertex inside the stock box and on no angle cut's removed side. A plain face has no own miter,
  so nothing is exempted. A slot whose mouth lies on wood an angle cut removed (a chamfer, a taper, an end cut over the face)
  breaks out there.
- `meets`: the miter slot's `meets` terms (zones, features, bands, other holes, slots, kerfs and mortises), with the face
  slot's judged hull. Miter slots and face slots on one part are each other's features, both ways.

**No existing rule is widened** (inv 68's PROHIBITIONs hold as written). In the code, two decider loops read slots: the miter slot
decider's own `meets` and the kerf decider (`miterKeyFaults`). Each also walks `biscuitSlots`. What protects a slot from a LATER
edit is the store's `slotRefusal` (`store.ts`, about 25 edit sites, gated on `hasMiterSlots(after)`). It re-runs every face
slot's decider too, gated on either list, and refuses an edit that ADDS a face-slot fault (builder check Q3). Face and miter slots
share ONE id scope per part, so the decider's self-exclusion by id never skips another slot.

## 4. What a schema-42 build does with it (the harm that sets the bump)

`validateBoard` at 42 builds a part from known keys, so it DROPS `biscuitSlots`. The project loads with no face slots and no
warning, and the next autosave erases them. The marked type's count falls to the miter pairs alone, so Buying under-buys. And
since BI-R17 protects a marked type only while slots of its size are stored, the type becomes deletable. That is silent loss.
**Bump to 43**: a 42 build refuses the project, and rolling back to `e955dd19` refuses every project saved at 43 (export first).
The v42→v43 step adds nothing: absent means none.

## 5. Geometry and drawing (invs 16, 47, 48, 51)

As a miter biscuit slot (the biscuits spec §5), over the face frame:
- **Hole-like**: the bodies, contact, overlap and footprint are untouched.
- **Lines**: the mouth's rectangle, and the drawn arc on each of the two v-walls. No lines across the floor. A faulted slot's lines
  are clipped to the stock. Drawings take them through `holeDrawingSegments`.
- **Sections**: `sectionCaps` subtract the drawn lens. **Snaps**: the mouth's corners. **X-ray**: the slot's lines.
- **Plans**: the existing `Biscuit slot` key row, gated on any biscuit slot of either kind.
- Exploded and X-ray read the same lines. A face-slot-free drawing is byte for byte unchanged (`drawingIdentity`).

## 6. The joint and the recogniser (`splines.ts` `biscuitJoints`, still THE recogniser)

`biscuitJoints(flat)` keeps its miter pairs as they are, in the same order. It then appends **face pairs**: two face slots on two
different parts, both fault-free, with the SAME `biscuit`, opposed world normals, and mouths whose four world corners coincide
both ways within `TOUCH` (the miter matcher's `covered`). It uses the same first-match-wins order, and each slot is used once.
A pair never mixes a miter slot and a face slot. `BiscuitJoint`'s pair entries gain `kind: 'miter' | 'face'`, and their slots
are typed by it. Every caller of `biscuitJoints` is walked, and one that reads `sa` as a miter slot narrows on `kind`.

- **Gated** (G5): with no `biscuitSlots` on any part, the face pass builds nothing, and the result is the same array as before.
- **Support** (inv 39 (d)): `partners` reads every pair, both kinds, toward the floor only. Inv 38's "holes are ignored" names
  face biscuit slots beside miter slots.
- **Weight**: unchanged (inv 63; the biscuits spec C7). No slot wood comes off and no biscuit is added.

## 7. Counting (inv 55)

- `hardwareTotals`' `Biscuit joints` line for a marked type counts that size's pairs of BOTH kinds. One line per type, as now
  (C10 there).
- `hardwareUsedBy` (BI-R17) counts a use while any biscuit slot of the size is stored, a miter biscuit slot or a face slot,
  joined or not, on a project part, a definition's part or a Shape.
- The gate is unchanged: no marked type, no matcher run.
- Inv 55's biscuit clause is widened to "the pairs of its size in `biscuitJoints`, miter and face". Its PROHIBITION stands
  verbatim.

## 8. Biscuit the joints

### 8.1 The joints

Over the flat document, among the selected parts (both parts of a joint selected), from `designCheck.ts` `faceContacts` (whole
stock boxes, axis-aligned since every part is turned by quarter turns; inv 44). Each contact touches face `da` of part A and face
`db` of part B, read through `axisDimensions`. The faces are classed:

| A's face ↔ B's face | Example | Offered |
|---|---|---|
| end ↔ broad face | carcase side to top or bottom; a fixed shelf (T) | yes, when A's WHOLE end lies in the contact |
| end ↔ edge | face-frame rail to stile | yes, A's whole end in the contact |
| edge ↔ edge | glued-up top | yes, over the overlap |
| edge ↔ broad face | face frame onto the carcase's front edges | yes, over the overlap, unless the broad-face part is 1/2" or thinner (`THIN_PANEL`, the joinery's back-and-bottom rule; the user, 2026-11-06): a back is never biscuited unasked |
| end ↔ end | lengthening | no (non-goal) |
| broad face ↔ broad face | lamination | no (non-goal) |

A contact that is not offered is skipped silently. Most selections hold some, such as a back panel lying on a shelf. The section
shows when at least one joint is offered, with `N butt joints` (draft).

**The conditions** (one sentence each, the miter planner's style, words in `biscuitText.ts`; which skip and which refuse: below):
- a leaning part in an offered contact (its box is not where its wood is);
- a contact face that is already shaped at the contact: an angle cut, curve or profile whose removed region meets the contact
  rectangle on that face (an end cut on A's end, a chamfer or taper across the contact). **Every refusal in this list reads the
  CONTACT RECTANGLE on each face, never the whole face** (C8). A mitered side's broad face still takes a fixed shelf's T, and a
  mortise elsewhere on a top's underside refuses nothing. The decider is the backstop for anything nearer. A **band** strip is not
  a refusal: it is a stop (§8.2);
- a contact already joined: either part has a slot, kerf, entering bore, mortise, rect or round tenon, dovetail or box-joint cut at
  that face (draft: `<A>'s <face> is already joined`), or a biscuit slot inside the contact rectangle (draft: `already biscuited;
  remove its biscuit slots first`);
- the link, definition and mirror rules of the miter planner (`finishSlotPlan`, `oneTargetPerGroup`, `outsideDefinition`,
  `linkSplit`), unchanged.

**Skipped and named, never refused** (the user, 2026-11-06, §13 Q1). A joint that takes no size, is already biscuited, or meets any
per-joint condition above is SKIPPED (C11). The action biscuits every joint that fits, and its note names each skipped joint
with its reason, one sentence each (draft: `Skipped Top rail – Left stile: too narrow for a #0 biscuit.`). Only the WHOLE-ACTION
conditions refuse before `edit()`: a leaning part, and the link, definition and mirror rules. When every offered joint is
skipped, the action changes nothing and the note names them all. The section's count names offered joints, and the skips are
known only after planning, so the count does not promise them.

### 8.2 The numbers (closed form, never a search over the decider)

Per joint, the contact's rectangle has a long side (the RUN, the chord's direction) and a short side (the ACROSS). A square contact
takes the lower world axis.

- **Across**: `short` = 4 mm, centred EXACTLY on the contact's short side, with no slide and no rounding (C4). Both faces are flat
  and parallel, so the across place does not change what fits. The short side must hold `short` plus a wall (1/16", 2 mm) each
  side.
- **Depth**: the size's depth from the biscuits spec §1, into each part along its own normal. Each part's extent along that normal
  must be at least `depth + wall`.
- **Stops**: the miter planner's Auto stops at each run end: the allowance (1/8", 3 mm) plus `stopNeed` over the judged lens, and
  `cutStops` for rectangular cut regions, rounded UP to the grid. These are generalised to a face-frame side (`stopNeed` reads the
  side's planes; a plain face exempts no miter). **Band strips are stops too** (C9): each strip region (`bandRegions`, the joinery
  watch's rule) that the run box touches is fed to `regionNeed` as a rectangular cut region is. On solid-edged plywood the slots
  stop short of the edging instead of faulting `meets`. A band-free part's stops are as computed without the rule.
- **Size**: Auto (default) or `#0`, `#10`, `#20`. Auto picks the largest that fits EACH joint, per joint (C3; it differs from
  BI-R10). A typed size applies to every joint, and a joint it does not fit is skipped and named.
- **Count**: Auto (default) or 1 to 24. Auto is `round(run / spacing)`, at least 1 and at most 24. End joints (end ↔ broad face,
  end ↔ edge) are spaced about 6" (150 mm); edge joints (edge ↔ edge, edge ↔ broad face) about 8" (200 mm) (C5). The count is then
  reduced while the PLANNED gap `run/N − long` is under 1/4" (6 mm) (BI-R11). A joint a typed count does not fit is skipped and named.
- **Spacing**: even, as the miter planner's. Biscuit `i` of `N` is centred at `stop0 + run·(2i + 1)/(2N)`. Its station is rounded
  to the nearest grid step in part A's stored frame, and B's slot is written from the same world mouth (`worldSlot0`'s rule), so
  the mouths coincide bit for bit.

**What fits** (computed from `biscuitSpec`, a 1/8" allowance and a 1/16" wall; the builder MEASURES these through the real code
and records them in the plan, and §14's expectations follow the measurement):

| Size | Chord | Least run (imperial) | Least receiving extent (depth + 1/16") |
|---|---|---|---|
| #0  | 2.136" (54.3 mm) | 2.386": a 2 1/2" face fits | 0.378": 3/8" stock takes nothing (0.375") |
| #10 | 2.362" (60.0 mm) | 2.612": 2 5/8" | 0.456": 1/2" stock takes up to #10 |
| #20 | 2.586" (65.7 mm) | 2.836": 2 7/8" | 0.547": 3/4" stock takes #20 |

Two plain consequences:
- **Face frames.** A 1 1/2" to 2 1/4" rail takes no biscuit, end ↔ edge: its end is shorter than a #0's least run. Common face
  frames therefore refuse until FF or H9 arrive (fu 834). A 2 1/2" rail takes a #0, and a 3" rail a #20.
- **Thin panels.** A 1/4" back or a 3/8" panel takes nothing. A 1/2" panel takes up to #10.

### 8.3 The plan (`buttBiscuitPlan(doc, ids, fields)`, pure, in `biscuits.ts`) and the action

The miter planner's steps, factored and not copied:
- the stored form per side;
- every slot confirmed by its decider (`biscuitSlotFaults`), with any planned fault refusing, named by kind in decider order;
- one storage target per group, the definition rule and the link post-condition;
- the recogniser ASSERTION: every planned joint is a face pair in `biscuitJoints`, one pair per slot, or the planner throws;
- the marked hardware type per size used, created once in the SAME `edit()` if missing (`#<size> biscuits`, pack 100, no price,
  through `uniqueName`; BI-R12);
- ONE undo entry, and exploded is a silent no-op.

The success note is `Biscuited N joints` (draft), with the sizes named when Auto used more than one, followed by the skipped
joints (§8.1). All strings go in
`biscuitText.ts` for a copy review after the build.

**Both ways**: Biscuit the miters, Spline, Key and Dowel the miters are unaffected (a mitered end has no square contact). Biscuit
the joints never touches a mitered end, because §8.1 refuses an end with an end cut.

### 8.4 Properties

A `Biscuit slots` list for the selected part, read-only, one row per face slot, with Remove (draft: `#20 biscuit slot in the
length min end, 3" from the width min side`). A row names its face and the slot centre's place along it, and its across place
when it is not centred on the face (BI-R16's rule, measured to the centre, fu 831).

## 9. Every other reader

| Reader | Rule |
|---|---|
| Cut list, part lines | one line per group: `N #<size> biscuit slots in the <end / edge / face>` with the centre's place (draft, BI-R16's form). Grouped by `BISCUIT_SLOT_FIELDS` exactly (inv 18) |
| Cut list Hardware, Buying, Plans Hardware table | through `hardwareTotals` (§7) |
| Part diagram | the HTML note under the figure names the face slots (inv 19) |
| Joinery, Repair, a joined Refine (inv 41) | refuse a part with face slots, in `joineryRefusal`, with biscuit words |
| Refine (inv 56) | kept whole (`keptWhole` reads `biscuitSlots`), with the kept-list words in `leanKeep.ts` |
| Stretch (inv 64) | as a slotted part: a part wholly on one side moves with its slots; a spanning part with face slots refuses whole |
| Resizes, Level the ends, angle edits, other features added | slots keep their numbers; a caused fault is KEPT and noted (`addedBiscuitSlotFaults` refuses only an ADDED one at authoring) |
| Box joints, dovetails (inv 61, 62) | `dovetails.ts` and `boxJoints.ts` refuse a part with ANY miter slot (C15 there: an end move leaves them behind). A face slot refuses only when it would be left behind or cut: it lies on the jointed end's face, or its `along` is `length` measured from that end (C10). A carcase side biscuited on its broad face can still be dovetailed |
| Tenons, mortises, holes added later | `slotRefusal` re-runs the face slot's decider (§3.2) |
| Design checks | a faulted face slot reports as `slot-fault`, naming a biscuit slot |
| Section, drawings, X-ray, snaps, Plans key | §5 |
| Weight | unchanged (§6) |
| Generate | unchanged; its schema stays byte-identical (fu 322) |

## 10. The site walk

Every site that names `miterSlots`, `slotPrism`, `slotHull`, `slotPlanes`, `slotVoid`, `isBiscuitSlot` or `biscuitJoints`
(`grep -rln` over `src`; about 40 files) is walked, and the plan records each decision:
- it reads a miter slot only and stays;
- it must also walk `biscuitSlots`;
- it copies or compares a part's feature lists, so it carries the new one;
- it pairs or counts biscuits, so it reads both kinds.

Inv 45's shared list, inv 33's id scopes, `LINK_FIELDS`, the mirror and lower helpers, `pruneMaterials` (no material, nothing to
carry) and every "byte for byte" identity test are named sites.

**Invariants**: a new **inv 70** (full in `docs/invariants.md`, condensed in CLAUDE.md, every PROHIBITION verbatim in both). Draft:
*A face biscuit slot is a STORED feature on one stock face; `biscuitSlots.ts` is its ONE home (`stockFace` the ONE face frame,
`biscuitSlotFaults` the ONE decider, CONSERVATIVE, every judged vertex a floor vertex); `biscuitLens` stays the ONE lens reader
for both kinds; `biscuitJoints` THE recogniser; `buttBiscuitPlan` the ONE planner. Face-slot-free is byte for byte as before (no
key, never `[]` or `undefined`). **PROHIBITION: never pair a face slot with a miter slot or with a slot of another size, and never
widen a fault rule to let a face slot pass.*** Inv 55 and inv 39 (d) widen as in §6–7. Inv 68 is unchanged except that its lens
sentence names the shared core.

## 11. Follow-ups to file with this round

Face-frame sizes FF and H9 (widen fu 834; name the 2 1/2" floor); end-to-end biscuits; an offset slot for a reveal; doubled face
slots on thick stock (widen fu 833); Biscuit the joints again (widen fu 836); joint callouts (widen 837); Generate and joinery
(widen 839); a contact that is partly cut away (record-only until seen); the copy review of this round's strings.

## 12. My calls, and what each costs if wrong

- **C1, a new feature, not a flag on `MiterSlot`.** By KM C1's test (reuse only when every field keeps its meaning), `end`,
  `slotFace` and (u, v) all change meaning off a miter. A miter slot on a square end would also load into a 42 build as a slot
  faulted `no-miter` and be saved that way. *Cost if wrong:* a second home for biscuit slots. The shared lens core and the one
  recogniser keep the two from drifting.
- **C2, the numbers are stored** (`long`, `short`, `depth`), as on a miter biscuit slot, not derived from the size. This is parity,
  so the `size` fault and the lens read the same fields for both kinds, and a later blade (fu 834) needs no new fields. *Cost if
  wrong:* a few redundant numbers on load.
- **C3, Auto size per joint.** BI-R10 took one size per action on miters, where a selection is one frame or box. A butt selection is
  often a whole carcase: a 3/4" side to top takes #20 while a 1/2" divider takes #10. *Cost if wrong:* one action writes mixed
  sizes; the user types a size to force one.
- **C4, centred across, exact.** A plate joiner registers on the face's centre or a fence. On flat parallel faces centring always
  fits, so there is no slide and no fence setting (BI-R9/R13 do not arise). *Cost if wrong:* a face frame set proud wants an
  offset (a follow-up).
- **C5, spacing about 6" on end joints and 8" on edge joints, at most 24.** This is common shop guidance, unsourced here; the user
  types over it. *Cost if wrong:* more or fewer biscuits than the user's habit.
- **C6, offered faces as §8.1's table.** End-to-end and face-to-face are left out (weak or not a biscuit joint). *Cost if wrong:*
  a missing class later; nothing stored changes.
- **C7, schema 43** (§4).
- **C8, the refusals read the contact rectangle, not the whole face** (builder check Q2). *Cost if wrong:* a feature just outside
  the contact is caught by the decider and refused there, with the fault's words instead of §8.1's.
- **C9, band strips are stops** (builder check Q2), a new stop rule beside `cutStops` over the same `regionNeed`. In the shop a
  biscuit can cross an edging's glue line, but the model is the finished size and `bandsMeet` would fault it. Stopping short is
  the conservative reading. *Cost if wrong:* the end biscuits sit about 1/8" further from a banded edge than they could.
- **C11, every per-joint condition skips, not only no-fit and already-biscuited.** The user ruled those two. I extended it to
  a shaped or joined contact for the same reason: a whole-carcase selection should not stop on one part. *Cost if wrong:* a
  joint the user meant to fix first is passed over, though the note names it.
- **C10, dovetails and box joints refuse a face slot only on or measured from the moved end** (builder check Q3). Carrying the
  miter rule over wholesale would block dovetailing any carcase side with biscuited shelves. *Cost if wrong:* a narrower rule to
  test; a slot it misses is still judged by `slotRefusal`.

## 13. Questions for the user

(Asked 2026-11-06 after the builder check; the user's answers are recorded.)

- **Q1.** When a selected contact takes no size, or is already biscuited: refuse the whole action (the miter precedent) or skip it
  and name it in the success note? And which edge ↔ broad-face contacts are offered? A back panel against a case's back edges is
  the same geometry as a face frame on the front edges.
  **Answered (the user, 2026-11-06):** "Skip them, name them": every joint that fits is biscuited and each skipped one is named in
  the note (§8.1). "Not thin panels": an edge ↔ broad-face contact whose broad-face part is 1/2" or thinner is not offered.

## 14. Verification

- **Unit (TDD)**: `stockFace` on each of six faces, turned and mirrored (`chiralPart`). The lens core: the miter wrapper bit for
  bit against a recorded fixture, and the face lens through the chord's ends and the depth point. `biscuitSlotFaults`, each
  clause mutated. Load: each malformed shape dropped, a misfit kept and faulted. Mirrors with exact inverses. Links, ids and every
  copy site. `biscuitJoints`: miter pairs unchanged, face pairs found, never mixed, a size mismatch refused, mirrored and across
  assemblies. Support. `hardwareTotals` (both kinds summed, copies and hidden parts counted, no marked type identical) and
  `hardwareUsedBy` (a face slot protects its type). `buttBiscuitPlan`:
  - §8.2's table MEASURED first;
  - a carcase (3/4" side to top, a 1/2" divider);
  - a 30" glued-up top of three boards;
  - a 3" face-frame rail and a 2" one (refused);
  - a back panel skipped;
  - each refusal before `edit()`;
  - the type made once and reused;
  - one undo entry, the assertion and the link post-condition.

  Also: G5 identity across every reader, and the 42 → 43 step and the refusal of 44. Mutate every test that guards an ordering, a
  refusal or a pairing.
- **Browser** (the user's Chrome on the dev server, `localhost:5199`): a carcase biscuited Auto, a glued-up top, and a 3" face frame.
  Check the slot arcs in X-ray, a section through a slot and explode; the cut list's part lines and Hardware row; Buying; the Plans
  key and Hardware table; and that one undo removes the slots and the new type. The by-eye items go to the user.
- **Build and suite**: `npm run build`, the full suite, perf guards quiet.
