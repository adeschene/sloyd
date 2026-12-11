import { describe, expect, it } from 'vitest';
import type { Board, CurveCut, Posture, Rotation } from './document';
import { createBoard, createDocument, migrateDocument } from './document';
import { archCurve, archFields, bowCurve, bowFields, cornerCurve, curveFaults, curveKindChoice, curveValues, mirrorCurveCut, sameCurve, uvDims } from './curves';
import type { ArchFields } from './curves';
import { chiralCurved } from './turnFixtures';
import { DIRS } from './taperWorld';
import type { WorldCurve } from './generated';
import { curvesCarried, curvesFor, sameWorldCurve, sortCurves, worldCurves } from './curveWorld';

const POSTURES: Posture[] = ['flat', 'on-edge', 'upright'];
const TURNS: Rotation[] = [0, 90, 180, 270];
type Curve = Omit<CurveCut, 'id'>;

const bare = ({ id: _id, ...c }: CurveCut): Curve => c;
const withIds = (cs: readonly Curve[]): CurveCut[] => cs.map((c, i) => ({ id: `k${i}`, ...c }));
const posed = (b: Board, rotation: Rotation): Board => ({ ...b, rotation, position: [3, 5, 7] });

/** The exact set Refine would build: every world value shown. */
const exactOf = (b: Board) => new Set(worldCurves(b)!.flatMap((w) => w.values));
/** Each arch's stored start and end (its arc's `to`), and their `dim − d` counterparts (curvesFor's doc comment). */
const knownOf = (b: Board): number[] => b.curves.flatMap((c) => {
  const f = archFields(c);
  if (!f) return [];
  const k = uvDims(f.through)[0] === f.along ? 0 : 1;
  const s = c.start[k]!;
  const t = c.segments[0]!.to[k]!;
  const L = b[f.along];
  return [s, t, L - s, L - t];
});
const store = (b: Board, ws: readonly WorldCurve[], exact?: ReadonlySet<number>, known?: readonly number[]): Curve[] => {
  const r = curvesFor(b, ws, exact, known);
  if ('fault' in r) throw new Error(r.fault);
  return r.curves;
};
const faultOf = (b: Board, ws: readonly WorldCurve[]): string => {
  const r = curvesFor(b, ws);
  if (!('fault' in r)) throw new Error(`no fault: ${JSON.stringify(r.curves)}`);
  return r.fault;
};
/** The loader keeps a stored list exactly (spec §4.1: the shape faults are its drop rules, so an echo survives). */
const loaded = (b: Board, cs: readonly Curve[]): Curve[] => {
  const raw = JSON.parse(JSON.stringify({ ...createDocument('T'), boards: [{ ...b, curves: withIds(cs) }] }));
  return (migrateDocument(raw).boards[0] as Board).curves.map(bare);
};

/** chiralPart is 20 (length) x 6 (width) x 1.5 (thickness); uvDims: thickness → (length, width), width → (length,
 *  thickness), length → (width, thickness). Every arch is stored from its NEARER end, so it round-trips with its `from`. */
const arch = (f: Partial<ArchFields>) => archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 2, span: 5, rise: 0.75, ...f });
const VARIANTS: [string, Curve[]][] = [
  ['an arch along u, from min', [arch({})]],
  ['an arch along u, from max, on the max side', [arch({ from: 'max', side: 'max', start: 1.5, span: 6, rise: 1 })]],
  ['an arch along v', [arch({ along: 'width', side: 'max', start: 1, span: 2, rise: 0.5 })]],
  ['an arch along v, from max', [arch({ along: 'width', from: 'max', start: 0.5, span: 3, rise: 0.25 })]],
  ['an arch through the width', [arch({ through: 'width', along: 'length', side: 'max', start: 3, span: 4, rise: 0.5 })]],
  ['an arch through the width, along the thickness', [arch({ through: 'width', along: 'thickness', side: 'min', from: 'max', start: 0.25, span: 0.75, rise: 0.25 })]],
  ['an arch through the length', [arch({ through: 'length', along: 'width', side: 'max', from: 'max', start: 1, span: 2.5, rise: 0.5 })]],
  ['a notch', [arch({ start: 9, span: 2, rise: 1 })]],
  ['a metric notch (Review Focus 5)', [arch({ start: 38 / 25.4, span: 2, rise: 1 })]],
  ['a bow along u', [bowCurve({ through: 'thickness', along: 'length', side: 'max', span: 20, rise: 0.5 })]],
  ['a bow along v', [bowCurve({ through: 'thickness', along: 'width', side: 'min', span: 6, rise: 0.25 })]],
  ['a bow through the width, along the thickness', [bowCurve({ through: 'width', along: 'thickness', side: 'max', span: 1.5, rise: 0.125 })]],
  ...(['min', 'max'] as const).flatMap((uFrom) => (['min', 'max'] as const).map((vFrom): [string, Curve[]] =>
    [`a corner at (${uFrom}, ${vFrom})`, [cornerCurve({ through: 'thickness', uFrom, vFrom, radius: 1 })]])),
  ['everything at once', [arch({}), arch({ along: 'width', side: 'max', start: 1, span: 2, rise: 0.5 }),
    bowCurve({ through: 'thickness', along: 'width', side: 'min', span: 6, rise: 0.25 }),
    cornerCurve({ through: 'thickness', uFrom: 'max', vFrom: 'max', radius: 1 }), cornerCurve({ through: 'thickness', uFrom: 'min', vFrom: 'max', radius: 0.5 })]],
];
const variant = (posture: Posture, cs: Curve[]): Board => ({ ...chiralCurved(posture), curves: withIds(cs) });

