import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import { foldPin, mirrorTenons, sameTenon, tenonPinKeys } from './roundTenons';
import { mirrorHoleRow, sameHoleRow, socketPinKeys } from './holes';
import type { Board, HoleRow, RoundTenon } from './types';

// fu 1106 (staked pins spec K2–K4, plan Task 1): SCHEMA 76, a socket pin's stop (`pinDepth`) and a tenon pin's oblique
// direction (`pinTurn`, `pinTilt`, degrees).
const TENON: RoundTenon = { id: 't1', end: 'max', diameter: 1, length: 3 };
const TPIN = { pinDiameter: 0.25, pinAt: 1, pinAcross: 'width' } as const;
const ROW: HoleRow = {
  id: 'h1', face: 'thickness', from: 'min', diameter: 1, depth: 'through', along: 'length', alongFrom: 'min', station: 3,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 3,
};
const RPIN = { pinDiameter: 0.25, pinAt: 0.75, pinAcross: 'width', pinFrom: 'min' } as const;
const part = () => createBoard({ id: 'P', name: 'Seat', material: 'maple', length: 14, width: 14, thickness: 1.5, position: [0, 0, 0] });
const raw = (b: object, version = CURRENT_VERSION) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, boards: [{ ...part(), ...b }] }));
const loadT = (t: object) => (migrateDocument(raw({ tenons: [{ ...TENON, ...t }] })).boards[0] as Board).tenons ?? [];
const loadR = (r: object) => (migrateDocument(raw({ holes: [{ ...ROW, ...r }] })).boards[0] as Board).holes;

describe('schema 76 (fu 1106)', () => {
  it('is the current version; a 75 file loads unchanged, a 78 file is refused', () => {
    expect(CURRENT_VERSION).toBe(90);
    const v75 = migrateDocument(raw({ tenons: [{ ...TENON, ...TPIN }], holes: [{ ...ROW, ...RPIN }] }, 75));
    expect(v75.version).toBe(90);
    expect((v75.boards[0] as Board).tenons).toEqual([{ ...TENON, ...TPIN }]);
    expect((v75.boards[0] as Board).holes).toEqual([{ ...ROW, ...RPIN }]);
    expect(() => migrateDocument(raw({}, 90))).toThrow(/newer version of Sloyd/i);
  });
});

describe('pinDepth (K2)', () => {
  it('round-trips beside the socket pin group', () => {
    expect(loadR({ ...RPIN, pinDepth: 2.25 })).toEqual([{ ...ROW, ...RPIN, pinDepth: 2.25 }]);
  });

  it.each([
    ['without the group', { pinDepth: 2 }],
    ['zero', { ...RPIN, pinDepth: 0 }],
    ['negative', { ...RPIN, pinDepth: -1 }],
    ['not finite', { ...RPIN, pinDepth: null }],
    ['a string', { ...RPIN, pinDepth: '2' }],
  ])('a malformed stop drops the row: %s', (_n, r) => {
    expect(loadR(r)).toEqual([]);
  });

  it('is a field: rows differing only in it are not the same; socketPinKeys carries it', () => {
    const { id: _i, ...a } = { ...ROW, ...RPIN };
    expect(sameHoleRow(a, { ...a, pinDepth: 2 })).toBe(false);
    expect(socketPinKeys({ ...ROW, ...RPIN, pinDepth: 2 })).toMatchObject({ pinDepth: 2 });
  });
});

describe('pinTurn and pinTilt (K3)', () => {
  it('round-trip beside the tenon pin group', () => {
    expect(loadT({ ...TPIN, pinTurn: 12.5, pinTilt: -8 })).toEqual([{ ...TENON, ...TPIN, pinTurn: 12.5, pinTilt: -8 }]);
    expect(loadT({ ...TPIN, pinTurn: 45 })).toEqual([{ ...TENON, ...TPIN, pinTurn: 45 }]);
  });

  it('a zero angle loads with no key', () => {
    expect(loadT({ ...TPIN, pinTurn: 0, pinTilt: 0 })).toEqual([{ ...TENON, ...TPIN }]);
  });

  it.each([
    ['turn without the group', { pinTurn: 10 }],
    ['tilt without the group', { pinTilt: 10 }],
    ['turn -45', { ...TPIN, pinTurn: -45 }],
    ['turn past 45', { ...TPIN, pinTurn: 45.5 }],
    ['tilt 45', { ...TPIN, pinTilt: 45 }],
    ['tilt -45', { ...TPIN, pinTilt: -45 }],
    ['turn not finite', { ...TPIN, pinTurn: null }],
    ['tilt a string', { ...TPIN, pinTilt: '5' }],
  ])('a malformed angle drops the tenon: %s', (_n, t) => {
    expect(loadT(t)).toEqual([]);
  });

  it('are fields: tenons differing only in one are not the same; tenonPinKeys carries them', () => {
    const { id: _i, ...a } = { ...TENON, ...TPIN };
    expect(sameTenon(a, { ...a, pinTurn: 10 })).toBe(false);
    expect(sameTenon(a, { ...a, pinTilt: 10 })).toBe(false);
    expect(tenonPinKeys({ ...TENON, ...TPIN, pinTurn: 10, pinTilt: -3 })).toMatchObject({ pinTurn: 10, pinTilt: -3 });
  });
});

