import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { stretchPart } from './stretchPart';
import { chiralPart } from './turnFixtures';
import { cutRegion } from './cuts';
import { holeInstances, holeRegion } from './holes';
import { touchedRegion } from './angleCuts';
import { archCurve, cornerCurve } from './curves';
import { fingerSets } from './boxJoints';
import { builtPath } from './profilePath';
import { profileFaults } from './profiles';
import { unevenBoxDrawer } from './boxJointsUnevenFixtures';
import { flatDocument } from './tree';
import { spanToWorldOffset } from './geometry';
import { IMPERIAL } from '../units/length';
import type { AngleCut, Board, Cut, Dovetail, HoleRow, ProfileCut, ProfileEnd, Span } from './types';

// Every expectation below is computed by hand (parametric-resize spec §5). Dyadic numbers, so `toBe` is exact.

/** A 30 × 3 × 0.75 rail, flat at turn 0: X is its length (far = 'max'), Z its width, Y its thickness. */
const rail = (o: Partial<Board> = {}): Board =>
  createBoard({ name: 'Rail', length: 30, width: 3, thickness: 0.75, position: [0, 0, 0], ...o });
/** A raised 1.5 × 1.5 × 30 leg, upright: Y is its length, from y 4 to 34 (far = 'max'). */
const leg = (o: Partial<Board> = {}): Board =>
  createBoard({ name: 'Leg', length: 30, width: 1.5, thickness: 1.5, posture: 'upright', position: [0, 4, 0], ...o });

const run = (b: Board, k: 0 | 1 | 2, s: number, delta: number) => {
  const before = structuredClone(b);
  const r = stretchPart(b, k, s, delta, IMPERIAL);
  expect(b).toEqual(before); // pure: the input is never mutated
  return r;
};
const ok = (r: ReturnType<typeof stretchPart>): Board => {
  if ('refused' in r) throw new Error(`refused: ${r.refused}`);
  return r;
};
const refused = (r: ReturnType<typeof stretchPart>): string => {
  if (!('refused' in r)) throw new Error('expected a refusal');
  return r.refused;
};

const row = (o: Partial<HoleRow>): HoleRow => ({
  id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min',
  station: 3, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75, ...o,
});
const cut = (o: Partial<Cut>): Cut => ({
  id: 'c', face: 'width', from: 'min', across: 'thickness', offset: 2, width: 2, depth: 0.5, stopMin: 0.25, stopMax: 0.25, ...o,
});
const angle = (o: Partial<AngleCut>): AngleCut => ({
  id: 'a', kind: 'miter', face: 'width', from: 'min', along: 'length', alongFrom: 'min', points: [[28, 0], [30, 0.75]], ...o,
});
const SIDE = { across: 'width', from: 'min' } as const; // runs along the length
const at = (from: 'min' | 'max', a: number): ProfileEnd => ({ side: SIDE, from, at: a });
const profile = (o: Partial<ProfileCut>): ProfileCut => ({
  id: 'p', face: 'max', kind: 'roundover', size: 0.25, facing: 'face', run: { start: at('min', 2), end: at('min', 6) }, ...o,
});

describe('stretchPart: plain', () => {
  it('a 30-long rail at x 0, line 10, grow 6: length 36, same position, every list the same object', () => {
    const b = rail();
    const r = ok(run(b, 0, 10, 6));
    expect(r).not.toBe(b);
    expect(r.length).toBe(36);
    expect(r.width).toBe(3);
    expect(r.thickness).toBe(0.75);
    expect(r.position).toEqual([0, 0, 0]);
    for (const f of ['cuts', 'angleCuts', 'holes', 'curves', 'profiles', 'bands', 'hardware'] as const) expect(r[f]).toBe(b[f]);
    expect('tenons' in r).toBe(false);
    expect('dovetails' in r).toBe(false);
  });
});

describe('stretchPart: refusals', () => {
  it('the line through the thickness', () => {
    expect(refused(run(rail(), 1, 0.375, 1))).toBe('Rail would get thicker — the line runs through its thickness; move the line.');
  });
  it('a leaning part', () => {
    expect(refused(run(leg({ lean: { x: 0.125, z: 0, face: 'width' } }), 1, 14, 6)))
      .toBe("Leg leans, so it can't be stretched — move the line off it.");
  });
  it('a compound end cut', () => {
    const b = rail({ angleCuts: [angle({ face: 'length', from: 'max', along: 'width', points: [[0, 0], [3, 0.5]], across: { rise: 0.25, from: 'min' } })] });
    expect(refused(run(b, 0, 10, 6))).toBe("Rail has a compound end cut, so it can't be stretched — move the line off it.");
  });
  it('a shrink past the far end: too short', () => {
    expect(refused(run(rail(), 0, 28, -4))).toBe('Rail is too short to shrink by 4" at this line.');
  });
  it('a shrink that just reaches the far end is not too short', () => {
    expect(ok(run(rail(), 0, 26, -4)).length).toBe(26);
  });
});

describe('stretchPart: cuts', () => {
  it('a shrink whose band partly overlaps a plain mortise: the cut sentence', () => {
    // Mortise u [12, 16]; line 10, shrink 4: band [10, 14] covers only part of it.
    const m = cut({ face: 'thickness', from: 'max', across: 'width', offset: 12, width: 4, depth: 0.25, stopMin: 1, stopMax: 1 });
    expect(refused(run(rail({ cuts: [m] }), 0, 10, -4))).toBe("Rail's cut crosses the stretch line — move the line.");
  });
});

