# Sloyd — Linked parts at a shop-made corner: the face rule and one width per linked set (fu 951)

Date 2026-12-05. **No schema change** (rollback free). Follows the shop-made corner stagger (fu 947,
`2026-12-04-sloyd-shop-made-corner-stagger-design.md`), loose tenons over linked legs (fu 938, `2026-12-02-sloyd-loose-linked-legs-design.md`)
and the Domino face rule (fu 936, `2026-12-02-sloyd-domino-linked-faces-design.md`). Approach picked by the user 2026-12-05 ("go with 1":
fu 936's face rule for shop-made typed-2 joints, and where the offset does not fit, every joint into the linked set narrowed to one width).
Calls marked *Claude's call* are Claude's under that pick.

## Why

fu 947 made a framed table with Rows TYPED 2 join 8 of 8 when unlinked: it staggers the later joint at each corner (tier 1), and narrows
Auto-width tenons where the run is too short (tiers 2, 3). On linked parts it refuses both. `unstaggered(b)` stops any stagger on a part
whose storage another world part shares. `narrowable` stops narrowing a joint with an entry on such a part (final review C1: a narrowed
mouth on one Shape user left its mate's, and the union kept both, unpaired).

Measured 2026-12-05 on `looseTenons.cornerStagger.test.ts`' `railTable` (1-1/2" legs, four rails, rails 3"–12" wide, 1" and 1-1/2"
thick, T 1/4" and Auto):

| Table | Today |
|---|---|
| Unlinked | 8 of 8 at every width |
| Linked LEGS (one Shape; turn 0, half-turned, quarter-turned) | 4 of 8 at every width |
| Linked RAILS in pairs, legs unlinked | 8 of 8 at 7"–8" (tier 1); 4 of 8 at 3"–6" and 9"–12" |
| Both linked | 4 of 8 at every width |

**Cause at 9"–12"** (not measured before). Auto puts two tenons per row along the run there (N = 2), and at the full 2" width they fill
it. So the unlinked plans join only by narrowing (tier 3: 1-3/8" at 9", 1-1/2" at 10", 1-5/8" at 11", 1-7/8" at 12"). That is the same
cause as 3"–6": narrowing is required, and it is refused on a shared part.

**The spike** (2026-12-05, reverted; `docs/superpowers/plans/951-spike/`: the diff, the probe, the results). It switched on:
- fu 936's face rule for typed-2 shop-made entries on Shape users;
- ONE width for every typed-2 Auto-width shop-made joint with an entry on a Shape user.

It searched that width down from 2" by 1/8" for the largest giving 8 joints, fault-free, with no STRAY (a Shape mortise that no user
pairs). The result: **every case 8 of 8, fault-free, 0 strays**, at the width the unlinked plan uses. That held for linked legs (turn 0,
half-turned, quarter-turned), linked rails, and both; widths 3"–12"; both rail thicknesses; T 1/4" and Auto. The widths: 3" 3/4", 4"
1-1/8", 5" 1-3/8", 6" 1-3/4", 7"–8" 2", 9" 1-3/8", 10" 1-1/2", 11" 1-5/8", 12" 1-7/8". The search ran over plan outcomes, so it is a
measurement only; the product rule below is closed form.

Success: a woodworker who links the legs (or the rails, or both) of a framed table and types Rows 2 gets every corner joint wherever the
same table unlinked gets them. Each tenon matches its mortises on every link-mate, and no Shape carries a mortise that no user pairs.

## Goals, non-goals, anti-goals

- **Goal:** on the matrix above, 8 of 8, fault-free, no stray, at the spike's widths.
- **Known and accepted differences from the unlinked plan** (*Claude's calls*, listed for the user):
  - **Depths.** On linked legs the union puts mortises on opposite faces at one station, and fu 907's even split shortens both (measured
    today at 8": 11/16" against the unlinked 1-1/16"). Linking already does this today; this round does not change it.
  - **Which tenons sit off-centre.** The joints into the legs' thickness faces are offset, not "the later joint at each corner".
  - **Widths.** The width is one per linked set (the narrowest any corner needs), so a corner that alone could take a wider tenon gets
    the set's width. On the measured tables this is the unlinked width.
- **Non-goal: a definition's copies** (shared storage, no Shape). The planner does not union them (fu 938's target is the Shape only).
  They stay as today: no stagger, no narrowing, today's skip and words. A new follow-up (ask first).
- **Non-goals kept from fu 947:**
  - anything but typed Rows 2 (fu 949) and head-on pairs (fu 950);
  - Dominos: their rules and fu 936's face rule for them are unchanged;
  - a typed Width is never narrowed, though the face rule still offsets it;
  - a stored mortise is never moved or narrowed;
  - tilted blockers;
  - recognition, drawing, weight, cut list, Plans, hardware and the success note.
  - **Add apron** (`rows: null`, Auto) and its `noStagger` / `offsetFaces` options are untouched.
- **Anti-goals:**
  - a stray mortise on any Shape;
  - a width or shift found by searching over `mortiseFaults` (inv 71: the numbers are closed form; step 8 only confirms);
  - a joint shifted into a definition's storage (Q6 below).

## Approaches

1. **The face rule plus one width per linked set (chosen, the user's pick).** As fu 936 does for Dominos: on a Shape user, a typed-2
   shop-made joint into a `thickness` face is offset by `ceilGrid(W + TOUCH)`. Where that offset does not fit the run, every such joint
   of the linked set narrows to ONE width at which it does. Each face is consistent on every user, whatever the order of actions.
2. **Coupled classes reusing fu 947's tiers** (Claude's first draft of this document, withdrawn after the builder check). Joints whose
   entries are twins on a Shape move as one. Withdrawn because:
   - the union's opposite-face mortises make every station look blocked at full depth;
   - a class's own twins block it;
   - tier 3's partner differs at each corner, so the classes do not close;
   - patching those lands on approach 1.
3. Words only. Rejected by the user's pick.

## What (all in `looseTenonPlan.ts`)

**A. The face rule for typed-2 shop-made joints.** fu 936's loop (before step 7) today offsets a Domino entry on an `offsetFaces` part or
a Shape user (`shared`) entering a `thickness` face. It now also offsets a SHOP-MADE entry whose joint is in `typed2`, on a Shape user
only.
- *Claude's call:* not on `offsetFaces` parts. Those come from Add apron, whose rows are Auto, so the case cannot arise; it is left
  unwidened on purpose.
- The shift is `run.prefer * ceilGrid(Wj + TOUCH)`, where `Wj` is the joint's width after B (its `long0`, or the set's `W'`). It goes
  into `fixedShift` and is kept through every skip, as fu 936's.
- Off the usable run (`boundsOf`, which widens for a narrowed joint) the joint stays centred, as fu 936 final review I1. Step 7 and step 8
  then refuse only what really meets, in today's words.

**B. One width per linked set.**
- **The set.** A SET is a connected component of the live joints that are typed 2, shop-made and Auto width (`autoWidth`). Two such
  joints are connected when they have entries on users of one Shape.
- **The candidates.** Each set takes ONE width `W'`, the largest of:
  - the set's smallest Auto `W`, then that less `2k / r.per` for k = 1, 2, …, down to `2T`;
  - for a joint whose own `W` differs from the smallest by an ODD number of grid steps, only `W'` values an even number of steps below
    its own `W`, so its mouth's start stays on the grid about its centre (fu 947 fix round 1). If no `W'` suits every member, the set is
    not narrowed (today's path).
- **The test.** `W'` must pass a CLOSED-FORM test (the builder writes it from `staggerProbe`'s interval arithmetic; never `mortiseFaults`):
  - (i) every member the face rule offsets keeps its offset stations inside the run (`boundsOf` at `W'`);
  - (ii) on every Shape target, every offset station clears every centred SQUARE station of the set by `TOUCH`. Head-on (opposite-face)
    stations are NOT blockers here; fu 907's even split handles them in step 7.
  - (iii) at every corner a member meets inside a part that is NOT shared (linked rails, unlinked legs), fu 947's tier 1 finds a
    stagger at `W'`, judged at `h0`.
