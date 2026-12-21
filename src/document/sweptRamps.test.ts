import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { cornerCurve } from './curves';
import { boardBodies, type Body } from './bodies';
import { canonicalRun, geometryBoard, profileFaults, stopFallsBack } from './profiles';
import { isSwept, profilePath } from './profilePath';
import { sweptAirTester, sweptWasteMeetsBox } from './sweep';
import { sweptLine } from './curveText';
import { partFeatures } from './featureKeys';
import { stopRampPieces, runoutPieces } from './runout';
import { apronArch } from './sweepFixtures';
import { IMPERIAL } from '../units/length';
import type { V3 } from './angleCuts';
import type { ViewCurve } from './curves';
import type { Board, ProfileCut } from './types';

/**
 * Ramp and lamb's tongue stops on swept runs (fu 1134 (b), swept ramps spec S1–S8). Every expectation is written from the
 * DEFINITION in each stop's literal frame (at, F away from the run, N in from the edge; t down from the top face): past the
 * stop by x in [0, L] a point is waste iff s, t >= 0 and s/S + t/D <= g(x/L), g = 1 − u for a ramp, (1 + cos πu)/2 for a
 * tongue; L = 2 (ramp) or 3 (tongue) × the larger leg. Before the stop, the band: s/S + t/D <= 1.
 */
const T = 0.75;
type Stop = { at: [number, number]; F: [number, number]; N: [number, number] };
const chamfer = (run: ProfileCut['run'], runout: 'ramp' | 'tongue' | undefined, size = 0.25, depth?: number): ProfileCut =>
  ({ id: 'p', face: 'max', kind: 'chamfer', size, ...(depth !== undefined ? { depth } : {}), facing: 'face', run, ...(runout ? { runout } : {}) });

/** A 30 × 10 top, a chamfer on its top face from the length-max side at width 4 round the corner to the width-max side at
 *  length 10: two stops, both on straight sides. */
const TOP = { length: 30, width: 10, thickness: T };
const topRun = canonicalRun(TOP, 'max', { start: { side: { across: 'length', from: 'max' }, from: 'min', at: 4 }, end: { side: { across: 'width', from: 'max' }, from: 'min', at: 10 } });
const top = (runout?: 'ramp' | 'tongue', size = 0.25, depth?: number): Board => createBoard({ id: 'b1', name: 'Top', ...TOP, profiles: [chamfer(topRun, runout, size, depth)] });
const TOP_STOPS: Stop[] = [{ at: [30, 4], F: [0, -1], N: [-1, 0] }, { at: [10, 10], F: [-1, 0], N: [0, -1] }];
/** sweepFixtures' arched apron (30 × 5, an arch cut from length 3 to 27 on its width-min side), a chamfer on that side
 *  from length 1 to 29: it follows the arch, and both stops sit on the straight bits outside it. */
const archRun = canonicalRun({ length: 30, width: 5, thickness: T }, 'max', { start: { side: { across: 'width', from: 'min' }, from: 'min', at: 1 }, end: { side: { across: 'width', from: 'min' }, from: 'max', at: 1 } });
const arch = (runout?: 'ramp' | 'tongue'): Board => ({ ...apronArch, profiles: [chamfer(archRun, runout)] });
const ARCH_STOPS: Stop[] = [{ at: [1, 0], F: [-1, 0], N: [0, 1] }, { at: [29, 0], F: [1, 0], N: [0, 1] }];