describe('stretchPart: holes', () => {
  it('near row (station 3): the same object', () => {
    const h = row({ station: 3 });
    expect(ok(run(rail({ holes: [h] }), 0, 10, 6)).holes[0]).toBe(h);
  });
  it('far row (station 25 from min): station 31', () => {
    expect(ok(run(rail({ holes: [row({ station: 25 })] }), 0, 10, 6)).holes).toEqual([row({ station: 31 })]);
  });
  it('a row spanning 8–14 (pitch 3) the line runs between: re-laid by whole pitches (fu 546), else refused naming the pitch', () => {
    expect(ok(run(rail({ holes: [row({ station: 8, count: 3, pitch: 3 })] }), 0, 10, 6)).holes).toEqual([row({ station: 8, count: 5, pitch: 3 })]);
    expect(refused(run(rail({ holes: [row({ station: 8, count: 3, pitch: 3 })] }), 0, 10, 4)))
      .toBe("Rail's hole row crosses the stretch line — stretch by a whole number of its 3\" pitch, or move the line.");
  });
  it('a row bored into the max end face: the same object', () => {
    const h = row({ face: 'length', from: 'max', depth: 1, along: 'width', station: 1.5, acrossFrom: 'min', inset: 0.375 });
    expect(ok(run(rail({ holes: [h] }), 0, 10, 6)).holes[0]).toBe(h);
  });
  it('untouched rows keep their objects, in order', () => {
    const near = row({ id: 'n', station: 3 });
    const far = row({ id: 'f', station: 25 });
    const r = ok(run(rail({ holes: [near, far] }), 0, 10, 6));
    expect(r.holes[0]).toBe(near);
    expect(r.holes[1]).toEqual(row({ id: 'f', station: 31 }));
  });
});

describe('stretchPart: a raised leg, features stored from either end (Review Focus 2)', () => {
  // Leg at y 4..34, line at y 14: u = 10, grow 6. Near features keep their distance to y 4, far to the top.
  it('mortises: near stays, far moves, whichever end they are stored from', () => {
    const nearPos = cut({ id: 'np', offset: 2, width: 2 }); // u [2, 4], offset from min
    const farPos = cut({ id: 'fp', offset: 24, width: 3 }); // u [24, 27]
    const stopped = { face: 'width', from: 'min', across: 'length', offset: 0.5, width: 0.5 } as const;
    const nearStop = cut({ id: 'ns', ...stopped, stopMin: 2, stopMax: 26 }); // u [2, 4], its far stop from max
    const farStop = cut({ id: 'fs', ...stopped, stopMin: 24, stopMax: 3 }); // u [24, 27]
    const r = ok(run(leg({ cuts: [nearPos, farPos, nearStop, farStop] }), 1, 14, 6));
    expect(r.length).toBe(36);
    expect(r.position).toEqual([0, 4, 0]);
    expect(r.cuts[0]).toBe(nearPos);
    expect(r.cuts[1]).toEqual(cut({ id: 'fp', offset: 30, width: 3 }));
    expect(r.cuts[2]).toEqual(cut({ id: 'ns', ...stopped, stopMin: 2, stopMax: 32 }));
    expect(r.cuts[3]).toEqual(cut({ id: 'fs', ...stopped, stopMin: 30, stopMax: 3 }));
  });
  it('hole rows: near stays, far moves, whichever end they are stored from', () => {
    const nearMin = row({ id: 'a', face: 'width', inset: 0.75, alongFrom: 'min', station: 3 }); // u 3
    const nearMax = row({ id: 'b', face: 'width', inset: 0.75, alongFrom: 'max', station: 27 }); // u 3
    const farMin = row({ id: 'c', face: 'width', inset: 0.75, alongFrom: 'min', station: 25 }); // u 25
    const farMax = row({ id: 'd', face: 'width', inset: 0.75, alongFrom: 'max', station: 5 }); // u 25
    const r = ok(run(leg({ holes: [nearMin, nearMax, farMin, farMax] }), 1, 14, 6));
    expect(r.holes[0]).toBe(nearMin);
    expect(r.holes[1]).toEqual({ ...nearMax, station: 33 });
    expect(r.holes[2]).toEqual({ ...farMin, station: 31 });
    expect(r.holes[3]).toBe(farMax);
  });
});

