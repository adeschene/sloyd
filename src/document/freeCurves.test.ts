import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument, partGeometry } from './document';
import type { Board, CurveCut } from './types';
import {
  curveAs, curveFaults, curveKindChoice, curveOutline, defaultArch, defaultFree, freeCurve, freeFields, localSegments, mirrorCurveCut,
  twiceArea, type FreeFields, type P2,
} from './curves';
import { bodyVolume } from './bodies';
import { resizeEnd } from './resizeEnd';
import { worldCurves, curvesCarried } from './curveWorld';
import { curveChords } from './caps';
import { curveLine } from './curveText';
import { snapPointsFor } from './snapPoints';
import { IMPERIAL } from '../units/length';
import { fallbackCause, geometryBoard, profileFaults, runsStraight } from './profiles';
import { endToEnd, loop } from './sweepFixtures';
import { bandFaults } from './banding';
import { BUILT_IN_BAND } from './bandModel';
import { partFeatures } from './featureKeys';

const dims = { length: 30, width: 4, thickness: 0.75 };
const F: FreeFields = { through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 24,
  offsets: [{ at: 9, depth: 1 }, { at: 15, depth: 1.5 }, { at: 21, depth: 0.75 }] };
const part = (c: Omit<CurveCut, 'id'>, more: Partial<Board> = {}) => createBoard({ ...dims, ...more, curves: [{ ...c, id: 'c1' }] });
const splineChords = (b: Pick<Board, 'length' | 'width' | 'thickness'>, c: Omit<CurveCut, 'id'>) =>
  localSegments(b, c).filter((s) => s.kind === 'spline');

describe('free curves (fu 364): the stored form and its reader', () => {
  it('freeFields reads back exactly what freeCurve writes, along either in-face dimension', () => {
    expect(freeFields(freeCurve(F))).toEqual(F);
    const across: FreeFields = { ...F, along: 'width', side: 'max', from: 'max', start: 0.5, span: 3, offsets: [{ at: 2, depth: 1 }] };
    expect(freeFields(freeCurve(across))).toEqual(across);
  });
  it('freeFields refuses stations out of order, outside the span, or a depth of zero', () => {
    const at = (offsets: FreeFields['offsets']) => freeFields(freeCurve({ ...F, offsets }));
    expect(at([{ at: 15, depth: 1 }, { at: 9, depth: 1 }])).toBeNull();
    expect(at([{ at: 3, depth: 1 }])).toBeNull();
    expect(at([{ at: 27, depth: 1 }])).toBeNull();
    expect(at([{ at: 9, depth: 0 }])).toBeNull();
    expect(at([{ at: 9, depth: 1 }])).not.toBeNull();
  });
});

