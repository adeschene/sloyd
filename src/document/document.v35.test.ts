import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createDocument, migrateDocument } from './document';
import type { Board } from './types';
import { dovetailFaults } from './dovetails';

/** Schema 35 (uneven corners spec §6): `plainMin`/`plainMax` on a dovetail. No step; a malformed one DROPS the entry, the part kept. */
describe('schema 35: Dovetail.plainMin, plainMax (uneven corners spec §6)', () => {
  const side = { id: 'b1', name: 'Front', length: 20, width: 6, thickness: 0.75, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [] };
  const tails = { id: 'd1', dim: 'length', end: 'max', role: 'tails', count: 4, slope: 8, pin: 0.25, depth: 0.25 };
  const pins = { id: 'd2', dim: 'length', end: 'min', role: 'pins', count: 4, slope: 8, pin: 0.25, depth: 0.25, outside: 'min' };
  const at = (version: number, dovetails?: unknown) =>
    migrateDocument({ ...createDocument('T'), version, boards: [{ ...side, ...(dovetails === undefined ? {} : { dovetails }) }] });
  const dovetailsOf = (doc: { boards: unknown[] }) => (doc.boards[0] as Board).dovetails;

  it('this build writes 45', () => expect(CURRENT_VERSION).toBe(81));

  it('a v34 document with through, half-blind and lipped dovetails loads as its v34 self: no plain key anywhere', () => {
    const lipped = [{ ...tails, lap: 0.25, lip: 0.25 }, { ...pins, lap: 0.25, lip: 0.25, lipEdges: 'both' }];
    for (const set of [[tails, pins], [{ ...tails, lap: 0.25 }, { ...pins, lap: 0.25 }], lipped]) {
      const doc = at(34, set);
      expect(doc).toEqual({ ...at(35, set), version: CURRENT_VERSION });
      expect(JSON.stringify(doc)).not.toContain('plain');
      expect(dovetailsOf(doc)).toHaveLength(2);
    }
  });

  it('a v35 entry with plainMax 1 is kept; plainMin and both too, with no key written for an absent one', () => {
    expect(dovetailsOf(at(35, [{ ...tails, plainMax: 1 }]))).toEqual([{ ...tails, plainMax: 1 }]);
    expect(JSON.stringify(at(35, [{ ...tails, plainMax: 1 }]))).not.toContain('plainMin');
    expect(dovetailsOf(at(35, [{ ...tails, plainMin: 0.5 }]))).toEqual([{ ...tails, plainMin: 0.5 }]);
    expect(dovetailsOf(at(35, [{ ...tails, plainMin: 0.5, plainMax: 1 }]))).toEqual([{ ...tails, plainMin: 0.5, plainMax: 1 }]);
  });

  it('drops the entry and keeps the part for a margin of 0, -1, NaN, a string, 1e-12, Infinity, null (either key)', () => {
    for (const key of ['plainMin', 'plainMax']) {
      for (const v of [0, -1, NaN, '1', 1e-12, 1e-9, Infinity, null]) {
        const doc = at(35, [{ ...tails, [key]: v }]);
        expect(doc.boards, `${key} ${String(v)}`).toHaveLength(1);
        expect('dovetails' in doc.boards[0]!, `${key} ${String(v)}`).toBe(false);
      }
    }
    expect(dovetailsOf(at(35, [{ ...tails, plainMax: 0 }, pins]))).toEqual([pins]);
    expect(dovetailsOf(at(35, [{ ...tails, plainMin: 1, plainMax: 0 }, pins]))).toEqual([pins]);
  });

  it('keeps a well-formed faulted entry (margins beside a J-lipped entry); dovetailFaults lists plain', () => {
    const lipPins = { ...pins, lap: 0.25, lip: 0.25, lipEdges: 'both' };
    const marg = { ...tails, plainMax: 1 };
    const kept = dovetailsOf(at(35, [lipPins, marg]))!;
    expect(kept).toHaveLength(2);
    const part = at(35, [lipPins, marg]).boards[0] as Board;
    const e = part.dovetails!.find((d) => d.plainMax !== undefined)!;
    expect(e.plainMax).toBe(1);
    expect(dovetailFaults(part, e)).toContain('plain');
  });

  it('a version 39 document is refused', () => {
    expect(() => at(82, [pins])).toThrow(/newer version/);
  });
});
