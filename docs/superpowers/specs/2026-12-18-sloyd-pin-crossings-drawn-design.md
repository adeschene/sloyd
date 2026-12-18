# Sloyd — pin crossings in Plans and the part diagram (fu 1122 D6, with fu 1105's pin bores)

Date: 2026-12-18. Status: APPROVED 2026-12-18 (the user: "Approved, write the plan and build it"). Follows `2026-12-18-sloyd-pin-crossings-design.md` (fu 1122,
DEPLOYED `0b3a5ab6`), whose D6 this is: the user approved that design ("Approved, use your best judgement") and Claude's Q1 call
put Plans and the part diagram in this second round. The user asked for this design and for fu 1105 to be included (2026-12-18).

**fu 1105 is already shipped** (DEPLOYED 2026-12-17, `f1056b0c`: the part diagram draws every drawbore and round socket pin bore
through `pinHoles`). "Including" it here means: the pin bores 1105 put on the part diagram are the diagram's half of D6, and get
the crossing treatment below. Nothing of 1105's own behaviour (which views a pin opens, circles, stopped boxes, no notes) changes.

## Intent

Since fu 1122 the 3D model draws a pin's crossing of its socket or mortise as the bench leaves it: the pin's bore only through
wood, a window in the cavity's wall where the pin goes in and comes out. The two printed readers still draw both walls whole, so
the sheet disagrees with the model the user now sees:

- **Plans** (`holeDrawing.ts`, read by `drawView`): in a view square to the pin, its two silhouette generators run through
  the cavity's air as hidden lines (measured for fu 1122: 1.41" on the round socket fixture, geometry 2 × 0.707"; 0.51" on the
  mortise fixture, geometry 0.50"). The socket's own silhouettes run unbroken across the pin's bore; no line marks where the pin
  meets the cavity.
- **The part diagram** (`diagram.ts` → `PartDiagram.tsx`): the pin's dashed depth box (fu 1105) runs straight across the
  socket's dashed box or the mortise's air; the socket's box walls run unbroken across the pin.

Success: every printed line that today lies in the cavity's air or in the pin's air is gone, the pin's meeting with the
cavity is drawn in Plans, and nothing else on any sheet moves.

## Goals, non-goals, anti-goals

- **Goals:** the two readers above, for every pin `withCrossings` crosses (round sockets square, tilted (staked) or reamed;
  rect mortises plain, round-ended, stepped, paired, staggered pins).
- **Non-goals:** fu 1122's residue (a) (the mesh's wide-pin faceting) and (b) (pins `withCrossings` leaves uncrossed: they draw
  as before, as in the viewport; ask first); section caps (measured right); any decider, fault or word; the cam pair (fu 599)'s
  own drawing; a tenon's pin (its part has no cavity).
- **Anti-goals:** a second judgement of whether a pin crosses (the sheet and the model must never disagree: only a pin carrying
  `crossing` from `partGeometry` is drawn crossed); any change, byte for byte, to a part with no crossing pin
  (`drawingIdentity`, `diagramIdentity`); any change to the exploded isometric's visible-only lines for a clean pin.

## Constraints

- Inv 50: `withCrossings` is THE one home of a pin's crossing; this round reads it, never re-derives a "does it cross".
- Inv 44: every point through the part's one composition (`toWorld`), as `holeDrawingTagged` already does.
- Inv 16 / Plans' rule (`holeDrawingTagged`'s doc): `drawView` decides hidden or seen; this module decides nothing about it.
- Diagram: a part with no pin never calls `partGeometry` beyond what it does today (`diagramIdentity`).
- Drawing only: no schema change, no new words; rollback free.

## Approaches