describe('worldCurves / curvesFor round trip (AI-curves spec §4.1–4.2), every posture × turn', () => {
  it('chiralCurved comes back exactly, ids aside', () => {
    for (const p of POSTURES) for (const r of TURNS) {
      const t = posed(chiralCurved(p), r);
      expect(store(t, worldCurves(t)!, exactOf(t), knownOf(t)), `${p} ${r}`).toEqual(sortCurves(t.curves).map(bare));
    }
  });

  it.each(VARIANTS)('%s comes back exactly, with the exact set and known', (_name, cs) => {
    for (const p of POSTURES) for (const r of TURNS) {
      const t = posed(variant(p, cs), r);
      const back = store(t, worldCurves(t)!, exactOf(t), knownOf(t));
      expect(back, `${p} ${r}`).toEqual(sortCurves(t.curves).map(bare));
      expect(loaded(t, back), `${p} ${r}: the loader keeps it`).toEqual(back);
    }
  });

  it.each(VARIANTS.filter(([n]) => !n.includes('metric')))('%s comes back exactly WITHOUT the exact set too (every number is on the grid)', (_name, cs) => {
    for (const p of POSTURES) for (const r of TURNS) {
      const t = posed(variant(p, cs), r);
      expect(store(t, worldCurves(t)!), `${p} ${r}`).toEqual(sortCurves(t.curves).map(bare));
    }
  });

  it.each(VARIANTS.filter(([n]) => !n.includes('metric')))('%s comes back exactly with the exact set and NO known (a computed distance within 1e-9 of the grid takes it)', (_name, cs) => {
    for (const p of POSTURES) for (const r of TURNS) {
      const t = posed(variant(p, cs), r);
      expect(store(t, worldCurves(t)!, exactOf(t)), `${p} ${r}`).toEqual(sortCurves(t.curves).map(bare));
    }
  });

  it('a whole-mm arch comes back exactly with the exact set and NO known: a drifted station within 1e-9 of the grid takes it', () => {
    const mm = arch({ start: 38 / 25.4, span: 50 / 25.4, rise: 12 / 25.4 });
    for (const p of POSTURES) for (const r of TURNS) {
      const t = posed(variant(p, [mm]), r);
      expect(store(t, worldCurves(t)!, exactOf(t)), `${p} ${r}`).toEqual([mm]);
    }
  });

  it('in every pose, an arch\'s or bow\'s through axis is written with + and a corner\'s faces are in DIRS order', () => {
    const all = VARIANTS.find(([n]) => n === 'everything at once')![1];
    for (const p of POSTURES) for (const r of TURNS) {
      const ws = worldCurves(posed(variant(p, all), r))!;
      for (const w of ws) {
        if (w.kind === 'corner') expect(DIRS.indexOf(w.dirs[0]!), `${p} ${r}`).toBeLessThan(DIRS.indexOf(w.dirs[1]!));
        else expect(w.dirs[1]![0], `${p} ${r}`).toBe('+');
      }
    }
  });

  it('the metric notch is a notch, and stays one through the round trip (Review Focus 5)', () => {
    const notch = arch({ start: 38 / 25.4, span: 2, rise: 1 });
    expect(curveKindChoice(notch, apron())).toBe('notch');
    for (const p of POSTURES) for (const r of TURNS) {
      const t = posed(variant(p, [notch]), r);
      const [back] = store(t, worldCurves(t)!, exactOf(t), knownOf(t));
      expect(curveKindChoice(back!, t), `${p} ${r}`).toBe('notch');
      expect(sameCurve(back!, notch)).toBe(true);
    }
  });

  // Spans 1/3 and 3.1 drift the FAR station through 20 − (20 − t) on a reversed axis, so `known` needs each arch's end too.
  it.each([1 / 3, 2 + 1 / 3, 2.0123456].flatMap((at) => [5 + 1 / 7, 1 / 3, 3.1].map((sp) => [at, sp])))('an identity re-store of an off-grid arch at %s, span %s keeps every number (known)', (AT, SPAN) => {
    const off = arch({ start: AT, span: SPAN, rise: Math.min(0.3, SPAN / 4) });
    for (const p of POSTURES) for (const r of TURNS) {
      const t = posed(variant(p, [off]), r);
      expect(store(t, worldCurves(t)!, exactOf(t), knownOf(t)), `${p} ${r}`).toEqual([off]);
    }
  });
});

