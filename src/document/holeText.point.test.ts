import { describe, expect, it } from 'vitest';
import { IMPERIAL } from '../units/length';
import { createBoard } from './document';
import { holeFaultText, holeLine, holeSizeText } from './holeText';
import { holeFaults } from './holeFaults';
import { buildDiagrams } from './diagram';
import { mm, pointReach } from './holes';
import { CAM, BOLT, camPart } from './camBoltFixtures';
import type { HoleRow } from './types';

// fu 334, pointed bottoms spec §5 (words) and §7 (the part diagram); plan Task 4, RF5.
const pin: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 2 };
const pointed: HoleRow = { ...pin, point: true };
const side = (holes: HoleRow[], thickness = 0.75) => createBoard({ id: 's', length: 30, width: 11.25, thickness, holes });
const MM = { display: 'metric-mm' as const, precision: 16 };

describe('pointed bottoms: the bench line (spec §5)', () => {
  it('1/4" dia × 3/8" deep, pointed (tip 1/2"): 0.4501 rounded UP at 1/16, never to the nearer 7/16', () => {
    expect(holeSizeText(pointed, IMPERIAL, undefined, true)).toBe('1/4" dia × 3/8" deep, pointed (tip 1/2")');
  });
  it('a flat row, and a pointed row not told it is honoured, print as before', () => {
    expect(holeSizeText(pin, IMPERIAL)).toBe('1/4" dia × 3/8" deep');
    expect(holeSizeText(pointed, IMPERIAL)).toBe('1/4" dia × 3/8" deep');
  });
  it('RF5: metric 6 mm × 9 mm pointed prints tip 11 mm (10.80 rounded up to whole mm)', () => {
    const r: HoleRow = { ...pointed, diameter: mm(6), depth: mm(9) };
    expect(9 + 25.4 * pointReach({ point: true, diameter: mm(6) })).toBeCloseTo(10.80, 2);
    expect(holeSizeText(r, MM, undefined, true)).toBe('6 mm dia × 9 mm deep, pointed (tip 11 mm)');
  });
  it('a headed row keeps its head clause after the point', () => {
    const r: HoleRow = { ...pointed, head: 'counterbore', headDiameter: 0.5, headDepth: 0.125 };
    expect(holeSizeText(r, IMPERIAL, undefined, true)).toBe('1/4" dia × 3/8" deep, pointed (tip 1/2"), 1/2" counterbore × 1/8" deep');
  });
  it('holeLine: the honoured row says pointed; a through row that stores a point does not', () => {
    expect(holeLine(side([pointed]), pointed, IMPERIAL)).toMatch(/^Hole 1\/4" dia × 3\/8" deep, pointed \(tip 1\/2"\) in /);
    const thru: HoleRow = { ...pointed, depth: 'through' };
    expect(holeLine(side([thru]), thru, IMPERIAL)).not.toMatch(/pointed/);
  });
  it('a cam-paired row that stores a point prints no clause (judged flat)', () => {
    const b = camPart({ holes: [{ ...CAM, point: true }, { ...BOLT }] });
    expect(holeLine(b, b.holes[0]!, IMPERIAL)).not.toMatch(/pointed/);
  });
});

describe('pointed bottoms: the too-deep note (spec §5)', () => {
  it('the point running through names the point', () => {
    const b = side([{ ...pointed, depth: 0.4375 }], 0.5);
    const f = holeFaults(b, b.holes[0]!).find((x) => x.kind === 'too-deep')!;
    expect(holeFaultText(f, b.holes[0]!)).toBe('the point runs through the thickness');
  });
  it('a flat row too deep keeps its words', () => {
    const b = side([{ ...pin, depth: 0.5 }], 0.5);
    const f = holeFaults(b, b.holes[0]!).find((x) => x.kind === 'too-deep')!;
    expect(holeFaultText(f, b.holes[0]!)).toBe('the holes are deeper than the thickness');
  });
});

describe('pointed bottoms: the part diagram (spec §7)', () => {
  // A rabbet on the width face opens its view (diagram.test.ts' headed-row case).
  const rabbet = { id: 'c1', face: 'width' as const, from: 'min' as const, across: 'length' as const, offset: 0, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
  const sideView = (r: HoleRow) => buildDiagrams({ ...side([r]), cuts: [rabbet] }, IMPERIAL).find((v) => v.key === 'width|min')!.holeSides[0]!;
  it('a pointed hole\'s side band carries the cone\'s box beyond the bore; a flat one has no such key', () => {
    expect('point' in sideView(pin)).toBe(false);
    const s = sideView(pointed);
    expect(s.v).toEqual([0.375, 0.75]);
    expect(s.point!.v[0]).toBeCloseTo(0.375 - pointReach({ point: true, diameter: 0.25 }), 12);
    expect(s.point!.v[1]).toBeCloseTo(0.375, 12);
    expect(s.point!.h).toEqual(s.h);
  });
  it('a cam-paired row that stores a point draws flat', () => {
    const b = camPart({ holes: [{ ...CAM, point: true }, { ...BOLT }] });
    expect(buildDiagrams(b, IMPERIAL).flatMap((v) => v.holeSides).some((s) => s.point)).toBe(false);
  });
});

describe('brad-point bottoms: the bench line (fu 1081, brad-point spec §5)', () => {
  const brad: HoleRow = { ...pin, point: 'brad' };
  it('1/4" dia × 3/8" deep, brad point (tip 7/16"): 3/8 + 1/16 exactly', () => {
    expect(holeSizeText(brad, IMPERIAL, undefined, true)).toBe('1/4" dia × 3/8" deep, brad point (tip 7/16")');
  });
  it('the tip rounds UP: 5/16" × 3/8" reaches 0.453125, printed 1/2"', () => {
    expect(holeSizeText({ ...brad, diameter: 0.3125 }, IMPERIAL, undefined, true)).toBe('5/16" dia × 3/8" deep, brad point (tip 1/2")');
  });
  it('not honoured: as a flat row', () => expect(holeSizeText(brad, IMPERIAL)).toBe('1/4" dia × 3/8" deep'));
  it('the bench line of a part reads it', () => {
    expect(holeLine(side([brad]), brad, IMPERIAL)).toContain(', brad point (tip 7/16")');
  });
  it('the spur breaking through says the point runs through', () => {
    const b = side([brad], 0.4375);
    expect(holeFaults(b, brad).map((f) => holeFaultText(f, brad))[0]).toMatch(/point runs through the thickness/);
  });
});
