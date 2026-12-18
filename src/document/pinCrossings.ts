import type { V3 } from './angleCuts';
import { HOLE_EPS, HOLE_SEGMENTS, holeBottom, holeRing, radiusAlong, tiltedHole, type Hole } from './holes';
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
 * Built only when every generator pierces both walls strictly inside the cavity and the pin's own length, and (a socket) its
 * windows lay out on the socket's unrolled wall (`socketWindows`, the SAME layout the mesh draws): otherwise nothing is attached
 * and the pin and its cavity are drawn as before, together. This is a guard, never a judgement: the pin deciders do NOT
 * guarantee it (fu 1122's review: a wide pin in a reamed socket past `WINDOW_HALF`, a blind tilted socket whose pin reaches
 * past its bottom at the wall), so such a pin draws as it did before fu 1122. Holes and shapes with no crossing are returned as
 * the SAME objects (no key added).
 */
export function withCrossings(holes: readonly Hole[], mortises: readonly MortiseShape[]): { holes: Hole[]; mortises: MortiseShape[] } {
  if (!holes.some((h) => h.row.startsWith('pin:'))) return { holes: holes as Hole[], mortises: mortises as MortiseShape[] };
  const sockets = new Map<Hole, V3[][]>();
  const shapes = new Map<MortiseShape, V3[][]>();
  const pins = new Map<Hole, { entry: V3[]; exit: V3[] }>();
  for (const pin of holes) {
    if (!pin.row.startsWith('pin:') || tiltedHole(pin)) continue;
    const id = pin.row.slice(4);
    // Hole rows and mortises are separate `takeId` scopes, so a hand-edited file may give a socket row and a mortise one id:
    // the socket is tried first, then the mortise, and the pin pairs with whichever its generators actually cross.
    const sock = holes.find((h) => h.row === id && h.index === 0);
    const shape = mortises.find((m) => m.id === id);
    const viaSocket = sock ? socketLoops(pin, sock) : null;
    const loops = viaSocket ?? (shape ? mortiseLoops(pin, shape) : null);
    if (!loops) continue;
    pins.set(pin, loops);
    if (viaSocket) sockets.set(sock!, [...(sockets.get(sock!) ?? []), loops.entry, loops.exit]);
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
  // The windows must lay out on the socket's unrolled wall, exactly as the mesh will cut them (`socketWindows`).
  if (!socketWindows(sock, [entry, exit])) return null;
  return { entry, exit };
}

/** Radians: the most a socket window's loop may reach about the socket's bit from its own centre direction, a right angle less
 *  two columns of the wall's `HOLE_SEGMENTS` (the window's margin column each side): 75°, so r/R up to sin 75° ≈ 0.966 on a pin
 *  square to its socket. */
const WINDOW_HALF = Math.PI / 2 - (2 * 2 * Math.PI) / HOLE_SEGMENTS;

/** One socket window laid out on the wall's UNROLLED plane: X = R·(angle about the unit bit from the loop's centre direction),
 *  S = distance along the bit from the mouth centre. Columns `k0 … k0 + span` (ring indices mod n, unwrapped), their top and far
 *  vertices' (X, S) BOWED into the window by `sag` (interior ones only: earcut never drops a collinear row vertex), and the
 *  loop's (X, S), a vertex ON a column's line given that column's X exactly. */
interface SocketWindow { k0: number; span: number; outer: [number, number][]; hole: [number, number][] }

/**
 * THE layout of a socket's windows (fu 1122, pin crossings spec D3), read by `withCrossings` (attach only when it lays out) and
 * by the viewport's `windowWall` (which only triangulates it), so the two can never disagree. The wall is drawn between the
 * mouth ring and the far ring (`holeRing(h, 0)`; a square bore's `depth` ring, a tilted through bore's exit ring at axial
 * `reach`, a tilted blind one's `holeBottom`), its columns the generators through ring vertex k. Per loop: the column nearest its
 * centre direction, out one column past the loop on either side; every loop vertex within WINDOW_HALF of the centre; X monotone
 * across the window; no column shared with another window. The clearance is measured PER LOOP VERTEX against the drawn top and
 * far polylines at its own X (a tilted socket's rows slope along the face planes, so a window-wide bound refuses windows that
 * close: fu 1122's review); the bow is a quarter of the least clearance, so the bowed rows stay clear of the loop. Null when any
 * of it fails.
 */
export function socketWindows(h: Hole, loops: readonly (readonly V3[])[]): SocketWindow[] | null {
  const top = holeRing(h, 0);
  const far = !tiltedHole(h) ? holeRing(h, h.depth) : h.through ? holeRing(h, h.reach) : holeBottom(h);
  const n = top.length;
  const b = unit(h.bit);
  const pick: V3 = Math.abs(b[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const d0 = dot(pick, b);
  const e1 = unit([pick[0] - d0 * b[0], pick[1] - d0 * b[1], pick[2] - d0 * b[2]]);
  const e2: V3 = [b[1] * e1[2] - b[2] * e1[1], b[2] * e1[0] - b[0] * e1[2], b[0] * e1[1] - b[1] * e1[0]];
  const angle = (q: readonly number[]) => { const w = sub(q, h.centre); return Math.atan2(dot(w, e2), dot(w, e1)); };
  const S = (q: readonly number[]) => dot(sub(q, h.centre), b);
  const wrap = (t: number) => { while (t <= -Math.PI) t += 2 * Math.PI; while (t > Math.PI) t -= 2 * Math.PI; return t; };
  const at = (j: number) => ((j % n) + n) % n;
  const col = top.map(angle);
  const sigma = wrap(col[1]! - col[0]!) > 0 ? 1 : -1;   // the columns' sense about the bit
  const R = h.radius;
  const used = new Set<number>();
  const out: SocketWindow[] = [];
  for (const loop of loops) {
    const g = [0, 1, 2].map((i) => loop.reduce((t, q) => t + q[i]!, 0) / loop.length);
    const phi = angle(g);
    const rel = loop.map((q) => wrap(angle(q) - phi));
    if (!rel.every((t) => Math.abs(t) < WINDOW_HALF)) return null;
    const X = (t: number) => R * sigma * wrap(t - phi);
    const xs = rel.map((t) => R * sigma * t);
    const lo = Math.min(...xs); const hi = Math.max(...xs);
    let jc = 0;
    for (let j = 1; j < n; j += 1) if (Math.abs(wrap(col[j]! - phi)) < Math.abs(wrap(col[jc]! - phi))) jc = j;
    const colX = (j: number) => X(col[at(j)]!);
    let k0 = jc; while (colX(k0) >= lo && jc - k0 < n) k0 -= 1;
    k0 -= 1;
    let kEnd = jc; while (colX(kEnd) <= hi && kEnd - jc < n) kEnd += 1;
    kEnd += 1;
    const span = kEnd - k0;
    if (span >= n / 2) return null;
    for (let j = k0; j < kEnd; j += 1) if (!(colX(j + 1) > colX(j))) return null;
    for (let j = k0; j < kEnd; j += 1) { if (used.has(at(j))) return null; used.add(at(j)); }
    const cx: number[] = []; const tS: number[] = []; const fS: number[] = [];
    for (let j = k0; j <= kEnd; j += 1) { cx.push(colX(j)); tS.push(S(top[at(j)]!)); fS.push(S(far[at(j)]!)); }
    const line = (ys: number[], x: number) => {
      let i = 0;
      while (i + 1 < cx.length - 1 && cx[i + 1]! < x) i += 1;
      const f = (x - cx[i]!) / (cx[i + 1]! - cx[i]!);
      return ys[i]! + f * (ys[i + 1]! - ys[i]!);
    };
    const hole: [number, number][] = loop.map((q, i) => {
      let x = xs[i]!;
      // A loop vertex ON a column's line is collinear in 3D with that column's top and far vertices: it takes the column's X
      // exactly (camWall's rule), never a sliver earcut would draw as nothing.
      for (const c of cx) if (Math.abs(c - x) < 1e-9 * Math.max(1, R)) { x = c; break; }
      return [x, S(q)];
    });
    let clear = Infinity;
    for (const [x, sq] of hole) clear = Math.min(clear, sq - line(tS, x), line(fS, x) - sq);
    if (!(clear > 0)) return null;
    const sag = clear / 4;
    const bow = (i: number) => sag * Math.sin((Math.PI * i) / span);
    const outer: [number, number][] = [];
    for (let i = 0; i <= span; i += 1) outer.push([cx[i]!, tS[i]! + bow(i)]);
    for (let i = span; i >= 0; i -= 1) outer.push([cx[i]!, fS[i]! - bow(i)]);
    out.push({ k0, span, outer, hole });
  }
  return out;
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