describe('free curves (fu 364): the batten (spec F1, F2)', () => {
  it('passes exactly through the start, every offset and the end, smooth at every chord join', () => {
    const chords = splineChords(dims, freeCurve(F));
    expect(chords.filter((s) => s.knot).map((s) => s.a)).toEqual([[3, 0], [9, 1], [15, 1.5], [21, 0.75]]);
    expect(chords[chords.length - 1]!.b).toEqual([27, 0]);
    const o = curveOutline(dims, freeCurve(F));
    const n = chords.length;
    // The outline: n spline chords then the line back; every interior join of the spline is smooth and on the curve.
    expect(o.pts.length).toBe(n + 1);
    expect(o.smooth.slice(1, n)).toEqual(Array(n - 1).fill(true));
    expect(o.arcEdge.slice(0, n)).toEqual(Array(n).fill(true));
    expect(o.arcEdge[n]).toBe(false);
  });
  it('a single offset in the middle gives a curve symmetric about it (chord length parametrisation, natural ends)', () => {
    const chords = splineChords(dims, freeCurve({ ...F, offsets: [{ at: 15, depth: 1.5 }] }));
    const n = chords.length;
    expect(n % 2).toBe(0);
    for (let k = 0; k < n; k += 1) {
      const a = chords[k]!, b = chords[n - 1 - k]!;
      expect(a.a[0] + b.b[0]).toBeCloseTo(30, 12);
      expect(a.a[1]).toBeCloseTo(b.b[1], 12);
    }
  });
  it('matches the natural spline worked by hand: (start, 0), (start + 6, a), (start + 12, 0) passes (start + 3, 11a/16)', () => {
    // Equal chords h, so x(t) is linear (its knots are evenly spaced: M = 0) and the parameter midpoint of span 1 is x = start + 3.
    // y: M0 = M2 = 0, 4h·M1 = 6(−a/h − a/h) ⇒ M1 = −3a/h²; at t = h/2, A = B = 1/2, D = (1/8 − 1/2)h²/6 = −h²/16, so
    // y = a/2 + D·M1 = a/2 + 3a/16 = 11a/16. a = 3/4 gives 8 chords a span (⌈√(75a)⌉ = ⌈7.5⌉), so that point is chord 4's start.
    const a = 0.75;
    const chords = splineChords(dims, freeCurve({ ...F, offsets: [{ at: 9, depth: a }], span: 12 }));
    expect(chords).toHaveLength(16);
    expect(chords[4]!.a[0]).toBeCloseTo(6, 12);
    expect(chords[4]!.a[1]).toBeCloseTo((11 * a) / 16, 12);
  });
  it('and with three interior knots (the elimination runs): y 0, a, 0, −a, 0 at equal chords puts span 2\'s midpoint at 11a/16', () => {
    // 4M1 + M2 = −12a/h², M1 + 4M2 + M3 = 0, M2 + 4M3 = 12a/h² ⇒ M2 = 0, M1 = −3a/h²: span 2 (from (s, a) to (2s, 0)) at
    // t = h/2 is a/2 + (−h²/16)(−3a/h²) = 11a/16, at x = 1.5s. 8 chords a span, as above, so it is chord 12's start.
    const a = 0.75, s = 3;
    const raw = { through: 'thickness', uFrom: 'min', vFrom: 'min', start: [3, 0],
      segments: [{ type: 'spline', to: [3 + 4 * s, 0], through: [[3 + s, a], [3 + 2 * s, 0], [3 + 3 * s, -a]] }, { type: 'line', to: [3, 0] }] } as Omit<CurveCut, 'id'>;
    const chords = splineChords(dims, raw);
    expect(chords).toHaveLength(32);
    expect(chords[12]!.a[0]).toBeCloseTo(3 + 1.5 * s, 12);
    expect(chords[12]!.a[1]).toBeCloseTo((11 * a) / 16, 12);
  });
  it('never more than SPLINE_CHORDS_MAX chords: thirteen tiny spans, each held to one, beside a long span with a sharp turn', () => {
    // Measured: before the budget left one chord a span, this built 97 (each tiny span floored to 0, then held to 1).
    const long = { length: 60, width: 6, thickness: 0.75 };
    const through = [...Array.from({ length: 13 }, (_, i) => [3 + 0.01 * (i + 1), 0.01 + 0.001 * i]), [58.9, 5.9]];
    const raw = { through: 'thickness', uFrom: 'min', vFrom: 'min', start: [3, 0],
      segments: [{ type: 'spline', to: [59, 0], through }, { type: 'line', to: [3, 0] }] } as Omit<CurveCut, 'id'>;
    const chords = splineChords(long, raw);
    expect(chords.length).toBeLessThanOrEqual(96);
    expect(chords.filter((s) => s.knot)).toHaveLength(15);
  });
  it('a wild batten is held to SPLINE_CHORDS_MAX chords, every knot still exact', () => {
    const wild = freeCurve({ ...F, offsets: [{ at: 4, depth: 3.9 }, { at: 4.1, depth: 0.1 }, { at: 4.2, depth: 3.9 }, { at: 26, depth: 0.1 }] });
    const chords = splineChords(dims, wild);
    expect(chords.length).toBeLessThanOrEqual(96);
    expect(chords.filter((s) => s.knot).map((s) => s.a)).toEqual([[3, 0], [4, 3.9], [4.1, 0.1], [4.2, 3.9], [26, 0.1]]);
  });
});