describe('stretchPart: angle cuts', () => {
  it('an end miter at the max end stored from min: points shifted by 6', () => {
    const r = ok(run(rail({ angleCuts: [angle({})] }), 0, 10, 6));
    expect(r.angleCuts).toEqual([angle({ points: [[34, 0], [36, 0.75]] })]);
  });
  it('an end miter at the min end stored from max: points shifted by 6 (near, measured from the moving end)', () => {
    const r = ok(run(rail({ angleCuts: [angle({ alongFrom: 'max' })] }), 0, 10, 6));
    expect(r.angleCuts).toEqual([angle({ alongFrom: 'max', points: [[34, 0], [36, 0.75]] })]);
  });
  it('an end miter at the max end stored from max: the same object', () => {
    const a = angle({ alongFrom: 'max', points: [[0, 0.75], [2, 0]] }); // u [28, 30]
    expect(ok(run(rail({ angleCuts: [a] }), 0, 10, 6)).angleCuts[0]).toBe(a);
  });
  it('a full-length edge chamfer through d is a prism along it: the same object, the part grows (Ruling 2)', () => {
    const ch = angle({ kind: 'chamfer', face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', points: [[0, 0.25], [0.25, 0]] });
    const r = ok(run(rail({ angleCuts: [ch] }), 0, 10, 6));
    expect(r.angleCuts[0]).toBe(ch);
    expect(r.length).toBe(36);
  });
  it('a full-length taper crosses', () => {
    const t = angle({ kind: 'taper', from: 'max', points: [[0, 0], [30, 1]] });
    expect(refused(run(rail({ angleCuts: [t] }), 0, 10, 6))).toBe("Rail's taper crosses the stretch line — move the line.");
  });
});

describe('stretchPart: curves', () => {
  const arch = (from: 'min' | 'max', start: number, span: number) =>
    ({ id: 'cv', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from, start, span, rise: 1 }) });
  it('an arch wholly past the line (from min) is shifted', () => {
    const r = ok(run(rail({ curves: [arch('min', 20, 6)] }), 0, 10, 6));
    expect(r.curves).toEqual([{ id: 'cv', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [26, 0],
      segments: [{ type: 'arc', to: [32, 0], side: 'left', rise: 1 }, { type: 'line', to: [26, 0] }] }]);
  });
  it('an arch wholly before the line, stored from max, is shifted (its numbers are measured from the moving end)', () => {
    const r = ok(run(rail({ curves: [arch('max', 22, 4)] }), 0, 10, 6)); // u [4, 8]
    expect(r.curves).toEqual([{ id: 'cv', through: 'thickness', uFrom: 'max', vFrom: 'min', start: [28, 0],
      segments: [{ type: 'arc', to: [32, 0], side: 'left', rise: 1 }, { type: 'line', to: [28, 0] }] }]);
  });
  it('an arch wholly before the line, stored from min: the same object', () => {
    const c = arch('min', 2, 6);
    expect(ok(run(rail({ curves: [c] }), 0, 10, 6)).curves[0]).toBe(c);
  });
  it('an arch spanning the line crosses', () => {
    expect(refused(run(rail({ curves: [arch('min', 8, 4)] }), 0, 10, 6))).toBe("Rail's curve crosses the stretch line — move the line.");
  });
  it('a curve through d is a prism along it: the same object, the part grows (Ruling 2)', () => {
    const c = { id: 'cc', ...cornerCurve({ through: 'length', uFrom: 'min', vFrom: 'min', radius: 0.25 }) };
    const r = ok(run(rail({ curves: [c] }), 0, 10, 6));
    expect(r.curves[0]).toBe(c);
    expect(r.length).toBe(36);
  });
});

describe('stretchPart: profiles', () => {
  it('a stopped run with both stations near: the same object', () => {
    const p = profile({});
    expect(ok(run(rail({ profiles: [p] }), 0, 10, 6)).profiles[0]).toBe(p);
  });
  it('its end station far (from min): at + 6; its near start untouched', () => {
    const p = profile({ run: { start: at('min', 2), end: at('min', 20) } });
    const r = ok(run(rail({ profiles: [p] }), 0, 10, 6));
    expect(r.profiles).toEqual([profile({ run: { start: at('min', 2), end: at('min', 26) } })]);
    expect((r.profiles[0]!.run as { start: ProfileEnd }).start).toBe((p.run as { start: ProfileEnd }).start);
  });
  it('a near station stored from max: at + 6', () => {
    const p = profile({ run: { start: at('max', 25), end: at('max', 28) } }); // u 5 and 2
    expect(ok(run(rail({ profiles: [p] }), 0, 10, 6)).profiles).toEqual([profile({ run: { start: at('max', 31), end: at('max', 34) } })]);
  });
  it('a loop and through ends: the same objects', () => {
    const loop = profile({ id: 'l', run: { loop: true } });
    const thru = profile({ id: 't', run: { start: { side: SIDE, through: 'min' }, end: { side: SIDE, through: 'max' } } });
    const r = ok(run(rail({ profiles: [loop, thru] }), 0, 10, 6));
    expect(r.profiles[0]).toBe(loop);
    expect(r.profiles[1]).toBe(thru);
  });
  it('a station on a side running along another dimension: the same object', () => {
    const end = { across: 'length', from: 'max' } as const; // the max end's side, runs along the width
    const p = profile({ run: { start: { side: end, from: 'min', at: 0.5 }, end: { side: end, from: 'min', at: 2.5 } } });
    expect(ok(run(rail({ profiles: [p] }), 0, 10, 6)).profiles[0]).toBe(p);
  });
  it('shrink: a far station moves back, a station inside the removed band crosses', () => {
    // Line 10, shrink 4: band [10, 14].
    const far = profile({ run: { start: at('min', 2), end: at('min', 20) } });
    expect(ok(run(rail({ profiles: [far] }), 0, 10, -4)).profiles).toEqual([profile({ run: { start: at('min', 2), end: at('min', 16) } })]);
    const inside = profile({ run: { start: at('min', 2), end: at('min', 12) } });
    expect(refused(run(rail({ profiles: [inside] }), 0, 10, -4))).toBe("Rail's profile crosses the stretch line — move the line.");
  });
  it('a part with curves and a Stopped profile refuses whole (fu 550: only station-free runs pass)', () => {
    const c = { id: 'cv', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 2, span: 4, rise: 1 }) };
    expect(refused(run(rail({ curves: [c], profiles: [profile({})] }), 0, 10, 6)))
      .toBe("Rail has curves and a Stopped profile, so it can't be stretched — move the line off it.");
    // One End to end end and one station is still a station run.
    const half = profile({ run: { start: { side: SIDE, through: 'min' }, end: at('min', 6) } });
    expect(refused(run(rail({ curves: [c], profiles: [half] }), 0, 10, 6)))
      .toBe("Rail has curves and a Stopped profile, so it can't be stretched — move the line off it.");
  });
});

