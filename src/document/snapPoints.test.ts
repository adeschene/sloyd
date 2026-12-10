// No `import ... from 'vitest'` — this repo runs with `globals: true`
import type { HoleRow } from './types';
// (vite.config.ts), so describe/it/expect are already in scope and every
// other test file in the repo omits the import.
import { createBoard } from './document';
import { boardExtents } from './geometry';
import { pocketCells, stockProbe } from './cuts';
import type { Point } from './cuts';
import { chooseFace, leanMap, slopeOf } from './lean';
import { boardSnapPoints, cutSnapPoints, fromWorld, guideSnapPoints, offsetPoint, sameSnapPoint, snapPointsFor, tapeAxisFromKey, toWorld, towardFor } from './snapPoints';
import type { SnapPoint } from './snapPoints';
import type { AngleCut, Board, Cut, Posture, Rotation, RoundTenon } from './types';
import { keptHalfSpace } from './angleCuts';
import { stoolLegs } from './stoolFixture';
import type { BoardSnapPoint } from './snapPoints';
import { ARCH, CORNER } from './curveFixtures';
import { mortiseFrame } from './mortises';
import { builtRectTenons, haunchCorners, rectTenonCorners } from './rectTenons';
import { partGeometry } from './bodies';
import type { RectTenon } from './types';
import { squareStoolDocument } from './stoolFixture';
import { worldParts } from './tree';
import { apronPlan } from './aprons';
import { lineFaceHits } from './lineFaces';

/** A 24 x 6 x 1 board at a non-zero, non-symmetric corner. */
const board = (patch: Partial<Board> = {}): Board =>
  createBoard({
    length: 24,
    width: 6,
    thickness: 1,
    position: [10, 2, -5],
    ...patch,
  });

const countOf = (kind: string, b: Board) =>
  boardSnapPoints(b).filter((p) => p.kind === kind).length;

describe('boardSnapPoints', () => {
  it('yields 26 points: 8 corners, 12 edge midpoints, 6 face centres', () => {
    const b = board();
    expect(boardSnapPoints(b)).toHaveLength(26);
    expect(countOf('corner', b)).toBe(8);
    expect(countOf('edge-mid', b)).toBe(12);
    expect(countOf('face-center', b)).toBe(6);
  });

  it('offers no point at the board\'s volume centre', () => {
    const b = board();
    const [ex, ey, ez] = boardExtents(b);
    const centre = [
      b.position[0] + ex / 2,
      b.position[1] + ey / 2,
      b.position[2] + ez / 2,
    ];
    // The 27th lattice point is deliberately excluded: it floats inside the
    // solid where nothing draws it (design §2.1).
    expect(
      boardSnapPoints(b).some((p) => p.at.every((v, i) => v === centre[i])),
    ).toBe(false);
  });

  it('yields 26 distinct positions', () => {
    const keys = new Set(boardSnapPoints(board()).map((p) => p.at.join(',')));
    expect(keys.size).toBe(26);
  });

  it('includes the min-corner and the max-corner', () => {
    const b = board();
    const [ex, ey, ez] = boardExtents(b);
    const keys = boardSnapPoints(b)
      .filter((p) => p.kind === 'corner')
      .map((p) => p.at.join(','));
    expect(keys).toContain([b.position[0], b.position[1], b.position[2]].join(','));
    expect(keys).toContain(
      [b.position[0] + ex, b.position[1] + ey, b.position[2] + ez].join(','),
    );
  });

  it('carries the owning board\'s id on every point', () => {
    const b = board();
    for (const p of boardSnapPoints(b)) {
      expect(p.owner).toEqual({ type: 'board', id: b.id });
    }
  });

  it('places the centre of the top face at the top face\'s centre', () => {
    const b = board();
    const [ex, ey, ez] = boardExtents(b);
    const top = [b.position[0] + ex / 2, b.position[1] + ey, b.position[2] + ez / 2];
    const hit = boardSnapPoints(b).find((p) => p.at.every((v, i) => v === top[i]));
    expect(hit?.kind).toBe('face-center');
  });

  it('places an edge midpoint at the middle of the bottom-front edge', () => {
    const b = board();
    const [ex, , ez] = boardExtents(b);
    const mid = [b.position[0] + ex / 2, b.position[1], b.position[2] + ez];
    const hit = boardSnapPoints(b).find((p) => p.at.every((v, i) => v === mid[i]));
    expect(hit?.kind).toBe('edge-mid');
  });

  it('withholds a rabbet\'s flush-end box-lattice positions (design §5.1)', () => {
    // Same posed board and cut shape as the "offers 12 for a rabbet" case
    // below: offset 0 makes the cut flush with the length-min end, so its
    // mouth row sits exactly on three of the board's own 26 lattice points —
    // (length=0, thickness=max, width={0,3,6}) — rather than a quarter-inch
    // above them. dims = [thickness, width, length], Z reversed, so those are
    // world X=10 (thickness max, X = 11 - 1; thickness runs reversed
    // since schema 12), Z=19 (length min: 19 - 0), Y in {2,5,8}.
    const rabbet: Cut = { ...DADO, offset: 0, width: 2 };
    const b = posed([rabbet]);
    const points = boardSnapPoints(b);

    expect(points).toHaveLength(23);
    expect(points.filter((p) => p.kind === 'corner')).toHaveLength(6);
    expect(points.filter((p) => p.kind === 'edge-mid')).toHaveLength(11);
    expect(points.filter((p) => p.kind === 'face-center')).toHaveLength(6);

    const withheld: [number, number, number][] = [
      [10, 2, 19],
      [10, 5, 19],
      [10, 8, 19],
    ];
    for (const at of withheld) {
      expect(
        points.some((p) => p.at[0] === at[0] && p.at[1] === at[1] && p.at[2] === at[2]),
        `should not offer ${at.join(',')}`,
      ).toBe(false);
    }
  });

  // The no-cuts early return (no grid built) is a performance path its output cannot reveal: this pins the 26, not the
  // path (fu 126 — deleting the early return leaves the suite green; observing it would need the private grid).
  it('leaves all 26 for a board with no cuts', () => {
    const b = posed([]);
    expect(boardSnapPoints(b)).toHaveLength(26);
    expect(snapPointsFor(b)).toEqual(boardSnapPoints(b));
  });

  it('leaves all 26 for a plain mid-face dado touching no box-lattice point', () => {
    // DADO sits at length [6, 6.75] across a 24in board and reaches thickness
    // [0.75, 1] — nowhere near length 0/24, width 0/6 or thickness 0/1 all at
    // once, so it shares no coordinate with any of the 26 lattice points.
    const b = posed([DADO]);
    expect(boardSnapPoints(b)).toHaveLength(26);
  });

  it('keeps all 26 box points when the board\'s own cuts consume all its stock', () => {
    // The ghost box IS drawn at the AABB (invariant 21), so its 26 points
    // still sit on a drawn feature even though stockProbe would say every one
    // of them touches no remaining stock. This must be an explicit
    // pocketCells(board).length === 0 check, not inferred from the filtered
    // set coming back empty (design §5.1) — a board could in principle have
    // every box point in removed stock while stock remains in its middle.
    const consumed = posed([
      { id: 'a', face: 'thickness', from: 'min', across: 'width', offset: 0, width: 12, depth: 1, stopMin: 0, stopMax: 0 },
      { id: 'b', face: 'thickness', from: 'min', across: 'width', offset: 12, width: 12, depth: 1, stopMin: 0, stopMax: 0 },
    ]);
    expect(pocketCells(consumed)).toHaveLength(0);
    expect(boardSnapPoints(consumed)).toHaveLength(26);
    expect(cutSnapPoints(consumed)).toEqual([]);
  });

  // Every posture/rotation combination. The mapping from board dimensions to
  // world axes lives in axisDimensions (via boardExtents) and must not be
  // re-derived here — this asserts the points track it, not that it is right.
  const postures: Posture[] = ['flat', 'on-edge', 'upright'];
  const rotations: Rotation[] = [0, 90];
  for (const posture of postures) {
    for (const rotation of rotations) {
      it(`spans exactly boardExtents for posture=${posture} rotation=${rotation}`, () => {
        const b = board({ posture, rotation });
        const points = boardSnapPoints(b);
        const [ex, ey, ez] = boardExtents(b);
        for (const axis of [0, 1, 2] as const) {
          const values = points.map((p) => p.at[axis]);
          expect(Math.min(...values)).toBeCloseTo(b.position[axis], 10);
          expect(Math.max(...values)).toBeCloseTo(
            b.position[axis] + [ex, ey, ez][axis],
            10,
          );
        }
      });
    }
  }
});

/**
 * A POSED board: 24 x 6 x 1 at [10, 2, -5], standing on edge and turned 90.
 *
 * The posing is the test. axisDimensions for posture 'on-edge' puts `width`
 * up, leaving [length, thickness] horizontal, and turn 90 (a true
 * counter-clockwise quarter turn, quarter-turns spec §2) puts thickness on X
 * and length on Z REVERSED. Since schema 12 (fu 215) on-edge also reverses
 * thickness, so thickness runs on X REVERSED too — X = 10 + (1 - thickness)
 * = 11 - thickness, Y = 2 + width, Z = -5 + (24 - length) = 19 - length. A flat, unrotated board at the origin
 * passes with a COMPLETELY WRONG local->world mapping, because every axis is
 * the identity there.
 */
const posed = (cuts: Cut[]): Board =>
  createBoard({
    length: 24,
    width: 6,
    thickness: 1,
    position: [10, 2, -5],
    posture: 'on-edge',
    rotation: 90,
    cuts,
  });

/** A 3/4in-wide, 1/4in-deep dado at 6in along, across the width, from `max`. */
const DADO: Cut = {
  id: 'c1', face: 'thickness', from: 'max', across: 'width',
  offset: 6, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0,
};

const key = (at: readonly number[]) => at.join(',');

