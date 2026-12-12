import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import { hardwareKeys, hardwarePlacements } from './hardware';
import type { Board, Definition, HardwareType, HardwareUse, HoleRow, Instance, Shape, SloydDocument, StoredBoard } from './types';

/** fu 667 (hardware balloons spec §1–2): which drawn placements hold each type, and the keys the table and the figure share. */
const TYPES: HardwareType[] = [
  { id: 'h1', name: 'Hinge', packSize: 1, pricePerPack: null },
  { id: 'h2', name: 'Pull', packSize: 1, pricePerPack: null },
  { id: 'h3', name: 'Screw', packSize: 100, pricePerPack: null },
];
const hw = (...pairs: [string, number][]): HardwareUse[] => pairs.map(([type, count]) => ({ type, count }));
const part = (id: string, hardware: HardwareUse[] = [], x = 0): Board =>
  createBoard({ id, name: id, length: 10, width: 4, thickness: 0.75, position: [x, 0, 0], hardware });
const inst = (id: string, definition: string, x = 0, mirrored = false): Instance =>
  ({ id, name: id, definition, position: [x, 0, 0], rotation: 0, ...(mirrored ? { mirrored: true } : {}) }) as Instance;
const def = (id: string, boards: StoredBoard[], instances: Instance[] = [], hardware: HardwareUse[] = []): Definition => ({ id, boards, instances, hardware });
const docWith = (over: Partial<SloydDocument>): SloydDocument => ({ ...createDocument('HW'), hardwareTypes: TYPES, ...over });
const sorted = (ps: readonly (readonly string[])[] | undefined) => (ps ?? []).map((p) => [...p].sort()).sort((a, b) => a.join().localeCompare(b.join()));

describe('hardwarePlacements', () => {
  it('a root part is one placement of its own id', () => {
    const doc = docWith({ boards: [part('d', hw(['h1', 2])), part('x')] });
    expect(sorted(hardwarePlacements(doc).get('h1'))).toEqual([['d']]);
    expect(hardwarePlacements(doc).get('h2')).toBeUndefined();
  });

  it('a part in a definition placed twice is two placements, one per world id', () => {
    const doc = docWith({ instances: [inst('i1', 'd1'), inst('i2', 'd1', 30)], definitions: [def('d1', [part('p', hw(['h1', 1])), part('q')])] });
    expect(sorted(hardwarePlacements(doc).get('h1'))).toEqual([['i1/p'], ['i2/p']]);
  });

  it('an assembly is one placement per placed copy, holding every world part under it', () => {
    const doc = docWith({
      instances: [inst('o1', 'outer'), inst('o2', 'outer', 50)],
      definitions: [def('outer', [part('a')], [inst('in', 'inner', 20)]), def('inner', [part('p'), part('q')], [], hw(['h2', 1]))],
    });
    expect(sorted(hardwarePlacements(doc).get('h2'))).toEqual([['o1/in/p', 'o1/in/q'], ['o2/in/p', 'o2/in/q']]);
  });

  it('an outer assembly holds its nested parts too; a mirrored copy is a placement like any other', () => {
    const doc = docWith({
      instances: [inst('o1', 'outer'), inst('o2', 'outer', 50, true)],
      definitions: [def('outer', [part('a')], [inst('in', 'inner', 20)], hw(['h1', 1])), def('inner', [part('p')])],
    });
    expect(sorted(hardwarePlacements(doc).get('h1'))).toEqual([['o1/a', 'o1/in/p'], ['o2/a', 'o2/in/p']]);
  });

  it('an assembly with no parts has no placement', () => {
    const doc = docWith({ instances: [inst('i1', 'empty')], definitions: [def('empty', [], [], hw(['h1', 1]))] });
    expect(hardwarePlacements(doc).get('h1')).toBeUndefined();
  });

  it("a Shape's users each hold its hardware", () => {
    const shape = { id: 's1', length: 20, width: 2, thickness: 2, material: 'oak', grain: 'length', posture: 'upright', cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: hw(['h3', 4]) } as unknown as Shape;
    const doc = docWith({
      shapes: [shape],
      boards: [0, 1].map((k) => ({ id: `s${k}`, name: `Shelf ${k}`, position: [k * 10, 0, 0] as [number, number, number], rotation: 0 as const, shape: 's1' })),
    });
    expect(sorted(hardwarePlacements(doc).get('h3'))).toEqual([['s0'], ['s1']]);
  });

  it("a link counts only while its row is on the part (as hardwareTotals)", () => {
    const row: HoleRow = { id: 'r1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 1, count: 2, pitch: 1, acrossFrom: 'min', inset: 1 };
    const linked = createBoard({ id: 'side', name: 'side', length: 30, width: 10, thickness: 0.75, holes: [row], hardware: [{ type: 'h3', count: 1, row: 'r1' }] });
    const dangling = createBoard({ id: 'gone', name: 'gone', length: 30, width: 10, thickness: 0.75, position: [40, 0, 0], hardware: [{ type: 'h3', count: 1, row: 'nope' }] });
    expect(sorted(hardwarePlacements(docWith({ boards: [linked, dangling] })).get('h3'))).toEqual([['side']]);
  });

  it("an assembly's use naming a row adds no placement (as hardwareTotals; unreachable past load)", () => {
    const doc = docWith({ instances: [inst('i1', 'd1')], definitions: [def('d1', [part('p')], [], [{ type: 'h1', count: 1, row: 'r' }])] });
    expect(hardwarePlacements(doc).get('h1')).toBeUndefined();
  });

  it('project hardware is no placement', () => {
    expect(hardwarePlacements(docWith({ boards: [part('a')], hardware: hw(['h1', 3]) })).get('h1')).toBeUndefined();
  });

  it('is memoised per document object', () => {
    const doc = docWith({ boards: [part('d', hw(['h1', 2]))] });
    expect(hardwarePlacements(doc)).toBe(hardwarePlacements(doc));
  });
});

describe('hardwareKeys', () => {
  it('keys the types with a placement H1…, in the table order, skipping a project-only type', () => {
    const doc = docWith({ boards: [part('d', hw(['h3', 2], ['h1', 1]))], hardware: hw(['h2', 4]) });
    expect([...hardwareKeys(doc)]).toEqual([['h1', 'H1'], ['h3', 'H2']]);
  });

  it('is empty with no hardware, and memoised', () => {
    const doc = docWith({ boards: [part('d')] });
    expect(hardwareKeys(doc).size).toBe(0);
    expect(hardwareKeys(doc)).toBe(hardwareKeys(doc));
  });
});
