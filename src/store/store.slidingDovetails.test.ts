import { beforeEach, describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument, worldParts } from '../document/document';
import { slidingJointsOf } from '../document/slidingJoints';
import { SLIDING_HALF_LOCKED, SLIDING_NO_JOINT } from '../document/slidingDovetailText';
import type { SloydDocument } from '../document/types';
import { useStore } from './store';

const F = { angle: 14, depth: null, stop: null };
const s = () => useStore.getState();
const doc = (): SloydDocument => migrateDocument({ ...createDocument('T'), boards: [
  createBoard({ id: 'l', name: 'Side', length: 24, width: 10, posture: 'upright', rotation: 90 }),
  createBoard({ id: 's', name: 'Shelf', length: 20, width: 10, position: [0.75, 12, 0] }),
] });
const past = () => s().past.length;
const part = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;

describe('the store: sliding dovetails (spec S5, S6)', () => {
  beforeEach(() => s().replaceDocument(doc()));
  it('one undo entry; undo takes both halves away', () => {
    const was = s().doc;
    expect(s().slidingDovetailButts(['l', 's'], F)).toEqual({ joints: 1 });
    expect(past()).toBe(1);
    expect(slidingJointsOf(worldParts(s().doc))).toHaveLength(1);
    s().undo();
    expect(s().doc).toEqual(was);
  });
  it('a refusal and a stale id write nothing', () => {
    expect(s().slidingDovetailButts(['l'], F)).toBe(SLIDING_NO_JOINT);
    expect(s().slidingDovetailButts(['l', 'gone'], F)).toBeNull();
    expect(past()).toBe(0);
  });
  it('neither half is edited alone; Remove takes both', () => {
    s().slidingDovetailButts(['l', 's'], F);
    const t = part('s').rectTenons![0]!;
    expect(s().updateCut('l', part('l').cuts[0]!.id, { depth: 0.3 })).toBe(SLIDING_HALF_LOCKED);
    expect(s().updateRectTenon('s', t.id, { length: 0.5, width: 9, thickness: 0.5, widthOffset: 0, thicknessOffset: 0 })).toBe(SLIDING_HALF_LOCKED);
    expect(past()).toBe(1);
    expect(s().removeSlidingDovetails(['l', 's'])).toEqual({ joints: 1 });
    expect(part('s').length).toBe(20);
    expect(part('l').cuts).toEqual([]);
  });
  it('either row\'s Remove takes the whole joint, in one entry', () => {
    for (const [id, feature] of [['l', () => part('l').cuts[0]!.id], ['s', () => part('s').rectTenons![0]!.id]] as const) {
      s().replaceDocument(doc());
      s().slidingDovetailButts(['l', 's'], F);
      expect(s().removeSlidingHalf(id, feature())).toBeNull();
      expect(past()).toBe(2);
      expect(part('l').cuts).toEqual([]);
      expect('rectTenons' in part('s')).toBe(false);
      expect(part('s').length).toBe(20);
    }
  });
  it('a half with nothing in it goes alone', () => {
    s().slidingDovetailButts(['l', 's'], F);
    s().updateBoard('s', { position: [30, 12, 0] });
    expect(s().removeSlidingHalf('l', part('l').cuts[0]!.id)).toBeNull();
    expect(part('l').cuts).toEqual([]);
    expect(part('s').rectTenons).toHaveLength(1);
    expect(s().removeSlidingHalf('s', part('s').rectTenons![0]!.id)).toBeNull();
    expect('rectTenons' in part('s')).toBe(false);
  });
  it('nothing while exploded', () => {
    s().setExplode(1);
    expect(s().slidingDovetailButts(['l', 's'], F)).toBeNull();
    s().setExplode(0);
  });
});
