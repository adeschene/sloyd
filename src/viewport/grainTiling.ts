import { ShapeUtils, Vector2 } from 'three';
import {
  angleCutValues, axialOffset, axisFrame, boardExtents, bodyPlanes, clipPlan, clipPolygon, CUT_GEOMETRY_KEYS, DIMENSION_ORDER,
  HOLE_EPS, holeBottom, holeInStock, holePieces, pieceRole, holePrism, stockChecks, holeRing, holeRowValues, curveValues, holeTouches, holeTouchesBox, isSheetGood, minusPrism, ringInside, spanToWorldOffset, tiltedHole, toWorldOffset,
  wholeBoard, arcChords, curveOutline, CURVE_SEGMENTS_MAX, CURVE_TOLERANCE, localSegments, SMOOTH_EPS, unionLoops, uvDims,
} from '../document/document';
import type { Board, Body, BodyFace, CurveCut, Hole, LocalArc, P2, Plane, Region, Span, StockChecks, V3 } from '../document/document';
import type { BandType } from '../document/types';
import { pluggedEnds, type PluggedEnds } from '../document/holeFaults';

/** bodyMesh's options: `twins` (TEST-ONLY reference route) and the document's band types, which decide whether a mortise is
 *  CLEAN (`mortiseInStock`: a band strip it reaches is a fault); BoardMesh passes them. */
export interface MeshOpts { twins?: boolean; bandTypes?: readonly BandType[] }
import { faceCover, seamIndex, uncovered } from '../document/seams';
import { geometryBoard, profileValues, shapedPart, sweptProfiles } from '../document/profiles';
import { profileEdgeOf, tenonSurfaceNormal } from '../document/bodies';
import { stadiumNormal } from '../document/hulls';
import { runoutAxis, runoutNormals, sectionFrame, stopAxis, stopRunoutNormals, type StopFrame } from '../document/runout';
import { builtPath } from '../document/profilePath';
import { oneSideCurve, sweptNormals, sweptRunouts, sweptStops } from '../document/sweep';
import { spanOf } from '../document/curves';
import { camGroove, camLoop, headsMeet, mateHole, type CamGroove } from '../document/holes';
import { builtRectTenons, rectTenonValues } from '../document/rectTenons';
import { bodyTenons, tenonValues } from '../document/roundTenons';
import { drawnBottom, drawnMouth, mortiseDrawState, mortiseInStock, mortisePrism, mortiseTouches, mortiseValues, shapeRegion, stepPrism, stepRoles, type MortiseShape } from '../document/mortises';
import { partGeometry } from '../document/bodies';
import { axisDimensions, faceGrainKinds, grainFamily } from './grainFaces';
import type { Dimension, GrainFamily, GrainKind } from './grainFaces';
import { candidates as sortedCandidates, centroidFan, CONFORM_EPS, insertOnEdges, welder } from './conform';
import type { Candidates } from './conform';
import { hasPlugs } from '../document/plugs';

/** A world axis: 0 = X, 1 = Y, 2 = Z. */
type Axis = 0 | 1 | 2;

/**
 * One of a face's two default UV axes: which world axis it runs along, and
 * whether it runs WITH that axis (+1) or against it (-1).
 *
 * THE SIGN IS LOAD-BEARING, and the comment that used to stand here said the
 * opposite: "signs are irrelevant — grain is mirror-symmetric, so all that
 * matters is which axis carries u and which carries v." That is true of a
 * whole board and false of a solid, which is why it survived until joinery
 * met plywood. Reversing an axis maps [0, 1] to [1, 0] — the same full tile,
 * mirrored, and a mirrored tile is still a tile. But `boardUVs` looks a SOLID
 * up in the BOARD's tiling (invariant 17), so a solid's span is a sub-range,
 * and reversing puts that sub-range on the wrong side of the face. Two solids
 * meeting at a split plane then disagree about the v there: a 3/4in plywood
 * panel with a 1/4in dado drew the outer third as v 0.33 -> 0 and the inner
 * two thirds as v 1 -> 0.33, so the shared plane carried v = 0 from one side
 * and v = 1 from the other and the outermost ply landed against the innermost
 * — one double-width light band in the middle of the stack and a part-ply at
 * each edge. Invisible on solid wood, whose figure is near-random; plain on
 * plywood, whose edge texture is a STRUCTURE where position means something.
 *
 * Read off a real BoxGeometry rather than reasoned about, and pinned that way
 * by a test — three.js owns this table, not us.
 */
type UVAxis = [Axis, 1 | -1];

/**
 * Each face's default UV axes, in BoxGeometry's material-group order
 * (+X, -X, +Y, -Y, +Z, -Z). One table, carrying both the axis and its sign:
 * a parallel sign table would be a second thing indexed by face that has to
 * agree with this one.
 */
const FACE_AXES: Array<[UVAxis, UVAxis]> = [
  [[2, -1], [1,  1]], // +X
  [[2,  1], [1,  1]], // -X
  [[0,  1], [2, -1]], // +Y
  [[0,  1], [2,  1]], // -Y
  [[0,  1], [1,  1]], // +Z
  [[0, -1], [1,  1]], // -Z
];

/**
 * The grain dimension ranks first, then the rest in [length, width, thickness]
 * order. Whichever of a face's two in-plane dimensions ranks lower takes the
 * drawn texture's u.
 *
 * That covers all three kinds. Wherever the grain is in the face's plane, u
 * follows it — which is the direction the figure is drawn running. On an end
 * face, where it is not, the fallback order still puts thickness last, so v
 * crosses the thickness and plywood's plies stack the way a sheet's do.
 *
 * With grain along the length this is the old fixed rank, unchanged.
 *
 * That reasoning only holds unmodified for solid wood, where the grain figure
 * is drawn on the board itself. A sheet good's ply stack is a property of the
 * *sheet*, not of the figure on its face — it always spans the sheet
 * thickness, whatever the grain says. So thickness must rank last for sheet
 * goods no matter what. But the veneer figure on the broad face still has to
 * turn with the grain, the same as solid wood's does — that is the whole
 * point of the grain control existing on plywood at all. So a sheet good
 * promotes the grain dimension exactly like solid wood does, but only among
 * the other *two* dimensions, with thickness pinned last: [grain, the other
 * non-thickness dimension, 'thickness'].
 *
 * 'Through thickness' is not offered for sheet goods (see isSheetGood's
 * comment) and is normalised away by validateBoard, so board.grain should
 * never be 'thickness' here for a sheet good — but this function makes itself
 * total by normalizing grain locally instead of relying on that invariant.
 * That way a future refactor cannot break this function from a distance
 * by rearranging where validation happens.
 */
function ranks(board: Board): Record<Dimension, number> {
  // Normalize grain locally: sheet goods never use 'thickness' grain, so if
  // we encounter it on a sheet good, treat it as 'length'. This makes the
  // function total on its own rather than relying on guarantees enforced
  // elsewhere, so it cannot be broken by changes to the validator.
  const g = isSheetGood(board.material) && board.grain === 'thickness' ? 'length' : board.grain;
  const order = isSheetGood(board.material)
    ? [g, DIMENSION_ORDER.find((d) => d !== g && d !== 'thickness')!, 'thickness']
    : [g, ...DIMENSION_ORDER.filter((d) => d !== g)];
  return {
    length: order.indexOf('length'),
    width: order.indexOf('width'),
    thickness: order.indexOf('thickness'),
  };
}

/** One tile spans the whole extent, whatever that extent is. */
const FIT = 'fit';
type Tile = number | typeof FIT;

/**
 * Inches per tile, as [along u, along v].
 *
 * Ends use FIT on both axes so the ring pattern reads as one cross-section
 * rather than a repeating motif. Plywood edges and ends use FIT on v so the
 * drawn ply stack spans the sheet thickness exactly — a 1/2in sheet and a 3/4in
 * sheet each show five plies, which is what they look like.
 */
const TILES: Record<GrainFamily, Record<GrainKind, [Tile, Tile]>> = {
  // face v is 6in, not the more obvious 10-12: with BANDS=16 the cathedral
  // region (where bandOffset can close, see grainLog.bandOffset) only spans
  // roughly the innermost couple of bands either side of the pith line — about
  // an eighth of the tile's v extent. A typical board (5.5in wide) sampling a
  // 10in tile only sees 55% of it, so a random per-board UV offset has a real
  // chance (~33%, measured) of landing a window that misses that region
  // entirely, showing flowing lines with no arch at all. At 6in a 5.5in board
  // sees over 90% of the tile, which is provably enough that no offset can
  // miss the region (it's wider than what could be excluded) — every board
  // shows at least a hint of the figure regardless of its id.
  wood:    { face: [16, 6], edge: [16, 4],   end: [FIT, FIT] },
  plywood: { face: [24, 16], edge: [16, FIT], end: [16, FIT] },
  mdf:     { face: [8, 8],   edge: [8, 8],    end: [8, 8] },
};

/**
 * A fixed tile's inches [along u, along v] (edge banding chunk 2, Q3: a band face's look reads `TILES` directly). Throws on
 * a FIT axis: FIT resolves against a board's extent, which a band face has no business guessing — none of the band looks
 * (wood edge, plywood face, mdf face) uses FIT.
 */
export function tileOf(family: GrainFamily, kind: GrainKind): [number, number] {
  const [u, v] = TILES[family][kind];
  if (u === FIT || v === FIT) throw new Error(`tileOf: ${family} ${kind} is FIT, not a fixed tile`);
  return [u, v];
}

export interface FacePlan {
  kind: GrainKind;
  /** True when the drawn texture must be turned a quarter turn to follow the grain. */
  swap: boolean;
  /** The world axes carrying the drawn texture's u and v, after any swap. */
  axes: [Axis, Axis];
  /**
   * Inches per tile along the drawn u and v.
   *
   * A FIT axis resolves to the BOARD's extent on that axis, which is what
   * makes "show the whole tile" and "tile every N inches" one formula:
   * u = coordinate / tileInches. It is also why a sub-box of a board shows
   * the fraction of the tile it actually occupies — fitting the tile to the
   * sub-box instead would squeeze plywood's whole ply stack into the stock
   * that survived a dado.
   */
  tileInches: [number, number];
  /**
   * Whether each axis (u, v) is FIT. The per-board offset is zeroed on a FIT
   * axis: the whole tile is shown either way, so the offset buys no
   * variation and only shifts the pattern's seam into the middle of the
   * face — exactly what FIT exists to avoid on wood ends and plywood's ply
   * stack.
   */
  fit: [boolean, boolean];
}

export function facePlans(board: Board): FacePlan[] {
  const extents = boardExtents(board);
  const dims = axisDimensions(board);
  const kinds = faceGrainKinds(board);
  const tiles = TILES[grainFamily(board.material)];
  const rank = ranks(board);

  return FACE_AXES.map(([[gu], [gv]], face) => {
    const kind = kinds[face];
    const swap = rank[dims[gv]] < rank[dims[gu]];
    const [du, dv] = swap ? [gv, gu] : [gu, gv];
    const [tu, tv] = tiles[kind];
    return {
      kind,
      swap,
      axes: [du, dv] as [Axis, Axis],
      tileInches: [
        tu === FIT ? extents[du] : tu,
        tv === FIT ? extents[dv] : tv,
      ],
      fit: [tu === FIT, tv === FIT],
    };
  });
}

/** BoxGeometry emits four vertices per face, with these default UVs. */
const CORNERS: Array<[number, number]> = [[0, 1], [1, 1], [0, 0], [1, 0]];

/**
 * The `uv` attribute for one solid of a board: 48 floats, four (u, v) pairs per
 * face in BoxGeometry's own vertex order.
 *
 * UVs are PARENT-RELATIVE. A solid's coordinates are looked up in the board's
 * tiling, not in its own, so the figure runs continuously across a dado instead
 * of restarting at it — which is what makes a cut read as stock removed from
 * one board rather than two boards pushed together. Passing no solid gives the
 * whole board, identical to what this returned before joinery existed.
 *
 * The per-board offset stays the BOARD's (invariant 12) for the same reason. A
 * per-solid offset would break exactly the continuity this exists to get.
 */
export function boardUVs(board: Board, solid: Region = wholeBoard(board)): Float32Array {
  const plans = facePlans(board);
  const frame = axisFrame(board);
  const [ou, ov] = boardUVOffset(board.id);
  const uv = new Float32Array(48);
  let i = 0;
  for (let face = 0; face < plans.length; face += 1) {
    const plan = plans[face];
    const [[, su], [, sv]] = FACE_AXES[face];
    const spans = plan.axes.map((axis) => spanToWorldOffset(board, axis, solid[frame[axis]!.dim])) as [Span, Span];
    for (const [cu, cv] of CORNERS) {
      // Resolve each geometry corner into a fraction that runs WITH its world
      // axis, so that 0 means the span's min and 1 means its max. The span is
      // in world-offset space (spanToWorldOffset), so that holds on every
      // turn. `at` below reads the fraction that way, and three of the box's twelve UV axes run
      // the other way (see FACE_AXES).
      //
      // THIS MUST HAPPEN BEFORE THE SWAP, and that is the half a tidying pass
      // gets backwards. A sign belongs to the pair (face, GEOMETRY axis), not
      // to the drawn u/v — those are the same thing only when swap is false.
      // Flipping after the swap would apply +X's u sign to the drawn v, which
      // is precisely the upright faces the original defect showed on.
      const gu = su > 0 ? cu : 1 - cu;
      const gv = sv > 0 ? cv : 1 - cv;
      const [fu, fv] = plan.swap ? [gv, gu] : [gu, gv];
      const at = (f: number, s: Span, tile: number, off: number, isFit: boolean) =>
        (s[0] + f * (s[1] - s[0])) / tile + (isFit ? 0 : off);
      uv[i++] = at(fu, spans[0], plan.tileInches[0], ou, plan.fit[0]);
      uv[i++] = at(fv, spans[1], plan.tileInches[1], ov, plan.fit[1]);
    }
  }
  return uv;
}

/**
 * A board-local point's world offsets (toWorldOffset on each world axis), memoised per CALL by the point's identity: a
 * fan, an earcut triangulation and a wall share each vertex object among several triangles (Task 11b). The memo lives
 * only as long as one mesh build — never module-level: partGeometry shares one set of points between parts in
 * different poses. Points are never mutated (frozen bodies and rings, or fresh clip output), so identity decides value.
 * The crossing is toWorldOffset's, bound to this board's frame computed once (ruling R12).
 */
function worldOffsets(board: Board): (p: V3) => V3 {
  const frame = axisFrame(board);
  const dims = frame.map((a) => DIMENSION_ORDER.indexOf(a.dim));
  const memo = new Map<V3, V3>();
  return (p) => {
    let w = memo.get(p);
    if (!w) {
      w = [toWorldOffset(board, 0, p[dims[0]!]!, frame), toWorldOffset(board, 1, p[dims[1]!]!, frame), toWorldOffset(board, 2, p[dims[2]!]!, frame)];
      memo.set(p, w);
    }
    return w;
  };
}

/** For a triangle given by its world offsets: null when its area is under 1e-12 (a near-duplicate vertex from clipping
 *  makes such a fan; it is not drawn), else its (unnormalised) normal dotted with `n` — negative means wound against
 *  `n`. Scalars only: it runs once per drawn triangle. */
function facing(w0: V3, w1: V3, w2: V3, n: readonly number[]): number | null {
  const e10 = w1[0] - w0[0]; const e11 = w1[1] - w0[1]; const e12 = w1[2] - w0[2];
  const e20 = w2[0] - w0[0]; const e21 = w2[1] - w0[1]; const e22 = w2[2] - w0[2];
  const c0 = e11 * e22 - e12 * e21; const c1 = e12 * e20 - e10 * e22; const c2 = e10 * e21 - e11 * e20;
  return Math.hypot(c0, c1, c2) / 2 < 1e-12 ? null : c0 * n[0]! + c1 * n[1]! + c2 * n[2]!;
}

/** Per-material vertex streams (each a list of attributes) packed into one typed array per attribute, materials in
 *  BoxGeometry order, an empty material skipped; `groups` counts vertices by the FIRST attribute (positions, 3 each). */
function packGroups(byMaterial: number[][][]): { groups: { start: number; count: number; materialIndex: number }[]; out: Float32Array[] } {
  const attrs = byMaterial[0]!.length;
  const out = Array.from({ length: attrs }, (_, j) => new Float32Array(byMaterial.reduce((s, m) => s + m[j]!.length, 0)));
  const at = new Array<number>(attrs).fill(0);
  const groups: { start: number; count: number; materialIndex: number }[] = [];
  byMaterial.forEach((m, materialIndex) => {
    if (m[0]!.length === 0) return;
    groups.push({ start: at[0]! / 3, count: m[0]!.length / 3, materialIndex });
    m.forEach((xs, j) => { out[j]!.set(xs, at[j]!); at[j]! += xs.length; });
  });
  return { groups, out };
}

type RunoutNormals = ReturnType<typeof runoutNormals>;
/** A stop's run-out normals (profile runs b2, Task 6 fix round 1, I1) → its frame, its profile and the band's path segment at
 *  that end (`sweep`: the path's first chord at end 'lo', its last at 'hi'): the junction's vertices take the BAND's normal. */
const stopJunctions = new WeakMap<RunoutNormals, { fr: StopFrame; profile: string; sweep: number }>();
const runoutMemos = new WeakMap<readonly Body[], Map<string, RunoutNormals | null>>();
/**
 * A part's run-out normals by curve id, memoised on its bodies (final fix F1). Keyed ONLY on a FROZEN bodies array —
 * partGeometry's, shared by every part with one geometryKey, which fixes the dimensions and every curve's values (span
 * included), all runoutNormals reads; the normals are board-local, so the pose is irrelevant. Unfrozen or absent bodies
 * get a fresh map per call: an array that can change is never a memo key.
 */
function runoutMemo(bodies: readonly Body[] | undefined): Map<string, RunoutNormals | null> {
  if (!bodies || !Object.isFrozen(bodies)) return new Map();
  let m = runoutMemos.get(bodies);
  if (!m) { m = new Map(); runoutMemos.set(bodies, m); }
  return m;
}

type SweptNormals = ReturnType<typeof sweptNormals>;
const sweptMemos = new WeakMap<readonly Body[], Map<string, SweptNormals | null>>();
/** A part's swept normals by profile id, memoised on its FROZEN bodies exactly as `runoutMemo` (unfrozen: fresh per call). */
function sweptMemo(bodies: readonly Body[] | undefined): Map<string, SweptNormals | null> {
  if (!bodies || !Object.isFrozen(bodies)) return new Map();
  let m = sweptMemos.get(bodies);
  if (!m) { m = new Map(); sweptMemos.set(bodies, m); }
  return m;
}

