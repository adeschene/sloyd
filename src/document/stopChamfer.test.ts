import { describe, expect, it } from 'vitest';
import { CHAMFER_EDGES, chamferCut, createBoard } from './document';
import { defaultArch } from './curves';
import { stoppedChamferOf, stoppedSeed } from './profiles';
import { woodVolume } from './weight';
import { sectionCaps } from './section';
import type { AngleCut, Board, ProfileCut, ProfileEnd } from './types';

// fu 894 (stop-chamfer spec S1–S4): an Angles chamfer row as a stopped chamfer profile.
const base = (extra: Partial<Board> = {}): Board => ({ ...createBoard({ id: 'p', name: 'Top', length: 30, width: 12, thickness: 1 }), ...extra });
const angle = (b: Board, e: (typeof CHAMFER_EDGES)[number], legFace: number, legAlong: number): AngleCut =>
  ({ ...chamferCut({ ...e, legFace, legAlong }, b), id: 'a1' });
/** The same profile End to end (chamfer-full never changes a build, so it builds exactly as the plane would). */
const endToEndOf = (p: Omit<ProfileCut, 'id'>): ProfileCut => {
  const side = (p.run as { start: ProfileEnd }).start.side;
  return { ...p, id: 'q1', run: { start: { side, through: 'min' }, end: { side: { ...side }, through: 'max' } } };
};
const BROAD = CHAMFER_EDGES.filter((e) => e.along === 'thickness');
const VERTICAL = CHAMFER_EDGES.filter((e) => e.along !== 'thickness');