describe('stretchPart: a curved part with a station-free profile (fu 550)', () => {
  // A 10 × 6 top, flat at turn 0 at the origin: X is its length (u), Z its width (v). Four 2" corner arcs, and an All
  // round roundover on the top face. Expectations are computed HERE from the original path: every vertex past the line
  // on d moves by δ, every other vertex stays (a stretch is a rigid move of the far side plus a longer straight run).
  const corners = (r: number) => (['min', 'max'] as const).flatMap((u) => (['min', 'max'] as const).map((v) =>
    ({ id: `c${u}${v}`, ...cornerCurve({ through: 'thickness', uFrom: u, vFrom: v, radius: r }) })));
  const loop = profile({ id: 'l', run: { loop: true } });
  const top = (o: Partial<Board> = {}): Board =>
    createBoard({ name: 'Top', length: 10, width: 6, thickness: 0.75, position: [0, 0, 0], curves: corners(2), profiles: [loop], ...o });
  type V = readonly [number, number];
  const verts = (b: Board, p: ProfileCut): V[] => builtPath(b, p)!.chords.flatMap((c) => [c.a as V, c.b as V]);
  /** The original path's vertices with the far side moved: index `i` (0 = u, 1 = v), line `x`, a grow by `delta`; on a
   *  shrink the removed band is [x, x − δ], and a vertex past it moves back by |δ|. */
  const moved = (vs: V[], i: 0 | 1, x: number, delta: number): V[] =>
    vs.map((v) => (v[i]! > x + Math.max(0, -delta) - 1e-9 && v[i]! > x + 1e-9
      ? (i === 0 ? [v[0] + delta, v[1]] : [v[0], v[1] + delta]) : v) as V);
  const close = (a: V[], b: V[]) => {
    expect(a.length).toBe(b.length);
    a.forEach((v, j) => { expect(v[0]).toBeCloseTo(b[j]![0], 9); expect(v[1]).toBeCloseTo(b[j]![1], 9); });
  };

  it('grow along the length: the curves follow their side, the profile is the same object, the path is the original moved', () => {
    const b = top();
    const r = ok(run(b, 0, 5, 2));
    expect(r.length).toBe(12);
    expect(r.profiles).toBe(b.profiles);
    close(verts(r, loop), moved(verts(b, loop), 0, 5, 2));
  });
  it('grow along the width', () => {
    const b = top();
    const r = ok(run(b, 2, 3, 1.5));
    expect(r.width).toBe(7.5);
    close(verts(r, loop), moved(verts(b, loop), 1, 3, 1.5));
  });
  it('shrink along the length and along the width, inside the straight run', () => {
    const b = top();
    const r = ok(run(b, 0, 3, -2)); // band [3, 5]: the arcs sit in [0, 2] and [8, 10]
    expect(r.length).toBe(8);
    close(verts(r, loop), moved(verts(b, loop), 0, 3, -2));
    const w = ok(run(b, 2, 2.5, -1)); // band [2.5, 3.5]
    expect(w.width).toBe(5);
    close(verts(w, loop), moved(verts(b, loop), 1, 2.5, -1));
  });
  it('a shrink removing the whole straight run between two arcs: the arcs meet, the zero chord drops, no fault', () => {
    const b = top();
    const r = ok(run(b, 2, 2, -2)); // band [2, 4] on the width: the 2" arcs at each width end now meet
    expect(r.width).toBe(4);
    /** The moved vertices without the chords the shrink collapsed to a point (vertices come in chord pairs). */
    const dropZero = (v: V[]): V[] => v.flatMap((a, j) =>
      j % 2 === 0 && Math.hypot(a[0] - v[j + 1]![0], a[1] - v[j + 1]![1]) > 1e-9 ? [a, v[j + 1]!] : []);
    const want = dropZero(moved(verts(b, loop), 1, 2, -2));
    expect(want.length).toBeLessThan(verts(b, loop).length); // the case really collapses a chord
    close(verts(r, loop), want);
    expect(profileFaults(r, loop)).toEqual([]);
  });
  it('an arch stored from the fixed end, past the line, is shifted, and the path follows it', () => {
    // u [5, 7.5] on the width-min side, stored from min: its numbers must gain δ (corner arcs, stored from their own end,
    // need nothing; this one is what exercises the curves' rebase under a profile).
    const arch = { id: 'cv', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 5, span: 2.5, rise: 0.5 }) };
    const b = top({ curves: [...corners(2), arch] });
    const r = ok(run(b, 0, 3, 2));
    expect(r.curves[4]!.start).toEqual([7, 0]);
    close(verts(r, loop), moved(verts(b, loop), 0, 3, 2));
  });
  it('an End to end run on a curved part passes as the same object', () => {
    const thru = profile({ id: 't', run: { start: { side: SIDE, through: 'min' }, end: { side: SIDE, through: 'max' } } });
    const b = top({ profiles: [thru] });
    const r = ok(run(b, 0, 5, 2));
    expect(r.profiles[0]).toBe(thru);
    close(verts(r, thru), moved(verts(b, thru), 0, 5, 2));
  });
  it('a curve crossing the line still refuses first, with its own sentence', () => {
    expect(refused(run(top(), 0, 1, 2))).toBe("Top's curve crosses the stretch line — move the line.");
  });
});