- **No narrowing when not needed.** The first candidate is the unnarrowed width, so at 7"–8" nothing narrows.
- **Recording.** `W'` goes into a new `fixedWidth` map (joint → `W'`), read wherever `width` is (the reset at the top of `corners()`,
  `boundsOf`, the face rule). Like `fixedShift`, it is set once and not cleared by `skipTaken`. *Claude's call:* it depends only on the
  set's own runs.
- A narrowed set never takes fu 947's tier 2 or 3 on top (`narrowable` stays false for a Shape member). Its corners in unlinked parts
  still take tier 1 (iii).

**C. Gates.**
- `unstaggered(b)` stays as it is: a Shape user's corner is handled by the face rule, never by fu 947's tier 1.
- **Q6:** fu 947's tier 1 now ALSO refuses when ANY entry of the later joint (either side) is on a part shared WITHOUT a Shape (a
  definition's copy), because a shift moves both sides of a joint (`x = x0 + shift·dir`). This closes a latent gap in fu 947.
- The skip's `{ shared }` cause (fu 948 (a)) is unchanged in words. It now fires only where B's test failed, or on a definition copy.
- **Recording C1's case:** linked rails are now narrowed, as ONE set, and step 8 confirms. A Shape whose two users' tier-1 shifts differed
  would carry two mortises: overlapping ones fault in step 8 (the later joint is skipped, as today), and non-overlapping ones are a spare
  on each user, never a stray. The anti-goal test checks this.

