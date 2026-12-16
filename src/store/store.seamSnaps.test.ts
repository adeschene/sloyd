import { useStore } from './store';
import { createBoard, createDocument, sectionSnapPointsFor, snapPointsFor, worldParts } from '../document/document';
import type { BoardSnapPoint, SloydDocument } from '../document/document';

// Seam snaps spec §2.5 (fu 1075; inv 24): a held seam point is judged like any other, through `sectionSnapPointsFor`.
const s = () => useStore.getState();
const fixture = (): SloydDocument => ({
  ...createDocument('Test'),
  boards: [{ ...createBoard({ id: 't', name: 'Top', material: 'pine', length: 40, width: 22, thickness: 0.75 }), glueUp: { strips: 4 } }],
});
const part = () => worldParts(s().doc).find((b) => b.id === 't')!;
/** The seam at width 5.5 meeting the top face's x = 0 edge: world (0, 0.75, 5.5), a seam point only. */
const seamCorner = (): BoardSnapPoint => sectionSnapPointsFor(part(), null, s().doc.bandTypes)
  .find((p) => p.at[0] === 0 && p.at[1] === 0.75 && Math.abs(p.at[2] - 5.5) < 1e-12)!;

beforeEach(() => s().replaceDocument(fixture()));

describe('a held seam point (inv 24)', () => {
  it('the fixture: a seam point, not a lattice one', () => {
    expect(seamCorner()).toBeDefined();
    expect(snapPointsFor(part()).some((p) => Math.abs(p.at[2] - 5.5) < 1e-12)).toBe(false);
  });
  it('an edit that keeps the seam keeps it', () => {
    const p = seamCorner();
    s().setTapeAnchor(p);
    s().updateBoard('t', { name: 'Q' });
    expect(s().tapeAnchor).toBe(p);
  });
  it('a strip count change that moves the seam drops it', () => {
    s().setTapeAnchor(seamCorner());
    s().updateBoard('t', { glueUp: { strips: 2 } });
    expect(part().glueUp).toEqual({ strips: 2 });
    expect(s().tapeAnchor).toBeNull();
  });
  it('a section change keeps it', () => {
    const p = seamCorner();
    s().setTapeAnchor(p);
    s().setSection({ axis: 'front', at: 9, flip: false });
    expect(s().tapeAnchor).toBe(p);
  });
});
