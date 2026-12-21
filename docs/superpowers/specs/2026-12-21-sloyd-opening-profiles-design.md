# Sloyd — profiles round an opening (fu 1150 (b), with 1154 (g); narrowed)

Date: 2026-12-21. Status: BUILT on branch `opening-profiles` (not merged; `4ea3c731`, browser 13/13 after two fixes, full suite green). Claude's pick under "choose a feature-sized task …
use your best judgement … build it"; every ruling below (O1–O13) is Claude's call under that standing instruction, recorded with
its reason. The look and the words are owed to the user.

## 1. The problem

A handhold (fu 1146 (b)) or a cut-out (fu 1150 (c)) is cut square through the thickness. In the shop its mouth is almost always
eased: a roundover so the hand does not meet a sharp arris, or a chamfer. fu 1150 (b) recorded "a roundover or chamfer round the
opening (a profile along an inner loop; `faceOutline` reads only the outer loop)"; fu 1154 (g) repeats it for cut-outs and 1152 (d)
for a recess's mouth.

## 2. Measured before choosing (branch base `55689fd0`, a 16 × 6 × 3/4 part, the opening centred at (8, 3))

- **The swept construction takes an opening unchanged** once fed the opening's chords walked with the wood on the LEFT (clockwise):
  `pathSkeleton` sees only reflex vertices (from the wood's side), so the front only grows, no events. The band pieces are the
  skeleton faces × the kept section, as for any loop.
- **The rest is a polygon with a hole** (the outline less the grown front). `convexPieces` takes no hole, but the front round a
  convex opening is convex, so each convex piece of the outline less the front (`convexMinus`, already in `sweep.ts`) tiles it.
- **The wood is right.** A 1/4" roundover round a 4 × 2 r 1/2 cut-out takes 0.16871 in³ against Pappus' 0.15414 exact × 1.0945;
  a straight End to end run of the same roundover takes 1.0933 × its exact (the section's arc is built as chords). So the sweep round
  the opening agrees with the straight run within 0.12%. A 3/16" chamfer (no arc) agrees with Pappus directly. Every case is
  watertight (`unmatchedEdges` 0), on either face, round a handhold and round a cut-out; two rows (both faces) take exactly twice one;
  beside an outer All round roundover on the same face each takes its own wood (the sum to 1e-9).
- **A build without this round refuses the file.** `validateProfiles` refuses any run key but `loop`/`start`/`end`
  (`run "around"`, P2), so an 83 build reading a run round an opening refuses the project with words. The refusal is content-keyed,
  so no schema bump is needed (CLAUDE.md, Versioning). Measured by reading master's loader: the refusal is decided before any drop.
- **The opening's arcs are CONCAVE from the wood's side** (they bow away from the opening, into the wood), so B5's bearing rule
  (`BEARING` 1/4" radius) already judges them: a cut-out corner under 1/4" is too tight for a bearing-guided bit.

## 3. Rulings

- **O1. Scope.** A profile run all round the mouth of a THROUGH handhold or cut-out, on one face. Both faces are two rows. Not a
  recess's or pocket's mouth (its floor bounds the depth: a second problem), not a stopped run round an opening, not a free curve's
  inner loop (none exists yet). Every profile kind (`keptSection` does not depend on the kind).
- **O2. THE opening predicate** `openingCurve(board, id)` (`profilePath.ts`): the part's curve of that id, `through: 'thickness'`,
  no `recess`, `handholdFields` or `cutoutFields` non-null, and no curve fault. The path, the faults and the panel read only it.
- **O3. The stored form.** `run: { around: <curve id> }` — a third `ProfileRun` variant, not `{ loop: true, … }`: a new variant makes
  the compiler name every reader of a run (21 production sites, each decided: a run round an opening has no ends, no side and no
  stations; it mirrors as All round does). Loader: exactly `{ around: <string> }` loads; `around` beside another key or not a string
  is REFUSED (a later build's form); one naming no curve of the part (after the curves' own id repair, inv 33) is malformed and
  DROPPED; one naming a curve that is no opening is well-formed and KEPT, faulted (O6). A `runout` on it drops the profile (no
  station). No schema bump (§2).
- **O4. The path.** `profilePath` builds it from the opening's own chords (`curveOutline`'s, each tagged with the curve's id, an
  arc chord with its true arc, `concave: true`), walked clockwise in plan (wood on the left), reversed for face min as every path is;
  `ProfilePath.opening` names the curve and `cover` is EMPTY (it covers no outline chord, so it never overlaps an outer profile by
  coverage). `planChain` takes the chords back to plan order. It is always swept (`isSwept`).
- **O5. The geometry.** `sweptPlan`'s rest for an opening is `restPieces`: each convex piece of the face outline less the front (§2).
  A front that is not convex or not inside the outline builds nothing. The band's chord planes carry the opening curve's id, so its
  wall below the profile is the curve's (normals, smooth lines). The opening curve itself is still applied after (it is no outline
  curve); its waste is already gone.
- **O6. Faults.** `no-opening` (new): the run's curve is no longer an opening (recessed, faulted, another form) — it builds nothing,
  and nothing else is judged. `runs-off`: the band's front at the built reach does not lie strictly inside the face outline (a front
  touching the edge would leave no wall: this is fu 1150 (a)'s minimum wall for this case, and only this case). `too-tight`: B5 on the
  opening's concave arcs (a corner under the bearing). Holes, mortises, joints and other features judge its waste through
  `sweptWaste` as every swept profile's (no new code). Two profiles round one opening on one face do NOT fault overlap in v1 (no
  coverage) — residue (O13 (c)).
