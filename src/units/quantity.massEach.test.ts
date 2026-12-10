import { describe, expect, it } from 'vitest';
import { massEachLimitText, massEachText, parseMassEach } from './quantity';
import { IMPERIAL, type Units } from './length';

/*
 * A hardware type's per-piece mass, as text and back (hardware weight spec §2; fu 522). Stored POUNDS; printed and typed in the
 * project's units (inv 52's rule, for mass). Imperial: ounces under a pound, else pounds; metric: grams under a kilogram, else kg.
 */

const METRIC: Units = { display: 'metric-mm', precision: 16 };
const OZ = 1 / 16;
const G = 1 / 453.59237;

describe('massEachText (imperial)', () => {
  it('under 1 lb prints ounces, at most one decimal, a trailing zero trimmed', () => {
    expect(massEachText(2 * OZ, IMPERIAL)).toBe('2 oz');
    expect(massEachText(0.5 * OZ, IMPERIAL)).toBe('0.5 oz');
    expect(massEachText(2.25 * OZ, IMPERIAL)).toBe('2.3 oz'); // 2.25 is exact in binary: toFixed rounds half up here
    expect(massEachText(2.04 * OZ, IMPERIAL)).toBe('2 oz');
    expect(massEachText(15.9 * OZ, IMPERIAL)).toBe('15.9 oz');
  });
  it('from 1 lb prints pounds, at most two decimals trimmed', () => {
    expect(massEachText(1, IMPERIAL)).toBe('1 lb');
    expect(massEachText(1.5, IMPERIAL)).toBe('1.5 lb');
    expect(massEachText(1.234, IMPERIAL)).toBe('1.23 lb');
    expect(massEachText(12.1, IMPERIAL)).toBe('12.1 lb');
    expect(massEachText(100, IMPERIAL)).toBe('100 lb');
  });
  it('at the boundary the ROUNDED value decides: 15.96 oz prints 1 lb, never 16 oz', () => {
    expect(massEachText(15.96 * OZ, IMPERIAL)).toBe('1 lb');
    expect(massEachText(15.94 * OZ, IMPERIAL)).toBe('15.9 oz');
    expect(massEachText(16 * OZ, IMPERIAL)).toBe('1 lb');
  });
  it('a piece that would print 0 oz takes a second decimal (a #0 biscuit is about 0.04 oz), and under that says so', () => {
    expect(massEachText(0.04 * OZ, IMPERIAL)).toBe('0.04 oz');
    expect(massEachText(0.05 * OZ, IMPERIAL)).toBe('0.1 oz');
    expect(massEachText(0.001 * OZ, IMPERIAL)).toBe('under 0.01 oz');
  });
});

describe('massEachText (metric)', () => {
  it('under 1 kg prints whole grams; one decimal under 10 g, trimmed', () => {
    expect(massEachText(250 * G, METRIC)).toBe('250 g');
    expect(massEachText(3.5 * G, METRIC)).toBe('3.5 g');
    expect(massEachText(3 * G, METRIC)).toBe('3 g');
    expect(massEachText(12.4 * G, METRIC)).toBe('12 g');
    expect(massEachText(999.4 * G, METRIC)).toBe('999 g');
  });
  it('from 1 kg prints kilograms, at most two decimals trimmed', () => {
    expect(massEachText(1000 * G, METRIC)).toBe('1 kg');
    expect(massEachText(1250 * G, METRIC)).toBe('1.25 kg');
    expect(massEachText(2.5 / 0.45359237, METRIC)).toBe('2.5 kg');
  });
  it('at the boundaries the ROUNDED value decides: 9.96 g prints 10 g, 999.6 g prints 1 kg', () => {
    expect(massEachText(9.96 * G, METRIC)).toBe('10 g');
    expect(massEachText(9.94 * G, METRIC)).toBe('9.9 g');
    expect(massEachText(999.6 * G, METRIC)).toBe('1 kg');
  });
  it('a piece that would print 0 g takes a second decimal, and under that says so', () => {
    expect(massEachText(0.04 * G, METRIC)).toBe('0.04 g');
    expect(massEachText(0.001 * G, METRIC)).toBe('under 0.01 g');
  });
});

