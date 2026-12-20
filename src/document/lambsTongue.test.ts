import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import { boardBodies, boardEdges, bodyVolume, smoothJoins, type Body } from './bodies';
import { type ViewCurve, curveValues } from './curves';
import { canonicalRun, geometryBoard, keptRunout, mirrorProfile, profileFaults, profileValues, sameProfile, stopFallsBack } from './profiles';
import { profileAirTester, profileWasteContains, runoutNormals, runoutReach, stopScale, tongueSlabs } from './runout';
import { profileEdgeOf } from './sectionEdges';
import { DIMENSION_ORDER } from './geometry';
import { apronArch } from './sweepFixtures';
import { partFeatures } from './featureKeys';
import { stopWords } from './curveText';
import { IMPERIAL } from '../units/length';
import { isSwept } from './profilePath';
import type { V3 } from './angleCuts';
import type { Board, CutFrom, ProfileCut, ProfileEnd } from './types';

/**
 * Lamb's tongue stops (fu 1134 (a), lamb's tongue spec T1–T7). Every expectation is written from the DEFINITION in this file's
 * own frame, read off the stored side and face (never `sectionFrame`): beyond a stop by x in [0, L], a point is waste iff
 * (s, t) / g(x/L) lies in the chamfer's triangle s/S + t/D <= 1 (s, t >= 0), g(u) = (1 + cos πu) / 2; L = 3 × the larger leg.
 */
const L = 30, W = 10, T = 0.75;
const g = (u: number) => (u <= 0 ? 1 : u >= 1 ? 0 : (1 + Math.cos(Math.PI * u)) / 2);
interface Spec { size: number; depth?: number; across?: 'length' | 'width'; from?: CutFrom; face?: CutFrom; lo: number | null; hi: number | null; stop?: 'ramp' | 'tongue' | null }
const spec = (over: Partial<Spec> = {}): Spec => ({ size: 0.25, lo: 3, hi: 3, stop: 'tongue', ...over });
function profile(dims: Pick<Board, 'length' | 'width' | 'thickness'>, s: Spec, id = 'p'): ProfileCut {
  const side = { across: s.across ?? 'width', from: s.from ?? 'max' };
  const start: ProfileEnd = s.lo === null ? { side, through: 'min' } : { side, from: 'min', at: s.lo };
  const end: ProfileEnd = s.hi === null ? { side: { ...side }, through: 'max' } : { side: { ...side }, from: 'max', at: s.hi };
  const face = s.face ?? 'max';
  return { id, face, kind: 'chamfer', size: s.size, ...(s.depth !== undefined ? { depth: s.depth } : {}), facing: 'face',
    run: canonicalRun(dims, face, { start, end }), ...(s.stop ? { runout: s.stop } : {}) };
}
const part = (profiles: ProfileCut[], over: Partial<Board> = {}): Board =>
  createBoard({ id: 'b1', name: 'Leg', length: L, width: W, thickness: T, profiles, ...over });
