import { keptHalfSpace, type V3 } from './angleCuts';
import { partGeometry } from './bodies';
import { cutoutFields, jointSpan, localSegments, recessView, spanOf, uvDims } from './curves';
import { builtTenons, onTenonSurface, shoulderAt } from './roundTenons';
import { builtDovetails, dovetailCorners } from './dovetails';
import type { P2 } from './curves';
import { clippedRegion, cutRemovesNothing, reachedRegion, stockProbe } from './cuts';
import type { Point } from './cuts';
import { DIMENSION_ORDER, axisFrame, boardExtents, fromWorldOffset, positionAxisOf, toWorldOffset } from './geometry';
import { hasPlugs } from './plugs';
import type { BandType, Board, Cut, Guide, RectTenon, TapeAxis } from './types';
import { isAnyLine, isGuidePoint } from './types';
import type { AnyLine, GuideLine } from './types';
import { canonicalLine, lineThrough, newLineOf, sameLine, sameNewLine } from './lineModel';
import type { NewLine, Vec3 } from './lineModel';

export { canonicalLine, lineThrough, newLineOf, sameLine, sameNewLine };
export type { NewLine, Vec3 };
import { geometryBoard, shapedPart } from './profiles';
import { builtSwept, keptSection, oneSideCurve, sweptStops } from './sweep';
import { sectionFrame } from './runout';
import { leanMap } from './lean';
import { HOLE_EPS, headsMeet, tiltedHole } from './holes';
import { builtRectTenons, haunchCorners, rectTenonCorners, sectionOf, shoulderPlane, tenonSectionRing } from './rectTenons';
import { hasMortises, mortiseInStock, mortiseLines, onStock } from './mortises';
import { cutEntry, cutMouthT, openNotch, pluggedEnds, stockChecks } from './holeFaults';
import { isThroughSlot, miterSlotLines, miterSlotsOf, slotPrism } from './miterSlots';
import { miterSlotInStock } from './miterSlotFaults';
import { biscuitSlotsOf, faceSlotLines, faceSlotPrism, hasBiscuitSlots } from './biscuitSlots';
import { biscuitSlotInStock } from './biscuitSlotFaults';
import { miterKeyLineSet, miterKeysOf } from './miterKeys';
import { kerfSnaps } from './keySolids';
import { throughSlotSnaps } from './slotSolids';
import { miterKeyInStock } from './miterKeyFaults';

/**
 * What a snap point sits on. Drives the marker's colour, and nothing else —
 * every kind snaps identically.
 */
export type SnapKind = 'corner' | 'edge-mid' | 'face-center' | 'guide' | 'line' | 'line-cross' | 'line-face' | 'offset';

/**
 * What a snap point belongs to.
 *
 * A discriminated union rather than a bare board id — see the snap-move
 * design's §2.3. The guide-points round is the first member to arrive, and it
 * arrived exactly as predicted: a new provider, no change to pickSnapPoint.
 *
 * READ THE TYPE, NOT THE ID. Both members carry `id: string`, so `owner.id`
 * typechecks on the union while meaning two different things. Every consumer
 * that means "this board" must narrow on `owner.type === 'board'` first.
 *
 * `cross` exists only on a line crossing (construction-lines spec §4.2): `id` is
 * the first line in array order, `cross` the second. "Owned by guide G" then
 * means `ownedByGuide`, never `owner.id === G` alone.
 *
 * `board` exists only on a line-face hit (construction-lines-2 spec §3.1): `id` is the line, `board` the part the hit sits
 * on. Owned by the line, so a face hit is never a grab (inv 26); `keepsCandidate` reads `board` to section-filter it.
 */
export type SnapOwner =
  | { type: 'board'; id: string }
  | { type: 'guide'; id: string; cross?: string; board?: string };

export interface SnapPoint {
  kind: SnapKind;
  /** World position, inches. */
  at: [number, number, number];
  owner: SnapOwner;
  /**
   * Only on a stepped tape anchor (`kind: 'offset'`, construction-lines-2 spec §4.2): the ROOT feature point the steps
   * started from, never itself stepped; `owner` is a copy of its owner. How it is judged: see `tapeHover`'s declaration.
   */
  base?: SnapPoint;
}

/**
 * A snap point that belongs to a board — the box lattice and the cut-owned
 * points, which is everything both providers in this module produce.
 *
 * Exists so `grabbed` can be typed as one. The Move tool grabs boards and
 * targets anything (design §3.1), and this is what makes the grab half of that
 * rule CHECKABLE rather than remembered: eight reads in store.ts assume
 * `owner.id` names a board, seven of them are correct only because MoveTool's
 * candidate memo never offers a guide as a grab source, and an invariant
 * enforced two modules away is what the next round breaks. Narrowing the field
 * is the least accidental form available.
 *
 * `tapeAnchor` is deliberately NOT this type. The difference between the two
 * fields is now the documentation of which one can hold a guide.
 */
export type BoardSnapPoint = SnapPoint & { owner: { type: 'board'; id: string } };

/**
 * Whether two picks are the same point, by value.
 *
 * `boardSnapPoints` rebuilds its array on every call, so two picks of the same
 * corner are never reference-equal. This is what lets the hover state be
 * committed to React only when the pick actually changes rather than on every
 * pointermove — the same "re-evaluate continuously, commit only on change"
 * pattern AdaptiveGrid uses for grid tiers.
 *
 * Lives here rather than beside pickSnapPoint because the store needs it too
 * (invariant 24's cut-edit clause) and the store cannot import from viewport.
 * One home, not a re-export from two.
 */
export function sameSnapPoint(a: SnapPoint | null, b: SnapPoint | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.kind === b.kind &&
    a.owner.type === b.owner.type &&
    a.owner.id === b.owner.id &&
    // Two crossings on the same first line differ only in `cross`; two face hits of one line only in `board`.
    (a.owner.type === 'guide' && b.owner.type === 'guide' ? a.owner.cross === b.owner.cross && a.owner.board === b.owner.board : true) &&
    a.at[0] === b.at[0] &&
    a.at[1] === b.at[1] &&
    a.at[2] === b.at[2] &&
    // Two stepped anchors at one position differ only in what they stepped from.
    sameSnapPoint(a.base ?? null, b.base ?? null)
  );
}

/**
 * What a held point is judged by (inv 24): a stepped anchor's base, else the point itself. The stepped position is the
 * base's plus two numbers the user typed, so the base surviving point-precisely means the anchor is still current.
 */
export function heldRoot(p: SnapPoint): SnapPoint {
  return p.base ?? p;
}

/** The part a held point depends on, through `heldRoot`: a board owner's id, a face hit's `board`, else null. */
export function heldBoard(p: SnapPoint): string | null {
  const { owner } = heldRoot(p);
  return owner.type === 'board' ? owner.id : owner.board ?? null;
}

