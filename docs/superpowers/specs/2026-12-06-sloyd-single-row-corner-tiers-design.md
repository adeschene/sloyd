# Sloyd — Corner tiers for single-row joints and head-on pairs (fu 949, fu 950)

Date 2026-12-06. **No schema change** (rollback free). Extends fu 947's shop-made corner stagger
(`2026-12-04-sloyd-shop-made-corner-stagger-design.md`, inv 71's typed-2 clause). The user picked fu 949 + 950 from the ask-first
set (2026-12-06), then rule **A** ("only where it would skip"), then "use your best judgement": every call marked *Claude's call* is that.

## Why

fu 947 taught step 7 (`corners()`) to rescue a corner the shortening rule cannot clear: STAGGER the later joint along its run at
full depth (tier 1), else NARROW it (tier 2) or both joints (tier 3) and stagger. It did that only for a later joint with Rows
TYPED 2 at a SQUARE corner. Two cases still skip a joint that could be cut:

- **fu 949, single rows.** Rows 1, and Auto (which on a thin joint plans one row, and on a thick one falls back to one row by C10),
  at a square corner: both mortises are shortened to clear; under `hMin` (3/8") the later joint is skipped. E.g. 1" legs with
  centred 1/2"–1" aprons join 4 of 8 (`looseTenons.plan.test.ts`, "1" legs, centred 1/2" aprons").
- **fu 950, head-on pairs.** Two mortises entering a post from opposite faces are shortened EVENLY (fu 907); under `hMin` the later
  joint is skipped. E.g. shelves into both sides of a 3/4" cabinet divider at one height join 1 of 2
  (`looseTenons.headOn.test.ts`, "a 3/4" middle side"). No uneven split helps: the two depths share one fixed sum, so if the even
  split is under `hMin` every split is.

**Measured (2026-12-06, a scratch patch of the two gates below, reverted; 1,260 layouts):** plumb tables (legs 1"–2", aprons
1/2"–1-1/4" thick, 2"–6" wide, centred and flush) and head-on posts (5/8"–1-1/4" thick, shelves 1/2"–3/4" thick, 2"–11-1/4"
wide), Rows 1 and Auto, T 1/4" and Auto:
- every layout that joins today: **byte for byte unchanged** (plan, depths, widths);
- 46 table layouts per Rows setting **4 → 8** (all on 1" legs; e.g. 3/4" × 4" centred aprons: 8 joints, tenons narrowed to 1-1/8",
  full depths 7/8" and 1-1/16"); 72 post layouts per setting **1 → 2** (e.g. 3/4" divider, 11-1/4" shelves: 2 joints, 1-3/4"
  tenons, 5/8" deep in the divider);
- **0 fewer joints, 0 faults, 0 unpaired mortises, 0 throws**;
- the remaining skips are 2"-wide rails and shelves (no run to set a tenon past another): still skipped, in fu 947's words.
- Legs 1-1/4" and thicker never skipped in that matrix: the gain is thin legs and dividers.

Success: a woodworker joining a small table on 1" legs, or shelves into both sides of a thin divider, gets every joint, the later
tenons moved along their runs (and narrowed where the run is short), each at full depth; where even that cannot fit, the skip says
so with a remedy that fits a single-row joint.

## Goals, non-goals, anti-goals

- **Goal (fu 949):** `shopStagger`'s tiers apply to a later joint planned as ONE row in this pass — typed Rows 1, Auto that planned
  one row, and Auto retried single by C10 — as well as typed Rows 2 (unchanged).
- **Goal (fu 950):** the tiers apply to a HEAD-ON pair (axes exactly opposed, mouths facing) as to a square one: in the planned-pair
  path (a) and against a stored mortise (clause (b)).
- **Goal: rule A.** The tiers run only where today's step 7 ends in a skip (the paths fu 947 hooked). A plan that joins today is
  byte for byte as before. *The user's ruling 2026-12-06:* a corner that today joins by shortening is NOT re-planned to a
  full-depth stagger.
- **Non-goal: Auto-doubled joints.** While a joint is planned as two Auto rows, `shopStagger` returns today's skip, so C10 retries it
  single exactly as now; only the single retry may then be staggered. *Claude's call:* tiering the doubled attempt would replace a
  single row that joins today (rule A forbids it).
- **Non-goal: linked or copied parts** (`unstaggered`), Dominos, typed Widths narrowed, stored mortises moved, oblique meets, tilted
  blockers: all unchanged from fu 947's gates.
- **Non-goal: fu 951's linked-set width test (iii)** keeps `typed2.has(later)` (`looseTenonPlan.ts`, the `(iii)` loop). It predicts
  whether a set's corner will stagger; with a single-row later joint it now says "no" where step 7 may still stagger at tier 1. That
  is conservative (the set stays centred, master's plan) and changing it would re-plan corners that join today. *Claude's call;*
  record a follow-up (ask first).
- **Non-goal: the face rule** (`faceRuled`) and the linked-set candidate list keep `typed2` (fu 951's scope, typed 2 only).
- **Anti-goal:** any layout planning FEWER joints than master, or any plan that joins today changing, or a width or shift found by
  searching `mortiseFaults` (numbers closed form, step 8 only confirms).

## Approaches

1. **Widen `shopStagger`'s gates (chosen, Claude's call).** The tiers already exist in one place; replace "later is typed 2" with
   "later is not Auto-doubled in this pass", and accept an antiparallel pair beside a perpendicular one, in `shopStagger` and in
   clause (b)'s stored-mortise filter. Smallest change; the measured spike is exactly this.
2. **Stagger Auto-doubled rows before C10 falls back.** Keeps two rows staggered instead of one. Rejected: replaces a plan that joins
   today (rule A).
3. **Uneven split for head-on pairs** (one side deeper). Rejected: the sum is fixed, so it cannot lift both over `hMin` when the
   even split cannot.

## What (all in `src/document/looseTenonPlan.ts`, step 7, plus the words in `looseTenonText.ts`)

**Gate 1 (rows).** In `shopStagger`, `if (!typed2.has(later)) return today;` becomes `if (autoDoubled.has(later)) return today;`.
`autoDoubled` is per pass (`planOnce`): a joint C10 retries single is not in it on the retry. Typed 2 joints are not in it either, so
typed 2 keeps its path. (A typed Rows 1 joint, an Auto single, and an Auto retried-single joint now pass.)

**Gate 1b (an Auto-doubled EARLIER joint; builder check Q1, rule A).** For a later joint NOT typed 2 (typed 2 keeps fu 947's path byte for byte; *amended during execution*, the code restricts it so), `shopStagger` also returns today's skip when C10 would retry
another joint because of this skip: the EARLIER joint is in `autoDoubled`, or (fu 938 I1's set) an Auto-doubled live joint has an
entry on a Shape target the later joint touches. C10 then retries it single exactly as now; on the retry, if the corner still skips,
the tiers run. *Measured by the builder check:* without 1b, 42 plumb-table layouts with a thick (1-1/2", doubled on Auto) front apron
and thin sides that join 8 of 8 today were re-planned (two rows kept, both narrowed to 1-1/8", the side shifted) — better joints,
but exactly what rule A forbids. *Claude's call:* 1b mirrors C10's retry set at the corner skip (`looseTenonPlan.ts`, the step 7–8
loop), no wider, so an unrelated doubled joint on the same part never blocks the tiers.

**Gate 2 (head-on).** In `shopStagger`, the "SQUARE" test on the planned earlier joint accepts `|dot| < 1e-9` OR `dot ≤ −1 + 1e-9`
(the head-on test step 7 already uses). In clause (b) (the stored-mortise filter before the `shopStagger` call), the same: a stored
mortise among those hit that is neither square nor head-on still keeps today's path; a stored Domino still keeps today's path.
`staggerProbe` is geometric (blocker boxes across the run) and handles a head-on blocker unchanged; tier 1 judges at `h0`, where a
head-on pair overlaps, so it finds the shift that clears.

**Head-on at shortened depth.** The head-on branch of the pair loop is unchanged: `lower(…, floorGrid((D − 2c − TOUCH)/2))` and the
pair pushed. Only when that falls under `hMin` (the `too` check after C9) does `shopStagger` run (as for a square pair). Its restart
re-runs the rule; the staggered pair no longer meets, so neither is shortened (both at `h0`).

**Readmit (fu 953; builder check Q3).** Today a single-row square corner that still MEETS after shortening (not too shallow) is
re-admittable; `shopStagger`'s no-room return is not. *Claude's call:* when a joint that is NOT typed 2 fails every tier, its no-room
return carries `readmit: true` exactly when the caller passed `readmit` (today's flag for that skip), so a single-row joint is
re-admitted wherever it is today; typed 2 keeps fu 953's rule byte for byte. No layout reaching this was found (4,008 scanned); pin
it if a fixture can, else record.

**Words.** `looseNoRoomToStagger` / `looseNoRoomPastStored`'s remedy says "(try Rows 1…)", wrong for a joint already single.
`LooseNoRoom` gains the single-row case; *Claude's call*, draft (copy review owed, a new follow-up as fu 948 was):
- a single-row joint, Auto width: `…, and the joint isn't long enough to offset them clear (try a thinner tenon)` — a thinner
  tenon lowers the narrowing floor `2T`;
- a single-row joint, typed Width: `… (try a narrower Width)`;
- a shared part: as today's shared tail, without "or try Rows 1" for a single-row joint;
- typed 2: unchanged.
The builder decides how the reason carries "single" (e.g. `LooseNoRoom` widened to `{ why, single }` or new members); typed-2 text
byte for byte unchanged.

## Readers this touches

- **Loose tenon the joints:** the measured matrix above.
- **Loose tenon again** (`looseAgain.ts`): re-plans selected joints with the kept ones STORED (clause (b)); a re-planned single-row
  or head-on later joint now staggers past a kept one instead of skipping. Again does not keep a narrowed width (fu 947's accepted
  note); pin one single-row Again case and one head-on Again case, fault-free, not skipped.
- **Add apron** (`aprons.ts`, rows Auto, single row on an apron's thickness): on UNLINKED legs (`noStagger` covers Shape legs) a
  second apron whose mortise today cannot shorten past the first apron's stored one (clause (b) → step 8 fault → Add refuses) is now
  staggered. **The builder checks Fit**: Fit keeps the apron's mortises exactly and moves each used leg mortise in place; a
  staggered leg mortise must survive Fit (kept, or Fit refuses in words), never silently re-centred into the other apron's. Pin it.
- **Dominos, linked parts, recognition, drawing, weight, cut list, Plans, hardware:** untouched.

## Tests and checks

Unit (a new `looseTenons.singleRowTiers.test.ts`, numbers from the code, cross-checked by hand):
- 1" legs, 3/4" × 4" centred aprons, Rows 1 and Auto: 8 joints (was 4), the tier taken and widths pinned; fault-free; every
  mortise paired.
- 3/4" divider, 3/4" shelves 11-1/4" wide (the head-on fixture): 2 joints (was 1), each at full depth, the later shifted; pinned.
- A 2"-wide rail/shelf: still skipped, in the NEW single-row words.
- Typed Width single row: tier 1 only, else `(try a narrower Width)`.
- Auto-doubled: a thick joint that today falls back by C10 and joins single: byte for byte (C10's path untouched) — mutation: drop
  the `autoDoubled` gate (lets the doubled pass tier) must change a pinned plan; if no fixture can show it, say so and record it.
- Byte for byte: snapshot the plans of every layout of the measured matrix that joins today against master's (a table-driven test
  over a SMALL subset; the full matrix is a scan).
- Existing pins that change by this ruling (builder check Q2, all skip → join or skip-word changes, so rule A holds), each rewritten
  to the new numbers with the old expectation cited in its comment:
  - `looseTenons.plan.test.ts`: "1" legs, centred 1/2" aprons" (4 → 8); "would meet (not square): shelves into both faces of a 3/4"
    side" (head-on, now staggered);
  - `looseTenons.headOn.test.ts`: "a 3/4" middle side" (1 → 2); fu 922's "second joint later on a 1 1/2" post … step 8 skips it"
    (now clause (b) head-on, staggered);
  - `looseTenons.cornerStagger.test.ts`, four fu 947 guards of its own non-goals: the "Rows Auto and Rows 1 at every matrix size"
    snapshot (1-1/2" rails now skip in the no-room words instead of `looseWouldMeet`), "head-on … with Rows 2 typed: master's plan"
    (3/4" post, 1-1/2" shelves: 1 → 2 at 1-3/4"), "a gate that fails (Rows 1 or Auto) keeps today's path against the stored joint",
    and "a HEAD-ON stored mortise keeps today's path … Rows 2". Each becomes a pin of the new behaviour, not deleted.
  **Typed-2 head-on pairs are IN scope** (fu 950 is "head-on pairs are not staggered", any Rows; gate 2 has no Rows condition).
- Again (single row, head-on); clause (b) head-on against a stored mortise; Add apron second apron on 1" unlinked legs + Fit.
- Gate 1b: the builder check's table (1-1/2" legs, 1-1/2" × 4" centred front/back aprons, 3/4" sides, Rows Auto): master's plan
  byte for byte (front retried single, 2" wide, shortened 9/16" and 7/16"); mutation: drop 1b → the plan changes.
- Mutations: restore the typed-2 gate (the 1"-leg test reverts to 4); restore the square-only gate (the divider test reverts to 1);
  drop gate 2 in clause (b) only (the head-on Again test skips).

Scans (the `953-scan` harness, against production `af1e4e25`): four, sides, sidesr1, defs, defsr1, mixed, again (Rows 2, 1, Auto):
**0 fewer, 0 planned → refused, 0 faults, 0 strays, 0 throws**; report the "more" rows. Plus this spec's own matrix as a scan, WIDENED to aprons and shelves 1-1/2" and 2" thick (so Auto doubles) and to mixed thick/thin
aprons — the first matrix had no doubled joint.

Browser (dev, the user's Chrome): a table on 1" legs with 3/4" × 4" aprons, Rows Auto → 8 joints; X-ray a leg (the two tenons at
different heights). A 3/4" divider with shelves both sides → 2 joints; X-ray (offset tenons). By eye owed to the user.

Docs: inv 71's fu 947 clause widened (full in `docs/invariants.md`, condensed in CLAUDE.md): "a later SINGLE-ROW or TYPED-2
shop-made joint at a SQUARE or HEAD-ON corner…"; fu 949 and 950 close; new follow-ups: the single-row words' copy review, test (iii)'s
typed-2 prediction.

## Builder check (2026-12-06)

A fresh reviewer read this against the code, put both gates in a scratch copy, and ran the tests and a 4,008-layout scan. Three
questions, all settled without the user: Q1 (an Auto-doubled EARLIER joint was re-planned by the tiers instead of C10's retry: 42
layouts that join today changed) is answered by rule A → gate 1b; Q2 (eight existing pins change, four of them fu 947's non-goal
guards, and typed-2 head-on is affected) → listed above, typed-2 head-on in scope as fu 950 says; Q3 (re-admission lost for a
single-row no-room skip) → *Claude's call*, carried. Checked true: `autoDoubled`/`typed2` per pass, typed 2 never in `autoDoubled`;
clause (b)'s filter; `staggerProbe` on a head-on blocker; Again never has an Auto-doubled joint (`rowsFor` types 1 or 2); Fit moves
the leg mortise with the kept apron mortise, so a stagger survives Fit; no apron test changed.

## Left to the builder

How `LooseNoRoom` carries single-row; helper names; the pinned numbers; the Fit behaviour's exact outcome (pinned, either way, as
long as nothing is silently re-centred).
