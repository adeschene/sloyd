# Sloyd — Plans sheet callouts naming slot joints (design)

Date: 2026-11-13. Follow-ups 778 (the `Spline` tag), 807 (keys), 837 (miter biscuits), 853 (face biscuits) and 865 (doubled
biscuits): one gap, one round. Extends the joint callouts round (`2026-10-31-sloyd-joint-callouts-design.md`, "the joint callouts
spec") and, through it, the feature callouts round (`2026-10-16-sloyd-feature-callouts-design.md`, "the callouts spec"); every rule
there holds unless this document says otherwise. Status: approved by the user 2026-11-13; MERGED `2c926b46`, DEPLOYED 2026-11-13 as `622d94c1` (`index-DpPY3v-B.js`); browser check 9/9 PASS. Build rulings: the lookup takes a slot/key family (kerf ids are their own scope, inv 33); copies agree on the slot SET (order-insensitive); doubled rows read `… each` (the user, after the browser check).

The user chose this round from the residue (2026-11-13) and skipped the brainstorm questions ("skip the questions, write the
spec"): every decision below is **Claude's call** unless quoted from an earlier ruling, and they are listed in §9 for review.

## 1. Purpose

The Plans sheet already letters every miter slot, face biscuit slot and key kerf, one key per STORED slot:

| Stored feature | Kind (`featureKeys.ts`) | Key line today |
|---|---|---|
| Spline slot, stopped | `'slot'` | `Spline slot 2" × 1/8", 1/2" deep` (`miterSlotKeyText`) |
| Spline slot, through | `'slot'` | `Through spline slot 1/8", 1/2" deep` |
| Miter biscuit slot | `'biscuit'` | `Biscuit slot #20` (`biscuitSlotKeyText`) |
| Face biscuit slot | `'biscuit'` | `Biscuit slot #20` (the same line, either kind) |
| Miter key kerf | `'key'` | `Miter key 1/8", 3/8" deep` (`miterKeyKeyText`) |

`drawView` tags each one's segments (`drawing.ts`: `featureTag(b.id, 'biscuit' | 'slot', id)` for miter slots,
`featureTag(b.id, 'biscuit', id)` for face slots, `featureTag(b.id, 'key', id)` for kerfs). So the sheet says *a slot of this size
is here*, but never *what joint this is*. A reader at the bench can't tell a biscuited corner from a slot nobody pairs, how many
biscuits or splines a corner takes, or that a thick joint takes two rows. The round tenons, dovetails and box joints say all of
that (`Through dovetails, 3 tails, 1:8`). This round makes a JOINED slot's key line name its joint the same way.

## 2. Goals, non-goals, anti-goals

**Goals.** Every slot that a recogniser pairs (`splineJoints`, `biscuitJoints`, `keyJoints`: the ONE recognisers, invs 68–70)
is keyed with its joint rather than as a lone slot. That is one key per (part, joint) carrying the joint's name, its key
size, its count and, for biscuits, its rows (§4). The joint's two parts print the same string and so share one letter (callouts
spec §3). Any slot no recogniser pairs keeps today's line, byte for byte.

**Non-goals** (each stays residue):
- **dowelled miters** (inv 66): their bores are hole rows, already keyed as hole rows (the joint callouts spec's argument for
  cam-and-bolt);
