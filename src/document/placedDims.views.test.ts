import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument, validateDimensions } from './document';
import type { DimAnchor, LengthDimension, SloydDocument } from './types';
import { dimensionAxis, dimensionValue, dimensionViews, placedDimLines, printView, skewNote, turnDimensions } from './placedDims';
import { worldParts } from './tree';
import { IMPERIAL } from '../units/length';

// Placed dimensions 2 (fu 615, 617; schema 88): the view a dimension prints in, and aligned (straight) dimensions.
const at = (x: number, y: number, z: number): DimAnchor => ({ at: [x, y, z] });
const dim = (axis: LengthDimension['axis'], a: DimAnchor, b: DimAnchor, view?: LengthDimension['view']): LengthDimension => ({ id: 'd', axis, a, b, ...(view ? { view } : {}) });
const O = at(0, 0, 0);

describe('the views a dimension can print in (fu 615)', () => {
  it('each axis: the two views it lies in, the old one first', () => {
    const far = at(1, 2, 3);
    expect((['x', 'y', 'z'] as const).map((k) => dimensionViews([], dim(k, O, far)))).toEqual([['front', 'top'], ['front', 'side'], ['side', 'top']]);
  });
  it('an aligned one: only where it reads true, a leaning part\'s rounding forgiven', () => {
    expect(dimensionViews([], dim('aligned', O, at(3, 4, 1e-12)))).toEqual(['front']);
    expect(dimensionViews([], dim('aligned', O, at(0, 4, 3)))).toEqual(['side']);
    expect(dimensionViews([], dim('aligned', O, at(3, 0, 4)))).toEqual(['top']);
    expect(dimensionViews([], dim('aligned', O, at(3, 0, 0)))).toEqual(['front', 'top']);
    expect(dimensionViews([], dim('aligned', O, at(1, 2, 2)))).toEqual([]);
    expect(dimensionViews([], dim('x', O, { part: 'gone', local: { length: 0, width: 0, thickness: 0 } }))).toEqual([]);
  });
  it('prints in the picked view, else in the default; a pick it cannot print in is ignored', () => {
    expect(printView(dim('x', O, O), ['front', 'top'])).toBe('front');
    expect(printView(dim('x', O, O, 'top'), ['front', 'top'])).toBe('top');
    expect(printView(dim('x', O, O, 'side'), ['front', 'top'])).toBe('front');
    expect(printView(dim('aligned', O, O, 'side'), [])).toBeNull();
  });
});

describe('placedDimLines by view', () => {
  const ids = (l: ReturnType<typeof placedDimLines>) => Object.fromEntries((['front', 'side', 'top'] as const).flatMap((v) => (['h', 'v', 'slanted'] as const)
    .flatMap((k) => (l[v][k].length ? [[`${v}.${k}`, l[v][k].map((x) => x.label)]] : []))));
  it('X and Z in Plan run along and up the paper, Y in Side up it', () => {
    const out = placedDimLines([], [dim('x', at(1, 0, 0), at(4, 0, 2), 'top'), dim('z', at(0, 0, 1), at(9, 0, 6), 'top'), dim('y', at(0, 2, 0), at(0, 9, 3), 'side')], IMPERIAL);
    expect(ids(out)).toEqual({ 'top.h': ['3"'], 'top.v': ['5"'], 'side.v': ['7"'] });
    expect([out.top.v[0]!.from, out.top.v[0]!.to]).toEqual([-6, -1]);   // Plan's up is −Z
    expect([out.side.v[0]!.a, out.side.v[0]!.b]).toEqual([[0, 2], [-3, 9]]);
  });
  it('an aligned one: slanted beside its points, or in a row where it runs along or up the paper', () => {
    const out = placedDimLines([], [dim('aligned', O, at(3, 4, 0)), dim('aligned', O, at(0, 6, 0)), dim('aligned', at(5, 0, 0), O), dim('aligned', O, at(0, 0, 7), 'top')], IMPERIAL);
    expect(ids(out)).toEqual({ 'front.h': ['5"'], 'front.v': ['6"'], 'front.slanted': ['5"'], 'top.v': ['7"'] });
  });
  it('one that reads true nowhere is named, not drawn', () => {
    const out = placedDimLines([], [dim('aligned', O, at(1, 2, 2)), dim('aligned', O, at(2, 3, 6))], IMPERIAL);
    expect(ids(out)).toEqual({});
    expect(skewNote(out.skew)).toBe('2 straight dimensions not drawn: they slant out of all three views (3", 7")');
    expect(skewNote(['3"'])).toBe('1 straight dimension not drawn: it slants out of all three views (3")');
  });
});

describe('aligned dimensions (fu 617)', () => {
  it('the value is the straight distance', () => expect(dimensionValue([], dim('aligned', at(1, 1, 1), at(2, 3, 3)))).toBe(3));
  it('Shift+D: kept with no lock, refused under one and for one point twice', () => {
    expect(dimensionAxis([0, 0, 0], [1, 2, 2], null, true)).toEqual({ axis: 'aligned' });
    expect(dimensionAxis([0, 0, 0], [1, 0, 0], null, true)).toEqual({ axis: 'aligned' });
    expect(dimensionAxis([0, 0, 0], [1, 2, 2], 'x', true)).toEqual({ refusal: 'Unlock the axis to keep the straight distance.' });
    expect(dimensionAxis([1, 1, 1], [1, 1, 1], null, true)).toEqual({ refusal: 'The two points are in the same place.' });
  });
  it('a turn of its part leaves it alone, its view too', () => {
    const c = (n: 0 | 1): DimAnchor => ({ part: 'p', frac: { length: n, width: n, thickness: 0 } });
    const before: SloydDocument = { ...createDocument('T'), boards: [createBoard({ id: 'p', length: 30, width: 40, thickness: 1 })], dimensions: [dim('aligned', c(0), c(1), 'top')] };
    const after = { ...before, boards: [{ ...before.boards[0]!, rotation: 90 as const }] };
    expect(turnDimensions(before, after)).toBe(after);
    expect(dimensionValue(worldParts(after), after.dimensions[0] as LengthDimension)).toBeCloseTo(50, 9);
  });
});

describe('schema 88', () => {
  const raw = (o: object) => ({ id: 'd', axis: 'x', a: { at: [0, 0, 0] }, b: { at: [1, 0, 0] }, ...o });
  it('keeps a view and an aligned axis; drops a bad view alone, and an unknown axis whole; absent stays absent', () => {
    expect(validateDimensions([raw({ view: 'top' })])[0]!.view).toBe('top');
    expect(validateDimensions([raw({ axis: 'aligned' })])[0]!.axis).toBe('aligned');
    for (const view of ['iso', 3, null]) expect(Object.keys(validateDimensions([raw({ view })])[0]!)).toEqual(['id', 'a', 'b', 'axis']);
    expect(validateDimensions([raw({ axis: 'slant' })])).toEqual([]);
  });
  it('both survive a load', () => {
    const doc = { ...createDocument('T'), dimensions: [dim('aligned', O, at(3, 0, 4), 'top')] };
    expect(migrateDocument(JSON.parse(JSON.stringify(doc))).dimensions).toEqual(doc.dimensions);
  });
});
