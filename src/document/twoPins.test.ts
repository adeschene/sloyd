import { describe, expect, it } from 'vitest';
import type { Board, HoleRow, Mortise, RectTenon, SloydDocument } from './types';
import { createBoard, flatDocument, type FlatDocument } from './document';
import { tenonPinAxis, tenonPinFaults, tenonPinHoles } from './rectTenons';
import { MIN_PIN_SKIN, mirrorMortise, mortisePinAxis, mortisePinFaults, mortisePinHoles } from './mortises';
import type { Hole } from './holes';
import { geometryKey, partGeometry } from './bodies';
import { pinHoles } from './drawbore';
import { drawbore as drawboreOf, mortiseJoints, type MortiseJoint } from './mortiseJoints';
import { toWorld } from './snapPoints';
import { worldParts } from './tree';
import { applyApronPlan } from './apronTenonsFixture';
import { placedTwiceTableDocument } from './apronLooseFixture';
import { apronPlan, defaultTenon, defaultTenonLength, defaultTenonOffset, defaultTop } from './aprons';
import { mortiseLine, mortiseTenonKeyText, mortiseText, mortisePinFaultText, pinCoverNote, pinKept, rectTenonLine, rectTenonText, tenonPinFaultText } from './rectTenonText';
import { IMPERIAL } from '../units/length';

// Two drawbore pins per tenon (spec 2026-12-13-sloyd-two-pins-design.md, fu 1063): the bores (T3), the pair faults (T4), the
// recogniser (T5) and the words (T9). Fixtures as drawborePins.test.ts'.

/** An apron 10 × 3 × 3/4 with a 1"-long 2 × 1/4 tenon at its max end: section width [0.5, 2.5], thickness [0.25, 0.5], shoulder x 9. */
const TENON: RectTenon = { id: 't', end: 'max', length: 1, width: 2, widthFrom: 'min', widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
const apron = (t: Partial<RectTenon> = {}, over: Partial<Board> = {}) => {
  const tenon = { ...TENON, ...t };
  return { b: createBoard({ name: 'Apron', length: 10, width: 3, thickness: 0.75, rectTenons: [tenon], ...over }), t: tenon };
};
const PIN = { pinDiameter: 0.25, pinAt: 0.5 };
/** A 20 × 1-1/2 × 1-1/2 leg with a 2 × 1/4 × 1 deep mortise in its width-min face, centred at length 10 (long span 9..11). */
const MORTISE: Mortise = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1 };
const MPIN = { pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min' as const };
const leg = (m: Partial<Mortise> = {}, over: Partial<Board> = {}) => {
  const mortise = { ...MORTISE, ...m } as Mortise;
  return { b: createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [mortise], ...over }), m: mortise };
};

