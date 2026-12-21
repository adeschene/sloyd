import type { Board, Dimension } from './types';
import { DIMENSION_ORDER } from './geometry';
import { arcChords, convexPieces, CURVE_EPS, distToSegment, curveOutline, CURVE_SEGMENTS_MAX, CURVE_TOLERANCE, inPolygonClosed, localSegments, spanOf, twiceArea, uvDims, type P2, type ViewCurve } from './curves';

/**
 * A stopped profile's run-outs (profile runs spec P9): THE one home of the router's run-out geometry. The band between the
 * stations is chunk 1's straight profile at full depth; beyond a STOP end the bit, swung out of the cut, removes at depth t
 * every point within BEARING + w(t) of its axis on the far side of the station — the profile revolved about the axis, which
 * runs along the thickness BEARING outside the side face, at the station. Bodies stay convex (invariant 48): each run-out is
 * cut into angular sectors about the axis, and in each sector the profile's convex pieces become planes with ρ read as
 * m·(x − axis) / cos h (m the sector's mid direction, h its half-angle): the INSCRIBED polygon, exact on both of the sector's
 * rays — chords of the revolved circles at CURVE_TOLERANCE, removing a little less than the true cutter between the rays, as
 * chords do on every arc. On the ray at θ = π/2, the station plane, the run-out's section IS the band's, so the two meet
 * with no step (T3 fix 1: the circumscribed form, ρ = m·(x − axis), left a ~0.004" step, a ~0.002" tooth and a sliver body
 * at every stop). Runtime imports: `curves` and `geometry` only.
 */
type V3 = [number, number, number];
type Half = { n: V3; d: number };

/** Inches: the bit's bearing radius — its axis lies this far outside the side face (P9). */
export const BEARING = 0.25;

/**
 * The local frame of a spanned profile: run axis index k (the curve's `through`), across axis iu (the side face's normal,
 * the curve's u) and depth axis iv (the broad face's normal, the curve's v — the thickness for every profile curve); the
 * side face's coordinate `uEdge` and its outward sign `uOut`; the broad face's coordinate `vFace` and its inward sign `vIn`.
 * A board-local point's (s, t) is (uOut·(uEdge − x_iu), vIn·(x_iv − vFace)): s in from the side face, t in from the broad face.
 */
export function sectionFrame(board: Pick<Board, Dimension>, c: ViewCurve): { k: number; iu: number; iv: number; uEdge: number; uOut: 1 | -1; vFace: number; vIn: 1 | -1 } {
  const [u, v] = uvDims(c.through);
  return {
    k: DIMENSION_ORDER.indexOf(c.through), iu: DIMENSION_ORDER.indexOf(u), iv: DIMENSION_ORDER.indexOf(v),
    uEdge: c.uFrom === 'min' ? 0 : board[u], uOut: c.uFrom === 'min' ? -1 : 1,
    vFace: c.vFrom === 'min' ? 0 : board[v], vIn: c.vFrom === 'min' ? 1 : -1,
  };
}

/** The profile's waste as an (s, t) polygon: s in from the side face, t in from the broad face; arc flags per edge. */
export function profileSection(board: Pick<Board, Dimension>, c: ViewCurve): { pts: P2[]; arc: boolean[] } {
  const f = sectionFrame(board, c);
  const o = curveOutline(board, c);
  return { pts: o.pts.map(([u, v]) => [f.uOut * (f.uEdge - u), f.vIn * (v - f.vFace)] as P2), arc: o.arcEdge };
}

/** The bit's axis at a stop: a point in the run–across plane (run along k, u along iu); it runs along iv. */
export function runoutAxis(board: Pick<Board, Dimension>, c: ViewCurve, end: 'lo' | 'hi'): { run: number; u: number } {
  const span = spanOf(c);
  if (!span) throw new Error('runoutAxis: a curve with no span has no run-out');
  const f = sectionFrame(board, c);
  return { run: end === 'lo' ? span.lo : span.hi, u: f.uEdge + f.uOut * BEARING };
}

/**
 * The outline edges a piece's edge p–q covers (either way round), as the first and last edge index [a, b], forward and
 * mod the outline's length: one edge (b = a), or a straight run whose inner vertices `convexPieces` dropped (collinear
 * neighbours, the ogee's inflection chords). Null: a diagonal between two pieces. p and q are the outline's own points.
 */
export function outlineRun(pts: readonly P2[], p: P2, q: P2): [number, number] | null {
  const m = pts.length;
  const at = (x: P2) => pts.findIndex((y) => y[0] === x[0] && y[1] === x[1]);
  const ip = at(p), iq = at(q);
  if (ip === -1 || iq === -1 || ip === iq) return null;
  const run = (a: number, b: number): [number, number] | null => {
    for (let k = (a + 1) % m; k !== b; k = (k + 1) % m) if (distToSegment(pts[k]!, pts[a]!, pts[b]!) > 1e-12) return null;
    return [a, (b - 1 + m) % m];
  };
  return run(ip, iq) ?? run(iq, ip);
}

/** Sectors over a half turn of radius r: the fewest whose chord sagitta is within CURVE_TOLERANCE, 2 at least (a single
 *  sector would be a half-plane, its two radial planes one line), CURVE_SEGMENTS_MAX at most. */
export function sectors(r: number): number {
  const step = CURVE_TOLERANCE >= 2 * r ? Math.PI : 2 * Math.acos(1 - CURVE_TOLERANCE / r);
  return Math.min(CURVE_SEGMENTS_MAX, Math.max(2, Math.ceil(Math.PI / step - 1e-9)));
}