/** On edge at turn 0: length on +x, width on +y, thickness on +z (the spec's apron). */
const apron = (over: Partial<Board> = {}) => createBoard({ length: 30, width: 5, thickness: 0.75, posture: 'on-edge', position: [1, 2, 3], ...over });
const ARCH = (values: number[], dirs: WorldCurve['dirs'] = ['-y', '+z']): WorldCurve => ({ kind: 'arch', dirs, values });

describe('curvesFor: the spec\'s words', () => {
  it('the worked example (spec §3.1): the apron arched on its lower edge', () => {
    expect(store(apron(), [ARCH([3, 27, 1.5])])).toEqual([
      archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 24, rise: 1.5 }),
    ]);
  });

  it('turned 180: world stations from the far end, by hand', () => {
    // A half turn about y reverses x (and z): the arch at length 3..7 from the length's min end sits at x = 30 − 7 .. 30 − 3.
    // The width stays on y, so its min side is still -y; the through axis is written +z.
    const b = { ...apron({ rotation: 180 }), curves: withIds([arch({ start: 3, span: 4, rise: 1 })]) };
    expect(worldCurves(b)).toEqual([{ kind: 'arch', dirs: ['-y', '+z'], values: [23, 27, 1] }]);
  });

  it('the stored start is measured from the NEARER end', () => {
    expect(store(apron(), [ARCH([20, 27, 1])])).toEqual([
      archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'max', start: 3, span: 7, rise: 1 }),
    ]);
  });

  it('a tie is measured from min', () => {
    expect(archFields(store(apron(), [ARCH([10, 20, 1])])[0]!)).toMatchObject({ from: 'min', start: 10, span: 10 });
  });

  it('the through axis\'s sign is ignored', () => {
    expect(store(apron(), [ARCH([3, 27, 1.5], ['-y', '-z'])])).toEqual(store(apron(), [ARCH([3, 27, 1.5])]));
  });

  it('a metric notch written as decimals (rise half its span as written) stores a NOTCH, though its ends snap to two grids', () => {
    // 1.496 → 38 mm, 3.496 → 3.5 in: the stored span is 3.5 − 38/25.4, and the rise is held to half its chord.
    const [c] = store(apron(), [ARCH([1.496, 3.496, 1])]);
    expect(curveKindChoice(c!, apron())).toBe('notch');
    expect(archFields(c!)).toMatchObject({ start: 38 / 25.4, span: 3.5 - 38 / 25.4 });
    expect(loaded(apron(), [c!])).toEqual([c]);
  });

  it('a rise near but not within 1e-9 of half the written span stays an arch', () => {
    expect(curveKindChoice(store(apron(), [ARCH([3, 9, 3 - 1e-6])], new Set([3 - 1e-6]))[0]!, apron())).toBe('arch');
  });

  it('the bow follows the length: its world form has no span, and it stores at the new part\'s length', () => {
    const bow = bowCurve({ through: 'thickness', along: 'length', side: 'min', span: 30, rise: 0.5 });
    const ws = worldCurves({ ...apron(), curves: withIds([bow]) })!;
    expect(ws).toEqual([{ kind: 'bow', dirs: ['-y', '+z'], values: [0.5] }]);
    expect(bowFields(store(apron({ length: 34 }), ws)[0]!, apron({ length: 34 }))).toMatchObject({ span: 34, rise: 0.5 });
  });

  it('a corner\'s faces are written in DIRS order, and either order reads the same', () => {
    const top = createBoard({ length: 30, width: 20, thickness: 0.75, position: [0, 0, 0] });
    const c = cornerCurve({ through: 'thickness', uFrom: 'max', vFrom: 'min', radius: 2 });
    expect(worldCurves({ ...top, curves: withIds([c]) })).toEqual([{ kind: 'corner', dirs: ['+x', '-z'], values: [2] }]);
    expect(store(top, [{ kind: 'corner', dirs: ['-z', '+x'], values: [2] }])).toEqual([c]);
  });

  it('the output is in sortCurves order, whatever order the entries came in', () => {
    const ws: WorldCurve[] = [{ kind: 'corner', dirs: ['+x', '-y'], values: [0.5] }, ARCH([3, 27, 1.5]), { kind: 'corner', dirs: ['-x', '-y'], values: [0.5] }];
    const out = store(apron(), ws);
    expect(out).toEqual(sortCurves(out));
    expect(out.map(curveValues)).toEqual([...out.map(curveValues)].sort());
    expect(store(apron(), [...ws].reverse())).toEqual(out);
  });

  it('numbers take the hole grid unless exact', () => {
    expect(archFields(store(apron(), [ARCH([3.001, 26.999, 1.5004])])[0]!)).toMatchObject({ start: 3, span: 24, rise: 1.5 });
    expect(archFields(store(apron(), [ARCH([3, 27, 1.5004])], new Set([1.5004]))[0]!)).toMatchObject({ rise: 1.5004 });
  });
});

