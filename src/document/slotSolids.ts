import type { Board, MiterSlot, Region } from './types';
import type { V3 } from './angleCuts';
import { partGeometry } from './bodies';
import { HOLE_EPS } from './holes';
import { dot, prismPlanes, type ConvexPiece } from './hulls';
import { insideBodies, insidePieces } from './insideBodies';
import { grownRegion, inRegionClosed, isThroughSlot, miterSlotLines, miterSlotValues, slotFace, slotPrism, type SlotFace, type SlotLines } from './miterSlots';
import { slotCore, throughSlotPieces } from './miterSlotFaults';
import { unionOutline } from './outline';
import { DIMENSION_ORDER } from './geometry';
import { sub } from './vec';

/*
 * A THROUGH slot running out of a shaped edge (fu 790): the ONE home of what is left of its prism where a chamfer, a bevel, an edge
 * profile or a curve has taken an end of its run (`slotCore`, the decider's rule). The spline is glued in long and trimmed with the
 * edge, so the slot's wood and the spline's are the same solid: the prism inside the part's bodies. A slot no shaped edge touches
 * takes the old path, byte for byte. Apart from `miterSlots.ts` because it reads the BODIES (which hold no slot).
 */

/** Inches: a point this near a plane is on it (`clipConvex` leaves 1e-12s). */
const ON = 1e-7;

/** Whether a shaped edge touches the slot's run and leaves it a core: the slot is drawn from the bodies. */
function slotEased(b: Board, s: MiterSlot): boolean {
  if (!isThroughSlot(s) || (b.angleCuts.length < 2 && b.curves.length === 0 && b.profiles.length === 0)) return false;
  const core = slotCore(b, s);
  return core !== null && (core[0] > 0 || core[1] < b.width);
}

const kept = (b: Board, s: MiterSlot) => insideBodies(partGeometry(b), `slot:${miterSlotValues(s)}`, () => {
  const p = slotPrism(b, s);
  return p && prismPlanes(p.mouth, p.floor, 0);
});

/** A fault-free through slot's WOOD as convex pieces, board-local: what its spline's half fills and its weight counts. */
export function slotPieces(b: Board, s: MiterSlot): ConvexPiece[] {
  return slotEased(b, s) ? insidePieces(kept(b, s)) : throughSlotPieces(b, s);
}

/** A slot's lines (`SlotLines`), and of them the `exits`: a through slot's edges where it comes out of the part, seen without
 *  hidden lines. `openings`: the outline a through slot leaves on the faces of a rectangular cut it opens into (fu 791), each line with
 *  the way its face looks (into the cut's air); in no other list. */
interface SlotDrawing extends SlotLines { exits: [V3, V3][]; openings: { seg: [V3, V3]; n: V3 }[] }

/**
 * Every reader's lines of a stored slot (inv 16): `miterSlotLines`', the exits those lying ON one width face; or, for a CLEAN
 * through slot in a shaped edge, the outlines of its mouth, floor and two walls inside the bodies, each edge once, so they follow the edge's
 * facets and no line runs along a facet joint. `unionOutline` works square to an axis, so the outlines are taken in the slot
 * face's own frame (u, v, n: orthogonal), where all four faces are.
 */
export function slotDrawing(b: Board, s: MiterSlot, clean: boolean, regions: readonly Region[] = []): SlotDrawing {
  if (!clean || !slotEased(b, s)) {
    const l = miterSlotLines(b, s, clean, regions);
    // ON one width face: both endpoints on the SAME plane (a floor's long edge runs from one width face to the other).
    const onWidth = ([A, E]: [V3, V3]) => [0, b.width].some((w) => Math.abs(A[1]! - w) <= HOLE_EPS && Math.abs(E[1]! - w) <= HOLE_EPS);
    return { ...l, exits: isThroughSlot(s) ? [...l.walls, ...l.floor].filter(onWidth) : [], openings: clean ? openings(b, s, regions, l) : [] };
  }
  const { mouth, floor, walls, near, far } = bodyOutlines(b, s);
  return { mouth, walls, floor, exits: [...walls, ...floor.filter((g) => !near(g) && !far(g))], openings: [] };
}

/** The outlines of a through slot's mouth, floor and two walls inside the part's bodies, board-local; a wall's edges on the mouth or the
 *  floor are theirs alone. `near`, `far`: whether a segment runs along one wall. */