/**
 * Convex waste pieces of both run-outs, n INTO the waste (a piece's inside, n·x + d >= 0, is waste), as `subtractPieces`
 * takes them. For each stop: sectors at angle θ from −π/2 (straight out of the side face, into air) to π/2 (into the wood)
 * about the forward direction f (−1 along k at `lo`, +1 at `hi`); each sector is two radial planes through the axis (a wedge
 * of at most π/2 between rays in [−π/2, π/2], so it lies in the forward half f·(x_k − station) >= 0 by itself: no plane for
 * that, T3 fix 1, bodies byte-identical without it), and each convex piece of the section adds its edges as planes with
 * s = m·(x − axis) / cos h − BEARING (m the sector's mid direction, h its half-angle: exact on both rays) and
 * t = vIn·(x_iv − vFace), each renormalised to a unit normal. The piece's arc edges are `onArc`; its diagonals come last
 * (`splitPieces`' order). `edge` names each plane's section-outline edges (`outlineRun`: the first and last index in
 * `profileSection`'s `pts` — a run when the piece merged collinear edges, the ogee's inflection), null for the radial
 * planes and the diagonals: the faces it cuts are tagged with it (bodies.ts), so the edges know which revolved
 * facets meet smoothly (T6 fix 1).
 */
export function runoutPieces(board: Pick<Board, Dimension>, c: ViewCurve): { planes: Half[]; onArc: boolean[]; edge: ([number, number] | null)[]; runout: 'lo' | 'hi' }[] {
  const span = spanOf(c);
  if (!span || (!span.stopLo && !span.stopHi)) return [];
  if (span.ramp !== undefined) return rampPieces(board, c, span.ramp);
  const f = sectionFrame(board, c);
  const sec = profileSection(board, c);
  const outlineEdge = (p: P2, q: P2) => outlineRun(sec.pts, p, q);
  // Each convex piece's edges in (s, t): unit inward normal (a CCW piece's inside is the left of each edge) and offset.
  const pieces = convexPieces(sec.pts, sec.arc).map(({ pts, onArc }) => {
    const edges: { ns: number; nt: number; c: number; arc: boolean; diagonal: boolean; index: [number, number] | null }[] = [];
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length]!;
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l < 1e-14) return;
      const ns = -(q[1] - p[1]) / l;
      const nt = (q[0] - p[0]) / l;
      const index = outlineEdge(p, q);
      edges.push({ ns, nt, c: -(ns * p[0] + nt * p[1]), arc: onArc[i]!, diagonal: index === null, index });
    });
    return [...edges.filter((e) => !e.diagonal), ...edges.filter((e) => e.diagonal)];
  });
  const maxS = Math.max(...sec.pts.map((p) => p[0]));
  const n = sectors(BEARING + maxS);
  const out: { planes: Half[]; onArc: boolean[]; edge: ([number, number] | null)[]; runout: 'lo' | 'hi' }[] = [];
  const ends: ('lo' | 'hi')[] = [...(span.stopLo ? ['lo' as const] : []), ...(span.stopHi ? ['hi' as const] : [])];
  for (const end of ends) {
    const fwd = end === 'lo' ? -1 : 1;
    const axis = runoutAxis(board, c, end);
    // A direction in the (k, iu) plane at angle θ from forward, toward the wood (−uOut) for θ > 0.
    const dir = (th: number): [number, number] => [fwd * Math.cos(th), -f.uOut * Math.sin(th)];
    const lift = (nk: number, nu: number, nv: number, d: number): Half => {
      const N: V3 = [0, 0, 0];
      N[f.k] = nk; N[f.iu] = nu; N[f.iv] = nv;
      return { n: N, d };
    };
    for (let i = 0; i < n; i += 1) {
      const th0 = -Math.PI / 2 + (i / n) * Math.PI;
      const th1 = -Math.PI / 2 + ((i + 1) / n) * Math.PI;
      const m = dir((th0 + th1) / 2);
      // A radial plane through the axis containing direction `th`, its normal toward the sector's middle.
      const radial = (th: number): Half => {
        const d = dir(th);
        let nk = -d[1], nu = d[0];
        if (nk * m[0] + nu * m[1] < 0) { nk = -nk; nu = -nu; }
        return lift(nk, nu, 0, -(nk * axis.run + nu * axis.u));
      };
      const wedge = [radial(th0), radial(th1)];
      const ch = Math.cos((th1 - th0) / 2);
      const mA = m[0] * axis.run + m[1] * axis.u;
      for (const edges of pieces) {
        // ns·s + nt·t + c >= 0 with s = m·(x − axis) / cos h − BEARING and t = vIn·(x_iv − vFace), renormalised (the body code
        // reads n·x + d as a distance: an unnormalised plane gave a negative bodyVolume).
        const planes = edges.map((e) => {
          const nk = (e.ns * m[0]) / ch, nu = (e.ns * m[1]) / ch, nv = e.nt * f.vIn;
          const l = Math.hypot(nk, nu, nv);
          return lift(nk / l, nu / l, nv / l, (e.c - (e.ns * mA) / ch - e.ns * BEARING - e.nt * f.vIn * f.vFace) / l);
        });
        out.push({ planes: [...wedge, ...planes], onArc: [false, false, ...edges.map((e) => e.arc)],
          edge: [null, null, ...edges.map((e) => e.index)], runout: end });
      }
    }
  }
  return out;
}

/**
 * The scale of a hand-cut stop's section at u = x / L past the station (lamb's tongue spec T2): THE one home. A ramp's is
 * 1 − u (fu 893 D2); a lamb's tongue's the ogee (1 + cos πu) / 2, tangent to the chamfer at u = 0 and to the arris at u = 1.
 * 1 before the station, 0 past L.
 */
function stopScale(tongue: boolean, u: number): number {
  if (u <= 0) return 1;
  if (u >= 1) return 0;
  return tongue ? (1 + Math.cos(Math.PI * u)) / 2 : 1 - u;
}

