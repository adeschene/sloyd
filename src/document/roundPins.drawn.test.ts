import { describe, expect, it } from 'vitest';
import { IMPERIAL } from '../units/length';
import { createBoard } from './document';
import { buildDiagrams } from './diagram';
import { pinHoles } from './drawbore';
import { partGeometry } from './bodies';
import { cutHoleRims, holeInStock } from './holeFaults';
import { boardSnapPoints } from './snapPoints';
import type { Board, HoleRow, Mortise, RectTenon, RoundTenon } from './types';

// fu 1099 (d), round pins spec R6, builder check Q6: the pins gathered (`pinHoles`) and drawn.
const T: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 3, pinDiameter: 0.25, pinAt: 1, pinAcross: 'thickness' };
const rung = (t: Partial<RoundTenon> = {}, over: Partial<Board> = {}) =>
  createBoard({ id: 'rung', name: 'Rung', length: 20, width: 2, thickness: 2, tenons: [{ ...T, ...t }], ...over });
const ROW: HoleRow = {
  id: 's', face: 'width', from: 'min', diameter: 0.75, depth: 1.0625, along: 'length', alongFrom: 'min', station: 10,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75, pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'thickness', pinFrom: 'min',
};
const leg = (r: Partial<HoleRow> = {}, over: Partial<Board> = {}) =>
  createBoard({ id: 'leg', name: 'Leg', length: 20, width: 1.5, thickness: 1.5, holes: [{ ...ROW, ...r }], ...over });

describe('pinHoles gathers the round pins (spec R6)', () => {
  it('a clean pin on a built tenon, a clean socket pin', () => {
    expect(pinHoles(rung()).map((h) => h.row)).toEqual(['pin:t']);
    expect(pinHoles(leg()).map((h) => h.row)).toEqual(['pin:s']);
  });

  it('order: rect tenons, round tenons, mortises, socket rows', () => {
    const rect: RectTenon = { id: 'r', end: 'min', length: 1, width: 1, widthFrom: 'min', widthInset: 0.5, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.75, pinDiameter: 0.25, pinAt: 0.5 };
    const mortise: Mortise = { id: 'm', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 4, acrossFrom: 'min', inset: 1, long: 1, short: 0.25, depth: 1, pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min' };
    const hole: HoleRow = { ...ROW, station: 7, depth: 1, inset: 1, pinAt: 0.5 };
    const b = rung({}, { rectTenons: [rect], mortises: [mortise], holes: [hole] });
    expect(pinHoles(b).map((h) => h.row)).toEqual(['pin:r', 'pin:t', 'pin:m', 'pin:s']);
  });

  it('a faulted pin, or a pin on a tenon that does not build, draws nothing', () => {
    expect(pinHoles(rung({ pinAt: 2.95 }))).toEqual([]);
    expect(pinHoles(rung({ length: 25 }))).toEqual([]);
    expect(pinHoles(leg({ pinAt: 1 }))).toEqual([]);
  });

  it('partGeometry carries both, never board.holes', () => {
    expect(partGeometry(rung()).holes.map((h) => h.row)).toEqual(['pin:t']);
    const l = leg();
    expect(partGeometry(l).holes.map((h) => h.row)).toEqual(['s', 'pin:s']);
    expect(l.holes.map((r) => r.id)).toEqual(['s']);
  });
});

describe('round mouths (builder check Q6)', () => {
  it('the tenon pin takes the clipped path: never in stock, no rim lines', () => {
    const b = rung();
    const h = partGeometry(b).holes[0]!;
    expect(holeInStock(b, h)).toBe(false);
    expect(cutHoleRims(b, h)).toEqual([]);
  });

  it('the tenon pin offers no mouth-centre snap point; the socket pin does', () => {
    const b = rung();
    const near = (p: { at: readonly number[] }, q: readonly number[]) => p.at.every((v, i) => Math.abs(v - q[i]!) < 1e-9);
    const plain = boardSnapPoints(rung({ pinDiameter: undefined, pinAt: undefined, pinAcross: undefined }));
    expect(boardSnapPoints(b).length).toBe(plain.length);
    // The socket pin is through: its two mouth centres (world points) beside the unpinned leg's.
    const centres = (x: Board) => boardSnapPoints(x).filter((p) => p.kind === 'face-center');
    const bare = centres(leg({ pinDiameter: undefined, pinAt: undefined, pinAcross: undefined, pinFrom: undefined }));
    const got = centres(leg());
    expect(got.length).toBe(bare.length + 2);
    expect(bare.every((p) => got.some((q) => near(q, p.at)))).toBe(true);
  });

  it('the socket pin draws as any bore: whole, with its rims', () => {
    const l = leg();
    const h = partGeometry(l).holes.find((x) => x.row === 'pin:s')!;
    expect(holeInStock(l, h)).toBe(true);
    expect(cutHoleRims(l, h).length).toBeGreaterThan(0);
  });
});

describe('the part diagram (fu 1105 path)', () => {
  it('the socket pin opens its entry view and draws its circle there', () => {
    const v = buildDiagrams(leg(), IMPERIAL).find((x) => x.key === 'thickness|min');
    expect(v?.holes).toEqual([{ row: 'pin:s', index: 0, h: 10, v: 0.5, r: 0.125 }]);
  });

  it('the tenon pin\'s circle on its pinAcross view', () => {
    const v = buildDiagrams(rung(), IMPERIAL).find((x) => x.key === 'thickness|min');
    expect(v?.holes).toEqual([{ row: 'pin:t', index: 0, h: 18, v: 1, r: 0.125 }]);
  });
});
