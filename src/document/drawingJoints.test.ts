import { describe, expect, it } from 'vitest';
import { FRONT, ISO, SIDE, TOP, drawView, type Seg2 } from './drawing';
import { boxJointedDrawer, dovetailedDrawer } from './jointCalloutFixtures';
import { worldParts } from './tree';
import { dovetailsOf } from './dovetailModel';
import { fingerSets } from './boxJoints';
import { toWorld } from './snapPoints';
import { defaultShelfPinRow } from './holes';
import type { Board } from './types';

// Joint callouts spec §5: each joint's own segments carry its own tag, in the one hidden-line pass.
const all = (d: ReturnType<typeof drawView>) => [...d.visible, ...d.hidden];
const VIEWS = [FRONT, SIDE, TOP, ISO];

describe('drawView: dovetails are tagged as themselves (joint callouts spec §5)', () => {
  it.each([
    ['through', {}],
    ['half-blind', { joint: 'half-blind' as const, lap: 0.25 }],
  ])('a %s dovetailed drawer: every dovetail view-curve edge carries its dovetail\'s tag, none a curve tag', (_n, opts) => {
    const parts = worldParts(dovetailedDrawer(opts));
    const segs = VIEWS.flatMap((v) => all(drawView(parts, v)));
    for (const s of segs) expect(s.feature ?? '', `${s.part} ${s.a} → ${s.b}`).not.toMatch(/:curve:dovetail\//);
    for (const id of ['f', 'b', 'l', 'r']) {
      const ds = dovetailsOf(parts.find((b) => b.id === id)!);
      expect(ds.length, id).toBeGreaterThan(0);
      for (const d of ds) expect(segs.some((s) => s.feature === `${id}:dovetail:${d.id}`), `${id}:dovetail:${d.id}`).toBe(true);
    }
  });
});

describe('drawView: box joints are tagged by their finger zone (joint callouts spec §5)', () => {
  /** The zone of a set at a LENGTH end of `b`, projected into FRONT: its x and y range. */
  const zoneRange = (b: Board, end: 'min' | 'max', depth: number) => {
    const lo = end === 'max' ? b.length - depth : 0;
    const hi = end === 'max' ? b.length : depth;
    const corners = [lo, hi].flatMap((u) => [0, b.width].flatMap((w) => [0, b.thickness].map((t) =>
      toWorld(b, { length: u, width: w, thickness: t }))));
    const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
    return { x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)] };
  };
  const inside = (r: { x: number[]; y: number[] }, p: readonly number[]) =>
    p[0]! >= r.x[0]! - 1e-9 && p[0]! <= r.x[1]! + 1e-9 && p[1]! >= r.y[0]! - 1e-9 && p[1]! <= r.y[1]! + 1e-9;

  it('front: the Front\'s in-zone edges carry its set\'s tag; a long edge crossing the zone carries none', () => {
    const parts = worldParts(boxJointedDrawer());
    const f = parts.find((b) => b.id === 'f')!;
    const sets = fingerSets(f);
    expect(sets.map((st) => st.dim)).toEqual(['length', 'length']);
    const segs = all(drawView(parts, FRONT)).filter((s) => s.part === 'f');
    const ranges = sets.map((st) => zoneRange(f, st.end, st.depth));
    sets.forEach((st, i) => {
      const tagged = segs.filter((s) => s.feature === `f:box:${st.dim}-${st.end}`);
      expect(tagged.length, `${st.dim}-${st.end}`).toBeGreaterThan(0);
      for (const s of tagged) expect(inside(ranges[i]!, s.a) && inside(ranges[i]!, s.b), `${s.a} → ${s.b}`).toBe(true);
    });
    const crossing = segs.filter((s: Seg2) => ranges.every((r) => !inside(r, s.a) || !inside(r, s.b)));
    expect(crossing.length).toBeGreaterThan(0);
    expect(crossing.some((s) => !('feature' in s))).toBe(true);
  });

  it('a hole row on a box-jointed side keeps its hole tags', () => {
    const doc = boxJointedDrawer(6);
    const withRow = { ...doc, boards: doc.boards.map((b) => (b.id !== 'l' ? b : { ...b, holes: [{ id: 'r1', ...defaultShelfPinRow(b as Board)! }] })) };
    const holed = all(drawView(worldParts(withRow), SIDE)).filter((s) => s.part === 'l' && s.feature?.includes(':hole:'));
    expect(holed.length).toBeGreaterThan(0);
    for (const s of holed) expect(s.feature).toBe('l:hole:r1');
  });
});
