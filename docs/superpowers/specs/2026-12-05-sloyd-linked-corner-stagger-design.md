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
  - ~~a joint shifted into a definition's storage (Q6 below).~~ *Withdrawn during execution (Amendments, item 1): master never
    shifted into a definition's copy inconsistently; the gate only cost joints.*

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
- The shift is `run.prefer * ceilGrid(Wj + TOUCH)` (*amended: DOWN a vertical run for shop-made joints, `faceDir`; Amendments,
  item 4*), where `Wj` is the joint's width after B (its `long0`, or the set's `W'`). It goes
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
    not narrowed (today's path). *Amended (Amendments, items 2 and 3): one NOMINAL `W'`, each member on its own parity; a set no
    width passes stays CENTRED.*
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
- ~~**Q6:** fu 947's tier 1 now ALSO refuses when ANY entry of the later joint (either side) is on a part shared WITHOUT a Shape (a
  definition's copy), because a shift moves both sides of a joint (`x = x0 + shift·dir`). This closes a latent gap in fu 947.~~
  **WITHDRAWN during execution** (Task 5, the controller's ruling; Amendments, item 1). Measured: the gap was not latent. On master a
  tier-1 shift into a definition's copies is either CONSISTENT (every copy takes the same mortises: side rails one definition placed
  twice, 8" rails, 8 joints, fault-free, no stray) or the whole action REFUSES (a turned copy: `… are linked, but their joints would give
  them different mortises — unlink them first.`). The gate only cost joints (that 8" table: 4 against master's 8). Definition copies
  now plan at least master's plan (84 layouts measured equal, skip words included; linked-leg tables with definition-copy rails are
  handled by the final review's fix wave, Amendments item 10). Test (iii) still refuses a later joint on a
  definition copy (a set judged against one stays centred); that and the turned copy's refusal go to fu 952.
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
- **Definition copies:** a table whose legs are a definition's copies plans exactly master's plan (*amended:* AT LEAST master's plan,
  Amendments items 1 and 10). ~~Q6: a joint whose far side is a
  definition copy is never tier-1 shifted (build the case; it must fail on master or in the mutation).~~ *Amended:* Q6 withdrawn; the
  cross-boundary cases (side rails one definition placed twice, 8" and 4" rails) pin master's plan, and re-adding the gate turns them
  RED.
- **Again:** the two cases above.
- **Mutations:**
  - drop the face-rule widening (linked legs → 4 of 8);
  - drop B (3", 4" and 9" linked → 4 of 8);
  - narrow each joint separately instead of one per set (find the stray or fault it makes; if none can be found, say so and drop it);
  - drop the even-step rule (a start off the grid);
  - ~~drop Q6's gate (the definition case);~~ *amended:* RE-ADD Q6's gate (both cross-boundary pins go RED);
  - make test (ii) count head-on stations (the widths drop below the spike's).

**Browser** (dev, the user's Chrome): duplicate `Linked loose table (unturned)`, rails 4" wide, Rows 2. Loose tenon the joints → 8
joints. X-ray two corner legs (the thickness-face tenons sit off-centre and narrowed, the same on every leg). Then 8" rails: 8 joints,
full width. By eye owed to the user.

**Docs:** inv 71's fu 936 clause gains "and typed-2 shop-made joints on Shape users, one narrowed width per linked set" (full in
`docs/invariants.md`, condensed in CLAUDE.md); fu 951 closes; a new follow-up for definition copies. *Amended:* fu 951 is marked
BUILT (not merged, not deployed); new follow-ups 952–956 (Amendments).

## The user's ruling (from the builder check)

**Always offset** (the user, 2026-12-05). The thickness-face joints of typed-2 shop-made joints on Shape users are offset whether or not
anything meets them, as fu 936 does for Dominos, so every link-mate agrees whatever the order of actions (side rails joined in a later
action still fit past the front rails). Accepted cost: a linked Rows-2 table that joins everything today has those tenons moved
off-centre; the tests that pin such plans are re-baselined, each named in the plan. The alternative (only when a joint would be skipped)
was declined: it leaves the later-action case skipping.

*Note (execution, not a change to the ruling):* the offset is still always applied, but for SHOP-MADE joints it now goes DOWN a
vertical run (`faceDir`; Amendments, item 4). The direction was this spec's detail (`run.prefer`), not the user's ruling.

## Left to the builder

The closed form of B's test (from `staggerProbe`'s intervals); where the set computation lives; the D fix's shape; the pinned shifts;
helper names.

## Amendments during execution (2026-12-05; the controller's rulings, recorded in the SDD ledger)

The code on branch `linked-corner-stagger` (`1d418a6c..623646df`) is the reference; these amend A–D above. Each: what, why, cost.

1. **Q6 withdrawn** (Task 5). *Why:* its premise ("unreachable on master", a latent gap) was measured false: master stays consistent
   across a definition's copies or refuses the whole action; the gate made a definition-copies table join 4 where master joins 8. The
   spec's own test line ("plans exactly master's plan") and the never-fewer goal outrank it. *Corrected at the final review:* the 84
   layouts did not cover linked legs with definition-copy rails, where definition copies planned fewer than master until item 10, and since item 10 they plan AT
   LEAST master's plan (one layout more), not exactly it. *Cost:* the turned-copy case is master's
   whole-action refusal again (the gate's HEAD gave 4); test (iii) still refuses a later joint on a definition copy, which leaves 6"
   mixed layouts at 4 where 8 is possible. Both go to fu 952.
2. **One NOMINAL width per set, each member on its own parity** (Task 4, fix round 1). The nominal `W'` steps down by ONE grid step;
   each member takes `at(j, W')`, the largest width at most its own `W` and `W'` an even number of steps below its own `W`, so members
   whose `W`s differ by an odd number of steps narrow one step apart and every start stays on the grid. *Why:* "if no `W'` suits every
   member, not narrowed" let the face rule offset the side joints into a 2-5/16" front rail's mortises (8 → 4 against master).
   *Cost:* two tenon sizes in one set (the cut list shows both).
3. **A set no width passes stays CENTRED** (Task 4, fix round 2; extends fu 936 final review I1). *Why:* offsetting a failed set
   skipped more (front 2-5/16", back 5", sides 7": 2 against master's 6). *Cost:* that set loses order-independence; dropping the
   fallback would join MORE on 808 one-action four-rail layouts and 128 mixed ones, but rounds 2 and 4 rely on it, so it is kept (fu 955).
4. **The offset goes DOWN for shop-made joints** (Task 4, fix rounds 4–5): `faceDir`, the ONE home of the direction. A typed-2
   SHOP-MADE face-ruled entry on a run with a vertical component goes DOWN the world; magnitude unchanged, `ceilGrid(W + TOUCH)`. A run
   with no vertical component keeps `run.prefer`; Dominos keep fu 936's (up). *Why:* up, the sides joined FIRST sat where a narrower
   front rail's centred mortise goes (aprons flush at the leg tops put narrow rails' mortises high): 320 two-action layouts fewer than
   master; down, 0 on every scan. *Cost:* Dominos and shop-made joints offset opposite ways; any fixed direction loses some order: down
   loses 10 layouts (sides first, then a 9" front with a narrow back), pinned as a KNOWN GAP (fu 953).
5. **Test (ii) counts STORED mortises** (Task 4, fix rounds 3–4): square ones as blockers like the set's centred entries, and a TILTED
   one (`tiltAlong` or `tiltAcross`) wherever it overlaps across, whatever its axis (the set then stays centred). *Why:* a later action
   was judged against planned entries only and offset into the earlier action's mortises (front and back first, then the sides: 2 + 0
   against master's 2 + 4; Again 0 against 4). *Cost:* the tilt clause is defensive under the down offset (no probed layout needs it;
   dropping it joins more on 156), kept as consistent with fu 947 and unpinned.
6. **fu 940's spares win** (`keepsSpare`, Task 4 fix round 3; the match factored as `sparePicks`). A shop-made joint whose CENTRED,
   full-width entries already match the spare mortises on every side that has them joins no set and is not offset: planned as before
   fu 951. *Why:* quarter-turned legs, front and back first: master re-used the union's spares, the narrowed and offset set matched none
   (2 + 0 against 2 + 2). *Cost:* such a joint stays centred, losing order-independence on that face.
7. **Coupling and the Shape-mate clearance** (Task 4, accepted deviation). A set's trial puts the members of sets NOT YET decided at
   their own `at(j, W')` (fu 947's tier 3, both joints of a corner at one width), and test (iii) also requires the later joint's
   stagger to keep its entries on every Shape target clear of every other joint's entries there. *Why:* without them linked rails on
   unlinked legs (two sets meeting only in the legs) skipped at 3" and 5"/11". *Cost:* order-dependent skips on exotic layouts.
8. **Test (ii) judges at FULL depth** (`h0`), never step 7's shortened depths. *Cost:* at equal joint counts some layouts end with
   narrower tenons than master (426 mixed, 154 partial-link, 224 front≠back; e.g. 2-5/16"|5"|7" sides at 1-3/4" against master's 2").
   Judging at shortened depths is fu 907 territory and risks the matrix; fu 954.
9. **A face-offset joint takes no tier 1 on its unshared side** (Task 3 review): its `fixedShift` stops fu 947's tier 1 there, as a
   Domino's does.
10. **Definition-copy rails on linked legs** (final review, Critical; the controller's ruling). Side rails one definition placed twice
   (turn 0 and 180) on linked, 180-turned or quarter-turned legs planned fewer than master (8" turn 180 refused the whole action where
   master plans 4; quarter-turned 3"–9" turn 180 planned 2 against 4). Two causes, two fixes: (a) `faceRuled` had no `definitionShared`
   exclusion (`linkedSets` and test (iii) had one): a typed-2 shop-made joint with an entry on a definition's copy is no longer
   face-ruled; (b) test (ii)'s blockers were only the set's own unshifted entries and stored mortises, blind to planned joints that stay
   centred OUTSIDE the set (a definition copy's, a typed-width or a Rows-1 joint's): every unshifted planned entry now blocks. *Cost:*
   definition copies plan AT LEAST master's plan, not exactly it (quarter-turned 8" turn 180: 6 against 4, fault-free, accepted); two
   layouts where the branch had planned MORE than master before the fix now plan master's plan (linked or turned 8" turn 0: 4, was 8;
   quarter-turned 4" turn 0: master's refusal, was 2). Not fixed, accepted and pinned: Again after a Rows Auto plan re-lays linked-leg
   mortises (fu 957).

Not changed: "always offset" (the user's ruling) and the matrix goal (8 of 8, fault-free, no stray, at the spike's widths). Measured
at the end (six scans against master: four-rail one action, front/back first, sides first, Again, mixed widths, partial links): 0
fewer except the fu 953 gap, 0 faults, 0 strays, 0 off-grid. Odd-sixteenth rail widths (2-15/16") start off the grid on master too
(fu 956, record-only).
