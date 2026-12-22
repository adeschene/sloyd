import type { Board, MiterKey } from './types';
import { keptHalfSpace, type V3 } from './angleCuts';
import { slotMiter } from './miterSlots';
import { bodyVolume, clipConvex, partGeometry, type BodyFace } from './bodies';
import { featureTouchesBox, shapedFeatures } from './featureRegions';
import { bodyPlanes, type Plane } from './holes';
import { at, clipSegment, convexPiece, dot, type ConvexPiece } from './hulls';
import { sub } from './vec';
import { boxOf } from './miterSlotFaults';
import { keyEdge, keyPlanes, keyPrism, keyVolume, miterKeyLineSet, miterKeyValues, type KeyLine } from './miterKeys';
import { unionOutline } from './outline';
import { twinFaces } from './seams';
import { DIMENSION_ORDER } from './geometry';

/*
 * A kerf in EASED wood (fu 804, eased keys spec): the ONE home of what is left of a kerf's prism where a profile or a curve has
 * taken the corner it was sawn into. Apart from `miterKeys.ts` because it reads the part's BODIES (which hold
 * no kerf), so its faces lie on the drawn facets exactly. The key is glued in oversize and eased with the corner, so the kerf's
 * wood and the key's are the same solid: the prism inside the bodies. A kerf nothing eases takes the old path, byte for byte.
 */

/** Cubic inches under which a clipped body is no wood (a face of it on the kerf's wall). */
const MIN_WOOD = 1e-9;
/** Inches: a point this near a plane is on it (`clipConvex` leaves 1e-12s; a facet is never this fine). */
const ON = 1e-7;

/** Whether a shaped feature reaches the kerf's prism (its box, closed: a near miss only costs the slower,
 *  equal path), or an angle cut other than the end's miter takes wood off it. False with no usable miter. */
function kerfEased(b: Board, k: MiterKey): boolean {
  if (b.curves.length === 0 && b.profiles.length === 0 && b.angleCuts.length < 2) return false;
  const p = keyPrism(b, k);
  if (!p) return false;
  const own = slotMiter(b, k.end)?.id;
  if (b.angleCuts.some((c) => {
    if (c.id === own) return false;
    const h = keptHalfSpace(b, c);
    return h !== null && [...p.near, ...p.far].some((v) => dot(h.n, v) + h.d < -ON);
  })) return true;
  if (b.curves.length === 0 && b.profiles.length === 0) return false;
  const { view, features } = shapedFeatures(b);
  const box = boxOf([...p.near, ...p.far]);
  return features.some((f) => featureTouchesBox(view, f, box));
}

/** The prism inside each of the part's bodies, as convex face lists. Memoised on the part's shared geometry (`partGeometry`, one object
 *  per distinct shape wherever it stands) and the kerf's numbers, so a drag frame clips nothing (viewport/keysPerf.test.ts). */
function keptBodies(b: Board, k: MiterKey): readonly (readonly BodyFace[])[] {
  const geometry = partGeometry(b);
  let per = KEPT.get(geometry);
  if (!per) { per = new Map(); KEPT.set(geometry, per); }
  const key = miterKeyValues(k);
  const hit = per.get(key);
  if (hit) return hit;
  const planes = keyPlanes(b, k, 0) ?? [];
  const out = planes.length === 0 ? [] : geometry.bodies.flatMap((body) => {
    let faces: BodyFace[] = body.faces;
    for (const h of planes) {
      faces = clipConvex(faces, h);
      if (faces.length < 4) return [];
    }
    return bodyVolume({ box: null, faces }) > MIN_WOOD ? [faces] : [];
  });
  per.set(key, out);
  return out;
}
const KEPT = new WeakMap<object, Map<string, readonly (readonly BodyFace[])[]>>();
const PIECES = new WeakMap<readonly (readonly BodyFace[])[], ConvexPiece[]>();