describe('worldCurves: canonical order and carried curves', () => {
  it('sorts by kind, then dirs, then values', () => {
    const b = { ...apron(), curves: withIds([
      cornerCurve({ through: 'thickness', uFrom: 'min', vFrom: 'min', radius: 1 }),
      bowCurve({ through: 'thickness', along: 'length', side: 'max', span: 30, rise: 0.25 }),
      arch({ start: 12, span: 2, rise: 0.5 }), arch({ start: 3, span: 4, rise: 0.5 }),
    ]) };
    expect(worldCurves(b)!.map((w) => `${w.kind} ${w.dirs.join('/')} ${w.values.join(',')}`)).toEqual([
      'arch -y/+z 3,7,0.5', 'arch -y/+z 12,14,0.5', 'bow +y/+z 0.25', 'corner -x/-y 1',
    ]);
  });

  /** A non-convex waste no preset reads (curvesPerf.test.ts' `notchL`). */
  const notchL: CurveCut = {
    id: 'L', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [10, 0],
    segments: [
      { type: 'line', to: [16, 0] }, { type: 'line', to: [16, 1] }, { type: 'line', to: [12, 1] }, { type: 'line', to: [12, 2.5] },
      { type: 'arc', to: [10, 2.5], side: 'right', rise: 0.5 }, { type: 'line', to: [10, 0] },
    ],
  };

  it('a hand-built L-notch has no world form: carried', () => {
    const b = { ...apron(), curves: [{ id: 'a', ...arch({}) }, notchL] };
    expect(worldCurves(b)).toBeNull();
    expect(curvesCarried(b)).toBe(true);
  });

  it('a bow whose span is not the part\'s length has no world form: carried', () => {
    const b = { ...apron(), curves: withIds([bowCurve({ through: 'thickness', along: 'length', side: 'min', span: 28, rise: 0.5 })]) };
    expect(worldCurves(b)).toBeNull();
    expect(curvesCarried(b)).toBe(true);
  });

  it('a curve-free part and an authorable one are not carried', () => {
    expect(curvesCarried(apron())).toBe(false);
    expect(worldCurves(apron())).toEqual([]);
    expect(curvesCarried(chiralCurved('flat'))).toBe(false);
  });
});

