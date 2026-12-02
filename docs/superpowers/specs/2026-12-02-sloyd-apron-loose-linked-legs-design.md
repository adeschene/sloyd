# Sloyd — loose-tenoned aprons on LINKED legs (fu 931)

Date: 2026-12-02. Status: APPROVED 2026-12-02 ("approved, go ahead with the plan"); built with rulings L1-a–L1-e and L2-a (fu 931's Status, `docs/invariants.md` inv 66) and DEPLOYED as `73fa454d`. No schema change.

The owner picked approach 1 below ("apron-only union and reuse") and said "use your best judgement". Every decision not stated by
the owner is marked **(Claude's call)** with its reason.

## 1. Intent

Linked legs are the common way a table's legs are made: one Shape, four users. Add apron's `Loose tenon` joint refuses them today
(`apronLooseLinked`, fu 674's Ruling T1-b). THE loose planner's step 9 (`oneTargetPerGroup`) needs every user of a Shape to get the
same mortises, and one apron at a time never gives that. Dowel and tenon aprons already work on linked legs: the leg's new holes go
into the Shape for every user, with a link note, and a later apron whose hole lands exactly on one of them REUSES it (aprons spec
§6.1). This round gives loose aprons the same behaviour.

Success: on a table whose four legs are linked, adding the four loose aprons one at a time works. On legs linked as copies turned
0/90/180/270, so every leg's two inward faces are the same two local faces, every shared mortise ends up used. Otherwise the unused
ones sit on outside faces and the link note names them, as dowel aprons' holes do today.

**What the builder check found, and why the depth is capped (Claude's call).** A union puts the OTHER leg's mortise on this leg
too. Full-depth loose mortises (1-1/16" on a 1-1/2" leg) from two faces of one leg meet inside it, whether the faces are opposite or
adjacent, so without a cap even the first apron would refuse. Dowels escape this through their stagger search; loose aprons have
nothing similar. So on linked legs Add looks for the DEEPEST grid depth at which the whole union stands clear (§4 step 3), the same
depth on the apron side (the planner's typed Depth is one half-depth for both sides). On the test table that is a 1/2"-a-side tenon
(1" long) instead of 1"-a-side. The readout shows the real size, and Loose tenon again can change it.

## 2. Goals, non-goals, anti-goals

**Goals**
- G1. Add apron's `Loose tenon` joint works when either leg, or both, is a user of a Shape. The leg mortises are written into the
  Shape (a UNION, every user getting them), with `apronMortiseLinkNote` for each other user.
- G2. A planned leg mortise that EXACTLY matches an unpaired mortise the leg already has is REUSED, not cut twice. A non-matching
  mortise in the way refuses.
- G3. Fit the apron again works on linked legs. Its closure already walks shared mortises; this round pins it with tests, the
  final review's fu 932 M7.

**Non-goals**
- Loose tenon the joints, Loose tenon again and Remove are unchanged. THE planner keeps its step 9 refusal for linked parts.
  **(Claude's call, from the owner's pick of approach 1:** changing a rule that the biscuit and spline planners share is a separate
  decision.)
- Legs that are copies of a DEFINITION (an assembly placed twice) still refuse. Their storage is shared by placement, and the
  planner's definition rules (`outsideDefinition`) are out of scope. The refusal is reworded for copies alone (§5).
- Raked legs, Generate and joinery (fu 674's and fu 905's residue).

**Anti-goals**
- A second loose layout. The mortises still come only from `looseTenonPlan` (inv 71).
- A mortise cut twice in one place, or a reused one that differs in Domino size, material or ends from what the plan wanted.
- Pairing by proximity. The result is asserted through `looseTenonJoints` (inv 71).
- Any change to a document without a Shape-linked leg. Add on unlinked legs must be byte for byte as before (the fu 674 tests
  stand).

## 3. Approaches (the owner picked 1)

1. **Apron-only union and reuse (PICKED).** Plan on a trial where the two legs stand alone; reuse exact matches; write the union
   into the Shape.
2. **Union and reuse inside THE planner, for every loose action.** Broader: it reverses step 9's refusal for Loose tenon the
   joints too.
3. **A smarter refusal only.** Cheap, but it doesn't deliver.

## 4. Add apron on linked legs (G1, G2)

`loosePlan` (aprons.ts), after the frame and before the planner:

1. **Definition copies still refuse.** A leg whose part is placed more than once through a definition (its `storageKey` is shared
   with another world occurrence) refuses `apronLooseLinked` (reworded, §5), whether or not it is also a Shape user (builder check
   Q5). A Shape user outside such a definition passes on.
2. **The trial stands each leg alone.** Each Shape-user leg is made a plain part in the trial: its resolved self, `shape` dropped,
   placement unchanged (the store's `unlinkBoards` does the same through `plainOf`). The apron is inserted as today.
   - **Reuse candidates:** each leg's mortises that are blind, step-free, in NO `looseTenonJoints` pair at that leg's occurrence,
     not claimed by a seated cut tenon (`claimedMortises`), AND whose mouth overlaps this joint's contact (`looseOldMortises`' test,
     builder check Q3). These are removed from the trial leg, so the planner never sees them. **(Claude's call:** otherwise step 8
     skips the joint as `would meet`, before any reuse could happen.) Every other unpaired mortise stays in the trial as an
     obstacle.
   - **Paired mortises stay.** A mortise of the leg that another apron uses stays in the trial, so the planner sees it and keeps
     clear (the corner rule, T1-a).
3. **Plan, then search depth only if the union faults.** First plan at Auto Depth (`looseTenonPlan` with `only`, all or nothing,
   as today). Write the union (step 4) and judge it (step 5). If the union faults, re-plan with a TYPED Depth, from the Auto one
   down by grid steps to the planner's `3/8"` (9 mm) floor; the first depth whose union stands clear wins. If none does, refuse
   `apronLooseLinkedMeet(<leg>)` (new; §5). A Domino is never shortened (C12): a Domino apron whose union faults refuses with that
   sentence at once. **(Claude's call:** the search is over the planner's own typed input, so the layout is still THE planner's
   (inv 71). A leg with no Shape is never searched, so it stays byte for byte as fu 674.)
4. **The write: one leg at a time,** the dowel branch's order, on a document that starts as the REAL document plus the apron:
   - For each planned leg mortise, an existing mortise of that leg's CURRENT world occurrence that matches it EXACTLY is REUSED and
     nothing is appended. Exactly means the same flags, `long`/`short`/depth and station/inset to 1e-9 (`mortisesAgree`), and the
     same `domino`, `material` and `ends`.
   - Otherwise the planned mortise is APPENDED through `mapWorld`, which lowers it into the Shape.
   - The second leg is read after the first leg's write, so two legs on one Shape see each other's new mortise. On turned copies
     that is the reuse case.
5. **Judged on the final document, before anything is returned:**
   - `mortiseFaults` on every mortise the write added to ANY world part, the other users of each Shape included, since an image can
     meet another apron's mortise on a link-mate. A fault fails this depth (step 3).
   - With no depth clearing, the refusal names the cause. If the only fault at the Auto depth is a reuse candidate that didn't
     match exactly, refuse `apronLooseDifferentMortise(<leg>)` (new): `<Leg> already has a different mortise there — remove it
     first.` (the shape of `apronDifferentHoles`). Otherwise refuse `apronLooseLinkedMeet(<leg>)`.
   - The recogniser assertion: every apron end mortise must be in a `looseTenonJoints` pair with its leg, else
     `apronLooseUnpaired`.
6. **The plan's `legs`:** one entry per storage target with its FULL final mortise list (`legsByTarget`, as today). `notes`:
   `apronMortiseLinkNote` for each other world part whose resolved mortises changed (as today).

Undo and hardware are unchanged: ONE `edit()`, `newTypes` in it.

## 5. Copy (drafts, to a copy review)

- `apronLooseLinked` now applies to definition copies only: `<Leg> is a copy that shares its mortises with the other copies, so a
  loose-tenoned apron would cut the same mortise in each — make it unique first.`
- `apronLooseDifferentMortise(<leg>)`, new: `<Leg> already has a different mortise there — remove it first.`
- `apronLooseLinkedMeet(<leg>)`, new: `<Leg>'s linked copies would get mortises that meet inside it, even at the shallowest loose
  tenon — turn the copies so their inside faces match, or unlink it.`

## 6. Fit the apron again (G3)

`usedLooseMortise` already excludes a mortise paired outside the closure, and the closure walks storage keys (`mkeyOf`), which are
shared on a Shape.

**One fix (builder check Q4).** On turned copies, one stored mortise can serve BOTH ends of one apron, through two legs. `claim` then
returns the same member for the second end (`by === p`), so no agreement check runs and the second end's planned mortise is silently
dropped. Now, when a member claims a key it already holds, the two plans must agree (`mortisesAgree`); otherwise Fit refuses
`apronClosureDisagrees`, naming the apron.

Pinned by tests:
- **Fit on turned-linked legs:** move a leg and Fit. The shared mortise moves for every user. An apron using it through ANOTHER leg
  joins the closure; if it would need it in a different place, Fit refuses `apronClosureDisagrees`, exactly as dowels do.
- **A fitted linked apron writes nothing.**

If a test shows the closure misses a loose member (the pool, M7), fix it there.

## 7. Docs

- Inv 66's LOOSE clause in full and condensed: linked legs, union and reuse.
- Fu 931 closed for Shape links; definition copies stay open.
- Fu 932 M4 closed (two legs linked only to each other now go through the union).
- Module map.

## 8. Verification

- **Unit tests:**
  - On a new fixture with the four linked legs turned 0/90/180/270 (builder check Q2; `turnedLinkedTableDocument`, which turns only
    the right legs by 180, lines up the X faces alone):
    - four aprons one at a time, every leg mortise used, aprons sharing stored mortises;
    - the capped depth (1/2" a side, pinned);
    - the link notes;
    - one undo per Add.
  - On `turnedLinkedTableDocument()`: four aprons; each leg ends with 3 mortises, one unused on an outside face.
  - On `linkedTableDocument(true)` (unturned):
    - four aprons;
    - each leg ends with 4 mortises, 2 of them unpaired on outside faces;
    - the notes name them.
  - Two legs linked only to each other.
  - A Domino apron on linked legs whose union faults refuses `apronLooseLinkedMeet`.
  - Fit: one apron using one stored mortise at both ends, a leg moved sideways: `apronClosureDisagrees`.
  - A different mortise in the way refuses (an unpaired mortise of another size at the spot).
  - A Domino apron reusing a shop-made orphan refuses (it isn't an exact match), and one reusing a same-size Domino orphan reuses
    it.
  - A definition copy still refuses, with the new words.
  - Fit on linked legs: closure, disagreement, and writes-nothing.
  - Every fu 674 test unchanged.
- **Browser check** on the dev server: a linked turned table, four loose aprons, the link notes, a Fit.
