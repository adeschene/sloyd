import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import { useStore } from '../store/store';
import { visibleBoards } from '../store/visibility';
import { placementsOf, worldParts } from './tree';
import { hardwareLinkedBy, hardwareTotals, hardwareUsedBy, hardwareUseText, holderEach, holderHardware, holderPlacements, linkedCount, linkLineText, takesText } from './hardware';
import { holeFaults } from './holeFaults';
import type { Board, Definition, HardwareType, HardwareUse, HoleRow, Instance, Shape, SloydDocument, StoredBoard } from './types';

const TYPES: HardwareType[] = [
  { id: 'h1', name: 'Hinge', packSize: 1, pricePerPack: null },
  { id: 'h2', name: 'Pull', packSize: 1, pricePerPack: null },
  { id: 'h3', name: 'Screw', packSize: 100, pricePerPack: null },
];
const hw = (...pairs: [string, number][]): HardwareUse[] => pairs.map(([type, count]) => ({ type, count }));
const part = (id: string, hardware: HardwareUse[] = [], x = 0, name = id): Board =>
  createBoard({ id, name, length: 10, width: 4, thickness: 0.75, position: [x, 0, 0], hardware });
const inst = (id: string, definition: string, x = 0, name = id): Instance => ({ id, name, definition, position: [x, 0, 0], rotation: 0 });
const def = (id: string, boards: StoredBoard[], instances: Instance[] = [], hardware: HardwareUse[] = []): Definition => ({ id, boards, instances, hardware });
const docWith = (over: Partial<SloydDocument>): SloydDocument => ({ ...createDocument('HW'), hardwareTypes: TYPES, ...over });
const byId = (doc: SloydDocument, id: string) => hardwareTotals(doc).find((t) => t.type.id === id);

/** Copied from hardwareTree.test.ts (never import a test module): an independent per-type oracle. */
function totalsByType(doc: SloydDocument): Record<string, number> {
  const out = new Map<string, number>();
  const add = (uses: readonly HardwareUse[], times: number) => { for (const u of uses) out.set(u.type, (out.get(u.type) ?? 0) + u.count * times); };
  for (const b of worldParts(doc)) add(b.hardware, 1);
  const placed = placementsOf(doc);
  for (const d of doc.definitions) add(d.hardware, placed.get(d.id) ?? 0);
  add(doc.hardware, 1);
  return Object.fromEntries([...out].sort());
}
const counted = (doc: SloydDocument) => Object.fromEntries(hardwareTotals(doc).map((t) => [t.type.id, t.total]).sort());

