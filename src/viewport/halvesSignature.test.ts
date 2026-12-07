import { describe, expect, it } from 'vitest';
import { halvesSignature } from './halvesSignature';
import type { V3 } from '../document/angleCuts';

const piece = (verts: V3[]) => ({ verts });
const half = (material: string, ...pieces: V3[][]) => ({ material, pieces: pieces.map(piece) });
const A: V3[] = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
const B: V3[] = [[2, 0, 0], [3, 0, 0], [2, 1, 0], [2, 0, 1]];

describe('halvesSignature (fu 814): the key of BoardMesh\'s half meshes', () => {
  it('none and an empty list are the empty string', () => {
    expect(halvesSignature(undefined)).toBe('');
    expect(halvesSignature([])).toBe('');
  });
  it('equal content in NEW objects is the same signature (a drag frame keeping the joint rebuilds nothing)', () => {
    const one = [half('walnut', A, B)];
    const two = [half('walnut', A.map((v) => [...v] as V3), B.map((v) => [...v] as V3))];
    expect(two).not.toBe(one);
    expect(halvesSignature(two)).toBe(halvesSignature(one));
  });
  it('differs on a vertex (exact: 1e-12 apart), a material, a piece\'s order, a half split differently and an added half', () => {
    const base = halvesSignature([half('walnut', A, B)]);
    const nudged = A.map((v, i) => (i === 1 ? [1 + 1e-12, 0, 0] : v) as V3);
    for (const other of [
      [half('walnut', nudged, B)],
      [half('maple', A, B)],
      [half('walnut', B, A)],
      [half('walnut', A), half('walnut', B)],
      [half('walnut', A, B), half('walnut', A)],
    ]) expect(halvesSignature(other)).not.toBe(base);
  });
});
