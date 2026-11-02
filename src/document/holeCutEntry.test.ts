import { describe, expect, it } from 'vitest';
import { createBoard, cutEntry, holeFaults, holeInStock } from './document';
import { depthAt, depthAtCross } from './angleCuts';
import { holeInstances } from './holes';
import { holeLine, holeSizeText } from './holeText';
import { IMPERIAL, type Units } from '../units/length';
import type { AngleCut, Board, HoleRow } from './types';

/*
 * A bore entering through an end cut's face (aprons spec §3.4): a square, headless, blind bore on the `length` face whose
 * run from the stock end crosses exactly ONE end miter at its own end, every generator line crossing the plane strictly
 * inside (0, depth). Its waste run is air: no off-flat, drawn by the clipped path (holeInStock false), and the bench line
 * prints the in-wood depth from the cut face.
 */
const T12 = Math.tan((12 * Math.PI) / 180);
const MITER: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
const COMPOUND: AngleCut = { ...MITER, across: { rise: 0.2, from: 'min' } };
const part = (cuts: AngleCut[]): Board => createBoard({ id: 'p', length: 20, width: 3, thickness: 0.75, posture: 'on-edge', angleCuts: cuts });
const R = 0.375 / 2;
const bore = (over: Partial<HoleRow> = {}): HoleRow => ({
  id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: 1, along: 'width', alongFrom: 'min',
  station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375, ...over,
});
const withRow = (b: Board, r: HoleRow): Board => ({ ...b, holes: [r] });
const kinds = (b: Board, r: HoleRow) => holeFaults(withRow(b, r), r).map((f) => `${f.index}:${f.kind}`);
const hole = (b: Board, r: HoleRow) => holeInstances(b, r)[0]!;

/** The plane's axial crossing at the centre, independent of keptHalfSpace: the cut's own depth at the bore's station. */
const RUN = depthAt(MITER, 1.5);
/** The disc's axial spread at the plane (single slope along width): r · tan 12°. */
const SPREAD = R * T12;