- **O7. Words.** The bench line `<name> round the <handhold|cut-out> on <face>[, top on the edge]<fillet>` (e.g.
  `Roundover 1/4" round the cut-out on the thickness face (max side)`); the Plans key `<name><fillet>, round the cut-out`
  (`sweptRun`, THE run words); `openingWord` THE home of the word (`opening` when the curve is gone). Fault: `the opening it runs round
  is no longer cut right through`; row refusal `Runs round an opening that is not cut right through — pick a handhold or cut-out
  first.`; Curves row refusal (removing, recessing or reshaping the opening under it) `The roundover runs round this opening — remove
  the roundover first.`
- **O8. Readers.** Snap points, the part diagram's inner line (`sweptInnerLine`, closed), section caps, X-ray, weight and the cut list
  read the bodies or the plan as for any swept profile; each pinned not to throw, the inner line pinned.
- **O9. Edits.** A mirror along the thickness flips the face; any other keeps it (the curve mirrors under it, keeping its id). Refine's
  `alignedTo` re-keys the run with its curve's id. Removing the opening, or an edit that makes it no opening, is refused while a
  profile runs round it (the Curves row's added-fault rule, no cascade). Stretch: a line through the opening is already refused by the
  curve; anywhere else the run follows the opening.
- **O10. The Profiles row.** The Run select gains one option per opening on the part, `Round the handhold` / `Round the cut-out`
  (numbered `Round cut-out 2` only when the part has two of that word), withheld with its reason when refused (fu 388); Side and the
  stations are hidden as for All round; Facing's other face reads `Top: the edge`.
- **O11. + Add profile.** One item per opening: `Round the cut-out` / `Roundover 1/4" radius, Top` (1/8" where 1/4" does not fit;
  withheld when neither does — the presets' fit decider `profileAddRefusal`).
- **O12. Generate and Refine.** No design form: `worldProfiles` reads a run round an opening as it reads a two-side run (null), so the
  part's profiles are carried (it has curves anyway, inv 56).
- **O13. Not this round (residue).** (a) A recess's or pocket's mouth (fu 1152 (d)). (b) A stopped run round an opening. (c) Two
  profiles round one opening on one face are not judged as overlapping. (d) A band round the opening meeting ANOTHER opening or an
  outer curve's waste is not refused (the wood there is already air; the bench line says nothing). (e) A minimum wall thicker than
  zero (fu 1150 (a)). (f) Generate/Refine authoring one (fu 322). (g) Dimensions on Plans (words only).
