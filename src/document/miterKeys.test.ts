import { describe, expect, it } from 'vitest';
import { MITER_KEY_FIELDS, copyMiterKey, hasMiterKeys, miterKeyValues, miterKeysOf, sameMiterKey, withMiterKeys } from './miterKeys';
import type { Board, MiterKey } from './types';

const k = (over: Partial<MiterKey> = {}): MiterKey => ({ id: 'k1', end: 'min', line: 'thickness', from: 'min', at: 1, kerf: 0.125, depth: 0.5, ...over });

describe('MITER_KEY_FIELDS (keyed miters spec §3, inv 40)', () => {
  it('lists every field but id, and sameMiterKey changes on a kerf differing only in one of them', () => {
    expect(Object.keys(MITER_KEY_FIELDS).sort()).toEqual(['at', 'depth', 'end', 'from', 'kerf', 'line', 'material'].sort());
    const diffs: Partial<MiterKey>[] = [{ end: 'max' }, { line: 'width' }, { from: 'max' }, { at: 2 }, { kerf: 0.25 }, { depth: 0.25 }, { material: 'oak' }];
    for (const d of diffs) {
      expect(sameMiterKey(k(), k(d)), JSON.stringify(d)).toBe(false);
      expect(miterKeyValues(k()) === miterKeyValues(k(d))).toBe(false);
    }
  });
  it('ignores the id, and tells -0 from 0', () => {
    expect(sameMiterKey(k(), k({ id: 'other' }))).toBe(true);
    expect(sameMiterKey(k({ at: 0 }), k({ at: -0 }))).toBe(false);
  });
  it('copies into a new object', () => {
    const a = k({ material: 'oak' });
    const c = copyMiterKey(a);
    expect(c).toEqual(a);
    expect(c).not.toBe(a);
  });
});

describe('withMiterKeys, miterKeysOf, hasMiterKeys', () => {
  const board = { id: 'b' } as Board;
  it('an empty list removes the key (never [] or undefined)', () => {
    const had = withMiterKeys(board, [k()]);
    expect('miterKeys' in withMiterKeys(had, [])).toBe(false);
    expect('miterKeys' in withMiterKeys(board, [])).toBe(false);
    expect(hasMiterKeys(board)).toBe(false);
    expect(miterKeysOf(board)).toEqual([]);
    expect(hasMiterKeys(had)).toBe(true);
  });
  it('sorts by end (min first), then at, stably', () => {
    const out = withMiterKeys(board, [k({ id: 'a', end: 'max', at: 0 }), k({ id: 'b', at: 3 }), k({ id: 'c', at: 1 }), k({ id: 'd', at: 1 })]);
    expect(out.miterKeys!.map((x) => x.id)).toEqual(['c', 'd', 'b', 'a']);
  });
});