/** A lamb's tongue's slabs (lamb's tongue spec T3): the fewest uniform slabs whose chord sagitta of the scaled surface,
 *  k0·π²/(16 n²) (k0 the arris's distance from the chamfer face), is within CURVE_TOLERANCE; 4 at least, CURVE_SEGMENTS_MAX at
 *  most. */
function tongueSlabs(k0: number): number {
  const n = Math.ceil(Math.PI * Math.sqrt(Math.abs(k0) / (16 * CURVE_TOLERANCE)) - 1e-9);
  return Math.min(CURVE_SEGMENTS_MAX, Math.max(4, n));
}

/**
 * A ramp-stopped chamfer's ramps (fu 893, ramp stops spec D2, D4): beyond each stop by x in [0, L] the waste is the section
 * scaled toward the arris (s, t) = (0, 0) by (1 − x/L). Each convex piece of the section (the chamfer's one triangle) is a
 * convex cone: its edges with ns·s + nt·t + c·(1 − x/L) >= 0, and the stop plane x >= 0 — a tetrahedron, convex (inv 48).
 * Every plane is a plain cut: no arc, no section-edge name, so the ramp creases against the chamfer and the part's faces and
 * takes a flat normal. Tagged with its end only for the piece type.
 * A LAMB'S TONGUE (fu 1134 (a), lamb's tongue spec T3, T4): the same construction per SLAB [x_i, x_i+1] of `tongueSlabs`, the
 * scale running linearly between `stopScale` at its two ends (a convex polytope; the slab planes x >= x_i and, but on the last,
 * x <= x_i+1); its section-edge planes carry their `outlineRun` index (`edge`), so the slabs' chamfer faces are named like the
 * band's: a2's smooth-pair rule joins them to each other and to the band (tangent at the station), and the normals read the
 * true surface (`runoutNormals().lineNormals`).
 */
function rampPieces(board: Pick<Board, Dimension>, c: ViewCurve, L: number): { planes: Half[]; onArc: boolean[]; edge: ([number, number] | null)[]; runout: 'lo' | 'hi' }[] {
  const span = spanOf(c)!;
  const tongue = span.tongue === true;
  const f = sectionFrame(board, c);
  const sec = profileSection(board, c);
  const lift = (nk: number, nu: number, nv: number, d: number): Half => {
    const N: V3 = [0, 0, 0];
    N[f.k] = nk; N[f.iu] = nu; N[f.iv] = nv;
    const l = Math.hypot(nk, nu, nv);
    return { n: [N[0] / l, N[1] / l, N[2] / l], d: d / l };
  };
  const out: { planes: Half[]; onArc: boolean[]; edge: ([number, number] | null)[]; runout: 'lo' | 'hi' }[] = [];
  const ends: ('lo' | 'hi')[] = [...(span.stopLo ? ['lo' as const] : []), ...(span.stopHi ? ['hi' as const] : [])];
  const pieces = convexPieces(sec.pts, sec.arc).map(({ pts }) => pts.flatMap((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 1e-14) return [];
    const ns = -(q[1] - p[1]) / l, nt = (q[0] - p[0]) / l;
    return [{ ns, nt, k0: -(ns * p[0] + nt * p[1]), index: outlineRun(sec.pts, p, q) }];
  }));
  const n = tongue ? tongueSlabs(Math.max(...pieces.flat().map((e) => Math.abs(e.k0)))) : 1;
  for (const end of ends) {
    const fwd = end === 'lo' ? -1 : 1;
    const station = end === 'lo' ? span.lo : span.hi;
    for (let i = 0; i < n; i += 1) {
      const x0 = (i / n) * L, x1 = ((i + 1) / n) * L;
      const g0 = stopScale(tongue, x0 / L), g1 = stopScale(tongue, x1 / L);
      // The slab's scale a + b·x: the ramp's (1, −1/L) on its one slab.
      const b = (g1 - g0) / (x1 - x0), a = g0 - b * x0;
      for (const edges of pieces) {
        const planes: Half[] = [lift(fwd, 0, 0, -fwd * station - x0)];   // x = fwd·(x_k − station) >= x0
        if (i < n - 1) planes.push(lift(-fwd, 0, 0, fwd * station + x1));   // x <= x1 (the last slab closes at the arris)
        const slab = planes.length;
        for (const e of edges) {
          // ns·s + nt·t + k0·(a + b·x) with s = uOut·(uEdge − x_iu), t = vIn·(x_iv − vFace), x = fwd·(x_k − station).
          planes.push(lift(e.k0 * b * fwd, -e.ns * f.uOut, e.nt * f.vIn,
            e.k0 * a - e.k0 * b * fwd * station + e.ns * f.uOut * f.uEdge - e.nt * f.vIn * f.vFace));
        }
        out.push({ planes, onArc: planes.map(() => false),
          edge: tongue ? [...Array<null>(slab).fill(null), ...edges.map((e) => e.index)] : planes.map(() => null), runout: end });
      }
    }
  }
  return out;
}

/** A swept profile's stop (b2, §4.2 (b2), Q12): plan (length, width) vectors — F along the stop's MODEL chord away from
 *  the run, N that chord's inward normal — and the run-out tag (the path's face-frame end 0 → 'lo', 1 → 'hi'). The bit's
 *  axis is at − BEARING·N. */
export interface StopFrame { at: P2; F: P2; N: P2; end: 'lo' | 'hi' }

/** The bit's axis at a stop (Q12): BEARING outside the stop's model chord, a plan (length, width) point; it runs along the
 *  thickness. */
export function stopAxis(fr: StopFrame): P2 {
  return [fr.at[0] - BEARING * fr.N[0], fr.at[1] - BEARING * fr.N[1]];
}