describe('free curves (fu 364): the part it cuts', () => {
  it('builds no facet lines: its only lines through the thickness are the Arch preset\'s (inv 16)', () => {
    // Every chord is an outline edge on each face (as an arc's are); a line THROUGH the thickness sits only where the curve
    // meets the straight edge, as the Arch's does.
    type E = readonly [Record<string, number>, Record<string, number>];
    const across = (es: readonly E[]) => es.filter(([p, q]) => Math.abs(p.thickness! - q.thickness!) > 1e-9).map(([p]) => `${p.length!.toFixed(9)},${p.width!.toFixed(9)}`).sort();
    const free = across(partGeometry(part(defaultFree(dims)!)).edges as unknown as E[]);
    const arch = across(partGeometry(part(defaultArch(dims)!)).edges as unknown as E[]);
    expect(free.length).toBeGreaterThan(0);
    expect(free).toEqual(arch);
  });
  it('keeps exactly the wood outside the outline, in convex bodies (inv 48)', () => {
    const c = freeCurve(F);
    const g = partGeometry(part(c));
    const kept = g.bodies.reduce((v, b) => v + (b.box ? (b.box.length[1] - b.box.length[0]) * (b.box.width[1] - b.box.width[0]) * (b.box.thickness[1] - b.box.thickness[0]) : bodyVolume(b)), 0);
    const waste = (Math.abs(twiceArea(curveOutline(dims, c).pts)) / 2) * dims.thickness;
    expect(kept).toBeCloseTo(dims.length * dims.width * dims.thickness - waste, 9);
  });
  it('is fault-free, and a batten swung past the far edge between offsets runs off it (measured: it reaches 5.4")', () => {
    expect(curveFaults(dims, freeCurve(F))).toEqual([]);
    const deep = freeCurve({ ...F, offsets: [{ at: 9, depth: 2 }, { at: 10, depth: 0.05 }, { at: 11, depth: 2 }] });
    expect(curveFaults(dims, deep).map((f) => f.kind)).toContain('runs-off');
    expect(curveFaults(dims, deep).map((f) => f.kind)).not.toContain('crosses-itself');
  });
  it('an overshoot that crosses the closing line is crosses-itself, and the loader drops it (the decider\'s half of that rule)', () => {
    // Measured: from (3, 0) through 0.05 at 4 to 3 at 5, the batten dips 0.02 below the edge before the first offset.
    const wild = freeCurve({ ...F, offsets: [{ at: 4, depth: 0.05 }, { at: 5, depth: 3 }] });
    // The loader's drop rule (`outlineDropped`) decides, alone: the waste tests assume a simple outline.
    expect(curveFaults(dims, wild)).toEqual([{ kind: 'crosses-itself' }]);
    const raw = JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [part(wild)] }));
    expect((migrateDocument(raw).boards[0] as Board).curves).toEqual([]);
  });
});

