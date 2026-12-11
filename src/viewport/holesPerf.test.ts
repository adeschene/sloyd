import { createBoard, holeFaults, holeInStock, partGeometry, stockChecks } from '../document/document';
import type { Board } from '../document/document';
import { bodyMesh, holesMesh } from './grainTiling';
import { holeVoidGeometry } from './holeVoids';
import { BOLT, CAM } from '../document/camBoltFixtures';
import { camGroove, mm } from '../document/holes';

/**
 * Hole rebuild performance (Task 11b). A resize drag rebuilds a holed part's meshes every frame, so a full rebuild —
 * every body's mesh and every hole's wall — must stay well inside a frame. What each case guards:
 * - two shelf-pin rows, and the rows with a dado clear of them (bound 40 ms, 2.5x the 16 ms target): the per-vertex
 *   work, the seam faces a holed body skips (ruling R11; disabling the skip fails the clear-dado case) and the
 *   bounding-box reject (R10);
 * - the rows with a dado they CROSS (a faulted row, bound 100 ms, about 3x its measured 31-32 ms): the fallback split,
 *   where the memoised prism per Hole and the prism built once per hole (not per piece) carry the cost — reverting
 *   them takes this case to about 135-140 ms;
 * - a seat with four TILTED leg sockets (angled holes Task 4; bound 40 ms): the tilted bore's rings, wall and bottom.
 * - a row of 20 counterbores and a countersunk row (counterbores Task 4; bound 40 ms): each headed hole's two pieces —
 *   their prisms and rings memoised per frozen piece, the faces cut by both, the head's wall, the step and the bore.
 * - four cam pairs, the Cam lock twice at each end (cam-and-bolt Task 4; bound 40 ms): the recogniser, each bolt's wall to
 *   its intersection loop and each cam's window, triangulated with the loop as a hole; and the same four with every bolt
 *   DIPPING into its cam's floor (fu 599; bound 40 ms, measured 10.7 ms against the clear pairs' 5.9 ms): each bolt's split
 *   facets, groove and bottom piece, each cam's window open onto the floor and its notched floor, both triangulated.
 * The clean-hole wall path (ruling R15) is pinned deterministically, not here: grainTiling.test.ts' "per hole: one
 * quad per facet (no seam split, nothing doubled)…" counts 96 wall triangles where the clipped path draws 192.
 *
 * Each case times the MINIMUM of 9 runs, not the median (ruling R19): machine load can only inflate a run, never
 * deflate it, so the minimum is load-robust while a real regression raises every run and so the minimum too.
 *
 * Each run reads the part through partGeometry with a fresh geometry key (the length moves by a micro-inch), exactly
 * as a drag frame does: new, frozen bodies and holes, so nothing is reused from the run before. bodyMesh gets the part's
 * bodies and holesMesh (every hole's holeMesh, merged) the board's stockChecks, as BoardMesh passes them.
 */
const pinRow = (id: string, acrossFrom: 'min' | 'max') => ({
  id, face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 0.375, along: 'length' as const,
  alongFrom: 'min' as const, station: 2, count: 21, pitch: 32 / 25.4, acrossFrom, inset: 1.5,
});
const rows = [pinRow('r1', 'min'), pinRow('r2', 'max')];
// Clear of the pins: the last pin's far edge is at 2 + 20 * 32mm + 1/8 ≈ 27.32in.
const dado = { id: 'c1', face: 'thickness' as const, from: 'max' as const, across: 'width' as const, offset: 28.25, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 };
// Across the rows: the 8th pin of each (station 2 + 7 * 32mm ≈ 10.82in) runs into the dado's wall — off-flat.
const crossingDado = { ...dado, offset: 10 };

const side = (length: number, cuts: Board['cuts']) => createBoard({ id: 'side', length, width: 11.25, thickness: 0.75, cuts, holes: rows });

// Angled holes Task 4: a chair seat's four leg sockets, blind, each bored 1" along a bit splayed out toward its corner.
const socket = (id: string, alongFrom: 'min' | 'max', acrossFrom: 'min' | 'max') => ({
  id, face: 'thickness' as const, from: 'min' as const, diameter: 1, depth: 1, along: 'length' as const, alongFrom,
  station: 2.5, count: 1, pitch: 0, acrossFrom, inset: 2.5, tiltAlong: -0.2, tiltAcross: -0.15,
});
const sockets = [socket('s1', 'min', 'min'), socket('s2', 'min', 'max'), socket('s3', 'max', 'min'), socket('s4', 'max', 'max')];
// Counterbores Task 4: a side's shelf-pin-like rows, headed — 20 through counterbores, and 21 blind 82° countersinks.
const counterbores = { ...pinRow('cb', 'min'), count: 20, depth: 'through' as const, head: 'counterbore' as const, headDiameter: 0.5, headDepth: 0.25 };
const countersinks = { ...pinRow('cs', 'max'), diameter: 0.1875, head: 'countersink' as const, headDiameter: 0.375, headAngle: 82 as const };
const headedSide = (row: Board['holes'][number]) => (length: number, cuts: Board['cuts']) =>
  createBoard({ id: 'side', length, width: 11.25, thickness: 0.75, cuts, holes: [row] });

