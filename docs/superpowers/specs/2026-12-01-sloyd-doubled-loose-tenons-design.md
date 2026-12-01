# Sloyd — Doubled rows of loose tenons (fu 902)

Date 2026-12-01. **No schema change.** Follows loose tenons (fu 674, inv 71, `2026-11-30-sloyd-loose-tenons-design.md`), Loose tenon
again (fu 901, `2026-12-01-sloyd-loose-tenon-again-design.md`), Dominos (fu 899) and copies doubled biscuits (fu 833 + 851,
`2026-11-11-sloyd-doubled-biscuits-design.md`, inv 68's doubled-rows rule, `biscuitRows.ts`). Read doubled biscuits §3–§5 first.
The user picked fu 902 from four candidates, then left every choice to Claude ("use your best judgement", 2026-12-01); each is
marked **C-n** in §9 with its cost if wrong.

## 1. What and why

Loose tenon the joints cuts ONE row of mortise pairs per butt joint, centred exactly across the contact (BB C4). On thick stock
(a 1 1/2" or 1 3/4" rail into a leg, an 8/4 top's edge joint) that leaves most of the glue face without a tenon: one 1/2" tenon down
the middle of a 1 3/4" contact. The shop answer is **doubled tenons**: two rows side by side across the thickness, sharing the same
stations along the run. With a Domino jointer that is one fence setting plunged once off each face; with a router, one edge-guide
setting flipped. Biscuits already do this (fu 833, 851); loose tenons do not.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) Loose tenon the joints can cut **two rows** across a butt joint: at every station, two mortise pairs side by side, the same
  size, depth and stations, each mortise pairing with its own partner on the other part.
- (G2) A **Rows** field in the Loose tenons panel: `Auto` (default), `1`, `2`, biscuits' labels and select.
- (G3) Auto doubles THICK joints where two SOUND rows fit (§4), with a thinner Auto tenon; otherwise exactly today's single row.
- (G4) Dominos double too: the size's own thickness, same rule.
- (G5) Loose tenon again keeps each joint's rows on Rows Auto, as it keeps its thickness, Domino size and material.
- (G6) Every existing rule holds for every mortise of both rows: stops, count, width, depth, the corner rule, the decider confirming
  every mortise, the document rules (links, definitions, mirrors, one storage target per group), and the recogniser ASSERTION, which
  now matches each planned pair by station AND row.
- (G7) The Plans key and the success note say two rows.
- (G8) No schema change: a doubled joint stores ordinary mortises (inv 67/71) at two across places. Rollback stays free. A project
  with no doubled joint is byte for byte as before; Rows `1` is today's planner byte for byte.

**Non-goals**
- Three or more rows; staggered rows; rows of different sizes or depths in one joint.
- An off-centre row or reveal (fu 903): the rows are measured from both edges of the contact, so a reveal can later offset the span
  without touching this rule. Do not build it.
- Doubling on any other joint kind (apron tenons, rect tenons, miters).
- Generate and joinery authoring (fu 905).

**Anti-goals**
- A web between the rows, or a wall to a face, so thin it breaks out when the second mortise is cut, chosen by AUTO.
- Auto doubling a joint it cuts soundly with one row today but that cannot take two sound rows.
- Any change to an existing joint: stored mortises are rewritten only by Loose tenon again, which the user presses.
- A hardware or cut-list count that double-counts: a doubled joint of N stations is 2N tenons (2N Dominos), never 4N.

## 3. Where the two rows go

**Across axis and span.** As today: the contact rectangle's short side, `FaceSide.q` (`[q0, q1]` on each side), width `w = q1 − q0`.
The single row's centre is `(q0 + q1)/2` on each side (`y0` in `looseTenonPlan`).

**Symmetric rows, one fence setting (inv 68's rule).** Row centres at `q0 + c` and `q1 − c` on each side, `c` measured from the
SHARED span, on the grid (`rules.per`: 1/16", 1 mm). Rounding is new for loose tenons (the single row stays exactly centred, byte for
byte) and right here for the reason biscuits gave: two rows are placed by a fence setting, which should be a number you can set.

**Choosing `c` (C1).** With tenon thickness `T`:
- hard constraints: each mortise at least one `wall` (1/8", 3 mm) inside the span, `c ≥ T/2 + wall`; a web of at least `WEB`
  (`rowConsts`: 1/8", 3 mm) between the two mortises, `c ≤ (w − T − WEB)/2` (`webBound`);
- the target is EQUAL wall and web, `c* = w/3 − T/6` (wall = web = `(w − 2T)/3`). Biscuits target `w/3` because a lens is thin; a
  tenon's thickness is a third of the stock, so centring the rows on the thirds would leave a web much thinner than the walls;
- `c` is the grid step inside `[T/2 + wall, (w − T − WEB)/2]` nearest `c*`, the lower on a tie; none: two rows do not fit.
  `rowDistance` gains an optional `target` argument (default `w/3`, so biscuits are byte for byte unchanged).

Worked: `w` 1 1/2", `T` 3/8": `c*` = 0.4375 = 7/16 → rows at 7/16 from each edge, walls 1/4", web 1/4". `w` 38 mm, Domino 8 mm:
`c*` ≈ 11.33 → 11 mm, walls 7 mm, web 8 mm.

**The stops and the run.** Each row's stops are computed as today at its own across place (`cutStops` over its run box,
`autoStopNeed` over its prism corners, plus the end margin, ceiled to the grid); the joint's two stops are the LARGER of the two rows'
at each end, so both rows share one usable run. Count, width and stations are computed ONCE from that run (as today) and copied to
both rows. `N` per row, `2N` mortise pairs per joint.

**Depth.** Unchanged and per side, the same on both rows (step 3 does not read the across place).

**The corner rule (step 7) (C9).** Works entry by entry as today, with one addition: a doubled side keeps ONE depth. When the rule
shortens any mortise of a joint's side, every mortise of that side (both rows) takes the least shortened depth, and the `hMin` and
still-meets checks read that depth. (Two doubled rails into a leg from adjacent faces typically meet on their inner rows only; per-row
depths would break G1 and split the Plans key's line.) The two rows of ONE joint never meet each other (the web; `p.joint === q.joint`
is already skipped).

**The decider (step 8).** Unchanged: every mortise of both rows is confirmed by `mortiseFaults` with every new mortise on its part, and
an ADDED fault on an existing feature skips the joint, as today.

**Auto falls back, never skips for doubling (C10).** On Rows AUTO, a joint planned with two rows that fails ANY later step (its stops
blocked, `W < 2T`, the row not fitting the run, the corner rule's skip, or a step-8 fault) is re-planned as the single row today's planner
would cut, never skipped for being doubled. Steps 2–5 fall back inline (biscuits' `[2, 1]` order). Steps 7–8 run over all joints together,
so a doubled Auto joint they skip is marked single and the whole plan re-runs (a fixed point, as `looseAgainPlan`'s; it terminates: each
pass marks at least one more joint single, or settles). Only then does a single-row failure skip, in today's words. A typed Rows 2 never
falls back: it skips (C7).

**Row labels and stored order (C11).** A joint's two rows are labelled by WORLD place across, side B's rows matched to side A's as
`buttLayout` does (flipped when `dot(s.v, A.v) < 0`); `row` is what pairs a mortise with its partner. Separately, a part's STORED mortise
list orders each station's two mortises by its own STORED frame's across order (min side first), so two mirrored copies of one
definition or Shape store the same list and `oneTargetPerGroup`'s positional `agreeMortises` agrees (a world-order list would swap the
rows on a copy mirrored across, and refuse with `looseLinkedDisagree`). Single-row lists are untouched (byte for byte). Test: a definition
with a copy mirrored across the across axis, doubled, plans without `looseLinkedDisagree`.

**The recogniser.** Unchanged: `looseTenonJoints` pairs mortises whose mouths coincide, so each row pairs with its own partner.
**The ASSERTION (step 10):** it already matches by both world mouth centres; what a doubled plan breaks is its lookup of side B's entry by
`k` alone (row 1's A would find row 0's B and throw on a correct plan). An `Entry` carries its `row` (0 or 1), and the lookup matches `k`
AND `row`. To test it on a hand-built swapped-row plan, the assertion may be pulled into an exported helper that the planner imports
(the builder's call; `exports.test.ts` applies).

## 4. The Rows field and Auto

`LooseFields` gains `rows: RowsField` (`1 | 2 | null`, `null` Auto). The planner's `opts` gains `rowsFor?: (j) => 1 | 2 | null`
(Again's; a null return falls back to the field), as `thicknessFor`.

**Sound (C2).** Two rows of thickness `T` across `w` are SOUND when the equal wall and web are each at least half the tenon:
`(w − 2T)/3 ≥ T/2`, i.e. `T ≤ 2w/7` (to EPS). Auto only ever doubles soundly; a typed `2` needs only the hard constraints of §3.

**Thick.** `w ≥ rowConsts(units).thick` (1 1/2", 38 mm), the biscuits' threshold, read on the contact's short side.

**Auto two-row thickness (C3).** The largest of the Thickness list (`1/4, 5/16, 3/8, 1/2`; metric `5, 6, 8, 10` mm) with `T ≤ 2w/7`;
none: the smallest. (1 1/2" → 3/8" (2w/7 = 0.43); 1 3/4" → 1/2" (0.5, sound to EPS); 2" → 1/2"; 38 mm → 10 mm (10.86).)

Per joint, the rows and `T`:
- **Rows `1`:** today's planner, byte for byte (centred, `autoThickness` on Thickness Auto).
- **Rows `2`:** `T` is the Domino's when a size is picked (a typed Thickness and `thicknessFor` are ignored then, as today), else the
  typed Thickness, else `thicknessFor`, else the Auto two-row thickness. When two rows do
  not fit (no grid step for `c`), the joint is SKIPPED (the butt planner's rule, BB C11), never silently one row:
  `the joint is too thin for 2 rows of 3/8" loose tenons (needs 1-1/8")` / `… for 2 rows of Domino 8 × 40 (needs …)`, the need
  `twoRowNeed(T, wall, WEB, per)` ceiled to the grid then the display tick (biscuits' `buttTooThinRows`).
- **Auto:** when the joint is thick: compute `T₂` as Rows `2` would; if `T₂` is sound AND two rows fit, two rows at `T₂`. Otherwise
  exactly the single row today's planner would cut (its own `T`, `autoThickness` on Thickness Auto). So a typed 1/2" on a 1 1/2"
  contact (not sound) stays one row; a Domino 10 on 38 mm (10 ≤ 10.86) doubles. A thin joint never reaches the two-row code.

Everything after `T` and the rows (depth, stops, count, width, the `W < 2T` and fits checks, the skips) is today's code reading the
chosen `T`; with two rows the stops are the larger of the two rows'.

**Loose tenon again (C4).** On Rows Auto, each job carries `rows`: `rowsKept` over its old side-A mortises' across CENTRES (a
mortise's `inset` from `acrossFrom`, mapped to the min side: `V − inset` from `'max'`, `V` the part's extent across), passed as
`rowsFor`. A typed Rows wins (passed as the field, `rowsFor` omitted, as BA-R1). The kept thickness (`thicknessFor`, already the max
of the old mortises' short sides) then applies to both rows. A kept `2` that no longer fits skips the joint and keeps its old
mortises (`LOOSE_AGAIN_KEPT`), as a kept Domino size that no longer fits.

**Remove loose tenons:** unchanged; it already takes every recognised pair and contact candidate.

## 5. Every other reader

Nothing new is stored, so every reader already sees two rows as more mortises. What each does (confirm by test where marked):
1. **Properties**: each mortise its own row, as today.
2. **Cut list / Buying**: the `Loose tenons` row counts tenons of one size, so a doubled joint of N stations adds `2N` (test).
3. **Hardware**: `Domino joints` counts recognised pairs: `2N` for a doubled Domino joint (test).
4. **Weight**: per pair (`jointFills`), unchanged.
5. **Viewport, drawings, section**: per mortise, unchanged.
6. **The Plans key (C5)**: a loose or Domino joint whose part-side mortises stand at exactly two across places with equal counts
   (`printedRows` over their across centres) prints the rows, biscuits' grammar:
   `Loose tenon, 2 rows of 3 mortises 3/8" × 2", 1" deep` and `Domino 8 × 40, 2 rows of 3 mortises`. Anything else prints as today
   (byte for byte for every single-row joint). `looseTenonKeyText` and `dominoKeyText` take the rows (1 | 2).
7. **The success note (C6)**: biscuits' `in 2 rows` tail: `Loose-tenoned 4 joints in 2 rows.` when every joint doubled,
   `Loose-tenoned 4 joints, 2 in 2 rows.` when some did; Again's note the same (`Loose-tenoned 4 joints again, 2 in 2 rows.`).
   `LoosePlan` gains `doubled: number` (joints planned with two rows).

## 6. The panel

`LooseTenons.tsx` gains the Rows select after Count (biscuits' `BISCUIT_FIELD_ROWS`, `BISCUIT_ROWS_LABEL` option labels reused through
`looseTenonText.ts` re-exports, so the words stay one home). It is shown for shop-made and Domino alike. Again reads it as above.

## 7. Invariant text

Inv 71 gains (FULL in `docs/invariants.md`, CONDENSED in `CLAUDE.md`): **doubled rows (fu 902): symmetric about the contact (one
`c` from each across edge, on the grid, nearest equal wall and web), one run, one set of stations, one size and depth; Auto doubles
only THICK joints where two SOUND rows fit; the single row is byte for byte as before.** No PROHIBITION added or widened.
`docs/module-map.md`: `rowDistance`'s target argument. `docs/versioning.md`: nothing (no bump).

## 8. Verification

**Unit (the planner's matrix on the loose-tenons fixtures, mutation-tested per the working agreement):**
- Rows 1 and every existing suite unchanged (byte for byte; the default field value `null` on a THIN joint is today's output).
- Auto on 1 1/2" (two 3/8" rows at 7/16"), 1 3/4" (two 1/2"), 1 7/16" (one row, not thick), a typed 1/2" on 1 1/2" (one row, not
  sound), metric 38 mm, Domino 8 and 10 on 38 mm, Domino 10 on a 1 1/2" (38.1 mm) contact.
- Rows 2 on a too-thin joint skips with the need; with Thickness Auto picks the two-row thickness; typed Thickness honoured.
- Stops: a cut near one row's end raises BOTH rows' stop at that end; stations identical across rows.
- The tightened ASSERTION throws on a swapped-row partner (hand-built); the count-only form would not.
- Mirrored A (the `flip` rule), a linked pair and a definition copy doubled.
- Two doubled rails into one leg from adjacent faces: the corner rule shortens BOTH rows of a side to one depth (C9).
- Auto fallback (C10): a cut beside one row's end on a thick rail plans ONE row (not a skip); a step-8 fault only on an outer row
  falls back to one row through the re-run; typed Rows 2 in both cases skips.
- Stored order (C11): a definition copy mirrored across the across axis, doubled, plans (no `looseLinkedDisagree`).
- Again: Rows Auto keeps 2 and keeps 1; typed overrides; kept 2 that no longer fits keeps old mortises.
- Plans key, success notes, cut-list and hardware counts as §5.
- `rowDistance` with the default target: biscuits' suites unchanged.

**Browser (dev server in the user's Chrome, `docs/browser-verification-doubled-loose-tenons.md`):** a 1 1/2" rail into a leg,
Auto: two rows drawn as wood, Properties lists 2N mortises; Rows 1 gives today's single row; Rows 2 on 3/4" stock names the skip;
Again keeps two rows; a Domino joint doubles and Hardware counts 2N; the Plans key line. No paid runs.

## 9. Calls (Claude's, 2026-12-01, under "use your best judgement")

- **C1, target equal wall and web (`w/3 − T/6`), not biscuits' `w/3`.** A tenon is a third of the stock; `w/3` would leave a 1/8"
  web beside 5/16" walls on 1 1/2". Cost if wrong: one constant; stored joints keep their numbers.
- **C2, sound = each wall and the web at least `T/2`.** Keeps Auto from doubling 1/2" tenons on 1 1/2" (web 1/6") while letting a
  Domino 10 double on 38 mm. Cost if wrong: Auto doubles more or fewer joints; Rows 2 is always available.
- **C3, Auto doubling thins the Auto tenon** (1 1/2": one 1/2" becomes two 3/8"), the user offered this as option (a). Cost: a user
  who wants one fat tenon on thick stock types Rows 1 (one click).
- **C4, Again keeps rows by `rowsKept`** over across centres (biscuits' C5). Cost: none beyond biscuits'.
- **C5, the Plans key names rows** in biscuits' grammar; single-row lines unchanged.
- **C6, the success note's tail** in biscuits' words.
- **C7, typed Rows 2 skips, never falls back**, and ignores soundness (the user asked for it). Cost: a thin web the user chose.
- **C8, one thick threshold (1 1/2", 38 mm)**, biscuits'. Not a separate loose-tenon constant.
- **C9, one depth per doubled side** (the least the corner rule gives either row). Cost: an outer row a little shallower than it
  could be at a leg corner; the alternative breaks the joint's one-depth rule and the Plans line.
- **C10, Auto falls back to one row on any later failure**, by an inline fallback in steps 2–5 and a re-run for steps 7–8. Honours
  the anti-goal (Auto never loses a joint it cuts today). Cost: a second planner pass when it fires.
- **C11, rows paired by world place, stored in each part's own across order.** From the builder check: a world order would make a
  mirrored copy's list disagree positionally. Cost: none for single rows.

Builder check (2026-12-01): two questions (fallback, corner depths) answered as C10 and C9; two code mismatches fixed (a Domino's
thickness wins, §4; mirrored stored order, C11); the step-10 assertion's description corrected.