describe('hardwareTotals (hardware spec §3)', () => {
  it('a root part', () => {
    const t = byId(docWith({ boards: [part('d', hw(['h1', 2]), 0, 'Door')] }), 'h1')!;
    expect(t.total).toBe(2);
    expect(t.uses).toEqual([{ holder: 'Door', each: 2, times: 1, fromHoles: 0 }]);
    expect(hardwareUseText(t)).toBe('Door: 2');
  });

  it('a part inside an assembly placed twice', () => {
    const doc = docWith({
      instances: [inst('i1', 'd1', 0, 'Base cabinet'), inst('i2', 'd1', 30, 'Base cabinet 2')],
      definitions: [def('d1', [part('p', hw(['h1', 2]), 0, 'Left door')])],
    });
    const t = byId(doc, 'h1')!;
    expect(t.total).toBe(4);
    expect(t.uses).toEqual([{ holder: 'Base cabinet › Left door', each: 2, times: 2, fromHoles: 0 }]);
    expect(hardwareUseText(t)).toBe('Base cabinet › Left door: 2 × 2');
  });

  it('an assembly nested in an assembly, both placed twice', () => {
    const doc = docWith({
      instances: [inst('o1', 'd1', 0, 'Outer'), inst('o2', 'd1', 50, 'Outer 2')],
      definitions: [def('d1', [part('a')], [inst('in', 'd2', 20, 'Inner')]), def('d2', [part('p')], [], hw(['h2', 3]))],
    });
    const t = byId(doc, 'h2')!;
    expect(t.total).toBe(6);
    expect(t.uses).toEqual([{ holder: 'Outer › Inner', each: 3, times: 2, fromHoles: 0 }]);
    const deep = docWith({
      instances: [inst('o1', 'd1', 0, 'Outer'), inst('o2', 'd1', 50, 'Outer 2')],
      definitions: [def('d1', [part('a')], [inst('n1', 'd2', 20, 'Inner'), inst('n2', 'd2', 30, 'Inner 2')]), def('d2', [part('p')], [], hw(['h2', 3]))],
    });
    expect(byId(deep, 'h2')!.total).toBe(12);
    expect(byId(deep, 'h2')!.uses[0]!.times).toBe(4);
  });

  it('project and assembly together', () => {
    const doc = docWith({
      hardware: hw(['h1', 40]),
      instances: [inst('i1', 'd1', 0, 'Base cabinet'), inst('i2', 'd1', 30, 'Base cabinet 2')],
      definitions: [def('d1', [part('p')], [], hw(['h1', 40]))],
    });
    const t = byId(doc, 'h1')!;
    expect(t.total).toBe(120);
    expect(hardwareUseText(t)).toBe('Base cabinet: 40 × 2; Project: 40');
  });

  it('two shelves sharing a Shape are two use lines', () => {
    const shape: Shape = { id: 's1', length: 20, width: 2, thickness: 2, material: 'oak', grain: 'length', posture: 'upright', cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: hw(['h3', 4]) };
    const doc = docWith({
      shapes: [shape],
      boards: [0, 1].map((k) => ({ id: `s${k}`, name: `Shelf ${k}`, position: [k * 10, 0, 0] as [number, number, number], rotation: 0 as const, shape: 's1' })),
    });
    const t = byId(doc, 'h3')!;
    expect(t.total).toBe(8);
    expect(t.uses).toEqual([{ holder: 'Shelf 0', each: 4, times: 1, fromHoles: 0 }, { holder: 'Shelf 1', each: 4, times: 1, fromHoles: 0 }]);
    expect(holderHardware(doc, { kind: 'part', id: 's1' })).toEqual(hw(['h3', 4]));
  });

  it('omits unused types and follows doc.hardwareTypes order', () => {
    const doc = docWith({ boards: [part('a', hw(['h3', 1])), part('b', hw(['h1', 1]), 20)] });
    expect(hardwareTotals(doc).map((t) => t.type.id)).toEqual(['h1', 'h3']);
  });

  it('an unplaced definition counts nothing', () => {
    const doc = docWith({ definitions: [def('d1', [part('p', hw(['h1', 2]))], [], hw(['h1', 3]))] });
    expect(hardwareTotals(doc)).toEqual([]);
  });

  it('memoised and deep-frozen', () => {
    const doc = docWith({ boards: [part('a', hw(['h1', 1]))] });
    expect(hardwareTotals(doc)).toBe(hardwareTotals(doc));
    const t = hardwareTotals(doc)[0]!;
    expect(Object.isFrozen(t)).toBe(true);
    expect(Object.isFrozen(t.uses)).toBe(true);
    expect(Object.isFrozen(t.uses[0])).toBe(true);
  });
});

describe('hardwareUsedBy, holderPlacements, holderHardware', () => {
  const doc = docWith({
    hardware: hw(['h1', 1]),
    boards: [part('top')],
    instances: [inst('i1', 'd1', 0, 'Cab'), inst('i2', 'd1', 30, 'Cab 2'), inst('j1', 'd2', 60, 'Drawer')],
    definitions: [def('d1', [part('p', hw(['h1', 2]))]), def('d2', [part('q')], [], hw(['h1', 1]))],
  });
  it('counts placed holders', () => expect(hardwareUsedBy(doc, 'h1')).toBe(4));
  it('an unused type is 0', () => expect(hardwareUsedBy(doc, 'h2')).toBe(0));
  it('placements of each target kind', () => {
    expect(holderPlacements(doc, { kind: 'project' })).toBe(1);
    expect(holderPlacements(doc, { kind: 'part', id: 'top' })).toBe(1);
    expect(holderPlacements(doc, { kind: 'part', id: 'i1/p' })).toBe(2);
    expect(holderPlacements(doc, { kind: 'assembly', path: 'i2' })).toBe(2);
    expect(holderPlacements(doc, { kind: 'assembly', path: 'j1' })).toBe(1);
  });
  it('the stored list of each target kind', () => {
    expect(holderHardware(doc, { kind: 'project' })).toEqual(hw(['h1', 1]));
    expect(holderHardware(doc, { kind: 'assembly', path: 'j1' })).toEqual(hw(['h1', 1]));
    expect(holderHardware(doc, { kind: 'part', id: 'i1/p' })).toEqual(hw(['h1', 2]));
    expect(holderHardware(doc, { kind: 'part', id: 'top' })).toEqual([]);
  });
});