describe('T3: a pair is two bores of one row, index 0 (the − side) and 1 (the + side)', () => {
  it('a tenon: two bores pinOffset ∓ s/2 across the width, away from widthFrom; the axis bore at the pair\'s centre', () => {
    const { b, t } = apron({ ...PIN, pinSpacing: 1 });
    const hs = tenonPinHoles(b, t);
    expect(hs.map((h) => [h.row, h.index, h.centre])).toEqual([['pin:t', 0, [9.5, 1, 0.25]], ['pin:t', 1, [9.5, 2, 0.25]]]);
    expect(tenonPinAxis(b, t)!.centre).toEqual([9.5, 1.5, 0.25]);
    // widthFrom max: + runs toward width min, so index 0 (the − side) is now the HIGHER y; the pair sits in the same place.
    const flipped = apron({ ...PIN, pinSpacing: 1, widthFrom: 'max' });
    expect(tenonPinHoles(flipped.b, flipped.t).map((h) => h.centre[1])).toEqual([2, 1]);
    // An offset moves the pair's centre; one pin is one bore, index 0, exactly the axis bore.
    const off = apron({ ...PIN, pinSpacing: 0.5, pinOffset: 0.25 });
    expect(tenonPinHoles(off.b, off.t).map((h) => h.centre[1])).toEqual([1.5, 2]);
    const one = apron(PIN);
    expect(tenonPinHoles(one.b, one.t)).toEqual([tenonPinAxis(one.b, one.t)]);
    expect(tenonPinHoles(apron().b, TENON)).toEqual([]);
  });

  it('a mortise: two bores pinOffset ∓ s/2 along the long span, away from alongFrom; mirrorMortise swaps them, the pair stays', () => {
    const { b, m } = leg({ ...MPIN, pinSpacing: 1 });
    const hs = mortisePinHoles(b, m);
    expect(hs.map((h) => [h.row, h.index, h.centre])).toEqual([['pin:m', 0, [9.5, 0.5, 0]], ['pin:m', 1, [10.5, 0.5, 0]]]);
    expect(mortisePinAxis(b, m)!.centre).toEqual([10, 0.5, 0]);
    const mm = mirrorMortise(m, 'length');
    expect(new Set(mortisePinHoles(b, mm).map((h) => h.centre[0]))).toEqual(new Set([9.5, 10.5]));
    const one = leg(MPIN);
    expect(mortisePinHoles(one.b, one.m)).toEqual([mortisePinAxis(one.b, one.m)]);
  });

  it('pinHoles emits both bores of a clean pair, after the cam pairing (no mate), and neither of a faulted one', () => {
    const a = apron({ ...PIN, pinSpacing: 1 }).b;
    expect(pinHoles(a).map((h) => `${h.row}#${h.index}`)).toEqual(['pin:t#0', 'pin:t#1']);
    expect(partGeometry(a).holes.map((h) => `${h.row}#${h.index}`)).toEqual(['pin:t#0', 'pin:t#1']);
    expect(partGeometry(a).holes.every((h) => h.mate === undefined)).toBe(true);
    const l = leg({ ...MPIN, pinSpacing: 1 }).b;
    expect(partGeometry(l).holes.map((h) => `${h.row}#${h.index}`)).toEqual(['pin:m#0', 'pin:m#1']);
    // Crowded: one decider judges the pair, so neither bore is drawn.
    expect(pinHoles(apron({ ...PIN, pinSpacing: 0.25 }).b)).toEqual([]);
    expect(pinHoles(leg({ ...MPIN, pinSpacing: 0.25 }).b)).toEqual([]);
  });

  it('geometryKey carries pinSpacing (a spacing-only edit never serves a stale bore)', () => {
    expect(geometryKey(apron({ ...PIN, pinSpacing: 1 }).b)).not.toBe(geometryKey(apron(PIN).b));
    expect(geometryKey(apron({ ...PIN, pinSpacing: 1 }).b)).not.toBe(geometryKey(apron({ ...PIN, pinSpacing: 0.75 }).b));
    expect(geometryKey(leg({ ...MPIN, pinSpacing: 1 }).b)).not.toBe(geometryKey(leg(MPIN).b));
    const c = (s: number) => partGeometry(leg({ ...MPIN, pinSpacing: s }).b).holes.map((h) => h.centre[0]);
    expect(c(1)).toEqual([9.5, 10.5]);
    expect(c(0.75)).toEqual([9.625, 10.375]);
  });
});

