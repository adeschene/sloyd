# Biscuit again, and Remove biscuits (fu 836 + 852) — design

Date: 2026-11-10. Follows biscuits on miters (fu 769, `2026-11-05-sloyd-biscuits-design.md`, BI-R1–R17), butt biscuits (fu 832,
`2026-11-06-sloyd-butt-biscuits-design.md`, BB-R1–R29) and face-frame biscuits (fu 848, `2026-11-10-sloyd-face-frame-biscuits-design.md`,
FF-R1–R4). Read their planner sections first: this round adds two actions over the SAME planners and changes no slot, lens, joint, fault
rule or count.

The user asked to skip the brainstorming questions (2026-11-10). Every choice below is my call, marked **C-n** in §8 with its cost.

## 1. What and why

Once a joint is biscuited it is stuck:

- **Re-planning is refused.** Biscuit the miters refuses the whole action on an end that holds biscuit slots (`biscuitAlready`), and Biscuit
  the joints skips a contact with a face slot inside it (`already biscuited`). After a resize (a rail made wider, a carcase made taller) the
  slots keep their numbers: a slot can end up off-centre, faulted, or no longer paired with its partner, and the run may now take a
  different count. The only way back is Properties' `Biscuit slots` list, ONE slot at a time, on ONE part, on every part of the joint.
- **Clearing is slow.** Changing your mind (dowels instead, a different size, no joinery) means the same one-at-a-time removal.

Fu 836 (miters) and fu 852 (butt, edge and T joints, widened by the butt round's final review to "clear a joint's slots in one action")
ask for both.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) **Biscuit again** in each panel (Biscuit the miters, Biscuit the joints): re-plan the selection's ALREADY-biscuited joints,
  replacing their slots, ONE undo entry.
- (G2) **Remove biscuits** in each panel: take every biscuit slot off the selection's joints, on BOTH parts of each, ONE undo entry.
- (G3) Every existing rule of the planners holds for the replacement (stops, centring, count, the decider confirming every slot, the
  recogniser ASSERTION, links, definitions, mirrors, one storage target per group).
- (G4) A document nobody uses these on is byte for byte as before; no schema change (nothing new is stored).

**Non-goals**
- Spline the miters again (fu 771), Key the miters again (fu 806), Dowel again (fu 818): siblings; the code should make them cheap later
  (C7), not do them.
- Re-planning automatically on resize. Inv 64 (Stretch) and the rest of the app never re-plan joinery behind the user's back.
- Changing a slot in place (a size picker on one slot). Again re-plans whole joints.

**Anti-goals**
- Again that silently LOSES a joint: if the re-plan cannot place a joint, its old slots stay (C3).
- Remove that leaves half a joint: it always takes both parts' slots of a joint (C5).
- Touching splines, keys, dowels or any non-biscuit slot.

## 3. Which joints a selection holds

