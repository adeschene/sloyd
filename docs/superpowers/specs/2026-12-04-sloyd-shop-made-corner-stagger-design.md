# Sloyd — Shop-made loose tenons at a corner: stagger, and narrow to fit (fu 947)

Date 2026-12-04. **No schema change** (rollback free). Follows the Domino corner stagger (fu 932 M3,
`2026-12-02-sloyd-domino-corner-stagger-design.md`) and doubled loose tenons (fu 902, `2026-12-01-sloyd-doubled-loose-tenons-design.md`).
Design APPROVED by the user 2026-12-05 ("Looks right, go ahead"). Approach picked by the user 2026-12-04 ("option 1": stagger shop-made rows as Dominos are, and narrow Auto-width tenons when the run
is too short for the stagger), then "use your best judgement": every call below marked *Claude's call* is that.

## Why

With Rows TYPED 2 and shop-made loose tenons, a four-rail table joins 4 of 8 (fu 947, found by fu 942 I2). At each corner leg the
side rail's two rows meet the front or back rail's two rows square inside the leg; the corner rule shortens both to clear, which
lands under `hMin` (3/8"), so the later joint is skipped (`would meet the Rail 0 – Front left joint's mortise`). Auto never hits it
(C10 falls back to one row); Dominos join 8 because a later Domino joint is STAGGERED along its run (fu 932 M3). Shop-made rows are
never staggered.

Measured 2026-12-04 (a scratch patch, reverted; unlinked 1-1/2" legs, four flush rails, Rows 2, thickness 1/4" and Auto): letting
the existing `staggerOf` move a shop-made later joint, judged at UNSHORTENED depths, joins **8 of 8, fault-free, every mortise at its
full depth** on 8" rails (1", 1-1/4", 1-1/2" thick); 3"–6" rails stay 4 of 8, because at the Auto width (2") the usable run (rail
width less two 1/4" stops) has no room to set a 2" tenon past another 2" one.

Success: a woodworker who types Rows 2 on a framed table gets every corner joint, with tenons moved past each other (and narrowed
where the rail is too narrow for full-width ones), each at full depth; where even that cannot fit, the skip says so in words that
name the cause and a remedy.

## Goals, non-goals, anti-goals

- **Goal:** where a SQUARE corner of two SHOP-MADE joints, the later one TYPED Rows 2, would skip the later one today, try (1)
  staggering the later joint at its width; failing that, the better of (2) narrowing it (Auto width only) and staggering, and (3)
  narrowing BOTH joints of the corner (when the earlier is planned in this action, Auto width) and staggering the later. Only when none fits, skip, in new words.
- **Goal:** byte for byte unchanged wherever a plan joins today. The stagger is tried only on a path that today ends in a skip.
- **Non-goal: anything but typed Rows 2.** Auto (doubled, or retried single by C10) and single-row joints keep today's paths byte for
  byte, including their skips (e.g. `looseTenons.plan.test.ts`' 1" legs with centred 1/2" aprons, 4 of 8). *Claude's call:* extending
  the tiers to single rows would join more tables but changes existing results; a follow-up (ask first). **Non-goal: head-on pairs**
  (fu 907's even split stays; `looseTenons.headOn.test.ts`' 3/4" middle side still skips); a follow-up (ask first).
- **Non-goal: linked or copied parts.** `unstaggered(b)` (a Shape's users, a definition's copies, `opts.noStagger`) stays as for
  Dominos: no stagger there, today's skip. So a LINKED turn-0 table with Rows 2 stays 4 of 8 (fu 942 I2's outcome). Record a
  follow-up (ask first), as fu 936/938 did for Dominos.
- **Non-goal:** Dominos (their rules unchanged: never shortened, never narrowed; fu 932 M3's stagger unchanged); a TYPED Width is
  never narrowed; an existing (stored) mortise is never moved or narrowed; oblique or parallel meets; tilted blockers (unavailable,
  skip as today); no change to recognition (`looseTenonJoints`), drawing, weight, cut list, Plans, hardware, or the success note.
- **Anti-goal:** a width or shift found by searching over `mortiseFaults` (inv 71: numbers are closed form; the decider only
  confirms). A search over WIDTHS whose test is the closed-form `staggerOf` is allowed (below). Any stagger or narrowing that step 8
  then faults is not accepted silently: step 8 skips as today.

## Approaches

1. **Stagger, then narrow to fit (chosen, the user's pick).** Gets wide rails to 8 of 8 at full width and full depth, and narrow rails
   (down to about 3") to 8 of 8 with narrower tenons. Most work; touches only step 7 of `looseTenonPlan`.
2. Stagger only. Wide rails 8 of 8; 3"–6" rails still skipped, in clearer words.
3. Say it up front: the skip names the cause and suggests Rows 1 or Dominos; no geometry change.

## What (all in `looseTenonPlan.ts`, step 7 `corners()`)

**Where a shop-made corner is tried.** Exactly where a pair of two SHOP-MADE entries would make today's step 7 return a skip:
- (a) the planned-pair judgement (`for (const [p, q] of pairs)`): `too` (an entry under `hMin` after C9) or the pair still meets.
  The later and earlier joints are the blamed pair's (fu 942 I2's `blamed` when `blameSetter`, else `p`, `q`'s), as today.
- (b) an EXISTING mortise met by a planned shop-made entry where fu 922/940's shortening cannot clear it (today: `h < hMin`,
  `continue`, then step 8's `meets` fault skips the joint). The existing mortise must be blind and untilted (fu 922's conditions),
  as clause (b) of the Domino stagger requires. *Claude's call:* included, so that Loose tenon again (which keeps a joint's rows,
  `rowsFor`, and re-plans against the kept joints' STORED mortises) can re-make a staggered corner instead of skipping it.
- Gates (all must hold, else today's path): **the later joint's Rows are TYPED 2** (`rowsFor`'s answer or `f.rows`, exactly 2; builder
  check Q1, *Claude's call*: fu 947's case and nothing wider — a single-row joint, typed or Auto, and an Auto-doubled one, including one
  C10 retried single, keep today's paths, so every existing plan and test stays as it is; recorded as a follow-up); **the pair is SQUARE**
  (axes perpendicular; builder check Q3, *Claude's call*: a head-on pair, fu 907, keeps its even split and today's skip — recorded as a
  follow-up); both joints of the corner shop-made (no `domino` on either entry; (b): the planned one); the part where they meet is not `unstaggered`; no re-used entry (`e.reuse`, fu 940) in the later joint;
  the later joint not already shifted or narrowed in this settle.

**Tier 1, stagger at width.** `staggerOf(L, b)` as for Dominos, but judged with every entry at its UNSHORTENED depth `h0` (the
shop-made failure path runs after shortening; at shortened depths nothing meets and `staggerOf` returns 0 — measured). Blockers are
every other mortise piece on `b` as today. A non-zero `s` within `runBounds`: set `shift[L]`, `'restart'`. The restart resets every
depth to `h0` and re-runs the rule, so the staggered pair no longer meets and keeps full depth, and a third joint it now meets is
caught.

**Tier 2, narrow the later joint.** Only when L's width is Auto (`f.width === null`; never a Domino). Candidate widths
`W' = W − 2k/r.per` for k = 1, 2, … while `W' ≥ 2T` (the layout's own floor: `W < 2T` refuses in step 5). Each station keeps its
CENTRE (`x0` unchanged); `long` becomes `W'`; with an even number of grid steps removed, the mouth's start stays on the grid. The
largest `W'` for which `staggerOf` (at `W'`, at `h0`) finds a non-zero allowed `s` wins: set `width[L] = W'` and `shift[L] = s`,
`'restart'`. `runBounds` for L is recomputed for `W'` (the usable run's ends are unchanged; `hi` grows by `W − W'` measured from the
same starts: the builder derives it from step 6's `froms`, which are start positions, so the bound must use centres or be shifted
by `(W − W')/2` consistently).

**Choosing between tiers 2 and 3** (builder check Q2, *Claude's call*): tier 1 first (no narrowing). If it fails, compute tier 2 and,
where allowed, tier 3, and take the one whose SMALLER tenon width is larger (a tie goes to tier 2, which changes one joint). Strict
order would give lopsided corners (4" rails: E 2", L 5/8"; tier 3 gives both about 1-1/8"). When E is a stored mortise (clause (b),
Loose tenon again) only tier 2 exists.

**Tier 3, narrow both.** Only where the EARLIER joint E is planned in this action (case (a); never a stored mortise),
shop-made, Auto width, and not yet narrowed. Both narrowed to the SAME `W'` (same candidate list from the smaller of the two `W`s),
each around its own centres; E is NOT moved; L is staggered past it. Largest `W'` that works wins: set `width[E] = width[L] = W'`,
`shift[L] = s`, `'restart'`.

*Claude's call (same width for both):* a corner reads as one decision, the cut list gets one loose-tenon size per corner, and the
search stays one-dimensional. Expected on the measured table (usable 2-1/2" on a 3" rail, E centred, L beside it): `W'` such that
`W'/2 + TOUCH + W' ≤ usable/2` → 3/4" on 3" rails; about 1-1/8" on 4"; about 1-3/4" on 6" (the builder pins the real numbers).

**State and resets.** `width` is a map beside `shift` (joint → narrowed W). Every `skipTaken` clears `width` with `shift` (the rule
re-runs from unshifted stations and full widths, as from unshortened depths). Narrowing is applied wherever an entry's mortise is
built (`mortiseOf` reads `e.long`; set `e.long` from `width` in the same reset loop that sets `e.h` and `e.x` at the top of
`corners()`, from a stored `long0`). A joint is narrowed at most once and shifted at most once per settle; if after its restart the
rule would skip it again, it is skipped.

**C9 interplay.** Both rows of a doubled side shift and narrow together (one shift and one width per JOINT, every station and row,
both sides), so one depth per side (C9) and one run per joint still hold.

**When every tier fails.** The later joint is skipped in new shop-made words (draft; copy review owed, a new follow-up):
`its loose tenons would meet the <earlier> joint's mortises inside <Leg>, and there isn't room along the joint to set them past (try Rows 1)`.
For (b): `… meet a mortise already in <Leg> …`, naming the stored mortise's joint when it is half of a recognised pair (as
`dominoNoRoomPastStored` / `dominoNoRoomToStagger` do). On an `unstaggered` part, today's words, unchanged. *Claude's call:* the
remedy names Rows 1 only — Dominos are a different joint the user did not pick, and "narrower" is what the planner already tried.

## Readers this touches

- **Loose tenon the joints:** the matrix above. Planned together, E stays centred, L moves (the same "later only" rule as Dominos).
- **Loose tenon again** (`looseAgain.ts`): re-plans selected joints with the kept joints' mortises STORED, rows kept (`rowsFor`),
  width Auto. A re-planned later joint now staggers (tier 1/2) past a kept earlier one instead of skipping. Known and accepted
  (*Claude's call*): Again does not keep a narrowed width, so a re-made corner may come back with a different (wider, never
  narrower than fits) width than the first plan; it is fault-free by step 8. Pin one Again case with a test.
- **Add apron** (`rows: null`, Auto, single row): unchanged except where tier 1/2 apply to a single-row shop-made apron at a corner
  that today refuses (clause (b), a stored mortise it cannot shorten past). Pin that no existing Add apron test changes.
- **Domino paths:** untouched; a corner with any Domino entry keeps its current branches.

## Tests and checks

Unit (a new `looseTenons.cornerStagger.test.ts`):
- The matrix: unlinked 1-1/2" legs, four flush rails, widths 3", 4", 5", 6", 8", thicknesses 1", 1-1/4", 1-1/2", Rows 2, thickness
  1/4" and Auto: 8 of 8 wherever it fits, fault-free; pin which tier each width uses and the resulting widths and shifts on 3", 4" and
  8" rails (numbers from the code, cross-checked by hand against the closed form above).
- Byte for byte: every existing test green untouched; an explicit check that Rows Auto and Rows 1 on the same matrix give exactly the
  plan master gives (snapshot the mortises); the 1"-leg single-row and the head-on 3/4"-middle skips unchanged.
- Gates: a typed Width corner never narrows (tier 1 only, else the new skip); a linked (Shape) table unchanged from master; a Domino
  corner unchanged; an Auto-doubled corner unchanged.
- Again: a staggered corner, Again on the later joint only, re-made (not skipped), fault-free.
- Clause (b): a planned shop-made joint against a stored blind mortise it cannot shorten past is staggered.
- A rail too narrow for even `2T` beside the other (e.g. 1-1/2" rails) skips in the new words.
- Mutations: drop the `h0` reset before `staggerOf` (8" case drops to 4); drop tier 3 (3" case drops to 4); drop the even-step rule
  (a start off the grid; assert stations are on the grid); drop the `width` reset in `skipTaken` (a skipped corner's narrowing
  leaks); drop the typed-Rows-2 gate (the Auto/Rows 1 snapshot fails); drop the square gate (the head-on skip test fails); force strict tier order (the 4" pinned widths fail).

Browser (dev, the user's Chrome): a four-rail table on unlinked legs, 8" rails, Rows 2: Loose tenon the joints → 8 joints; X-ray a
corner leg (the two joints' tenons at different heights). Then 4" rails: 8 joints, narrower tenons; the cut list lists the narrowed
size. By eye owed to the user.

Docs: inv 71's corner rule gains a shop-made stagger clause (full in `docs/invariants.md`, condensed in CLAUDE.md); fu 947 closes;
new follow-ups for the copy review of the new sentence, the tiers for single-row and Auto joints, head-on pairs, and linked legs.

## Left to the builder

Where the tiers live inside `corners()` (a helper beside `dominoSkip` is natural); how `long0`/`width` are stored on entries; the
exact `runBounds` adjustment for a narrowed width; helper names; the pinned numbers.

## Builder check (2026-12-04)

A fresh reviewer read this against the code; three questions, all settled as Claude's calls under the user's "use your best
judgement": Q1 the gate is TYPED Rows 2 only (the spec's "Auto never hits it" held only on the measured matrix; a single-row Auto
test would have changed); Q2 tiers 2 and 3 compete on the smaller width, not strict order (strict order gave 2" + 5/8" corners on 4"
rails); Q3 square pairs only (the hook also caught head-on pairs; an existing head-on skip test would have changed). The skip's
`(try Rows 1)` is right under Q1's gate (the joint is always typed 2).
