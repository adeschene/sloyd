import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, migrateDocument, worldParts } from '../document/document';
import type { HardwareType, SloydDocument } from '../document/types';
import { carcass } from '../document/camJointFixtures';
import { defaultCamLock } from '../document/holes';
import { hardwareTotals } from '../document/hardware';
import { CAM_LOCKS_HOLDER } from '../document/camJointText';

/*
 * Fu 600 (ruling R1, spec §7): the cam-pair makers add the marked `Cam fittings` type, when none is marked, in the SAME edit; never a
 * link to it. `addCamJoint` and the Cam lock preset (`addHoleRows` with `{ cam: true }`).
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const camTypes = () => s().doc.hardwareTypes.filter((t) => t.cam === true);
const noLinks = () => worldParts(s().doc).every((b) => b.hardware.length === 0);
const MARKED: HardwareType = { id: 'mine', name: 'My cams', packSize: 10, pricePerPack: 5, cam: true };

describe('addCamJoint adds the marked cam type (fu 600)', () => {
  let c: ReturnType<typeof carcass>;
  beforeEach(() => { c = carcass(); setup(c.doc); });

  it('none marked: one `Cam fittings` type (pack 100, no price) lands in the SAME edit; no part links to it', () => {
    expect(typeof s().addCamJoint([c.shelf, c.left], null, null)).toBe('object');
    expect(s().past.length).toBe(1);
    expect(camTypes()).toHaveLength(1);
    expect(camTypes()[0]).toMatchObject({ name: 'Cam fittings', packSize: 100, pricePerPack: null, cam: true });
    expect(noLinks()).toBe(true);
    const line = hardwareTotals(s().doc).find((t) => t.type.cam === true)!;
    expect(line.uses.map((u) => u.holder)).toEqual([CAM_LOCKS_HOLDER]);
    expect(line.total).toBe(2); // the 12" shelf end takes two fittings
    s().undo();
    expect(s().doc.hardwareTypes).toEqual([]);
  });

  it('a second joint reuses the marked type', () => {
    s().addCamJoint([c.shelf, c.left], null, null);
    s().addCamJoint([c.shelf, c.right], null, null);
    expect(camTypes()).toHaveLength(1);
    expect(hardwareTotals(s().doc).find((t) => t.type.cam === true)!.total).toBe(4);
  });

  it('one already marked: no type added, the marked one counts', () => {
    setup({ ...c.doc, hardwareTypes: [MARKED] });
    s().addCamJoint([c.shelf, c.left], null, null);
    expect(s().doc.hardwareTypes).toEqual([MARKED]);
  });

  it('a refusal adds nothing', () => {
    s().updateBoard(c.shelf, { position: [5, 10, 0] });
    const before = s().doc;
    expect(typeof s().addCamJoint([c.shelf, c.left], null, null)).toBe('string');
    expect(s().doc).toBe(before);
  });
});

describe('the Cam lock preset adds the marked cam type (fu 600)', () => {
  const panel = () => migrateDocument({ ...carcass().doc, boards: [createBoard({ id: 'p', name: 'Panel', length: 30, width: 11.25, thickness: 0.75 })] });
  const pair = () => defaultCamLock(worldParts(s().doc)[0]!, 'min')!;
  beforeEach(() => setup(panel()));

  it('with `{ cam: true }` and none marked: the rows and the type in ONE edit, no link', () => {
    expect(s().addHoleRows('p', pair(), undefined, { cam: true })).toBeNull();
    expect(s().past.length).toBe(1);
    expect(camTypes()).toHaveLength(1);
    expect(camTypes()[0]).toMatchObject({ name: 'Cam fittings', packSize: 100, pricePerPack: null });
    expect(noLinks()).toBe(true);
    expect(hardwareTotals(s().doc).find((t) => t.type.cam === true)!.total).toBe(2);
  });

  it('a second preset reuses it', () => {
    s().addHoleRows('p', pair(), undefined, { cam: true });
    s().addHoleRows('p', defaultCamLock(worldParts(s().doc)[0]!, 'max')!, undefined, { cam: true });
    expect(camTypes()).toHaveLength(1);
    expect(hardwareTotals(s().doc).find((t) => t.type.cam === true)!.total).toBe(4);
  });

  it('one already marked: nothing added', () => {
    setup({ ...panel(), hardwareTypes: [MARKED] });
    s().addHoleRows('p', pair(), undefined, { cam: true });
    expect(s().doc.hardwareTypes).toEqual([MARKED]);
  });

  it('without the option (any other add) no type is added', () => {
    s().addHoleRows('p', pair());
    expect(s().doc.hardwareTypes).toEqual([]);
  });

  it('with the option but rows that make no pair (the cam alone): no type', () => {
    s().addHoleRows('p', [pair()[0]], undefined, { cam: true });
    expect(s().doc.hardwareTypes).toEqual([]);
  });
});
