import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument } from './document';
import { buildCutList } from './cutlist';
import type { Board, Dimension, Dovetail } from './types';
import { IMPERIAL, type Units } from '../units/length';
import { chiralPart } from './turnFixtures';
import {
  DOVETAIL_FIELDS, copyDovetail, dovetailAt, dovetailsOf, dovetailTailWidth, dovetailValues, hasDovetails, sameDovetail, withDovetails,
} from './dovetailModel';
import {
  autoTailCount, builtDovetails, dovetailFaults, dovetailLayout, lowerDovetails, mirrorDovetails, pinWidth,
} from './dovetails';
import { dovetailFaultText, dovetailTooNarrow, dovetailedLines, slopeText } from './dovetailText';
import { dovetailCutRefusal, dovetailZone } from './dovetails';
import { dovetailJLips, dovetailSpan, dovetailZones } from './dovetails';
import { dovetailLine } from './dovetailText';
import { dovetailBenches } from './dovetailBench';
import { formatLength } from '../units/length';
import { dovetailMoveClear } from './dovetailText';
import type { Cut } from './types';

const METRIC: Units = { display: 'metric-mm', precision: 1 };

const tails = (over: Partial<Dovetail> = {}): Dovetail =>
  ({ id: 'd1', dim: 'length', end: 'max', role: 'tails', count: 4, slope: 8, pin: 0.25, depth: 0.75, ...over });
const pins = (over: Partial<Dovetail> = {}): Dovetail =>
  ({ id: 'd2', dim: 'length', end: 'min', role: 'pins', count: 4, slope: 8, pin: 0.25, depth: 0.75, outside: 'min', ...over });
/** A drawer side 20 long, 6 wide (J for a `length` dovetail), 3/4 thick. */
const side = (over: Partial<Board> = {}): Board => createBoard({ name: 'Side', length: 20, width: 6, thickness: 0.75, ...over });

describe('dovetails: the layout (spec §3.2)', () => {
  it('6" wide, 4 tails, 1:8, pins 1/4": the outside plane, computed directly', () => {
    const L = dovetailLayout(6, 4, 8, 0.25);
    expect(L.Te).toBe(1.1875);
    expect(L.bounds).toEqual([0, 0.25, 1.4375, 1.6875, 2.875, 3.125, 4.3125, 4.5625, 5.75, 6]);
    expect(L.bounds).toHaveLength(2 * 4 + 2);
    expect(L).toMatchObject({ H: 6, N: 4, s: 8, p: 0.25 });
  });
  it('the mockup at depth 3/4: a tail 1" at the baseline, a pin 7/16" and a half pin 11/32" at the inside face', () => {
    const { Te, p, s } = dovetailLayout(6, 4, 8, 0.25);
    const x = 0.75;
    expect(Te - (2 * x) / s).toBe(1);
    expect(p + (2 * x) / s).toBe(0.4375);
    expect(p + x / s).toBe(0.34375);
  });
  it('one tail: two half pins and the tail between; the last bound is H itself', () => {
    const L = dovetailLayout(3, 1, 8, 0.25);
    expect(L.Te).toBe(2.5);
    expect(L.bounds).toEqual([0, 0.25, 2.75, 3]);
  });
  it('a non-dyadic height still ends at exactly H, the last tail at H − p', () => {
    const H = 152 / 25.4;
    const p = 6 / 25.4;
    const L = dovetailLayout(H, 4, 8, p);
    expect(L.bounds[L.bounds.length - 1]).toBe(H);
    expect(L.bounds[L.bounds.length - 2]).toBe(H - p);
    expect(L.bounds[1]).toBe(p);
    // Here the running form `p + (N − 1)·(Te + p) + Te` lands an ulp off `H − p`: the one boundary is computed one way.
    const H2 = 45 / 25.4;
    const L2 = dovetailLayout(H2, 2, 8, 0.25);
    expect(0.25 + (L2.Te + 0.25) + L2.Te).not.toBe(H2 - 0.25);
    expect(L2.bounds).toEqual([0, 0.25, 0.25 + L2.Te, 0.25 + (L2.Te + 0.25), H2 - 0.25, H2]);
  });
});

describe('dovetails: pin width and Auto (spec §3.2)', () => {
  it('pin width: 1/4" imperial, 6 mm metric', () => {
    expect(pinWidth(IMPERIAL)).toBe(0.25);
    expect(pinWidth(METRIC)).toBe(6 / 25.4);
  });
  it('Auto: one tail per 1.5" (38 mm), at least one', () => {
    expect(autoTailCount(6, IMPERIAL)).toBe(4);
    expect(autoTailCount(4, IMPERIAL)).toBe(3);
    expect(autoTailCount(3, IMPERIAL)).toBe(2);
    expect(autoTailCount(1, IMPERIAL)).toBe(1);
    expect(autoTailCount(0.1, IMPERIAL)).toBe(1);
    expect(autoTailCount(152 / 25.4, METRIC)).toBe(4);
  });
});

describe('dovetails: dovetailFaults (spec §3.2, the ONE decider)', () => {
  // Te = 1.1875 on a 6" J: Te − 2·X/8 === 1/4 + 2·X/8 at X = 1.875 exactly (dyadic).
  const EDGE = 1.875;
  it('a tail exactly as wide as a pin at the baseline passes; 1/64 deeper is narrow', () => {
    const { Te, p, s } = dovetailLayout(6, 4, 8, 0.25);
    expect(Te - (2 * EDGE) / s).toBe(p + (2 * EDGE) / s);
    expect(dovetailFaults(side(), tails({ depth: EDGE }))).toEqual([]);
    expect(dovetailFaults(side(), tails({ depth: EDGE + 1 / 64 }))).toEqual(['narrow']);
  });
  it('pins judge across their own thickness, not their depth', () => {
    expect(dovetailFaults(side({ thickness: EDGE }), pins({ depth: 0.75 }))).toEqual([]);
    expect(dovetailFaults(side({ thickness: EDGE + 1 / 64 }), pins({ depth: 0.75 }))).toEqual(['narrow']);
    // A pins entry's depth is not its angled extent: a deep socket in a thin part does not fault narrow.
    expect(dovetailFaults(side(), pins({ depth: EDGE + 1 / 64 }))).toEqual([]);
  });
  it('H is the part\'s J size: a width dovetail reads the length', () => {
    const b = side({ length: 6, width: 20 });
    expect(dovetailFaults(b, tails({ dim: 'width', depth: EDGE }))).toEqual([]);
    expect(dovetailFaults(b, tails({ dim: 'width', depth: EDGE + 1 / 64 }))).toEqual(['narrow']);
  });
  it('count: not a whole number 1 or more', () => {
    expect(dovetailFaults(side(), tails({ count: 0 }))).toEqual(['count']);
    expect(dovetailFaults(side(), tails({ count: 1.5 }))).toEqual(['count']);
    expect(dovetailFaults(side(), tails({ count: 1 }))).toEqual([]);
  });
  it('slope: outside [4, 12]; the bounds pass', () => {
    expect(dovetailFaults(side(), tails({ slope: 3.99 }))).toEqual(['slope']);
    expect(dovetailFaults(side(), tails({ slope: 12.01 }))).toEqual(['slope']);
    expect(dovetailFaults(side(), tails({ slope: 4 }))).toEqual([]);
    expect(dovetailFaults(side(), tails({ slope: 12 }))).toEqual([]);
  });
  it('depth: reaching the part\'s own size along dim', () => {
    const short = side({ length: 1 });
    expect(dovetailFaults(short, tails({ depth: 0.75 }))).toEqual([]);
    expect(dovetailFaults(short, tails({ depth: 1 }))).toEqual(['depth']);
  });
  it('several faults come back in order', () => {
    expect(dovetailFaults(side({ length: 1 }), tails({ slope: 2, depth: 1 }))).toEqual(['slope', 'depth', 'narrow']);
  });
  it('builtDovetails: only fault-free ones, memoised and frozen; none for a dovetail-free part', () => {
    const b = side({ dovetails: [tails({ end: 'min', depth: EDGE + 1 / 64 }), tails({ id: 'd3' })] });
    const built = builtDovetails(b);
    expect(built.map((d) => d.id)).toEqual(['d3']);
    expect(builtDovetails(b)).toBe(built);
    expect(Object.isFrozen(built)).toBe(true);
    expect(builtDovetails(side())).toEqual([]);
  });
});

