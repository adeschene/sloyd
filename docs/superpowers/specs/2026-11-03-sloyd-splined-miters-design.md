# Splined miters (fu 276, chunk 1: hidden splines) — design

Status: DRAFT 2026-11-03, awaiting the user's approval. The user chose this round ("Splined/biscuited miters (fu 276)") and asked to
skip the design questions ("Skip the questions, just write the design"), so every decision below is **my call** unless quoted,
with what it costs if wrong (§10). Production `a2871fb1`, schema 38. **No schema change** (§7).

Read first: the apron tenons spec (`2026-11-02-sloyd-apron-tenons-design.md`, "AT") §3.3–§3.4 (the stored `Mortise`, its faults),
the through/haunched tenons spec (`2026-11-03-sloyd-through-haunched-tenons-design.md`, "TH") §4.3 and §7.1 (the step's ONE
exemption, the pattern §4 below copies), and the aprons spec (`2026-11-02-sloyd-aprons-design.md`) §3.4 (`cutEntry`: a bore
entering through an end miter's face, the precedent for §4). Governing invariants: 67 (mortises), 50 (`cutEntry`), 38 and 39 (d)
(the joint), 41 (joinery), 44 and 45 (mirrors, links), 56 (Refine), 64 (Stretch).

## 1. What and why

A miter is a glued end-grain joint with nothing holding it. Sloyd models a miter as two angle cuts that meet, and the design
check treats that honestly: inv 38's "a sloped face is never a contact", pinned by the user's ruling in
`taperChecks.test.ts` ("the top rail of an upright mitered frame, held only by its miters, is reported"). Stand a mitered
frame on its edge, or put a mitered lid on a box or a mitered top on a case, and the check says

> Top rail is not connected to the floor through touching parts.

and there is nothing the user can do about it except change the joint. In the shop the answer is to reinforce the miter: a
spline, biscuits, dowels, a loose tenon or keys. fu 276 has been open for the joint kinds since 2026-10-16.

This round adds the **hidden spline**: a slot cut square into each of the two miter faces, stopped short of the edges, and a
thin piece of wood glued into both. It is the most general of the five reinforcements. A short one is a loose tenon (a
Domino); a long one runs nearly the whole face; it works on a frame miter (across the width) and a case miter (across the
thickness) alike. The slot is the same primitive a dowelled miter and a biscuit need later: **a feature entering through an end
miter's face, square to it.**

**Correction to what I told the user at the start of this session:** I said fu 680 (reusing `cutEntry`'s entering bore) made
dowelled miters "close to free". It doesn't. `cutEntry` recognises only an UNTILTED bore along the part's length. A dowel
crossing a miter must be square to the miter plane, which is tilted by the miter angle in each part's frame, so neither
part's bore is untilted. Dowelled miters need the tilted entry this round builds for mortises, carried over to holes (§9, fu
to be filed).

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) **An entering mortise.** A stored `Mortise` on a part's `length` face at a mitered end, tilted so its axis is square to
  that end's miter, is recognised **by shape** as entering through the miter (`mortiseEntry`, §4). Its run through the waste
  wedge is air. Its mouth is drawn on the miter face, and its depth in wood is measured from there. No stored flag.
- (G2) **The spline joint.** Two entering mortises in two parts, facing each other across the two coinciding miter faces
  with the same section on one axis, are a **spline joint** (`splineJoints`, §5). It holds either part toward the floor (inv 39
  (d), the fourth kind of `partners` entry). The upright frame in §1 checks clean once splined.
- (G3) **Spline the miters.** On the multi-selection panel, beside Box joint / Dovetail the corners, one action finds every
  mitered corner among the selected parts (`miterCorners`, §6.1) and cuts N matching slots in both faces of each, with typed
  or Auto sizes. Every refusal comes before `edit()`. ONE undo entry.
- (G4) **The spline is wood to cut.** The cut list prints a Splines block (count, size, material, `grain across the joint`).
  Each slotted part's line names its slots in shop words, not as a mortise with chopping angles. Weight counts the spline wood.
- (G5) A spline-free project is byte for byte as before in every reader.