describe('cutSnapPoints', () => {
  it('offers nothing for a board with no cuts', () => {
    expect(cutSnapPoints(posed([]))).toEqual([]);
  });

  it('offers 15 points for one dado: 8 corners, 6 edge midpoints, 1 face centre', () => {
    const points = cutSnapPoints(posed([DADO]));
    expect(points).toHaveLength(15);
    expect(points.filter((p) => p.kind === 'corner')).toHaveLength(8);
    expect(points.filter((p) => p.kind === 'edge-mid')).toHaveLength(6);
    expect(points.filter((p) => p.kind === 'face-center')).toHaveLength(1);
  });

  /**
   * Every world coordinate, by hand. Worked from the fixture:
   *
   *   dims       = [thickness, width, length]  (X, Y, Z)
   *   position   = [10, 2, -5]
   *   X = 11 - thickness (reversed since schema 12), Y = 2 + width, Z = 19 - length  (Z reversed)
   *
   *   cutRegion  = { length: [6, 6.75], width: [0, 6], thickness: [0.75, 1] }
   *   (thickness runs REVERSED on X since schema 12: X = 10 + (1 - thickness))
   *   mouth      = thickness 1    -> X = 10      (from: 'max')
   *   floor      = thickness 0.75 -> X = 10.25
   *   pos (length) {6, 6.375, 6.75}  -> Z {13, 12.625, 12.25}
   *   across (width) {0, 3, 6}       -> Y {2, 5, 8}
   *
   * Every value is a dyadic rational and therefore exact in IEEE 754. Compare
   * with === . If this fails on the last bits, the MAPPING is wrong.
   */
  it('places all 15 points at exactly the right world coordinates', () => {
    const points = cutSnapPoints(posed([DADO]));
    const got = new Map(points.map((p) => [key(p.at), p.kind]));

    const expected: [number[], string][] = [
      // Floor rectangle, X = 10.25.
      [[10.25, 2, 13], 'corner'],
      [[10.25, 2, 12.625], 'edge-mid'],
      [[10.25, 2, 12.25], 'corner'],
      [[10.25, 5, 13], 'edge-mid'],
      [[10.25, 5, 12.625], 'face-center'],
      [[10.25, 5, 12.25], 'edge-mid'],
      [[10.25, 8, 13], 'corner'],
      [[10.25, 8, 12.625], 'edge-mid'],
      [[10.25, 8, 12.25], 'corner'],
      // Mouth: the two shoulder lines only, X = 10.
      [[10, 2, 13], 'corner'],
      [[10, 5, 13], 'edge-mid'],
      [[10, 8, 13], 'corner'],
      [[10, 2, 12.25], 'corner'],
      [[10, 5, 12.25], 'edge-mid'],
      [[10, 8, 12.25], 'corner'],
    ];

    for (const [at, kind] of expected) {
      expect(got.get(key(at)), `missing ${key(at)}`).toBe(kind);
    }
    expect(got.size).toBe(15);
  });

  /**
   * Same board and same offset/width as DADO, but `from: 'min'` — closes the
   * gap where every coordinate-bearing test above used 'max'. A mutation that
   * swaps the min branch's mouth/floor assignment (`mouth = faceHi, floor =
   * faceLo` for 'min') must fail this test.
   *
   * cutRegion for from:'min' enters at the board's own thickness-0 surface, so
   * the entered surface (mouth) is the LOW end and the floor is the far
   * (deeper) end — the opposite pairing from DADO's from:'max':
   *
   *   region.thickness = [0, 0.25]   (from: 'min', depth 0.25)
   *   (thickness runs REVERSED on X since schema 12: X = 10 + (1 - thickness))
   *   mouth = thickness 0    -> X = 10 + 1    = 11
   *   floor = thickness 0.25 -> X = 10 + 0.75 = 10.75
   *   pos (length) {6, 6.375, 6.75}  -> Z {13, 12.625, 12.25}   (unchanged)
   *   across (width) {0, 3, 6}       -> Y {2, 5, 8}          (unchanged)
   */
  it('places all 15 points correctly for from: "min" (mouth and floor swapped)', () => {
    const DADO_MIN: Cut = {
      id: 'c1min', face: 'thickness', from: 'min', across: 'width',
      offset: 6, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0,
    };
    const points = cutSnapPoints(posed([DADO_MIN]));
    const got = new Map(points.map((p) => [key(p.at), p.kind]));

    const expected: [number[], string][] = [
      // Floor rectangle, X = 10.75.
      [[10.75, 2, 13], 'corner'],
      [[10.75, 2, 12.625], 'edge-mid'],
      [[10.75, 2, 12.25], 'corner'],
      [[10.75, 5, 13], 'edge-mid'],
      [[10.75, 5, 12.625], 'face-center'],
      [[10.75, 5, 12.25], 'edge-mid'],
      [[10.75, 8, 13], 'corner'],
      [[10.75, 8, 12.625], 'edge-mid'],
      [[10.75, 8, 12.25], 'corner'],
      // Mouth: the two shoulder lines only, X = 11.
      [[11, 2, 13], 'corner'],
      [[11, 5, 13], 'edge-mid'],
      [[11, 8, 13], 'corner'],
      [[11, 2, 12.25], 'corner'],
      [[11, 5, 12.25], 'edge-mid'],
      [[11, 8, 12.25], 'corner'],
    ];

    for (const [at, kind] of expected) {
      expect(got.get(key(at)), `missing ${key(at)}`).toBe(kind);
    }
    expect(got.size).toBe(15);
  });

  /**
   * A SECOND pose — flat, unrotated, off-origin — proving toWorld is really
   * derived from axisDimensions rather than hard-coded to the `posed` fixture
   * above. For posture 'flat', rotation 0: dims = [length, thickness, width],
   * i.e. X = local.length, Y = local.thickness, Z = local.width — every axis
   * different from the posed fixture's [thickness, width, length].
   *
   * Board: 24 x 6 x 1 at [3, -1, 7], flat, rotation 0. Same DADO cut (face
   * thickness, from max, across width, offset 6, width 0.75, depth 0.25):
   *
   *   cutRegion  = { length: [6, 6.75], width: [0, 6], thickness: [0.75, 1] }
   *   mouth (thickness 1)    -> Y = -1 + 1    = 0
   *   floor (thickness 0.75) -> Y = -1 + 0.75 = -0.25
   *   pos (length) {6, 6.375, 6.75}  -> X = 3 + {6, 6.375, 6.75} = {9, 9.375, 9.75}
   *   across (width) {0, 3, 6}       -> Z = 7 + {0, 3, 6} = {7, 10, 13}
   *
   * A hard-coded toWorld (always +p.thickness on X, +p.width on Y, +p.length
   * on Z, as the posed fixture would demand) produces a completely different,
   * wrong set of numbers for this board — this is what makes the mutation
   * observable.
   */
  it('places points correctly for a second, different pose (flat/0)', () => {
    const flatBoard: Board = createBoard({
      length: 24,
      width: 6,
      thickness: 1,
      position: [3, -1, 7],
      posture: 'flat',
      rotation: 0,
      cuts: [DADO],
    });
    const points = cutSnapPoints(flatBoard);
    expect(points).toHaveLength(15);
    const got = new Map(points.map((p) => [key(p.at), p.kind]));

    const expected: [number[], string][] = [
      // Floor rectangle, Y = -0.25.
      [[9, -0.25, 7], 'corner'],
      [[9, -0.25, 10], 'edge-mid'],
      [[9, -0.25, 13], 'corner'],
      [[9.375, -0.25, 7], 'edge-mid'],
      [[9.375, -0.25, 10], 'face-center'],
      [[9.375, -0.25, 13], 'edge-mid'],
      [[9.75, -0.25, 7], 'corner'],
      [[9.75, -0.25, 10], 'edge-mid'],
      [[9.75, -0.25, 13], 'corner'],
      // Mouth: the two shoulder lines only, Y = 0.
      [[9, 0, 7], 'corner'],
      [[9, 0, 10], 'edge-mid'],
      [[9, 0, 13], 'corner'],
      [[9.75, 0, 7], 'corner'],
      [[9.75, 0, 10], 'edge-mid'],
      [[9.75, 0, 13], 'corner'],
    ];

    for (const [at, kind] of expected) {
      expect(got.get(key(at)), `missing ${key(at)}`).toBe(kind);
    }
    expect(got.size).toBe(15);
  });

  it('offers nothing at the mouth\'s middle row, which spans the opening', () => {
    const points = cutSnapPoints(posed([DADO]));
    // X = 10 (mouth plane: 11 - 1), Z = 12.625 (pos mid: 19 - 6.375). All three would
    // hang in the hole rather than sitting on wood — design §3.
    expect(points.some((p) => p.at[0] === 10 && p.at[2] === 12.625)).toBe(false);
  });

  it('carries the owning board\'s id on every point', () => {
    const b = posed([DADO]);
    for (const p of cutSnapPoints(b)) {
      expect(p.owner).toEqual({ type: 'board', id: b.id });
    }
  });

  it('offers 12 for a rabbet: a flush end has no shoulder', () => {
    // offset 0 makes it flush with the length-min end, so the three mouth
    // points of that row sit over the cut's own cell and stockProbe withholds
    // them. NO cutLabel branch is needed to know a rabbet has one shoulder —
    // "is there a shoulder here" and "does this point touch stock" are the
    // same question, and the filter already answers it (design §5).
    const rabbet: Cut = { ...DADO, offset: 0, width: 2 };
    const points = cutSnapPoints(posed([rabbet]));
    expect(points).toHaveLength(12);
    // Mouth plane is thickness 1 -> X = 11 - 1 = 10. The flush end is length 0 -> Z = 19
    // (Z reversed). Exactly that row is gone; the other shoulder (length 2 ->
    // Z = 17) is not.
    expect(points.some((p) => p.at[0] === 10 && p.at[2] === 19)).toBe(false);
    expect(points.filter((p) => p.at[0] === 10 && p.at[2] === 17)).toHaveLength(3);
    // (floor thickness 0.75 -> X = 11 - 0.75 = 10.25.)
    // The 9 floor points all survive: the stock beneath the floor is intact.
    expect(points.filter((p) => p.at[0] === 10.25)).toHaveLength(9);
  });

  it('withholds the points a deeper overlapping cut has removed', () => {
    // B spans A entirely in both position (5..8 contains 6..6.75) and depth
    // (0.5..1 contains 0.75..1), so every one of A's 15 points sits in
    // removed stock. Only B's 15 survive.
    const deeper: Cut = {
      id: 'c2', face: 'thickness', from: 'max', across: 'width',
      offset: 5, width: 3, depth: 0.5, stopMin: 0, stopMax: 0,
    };
    const points = cutSnapPoints(posed([DADO, deeper]));
    expect(points).toHaveLength(15);
    // A's floor plane is thickness 0.75 -> X = 11 - 0.75 = 10.25. B's is 0.5 -> X = 10.5.
    expect(points.some((p) => p.at[0] === 10.25)).toBe(false);
    expect(points.some((p) => p.at[0] === 10.5)).toBe(true);
  });

  it('offers nothing on a board its own cuts consumed', () => {
    const board = posed([
      { id: 'a', face: 'thickness', from: 'min', across: 'width', offset: 0, width: 12, depth: 1, stopMin: 0, stopMax: 0 },
      { id: 'b', face: 'thickness', from: 'min', across: 'width', offset: 12, width: 12, depth: 1, stopMin: 0, stopMax: 0 },
    ]);
    expect(pocketCells(board)).toHaveLength(0);
    expect(cutSnapPoints(board)).toEqual([]);
  });

  it('offers nothing for a degenerate cut naming one dimension twice', () => {
    const degenerate: Cut = { ...DADO, face: 'width', across: 'width' };
    expect(cutSnapPoints(posed([degenerate]))).toEqual([]);
  });
});