describe('dovetails: the stored model (spec §3.4)', () => {
  it('DOVETAIL_FIELDS is every field but id', () => {
    expect(Object.keys(DOVETAIL_FIELDS).sort()).toEqual(['count', 'depth', 'dim', 'end', 'lap', 'lip', 'lipEdges', 'outside', 'pin', 'plainMax', 'plainMin', 'role', 'slope']);
  });
  it('sameDovetail is exact on every field, ids ignored; outside present vs absent differs', () => {
    expect(sameDovetail(tails(), tails({ id: 'x' }))).toBe(true);
    expect(sameDovetail(tails(), tails({ slope: 6 }))).toBe(false);
    expect(sameDovetail(pins(), pins({ outside: 'max' }))).toBe(false);
    const { outside: _o, ...bare } = pins();
    expect(sameDovetail(pins(), bare)).toBe(false);
  });
  it('copyDovetail is a new object; withDovetails sorts canonically and removes the key when empty', () => {
    const d = tails();
    expect(copyDovetail(d)).toEqual(d);
    expect(copyDovetail(d)).not.toBe(d);
    const list = [tails({ id: 'a', dim: 'width', end: 'max' }), tails({ id: 'b', dim: 'width', end: 'min' }), tails({ id: 'c', end: 'max' }), tails({ id: 'e', end: 'min' })];
    expect(withDovetails(side(), list).dovetails!.map((x) => x.id)).toEqual(['e', 'c', 'b', 'a']);
    expect('dovetails' in withDovetails(side({ dovetails: [tails()] }), [])).toBe(false);
  });
  it('dovetailsOf, hasDovetails, dovetailAt', () => {
    expect(dovetailsOf(side())).toEqual([]);
    expect(hasDovetails(side())).toBe(false);
    expect(hasDovetails(side({ dovetails: [] }))).toBe(false);
    const b = side({ dovetails: [pins(), tails()] });
    expect(hasDovetails(b)).toBe(true);
    expect(dovetailAt(b, 'length', 'max')!.id).toBe('d1');
    expect(dovetailAt(b, 'width', 'max')).toBeUndefined();
  });
});

describe('dovetails: mirrors (spec §3.4, inv 44)', () => {
  const x = withDovetails(chiralPart('flat'), [tails({ end: 'max' }), pins({ dim: 'width', end: 'min', outside: 'max' })]).dovetails!;
  const DIMS: Dimension[] = ['length', 'width', 'thickness'];
  it('lowerDovetails is mirrorDovetails\' exact inverse along every dimension', () => {
    for (const d of DIMS) {
      const m = mirrorDovetails(x, d);
      expect(lowerDovetails(x, { dovetails: m }, d).dovetails, d).toBe(x);
      expect(lowerDovetails(undefined, { dovetails: m }, d).dovetails, d).toEqual(x);
      expect(mirrorDovetails(m, d), d).toEqual(x);
    }
  });
  it('flags flip: along dim the end, along the thickness a pins entry\'s outside', () => {
    expect(mirrorDovetails(x, 'length')).toEqual([tails({ end: 'min' }), pins({ dim: 'width', end: 'min', outside: 'max' })]);
    expect(mirrorDovetails(x, 'width')).toEqual([tails({ end: 'max' }), pins({ dim: 'width', end: 'max', outside: 'max' })]);
    expect(mirrorDovetails(x, 'thickness')).toEqual([tails({ end: 'max' }), pins({ dim: 'width', end: 'min', outside: 'min' })]);
    expect('outside' in mirrorDovetails([tails()], 'thickness')[0]!).toBe(false);
  });
  it('a mirror along J leaves the list unchanged (the SAME array: a palindrome)', () => {
    const one = [tails()];
    expect(mirrorDovetails(one, 'width')).toBe(one);
  });
  it('a mirror re-sorts into canonical order', () => {
    const two = [tails({ id: 'a', end: 'min' }), tails({ id: 'b', end: 'max', count: 3 })];
    expect(mirrorDovetails(two, 'length').map((d) => [d.id, d.end])).toEqual([['b', 'min'], ['a', 'max']]);
  });
  it('a draft with none, or a removal, adds no key', () => {
    expect('dovetails' in lowerDovetails(x, {}, 'length')).toBe(false);
    expect('dovetails' in lowerDovetails(x, { dovetails: [] }, 'length')).toBe(false);
  });
});

describe('dovetails: copy (Global Constraints, verbatim)', () => {
  it('slope, too narrow, success and fault notes', () => {
    expect(slopeText(8)).toBe('1:8');
    expect(slopeText(6.5)).toBe('1:6.5');
    expect(dovetailTooNarrow('Front', 'Side', 3, 8)).toBe('Front and Side are too narrow for 3 tails at 1:8 — try fewer tails.');
    expect(dovetailedLines([{ count: 4, slope: 8 }], [['A', 'B']])).toEqual(['Dovetailed 1 corner: 4 tails, 1:8.']);
    expect(dovetailedLines([{ count: 4, slope: 8 }, { count: 3, slope: 8 }], [['A', 'B'], ['C', 'D']]))
      .toEqual(['Dovetailed 2 corners:', 'A and B: 4 tails, 1:8.', 'C and D: 3 tails, 1:8.']);
    expect(dovetailFaultText('narrow')).toBe('This dovetail no longer fits: a tail is narrower than a pin.');
    expect(dovetailFaultText('depth')).toBe('This dovetail no longer fits: the part is too short for it.');
    expect(dovetailFaultText('lap')).toBe('This dovetail no longer fits: the lap is too thick for the part.');
  });
});

