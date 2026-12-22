import type { Board, Cut, RectTenon } from './types';
import { axisDimensions, positionAxisOf } from './geometry';
import { clippedRegion, cutRemovesNothing, cutRegion, hasUndercut, reachedRegion } from './cuts';
import { builtRectTenons, hasRectTenons, isTail, neckOf, rectTenonCorners } from './rectTenons';
import { featuresMeeting } from './roundTenons';
import { toWorld } from './snapPoints';
import { TOUCH } from './checkTolerances';
import { EPS } from './tolerance';
import { leans } from './lean';

/**
 * SLIDING DOVETAILS (fu 500, sliding dovetails spec S3, S4), the RECOGNISER: a flared rect tenon (`RectTenon.flare`, the tail) slid along an
 * undercut cut (`Cut.undercut`, the socket). Nothing about the joint is stored but the two features. The planner is
 * `slidingDovetails.ts` (apart: the checks read this module, and the planner reads the checks).
 */

/** A seated tail: board indices into the parts given, the tenon's id on `tail` and the cut's on `socket`. */
interface SlidingJoint { tail: number; socket: number; tenon: string; cut: string }

/** Two sizes the joint must share (neck and mouth): the plan's own arithmetic, never a tolerance for a loose fit. */
const SIZE_EPS = 1e-6;

export type SocketFault = 'size' | 'closed' | 'meets';

/**
 * THE socket decider (spec S3) for undercut cut `c` of `b`, in order: `size` (the floor runs past the part either side of the position
 * axis, no wood is left under it, or it removes nothing); `closed` (no end open: a tail could never slide in); `meets` (another feature
 * reaches it; `run`, a span along the cut's run, narrows that to where a tail sits, so a socket may run out into a rabbet). A faulted
 * socket is still cut, as any cut is; it holds nothing.
 */
export function socketFaults(b: Board, c: Cut, run?: readonly [number, number]): SocketFault[] {
  if (c.undercut === undefined) return [];
  if (cutRemovesNothing(b, c)) return ['size'];
  const out: SocketFault[] = [];
  const pos = positionAxisOf(c.face, c.across);
  const by = c.undercut * c.depth;
  if (c.offset - by <= EPS || c.offset + c.width + by >= b[pos] - EPS || c.depth >= b[c.face] - EPS) out.push('size');
  if (c.stopMin > EPS && c.stopMax > EPS) out.push('closed');
  const zone = reachedRegion(b, c);
  if (run) zone[c.across] = [Math.max(zone[c.across][0], run[0]), Math.min(zone[c.across][1], run[1])];
  const others = { ...b, cuts: b.cuts.filter((x) => x.id !== c.id) };
  // An edging band is no obstacle: the socket is cut through it.
  if (featuresMeeting(others, zone, 'min', null).some((f) => f !== 'band')) out.push('meets');
  return out;
}

type Box = { min: number[]; max: number[] };
const boxOf = (ps: readonly (readonly number[])[]): Box => ({
  min: [0, 1, 2].map((k) => Math.min(...ps.map((p) => p[k]!))), max: [0, 1, 2].map((k) => Math.max(...ps.map((p) => p[k]!))),
});

/**
 * Whether tail `t` of world part `a` is SEATED in socket `c` of world part `b` (spec S4): both parts level; `t` built and `c`
 * fault-free where the tail sits; the tail's length into the socket's face, its thickness across the socket and its width along the
 * run; the slopes equal (1e-9); the neck as wide as the mouth (1e-6) and standing on it (`TOUCH`); the shoulder on the face
 * (`TOUCH`); the tail inside the run (`TOUCH`) and no longer than the socket is deep (`TOUCH`).
 */
