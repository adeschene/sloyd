import { describe, expect, it } from 'vitest';
import { createBoard, partGeometry } from './document';
import type { Board, CurveCut } from './types';
import { archCurve, archFields, bowCurve, cornerCurve, freeCurve, freeFields, localSegments, mirrorCurveCut, tracedCurve, tracedTwin, type FreeFields } from './curves';
import { bodyVolume } from './bodies';
import { curveLineEntries, curveLines } from './curveText';
import { IMPERIAL } from '../units/length';
import { unmatchedEdges } from './featuredJointFixtures';

// fu 366 (compound curves spec): a cabriole leg, 28 x 2-3/4 x 2-3/4, front and back Free curves on the width sides.
const W = 2.75;
const front = (through: 'thickness' | 'width'): FreeFields => ({ through, along: 'length', side: 'min', from: 'min', start: 0.5, span: 22,
  offsets: [{ at: 3, depth: 0.9 }, { at: 8, depth: 1.3 }, { at: 14, depth: 1 }, { at: 19, depth: 0.4 }] });
const back = (through: 'thickness' | 'width'): FreeFields => ({ through, along: 'length', side: 'max', from: 'min', start: 0.5, span: 22,
  offsets: [{ at: 3, depth: 0.2 }, { at: 8, depth: 0.5 }, { at: 14, depth: 0.9 }, { at: 19, depth: 0.6 }] });
const leg = (curves: Omit<CurveCut, 'id'>[], more: Partial<Board> = {}) =>
  createBoard({ id: 'leg', name: 'Leg', length: 28, width: W, thickness: W, ...more, curves: curves.map((c, i) => ({ ...c, id: `c${i}` })) });
const strip = ({ id: _id, ...c }: CurveCut) => c;

describe('tracedCurve (spec C1, C3): the twin on the next face', () => {
  it('a Free curve: through and its edge dimension trade places, everything else kept', () => {
    expect(tracedCurve(freeCurve(front('thickness')))).toEqual(freeCurve(front('width')));
    expect(tracedCurve(freeCurve(back('width')))).toEqual(freeCurve(back('thickness')));
    const across: FreeFields = { through: 'length', along: 'width', side: 'max', from: 'max', start: 0.25, span: 2, offsets: [{ at: 1, depth: 0.5 }] };
    expect(freeFields(tracedCurve(freeCurve(across))!)).toEqual({ ...across, through: 'thickness' });
  });
  it('an Arch and a Half-round notch: rise, span, start, side and from kept', () => {
    const a = { through: 'thickness' as const, along: 'length' as const, side: 'max' as const, from: 'max' as const, start: 2, span: 20, rise: 0.75 };
    expect(archFields(tracedCurve(archCurve(a))!)).toEqual({ ...a, through: 'width' });
    const notch = { ...a, span: 1, rise: 0.5 };
    expect(archFields(tracedCurve(archCurve(notch))!)).toEqual({ ...notch, through: 'width' });
  });
  it('tracing twice gives the curve back', () => {
    const c = freeCurve(front('thickness'));
    expect(tracedCurve(tracedCurve(c)!)).toEqual(c);
  });
  it('null for a Bow, a Rounded corner and any other path', () => {
    expect(tracedCurve(bowCurve({ through: 'thickness', along: 'length', side: 'min', span: 28, rise: 0.5 }))).toBeNull();
    expect(tracedCurve(cornerCurve({ through: 'thickness', uFrom: 'min', vFrom: 'min', radius: 0.5 }))).toBeNull();
    expect(tracedCurve({ through: 'thickness', uFrom: 'min', vFrom: 'min', start: [0, 0], segments: [{ type: 'line', to: [1, 0] }, { type: 'line', to: [1, 1] }, { type: 'line', to: [0, 0] }] })).toBeNull();
  });
});

describe('tracedTwin (spec C5): the part already holds the twin exactly', () => {
  it('finds it, never the curve itself, and not a near copy', () => {
    const b = leg([freeCurve(front('thickness')), freeCurve(front('width'))]);
    expect(tracedTwin(b, b.curves[0]!)?.id).toBe('c1');
    expect(tracedTwin(b, b.curves[1]!)?.id).toBe('c0');
    const off = leg([freeCurve(front('thickness')), freeCurve({ ...front('width'), span: 21.5 })]);
    expect(tracedTwin(off, off.curves[0]!)).toBeUndefined();
    const alone = leg([freeCurve(front('thickness'))]);
    expect(tracedTwin(alone, alone.curves[0]!)).toBeUndefined();
  });
});