describe('cutSnapPoints — every through-cut offers exactly what it did before stops', () => {
  const counts = (cuts: Cut[]) => {
    const pts = cutSnapPoints(posed(cuts));
    return [
      pts.filter((p) => p.kind === 'corner').length,
      pts.filter((p) => p.kind === 'edge-mid').length,
      pts.filter((p) => p.kind === 'face-center').length,
    ];
  };

  it.each<[string, Cut[], number[]]>([
    ['dado', [DADO], [8, 6, 1]],
    ['rabbet at the min end', [{ ...DADO, offset: 0, width: 2 }], [6, 5, 1]],
    ['rabbet at the max end', [{ ...DADO, offset: 22, width: 2 }], [6, 5, 1]],
    ['dado from the min side', [{ ...DADO, from: 'min' }], [8, 6, 1]],
    ['edge groove', [{ ...DADO, face: 'width', across: 'length', offset: 0.25, width: 0.5, depth: 0.5 }], [8, 6, 1]],
    ['end slot', [{ ...DADO, face: 'length', across: 'thickness', offset: 2, width: 1, depth: 3 }], [8, 6, 1]],
    ['full-depth dado', [{ ...DADO, depth: 1 }], [8, 4, 0]],
    ['two overlapping dados', [DADO, { ...DADO, id: 'c2', offset: 6.5, depth: 0.5 }], [10, 9, 2]],
    ['crossing dado and groove', [DADO, { ...DADO, id: 'c2', across: 'length', offset: 2, width: 0.5 }], [16, 12, 2]],
  ])('%s', (_, cuts, pinned) => {
    expect(counts(cuts)).toEqual(pinned);
  });
});

describe('cutSnapPoints — stopped cuts', () => {
  it('offers 17 for a blind mortise: the mouth\'s whole opening plus the floor', () => {
    expect(cutSnapPoints(posed([{ ...DADO, stopMin: 1, stopMax: 2 }]))).toHaveLength(17);
  });

  it('offers the midpoints of a mortise\'s stopped ends at the mouth', () => {
    // across (width) runs 1..4 -> Y 3..6; its mid 2.5 -> Y 4.5.
    const keys = cutSnapPoints(posed([{ ...DADO, stopMin: 1, stopMax: 2 }])).map((p) => key(p.at));
    // pos mid length 6.375 -> Z 12.625 (Z reversed).
    // Mouth plane thickness 1 -> X = 11 - 1 = 10 (thickness reversed since schema 12).
    expect(keys).toContain(key([10, 3, 12.625]));
    expect(keys).toContain(key([10, 6, 12.625]));
    // The mouth's own centre sits in the hole — never offered.
    expect(keys).not.toContain(key([10, 4.5, 12.625]));
  });

  it('offers a stopped dado\'s stopped end at the mouth, and not its open end', () => {
    // stopMax 2: across runs 0..4 -> Y 2..6. The open end (Y 2) is the board's own edge.
    const keys = cutSnapPoints(posed([{ ...DADO, stopMax: 2 }])).map((p) => key(p.at));
    expect(keys).toContain(key([10, 6, 12.625])); // mouth: thickness 1 -> X = 10
    expect(keys).not.toContain(key([10, 2, 12.625]));
  });

  it('puts a through mortise\'s floor on the far surface, minus its centre (no stock there)', () => {
    const pts = cutSnapPoints(posed([{ ...DADO, depth: 1, stopMin: 1, stopMax: 2 }]));
    // Depth 1 floors at thickness 0 -> X = 11 - 0 = 11 (the far surface now at +X).
    const floor = pts.filter((p) => p.at[0] === 11);
    expect(floor).toHaveLength(8);
    expect(floor.map((p) => key(p.at))).not.toContain(key([11, 4.5, 12.625]));
    expect(pts).toHaveLength(16);
  });

  // The through mortise above is symmetric under a thickness mirror (mouth and floor are both full planes with
  // the same 8 points), so by itself it cannot tell the frame's hand. Beside it a one-sided dado does: the frame
  // (on-edge, 90: X = thickness REVERSED since schema 12) puts thickness u at X = 10 + (1 - u).
  //   mortise mouth thickness 1 -> X = 10; floor thickness 0 -> X = 11 (8 points, centre excluded).
  //   dado (depth 1/4 from max): mouth X = 10; floor thickness .75 -> X = 10.25 (9 points, as the 15-point test).
  // A wrong (unreversed) frame would put the dado's floor at X = 10 + .75 = 10.75 and its mouth at X = 11.
  it('pins the frame beside a through mortise: the dado\'s floor is at X = 10.25 and its mouth at X = 10', () => {
    const pts = cutSnapPoints(posed([{ ...DADO, id: 'm', depth: 1, offset: 12, stopMin: 1, stopMax: 2 }, DADO]));
    expect(pts.filter((p) => p.at[0] === 11)).toHaveLength(8);
    expect(pts.filter((p) => p.at[0] === 10.25)).toHaveLength(9);
    expect(pts.filter((p) => p.at[0] === 10.75)).toHaveLength(0);
    // X = 10 holds both mouths: the mortise's 8 points plus the dado's 6 (its 15 = 8 corners + 6 edge midpoints + 1 face centre, per "offers 15 points for one dado"; 9 on the floor, 6 on the mouth) = 14.
    expect(pts.filter((p) => p.at[0] === 10)).toHaveLength(14);
  });
});

describe('snapPointsFor', () => {
  // About the UNION of the two providers, the only place a coincidence can be seen (fu 128: it sat under cutSnapPoints).
  it('does not de-duplicate a cut point that lands on a board lattice point', () => {
    // depth = thickness/2 puts the rabbet's flush floor corner at thickness
    // 0.5 -> X = 11 - 0.5 = 10.5 (the same either way up), which is also the board's own X midpoint. The board
    // lattice calls that position an edge-mid (thickness at mid); the cut
    // provider calls it a corner (no in-plane mids). Same position, same
    // owner, so the DELTA is identical either way and the move is unaffected
    // — which is the whole of the argument for not de-duplicating (design §9).
    const rabbet: Cut = { ...DADO, offset: 0, width: 2, depth: 0.5, stopMin: 0, stopMax: 0 };
    const b = posed([rabbet]);
    const shared = [10.5, 2, 19]; // length 0 -> Z = 19 (Z reversed)
    const hits = snapPointsFor(b).filter((p) => key(p.at) === key(shared));
    expect(hits).toHaveLength(2);
    expect(new Set(hits.map((p) => p.kind))).toEqual(new Set(['corner', 'edge-mid']));
  });

  it('is exactly boardSnapPoints for a board with no cuts', () => {
    const b = posed([]);
    expect(snapPointsFor(b)).toEqual(boardSnapPoints(b));
    expect(snapPointsFor(b)).toHaveLength(26);
  });

  it('is the box lattice plus the cut points for a dadoed board', () => {
    const b = posed([DADO]);
    expect(snapPointsFor(b)).toHaveLength(26 + 15);
  });

  it('keeps the 26 box points on a board its own cuts consumed', () => {
    // The ghost box IS drawn at the AABB (invariant 21), so the box points
    // still sit on a drawn feature; nothing draws the cut's shoulders.
    const board = posed([
      { id: 'a', face: 'thickness', from: 'min', across: 'width', offset: 0, width: 12, depth: 1, stopMin: 0, stopMax: 0 },
      { id: 'b', face: 'thickness', from: 'min', across: 'width', offset: 12, width: 12, depth: 1, stopMin: 0, stopMax: 0 },
    ]);
    expect(snapPointsFor(board)).toHaveLength(26);
  });
});

let n = 0;
const point = (at: [number, number, number], id = `b${(n += 1)}`): SnapPoint => ({
  kind: 'corner',
  at,
  owner: { type: 'board', id },
});

describe('sameSnapPoint', () => {
  it('treats two nulls as the same', () => {
    expect(sameSnapPoint(null, null)).toBe(true);
  });

  it('treats null and a point as different', () => {
    const p = point([1, 0, 0]);
    expect(sameSnapPoint(p, null)).toBe(false);
    expect(sameSnapPoint(null, p)).toBe(false);
  });

  it('compares by owner, kind and position rather than by reference', () => {
    const a: SnapPoint = { kind: 'corner', at: [1, 2, 3], owner: { type: 'board', id: 'x' } };
    const b: SnapPoint = { kind: 'corner', at: [1, 2, 3], owner: { type: 'board', id: 'x' } };
    expect(a).not.toBe(b);
    expect(sameSnapPoint(a, b)).toBe(true);
  });

  it('separates two points that differ only in kind', () => {
    const a: SnapPoint = { kind: 'corner', at: [1, 2, 3], owner: { type: 'board', id: 'x' } };
    const b: SnapPoint = { ...a, kind: 'face-center' };
    expect(sameSnapPoint(a, b)).toBe(false);
  });

  it('separates two points that differ only in owner', () => {
    const a: SnapPoint = { kind: 'corner', at: [1, 2, 3], owner: { type: 'board', id: 'x' } };
    const b: SnapPoint = { ...a, owner: { type: 'board', id: 'y' } };
    expect(sameSnapPoint(a, b)).toBe(false);
  });

  it('separates two points that differ only in position', () => {
    const a: SnapPoint = { kind: 'corner', at: [1, 2, 3], owner: { type: 'board', id: 'x' } };
    const b: SnapPoint = { ...a, at: [1, 2, 4] };
    expect(sameSnapPoint(a, b)).toBe(false);
  });
});