describe('curvesFor: shape faults (spec §4.1), each the loader\'s drop rule or a design-form rule', () => {
  const b = apron();
  it('a non-finite value', () => {
    expect(faultOf(b, [ARCH([3, Number.NaN, 1])])).toBe('has an arch on -y/+z with a number that is not finite');
    expect(faultOf(b, [{ kind: 'corner', dirs: ['-x', '-y'], values: [Infinity] }])).toBe('has a corner on -x/-y with a number that is not finite');
  });
  it('a number the grid takes past finite', () => {
    expect(faultOf(b, [ARCH([3, 27, 1e308])])).toBe('has an arch on -y/+z with a number too large to store');
  });
  it('rise ≤ 0', () => {
    expect(faultOf(b, [ARCH([3, 27, 0])])).toBe('has an arch whose rise 0 is not above 0');
    expect(faultOf(b, [{ kind: 'bow', dirs: ['-y', '+z'], values: [-0.5] }])).toBe('has a bow whose rise -0.5 is not above 0');
  });
  it('an arch\'s rise over half its span', () => {
    expect(faultOf(b, [ARCH([3, 9, 4])])).toBe('has an arch whose rise 4 is more than half its span 6');
  });
  it('a bow\'s rise over half its length', () => {
    expect(faultOf(b, [{ kind: 'bow', dirs: ['-y', '+z'], values: [16] }])).toBe('has a bow whose rise 16 is more than half its length 30');
  });
  it('a rise past half the stored chord by the loader\'s slack is kept and held to the bound, as the loader keeps it', () => {
    // Written span 9 − 3.004 (not a notch by the written-span rule); stored span 9 − 3 = 6, chord 6; rise one ulp over 3.
    const over = 3 + 2 * Number.EPSILON;
    expect(over).toBeGreaterThan(3);
    const [c] = store(b, [ARCH([3.004, 9, over])], new Set([over]));
    expect(archFields(c!)).toMatchObject({ start: 3, span: 6, rise: 3 });
    expect(loaded(b, [c!])).toEqual([c]);
    const bowOver = 15 + 4 * Number.EPSILON;
    expect(bowFields(store(b, [{ kind: 'bow', dirs: ['-y', '+z'], values: [bowOver] }], new Set([bowOver]))[0]!, b)).toMatchObject({ span: 30, rise: 15 });
  });
  it('a rise of exactly half the span is a notch, not a fault', () => {
    expect(curveKindChoice(store(b, [ARCH([3, 9, 3])])[0]!, b)).toBe('notch');
  });
  it('radius ≤ 0', () => {
    expect(faultOf(b, [{ kind: 'corner', dirs: ['-x', '-y'], values: [0] }])).toBe('has a corner whose radius 0 is not above 0');
    expect(faultOf(b, [{ kind: 'corner', dirs: ['-x', '-y'], values: [-1] }])).toBe('has a corner whose radius -1 is not above 0');
  });
  it('a zero span (the grid takes 1.004 to 1)', () => {
    expect(faultOf(b, [ARCH([1, 1.004, 0.25])])).toBe('has an arch whose span from 1 to 1.004 rounds to 0');
  });
  it('end ≤ start', () => {
    expect(faultOf(b, [ARCH([27, 3, 1])])).toBe('has an arch whose end 3 is not past its start 27');
    expect(faultOf(b, [ARCH([5, 5, 1])])).toBe('has an arch whose end 5 is not past its start 5');
  });
  it('edge and through on one axis', () => {
    expect(faultOf(b, [ARCH([3, 27, 1], ['-y', '+y'])])).toBe('has an arch on -y/+y, but its edge (-y) and its through axis (+y) are on one axis');
    expect(faultOf(b, [{ kind: 'bow', dirs: ['+z', '+z'], values: [0.5] }])).toBe('has a bow on +z/+z, but its edge (+z) and its through axis (+z) are on one axis');
  });
  it('a corner\'s two faces on one axis', () => {
    expect(faultOf(b, [{ kind: 'corner', dirs: ['+x', '-x'], values: [1] }])).toBe('has a corner on +x/-x, two faces on one axis; a corner is two faces that meet');
  });
  it('a direction that is not in DIRS', () => {
    expect(faultOf(b, [ARCH([3, 27, 1], ['-q', '+z'] as unknown as WorldCurve['dirs'])])).toBe('has an arch on -q/+z, which is not a pair of directions');
  });
  it.each([['the length', ['-y', '+z']], ['the width', ['+x', '+z']]] as const)('a corner through %s runs the whole edge: the loader would read it as a profile', (_n, dirs) => {
    // The on-edge apron has length on x, width on y, thickness on z: -y/+z meet along x (through the length), +x/+z along y
    // (through the width).
    expect(faultOf(b, [{ kind: 'corner', dirs: [...dirs], values: [0.25] }]))
      .toBe(`has a corner on ${dirs[0]}/${dirs[1]} that runs the whole edge; round an edge with a profile (a roundover) instead`);
  });
  it('the first fault wins, and a fault rejects the whole list', () => {
    expect(faultOf(b, [ARCH([3, 27, 1]), ARCH([3, 27, 0]), ARCH([3, 27, 1], ['-y', '+y'])])).toBe('has an arch whose rise 0 is not above 0');
  });
});