- **Miters** (Biscuit the miters' finder, `findCorners` over the selected world parts): a corner is BISCUITED when either side's end holds
  a biscuit miter slot (`isBiscuitSlot`, `miterSlotsOf(b)` at that `end`). The same test the refusal reads today.
- **Butt joints** (Biscuit the joints' finder, `buttJoints`): a joint is BISCUITED when either side's contact rectangle holds a face slot,
  read by the same rectangle test `faceBlocked`'s first clause uses (today private, returning the `buttAlreadyBiscuited` sentence; factor
  it into an exported predicate, `faceSlotsInContact(side): BiscuitSlot[]`, that both `faceBlocked` and Again read; builder check). Again finds joints by CONTACT, not by the recogniser,
  because a resize may have broken the pairing: that is the case Again exists for.
- A joint's **old slots** are: on each side, the biscuit slots that test found (on a miter: every biscuit slot at that end; on a butt
  joint: every face slot whose mouth lies in that side's contact rectangle).

## 4. Biscuit again

**Fields.** The panel's Size and Count, as for a fresh plan, with ONE difference: **Size Auto means "keep each joint's size"**, the size of
its old slots (C1). A typed size replaces it. Count Auto re-counts for the joint's run now (C2); a typed Count is used. A joint whose old
slots hold two sizes (only possible by hand) takes the LARGEST on Auto.

**Steps (both planners).** Pure, decided before `edit()`:
1. The finder over the selection; keep only the BISCUITED joints (§3). None: refuse, `Nothing to biscuit again: none of these joints has
   biscuit slots.` (copy draft).
2. The trial document: the original with every old slot of those joints removed (through `withMiterSlots` / `withBiscuitSlots`, the ONE
   writers, inv 68/70).
3. The existing planner on the trial document, RESTRICTED to those joints, each at its size per the fields. Both planners gain one
   optional argument for this (builder check: they have no way to restrict today, and the butt planner takes one size for all joints):
   `{ only: (joint) => boolean; sizeFor?: (joint) => BiscuitSize | null }`, applied right after the finder and BEFORE the "already"
   checks, so an unrelated splined or never-biscuited joint in the selection is not looked at; what `finishSlotPlan` and
   `outsideDefinition` receive is the restricted set. Every other rule of a fresh plan applies: on a miter, an end that also carries a
   spline, key or bore still refuses; on a butt joint, another feature in the contact SKIPS the joint as `already joined` (step 5).
4. Miters: the miter planner is one size per action (BI-R9). On Auto, the selected corners' kept sizes must agree; if they differ, refuse
   `These corners have different biscuit sizes — pick a Size to biscuit them again.` (copy draft; C6). Any planner refusal refuses the
   WHOLE action and nothing changes (the miter planner's rule).
5. Butt joints: the planner's skip-and-name rule (BB). A joint the re-plan SKIPS keeps its old slots, by a FIXED POINT (builder check:
   one pass cannot do it, because every planned slot is confirmed against the trial document): plan on the trial with the old slots of the
   joint set J removed; if it skips a set K, put K's old slots back into the trial, take K out of J, and plan again; stop when nothing more
   is skipped (J only shrinks, so it ends). The new slots are therefore confirmed WITH the kept old slots present, and the one-target,
   link and ASSERTION checks see the final document. The note names each kept joint (`Skipped A – B: <reason> — its old biscuits are
   kept.`, copy draft; C3).
6. The result is written in ONE `edit()`: the trial removal plus the plan, as one document (`writePlanned`, keepWorld, inv 46), the plan's
   ASSERTION run on that result (every re-planned joint a recognised pair of the planned size). A new size's marked type is made in the
   same edit (BB-R14, inv 55).

**Undo** restores the old slots exactly (one entry).

**Shared storage (both actions; builder check Q1).** A part's biscuit slots are SHARED across a Shape's users (inv 45) and stored once
for every copy of a definition (inv 46), so writing one changes parts the user may not have selected and can leave their partners with half
a joint. Before any mutation: when a slot list the action would write is shared with a WORLD part that is not selected, refuse, naming it:
`<Part> is linked to <other part>, which isn't selected — select it too.` (copy draft; C9). When every sharer is selected, each sharer's
joints are in the action like any other.

## 5. Remove biscuits

Remove does NOT run the finders (builder check Q3: a leaning part, a compound miter or an end in two corners refuses the whole finder,
and those slots would again be removable only one at a time).
1. The slots: every biscuit slot of the panel's kind (C4: miter biscuit slots in Biscuit the miters, face slots in Biscuit the joints) on
   the SELECTED parts, plus, for each, the slot `biscuitJoints` pairs it with, wherever that partner is (a recognised joint is taken
   WHOLE, C5). An unpaired slot on a selected part is taken too (it is not half of anything).
2. The shared-storage rule (§4) applies: a partner on an unselected part whose list is SHARED with yet another unselected part refuses.
3. Remove them through the ONE writers, in ONE `edit()`.
4. The marked hardware types are KEPT (BI-R17: a type is the user's once made; its count reads 0 and it can then be deleted in the
   Hardware dialog) (C8).
5. Nothing biscuited: refuse `Nothing to remove: none of these joints has biscuit slots.` (copy draft).
6. Links, definitions and mirrors: the removal is a world edit written back as every other planner's (`writePlanned`, keepWorld); a
   split link is refused by the existing post-condition.

## 6. The panels

Each panel gains two buttons under its main button, shown only when a selected part holds a biscuit slot of its kind (a cheap read of the
parts, not the finder; `N biscuit slots` beside them, copy draft): **Biscuit again** and **Remove biscuits**. The main button keeps its behaviour (it still refuses
or skips biscuited joints). Their result notes follow the main button's (`Biscuited …` / `Removed the biscuits from N joints.`).

## 7. Verification

- Unit (tests first, mutated): for each planner, a biscuited joint resized (a 2 1/2" rail made 3"; for miters, a resize the builder FINDS
  keeps the corner found — a width edit may leave the miter's stored points behind and break the corner (builder check, unverified);
  if none does, the miter test is a typed Size or Count change), Again
  at Auto: the old slots gone, new ones centred on the new run at the SAME size, the count re-computed, fault-free, recognised; at a typed
  size and count; a joint the re-plan cannot place keeps its old slots and is named (butt, the fixed point: with a second joint sharing a
  part re-planned, its new slots confirmed against the kept ones) / refuses whole (miter); a miter end with a spline still refuses; a butt
  contact with another feature skips as already joined and keeps its slots; the restriction: a never-biscuited joint and a splined corner
  in the selection are not touched or looked at; FF kept on Auto (the face-frame case: Auto alone would skip it); the miter mixed-size refusal; Remove on both kinds takes
  both parts' slots (one part selected: its partner's too) and leaves the type, and works on a leaning or compound-mitered part; a Shape
  user and a definition copy whose sharer is NOT selected refuse (C9) and, all selected, work; a mirrored instance; one undo entry each; a document with no biscuits byte for byte.
