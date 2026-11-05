import { describe, expect, it } from 'vitest';
import { BISCUIT_SIZES, BLADE_RADIUS, biscuitArcRadius, biscuitSpec, isBiscuitSlot } from './biscuitModel';

describe('the biscuit size table (biscuits spec §1)', () => {
  const rows = { '0': [47, 15, 4, 8], '10': [53, 19, 4, 10], '20': [56, 23, 4, 12.3] } as const;
  const longMm = { '0': 54.3, '10': 60.0, '20': 65.7 } as const;
  it('largest first', () => expect([...BISCUIT_SIZES]).toEqual(['20', '10', '0']));
  it('the blade is 50 mm', () => expect(BLADE_RADIUS * 25.4).toBeCloseTo(50, 12));
  for (const size of BISCUIT_SIZES) {
    it(`#${size}: the row, in inches`, () => {
      const s = biscuitSpec(size), [L, W, T, d] = rows[size];
      expect(s.L * 25.4).toBeCloseTo(L, 12);
      expect(s.W * 25.4).toBeCloseTo(W, 12);
      expect(s.T * 25.4).toBeCloseTo(T, 12);
      expect(s.short * 25.4).toBeCloseTo(4, 12);
      expect(s.depth * 25.4).toBeCloseTo(d, 12);
      expect(s.long * 25.4).toBeCloseTo(2 * Math.sqrt(2 * 50 * d - d * d), 12);
      expect(Math.abs(s.long * 25.4 - longMm[size])).toBeLessThan(0.06);
    });
    it(`#${size}: the arc is the 50 mm blade, minor, and the slot holds the biscuit`, () => {
      const s = biscuitSpec(size);
      expect(Math.abs(biscuitArcRadius(s.long, s.depth) * 25.4 - 50)).toBeLessThan(1e-9);
      expect(s.depth).toBeLessThan(s.long / 2);
      expect(s.depth).toBeGreaterThanOrEqual(s.W / 2);
      expect(s.long).toBeGreaterThanOrEqual(s.L);
    });
  }
  it('isBiscuitSlot reads the key', () => {
    expect(isBiscuitSlot({})).toBe(false);
    expect(isBiscuitSlot({ biscuit: '10' })).toBe(true);
  });
});
