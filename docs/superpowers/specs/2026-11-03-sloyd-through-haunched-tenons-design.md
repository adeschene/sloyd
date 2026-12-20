# Through, wedged and haunched tenons (fu 709, 710) — design

Status: APPROVED 2026-11-03 (the user: "approved, write the plan"). Chunk 1 (through + wedges) built on branch `through-tenons`, merged 2026-11-03 (`95083076`); chunk 2 (haunches) built on branch `haunched-tenons`, merged 2026-11-03 (`e8ef893f`); both DEPLOYED 2026-11-03 as `e8ef893f` (schema 38); copy review fu 756 deployed `a2871fb1`. Amended (build) TT-R1–R18 approved. The user chose this round ("Through/wedged + haunched") from the
residue of the feature gaps and asked to skip the design questions ("skip the questions, write the spec"), so every decision
below is **my call** unless quoted, with what it costs if wrong (§10). Production `c772d815`, schema 37.

Read first: the apron tenons spec (`2026-11-02-sloyd-apron-tenons-design.md`, "AT") §3 (the stored `RectTenon` and `Mortise`,
their faults), §5 (the seated recogniser, geometry readers, text) and §6 (every reader); the hand tenons spec
(`2026-11-02-sloyd-hand-tenons-design.md`, "HT") §3–§5 (the Tenons and Mortises sections, Mortise to fit). Inv 67 governs; this
round widens it and every rule in it stands unless a clause below says otherwise. Code and constants named here are
**hypotheses to check at planning** (the working agreement), not facts.

## 1. What and why

Schema 37 stores a blind, square-shouldered rectangular tenon and its blind mortise; Add apron, Fit the apron again, the
Tenons and Mortises sections and Mortise to fit make them. Three variants a woodworker reaches for constantly cannot be
expressed:

- **Through tenons** — the mortise runs out the far face and the tenon shows there, flush or proud: trestle tables, workbench
  stretchers, Arts and Crafts furniture, bed rails. Today a mortise reaching the far face is `breaks-out` (zero skin).
- **Wedged through tenons** — saw kerfs in the tenon's end, wedges driven in from the show face to lock it. The strongest
  glue-free joint in furniture, and the reason most through tenons exist.
- **Haunched tenons** — a short stub of tenon in the shoulder at the part's top edge, so a table leg's top above the mortise
  keeps its strength while the apron's top still can't twist. The standard leg-and-apron joint in every furniture book. Today
  a tenon is one prism, and its stepped mortise is not expressible.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) A **through mortise**: stored as through, its depth the stock's (never typed), its exit mouth flat on the opposite face.
  A tenon in it may be flush or proud; the joint holds (inv 39 (d)) as a blind one does.
- (G2) **Wedge kerfs** on a rect tenon: 1–3 kerfs, typed depth and kerf width, drawn and listed; the cut list tells the
  woodworker what to saw and how many wedges to make.
- (G3) A **haunch** on a rect tenon at one width edge (to the edge, or stopped short of it), and the **stepped mortise** that
  receives it, made together by Mortise to fit and by Add apron.
