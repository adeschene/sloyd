import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from '../document/document';
import type { Board, HoleRow } from '../document/types';
import { HOLE_OPEN_NOT_PLAIN, useStore } from './store';

// fu 331, open holes spec §3, §7: the store refuses `open` on a tilted, headed or pointed row.
const ROW: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 1.5, depth: 0.375, along: 'length', alongFrom: 'min', station: 9,
  count: 1, pitch: 0, acrossFrom: 'max', inset: 0.25,
};
const OPEN: HoleRow = { ...ROW, open: true };
const part = (holes: HoleRow[]) =>
  createBoard({ id: 'P', name: 'Front', material: 'maple', length: 18, width: 6, thickness: 0.75, posture: 'flat', position: [0, 0, 0], holes });

describe('the store and an open row (spec §7)', () => {
  const s = () => useStore.getState();
  const setup = (rows: HoleRow[]) => s().replaceDocument({ ...createDocument('Open'), boards: [part(rows)] });
  const row = () => (s().doc.boards[0] as Board).holes[0]!;
  const bare = (r: HoleRow | Record<string, unknown>) => { const { id: _id, ...x } = r as Record<string, unknown>; return x as never; };
  const HEAD = { depth: 'through', head: 'counterbore', headDiameter: 2, headDepth: 0.25 };

  it('the words', () => expect(HOLE_OPEN_NOT_PLAIN).toBe('Only a straight hole into a flat face, with no head or point, can be open at the edge.'));
  it('an open plain row is added and ticked; unticking leaves no key', () => {
    setup([]);
    expect(s().addHoleRows('P', [bare(OPEN)])).toBeNull();
    expect(row().open).toBe(true);
    setup([ROW]);
    expect(s().updateHoleRow('P', 'r1', bare(OPEN))).toBeNull();
    expect(row().open).toBe(true);
    expect(s().updateHoleRow('P', 'r1', bare({ ...OPEN, open: undefined }))).toBeNull();
    expect('open' in row()).toBe(false);
  });
  it.each([
    ['a tilt', { tiltAlong: 0.1 }],
    ['a head', HEAD],
    ['a point', { point: true }],
  ])('refused with %s, added or updated, before any change', (_n, extra) => {
    setup([]);
    const empty = s().doc;
    expect(s().addHoleRows('P', [bare({ ...OPEN, ...extra })])).toBe(HOLE_OPEN_NOT_PLAIN);
    expect(s().doc).toBe(empty);
    setup([OPEN]);
    const doc = s().doc;
    expect(s().updateHoleRow('P', 'r1', bare({ ...OPEN, ...extra }))).toBe(HOLE_OPEN_NOT_PLAIN);
    expect(s().doc).toBe(doc);
    setup([{ ...ROW, ...extra } as HoleRow]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, ...extra, open: true }))).toBe(HOLE_OPEN_NOT_PLAIN);
  });
  it('a value other than true is refused', () => {
    setup([ROW]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, open: false }))).toBe(HOLE_OPEN_NOT_PLAIN);
  });
});
