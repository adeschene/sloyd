import { describe, expect, it } from 'vitest';
import { DOMINO_SIZES, dominoDims, dominoMachine } from './dominos';

/** Domino sizes (Dominos spec §3): the DF 500 range, millimetres converted once to inches. */
describe('the Domino catalogue (fu 899)', () => {
  it('lists the fourteen sizes in table order: the DF 500 six, then the DF 700 eight (fu 916)', () => {
    expect([...DOMINO_SIZES]).toEqual(['4x20', '5x30', '6x40', '8x40', '8x50', '10x50', '8x80', '8x100', '10x80', '10x100', '12x100', '12x140', '14x100', '14x140']);
  });
  it('names each size\'s machine', () => {
    expect(DOMINO_SIZES.map(dominoMachine)).toEqual([...Array(6).fill('DF 500'), ...Array(8).fill('DF 700')]);
  });
  it('converts a size to inches by one division of the millimetre value', () => {
    expect(dominoDims('5x30')).toEqual({ thickness: 5 / 25.4, width: 19 / 25.4, length: 30 / 25.4 });
    expect(dominoDims('10x50')).toEqual({ thickness: 10 / 25.4, width: 24 / 25.4, length: 50 / 25.4 });
    expect(dominoDims('14x140')).toEqual({ thickness: 14 / 25.4, width: 28 / 25.4, length: 140 / 25.4 });
    expect(dominoDims('12x100').width).toBe(26 / 25.4);
  });
  it('holds the catalogue values (t x w x l, mm)', () => {
    const mm = (s: (typeof DOMINO_SIZES)[number]) => { const d = dominoDims(s); return [d.thickness, d.width, d.length].map((v) => Math.round(v * 25.4)); };
    expect(DOMINO_SIZES.map(mm)).toEqual([[4, 17, 20], [5, 19, 30], [6, 20, 40], [8, 22, 40], [8, 22, 50], [10, 24, 50],
      [8, 22, 80], [8, 22, 100], [10, 24, 80], [10, 24, 100], [12, 26, 100], [12, 26, 140], [14, 28, 100], [14, 28, 140]]);
  });
  it.each(DOMINO_SIZES)('%s is thinner than wide, and at least twice as wide as thick', (s) => {
    const d = dominoDims(s);
    expect(d.thickness).toBeLessThan(d.width);
    expect(d.width).toBeGreaterThanOrEqual(2 * d.thickness);
  });
});