// Cam-and-bolt Task 4: the Cam lock pair (two stations) at each end of a side.
const camLocks = (length: number) => createBoard({ id: 'side', length, width: 11.25, thickness: 0.75, holes: [
  { ...CAM }, { ...BOLT }, { ...CAM, id: 'cam2', acrossFrom: 'max' }, { ...BOLT, id: 'bolt2', from: 'max' }] });

// fu 599 (cam floor window): the same four pairs, every cam 10.5 mm deep, so every bolt dips into its cam's floor (a deep dip).
const camLocksDipping = (length: number) => createBoard({ id: 'side', length, width: 11.25, thickness: 0.75, holes: [
  { ...CAM, depth: mm(10.5) }, { ...BOLT }, { ...CAM, id: 'cam2', acrossFrom: 'max', depth: mm(10.5) }, { ...BOLT, id: 'bolt2', from: 'max' }] });

// The same four dipping pairs on a part that also crosses a dado: across the cams' bores (inset 24 mm from the min end), so rows are faulted.
const crossingCams = { ...dado, id: 'c2', offset: 0.8, width: 0.3 };

const seat = (length: number) => createBoard({ id: 'seat', length, width: 16, thickness: 1.5, holes: sockets });

let tick = 0;
function rebuild(cuts: Board['cuts'], make: (length: number, cuts: Board['cuts']) => Board = side): number {
  tick += 1;
  const board = make(30 + tick * 1e-6, cuts);
  const start = performance.now();
  const { bodies, holes } = partGeometry(board);
  for (const body of bodies) bodyMesh(board, body, holes, bodies);
  const checks = stockChecks(board);
  holesMesh(board, holes, bodies, checks);   // every hole in one geometry, as BoardMesh draws them (final review 2)
  return performance.now() - start;
}

function minOf9(cuts: Board['cuts'], make?: (length: number, cuts: Board['cuts']) => Board): number {
  for (let i = 0; i < 3; i += 1) rebuild(cuts, make);
  return Math.min(...Array.from({ length: 9 }, () => rebuild(cuts, make)));
}

