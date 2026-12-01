# Sloyd — Loose tenon the joints again, and Remove loose tenons (fu 901)

Date 2026-12-01. No schema change. Follows loose tenons (fu 674, inv 71, `2026-11-30-sloyd-loose-tenons-design.md`, LT-R1–R16) and
copies Biscuit again / Remove biscuits (fu 836 + 852, `2026-11-10-sloyd-biscuit-again-design.md`). Read both planners' sections first.
The user left every choice to Claude ("use your best judgement", 2026-12-01); each is marked **C-n** in §8 with its cost.

## 1. What and why

Once a joint is loose-tenoned it is stuck:

- **Re-planning is refused.** Loose tenon the joints skips a joint holding a recognised pair (`looseAlreadyJoined`) or a mortise in the
  contact (`faceBlocked` → `already joined`). After a resize (a rail made wider, a carcase made deeper) the mortises keep their numbers:
  a row ends up off-centre, short, faulted, or no longer paired. A paired mortise is read-only in Properties (`LOOSE_MORTISE_LOCKED`),
  so the only way back is Remove, ONE mortise at a time, on every part of every joint, then the planner again.
- **Clearing is slow.** Changing your mind (biscuits instead, no joinery) is the same one-at-a-time removal.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) **Loose tenon the joints again**: re-plan the selection's ALREADY-loose-tenoned joints, replacing their mortises, ONE undo entry.
- (G2) **Remove loose tenons**: take every loose-tenon mortise off the selection's joints, on BOTH parts of each, ONE undo entry.
- (G3) Every rule of `looseTenonPlan` holds for the replacement: walls, stops, centring, the corner rule, every planned mortise and
  every existing feature confirmed by its decider, links, definitions, mirrors, one storage target per group, the recogniser ASSERTION.
- (G4) A document nobody uses these on is byte for byte as before (nothing new stored).

**Non-goals**
- Re-planning on resize automatically (no feature does; inv 64).
- Editing a pair's numbers in place (it stays locked; Again re-plans whole joints).
- Doubled rows (fu 902), an off-centre row (fu 903), head-on shortening (fu 907), Generate or joinery (fu 905).

**Anti-goals**
- Touching a mortise that seats a CUT tenon (a hand-placed or apron mortise and tenon). Inv 71's prohibition, read the other way: a
  claimed mortise is never a loose half, so neither action may take or move it.
- Again silently LOSING a joint: a joint the re-plan cannot place keeps its old mortises (C3).
- Remove leaving half a joint: it takes both sides' mortises (C5).

## 3. Which joints a selection holds

The finder is `looseTenonPlan`'s own, `buttJoints(flat, ids)` (a leaning part refuses, `looseLeaning`). A joint is LOOSE-TENONED when
either side's contact holds a **loose candidate mortise**: a mortise on that side's face (`m.face === s.face && m.from === s.from`)
whose mouth (`mortiseFrame(b, m).mouth`, in the face frame `s.f`) overlaps the contact rectangle (`s.r` × `s.q`, by more than `EPS`, as
`faceSlotsInContact` reads face slots), that is blind and step-free, and that no seated cut tenon claims (`mortiseJoints(flat)`, run
only when some part has a built rect tenon, as `looseTenonJoints` gates it). **And a joint either of whose parts carries a STORED rect
tenon on its contacting end is never loose-tenoned**, built, faulted or seated alike (C6): a hand-placed or apron mortise whose tenon was
faulted or moved by an edit is still the user's mortise and tenon, never a loose half to replace or remove. New exported predicate in `looseTenons.ts`:
`mortisesInContact(flat, s): Mortise[]` (C4: by CONTACT, not by the recogniser, because a resize may have broken the pairing — the case
Again exists for; a lone half left by a one-sided Remove counts too). A joint's **old mortises** are both sides' candidates.

## 4. Loose tenon the joints again

