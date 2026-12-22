import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument, worldParts } from './document';
import { boardCenter } from './geometry';
import { mirrorInPlace, mirrorPart, placeBoard } from './frames';
import { isSwing, leanMap, leans, planAngle, pivotKeptPosition, slopeOf, swings, tilts } from './lean';
import { fromWorld, toWorld } from './snapPoints';
import { partBounds } from './worldBounds';
import { partAxis } from './legSockets';
import { sectionCaps } from './section';
import { mapWorld, postureRefusal, writeBackFlat } from './treeEdit';
import { linksToShapes } from './linksToShapes';
import { flatDocument } from './document';
import { leanNote } from './featureKeys';
import { offAxisWords } from './offAxisText';
import type { Board, SloydDocument } from './types';

// 30° in plan on a 24 x 2 x 1 rail: every expectation below is worked by hand from the rotation, never from leanMap.
const S = Math.tan(Math.PI / 6);
const C = Math.cos(Math.PI / 6);
const SN = 0.5;
const rail = (o: Partial<Board> = {}): Board =>
  createBoard({ id: 'r', name: 'Rail', posture: 'flat', length: 24, width: 2, thickness: 1, position: [10, 5, 20], swing: S, ...o });
const near = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 9));
const docWith = (...boards: Board[]): SloydDocument => ({ ...createDocument(), boards });

describe('a level part at an angle in plan (fu 475, spec D1-D7)', () => {
  it('turns the way Turn does, +X toward -Z, about the box centre', () => {
    // The max end's centre: 12 from the centre (22, 5.5, 21) along (cos 30, 0, -sin 30).
    near(toWorld(rail(), { length: 24, width: 1, thickness: 0.5 }), [22 + 12 * C, 5.5, 21 - 12 * SN]);
    // A swing of 45 and one of -45 on the next quarter turn are the same placement of the same wood.
    const a = rail({ position: [-12, 0, -1], swing: 1 });
    const b = rail({ position: [-1, 0, -12], rotation: 90, swing: -1 });
    for (const p of [{ length: 0, width: 0, thickness: 0 }, { length: 24, width: 2, thickness: 1 }]) near(toWorld(a, p), toWorld(b, p));
  });
  it('fromWorld undoes it, and the axis runs through the middle of the wood', () => {
    const p = { length: 3, width: 0.5, thickness: 0.25 };
    const q = fromWorld(rail(), toWorld(rail(), p));
    near([q.length, q.width, q.thickness], [3, 0.5, 0.25]);
    const ax = partAxis(rail());
    expect(ax.p[1]).toBe(5.5);
    near(ax.u, [C, 0, -SN]);
  });
  it('bounds are the turned box, once', () => {
    const { min, max } = partBounds(rail());
    near([max[0] - min[0], max[1] - min[1], max[2] - min[2]], [24 * C + 2 * SN, 1, 24 * SN + 2 * C]);
    near([(min[0] + max[0]) / 2, (min[2] + max[2]) / 2], [22, 21]);
  });
  it('leans is the off-axis predicate; tilts only a leaning leg; both agree with the map', () => {
    expect([leans(rail()), swings(rail()), tilts(rail())]).toEqual([true, true, false]);
    const up = rail({ posture: 'upright' });
    expect([leans(up), leanMap(up)]).toEqual([false, null]);
    const { swing: _s, ...plain } = rail();
    expect(leanMap(plain)).toBeNull();
  });
  it('a mirror negates it: every point is the reflection', () => {
    const b = rail({ rotation: 90 });
    for (const [l, w, t] of [[0, 0, 0], [24, 2, 1], [7, 0.5, 1]] as const) {
      const [x, y, z] = toWorld(b, { length: l, width: w, thickness: t });
      // mirrorDim is length on a flat part, so the reflected wood's same point is at 24 - l.
      near(toWorld(mirrorPart(b), { length: 24 - l, width: w, thickness: t }), [-x, y, z]);
    }
    expect(mirrorInPlace(b).swing).toBe(-S);
  });
  it('an assembly turned a quarter carries it unchanged', () => {
    const placed = placeBoard({ position: [3, 0, 4], rotation: 90 }, rail());
    expect(placed.swing).toBe(S);
    const [x, y, z] = toWorld(rail(), { length: 24, width: 2, thickness: 0 });
    near(toWorld(placed, { length: 24, width: 2, thickness: 0 }), [3 + z, y, 4 - x]);
  });
  it('a resize keeps the plan centre and the bottom', () => {
    const next = { ...rail(), length: 30, thickness: 2, position: pivotKeptPosition(rail(), { length: 30, thickness: 2 }) };
    near(boardCenter(next), [22, 6, 21]);
    expect(next.position[1]).toBe(5);
  });
  it('planAngle takes the nearest quarter turn, and keeps 45 on the lower one', () => {
    expect(planAngle(60)).toEqual({ rotation: 90, swing: slopeOf(-30) });
    expect(planAngle(45)).toEqual({ rotation: 0, swing: slopeOf(45) });
    expect(planAngle(-60)).toEqual({ rotation: 270, swing: slopeOf(30) });
    expect(planAngle(270)).toEqual({ rotation: 270, swing: undefined });
    expect(planAngle(360)).toEqual({ rotation: 0, swing: undefined });
  });
  it('the section cap lies on the plane and spans the turned section', () => {
    const cap = sectionCaps(rail(), { axis: 'side', at: 22, flip: false })!;
    const pts = cap.pieces.flat();
    expect(pts.length).toBeGreaterThan(3);
    for (const p of pts) expect(p[0]).toBeCloseTo(22, 9);
    const zs = pts.map((p) => p[2]);
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(2 / C, 9);
    const ys = pts.map((p) => p[1]);
    near([Math.min(...ys), Math.max(...ys)], [5, 6]);
    // The same part at another angle is another cap, though nothing else about it moved (the cap cache's key).
    const other = sectionCaps(rail({ swing: S / 2 }), { axis: 'side', at: 22, flip: false })!.pieces.flat().map((p) => p[2]);
    expect(Math.max(...other) - Math.min(...other)).toBeCloseTo(2 * Math.hypot(1, S / 2), 9);
  });
});

