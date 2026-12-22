import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, DocumentError, createBoard, createDocument, migrateDocument } from './document';
import { mortiseValues, sameMortise } from './mortises';
import { rectTenonValues, sameRectTenon } from './rectTenons';
import type { Board, Mortise, RectTenon } from './types';

/** Schema 57 (drawbore pins spec D1, D10, fu 711): a rect tenon's `pinDiameter`/`pinAt` and a mortise's `pinDiameter`/`pinAt`/
 *  `pinFrom`. All keys of a group or none; a partial or malformed group drops the ENTRY (the wedge rule); the keys are written last. */
const TENON = {
  id: 't1', end: 'max', length: 1.5, width: 3, widthFrom: 'min', widthInset: 1, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.25,
  ends: 'round',
} as const satisfies RectTenon;
const MORTISE = {
  id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 1, acrossFrom: 'min', inset: 0.5, long: 3, short: 0.5,
  depth: 1.5, material: 'maple',
} as const satisfies Mortise;
const TENON_PIN = { pinDiameter: 0.25, pinAt: 0.625 };
const MORTISE_PIN = { pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'max' };

const raw = (over: object, version = CURRENT_VERSION) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, ...over }));
const part = (over: object) => ({ ...createBoard({ id: 'b1', name: 'Leg', material: 'oak', length: 20, width: 3, thickness: 3 }), ...over });
const load = (over: { t?: object; m?: object }, version = CURRENT_VERSION) =>
  migrateDocument(raw({ boards: [part({ rectTenons: [{ ...TENON, ...over.t }], mortises: [{ ...MORTISE, ...over.m }] })] }, version));
const tenonOf = (d: ReturnType<typeof migrateDocument>) => (d.boards[0] as Board).rectTenons?.[0];
const mortiseOf = (d: ReturnType<typeof migrateDocument>) => (d.boards[0] as Board).mortises?.[0];

