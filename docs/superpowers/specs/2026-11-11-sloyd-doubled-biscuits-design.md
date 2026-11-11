# Doubled biscuits (fu 833 + 851), and the biscuit copy review (fu 861) — design

Date: 2026-11-11. Follows biscuits on miters (fu 769, `2026-11-05-sloyd-biscuits-design.md`, BI-R1–R17), butt biscuits (fu 832,
`2026-11-06-sloyd-butt-biscuits-design.md`, BB-R1–R29), face-frame biscuits (fu 848, `2026-11-10-sloyd-face-frame-biscuits-design.md`,
FF-R1–R4) and Biscuit again (fu 836 + 852, `2026-11-10-sloyd-biscuit-again-design.md`, BA-R1–R5). Read their planner sections first:
this round widens the two planners' ACROSS step and changes no slot shape, lens, fault rule, recogniser or count rule.

The user asked to skip the brainstorming questions (2026-11-11). Every choice below is my call, marked **C-n** in §9 with its cost.
The copy in §8 was proposed for the user's approval, as in earlier copy reviews, and is **APPROVED by the user 2026-11-11** with the
spec ("Approved").

## 1. What and why

Both planners cut ONE row of slots per joint: along the run, N biscuits, all at one place across. On thick stock that is the
weak joint a woodworker avoids: a 1 3/4" tabletop glued edge to edge (fu 851's example), a thick leg-to-rail butt, or a heavy mitered
frame in 8/4 stock gets one #20 down the middle and two-thirds of the glue face unreinforced. The shop answer is **doubled biscuits**:
two slots side by side across the thickness at each station, usually cut with one fence setting referenced off each face in turn.
Fu 833 (miters) and fu 851 (face slots) ask for it.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) Biscuit the miters and Biscuit the joints can cut **two rows** across the stock: at every station, two slots side by side,
  the same size and the same stations, each pairing with its partner on the other part.
- (G2) A **Rows** field in both panels: `Auto`, `1`, `2`. Auto doubles thick stock where two rows fit (§4); `1` and `2` are typed.
- (G3) Biscuit again keeps each joint's rows on Auto, as it keeps its size (BA C1).
- (G4) Every existing rule holds for every slot of both rows: the stops, the count, the decider confirming every slot, the recogniser
  ASSERTION, links, definitions, mirrors, one storage target per group, the hardware count (one biscuit per recognised pair).
- (G5) **No schema change.** A doubled joint stores ordinary biscuit slots (`MiterSlot` with `biscuit`, `BiscuitSlot`) at two insets;
  a schema 44 build loads, draws, checks and counts them as it would two hand-placed slots. Rollback stays free.
- (G6) A document with no doubled joint is byte for byte as before (nothing new is stored).
- (G7) The fu 861 copy review, folded in (§8).

**Non-goals**
- Three or more rows. Two covers the shop practice; the field's values make three a one-value change later.
- Rows at DIFFERENT stations (staggered). Doubled rows share stations, as one fence setting and two plunges per mark cut them.
- Rows of different sizes in one joint.
- An off-centre single row for a reveal (fu 850): a separate follow-up; this round's across rule must not block it (§5.4).
- Plans callouts naming biscuits (fu 837, 853), biscuit weight (fu 835), Generate and joinery authoring (fu 839, 854).

**Anti-goals**
- A web between the two rows so thin the wood between the kerfs breaks out when the second slot is cut.
- Auto doubling a joint that Auto used to cut with one row and that cannot really take two (thin stock, a cramped miter).
- A count that double-counts. One biscuit fills two slots, and two rows are two biscuits per station, never four.
- Changing any existing joint: stored slots are never rewritten except by Biscuit again, which the user presses.

## 3. Where the two rows go

**Across axis.** Every slot of a joint shares the across axis the single-row planner already uses: on a miter, the shared miter face's
`v` (`Side.q` is the shared span across); on a butt joint, the contact rectangle's short side (`FaceSide.q`). Call the span `[q0, q1]`
on side 0 and its width `w = q1 − q0`.

