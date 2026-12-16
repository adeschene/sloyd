import * as THREE from 'three';
import { holeFaults, holeInStock, holeVoid, stockChecks, type VoidPiece } from '../document/document';
import { cutEntry, openNotch } from '../document/holeFaults';
import type { Board } from '../document/types';
import type { V3 } from '../document/angleCuts';
import type { Hole } from '../document/holes';
import { axisFrame, boardExtents, toWorldOffset } from '../document/geometry';

/**
 * The X-ray ghost of a part's holes (fu 830): every CLEAN hole's void (`holeVoid`, the rims' own rings) as one non-indexed
 * geometry in BoardMesh's board-local frame (mapped as the rims are), flat normals written per triangle. Each triangle is wound to face AWAY from
 * its convex piece's centroid, so a `BackSide` material shows the void's inside. Only a CLEAN hole (or clean open notch) draws one (`drawsVoid`):
 * a faulted hole's real walls are clipped to the stock and a ghost would not be (it keeps its rims on top instead). Null when
 * no hole is drawn.
 */
export function holeVoidGeometry(board: Board, holes: readonly Hole[]): THREE.BufferGeometry | null {
  const checks = stockChecks(board);
  const local = localMap(board);
  const pieces = holes.filter((h) => drawsVoid(board, h, checks)).flatMap((h) => holeVoid(board, h, checks));
  // Sized exactly up front (a growing number[] cost more than the triangulation): a band is 2 triangles per ring vertex
  // (per ring EDGE when the rings are open), a fanned cap or a triangulated simple polygon its vertex count less 2.
  const tris = pieces.reduce((n, p) => n + 2 * (p.walls[0].length - (p.open ? 1 : 0))
    + p.caps.reduce((m, c) => m + (c.polygon ? c.polygon.length - 2 : c.inner ? 2 * c.outer.length : c.outer.length - 2), 0), 0);
  if (tris === 0) return null;
  const out: Sink = { pos: new Float32Array(tris * 9), nor: new Float32Array(tris * 9), at: 0 };
  for (const piece of pieces) emitPiece(piece, local, out);
  const g = new THREE.BufferGeometry();
  // A degenerate triangle is skipped, so the arrays may be longer than what was written: draw only the written part.
  g.setAttribute('position', new THREE.BufferAttribute(out.pos.subarray(0, out.at), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(out.nor.subarray(0, out.at), 3));
  return g;
}

type L3 = [number, number, number];
interface Sink { pos: Float32Array; nor: Float32Array; at: number }

function emitPiece(piece: VoidPiece, local: (p: V3) => L3, out: Sink): void {
  const { pos, nor } = out;
  // Every ring vertex is mapped ONCE (a ring is shared by a wall and a cap); the winding is judged after the map, which may
  // reflect an axis (a reflection flips every winding together).
  const mapped = new Map<V3, L3>();
  const at = (p: V3): L3 => { let q = mapped.get(p); if (!q) { q = local(p); mapped.set(p, q); } return q; };
  const [a, b] = piece.walls;
  const C: L3 = [0, 0, 0];
  for (const p of [...a, ...b]) { const q = at(p); C[0] += q[0]; C[1] += q[1]; C[2] += q[2]; }
  const n = a.length + b.length;
  C[0] /= n; C[1] /= n; C[2] /= n;
  // One triangle, wound so its normal points away from the piece's centroid; its flat normal written beside it (three's
  // computeVertexNormals cost two thirds of the build on a 42-hole side).
  const tri = (p: V3, q: V3, r: V3) => {
    const P = at(p), Q = at(q), R = at(r);
    const ux = Q[0] - P[0], uy = Q[1] - P[1], uz = Q[2] - P[2];
    const vx = R[0] - P[0], vy = R[1] - P[1], vz = R[2] - P[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const side = nx * ((P[0] + Q[0] + R[0]) / 3 - C[0]) + ny * ((P[1] + Q[1] + R[1]) / 3 - C[1]) + nz * ((P[2] + Q[2] + R[2]) / 3 - C[2]);
    const l = Math.hypot(nx, ny, nz);
    if (!(l > 0)) return; // degenerate: nothing to draw
    const s = side >= 0 ? 1 / l : -1 / l;
    const [B, D] = side >= 0 ? [Q, R] : [R, Q];
    let i = out.at;
    pos[i] = P[0]; pos[i + 1] = P[1]; pos[i + 2] = P[2];
    pos[i + 3] = B[0]; pos[i + 4] = B[1]; pos[i + 5] = B[2];
    pos[i + 6] = D[0]; pos[i + 7] = D[1]; pos[i + 8] = D[2];
    const fx = nx * s, fy = ny * s, fz = nz * s;
    for (let k = 0; k < 3; k += 1, i += 3) { nor[i] = fx; nor[i + 1] = fy; nor[i + 2] = fz; }
    out.at += 9;
  };
  const band = (x: readonly V3[], y: readonly V3[], open = false) => {
    for (let k = 0; k < x.length - (open ? 1 : 0); k += 1) {
      const k1 = (k + 1) % x.length;
      tri(x[k]!, x[k1]!, y[k1]!);
      tri(x[k]!, y[k1]!, y[k]!);
    }
  };
  band(a, b, piece.open);
  for (const cap of piece.caps) {
    if (cap.polygon) for (const [i, j, k] of triangulatePlanar(cap.polygon)) tri(cap.polygon[i]!, cap.polygon[j]!, cap.polygon[k]!);
    else if (cap.inner) band(cap.outer, cap.inner);
    else for (let k = 1; k + 1 < cap.outer.length; k += 1) tri(cap.outer[0]!, cap.outer[k]!, cap.outer[k + 1]!);
  }
}

/** A planar simple polygon's triangles (index triples), triangulated in its plane: projected by dropping the coordinate its
 *  (Newell) normal is largest along. Winding is not kept: `emitPiece`'s `tri` re-winds every triangle. */
function triangulatePlanar(poly: readonly V3[]): number[][] {
  const nrm = [0, 0, 0];
  for (let i = 0; i < poly.length; i += 1) {
    const p = poly[i]!; const q = poly[(i + 1) % poly.length]!;
    nrm[0] += (p[1] - q[1]) * (p[2] + q[2]);
    nrm[1] += (p[2] - q[2]) * (p[0] + q[0]);
    nrm[2] += (p[0] - q[0]) * (p[1] + q[1]);
  }
  const drop = Math.abs(nrm[0]!) >= Math.abs(nrm[1]!) && Math.abs(nrm[0]!) >= Math.abs(nrm[2]!) ? 0 : Math.abs(nrm[1]!) >= Math.abs(nrm[2]!) ? 1 : 2;
  const [u, v] = [0, 1, 2].filter((i) => i !== drop) as [number, number];
  return THREE.ShapeUtils.triangulateShape(poly.map((p) => new THREE.Vector2(p[u], p[v])), []);
}

/**
 * Whether a hole draws a void, the ONE decision BoardMesh's rim split reads too: a hole wholly in the stock (`holeInStock`),
 * or a bore entering through an end cut's face (`cutEntry`; `holeInStock` is false for it by design, its stored mouth lies in
 * the waste) with no fault of its own, whose void runs from the mouth slid onto the cut face, so it is all wood; or an OPEN
 * notch (`openNotch`, fu 1098 (e)) with no fault of its own, whose void is cut back to the stock at its edge (`holeVoid`).
 */
export function drawsVoid(board: Board, h: Hole, checks = stockChecks(board)): boolean {
  if (holeInStock(board, h, checks)) return true;
  if (!cutEntry(board, h) && !openNotch(board, h)) return false;
  const row = board.holes.find((r) => r.id === h.row);
  return row !== undefined && !holeFaults(board, row).some((f) => f.index === h.index);
}

/** `pointToLocalXYZ` (cuts.ts) with the frame and extents computed once: the same expression per axis, so the same numbers. */
function localMap(board: Board): (p: V3) => L3 {
  const extents = boardExtents(board);
  const frame = axisFrame(board);
  const pt = (p: V3, dim: string) => (dim === 'length' ? p[0] : dim === 'width' ? p[1] : p[2]);
  return (p) => frame.map(({ dim }, axis) => toWorldOffset(board, axis, pt(p, dim), frame) - extents[axis]! / 2) as L3;
}