describe('a cabriole leg builds exactly (spec §2, measured)', () => {
  const depthAt = (b: Board, c: CurveCut, x: number) => {
    for (const s of localSegments(b, c)) {
      if (s.kind !== 'spline') continue;
      const [a0, a1] = s.a, [b0, b1] = s.b;
      if ((x - a0) * (x - b0) <= 0 && a0 !== b0) { const v = a1 + ((b1 - a1) * (x - a0)) / (b0 - a0); return c.vFrom === 'max' ? W - v : v; }
    }
    return 0;
  };
  // The kept wood at each station is (W - f1 - b1) x (T - f2 - b2): two-axis waste removed as a UNION, never counted twice.
  const integral = (b: Board) => {
    const on = (t: string) => b.curves.filter((c) => c.through === t);
    let v = 0;
    const N = 28000;
    for (let k = 0; k < N; k += 1) {
      const x = ((k + 0.5) * 28) / N;
      const a = W - on('thickness').reduce((s, c) => s + depthAt(b, c, x), 0);
      const t = W - on('width').reduce((s, c) => s + depthAt(b, c, x), 0);
      v += (a * t * 28) / N;
    }
    return v;
  };
  const volume = (b: Board) => partGeometry(b).bodies.reduce((s, x) => s + bodyVolume(x), 0);
  it.each([
    ['one face', [front('thickness')]],
    ['one curve on each face', [front('thickness'), front('width')]],
    ['three', [front('thickness'), back('thickness'), front('width')]],
    ['all four', [front('thickness'), back('thickness'), front('width'), back('width')]],
  ] as const)('%s: the bodies hold exactly the integral of the two faces\' kept widths', (_, fs) => {
    const b = leg(fs.map((f) => freeCurve(f)));
    expect(volume(b)).toBeCloseTo(integral(b), 4);
  });
  it('a traced pair builds the same wood whichever face holds the first (the reflection)', () => {
    const one = leg([freeCurve(front('thickness'))]);
    const twin = leg([tracedCurve(freeCurve(front('thickness')))!]);
    expect(volume(twin)).toBeCloseTo(volume(one), 9);
  });
  it('all four: the mesh is watertight', () => {
    const r = unmatchedEdges(leg([front('thickness'), back('thickness'), front('width'), back('width')].map((f) => freeCurve(f))));
    expect(r.triangles).toBeGreaterThan(0);
    expect(r.unmatched).toBe(0);
  });
});

describe('bench lines (spec C6): a traced pair is one line', () => {
  const all = () => leg([front('thickness'), back('thickness'), front('width'), back('width')].map((f) => freeCurve(f)));
  it('each pair collapses to its first curve\'s line, the twin named, the shop order on the first pair only', () => {
    const b = all();
    const single = (i: number) => curveLines(leg([strip(b.curves[i]!)]), IMPERIAL)[0]!;
    const entries = curveLineEntries(b, IMPERIAL);
    expect(entries.map((e) => e.ids)).toEqual([['c0', 'c2'], ['c1', 'c3']]);
    expect(entries[0]!.text).toBe(`${single(0)}; traced on the thickness min side too (a compound curve: saw one face, tape the offcuts back on, saw the other)`);
    expect(entries[1]!.text).toBe(`${single(1)}; traced on the thickness max side too`);
  });
  it('printed where the first of the pair stands, in stored order', () => {
    const b = leg([freeCurve(front('width')), freeCurve(back('thickness')), freeCurve(front('thickness'))]);
    expect(curveLineEntries(b, IMPERIAL).map((e) => e.ids)).toEqual([['c0', 'c2'], ['c1']]);
    expect(curveLineEntries(b, IMPERIAL)[0]!.text).toContain('; traced on the width min side too');
  });
  it('a curve with no exact twin, or a faulted pair, keeps its own line', () => {
    const near = leg([freeCurve(front('thickness')), freeCurve({ ...front('width'), span: 21.5 })]);
    expect(curveLineEntries(near, IMPERIAL).map((e) => e.ids)).toEqual([['c0'], ['c1']]);
    // A 1" thickness: the twin cuts past it (1.3" deep), so the pair is faulted and each keeps its line.
    const thin = leg([freeCurve(front('thickness')), freeCurve(front('width'))], { thickness: 1 });
    expect(curveLineEntries(thin, IMPERIAL).map((e) => e.ids)).toEqual([['c0'], ['c1']]);
  });
});

describe('a mirrored leg keeps its pairs (spec C5, C6: either diagonal)', () => {
  const four = () => leg([front('thickness'), back('thickness'), front('width'), back('width')].map((f) => freeCurve(f)));
  const mirrored = (b: Board, d: 'width' | 'thickness') => ({ ...b, curves: b.curves.map((c) => mirrorCurveCut(c, d)) });
  it.each(['width', 'thickness'] as const)('mirrored along the %s: each curve still finds its twin, the lines still collapse, naming the twin\'s own side', (d) => {
    const b = mirrored(four(), d);
    expect(tracedTwin(b, b.curves[0]!)?.id).toBe('c2');
    expect(tracedTwin(b, b.curves[1]!)?.id).toBe('c3');
    const entries = curveLineEntries(b, IMPERIAL);
    expect(entries.map((e) => e.ids)).toEqual([['c0', 'c2'], ['c1', 'c3']]);
    // Along the width the through-thickness curves flip their side, their twins keep theirs; along the thickness, the reverse.
    const twinSide = d === 'width' ? ['min', 'max'] : ['max', 'min'];
    expect(entries[0]!.text).toContain(`; traced on the thickness ${twinSide[0]} side too (a compound curve`);
    expect(entries[1]!.text).toContain(`; traced on the thickness ${twinSide[1]} side too`);
  });
  it('the trace as written is preferred over the other diagonal', () => {
    const c = freeCurve(front('thickness'));
    const b = leg([c, tracedCurve(c, true)!, tracedCurve(c)!]);
    expect(tracedTwin(b, b.curves[0]!)?.id).toBe('c2');
  });
});
