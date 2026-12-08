import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from '../../document/document';
import type { Board, SloydDocument } from '../../document/document';
import { changedKept } from './fingerClaim';

/** fu 493 browser check: the kept-part guard compares stored features by VALUE; the field order a planner or the loader
 *  wrote them in is not a change. List order still is. */
const doc = (b: Board): SloydDocument => ({ ...createDocument('K'), boards: [b] });
const part = (mortises: unknown) => ({ ...createBoard({ id: 'p', name: 'Rail', length: 10, width: 3, thickness: 1 }), mortises } as Board);

describe('changedKept: field order within a stored feature is not a change', () => {
  const m1 = { id: 'm1', face: 'width', along: 'length', from: 'min', station: 2, side: 'min', inset: 0.25, length: 1, width: 0.25, depth: 0.5 };
  const m1reordered = { depth: 0.5, width: 0.25, length: 1, inset: 0.25, side: 'min', station: 2, from: 'min', along: 'length', face: 'width', id: 'm1' };
  const m2 = { ...m1, id: 'm2', station: 6 };
  it('the same mortise with its fields in another order: unchanged', () => {
    expect(changedKept(doc(part([m1])), doc(part([m1])), doc(part([m1reordered])), ['Rail'])).toBeNull();
  });
  it('a different value: changed', () => {
    expect(changedKept(doc(part([m1])), doc(part([m1])), doc(part([{ ...m1reordered, depth: 0.625 }])), ['Rail'])).toBe('Rail');
  });
  it('the same mortises in another LIST order: changed (stored order is compared on purpose)', () => {
    expect(changedKept(doc(part([m1, m2])), doc(part([m1, m2])), doc(part([m2, m1])), ['Rail'])).toBe('Rail');
  });
});