/** A round-ended mortise's two end apexes on one of its rectangles (mouth or exit, fu 898): the midpoints of the two edges whose ends
 *  are rounded, those across the LONGER side (`stadiumRings`' rule: edge 0→1 is `L`, edge 0→3 is `S`). */
function roundApexes(q: readonly (readonly number[])[]): number[][] {
  const mid = (a: number, b: number) => [0, 1, 2].map((k) => (q[a]![k]! + q[b]![k]!) / 2);
  const L = Math.hypot(...[0, 1, 2].map((k) => q[1]![k]! - q[0]![k]!));
  const S = Math.hypot(...[0, 1, 2].map((k) => q[3]![k]! - q[0]![k]!));
  return L >= S ? [mid(1, 2), mid(3, 0)] : [mid(0, 1), mid(2, 3)];
}

/**
 * A board's 26 snap candidates: 8 corners, 12 edge midpoints, 6 face centres.
 *
 * A board is always an axis-aligned box (rotation is one of four quarter turns
 * about Y, posture only names which dimension points up), so the candidates
 * are the 3x3x3
 * lattice of {min, mid, max} on each world axis. The number of axes sitting at
 * `mid` is exactly what names the kind: none is a corner, one is an edge
 * midpoint, two is a face centre — and three is the volume centre, which is
 * skipped. It is the one lattice point with no feature under it to draw a
 * marker against, so an indicator there would appear to hang in mid-air.
 *
 * Holes add their centres (entry face, and exit when through); the mouth withholds lattice points through
 * `stockProbe`.
 *
 * Pure, and derived on demand: nothing about snap points is stored, the same
 * way the cut list, the diagrams and the nesting are derived.
 *
 * Filtered through `stockProbe` too, not just `cutSnapPoints` — added after a
 * browser pass found a rabbet's flush end (`offset === 0`) reaches the
 * board's own surface, so the three mouth positions the cut provider
 * correctly withholds are, by construction, box-lattice points too. This
 * function never consulted `cuts` before that pass, so it kept offering them:
 * markers sitting a quarter-inch out in the air (design §5.1). The one
 * exception is the same one `cutSnapPoints`/`stockProbe` already make: when
 * `boardBodies` is empty (a board its own cuts consumed entirely), all 26
 * stay, because `BoardMesh` still draws a translucent ghost box at the AABB
 * (invariant 21) — the box points sit on a drawn feature even though every
 * cell is empty. That is an explicit `partGeometry(board).bodies.length === 0` check
 * rather than "the filtered set came back empty": a board could in principle
 * have every box point sit in removed stock while stock remains in its
 * middle, and those are not the same condition.
 *
 * A board with no cuts and no angle cuts returns before either check runs any grid arithmetic
 * at all, the same zero-cost guarantee `pocketCells`/`cutSnapPoints` make in
 * their first line. Bodies and edges come from `partGeometry`, cached by board-local geometry:
 * a gizmo drag rebuilds every world part each frame (new objects, new positions), and only the
 * part whose dimensions or cuts changed recomputes them (angle-cuts final review measured
 * ~17 ms per frame for four tapered, mortised legs and four aprons without the cache, ~1 ms
 * with it). `stockProbe` still builds its own cell grid per call — reusing one grid would mean
 * reaching into `cuts.ts`'s private `grid()`, which stays unexported on purpose — and that
 * remainder was measured, not assumed, to be small.
 *
 * `bandTypes`: the document's (fu 783), so a mortise, miter slot, face slot or kerf is judged clean or faulted exactly as it is
 * DRAWN (`holeDrawing`, `BoardMesh` pass them); without them any band reads as meeting it (the deciders' conservative rule).
 */
export function boardSnapPoints(board: Board, bandTypes?: readonly BandType[]): BoardSnapPoint[] {
  const points = preLeanSnapPoints(board, bandTypes);
  // Splayed legs §6.2: built and filtered in the pre-lean placement, where `stockProbe`'s closed spans are exact, then
  // mapped through the lean. Not filtered after `fromWorld`: the inverse's round-trip noise (~1e-15) would drop a point
  // on a face out of a closed span. An unleaned part returns today's array itself.
  const lean = leanMap(board);
  return lean ? points.map((p) => ({ ...p, at: lean.apply(p.at) })) : points;
}

