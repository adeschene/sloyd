import { beforeEach, describe, expect, it } from 'vitest';
import { keepTapeAngle, shownTapeNotice, shownTapeSide, useStore } from './store';
import { createBoard, createDocument, snapPointsFor } from '../document/document';
import type { SnapPoint } from '../document/document';
import { worldParts } from '../document/tree';
import { angleOf } from '../document/placedDims';
import type { AngleDimension } from '../document/types';

// Keeping an angle with the Tape (fu 1204; angle dimensions spec §4).
const st = () => useStore.getState();
const guide = (x: number, y: number, z: number): SnapPoint => ({ kind: 'guide', at: [x, y, z], owner: { type: 'guide', id: 'g' } });
const cornerOf = (path: string): SnapPoint => {
  const b = worldParts(st().doc).find((p) => p.id === path)!;
  return snapPointsFor(b).find((p) => p.at.every((v, i) => Math.abs(v - b.position[i]!) < 1e-9))!;
};
const hold = (anchor: SnapPoint, hover: SnapPoint) => { st().setTool('tape'); st().setTapeAnchor(anchor); st().setTapeHover(hover); };
const press = (hover: SnapPoint) => { st().setTapeHover(hover); return keepTapeAngle(); };
const only = () => st().doc.dimensions[0] as AngleDimension;
const C = guide(0, 0, 0), X = guide(5, 0, 0), Y = guide(0, 9, 0);

beforeEach(() => st().replaceDocument(createDocument('Test')));

describe('the A key', () => {
  it('marks a side, then keeps the angle in one undo entry; the corner stays for another', () => {
    hold(C, X);
    const past = st().past.length;
    expect(keepTapeAngle()).toBe(true);
    expect([shownTapeSide(st()), st().past.length, st().doc.dimensions.length]).toEqual([[5, 0, 0], past, 0]);
    expect(press(Y)).toBe(true);
    expect(only()).toEqual({ id: only().id, axis: 'angle', apex: { at: [0, 0, 0] }, a: { at: [5, 0, 0] }, b: { at: [0, 9, 0] } });
    expect([st().past.length, st().tapeAnchor, st().tapeSide]).toEqual([past + 1, C, null]);
    press(Y); press(X);
    expect(st().doc.dimensions).toHaveLength(2);
    st().undo();
    expect(st().doc.dimensions).toHaveLength(1);
  });
  it('the marked point again unmarks it', () => {
    hold(C, X); keepTapeAngle();
    press(guide(5, 0, 0));
    expect(st().tapeSide).toBeNull();
  });
  it('says why not: a lock, a typed distance, the corner, one line; and none of them marks, keeps or spends an undo', () => {
    hold(C, X);
    const past = st().past.length;
    const refused = (text: string) => { expect(shownTapeNotice(st())).toBe(text); expect([st().past.length, st().doc.dimensions.length]).toEqual([past, 0]); };
    st().setTapeAxis('x'); keepTapeAngle(); refused('Unlock the axis to mark an angle.'); expect(st().tapeSide).toBeNull(); st().setTapeAxis(null);
    st().setTapeTyped('3'); keepTapeAngle(); refused('Clear the typed distance to mark an angle.'); expect(st().tapeSide).toBeNull(); st().setTapeTyped('');
    press(guide(0, 0, 0)); refused('That point is the corner of the angle; pick one away from it.'); expect(st().tapeSide).toBeNull();
    press(X); expect(shownTapeNotice(st())).toBeNull();
    for (const p of [guide(9, 0, 0), guide(-2, 0, 0)]) { press(p); refused('Those points are in one line, so there is no angle.'); expect(shownTapeSide(st())).toEqual([5, 0, 0]); }
  });
  it('the store itself keeps none with its points in one line', () => {
    hold(C, X); keepTapeAngle();
    const past = st().past.length;
    expect([st().keepAngle(guide(9, 0, 0)), st().past.length]).toEqual([false, past]);
  });
  it('is not taken by another tool, or with no anchor or no hover', () => {
    expect(keepTapeAngle()).toBe(false);
    hold(C, X); st().setTapeHover(null); expect(keepTapeAngle()).toBe(false);
    st().setTool('select'); expect(keepTapeAngle()).toBe(false);
  });
  it('keeps nothing while exploded', () => {
    st().replaceDocument({ ...createDocument('T'), boards: [createBoard({ id: 'p' }), createBoard({ id: 'q', position: [0, 9, 0] })] });
    st().setExplode(0.5);
    st().setTapeAnchor(C); st().setTapeSide(X);
    expect([st().explode, st().keepAngle(Y), st().doc.dimensions.length]).toEqual([0.5, false, 0]);
    st().setExplode(0);
    st().setTapeAnchor(C); st().setTapeSide(X);
    expect(st().keepAngle(Y)).toBe(true);
  });
});

