import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument } from '../document/document';
import type { BandType, CustomMaterial, SloydDocument, StoredBoard } from '../document/types';
import { worldParts } from '../document/tree';
import { withDovetails } from '../document/dovetailModel';
import { BUILT_IN_BAND } from '../document/bandModel';
import { dovetailMoveClear } from '../document/dovetailText';

/** Fu 399 Task 3: `setBands` adopts a library band type (and its wood) in the SAME edit, as `setHardware` adopts a hardware type. */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const docOf = (boards: StoredBoard[], extra: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('T'), boards, ...extra });
const bands = (id: string) => worldParts(s().doc).find((b) => b.id === id)!.bands;
const SIDE = [{ across: 'width' as const, from: 'max' as const }];

const WOOD: CustomMaterial = { id: 'm-s-walnut', label: 'Bubinga', color: '#553311', kind: 'solid', density: 0.03 };
const TAPE: BandType = { id: 'lib-tape', name: 'Cherry tape', kind: 'tape', thickness: 0.02, lengthAllowance: 1, tapeWidth: 1.5, pricePerFoot: 0.5 };
const SOLID: BandType = { id: 'lib-solid', name: 'Bubinga edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'm-s-walnut', widthAllowance: 0.0625 };
const part = () => createBoard({ id: 'a', name: 'A', length: 20, width: 5, thickness: 0.75 });

beforeEach(() => setup(docOf([part()])));

function expectIgnoredRefusal(run: () => string | null) {
  const before = s().doc;
  const n = s().past.length;
  expect(run()).toBeNull();
  expect(s().doc).toBe(before);
  expect(s().past.length).toBe(n);
}

describe('setBands refuses a type the project lacks and the call does not adopt (M4)', () => {
  it('an unknown id with no adopt writes nothing', () => {
    expectIgnoredRefusal(() => s().setBands(['a'], SIDE, 'no-such-type'));
  });
  it('a mismatched adopt writes nothing', () => {
    expectIgnoredRefusal(() => s().setBands(['a'], SIDE, 'no-such-type', { type: TAPE, materials: [] }));
  });
  it('a removal and a known project type still write', () => {
    s().setBands(['a'], SIDE, BUILT_IN_BAND.id);
    expect(bands('a')).toEqual([{ side: SIDE[0], type: BUILT_IN_BAND.id }]);
    s().setBands(['a'], SIDE, null);
    expect(bands('a')).toEqual([]);
  });
});

describe('setBands adopts a library band type', () => {
  it('a tape pick: ONE edit appends the type at the end and bands the part; one undo removes both', () => {
    const before = s().doc;
    const n = s().past.length;
    expect(s().setBands(['a'], SIDE, TAPE.id, { type: TAPE, materials: [] })).toBeNull();
    expect(s().doc.bandTypes).toEqual([...before.bandTypes, TAPE]);
    expect(s().doc.bandTypes.at(-1)).toEqual(TAPE);
    expect(bands('a')).toEqual([{ side: SIDE[0], type: TAPE.id }]);
    expect(s().past.length).toBe(n + 1);
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('a solid pick whose wood the project lacks: the wood is appended, kept by pruneMaterials; one undo removes all three', () => {
    const before = s().doc;
    const n = s().past.length;
    s().setBands(['a'], SIDE, SOLID.id, { type: SOLID, materials: [WOOD] });
    expect(s().doc.materials).toEqual([WOOD]);
    expect(s().doc.bandTypes.at(-1)).toEqual(SOLID);
    expect(bands('a')).toHaveLength(1);
    expect(s().past.length).toBe(n + 1);
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('a project copy of the wood with other numbers stays unchanged', () => {
    const mine = { ...WOOD, density: 0.04, color: '#000000' };
    setup(docOf([part()], { materials: [mine] }));
    s().setBands(['a'], SIDE, SOLID.id, { type: SOLID, materials: [{ ...WOOD, density: 0.09 }] });
    expect(s().doc.materials).toEqual([mine]);
    expect(s().doc.bandTypes.at(-1)).toEqual(SOLID);
  });

  it('adopt is ignored when the project already has the id: no second copy', () => {
    const mine: BandType = { ...TAPE, name: 'Mine', thickness: 0.03 };
    setup(docOf([part()], { bandTypes: [BUILT_IN_BAND, mine] }));
    s().setBands(['a'], SIDE, TAPE.id, { type: TAPE, materials: [] });
    expect(s().doc.bandTypes).toEqual([BUILT_IN_BAND, mine]);
    expect(bands('a')).toHaveLength(1);
  });

  it('a removal or a mismatched adopt id adopts nothing', () => {
    s().setBands(['a'], SIDE, null, { type: TAPE, materials: [] });
    expect(s().doc.bandTypes).toEqual(createDocument('x').bandTypes);
    s().setBands(['a'], SIDE, BUILT_IN_BAND.id, { type: TAPE, materials: [] });
    expect(s().doc.bandTypes).toEqual(createDocument('x').bandTypes);
    expect(bands('a')).toEqual([{ side: SIDE[0], type: BUILT_IN_BAND.id }]);
  });

  it('refused, nothing written: name clash (case, spaces)', () => {
    setup(docOf([part()], { bandTypes: [BUILT_IN_BAND, { ...TAPE, id: 'bt-1', name: 'Cherry Tape' }] }));
    expectIgnoredRefusal(() => s().setBands(['a'], SIDE, TAPE.id, { type: { ...TAPE, name: ' cherry tape ' }, materials: [] }));
  });

  it('refused: a library material whose label a project material already has', () => {
    setup(docOf([part()], { materials: [{ ...WOOD, id: 'm-s-other', label: ' bubinga ' }] }));
    expectIgnoredRefusal(() => s().setBands(['a'], SIDE, SOLID.id, { type: SOLID, materials: [WOOD] }));
  });

  it('refused: a sheet-good wood (m-v-), a wrong material in the list, a missing wood, an invalid type', () => {
    const veneer: CustomMaterial = { id: 'm-v-plyx', label: 'Ply', color: '#aa8855', kind: 'sheet-veneered', sheet: { length: 96, width: 48 } };
    expectIgnoredRefusal(() => s().setBands(['a'], SIDE, SOLID.id, { type: { ...SOLID, material: 'm-v-plyx' }, materials: [veneer] }));
    expectIgnoredRefusal(() => s().setBands(['a'], SIDE, SOLID.id, { type: SOLID, materials: [WOOD, { ...WOOD, id: 'm-s-zebra', label: 'Zebra' }] }));
    expectIgnoredRefusal(() => s().setBands(['a'], SIDE, SOLID.id, { type: SOLID, materials: [] }));
    expectIgnoredRefusal(() => s().setBands(['a'], SIDE, SOLID.id, { type: { ...SOLID, thickness: 0 }, materials: [WOOD] }));
  });

  it('empty sides adopt nothing: no orphan type, no undo entry', () => {
    expectIgnoredRefusal(() => s().setBands(['a'], [], TAPE.id, { type: TAPE, materials: [] }));
  });

  it('refused while exploded', () => {
    s().setExplode(1);
    expectIgnoredRefusal(() => s().setBands(['a'], SIDE, TAPE.id, { type: TAPE, materials: [] }));
  });

  it('a dovetailed part the adopted solid band reaches: the joint refusal string, nothing written', () => {
    const side = withDovetails(createBoard({ id: 'l', name: 'Side left', posture: 'on-edge', length: 20, width: 5, thickness: 0.75 }),
      [{ id: 'd1', dim: 'length', end: 'min', role: 'tails', count: 3, slope: 8, pin: 0.25, depth: 0.75 }]);
    setup(docOf([side]));
    const before = s().doc;
    const n = s().past.length;
    const r = s().setBands(['l'], SIDE, SOLID.id, { type: SOLID, materials: [WOOD] });
    expect(r).toBe(dovetailMoveClear('Side left'));
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(n);
  });
});