describe('free curves (fu 364): load, mirror, resize, kind change', () => {
  const load = (b: Board) => migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [b] }))).boards[0] as Board;
  it('round-trips through the loader unchanged', () => {
    const b = part(freeCurve(F));
    expect(load(b).curves).toEqual(b.curves);
  });
  it('the decider and the loader agree: crosses-itself exactly when a load drops it; anything else loads deep-equal', () => {
    // A deterministic sweep (LCG): every From, Side and Along; offsets near-equal, overshooting near the closing line, near
    // both edges. Measured over 1,200 curves; the count of each outcome is pinned so the sweep keeps reaching both.
    let seed = 364;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    let dropped = 0, kept = 0;
    const bad: string[] = [];
    const canon = (v: unknown): unknown => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object'
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])])) : v);
    for (let k = 0; k < 1200; k += 1) {
      const along = rnd() < 0.5 ? 'length' : 'width';
      const L = along === 'length' ? 30 : 4;
      const start = rnd() * L * 0.3, span = L * (0.3 + rnd() * 0.6);
      const n = 1 + Math.floor(rnd() * 5);
      const offsets: FreeFields['offsets'] = [];
      let at = start;
      for (let i = 0; i < n; i += 1) {
        const r = rnd();
        at += r < 0.1 ? 1e-10 : r < 0.3 ? span * 0.01 : (span / (n + 1)) * (0.5 + rnd());
        offsets.push({ at, depth: rnd() < 0.3 ? 0.01 + rnd() * 0.05 : 0.2 + rnd() * (along === 'length' ? 3.9 : 29) });
      }
      if (!(at < start + span)) continue;
      const fr: FreeFields = { through: 'thickness', along, side: rnd() < 0.5 ? 'min' : 'max', from: rnd() < 0.5 ? 'min' : 'max', start, span, offsets };
      const c = freeCurve(fr);
      const crosses = curveFaults(dims, c).some((f) => f.kind === 'crosses-itself');
      const b = part(c);
      const got = load(b).curves;
      if (crosses) { dropped += 1; if (got.length !== 0) bad.push(`kept a crossing: ${JSON.stringify(fr)}`); }
      else { kept += 1; if (JSON.stringify(canon(got)) !== JSON.stringify(canon(b.curves))) bad.push(`changed on load: ${JSON.stringify(fr)}`); }
    }
    expect(bad).toEqual([]);
    expect(dropped).toBeGreaterThan(20);
    expect(kept).toBeGreaterThan(200);
  });
  it('two offsets within CURVE_EPS of each other fold the batten onto a point: crosses-itself, dropped on load', () => {
    const fold = freeCurve({ ...F, offsets: [{ at: 9, depth: 1 }, { at: 9 + 1e-10, depth: 1 }, { at: 21, depth: 0.75 }] });
    expect(curveFaults(dims, fold)).toEqual([{ kind: 'crosses-itself' }]);
    expect(load(part(fold)).curves).toEqual([]);
    // A hair more than CURVE_EPS apart: kept (the panel's own refusal needs only order).
    const near = freeCurve({ ...F, offsets: [{ at: 9, depth: 1 }, { at: 9 + 1e-6, depth: 1 }, { at: 21, depth: 0.75 }] });
    expect(curveFaults(dims, near).map((f) => f.kind)).not.toContain('crosses-itself');
  });
  it('the loader drops a malformed spline and keeps the rest of the part', () => {
    const bad = (through: unknown) => ({ ...freeCurve(F), segments: [{ type: 'spline', to: [27, 0], through }, { type: 'line', to: [3, 0] }] }) as never;
    for (const t of [[], [[9]], [[9, NaN]], 'x', Array.from({ length: 15 }, (_, i) => [4 + i, 1]), [[3, 0]]]) {
      expect(load(part(bad(t))).curves).toEqual([]);
    }
    // An empty through list, on an outline that has area without it (so nothing else drops it): a spline must bend.
    const tri = (through: unknown) => ({ ...freeCurve(F), segments: [{ type: 'spline', to: [27, 0], through }, { type: 'line', to: [15, 2] }, { type: 'line', to: [3, 0] }] }) as never;
    expect(load(part(tri([[15, -0.5]]))).curves).toHaveLength(1);
    expect(load(part(tri([]))).curves).toEqual([]);
  });
  it('a mirror is a flag flip: the reflected outline, read back as the same offsets from the other end', () => {
    const c: CurveCut = { ...freeCurve(F), id: 'c1' };
    const m = mirrorCurveCut(c, 'length');
    expect(freeFields(m)).toEqual({ ...F, from: 'max' });
    const reflect = (p: P2): P2 => [30 - p[0], p[1]];
    const a = splineChords(dims, c).map((s) => reflect(s.a));
    const b = splineChords(dims, m).map((s) => s.a);
    expect(b.length).toBe(a.length);
    b.forEach((p, i) => { expect(p[0]).toBeCloseTo(a[i]![0], 12); expect(p[1]).toBeCloseTo(a[i]![1], 12); });
  });
  it('a resize at the far end leaves it; at its own end moves it whole, offsets included (F9)', () => {
    const b = part(freeCurve(F));
    const grown = structuredClone(b);
    resizeEnd(grown, 0, 1, 2);
    expect(freeFields(grown.curves[0]!)).toEqual(F);
    const max = part(freeCurve({ ...F, from: 'max' }));
    resizeEnd(max, 0, 1, 2);
    expect(freeFields(max.curves[0]!)).toEqual({ ...F, from: 'max', start: 5, offsets: F.offsets.map((o) => ({ ...o, at: o.at + 2 })) });
  });
  it('Arch ↔ Free curve keeps start and span; a Free curve kept as itself', () => {
    const arch = defaultArch(dims)!;
    const free = curveAs('free', arch, dims)!;
    expect(curveKindChoice(free, dims)).toBe('free');
    expect(freeFields(free)!.offsets.map((o) => o.at)).toEqual([9, 15, 21]);
    expect(curveAs('free', free, dims)).toBe(free);
    expect(curveAs('arch', free, dims)).toEqual(arch);
  });
});

