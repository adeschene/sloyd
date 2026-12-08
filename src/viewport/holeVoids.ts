import * as THREE from 'three';
import { holeFaults, holeInStock, holeVoid, stockChecks, type VoidPiece } from '../document/document';
import { cutEntry } from '../document/holeFaults';
import type { Board } from '../document/types';
import type { V3 } from '../document/angleCuts';
import type { Hole } from '../document/holes';
import { pointToLocalXYZ } from '../document/cuts';

/**
 * The X-ray ghost of a part's holes (fu 830): every CLEAN hole's void (`holeVoid`, the rims' own rings) as one non-indexed
 * geometry in BoardMesh's board-local frame (mapped as the rims are), flat normals. Each triangle is wound to face AWAY from
 * its convex piece's centroid, so a `BackSide` material shows the void's inside. Only a CLEAN hole draws one (`drawsVoid`):
 * a faulted hole's real walls are clipped to the stock and a ghost would not be (it keeps its rims on top instead). Null when
 * no hole is drawn.
 */
export function holeVoidGeometry(board: Board, holes: readonly Hole[]): THREE.BufferGeometry | null {
  const checks = stockChecks(board);
  const pos: number[] = [];
  const local = (p: V3) => pointToLocalXYZ(board, { length: p[0], width: p[1], thickness: p[2] });
  for (const h of holes) {
    if (!drawsVoid(board, h, checks)) continue;
    for (const piece of holeVoid(board, h)) emitPiece(piece, local, pos);
  }
  if (pos.length === 0) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function emitPiece(piece: VoidPiece, local: (p: V3) => [number, number, number], pos: number[]): void {
  const [a, b] = piece.walls;
  const c: V3 = [0, 0, 0];
  for (const p of [...a, ...b]) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
  const n = a.length + b.length;
  c[0] /= n; c[1] /= n; c[2] /= n;
  // One triangle, wound so its normal points away from the piece's centroid (judged in the part's own frame, before the
  // board-local map, which may reflect: a reflection flips every winding together, so it is re-judged after mapping).
  const tri = (p: V3, q: V3, r: V3) => {
    const [P, Q, R] = [local(p), local(q), local(r)];
    const C = local(c);
    const u = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]];
    const v = [R[0] - P[0], R[1] - P[1], R[2] - P[2]];
    const nx = u[1]! * v[2]! - u[2]! * v[1]!, ny = u[2]! * v[0]! - u[0]! * v[2]!, nz = u[0]! * v[1]! - u[1]! * v[0]!;
    const out = nx * ((P[0] + Q[0] + R[0]) / 3 - C[0]) + ny * ((P[1] + Q[1] + R[1]) / 3 - C[1]) + nz * ((P[2] + Q[2] + R[2]) / 3 - C[2]);
    if (out >= 0) pos.push(...P, ...Q, ...R); else pos.push(...P, ...R, ...Q);
  };
  const band = (x: readonly V3[], y: readonly V3[]) => {
    for (let k = 0; k < x.length; k += 1) {
      const k1 = (k + 1) % x.length;
      tri(x[k]!, x[k1]!, y[k1]!);
      tri(x[k]!, y[k1]!, y[k]!);
    }
  };
  band(a, b);
  for (const cap of piece.caps) {
    if (cap.inner) band(cap.outer, cap.inner);
    else for (let k = 1; k + 1 < cap.outer.length; k += 1) tri(cap.outer[0]!, cap.outer[k]!, cap.outer[k + 1]!);
  }
}

/**
 * Whether a hole draws a void, the ONE decision BoardMesh's rim split reads too: a hole wholly in the stock (`holeInStock`),
 * or a bore entering through an end cut's face (`cutEntry`; `holeInStock` is false for it by design, its stored mouth lies in
 * the waste) with no fault of its own, whose void runs from the mouth slid onto the cut face, so it is all wood.
 */
export function drawsVoid(board: Board, h: Hole, checks = stockChecks(board)): boolean {
  if (holeInStock(board, h, checks)) return true;
  if (!cutEntry(board, h)) return false;
  const row = board.holes.find((r) => r.id === h.row);
  return row !== undefined && !holeFaults(board, row).some((f) => f.index === h.index);
}
