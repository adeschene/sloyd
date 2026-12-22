import { useStore } from './store';
import { createBoard, createDocument, snapPointsFor, worldParts } from '../document/document';
import { assemblyDoc } from '../document/treeFixtures';
import type { PlacedDimension } from '../document/types';

const s = () => useStore.getState();
const F0 = { length: 0, width: 0, thickness: 0 } as const;
const toTop: PlacedDimension = { id: 'd1', a: { at: [0, 0, 0] }, b: { part: 'top', frac: F0 }, axis: 'y' };
const free: PlacedDimension = { id: 'd2', a: { at: [0, 0, 0] }, b: { at: [5, 0, 0] }, axis: 'x' };
const gone: PlacedDimension = { id: 'd3', a: { at: [0, 0, 0] }, b: { part: 'nope', frac: F0 }, axis: 'x' };

beforeEach(() => {
  s().replaceDocument({ ...createDocument('T'), boards: [createBoard({ id: 'top', position: [0, 29, 0] }), createBoard({ id: 'leg', position: [0, 0, 9] })],
    dimensions: [toTop, free, gone], guides: [{ id: 'g1', at: [1, 0, 0] }] });
});

describe('selectDimension (fu 618)', () => {
  it('selects one, another instead, the same again lets it go, null clears', () => {
    s().selectDimension('d1');
    expect(s().selectedDimension).toBe('d1');
    s().selectDimension('d2');
    expect(s().selectedDimension).toBe('d2');
    s().selectDimension('d2');
    expect(s().selectedDimension).toBeNull();
    s().selectDimension('d1');
    s().selectDimension(null);
    expect(s().selectedDimension).toBeNull();
  });
  it('nothing for an unknown or a detached one, one on a hidden part, or an exploded view', () => {
    for (const id of ['zz', 'd3']) { s().selectDimension(id); expect(s().selectedDimension).toBeNull(); }
    s().setHidden('top', true);
    s().selectDimension('d1');
    expect(s().selectedDimension).toBeNull();
    s().setExplode(0.5);
    s().selectDimension('d2');
    expect(s().selectedDimension).toBeNull();
  });
  it('writes no undo entry', () => {
    const before = s().past.length;
    s().selectDimension('d1');
    expect(s().past.length).toBe(before);
  });
  it('never beside a part or a guide, either way round', () => {
    s().selectBoard('leg');
    s().selectDimension('d1');
    expect([s().selectedIds, s().selectedDimension]).toEqual([[], 'd1']);
    s().selectBoard('leg');
    expect([s().selectedIds, s().selectedDimension]).toEqual([['leg'], null]);
    s().selectGuide('g1', false);
    s().selectDimension('d1');
    expect([s().selectedGuideIds, s().selectedDimension]).toEqual([[], 'd1']);
    s().selectGuide('g1', false);
    expect([s().selectedGuideIds, s().selectedDimension]).toEqual([['g1'], null]);
  });
  it('a click on nothing clears it; clearing the guides alone does not', () => {
    s().selectDimension('d1');
    s().selectGuides([]);
    expect(s().selectedDimension).toBe('d1');
    s().selectBoard(null);
    expect(s().selectedDimension).toBeNull();
  });
  it('goes with what it measures: removed, detached, hidden, exploded, another document', () => {
    s().selectDimension('d1');
    s().removeDimension('d2');
    expect(s().selectedDimension).toBe('d1');
    s().removeDimension('d1');
    expect(s().selectedDimension).toBeNull();
    s().undo();
    s().selectDimension('d1');
    s().deleteBoards(['top']);
    expect(s().selectedDimension).toBeNull();
    s().undo();
    s().selectDimension('d1');
    s().setHidden('leg', true);
    expect(s().selectedDimension).toBe('d1');
    s().setHidden('top', true);
    expect(s().selectedDimension).toBeNull();
    s().showAll();
    s().selectDimension('d1');
    s().setExplode(0.5);
    expect(s().selectedDimension).toBeNull();
    s().setExplode(0);
    s().selectDimension('d1');
    s().replaceDocument(createDocument('U'));
    expect(s().selectedDimension).toBeNull();
  });
  it('opening an assembly starts with nothing selected', () => {
    s().replaceDocument({ ...assemblyDoc(), dimensions: [free] });
    s().selectDimension('d2');
    s().openAssembly('i1');
    expect([s().openPath, s().selectedDimension]).toEqual(['i1', null]);
  });
  it('undo and redo drop one the other document lacks', () => {
    const pts = snapPointsFor(worldParts(s().doc)[0]!);
    const a = pts[0]!;
    const b = pts.find((p) => Math.abs(p.at[0] - a.at[0]) > 1e-6)!;
    expect(s().addDimension(a, b, 'x')).toBe(true);
    const id = s().doc.dimensions.at(-1)!.id;
    s().selectDimension(id);
    expect(s().selectedDimension).toBe(id);
    s().undo();
    expect(s().selectedDimension).toBeNull();
  });
  it('comes back after the views are pictured', () => {
    s().selectDimension('d1');
    const snap = s().viewSnapshot()!;
    s().setExplode(1);
    expect(s().selectedDimension).toBeNull();
    s().restoreViewSnapshot(snap);
    expect(s().selectedDimension).toBe('d1');
  });
});