describe('schema 57: drawbore pins on a rect tenon and a mortise (fu 711)', () => {
  it('both groups round-trip exactly, the pin keys written LAST (after `ends` on a tenon, `material` on a mortise)', () => {
    const d = load({ t: TENON_PIN, m: MORTISE_PIN });
    expect(tenonOf(d)).toEqual({ ...TENON, ...TENON_PIN });
    expect(mortiseOf(d)).toEqual({ ...MORTISE, ...MORTISE_PIN });
    const tk = Object.keys(tenonOf(d)!);
    const mk = Object.keys(mortiseOf(d)!);
    expect(tk.slice(-3)).toEqual(['ends', 'pinDiameter', 'pinAt']);
    expect(mk.slice(-4)).toEqual(['material', 'pinDiameter', 'pinAt', 'pinFrom']);
    // and again through a second load: the stored form is a fixed point
    expect(JSON.stringify(migrateDocument(JSON.parse(JSON.stringify(d))))).toBe(JSON.stringify(d));
  });
  it('pinFrom min loads as min', () => {
    expect(mortiseOf(load({ m: { ...MORTISE_PIN, pinFrom: 'min' } }))!.pinFrom).toBe('min');
  });
  it('an absent group writes no key', () => {
    const d = load({});
    for (const k of ['pinDiameter', 'pinAt']) expect(k in tenonOf(d)!, k).toBe(false);
    for (const k of ['pinDiameter', 'pinAt', 'pinFrom']) expect(k in mortiseOf(d)!, k).toBe(false);
  });
  it.each([
    ['no pinAt', { pinDiameter: 0.25 }],
    ['no pinDiameter', { pinAt: 0.5 }],
    ['a zero diameter', { ...TENON_PIN, pinDiameter: 0 }],
    ['a negative diameter', { ...TENON_PIN, pinDiameter: -0.25 }],
    ['a NaN diameter', { ...TENON_PIN, pinDiameter: NaN }],
    ['a string diameter', { ...TENON_PIN, pinDiameter: '1/4' }],
    ['a zero pinAt', { ...TENON_PIN, pinAt: 0 }],
    ['a negative pinAt', { ...TENON_PIN, pinAt: -0.5 }],
    ['a NaN pinAt', { ...TENON_PIN, pinAt: NaN }],
    ['an infinite pinAt', { ...TENON_PIN, pinAt: Infinity }],
  ])('a tenon with %s is dropped; the mortise kept', (_, t) => {
    // NaN and Infinity cannot survive JSON, so these go straight to the loader (a hand-built object, as an import's parse never makes).
    const d = migrateDocument({ ...createDocument('T'), boards: [part({ rectTenons: [{ ...TENON, ...t }], mortises: [{ ...MORTISE }] })] });
    expect(tenonOf(d)).toBeUndefined();
    expect(mortiseOf(d)).toEqual(MORTISE);
  });
  it.each([
    ['no pinFrom', { pinDiameter: 0.25, pinAt: 0.5 }],
    ['no pinAt', { pinDiameter: 0.25, pinFrom: 'min' }],
    ['no pinDiameter', { pinAt: 0.5, pinFrom: 'min' }],
    ['only pinFrom', { pinFrom: 'min' }],
    ['a zero diameter', { ...MORTISE_PIN, pinDiameter: 0 }],
    ['a negative diameter', { ...MORTISE_PIN, pinDiameter: -0.25 }],
    ['a NaN diameter', { ...MORTISE_PIN, pinDiameter: NaN }],
    ['a string diameter', { ...MORTISE_PIN, pinDiameter: '1/4' }],
    ['a zero pinAt', { ...MORTISE_PIN, pinAt: 0 }],
    ['a NaN pinAt', { ...MORTISE_PIN, pinAt: NaN }],
    ['a pinFrom of x', { ...MORTISE_PIN, pinFrom: 'x' }],
    ['a null pinFrom', { ...MORTISE_PIN, pinFrom: null }],
  ])('a mortise with %s is dropped; the tenon kept', (_, m) => {
    const d = migrateDocument({ ...createDocument('T'), boards: [part({ rectTenons: [{ ...TENON }], mortises: [{ ...MORTISE, ...m }] })] });
    expect(mortiseOf(d)).toBeUndefined();
    expect(tenonOf(d)).toEqual(TENON);
  });
  it('a v56 file (no pins) loads and saves at the current version (59), byte for byte as the same file at 57', () => {
    const a = load({}, 56);
    expect(CURRENT_VERSION).toBe(88);
    expect(a.version).toBe(88);
    expect(JSON.stringify(a)).toBe(JSON.stringify(load({}, 57)));
  });
  it('a file at 60 is refused (the gate: a 56 build refused a 57 file the same way)', () => {
    expect(() => load({ t: TENON_PIN, m: MORTISE_PIN }, 88)).toThrow(DocumentError);
    expect(() => load({}, 88)).toThrow(/newer version of Sloyd/i);
  });
  it("the values strings: a pin-free entry's string is unchanged, and each pin key tells two entries apart", () => {
    const { id: _t, ...t } = { ...TENON };
    const { id: _m, ...m } = { ...MORTISE };
    expect(rectTenonValues(t)).toBe('max|1.5|3|min|1|0.5|min|0.25|ends=round');
    expect(mortiseValues(m)).toBe('width|min|length|min|1|min|0.5|3|0.5|1.5|undefined|undefined|undefined|material=maple');
    expect(rectTenonValues({ ...t, ...TENON_PIN })).toBe('max|1.5|3|min|1|0.5|min|0.25|ends=round|pinDiameter=0.25|pinAt=0.625');
    expect(mortiseValues({ ...m, ...MORTISE_PIN } as Omit<Mortise, 'id'>))
      .toBe('width|min|length|min|1|min|0.5|3|0.5|1.5|undefined|undefined|undefined|material=maple|pinDiameter=0.25|pinAt=0.5|pinFrom=max');
    expect(sameRectTenon(t, { ...t, ...TENON_PIN })).toBe(false);
    expect(sameRectTenon({ ...t, ...TENON_PIN }, { ...t, ...TENON_PIN, pinAt: 0.5 })).toBe(false);
    const pinned = { ...m, ...MORTISE_PIN } as Omit<Mortise, 'id'>;
    expect(sameMortise(pinned, { ...pinned, pinFrom: 'min' })).toBe(false);
    expect(sameMortise(m, pinned)).toBe(false);
  });
});

