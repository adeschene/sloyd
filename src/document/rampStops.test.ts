import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import { boardBodies, boardEdges, bodyVolume, type Body } from './bodies';
import { type ViewCurve, curveValues } from './curves';
import { canonicalRun, geometryBoard, keptRunout, mirrorProfile, profileFaults, profileValues, sameProfile, stopFallsBack } from './profiles';
import { profileAirTester, profileWasteContains, runoutReach } from './runout';
import { DIMENSION_ORDER } from './geometry';
import { apronArch } from './sweepFixtures';
import { profilesFor, sameWorldProfile, worldProfiles } from './profileWorld';
import { partFeatures } from './featureKeys';
import { IMPERIAL } from '../units/length';
import { isSwept } from './profilePath';
import type { V3 } from './angleCuts';
import type { Board, CutFrom, ProfileCut, ProfileEnd } from './types';

/**
 * Ramp stops (fu 893, ramp stops spec D1–D7). Every expectation is written from the DEFINITION in this file's own frame,
 * read off the stored side and face (never `sectionFrame`): beyond a stop by x in [0, L], a point is waste iff (s, t) / (1 − x/L)
 * lies in the chamfer's triangle s/S + t/D <= 1 (s, t >= 0); L = 2 × the larger leg.
 */
const L = 30, W = 10, T = 0.75;
interface Spec { size: number; depth?: number; across?: 'length' | 'width'; from?: CutFrom; face?: CutFrom; lo: number | null; hi: number | null; ramp?: boolean }
const spec = (over: Partial<Spec> = {}): Spec => ({ size: 0.25, lo: 3, hi: 3, ramp: true, ...over });
function profile(dims: Pick<Board, 'length' | 'width' | 'thickness'>, s: Spec, id = 'p'): ProfileCut {
  const side = { across: s.across ?? 'width', from: s.from ?? 'max' };
  const start: ProfileEnd = s.lo === null ? { side, through: 'min' } : { side, from: 'min', at: s.lo };
  const end: ProfileEnd = s.hi === null ? { side: { ...side }, through: 'max' } : { side: { ...side }, from: 'max', at: s.hi };
  const face = s.face ?? 'max';
  return { id, face, kind: 'chamfer', size: s.size, ...(s.depth !== undefined ? { depth: s.depth } : {}), facing: 'face',
    run: canonicalRun(dims, face, { start, end }), ...(s.ramp ? { runout: 'ramp' as const } : {}) };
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
/** The definition: [waste?, a margin from the boundary]. */
function definition(b: Board, s: Spec, p: V3): [boolean, number] {
  const f = frameOf(b, s);
  const S = s.size, D = s.depth ?? s.size, R = 2 * Math.max(S, D);
  const [run, sIn, t] = f.back(p);
  let k: number;
  if (run >= f.lo && run <= f.hi) k = 1;
  else if (run < f.lo && f.stopLo) k = 1 - (f.lo - run) / R;
  else if (run > f.hi && f.stopHi) k = 1 - (run - f.hi) / R;
  else return [false, Infinity];
  if (k <= 0) return [false, Infinity];
  const g = Math.min(sIn, t, k - sIn / S - t / D);
  return [g >= 0, Math.abs(g)];
}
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

describe('ramp stops: the oracle by literal points (D2)', () => {
  const { b, c } = stopped(spec());
  it('L is twice the larger leg (the view span carries it)', () => {
    expect(c.span?.ramp).toBe(0.5);
    expect(stopped(spec({ depth: 0.375 })).c.span?.ramp).toBe(0.75);
    expect(stopped(spec({ size: 0.5, depth: 0.125 })).c.span?.ramp).toBe(1);
    expect(stopped(spec({ ramp: false })).c.span).not.toHaveProperty('ramp');
    // Only a chamfer's span ramps (D1), even for a hand-built roundover carrying the key past the loader and the store.
    const round = part([{ ...profile({ length: L, width: W, thickness: T }, spec()), kind: 'roundover', fillet: 0 }]);
    expect((geometryBoard(round).curves.at(-1) as ViewCurve).span).not.toHaveProperty('ramp');
  });
  it('past the stop the section shrinks to the arris over 1/2"', () => {
    // Top face (z = 0.75), width max side (y = 10), stops at x = 3 and 27.
    expect(profileWasteContains(b, c, [2.9, 9.95, 0.65])).toBe(true);     // 0.1 past: k 0.8, (0.0625, 0.125)
    expect(profileWasteContains(b, c, [2.9, 9.85, 0.69])).toBe(false);    // (0.1875, 0.075) sums past 1/4
    expect(profileWasteContains(b, c, [2.6, 9.96, 0.75])).toBe(true);     // 0.4 past: k 0.2, (0.2, 0)
    expect(profileWasteContains(b, c, [2.6, 9.94, 0.75])).toBe(false);    // (0.3, 0)
    expect(profileWasteContains(b, c, [27.4, 9.96, 0.75])).toBe(true);    // the other stop, mirrored
    expect(profileWasteContains(b, c, [2.5, 10, 0.75])).toBe(true);       // the arris at L, closed
    expect(profileWasteContains(b, c, [2.45, 10, 0.75])).toBe(false);     // past L, even at the arris
    // The router's run-out reaches 0.433" at the arris; the ramp reaches 0.5".
    expect(profileWasteContains(b, c, [2.53, 10, 0.75])).toBe(true);
    const routed = stopped(spec({ ramp: false }));
    expect(profileWasteContains(routed.b, routed.c, [2.53, 10, 0.75])).toBe(false);
  });
  it('the reach is L (holes and feature regions read it), and the air is the waste (a chamfer has no arc)', () => {
    expect(runoutReach(b, c)).toBe(0.5);
    // Unequal legs tell the ramp (2 × 3/8") from the router (1/4" bearing + 1/4" reach) apart.
    const u = stopped(spec({ depth: 0.375 }));
    expect(runoutReach(u.b, u.c)).toBe(0.75);
    const air = profileAirTester(b, c);
    for (let i = 0; i < 500; i += 1) {
      const [a, d, e] = r3(i + 1);
      const p: V3 = [2.4 + a * 0.7, 10 - d * 0.3, 0.75 - e * 0.3];
      expect(air(p)).toBe(profileWasteContains(b, c, p));
    }
  });
});

describe('ramp stops in every frame: the oracle and the bodies (D2, D4)', () => {
  const legs: Partial<Spec>[] = [{}, { depth: 0.375 }, { size: 0.375, depth: 0.125 }, { lo: null }, { hi: null }];
  for (const pl of PLACEMENTS) for (const k of legs) {
    it(`${JSON.stringify(k)} on ${pl.across} ${pl.from}, face ${pl.face}`, () => {
      const s = spec({ ...k, ...pl });
      const { b, c } = stopped(s);
      const f = frameOf(b, s);
      const bodies = boardBodies(b);
      const R = 2 * Math.max(s.size, s.depth ?? s.size);
      const boxes = [...(f.stopLo ? [[f.lo - R - 0.1, f.lo + 0.1]] : []), ...(f.stopHi ? [[f.hi - 0.1, f.hi + R + 0.1]] : [])];
      expect(boxes.length).toBeGreaterThan(0);
      for (const [r0, r1] of boxes) for (let i = 0; i < 400; i += 1) {
        const [a, d, e] = r3(i + 1);
        const p = f.at(r0! + a * (r1! - r0!), d * 0.5, e * 0.5);
        const [w, margin] = definition(b, s, p);
        if (margin < 1e-6) continue;
        expect(profileWasteContains(b, c, p), `oracle ${p.join(', ')}`).toBe(w);
        const at = woodAt(bodies, p);
        if (at !== 'boundary') expect(at, `bodies ${p.join(', ')}`).toBe(w ? 'air' : 'wood');
      }
    });
  }
  it('removes exactly the band prism and one tetrahedron per stop', () => {
    const s = spec({ depth: 0.375 });
    const { b } = stopped(s);
    const plain = volume(boardBodies(part([])));
    const tri = (0.25 * 0.375) / 2;
    const band = tri * (L - 6);
    const tet = (tri * 0.75) / 3;
    expect(plain - volume(boardBodies(b))).toBeCloseTo(band + 2 * tet, 9);
  });
  it('bodies stay convex pieces and differ from the routed build', () => {
    const ramp = boardBodies(stopped(spec()).b);
    const routed = boardBodies(stopped(spec({ ramp: false })).b);
    expect(volume(ramp)).not.toBeCloseTo(volume(routed), 6);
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
describe('ramp stops draw their three lines (inv 16)', () => {
  it('the crease at the stop and the two lines to the arris', () => {
    const { b } = stopped(spec());
    // The lo stop at x = 3: the chamfer face's top line ends at (3, 9.75, 0.75), its side line at (3, 10, 0.5); arris at 2.5.
    expect(drawn(b, [3, 9.75, 0.75], [3, 10, 0.5])).toBe(true);
    expect(drawn(b, [3, 9.75, 0.75], [2.5, 10, 0.75])).toBe(true);
    expect(drawn(b, [3, 10, 0.5], [2.5, 10, 0.75])).toBe(true);
    // The routed build has no straight line to the arris.
    expect(drawn(stopped(spec({ ramp: false })).b, [3, 9.75, 0.75], [2.5, 10, 0.75])).toBe(false);
  });
});

describe('ramp stops: identity, faults, normalising, loading (D3, D5, D6, D7)', () => {
  const dims = { length: L, width: W, thickness: T };
  it('a ramp is its own cut: profile and view values split; a profile without one keeps its bytes', () => {
    const r = profile(dims, spec()), p = profile(dims, spec({ ramp: false }));
    expect(sameProfile(r, p)).toBe(false);
    expect(profileValues(p).split('|')).toHaveLength(7);   // the seven fields as before: no runout slot
    expect(profileValues(r)).toBe(`${profileValues(p)}|runout:ramp`);
    const vr = stopped(spec()).c, vp = stopped(spec({ ramp: false })).c;
    expect(curveValues(vr)).toBe(`${curveValues(vp)},ramp:0.5`);
  });
  it('a mirror keeps the ramp', () => {
    for (const d of ['length', 'width', 'thickness'] as const) expect(mirrorProfile(profile(dims, spec()), d).runout).toBe('ramp');
  });
  it('keptRunout: a ramp kept only on a chamfer with a station end; an undefined key dropped', () => {
    const r = profile(dims, spec());
    const kept = (p: Omit<ProfileCut, 'id'>) => 'runout' in keptRunout(p);
    expect(keptRunout(r)).toBe(r);
    expect(kept({ ...r, kind: 'roundover', fillet: 0 })).toBe(false);
    expect(kept({ ...r, runout: 'cone' as 'ramp' })).toBe(false);
    expect(kept(profile(dims, spec({ lo: null, hi: null })))).toBe(false);
    expect(kept({ ...r, run: { loop: true } })).toBe(false);
    expect(kept(profile(dims, spec({ lo: null })))).toBe(true);
    expect(kept({ ...r, runout: undefined })).toBe(false);
    const plain = profile(dims, spec({ ramp: false }));
    expect(keptRunout(plain)).toBe(plain);
  });
  it('a ramp on a straight side is clean; on an edge it follows, it is ramp-swept', () => {
    const { b } = stopped(spec());
    expect(profileFaults(b, b.profiles[0]!)).toEqual([]);
    // An arched apron (sweepFixtures): a stopped chamfer on its arched width-min side follows the arch.
    const onArch = (ramp: boolean) => {
      const p = profile({ length: 30, width: 5, thickness: 0.75 }, spec({ across: 'width', from: 'min', lo: 5, hi: 5, ramp }));
      const a: Board = { ...apronArch, profiles: [p] };
      expect(isSwept(a, p)).toBe(true);
      return profileFaults(a, p).map((f) => f.kind);
    };
    expect(onArch(true)).toContain('ramp-swept');
    expect(onArch(false)).not.toContain('ramp-swept');
  });
  it('D3: a ramp on an arch the bit follows stays swept (the router\'s run-out): the fault never forces a fallback', () => {
    const p = profile({ length: 30, width: 5, thickness: 0.75 }, spec({ across: 'width', from: 'min', lo: 5, hi: 5 }));
    const a: Board = { ...apronArch, profiles: [p] };
    expect(stopFallsBack(a, p)).toBe(false);
    const v = geometryBoard(a);
    expect(v.profiles).toHaveLength(1);
    expect(v.curves.some((c) => (c as ViewCurve).span?.ramp !== undefined)).toBe(false);
  });
  const load = (profiles: object[], version = CURRENT_VERSION): Board => {
    const raw = { ...createDocument('T'), version, boards: [{ ...createBoard({ id: 'b1', name: 'Leg', length: L, width: W, thickness: T }), profiles }] };
    return migrateDocument(JSON.parse(JSON.stringify(raw))).boards[0] as Board;
  };
  it('schema 78; the loader keeps a ramp and drops a malformed one', () => {
    expect(CURRENT_VERSION).toBe(85);
    const r = profile(dims, spec());
    expect(load([r]).profiles[0]).toEqual(r);
    // Since schema 80 (lamb's tongue spec T7) an unknown stop STRING refuses the project; a non-string is malformed.
    expect(() => load([{ ...r, runout: 'cone' }])).toThrow(/can't build \(stops "cone"\)/);
    expect(load([{ ...r, runout: 5 }]).profiles).toHaveLength(0);
    expect(load([{ ...r, kind: 'roundover', fillet: 0 }]).profiles).toHaveLength(0);
    expect(load([profile(dims, spec({ lo: null, hi: null }))]).profiles).toHaveLength(0);
    expect(load([profile(dims, spec({ ramp: false }))]).profiles[0]).not.toHaveProperty('runout');
    expect(load([{ ...r, run: { loop: true } }]).profiles).toHaveLength(0);
  });
  it('D9: the design form has no ramp; an echoed ramp chamfer converts Routed but matches its original, which Refine keeps', () => {
    const { b } = stopped(spec());
    const ws = worldProfiles(b)!;
    expect(JSON.stringify(ws)).not.toMatch(/ramp|runout/);
    const r = profilesFor(b, ws);
    if ('fault' in r) throw new Error(r.fault);
    expect(r.profiles[0]).not.toHaveProperty('runout');
    // restoreProfiles (generated.ts) swaps a converted entry for the first original with the same world form, kept as it was.
    expect(sameWorldProfile(b.profiles[0]!, r.profiles[0]!, b)).toBe(true);
  });
  it('D8: the Plans key says ramped, so a ramped and a routed chamfer never share a letter', () => {
    const text = (b: Board) => JSON.stringify(partFeatures(b, IMPERIAL));
    expect(text(stopped(spec()).b)).toContain('Chamfer 1/4\\", stopped, ramped');
    expect(text(stopped(spec({ ramp: false })).b)).not.toContain('ramped');
  });
});
