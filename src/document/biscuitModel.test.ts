import { describe, expect, it } from 'vitest';
import { biscuitMisfits } from './miterSlotFaults';
import type { BiscuitSize } from './types';
import { autoBiscuitSizes, BISCUIT_SIZES, BLADE_RADIUS, biscuitArcRadius, biscuitSpec, isBiscuitSlot } from './biscuitModel';

describe('the biscuit size table (biscuits spec §1)', () => {
  const rows = { '0': [47, 15, 4, 8], '10': [53, 19, 4, 10], '20': [56, 23, 4, 12.3] } as const;
  const longMm = { '0': 54.3, '10': 60.0, '20': 65.7 } as const;
  it('the size lists', () => {
    expect([...BISCUIT_SIZES]).toEqual(['20', '10', '0', 'H9', 'FF']);
    expect([...autoBiscuitSizes(undefined)]).toEqual(['20', '10', '0']);
    expect([...autoBiscuitSizes(['FF', 'H9'])]).toEqual(['20', '10', '0', 'H9', 'FF']); // fu 860
  });
  it('the three standard rows, bit for bit', () => {
    const base = { T: 0.15748031496062992, short: 0.15748031496062992 };
    const want = {
      '0': { ...base, L: 1.8503937007874016, W: 0.5905511811023623, depth: 0.31496062992125984, long: 2.136166923818982 },
      '10': { ...base, L: 2.0866141732283467, W: 0.7480314960629921, depth: 0.3937007874015748, long: 2.362204724409449 },
      '20': { ...base, L: 2.204724409448819, W: 0.9055118110236221, depth: 0.48425196850393704, long: 2.586119752840296 },
    } as const;
    for (const z of ['0', '10', '20'] as const) {
      const s = biscuitSpec(z);
      for (const k of Object.keys(want[z]) as (keyof typeof base | 'L' | 'W' | 'depth' | 'long')[]) expect(s[k], `${z}.${k}`).toBe(want[z][k]);
    }
  });
  it('H9 and FF rows', () => {
    const h = biscuitSpec('H9'), f = biscuitSpec('FF');
    expect(h.long).toBeCloseTo(43.116122274620196 / 25.4, 12);
    expect(h.depth).toBeCloseTo(6.5 / 25.4, 12);
    expect(h.short).toBeCloseTo(3 / 25.4, 12);
    expect(h.L).toBeCloseTo(38 / 25.4, 12);
    expect(h.W).toBeCloseTo(12 / 25.4, 12);
    expect(h.T).toBeCloseTo(3 / 25.4, 12);
    expect(f.long).toBeCloseTo(34.48695405512061 / 25.4, 12);
    expect(f.depth).toBeCloseTo(6.75 / 25.4, 12);
    expect(f.short).toBeCloseTo(4 / 25.4, 12);
    expect(f.L).toBeCloseTo(30 / 25.4, 12);
    expect(f.W).toBeCloseTo(13 / 25.4, 12);
    expect(f.T).toBeCloseTo(4 / 25.4, 12);
  });
  for (const [size, r] of [['H9', 39], ['FF', 25.4]] as const) {
    it(`${size}: fits its own slot and the arc is its own radius`, () => {
      const s = biscuitSpec(size as BiscuitSize);
      expect(biscuitMisfits({ biscuit: size, depth: s.depth, short: s.short }, s.long)).toBe(false);
      expect(Math.abs(biscuitArcRadius(s.long, s.depth) * 25.4 - r)).toBeLessThan(1e-9);
    });
  }
  it('the blade is 50 mm', () => expect(BLADE_RADIUS * 25.4).toBeCloseTo(50, 12));
  for (const size of ['0', '10', '20'] as const) {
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