/** `boardSnapPoints` before the lean: today's lattice and feature points, in world inches of the pre-lean placement. */
function preLeanSnapPoints(board: Board, bandTypes?: readonly BandType[]): BoardSnapPoint[] {
  const stored = board;
  board = geometryBoard(board);
  const [ex, ey, ez] = boardExtents(board);
  const [px, py, pz] = board.position;
  // `position` is the min-corner, not the centre — see invariant 2.
  const xs = [px, px + ex / 2, px + ex];
  const ys = [py, py + ey / 2, py + ey];
  const zs = [pz, pz + ez / 2, pz + ez];
  // Annotated as BoardSnapPoint['owner'], not as the wide SnapOwner: the wide
  // annotation would not narrow, and the return type is what would fail.
  const owner: BoardSnapPoint['owner'] = { type: 'board', id: board.id };

  const points: BoardSnapPoint[] = [];
  for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      for (let k = 0; k < 3; k += 1) {
        const mids = (i === 1 ? 1 : 0) + (j === 1 ? 1 : 0) + (k === 1 ? 1 : 0);
        if (mids === 3) continue;
        const kind: SnapKind =
          mids === 0 ? 'corner' : mids === 1 ? 'edge-mid' : 'face-center';
        points.push({ kind, at: [xs[i], ys[j], zs[k]], owner });
      }
    }
  }

  if (board.cuts.length === 0 && board.angleCuts.length === 0 && board.holes.length === 0 && !shapedPart(board) && !hasMortises(board) && !(board.rectTenons && builtRectTenons(board).length > 0) && !hasBiscuitSlots(board)) return points;
  const geometry = partGeometry(board);
  if (geometry.bodies.length === 0) return points;

  // World → part goes through fromWorldOffset: a turn may reverse any
  // horizontal axis, so a world offset is not the part coordinate there.
  const frame = axisFrame(board);
  const touchesStock = stockProbe(board);
  const lattice = points.filter((p) => {
    // Complete only because `axisFrame` is a full permutation of the three dimensions — the cast cannot check it (fu 128).
    const local = {} as Point;
    for (let i = 0; i < 3; i += 1) {
      local[frame[i]!.dim] = fromWorldOffset(board, i, p.at[i]! - board.position[i]!);
    }
    return touchesStock(local);
  });
  // Hole centres (holes spec §3.5, amended): on the entry face, and the exit face when through, kind 'face-center',
  // owned by the board. A centre sits in AIR — a deliberate exception to invariant 16's marker rule: it is the centre
  // of a drawn rim, and the Tape tool measures centre to centre from it. Deduped by distance against the lattice.
  const close = (a: readonly number[], b: readonly number[]) => a.every((v, i) => Math.abs(v - b[i]!) <= 1e-9);
  // A tilted bore's exit centre is where the bit's line meets the exit face (angled holes spec §8): `reach` along the bit.
  for (const h of geometry.holes) {
    // A round tenon's pin (fu 1099 (d), builder check Q6) draws no rim, so no rim's centre.
    if (h.roundMouths) continue;
    const ends = h.through ? [0, h.depth] : [0];
    for (const t of ends) {
      const c = [...h.centre];
      // A TILTED bore entering through its end miter (dowelled miters spec §5): the mouth centre on the plane, `run` (axial)
      // along the bit; a square entering bore's run is along its axis, the line below, as before.
      const te = t === 0 && tiltedHole(h) ? cutEntry(board, h) : null;
      if (te) for (let i = 0; i < 3; i += 1) c[i] = h.centre[i]! + te.run * h.bit[i]!;
      else if (t !== 0 && tiltedHole(h)) for (let i = 0; i < 3; i += 1) c[i] = h.centre[i]! + h.reach * h.bit[i]!;
      else c[DIMENSION_ORDER.indexOf(h.axis)] += h.dir * (t + (t === 0 ? cutMouthT(board, h) : 0));
      const at = placed(board, { length: c[0]!, width: c[1]!, thickness: c[2]! });
      if (!lattice.some((q) => close(q.at, at))) lattice.push({ kind: 'face-center', at, owner });
    }
    // An OPEN notch (open holes spec §5, fu 331): its corners, where the mouth circle and the far one (floor or far face) meet the
    // crossed edge, on the EXACT circle (a held point is a measurement: a tape across the chord reads the true chord). Through,
    // the far ring's two are the far face's notch corners (Claude's call, beside spec §5's stopped floor).
    const edge = openNotch(board, h);
    if (edge) {
      const i = DIMENSION_ORDER.indexOf(edge.dim);
      const j = [0, 1, 2].find((k) => k !== i && k !== DIMENSION_ORDER.indexOf(h.axis))!;
      const e = edge.side === 'min' ? 0 : board[edge.dim];
      const half = Math.sqrt(Math.max(0, h.radius * h.radius - (e - h.centre[i]!) ** 2));
      const a = DIMENSION_ORDER.indexOf(h.axis);
      for (const t of [0, h.depth]) for (const sgn of [-1, 1]) {
        const c = [...h.centre];
        c[i] = e;
        c[j] = h.centre[j]! + sgn * half;
        c[a] = h.centre[a]! + h.dir * t;
        const at = placed(board, { length: c[0]!, width: c[1]!, thickness: c[2]! });
        if (!lattice.some((q) => close(q.at, at))) lattice.push({ kind: 'corner', at, owner });
      }
    }
  }
  // A mortise's mouth (apron tenons spec §5.2): its four corners ('corner', on the drawn rim) and its centre ('face-center',
  // in air — the hole-centre exception to invariant 16: the centre of a drawn outline). Deduped against the lattice.
  // A FAULTED mortise (inv 16): its mouth outline clipped to the stock (`mortiseLines`), the clipped outline's ends offered
  // as its corners, and its centre only when it lies on the stock.
  for (const m of geometry.mortises) {
    const clean = mortiseInStock(board, m.id, bandTypes);
    const lines = clean ? null : mortiseLines(board, m, false);
    // A THROUGH mortise's exit is a drawn mouth too (through-tenons spec §7.2): its four corners and centre, the same way.
    // A STEPPED mortise's mouth (haunched tenons spec §7.2) adds the step's two outer corners (its outline's; none inside the
    // shared edge, which is not drawn); the centre stays the main mouth's.
    const h = m.haunch;
    const outer = h ? (h.mouth[0] === m.mouth[1] ? [h.mouth[1], h.mouth[2]] : [h.mouth[0], h.mouth[3]]) : [];
    for (const ring of m.through ? [m.mouth, m.bottom] : [m.mouth]) {
      const c = [0, 1, 2].map((i) => (ring[0][i]! + ring[1][i]! + ring[2][i]! + ring[3][i]!) / 4);
      // A ROUND-ENDED mortise (fu 898, C4): its two end APEXES (the arcs' midpoints: the rectangle's end edges' midpoints) in place
      // of the corners, which are not on the drawn rim; a faulted one's only where they lie on the stock.
      const corners = m.round ? roundApexes(ring).filter((p) => clean || onStock(board, p))
        : clean ? (ring === m.mouth ? [...ring, ...outer] : ring) : (ring === m.mouth ? [...lines!.mouth, ...lines!.step] : lines!.exit).flat();
      const marks = [...corners.map((q) => [q, 'corner'] as const), ...(clean || onStock(board, c) ? [[c, 'face-center'] as const] : [])];
      for (const [p, kind] of marks) {
        const at = placed(board, { length: p[0]!, width: p[1]!, thickness: p[2]! });
        if (!lattice.some((q) => close(q.at, at))) lattice.push({ kind, at, owner });
      }
    }
  }
  // A miter slot's mouth (splined miters spec §5): its four corners ('corner', on the drawn mouth outline) and its centre
  // ('face-center', the mortise's centre exception to invariant 16: the centre of a drawn outline), never the floor (inside the
  // wood). A FAULTED slot: its mouth clipped to the stock (`miterSlotLines`), the clipped outline's ends, and the centre only
  // when it lies on the stock. Deduped against the lattice. A slot-free part has none.
  for (const s of miterSlotsOf(stored)) {
    const prism = slotPrism(stored, s);
    if (!prism) continue;
    const clean = miterSlotInStock(stored, s, bandTypes);
    const ring = prism.mouth;
    const c = [0, 1, 2].map((i) => (ring[0][i]! + ring[1][i]! + ring[2][i]! + ring[3][i]!) / 4);
    // A THROUGH slot opens into a rectangular cut (through splines spec §4a, inv 16): its corners are the ends of its mouth lines
    // minus the GROWN regions, or in a shaped edge its long mouth lines' (fu 790), and its centre is dropped in air
    // (`throughSlotSnaps`). A stopped slot is byte for byte as before.
    const through = isThroughSlot(s) ? throughSlotSnaps(stored, s, clean, stockChecks(stored).regions) : null;
    const corners = through ? through.corners : clean ? ring : miterSlotLines(stored, s, false).mouth.flat();
    const marks = [...corners.map((q) => [q, 'corner'] as const), ...((clean || onStock(stored, c)) && (!through || through.centre) ? [[c, 'face-center'] as const] : [])];
    for (const [p, kind] of marks) {
      const at = placed(board, { length: p[0]!, width: p[1]!, thickness: p[2]! });
      if (!lattice.some((q) => close(q.at, at))) lattice.push({ kind, at, owner });
    }
  }
  // A FACE biscuit slot's mouth (butt biscuits spec §5): its four corners ('corner', on the drawn mouth outline) and its centre
  // ('face-center'), never the floor or an arc point (inside the wood). A FAULTED slot: its mouth clipped to the stock
  // (`faceSlotLines`), the clipped outline's ends, and the centre only when it lies on the stock. Deduped against the lattice.
  for (const s of biscuitSlotsOf(stored)) {
    const ring = faceSlotPrism(stored, s).mouth;
    const clean = biscuitSlotInStock(stored, s, bandTypes);
    const c = [0, 1, 2].map((i) => (ring[0][i]! + ring[1][i]! + ring[2][i]! + ring[3][i]!) / 4);
    const corners = clean ? ring : faceSlotLines(stored, s, false).mouth.flat();
    const marks = [...corners.map((q) => [q, 'corner'] as const), ...(clean || onStock(stored, c) ? [[c, 'face-center'] as const] : [])];
    for (const [p, kind] of marks) {
      const at = placed(board, { length: p[0]!, width: p[1]!, thickness: p[2]! });
      if (!lattice.some((q) => close(q.at, at))) lattice.push({ kind, at, owner });
    }
  }
  // A miter key kerf's vertices (keyed miters spec §5): the ones on the OUTSIDE face and on the corner's edge (P and S of each end's
  // triangle: drawn wood, inv 16; an eased corner's, `kerfSnaps`, fu 804), never the bottom on the miter face Q (inside a glued joint). A FAULTED kerf: the ends of its lines
  // clipped to the stock (`miterKeyLineSet`), minus those on the Q lines. Deduped against the lattice. A key-free part has none.
  for (const k of miterKeysOf(stored)) {
    const pts: (readonly number[])[] = miterKeyInStock(stored, k, bandTypes)
      ? kerfSnaps(stored, k)
      : miterKeyLineSet(stored, k, false).filter((l) => l.outside).flatMap((l) => l.seg);
    for (const p of pts) {
      const at = placed(board, { length: p[0]!, width: p[1]!, thickness: p[2]! });
      if (!lattice.some((q) => close(q.at, at))) lattice.push({ kind: 'corner', at, owner });
    }
  }
  // A rect tenon's corners (controller ruling, Task 4 fix 1): its section's on the shoulder and the tip, and the shoulder face's
  // outer corners, all body vertices ('corner'), and a haunch strip's eight (fu 762). The end face's lattice points in its waste are already withheld (stockProbe).
  for (const t of builtRectTenons(board)) {
    // A haunch's strip corners too (fu 762): body vertices of the strip beside the tenon (a round tenon has no haunch).
    for (const p of t.ends === 'round' ? roundTenonSnaps(board, t) : [...rectTenonCorners(board, t), ...haunchCorners(board, t)]) {
      const at = placed(board, { length: p[0], width: p[1], thickness: p[2] });
      if (!lattice.some((q) => close(q.at, at))) lattice.push({ kind: 'corner', at, owner });
    }
  }
  // A counterbore's FLOOR centre (counterbores spec §6.2): on the axis at `headDepth` (= its head's reach), beside the mouth
  // centre; the rim of the step is drawn, so the centre is a drawn ring's, in air. A countersink adds nothing.
  // Fu 1085 (plug-drawn spec §7): a PLUGGED counterbore has no floor (it is solid wood, drawn filled), so its floor centre is not
  // offered; its mouth centre and the far face's stay. Judged only when some row is plugged: an unplugged part pays nothing.
  const plugRows = hasPlugs(board);
  const plugChecks = plugRows ? stockChecks(board) : undefined;
  for (const h of geometry.holes) {
    // Heads that meet (fu 1091, heads-meet spec §3): the only floor is the step's annulus, when there is one (a drawn ring's
    // centre, at `at`); equal heads are one smooth wall and a crease is no floor, so neither offers one. Never plugged (faulted).
    const meet = headsMeet(h);
    if (meet) {
      if (meet.step) {
        const c = [...h.centre];
        c[DIMENSION_ORDER.indexOf(h.axis)] += h.dir * meet.at;
        const at = placed(board, { length: c[0]!, width: c[1]!, thickness: c[2]! });
        if (!lattice.some((q) => close(q.at, at))) lattice.push({ kind: 'face-center', at, owner });
      }
      continue;
    }
    const pl = plugRows ? pluggedEnds(board, h, plugChecks) : { head: false, exit: false };
    // A far-side counterbore's floor centre (fu 572, spec §7), as the entry's: on the axis `exit.reach` in from the far face;
    // heads that meet were handled above (fu 1091), so the length test is a guard. Its own guard: the entry may be a countersink.
    if (h.exit && h.head && !pl.exit && !tiltedHole(h) && h.depth - h.head.reach - h.exit.reach > HOLE_EPS) {
      const c = [...h.centre];
      c[DIMENSION_ORDER.indexOf(h.axis)] += h.dir * (h.depth - h.exit.reach);
      const at = placed(board, { length: c[0]!, width: c[1]!, thickness: c[2]! });
      if (!lattice.some((q) => close(q.at, at))) lattice.push({ kind: 'face-center', at, owner });
    }
    if (h.head?.kind !== 'counterbore' || pl.head || tiltedHole(h) || h.head.reach >= h.depth) continue;   // no floor past the far face
    const c = [...h.centre];
    c[DIMENSION_ORDER.indexOf(h.axis)] += h.dir * h.head.reach;
    const at = placed(board, { length: c[0]!, width: c[1]!, thickness: c[2]! });
    if (!lattice.some((q) => close(q.at, at))) lattice.push({ kind: 'face-center', at, owner });
  }
  // Curve points (curves spec §3.5, P5): each arc's ends ('corner'), crown ('edge-mid') and centre ('face-center', which
  // may sit in air — the hole-centre exception to invariant 16: it is the centre of a drawn arc), on both faces square to
  // `through`; a point outside the face rectangle is not offered. Deduped by distance against the lattice.
  // A swept profile's waste (profile runs b1, invariant 16): an arc's end or crown on the profiled face is in it and is not
  // offered (its centre keeps the hole-centre exception). Judged only when the view builds a swept profile, so every other
  // part's marks are byte for byte as before.
  const swept = board.profiles.length > 0 && builtSwept(board).length > 0;
  for (const stored of board.curves) {
    // fu 365 (recesses spec R4, R7): a stored recess snaps through its view (its open face, its ends at the floor).
    const c = recessView(board, stored);
    // A round tenon's view curves (round tenons spec §7) are not curves to the user: its own two points follow.
    if (jointSpan(c)) continue;
    const [u, v] = uvDims(c.through);
    const inFace = (q: P2) => q[0] >= -1e-9 && q[0] <= board[u] + 1e-9 && q[1] >= -1e-9 && q[1] <= board[v] + 1e-9;
    // fu 1154 (a) (square corners spec S9): a square cut-out or pocket has no arcs, so its four corners (each line's start) are
    // its 'corner's; every other curve's lines offer nothing, as before.
    const square = cutoutFields(stored)?.radius === 0;
    for (const s of localSegments(board, c)) {
      // fu 364 (free curves spec F7): a spline's ends ('corner') and its through points ('edge-mid'); never a chord's own end.
      const marks: [P2, SnapKind][] = s.kind === 'arc' ? [[s.a, 'corner'], [s.b, 'corner'], [s.crown, 'edge-mid'], [s.centre, 'face-center']]
        : s.kind === 'spline' ? [...(s.knot ? [[s.a, s.k === 0 ? 'corner' : 'edge-mid'] as [P2, SnapKind]] : []), ...(s.k === s.n - 1 ? [[s.b, 'corner'] as [P2, SnapKind]] : [])]
          : square ? [[s.a, 'corner']] : [];
      if (marks.length === 0) continue;
      for (const [q, kind] of marks) {
        if (!inFace(q)) continue;
        // A stopped profile (P17): marks on an end face only where it runs out through that end; its arc ends sit on the stops.
        const sp = spanOf(c);
        const ts = sp
          ? [...(sp.stopLo ? [] : [0]), ...(sp.stopHi ? [] : [board[c.through]]), ...(kind === 'corner' && sp.floor === undefined ? [...(sp.stopLo ? [sp.lo] : []), ...(sp.stopHi ? [sp.hi] : [])] : [])]
          : [0, board[c.through]];
        for (const t of ts) {
          const local = { [u]: q[0], [v]: q[1], [c.through]: t } as Point;
          if (swept && kind !== 'face-center' && !touchesStock(local)) continue;
          const at = placed(board, local);
          if (!lattice.some((x) => close(x.at, at))) lattice.push({ kind, at, owner });
        }
      }
    }
  }
  // A swept profile's stops (profile runs b2, P17, Q25): at each stop the section's two junction points on the stop plane —
  // (s, t) = (reach, 0) on the broad face and (0, depth) on the side face, `keptSection`'s — are 'corner's, at `at + s·N` in
  // plan and `vFace + vIn·t` through the thickness (`sectionFrame`). Only a stop has frames (`sweptStops`: a loop, an End to
  // end and a B1 station none), so every other part's marks are byte for byte as before. Kept only on stock (invariant 16).
  if (swept) {
    for (const p of builtSwept(board)) {
      const frames = sweptStops(board, p);
      if (frames.length === 0) continue;
      const { reach, depth } = keptSection(board, p);
      const f = sectionFrame(board, oneSideCurve(p));
      for (const fr of frames) {
        for (const [s, t] of [[reach, 0], [0, depth]] as const) {
          const local: Point = { length: fr.at[0] + s * fr.N[0], width: fr.at[1] + s * fr.N[1], thickness: f.vFace + f.vIn * t };
          if (!touchesStock(local)) continue;
          const at = placed(board, local);
          if (!lattice.some((x) => close(x.at, at))) lattice.push({ kind: 'corner', at, owner });
        }
      }
    }
  }
  // A round tenon's two points (round tenons spec §7), 'face-center', on the axis (the section's centre): the TIP's centre,
  // where the axis meets the end face, square or mitered (the tenon's length out from the shoulder), and the shoulder RING's
  // centre, which sits inside the tenon's wood — the hole-centre exception to invariant 16 (the centre of a drawn ring), so
  // it is not put to `touchesStock`. Only a tenon that builds (a faulted one draws no ring). Deduped against the lattice.
  for (const t of builtTenons(stored)) {
    const shoulder = shoulderAt(board, t);
    for (const length of [shoulder, t.end === 'max' ? shoulder + t.length : shoulder - t.length]) {
      const at = placed(board, { length, width: board.width / 2, thickness: board.thickness / 2 });
      if (!lattice.some((x) => close(x.at, at))) lattice.push({ kind: 'face-center', at, owner });
    }
  }
  // A dovetail's drawn socket corners (dovetails spec, Amended 2026-11-29, DC-1; fu 870), 'corner': every corner of every socket
  // outline it draws — a tails part's end-face and floor corners on both faces, a pins part's at both run stations on the
  // outside face (half-blind: the lap plane) and the inside face — on wood by construction (`dovetailCorners`, read off the
  // view curves' own outlines); the sockets are air to `stockProbe`, so the lattice above offers nothing in one. Only a
  // dovetail that builds. Deduped against the lattice.
  for (const d of builtDovetails(stored)) {
    for (const p of dovetailCorners(board, d)) {
      const at = placed(board, p);
      if (!lattice.some((x) => close(x.at, at))) lattice.push({ kind: 'corner', at, owner });
    }
  }
  if (board.angleCuts.length === 0) return lattice;

  // A sloped face's corners (angle-cuts spec §3.6) are the endpoints of drawn edges lying on an angle cut's
  // plane — a marker on a drawn feature (invariant 16's general rule).
  const planes = board.angleCuts.flatMap((c) => { const h = keptHalfSpace(board, c); return h ? [h] : []; });
  const onSlope = (p: Point) => planes.some((h) => Math.abs(h.n[0] * p.length + h.n[1] * p.width + h.n[2] * p.thickness + h.d) <= 1e-9);
  // Dedupe by distance, not by exact key: clipped body vertices carry ~1e-14 noise, so a sloped corner that
  // coincides with a lattice corner would never match its exact coordinates. The first point found wins.
  const near = (a: readonly number[], b: readonly number[]) => a.every((v, i) => Math.abs(v - b[i]!) <= 1e-9);
  // A built tenon's mitered tip is a ring of chords ON the miter's plane: its vertices are the tenon's, not the sloped
  // face's corners (ruling T4b; fix round 1), so they are not offered. Asked only of a tenoned part, so every other part's
  // marks (a curved part with an angle cut included) are as before.
  const tenoned = builtTenons(stored).length > 0;
  for (const [a, b] of geometry.edges) {
    for (const p of [a, b]) {
      if (!onSlope(p)) continue;
      if (tenoned && onTenonSurface(stored, p)) continue;
      const at = placed(board, p);
      if (lattice.some((q) => near(q.at, at))) continue;
      lattice.push({ kind: 'corner', at, owner });
    }
  }
  return lattice;
}

