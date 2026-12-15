import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from '../document/document';
import type { Board, HoleRow } from '../document/types';
import { useStore } from './store';

// fu 1087, exit plug spec §4: the store's `plugged` decides the far plug.
const ROW: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 11 / 32, depth: 'through', along: 'length', alongFrom: 'min', station: 4,
  count: 2, pitch: 6, acrossFrom: 'min', inset: 3, head: 'counterbore', headDiameter: 7 / 8, headDepth: 3 / 8,
  exitHead: 'counterbore', exitHeadDiameter: 3 / 4, exitHeadDepth: 1 / 2,
};
const FAR: HoleRow = { ...ROW, exitPlug: true };
const part = (holes: HoleRow[], material = 'maple') =>
  createBoard({ id: 'P', name: 'Rail', material, length: 30, width: 6, thickness: 1.5, posture: 'flat', position: [0, 0, 0], holes });

describe('the store and a far plug (spec §4)', () => {
  const REFUSAL = 'Only a far-side counterbore takes a far plug.';
  const s = () => useStore.getState();
  const setup = (rows: HoleRow[]) => s().replaceDocument({ ...createDocument('Far'), boards: [part(rows)] });
  const row = () => (s().doc.boards[0] as Board).holes[0]!;
  const bare = (r: HoleRow | Record<string, unknown>) => { const { id: _id, ...x } = r as Record<string, unknown>; return x as never; };
  const NO_EXIT = { exitHead: undefined, exitHeadDiameter: undefined, exitHeadDepth: undefined };

  it('ticks and unticks (one undo step)', () => {
    setup([ROW]);
    expect(s().updateHoleRow('P', 'r1', bare(FAR))).toBeNull();
    expect(row().exitPlug).toBe(true);
    expect(s().updateHoleRow('P', 'r1', bare({ ...FAR, exitPlug: undefined }))).toBeNull();
    expect('exitPlug' in row()).toBe(false);
    s().undo();
    expect(row().exitPlug).toBe(true);
  });
  it('refused on a row without a far counterbore, before any change (add and update)', () => {
    const plain = { ...ROW, ...NO_EXIT } as HoleRow;
    setup([plain]);
    const doc = s().doc;
    expect(s().updateHoleRow('P', 'r1', bare({ ...plain, exitPlug: true }))).toBe(REFUSAL);
    expect(s().doc).toBe(doc);
    expect(s().addHoleRows('P', [bare({ ...plain, exitPlug: true })])).toBe(REFUSAL);
    expect(s().doc).toBe(doc);
  });
  it('removing the far counterbore clears its plug (not refused)', () => {
    setup([FAR]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...FAR, ...NO_EXIT }))).toBeNull();
    expect('exitHead' in row() || 'exitPlug' in row()).toBe(false);
  });
  it('the wood stays while either plug remains, and goes with the last', () => {
    setup([{ ...FAR, plug: true, plugMaterial: 'walnut' }]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...FAR, plug: undefined, plugMaterial: 'walnut' }))).toBeNull();
    expect(row().plugMaterial).toBe('walnut');
    expect(s().updateHoleRow('P', 'r1', bare({ ...FAR, plugMaterial: 'walnut', exitPlug: undefined }))).toBeNull();
    expect('plugMaterial' in row()).toBe(false);
  });
  it('a wood picked on a far plug alone (countersunk mouth) is stored', () => {
    const cs = { ...FAR, head: 'countersink', headDepth: undefined, headAngle: 82, headDiameter: 3 / 4 } as HoleRow;
    setup([cs]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...cs, plugMaterial: 'cherry' }))).toBeNull();
    expect(row().plugMaterial).toBe('cherry');
  });
});