describe('cutEntry: a bore through an end cut face (aprons spec §3.4)', () => {
  it('a square blind bore centred on the mitred end, depth run + 1: enters, no fault, clipped draw path', () => {
    const b = part([MITER]);
    const r = bore({ depth: RUN + 1 });
    const e = cutEntry(withRow(b, r), hole(b, r));
    expect(e).not.toBeNull();
    expect(e!.cut).toBe('m');
    expect(Math.abs(e!.run - RUN)).toBeLessThan(1e-9);
    // the kept half-space: the mouth centre (on the stock end) in the waste, the bottom centre in the wood
    const at = (x: number) => e!.n[0] * x + e!.n[1] * 1.5 + e!.n[2] * 0.375 + e!.d;
    expect(at(20)).toBeLessThan(0);
    expect(at(20 - RUN - 1)).toBeGreaterThan(0);
    expect(Math.abs(at(20 - e!.run))).toBeLessThan(1e-9);
    expect(kinds(b, r)).toEqual([]);
    expect(holeInStock(withRow(b, r), hole(b, r))).toBe(false);
  });

  it('the compound miter: run is the full depth at the bore centre (across term included)', () => {
    const b = part([COMPOUND]);
    const run = depthAtCross(COMPOUND, b, 1.5, 0.3);
    expect(Math.abs(run - RUN)).toBeGreaterThan(1e-3); // the across term moves it
    const r = bore({ inset: 0.3, depth: run + 1 });
    const e = cutEntry(withRow(b, r), hole(b, r));
    expect(e).not.toBeNull();
    expect(Math.abs(e!.run - run)).toBeLessThan(1e-9);
    expect(kinds(b, r)).toEqual([]);
    expect(holeInStock(withRow(b, r), hole(b, r))).toBe(false);
  });

  it('depth short of the run (the bottom still in the waste): no entry, off-flat', () => {
    const b = part([MITER]);
    const r = bore({ depth: RUN - 0.01 });
    expect(cutEntry(withRow(b, r), hole(b, r))).toBeNull();
    expect(kinds(b, r)).toEqual(['0:off-flat']);
  });

  it('the disc straddles the plane at the bottom (run < depth < run + r·slope): off-flat', () => {
    const b = part([MITER]);
    const r = bore({ depth: RUN + SPREAD / 2 });
    expect(cutEntry(withRow(b, r), hole(b, r))).toBeNull();
    expect(kinds(b, r)).toEqual(['0:off-flat']);
    // the far bound itself: every generator line must cross strictly before the bottom
    const edge = bore({ depth: RUN + SPREAD });
    expect(cutEntry(withRow(b, edge), hole(b, edge))).toBeNull();
    expect(kinds(b, edge)).toEqual(['0:off-flat']);
    const clear = bore({ depth: RUN + SPREAD + 1e-6 });
    expect(cutEntry(withRow(b, clear), hole(b, clear))).not.toBeNull();
    expect(kinds(b, clear)).toEqual([]);
  });

  it('the mouth disc only partly in the waste (run − r·slope ≤ 0): no entry, off-flat', () => {
    // The miter's line moved 0.2" outward, so it meets the stock end inside the width: at the station where the axis
    // crosses at half the spread, part of the mouth disc is wood and part is waste.
    const shifted: AngleCut = { ...MITER, points: [[0, -0.2], [3, 3 * T12 - 0.2]] };
    const station = (0.2 + SPREAD / 2) / T12;
    expect(Math.abs(depthAt(shifted, station) - SPREAD / 2)).toBeLessThan(1e-12);
    const b = part([shifted]);
    const r = bore({ station, depth: 1 });
    expect(cutEntry(withRow(b, r), hole(b, r))).toBeNull();
    expect(kinds(b, r)).toEqual(['0:off-flat']);
  });

  it('a bore at the OTHER end (min, no cut there): unchanged behaviour', () => {
    const b = part([MITER]);
    const short = bore({ from: 'min', station: 2.8 });
    expect(cutEntry(withRow(b, short), hole(b, short))).toBeNull();
    expect(kinds(b, short)).toEqual([]);
    expect(holeInStock(withRow(b, short), hole(b, short))).toBe(true);
    // run the length until its bottom lies in the miter's waste (19.9 > 20 − 2.8·tan 12°): off-flat, as today
    const deep = bore({ from: 'min', station: 2.8, depth: 19.9 });
    expect(cutEntry(withRow(b, deep), hole(b, deep))).toBeNull();
    expect(kinds(b, deep)).toEqual(['0:off-flat']);
  });

  it('a tilted bore through the same miter: no entry (out of scope), off-flat', () => {
    const b = part([MITER]);
    const r = bore({ depth: RUN + 1, tiltAlong: 0.1 });
    expect(cutEntry(withRow(b, r), hole(b, r))).toBeNull();
    expect(kinds(b, r)).toEqual(['0:off-flat']);
  });

  it('a miter AND a bevel both reached: no entry', () => {
    const bevel: AngleCut = { id: 'v', kind: 'bevel', face: 'thickness', from: 'max', along: 'width', alongFrom: 'min', points: [[1.2, 0], [1.8, 0.5]] };
    const b = part([MITER, bevel]);
    const r = bore({ depth: RUN + 1 });
    expect(cutEntry(withRow(b, r), hole(b, r))).toBeNull();
    expect(kinds(b, r)).toEqual(['0:off-flat']);
    // the bevel alone is reached by the same bore (so the pair really is two reached cuts)
    expect(kinds(part([bevel]), r)).toEqual(['0:off-flat']);
  });

  it('a row of SEVERAL holes through the miter never enters (controller ruling): off-flat as today, its line noted', () => {
    const b = part([MITER]);
    // each hole alone would enter: a single-hole row at either station does
    for (const station of [1.25, 1.75]) {
      const one = bore({ station, depth: 1.5 });
      expect(cutEntry(withRow(b, one), hole(b, one))).not.toBeNull();
    }
    const row = bore({ station: 1.25, count: 2, pitch: 0.5, depth: 1.5 });
    const rb = withRow(b, row);
    for (const h of holeInstances(rb, row)) expect(cutEntry(rb, h)).toBeNull();
    expect(kinds(b, row)).toEqual(['0:off-flat', '1:off-flat']);
    expect(holeInstances(rb, row).every((h) => !holeInStock(rb, h))).toBe(true);
    expect(holeLine(rb, row, IMPERIAL)).toBe('Row of 2 holes 3/8" dia × 1-1/2" deep in the length max end, along the width: first 1-1/4" from the min side, every 1/2", last at 1-3/4"; 3/8" in from the thickness min side — check: hole 1 sits where a cut has removed the wood (and 1 more)');
  });

  it('a through or headed bore never enters', () => {
    const b = part([MITER]);
    const through = bore({ depth: 'through' });
    expect(cutEntry(withRow(b, through), hole(b, through))).toBeNull();
    const headed = bore({ depth: RUN + 1, head: 'counterbore', headDiameter: 0.5, headDepth: 0.1 });
    expect(cutEntry(withRow(b, headed), hole(b, headed))).toBeNull();
  });
});

describe('the bench line of an entering bore prints the depth from the end cut', () => {
  it('imperial: the diameter text, then × <in-wood> deep from the end cut', () => {
    const b = part([MITER]);
    const r = bore({ depth: RUN + 1 });
    expect(holeLine(withRow(b, r), r, IMPERIAL)).toBe('Hole 3/8" dia × 1" deep from the end cut in the length max end, 1-1/2" from the width min side, 3/8" in from the thickness min side');
  });
  it('imperial with the mm aside (a 10 mm bit)', () => {
    const b = part([MITER]);
    const r = bore({ diameter: 10 / 25.4, depth: RUN + 1 });
    expect(holeLine(withRow(b, r), r, IMPERIAL)).toMatch(/^Hole 3\/8" \(10 mm\) dia × 1" deep from the end cut in /);
  });
  it('metric: whole mm', () => {
    const MM: Units = { display: 'metric-mm', precision: 16 };
    const b = part([MITER]);
    const r = bore({ diameter: 10 / 25.4, depth: RUN + 25 / 25.4 });
    expect(holeLine(withRow(b, r), r, MM)).toMatch(/^Hole 10 mm dia × 25 mm deep from the end cut in the length max end, /);
  });
  it('holeSizeText without inWood is byte for byte; with it, the end-cut wording', () => {
    const r = bore({ depth: 1.25 });
    expect(holeSizeText(r, IMPERIAL)).toBe('3/8" dia × 1-1/4" deep');
    expect(holeSizeText(r, IMPERIAL, 1)).toBe('3/8" dia × 1" deep from the end cut');
  });
  it('a bore that does not enter keeps its stored depth in the line', () => {
    const b = part([MITER]);
    const r = bore({ depth: RUN - 0.01, station: 1.5 });
    expect(holeLine(withRow(b, r), r, IMPERIAL)).toMatch(/^Hole 3\/8" dia × 5\/16" deep in /);
  });
});