/**
 * A point in the board's own space, in world inches.
 *
 * `position` is the min-corner (invariant 2) and axisFrame says which board
 * dimension runs along each world axis and in which direction, so this is the
 * corner plus toWorldOffset — a bare addition only on an axis the turn does
 * not reverse.
 *
 * Deliberately NOT pointToLocalXYZ or solidWorldBox: both of those return
 * coordinates relative to the board's CENTRE, because BoardMesh hangs solids
 * in a <group> at boardCenter(board). Using either here puts every point off
 * by half the board — which looks entirely plausible in a screenshot, and is
 * why the tests pose the fixture rather than sitting it flat at the origin.
 * Two distinct poses are exercised with hand-derived coordinates (not just
 * one): a second pose with a different axisFrame mapping on all three
 * axes is what actually proves this reads the mapping rather than
 * hard-coding one board's arrangement of it.
 *
 * Exported as the ONE home of the part→world point mapping; `drawing.ts` reads edges through it (plans-sheet spec §2.1).
 */
export function toWorld(board: Board, p: Point): [number, number, number] {
  const at = placed(board, p);
  // Splayed legs §6.1 R1: then the lean, for a leaning part; an unleaned part takes today's mapping alone.
  const lean = leanMap(board);
  return lean ? lean.apply(at) : at;
}