describe('dovetails: overlapping depths on one part fault `depth` (Task 4 fix ruling)', () => {
  // A part 1.5 long with tails at both length ends: the two depths may not meet or cross.
  const both = (dMin: number, dMax: number, length = 1.5) =>
    side({ length, dovetails: [tails({ id: 'a', end: 'min', depth: dMin }), tails({ id: 'b', end: 'max', depth: dMax })] });
  it('depths summing to exactly the length fault `depth` on both', () => {
    const b = both(0.75, 0.75);
    expect(b.dovetails!.map((d) => dovetailFaults(b, d))).toEqual([['depth'], ['depth']]);
    expect(builtDovetails(b)).toEqual([]);
  });
  it('a sum 1/64" short of the length passes', () => {
    const b = both(0.75, 0.75 - 1 / 64);
    expect(b.dovetails!.map((d) => dovetailFaults(b, d))).toEqual([[], []]);
  });
  it('within 1e-9 of the length is the length', () => {
    const b = both(0.75, 0.75 - 1e-12);
    expect(b.dovetails!.map((d) => dovetailFaults(b, d))).toEqual([['depth'], ['depth']]);
  });
  it('a dovetail on the other dimension does not count', () => {
    const b = side({ length: 1.5, dovetails: [tails({ id: 'a', end: 'max', depth: 0.75 }), tails({ id: 'w', dim: 'width', end: 'min', count: 1, depth: 0.75 })] });
    expect(b.dovetails!.map((d) => dovetailFaults(b, d))).toEqual([[], []]);
  });
});

describe('dovetails: the tail count is bounded (final review, 2026-10-27)', () => {
  it('Te has one home, O(1): dovetailTailWidth is the layout\'s Te, byte for byte', () => {
    for (const [H, N, p] of [[6, 4, 0.25], [150 / 25.4, 3, 6 / 25.4], [5.3, 7, 0.25], [1.5, 1, 0.25]] as const) {
      expect(dovetailTailWidth(H, N, p)).toBe(dovetailLayout(H, N, 8, p).Te);
    }
  });
  it('dovetailFaults on a count of 1e9 answers at once (no layout array is built): narrow', () => {
    const t0 = performance.now();
    expect(dovetailFaults(side(), tails({ count: 1e9 }))).toEqual(['narrow']);
    expect(performance.now() - t0).toBeLessThan(50);
  });
});

describe('half-blind: the lap fault and the angled extent (half-blind spec §3.2)', () => {
  it('a pins entry\'s lap must be strictly inside its thickness (1e-9): 0, 1e-9 and t fault `lap`; 1/4 does not', () => {
    expect(dovetailFaults(side(), pins({ lap: 0 }))[0]).toBe('lap');
    expect(dovetailFaults(side(), pins({ lap: 1e-9 }))).toContain('lap');
    expect(dovetailFaults(side(), pins({ lap: 0.75 }))).toContain('lap');
    expect(dovetailFaults(side(), pins({ lap: 0.75 - 1e-9 }))).toContain('lap');
    expect(dovetailFaults(side(), pins({ lap: 0.25 }))).toEqual([]);
    // Just inside each bound.
    expect(dovetailFaults(side(), pins({ lap: 2e-9 }))).toEqual([]);
    expect(dovetailFaults(side(), pins({ lap: 0.75 - 2e-9 }))).toEqual([]);
    expect(dovetailFaults(side(), pins({ lap: NaN }))).toContain('lap');
  });
  it('a tails entry\'s lap is a record only: it never faults', () => {
    expect(dovetailFaults(side(), tails({ lap: 5 }))).toEqual([]);
    expect(dovetailFaults(side(), tails({ lap: 0 }))).toEqual([]);
  });
  it('`narrow` is judged on t − lap: H 2, 2 tails, 1:4, pins 1/4 on a 3/4 part faults as through and passes with a 1/2 lap', () => {
    const b = side({ width: 2 });
    // Te = (2 − 3/4)/2 = 5/8. Through, X = 3/4: 5/8 − 3/8 = 1/4 < 1/4 + 3/8. Lap 1/2, X = 1/4: 5/8 − 1/8 = 1/2 >= 1/4 + 1/8.
    expect(dovetailTailWidth(2, 2, 0.25)).toBe(0.625);
    expect(dovetailFaults(b, pins({ count: 2, slope: 4 }))).toEqual(['narrow']);
    expect(dovetailFaults(b, pins({ count: 2, slope: 4, lap: 0.5 }))).toEqual([]);
  });
  it('the order is count, slope, lap, depth, narrow', () => {
    expect(dovetailFaults(side({ length: 1, width: 2 }), pins({ count: 2, slope: 2, depth: 1, lap: 0 }))).toEqual(['slope', 'lap', 'depth', 'narrow']);
    expect(dovetailFaults(side({ length: 1, width: 2 }), pins({ count: 0, depth: 1, lap: 0.75 }))).toEqual(['count', 'lap', 'depth']);
  });
});

describe('half-blind: the stored model (half-blind spec §3.3)', () => {
  it('a through entry\'s values are byte for byte the strings they were (captured before lap existed)', () => {
    expect(dovetailValues({ dim: 'length', end: 'max', role: 'tails', count: 4, slope: 8, pin: 0.25, depth: 0.75 }))
      .toBe('length|max|tails|4|8|0.25|0.75|undefined');
    expect(dovetailValues({ dim: 'width', end: 'min', role: 'pins', count: 3, slope: 6, pin: 6 / 25.4, depth: 0.5, outside: 'max' }))
      .toBe('width|min|pins|3|6|0.2362204724409449|0.5|max');
  });
  it('a through cut-list row key is byte for byte what it was', () => {
    const b = createBoard({ id: 's', name: 'Side', length: 20, width: 6, thickness: 0.75, dovetails: [
      { id: 'a', dim: 'length', end: 'min', role: 'pins', count: 4, slope: 8, pin: 0.25, depth: 0.5, outside: 'min' },
      { id: 'b', dim: 'length', end: 'max', role: 'tails', count: 4, slope: 8, pin: 0.25, depth: 0.75 }] });
    const rows = buildCutList(flatDocument({ ...createDocument('X'), boards: [b] })).groups.flatMap((g) => g.rows);
    expect(rows.map((r) => r.key)).toEqual(['pine|3/4"|20"|6"|length|||||dovetails:length:max:tails:4:8:0.25:0.75:undefined;length:min:pins:4:8:0.25:0.5:min']);
  });
  it('a present lap appends `|lap=<value>`; a lap tells two entries apart, and two laps differ', () => {
    expect(dovetailValues(tails({ lap: 0.25 }))).toBe('length|max|tails|4|8|0.25|0.75|undefined|lap=0.25');
    expect(dovetailValues(pins({ lap: -0 }))).toBe('length|min|pins|4|8|0.25|0.75|min|lap=-0');
    expect(sameDovetail(pins(), pins({ lap: 0.25 }))).toBe(false);
    expect(sameDovetail(pins({ lap: 0.25 }), pins({ lap: 3 / 16 }))).toBe(false);
    expect(sameDovetail(pins({ lap: 0.25 }), pins({ id: 'z', lap: 0.25 }))).toBe(true);
  });
  it('mirrors leave the lap alone (it flips under nothing)', () => {
    const d = pins({ lap: 0.25 });
    for (const m of ['length', 'width', 'thickness'] as Dimension[]) expect(mirrorDovetails([d], m)[0]!.lap).toBe(0.25);
  });
});

