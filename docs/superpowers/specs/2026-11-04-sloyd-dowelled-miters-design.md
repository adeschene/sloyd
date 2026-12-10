# Dowelled miters (fu 680) — design

Status: APPROVED 2026-11-04 ("approved"). Builder check taken 2026-11-04 (Q1 the user's ruling "Shift dowels inward"; Q2–Q4 my calls C10, C11 and §3.2, §7.2). The user picked this round ("Dowelled miters (fu 680)") and skipped the
design questions ("skip the questions"), so every decision below is **my call** unless quoted, with what it costs if wrong (§11).
Production `44d2b28a`, schema 41. **No schema change** (§8).

Read first: the aprons spec (`2026-11-02-sloyd-aprons-design.md`, §3.4 the entering bore, §5.1 the dowel joint) and the splined
miters spec (`2026-11-03-sloyd-splined-miters-design.md`, §1 and §10, where fu 680 was redefined; §7.1 the corner finder) with the
keyed miters spec (`2026-11-04-sloyd-keyed-miters-design.md`, §7, the planner this one mirrors). Governing invariants: 50 (holes,
tilt, `cutEntry`), 66 (the dowel joint), 38 and 39 (d), and 44, 46, 47, 56, 64.

## 1. What and why

A dowelled miter is the plain way to reinforce a miter in the shop: a doweling jig clamped on each miter face, two or more holes
bored **square to the miter face** in each part, dowels glued in, the corner closed. It is hidden (unlike keys) and needs no saw
setup (unlike splines). It is common on face frames, picture frames and mitered cases.

Sloyd already has every piece but one:
- A **dowel joint** (inv 66, `dowelJoints.ts`): two or more coaxial blind bores of one diameter, facing each other, mouths meeting.
  It already holds either part toward the floor (inv 39 (d)). It does not care how the bores are tilted.
- A **tilted hole row** (inv 50, schema 23): the bit may lean up to 45° off square.
- An **entering bore** (inv 50, `cutEntry`): a bore whose mouth is on an end miter's face, not on the stock face. Its run through
  the miter's waste is air.

The missing piece, as fu 680's redefinition says: `cutEntry` recognises only a SQUARE bore (along the part's length). A dowel square
to a miter face is tilted by the miter angle in the part's frame. Today such a bore is faulted off-flat and the joint never forms.

So this round is (G1) a **tilted entering bore** and (G2) a planner, **Dowel the miters**. The joint itself is the existing one.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) **`cutEntry` accepts a tilted bore** (§3). Every hole rule and every hole reader judges a tilted entering bore by its wood
  only, the part past the miter's plane (§4, §5). Exact or CONSERVATIVE, never under-reported (inv 50).
- (G2) **Dowel the miters**: on the multi-selection panel, below Key the miters. One action finds every mitered corner among the
  selected parts and bores N matching dowel pairs, square to the miter face, in both parts of each corner. ONE undo entry. Every
  refusal before `edit()` (§7).
- (G3) **The joint is inv 66's**, unchanged in its conditions: the planner's pairs are ASSERTED to be `dowelJoints` joints.
- (G4) **Identity**: a project with no tilted bore entering an end miter is byte for byte as before in every reader, Add apron's
  square entering bores included (§8 names the one ruled change).

**Non-goals** (follow-ups, §10)
- Miters steeper than 45° off square (a three-sided frame's 60° miter): the bit would pass the tilt bound (§3.3). Refused.
- Compound and offset miters, leaning parts, a collinear scarf: refused as Key the miters refuses them.
- Dowels on a corner that already has a slot, a kerf or an entering bore (Dowel the miters again is a follow-up).
- Per-dowel depths. One depth per corner, the same in both parts.
- Dowels as hardware in the Hardware list and Buying (fu 665, 666: aprons do not count them either). The readout names them.
- Showing an entering bore's position on the miter face in the Holes section (the row stores stock-face numbers, §3.2).
- Generate, Refine and joinery authoring dowelled miters.
- A cross-dowel or pinned miter (a dowel bored after glue-up, along one part). That is a different joint.

**Anti-goals**
- A dowel granted by proximity. Inv 66's conditions stand at 1e-9 and `TOUCH`.
- Loosening any existing fault rule so that the dowel passes. The tilted entry gets its own branch; every square path stays as is.
- A rule that reads the bore's run through the waste (air) as wood, or the wood as air.

## 3. The tilted entering bore

### 3.1 The recogniser (`cutEntry`, extended)

Today (`holeFaults.ts` `entryOf`): a square, headless, blind, single-hole bore on the `length` face whose bore reaches exactly ONE
angle cut's removed side, that cut an end miter at the bore's own end, the bit going from waste into wood, and every generator line
crossing the plane strictly inside `(HOLE_EPS, depth − HOLE_EPS)`.

Extended for a TILTED bore (headless, blind, single-hole, on the `length` face), a recogniser of its own shape (C10, builder
check Q3): the square branch keeps today's "exactly one plane reached" count, but a tilted bore's stored mouth often overhangs
into air past an edge, where a chamfer or bevel would be "reached" by the air run alone. So:
- **The entered cut**: the end miter at the bore's own end (`kind 'miter'`, `face 'length'`, `from` the bore's `from`). There
  is at most one (`endCutOf`).
