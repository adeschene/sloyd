import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createDocument, migrateDocument } from './document';
import type { Board } from './types';

/** Schema 41 (keyed miters spec §3, §8): a part's `miterKeys`. No step; a malformed entry DROPS, a faulted well-formed one is KEPT. */
describe('schema 41: Board.miterKeys (keyed miters spec §3, §8)', () => {
  const base = { id: 'b1', name: 'Front', length: 20, width: 6, thickness: 0.75, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [] };
  const key = { id: 'k1', end: 'min', line: 'thickness', from: 'min', at: 0.25, kerf: 0.125, depth: 0.5 };
  const at = (version: number, miterKeys?: unknown, extra: Record<string, unknown> = {}, boardExtra: Record<string, unknown> = {}) =>
    migrateDocument({ ...createDocument('T'), version, ...extra, boards: [{ ...base, ...boardExtra, ...(miterKeys === undefined ? {} : { miterKeys }) }] });
  const keysOf = (doc: { boards: unknown[] }, i = 0) => (doc.boards[i] as Board).miterKeys;

  it('this build writes 41', () => expect(CURRENT_VERSION).toBe(41));

  it('round-trips a kerf, with and without material', () => {
    expect(keysOf(at(41, [key]))).toEqual([key]);
    expect(Object.keys(keysOf(at(41, [key]))![0]!)).toEqual(['id', 'end', 'line', 'from', 'at', 'kerf', 'depth']);
    expect(keysOf(at(41, [{ ...key, material: 'walnut' }]))).toEqual([{ ...key, material: 'walnut' }]);
  });

  it('drops each malformed entry and keeps the part', () => {
    const bad: unknown[] = [
      'text', null, 7, { ...key, end: 'top' }, { ...key, line: 'length' }, { ...key, from: 'mid' },
      { ...key, kerf: 0 }, { ...key, depth: -1 }, { ...key, at: NaN }, { ...key, at: -0.1 },
      { ...key, kerf: Infinity }, { ...key, depth: undefined }, { ...key, at: '1' },
    ];
    for (const b of bad) {
      const d = at(41, [b, { ...key, id: 'good' }]);
      expect(d.boards).toHaveLength(1);
      expect(keysOf(d)!.map((x) => x.id), JSON.stringify(b)).toEqual(['good']);
    }
    expect('miterKeys' in at(41, ['x'])).toBe(false);
    expect('miterKeys' in (at(41, ['x']).boards[0] as object)).toBe(false);
    expect('miterKeys' in (at(41, []).boards[0] as object)).toBe(false);
  });

  it('keeps at 0 and a kerf whose depth exceeds the face (faulted, kept)', () => {
    expect(keysOf(at(41, [{ ...key, at: 0 }]))).toEqual([{ ...key, at: 0 }]);
    expect(keysOf(at(41, [{ ...key, depth: 1000 }]))).toEqual([{ ...key, depth: 1000 }]);
  });

  it('an unknown material drops only that field', () => {
    expect(keysOf(at(41, [{ ...key, material: 'no-such-wood' }]))).toEqual([key]);
  });

  it('re-mints a duplicate id for the LATER kerf only; the same id on two boards is kept', () => {
    const d = at(41, [key, { ...key, at: 2 }]);
    const ids = keysOf(d)!.map((x) => x.id);
    expect(ids[0]).toBe('k1');
    expect(ids[1]).not.toBe('k1');
    expect(new Set(ids).size).toBe(2);
    const two = migrateDocument({ ...createDocument('T'), version: 41, boards: [{ ...base, miterKeys: [key] }, { ...base, id: 'b2', name: 'Back', miterKeys: [key] }] });
    expect(keysOf(two, 0)![0]!.id).toBe('k1');
    expect(keysOf(two, 1)![0]!.id).toBe('k1');
  });

  it('kerf ids have their own scope: an id equal to a slot id on the same board is kept (inv 33, slots and mortises are own scopes)', () => {
    const slot = { id: 'k1', end: 'min', stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.25 };
    const d = at(41, [key], {}, { miterSlots: [slot] });
    expect(keysOf(d)![0]!.id).toBe('k1');
    expect((d.boards[0] as Board).miterSlots![0]!.id).toBe('k1');
  });

  it('stores in canonical order', () => {
    const d = at(41, [{ ...key, id: 'a', end: 'max' }, { ...key, id: 'b', at: 3 }, { ...key, id: 'c', at: 1 }]);
    expect(keysOf(d)!.map((x) => x.id)).toEqual(['c', 'b', 'a']);
  });

  it('a schema-40 document loads to the same JSON as before, with no miterKeys key', () => {
    const slot = { id: 's1', end: 'min', stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.25 };
    const d = at(40, undefined, {}, { miterSlots: [slot] });
    expect(JSON.stringify(d.boards[0])).toBe(PINNED_V40_BOARD);
    expect(d.version).toBe(41);
  });

  it('refuses a document at 42', () => {
    expect(() => at(42, [key])).toThrow(/newer version/);
  });
});

/** Captured from the schema-40 build (HEAD before this round), hard-coded. */
const PINNED_V40_BOARD =
  '{"id":"b1","name":"Front","position":[0,0,0],"rotation":0,"length":20,"width":6,"thickness":0.75,"posture":"flat","grain":"length","material":"oak","cuts":[],"angleCuts":[],"holes":[],"curves":[],"profiles":[],"bands":[],"cornerRule":"long","hardware":[],"miterSlots":[{"id":"s1","end":"min","stationFrom":"min","station":0.5,"long":2,"insetFrom":"min","inset":0.25,"short":0.125,"depth":0.25}]}';
