import { describe, expect, it } from 'vitest';
import { createBoard, cutHoleRims, holeFaults, holeInStock } from './document';
import { cutEntry, cutMouthT } from './holeFaults';
import { holeDrawingSegments } from './holeDrawing';
import { boardSnapPoints, fromWorld } from './snapPoints';
import { partFeatures } from './featureKeys';
import { buildDiagrams } from './diagram';
import { DIMENSION_ORDER } from './geometry';
import { depthAt, depthAtCross } from './angleCuts';
import { holeInstances, holeRims } from './holes';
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

  it('a tilted bore through the same miter now enters (dowelled miters spec §3.1; the ruled change, §8)', () => {
    // Out of scope (null, off-flat) before the dowelled miters round; its tilted branch is `holeFaults.tiltedEntry.test.ts`'s,
    // and its fault rules on the wood piece are spec §4's.
    const b = part([MITER]);
    const r = bore({ depth: RUN + 1, tiltAlong: 0.1 });
    expect(cutEntry(withRow(b, r), hole(b, r))?.cut).toBe('m');
  });

  it('fu 828: a miter AND a bevel both reached: the bore enters through the miter, and the bevel, reached in its wood, still faults off-flat', () => {
    const bevel: AngleCut = { id: 'v', kind: 'bevel', face: 'thickness', from: 'max', along: 'width', alongFrom: 'min', points: [[1.2, 0], [1.8, 0.5]] };
    const b = part([MITER, bevel]);
    const r = bore({ depth: RUN + 1 });
    expect(cutEntry(withRow(b, r), hole(b, r))?.cut).toBe('m');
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

describe('the cut-face mouth: drawings, rims, snap points, Plans key (aprons spec §3.4, §5.2)', () => {
  const b0 = part([MITER]);
  const r0 = bore({ depth: RUN + 1 });
  const b = withRow(b0, r0);
  const h = hole(b, r0);
  const e = cutEntry(b, h)!;
  const plane = (x: readonly number[]) => e.n[0] * x[0]! + e.n[1] * x[1]! + e.n[2] * x[2]! + e.d;
  const local = (p: readonly number[]) => { const q = fromWorld(b, p); return [q.length, q.width, q.thickness]; };
  const VIEWS: [string, number[]][] = [
    ['down the axis', [1, 0, 0]], ['down the axis, turned', [0, 0, 1]], ['side', [0, 1, 0]],
    ['oblique', [0.3, 0.5, 0.8]], ['square to the cut plane', [e.n[0], e.n[1], e.n[2]]],
  ];

  it('cutMouthT: run for an entering bore, 0 for every other hole', () => {
    expect(Math.abs(cutMouthT(b, h) - e.run)).toBeLessThan(1e-12);
    const plain = withRow(part([]), r0);
    expect(cutMouthT(plain, hole(plain, r0))).toBe(0);
  });

  it('no drawn endpoint lies on the removed side, from any view', () => {
    for (const [name, toward] of VIEWS) {
      const segs = holeDrawingSegments(b, toward);
      expect(segs.length, name).toBeGreaterThan(0);
      for (const [A, E] of segs) for (const p of [A, E]) expect(plane(local(p)), name).toBeGreaterThanOrEqual(-1e-9);
    }
  });

  it('the mouth rim lies on the cut plane (all 96 points), and the walls start on it', () => {
    const segs = holeDrawingSegments(b, [0.3, 0.5, 0.8]);
    const onPlane = segs.flatMap(([A]) => [A]).filter((p) => Math.abs(plane(local(p))) < 1e-9);
    expect(onPlane.length).toBe(96 + 2);   // 96 mouth vertices, two wall starts
    // the bottom rim: 96 points a full depth from the stock end, off the plane
    const deepest = Math.max(...segs.map(([A]) => plane(local(A))));
    expect(deepest).toBeGreaterThan(0.5);
  });

  it('seen edge-on to the cut plane, the mouth is ONE segment', () => {
    const edgeOn = [e.n[1], -e.n[0], 0];
    const segs = holeDrawingSegments(b, edgeOn);
    const mouth = segs.filter(([A, E]) => Math.abs(plane(local(A))) < 1e-9 && Math.abs(plane(local(E))) < 1e-9);
    // the mouth rim only: the walls start on the plane but end at the bottom
    expect(mouth.length).toBe(1);
  });

  it('the edge lines draw the mouth on the plane, and every other hole as holeRims does', () => {
    const rims = cutHoleRims(b, h);
    const onPlane = rims.filter(([A, E]) => Math.abs(plane(A)) < 1e-9 && Math.abs(plane(E)) < 1e-9);
    expect(onPlane.length).toBe(48);
    const plain = withRow(part([]), r0);
    expect(cutHoleRims(plain, hole(plain, r0))).toEqual(holeRims(hole(plain, r0)));
  });

  it('the snap point of the mouth centre is on the cut plane, the bottom centre unchanged', () => {
    const pts = boardSnapPoints(b).filter((p) => p.kind === 'face-center').map((p) => local(p.at));
    const mouth = pts.filter((p) => Math.abs(plane(p)) < 1e-9 && Math.abs(p[1]! - 1.5) < 1e-9 && Math.abs(p[2]! - 0.375) < 1e-9);
    expect(mouth.length).toBe(1);
    expect(Math.abs(mouth[0]![0]! - (20 - e.run))).toBeLessThan(1e-9);
    // a part with no cut: the centre stays on the stock end
    const plain = withRow(part([]), r0);
    const at = (bb: Board) => boardSnapPoints(bb).filter((p) => p.kind === 'face-center').map((p) => fromWorld(bb, p.at)).some((q) => Math.abs(q.length - 20) < 1e-9 && Math.abs(q.width - 1.5) < 1e-9);
    expect(at(plain)).toBe(true);
    expect(at(b)).toBe(false);
  });

  it('the Plans key line prints the in-wood depth, as the bench line does', () => {
    const key = partFeatures(b, IMPERIAL).find((f) => f.tags[0]?.includes(':hole:'))!;
    expect(key.text).toBe(`Hole 3/8" dia × 1" deep from the end cut`);
    expect(holeLine(b, r0, IMPERIAL)).toContain('3/8" dia × 1" deep from the end cut');
    // any other hole keeps its stored depth
    const plain = withRow(part([]), bore({ depth: 1 }));
    expect(partFeatures(plain, IMPERIAL).find((f) => f.tags[0]?.includes(':hole:'))!.text).toBe('Hole 3/8" dia × 1" deep');
  });

  it('the part diagram\'s side view starts each wall on the cut plane (no side endpoint on the removed side)', () => {
    const views = buildDiagrams(b, IMPERIAL).filter((v) => v.face !== 'length' && v.holeSides.length > 0);
    expect(views.length).toBeGreaterThan(0);
    let checked = 0;
    for (const v of views) for (const side of v.holeSides) {
      const q = side.quad!;
      expect(q).toBeDefined();
      const hi = DIMENSION_ORDER.indexOf(v.horizontal);
      const vi = DIMENSION_ORDER.indexOf(v.vertical);
      for (const [hh, vv] of q) {
        const x = [h.centre[0], h.centre[1], h.centre[2]];   // the generator lies at the bore centre across the view
        x[hi] = hh; x[vi] = vv;
        expect(plane(x)).toBeGreaterThanOrEqual(-1e-9);
        checked += 1;
      }
      // the mouth corners are ON the plane, the far corners a full depth along
      const onPlane = q.filter(([hh, vv]) => { const x = [h.centre[0], h.centre[1], h.centre[2]]; x[hi] = hh; x[vi] = vv; return Math.abs(plane(x)) < 1e-9; });
      expect(onPlane.length).toBe(2);
      // fu 691: the two far corners lie at the bottom, `s0 + dir·depth` along the bore's own face axis (the stock end's
      // coordinate plus the STORED depth, not the in-wood one), whichever of h and v that axis is in this view.
      const a = DIMENSION_ORDER.indexOf(r0.face);
      const bottom = h.centre[a]! + h.dir * h.depth;
      const far = q.filter((p) => !onPlane.includes(p));
      expect(far).toHaveLength(2);
      for (const [hh, vv] of far) expect(a === hi ? hh : a === vi ? vv : NaN).toBeCloseTo(bottom, 9);
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('a part with no entering bore keeps its plain box side (diagramIdentity)', () => {
    const plain = withRow(b0, bore({ depth: RUN - 0.01 }));   // reaches the miter but does not enter: the plain box
    const sides = buildDiagrams(plain, IMPERIAL).flatMap((v) => v.holeSides);
    expect(sides.length).toBeGreaterThan(0);
    expect(sides.every((x) => x.quad === undefined)).toBe(true);
  });
});