describe('T4: the pair faults', () => {
  const tf = (over: Partial<RectTenon>) => { const { b, t } = apron({ ...PIN, ...over }); return tenonPinFaults(b, t); };
  const mf = (over: Partial<Mortise>) => { const { b, m } = leg({ ...MPIN, ...over }); return mortisePinFaults(b, m); };

  it('crowded: s < d + MIN_PIN_SKIN on both halves; exactly at the bound is clean; the slack is 1e-9 on the clean side', () => {
    const bound = 0.25 + MIN_PIN_SKIN;
    expect(bound).toBe(0.3125);
    for (const f of [(s: number) => tf({ pinSpacing: s }), (s: number) => mf({ pinSpacing: s })]) {
      expect(f(bound)).toEqual([]);
      expect(f(bound + 1 / 1024)).toEqual([]);
      expect(f(bound - 1 / 1024)).toEqual(['crowded']);
      expect(f(bound - 1e-10)).toEqual([]);
      expect(f(bound - 2e-9)).toEqual(['crowded']);
      // Bores that overlap are still `crowded` (alone: a pair's sibling is never `meets`).
      expect(f(0.1)).toEqual(['crowded']);
    }
    // One pin is never crowded.
    expect(tf({})).toEqual([]);
    expect(mf({})).toEqual([]);
  });

  it('too-wide for a pair: s + d ≥ the flat run (2"), the pair does not fit even centred; off-centre is then not told', () => {
    for (const f of [(o: Partial<RectTenon & Mortise>) => tf(o), (o: Partial<RectTenon & Mortise>) => mf(o)]) {
      expect(f({ pinSpacing: 1.75 })).toEqual(['too-wide']);
      expect(f({ pinSpacing: 1.75 - 1 / 1024 })).toEqual([]);
      expect(f({ pinSpacing: 1.75 + 1 / 1024, pinOffset: 0.5 })).toEqual(['too-wide']);
    }
    // A round-ended mortise / round-edged tenon: the flat run is long − short (1.75) / width − thickness (1.75).
    expect(mf({ pinSpacing: 1.5, ends: 'round' })).toEqual(['too-wide']);
    expect(mf({ pinSpacing: 1.5 - 1 / 1024, ends: 'round' })).toEqual([]);
    expect(tf({ pinSpacing: 1.5, ends: 'round' })).toEqual(['too-wide']);
  });

  it('off-centre for a pair: |o| + s/2 + r ≥ half the flat run, either sign; the single-pin rule unchanged', () => {
    for (const f of [(o: Partial<RectTenon & Mortise>) => tf(o), (o: Partial<RectTenon & Mortise>) => mf(o)]) {
      // s = 1, r = 1/8: the bound on |o| is 1 − 1/2 − 1/8 = 3/8.
      expect(f({ pinSpacing: 1, pinOffset: 0.374 })).toEqual([]);
      expect(f({ pinSpacing: 1, pinOffset: -0.374 })).toEqual([]);
      expect(f({ pinSpacing: 1, pinOffset: 0.375 })).toEqual(['off-centre']);
      expect(f({ pinSpacing: 1, pinOffset: -0.375 })).toEqual(['off-centre']);
      // One pin at the same offset is well inside.
      expect(f({ pinOffset: 0.375 })).toEqual([]);
      expect(f({ pinOffset: 0.875 })).toEqual(['off-centre']);
    }
  });

  it('a malformed spacing leaves nothing to judge (a hand-built object; the loader never makes one)', () => {
    expect(tf({ pinSpacing: NaN })).toContain('leaves-tenon');
    expect(mf({ pinSpacing: Infinity })).toContain('leaves-mortise');
    expect(pinHoles(leg({ ...MPIN, pinSpacing: -1 }).b)).toEqual([]);
  });

  describe('meets on the corner leg: each bore against every bore of every OTHER pinned mortise, never its own sibling', () => {
    /** The front mortise (bored along the thickness) and a side mortise in the thickness-min face at the same station, its pin
     *  bored along the width through the front pin's line (drawborePins.test.ts' corner). */
    const SIDE: Mortise = { id: 's', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 1, long: 2, short: 0.25, depth: 0.25 };
    const corner = (front: Partial<Mortise>, side: Partial<Mortise>) => {
      const m = { ...MORTISE, ...MPIN, inset: 1.125, depth: 0.75, ...front } as Mortise;
      const s = { ...SIDE, ...MPIN, pinAt: 0.125 + 1 / 32, pinDiameter: 0.0625, ...side } as Mortise;
      return { b: createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [m, s] }), m, s };
    };

    it('the front pair (9.5, 10.5) clears a centred side pin; moved onto the pair\'s SECOND bore, both report meets', () => {
      const clear = corner({ pinSpacing: 1 }, {});
      expect(mortisePinFaults(clear.b, clear.m)).toEqual([]);
      expect(mortisePinFaults(clear.b, clear.s)).toEqual([]);
      const hit = corner({ pinSpacing: 1 }, { pinOffset: 0.5 });
      expect(mortisePinFaults(hit.b, hit.m)).toEqual(['meets']);
      expect(mortisePinFaults(hit.b, hit.s)).toEqual(['meets']);
      // And on the FIRST bore.
      const first = corner({ pinSpacing: 1 }, { pinOffset: -0.5 });
      expect(mortisePinFaults(first.b, first.s)).toEqual(['meets']);
      expect(mortisePinFaults(first.b, first.m)).toEqual(['meets']);
    });

    it('the other feature a pair too: the side pair\'s second bore meets the front single pin', () => {
      const p = corner({}, { pinSpacing: 0.5, pinOffset: -0.25 });   // side bores at 9.5 and 10.0
      expect(mortisePinFaults(p.b, p.m)).toEqual(['meets']);
      expect(mortisePinFaults(p.b, p.s)).toEqual(['meets']);
    });

    it('a hole on one bore\'s line: meets, judged bore by bore', () => {
      const hole: HoleRow = { id: 'h', face: 'width', from: 'max', diameter: 0.0625, depth: 1.5, along: 'length', alongFrom: 'min', station: 10.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.15625 };
      const one = corner({}, {});
      const b = createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [{ ...one.m }], holes: [hole] });
      expect(mortisePinFaults(b, one.m)).toEqual([]);
      const pair = { ...one.m, pinSpacing: 1 };
      expect(mortisePinFaults({ ...b, mortises: [pair] }, pair)).toEqual(['meets']);
    });
  });
});