/** The stretches of the segment `a`–`z` (an edge of the prism) lying in the kept bodies, merged where they touch. */
function keptRuns(bodies: readonly (readonly BodyFace[])[], a: V3, z: V3): [V3, V3][] {
  const d = sub(z, a), len2 = dot(d, d);
  const t = (p: V3) => dot(sub(p, a), d) / len2;
  const runs: [number, number][] = [];
  for (const faces of bodies) {
    const s = clipSegment(bodyPlanes(faces).map((q) => ({ n: q.n, d: q.d + ON })), a, z);
    if (s && t(s[1]) - t(s[0]) > 1e-6) runs.push([t(s[0]), t(s[1])]);
  }
  runs.sort((x, y) => x[0] - y[0]);
  const out: [number, number][] = [];
  for (const r of runs) {
    const l = out[out.length - 1];
    if (l && r[0] <= l[1] + 1e-6) l[1] = Math.max(l[1], r[1]); else out.push([...r]);
  }
  return out.map(([x, y]) => [x < 1e-6 ? a : at(a, x, d), y > 1 - 1e-6 ? z : at(a, y, d)]);
}

/** A kerf's wood as convex pieces, board-local: the whole prism, or in eased wood the prism inside the part's bodies. What a key
 *  half fills. No prism: none. */
export function kerfPieces(b: Board, k: MiterKey): ConvexPiece[] {
  const planes = keyPlanes(b, k, 0);
  if (!planes) return [];
  if (!kerfEased(b, k)) { const p = convexPiece(planes); return p ? [p] : []; }
  const kept = keptBodies(b, k);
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

/** A kerf's volume: `keyVolume`, or in eased wood its pieces'. */
export function kerfWood(b: Board, k: MiterKey): number {
  return kerfEased(b, k) ? kerfPieces(b, k).reduce((s, p) => s + p.volume, 0) : keyVolume(b, k);
}

/**
 * A kerf's lines with their face tag: `miterKeyLineSet`'s, but for a CLEAN kerf in eased wood the outline of each of its two walls
 * inside the bodies (so it follows the easing's facets, tagged `outside`), and what the easing left of the prism's three edges along
 * the run (all of the bottom's two, but where a kept `meets` fault reaches it). No line runs along the easing's facet joints (inv 16).
 */
export function kerfLineSet(b: Board, k: MiterKey, clean: boolean): KeyLine[] {
  if (!clean || !kerfEased(b, k)) return miterKeyLineSet(b, k, clean);
  const g = keyEdge(b, k.end)!;
  const prism = keyPrism(b, k)!;
  const planes = keyPlanes(b, k, 0)!;
  const [miter, , bottom] = planes as [Plane, Plane, Plane];
  const on = (q: Plane, s: readonly V3[]) => s.every((v) => Math.abs(dot(q.n, v) + q.d) <= ON);
  const li = DIMENSION_ORDER.indexOf(g.line);
  const bodies = keptBodies(b, k);
  const walls = [prism.near[0][li]!, prism.far[0][li]!].flatMap((t) => {
    const faces = bodies.flatMap((faces) => faces.filter((f) => f.verts.every((v) => Math.abs(v[li]! - t) <= ON)).map((f) => f.verts));
    return unionOutline(faces, li).map((seg): KeyLine => ({ seg, outside: !on(miter, seg) && !on(bottom, seg) }));
  });
  const along = (i: 0 | 1 | 2, outside: boolean) => keptRuns(bodies, prism.near[i], prism.far[i]).map((seg): KeyLine => ({ seg, outside }));
  return [...walls, ...along(0, true), ...along(1, false), ...along(2, true)];
}

/** A clean kerf's snap points: the corners of its mouth on the outside face and on the corner (P and S of each wall), or in eased
 *  wood the ends of each wall's outside lines that lie on the miter face or the outside face (never a facet joint of the easing,
 *  never the bottom on the miter face, which is inside a glued joint). */
export function kerfSnaps(b: Board, k: MiterKey): V3[] {
  const prism = keyPrism(b, k);
  if (!prism) return [];
  if (!kerfEased(b, k)) return [prism.near[0], prism.near[2], prism.far[0], prism.far[2]];
  const [miter, face] = keyPlanes(b, k, 0)!;
  const out: V3[] = [];
  for (const l of kerfLineSet(b, k, true)) {
    if (!l.outside) continue;
    for (const v of l.seg) {
      if ([miter!, face!].some((q) => Math.abs(dot(q.n, v) + q.d) <= ON) && !out.some((q) => Math.hypot(q[0] - v[0], q[1] - v[1], q[2] - v[2]) <= ON)) out.push(v);
    }
  }
  return out;
}