describe('schema 57: a drawbore pin\'s offset (D11): `pinOffset`, part of its pin group', () => {
  it('round-trips exactly on both, written LAST (after the group); a negative offset is a real one', () => {
    const d = load({ t: { ...TENON_PIN, pinOffset: -0.5 }, m: { ...MORTISE_PIN, pinOffset: 0.75 } });
    expect(tenonOf(d)).toEqual({ ...TENON, ...TENON_PIN, pinOffset: -0.5 });
    expect(mortiseOf(d)).toEqual({ ...MORTISE, ...MORTISE_PIN, pinOffset: 0.75 });
    expect(Object.keys(tenonOf(d)!).slice(-3)).toEqual(['pinDiameter', 'pinAt', 'pinOffset']);
    expect(Object.keys(mortiseOf(d)!).slice(-4)).toEqual(['pinDiameter', 'pinAt', 'pinFrom', 'pinOffset']);
    expect(JSON.stringify(migrateDocument(JSON.parse(JSON.stringify(d))))).toBe(JSON.stringify(d));
  });
  it('a pin without one writes no key', () => {
    const d = load({ t: TENON_PIN, m: MORTISE_PIN });
    expect('pinOffset' in tenonOf(d)!).toBe(false);
    expect('pinOffset' in mortiseOf(d)!).toBe(false);
  });
  it.each([
    ['without the group', { pinOffset: 0.5 }],
    ['with a partial group', { pinDiameter: 0.25, pinOffset: 0.5 }],
    ['zero (never written)', { ...TENON_PIN, pinOffset: 0 }],
    ['minus zero', { ...TENON_PIN, pinOffset: -0 }],
    ['NaN', { ...TENON_PIN, pinOffset: NaN }],
    ['infinite', { ...TENON_PIN, pinOffset: -Infinity }],
    ['a string', { ...TENON_PIN, pinOffset: '1/2' }],
    ['null', { ...TENON_PIN, pinOffset: null }],
  ])('a tenon whose pinOffset is %s is dropped; the mortise kept', (_, t) => {
    const d = migrateDocument({ ...createDocument('T'), boards: [part({ rectTenons: [{ ...TENON, ...t }], mortises: [{ ...MORTISE }] })] });
    expect(tenonOf(d)).toBeUndefined();
    expect(mortiseOf(d)).toEqual(MORTISE);
  });
  it.each([
    ['without the group', { pinOffset: 0.5 }],
    ['with a partial group', { pinDiameter: 0.25, pinAt: 0.5, pinOffset: 0.5 }],
    ['zero (never written)', { ...MORTISE_PIN, pinOffset: 0 }],
    ['minus zero', { ...MORTISE_PIN, pinOffset: -0 }],
    ['NaN', { ...MORTISE_PIN, pinOffset: NaN }],
    ['infinite', { ...MORTISE_PIN, pinOffset: Infinity }],
    ['a string', { ...MORTISE_PIN, pinOffset: '1/2' }],
  ])('a mortise whose pinOffset is %s is dropped; the tenon kept', (_, m) => {
    const d = migrateDocument({ ...createDocument('T'), boards: [part({ rectTenons: [{ ...TENON }], mortises: [{ ...MORTISE, ...m }] })] });
    expect(mortiseOf(d)).toBeUndefined();
    expect(tenonOf(d)).toEqual(TENON);
  });
  it('the values strings tell an offset apart (the field tables carry it: copy, compare, geometryKey)', () => {
    const { id: _t, ...t } = { ...TENON, ...TENON_PIN };
    const { id: _m, ...m } = { ...MORTISE, ...MORTISE_PIN } as Mortise;
    expect(rectTenonValues({ ...t, pinOffset: 0.5 })).toBe('max|1.5|3|min|1|0.5|min|0.25|ends=round|pinDiameter=0.25|pinAt=0.625|pinOffset=0.5');
    expect(sameRectTenon(t, { ...t, pinOffset: 0.5 })).toBe(false);
    expect(sameMortise(m, { ...m, pinOffset: 0.5 })).toBe(false);
    expect(sameMortise({ ...m, pinOffset: 0.5 }, { ...m, pinOffset: -0.5 })).toBe(false);
  });
});

