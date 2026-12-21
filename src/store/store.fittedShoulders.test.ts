import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, migrateDocument, worldParts } from '../document/document';
import { STRETCHER_NOT_A_STRETCHER } from '../document/stretcherText';
import { stretcherOf } from '../document/stretchers';
import { tenonsOf } from '../document/roundTenons';

/** Fu 478: a stretcher's shoulders cut to its legs through the store (fitted shoulders spec F8): one entry each, inv 4. */
const s = () => useStore.getState();
const leg = (id: string, x: number, z: number) => createBoard({ id, name: `Leg ${id}`, length: 28, width: 1.75, thickness: 1.75, posture: 'upright', position: [x, 0, z] });
const world = () => worldParts(s().doc);
const rung = () => world().find((b) => b.name.startsWith('Stretcher'))!;
const kind = () => stretcherOf(world(), rung())!.fitted;
const start = (dz: number, fitted?: boolean) => {
  s().replaceDocument(migrateDocument({ ...createDocument('Pair'), boards: [leg('A', 0, 0), leg('D', 30, dz)] }));
  expect(s().addStretcher(['A', 'D'], 8, 1, 5 / 8, fitted)).toBeNull();
  useStore.setState({ past: [], future: [] });
};
beforeEach(() => start(12));

describe('setStretcherShoulders (fu 478)', () => {
  it('Add stretcher is square unless asked', () => {
    expect(kind()).toBeUndefined();
    start(12, true);
    expect(kind()).toBe('flush');
  });
  it('cuts to the legs in ONE entry, and undo gives the square rung back', () => {
    const before = s().doc;
    expect(s().setStretcherShoulders(rung().id, 'fitted')).toBeNull();
    expect(s().past).toHaveLength(1);
    expect(kind()).toBe('flush');
    act();
    expect(s().doc).toEqual(before);
  });
  it('the kind it already is: nothing, no entry; and on legs square to it, nothing to cut', () => {
    expect(s().setStretcherShoulders(rung().id, 'square')).toBeNull();
    expect(s().past).toHaveLength(0);
    start(0);
    expect(s().setStretcherShoulders(rung().id, 'fitted')).toBeNull();
    expect([s().past.length, kind()]).toEqual([0, undefined]);
  });
  it('a typed depth and Fit again keep it cut to the legs', () => {
    start(12, true);
    const end = tenonsOf(rung())[0]!.end;
    expect(s().setStretcherDepth(rung().id, end, 0.75)).toBeNull();
    expect(kind()).toBe('flush');
    expect(s().fitStretcher(rung().id)).toBeNull();
    expect([s().past.length, kind()]).toEqual([1, 'flush']);
  });
  it("the tenon row's own edits keep the slope", () => {
    start(12, true);
    const t = tenonsOf(rung())[0]!;
    const { id, ...rest } = t;
    expect(s().updateTenon(rung().id, id, { ...rest, diameter: 0.5 })).toBeNull();
    expect(tenonsOf(rung())[0]).toEqual({ ...t, diameter: 0.5 });
  });
  it('a part that is no stretcher, a stale id, and while exploded', () => {
    expect(s().setStretcherShoulders('A', 'fitted')).toBe(STRETCHER_NOT_A_STRETCHER);
    expect(s().setStretcherShoulders('gone', 'fitted')).toBeNull();
    s().setExplode(1);
    expect(s().setStretcherShoulders(rung().id, 'fitted')).toBeNull();
    s().setExplode(0);
    expect(kind()).toBeUndefined();
  });
});
function act() { s().undo(); }
