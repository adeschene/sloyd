# Holes open at an edge (fu 331): schema 69 — design

**Date:** 2026-12-15. **Follow-up:** 331 ("half-holes and holes breaking out of an edge", holes spec §11). **Status:** the user:
"go ahead with 331", then "use your best judgement" on which case and how. Every call below is therefore Claude's, recorded with
its reason. Words marked *(for approval)* went to the user with this document; the user: "use your best judgement" (2026-12-15), so the design and words stand as Claude's call. One schema bump (68 → 69): rolling back past it
refuses every project saved at 69; export first.

## 1. Why, and the case it serves

A Forstner bit run at the edge of a board leaves a hole whose circle is cut off by that edge: a **finger pull** at the top of a
drawer front, a **closet-rod cradle** in a cleat, a **cord grommet** notch at the back of a desk, a row of half-holes for a tool
rack. Today any hole whose circle crosses an edge of its face is the fault `breaks-out`, and the panel refuses the edit that
would make it so. (A notch cut all the way through can be drawn as a curve cut, but not stopped, not as a row, and not as a hole
the bench line and cut list read as a bore.)

**Goals:** a straight, headless hole row may be marked *open*: each of its holes may then cross ONE edge of the face it is drilled
into, stopped or through, and is drawn, sectioned, snapped to and printed as the notch it makes, with no fault.

