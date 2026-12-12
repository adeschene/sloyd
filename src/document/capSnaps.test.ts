import { createBoard, mirrorPart, partGeometry, type Board, type Posture, type Rotation } from './document';
import type { HoleRow, Mortise } from './types';
import { axisFrame, fromWorldOffset, toWorldOffset } from './geometry';
import { sectionCaps, type Section, type SectionAxis } from './section';
import { snapPointsFor, toWorld, type SnapPoint } from './snapPoints';
import { sectionSnapPointsFor } from './capSnaps';
import { chiralCurved } from './turnFixtures';
import { stoolLegs } from './stoolFixture';

const AXES: SectionAxis[] = ['side', 'top', 'front'];
type Dim = 'length' | 'width' | 'thickness';

/** The cap's own points: what `sectionSnapPointsFor` adds to `snapPointsFor`. */
const capOnly = (b: Board, s: Section): SnapPoint[] => sectionSnapPointsFor(b, s).slice(snapPointsFor(b).length);

/** The section square to `dim` at the local coordinate `v`, kept side as `flip`. */
function sectionAt(b: Board, dim: Dim, v: number, flip = false): Section {
  const k = axisFrame(b).findIndex((f) => f.dim === dim);
  return { axis: AXES[k]!, at: b.position[k]! + toWorldOffset(b, k, v), flip };
}

const W = (b: Board, length: number, width: number, thickness: number) => toWorld(b, { length, width, thickness });

/** Same points as sets, each coordinate to 1e-9. */
function expectSame(got: readonly (readonly number[])[], want: readonly (readonly number[])[]) {
  const key = (p: readonly number[]) => p.map((v) => v.toFixed(9)).join(',');
  expect(got.map(key).sort()).toEqual(want.map(key).sort());
}

/** Every offered CORNER is a vertex of the cap's outline (to 1e-6), the oracle not built from the crossings. */
function expectOnOutlineVertices(b: Board, s: Section, pts: readonly SnapPoint[]) {
  const cap = sectionCaps(b, s)!;
  const verts = cap.outline.flat();
  for (const p of pts.filter((q) => q.kind === 'corner')) {
    expect(verts.some((v) => v.every((c, i) => Math.abs(c - p.at[i]!) <= 1e-6)), p.at.join(',')).toBe(true);
  }
}

const box = () => createBoard({ id: 'box', length: 20, width: 6, thickness: 1.5, position: [1, 2, 3] });
// On the width face at its min, 0.25 × 2 in plan, 1 deep: length [16, 18], thickness [0.375, 0.625] (station and inset to the centre), width [0, 1].
const m1: Mortise = { id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 3, acrossFrom: 'min', inset: 0.5, long: 2, short: 0.25, depth: 1 };
const mortised = (m: Mortise = m1, over: Partial<Board> = {}): Board =>
  ({ ...createBoard({ id: 'mp', length: 20, width: 6, thickness: 1.5, position: [1, 2, 3], ...over }), mortises: [m] });

