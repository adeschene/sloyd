import { createBoard, sectionCaps } from './document';
import type { Board, Section } from './document';
import { sectionSnapPointsFor } from './capSnaps';
import { snapPointsFor } from './snapPoints';

const pinRow = (id: string, acrossFrom: 'min' | 'max') => ({
  id, face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 0.375, along: 'length' as const,
  alongFrom: 'min' as const, station: 2, count: 21, pitch: 32 / 25.4, acrossFrom, inset: 1.5,
});
/**
 * Cap snap points' own cost (cap snaps spec §8, fu 349). With a section on, both tools rebuild their candidates on every Section
 * slider frame, so the cap points' pass rides on top of `sectionCaps` (its own guard: viewport/sectionPerf.test.ts). Timed
 * here: `sectionSnapPointsFor` minus `snapPointsFor`, the cap WARM (cached), so only the crossings, the outline corner tests and
 * the bore centres are measured. MINIMUM of 9 after 3 warm-ups (load only inflates a run; inv 50: lowered only, never raised).
 *
 * Measured minima on this machine (ms), 2026-12-12: the top plane across 42 shelf-pin bores (46 points: 4 corners, 42 centres,
 * each centre's ring tested against ~2000 outline segments) 2.0 (bound 10); the front plane along a row (the bores cut
 * along their axes: no centre, 4 corners) 0.03 (bound 5).
 */
const side: Board = createBoard({ id: 'side', length: 30, width: 11.25, thickness: 0.75, holes: [pinRow('r1', 'min'), pinRow('r2', 'max')] });

function capPass(s: Section): number {
  sectionCaps(side, s);                       // warm: the cap is cached; only the cap points' own pass is timed
  snapPointsFor(side);
  const a = performance.now();
  sectionSnapPointsFor(side, s);
  const t = performance.now() - a;
  const b = performance.now();
  snapPointsFor(side);
  return t - (performance.now() - b);
}

describe('cap snap points stay inside a frame', () => {
  it('across 42 bores (top plane at the pins\' depth): minimum of 9 is at most 10 ms', () => {
    const s: Section = { axis: 'top', at: 0.6, flip: false };
    for (let i = 0; i < 3; i += 1) capPass(s);
    expect(sectionSnapPointsFor(side, s).length - snapPointsFor(side).length).toBe(46);
    expect(Math.min(...Array.from({ length: 9 }, () => capPass(s)))).toBeLessThanOrEqual(10);
  });
  it('along a row (front plane at the inset): minimum of 9 is at most 5 ms', () => {
    const s: Section = { axis: 'front', at: 1.5, flip: false };
    for (let i = 0; i < 3; i += 1) capPass(s);
    expect(Math.min(...Array.from({ length: 9 }, () => capPass(s)))).toBeLessThanOrEqual(5);
  });
});
