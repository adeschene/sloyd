# Sloyd: the design checks read curves, and Generate and Refine author them

**Date:** 2026-10-31 · **Status:** APPROVED 2026-10-31 (builder-checked; §B wins over §1–§10; the user accepted every call, "go with your calls"). **DEPLOYED** 2026-10-31 (`63354e04`, `index-u1WGoxcq.js`); Amended (build) A1–A17 approved. Live check: `docs/browser-verification-ai-curves.md`.
**Builds on:** the curves spec (`2026-10-15-sloyd-curves-design.md`: the stored `CurveCut`, its canonical forms, `curveFaults`,
inv 53), the AI-profiles/bands spec (`2026-10-23-sloyd-ai-profiles-bands-design.md`: the pattern this copies, which is world
words in the design form, one converter module, an exact-entry map for Refine, and faults kept and fed back; its R2 `angles`
item and R6 rules), the AI-holes spec, the refine-features spec (Refine carries what it cannot author, inv 56) and the AI-angles
and AI-tapers specs (the design checks read angled parts on their real bodies, fu 302/303, inv 38). Every rule there still
holds unless this document says otherwise.
**No document schema change** (schema 33; rollback costs nothing). Chunk 2 changes `DESIGN_SCHEMA` and `SYSTEM_PROMPT`, so it
needs one live grammar compile before it ships (fu 322).

**Origin:** follow-up 363, the last open part of `docs/feature-gaps.md`' Curves row. Joinery and Repair already accept curved
parts (joinery-features chunk 2), and Refine carries curves (refine-features). Two parts are still open:
- **The design checks (overlap, held, tip, contact) read a curved part as its full box.** An arched apron "holds" a part
  resting in the arch's air, and a part sitting in a cut-out reads as overlapping wood that is not there.
- **Claude never writes a curve.** "Arch the aprons" or "round the top's corners" does nothing in Refine, and Generate never
  makes a curved part.

**The user's direction (2026-10-31):** they picked fu 363 as the next round and said "skip the questions, write the spec".
Every decision below that is not inherited is marked **(my call)**. §11 collects the ones that most change what gets built.

## 1. Goal, non-goals, anti-goals

**Goal:**
1. **The checks see curves** (chunk 1). A curved part is measured on its real bodies, as an angled part is: overlap between
   real bodies, weight from real bodies, and contact only where the wood is flat and really there.
2. **Generate and Refine author curves** (chunk 2): arches (half-round notches included), bows and rounded corners, in world
   words. An untouched curve comes back stored **exactly** as it was.

**Non-goals:**
- **Curves the presets cannot name stay carried** (my call). A curve `deriveCurveKind` does not recognise (one imported from a
  file, or a hand-built outline), and a bow whose stored span is not its edge's full length (left by a resize, §2.2), have no
  world form. A part holding any of them keeps ALL its curves carried, as today. This is the two-side-run rule (AI-profiles
  §4.2).
- **A part that ALREADY had curves keeps its profiles and bands carried** (my call; amended by B1 below). The rule follows what
  the model was shown, so nothing is lost silently. Showing them on a curved part means stations along an arched side in world
  words, which is a round of its own (new follow-up).
- **Splines and free curves** (fu 364) and stopped curved cuts are unchanged.
- **A curved part with profiles or bands takes no turn in linking** (amended by B4 below; new follow-up).
- **Joinery is unchanged.** It already refuses a joint a curve runs into (inv 41) and measures blockers on `worldSolids`, not
  on the checks below.

**Anti-goals (a failure even if the tests pass):**
- **A curve-free document's checks change at all.** Every result is byte for byte as before (the `realBodied` gate).
- **The checks over-claim wood.** A curved face, or air an arch left, is never a contact.
- **An untouched curve comes back different** (its side, ends, `from`s, rise or radius), or one is **lost without saying so**.
- **A grammar refusal in production**: a schema ships without a successful live compile.
- **Repair rounds wasted on unfixable faults**: a fault on a carried curve is fed to the model, which cannot see it (AI-bands
  Final review I1).
- **The checks get slow**: Generate's repair loop runs `checkDesign` on every attempt (§3.4).

## 2. Chunk 1: the checks read curved bodies

`designCheck.ts` only. No schema, prompt or UI change. Callers are Generate's and Refine's repair loops, Add joinery's
"introduced" faults and Repair (`run.ts`); nothing in the panels calls `checkDesign`.

### 2.1 A curved part is `realBodied`

`realBodied(b)` gains `|| b.curves.length > 0`. Every curve, faulted or not, is built (`boardBodies`, inv 48: "drawn as it
actually cuts"), so no `builtCurves` filter is needed (the builder confirms against `boardBodies`; if a faulted curve builds
nothing, filter exactly as `builtTenons` does). That one change routes a curved part through the paths that already exist:
- **Overlap:** a pair with a curved part is measured between real bodies (`bodyOverlap` on `worldBodyFaces`), gated on the
  pocket-cell boxes meeting (unchanged).