function stopped(s: Spec) {
  const b = part([profile({ length: L, width: W, thickness: T }, s)]);
  return { b, c: geometryBoard(b).curves.at(-1) as ViewCurve, s };
}
function frameOf(b: Board, s: Spec) {
  const across = s.across ?? 'width', from = s.from ?? 'max', face = s.face ?? 'max';
  const runDim = across === 'width' ? 'length' : 'width';
  const r = DIMENSION_ORDER.indexOf(runDim), u = DIMENSION_ORDER.indexOf(across);
  const uE = from === 'min' ? 0 : b[across], uIn = from === 'min' ? 1 : -1;
  const vF = face === 'min' ? 0 : b.thickness, vIn = face === 'min' ? 1 : -1;
  const len = b[runDim];
  const lo = s.lo === null ? 0 : s.lo, hi = s.hi === null ? len : len - s.hi;
  const at = (run: number, sIn: number, t: number): V3 => { const p: V3 = [0, 0, 0]; p[r] = run; p[u] = uE + uIn * sIn; p[2] = vF + vIn * t; return p; };
  const back = (p: V3): [number, number, number] => [p[r], uIn * (p[u] - uE), vIn * (p[2] - vF)];
  return { lo, hi, len, stopLo: s.lo !== null, stopHi: s.hi !== null, at, back };
}
/** The definition: [waste?, a margin from the boundary in scale units]. */
function definition(b: Board, s: Spec, p: V3): [boolean, number] {
  const f = frameOf(b, s);
  const S = s.size, D = s.depth ?? s.size, R = 3 * Math.max(S, D);
  const [run, sIn, t] = f.back(p);
  let k: number;
  if (run >= f.lo && run <= f.hi) k = 1;
  else if (run < f.lo && f.stopLo) k = g((f.lo - run) / R);
  else if (run > f.hi && f.stopHi) k = g((run - f.hi) / R);
  else return [false, Infinity];
  if (k <= 0) return [false, Infinity];
  const m = Math.min(sIn, t, k - sIn / S - t / D);
  return [m >= 0, Math.abs(m)];
}
/** The slabs' chord sagitta in scale units (T3): π²/(16 n²). */
const sagittaOf = (S: number, D: number) => { const n = tongueSlabs((S * D) / Math.hypot(S, D)); return (Math.PI * Math.PI) / (16 * n * n); };
const G = 1.2207440846057596;
const R3 = [1 / G, 1 / (G * G), 1 / (G * G * G)];
const r3 = (i: number): V3 => [(0.5 + R3[0]! * i) % 1, (0.5 + R3[1]! * i) % 1, (0.5 + R3[2]! * i) % 1];
const sideOf = (f: { n: V3; verts: V3[] }, p: readonly number[]) => {
  const q = f.verts[0]!;
  return f.n[0] * (p[0]! - q[0]) + f.n[1] * (p[1]! - q[1]) + f.n[2] * (p[2]! - q[2]);
};
function woodAt(bodies: readonly Body[], p: V3): 'wood' | 'air' | 'boundary' {
  if (bodies.some((x) => x.faces.every((f) => sideOf(f, p) <= -1e-7))) return 'wood';
  if (bodies.some((x) => x.faces.every((f) => sideOf(f, p) <= 1e-7))) return 'boundary';
  return 'air';
}
const volume = (bodies: readonly Body[]) => bodies.reduce((v, x) => v + bodyVolume(x), 0);
const PLACEMENTS = (['length', 'width'] as const).flatMap((across) => (['min', 'max'] as const).flatMap((from) =>
  (['min', 'max'] as const).map((face) => ({ across, from, face }))));

describe("lamb's tongue: the scale and the span (T2, T3, T5)", () => {
  it('stopScale: the ramp is 1 − u; the tongue the ogee, tangent at both ends', () => {
    for (const u of [0, 0.1, 0.25, 0.5, 0.8, 1]) {
      expect(stopScale(false, u)).toBeCloseTo(1 - u, 15);
      expect(stopScale(true, u)).toBeCloseTo(g(u), 15);
    }
    expect(stopScale(true, -0.1)).toBe(1);
    expect(stopScale(true, 1.1)).toBe(0);
    const h = 1e-6;
    expect((stopScale(true, h) - 1) / h).toBeCloseTo(0, 5);           // tangent to the chamfer at the station
    expect(stopScale(true, 1 - h) / h).toBeCloseTo(0, 5);             // tangent to the arris at L
    expect(stopScale(true, 0.25)).toBeGreaterThan(stopScale(false, 0.25));
    expect(stopScale(true, 0.75)).toBeLessThan(stopScale(false, 0.75));
  });
  it('the slab count: the sagitta within tolerance, 4 at least, 24 at most', () => {
    expect(tongueSlabs(0)).toBe(4);
    const k0 = (0.25 * 0.25) / Math.hypot(0.25, 0.25);
    const n = tongueSlabs(k0);
    expect((k0 * Math.PI * Math.PI) / (16 * n * n)).toBeLessThanOrEqual(0.005);
    expect((k0 * Math.PI * Math.PI) / (16 * (n - 1) * (n - 1))).toBeGreaterThan(0.005);
    expect(tongueSlabs(100)).toBe(24);
  });
  it('L is three times the larger leg; the span carries tongue beside ramp; the reach is L', () => {
    const { b, c } = stopped(spec());
    expect(c.span?.ramp).toBe(0.75);
    expect(c.span?.tongue).toBe(true);
    expect(stopped(spec({ depth: 0.375 })).c.span?.ramp).toBe(1.125);
    expect(stopped(spec({ stop: 'ramp' })).c.span).not.toHaveProperty('tongue');
    expect(stopped(spec({ stop: null })).c.span).not.toHaveProperty('ramp');
    expect(runoutReach(b, c)).toBe(0.75);
    const round = part([{ ...profile({ length: L, width: W, thickness: T }, spec()), kind: 'roundover', fillet: 0 }]);
    expect((geometryBoard(round).curves.at(-1) as ViewCurve).span).not.toHaveProperty('tongue');
  });
});