describe('storing it (schema 86)', () => {
  const load = (b: object) => (migrateDocument(JSON.parse(JSON.stringify({ ...docWith(rail()), boards: [{ ...rail(), ...b }] }))).boards[0] as Board);
  it('keeps a good one and drops a bad one, never the part', () => {
    expect(CURRENT_VERSION).toBe(89);
    expect(load({}).swing).toBe(S);
    for (const bad of [0, 1.01, -1.01, 'x', null, 1e999]) expect('swing' in load({ swing: bad })).toBe(false);
    expect('swing' in load({ posture: 'upright' })).toBe(false);
    expect([isSwing(NaN), isSwing(-1), isSwing(0)]).toEqual([false, true, false]);
  });
  it('is placement: linked parts keep their own, and an edit of one leaves the other', () => {
    const { swing: _s, ...plain } = rail();
    const { id: _i, name: _n, position: _p, rotation: _r, ...fields } = plain;
    const doc = { ...createDocument(), shapes: [{ id: 's', ...fields }], boards: [
      { id: 'a', name: 'A', position: [0, 0, 0], rotation: 0, shape: 's', swing: S },
      { id: 'b', name: 'B', position: [0, 9, 0], rotation: 90, shape: 's' }] } as unknown as SloydDocument;
    const back = migrateDocument(JSON.parse(JSON.stringify(doc)));
    expect(worldParts(back).map((b) => b.swing)).toEqual([S, undefined]);
    const next = mapWorld(back, (w) => w.map((b) => (b.id === 'b' ? { ...b, swing: -S } : b)));
    expect(worldParts(next).map((b) => b.swing)).toEqual([S, -S]);
    expect('swing' in next.shapes[0]!).toBe(false);
    const cleared = mapWorld(next, (w) => w.map((b) => (b.id === 'a' ? { ...b, swing: undefined } : b)));
    expect('swing' in cleared.boards[0]!).toBe(false);
    // Standing B up would strand A's angle: posture is on the Shape.
    expect(postureRefusal(cleared, ['a'], 'upright')).toMatch(/angle in plan/);
    expect(postureRefusal(cleared, ['a'], 'on-edge')).toBeNull();
  });
  it('an edit through a mirrored assembly lands as typed', () => {
    const def = { id: 'd', boards: [rail()], instances: [], hardware: [] };
    const doc = { ...createDocument(), definitions: [def], instances: [{ id: 'i', name: 'I', definition: 'd', position: [0, 0, 0], rotation: 90, mirrored: true }] } as unknown as SloydDocument;
    expect(worldParts(doc)[0]!.swing).toBe(-S);
    const next = mapWorld(doc, (w) => w.map((b) => ({ ...b, swing: 0.25 })));
    expect(worldParts(next)[0]!.swing).toBe(0.25);
    expect((next.definitions[0]!.boards[0] as Board).swing).toBe(-0.25);
    near(worldParts(next)[0]!.position, worldParts(doc)[0]!.position);
  });
});