describe('parseMassEach', () => {
  it('each unit, case-insensitive, the space optional', () => {
    expect(parseMassEach('2 oz', IMPERIAL)).toBeCloseTo(2 * OZ, 12);
    expect(parseMassEach('2OZ', IMPERIAL)).toBeCloseTo(2 * OZ, 12);
    expect(parseMassEach('1.5 lb', IMPERIAL)).toBe(1.5);
    expect(parseMassEach('1.5Lb', METRIC)).toBe(1.5);
    expect(parseMassEach('3.5 g', IMPERIAL)).toBeCloseTo(3.5 * G, 12);
    expect(parseMassEach('1 KG', IMPERIAL)).toBeCloseTo(1 / 0.45359237, 12);
    expect(parseMassEach(' .5 oz ', IMPERIAL)).toBeCloseTo(0.5 * OZ, 12);
  });
  it('a BARE number is ounces in an imperial project and grams in a metric one', () => {
    expect(parseMassEach('2', IMPERIAL)).toBeCloseTo(2 * OZ, 12);
    expect(parseMassEach('2', METRIC)).toBeCloseTo(2 * G, 12);
  });
  it.each(['', '  ', '0', '0 oz', '-1 oz', 'abc', 'oz', '1e3', 'Infinity', '2 ozs', '2 pounds', '1/2 oz', '2 oz 3', 'under 0.01 oz', 'NaN'])('%j is refused (null)', (t) => {
    expect(parseMassEach(t, IMPERIAL)).toBeNull();
    expect(parseMassEach(t, METRIC)).toBeNull();
  });
  it('over 100 lb is refused, never clamped; 100 lb itself is kept', () => {
    expect(parseMassEach('100 lb', IMPERIAL)).toBe(100);
    expect(parseMassEach('100.01 lb', IMPERIAL)).toBeNull();
    expect(parseMassEach('1601 oz', IMPERIAL)).toBeNull();
    expect(parseMassEach('45 kg', METRIC)).toBeCloseTo(45 / 0.45359237, 12);
    expect(parseMassEach('46 kg', METRIC)).toBeNull();
  });
  it('the limit is said in the project\'s unit, rounded DOWN so the stated limit is itself accepted', () => {
    expect(massEachLimitText(IMPERIAL)).toBe('100 lb');
    expect(massEachLimitText(METRIC)).toBe('45 kg');
    expect(parseMassEach(massEachLimitText(METRIC), METRIC)).not.toBeNull();
  });
});

describe('round trips', () => {
  const cases: [string, Units][] = [['2 oz', IMPERIAL], ['0.5 oz', IMPERIAL], ['15.9 oz', IMPERIAL], ['1 lb', IMPERIAL], ['1.5 lb', IMPERIAL], ['1.23 lb', IMPERIAL],
    ['100 lb', IMPERIAL], ['0.04 oz', IMPERIAL], ['3.5 g', METRIC], ['250 g', METRIC], ['1 kg', METRIC], ['1.25 kg', METRIC], ['0.04 g', METRIC], ['45 kg', METRIC]];
  it.each(cases)('%j prints back as itself', (text, units) => {
    expect(massEachText(parseMassEach(text, units)!, units)).toBe(text);
  });
  it('a typed value in the other system prints in the project\'s own', () => {
    expect(massEachText(parseMassEach('16 oz', METRIC)!, METRIC)).toBe('454 g');
    expect(massEachText(parseMassEach('1000 g', IMPERIAL)!, IMPERIAL)).toBe('2.2 lb');
    expect(massEachText(parseMassEach('16 oz', IMPERIAL)!, IMPERIAL)).toBe('1 lb');
  });
  it('every printed value parses back to a value that prints the same (a settled field shows what it stored, inv 5)', () => {
    for (let lb = 0.0005; lb <= 100; lb *= 1.37) {
      for (const u of [IMPERIAL, METRIC]) {
        const text = massEachText(lb, u);
        if (text.startsWith('under ')) continue;
        const back = parseMassEach(text, u)!;
        expect(back, `${lb} ${text}`).not.toBeNull();
        expect(massEachText(back, u), `${lb}`).toBe(text);
      }
    }
  });
});