describe('foldPin (the pin is a line: Φ = base + turn in (−45, 135], Φ+180 negates the tilt)', () => {
  it('keeps an in-range turn', () => {
    expect(foldPin('width', 30, 5)).toEqual({ pinAcross: 'width', pinTurn: 30, pinTilt: 5 });
    expect(foldPin('width', 45, 5)).toEqual({ pinAcross: 'width', pinTurn: 45, pinTilt: 5 });
    expect(foldPin('width', 0, 0)).toEqual({ pinAcross: 'width' });
  });

  it('moves past 45 onto the other base', () => {
    expect(foldPin('width', 50, 5)).toEqual({ pinAcross: 'thickness', pinTurn: -40, pinTilt: 5 });
    expect(foldPin('thickness', -50, 5)).toEqual({ pinAcross: 'width', pinTurn: 40, pinTilt: 5 });
  });

  it('wraps through 180, negating the tilt', () => {
    // Φ = −45 on width is the line Φ = 135: thickness, turn 45, the tilt negated.
    expect(foldPin('width', -45, 5)).toEqual({ pinAcross: 'thickness', pinTurn: 45, pinTilt: -5 });
    // Φ = 90 + 50 = 140 ≡ −40 on width, the tilt negated.
    expect(foldPin('thickness', 50, 5)).toEqual({ pinAcross: 'width', pinTurn: -40, pinTilt: -5 });
  });

  it('is stable', () => {
    for (const [a, t, l] of [['width', -45, 3], ['thickness', 50, -2], ['width', 50, 1]] as const) {
      const f = foldPin(a, t, l);
      expect(foldPin(f.pinAcross, f.pinTurn ?? 0, f.pinTilt ?? 0)).toEqual(f);
    }
  });
});

describe('mirrors (inv 44: flag flips, exact)', () => {
  const t = (x: Partial<RoundTenon>): RoundTenon => ({ ...TENON, ...TPIN, ...x });

  it('across thickness: a width pin negates its turn; a thickness pin its turn and tilt', () => {
    expect(mirrorTenons([t({ pinTurn: 12.3456789, pinTilt: 8 })], 'thickness')[0]).toMatchObject({ pinAcross: 'width', pinTurn: -12.3456789, pinTilt: 8 });
    expect(mirrorTenons([t({ pinAcross: 'thickness', pinTurn: 12, pinTilt: 8 })], 'thickness')[0]).toMatchObject({ pinAcross: 'thickness', pinTurn: -12, pinTilt: -8 });
  });

  it('across width: a width pin negates turn and tilt; a thickness pin its turn', () => {
    expect(mirrorTenons([t({ pinTurn: 12, pinTilt: 8 })], 'width')[0]).toMatchObject({ pinAcross: 'width', pinTurn: -12, pinTilt: -8 });
    expect(mirrorTenons([t({ pinAcross: 'thickness', pinTurn: 12, pinTilt: 8 })], 'width')[0]).toMatchObject({ pinAcross: 'thickness', pinTurn: -12, pinTilt: 8 });
  });

  it('along the length: the angles stay (the tilt is toward the tip, which moves with the end)', () => {
    const m = mirrorTenons([t({ pinTurn: 12, pinTilt: 8 })], 'length')[0]!;
    expect(m).toMatchObject({ end: 'min', pinTurn: 12, pinTilt: 8 });
  });

  it('the 45° tie refolds', () => {
    expect(mirrorTenons([t({ pinTurn: 45, pinTilt: 8 })], 'thickness')[0]).toMatchObject({ pinAcross: 'thickness', pinTurn: 45, pinTilt: -8 });
  });

  it('twice is the input, byte-exact; an unturned, untilted list comes back as the same array', () => {
    for (const d of ['width', 'thickness', 'length'] as const) {
      for (const x of [t({ pinTurn: 12.3456789, pinTilt: -7.1 }), t({ pinTurn: 45, pinTilt: 3 }), t({ pinAcross: 'thickness', pinTurn: -44.9, pinTilt: 44.9 })]) {
        expect(mirrorTenons(mirrorTenons([x], d), d)[0]).toEqual(x);
      }
    }
    const plain = [t({})];
    expect(mirrorTenons(plain, 'width')).toBe(plain);
  });

  it('a row mirrored across its pin dimension flips pinFrom and keeps pinDepth', () => {
    const r = { ...ROW, ...RPIN, pinDepth: 2.25 };
    expect(mirrorHoleRow(r, 'width')).toMatchObject({ pinFrom: 'max', pinDepth: 2.25 });
  });
});