function slidIn(a: Board, t: RectTenon, b: Board, c: Cut): boolean {
  if (a.id === b.id || t.flare === undefined || c.undercut === undefined || Math.abs(t.flare - c.undercut) > EPS) return false;
  if (leans(a) || leans(b) || cutRemovesNothing(b, c)) return false;
  if (Math.abs(neckOf(t) - c.width) > SIZE_EPS || t.length > c.depth + TOUCH) return false;
  const da = axisDimensions(a), db = axisDimensions(b);
  const kf = da.indexOf('length'), kp = da.indexOf('thickness'), kr = da.indexOf('width');
  if (db[kf] !== c.face || db[kr] !== c.across) return false;
  const world = (x: Board, p: readonly number[]) => toWorld(x, { length: p[0]!, width: p[1]!, thickness: p[2]! });
  const corners = rectTenonCorners(a, t);
  if (corners.length < 8) return false;
  const neck = boxOf(corners.slice(0, 4).map((p) => world(a, p)));
  const tip = boxOf(corners.slice(4, 8).map((p) => world(a, p)));
  const r = cutRegion(b, c);
  const at = (i: 0 | 1) => world(b, [r.length[i], r.width[i], r.thickness[i]]);
  const mouth = boxOf([at(0), at(1)]);
  // Which way the socket goes in along the face axis, and its mouth plane there.
  const lowFace = world(b, [0, 0, 0]);
  const [f0, f1] = [lowFace[kf]!, world(b, [b.length, b.width, b.thickness])[kf]!];
  const plane = c.from === 'min' ? f0 : f1;
  const into = c.from === 'min' ? f1 - f0 : f0 - f1;
  if (Math.abs(neck.min[kf]! - plane) > TOUCH || (tip.min[kf]! - neck.min[kf]!) * into <= 0) return false;
  if (Math.abs(neck.min[kp]! - mouth.min[kp]!) > TOUCH) return false;
  if (neck.min[kr]! < mouth.min[kr]! - TOUCH || neck.max[kr]! > mouth.max[kr]! + TOUCH) return false;
  // The tail's width along the run, in `b`'s own measure.
  const [r0, r1] = [lowFace[kr]!, world(b, [b.length, b.width, b.thickness])[kr]!];
  const local = [neck.min[kr]!, neck.max[kr]!].map((w) => Math.abs(w - r0)).sort((x, y) => x - y) as [number, number];
  return Math.abs(r1 - r0) > 0 && socketFaults(b, c, local).length === 0;
}

/** Whether part `b` carries half a sliding dovetail, seated or not, faulted or not (spec S7: what Refine and Joinery keep off). */
export const slidingHalfOf = (b: Pick<Board, 'cuts' | 'rectTenons'>): boolean => hasUndercut(b) || (b.rectTenons ?? []).some(isTail);

/** Whether any part carries each half of a sliding dovetail: the one scan every reader gates on. */
const hasSlidingHalf = (boards: readonly Board[]): boolean => boards.some((b) => hasUndercut(b)) && boards.some((b) => hasRectTenons(b) && b.rectTenons!.some(isTail));

/** Every seated sliding dovetail among world parts `boards`, each tail and each stretch of socket once, in board order: a socket holds as many
 *  tails as slide into it end to end, a tail seats once. */
export function slidingJointsOf(boards: readonly Board[]): SlidingJoint[] {
  if (!hasSlidingHalf(boards)) return [];
  const out: SlidingJoint[] = [];
  boards.forEach((a, tail) => {
    if (!hasRectTenons(a)) return;
    for (const t of builtRectTenons(a)) {
      if (!isTail(t)) continue;
      for (let socket = 0; socket < boards.length; socket += 1) {
        const b = boards[socket]!;
        const c = hasUndercut(b) ? b.cuts.find((x) => slidIn(a, t, b, x)) : undefined;
        if (c) { out.push({ tail, socket, tenon: t.id, cut: c.id }); break; }
      }
    }
  });
  return out;
}

/** The world directions a seated tail comes out (spec S8): along the socket's run (world axis `k`), out of each open end. */
export function slideWays(b: Board, c: Cut): { k: 0 | 1 | 2; sign: 1 | -1 }[] {
  const k = axisDimensions(b).indexOf(c.across) as 0 | 1 | 2;
  const r = clippedRegion(b, c);
  const at = (u: number) => toWorld(b, { length: 0, width: 0, thickness: 0, [c.across]: u } as Record<'length' | 'width' | 'thickness', number>)[k]!;
  const up = at(b[c.across]) > at(0) ? 1 : -1;
  const out: { k: 0 | 1 | 2; sign: 1 | -1 }[] = [];
  if (r[c.across][0] <= EPS) out.push({ k, sign: up === 1 ? -1 : 1 });
  if (r[c.across][1] >= b[c.across] - EPS) out.push({ k, sign: up });
  return out;
}