describe('a holed part rebuilds inside a frame (Task 11b)', () => {
  it('two shelf-pin rows (42 holes): minimum of 9 full rebuilds is at most 40 ms', () => {
    expect(minOf9([])).toBeLessThanOrEqual(40);
  });
  it('the same rows and a dado clear of the pins: minimum of 9 full rebuilds is at most 40 ms', () => {
    expect(minOf9([dado])).toBeLessThanOrEqual(40);
  });
  it('the same rows and a dado they cross (faulted): minimum of 9 full rebuilds is at most 100 ms', () => {
    expect(minOf9([crossingDado])).toBeLessThanOrEqual(100);
  });
  it('a seat with four tilted leg sockets (clean): minimum of 9 full rebuilds is at most 40 ms', () => {
    const b = seat(30);
    for (const r of b.holes) expect(holeFaults(b, r)).toEqual([]);
    for (const h of partGeometry(b).holes) {
      expect(h.bit[0] !== 0 && h.bit[1] !== 0).toBe(true);
      expect(holeInStock(b, h, stockChecks(b))).toBe(true);
    }
    expect(minOf9([], (length) => seat(length))).toBeLessThanOrEqual(40);
  });
  it('two rows of 21 counterbores crossing a dado (faulted, headed): minimum of 9 full rebuilds is at most 100 ms', () => {
    const headedRows = [counterbores, countersinks].map((r, i) => ({ ...r, id: `h${i}`, count: 21, ...(i === 0 ? { depth: 0.5 as const } : {}), acrossFrom: i === 0 ? 'min' as const : 'max' as const }));
    const make = (length: number, cuts: Board['cuts']) => createBoard({ id: 'side', length, width: 11.25, thickness: 0.75, cuts, holes: headedRows });
    const b = make(30, [crossingDado]);
    expect(b.holes.every((r) => r.head !== undefined && r.count === 21)).toBe(true);
    expect(b.holes.some((r) => holeFaults(b, r).length > 0)).toBe(true);
    expect(partGeometry(b).holes.some((h) => !holeInStock(b, h, stockChecks(b)))).toBe(true);
    expect(minOf9([crossingDado], make)).toBeLessThanOrEqual(100);
  });
  it.each([['a row of 20 counterbores', counterbores], ['a countersunk row', countersinks]] as const)(
    '%s (clean): minimum of 9 full rebuilds is at most 40 ms', (_name, row) => {
      const make = headedSide(row);
      const b = make(30, []);
      expect(holeFaults(b, b.holes[0]!)).toEqual([]);
      for (const h of partGeometry(b).holes) {
        expect(h.head).toBeDefined();
        expect(holeInStock(b, h, stockChecks(b))).toBe(true);
      }
      expect(minOf9([], make)).toBeLessThanOrEqual(40);
    });
  it('four cam pairs (two Cam locks each end), clean: minimum of 9 full rebuilds is at most 40 ms', () => {
    const b = camLocks(30);
    for (const r of b.holes) expect(holeFaults(b, r)).toEqual([]);
    const { holes } = partGeometry(b);
    expect(holes.length).toBe(8);
    for (const h of holes) {
      expect(h.mate).toBeDefined();
      expect(holeInStock(b, h, stockChecks(b))).toBe(true);
    }
    expect(minOf9([], (length) => camLocks(length))).toBeLessThanOrEqual(40);
  });
  it('four cam pairs every one dipping into its cam\'s floor (fu 599), clean: minimum of 9 full rebuilds is at most 40 ms', () => {
    const b = camLocksDipping(30);
    for (const r of b.holes) expect(holeFaults(b, r)).toEqual([]);
    const { holes } = partGeometry(b);
    expect(holes.length).toBe(8);
    for (const h of holes) {
      expect(h.mate).toBeDefined();
      expect(camGroove(h)?.case).toBe('dipping');
      expect(holeInStock(b, h, stockChecks(b))).toBe(true);
    }
    expect(minOf9([], (length) => camLocksDipping(length))).toBeLessThanOrEqual(40);
  });
  it('four dipping cam pairs on a part that also crosses a dado (faulted/clipped), spec §8: minimum of 9 full rebuilds is at most 100 ms', () => {
    const make = (length: number, cuts: Board['cuts']) => ({ ...camLocksDipping(length), cuts });
    const b = make(30, [crossingCams]);
    expect(b.holes.some((r) => holeFaults(b, r).length > 0)).toBe(true);
    const { holes } = partGeometry(b);
    expect(holes.length).toBe(8);
    expect(holes.some((h) => camGroove(h)?.case === 'dipping')).toBe(true);
    expect(holes.some((h) => !holeInStock(b, h, stockChecks(b)))).toBe(true);
    expect(minOf9([crossingCams], make)).toBeLessThanOrEqual(100);
  });
});

/*
 * X-ray hole voids (fu 830): the selected part's ghost is built on every rebuild of that part while X-ray is on (a resize
 * drag). Measured 2026-12-08 (minimum of 9): the two shelf-pin rows 3.6–5.5 ms against a 21 ms full rebuild; the headed rows
 * 7 ms against 34 ms. A build with three's computeVertexNormals and growing number arrays measured about 16 ms on the pins:
 * these bounds catch that. Minimums, lowered only (inv 50).
 */
function voidsMinOf9(make: (length: number) => Board): number {
  const once = () => {
    tick += 1;
    const board = make(30 + tick * 1e-6);
    const { holes } = partGeometry(board);
    const start = performance.now();
    holeVoidGeometry(board, holes)?.dispose();
    return performance.now() - start;
  };
  for (let i = 0; i < 3; i += 1) once();
  return Math.min(...Array.from({ length: 9 }, once));
}

describe('a holed part builds its X-ray voids inside a frame (fu 830)', () => {
  it('two shelf-pin rows (42 holes): minimum of 9 void builds is at most 10 ms', () => {
    expect(holeVoidGeometry(side(30, []), partGeometry(side(30, [])).holes)).not.toBeNull();
    expect(voidsMinOf9((length) => side(length, []))).toBeLessThanOrEqual(10);
  });
  it('a row of 20 through counterbores and a row of 21 countersinks: minimum of 9 void builds is at most 15 ms', () => {
    const rows = [{ ...counterbores, id: 'cb' }, { ...countersinks, id: 'cs' }];
    const make = (length: number) => createBoard({ id: 'side', length, width: 11.25, thickness: 0.75, holes: rows });
    expect(partGeometry(make(30)).holes.every((h) => holeInStock(make(30), h, stockChecks(make(30))))).toBe(true);
    expect(voidsMinOf9(make)).toBeLessThanOrEqual(15);
  });
});