**Symmetric rows, one fence setting (C2).** The two rows' centres sit at the SAME distance `c` from each across edge of the shared
span: centres at `q0 + c` and `q1 − c`. In the shop that is one fence setting, cut once off each face of the stock, which is how doubled
biscuits are normally cut. `c` is measured from the SHARED span, not from either part's faces (C2). On the part whose across face IS the
span (both parts of an equal-thickness flat miter or edge-to-edge glue-up; the rail of a rail-into-leg joint), the readers print
the two rows as the same number, one from each side. Elsewhere they print each row's true position as they do now, and no reader
changes: on a case miter `biscuitPlace` measures from the long point (two numbers), and on a receiver wider than the contact (a leg,
a T joint's face) `faceSlotPlace` measures from the part's whole face.

**Choosing `c`.** The target is `w / 3`: rows at the thirds, so wall, web and wall are about equal. `c` is chosen from the interval
of values that keep every constraint below: **the grid step (`rules.per`: 1/16", 1 mm) INSIDE that interval nearest `w / 3`**, the
lower one on a tie; when no grid step lies in it, two rows do not fit (§4). (A first draft said "nearest, else the next step"; that
refuses a joint whose interval sits two steps from `w/3`, e.g. a 1 1/4" case miter, interval [0.651, 0.743], answer 11/16.) The
constraints, each linear in `c` and read on BOTH sides of the joint:
1. Each mouth at least one wall (`rules.wall`) inside the shared span's edges: `c − short/2 ≥ q0`'s wall, i.e. `c ≥ short/2 + wall`.
2. The web between the two kerfs at least `WEB`: `w − 2c − short ≥ WEB`, i.e. `c ≤ (w − short − WEB) / 2`. `WEB` is **1/8" (3 mm)**
   (C3).
3. Miters only: each row's depth within `depthLimit` with its wall (the single-row `across` band's depth bound, applied at each row's
   inset). On a case miter the inward normal heads toward the outside face, so the depth room at slope distance `s` from the LONG
   point is about `s − √2·wall`: the row nearer the long point binds, and the bound is `c ≥ depth + √2·wall + short/2` measured from
   that edge (0.651" for #20 imperial at 45°).
4. Butt joints: each part's extent along its normal at least the depth and a wall (`buttLayout`'s first check, independent of `c`).

Rounding `c` to the grid is new for butt joints, whose single row is centred EXACTLY (BB C4). Rounding is right here because two rows
are not centred anyway: the slots are placed by a fence setting, and the setting should be a number you can set. The single row stays
exactly centred, byte for byte (C2).

**Miters: no slide.** The single row slides (R9, R13) when centring breaks a depth limit. Doubled rows do not slide: they stay
symmetric, and `c` moving inward is their only adjustment (constraint 3 bounds it). An interval with no grid step means two rows do not fit.

**The stops and the run.** Each row is laid out along the run exactly as the single row is now: `cutStops` and `autoStopNeed` over the
JUDGED lens's vertices, plus the allowance, rounded UP, read for EACH row at its own inset; the joint's two stops are the LARGER of the
two rows' at each end, so both rows share one run and one set of stations. The Count (typed or Auto, `autoBiscuitCount` /
`autoButtCount`, by the PLANNED gap, R11) is per row, from the shared run left by those stops; the stations are rounded once as now and
copied to both rows. `N` biscuits per row, `2N` per joint.

**The decider.** Every slot of both rows is confirmed by `miterSlotFaults` / `biscuitSlotFaults` on its part with every new slot on
it (`confirmSlots`, and the butt planner's skip-and-retry loop), as now. The two rows of one joint must not `meet` each other. The web
rule (constraint 2) means they do not: `slotMeets` counts touching as meeting, and the web is at least `WEB`. A fault is the decider's
backstop as always (miters refuse the whole action, butt joints skip and name the joint).

**The recogniser.** Unchanged. `biscuitJoints` pairs slots whose mouths coincide, so each row pairs with its own partner row.
**The assertions are strengthened (C9).** Today `finishSlotPlan` (miter) and the butt planner's assertion only COUNT pairs, so a
wrong pairing at the right total would pass. Both now check, by id, that every planned slot is paired with ITS planned partner (the
slot planned at the same station and row on the other side). `finishSlotPlan` is shared with Spline the miters and Key the miters,
whose planners get the same stricter check; their existing suites must pass unchanged. The test: a planner output edited so that one
row-A slot's partner is the other row's slot (hand-built, since the recogniser cannot produce it) makes the assertion throw, and the
count-only form would not.

## 4. The Rows field

Both panels gain **Rows**, a select: `Auto` (default), `1`, `2`.

- **Typed `1`**: exactly today's planner, byte for byte (the single-row `across` / centring).
- **Typed `2`**: two rows (§3). When two rows do not fit a joint: miters refuse the WHOLE action (the miter planner's rule), naming the
  corner (§8 copy); butt joints SKIP the joint and name it (BB C11). Never a silent fall back to one row.
- **Auto**: two rows when the stock is THICK and two rows fit; otherwise one row. **Thick** means that on both sides of the joint the
  stock across the joint is at least **1 1/2" (38 mm)** (C1). The stock across is:
  - butt joints: the contact rectangle's short side, `q1 − q0` (on every offered class it is a part's thickness or width);
  - miters: on each side, the part's extent along its OTHER cross dimension, the one the run (`u`) does not lie along. That is the
    thickness the miter cuts through: a frame's thickness, a case side's thickness. Read through `axisDimensions` or the corner's frame,
    never from the miter face's slanted width.
- **Typed `2` with Size Auto**: sizes are tried largest first, and the first size whose two rows fit is used (#20, then #10, then #0;
  never FF or H9). None: the refusal or skip names the smallest tried (C10).
- **Auto with Size Auto**: sizes are tried largest first as now. For each size, two rows are tried when thick and kept if they fit,
  else one row; the first size where either fits is used. Auto therefore never takes a smaller size just to double it (C4).
- **Miters, per corner**: the size is one per action (BI-R9). Rows, like the Count, are decided per corner, so a selection can mix doubled
  and single corners on Auto. The success note says so (§8).

**Biscuit again** (`biscuitAgainPlan`, `buttAgainPlan`): Rows Auto keeps each joint's rows, as Size Auto keeps its size (BA C1):
`2` when its old slots on side 0 stand at two or more distinct across places (to 1e-9), else `1` (C5). A typed Rows wins. The
`PlanScope` gains `rowsFor?: (sides) => 1 | 2 | null`, with BA-R1's precedence (Again passes it only on Rows Auto). A kept `2` that no
longer fits is handled as a kept size that no longer fits: the miter selection refuses, the butt joint is skipped and keeps its old
slots (BA C3).

**Remove biscuits**: unchanged; it already takes every biscuit slot of the selection's joints.

## 5. Every other reader

Nothing new is stored, so every reader already handles a doubled joint as two slots. What each does, for the builder to confirm by test:

1. **Properties** lists each slot as its own row, each with its true across setting (the same number from opposite sides only where
   the part's across face is the shared span, §3).
2. **The cut list** groups miter slots by end and EXACT across setting (`biscuitSlotCutLine`) and face slots by every stored field but
   `station` (`faceBiscuitCutLine`), so a doubled joint prints two lines, one per row, each with its across setting. This is correct
   (inv 18: nothing machined is hidden) and stays as is in v1. A one-line "doubled" wording is a follow-up (§10).
3. **Hardware**: `hardwareTotals`' `Biscuit joints` line counts recognised pairs, so a doubled joint of N stations counts `2N` (G4).
   Pin this in a test.
4. **Drawings, section caps, the viewport**: lens readers per slot; nothing changes.
5. **The reveal (fu 850)** will later move the single row off centre. The doubled rule's `c` is measured from both edges of the
   shared span, so a reveal can become an offset of that span without touching §3. Do not build it.

## 6. Invariant text

Inv 68 and inv 70 (full text in `docs/invariants.md`, condensed in `CLAUDE.md`) gain one rule each, written in FULL and CONDENSED
per the working agreement: **doubled rows are symmetric (one fence setting `c` from each across edge, on the grid), share one run,
one set of stations and one size, keep a web of at least `WEB` between them, and are confirmed slot by slot by the ONE decider; the
single row is byte for byte as before.** No PROHIBITION is added or widened. `docs/module-map.md` notes the new across helper's home.
`docs/versioning.md` gets nothing (no bump).

## 7. Verification

- **Unit** (tests first, each MUTATED; inv 23's rule for any bound: the expected numbers are worked by hand in the test, never
  read off the planner):
  - butt: a 1 3/4" edge-to-edge glue-up on Auto gets two rows of #20, `c` = 9/16" (nearest 1/16" to 7/12"), the same stations,
    `2N` pairs recognised, `2N` biscuits in `hardwareTotals`; Rows 1 on the same joint is byte for byte today's plan;
  - butt: a 1" thick joint on Auto gets one row (not thick); typed `2` on it fits (a web of at least 1/8"); on a 3/4" joint typed
    `2` fits with `c` pulled in to 3/16" by the web (worked: `c ≤ (3/4 − short − 1/8)/2`); on a 5/8" joint it skips with the new
    reason (§8), its need 11/16" (the least width with a grid `c` in the interval, worked by hand);
  - miters: a 1 1/2" flat frame miter (thickness across) and a 1 1/2" case miter (across along the slope) on Auto, every slot
    fault-free; a 1 1/4" case miter, typed `2`, #20: `c` = 11/16" from each edge, the LONG-point depth limit binding (interval
    [0.651, 0.743], worked by hand; the nearest step to `w/3`, 9/16", is outside it); typed `2` too cramped refuses the whole action;
  - miters: a selection mixing a thick and a thin corner on Auto: one size, two rows on one, one on the other, the note says so;
  - the web: a planner change that lets the web fall below `WEB` must fail a test (mutate `WEB` and constraint 2);
  - the pairing: mutate the recogniser input so a row pairs across rows; the assertion throws;
  - metric: a 45 mm glue-up, `c` on the 1 mm grid;
  - Again: a doubled joint resized keeps two rows on Auto and re-centres them; typed `1` un-doubles; a single joint stays single;
  - mirrors, a Shape user and a definition copy, one undo entry each, as the existing planner tests do for one row;
  - a document with no doubled joint: byte for byte (the existing suites, unchanged, are the check).
- **Existing tests on thick stock:** a planner test on stock at least 1 1/2" thick that expects one row on Auto now gets two. Where the
  test is about something else, set `Rows 1` in it. Where it asserts Auto's choice, update the expectation and say why in the commit. Never
  loosen an assertion to absorb the change.
- **Browser** (dev server, the user's Chrome, `docs/browser-verification-doubled-biscuits.md`): a 1 3/4" two-board glue-up biscuited
  on Auto (two rows, by eye); a thick mitered frame; Rows 1 and 2 typed; the cut list's two lines; the hardware count; Biscuit again
  on a resized doubled joint; undo. The Rows field's place in each panel is checked by eye (§8.6).

## 8. Copy (APPROVED by the user 2026-11-11 with the spec; fu 861 folded in)

New strings for this round:
1. The field: label `Rows`, options `Auto`, `1`, `2`.
2. Miter success note (fu 861 item 2: the note now names the size): `Biscuited 4 corners, 3 #20 biscuits each`; doubled:
   `Biscuited 4 corners, 2 rows of 3 #20 biscuits each`; counts or rows differing across corners: `Biscuited 4 corners with #20
   biscuits` (KM-R8's rule widened to rows).
3. Butt success note: unchanged head (`Biscuited N joints.`), with `, some in 2 rows` / ` in 2 rows` when any or every joint was
   doubled: `Biscuited 6 joints in 2 rows.`, `Biscuited 6 joints, 2 in 2 rows.` (draft).
4. Miter refusal, typed `2` with no room: `The miter between A and B has no room for 2 rows of #20 biscuits.`
5. Butt skip reason, typed `2` with no room: `the joint is too thin for 2 rows of #20 biscuits (needs 11/16")`, the need being the
   least width that ACTUALLY fits under §3's grid rule: the smallest grid step `c*` at or above `short/2 + wall`, then
   `2c* + short + WEB` (#20 imperial: `c*` = 3/16", need 0.6575", so 11/16"; metric 15 mm with `c*` = 4 mm), CEILED to the grid then
   the display tick, as `buttTooThin`'s need is. Never understated.

Fu 861's items:
6. **The Auto too-narrow tail** (` — pick FF or H9 in Size`): show it only when FF or H9 would actually fit that joint (the planner
   lays out H9 and FF for the skipped joint on Auto and passes which fit), naming them: ` — an FF biscuit fits; pick it in Size`,
   ` — H9 and FF biscuits fit; pick one in Size`. Neither fits: no tail. This answers "say less, or only when one would fit"; carcase
   joints where neither fits lose the tail.
7. **The miter note names a size**: item 2 above.
8. **`biscuitText.ts` doc-comment examples**: add an FF and an H9 example beside the `#<size>` ones (`an FF biscuit`, `H9 biscuit
   slot`). Comments only.
9. **The Biscuit again round's strings**: I propose keeping all of them as built (`Nothing to biscuit again: none of these joints has
   biscuit slots.`, `Nothing to remove: none of these parts has biscuit slots.`, the mixed-size refusal, the linked refusal, the skip
   tail ` — its old biscuits are kept.`, `Biscuit again`, `Remove biscuits`, `Removed N biscuit slot(s).`). One change: **the panel's
   count beside the buttons counts what Remove would take**, the selection's slots plus their recognised partners' (read from
   `removeBiscuitsPlan`'s count, memoised on the document and the selection), so it always matches `Removed N`. When the plan refuses,
   the count falls back to the selection's own slots.
10. **The Rows field's place**: Size, Count and Rows in one grid (`field-grid-3`, or Rows on a second row of the 2-grid if three do not
    fit the panel's width; checked by eye in the browser).

## 9. My calls, and what each costs if wrong

- **C1. Auto doubles at 1 1/2" (38 mm) stock across the joint.** Common shop advice puts the line somewhere between 1 1/4" and 1 1/2".
  I took the upper end, so 6/4 stock planed to 1 1/4"–1 3/8" stays single on Auto. If wrong: one constant, plus the test that pins it.
- **C2. Symmetric rows, `c` on the grid, nearest `w/3`.** It matches one fence setting off each face, and it rounds where the single
  butt row does not. If wrong (rows at exact thirds, or a different target): one function.
- **C3. `WEB` = 1/8" (3 mm).** Thin enough that 7/8" stock can take two rows when typed, and thick enough that the web survives the
  second plunge. If wrong: one constant.
- **C4. Auto never steps down a size to double.** Largest size first; within it, two rows if they fit, else one. If wrong (doubled #10
  preferred over a single #20 in thick stock): swap the two loops.
- **C5. Again's Auto keeps rows by counting distinct across places on side 0**, capped at 2 (a hand-made third row re-plans as two).
  If wrong: a hand-made three-row joint becomes two rows on Again; the user sees it in the note and can undo.
- **C6. Rows are decided per corner on miters** (like the Count), and the size stays one per action. If wrong: refuse mixed rows on
  Auto, as Again refuses mixed sizes.
- **C7. Two cut-list lines for a doubled joint** (each row its own across setting), no new wording. If wrong: a follow-up for a
  `doubled` line form.
- **C9. The pairing assertions are strengthened to check partners by id**, in the shared `finishSlotPlan` too (spline and key
  planners included). Without it the cross-row test the spec wants cannot fail. If wrong (keep shared code untouched): a biscuit-only
  check after `finishSlotPlan`.
- **C10. Typed Rows 2 with Size Auto steps down sizes** to find one that doubles; Rows Auto does not (C4). Typing 2 says two rows
  matter more than the size. If wrong: refuse at #20.
- **C8. No schema change.** Doubled slots are ordinary slots. A schema 44 build reads them as two hand-placed rows. This rests on no
  reader assuming one slot per station, which §5's tests pin.

## 10. Follow-ups to file with this round

- A doubled cut-list line (`2 rows of …`, C7).
- Three rows, staggered rows (non-goals).
- Plans callouts naming doubled biscuits, joined to fu 837/853.

## Amended (build)

The build's rulings, from the ledger (`.superpowers/sdd/2026-11-11-sloyd-doubled-biscuits/progress.md`, every `Ruling:` line), in order.
**DB-R1–R10 APPROVED by the user 2026-11-11** ("Rows placement is fine, approved, merge it"). The ledger was session scratch and is gone; this list is the record.

- **DB-R1.** Task 1's mocked miter test uses `frame(6)`, not the brief's `frame(4)` (which refuses Count 2 as too short): the brief's fixture was wrong, the test's intent kept. Cost: nothing.
- **DB-R2.** Rows are ordered by WORLD position (row 0 on a side whose `v` opposes side 0's is measured from that side's `q1`), not per side from each side's `q0`: the per-side wording would mislabel partner rows and fail the partner check (C9). The spec's geometry is unchanged. Cost: nothing if wrong (labels only).
- **DB-R3.** Between Task 3 and Task 5, Biscuit again on Auto turning a thick single-row joint double was accepted as interim; Task 5 adds `rowsFor` (keep). Cost: nothing once Task 5 landed.
- **DB-R4.** The butt note uses `, 2 in 2 rows` (the §8.3 examples and the plan) over the one-line `, some in 2 rows`: the examples are concrete and approved copy. Cost: one string if the user prefers "some".
- **DB-R5.** Task 5 adds a miter test the brief lacked: a single-row thick miter (made with Rows 1) kept single by Again on Auto (both Task 3 and 4 reviews asked for it; §4 C5 requires it). Cost: one test.
- **DB-R6.** Review Focus 4 (butt) replaced: a doubled glue-up thinned to 5/8" leaves row 2 outside the contact, so Again (the contact read, BA spec §3) sees one row and re-plans one; the out-of-stock slot stays stored, faulted and noted (inv 70 keeps later faults). Pre-existing Again behaviour, filed as fu 866. Cost: a stale faulted slot the user removes with Remove biscuits.
- **DB-R7.** `keyPlan`'s assertion stays count-only. The docs (inv 68, the `biscuits.pairAssert.ok` test title) say the partner check covers Spline the miters, Biscuit the miters and Biscuit the joints, by world mouth centre. C9 assumed `keyPlan` shared `finishSlotPlan`; it does not, and widening the check into kerfs is new scope: fu 868. Cost: a key-planner partner check deferred.
- **DB-R8.** §8's copy is marked APPROVED 2026-11-11: the user said "Approved" on the spec, whose §8 asked for approval. Cost: nothing.
- **DB-R9.** Biscuit the miters with Rows Auto and a typed Count falls back to ONE row at the same size when two rows' stops leave no room for the Count, as the butt planner does ("two rows fit" includes the Count; the planners agree). Cost: a refusal turned into a single-row plan, if the user wanted the refusal.
- **DB-R10.** The final review's fixes go in this round's fix wave (the reviewer's triage):
  - the panels' Again / Remove count is gated on a held slot and read through the count-only `removableBiscuitCount` (Remove's own walk), off the drag path;
  - the miter kept-rows read falls back to side 1;
  - two-row Shape-user and definition-copy tests (miters both, butt the definition copies) and a two-row one-undo-entry store test for each action.
  Cost: nothing beyond the fix wave.