describe('schema 57: a stopped pin\'s pinDepth on a mortise (stopped pin spec S1, S2, fu 1058; no bump)', () => {
  it('round-trips exactly, written after pinOffset (the last key); absent loads as no key (right through)', () => {
    const d = load({ m: { ...MORTISE_PIN, pinOffset: 0.5, pinDepth: 2 } });
    expect(mortiseOf(d)).toEqual({ ...MORTISE, ...MORTISE_PIN, pinOffset: 0.5, pinDepth: 2 });
    expect(Object.keys(mortiseOf(d)!).slice(-2)).toEqual(['pinOffset', 'pinDepth']);
    expect(JSON.stringify(migrateDocument(JSON.parse(JSON.stringify(d))))).toBe(JSON.stringify(d));
    // Without an offset, right after pinFrom.
    expect(Object.keys(mortiseOf(load({ m: { ...MORTISE_PIN, pinDepth: 2 } }))!).slice(-2)).toEqual(['pinFrom', 'pinDepth']);
    expect('pinDepth' in mortiseOf(load({ m: MORTISE_PIN }))!).toBe(false);
  });
  it('the field tables carry it: a different depth is a different mortise, an absent one differs from any', () => {
    const a = { ...MORTISE, ...MORTISE_PIN, pinDepth: 2 } as Mortise;
    expect(sameMortise(a, { ...a })).toBe(true);
    expect(sameMortise(a, { ...a, pinDepth: 2.0625 })).toBe(false);
    const { pinDepth: _p, ...through } = a;
    expect(sameMortise(a, through)).toBe(false);
    expect(mortiseValues(a)).toContain('pinDepth=2');
  });
  it('malformed drops the ENTRY: without the group, not a number, zero, negative, non-finite', () => {
    for (const m of [{ pinDepth: 2 }, { ...MORTISE_PIN, pinDepth: '2' }, { ...MORTISE_PIN, pinDepth: 0 }, { ...MORTISE_PIN, pinDepth: -0 },
      { ...MORTISE_PIN, pinDepth: -1 }, { ...MORTISE_PIN, pinDepth: null }, { ...MORTISE_PIN, pinDepth: true }]) {
      expect(mortiseOf(load({ m })), JSON.stringify(m)).toBeUndefined();
    }
    // Non-finite never survives JSON; given raw it drops too.
    const d = migrateDocument({ ...raw({}), boards: [part({ mortises: [{ ...MORTISE, ...MORTISE_PIN, pinDepth: Infinity }] })] });
    expect((d.boards[0] as Board).mortises).toBeUndefined();
    // A depth past the part is WELL-FORMED (the pin decider's `breaks-out` notes it): kept.
    expect(mortiseOf(load({ m: { ...MORTISE_PIN, pinDepth: 10 } }))!.pinDepth).toBe(10);
  });
});