- (G4) Every authoring path (§6): the hand sections, Mortise to fit (it picks through or blind from the tenon's length), Add
  apron's `Mortise and tenon` (a `Haunched` choice), Fit the apron again (keeps all three). One undo entry each, every refusal
  before `edit()`.
- (G5) The design check of (a) a trestle with through-wedged stretchers into plumb posts and (b) a four-legged table with
  haunched apron tenons passes: each held by its seated tenons.

**Non-goals** (follow-ups, §11)
- **Flared mortises** (the exit walls widened for the wedges to spread into). A flared mortise is no longer a constant-section
  prism, which `mortiseFrame`, the caps, the hull test and the seated section test all assume. v1 wedges a STRAIGHT through
  mortise (a common shop practice, slightly less locking). *My call.*
- **Wedges as parts** of the cut list (they are cut from offcuts; the bench line names them, §7.3). Weight ignores them.
- **Fox (blind) wedging**, a wedged tenon in a blind mortise. Mortise to fit refuses it (§6.2); a stored one is legal and seats
  (the kerfs are not judged by the joint), it just isn't planned.
- **Sloped (secret) haunches**, and **a haunch filling a panel groove** (frame-and-panel). The groove case is blocked by three
  existing rules at once (the rail's groove running out its end faults the tenon's `clear`; the stile's groove meeting the
  mortise is `off-flat`; the groove's haunch is wider than any v1 haunch). It needs its own exemption design.
- **Through round tenons**, a haunch on the thickness side, two haunches on one tenon, a haunch on a through piece's exit (the
  haunch's pocket is always blind, §4.2), **drawbore pins** (fu 711), **mitred tips** (fu 707), a **barefaced** tenon (fu 717).
- A Plans callout for any of it (fu 714's scope grows to cover them). The cut-list lines and the Plans key carry the words (§7).
- Generate, Refine and Add joinery authoring any of it; the design schema is byte for byte the same.

**Anti-goals**
- **No new decider.** Every new fault lives in `rectTenonFaults` or `mortiseFaults`; the joint stays `seatedInMortise`. Every
  exception to a 37 rule (the through exit, the haunch reaching the edge, the haunch pocket leaving the leg top) is written
  INSIDE the one decider, named, and tested by mutation.
- **A 37 project is byte for byte as before.** No new key on any part that does not use the feature (the inv 58/62/67 rule: no
  key, never `0`, never `undefined`); its checks' sha pin (`leanFreeChecks.test.ts`), cut list, drawings (`drawingIdentity`),
  mesh, Plans and Buying unchanged.
- **Support is never granted by proximity.** The seat rules widen only where named (§5).
- No silent clamping (inv 5): a typed value that faults is refused with the fault's words.

## 3. Chunks and schema

One spec, **two chunks**, each built, reviewed and browser-checked on its own branch:

| Chunk | Content | Schema |
|---|---|---|
| 1 | Through mortises, through (flush/proud) tenons, wedge kerfs | 38 |
| 2 | Haunches (tenon and stepped mortise), Add apron's `Haunched` | 39 — or the SAME 38 if chunk 2 merges before chunk 1 deploys |

The schema boundary is a deploy decision, made at chunk 1's deploy (my call: one bump per DEPLOY, never two in one deploy;
the rollback table gains one row per bump). Glue-ups' fu 556 note ("schema 38 now") is updated to whatever is left free.

Each chunk's bump is argued on its own fields (§8). Both are document-level, no step (absent fields mean none).

## 4. The stored fields

All are FLAT optional scalars on the existing types (inv 50's head precedent: no nested objects, so `RECT_TENON_FIELDS` /
`MORTISE_FIELDS` stay scalar tables and same-cut compares exactly). Each group is ALL-OR-NONE: a partial group is a
malformed entry and the loader DROPS the entry (inv 67's load rule). Sides are a flag plus an inset (inv 44: a mirror is a
flag flip).

### 4.1 Through (chunk 1) — on `Mortise`

- `through?: true` — present only on a through mortise. **A through mortise stores NO `depth`**: `Mortise.depth` becomes
  optional in the type, present iff not through, and a new `mortiseDepth(b, m)` in `mortises.ts` is the ONE reader of a
  mortise's depth (stored, or derived: the axis length between the entry face's plane and the OPPOSITE face's plane — every
  generator line the same length, the planes being parallel, so a tilted axis is exact). The compiler then finds every `m.depth`
  reader (correct or refuses). *My call; the alternative — keep `depth` and ignore it on a through mortise — leaves a stored number
  that lies after a thickness resize. Cost: every depth reader is touched once.*
- A thickness resize keeps a through mortise through (the depth follows the stock); the tenon in it may then fall short of the
  far face or run proud. Both stay seated (§5); the cut list's proud/short words follow (§7.3).
- **The exit mouth** is the section slid along the axis onto the opposite face's plane (assigned exactly, as the entry).
- Validation: `through` present and not `true`, or present WITH a `depth`, or absent WITHOUT a positive `depth`: dropped.

### 4.2 Wedge kerfs (chunk 1) — on `RectTenon`

- `wedges?: 1 | 2 | 3` (the kerf count), `wedgeDepth?: number` (> 0, from the TIP back along the length), `wedgeKerf?: number`
  (> 0, the kerf's width). All three or none.
- The kerfs are planes NORMAL to the tenon's `width` edge, spanning its full thickness, at `width · k/(n+1)` across the tenon's
  width for k = 1..n (evenly spaced; *my call*), each `wedgeKerf` wide, centred on its station. Their bottom is the tip plane moved
  `wedgeDepth` back: parallel to tip and shoulder, so the kerf depth is exact along every length line, mitred tip included.
- **The wedges spread along the tenon's width** (the apron's height), so they press the mortise's END-grain walls on a
  plumb leg. Which way a kerf runs is fixed by this rule, never typed. (Spreading across the receiver's grain risks a split; a
  readout note for that is a follow-up, §11.)

### 4.3 Haunch (chunk 2) — on `RectTenon` and `Mortise`

On `RectTenon`: `haunchFrom?: CutFrom` (which WIDTH side of the part the haunch stands toward), `haunchInset?: number` (≥ 0:
the distance from that side's face of the PART to the haunch's outer face — **0 is a haunch to the edge**, the standard table
haunch), `haunchLength?: number` (> 0, from the shoulder toward the tip). All three or none.

- The haunch is the prism between the tenon's width face on `haunchFrom`'s side and the plane `haunchInset` in from the part's
  face, over the tenon's full thickness, from the shoulder `haunchLength` toward the tip (its far end parallel to the shoulder).
- **`haunchInset` is measured from the part's face, not the tenon's**, so a width resize keeps a haunch to the edge AT the edge.
  *My call; cost: a stopped haunch's own width changes with a resize (its stop stays put), the same rule a tenon's inset obeys.*
- The zero-shoulder rule (AT-SD6, fu 717) is **unchanged for the tenon**; a haunch to the edge is the one place wood meets a
  part face in the shoulder zone, and that exception is written in `rectTenonFaults`' new `haunch` check.

On `Mortise`: `haunchSide?: CutFrom` (which end of the mortise's `long` edge the step extends, flag-relative like the twist's
sign — the builder derives and pins the convention through `mortiseFrame` and `chiralPart`), `haunchLong?: number` (> 0, how far
past the section's long end), `haunchDepth?: number` (> 0, along the axis from the entry face). All three or none.

- The stepped mortise is **two convex pieces**: the main prism and the haunch prism (the same short edge, `haunchLong` along
  the long edge past the main section's end, `haunchDepth` deep, its bottom parallel to the face). Inv 50's headed-bore precedent:
  **faults judged PER PIECE**, the mesh and caps and drawings from both, the hull test per piece.
- The haunch pocket is always blind, even in a through mortise (`haunchDepth` stored).
- Hand mortises get no haunch fields (HT's "hand mortises are square" rule widened: a haunch, like a slope or a twist, comes only
  from a planner — Mortise to fit or Add apron — and every edit keeps it). Shown read-only.

## 5. The joint (`seatedInMortise`) and the checks

Conditions 1–5 (AT §5.1) stand. Changes:

- **Condition 6, through:** for a through mortise there is **no length condition**. A flush, proud or short tenon in a through
  mortise is seated (it is engaged over its length either way). *My call; cost: a tenon far short of the show face reads as a
  sound joint in the checks; the cut list says how short (§7.3).*
- **Haunch: BOTH or NEITHER.** A haunched tenon is seated only in a haunched mortise, and a haunched mortise seats only a
  haunched tenon. Matching: the section pairing is `width ↔ long` (a haunch extends the tenon's width, so it extends the mortise's
  long edge; the turned pairing does not seat a haunched pair); the haunch on the same WORLD side (the tenon's haunch prism
  centre lies on the mortise's haunch side of the axis); its world width equal to `haunchLong` to 1e-9; `haunchLength ≤
  haunchDepth + TOUCH`. *My call; cost: removing a haunch from one side unseats until the other is refitted — loud in the check.*
- **Wedges are not judged by the joint.** Kerfs remove no wood that the seat reads.
- **Checks (inv 38):** a seated tenon's wood (haunch included) is excluded from overlap against its mortise's part only
  (`withoutRectTenon`, unchanged rule, the haunch pieces added); a built tenon's wood is never a contact. A proud tip is ordinary
  wood outside the receiver: it overlaps whatever it reaches, as any part does.

## 6. Authoring

### 6.1 The hand sections (`panels/RectTenons.tsx`)

- **Tenons**, Add form and each stored tenon: a `Wedges` select (None / 1 / 2 / 3), with `Kerf depth` and `Kerf width` fields
  when not None (chunk 1); a `Haunch` select (None / toward <the width face on min> / toward <the width face on max>, in Holes'
  face words), with `Haunch length` and `Haunch stops short` (0 = to the edge) when not None (chunk 2). Labels for the copy
  review.
- Defaults (my calls, each rounded to the grid, inv 52 metric whole mm): kerf width 1/16" (2 mm); kerf depth 3/4 of the tenon's
  length, rounded down; wedges 2. Haunch: toward world-UP when the part's width runs within 45° of vertical, else the larger
  width shoulder (a tie: `max`); stops short 0; length a third of the tenon's length rounded down, at least one grid step.
- **Mortises**, Add form and each stored mortise: a `Through` checkbox (chunk 1); checked, the Depth field is disabled and shows
  the derived depth. The haunch, if any, read-only in the bench line's words (chunk 2).
- Each edit is refused only when it ADDS a fault (`addedRectTenonFaults` / `addedMortiseFaults`, the HT rule, the new kinds
  added to `faultOfKey`); a kept fault is noted. **A tenon Length SHRINK that would put `wedgeDepth` or `haunchLength` at or past
  the new length** adds a `wedges` / `haunch` fault and is therefore refused — the builder confirms it is reachable and tests it.
- A haunch or wedge edit that unseats a seated tenon is allowed (HT §3.2's rule); the readout of Mortise to fit then says the
  receiver's old mortise no longer fits and to Remove it first (two clicks, HT §9 item 4; a re-fit is fu 738).

### 6.2 Mortise to fit (`mortiseFit.ts` `mortiseToFitPlan`)

The gates are unchanged (HT §5.1, HT-R7–R11). New:

- **The receiver search no longer needs the tip inside the receiver** (builder check: today's `onStock(b, tip)` test refuses
  every PROUD tenon as `MORTISE_FIT_NO_FACE`). The replacement (*my call*): the receiver is a part whose flat face IS the
  shoulder plane (HT-R7's normal match, unchanged), and the tenon's centre line just INSIDE the shoulder (a point `TOUCH` past
  the shoulder toward the tip) lies in that part's kept wood. So the tip may be in the stock, on its far face, or past it.
  `MORTISE_FIT_TWO` still fires only when two parts pass THAT test. A proud tip reaching a third part is not a receiver question:
  the third part is ordinary overlap and the design check reports it.

- **Through or blind, from the tenon's length.** Let `L` be the tenon's length and `D` the receiver's through depth along the
  planned axis (`mortiseDepth` of the planned mortise as through), `c` the clearance (`mortiseClearance`, reused):
  - `L ≥ D − TOUCH` → a **through** mortise (flush or proud).
  - `L + c < D` → **blind**, depth `L + c`, as today (`mortiseFaults` still decides the skin).
  - otherwise → refuse: "`<tenon>` stops `<D − L>` short of `<Receiver>`'s far face: lengthen it by that for a through tenon, or
    shorten it by `<L + c − D + grid>` for a blind one" (wording for the copy review; the numbers through `units/length.ts`).
- **A wedged tenon needs a through mortise:** a wedged tenon that plans blind refuses ("lengthen it by `<D − L>`").
- **A haunched tenon** plans the stepped mortise (chunk 2): `width ↔ long` pairing forced (HT-R8's twist-based choice yields to
  the haunch; a pairing past the tilt bound refuses in AT's words), `haunchLong` the haunch's world width, `haunchSide` its side,
  `haunchDepth = haunchLength + c`.
- After planning, `mortiseFaults` empty AND `seatedInMortise` true (both deciders, as today), else refuse with the fault's words.
- Readout: `Cuts a <short> × <long> through mortise in <Receiver>` / `…, <depth> deep, haunched …` (copy review).

### 6.3 Add apron and Fit the apron again (`aprons.ts`)

- **Add apron** (chunk 2): under `Joint: Mortise and tenon`, a `Haunched` checkbox, default off (*my call*: a table maker
  turns it on once; off keeps today's default byte for byte). On: each apron tenon gets a haunch toward world-UP, `haunchInset` 0
  (to the apron's top), `haunchLength` a third of the tenon length rounded down (≥ one grid step); `mortiseFor` gains the haunch
  (one solver for the apron and Mortise to fit). The leg's haunch pocket runs to the apron's top level, so on a leg flush with the
  apron's top it leaves through the leg's top: the one break-out the haunch piece may make (§7.1).
- No `Through` choice on Add apron (aprons are blind, *my call*); a through-mortised apron reaches Fit again only by hand edits.
  **Superseded 2026-12-20 (fu 755):** Add apron's `Mortise and tenon` has a `Through` checkbox (and `Wedged`): `docs/superpowers/specs/2026-12-20-sloyd-apron-through-design.md`.
- **Fit the apron again** keeps every stored tenon field (AT §4.3's `keep.tenons`, now with wedges and haunch) and re-plans each
  mortise THROUGH THE SAME SOLVER: a kept depth stays (`keep.depths`), a kept THROUGH stays through, a haunched tenon's mortise
  is re-stepped. If the builder cannot show a case keeps its kind, Fit refuses it, naming the feature — never re-plans it as
  something else.
- Fit again's REUSE of an existing seated mortise (`seatedInMortise`) is unchanged; the haunch rule (§5) makes a plain mortise
  unreusable for a haunched tenon, as it should be.

## 7. Geometry, faults and text

### 7.1 Faults (the one deciders; CONSERVATIVE)

`rectTenonFaults` gains, after `length` and before `clear`:
- `wedges` (chunk 1): count not 1–3, depth or kerf not finite and positive, `wedgeDepth ≥ length` (judged on the length lines;
  the planes are parallel, so exact), any slab between kerfs or at the edges not strictly positive (`n · kerf < width` and each
  kerf inside the width).
- `haunch` (chunk 2): length not finite and positive or `≥ length`; inset not finite and ≥ 0; the haunch's width (the tenon's
  shoulder on that side minus `haunchInset`) not strictly positive; a lean or an end miter whose shoulder makes the haunch's far
  end leave the stock (judged at its corners).
- `clear` widens to the haunch slab (features reaching it fault the tenon, the existing words naming the haunch).

`mortiseFaults` gains:
- **Through** (chunk 1): `breaks-out` EXEMPTS exactly the opposite face's plane (a corner on it is the exit, not a break-out;
  every other limit stands, including an angle cut's plane); `off-flat` judges the EXIT mouth as it judges the entry (within the
  opposite face's edges, on kept wood, the feature boxes already the whole prism's). `size` reads `mortiseDepth`.
- **Haunch** (chunk 2), per piece: the haunch piece is judged as a mortise (`size`, `off-flat` at its mouth, `breaks-out`, `meets`
  per piece against other mortises and holes; the two pieces of one mortise never `meet` each other). **One exemption:** the
  haunch piece may break out through the receiver's END — the end (square, or its ONE end miter: `endCutOf`'s rule) of the stock
  dimension its long step points nearest to — and nowhere else. Every other corner past a limit is `breaks-out`. **The
  exemption covers the haunch piece's two mouth tests in `off-flat` too** (builder check): a haunch-mouth corner past the entry
  face's edge AT that end, or on that end's miter's removed side, is not `off-flat`. Without that, `off-flat` would fault every
  pocket that runs out the end and the exemption would never change a result. The main piece gets no exemption. **A pocket that
  OVERSHOOTS the end** (the apron's top above the leg's top) is legal under the same exemption (*my call*: the haunch slot just
  runs out the top, like the flush case). The mutation test needs a fixture where the exemption actually decides the result:
  a raked leg with an unlevelled top, and an overshoot.
- A bore meeting either piece is `meets-mortise` (inv 50), per piece.

### 7.2 Geometry (invs 15, 16, 47, 48, 50, 51)

- **Bodies (inv 48)**: the tenon step in `buildBodies` stays the one clip. A haunch adds one convex piece (its prism clipped by
  shoulder and haunch-end planes); kerfs split the tenon body between the tip plane and the kerf bottom into `n + 1` convex slabs
  (the tenon below the kerf bottom stays one piece). Every piece convex, inside the stock. A wedge- and haunch-free tenon keeps
  its bytes.
- **Memo keys (inv 15)**: `geometryKey`'s and `boardUVSignature`'s `rt:` term take the new tenon fields; the mortise's term takes
  `through` and the haunch fields. A part without them keeps its key string byte for byte.
- **Mesh**: a through mortise is a TUNNEL (two openings, four walls), a stepped mortise a pocket with a step; both WATERTIGHT
  (`curvesWatertight.test.ts`'s rule). Proud tenon wood is ordinary bodies.
- **Edges (inv 16)**: a through mortise draws BOTH mouths; a stepped one its combined mouth outline (the step's inner edge drawn
  only where wood is actually there: the haunch pocket's mouth meets the main mouth on a shared edge, which is NOT drawn). Kerfs
  draw their slab edges (from bodies).
- **Drawings (inv 47)**: both mouths visible from their own sides, walls hidden; occluders the mortise-free bodies (unchanged).
- **Caps (inv 51)**: each piece subtracted; a through mortise opens the cap from face to face.
- **Snaps and probes**: both mouths' corners and centres; a kerf is air to `stockProbe`.
- **Perf**: kerfs add bodies to a tenoned part; the perf guards are re-run (the MINIMUM of 9, lowered only, never raised).

### 7.3 Text (`rectTenonText.ts`, the ONE text home; → units)

- Tenon bench line: `…, 2 wedge kerfs 3/4" deep, 1/16" kerf — make 2 wedges per tenon` and `…, haunched 3/8" long to the top
  edge` / `…, stopping 1/4" short of the top edge` (copy review).
- Mortise bench line: `Mortise 1/2 × 2-1/2, through` (no depth) — the woodworker chops from both faces; `…, haunched: 3/4" more
  at the top end, 7/16" deep` (copy review).
- **Through and proud/short** (chunk 1): when a tenon is SEATED in a through mortise, `flush`, `proud <p>` or `<s> short of the
  far face` is printed **only where ONE part is described**: the Properties tenon line and the Plans key. **Never in the cut
  list** (builder check: cut-list rows group by the stored fields alone, inv 40, and `rectTenonLine` has no joint in reach, so
  two identical stretchers into posts of different thickness would share one row needing two words). *My call*: the cut list's
  grouping and `rectTenonLine`'s signature stay unchanged, and the tenon's length is already on the row. *Cost:* at the bench,
  the proud amount is read from the Plans sheet, not the cut list.
- The Plans key carries both lines (`partFeatures` / `jointFeatures`), as today.
- **Weight (inv 63)**: bodies (kerfs subtract, haunch and proud wood add); mortise voids ignored as today.

## 8. Every other reader (AT §6, walked again)

| Reader | Rule |
|---|---|
| Load | `validateRectTenons` / `validateMortises` widened: a malformed group (§4) DROPS the entry; a faulted well-formed one is KEPT; no key for an absent group |
| Versioning, chunk 1 (37→38) | document-level, no step. **Harm in a 37 build:** it rebuilds each part field by field and a through mortise has no `depth`, so the 37 loader DROPS it as malformed: the post loads unmortised, the stretcher's tenon overlaps it, the check reports it unsupported, and the next autosave loses the mortise for good. It also drops the kerf fields silently (a wedged tenon becomes plain). So a 38 file must be refused by a 37 build. `docs/versioning.md` row. |
| Versioning, chunk 2 | **Harm in a build without haunches:** it drops the haunch fields: the tenon builds without its haunch and the mortise without its step, the joint still seats (both lost alike), so nothing warns, and the next autosave loses both for good — a wrong joint, silently. Refused by the older build. Its own row (or folded into 38's, §3). |
| Links (inv 45) | the fields ride the SHARED `rectTenons` / `mortises`; `sameRectTenon` / `sameMortise` through the widened tables |
| Same cut (inv 40) | `RECT_TENON_FIELDS` / `MORTISE_FIELDS` gain every new field (`satisfies` keeps the table exhaustive) |
| Mirrors (inv 44) | `mirrorRectTenons`: along width flips `haunchFrom`; kerf stations are symmetric (evenly spaced), nothing flips. `mirrorMortises`: `haunchSide` flips by the frame's rule; `through` never flips. Exact `lower…` inverses; equivariance tests on `chiralPart` |
| Write-back (inv 46) | unchanged: whole lists, a key present as `undefined` REMOVES it |
| Turn, posture | board-local: nothing moves |
| Resize (Properties) | stored values kept; a through mortise's depth follows the stock; a fault caused is KEPT and noted |
| `resizeEnd` / `rebaseMortises`, tenon grow | the haunch keeps its place from the shoulder (fixed in the world on a grow); kerfs from the tip (move with it); a through mortise rebases as a blind one (its depth is derived); the haunch pocket rebases with its mortise |
| Level the ends (inv 57) | CARRIES mortises (as today); a carried haunch pocket that left through the old end and would not leave through the new one, or would be cut away, refuses (`LEVEL_CUTS_MORTISE`'s family; conservative) |
| Stretch, corner joints, cam joint, joinery, Repair, Refine | unchanged refusals and keeps (inv 67: they read `hasRectTenons` / `hasMortises`, which still hold) |
| Generate | design schema byte for byte; the model never sees or writes any of it |
| Hardware, labels, Buying, placed dimensions | unchanged |
| Checks' sha pin, `drawingIdentity` | unchanged for a project without the fields |

## 9. Verification

- Unit (mutate each: drop the rule, the test fails): every new fault and its exemption (the through exit; the haunch to the edge;
  the haunch pocket leaving through the end and ONLY the end); load drops for each partial group; `mortiseDepth` on a tilted
  axis equal to the generator lines' length to 1e-9; seat: flush, proud and short tenons in a through mortise, haunch both/
  neither/wrong side/turned pairing; Mortise to fit's three length bands and the wedged-blind refusal; Add apron `Haunched` on
  plumb and raked legs (the pocket's exit through a levelled top); Fit again keeping through, kerfs and haunch; mirrors on
  `chiralPart`; watertight meshes; a feature-free project's sha pins.
- Browser (dev server, the user's Chrome, inv 26a): chunk 1 — a trestle base, two posts and a stretcher with two through-wedged
  tenons by hand plus Mortise to fit; flush then proud; check passes; cut list words; section view through the post shows the
  tunnel and kerfs. Chunk 2 — a four-legged table by Add apron with `Haunched`; the leg top shows the haunch slot; check passes;
  X-ray shows the step; Plans key lines.

## 10. What it costs if wrong (my biggest calls)

1. **Through is a flag and the depth is derived.** Cost: every `m.depth` reader moves to `mortiseDepth` (the compiler finds them).
2. **No flare; wedges in a straight mortise.** Cost: a slightly weaker lock than the textbook joint; a flare is fu-new (§11).
3. **No length condition in a through mortise.** Cost: a short through tenon checks clean; the cut list names the shortfall.
4. **Haunch both-or-neither; `width ↔ long` forced.** Cost: a hand edit removing one haunch unseats until refitted.
5. **`haunchInset` from the part's face, 0 = to the edge.** Cost: a stopped haunch's width moves with a width resize.
6. **The haunch pocket's one break-out is the receiver's end.** Cost: a haunch running out any other face (a leg's side) faults.
7. **Add apron's `Haunched` defaults off.** Cost: a click per table; the default output is byte for byte as today.
8. **Mortise to fit picks through/blind from the tenon's length.** Cost: no explicit choice; a tenon within `c` of the far face
   refuses with both remedies.
9. **Wedges are not parts.** Cost: they aren't in Buying or weight (negligible).
10. **Two chunks, one bump per deploy.** Cost: two rollback rows if deployed apart.
11. **(Builder check) Receiver = the part the tenon ENTERS past its shoulder**, not the part holding its tip. Cost: a new search
    with its own mutation tests.
12. **(Builder check) The haunch's end exemption covers `off-flat`'s mouth tests, and an overshoot is legal.** Cost: a slot
    running out a leg top that sits below the apron passes silently.
13. **(Builder check) Flush/proud/short words are never in the cut list.** Cost: read from the Plans sheet.
14. **(Builder check) A haunched flat rail whose width runs across the post's face refuses** (the forced `width ↔ long` pairing
    would need a 90° twist). Cost: rare; a refusal in AT's tilt words.

Builder check taken 2026-11-03 (three questions, all settled as my calls above, items 11–13; item 14 the builder's own note).

## 11. Follow-ups to add (on approval)

Flared through mortises; wedges as cut-list parts; a grain note when wedges spread across the receiver's grain; fox wedging;
sloped haunches; a haunch filling a panel groove (the three-rule exemption); a through round tenon; Add apron `Through`; a Plans
callout (fu 714 widened); drawbore pins stay fu 711.

## 12. Left to the builder

Field order and labels (copy review), the kerf slab construction inside `buildBodies`, the exact flag convention of
`haunchSide` (derived from `mortiseFrame`, pinned by mirror tests), the module home of `mortiseDepth`'s through derivation (in
`mortises.ts`), test fixture shapes, and how the panel reveals the conditional fields.

## Amended (build)

Rulings and differences from the build of **chunk 1** (2026-11-03, branch `through-tenons`, commits `b802d5e8..a16bb784`; chunk 2, the haunch, follows below). **Status: APPROVED 2026-11-03 (the user: "approve TT-R1 to TT-R9").** Each line says what was decided, why, and what it
costs if wrong.

- **TT-R1 (Tasks 1, 8): `TenonKeep.depths` was numeric in Task 1 and widened to `number | 'through'` in Task 8.** Task 6 is what gives
  `mortiseFor` its `through` option, so Task 1 could not carry the kind; Task 1 read a through mortise's depth through `mortiseDepth` so the
  tree compiled. *Cost if wrong:* between those two commits a Fit again on a hand-made through mortise refuses (breaks-out) instead of keeping
  it; nothing shipped between them.
- **TT-R2 (Task 3): `lineFaces.ts` has no through test of its own.** It reads only `inMortiseAir`, which is closed at both caps and is
  exercised by Task 3's probe test (`snapPoints.test.ts`). *Cost if wrong:* a line-face hit inside an exit outline lands on air; the browser
  check draws a construction line onto the post face.
- **TT-R3 (Task 4): the Plans key's relation words are computed from the WHOLE document's world parts and mapped back to the keyed STORED
  tenon; when that stored tenon's world copies (Definition copies, Shape users) do not all stand in the same relation (kind and `by` within
  1e-9), or a copy is unseated, the key prints NO relation words.** The spec's rule is "only where ONE part is described"; a key line shared
  by copies in different relations describes no one part, and an assembly trio built from its own `parts` alone loses the words of a tenon
  whose through mortise lies outside the assembly. *Cost if wrong:* a table with one copy in a thicker post loses its proud/flush note on
  the Plans key (Properties still shows each world part's relation).
- **TT-R4 (Task 5): the tenon line ends `— make <n> wedges per tenon`** (spec §7.3's words, binding over the brief's shorter example).
  *Cost if wrong:* two words; the copy review settles it.
- **TT-R5 (Task 6): a wedged tenon that does not plan through ALWAYS refuses `MORTISE_FIT_WEDGED_BLIND(D − L)`, checked BEFORE the between
  band; and `MORTISE_FIT_BETWEEN` / `MORTISE_FIT_WEDGED_BLIND` take NUMBERS plus `Units` and format inside `rectTenonText.ts`.** Spec §6.2
  says a wedged tenon needs a through mortise, so "shorten it for a blind one" is never valid advice for it; and lengths become text only in
  the one text home, so `mortiseFit.ts` stays numbers-only and takes no `→ units` edge. *Cost if wrong:* one sentence; a signature change on
  two constants.
- **TT-R6 (Task 7): the Wedges select starts at `None`.** A new tenon is unwedged, so Add tenon's output stays byte for byte as before;
  choosing any count fills the kerf defaults. *Cost if wrong:* one extra pick per wedged tenon.
- **TT-R7 (Task 1, process): Task 1's fix round (missing full-suite evidence only, no code changed) got no scoped re-review.** *Cost if
  wrong:* none; the code it would review is the code already reviewed.
- **TT-R8 (final review, item 1): a BLIND mortise of the receiver's at the planned THROUGH mortise's placement refuses with its own
  sentence, `MORTISE_FIT_NOW_THROUGH`: `<part>'s tenon now runs through <receiver> — tick Through on its mortise there, or remove that
  mortise first.`** (copy-review candidate). The placement test is `shallowerTwin`'s (frame keys equal; station, inset, long, short and
  slopes within 1e-9), the kind ignored. A tenon fitted blind and then lengthened into the through band otherwise read as meeting another
  mortise (fu 737's problem); ticking Through on that mortise seats it. *Cost if wrong:* one sentence; a user who wanted a second, separate
  mortise there is told to change the first (they would meet anyway).
- **TT-R9 (final review, item 3): Fit the apron again reuses a SEATED mortise only when its kind is the kept one.** With `keep.depths`, a
  seated mortise whose `isThrough` disagrees with the kept depth's kind (`'through'` or a number) refuses `apronDifferentMortise`, naming the
  leg — inv 67's "a reuse that keeps the kind, or a refusal: never a silent change of kind", made true in code. Add apron (no `depths`)
  reuses as before. Not reachable through `apronRefitPlan` today (its found mortise and the reuse search read the same seated test), so the
  test drives `apronPlan` with an explicit `TenonKeep`. *Cost if wrong:* a re-fit over a hand-made mortise of the other kind refuses where it
  could have reused it; the user removes one mortise.
- **Differences, not rulings.** Mortise to fit's receiver is the part the tenon ENTERS past its shoulder (kept wood `TOUCH` past the
  shoulder toward the tip, so a proud tip needs no stock); Through off restores the mortise's stored blind depth (a fix after review);
  the new controls show the store's refusals in their field; Add tenon is not disabled by an unmounted kerf field's error flag.
- **Cost-if-wrong items 1–3, 8–9, 11 and 13 of §10 stand as built.** Chunk 1 adds no PROHIBITION.

### Chunk 2 (the haunch; 2026-11-03, branch `haunched-tenons`, commits `9a89c6b0..0ff95fdf` plus the records)

**Status: APPROVED 2026-11-03 (the user: "approve TT-R10 to TT-R17").** Chunk 2 folds into schema 38 (chunk 1 is merged, not deployed), so the two chunks ship as ONE bump. Each line says what was
decided, why, and what it costs if wrong.

- **TT-R10 (Task 3): a step as deep as its mortise is no step: `haunchDepth >= mortiseDepth` is a kept `size` fault.** The step piece exists
  only when `stepUsable` (one predicate for every reader). A step failing it is judged nowhere else, drawn nowhere, and is not air. The spec
  names no such rule; without it a step would coincide with the main piece's bottom (or pass it, in a blind mortise) and a through mortise's
  step would have a second exit. *Cost if wrong:* a haunch that exactly fills a blind mortise's depth is refused where it could have been a
  degenerate step; the user shortens the haunch (it is always shorter than the tenon anyway, `haunch` fault).
- **TT-R11 (Task 3): the lateral faults of a step that OVERSHOOTS the end are over-reported.** The exemption is of the end plane only, so a
  pocket whose step reaches past the end can also report `off-flat` / `breaks-out` at its sides on a part whose end is mitred. CONSERVATIVE,
  never under-reported (inv 67). *Cost if wrong:* an unusual raked top refuses a haunch it could have taken; the user levels the top.
- **TT-R12 (Task 3 review, the user's standing preference to close a latent bug now): a step that runs out through the end draws no line in
  air, in BOTH halves.** (a) `mortiseLines().step` omits the step's inner edge on the end side when the shape carries `haunch.end`; (b)
  `boardEdges` loses, for any run-out step, the part of each body edge segment inside the step's prism (`withoutRunOutSlots`, clipped exactly
  at the slot's walls), so the viewport lines and the Plans drawing agree (inv 16, spec §7.2). A part with no run-out step gets the same array.
  *Cost if wrong:* one extra clip pass over a part whose step runs out (a contained or absent step skips it; the perf guards were re-run). A
  PARTIAL run-out (the end plane crossing the step's outer face diagonally) is NOT clipped and keeps a stock edge across the notch, partly in
  air: fu 761.
- **TT-R13 (Task 5): a haunched tenon planned THROUGH whose step would reach the far face is refused by the `size` rule, not clamped; and the
  spec's "pairing past the tilt bound" has no separate case.** The tilt is the bore's and is judged before the pairing is read; the only
  pairing-dependent refusals (a non-finite twist, a flat rail) are tested. *Cost if wrong:* the refusal reads `size` and does not name the haunch
  (copy review, fu 756).
- **TT-R14 (Tasks 1 and 3): `stepCentre(b, m)` means the centroid of the step piece's 8 corners.** Task 1 added a helper to pin
  `haunchSide`'s flag convention before the step piece existed (its first body left the face plane on a tilted axis); Task 3 rewrote the body to
  the centroid, kept the mirror test green, and a test now says the built piece's centroid equals it. The convention: `haunchSide` is
  flag-relative (`max` = the frame's `+long` end), so it never flips under a mirror. *Cost if wrong:* none; the mirror pin holds for any
  equivariant definition.
- **TT-R15 (Task 6): the `apronHaunchAngle` branch is accepted untested.** It fires when `mortiseFor`'s twist is null (the haunch's width cannot
  be taken at this angle); no accepted leg posture reaches it through Add apron or Fit again (the implementer scanned 10–44 degrees of splay
  and rake), and the twist-null branch of `mortiseFor` itself is tested (Task 5, the flat rail). A stool whose lean is square-set is the
  default (inv 59), so the raked fixtures are square-set unless they say otherwise. *Cost if wrong:* an unseen sentence on an unusual leg;
  fu 763 asks for a forged-`WorldTenon` unit test.
- **TT-R16 (Task 7): the Haunch select starts at `None`** (as Wedges, TT-R6). The spec's default side is the first side option and fills when a
  side is chosen; a new tenon is unhaunched, so Add tenon's output stays byte for byte. *Cost if wrong:* one pick per haunched hand tenon.
- **TT-R17 (Task 7): Level the ends refuses a stepped mortise whose step reaches an end or lies within the deepest level cut of an end,
  measured from the NEW end face** (`stepLengthRange`, `stepInStock`), conservative (spec §8). The `!stepInStock` clause is not separately
  mutatable (the cut-reach clause covers every fixture), so it stands as a backstop; an END-FACE stepped mortise may be carried or refused
  depending on `eF` rounding (fixture itself faulted; reachability unconfirmed): fu 764. *Cost if wrong:* a level that could have carried a
  mortise near an end is refused, or the reverse on one end-face fixture.
- **TT-R18 (copy review fu 756): A–I approved by the user** (2026-11-03). Words only, no schema change and no decision changed: the haunch
  clause (`with a <len> haunch to the top edge`), the slot clause (`with a … haunch slot at the top end, … deep`, before `, tilted`), the Haunch
  select's top / bottom edge, Level the ends' `levelCutsStep`, the step-alone `size` sentence, `mortiseFitHaunchAcross`, the wedge and haunch
  fault sentences, and `Tenon haunch stops short by`. Supersedes the "stepped … more at" and `haunched … long` wording described below.
- **Differences, not rulings.** The Haunch select's side options read `Toward <the width face on min | max>` (copy review, fu 756); Mortise to
  fit's blind mortises are now stored in canonical key order (values unchanged; a scope extension, defensible); the strip's corners are not
  snap points (fu 762); `haunch.end` is a key on `MortiseShape` (the trimmed step's end), not a stored field.
- **Cost-if-wrong items 4–7, 10, 12 and 14 of §10 stand as built.** Chunk 2 adds two PROHIBITIONS (inv 67): the exemption is the receiver's END
  and the step piece only; a haunched tenon seats only in a stepped mortise (both or neither, `width ↔ long`) and a plain mortise is never planned
  for it.