describe('curvesFor: a strict fault is not a shape fault', () => {
  it('an arch running past the part\'s end stores, and curveFaults reports runs-off', () => {
    const b = apron();
    const out = store(b, [ARCH([25, 35, 1])]);
    expect(out).toHaveLength(1);
    expect(curveFaults(b, out[0]!).map((f) => f.kind)).toContain('runs-off');
    expect(loaded(b, out)).toEqual(out);
    // Past the max end, so measured from min (a negative distance is never chosen); past the min end, from max.
    expect(archFields(out[0]!)).toMatchObject({ from: 'min', start: 25, span: 10 });
    expect(archFields(store(b, [ARCH([-5, 5, 1])])[0]!)).toMatchObject({ from: 'max', start: 25, span: 10 });
  });
});

describe('a mirrored whole-edge Bow has its design form (fu 877 F3)', () => {
  it('worldCurves reads the mirrored Bow as the same bow, in every posture and turn', () => {
    const bow = { id: 'w', ...bowCurve({ through: 'thickness', along: 'length', side: 'min', span: 30, rise: 0.5 }) };
    for (const p of POSTURES) for (const r of TURNS) {
      const plain = posed({ ...apron({ posture: p }), curves: [bow] }, r);
      const mirrored = { ...plain, curves: [mirrorCurveCut(bow, 'length')] };
      expect(bowFields(mirrored.curves[0]!, mirrored), `${p} ${r}`).toMatchObject({ from: 'max', span: 30, rise: 0.5 });
      expect(worldCurves(mirrored), `${p} ${r}`).toEqual(worldCurves(plain));
    }
  });
});

describe('sameWorldCurve', () => {
  const b = { ...chiralCurved('flat'), rotation: 90 as Rotation };
  it('an arch measured from either end is the same curve in world words', () => {
    const fromMin = arch({ start: 2, span: 5 });
    const fromMax = arch({ from: 'max', start: 13, span: 5 });
    expect(sameCurve(fromMin, fromMax)).toBe(false);
    expect(sameWorldCurve(fromMin, fromMax, b)).toBe(true);
    expect(sameWorldCurve(fromMin, arch({ start: 2, span: 5, rise: 0.5 }), b)).toBe(false);
    expect(sameWorldCurve(fromMin, arch({ start: 2.5, span: 5 }), b)).toBe(false);
  });
  it('an off-grid arch measured from either end matches in every pose (stations within 1e-9, not exactly)', () => {
    const span = 5 + 1 / 7;
    const fromMin = arch({ start: 1 / 3, span, rise: 0.3 });
    const fromMax = arch({ from: 'max', start: 20 - (1 / 3 + span), span, rise: 0.3 });
    for (const p of POSTURES) for (const r of TURNS) expect(sameWorldCurve(fromMin, fromMax, posed(chiralCurved(p), r)), `${p} ${r}`).toBe(true);
  });

  it.each([2, 3, 39])('a whole-mm notch at %s mm from either end matches in every pose (its rise is half a chord an ulp apart)', (mm) => {
    const a = mm / 25.4;
    const fromMin = arch({ start: a, span: 2, rise: 1 });
    const fromMax = arch({ from: 'max', start: 20 - (a + 2), span: 2, rise: 1 });
    expect(curveKindChoice(fromMin, apron({ length: 20 }))).toBe('notch');
    expect(curveKindChoice(fromMax, apron({ length: 20 }))).toBe('notch');
    const riseOf = (c: Curve) => (c.segments[0] as { rise: number }).rise;
    expect(riseOf(fromMin)).not.toBe(riseOf(fromMax));
    for (const p of POSTURES) for (const r of TURNS) expect(sameWorldCurve(fromMin, fromMax, posed(chiralCurved(p), r)), `${p} ${r}`).toBe(true);
  });

  it('read on the ORIGINAL part (aBoard): an arch on a part that grew past its far end (flat, turn 0: length on +x)', () => {
    const b0 = chiralCurved('flat');
    expect(sameWorldCurve(arch({}), arch({}), { ...b0, length: 24 }, b0)).toBe(true);
    expect(sameWorldCurve(arch({}), arch({ start: 6 }), { ...b0, length: 24 }, b0)).toBe(false);
  });
  it('a bow is read on each part at that part\'s own length', () => {
    const bow = (span: number) => bowCurve({ through: 'thickness', along: 'length', side: 'min', span, rise: 0.5 });
    expect(sameWorldCurve(bow(20), bow(24), { ...b, length: 24 }, b)).toBe(true);
    expect(sameWorldCurve(bow(24), bow(24), { ...b, length: 24 }, b)).toBe(false);
  });
  it('a corner on another corner is not the same', () => {
    const k = (uFrom: 'min' | 'max') => cornerCurve({ through: 'thickness', uFrom, vFrom: 'min', radius: 1 });
    expect(sameWorldCurve(k('min'), k('min'), b)).toBe(true);
    expect(sameWorldCurve(k('min'), k('max'), b)).toBe(false);
  });
});