function bodyOutlines(b: Board, s: MiterSlot) {
  const f = slotFace(b, s.end)!;
  const [v0, v1] = wallsAt(f, slotPrism(b, s)!.mouth);
  const into = (p: V3): V3 => { const d = sub(p, f.o); return [dot(d, f.u) / dot(f.u, f.u), dot(d, f.v) / dot(f.v, f.v), dot(d, f.n)]; };
  const back = (q: V3): V3 => [0, 1, 2].map((i) => f.o[i]! + q[0] * f.u[i]! + q[1] * f.v[i]! + q[2] * f.n[i]!) as V3;
  const faces = kept(b, s).flatMap((body) => body.map((x) => x.verts.map(into)));
  const on = (axis: 0 | 1 | 2, at: number) => (seg: readonly V3[]) => seg.every((p) => Math.abs(p[axis] - at) <= ON);
  const outline = (axis: 1 | 2, at: number) => unionOutline(faces.filter(on(axis, at)), axis);
  const [onMouth, onFloor] = [on(2, 0), on(2, s.depth)];
  const walls = [...outline(1, v0), ...outline(1, v1)].filter((g) => !onMouth(g) && !onFloor(g));
  const out = (segs: [V3, V3][]) => segs.map(([a, z]): [V3, V3] => [back(a), back(z)]);
  const along = (at: number) => (g: [V3, V3]) => on(1, at)(g.map(into));
  return { mouth: out(outline(2, 0)), walls: out(walls), floor: out(outline(2, s.depth)), near: along(v0), far: along(v1) };
}

/**
 * The outline a CLEAN through slot leaves on the faces of the rectangular cuts it opens into (fu 791): of its floor's and walls' outlines inside
 * the bodies, what lies on a cut's face INTERIOR to the stock (a face on the stock's own has air on both sides: `grownRegion`) and is
 * not drawn already (`lines`), nor in the cut's own corner, on two of its faces: that is the part's edge, or no edge where a wall is flush with the cut's bottom. Where the kerf meets the miter face is that face's edge, not listed.
 */
function openings(b: Board, s: MiterSlot, regions: readonly Region[], lines: SlotLines): SlotDrawing['openings'] {
  if (!isThroughSlot(s) || regions.length === 0) return [];
  const p = slotPrism(b, s);
  if (!p) return [];
  const verts = [...p.mouth, ...p.floor];
  const crossed = regions.map((r) => grownRegion(b, r)).filter((r) =>
    DIMENSION_ORDER.every((d, i) => Math.max(...verts.map((q) => q[i]!)) > r[d][0] + HOLE_EPS && Math.min(...verts.map((q) => q[i]!)) < r[d][1] - HOLE_EPS));
  if (crossed.length === 0) return [];
  const drawn = [...lines.mouth, ...lines.walls, ...lines.floor];
  const o = bodyOutlines(b, s);
  return [...o.walls, ...o.floor].flatMap((seg) => {
    if (drawn.some((g) => seg.every((x) => onSegment(g, x)))) return [];
    const faces = crossed.flatMap((r) => (seg.every((x) => inRegionClosed(r, x)) ? DIMENSION_ORDER.flatMap((d, i) =>
      ([0, 1] as const).filter((w) => Number.isFinite(r[d][w]) && seg.every((x) => Math.abs(x[i]! - r[d][w]) <= ON)).map((w) => {
        const n: V3 = [0, 0, 0]; n[i] = w === 0 ? 1 : -1; return n;
      })) : []));
    const n = faces[0];
    return n && faces.every((m) => dot(m, n) !== 0) ? [{ seg, n }] : [];
  });
}

/** Whether `x` lies on segment `g`, to `ON`. */
function onSegment([a, z]: readonly [V3, V3], x: V3): boolean {
  const d = sub(z, a), e = sub(x, a);
  const t = Math.max(0, Math.min(1, dot(e, d) / dot(d, d)));
  return [0, 1, 2].every((i) => Math.abs(e[i]! - t * d[i]!) <= ON);
}

/** Where the slot's two long walls stand along the face's v. */
const wallsAt = (f: SlotFace, mouth: readonly V3[]): [number, number] =>
  [mouth[0]!, mouth[3]!].map((p) => dot(sub(p, f.o), f.v) / dot(f.v, f.v)) as [number, number];

/** A through slot's snap points on its mouth: the ends of the drawn mouth lines (in a shaped edge, of the two long ones only: never
 *  a facet joint), and the mouth's centre unless it is in air. `clean` false: the centre is the caller's to judge. */
export function throughSlotSnaps(b: Board, s: MiterSlot, clean: boolean, regions: readonly Region[]): { corners: V3[]; centre: V3 | null } {
  const p = slotPrism(b, s);
  if (!p) return { corners: [], centre: null };
  const c = [0, 1, 2].map((i) => (p.mouth[0][i]! + p.mouth[1][i]! + p.mouth[2][i]! + p.mouth[3][i]!) / 4) as V3;
  const { mouth } = slotDrawing(b, s, clean, regions);
  if (!clean || !slotEased(b, s)) return { corners: mouth.flat(), centre: regions.some((r) => inRegionClosed(grownRegion(b, r), c)) ? null : c };
  const f = slotFace(b, s.end)!;
  const [v0, v1] = wallsAt(f, p.mouth);
  const v = (x: V3) => dot(sub(x, f.o), f.v) / dot(f.v, f.v);
  const long = mouth.filter((g) => [v0, v1].some((at) => g.every((x) => Math.abs(v(x) - at) <= ON)));
  const inWood = insidePieces(kept(b, s)).some((q) => q.planes.every((h) => dot(h.n, c) + h.d >= -ON));
  return { corners: long.flat(), centre: inWood ? c : null };
}
