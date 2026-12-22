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
 * shading only: nothing judged reads it. A piece's `seams` (fu 804) are left out: an eased key is several pieces, and the faces
 * between them would show through a faded part.
 */
export function halfGeometry(board: Board, piece: ConvexPiece, stadium?: readonly V3[]): THREE.BufferGeometry {
  const map = (v: readonly number[]): V3 => pointToLocalXYZ(board, { length: v[0]!, width: v[1]!, thickness: v[2]! });
  const geo = withoutSeams(new ConvexGeometry(piece.verts.map((v) => new THREE.Vector3(...map(v)))), piece, map);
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

/** The hull without its triangles on the piece's seams; the same object when it has none. */
function withoutSeams(geo: THREE.BufferGeometry, piece: ConvexPiece, map: (v: readonly number[]) => V3): THREE.BufferGeometry {
  if (!piece.seams) return geo;
  // Each seam as its own corners, mapped as the hull was: a triangle is on it when its three corners are all among them.
  const onSeam = piece.seams.map((q) => piece.verts.filter((v) => Math.abs(q.n[0] * v[0] + q.n[1] * v[1] + q.n[2] * v[2] + q.d) <= 1e-7).map(map));
  const pos = geo.getAttribute('position'), nor = geo.getAttribute('normal');
  const p: number[] = [], n: number[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    const tri = [i, i + 1, i + 2];
    const is = (j: number, c: V3) => Math.abs(pos.getX(j) - c[0]) + Math.abs(pos.getY(j) - c[1]) + Math.abs(pos.getZ(j) - c[2]) <= 1e-4;   // the hull's positions are 32-bit
    if (onSeam.some((cs) => tri.every((j) => cs.some((c) => is(j, c))))) continue;
    for (const j of tri) { p.push(pos.getX(j), pos.getY(j), pos.getZ(j)); n.push(nor.getX(j), nor.getY(j), nor.getZ(j)); }
  }
  geo.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  return out;
}