describe('schema 58: a PAIR of pins, `pinSpacing` on both halves (two pins spec T1, T2, fu 1063)', () => {
  it('round-trips exactly on both, written LAST (after pinOffset on a tenon, after pinDepth on a mortise); absent writes no key', () => {
    const d = load({ t: { ...TENON_PIN, pinOffset: -0.5, pinSpacing: 1.25 }, m: { ...MORTISE_PIN, pinOffset: 0.75, pinDepth: 2, pinSpacing: 1.25 } });
    expect(tenonOf(d)).toEqual({ ...TENON, ...TENON_PIN, pinOffset: -0.5, pinSpacing: 1.25 });
    expect(mortiseOf(d)).toEqual({ ...MORTISE, ...MORTISE_PIN, pinOffset: 0.75, pinDepth: 2, pinSpacing: 1.25 });
    expect(Object.keys(tenonOf(d)!).slice(-2)).toEqual(['pinOffset', 'pinSpacing']);
    expect(Object.keys(mortiseOf(d)!).slice(-3)).toEqual(['pinOffset', 'pinDepth', 'pinSpacing']);
    expect(JSON.stringify(migrateDocument(JSON.parse(JSON.stringify(d))))).toBe(JSON.stringify(d));
    // Without the optional keys between, right after the group.
    const e = load({ t: { ...TENON_PIN, pinSpacing: 1 }, m: { ...MORTISE_PIN, pinSpacing: 1 } });
    expect(Object.keys(tenonOf(e)!).slice(-2)).toEqual(['pinAt', 'pinSpacing']);
    expect(Object.keys(mortiseOf(e)!).slice(-2)).toEqual(['pinFrom', 'pinSpacing']);
    const one = load({ t: TENON_PIN, m: MORTISE_PIN });
    expect('pinSpacing' in tenonOf(one)!).toBe(false);
    expect('pinSpacing' in mortiseOf(one)!).toBe(false);
  });
  it.each([
    ['without the group', { pinSpacing: 1 }],
    ['with a partial group', { pinDiameter: 0.25, pinSpacing: 1 }],
    ['zero', { ...TENON_PIN, pinSpacing: 0 }],
    ['negative', { ...TENON_PIN, pinSpacing: -1 }],
    ['NaN', { ...TENON_PIN, pinSpacing: NaN }],
    ['infinite', { ...TENON_PIN, pinSpacing: Infinity }],
    ['a string', { ...TENON_PIN, pinSpacing: '1' }],
    ['null', { ...TENON_PIN, pinSpacing: null }],
  ])('a tenon whose pinSpacing is %s is dropped (the ENTRY: the group\'s rule, never one pin by surprise); the mortise kept', (_, t) => {
    const d = migrateDocument({ ...createDocument('T'), boards: [part({ rectTenons: [{ ...TENON, ...t }], mortises: [{ ...MORTISE }] })] });
    expect(tenonOf(d)).toBeUndefined();
    expect(mortiseOf(d)).toEqual(MORTISE);
  });
  it.each([
    ['without the group', { pinSpacing: 1 }],
    ['with a partial group', { pinDiameter: 0.25, pinAt: 0.5, pinSpacing: 1 }],
    ['zero', { ...MORTISE_PIN, pinSpacing: 0 }],
    ['minus zero', { ...MORTISE_PIN, pinSpacing: -0 }],
    ['negative', { ...MORTISE_PIN, pinSpacing: -1 }],
    ['NaN', { ...MORTISE_PIN, pinSpacing: NaN }],
    ['infinite', { ...MORTISE_PIN, pinSpacing: -Infinity }],
    ['a string', { ...MORTISE_PIN, pinSpacing: '1' }],
    ['true', { ...MORTISE_PIN, pinSpacing: true }],
  ])('a mortise whose pinSpacing is %s is dropped; the tenon kept', (_, m) => {
    const d = migrateDocument({ ...createDocument('T'), boards: [part({ rectTenons: [{ ...TENON }], mortises: [{ ...MORTISE, ...m }] })] });
    expect(mortiseOf(d)).toBeUndefined();
    expect(tenonOf(d)).toEqual(TENON);
  });
  it('a FAULTED but well-formed spacing is KEPT (crowded, or too wide for the flat run: the pin deciders note it)', () => {
    const d = load({ t: { ...TENON_PIN, pinSpacing: 0.01 }, m: { ...MORTISE_PIN, pinSpacing: 50 } });
    expect(tenonOf(d)!.pinSpacing).toBe(0.01);
    expect(mortiseOf(d)!.pinSpacing).toBe(50);
  });
  it('the field tables carry it: a spacing tells two entries apart, and a pin-pair-free string is unchanged', () => {
    const { id: _t, ...t } = { ...TENON, ...TENON_PIN };
    const { id: _m, ...m } = { ...MORTISE, ...MORTISE_PIN } as Mortise;
    expect(rectTenonValues({ ...t, pinSpacing: 1 })).toBe('max|1.5|3|min|1|0.5|min|0.25|ends=round|pinDiameter=0.25|pinAt=0.625|pinSpacing=1');
    expect(rectTenonValues(t)).toBe('max|1.5|3|min|1|0.5|min|0.25|ends=round|pinDiameter=0.25|pinAt=0.625');
    expect(sameRectTenon(t, { ...t, pinSpacing: 1 })).toBe(false);
    expect(sameRectTenon({ ...t, pinSpacing: 1 }, { ...t, pinSpacing: 1.0625 })).toBe(false);
    expect(sameMortise(m, { ...m, pinSpacing: 1 })).toBe(false);
    expect(mortiseValues({ ...m, pinSpacing: 1 })).toContain('pinSpacing=1');
  });
  it('a 57 file loads unchanged at the current version (absent = one pin); a file at 60 is refused (the gate a 57 build applied to a 58 file)', () => {
    const v57 = load({ t: { ...TENON_PIN, pinOffset: 0.5 }, m: { ...MORTISE_PIN, pinOffset: 0.5 } }, 57);
    expect(v57.version).toBe(88);
    expect(JSON.stringify(v57)).toBe(JSON.stringify(load({ t: { ...TENON_PIN, pinOffset: 0.5 }, m: { ...MORTISE_PIN, pinOffset: 0.5 } }, 58)));
    expect(() => load({ t: { ...TENON_PIN, pinSpacing: 1 }, m: { ...MORTISE_PIN, pinSpacing: 1 } }, 88)).toThrow(/newer version of Sloyd/i);
  });
});