/** The definition near one stop: [waste?, margin]. Only points within 2" of the stop along F and 1" in are asked. */
function definition(stop: Stop, p: V3, kind: 'ramp' | 'tongue' | 'routed', S = 0.25, D = S): [boolean, number] {
  const dx = p[0] - stop.at[0], dy = p[1] - stop.at[1];
  const x = stop.F[0] * dx + stop.F[1] * dy, s = stop.N[0] * dx + stop.N[1] * dy, t = T - p[2];
  const L = (kind === 'tongue' ? 3 : 2) * Math.max(S, D);
  let k: number;
  if (x <= 0) k = 1;
  else if (x >= L) return [false, Math.abs(x - L)];
  else k = kind === 'tongue' ? (1 + Math.cos((Math.PI * x) / L)) / 2 : 1 - x / L;
  const g = Math.min(s, t, k - s / S - t / D);
  return [g >= 0, Math.min(Math.abs(g), Math.abs(x), Math.abs(x - L))];
}
const sideOf = (f: { n: V3; verts: V3[] }, p: readonly number[]) => {
  const q = f.verts[0]!;
  return f.n[0] * (p[0]! - q[0]) + f.n[1] * (p[1]! - q[1]) + f.n[2] * (p[2]! - q[2]);
};
const isWood = (bodies: readonly Body[], p: V3) => bodies.some((x) => x.faces.every((f) => sideOf(f, p) <= 0));
const G = 1.2207440846057596;
const R3 = [1 / G, 1 / (G * G), 1 / (G * G * G)];
const r3 = (i: number): V3 => [(0.5 + R3[0]! * i) % 1, (0.5 + R3[1]! * i) % 1, (0.5 + R3[2]! * i) % 1];
/** Points about a stop: x from −0.3 past L + 0.2, s from −0.05 to 0.45, t 0 to 0.4 (on the stock). */
function samples(stop: Stop, n: number, L: number): V3[] {
  return Array.from({ length: n }, (_, i) => {
    const [a, b, c] = r3(i + 1);
    const x = -0.3 + a * (L + 0.5), s = -0.05 + b * 0.5, t = c * 0.4;
    return [stop.at[0] + x * stop.F[0] + s * stop.N[0], stop.at[1] + x * stop.F[1] + s * stop.N[1], T - t] as V3;
  });
}
const inStock = (b: Board, p: V3) => p[0] > 1e-9 && p[0] < b.length - 1e-9 && p[1] > 1e-9 && p[1] < b.width - 1e-9;

describe('S1: where a ramp stands', () => {
  it('the fixtures are what they claim: swept, both stops on straight chords, no fault', () => {
    for (const [b, stops] of [[top('ramp'), TOP_STOPS], [arch('ramp'), ARCH_STOPS]] as const) {
      const p = b.profiles[0]!;
      expect(isSwept(b, p)).toBe(true);
      for (const path of [profilePath(b, p), profilePath(b, p, { build: true })]) {
        expect(path!.ends!.map((e) => (e.kind === 'stop' ? { at: e.at, F: e.tangent, N: e.normal, onArc: e.onArc } : e.kind)))
          .toEqual(stops.map((s) => ({ ...s, onArc: undefined })));
      }
      expect(profileFaults(b, p)).toEqual([]);
      expect(profileFaults(b, { ...p, runout: 'tongue' })).toEqual([]);
      expect(geometryBoard(b).profiles).toHaveLength(1);   // built swept, not fallen back
    }
  });
  it('a stop on the arch keeps the fault (ramp and tongue), marked onArc', () => {
    const run = canonicalRun({ length: 30, width: 5, thickness: T }, 'max', { start: { side: { across: 'width', from: 'min' }, from: 'min', at: 5 }, end: { side: { across: 'width', from: 'min' }, from: 'max', at: 1 } });
    const b: Board = { ...apronArch, profiles: [chamfer(run, 'ramp')] };
    const ends = profilePath(b, b.profiles[0]!)!.ends!;
    expect(ends.map((e) => e.kind === 'stop' && e.onArc === true)).toEqual([true, false]);
    expect(profileFaults(b, b.profiles[0]!).map((f) => f.kind)).toContain('ramp-swept');
    expect(profileFaults(b, { ...b.profiles[0]!, runout: 'tongue' }).map((f) => f.kind)).toContain('tongue-swept');
    expect(profileFaults(b, { ...b.profiles[0]!, runout: undefined }).map((f) => f.kind)).not.toContain('ramp-swept');
  });
});

describe('S1: the built path is judged too', () => {
  it('a stop 0.01" short of the arch: straight where it is typed, moved onto the arch by the build\'s end-chord zone (Q13): the fault', () => {
    const run = canonicalRun({ length: 30, width: 5, thickness: T }, 'max', { start: { side: { across: 'width', from: 'min' }, from: 'min', at: 2.99 }, end: { side: { across: 'width', from: 'min' }, from: 'max', at: 1 } });
    const b: Board = { ...apronArch, profiles: [chamfer(run, 'ramp')] };
    const p = b.profiles[0]!;
    const onArc = (path: ReturnType<typeof profilePath>) => path!.ends!.map((e) => e.kind === 'stop' && e.onArc === true);
    expect(onArc(profilePath(b, p))).toEqual([false, false]);
    expect(onArc(profilePath(b, p, { build: true }))).toEqual([true, false]);
    expect(profileFaults(b, p).map((f) => f.kind)).toContain('ramp-swept');
  });
});

