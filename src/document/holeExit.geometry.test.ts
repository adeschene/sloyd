import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { partGeometry } from './bodies';
import { HOLE_SEGMENTS, holeEnvelope, holeInstances, holePieces, holeRims, pieceRole } from './holes';
import type { Hole } from './holes';
import type { V3 } from './angleCuts';
import type { HoleRow } from './types';

// fu 572, far-side counterbore spec §5 and §7: the exit piece and its rims; fu 577 (1): no rim outside the stock.
const DIMS = ['length', 'width', 'thickness'] as const;
const board = (thickness: number) => createBoard({ id: 'b', length: 12, width: 4, thickness });
const R: HoleRow = {
  id: 'x1', face: 'thickness', from: 'max', diameter: 11 / 32, depth: 'through', along: 'length', alongFrom: 'min',
  station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5,
  head: 'counterbore', headDiameter: 7 / 8, headDepth: 3 / 8,
};
const RX: HoleRow = { ...R, exitHead: 'counterbore', exitHeadDiameter: 7 / 8, exitHeadDepth: 1 / 2 };
const postures = [['from max', 'max'], ['from min', 'min']] as const;
const freezeHole = (h: Hole): Hole => {
  Object.freeze(h.centre); Object.freeze(h.bit); if (h.head) Object.freeze(h.head); if (h.exit) Object.freeze(h.exit);
  return Object.freeze(h);
};
const radial = (h: Hole, p: readonly number[]) => {
  const a = DIMS.indexOf(h.axis);
  const [u, v] = [0, 1, 2].filter((i) => i !== a) as [number, number];
  return { t: h.dir * (p[a]! - h.centre[a]!) + 0, r: Math.hypot(p[u]! - h.centre[u]!, p[v]! - h.centre[v]!) };
};
/** Every closed loop of `holeRims(h)` as (t from the mouth, radius) of its first point, all its points checked on it. */
const loops = (h: Hole) => {
  const segs = holeRims(h);
  expect(segs.length % HOLE_SEGMENTS).toBe(0);
  const out: { t: number; r: number }[] = [];
  for (let i = 0; i < segs.length; i += HOLE_SEGMENTS) {
    const q = radial(h, segs[i]![0]);
    for (const [p] of segs.slice(i, i + HOLE_SEGMENTS)) {
      const s = radial(h, p);
      expect(Math.abs(s.t - q.t)).toBeLessThan(1e-12);
      expect(Math.abs(s.r - q.r)).toBeLessThan(1e-12);
    }
    out.push(q);
  }
  return out;
};
const has = (ls: { t: number; r: number }[], t: number, r: number) => ls.some((l) => Math.abs(l.t - t) < 1e-12 && Math.abs(l.r - r) < 1e-12);

describe('the exit piece (fu 572, spec §5)', () => {
  it.each(postures)('the Hole carries exit; the pieces are [head, bore, exit] (%s)', (_n, from) => {
    const h = freezeHole(holeInstances(board(1.5), { ...RX, from })[0]!);
    expect(h.exit).toEqual({ radius: 7 / 16, reach: 1 / 2 });
    const ps = holePieces(h);
    expect(ps.map(pieceRole)).toEqual(['head', 'bore', 'exit']);
    for (const p of ps) { expect('exit' in p).toBe(false); expect('head' in p).toBe(false); }
    const [head, bore, exit] = ps as [Hole, Hole, Hole];
    expect(holeEnvelope(h)[0]).toBe(head);
    expect(head).toMatchObject({ radius: 7 / 16, depth: 3 / 8, reach: 3 / 8, through: false });
    expect(radial(h, bore.centre)).toEqual({ t: 3 / 8, r: 0 });
    expect(bore).toMatchObject({ radius: 11 / 64, depth: 1.5 - 3 / 8 - 1 / 2, reach: 1.5 - 3 / 8 - 1 / 2, through: true, dir: h.dir });
    // On the far face, reversed, R₂ deep `exitHeadDepth`, blind.
    expect(radial(h, exit.centre)).toEqual({ t: 1.5, r: 0 });
    expect(exit.centre[2]).toBe(from === 'max' ? 0 : 1.5);
    expect(exit).toMatchObject({ axis: h.axis, dir: -h.dir, radius: 7 / 16, depth: 1 / 2, reach: 1 / 2, through: false, role: 'exit' });
    const bit: V3 = [0, 0, -h.dir];
    expect(exit.bit).toEqual(bit);
  });

  it('a row without an exit has no exit key, and its pieces are as before', () => {
    for (const row of [R, { ...R, head: undefined, headDiameter: undefined, headDepth: undefined }]) {
      const clean = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)) as unknown as HoleRow;
      const h = holeInstances(board(1.5), clean)[0]!;
      expect('exit' in h).toBe(false);
      for (const p of holePieces(h)) expect(pieceRole(p)).not.toBe('exit');
    }
    expect(holePieces(holeInstances(board(1.5), R)[0]!).map(pieceRole)).toEqual(['head', 'bore']);
  });

  it('a through row with a waiting point and an exit has no point piece', () => {
    const h = holeInstances(board(1.5), { ...RX, point: true })[0]!;
    expect('point' in h).toBe(false);
    expect(holePieces(h).map(pieceRole)).toEqual(['head', 'bore', 'exit']);
  });

  it('pieces of a frozen exit hole are frozen and memoised; an unfrozen exit is not memoised', () => {
    const h = freezeHole(holeInstances(board(1.5), RX)[0]!);
    const ps = holePieces(h);
    expect(holePieces(h)).toBe(ps);
    for (const p of ps) expect(Object.isFrozen(p) && Object.isFrozen(p.centre) && Object.isFrozen(p.bit)).toBe(true);
    const loose = holeInstances(board(1.5), RX)[0]!;
    // Everything frozen but `exit`: not frozen, so never memoised.
    const half = Object.freeze({ ...loose, centre: Object.freeze([...loose.centre]) as V3, bit: Object.freeze([...loose.bit]) as V3, head: Object.freeze({ ...loose.head! }) });
    expect(holePieces(half)).not.toBe(holePieces(half));
  });

  it('partGeometry freezes the exit: its holes\' pieces are memoised', () => {
    const g = partGeometry({ ...board(1.5), holes: [RX] });
    const h = g.holes[0]!;
    expect(Object.isFrozen(h.exit)).toBe(true);
    expect(holePieces(h)).toBe(holePieces(h));
  });
});

