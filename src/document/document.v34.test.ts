import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createDocument, migrateDocument } from './document';
import type { Board } from './types';
import { dovetailFaults } from './dovetails';

/** Schema 34 (lipped fronts spec §8): `lip` on a dovetail. No step; a malformed `lip` DROPS the entry, the part kept. */
describe('schema 34: Dovetail.lip (lipped fronts spec §8)', () => {
  const side = { id: 'b1', name: 'Front', length: 20, width: 6, thickness: 0.75, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [] };
  const tails = { id: 'd1', dim: 'length', end: 'max', role: 'tails', count: 4, slope: 8, pin: 0.25, depth: 0.25 };
  const pins = { id: 'd2', dim: 'length', end: 'min', role: 'pins', count: 4, slope: 8, pin: 0.25, depth: 0.25, outside: 'min' };
  const at = (version: number, dovetails?: unknown) =>
    migrateDocument({ ...createDocument('T'), version, boards: [{ ...side, ...(dovetails === undefined ? {} : { dovetails }) }] });
  const dovetailsOf = (doc: { boards: unknown[] }) => (doc.boards[0] as Board).dovetails;

  it('this build reads schema 34 (writes 34 or later)', () => expect(CURRENT_VERSION).toBeGreaterThanOrEqual(34));

  it('a v33 document with through and half-blind dovetails loads as its v33 self: no lip key anywhere', () => {
    for (const set of [[tails, pins], [{ ...tails, lap: 0.25 }, { ...pins, lap: 0.25 }]]) {
      const doc = at(33, set);
      expect(doc).toEqual({ ...at(34, set), version: CURRENT_VERSION });
      expect(JSON.stringify(doc)).not.toContain('lip');
      expect(dovetailsOf(doc)).toHaveLength(2);
    }
  });

  it('a v34 lipped pair (lap 0.25, lip 0.25) is kept on both parts', () => {
    const pl = { ...pins, lap: 0.25, lip: 0.25 };
    const tl = { ...tails, lap: 0.25, lip: 0.25 };
    expect(dovetailsOf(at(34, [tl, pl]))).toEqual([pl, tl]);
    expect(dovetailsOf(at(34, [pl]))).toEqual([pl]);
  });

  it('drops the entry and keeps the part for lip 0, -1, NaN, a string, Infinity, null', () => {
    for (const lip of [0, -1, NaN, '0.25', Infinity, null]) {
      const doc = at(34, [{ ...pins, lap: 0.25, lip }]);
      expect(doc.boards, String(lip)).toHaveLength(1);
      expect('dovetails' in doc.boards[0]!, String(lip)).toBe(false);
    }
    expect(dovetailsOf(at(34, [{ ...pins, lap: 0.25, lip: 0 }, tails]))).toEqual([tails]);
  });

  it('drops a lip with no lap', () => {
    const doc = at(34, [{ ...pins, lip: 0.25 }, { ...tails, lip: 0.25 }]);
    expect(doc.boards).toHaveLength(1);
    expect('dovetails' in doc.boards[0]!).toBe(false);
  });

  it('keeps a well-formed faulted lipped entry (depth + lip past the part); dovetailFaults lists depth', () => {
    const entry = { ...pins, lap: 0.25, lip: 19.9 };
    const kept = dovetailsOf(at(34, [entry]))!;
    expect(kept).toEqual([entry]);
    const part = at(34, [entry]).boards[0] as Board;
    expect(dovetailFaults(part, kept[0]!)).toContain('depth');
  });

  it('a document newer than this build is refused', () => {
    expect(() => at(CURRENT_VERSION + 1, [pins])).toThrow(/newer version/);
  });

  // Chunk 2 (lips on the edges, spec §3.3, §3.5): `lipEdges` inside the same schema.
  it('a v34 lipped pins entry with lipEdges both (and min, max) loads kept, its partner too', () => {
    const tl = { ...tails, lap: 0.25, lip: 0.25 };
    for (const lipEdges of ['both', 'min', 'max']) {
      const pl = { ...pins, lap: 0.25, lip: 0.25, lipEdges };
      expect(dovetailsOf(at(34, [tl, pl])), lipEdges).toEqual([pl, tl]);
    }
  });

  it('drops the entry (the part kept) for lipEdges top, on a tails entry, or without a lip', () => {
    const tl = { ...tails, lap: 0.25, lip: 0.25 };
    const pl = { ...pins, lap: 0.25, lip: 0.25 };
    expect(dovetailsOf(at(34, [tl, { ...pl, lipEdges: 'top' }]))).toEqual([tl]);
    for (const lipEdges of ['', null, 0, 'MIN']) expect(dovetailsOf(at(34, [tl, { ...pl, lipEdges }])), String(lipEdges)).toEqual([tl]);
    expect(dovetailsOf(at(34, [{ ...tl, lipEdges: 'both' }, pl]))).toEqual([pl]);
    expect(dovetailsOf(at(34, [tl, { ...pins, lap: 0.25, lipEdges: 'both' }]))).toEqual([tl]);
    // A lipEdges whose lip is itself dropped goes with it.
    expect(dovetailsOf(at(34, [tl, { ...pins, lap: 0.25, lip: 0, lipEdges: 'both' }]))).toEqual([tl]);
    const doc = at(34, [{ ...pl, lipEdges: 'top' }]);
    expect(doc.boards).toHaveLength(1);
    expect('dovetails' in doc.boards[0]!).toBe(false);
  });

  it('writes no lipEdges key on an entry without one', () => {
    const doc = at(34, [{ ...tails, lap: 0.25, lip: 0.25 }, { ...pins, lap: 0.25, lip: 0.25 }]);
    expect(JSON.stringify(doc)).not.toContain('lipEdges');
  });
});
