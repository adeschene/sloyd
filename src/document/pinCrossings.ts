import type { V3 } from './angleCuts';
import { HOLE_EPS, HOLE_SEGMENTS, holeRing, radiusAlong, tiltedHole, type Hole } from './holes';
import type { MortiseShape } from './mortises';

/**
 * A pin's CROSSING of its cavity (fu 1122, pin crossings spec D1; inv 50): THE one home of where a drawn pin bore enters and
 * leaves the air of the socket or mortise it was planned to cross. A pin hole (`pinHoles`: row `pin:<id>`) pairs with the
 * socket hole whose row is `<id>` or the mortise shape whose id is `<id>`; a tenon's pin finds neither (no cavity in its part).
 *
 * Per vertex k of the pin's mouth ring (`holeRing(pin, 0)`), generator k (the ring vertex carried along the pin's unit bit)
 * meets the cavity's wall twice: a socket's cylinder about its unit bit (a reamed one's cone, `radiusAlong`), solved as a
 * quadratic; a mortise's two long walls (the cheeks the pin is bored square to), planes. `entry` (the nearer to the pin's
 * mouth) and `exit` are the two loops, index-aligned with the ring, so a wall band runs ring → loop as a cam bolt's does
 * (`camLoop`). The cavity carries the SAME arrays as `windows`, so the two walls share every loop vertex exactly.
 *
 * Built only when every generator pierces both walls strictly inside the cavity and the pin's own length (the pin deciders
 * guarantee it for every DRAWN pin; this is the guard, never a judgement): otherwise nothing is attached and the pin and its
 * cavity are drawn as before. Holes and shapes with no crossing are returned as the SAME objects (no key added).
 */
export function withCrossings(holes: readonly Hole[], mortises: readonly MortiseShape[]): { holes: Hole[]; mortises: MortiseShape[] } {
  if (!holes.some((h) => h.row.startsWith('pin:'))) return { holes: holes as Hole[], mortises: mortises as MortiseShape[] };
  const sockets = new Map<Hole, V3[][]>();
  const shapes = new Map<MortiseShape, V3[][]>();
  const pins = new Map<Hole, { entry: V3[]; exit: V3[] }>();
  for (const pin of holes) {
    if (!pin.row.startsWith('pin:') || tiltedHole(pin)) continue;
    const id = pin.row.slice(4);
    const sock = holes.find((h) => h.row === id && h.index === 0);
    const shape = sock ? undefined : mortises.find((m) => m.id === id);
    const loops = sock ? socketLoops(pin, sock) : shape ? mortiseLoops(pin, shape) : null;
    if (!loops) continue;
    pins.set(pin, loops);
    if (sock) sockets.set(sock, [...(sockets.get(sock) ?? []), loops.entry, loops.exit]);
    else shapes.set(shape!, [...(shapes.get(shape!) ?? []), loops.entry, loops.exit]);
  }
  if (pins.size === 0) return { holes: holes as Hole[], mortises: mortises as MortiseShape[] };
  return {
    holes: holes.map((h) => {
      const c = pins.get(h);
      if (c) return { ...h, crossing: c };
      const w = sockets.get(h);
      return w ? { ...h, windows: w } : h;
    }),
    mortises: mortises.map((m) => { const w = shapes.get(m); return w ? { ...m, windows: w } : m; }),
  };
}

