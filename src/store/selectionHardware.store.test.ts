import { useStore } from './store';
import { createDocument, worldParts } from '../document/document';
import type { Board, HardwareType, HoleRow, SloydDocument } from '../document/document';

const s = () => useStore.getState();
const TYPES: HardwareType[] = [
  { id: 'h-hinge', name: 'Hinge', packSize: 1, pricePerPack: 2 },
  { id: 'h-screw', name: 'Screw', packSize: 100, pricePerPack: null },
];
const part = (id: string, x: number): Board => ({ id, name: id, length: 28, width: 1.75, thickness: 1.75,
  position: [x, 0, 0], rotation: 0, posture: 'upright', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [],
  curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [] });
const base = (): SloydDocument => ({ ...createDocument('HW'), hardwareTypes: TYPES, boards: [part('a', 0), part('b', 10), part('c', 20)] });
const hw = (id: string) => worldParts(s().doc).find((b) => b.id === id)!.hardware;
const ROW: HoleRow = { id: 'r1', face: 'width', from: 'min', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min',
  station: 2, count: 8, pitch: 3, acrossFrom: 'min', inset: 0.875 };

beforeEach(() => s().replaceDocument(base()));

describe('setSelectionHardware', () => {
  it('sets a count on three parts in ONE undo entry; undo restores all', () => {
    const before = s().doc;
    const past = s().past.length;
    s().setSelectionHardware(['a', 'b', 'c'], 'h-hinge', 2);
    for (const id of ['a', 'b', 'c']) expect(hw(id)).toEqual([{ type: 'h-hinge', count: 2 }]);
    expect(s().past.length).toBe(past + 1);
    s().undo();
    expect(s().doc).toBe(before);
  });

  it("'all' overwrites differing counts", () => {
    s().setHardware({ kind: 'part', id: 'a' }, 'h-hinge', 5);
    s().setSelectionHardware(['a', 'b'], 'h-hinge', 2);
    expect(hw('a')).toEqual([{ type: 'h-hinge', count: 2 }]);
    expect(hw('b')).toEqual([{ type: 'h-hinge', count: 2 }]);
  });

  it("'missing' adds 1 only where absent and keeps an existing 3", () => {
    s().setHardware({ kind: 'part', id: 'a' }, 'h-hinge', 3);
    s().setSelectionHardware(['a', 'b'], 'h-hinge', 1, 'missing');
    expect(hw('a')).toEqual([{ type: 'h-hinge', count: 3 }]);
    expect(hw('b')).toEqual([{ type: 'h-hinge', count: 1 }]);
  });

  it("'missing' adds a TYPED entry beside a hole-row link of the same type", () => {
    s().replaceDocument({ ...base(), boards: [{ ...part('a', 0), holes: [{ ...ROW }] }, part('b', 10), part('c', 20)] });
    s().setHoleHardware('a', 'r1', 'h-screw', 2);
    const past = s().past.length;
    s().setSelectionHardware(['a', 'b'], 'h-screw', 1, 'missing');
    expect(hw('a')).toEqual(expect.arrayContaining([{ type: 'h-screw', count: 2, row: 'r1' }, { type: 'h-screw', count: 1 }]));
    expect(hw('a')).toHaveLength(2);
    expect(hw('b')).toEqual([{ type: 'h-screw', count: 1 }]);
    expect(s().past.length).toBe(past + 1);
  });

  it('null removes from all and leaves a hole-row link of the same type', () => {
    s().replaceDocument({ ...base(), boards: [{ ...part('a', 0), holes: [{ ...ROW }] }, part('b', 10), part('c', 20)] });
    s().setHoleHardware('a', 'r1', 'h-screw', 2);
    s().setSelectionHardware(['a', 'b'], 'h-screw', 4);
    s().setSelectionHardware(['a', 'b'], 'h-screw', null);
    expect(hw('a')).toEqual([{ type: 'h-screw', count: 2, row: 'r1' }]);
    expect(hw('b')).toEqual([]);
  });

  it('refusals change nothing and add no undo entry', () => {
    const doc = s().doc;
    const past = s().past.length;
    s().setSelectionHardware(['a', 'b'], 'h-nope', 1);
    for (const n of [0, 1000, 1.5, Number.NaN]) s().setSelectionHardware(['a', 'b'], 'h-hinge', n);
    s().setSelectionHardware(['a', 'zzz'], 'h-hinge', 2);
    s().setSelectionHardware([], 'h-hinge', 2);
    s().setExplode(0.5);
    const exploded = s().doc;
    s().setSelectionHardware(['a', 'b'], 'h-hinge', 2);
    expect(s().doc).toBe(exploded);
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(past);
  });

  it('a non-part id (an instance) is refused', () => {
    s().selectAll();
    s().groupSelected();
    const inst = s().doc.instances[0]!.id;
    const doc = s().doc;
    s().setSelectionHardware([inst], 'h-hinge', 2);
    expect(s().doc).toBe(doc);
  });

  it('a no-op (same count everywhere) adds no undo entry', () => {
    s().setSelectionHardware(['a', 'b'], 'h-hinge', 2);
    const past = s().past.length;
    const doc = s().doc;
    s().setSelectionHardware(['a', 'b'], 'h-hinge', 2);
    s().setSelectionHardware(['a', 'b'], 'h-hinge', 1, 'missing');
    s().setSelectionHardware(['c'], 'h-hinge', null);
    expect(s().past.length).toBe(past);
    expect(s().doc).toBe(doc);
  });

  it("two parts on one Shape: the Shape's hardware is written once, both read it", () => {
    s().linkBoards(['a', 'b']);
    const past = s().past.length;
    s().setSelectionHardware(['a', 'b'], 'h-screw', 4);
    expect(s().doc.shapes).toHaveLength(1);
    expect(s().doc.shapes[0]!.hardware).toEqual([{ type: 'h-screw', count: 4 }]);
    expect(hw('a')).toEqual([{ type: 'h-screw', count: 4 }]);
    expect(hw('b')).toEqual([{ type: 'h-screw', count: 4 }]);
    expect(s().past.length).toBe(past + 1);
  });

  it('two copies of one definition part: one write, both copies change', () => {
    s().replaceDocument({ ...base(), boards: [part('a', 0)] });
    s().selectAll();
    s().groupSelected();
    const inst = s().doc.instances[0]!.id;
    s().copyInRow([inst], 2, 0, 1, 20);
    const copies = worldParts(s().doc);
    expect(copies.length).toBe(2);
    const past = s().past.length;
    s().setSelectionHardware(copies.map((b) => b.id), 'h-hinge', 3);
    expect(s().past.length).toBe(past + 1);
    expect(s().doc.definitions).toHaveLength(1);
    expect((s().doc.definitions[0]!.boards[0]! as Board).hardware).toEqual([{ type: 'h-hinge', count: 3 }]);
    for (const b of worldParts(s().doc)) expect(b.hardware).toEqual([{ type: 'h-hinge', count: 3 }]);
  });

  it('a stranded type id can be removed with null, but not set', () => {
    s().replaceDocument({ ...base(), boards: [{ ...part('a', 0), hardware: [{ type: 'h-gone', count: 2 }] }, part('b', 10)] });
    const past = s().past.length;
    s().setSelectionHardware(['a', 'b'], 'h-gone', 3);
    expect(s().past.length).toBe(past);
    s().setSelectionHardware(['a', 'b'], 'h-gone', null);
    expect(hw('a')).toEqual([]);
    expect(s().past.length).toBe(past + 1);
  });
});

describe('setSelectionHardware: a mirrored Shape user', () => {
  it('a Shape with a mirrored user is written once and both read it', () => {
    s().linkBoards(['a', 'b']);
    const d = s().doc;
    s().replaceDocument({ ...d, boards: d.boards.map((b) => (b.id === 'b' ? { ...b, mirrored: true as const } : b)) });
    s().setSelectionHardware(['a', 'b'], 'h-screw', 4);
    expect(s().doc.shapes[0]!.hardware).toEqual([{ type: 'h-screw', count: 4 }]);
    expect(hw('a')).toEqual([{ type: 'h-screw', count: 4 }]);
    expect(hw('b')).toEqual([{ type: 'h-screw', count: 4 }]);
  });
});