describe('sectionSnapPointsFor (cap snaps spec, fu 349)', () => {
  it('is snapPointsFor exactly with no section, and BEGINS with it under any section (the store\'s held points rely on it)', () => {
    const b = mortised();
    expect(sectionSnapPointsFor(b, null)).toEqual(snapPointsFor(b));
    for (const v of [0, 3, 17, 20, 40]) {
      for (const flip of [false, true]) {
        const s = sectionAt(b, 'length', v, flip);
        expect(sectionSnapPointsFor(b, s).slice(0, snapPointsFor(b).length)).toEqual(snapPointsFor(b));
      }
    }
  });

  it('a plain box: the cut rectangle\'s four corners, on the plane EXACTLY, both flips', () => {
    const b = box();
    for (const flip of [false, true]) {
      const s = sectionAt(b, 'length', 7.3, flip);
      const pts = capOnly(b, s);
      expectSame(pts.map((p) => p.at), [W(b, 7.3, 0, 0), W(b, 7.3, 6, 0), W(b, 7.3, 0, 1.5), W(b, 7.3, 6, 1.5)].map((p) => {
        const q = [...p]; q[AXES.indexOf(s.axis)] = s.at; return q;
      }));
      const k = AXES.indexOf(s.axis);
      for (const p of pts) { expect(p.at[k]).toBe(s.at); expect(p.kind).toBe('corner'); expect(p.owner).toEqual({ type: 'board', id: 'box' }); }
    }
  });

  it('a plane at the part\'s end adds nothing the lattice has (the end face is the cap)', () => {
    const b = box();
    const s = sectionAt(b, 'length', 20);
    expect(sectionCaps(b, s)).not.toBeNull();
    expect(capOnly(b, s)).toEqual([]);
  });

  it('on the plane EXACTLY for a typed `at` the placement does not reproduce', () => {
    const b = { ...box(), position: [0.1, 0.2, 0.3] as [number, number, number], rotation: 180 as Rotation };
    const k = axisFrame(b).findIndex((f) => f.dim === 'length');
    let inexact = 0;
    for (const v of [0.7, 1.3, 2.9, 7.4, 11.1, 13.7]) {
      const s: Section = { axis: AXES[k]!, at: v, flip: false };
      const pts = capOnly(b, s);
      expect(pts).toHaveLength(4);
      for (const p of pts) expect(p.at[k]).toBe(v);
      // The fixture is a real test only if the placement's own round trip misses `at` somewhere.
      const u = fromWorldOffset(b, k, v - b.position[k]!);
      if (b.position[k]! + toWorldOffset(b, k, u) !== v) inexact += 1;
    }
    expect(inexact).toBeGreaterThan(0);
  });

  it('a plane past the part offers nothing', () => {
    const b = box();
    expect(capOnly(b, sectionAt(b, 'length', 25))).toEqual([]);
  });

  it('across a mortise: the notch\'s mouth and floor corners, none inside the void', () => {
    const b = mortised();
    const s = sectionAt(b, 'length', 17);
    const pts = capOnly(b, s);
    expectSame(pts.map((p) => p.at), [
      W(b, 17, 0, 0), W(b, 17, 6, 0), W(b, 17, 0, 1.5), W(b, 17, 6, 1.5),
      W(b, 17, 0, 0.375), W(b, 17, 0, 0.625), W(b, 17, 1, 0.375), W(b, 17, 1, 0.625),
    ]);
    expectOnOutlineVertices(b, s, pts);
  });

  it('parallel to the mortise\'s face, through its depth: the four wall crossings', () => {
    const b = mortised();
    const s = sectionAt(b, 'width', 0.5);
    const pts = capOnly(b, s);
    expectSame(pts.map((p) => p.at), [
      W(b, 0, 0.5, 0), W(b, 20, 0.5, 0), W(b, 0, 0.5, 1.5), W(b, 20, 0.5, 1.5),
      W(b, 16, 0.5, 0.375), W(b, 18, 0.5, 0.375), W(b, 16, 0.5, 0.625), W(b, 18, 0.5, 0.625),
    ]);
    expectOnOutlineVertices(b, s, pts);
  });

  it('a round-ended mortise: its rings\' crossings across it, and no facet point parallel to its face', () => {
    const b = mortised({ ...m1, ends: 'round' });
    const across = capOnly(b, sectionAt(b, 'length', 17));
    expectSame(across.map((p) => p.at), [
      W(b, 17, 0, 0), W(b, 17, 6, 0), W(b, 17, 0, 1.5), W(b, 17, 6, 1.5),
      W(b, 17, 0, 0.375), W(b, 17, 0, 0.625), W(b, 17, 1, 0.375), W(b, 17, 1, 0.625),
    ]);
    const parallel = capOnly(b, sectionAt(b, 'width', 0.5));
    expectSame(parallel.map((p) => p.at), [W(b, 0, 0.5, 0), W(b, 20, 0.5, 0), W(b, 0, 0.5, 1.5), W(b, 20, 0.5, 1.5)]);
  });

  it('a stepped mortise: the step\'s corners in its depth, not the shared inner edge\'s; the main\'s wall below it', () => {
    // The step: length 15.5 … 16 (past the main's 16 end), 0.5 deep; the main 16 … 18, 1 deep.
    const b = mortised({ ...m1, haunchSide: 'max', haunchLong: 0.5, haunchDepth: 0.5 });
    const box4 = (w: number) => [W(b, 0, w, 0), W(b, 20, w, 0), W(b, 0, w, 1.5), W(b, 20, w, 1.5)];
    const inStep = sectionAt(b, 'width', 0.25);
    const a = capOnly(b, inStep);
    expectSame(a.map((p) => p.at), [...box4(0.25), W(b, 15.5, 0.25, 0.375), W(b, 15.5, 0.25, 0.625), W(b, 18, 0.25, 0.375), W(b, 18, 0.25, 0.625)]);
    expectOnOutlineVertices(b, inStep, a);
    const below = sectionAt(b, 'width', 0.75);
    const c = capOnly(b, below);
    expectSame(c.map((p) => p.at), [...box4(0.75), W(b, 16, 0.75, 0.375), W(b, 16, 0.75, 0.625), W(b, 18, 0.75, 0.375), W(b, 18, 0.75, 0.625)]);
  });

  it('across bores: each centre on the plane (face-center), no ring facet', () => {
    const pin: HoleRow = { id: 'r1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.5,
      along: 'length', alongFrom: 'min', station: 2, count: 3, pitch: 2, acrossFrom: 'min', inset: 1.5 } as HoleRow;
    const b = createBoard({ id: 'd', length: 20, width: 6, thickness: 1.5, position: [1, 2, 3], holes: [pin] });
    const s = sectionAt(b, 'thickness', 1.25);
    const pts = capOnly(b, s);
    expectSame(pts.filter((p) => p.kind === 'face-center').map((p) => p.at), [W(b, 2, 1.5, 1.25), W(b, 4, 1.5, 1.25), W(b, 6, 1.5, 1.25)]);
    expectSame(pts.filter((p) => p.kind === 'corner').map((p) => p.at), [W(b, 0, 0, 1.25), W(b, 20, 0, 1.25), W(b, 0, 6, 1.25), W(b, 20, 6, 1.25)]);
    // Below the bottoms (1.0): no centre.
    expect(capOnly(b, sectionAt(b, 'thickness', 0.9)).filter((p) => p.kind === 'face-center')).toEqual([]);
  });

  it('a curved part: the arch\'s sharp ends, no facet of the arch or the rounded corner', () => {
    const b = { ...chiralCurved('flat'), cuts: [] };
    const s = sectionAt(b, 'thickness', 0.6);
    const pts = capOnly(b, s);
    expectOnOutlineVertices(b, s, pts);
    const local = (p: SnapPoint) => {
      const f = axisFrame(b);
      const out = {} as Record<Dim, number>;
      for (let k = 0; k < 3; k += 1) {
        // flat, rotation 0: the frame does not reverse (asserted), so local = world − position.
        expect(f[k]!.reversed).toBe(false);
        out[f[k]!.dim as Dim] = p.at[k]! - b.position[k]!;
      }
      return out;
    };
    const plan = pts.map(local);
    // The arch (length 2 … 7 on the width-min edge, rise 0.75): its two sharp ends; nothing strictly inside it.
    expect(plan.some((q) => Math.abs(q.length - 2) < 1e-9 && Math.abs(q.width) < 1e-9)).toBe(true);
    expect(plan.some((q) => Math.abs(q.length - 7) < 1e-9 && Math.abs(q.width) < 1e-9)).toBe(true);
    expect(plan.filter((q) => q.length > 2.01 && q.length < 6.99)).toEqual([]);
    // The rounded corner (radius 1 at length max, width max): tangent both ends, so nothing on it.
    expect(plan.filter((q) => q.length > 19 - 1e-6 && q.width > 5 - 1e-6 && !(q.length === 20 && q.width === 5) && !(q.length === 19 && q.width === 6))).toEqual([]);
  });

  // Review finding 1: the plane IN a face that carries a curved drawn line (a shoulder, a mouth, a floor, a curved part's face):
  // a facet vertex is an endpoint of an in-plane segment and an outline corner, so only a transverse line's end keeps one.
  it('a round tenon\'s shoulder and tip planes offer no facet vertex', () => {
    const b: Board = { ...createBoard({ id: 'rt', length: 20, width: 2, thickness: 2, position: [1, 2, 3] }),
      tenons: [{ id: 't1', end: 'max', diameter: 1, length: 2 }] };
    const pts = (v: number, flip: boolean, d = 0) => {
      const sec = sectionAt(b, 'length', v, flip);
      return capOnly(b, { ...sec, at: sec.at + d });
    };
    for (const [v, flip, d] of [[18, true, 0], [18, true, 1e-12], [20, false, 0]] as [number, boolean, number][]) {
      expect(pts(v, flip, d).filter((p) => p.kind === 'corner'), `${v} ${flip} ${d}`).toEqual([]);
    }
  });

  it('a round-ended mortise\'s mouth and floor planes: only the box\'s and no facet vertex', () => {
    const b = mortised({ ...m1, ends: 'round', short: 0.5 });
    for (const [v, flip] of [[0, true], [1, false], [1, true]] as [number, boolean][]) {
      const s = sectionAt(b, 'width', v, flip);
      const pts = capOnly(b, s);
      // Only the box corners (a face plane's are the lattice's): at most the four of the cut rectangle.
      expect(pts.length, `${v} ${flip}`).toBeLessThanOrEqual(4);
      expectOnOutlineVertices(b, s, pts);
    }
    // Just inside the floor: the four box corners, as before.
    expect(capOnly(b, sectionAt(b, 'width', 0.999999999))).toHaveLength(4);
  });

  it('a square mortise\'s floor plane keeps its four floor corners (their walls leave the plane)', () => {
    const b = mortised();
    const s = sectionAt(b, 'width', 1, true);
    const pts = capOnly(b, s);
    for (const q of [W(b, 16, 1, 0.375), W(b, 18, 1, 0.375), W(b, 16, 1, 0.625), W(b, 18, 1, 0.625)]) {
      expect(pts.some((p) => p.at.every((c, i) => Math.abs(c - q[i]!) <= 1e-9)), q.join(',')).toBe(true);
    }
  });

  it('a curved part\'s face planes: the arch\'s sharp ends only, no facet', () => {
    const b = { ...chiralCurved('flat'), cuts: [] };
    for (const [v, flip] of [[0, true], [1.5, false]] as [number, boolean][]) {
      const s = sectionAt(b, 'thickness', v, flip);
      const pts = capOnly(b, s);
      expectOnOutlineVertices(b, s, pts);
      // The mid-thickness cut offers the two arch ends and the box's corners (5 with the lattice deduped); a face no more.
      expect(pts.length, `${v} ${flip}`).toBeLessThanOrEqual(capOnly(b, sectionAt(b, 'thickness', 0.6)).length);
    }
  });

  it.each([
    ['flat', 0], ['flat', 90], ['on-edge', 180], ['upright', 270], ['upright', 90],
  ] as [Posture, Rotation][])('turned and mirrored, %s %s: the same local notch, mapped', (posture, rotation) => {
    for (const b of [mortised(m1, { posture, rotation }), mirrorPart(mortised(m1, { posture, rotation }))]) {
      // A mirror along length moves the mortise: cut at its own centre, read off its shape.
      const mouth = partGeometry(b).mortises[0]!.mouth;
      const s = sectionAt(b, 'length', mouth.reduce((t, p) => t + p[0], 0) / 4);
      const pts = capOnly(b, s);
      expect(pts).toHaveLength(8);
      expectOnOutlineVertices(b, s, pts);
      const k = AXES.indexOf(s.axis);
      for (const p of pts) expect(p.at[k]).toBe(s.at);
    }
  });

  it('a leaning part offers no cap point (v1, fu 1046)', () => {
    const leg = stoolLegs()[0]!;
    expect(leg.lean).toBeDefined();
    const s: Section = { axis: 'top', at: 6, flip: false };
    expect(sectionCaps(leg, s)).not.toBeNull();
    expect(capOnly(leg, s)).toEqual([]);
  });
});