- **No other plane is a reason to refuse entry.** Every other angle cut is judged on the wood piece `P` by §4's off-flat row: a
  chamfer the wood clears is no fault, and one the wood meets is off-flat, noted as any fault, never a silent non-entry.
- **Into the wood**: `n·bit > HOLE_EPS`, with `bit` the hole's unnormalised bit (its face component `±1`, so a parameter `t`
  along it is an AXIAL distance, `holeInstances`' convention).
- **Every generator crosses inside**: along the axis `n·x + d = f0 + t·(n·bit)`, so the axis crosses at
  `run = −f0 / (n·bit)` (axial). A generator offset `w` from the axis (`w ⟂ b̂`, `|w| ≤ r`, `b̂` the unit bit) crosses at
  `run − n·w / (n·bit)`. Over the disc, `n·w` spans `±r·√(1 − (n·b̂)²)`. The condition is
  `run ± r·‖n − (n·b̂)·b̂‖ / (n·bit)` both inside `(HOLE_EPS, reach − HOLE_EPS)`, with `reach` the axial reach. The norm form, never
  `√(1 − (n·b̂)²)`: a square-to-the-miter dowel's `n·b̂` is 0.9999999999999999 in floats, and the root form gives a 1.3e-9 spread,
  above `HOLE_EPS` (builder check). For a square bore this is today's `r·hypot(n_u, n_v) / n_a`.

`CutEntry` keeps its shape (`cut`, `n`, `d`, `run`), with `run` axial. A square bore's entry is computed by today's code path,
unchanged: the tilted branch is a separate branch, so Add apron's bores are byte for byte as before.

### 3.2 The stored mouth may lie off the stock face

The row keeps its stored form: `face: 'length'`, `from` the mitered end, `station`/`inset` on the stock END face's plane, the two
tilt slopes. The stored mouth is the bore's axis projected back to that plane, through the miter's waste (air).

**That point can lie outside the end face's rectangle.** On a 45° frame miter, a dowel centred on the miter face lands exactly on
the end face's edge. A dowel past the centre lands beyond it. The loader already accepts this when the number is ≥ 0 (`validateHoleRows` drops a negative `station` or `inset`), so the
planner measures each from the side the axis overhangs past: **`alongFrom`/`acrossFrom` are chosen so `station`, `inset` ≥ 0**,
then `sideAt`'s mirror flips apply (a flip keeps the number, so it stays ≥ 0). Without that rule a 3/4" box's row (thickness
coordinate −0.326 from `min`) is dropped on the next load (builder check Q4). No new form is needed. What changes is that no rule may read
the stored mouth as wood (§4). This was checked on the real code: `holeInstances` places `centre[across] = board[across] − inset`,
which goes negative for an inset past the face. The builder pins it with a load test.

### 3.3 The tilt bound

A dowel square to a miter cut θ off square has slope `tan θ` from the end face. The ONE bound (`withinTiltBound`) allows 1 (45°)
with its 1e-9 allowance. So a 45° miter (a four-sided frame or box) fits exactly. A 30° miter (a hexagon) or a 22.5° miter (an
octagon) fits with room. A 60° miter (a triangle) does not. The planner refuses it (§7.4). The bound is not widened.

## 4. Fault rules on a tilted entering bore