// ---- Lipped (lipped fronts spec §3.2–§3.4, Task 1) -----------------------------------------------------------------

describe('lipped: the stored model (spec §3.3)', () => {
  it('a through and a half-blind entry\'s values are byte for byte the strings they were (captured before lip existed)', () => {
    expect(dovetailValues({ dim: 'width', end: 'max', role: 'tails', count: 5, slope: 7, pin: 6 / 25.4, depth: 0.75 - 3 / 16 }))
      .toBe('width|max|tails|5|7|0.2362204724409449|0.5625|undefined');
    expect(dovetailValues({ dim: 'length', end: 'min', role: 'pins', count: 3, slope: 6, pin: 0.25, depth: 0.5, outside: 'max', lap: 3 / 16 }))
      .toBe('length|min|pins|3|6|0.25|0.5|max|lap=0.1875');
    expect(dovetailValues({ dim: 'length', end: 'max', role: 'tails', count: 3, slope: 6, pin: 0.25, depth: 0.5625, lap: 3 / 16 }))
      .toBe('length|max|tails|3|6|0.25|0.5625|undefined|lap=0.1875');
  });
  it('a present lip appends `|lip=<value>` after the lap; a lip tells two entries apart', () => {
    expect(dovetailValues(pins({ lap: 0.25, lip: 0.25 }))).toBe('length|min|pins|4|8|0.25|0.75|min|lap=0.25|lip=0.25');
    expect(dovetailValues(tails({ lap: 0.25, lip: 6 / 25.4 }))).toBe('length|max|tails|4|8|0.25|0.75|undefined|lap=0.25|lip=0.2362204724409449');
    expect(sameDovetail(pins({ lap: 0.25 }), pins({ lap: 0.25, lip: 0.25 }))).toBe(false);
    expect(sameDovetail(pins({ lap: 0.25, lip: 0.25 }), pins({ lap: 0.25, lip: 5 / 16 }))).toBe(false);
    expect(sameDovetail(pins({ lap: 0.25, lip: 0.25 }), pins({ id: 'z', lap: 0.25, lip: 0.25 }))).toBe(true);
  });
  it('mirrors leave the lip alone (it flips under nothing)', () => {
    const d = pins({ lap: 0.25, lip: 0.25 });
    for (const m of ['length', 'width', 'thickness'] as Dimension[]) expect(mirrorDovetails([d], m)[0]!.lip).toBe(0.25);
  });
});

describe('lipped: the depth fault is judged on depth + lip (spec §3.2)', () => {
  const L = 0.25;
  it('a lipped pins entry faults `depth` when depth + lip reaches the part\'s size (to 1e-9), not just below', () => {
    // side length 20.
    expect(dovetailFaults(side(), pins({ lap: 0.25, lip: L, depth: 20 - L }))).toContain('depth');
    expect(dovetailFaults(side(), pins({ lap: 0.25, lip: L, depth: 20 - L - 0.5e-9 }))).toContain('depth');
    expect(dovetailFaults(side(), pins({ lap: 0.25, lip: L, depth: 20 - L - 2e-9 }))).toEqual([]);
    expect(dovetailFaults(side(), pins({ lap: 0.25, lip: L, depth: 20 - L - 1 / 64 }))).toEqual([]);
    // Not vacuous: without the lip the same depth does not fault.
    expect(dovetailFaults(side(), pins({ lap: 0.25, depth: 20 - L }))).toEqual([]);
  });
  it('with the part\'s other dovetail on the same dim, both runs together (each depth + its lip)', () => {
    const b = side({ length: 1.5, dovetails: [
      pins({ id: 'a', end: 'min', depth: 0.5, lap: 0.25, lip: L }), pins({ id: 'b', end: 'max', depth: 0.5, lap: 0.25, lip: L })] });
    expect(b.dovetails!.map((d) => dovetailFaults(b, d))).toEqual([['depth'], ['depth']]);
    const ok = side({ length: 1.5 + 1 / 64, dovetails: b.dovetails });
    expect(ok.dovetails!.map((d) => dovetailFaults(ok, d))).toEqual([[], []]);
  });
  it('a tails entry\'s lip is a record: its depth fault reads depth alone', () => {
    expect(dovetailFaults(side(), tails({ lap: 0.25, lip: L, depth: 20 - L }))).not.toContain('depth');
    expect(dovetailFaults(side(), tails({ lap: 0.25, lip: L, depth: 20 }))).toContain('depth');
  });
  it('an ends-only lipped pins entry alone on its part (no J lips, no partner) never faults `lip`, however large its lip; the reason reads as Global Constraints', () => {
    expect(dovetailFaults(side(), pins({ lap: 0.25, lip: 100 }))).not.toContain('lip');
    expect(dovetailFaultText('lip')).toBe("This dovetail no longer fits: the lips disagree with the part's other dovetails or leave no room for the joint.");
  });
});

