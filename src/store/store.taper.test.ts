import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from '../document/document';
import type { Board, HoleRow, RoundTenon } from '../document/types';
import { TAPER_NOT_PLAIN, useStore } from './store';

/** The bound's words, verbatim (the store keeps them private). */
const TAPER_BOUND = 'A taper must be between 0° and 20°.';

// fu 449, tapered sockets spec §3, §8: the store refuses a taper on a headed, pointed or open row, and out of bound.
const ROW: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 1, depth: 1, along: 'length', alongFrom: 'min', station: 9,
  count: 1, pitch: 0, acrossFrom: 'max', inset: 3,
};
const part = (holes: HoleRow[], tenons?: RoundTenon[]) =>
  createBoard({ id: 'P', name: 'Seat', material: 'maple', length: 18, width: 12, thickness: 1.5, posture: 'flat', position: [0, 0, 0], holes, ...(tenons ? { tenons } : {}) });

describe('the store and a taper (spec §8)', () => {
  const s = () => useStore.getState();
  const setup = (rows: HoleRow[], tenons?: RoundTenon[]) => s().replaceDocument({ ...createDocument('Taper'), boards: [part(rows, tenons)] });
  const row = () => (s().doc.boards[0] as Board).holes[0]!;
  const bare = (r: HoleRow | Record<string, unknown>) => { const { id: _id, ...x } = r as Record<string, unknown>; return x as never; };

  it('the words', () => {
    expect(TAPER_NOT_PLAIN).toBe('Only a plain hole can be tapered: no head, point or open edge, and not half of a cam pair.');
  });
  it('a taper is added and edited; 0 or undefined leaves no key', () => {
    setup([]);
    expect(s().addHoleRows('P', [bare({ ...ROW, taper: 6 })])).toBeNull();
    expect(row().taper).toBe(6);
    expect(s().updateHoleRow('P', row().id, bare({ ...ROW, taper: 0 }))).toBeNull();
    expect('taper' in row()).toBe(false);
    expect(s().updateHoleRow('P', row().id, bare({ ...ROW, taper: 12.8 }))).toBeNull();
    expect(row().taper).toBe(12.8);
    expect(s().updateHoleRow('P', row().id, bare({ ...ROW, taper: undefined }))).toBeNull();
    expect('taper' in row()).toBe(false);
  });
  it.each([-1, 21, NaN])('out of bound (%s) is refused, nothing changes', (v) => {
    setup([ROW]);
    const before = s().doc;
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, taper: v }))).toBe(TAPER_BOUND);
    expect(s().addHoleRows('P', [bare({ ...ROW, taper: v })])).toBe(TAPER_BOUND);
    expect(s().doc).toBe(before);
  });
  it.each([
    ['a head', { depth: 'through', head: 'counterbore', headDiameter: 2, headDepth: 0.25 }],
    ['a point', { point: true }],
    ['an open edge', { open: true }],
  ])('refused with %s, added, tapered after, or added to a tapered row', (_n, extra) => {
    setup([]);
    expect(s().addHoleRows('P', [bare({ ...ROW, ...extra, taper: 6 })])).toBe(TAPER_NOT_PLAIN);
    setup([{ ...ROW, taper: 6 }]);
    const before = s().doc;
    expect(s().updateHoleRow('P', 'r1', bare({ ...ROW, taper: 6, ...extra }))).toBe(TAPER_NOT_PLAIN);
    expect(s().doc).toBe(before);
  });
  it('a tenon taper is stored, cleared by 0, refused out of bound', () => {
    setup([], [{ id: 't1', end: 'max', diameter: 1, length: 1.5 }]);
    const t = () => (s().doc.boards[0] as Board).tenons![0]!;
    expect(s().updateTenon('P', 't1', { end: 'max', diameter: 1, length: 1.5, taper: 6 })).toBeNull();
    expect(t().taper).toBe(6);
    expect(s().updateTenon('P', 't1', { end: 'max', diameter: 1, length: 1.5, taper: 30 })).toBe(TAPER_BOUND);
    expect(t().taper).toBe(6);
    expect(s().updateTenon('P', 't1', { end: 'max', diameter: 1, length: 1.5, taper: 0 })).toBeNull();
    expect('taper' in t()).toBe(false);
  });
});

describe('boreLegSockets\' taper (fu 449)', () => {
  it('25 is refused with the bound\'s words, nothing written; 0 bores straight', async () => {
    const { stoolDocument } = await import('../document/stoolFixture');
    const { worldParts } = await import('../document/tree');
    useStore.getState().replaceDocument(stoolDocument());
    const seat = () => worldParts(useStore.getState().doc).find((b) => b.name === 'Seat')!;
    expect(useStore.getState().boreLegSockets(seat().id, 1, false, 25)).toBe(TAPER_BOUND);
    expect(seat().holes).toEqual([]);
    expect(useStore.getState().boreLegSockets(seat().id, 1, false, 0)).toBeNull();
    expect(seat().holes).toHaveLength(4);
    expect(seat().holes.every((r) => !('taper' in r))).toBe(true);
  });
});