/**
 * `runoutPieces` for ONE stop in its frame (b2, §4.2 (b2), Q12; the b2 probe's `frameRunout`): the same pieces, planes,
 * order and tags — sectors at θ from −π/2 (−N, out of the chord into air) to π/2 (N, into the wood) about the forward
 * direction F, dir(θ) = cos θ·F + sin θ·N; two radial planes through the axis per sector; each convex piece of the section
 * adds its edges with s = m·(x − axis) / cos h − BEARING (exact on both of the sector's rays: the inscribed form, so no step
 * at the stop plane) and t = vIn·(x_thickness − vFace), renormalised; arc edges `onArc`, diagonals last, `edge` the
 * `outlineRun` indices. Plan axes are (length, width), the depth the thickness. `c` gives only the (s, t) section and the
 * broad face (any one-side curve of the profile: `oneSideCurve(p)`). a2's own `runoutPieces` is untouched: on a straight
 * side this equals it to ~1e-12 per coefficient, not byte for byte (b1's stations keep a2's code).
 */
export function stopRunoutPieces(board: Pick<Board, Dimension>, c: ViewCurve, fr: StopFrame): { planes: Half[]; onArc: boolean[]; edge: ([number, number] | null)[]; runout: 'lo' | 'hi' }[] {
  const f = sectionFrame(board, c);
  if (f.iv !== 2) throw new Error('stopRunoutPieces: a profile curve\'s depth runs along the thickness');
  const sec = profileSection(board, c);
  const pieces = convexPieces(sec.pts, sec.arc).map(({ pts, onArc }) => {
    const edges: { ns: number; nt: number; c: number; arc: boolean; diagonal: boolean; index: [number, number] | null }[] = [];
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length]!;
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l < 1e-14) return;
      const ns = -(q[1] - p[1]) / l;
      const nt = (q[0] - p[0]) / l;
      const index = outlineRun(sec.pts, p, q);
      edges.push({ ns, nt, c: -(ns * p[0] + nt * p[1]), arc: onArc[i]!, diagonal: index === null, index });
    });
    return [...edges.filter((e) => !e.diagonal), ...edges.filter((e) => e.diagonal)];
  });
  const maxS = Math.max(...sec.pts.map((p) => p[0]));
  const n = sectors(BEARING + maxS);
  const axis = stopAxis(fr);
  const { F, N } = fr;
  const dir = (th: number): P2 => [F[0] * Math.cos(th) + N[0] * Math.sin(th), F[1] * Math.cos(th) + N[1] * Math.sin(th)];
  const out: { planes: Half[]; onArc: boolean[]; edge: ([number, number] | null)[]; runout: 'lo' | 'hi' }[] = [];
  for (let i = 0; i < n; i += 1) {
    const th0 = -Math.PI / 2 + (i / n) * Math.PI;
    const th1 = -Math.PI / 2 + ((i + 1) / n) * Math.PI;
    const m = dir((th0 + th1) / 2);
    const radial = (th: number): Half => {
      const d = dir(th);
      let a = -d[1], b = d[0];
      if (a * m[0] + b * m[1] < 0) { a = -a; b = -b; }
      return { n: [a, b, 0], d: -(a * axis[0] + b * axis[1]) };
    };
    const wedge = [radial(th0), radial(th1)];
    const ch = Math.cos((th1 - th0) / 2);
    const mA = m[0] * axis[0] + m[1] * axis[1];
    for (const edges of pieces) {
      const planes = edges.map((e): Half => {
        const nx = (e.ns * m[0]) / ch, ny = (e.ns * m[1]) / ch, nz = e.nt * f.vIn;
        const l = Math.hypot(nx, ny, nz);
        return { n: [nx / l, ny / l, nz / l], d: (e.c - (e.ns * mA) / ch - e.ns * BEARING - e.nt * f.vIn * f.vFace) / l };
      });
      out.push({ planes: [...wedge, ...planes], onArc: [false, false, ...edges.map((e) => e.arc)],
        edge: [null, null, ...edges.map((e) => e.index)], runout: fr.end });
    }
  }
  return out;
}

/** A chamfer's hand-cut stop (profiles.ts `stopRamp`): its length past the stop and whether it is a lamb's tongue. */
export interface StopRamp { length: number; tongue: boolean }

/**
 * `rampPieces` for ONE stop of a swept run, in its frame (fu 1134 (b), swept ramps spec S3): x = F·(q − at) past the stop,
 * s = N·(q − at) in from the stop's model chord, t = vIn·(x_thickness − vFace); the same pieces, slabs, `stopScale` and tags
 * as a2's form (a ramp's planes plain, a tongue's section-edge planes named by their `outlineRun` index). Plan axes are
 * (length, width), the depth the thickness. On a straight side this equals `rampPieces` to ~1e-12 per coefficient.
 */
