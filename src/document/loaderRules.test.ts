import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument } from './document';
import type { Board, SloydDocument } from './types';

/**
 * Code review L8, settled in R4 by the rules already written down (review D13): a malformed entry is DROPPED, a faulted but
 * well-formed one is KEPT, and a referenced id is never re-minted (inv 33: a reference is resolved by DROPPING the duplicate
 * or the dangling entry, so nothing is rewritten).
 */
const load = (doc: object): SloydDocument => migrateDocument(JSON.parse(JSON.stringify(doc)));
const withPart = (b: object, extra: object = {}): SloydDocument =>
  load({ ...createDocument('L8'), boards: [{ ...createBoard({ id: 'a' }), ...b }], ...extra });
const part = (d: SloydDocument): Board => d.boards[0] as Board;

describe('a band type or hardware type id holding "/" is kept: its uses reference it (L8)', () => {
  const W0 = { across: 'width', from: 'min' } as const;
  const tape = (id: string, name: string) => ({ id, name, kind: 'tape', thickness: 0.02, lengthAllowance: 1, tapeWidth: 0.875, pricePerFoot: null });
  it('a band type whose id holds "/" keeps it, and so its bands keep their type', () => {
    const d = withPart({ bands: [{ side: W0, type: 'tape/oak' }] }, { bandTypes: [tape('tape/oak', 'Oak tape')] });
    expect(d.bandTypes.map((t) => t.id)).toContain('tape/oak');
    expect(part(d).bands).toEqual([{ side: W0, type: 'tape/oak' }]);
  });
  it('a hardware type whose id holds "/" keeps it, and so its uses keep their type', () => {
    const d = withPart({ hardware: [{ type: 'h/screw', count: 4 }] }, { hardwareTypes: [{ id: 'h/screw', name: 'Screw', packSize: 100, pricePerPack: null }] });
    expect(d.hardwareTypes.map((t) => t.id)).toEqual(['h/screw']);
    expect(part(d).hardware).toEqual([{ type: 'h/screw', count: 4 }]);
  });
  it('a duplicate type id is still re-minted (the banding and hardware specs §2.3), so uses keep meaning the FIRST', () => {
    const d = withPart({ hardware: [{ type: 'h/1', count: 4 }] }, { hardwareTypes: [
      { id: 'h/1', name: 'Screw', packSize: 100, pricePerPack: null },
      { id: 'h/1', name: 'Hinge', packSize: 2, pricePerPack: 3 },
    ] });
    expect(d.hardwareTypes[0]).toEqual({ id: 'h/1', name: 'Screw', packSize: 100, pricePerPack: null });
    expect(d.hardwareTypes[1]!.id).not.toBe('h/1');
    expect(part(d).hardware).toEqual([{ type: 'h/1', count: 4 }]);
  });
  it('a type with NO id still gets one (nothing can reference it)', () => {
    const d = load({ ...createDocument('L8'), hardwareTypes: [{ name: 'Screw', packSize: 100, pricePerPack: null }] });
    expect(d.hardwareTypes).toHaveLength(1);
    expect(typeof d.hardwareTypes[0]!.id).toBe('string');
  });
});

describe('a malformed profile run drops the profile, never refuses the project (L8)', () => {
  const ro = { id: 'p', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face' };
  it.each([[[1]], [[]], [[{ loop: true }]]])('run %j', (run) => {
    const d = withPart({ profiles: [{ ...ro, run }] });
    expect(part(d).profiles).toEqual([]);
  });
  it('an unknown run key in an OBJECT still refuses (a newer build\'s form)', () => {
    expect(() => withPart({ profiles: [{ ...ro, run: { spiral: true } }] })).toThrow(/newer version/);
  });
  it('a well-formed loop still loads', () => {
    expect(part(withPart({ profiles: [{ ...ro, run: { loop: true } }] })).profiles).toHaveLength(1);
  });
});

/**
 * Code review R4 (C), the user's ruling 2026-11-22: a cut a shrink has left past the part's end is KEPT on load exactly as stored,
 * as every other feature is (a fault a later edit causes is kept; fu 178: growing the part back restores the joint). The loader
 * used to clamp it, so a reload deleted or narrowed what the session still had.
 */
describe('a rectangular cut a shrink left out of range is kept as stored (R4)', () => {
  const cut = (o: object) => ({ id: 'c', face: 'thickness', from: 'max', across: 'width', offset: 4, width: 1, depth: 0.25, stopMin: 0, stopMax: 0, ...o });
  const cutsOf = (o: object, b: object = {}) => part(withPart({ length: 10, ...b, cuts: [cut(o)] })).cuts;
  it.each<[string, object, object]>([
    ['wholly past the end', { offset: 25 }, {}],
    ['straddling the end', { offset: 9.5, width: 1 }, {}],
    ['deeper than the part is thick', { depth: 1 }, { thickness: 0.75 }],
    ['stops that now cross', { stopMin: 3, stopMax: 3 }, { width: 5 }],
    ['a stop longer than the part is wide', { stopMin: 6 }, { width: 5 }],
  ])('%s', (_label, o, b) => {
    expect(cutsOf(o, b)).toEqual([cut(o)]);
  });
  it('still drops a malformed cut', () => {
    expect(cutsOf({ width: 0 })).toEqual([]);
    expect(cutsOf({ depth: -1 })).toEqual([]);
    expect(cutsOf({ offset: 'x' })).toEqual([]);
    expect(cutsOf({ across: 'thickness' })).toEqual([]);
  });
  it('still drops a cut that removes ALL the stock (a board coming back whole is unmistakable)', () => {
    expect(cutsOf({ offset: 0, width: 10, depth: 0.75 }, { thickness: 0.75 })).toEqual([]);
    expect(cutsOf({ offset: -1, width: 12, depth: 2 }, { thickness: 0.75 })).toEqual([]);
  });
});
