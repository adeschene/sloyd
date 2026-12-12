# Sloyd — snap points on section caps (fu 349)

2026-12-12. Status: BUILT and DEPLOYED 2026-12-12 (merge `49c6e6a0`, `index-B0oo0spl.js`; browser check 7/7). The user picked "349 Snap on section caps" from the ask-first set, then said "just dive in", so every call
below is Claude's (recorded with its reason). No schema change (`CURRENT_VERSION` stays 55; nothing new is stored: the section
is view state, inv 51). Folds in fu 350 (the owed hand check of Move/Tape markers with a section on).

## Intent

With a section cut on, Tape and Move snap to points ON the cut face (the cap): the corners of the cut, such as a mortise's floor
corners where the plane crosses the mortise, and the centre of a bore the plane cuts across. Today a cap offers nothing
(section-cut spec §1 non-goal, "Snap points on the caps are not added this round"), so measuring a socket's depth or a bore's
place in section means hunting for a lattice point elsewhere.

## Approaches

- **A. Outline vertices filtered by turn angle** (rejected). A 48-gon bore ring turns 7.5° a vertex, but a 1/8" radius arc at
  `CURVE_TOLERANCE` (0.005") turns about 32° a chord, and a shallow taper turns a few degrees: no threshold separates a real
  corner from a facet, and a facet point is a marker on nothing drawn (inv 16).
- **B. Where DRAWN SHARP lines cross the plane, kept only on the cap's outline (chosen).** The part's own edges
  (`partGeometry(b).edges`) already carry no facet lines (inv 16, `edgesOf`), so their crossings with the plane are exactly
  the cut's sharp corners: box, rect cut, angle cut, a curve's sharp vertices, a tenon's, a dovetail's. Mortises are hole-like
  (not in the bodies, so not in `edges`): their prisms' sharp edges are added. Each crossing is kept only when it lies on the
  cap's outline (`sectionCaps(b, s).outline`), which drops one inside a subtracted void and keeps every point on drawn cap
  lines.
- **C. A new snap kind per cap point with its own colour** (not built): kind drives only the marker colour (`SnapKind`), and a
  colour is the user's eye to judge (memory: visual changes by eye). Cap points use the existing `corner` and `face-center`.

## Design (Claude's calls)

1. **One home: `src/document/capSnaps.ts`**, `capSnapPoints(board, section, bandTypes?)`, a document-layer leaf beside
   `lineFaces.ts` (imports `section`, `snapPoints`, `bodies`, `mortises`, `holes`, `geometry`; nothing imports viewport).
   Board-owned (`{ type: 'board', id }`), so a cap point is a `BoardSnapPoint`: a Move grab may take a selected part by its cap
   corner (inv 26 unchanged). Null section → `[]`.
2. **Which points.**
   - `corner`: each segment of `partGeometry(b).edges` (board-local) crossing the plane. A crossing strictly inside a segment
     gives one point; an endpoint on the plane gives that endpoint; a segment lying IN the plane gives NOTHING (amended after the
     review, finding 1: its endpoints include a curved line's facet vertices — a round tenon's shoulder ring, a stadium floor, an
     arch on a face — and every SHARP one is also the end of a drawn line leaving the plane, whose crossing gives it; measured:
     keeping in-plane ends where such a line ends added no point).
   - `corner`: the same for each mortise shape's (`partGeometry(b).mortises`) drawn sharp edges: the mouth and bottom rings'
     edges (`drawnMouth`/`drawnBottom`: the stadium on a round-ended one), and, on a SQUARE-ended one only, the four
     mouth[i]→bottom[i] wall edges; a stepped mortise's step quads (`haunch.mouth`, `haunch.bottom`) and its wall edges likewise.
     The shared inner edge of main and step is not drawn; the outline filter drops it (it is inside the opening).
   - `face-center`: a bore's centre on the cut: a SQUARE, HEADLESS bore (no `head`, not `tiltedHole`) whose axis is square to the
     plane (its axis's local index is the plane's), cut strictly between mouth and bottom (`buildLocalPieces`' own test:
     `1e-6 < dir·(u − centre[a]) < depth − 1e-6`), the centre on the plane — offered only when the ring there is on the cap
     (`holeRing(h, t)`'s first vertex lies on an outline segment). In air: the hole-centre exception to inv 16 (the centre of a
     drawn ring), as every hole centre.
   - **Kept** only when on the cap outline (distance to some outline segment ≤ 1e-6"), bore centres excepted (their own test).
3. **Exact on the plane (inv 25's spirit).** Points are computed board-local at the plane's local coordinate `u`
   (`fromWorldOffset`, as `localCap`), mapped to world through the placement (`snapPoints`' `placed`), and the section axis's
   world coordinate is then ASSIGNED `s.at`, never computed back; Tape reads no 1e-15 noise across the cut.
4. **Deduped** against `snapPointsFor(board, bandTypes)` (the lattice already has a point there: a plane at a part's face or
   end) and against each other, by `close` (1e-9 per axis). The lattice's own point wins.
5. **Not offered (v1, recorded as residue fu 1046):** a LEANING part (`leanMap`: its cut is not one of its own axis planes,
   `localCapPieces` returns null; the crossings would need the lean composed); a bore cut ALONG its axis (its slot's corners
   would come from the rims), a headed or tilted bore's centre, miter/biscuit/face slots and key kerfs (their prisms), a cap's
   face centre or edge midpoints. Exploded: Move and Tape are refused while exploded (section-cut spec §5), so no offset.
6. **Wiring.** Both tools take the cap points over the SAME part sets they take `snapPointsFor` over today: Move before a grab
   the selected parts, after a grab the targets; Tape every shown part. Through `keepsCandidate` as today (a point on the plane
   is within `SECTION_EPS` on either `flip`). `section` joins each tool's candidate memo deps.
7. **Held points (invs 24, 51).**
   - **Edits.** `dropHeldIfGone`'s survival for a board-owned point becomes: in `snapPointsFor(board)` OR in
     `capSnapPoints(board, section)` under the CURRENT section — so an edit that keeps a held cap corner keeps it (point-precise).
   - **A section change.** `setSection` judges every held board-owned point against its part's `sectionSnapPointsFor` under
     the NEW section and drops the ones that are gone (`grabbed`; `tapeAnchor` with `tapeAxis`; `tapeHover`). This is inv 24's
     "the feature underneath went" clause, point-precise. **`sectionSnapPointsFor` begins with `snapPointsFor` whatever the
     section** (pinned), so only a CAP-only point can go: `goToView` (which calls `setSection`) never clears a lattice or feature
     anchor, inv 43's prohibition (no hide or show clears the tape fields) is untouched, and every non-cap held point behaves
     byte for byte as before (one on the removed side stays, as now). Rejected: never clearing (a cap anchor would hang in the
     air where no cap is, a marker on nothing drawn, inv 16); clearing every held point on a section change (would clear
     lattice anchors through `goToView`, against inv 43). Only a held point ON the previous plane (its section coordinate
     exactly the old `at`, as a cap point's is assigned) is judged, so a slider drag with a lattice point held builds nothing
     (review finding 3). (Found in the build: a separate "skip a `snapPointsFor` point" test
     was redundant with the superset property and could not fail under mutation, so it was dropped for the property's pin.)
8. **Performance.** A slider drag now rebuilds both tools' candidates per frame for the shown parts (the caps are cached,
   `LOCAL_CAPS`; the crossings are a pass over edges). A perf guard in `src/document/capSnaps.perf.test.ts` (MINIMUM of 9,
   inv 50's rule), over the drilled-side and many-part fixtures `sectionPerf.test.ts` uses.

## Non-goals

A new snap colour; cap points on the Plans sheet or drawings; snapping while exploded; any stored field.

## Tests (mutation-checked)

- `capSnaps.test.ts`: a plain box cut across (its four cap corners, on the plane EXACTLY `s.at`); a mortised part cut across the
  mortise (the notch's floor corners present, none inside the void); cut through the depth, parallel to the face (the four
  wall-edge crossings); a round-ended mortise (ring crossings only); a stepped mortise; a bore cut across (centre offered;
  `face-center`); a bore NOT cut (plane past its bottom: no centre); a curved part (no facet crossing offered: every point is
  an `edges` crossing); a turned and a mirrored placement (world points match `sectionCaps`' outline vertices); a leaning
  part (`[]`); a plane at a part's face (deduped against the lattice); flip both ways.
- Store: an edit that keeps a held cap corner keeps it; one that moves it drops it; `setSection` to another `at` drops a
  cap-only anchor (and `tapeAxis`) and keeps a lattice anchor; `goToView` keeps a lattice anchor and drops a cap-only one of
  the section it leaves; the same plane flipped keeps a cap anchor.
- Tools: `moveCandidates` with a section includes the selected/targets' cap points and no hidden part's.

## Browser check (dev server, the user's Chrome)

Tape from a mortise's floor corner in section to the part's face (reads the depth); Tape to a bore's centre on the cut;
Move a part by its cap corner onto another part's corner; slide the section: a cap anchor goes, a lattice anchor stays;
fu 350: markers on the removed side are not offered.

## Found in the browser check

fu 1047: the snap pick's depth tie-break now takes distances within half a pixel (`SCREEN_TIE_PX`), so a cut corner stacked over a
bottom corner in a straight-down view is picked over it (`docs/browser-verification-cap-snaps.md`).
