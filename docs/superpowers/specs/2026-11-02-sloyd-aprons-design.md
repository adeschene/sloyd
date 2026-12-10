# Aprons between splayed legs (fu 480) — design

Status: APPROVED by the user 2026-11-02 ("Approved, write the plan"); joint: dowels first (the user's choice, 2026-11-02); builder check taken. **Built 2026-11-02 on branch `aprons` (no schema change; commits `9ed4197e..3075c262`, records in their own commit; inv 66 new, invs 38, 39, 50 and 60 extended; fu 480 closed for dowelled plumb aprons, residue fu 673–706); browser check 7/7 PASS (`docs/browser-verification-aprons.md`); merged `99e4c3c4` and deployed (`30c47a2f`, `index-D81yRjkF.js`) 2026-11-02; copy review deployed (`56116af9`); by eye, flush (the user). Closed.** The *Amended (build)* block at the end APPROVED by the user 2026-11-02 ("Amended block approved; keep 5/16""). Follow-up 480 (the stretchers spec's §2 non-goal
and §11; fu 438's other half). Splayed legs chunks 1–3 (leans, angled holes, round tenons, square-set legs, stretchers) are
deployed; production `6a0ad4a7`, schema 36.

The user chose this round and asked to skip the design questions, so every decision below that is not quoted from the user is
**my call** and is marked. The closest precedent, followed section by section, is the stretchers spec
(`2026-10-25-sloyd-stretchers-design.md`, inv 60).

Builder check taken 2026-11-02: four questions, each answered as my call (§3.4's single-hole rows, default leg depth and
cut-face depth text; §6.4's recovered stagger). Six claims the code contradicted were corrected: a row of N cannot hold the leg
or apron holes; the pitch; the socket builder's reuse; `boreAlongAxis` reads one hole; `seatedIn` accepts through bores; the
mouth readers. One claim was confirmed: `across` already loads on an unleaned part (`document.ts`, `clearedSquareStoolDocument`).

## 1. What and why

A table or stool with splayed legs usually carries aprons: wide rails just under the top, between each pair of legs, that
stiffen the frame and carry the top. On splayed legs every number is awkward. A leg's face is tilted relative to a plumb apron,
so the apron's ends must be cut to the leg's face at an angle (a compound angle when the leg both rakes and splays). The
distance between the legs changes with height. And each fastener enters the leg at an angle. Today a woodworker can model none
of it: a part laid between two leaning legs reports `unsupported`, because nothing is held "between" leaning parts (inv 39), and
working out the length and end angles by hand is the very job Sloyd exists to do.

**Why the end must be cut to the leg (measured, not assumed).** Stretchers kept a square shoulder and printed the gap
(stretchers §5.3: about 1/4" on a 1" rung). The gap is about `W · tan(splay)` across the part's height, so on the square-set
test stool (12° splay) a 3-1/2" apron would stand off the leg by about 3/4" at its bottom edge. That cannot be printed and
pared. **So in this round the apron's ends are cut to the leg's face, and that is not optional.**

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) **Add apron**: with two upright legs selected, one action (one undo entry) adds a plumb apron between them at a typed
  top height. Its length and both end cuts are worked out from the legs, so each end lies flat on its leg's face. Dowel holes
  are bored in each apron end and, lined up with them, in each leg. The design check passes on the result: the apron is held by
  its two dowel joints.
- (G2) **Fit the apron again**: after a lean edit, Level the ends or a move (of the legs, or of the apron), the apron's panel
  says it no longer fits. One action re-plans it at its current top height and its current offset from the legs, keeping every
  id.
- (G3) Every number the bench needs is printed: the apron's length and its end-cut angles on the cut list, each leg hole's tilt
  in the leg's hole line (all of these already exist), and the dowels in the apron's readout (§5.2).

**The joint (my biggest call, §8): dowels in v1, not a rectangular mortise and tenon.** Fu 480 names three joints: "a
compound-angle RECTANGULAR tenon (or a loose tenon or dowels)". The survey (§10) found:
- **Mortise and tenon** needs two new stored features. One is a tenon whose shoulder is the leg's face plane. The other is a
  mortise that is NOT square to the leg. On a compound lean, a mortise cut square to the leg's face (which an ordinary
  rectangular cut could hold) tilts the tenon's cheeks by the rake relative to the apron's faces. On the stool's 8° rake that is
  a 0.42" drift across a 3" tenon, which no 3/4" apron holds. So the mortise has to be oblique to the leg: new geometry, new
  fault rules and a schema bump (37, with its rollback cost), on top of the tenon.
- **Dowels** need no stored field at all. The leg holes are tilted bores, exactly the stretchers' sockets. The apron holes are
  square bores in its end. The shoulder is an existing compound end cut. The one new piece of geometry is a bore entering
  through an end cut's face (§3.4), which dowelled miters (fu 276) want as well. **No schema change**, so rolling back past this
  round costs nothing.