describe("lamb's tongue: the oracle by literal points (T2)", () => {
  const { b, c } = stopped(spec());
  const ramp = stopped(spec({ stop: 'ramp', size: 0.25 }));
  it('a quarter of the way past the stop the tongue keeps 0.854 of the section, the ramp 0.75', () => {
    // Top face z = 0.75, width max side y = 10, stops at x = 3 and 27; L = 0.75, so u = 1/4 at x = 2.8125.
    expect(profileWasteContains(b, c, [2.8125, 9.9, 0.65])).toBe(true);     // (0.1, 0.1): 0.8 of the section
    expect(profileWasteContains(b, c, [2.8125, 9.89, 0.64])).toBe(false);   // (0.11, 0.11): 0.88
    // The same point at the ramp's quarter (x = 3 − 0.125) is outside its 0.75.
    expect(profileWasteContains(ramp.b, ramp.c, [2.875, 9.9, 0.65])).toBe(false);
    expect(profileWasteContains(b, c, [27.1875, 9.9, 0.65])).toBe(true);    // the other stop, mirrored
  });
  it('at three quarters the tongue keeps 0.146; the arris at L, closed; nothing past it', () => {
    expect(profileWasteContains(b, c, [2.4375, 9.985, 0.735])).toBe(true);  // (0.015, 0.015): 0.12
    expect(profileWasteContains(b, c, [2.4375, 9.98, 0.73])).toBe(false);   // (0.02, 0.02): 0.16
    expect(profileWasteContains(b, c, [2.25, 10, 0.75])).toBe(true);        // the arris at L
    expect(profileWasteContains(b, c, [2.2, 10, 0.75])).toBe(false);        // past L
    // The ramp of the same chamfer stops at 1/2"; the tongue still cuts at 0.6" past.
    expect(profileWasteContains(b, c, [2.4, 9.999, 0.749])).toBe(true);
    expect(profileWasteContains(ramp.b, ramp.c, [2.4, 9.999, 0.749])).toBe(false);
  });
  it('the air is the waste (no arc), and agrees with the oracle', () => {
    const air = profileAirTester(b, c);
    for (let i = 0; i < 500; i += 1) {
      const [a, d, e] = r3(i + 1);
      const p: V3 = [2.1 + a * 1.0, 10 - d * 0.3, 0.75 - e * 0.3];
      expect(air(p)).toBe(profileWasteContains(b, c, p));
    }
  });
});