/**
 * Whether BoardMesh draws `body` through a BoxGeometry (today's path, byte-for-byte: angle-cuts spec §3.3, holes spec
 * §3.2) rather than bodyMesh: a box no hole reaches, on a part WITHOUT curves. Every body of a curved part goes through
 * bodyMesh, a box cell beside a curve's slices included, so its faces take the slices' vertices (no T-junction, finding 1)
 * and its walls against them drop as seams.
 */
export function drawsAsBox(board: Board, body: Body, holes: readonly Hole[]): body is Body & { box: Region } {
  board = geometryBoard(board);
  // A part with a BUILT rectangular tenon (apron tenons spec §3.2) draws every body through bodyMesh, as a curved part does:
  // its shoulder splits the stock's end face, and a box cell beside it would leave a T-junction.
  return !shapedPart(board) && body.box !== null && !holes.some((h) => holeTouchesBox(h, body.box!))
    && (!board.rectTenons || builtRectTenons(board).length === 0)
    // A mortise (apron tenons spec §5.2) opens the faces it reaches, as a hole does: a body whose box its prism's box meets
    // draws through bodyMesh. A part with no key never looks.
    && (!board.mortises || !mortisesOf(board).some((m) => boxesMeet(shapeRegion(m), body.box!)));
}

/** A ring's centroid: the mean of its vertices (a quadrilateral's four, summed in order as before; a stadium's N). */
function ringCentroid(q: readonly V3[]): V3 {
  if (q.length === 4) return [0, 1, 2].map((k) => (q[0]![k]! + q[1]![k]! + q[2]![k]! + q[3]![k]!) / 4) as V3;
  const c: V3 = [0, 0, 0];
  for (const p of q) for (let k = 0; k < 3; k += 1) c[k] += p[k]!;
  return [c[0] / q.length, c[1] / q.length, c[2] / q.length];
}

const NO_MORTISES: readonly MortiseShape[] = [];
/** A through mortise seen from its exit: the same prism with mouth and bottom swapped, so the exit ring is read as a mouth.
 *  Memoised per shape (identity is compared). A step never reaches the exit (it is blind): the exit view carries none. */
const EXIT_SHAPES = new WeakMap<MortiseShape, MortiseShape>();
function exitShape(m: MortiseShape): MortiseShape {
  let e = EXIT_SHAPES.get(m);
  // A round-ended one's stadium rings swapped too (fu 898), or its exit would open as the rectangle.
  if (!e) { e = { id: m.id, mouth: m.bottom, bottom: m.mouth, through: m.through, ...(m.round ? { round: { mouth: m.round.bottom, bottom: m.round.mouth } } : {}) }; EXIT_SHAPES.set(m, e); }
  return e;
}
/** The part's drawn mortises (`partGeometry`'s), or none without the key: a mortise-free part never reads the cache. */
function mortisesOf(board: Board): readonly MortiseShape[] {
  return board.mortises && board.mortises.length > 0 ? partGeometry(board).mortises : NO_MORTISES;
}
/** Two boxes meet, touching included (HOLE_EPS). */
function boxesMeet(a: Region, b: Region): boolean {
  return DIMENSION_ORDER.every((d) => a[d][0] <= b[d][1] + HOLE_EPS && a[d][1] >= b[d][0] - HOLE_EPS);
}

/**
 * Chunk c1: bodyMesh runs once per BODY (a swept ogee loop: ~313 per rebuild), and rebuilt the part's face plans and arc
 * chords every time. Both are pure functions of a few board fields, so each is kept per board object (the geometry view —
 * a part with profiles — or the stored part itself) together with exactly the fields it reads, and rebuilt when any of
 * them differs: the same inputs give the same plans and chords, so every mesh is byte-for-byte what it was. Neither result
 * is ever mutated by bodyMesh (read by index and by `get`).
 * - facePlans reads the three dimensions, `posture` and `rotation` (axisFrame), `material` and `grain`;
 * - curveChords reads the three dimensions and `curves` (each curve's outline and segments; the array is immutable, as
 *   every reader of the geometry view assumes).
 */
interface PlansMemo { length: number; width: number; thickness: number; posture: Board['posture']; rotation: Board['rotation']; material: string; grain: Board['grain']; plans: FacePlan[] }
const plansMemo = new WeakMap<object, PlansMemo>();
function memoPlans(board: Board): FacePlan[] {
  const m = plansMemo.get(board);
  if (m && m.length === board.length && m.width === board.width && m.thickness === board.thickness && m.posture === board.posture
    && m.rotation === board.rotation && m.material === board.material && m.grain === board.grain) return m.plans;
  const plans = facePlans(board);
  plansMemo.set(board, { length: board.length, width: board.width, thickness: board.thickness, posture: board.posture, rotation: board.rotation, material: board.material, grain: board.grain, plans });
  return plans;
}
interface ChordsMemo { length: number; width: number; thickness: number; curves: readonly CurveCut[]; chords: Map<string, Chord[]> }
const chordsMemo = new WeakMap<object, ChordsMemo>();
function memoChords(board: Board): Map<string, Chord[]> {
  const m = chordsMemo.get(board);
  if (m && m.length === board.length && m.width === board.width && m.thickness === board.thickness && m.curves === board.curves) return m.chords;
  const chords = curveChords(board);
  chordsMemo.set(board, { length: board.length, width: board.width, thickness: board.thickness, curves: board.curves, chords });
  return chords;
}

/**
 * Triangles for one CLIPPED body (angle-cuts spec §3.3): positions relative
 * to the board's centre, UVs from the SAME face plans as boardUVs (invariant
 * 17: board-relative, FIT against the board), grouped by BoxGeometry's
 * material order so the six grain materials apply unchanged.
 *
 * An axis-aligned face takes its own material and plan. A sloped face takes
 * the plan of the world axis its normal is closest to; a tie goes to the axis
 * carrying the cut's `face` dimension, so a 45° miter reads as end grain and a
 * taper as long grain. UVs are read straight off each vertex's world offset
 * along the plan's axes — which is what boardUVs' CORNERS-and-sign dance
 * computes for a box, so the two agree (pinned by test, invariant 35).
 *
 * Holes are cut out of the faces they reach (faceTriangles); a part without
 * holes draws exactly what it drew before.
 *
 * A curved part (curves spec §3.4) also returns `normals`: a face lying on one of an arc's chords takes the RADIAL
 * normal of that arc at each vertex (so the facets shade as one smooth surface, and run into a tangent straight face
 * without a crease), every other face its flat normal. A part without curves returns none — byte-for-byte what it
 * returned before — and BoardMesh computes its normals as it always did — unless it has a TAPERED round tenon (fu 1099 (g))
 * or a ROUND rect tenon (fu 1101): then it returns normals too, the tenon's round surface its true normal at each vertex
 * (`tenonSurfaceNormal`), every other face its flat one. Every body of a curved part drops its seams
 * as a holed body does (`uncovered`): the internal walls on its chord planes and diagonals, and a box cell's walls against
 * the slices, are never drawn. And its faces are conformed (conformedTriangles): the merged mesh is watertight.
 */
export function bodyMesh(board: Board, body: Body, holes: readonly Hole[] = [], bodies?: readonly Body[], opts?: MeshOpts): { positions: Float32Array; uvs: Float32Array; normals?: Float32Array; groups: { start: number; count: number; materialIndex: number }[] } {
  board = geometryBoard(board);
  const plans = memoPlans(board);
  const frame = axisFrame(board);
  const extents = boardExtents(board);
  const [ou, ov] = boardUVOffset(board.id);
  const dimIndex = (d: Dimension) => DIMENSION_ORDER.indexOf(d);
  const offsetOf = worldOffsets(board);
  const curved = shapedPart(board);
  // A tapered round tenon's cone facets (fu 1099 (g)) and a round rect tenon's sides (fu 1101) take the surface's true normal, so
  // each shades as one surface; a part with either returns normals (every other face its flat one), part-level so a banded
  // part's meshes all carry them (bandedMesh).
  const smooth = tenonSurfaceNormal(board);
  const byMaterial: { pos: F32Stream; uv: F32Stream; nor: F32Stream }[] = Array.from({ length: 6 }, () => ({ pos: new F32Stream(), uv: new F32Stream(), nor: new F32Stream() }));
  // A curved part's faces come from curvedPart: seams dropped, vertices welded, and every part vertex lying inside one of
  // their edges inserted when triangulated (conform.ts: no T-junctions between a split curve's slices, or a slice and a
  // box cell beside it). A part without curves never reaches it.
  // Mortises (apron tenons spec §5.2) are hole-like: cut out of the faces they reach, a mortised body's seams dropped.
  const mortises = mortisesOf(board);
  const part = curved && bodies ? curvedPart(board, bodies, holes, opts, mortises) : null;
  const seams = !part && bodies && (holed(body, holes) || mortised(body, mortises)) ? seamIndex(bodies) : null;
  const faces = part?.faces.get(body) ?? (seams ? body.faces.flatMap((f) => uncovered(f, body, seams)) : body.faces);
  const candidates = part?.points ?? null;
  // Chunk c1: the frame's dimension index and sign per world axis read once (the same products as before).
  const i0 = dimIndex(frame[0]!.dim), i1 = dimIndex(frame[1]!.dim), i2 = dimIndex(frame[2]!.dim);
  const s0 = frame[0]!.reversed ? -1 : 1, s1 = frame[1]!.reversed ? -1 : 1, s2 = frame[2]!.reversed ? -1 : 1;
  const toWorld = (local: readonly number[]): V3 => [local[i0]! * s0, local[i1]! * s1, local[i2]! * s2];
  const chordsOf = curved ? memoChords(board) : null;
  // A stopped profile's run-out normals, built per curve on its first run-out face (a part with none never builds one), and
  // shared by every body of the part through partGeometry's frozen bodies (final fix F1: was rebuilt per call, ~48× an ogee).
  const runouts = curved ? runoutMemo(bodies) : new Map<string, RunoutNormals | null>();
  const sweeps = curved ? sweptMemo(bodies) : new Map<string, SweptNormals | null>();
  const runoutOf = (id: string) => {
    if (!runouts.has(id)) {
      const c = board.curves.find((x) => x.id === id);
      runouts.set(id, c ? runoutNormals(board, c) : null);
    }
    return runouts.get(id)!;
  };
  // A swept profile's B1 station run-out (profile runs b1, Task 5): its caps carry the PROFILE's id, which names no view
  // curve, and its two stations may share an end ('hi' on both end sides): the run-out curve is the one of the profile's
  // `sweptRunouts` stopping at that end whose bit axis the face lies nearest. A view curve's id resolves as above, unchanged.
  const runoutFor = (id: string, end: 'lo' | 'hi', verts: readonly V3[], stop: boolean): RunoutNormals | null => {
    if (board.curves.some((x) => x.id === id)) return runoutOf(id);
    const p = board.profiles.find((x) => x.id === id);
    if (!p) return null;
    // Task 7 fix round 3 (N2): a face's KIND picks its cutter set — a b2 stop's run-out face (`stop`) among the stop frames
    // only, any other among the B1 stations' run-outs only — since a stop and a station on one run may share a tag. The
    // nearest axis breaks a tie only within the right set.
    const cs = stop ? [] : sweptRunouts(board, p);
    let best: RunoutNormals | null = null, bestD = Infinity;
    cs.forEach((c, i) => {
      const sp = spanOf(c);
      if (!sp || !(end === 'lo' ? sp.stopLo : sp.stopHi)) return;
      const key = `${id}#${i}`;
      if (!runouts.has(key)) runouts.set(key, runoutNormals(board, c));
      const f = sectionFrame(board, c);
      const a = runoutAxis(board, c, end);
      const v = verts[0]!;
      const d = Math.hypot(v[f.k]! - a.run, v[f.iu]! - a.u);
      if (d < bestD) { bestD = d; best = runouts.get(key)!; }
    });
    // A b2 STOP's run-out (profile runs b2, Task 6): its faces carry the path's FACE-FRAME end, which need not be a2's
    // run-dimension end a B1 station's carries ('lo' on both of stationFrontToBack's), so a stop is matched by its own
    // frame's tag. A part with no stop builds no frame.
    if (stop) sweptStops(board, p).forEach((fr, i) => {
      if (fr.end !== end) return;
      const key = `${id}@stop${i}`;
      if (!runouts.has(key)) {
        const normals = stopRunoutNormals(board, oneSideCurve(p), fr);
        const n = builtPath(board, p)?.chords.length ?? 0;
        stopJunctions.set(normals, { fr, profile: p.id, sweep: fr.end === 'lo' ? 0 : n - 1 });
        runouts.set(key, normals);
      }
      const a = stopAxis(fr);
      const v = verts[0]!;
      const d = Math.hypot(v[0]! - a[0], v[1]! - a[1]);
      if (d < bestD) { bestD = d; best = runouts.get(key)!; }
    });
    return best;
  };
  // A swept face's normals (profile runs b1, Task 5): the true swept surface's (sweptNormals), one per profile per part,
  // memoised with the run-outs' on the frozen bodies (a2 fix F1's rule). A part with no swept profile never builds one.
  const sweptOf = (id: string) => {
    const key = `sweep:${id}`;
    if (!sweeps.has(key)) {
      const p = board.profiles.find((x) => x.id === id);
      sweeps.set(key, p ? sweptNormals(board, p) : null);
    }
    return sweeps.get(key)!;
  };
  // A curved part's holed planes, merged (fu 369): this body draws each plane it was given whole, with its rings cut out.
  const jobs: [BodyFace, V3[][] | null][] = faces.map((f) => [f, null]);
  for (const m of part?.merged.get(body) ?? []) jobs.push([m.face, m.tris]);
  for (const [f, given] of jobs) {
    const n = toWorld(f.n);
    let axis = 0;
    for (let i = 1; i < 3; i += 1) if (Math.abs(n[i]!) > Math.abs(n[axis]!) + 1e-9) axis = i;
    const cut = f.cut ? board.angleCuts.find((c) => c.id === f.cut) : undefined;
    if (cut) {
      const pref = frame.findIndex((a) => a.dim === cut.face);
      if (Math.abs(Math.abs(n[pref]!) - Math.abs(n[axis]!)) <= 1e-9) axis = pref;
    }
    const material = axis * 2 + (n[axis]! > 0 ? 0 : 1);
    const plan = plans[material]!;
    const out = byMaterial[material]!;
    const [a0, a1] = plan.axes;
    const [tu, tv] = plan.tileInches;
    const du = plan.fit[0] ? 0 : ou, dv = plan.fit[1] ? 0 : ov;
    const put = (p: V3) => {
      out.pos.push3(p[0] - extents[0] / 2, p[1] - extents[1] / 2, p[2] - extents[2] / 2);
      out.uv.push2(p[a0]! / tu + du, p[a1]! / tv + dv);
    };
    // The vertex normal stream (curved parts only): the arc this face lies on, if any, gives a radial normal per vertex.
    // A run-out face (profile runs a2) takes the cutter surface's normal (runoutNormals), its arc chosen once from all its
    // vertices, flipped to agree with the face's outward normal; tested BEFORE chordArc — a face near the station projects
    // onto the band's prism chord.
    const ro = chordsOf && f.runout !== undefined && f.curve !== undefined ? runoutFor(f.curve, f.runout, f.verts, f.stop === true) : null;
    const roArc = ro ? ro.arcOf(f.runout!, f.verts) : null;
    const arc = !ro && chordsOf && f.curve !== undefined ? chordArc(chordsOf.get(f.curve), f) : null;
    // T6 fix 1: a run-out face of a STRAIGHT section edge (a bead's quirk wall: a revolved line, a cylinder or cone) takes
    // the revolved edge's normal, so its sectors shade as one surface; tagged faces only, so no other part is touched.
    let line: ((p: readonly number[]) => V3) | null = null;
    const pe = chordsOf && f.runout !== undefined && f.curve === undefined ? profileEdgeOf(f) : null;
    const roLine = pe ? runoutFor(pe.curve, f.runout!, f.verts, f.stop === true) : null;
    if (pe) line = roLine?.lineNormals(f.runout!, f.verts, pe.a, pe.b) ?? null;
    // Task 6 fix round 1 (I1, the controller's ruling): a b2 stop's run-out vertex ON its stop plane (the junction with the
    // band) takes the BAND's normal (sweptNormals, as the band face beside it would: the end segment's), so band and run-out
    // shade as one there, on a curve as on a straight side; every other run-out vertex keeps the revolved normal.
    const jn = (ro && roArc !== null) || line ? stopJunctions.get((ro ?? roLine)!) : undefined;
    const bandFace = jn ? { ...f, sweep: jn.sweep } : null;
    const onJunction = (p: readonly number[]) => {
      const { at, F, N } = jn!.fr;
      const dx = p[0]! - at[0], dy = p[1]! - at[1];
      return Math.abs(F[0] * dx + F[1] * dy) <= 1e-9 && N[0] * dx + N[1] * dy >= -1e-9;
    };
    // Profile runs b1: a swept section face takes the swept surface's normal (already oriented outward).
    const swept = chordsOf && f.sweep !== undefined ? profileEdgeOf(f) : null;
    const sw = swept ? sweptOf(swept.curve) : null;
    const nor = (p: V3) => {
      if (!chordsOf && !smooth) return;
      const cn = smooth ? smooth(f, p) : null;
      if (cn) {
        const w = toWorld(cn);
        out.nor.push3(w[0], w[1], w[2]);
        return;
      }
      const sn = sw ? sw(f, p) : null;
      if (sn) {
        const w = toWorld(sn);
        out.nor.push3(w[0], w[1], w[2]);
        return;
      }
      if ((ro && roArc !== null) || line) {
        const bn = jn && onJunction(p) ? sweptOf(jn.profile)(bandFace!, p) : null;
        if (bn) {
          const w = toWorld(bn);
          out.nor.push3(w[0], w[1], w[2]);
          return;
        }
        const local = line ? line(p) : ro!.normal(f.runout!, p, roArc!);
        if (local[0] * f.n[0] + local[1] * f.n[1] + local[2] * f.n[2] < 0) { local[0] = -local[0]; local[1] = -local[1]; local[2] = -local[2]; }
        const w = toWorld(local);
        out.nor.push3(w[0], w[1], w[2]);
        return;
      }
      if (!arc) { out.nor.push3(n[0], n[1], n[2]); return; }
      const ru = p[arc.iu]! - arc.arc.centre[0];
      const rv = p[arc.iv]! - arc.arc.centre[1];
      const l = Math.hypot(ru, rv);
      const s = (ru * f.n[arc.iu]! + rv * f.n[arc.iv]!) < 0 ? -1 / l : 1 / l;
      const local: V3 = [0, 0, 0];
      local[arc.iu] = ru * s;
      local[arc.iv] = rv * s;
      const w = toWorld(local);
      out.nor.push3(w[0], w[1], w[2]);
    };
    for (const t of given ?? (candidates ? conformedTriangles(f, holes, candidates, mortises) : faceTriangles(f, holes, mortises))) {
      const w0 = offsetOf(t[0]!); const w1 = offsetOf(t[1]!); const w2 = offsetOf(t[2]!);
      const d = facing(w0, w1, w2, n);
      // Near-duplicate vertices from clipping make zero-area fans; emit nothing for them.
      if (d === null) continue;
      put(w0); nor(t[0]!);
      if (d < 0) { put(w2); nor(t[2]!); put(w1); nor(t[1]!); } else { put(w1); nor(t[1]!); put(w2); nor(t[2]!); }
    }
  }
  if (!curved && !smooth) {
    const { groups, out: [positions, uvs] } = packStreams(byMaterial.map((m) => [m.pos, m.uv]));
    return { positions: positions!, uvs: uvs!, groups };
  }
  const { groups, out: [positions, uvs, normals] } = packStreams(byMaterial.map((m) => [m.pos, m.uv, m.nor]));
  return { positions: positions!, uvs: uvs!, normals: normals!, groups };
}

