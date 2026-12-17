import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, migrateDocument } from '../document/document';
import { ROUND_PIN_NOT_SEATED } from '../document/tenonText';
import type { Board, HoleRow, RoundTenon, SloydDocument } from '../document/types';

// fu 1099 (d), round pins spec R7: `setRoundPin`, one edit and one undo entry.
const ROW: HoleRow = {
  id: 's', face: 'length', from: 'max', diameter: 1, depth: 1.5, along: 'width', alongFrom: 'min', station: 1,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 1,
};
const T: RoundTenon = { id: 't', end: 'min', diameter: 1, length: 1.25 };
const pair = (x = 18.75): SloydDocument => migrateDocument({
  ...createDocument('Pair'),
  boards: [
    createBoard({ id: 'post', name: 'Post', length: 20, width: 2, thickness: 2, position: [0, 0, 0], holes: [ROW] }),
    createBoard({ id: 'rung', name: 'Rung', length: 10, width: 2, thickness: 2, position: [x, 0, 0], tenons: [T] }),
  ],
});
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const SPEC = { diameter: 0.25, at: 0.5, draw: 0, across: 'width', from: 'min' } as const;

describe('setRoundPin (spec R7)', () => {
  beforeEach(() => setup(pair()));

  it('writes both halves in ONE undo entry; undo restores', () => {
    const before = s().doc;
    expect(s().setRoundPin('rung', 't', SPEC)).toBeNull();
    expect(s().past).toHaveLength(1);
    expect((s().doc.boards.find((b) => b.id === 'post') as { holes: HoleRow[] }).holes[0]!.pinDiameter).toBe(0.25);
    expect((s().doc.boards.find((b) => b.id === 'rung') as { tenons: RoundTenon[] }).tenons[0]!.pinDiameter).toBe(0.25);
    s().undo();
    expect(s().doc).toBe(before);
  });

  it('a no-op pushes nothing; a refusal writes nothing', () => {
    s().setRoundPin('rung', 't', SPEC);
    expect(s().setRoundPin('rung', 't', SPEC)).toBeNull();
    expect(s().past).toHaveLength(1);
    setup(pair(30));
    expect(s().setRoundPin('rung', 't', SPEC)).toBe(ROUND_PIN_NOT_SEATED);
    expect(s().past).toHaveLength(0);
  });
});

describe('the peg wood goes with the socket pin (fu 1108, final review)', () => {
  beforeEach(() => setup(pair()));
  it('an edit that removes the pin group drops pegMaterial (no stray wood kept, no split cut-list row)', () => {
    expect(s().setRoundPin('rung', 't', { ...SPEC, pegMaterial: 'walnut' })).toBeNull();
    const row = (s().doc.boards.find((b) => b.id === 'post') as Board).holes[0]!;
    expect(row.pegMaterial).toBe('walnut');
    const { id: _id, pinDiameter: _d, pinAt: _a, pinAcross: _c, pinFrom: _f, ...rest } = row;
    expect(s().updateHoleRows('post', [{ rowId: row.id, next: rest }])).toBeNull();
    expect('pegMaterial' in (s().doc.boards.find((b) => b.id === 'post') as Board).holes[0]!).toBe(false);
  });
  it('a pinned row keeps it through an unrelated edit', () => {
    s().setRoundPin('rung', 't', { ...SPEC, pegMaterial: 'walnut' });
    const row = (s().doc.boards.find((b) => b.id === 'post') as Board).holes[0]!;
    const { id: _id, ...rest } = row;
    s().updateHoleRows('post', [{ rowId: row.id, next: { ...rest, depth: 1.625 } }]);
    expect((s().doc.boards.find((b) => b.id === 'post') as Board).holes[0]!.pegMaterial).toBe('walnut');
  });
});
