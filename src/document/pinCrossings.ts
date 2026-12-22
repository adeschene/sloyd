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
 * guarantee it (fu 1122's review: a wide pin in a reamed socket past `WINDOW_HALF`, a drawing limit and no fault by fu 1122 (b)'s
 * ruling; a blind tilted socket whose pin reached past its bottom at the wall is `leaves-socket` since fu 1122 (b)), so such a
 * pin draws as it did before fu 1122. Holes and shapes with no crossing are returned as
 * the SAME objects (no key added).
 */
export function withCrossings(holes: readonly Hole[], mortises: readonly MortiseShape[]): { holes: Hole[]; mortises: MortiseShape[] } {
  if (!holes.some((h) => h.row.startsWith('pin:'))) return { holes: holes as Hole[], mortises: mortises as MortiseShape[] };
  const sockets = new Map<Hole, V3[][]>();
  const shapes = new Map<MortiseShape, V3[][]>();
  const pins = new Map<Hole, NonNullable<Hole['crossing']>>();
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
    pins.set(pin, { ...loops, cavity: viaSocket ? { socket: sock! } : { mortise: shape! } });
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
 * A socket's wall against one generator p + t·u (u UNIT): `|w⊥| = R(s)`, w = p + t·u − c, s = w·b̂, R(s) = radiusAlong(s) (R − k·s):
 * `(|w|² − s²) − (R − k·s)² = 0`, a quadratic in t. The raw roots t1 < t2, null when the line runs along the bit or misses.
 * THE one solve behind a socket's loops (`socketLoops`), its printed lines (`cavitySpan`) and its 96-segment loops.
 */
function socketRoots(sock: Hole, p: readonly number[], u: V3): [number, number] | null {
  const { b, k, R } = socketFrame(sock);
  const ub = dot(u, b);
  const w0 = sub(p, sock.centre);
  const s0 = dot(w0, b);
  // |w|² − s² − (R − k s)², w = w0 + t u, s = s0 + t ub
  const A = 1 - ub * ub - k * k * ub * ub;
  const B = 2 * (dot(w0, u) - s0 * ub + k * ub * (R - k * s0));
  const C = dot(w0, w0) - s0 * s0 - (R - k * s0) ** 2;
  const disc = B * B - 4 * A * C;
  if (!(A > HOLE_EPS) || !(disc > 0)) return null;
  const sq = Math.sqrt(disc);
  return [(-B - sq) / (2 * A), (-B + sq) / (2 * A)];
}

const socketFrame = (sock: Hole) => {
  const bl = Math.hypot(sock.bit[0], sock.bit[1], sock.bit[2]);
  const b: V3 = [sock.bit[0] / bl, sock.bit[1] / bl, sock.bit[2] / bl];
  const k = sock.taper === undefined ? 0 : radiusAlong(sock, 0) - radiusAlong(sock, 1);
  return { b, k, R: radiusAlong(sock, 0), a: ['length', 'width', 'thickness'].indexOf(sock.axis) };
};

/** The socket wall's span as linear bounds g0 + g1·t &gt; 0 along p + t·u: past the mouth's face plane (axial, as every ring of the
 *  bore is laid on it), short of the far end (a through bore's exit face, axial `reach`; a blind one's bottom, `depth` along
 *  the bit for a square and a tilted bore alike), and on the cone's own sheet (R − k·s &gt; 0). */
function socketBounds(sock: Hole, p: readonly number[], u: V3): [number, number][] {
  const { b, k, R, a } = socketFrame(sock);
  const w0 = sub(p, sock.centre);
  const out: [number, number][] = [[w0[a]! * sock.dir, u[a]! * sock.dir]];
  out.push(sock.through ? [sock.reach - w0[a]! * sock.dir, -u[a]! * sock.dir] : [sock.depth - dot(w0, b), -dot(u, b)]);
  out.push([R - k * dot(w0, b), -k * dot(u, b)]);
  return out;
}

/** A socket's loops: each generator's two roots strictly inside the wall's span (`socketBounds`) and the pin's own length. */
function socketLoops(pin: Hole, sock: Hole, ring: readonly V3[] = holeRing(pin, 0), guard = true): { entry: V3[]; exit: V3[] } | null {
  const u = unit(pin.bit);
  const L = pinLength(pin);
  const entry: V3[] = []; const exit: V3[] = [];
  for (const p of ring) {
    const roots = socketRoots(sock, p, u);
    if (!roots) return null;
    const [t1, t2] = roots;
    if (!(t1 > HOLE_EPS && t2 < L - HOLE_EPS)) return null;
    const bounds = socketBounds(sock, p, u);
    // Inside the span by HOLE_EPS; on the cone's own sheet (the third bound) by any margin.
    for (const t of roots) for (const [i, [g0, g1]] of bounds.entries()) if (!(g0 + g1 * t > (i === 2 ? 0 : HOLE_EPS))) return null;
    entry.push(along(p, u, t1)); exit.push(along(p, u, t2));
  }
  // The windows must lay out on the socket's unrolled wall, exactly as the mesh will cut them (`socketWindows`).
  if (guard && !socketWindows(sock, [entry, exit])) return null;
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
 * A window's triangles (fu 1122 (a)), as indices into `[...outer, ...hole]`: the region between the window's top and far rows and
 * its loop cut into an UPPER band (the top row against the loop's chain nearer the mouth), a LOWER band (the far row against the
 * other chain) and one triangle at each side (the window's edge column to the loop's end vertex), each band ZIPPED in X order,
 * so no triangle reaches much past a column's width: a flat triangle across many columns cuts a chord through the curved wall,
 * into a wide pin's bore (earcut's long triangles reached 0.023"). Only the layout's own vertices, so the window's edges are
 * unchanged and the mesh stays watertight. Checked: every triangle wound as `outer` in the unrolled plane; null (the caller
 * earcuts) when one is not.
 */
export function windowTriangles(win: SocketWindow): [number, number, number][] | null {
  const { span, outer, hole } = win;
  const no = outer.length; const nh = hole.length;
  const P = (i: number) => (i < no ? outer[i]! : hole[i - no]!);
  const topI = (k: number) => k;                       // top row, column k0 + k
  const farI = (k: number) => 2 * span + 1 - k;        // far row, column k0 + k
  // The loop's ends in X (the first of a tie) and its two chains between them, each listed in X order.
  let lm = 0; let rm = 0;
  for (let i = 1; i < nh; i += 1) { if (hole[i]![0] < hole[lm]![0]) lm = i; if (hole[i]![0] > hole[rm]![0]) rm = i; }
  if (lm === rm) return null;
  const walk = (step: 1 | -1) => { const c = [lm]; let i = lm; while (i !== rm) { i = (i + step + nh) % nh; c.push(i); } return c; };
  const a = walk(1); const b = walk(-1);
  // From its leftmost vertex a loop wound as the outer runs first along its side nearer the top row (as the outer runs from top₀
  // along the top row): its winding, never its points' mean S, picks the chains (the final review: a badly sampled loop's mean
  // can pick wrong, and the strips then cover the loop twice, every triangle still wound right).
  const signed = (n: number, at: (i: number) => readonly number[]) => { let s = 0; for (let i = 0; i < n; i += 1) { const p = at(i); const q = at((i + 1) % n); s += p[0]! * q[1]! - q[0]! * p[1]!; } return s; };
  const sameWay = Math.sign(signed(nh, (i) => hole[i]!)) === Math.sign(signed(no, (i) => outer[i]!));
  const [upper, lower] = sameWay ? [a, b] : [b, a];
  const tris: [number, number, number][] = [];
  const ccwOuter = Math.sign(area2(P(topI(0)), P(topI(1)), P(farI(0))));
  // Zip two X-ordered chains (indices into P) from (u0, v0) to their ends: each step adds (u_i, u_i+1, v_j) or (u_i, v_j, v_j+1) as
  // `wind` orders it, preferring the chain whose next vertex comes first in X, else the other when the preferred one would not be
  // wound as the outer (a loop's end curls back, or two of its vertices share a column's X); null when neither is.
  const ok = (t: [number, number, number]) => Math.sign(area2(P(t[0]), P(t[1]), P(t[2]))) === ccwOuter;
  const zip = (u: number[], v: number[], wind: (p: number, q: number, r: number, onU: boolean) => [number, number, number]): boolean => {
    let i = 0; let j = 0;
    while (i < u.length - 1 || j < v.length - 1) {
      const tu = i < u.length - 1 ? wind(u[i]!, u[i + 1]!, v[j]!, true) : null;
      const tv = j < v.length - 1 ? wind(u[i]!, v[j]!, v[j + 1]!, false) : null;
      const preferU = tv === null || (tu !== null && P(u[i + 1]!)[0] <= P(v[j + 1]!)[0]);
      const [first, second] = preferU ? [tu, tv] : [tv, tu];
      const pick = first && ok(first) ? first : second && ok(second) ? second : null;
      if (!pick) return false;
      tris.push(pick);
      if (pick === tu) i += 1; else j += 1;
    }
    return true;
  };
  const rowTop = Array.from({ length: span + 1 }, (_, k) => topI(k));
  const rowFar = Array.from({ length: span + 1 }, (_, k) => farI(k));
  const up = upper.map((i) => no + i); const low = lower.map((i) => no + i);
  // Wound as the outer: a top-row step (top, top', loop) as (top₀, top₁, far₀); a loop step below the top row reversed; in the
  // lower band, the far row under the loop, the other way round.
  if (!zip(rowTop, up, (p, q, r, onU) => (onU ? [p, q, r] : [p, r, q]))) return null;
  if (!zip(rowFar, low, (p, q, r, onU) => (onU ? [p, r, q] : [p, q, r]))) return null;
  tris.push([topI(0), up[0]!, farI(0)]);
  tris.push([topI(span), farI(span), up[up.length - 1]!]);
  // The check: every triangle wound as the outer. The zip shares each inner edge by construction and the window and its loop are
  // simple, so a strip wound one way throughout covers the window less its loop exactly once.
  for (const t of tris) if (Math.sign(area2(P(t[0]), P(t[1]), P(t[2]))) !== ccwOuter) return null;
  return tris;
}

const area2 = (p: readonly number[], q: readonly number[], r: readonly number[]) => (q[0]! - p[0]!) * (r[1]! - p[1]!) - (q[1]! - p[1]!) * (r[0]! - p[0]!);

/**
 * A mortise's two LONG walls (mouth corners 0 → 1 and 2 → 3, `mortiseFrame`'s order −long−short, +long−short, +long+short,
 * −long+short; the same planes on a round-ended or stepped one): each wall's origin, edges and unit normal, and the half
 * circle's run a round-ended one keeps off its ends.
 */
function mortiseWalls(m: MortiseShape) {
  const walls = [0, 2].map((i) => {
    const o = m.mouth[i]!; const e1 = sub(m.mouth[i + 1]!, o);
    // A flared mortise's wall is a trapezoid (flared mortises spec M5): the rectangle under its mouth, straight down, is what holds a loop.
    const down = sub(m.bottom[i]!, o);
    const e2 = m.flared ? along(down, e1, -dot(down, e1) / dot(e1, e1)) : down;
    const n = unit([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]);
    return { o, e1, e2, n, l1: Math.hypot(...e1), l2: Math.hypot(...e2) };
  });
  const run = m.round ? dot(sub(m.mouth[3]!, m.mouth[0]!), sub(m.mouth[3]!, m.mouth[0]!)) ** 0.5 / 2 : 0;
  return { walls, run };
}

/** One line p + t·u (u UNIT) against a mortise's two long walls: each wall's t, null when the line is not square to them or a
 *  hit lies outside its wall's rectangle (within the FLAT run on a round-ended one). THE one solve behind a mortise's loops and
 *  its printed lines. */
function mortiseHits(m: MortiseShape, p: readonly number[], u: V3, mw = mortiseWalls(m)): [number, number] | null {
  const ts: number[] = [];
  for (const w of mw.walls) {
    const nu = dot(w.n, u);
    if (!(Math.abs(nu) > 1 - 1e-12)) return null;   // not square to the wall
    const t = dot(w.n, sub(w.o, p)) / nu;
    const d = sub(along(p, u, t), w.o);
    const x = dot(d, w.e1) / w.l1; const y = dot(d, w.e2) / w.l2;
    if (!(x > mw.run + HOLE_EPS && x < w.l1 - mw.run - HOLE_EPS && y > HOLE_EPS && y < w.l2 - HOLE_EPS)) return null;
    ts.push(t);
  }
  return [ts[0]!, ts[1]!];
}

/**
 * A mortise's loops: the pin is bored along the mortise's across dimension, square to its two long walls; every generator meets
 * each wall strictly inside that wall's rectangle and the pin's own length.
 */
function mortiseLoops(pin: Hole, m: MortiseShape, ring: readonly V3[] = holeRing(pin, 0)): { entry: V3[]; exit: V3[] } | null {
  const u = unit(pin.bit);
  const L = pinLength(pin);
  const mw = mortiseWalls(m);
  const loops: V3[][] = [[], []];
  let first = true; let nearFirst = true;
  for (const p of ring) {
    const ts = mortiseHits(m, p, u, mw);
    if (!ts) return null;
    for (const t of ts) if (!(t > HOLE_EPS && t < L - HOLE_EPS)) return null;
    if (first) { nearFirst = ts[0] < ts[1]; first = false; }
    loops[0]!.push(along(p, u, ts[0])); loops[1]!.push(along(p, u, ts[1]));
  }
  return nearFirst ? { entry: loops[0]!, exit: loops[1]! } : { entry: loops[1]!, exit: loops[0]! };
}

/** A segment a → e as its unit direction and length; null when it has none. */
function segment(a: readonly number[], e: readonly number[]): { u: V3; len: number } | null {
  const d = sub(e, a);
  const len = Math.hypot(d[0], d[1], d[2]);
  return len > 1e-12 ? { u: [d[0] / len, d[1] / len, d[2] / len], len } : null;
}

/** [lo, hi] ∩ every bound g0 + g1·t ≥ 0, as fractions of `len`; null when empty or no longer than 1e-12. */
function clipped(lo: number, hi: number, bounds: readonly (readonly [number, number])[], len: number): [number, number] | null {
  for (const [g0, g1] of bounds) {
    if (Math.abs(g1) <= 1e-15) { if (g0 < 0) return null; continue; }
    const t = -g0 / g1;
    if (g1 > 0) lo = Math.max(lo, t); else hi = Math.min(hi, t);
  }
  lo = Math.max(lo, 0); hi = Math.min(hi, len);
  return hi - lo > 1e-12 ? [lo / len, hi / len] : null;
}

/**
 * The part of a board-local segment a → e (a printed line along a CROSSED pin: one of its wall silhouettes) inside the air of the
 * cavity it crosses (fu 1122 D6, design E1; inv 50), as fractions f0 &lt; f1 of the segment. The same solve as the pin's loops
 * (`socketRoots` / `mortiseHits`), but per line, never judging the pin (design E1, the builder check's Q3): a root past the
 * cavity's span or the segment's ends is clamped to it; a line with no real root (or a mortise hit outside its wall) is null, so
 * the caller draws it whole. Null for a pin with no `crossing`.
 */
export function cavitySpan(pin: Hole, a: readonly number[], e: readonly number[]): [number, number] | null {
  const c = pin.crossing?.cavity;
  const s = segment(a, e);
  if (!c || !s) return null;
  if ('socket' in c) {
    const roots = socketRoots(c.socket, a, s.u);
    return roots ? clipped(roots[0], roots[1], socketBounds(c.socket, a, s.u), s.len) : null;
  }
  const ts = mortiseHits(c.mortise, a, s.u);
  return ts ? clipped(Math.min(...ts), Math.max(...ts), [], s.len) : null;
}

/**
 * The part of a board-local segment a → e (a printed line of the CAVITY a pin crosses: a socket's silhouette generator, a mortise's
 * edge) inside that pin's bore (fu 1122 D6, design E1): the pin's cylinder, radius `pin.radius` about its axis, from its mouth
 * plane to its length along the unit bit. Fractions f0 &lt; f1 of the segment, clamped to it; null when the line misses.
 */
export function boreSpan(pin: Hole, a: readonly number[], e: readonly number[]): [number, number] | null {
  const s = segment(a, e);
  if (!s) return null;
  const b = unit(pin.bit);
  const w0 = sub(a, pin.centre);
  const db = dot(s.u, b); const wb = dot(w0, b);
  // |w|² − (w·b̂)² − r², w = w0 + t·u
  const A = 1 - db * db;
  const B = 2 * (dot(w0, s.u) - wb * db);
  const C = dot(w0, w0) - wb * wb - pin.radius * pin.radius;
  const bounds: [number, number][] = [[wb, db], [pinLength(pin) - wb, -db]];
  if (A <= 1e-12) return C < 0 ? clipped(-Infinity, Infinity, bounds, s.len) : null;   // along the bore: wholly in or out
  const disc = B * B - 4 * A * C;
  if (!(disc > 0)) return null;
  const sq = Math.sqrt(disc);
  return clipped((-B - sq) / (2 * A), (-B + sq) / (2 * A), bounds, s.len);
}

/**
 * A crossed pin's loops through `holeRing(pin, 0, n)` (fu 1122 D6, design E1): Plans draws them at its own segment count, as
 * `camLoop(h, n)`. The same per-generator solve and strict span test as `withCrossings`' 48; should any of the n generators
 * fail it (a tilted or reamed limit between two of the 48), the pin's own `crossing` loops are returned instead (never a
 * second judgement of the pin). Throws for a pin with no `crossing`.
 */
export function crossingLoops(pin: Hole, n: number): { entry: readonly V3[]; exit: readonly V3[] } {
  const c = pin.crossing!;
  const ring = holeRing(pin, 0, n);
  const loops = 'socket' in c.cavity ? socketLoops(pin, c.cavity.socket, ring, false) : mortiseLoops(pin, c.cavity.mortise, ring);
  return loops ?? { entry: c.entry, exit: c.exit };
}
