import { FF_BELOW_FLOOR } from '../document/falseFrontText';
import { describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument } from '../document/document';
import { worldParts } from '../document/tree';
import { partBounds } from '../document/worldBounds';
import { hardwareTotals } from '../document/hardware';
import type { FalseFrontOptions } from '../document/falseFront';
import type { Board, SloydDocument } from '../document/types';

// fu 641: the store's Add false front. A butt-jointed drawer (12" inside, 6" high, 3/4" front, 1/2" sides), raised 1".
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const parts = (): Board[] => {
  const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: 6, thickness: 0.75, position: [0.5, 1, z] });
  const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 17.5, width: 6, thickness: 0.5, position: [x, 1, 0] });
  return [fb('f', 'Front', 0), fb('b', 'Back', 16.75), side('l', 'Side left', 0), side('r', 'Side right', 12.5)];
};
const O: FalseFrontOptions = { sides: 0.5, ends: 0.5, thickness: 0.75, screws: true };
const near = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 9));
const added = () => worldParts(s().doc).find((b) => b.name === 'False front')!;

describe('addFalseFront (fu 641)', () => {
  it('adds the part, the holes, the links and the Screw type in ONE undo entry, and selects the part', () => {
    const doc = { ...createDocument('Drawer'), boards: parts() };
    setup(doc);
    expect(s().addFalseFront('f', O)).toBeNull();
    const ff = added();
    near(partBounds(ff).min, [-0.5, 0.5, -0.75]);
    near(partBounds(ff).max, [13.5, 7.5, 0]);
    expect(s().selectedIds).toEqual([ff.id]);
    expect(worldParts(s().doc).find((b) => b.id === 'f')!.holes).toHaveLength(2);
    expect(hardwareTotals(s().doc).find((t) => t.type.name === 'Screw')!.total).toBe(4);
    expect(s().past).toHaveLength(1);
    s().undo();
    expect(s().doc).toEqual(doc);
  });

  it('in an assembly placed off the origin, the part lands at the WORLD place, and the holes go in the assembly\'s front', () => {
    const doc: SloydDocument = {
      ...createDocument('Chest'),
      definitions: [{ id: 'd1', boards: parts(), instances: [], hardware: [] }],
      instances: [{ id: 'i1', name: 'Drawer', definition: 'd1', position: [10, 0, 5], rotation: 0 }],
    };
    setup(doc);
    expect(s().addFalseFront('i1/f', O)).toBeNull();
    const ff = added();
    near(partBounds(ff).min, [9.5, 0.5, 4.25]);
    near(partBounds(ff).max, [23.5, 7.5, 5]);
    expect(s().doc.definitions[0]!.boards.some((b) => b.name === 'False front')).toBe(true);
    expect((s().doc.definitions[0]!.boards.find((b) => b.id === 'f') as Board).holes).toHaveLength(2);
  });

  it('placed twice: a part in front of the SECOND placement refuses the add from the first (review I2)', () => {
    const block = createBoard({ id: 'blk', name: 'Block', posture: 'flat', rotation: 0, length: 4, width: 4, thickness: 4, position: [44, 2, -3] });
    const doc: SloydDocument = {
      ...createDocument('Chest'),
      definitions: [{ id: 'd1', boards: parts(), instances: [], hardware: [] }],
      instances: [{ id: 'i1', name: 'Drawer', definition: 'd1', position: [0, 0, 0], rotation: 0 }, { id: 'i2', name: 'Drawer 2', definition: 'd1', position: [40, 0, 0], rotation: 0 }],
      boards: [block],
    };
    setup(doc);
    expect(s().addFalseFront('i1/f', O)).toBe('The false front would overlap Block.');
    expect(s().doc).toBe(doc);
  });

  it('placed twice: the LOWER placement trims the one shared part, so neither copy reaches below the floor (fu 1052e)', () => {
    const doc: SloydDocument = {
      ...createDocument('Chest'),
      definitions: [{ id: 'd1', boards: parts(), instances: [], hardware: [] }],
      instances: [{ id: 'i1', name: 'Drawer', definition: 'd1', position: [0, 5, 0], rotation: 0 }, { id: 'i2', name: 'Drawer 2', definition: 'd1', position: [40, -0.75, 0], rotation: 90 }],
    };
    setup(doc);
    expect(s().addFalseFront('i1/f', O)).toBeNull();
    const ff = worldParts(s().doc).filter((b) => b.name === 'False front').map((b) => partBounds(b));
    expect(ff).toHaveLength(2);
    expect(Math.min(...ff.map((b) => b.min[1]))).toBeCloseTo(0, 9);
    expect(ff.map((b) => b.max[1] - b.min[1])).toEqual([expect.closeTo(6.75, 9), expect.closeTo(6.75, 9)]);
  });

  it('placed twice: a placement whose box front is below the floor refuses the add from the other', () => {
    const doc: SloydDocument = {
      ...createDocument('Chest'),
      definitions: [{ id: 'd1', boards: parts(), instances: [], hardware: [] }],
      instances: [{ id: 'i1', name: 'Drawer', definition: 'd1', position: [0, 5, 0], rotation: 0 }, { id: 'i2', name: 'Drawer 2', definition: 'd1', position: [40, -1.25, 0], rotation: 0 }],
    };
    setup(doc);
    expect(s().addFalseFront('i1/f', O)).toBe(FF_BELOW_FLOOR);
    expect(s().doc).toBe(doc);
  });

  it('a refusal writes nothing', () => {
    const doc = { ...createDocument('Drawer'), boards: parts() };
    setup(doc);
    expect(s().addFalseFront('f', { ...O, thickness: 0 })).toBe('Thickness must be more than zero.');
    expect(s().doc).toBe(doc);
    expect(s().past).toHaveLength(0);
  });
});
