# Loose tenons (fu 674) — design

Date: 2026-11-30. Production `007fadf7`, schema 44. **No schema change** (§4).

Status: APPROVED 2026-11-30; built on branch `loose-tenons`, MERGED (`38d81fc2`) and DEPLOYED 2026-12-01 (`index-iISfl2LR.js`); browser check 24 PASS (`docs/browser-verification-loose-tenons.md`). The *Amended (build)* block (LT-R1–R16) is recorded below, APPROVED by the user 2026-12-01.

Read first: the apron tenons spec (`2026-11-02-sloyd-apron-tenons-design.md`, "AT"; its §3.3 stored `Mortise` and `mortiseFaults`,
§5.1 the seated recogniser) and the butt biscuits spec (`2026-11-06-sloyd-butt-biscuits-design.md`, "BB"; its §8 Biscuit the
joints, whose contact finder, skip rules and planner steps this round reuses). Inv 67 governs the mortise; inv 70 is the pattern
for a recognised pair of hole-like features.

The user picked loose tenons from four candidates (2026-11-30) and then said "use your best judgement" to the brainstorming
questions. Every choice below not quoted from the user is my call, marked **C-n** in §12 with what it costs if wrong.

## 1. What and why

A loose (floating) tenon is a separate slip of wood glued into two matching mortises, one in each part: what a Domino or a
router mortising jig makes. In a modern shop it is the commonest frame and carcase joint after screws and biscuits: a rail into a
stile, a face-frame rail, an apron into a leg, a shelf into a side, and edge to edge for alignment.

Sloyd stores mortises (schema 37, inv 67) and recognises a joint only when a tenon CUT ON a part's end seats in one
(`seatedInMortise`). A loose-tenoned rail has no tenon of its own: its end carries a mortise too. So today the user can model the
two mortises by hand (Properties, Add mortise) but the design check calls the rail unsupported, the cut list has no tenon stock,
and nothing lays the joint out. fu 674 asked for this on aprons; the biscuit rounds showed the same layout serves every square
butt joint, so this round does it the way Biscuit the joints did.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) **The joint**: two fault-free BLIND mortises on two different parts, axes opposed, sections equal, mouths coinciding across
  the contact (§6). It holds either part toward the floor (inv 39 (d)). One loose tenon is a joint.
- (G2) **The tenon is DERIVED, never stored**, as a spline or key is: thickness and width from the mortises' section, length the
  sum of their depths less the two clearances (§5). It appears in a `Loose tenons` cut-list block, in Buying, and in weight.