/**
 * Chunk c1: a growable float32 vertex stream for bodyMesh. Storing a number in a Float32Array rounds it to float32 exactly
 * as `Float32Array.prototype.set` rounded the number[] element packGroups copied (ToFloat32 both ways), so streaming each
 * value straight in gives the same bytes without the number arrays.
 */
class F32Stream {
  a = new Float32Array(192);
  n = 0;
  private room(k: number): Float32Array {
    if (this.n + k > this.a.length) {
      const b = new Float32Array(Math.max(2 * this.a.length, this.n + k));
      b.set(this.a.subarray(0, this.n));
      this.a = b;
    }
    return this.a;
  }
  push3(x: number, y: number, z: number): void { const a = this.room(3); a[this.n] = x; a[this.n + 1] = y; a[this.n + 2] = z; this.n += 3; }
  push2(x: number, y: number): void { const a = this.room(2); a[this.n] = x; a[this.n + 1] = y; this.n += 2; }
}

/** packGroups for streams: the same layout (materials in order, an empty one — no positions — skipped, groups counted by
 *  positions) and the same float32 values. */
function packStreams(byMaterial: F32Stream[][]): { groups: { start: number; count: number; materialIndex: number }[]; out: Float32Array[] } {
  const attrs = byMaterial[0]!.length;
  const out: Float32Array[] = [];
  for (let j = 0; j < attrs; j += 1) { let total = 0; for (const m of byMaterial) total += m[j]!.n; out.push(new Float32Array(total)); }
  const at = new Array<number>(attrs).fill(0);
  const groups: { start: number; count: number; materialIndex: number }[] = [];
  byMaterial.forEach((m, materialIndex) => {
    if (m[0]!.n === 0) return;
    groups.push({ start: at[0]! / 3, count: m[0]!.n / 3, materialIndex });
    m.forEach((xs, j) => { out[j]!.set(xs.a.subarray(0, xs.n), at[j]!); at[j]! += xs.n; });
  });
  return { groups, out };
}

/**
 * A curved part's face as triangles with no T-junction (whole-branch review, finding 1): every part vertex lying inside
 * one of its edges inserted (`insertOnEdges`) and the polygon fanned from its centroid. A face that takes no vertex is
 * fanned as it always was. A face a hole reaches is normally not here: its plane is merged (curvedPart, fu 369). One
 * that is — a plane a faulted hole reaches, or whose rings overlap — keeps faceTriangles' path unchanged, T-junctions
 * and all (the accepted residue: a faulted hole is drawn approximately).
 */
function conformedTriangles(f: BodyFace, holes: readonly Hole[], candidates: Candidates, mortises: readonly MortiseShape[] = NO_MORTISES): V3[][] {
  // A face a mortise reaches (apron tenons spec §5.2), with or without holes: conformed FIRST (the part's vertices on its edges
  // inserted, as below), then faceTriangles' path with the mouth and any rings as holes, so it meets its neighbours vertex for
  // vertex (a round-tenoned leg's side face takes the tenon's slices' vertices; measured: 5 unmatched edges without the
  // insertion, with or without a pin on the face). Normally such a plane is merged (mergeHoledPlanes); this is the rest.
  if (mortises.length > 0 && mortises.some((m) => mortiseTouches(m, f.verts))) {
    const poly = insertOnEdges(f.verts, f.n, candidates);
    return faceTriangles(poly === f.verts ? f : { ...f, verts: [...poly] }, holes, mortises);
  }
  if (cuttingPieces(holes).some((h) => holeTouches(h, f.verts))) return faceTriangles(f, holes, mortises);
  const poly = insertOnEdges(f.verts, f.n, candidates);
  return poly === f.verts ? faceTriangles(f, holes) : centroidFan(poly);
}

/**
 * A curved part's drawn faces, per body, and the vertices its faces conform to (whole-branch review, finding 1): every
 * body's faces minus the seams other bodies cover (`faceCover`: `uncovered`'s remainder, or nothing for an exact twin, for EVERY
 * body of the part — a box cell beside the slices included), each vertex WELDED to one representative (conform.ts' welder), and the representatives of every drawn
 * face's vertices — a seam remainder's new corners included, since a neighbour's edge in another plane may pass through
 * one. Built once per FROZEN bodies array (partGeometry's) and kept by its identity, as seamIndex is: bodyMesh runs once
 * per body, so building it per call would be quadratic. An unfrozen array is built afresh (invariant 50's rule).
 * The TEST-ONLY reference route (`twins: false`) is memoised separately (`referenceParts`), never mixed with the default.
 * Chunk c2: the seams come from faceCover (document/seams.ts), an exact twin pair dropped without subtraction.
 */
interface CurvedPart { holes: readonly Hole[]; bandTypes?: readonly BandType[]; clean: string; faces: Map<Body, BodyFace[]>; points: Candidates; merged: Map<Body, MergedPlane[]> }
const curvedParts = new WeakMap<readonly Body[], CurvedPart>();
const referenceParts = new WeakMap<readonly Body[], CurvedPart>();
function curvedPart(board: Board, bodies: readonly Body[], holes: readonly Hole[], opts?: MeshOpts, mortises: readonly MortiseShape[] = NO_MORTISES): CurvedPart {
  // The TEST-ONLY reference route (`twins: false`) has its own memo, so it is built once per part, never mixed with the default.
  const memo = opts?.twins === false ? referenceParts : curvedParts;
  const hit = memo?.get(bodies);
  // A mortised part's merged planes read which mouths are CLEAN (`mortiseInStock`), which reads the band types and the PART:
  // its bands, its faulted tenons and dovetails, none of them in `geometryKey`, so twins sharing these bodies can differ
  // (code review R7). The decision itself is part of the key.
  const clean = mortises.map((m) => (mortiseInStock(board, m.id, opts?.bandTypes) ? '1' : '0')).join('');
  if (hit && hit.holes === holes && hit.clean === clean && (mortises.length === 0 || hit.bandTypes === opts?.bandTypes)) return hit;
  // Chunk c2 (stage 2): each face's remainder from faceCover — an exact twin draws nothing without minusCover.
  const cover = faceCover(bodies, opts);
  const { points, canon } = welder();
  const faces = new Map<Body, BodyFace[]>();
  for (const body of bodies) {
    faces.set(body, body.faces.flatMap((f) => cover.remains.get(f)!).map((f) => {
      const verts = f.verts.map(canon);
      return verts.every((p, i) => p === f.verts[i]) ? f : { ...f, verts };
    }));
  }
  const cands = sortedCandidates(points);
  const merged = holes.length > 0 || mortises.length > 0
    ? mergeHoledPlanes(board, bodies, holes, faces, cands, canon, mortises, opts?.bandTypes) : new Map<Body, MergedPlane[]>();
  const part = { holes, ...(mortises.length > 0 ? { bandTypes: opts?.bandTypes } : {}), clean, faces, points: cands, merged };
  if (memo && Object.isFrozen(bodies)) memo.set(bodies, part);
  return part;
}

/**
 * fu 369: a split curve cuts a part's broad faces into coplanar strips, so a bore's mouth nearly always straddles a seam
 * between two of them — faceTriangles' disjoint-convex fallback then wedge-splits every strip it crosses, and neither the
 * wedges' corners nor the strips' T-junctions match the neighbouring strip or the wall's rim: pinholes, and most of the
 * rebuild (51 ms of mesh for an arched side with two pin rows, measured). So each plane a CLEAN hole (holeInStock) opens
 * into — its entry plane, and a through hole's exit plane — is drawn as ONE region: its drawn faces' union (unionLoops,
 * chained into loops; counter-clockwise loops are outer boundaries, clockwise ones inner), triangulated with every ring
 * on it as a hole (the SAME ring vertices the wall uses, so the rim matches exactly), each triangle then conformed to the
 * part's vertices (earcut drops collinear points, and the union drops the strips' corners along a straight run: both
 * come back as insertions, so the plane's edges meet its neighbours' vertex for vertex). A plane whose region cannot be
 * trusted is left to the per-face path: a faulted hole reaching any face on it, rings that overlap (ruling R4's test;
 * holeInStock does not judge meets-hole), or a ring not strictly inside one outer loop and outside its inner ones (a
 * clean hole's mouth always is — no breaks-out, no off-flat — so that guard is defensive; no fixture reaches it). The merged plane is drawn by the first body,
 * in body order, owning one of its faces; its faces are dropped from every body's list.
 */
interface MergedPlane { face: BodyFace; tris: V3[][] }
function mergeHoledPlanes(board: Board, bodies: readonly Body[], holes: readonly Hole[], faces: Map<Body, BodyFace[]>, cands: Candidates, canon: (p: V3) => V3, mortises: readonly MortiseShape[] = NO_MORTISES, bandTypes?: readonly BandType[]): Map<Body, MergedPlane[]> {
  const out = new Map<Body, MergedPlane[]>();
  const checks = stockChecks(board);
  const clean = new Set(holes.filter((h) => holeInStock(board, h, checks)));
  // A headed hole reaches faces through its pieces (counterbores spec §6.1): the faulted test reads every piece.
  const faulted = cuttingPieces(holes.filter((h) => !clean.has(h)));
  // Every plane a clean hole opens into: axis, outward sign, coordinate, and the holes on it.
  const planes: { a: number; sign: number; at: number; holes: Hole[]; mouths: MortiseShape[] }[] = [];
  const planeOf = (a: number, sign: number, at: number) => {
    let p = planes.find((q) => q.a === a && q.sign === sign && Math.abs(q.at - at) <= CONFORM_EPS);
    if (!p) { p = { a, sign, at, holes: [], mouths: [] }; planes.push(p); }
    return p;
  };
  // A CLEAN mortise's mouth (apron tenons spec §5.2) opens into its entry plane as a ring does: the plane is merged with the
  // mouth as one more hole, its OWN corners (the walls'). The plane: the axis on which the four corners agree, outward
  // away from the bottom.
  for (const m of mortises) {
    if (!mortiseInStock(board, m.id, bandTypes)) continue;
    const a = [0, 1, 2].find((k) => m.mouth.every((p) => p[k] === m.mouth[0][k]));
    if (a === undefined) continue;
    planeOf(a, Math.sign(m.mouth[0][a]! - m.bottom[0][a]!), m.mouth[0][a]!).mouths.push(m);
    // A THROUGH mortise opens its exit plane likewise, as a mouth of its own: the exit ring in the mouth's slot,
    // outward the other way. Memoised per shape, so the identity checks below hold.
    if (m.through) planeOf(a, Math.sign(m.bottom[0][a]! - m.mouth[0][a]!), m.bottom[0][a]!).mouths.push(exitShape(m));
  }
  for (const h of clean) {
    const a = DIMENSION_ORDER.indexOf(h.axis);
    // A headed hole's entry plane opens on its HEAD piece (radius R) and a through exit on its EXIT piece when it has one
    // (fu 572, radius R₂), else its BORE piece (counterbores spec §6.1); each step lies inside the wood. A headless hole is
    // its own one piece. The entry head is `ps[0]` by design (holePieces keeps it first); the exit piece is found by role.
    const ps = holePieces(h);
    planeOf(a, -h.dir, h.centre[a]!).holes.push(ps[0]!);
    // The exit face, `reach` axially from the mouth (a square hole's reach IS its depth).
    if (h.through) planeOf(a, h.dir, h.centre[a]! + h.dir * h.reach).holes.push(ps.find((p) => pieceRole(p) === 'exit') ?? ps.find((p) => pieceRole(p) === 'bore')!);
  }
  for (const pl of planes) {
    const { a } = pl;
    const [u, v] = [0, 1, 2].filter((k) => k !== a) as [number, number];
    const members: { body: Body; f: BodyFace }[] = [];
    for (const body of bodies) {
      for (const f of faces.get(body) ?? []) {
        if (Math.abs(f.n[a]! - pl.sign) <= HOLE_EPS && Math.abs(f.verts[0]![a]! - pl.at) <= CONFORM_EPS) members.push({ body, f });
      }
    }
    if (members.length === 0) continue;
    // Only a faulted hole can reach a plane it does not open into: a clean one's wall meets no face (touching is a
    // breaks-out), and its own planes are the ones it is listed on.
    if (faulted.some((h) => members.some(({ f }) => holeTouches(h, f.verts)))) continue;
    // A plane any OTHER mortise reaches (faulted, or a wall crossing it) is left to the per-face path (apron tenons spec §5.2).
    if (mortises.length > 0 && mortises.some((m) => !pl.mouths.includes(m) && !pl.mouths.includes(exitShape(m)) && members.some(({ f }) => mortiseTouches(m, f.verts)))) continue;
    // Each ring's disc on this plane (ringDisc: a square hole's own centre and radius; a tilted bore's ellipse centre on
    // THIS plane — a through exit sits off the mouth's — and a radius holding the ellipse).
    const ts = pl.holes.map((h) => axialOffset(h, { n: members[0]!.f.n, verts: members[0]!.f.verts }));
    if (ts.some((t) => t === null)) continue;
    // A mouth's disc: its centroid and its farthest corner (holding the parallelogram).
    // A stepped mortise's ring is its whole opening (`mouthRing`: main and step mouths as one quadrilateral); a round-ended one's
    // its stadium (`drawnMouth`, fu 898).
    const discs = [...pl.holes.map((h, i) => ringDisc(h, ts[i]!)), ...pl.mouths.map((m): [V3, number] => {
      const q = drawnMouth(m);
      const c = ringCentroid(q);
      return [c, Math.max(...q.map((p) => Math.hypot(p[u]! - c[u]!, p[v]! - c[v]!)))];
    })];
    const rings: V3[][] = [...pl.holes.map((h, i) => holeRing(h, ts[i]!)), ...pl.mouths.map((m) => drawnMouth(m) as V3[])];
    const nHoles = pl.holes.length;
    // fu 451: a tilted bore's ring is judged exactly where its disc meets another's.
    const tiltedAt = (k: number) => k < nHoles && tiltedHole(pl.holes[k]!);
    if (!ringsClear(discs, rings, tiltedAt, u, v)) continue;
    // Pieces wound counter-clockwise in (u, v), as unionLoops wants.
    const area2 = (poly: readonly V3[]) => poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]!; return s + p[u]! * q[v]! - q[u]! * p[v]!; }, 0);
    const pieces = members.map(({ f }) => (area2(f.verts) < 0 ? [...f.verts].reverse() : f.verts));
    const loops = chainLoops(unionLoops(pieces, a), canon);
    if (!loops) continue;
    const outer = loops.filter((l) => area2(l) > 0);
    const inner = loops.filter((l) => area2(l) < 0);
    const inside = (p: V3, loop: readonly V3[]) => {
      let c = false;
      for (let i = 0, j = loop.length - 1; i < loop.length; j = i, i += 1) {
        const pi = loop[i]!, pj = loop[j]!;
        if ((pi[v]! > p[v]!) !== (pj[v]! > p[v]!) && p[u]! < ((pj[u]! - pi[u]!) * (p[v]! - pi[v]!)) / (pj[v]! - pi[v]!) + pi[u]!) c = !c;
      }
      return c;
    };
    const home = (p: V3) => {
      const hits = outer.filter((l) => inside(p, l));
      return hits.length === 1 ? hits[0]! : null;   // nested islands: left to the per-face path
    };
    // A ring is clear of every loop when its centre is inside its outer loop, outside every inner one, and farther than
    // its radius (+ HOLE_EPS) from every loop edge: the ring's vertices lie on (a tilted bore's: within) that circle.
    const clear = (c: V3, r: number, loop: readonly V3[]) => loop.every((a, i) => {
      const b = loop[(i + 1) % loop.length]!;
      const du = b[u]! - a[u]!, dv = b[v]! - a[v]!;
      const t = Math.max(0, Math.min(1, ((c[u]! - a[u]!) * du + (c[v]! - a[v]!) * dv) / (du * du + dv * dv)));
      return Math.hypot(c[u]! - a[u]! - t * du, c[v]! - a[v]! - t * dv) > r + HOLE_EPS;
    });
    // A mouth (a convex quadrilateral) is judged EXACTLY, not by its disc (a long, narrow mouth's disc reaches far past it): its
    // corners strictly inside one outer loop, outside every inner one, each more than HOLE_EPS from every loop edge, and no loop
    // vertex inside or on it. A straight loop edge cannot then cross it (it would leave a corner on the far side). Any CONVEX
    // ring is judged so: a tilted bore's drawn ring too, where its disc is not clear (fu 451).
    const convexHome = (q: readonly V3[]) => {
      const l = home(q[0]!);
      if (!l || q.some((p) => home(p) !== l || inner.some((i) => inside(p, i)))) return null;
      const far = (p: V3, loop: readonly V3[]) => clear(p, 0, loop);
      if (!q.every((p) => far(p, l) && inner.every((i) => far(p, i)))) return null;
      // Inside or on the convex ring (a quadrilateral, or a round-ended mortise's stadium, fu 898): on the inner side of every edge,
      // the inner side read from a vertex off that edge (the next-but-one; a stadium's straight run has collinear vertices, so the
      // first vertex not on the edge's line).
      const inQuad = (p: V3) => q.every((a, i) => {
        const b = q[(i + 1) % q.length]!;
        const side = (x: V3) => (b[u]! - a[u]!) * (x[v]! - a[v]!) - (b[v]! - a[v]!) * (x[u]! - a[u]!);
        let o = 0;
        for (let k = 2; k < q.length && o === 0; k += 1) { const s = side(q[(i + k) % q.length]!); if (Math.abs(s) > 1e-12) o = s; }
        return side(p) * Math.sign(o) >= -HOLE_EPS;
      });
      return [l, ...inner].some((loop) => loop.some(inQuad)) ? null : l;
    };
    const ringHome = discs.map(([c, r], k) => {
      if (k >= nHoles) return convexHome(drawnMouth(pl.mouths[k - nHoles]!));
      const l = home(c);
      const byDisc = l && !inner.some((i) => inside(c, i)) && clear(c, r, l) && inner.every((i) => clear(c, r, i)) ? l : null;
      return byDisc ?? (tiltedAt(k) ? convexHome(rings[k]!) : null);
    });
    if (ringHome.some((l) => l === null)) continue;
    const tris: V3[][] = [];
    const flat = (p: V3) => new Vector2(p[u], p[v]);
    for (const l of outer) {
      const holesIn = [...inner.filter((i) => home(i[0]!) === l), ...rings.filter((_, k) => ringHome[k] === l)];
      const all = [...l, ...holesIn.flat()];
      // Loop vertices (outer, then inner) come before the rings in `all`: a part vertex can lie only on an edge between
      // two of them — the plane meets the rest of the part only along its loops — so only such a triangle is conformed.
      const onLoop = l.length + holesIn.slice(0, holesIn.length - rings.filter((_, q) => ringHome[q] === l).length).reduce((n, h) => n + h.length, 0);
      for (const [i, j, k] of ShapeUtils.triangulateShape(l.map(flat), holesIn.map((r) => r.map(flat)))) {
        const t = [all[i!]!, all[j!]!, all[k!]!];
        const loops = (i! < onLoop ? 1 : 0) + (j! < onLoop ? 1 : 0) + (k! < onLoop ? 1 : 0);
        if (loops < 2) { tris.push(t); continue; }
        const poly = insertOnEdges(t, members[0]!.f.n, cands);
        if (poly === t) tris.push(t); else tris.push(...centroidFan(poly));
      }
    }
    const drop = new Set(members.map(({ f }) => f));
    for (const body of bodies) { const fs = faces.get(body); if (fs?.some((f) => drop.has(f))) faces.set(body, fs.filter((f) => !drop.has(f))); }
    const first = members[0]!;
    const list = out.get(first.body) ?? [];
    list.push({ face: { n: first.f.n, verts: outer[0] ?? first.f.verts }, tris });
    out.set(first.body, list);
  }
  return out;
}

