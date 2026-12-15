import { describe, expect, it } from 'vitest';
import { createBoard } from '../document/document';
import type { RoundTenon } from '../document/types';
import { boardUVSignature } from './grainTiling';

// fu 449: a tapered tenon is bodies, not view curves, so the mesh memo must key on it (inv 15).
const leg = (t: RoundTenon) => createBoard({ id: 'L', length: 20, width: 2, thickness: 2, tenons: [t] });
const T: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 3, taper: 6 };

describe('boardUVSignature: a tapered tenon (fu 449)', () => {
  it('two parts differing only in the taper key differently; so do tapered and straight', () => {
    const { taper: _t, ...straight } = T;
    const sigs = [leg(T), leg({ ...T, taper: 8 }), leg(straight)].map(boardUVSignature);
    expect(new Set(sigs).size).toBe(3);
  });
});