/** The pre-lean placement: the min corner plus `toWorldOffset` on each world axis (invariants 2, 44). */
function placed(board: Board, p: Point): [number, number, number] {
  const frame = axisFrame(board);
  return [0, 1, 2].map(
    (i) => board.position[i]! + toWorldOffset(board, i, p[frame[i]!.dim]),
  ) as [number, number, number];
}

/**
 * A world point in the board's own space: `toWorld`'s inverse, exact for an unleaned part (splayed legs §6.2). The
 * lean's `inverse` first, for a leaning part, then `fromWorldOffset` on each world axis (a turn may reverse any horizontal
 * axis, inv 44). On a leaning part the round trip carries float noise (~1e-15): never feed it to an exact closed-span test where the
 * pre-lean point is to hand (`boardSnapPoints` filters before it maps).
 */
export function fromWorld(board: Board, at: readonly number[]): Point {
  const lean = leanMap(board);
  const q = lean ? lean.inverse([at[0]!, at[1]!, at[2]!]) : at;
  const frame = axisFrame(board);
  // Complete only because `axisFrame` is a full permutation of the three dimensions — the cast cannot check it (fu 128).
  const local = {} as Point;
  for (let i = 0; i < 3; i += 1) local[frame[i]!.dim] = fromWorldOffset(board, i, q[i]! - board.position[i]!);
  return local;
}

