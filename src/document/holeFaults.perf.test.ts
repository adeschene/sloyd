import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { holeFaults } from './holeFaults';
import type { HoleRow } from './types';

// fu 1080 (cone-envelope spec §4): a point's envelope is five pieces, and meets-hole tests every pair of a part's holes.
// Two 48-hole pointed shelf-pin rows (a 30" side) are judged on every edit; each hole's envelope is built once per call and
// a broad-phase box skips pairs that cannot meet. Measured 2026-12-14: 12.7 ms (93 ms without the box, 42 ms before
// fu 1080 with the single-cylinder envelope). The minimum of 9 runs is load-robust (holesPerf.test.ts' reasoning).
const row = (id: string, inset: number, point?: true | 'brad'): HoleRow => ({ id, face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 1, count: 48, pitch: 0.5, acrossFrom: 'min', inset, ...(point ? { point } : {}) });
const time = (point?: true | 'brad') => {
  const ms: number[] = [];
  for (let i = 0; i < 9; i += 1) {
    const b = createBoard({ id: 's', length: 30, width: 11.25, thickness: 0.75, holes: [row('a', 1.5, point), row('b', 9.75, point)] });
    const t = performance.now();
    for (const r of b.holes) expect(holeFaults(b, r)).toEqual([]);
    ms.push(performance.now() - t);
  }
  return Math.min(...ms);
};

describe('holeFaults on two 48-hole pointed rows', () => {
  it('twist and brad points: at most 35 ms (the minimum of 9)', () => {
    expect(time(true)).toBeLessThan(35);
    expect(time('brad')).toBeLessThan(35);
  });
});