describe('agreement with the independent oracle', () => {
  const shape: Shape = { id: 's1', length: 20, width: 2, thickness: 2, material: 'oak', grain: 'length', posture: 'upright', cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: hw(['h1', 2]) };
  const fixtures: Record<string, SloydDocument> = {
    flat: docWith({ boards: [part('a', hw(['h1', 2])), part('b', hw(['h2', 1], ['h3', 9]), 20)], hardware: hw(['h2', 2]) }),
    shared: docWith({ instances: [inst('i1', 'd1'), inst('i2', 'd1', 30)], definitions: [def('d1', [part('p', hw(['h1', 2]))], [], hw(['h1', 3], ['h2', 1]))] }),
    nested: docWith({
      instances: [inst('o1', 'd1'), inst('o2', 'd1', 40)],
      definitions: [def('d1', [part('a', hw(['h3', 1]))], [inst('in', 'd2', 20)], hw(['h1', 1])), def('d2', [part('p', hw(['h1', 2]))], [], hw(['h1', 5]))],
    }),
    shaped: docWith({
      shapes: [shape], hardware: hw(['h1', 1]),
      boards: [0, 1, 2].map((k) => ({ id: `l${k}`, name: `Leg ${k}`, position: [k * 10, 0, 0] as [number, number, number], rotation: 0 as const, shape: 's1' })),
      instances: [inst('i1', 'd1')], definitions: [def('d1', [part('p')], [], hw(['h2', 4]))],
    }),
  };
  for (const [name, doc] of Object.entries(fixtures)) it(name, () => expect(counted(doc)).toEqual(totalsByType(doc)));
});

describe('holderHardware returns stored arrays (inv 43: selectors need a stable value)', () => {
  it('is identical across calls for a plain part, a shaped part, an assembly and the project; a shaped part reads its Shape', () => {
    const shape: Shape = { id: 's1', length: 10, width: 4, thickness: 0.75, material: 'pine', hardware: hw(['h1', 2]) } as unknown as Shape;
    const shaped = { id: 'sp', name: 'sp', shape: 's1', position: [0, 0, 0] } as unknown as StoredBoard;
    const doc = docWith({
      boards: [part('pl', hw(['h2', 1])), shaped], shapes: [shape], hardware: hw(['h3', 5]),
      instances: [inst('i1', 'd1')], definitions: [def('d1', [], [], hw(['h1', 1]))],
    });
    for (const t of [{ kind: 'part', id: 'pl' }, { kind: 'part', id: 'sp' }, { kind: 'assembly', path: 'i1' }, { kind: 'project' }, { kind: 'part', id: 'nope' }] as const) {
      expect(holderHardware(doc, t)).toBe(holderHardware(doc, t));
    }
    expect(holderHardware(doc, { kind: 'part', id: 'sp' })).toBe(doc.shapes[0]!.hardware);
    expect(holderHardware(doc, { kind: 'part', id: 'pl' })).toBe((doc.boards[0] as Board).hardware);
  });
});