describe("lamb's tongue in every frame: the oracle and the bodies (T2, T3)", () => {
  const legs: Partial<Spec>[] = [{}, { depth: 0.375 }, { size: 0.375, depth: 0.125 }, { lo: null }, { hi: null }, { size: 0.5 }];
  for (const pl of PLACEMENTS) for (const k of legs) {
    it(`${JSON.stringify(k)} on ${pl.across} ${pl.from}, face ${pl.face}`, () => {
      const s = spec({ ...k, ...pl });
      const { b, c } = stopped(s);
      const f = frameOf(b, s);
      const bodies = boardBodies(b);
      const S = s.size, D = s.depth ?? s.size;
      const R = 3 * Math.max(S, D);
      const sag = sagittaOf(S, D);
      const boxes = [...(f.stopLo ? [[f.lo - R - 0.1, f.lo + 0.1]] : []), ...(f.stopHi ? [[f.hi - 0.1, f.hi + R + 0.1]] : [])];
      expect(boxes.length).toBeGreaterThan(0);
      let checked = 0;
      for (const [r0, r1] of boxes) for (let i = 0; i < 400; i += 1) {
        const [a, d, e] = r3(i + 1);
        const p = f.at(r0! + a * (r1! - r0!), d * 1.2 * S, e * Math.min(1.2 * D, T));
        const [w, margin] = definition(b, s, p);
        if (margin < 1e-6) continue;
        expect(profileWasteContains(b, c, p), `oracle ${p.join(', ')}`).toBe(w);
        // The bodies are the slabs' chords: within the sagitta of the true ogee they may differ (T3).
        if (margin <= sag + 1e-6) continue;
        const at = woodAt(bodies, p);
        if (at !== 'boundary') { expect(at, `bodies ${p.join(', ')}`).toBe(w ? 'air' : 'wood'); checked += 1; }
      }
      expect(checked).toBeGreaterThan(200);
    });
  }
  it('removes exactly the band prism and the slabs per stop, within the chords of the true 3/8 L', () => {
    const s = spec({ depth: 0.375 });
    const { b } = stopped(s);
    const plain = volume(boardBodies(part([])));
    const tri = (0.25 * 0.375) / 2;
    const Lt = 1.125;
    const n = tongueSlabs((0.25 * 0.375) / Math.hypot(0.25, 0.375));
    let slabs = 0;
    for (let i = 0; i < n; i += 1) { const g0 = g(i / n), g1 = g((i + 1) / n); slabs += (Lt / n) * (g0 * g0 + g0 * g1 + g1 * g1) / 3; }
    expect(plain - volume(boardBodies(b))).toBeCloseTo(tri * (L - 6) + 2 * tri * slabs, 9);
    expect(Math.abs(slabs / Lt - 3 / 8)).toBeLessThan(0.01);
    // And it is not the ramp's tetrahedron.
    expect(volume(boardBodies(b))).not.toBeCloseTo(volume(boardBodies(stopped(spec({ depth: 0.375, stop: 'ramp' })).b)), 4);
  });
});