describe('guideSnapPoints', () => {
  it('yields one candidate per guide, owned by that guide', () => {
    const points = guideSnapPoints([
      { id: 'g1', at: [1, 2, 3] },
      { id: 'g2', at: [-4, 0, 8] },
    ]);
    expect(points).toEqual([
      { kind: 'guide', at: [1, 2, 3], owner: { type: 'guide', id: 'g1' } },
      { kind: 'guide', at: [-4, 0, 8], owner: { type: 'guide', id: 'g2' } },
    ]);
  });

  it('yields nothing for no guides', () => {
    expect(guideSnapPoints([])).toEqual([]);
  });

  // The whole payoff of §2.3: the picker's signature never moved, so the two
  // providers' output concatenates into one array.
  it('concatenates with board candidates into one array', () => {
    const b = board();
    const all = [...boardSnapPoints(b), ...guideSnapPoints([{ id: 'g1', at: [0, 0, 0] }])];
    expect(all).toHaveLength(27);
    expect(all.filter((p) => p.owner.type === 'guide')).toHaveLength(1);
    expect(all.filter((p) => p.owner.type === 'board')).toHaveLength(26);
  });
});

describe('offsetPoint', () => {
  const anchor: [number, number, number] = [0, 0, 0];
  const toward: [number, number, number] = [12, 0, 0];

  it('lands between the two points below the measured distance', () => {
    expect(offsetPoint(anchor, toward, 6)).toEqual([6, 0, 0]);
  });

  it('lands exactly on the target at the measured distance', () => {
    expect(offsetPoint(anchor, toward, 12)).toEqual([12, 0, 0]);
  });

  it('overshoots past the target above the measured distance', () => {
    expect(offsetPoint(anchor, toward, 18)).toEqual([18, 0, 0]);
  });

  it('runs backward from the anchor for a negative distance', () => {
    expect(offsetPoint(anchor, toward, -6)).toEqual([-6, 0, 0]);
  });

  it('places at the anchor for a zero distance', () => {
    expect(offsetPoint(anchor, toward, 0)).toEqual([0, 0, 0]);
  });

  it('normalises a diagonal direction rather than scaling the component-wise delta', () => {
    // A 3-4-5 triangle: the direction is 5 long, so a distance of 5 must land
    // exactly on the target and a distance of 10 exactly twice as far.
    const result = offsetPoint([0, 0, 0], [3, 4, 0], 10);
    expect(result![0]).toBeCloseTo(6, 10);
    expect(result![1]).toBeCloseTo(8, 10);
    expect(result![2]).toBeCloseTo(0, 10);
  });

  it('offsets from a non-zero anchor', () => {
    expect(offsetPoint([10, 2, -5], [10, 2, 5], 4)).toEqual([10, 2, -1]);
  });

  // §1.2 — the case that costs one mouse movement to reach. Normalising a
  // zero vector yields NaN on every component, and NaN coordinates entering
  // the document would pass every downstream check as "a number".
  it('refuses a zero-length direction rather than emitting NaN', () => {
    expect(offsetPoint([1, 2, 3], [1, 2, 3], 6)).toBeNull();
  });

  it('refuses a zero-length direction even at distance zero', () => {
    expect(offsetPoint([1, 2, 3], [1, 2, 3], 0)).toBeNull();
  });

  it('refuses a non-finite distance', () => {
    expect(offsetPoint(anchor, toward, NaN)).toBeNull();
    expect(offsetPoint(anchor, toward, Infinity)).toBeNull();
  });
});

describe('towardFor', () => {
  const anchor: [number, number, number] = [3, 5, 7];

  it('returns a point one inch along each world axis', () => {
    expect(towardFor(anchor, 'x', null)).toEqual([4, 5, 7]);
    expect(towardFor(anchor, 'y', null)).toEqual([3, 6, 7]);
    expect(towardFor(anchor, 'z', null)).toEqual([3, 5, 8]);
  });

  it('falls back to the hover when no axis is locked', () => {
    expect(towardFor(anchor, null, [1, 1, 1])).toEqual([1, 1, 1]);
  });

  it('returns null with neither an axis nor a hover', () => {
    expect(towardFor(anchor, null, null)).toBeNull();
  });

  // §5.1. The lock is a lock: a hover latched before the axis was pressed must
  // not go on supplying a direction the user cannot see and did not choose.
  it('lets the axis win over a hover that is still latched', () => {
    expect(towardFor(anchor, 'z', [99, 99, 99])).toEqual([3, 5, 8]);
  });

  // The anchor is the caller's array and is read all over the app. Mutating it
  // in place would move the anchor itself every time a preview recomputed.
  it('does not mutate the anchor it was given', () => {
    const a: [number, number, number] = [3, 5, 7];
    towardFor(a, 'x', null);
    expect(a).toEqual([3, 5, 7]);
  });
});

describe('towardFor composed with offsetPoint', () => {
  const anchor: [number, number, number] = [2, 0, 0];
  const along = (axis: 'x' | 'y' | 'z', d: number) =>
    offsetPoint(anchor, towardFor(anchor, axis, null)!, d);

  // INVARIANT 25's fourth operation. A guide exists to be snapped TO, so
  // rounding it to 1/16" would move it off the number the user typed while the
  // display rounded to the same string either way (invariant 5).
  it('places an off-grid distance exactly, with no rounding', () => {
    expect(along('y', 0.01)).toEqual([2, 0.01, 0]);
    expect(along('x', 3.5)).toEqual([5.5, 0, 0]);
  });

  it('places a negative distance on the opposite side of the anchor', () => {
    expect(along('x', -3)).toEqual([-1, 0, 0]);
    expect(along('z', -0.25)).toEqual([2, 0, -0.25]);
  });

  // The synthesized `toward` is exactly 1" away, so offsetPoint's
  // zero-length guard is unreachable in axis mode — §4.
  it('never hits offsetPoint zero-length refusal in axis mode', () => {
    expect(along('x', 0)).toEqual([2, 0, 0]);
  });
});

describe('tapeAxisFromKey', () => {
  it('accepts both cases of each axis letter', () => {
    expect(tapeAxisFromKey('x')).toBe('x');
    expect(tapeAxisFromKey('X')).toBe('x');
    expect(tapeAxisFromKey('Y')).toBe('y');
    expect(tapeAxisFromKey('z')).toBe('z');
  });

  it('rejects everything else, including the keys the app already binds', () => {
    for (const key of ['m', 't', 'f', 'Home', 'Escape', 'Enter', '3', '', 'xy']) {
      expect(tapeAxisFromKey(key)).toBeNull();
    }
  });
});

describe('cutSnapPoints — a cut that removes nothing offers nothing (follow-up 178)', () => {
  // `posed` is 24 x 6 x 1. Invariant 16: a snap point must sit on a feature
  // that is actually drawn, and a cut that removes nothing draws nothing.
  it('offers nothing for a cut whose offset sits exactly at the board end', () => {
    expect(cutSnapPoints(posed([{ ...DADO, offset: 24 }]))).toEqual([]);
  });

  it('offers nothing for a cut whose stops cross', () => {
    expect(cutSnapPoints(posed([{ ...DADO, stopMin: 4, stopMax: 3 }]))).toEqual([]);
  });

  it('still offers a live cut\'s points beside one that removes nothing', () => {
    // Two boards, so two owner ids: compare where and what, not whose.
    const strip = (pts: ReturnType<typeof cutSnapPoints>) => pts.map((p) => [p.kind, ...p.at]);
    const live = strip(cutSnapPoints(posed([DADO])));
    const both = strip(cutSnapPoints(posed([DADO, { ...DADO, id: 'c2', offset: 24 }])));
    expect(live).toHaveLength(15);
    expect(both).toEqual(live);
  });
});

describe('an overhanging cut offers the snap points of its clipped box (fu 197)', () => {
  const rabbet = (over: Partial<Cut>): Cut => ({
    id: 'c1', face: 'thickness', from: 'min', across: 'width',
    offset: 0, width: 0.5, depth: 0.25, stopMin: 0, stopMax: 0, ...over,
  });
  const pts = (c: Cut) => {
    const b = createBoard({ cuts: [c] });
    return cutSnapPoints(b)
      .map((p) => JSON.stringify({ kind: p.kind, at: p.at }))
      .sort();
  };

  it('past the MIN end matches its flush twin', () => {
    const over = pts(rabbet({ offset: -0.5, width: 1 }));
    expect(over.length).toBeGreaterThan(0);
    expect(over).toEqual(pts(rabbet({ offset: 0, width: 0.5 })));
  });

  it('past the MAX end matches its flush twin', () => {
    const over = pts(rabbet({ offset: 23.75, width: 1 }));
    expect(over.length).toBeGreaterThan(0);
    expect(over).toEqual(pts(rabbet({ offset: 23.75, width: 0.25 })));
  });
});

describe('an over-deep cut offers the snap points of the depth it removes (fu 197)', () => {
  const dado = (depth: number): Cut => ({
    id: 'c1', face: 'thickness', from: 'min', across: 'width',
    offset: 6, width: 0.75, depth, stopMin: 0, stopMax: 0,
  });
  const pts = (c: Cut) => cutSnapPoints(createBoard({ cuts: [c] }))
    .map((p) => JSON.stringify({ kind: p.kind, at: p.at })).sort();

  it('depth 5 on a 3/4 board matches depth 3/4', () => {
    const over = pts(dado(5));
    expect(over.length).toBeGreaterThan(0);
    expect(over).toEqual(pts(dado(0.75)));
  });
});

