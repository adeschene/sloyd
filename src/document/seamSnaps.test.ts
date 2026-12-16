import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { newBandType } from './banding';
import { sectionSnapPointsFor } from './capSnaps';
import { snapPointsFor, toWorld } from './snapPoints';
import type { Board, HoleRow, ProfileSide } from './types';

// fu 1075 (seam snaps spec §2): a stored glue-up's seams offer snap points through `sectionSnapPointsFor`. Hand-derived.
// Flat at turn 0 at the origin: world x = length, y = thickness, z = width.
const top = (over: Partial<Board> = {}, strips = 4): Board =>
  ({ ...createBoard({ id: 't', name: 'Top', material: 'pine', length: 40, width: 22, thickness: 0.75, ...over }), glueUp: { strips } });
type W = [number, number, number];
const key = (p: readonly number[]) => p.map((v) => v.toFixed(6)).join(',');
/** The points `sectionSnapPointsFor` adds over `snapPointsFor`, as `kind@x,y,z` sorted. */
const added = (b: Board, bandTypes: Parameters<typeof snapPointsFor>[1] = [], section: Parameters<typeof sectionSnapPointsFor>[1] = null) => {
  const base = new Set(snapPointsFor(b, bandTypes).map((p) => key(p.at)));
  return sectionSnapPointsFor(b, section, bandTypes).filter((p) => !base.has(key(p.at))).map((p) => `${p.kind}@${key(p.at)}`).sort();
};
const want = (pts: [string, W][]) => pts.map(([k, w]) => `${k}@${key(w)}`).sort();
/** A seam plane's 8 points on the plain 40 × 3/4 section, at world z = w. */
const plane = (w: number): [string, W][] => [
  ['corner', [0, 0, w]], ['corner', [0, 0.75, w]], ['corner', [40, 0, w]], ['corner', [40, 0.75, w]],
  ['edge-mid', [20, 0, w]], ['edge-mid', [20, 0.75, w]], ['edge-mid', [0, 0.375, w]], ['edge-mid', [40, 0.375, w]],
];