**Fields** (the panel's own four, null = Auto), with ONE difference from a fresh plan: **Thickness Auto means "keep"** (C1): the
joint's old tenon thickness, `min(long, short)` of its old mortises (two by hand: the LARGEST). **Width, Count and Depth Auto re-derive**
for the joint as it is now, exactly as a fresh plan (C2): width and count follow the run, depth the parts' extents, which is what a
resize changed. (Keeping the old depth was considered and dropped, builder check 3: the corner rule may already have shortened it, so a
kept depth would be shortened again on every Again, and could fall under 3/8" with a sentence blaming the part.) A typed field is used
as typed.

**Steps.** Pure, every refusal before `edit()`:
1. The finder over the selection; keep only the LOOSE-TENONED joints (§3). None: refuse `LOOSE_AGAIN_NOTHING` (`Nothing to loose-tenon
   again: none of these joints has loose-tenon mortises.`, copy draft).
2a. **One old mortise in two joints** (two rails butting one stile face side by side, the mouth overlapping both contacts) refuses the
   whole action, `looseAgainShared` (copy draft), before any planning, as `biscuitAgainShared` does (code review M8: the fixed point
   cannot keep it for one joint and strip it for the other).
2. The shared-storage refusal (C9, biscuits' `sharedOutsideSelection`): a written part whose mortise list is shared with an UNSELECTED
   world part (a Shape user or another placement) refuses, in loose-tenon words (`looseAgainShared(part, other)`, copy draft).
3. The FIXED POINT (biscuits' C3, `buttAgainPlan` step 5): plan on the trial document (the original with the old mortises of joint set J
   removed, through `withMortises`, the ONE writer, PER STORAGE GROUP as biscuits' `withoutSlots`, so a Shape's users and every
   placement of a stored part agree; and, as biscuits' `assertCovers`, every stripped part is in the final plan or the planner throws) with `looseTenonPlan(trial, ids, f, { only: J, fieldsFor })`, which plans only J and
   takes each joint's kept Thickness and per-side Depth from `fieldsFor` (§6). If it SKIPS a set K, put K's old mortises back into the
   trial, take K out of J, plan again; stop when nothing more is skipped (J only shrinks). So every new mortise is confirmed with the kept
   old ones present, and the one-target, link and ASSERTION checks see the final document.
4. The note: `Loose-tenoned N joints again.` and per kept joint `Skipped A – B: <reason> — its old loose tenons are kept.` (copy draft);
   every joint kept: the note, no `edit()`, no undo entry.

A whole-action refusal from the planner (a Count outside 1..24, a link or definition rule) refuses the whole action, as today.

## 5. Remove loose tenons

`removeLoosePlan(doc, ids)` walks as Remove biscuits does (`removeDrop`), NOT through a refusing finder (builder check 1: a lean, a
part no longer offered, or two parts no longer touching would otherwise leave one-at-a-time removal as the only way). Its set is the
union of (a) every mortise of a RECOGNISED loose pair (`looseTenonJoints`) with either part selected, both halves; and (b) on the
selected parts, every loose candidate in a contact `buttJoints` offers (§3), when the finder does not refuse (a refusal only drops (b),
never the action). A joint is counted once for the note. Accepted limit (builder check 4, C7): a half whose pair is BROKEN and whose
mouth is no longer in any contact (a rail moved along a stile) is found by neither; it stays an ordinary mortise, removable from
Properties (no longer locked: it is unpaired), and a test pins the limit. None found: `LOOSE_REMOVE_NOTHING` (copy draft); the
shared-storage refusal (step 2); then each written part's list without them, through `withMortises` per STORAGE group (so a Shape's users
and every placement of a stored part stay in agreement, as `removeBiscuitsPlan`). Note: `Removed N loose-tenon mortises from M joints.`
(copy draft). ONE undo entry. A claimed (cut-tenon) mortise is never in the set (§3).

## 6. Code shape

- `looseTenons.ts`: `mortisesInContact(flat, side)` (§3), exported for the planner and the panel's visibility test.
- `looseTenonPlan.ts`: `looseTenonPlan` gains an optional 4th argument `opts?: { only?: (j: ButtJoint) => boolean; fieldsFor?: (j:
  ButtJoint) => { thickness: number | null; depths: [number | null, number | null] } }`, applied right after the finder: `only` drops
  other joints before any skip (an unrelated joint in the selection is not looked at); `fieldsFor` supplies the kept Thickness and the
  per-side half-depth where the action's field is Auto (a typed field wins). Without `opts`, byte for byte as today.
- New `looseAgain.ts` (its own module, as `looseTenonPlan.ts` is, so `looseTenons.ts` stays a leaf): `looseAgainPlan(doc, ids, f)` and
  `removeLoosePlan(doc, ids)`, plus `looseJointsInSelection(doc, ids): number` for the panel.
- Store: `looseTenonAgain(fields)` and `removeLooseTenons()`, ONE `edit()` each, refused when exploded (inv 47) or gesturing, as
  `looseTenonButts` is.
- Panel `LooseTenons.tsx`: two buttons below Loose tenon the joints, shown only when `looseJointsInSelection > 0`; the same note area.
- Copy: every string in `looseTenonText.ts` (drafts, to a copy review follow-up).

## 7. Tests (the planner's matrix, on the loose-tenons round's fixtures)

- Again on an unchanged door frame: the new mortises equal the old (same ids aside) — Again is idempotent on an untouched joint; and
  on a corner joint the corner rule shortened (the carcase with a divider): Again twice leaves the same depths.
- Two rails butting one stile face with one old stile mortise overlapping both contacts: Again refuses `looseAgainShared`.
- A tenoned apron whose rect tenon is FAULTED (made too long): its leg mortise is untouched by both actions (C6).
- Remove with a leaning part in the selection: the loose pairs are still removed. The accepted limit (C7): a rail moved along its
  stile so the stile's half leaves the contact: Remove takes the rail's half, the stile's stays, unlocked.
- Again after a rail is made wider: the row is re-centred and re-counted, thickness and depths kept; the pairs recognised.
- Again with a typed Thickness: used. With a joint the re-plan must skip (a typed Count too large): its old mortises kept, named.
- Again and Remove never touch the tenoned stool's mortises (cut tenons): a mixed selection of a loose-tenoned frame and a tenoned
  apron leaves the apron's mortises byte for byte.
- Remove: both sides' mortises gone, one undo restores; a lone half (one side removed by hand) is removed too.
- Shared storage: a Shape user outside the selection refuses both actions; a whole linked pair selected works.
- Mirrored instance and a definition placed twice, as the planner's tests.
- Panel: the buttons appear only with a loose-tenoned joint selected; each makes one undo entry.
- Mutation: drop the claimed-mortise exclusion → the stool test fails; drop the fixed point → the kept-joint test fails.
- Browser (the user's Chrome, dev server): door frame → resize a rail → Again; Remove; a mixed frame-and-apron selection.

## 8. Calls (Claude's, 2026-12-01)

- **C1** Thickness and Depth Auto keep the old (the tenon stock and the machine depth the user chose; Biscuit again keeps the size). Cost:
  a user who wanted fresh sizes types them.
- **C2** Width and Count Auto re-derive (they follow the run a resize changed). Cost: a hand-typed Width or Count from the first plan
  is not remembered (nothing about it is stored); typing it again restores it.
- **C3** A skipped joint keeps its old mortises (fixed point). Cost: a planner run per round of skips.
- **C4** Joints by CONTACT, not by the recogniser. Cost: a stray hand-placed blind mortise in a contact (no cut tenon, not paired) is
  treated as a loose half and replaced or removed; it was already blocking a fresh plan there (`already joined`).
- **C5** Remove takes both sides. **C9** Shared storage outside the selection refuses (biscuits' rule).
- **C6** A joint with a stored rect tenon on either contacting end is never touched, seated or not. Cost: a user who really wants to
  replace a broken mortise and tenon with a loose tenon removes the tenon first.
- **C7** Remove's accepted limit (above). Cost: one Properties click per stranded half; fixing it would need a stored pairing (G4).
- **C8** One mortise in two joints refuses Again (as biscuits). Cost: the user selects one joint at a time, or removes and re-plans.
- Builder check 2026-12-01: questions 1–5 settled as above (1 → Remove's walk; 2 → C8; 3 → Depth re-derives; 4 → C7; 5 → C6); the
  per-storage-group strip and the cover assertion copied from biscuits.

## Amended (build) — 2026-12-01

The build and its final review found places where this text disagrees with itself; the code follows the builder-check settlements,
and these lines govern over the sections above:

- **LA-R1 (C1, §6, §7):** only **Thickness** Auto is kept; **Depth** Auto re-derives (builder check 3). §8 C1's "Thickness and Depth"
  and §7's "thickness and depths kept" are superseded. The planner option is `thicknessFor(j)`, not `fieldsFor` with depths.
- **LA-R2 (§3):** the reader is `looseOldMortises(j, claimed)` with `claimedMortises(flat)` in `looseTenons.ts`, not
  `mortisesInContact(flat, s)`. The claim exclusion is unreachable through `buttJoints` (Add tenon grows a rail INTO its stile, so a
  cut-tenoned joint is a box overlap, never an offered contact); C6 is the rule that bites.
- **LA-R3 (§4 step 2):** the shared-storage refusal is `looseAgainLinked(part, other)`; `looseAgainShared(holder, a, b)` is C8's
  one-mortise-in-two-joints refusal (§4 step 2a).
- **LA-R4 (§5):** Remove returns `{ parts, mortises, joints }` and is written by `applyRemoveLoose`; `looseJointsInSelection` counts
  the joints even when the shared-storage refusal applies (the buttons stay; pressing one says why).
- **LA-R5 (§7):** the corner-rule idempotency test runs on `plumbTable(true)` (centred aprons, the legs' mortises shortened to
  11/16"), not the divided carcase, which has no corner (final review M1).