describe('snap points on angle cuts (spec §3.6)', () => {
  const rail = () => createBoard({ length: 24, width: 2.5, thickness: 0.75, position: [0, 0, 0], angleCuts: [
    { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [2.5, 2.5]] },
  ] });
  const key = (v: number[]) => v.map((x) => Math.round(x * 1e6) / 1e6).join(',');

  it('withholds the lattice points the miter removed', () => {
    // Flat, turn 0: axisFrame puts length on X, thickness on Y, width on Z.
    const pts = boardSnapPoints(rail()).map((p) => key(p.at));
    const removed = boardSnapPoints({ ...rail(), angleCuts: [] }).filter((p) => !pts.includes(key(p.at)));
    expect(removed.length).toBeGreaterThan(0);
    expect(removed.every((p) => p.at[0] > 21.5 - 1e-9)).toBe(true); // only near the mitered end
  });

  it('offers the short point corners', () => {
    const pts = boardSnapPoints(rail());
    const short = pts.filter((p) => Math.abs(p.at[0] - 21.5) < 1e-9 && p.kind === 'corner');
    expect(short).toHaveLength(2); // top and bottom of the short point
    expect(pts.every((p) => p.owner.type === 'board')).toBe(true);
  });

  it('a part with no angle cuts is unchanged', () => {
    expect(boardSnapPoints(createBoard({}))).toHaveLength(26);
  });

  it('never returns two points on the same spot (non-dyadic position)', () => {
    const position: [number, number, number] = [0.1234567, 0.3333333, 0.7777777];
    const taper = createBoard({ length: 24, width: 2.5, thickness: 0.75, position, angleCuts: [
      { id: 't', kind: 'taper', face: 'width', from: 'min', along: 'length', alongFrom: 'min', points: [[0, 0], [2.5, 1]] },
    ] });
    for (const b of [{ ...rail(), position }, taper]) {
      const pts = boardSnapPoints(b);
      for (let i = 0; i < pts.length; i += 1) {
        for (let j = i + 1; j < pts.length; j += 1) {
          expect(pts[i]!.at.some((v, k) => Math.abs(v - pts[j]!.at[k]!) > 1e-6)).toBe(true);
        }
      }
    }
  });

  it('a rectangular cut inside the angle cut\'s removed wedge offers no cut points', () => {
    const dado: Cut = { id: 'c1', face: 'thickness', from: 'min', across: 'width', offset: 22.5, width: 0.75, depth: 0.5, stopMin: 0, stopMax: 0 };
    const without = cutSnapPoints({ ...rail(), cuts: [dado], angleCuts: [] });
    const withAngle = cutSnapPoints({ ...rail(), cuts: [dado] });
    expect(without.length).toBeGreaterThan(withAngle.length);
    // The miter keeps length <= 24 - width (world x <= 24 - z here).
    expect(withAngle.every((p) => p.at[0] <= 24 - p.at[2] + 1e-9)).toBe(true);
  });
});

describe('hole centres (holes spec §3.5)', () => {
  const centred = { id: 'h1', face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 0.375, along: 'length' as const, alongFrom: 'min' as const, station: 12, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 2.75 };
  const b = createBoard({ id: 'p', length: 24, width: 5.5, thickness: 0.75, holes: [centred] });
  it('adds the centre on the entry face, once, and withholds nothing else on a plain part', () => {
    const pts = boardSnapPoints(b);
    const at = pts.filter((p) => p.at.every((v, i) => Math.abs(v - [12, 0.75, 2.75][i]!) < 1e-9));
    expect(at).toHaveLength(1);
    expect(at[0]!.owner).toEqual({ type: 'board', id: 'p' });
    expect(pts).toHaveLength(26);   // the face-centre lattice point is in the mouth: withheld, replaced by the centre
  });
  it('a through hole adds its exit centre too', () => {
    const pts = boardSnapPoints({ ...b, holes: [{ ...centred, depth: 'through' as const }] });
    expect(pts.some((p) => p.at.every((v, i) => Math.abs(v - [12, 0, 2.75][i]!) < 1e-9))).toBe(true);
    expect(pts).toHaveLength(26);
  });
  it('an off-centre hole adds its centre and withholds nothing', () => {
    const pts = boardSnapPoints({ ...b, holes: [{ ...centred, station: 5 }] });
    expect(pts).toHaveLength(27);
  });
  // docs/module-map.md's snapPoints.ts per-file rule: local→world is position[axis] + toWorldOffset(local[axisFrame[axis].dim]); a
  // centre-relative mapping is off by half the part, plausibly — so pin rotated, non-flat poses (final review 5).
  // The hole: entry on the thickness max face, 5" along the length from its min end, 1-1/2" in from the width min side,
  // so its board-local centre is (length 5, width 1-1/2, thickness 3/4) on a 24 × 5-1/2 × 3/4 part whose min corner is
  // (10, 2, 20). Each expectation is worked by hand from geometry.ts' turn table (horizontalOf drops the up dimension
  // from length, width, thickness; on-edge then reverses thickness, fu 215); a reversed axis maps u to dim − u.
  const posed = (posture: Posture, rotation: Rotation) => createBoard({ id: 'p', length: 24, width: 5.5, thickness: 0.75,
    posture, rotation, position: [10, 2, 20], holes: [{ ...centred, station: 5, inset: 1.5 }] });
  it.each([
    // upright (up: length; horizontals width, thickness), 90: X = thickness, Y = length, Z = width reversed
    //   → X 10 + 0.75, Y 2 + 5, Z 20 + (5.5 − 1.5)
    ['upright', 90, [10.75, 7, 24]],
    // upright 270: X = thickness reversed, Y = length, Z = width → X 10 + (0.75 − 0.75), Y 2 + 5, Z 20 + 1.5
    ['upright', 270, [10, 7, 21.5]],
    // on-edge (up: width; horizontals length, thickness), 90: the table gives X = thickness not reversed, and on-edge
    //   flips it to reversed; Y = width; Z = length reversed → X 10 + (0.75 − 0.75), Y 2 + 1.5, Z 20 + (24 − 5)
    ['on-edge', 90, [10, 3.5, 39]],
    // on-edge 270: the table gives thickness reversed, on-edge flips it to NOT reversed; Z = length
    //   → X 10 + 0.75, Y 2 + 1.5, Z 20 + 5
    ['on-edge', 270, [10.75, 3.5, 25]],
  ] as const)('%s at turn %i puts the centre at the hand-mapped world point', (posture, rotation, want) => {
    const pts = boardSnapPoints(posed(posture, rotation));
    const at = pts.filter((p) => p.at.every((v, i) => Math.abs(v - want[i]!) < 1e-9));
    expect(at).toHaveLength(1);
    expect(at[0]!.kind).toBe('face-center');
  });
  it('the mouth withholds a lattice point the centre does not coincide with', () => {
    // Station 12.05: the face-centre lattice point (12, 0.75, 2.75) is inside the 0.125 radius but is not the centre.
    const pts = boardSnapPoints({ ...b, holes: [{ ...centred, station: 12.05 }] });
    expect(pts.some((p) => p.at.every((v, i) => Math.abs(v - [12, 0.75, 2.75][i]!) < 1e-9))).toBe(false);
    expect(pts.some((p) => p.at.every((v, i) => Math.abs(v - [12.05, 0.75, 2.75][i]!) < 1e-9))).toBe(true);
    expect(pts).toHaveLength(26);
  });
});

describe('a counterbore\'s floor centre (counterbores spec §6.2)', () => {
  const row = { id: 'h1', face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 'through' as const, along: 'length' as const,
    alongFrom: 'min' as const, station: 12, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 2.75 };
  const mk = (over: Partial<HoleRow>) => createBoard({ id: 'p', length: 24, width: 5.5, thickness: 0.75, holes: [{ ...row, ...over } as HoleRow] });
  const near = (pts: ReturnType<typeof boardSnapPoints>, at: number[]) => pts.filter((p) => p.at.every((v, i) => Math.abs(v - at[i]!) < 1e-9));
  it('adds the floor centre headDepth below the mouth centre, hole-owned like the others', () => {
    const plain = boardSnapPoints(mk({}));
    const pts = boardSnapPoints(mk({ head: 'counterbore', headDiameter: 0.5, headDepth: 0.25 }));
    expect(pts).toHaveLength(plain.length + 1);
    const f = near(pts, [12, 0.5, 2.75]);
    expect(f).toHaveLength(1);
    expect(f[0]!.kind).toBe('face-center');
    expect(f[0]!.owner).toEqual({ type: 'board', id: 'p' });
    expect(near(pts, [12, 0.75, 2.75])).toHaveLength(1);   // the mouth centre stays
  });
  it('a head as deep as the part has no floor to mark', () => {
    const plain = boardSnapPoints(mk({}));
    for (const headDepth of [0.75, 0.8]) expect(boardSnapPoints(mk({ head: 'counterbore', headDiameter: 0.5, headDepth }))).toEqual(plain);
  });
  it('a countersink and a headless hole yield the same points', () => {
    const plain = boardSnapPoints(mk({}));
    expect(boardSnapPoints(mk({ head: 'countersink', headDiameter: 0.5, headAngle: 90 }))).toEqual(plain);
  });
});

describe('a tilted bore\'s exit centre (angled holes spec §8)', () => {
  // 20° toward +length from the top face: the bit (tan 20°, 0, −1) board-local meets the bottom face 3/4·tan 20° along.
  const T20 = Math.tan((20 * Math.PI) / 180);
  const row = { id: 'h1', face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 'through' as const, along: 'length' as const, alongFrom: 'min' as const, station: 5, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 1.5, tiltAlong: T20 };
  const near = (pts: BoardSnapPoint[], at: readonly number[], tol: number) => pts.filter((p) => p.at.every((v, i) => Math.abs(v - at[i]!) <= tol));
  it('is where the bit\'s line meets the exit face, not straight below the mouth', () => {
    const b = createBoard({ id: 'p', length: 24, width: 5.5, thickness: 0.75, holes: [row] });
    const pts = boardSnapPoints(b);
    expect(near(pts, [5, 0.75, 1.5], 1e-12)).toHaveLength(1);                 // the mouth centre
    expect(near(pts, [5 + 0.75 * T20, 0, 1.5], 1e-12)).toHaveLength(1);       // the exit centre
    expect(near(pts, [5, 0, 1.5], 1e-9)).toHaveLength(0);
  });
  it('maps through the lean on a leaning part', () => {
    const T12 = slopeOf(12);
    const plain = createBoard({ length: 28, width: 1.5, thickness: 1.5, posture: 'upright', rotation: 90, position: [3, 1, -2],
      holes: [{ ...row, station: 10, inset: 0.75 }] });
    const b: Board = { ...plain, lean: { x: T12, z: 0, face: chooseFace(plain, T12, 0) } };
    const exit = toWorld(plain, { length: 10 + 1.5 * T20, width: 0.75, thickness: 0 });
    const want = leanMap(b)!.apply(exit);
    expect(near(boardSnapPoints(b), want, 1e-12)).toHaveLength(1);
    expect(near(boardSnapPoints(plain), exit, 1e-12)).toHaveLength(1);
  });
});

