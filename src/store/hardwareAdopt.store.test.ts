import { useStore } from './store';
import { createDocument, worldParts } from '../document/document';
import type { Board, HardwareType, SloydDocument } from '../document/document';

const s = () => useStore.getState();
const TYPES: HardwareType[] = [
  { id: 'h-hinge', name: 'Hinge', packSize: 1, pricePerPack: 2 },
];
const LIB: HardwareType = { id: 'lib-knob', name: 'Knob', packSize: 4, pricePerPack: 6 };
const part = (id: string, x: number): Board => ({ id, name: id, length: 28, width: 1.75, thickness: 1.75,
  position: [x, 0, 0], rotation: 0, posture: 'upright', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [],
  curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [] });
const base = (): SloydDocument => ({ ...createDocument('HW'), hardwareTypes: TYPES, boards: [part('a', 0), part('b', 10)] });
const hw = (id: string) => worldParts(s().doc).find((b) => b.id === id)!.hardware;

beforeEach(() => s().replaceDocument(base()));

describe('adopt on setHardware', () => {
  it('a part: appends the type and the use in ONE edit; one undo removes both', () => {
    const before = s().doc;
    const past = s().past.length;
    s().setHardware({ kind: 'part', id: 'a' }, LIB.id, 1, LIB);
    expect(s().doc.hardwareTypes).toEqual([...TYPES, LIB]);
    expect(hw('a')).toEqual([{ type: LIB.id, count: 1 }]);
    expect(s().past.length).toBe(past + 1);
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('the project target and an assembly', () => {
    s().setHardware({ kind: 'project' }, LIB.id, 2, LIB);
    expect(s().doc.hardwareTypes).toEqual([...TYPES, LIB]);
    expect(s().doc.hardware).toEqual([{ type: LIB.id, count: 2 }]);
    s().replaceDocument(base());
    s().selectAll();
    s().groupSelected();
    const path = s().doc.instances[0]!.id;
    const past = s().past.length;
    s().setHardware({ kind: 'assembly', path }, LIB.id, 3, LIB);
    expect(s().doc.hardwareTypes).toEqual([...TYPES, LIB]);
    expect(s().doc.definitions[0]!.hardware).toEqual([{ type: LIB.id, count: 3 }]);
    expect(s().past.length).toBe(past + 1);
  });

  it('a name clash (case, spaces) is refused: document identical, no undo entry', () => {
    const doc = s().doc;
    const past = s().past.length;
    s().setHardware({ kind: 'part', id: 'a' }, 'lib-hinge', 1, { id: 'lib-hinge', name: ' hinge ', packSize: 1, pricePerPack: null });
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(past);
  });

  it('a marked adopt is refused', () => {
    const doc = s().doc;
    for (const m of [{ biscuit: '10' }, { domino: '5x30' }, { dowel: 0.375 }, { cam: true }] as Partial<HardwareType>[]) {
      s().setHardware({ kind: 'part', id: 'a' }, LIB.id, 1, { ...LIB, ...m });
      expect(s().doc).toBe(doc);
    }
  });

  it('adopt is ignored when a project type already has the id', () => {
    s().setHardware({ kind: 'part', id: 'a' }, 'h-hinge', 1, { ...LIB, id: 'h-hinge', name: 'Other' });
    expect(s().doc.hardwareTypes).toEqual(TYPES);
    expect(hw('a')).toEqual([{ type: 'h-hinge', count: 1 }]);
  });

  it('is refused while exploded', () => {
    s().setExplode(0.5);
    const doc = s().doc;
    s().setHardware({ kind: 'part', id: 'a' }, LIB.id, 1, LIB);
    expect(s().doc).toBe(doc);
  });
});

describe('adopt validation', () => {
  it('an assembly adopt then undo: type and use both gone', () => {
    s().selectAll();
    s().groupSelected();
    const before = s().doc;
    const path = s().doc.instances[0]!.id;
    s().setHardware({ kind: 'assembly', path }, LIB.id, 3, LIB);
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('adopt.id !== type: ignored, the unknown type is refused, doc unchanged', () => {
    const doc = s().doc;
    s().setHardware({ kind: 'part', id: 'a' }, 'other', 1, LIB);
    expect(s().doc).toBe(doc);
  });

  it('count null appends no type', () => {
    const doc = s().doc;
    s().setHardware({ kind: 'part', id: 'a' }, LIB.id, null, LIB);
    expect(s().doc.hardwareTypes).toEqual(doc.hardwareTypes);
  });

  it('a reserved glyph in the name is stored cleaned', () => {
    s().setHardware({ kind: 'part', id: 'a' }, LIB.id, 1, { ...LIB, name: 'Knob \u203a big' });
    expect(s().doc.hardwareTypes.at(-1)!.name).toBe('Knob > big');
  });

  it('an invalid packSize or empty name is refused, doc identical', () => {
    const doc = s().doc;
    s().setHardware({ kind: 'part', id: 'a' }, LIB.id, 1, { ...LIB, packSize: 0 });
    s().setHardware({ kind: 'part', id: 'a' }, LIB.id, 1, { ...LIB, name: '  ' });
    expect(s().doc).toBe(doc);
  });
});

describe('adopt on setSelectionHardware', () => {
  it("'missing': the type once, both parts, one undo entry", () => {
    const before = s().doc;
    const past = s().past.length;
    s().setSelectionHardware(['a', 'b'], LIB.id, 1, 'missing', LIB);
    expect(s().doc.hardwareTypes).toEqual([...TYPES, LIB]);
    expect(hw('a')).toEqual([{ type: LIB.id, count: 1 }]);
    expect(hw('b')).toEqual([{ type: LIB.id, count: 1 }]);
    expect(s().past.length).toBe(past + 1);
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('a name clash is refused with no undo entry; a marked adopt too', () => {
    const doc = s().doc;
    const past = s().past.length;
    s().setSelectionHardware(['a', 'b'], 'x', 1, 'all', { id: 'x', name: 'HINGE', packSize: 1, pricePerPack: null });
    s().setSelectionHardware(['a', 'b'], LIB.id, 1, 'all', { ...LIB, cam: true });
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(past);
  });

  it('adopt is ignored when the id is already a project type; exploded refuses', () => {
    s().setSelectionHardware(['a'], 'h-hinge', 1, 'all', { ...LIB, id: 'h-hinge', name: 'Other' });
    expect(s().doc.hardwareTypes).toEqual(TYPES);
    s().setExplode(0.5);
    const doc = s().doc;
    s().setSelectionHardware(['a'], LIB.id, 1, 'all', LIB);
    expect(s().doc).toBe(doc);
  });
});