// ---- T5: the recogniser on real seated joints, a mirrored copy included ----

const addFrontApron = (d: SloydDocument, ids: [string, string]) => {
  const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, d.units) };
  const offset = defaultTenonOffset(d, ids, base);
  const p = apronPlan(d, ids, { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) });
  if (typeof p === 'string') throw new Error(p);
  return applyApronPlan(d, p);
};
/** The legs and front apron in a definition placed plain AND mirrored (i1, i2), every stored tenon and mortise pinned. */
const mirroredPinned = (tp: Partial<RectTenon>, mp: Partial<Mortise>): FlatDocument => {
  const d0 = placedTwiceTableDocument(0, true);
  const ids = (n: string) => worldParts(d0).find((b) => b.name === n && b.id.startsWith('i1/'))!.id;
  const d = addFrontApron(d0, [ids('Front left'), ids('Front right')]);
  const def = d.definitions[0]!;
  const boards = (def.boards as Board[]).map((b) => ({ ...b,
    ...(b.rectTenons ? { rectTenons: b.rectTenons.map((t) => ({ ...t, ...tp })) } : {}),
    ...(b.mortises ? { mortises: b.mortises.map((m) => ({ ...m, ...mp })) } : {}) }));
  return flatDocument({ ...d, definitions: [{ ...def, boards }] });
};
const halves = (f: FlatDocument, j: MortiseJoint) => {
  const a = f.boards[j.tenonPart]!, b = f.boards[j.mortisePart]!;
  return { a, b, t: a.rectTenons!.find((x) => x.id === j.tenon)!, m: b.mortises!.find((x) => x.id === j.mortise)! };
};
const drawbore = (f: FlatDocument, j: MortiseJoint) => { const { a, t, b, m } = halves(f, j); return drawboreOf(a, t, b, m); };
const TP = { pinDiameter: 0.25, pinAt: 0.25 };
const MP = { pinDiameter: 0.25, pinAt: 0.25 + 1 / 16, pinFrom: 'min' as const };