- **(A) Recommended, and taken: read the crossing `partGeometry` already attaches, solve each printed line against it in the
  one home.** `pinCrossings.ts` gains the line solvers the loops are already made from (a pin generator against the cavity's
  wall; a cavity line against the pin's bore); Plans and the diagram call them. Same numbers as the mesh, no new decider.
- (B) A general 2D clip in `drawView`: every hole line clipped against every hole's air. Catches everything, but touches every
  line of every drawing (identity and perf risk across the whole sheet) and becomes a second, implicit crossing decider.
  Rejected (anti-goal).
- (C) Diagram-only schematic boxes: break the pin's box by the axis-aligned overlap of the two boxes, no solver. Cheap, but
  wrong for tilted and reamed sockets and for the cam formula's √(R² − r²) case, and Plans would still be wrong. Rejected.

## Design

- **E1. Solvers in the one home** (`pinCrossings.ts`, inv 50 amended in all three places):
  - the span along a PIN generator (a line parallel to the pin's bit through a point on its wall) inside the cavity's air: the
    socket's quadratic (`socketLoops`' own, cylinder or reamed cone, square or tilted) or the mortise's two cheek planes
    (`mortiseLoops`' own). `socketLoops`/`mortiseLoops` are re-expressed as this solver at each ring vertex, so the loops and
    the printed breaks can never disagree.
  - the span along a CAVITY line (a socket's silhouette generator, a mortise's edge) inside the pin's bore: a line against the
    pin's cylinder (a pin is square to its part and never reamed).
  - the loops at a caller's segment count (`DRAWING_HOLE_SEGMENTS` = 96 for Plans; the mesh stays at `HOLE_SEGMENTS` = 48), as
    `camLoop(h, n)` is called at both.
  - **A line that misses at its exact offset** (Claude's call, builder check Q3): `withCrossings`' guard is judged at the mesh's
    48 ring vertices, so a printed line between two of them (a silhouette, or a 96-segment loop vertex) may, at a tilted or
    reamed limit, reach past the cavity's span or miss its wall. Per line, never per pin: a root past the cavity's span (mouth
    plane, far end or blind bottom) or the pin's length is clamped to it; a line with no real root is drawn whole. The pin stays
    crossed (no new judgement), and `withCrossings` is not touched. A case at the limit is tested.
  How a pin finds its cavity from `crossing` (today `crossing` holds the loops only) is the builder's (keep a reference, or
  re-pair by row id the way `withCrossings` does); it must reuse `withCrossings`' pairing, never a second one.
- **E2. Plans** (`holeDrawingTagged`):
  - a pin with `crossing`: its wall silhouettes are each drawn as two segments, mouth → entry break and exit break → end (E1's
    pin-generator span, at the silhouette's exact offset, not a ring vertex); its two loops are drawn as closed rims at 96
    segments. A loop on a flat cheek (a mortise) seen edge-on is the ONE segment it projects to (ruling R2, as `squareLines`).
    Each loop is drawn once, by the pin, never again by the cavity.
  - a socket with `windows`: each wall silhouette (square, tilted or reamed path) has E1's in-the-pin's-bore span cut out.
  - a mortise with `windows` (`mortiseDrawingSegments`): unchanged. (Amended at build, 2026-12-18: the draft cut each mortise
    line by E1's span. The mutation that removed the cut survived every fixture, and by construction it must: `withCrossings`
    attaches a crossing only when every loop vertex lies strictly inside its cheek's rectangle, within the flat run of a
    round-ended one, and every mortise line is a cheek's boundary, a silhouette at the end of the flat run, or off the
    cheeks, so none can enter the bore. Dead code, removed, as fu 1105's dead guard was. Claude's call 4 withdrawn.)
  - `visibleOnly` (the exploded isometric): a clean pin's walls are already left out; its loops are left out too (they lie
    inside the hole-free occluder, as a clean cam bolt's `camLoop` is). A faulted pin is never crossed (the deciders and
    `withCrossings`' guard), so nothing new is drawn there.
- **E3. The part diagram** (`buildDiagrams`, `PartDiagram.tsx`):
  - pins keep their 1105 rows (`pinHoles`, keyed `pin:<id>`); a part with a pin row also reads `partGeometry(stored).holes`
    (the gate stays: only parts with a pinned tenon, mortise or socket row) to take each pin's and socket's crossing.
  - a crossing pin's side box: each of its two walls broken over E1's span (in a socket's entry view this is the cam bolt's
    √(R² − r²); across both axes it is ±R; a mortise's the cheek planes). The box's ends are unchanged (a through pin's open
    ends, a stopped pin's bottom).
  - a crossed socket's side box (square, `quad` tilted, or reamed `cone` band): each wall line broken EXACTLY where that line,
    taken back to 3D as the silhouette generator it draws (the `quad`'s and the cone band's walls are `tiltedBand`'s and
    `coneSilhouettes`' generators), runs through the pin's bore (E1's cavity-line solver; Claude's call, builder check Q1: the
    same rule as Plans, never a 2D overlap of the two boxes). A wall the pin's box overlaps on the page but whose generator
    misses the bore is NOT broken (the window is on the wall's near or far side, not on its outline); for a square socket and a
    centred pin this gives ±r in the view across both axes and nothing in the view down the pin. Down the socket's own axis its circle is
    unchanged (the windows are on the wall, not the mouth).
  - a mortise on the diagram is its mouth polygon only; unchanged. Only the pin's box breaks over the mortise's air.
  - representation: a new `DiagramHoleSide` key, `breaks`: per wall, a list of (h, v) point pairs (straight walls and the
    slanted `quad` / cone walls alike), drawn by `PartDiagram.tsx` as the wall with those pieces left out. The cam pair's
    `gap` is left exactly as it is (its tests and byte output untouched); folding it into `breaks` is record-only.
  - the diagram draws no loop line (as the cam pair's diagram draws none: the diagram is schematic, its boxes dashed); the
    breaks alone say the pin opens into the cavity.
- **E4. Unchanged:** every part and drawing with no crossing pin, byte for byte; tenon pins (`roundMouthOnSurface` path);
  section caps; hole notes; faults; the viewport.

## Tests and checks

- `pinCrossings.test.ts`: the solvers agree with the loops (each loop vertex is the pin-generator solver at that ring vertex,
  within 1e-12); a cavity line's span endpoints lie on the pin's cylinder within 1e-9.
- Plans, the measurement as the regression (a new `pinCrossingDrawing.test.ts`): hidden-line length of the pin's silhouettes
  inside the cavity's air → 0 (from 1.41" and 0.51"); socket silhouette length inside the pin's bore → 0; the loops present
  and closed. Cases: square, tilted (the staked stool's seat), reamed socket; plain, round-ended, stepped mortise; a pair and a
  staggered pin; stopped and through. Each mutated red (no break, no loop, the wrong span, the loops at 48).
- `visibleOnly`: a clean crossing pin draws exactly master's lines (no loops).
- Diagram (`diagramPins.test.ts` widened): the pin's box walls have no length inside the cavity in every view; a socket's box
  walls are broken exactly over the pin in the across view and not in the other; a mortise pin breaks between the cheeks. Each
  mutated red.
- `drawingIdentity`, `diagramIdentity`, the cam pair's diagram tests: unchanged and green.
- `npm run build`; full suite in a worktree.
- Browser (dev, the user's Chrome, Claude driving; projects left in place): the "fu 1120 check: stale turn pins" stool's Plans
  sheet (hidden lines on) and the seat's part diagram; a drawbore mortise (a new dev project, since fu 1122's row 4 had none).
  The look is the user's eye.

## Left to the builder

How `crossing` reaches its cavity (E1); helper names; whether the 96-segment loops are computed per drawing call or memoised
(they must not be memoised on the frozen geometry if that changes `partGeometry`'s identity); the renderer's dash phase across
a break.

## Claude's calls (for the user to check)

1. Approach (A) over a generic clip (B) and schematic boxes (C).
2. The diagram draws breaks but no loop line, as the cam pair's diagram does.
3. A new `breaks` key rather than rewriting the cam's `gap`.
4. ~~Mortise lines get the cavity-line clip~~ withdrawn at build: unreachable under the guard (E2, Amended at build).
5. Socket walls on the diagram break by the exact 3D solve, as Plans (builder check Q1).
6. A printed line that misses at its exact offset is clamped or drawn whole, per line (builder check Q3).

**Amended at build (final review, 2026-12-18):** E3's bands are square, tilted `quad`, reamed cone AND the cut-entry band (a bore entering through an end cut, drawn as a slanted `quad`): it takes `breaks` like the others. Its corners run `[mp, fp, fm, mm]`, so wall 0 there is the +r side, the reverse of the box branch; `breaksOf`'s nearer-mouth rule, given `[mp, mm]`, assigns it, so no per-band wall table. Found by the final review (a socket under an end miter kept both walls whole across the pin); pinned by `diagramPins.test.ts` (mutation red).