/** A segment of the drawn edges covering p→q (within 1e-6), possibly split. */
function drawn(b: Board, p: V3, q: V3): boolean {
  const segs = boardEdges(b).map(([a, z]) => [[a.length, a.width, a.thickness], [z.length, z.width, z.thickness]] as [V3, V3]);
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  const len = Math.hypot(...d);
  const on = (x: V3) => { const t = ((x[0] - p[0]) * d[0]! + (x[1] - p[1]) * d[1]! + (x[2] - p[2]) * d[2]!) / (len * len);
    const r = [p[0] + t * d[0]! - x[0], p[1] + t * d[1]! - x[1], p[2] + t * d[2]! - x[2]]; return Math.hypot(...r) < 1e-6 ? t : null; };
  const spans = segs.map(([a, z]) => [on(a), on(z)]).filter(([x, y]) => x !== null && y !== null).map(([x, y]) => [Math.min(x!, y!), Math.max(x!, y!)] as [number, number]).sort((x, y) => x[0] - y[0]);
  let reach = 0;
  for (const [x, y] of spans) { if (x > reach + 1e-6) break; reach = Math.max(reach, y); }
  return reach >= 1 - 1e-6;
}
/** Any drawn segment with a stretch inside the open segment p→q (a line across a facet join). */
function touched(b: Board, p: V3, q: V3): boolean {
  return boardEdges(b).some(([a, z]) => {
    const A: V3 = [a.length, a.width, a.thickness], Z: V3 = [z.length, z.width, z.thickness];
    // Sample the drawn segment; any sample strictly inside p→q, off its ends by 1e-4, is a line on it.
    for (let i = 0; i <= 20; i += 1) {
      const x: V3 = [A[0] + (Z[0] - A[0]) * i / 20, A[1] + (Z[1] - A[1]) * i / 20, A[2] + (Z[2] - A[2]) * i / 20];
      const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const len2 = d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2;
      const t = ((x[0] - p[0]) * d[0]! + (x[1] - p[1]) * d[1]! + (x[2] - p[2]) * d[2]!) / len2;
      if (t < 1e-3 || t > 1 - 1e-3) continue;
      if (Math.hypot(p[0] + t * d[0]! - x[0], p[1] + t * d[1]! - x[1], p[2] + t * d[2]! - x[2]) < 1e-6) return true;
    }
    return false;
  });
}
describe("lamb's tongue draws as one surface (T4, inv 16)", () => {
  const { b } = stopped(spec());
  const n = tongueSlabs((0.25 * 0.25) / Math.hypot(0.25, 0.25));
  // The lo stop at x = 3, L = 3/4": at x_i = 3 − i·L/n the section is the chamfer scaled by g(i/n).
  const xi = (i: number) => 3 - (i * 0.75) / n;
  it('no line across the chamfer at the station, nor at any slab join (the ramp has one at the station)', () => {
    expect(touched(b, [3, 9.75, 0.75], [3, 10, 0.5])).toBe(false);
    for (let i = 1; i < n; i += 1) {
      const k = 0.25 * g(i / n);
      expect(touched(b, [xi(i), 10 - k, 0.75], [xi(i), 10, 0.75 - k]), `join ${i}`).toBe(false);
    }
    expect(drawn(stopped(spec({ stop: 'ramp' })).b, [3, 9.75, 0.75], [3, 10, 0.5])).toBe(true);
  });
  it('its outline is drawn on the broad face and on the side face, chord by chord, to the arris', () => {
    for (let i = 0; i < n; i += 1) {
      const k0 = 0.25 * g(i / n), k1 = 0.25 * g((i + 1) / n);
      expect(drawn(b, [xi(i), 10 - k0, 0.75], [xi(i + 1), 10 - k1, 0.75]), `top ${i}`).toBe(true);
      expect(drawn(b, [xi(i), 10, 0.75 - k0], [xi(i + 1), 10, 0.75 - k1]), `side ${i}`).toBe(true);
    }
  });
  it('its slab faces carry the chamfer edge and the run-out, and are smooth joins (to each other and the band)', () => {
    const faces = boardBodies(geometryBoard(b)).flatMap((x) => x.faces).filter((f) => f.runout !== undefined && profileEdgeOf(f) !== null);
    expect(faces.length).toBeGreaterThanOrEqual(2 * n);
    expect(smoothJoins(b).length).toBeGreaterThan(0);
    // The ramp's faces are untagged: no joins.
    expect(smoothJoins(stopped(spec({ stop: 'ramp' })).b)).toHaveLength(0);
  });
  it('their normals are the true surface\'s: unit, square to the surface, the chamfer\'s at the station', () => {
    const gb = geometryBoard(b);
    const c = gb.curves.at(-1)!;
    const rn = runoutNormals(gb, c);
    const faces = boardBodies(gb).flatMap((x) => x.faces).filter((f) => f.runout !== undefined && profileEdgeOf(f) !== null);
    for (const f of faces) {
      const e = profileEdgeOf(f)!;
      const fn = rn.lineNormals(f.runout!, f.verts, e.a, e.b);
      expect(fn, 'a tongue face takes the surface normal').not.toBeNull();
      for (const p of f.verts) {
        const N = fn!(p);
        expect(Math.hypot(...N)).toBeCloseTo(1, 12);
        // Across the chamfer (along the face's line (0, 1, 1)/√2 in y, z) the normal is square to it.
        expect(N[1] - N[2]).toBeCloseTo(0, 12);
        // Along the run, the slope: d/dx of the surface y + z = 10.75 − 0.25·g(u) (lo end: u = (3 − x)/0.75).
        const u = Math.min(1, Math.max(0, f.runout === 'lo' ? (3 - p[0]!) / 0.75 : (p[0]! - 27) / 0.75));
        const dgdx = (Math.PI / 2) * Math.sin(Math.PI * u) / 0.75 * (f.runout === 'lo' ? 1 : -1);   // d(0.25·g)/dx / 0.25
        expect(N[0] / N[1]).toBeCloseTo(0.25 * dgdx, 9);
      }
    }
    // At the station the normal is the chamfer's (0, 1, 1)/√2 up to sign.
    const at3 = faces.find((f) => f.verts.some((p) => Math.abs(p[0] - 3) < 1e-9))!;
    const e = profileEdgeOf(at3)!;
    const N = rn.lineNormals(at3.runout!, at3.verts, e.a, e.b)!(at3.verts.find((p) => Math.abs(p[0] - 3) < 1e-9)!);
    expect(Math.abs(N[0])).toBeLessThan(1e-12);
  });
});