- the exploded view's balloons (callouts spec R2) and keys in the viewport;
- drawing the spline, key or biscuit itself on the sheet (fu 796, 805, 838: the fills);
- the spline's or key's MATERIAL in the key line (the cut list's Splines and Keys blocks carry it; §9 C6);
- naming a face joint's kind (butt, edge, T): the recogniser does not report it, and the finder that does (`buttJoints`) is
  a planner input, never a reader of stored slots (§9 C5);
- a joint-level key spanning two parts (joint callouts spec §3: each part keys its own entry; the shared letter joins them).

**Anti-goals** — failures even if the words appear:
- **any change to a drawn line or its tag**: `drawing.ts` is not edited; `drawingIdentity.test` stays green;
- **a changed sheet for a slot-free piece**, **for a piece whose slots are all unjoined**, or **for a faulted slot** (it keeps its
  `— check the cut list` line: a faulted slot never pairs) — each pinned byte for byte (§7);
- **a second recogniser**: no proximity or shape test in `featureKeys.ts` or the lookup. A slot is joined if, and only if, the ONE
  recogniser pairs it;
- **a second home for a joint's words**: each line is built by a helper in its joint's text module (`splineText.ts`,
  `biscuitText.ts`, `keyText.ts`), and `featureKeys.ts` only composes (inv 19);
- **a new way to count rows**: rows come from `rowsKept` (`biscuitRows.ts`), the reader Biscuit again uses (§4.3);
- **a shifted letter elsewhere**: the joint features sit in the list exactly where the slot and kerf features sit today
  (`...joints, ...slots, ...keys, ...bands`), so every other feature's letter order is unchanged;
- **a re-render on every Explode tick**: the new `PlanTrio` prop is stable per document (fu 263).

No schema change: deploying or rolling back costs nothing.

## 3. Which slots are joined — the lookup

`partFeatures` runs per part; the recognisers run over a whole `FlatDocument`. The bridge has the exact shape of
`planRelations` (`mortiseJoints.ts`), the through-tenon lookup already passed to `PlanTrio`:

```ts
planSlotJoints(doc, container): (partId: string, slotId: string) => SlotJointWords | undefined
```

- **Computed once per document** over `worldParts(doc)`, memoised in a `WeakMap<SloydDocument, …>` as `groupRelations` is:
  `splineJoints`, `biscuitJoints` (miter and face pairs) and `keyJoints` on the world parts with `doc.bandTypes`.
- **Mapped back to the STORED slot** through `storedGroup` (the stored part's place, `<container id>/<part id>`, or `shape:<id>` for
  a shaped part, since slots and kerfs are SHARED, inv 45). `storedGroup` is private in `mortiseJoints.ts` today. Move it to one
  shared home, or export it; never copy it.
- **A joint is the recogniser's own entry, split by the slot's place** (builder check 1). In one world copy, a part's slots in a
  joint are the slots of that part in ONE recogniser entry (`SplineJoint`, `BiscuitJoint`, `KeyJoint`: one world partner, one kind),
  further split by the slot's own place: its `end` for a miter slot or kerf, its `(face, from)` for a face slot. That way a
  part meeting the same partner twice still makes two joints. A part mitered at both ends has two joints, so two features, which
  share a letter when their strings agree. **The partner's identity is NOT part of the key.** The partner is never printed, and
  in a shape-linked frame (`linkByRole`: rails one Shape, stiles another) both of a rail's corners meet the same partner group, so
  keying on it would merge them (builder check 1, the false premise of the first draft).
- **Every copy agrees, or no words.** For each stored slot, the lookup takes from each world copy the set of stored slot ids in its
  joint (mapped back through `storedGroup`) and that joint's words (§4). A stored slot gets joint words only when EVERY world copy
  of it is paired, and every copy gives the same slot-id set and the same words. If one copy is unpaired, or copies disagree (an
  assembly copy whose partner is missing, a definition used against differently-built neighbours), the slot falls back to today's
  slot line. This is `groupRelations`' rule; the sheet keys a stored part once, so it must not print a joint that one copy
  doesn't have. Shape-mates pairing with DIFFERENT partners agree as long as their slot sets and words match.
- **Wiring:** `PlansSheet` builds the piece trio's and each assembly trio's lookup with `useMemo([doc])`, beside `pieceRelations`
  and `assemblyRelations`. `PlanTrio` takes it as a new optional prop (`slotJointOf`), and `partFeatures` as a new optional
  argument after `relationOf`. Absent means today's behaviour, which keeps every existing caller and test byte for byte.

Ordering within the lookup follows the recognisers' own (first match wins, each slot used once). This round reads it and never
re-pairs.

## 4. The key lines

The joint callouts spec §4 vocabulary: what the joint is, its key size, its count, no positions, no part roles, no end words,
lengths through the document's units (inv 52), and imperial's straight `"`.

### 4.1 The table

| Joint | Key line | Built from |
|---|---|---|
| Splined miter, stopped | `Splined miter, 2 slots 2" × 1/8", 1/2" deep` · one: `Splined miter, 1 slot 2" × 1/8", 1/2" deep` | the count; the slot words of `miterSlotKeyText` (`stoppedRun(s).long`, `s.short`, `s.depth`) |
| Splined miter, through | `Splined miter, through slot 1/8", 1/2" deep` · more than one (only a hand-built import): `Splined miter, 2 through slots 1/8", 1/2" deep` | `s.short`, `s.depth` (the planner writes one through slot per corner, `splines.ts` `const N = f.through ? 1 : f.count`; no fault rule forbids two) |
| Biscuited miter | `Biscuited miter, 3 #20 biscuits` · one: `Biscuited miter, 1 #20 biscuit` · doubled: `Biscuited miter, 2 rows of 3 #20 biscuits each` (`each`: the user's ruling 2026-11-13, after the browser check) | the count PER ROW, the size label (`biscuitSizeLabel`), rows (§4.3) |
| Face biscuit joint | `Biscuit joint, 3 #20 biscuits` · doubled `Biscuit joint, 2 rows of 3 #20 biscuits each` | as above |
| Keyed miter | `Keyed miter, 3 keys 1/8", 3/8" deep` · one: `Keyed miter, 1 key 1/8", 3/8" deep` | the count; `k.kerf`, `k.depth` |

The biscuit wording is the panels' own (`biscuitedNote`: `2 rows of 3 #20 biscuits each`), so the sheet and the note under Biscuit
the miters read alike. **The new helpers live in the joint's text module**: one per joint family in `splineText.ts`,
`biscuitText.ts` and `keyText.ts`, each beside the existing `…KeyText` it widens.

### 4.2 Counts and agreement

- **The count is the joint's PAIRS**, which equals this part's slots in the joint (each slot pairs once). Both parts print the
  same count. It is also what `Biscuit joints: N` counts in hardware for the biscuits (inv 55), so the two never disagree.
- **A biscuited count is per row**: `2 rows of 3` is 6 pairs. A doubled joint whose rows hold different counts can't be planned
  (DB: one run, one set of stations), but deleting single slots by hand can make one (builder check 2: delete two slots of one
  row of a 2 × 3 joint and `rowsKept` still says 2, 4 / 2 = 2, a false `2 rows of 2`). **Rows words print only when there are
  exactly two distinct across places and each holds the same number of the joint's slots.** In every other case (one place,
  three or more, or unequal rows) the line prints the plain total with no rows words (`Biscuited miter, 4 #20 biscuits`). The
  sheet never prints a rows split that isn't true.
- **One string per joint.** The slots of one part's joint can disagree on size: two biscuit sizes (a hand edit), or spline
  slots of different runs or depths. A joint then splits into one feature per distinct slot description. Each feature takes the
  count of ITS slots, so each line is still true, and two letters show the disagreement (the joint callouts spec's "mixed
  corners" rule: the sheet does not hide one).
- **The two parts of a corner print one string only when their slots agree.** Planners write equal pairs. A hand edit to one
  side (a deeper slot) prints two strings and two letters, which is accepted, as with mixed dovetails.

### 4.3 Rows

Biscuits only (a spline or key joint is one row; doubling those is fu 798, open).

- Rows are read from the joint's slots' ACROSS PLACES on this part: the slot's offset from its across min side. For a
  miter slot, `insetFrom === 'max' ? V − inset − short : inset` with `V` the miter face's across extent (`slotFace(b, end).V`).
  For a face slot, `acrossFrom === 'max' ? V − inset − short : inset` with `V` the part's extent on the slot's own across
  dimension. The distinct places are compared at `rowsKept`'s tolerance (its `TOL`), and the equal-count guard of §4.2 sits on top.
  `rowsKept` stays the ONE rule for "one row or two" (Again's), and the guard only decides whether a rows split may be PRINTED.
- That arithmetic is written inline today, once in `biscuitAgainPlan` and once in `buttAgainPlan` (`biscuits.ts`). This round
  makes it ONE helper, `acrossPlace(inset, insetFrom, short, V)` in `biscuitRows.ts`, with `V` passed in by the caller. Both Again
  planners pass the `V` they compute today (`buttAgainPlan` its joint side's, `biscuits.ts:979`), and the lookup passes the slot's
  own frame's. So the refactor really is no behaviour change (builder check 3), pinned by the existing Again tests. A third
  inline copy is not allowed.
- The rows count is read from ONE part of the joint. It is the same from either side (the planner's symmetric rows; the Again
  comment notes that the count of distinct places doesn't depend on the frame). When the two sides disagree after a hand edit,
  the agreement rule (§3) has each side print its own words.

### 4.4 Faults

A faulted slot never pairs (each recogniser skips it), so it keeps its slot line with `FAULT_SUFFIX`, unchanged. A joint
feature never carries the suffix. All its slots are fault-free because they paired.

## 5. Tags and identity

- **No new tag kinds, and no change to `drawing.ts`.** A joint feature's `tags` are its slots' EXISTING tags, the same
  `featureTag(part, kind, slotId)` strings `drawView` already puts on their segments: `'biscuit'` for a miter or face biscuit slot,
  `'slot'` for a spline slot, `'key'` for a kerf. If a kind doesn't match, the feature has no drawn segment and lands silently in
  `Not shown in these views:`. So the tests assert the tags against `drawView`'s output on a real fixture, never against a
  hand-written string (§7).
- **Key** = the first slot's tag (in the part's stored slot order: `miterSlotsOf`, then `biscuitSlotsOf`, then `miterKeysOf`, the
  order `partFeatures` walks today). It is unique because each slot belongs to at most one feature.
- **Marks.** Multi-tag features already exist (the four-corner curve collapse, a band's curves), and `planKeys` places their
  marks as it does now. A corner's slots on both parts carry one letter, and coincident marks merge (callouts spec §4.4).
- **True direction:** the first slot's, as today (`trueNormal` edge-on to the miter face or the slot's face). All the slots of
  one joint on one part share that face.

## 6. Where things live

| Concern | Home |
|---|---|
| the lookup (`planSlotJoints`, `SlotJointWords`, the per-document memo) | a new `document/slotJointKeys.ts` (imports the three recognisers, `worldParts`, `storedGroup`, `rowsKept`); no `→ units` edge (it produces no text) |
| `storedGroup` | moved out of `mortiseJoints.ts` to one shared home both lookups import (the builder picks it) |
| across places | `biscuitRows.ts` (§4.3) |
| the words | `splineText.ts`, `biscuitText.ts`, `keyText.ts` (§4.1) |
| grouping a part's joined slots into features | `featureKeys.ts` `partFeatures` (its slot and key block) |
| wiring | `PlansSheet.tsx` (the memo), `PlanFigure.tsx` (`PlanTrio`'s prop, into its `features` memo deps) |

`docs/module-map.md` gains the new file and the moved helper. Inv 68's, 69's and 70's condensed text needs no change: the
recognisers stay THE recognisers, and this round is one more reader of them.

## 7. Tests (mutate each, per the working agreement)

- **Byte for byte**, each against the current output captured before the change: a slot-free sheet; a sheet whose slots are
  all unjoined (an unpaired spline slot, a lone biscuit slot, a lone kerf); a faulted slot. Mutation: drop the "absent lookup"
  guard, or let a faulted slot through, and each fails.
- **Each joint's line, both parts, one letter:** a mitered frame splined, biscuited and keyed, and a face-frame butt joint,
  each with the real planner output (`splinePlan`, `biscuitPlan`, `keyPlan`, `buttBiscuitPlan`), not hand-built slots.
- **Tags meet drawn segments:** for each joint kind, every tag of the joint feature appears on a segment of `drawView`'s output for
  that part (mutation: tag a miter biscuit slot `'slot'`, and the test fails).
- **Doubled:** a 1 1/2" miter and a 1 3/4" butt glue-up at Rows 2 print `2 rows of N`; Rows 1 prints none.
- **Unequal rows** print the plain total: a hand-deleted slot on a doubled joint (5), and two deleted from one row of a 2 × 3
  joint (4; mutation: drop the equal-count guard, and it prints `2 rows of 2`).
- **A shape-linked frame** (`linkByRole`): each rail keys two corners of 3, never one joint of 6 (mutation: key on the partner
  group, and it fails).
- **Copies:** an assembly of two copies, both joined, prints the joint; a copy whose partner is absent falls back to the slot line
  for that stored slot (mutation: accept the first copy's words, and it fails).
- **Shape:** two shape-mates joined alike print the joint, keyed through `shape:<id>`.
- **Mixed:** a joint with two biscuit sizes splits into two features with true counts.
- **Letter order:** a part with a hole, a miter and a biscuited miter keeps its hole and miter letters unchanged.
- **Stability:** `PlanTrio` does not re-render on an Explode tick (the existing fu 263 test, with the new prop passed).
- **Refactor (§4.3):** the existing Biscuit again tests (miter and butt, including the kept-rows fallbacks) pass unchanged.

## 8. Browser check (dev server, the user's Chrome)

A new `docs/browser-verification-slot-joint-callouts.md`: open Plans for (1) a splined picture frame, (2) a through-splined box, (3) a
keyed frame, (4) a biscuited frame, (5) a doubled-biscuit glue-up, (6) a face frame with butt biscuits, (7) an assembly with two
copies, (8) a project with a lone unjoined slot, and (9) print preview of one of them. Each shows the right line, one letter per
corner, the marks on the slots, and nothing new under `Not shown in these views`. By eye: whether the marks of a 3-biscuit corner
crowd the view (they did before this round too; the round doesn't change mark placement).

## 9. Claude's calls, for the user's review

- **C1. A joint replaces its slots' keys** rather than adding a line beside them: one letter per corner is what the other joints
  do, and two keys for the same lines would crowd the list.
- **C2. Unjoined and faulted slots keep today's lines exactly**, so a slot nobody pairs still reads as a slot. The difference
  between `Biscuit slot #20` and `Biscuited miter, 3 #20 biscuits` is itself information.
- **C3. The words in §4.1**, including `Splined miter` / `Biscuited miter` / `Keyed miter` / `Biscuit joint`, counts in the
  line, and the panels' `2 rows of N` for doubled biscuits.
- **C4. Every copy agrees, or the slot line** (§3), `planRelations`' rule.
- **C5. No butt / edge / T word** on a face joint (non-goal): the stored slots don't say it, and naming it would need the planner's
  finder on the Plans path.
- **C6. No spline or key material** in the line: the cut list's blocks carry it, and the key line is what and what size.
- **C7. Dowelled miters out of scope:** their bores are already keyed as hole rows.
- **C8. Rows words only for two equal rows** (§4.2): anything else prints the plain total, never a false rows split.
- **C9. One across-place helper** (§4.3), `V` passed in, shared with the Again planners, instead of a third inline copy.
- **C11. A joint is the recogniser's entry split by the slot's place**, the partner not part of the key (§3; builder check 1).
- **C10. A copy review is folded in:** the words in §4.1 are the review's draft, and nothing else in the biscuit, spline or key
  copy changes.

Closes fu 778, 807, 837, 853, 865 when shipped.