describe('stretchPart: round tenons', () => {
  const tenons = [{ id: 't1', end: 'min' as const, diameter: 0.5, length: 1 }, { id: 't2', end: 'max' as const, diameter: 0.5, length: 1 }];
  it('tenons on both ends, the line between: the same tenons object', () => {
    const b = rail({ tenons });
    expect(ok(run(b, 0, 10, 6)).tenons).toBe(b.tenons);
  });
  it('the line inside a tenon zone crosses', () => {
    expect(refused(run(rail({ tenons }), 0, 29.5, 6))).toBe("Rail's round tenon crosses the stretch line — move the line.");
  });
  it('a tenoned part spanning on its width: the centred sentence', () => {
    expect(refused(run(rail({ tenons }), 2, 1.5, 1)))
      .toBe("Rail's round tenon is centred on its section, so it can't be stretched across it — move the line off it.");
  });
});

describe('stretchPart: dovetails and box joints', () => {
  const dovetails: Dovetail[] = [{ id: 'dv', dim: 'length', end: 'max', role: 'tails', count: 2, slope: 8, pin: 0.25, depth: 0.75 }];
  it('dovetails: the line outside the zone passes, the same object', () => {
    const b = rail({ dovetails });
    expect(ok(run(b, 0, 10, 6)).dovetails).toBe(b.dovetails);
  });
  it('dovetails: the line in the zone', () => {
    expect(refused(run(rail({ dovetails }), 0, 29.5, 6))).toBe('Rail has dovetails across the stretch line — move the line.');
  });
  it('dovetails: d is J (fu 547 R1): passes alone, the entries the SAME object (stretchPlan holds the mate gate)', () => {
    const b = rail({ dovetails });
    const r = ok(run(b, 2, 1.5, 1));
    expect(r.dovetails).toBe(b.dovetails);
    expect(r.width).toBe(b.width + 1);
  });

  // A 30 × 5 × 0.75 rail, notched at its max end: five 1-wide segments across the width, notches at [1, 2] and [3, 4].
  const notch = (id: string, offset: number): Cut =>
    ({ id, face: 'length', from: 'max', across: 'thickness', offset, width: 1, depth: 0.75, stopMin: 0, stopMax: 0 });
  const boxed = () => rail({ width: 5, cuts: [notch('n1', 1), notch('n2', 3)] });
  it('the fixture is a finger set', () => {
    expect(fingerSets(boxed()).map((f) => [f.dim, f.end, f.depth])).toEqual([['length', 'max', 0.75]]);
  });
  it('box joints: the line outside the zone passes, the notches follow the far end', () => {
    const b = boxed();
    const r = ok(run(b, 0, 10, 6));
    expect(r.cuts[0]).toBe(b.cuts[0]);
    expect(r.cuts[1]).toBe(b.cuts[1]);
    expect(cutRegion(r, r.cuts[0]!).length).toEqual([35.25, 36]);
    expect(fingerSets(r).map((f) => [f.dim, f.end, f.depth])).toEqual([['length', 'max', 0.75]]);
  });
  it('box joints: the line in the zone', () => {
    expect(refused(run(boxed(), 0, 29.5, 6))).toBe('Rail has box joints across the stretch line — move the line.');
  });
  it('box joints: a shrink whose band meets the zone gets the box-joint sentence, not the cut one (corner joints first)', () => {
    expect(refused(run(boxed(), 0, 28, -1.5))).toBe('Rail has box joints across the stretch line — move the line.');
  });
  it('box joints: d is J (fu 547 residue R1): the set re-laid over the grown width, its finger at the far (+Z) edge kept', () => {
    // 5 → 6 wide: six 1-wide segments, a finger at the max edge, so notches at [0, 1], [2, 3], [4, 5].
    const r = ok(run(boxed(), 2, 2.5, 1));
    expect(r.width).toBe(6);
    // Ids and order counted from the stored J min (the rail is not mirrored): n1, n2, then the added n2~1.
    expect(r.cuts.map((c) => [c.id, ...cutRegion(r, c).width])).toEqual([['n1', 0, 1], ['n2', 2, 3], ['n2~1', 4, 5]]);
    expect(fingerSets(r).map((f) => [f.layout.count, f.fingerAtMin])).toEqual([[6, false]]);
  });
  it('box joints: a part jointed on both dims refuses a line along either set\'s J (conservative: fu 882 B-1 reads corner cuts across ends)', () => {
    // The rail's width-max end notched too: fifteen notches 1 wide along the length, 1/2 deep, every other segment from 1.
    const side = Array.from({ length: 15 }, (_, i): Cut =>
      ({ id: `w${i}`, face: 'width', from: 'max', across: 'thickness', offset: 1 + 2 * i, width: 1, depth: 0.5, stopMin: 0, stopMax: 0 }));
    const b = rail({ width: 5, cuts: [notch('n1', 1), notch('n2', 3), ...side] });
    expect(fingerSets(b).map((f) => [f.dim, f.end])).toEqual([['length', 'max'], ['width', 'max']]);
    expect(refused(run(b, 2, 2.5, 1))).toBe('Rail has box joints across the stretch line — move the line.');
  });
  it('box joints: d is J, a shrink to four fingers plans (5 → 4 wide; fu 489)', () => {
    expect(fingerSets(ok(run(boxed(), 2, 2.5, -1))).map((f) => f.layout.count)).toEqual([4]);
  });
  it('box joints: d is J, a shrink to fewer than four fingers refuses (5 → 3 wide; fu 489)', () => {
    expect(refused(run(boxed(), 2, 2.5, -2))).toBe('Rail would be too short for its box joints — shrink less, or Box joint the corners again with narrower fingers.');
  });
});