describe('lipped: the zone spans depth + lip (spec §3.4; Ruling A)', () => {
  const b = side();
  it('a lipped pins entry\'s zone runs depth + lip back from its end; a tails entry\'s, depth', () => {
    expect(dovetailZone(b, pins({ lap: 0.25, lip: 0.25, depth: 0.5 })).length).toEqual([0, 0.75]);
    expect(dovetailZone(b, pins({ end: 'max', lap: 0.25, lip: 0.25, depth: 0.5 })).length).toEqual([20 - 0.75, 20]);
    expect(dovetailZone(b, tails({ lap: 0.25, lip: 0.25, depth: 0.5 })).length).toEqual([19.5, 20]);
    expect(dovetailZone(b, pins({ lap: 0.25, depth: 0.5 })).length).toEqual([0, 0.5]);
  });
  it('the cut refusal\'s run-through exemption covers the same span: a groove through the end stopped inside depth + lip refuses', () => {
    const lipped = side({ dovetails: [pins({ end: 'max', lap: 0.25, lip: 0.25, depth: 0.5 })] });
    const cut = (over: Partial<Cut>): Cut => ({ id: 'c', face: 'thickness', from: 'max', across: 'length', offset: 2, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0, ...over });
    // Runs the whole length: exempt.
    expect(dovetailCutRefusal(lipped, cut({}))).toBeNull();
    // Through the end face, stopped 0.625 back: past `depth` (0.5) but inside `depth + lip` (0.75).
    expect(dovetailCutRefusal(lipped, cut({ stopMin: 20 - 0.625 }))).toBe(dovetailMoveClear('Side'));
    // Stopped 1 back: past the whole run, exempt.
    expect(dovetailCutRefusal(lipped, cut({ stopMin: 19 }))).toBeNull();
    // Lying only in the last lip of the run (not through): refuses.
    expect(dovetailCutRefusal(lipped, cut({ across: 'width', offset: 19.85, width: 0.1, stopMin: 0 }))).toBe(dovetailMoveClear('Side'));
  });
});

// ---- Lips on the edges (lipped fronts spec §3.3, §3.5, Task 8) ------------------------------------------------------

describe('lips on the edges: the stored model, the span and the mirrors (spec §3.3, §3.5)', () => {
  const lp = (over: Partial<Dovetail> = {}) => pins({ lap: 0.25, lip: 0.25, depth: 0.5, ...over });
  it('a present lipEdges appends `|lipEdges=<value>` after the lip, and tells two entries apart', () => {
    expect(dovetailValues(lp({ lipEdges: 'both' }))).toBe('length|min|pins|4|8|0.25|0.5|min|lap=0.25|lip=0.25|lipEdges=both');
    expect(dovetailValues(lp())).toBe('length|min|pins|4|8|0.25|0.5|min|lap=0.25|lip=0.25');
    expect(sameDovetail(lp(), lp({ lipEdges: 'max' }))).toBe(false);
    expect(sameDovetail(lp({ lipEdges: 'min' }), lp({ lipEdges: 'max' }))).toBe(false);
  });
  it('dovetailJLips and dovetailSpan read the FIRST pins entry carrying lipEdges with its lip (and lap)', () => {
    expect(dovetailJLips(side())).toEqual({ min: 0, max: 0 });
    expect(dovetailSpan(side(), pins())).toEqual([0, 6]);
    const at = (e: 'min' | 'max' | 'both') => side({ dovetails: [lp({ lipEdges: e }), lp({ id: 'x', end: 'max', lipEdges: e })] });
    expect(dovetailJLips(at('min'))).toEqual({ min: 0.25, max: 0 });
    expect(dovetailJLips(at('max'))).toEqual({ min: 0, max: 0.25 });
    expect(dovetailJLips(at('both'))).toEqual({ min: 0.25, max: 0.25 });
    expect(dovetailSpan(at('both'), at('both').dovetails![0]!)).toEqual([0.25, 5.75]);
    expect(dovetailSpan(at('max'), at('max').dovetails![1]!)).toEqual([0, 5.75]);
    // Fix round 2: only an entry SHARING the J lips (pins, same dim, equal lip, lap and lipEdges) is offset; any other, whole J.
    for (const other of [pins(), tails(), lp(), lp({ lipEdges: 'min' }), lp({ lip: 0.3, lipEdges: 'both' }), lp({ lap: 0.3, lipEdges: 'both' }), lp({ dim: 'width', lipEdges: 'both' })]) {
      expect(dovetailSpan(at('both'), other), JSON.stringify(other)).toEqual([0, other.dim === 'width' ? 20 : 6]);
    }
    // A tails entry, or a pins entry without a lap, carries none.
    expect(dovetailJLips(side({ dovetails: [tails({ lap: 0.25, lip: 0.25, lipEdges: 'both' })] }))).toEqual({ min: 0, max: 0 });
    expect(dovetailJLips(side({ dovetails: [pins({ lip: 0.25, lipEdges: 'both' })] }))).toEqual({ min: 0, max: 0 });
  });
  it('along J, min and max swap; both and absent stay (the SAME object); along dim and the thickness lipEdges stays', () => {
    const mx = lp({ lipEdges: 'max' });
    expect(mirrorDovetails([mx], 'width')[0]).toEqual({ ...mx, lipEdges: 'min' });
    expect(mirrorDovetails([lp({ lipEdges: 'min' })], 'width')[0]!.lipEdges).toBe('max');
    for (const one of [[lp({ lipEdges: 'both' })], [lp()]]) expect(mirrorDovetails(one, 'width')).toBe(one);
    expect(mirrorDovetails([mx], 'length')[0]!.lipEdges).toBe('max');
    expect(mirrorDovetails([mx], 'thickness')[0]!.lipEdges).toBe('max');
    // A width-run entry's J is the length.
    expect(mirrorDovetails([lp({ dim: 'width', lipEdges: 'min' })], 'length')[0]!.lipEdges).toBe('max');
    const list = [mx, lp({ id: 'x', end: 'max', lipEdges: 'max' })];
    expect(lowerDovetails(list, { dovetails: mirrorDovetails(list, 'width') }, 'width').dovetails).toBe(list);
  });
});