- **Weight / the tip check's centre of mass:** `partMass` sums the real bodies. A curve's waste no longer counts as wood.
- **Contact, grounding's `connected`, the floor test (`stands`) and the tip footprint** read `contactSolids` → `contactRegions`,
  which gains the curve step (§2.2). (The floor test does not read it today; B3 widens it.)

A leaning curved part already reads its leaned bodies and level faces. That path is unchanged and gets one test (§9).

### 2.2 `contactRegions`' curve step (my call: the waste's bounding box)

After the angle-cut step and before the dovetail step: for each curve, take the **bounding rectangle of its waste in stored
(u, v), over the TRUE arcs** (an arc's extreme points where it bows outward, not only its chord ends). Extend it through the
whole `through` dimension, clipped to the part, and split it out of every region with the box-minus-box split that
`splitRegion` does for an angle cut's touched box. (Factor the generic box subtraction out of `splitRegion` if it is
angle-specific, or write a sibling. The builder decides.)

Why the bounding box: contact regions are boxes and must never over-claim (inv 38). Every curved face is excluded, and so is all
the air. The flat wood inside the box that the box gives up is a little contact area lost. In return the step is exact where it
matters:
- an apron arched on its lower edge keeps its two flat feet beside the arch, which are the only true contacts there;
- a plinth with a bracket-foot cut-out stands on its feet;
- a top with rounded corners loses an r × r square of each broad face at each corner, where nothing rests anyway;
- a bow-front edge loses its whole edge face (a bowed face is flat only at its crown), and its broad faces lose a strip `rise`
  deep along it.

The known cost is a top resting on something across its bow's strip. It reads less coverage, never more. Record it as a
follow-up. An exact cover (rectangles inscribed in the kept wood) is that follow-up's remedy, not this round's.

### 2.3 What changes for a user

Only faults on curved projects, in the AI flows: a part resting in an arch's air now `hangs`, a part sitting in a cut-out no
longer `overlap`s, and the tip check weighs the real wood. Refine's `preexisting` set still keeps a fault the original already
had from being blamed on the model.

### 2.4 Speed

A curved part's bodies are convex pieces. An arch's kept wood splits into roughly one piece per chord, up to
`CURVE_SEGMENTS_MAX` (24). Overlap between two curved parts whose boxes meet clips piece × piece. **Measure first:** time
`checkDesign` on a fixture (a hall table: four legs, four aprons arched on their lower edges, a top with four rounded corners,
and two arched aprons whose boxes meet at a leg) before and after. Add a perf guard in the house style (the MINIMUM of 9 runs,
inv 50) at a bound set from the measurement. If the after time is unacceptable, stop and come back with the numbers. The
remedy (a bounding-box prefilter per piece pair, or caching `worldBodyFaces` per board in `checkDesign`) is a hypothesis to
measure, not a plan.

## 3. Chunk 2: the design form

### 3.1 Curves join the `angles` item (my call: no new shape)

