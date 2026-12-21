# Sloyd — explode along joints (fu 257)

Date: 2026-12-20. Status: BUILT on branch `explode-joints-257`, MERGED and DEPLOYED 2026-12-21 in `09100e7a`. **Extended by `2026-12-21-sloyd-explode-every-joint-design.md` (fu 1142 (a)):** E2's unrecognised kinds and the joints made of plain cuts are now covered, and E4's sum is held to one reach per joint (X7). Claude's pick under "Choose another
feature-sized follow-up and build it"; every ruling below (E1–E7) is Claude's call under the user's standing "use your best
judgement", recorded with its reason.

## 1. The problem

The exploded view (plans-sheet spec §3, option B) moves every part out from its container's centre. A mortise-and-tenon base
explodes into a scatter: each apron flies outward and up, away from the legs it was tenoned into, instead of sliding off its
tenons. The plans-sheet spec deferred option C (each part along the direction its joints come apart) for scope only (§9).

## 2. Rulings

- **E1. An opt-in mode, B stays the default.** `explodeMode: 'centre' | 'joints'` is store view state with ONE writer
  (`setExplodeMode`, which refuses anything else). It is not in the document, undo, autosave or a saved view: no schema
  change, rollback free. A new document keeps it (a preference, not a property of the piece). *Why:* B is what every saved
  view and every printed sheet so far shows; changing the default would change them silently. The look is owed to the user.
- **E2. The engagement axis, per recognised joint** (by the existing recognisers on `flatDocument(doc)`, so a placement's
  turn and mirror are already applied):

  | Joint | Recogniser | Axis (both parts) |
  |---|---|---|
  | Round tenon | `tenonJoints` | the tenon part's `length` |
  | Rect tenon | `mortiseJoints` | the tenon part's `length` |
  | Loose tenon / Domino | `looseTenonJoints` | part a's mortise `face` normal |
  | Dowel | `dowelPairings` | the bore axis, `dowelMouth(a, rowA).u` |
  | Box joint | `fingerCorners` | each part along its PARTNER's jointed `dim` |
  | Dovetail | `storedCorners` (now exported) | each part along its PARTNER's jointed `dim` |

  A corner's two boards slide apart along the run of the other's jointed end: a drawer front comes off along the sides'
  length, a side along the front's. Not recognised in v1 (those parts keep B's move): splines, biscuits, keys, cams, pins.
  *Why:* each of these either has no single slide direction a reader would expect (a spline slides along the miter, not
  off it) or its recogniser needs a placed document (cams). Residue fu 1142.
- **E3. The sense.** Each part moves along its axis AWAY from its partner: the sign of (own centre − partner centre) · axis,
  centres from `partBounds`. An axis square to that line (|dot| < 1e-6) gives that part nothing.
- **E4. Summing.** A part's directions are deduped (two directions alike to 1e-6 count once) and summed, so opposite pulls
  cancel: an apron tenoned into two legs stays, and a corner leg moves out diagonally along both aprons. A part that is
  jointed but whose pulls cancel STAYS (it does not fall back to B). The reach per direction is `EXPLODE_ALONG` (0.3) × the
  piece's largest extent at amount 1, scaled with the slider. *Why 0.3:* close to B's spread on the fixtures (a stool's legs
  move 5.5" against B's 6.7"); to be tuned by eye.
- **E5. Assemblies still move as units.** `explodeOffsets(doc, amount, mode = 'centre')` keeps B's chain of terms; in
  `'joints'` mode only a jointed part's OWN term (its offset from its container's centre) is replaced by its joint
  directions, at that term's weight (full at the first branching level, `EXPLODE_INNER` below it). The floor lift is
  unchanged. The cache key is `mode|amount`; the joint directions are cached per document in their own WeakMap.
- **E6. The viewport control.** An `Along joints` toggle button (`aria-pressed`) after the Explode slider's value, with a
  tooltip. Framing (F) and the section spans read the same offsets.
- **E7. The Plans sheet.** Its own `Along joints` checkbox beside its Explode slider, starting from the viewport's mode
  (the sheet's amount is already its own, spec §5.2); `ExplodedFigure` takes `mode`.

## 3. Tests

`src/document/explodeJoints.test.ts`: the tenoned stool (8 rect tenons: aprons stay, legs diagonal, the seat radial, the
amount scales, the cache key), dovetailed and box-jointed drawers, a loose-tenon rail, a dowelled apron, a stretcher added
through the store (round tenons; the floor lift factored out), the drawer as an assembly beside a post (own terms at
INNER weight against the same parts at the root), the reach (0.3 × extent, once per direction), and the store writer.
16 mutants of `explode.ts` and the store writer: 15 red; a dowel-axis `width` mutant is equivalent on the fixture (the
leg's width runs along the bores), so `thickness` and fixed-Z mutants stand in for it, red after the dowel and loose-tenon
tests pinned a nonzero reach (they had passed a zero move).

## 4. Non-goals

Splines, biscuits, keys, cams and pins (fu 1142 (a)); a per-part override or a stored mode (fu 1142 (b)); animating the
slide.