describe('model-facing paths do not see a widened reading (fu 417: strict)', () => {
  // TODAY's values, captured on the branch before the readers widened (Task 1 changed no curve output): a Bow at a start, a
  // corner at an offset and a MAX-measured Bow short of the edge have no design form, so the part's curves are null/carried.
  const rail = createBoard({ id: 'r', name: 'Rail', length: 19, width: 3.5, thickness: 0.75, material: 'oak' });
  const bowOn = (c: Curve): Board => ({ ...rail, curves: [{ id: 'k0', ...c }] });
  const shiftedBow: Curve = { ...bowCurve({ through: 'thickness', along: 'length', side: 'min', span: 18, rise: 0.25 }), start: [1, 0],
    segments: [{ type: 'line', to: [1, 0.25] }, { type: 'arc', to: [19, 0.25], side: 'right', rise: 0.25 }, { type: 'line', to: [19, 0] }, { type: 'line', to: [1, 0] }] };
  const shiftedCorner: Curve = { through: 'thickness', uFrom: 'min', vFrom: 'min', start: [1, 0],
    segments: [{ type: 'line', to: [2, 0] }, { type: 'arc', to: [1, 1], side: 'left', radius: 1 }, { type: 'line', to: [1, 0] }] };
  const maxShort: Curve = mirrorCurveCut({ id: 'x', ...bowCurve({ through: 'thickness', along: 'length', side: 'min', span: 10, rise: 0.25 }) }, 'length');
  // start 1 over the whole 19in: ran 1in off the far end. Old `bowFields` refused any start; only the `start` clause of worldOf's guard nulls it.
  const shiftedWhole: Curve = { ...shiftedBow, segments: [{ type: 'line', to: [1, 0.25] }, { type: 'arc', to: [20, 0.25], side: 'right', rise: 0.25 }, { type: 'line', to: [20, 0] }, { type: 'line', to: [1, 0] }] };
  it.each([['a shifted Bow', shiftedBow], ['a shifted Bow spanning the whole edge length', shiftedWhole], ['a shifted corner', shiftedCorner], ['a MAX-measured short Bow', maxShort]] as const)(
    '%s has no design form: worldCurves null, its part carried', (_n, c) => {
      expect(worldCurves(bowOn(c))).toBeNull();
      expect(curvesCarried(bowOn(c))).toBe(true);
    });
  it('a whole-edge Bow and a corner at the corner keep their design form', () => {
    const k = cornerCurve({ through: 'thickness', uFrom: 'min', vFrom: 'min', radius: 1 });
    expect(worldCurves(bowOn(bowCurve({ through: 'thickness', along: 'length', side: 'min', span: 19, rise: 0.25 })))).toEqual([{ kind: 'bow', dirs: ['-z', '+y'], values: [0.25] }]);
    expect(worldCurves(bowOn(k))).toEqual([{ kind: 'corner', dirs: ['-x', '-z'], values: [1] }]);
  });
});
