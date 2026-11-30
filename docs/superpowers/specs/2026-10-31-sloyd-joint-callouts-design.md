# Sloyd — Plans sheet joint callouts (design)

Date: 2026-10-31. Follow-ups 457 (round tenon callouts) and 502 (dovetail callouts), and box joints, which have no follow-up of
their own (fu 502's twin). Extends the feature callouts round (`2026-10-16-sloyd-feature-callouts-design.md`, "the callouts
spec" below); every rule there holds unless this document says otherwise. Status: approved by the user 2026-10-31; deployed `c96a1985` (`index-DzHegPcG.js`).

The user chose this round from the residue (2026-10-31) and skipped the brainstorm questions: every decision below not quoted
from an earlier ruling is **Claude's call**, listed in §8 for review.

## 1. Purpose

The Plans sheet's trios key a part's hole rows, angle cuts, curves and edge bands with a lettered tag and a key line under the
figure (callouts spec R1–R7). The three stored or recognised JOINTS draw on the sheet as bare geometry:

- a **round tenon** (inv 58) — its edges are deliberately untagged (`drawing.ts` `tenonUntagged`; round tenons spec §8 made
  callouts a non-goal), except a mitered tip's ring, which keeps its miter's tag (ruling T6a);
- a **dovetail** (inv 62) — its square-span view curves draw through `curveDrawEdges` and carry a `curve` tag no feature owns,
  so nothing is keyed; `curveLineEntries` skips them (`squareSpan`);
- a **box joint** (inv 61) — ordinary rectangular cuts; their edges carry no tag at all.

A reader at the bench sees the corner's comb or the tenon's dashed outline with nothing saying what it is or its key size. This
round keys all three the way the other features are keyed, so the sheet says *what joint, what size, where in the piece*.

## 2. Goals, non-goals, anti-goals

**Goals.** Each joint is a feature (§3), keyed once per sheet in the trio that keys its part (callouts spec §2.1), with a short
key line (§4) and tags on segments `drawView` tags for it (§5).

**Non-goals** (each stays residue):
- the exploded view (callouts spec R2: balloons only);
- dimensioned joint positions or details on the sheet (an enlarged corner, a socket depth string); the part diagrams and the
  dovetail bench drawings keep the numbers;
- keying the SOCKET a tenon sits in as part of the tenon (the socket is a hole row, already keyed as one);
- cam-and-bolt joints (inv 50): their cams and bores are hole rows, already keyed;
- a joint-level key spanning two parts (§3: each part keys its own entry; a shared letter is what joins them);
- keys in the viewport.

**Anti-goals** — failures even if the tags appear:
- **any change to a drawn line**: tagging never changes a segment, its order or the visible/hidden split
  (`drawingIdentity.test`, which hashes with tags stripped, stays green; feature callouts module-map rule);
- **a changed sheet for a joint-free piece**: a project with no tenon, dovetail or recognised finger set draws a byte-for-byte
  identical sheet and key list (pinned);
- **a second home for a joint's words**: the key line is built in `featureKeys.ts` from the joint's own text helpers and numbers
  (inv 19), never in a panel;
- **a mitered tip losing its miter letter** (ruling T6a stands);
- **a position in a key line** (callouts spec R1).

No schema change: deploying or rolling back this round costs nothing.

## 3. The features

`FeatureKind` (`featureKeys.ts`) gains `'tenon' | 'dovetail' | 'box'`.

| Joint | One feature per | Identity (`featureTag`) | Source |
|---|---|---|---|
| Round tenon | STORED tenon (faulted ones included) | `<part>:tenon:<tenon id>` | `b.tenons` |
| Dovetail | STORED dovetail entry (faulted ones included) | `<part>:dovetail:<dovetail id>` | `b.dovetails` |
| Box joint | RECOGNISED finger set | `<part>:box:<dim>-<end>` | `fingerSets(b)` (nothing is stored, inv 61) |

A box joint's identity uses `dim` and `end` because a finger set has no id; `fingerSets` reports at most one set per
`(dim, end)`, so it is unique within the part. Built on the stored part, as every reader of these joints is.

A dovetailed or box-jointed corner is TWO features, one on each part. Both parts' key lines are the same string (§4), so they
share one letter (callouts spec §3: one letter per distinct key line), and their coincident marks merge (§4.4 there). A corner
reads as one tag where the two marks land within a diameter, two tags with the same letter where they do not.

## 4. The key line

Short bench lines in the callouts spec §3 vocabulary: what it is and its key size, no positions, no part roles, lengths through
the document's units (inv 52).

| Joint | Key line | Built from |
|---|---|---|
| Round tenon | `Round tenon 3/4" dia × 1-1/2" long` · metric `Round tenon 19.1 mm dia × 38 mm long` | `holeLengthText(t.diameter, units, 'diameter')`, `formatLength(t.length, units)` — the diameter at a hole's precision, so tenon and socket read the same number (as `tenonLine`) |
| Through dovetail | `Through dovetails, 3 tails, 1:8` | `d.lap === undefined`, `d.count`, `tailWord`, `slopeText` |
| Half-blind dovetail | `Half-blind dovetails, 3 tails, 1:8, 1/4" lap` | as above, `formatLength(d.lap, units)` |
| Box joint | `Box joint, 7 fingers 1/2" wide` · odd `Box joint, 7 fingers 1/2" wide (one odd finger 3/8")` | the set's `layout` (`count`, `width`, `odd`), the parenthesis dropped when `set.oddEnd === null` (`fingerSetLine`'s rule — NOT `layoutWords`' `odd === width`, which holds only on a PLANNED layout) |

- **No role words** (tails/pins, finger/notch) and **no end words**: the two parts of a corner must print the same string to
  share a letter, and the tag is the where. The cut list's line and the part diagram keep both.
- **Faults.** A tenon with any `tenonFaults` and a dovetail with any `dovetailFaults` end `— check the cut list`
  (`FAULT_SUFFIX`). A faulted joint builds nothing (`builtTenons`, `builtDovetails`), so it has no drawn segment and lands in the
  existing `Not shown in these views:` note, suffix included. A finger set is recognised from shape and has no fault.
- **Mixed corners.** A dovetail whose two entries disagree (a later edit to one part; a faulted one) prints two strings, two
  letters. That is accepted: the sheet should not hide a disagreement.
- **A recognised set's numbers are only ever PRINTED** (through `formatLength`), never compared: recognised parameters can be an
  ulp off (inv 61: compare planned parameters, never recognised ones), and an exact comparison could split a corner's letter.
- **Read off the STORED part.** `fingerSets`, `tenonFaults` and `dovetailFaults` run on the part as passed to `partFeatures`,
  BEFORE its `b = geometryBoard(b)` reassignment (the reason `bandFeatures` already runs first).
- Imperial uses the straight `"` of `formatLength` (callouts spec P1).

## 5. Tagging — `document/drawing.ts`

Tags ride the one hidden-line pass as today (`Seg3.feature` → `Seg2.feature`); no second pass.

- **Round tenon.** An edge `tenonUntagged` marks (both ends on a built tenon's round surface) takes the tag of THE tenon whose
  surface holds both ends (at most one tenon per end, so a per-tenon `onTenonSurface` test decides it), EXCEPT where
  `tenonEdgeTag` returns the mitered tip's miter tag (T6a), which wins. The round side's silhouettes (`silhouetteLines` of a
  tenon's view curves, today stripped of their tag) take the tenon's tag; a view curve's id is `tenon/<tenon id>/a|b`
  (`tenonViewCurves`), read through ONE helper exported beside it in `roundTenons.ts`, never re-parsed at the call site. The rename of `tenonUntagged` to fit is the
  builder's.
- **Dovetail.** An edge from a dovetail's view curve (`e.curve` is `dovetail/<id>/<k>`, `dovetailViewCurves`) takes
  `<part>:dovetail:<id>` in place of the curve tag. The ids' format is read through ONE helper exported beside
  `dovetailViewCurves` (`dovetails.ts`), never re-parsed at the call site.
- **Box joint.** On the box path (`partGeometry(b).edges`, a box-jointed part is plain stock) and on the shaped path alike, an
  edge with no other tag whose two board-local ends both lie in a recognised set's ZONE takes that set's tag. The zone: the slab
  `[end − depth, end]` along `dim` (or `[0, depth]` at the min end), the whole section, closed within `DRAW_EPS`. The end face's
  outline is in the zone (it is the fingers' ends); a long edge crossing the zone boundary is not. Precedence: angle cut, then
  band, then box — moot on plain stock, stated so a later widening (fu 486) inherits an order.

Untouched: hole lines (a socket stays the hole row's), profile silhouettes, glue lines, every `pathOf` output.

## 6. Which view — the true direction

Per callouts spec §2.3 (true visible, any visible, true hidden, not shown), with each joint's true direction:

| Joint | True direction | `PartFeature` field |
|---|---|---|
| Round tenon | any view across its axis (the tenon reads as its length and diameter) | `trueNormal` = the tenon's world axis (the part's length axis through `worldDir`, the lean composed) |
| Dovetail, tails entry | looking down the part's thickness (the tails face-on) | `trueAxis` = thickness axis |
| Dovetail, pins entry | looking along its run `dim` (the pins on the end grain) | `trueAxis` = the `dim` axis |
| Box joint | looking down the part's thickness (the comb face-on) | `trueAxis` = thickness axis |

A leaning leg's tenon is generally square to no preset and falls to "any visible view" (or hidden), as a hand-made compound
angle cut does. A tenon in its socket is usually hidden in every view: R4 keys it on its dashed lines in its true view. Its
socket's hole row is keyed separately; the two tags push apart under the callouts spec §4.4.

## 7. Rendering, notes, unchanged

Nothing new in `planKeys.ts` or `PlanFigure.tsx` is expected: they consume `PartFeature`s and tagged segments by kind-blind
rules. If the builder finds a kind-specific branch there, it is a finding to report, not to widen silently.

Unchanged: the exploded view; part diagrams; the cut list; the dovetail bench drawings; the viewport; Generate and Refine; every
trio with no joint (byte for byte).

## 8. Claude's calls (for review)

1. **Role-free key lines** (§4) so a corner's two parts share one letter, rather than `…, tails` / `…, pins` lines with two letters.
2. **The box joint's identity is `dim-end`** (§3); no stored id exists and none is added.
3. **True directions** (§6): tails and box joints face-on down the thickness; pins end-on along `dim`; tenons side-on.
4. **The tenon key leaves out the shoulder distance** `tenonLine` prints: it is a position (R1).
5. **The socket is not keyed as the tenon's** (§2): it remains its hole row's key, so a tenoned leg in a seat shows two letters.
6. **A faulted joint goes to the existing Not-shown note** with the fault suffix rather than getting a new note.
7. **Box-joint zone tagging includes the end face's outline** (§5).

## 9. Testing

Every new test fails before its code exists or is mutated (house rule; fu 155).

- **`featureKeys.test`**: each §4 row, imperial and metric; a faulted tenon and dovetail end with the suffix; the two entries of
  one dovetailed corner and the two sets of one box-jointed corner give equal strings; no position or role words (`end`, `edge`,
  `shoulder`, `tails`/`pins` as roles, `from`); a joint-free part's `partFeatures` deep-equals today's.
- **`drawing.test`**: a tenoned leg's side edges, shoulder ring and silhouettes carry the tenon tag, a mitered tip's ring keeps
  the miter tag (mutate the precedence); a dovetailed drawer's view-curve edges carry the dovetail tag and no `curve` tag; a
  box-jointed corner's in-zone edges carry the box tag and an edge crossing the zone does not; `drawingIdentity` green.
- **`planKeys.test` / `PlansSheet.test`**: a dovetailed drawer keys one letter for a corner; a stool with tenoned legs keys the
  tenon on hidden lines and the socket separately; a faulted tenon is listed as not shown with the suffix; a joint-free sheet is
  byte for byte (SVG and key list).
- **Live, on the dev server** (the deployment rule): a dovetailed drawer (through and half-blind), a box-jointed tray, a stool
  with Bore leg sockets; screenshots for the user's eye (tag crowding at corners), print emulation for page fit. No paid runs.

## 10. Build order

One chunk: key lines (§4), then tagging (§5), then the view directions (§6), then the sheet tests and the live pass. Closes fu
457 and 502 or leaves residue in new follow-ups (637 on).

## Amended (build), 2026-10-31 — APPROVED by the user 2026-10-31 ("approve A1–A3")

- **A1 Dovetails are tagged by ZONE, not by curve id (§5).** `curveDrawEdges` gives an id to ARC chords only, and a dovetail's
  outline is all straight lines, so no edge carries `dovetail/<id>/<k>` (inv 62's full text already said the drawings tag no dovetail
  segment as a curve). A built dovetail's edges are tagged as box joints are: every edge with both ends in its zone (`dovetailZone`,
  the rule `dovetailZones` already used, closed within `DRAW_EPS`) that no angle cut or band tags. The planned `dovetailOfViewCurve`
  helper is not built (nothing would call it). A faulted dovetail builds nothing and tags nothing. **An edge on another
  rectangular cut's region is that cut's, never the joint's** (final review #1): a dovetailed end allows a cut running straight
  through (`cutRunsThrough`: the drawer-bottom groove) and a finger set's zone refuses no cut, so `zoneTag` declines an edge both
  of whose ends lie in the clipped region of a stock-removing cut that is not the joint's own (a finger set's own notches are its
  `cutIds`; no rectangular cut is a dovetail's).
- **A2 The leg's square shoulder edge is not the tenon's (§5).** Seen side-on, the shoulder line is two things: the ring (on the
  tenon's round surface, tagged) and the leg's own square edge across its full width (on no tenon surface, untagged).
- **A3 A part with no stored cuts skips the finger-set recogniser** in both the drawing and the keys, so a plain part costs what it did.

## Amended 2026-11-29 — one tag per box-joint corner (the Plans round, fu 638) — APPROVED by the user 2026-11-29 ("Approve all three, 1a and 2a")

**The ruling.** The user, 2026-11-13, on `Uneven Plans check` drawer B's side view: "One tag per corner" — merge the same-letter tags of
ONE box-joint corner, by the corner, never by distance. **Superseded by reference:** §3's last paragraph ("A corner reads as one tag where
the two marks land within a diameter, two tags with the same letter where they do not"), for BOX JOINTS ONLY. Dovetail corners keep two
tags (the ruling names box joints; record-only). It depends on the uneven-corners spec's Amended 2026-11-29 (PR-2, `fingerCorners`): a
corner's two parts must print one string before they can share a tag.

- **JC-1 Merge by corner, never by distance.** A box feature from a PAIRED end carries `fingerCorners`' corner key. `planKeys` keys the
  two features of one corner as ONE instance, and only when the letter (the same key line) AND the corner key both match. An unpaired
  end keys alone, as today. A paired end whose partner is not keyed in this trio keys alone (it may distance-merge), so a box line can
  count corners plus lone ends. The distance merge (feature callouts spec §4.4) is unchanged for everything else.
- **JC-2 Its view.** Chosen as for one feature whose drawn segments are both parts' set segments and which is true wherever EITHER part's
  is (the front is face-on in Front, the side in Side). The tie order is unchanged: Front, then Side, then Plan. So a drawer corner lands
  in Front, where today its two features may land in two views.
  **Correction 2026-11-29 (build, by evidence; for the user's confirmation):** "So a drawer corner lands in Front" is FALSE and is
  struck. Measured on a box-jointed drawer with the rule as written: the two NEAR corners land in Front (true and visible), the two FAR
  corners land in Side or Plan, because `FRONT` looks from +Z, a far corner is hidden there, and the feature callouts' order puts
  "visible anywhere" before "true but hidden". The RULE stands as approved (one view per corner, `chooseView`'s steps over both
  parts); only the consequence sentence was wrong. The other choice, ranking "true but hidden" above "visible elsewhere" for a
  corner, would change the established view rule and is the user's to make.
- **JC-3 Its anchor.** The drawn endpoint of either part's set, in that view, farthest from the centre of the two parts' combined
  projected box. The leader runs out from that centre, so the tag sits outside the corner.
- **JC-4 The count — DECISION 2: (a), the user 2026-11-29.** `(N×)` counts instances, so a four-corner box-jointed drawer that reads `(8×)` today:
  **(a) recommended:** reads `(4×)`, one per corner, the count matching the tags you see; **(b)** stays `(8×)`, one per part end.
- **JC-5 Byte for byte.** Every sheet with no paired box corner is unchanged: no box joints, dovetails, tenons, slot joints.
- **Tests owed:**
  - A drawer's four box corners give four tags, one per corner, each in one view, with JC-4's count.
  - Drawer D merges once fu 869 makes its text match.
  - Two drawers' near corners never merge: the same letter, a different corner key.
  - A corner whose two marks already land within a diameter is still one tag.
  - Mutations, each red: merging by letter without the corner key (two drawers' near corners merge); dropping the merge (eight tags).
- **Cost if wrong.** Tag placement and one count only. Printing only: no schema change, rollback free.