describe('curve snap points (curves spec §3.5, P5)', () => {
  const apron = createBoard({ id: 'p', length: 30, width: 5, thickness: 0.75, curves: [ARCH] });
  const has = (pts: BoardSnapPoint[], at: number[], kind?: string) => pts.some((p) => (!kind || p.kind === kind) && p.at.every((v, i) => Math.abs(v - at[i]!) <= 1e-9));
  it('arc ends (corner) and crown (edge-mid) on both faces; the arched edge\'s middle is withheld (P3)', () => {
    const pts = boardSnapPoints(apron);
    for (const y of [0, 0.75]) {
      expect(has(pts, [3, y, 0], 'corner')).toBe(true);
      expect(has(pts, [27, y, 0], 'corner')).toBe(true);
      expect(has(pts, [15, y, 1.5], 'edge-mid')).toBe(true);
      expect(has(pts, [15, y, 0])).toBe(false);
    }
  });
  it('a centre off the face is not offered; a corner\'s centre is, as face-center, and the rounded-off corner is withheld', () => {
    expect(boardSnapPoints(apron).some((p) => p.at[2]! < -1)).toBe(false);
    const top = createBoard({ id: 't', length: 36, width: 20, thickness: 0.75, curves: [{ ...CORNER, uFrom: 'min' }] });
    const pts = boardSnapPoints(top);
    expect(has(pts, [2, 0.75, 2], 'face-center')).toBe(true);
    expect(has(pts, [0, 0.75, 0])).toBe(false);
  });
});

describe('stopped profile snap points (profile runs a2, P17)', () => {
  const shelf = (over: object) => createBoard({
    id: 's', length: 30, width: 10, thickness: 0.75,
    profiles: [{ id: 'p', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { start: { side: { across: 'width', from: 'max' }, ...over }, end: { side: { across: 'width', from: 'max' }, from: 'max', at: 3 } } } as never],
  });
  const has = (pts: BoardSnapPoint[], at: number[], kind?: string) => pts.some((p) => (!kind || p.kind === kind) && p.at.every((v, i) => Math.abs(v - at[i]!) <= 1e-9));
  const onFace = (pts: BoardSnapPoint[], x: number) => pts.filter((p) => Math.abs(p.at[0]! - x) <= 1e-9 && p.kind !== 'guide');
  it('a stopped roundover marks its arc ends on the stop planes, and none on the end faces', () => {
    const b = shelf({ from: 'min', at: 3 });
    const pts = boardSnapPoints(b);
    // arc ends: (s=0.25, t=0) -> width 9.75 on the top face; (s=0, t=0.25) -> width 10 at thickness 0.5.
    for (const x of [3, 27]) {
      expect(has(pts, [x, 0.75, 9.75], 'corner')).toBe(true);
      expect(has(pts, [x, 0.5, 10], 'corner')).toBe(true);
    }
    for (const x of [0, 30]) expect(has(pts, [x, 0.75, 9.75]) || has(pts, [x, 0.5, 10])).toBe(false);
    expect(onFace(pts, 0).every((p) => p.kind === 'corner' || p.kind === 'edge-mid' || p.kind === 'face-center')).toBe(true);
  });
  it('a half-stopped profile (start through min) keeps its end-face marks at length 0 only', () => {
    const pts = boardSnapPoints(shelf({ through: 'min' }));
    expect(has(pts, [0, 0.75, 9.75], 'corner')).toBe(true);
    expect(has(pts, [0, 0.5, 10], 'corner')).toBe(true);
    expect(has(pts, [30, 0.75, 9.75]) || has(pts, [30, 0.5, 10])).toBe(false);
    expect(has(pts, [27, 0.75, 9.75], 'corner')).toBe(true);
  });
  it('a stopped bullnose keeps the lattice edge-mid on its arc (inv 16, P3)', () => {
    const b = createBoard({
      id: 's', length: 30, width: 10, thickness: 0.75,
      profiles: [{ id: 'p', face: 'max', kind: 'roundover', size: 0.375, fillet: 0, facing: 'face', run: { start: { side: { across: 'width', from: 'max' }, from: 'min', at: 3 }, end: { side: { across: 'width', from: 'max' }, from: 'max', at: 3 } } } as never],
    });
    expect(has(boardSnapPoints(b), [15, 0.375, 10])).toBe(true);
  });
});

describe('snap points of a leaning part (splayed legs spec §6.1 R1, §6.2)', () => {
  const T12 = slopeOf(12);
  const T8 = slopeOf(8);
  /** A foot miter (`face 'length'`, from 'min': the floor end of an upright part): kept wood is length ≥ width. */
  const FOOT: AngleCut = { id: 'f', kind: 'miter', face: 'length', from: 'min', along: 'width', alongFrom: 'min', points: [[0, 0], [1.5, 1.5]] };
  const leg = (extra: Partial<Board> = {}): Board => {
    const b = createBoard({ length: 28, width: 1.5, thickness: 1.5, posture: 'upright', rotation: 90, position: [3, 1, -2], ...extra });
    return { ...b, lean: { x: T12, z: T8, face: chooseFace(b, T12, T8) } };
  };
  const unleaned = (b: Board): Board => { const { lean: _lean, ...flat } = b; return flat; };
  const expectNear = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => expect(Math.abs(v - b[i]!)).toBeLessThan(1e-12));

  it('the 26 lattice points are the leanMap images of the unleaned lattice', () => {
    const b = leg();
    const m = leanMap(b)!;
    const got = boardSnapPoints(b);
    const want = boardSnapPoints(unleaned(b));
    expect(got).toHaveLength(26);
    got.forEach((p, i) => { expect(p.kind).toBe(want[i]!.kind); expectNear(p.at, m.apply(want[i]!.at)); });
  });

  it('a foot corner snap point is apply(corner), and toWorld composes the lean', () => {
    const b = leg();
    const m = leanMap(b)!;
    const corner = m.apply(toWorld(unleaned(b), { length: 0, width: 0, thickness: 0 }));
    expectNear(toWorld(b, { length: 0, width: 0, thickness: 0 }), corner);
    expect(boardSnapPoints(b).some((p) => p.kind === 'corner' && p.at.every((v, i) => Math.abs(v - corner[i]!) < 1e-12))).toBe(true);
  });

  it('a mitered foot: every point (lattice and sloped corners) is the image of the unleaned set', () => {
    const b = leg({ angleCuts: [FOOT] });
    const m = leanMap(b)!;
    const got = boardSnapPoints(b);
    const want = boardSnapPoints(unleaned(b));
    expect(got.length).toBe(want.length);
    expect(got.length).toBeLessThan(26 + 8); // the miter withheld lattice points
    got.forEach((p, i) => { expect(p.kind).toBe(want[i]!.kind); expectNear(p.at, m.apply(want[i]!.at)); });
  });

  it('cut points compose the lean too', () => {
    const cut: Cut = { id: 'c', face: 'thickness', from: 'min', across: 'width', offset: 10, width: 2, depth: 0.5, stopMin: 0, stopMax: 0 };
    const b = leg({ cuts: [cut] });
    const m = leanMap(b)!;
    const got = cutSnapPoints(b);
    const want = cutSnapPoints(unleaned(b));
    expect(got.length).toBeGreaterThan(0);
    got.forEach((p, i) => expectNear(p.at, m.apply(want[i]!.at)));
  });

  it('stockProbe round trip: a world point on a leaning part\'s face probes as stock (fromWorld)', () => {
    const b = leg({ angleCuts: [FOOT] });
    const probe = stockProbe(b);
    // On the foot's sloped face (length = width), interior through the thickness.
    const onFace: Point = { length: 0.75, width: 0.75, thickness: 0.75 };
    const w = toWorld(b, onFace);
    const back = fromWorld(b, w);
    expectNear([back.length, back.width, back.thickness], [0.75, 0.75, 0.75]);
    expect(probe(back)).toBe(true);
    // In the miter's waste, it is air.
    expect(probe(fromWorld(b, toWorld(b, { length: 0.5, width: 1, thickness: 0.75 })))).toBe(false);
    // On a plain part fromWorld is today's fromWorldOffset arithmetic, exactly.
    const plain = unleaned(b);
    const p = toWorld(plain, { length: 7, width: 0.25, thickness: 1.5 });
    expect(fromWorld(plain, p)).toEqual({ length: 7, width: 0.25, thickness: 1.5 });
  });
});