describe('lips on the edges: the `lip` fault (spec §3.5)', () => {
  const lp = (over: Partial<Dovetail> = {}) => pins({ lap: 0.25, lip: 0.25, depth: 0.5, lipEdges: 'both', ...over });
  /** The entry's faults, judged ON the part (the span reads the part's own entries). */
  const on = (d: Dovetail) => { const b = side({ dovetails: [d] }); return dovetailFaults(b, b.dovetails![0]!); };
  const pair = (a: Partial<Dovetail>, b: Partial<Dovetail>) => side({ dovetails: [lp(a), lp({ id: 'x', end: 'max', ...b })] });
  it('agreeing entries build', () => {
    const b = pair({}, {});
    expect(b.dovetails!.map((d) => dovetailFaults(b, d))).toEqual([[], []]);
    expect(builtDovetails(b)).toHaveLength(2);
  });
  it('entries disagreeing on lip (0.25 vs 0.3), lap or lipEdges fault `lip` on BOTH, and nothing builds', () => {
    for (const [a, c] of [[{}, { lip: 0.3 }], [{}, { lap: 0.3 }], [{}, { lipEdges: 'max' }], [{ lipEdges: undefined }, {}]] as [Partial<Dovetail>, Partial<Dovetail>][]) {
      const b = pair(a, c);
      expect(b.dovetails!.map((d) => dovetailFaults(b, d).includes('lip')), JSON.stringify(c)).toEqual([true, true]);
      expect(builtDovetails(b)).toEqual([]);
    }
  });
  it('the other entries are found by (dim, end), as `depth`\'s: a trial copy of one end, judged on the part, meets the OTHER end only', () => {
    // Stored: the min end at 0.25, the max end at 0.3 (a re-plan's trial raising the min end to 0.3 is judged against this).
    const b = pair({}, { lip: 0.3 });
    const trial = { ...b.dovetails![0]!, lip: 0.3 };
    expect(dovetailFaults(b, trial)).not.toContain('lip');
    expect(dovetailFaults(b, { ...b.dovetails![0]! })).toContain('lip');
  });
  it('beside an ENDS-ONLY lipped pins entry, a tails entry never faults `lip` and is never its "other" entry (a J-lipped one: the alien clause)', () => {
    const b = side({ dovetails: [lp({ lipEdges: undefined }), tails({ lap: 0.25, lip: 0.3 })] });
    expect(b.dovetails!.map((d) => dovetailFaults(b, d))).toEqual([[], []]);
  });
  it('a span of 1e-9 or less faults `lip`: lip = width / 2 with both edges; just under it does not', () => {
    expect(on(lp({ lip: 3 }))).toContain('lip');
    expect(on(lp({ lip: 3 - 0.4e-9 }))).toContain('lip');
    expect(on(lp({ lip: 3 - 2e-9 }))).not.toContain('lip');
    expect(on(lp({ lip: 2.9, lipEdges: 'max' }))).not.toContain('lip');
    // A span of EXACTLY 1e-9 faults (`<=`, not `<`): a part 2e-9 wide, lipped 1e-9 on one J face (2e-9 − 1e-9 is exactly 1e-9).
    const tiny = side({ width: 2e-9, dovetails: [lp({ lip: 1e-9, lipEdges: 'max' })] });
    expect(dovetailSpan(tiny, tiny.dovetails![0]!)[1]).toBe(1e-9);
    expect(dovetailFaults(tiny, tiny.dovetails![0]!)).toContain('lip');
  });
  it('a J-lipped entry faults `lip` beside any other dovetail that is not a pins entry on its dim sharing its lip, lap and lipEdges (inv 62: correct or refuses)', () => {
    const others: [string, Dovetail][] = [
      ['a tails entry', tails({ id: 'x', end: 'max', depth: 0.5 })],
      ['a lip-free (through) pins entry', pins({ id: 'x', end: 'max', depth: 0.5 })],
      ['a half-blind pins entry', pins({ id: 'x', end: 'max', depth: 0.5, lap: 0.25 })],
      ['a pins entry on the other dim', lp({ id: 'x', dim: 'width', end: 'max' })],
      ['a tails entry on the other dim', tails({ id: 'x', dim: 'width', end: 'min', depth: 0.5 })],
    ];
    for (const [name, x] of others) {
      const b = side({ dovetails: [lp(), x] });
      const d = b.dovetails!.find((y) => y.lipEdges !== undefined && y.dim === 'length')!;
      expect(dovetailFaults(b, d), name).toContain('lip');
      expect(builtDovetails(b).some((y) => y.id === d.id), name).toBe(false);
    }
    // Not vacuous: alone, and beside an agreeing partner, it builds.
    expect(builtDovetails(side({ dovetails: [lp()] }))).toHaveLength(1);
    expect(builtDovetails(pair({}, {}))).toHaveLength(2);
  });
  it('the order: count, slope, lap, lip, depth, narrow', () => {
    expect(on(lp({ lip: 3, lap: 0.75, depth: 20 }))).toEqual(['lap', 'lip', 'depth', 'narrow']);
  });
  it('`narrow` judges the tail on the SPAN, not the part\'s J size', () => {
    // 7 tails over 6: Te = 4/7 (passes); over the span 5.4 (lips 0.3 both): Te = 3.4/7 < 0.5 (narrow).
    expect(on(lp({ count: 7, lip: 0.3, lipEdges: undefined }))).toEqual([]);
    expect(on(lp({ count: 7, lip: 0.3 }))).toEqual(['narrow']);
  });
});

describe('lips on the edges: the J strips are zones with no run-through exemption (spec §3.4)', () => {
  const lp = (over: Partial<Dovetail> = {}) => pins({ lap: 0.25, lip: 0.25, depth: 0.5, ...over });
  const front = (edges?: 'min' | 'max' | 'both') => side({ dovetails: [lp(edges ? { lipEdges: edges } : {}), lp({ id: 'x', end: 'max', ...(edges ? { lipEdges: edges } : {}) })] });
  const groove = (offset: number): Cut => ({ id: 'c', face: 'thickness', from: 'max', across: 'length', offset, width: 0.1, depth: 0.25, stopMin: 0, stopMax: 0 });
  it('dovetailZones appends one strip per lipped J face AFTER the per-entry zones', () => {
    const z = dovetailZones(front('both'));
    expect(z).toHaveLength(4);
    expect(z.slice(0, 2)).toEqual(dovetailZones(front()));
    expect(z[2]).toEqual({ length: [0, 20], width: [0, 0.25], thickness: [0, 0.75] });
    expect(z[3]).toEqual({ length: [0, 20], width: [5.75, 6], thickness: [0, 0.75] });
    expect(dovetailZones(front('max')).slice(2)).toEqual([{ length: [0, 20], width: [5.75, 6], thickness: [0, 0.75] }]);
  });
  it('a groove along the front\'s length inside the top lip strip refuses; on an ends-only front, it runs through and is exempt', () => {
    expect(dovetailCutRefusal(front('max'), groove(5.8))).toBe(dovetailMoveClear('Side'));
    expect(dovetailCutRefusal(front(), groove(5.8))).toBeNull();
    // Off the strip, the same groove runs through as before.
    expect(dovetailCutRefusal(front('max'), groove(3))).toBeNull();
    expect(dovetailCutRefusal(front('min'), groove(5.8))).toBeNull();
    expect(dovetailCutRefusal(front('min'), groove(0.1))).toBe(dovetailMoveClear('Side'));
  });
});

describe('lips on the edges: the cut-list line and the bench read the ONE span (spec §3.5; fix round 2)', () => {
  // Hand-built (the planner refuses this mix): a tails entry beside a pins entry carrying both J lips. The tails entry does not
  // share the J lips, so its span is the whole J (6) — the J-lipped entry faults `lip` instead (inv 62: correct or refuses).
  const b = side({ dovetails: [pins({ lap: 0.25, lip: 0.25, depth: 0.5, lipEdges: 'both' }), tails({ id: 't', depth: 0.5 })] });
  it('an alien tails entry\'s line reads Te over its whole J, as on the part without the J-lipped entry', () => {
    const t = b.dovetails!.find((d) => d.role === 'tails')!;
    expect(dovetailLine(b, t, IMPERIAL)).toContain(`each ${formatLength(dovetailTailWidth(6, 4, 0.25), IMPERIAL)} wide at the end`);
    expect(dovetailLine(b, t, IMPERIAL)).toBe(dovetailLine(side({ dovetails: [t] }), t, IMPERIAL));
  });
  it('its bench is the bench of the part without the J-lipped entry', () => {
    expect(dovetailBenches(b, IMPERIAL)).toEqual(dovetailBenches(side({ dovetails: [b.dovetails![1]!] }), IMPERIAL));
  });
});