export function stopRampPieces(board: Pick<Board, Dimension>, c: ViewCurve, fr: StopFrame, ramp: StopRamp): { planes: Half[]; onArc: boolean[]; edge: ([number, number] | null)[]; runout: 'lo' | 'hi' }[] {
  const f = sectionFrame(board, c);
  if (f.iv !== 2) throw new Error('stopRampPieces: a profile curve\'s depth runs along the thickness');
  const sec = profileSection(board, c);
  const { F, N, at } = fr;
  const L = ramp.length;
  const plane = (nx: number, ny: number, nz: number, d: number): Half => {
    const l = Math.hypot(nx, ny, nz);
    return { n: [nx / l, ny / l, nz / l], d: d / l };
  };
  const pieces = convexPieces(sec.pts, sec.arc).map(({ pts }) => pts.flatMap((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 1e-14) return [];
    const ns = -(q[1] - p[1]) / l, nt = (q[0] - p[0]) / l;
    return [{ ns, nt, k0: -(ns * p[0] + nt * p[1]), index: outlineRun(sec.pts, p, q) }];
  }));
  const n = ramp.tongue ? tongueSlabs(Math.max(...pieces.flat().map((e) => Math.abs(e.k0)))) : 1;
  const Fa = F[0] * at[0] + F[1] * at[1], Na = N[0] * at[0] + N[1] * at[1];
  const out: { planes: Half[]; onArc: boolean[]; edge: ([number, number] | null)[]; runout: 'lo' | 'hi' }[] = [];
  for (let i = 0; i < n; i += 1) {
    const x0 = (i / n) * L, x1 = ((i + 1) / n) * L;
    const g0 = stopScale(ramp.tongue, x0 / L), g1 = stopScale(ramp.tongue, x1 / L);
    const b = (g1 - g0) / (x1 - x0), a = g0 - b * x0;
    for (const edges of pieces) {
      const planes: Half[] = [plane(F[0], F[1], 0, -Fa - x0)];   // x >= x0
      if (i < n - 1) planes.push(plane(-F[0], -F[1], 0, Fa + x1));   // x <= x1 (the last slab closes at the arris)
      const slab = planes.length;
      for (const e of edges) {
        // ns·s + nt·t + k0·(a + b·x) >= 0.
        planes.push(plane(e.ns * N[0] + e.k0 * b * F[0], e.ns * N[1] + e.k0 * b * F[1], e.nt * f.vIn,
          -e.ns * Na - e.nt * f.vIn * f.vFace + e.k0 * a - e.k0 * b * Fa));
      }
      out.push({ planes, onArc: planes.map(() => false),
        edge: ramp.tongue ? [...Array<null>(slab).fill(null), ...edges.map((e) => e.index)] : planes.map(() => null), runout: fr.end });
    }
  }
  return out;
}

/**
 * True when a board-local point is waste of this profile, band or run-out: THE INDEPENDENT ORACLE, written from P9 and never
 * from the pieces. In the band (lo <= run <= hi), (s, t) lies in the section; beyond a stop, with ρ the distance from the
 * bit's axis in the run–across plane, (ρ − BEARING, t) does. Beyond an end that runs out through the part's end face the
 * band continues (outside the part). Closed (a point on the boundary is waste).
 */
export function profileWasteContains(board: Pick<Board, Dimension>, c: ViewCurve, p: V3): boolean {
  return profileWasteTester(board, c)(p);
}

/** `profileWasteContains` with the frame, the section and the span hoisted: for a per-sample hot path (the stock probe). */
export function profileWasteTester(board: Pick<Board, Dimension>, c: ViewCurve): (p: V3) => boolean {
  const f = sectionFrame(board, c);
  const { pts } = profileSection(board, c);
  const span = spanOf(c);
  const axes = { lo: span && span.stopLo ? runoutAxis(board, c, 'lo') : null, hi: span && span.stopHi ? runoutAxis(board, c, 'hi') : null };
  return (p) => {
    const s = f.uOut * (f.uEdge - p[f.iu]);
    const t = f.vIn * (p[f.iv] - f.vFace);
    const run = p[f.k];
    const beyond = span && run < span.lo && axes.lo ? axes.lo : span && run > span.hi && axes.hi ? axes.hi : null;
    if (!beyond) return inPolygonClosed(pts, [s, t]);
    if (span!.ramp !== undefined) return inRamp(pts, s, t, Math.abs(run - beyond.run), span!.ramp, span!.tongue === true);
    const rho = Math.hypot(run - beyond.run, p[f.iu] - beyond.u);
    return inPolygonClosed(pts, [rho - BEARING, t]);
  };
}

/** Ramp stops (fu 893, D2), from the definition: x past the stop, (s, t) in the section scaled by (1 − x/L) toward the arris
 *  (closed; at x = L only the arris itself). A lamb's tongue (fu 1134 (a), T2): scaled by the TRUE ogee, `stopScale`. */
export function inRamp(pts: readonly P2[], s: number, t: number, x: number, L: number, tongue: boolean): boolean {
  const k = stopScale(tongue, x / L);
  if (k <= 1e-12) return Math.abs(s) <= CURVE_EPS && Math.abs(t) <= CURVE_EPS && x <= L + CURVE_EPS;
  return inPolygonClosed(pts as P2[], [s / k, t / k]);
}

/** The reach of a stop's run-out along the run: BEARING plus the section's widest s (P14). */
export function runoutReach(board: Pick<Board, Dimension>, c: ViewCurve): number {
  const ramp = spanOf(c)?.ramp;
  if (ramp !== undefined) return ramp;   // fu 893 (D4): a ramp reaches its length past the stop
  return BEARING + Math.max(...profileSection(board, c).pts.map((q) => q[0]));
}

/**
 * The stock probe's air (P3, invariant 16): waste, except ON the kept surface — a point within CURVE_EPS of an ARC edge of the
 * section (in the band, or at (ρ − BEARING, t) beyond a stop) is stock. Straight sides, on the part's faces, stay air.
 */
export function profileAirTester(board: Pick<Board, Dimension>, c: ViewCurve): (p: V3) => boolean {
  const f = sectionFrame(board, c);
  const { pts, arc } = profileSection(board, c);
  const span = spanOf(c);
  const axes = { lo: span && span.stopLo ? runoutAxis(board, c, 'lo') : null, hi: span && span.stopHi ? runoutAxis(board, c, 'hi') : null };
  return (p) => {
    const s = f.uOut * (f.uEdge - p[f.iu]);
    const t = f.vIn * (p[f.iv] - f.vFace);
    const run = p[f.k];
    const beyond = span && run < span.lo && axes.lo ? axes.lo : span && run > span.hi && axes.hi ? axes.hi : null;
    // fu 893 (D4): a ramp is plain cut faces only (a chamfer's section has no arc), so its air is its waste.
    // fu 1134 (a) (T5): a lamb's tongue the same (its faces are its chamfer face scaled: no arc).
    if (beyond && span!.ramp !== undefined) return inRamp(pts, s, t, Math.abs(run - beyond.run), span!.ramp, span!.tongue === true);
    const q: P2 = beyond ? [Math.hypot(run - beyond.run, p[f.iu] - beyond.u) - BEARING, t] : [s, t];
    if (!inPolygonClosed(pts, q)) return false;
    return !pts.some((a, i) => arc[i] && distToSegment(q, a, pts[(i + 1) % pts.length]!) <= CURVE_EPS);
  };
}