**Non-goals** (each to be filed as a follow-up, §9)
- **Through splines** (the slot running out through both edges, the table-saw box spline). They need a second exemption to
  `mortiseFaults`, which inv 67's PROHIBITION forbids widening. That is the user's ruling to make, not mine (§10, Q1).
- **Keyed miters** (kerfs sawn across the assembled corner's outside, keys trimmed flush). The kerf crosses both parts and
  enters from the outside edge, so the geometry is different.
- **Dowelled miters** (fu 680, redefined §1): a tilted `cutEntry`. **Biscuits**: the plate cutter's slot is a circular segment,
  and counting biscuits as hardware needs a link target other than a hole row (schema).
- Generate and Refine authoring a spline (fu 322: any `DESIGN_SCHEMA` change is its own round). Joinery choosing one.
- A spline material other than the first part's, or a spline glue clearance (§6.3).
- Compound miters (`across` set), offset miters (`miterFields` null) and miters that are not at an end of `length`.
- "Spline the miters again" after a resize or an angle edit: the slots keep their stations, and a fault is KEPT and noted (inv 67).

**Anti-goals** (would make this a failure even if it works)
- A spline granted by proximity: two slots that only roughly line up are not a joint (inv 58's rule, verbatim in spirit).
- A slotted part reading as a mortise to the user anywhere: no "mortise … chopping angles" on the cut list, no `M` callout
  calling it a mortise, no Mortise to fit beside it.
- A spline that disappears from the cut list or the weight: it is wood the user must rip and cut.
- Any change to a project with no entering mortise (G5), or to a haunched or through mortise's faults (inv 67 unchanged).

## 3. The stored form: an ordinary `Mortise`

My call (§10, C1): **a slot is a `Mortise`**, with no new field.
- `face: 'length'`, `from`: the mitered end.
- `along: 'width'`, so `long` runs across the width, and `acrossFrom`/`inset` place it across the thickness.
- One slope, square to the miter. For a **frame** miter (`miter.along === 'width'`), `tiltAlong` is set, and the frame's long
  axis tilts with the axis onto the face's diagonal. For a **case** miter (`miter.along === 'thickness'`), `tiltAcross` is
  set, the long axis stays along the width, and the short (kerf) axis tilts onto the diagonal. No `twist`.
- The slope magnitude is the miter's stored `ratio`, so 45° is exactly 1 and passes `withinTiltBound` (inclusive at 1; checked
  2026-11-03). Its sign points the axis into the kept wood.
- `depth` is stored axially from the stored mouth (the end plane), as `cutEntry`'s bores are: the wood depth is `depth − run`
  (§4). This keeps every existing mortise reader's arithmetic and inverse untouched (inv 44's mirrors, inv 45's sharing, `MORTISE_FIELDS`).
- Blind always (`through` absent), no step.

So inv 40 (`MORTISE_FIELDS`), inv 44 (`mirrorMortise`'s flag flips), inv 45 (mortises SHARED, never in a shape-mate's patch), inv
33 (mortise id scope) and load validation all apply unchanged. That is the point of the choice. Equivariance tests use `chiralPart`.

Rule for which slope: the slot's LONG axis lies in the miter face, square to the part's `thickness` axis. On a frame miter that
is the face's diagonal; on a case miter, the width. That puts the kerf across the stock's thin direction in both, as a
spline is cut.

## 4. `mortiseEntry` — the ONE entry rule, and the ONE new exemption

`mortiseEntry(b, m): MortiseEntry | null` in `mortises.ts`, the mortise twin of `cutEntry` (inv 50), recognising from the
stored mortise and cut alone. It is non-null exactly when all of these hold:
1. `m` is blind, has no step and no twist, `face === 'length'`, and exactly one of `tiltAlong` and `tiltAcross` is non-zero;
2. exactly ONE of `b`'s angle cuts has a corner of the main prism on its removed side (counted over cuts of any kind, as
   `cutEntry` counts, so a bevel or chamfer reached beside it disqualifies);
3. that cut is an end miter at `m`'s own end: `kind 'miter'`, `face 'length'`, `from === m.from`, no `across`, `miterFields`
   non-null, and `cut.along` is the dimension `m` tilts toward;