describe('writers that rebuild a part keep it', () => {
  it('linking parts by role leaves each its own angle', () => {
    const doc = docWith(rail({ id: 'a', name: 'A' }), rail({ id: 'b', name: 'B', position: [0, 9, 0], swing: -S }));
    const out = linksToShapes(doc, new Map([[doc.boards[0]!, 'x'], [doc.boards[1]!, 'x']]));
    expect(out.shapes).toHaveLength(1);
    expect(worldParts(out).map((b) => b.swing)).toEqual([S, -S]);
  });
  it('writing a whole flat result back leaves linked parts theirs', () => {
    const { swing: _s, ...plain } = rail();
    const { id: _i, name: _n, position: _p, rotation: _r, ...fields } = plain;
    const doc = migrateDocument(JSON.parse(JSON.stringify({ ...createDocument(), shapes: [{ id: 's', ...fields }], boards: [
      { id: 'a', name: 'A', position: [0, 0, 0], rotation: 0, shape: 's', swing: S },
      { id: 'b', name: 'B', position: [0, 9, 0], rotation: 0, shape: 's', swing: -S }] })));
    const flat = flatDocument(doc).boards as Board[];
    const out = writeBackFlat(doc, flat, flat.map((b) => ({ ...b, length: 20 })));
    expect(out.shapes).toHaveLength(1);
    expect(worldParts(out).map((b) => [b.length, b.swing])).toEqual([[20, S], [20, -S]]);
  });
  it('two placements whose parts differ only in the angle stop sharing a definition', () => {
    const at = (id: string, x: number) => ({ id, name: id, definition: 'd', position: [x, 0, 0], rotation: 0 });
    const doc = { ...createDocument(), definitions: [{ id: 'd', boards: [rail()], instances: [], hardware: [] }], instances: [at('i', 0), at('j', 60)] } as unknown as SloydDocument;
    const flat = flatDocument(doc).boards as Board[];
    const out = writeBackFlat(doc, flat, flat.map((b, k) => (k === 1 ? { ...b, swing: -S } : b)));
    expect(worldParts(out).map((b) => b.swing)).toEqual([S, -S]);
  });
});

it('the words name the angle, not a lean', () => {
  expect(leanNote(rail())).toBe('Rail: 30.0° off square in plan');
  expect(offAxisWords(rail(), 'Rail leans — clear the lean before biscuiting its joints.'))
    .toBe('Rail sits at an angle in plan — set its angle to 0 before biscuiting its joints.');
});