describe('links count per hole (hardware-from-holes spec §4.1)', () => {
  const row = (count: number, over: Partial<HoleRow> = {}): HoleRow => ({ id: 'r1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 1, count, pitch: 1, acrossFrom: 'min', inset: 1, ...over });
  const side = (rowCount: number, uses: HardwareUse[], over: Partial<Board> = {}): Board =>
    createBoard({ id: 'side', name: 'Side', length: 30, width: 10, thickness: 0.75, holes: [row(rowCount)], hardware: uses, ...over });
  const link = (count: number): HardwareUse => ({ type: 'h3', count, row: 'r1' });

  it('a link counts per hole × the row\'s count', () => {
    const t = byId(docWith({ boards: [side(8, [link(1)])] }), 'h3')!;
    expect(t.total).toBe(8);
    expect(t.uses).toEqual([{ holder: 'Side', each: 8, times: 1, fromHoles: 8 }]);
  });
  it('the total follows the row\'s count with no hardware write', () => {
    const uses = [link(1)];
    expect(byId(docWith({ boards: [side(8, uses)] }), 'h3')!.total).toBe(8);
    expect(byId(docWith({ boards: [side(10, uses)] }), 'h3')!.total).toBe(10);
    expect(byId(docWith({ boards: [side(3, [link(2)])] }), 'h3')!.total).toBe(6);
  });
  it('typed and linked of one type sum on one line', () => {
    const t = byId(docWith({ boards: [side(8, [{ type: 'h3', count: 2 }, link(1)])] }), 'h3')!;
    expect(t.uses).toEqual([{ holder: 'Side', each: 10, times: 1, fromHoles: 8 }]);
    expect(hardwareUseText(t)).toBe('Side: 10 (8 from holes)');
  });
  it('placements multiply both', () => {
    const doc = docWith({
      instances: [inst('i1', 'd1', 0, 'Side'), inst('i2', 'd1', 30, 'Side 2')],
      definitions: [def('d1', [side(8, [{ type: 'h3', count: 2 }, link(1)], { name: 'Part' })])],
    });
    const t = byId(doc, 'h3')!;
    expect(t.total).toBe(20);
    expect(hardwareUseText(t)).toBe('Side › Part: 10 (8 from holes) × 2');
  });
  it('a shaped part\'s link counts for every user', () => {
    const shape: Shape = { id: 's1', length: 20, width: 2, thickness: 2, material: 'oak', grain: 'length', posture: 'upright', cuts: [], angleCuts: [], holes: [row(8)], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [link(1)] };
    const doc = docWith({
      shapes: [shape],
      boards: [0, 1].map((k) => ({ id: `s${k}`, name: `Shelf ${k}`, position: [k * 10, 0, 0] as [number, number, number], rotation: 0 as const, shape: 's1' })),
    });
    const t = byId(doc, 'h3')!;
    expect(t.total).toBe(16);
    expect(hardwareUseText(t)).toBe('Shelf 0: 8 (8 from holes); Shelf 1: 8 (8 from holes)');
  });
  it('hardwareUsedBy counts a link-only holder', () => {
    expect(hardwareUsedBy(docWith({ boards: [side(8, [link(1)])] }), 'h3')).toBe(1);
  });
  it('fu 668: hardwareLinkedBy counts only the placed holders that LINK the type to a hole row, never a typed entry', () => {
    expect(hardwareLinkedBy(docWith({ boards: [side(8, [link(1)])] }), 'h3')).toBe(1);
    expect(hardwareLinkedBy(docWith({ boards: [side(8, [{ type: 'h3', count: 2 }])] }), 'h3')).toBe(0);
    expect(hardwareUsedBy(docWith({ boards: [side(8, [{ type: 'h3', count: 2 }])] }), 'h3')).toBe(1);
    expect(hardwareLinkedBy(docWith({ boards: [side(8, [link(1)])] }), 'h1')).toBe(0);
  });
  it('a hidden part\'s links count (inv 43)', () => {
    // Hidden-ness is store view state, never in the document: hide through the ONE writer, then read the store's document.
    useStore.setState({ hiddenIds: [] });
    useStore.getState().replaceDocument(docWith({ boards: [side(8, [link(1)])] }));
    useStore.getState().setHidden('side', true);
    const st = useStore.getState();
    expect(st.hiddenIds).toEqual(['side']);
    expect(visibleBoards(worldParts(st.doc), st.hiddenIds)).toEqual([]);
    expect(byId(st.doc, 'h3')!.total).toBe(8);
  });
  it('a faulted row still counts its stored count', () => {
    const bad = row(4, { station: 99 });
    const doc = docWith({ boards: [side(4, [link(1)], { holes: [bad] })] });
    expect(holeFaults(doc.boards[0] as Board, bad).length).toBeGreaterThan(0);
    expect(byId(doc, 'h3')!.total).toBe(4);
  });
  it('a link to a row the part lacks counts nothing', () => {
    expect(byId(docWith({ boards: [side(8, [{ type: 'h3', count: 1, row: 'gone' }])] }), 'h3')).toBeUndefined();
  });
  it('a link to a row the part lacks prints no line, even when another holder uses the type (no `Side: 0`)', () => {
    const doc = docWith({ boards: [side(8, [{ type: 'h3', count: 1, row: 'gone' }]), part('d', hw(['h3', 2]), 40, 'Door')] });
    const t = byId(doc, 'h3')!;
    expect(t.uses).toEqual([{ holder: 'Door', each: 2, times: 1, fromHoles: 0 }]);
    expect(hardwareUseText(t)).toBe('Door: 2');
    // A typed entry beside the dangling link still prints, without the link.
    const both = byId(docWith({ boards: [side(8, [{ type: 'h3', count: 3 }, { type: 'h3', count: 1, row: 'gone' }])] }), 'h3')!;
    expect(hardwareUseText(both)).toBe('Side: 3');
  });
  it('linkedCount is count × row count, or 0', () => {
    expect(linkedCount([row(5)], { type: 'h3', count: 3, row: 'r1' })).toBe(15);
    expect(linkedCount([row(5)], { type: 'h3', count: 3 })).toBe(0);
  });
});

describe('link and takes copy (hardware-from-holes spec §4.3, §4.4)', () => {
  const row = (count: number): HoleRow => ({ id: 'r1', count } as HoleRow);
  const screw = TYPES[2]!;
  it('the link line says holes, and hole for one', () => {
    expect(linkLineText(screw, { type: 'h3', count: 1, row: 'r1' }, row(8), 'ROW')).toBe('Screw — 1 per hole × 8 holes = 8 (row: ROW)');
    expect(linkLineText(screw, { type: 'h3', count: 2, row: 'r1' }, row(1), 'ROW')).toBe('Screw — 2 per hole × 1 hole = 2 (row: ROW)');
  });
  it('takes joins per type, as typed, and is empty for none', () => {
    expect(takesText([{ type: screw, total: 8 }, { type: { ...screw, name: 'Washer' }, total: 2 }])).toBe('Takes 8 Screw, 2 Washer in all');
    expect(takesText([])).toBe('');
  });
});

describe('holderEach (final review I2)', () => {
  const row = { id: 'r1', count: 4 } as HoleRow;
  it('sums a type\'s typed count and its links (per hole × the row), per type in list order', () => {
    expect(holderEach([{ type: 'a', count: 3 }, { type: 's', count: 2 }, { type: 's', count: 2, row: 'r1' }], [row]))
      .toEqual([{ type: 'a', each: 3 }, { type: 's', each: 10 }]);
  });
  it('a link-only type counts; a dangling link adds nothing and a type left at 0 is dropped', () => {
    expect(holderEach([{ type: 's', count: 2, row: 'r1' }, { type: 'w', count: 1, row: 'gone' }], [row])).toEqual([{ type: 's', each: 8 }]);
  });
  it('agrees with hardwareTotals on a part placed once', () => {
    const b = { ...createBoard({ id: 'p', name: 'P', length: 10, width: 4, thickness: 0.75 }), holes: [{ ...row }] as HoleRow[],
      hardware: [{ type: 's', count: 2 }, { type: 's', count: 2, row: 'r1' }] };
    const doc: SloydDocument = { ...createDocument('T'), boards: [b], hardwareTypes: [{ id: 's', name: 'Screw', packSize: 1, pricePerPack: null }] };
    expect(holderEach(b.hardware, b.holes)[0]!.each).toBe(hardwareTotals(doc)[0]!.total);
  });
});


describe('per (fu 666)', () => {
  const row = (count: number): HoleRow => ({ id: 'r1', count } as HoleRow);
  const screw = TYPES[2]!;
  const per = (n: number, count = 1): HardwareUse => ({ type: 'h3', count, row: 'r1', per: n });
  it('linkedCount is count x ceil(holes / per)', () => {
    expect(linkedCount([row(8)], per(4))).toBe(2);
    expect(linkedCount([row(6)], per(4))).toBe(2);
    expect(linkedCount([row(9)], per(4))).toBe(3);
    expect(linkedCount([row(1)], per(4))).toBe(1);
    expect(linkedCount([row(6)], per(4, 2))).toBe(4);
    expect(linkedCount([row(6)], { type: 'h3', count: 1, row: 'r1' })).toBe(6);
  });
  it('the link line says per N holes, and rounded up when it is', () => {
    expect(linkLineText(screw, per(4), row(8), 'ROW')).toBe('Screw — 1 per 4 holes × 8 holes = 2 (row: ROW)');
    expect(linkLineText(screw, per(4), row(6), 'ROW')).toBe('Screw — 1 per 4 holes × 6 holes = 2, rounded up (row: ROW)');
  });
  it('totals count per group, placed twice', () => {
    const side = createBoard({ id: 'side', name: 'Side', length: 30, width: 10, thickness: 0.75, holes: [{ id: 'r1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 1, count: 8, pitch: 1, acrossFrom: 'min', inset: 1 } as HoleRow], hardware: [per(4)] });
    const doc = docWith({ instances: [inst('i1', 'd1', 0, 'Side'), inst('i2', 'd1', 30, 'Side 2')], definitions: [def('d1', [side])] });
    const t = byId(doc, 'h3')!;
    expect(t.total).toBe(4);
    expect(t.uses).toEqual([{ holder: 'Side › Side', each: 2, times: 2, fromHoles: 2 }]);
  });
});