const sub = (p: readonly number[], q: readonly number[]): V3 => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
const dot = (p: readonly number[], q: readonly number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;
const unit = (p: readonly number[]): V3 => { const l = Math.hypot(p[0]!, p[1]!, p[2]!); return [p[0]! / l, p[1]! / l, p[2]! / l]; };
const along = (p: readonly number[], u: V3, t: number): V3 => [p[0]! + t * u[0], p[1]! + t * u[1], p[2]! + t * u[2]];

/** The pin's length along its bit: to the far face (through, `reach`) or its bottom (`depth`); a square pin's bit is unit. */
const pinLength = (pin: Hole) => (pin.through ? pin.reach : pin.depth);

/**
 * A socket's loops: generator p + t·u against the wall `|w⊥| = R(s)`, w = p + t·u − c, s = w·b̂, R(s) = radiusAlong(s) (R − k·s):
 * `(|w|² − s²) − (R − k·s)² = 0`, a quadratic in t. Each root's point strictly inside the wall's span: past the mouth's face
 * plane (axial, as every ring of the bore is laid on it) and short of the far end (a through bore's exit face, axial `reach`;
 * a blind one's bottom, `depth` along the bit for a square and a tilted bore alike).
 */
function socketLoops(pin: Hole, sock: Hole): { entry: V3[]; exit: V3[] } | null {
  const u = unit(pin.bit);
  const bl = Math.hypot(sock.bit[0], sock.bit[1], sock.bit[2]);
  const b: V3 = [sock.bit[0] / bl, sock.bit[1] / bl, sock.bit[2] / bl];
  const k = sock.taper === undefined ? 0 : radiusAlong(sock, 0) - radiusAlong(sock, 1);
  const R = radiusAlong(sock, 0);
  const a = ['length', 'width', 'thickness'].indexOf(sock.axis);
  const ub = dot(u, b);
  const L = pinLength(pin);
  const inside = (q: V3) => {
    const w = sub(q, sock.centre);
    const axial = w[a]! * sock.dir;
    if (!(axial > HOLE_EPS)) return false;
    if (sock.through) return axial < sock.reach - HOLE_EPS;
    return dot(w, b) < sock.depth - HOLE_EPS;   // a blind bore's `depth` runs along the bit, tilted or square
  };
  const entry: V3[] = []; const exit: V3[] = [];
  for (const p of holeRing(pin, 0)) {
    const w0 = sub(p, sock.centre);
    const s0 = dot(w0, b);
    // |w|² − s² − (R − k s)², w = w0 + t u, s = s0 + t ub
    const A = 1 - ub * ub - k * k * ub * ub;
    const B = 2 * (dot(w0, u) - s0 * ub + k * ub * (R - k * s0));
    const C = dot(w0, w0) - s0 * s0 - (R - k * s0) ** 2;
    const disc = B * B - 4 * A * C;
    if (!(A > HOLE_EPS) || !(disc > 0)) return null;
    const sq = Math.sqrt(disc);
    const t1 = (-B - sq) / (2 * A); const t2 = (-B + sq) / (2 * A);
    if (!(t1 > HOLE_EPS && t2 < L - HOLE_EPS)) return null;
    const q1 = along(p, u, t1); const q2 = along(p, u, t2);
    // A cone's second sheet (R − k s < 0) is no wall.
    if (R - k * dot(sub(q1, sock.centre), b) <= 0 || R - k * dot(sub(q2, sock.centre), b) <= 0) return null;
    if (!inside(q1) || !inside(q2)) return null;
    entry.push(q1); exit.push(q2);
  }
  // The windows must fit the socket's unrolled wall (the viewport's `windowWall`): each loop within WINDOW_HALF of its own
  // centre direction about the bit, so with a column's margin either side the two windows never meet round the back.
  if (!fits(entry, sock, b) || !fits(exit, sock, b)) return null;
  return { entry, exit };
}

/** Radians: the most a socket window's loop may reach about the socket's bit from its own centre direction, a right angle less
 *  two columns of the wall's `HOLE_SEGMENTS` (the window's margin column each side, `windowWall`): 75°, so r/R up to sin 75° ≈ 0.966
 *  on a pin square to its socket. Past it the pin and its socket are drawn as before (whole), together. */
export const WINDOW_HALF = Math.PI / 2 - (2 * 2 * Math.PI) / HOLE_SEGMENTS;
function fits(loop: readonly V3[], sock: Hole, b: V3): boolean {
  const pick: V3 = Math.abs(b[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const d0 = dot(pick, b);
  const e1 = unit([pick[0] - d0 * b[0], pick[1] - d0 * b[1], pick[2] - d0 * b[2]]);
  const e2: V3 = [b[1] * e1[2] - b[2] * e1[1], b[2] * e1[0] - b[0] * e1[2], b[0] * e1[1] - b[1] * e1[0]];
  const angle = (q: readonly number[]) => { const w = sub(q, sock.centre); return Math.atan2(dot(w, e2), dot(w, e1)); };
  const g = [0, 1, 2].map((i) => loop.reduce((t, q) => t + q[i]!, 0) / loop.length);
  const phi = angle(g);
  return loop.every((q) => { let t = angle(q) - phi; while (t <= -Math.PI) t += 2 * Math.PI; while (t > Math.PI) t -= 2 * Math.PI; return Math.abs(t) < WINDOW_HALF; });
}

/**
 * A mortise's loops: the pin is bored along the mortise's across dimension, square to its two LONG walls (mouth corners 0 → 1
 * and 2 → 3, `mortiseFrame`'s order −long−short, +long−short, +long+short, −long+short; the same planes on a round-ended or
 * stepped one). Each generator meets each wall's plane once; every point strictly inside that wall's rectangle, within the
 * FLAT run on a round-ended one (its ends are half circles of the short side).
 */
function mortiseLoops(pin: Hole, m: MortiseShape): { entry: V3[]; exit: V3[] } | null {
  const u = unit(pin.bit);
  const L = pinLength(pin);
  const walls = [0, 2].map((i) => {
    const o = m.mouth[i]!; const e1 = sub(m.mouth[i + 1]!, o); const e2 = sub(m.bottom[i]!, o);
    const n = unit([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]);
    return { o, e1, e2, n };
  });
  const run = m.round ? dot(sub(m.mouth[3]!, m.mouth[0]!), sub(m.mouth[3]!, m.mouth[0]!)) ** 0.5 / 2 : 0;
  const loops: V3[][] = [[], []];
  const ts: number[] = [0, 0];
  for (const p of holeRing(pin, 0)) {
    for (const [j, w] of walls.entries()) {
      const nu = dot(w.n, u);
      if (!(Math.abs(nu) > 1 - 1e-12)) return null;   // not square to the wall
      const t = dot(w.n, sub(w.o, p)) / nu;
      if (!(t > HOLE_EPS && t < L - HOLE_EPS)) return null;
      const q = along(p, u, t);
      const d = sub(q, w.o);
      const l1 = Math.hypot(...w.e1); const l2 = Math.hypot(...w.e2);
      const x = dot(d, w.e1) / l1; const y = dot(d, w.e2) / l2;
      if (!(x > run + HOLE_EPS && x < l1 - run - HOLE_EPS && y > HOLE_EPS && y < l2 - HOLE_EPS)) return null;
      loops[j]!.push(q); ts[j] = t;
    }
  }
  return ts[0]! < ts[1]! ? { entry: loops[0]!, exit: loops[1]! } : { entry: loops[1]!, exit: loops[0]! };
}