**D. `staggerProbe` on a Shape target** (builder check Q5(b)). `onPart()` is keyed by `targetOf` (`shape:…`), but `staggerProbe` looks
up `onPart().get(b.id)`. On a Shape user it therefore finds nothing and returns null. B's tests must read a Shape target's entries
through `mOn` on its representative. The builder decides whether that is a fix to `staggerProbe` or a separate helper. A non-Shape
target must stay byte for byte as before.

**E. When nothing fits.** Today's words: step 7's `would meet …`, fu 947/948's no-room skip, or fu 936's. No new sentence, so no copy
review is owed unless the builder finds a case the existing words misstate (then a follow-up).

## Readers this touches

- **Loose tenon the joints:** the matrix.
- **Loose tenon again** (`looseAgain.ts`): plans the union. Its closure (`looseAgain.ts` 136–144) and outcome check (174–186) already
  KEEP a joint whose re-plan would lose an exact twin (fu 941). A re-planned subset computes its own set width, so it may differ from the
  first plan's: fu 941 then keeps it and names it. *Claude's call:* accepted, as fu 947 accepted Again not keeping a narrowed width. Pin
  two cases: Again over a whole set (re-made), and Again over one joint of a narrowed set (kept and named, or re-made at the same width).
- **Add apron, Dominos:** untouched.

## Tests and checks

Unit (a new `looseTenons.linkedCornerStagger.test.ts`):
- **The matrix:** linked legs (turn 0, half-turned `turnedLinkedTableDocument`, quarter-turned `quarterTurnedLinkedTableDocument`),
  linked rails in pairs, and both; rails 3"–12" by 1", 1" and 1-1/2" thick; T 1/4" and Auto.
  - Every case: 8 of 8, fault-free, and no STRAY (a Shape mortise no user pairs; the probe's `strays` in the spike directory).
  - Pin every width (the spike's table). Pin the shifts at 4", 8" and 9" (numbers from the code, cross-checked by hand against
    `ceilGrid(W' + TOUCH)`).
- **Byte for byte:**
  - every unlinked test and snapshot unchanged;
  - a linked Rows-Auto, Rows-1 and Domino matrix snapshot taken on master before the change, unchanged after.
- **Re-baselined on purpose, named:**
  - `looseTenons.cornerStagger.test.ts`' "a LINKED turn-0 Rows-2 table at 8": master's plan" snapshot;
  - the C1 block ("narrowing is never tried on a joint with an entry on a LINKED … part"): it now joins 8 of 8, stray-free;
  - "4" rails, only Rail 0+1 linked": pin what the new rule gives;
  - any `looseTenons.linked.test.ts` / fu 942 I2 Rows-2 shop-made test whose offsets change under the face rule (see the user's question
    below). Each named in the plan before it is touched.
- **Definition copies:** a table whose legs are a definition's copies plans exactly master's plan. Q6: a joint whose far side is a
  definition copy is never tier-1 shifted (build the case; it must fail on master or in the mutation).
- **Again:** the two cases above.
- **Mutations:**
  - drop the face-rule widening (linked legs → 4 of 8);
  - drop B (3", 4" and 9" linked → 4 of 8);
  - narrow each joint separately instead of one per set (find the stray or fault it makes; if none can be found, say so and drop it);
  - drop the even-step rule (a start off the grid);
  - drop Q6's gate (the definition case);
  - make test (ii) count head-on stations (the widths drop below the spike's).

**Browser** (dev, the user's Chrome): duplicate `Linked loose table (unturned)`, rails 4" wide, Rows 2. Loose tenon the joints → 8
joints. X-ray two corner legs (the thickness-face tenons sit off-centre and narrowed, the same on every leg). Then 8" rails: 8 joints,
full width. By eye owed to the user.

**Docs:** inv 71's fu 936 clause gains "and typed-2 shop-made joints on Shape users, one narrowed width per linked set" (full in
`docs/invariants.md`, condensed in CLAUDE.md); fu 951 closes; a new follow-up for definition copies.

## The user's question (from the builder check)

**Always offset, or only when needed?** fu 936's rule offsets the thickness-face joints whether or not anything meets them. For
Dominos that was chosen so every link-mate agrees whatever order the joints are made in.
- **Always (recommended):** a linked table whose side rails are joined in a later action still fits. The first action already left the
  thickness faces offset, so the second action's centred mortises clear them. Cost: a linked Rows-2 table that joins everything today
  (e.g. only two rails, no corner) gets its thickness-face tenons moved off-centre, and those existing tests are re-baselined.
- **Only when needed:** plan as today, and apply A and B only when a Rows-2 shop-made joint on a Shape user would be skipped. Today's
  plans stay byte for byte. Cost: joining the front and back rails first, then the sides, can still skip the sides, because the stored
  centred mortises cannot move.

## Left to the builder

The closed form of B's test (from `staggerProbe`'s intervals); where the set computation lives; the D fix's shape; the pinned shifts;
helper names.
