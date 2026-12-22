import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, migrateDocument, CURRENT_VERSION } from '../document/document';
import { dimensionValue, offsetOf, placedDimLines, takesRow } from '../document/placedDims';
import { flatDocument, worldParts } from '../document/tree';
import { IMPERIAL } from '../units/length';
import { placedDimsDrawn } from '../viewport/dimLabels';
import type { LengthDimension, PlacedDimension, SloydDocument } from '../document/types';

// A placed length's line stood off its points, and the row it asks for (fu 616; spec 2026-12-22-sloyd-dimension-placing-design.md).
const s = () => useStore.getState();
const at = (part: string, length: 0 | 1, width: 0 | 1 = 0) => ({ part, frac: { length, width, thickness: 0 as const } });
/** Along the length of one flat part: X at turn 0. */
const along: LengthDimension = { id: 'd', a: at('p', 0), b: at('p', 1), axis: 'x' };
const docWith = (dims: PlacedDimension[], more: Partial<SloydDocument> = {}): SloydDocument => ({
  ...createDocument('T'), boards: [createBoard({ id: 'p', length: 20, width: 4, thickness: 1, position: [1, 2, 3] }), createBoard({ id: 'q', length: 20, width: 4, thickness: 1, position: [1, 12, 3] })],
  dimensions: dims, ...more,
});
const dim = () => s().doc.dimensions[0] as LengthDimension;
const drawn = () => placedDimsDrawn(s().doc, [])[0]!;
beforeEach(() => s().replaceDocument(docWith([along])));

describe('the offset, drawn', () => {
  it('none: the line on its points, no leg, as before; one: the line stands off, a dashed leg from each point, the value the same', () => {
    expect(drawn()).toMatchObject({ line: [[1, 2, 3], [21, 2, 3]], legs: [] });
    s().setDimensionOffset('d', [0, 5, 0]);
    expect(drawn()).toMatchObject({ line: [[1, 7, 3], [21, 7, 3]], legs: [[[1, 2, 3], [1, 7, 3]], [[21, 7, 3], [21, 2, 3]]], mid: [11, 7, 3], text: '20"' });
    expect(drawn().ticks.map((t) => t[0][1])).toEqual([6.75, 6.75]);
    expect(dimensionValue(worldParts(s().doc), dim())).toBe(20);
  });
  it('points not level: the far leg runs from the line straight to its point, square to it', () => {
    s().replaceDocument(docWith([{ ...along, b: at('q', 1), offset: [0, 4, 0] }]));
    expect(drawn()).toMatchObject({ line: [[1, 6, 3], [21, 6, 3]], legs: [[[1, 2, 3], [1, 6, 3]], [[21, 6, 3], [21, 12, 3]]] });
  });
  it('a straight one: only what is square to it counts, whichever way an edit turns it', () => {
    s().replaceDocument(docWith([{ ...along, axis: 'aligned', b: at('q', 1), offset: [0, 0, 6] }]));
    expect(drawn().line).toEqual([[1, 2, 9], [21, 12, 9]]);
    expect(drawn().legs).toEqual([[[1, 2, 3], [1, 2, 9]], [[21, 12, 3], [21, 12, 9]]]);
    s().setDimensionOffset('d', [0, 5, 0]);   // the run is (20, 10): 5 up leaves (−2, 4)
    dim().offset!.forEach((c, i) => expect(c).toBeCloseTo([-2, 4, 0][i]!, 12));
    expect(offsetOf({ ...dim(), offset: [2, 1, 0] }, [0, 0, 0], [20, 10, 0])).toBeNull();
  });
});

describe('the store', () => {
  it('one undo entry; what runs along the dimension is not kept; the same again, or nothing left, writes nothing or takes the key off', () => {
    const past = s().past.length;
    s().setDimensionOffset('d', [9, 5, 0]);
    expect(dim().offset).toEqual([0, 5, 0]);
    expect(s().past.length).toBe(past + 1);
    s().setDimensionOffset('d', [0, 5, 0]);
    expect(s().past.length).toBe(past + 1);
    s().setDimensionOffset('d', [3, 0, 0]);
    expect('offset' in dim()).toBe(false);
    s().undo();
    expect(dim().offset).toEqual([0, 5, 0]);
    s().setDimensionOffset('d', null);
    expect(dim()).toEqual(along);
  });
  it('a drag: many writes in a gesture, one undo entry', () => {
    const past = s().past.length;
    s().beginGesture();
    for (const y of [1, 2, 3]) s().setDimensionOffset('d', [0, y, 0]);
    s().endGesture();
    expect(s().past.length).toBe(past + 1);
    s().undo();
    expect(dim()).toEqual(along);
  });
  it('the row: set and cleared, one entry each; exploded, an angle or an unknown id writes nothing', () => {
    const past = s().past.length;
    s().setDimensionRow('d', 2);
    expect(dim().row).toBe(2);
    s().setDimensionRow('d', 2);
    expect(s().past.length).toBe(past + 1);
    s().setDimensionRow('d', null);
    expect(dim()).toEqual(along);
    const before = s().doc;
    useStore.setState({ explode: 0.5 });
    s().setDimensionRow('d', 1); s().setDimensionOffset('d', [0, 1, 0]);
    useStore.setState({ explode: 0 });
    s().setDimensionRow('no', 1); s().setDimensionOffset('no', [0, 1, 0]);
    expect(s().doc).toBe(before);
    s().replaceDocument(docWith([{ id: 'd', axis: 'angle', apex: at('p', 0), a: at('p', 1), b: at('p', 0, 1) }]));
    const g = s().doc;
    s().setDimensionRow('d', 1); s().setDimensionOffset('d', [0, 1, 0]);
    expect(s().doc).toBe(g);
  });
});