**Non-goals (each a follow-up if wanted):** a hole on the joint line between two parts (two parts sharing one hole); an open hole
that is tilted, headed (counterbore or countersink), pointed or far-side counterbored; an open hole that crosses two edges (a
corner); the X-ray void of an open hole (drawn as a faulted hole's is today: none, its rims on top; *Amended 2026-12-16: built as fu
1098 (e), merge `c76e8d5b`: a clean notch's void cut back to the stock and closed on its edge plane*); Generate and Refine authoring
`open` (`DESIGN_SCHEMA`, fu 322); the conservative over-reports in §6.

**Anti-goals:** any document without `open` changing in meaning, drawing or wording (byte for byte but `version`); an accidental
breakout ever passing without its fault (the flag is an explicit opt-in per row, never inferred); a stored edge, notch size or
chord (everything about the notch is derived from the row and the part, as the hole itself is).

## 2. Approaches

1. **A stored flag on the row, `open?: true` (CHOSEN).** The user ticks it; crossing one edge is then intended. The geometry
   already exists: the viewport draws a hole that breaks out through its clipped (faulted) path, which is the notch's true shape.
   The work is the readers that draw lines and the fault exemption.
2. **No flag: stop faulting breakouts on plain holes.** Rejected: every accidental breakout in every saved project would silently
   become an intended notch, and a mistyped position would lose its warning (anti-goal).
3. **A separate edge-notch feature.** Rejected: it duplicates what a hole row has (count, pitch, depth, through, the cut list, links,
   hardware links, mirror, Copy in a row).

## 3. Data (schema 68 → 69)

`HoleRow.open?: true`. Present only as `true`; a closed row has NO `open` key. No edge is stored: which edge a hole opens at is
derived from the row and the part (it changes when the part is resized, as the hole's faults do).

- **Legality (the store refuses, the loader drops the KEY, the row kept):** `open` only on a row with no tilt (`tiltAlong`,
  `tiltAcross` absent), no head (`head` absent, hence no exit head) and no `point`. *Claude's call:* these are the cases whose
  geometry is not yet drawn clipped everywhere (fu 1091/1092's head rings, the cone piece, the tilted ellipse), and none of them
  is the Forstner case. A row that is open and does not cross any edge is legal and just a hole (the flag waits, as a point does).
- **Two more conditions that need the part (builder check Q2, Q6; Claude's calls):** a row that is half of a cam-and-bolt pair
  (`camRowIds`), or whose bore enters through an end cut's face (`cutEntry`/`entryOf`, a miter-face row), takes no exemption: the
  panel refuses ticking `open` on it (the same words, §7), and if such a row is open anyway (a miter added later, a hand-edited
  file) the loader keeps the key and §4's exemption simply does not apply, so its `breaks-out` is reported as today. Their own
  geometry (the cam groove, the slid mouth) is not drawn clipped by §5.
- **Inv 40:** `HOLE_FIELDS` and `holeRowValues`' key-name list gain `open`.
- **Mirror (inv 44):** nothing: the flag is symmetric; the crossed edge flips with the row's flags.
- **The bump's harm:** a 68 build's `validateHoleRows` rebuilds each row key by key and drops `open` without a word; the row
  loads with a `breaks-out` fault on every open hole, and the next autosave erases the flag for good, so the notch reads as a
  mistake from then on. So a 69 file must be refused by a 68 build. No step.
- `document.ts`' version comment, `docs/versioning.md` row 68→69.

## 4. The fault rule (`holeFaults`, THE decider, inv 50)

`breaksOut` stays the geometric test (it still reports the crossed edge). In `holeFaults`, for a row with `open: true`, a hole's
`breaks-out` (the EDGE kind, never the `curve` kind) is NOT reported when all of these hold, judged per hole:

- it crosses exactly ONE in-plane edge of its face (judge both in-plane dimensions, both sides; `breaksOut` reports only the first,
  so the open test needs its own count — a new helper beside `pieceBreaksOut`, e.g. `crossedEdges(board, h): Edge[]`);
- its centre stays on the face: within `[0, board[d]]` (± `HOLE_EPS`) on the crossed dimension (a centre past the edge is a
  sliver, not a notch: *Claude's call*);
- the crossed side carries no edge band (`bands`): a band would be cut through; such a hole keeps `breaks-out` (*Claude's call*,
  the conservative reading; a banded notch is a later follow-up if a project needs it);
  **Amended 2026-12-16 (fu 1098 (b), `2026-12-16-sloyd-banded-notch-design.md`): dropped; a banded side is a notch too.**
- the row is not cam-paired and its bore does not enter through an end cut (§3).

Otherwise the hole's `breaks-out` is reported exactly as today (two edges: the first, as today). Every other fault kind is judged
unchanged (§6). `holeInStock` is UNCHANGED: an open hole that crosses its edge is not in the stock, so every renderer keeps
taking the clipped path, which is the notch's shape (the map in §5 says which readers need more).

## 5. Readers

The research map (2026-12-15) found the viewport's faulted path already right for a notch. What each reader does with an open
hole that crosses its edge ("an open notch" below):

| Reader | Today on a hole that breaks out | Change |
|---|---|---|
| `grainTiling.ts` `faceTriangles` / `mortisedFace` | entry and side faces cut by `minusPrism` (right shape, T-junctions) | none in v1 (*Claude's call*: the fan is the shape; if the browser check shows cracks, splice the two crossing points as `notchOf` does for a mortise step) |
| `holeMesh` | wall, floor clipped to the bodies | none |
| `holeVoids.ts` `drawsVoid` | false: no X-ray void | none (non-goal). *Amended 2026-12-16 (fu 1098 (e), merge `c76e8d5b`): a clean notch draws its void (`notchVoid`)* |
| `cutHoleRims` / `holeRims` → BoardMesh `rims` | FULL rings, the arc in air drawn | clip every rim segment of an open notch to the stock box (the `mortiseLines` precedent: `stockPlanes` + `clipSegment`) |
| `partGeometry(b).edges` (bodies.ts) | the stock edge runs straight across the mouth, on the entry face and the side face | cut each body edge where it passes through an open notch's prism (the `withoutRunOutSlots` precedent), and ADD the notch's side-face lines: the two segments along the axis at the chord ends, from the entry face to the floor (or to the far face if through), and, stopped, the floor's chord on the side face |
| `sectionCaps` | outline from the pieces' union | none (degrades right) |
| `holeDrawing.ts` (Plans; `drawView`) | full rims and silhouettes; the part outline straight across | clip an open notch's lines to the stock box; cut the outline where it crosses the notch and draw the side-face lines (as the viewport's edges, one source if the builder can share it) |
| `diagram.ts`, `PartDiagram.tsx` (cut list) | full circle and centre cross; outline straight | the circle clipped to the outline (an arc), the outline broken across the chord, the centre cross kept only when the centre is inside the outline (on the edge counts as inside); side views draw the notch solid where it shows on that face |
| `snapPoints.ts` | mouth and exit centres | add, per open notch, the two points where the mouth circle meets the crossed edge, and (stopped) the two where the floor circle meets it: the EXACT circle crossings (*Claude's call*, builder check Q4: a held point is a measurement; a tape across the chord must read the true chord) |

**Lines sit on each renderer's own drawn polygon (inv 16; builder check Q4):** the viewport's 48-gon and the Plans 96-gon cross the
edge at slightly different points from the exact circle. Each renderer clips ITS polygon to the stock and draws the side-face
lines at ITS clipped polygon's ends, so every line meets the faces it draws; the two renderers share the clipping helper, not the
points. The part diagram draws a true arc (it already does), its chord ends exact.

**The cut-list diagram's views (builder check Q5; Claude's call):** an open notch opens no new view (as today: a hole opens only
its entry view; fu 572's exit rule). In a view of the crossed side that already exists, the notch's opening (chord × depth, or
the full thickness through) is drawn SOLID, as the edge of a visible opening: `DiagramHoleSide` gains a flag for it; a closed
hole's dashed depth box is unchanged.

## 6. Other faults, unchanged and conservative (record-only)

`meets-hole`, `meets-mortise`, joinery blockers (`holeTouchesBox`, `holeRegion`) and stretch spans judge the WHOLE cylinder, so an
open notch over-reports where its air part meets something (two notches whose circles overlap only past the edge "meet"). Kept:
conservative is the codebase's rule; a new follow-up records it. *Amended 2026-12-16 (fu 1098 (a), measured): the example cannot
happen, and none of these readers over-reports. A notch's centre is on its face, so any meeting past its edge with another notch or
an in-stock hole is also a meeting inside the stock; the mortise, joint-zone and stretch readers compare against regions in the
part. The one meeting only in air is with a hole that already breaks out. Pinned in `openHole.meets.test.ts`.* `off-flat` and `intoCurve` still fault a notch at an edge that a
rabbet, profile or curve has changed: right. `too-deep`/`too-shallow` are axial: unchanged. Weight ignores holes (inv 63).

## 7. The panel and the words *(for approval)*

- A checkbox **`Open at the edge`** on a hole row, shown when the row has no tilt, head or point (or is already open). Ticking it
  stores `open: true`. **Unticking is allowed even when a hole crosses an edge** (builder check Q1; *Claude's call*: never trap the
  user in a state; the hole keeps its position and its `breaks-out` comes back as a note, as any later-faulted row's does): the
  panel's `attempt` exempts an edit whose only change is removing `open` from its add-a-fault test.
- The refusal when `open` meets a tilt, head or point (ticking, or adding a head, tilt or point to an open row), a cam-paired row
  or a bore entering through an end cut. The per-row three are the STORE's (`addHoleRows`/`updateHoleRows`, beside `headRefusal`);
  the two that need the part are the PANEL's `attempt` (where `headRefusal` and the fault refusals already run). One sentence:
  **`Only a straight hole into a flat face, with no head or point, can be open at the edge.`**
- Moving or resizing an open hole across ONE edge is no longer refused (the panel's `attempt` reads `holeFaults`, which no longer
  reports it); across a second edge, onto a banded side, or with its centre past the edge, the existing words stand: `Puts hole n
  past <edge> — move it in, or reduce the count or the spacing first.` (*Claude's call*: each is "past that edge"; no new words).
- The bench line appends, for an open row with at least one hole crossing an edge, **`, open at <edge>`** (`edgeName`, e.g.
  `, open at the width max side`); distinct edges of one row joined with ` and `. Placement: after the size and position, before
  any `— check:` faults. A row with `open` that crosses nothing reads as before.
- The Plans key line appends **`, open at the edge`** for the same rows: ONLY the hole key line (`featureKeys.ts`' hole text), not
  `holeSizeText` (which takes no part and is read by the bench line, the cam-pair line and the dowel key line too; builder check
  Q3). The key line's grouping key includes it, so two rows that differ only in opening are separate key groups.

## 8. Load, links, copies

- `validateHoleRows`: `open` other than `true` (or absent) drops the ROW (the `plug`/`point` rule); `true` on a row with a tilt,
  head or point is a STRAY key, dropped, the row kept.
- Rows are copied whole (`copyHoleRow`), linked through Shapes, mirrored by flags: nothing to add.
- Refine/Generate: the design form does not carry `open`. A Refine that keeps the part whole keeps the row; one that converts it
  drops the key like any field the form lacks, and the design check then reports the `breaks-out` as pre-existing. Recorded.

## 9. Tests and checks

- Load: kept; non-true drops the row; stray on tilt/head/point; a 68 document byte-identical but `version`; 70 refused.
- `holeFaults`: open across one edge, centre inside → no fault; centre on the edge (a half-hole) → none; centre past the edge →
  `breaks-out`; two edges (corner) → `breaks-out`; banded side → `breaks-out`; closed row unchanged; a `curve` breakout unchanged;
  `holeInStock` false for an open notch.
- Store: tick/untick; refusals on tilt/head/point both ways; a typed station that crosses one edge accepted on an open row,
  refused on a closed one.
- Lines: an open notch's rims carry no point outside the stock box; body edges carry no segment inside the notch's prism; the
  side-face lines exist (two axial segments + floor chord for stopped; two axial for through).
- Plans and the part diagram: no line outside the stock / outline; the outline broken across the chord.
- Snaps: the corner points exist and lie on the edge and on the circle.
- Bench line and key line words.
- Mutation pass on the exemption's three conditions.
- **Browser check (dev server, the user's eye):** a drawer front with a 1-1/2" finger pull at its top edge, stopped 3/8" deep;
  a cleat with a rod cradle (centre 3/4" in, 1-3/8" bore); a row of 4 half-holes (centre on the edge) along a rack; through and
  stopped; the 3D view, a section, Plans, the cut list diagram, snaps at the corners; a closed row still refused past an edge.

## 10. Left to the builder

The helper names, how the clipped lines share code between the viewport and Plans, test file layout, task order, and whether the
v1 `minusPrism` faces need the `notchOf` splice (decided by the browser check).

## 11. Rollback

Schema 69: any earlier build (nearest `924bcef0`, `index-DAZf4Xaf.js`, schema 68) refuses every project saved at 69. Export first.