4. `m`'s axis is SQUARE to the cut's plane: parallel to its kept normal, to 1e-9, pointing into the kept wood;
5. every mouth corner, slid along the axis onto the cut plane (`slideToCut`'s move), lies strictly inside the axial interval
   `(0, depth)`, so the wood depth is positive.

It returns `{ cut, n, d, run }`, `run` the axial distance from the stored mouth to the plane, the same for every corner by 4.
The mouth drawn and judged is the four slid corners: a rectangle on the miter face, `long × short`.

**The ONE exemption** (copying TH §7.1's wording, a separate rule from the step's): an entering mortise's MAIN piece is excused
from exactly the entry cut (`entry.cut`) and the stock box's `length` end plane on `m.from`.
- `off-flat`'s two mouth tests judge the slid mouth: inside the cut face's edges (each corner against every OTHER plane and the
  box's in-plane faces), on kept wood.
- `breaks-out` and the feature-box tests judge the prism from the slid mouth to the bottom, the wood run only. Every other
  plane, face, zone, feature and band stands.
- `meets` judges the wood run against every other mortise and bore.

A mortise that is not an entry is judged exactly as today. **inv 67's two PROHIBITIONS are untouched:** the step's exemption is
not widened (an entering mortise has no step, by 1), and no exemption is given to a through mortise or to a second face.

**The new PROHIBITION to write into inv 67**, verbatim in both files: *an entering mortise is excused from its ONE entry cut
and that end's box plane, nowhere else; never let it run out through a stock face, and never recognise one by a stored flag.*

Every mortise reader that draws or measures the mouth asks `mortiseEntry` first: `mortiseLines` (the mouth ring on the cut
plane, as `cutHoleRims`), `mortiseShapes`, the section caps, snap points (inv 16: a marker sits on drawn wood), `mortiseRegion`
and `insideMortise` (the wood run only). A test over every existing mortise fixture pins `mortiseEntry === null` and the faults
byte for byte (G5).

An entering mortise seats NO rect tenon (`seatedInMortise` returns false; my call, C2): it has one meaning, a spline slot.

## 5. `splineJoints` — the ONE recogniser (`splines.ts`, new)

`splineJoints(doc: FlatDocument): SplineJoint[]`, in the world (`worldParts`, so mirrors and assemblies are composed), first
match wins (as `dowelJoints`), each mortise used once. Parts `a < b` are a spline pair through `ma` on `a` and `mb` on `b` when
all of these hold:
1. both are entering mortises (`mortiseEntry` non-null) and fault-free (`mortiseFaults` empty);
2. the two entry planes coincide in the world: kept normals opposite to 1e-9, plane offsets within `TOUCH` (the faces touch);
3. the axes are collinear to 1e-9 (`boreAlongAxis`'s tolerance, reused as its line test) and opposite;
4. same `long` and `short` to 1e-9, and the two slid mouths' world corners coincide within `TOUCH` as a set (long edges
   parallel). Since the sizes match, that also fixes twist and parity.

A SplineJoint `{ a, b, pairs: { ma, mb }[] }` exists with ONE pair or more. One glued spline is a joint, as one seated rect tenon
is (my call, C3; a dowel needs two because one is a pivot, but a spline is flat and resists rotation). The spline's wood is
derived: `long × (woodDepth(ma) + woodDepth(mb)) × short`.

Readers:
- **The checks** (inv 39 (d)): `partners` gains `a ↔ b` per joint, toward the floor only (`groundedWithout`), the fourth kind
  beside round tenons, dowels and rect tenons. Nothing about the spline is a body, so overlap, contact, footprint and tipping
  are unchanged (inv 38). The THIRD exception list in inv 38 gains a fourth: "an entering mortise pair (a spline joint)".
- **The cut list**: a `Splines` block after Hardware, one row per distinct `(material, long, width, short)`, exact (inv 18:
  machined, never rounded). Each row reads `N × <long> × <width> × <short>, <material>, grain across the joint`. Material:
  part `a`'s (C4). The slotted part's own line prints each entering mortise as `spline slot <long> × <short>, <wood depth> deep, square
  to the <end> miter` (`rectTenonText.ts`' `mortiseLine` branches on `mortiseEntry`). The words go to the copy review.
- **Weight** (inv 63): each spline's volume at its material's density, added to the project total and listed with the
  Splines row. A material with no density makes the total partial, named, as today. A slot is hole-like, so the part's own
  weight is unchanged.
- **Plans**: the slots draw as mortise lines with the mouth on the miter (§4). The Plans key names a spline slot, not a
  mortise. Joint callouts get a `Spline` tag (the build may defer the tag to the copy review if the key's layout needs it).
  Splines are not drawn as solids anywhere in v1 (they are hidden by definition; X-ray shows the slot lines).

## 6. Spline the miters

### 6.1 Finding the corners (`miterCorners(flat, ids)`, `splines.ts`)

Among the selected parts (world parts, so a corner across assemblies counts), every unordered pair `(A, B)` with an end miter
each (§4's condition 3 on each, ratios equal to 1e-9) whose kept planes coincide (§5's condition 2) and whose two miter face
rectangles overlap in that plane with positive area. The corner's **shared face** is that overlap. Each end belongs to at most
one corner; a part end matching two others refuses ("<name>'s <end> miter meets two parts").

### 6.2 The fields

`Spline the miters` sits in the multi-selection panel under the corner actions. It is shown when `miterCorners` is non-empty and
says `N mitered corners`. Fields, each Auto or typed, in the document's units (inv 52):
- **Count** (default 1, up to 8): N slots spaced evenly along the shared face's long axis.
- **Kerf** (the slot's `short`): 1/8" (3 mm).
- **Depth**, each side, in wood: Auto = the deepest of `min(T/2, 1/2")` rounded DOWN to 1/16" (1 mm) that leaves at least 1/16"
  (2 mm) of wall to every stock face, `T` the thinner part's thickness.
- **Stop**, from each end of the shared face's long run: Auto = the least that keeps the slot fault-free plus 1/8" (3 mm),
  rounded UP to 1/16" (1 mm). On a frame miter that is at least the depth (the heel and toe wedges are thin there).
- **Across**: centred on the shared face's across axis. Not a field in v1.

The Auto values are closed-form over the slot's corners (every limit is a plane, so it is linear in depth and stop), never a
search over the fault decider, and the planner then confirms each with `mortiseFaults` (inv 67's decider stays the ONE).

### 6.3 The plan (`splinePlan(doc, ids, fields)`, pure)

For each corner it writes one mortise per slot in each part's frame (§3), so that the pair is a spline joint by `splineJoints`.
That is **asserted in the planner** and pinned by test (the stretcher precedent: the planner's output is checked by the
recogniser, never trusted). The rules:
- **Refusals**, every one before `edit()`, one sentence per part (inv 41's style): a non-45-degree pair whose ratios differ; a
  compound or offset miter; a part leaning; any slot fault (named by kind, `mortiseFaults`'s order); an existing mortise or
  bore the slot meets; a dovetail, box joint, round or rect tenon on that end; a curve, profile or band not clear (the
  mortise off-flat path already decides these); exploded (inv 47).
- **Links and copies**: the mortises go to the STORAGE target through `writeBackParts` (keepWorld, inv 46). A Shape's users
  must all want the same shape-local slots or the action refuses, never splitting the link: the box-joint post-condition (inv
  61) reused. A definition copy's slots appear in every copy, which is right: every copy has the same corner.
- An end already carrying entering mortises is refused ("already splined; remove its slots first"), not re-planned (C5).
- ONE undo entry for all corners. On success the panel notes `Splined N corners: M slots each side`.

## 7. Schema: none (the argument, as the CLAUDE.md versioning rule asks)

A bump exists for the refusal gate. Harm test: what does a schema-38 build (`a2871fb1`) do with a document saved by this round?
- The entering mortise is a well-formed `Mortise` (every key known, the tilt within bound), so it loads and is KEPT.
- 38's `mortiseFaults` reports it `off-flat` (its stored mouth is in the waste). Per inv 67 a faulted mortise is kept, noted and
  drawn as faulted. The joint is not recognised, so the frame's rail reads `unsupported` again, and the cut list prints a
  faulted mortise instead of a slot.
- A save at 38 writes the mortise back unchanged, so coming forward again restores everything.

No data is lost or rewritten; the old build shows an honest fault. So **no bump**, and rolling back to `a2871fb1` is free.

## 8. Every other reader

| Reader | Rule |
|---|---|
| Joinery, Repair (inv 41) | already refused for any part with a mortise (`rectJointRefusal`); unchanged |
| Refine (inv 56) | `keptWhole` already includes `hasMortises`: the slotted part and its assembly are kept whole; unchanged |
| Stretch (inv 64) | a spanning part with a mortise already refuses whole; a part wholly on one side moves as a placement; unchanged |
| Mirrors (inv 44) | `mirrorMortise`; recognition is by shape, so a mirrored corner stays a joint (tested on `chiralPart` and a mirrored instance) |
| Links (inv 45) | mortises SHARED; never in a shape-mate's patch |
| Lean | the planner refuses a leaning part; an entering mortise on a part leaned later is judged by the decider as any mortise |
| Level the ends, Fit the apron again, Mortise to fit | never offered on an entering mortise (Mortise to fit lists only rect tenons) |
| Mortises section | lists an entering mortise as `Spline slot` with its fields read-only bar Remove (C6). Typing a station would move it off its partner |
| Section (inv 51) | caps subtract the wood run only |
| Hardware, labels, nesting | unchanged; splines are not hardware. Buying (`purchase.ts`) adds each spline as a piece of its material (the glue-up and nesting paths take it as any part) |
| Generate | never authors one; its schema is byte-identical (fu 322) |

## 9. Follow-ups to file with this round

Through splines (Q1's answer decides this). Keyed miters. Dowelled miters: a tilted entering bore, the `cutEntry` twin (fu 680
redefined). Biscuits (the lens slot; hardware linked to a slot). A chosen spline material and a glue clearance. Spline the miters
again. Across offset as a field (a case spline nearer the heel). Splines drawn as solids in X-ray. Generate authoring splines.

## 10. What it costs if wrong (my biggest calls), and the one question that is the user's

- **C1, a slot is a `Mortise` (no new field).** The win: no schema bump, and every mortise invariant is reused. The cost: every
  mortise reader must branch on `mortiseEntry` for words and the mouth, and a missed branch shows a spline slot as a faulted or
  oddly-worded mortise. Mitigation: a test over every reader on an entering fixture. If wrong, a `slots` feature is a schema 39
  round later; nothing stored now would need migrating except recognised mortises, which a v39 step could convert.
- **C2, an entering mortise seats no rect tenon.** Cheap to lift later.
- **C3, one spline is a joint.** Same as one rect tenon. If the user wants two, it is a constant.
- **C4, the spline's material is part `a`'s.** Plywood splines are common; a field is a follow-up.
- **C5, no re-plan over existing slots.** Remove and re-run. A re-plan is a follow-up.
- **C6, slot fields read-only.** Editing one side breaks the pair silently. Remove and re-run is the honest path.
- **Stopped only.** A through spline is the commonest box spline cut on a table saw.
  **Q1 (the user's):** may an entering mortise also run out through the TWO stock faces its long axis meets (a through spline,
  visible at both edges)? That is a second exemption to `mortiseFaults`. Inv 67's PROHIBITION ("do not widen the exemption to a
  second face or to the main piece") was written for the haunch step, but its words cover this. If yes, it is chunk 2, with
  the spline drawn as visible wood at the edges.

## 11. Verification

- Unit (TDD): `mortiseEntry` (each of its five conditions mutated), faults with and without the exemption, identity over every
  mortise fixture; `splineJoints` (each condition mutated, mirrored, across assemblies); `miterCorners`; `splinePlan` (the
  recogniser's assertion, each refusal before `edit()`, the link post-condition); the upright frame of `taperChecks.test.ts`
  splined checks clean while unsplined still reports (both pinned); a mitered box with a mitered lid; cut list, weight, Buying identity.
- Browser (the user's Chrome on the dev server, `localhost:5199`): a picture frame and a mitered box splined in one action; the
  slot lines on the miter faces in the viewport, X-ray and section; the Plans sheet; the cut list's Splines block; one undo.
  The by-eye list goes to the user.
- `npm run build` (the typecheck gate), the full suite, perf guards quiet.