describe('the marked side is an anchor, not a held point', () => {
  const part = () => createBoard({ id: 'p', length: 4, width: 4, thickness: 1, position: [5, 0, 0] });
  it('goes with its corner: another anchor object, even at the same place, has no side', () => {
    hold(C, X); keepTapeAngle();
    st().setTapeAnchor(guide(0, 0, 0));
    expect(shownTapeSide(st())).toBeNull();
    press(Y);
    expect([st().doc.dimensions.length, shownTapeSide(st())]).toEqual([0, [0, 9, 0]]);   // a first side, not the second of the old corner
  });
  it('the same corner picked again, after an Escape or not, starts afresh', () => {
    hold(C, X); keepTapeAngle();
    st().clearTapeAnchor();
    expect(shownTapeSide(st())).toBeNull();
    st().setTapeAnchor(C);
    expect(shownTapeSide(st())).toBeNull();
  });
  it('follows its part, and is nothing once the part is gone', () => {
    st().replaceDocument({ ...createDocument('T'), boards: [part()] });
    hold(C, cornerOf('p')); keepTapeAngle();
    st().updateBoard('p', { position: [7, 1, 0] });
    expect(shownTapeSide(st())).toEqual([7, 1, 0]);
    st().deleteBoard('p');
    expect([st().tapeAnchor, shownTapeSide(st())]).toEqual([C, null]);
  });
});

it('Ungroup never lands a part at a path only an angle\'s corner names (ruling 13)', () => {
  const side = (id: string, name: string) => createBoard({ id, name, position: [20, 0, 0] });
  const doc = { ...createDocument('D'), boards: [side('b1', 'Loose')], definitions: [{ id: 'def', boards: [side('b1', 'Side')], instances: [], hardware: [] }],
    instances: [{ id: 'd2', name: 'Drawer', definition: 'def', position: [50, 0, 0] as [number, number, number], rotation: 0 as const }] };
  st().replaceDocument(doc);
  hold(cornerOf('b1'), guide(30, 0, 0)); keepTapeAngle(); press(guide(20, 9, 0));
  expect(only().apex).toMatchObject({ part: 'b1' });
  st().deleteBoard('b1');
  st().selectBoard('d2'); st().ungroupSelected();
  expect(worldParts(st().doc).map((p) => p.name)).toEqual(['Side']);
  expect(angleOf(worldParts(st().doc), only())).toBe('detached');
});

it('Group re-keys the corner with its part', () => {
  st().replaceDocument({ ...createDocument('D'), boards: [createBoard({ id: 'p', position: [0, 0, 0] }), createBoard({ id: 'q', position: [0, 5, 0] })] });
  hold(cornerOf('p'), guide(30, 0, 0)); keepTapeAngle(); press(guide(20, 9, 0));
  const before = angleOf(worldParts(st().doc), only());
  useStore.setState({ selectedIds: ['p', 'q'] });
  st().groupSelected();
  expect(only().apex).not.toMatchObject({ part: 'p' });
  expect(angleOf(worldParts(st().doc), only())).toEqual(before);
});
