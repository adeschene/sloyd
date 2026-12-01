import { describe, expect, it } from 'vitest';
import { DOMINO_SIZES, dominoDims } from './dominos';

/** Domino sizes (Dominos spec §3): the DF 500 range, millimetres converted once to inches. */
describe('the Domino catalogue (fu 899)', () => {
  it('lists the six sizes in table order', () => {
    expect([...DOMINO_SIZES]).toEqual(['4x20', '5x30', '6x40', '8x40', '8x50', '10x50']);
  });
  it('converts a size to inches by one division of the millimetre value', () => {
    expect(dominoDims('5x30')).toEqual({ thickness: 5 / 25.4, width: 19 / 25.4, length: 30 / 25.4 });
    expect(dominoDims('10x50')).toEqual({ thickness: 10 / 25.4, width: 24 / 25.4, length: 50 / 25.4 });
  });
  it('holds the catalogue values (t x w x l, mm)', () => {
    const mm = (s: (typeof DOMINO_SIZES)[number]) => { const d = dominoDims(s); return [d.thickness, d.width, d.length].map((v) => Math.round(v * 25.4)); };
    expect(DOMINO_SIZES.map(mm)).toEqual([[4, 17, 20], [5, 19, 30], [6, 20, 40], [8, 22, 40], [8, 22, 50], [10, 24, 50]]);
  });
  it.each(DOMINO_SIZES)('%s is thinner than wide, and at least twice as wide as thick', (s) => {
    const d = dominoDims(s);
    expect(d.thickness).toBeLessThan(d.width);
    expect(d.width).toBeGreaterThanOrEqual(2 * d.thickness);
  });
});
