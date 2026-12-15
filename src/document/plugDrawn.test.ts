import { describe, expect, it } from 'vitest';
import { createBoard, partGeometry } from './document';
import { holeInStock, holeVoid, openPieces, pluggedEnds } from './holeFaults';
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

describe('holeVoid with plugged ends (spec §5)', () => {
  const ringOf = (v: ReturnType<typeof holeVoid>[number], i: 0 | 1) => v.walls[i];
  // Geometry worked out from the row, not read from holeVoid: a ring's radius is its vertices' mean distance from their centroid,
  // a piece's depth the distance between its two rings' centroids.
  const centroid = (r: readonly (readonly number[])[]) => [0, 1, 2].map((k) => r.reduce((s, p) => s + p[k]!, 0) / r.length);
  const dist = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
  const radius = (r: readonly (readonly number[])[]) => { const c = centroid(r); return r.reduce((s, p) => s + dist([...p], c), 0) / r.length; };
  const depth = (w: readonly [readonly (readonly number[])[], readonly (readonly number[])[]]) => dist(centroid(w[0]), centroid(w[1]));
  it('an unplugged exit row: head, bore and exit pieces, as before (literal geometry and caps)', () => {
    const { b, h } = first([EXIT]);
    const v = holeVoid(b, h);
    expect(v).toHaveLength(3);
    const [hd, bo, ex] = v as [typeof v[number], typeof v[number], typeof v[number]];
    // head: 3/8 wide counterbore 3/8 deep; bore 3/16 wide, 3/4 - 3/8 - 1/8 = 1/4 deep; exit 3/8 wide, 1/8 deep.
    expect([radius(hd.walls[0]), radius(hd.walls[1]), depth(hd.walls)].map((x) => +x.toFixed(4))).toEqual([0.1875, 0.1875, 0.375]);
    expect([radius(bo.walls[0]), radius(bo.walls[1]), depth(bo.walls)].map((x) => +x.toFixed(4))).toEqual([0.0938, 0.0938, 0.25]);
    expect([radius(ex.walls[0]), radius(ex.walls[1]), depth(ex.walls)].map((x) => +x.toFixed(4))).toEqual([0.1875, 0.1875, 0.125]);
    // head: a disc at the mouth, an annulus at the step opening onto the bore's mouth ring.
    expect(hd.caps).toEqual([{ outer: hd.walls[0] }, { outer: hd.walls[1], inner: bo.walls[0] }]);
    // bore: open at both ends (into the head and into the exit).
    expect(bo.caps).toEqual([]);
    // exit: a disc at the far face, an annulus at its step opening onto the bore's far ring.
    expect(ex.caps).toEqual([{ outer: ex.walls[0] }, { outer: ex.walls[1], inner: bo.walls[1] }]);
  });
  it('a plugged head (no exit): one piece, the bore, capped at mouth and far end', () => {
    const { b, h } = first([{ ...ROW, plug: true }]);
    const v = holeVoid(b, h);
    expect(v).toHaveLength(1);
    expect(v[0]!.caps).toEqual([{ outer: ringOf(v[0]!, 0) }, { outer: ringOf(v[0]!, 1) }]);
    expect(v[0]!.walls[0]).toEqual(holeVoid({ ...b, holes: [ROW] }, h)[1]!.walls[0]);
    expect(depth(v[0]!.walls)).toBeCloseTo(0.375, 4); // 3/4 - the 3/8 counterbore: the bore alone
  });
  it('a plugged exit only: the head piece unchanged, the bore ends in a disc, no exit piece', () => {
    const open = first([EXIT]);
    const plugged = first([{ ...EXIT, exitPlug: true }]);
    const o = holeVoid(open.b, open.h);
    const v = holeVoid(plugged.b, plugged.h);
    expect(v).toHaveLength(2);
    expect(v[0]).toEqual(o[0]);
    expect(v[1]!.walls).toEqual(o[1]!.walls);
    expect(v[1]!.caps).toEqual([{ outer: v[1]!.walls[1] }]);
  });
  it('both plugged: the bore alone, capped at both ends', () => {
    const { b, h } = first([{ ...EXIT, plug: true, exitPlug: true }]);
    const v = holeVoid(b, h);
    expect(v).toHaveLength(1);
    expect(v[0]!.caps).toEqual([{ outer: v[0]!.walls[0] }, { outer: v[0]!.walls[1] }]);
  });
});