/** Directed boundary stretches chained into closed loops, every corner WELDED to the part's vertex there (canon); null
 *  when they do not close (a stretch with no successor) — the caller then leaves the plane to the per-face path. */
function chainLoops(segments: [V3, V3][], canon: (p: V3) => V3): V3[][] | null {
  const from = new Map<V3, number[]>();
  const segs = segments.map(([p, q]) => [canon(p), canon(q)] as [V3, V3]).filter(([p, q]) => p !== q);
  segs.forEach(([p], k) => { const l = from.get(p); if (l) l.push(k); else from.set(p, [k]); });
  const used = new Uint8Array(segs.length);
  const loops: V3[][] = [];
  for (let s0 = 0; s0 < segs.length; s0 += 1) {
    if (used[s0]) continue;
    const loop: V3[] = [];
    let k = s0;
    for (;;) {
      used[k] = 1;
      loop.push(segs[k]![0]);
      const end = segs[k]![1];
      if (end === segs[s0]![0]) break;
      const next = (from.get(end) ?? []).find((j) => !used[j]);
      if (next === undefined) return null;
      k = next;
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

/** One arc chord of a curve, in board-local (u, v), with the arc it is a chord of and the u/v dimension indices. */
interface Chord { a: P2; b: P2; arc: LocalArc; iu: number; iv: number }

/**
 * Every curve's arc chords (curves spec §3.4), by curve id — the outline's own chord points (curveOutline), so a chord
 * face's vertices are these numbers. Built once per board object (memoChords).
 */
function curveChords(board: Board): Map<string, Chord[]> {
  const out = new Map<string, Chord[]>();
  for (const c of board.curves) out.set(c.id, chordsOfCurve(board, c));
  return out;
}

function chordsOfCurve(board: Board, c: CurveCut): Chord[] {
  const [u, v] = uvDims(c.through);
  const iu = DIMENSION_ORDER.indexOf(u);
  const iv = DIMENSION_ORDER.indexOf(v);
  const o = curveOutline(board, c);
  const chords: Chord[] = [];
  let at = 0;
  // The outline lists each segment's start, then (for an arc) its interior chord points: an arc's chords are the
  // outline edges at..at + n - 1 (curvePlan's walk).
  for (const s of localSegments(board, c)) {
    if (s.kind === 'line') { at += 1; continue; }
    const n = arcChords(s, CURVE_TOLERANCE, CURVE_SEGMENTS_MAX);
    for (let k = 0; k < n; k += 1) chords.push({ a: o.pts[at + k]!, b: o.pts[(at + k + 1) % o.pts.length]!, arc: s, iu, iv });
    at += n;
  }
  return chords;
}

/**
 * The chord a face lies on, if any: every vertex's (u, v) within SMOOTH_EPS of that one chord SEGMENT. A face tagged
 * with the curve but not on a chord (an internal wall on a chord plane's extension, a diagonal) gets null — its flat
 * normal. Not the centroid's distance to the circle: a chord face's centroid sits up to a sagitta inside it, and a
 * chord face clipped by another cut has vertices inside the chord, off the circle.
 */
function chordArc(chords: readonly Chord[] | undefined, f: BodyFace): Chord | null {
  if (!chords) return null;
  const near = (p: V3, ch: Chord) => {
    const pu = p[ch.iu]!; const pv = p[ch.iv]!;
    const du = ch.b[0] - ch.a[0]; const dv = ch.b[1] - ch.a[1];
    const t = Math.max(0, Math.min(1, ((pu - ch.a[0]) * du + (pv - ch.a[1]) * dv) / (du * du + dv * dv)));
    return Math.hypot(pu - ch.a[0] - t * du, pv - ch.a[1] - t * dv) <= SMOOTH_EPS;
  };
  return chords.find((ch) => f.verts.every((p) => near(p, ch))) ?? null;
}

/** A hole's box meets the body's (holeTouchesBox over the body's vertex bounds): the body is HOLED (ruling R11). A holed
 *  body — and a split curved body, curves spec §3.4 — draws only its `uncovered` faces. */
function holed(body: Body, holes: readonly Hole[]): boolean {
  if (holes.length === 0) return false;
  const lo: V3 = [Infinity, Infinity, Infinity];
  const hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const f of body.faces) for (const p of f.verts) for (let i = 0; i < 3; i += 1) { lo[i] = Math.min(lo[i]!, p[i]!); hi[i] = Math.max(hi[i]!, p[i]!); }
  const r = Object.fromEntries(DIMENSION_ORDER.map((d, i) => [d, [lo[i]!, hi[i]!]])) as Region;
  return holes.some((h) => holeTouchesBox(h, r));
}

/** A mortise's prism box meets the body's (vertex bounds): the body is MORTISED, and draws its `uncovered` faces as a holed one. */
function mortised(body: Body, mortises: readonly MortiseShape[]): boolean {
  if (mortises.length === 0) return false;
  const lo: V3 = [Infinity, Infinity, Infinity];
  const hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const f of body.faces) for (const p of f.verts) for (let i = 0; i < 3; i += 1) { lo[i] = Math.min(lo[i]!, p[i]!); hi[i] = Math.max(hi[i]!, p[i]!); }
  const r = Object.fromEntries(DIMENSION_ORDER.map((d, i) => [d, [lo[i]!, hi[i]!]])) as Region;
  return mortises.some((m) => boxesMeet(shapeRegion(m), r));
}

/**
 * A circle holding a hole's ring on the face-parallel plane at axial `t` (angled holes spec §6.1), for the overlap and
 * clearance tests: a square hole's own `centre` and `radius`, the same values those tests always read. A TILTED bore's
 * ring is an ellipse centred on the bit's line, `c + t·bit` (a through exit sits off the mouth's centre), with semi-major
 * `r / cos θ = r·|bit|` (the bit's axial component is exactly ±1) — so its ring vertices lie within that circle and a test
 * passing on it passes on the ring (conservative: a clear ellipse may be judged against its circle and left to the
 * fallback path).
 */
function ringDisc(h: Hole, t: number): [V3, number] {
  if (!tiltedHole(h)) return [h.centre, h.radius];
  const b = h.bit;
  const c: V3 = [h.centre[0] + t * b[0], h.centre[1] + t * b[1], h.centre[2] + t * b[2]];
  // A TILTED reamed bore's ring (fu 449) is no ellipse centred on the bit's line: the circle round that centre through its
  // farthest vertex holds it.
  if (h.taper !== undefined) return [c, Math.max(...holeRing(h, t).map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]))) + HOLE_EPS];
  return [c, h.radius * Math.hypot(b[0], b[1], b[2])];
}

/**
 * Whether two CONVEX rings on one face plane, in (u, v), lie more than HOLE_EPS apart (fu 451): the separating-axis test over
 * every edge normal of both. Exact for the drawn rings — the vertices earcut and the wall share — and conservative by the
 * margin alone (a pair whose nearest features are two vertices may be gapped wider than every edge axis shows).
 */
function convexApart(p: readonly V3[], q: readonly V3[], u: number, v: number): boolean {
  for (const poly of [p, q]) {
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
      const nu = b[v]! - a[v]!, nv = a[u]! - b[u]!;
      const len = Math.hypot(nu, nv);
      if (len === 0) continue;
      const proj = (x: V3) => (x[u]! * nu + x[v]! * nv) / len;
      let pLo = Infinity, pHi = -Infinity, qLo = Infinity, qHi = -Infinity;
      for (const x of p) { const d = proj(x); pLo = Math.min(pLo, d); pHi = Math.max(pHi, d); }
      for (const x of q) { const d = proj(x); qLo = Math.min(qLo, d); qHi = Math.max(qHi, d); }
      if (pHi + HOLE_EPS < qLo || qHi + HOLE_EPS < pLo) return true;
    }
  }
  return false;
}

/**
 * Whether every pair of rings on one face plane is clear (ruling R4): their discs (`ringDisc`, or a mouth's) more than
 * r1 + r2 + HOLE_EPS apart — or, fu 451, when the discs meet and either ring is a TILTED bore's (its disc only holds its
 * ellipse, conservative), the drawn convex rings themselves apart (`convexApart`). A pair of square holes and mouths is
 * judged on its discs alone, exactly as before; a null ring (no axial offset) is never cleared that way.
 */
function ringsClear(discs: readonly [V3, number][], rings: readonly (readonly V3[] | null)[], tilted: (k: number) => boolean, u: number, v: number): boolean {
  return discs.every(([hc, hr], i) => discs.slice(i + 1).every(([gc, gr], d) => {
    if (Math.hypot(hc[u]! - gc[u]!, hc[v]! - gc[v]!) > hr + gr + HOLE_EPS) return true;
    const j = i + 1 + d;
    const p = rings[i], q = rings[j];
    return (tilted(i) || tilted(j)) && p !== null && p !== undefined && q !== null && q !== undefined && convexApart(p, q, u, v);
  }));
}

/**
 * The convex pieces that cut a part's faces (counterbores spec §6.1): every hole's holePieces — a headless hole itself,
 * a headed one its head then its bore (then its exit, fu 572) — so the entry face meets only the head (ring radius R), the
 * bore's mouth lies inside the wood (at the step), and a through exit meets the bore, or the exit piece (R₂). A piece with no length is dropped: a through head
 * that reaches the far face (a kept too-deep fault) leaves its bore piece nothing, or less. A list with no headed hole
 * is returned as it came, so a headless part runs exactly the code it always did.
 */
function cuttingPieces(holes: readonly Hole[]): readonly Hole[] {
  // A pointed hole cuts by its pieces too (pointed bottoms spec §7): its cone punches a seam it crosses.
  const many = (h: Hole) => h.head !== undefined || h.point !== undefined;
  if (!holes.some(many)) return holes;
  // Heads that meet (fu 1091): the union's pieces (`headsMeet`), so each face meets only the piece that opens on it.
  return holes.flatMap((h) => {
    if (!many(h)) return [h];
    const meet = headsMeet(h);
    if (meet) return [meet.near, meet.far].filter((p): p is Hole => p !== null);
    return holePieces(h).filter((p) => p.depth > HOLE_EPS);
  });
}

/**
 * One body face as triangles (board-local), with every hole that reaches into it cut out (holes spec §3.2, amended).
 * A headed hole cuts it by its pieces (cuttingPieces), each as a hole of its own.
 * No hole: the fan bodyMesh always drew, vertex for vertex. Every reaching hole perpendicular to the face with its ring
 * STRICTLY inside it, and the rings PAIRWISE DISJOINT (ruling R4: centres more than r1 + r2 apart in the face plane):
 * triangulated with the rings as holes, from the SAME ring vertices the wall uses, so face and wall share every rim
 * vertex (no T-junctions). Otherwise (a tangent hole, a seam parallel to the axis, a faulted hole — overlapping or
 * coincident rings, which earcut would cover with face): the disjoint convex split, fanned — T-junctions accepted there.
 */
export function faceTriangles(f: BodyFace, holes: readonly Hole[], mortises: readonly MortiseShape[] = NO_MORTISES): V3[][] {
  const fan = (p: V3[]): V3[][] => p.slice(1, -1).map((_, i) => [p[0]!, p[i + 1]!, p[i + 2]!]);
  const reaching = cuttingPieces(holes).filter((h) => holeTouches(h, f.verts));
  // Mortises (apron tenons spec §5.2): a mouth ON this face's plane is a 4-vertex ring, its OWN corners (the walls'), so the
  // face and the walls share every rim vertex; any other reach (a breaks-out, a seam) takes the fallback split.
  const cutting = mortises.length > 0 ? mortises.filter((m) => mortiseTouches(m, f.verts)) : NO_MORTISES;
  if (cutting.length > 0) return mortisedFace(f, reaching, cutting, fan);
  if (reaching.length === 0) return fan(f.verts);
  const a = [0, 1, 2].reduce((m, k) => (Math.abs(f.n[k]!) > Math.abs(f.n[m]!) ? k : m), 0);
  const [u, v] = [0, 1, 2].filter((k) => k !== a) as [number, number];
  const ts = reaching.map((h) => axialOffset(h, f));
  const rings = reaching.map((h, i) => { const t = ts[i] ?? null; return t === null ? null : holeRing(h, t); });
  // Holes on a perpendicular face share its axis, so their in-plane discs' centre distance decides overlap (ringDisc: a
  // square hole's centre and radius; a tilted bore's ellipse centre on this face and a radius holding it).
  const discs = reaching.map((h, i) => ringDisc(h, ts[i] ?? 0));
  const disjoint = ringsClear(discs, rings, (k) => tiltedHole(reaching[k]!), u, v);
  if (disjoint && rings.every((r): r is V3[] => r !== null && ringInside(f.verts, f.n, r))) {
    const flat = (p: V3) => new Vector2(p[u], p[v]);
    const contour = f.verts.map(flat);
    const flatRings = rings.map((r) => r.map(flat));
    // triangulateShape drops a contour's last point when it equals the first (removeDupEndPts), which would shift every
    // index against `all`; such a contour takes the fallback split instead.
    const closed = (c: Vector2[]) => c.length > 2 && c[c.length - 1]!.equals(c[0]!);
    if (!closed(contour) && !flatRings.some(closed)) {
      const all = [...f.verts, ...rings.flat()];
      return ShapeUtils.triangulateShape(contour, flatRings)
        .map(([i, j, k]) => [all[i!]!, all[j!]!, all[k!]!]);
    }
  }
  let pieces: V3[][] = [f.verts];
  for (const h of reaching) { const prism = holePrism(h); pieces = pieces.flatMap((p) => minusPrism(p, prism)); }
  return pieces.flatMap(fan);
}

/**
 * A face some mortise reaches (apron tenons spec §5.2), with its holes: when every reaching hole's ring and every mortise's
 * MOUTH lie on the face, strictly inside it and pairwise clear (each as a disc holding it: a mouth's centroid and its
 * farthest corner), the face is triangulated with them all as holes, from the SAME vertices the walls use (no T-junction).
 * A stepped mortise's mouth is its whole opening (`mouthRing`). A step run out through the part's end (haunched tenons spec
 * §7.2) leaves a NOTCH: its ring on the entry face (the trimmed `mouthRing`) or on the end face (the trimmed outer corners)
 * has two consecutive corners on one edge of the face; the ring is spliced into the face's outline there (`notchOf`), the
 * other rings stay holes, and each triangle is conformed to the outline's and rings' vertices (earcut drops a collinear one).
 * Otherwise the disjoint convex split, each hole's and each mortise piece's prism subtracted in turn (T-junctions accepted, a
 * faulted hole's rule). A mortise-free face never comes here.
 */
function mortisedFace(f: BodyFace, reaching: readonly Hole[], mortises: readonly MortiseShape[], fan: (p: V3[]) => V3[][]): V3[][] {
  const a = [0, 1, 2].reduce((m, k) => (Math.abs(f.n[k]!) > Math.abs(f.n[m]!) ? k : m), 0);
  const [u, v] = [0, 1, 2].filter((k) => k !== a) as [number, number];
  const o = f.verts[0]!;
  const onFace = (p: V3) => Math.abs(f.n[0]! * (p[0] - o[0]) + f.n[1]! * (p[1] - o[1]) + f.n[2]! * (p[2] - o[2])) <= HOLE_EPS;
  const ts = reaching.map((h) => axialOffset(h, f));
  const rings = reaching.map((h, i) => { const t = ts[i] ?? null; return t === null ? null : holeRing(h, t); });
  // A through mortise opens its EXIT plane too: the ring on this face is whichever of its mouth and exit lies on it; a step run
  // out through the end opens the end face with its trimmed outer corners.
  const mouths = mortises.map((m): V3[] | null => {
    const q = drawnMouth(m) as V3[];
    if (q.every(onFace)) return q;
    if (m.through && drawnBottom(m).every(onFace)) return drawnBottom(m) as V3[];
    const e = m.haunch?.end;
    if (e) { const r = [e.mouth[0], e.mouth[1], e.bottom[1], e.bottom[0]]; if (r.every(onFace)) return r; }
    return null;
  });
  const discs: [V3, number][] = [
    ...reaching.map((h, i) => ringDisc(h, ts[i] ?? 0)),
    ...mortises.map((m, i): [V3, number] => {
      const q = mouths[i] ?? drawnMouth(m);
      const c = ringCentroid(q);
      return [c, Math.max(...q.map((p) => Math.hypot(p[u] - c[u], p[v] - c[v])))];
    }),
  ];
  const all = [...rings, ...mouths];
  const disjoint = ringsClear(discs, all, (k) => k < reaching.length && tiltedHole(reaching[k]!), u, v);
  const flat = (p: V3) => new Vector2(p[u], p[v]);
  const closed = (c: Vector2[]) => c.length > 2 && c[c.length - 1]!.equals(c[0]!);
  if (disjoint && all.every((r): r is V3[] => r !== null && ringInside(f.verts, f.n, r))) {
    const contour = f.verts.map(flat);
    const flatRings = all.map((r) => r!.map(flat));
    if (!closed(contour) && !flatRings.some(closed)) {
      const verts = [...f.verts, ...all.flatMap((r) => r!)];
      return ShapeUtils.triangulateShape(contour, flatRings).map(([i, j, k]) => [verts[i!]!, verts[j!]!, verts[k!]!]);
    }
  }
  // A notch (a step run out through the end): ONE ring on an edge, every other strictly inside, all pairwise clear.
  if (disjoint && mortises.some((m) => m.haunch?.end) && all.every((r) => r !== null)) {
    const at = all.findIndex((r) => !ringInside(f.verts, f.n, r!));
    const cut = at >= 0 && all.every((r, k) => k === at || ringInside(f.verts, f.n, r!)) ? notchOf(f.verts, f.n, all[at]!) : null;
    if (cut) {
      const holesIn = all.filter((_, k) => k !== at) as V3[][];
      const contour = cut;
      const flatRings = holesIn.map((r) => r.map(flat));
      if (!closed(contour.map(flat)) && !flatRings.some(closed)) {
        const verts = [...contour, ...holesIn.flat()];
        const cands = sortedCandidates(verts);
        return ShapeUtils.triangulateShape(contour.map(flat), flatRings).flatMap(([i, j, k]) => {
          const t = [verts[i!]!, verts[j!]!, verts[k!]!];
          const poly = insertOnEdges(t, f.n, cands);
          return poly === t ? [t] : centroidFan(poly);
        });
      }
    }
  }
  let pieces: V3[][] = [f.verts];
  for (const h of reaching) { const prism = holePrism(h); pieces = pieces.flatMap((p) => minusPrism(p, prism)); }
  for (const m of mortises) {
    for (const prism of [mortisePrism(m), stepPrism(m)]) if (prism) pieces = pieces.flatMap((p) => minusPrism(p, prism));
  }
  return pieces.flatMap(fan);
}

