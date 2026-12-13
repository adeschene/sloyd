import { describe, expect, it } from 'vitest';
import { CHAMFER_EDGES, chamferCut, createBoard } from './document';
import { defaultArch } from './curves';
import { stoppedChamferOf, stoppedSeed } from './profiles';
import { woodVolume } from './weight';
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

  it('on a banded side the legs are the same (the band is inside the finished size)', () => {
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