describe("lamb's tongue: identity, faults, normalising, loading (T1, T5, T6, T7)", () => {
  const dims = { length: L, width: W, thickness: T };
  it('a tongue is its own cut: profile and view values split from the ramp and the router', () => {
    const t = profile(dims, spec()), r = profile(dims, spec({ stop: 'ramp' })), p = profile(dims, spec({ stop: null }));
    expect(sameProfile(t, r)).toBe(false);
    expect(sameProfile(t, p)).toBe(false);
    expect(profileValues(t)).toBe(`${profileValues(p)}|runout:tongue`);
    const vt = stopped(spec()).c, vp = stopped(spec({ stop: null })).c;
    expect(curveValues(vt)).toBe(`${curveValues(vp)},ramp:0.75,tongue`);
  });
  it('a mirror keeps the tongue; keptRunout keeps it only on a chamfer with a station end', () => {
    for (const d of ['length', 'width', 'thickness'] as const) expect(mirrorProfile(profile(dims, spec()), d).runout).toBe('tongue');
    const t = profile(dims, spec());
    expect(keptRunout(t)).toBe(t);
    expect('runout' in keptRunout({ ...t, kind: 'roundover', fillet: 0 })).toBe(false);
    expect('runout' in keptRunout(profile(dims, spec({ lo: null, hi: null })))).toBe(false);
    expect('runout' in keptRunout({ ...t, run: { loop: true } })).toBe(false);
  });
  it('clean on a straight side; tongue-swept on an edge it follows, which never forces a fallback', () => {
    const { b } = stopped(spec());
    expect(profileFaults(b, b.profiles[0]!)).toEqual([]);
    const p = profile({ length: 30, width: 5, thickness: 0.75 }, spec({ across: 'width', from: 'min', lo: 5, hi: 5 }));
    const a: Board = { ...apronArch, profiles: [p] };
    expect(isSwept(a, p)).toBe(true);
    const kinds = profileFaults(a, p).map((f) => f.kind);
    expect(kinds).toContain('tongue-swept');
    expect(kinds).not.toContain('ramp-swept');
    expect(stopFallsBack(a, p)).toBe(false);
    expect(geometryBoard(a).curves.some((c) => (c as ViewCurve).span?.tongue)).toBe(false);
  });
  const load = (profiles: object[], version = CURRENT_VERSION): Board => {
    const raw = { ...createDocument('T'), version, boards: [{ ...createBoard({ id: 'b1', name: 'Leg', length: L, width: W, thickness: T }), profiles }] };
    return migrateDocument(JSON.parse(JSON.stringify(raw))).boards[0] as Board;
  };
  it('schema 80; the loader keeps a tongue, drops a malformed one, and REFUSES an unknown stop string', () => {
    expect(CURRENT_VERSION).toBe(80);
    const t = profile(dims, spec());
    expect(load([t]).profiles[0]).toEqual(t);
    expect(load([t], 79).profiles[0]).toEqual(t);   // the 79→80 step changes nothing
    expect(load([{ ...t, kind: 'roundover', fillet: 0 }]).profiles).toHaveLength(0);
    expect(load([profile(dims, spec({ lo: null, hi: null }))]).profiles).toHaveLength(0);
    expect(load([{ ...t, run: { loop: true } }]).profiles).toHaveLength(0);
    expect(load([{ ...t, runout: null }]).profiles).toHaveLength(0);
    expect(() => load([{ ...t, runout: 'gouge' }])).toThrow(/can't build \(stops "gouge"\)/);
    // Refused even where the profile would otherwise drop (decided first, as an unknown kind).
    expect(() => load([{ ...t, size: -1, runout: 'gouge' }])).toThrow(/stops "gouge"/);
  });
  it('a v81 file is refused by the version gate', () => {
    expect(() => load([], 81)).toThrow();
  });
  it("T8: the words: the stop words and the Plans key say lamb's tongue", () => {
    const { b } = stopped(spec());
    expect(stopWords(b, b.profiles[0]!, IMPERIAL)).toBe(", from 3\" to 27\" (stopped, lamb's tongue)");
    expect(stopWords(stopped(spec({ stop: 'ramp' })).b, profile(dims, spec({ stop: 'ramp' })), IMPERIAL)).toBe(', from 3" to 27" (stopped, ramped)');
    const text = JSON.stringify(partFeatures(b, IMPERIAL));
    expect(text).toContain("Chamfer 1/4\\\", stopped, lamb's tongue");
    expect(text).not.toContain('ramped');
  });
});