/**
 * A face's outline with a ring spliced in as a NOTCH (haunched tenons spec §7.2), or null: exactly two consecutive ring corners
 * lie ON one edge of the convex face (within HOLE_EPS of its line, strictly inside every other edge) and the other two strictly
 * inside every edge. The outline runs to the nearer of the two along the edge, round the ring's other two corners, and on from
 * the farther — the SAME corner objects the walls and the neighbouring face use.
 */
function notchOf(poly: readonly V3[], n: V3, ring: readonly V3[]): V3[] | null {
  const N = poly.length;
  const c: V3 = [0, 1, 2].map((k) => poly.reduce((s, p) => s + p[k]!, 0) / N) as V3;
  const d = poly.map((A, i) => {
    const B = poly[(i + 1) % N]!;
    const e: V3 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    let m: V3 = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]];
    const l = Math.hypot(...m);
    m = [m[0] / l, m[1] / l, m[2] / l];
    if (m[0] * (c[0] - A[0]) + m[1] * (c[1] - A[1]) + m[2] * (c[2] - A[2]) < 0) m = [-m[0], -m[1], -m[2]];
    return ring.map((p) => m[0] * (p[0] - A[0]) + m[1] * (p[1] - A[1]) + m[2] * (p[2] - A[2]));
  });
  const R = ring.length;
  for (let a = 0; a < R; a += 1) {
    const b = (a + 1) % R;
    for (let j = 0; j < N; j += 1) {
      const ok = d.every((row, i) => row.every((x, k) => (i === j && (k === a || k === b) ? Math.abs(x) <= HOLE_EPS : x > HOLE_EPS)));
      if (!ok) continue;
      const A = poly[j]!, B = poly[(j + 1) % N]!;
      const t = (p: V3) => (p[0] - A[0]) * (B[0] - A[0]) + (p[1] - A[1]) * (B[1] - A[1]) + (p[2] - A[2]) * (B[2] - A[2]);
      const path = t(ring[a]!) < t(ring[b]!)
        ? [ring[a]!, ...Array.from({ length: R - 2 }, (_, k) => ring[(a - 1 - k + 2 * R) % R]!), ring[b]!]
        : [ring[b]!, ...Array.from({ length: R - 2 }, (_, k) => ring[(b + 1 + k) % R]!), ring[a]!];
      return [...poly.slice(0, j + 1), ...path, ...poly.slice(j + 1)];
    }
  }
  return null;
}

/** No end of a hole plugged: what holeMesh and plugFacesMesh read for a part with no plugged row (fu 1085). */
const NOT_PLUGGED: PluggedEnds = { head: false, exit: false };

/** One hole-mesh vertex: position (centred), world normal, UV from the facet's plan (holeMesh's emit). */
interface WallSink { out: { pos: number[]; nor: number[]; uv: number[] }; plan: FacePlan; extents: [number, number, number]; ou: number; ov: number }
function putWall({ out, plan, extents, ou, ov }: WallSink, q: V3, nw: V3): void {
  out.pos.push(q[0] - extents[0] / 2, q[1] - extents[1] / 2, q[2] - extents[2] / 2);
  out.nor.push(nw[0], nw[1], nw[2]);
  out.uv.push(q[plan.axes[0]]! / plan.tileInches[0] + (plan.fit[0] ? 0 : ou), q[plan.axes[1]]! / plan.tileInches[1] + (plan.fit[1] ? 0 : ov));
}

/**
 * One hole's wall and (blind) bottom (holes spec §3.2): the wall's HOLE_SEGMENTS quads between the entry ring and the
 * far ring, and the bottom ring. A clean hole (holeInStock) draws them whole (ruling R15); a faulted one clips each to
 * every body, so its wall stops at the stock (and a seam splits it). `checks` is the board's stockChecks: a caller
 * drawing every hole of a part builds it once per rebuild and passes it. Explicit normals — radial toward the axis on the wall (smooth), back toward the mouth on the
 * bottom — because BoardMesh's computeVertexNormals would facet them. Triangles wound to face along their normals
 * (the materials are FrontSide). UVs and materials as bodyMesh's sloped faces: each facet takes the plan of the world
 * axis its normal is nearest. A TILTED bore (angled holes spec §6.1): the far ring is the exit face's (`reach` axially)
 * or the bottom disc square to the bit (holeBottom), the wall's normals point square to the bit toward its line, and the
 * bottom faces back up the bit (−b̂); a square hole runs exactly the expressions it always did. A HEADED bore
 * (counterbores spec §6.1) draws its pieces (holePieces): the head's wall (a countersink's cone with its true normals),
 * a counterbore's annulus at its depth, then the bore's wall and bottom or exit, every ring shared with its neighbours;
 * a far-side counterbore (fu 572) mirrors the entry's at the far face: its wall, and its annulus facing the exit mouth.
 */
