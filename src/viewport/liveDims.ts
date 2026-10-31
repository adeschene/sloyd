import { isCovered, partsBounds, worldParts } from '../document/document';
import type { Bounds } from '../document/geometry';
import type { SloydDocument } from '../document/types';

/**
 * Live dimensions (fu 258; live dimensions spec §3–§4): the selection's overall world width, height and depth as three
 * dimension lines on its box. Numbers only — the component formats the labels (the `→ units` edge is `LiveDims.tsx`'s).
 * Nothing here is stored; the box is derived from the document on every change, so a drag shows the size live.
 */

export type Axis = 'x' | 'y' | 'z';
export type P = [number, number, number];
/** The camera's side of the box per axis: +1 is the max face. */
export type Side = [1 | -1, 1 | -1, 1 | -1];

export interface LiveDimLine {
  axis: Axis;
  value: number;
  line: [P, P];
  /** One extension line per end, from the box face to `EXT_OVER` past the line (they mark the ends; no ticks). */
  ext: [[P, P], [P, P]];
  mid: P;
}

/** How far an extension line runs past its dimension line, in inches. */
export const EXT_OVER = 0.25;
/** An axis within this angle of the view direction is edge-on and not drawn. */
const EDGE_ON_COS = Math.cos((15 * Math.PI) / 180);

/**
 * The selection's world box: `partsBounds` over the world parts it covers (inv 57 R2 — a leaning part leaned, an assembly
 * whole), or null when it covers none. Hidden parts COUNT, as in Stretch's `itemExtents` and the Plans sheet (spec §3).
 */
export function liveBox(doc: SloydDocument, selectedIds: readonly string[]): Bounds | null {
  if (selectedIds.length === 0) return null;
  const set = new Set(selectedIds);
  return partsBounds(worldParts(doc).filter((p) => isCovered(p.id, set)));
}

const INDEX: Record<Axis, number> = { x: 0, y: 1, z: 2 };

/** Which side of the box's centre the camera is on, per axis; a tie is +1, so a level camera never flickers. */
export function octantOf(box: Bounds, camera: readonly number[]): Side {
  const s = (k: number): 1 | -1 => (camera[k]! >= (box.min[k]! + box.max[k]!) / 2 ? 1 : -1);
  return [s(0), s(1), s(2)];
}


/** Below this, the view is square-on to an axis (within 15° of perpendicular to it): its near face means nothing. */
const SQUARE_SIN = Math.sin((15 * Math.PI) / 180);

/**
 * The side each line is pushed to (spec §4, amended in the browser check): the camera's octant, except on an X or Z axis
 * the view is square-on to (a Front, Side or Top view, or near one), where the camera's side would be an accident of where
 * the camera stands and could put the line INSIDE the piece. There the line goes OUTWARD from the whole piece — the side
 * of `piece`'s centre the selection's centre is on — and only a tie (the selection centred on the piece) keeps the camera.
 */
export function sideFor(box: Bounds, camera: readonly number[], viewDir: readonly number[], piece: Bounds | null): Side {
  const side = octantOf(box, camera);
  if (!piece) return side;
  const n = Math.hypot(viewDir[0]!, viewDir[1]!, viewDir[2]!);
  for (const k of [0, 2]) {
    if (n === 0 || Math.abs(viewDir[k]!) / n >= SQUARE_SIN) continue;
    const off = (box.min[k]! + box.max[k]!) / 2 - (piece.min[k]! + piece.max[k]!) / 2;
    if (Math.abs(off) > 1e-9) side[k] = off > 0 ? 1 : -1;
  }
  return side;
}

/** True when `axis` is within 15° of `viewDir` (any length): its line would collapse to a dot under its label. */
export function edgeOn(axis: Axis, viewDir: readonly number[]): boolean {
  const n = Math.hypot(viewDir[0]!, viewDir[1]!, viewDir[2]!);
  return n > 0 && Math.abs(viewDir[INDEX[axis]]!) / n > EDGE_ON_COS;
}

/** The gap between the box and its dimension lines: 6% of the diagonal, between 1/2" and 3". */
export function liveGap(box: Bounds): number {
  const d = Math.hypot(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]);
  return Math.min(3, Math.max(0.5, 0.06 * d));
}

/**
 * The three lines on the box's near, lower edges (spec §4): width along X at the bottom of the near Z face, pushed toward
 * the camera in Z; depth along Z at the bottom of the near X face, pushed out in X; height up the near X face at the FAR Z
 * edge (off the corner where the other two meet; the near one when Z is edge-on), pushed out in X. A push along the VIEW
 * axis would project to nothing (A4): when it is edge-on, width and depth push DOWN below the box instead, and height
 * pushes out along Z from the near Z face. In x, y, z order, edge-on axes dropped.
 */
export function liveDimLines(box: Bounds, side: Side, viewDir: readonly number[]): LiveDimLine[] {
  const { min, max } = box;
  const g = liveGap(box);
  const [sx, , sz] = side;
  const xN = sx > 0 ? max[0] : min[0];
  const zN = sz > 0 ? max[2] : min[2];
  const xOn = edgeOn('x', viewDir);
  const zOn = edgeOn('z', viewDir);
  // Height stands on the FAR Z edge, off the corner the depth line starts from; with no depth line (Z edge-on) it takes
  // the near edge, which in perspective is the one that projects OUTSIDE the part (the back edge falls inward over it).
  const zF = zOn ? zN : sz > 0 ? min[2] : max[2];

  /** A line along `axis` through `base`, pushed along axis `k` by `sign`·g off the face at `face`, with its extension lines. */
  const make = (axis: Axis, base: P, k: number, sign: number, face: number): LiveDimLine => {
    const a = INDEX[axis];
    const at = (t: number, push: number): P => {
      const p: P = [base[0], base[1], base[2]];
      p[a] = t;
      p[k] = push;
      return p;
    };
    const on = face + sign * g;
    const over = face + sign * (g + EXT_OVER);
    const line: [P, P] = [at(min[a]!, on), at(max[a]!, on)];
    const mid = at((min[a]! + max[a]!) / 2, on);
    return {
      axis, value: max[a]! - min[a]!, line, mid,
      ext: [[at(min[a]!, face), at(min[a]!, over)], [at(max[a]!, face), at(max[a]!, over)]],
    };
  };

  const out: LiveDimLine[] = [];
  if (!xOn) out.push(zOn ? make('x', [0, 0, zN], 1, -1, min[1]) : make('x', [0, min[1], 0], 2, sz, zN));
  if (!edgeOn('y', viewDir)) out.push(xOn ? make('y', [xN, 0, 0], 2, sz, zN) : make('y', [0, 0, zF], 0, sx, xN));
  if (!zOn) out.push(xOn ? make('z', [xN, 0, 0], 1, -1, min[1]) : make('z', [0, min[1], 0], 0, sx, xN));
  return out;
}