describe('S6: a fallen-back stop', () => {
  // A 36 × 20 top with a 0.4" notch in its width-min side at 14" (tighter than a 3/8" chamfer's bearing): a stopped chamfer
  // along that side is swept-shaped, too tight as swept, and falls back to its straight build (Q10).
  const notch = { id: 'n', through: 'thickness' as const, uFrom: 'min' as const, vFrom: 'min' as const, start: [14, 0] as [number, number],
    segments: [{ type: 'arc' as const, to: [14.4, 0] as [number, number], side: 'left' as const, rise: 0.2 }, { type: 'line' as const, to: [14, 0] as [number, number] }] };
  const notched = (lo: number, hi: number, runout: 'ramp' | 'tongue') => {
    const p: ProfileCut = { id: 's', face: 'max', kind: 'chamfer', size: 0.375, facing: 'face', runout,
      run: { start: { side: { across: 'width', from: 'min' }, from: 'min', at: lo }, end: { side: { across: 'width', from: 'min' }, from: 'min', at: hi } } };
    return { b: createBoard({ id: 't', name: 'T', length: 36, width: 20, thickness: T, curves: [notch], profiles: [p] }), p };
  };
  const span = (b: Board) => (geometryBoard(b).curves.find((c) => c.id === 's') as ViewCurve).span;
  it('both stops on straight chords: no ramp fault, and the straight build carries the ramp (the row says what is built)', () => {
    for (const [kind, L] of [['ramp', 0.75], ['tongue', 1.125]] as const) {
      const { b, p } = notched(5, 25, kind);
      expect(stopFallsBack(b, p)).toBe(true);
      expect(profileFaults(b, p).map((f) => f.kind)).toEqual(['too-tight']);
      expect(span(b)).toEqual({ lo: 5, hi: 25, stopLo: true, stopHi: true, ramp: L, ...(kind === 'tongue' ? { tongue: true } : {}) });
    }
  });
  it('a stop on the notch\'s arc: the fault, and the router\'s run-out (fu 893 D3)', () => {
    const { b, p } = notched(5, 14.2, 'ramp');
    expect(stopFallsBack(b, p)).toBe(true);
    expect(profileFaults(b, p).map((f) => f.kind)).toEqual(['too-tight', 'ramp-swept']);
    expect(span(b)).toEqual({ lo: 5, hi: 14.2, stopLo: true, stopHi: true });
  });
});

describe('S3, S4: the bodies and the probes against the definition', () => {
  for (const [name, make, stops] of [['the two-side top', top, TOP_STOPS], ['the arched apron', arch, ARCH_STOPS]] as const) {
    for (const kind of ['ramp', 'tongue'] as const) {
      it(`${name}, ${kind}`, () => {
        const b = make(kind);
        const bodies = boardBodies(b);
        const view = geometryBoard(b);
        const air = sweptAirTester(view, view.profiles[0]!);
        const L = kind === 'tongue' ? 0.75 : 0.5;
        // The tongue's slabs are chords of the true surface (within its sagitta); the ramp's planes are exact.
        const tol = kind === 'tongue' ? 0.01 : 1e-6;
        let asked = 0;
        for (const stop of stops) for (const p of samples(stop, 700, L)) {
          if (!inStock(b, p)) continue;
          const [waste, margin] = definition(stop, p, kind);
          if (margin < tol) continue;
          asked += 1;
          expect(isWood(bodies, p), `bodies at ${p}`).toBe(!waste);
          expect(air(p), `air at ${p}`).toBe(waste);
        }
        expect(asked).toBeGreaterThan(800);
      });
    }
  }
  it('past a ramped stop the band\'s rounded cap is wood; the router\'s cutter takes it', () => {
    // 0.1 past the top's first stop, 0.2 in, 0.01 down: the ramp's k = 0.8 holds s + t <= 0.2 (0.21: wood); the cap (0.224
    // from the stop's point, inside the 1/4" reach) and the router (0.211 from its cutter) both call it waste.
    const p: V3 = [29.8, 3.9, T - 0.01];
    const ramped = geometryBoard(top('ramp')), routed = geometryBoard(top());
    expect(sweptAirTester(ramped, ramped.profiles[0]!)(p)).toBe(false);
    expect(isWood(boardBodies(top('ramp')), p)).toBe(true);
    expect(sweptAirTester(routed, routed.profiles[0]!)(p)).toBe(true);
  });
  it('the footprint test reaches a ramp\'s length past the stop (L 3/4" with a 3/8" leg, past BEARING + reach 1/2")', () => {
    // Conservative: within the reach (1/4") of the stop's line run out by max(1/2", L). A box 0.85–0.9 past the stop is
    // 0.1 from the ramp's line (to 0.75) and 0.35 from the router's (to 0.5).
    const view = geometryBoard(top('ramp', 0.25, 0.375));
    const box = (x0: number) => ({ length: [29.9, 29.99] as [number, number], width: [4 - x0 - 0.05, 4 - x0] as [number, number], thickness: [0.7, 0.75] as [number, number] });
    expect(sweptWasteMeetsBox(view, view.profiles[0]!, box(0.85))).toBe(true);
    const routedView = geometryBoard(top(undefined, 0.25, 0.375));
    expect(sweptWasteMeetsBox(routedView, routedView.profiles[0]!, box(0.85))).toBe(false);
  });
});