/**
 * THE cutter-surface normal of a run-out (profile runs a2, Task 5): the bit's surface beyond a stop is the section revolved
 * about the axis, so at a point with ρ⃗ its (run, across) offset from the axis, s = |ρ⃗| − BEARING and t its depth, the normal
 * is the section arc's own 2D normal (s − sc, t − tc) / R — radial about the arc's centre — lifted as n_s·ρ̂ + n_t·t̂, and
 * oriented OUT OF THE WOOD (into the waste): per arc, the side of its chords the section polygon's interior lies on.
 * `runoutNormal` picks the arc by the point alone; bodyMesh picks it once per face from all its vertices (`arcOf`; per point
 * only when two collinear chords of two arcs share the face's plane) — a
 * vertex between two sector rays sits up to a sagitta off the true circle, so no tight chord match would hold.
 */
export function runoutNormal(board: Pick<Board, Dimension>, c: ViewCurve, end: 'lo' | 'hi', p: readonly number[]): V3 | null {
  const r = runoutNormals(board, c);
  const arc = r.arcOf(end, [p]);
  return arc === null ? null : r.normal(end, p, arc);
}

/** One arc of a profile's (s, t) section: its centre, its chords (the outline's own points), and the sign that turns
 *  (q − centre) toward the waste. */
export interface SectionArc { centre: P2; chords: [P2, P2][]; sign: 1 | -1 }
/**
 * The section's arcs in (s, t) (`profileSection`'s `pts`, curveOutline's walk), and per outline edge the index of the arc
 * whose chord it is (null for a straight edge): THE one reader of a section's true arcs, shared by a2's run-out normals and
 * b1's swept normals (`sweep.ts`).
 */
export function sectionArcs(board: Pick<Board, Dimension>, c: ViewCurve, pts: readonly P2[] = profileSection(board, c).pts): { arcs: SectionArc[]; edgeArc: (number | null)[] } {
  const f = sectionFrame(board, c);
  const toST = (q: readonly number[]): P2 => [f.uOut * (f.uEdge - q[0]!), f.vIn * (q[1]! - f.vFace)];
  const wind = twiceArea(pts) > 0 ? 1 : -1;
  const arcs: SectionArc[] = [];
  const edgeArc: (number | null)[] = [];
  let at = 0;
  for (const seg of localSegments(board, c)) {
    if (seg.kind !== 'arc') { at += 1; edgeArc.push(null); continue; }   // a profile's section holds no spline (fu 364)
    const n = arcChords(seg, CURVE_TOLERANCE, CURVE_SEGMENTS_MAX);
    const chords: [P2, P2][] = [];
    for (let k = 0; k < n; k += 1) { chords.push([pts[at + k]!, pts[(at + k + 1) % pts.length]!]); edgeArc.push(arcs.length); }
    at += n;
    const centre = toST(seg.centre);
    const [a, b] = chords[0]!;
    // The waste lies to the LEFT of a counter-clockwise polygon's edges (runoutPieces' rule).
    const inS = -wind * (b[1] - a[1]), inT = wind * (b[0] - a[0]);
    const sign = ((a[0] + b[0]) / 2 - centre[0]) * inS + ((a[1] + b[1]) / 2 - centre[1]) * inT >= 0 ? 1 : -1;
    arcs.push({ centre, chords, sign });
  }
  return { arcs, edgeArc };
}