// ---- Uneven corners (uneven corners spec §3.3, §3.4; Task 1) --------------------------------------------------------

describe('uneven: dovetailValues of an entry with no margins is byte for byte as before (captured before the change)', () => {
  it('a through, a half-blind and a lipped (ends only and J-lipped) entry', () => {
    expect(dovetailValues(tails())).toBe('length|max|tails|4|8|0.25|0.75|undefined');
    expect(dovetailValues(pins())).toBe('length|min|pins|4|8|0.25|0.75|min');
    expect(dovetailValues(pins({ lap: 0.25 }))).toBe('length|min|pins|4|8|0.25|0.75|min|lap=0.25');
    expect(dovetailValues(tails({ lap: 3 / 16, depth: 0.5625 }))).toBe('length|max|tails|4|8|0.25|0.5625|undefined|lap=0.1875');
    expect(dovetailValues(pins({ lap: 0.25, lip: 0.25 }))).toBe('length|min|pins|4|8|0.25|0.75|min|lap=0.25|lip=0.25');
    expect(dovetailValues(pins({ lap: 0.25, lip: 6 / 25.4, lipEdges: 'max' }))).toBe('length|min|pins|4|8|0.25|0.75|min|lap=0.25|lip=0.2362204724409449|lipEdges=max');
    expect(dovetailValues(pins({ dim: 'width', count: 3, slope: 6, pin: 6 / 25.4, depth: 0.5, outside: 'max' }))).toBe('width|min|pins|3|6|0.2362204724409449|0.5|max');
  });
});

describe('uneven: the stored model and the span (spec §3.3, §3.4)', () => {
  it('a present margin appends `|plainMin=<v>`, then `|plainMax=<v>`, after lipEdges; each tells two entries apart', () => {
    expect(dovetailValues(pins({ plainMin: 0.5 }))).toBe('length|min|pins|4|8|0.25|0.75|min|plainMin=0.5');
    expect(dovetailValues(pins({ plainMax: 1 }))).toBe('length|min|pins|4|8|0.25|0.75|min|plainMax=1');
    expect(dovetailValues(pins({ lap: 0.25, lip: 0.25, plainMin: 0.75, plainMax: 5 / 8 })))
      .toBe('length|min|pins|4|8|0.25|0.75|min|lap=0.25|lip=0.25|plainMin=0.75|plainMax=0.625');
    expect(dovetailValues(tails({ plainMax: -0 }))).toBe('length|max|tails|4|8|0.25|0.75|undefined|plainMax=-0');
    expect(sameDovetail(pins({ plainMin: 1 }), pins({ plainMax: 1 }))).toBe(false);
    expect(sameDovetail(pins({ plainMin: 1 }), pins())).toBe(false);
    expect(sameDovetail(pins({ plainMin: 1 }), pins({ id: 'x', plainMin: 1 }))).toBe(true);
  });
  it('dovetailSpan: margins first, `[plainMin ?? 0, b[J] − (plainMax ?? 0)]`; else the J-lips rule; else `[0, b[J]]` exactly', () => {
    const b = side({ width: 7.5 });
    expect(dovetailSpan(b, pins({ plainMin: 0.5 }))).toEqual([0.5, 7.5]);
    expect(dovetailSpan(b, pins({ plainMax: 1 }))).toEqual([0, 6.5]);
    expect(dovetailSpan(b, pins({ plainMin: 0.75, plainMax: 0.75 }))).toEqual([0.75, 6.75]);
    expect(dovetailSpan(b, tails({ plainMin: 1.5 }))).toEqual([1.5, 7.5]);
    expect(dovetailSpan(side({ length: 7.5, width: 20 }), tails({ dim: 'width', plainMax: 1.5 }))).toEqual([0, 6]);
    // Checked FIRST: a margins entry beside (or itself carrying) J lips reads its margins (it faults `plain`, below).
    const jl = pins({ lap: 0.25, lip: 0.25, depth: 0.5, lipEdges: 'both' });
    expect(dovetailSpan(side({ width: 7.5, dovetails: [jl] }), { ...jl, plainMin: 1 })).toEqual([1, 7.5]);
    expect(dovetailSpan(b, pins())).toEqual([0, 7.5]);
    expect(dovetailSpan(side({ width: 7.5, dovetails: [jl] }), jl)).toEqual([0.25, 7.25]);
  });
});