THE decider stays `holeFaults` (inv 50). For a tilted entering bore, each rule judges the **wood piece** `P`: the cylinder from the
plane crossing to the bottom. `P`'s boundary is the **crossing curve** `E` (the cylinder cut by the miter's plane, an ellipse, a
circle when the bit is square to the plane) and the **bottom disc** `D` (unchanged). A linear function's minimum over `P` is over
`E ∪ D` (convexity), and both have closed forms:
- `E`: centre `c + run·bit`. Its points are `centre + w − ((n·w)/(n·b̂))·b̂` over `w ⟂ b̂`, `|w| ≤ r`. Along a direction `g`, the
  half-extent is `r·|h − (h·b̂)·b̂|`, where `h = g − n·(g·b̂)/(n·b̂)`. Exact.
- `D`: today's tilted closed forms.

| Rule | Tilted entering bore |
|---|---|
| breaks-out | `P` inside the stock box on ALL three axes (`E`'s and `D`'s extents), tangent allowed. Exact. The stored mouth ellipse is not read. |
| off-flat, angle cuts | the entered cut skipped. Every other plane judged by the minimum over `E ∪ D`. Exact. |
| off-flat, rectangular cuts | `P`'s box (`E` ∪ `D`) touching a region, closed. CONSERVATIVE, as `tiltedOffFlat` is today. |
| into a curve, swept profile | `P`'s box (the tilted path's box test). CONSERVATIVE. |
| meets-hole, meets-mortise, the slot and kerf `meets` | the capsule (or box) from axial `run − spread` to the far end, `spread` the §3.1 half-range. It contains `P`. CONSERVATIVE. |
| too-deep | unchanged (bottom disc). |
| too-shallow | not judged: the entry face is the miter, and §3.1's strict crossing condition is its analogue. |

`holeInStock` returns false for every entering bore, as today, so the wall takes the clipped path.