Inv 48 says "a new design-form feature joins an existing item shape where it can — each new SHAPE costs grammar (fu 322)". The
`angles` item `{ kind, dirs, toward, values }` fits curves exactly, so `kind`'s enum gains three values, **`arch`, `bow`,
`corner`**, and nothing else in the schema changes. The array keeps its name `angles` (my call: a rename buys only clarity,
which the prompt supplies, and would make the angle round's live re-checks stale; §11 Q2).

| `kind` | `dirs` (count) | `toward` | `values` (count) |
|---|---|---|---|
| `arch` | `[edge, through]` (2): the side face the arch is cut into, then the axis it cuts clean through (sign ignored) | ignored; written as `dirs[0]` | `[start, end, rise]` (3) |
| `bow` | `[edge, through]` (2), as an arch | ignored; written as `dirs[0]` | `[rise]` (1) |
| `corner` | `[face, face]` (2): the two faces that meet at the rounded corner; it cuts through the third axis | ignored; written as `dirs[0]` | `[radius]` (1) |

- **Arch:** the span runs along the third world axis (neither `dirs` axis). `start` and `end` are measured from the part's own
  `at` along that axis (the hole `offset` / profile station rule), `rise` is how far the arch reaches into the part, and a
  half-round notch is `rise = (end − start) / 2`. Example: a 30 × 5 × ¾ apron along x, standing on edge (height along y,
  thickness along z), arched on its lower edge 3" in from each end with a 1½" rise, is
  `{ kind: "arch", dirs: ["-y", "+z"], toward: "-y", values: [3, 27, 1.5] }`.
- **Bow:** the whole edge `edge` along the third axis: its middle stays, and its ends come in by `rise` (a bow front).
- **Corner:** a quarter circle of `radius` tangent to both faces.
- **The through axis is written with a `+`** in Refine's writer (an echo is stable). The converter ignores its sign.

### 3.2 Parse

`parseDesign` already splits `angles` by `kind` into TS-only arrays (AI-profiles R2, R6.4). It gains `GeneratedPart.curves?:
WorldCurve[]` (`WorldCurve = { kind: 'arch' | 'bow' | 'corner'; dirs: Dir[]; values: number[] }`). **A wrong count for its
kind** is recorded in `angleFaults` and rejects the part, as R6.4 does, with reason `'curve'` (a new `RejectedPart` reason, fed
back like `'profile'`). `toWireDesign` writes curves after the angle kinds, in `worldCurves`' canonical order (§4.3), so an echo
round-trips exactly.

### 3.3 The grammar budget (fu 322)

Three enum values on an existing shape cost little (fu 322: "a new part field or enum costs once"). It still needs one paid
probe (`max_tokens` 16) of the FINAL Refine form with 2 custom materials and 1 custom band type (the AI-profiles probe's base),
plus one at the upper bound (6 custom materials, 4 custom band types). This is the plan's first task. **If either is refused,
the chunk stops and comes back to the user** (no fallback is specced: the form is already the smallest that carries the
feature). The compiled form, its size and the request ids go in fu 322 and this spec's Amended block, and
`src/document/fixtures/design-schema-builtin.json` is re-captured.

## 4. Conversion: `curveWorld.ts`

A new module beside `profileWorld.ts`, the ONE place curves cross between design and stored form (inv 53 gains it).
Directions go through `dirToLocal`/`localToDir` and positions through the axisFrame helpers (inv 44). Model-facing text only
(no `→ units`, inv 52's imperial-on-purpose list).

### 4.1 Design → stored: `curvesFor(board, entries, exact?, known?)`

- **Arch:** `edge` → the stored in-face dimension and side (`side`); the `through` axis → the stored `through` dimension; the
  third axis → `along`. `start`/`end` become a stored `start` measured from the **nearer** end of `along` (ties `min`, the
  profiles B1 rule) and a `span`, written through `archCurve` (which already holds a notch's rise to half the stored chord).
- **Bow:** written through `bowCurve` with `span = board[along]` (the edge's current length).
- **Corner:** the two faces → `uFrom`/`vFrom` (their stored sides) and `through` (the third dimension), through `cornerCurve`.
- **Numbers** snap to the hole grid (1/64in or a whole mm, nearer; `holeSnap`), except a value in the exact set. The `known`
  rule is profiles' (an exact distance is never decimal-rounded, and a computed distance within 1e-9 of a known one takes it),
  so a turn and its turn back cannot drift.
- **Shape faults reject the part** (reason `'curve'`, fed back with the part named). They are EXACTLY the loader's drop rules
  (`validateCurveCut`: non-finite numbers, `rise ≤ 0`, `rise` over half the chord, `radius ≤ 0`, a zero chord), so every stored
  curve survives an echo, plus the design-form rules: `edge` and `through` on one axis; a corner's two faces on one axis; an
  arch with `end ≤ start`. The text names what to fix, e.g. `has an arch whose rise 4 is more than half its span 6`.
- **Strict faults keep the curve.** `curveFaults` (`runs-off`, `cuts-through`) on the converted part becomes a design violation
  `'curve-fault'`, fed back. One that survives the loop is kept and listed (inv 53's "a later fault is KEPT"; the holes
  precedent). A new `curveDesignFaults(flat, display)` beside `profileDesignFaults` reports them. It **skips a part whose
  curves are carried** (anti-goal: unfixable rounds). `run.ts` adds it to both fault lists (the attempt check and
  `preexisting`), and `collapseViolations` keys it by message, as `'hole-fault'` and `'band-fault'` are.
- One canonical order: `CURVE_FIELDS` (inv 40), because `sameShared` compares in order.

### 4.2 Stored → design: `worldCurves(b)`

Each stored curve → its world form, sorted canonically (kind, then dirs, then values). It returns **null** when any curve has
none: `deriveCurveKind` is null, or a bow's stored span is not exactly `board[along]`. That null is the ONE predicate for
"this part's curves are carried" (`curvesCarried`, featureCarry.ts, beside `carriesProfiles`).

### 4.3 Exactness for Refine

- `designValues` adds every curve number, and the exact set keeps them unsnapped.
- **The exact-entry map** (as `originalProfiles`): `PartCarry.originalCurves`. A returned curve whose world form on the NEW part
  equals an original's world form, either on the new part or on the original part (AI-profiles Ruling 10), is restored as
  stored, with its id and its stored `uFrom`/`vFrom`. So an untouched arch on a part that only moved comes back exactly, and an
  echoed arch on a resized part stays measured from its stored end (the Properties resize behaviour: an arch 3" from the left
  end stays 3" from it). The original's order is kept when every entry is restored (holes M3). Only the swaps' frame rule
  differs: a part that did not keep its frame (`keptFrame`) skips them.
- **A bow follows a resize:** its world form has no span, so an echoed bow on a lengthened part is re-derived at the new
  length, as a full-length profile run's THROUGH ends are.

## 5. Refine

### 5.1 Authored, not carried
- `carryOf`: `curves` is carried only when `curvesCarried(b)`, else `[]`. A new `originalCurves` holds every stored curve for
  the exact-entry map.
- `carriedKinds`: `curves` only when carried. Profiles and bands stay carried on ANY part with curves (non-goal), so
  `carriesProfiles` and the band rule (`b.curves.length > 0`) are unchanged. The note, `featureTurned` and `carriedSummary` read
  `carriedKinds` and follow it.
- **`convertPart`:** curves come from the model's world words unless carried (then the carried ones stand and the model's are
  ignored silently, R6.3). Profiles and bands follow B1 and B10: carried only when the ORIGINAL had curves (the model's then ignored),
  otherwise authored.
- **The frame rule (inv 56) narrows again.** `keptFrame` keeps the original's frame unconditionally when the part carries
  curves, carried profiles **or carried bands**. The last clause is new, and is needed now that a curved part's bands can be
  carried while its curves are not. A part whose frame features are only holes, authored curves, and authored profiles and
  bands follows the rank + thickness rule and is otherwise `orient`ed, its curves converted from world words. **The
  PROHIBITION is rewritten** in full in `docs/invariants.md` and condensed in CLAUDE.md: "do not `orient` a part with carried
  curves, carried profiles or carried bands, nor a part whose only frame features are holes, authored curves and/or authored
  profiles and bands whose returned box keeps … (the rest as today)".
- **The change list** (`diffDesigns`) gains curve lines per part, in shop words, matched on raw directions, with lengths in the
  document's units:
  `Apron: arch added on the bottom edge (24" span, 1-1/2" rise)`; `Apron: arch on the bottom edge removed`;
  `Apron: arch on the bottom edge now 2" rise`; `Apron: arch on the bottom edge now from 4" to 26"`;
  `Top: 2" rounded corner added at the front left`; `Top: front left corner now 3" radius`;
  `Rail: bow added on the front edge (3/4" rise)`. A notch reads `half-round notch`. `ChangeKind` gains `'curves'`. Every
  displayed difference gets a line (AI-profiles Ruling 11). An unchanged stored arch on a resized part prints no line (Ruling 14).
- `KEEP_LINE` adds "curves".
- A pre-existing `'curve-fault'` is in `preexisting`, keyed with the curve, as holes' are.

### 5.2 What the model sees

A part's design shows its curves when they are authored (`worldCurves` non-null). A carried part shows none, and the note keeps
naming it as carrying curves Sloyd keeps (unchanged wording).

## 6. The prompt (my call: defaults)

`SYSTEM_PROMPT` describes the three kinds in the `angles` item, with the §3.1 table's meaning and one worked example each, and
plain defaults:
- **Curves only when the request asks for them** (arched aprons, rounded corners, a bow front, bracket feet, a cut-out base),
  **or the named style plainly has them**. Otherwise none.
- **Keep curves off where parts join.** An arch on an apron starts and ends at least 2in from each end, so the tenon or joint
  there stays in straight wood. Never curve an edge or corner another part rests on or meets. Joinery refuses a joint a curve
  runs into, and the checks no longer count a curved face as support.
- **Keep edging and profiles off curved edges** (B1: on a part you curve they are authored and judged).
- **When you change a part's size, re-place its arches.** An echoed arch keeps its distance from its end. A bow always runs
  the whole edge.

`estimate.ts`' chars-per-token figure stays (AI-profiles: a re-measure needs a paid run).

## 7. Generate

The same converter. A generated curved project goes straight to Add joinery and Repair, which already accept curves and, after
chunk 1, measure them.

## 8. Invariants and records

- **Inv 38:** a part with curves is `realBodied`; its contacts lose each curve's waste bounding box through its whole depth
  (§2.2). Full text in `docs/invariants.md`, condensed in CLAUDE.md.
- **Inv 48:** the design schema's clause gains "curves (`arch`, `bow`, `corner`) are kinds of the `angles` item".
- **Inv 53:** "Generate and Refine AUTHOR curves through `curveWorld.ts`, the ONE converter (untouched curves return EXACTLY;
  a strict fault is KEPT and fed back); a part with a curve no world form expresses keeps every curve carried; a part that
  already had curves keeps its profiles and bands carried, decided once on the ORIGINAL (`carriedFeatures`, B1, B10)."
- **Inv 56:** the PROHIBITION rewritten per §5.1, verbatim in both files.
- `docs/module-map.md` gains `curveWorld.ts` and `curveDesignFaults.ts`. CLAUDE.md's "Where things live" curves row gains
  `curveWorld.ts`. `docs/versioning.md` is unchanged.
- **Follow-ups:** 363 closes. New ones: an exact contact cover for curved parts (§2.2); profiles and bands authored on curved
  parts; curved parts in `turnCandidates`; carried non-preset curves. 322 records the compiled form.

## 9. Testing

**Chunk 1** (mutate each test, CLAUDE.md):
- **Byte for byte:** every existing `designCheck` test passes unedited, and a curve-free fixture's full violation list is
  pinned against HEAD's.
- **Overlap:** a block sitting inside an apron's arch waste, touching no wood, gives no `overlap` (it does today; mutate
  `realBodied` back and the test fails). The same block pushed into the arched wood still overlaps.
- **Contact:** a block resting on the arch's crown is not held by the apron (it `hangs`). A rail resting on the flat foot
  beside the arch is held. A plinth with a bracket-foot cut-out stands on its feet and its middle is not floor. A top's rounded
  corner square is not a contact. The bound in each test comes from the fixture's geometry, never from the code under test
  (inv 23).
- **Weight:** `partMass` of an arched apron equals box minus the arch's segment area × thickness (closed form), within the
  chord tolerance's bound. Its centre of mass shifts the way the closed form says.
- **A leaning curved part** checks on its leaned bodies (one test).
- **Perf guard** per §2.4.

**Chunk 2:**
- **Round trips, every posture × all four turns**, on `chiralPart`: arch (along u and along v, through each dimension), notch,
  bow, corner at all four corners. Design → stored → design is exact. Mutate every shape fault, and every count rule.
- **Carried:** a non-preset curve, or a bow whose span is not its edge length, makes `worldCurves` null. Such a part keeps
  every curve carried, keeps its frame, and ignores returned curves. Its faults never reach the repair loop (mutate the skip).
- **Strict faults:** an arch that runs off keeps the curve and raises `'curve-fault'`. Mutate it to reject, and the test fails.
- **Refine exactness:** an untouched arch measured from its max end comes back with its stored fields and id. So does an echo on
  a resized part (stays measured from its end). A bow on a lengthened part follows the length. Mutate the exact-entry map
  away, and the tests fail.
- **Frame rule:** an arched-only part turned in plan is oriented like its plain twin. An arched part with carried bands keeps
  its frame (mutate the new `carry.bands` clause).
- **Profiles and bands on a curved part:** per B1 and B10 (carried only when the original had curves; authored, judged and
  change-listed on a part the model curves).
- **Change list** lines per §5.1.
- **Schema and prompt pins** updated; the `$defs` form pinned; the fixture re-captured.
- **Live, paid** (≤ 10 per feature, the user's ruling 2026-10-22), on the dev server with stored-curve readouts: the compile
  probes (2); Generate "a hall table with arched aprons"; Generate "a coffee table with rounded corners"; Refine "round the
  top's corners to 2 inches" on a plain table; Refine "make it 4 inches longer" on an arched project (arches exact or
  re-placed, never lost); Refine "add a bracket-foot cut-out to the base" on a case. The angle features' output is
  re-checked by one Generate "a Shaker side table" (tapers and chamfers unchanged), because the enum grew.

## 10. Chunks (my call)

1. **The checks read curved bodies** (§2). No schema or grammar change, no paid run; deployed WITH chunk 2 (B7). It goes first so that the
   curves Claude writes in chunk 2 are judged on their real wood from the first attempt.
2. **Authoring** (§3–§7). Its compile gates the one deploy.

If chunk 2's form never compiles, chunk 2 stops and comes back to the user. Chunk 1 stands on its own.

## B. Builder check (2026-10-31): my calls, which win over §1–§10

A fresh reviewer read this spec against the code. Each item below is my call, made from its report.

**B1. Profiles and bands follow what the model was SHOWN, decided on the ORIGINAL part (replaces §1's and §5.1's "a part with
ANY curves" rule).** The text above would have lost edging silently: "round the top's corners" on an edged top gives an empty
carry. So:
- **The original had curves** (Refine): its profiles and bands are carried, as today (`carryOf` unchanged on this point). They
  stay carried even if the model removes every curve, because the model never saw them. The frame is kept (B2).
- **The original had no curves, or there is no original** (Generate, a new part): profiles and bands are shown and AUTHORED,
  including on a part the model curves in this response. The stored deciders already read curves (`profileFaults` and
  `bandFaults` judge against `b.curves`), so they judge the result.
- **Rewire the generated.ts predicates:** `carriesCurves(p)` and `profilesCarried(p)` read `p.carry.curves`, which §5.1 empties
  for authored curves. They must key on the ORIGINAL's curves (a new `PartCarry.hadCurves: boolean`, or `originalCurves.length
  > 0`), not on the carried list. `bandDesignFaults`' and `profileDesignFaults`' skips change from "has curves" to "carried"
  (the original had curves), so a band on a part the model just arched is judged and fed back. `carryText.faultKeys` follows
  the same predicate.
- §6's prompt line "a part with curves takes no profiles or edging" becomes advice: "keep edging and profiles off curved
  edges".

**B2. `keptFrame`:** the original's frame is kept unconditionally when the part carries curves, carried profiles or carried
bands. Carried bands now means the ORIGINAL had curves and bands (B1), so `carry.bands` is non-empty exactly then, and the §5.1
clause reads it. Tests: an arched part with carried bands keeps its frame; an arched-only part follows the rank rule.

**B3. The floor test (corrects §2.1).** `stands` is built today only when a part has a tenon; every other part is on the floor
when its box is (`min[1] <= TOUCH`). It is widened: built when any part has a tenon OR a curve, and a curved part stands only
where its `contactRegions` reach the floor. A curve-free, tenon-free document still builds no `stands` (byte for byte). So a bow
or a full-length arch on a bottom edge is not on the floor, a plinth with a bracket-foot cut-out stands on its feet, and
`tipsMessage` never meets a "grounded" part with no footprint.

**B4. Linking (replaces §1's non-goal).**
- `alignedTo` re-keys CURVE ids too, as it does for angle cuts, holes and profiles. Without it two arched aprons never link
  (`sameShared` compares ids). Test: two equal arched aprons link; mutate the re-key and they don't.
- `turnCandidates` re-stores AUTHORED curves under each candidate turn through `worldCurves`/`curvesFor` (with the exact set and
  `known`, so a turn cannot move an arch), as it does profiles. A part with carried curves, or with curves AND profiles or
  bands, still takes no turn. Linked aprons at different turns then stay linked once arched.
  *Amended 2026-12-10 (fu 634, the user's pick):* a part with curves AND profiles or bands turns too. Each feature is re-stored on
  its own world form; the turned part was measured to build the same wood (volume to 1e-9), the same drawn edges and the same
  solid-edging strips, on every posture, with the profile and edging on a straight edge and on the arched one. Carried curves still
  take no turn.

**B5. A leaning curved part (corrects §2.1's "unchanged").** `checkedLevelFaces` and `levelFaces` (`leanContacts.ts`) skip a
body face tagged `curve` (`BodyFace.curve`), so a level arc chord is never a contact. A curve-free leaning part is byte for
byte as before. Test: a leaning leg with a rounded foot corner whose arc chord comes out level is not resting on that chord.

**B6. The bow on a resized part (corrects §4.3).** The "equal on the ORIGINAL part" match does not apply to bows. A bow is
matched only on the new part, so an echoed bow follows the new length, as stated.

**B7. One deploy, not two (replaces §10's "ships alone" for chunk 1).** Until chunk 2, every curve is carried and invisible to
the model. A `hangs` or `overlap` caused by an arch it cannot see would cost repair rounds it cannot win. Both chunks are built
and reviewed in order (checks first), and they deploy together. Faults from a carried NON-PRESET curve remain possible after
chunk 2. That is rare: such a curve comes only from an imported file, and its part's carried note already names it. Recorded
as a follow-up.

**B8. Contact for non-preset curves:** `splitRegion`'s trim is exact for a waste that reaches the edge (all three presets). For
an inner cut-out it under-counts contact, which is safe. No new box subtraction is needed.

**B9. Existing tests that change:** `refine.test.ts`, `run.test.ts` and `repair.test.ts` use the `ARCH` fixture, and their
expectations shift where the carry changes (§5.1, B1) or a check now reads the arch. The plan re-pins each with its reason
stated in the commit. "Every existing test passes unedited" holds for `designCheck`'s tests only.

**B10. Where B1's "carried" is read (every caller of today's rule).** B1 decides on the ORIGINAL, but some readers see only the
result board, which keeps no record of it. So the decision is made ONCE in Refine and passed down. `carriesProfiles` splits
into `twoSideRun(b)` (a stored-board test, unchanged meaning) and the carried decision below. Generate passes an empty set.
- **`carriedFeatures(original)`** (featureCarry.ts, the ONE decider): it returns the flat names whose profiles are carried
  (the original had curves or a two-side run) and whose bands are carried (the original had curves). `run.ts` computes it
  once per Refine and passes it to:
  - `profileDesignFaults(flat, display, carried)` (today `carriesProfiles(b)`, line 48);
  - `bandDesignFaults(flat, display, carried)` (today `b.curves.length > 0`, line 28);
  - `carryText.faultKeys` (lines 79, 81);
  - `diffDesigns`' profile and band lines (today `carriesProfiles(b)`, designDiff.ts:186). This prevents a newly arched part's
    authored profile changes being dropped from the change list.
- **Readers that see the original, and so need no set:** `carryOf` (featureCarry.ts:57, 59) and Refine's writer
  (`refineDesign.ts:54, 56`, which shows `[]` for a curved original's bands and profiles) read the original's own
  `b.curves.length > 0`. That is B1's predicate as written. `convertPart`'s `carriesCurves`/`profilesCarried` read
  `PartCarry.hadCurves` (B1).
- **`turnCandidates` (roleLinks.ts:44)** sees only the result. It takes no turn for a part with cuts, a two-side run, `keepsExactly`,
  carried curves (a `worldCurves` null), or curves together with any profile or band (B4). An arched-only part turns.
  (Amended 2026-12-10, fu 634: curves with profiles or bands turn too; see B4.)
- **Unchanged:** `featuredKinds`, `hasFrameFeatures`, the joinery/box-joint/dovetail/stretch refusals (`boxJoints.ts:201`,
  `dovetails.ts:289`, `stretchPart.ts:140`, `featureZones.ts:23`) and `profiles.ts:698` all read whether the board HAS curves,
  which is a fact of the board and not a carry question.
- Tests: each set reader is pinned with a part the model just arched while it keeps an authored band and profile (judged,
  fed back, change-listed). Mutate it to read `b.curves.length > 0` and the tests fail.

**B11. Turn test (for B4).** Two linked aprons at turns 0 and 180 stay linked once both are arched. Mutate the curve re-store in
`turnCandidates` and they split.

## 11. Questions for the user

1. **Contacts on a curved part (§2.2):** the waste's bounding box is conservative (a little flat wood near a curve is not
   counted as support) but simple and never over-claims. Accept it, with an exact cover as a follow-up?
2. **The `angles` item (§3.1):** curves join it as three new kinds, and the array keeps the name `angles`, so the model reads
   "angles" holding arches (the prompt explains). Rename it (e.g. `shapes`) at the cost of re-checking the angle features
   live, or keep it?
3. **Profiles and bands on curved parts (B1):** they follow what the model was shown. A part that already had curves keeps
   them carried, and a part the model curves keeps them authored. Showing them on an already-curved part is a later round.
   Acceptable?
4. **Generate's default (§6):** curves only when asked or when the named style plainly has them?
5. **Chunks (B7):** built checks-first, deployed together?

## Amended (build)

**APPROVED by the user 2026-10-31 (A1–A17 and the compile entry).** A1 is Task 3's; A2–A16 are the controller's rulings made during the build (the SDD
ledger's `Ruling:` lines, in order). Each: what was decided — why — the cost if it is wrong.

- **A1 (B5's scope; the plan's ruling, Task 3).** Only `checkedLevelFaces` (local to the checks) skips a face tagged `curve`;
  `levelFaces` is unchanged, because Bore leg sockets also finds legs through it (`legsUnder`, `staleSocketOf`) and this round
  does not own that feature. To make the tag reachable, `worldBodyFaces` now carries a body face's `curve` tag (no other tag;
  a curve-free part's faces are exactly as before). The tag marks every cap a curve's clip makes, an arc chord or a line of a
  waste outline lying inside the face, so the skip is conservative for a non-preset waste's straight edge. *(Amended, fu 633,
  2026-12-09: `levelFaces` itself now skips a `curve`-tagged face, so Bore leg sockets (`legsUnder`, `staleSocketOf`), Level the
  ends (`levelForLean`, `levelledOnFloor`) and the leg follow's top height never take an arc chord for a level face either; a
  levelled leg with a rounded corner is still found by its flat cut. `checkedLevelFaces` keeps its own skip for its
  tenon-trimmed bodies.)*
- **A2 (Task 1; B9).** One existing test was re-pinned early: `run.test.ts` "sends a turned featured part back" lengthened its
  Side from 20" to 30". — The shared test arch (3" to 27") ran off the 20" part, leaving a single 3" foot; once the checks weighed the
  real wood the part tipped, so the repair loop ran 4 calls instead of 2 — the behaviour §2.3 describes, not a regression. The test's
  subject (a turned featured part) is unchanged; the reason is in the commit. — Cost if wrong: none.
- **A3 (Task 1; §2.2).** The waste-bounding-box contact rule has a known over-claim, kept: the region above an arch's waste box
  starts at the crown's height, so a part flush with that plane under the arch counts as touching the arched part across the box's
  face, when it really meets only the crown line. — It is inherent to a box rule (angle cuts have the same plane at a chamfer's depth)
  and no realistic furniture design meets it; the exact cover is follow-up 630. — Cost if wrong: a part wedged flush under an arch's
  crown passes as held.
- **A4 (Task 5).** Until Task 7 wired curves through Refine, `refineDesign.ts`' writer put `curves: []` on every part (outside
  Task 5's files). — It kept the Refine wire round-trip test green in between; Task 7 replaced it with the part's world curves. —
  Cost if wrong: none (it is gone).
- **A5 (Task 5).** A second pin of the design schema, `document.v28.test.ts`' sha256 of `DESIGN_SCHEMA` (inv 49: "Generate's schema
  stays byte-identical"), was skipped with the fixture pin, not updated. — The schema changes by design (§3.3); both pins are
  re-captured together after the live compile, so a hash is never written for a form the API has not accepted. — Cost if wrong: none;
  until then that test's material-labels pin is suspended too (fu 636).
- **A6 (Task 5).** The build went on with Tasks 6 onward while the paid compile probes waited for your Chrome tunnel. — Nothing
  downstream depends on the compile result except the deploy. — Cost if wrong: if the form is refused, chunk 2 stops (§3.3) and the
  built tasks wait.
- **A7 (Tasks 7, 9; §4.3).** The exact-value hints (`known`) for an arch hold its stored start, its arc's end, and the part's length
  minus each — not the start alone, as the plan said. — On a part whose axis runs backwards in the world, the far end otherwise came
  back an ulp off after a turn or an echo (shown by tests and a brute-force search). — Cost if wrong: none (more exact).
- **A8 (Task 6).** `curvesFor` refuses (a shape fault, reason `curve`) any curve the loader would turn into an edge profile — a
  rounded "corner" through the length or width is a full-length roundover — telling the model to use a profile. — The loader would
  otherwise silently move it into `profiles` on the next load. — Cost if wrong: the model cannot write an end-grain rounded corner as
  a curve (it is a profile, and it can write it as one).
- **A9 (Task 6).** A model arch whose rise is within 1e-9 of half its OWN written span is stored as a Half-round notch (rise = half
  the stored chord). — Decimals such as [1.496, 3.496, 1] snap their two ends to the grid separately, so the stored span is no longer
  exactly twice the rise and the notch was lost. — Cost if wrong: none.
- **A10 (Task 7; §5.1).** `carryText.carriedView` lists curves as carried only when the part's carried kinds include them (outside
  Task 7's files). — It is §5.1's own rule; without it, an authored arch beside carried edging made the note say "its curve and
  edging are on the wrong faces", naming a curve Sloyd no longer carries. — Cost if wrong: none.
- **A11 (Task 8).** A curve fault's model-facing message names every edge in WORLD directions, the end an arch runs past included
  (e.g. `Apron's arch on +y from 3 to 35 runs past its +x end.`); the message you see keeps bench words. — The model reads only world
  words; length/width words in its feedback named nothing it can see. — Cost if wrong: none.
- **A12 (Task 8).** That message also carries the curve's world values (an arch's from and to, a bow's rise, a corner's radius), as
  a stopped profile's message carries its span. — Two faulted curves of one kind on one edge otherwise read, key and dedupe as one. —
  Cost if wrong: none (an arch's rise is still not in it, so two arches of one span differing only in rise on one edge, with one
  fault, still merge: fu 636).
- **A13 (Task 8).** `carriedView` gained an optional `kinds` argument; `carriedSummary` passes the ORIGINAL part's carried kinds. —
  Otherwise a curved original whose arch the model removed would print its carried-edging line with an empty noun ("its  stays
  measured…"). — Cost if wrong: none.
- **A14 (Task 9; B4).** An arch stored measured from its FARTHER end cannot link through a turn, because the re-store always
  measures from the nearer end; this is recorded as follow-up 635, not fixed. — It is no regression: curved parts never turned
  before, and generated arches are always stored from the nearer end; such an arch comes from the Curves panel or a kept original. —
  Cost if wrong: such parts stay separate parts, as before.
- **A15 (Task 10; §5.1).** A change line for a Half-round notch that stays a notch omits its rise (`… notch on the bottom edge now
  from 12" to 18"`). — A notch's rise is always half its span, so printing both is noise. — Cost if wrong: none.
- **A16 (Task 11; §6).** The prompt line "Besides tapers, a part may carry three more kinds of angle cut. All four are entries…"
  stays as it is; curves come in on their own "Three more kinds in "angles" cut a curve…" line. — It counts the four ANGLE cuts,
  which is still true. — Cost if wrong: none.
- **A17 (final review I1; B10).** An ATTEMPT's carried set is no longer `carriedFeatures(original)` by the original's flat names:
  `featureCarry.ts` `carriedInResult(authored, kept)` reads it off the converted design's own per-part `carry` (curves when
  `carry.curves` is non-empty, profiles when the original had curves or a two-side run, bands when it had curves and bands — the
  same predicates `convertPart` stores by, now in `featureCarry.ts` as the one home), resolved to the RESULT's flat names through
  `designToDocument`'s `authored` index, which now carries each part's `carry` keyed by the STORED ID it was minted with (not by
  label: the load gate dedupes names, ids survive). Refine's KEPT parts never pass through the design, so they are judged on their
  own stored records (`carriedAmong`, the original-side decision, over the kept flat parts). `carriedFeatures(original)` stays for
  `preexisting`, the change list and the done view. — `carryFromOriginal` gives a definition's part its carry through ANY
  placement name, so a placement the model added ("Side 2 › Apron"), or a second part it gave a carrying part's name ("Apron (1)"),
  held carried features whose faults were fed back: up to three wasted calls on a round the model cannot win (§1's anti-goal).
  — Cost if wrong: a carried feature's fault on such a part is never sent to the model; it is still stored and noted on the part
  (a part with no original of its name gets no `carriedSummary` line). Were an AUTHORED feature wrongly named carried, its fault
  would go unrepaired.
- **The live compile (§3.3; fu 322).** Both probes COMPILED on the first try: Refine's form (2 custom materials, 1 custom band type;
  2,822 chars) `req_011CgasZizY9hCFmnzx9bw7d`, and the upper bound (6 and 4; 2,963 chars) `req_011Cgasacn1amWZzWvekwpy5`. The fixture
  is re-captured and both schema pins are live again. 2 of the 10 paid runs.
