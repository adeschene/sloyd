import { describe, expect, it } from 'vitest';
import { createBoard, partGeometry } from './document';
import { holeInStock, openPieces, pluggedEnds } from './holeFaults';
import { holePieces, pieceRole, type Hole } from './holes';
import { sharedOf } from './links';
import { resolveBoard } from './shapes';
import type { Board, HoleRow, Shape } from './types';

// fu 1085, plug-drawn spec: THE one decider of which counterbores are drawn plugged, and the X-ray void it changes.
// 30 x 12 x 3/4 side, 3/16 through, 3/8 x 3/8 counterbore from the top (plugs.test.ts's ROW); an exit row adds a far-side one.
const ROW: HoleRow = { id: 'r1', face: 'thickness', from: 'max', diameter: 3 / 16, depth: 'through', along: 'length', alongFrom: 'min', station: 2, count: 2, pitch: 4, acrossFrom: 'min', inset: 1, head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8 };
const EXIT: HoleRow = { ...ROW, exitHead: 'counterbore', exitHeadDiameter: 3 / 8, exitHeadDepth: 1 / 8 };
const side = (rows: HoleRow[]): Board => createBoard({ id: 's', name: 'Side', length: 30, width: 12, thickness: 0.75, holes: rows });
const holesOf = (b: Board): Hole[] => [...partGeometry(b).holes];
const first = (rows: HoleRow[]) => { const b = side(rows); return { b, h: holesOf(b)[0]! }; };
const roles = (ps: readonly Hole[]) => ps.map(pieceRole);

describe('pluggedEnds (spec §3)', () => {
  it('a plugged mouth counterbore: head only', () => {
    const { b, h } = first([{ ...ROW, plug: true }]);
    expect(pluggedEnds(b, h)).toEqual({ head: true, exit: false });
  });
  it('an unplugged row: neither', () => {
    const { b, h } = first([ROW]);
    expect(pluggedEnds(b, h)).toEqual({ head: false, exit: false });
  });
  it('exitPlug alone: exit only; both: both', () => {
    const e = first([{ ...EXIT, exitPlug: true }]);
    expect(pluggedEnds(e.b, e.h)).toEqual({ head: false, exit: true });
    const both = first([{ ...EXIT, plug: true, exitPlug: true }]);
    expect(pluggedEnds(both.b, both.h)).toEqual({ head: true, exit: true });
  });
  it('a countersunk mouth (even with a stray plug) with a plugged exit counterbore: exit only', () => {
    const { b, h } = first([{ ...EXIT, head: 'countersink', headDepth: undefined, headAngle: 82, plug: true, exitPlug: true }]);
    expect(pluggedEnds(b, h)).toEqual({ head: false, exit: true });
  });
  it('a hole whose row id matches nothing: neither', () => {
    const { b, h } = first([{ ...ROW, plug: true }]);
    expect(pluggedEnds(b, { ...h, row: 'pin:x' })).toEqual({ head: false, exit: false });
    expect(pluggedEnds(b, { ...h, row: '' })).toEqual({ head: false, exit: false });
  });
  it('a plugged hole outside the stock: neither (the ghost draws only clean holes)', () => {
    const { b, h } = first([{ ...ROW, plug: true, inset: -1 }]);
    expect(holeInStock(b, h)).toBe(false);
    expect(pluggedEnds(b, h)).toEqual({ head: false, exit: false });
  });
  it('a Definition copy of a plugged part reads its Shape\'s rows', () => {
    const src = side([{ ...ROW, plug: true }]);
    const shape = { id: 'sh', ...sharedOf(src) } as Shape;
    const user = { id: 'u', name: 'U', position: [0, 0, 0] as [number, number, number], rotation: 0 as const, shape: 'sh' };
    const copy = resolveBoard(new Map([['sh', shape]]), user)!;
    expect(pluggedEnds(copy, holesOf(copy)[0]!)).toEqual({ head: true, exit: false });
  });
});

describe('openPieces (spec §3)', () => {
  it('a plugged head: no head piece, the bore kept', () => {
    const { b, h } = first([{ ...ROW, plug: true }]);
    expect(roles(holePieces(h))).toEqual(['head', 'bore']);
    expect(roles(openPieces(b, h))).toEqual(['bore']);
  });
  it('a plugged exit: no exit piece', () => {
    const { b, h } = first([{ ...EXIT, exitPlug: true }]);
    expect(roles(holePieces(h))).toContain('exit');
    expect(roles(openPieces(b, h))).toEqual(['head', 'bore']);
  });
  it('unplugged: the very pieces of holePieces', () => {
    const { b, h } = first([EXIT]);
    const open = openPieces(b, h);
    expect(open).toEqual(holePieces(h));
    open.forEach((p, i) => expect(p).toBe(holePieces(h)[i]));
  });
});

