import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument, validateDimensions, worldParts } from './document';
import type { AngleDimension, Board, DimAnchor, SloydDocument } from './types';
import { IMPERIAL } from '../units/length';
import { snapPointsFor } from './snapPoints';
import { anchorsOf } from './dimAnchors';
import { anchorFor, angleOf, angleText, dimensionShown, dimensionViews, flatNote, placedDimLines, rekeyDimensions, skewAngleNote, turnDimensions } from './placedDims';

// Angle dimensions (fu 1204, schema 89).
const at = (x: number, y: number, z: number): DimAnchor => ({ at: [x, y, z] });
const angle = (apex: DimAnchor, a: DimAnchor, b: DimAnchor, id = 'd'): AngleDimension => ({ id, axis: 'angle', apex, a, b });
const deg = (parts: readonly Board[], d: AngleDimension) => { const r = angleOf(parts, d); return typeof r === 'string' ? r : r.deg; };
const on = (parts: readonly Board[], x: number, y: number, z: number): DimAnchor => {
  for (const b of parts) for (const p of snapPointsFor(b)) if (Math.hypot(p.at[0] - x, p.at[1] - y, p.at[2] - z) < 1e-6) return anchorFor(parts, p)!;
  throw new Error(`no point at ${x}, ${y}, ${z}`);
};
const corner = (part: string, length: 0 | 1, width: 0 | 1): DimAnchor => ({ part, frac: { length, width, thickness: 0 } });

describe('the value', () => {
  it('the angle at the corner, whatever the sides\' lengths and whichever comes first', () => {
    const d = angle(at(1, 2, 3), at(1 + 9, 2, 3), at(1 + 3, 2 + 4, 3));
    expect(deg([], d)).toBeCloseTo(53.1301, 4);
    expect(deg([], { ...d, a: d.b, b: d.a })).toBeCloseTo(53.1301, 4);
    expect(deg([], angle(at(0, 0, 0), at(5, 0, 0), at(-3, 4, 0)))).toBeCloseTo(126.8699, 4);   // past 90, never its supplement
  });
  it('a tapered leg against its foot', () => {
    const leg: Board = { ...createBoard({ id: 'l', length: 28, width: 1.5, thickness: 1.5, position: [0, 0, 0] }), posture: 'upright',
      angleCuts: [{ id: 'c', kind: 'taper', face: 'width', from: 'min', along: 'length', alongFrom: 'min', points: [[0, 0.5], [20, 0]] }] };
    const d = angle(on([leg], 0.5, 0, 1.5), on([leg], 0, 20, 1.5), on([leg], 1.5, 0, 1.5));
    expect(deg([leg], d)).toBeCloseTo(91.4321, 4);
    expect(dimensionViews([leg], d)).toEqual(['front']);
  });
  it('follows a resize; lined up it is flat, never detached; a gone part is detached', () => {
    const b = (length: number, width: number) => createBoard({ id: 'p', length, width, thickness: 1 });
    const d = angle(corner('p', 0, 0), corner('p', 1, 0), corner('p', 1, 1));
    expect(deg([b(10, 10)], d)).toBeCloseTo(45, 9);
    expect(deg([b(20, 10)], d)).toBeCloseTo(26.5651, 4);
    for (const bad of [angle(at(0, 0, 0), at(1, 0, 0), at(3, 0, 0)), angle(at(0, 0, 0), at(1, 0, 0), at(-3, 0, 0)), angle(at(0, 0, 0), at(0, 0, 0), at(3, 0, 0)), angle(at(0, 0, 0), at(3, 0, 0), at(0, 0, 0)), angle(at(0, 0, 0), at(3, 0, 0), at(0, 1e-12, 0))])
      expect(angleOf([], bad)).toBe('flat');
    for (const k of ['apex', 'a', 'b'] as const) expect(angleOf([b(10, 10)], { ...d, [k]: corner('gone', 0, 0) })).toBe('detached');
  });
  it('prints one decimal, none on a whole number', () => expect([45, 22.5, 91.43, 89.96, 0.04].map(angleText)).toEqual(['45°', '22.5°', '91.4°', '90°', '0°']));
});

