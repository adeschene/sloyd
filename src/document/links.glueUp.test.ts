import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { LINK_FIELDS, sameShared, sharedOf, sharedPatch } from './links';
import type { Board } from './types';

/** fu 556 (stored glue-up spec §1): `glueUp` is SHARED, an object, so compared by value and copied fresh; absent stays absent. */
const top = (over: Partial<Board> = {}): Board => ({ ...createBoard({ id: 'a', name: 'Top', material: 'pine', length: 40, width: 22, thickness: 0.75 }), ...over });

describe('glueUp in links.ts (fu 556)', () => {
  it('is SHARED', () => expect(LINK_FIELDS.glueUp).toBe('shared'));
  it('sameShared compares by value', () => {
    expect(sameShared(top({ glueUp: { strips: 3 } }), top({ glueUp: { strips: 3 } }))).toBe(true);
    expect(sameShared(top({ glueUp: { strips: 3 } }), top({ glueUp: { strips: 4 } }))).toBe(false);
    expect(sameShared(top({ glueUp: { strips: 3 } }), top())).toBe(false);
    expect(sameShared(top(), top())).toBe(true);
  });
  it('sharedOf copies to a fresh object, and omits the key when absent', () => {
    const g = { strips: 3 };
    const s = sharedOf(top({ glueUp: g }));
    expect(s.glueUp).toEqual({ strips: 3 });
    expect(s.glueUp).not.toBe(g);
    expect('glueUp' in sharedOf(top())).toBe(false);
  });
  it('sharedPatch keeps a removal and copies a value', () => {
    const r = sharedPatch({ glueUp: undefined });
    expect('glueUp' in r && r.glueUp === undefined).toBe(true);
    expect('glueUp' in sharedPatch({ length: 3 })).toBe(false);
    const g = { strips: 5 };
    const p = sharedPatch({ glueUp: g });
    expect(p.glueUp).toEqual({ strips: 5 });
    expect(p.glueUp).not.toBe(g);
  });
});