- Dowels are a real, common joint for splayed aprons: they forgive the angle (each hole is drilled along one line), and the
  §3.1–3.3 planner is the same for any joint. So mortise and tenon is the natural next chunk (§11), reusing that planner.

**Non-goals for this chunk** (each a follow-up, §11)
- A rectangular mortise and tenon, or a loose tenon (above).
- **Canted aprons**: an apron whose faces lean with the leg's rake. A lean is for upright parts only (inv 57), and a canted
  apron needs a new posture. The apron is plumb, so on a raked leg the reveal between the apron's face and the leg's outer face
  grows toward the bottom; it is never negative (§3.1).
- An apron that does not run along a world axis in plan (diagonal pairs, three-legged pieces), as stretchers (fu 475, 481).
- A typed offset field: Add centres the apron on the legs; moving it and running Fit again keeps the move (§6.4).
- Dowels as hardware (fu 665, 666): the readout names them, but the Hardware list and Buying do not count them.
- A Plans callout for a dowel joint (fu 457's kind).
- Generate or Refine authoring an apron.

**Anti-goals** (failure even if it "works")
- **Support is never granted by proximity.** The apron is held only through its recognised dowel joints (§5.1), a structural
  rule like a seated round tenon's, never by being near a leg.
- **No overlap is made.** An apron end never enters a leg's wood: its cut lies exactly on the face (§3.3).
- **A project without a dowel joint passes the checks byte for byte as before**: no check changes for it, pinned the way
  `leanFreeChecks.test.ts` pins a lean-free document; its readers and drawings change only for a hand-made bore of exactly §3.4's
  entering shape, as §3.4 accepts (Amended (build) AP-SD6).
- **No hole is lost or doubled silently.** A re-fit moves the rows it made in place; a linked leg's holes are shared, said so,
  and reused, never bored twice (§6, copying stretchers §6).

## 3. The geometry (my calls)

### 3.1 Where the apron goes

- **Legs.** Two upright parts, leaning or not. A leaning one must be square-set or have zero twist (stretchers ruling S1,
  verbatim `Set <Leg> square to the sides first (Lean).`). Both legs must be in the same container (`Select two legs in the same
  assembly.`), and neither may be placed through a mirrored instance (stretchers' sentence). The legs are found by selection;
  §6.2 finds them again structurally.
- **Run.** The apron runs along a world axis, exactly as a stretcher does (stretchers §3.1). At the apron's mid-height `y_m`,
  each leg's axis point (`partAxis`) is taken; the two points must differ in exactly one of X and Z, to 1e-6, else stretchers'
  `These legs aren't square to each other …` sentence (its copy reworded for an apron, copy review). The apron's centre plane
  is EXACTLY axis-aligned through the two points' midpoint in the cross coordinate, so a symmetric pair is symmetric to 1e-9.
- **Posture.** `on-edge`, unleaned, turned 0 (runs along X) or 90 (along Z). Its section is **width** (vertical, typed) by
  **thickness** (horizontal, typed), centred on that plane (Add). Fit again keeps the apron's current offset from the plane
  (§6.4).
- **Height.** The typed **top** height `h_top` is the apron's top face (world Y); its bottom is `h_top − width`.
- **Reach.** At each end, the apron's whole end section must land inside the leg face it meets (the face whose outward normal is
  nearest the direction toward the other leg, as stretchers' entry face). That face is a rectangle on the leaned box, clipped by
  the leg's level end cuts. Otherwise: `<Leg> doesn't reach that height.` (stretchers' sentence). A top flush with a levelled
  leg's top is legal: the face rectangle reaches the level top plane.

### 3.2 The apron part

A new part named `Apron` (`uniqueName` among the container's siblings, inv 8), added through the ordinary write-back (inv 46).
Material: the legs' if they share one, else the project default; grain along the length. It is selected after the Add
(`selectionPatch`).

### 3.3 Its length and end cuts

Each end of the apron is cut on the leg face's plane, taken into the apron's own frame:
- A leg that leans only in the apron's own plane (splay seen by this apron, no cant) gives a **single-slope end miter** (`kind
  'miter'`, `face 'length'`, `along 'width'`).
- A leg that also leans across the apron (rake seen by a front apron) gives a **compound end miter**: the same, plus `across`
  (schema 25's second slope, inv 59).
- An unleaned leg gives a square end, with no angle cut.

The stored **length** is the stock length: the distance between the two ends' long points over the section. It is stored EXACT
(inv 18: what is machined is never rounded; the cut list rounds stock only at display). It is not rounded down as a stretcher's
was: a rounded length would leave the cut off the face, and the joint (§5.1) would not seat. The position follows from the
min-side long point. No point of the apron's body lies inside a leg's wood (the cut lies on the face within 1e-9).

Each cut is an ordinary `AngleCut`, so the cut list's bench line, the drawings, the snap points and the checks already read it.
An end miter's `across` loads on an unleaned part (the loader drops it only off a `face 'length'` miter or outside `rise` in
(0, 1]; `clearedSquareStoolDocument` carries it), so the planner writes a positive `rise` and carries the direction in `from`.
A rake whose `rise` would exceed 1 refuses (far past any splay a stool or table uses; the builder pins the sentence).

### 3.4 The dowel holes

Each end gets **N dowels** (typed count, default 2; diameter `d`, default 3/8" or 10 mm), one dowel per pair of coaxial blind
bores, all running along the apron's length axis:
- **Stations.** The N dowel centres sit on the apron's centre plane in thickness, evenly spaced across its width, each centred
  in one of N equal bands (2 dowels in a 3" apron: 3/4" and 2-1/4" down from the top). A centre must be at least `d` from the
  apron's top and bottom faces, else the Add refuses (`Fewer or smaller dowels would fit this apron.`, my wording, copy review).
- **Every dowel hole is its own single-hole row** (`count: 1`; builder check Q2, forced by the code). A row's holes share one
  `depth`, `bit` and `inset` (`holes.ts`). On a raked leg the N mouths in the apron's plane lie on a line oblique to the leg's
  face, and on a cut apron end each station's run through the waste differs. So no row of N can hold either side. Single rows
  also keep `boreAlongAxis` (which reads a row's first hole) and inv 33's per-row ids as they are. So a dowel joint is N leg rows
  plus N apron rows per end.
- **The leg holes**: N single bores per leg, each along its dowel's line (parallel to the apron's axis) into the entry face,
  tilted to run along it (flag-relative slopes). The builder writes a NEW row builder over the stretchers' ONE bit-slope core
  (`holeTilt.ts`; builder check: `boreRow` writes one bore and `rungSocketRow` rounds the depth UP to the tenon step, so neither
  is reused as it is). Its depth along the bit, from the mouth, is the **depth in the leg**, stored exact. `holeFaults` judges
  each row, and any fault refuses the WHOLE action, naming the leg (stretchers' `<Leg>'s socket would <words> — …` shape, with
  words for dowel holes, copy review).
- **The default depth in the leg stops short of the leg's centre (my call, builder check Q1).** Two aprons meeting one leg
  bore into adjacent faces. A hole that reaches past the centre meets the other face's hole unless their heights differ by MORE
  than `d` (touching is meeting, `holeFaults`), and with the N-band stations no stagger inside the apron can reach that (on the
  stool's defaults the largest shift allowed is exactly `d`). Stopping the holes short is what dowelled corners do. So the depth
  in the leg defaults to the deepest grid step, at most 1" (25 mm), at which neither leg's planned bores, judged by `holeFaults`
  exactly as planned (the tilted capsule test included), would meet a bore planned the same way from the leg's adjacent face at
  the same height. On the stool's 1-1/2" legs that is about 1/2". It is memoised per pair like the stretchers' Height default
  (ruling T5c). A typed deeper value is allowed and falls to the stagger below, then refuses.
- **The apron holes**: N single bores per end, bored square into the apron's end along its length at the same stations. Each
  goes the typed **depth in the apron** (default 1" or 25 mm) into the WOOD. Its stored `depth` is that plus its own run through
  the waste (§3.4's next item), so the rows' stored depths differ while their in-wood depths are equal.
- **NEW: a bore through an end cut's face.** On a cut end, the apron's bore starts in the cut's waste: its stored mouth is on the
  stock end (holes stay board-local), but the wood begins on the cut's plane. Today `offFlat` faults any bore that has a point
  on an angle cut's removed side, so this round adds one shape of hole. A blind bore on the `length` face whose run from the
  stock end crosses exactly ONE end cut of that end's waste, with the bore's every generator line crossing that cut's plane
  before its bottom, **enters through the cut's face**. For such a bore:
  - its mouth is the axis's crossing of the cut plane, and its rim is the ellipse drawn there (inv 16: a marker sits on a feature
    actually drawn);
  - `offFlat` does not fault the part inside the cut's waste (that run is air);
  - its in-wood depth is measured from the cut plane, and the stored `depth` is the waste run plus the in-wood depth;
  - every other fault (breaks-out, meets-hole, too-deep) is judged as for any bore, on the wood;
  - **its bench line prints the depth FROM THE CUT FACE** (the in-wood depth, which is what the drill sets), worded so it is
    not read as a square hole's depth (`… deep from the end cut`, my wording, copy review). Builder check Q3: `holeSizeText`
    prints the stored `depth` as it is, which would read about 1-1/4" for a hole drilled 1" from the face. `holeSizeText` is the
    ONE home of a hole's size text (the bench line and the Plans key read it), so the change goes there, gated on the shape: every
    other hole's text stays byte for byte.
  - **every reader of a hole's mouth learns the cut-face mouth.** Builder check: a hole that passes `holeInStock` is drawn whole
    in the mesh and the drawings (`grainTiling.ts`, `holeDrawing.ts`), so once `offFlat` stops faulting the new shape, a wall and
    rim would be drawn in the waste at the stock end. The plan must list every reader of a hole's mouth or wall (mesh, drawings'
    hole pass, section caps, snap points, part diagram, callouts) and make each start the bore at the cut plane.
  No schema change: the shape is recognised from the stored row and the stored cut, never from a flag. A bore that crosses the
  plane only partly (some generator lines do not cross before the bottom) is still `off-flat`. Every bore that is off-flat today
  stays so, except the new shape. One such bore can exist already: a hand-made one kept with an `off-flat` note would now read
  clean. That is accepted, and the builder pins it.
- **Corners, with a typed depth.** When a planned leg bore still meets an existing bore (`meets-hole`), the planner shifts the
  N stations together up and down in grid steps (+1, −1, +2, −2, …, keeping every centre `d` from the apron's faces) until no
  fault remains. If none clears, the Add refuses with the fault sentence. The shift applies to both ends of this apron; the
  first apron added keeps its stations.

### 3.5 What is not new

The legs gain only hole rows, and the apron gains only end cuts and hole rows: every piece is an existing stored kind. Nothing
about "being an apron" is stored (§6.2 finds one structurally).

## 4. The UI: Add apron

My call: an **Apron** section in the multi-selection panel (`N parts selected`), shown only when exactly two parts are selected,
both upright, the same gate as the Stretcher section and beside it. Fields (`DimensionField`s and one count field, refusing
out-of-range input, inv 5):
- **Top**: default the lower of the two legs' top heights (a flush top), rounded DOWN to the grid;
- **Width**: default 3" (75 mm). **Thickness**: default 3/4" (19 mm);
- **Dowels**: default 2. **Dowel diameter**: default 3/8" (10 mm);
- **Depth in leg**: default the deepest that stops short of the leg's centre, at most 1" (25 mm) (§3.4); **Depth in apron**:
  default 1" (25 mm);
- **Add apron**.

Every refusal is decided before any mutation and shown as the section's alert (`role="alert"`), the Stretcher precedent. A
refused Add changes nothing. While exploded (inv 47) or mid-gesture the action does nothing (stretchers ruling T4a). On success
the new apron is selected, and the link notes (§6.1) show in its panel (stretchers ruling T5a).

The apron's own panel (one part selected) shows an **Apron** readout when §6.2 finds it:
`Between <A> and <B>, top at <h> · <N> dowels <d> × <len> at each end` (`<len>` = depth in leg + depth in apron, through
`units/length.ts`, inv 52; the legs named min-end first, ruling T5b's rule). When either end's joint is no longer recognised but
the apron still finds its leg (§6.2): `No longer fits <A> and <B> — Fit the apron again.` and a **Fit the apron again** button.
*(Amended, fu 704 and 705, 2026-12-09, the user's rulings. 705: a dowelled apron is also no longer seated when its length or
end cuts are not its frame's (`cutAsFramed`: its world wood with only its end cuts against the frame's, every body corner
to 1e-9; in the world, never on the cuts' flags, so a mirrored Shape user is judged by its wood — the final review's catch), so a linked apron that took its mate's end cuts shows the note and the
button, and Fit names the unlink (`apronLinkedDisagree`). Tenoned and loose aprons are unchanged. 704: after Add apron, each
part the new apron overlaps, as the design check decides, is noted (`apronOverlapNote`, both parts by their paths, as Checks names them); the add is never refused for it.)*
Every new string lives in one text module (an `apronText.ts`, as `stretcherText.ts`) and goes to a copy review follow-up.

## 5. What the checks and readers see

### 5.1 The dowel joint (the one change to the checks)

A NEW recogniser, ONE home (a `dowelJoints.ts`, my call): a **dowel pair** is a blind bore in part A and a blind bore in part B
of the same diameter, coaxial by `boreAlongAxis` (THE ONE coaxial test, inv 50), facing each other, whose mouths meet: the two
mouth centres within `TOUCH` (a bore entering through a cut's face has its mouth on the cut plane, §3.4). Both rows are
single-hole rows (§3.4), so `boreAlongAxis` applies as it is. Headed rows and cam-pair bores take no part, as `seatedIn`
excludes them (inv 58). Through rows take no part either, my call (`seatedIn` accepts a through bore; a dowel pair is blind on
both sides by definition). **A dowel JOINT is two or more dowel pairs between the same two parts** (my call: one dowel is a
pivot, not a joint).

The checks change in exactly the places a seated round tenon already reached (inv 38, inv 39 (d)):
- **Inv 39 (d)** gains the dowel joint as a second kind of `partners` entry: either part is held by the other ONLY toward the
  floor (`groundedWithout(i).has(o)`), any part, no coverage threshold. It is added beside the round tenon's entry. (a), (b),
  (c), the coverage threshold and both halves of the top-face clause run exactly as before (inv 39's PROHIBITION stands). The
  `groundedSet` walk's `joint` predicate connects a dowelled pair too.
- **Inv 38's "holes are ignored"** gains its SECOND exception: a dowel joint's bores make the joint. Nothing else about a hole
  reaches the checks. Bodies stay hole-free (inv 50), so overlap, contact, footprint and weight do not change. The apron's cut
  end lies on the leg's sloped face, and a sloped face is never a contact (inv 38).
- The recogniser is generic: any two parts joined by two or more dowel pairs are held toward the floor, a cabinet dowelled by
  hand included. That only removes false `unsupported` reports. A document with no dowel pair passes `partners` and `joint`
  exactly as before (pinned by sha, as `leanFreeChecks.test.ts`).
- The plan's tests pin that the square stool with four aprons (at the default depths, §3.4) is clean; that removing one end's
  leg rows but one reports the apron unsupported; and that a single dowel pair holds nothing.
- `designCheck`'s `partners` and `joint` are built only from `tenonJoints`, gated on `anyTenon` (builder check). The gate
  widens to "any tenon or any dowel pair", and the tenon-only shoulder cut (`withoutTenon`, `pairBodies`) stays tenon-only.

### 5.2 Text, the cut list, drawings

All existing: the apron's length, its end-cut lines (single or compound) and its hole lines; each leg's hole line with its tilt
words; diagrams, sections, Plans views and snap points of angle cuts and tilted holes. New: §4's readout and §3.4's elliptical
rim on a cut face (drawn by `holes.ts`, in the viewport, the part diagram and the drawings' hole pass; inv 47's
`holeDrawingSegments`). A metric project's numbers go through `units/length.ts` (inv 52).

## 6. Shared legs, re-fit, undo

Copied from stretchers §6, with apron words; the builder reuses the stretchers' machinery where it fits rather than writing a
twin (ONE planner per action; ONE closure walker if the two can share it, the builder's call).

### 6.1 Linked legs

A leg's holes are SHARED (inv 45). On the square stool, the front apron's rows in Front right are also Back left's rows, where
the back apron's rows go. So Add apron **reuses** an existing leg row (one per dowel) when the planned apron row would make a
dowel pair with it by §5.1's own test (never a looser tolerance), and that row joins no OTHER part (stretchers ruling TFa: otherwise
`These legs already have an apron at that height: <Apron>.`). A row the plan meets but would not match refuses (`<Leg> already
has different holes there — remove them first.`). Mates receiving a row through a link are named:
`<Part> got these holes too, through its link.`

### 6.2 Finding an apron's legs again

Structural, never stored. An **apron** is an unleaned `on-edge` part, level along world X or Z, each of whose two ends has a
dowel joint (§5.1) with an upright part, two different parts. Once stale, an end's leg is the upright part whose world bodies
the end's bore axes, carried past the mouths by the leg depth, meet (stretchers' `rungLegAt` rule and ruling T3c's measure), and
each apron row's leg row is the single blind bore of the dowel diameter nearest that row's axis that joins no other part
(stretchers ruling M-3). Ties refuse.

### 6.3 Re-fit is a closure

Fit again re-fits the selected apron and every other apron (or stretcher, if the builder unifies the walker) that uses a row the
re-fit uses, and so on, in ONE action and ONE undo entry (stretchers §6.3 and rulings T3d, T3e). A shared row planned
differently by two members refuses the whole action (`These linked legs need their shared holes in different places:
<parts>.`).

### 6.4 What a re-fit may change

The apron's length, position along its run, end cuts, and both its rows and the legs' rows (moved and re-tilted in place, ids
kept). It keeps its **top height** and its **offset** across from the legs' axis plane (so a user who drags the apron outward
and runs Fit again keeps that reveal; §2's offset non-goal). It keeps its **dowel count, diameter and depths**, read back from
its rows (each apron row's in-wood depth, each leg row's depth), and its **stagger**: the stations' shift from the centred bands,
read back from the apron's rows (builder check Q4, my call: recover, not re-search, so a closure never moves a row the stagger
rule meant to keep). Only when the recovered stagger would now fault does Fit again search as §3.4 does; if none clears, it
refuses. An apron whose run swung to the other world axis refuses
(stretchers' `would now run the other way` sentence, reworded). Held points are re-judged (inv 24). Nothing else changes.

> **Amended (code review R5b, the user's ruling 2026-11-23):** the build had also refused an apron reversed ALONG its run (turn 180
> along X, 270 along Z), so turning an assembly, or Fit from a turned copy, refused even an untouched apron. As written above, only
> the axis swing refuses; a reversed apron is re-fitted in its own direction (inv 66, "Either direction").

## 7. AI paths, joinery and Refine

Unchanged. The apron carries end miters (compound on a raked leg) and hole rows; Refine keeps a compound-cut part and a leaning
leg exactly (inv 56), and joinery and Repair refuse a leaning document with cuts (inv 41). The design schema is byte for byte the
same. Whether a plain Refine of a piece with a single-slope (non-compound) apron re-orients or reshapes that apron is a builder
check; if it does, `keptFrame`'s rules govern, and any gap goes to a follow-up, not a fix here.

## 8. What it costs if wrong (my biggest calls)

- **Dowels before mortise and tenon.** If the user wants mortise and tenon first, §3.1–3.3, §4's frame, §6 and the reach rules
  all survive; §3.4 and §5.1 are replaced by a stored tenon, an oblique mortise and a schema bump. The planner is the shared
  part, so nothing written here is thrown away.
- **A generic dowel-joint recogniser.** Any two parts with two or more meeting coaxial blind-bore pairs are held toward the
  floor. A user who drills matching holes and leaves the dowels out gets "held", the same assumption the round tenon makes. It
  only ever removes an `unsupported` report.
- **A bore through an end cut's face is a new hole shape, recognised, not stored.** A later reader that ignores it would draw a
  rim in air. The plan must find every reader of a hole's mouth.
- **Plumb aprons only.** On a raked leg the reveal grows toward the bottom (3" × tan 8° ≈ 0.42" on the stool). A woodworker who
  wants the apron to follow the rake needs canted aprons, a new posture.
- **Exact length.** The cut list prints it at display precision, which is how every cut is printed (inv 18).
- **Centred on Add; offset only through a move and Fit again.** Cheap, and the move is the common gesture; a typed field is a
  follow-up.
- **No overlap pre-check against third parts.** As stretchers: the Add places the apron between its legs, and the design check
  reports any other collision.

## 9. Records

A new invariant 66 (the apron planner; the dowel joint as the second exception to "holes are ignored"; the bore through an end
cut's face) or clauses in invs 38, 39 (d), 50 and 60, the builder's call by size; every PROHIBITION verbatim. CLAUDE.md
condensed; `docs/module-map.md`; `docs/rounds.md`; `docs/follow-ups.md` (480 closed for dowelled plumb aprons, §11's follow-ups
added); the feature-gaps row.

## 10. The survey, in brief

- The gap: about `W · tan(splay)` across a square shoulder (stretchers §5.3's formula): 3-1/2" × tan 12° ≈ 0.74". The cant drift
  of a tenon whose mortise is square to the leg: 3" × tan 8° ≈ 0.42".
- `stretchers.ts`: `rungLine` (the run, axis-aligned), `shoulderStation`, the socket row builder and its bit-slope core,
  `defaultHeight` (stepping past `meets-hole`), `rungLegAt`, `stretcherOf`, `refitPlan` (closure), the one-action and one-undo
  shape.
- `holeFaults.ts`: `offFlat` faults any point of a bore on an angle cut's removed side (`pieceOffFlat`, `tiltedOffFlat`), which
  is why §3.4's new shape is needed.
- `types.ts` `AngleCut.across` (schema 25): an end miter's second slope, so two slopes express any end plane; `hasCompoundCut`.
- `tenonJoints.ts` `seatedIn` and inv 39 (d)'s `partners`, `joint`, `groundedWithout`: the shape §5.1 copies.
- `legSockets.ts` `partAxis`, `boreAlongAxis`; `lean.ts` `leanMap`.

## 11. Follow-ups to add

Rectangular mortise and tenon for aprons (a stored tenon with its shoulder on the leg face, an oblique mortise, schema 37);
loose tenons; canted aprons; a typed apron offset; dowels as hardware from a dowel joint (with fu 665, 666); a Plans callout for
a dowel joint; aprons on diagonal pairs and three-legged pieces (after fu 475); dowelled miters reusing §3.4's bore (fu 276).

## 12. Left to the builder

- The closed forms: the face plane in the apron's frame as one or two slopes, the long points, and §3.4's "every generator line
  crosses the cut plane before the bottom".
- Whether the leg-row builder is the stretchers' socket builder with a count, or a thin wrapper over the same core (ONE core
  either way).
- Whether the closure walker is shared with stretchers.
- The UI wording beyond the quoted sentences (copy review).
- Invariant numbering and placement (§9).

## Amended (build)

Rulings and differences from the build (2026-11-02, branch `aprons`, commits `9ed4197e..3075c262`; this record follows in its own
commit; records in invs 38, 39, 50, 60 and 66, and fu 480, 276, 673–703). **Status: APPROVED by the user 2026-11-02 ("Amended block approved; keep 5/16""); AP-SD3's 5/16" default depth in leg kept by the user's ruling.** Each line says
what was built and what it costs if the call is wrong.

**Spec differences**
- **AP-SD1 — §3.4's entering bore is SQUARE only (Task 1).** §3.4 describes "a blind bore on the `length` face"; `cutEntry` recognises
  only a square one (`tiltedHole` → null): a tilted bore through an end cut stays `off-flat` as before. The planner writes only square
  apron bores, so nothing it makes is affected. *Cost if wrong:* a hand-made tilted bore through a miter stays flagged (as in
  production); fu 683.
- **AP-SD2 — §3.4's entering bore is a SINGLE-HOLE row only (Task 1 review).** A row of several through an end cut would read clean but
  print one stored depth that is true of none of its holes (their waste runs differ), so `cutEntry` requires `count === 1`; such a row
  stays `off-flat`, with no new copy. The planner writes single rows (§3.4). *Cost if wrong:* a hand-made shelf-pin-style row through a
  miter stays flagged (as in production); fu 683.
- **AP-SD3 — §3.4's default depth in leg is 5/16" on the stool, not "about 1/2"" (Task 5, ruling C1).** §3.4's rule was built as written
  (the deepest grid step ≤ 1" / 25 mm at which a bore planned the same way from the adjacent face at the same height, stagger 0, meets none
  of the planned ones by `holeFaults`, both adjacent faces tried); its value on the stool is 5/16" (9 mm in a metric stool), because the
  lean carries the level bores off the leg's centre line. The PLAN's simpler rule (stop at the leg's centre region, `holeRegion`) gave
  1/2" and left the side aprons 5/16" off-centre (a stagger), so the spec's rule overrides the plan. *Cost if wrong:* a shallower default
  the user can type over.
- **AP-SD4 — §6.1's "different holes" is a coaxial overlap only (Task 5 review).** `<Leg> already has different holes there — remove them
  first.` refuses only an existing row lying on the planned dowel's line that the planned bore would overlap along it by more than `TOUCH`
  without pairing (stretchers' `enters` measure); every other meeting falls to `holeFaults` and §3.4's stagger, as §3.4 intends. *Cost if
  wrong:* wording only (a meeting off the line reads as a `meets-hole` fault sentence instead).
- **AP-SD5 — the Plans key prints the depth from the cut face too (Task 1).** The plan said "every other call site unchanged"; §3.4 names
  `holeSizeText` the ONE home read by the bench line AND the Plans key, so the key also prints `… deep from the end cut` (`entryInWood`).
  *Cost if wrong:* one Plans-key line differs from what the plan said.
- **AP-SD6 — §2's "a project without a dowel joint is byte for byte as before" holds for the checks (pinned by sha)**; a hand-made bore
  of exactly §3.4's entering shape reads, draws and prints differently, as §3.4 already accepts. §2 is corrected to say so. *Cost:*
  wording only.

**Build rulings**
- **AP-R1 (Task 3) — the joint's main fixture uses mitred rail ends with bores entering through the cut face.** Square ends are already
  supported by face contact, so the brief's square-ended fixture could never start red; the mitred one is the real apron case. *Cost:*
  the fixture only.
- **AP-R2 (Task 3) — the "beyond TOUCH" test uses 1/16".** The brief's 1/32" equals `TOUCH`, which is inclusive. *Cost:* none.
- **AP-R3 (Task 3) — a row claimed by a pair of parts that ends with one dowel stays claimed** (fu 461's first-match precedent): a row
  meeting two parts' mouths at once is geometrically degenerate. *Cost if wrong:* a rare false `unsupported`.
- **AP-R4 (Task 4) — the front apron's `across` is tiny** (rise ≈ 0.0146 on the stool): the cant arises only from both tilts together.
  The geometry is verified by the plane-distance test. It is also what makes Refine keep the stool's aprons (`hasCompoundCut`, fu 682).
  *Cost:* wording only.
- **AP-R5 (Task 4) — the end-too-steep refusal is unreachable with any loadable lean**; kept as a guard, tested on a built twisted leg.
  *Cost:* none.
- **AP-R6 (Task 4) — the leg refusals (turned leg, container, mirrored copy) live in `apronPlan`** (it takes the document), through the
  stretchers' `legRefusal` with the apron's mirrored sentence (`apronMirrored`); `apronFrame` takes no document, gains an optional
  `names` parameter, and its result a `legOf` field (additive). *Cost:* none.
- **AP-R7 (Task 4) — the readout prints the dowel diameter as the Holes panel does** (`holeLengthText`, 0.1 mm in metric), not
  `formatLength`. *Cost:* copy only.
- **AP-R8 (Task 5, C2) — an apron row's own `holeFaults` refuse**, in the leg-fault sentence form naming the apron (`<Apron>'s dowel holes
  would <words> — choose a different height, or smaller dowels.`); it closes a latent unrefused fault with existing copy. *Cost:* copy.
- **AP-R9 (Task 5, C3) — skipped:** no cheap fixture where two shifts give different sentences; which sentence wins is fu 696.
- **AP-R10 (Task 5, C5/C6) — Fit again excludes the closure's own aprons from the "taken" check** (`except`, as stretchers' `holderOf`);
  and the per-storage-target grouping of a plan's `legs` is ONE helper, `legsByTarget`, shared with stretchers (their results byte for
  byte). *Cost:* none.
- **AP-R11 (Task 6) — the brief's single-leg rake case does not reproduce.** Front right shares its Shape with Back left, so raking it
  makes the front pair not square and the refusal is correct (as stretchers); pinned as built; the eight-joint clean re-fit is shown with
  both front legs re-raked. *Cost:* the fixture only.
- **AP-R12 (Task 6) — a 1/4" outward offset is tested on unleaned posts; the linked stool at 1/8"** (1/4" on the stool's raked faces is
  out of reach: the face rectangle narrows). *Cost:* none.
- **AP-R13 (Task 6) — the finder's reach is the candidate leg's deepest bore of the dowel diameter.** An apron whose leg rows were all
  removed by hand is not found (no rows, no joint to re-fit) and reads as a plain part. *Cost:* such an apron shows no stale note.
- **AP-R14 (Task 7) — `fitApron` returns null for a part that is not an apron** (no new sentence; the panel offers Fit only on a found
  apron). *Cost:* a silent no-op on a stale id.
- **AP-R15 (Task 8) — `CountField` gains an optional `onErrorChange`**, so a refused Dowels entry disables Add apron (additive); Dowels is
  1 to 8 (`Enter a whole number, 1 to 8`; the plan's call, the spec silent). *Cost:* none.
- **AP-R16 (Task 8) — the stale line is `role="status"` (as the stretcher readout), refusals `role="alert"`.** *Cost:* none.
- **AP-R17 (process) — the round ran on branch `aprons` in the main checkout**, not a worktree (Task 10's dev server runs from it). Two
  record placements were ruled too: the invariants text for inv 38's second exception (Task 3) and the module-map entries for every new
  file (Task 4) land in the records (Task 9), and the `→ units` entry for `apronText.ts` (Task 9), which the brief placed in CLAUDE.md,
  lands in `docs/module-map.md` ("The `→ units` edge, file by file"), where that list lives (CLAUDE.md only points there) — both done in this commit. *Cost:* none.
- **AP-R18 (final fix wave) — Fit refuses two LINKED aprons in one closure that plan different shared values.** Before any write,
  each member's patch is lowered ALONE into its Shape (the write-back's own lowering); two users of one Shape whose `length`,
  `angleCuts` or `holes` differ (1e-9, ids not compared) refuse with `apronLinkedDisagree` (`These linked aprons need different lengths or
  end cuts: <names> — unlink them, then fit again.`); agreeing ones write the Shape once: the later member keeps its FULL patch (a
  position-only patch paired a new position with the old length, and the write-back's `lower` corrects a turned box's corner offset by
  the new extents: re-review), its shared values replaced by the first member's exactly as it sees them (the first lowering resolved for
  it, a mirrored user included). Before it, Fit threw `applyWorldEdits: disagreeing edits to shape`. On raked
  legs a linked front/back pair never agrees (their compound end miters' `across.from` mirrors); on plumb legs it does. The stretchers'
  `refitPlan` had the same gap (it threw in the store, or silently gave one linked rung the other's length) and takes the same check
  with `stretcherLinkedDisagree` (`These linked stretchers need different lengths or ends: <names> — unlink them, then fit again.`).
  *Cost if wrong:* a refusal where planning once per Shape could have succeeded.

**Spec §7's check (Task 9, measured):** on the square stool all four aprons are kept exactly, through `hasCompoundCut` (their tiny
`across`); on a rake-0 stool none is: they are described to the model with their miters (or none) and dowel rows, and nothing keeps
their joint. Not fixed here, per §7: fu 682.

## Copy review (2026-11-02, fu 681)

Reviewed by Claude at the user's request; every string in `apronText.ts`. Reworded (pinned verbatim in `aprons.test.ts`):
- too few: `Fewer or smaller dowels would fit this apron.` → `These dowels don't fit in the apron's width — use fewer or smaller dowels.`
  (it never said what was wrong);
- the tilt bound: the reused `<Leg>'s socket would tilt past 45° — …` → its own `<Leg>'s dowel holes would tilt past 45° — reduce the
  leg's lean.` (an apron has no socket);
- a fault in the APRON's own bores (ruling C2) gets its own sentence, `<Apron>'s dowel holes would <words> — use shallower holes, or
  smaller dowels.`: the leg sentence's "choose a different height" does nothing for it. The leg sentence is unchanged;
- closure: `These linked legs need their shared holes in different places: <parts>.` → `<parts> need the linked legs' shared holes in
  different places.` (the list named aprons, or an apron and a tenoned part, after "linked legs");
- turned apron: `… — add it again.` → `… — delete it and add a new one.` (adding again beside the old one is refused as taken).

Kept as built: the size, not-square, mirrored, end-too-steep, taken, different-holes, ambiguous and linked-disagree refusals; the leg
bore fault; the reused out-of-reach, containers and turned-leg sentences; the link note; the readout and stale line; the section's
labels and buttons; the Dowels field's refusal; the `… deep from the end cut` bench text. The stretchers' own `socket` and `add it again`
wording is theirs and is left alone.
