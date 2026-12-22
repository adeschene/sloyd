import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, DocumentError, createDocument, migrateDocument } from './document';
import type { Board } from './types';

/** Schema 43 (butt biscuits spec §3, §3.1, §4): a part's `biscuitSlots`, FACE biscuit slots. No step: absent means none. */
describe('schema 43: Board.biscuitSlots (butt biscuits spec §3)', () => {
  const base = { id: 'b1', name: 'Side', length: 20, width: 6, thickness: 0.75, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [] };
  // Keys in Global Constraints' order.
  const end = { id: 'e', face: 'length', from: 'min', along: 'width', alongFrom: 'min', station: 1, long: 2.125, acrossFrom: 'min', inset: 0.296875, short: 0.15625, depth: 0.5, biscuit: '20' };
  const edge = { id: 'g', face: 'width', from: 'max', along: 'length', alongFrom: 'max', station: 4, long: 1.875, acrossFrom: 'max', inset: 0.296875, short: 0.15625, depth: 0.46875, biscuit: '10' };
  const broad = { id: 't', face: 'thickness', from: 'max', along: 'width', alongFrom: 'min', station: 0.5, long: 1.75, acrossFrom: 'min', inset: 9, short: 0.15625, depth: 0.3125, biscuit: '0' };
  const KEYS = ['id', 'face', 'from', 'along', 'alongFrom', 'station', 'long', 'acrossFrom', 'inset', 'short', 'depth', 'biscuit'];
  const at = (version: number, boardExtra: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) =>
    migrateDocument({ ...createDocument('T'), version, ...extra, boards: [{ ...base, ...boardExtra }] });
  const slotsOf = (doc: { boards: unknown[] }) => (doc.boards[0] as Board).biscuitSlots;

  it('a 43 file still loads (CURRENT_VERSION is pinned in document.v44.test.ts)', () => expect(at(43).version).toBe(CURRENT_VERSION));

  it.each([['an end', end], ['an edge', edge], ['a broad face', broad]])('a well-formed slot on %s round-trips byte for byte, keys in order', (_n, s) => {
    const out = slotsOf(at(43, { biscuitSlots: [s] }))!;
    expect(out).toEqual([s]);
    expect(Object.keys(out[0]!)).toEqual(KEYS);
    expect(JSON.stringify(out[0])).toBe(JSON.stringify(s));
  });

  it.each<[string, Record<string, unknown>]>([
    ['along === face', { ...end, along: 'length' }],
    ['face: depth', { ...end, face: 'depth' }],
    ['along unknown', { ...end, along: 'height' }],
    ['from: mid', { ...end, from: 'mid' }],
    ['alongFrom: mid', { ...end, alongFrom: 'mid' }],
    ['acrossFrom missing', { ...end, acrossFrom: undefined }],
    ['biscuit: 5', { ...end, biscuit: '5' }],
    ['biscuit: 20 (a number)', { ...end, biscuit: 20 }],
    ['biscuit missing', { ...end, biscuit: undefined }],
    ['station: NaN', { ...end, station: NaN }],
    ['station: -1', { ...end, station: -1 }],
    ['inset: -0.1', { ...end, inset: -0.1 }],
    ['long: 0', { ...end, long: 0 }],
    ['short: 0', { ...end, short: 0 }],
    ['depth missing', { ...end, depth: undefined }],
    ['depth: Infinity', { ...end, depth: Infinity }],
    ['an extra through', { ...end, through: true }],
    ['an extra material', { ...end, material: 'walnut' }],
    ['not an object', 'slot' as unknown as Record<string, unknown>],
  ])('DROPS a malformed entry: %s (and keeps its well-formed neighbour)', (_n, bad) => {
    const d = at(43, { biscuitSlots: [bad, { ...edge, id: 'good' }] });
    expect(d.boards).toHaveLength(1);
    expect(slotsOf(d)!.map((s) => s.id)).toEqual(['good']);
    expect(at(43, { biscuitSlots: [bad] }).boards[0] as object).not.toHaveProperty('biscuitSlots');
  });

  it('KEEPS a well-formed slot whose long is shorter than its biscuit (faulted later); station 0 and inset 0 load', () => {
    expect(slotsOf(at(43, { biscuitSlots: [{ ...end, long: 0.5 }] }))).toEqual([{ ...end, long: 0.5 }]);
    expect(slotsOf(at(43, { biscuitSlots: [{ ...end, station: 0, inset: 0 }] }))).toEqual([{ ...end, station: 0, inset: 0 }]);
  });

  it('stores the canonical order (face, from, along, alongFrom, station)', () => {
    expect(slotsOf(at(43, { biscuitSlots: [broad, edge, end] }))!.map((s) => s.id)).toEqual(['e', 'g', 't']);
  });

  it('an empty list or a non-array writes no key (never [], never undefined)', () => {
    for (const v of [[], 'x', null, {}]) expect(at(43, { biscuitSlots: v }).boards[0] as object, JSON.stringify(v)).not.toHaveProperty('biscuitSlots');
  });

  describe('ids (inv 33): ONE scope per part across miterSlots and biscuitSlots', () => {
    const miter = { id: 'e', end: 'min', stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.25 };

    it('two face slots with one id: the FIRST keeps it, the later is re-minted', () => {
      const out = slotsOf(at(43, { biscuitSlots: [end, { ...broad, id: 'e' }] }))!;
      expect(out[0]).toEqual(end);
      expect(out[1]!.id).not.toBe('e');
      expect(out[1]).toEqual({ ...broad, id: out[1]!.id });
    });

    it('a miter slot sharing an id with a face slot: the miter slot (first) keeps it, the face slot is re-minted', () => {
      const d = at(43, { miterSlots: [miter], biscuitSlots: [end] });
      const b = d.boards[0] as Board;
      expect(b.miterSlots).toEqual([miter]);
      expect(b.biscuitSlots![0]!.id).not.toBe('e');
      expect(b.biscuitSlots![0]).toEqual({ ...end, id: b.biscuitSlots![0]!.id });
    });

    it('a `/` in an id is re-minted', () => {
      expect(slotsOf(at(43, { biscuitSlots: [{ ...end, id: 'a/b' }] }))![0]!.id).not.toBe('a/b');
    });

    it('a Shape keeps its own scope (slots on a shape load and repair as on a part)', () => {
      const shape = { id: 's1', length: 20, width: 6, thickness: 0.75, material: 'oak', grain: 'length', posture: 'flat', cuts: [], angleCuts: [], holes: [], biscuitSlots: [end, { ...edge, id: 'e' }] };
      const d = migrateDocument({ ...createDocument('T'), version: 43, shapes: [shape], boards: ['u', 'v'].map((id, k) => ({ id, name: id, position: [k * 30, 0, 0], rotation: 0, shape: 's1' })) });
      const out = d.shapes[0]!.biscuitSlots!;
      expect(out[0]).toEqual(end);
      expect(out[1]!.id).not.toBe('e');
      expect(d.boards.map((b) => 'biscuitSlots' in b)).toEqual([false, false]);
    });
  });

  it('a schema-42 file loads to its recorded bytes, with no biscuitSlots key', () => {
    const miter = { id: 's1', end: 'min', stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: 0.25, short: 0.15, depth: 0.4, biscuit: '10' };
    const d = at(42, { miterSlots: [miter] });
    expect(JSON.stringify(d.boards[0])).toBe(PINNED_V42_BOARD);
    expect(d.version).toBe(CURRENT_VERSION);
    expect(JSON.stringify(d)).not.toContain('biscuitSlots');
  });

  it('refuses a document at 46', () => {
    expect(() => at(90)).toThrow(DocumentError);
  });

  // Review Focus 5: a project saved at 43 with face slots; nothing in a reader writes it. Load → serialise is byte for byte,
  // and serialise → load → serialise again is the same bytes (no key-order or sort drift).
  it('load then serialise is byte for byte on a face-slotted project, and idempotent', () => {
    const saved = JSON.stringify(at(43, { biscuitSlots: [end, edge, broad] }));
    const again = JSON.stringify(migrateDocument(JSON.parse(saved)));
    expect(again).toBe(saved);
    expect(saved).toContain(JSON.stringify([end, edge, broad]));
  });
});

// Recorded on the schema-42 build (e955dd19's loader) before the bump.
const PINNED_V42_BOARD = '{"id":"b1","name":"Side","position":[0,0,0],"rotation":0,"length":20,"width":6,"thickness":0.75,"posture":"flat","grain":"length","material":"oak","cuts":[],"angleCuts":[],"holes":[],"curves":[],"profiles":[],"bands":[],"cornerRule":"long","hardware":[],"miterSlots":[{"id":"s1","end":"min","stationFrom":"min","station":0.5,"long":2,"insetFrom":"min","inset":0.25,"short":0.15,"depth":0.4,"biscuit":"10"}]}';
