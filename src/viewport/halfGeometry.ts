import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import type { Board } from '../document/types';
import type { V3 } from '../document/angleCuts';
import { stadiumNormal, type ConvexPiece } from '../document/hulls';
import { pointToLocalXYZ } from '../document/cuts';

/**
 * One drawn half's geometry (a through spline's, a key's, a loose tenon's; `BoardMesh`): the convex piece's hull, its vertices
 * mapped into the part's group by `pointToLocalXYZ` FIRST (so a turn's reflection never flips the winding: the hull is built where
 * it is drawn). With `stadium` (fu 1102: a ROUND loose tenon's or a Domino's half, `looseTenonHalves`), the section rectangle its
 * rings were built from, board-local: every triangle that is not a cap (its normal not along the rectangle's) takes, at each
 * vertex, the stadium's true outward normal (`stadiumNormal` on the rectangle mapped the same way: `pointToLocalXYZ` is a signed
 * permutation plus a shift, an isometry, so the normal is read straight off the drawn positions), so the half shades as one
 * surface, as the round-ended mortise around it does (fu 1101). Without it, the plain `ConvexGeometry`, byte for byte. For
 * shading only: nothing judged reads it.
 */
export function halfGeometry(board: Board, piece: ConvexPiece, stadium?: readonly V3[]): THREE.BufferGeometry {
  const map = (v: readonly number[]): V3 => pointToLocalXYZ(board, { length: v[0]!, width: v[1]!, thickness: v[2]! });
  const geo = new ConvexGeometry(piece.verts.map((v) => new THREE.Vector3(...map(v))));
  if (!stadium) return geo;
  const rect = stadium.map(map);
  const e1 = rect[1]!.map((x, i) => x - rect[0]![i]!), e2 = rect[3]!.map((x, i) => x - rect[0]![i]!);
  const rn = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
  const rl = Math.hypot(rn[0]!, rn[1]!, rn[2]!);
  const pos = geo.getAttribute('position'), nor = geo.getAttribute('normal');
  // ConvexHull's faces are triangles, each vertex carrying its face's normal.
  for (let i = 0; i < pos.count; i += 3) {
    const along = (nor.getX(i) * rn[0]! + nor.getY(i) * rn[1]! + nor.getZ(i) * rn[2]!) / rl;
    if (Math.abs(along) > 1 - 1e-6) continue;   // a cap (the mouth or the inner end): flat
    for (let j = i; j < i + 3; j += 1) {
      const n = stadiumNormal(rect, [pos.getX(j), pos.getY(j), pos.getZ(j)]);
      nor.setXYZ(j, n[0], n[1], n[2]);
    }
  }
  nor.needsUpdate = true;
  return geo;
}