describe('the corner counts wherever an end does', () => {
  const d = angle(corner('i/v', 0, 0), at(5, 0, 0), at(0, 5, 0));
  it('its anchors, the re-key and hidden', () => {
    expect(anchorsOf(d)).toEqual([d.apex, d.a, d.b]);
    const doc = { ...createDocument('T'), dimensions: [d] };
    expect(rekeyDimensions(doc, (p) => (p === 'i/v' ? 'v2' : p)).dimensions).toEqual([{ ...d, apex: corner('v2', 0, 0) }]);
    expect(rekeyDimensions(doc, (p) => p)).toBe(doc);
    const parts = [createBoard({ id: 'v', length: 4, width: 4, thickness: 1 })];
    const dv = { ...d, apex: corner('v', 0, 0) };
    expect([dimensionShown(parts, dv, new Set()), dimensionShown(parts, dv, new Set(['v'])), dimensionShown([], dv, new Set())]).toEqual([true, false, false]);
    expect(dimensionShown(parts, angle(at(0, 0, 0), at(1, 0, 0), at(2, 0, 0)), new Set())).toBe(false);
  });
  it('turning its part leaves it as it is', () => {
    const before: SloydDocument = { ...createDocument('T'), boards: [createBoard({ id: 'p', length: 30, width: 40, thickness: 1 })], dimensions: [angle(corner('p', 0, 0), corner('p', 1, 0), corner('p', 1, 1))] };
    const after = { ...before, boards: [{ ...before.boards[0]!, rotation: 90 as const }] };
    expect(turnDimensions(before, after)).toBe(after);
    expect(deg(worldParts(after), after.dimensions[0] as AngleDimension)).toBeCloseTo(53.1301, 4);
  });
});

describe('on the sheet', () => {
  it('in the one view its plane is parallel to, in that view\'s own coordinates', () => {
    const front = angle(at(1, 2, 7), at(5, 2, 7), at(1, 6, 7), 'f');
    const side = angle(at(1, 2, 7), at(1, 2, 3), at(1, 6, 7), 's');
    const top = angle(at(1, 2, 7), at(1, 2, 3), at(5, 2, 7), 't');
    const out = placedDimLines([], [front, side, top], IMPERIAL);
    expect(out.front.angles).toEqual([{ id: 'f', apex: [1, 2], a: [5, 2], b: [1, 6], label: '90°', ring: 0 }]);
    expect(out.side.angles).toEqual([{ id: 's', apex: [-7, 2], a: [-3, 2], b: [-7, 6], label: '90°', ring: 0 }]);
    expect(out.top.angles.map((x) => x.id)).toEqual(['t']);
    expect([out.front.h, out.front.v, out.front.slanted, out.skew, out.detached, out.flat]).toEqual([[], [], [], [], 0, 0]);
  });
  it('one side out of the paper is enough to keep it off: named, not drawn', () => {
    const lean = angle(at(0, 0, 0), at(5, 0, 0), at(0, 5, 1));
    const out = placedDimLines([], [lean, { ...lean, id: 'e', a: at(0, 5, 1), b: at(5, 0, 0) }], IMPERIAL);
    expect([out.front.angles, out.side.angles, out.top.angles, out.skewAngles]).toEqual([[], [], [], ['90°', '90°']]);
    expect(skewAngleNote(out.skewAngles)).toBe('2 angles not drawn: they slant out of all three views (90°, 90°)');
  });
  it('further ones at the same corner are ringed; flat and detached ones counted apart', () => {
    const c = at(0, 0, 0);
    const out = placedDimLines([], [angle(c, at(5, 0, 0), at(0, 5, 0), 'a'), angle(at(9, 0, 0), at(5, 0, 0), at(9, 5, 0), 'b'), angle(c, at(5, 0, 0), at(5, 5, 0), 'c'),
      angle(c, at(1, 0, 0), at(2, 0, 0), 'x'), angle(corner('gone', 0, 0), at(1, 0, 0), at(0, 2, 0), 'y')], IMPERIAL);
    expect(out.front.angles.map((x) => [x.id, x.ring])).toEqual([['a', 0], ['b', 0], ['c', 1]]);
    expect([out.flat, out.detached]).toEqual([1, 1]);
    expect([flatNote(1), flatNote(2)]).toEqual(['1 angle not drawn: its points are in one line', '2 angles not drawn: their points are in one line']);
  });
});

describe('schema 89', () => {
  const raw = { id: 'd', axis: 'angle', apex: { at: [0, 0, 0] }, a: { at: [1, 0, 0] }, b: { at: [0, 1, 0] } };
  it('keeps a whole one, its part gone or its points in one line too; drops one with a bad anchor; carries no stray key', () => {
    expect(validateDimensions([{ ...raw, view: 'top', value: 90 }])).toEqual([raw]);
    expect(validateDimensions([{ ...raw, apex: corner('gone', 0, 0) }, { ...raw, id: 'e', b: raw.a }])).toHaveLength(2);
    for (const k of ['apex', 'a', 'b']) for (const bad of [undefined, { at: [0, 0] }, { part: 'p' }]) expect(validateDimensions([{ ...raw, [k]: bad }])).toEqual([]);
    expect(validateDimensions([raw, raw]).map((x) => x.id)[1]).not.toBe('d');
  });
  it('survives a load', () => {
    const doc = { ...createDocument('T'), dimensions: [angle(at(0, 0, 0), at(1, 0, 0), at(0, 1, 0))] };
    expect(migrateDocument(JSON.parse(JSON.stringify(doc))).dimensions).toEqual(doc.dimensions);
  });
});
