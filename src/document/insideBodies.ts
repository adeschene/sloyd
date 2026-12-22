import { bodyVolume, clipConvex, type BodyFace, type partGeometry } from './bodies';
import type { V3 } from './angleCuts';
import { bodyPlanes, type Plane } from './holes';
import type { ConvexPiece } from './hulls';
import { twinFaces } from './seams';

/*
 * A convex cutter INSIDE a part's bodies (fu 804, 790): the ONE home of the clip a kerf in eased wood (`keySolids.ts`) and a through
 * slot running out of a shaped edge (`slotSolids.ts`) are read from. The bodies hold neither, so its faces lie on the drawn facets.
 */

/** Cubic inches under which a clipped body is no wood (a face of it on the cutter's wall). */
const MIN_WOOD = 1e-9;

type Geometry = ReturnType<typeof partGeometry>;
/** One convex face list per body the cutter reaches. */
export type Inside = readonly (readonly BodyFace[])[];

/** The cutter's half-spaces inside each of the part's bodies, as convex face lists. Memoised on the part's shared geometry
 *  (`partGeometry`, one object per distinct shape wherever it stands) and `key`, which names the cutter's numbers, so a drag frame
 *  clips nothing (viewport/keysPerf.test.ts). */
export function insideBodies(geometry: Geometry, key: string, planes: () => readonly Plane[] | null): Inside {
  let per = KEPT.get(geometry);
  if (!per) { per = new Map(); KEPT.set(geometry, per); }
  const hit = per.get(key);
  if (hit) return hit;
  const ps = planes() ?? [];
  const out = ps.length === 0 ? [] : geometry.bodies.flatMap((body) => {
    let faces: BodyFace[] = body.faces;
    for (const h of ps) {
      faces = clipConvex(faces, h);
      if (faces.length < 4) return [];
    }
    return bodyVolume({ box: null, faces }) > MIN_WOOD ? [faces] : [];
  });
  per.set(key, out);
  return out;
}
const KEPT = new WeakMap<object, Map<string, Inside>>();
const PIECES = new WeakMap<Inside, ConvexPiece[]>();

/** The clipped wood as convex pieces, each carrying its inner `seams` (faces against another piece, never drawn). */
export function insidePieces(kept: Inside): ConvexPiece[] {
  const hit = PIECES.get(kept);
  if (hit) return hit;
  const twins = twinFaces(kept.map((faces) => ({ box: null, faces: [...faces] })));
  const out = kept.map((faces) => {
    const verts: V3[] = [];
    for (const f of faces) for (const v of f.verts) if (!verts.some((q) => Math.hypot(q[0] - v[0], q[1] - v[1], q[2] - v[2]) <= 1e-9)) verts.push(v);
    const seams = bodyPlanes(faces.filter((f) => twins.has(f)));
    return { planes: bodyPlanes(faces), verts, volume: bodyVolume({ box: null, faces: [...faces] }), ...(seams.length > 0 ? { seams } : {}) };
  });
  PIECES.set(kept, out);
  return out;
}