describe('stretchPart: a part turned 180 (far === min)', () => {
  // chiralPart('flat') at turn 180, min corner at 0: X runs along its length REVERSED, so world x = L − u, and the world
  // +X end is the part's MIN end. Line at x 10 (u 10).
  const world = (b: Board, s: Span): Span => {
    const w = spanToWorldOffset(b, 0, s);
    return [w[0] + b.position[0], w[1] + b.position[0]];
  };
  const holeSpan = (b: Board, r: HoleRow): Span => holeRegion(holeInstances(b, r)[0]!).length;
  const holed = (o: Partial<Board> = {}) => ({
    ...chiralPart('flat'), rotation: 180 as const, position: [0, 0, 0] as [number, number, number],
    holes: [
      row({ id: 'nMax', face: 'thickness', alongFrom: 'max', station: 2, inset: 3 }), // u 18, world 2
      row({ id: 'fMin', face: 'thickness', alongFrom: 'min', station: 3, inset: 3 }), // u 3, world 17
      row({ id: 'nMin', face: 'thickness', alongFrom: 'min', station: 18, inset: 3 }), // u 18, world 2
      row({ id: 'fMax', face: 'thickness', alongFrom: 'max', station: 17, inset: 3 }), // u 3, world 17
    ],
    angleCuts: [angle({ alongFrom: 'max', points: [[18, 0], [20, 0.75]] })], // u [0, 2], world [18, 20]
    ...o,
  });

  it('grow 6: near spans stay, far spans move +6 in the world', () => {
    const b = holed();
    const r = ok(run(b, 0, 10, 6));
    expect(r.length).toBe(26);
    expect(r.position).toEqual([0, 0, 0]);
    const cutW = (x: Board) => x.cuts.map((c) => world(x, cutRegion(x, c).length));
    expect(cutW(b)).toEqual([[15.25, 16], [12, 18], [5, 20]]);
    expect(cutW(r)).toEqual([[21.25, 22], [18, 24], [5, 26]]); // c1, c2 far; c3 crosses and grows
    const holeW = (x: Board) => x.holes.map((h) => world(x, holeSpan(x, h)));
    expect(holeW(b)).toEqual([[1.875, 2.125], [16.875, 17.125], [1.875, 2.125], [16.875, 17.125]]);
    expect(holeW(r)).toEqual([[1.875, 2.125], [22.875, 23.125], [1.875, 2.125], [22.875, 23.125]]);
    expect(r.holes[1]).toBe(b.holes[1]); // far, stored from the (moving) min end
    expect(r.holes[3]).toEqual({ ...b.holes[3], station: 23 }); // far, stored from the fixed max end
    expect(r.holes[2]).toEqual({ ...b.holes[2], station: 24 }); // near, stored from the moving min end
    expect(r.holes[0]).toBe(b.holes[0]);
    expect(world(b, touchedRegion(b, b.angleCuts[0]!)!.length)).toEqual([18, 20]);
    expect(world(r, touchedRegion(r, r.angleCuts[0]!)!.length)).toEqual([24, 26]);
    expect(r.angleCuts[0]!.points).toEqual([[24, 0], [26, 0.75]]);
  });

  it('shrink 4: band [6, 10]; a far row moves −4 in the world, a near row stays, one inside the band crosses', () => {
    const near = row({ id: 'n', face: 'thickness', alongFrom: 'min', station: 15, inset: 3 }); // u 15, world 5
    const far = row({ id: 'f', face: 'thickness', alongFrom: 'min', station: 3, inset: 3 }); // u 3, world 17
    const b = { ...chiralPart('flat'), rotation: 180 as const, position: [0, 0, 0] as [number, number, number], cuts: [], holes: [near, far] };
    const r = ok(run(b, 0, 10, -4));
    expect(r.length).toBe(16);
    expect(r.holes[0]).toEqual({ ...near, station: 11 });
    expect(r.holes[1]).toBe(far);
    expect(world(r, holeSpan(r, r.holes[0]!))).toEqual([4.875, 5.125]);
    expect(world(r, holeSpan(r, r.holes[1]!))).toEqual([12.875, 13.125]);
    const inBand = row({ id: 'x', face: 'thickness', alongFrom: 'min', station: 8, inset: 3 }); // u 8
    expect(refused(run({ ...b, holes: [inBand] }, 0, 10, -4))).toBe("Chiral's hole row crosses the stretch line — move the line.");
  });
});