describe('schema 59: a STAGGERED pair, `pinStagger` on both halves (pin stagger spec G1, G2, fu 1064)', () => {
  const PAIR_T = { ...TENON_PIN, pinSpacing: 1 };
  const PAIR_M = { ...MORTISE_PIN, pinSpacing: 1 };
  it('round-trips exactly on both, signed, written LAST (after pinSpacing); absent writes no key', () => {
    const d = load({ t: { ...PAIR_T, pinOffset: -0.5, pinStagger: -0.25 }, m: { ...PAIR_M, pinOffset: 0.75, pinDepth: 2, pinStagger: 0.125 } });
    expect(tenonOf(d)).toEqual({ ...TENON, ...PAIR_T, pinOffset: -0.5, pinStagger: -0.25 });
    expect(mortiseOf(d)).toEqual({ ...MORTISE, ...PAIR_M, pinOffset: 0.75, pinDepth: 2, pinStagger: 0.125 });
    expect(Object.keys(tenonOf(d)!).slice(-2)).toEqual(['pinSpacing', 'pinStagger']);
    expect(Object.keys(mortiseOf(d)!).slice(-2)).toEqual(['pinSpacing', 'pinStagger']);
    expect(JSON.stringify(migrateDocument(JSON.parse(JSON.stringify(d))))).toBe(JSON.stringify(d));
    const inLine = load({ t: PAIR_T, m: PAIR_M });
    expect('pinStagger' in tenonOf(inLine)!).toBe(false);
    expect('pinStagger' in mortiseOf(inLine)!).toBe(false);
  });
  it.each([
    ['without a spacing (one pin)', { ...TENON_PIN, pinStagger: 0.25 }],
    ['without the group', { pinSpacing: 1, pinStagger: 0.25 }],
    ['zero', { ...PAIR_T, pinStagger: 0 }],
    ['minus zero', { ...PAIR_T, pinStagger: -0 }],
    ['NaN', { ...PAIR_T, pinStagger: NaN }],
    ['infinite', { ...PAIR_T, pinStagger: Infinity }],
    ['a string', { ...PAIR_T, pinStagger: '0.25' }],
    ['null', { ...PAIR_T, pinStagger: null }],
  ])('a tenon whose pinStagger is %s is dropped (the ENTRY, never in line by surprise); the mortise kept', (_, t) => {
    const d = migrateDocument({ ...createDocument('T'), boards: [part({ rectTenons: [{ ...TENON, ...t }], mortises: [{ ...MORTISE }] })] });
    expect(tenonOf(d)).toBeUndefined();
    expect(mortiseOf(d)).toEqual(MORTISE);
  });
  it.each([
    ['without a spacing (one pin)', { ...MORTISE_PIN, pinStagger: 0.25 }],
    ['without the group', { pinSpacing: 1, pinStagger: 0.25 }],
    ['zero', { ...PAIR_M, pinStagger: 0 }],
    ['minus zero', { ...PAIR_M, pinStagger: -0 }],
    ['NaN', { ...PAIR_M, pinStagger: NaN }],
    ['infinite', { ...PAIR_M, pinStagger: -Infinity }],
    ['a string', { ...PAIR_M, pinStagger: '1' }],
    ['true', { ...PAIR_M, pinStagger: true }],
  ])('a mortise whose pinStagger is %s is dropped; the tenon kept', (_, m) => {
    const d = migrateDocument({ ...createDocument('T'), boards: [part({ rectTenons: [{ ...TENON }], mortises: [{ ...MORTISE, ...m }] })] });
    expect(mortiseOf(d)).toBeUndefined();
    expect(tenonOf(d)).toEqual(TENON);
  });
  it('a FAULTED but well-formed stagger is KEPT (one bore pushed past the shoulder or the bottom: the pin deciders note it)', () => {
    const d = load({ t: { ...PAIR_T, pinStagger: 5 }, m: { ...PAIR_M, pinStagger: -5 } });
    expect(tenonOf(d)!.pinStagger).toBe(5);
    expect(mortiseOf(d)!.pinStagger).toBe(-5);
  });
  it('the field tables carry it: a stagger (and its sign) tells two entries apart; an in-line string is unchanged', () => {
    const { id: _t, ...t } = { ...TENON, ...PAIR_T };
    const { id: _m, ...m } = { ...MORTISE, ...PAIR_M } as Mortise;
    expect(rectTenonValues({ ...t, pinStagger: 0.25 })).toBe('max|1.5|3|min|1|0.5|min|0.25|ends=round|pinDiameter=0.25|pinAt=0.625|pinSpacing=1|pinStagger=0.25');
    expect(rectTenonValues(t)).toBe('max|1.5|3|min|1|0.5|min|0.25|ends=round|pinDiameter=0.25|pinAt=0.625|pinSpacing=1');
    expect(sameRectTenon(t, { ...t, pinStagger: 0.25 })).toBe(false);
    expect(sameRectTenon({ ...t, pinStagger: 0.25 }, { ...t, pinStagger: -0.25 })).toBe(false);
    expect(sameMortise(m, { ...m, pinStagger: 0.25 })).toBe(false);
    expect(sameMortise({ ...m, pinStagger: 0.25 }, { ...m, pinStagger: -0.25 })).toBe(false);
    expect(mortiseValues({ ...m, pinStagger: 0.25 })).toContain('pinStagger=0.25');
  });
  it('a 58 file loads unchanged at 59 (absent = in line); a file at 60 is refused (the gate a 58 build applies to a 59 file)', () => {
    expect(CURRENT_VERSION).toBe(88);
    const v58 = load({ t: PAIR_T, m: PAIR_M }, 58);
    expect(v58.version).toBe(88);
    expect(JSON.stringify(v58)).toBe(JSON.stringify(load({ t: PAIR_T, m: PAIR_M }, 59)));
    expect(() => load({ t: { ...PAIR_T, pinStagger: 0.25 }, m: { ...PAIR_M, pinStagger: 0.25 } }, 88)).toThrow(/newer version of Sloyd/i);
  });
});
