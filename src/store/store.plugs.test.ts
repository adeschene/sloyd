import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from '../document/document';
import type { Board, HoleRow } from '../document/types';
import { useStore } from './store';

/** The refusal, verbatim (plugs spec §5, approved 2026-12-15). */
const PLUG_NOT_COUNTERBORE = 'Only a counterbore takes a plug.';

// fu 573, plugs spec §2: a plug only on a counterbore; changing or removing the head clears it (the user's ruling).
const s = () => useStore.getState();
const side = (holes: HoleRow[] = []) => createBoard({ id: 'P', name: 'Side', length: 30, width: 12, thickness: 0.75, posture: 'flat', position: [0, 0, 0], holes });
const ROW: HoleRow = { id: 'r1', face: 'thickness', from: 'max', diameter: 3 / 16, depth: 'through', along: 'length', alongFrom: 'min', station: 6, count: 1, pitch: 0, acrossFrom: 'min', inset: 4, head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8 };
const PLUGGED: HoleRow = { ...ROW, plug: true };
const bare = (r: HoleRow | Record<string, unknown>) => { const { id: _id, ...x } = r as Record<string, unknown>; return x as never; };
const setup = (rows: HoleRow[] = []) => s().replaceDocument({ ...createDocument('Plugs'), boards: [side(rows)] });
const row = () => (s().doc.boards[0] as Board).holes[0]!;
const CS = { head: 'countersink', headDepth: undefined, headAngle: 82 };

describe('the store and a plug (spec §2)', () => {
  it('addHoleRows takes a plugged counterbore', () => {
    setup();
    expect(s().addHoleRows('P', [bare(PLUGGED)])).toBeNull();
    expect(row().plug).toBe(true);
  });
  it('addHoleRows refuses a plug on a countersink or a headless row, before any change', () => {
    for (const r of [{ ...PLUGGED, ...CS }, { ...PLUGGED, head: undefined, headDiameter: undefined, headDepth: undefined }]) {
      setup();
      const doc = s().doc;
      expect(s().addHoleRows('P', [bare(r)])).toBe(PLUG_NOT_COUNTERBORE);
      expect(s().doc).toBe(doc);
    }
  });
  it('updateHoleRow plugs and unplugs a counterbore (one undo step each)', () => {
    setup([ROW]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, plug: true }))).toBeNull();
    expect(row().plug).toBe(true);
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, plug: undefined }))).toBeNull();
    expect('plug' in row()).toBe(false);
    s().undo();
    expect(row().plug).toBe(true);
  });
  it('switching a plugged counterbore to a countersink, or removing its head, clears the plug', () => {
    setup([PLUGGED]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...PLUGGED, ...CS }))).toBeNull();
    expect(row().head).toBe('countersink');
    expect('plug' in row()).toBe(false);
    setup([PLUGGED]);
    expect(s().updateHoleRow('P', 'r1', bare({ ...PLUGGED, head: undefined, headDiameter: undefined, headDepth: undefined }))).toBeNull();
    expect('head' in row() || 'plug' in row()).toBe(false);
  });
  it('plugging a countersink (no plug before) is refused, nothing changed', () => {
    const cs = { ...ROW, ...CS } as HoleRow;
    setup([cs]);
    const doc = s().doc;
    expect(s().updateHoleRow('P', 'r1', bare({ ...cs, plug: true }))).toBe(PLUG_NOT_COUNTERBORE);
    expect(s().doc).toBe(doc);
  });
  it('a plug other than true is refused, even on a plugged counterbore', () => {
    setup([PLUGGED]);
    const doc = s().doc;
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, plug: 1 }))).toBe(PLUG_NOT_COUNTERBORE);
    expect(s().doc).toBe(doc);
  });
});