export function holeMesh(board: Board, h: Hole, bodies: readonly Body[], checks: StockChecks = stockChecks(board)): PartMeshData {
  const plans = facePlans(board);
  const frame = axisFrame(board);
  const extents = boardExtents(board);
  const [ou, ov] = boardUVOffset(board.id);
  const dimIndex = (d: Dimension) => DIMENSION_ORDER.indexOf(d);
  const offsetOf = worldOffsets(board);
  const [d0, d1, d2] = frame.map((f) => dimIndex(f.dim)) as [number, number, number];
  const [s0, s1, s2] = frame.map((f) => (f.reversed ? -1 : 1));
  const vecOf = (n: V3): V3 => [n[d0]! * s0!, n[d1]! * s1!, n[d2]! * s2!];
  const planes = bodies.map((b) => bodyPlanes(b.faces));
  const a = dimIndex(h.axis);
  // Angled holes (spec §6.1): a TILTED bore's wall is square to its bit, not to the face axis; a square hole keeps the
  // face-axis expressions it always had (bodyMeshIdentity).
  const tilt = tiltedHole(h);
  const bl = Math.hypot(h.bit[0], h.bit[1], h.bit[2]);
  const bx = h.bit[0] / bl, by = h.bit[1] / bl, bz = h.bit[2] / bl;
  const inward = tilt
    // −(q − (q·b̂)b̂), q = p − c: toward the bit's line through the mouth centre, square to it.
    ? (p: V3): V3 => {
      const qx = p[0] - h.centre[0], qy = p[1] - h.centre[1], qz = p[2] - h.centre[2];
      const s = qx * bx + qy * by + qz * bz;
      const rx = s * bx - qx, ry = s * by - qy, rz = s * bz - qz;
      const l = Math.hypot(rx, ry, rz);
      return [rx / l, ry / l, rz / l];
    }
    : (p: V3): V3 => {
      const r: V3 = [h.centre[0] - p[0], h.centre[1] - p[1], h.centre[2] - p[2]];
      r[a] = 0;
      const l = Math.hypot(...r);
      return [r[0] / l, r[1] / l, r[2] / l];
    };
  const byMaterial = Array.from({ length: 6 }, () => ({ pos: [] as number[], nor: [] as number[], uv: [] as number[] }));
  // One convex piece, fanned from its first vertex: `ws` its vertices' world offsets, `ns` their WORLD normals, `fw` the
  // facet's world normal (material, plan and winding). `wound` (a cam's window): the piece is already wound to face into
  // the air, so its order is kept rather than judged against `fw` (a long window triangle's own normal may lean far off
  // the radial at its centroid); every other caller passes none.
  const emit = (ws: V3[], ns: V3[], fw: V3, wound = false) => {
    let axis = 0;
    for (let i = 1; i < 3; i += 1) if (Math.abs(fw[i]!) > Math.abs(fw[axis]!) + 1e-9) axis = i;
    const material = axis * 2 + (fw[axis]! > 0 ? 0 : 1);
    const plan = plans[material]!;
    const out = byMaterial[material]!;
    const at = { out, plan, extents, ou, ov };
    for (let i = 1; i + 1 < ws.length; i += 1) {
      const d = facing(ws[0]!, ws[i]!, ws[i + 1]!, fw);
      if (d === null) continue;
      putWall(at, ws[0]!, ns[0]!);
      if (d < 0 && !wound) { putWall(at, ws[i + 1]!, ns[i + 1]!); putWall(at, ws[i]!, ns[i]!); } else { putWall(at, ws[i]!, ns[i]!); putWall(at, ws[i + 1]!, ns[i + 1]!); }
    }
  };
  const wallNormals = new Map<V3, V3>();
  const wallNormal = (p: V3): V3 => {
    let nw = wallNormals.get(p);
    if (!nw) { nw = vecOf(inward(p)); wallNormals.set(p, nw); }
    return nw;
  };
  // Every wall quad and the bottom are made of ring vertices, so one test per body finds the planes that can change
  // them, or that nothing survives (clipPlan; Task 11b) — the same pieces as clipping by every plane. A body with no
  // such plane keeps every quad whole, so its quads are emitted from the rings' offsets and normals by index.
  // A CLEAN hole (holeInStock: no breaks-out, off-flat or too-deep — holeFaults' own checks) lies wholly in the stock,
  // so its wall and bottom are drawn whole, once, never split where they cross a seam between bodies (ruling R15).
  const clean = holeInStock(board, h, checks);
  const planFor = (rings: V3[]): Plane[][] => clean
    ? [[]]
    : planes.map((ps) => clipPlan(ps, rings)).filter((ps): ps is Plane[] => ps !== null);
  const clip = (poly: V3[], ps: Plane[]): V3[] => {
    let p = poly;
    for (const q of ps) { p = clipPolygon(p, q); if (!p.length) break; }
    return p;
  };
  // One band of HOLE_SEGMENTS quads between two index-aligned rings (a wall, or a counterbore's annulus): `nOf` a vertex's
  // world normal, `fwOf` a facet's (from its top edge's midpoint). `skip` (a cam's window, cam-and-bolt spec §5.1) leaves
  // out the columns it names; every other caller passes none and draws every column.
  const band = (top: V3[], far: V3[], nOf: (p: V3) => V3, fwOf: (mid: V3) => V3, plan: Plane[][], skip?: (k: number) => boolean) => {
    const topW = top.map(offsetOf); const farW = far.map(offsetOf);
    const topN = top.map(nOf); const farN = far.map(nOf);
    for (let k = 0; k < top.length; k += 1) {
      if (skip?.(k)) continue;
      const k1 = (k + 1) % top.length;
      const quad = [top[k]!, top[k1]!, far[k1]!, far[k]!];
      const mid: V3 = [0, 1, 2].map((i) => (top[k]![i]! + top[k1]![i]!) / 2) as V3;
      const fw = fwOf(mid);
      for (const ps of plan) {
        if (ps.length === 0) { emit([topW[k]!, topW[k1]!, farW[k1]!, farW[k]!], [topN[k]!, topN[k1]!, farN[k1]!, farN[k]!], fw); continue; }
        const piece = clip(quad, ps);
        if (piece.length) emit(piece.map(offsetOf), piece.map(nOf), fw);
      }
    }
  };
  // A blind bottom's disc, facing back toward the mouth: −dir along the face axis (a tilted bore's back up the bit, −b̂).
  const back: V3 = [0, 0, 0];
  if (tilt) { back[0] = -bx; back[1] = -by; back[2] = -bz; } else back[a] = -h.dir;
  const backWorld = vecOf(back);
  // `nw` its normal: back toward the mouth by default; a plugged counterbore's cap on the bore (fu 1085) faces into it.
  const disc = (ring: V3[], plan: Plane[][], nw: V3 = backWorld) => {
    const ringW = ring.map(offsetOf);
    for (const ps of plan) {
      const piece = ps.length === 0 ? ring : clip(ring, ps);
      if (piece.length) emit(piece === ring ? ringW : piece.map(offsetOf), piece.map(() => nw), nw);
    }
  };
  const radialFacet = (mid: V3) => vecOf(inward(mid));
  // A pointed hole's cone (pointed bottoms spec §7) in place of its bottom disc: one triangle per ring edge, from the bore's
  // far ring (the SAME vertex array as the wall's) to the apex. Normals as the countersink's cone, (inward + slope·dir·e_a)
  // / √(1 + slope²), slope = −r / reach; the apex vertex takes its facet's normal (the radial is undefined on the axis).
  // A tilted bore's (fu 1079, tilted-point spec §5): the same along the unit bit b̂ in place of dir·e_a.
  const into: V3 = [0, 0, 0];
  if (tilt) { into[0] = bx; into[1] = by; into[2] = bz; } else into[a] = h.dir;
  const cone = (base: V3[], pt: Hole, plan: Plane[][]) => {
    const apex: V3 = [0, 1, 2].map((i) => pt.centre[i]! + pt.depth * into[i]!) as V3;
    const slope = -pt.radius / pt.depth;
    const m = Math.hypot(1, slope);
    const nOf = (dir: V3): V3 => vecOf([0, 1, 2].map((i) => (dir[i]! + slope * into[i]!) / m) as V3);
    const apexW = offsetOf(apex);
    for (let k = 0; k < base.length; k += 1) {
      const k1 = (k + 1) % base.length;
      const mid: V3 = [0, 1, 2].map((i) => (base[k]![i]! + base[k1]![i]!) / 2) as V3;
      const fw = nOf(inward(mid));
      const tri = [base[k]!, base[k1]!, apex];
      const ns = [nOf(inward(base[k]!)), nOf(inward(base[k1]!)), fw];
      for (const ps of plan) {
        if (ps.length === 0) { emit([offsetOf(base[k]!), offsetOf(base[k1]!), apexW], ns, fw); continue; }
        const piece = clip(tri, ps);
        if (piece.length) emit(piece.map(offsetOf), piece.map((p) => (p === apex ? fw : nOf(inward(p)))), fw);
      }
    }
  };
  const pointPiece = h.point !== undefined ? holePieces(h).find((p) => pieceRole(p) === 'point') ?? null : null;
  // A pointed bottom from the bore's far ring: a twist bit's cone starts ON that ring; a brad point's spur (brad-point spec
  // §7) starts on its own smaller ring, the floor between them an annulus facing the mouth (a counterbore's step, index-
  // aligned rings), so every ring is shared and the bottom closes.
  const pointBottom = (far: V3[], pt: Hole) => {
    if (h.pointRadius === undefined) { cone(far, pt, planFor([...far, ...holeRing(pt, pt.depth)])); return; }
    const base = holeRing(pt, 0);
    band(far, base, () => backWorld, () => backWorld, planFor([...far, ...base]));
    cone(base, pt, planFor([...base, ...holeRing(pt, pt.depth)]));
  };
  // A CAM (cam-and-bolt spec §5.1; square, blind, headless by the recogniser's clause 1): the usual wall and bottom, except
  // the columns the bolt's intersection loop reaches. Those are a WINDOW, triangulated in the wall's unrolled plane
  // (θ·R about the cam's axis from the direction back toward the bolt's mouth, t the depth from the mouth) with the loop as
  // a hole, and emitted from the original 3D vertices: the rings' own and the loop's, the same numbers as the bolt's wall
  // (camLoop(mateHole(h)) is camLoop(bolt) coordinate for coordinate), so the pair closes with no tolerance.
  const camWall = (cam: Hole, top: V3[], far: V3[]) => {
    const n = top.length;
    const [ca, cu, cv] = [a, ...[0, 1, 2].filter((i) => i !== a)] as [number, number, number];
    const ref: V3 = [0, 0, 0];
    ref[dimIndex(cam.mate!.axis)] = -cam.mate!.dir;
    const phi0 = Math.atan2(ref[cv], ref[cu]);
    const step = (2 * Math.PI) / n;
    const loop = camLoop(mateHole(cam));
    const thetaOf = (p: V3) => {
      let t = Math.atan2(p[cv] - cam.centre[cv], p[cu] - cam.centre[cu]) - phi0;
      while (t <= -Math.PI) t += 2 * Math.PI;
      while (t > Math.PI) t -= 2 * Math.PI;
      return t;
    };
    const depthOf = (p: V3) => (p[ca] - cam.centre[ca]) * cam.dir;
    const thetas = loop.map(thetaOf);
    const ts = loop.map(depthOf);
    // Ring vertex j (an unwrapped index, mod n) is at θ = j·step − phi0. The window's columns k0..k1: one column past the
    // loop's on either side, so the loop lies strictly inside it (and inside the depth by the recogniser's clause 4).
    const k0 = Math.floor((Math.min(...thetas) + phi0) / step) - 1;
    const k1 = Math.floor((Math.max(...thetas) + phi0) / step) + 1;
    const span = k1 + 1 - k0;   // the window's vertex columns are k0..k1 + 1
    const at = (j: number) => ((j % n) + n) % n;
    const plan = planFor([...top, ...far, ...loop]);
    // The top and far rows are each one line in the unrolled plane, and earcut drops a vertex collinear with its neighbours
    // whenever it backtracks (filterPoints, when a pass finds no ear). So the rows' INTERIOR vertices are bowed into the
    // window, in 2D only, by a sag far below the loop's clearance from either: each is strictly reflex, never dropped, and
    // no ear is three ring vertices (a chord across the mouth or the floor).
    const sag = Math.min(Math.min(...ts), cam.depth - Math.max(...ts)) / 4;
    const bow = (i: number) => sag * Math.sin((Math.PI * i) / span);
    const outer3: V3[] = []; const outer: Vector2[] = [];
    for (let i = 0; i <= span; i += 1) { const j = k0 + i; outer3.push(top[at(j)]!); outer.push(new Vector2(cam.radius * (j * step - phi0), bow(i))); }
    for (let i = span; i >= 0; i -= 1) { const j = k0 + i; outer3.push(far[at(j)]!); outer.push(new Vector2(cam.radius * (j * step - phi0), cam.depth - bow(i))); }
    // A loop vertex ON a column's line (θ a multiple of the step from the reference: r/R = 1/2 puts the loop's sides at
    // exactly 30°, four columns) is collinear in 3D with that column's top and far vertices, and a sliver earcut finds
    // between them (non-zero in 2D by a rounding of θ, or by the bow) is drawn as nothing (facing: under 1e-12), opening
    // the window. So such a vertex takes the column's own x, EXACTLY: collinear in 2D too, never an ear.
    const hole = loop.map((_, i) => {
      const j = Math.round((thetas[i]! + phi0) / step);
      const onLine = Math.abs(thetas[i]! - (j * step - phi0)) < 1e-9;
      return new Vector2(cam.radius * (onLine ? j * step - phi0 : thetas[i]!), ts[i]!);
    });
    const tris = span < n ? ShapeUtils.triangulateShape(outer, [hole]) : [];
    // A polygon with one hole of V vertices triangulates into exactly V triangles; fewer means earcut dropped or skipped a
    // vertex, so the window would not close. Draw the wall whole instead (the watertight test catches it, never hides it).
    if (tris.length < outer.length + hole.length) {
      band(top, far, wallNormal, radialFacet, plan);
      disc(far, plan);
      return;
    }
    band(top, far, wallNormal, radialFacet, plan, (k) => at(k - k0) < span);
    const all = [...outer3, ...loop];
    const flat = [...outer, ...hole];
    // Winding from the unrolled plane, where every triangle is well posed: `sense` is the 3D facing of a triangle that is
    // counter-clockwise there (the window's first column, top k0 → top k0 + 1 → far k0, half a band quad, well conditioned),
    // so each triangle is wound to agree with it and with its neighbours, whatever its own normal does.
    const c0 = top[at(k0)]!; const c1 = top[at(k0 + 1)]!;
    const sense = facing(offsetOf(c0), offsetOf(c1), offsetOf(far[at(k0)]!), radialFacet([0, 1, 2].map((x) => (c0[x]! + c1[x]!) / 2) as V3))!;
    for (const [i, j, k] of tris) {
      const [p, q, r] = [flat[i!]!, flat[j!]!, flat[k!]!];
      const ccw = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) > 0;
      const tri = ccw === sense > 0 ? [all[i!]!, all[j!]!, all[k!]!] : [all[i!]!, all[k!]!, all[j!]!];
      const mid: V3 = [0, 1, 2].map((x) => (tri[0]![x]! + tri[1]![x]! + tri[2]![x]!) / 3) as V3;
      const fw = radialFacet(mid);
      for (const ps of plan) {
        const piece = ps.length === 0 ? tri : clip(tri, ps);
        if (piece.length) emit(piece.map(offsetOf), piece.map(wallNormal), fw, true);
      }
    }
    disc(far, plan);
  };
  // A SOCKET a pin crosses (fu 1122, pin crossings spec D3): the wall band, except one WINDOW per loop (`h.windows`, the pin's
  // `crossing` loops, the SAME arrays), each triangulated in the wall's unrolled plane as the cam's window is (camWall above):
  // X = R·(angle about the unit bit from the loop's own centre direction), S = the distance along the bit from the mouth
  // centre, the window's columns one past the loop on either side, the top and far rows bowed into it by a sag below the
  // loop's clearance, the loop the hole. Square, tilted (columns are generators about the bit: ring vertex k keeps its angle)
  // and reamed (a cone's generators) alike. A window that will not close (regions overlapping or wrapping, no clearance, or
  // earcut short of V triangles) draws the wall whole: the watertight test catches it, never hides it.
  const windowWall = (top: V3[], far: V3[], loops: readonly (readonly V3[])[], nOf: (p: V3) => V3, fwOf: (mid: V3) => V3, plan: Plane[][]): boolean => {
    const n = top.length;
    const bl = Math.hypot(h.bit[0], h.bit[1], h.bit[2]);
    const b: V3 = [h.bit[0] / bl, h.bit[1] / bl, h.bit[2] / bl];
    // Any unit e1 square to b, e2 = b × e1.
    const pick: V3 = Math.abs(b[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const d0 = pick[0] * b[0] + pick[1] * b[1] + pick[2] * b[2];
    const r1: V3 = [pick[0] - d0 * b[0], pick[1] - d0 * b[1], pick[2] - d0 * b[2]];
    const l1 = Math.hypot(...r1);
    const e1: V3 = [r1[0] / l1, r1[1] / l1, r1[2] / l1];
    const e2: V3 = [b[1] * e1[2] - b[2] * e1[1], b[2] * e1[0] - b[0] * e1[2], b[0] * e1[1] - b[1] * e1[0]];
    const c = h.centre;
    const angle = (p: readonly number[]) => { const w = [p[0]! - c[0], p[1]! - c[1], p[2]! - c[2]]; return Math.atan2(w[0]! * e2[0] + w[1]! * e2[1] + w[2]! * e2[2], w[0]! * e1[0] + w[1]! * e1[1] + w[2]! * e1[2]); };
    const S = (p: readonly number[]) => (p[0]! - c[0]) * b[0] + (p[1]! - c[1]) * b[1] + (p[2]! - c[2]) * b[2];
    const wrap = (t: number) => { while (t <= -Math.PI) t += 2 * Math.PI; while (t > Math.PI) t -= 2 * Math.PI; return t; };
    const at = (j: number) => ((j % n) + n) % n;
    const col = top.map(angle);
    const sigma = wrap(col[1]! - col[0]!) > 0 ? 1 : -1;   // the columns' sense about b
    const R = h.radius;
    type Win = { k0: number; span: number; tris: [V3, V3, V3][] };
    const wins: Win[] = [];
    const used = new Set<number>();
    for (const loop of loops) {
      // The loop's centre direction: its centroid's angle.
      const g = [0, 1, 2].map((i) => loop.reduce((t, q) => t + q[i]!, 0) / loop.length);
      const phi = angle(g);
      const X = (t: number) => R * sigma * wrap(t - phi);
      const xs = loop.map((q) => X(angle(q)));
      const lo = Math.min(...xs); const hi = Math.max(...xs);
      // The column nearest the centre, then out one past the loop on either side.
      let jc = 0;
      for (let j = 1; j < n; j += 1) if (Math.abs(wrap(col[j]! - phi)) < Math.abs(wrap(col[jc]! - phi))) jc = j;
      const colX = (j: number) => X(col[at(j)]!);
      let k0 = jc; while (colX(k0) >= lo && jc - k0 < n) k0 -= 1;
      k0 -= 1;
      let kEnd = jc; while (colX(kEnd) <= hi && kEnd - jc < n) kEnd += 1;
      kEnd += 1;
      const span = kEnd - k0;
      if (span >= n / 2) return false;
      // Monotone X across the window's columns (no wrap inside it).
      for (let j = k0; j < kEnd; j += 1) if (!(colX(j + 1) > colX(j))) return false;
      for (let j = k0; j < kEnd; j += 1) { if (used.has(at(j))) return false; used.add(at(j)); }
      const ts = loop.map(S);
      let topMax = -Infinity; let farMin = Infinity;
      for (let j = k0; j <= kEnd; j += 1) { topMax = Math.max(topMax, S(top[at(j)]!)); farMin = Math.min(farMin, S(far[at(j)]!)); }
      const sag = Math.min(Math.min(...ts) - topMax, farMin - Math.max(...ts)) / 4;
      if (!(sag > 0)) return false;
      const bow = (i: number) => sag * Math.sin((Math.PI * i) / span);
      const outer3: V3[] = []; const outer: Vector2[] = [];
      for (let i = 0; i <= span; i += 1) { const j = k0 + i; outer3.push(top[at(j)]!); outer.push(new Vector2(colX(j), S(top[at(j)]!) + bow(i))); }
      for (let i = span; i >= 0; i -= 1) { const j = k0 + i; outer3.push(far[at(j)]!); outer.push(new Vector2(colX(j), S(far[at(j)]!) - bow(i))); }
      // A loop vertex ON a column's line is collinear in 3D with that column's top and far vertices: it takes the column's own
      // X exactly (camWall's rule), never a sliver earcut would draw as nothing.
      const hole = loop.map((_, i) => {
        let x = xs[i]!;
        for (let j = k0; j <= kEnd; j += 1) if (Math.abs(colX(j) - x) < 1e-9 * Math.max(1, R)) { x = colX(j); break; }
        return new Vector2(x, ts[i]!);
      });
      const tris = ShapeUtils.triangulateShape(outer, [hole]);
      if (tris.length < outer.length + hole.length) return false;
      const all = [...outer3, ...(loop as V3[])];
      const flat = [...outer, ...hole];
      // Winding from the unrolled plane: `sense` the 3D facing of a triangle counter-clockwise there (top k0 → top k0 + 1 →
      // far k0: X grows with the column, S from top to far).
      const c0 = top[at(k0)]!; const c1 = top[at(k0 + 1)]!;
      const sense = facing(offsetOf(c0), offsetOf(c1), offsetOf(far[at(k0)]!), fwOf([0, 1, 2].map((x) => (c0[x]! + c1[x]!) / 2) as V3));
      if (sense === null) return false;
      const out: [V3, V3, V3][] = [];
      for (const [i, j, k] of tris) {
        const [p, q, r] = [flat[i!]!, flat[j!]!, flat[k!]!];
        const ccw = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) > 0;
        out.push(ccw === sense > 0 ? [all[i!]!, all[j!]!, all[k!]!] : [all[i!]!, all[k!]!, all[j!]!]);
      }
      wins.push({ k0, span, tris: out });
    }
    band(top, far, nOf, fwOf, plan, (k) => used.has(k));
    for (const w of wins) {
      for (const tri of w.tris) {
        const mid: V3 = [0, 1, 2].map((x) => (tri[0]![x]! + tri[1]![x]! + tri[2]![x]!) / 3) as V3;
        const fw = fwOf(mid);
        for (const ps of plan) {
          const piece = ps.length === 0 ? tri : clip(tri, ps);
          if (piece.length) emit(piece.map(offsetOf), piece.map(nOf), fw, true);
        }
      }
    }
    return true;
  };
  // One planar piece through emit: whole when the hole is clean, else fanned from its first vertex (every caller's piece is
  // star-shaped from it) and each triangle clipped, as the cam's window triangles are.
  const piece = (ws: V3[], nOf: (p: V3) => V3, fw: V3, plan: Plane[][]) => {
    for (const ps of plan) {
      if (ps.length === 0) { emit(ws.map(offsetOf), ws.map(nOf), fw); continue; }
      for (let i = 1; i + 1 < ws.length; i += 1) {
        const tri = clip([ws[0]!, ws[i]!, ws[i + 1]!], ps);
        if (tri.length) emit(tri.map(offsetOf), tri.map(nOf), fw);
      }
    }
  };
  const sameP = (p: readonly number[], q: readonly number[]) => p[0] === q[0] && p[1] === q[1] && p[2] === q[2];
  // A BOLT touching or dipping into its cam's floor (fu 599, spec §4, §5.1), every shared point from camGroove. Touching:
  // the band to the groove's closed loop. Dipping: the not-below generators' quads run from the mouth ring to the loop
  // (index-aligned: a generator that IS a crossing, R6, takes its P), the below ones' to the bottom ring, and each facet
  // crossing the floor is ONE planar piece, [below mouth, below bottom, Q, P, the other's loop vertex (none when it is the
  // crossing), its mouth]: its mouth edge stays whole (the face around the mouth has no vertex at M), and P sits on its side
  // from Q, where the cam's floor notch and window meet it. Then the bottom piece: the bottom ring below the floor, closed by
  // the chord Q₁Q₂ (convex).
  const boltGroove = (bolt: Hole, top: V3[], g: CamGroove) => {
    if (g.case === 'touching') { band(top, g.loop as V3[], wallNormal, radialFacet, planFor([...top, ...g.loop])); return; }
    const n = top.length;
    const at = (k: number) => ((k % n) + n) % n;
    const first = g.below[0]!; const last = g.below[g.below.length - 1]!;
    const below = new Set(g.below);
    const [M1, M2] = g.M!; const [Q1, Q2] = g.Q!; const [P1, P2] = g.P;
    const u1 = at(first - 1); const u2 = at(last + 1);
    const on1 = sameP(M1, top[u1]!); const on2 = sameP(M2, top[u2]!);
    const far: V3[] = top.slice();   // below generators' entries are never read (their quads are skipped)
    let i = 1;
    for (let k = first - 1; at(k) !== last; k -= 1) {
      const kk = at(k);
      far[kk] = kk === u1 && on1 ? P1 : kk === u2 && on2 ? P2 : g.loop[i++]!;
    }
    if (i !== g.loop.length - 1) throw new Error('boltGroove: the groove\'s loop does not match its generators');
    const bottom = holeRing(bolt, bolt.depth);
    const plan = planFor([...top, ...far, ...bottom, Q1, Q2]);
    band(top, far, wallNormal, radialFacet, plan, (k) => below.has(k) || below.has(at(k + 1)));
    band(top, bottom, wallNormal, radialFacet, plan, (k) => !(below.has(k) && below.has(at(k + 1))));
    const cross = (k: number, u: number, d: number, P: V3, Q: V3, on: boolean) => {
      const k1 = at(k + 1);
      const mid: V3 = [0, 1, 2].map((x) => (top[k]![x]! + top[k1]![x]!) / 2) as V3;
      const ws = on ? [top[d]!, bottom[d]!, Q, P, top[u]!] : [top[d]!, bottom[d]!, Q, P, far[u]!, top[u]!];
      piece(ws, wallNormal, radialFacet(mid), plan);
    };
    cross(u1, u1, first, P1, Q1, on1);
    cross(last, u2, last, P2, Q2, on2);
    piece([Q1, ...g.below.map((k) => bottom[k]!), Q2], () => backWorld, backWorld, plan);
  };
  // A CAM whose bolt touches or dips into its floor (fu 599, spec §4, §4.1, §5.1): the window is ONE contour, open onto the
  // floor (dipping: the top row, the far row back to the column past the right P, the loop over to the left P, the far row
  // on to the window's first column; touching: the same through the one P twice, a pinch), triangulated in the unrolled
  // plane as camWall's. Far-row vertices take a bow too, bounded under the loop by its own clearance there (the loop comes
  // down to the floor at each P, so camWall's one sag would cross it), and none beside a P (it already breaks the row's
  // line). A P that IS a far-ring vertex (R2) stands in for it. Then the floor: the far ring with each P in its place
  // between the far-ring vertices it falls between, and (dipping) the notch P → Q → Q → P, triangulated in the floor plane.
  const camFloorWall = (cam: Hole, top: V3[], far: V3[], g: CamGroove) => {
    const n = top.length;
    const [ca, cu, cv] = [a, ...[0, 1, 2].filter((i) => i !== a)] as [number, number, number];
    const ref: V3 = [0, 0, 0];
    ref[dimIndex(cam.mate!.axis)] = -cam.mate!.dir;
    const phi0 = Math.atan2(ref[cv], ref[cu]);
    const step = (2 * Math.PI) / n;
    const loop = g.loop;
    const isP = (p: V3) => p === g.P[0] || p === g.P[1];
    const thetaOf = (p: V3) => {
      let t = Math.atan2(p[cv] - cam.centre[cv], p[cu] - cam.centre[cu]) - phi0;
      while (t <= -Math.PI) t += 2 * Math.PI;
      while (t > Math.PI) t -= 2 * Math.PI;
      return t;
    };
    const thetas = loop.map(thetaOf);
    const k0 = Math.floor((Math.min(...thetas) + phi0) / step) - 1;
    const k1 = Math.floor((Math.max(...thetas) + phi0) / step) + 1;
    const span = k1 + 1 - k0;
    const at = (j: number) => ((j % n) + n) % n;
    const colX = (j: number) => cam.radius * (j * step - phi0);
    // The loop in the unrolled plane: camWall's column-line rule for x, and a P's depth the floor's own.
    const flat = loop.map((p, i): Vector2 => {
      const j = Math.round((thetas[i]! + phi0) / step);
      const onLine = sameP(far[at(j)]!, p) || Math.abs(thetas[i]! - (j * step - phi0)) < 1e-9;
      return new Vector2(onLine ? colX(j) : cam.radius * thetas[i]!, isP(p) ? cam.depth : (p[ca] - cam.centre[ca]) * cam.dir);
    });
    const sag = Math.min(...flat.map((q) => q.y)) / 4;
    const bow = (j: number) => sag * Math.sin((Math.PI * (j - k0)) / span);
    // Which P is on the right (larger x), and the loop's indices from it to the other.
    const dip = g.case === 'dipping';
    const last = loop.length - 1;
    let order: number[];
    if (dip) {
      order = Array.from({ length: loop.length }, (_, i) => i);
      if (flat[last]!.x > flat[0]!.x) order.reverse();
    } else {
      const e = loop.indexOf(g.P[0]);
      const dirn = flat[(e + 1) % loop.length]!.x > flat[(e - 1 + loop.length) % loop.length]!.x ? 1 : -1;
      order = Array.from({ length: loop.length + 1 }, (_, i) => (((e + dirn * i) % loop.length) + loop.length) % loop.length);
    }
    const xR = flat[order[0]!]!.x; const xL = flat[order[order.length - 1]!]!.x;
    // The loop's least clearance above the floor over [xa, xb] (its polyline: a P's at 0).
    const segs: [Vector2, Vector2][] = [];
    for (let i = 0; i + 1 < order.length; i += 1) segs.push([flat[order[i]!]!, flat[order[i + 1]!]!]);
    const clearance = (xa: number, xb: number) => {
      let m = Infinity;
      for (const [p, q] of segs) {
        const lo = Math.max(xa, Math.min(p.x, q.x)); const hi = Math.min(xb, Math.max(p.x, q.x));
        if (lo > hi) continue;
        const yAt = (x: number) => (p.x === q.x ? Math.max(p.y, q.y) : p.y + ((q.y - p.y) * (x - p.x)) / (q.x - p.x));
        m = Math.min(m, cam.depth - yAt(lo), cam.depth - yAt(hi));
      }
      return m;
    };
    const rightCols: number[] = []; const leftCols: number[] = [];
    for (let j = k1 + 1; j >= k0; j -= 1) {
      if (colX(j) > xR) rightCols.push(j);
      else if (colX(j) < xL) leftCols.push(j);
    }
    const outer3: V3[] = []; const outer: Vector2[] = [];
    for (let j = k0; j <= k1 + 1; j += 1) { outer3.push(top[at(j)]!); outer.push(new Vector2(colX(j), bow(j))); }
    // A far-row vertex: bowed by at most a quarter of the loop's clearance between its neighbours; beside a P, not at all.
    const farRun = (cols: number[], pAfter: boolean) => {
      cols.forEach((j, i) => {
        const besideP = pAfter ? i === cols.length - 1 : i === 0;
        const xa = colX(j - 1); const xb = colX(j + 1);
        const b = besideP ? 0 : Math.min(bow(j), clearance(xa, xb) / 4);
        outer3.push(far[at(j)]!); outer.push(new Vector2(colX(j), cam.depth - b));
      });
    };
    farRun(rightCols, true);
    for (const i of order) { outer3.push(loop[i]! as V3); outer.push(flat[i]!.clone()); }
    farRun(leftCols, false);
    const plan = planFor([...top, ...far, ...loop, ...(g.Q ?? [])]);
    const tris = span < n ? ShapeUtils.triangulateShape(outer, []) : [];
    if (tris.length < outer.length - 2) {
      band(top, far, wallNormal, radialFacet, plan);
      disc(far, plan);
      return;
    }
    band(top, far, wallNormal, radialFacet, plan, (k) => at(k - k0) < span);
    const c0 = top[at(k0)]!; const c1 = top[at(k0 + 1)]!;
    const sense = facing(offsetOf(c0), offsetOf(c1), offsetOf(far[at(k0)]!), radialFacet([0, 1, 2].map((x) => (c0[x]! + c1[x]!) / 2) as V3))!;
    for (const [i, j, k] of tris) {
      const [p, q, r] = [outer[i!]!, outer[j!]!, outer[k!]!];
      const ccw = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) > 0;
      const tri = ccw === sense > 0 ? [outer3[i!]!, outer3[j!]!, outer3[k!]!] : [outer3[i!]!, outer3[k!]!, outer3[j!]!];
      const mid: V3 = [0, 1, 2].map((x) => (tri[0]![x]! + tri[1]![x]! + tri[2]![x]!) / 3) as V3;
      const fw = radialFacet(mid);
      for (const ps of plan) {
        const pc = ps.length === 0 ? tri : clip(tri, ps);
        if (pc.length) emit(pc.map(offsetOf), pc.map(wallNormal), fw, true);
      }
    }
    // The floor: from the right P round the back of the far ring (every column past it) to the left P.
    const pR = loop[order[0]!]! as V3; const pL = loop[order[order.length - 1]!]! as V3;
    const jR = rightCols[rightCols.length - 1]!; const jL = leftCols[0]!;
    const ring: V3[] = [pR];
    for (let j = jR; j <= jL + n; j += 1) ring.push(far[at(j)]!);
    ring.push(pL);
    if (!dip) {
      // Touching: one P, the far ring's other vertices all on the true circle with it: convex. Fanned from the vertex opposite
      // P, so no fan triangle has P's short edge to a near far-ring vertex as its only base.
      ring.pop();
      const o = Math.floor(ring.length / 2);
      piece([...ring.slice(o), ...ring.slice(0, o)], () => backWorld, backWorld, plan);
      return;
    }
    const qOf = (p: V3) => (p === g.P[0] ? g.Q![0] : g.Q![1]) as V3;
    ring.push(qOf(pL), qOf(pR));
    const flatFloor = ring.map((p) => new Vector2(p[cu], p[cv]));
    const ftris = ShapeUtils.triangulateShape(flatFloor, []);
    if (ftris.length < ring.length - 2) { disc(far, plan); return; }
    for (const [i, j, k] of ftris) piece([ring[i!]!, ring[j!]!, ring[k!]!], () => backWorld, backWorld, plan);
  };
  const meet = headsMeet(h);
  if (meet) {
    // Heads that MEET (fu 1091, heads-meet spec §3; a kept too-deep fault, never plugged): the union. The near piece's wall
    // (or cone) from the entry face to the junction, the far piece's from the far face back to it, and the step's annulus
    // there when the radii differ, facing the wider side's mouth. Where the radii agree (one smooth wall, or a cone's
    // crease) both walls end on the ONE far-end ring, so they share its vertices exactly. A piece that reaches both faces
    // (the other has no length) is one wall. Clipped on their own rings, as every faulted piece.
    const { near, far } = meet;
    const toExitW = vecOf(back.map((x) => -x + 0) as V3);
    const wallOf = (p: Hole, from: V3[], to: V3[]) => {
      if (p.tip === undefined) { band(from, to, wallNormal, radialFacet, planFor([...from, ...to])); return; }
      // A cone (the near piece only: the exit is a counterbore), its normals as the countersink's below.
      const slope = (p.tip - p.radius) / p.depth;
      const m = Math.hypot(1, slope);
      const coneNormal = (q: V3): V3 => { const n = inward(q); n[a] += slope * h.dir; return vecOf([n[0] / m, n[1] / m, n[2] / m]); };
      band(from, to, coneNormal, coneNormal, planFor([...from, ...to]));
    };
    if (!near || !far) {
      const p = (near ?? far)!;
      wallOf(p, holeRing(p, 0), holeRing(p, p.depth));
    } else {
      const farEnd = holeRing(far, far.depth);
      const nearEnd = meet.step ? holeRing(near, near.depth) : farEnd;
      wallOf(near, holeRing(near, 0), nearEnd);
      wallOf(far, holeRing(far, 0), farEnd);
      if (meet.step?.toward === 'entry') band(nearEnd, farEnd, () => backWorld, () => backWorld, planFor([...nearEnd, ...farEnd]));
      else if (meet.step) band(farEnd, nearEnd, () => toExitW, () => toExitW, planFor([...farEnd, ...nearEnd]));
    }
  } else if (h.head) {
    // A headed bore (counterbores spec §6.1; never tilted): the head's wall, a counterbore's annulus at its depth, then
    // the bore's wall and bottom. Each piece's quads clipped on their own rings when the hole is faulted.
    const ps = holePieces(h);
    const head = ps.find((p) => pieceRole(p) === 'head')!;
    const bore = ps.find((p) => pieceRole(p) === 'bore')!;
    const exit = ps.find((p) => pieceRole(p) === 'exit');
    // A through head reaching the far face (too-deep, kept) leaves no bore. Heads that meet never come here (fu 1091: above).
    const hasBore = bore.depth > HOLE_EPS;
    const boreTop = holeRing(bore, 0);
    const headTop = holeRing(head, 0);
    // Fu 1085 (plug-drawn spec §2): a PLUGGED counterbore (pluggedEnds: the ONE decider; only ever a clean hole) draws no wall
    // and no step: the plug fills it (its face disc is plugFacesMesh's), and the bore is closed where the plug sits by a disc
    // facing into it (the plug's underside). Judged only when a row is plugged: every other hole runs today's code.
    const plugged = hasPlugs(board) ? pluggedEnds(board, h, checks) : NOT_PLUGGED;
    const toExit = vecOf(back.map((x) => -x + 0) as V3);
    if (plugged.head) {
      if (hasBore) disc(boreTop, planFor(boreTop), toExit);
    } else if (head.tip !== undefined) {
      // A countersink's cone ends on the bore's mouth ring: the SAME vertex array. Its true normals point into the air,
      // inward with an axial component back toward the mouth: (inward + slope·dir·e_a) / √(1 + slope²), slope = dρ/dt.
      const headFar = hasBore ? boreTop : holeRing(head, head.depth);
      const slope = (head.tip - head.radius) / head.depth;
      const m = Math.hypot(1, slope);
      const coneNormal = (p: V3): V3 => {
        const n = inward(p);
        n[a] += slope * h.dir;
        return vecOf([n[0] / m, n[1] / m, n[2] / m]);
      };
      band(headTop, headFar, coneNormal, coneNormal, planFor([...headTop, ...headFar]));
    } else {
      const headFar = holeRing(head, head.depth);
      band(headTop, headFar, wallNormal, radialFacet, planFor([...headTop, ...headFar]));
      // The step: quads from the head's far ring in to the bore's mouth ring, index-aligned, facing back toward the mouth.
      if (hasBore) band(headFar, boreTop, () => backWorld, () => backWorld, planFor([...headFar, ...boreTop]));
    }
    if (hasBore) {
      const boreFar = holeRing(bore, bore.depth);
      const plan = planFor([...boreTop, ...boreFar]);
      band(boreTop, boreFar, wallNormal, radialFacet, plan);
      if (pointPiece) pointBottom(boreFar, pointPiece);
      else if (!h.through) disc(boreFar, plan);
    }
    if (exit) {
      // fu 572 (far-side counterbore spec §7): the entry's counterbore mirrored at the far face. The exit's wall from the far
      // face's ring (the ring that face opens on) to its step ring, then the step: quads from that ring in to the bore's far
      // ring, index-aligned (both rings' vertex k at the same angle: frameOf reads the axis, not dir), facing back toward
      // the EXIT mouth (+dir). Heads that meet are the union branch above (fu 1091), so an exit here always has a bore.
      const exitTop = holeRing(exit, 0);
      const exitFar = holeRing(exit, exit.depth);
      // A plugged exit (fu 1085): no wall, no step; the bore's far ring closed by a disc facing back up the bore.
      if (plugged.exit) {
        if (hasBore) { const boreFar = holeRing(bore, bore.depth); disc(boreFar, planFor(boreFar)); }
      } else {
        band(exitTop, exitFar, wallNormal, radialFacet, planFor([...exitTop, ...exitFar]));
        if (hasBore) {
          const boreFar = holeRing(bore, bore.depth);
          band(exitFar, boreFar, () => toExit, () => toExit, planFor([...exitFar, ...boreFar]));
        }
      }
    }
  } else if (h.mate?.role === 'cam') {
    // A BOLT (cam-and-bolt spec §5.1): its wall runs from the mouth ring to the intersection loop on the cam's wall, index-
    // aligned (each quad ruled along the bolt's axis), and it has NO bottom: past the loop is the cam's air. A bolt touching
    // or dipping into the cam's floor (fu 599): boltGroove.
    const top = holeRing(h, 0);
    const groove = camGroove(h);
    if (groove === null) {
      const loop = camLoop(h);
      band(top, loop, wallNormal, radialFacet, planFor([...top, ...loop]));
    } else boltGroove(h, top, groove);
  } else if (h.mate?.role === 'bolt') {
    const groove = camGroove(h);
    if (groove === null) camWall(h, holeRing(h, 0), holeRing(h, h.depth));
    else camFloorWall(h, holeRing(h, 0), holeRing(h, h.depth), groove);
  } else if (h.crossing) {
    // A PIN crossing its socket or mortise (fu 1122, pin crossings spec D2): its wall over the wood only, mouth ring to the
    // entry loop and the exit loop to the far ring (index-aligned: each quad ruled along the bit, as a cam bolt's to camLoop),
    // the bottom when blind. Between the loops is the cavity's air. A pin is square and plain (no taper, point or head).
    const top = holeRing(h, 0);
    const far = holeRing(h, h.depth);
    const entry = h.crossing.entry as V3[]; const exit = h.crossing.exit as V3[];
    band(top, entry, wallNormal, radialFacet, planFor([...top, ...entry]));
    const plan = planFor([...exit, ...far]);
    band(exit, far, wallNormal, radialFacet, plan);
    if (!h.through) disc(far, plan);
  } else {
    const top = holeRing(h, 0);
    // A tilted bore's far ring: the exit face's (`reach` axially) or the bottom disc square to the bit (holeBottom). Its
    // vertex k shares ring vertex k's angle about the bit, so each quad is ruled along the bit.
    const far = !tilt ? holeRing(h, h.depth) : h.through ? holeRing(h, h.reach) : holeBottom(h);
    const plan = planFor(h.windows ? [...top, ...far, ...h.windows.flat() as V3[]] : [...top, ...far]);
    // A socket a pin crosses (fu 1122) keeps a window per loop (windowWall); falling back, or with none, the band whole.
    const wall = (nOf: (p: V3) => V3, fwOf: (mid: V3) => V3) => {
      if (!h.windows || !windowWall(top, far, h.windows, nOf, fwOf, plan)) band(top, far, nOf, fwOf, plan);
    };
    if (h.taper !== undefined) {
      // A reamed bore (fu 449, tapered sockets spec §4): a cone narrowing along the unit bit, its true normals into the air,
      // inward with a component back toward the mouth: (inward − k·into) / √(1 + k²), as the countersink's (slope −k).
      const m = Math.hypot(1, h.taper);
      const coneNormal = (p: V3): V3 => { const n = inward(p); return vecOf([0, 1, 2].map((i) => (n[i]! - h.taper! * into[i]!) / m) as V3); };
      wall(coneNormal, coneNormal);
    } else wall(wallNormal, radialFacet);
    if (pointPiece) pointBottom(far, pointPiece);
    else if (!h.through) disc(far, plan);
  }
  const { groups, out: [positions, normals, uvs] } = packGroups(byMaterial.map((m) => [m.pos, m.nor, m.uv]));
  return { positions: positions!, normals: normals!, uvs: uvs!, groups };
}