const W = (b: Board, p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
const sub = (p: readonly number[], q: readonly number[]) => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
const dotp = (p: readonly number[], q: readonly number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;
const unitv = (p: readonly number[]) => { const l = Math.hypot(p[0]!, p[1]!, p[2]!); return p.map((x) => x / l); };
const axisOf = (b: Board, h: Hole) => ({ p: W(b, h.centre), d: unitv(sub(W(b, [h.centre[0] + h.bit[0], h.centre[1] + h.bit[1], h.centre[2] + h.bit[2]]), W(b, h.centre))) });
/** How far tenon bore `th`'s axis misses mortise bore `mh`'s, square to them, once the draw (toward the tenon's shoulder) is taken off. */
const miss = (a: Board, t: RectTenon, th: Hole, b: Board, mh: Hole, draw: number) => {
  const T = axisOf(a, th), M = axisOf(b, mh);
  const v = sub(T.p, M.p);
  const along = dotp(v, M.d);
  const out = unitv(sub(W(a, [t.end === 'max' ? 1 : 0, 0, 0]), W(a, [t.end === 'max' ? 0 : 1, 0, 0])));
  const off = [0, 1, 2].map((i) => v[i]! - along * M.d[i]! + draw * out[i]!);
  return Math.hypot(off[0]!, off[1]!, off[2]!);
};

describe('T5: the recogniser reads a pair by its centre and its spacing', () => {
  it('both halves pairs alike: drawbored in BOTH copies (plain and mirrored); every drawn tenon bore lies on a drawn mortise bore, as a SET', () => {
    const f = mirroredPinned({ ...TP, pinSpacing: 1 }, { ...MP, pinSpacing: 1 });
    const js = mortiseJoints(f);
    expect(js).toHaveLength(4);
    expect(new Set(js.map((j) => f.boards[j.tenonPart]!.id.split('/')[0]))).toEqual(new Set(['i1', 'i2']));
    let crossed = 0;
    for (const j of js) {
      expect(drawbore(f, j)).toEqual({ state: 'drawbored', draw: 1 / 16 });
      const { a, t, b, m } = halves(f, j);
      const ths = partGeometry(a).holes.filter((h) => h.row === `pin:${t.id}`);
      const mhs = partGeometry(b).holes.filter((h) => h.row === `pin:${m.id}`);
      expect([ths.length, mhs.length]).toEqual([2, 2]);
      for (const th of ths) {
        const on = mhs.filter((mh) => miss(a, t, th, b, mh, 1 / 16) < 1e-9);
        expect(on).toHaveLength(1);
        if (on[0]!.index !== th.index) crossed += 1;
      }
    }
    // The fixture exercises index 0 of one half meeting index 1 of the other (never compared by index).
    expect(crossed).toBeGreaterThan(0);
  });

  it('a spacing mismatch reads misaligned: a pair against one pin (either way round), or two pairs spaced apart differently', () => {
    const run = (tp: Partial<RectTenon>, mp: Partial<Mortise>) => { const f = mirroredPinned({ ...TP, ...tp }, { ...MP, ...mp }); return mortiseJoints(f).map((j) => drawbore(f, j)); };
    const mis = Array(4).fill({ state: 'misaligned' });
    expect(run({ pinSpacing: 1 }, {})).toEqual(mis);
    expect(run({}, { pinSpacing: 1 })).toEqual(mis);
    expect(run({ pinSpacing: 1 }, { pinSpacing: 0.75 })).toEqual(mis);
    // Within 1e-9 agrees.
    expect(run({ pinSpacing: 1 }, { pinSpacing: 1 + 1e-10 })).toEqual(Array(4).fill({ state: 'drawbored', draw: 1 / 16 }));
  });
});

describe('T9: the words', () => {
  // Copy review fu 1061 (1): an off-centre bore says WHICH way, by its own sign in its own half's `+` frame (away from `widthFrom` /
  // `alongFrom`), in the stagger's words; a stagger on the same line keeps its own direction.
  it('an off-centre bore names the edge or end it is toward, and each flag flips it', () => {
    const t = (o: Partial<RectTenon>) => rectTenonText(apron({ ...PIN, ...o }).b, apron({ ...PIN, ...o }).t, IMPERIAL, false);
    expect(t({ pinOffset: 0.25 })).toMatch(/, bored for a 1\/4" pin 1\/2" from the shoulder, 1\/4" off centre toward the width max side$/);
    expect(t({ pinOffset: -0.25 })).toMatch(/1\/4" off centre toward the width min side$/);
    expect(t({ pinOffset: 0.25, widthFrom: 'max' })).toMatch(/1\/4" off centre toward the width min side$/);
    expect(t({ pinOffset: 0.25, pinSpacing: 1, pinStagger: -0.125 }))
      .toMatch(/the farther one toward the width min side, 1\/4" off centre toward the width max side$/);
    const m = (o: Partial<Mortise>) => { const l = leg({ ...MPIN, ...o }); return mortiseText(l.m, IMPERIAL, l.b, false); };
    expect(m({ pinOffset: 0.25 })).toMatch(/, bored through for a 1\/4" pin 1\/2" in from the face, 1\/4" off centre toward the length max end$/);
    expect(m({ pinOffset: -0.25 })).toMatch(/1\/4" off centre toward the length min end$/);
    expect(m({ pinOffset: 0.25, alongFrom: 'max' })).toMatch(/1\/4" off centre toward the length min end$/);
    expect(m({ pinOffset: 0.25, pinSpacing: 1, pinStagger: -0.125 }))
      .toMatch(/the farther one toward the length min end, 1\/4" off centre toward the length max end$/);
    expect(t({})).not.toMatch(/off centre/);
    expect(m({})).not.toMatch(/off centre/);
  });
  it('a pair reads "two <d> pins <s> apart, <at> ..." on the tenon line, the mortise line and the Plans joint line', () => {
    const a = apron({ ...PIN, pinSpacing: 1 }), l = leg({ ...MPIN, pinSpacing: 1 });
    expect(rectTenonText(a.b, a.t, IMPERIAL)).toBe('Tenon 1/4" × 2", 1" long — length includes it, bored for two 1/4" pins 1" apart, 1/2" from the shoulder');
    expect(mortiseText(l.m, IMPERIAL, l.b)).toMatch(/, bored through for two 1\/4" pins 1" apart, 1\/2" in from the face$/);
    const key = mortiseTenonKeyText(a.b, a.t, l.b, l.m, null, IMPERIAL, { state: 'drawbored', draw: 1 / 16 });
    expect(key).toContain('bored for two 1/4" pins 1" apart, 1/2" from the shoulder');
    expect(key).toContain('bored through for two 1/4" pins 1" apart, 1/2" in from the face');
    // An offset pair and a stopped pair.
    const o = leg({ ...MPIN, pinSpacing: 1, pinOffset: 0.25, pinDepth: 1 });
    expect(mortiseText(o.m, IMPERIAL, o.b)).toMatch(/, bored for two 1\/4" pins 1" apart, 1\/2" in from the face, 1\/4" off centre toward the length max end, stopped 1" deep from/);
    // One pin keeps its words.
    expect(rectTenonText(apron(PIN).b, { ...TENON, ...PIN }, IMPERIAL)).toContain('bored for a 1/4" pin 1/2" from the shoulder');
  });

  it('a pair\'s fault notes name the spacing where it is the cause; crowded on both halves', () => {
    const crowded = apron({ ...PIN, pinSpacing: 0.25 });
    expect(rectTenonLine(crowded.b, crowded.t, IMPERIAL)).toContain('The two pins are too close together — set them farther apart.');
    const wide = leg({ ...MPIN, pinSpacing: 1.75 });
    expect(mortiseLine(wide.b, wide.m, IMPERIAL)).toContain("The two pins don't fit along the mortise — set them closer together, or choose a smaller pin.");
    expect(tenonPinFaultText('too-wide', true)).toBe("The two pins don't fit across the tenon — set them closer together, or choose a smaller pin.");
    expect(tenonPinFaultText('too-wide')).toBe('The pin is too fat for the tenon — choose a smaller pin.');
    expect(mortisePinFaultText('crowded', true)).toBe(tenonPinFaultText('crowded', true));
    expect(mortisePinFaultText('off-centre', true)).toContain('set the pins closer together');
    expect(pinKept(['x'], true)).toBe("x The pins' bores aren't drawn until they are fixed.");
    expect(pinKept(['x'])).toBe("x The pin's bore isn't drawn until it is fixed.");
    expect(pinCoverNote('Apron', 'Side', true)).toBe("The pins' entries are under Apron. The pins' far ends come out under Side.");
  });
});