/**
 * The up-to-17 points one cut defines, in the board's own space, before any
 * test of whether the stock under them still exists.
 *
 * Two rectangles at the two ends of the cut's depth axis. The FLOOR gets all
 * nine combinations of {min, mid, max} on the position and across axes. The
 * MOUTH — the plane at the board's own surface — gets the eight around its
 * opening, every combination but the centre, which sits in the hole rather
 * than on wood. That is the volume-centre exclusion of design §2.1, one
 * dimension down. A through-cut's two across-end midpoints are on no wood and
 * stockProbe drops them, which is why a dado still offers 15.
 *
 * The exclusion is definitional — it says what a cut OFFERS — and is a
 * separate question from whether stock remains, which stockProbe answers. On a
 * plain dado the two happen to agree (the cells above the mouth's middle row
 * are the cut's own, and empty), but they are not the same rule and neither is
 * a substitute for the other.
 *
 * Kind comes from counting the mids among the two IN-PLANE axes, which is
 * boardSnapPoints' rule applied in the rectangle rather than in the box.
 */
function pointsOfCut(board: Board, cut: Cut): { at: Point; kind: SnapKind }[] {
  // No position axis exists when a cut names one dimension twice, so it
  // defines no rectangle. cutRegion guards the same case for the same reason,
  // and neither may lean on document.ts's validator dropping such a cut on
  // load: a Board built directly can reach here without being validated. It also carries the `as unknown as Point` cast
  // below: with face === across that object would set only two of the three dimensions (fu 128).
  if (cut.face === cut.across) return [];

  const pos = positionAxisOf(cut.face, cut.across);
  // The CLIPPED box: a marker must sit on a feature that is drawn (invariant 16, fu 197).
  const region = clippedRegion(board, cut);
  const [faceLo, faceHi] = region[cut.face];
  // `from` names the surface the cut enters, so the floor is the far side.
  const mouth = cut.from === 'min' ? faceLo : faceHi;
  const floor = cut.from === 'min' ? faceHi : faceLo;

  const spread = (span: readonly [number, number]) => [span[0], (span[0] + span[1]) / 2, span[1]];
  const poss = spread(region[pos]);
  // An undercut cut's floor is wider than its mouth (sliding dovetails spec S2).
  const floors = cut.undercut === undefined ? poss : spread(reachedRegion(board, cut)[pos]);
  const acrosses = spread(region[cut.across]);

  const out: { at: Point; kind: SnapKind }[] = [];
  for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      const mids = (i === 1 ? 1 : 0) + (j === 1 ? 1 : 0);
      const kind: SnapKind =
        mids === 0 ? 'corner' : mids === 1 ? 'edge-mid' : 'face-center';
      // The mouth offers its whole opening except the centre, which sits in
      // the hole. On a stopped cut the stopped ends are wood and their
      // midpoints are real features; on a through-cut those two points sit
      // where the opening meets the board's edge, and stockProbe removes them
      // (pinned: every through-cut offers exactly what it did before stops).
      const planes = i === 1 && j === 1 ? [floor] : [floor, mouth];
      for (const plane of planes) {
        out.push({
          at: {
            [pos]: (plane === floor ? floors : poss)[i],
            [cut.across]: acrosses[j],
            [cut.face]: plane,
          } as unknown as Point,
          kind,
        });
      }
    }
  }
  return out;
}

/**
 * A board's cut-owned snap candidates: up to 17 per cut (15 for a plain through
 * dado), minus any whose stock is gone.
 *
 * The second provider the snap-move design's §2.3 was built for — pickSnapPoint
 * consumes SnapPoint[] and never sees a Board, so this is an addition rather
 * than a change to the picker. The owner stays the BOARD: a shoulder belongs to
 * the part it was cut into, which is what keeps commitSnapMove's ownership
 * guard and MoveTool's self-snap filter working unchanged.
 *
 * A board with no cuts returns immediately without building a grid, so joinery
 * still costs nothing at all for the boards that do not use it — the same
 * guarantee pocketCells makes in its first line.
 */