- Browser (dev server, the user's Chrome): a biscuited face frame, a rail resized, Biscuit again (by eye: slots re-centred); Remove
  biscuits; undo; a mitered frame the same. Doc: `docs/browser-verification-biscuit-again.md`.

## 8. My calls, and what each costs if wrong

- **C1. Size Auto in Again keeps each joint's size, and never steps down.** Re-running Auto could change a #20 to a #10, or drop an FF
  joint entirely (Auto never picks FF). When the kept size no longer fits (a part made narrower), a butt joint is skipped and keeps its old
  slots (named), a miter selection refuses whole; the user types a smaller size. If wrong: a step-down is one branch (it would need its own
  rule for FF and H9).
- **C2. Count Auto re-counts** for the new run (the point of re-planning after a resize). If wrong (keep the count): one branch.
- **C3. A butt joint Again cannot place keeps its old slots**, named. Removing them and placing nothing would lose joinery silently. If
  wrong: the user removes them with Remove biscuits.
- **C4. Each panel acts on its own kind** (miter slots in Biscuit the miters, face slots in Biscuit the joints). A selection with both is
  handled by pressing both. If wrong: a third, combined button.
- **C5. Remove takes recognised joints WHOLE**, reaching the partner part even when it is not selected (selecting one side of a carcase
  clears its biscuits from both sides); Again needs both parts selected (the finders' rule). If wrong: Remove could stop at the selection
  and leave the partners' slots as orphans.
- **C6. Miter Again on Auto refuses mixed kept sizes** rather than planning per size, keeping BI-R9's one size per action. If wrong: the
  user picks a size, or presses Again per group.
- **C7. Again reuses the existing planners** through one new optional argument (`only`, `sizeFor`) plus a removal step and, for butt
  joints, the fixed point (the builder check showed the planners need the argument; "in front of them" alone cannot restrict or size per
  joint). Spline and Key again (fu 771, 806) can reuse the argument.
- **C9. Shared storage with an unselected part refuses** (both actions), naming the part to select. If wrong: the action could take the
  sharers' joints too, which reaches parts the user did not pick.
- **C8. Remove keeps the marked hardware types.** If wrong: the Hardware dialog deletes them (it already allows deleting an unused type).

## 9. Follow-ups to file with this round

- Spline, Key, Dowel again (771, 806, 818) stay open; note that the again-mode shape exists.

## Amended (build)

- **BA-R1.** The planners let `sizeFor` win over the typed `f.size`; Again passes `sizeFor` only on Auto, so a typed Size still wins. Cost: a future caller passing `sizeFor` with a typed size gets the scope's size, not the typed one.
- **BA-R2.** `PlanScope` keys joints on the two WORLD part ids (sorted, `jointKey`), not on joint objects, because the fixed-point trial re-runs the finder and yields fresh objects. Cost: two joints between the same pair of parts cannot be told apart (the finder offers one per pair).
- **BA-R3.** Remove refuses when two UNSELECTED partners share one Shape, even though both would be written consistently (spec §5.2 read literally). Cost: the user must select the Shape's users to remove.
- **BA-R4.** The panels show the Again / Remove row for ONE selected part, or when the finder no longer finds a joint, whenever a selected part holds a slot of the kind (the final review's fix; spec §6 "a cheap read of the parts, not the finder"). Cost: Again can answer with its own refusal where the finder found nothing.
- **BA-R5.** Copy drift: `Nothing to remove: none of these parts has biscuit slots.` (parts, not joints: Remove reads parts, with no finder).

**APPROVED by the user 2026-11-10** ("Approved, run the browser check, then merge").
