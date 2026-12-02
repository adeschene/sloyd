# Sloyd — a `Loose tenon` joint in the Apron section (fu 674 residue)

Date: 2026-12-02. Status: APPROVED 2026-12-02 ("approved, go ahead with the plan"); built with the rulings in the plan's ledger (recorded in `docs/rounds.md`, `docs/follow-ups.md` fu 674, 930, 932) and DEPLOYED as `d74275f2`. No schema change.

The owner picked "a full third joint" (approach 1 below) and said "use your best judgement" on everything else. Every decision
not stated by the owner is marked **(Claude's call)** with its reason.

## 1. Intent

Add apron offers two joints today, Dowels and Mortise and tenon. A loose-tenoned apron can only be made by hand: draw a plain
on-edge part between the legs, then select it with the legs and run Loose tenon the joints. A dowelled apron cannot be
loose-tenoned afterwards, because its end bores mark both contacts as joined. And a hand-made loose apron is not an apron to
Sloyd: it gets no readout and no Fit the apron again when its legs move.

The goal is a third choice in the Apron section's Joint select, **Loose tenon**. One click places the apron between the two
legs and loose-tenons both ends, as one undo entry. The result is a full apron: `apronOf` recognises it, the readout names its
joints, and Fit the apron again re-fits it after the legs move.

## 2. Goals, non-goals, anti-goals

**Goals**
- G1. `Loose tenon` in the Apron section's Joint select. Fields: Top, Width and Thickness, as for every joint, plus three
  loose-tenon fields: Tenon (Shop-made or a Domino size), Tenon material, and Mortise ends.
- G2. Add apron with it places the apron (`apronFrame`, unchanged) and joins both ends through THE loose planner
  (`looseTenonPlan`, inv 71). It is all or nothing, in ONE undo entry.
- G3. `apronOf` recognises a loose-tenoned apron (a third `FoundApron` kind, `'loose'`). The readout names its tenons.
- G4. Fit the apron again re-fits a loose apron. The apron's own mortises are kept exactly, and each leg mortise it uses
  moves in place.

**Non-goals**
- Raked, splayed or leaning legs. `buttJoints` refuses a leaning part, and the add refuses with the loose planner's own lean
  sentence. That residue stays open on fu 674.
- Typed Thickness, Width, Depth, Count and Rows in the Apron section. They are Auto here. Loose tenon again (fu 901), run on the
  apron and its legs, takes typed values afterwards. **(Claude's call:** the Apron section is already a dense three-column grid,
  and the owner's other apron joints expose only their defining sizes. The planner's Auto suits a 3/4" × 3" apron: one 1/4"
  tenon per end. Again covers the rest without duplicating the panel.)
- Generate, joinery, Repair and Refine authoring a loose apron (fu 905, still ask first).
- Mixed ends (dowels at one end, loose at the other). As today, mixed ends read as a plain part.

**Anti-goals** (would make this a failure even if it ran)
- A second loose layout. The add must go through `looseTenonPlan`, never copy its arithmetic (inv 71: ONE planner).
- Pairing by proximity. Seated means the pair is in `looseTenonJoints` (inv 71: Plans and drawings read pairs ONLY from it),
  and `apronOf` uses the same.
- A Fit that leaves an orphaned old mortise in a leg, or silently changes a joint's Domino size, material, ends or rows.
- Any change to a document that has no loose-tenoned apron. The one accepted visible change is §6.4.

## 3. Constraints

- Nothing new is stored. The apron is an ordinary on-edge part, and its joints are ordinary blind mortises (inv 67) on both
  parts, the pairs derived (inv 71). **No schema bump; rollback is free.**
- Inv 66 (aprons), 67 (mortises), 71 (loose tenons), 41 (every refusal before any mutation), 45 (mortises are SHARED on a
  Shape), 46 (write-back), 49 (a picked material is carried), 55 (a Domino type in the same `edit()`).
- The layer rule: `aprons.ts` already imports `mortises`, `rectTenons`, etc. It may import `looseTenonPlan.ts` and
  `looseTenons.ts`. Confirm neither imports `aprons.ts` (no cycle); `layers.test.ts` and the build guard it.
- `apronText.ts` holds every new sentence (no → units edge in `aprons.ts`).

## 4. Approaches (the owner picked 1)

1. **A full third joint (PICKED).** Add places the apron and runs the loose planner on its two contacts. `apronOf` learns
   `'loose'`, so the readout and Fit work.
2. **Place and join, without Fit.** The same Add, but `apronOf` unchanged. About half the work, but the result is an apron you
   cannot re-fit, the very thing Fit exists for.
3. **A `None` joint.** Add a plain apron and leave the joining to Loose tenon the joints. Least code, still two steps, no
   readout or Fit.

Within approach 1, Fit had two sub-approaches. **(a) Re-run the planner** on the moved apron (as Loose tenon again does).
**(b) Keep and move**, the tenoned apron's precedent: keep the apron's mortises exactly, move each used leg mortise in place.
**Picked (b) (Claude's call):** Fit keeps the apron's top, width, thickness and offset. The loose layout reads only the
contact's section (width × thickness, unchanged), each part's extent along the mortise axis, and the grid, so a re-plan
would almost always reproduce the same mortises while risking a different one. (b) keeps the Domino size, material, ends, rows
and every mortise id with no keep logic, and a leg that no longer takes the kept mortise refuses rather than changing the
joint. Also, `looseAgainPlan` finds old mortises by the CURRENT contact (`looseOldMortises`), and after the legs move the
leg's old mortises are not at it, so (a) would need a new finder anyway.

## 5. Add apron with `Loose tenon` (G1, G2)

### 5.1 Options

`apronPlan`'s options gain a third member, `LooseApronOptions`:

```ts
interface LooseApronOptions {
  joint: 'loose';
  top: number; width: number; thickness: number;
  domino: DominoSize | null;        // null: shop-made
  material: string | null;          // null: Same as the part
  ends: 'round' | null;             // shop-made only; a Domino is round by its size
}
```

`apronPlan(doc, legIds, o)` with `o.joint === 'loose'` dispatches to `loosePlan` (new, in `aprons.ts`), as `'tenons'` already
dispatches to `tenonPlan`. Its result is the existing `ApronPlan`, with one optional field added: `newTypes?: HardwareType[]`
(§5.3). The apron carries its own planned mortises, and `legs` carries one `StretcherLeg` per STORAGE target, each holding that
target's FULL new `mortises` list, exactly as the tenon branch fills it. **(Claude's call, builder check Q4:** this lets the store's
existing loop, its `holesZoneRefusal` and `slotRefusal`, and its write run unchanged.)

### 5.2 Refusals, in order (all before any mutation, inv 41)

1. A top, width or thickness that is not finite and more than zero: `APRON_SIZE_POSITIVE` (existing).
2. `legRefusal` (turned leg, container, mirrored copy: `apronMirrored`), as every apron joint does.
3. A leaning leg: `looseLeaning(<leg>)` (the loose planner's existing sentence, judged here first so it names the leg before
   the frame's own lean handling). **(Claude's call:** the frame accepts leaning legs and would place a mitered apron, which the
   planner would then refuse in its own words anyway. Checking first gives the clearer sentence.)
4. `apronFrame` with offset 0 (out of reach, not square, out of reach again; `apronEndTooSteep` is unreachable on plumb legs).
5. The apron (`createBoard` as the dowel branch builds `base`: name `Apron` via `uniqueName` among the container's parts and
   assemblies, the legs' material when they share one, else the default; grain along the length; no end cuts on plumb legs) is
   inserted into a TRIAL document at the container. Then `looseTenonPlan(trial, [apronAt, a, b], fields, { only })`:
   - `fields` = `{ thickness: null, width: null, depth: null, count: null, rows: null, domino, material, ends }`;
   - `only` keeps exactly the joints whose two parts are the apron and one leg (a third part touching the apron, such as another
     apron meeting it at the leg, is never looked at).
   - A string refuses with that string.
   - Then exactly two joints, one per leg, must be planned. If `buttJoints` found fewer than two apron↔leg joints, refuse
     `apronLooseNoJoint(<leg>)` (new), naming the first leg not found. If either was skipped, refuse with that skip's reason
     (the planner's `skipped[i].reason`, already in display names). **All or nothing (Claude's call):** an apron joined at one
     end only would read as a plain part (§6.1), which Add must never make.
6. The store's existing pre-`edit()` checks run on every leg whose mortise list the plan writes: `holesZoneRefusal` for the new
   mortises in a dovetailed leg's zone, and `slotRefusal`. They are reused unchanged.

### 5.3 The write

`loosePlan` converts the `LoosePlan` into the `ApronPlan`. The apron is the planner's new world board for the apron, its
mortises included. `legs` is one entry per leg storage target, its full new mortise list taken from `LoosePlan.parts`, with each
leg's existing `holes` unchanged. `newTypes` is `LoosePlan.newTypes`. The trial document inserts the SAME apron object `addApron`
later inserts (same stored id, same container), so the world id `joinPath(container, apron.id)` and every minted mortise id in
the plan are the ones written.

`addApron` keeps its ONE `edit()`, unchanged except that a non-empty `newTypes` is appended to `doc.hardwareTypes` in the same
edit (inv 55). Selection: the new apron, as today. `judgeHeld()` after (inv 24).

**Linked legs (Claude's call, builder check Q1).** `looseTenonPlan`'s step 9 (`oneTargetPerGroup`) requires two planned parts
on one Shape to agree in stored form, and otherwise refuses `looseLinkedDisagree`. A loose apron therefore follows THE
planner exactly as Loose tenon the joints does today:
- Legs linked as TURNED copies, the usual way a linked set is made to face inward, agree, and are planned.
- Legs linked unturned need two different mortises on one Shape, so the add refuses with the planner's own sentence (unlink,
  then add).
- The dowel and tenon branches instead let both linked legs carry both rows. That is a policy of their own planner (inv 66),
  and inv 71 forbids a second loose planner or a wrapper that unions lists.
- Pinned by a test both ways. Recorded on fu 674 as residue (ask first) in case the owner wants the union policy.

The link notes (`AddedApron.notes`): one `apronMortiseLinkNote` (existing, apronText.ts) per OTHER world part (not the apron or its two legs) whose resolved
mortises change. That is a linked leg's twin, which now carries the shared mortise. It is the dowel branch's rule with mortises
for holes. **(Claude's call:** a linked leg's twin gaining a lone mortise is exactly what the note exists to say.)

### 5.4 The panel

`APRON_JOINTS` gains `loose: 'Loose tenon'`. With it selected, the grid shows Top, Width, Thickness, then:
- **Tenon**: the loose panel's select (Shop-made; DF 500 and DF 700 groups of `DOMINO_SIZES`), its labels from
  `looseTenonText.ts`;
- **Tenon material**: `Same as the part`, then the catalog. A pick that leaves the catalog resets during render, as
  `LooseTenons` does;
- **Mortise ends**: Square or Round, shown Round and disabled under a Domino.

The three selects are factored out of `LooseTenons.tsx` into one small shared component (`LooseTenonPicks`), used by both
panels, so the two never drift. **(Claude's call:** two copies of a Domino select with optgroups would drift at the next size
table change.) Changing the joint clears the alert, as today. The tenon-only Offset check (`offsetBad`) is off for `loose`.

## 6. Recognising a loose apron (G3)

### 6.1 `endKind` and `apronOf`

An end's kind, in this order: a built rect tenon → `'tenons'`; else dowel rows (`endRows`) → `'dowels'`; else at least one
blind, step-free mortise (`blindPlain`'s test) on the apron's `length` face from that end → `'loose'`; else none. Both ends must
agree, as today.

For `'loose'`, the pairs come from `looseTenonJoints` over the world parts as a `FlatDocument`
(`{ boards: world, units, bandTypes }`). That is inv 71's ONE recogniser, never pairing by hand. `apronOf` therefore needs the
document's units. Its signature gains `units` (all three callers hold the document). **(Claude's call:** passing the doc's units
is the narrowest change. The recogniser needs the clearance `c`.)
- **Seated end:** every loose-candidate mortise on that end face is in a pair, and every pair's other part is the same UPRIGHT
  part.
- **Stale end:** the first upright part (world order, not the apron) carrying a blind plain mortise whose world bodies
  (`bodySpans`) the end's mortises' axes meet by more than `TOUCH`. Each axis is carried from its mouth out of the apron by that
  part's deepest mortise (`tenonLegAtEnd`'s measure, a mortise for the tenon).
- The two ends' legs must be found and DIFFERENT, as today. Otherwise null.

`FoundLooseApron extends FoundApronBase` adds:
- `joint: 'loose'`;
- `ends: [Mortise[], Mortise[]]`, the apron's end mortises by end, `min` first, in stored order;
- `tenons`, the readout's facts, read through `looseTenonOf` on the seated pairs: the tenon size `T × W × L`, the count per
  end, the Domino size when every pair is one, and whether they are round. When stale, the size comes from the apron's own
  mortises (`L` from twice the apron mortise's depth less `2c`). **(Claude's call:** the readout only shows when seated;
  stale shows `apronStale`, so the stale value only needs to exist.)

### 6.2 The readout

`apronReadout` gains a loose branch (draft copy, to the copy review):
`Between Left leg and Right leg, top at 28" · loose tenons 1/4" × 2" × 1-3/4" at each end`. For a count above one,
`2 loose tenons … at each end`. For a Domino, `Domino 5 × 30 at each end` (`dominoName`). A round shop-made tenon reads
`round-ended loose tenons …`. Two ends of different sizes print both, as the tenon branch does.

### 6.3 Performance

`looseTenonJoints` runs only when an end's kind is `'loose'` (a part with a blind mortise on an end face), so dowelled,
tenoned and plain parts pay nothing new. `ApronReadout`'s memo already keys on `doc`.

### 6.4 The one visible change to existing documents (Claude's call, accepted)

A hand-made loose-tenoned apron, an unleaned on-edge part with loose pairs at both end faces into two different upright parts,
becomes an apron. It gains the readout and, once stale, Fit. So does a cabinet rail of that shape. This is intended: fu 674
names hand-joined plain aprons as the case this round finishes, and it is the same widening the dowel and tenon kinds already
made, since a dowelled rail between upright sides is already an "apron". Nothing else about such a document changes (checks,
cut list, drawings, weight).

## 7. Fit the apron again (G4)

### 7.1 Members and the closure

A loose member records, per end, the leg mortise each apron end mortise uses (`usedLooseMortise`, new, modelled on
`usedMortise`):
- **seated:** its pair's other half;
- **stale:** among the leg's blind plain mortises, excluding (builder check Q2) any mortise in a `looseTenonJoints` pair with
  a part OUTSIDE the closure, and any mortise `claimedMortises` returns (a seated cut tenon's), with
  the apron mortise's section (`long`/`short`, either pairing, 1e-9), the same `domino` mark and the same `ends`, and facing
  (`facing`, the 45° rule): the one whose mouth is nearest the apron mortise's mouth. `{ tied }` refuses
  `apronAmbiguousMortise(<leg>)`. Its sentence says "this tenon", which is right for a loose tenon too. None means a new leg
  mortise is cut (§7.2).

The closure walks members through used leg mortises' storage keys, exactly as tenon members do (a linked leg's mortise list is
SHARED, inv 45). Loose and tenoned members never share a mortise (inv 71: a mortise seating a cut tenon is never a loose half),
so a closure still holds ONE joint kind (inv 66).

### 7.2 The re-fit of one member

1. The frame: `apronFrame` with the found top, width, thickness and offset (as today), and the existing `apronTurned` and R5b
   twin handling. **The apron's end mortises are kept exactly** (stored objects). They sit on the end faces in apron-local
   terms, so a new length moves them with the end.
2. Each used leg mortise is MOVED IN PLACE in its OWN stored form (builder check Q3). Every flag is kept: `face`, `from`,
   `along`, `alongFrom`, `acrossFrom`. So are `long`, `short`, `depth`, `domino`, `material`, `ends`, the id and the index.
   Only `station` and `inset` are re-solved: the apron mortise's world mouth centre is taken into the leg (`fromWorld`, or
   `toLeg` through the stored part's mirror flips, inv 44) and read against the kept flags. It is never rebuilt through
   `mortiseFor`, whose `boreRow` picks nearer-end flags the loose planner does not store, and would rewrite a fitted apron.
   - A used mortise can stay a candidate only while its face is still the leg's entry face toward the apron (`facing`).
   - A missing leg mortise is cut fresh, with a new id, appended, at the apron mortise's own depth, in the planner's canonical
     stored form (`'min'` flags as `worldMortise0` writes them). Factor that one helper out of `looseTenonPlan.ts` for reuse;
     never copy it. **(Claude's call:** the planner gives both halves the same depth unless a corner shortened one, and with no
     leg half there is nothing better to keep.)
3. Within 1e-9 of the stored mortise, the stored object stays (`mortisesAgree`, flags exact, which now holds since the flags are
   kept), so a fitted apron's patch is empty. That is pinned.

### 7.3 Refusals after planning (on the final mortise lists, before any write)

In the existing order: shared mortises planned twice must agree (`apronClosureDisagrees`); linked aprons must agree
(`apronLinkedDisagree`). Then each moved or new leg mortise is judged by `mortiseFaults` (`apronMortiseFaulted`, existing), and
then, NEW, the recogniser assertion. On the trial document, every apron end mortise of every loose member must be in a
`looseTenonJoints` pair with its leg. Otherwise refuse `apronLooseUnpaired(<apron>, <leg>)` (new copy). This catches a moved
mortise that meets another mortise or a cut tenon's claim. Never thrown: a user's document can reach it.

### 7.4 The store

`fitApron` is unchanged apart from receiving the loose members' mortise lists. Its existing pre-`edit()` dovetail-zone check
already covers new or moved mortises. ONE undo entry, none for a fitted apron.

## 8. Docs to change

- Inv 66 widened in FULL in `docs/invariants.md` and condensed in CLAUDE.md. A LOOSE apron is the same apron with blind
  mortise pairs at both end faces (inv 71). Add goes through `looseTenonPlan` (all or nothing). Fit keeps the apron's mortises
  and moves each used leg mortise in place. The closure still holds one joint kind.
- `docs/module-map.md` entries for `aprons.ts`, `Apron.tsx`, `LooseTenons.tsx`, and the new shared picks component.
- `docs/follow-ups.md`: fu 674 narrowed (the Apron section's Loose tenon done; raked legs open), plus a new copy-review
  follow-up for every new string. `docs/rounds.md` and the Status block on deploy.

## 9. Verification

- Unit tests (TDD), each mutated per the working agreements:
  - Add: shop-made, Domino (hardware type added in the same edit), picked material, round ends.
  - Add refusals in §5.2 order, each refusal writing nothing.
  - A linked leg's twin note.
  - `apronOf` on: a loose apron; one with mixed ends; one stale; and a hand-made loose apron made by Loose tenon the joints
    (§6.4).
  - Readout strings.
  - Fit: legs moved apart, keeping the ids, Domino and material; a leg that now faults refusing; a tie refusing; the
    recogniser-assertion refusal; a fitted apron writing nothing; a linked-leg closure.
- A document with no loose apron is byte for byte as before: the existing apron suites pass unchanged.
- Browser check (dev server, the user's Chrome) in `docs/browser-verification-apron-loose-tenon.md`:
  - add a shop-made loose apron and see the mortises and drawn tenons;
  - add a Domino apron and check the Hardware line;
  - move a leg, see the stale note, Fit, and check the readout again;
  - undo removes the Add in one step.
  - The look by eye is owed to the user.

## 10. Left to the builder

The exact test fixtures, the helper factoring inside `aprons.ts`, and where `usedLooseMortise` sits. The `FlatDocument` built
inside `apronOf` should be built once per `apronRefitPlan` call (pass it down), not once per candidate.