/**
 * Every hole of a part as ONE geometry (final review 2): each hole's holeMesh, unchanged, concatenated material by
 * material in hole order, so a part draws its holes in one mesh (one draw call per material) rather than one mesh per
 * hole. Every holeMesh is centred on the board, so concatenation needs no offset. Null for a part with no holes: it
 * adds no hole mesh. `checks` as holeMesh's (built once per rebuild by the caller).
 */
export function holesMesh(board: Board, holes: readonly Hole[], bodies: readonly Body[], checks: StockChecks = stockChecks(board)): PartMeshData | null {
  if (holes.length === 0) return null;
  return concatMeshes(holes.map((h) => holeMesh(board, h, bodies, checks)));
}

/**
 * The flush face of every PLUGGED counterbore of a part (fu 1085, plug-drawn spec §2): per plugged end (`pluggedEnds`, the ONE
 * decider) a disc on the face it opens on, from the SAME ring vertices the face is cut at (`holeRing(head, 0)`, or the exit's:
 * what faceTriangles cuts by, so the face, the disc and the rim share every vertex), its normal outward from that face and its
 * triangles wound along it. The face itself stays cut at the ring (its triangulation unchanged). UVs and material slot are the
 * face's own (the facet's plan as bodyMesh's: `p[axis] / tile + offset` on the world offset, slot `axis·2 + sign`), so a plug
 * in the part's own wood is grain matched, seamless but for its rim line. Grouped by the plug's wood, `plugMaterial` or the
 * part's own: each entry is drawn with that wood's six grain materials. Empty for a part with no plugged row (nothing added).
 */
export function plugFacesMesh(board: Board, holes: readonly Hole[], checks?: StockChecks): { material: string; mesh: PartMeshData }[] {
  if (!hasPlugs(board)) return [];
  const sc = checks ?? stockChecks(board);
  const plans = facePlans(board);
  const frame = axisFrame(board);
  const extents = boardExtents(board);
  const [ou, ov] = boardUVOffset(board.id);
  const offsetOf = worldOffsets(board);
  const dims = frame.map((f) => DIMENSION_ORDER.indexOf(f.dim)) as [number, number, number];
  const signs = frame.map((f) => (f.reversed ? -1 : 1));
  const vecOf = (n: V3): V3 => [n[dims[0]]! * signs[0]!, n[dims[1]]! * signs[1]!, n[dims[2]]! * signs[2]!];
  const woods = new Map<string, { pos: number[]; nor: number[]; uv: number[] }[]>();
  // Fu 1100 (b): a plug is cut across the grain of a board, so its top is LONG grain wherever it sits. On an end-grain face it
  // takes a face-grain slot and its own plan (`crossGrainPlan`); on a long-grain face the face's own, grain matched. Fu 1100 (c):
  // a plug whose wood is of ANOTHER family than the part's (a picked solid wood in a sheet good) takes its own plan on every face,
  // its wood's tile, never the sheet's (a sheet's tiles, FIT among them, would stretch or squeeze its grain).
  const kinds = faceGrainKinds(board);
  const family = grainFamily(board.material);
  const faceSlot = kinds.indexOf('face');
  for (const h of holes) {
    if (!h.head) continue;
    const pl = pluggedEnds(board, h, sc);
    if (!pl.head && !pl.exit) continue;
    const row = board.holes.find((r) => r.id === h.row)!;
    const wood = row.plugMaterial ?? board.material;
    let byMaterial = woods.get(wood);
    if (!byMaterial) { byMaterial = Array.from({ length: 6 }, () => ({ pos: [] as number[], nor: [] as number[], uv: [] as number[] })); woods.set(wood, byMaterial); }
    const ps = holePieces(h);
    const a = DIMENSION_ORDER.indexOf(h.axis);
    for (const [on, role, sign] of [[pl.head, 'head', -1], [pl.exit, 'exit', 1]] as const) {
      const p = on ? ps.find((q) => pieceRole(q) === role) : undefined;
      if (!p) continue;
      // Outward: back toward the mouth on the entry face (−dir), on toward the far side on the exit's (+dir).
      const local: V3 = [0, 0, 0];
      local[a] = sign * h.dir;
      const nw = vecOf(local);
      let axis = 0;
      for (let i = 1; i < 3; i += 1) if (Math.abs(nw[i]!) > Math.abs(nw[axis]!) + 1e-9) axis = i;
      const material = axis * 2 + (nw[axis]! > 0 ? 0 : 1);
      const across = kinds[material] === 'end' || grainFamily(wood) !== family;
      const at = across
        ? { out: byMaterial[faceSlot]!, plan: crossGrainPlan(wood, axis as Axis, extents), extents, ou, ov }
        : { out: byMaterial[material]!, plan: plans[material]!, extents, ou, ov };
      const ws = holeRing(p, 0).map(offsetOf);
      for (let i = 1; i + 1 < ws.length; i += 1) {
        const d = facing(ws[0]!, ws[i]!, ws[i + 1]!, nw);
        if (d === null) continue;
        putWall(at, ws[0]!, nw);
        if (d < 0) { putWall(at, ws[i + 1]!, nw); putWall(at, ws[i]!, nw); } else { putWall(at, ws[i]!, nw); putWall(at, ws[i + 1]!, nw); }
      }
    }
  }
  return [...woods].map(([material, byMaterial]) => {
    const { groups, out: [positions, normals, uvs] } = packGroups(byMaterial.map((m) => [m.pos, m.nor, m.uv]));
    return { material, mesh: { positions: positions!, normals: normals!, uvs: uvs!, groups } };
  });
}

/**
 * A plug's top on an END-grain face (fu 1100 (b)), or on any face of a part of another family (fu 1100 (c): a picked solid wood
 * in a sheet good): the face-grain tiling of the plug's own wood over the face's two in-plane
 * world axes, the grain (the tile's u) along the face's LONGER extent (a tie keeps the lower axis). Never FIT in practice (no
 * family's face tile is), honoured if one were.
 */