- (G3) **Loose tenon the joints**: on the multi-selection panel, beside Biscuit the joints. One action finds every square butt
  contact between selected parts (BB §8.1's `buttJoints`, unchanged), cuts N matching mortise pairs across each, and makes ONE
  undo entry. Whole-action refusals before `edit()`; per-joint conditions SKIP the joint and name it (BB's ruled pattern).
- (G4) **fu 674's plumb case for free, for PLAIN aprons**: a plain part's end against a square leg's face is an end ↔ broad-face
  (or end ↔ edge) contact, so a plumb table drawn with plain aprons is loose-tenoned by selecting legs and aprons, the two
  mortises in each leg cleared by §7.2's corner rule. No change to `aprons.ts`. *[Builder check Q1: Add apron's own aprons are
  never offered: a dowelled apron's end bores mark the contact joined, and a tenoned apron's box runs into the leg so `faceContacts`
  never lists it. fu 674 stays open for the Apron section's `Loose tenon` joint.]*
- (G5) **Identity**: a project with no recognised loose-tenon pair is byte for byte as before in every reader. Nothing is stored
  that a mortise does not already store.

**Non-goals** (follow-ups, §11)
- Raked or leaning legs (`buttJoints` refuses a leaning part, `buttLeaning`), the Apron section's Joint select offering
  `Loose tenon`, and oblique pairs (the recogniser accepts tilted pairs, §6, but nothing plans one).
- Round-ended mortises and tenons (a Domino's and a router's real shape). v1's mortise is inv 67's rectangle and the cut list
  lists a square-edged blank.
- Dominos as bought hardware (counted like biscuits, inv 55) instead of cut stock; a picked tenon material (needs a stored field,
  so a schema bump).
- Loose tenon the joints again, and Remove loose tenons on a multi-selection (v1: each mortise row's own Remove).
- Doubled rows across thick stock, an off-centre row (a reveal), end ↔ end and broad ↔ broad contacts.
- Joint callouts on Plans, Generate and joinery authoring them, editing a paired mortise's numbers in place.

**Anti-goals**
- **A joint granted by proximity** (inv 58). Mortises that only roughly line up are two empty mortises.
- **A new mortise decider or a widened fault rule.** Every planned mortise is judged by `mortiseFaults` exactly as a hand-placed
  one; inv 67's PROHIBITIONs stand as written.
- A mortise that seats a cut tenon ALSO counted as half of a loose pair (one joint per mortise, §6).
- Any change to a project with no loose pair (G5), or to how a cut tenon seats.

## 3. The stored form: two ordinary mortises

Nothing new is stored. Each half is an inv 67 `Mortise`, written through `withMortises`, with the fields Add mortise writes: `face`
and `from` the contact face (`'length'` for a part's END, `'width'` an edge, `'thickness'` a broad face), `along`/`alongFrom`/
`station` the run, `acrossFrom`/`inset` the across place, `long` (the tenon's width, along the run), `short` (its thickness),
`depth` (blind, always), and NO `through`, step, tilt or twist.

**A mortise in END GRAIN is new ground.** Every mortise so far enters a leg's face; `face: 'length'` has been reachable by Add
mortise but has no test of its own (only `levelEnds.test.ts`' refusal). The build adds `mortises.test.ts` coverage of an end-face
mortise through `mortiseFrame`, `mortiseFaults` (each clause), lines, section caps, snaps, mirrors and an end miter (a mitered end
faults `off-flat`, as it should), before the planner relies on it.

## 4. What an older build does with it (no bump)

Every build from schema 37 on stores and validates both mortises unchanged. Rolled back, a loose-tenoned project loads with its
mortises intact; it loses only what is DERIVED (the joint, so the design check calls the rail unsupported; the `Loose tenons`
cut-list block and its weight). Nothing is dropped and the next autosave erases nothing, so rolling forward again restores it all.
That is not the silent loss that sets a bump (CLAUDE.md, Versioning: a bump exists for the refusal gate). **No bump.** Rollback
cost: free to any build back to the current boundary (CLAUDE.md's rollback line is unchanged).

## 5. The tenon (derived)

For a recognised pair (§6) with mortises `ma` (on part A) and `mb` (part B):
- **thickness** `T = ma.short`, **width** `W = ma.long` (equal to `mb`'s to 1e-9 by §6);
- **length** `L = ma.depth + mb.depth − 2c`, `c = mortiseClearance(units)` (1/16", 2 mm; `aprons.ts`, the one clearance), the
  blank rounded UP to the grid (`keyOf`'s rule: never short). §6 requires each depth `> c`, so `L > 0` always.
- **material**: part A's (A = the joint's first part in recogniser order, §6) (C6). **grain** along `L`.
- **Weight** (inv 63): an EQUAL-VOLUME swap, as `splineFills` and `fillDelta` do (builder check Q2, C10): for each joined
  mortise, the engaged volume `T × W × h` (its depth less the clearance; the clearance void is ignored, as holes are) of its part's
  wood is swapped for the tenon's material, in that part's own cut-list group (so the total stays the sum of the groups). Side A
  swaps like for like (zero change); side B changes only when B's material differs from A's. So a same-material project weighs
  byte for byte as before. A material with no density makes the total partial and names it (inv 63).
- **Cut list**: a `Loose tenons` block after `Keys`, present only when the flat document has a loose pair, absent — never `[]`
  — otherwise. One row per exact (material, L, W, T), `N × L × W × T, <material>` (draft), pieces as plain `Board`s for Buying to
  pack, numbered on in the one series. Hidden parts and every Definition copy count (inv 43).
- **Hardware**: none (C3).

## 6. The joint and the recogniser (`looseTenons.ts` `looseTenonJoints`, THE recogniser)

`looseTenonJoints(flat, taken?)`: over the flat document's parts in world order, mortises in stored order; candidates are mortises
that are fault-free (`mortiseFaults(b, m, bandTypes)` empty), BLIND, with no step, and NOT seating a cut tenon (`mortiseJoints`
runs first and its mortises are taken: C4). Two candidates on two DIFFERENT parts pair when, in the WORLD (through `toWorld`, the
lean composed):
1. their axes are antiparallel (1e-9): each points INTO its own part and away from the other;
2. their sections' edges are parallel and sizes equal (1e-9), in either pairing (long ↔ long and short ↔ short, or the turned
   pairing), as `seatedInMortise`'s condition 3;
3. their mouths' four world corners coincide both ways within `TOUCH` (the miter matcher's `covered`, as BB §6's face pairs);
4. each `depth > c` (§5).

First match wins; each mortise is used once. **Gated** (G5): unless two different parts carry a candidate, nothing is scanned and
the result is `[]` (one scan, as `mortiseJoints`).

- **Support** (inv 39 (d)): `partners` reads every loose pair toward the floor only, both parts, no coverage threshold; the outer
  test's "held without me" rule as for every (d) kind.
- **Overlap** (inv 38): the two mortises of a recognised pair join the exempt holes (they already are hole-like; nothing occupies
  them, since the tenon is never a solid).
- **One joint per mortise across kinds**: a mortise taken by `mortiseJoints` is never a loose half. Mortise to fit and Add apron
  never write a mortise facing another mortise, so no existing project changes reading.

## 7. Loose tenon the joints

### 7.1 The joints and the conditions

Exactly BB §8.1: `buttJoints` over the selected parts (end ↔ broad face and end ↔ edge when A's WHOLE end is in the contact;
edge ↔ edge; edge ↔ broad face unless either part is `THIN_PANEL` or thinner), its contact rectangle, run and across. **Factored,
not copied**: the contact finder and the per-joint "shaped" and "already joined" tests move out of `biscuits.ts` to a shared
`buttContacts.ts` (or stay and are imported; the builder's call, recorded), so the two planners read ONE finder.

- **Whole-action refusals** (before `edit()`): a leaning part (`buttLeaning`), and the link and definition rules (no mirror rule: see inv 71)
  (`oneTargetPerGroup`, `outsideDefinition`, `linkSplit`, as `buttBiscuitPlan` calls them; `finishSlotPlan` is miter-only and is
  not used: builder check Q6), unchanged.
- **Per-joint, SKIPPED and named** (BB's ruled pattern): a shaped contact (an angle cut, curve or profile meeting the contact
  rectangle); a contact already joined (BB's list, which already names mortises, now also an existing loose pair: draft `already
  loose-tenoned; remove its mortises first`); a face biscuit slot in the contact; no size fits (§7.2); a planned mortise that
  `mortiseFaults` faults (named by kind, decider order).
- When every offered joint is skipped the action changes nothing and the note names them all.

### 7.2 The numbers (closed form, never a search over the decider)

Per joint: the contact rectangle's RUN (long side) and ACROSS (short side); each part's EXTENT along its own contact normal
(how deep it can take a mortise).

- **Thickness** `T`: Auto (default) is the largest of `1/4", 5/16", 3/8", 1/2"` (metric `5, 6, 8, 10` mm) not more than a THIRD
  of the across (C1); when none is, the SMALLEST of the list while its walls still fit (builder check Q4: a 1/2" divider takes
  1/4" with 1/8" walls). Typed: any length. Centred EXACTLY across (BB C4: flat parallel faces, no fence setting). Skip when
  `across − T < 2 × 1/8"` (3 mm walls) (draft `too thin for a loose tenon`).
- **Half-depths** `hA`, `hB` (the tenon's engagement each side): Auto `h = min(1", extent − wall − c)` (25 mm metric), `wall` 1/8"
  (3 mm), rounded DOWN to the grid, per side (so a rail's end takes the full 1" and a 3/4" panel's broad face takes 9/16"). Typed:
  one `Depth` for both sides. Each mortise's stored `depth = h + c`. Skip when either `h < 3/8"` (9 mm) (draft `too shallow`).
- **Count** `N`: Auto `round(run / spacing)`, at least 1, at most 24, spacing BB's (about 6" on end joints, 8" on edge joints).
  Typed 1–24.
- **Width** `W` (along the run): the usable run is `run − stop0 − stop1`, each stop the end margin 1/4" (6 mm) plus BB's cut and
  band stops (`cutStops`, band strips) generalised from the lens to the mortise's rectangle. Auto `W = min(2", (usable − (N−1)·g)/N)`
  (50 mm metric), `g` = 1/4" (6 mm) between tenons, rounded DOWN to the grid (C2). Typed: any length. Skip when `W < 2T` (draft
  `too short for a loose tenon`) or a typed `W` does not fit.
- **Spacing**: even. Tenon `i` of `N` is centred at `stop0 + usable·(2i + 1)/(2N)`, rounded by **inv 68's rule (D8, R5)**: each
  placement from its NEARER run end (`symmetricRound`, a lone middle tenon exact), as the biscuit planners do (builder check Q5).
  B's mortise is written from the SAME world mouth as A's, so the mouths coincide bit for bit. A mortise's `station` and `inset` are
  its CENTRE (inv 67), so the writer is a mortise version modelled on `buttBiscuitPlan`'s side writer, not `worldSlot0` itself
  (builder check Q6).
- **Corners (two joints into one part)** (builder check Q1, C9): after the per-joint numbers, the planned mortises on each part
  are confirmed TOGETHER. Where two of them would meet (a leg taking two aprons at one height), each of those two mortises' half-
  depth on THAT part is cut to the largest grid value whose prism clears the other's by `TOUCH` (closed form: the other prism's
  near side along this mortise's axis, less the clearance and `TOUCH`, rounded DOWN); the partner side keeps its own depth, so the
  tenon is shorter on the leg side only. A half-depth that falls under 3/8" (9 mm), or a meet the closed form does not clear (not a
  square corner), SKIPS the later joint in world order and names it (draft `would meet <other joint>'s mortise`).
- **Existing features** (builder check Q3, C11): `mortiseFaults` sees other mortises and bores but not slots, kerfs or rect
  tenons. So every existing miter slot, key kerf, face biscuit slot, rect and round tenon on each TRIAL part is re-confirmed by its
  own decider (the fu 857/858 pattern, inv 70); a joint whose mortise ADDS a fault to any of them is SKIPPED and named. `mortiseFaults`
  is not widened.

Before the plan is written the builder MEASURES, through the real code, what Auto gives on §14's fixtures and records it in the
plan; §14's expectations follow the measurement, not this section's arithmetic.

### 7.3 The plan (`looseTenonPlan(doc, ids, fields)`, pure, in `looseTenons.ts`) and the action

BB §8.3's steps, factored (mortise versions of the side writer and the post-condition, modelled on `buttBiscuitPlan`): the stored form per side, mirrors through `mirrorMortise`; every mortise confirmed by `mortiseFaults` (a planned fault SKIPS its joint,
named); one storage target per group, the definition rule and the link post-condition; **the recogniser ASSERTION**: every planned
joint's pairs appear in `looseTenonJoints` on the result, one per mortise, or the planner throws; ONE undo entry; exploded is a
silent no-op (inv 47). Success note `Loose-tenoned N joints` (draft) plus the skipped joints. All strings in a new
`looseTenonText.ts`, for a copy review after the build.

### 7.4 Panels

- **Multi-selection**: a `Loose tenons` section after `Biscuits`, shown when `buttJoints` offers at least one joint: `N butt
  joints` (draft), fields Thickness, Width, Depth (each Auto or typed; inv 5's field contract), Count (Auto, 1–24), and the action.
  Inside `EditLock`.
- **Properties, Mortises section** (hand tenons G2): a mortise that is half of a recognised pair reads `for a loose tenon into
  <partner>` (draft), its fields READ-ONLY (C5); Remove stays and removes that mortise only (the partner becomes an ordinary
  unpaired mortise, its row editable again).

## 8. Every other reader

| Reader | Rule |
|---|---|
| Design check | support (§6); a faulted mortise reports as today |
| Cut list, Buying, weight | §5 |
| Part diagram, drawings, section, X-ray, snaps, explode | as any mortise today (no new lines); a loose-free drawing is byte for byte unchanged |
| Plans | mortise lines as today; no callout (non-goal) |
| Joinery, Repair, a joined Refine (inv 41) | refuse a mortised part as today (`joineryRefusal`) |
| Refine (inv 56) | a mortised part is kept whole as today (`keptWhole`) |
| Stretch, Level the ends, box joints, dovetails, resizes | as a mortised part today (Level the ends refuses a mortise in a length face, `LEVEL_CUTS_MORTISE`); a resize that separates a pair leaves two mortises, the check reports it |
| Hardware | none (§5) |
| Generate | unchanged; its schema byte-identical (fu 322) |

## 9. The site walk

Every site that calls `mortiseJoints`, `seatedInMortise`, `partners`, `jointFills`, `splineFills`/`keyFills`, or builds the cut list's
`splines`/`keys` blocks is walked (`grep -rln`), and the plan records each decision: it reads cut tenons only and stays; it must
also read loose pairs (support, weight, cut list, Properties' row); or it must not (Mortise to fit, the apron planner, `throughRelations`).

**Invariants**: a new **inv 71** (full in `docs/invariants.md`, condensed in CLAUDE.md, every PROHIBITION verbatim in both). Draft:
*A loose tenon is two ordinary blind MORTISES (inv 67) on two parts, mouths coinciding across a contact; nothing about it is stored
but them. `looseTenons.ts` is its ONE home: `looseTenonJoints` THE recogniser (after `mortiseJoints`; one joint per mortise),
`looseTenonPlan` the ONE planner, the tenon DERIVED (its length the two depths less two clearances, A's material). Loose-free is
byte for byte as before. **PROHIBITION: never pair a mortise that seats a cut tenon, never pair by proximity, and never widen
`mortiseFaults` to let a planned mortise pass.*** Inv 38's exempt holes, inv 39 (d)'s kinds, inv 63's fills and inv 67's "one
joint per mortise" widen to name it.

## 10. Precedents reused, not reinvented

`buttJoints` and BB's skip/refuse split; `worldSlot0`'s shared world mouth; `finishSlotPlan` and kin; `mortiseFaults`; the spline
cut-list block and `jointFills`; `mortiseClearance`; the planner assertion pattern (BB §8.3, inv 70).

## 11. Follow-ups to file with this round

Raked legs / canted contacts and the Apron section's `Loose tenon` joint (narrow fu 674 to this); round-ended mortises and tenons;
Dominos as counted hardware; a picked tenon material (schema); Loose tenon the joints again and Remove loose tenons; doubled rows;
an off-centre row; joint callouts; Generate and joinery authoring; the copy review of this round's strings.

## 12. My calls, and what each costs if wrong

- **C1, Auto thickness a third of the across, from a standard list.** The shop rule for tenons; the list is the common router bits
  and Domino cutters. *Cost if wrong:* the user types a size.
- **C2, Auto width capped at 2" (50 mm), one row, even spacing.** A shop-made loose tenon is about as wide as the rail allows; a
  Domino is narrower (the user types it). *Cost if wrong:* wider tenons than the user's habit.
- **C3, the tenon is cut stock, not hardware.** It covers shop-made tenons and lists a Domino's stock honestly; counting Dominos
  as bought is a follow-up. *Cost if wrong:* a Domino user sees a cut-list row where they expected a Hardware line.
- **C4, cut tenons claim mortises first.** Mortise to fit and Add apron's mortises keep their meaning; a loose pair is only ever
  two otherwise-empty mortises. *Cost if wrong:* none reachable (nothing writes a facing pair except this planner).
- **C5, a paired mortise is read-only in Properties.** Editing one half would silently separate the joint; the cam-pair precedent
  refuses such an edit, biscuit slots are read-only. *Cost if wrong:* a resize of a tenon means Remove both and re-plan.
- **C6, the tenon's material is part A's.** Nothing stores a choice (no bump); the parts usually share a wood. *Cost if wrong:* a
  walnut rail into an oak leg lists a walnut tenon; a picked material is a follow-up.
- **C7, no schema change** (§4): derived, recognised by shape, as face biscuit pairs. *Cost if wrong:* none to data.
- **C8, the planner, not the Apron section** (G4). Fewer surfaces; plumb PLAIN aprons come free. *Cost if wrong:* a table made by
  Add apron needs its aprons drawn plain, or the Apron section's option (fu 674 stays open for it).
- **C9, two mortises in one part shorten on that part's side** (§7.2 Corners). The shop answer is a shorter or mitered tenon tip
  (fu 707); shortening is closed form and keeps both joints. *Cost if wrong:* a leg-side engagement shallower than the user would
  cut; they type a Depth.
- **C10, weight swaps equal volumes** (§5): a same-material project weighs as before, and the clearance void is a hole (ignored).
  *Cost if wrong:* a few grams of glue-line air unaccounted.
- **C11, existing slots, kerfs and tenons are re-confirmed on the trial parts** (§7.2), skip-and-name, without widening
  `mortiseFaults`. *Cost if wrong:* a stricter skip than needed; the note says why.

## 13. Questions for the user

None. The builder check (2026-11-30) asked six; all six are settled above as my calls (Q1 → G4, C8, C9; Q2 → C10; Q3 → C11;
Q4 → §7.2's thickness fallback; Q5 → inv 68's rounding; Q6 → mortise versions of the writer and post-condition), under the user's
"use your best judgement".

## 14. Verification

- **Unit (TDD)**: end-face mortises (§3) first. `looseTenonJoints`: a pair found; antiparallel only; the turned pairing; a size off
  by 1e-6 refused; mouths off by more than `TOUCH` refused; a mortise seating a cut tenon never paired; a faulted or through or
  stepped mortise never paired; mirrored instances and across assemblies; gated identity. Support: a rail held by two loose
  tenons; held without me. `looseTenonPlan`, §7.2 MEASURED first: a rail-and-stile door frame (2 1/2" rails, 3/4" stock); a
  carcase (3/4" side to top, a 1/2" divider taking 1/4"); a 30" glued-up top of three boards; a plumb four-leg table with plain aprons, flush and centred (G4, the corner rule), and an Add apron table (not offered); each skip named;
  each whole-action refusal before `edit()`; one undo entry; the assertion; the link post-condition. Cut list rows exact, weight
  sums, the identity across every reader (G5). Mutate every test that guards an ordering, a refusal or a pairing.
- **Browser** (the user's Chrome on the dev server, `localhost:5199`): a door frame and a table loose-tenoned Auto; X-ray and a
  section through a joint; the design check passing; the cut list's `Loose tenons` block; Buying; one undo removes every mortise;
  Properties' paired row. By-eye items go to the user.
- **Build and suite**: `npm run build`, the full suite, perf guards quiet.

## Amended (build)

Rulings and differences from the build: 2026-11-30 to 2026-12-01, branch `loose-tenons` off master `e59ea976`, commits
`e59ea976..1233fb79` (Tasks 1–7; Task 8 the records). Every code task was reviewed clean; Tasks 2, 4, 5 and 7 each took one fix round.
The sources are the controller's ledger `.superpowers/sdd/2026-11-30-sloyd-loose-tenons/progress.md` and the plan's *Amended (build)*
block (`docs/superpowers/plans/2026-11-30-sloyd-loose-tenons.md`, Task 5's measured table). **Status: APPROVED by the user 2026-12-01.**
Each line says what was decided, why, and what it costs if wrong. Inv 71, and the widened invs 38, 39 (d), 63 and 67
(`docs/invariants.md`), state the build. Where this block and §1–§14 differ, this block governs.

- **LT-R1 (Ruling 4, §5): the tenon's thickness is the SMALLER section side, its width the larger.** `looseTenonOf` takes
  `T = min(ma.long, ma.short)`, `W = max(…)`, not §5's `T = ma.short`, `W = ma.long`: a half stored in the turned pairing has
  `long < short`, and a tenon's thickness is its smaller side. *Cost if wrong:* a square-ish tenon's row orders its sizes by size,
  not by storage.
- **LT-R2 (Ruling 5, §5): the clearance moved.** `MORTISE_CLEARANCE` / `mortiseClearance` moved from `aprons.ts` to `mortises.ts`
  (the constant module-private, the reader exported); `aprons.ts`, `mortiseFit.ts` and `RectTenons.tsx` import it from there. Reading
  it from `aprons.ts` pulled the planners' import graph into the recogniser, a runtime cycle once `designCheck.ts` imports it.
  *Cost if wrong:* a few import edits.
- **LT-R3 (Ruling 6, §7.3): the planner's home is `looseTenonPlan.ts`, not `looseTenons.ts`.** One planner module still (the ONE-home
  rule kept); the recogniser stays a light leaf for `designCheck.ts`, `cutlist.ts` and `weight.ts`. *Cost if wrong:* one more file.
- **LT-R4 (Ruling 7, §5): the `Loose tenons` rows group by the ROUNDED blank**, (material, `L` rounded UP to the grid, `W`, `T`), as the
  Keys block does, not by the exact `L`: two rows printing the same line are a defect, and inv 18 rounds what is bought. *Cost if
  wrong:* two tenons an ulp apart in length share a row (correct for buying).
- **LT-R5 (§7.1, the builder's call asked for): the contact finder stayed in `biscuits.ts`.** `buttJoints` is imported unchanged and
  `faceBlocked` is now exported from `biscuits.ts` and imported (not copied); no `buttContacts.ts`. The other shared steps (`cutStops`,
  `autoStopNeed`, `boxEnd`, `runBox`, `symmetricRound`, `oneTargetPerGroup`, `outsideDefinition`, `writePlanned`, `linkSplit`) are
  `splines.ts`' exports. *Cost if wrong:* a later move of the finder, mechanical.
- **LT-R6 (Ruling 9, §7.1): a leaning part refuses in a LOOSE-TENON sentence** (`looseLeaning`: `<name> leans — clear the lean before
  loose-tenoning its joints.`), not `buttLeaning`'s biscuit sentence, which named the wrong action. `buttJoints`' only refusal is the
  lean; the planner re-says it and THROWS on any other refusal string (fu 908). *Cost if wrong:* one string.
- **LT-R7 (Ruling 11, §7.1/§7.2): an existing feature's ADDED fault is named by FEATURE and KIND** (`looseFeatureFaultReason`: slot,
  kerf, biscuit slot, tenon; the fault word from that feature's own decider), not always `meets`. *Cost if wrong:* a kind-to-words map.
- **LT-R8 (Ruling 10, §7.2 Corners): two mortises meeting HEAD-ON** from opposite faces of a thick post (antiparallel, not square) are
  not a corner: the later joint SKIPS (`would meet`), as §7.2's "a meet the closed form does not clear" reads. C9 covers perpendicular
  corners only. Shortening both is fu 907. *Cost if wrong:* a through-post table loses one joint, named in the note.
- **LT-R9 (Ruling 12, §7.4): the partner map is computed ONCE per mortise list** (`RectTenons` calls `looseLockedMortises` (final fixes; was `loosePartnersOf`) in a memo and
  passes each row its partner), never a `flatDocument` plus a full recogniser scan per row per document change. *Cost if wrong:* a prop.
- **LT-R10 (Ruling 13, §7.4): the `Loose tenons` section keeps showing its note or refusal**, as `BiscuitJoints` does; a success never
  vanishes. (Corrected in the final fixes: the section does NOT hide after a run. `buttJoints` never filters joined contacts, so it
  offers the same joints again, and a second press skips every one as `already loose-tenoned`.) *Cost if wrong:* none.
- **LT-R11 (beyond C5): the STORE refuses an edit of a paired mortise** (`updateMortise` → `LOOSE_MORTISE_LOCKED`, `This mortise is
  half of a loose tenon; remove it and loose tenon the joint again.`, before any mutation), not only the UI's read-only row: no caller
  can silently separate a joint. Told the user at the plan handoff. A no-op edit of a paired mortise also returns the refusal
  (record-only, fu 911). **The lock covers the whole STORAGE GROUP** (final fixes): a mortise is SHARED (inv 45), so the edit reaches
  every Shape user and Definition placement; it is refused when the mortise is paired on ANY of them (`looseLockedMortises`, the ONE
  reader of the store gate and the panel). *Cost if wrong:* a caller that meant to resize one half must Remove and re-plan.
- **LT-R12 (§6): the recogniser takes no `taken?` argument.** `looseTenonJoints(flat)` runs `mortiseJoints` itself, only when some
  part has a BUILT rect tenon (the design check's gate), and claims its mortises (C4). The gate `hasLooseCandidates` reads only
  blind, step-free mortises on two different parts, no faults and no geometry. Mortises are used once keyed by part index AND id (ids
  repeat across copies). *Cost if wrong:* none reachable.
- **LT-R13 (§7.1, §7.2): outcomes the spec did not list.** Whole-action refusals `LOOSE_COUNT` (a typed Count outside 1..24, before
  anything) and `LOOSE_NO_JOINT` (no offered joint); a per-joint skip `looseInTheWay` (a cut or edging no stop clears, `cutStops`'
  `blocked`). `already loose-tenoned` is judged BEFORE `faceBlocked` (whose one-wall probe would name the mortises `already joined`).
  *Cost if wrong:* copy only.
- **LT-R14 (§7.3): the assertion matches by BOTH world mouth centres within `TOUCH`**, each recognised pair used once, never a count
  (stricter than §7.3's "appear in `looseTenonJoints`"): a recogniser pairing a mortise with its neighbour's partner fails it.
- **LT-R15 (§7.2 Corners, Claude's call in Task 5): a corner is two planned mortises that meet ONLY each other** (neither meets anything
  alone; any other meet is the decider's, step 8); after a skip the rule re-runs from the UNSHORTENED depths, so the earlier joint's
  mortise returns to full depth. *Cost if wrong:* a deeper leg-side mortise than a one-pass rule would leave.
- **LT-R16 (the plan's Task 5 Amended block, measured): Auto on the fixtures equals the hand arithmetic; no planner defect.** Door
  frame (2 1/2" rails, 3/4" stock): T 1/4", h 1" / 1", N 1, W 2"; metric (63 × 19 mm): 6 mm, 25 / 25 mm, 1, 50 mm. Carcase sides into
  bottom and top (3/4"): 1/4", 1" / 9/16", 2, 2"; a 1/2" divider: 1/4" (walls exactly 1/8"), same. A 30" top of three boards edge to
  edge: 1/4", 1" / 1", 4, 2". Plumb table, plain 3/4" × 4" aprons: FLUSH 1/4", 1" / 1", 1, 2" (no corner meets); CENTRED the same but
  the leg side 5/8" (the corner rule, both leg mortises). Substitutions: the plan's "typed 3/8" on 3/4" stock is too thin" is wrong
  arithmetic (it fits; pinned as the control, the too-thin test types 9/16"); Ruling 2's typed Count 6 on a 4" apron is too short
  (typed 5 fits: the control); the linked-disagree test links the two STILES (linked rails share every section number, and a rail
  moved proud is no longer offered, so it is the `looseLinkSplit` test). Pinned in `looseTenons.measure.test.ts`.

Also recorded, no ruling needed: the loose pieces take the parts' PLAIN planing note in Buying (a loose tenon is long grain; copy
review fu 906); `isLooseTenonPiece` pieces are packed as key pieces (`thinPiece`, never glued up); `src/exports.allow.json` lost four
entries (`aprons.ts:MORTISE_CLEARANCE`, `biscuits.ts:FaceSide`, `mortises.ts:mirrorMortise`, `splines.ts:boxEnd`, each now imported
by production code), and never grew (Ruling 1).
