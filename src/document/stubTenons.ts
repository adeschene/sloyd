import type { Board, Cut, RectTenon } from './types';
import { builtRectTenons, hasHaunch, isTail, rectTenonCorners } from './rectTenons';
import { reachedRegion } from './cuts';
import { fromWorld, toWorld } from './snapPoints';
import { DIMENSION_ORDER } from './geometry';

/**
 * STUB TENONS (fu 1226 (b), fu 1224 (f); spec `2026-12-22-sloyd-stub-frames-design.md`): a tongue held by a panel groove alone, with no mortise. THE recogniser, never
 * stored; the Plans' key and Frame and panel's own last check read it. The groove is a cut, so it is air to every check already: nothing here decides an overlap or
 * what holds a part.
 */

/** How far a tongue's cheeks may stand off the groove's walls, and its shoulders off the face. */
const SNUG = 1 / 64;

interface StubTenon { tenonPart: number; tenon: string; groovePart: number; cut: string }

/** Whether plain tenon `t` of world part `a` is held by cut `c` of world part `b`: a plain cut, the whole tongue in it, its cheeks on two of its walls, the shoulders on the face
 *  it is cut in and standing past both of those walls. */
function heldIn(a: Board, t: RectTenon, b: Board, c: Cut): boolean {
  if (c.undercut !== undefined) return false;
  const pts = rectTenonCorners(a, t).map(([length, width, thickness]) => fromWorld(b, toWorld(a, { length, width, thickness })));
  if (pts.length < 12) return false;
  const [shoulder, tip, stock] = [pts.slice(0, 4), pts.slice(4, 8), pts.slice(8, 12)];
  const r = reachedRegion(b, c);
  const mouth = c.from === 'min' ? r[c.face][0] : r[c.face][1];
  const deep = (p: (typeof pts)[number]) => (c.from === 'min' ? p[c.face] - mouth : mouth - p[c.face]);
  if (![...shoulder, ...stock].every((p) => Math.abs(deep(p)) <= SNUG)) return false;
  const depth = r[c.face][1] - r[c.face][0];
  if (!tip.every((p) => deep(p) > SNUG && deep(p) <= depth + SNUG)) return false;
  const span = (ps: typeof pts, d: (typeof DIMENSION_ORDER)[number]) => [Math.min(...ps.map((p) => p[d])), Math.max(...ps.map((p) => p[d]))] as const;
  const wall = DIMENSION_ORDER.find((d) => d !== c.face && d !== c.across)!;
  const tongue = span(tip, wall);
  const body = span(stock, wall);
  const run = span(tip, c.across);
  return Math.abs(tongue[0] - r[wall][0]) <= SNUG && Math.abs(tongue[1] - r[wall][1]) <= SNUG
    && body[0] < r[wall][0] - SNUG && body[1] > r[wall][1] + SNUG
    && run[0] >= r[c.across][0] - SNUG && run[1] <= r[c.across][1] + SNUG;
}

/** Every stub tenon among world parts `boards`: fault-free, plain (no tail, no haunch), each in the first groove that holds it. */
export function stubTenonsOf(boards: readonly Board[]): StubTenon[] {
  return boards.flatMap((a, i) => builtRectTenons(a).filter((t) => !isTail(t) && !hasHaunch(t)).flatMap((t) => {
    for (const [j, b] of boards.entries()) {
      const c = j === i ? undefined : b.cuts.find((x) => heldIn(a, t, b, x));
      if (c) return [{ tenonPart: i, tenon: t.id, groovePart: j, cut: c.id }];
    }
    return [];
  }));
}