function crossGrainPlan(wood: string, normal: Axis, extents: readonly number[]): FacePlan {
  const [a, b] = ([0, 1, 2] as Axis[]).filter((i) => i !== normal) as [Axis, Axis];
  const [du, dv]: [Axis, Axis] = extents[b]! > extents[a]! + 1e-9 ? [b, a] : [a, b];
  const [tu, tv] = TILES[grainFamily(wood)].face;
  return {
    kind: 'face',
    swap: false,
    axes: [du, dv],
    tileInches: [tu === FIT ? extents[du]! : tu, tv === FIT ? extents[dv]! : tv],
    fit: [tu === FIT, tv === FIT],
  };
}

/**
 * Every mortise of a part as ONE geometry (apron tenons spec §5.2), beside `holesMesh`: per mortise its four walls (quad i
 * from mouth corner i to i + 1 and down to the bottom's) and its bottom, from the shape's OWN corners — the vertices the face
 * around the mouth is triangulated with (faceTriangles), so the pocket closes the part's mesh exactly. Flat explicit normals
 * facing into the pocket's air (each wall's the prism's side plane's inward normal; the bottom's back toward the mouth; a
 * ROUND-ended mortise's sides, fu 1101, the stadium's true normal at each vertex, `stadiumNormal`), the
 * triangles wound along them (FrontSide). UVs and materials as holeMesh's facets: the plan of the world axis the facet's
 * normal is nearest. A CLEAN mortise (`mortiseInStock`) is drawn whole; a faulted one is clipped to every body (holes' rule),
 * so its walls stop at the stock. Null for a part with none: it adds no mesh.
 */
export function mortisesMesh(board: Board, mortises: readonly MortiseShape[], bodies: readonly Body[], bandTypes?: readonly BandType[]): PartMeshData | null {
  if (mortises.length === 0) return null;
  const plans = facePlans(board);
  const frame = axisFrame(board);
  const extents = boardExtents(board);
  const [ou, ov] = boardUVOffset(board.id);
  const offsetOf = worldOffsets(board);
  const [d0, d1, d2] = frame.map((x) => DIMENSION_ORDER.indexOf(x.dim)) as [number, number, number];
  const [s0, s1, s2] = frame.map((x) => (x.reversed ? -1 : 1));
  const vecOf = (n: V3): V3 => [n[d0]! * s0!, n[d1]! * s1!, n[d2]! * s2!];
  const byMaterial = Array.from({ length: 6 }, () => ({ pos: [] as number[], nor: [] as number[], uv: [] as number[] }));
  // `ns` (a round-ended mortise's side, fu 1101): each vertex's own normal; absent, every vertex takes the facet's `fw`.
  const emit = (ws: V3[], fw: V3, ns?: V3[]) => {
    let axis = 0;
    for (let i = 1; i < 3; i += 1) if (Math.abs(fw[i]!) > Math.abs(fw[axis]!) + 1e-9) axis = i;
    const material = axis * 2 + (fw[axis]! > 0 ? 0 : 1);
    const at = { out: byMaterial[material]!, plan: plans[material]!, extents, ou, ov };
    const nv = (k: number) => (ns ? ns[k]! : fw);
    for (let i = 1; i + 1 < ws.length; i += 1) {
      const d = facing(ws[0]!, ws[i]!, ws[i + 1]!, fw);
      if (d === null) continue;
      putWall(at, ws[0]!, nv(0));
      if (d < 0) { putWall(at, ws[i + 1]!, nv(i + 1)); putWall(at, ws[i]!, nv(i)); } else { putWall(at, ws[i]!, nv(i)); putWall(at, ws[i + 1]!, nv(i + 1)); }
    }
  };
  let planes: Plane[][] | null = null;
  for (const m of mortises) {
    const prism = mortisePrism(m);
    // A fault-free step run out through the end (haunched tenons spec §7.2) is drawn EXACTLY to its trim, as a clean one is.
    const state = mortiseDrawState(board, m, bandTypes);
    const clean = state.clean || state.runsOut;
    if (!clean && !planes) planes = bodies.map((b) => bodyPlanes(b.faces));
    // One wall per ring edge (four on a rectangle; a round-ended mortise's stadium its N, fu 898), each with its side plane's normal;
    // the floor the bottom ring with the bottom cap's (the prism's last plane).
    const [mouth, bottom] = m.haunch ? [m.mouth, m.bottom] : [drawnMouth(m), drawnBottom(m)];
    const n = mouth.length;
    // A pinned mortise (fu 1122, pin crossings spec D3): a stepped one's side walls merged back into their L, so a window is
    // cut from ONE polygon whatever the split diagonal would have crossed.
    const polys: [V3[], V3][] = m.haunch ? steppedWalls(m, prism, clean, m.windows !== undefined)
      : mouth.map((_, i) => [[mouth[i]!, mouth[(i + 1) % n]!, bottom[(i + 1) % n]!, bottom[i]!], prism[i]!.n]);
    // A ROUND-ended mortise's sides (fu 1101) shade as one surface: each vertex the stadium's true normal, into the air
    // (`stadiumNormal` on the mouth's rectangle, reversed). The floor stays flat.
    const sideN = m.round && !m.haunch ? (q: V3): V3 => { const o = stadiumNormal(m.mouth, q); return vecOf([-o[0], -o[1], -o[2]]); } : null;
    const walls = polys.length;
    // A THROUGH mortise has no bottom: its exit is open (the prism opens the exit plane's face as it does the entry's).
    if (!m.through) polys.push([[...bottom], prism[prism.length - 1]!.n]);
    for (const [j, [whole, n]] of polys.entries()) {
      const fw = vecOf(n);
      const nOf = sideN && j < walls ? sideN : null;
      // A wall holding pin loops (fu 1122, spec D3), or a merged L: triangulated in its plane with the loops as holes; every
      // other wall is the one convex piece it always was.
      const pieces = m.windows ? windowedWall(whole, n, m.windows) : [whole];
      for (const poly of pieces) {
        if (clean) { emit(poly.map(offsetOf), fw, nOf ? poly.map(nOf) : undefined); continue; }
        for (const ps of planes!) {
          const plan = clipPlan(ps, poly);
          if (plan === null) continue;
          let piece = poly;
          for (const q of plan) { piece = clipPolygon(piece, q); if (!piece.length) break; }
          if (piece.length) emit(piece.map(offsetOf), fw, nOf ? piece.map(nOf) : undefined);
        }
      }
    }
  }
  const { groups, out: [positions, normals, uvs] } = packGroups(byMaterial.map((x) => [x.pos, x.nor, x.uv]));
  return { positions: positions!, normals: normals!, uvs: uvs!, groups };
}

/**
 * A mortise wall with its pin windows (fu 1122, pin crossings spec D3): the loops of `windows` lying in this wall (on its
 * plane, `n` its unit normal, within 1e-9, their centroid inside it) cut out as holes, the rest triangulated in the wall's plane
 * (earcut, projected by dropping the axis `n` is largest along) into triangles, each emitted by the caller as a convex piece
 * (its winding judged against the wall's normal there). A wall with no loop is returned whole, unless it is a merged L (more
 * than four corners, `steppedWalls`' `merged`), which is triangulated with none. The loops are the pin's own `crossing` arrays,
 * so the pin's wall ends on these very vertices. A triangulation short of its count (V + 2·holes − 2) cuts nothing: the wall's
 * convex pieces whole (the watertight test catches it, never hides it).
 */
function windowedWall(poly: V3[], n: V3, windows: readonly (readonly V3[])[]): V3[][] {
  const drop = Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= Math.abs(n[2]) ? 0 : Math.abs(n[1]) >= Math.abs(n[2]) ? 1 : 2;
  const [u, v] = [0, 1, 2].filter((i) => i !== drop) as [number, number];
  const flat = (p: readonly number[]) => new Vector2(p[u]!, p[v]!);
  const outer = poly.map(flat);
  const insidePoly = (x: Vector2) => {
    let inside = false;
    for (let i = 0, j = outer.length - 1; i < outer.length; j = i, i += 1) {
      const a = outer[i]!; const b = outer[j]!;
      if ((a.y > x.y) !== (b.y > x.y) && x.x < ((b.x - a.x) * (x.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  };
  const holes = windows.filter((loop) => {
    if (!loop.every((q) => Math.abs((q[0]! - poly[0]![0]) * n[0] + (q[1]! - poly[0]![1]) * n[1] + (q[2]! - poly[0]![2]) * n[2]) < 1e-9)) return false;
    const c = [0, 1, 2].map((i) => loop.reduce((t, q) => t + q[i]!, 0) / loop.length);
    return insidePoly(flat(c));
  });
  if (holes.length === 0 && poly.length <= 4) return [poly];
  const cut = (hs: readonly (readonly V3[])[]) => {
    const all = [...poly, ...hs.flat() as V3[]];
    const tris = ShapeUtils.triangulateShape(outer, hs.map((h) => h.map(flat)));
    return tris.length === all.length + 2 * hs.length - 2 ? tris.map(([a, b, c]) => [all[a!]!, all[b!]!, all[c!]!]) : null;
  };
  return cut(holes) ?? (poly.length > 4 ? cut([]) : null) ?? [poly];
}

/**
 * A STEPPED mortise's walls and the step's floor (haunched tenons spec §7.2), each with its inward normal (the main's floor is
 * the caller's): the main's FAR wall whole; each short side's wall — the two pieces' side walls are one plane, an L — as two
 * convex quads split on the diagonal from the far mouth corner to the step floor's inner corner (`stepRoles`' F → K), so no
 * vertex sits at a shared mouth corner (the face's ring has none there: `mouthRing`); the main's shared end wall only BELOW
 * the step's floor (above it the two pieces are one air); the step's floor; and the step's outer wall — none when the step
 * runs out through the end (`trimmed` and `haunch.end`: its corners end on the end plane, whose face the ring opens).
 */
function steppedWalls(m: MortiseShape, prism: readonly Plane[], trimmed: boolean, merged = false): [V3[], V3][] {
  const { sides: [lo, hi], shared } = stepRoles(m, trimmed)!;
  const sp = stepPrism(m)!;
  const far = shared === 1 ? 3 : 1;
  // `merged` (fu 1122, a pinned stepped mortise): each side's L as ONE polygon, F → X → Xb → K → Jb → Fb (the two quads with
  // their shared diagonal F–K dropped), for `windowedWall` to triangulate; never drawn as a fan.
  const sides: [V3[], V3][] = merged
    ? [[[lo.F, lo.X, lo.Xb, lo.K, lo.Jb, lo.Fb], prism[0]!.n], [[hi.F, hi.X, hi.Xb, hi.K, hi.Jb, hi.Fb], prism[2]!.n]]
    : [[[lo.F, lo.X, lo.Xb, lo.K], prism[0]!.n], [[lo.F, lo.K, lo.Jb, lo.Fb], prism[0]!.n],
      [[hi.F, hi.X, hi.Xb, hi.K], prism[2]!.n], [[hi.F, hi.K, hi.Jb, hi.Fb], prism[2]!.n]];
  const out: [V3[], V3][] = [
    [[m.mouth[far]!, m.mouth[(far + 1) % 4]!, m.bottom[(far + 1) % 4]!, m.bottom[far]!], prism[far]!.n],
    ...sides,
    [[lo.K, hi.K, hi.Jb, lo.Jb], prism[shared]!.n],
    [[lo.K, lo.Xb, hi.Xb, hi.K], sp[5]!.n],
  ];
  // The step's outer side has the shared side's index in its own corner order.
  if (!(trimmed && m.haunch!.end)) out.push([[lo.X, hi.X, hi.Xb, lo.Xb], sp[shared]!.n]);
  return out;
}

/** A mesh with explicit normals: positions and normals (xyz), uvs (uv), one group per material in BoxGeometry order. */
export type PartMeshData = { positions: Float32Array; uvs: Float32Array; normals: Float32Array; groups: { start: number; count: number; materialIndex: number }[] };

/**
 * Meshes laid out back to back material by material in BoxGeometry order (as packGroups lays one mesh out), each mesh's
 * slice for a material copied straight in, in mesh order: holesMesh's layout since final review 2, shared by partMesh
 * (chunk c2). No intermediate number arrays: a part rebuilds every drag frame.
 */
function concatMeshes(meshes: readonly PartMeshData[]): PartMeshData {
  const counts = new Array<number>(6).fill(0);
  for (const m of meshes) for (const g of m.groups) counts[g.materialIndex]! += g.count;
  const total = counts.reduce((a, b) => a + b, 0);
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const uvs = new Float32Array(total * 2);
  const groups: { start: number; count: number; materialIndex: number }[] = [];
  const at = new Array<number>(6).fill(0);
  let start = 0;
  counts.forEach((count, materialIndex) => {
    if (count === 0) return;
    groups.push({ start, count, materialIndex });
    at[materialIndex] = start;
    start += count;
  });
  for (const m of meshes) {
    for (const g of m.groups) {
      const v = at[g.materialIndex]!;
      positions.set(m.positions.subarray(g.start * 3, (g.start + g.count) * 3), v * 3);
      normals.set(m.normals.subarray(g.start * 3, (g.start + g.count) * 3), v * 3);
      uvs.set(m.uvs.subarray(g.start * 2, (g.start + g.count) * 2), v * 2);
      at[g.materialIndex] = v + g.count;
    }
  }
  return { positions, normals, uvs, groups };
}

/**
 * Chunk c2, stage 1 (spec §2.1): a SHAPED part's whole mesh (shapedPart: curves or swept profiles), so BoardMesh draws it
 * as ONE mesh, one draw call per material, instead of one mesh per body (313 for an ogee loop). Every body goes through
 * bodyMesh (drawsAsBox is false on a shaped part), which returns explicit normals for one, and is board-centred, so
 * concatenation needs no offset. Not memoised (amendment A3): frozen bodies are shared by every part with one geometryKey,
 * which carries no pose and no id, while positions follow the part's pose and uvs its id; BoardMesh's useMemo, keyed on
 * boardUVSignature, is the memo.
 */
export function partMesh(board: Board, bodies: readonly Body[], holes: readonly Hole[], opts?: MeshOpts): PartMeshData {
  return concatMeshes(bodies.map((body) => {
    const m = bodyMesh(board, body, holes, bodies, opts);
    return { positions: m.positions, uvs: m.uvs, normals: m.normals!, groups: m.groups };
  }));
}

/**
 * Everything boardUVs reads, as one string.
 *
 * BoardMesh memoises the geometry that carries the UV attribute, and a memo
 * keyed on a hand-written list of fields goes stale the moment boardUVs learns
 * to read a new one. That is not hypothetical: `grain` was added in v3 and the
 * list was not updated, so a board's grain silently stopped turning on screen
 * while the document was correct. Keying the memo on this instead means the
 * list lives next to the code that decides it.
 *
 * Walked from boardUVs itself: facePlans reads boardExtents (length, width,
 * thickness), axisDimensions (rotation, posture), faceGrainKinds (grain,
 * posture, rotation), grainFamily (material) and ranks (grain); boardUVs
 * itself also reads id via boardUVOffset, and board.cuts because they
 * determine which solids exist and therefore which `solid` argument
 * BoardMesh will call boardUVs with for each one. `position` and `name` are
 * deliberately absent — boardUVs never reads them, and a board being dragged
 * must not rebuild its geometry every frame.
 *
 * This signature describes the BOARD, not any one solid — it is identical
 * whichever solid boardUVs is asked for, since `solid` never appears in the
 * list above. That is correct for its actual job (keying BoardMesh's memo of
 * facePlans/tileInches/the offset, all of which are board-level), but it
 * means a caller rendering one mesh per solid must not key a per-solid cache
 * on this signature alone — every solid of a board shares one signature and
 * would collide.
 */
export function boardUVSignature(board: Board): string {
  board = geometryBoard(board);
  return [
    board.id,
    board.rotation,
    board.posture,
    board.material,
    board.grain,
    board.length,
    board.width,
    board.thickness,
    // Cuts change which solids exist and therefore which sub-ranges are
    // asked for. v3 shipped a bug of exactly this shape — `grain` was added
    // to what boardUVs reads without updating BoardMesh's memo, so grain
    // silently stopped turning on screen while the document stayed correct.
    // The cut part is read from the shared CUT_GEOMETRY_KEYS table (cuts.ts),
    // not a hand-written list: this list once omitted stopMin/stopMax, and the
    // 3D view kept drawing the old cut after a stop edit (invariant 40).
    board.cuts
      .map((c) => CUT_GEOMETRY_KEYS.map((k) => c[k]).join(','))
      .join(';'),
    // Angle cuts change which bodies exist and which faces are sloped
    // (angle-cuts spec §3.2; invariant 15).
    board.angleCuts.map((c) => angleCutValues(c).join(',')).join(';'),
    // Holes change which faces are opened and add walls (holes spec §3.2; invariant 15).
    board.holes.map((r) => holeRowValues(r).join(',')).join(';'),
    // Curves change which bodies exist and add chord faces (curves spec §3.2; invariant 15).
    board.curves.map((c) => `${c.id}:${curveValues(c)}`).join(';'),
    // Swept profiles (profile runs b1) change which bodies exist; appended only when the view holds one (byte for byte).
    ...(sweptProfiles(board).length > 0 ? [sweptProfiles(board).map((p) => `${p.id}:${profileValues(p)}`).join(';')] : []),
    // Built rectangular tenons (apron tenons spec §3.2) change which bodies exist; appended only when one builds (byte for
    // byte otherwise). Built, never stored: a faulted tenon builds nothing, and what faults it (a band, a mortise) is not above.
    ...(board.rectTenons && builtRectTenons(board).length > 0
      ? [`rt:${builtRectTenons(board).map((t) => `${t.id}:${rectTenonValues(t)}`).join(';')}`]
      : []),
    // TAPERED round tenons (fu 449) are bodies, not view curves, so the curves above miss them; appended only when one builds
    // (a straight round tenon is in its view curves).
    ...(board.tenons && bodyTenons(board).length > 0
      ? [`tt:${bodyTenons(board).map((t) => `${t.id}:${tenonValues(t)}`).join(';')}`]
      : []),
    // Mortises (apron tenons spec §5.2) open faces and add walls, as holes do; appended only when the part has one (byte for
    // byte otherwise). Every stored one, faulted or not (a faulted mortise is still drawn).
    ...(board.mortises && board.mortises.length > 0 ? [`mt:${board.mortises.map((m) => `${m.id}:${mortiseValues(m)}`).join(';')}`] : []),
  ].join('|');
}

/**
 * A per-board offset into the shared texture, so two pine parts sitting edge to
 * edge do not read as clones. Derived from the id rather than drawn at random:
 * the same board must offset the same way on every load. FNV-1a, which is
 * plenty for shuffling a texture.
 */
export function boardUVOffset(id: string): [number, number] {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return [
    (h >>> 0) / 4294967296,
    (Math.imul(h ^ 0x9e3779b9, 48271) >>> 0) / 4294967296,
  ];
}