// Uneven corners (spec §4.4): `stretchPart` is unchanged code; a taller part's set with plain wood beyond refuses a line on J
// the same way, and a line along its length behaves as for any set.
describe('stretchPart: an uneven Front\'s finger set (uneven corners)', () => {
  const front = () => flatDocument(unevenBoxDrawer()).boards.find((b) => b.name === 'Front')!;
  it('the fixture is a set with a span at each end', () => {
    expect(fingerSets(front()).map((f) => [f.dim, f.end, f.span])).toEqual([['length', 'min', [0.5, 5.75]], ['length', 'max', [0.5, 5.75]]]);
  });
  it('a line along J (fu 547 residue): in the plain wood below, the sets follow (far); in the span, re-laid; above, kept (near)', () => {
    const spans = (y: number, delta: number) => fingerSets(ok(run(front(), 1, y, delta))).map((f) => [f.span, f.layout.count]);
    expect(spans(-0.25, 1)).toEqual([[[1.5, 6.75], 7], [[1.5, 6.75], 7]]);
    expect(spans(2.5, 1.5)).toEqual([[[0.5, 7.25], 9], [[0.5, 7.25], 9]]);
    expect(spans(5.5, 1)).toEqual([[[0.5, 5.75], 7], [[0.5, 5.75], 7]]);
  });
  it('a line along J: a span-read set with an even new count refuses; a shrink running out of the span refuses', () => {
    expect(refused(run(front(), 1, 2.5, 0.75))).toBe("Front's box joints need an odd number of fingers at its uneven corner — stretch by a finger more or less, or move the line.");
    // The span ends at y 5.25 (part-local 5.75): the band [5.0, 5.5] runs past it into the plain wood above.
    expect(refused(run(front(), 1, 5, -0.5))).toBe('Front has box joints across the stretch line — move the line.');
  });
  it('a line along the length outside both zones passes, the set still has its span; one in a zone refuses', () => {
    const out = ok(run(front(), 0, 6, 2));
    expect(fingerSets(out).map((f) => [f.end, f.span])).toEqual([['min', [0.5, 5.75]], ['max', [0.5, 5.75]]]);
    expect(refused(run(front(), 0, 12.75, 2))).toBe('Front has box joints across the stretch line — move the line.');
  });
});