/** `runoutNormal` with the frame, the section's arcs and the axes hoisted: bodyMesh's per-part form. */
export function runoutNormals(board: Pick<Board, Dimension>, c: ViewCurve): {
  /** The section arc whose chord the face (its vertices) lies on, or null: a face on no arc (a chord plane's extension). */
  arcOf(end: 'lo' | 'hi', verts: readonly (readonly number[])[]): number | 'nearest' | null;
  normal(end: 'lo' | 'hi', p: readonly number[], arc: number | 'nearest'): V3;
  /** T6 fix 1: a face of the STRAIGHT outline run [a, b] (its `profileEdge`): the revolved edge's normal at each vertex —
   *  the edge's own 2D normal lifted through ρ̂ and t̂ (either sign; bodyMesh orients it) — or null when a vertex lies off
   *  the edge by more than the sector chords' sagitta (a face on the edge plane's extension keeps its flat normal). */
  lineNormals(end: 'lo' | 'hi', verts: readonly (readonly number[])[], a: number, b: number): ((p: readonly number[]) => V3) | null;
} {
  const f = sectionFrame(board, c);
  const { pts } = profileSection(board, c);
  const span = spanOf(c);
  const axes = { lo: span && span.stopLo ? runoutAxis(board, c, 'lo') : null, hi: span && span.stopHi ? runoutAxis(board, c, 'hi') : null };
  const { arcs } = sectionArcs(board, c, pts);
  const reach = BEARING + Math.max(...pts.map((q) => q[0]));
  const sagitta = reach * (1 - Math.cos(Math.PI / (2 * sectors(reach)))) * (1 + 1e-9) + CURVE_EPS;
  const axisOf = (end: 'lo' | 'hi') => {
    const a = axes[end];
    if (!a) throw new Error(`runoutNormal: the curve has no run-out at ${end}`);
    return a;
  };
  const stOf = (end: 'lo' | 'hi', p: readonly number[]): { st: P2; rk: number; ru: number; rho: number } => {
    const a = axisOf(end);
    const rk = p[f.k]! - a.run, ru = p[f.iu]! - a.u;
    const rho = Math.hypot(rk, ru);
    return { st: [rho - BEARING, f.vIn * (p[f.iv]! - f.vFace)], rk, ru, rho };
  };
  // fu 1134 (a) (lamb's tongue spec T4): a lamb's tongue's slab faces on a section edge take the TRUE surface's normal, the
  // gradient of ns·s + nt·t + k0·g(x/L) (g = `stopScale`), when every vertex lies on it within the slabs' sagitta; else flat.
  const tongue = span?.tongue === true && span.ramp !== undefined ? span.ramp : null;
  return {
    lineNormals(end, verts, a, b) {
      const p0 = pts[a]!, p1 = pts[(b + 1) % pts.length]!;
      if (tongue !== null) {
        const L = tongue;
        const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        const ns = -(p1[1] - p0[1]) / l, nt = (p1[0] - p0[0]) / l;
        const k0 = -(ns * p0[0] + nt * p0[1]);
        const n = tongueSlabs(k0);
        const tol = (Math.abs(k0) * Math.PI * Math.PI) / (16 * n * n) * (1 + 1e-9) + CURVE_EPS;
        const fwd = end === 'lo' ? -1 : 1;
        const station = end === 'lo' ? span!.lo : span!.hi;
        const at = (p: readonly number[]) => {
          const x = fwd * (p[f.k]! - station);
          const s = f.uOut * (f.uEdge - p[f.iu]!), t = f.vIn * (p[f.iv]! - f.vFace);
          return { x, off: ns * s + nt * t + k0 * stopScale(true, x / L) };
        };
        if (verts.some((p) => { const q = at(p); return q.x < -CURVE_EPS || q.x > L + CURVE_EPS || Math.abs(q.off) > tol; })) return null;
        return (p) => {
          const u = Math.min(1, Math.max(0, at(p).x / L));
          const dg = (-Math.PI / 2) * Math.sin(Math.PI * u) / L;   // d g(x/L) / dx
          const N: V3 = [0, 0, 0];
          N[f.k] = k0 * dg * fwd;
          N[f.iu] = -ns * f.uOut;
          N[f.iv] = nt * f.vIn;
          const m = Math.hypot(N[0], N[1], N[2]);
          return [N[0] / m, N[1] / m, N[2] / m];
        };
      }
      if (verts.some((p) => distToSegment(stOf(end, p).st, p0, p1) > sagitta)) return null;
      const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const ns = -(p1[1] - p0[1]) / l, nt = (p1[0] - p0[0]) / l;
      return (p) => {
        const { rk, ru, rho } = stOf(end, p);
        const N: V3 = [0, 0, 0];
        N[f.k] = (ns * rk) / rho;
        N[f.iu] = (ns * ru) / rho;
        N[f.iv] = nt * f.vIn;
        return N;
      };
    },
    arcOf(end, verts) {
      if (arcs.length === 0) return null;
      const sts = verts.map((p) => stOf(end, p).st);
      const near = (q: P2, arc: (typeof arcs)[number]) => Math.min(...arc.chords.map(([a, b]) => distToSegment(q, a, b)));
      let best = 0, bestD = Infinity;
      arcs.forEach((arc, i) => {
        let d = 0;
        for (const q of sts) d = Math.max(d, near(q, arc));
        if (d < bestD) { bestD = d; best = i; }
      });
      // A cap's vertex lies on its chord in the SECTOR's (s, t); read with the true ρ it moves by at most the sector chords'
      // sagitta, (BEARING + max s)(1 − cos h) with h = π / 2n for the n sectors `runoutPieces` cut — CURVE_TOLERANCE or less
      // until `sectors` reaches CURVE_SEGMENTS_MAX, more past it (BEARING + max s over ~2.33"), so the bound is THAT sagitta,
      // never the tolerance (drawn caps measured to 4.6e-3 of 4.7e-3 on the ogee, 8.01e-3 of 8.03e-3 on a 3 1/2" cove).
      if (bestD <= sagitta) return best;
      // Two arcs whose chords at their join are COLLINEAR (the ogee's inflection) share one chord plane, so one cap spans
      // both: every vertex is on SOME arc, and each point takes its nearest (the join is tangent: the two agree there).
      if (sts.every((q) => arcs.some((arc) => near(q, arc) <= sagitta))) return 'nearest';
      // Farther off — wood beside a waste piece, on a chord plane's extension (drawn: >= 9.7e-2 measured) — is on no arc.
      return null;
    },
    normal(end, p, i) {
      const { st, rk, ru, rho } = stOf(end, p);
      let arc = arcs[0]!;
      if (i === 'nearest') {
        let bestD = Infinity;
        for (const a of arcs) { const d = Math.min(...a.chords.map(([x, y]) => distToSegment(st, x, y))); if (d < bestD) { bestD = d; arc = a; } }
      } else arc = arcs[i]!;
      const ds = st[0] - arc.centre[0], dt = st[1] - arc.centre[1];
      const l = Math.hypot(ds, dt);
      const ns = (arc.sign * ds) / l, nt = (arc.sign * dt) / l;
      const N: V3 = [0, 0, 0];
      N[f.k] = (ns * rk) / rho;
      N[f.iu] = (ns * ru) / rho;
      N[f.iv] = nt * f.vIn;
      return N;
    },
  };
}