Mutation is required for each row (`docs/` working agreement: mutate the test, don't just run it): each closed form is pinned by a
fixture that fails when the term is dropped, its sign flipped, or the stored mouth is read instead of `E`.

## 5. Readers

Every `cutEntry` reader found by grep, each taking the tilted branch. The square branch stays byte for byte as is in each:

| Reader | Tilted entering bore |
|---|---|
| `slideToCut` | slide along the BIT, not the axis: `q = p + s·bit`, `s = −(n·p + d)/(n·bit)`. The square branch keeps `q[a] += dir·s`, unchanged, because `+0` arithmetic could turn a `-0` and change bytes. |
| `cutHoleRims` (viewport rims), `holeDrawing.ts` (drawings), `diagram.ts` (part diagram) | the mouth ring slid onto the plane along the bit; walls from the plane. Nothing is drawn in the waste (inv 16: lines sit on drawn features). |
| `snapPoints.ts` | the mouth centre on the plane, `c + run·bit`. Today it shifts only the axis component. |
| `cutMouthT`, `dowelJoints` `dowelMouth` | `run` axial and `c + run·bit` already right for a tilted bit. Pinned by a test. |
| `holeText.ts` | depth printed from the miter face, along the bit: `(reach − run)·‖bit‖`, with the tilt printed as today. |
| `aprons.ts` `inWood` | the same formula. Its bores are square, so the result is unchanged; the formula is written once. |
| `BoardMesh.tsx` (wall, rims) | the clipped wall path. The wall must not show in the waste. Verified in the browser (26a: software GL lies). |
| section caps | bores subtracted as today. The air run lies in waste, which has no cap. |

Readers that only see rows are unchanged: mirrors flip flags (inv 44: the tilt slopes are relative to the flags, so no
arithmetic), links share `holes`, Stretch rebases hole rows, the cut list prints rows, weight ignores holes (inv 63).

## 6. The joint

`dowelJoints` (inv 66) unchanged: two or more pairs, the same diameter, coaxial by `boreAlongAxis` (already serving tilted leg
sockets), bits opposite, mouths (each at `cutMouthT`) within `TOUCH`. Inv 39 (d) holds a standing frame or a box side.

## 7. Dowel the miters

### 7.1 Finding the corners

`cornerCandidates` with its own words (`dowelText.ts`), with Key the miters' two changes (`keyCorners`: the u axes need not be
parallel; a collinear scarf is refused, since its long point meets the other's short point and there is no corner to dowel).

### 7.2 The layout (per corner, in side `a`'s face frame `o, u, v, n`)

- **Positions along u**: the shared run `[r0, r1]`, length `L`. Dowel `i` of `N` is centred at `r0 + L·(2i + 1)/(2N)`, rounded to
  the NEAREST grid step (1/16", or 1 mm in metric), once, in `a`'s frame, so equal corners write bitwise-equal rows (keyed C5).
- **Packed, when even spacing is too shallow (the user's ruling, 2026-11-04: "Shift dowels inward").** If even spacing's Auto
  depth (§7.3) is below the diameter, the row is PACKED instead: pitch `2·d` (a gap of one diameter), slid along u toward the end
  of the run where depth grows, until the last dowel's crossing curve `E` sits 1/8" (3 mm) from the run's end, then rounded to the
  grid TOWARD the long point (inside the range). Only a frame miter's depth varies along u, so only a frame miter packs. The
  depth is then recomputed; still below the diameter refuses. On a 1 1/2" × 3/4" frame with 1/4" dowels (even: about 3/16",
  refused) the packed row reaches the 1" cap. One depth per corner stays (C5). Packed dowels do not sit evenly on the miter face.
- **Position along v**: the one that allows the deepest dowels, over the v range where every crossing curve `E` stays 1/8"
  (3 mm) inside every stock face (§7.3's limits and that range are both linear in v: a 1D max-min, solved exactly).
  Ties go to the middle of the shared v range. On a frame miter the bit has no thickness component, so this is the middle of the
  thickness. On a case miter the bit runs toward one broad face, so the row sits off the middle toward the other one, on the
  range's edge. Then it is rounded to the grid step TOWARD THE INSIDE of the range (never out of it: rounding to nearest put a
  5/16" dowel on 3/4" stock, and the metric default 6 mm on 19 mm, below the 1/8" skin; builder check Q2).
- **Bit**: `n` in each part. That is square to the miter face and opposite in the two parts, so the pairs are coaxial.
- **Stored row** in each part's own frame, flags as `sideAt` gives them (inv 44, inv 46's mirror rule): `face 'length'`, `from`
  the end, `along 'width'`, `across 'thickness'`, `station`/`inset` the axis's back-projection onto the end plane (§3.2), slopes
  the bit's lateral components over its length component, `depth` = `run·‖bit‖ + depth in wood`, `count 1`, `pitch 0`.

### 7.3 The fields

Shown when the finder returns corners, with `N mitered corners`. Each field is Auto or typed, in the document's units (inv 52):
- **Count** (2 to 8; one dowel is a pivot, not a joint): Auto = `floor(L / 2")` (50 mm), at least 2, at most 6. A 2 1/2" frame rail
  (L ≈ 3.5") gets 2, a 6" box 3.
- **Diameter**: Auto = the largest of 1/4", 5/16", 3/8", 1/2" (6, 8, 10, 12 mm) at most a third of the thinner part's thickness,
  else the smallest. 3/4" stock gets 1/4".
- **Depth** (in the wood, per part, the same in both): Auto = the deepest that leaves 1/8" (3 mm) of wood beyond the bore on every
  stock face and on every other angle cut's plane, over every dowel and both parts. It is a closed form, never a search over the
  decider: per dowel, per plane, the bottom disc's extent along the plane's normal is linear in the depth. It is capped at 1"
  (25 mm) and rounded DOWN to the grid. **If Auto is less than the diameter, the plan refuses** (draft: `The miter between <A> and
  <B> is too thin for <d> dowels.`). Measured by the formula on 3/4" stock at 45° with 1/4" dowels: about 7/16" on a box miter
  (the row off the middle), 9/16" on a 2 1/2" frame rail's first dowel.

### 7.4 The plan (`dowelPlan(doc, ids, fields)`, pure) and the action

As `keyPlan` in every rule: one row per dowel in each part's own frame; links and copies through `writeBackParts` (keepWorld) with
the link post-condition; a partner outside a definition refused; ONE undo entry; exploded, a silent no-op. **The planned pairs are
ASSERTED**: `dowelJoints` on the planned document must return exactly the planned pairs for each corner, or the plan refuses (a
planner bug never ships a joint that the checks don't see). Refusals, before `edit()`, one sentence per part:
- ratios that differ; a compound or offset miter; a leaning part; a collinear scarf (the finder's);
- a miter steeper than 45° off square (§3.3; draft: `<Part>'s miter is more than 45° off square, so a dowel square to it can't be
  bored from the end.`);
- an end that already has slots, kerfs or an entering bore (draft: `already splined`, `already keyed`, `already dowelled; remove
  them first`);
- `N` dowels not fitting the run: gaps less than one diameter between dowels, or less than one diameter from a dowel to the run's
  end;
- Auto depth below the diameter (§7.3; a TYPED depth is judged by faults only, C11), or a typed depth or diameter that adds any
  fault;
- any planned row's fault, named by kind in the decider's order (`holeFaults`, `camPairs: false`).

Success note (draft): `Dowelled N corners, M dowels each, <d> × <2·depth>.` All strings go in `dowelText.ts`, to a copy review
after the build.

The rows are ordinary hole rows in the Holes section, editable and removable there. Their station and inset are the stored
stock-face numbers (§2 non-goal; follow-up).

## 8. No schema change (argued)

What does a schema-41 build one version back (`44d2b28a`) do with a dowelled-miter project? The rows load: tilts are schema 23,
and off-face insets are accepted. Its `cutEntry` returns null for a tilted bore, so each dowel is noted off-flat (and breaks-out
for an off-face mouth). The joint is not recognised, so a standing frame or a box side may read unsupported, and the bores are
drawn running through the waste. Nothing is dropped. The next save writes the rows unchanged, and the new build reads them right
again. That is wrong judgement, not data loss. Add apron's square entering bore shipped on the same argument with no bump. **No
bump.** The rollback cost is a schema question, so rolling back costs nothing: `44d2b28a` stays the nearest boundary.
`docs/versioning.md` gets no row; `docs/rounds.md`'s rollback table gets this round as a no-schema row.

**The one ruled change to existing projects (G4):** a stored tilted, single, blind, headless bore on the `length` face that enters
through an end miter at its end by §3.1's conditions was faulted off-flat before. Now it is an entering bore. That is the new rule
being right. No other project changes. Pinned by an identity test over the existing fixtures (aprons, leg sockets, angled holes).

## 9. Every other reader

| Reader | Rule |
|---|---|
| Joinery, Repair, a joined Refine (inv 41) | as for any tilted row today (a joined Refine refuses a part with a tilted row) |
| Refine (inv 56) | a part with a tilted row is kept exactly (`keepsExactly`), as today |
| Stretch (inv 64) | hole rows rebase per row, as today; an entering bore past the line moves with its end |
| Lean | the planner refuses a leaning part; a part leaned later keeps its rows |
| Level the ends, angle edits, resizes | rows keep their numbers; a caused fault is KEPT and noted (inv 50) |
| Box joint / Dovetail the corners | their existing hole rules |
| Spline the miters, Key the miters | refuse an end with an entering bore (`already dowelled; remove its dowels first`), the C8 rule both ways |
| Design checks | the dowel joint holds (inv 39 (d)); a faulted dowel reports as any hole fault |
| Hardware, labels, Generate | unchanged; Generate's schema is byte-identical (fu 322) |

**Invariants**: inv 50's `cutEntry` sentence ("the ONE entering-bore recogniser") gains the tilted case and the wood-piece rule
for every fault and reader, in full in `docs/invariants.md` and condensed in CLAUDE.md. Inv 66 gains a line naming `dowelPlan`
as the miter planner. No new invariant: the joint is inv 66's.

## 10. Follow-ups to file with this round

Miters past 45° (a bore from a side face, or a bound widened for entering bores only); Dowel the miters again; per-dowel depths;
an entering bore's position shown on the cut face in the Holes section; dowels as hardware (with fu 665, 666); dowels on compound
and offset miters; Generate and joinery authoring dowelled miters; the copy review of this round's strings.

## 11. What it costs if wrong (my calls)

- **C1, no new stored feature: dowels are tilted hole rows.** The joint, mirrors, links, the cut list and Stretch all come with it.
  If wrong, the Holes section shows off-face stock numbers for these rows (a follow-up), not a wrong model.
- **C2, mouths stored off the stock face (§3.2).** The other choice, each dowel stored on whichever stock face its axis meets,
  splits one corner's dowels across two faces and still leaves dowels near the edge between faces with a mouth disc straddling
  it. One face and one rule is simpler. If wrong, some rows read odd in the Holes section; the geometry is the same.
- **C3, no schema bump (§8).** If wrong, a rolled-back build shows dowelled corners as faulted and unsupported until the user
  rolls forward. No data is lost.
- **C4, Auto count `floor(L/2")` in 2..6, diameter ≤ thickness/3 from the standard sizes, depth 1/8" short of every face and at
  most 1".** Defaults the user types over.
- **C5, one depth per corner, the same in both parts.** One dowel length per corner, as the shop cuts them. Dowels near a frame's
  long point would limit the whole corner, so a narrow frame packs its row toward the inside corner (the user's ruling, §7.2).
  The even/packed switch and the packed pitch `2·d` are my calls; if wrong, the row's positions change, not the joint.
- **C6, the case-miter row moved off the middle for depth (§7.2).** A centred row on 3/4" stock at 45° gets under 1/4" of depth
  with 1/8" of skin, which is refused. Moved, it gets about 7/16". If wrong, the user sees the row off-centre on the miter face.
- **C7, positions rounded to the grid.** A dowel may sit up to half a grid step off true spacing.
- **C8, refuse rather than replace on an end that is already dowelled, splined or keyed.** Dowel the miters again is a follow-up.
- **C9, the planner asserts the joint.** A plan whose pairs `dowelJoints` would not recognise refuses instead of shipping.
- **C10, the tilted recogniser names the entered cut first and judges every other plane on the wood** (builder check Q3). A
  chamfered picture frame's sight edge would otherwise block every dowel whose stored mouth overhangs it. The square branch keeps
  today's count (G4), so a square bore beside a chamfer still does not enter (a follow-up). *Amended 2026-12-10 (fu 828):* the square
  branch now names the entered cut first too (`endCuts`; an end with no single end miter keeps the count) and judges every other plane over its wood piece; the identity snapshot's one
  change, `miter and bevel`, is ruled (it enters, and still faults off-flat: the bevel runs the part's length into its wood).
- **C11, a typed depth is judged by faults only.** The user asked for it; the below-diameter floor guards only Auto.
- **Builder-check residue, CONSERVATIVE and left as is:** slot, kerf and mortise faults (`boreHull`), and meets-hole when the dowel
  is the OTHER hole, still read the bore from its stored mouth; the air run can only over-report. Auto depth and the v range
  ignore rectangular cuts; the decider refuses what they miss.

## 12. Verification

- **Unit (TDD)**: §3.1 on frame and case miters at 45°, 30° and 22.5°, both ends, every flag, mirrored (`chiralPart`); each
  §3.1 condition mutated; the square path byte for byte (existing apron, leg-socket and angled-hole fixtures as identity tests);
  each §4 row with its mutation (drop the term, flip the sign, read the stored mouth); each §5 reader on a tilted entering bore,
  and the square branch unchanged; off-face insets load and reload; `dowelJoints` on the planned rows, across assemblies and
  under a mirror; the finder (frame, box, mixed, scarf refused); `dowelPlan`: the assertion, each refusal before `edit()`, the
  link post-condition, one undo entry; §7.3's closed-form depth against a fixture whose bound is computed by hand, never by the
  code under test (inv 23's rule); the upright frame of `taperChecks.test.ts`, dowelled, checks clean, while undowelled it still
  reports.
- **Packed**: a 1 1/2" × 3/4" frame packs and checks clean (the `taperChecks.test.ts` frame); a 2 1/2" frame stays even; a case
  miter never packs; the switch mutated (always even refuses the narrow frame; always packed moves the wide one).
- **Browser** (the user's Chrome on the dev server, `localhost:5199`): a 1 1/2" face frame (packed), a 2 1/2" picture frame and a 3/4" mitered box, dowelled; the
  bores drawn only in the wood (rims on the miter face, X-ray, explode, section); the Plans sheet and part diagrams; the cut
  list's hole lines; the design check clean on a standing frame; one undo. The by-eye list goes to the user.
- **Build and suite**: `npm run build`, the full suite, perf guards quiet.

## Amended (build)

Rulings and differences from the build (2026-11-04/05, branch `dowelled-miters` off master `2cad09f3`, commits `bcef266e..f22b7009`, 7 code
tasks each reviewed clean; the controller's ledger `.superpowers/sdd/2026-11-04-sloyd-dowelled-miters/progress.md`). **Status: APPROVED by the
user 2026-11-05 ("Approved")**; merged `3ba13c0d`, DEPLOYED 2026-11-05 as `87be2425`; browser check 13 PASS
(`docs/browser-verification-dowelled-miters.md`). Each line says what was decided, why, and what it costs if wrong. Inv 50 and inv 66 (`docs/invariants.md`) state the build. No
schema change (still 41).

- **DM-R1 (pre-flight): production row construction is `dowelRowAt(...)` in `dowelledMiters.ts`**, written independently of the fixture's
  `squareToMiterRow`, which stays a test oracle (no task named a production row builder). *Cost if wrong:* two implementations of one
  back-projection (the tests compare them, which is the point). Awaits the user's approval.
- **DM-R2 (pre-flight): `entryWoodDepth(board, r)` lives in `holeFaults.ts`** beside `cutEntry`, imported by `holeText.ts` and `aprons.ts`
  (§5's one formula), avoiding a `holeText` <-> `aprons` import cycle. *Cost if wrong:* one function in a different file than the plan says.
  Awaits the user's approval.
- **DM-R3 (Task 2): the plan's mutation "drop `extent`'s `(h·b̂)b̂` term" is unkillable.** `h·b̂` is 0 by algebra (`h = g − n(g·b̂)/(n·b̂)`),
  so the half-extent is `r·‖h‖`; the term is kept as §4 states it, and no rounding fixture is demanded. *Cost if wrong:* none (the term is
  identically zero). Awaits the user's approval.
- **DM-R4 (Task 2): `boreMeetsMortise` and the slot, kerf and mortise deciders keep reading the whole bore from the STORED mouth**
  (CONSERVATIVE, over-report only), although §4's table lists meets-mortise on the capsule; this is §11's builder-check residue (fu 826).
  *Cost if wrong:* a dowel near a mortise, slot or kerf on the same part may be refused when only its air run touches. Awaits the user's
  approval.
- **DM-R5 (Task 5 review): positions are measured and rounded from the run's PHYSICAL first end**, the splines' `first` rule (frame or scarf:
  `a`'s long point; case: the end lower along the world axis the run is most nearly parallel to), so equal corners write equal rows. §7.2's
  stated purpose wins over its wording "in `a`'s frame". *Cost if wrong:* rows shift by up to half a grid step versus `a`'s-frame rounding;
  nothing joins differently. Awaits the user's approval.
- **DM-R6 (Task 5 review): the implementer's readings of §7.2–7.3 stand**: the last dowel's `E` clearance is perpendicular; packing is decided
  by the Auto depth even when a depth is typed; an empty skin range refuses `dowelTooThin`; a corner is a frame miter if either side is one.
  *Cost if wrong:* a typed-depth corner may pack when the user expected an even row. Awaits the user's approval.
- **DM-R7 (Task 5 review): the implementer's `vRef` is accepted** (`v` measured and rounded from a physical edge: a case miter from its long
  point, a frame miter from its lower world face), as within DM-R5 (same root cause, the box's Front/Back split). *Cost if wrong:* `v`
  shifts by under half a grid step. Awaits the user's approval.
- **DM-R8 (Task 8): the task splits.** The records (Steps 1 and 3) by an implementer first; the browser check (Step 2) is driven by the
  controller with the user watching, after the final review (the user must watch on real hardware); the merge and deploy wait for the user.
  *Cost if wrong:* none. Awaits the user's approval.
- **DM-R9 (final review; the USER's ruling 2026-11-05, "On the miter face"): an entering TILTED bore's bench line prints where the dowel
  sits ON THE MITER FACE** (`holeText` `miterFaceWhere`): from the miter's long point along the face's slope, and from the row's named
  stock side across it, the mouth centre `c + run·bit` (§5); every other hole line byte for byte as before. *Cost if wrong:* wording only
  (copy review owed). Ruled by the user.

**Differences from the text above, recorded (not rulings):** the follow-ups §10 names are fu 817–823 and 828, with 824 (the copy review of
`dowelText.ts`), 825 (mirrored vs plain rows agree only to about 1e-15 across separate documents), 826 (DM-R4) and 827 (the swept-profile
wood-box call site has no own test); fu 680 is closed for square-to-face dowels (`docs/follow-ups.md`).

## Amended (code review R5, 2026-11-22; D8 narrowed, the user's ruling)

Station rounding was replaced where its reference was not shared by every placement (code review M2, M4: two placements of one
part, one turned or mirrored, or either part as side `a`, planned different numbers and the action refused "linked, but their corners
would give …"). §7.2's even positions: on a CASE corner each centre's distance from its NEARER run end is rounded (`symmetricRound`), where it was from the lower WORLD end; a frame corner keeps the long point. Across a frame miter's thickness (measured from the lower world face), a row solved at the exact centre keeps it (`end / 2`). Full text: `docs/invariants.md` inv 66; fu 875.
