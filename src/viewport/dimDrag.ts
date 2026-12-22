import { cross, dot, len, scale, sub } from '../document/vec';
import type { DrawnDim } from './dimLabels';
import { SCENE_EXTENT } from './extent';
import type { Projector, Vec3 } from './snapPick';

/**
 * Dragging a placed length's line off its points (fu 616): numbers only, the pointer and the store are `GuidePicker`'s.
 * The line moves along ONE direction square to it, picked from the two by the way the pointer leaves, so either is reached without
 * turning the view; the other keeps what it had.
 */

/** The two directions a line running along `run` can be stood off in: the other two world axes for a level or plumb one. For a slanted one,
 *  the one in its own upright (or level) plane and the one square to that. */
export function offsetDirections(run: Vec3): [Vec3, Vec3] {
  const u = scale(run, 1 / len(run));
  const flat = [0, 1, 2].filter((i) => Math.abs(u[i]!) <= 1e-9);
  const axis = (i: number): Vec3 => [i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0];
  if (flat.length === 2) return [axis(flat[0]!), axis(flat[1]!)];
  // The world axis least along it: exactly square to one that lies in a world plane.
  const least = [0, 1, 2].reduce((m, i) => (Math.abs(u[i]!) < Math.abs(u[m]!) ? i : m), 0);
  const c = cross(u, axis(least));
  const first = scale(c, 1 / len(c));
  return [first, flat.length === 1 ? axis(least) : cross(first, u)];
}

/** Under this share of the other's length on screen a direction points too nearly at the eye to be dragged along. */
const EDGE_ON = 0.2;

/** Which of `dirs` a pointer that moved by `move` (canvas pixels) from `at` is dragging along: the one whose screen direction it follows best. */
export function dragDirection(dirs: readonly [Vec3, Vec3], at: Vec3, move: { x: number; y: number }, project: Projector): Vec3 | null {
  const from = project(at);
  if (!from) return null;
  const seen = dirs.map((d) => {
    const to = project([at[0] + d[0], at[1] + d[1], at[2] + d[2]]);
    return to ? { x: to.x - from.x, y: to.y - from.y } : { x: 0, y: 0 };
  });
  const long = seen.map((s) => Math.hypot(s.x, s.y));
  const most = Math.max(...long);
  if (!(most > 1e-6)) return null;
  const follow = seen.map((s, i) => (long[i]! < EDGE_ON * most ? -1 : Math.abs(s.x * move.x + s.y * move.y) / long[i]!));
  return follow[1]! > follow[0]! ? dirs[1] : dirs[0];
}

/** How far along `d` (a unit vector) from `at` the cursor's ray passes nearest, kept within the scene; null looking straight along it. */
export function alongRay(at: Vec3, d: Vec3, ray: { origin: Vec3; dir: Vec3 }): number | null {
  const w = sub(at, ray.origin);
  const c = dot(ray.dir, ray.dir);
  const b = dot(d, ray.dir);
  const den = c - b * b;
  if (!(den > 1e-6 * c)) return null;
  const t = (b * dot(ray.dir, w) - c * dot(d, w)) / den;
  return Math.max(-SCENE_EXTENT, Math.min(SCENE_EXTENT, t));
}

/** The point of a drawn line nearest the cursor on screen: what the pointer took hold of. */
export function heldPoint(d: Pick<DrawnDim, 'line' | 'mid'>, project: Projector, cursor: { x: number; y: number }): Vec3 {
  const [p, q] = [d.line[0]!, d.line[d.line.length - 1]!];
  let best = d.mid;
  let bestAt = Infinity;
  for (let k = 0; k <= 32; k++) {
    const at: Vec3 = [p[0] + ((q[0] - p[0]) * k) / 32, p[1] + ((q[1] - p[1]) * k) / 32, p[2] + ((q[2] - p[2]) * k) / 32];
    const s = project(at);
    const away = s ? Math.hypot(s.x - cursor.x, s.y - cursor.y) : Infinity;
    if (away < bestAt) { best = at; bestAt = away; }
  }
  return best;
}

/** The offset `start` moved `by` along `d`: only that part of it is rounded (`round`, the drag grid), what is square to it kept (inv 25). */
export function draggedOffset(start: Vec3, d: Vec3, by: number, round: (v: number) => number): Vec3 {
  const had = dot(start, d);
  const now = round(had + by);
  // The square part first, so along a world axis the result is `now` itself.
  return [0, 1, 2].map((i) => start[i]! - had * d[i]! + now * d[i]!) as Vec3;
}