describe('seam snaps (fu 1075)', () => {
  it('a plain top, 4 strips: the two off-centre seams add 8 points each; the middle one adds none (all lattice)', () => {
    expect(added(top())).toEqual(want([...plane(5.5), ...plane(16.5)]));
  });

  it('every point is owned by the part', () => {
    const b = top();
    const extra = sectionSnapPointsFor(b, null, []).slice(snapPointsFor(b, []).length);
    expect(extra).toHaveLength(16);
    expect(extra.every((p) => p.owner.type === 'board' && p.owner.id === 't')).toBe(true);
  });

  it('no glue-up, or a glue-up that does not apply (end grain): nothing added', () => {
    expect(added(createBoard({ id: 'p', length: 40, width: 22, thickness: 0.75 }))).toEqual([]);
    expect(added(top({ grain: 'thickness' }))).toEqual([]);
  });

  it('a turned part: the same local points through toWorld', () => {
    const b = top({ rotation: 90, position: [3, 1, -2] });
    const local = (l: number, t: number, w: number) => toWorld(b, { length: l, width: w, thickness: t });
    const pts = (w: number): [string, W][] => [
      ['corner', local(0, 0, w)], ['corner', local(0, 0.75, w)], ['corner', local(40, 0, w)], ['corner', local(40, 0.75, w)],
      ['edge-mid', local(20, 0, w)], ['edge-mid', local(20, 0.75, w)], ['edge-mid', local(0, 0.375, w)], ['edge-mid', local(40, 0.375, w)],
    ];
    expect(added(b)).toEqual(want([...pts(5.5), ...pts(16.5)]));
  });

  it('end bands: the seam stops on each band\'s glue line (open-end corners), and no end-face line', () => {
    const band = { ...newBandType('solid', []), id: 's', thickness: 0.25 };
    const sides: ProfileSide[] = [{ across: 'length', from: 'min' }, { across: 'length', from: 'max' }];
    const b = top({ bands: sides.map((side) => ({ side, type: 's' })) });
    // Core along the grain 0.25..39.75; across, no band: seams at 5.5, 11, 16.5 as plain.
    const pts = (w: number): [string, W][] => [
      ['corner', [0.25, 0, w]], ['corner', [0.25, 0.75, w]], ['corner', [39.75, 0, w]], ['corner', [39.75, 0.75, w]],
      ['edge-mid', [20, 0, w]], ['edge-mid', [20, 0.75, w]],
    ];
    // The middle seam's open ends are not lattice points; its face midpoints are (face centres).
    expect(added(b, [band])).toEqual(want([...pts(5.5), ...pts(16.5),
      ['corner', [0.25, 0, 11]], ['corner', [0.25, 0.75, 11]], ['corner', [39.75, 0, 11]], ['corner', [39.75, 0.75, 11]]]));
  });

  it('a through hole on a seam adds nothing at its rim: the corners stay, the face runs broken by it lose their midpoint', () => {
    const hole: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 1, depth: 'through', along: 'length', alongFrom: 'min',
      station: 20, count: 1, pitch: 0, acrossFrom: 'min', inset: 5.5 };
    const b = top({ holes: [hole] });
    const all = added(b);
    // The 16.5 seam is untouched; the 5.5 seam keeps its 4 corners and the end faces' midpoints, not the broken face runs'.
    expect(all).toEqual(want([...plane(16.5),
      ['corner', [0, 0, 5.5]], ['corner', [0, 0.75, 5.5]], ['corner', [40, 0, 5.5]], ['corner', [40, 0.75, 5.5]],
      ['edge-mid', [0, 0.375, 5.5]], ['edge-mid', [40, 0.375, 5.5]]]));
  });

  it('a mortise on a seam: its mouth and floor corners (its drawn edges) and its walls\' and floor\'s middles', () => {
    // On the top, centred at length 20, width 5.5: 2 long (length 19..21), 1 wide, 1/2 deep (floor at thickness 0.25).
    const b: Board = { ...top(), mortises: [{ id: 'm', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 20,
      acrossFrom: 'min', inset: 5.5, long: 2, short: 1, depth: 0.5 }] };
    expect(added(b)).toEqual(want([...plane(16.5),
      ['corner', [0, 0, 5.5]], ['corner', [0, 0.75, 5.5]], ['corner', [40, 0, 5.5]], ['corner', [40, 0.75, 5.5]],
      ['edge-mid', [20, 0, 5.5]], ['edge-mid', [0, 0.375, 5.5]], ['edge-mid', [40, 0.375, 5.5]],
      ['corner', [19, 0.75, 5.5]], ['corner', [21, 0.75, 5.5]], ['corner', [19, 0.25, 5.5]], ['corner', [21, 0.25, 5.5]],
      ['edge-mid', [9.5, 0.75, 5.5]], ['edge-mid', [30.5, 0.75, 5.5]], ['edge-mid', [19, 0.5, 5.5]], ['edge-mid', [21, 0.5, 5.5]],
      ['edge-mid', [20, 0.25, 5.5]]]));
    // Exact on the DRAWN floor (0.25), not the slice's vertex a void's 1e-7 off it.
    const floor = sectionSnapPointsFor(b, null, []).filter((p) => Math.abs(p.at[1] - 0.25) < 1e-6 && Math.abs(p.at[2] - 5.5) < 1e-9);
    expect(floor).toHaveLength(3);
    expect(floor.every((p) => p.at[1] === 0.25)).toBe(true);
  });

  it('a section on keeps the seam points (inv 24: a section change never clears them)', () => {
    const b = top();
    const on = added(b, [], { axis: 'front', at: 9, flip: false });
    for (const p of want([...plane(5.5), ...plane(16.5)])) expect(on).toContain(p);
  });

  it('a seam point is never a duplicate of another offered point', () => {
    const keys = sectionSnapPointsFor(top({}, 2), null, []).map((p) => key(p.at));
    expect(new Set(keys).size).toBe(keys.length);
    expect(added(top({}, 2))).toEqual([]);   // its one seam is the middle: every point already offered
  });
});
