import { describe, expect, it } from 'vitest';
import { rowConsts, acrossPlace, printedRows, rowDistance, rowsKept, twoRowNeed, webBound } from './biscuitRows';

describe('rowConsts', () => {
  it('imperial and metric web and thick', () => {
    expect(rowConsts({ display: 'imperial-frac' } as never)).toEqual({ web: 1 / 8, thick: 1.5 });
    expect(rowConsts({ display: 'metric-mm' } as never)).toEqual({ web: 3 / 25.4, thick: 38 / 25.4 });
  });
});

describe('rowDistance', () => {
  it('picks the step nearest w/3', () => {
    // w/3 = 0.5833; 9/16 = 0.5625 is 0.0208 away, 10/16 = 0.625 is 0.0417 away
    expect(rowDistance(0.141, 0.734, 1.75, 16)).toBe(9 / 16);
  });
  it('is held to the interval (case miter)', () => {
    // w/3 = 0.589, nearest step 9/16 is below 0.651; only 11/16 = 0.6875 lies in [0.651, 0.743]
    expect(rowDistance(0.651, 0.743, 1.768, 16)).toBe(11 / 16);
  });
  it('3/4 inch joint, web-bound', () => {
    // w/3 = 0.25; steps in [0.141, 0.234]: 3/16 = 0.1875 only
    expect(rowDistance(0.141, 0.234, 0.75, 16)).toBe(3 / 16);
  });
  it('null when no step lies in the interval', () => {
    // 3/16 = 0.1875 and 4/16 = 0.25 both miss [0.2, 0.24]
    expect(rowDistance(0.2, 0.24, 1, 16)).toBeNull();
  });
  it('takes the lower on a tie', () => {
    // w/3 = 1.5/16: 1/16 and 2/16 are equally near
    expect(rowDistance(0, 1, 3 * (1.5 / 16), 16)).toBe(1 / 16);
  });
  it('accepts a step within 1e-9 of an end', () => {
    expect(rowDistance(0.25 + 5e-10, 0.3, 0.75, 16)).toBe(4 / 16);
    expect(rowDistance(0.2, 0.25 - 5e-10, 0.75, 16)).toBe(4 / 16);
    expect(rowDistance(0.25 + 5e-9, 0.26, 0.75, 16)).toBeNull();
  });
});

describe('twoRowNeed', () => {
  it('imperial: c* = ceil((short/2 + wall) * 16) / 16', () => {
    // short/2 + wall = 0.07874 + 0.0625 = 0.14124; *16 = 2.26 -> 3 -> c* = 3/16; 2c* + short + web = 0.375 + 0.15748 + 0.125
    expect(twoRowNeed(4 / 25.4, 1 / 16, 1 / 8, 16)).toBeCloseTo(0.6575, 4);
  });
  it('metric: whole mm', () => {
    // (2 + 2) mm *1 = 4 -> c* = 4 mm... in mm: short/2 + wall = 2 + 2 = 4; 2*4 + 4 + 3 = 15
    expect(twoRowNeed(4 / 25.4, 2 / 25.4, 3 / 25.4, 25.4) * 25.4).toBeCloseTo(15, 9);
  });
});

describe('webBound', () => {
  it('(w - short - web) / 2', () => {
    // (1.75 - 0.15748 - 0.125) / 2 = 0.73376
    expect(webBound(1.75, 4 / 25.4, 1 / 8)).toBeCloseTo(0.7338, 4);
  });
});

describe('rowsKept', () => {
  it('one place is one row', () => expect(rowsKept([0.3, 0.3, 0.3])).toBe(1));
  it('two places are two rows', () => expect(rowsKept([0.3, 1.2, 0.3, 1.2])).toBe(2));
  it('places within 1e-9 are one', () => expect(rowsKept([0.3, 0.3 + 1e-12])).toBe(1));
});

describe('acrossPlace', () => {
  it('min side is the inset, max side counts from the far edge', () => {
    expect(acrossPlace(0.25, 'min', 0.15, 1.5)).toBe(0.25);
    expect(acrossPlace(0.25, 'max', 0.15, 1.5)).toBe(1.5 - 0.25 - 0.15);
  });
});

describe('printedRows', () => {
  it('one value is one row', () => expect(printedRows([0.3, 0.3, 0.3])).toBe(1));
  it('two values, equal counts, are two rows', () => expect(printedRows([0.3, 0.9, 0.3, 0.9, 0.3, 0.9])).toBe(2));
  it('unequal counts are one', () => expect(printedRows([0.3, 0.9, 0.3, 0.9, 0.3])).toBe(1));
  it('3 + 1 is one', () => expect(printedRows([0.3, 0.3, 0.3, 0.9])).toBe(1));
  it('three places are one', () => expect(printedRows([0.1, 0.5, 0.9])).toBe(1));
  it('groups at TOL', () => expect(printedRows([0.3, 0.3 + 1e-12, 0.9, 0.9])).toBe(2));
  it('empty is one', () => expect(printedRows([])).toBe(1));
});

describe('rowDistance target (fu 902)', () => {
  it('honours a target, and defaults to w/3', () => {
    // equal wall and web on 1 1/2" with 3/8": c* = 0.5 - 0.0625 = 0.4375 = 7/16, inside [5/16, 1/2]
    expect(rowDistance(5 / 16, 1 / 2, 1.5, 16, 1.5 / 3 - 0.375 / 6)).toBe(7 / 16);
    // default target w/3 = 0.5: the step 8/16
    expect(rowDistance(5 / 16, 1 / 2, 1.5, 16)).toBe(1 / 2);
    // an empty interval: none, whatever the target
    expect(rowDistance(0.25, 0.1875, 0.75, 16, 0.2)).toBeNull();
  });
});