describe('it turns with its parts, as the axis does', () => {
  const turned = (rotation: 0 | 90 | 180 | 270) => { s().updateBoard('p', { rotation }); return dim(); };
  it('a quarter turn takes both the axis and the side; a half turn keeps the axis and still flips the side; back again is where it began', () => {
    s().setDimensionOffset('d', [0, 5, 2]);   // 5 up, 2 out past the +Z (width) side
    const half = turned(180);
    expect([half.axis, half.offset]).toEqual(['x', [0, 5, -2]]);
    const back = turned(0);
    expect([back.axis, back.offset]).toEqual(['x', [0, 5, 2]]);
    const q = turned(90);
    expect(q.axis).toBe('z');
    expect(q.offset![1]).toBe(5);
    expect(Math.abs(q.offset![0])).toBe(2);
    expect(q.offset![2]).toBe(0);
    // On the part's own +width side still: the line leaves the part on the side its far-width corner is.
    const p = worldParts(s().doc)[0]!;
    const w = [at('p', 0), at('p', 0, 1)].map((x) => placedDimsDrawn({ ...s().doc, dimensions: [{ id: 'x', a: x, b: at('p', 1), axis: 'z' }] }, [])[0]!.line[0][0]);
    expect(Math.sign(q.offset![0])).toBe(Math.sign(w[1]! - w[0]!));
    expect(p.rotation).toBe(90);
  });
  it('only one end\'s part turned: it keeps its place in the world; a move or a resize never touches it', () => {
    s().replaceDocument(docWith([{ ...along, b: at('q', 1), offset: [0, 5, 2] }]));
    expect(turned(180).offset).toEqual([0, 5, 2]);
    s().updateBoard('q', { position: [4, 20, 0], length: 30 });
    expect(dim().offset).toEqual([0, 5, 2]);
  });
  it('a straight one turns too', () => {
    s().replaceDocument(docWith([{ ...along, axis: 'aligned', offset: [0, 0, 3] }]));
    expect(turned(180).offset).toEqual([0, 0, -3]);
  });
});

describe('loading (schema 91)', () => {
  const load = (d: object) => migrateDocument(JSON.parse(JSON.stringify({ ...docWith([]), dimensions: [{ ...along, ...d }] }))).dimensions[0] as LengthDimension;
  it('both keys come back; a malformed or empty one drops the key alone', () => {
    expect(CURRENT_VERSION).toBe(91);
    expect(load({ offset: [0, 5, 0], row: 3 })).toEqual({ ...along, offset: [0, 5, 0], row: 3 });
    for (const bad of [{ offset: [0, 5] }, { offset: [0, null, 1] }, { offset: 'up' }, { offset: [0, 0, 0] }, { row: -1 }, { row: 1.5 }, { row: '2' }, { row: null }]) expect(load(bad)).toEqual(along);
  });
});

describe('the sheet', () => {
  it('the row goes with its line, the offset does not touch it; an angle and a slanted length take no row', () => {
    const lines = (d: PlacedDimension) => placedDimLines(flatDocument(docWith([d])).boards, [d], IMPERIAL).front;
    expect(lines({ ...along, row: 2 }).h[0]!.row).toBe(2);
    expect(lines({ ...along, offset: [0, 5, 0] })).toEqual(lines(along));
    expect('row' in lines(along).h[0]!).toBe(false);
    const parts = worldParts(docWith([]));
    expect(takesRow(parts, along)).toBe(true);
    expect(takesRow(parts, { ...along, axis: 'aligned' })).toBe(true);
    expect(takesRow(parts, { ...along, axis: 'aligned', b: at('q', 1) })).toBe(false);
    expect(takesRow(parts, { ...along, b: at('gone', 1) })).toBe(false);
    expect(takesRow(parts, { id: 'g', axis: 'angle', apex: at('p', 0), a: at('p', 1), b: at('p', 0, 1) })).toBe(false);
  });
});