export function cutSnapPoints(board: Board): BoardSnapPoint[] {
  if (board.cuts.length === 0) return [];
  const touchesStock = stockProbe(board);
  const owner: BoardSnapPoint['owner'] = { type: 'board', id: board.id };
  // `toWorld`'s two steps, the lean's map built once per part rather than once per point.
  const lean = leanMap(board);
  const world = (p: Point) => (lean ? lean.apply(placed(board, p)) : placed(board, p));

  const out: BoardSnapPoint[] = [];
  for (const cut of board.cuts) {
    // A cut a board edit has left removing nothing draws nothing, so it offers
    // nothing (invariant 16). Without this, a cut sitting exactly at the board's
    // end put shoulder points on the end face that stockProbe's closed spans
    // keep, and crossed stops collapsed onto a box corner (follow-up 178).
    if (cutRemovesNothing(board, cut)) continue;
    for (const { at, kind } of pointsOfCut(board, cut)) {
      if (!touchesStock(at)) continue;
      out.push({ kind, at: world(at), owner });
    }
  }
  return out;
}

/**
 * Everything on a board that can be snapped to or from.
 *
 * ONE function rather than two concatenations at the call sites, because
 * MoveTool needs the same set in both branches of its candidate memo and two
 * expressions that agree today are two places for a future rule to disagree
 * (follow-up 113).
 */
export function snapPointsFor(board: Board, bandTypes?: readonly BandType[]): BoardSnapPoint[] {
  return [...boardSnapPoints(board, bandTypes), ...cutSnapPoints(board)];
}

/**
 * One candidate per guide point.
 *
 * The whole of what the guide-points round needed from this module. Boards
 * offer 26 derived points; a guide offers the one position it is.
 */
export function guideSnapPoints(guides: Guide[]): SnapPoint[] {
  return guides.filter(isGuidePoint).map((g) => ({
    kind: 'guide' as const,
    at: [g.at[0], g.at[1], g.at[2]] as [number, number, number],
    owner: { type: 'guide' as const, id: g.id },
  }));
}

/** How close two lines must pass to cross, inches (construction-lines-2 spec §2.4). A pair involving an oblique line only. */
export const CROSS_TOLERANCE = 1e-6;

const AXIS_UNIT: Record<TapeAxis, Vec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

/** A line's unit direction: its axis, or `(to - at)/|to - at|` for an oblique one (spec §2.4). */
export function lineDir(line: NewLine | AnyLine): Vec3 {
  if ('axis' in line && line.axis !== undefined) return AXIS_UNIT[line.axis];
  const to = (line as { to: Vec3 }).to;
  const d: Vec3 = [to[0] - line.at[0], to[1] - line.at[1], to[2] - line.at[2]];
  const n = Math.hypot(d[0], d[1], d[2]);
  return [d[0] / n, d[1] / n, d[2] / n];
}

/**
 * The parameter range, as distance from `line.at` along `lineDir`, of the part of the line inside the box `±extent`
 * (spec §2.5), or null when it misses. An axis line's `at` coordinate on its axis is 0, so its parameter is the world
 * coordinate and the range is the whole box. An oblique line is clipped against the six planes (slab method).
 */
export function lineSpan(line: NewLine | AnyLine, extent: number): [number, number] | null {
  if ('axis' in line && line.axis !== undefined) return [-extent, extent];
  const u = lineDir(line);
  let lo = -Infinity;
  let hi = Infinity;
  for (let i = 0; i < 3; i++) {
    if (u[i] === 0) {
      if (Math.abs(line.at[i]) > extent) return null;
      continue;
    }
    const a = (-extent - line.at[i]) / u[i];
    const b = (extent - line.at[i]) / u[i];
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
  }
  return lo > hi ? null : [lo, hi];
}

/**
 * Where two construction lines meet (construction-lines spec §4.2; oblique lines: construction-lines-2 spec §2.4).
 * Two AXIS lines of different axes agree EXACTLY on the third axis `k`: exact on purpose — a crossing is a point the
 * user can snap to, and an ulp of disagreement means the lines miss. Any pair involving an oblique line crosses when
 * the closest approach is under `CROSS_TOLERANCE`, at the midpoint of that segment (computed, not exact); parallel
 * lines never cross. Each pair is offered once, first in array order as `id`. A crossing with a coordinate beyond
 * ±`extent` is not offered: the lines are drawn only that far, and a marker past their end sits on nothing.
 */
export function lineCrossings(guides: Guide[], extent: number): SnapPoint[] {
  const lines = guides.filter(isAnyLine);
  const out: SnapPoint[] = [];
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const a = lines[i];
      const b = lines[j];
      const at = a.axis !== undefined && b.axis !== undefined ? axisCrossing(a, b) : obliqueCrossing(a, b);
      if (!at || at.some((c) => Math.abs(c) > extent)) continue;
      out.push({ kind: 'line-cross', at, owner: { type: 'guide', id: a.id, cross: b.id } });
    }
  }
  return out;
}

function axisCrossing(a: GuideLine, b: GuideLine): Vec3 | null {
  if (a.axis === b.axis) return null;
  const ia = AXIS_INDEX[a.axis];
  const ib = AXIS_INDEX[b.axis];
  const k = 3 - ia - ib;
  if (a.at[k] !== b.at[k]) return null;
  const at: Vec3 = [0, 0, 0];
  at[ia] = b.at[ia];
  at[ib] = a.at[ib];
  at[k] = a.at[k];
  return at;
}

/** The midpoint of the closest-approach segment of two lines, or null when parallel or further apart than the tolerance. */
function obliqueCrossing(a: AnyLine, b: AnyLine): Vec3 | null {
  const u = lineDir(a);
  const v = lineDir(b);
  const cx = u[1] * v[2] - u[2] * v[1];
  const cy = u[2] * v[0] - u[0] * v[2];
  const cz = u[0] * v[1] - u[1] * v[0];
  const den = cx * cx + cy * cy + cz * cz; // |u × v|², = 1 − (u·v)² for unit directions
  if (Math.sqrt(den) < 1e-12) return null;
  const w: Vec3 = [a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]];
  const bb = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const d = u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
  const e = v[0] * w[0] + v[1] * w[1] + v[2] * w[2];
  const s = (bb * e - d) / den;
  const t = (e - bb * d) / den;
  const p: Vec3 = [a.at[0] + s * u[0], a.at[1] + s * u[1], a.at[2] + s * u[2]];
  const q: Vec3 = [b.at[0] + t * v[0], b.at[1] + t * v[1], b.at[2] + t * v[2]];
  if (!(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < CROSS_TOLERANCE)) return null;
  return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
}

/** The ONE list of guide-owned candidates both the Move and Tape tools offer. */
export function guideCandidates(guides: Guide[], extent: number): SnapPoint[] {
  return [...guideSnapPoints(guides), ...lineCrossings(guides, extent)];
}

