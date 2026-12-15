import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from '../document/document';
import { plugsOf } from '../document/plugs';
import { flatDocument } from '../document/document';
import type { Board, HoleRow } from '../document/types';
import { useStore } from './store';

/** The refusal, verbatim (plug wood spec §3, approved 2026-12-15). */
const PLUG_WOOD_NOT_SOLID = 'A plug is cut from solid wood.';

// fu 1084, plug wood spec §3: the store's `plugged` decides the wood: a solid catalog wood only, and it goes with the plug.
const s = () => useStore.getState();
const side = (holes: HoleRow[] = []) => createBoard({ id: 'P', name: 'Side', material: 'maple', length: 30, width: 12, thickness: 0.75, posture: 'flat', position: [0, 0, 0], holes });
const ROW: HoleRow = { id: 'r1', face: 'thickness', from: 'max', diameter: 3 / 16, depth: 'through', along: 'length', alongFrom: 'min', station: 6, count: 1, pitch: 0, acrossFrom: 'min', inset: 4, head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8, plug: true };
const PICKED: HoleRow = { ...ROW, plugMaterial: 'walnut' };
const bare = (r: HoleRow | Record<string, unknown>) => { const { id: _id, ...x } = r as Record<string, unknown>; return x as never; };
const setup = (rows: HoleRow[] = []) => s().replaceDocument({ ...createDocument('Plug wood'), boards: [side(rows)] });
const row = () => (s().doc.boards[0] as Board).holes[0]!;
const CS = { head: 'countersink', headDepth: undefined, headAngle: 82 };

describe('the store and a plug wood (spec §3)', () => {
  it('addHoleRows and updateHoleRow store a solid pick (one undo step)', () => {
    setup();
    expect(s().addHoleRows('P', [bare(PICKED)])).toBeNull();
    expect(row().plugMaterial).toBe('walnut');
    setup([ROW]);
    expect(s().updateHoleRow('P', 'r1', bare(PICKED))).toBeNull();
    expect(row().plugMaterial).toBe('walnut');
    s().undo();
    expect('plugMaterial' in row()).toBe(false);
  });
  it.each(['plywood', 'mdf', 'ebony'])('a sheet or unknown id (%s) is refused, nothing changed', (id) => {
    setup([ROW]);
    const doc = s().doc;
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, plugMaterial: id }))).toBe(PLUG_WOOD_NOT_SOLID);
    expect(s().doc).toBe(doc);
    setup();
    const empty = s().doc;
    expect(s().addHoleRows('P', [bare({ ...ROW, plugMaterial: id })])).toBe(PLUG_WOOD_NOT_SOLID);
    expect(s().doc).toBe(empty);
  });
  it('Same as the part (an explicit undefined) removes the key', () => {
    setup([PICKED]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...PICKED, plugMaterial: undefined }))).toBeNull();
    expect('plugMaterial' in row()).toBe(false);
    expect(row().plug).toBe(true);
  });
  it('unticking Plugged clears the wood with the plug', () => {
    setup([PICKED]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...PICKED, plug: undefined }))).toBeNull();
    expect('plug' in row() || 'plugMaterial' in row()).toBe(false);
  });
  it('switching Head to Countersink, or removing the head, clears the wood with the plug', () => {
    setup([PICKED]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...PICKED, ...CS }))).toBeNull();
    expect('plug' in row() || 'plugMaterial' in row()).toBe(false);
    setup([PICKED]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...PICKED, head: undefined, headDiameter: undefined, headDepth: undefined }))).toBeNull();
    expect('plug' in row() || 'plugMaterial' in row()).toBe(false);
  });
  it('an unrelated edit (Count) keeps the pick and is not refused', () => {
    setup([PICKED]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...PICKED, count: 2, pitch: 2 }))).toBeNull();
    expect(row().count).toBe(2);
    expect(row().plugMaterial).toBe('walnut');
  });
  it('a stored pick the catalog no longer holds does not block an unrelated edit (only a NEW or changed pick is judged)', () => {
    setup([{ ...ROW, plugMaterial: 'm-s-gone' }]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, plugMaterial: 'm-s-gone', count: 2, pitch: 2 }))).toBeNull();
    expect(row().count).toBe(2);
  });
  it('a pick equal to the part\'s wood is stored, and stays when the part\'s material changes', () => {
    setup([ROW]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, plugMaterial: 'maple' }))).toBeNull();
    expect(row().plugMaterial).toBe('maple');
    s().updateBoard('P', { material: 'cherry' });
    expect((s().doc.boards[0] as Board).material).toBe('cherry');
    expect(row().plugMaterial).toBe('maple');
    expect(plugsOf(flatDocument(s().doc))[0]!.material).toBe('maple');
  });
});

describe('plugsOf takes the pick (spec §5)', () => {
  it('a picked row\'s plugs are its wood, an unpicked row\'s the part\'s', () => {
    setup([PICKED, { ...ROW, id: 'r2', station: 20, count: 2, pitch: 2 }]);
    expect(plugsOf(flatDocument(s().doc)).map((p) => p.material)).toEqual(['walnut', 'maple', 'maple']);
  });
});