/** `stopRunoutNormals` for a ramped or tongued stop (S5). */
function stopRampNormals(board: Pick<Board, Dimension>, c: ViewCurve, fr: StopFrame, ramp: StopRamp): ReturnType<typeof runoutNormals> {
  const f = sectionFrame(board, c);
  const { pts } = profileSection(board, c);
  const { F, N, at: o } = fr;
  const L = ramp.length;
  return {
    lineNormals(_end, verts, a, b) {
      if (!ramp.tongue) return null;
      const p0 = pts[a]!, p1 = pts[(b + 1) % pts.length]!;
      const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const ns = -(p1[1] - p0[1]) / l, nt = (p1[0] - p0[0]) / l;
      const k0 = -(ns * p0[0] + nt * p0[1]);
      const n = tongueSlabs(k0);
      const tol = (Math.abs(k0) * Math.PI * Math.PI) / (16 * n * n) * (1 + 1e-9) + CURVE_EPS;
      const frame = (p: readonly number[]) => {
        const dx = p[0]! - o[0], dy = p[1]! - o[1];
        const x = F[0] * dx + F[1] * dy, s = N[0] * dx + N[1] * dy, t = f.vIn * (p[2]! - f.vFace);
        return { x, off: ns * s + nt * t + k0 * stopScale(true, x / L) };
      };
      if (verts.some((p) => { const q = frame(p); return q.x < -CURVE_EPS || q.x > L + CURVE_EPS || Math.abs(q.off) > tol; })) return null;
      return (p) => {
        const u = Math.min(1, Math.max(0, frame(p).x / L));
        const dg = (-Math.PI / 2) * Math.sin(Math.PI * u) / L;   // d g(x/L) / dx
        const v: V3 = [ns * N[0] + k0 * dg * F[0], ns * N[1] + k0 * dg * F[1], nt * f.vIn];
        const m = Math.hypot(v[0], v[1], v[2]);
        return [v[0] / m, v[1] / m, v[2] / m];
      };
    },
    arcOf() { return null; },
    normal() { throw new Error('stopRampNormals: a chamfer\'s ramp has no arc'); },
  };
}

/**
 * `runoutNormals` for ONE stop of a swept profile, in its frame (profile runs b2, Task 6; §4.2 (b2), Q12): the same three
 * methods and the same arc choice, with ρ⃗ the PLAN (length, width) offset of a board-local point from the stop's bit axis
 * (`stopAxis`), s = |ρ⃗| − BEARING and t = vIn·(x_thickness − vFace), the normal lifted as [n_s·ρ̂, n_t·vIn] — the cutter
 * `stopRunoutPieces` revolves. `c` gives only the (s, t) section and the broad face (`oneSideCurve(p)`); `end` is accepted
 * for the shared shape and ignored (a frame has one end). a2's `runoutNormals` is untouched: on a straight side this equals
 * it to ~1e-12.
 */
export function stopRunoutNormals(board: Pick<Board, Dimension>, c: ViewCurve, fr: StopFrame, ramp: StopRamp | null = null): ReturnType<typeof runoutNormals> {
  const f = sectionFrame(board, c);
  if (f.iv !== 2) throw new Error('stopRunoutNormals: a profile curve\'s depth runs along the thickness');
  // fu 1134 (b) (swept ramps spec S5): a ramped stop's faces are plain (no arc, no name: flat); a lamb's tongue's named faces
  // read the true surface's normal in the frame, `runoutNormals`' T4 rule with x and s from the frame.
  if (ramp) return stopRampNormals(board, c, fr, ramp);
  const { pts } = profileSection(board, c);
  const { arcs } = sectionArcs(board, c, pts);
  const reach = BEARING + Math.max(...pts.map((q) => q[0]));
  const sagitta = reach * (1 - Math.cos(Math.PI / (2 * sectors(reach)))) * (1 + 1e-9) + CURVE_EPS;
  const axis = stopAxis(fr);
  const stOf = (p: readonly number[]): { st: P2; rx: number; ry: number; rho: number } => {
    const rx = p[0]! - axis[0], ry = p[1]! - axis[1];
    const rho = Math.hypot(rx, ry);
    return { st: [rho - BEARING, f.vIn * (p[2]! - f.vFace)], rx, ry, rho };
  };
  const lift = (p: readonly number[], ns: number, nt: number): V3 => {
    const { rx, ry, rho } = stOf(p);
    return [(ns * rx) / rho, (ns * ry) / rho, nt * f.vIn];
  };
  const near = (q: P2, arc: SectionArc) => Math.min(...arc.chords.map(([a, b]) => distToSegment(q, a, b)));
  return {
    lineNormals(_end, verts, a, b) {
      const p0 = pts[a]!, p1 = pts[(b + 1) % pts.length]!;
      if (verts.some((p) => distToSegment(stOf(p).st, p0, p1) > sagitta)) return null;
      const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const ns = -(p1[1] - p0[1]) / l, nt = (p1[0] - p0[0]) / l;
      return (p) => lift(p, ns, nt);
    },
    arcOf(_end, verts) {
      if (arcs.length === 0) return null;
      const sts = verts.map((p) => stOf(p).st);
      let best = 0, bestD = Infinity;
      arcs.forEach((arc, i) => {
        let d = 0;
        for (const q of sts) d = Math.max(d, near(q, arc));
        if (d < bestD) { bestD = d; best = i; }
      });
      // As `runoutNormals`: within the sector chords' sagitta of one arc, or of SOME arc at every vertex (the ogee's
      // collinear inflection chords), else on no arc.
      if (bestD <= sagitta) return best;
      if (sts.every((q) => arcs.some((arc) => near(q, arc) <= sagitta))) return 'nearest';
      return null;
    },
    normal(_end, p, i) {
      const { st } = stOf(p);
      let arc = arcs[0]!;
      if (i === 'nearest') {
        let bestD = Infinity;
        for (const a of arcs) { const d = near(st, a); if (d < bestD) { bestD = d; arc = a; } }
      } else arc = arcs[i]!;
      const ds = st[0] - arc.centre[0], dt = st[1] - arc.centre[1];
      const l = Math.hypot(ds, dt);
      return lift(p, (arc.sign * ds) / l, (arc.sign * dt) / l);
    },
  };
}
