import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import { foldKerf, sameTenon } from './roundTenons';
import type { Board, RoundTenon } from './types';

// fu 1099 (h), wedge angle spec §4: the kerf turned about the tenon's axis (schema 73).
const TENON: RoundTenon = { id: 't1', end: 'max', diameter: 1, length: 1.5 };
const WEDGE = { wedges: 1, wedgeDepth: 1, wedgeKerf: 1 / 16, wedgeSpread: 'width' };
const part = () => createBoard({ id: 'P', name: 'Leg', material: 'maple', length: 18, width: 1.5, thickness: 1.5, posture: 'upright', position: [0, 0, 0] });
const raw = (tenons: object[], version = CURRENT_VERSION) =>
  JSON.parse(JSON.stringify({ ...createDocument('T'), version, boards: [{ ...part(), tenons }] }));
const load = (t: object, version = CURRENT_VERSION) => migrateDocument(raw([{ ...TENON, ...t }], version)).boards[0] as Board;

// The kerf normal's angle in degrees, reduced to a line in [0, 180): the spec's handedness, written out independently of the code.
const lineOf = (spread: string, angle: number) => (((angle + (spread === 'thickness' ? 90 : 0)) % 180) + 180) % 180;

describe('schema 73: wedgeAngle (spec §4)', () => {
  it('this build writes 75; a 78 file is refused', () => {
    expect(CURRENT_VERSION).toBe(93);
    expect(() => migrateDocument(raw([TENON], 94))).toThrow(/newer version of Sloyd/i);
  });

  describe('foldKerf', () => {
    it.each([
      ['width', 0, { wedgeSpread: 'width' }],
      ['width', 30, { wedgeSpread: 'width', wedgeAngle: 30 }],
      ['width', 45, { wedgeSpread: 'width', wedgeAngle: 45 }],
      ['width', -45, { wedgeSpread: 'thickness', wedgeAngle: 45 }],
      ['width', 60, { wedgeSpread: 'thickness', wedgeAngle: -30 }],
      ['width', 90, { wedgeSpread: 'thickness' }],
      ['width', -90, { wedgeSpread: 'thickness' }],
      ['thickness', 45, { wedgeSpread: 'thickness', wedgeAngle: 45 }],
      ['thickness', 60, { wedgeSpread: 'width', wedgeAngle: -30 }],
      ['thickness', -45, { wedgeSpread: 'width', wedgeAngle: 45 }],
      ['width', 30.04, { wedgeSpread: 'width', wedgeAngle: 30 }],
      ['width', 30.06, { wedgeSpread: 'width', wedgeAngle: 30.1 }],
      ['width', 0.04, { wedgeSpread: 'width' }],
      ['width', -0.04, { wedgeSpread: 'width' }],
      ['width', 0.06, { wedgeSpread: 'width', wedgeAngle: 0.1 }],
      ['width', 0.05, { wedgeSpread: 'width', wedgeAngle: 0.1 }],
      ['width', 0.49, { wedgeSpread: 'width', wedgeAngle: 0.5 }],
      ['width', -44.96, { wedgeSpread: 'thickness', wedgeAngle: 45 }],
      ['width', 180, { wedgeSpread: 'width' }],
    ] as const)('%s %s', (spread, angle, out) => {
      const r = foldKerf(spread, angle);
      expect(r).toEqual(out);
      expect('wedgeAngle' in r).toBe('wedgeAngle' in out);
    });
    it.each([['width', -44.96], ['width', 45.04], ['thickness', -44.96], ['thickness', 45.04], ['width', 44.96], ['width', 89.96]] as const)('%s %s: stored inside (-45, 45] and idempotent', (spread, angle) => {
      const r = foldKerf(spread, angle);
      expect(r.wedgeAngle ?? 0).toBeGreaterThan(-45);
      expect(r.wedgeAngle ?? 0).toBeLessThanOrEqual(45);
      expect(foldKerf(r.wedgeSpread, r.wedgeAngle ?? 0)).toEqual(r);
    });
    it('never writes -0', () => expect(Object.is(foldKerf('width', -0.0).wedgeAngle, -0)).toBe(false));
    it('every output is the same kerf line as its input, in (-45, 45] about its spread', () => {
      for (const spread of ['width', 'thickness'] as const) {
        for (let a = -180; a <= 180; a += 2.5) {
          const r = foldKerf(spread, a);
          const d = (lineOf(r.wedgeSpread, r.wedgeAngle ?? 0) - lineOf(spread, a) + 360) % 180;
          expect(Math.min(d, 180 - d)).toBeLessThan(1e-9);
          expect(r.wedgeAngle ?? 0).toBeGreaterThan(-45);
          expect(r.wedgeAngle ?? 0).toBeLessThanOrEqual(45);
        }
      }
    });
  });

  describe('the loader', () => {
    it('a v72 file with a wedge loads with no wedgeAngle key', () => {
      expect(Object.keys(load(WEDGE, 72).tenons![0]!)).not.toContain('wedgeAngle');
    });
    it('a kept angle is kept; a fixed point through a second load', () => {
      const d = migrateDocument(raw([{ ...TENON, ...WEDGE, wedgeAngle: 30 }]));
      expect((d.boards[0] as Board).tenons).toEqual([{ ...TENON, ...WEDGE, wedgeAngle: 30 }]);
      expect(JSON.stringify(migrateDocument(JSON.parse(JSON.stringify(d))))).toBe(JSON.stringify(d));
    });
    it('an angle beyond 45 loads folded', () => {
      expect(load({ ...WEDGE, wedgeAngle: 60 }).tenons).toEqual([{ ...TENON, ...WEDGE, wedgeSpread: 'thickness', wedgeAngle: -30 }]);
    });
    it('an angle of 0 loads with no key', () => {
      expect(Object.keys(load({ ...WEDGE, wedgeAngle: 0 }).tenons![0]!)).not.toContain('wedgeAngle');
    });
    it.each([['NaN', NaN], ['a string', '30'], ['95', 95], ['-95', -95], ['null', null], ['Infinity', Infinity]])('wedgeAngle %s drops the tenon only', (_n, v) => {
      const bad = { ...TENON, ...WEDGE, wedgeAngle: v };
      const other = { ...TENON, id: 't2', end: 'min' };
      const d = migrateDocument(raw([bad, other]));
      expect((d.boards[0] as Board).tenons).toEqual([other]);
    });
    it('a real NaN or Infinity (no JSON round trip turns them to null) drops the tenon only', () => {
      for (const v of [NaN, Infinity, -Infinity]) {
        const other = { ...TENON, id: 't2', end: 'min' };
        const d = migrateDocument({ ...createDocument('T'), boards: [{ ...part(), tenons: [{ ...TENON, ...WEDGE, wedgeAngle: v }, other] }] });
        expect((d.boards[0] as Board).tenons).toEqual([other]);
      }
    });
    it('wedgeAngle with no wedge group drops the entry', () => {
      expect(load({ wedgeAngle: 30 }).tenons).toBeUndefined();
    });
  });

  it('sameTenon sees wedgeAngle', () => {
    const a = { ...TENON, ...WEDGE, wedgeAngle: 10 } as RoundTenon;
    expect(sameTenon(a, { ...a })).toBe(true);
    expect(sameTenon(a, { ...a, wedgeAngle: 20 })).toBe(false);
    expect(sameTenon(a, { ...a, wedgeAngle: undefined })).toBe(false);
  });
});