describe('the exit rims (fu 572, spec §7)', () => {
  it.each(postures)('the exit mouth on the far face, its step, and the bore\'s far ring at the step (%s)', (_n, from) => {
    const h = holeInstances(board(1.5), { ...RX, from })[0]!;
    const ls = loops(h);
    expect(ls).toHaveLength(6);
    expect(has(ls, 0, 7 / 16)).toBe(true);              // entry mouth
    expect(has(ls, 3 / 8, 7 / 16)).toBe(true);          // entry step, outer
    expect(has(ls, 3 / 8, 11 / 64)).toBe(true);         // entry step, inner (the bore's mouth)
    expect(has(ls, 1.5 - 1 / 2, 11 / 64)).toBe(true);   // the bore's far ring at the exit step
    expect(has(ls, 1.5 - 1 / 2, 7 / 16)).toBe(true);    // exit step, outer
    expect(has(ls, 1.5, 7 / 16)).toBe(true);            // exit mouth on the far face
    expect(has(ls, 1.5, 11 / 64)).toBe(false);          // no bore ring on the far face
  });

  it('a countersink entry with an exit: the junction once, then the bore\'s far ring and the exit\'s two', () => {
    const cs: HoleRow = { ...RX, head: 'countersink', headDiameter: 7 / 8, headDepth: undefined, headAngle: 82 };
    delete (cs as Partial<HoleRow>).headDepth;
    const h = holeInstances(board(1.5), cs)[0]!;
    const ls = loops(h);
    expect(ls).toHaveLength(5);
    expect(has(ls, 1.5 - 1 / 2, 11 / 64)).toBe(true);
    expect(has(ls, 1.5 - 1 / 2, 7 / 16)).toBe(true);
    expect(has(ls, 1.5, 7 / 16)).toBe(true);
  });

  it('a row without an exit keeps its rims exactly (appended, never reordered)', () => {
    const h = holeInstances(board(1.5), R)[0]!;
    expect(loops(h).map((l) => [l.t, l.r])).toEqual([[0, 7 / 16], [3 / 8, 7 / 16], [3 / 8, 11 / 64], [1.5, 11 / 64]]);
  });
});

describe('fu 577 (1): every rim point lies within the stock on a faulted row', () => {
  const cases: [string, HoleRow][] = [
    // A CONTROL: 3/8 + 1/2 meet inside 3/4" (a heads-meet fault) but neither piece alone outruns the part, so no clamp runs.
    ['entry 3/8 + exit 1/2 on 3/4" (control: no clamp)', RX],
    ['a through head 1" deep on 3/4", no exit', { ...R, headDepth: 1 }],
    ['an exit 1" deep on 3/4"', { ...RX, exitHeadDepth: 1 }],
    ['a countersink deeper than 3/4", no exit', (() => { const r: HoleRow = { ...R, head: 'countersink', headDiameter: 2, headAngle: 82 }; delete (r as Partial<HoleRow>).headDepth; return r; })()],
  ];
  it.each(cases)('%s', (_n, row) => {
    for (const [, from] of postures) {
      const h = holeInstances(board(0.75), { ...row, from })[0]!;
      const a = DIMS.indexOf(h.axis);
      const segs = holeRims(h);
      expect(segs.length).toBeGreaterThan(0);
      for (const s of segs) for (const p of s) {
        expect(p[a]!).toBeGreaterThanOrEqual(0);
        expect(p[a]!).toBeLessThanOrEqual(0.75);
      }
    }
  });
});