describe('rectangular tenons and mortises (apron tenons spec §6): a spanning part carrying either refuses whole', () => {
  const M = { id: 'm', face: 'width' as const, from: 'max' as const, along: 'length' as const, alongFrom: 'min' as const, station: 25, acrossFrom: 'min' as const,
    inset: 0.75, long: 1.5, short: 0.25, depth: 1 };
  const RT = { id: 'rt', end: 'max' as const, length: 1, width: 2, widthFrom: 'min' as const, widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min' as const, thicknessInset: 0.25 };

  it('stretch refuses through a mortised leg, wherever the mortise is (near, far or across the line)', () => {
    // The leg runs y 4 to 34; its mortise sits at y 29. A line at y 10 (the mortise far), at y 29 (across), at y 33 (near).
    for (const y of [10, 29, 33]) {
      expect(refused(run(leg({ mortises: [M] }), 1, y, 2))).toBe("Leg has mortises, so it can't be stretched — move the line off it.");
    }
  });

  it('stretch refuses through a tenoned rail; the same rail without its tenon stretches', () => {
    expect(refused(run(rail({ rectTenons: [RT] }), 0, 15, 2))).toBe("Rail has tenons, so it can't be stretched — move the line off it.");
    expect(ok(run(rail(), 0, 15, 2)).length).toBe(32);
  });

  it('the order: after a compound end cut, before too short', () => {
    // Too short (a 40" shrink of a 30" rail) and tenoned: the tenon sentence first.
    expect(refused(run(rail({ rectTenons: [RT] }), 0, 15, -40))).toBe("Rail has tenons, so it can't be stretched — move the line off it.");
  });
});

describe('splined miters (spec §9): a spanning slotted part refuses whole', () => {
  const SLOT = { id: 's1', end: 'max' as const, stationFrom: 'min' as const, station: 1, long: 2, insetFrom: 'min' as const, inset: 0.5, short: 0.125, depth: 0.25 };
  const WORDS = "Rail has splined miters, so it can't be stretched — move the line off it.";
  it('refuses wherever the line is; the same rail without slots stretches', () => {
    for (const s of [5, 15, 25]) expect(refused(run(rail({ miterSlots: [SLOT] }), 0, s, 2))).toBe(WORDS);
    expect(ok(run(rail(), 0, 15, 2)).length).toBe(32);
  });
  it('the order: before too short', () => {
    expect(refused(run(rail({ miterSlots: [SLOT] }), 0, 15, -40))).toBe(WORDS);
  });
});

describe('biscuited miters (biscuits spec §9): a spanning slotted part refuses in biscuit words', () => {
  const SLOT = { id: 's1', end: 'max' as const, stationFrom: 'min' as const, station: 1, long: 2, insetFrom: 'min' as const, inset: 0.5, short: 0.125, depth: 0.25 };
  it('every slot a biscuit slot reads biscuited; mixed names both', () => {
    expect(refused(run(rail({ miterSlots: [{ ...SLOT, biscuit: '10' }] }), 0, 15, 2))).toBe("Rail has biscuited miters, so it can't be stretched — move the line off it.");
    expect(refused(run(rail({ miterSlots: [SLOT, { ...SLOT, id: 's2', biscuit: '10' }] }), 0, 15, 2))).toBe("Rail has splined and biscuited miters, so it can't be stretched — move the line off it.");
  });
});

// fu 546 (stretch hole rows design R1–R4): a row along the stretched dimension, the line between two of its bores, re-laid at its
// pitch: every hole keeps its place in the wood (near fixed, far moving with the far end), the gap filled or closed by whole pitches.
describe('stretchPart: a hole row re-laid at its pitch (fu 546)', () => {
  const pins = (o: Partial<HoleRow> = {}) => row({ id: 'p', station: 3, count: 5, pitch: 2, ...o }); // u 3, 5, 7, 9, 11
  /** Each bore's centre on the part's length, in the world (X; the rails here sit at x 0). */
  const centres = (b: Board) => holeInstances(b, b.holes[0]!).map((h) => { const s = spanToWorldOffset(b, 0, holeRegion(h).length); return (s[0] + s[1]) / 2 + b.position[0]; }).sort((a, c) => a - c);
  it('grow 6 (three pitches) at line 10: count 8, station kept; the far hole lands at u 17', () => {
    const r = ok(run(rail({ holes: [pins()] }), 0, 10, 6));
    expect(r.holes).toEqual([pins({ count: 8 })]);
    expect(centres(r)).toEqual([3, 5, 7, 9, 11, 13, 15, 17]);
  });
  it('stored from the moving end (alongFrom max, station 19: u 11 … 3): count 8, station kept', () => {
    const r = ok(run(rail({ holes: [pins({ alongFrom: 'max', station: 19 })] }), 0, 10, 6));
    expect(r.holes).toEqual([pins({ alongFrom: 'max', station: 19, count: 8 })]);
  });
  it('shrink 4 (two pitches) at line 10, band [10, 14] holding the bores at 11 and 13: count 6, station kept', () => {
    const r = ok(run(rail({ holes: [pins({ count: 8 })] }), 0, 10, -4)); // u 3 … 17
    expect(r.holes).toEqual([pins({ count: 6 })]); // u 3 … 13: 15 and 17 moved to 11 and 13
  });
  it('a shrink that removes a row\'s last bores: count 4, the near ones kept', () => {
    const r = ok(run(rail({ holes: [pins()] }), 0, 10, -4)); // band [10, 14] holds only u 11
    expect(r.holes).toEqual([pins({ count: 4 })]);
  });
  it('a shrink that removes a row\'s FIRST bores, stored from the fixed end: the first far bore becomes the station', () => {
    // u 11 … 19 (station 11, count 5); band [10, 14] holds 11 and 13; 15, 17, 19 move to 11, 13, 15
    const r = ok(run(rail({ holes: [pins({ station: 11 })] }), 0, 10, -4));
    expect(r.holes).toEqual([pins({ station: 11, count: 3 })]);
  });
  it('a turned part (rotation 180: its min end moves): re-laid the same, in its own frame', () => {
    const near = pins({ station: 11, count: 5 }); // u 11 … 19, world 19 … 11 on a 30-long part turned 180 (world = 30 − u)
    const b = { ...chiralPart('flat'), rotation: 180 as const, position: [0, 0, 0] as [number, number, number], cuts: [], holes: [near] };
    const L = b.length;
    const r = ok(run(b, 0, L - 14, 4)); // the line between world 13 and 15 (u 17 and 15)
    const w = centres;
    expect(w(r)).toEqual([...w(b).filter((x) => x < L - 14), ...w(b).filter((x) => x > L - 14).map((x) => x + 4), L - 14 + 1, L - 14 + 3].sort((a, c) => a - c));
    expect(r.holes[0]!.count).toBe(7);
  });
  it('a stretch that is not a whole number of pitches: refused, the pitch named', () => {
    expect(refused(run(rail({ holes: [pins()] }), 0, 10, 5)))
      .toBe("Rail's hole row crosses the stretch line — stretch by a whole number of its 2\" pitch, or move the line.");
  });
  it('a re-lay past HOLE_COUNT_MAX refuses (the loader would drop the row); one landing exactly on it passes (fu 546 review)', () => {
    const fine = (count: number) => pins({ station: 1, count, pitch: 1 / 16, diameter: 1 / 32 }); // u 1, 1 1/16, …
    const at = 7.28125; // between the bores at 7 1/4 and 7 5/16
    expect(refused(run(rail({ length: 40, holes: [fine(500)] }), 0, at, 1 / 4))).toBe("Rail's hole row would have more than 500 holes — stretch it less, or move the line.");
    expect(ok(run(rail({ length: 40, holes: [fine(496)] }), 0, at, 1 / 4)).holes[0]!.count).toBe(500);
  });
  it('a metric pitch an imperial fraction cannot reach is named in millimetres too (fu 546 review)', () => {
    const mm32 = 32 / 25.4;
    expect(refused(run(rail({ length: 40, holes: [pins({ station: 3, count: 5, pitch: mm32 })] }), 0, 3 + 1.5 * mm32, 1)))
      .toBe("Rail's hole row crosses the stretch line — stretch by a whole number of its 1-1/4\" (32 mm) pitch, or move the line.");
  });
  it('a line through a bore: the old sentence (only moving the line helps)', () => {
    expect(refused(run(rail({ holes: [pins()] }), 0, 9, 6))).toBe("Rail's hole row crosses the stretch line — move the line.");
  });
  it('a row ACROSS the stretched dimension whose bores the line cuts: the old sentence', () => {
    expect(refused(run(rail({ holes: [pins({ along: 'width', station: 0.5, count: 2, pitch: 1, alongFrom: 'min', inset: 10, acrossFrom: 'min', face: 'thickness' })] }), 0, 10, 6)))
      .toBe("Rail's hole row crosses the stretch line — move the line.");
  });
});