/**
 * The line a tape would place (construction-lines spec §3.2; oblique-lines spec §2.1): an axis the user pressed and
 * nothing typed is that axis's line; no axis, nothing typed and a hovered point is the line through the anchor and the
 * hover. Typed text means a distance instead.
 */
export function tapeLineFor(
  anchor: Vec3 | null,
  axis: TapeAxis | null,
  typed: string,
  hover: Vec3 | null,
): NewLine | null {
  if (!anchor || typed.trim() !== '') return null;
  if (axis) return canonicalLine(anchor, axis);
  return hover ? lineThrough(anchor, hover) : null;
}

/** Whether a snap point belongs to guide `id`, as a point or as either line of a crossing, judged on `heldRoot`. */
export function ownedByGuide(p: SnapPoint | null, id: string): boolean {
  if (!p) return false;
  const { owner } = heldRoot(p);
  return owner.type === 'guide' && (owner.id === id || owner.cross === id);
}

/**
 * A position `distance` from `anchor`, along the ray toward `toward`.
 *
 * One subtraction and one scale, and the three things a user might want are
 * NOT three code paths — they are three values of one free parameter:
 *
 *   distance <  |toward - anchor|  ->  between the two points
 *   distance >  |toward - anchor|  ->  past the target, same ray
 *   distance <  0                  ->  backward from the anchor
 *
 * Returns null for a zero-length direction rather than normalising it.
 * Normalising the zero vector yields NaN on every component, and that is not
 * a theoretical case: it is what happens the moment the cursor returns to the
 * point it started on. NaN coordinates would enter the document and pass every
 * downstream check as "a number". Same shape as commitSnapMove's zero-delta
 * guard — a guard with a named failure mode, not defensive habit — except that
 * one prevents a no-op undo entry and this one prevents corrupt geometry.
 *
 * A non-finite `distance` is refused for the same reason: parseLength returns
 * null for unparseable input, but a caller that skipped it must not be able to
 * write Infinity into a position.
 */
export function offsetPoint(
  anchor: [number, number, number],
  toward: [number, number, number],
  distance: number,
): [number, number, number] | null {
  if (!Number.isFinite(distance)) return null;
  const dx = toward[0] - anchor[0];
  const dy = toward[1] - anchor[1];
  const dz = toward[2] - anchor[2];
  const length = Math.hypot(dx, dy, dz);
  if (length === 0) return null;
  const k = distance / length;
  const at: [number, number, number] = [anchor[0] + dx * k, anchor[1] + dy * k, anchor[2] + dz * k];
  // A finite distance can still overflow over a short direction (a 309-digit entry reads as 1e308): a point that is not
  // finite cannot be placed, so it is refused here too, never handed to a guide or the anchor (code review R14).
  return at.every(Number.isFinite) ? at : null;
}

export type { TapeAxis };

const AXIS_INDEX: Record<TapeAxis, 0 | 1 | 2> = { x: 0, y: 1, z: 2 };

/**
 * The point a typed distance runs TOWARD, in either of the tape's two modes.
 *
 * ONE function called from BOTH `TapeTool`'s preview memo and `TapeReadout`'s
 * commit, which is the whole point of its existence. The round-2 guarantee was
 * that the marker and the placement agree by construction rather than by two
 * pieces of code being written to match, and it rested on both paths sharing
 * `offsetPoint`. Axis mode changes what `toward` IS, so if each side computed
 * its own the guarantee would be half true — arithmetic shared, direction not.
 *
 * Locked: the anchor plus one inch along the axis. The length is deliberately
 * exactly 1 and never 0, which is what makes `offsetPoint`'s zero-length
 * refusal unreachable in axis mode — the magnitude is normalised away there, so
 * any non-zero value would do and 1 is the one that reads as a unit vector.
 *
 * Unlocked: the hovered point, which is the round-1 behaviour unchanged.
 *
 * The axis WINS over a hover rather than falling back to it (§5.1). `TapeTool`
 * latches its hover while anchored, so a stale one can sit unreplaced across an
 * arbitrary number of events; a lock that a value the user cannot see can
 * override is not a lock.
 */
export function towardFor(
  anchor: [number, number, number],
  axis: TapeAxis | null,
  hover: [number, number, number] | null,
): [number, number, number] | null {
  if (!axis) return hover;
  // A copy, never a write into the caller's array: `anchor` is `tapeAnchor.at`,
  // read by the readout's distance, by the measuring line and by the commit.
  const out: [number, number, number] = [anchor[0], anchor[1], anchor[2]];
  out[AXIS_INDEX[axis]] += 1;
  return out;
}

/**
 * The axis a keystroke names, or null.
 *
 * Lives beside the type it produces rather than in either of the two keyboard
 * handlers that need it — `App`'s window keydown effect and `TapeReadout`'s own
 * `onKeyDown`, which exists because `isTextEntry` stops the window listener
 * seeing anything once the distance box has focus. Two copies of this mapping
 * that agree today are two places for a future rule to disagree, which is the
 * drift shape follow-up 64 recorded. Same reasoning that puts `canBeginLength`
 * in `units/length.ts` beside the grammar it is derived from.
 */
export function tapeAxisFromKey(key: string): TapeAxis | null {
  const lower = key.toLowerCase();
  return lower === 'x' || lower === 'y' || lower === 'z' ? lower : null;
}

/**
 * A ROUND rect tenon's snap points (round-edged cut tenons spec §7, fu 926): its section's rectangle corners are in AIR on a stadium,
 * so in their place the two APEXES (each rounded end's farthest point along the longer side) and the section CENTRE, on the shoulder
 * and on the tip, then the shoulder face's four outer corners as `rectTenonCorners` gives them (indices 8–11).
 */
function roundTenonSnaps(b: Board, t: RectTenon): V3[] {
  const sh = shoulderPlane(b, t);
  if (!sh) return [];
  const x = (y: number, z: number) => -(sh.n[1] * y + sh.n[2] * z + sh.d) / sh.n[0];
  const ring = tenonSectionRing(b, t);
  const s = sectionOf(b, t);
  const alongWidth = s.width[1] - s.width[0] >= s.thickness[1] - s.thickness[0];
  const key = (p: readonly [number, number]) => (alongWidth ? p[0] : p[1]);
  const lo = ring.reduce((m, p) => (key(p) < key(m) ? p : m)), hi = ring.reduce((m, p) => (key(p) > key(m) ? p : m));
  const centre: [number, number] = [(s.width[0] + s.width[1]) / 2, (s.thickness[0] + s.thickness[1]) / 2];
  const k = t.end === 'max' ? t.length : -t.length;
  const sec = [lo, hi, centre];
  return [
    ...sec.map(([y, z]): V3 => [x(y, z), y, z]),
    ...sec.map(([y, z]): V3 => [x(y, z) + k, y, z]),
    ...rectTenonCorners(b, t).slice(8),
  ];
}