describe('round tenon snap points (round tenons spec §7)', () => {
  // A 2 x 2 x 20 leg (flat, turn 0) with a 1" tenon 3" long at its max end.
  const tenon = (over: Partial<RoundTenon> = {}): RoundTenon => ({ id: 't', end: 'max', diameter: 1, length: 3, ...over });
  const leg = (extra: Partial<Board> = {}) => createBoard({ id: 'leg', name: 'Leg', length: 20, width: 2, thickness: 2, position: [1, 2, 3], ...extra });
  /** A top miter (along the width): depth 0.25 at width 0 to 0.75 at width 2. */
  const TOP: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0.25], [2, 0.75]] };
  const key = (p: SnapPoint) => p.at.join(',');
  const has = (pts: SnapPoint[], at: readonly number[]) => pts.filter((p) => p.at.every((v, i) => Math.abs(v - at[i]!) <= 1e-9));
  /** The points of `got` not in `base` (by distance), sorted. */
  const sorted = (ats: readonly (readonly number[])[]) => [...ats].map((a) => [...a]).sort((p, q) => p[0]! - q[0]! || p[1]! - q[1]! || p[2]! - q[2]!);
  const added = (got: SnapPoint[], base: SnapPoint[]) =>
    sorted(got.filter((p) => !base.some((q) => q.at.every((v, i) => Math.abs(v - p.at[i]!) <= 1e-9))).map((p) => p.at));
  /** Where the axis (width W/2, thickness T/2) meets the miter's plane, solved from `keptHalfSpace` (not from the tenon code). */
  const onMiter = (b: Board, c: AngleCut) => {
    const h = keptHalfSpace(b, c)!;
    return -(h.d + h.n[1] * b.width / 2 + h.n[2] * b.thickness / 2) / h.n[0];
  };

  it('a square end: the shoulder ring\'s centre is added; the tip centre is the end face\'s own centre', () => {
    const b = leg({ tenons: [tenon()] });
    const got = boardSnapPoints(b);
    const plain = boardSnapPoints(leg());
    const shoulder = toWorld(b, { length: 17, width: 1, thickness: 1 });
    const tip = toWorld(b, { length: 20, width: 1, thickness: 1 });
    expect(has(got, shoulder).map((p) => p.kind)).toEqual(['face-center']);
    expect(has(got, tip).map((p) => p.kind)).toEqual(['face-center']);
    // Nothing else is added (the ruling: the view curves' ring points are not snap points); the end face's 8 lattice
    // points out in the waste are withheld.
    expect(got.filter((p) => !plain.some((q) => key(q) === key(p))).map(key)).toEqual([key({ ...got[0]!, at: shoulder })]);
    expect(plain.filter((p) => !got.some((q) => key(q) === key(p)))).toHaveLength(8);
  });

  it('a min-end tenon: the shoulder centre at its length', () => {
    const b = leg({ tenons: [tenon({ end: 'min', length: 2.5 })] });
    expect(has(boardSnapPoints(b), toWorld(b, { length: 2.5, width: 1, thickness: 1 })).map((p) => p.kind)).toEqual(['face-center']);
  });

  it('a mitered tip: the tip centre ON the miter, on the axis, and the shoulder centre the tenon\'s length inward', () => {
    const b = leg({ angleCuts: [TOP], tenons: [tenon()] });
    const x = onMiter(b, TOP);
    expect(x).toBeCloseTo(19.5, 12);
    const got = boardSnapPoints(b);
    const tip = toWorld(b, { length: x, width: 1, thickness: 1 });
    const shoulder = toWorld(b, { length: x - 3, width: 1, thickness: 1 });
    expect(has(got, tip).map((p) => p.kind)).toEqual(['face-center']);
    expect(has(got, shoulder).map((p) => p.kind)).toEqual(['face-center']);
    // Nothing else is added (fix round 1): the tip's outline on the miter is the tenon's ring, so its chord vertices are
    // not the sloped face's corners (ruling T4b).
    expect(added(got, boardSnapPoints(leg({ angleCuts: [TOP] })))).toEqual(sorted([tip, shoulder]));
  });

  it('a levelled leaning leg (the stool\'s): both centres through the lean', () => {
    const fr = stoolLegs()[0]!;
    const b: Board = { ...fr, tenons: [tenon({ diameter: 0.75, length: 1.5 })] };
    const miter = b.angleCuts.find((c) => c.from === 'max')!;
    const x = onMiter(b, miter);
    const got = boardSnapPoints(b);
    const c = { width: b.width / 2, thickness: b.thickness / 2 };
    const tip = toWorld(b, { length: x, ...c });
    const shoulder = toWorld(b, { length: x - 1.5, ...c });
    expect(has(got, tip).map((p) => p.kind)).toEqual(['face-center']);
    expect(has(got, shoulder).map((p) => p.kind)).toEqual(['face-center']);
    expect(added(got, boardSnapPoints(fr))).toEqual(sorted([tip, shoulder]));   // nothing else (fix round 1)
  });

  it('a FAULTED tenon builds nothing, so it adds no point', () => {
    expect(boardSnapPoints(leg({ tenons: [tenon({ diameter: 2 })] }))).toEqual(boardSnapPoints(leg()));   // too wide
    // A bore well clear of the zone, so the part takes the feature path rather than the plain lattice's early return.
    const bore = { id: 'h', face: 'width' as const, from: 'min' as const, diameter: 0.5, depth: 'through' as const, along: 'length' as const,
      alongFrom: 'min' as const, station: 5, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 1 };
    expect(boardSnapPoints(leg({ holes: [bore], tenons: [tenon({ diameter: 2 })] }))).toEqual(boardSnapPoints(leg({ holes: [bore] })));
  });
});

describe('mortises: snap points and the stock probe (apron tenons spec §5.2, Task 4)', () => {
  // A 24 × 6 × 1 board at [10, 2, -5] (flat: length X, thickness Y, width Z), a 2 × 0.5 mortise 0.75 deep from the top face.
  const MT = { id: 'm', face: 'thickness' as const, from: 'max' as const, along: 'length' as const, alongFrom: 'min' as const, station: 7, acrossFrom: 'min' as const, inset: 2, long: 2, short: 0.5, depth: 0.75 };
  const b = board({ mortises: [MT] });
  const has = (at: readonly number[], kind?: string) =>
    boardSnapPoints(b).some((p) => (kind === undefined || p.kind === kind) && p.at.every((v, i) => Math.abs(v - at[i]!) < 1e-9));
  it('snap points include the mouth\'s corners and its centre', () => {
    // The mouth: length 6 … 8, width 1.75 … 2.25 on the top face (thickness 1) → world x 16 … 18, z −3.25 … −2.75, y 3.
    for (const x of [16, 18]) for (const z of [-3.25, -2.75]) expect(has([x, 3, z], 'corner'), `${x},${z}`).toBe(true);
    expect(has([17, 3, -3], 'face-center')).toBe(true);
  });
  it('a tilted, twisted mortise offers its mouth\'s own four corners (mortiseFrame\'s)', () => {
    const tw = { ...MT, tiltAlong: 0.2, tiltAcross: -0.1, twist: 0.3 };
    const t = board({ mortises: [tw] });
    const pts = boardSnapPoints(t);
    for (const c of mortiseFrame(t, tw).mouth) {
      const at = toWorld(t, { length: c[0], width: c[1], thickness: c[2] });
      expect(pts.some((p) => p.kind === 'corner' && p.at.every((v, i) => Math.abs(v - at[i]!) < 1e-9))).toBe(true);
    }
  });
  it('stockProbe reads air inside a mortise, its mouth included, and wood beside it', () => {
    const probe = stockProbe(b);
    expect(probe({ length: 7, width: 2, thickness: 0.5 })).toBe(false);    // inside
    expect(probe({ length: 7, width: 2, thickness: 1 })).toBe(false);      // on the mouth: air (holes' rule)
    expect(probe({ length: 7, width: 3, thickness: 1 })).toBe(true);       // beside it, on the face
    expect(probe({ length: 7, width: 2, thickness: 0.1 })).toBe(true);     // below its bottom
    // A mortise-free board is wood there.
    expect(stockProbe(board())({ length: 7, width: 2, thickness: 1 })).toBe(true);
  });
});

describe('a stepped mortise: snap points and the stock probe (haunched tenons spec §7.2)', () => {
  // The blind fixture's mortise (length 6 … 8 from the top face) stepped 1" further along +length, 1/2" deep.
  const MT = { id: 'm', face: 'thickness' as const, from: 'max' as const, along: 'length' as const, alongFrom: 'min' as const, station: 7, acrossFrom: 'min' as const, inset: 2, long: 2, short: 0.5, depth: 0.75, haunchSide: 'max' as const, haunchLong: 1, haunchDepth: 0.5 };
  const b = board({ mortises: [MT] });
  const pts = boardSnapPoints(b);
  const has = (at: readonly number[], kind?: string) => pts.some((p) => (kind === undefined || p.kind === kind) && p.at.every((v, i) => Math.abs(v - at[i]!) < 1e-9));
  it('offers the step mouth\'s two outer corners beside the main mouth\'s, and nothing inside the shared edge', () => {
    // The step's outer end: length 9 → world x 19.
    for (const z of [-3.25, -2.75]) expect(has([19, 3, z], 'corner'), `${z}`).toBe(true);
    for (const x of [16, 18]) for (const z of [-3.25, -2.75]) expect(has([x, 3, z], 'corner')).toBe(true);
    // The shared edge (x 18, z −3.25 … −2.75): only its two ends.
    expect(pts.some((p) => Math.abs(p.at[0] - 18) < 1e-9 && Math.abs(p.at[1] - 3) < 1e-9 && p.at[2] > -3.25 + 1e-9 && p.at[2] < -2.75 - 1e-9)).toBe(false);
  });
  it('the probe reads the step as air (the shared face\'s interior above its floor included), wood below the step\'s floor', () => {
    const probe = stockProbe(b);
    expect(probe({ length: 8.5, width: 2, thickness: 0.75 })).toBe(false);
    expect(probe({ length: 8.5, width: 2, thickness: 1 })).toBe(false);     // on the mouth's plane over the step
    expect(probe({ length: 8, width: 2, thickness: 0.75 })).toBe(false);    // the shared face, above the step's floor
    expect(probe({ length: 8.5, width: 2, thickness: 0.4 })).toBe(true);    // below the step's floor
    expect(probe({ length: 9.5, width: 2, thickness: 0.75 })).toBe(true);   // past its outer end
    expect(stockProbe(board({ mortises: [{ ...MT, haunchSide: undefined, haunchLong: undefined, haunchDepth: undefined } as never] }))({ length: 8.5, width: 2, thickness: 0.75 })).toBe(true);
  });
});