describe('S3: the frame form equals a2\'s on a straight side', () => {
  it('a one-side ramp at length 3 on the width-max side: the same planes as rampPieces to 1e-12', () => {
    const run = canonicalRun(TOP, 'max', { start: { side: { across: 'width', from: 'max' }, from: 'min', at: 3 }, end: { side: { across: 'width', from: 'max' }, from: 'max', at: 3 } });
    for (const kind of ['ramp', 'tongue'] as const) {
      const b = createBoard({ id: 'b1', name: 'Top', ...TOP, profiles: [chamfer(run, kind)] });
      const c = geometryBoard(b).curves.at(-1) as ViewCurve;
      const a2 = runoutPieces(b, c).filter((x) => x.runout === 'lo');
      const L = kind === 'tongue' ? 0.75 : 0.5;
      const mine = stopRampPieces(b, c, { at: [3, 10], F: [-1, 0], N: [0, -1], end: 'lo' }, { length: L, tongue: kind === 'tongue' });
      expect(mine.length).toBe(a2.length);
      mine.forEach((m, i) => {
        expect(m.edge).toEqual(a2[i]!.edge);
        m.planes.forEach((pl, j) => {
          pl.n.forEach((v, k) => expect(v).toBeCloseTo(a2[i]!.planes[j]!.n[k]!, 12));
          expect(pl.d).toBeCloseTo(a2[i]!.planes[j]!.d, 12);
        });
      });
    }
  });
});

describe('S4: a run with one through end and one ramped stop (endStops by position, not by station)', () => {
  // The arched apron, its arched side from the length-min end THROUGH to a Stop at 29": one stop, at the path's END. The
  // through end's band is the routed one's; the stop's ramp is the definition.
  const run = canonicalRun({ length: 30, width: 5, thickness: T }, 'max', { start: { side: { across: 'width', from: 'min' }, through: 'min' }, end: { side: { across: 'width', from: 'min' }, from: 'max', at: 1 } });
  const make = (runout?: 'ramp' | 'tongue'): Board => ({ ...apronArch, profiles: [chamfer(run, runout)] });
  it('the fixture: swept, ends [through, stop], no fault', () => {
    const b = make('ramp');
    expect(isSwept(b, b.profiles[0]!)).toBe(true);
    expect(profilePath(b, b.profiles[0]!, { build: true })!.ends!.map((e) => e.kind)).toEqual(['through', 'stop']);
    expect(profileFaults(b, b.profiles[0]!)).toEqual([]);
  });
  for (const kind of ['ramp', 'tongue'] as const) {
    it(`${kind}: the stop is the definition, the through end is the routed run's`, () => {
      const b = make(kind), routed = make();
      const view = geometryBoard(b), rv = geometryBoard(routed);
      const air = sweptAirTester(view, view.profiles[0]!), rair = sweptAirTester(rv, rv.profiles[0]!);
      const bodies = boardBodies(b), rbodies = boardBodies(routed);
      const L = kind === 'tongue' ? 0.75 : 0.5, tol = kind === 'tongue' ? 0.01 : 1e-6;
      let asked = 0;
      for (const p of samples(ARCH_STOPS[1]!, 700, L)) {
        if (!inStock(b, p)) continue;
        const [waste, margin] = definition(ARCH_STOPS[1]!, p, kind);
        if (margin < tol) continue;
        asked += 1;
        expect(isWood(bodies, p), `bodies at ${p}`).toBe(!waste);
        expect(air(p), `air at ${p}`).toBe(waste);
      }
      expect(asked).toBeGreaterThan(400);
      for (let i = 0; i < 400; i += 1) {
        const [a, c, d] = r3(i + 1);
        const p: V3 = [0.001 + a * 1.5, 0.001 + c * 0.5, T - d * 0.4];
        expect(air(p), `through-end air at ${p}`).toBe(rair(p));
        expect(isWood(bodies, p), `through-end bodies at ${p}`).toBe(isWood(rbodies, p));
      }
    });
  }
});