describe('stoppedChamferOf (fu 894)', () => {
  it('the 12 edges split 8 broad-face edges and 4 vertical arrises', () => {
    expect(BROAD).toHaveLength(8);
    expect(VERTICAL).toHaveLength(4);
  });

  for (const e of BROAD) {
    const name = `${e.face} ${e.from} · thickness ${e.alongFrom}`;
    it(`${name}: the End to end profile is exactly the Angles chamfer's wood, unequal legs both ways`, () => {
      for (const [legFace, legAlong] of [[0.25, 0.5], [0.5, 0.25]] as const) {
        const b = base();
        const cut = angle(b, e, legFace, legAlong);
        const p = stoppedChamferOf({ ...b, angleCuts: [cut] }, cut)!;
        expect(p).not.toBeNull();
        const asAngle = woodVolume({ ...b, angleCuts: [cut] });
        const asProfile = woodVolume({ ...b, profiles: [endToEndOf(p)] });
        expect(woodVolume(b) - asAngle).toBeGreaterThan(0.1);
        expect(asProfile).toBeCloseTo(asAngle, 9);
        // The SAME wood, not just as much: both together remove no more than either (a swapped leg or a flipped face or side
        // is a triangle of equal area elsewhere).
        expect(woodVolume({ ...b, angleCuts: [cut], profiles: [endToEndOf(p)] })).toBeCloseTo(asAngle, 9);
      }
    });
  }

  /** The area of a part's section cap at the middle of the run (the plane across the run dimension), from `sectionCaps`. */
  const midArea = (b: Board, through: 'length' | 'width'): number => {
    const axis = through === 'length' ? 'side' : 'front';
    const i = through === 'length' ? 0 : 2;
    const cap = sectionCaps(b, { axis, at: b.position[i]! + b[through] / 2, flip: false })!;
    const [u, v] = [0, 1, 2].filter((k) => k !== i) as [number, number];
    return cap.pieces.reduce((sum, pts) => sum + Math.abs(pts.reduce((a, p, j) => {
      const q = pts[(j + 1) % pts.length]!;
      return a + p[u]! * q[v]! - q[u]! * p[v]!;
    }, 0)) / 2, 0);
  };
  for (const e of BROAD) {
    const name = `${e.face} ${e.from} · thickness ${e.alongFrom}`;
    it(`${name}: the STORED stopped run removes only the plane's wood, and its mid-run section is the plane's`, () => {
      for (const [legFace, legAlong] of [[0.25, 0.5], [0.5, 0.25]] as const) {
        const b = base();
        const cut = angle(b, e, legFace, legAlong);
        const p = { ...stoppedChamferOf(b, cut)!, id: 'q1' };
        const through = e.face === 'width' ? 'length' : 'width';
        const plane = woodVolume({ ...b, angleCuts: [cut] });
        const stopped = woodVolume({ ...b, profiles: [p] });
        // Contained: with the plane too, nothing more comes off; and it removes less than the plane (it stops short).
        expect(woodVolume({ ...b, angleCuts: [cut], profiles: [p] })).toBeCloseTo(plane, 9);
        expect(woodVolume(b) - stopped).toBeGreaterThan(0.5 * (woodVolume(b) - plane));
        expect(stopped).toBeGreaterThan(plane + 1e-6);
        // Mid-run, the section is the plane's exactly (a swapped leg would be a different triangle of equal area, which the
        // containment above refuses; this pins the size).
        expect(midArea(b, through) - midArea({ ...b, angleCuts: [cut] }, through)).toBeCloseTo(legFace * legAlong / 2, 9);
        expect(midArea({ ...b, profiles: [p] }, through)).toBeCloseTo(midArea({ ...b, angleCuts: [cut] }, through), 9);
        expect(midArea({ ...b, angleCuts: [cut], profiles: [p] }, through)).toBeCloseTo(midArea({ ...b, angleCuts: [cut] }, through), 9);
      }
    });
  }

  it('a banded side converts the same: bands never enter the bodies (inv 54, the finished size), so the legs are the board\'s', () => {
    const e = BROAD.find((x) => x.face === 'width' && x.from === 'max' && x.alongFrom === 'max')!;
    const b = base({ bands: [{ side: { across: 'width', from: 'max' }, type: 'bt1' }] });
    const cut = angle(b, e, 0.25, 0.5);
    const p = stoppedChamferOf({ ...b, angleCuts: [cut] }, cut)!;
    expect(woodVolume({ ...b, profiles: [endToEndOf(p)] })).toBeCloseTo(woodVolume({ ...b, angleCuts: [cut] }), 9);
    expect(woodVolume({ ...b, angleCuts: [cut], profiles: [endToEndOf(p)] })).toBeCloseTo(woodVolume({ ...b, angleCuts: [cut] }), 9);
  });

  it('maps the edge and legs: broad face = face, side = { across: face, from }, Reach = into the side dimension', () => {
    const b = base();
    const cut = angle(b, { face: 'width', from: 'min', along: 'thickness', alongFrom: 'max' }, 0.25, 0.5);
    const p = stoppedChamferOf(b, cut)!;
    expect(p).toMatchObject({ kind: 'chamfer', face: 'max', size: 0.25, depth: 0.5, facing: 'face' });
    expect(p.run).toEqual(stoppedSeed(b, 'max', { across: 'width', from: 'min' }));
    const end = angle(b, { face: 'length', from: 'max', along: 'thickness', alongFrom: 'min' }, 0.25, 0.25);
    const q = stoppedChamferOf(b, end)!;
    expect(q.face).toBe('min');
    expect((q.run as { start: ProfileEnd }).start.side).toEqual({ across: 'length', from: 'max' });
  });

  it('is stopped 3" in from each end (or a quarter of the run): never End to end (chamfer-full)', () => {
    const b = base();
    const p = stoppedChamferOf(b, angle(b, BROAD[0]!, 0.25, 0.25))!;
    const run = p.run as { start: { at: number }; end: { at: number } };
    expect([run.start.at, run.end.at].sort((x, y) => x - y)).toEqual([3, b[BROAD[0]!.face === 'width' ? 'length' : 'width'] - 3]);
    const short = base({ length: 8 });
    const s = stoppedChamferOf(short, angle(short, { face: 'width', from: 'max', along: 'thickness', alongFrom: 'max' }, 0.25, 0.25))!;
    const r = s.run as { start: { at: number }; end: { at: number } };
    expect([r.start.at, r.end.at].sort((x, y) => x - y)).toEqual([2, 6]);
  });

  it('equal legs store no depth key (schema 56 canonical form)', () => {
    const b = base();
    const p = stoppedChamferOf(b, angle(b, BROAD[3]!, 0.25, 0.25))!;
    expect('depth' in p).toBe(false);
  });

  it('a vertical arris, an overlong leg, a shaped side, or another kind does not convert', () => {
    const b = base();
    for (const e of VERTICAL) expect(stoppedChamferOf(b, angle(b, e, 0.25, 0.25))).toBeNull();
    const e = { face: 'width', from: 'min', along: 'thickness', alongFrom: 'max' } as const;
    expect(stoppedChamferOf(b, angle(b, e, 0.25, 1.5))).toBeNull();
    expect(stoppedChamferOf(b, angle(b, e, 13, 0.25))).toBeNull();
    const arched = base({ curves: [{ id: 'c1', ...defaultArch(b)! }] });
    expect(defaultArch(b)!.uFrom).toBe('min');
    expect(stoppedChamferOf(arched, angle(arched, e, 0.25, 0.25))).toBeNull();
    // The other side of the arched part is still straight, so it converts.
    expect(stoppedChamferOf(arched, angle(arched, { ...e, from: 'max' }, 0.25, 0.25))).not.toBeNull();
    expect(stoppedChamferOf(b, { ...angle(b, e, 0.25, 0.25), kind: 'bevel' })).toBeNull();
  });
});