describe('rect tenons: waste is air, the tenon\'s corners are offered (Task 4 review fix 2)', () => {
  const T = (end: 'min' | 'max'): RectTenon => ({ id: `t-${end}`, end, length: 1, width: 2.5, widthFrom: 'min', widthInset: 0.75, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 });
  // A 20 × 4 × 0.75 apron at [10, 2, -5], flat (length X, thickness Y, width Z), a centred tenon on each end.
  const apron = board({ length: 20, width: 4, thickness: 0.75, rectTenons: [T('min'), T('max')] });
  const atOf = (b: Board, p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
  const offered = (b: Board, at: readonly number[], kind?: string) =>
    boardSnapPoints(b).some((p) => (kind === undefined || p.kind === kind) && p.at.every((v, i) => Math.abs(v - at[i]!) < 1e-9));
  /** Every offered point sits on the stock (inv 16), judged board-locally by the probe; none is a hole's centre here. */
  const allOnStock = (b: Board) => {
    const probe = stockProbe(b);
    for (const p of boardSnapPoints(b)) {
      const l = fromWorld(b, p.at);
      expect(probe(l), `${p.kind} ${p.at}`).toBe(true);
    }
  };
  it('stockProbe reads the waste past the shoulder as air; the tenon and the shoulder face are wood', () => {
    const probe = stockProbe(apron);
    expect(probe({ length: 0.5, width: 0.2, thickness: 0.1 })).toBe(false);    // waste, below and beside the tenon
    expect(probe({ length: 0, width: 0, thickness: 0 })).toBe(false);           // the old end-face corner
    expect(probe({ length: 0.5, width: 2, thickness: 0.375 })).toBe(true);      // in the tenon
    expect(probe({ length: 0.5, width: 0.75, thickness: 0.25 })).toBe(true);    // on its edge
    expect(probe({ length: 1, width: 0.2, thickness: 0.1 })).toBe(true);        // on the shoulder face
    expect(probe({ length: 1.5, width: 0.2, thickness: 0.1 })).toBe(true);      // the stock
    expect(stockProbe(board({ length: 20, width: 4, thickness: 0.75 }))({ length: 0.5, width: 0.2, thickness: 0.1 })).toBe(true);
  });
  it('a square-ended tenoned apron: no point in the waste, every tenon corner and shoulder corner offered', () => {
    allOnStock(apron);
    expect(offered(apron, atOf(apron, [0, 0, 0]))).toBe(false);
    expect(offered(apron, atOf(apron, [0, 4, 0.75]))).toBe(false);
    for (const t of apron.rectTenons!) for (const c of rectTenonCorners(apron, t)) expect(offered(apron, atOf(apron, c), 'corner'), `${c}`).toBe(true);
    // The tip's centre (the end face's lattice centre) is on the tip: still offered.
    expect(offered(apron, atOf(apron, [0, 2, 0.375]))).toBe(true);
  });
  it('the stool\'s apron, its ends compound miters: no point in the waste, the tenons\' corners offered', () => {
    const doc = squareStoolDocument();
    const ids = ['Front right', 'Front left'].map((n) => worldParts(doc).find((x) => x.name === n)!.id) as [string, string];
    const p = apronPlan(doc, ids, { top: 16, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 5 / 16, apronDepth: 1 });
    if (typeof p === 'string') throw new Error(p);
    const t = (end: RectTenon['end']): RectTenon => ({ id: `s-${end}`, end, length: 1, width: 2.25, widthFrom: 'max', widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.125 });
    const a = { ...p.apron, holes: [], rectTenons: [t('min'), t('max')] };
    expect(builtRectTenons(a)).toHaveLength(2);
    allOnStock(a);
    for (const x of a.rectTenons) for (const c of rectTenonCorners(a, x)) expect(offered(a, atOf(a, c), 'corner'), `${c}`).toBe(true);
  });
  // fu 762: a haunch strip's corners were not offered (fewer snaps, never a wrong one); now they are, each a drawn body vertex.
  it('a haunched tenon offers its strip\'s eight corners, each on the stock and a vertex of the drawn bodies (fu 762)', () => {
    for (const haunchFrom of ['min', 'max'] as const) for (const haunchInset of [0, 0.25]) {
      const h = (end: 'min' | 'max'): RectTenon => ({ ...T(end), haunchFrom, haunchInset, haunchLength: 0.375 });
      const b = board({ length: 20, width: 4, thickness: 0.75, rectTenons: [h('min'), h('max')] });
      expect(builtRectTenons(b), `${haunchFrom} ${haunchInset}`).toHaveLength(2);
      allOnStock(b);
      const verts = partGeometry(b).bodies.flatMap((body) => body.faces.flatMap((f) => f.verts));
      for (const t of b.rectTenons!) {
        const cs = haunchCorners(b, t);
        expect(cs).toHaveLength(8);
        for (const c of cs) {
          expect(offered(b, atOf(b, c), 'corner'), `${haunchFrom} ${haunchInset} ${t.end} ${c}`).toBe(true);
          expect(verts.some((v) => v.every((x, i) => Math.abs(x - c[i]!) < 1e-9)), `vertex ${t.end} ${c}`).toBe(true);
        }
      }
    }
    // A tenon without a haunch has none.
    expect(haunchCorners(apron, T('min'))).toEqual([]);
  });
  it('final review item 2: a wedge kerf is air to stockProbe, its slabs, walls and bottom wood; no tip snap in a kerf', () => {
    const kerfed = (n: 1 | 2 | 3) => board({ length: 20, width: 4, thickness: 0.75,
      rectTenons: [T('min'), T('max')].map((t) => ({ ...t, wedges: n, wedgeDepth: 0.75, wedgeKerf: 1 / 16 })) });
    const one = kerfed(1);
    expect(builtRectTenons(one)).toHaveLength(2);
    const probe = stockProbe(one);
    // The min tenon: section width 0.75 … 3.25, its one kerf centred at 2, the kerf bottom at length 0.75.
    expect(probe({ length: 0.25, width: 2, thickness: 0.375 })).toBe(false);            // mid-kerf: air
    expect(probe({ length: 19.75, width: 2, thickness: 0.375 })).toBe(false);           // the max end's kerf too
    expect(probe({ length: 0.25, width: 1.4, thickness: 0.375 })).toBe(true);           // mid-slab: wood
    expect(probe({ length: 0.25, width: 2 - 1 / 32, thickness: 0.375 })).toBe(true);    // the kerf wall (closed)
    expect(probe({ length: 0.75, width: 2, thickness: 0.375 })).toBe(true);             // the kerf bottom (closed)
    expect(probe({ length: 0.9, width: 2, thickness: 0.375 })).toBe(true);              // below the kerf: the tenon's root
    // The tip face's lattice centre sits in the kerf with 1 or 3 kerfs (the middle one centred): not offered; with 2, on a slab.
    for (const n of [1, 3] as const) {
      const b = kerfed(n);
      allOnStock(b);
      expect(offered(b, atOf(b, [0, 2, 0.375])), `${n} kerfs`).toBe(false);
      expect(offered(b, atOf(b, [20, 2, 0.375])), `${n} kerfs`).toBe(false);
    }
    const two = kerfed(2);
    allOnStock(two);
    expect(offered(two, atOf(two, [0, 2, 0.375]))).toBe(true);
  });
  it('a line through the waste meets nothing; one through the tenon meets its two faces', () => {
    // World: the min tenon spans x 10 … 11, y 2.25 … 2.5, z −4.25 … −1.75.
    expect(lineFaceHits({ id: 'L', at: [10.5, 0, -4.8], axis: 'y' }, apron)).toEqual([]);
    expect(lineFaceHits({ id: 'L', at: [10.5, 0, -3], axis: 'y' }, apron).map((h) => h.at[1])).toEqual([2.25, 2.5]);
  });
});

describe('a faulted mortise\'s mouth snaps sit on the stock (Task 4 review fix 4, inv 16)', () => {
  it('off the flat across an end miter: corners clipped to the miter\'s line, the centre only on the stock', () => {
    const MT = { id: 'm', face: 'thickness' as const, from: 'max' as const, along: 'length' as const, alongFrom: 'min' as const, station: 18.75, acrossFrom: 'min' as const, inset: 3, long: 2, short: 0.5, depth: 1 };
    const b0 = board({ length: 20, width: 6, thickness: 1.5, position: [0, 0, 0], mortises: [MT] });
    const b = { ...b0, angleCuts: [{ id: 'e', kind: 'miter' as const, face: 'length' as const, from: 'max' as const, along: 'thickness' as const, alongFrom: 'min' as const, points: [[0, 0], [1.5, 1.5]] as [[number, number], [number, number]] }] };
    const probe = stockProbe(b);
    const mouthPts = boardSnapPoints(b).filter((p) => Math.abs(p.at[1] - 1.5) < 1e-9 && p.at[2] > 2.75 - 1e-9 && p.at[2] < 3.25 + 1e-9 && p.at[0] > 17);
    // The mouth's own corners at length 17.75, and the clipped ends on the miter's line at 18.5; nothing past it.
    expect(mouthPts.some((p) => Math.abs(p.at[0] - 18.5) < 1e-9 && Math.abs(p.at[2] - 2.75) < 1e-9)).toBe(true);
    expect(mouthPts.some((p) => Math.abs(p.at[0] - 18.5) < 1e-9 && Math.abs(p.at[2] - 3.25) < 1e-9)).toBe(true);
    for (const p of mouthPts) expect(p.at[0]).toBeLessThanOrEqual(18.5 + 1e-9);
    // The centre (18.75, 1.5, 3) is past the miter: not offered.
    expect(boardSnapPoints(b).some((p) => p.kind === 'face-center' && Math.abs(p.at[0] - 18.75) < 1e-9)).toBe(false);
    for (const p of mouthPts) if (p.kind === 'corner') expect(probe(fromWorld(b, p.at))).toBe(true);
  });
});

describe('a through mortise: snap points at its exit (through-tenons spec §7.2)', () => {
  // The blind fixture's mortise, through the 1" thickness: the mouth on the top face (y 3), the exit on the bottom (y 2).
  const MT = { id: 'm', face: 'thickness' as const, from: 'max' as const, along: 'length' as const, alongFrom: 'min' as const, station: 7, acrossFrom: 'min' as const, inset: 2, long: 2, short: 0.5, through: true as const };
  const b = board({ mortises: [MT] });
  const has = (at: readonly number[], kind?: string) =>
    boardSnapPoints(b).some((p) => (kind === undefined || p.kind === kind) && p.at.every((v, i) => Math.abs(v - at[i]!) < 1e-9));
  it('offers the exit\'s four corners and its centre beside the mouth\'s', () => {
    for (const x of [16, 18]) for (const z of [-3.25, -2.75]) {
      expect(has([x, 3, z], 'corner'), `mouth ${x},${z}`).toBe(true);
      expect(has([x, 2, z], 'corner'), `exit ${x},${z}`).toBe(true);
    }
    expect(has([17, 3, -3], 'face-center')).toBe(true);
    expect(has([17, 2, -3], 'face-center')).toBe(true);
  });
  it('a blind mortise offers nothing on the far face', () => {
    const blind = board({ mortises: [{ ...MT, through: undefined, depth: 0.75 } as never] });
    expect(boardSnapPoints(blind).some((p) => p.at[1] === 2 && p.at[0] > 16 && p.at[0] < 18 && p.kind === 'face-center')).toBe(false);
  });
  it('the probe reads air through the whole tunnel, the exit mouth included; wood beside it', () => {
    const probe = stockProbe(b);
    expect(probe({ length: 7, width: 2, thickness: 0.5 })).toBe(false);
    expect(probe({ length: 7, width: 2, thickness: 0 })).toBe(false);
    expect(probe({ length: 7, width: 2, thickness: 1 })).toBe(false);
    expect(probe({ length: 7, width: 3, thickness: 0 })).toBe(true);
  });
});