describe('S2, S4: a B1 station beside a ramped stop keeps the router\'s run-out', () => {
  // A 36 × 20 top with 2" corners: a chamfer from the width-min side's through end, rounding the corner arc (a B1 station),
  // to a Stop at 30". Near the station the ramped run's air and bodies are the routed run's, point for point.
  // `SweptWaste.endStops` at a NON-stop end cannot be observed (measured 2026-12-21: a through end's cap lies off the part,
  // a B1 station's inside its cutter's air), so a mutant setting it true there survives; it is positional by construction.
  const corners = (['min', 'max'] as const).flatMap((u) => (['min', 'max'] as const).map((v) => ({ id: `c${u}${v}`, ...cornerCurve({ through: 'thickness', uFrom: u, vFrom: v, radius: 2 }) })));
  const mk = (runout?: 'ramp' | 'tongue'): Board => createBoard({ id: 't', name: 'T', length: 36, width: 20, thickness: T, curves: corners,
    profiles: [chamfer({ start: { side: { across: 'width', from: 'min' }, through: 'min' }, end: { side: { across: 'width', from: 'min' }, from: 'min', at: 30 } }, runout)] });
  it('ends [station, stop], no fault; near the station ramp = tongue = routed', () => {
    const r = mk(), rv = geometryBoard(r), rair = sweptAirTester(rv, rv.profiles[0]!), rb = boardBodies(r);
    for (const k of ['ramp', 'tongue'] as const) {
      const b = mk(k);
      expect(profilePath(b, b.profiles[0]!, { build: true })!.ends!.map((e) => e.kind)).toEqual(['station', 'stop']);
      expect(profileFaults(b, b.profiles[0]!)).toEqual([]);
      const v = geometryBoard(b), air = sweptAirTester(v, v.profiles[0]!), bb = boardBodies(b);
      for (let i = 0; i < 600; i += 1) {
        const [a, c, d] = r3(i + 1);
        const p: V3 = [a * 4, c * 4, T - d * 0.4];
        expect(air(p), `air at ${p}`).toBe(rair(p));
        expect(isWood(bb, p), `bodies at ${p}`).toBe(isWood(rb, p));
      }
    }
  });
});

describe('S7: the words', () => {
  it('a two-side run\'s bench line and a swept key say how it stops', () => {
    const line = (b: Board) => { const v = geometryBoard(b); return sweptLine(v, v.profiles[0]!, IMPERIAL); };
    expect(line(top('ramp'))).toMatch(/\(stopped, ramped\)$/);
    expect(line(top('tongue'))).toMatch(/\(stopped, lamb's tongue\)$/);
    expect(line(top())).toMatch(/\(stopped\)$/);
    const key = (b: Board) => JSON.stringify(partFeatures(b, IMPERIAL));
    expect(key(arch('ramp'))).toContain('Chamfer 1/4\\", stopped, ramped');
    expect(key(arch('tongue'))).toContain("Chamfer 1/4\\\", stopped, lamb's tongue");
    expect(key(arch())).not.toMatch(/ramped|tongue/);
  });
});
