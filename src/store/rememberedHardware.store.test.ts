import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createDocument } from '../document/document';
import type { Board, HardwareType, SloydDocument } from '../document/document';
import { FRAME, frameParts, rail, stile } from '../document/splineFixtures';
import { plainDoorFrame } from '../document/looseTenonFixtures';
import { carcass } from '../document/camJointFixtures';

/** fu 1032 Task 2: `edit()` fills a NEW marked, unpriced hardware type from the remembered prices, in the action's own undo entry. */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false, rememberedHardware: [] });
};
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Frame'), boards });
const entry = (over: Partial<HardwareType>): HardwareType => ({ id: 'r', name: 'Remembered', packSize: 500, pricePerPack: 37, ...over });
const marked = (pick: (t: HardwareType) => boolean) => s().doc.hardwareTypes.filter(pick);

describe('edit() fills a new marked type from the remembered prices', () => {
  beforeEach(() => setup(createDocument('x')));

  it('biscuitMiters', () => {
    const frame = [stile('L', 'Left', 0, -1, { width: 2 }), stile('R', 'Right', 10, 1, { width: 2 }), rail('T', 'Top', true, { width: 2 }), rail('B', 'Bottom', false, { width: 2 })];
    setup(docOf(frame));
    s().setRememberedHardware([entry({ biscuit: '10', weight: 0.01 })]);
    expect(s().biscuitMiters(['L', 'R', 'T', 'B'], { size: null, count: null })).not.toBeNull();
    const t = marked((x) => x.biscuit === '10');
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ pricePerPack: 37, packSize: 500, weight: 0.01 });
    expect(s().past.length).toBe(1);
    s().undo();
    expect(s().doc.hardwareTypes).toEqual([]);
  });

  it('looseTenonButts with a Domino size', () => {
    setup(plainDoorFrame());
    s().setRememberedHardware([entry({ domino: '5x30' })]);
    const r = s().looseTenonButts(['stile-l', 'stile-r', 'rail-b', 'rail-t'], { thickness: null, width: null, depth: null, count: null, domino: '5x30', material: null });
    expect(r).toMatchObject({ joints: expect.any(Number) });
    const t = marked((x) => x.domino !== undefined);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ pricePerPack: 37, packSize: 500 });
    expect('weight' in t[0]!).toBe(false);
    expect(s().past.length).toBe(1);
    s().undo();
    expect(s().doc.hardwareTypes).toEqual([]);
  });

  it('dowelMiters', () => {
    setup(docOf(frameParts()));
    s().setRememberedHardware([entry({ dowel: 0.25 })]);
    expect(s().dowelMiters(FRAME, { count: null, diameter: null, depth: null })).not.toBeNull();
    const t = marked((x) => x.dowel !== undefined);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ pricePerPack: 37, packSize: 500 });
    expect(s().past.length).toBe(1);
    s().undo();
    expect(s().doc.hardwareTypes).toEqual([]);
  });

  it('addCamJoint', () => {
    const c = carcass();
    setup(c.doc);
    s().setRememberedHardware([entry({ cam: true, weight: 0.05 })]);
    expect(s().addCamJoint([c.shelf, c.left], null, null)).not.toBeNull();
    const t = marked((x) => x.cam === true);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ pricePerPack: 37, packSize: 500, weight: 0.05 });
    expect(s().past.length).toBe(1);
    s().undo();
    expect(s().doc.hardwareTypes).toEqual([]);
  });

  it('setRememberedHardware adds no undo entry and leaves doc the same object', () => {
    const doc = s().doc;
    s().setRememberedHardware([entry({ cam: true })]);
    expect(s().past.length).toBe(0);
    expect(s().doc).toBe(doc);
  });
});