describe('uneven: the `plain` fault (spec §3.4; after lip, before depth)', () => {
  /** A side 2" taller than the 6" joint: 7.5 wide with 3/4 margins each side, or 8 with one 2" margin. */
  const tall = (over: Partial<Board> = {}) => side({ width: 7.5, ...over });
  it('margins that fit fault nothing; an entry with neither faults exactly as before', () => {
    expect(dovetailFaults(tall(), pins({ plainMin: 0.75, plainMax: 0.75 }))).toEqual([]);
    expect(dovetailFaults(tall(), tails({ plainMin: 1.5 }))).toEqual([]);
    expect(dovetailFaults(tall(), pins({ lap: 0.25, lip: 0.25, depth: 0.5, plainMax: 1.5 }))).toEqual([]);
    for (const d of [tails(), pins(), pins({ lap: 0.25 }), pins({ lap: 0.25, lip: 0.25, depth: 0.5 }), tails({ slope: 2, depth: 1 })]) {
      for (const b of [side(), tall(), side({ length: 1 })]) {
        expect(dovetailFaults(b, d)).toEqual(dovetailFaults(b, { ...d }));
      }
    }
    expect(dovetailFaults(side({ length: 1 }), tails({ slope: 2, depth: 1 }))).toEqual(['slope', 'depth', 'narrow']);
  });
  it('a margin of 0, 1e-9, below 0, NaN or Infinity faults `plain`, and nothing builds', () => {
    for (const v of [0, 1e-9, -0.5, NaN, Infinity]) {
      for (const d of [pins({ plainMin: v }), pins({ plainMax: v }), pins({ plainMin: 0.75, plainMax: v }), tails({ plainMax: v, plainMin: 0.75 })]) {
        expect(dovetailFaults(tall(), d), `${v}`).toContain('plain');
        const b = withDovetails(tall(), [d]);
        expect(builtDovetails(b)).toEqual([]);
      }
    }
    // Just above 1e-9 is a margin.
    expect(dovetailFaults(tall(), pins({ plainMin: 2e-9 }))).not.toContain('plain');
  });
  it('margins leaving a span of 1e-9 or less fault `plain`; just more does not', () => {
    expect(dovetailFaults(tall(), pins({ plainMin: 4, plainMax: 3.5 }))).toContain('plain');
    expect(dovetailFaults(tall(), pins({ plainMin: 7.5 - 5e-10 }))).toContain('plain');
    expect(dovetailFaults(tall(), pins({ plainMin: 5, plainMax: 2.5 }))).toContain('plain');
    expect(dovetailFaults(tall(), pins({ plainMin: 7.5 - 4e-9 }))).not.toContain('plain');
  });
  it('margins on a part that carries J lips (on the entry itself or another) fault `plain`', () => {
    const jl = pins({ lap: 0.25, lip: 0.25, depth: 0.5, lipEdges: 'both' });
    // Beside a J-lipped entry (another end).
    const b = withDovetails(tall(), [jl, pins({ id: 'x', end: 'max', lap: 0.25, lip: 0.25, depth: 0.5, lipEdges: 'both', plainMin: 0.5 })]);
    expect(dovetailFaults(b, b.dovetails![1]!)).toContain('plain');
    // On the J-lipped entry itself, judged as a trial copy against a part with no other entry.
    expect(dovetailFaults(tall(), { ...jl, plainMax: 0.5 })).toContain('plain');
    // A lipped entry with no lipEdges (ends only) carries no J lips: its margins fit.
    expect(dovetailFaults(tall(), pins({ lap: 0.25, lip: 0.25, depth: 0.5, plainMax: 0.5 }))).not.toContain('plain');
  });
  it('the order: count, slope, lap, lip, plain, depth, narrow', () => {
    // The other end's lipped pins disagree on the lip (`lip`); a count of 0 leaves Te infinite (no `narrow`).
    const b = withDovetails(tall({ length: 1, thickness: 0.75 }), [pins({ id: 'x', end: 'max', lap: 0.25, lip: 0.3 })]);
    expect(dovetailFaults(b, pins({ count: 0, slope: 2, lap: 0.75, lip: 0.25, depth: 1, plainMin: 0 })))
      .toEqual(['count', 'slope', 'lap', 'lip', 'plain', 'depth']);
    expect(dovetailFaults(side({ length: 1 }), tails({ slope: 2, depth: 1, plainMin: NaN }))).toEqual(['slope', 'plain', 'depth']);
  });
  it('narrow reads the SHARED span: an 8" part with a 2" margin is judged as the 6" joint', () => {
    // Te = 1.1875 on a 6" J: Te − 2·X/8 === 1/4 + 2·X/8 at X = 1.875 exactly (the decider's own edge case).
    const EDGE = 1.875;
    const b = side({ width: 8 });
    for (const d of [tails({ depth: EDGE, plainMax: 2 }), tails({ depth: EDGE, plainMin: 2 }), tails({ depth: EDGE, plainMin: 1, plainMax: 1 })]) {
      expect(dovetailFaults(b, d)).toEqual([]);
      expect(dovetailFaults(b, { ...d, depth: EDGE + 1 / 64 })).toEqual(['narrow']);
    }
    // Without the margin the 8" J is wide enough.
    expect(dovetailFaults(b, tails({ depth: EDGE + 1 / 64 }))).toEqual([]);
    // Pins judge across their own thickness, over the span.
    expect(dovetailFaults(side({ width: 8, thickness: EDGE + 1 / 64 }), pins({ plainMin: 2 }))).toEqual(['narrow']);
  });
  it('the fault reason (Global Constraints, verbatim)', () => {
    expect(dovetailFaultText('plain')).toBe("This dovetail no longer fits: the plain wood doesn't fit the part.");
  });
});

describe('uneven: mirrors (spec §3.3, inv 44: flag flips)', () => {
  const DIMS: Dimension[] = ['length', 'width', 'thickness'];
  it('along J the margins swap keys (an absent one stays absent); along dim and the thickness nothing moves on them', () => {
    expect(mirrorDovetails([pins({ plainMin: 1 })], 'width')).toEqual([pins({ plainMax: 1 })]);
    expect('plainMin' in mirrorDovetails([pins({ plainMin: 1 })], 'width')[0]!).toBe(false);
    expect(mirrorDovetails([pins({ plainMax: 0.5 })], 'width')).toEqual([pins({ plainMin: 0.5 })]);
    expect(mirrorDovetails([tails({ plainMin: 1, plainMax: 0.25 })], 'width')).toEqual([tails({ plainMin: 0.25, plainMax: 1 })]);
    // A width dovetail's J is the length.
    expect(mirrorDovetails([pins({ dim: 'width', plainMin: 1 })], 'length')).toEqual([pins({ dim: 'width', plainMax: 1 })]);
    expect(mirrorDovetails([pins({ plainMin: 1 })], 'length')).toEqual([pins({ end: 'max', plainMin: 1 })]);
    expect(mirrorDovetails([pins({ plainMin: 1 })], 'thickness')).toEqual([pins({ outside: 'max', plainMin: 1 })]);
    expect(mirrorDovetails([pins({ dim: 'width', plainMin: 1 })], 'width')[0]!.plainMin).toBe(1);
  });
  it('with lipEdges, both flips land in ONE object', () => {
    const d = pins({ lap: 0.25, lip: 0.25, lipEdges: 'min', plainMax: 1 });
    expect(mirrorDovetails([d], 'width')).toEqual([{ ...pins({ lap: 0.25, lip: 0.25, lipEdges: 'max' }), plainMin: 1 }]);
  });
  it('twice is the identity on every dimension; lowerDovetails is its exact inverse', () => {
    const x = withDovetails(chiralPart('flat'), [tails({ end: 'max', plainMin: 0.5 }), pins({ dim: 'width', end: 'min', outside: 'max', plainMax: 0.75, plainMin: 0.125 })]).dovetails!;
    for (const m of DIMS) {
      expect(mirrorDovetails(mirrorDovetails(x, m), m), m).toEqual(x);
      expect(lowerDovetails(x, { dovetails: mirrorDovetails(x, m) }, m).dovetails, m).toBe(x);
    }
  });
  it('an entry with neither margin (nor J-lip edges) comes back the SAME object along J', () => {
    for (const d of [tails(), pins(), pins({ lap: 0.25 }), pins({ lap: 0.25, lip: 0.25 }), pins({ lap: 0.25, lip: 0.25, lipEdges: 'both' })]) {
      const one = [d];
      expect(mirrorDovetails(one, 'width')).toBe(one);
    }
  });
});
