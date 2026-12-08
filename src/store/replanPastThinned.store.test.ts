import { describe, expect, it } from 'vitest';
import { useStore } from './store';
import { worldParts } from '../document/tree';
import { boxJointedDrawer } from '../document/jointCalloutFixtures';
import type { SloydDocument } from '../document/types';

/*
 * fu 982 (a): the store's Box joint action over a part thinned past its partners' ends. The move and the re-cut are ONE undo
 * entry; a refusal (the closure) changes nothing and pushes none.
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const thinnedDrawer = (): SloydDocument => {
  const d = boxJointedDrawer();
  return { ...d, boards: d.boards.map((b) => ('length' in b && b.id === 'b' ? { ...b, thickness: 0.375 } : b)) };
};
const back = () => worldParts(s().doc).find((b) => b.id === 'b')!;

describe('Box joint over a thinned Back (fu 982 (a))', () => {
  it('moves Back and re-cuts in ONE undo entry; one Undo puts everything back', () => {
    const d = thinnedDrawer();
    setup(d);
    const json = JSON.stringify(d);
    expect(s().boxJointCorners(['b', 'l', 'r'], 0.5, false)).toBeNull();
    expect(s().past).toHaveLength(1);
    expect(back().position[2]).toBe(16.625);
    s().undo();
    expect(JSON.stringify(s().doc)).toBe(json);
  });

  it('the closure refusal changes nothing and pushes no undo entry', () => {
    const d = thinnedDrawer();
    setup(d);
    expect(s().boxJointCorners(['b', 'l'], 0.5, false)).toBe('Side right\'s end runs past Back too: select Side right as well, so Back can move out to meet every end.');
    expect(s().doc).toBe(d);
    expect(s().past).toHaveLength(0);
  });
});