describe('free curves (fu 364): readers outside the geometry', () => {
  it('Generate and Refine carry it: no design form (F10)', () => {
    const b = part(freeCurve(F));
    expect(worldCurves(b)).toBeNull();
    expect(curvesCarried(b)).toBe(true);
  });
  it('counts as SPLINE_CHORDS_MAX chords against the size limits (F11)', () => {
    expect(curveChords([freeCurve(F)])).toBe(96 + 1);
  });
  it('the bench line names the offsets from the Start\'s end', () => {
    expect(curveLine(part(freeCurve(F)), { ...freeCurve(F), id: 'c1' }, IMPERIAL)).toBe('Free curve on the width min side, from 3" to 27" from the length min end: offsets 1" in at 9", 1-1/2" in at 15", 3/4" in at 21"');
  });
  it('snaps to its ends and its offsets, never to a chord end (F7)', () => {
    const plain = new Set(snapPointsFor(createBoard(dims)).map((p) => JSON.stringify(p.at)));
    const added = snapPointsFor(part(freeCurve(F))).filter((p) => !plain.has(JSON.stringify(p.at)))
      .map((p) => `${p.kind} ${p.at.join(',')}`).sort();
    // 2 ends ('corner') + 3 offsets ('edge-mid'), on each of the two faces square to the thickness; no chord end.
    expect(added).toEqual(['corner 27,0,0', 'corner 27,0.75,0', 'corner 3,0,0', 'corner 3,0.75,0', 'edge-mid 15,0,1.5', 'edge-mid 15,0.75,1.5',
      'edge-mid 21,0,0.75', 'edge-mid 21,0.75,0.75', 'edge-mid 9,0,1', 'edge-mid 9,0.75,1']);
  });
});

describe('free curves (fu 364): no profile or band follows one (F5)', () => {
  const W_MIN = { across: 'width', from: 'min' } as const;
  it('an End to end roundover along it runs straight, its cause named', () => {
    const b = part(freeCurve(F), { profiles: [endToEnd('p1', W_MIN)] });
    const v = geometryBoard(b);
    const c = v.curves.find((x) => x.id === 'p1')!;
    expect(runsStraight(c)).toBe(true);
    expect(fallbackCause(c)).toBe('free-curve');
  });
  it('an All round roundover is kept faulted', () => {
    const b = part(freeCurve(F), { profiles: [loop('p1')] });
    expect(profileFaults(b, b.profiles[0]!).map((f) => f.kind)).toContain('free-curve');
  });
  it('a profile on the edge across from it is untouched', () => {
    const b = part(freeCurve(F), { profiles: [endToEnd('p1', { across: 'width', from: 'max' })] });
    expect(profileFaults(b, b.profiles[0]!)).toEqual([]);
  });
  it('a tape band along it faults; one on another side does not', () => {
    const b = part(freeCurve(F), { bands: [{ side: W_MIN, type: BUILT_IN_BAND.id }, { side: { across: 'width', from: 'max' }, type: BUILT_IN_BAND.id }] });
    expect(bandFaults(b, [BUILT_IN_BAND])).toEqual([{ side: W_MIN, kind: 'free-curve' }]);
  });
});

describe('free curves (fu 364): the Plans key (F6)', () => {
  it('names its span and offsets from its own start, never its place', () => {
    const at = (fr: FreeFields) => partFeatures(part(freeCurve(fr)), IMPERIAL).map((x) => x.text);
    expect(at(F)).toContain('Free curve, 24" span, offsets 1" at 6", 1-1/2" at 12", 3/4" at 18"');
    const moved = { ...F, start: 4, offsets: F.offsets.map((o) => ({ ...o, at: o.at + 1 })) };
    expect(at(moved)).toEqual(at(F));
  });
});
