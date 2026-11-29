import { describe, expect, it } from 'vitest';
import { add, cross, dot, len, scale, sub } from './vec';

// The cleanup round moved 20-odd private copies onto these. Every "byte for byte as before" invariant then rests on them
// computing exactly what the copies did: the same operation order, and `-0` kept, never normalised (hulls.ts' `unit`/`at`
// normalise on purpose and are not these). Each case below fails if that changes.
describe('vec.ts keeps the private copies\' exact arithmetic (cleanup round, fu 889)', () => {
  it('keeps -0 from every helper that can make one', () => {
    expect(Object.is(sub([-0, 0, 0], [0, 0, 0])[0], -0)).toBe(true);
    expect(Object.is(add([-0, 0, 0], [-0, 0, 0])[0], -0)).toBe(true);
    expect(Object.is(scale([-1, 0, 0], 0)[0], -0)).toBe(true);
    expect(Object.is(cross([1, 0, 0], [0, 0, -1])[0], -0)).toBe(true);
  });
  it('sums dot left to right (x0 y0 first): order changes the bits', () => {
    expect(dot([1, 1e16, -1e16], [1, 1, 1])).toBe(0); // (1 + 1e16) - 1e16; right to left would give 1
  });
  it('len is Math.hypot, not a square root of squares (which overflows)', () => {
    expect(len([1e200, 1e200, 0])).toBe(Math.hypot(1e200, 1e200, 0));
    expect(Number.isFinite(len([1e200, 1e200, 0]))).toBe(true);
  });
  it('cross is the right-handed product', () => {
    expect(cross([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
  });
});
