import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { DRAWING_HOLE_SEGMENTS, holeDrawingSegments, holeDrawingTagged, mortiseDrawingSegments } from './holeDrawing';
import { partGeometry } from './bodies';
import { camGroove, camLoop, holeRing, mm } from './holes';
import { fromWorld, toWorld } from './snapPoints';
import { camPart, hafele } from './camBoltFixtures';
import { drawView, FRONT, ISO, SIDE, TOP } from './drawing';
import { sectionViewOf } from './sectionView';
import { chiralHoled, sameSet } from './turnFixtures';
import { mirrorPart } from './frames';
import type { HoleRow } from './types';
import { miterCut } from './angleCuts';
import { mortiseInStock } from './mortises';

// Flat at turn 0: length on X, thickness on Y (up), width on Z (drawing.test.ts' convention).
const pin: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 2 };
const side = (holes: HoleRow[]) => createBoard({ id: 's', length: 30, width: 11.25, thickness: 0.75, holes });

describe('holeDrawingSegments (spec §3.4)', () => {
  it('a part without holes has none, in every sheet view (so drawView draws what it drew before)', () => {
    for (const v of [FRONT, TOP, ISO]) expect(holeDrawingSegments(side([]), v.toward)).toEqual([]);
  });
  it('looking down the axis: the entry and bottom rims only (no silhouettes)', () => {
    const segs = holeDrawingSegments(side([pin]), [0, 1, 0]);
    expect(segs).toHaveLength(2 * DRAWING_HOLE_SEGMENTS);
    const ys = new Set(segs.flatMap(([a, b]) => [a[1], b[1]]).map((y) => y.toFixed(9)));
    expect([...ys].sort()).toEqual(['0.375000000', '0.750000000']);
  });
  it('looking across the axis (front, +Z): two silhouettes at x = 5 ± 1/8 from the mouth to the bottom', () => {
    const segs = holeDrawingSegments(side([pin]), [0, 0, 1]);
    expect(segs).toHaveLength(2 + 2); // two edge-on rims, two silhouettes
    const sil = segs.slice(2);
    const xs = sil.map(([a]) => a[0]).sort((p, q) => p - q);
    expect(xs[0]).toBeCloseTo(4.875, 12);
    expect(xs[1]).toBeCloseTo(5.125, 12);
    for (const [a, b] of sil) {
      expect(a[0]).toBeCloseTo(b[0], 12);                 // vertical
      expect([a[1], b[1]].sort((p, q) => p - q)).toEqual([0.375, 0.75]);
      expect(a[2]).toBeCloseTo(2, 12);                    // on the axis' plane through the centre, z = inset
    }
  });
  it('an edge-on rim is ONE segment, its exact projection (ruling R2): front, the mouth at y = 3/4 and the bottom at 3/8', () => {
    const rims = holeDrawingSegments(side([pin]), [0, 0, 1]).slice(0, 2);
    rims.forEach(([a, b], i) => {
      const y = [0.75, 0.375][i]!;
      expect(a[1]).toBeCloseTo(y, 12);
      expect(b[1]).toBeCloseTo(y, 12);
      expect([a[0], b[0]].sort((p, q) => p - q).map((x) => x.toFixed(9))).toEqual(['4.875000000', '5.125000000']);
      expect(a[2]).toBeCloseTo(2, 12);
      expect(b[2]).toBeCloseTo(2, 12);
    });
    // Seen from above the rims face the viewer: 96 chords each, no silhouettes.
    expect(holeDrawingSegments(side([pin]), [0, 1, 0])).toHaveLength(2 * DRAWING_HOLE_SEGMENTS);
    // Oblique (iso), a rim is an ellipse: 96 chords each, and two silhouettes.
    expect(holeDrawingSegments(side([pin]), ISO.toward)).toHaveLength(2 * DRAWING_HOLE_SEGMENTS + 2);
  });
  it('an upright part at turn 90, front: absolute silhouettes and rims (derived by hand)', () => {
    // Upright: length up (Y); horizontals [width, thickness]. Turn 90 (axisFrame's table): X = thickness (not reversed),
    // Y = length, Z = width REVERSED. Board 30 x 11.25 x 1.5 at the origin.
    // The hole: entered from the length MAX end (y = 30), so it runs DOWN, depth 1: y 30 → 29. Along width 4 from min →
    // z = 11.25 − 4 = 7.25 (reversed). Across = thickness, inset 0.5 from min → x = 0.5 (not reversed; reversed would be
    // 1.0). Front looks along +Z, the axis is Y, the disc is XZ, so the silhouette radial is ±X: x = 0.5 ± 0.125 =
    // 0.375 and 0.625, each from y 30 to 29 at z = 7.25. The rims' planes are horizontal and the view is horizontal:
    // both are edge-on, one segment each, x 0.375..0.625 at y 30 and y 29.
    const end: HoleRow = { id: 'e', face: 'length', from: 'max', diameter: 0.25, depth: 1, along: 'width', alongFrom: 'min', station: 4, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.5 };
    const b = createBoard({ id: 'u', length: 30, width: 11.25, thickness: 1.5, posture: 'upright', rotation: 90, holes: [end] });
    const segs = holeDrawingSegments(b, [0, 0, 1]);
    expect(segs).toHaveLength(4);
    const fix = (p: readonly number[]) => p.map((v) => (Math.abs(v) < 5e-13 ? 0 : v).toFixed(9)).join(' ');
    const got = segs.map(([p, q]) => [fix(p), fix(q)].sort().join(' | ')).sort();
    expect(got).toEqual([
      '0.375000000 29.000000000 7.250000000 | 0.375000000 30.000000000 7.250000000',
      '0.375000000 29.000000000 7.250000000 | 0.625000000 29.000000000 7.250000000',
      '0.375000000 30.000000000 7.250000000 | 0.625000000 30.000000000 7.250000000',
      '0.625000000 29.000000000 7.250000000 | 0.625000000 30.000000000 7.250000000',
    ].sort());
  });
  it('a through hole runs the whole thickness', () => {
    const segs = holeDrawingSegments(side([{ ...pin, depth: 'through' }]), [0, 0, 1]);
    expect(segs).toHaveLength(4);
    const sil = segs.slice(2);
    for (const [a, b] of sil) expect([a[1], b[1]].sort((p, q) => p - q)).toEqual([0, 0.75]);
  });
});

const POSTURES = ['flat', 'on-edge', 'upright'] as const;
const TURNS = [0, 90, 180, 270] as const;
const ends = (segs: [number[], number[]][]) => segs.flatMap(([a, b]) => [[...a], [...b]]);
// Both view directions are unchanged by x → -x, so the mirrored part's lines must be the reflection of the part's.
const VIEWS = [[0, 1, 0], [0, 0, 1]];

describe('hole lines through mirrors and turns (Review Focus 2)', () => {
  it.each(POSTURES.flatMap((posture) => TURNS.map((rotation) => ({ posture, rotation }))))(
    '%o: mirrorPart\'s hole lines are the reflection across x = 0',
    ({ posture, rotation }) => {
      const b = { ...chiralHoled(posture), rotation, position: [2, 1, -3] as [number, number, number] };
      for (const T of VIEWS) {
        const reflected = ends(holeDrawingSegments(b, T)).map(([x, y, z]) => [0 - x!, y!, z!]);
        expect(sameSet(ends(holeDrawingSegments(mirrorPart(b), T)), reflected)).toBe(true);
      }
    },
  );
  it('the fixture is chiral: rows left unmirrored would differ', () => {
    const b = chiralHoled('flat');
    const reflected = ends(holeDrawingSegments(b, [0, 0, 1])).map(([x, y, z]) => [0 - x!, y!, z!]);
    expect(sameSet(ends(holeDrawingSegments({ ...mirrorPart(b), holes: b.holes }, [0, 0, 1])), reflected)).toBe(false);
  });
});

describe('a tilted bore on the sheet (angled holes spec §8)', () => {
  // Tilted 20° toward +length (the far end from alongFrom 'min'), entered from the top (thickness max): the bit is
  // (tan 20°, 0, −1) board-local, so in world (flat, turn 0) it runs down −Y and along +X.
  const T20 = Math.tan((20 * Math.PI) / 180);
  const C20 = Math.cos((20 * Math.PI) / 180);
  const S20 = Math.sin((20 * Math.PI) / 180);
  const tilt = (extra: Partial<HoleRow> = {}): HoleRow => ({ ...pin, tiltAlong: T20, ...extra });
  const r = pin.diameter / 2;
  const xs = (segs: [number[], number[]][]) => segs.flatMap(([a, b]) => [a[0]!, b[0]!]);
  it('Front: the mouth plane is edge-on, ONE segment spanning the ellipse, r / cos 20° each way', () => {
    const segs = holeDrawingSegments(side([tilt({ depth: 'through' })]), [0, 0, 1]);
    expect(segs).toHaveLength(2 + 2);   // mouth, exit (both edge-on: their planes' normal is Y), two silhouettes
    const [mouth, exit] = segs;
    expect(Math.min(...xs([mouth!]))).toBeCloseTo(5 - r / C20, 12);
    expect(Math.max(...xs([mouth!]))).toBeCloseTo(5 + r / C20, 12);
    for (const p of mouth!) expect(p[1]).toBeCloseTo(0.75, 12);
    expect(Math.min(...xs([exit!]))).toBeCloseTo(5 + 0.75 * T20 - r / C20, 12);
    expect(Math.max(...xs([exit!]))).toBeCloseTo(5 + 0.75 * T20 + r / C20, 12);
    for (const p of exit!) expect(p[1]).toBeCloseTo(0, 12);
  });
  it('Front: the silhouettes run parallel to the bit, from the mouth plane to the exit plane', () => {
    const sil = holeDrawingSegments(side([tilt({ depth: 'through' })]), [0, 0, 1]).slice(2);
    expect(sil).toHaveLength(2);
    for (const [a, b] of sil) {
      const [hi, lo] = a[1]! > b[1]! ? [a, b] : [b, a];
      expect(hi[1]).toBeCloseTo(0.75, 12);
      expect(lo[1]).toBeCloseTo(0, 12);
      expect(lo[0]! - hi[0]!).toBeCloseTo(0.75 * T20, 12);   // the bit's travel over the thickness
      expect(a[2]).toBeCloseTo(2, 12);
    }
    // The two generators sit r off the bit's line, square to it: 2r / cos 20° apart along X at one height.
    const tops = sil.map(([a, b]) => (a[1]! > b[1]! ? a : b)[0]!).sort((p, q) => p - q);
    expect(tops[1]! - tops[0]!).toBeCloseTo((2 * r) / C20, 12);
  });
  it('a blind bottom is the disc square to the bit, `reach` down; edge-on where the view is square to the BIT', () => {
    const blind = tilt();   // depth 3/8 along the bit
    // Square to the bit (rim-plane normal b̂ = (sin 20°, −cos 20°, 0)): toward (cos 20°, sin 20°, 0). The mouth's plane
    // (normal Y) is not edge-on there: 96 chords; the bottom is one segment; two silhouettes.
    const segs = holeDrawingSegments(side([blind]), [C20, S20, 0]);
    expect(segs).toHaveLength(DRAWING_HOLE_SEGMENTS + 1 + 2);
    const bottom = segs[DRAWING_HOLE_SEGMENTS]!;
    // Its centre: the mouth centre + depth along the unit bit; its ends ± r along Z (square to both the bit and the view).
    const c = [5 + 0.375 * S20, 0.75 - 0.375 * C20, 2];
    const mid = [0, 1, 2].map((i) => (bottom[0][i]! + bottom[1][i]!) / 2);
    mid.forEach((v, i) => expect(v).toBeCloseTo(c[i]!, 12));
    expect(Math.abs(bottom[0][2]! - bottom[1][2]!)).toBeCloseTo(2 * r, 12);
    // Front (toward Z) is square to the bit as well: mouth and bottom edge-on, the bottom's segment 2r long, tilted.
    const front = holeDrawingSegments(side([blind]), [0, 0, 1]);
    expect(front).toHaveLength(4);
    const [p, q] = front[1]!;
    expect(Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!)).toBeCloseTo(2 * r, 12);
    [0, 1].forEach((i) => expect((p[i]! + q[i]!) / 2).toBeCloseTo(c[i]!, 12));
    // Its walls end ON the bottom disc (square to the bit), r from its centre; they start on the mouth plane.
    const b = [S20, -C20, 0];
    for (const [s0, s1] of front.slice(2)) {
      expect(s0[1]).toBeCloseTo(0.75, 12);
      expect([0, 1, 2].reduce((n, i) => n + (s1[i]! - c[i]!) * b[i]!, 0)).toBeCloseTo(0, 12);
      expect(Math.hypot(s1[0]! - c[0]!, s1[1]! - c[1]!, s1[2]! - c[2]!)).toBeCloseTo(r, 12);
    }
  });
  it('an oblique view: each generator touches the projected mouth and exit ellipses at their extreme square to the bit (Task 6 review)', () => {
    // A compound through bore seen from an iso-like direction; nothing in it is edge-on or axis-aligned.
    const k = 1 / Math.sqrt(3);
    const toward = [k, k, k];
    const row = tilt({ depth: 'through', tiltAcross: 0.3 });
    const segs = holeDrawingSegments(side([row]), toward);
    expect(segs).toHaveLength(2 * DRAWING_HOLE_SEGMENTS + 2);
    const mouth = segs.slice(0, DRAWING_HOLE_SEGMENTS).map(([a]) => a);
    const exit = segs.slice(DRAWING_HOLE_SEGMENTS, 2 * DRAWING_HOLE_SEGMENTS).map(([a]) => a);
    const walls = segs.slice(2 * DRAWING_HOLE_SEGMENTS);
    const sub = (p: number[], q: number[]) => [0, 1, 2].map((i) => p[i]! - q[i]!);
    const dotv = (p: number[], q: number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;
    const centre = (ring: number[][]) => [0, 1, 2].map((i) => (ring[0]![i]! + ring[DRAWING_HOLE_SEGMENTS / 2]![i]!) / 2);
    // The bit in world (flat, turn 0: length X, thickness Y, width Z), from the mouth centre to the exit centre.
    const cm = centre(mouth); const ce = centre(exit);
    const bit = sub(ce, cm);
    // The in-view perpendicular to the bit: square to it and to the view direction (so it lies in the view plane).
    const n0 = [bit[1]! * toward[2]! - bit[2]! * toward[1]!, bit[2]! * toward[0]! - bit[0]! * toward[2]!, bit[0]! * toward[1]! - bit[1]! * toward[0]!];
    const nl = Math.hypot(n0[0]!, n0[1]!, n0[2]!);
    const n = n0.map((x) => x / nl);
    // A ring is c + cos θ·P0 + sin θ·Q0 exactly, so its true extreme along n is hypot(P0·n, Q0·n).
    const extreme = (ring: number[][], c: number[]) =>
      Math.hypot(dotv(sub(ring[0]!, c), n), dotv(sub(ring[DRAWING_HOLE_SEGMENTS / 4]!, c), n));
    const em = extreme(mouth, cm); const ee = extreme(exit, ce);
    expect(em).toBeCloseTo(ee, 12);   // the exit plane is parallel to the mouth's: the same ellipse
    expect(Math.max(...mouth.map((p) => dotv(sub(p, cm), n)))).toBeLessThanOrEqual(em + 1e-12);   // the 96-gon inside it
    const offsets = walls.map(([a, b]) => {
      // Each generator runs from the mouth plane (Y 0.75) to the exit plane (Y 0), parallel to the bit.
      const [hi, lo] = a[1]! > b[1]! ? [a, b] : [b, a];
      expect(hi[1]).toBeCloseTo(0.75, 12);
      expect(lo[1]).toBeCloseTo(0, 12);
      sub(lo, hi).forEach((x, i) => expect(x).toBeCloseTo(bit[i]!, 12));
      // Tangent: its offset along n touches the projected mouth's extreme, and the exit's.
      expect(dotv(sub(lo, ce), n)).toBeCloseTo(dotv(sub(hi, cm), n), 12);
      return dotv(sub(hi, cm), n);
    }).sort((p, q) => p - q);
    expect(offsets[0]).toBeCloseTo(-em, 12);
    expect(offsets[1]).toBeCloseTo(em, 12);
  });
  it('looking down the bit: rims only, no silhouettes', () => {
    expect(holeDrawingSegments(side([tilt()]), [-S20, C20, 0])).toHaveLength(2 * DRAWING_HOLE_SEGMENTS);
  });
});

describe('a headed hole on the sheet (counterbores spec §8)', () => {
  // `pin` made deeper (1/2) with a 1/2" counterbore 1/4" deep, or a 90 degree countersink to 1/2" (reach 1/8).
  const cbore: HoleRow = { ...pin, depth: 0.5, head: 'counterbore', headDiameter: 0.5, headDepth: 0.25 };
  const csink: HoleRow = { ...pin, depth: 0.5, head: 'countersink', headDiameter: 0.5, headAngle: 90 };
  const radii = (segs: [number[], number[]][]) => [...new Set(segs.flatMap(([a, b]) => [a, b])
    .map((p) => Math.hypot(p[0]! - 5, p[2]! - 2).toFixed(6)))].sort();
  const ys = (segs: [number[], number[]][]) => [...new Set(segs.flatMap(([a, b]) => [a[1], b[1]]).map((y) => y!.toFixed(6)))].sort();
  it('a counterbore down its axis: rims of radius R and r only, at the mouth, the step (twice) and the bottom', () => {
    const segs = holeDrawingSegments(side([cbore]), [0, 1, 0]);
    expect(radii(segs)).toEqual(['0.125000', '0.250000']);
    expect(segs).toHaveLength(4 * DRAWING_HOLE_SEGMENTS);
    expect(ys(segs)).toEqual(['0.250000', '0.500000', '0.750000']);   // the mouth 3/4, the step 1/2, the bottom 1/4
  });
  it('a counterbore from the side: R walls over the head, r walls past it', () => {
    const segs = holeDrawingSegments(side([cbore]), [0, 0, 1]);
    const walls = segs.filter(([a, b]) => Math.abs(a[1]! - b[1]!) > 1e-9);
    expect(walls).toHaveLength(4);
    const len = (w: [number[], number[]]) => Math.abs(w[0][1]! - w[1][1]!);
    const at = (x: number) => walls.filter((w) => Math.abs(w[0][0]! - x) < 1e-9);
    expect(at(5.25).concat(at(4.75)).map(len)).toEqual([0.25, 0.25]);   // R = 1/4 over the head's 1/4
    expect(at(5.125).concat(at(4.875)).map(len)).toEqual([0.25, 0.25]);  // r = 1/8 over the remaining 1/4
  });
  it('a countersink from the side: two slanted silhouettes from +-R at the mouth to +-r at its reach', () => {
    const segs = holeDrawingSegments(side([csink]), [0, 0, 1]);
    const slants = segs.filter(([a, b]) => Math.abs(a[1]! - b[1]!) > 1e-9 && Math.abs(a[0]! - b[0]!) > 1e-9);
    expect(slants).toHaveLength(2);
    for (const [a, b] of slants) {
      const [m, f] = a[1]! > b[1]! ? [a, b] : [b, a];
      expect(m[1]).toBeCloseTo(0.75, 12);
      expect(Math.abs(m[0]! - 5)).toBeCloseTo(0.25, 12);
      expect(f[1]).toBeCloseTo(0.625, 12);
      expect(Math.abs(f[0]! - 5)).toBeCloseTo(0.125, 12);
    }
  });
  it('a countersink down its axis draws the mouth rim R and the bore\'s mouth r once (the cone adds no far rim)', () => {
    const segs = holeDrawingSegments(side([csink]), [0, 1, 0]);
    expect(radii(segs)).toEqual(['0.125000', '0.250000']);
    expect(segs).toHaveLength(3 * DRAWING_HOLE_SEGMENTS);   // mouth, the cone's foot, the bottom
  });
  it('a visibleOnly sheet keeps only the mouth rim of a clean headed hole', () => {
    expect(holeDrawingSegments(side([cbore]), ISO.toward, true)).toHaveLength(DRAWING_HOLE_SEGMENTS);
    expect(holeDrawingSegments(side([csink]), ISO.toward, true)).toHaveLength(DRAWING_HOLE_SEGMENTS);
  });
  it('a through counterbore deeper than the part (faulted) skips the bore with no depth and does not throw', () => {
    const deep: HoleRow = { ...pin, depth: 'through', head: 'counterbore', headDiameter: 0.5, headDepth: 3 };
    const b = createBoard({ id: 'd', length: 30, width: 11.25, thickness: 0.75, holes: [deep] });
    expect(b.holes).toHaveLength(1);
    for (const v of [[0, 0, 1], [0, 1, 0], ISO.toward]) expect(holeDrawingSegments(b, v).length).toBeGreaterThan(0);
  });
  it('a through countersink past the far face (faulted) is drawn to the far face ON its own cone (final review, fu 572)', () => {
    // 90 degrees, R = 9/8 over r = 1/8: the cone reaches 1" in 3/4" stock. Clamped at the far face (y = 0) its silhouette
    // ends where the true cone is, R - 3/4 = 3/8 off the axis, not at r (which would steepen the slope).
    const deep: HoleRow = { ...pin, depth: 'through', head: 'countersink', headDiameter: 2.25, headAngle: 90 };
    const b = side([deep]);
    expect(b.holes).toHaveLength(1);
    const slants = holeDrawingSegments(b, [0, 0, 1]).filter(([a, e]) => Math.abs(a[1]! - e[1]!) > 1e-9 && Math.abs(a[0]! - e[0]!) > 1e-9);
    expect(slants).toHaveLength(2);
    for (const [a, e] of slants) {
      const [m, f] = a[1]! > e[1]! ? [a, e] : [e, a];
      expect(m[1]).toBeCloseTo(0.75, 12);
      expect(Math.abs(m[0]! - 5)).toBeCloseTo(1.125, 12);
      expect(f[1]).toBeCloseTo(0, 12);
      expect(Math.abs(f[0]! - 5)).toBeCloseTo(0.375, 12);
    }
  });
  it('a headless row draws the same lines as before (one cylinder piece)', () => {
    expect(holeDrawingSegments(side([pin]), ISO.toward)).toHaveLength(2 * DRAWING_HOLE_SEGMENTS + 2);
  });
});

describe('a cam pair is trimmed at the window (cam-and-bolt spec §6.1)', () => {
  const part = camPart();
  const holes = partGeometry(part).holes;
  const bolts = holes.filter((h) => h.row === 'bolt');
  const cams = holes.filter((h) => h.row === 'cam');
  // The part is flat at turn 0: world = (length, thickness, width), so board-local = (x, z, y).
  const loc = (p: readonly number[]): number[] => [p[0]!, p[2]!, p[1]!];
  const views: Record<string, number[]> = { cam: [0, 1, 0], width: [0, 0, 1], length: [1, 0, 0] };
  const rowSegs = (row: string, toward: number[], visibleOnly = false) => holeDrawingTagged(part, toward, visibleOnly).filter((s) => s.row === row);
  const key = (p: readonly number[]) => p.map((x) => x.toFixed(9)).join(',');
  // distance of a (local) point from a cam's axis (thickness, index 2)
  const fromCamAxis = (q: readonly number[], f: (typeof cams)[number]) => Math.hypot(q[0]! - f.centre[0], q[1]! - f.centre[1]);
  it('the bolt has no bottom rim', () => {
    const e = bolts[0]!;
    const bottom = e.centre[0] + e.dir * e.depth;
    for (const [name, toward] of Object.entries(views)) {
      for (const s of rowSegs('bolt', toward)) for (const p of [s.A, s.E]) expect(Math.abs(p[0] - bottom) > 1e-6, name).toBe(true);
    }
  });
  it('the loop is drawn: DRAWING_HOLE_SEGMENTS segments on camLoop(h, 96), per bolt', () => {
    for (const h of bolts) {
      const loop = camLoop(h, DRAWING_HOLE_SEGMENTS).map((p) => key(toWorld(part, { length: p[0], width: p[1], thickness: p[2] })));
      const set = new Set(loop);
      const segs = rowSegs('bolt', views.cam!).filter((s) => set.has(key(s.A)) && set.has(key(s.E)));
      expect(segs).toHaveLength(DRAWING_HOLE_SEGMENTS);
    }
  });
  it('bolt silhouettes stop on the cam cylinder (1e-9)', () => {
    for (const name of ['width', 'cam']) {
      // A bolt silhouette runs along the length (world X) at constant y, z.
      const walls = rowSegs('bolt', views[name]!).filter((s) => Math.abs(s.A[0] - s.E[0]) > 1e-3 && Math.abs(s.A[1] - s.E[1]) < 1e-12 && Math.abs(s.A[2] - s.E[2]) < 1e-12);
      expect(walls.length, name).toBe(4);
      for (const w of walls) {
        const f = cams.find((c) => Math.abs(c.centre[1] - loc(w.A)[1]!) < 0.3)!;
        expect(Math.abs(fromCamAxis(loc(w.E), f) - f.radius), name).toBeLessThan(1e-9);
      }
    }
    // Looking along the bolt there are no silhouettes at all.
    expect(rowSegs('bolt', views.length!)).toHaveLength(4 * DRAWING_HOLE_SEGMENTS);   // per bolt a mouth rim and the loop, no walls
  });
  it("the cam's silhouette on the bolt's side is split over the window; the far side is one piece", () => {
    const e = bolts[0]!;
    for (const f of cams) {
      const walls = rowSegs('cam', views.width!).filter((s) => Math.abs(s.A[1] - s.E[1]) > 1e-9 && Math.abs(loc(s.A)[1]! - f.centre[1]) < 1e-9);
      const nearX = f.centre[0] - e.dir * f.radius;
      const near = walls.filter((s) => Math.abs(s.A[0] - nearX) < 1e-9);
      const far = walls.filter((s) => Math.abs(s.A[0] - (f.centre[0] + e.dir * f.radius)) < 1e-9);
      expect(near).toHaveLength(2);
      expect(far).toHaveLength(1);
      const ys = near.flatMap((s) => [s.A[1], s.E[1]]).sort((p, q) => p - q);   // world y = thickness
      expect(ys[1]).toBeCloseTo(e.centre[2] - e.radius, 9);
      expect(ys[2]).toBeCloseTo(e.centre[2] + e.radius, 9);
    }
  });
  it("visibleOnly drops the clean pair's bolt walls and loop", () => {
    expect(rowSegs('bolt', ISO.toward, true)).toHaveLength(2 * DRAWING_HOLE_SEGMENTS);   // the two mouth rims only
  });
});

describe('a dipping cam pair in drawings (fu 599)', () => {
  const part = hafele(0.75, mm(10.5));
  const holes = partGeometry(part).holes;
  const bolts = holes.filter((h) => h.row === 'bolt');
  const cams = holes.filter((h) => h.row === 'cam');
  const W = (p: readonly number[]) => toWorld(part, { length: p[0]!, width: p[1]!, thickness: p[2]! });
  const rowSegs = (row: string, toward: number[], visibleOnly = false) => holeDrawingTagged(part, toward, visibleOnly).filter((s) => s.row === row);
  const key = (p: readonly number[]) => p.map((x) => x.toFixed(9)).join(',');
  const segKey = (a: readonly number[], e: readonly number[]) => [key(a), key(e)].sort().join('|');
  const keys = (segs: { A: readonly number[]; E: readonly number[] }[]) => new Set(segs.map((s) => segKey(s.A, s.E)));
  const CAM_VIEW = [0, 1, 0]; const WIDTH_VIEW = [0, 0, 1];
  const grooveOf = (bolt: (typeof bolts)[number]) => camGroove(bolt, DRAWING_HOLE_SEGMENTS)!;
  // The bolt rim lines beyond the mouth ring, as segKeys: open loop, slot lines, the bottom ring's below-floor run, the chord.
  const boltRimKeys = (bolt: (typeof bolts)[number]): string[] => {
    const g = grooveOf(bolt);
    const [Q1, Q2] = g.Q!;
    const bottom = holeRing(bolt, bolt.depth, DRAWING_HOLE_SEGMENTS);
    const run = [Q1, ...g.below.map((k) => bottom[k]!), Q2];
    const out: string[] = [];
    for (let i = 1; i < g.loop.length; i += 1) out.push(segKey(W(g.loop[i - 1]!), W(g.loop[i]!)));
    out.push(segKey(W(g.P[0]), W(Q1)), segKey(W(g.P[1]), W(Q2)), segKey(W(Q1), W(Q2)));
    for (let i = 1; i < run.length; i += 1) out.push(segKey(W(run[i - 1]!), W(run[i]!)));
    return out;
  };
  it('the fixture is a dipping pair', () => {
    for (const b of bolts) expect(grooveOf(b).case).toBe('dipping');
  });
  it("the bolt's lower silhouette runs to its bottom; the upper one stops on the cam cylinder (view along c)", () => {
    const walls = rowSegs('bolt', WIDTH_VIEW).filter((s) => Math.abs(s.A[0] - bolts[0]!.centre[0]) < 1e-9 && Math.abs(s.A[0] - s.E[0]) > 1e-3 && Math.abs(s.A[1] - s.E[1]) < 1e-12 && Math.abs(s.A[2] - s.E[2]) < 1e-12);
    expect(walls).toHaveLength(4);
    for (const e of bolts) {
      const mine = walls.filter((w) => Math.abs(w.A[2] - e.centre[1]) < 1e-9);   // world z = local width
      expect(mine).toHaveLength(2);
      const lower = mine.find((w) => Math.abs(w.A[1] - (e.centre[2] - e.radius)) < 1e-9)!;
      const upper = mine.find((w) => Math.abs(w.A[1] - (e.centre[2] + e.radius)) < 1e-9)!;
      expect(Math.abs(lower.E[0] - (e.centre[0] + e.dir * e.depth))).toBeLessThan(1e-9);
      const f = cams.find((c) => Math.abs(c.centre[1] - e.centre[1]) < 1e-9)!;
      const q = [upper.E[0], upper.E[2], upper.E[1]];   // world -> local (length, width, thickness)
      expect(Math.abs(Math.hypot(q[0]! - f.centre[0], q[1]! - f.centre[1]) - f.radius)).toBeLessThan(1e-9);
    }
  });
  it("the loop rim is camGroove's OPEN polyline, with the slot lines, the bottom run and the chord (oblique view: nothing folds)", () => {
    for (const e of bolts) {
      const g = grooveOf(e);
      const mine = rowSegs('bolt', ISO.toward).filter((s) => [s.A, s.E].every((p) => Math.abs(p[2] - e.centre[1]) < 0.25));
      const have = keys(mine);
      for (const k of boltRimKeys(e)) expect(have.has(k), k).toBe(true);
      // not closed: nothing joins the loop's two ends directly
      expect(have.has(segKey(W(g.loop[0]!), W(g.loop[g.loop.length - 1]!)))).toBe(false);
    }
    // exact count per bolt: the mouth ring + rim lines + two walls
    const total = rowSegs('bolt', ISO.toward).length;
    expect(total).toBe(bolts.reduce((n, e) => n + DRAWING_HOLE_SEGMENTS + boltRimKeys(e).length + 2, 0));
  });
  it('a dipping loop is drawn with segments = loop.length - 1, not a closed ring', () => {
    for (const e of bolts) expect(grooveOf(e).loop.length - 1).toBeLessThan(DRAWING_HOLE_SEGMENTS);
  });
  it("the cam's floor rim omits the window run, between P1 and P2 (view down the cam)", () => {
    for (const f of cams) {
      const e = bolts.find((b) => Math.abs(b.centre[1] - f.centre[1]) < 1e-9)!;
      const g = grooveOf(e);
      const ring = holeRing(f, f.depth, DRAWING_HOLE_SEGMENTS);
      const cs = [g.P[0][1], g.P[1][1]];   // local width: the cam's third axis
      const lo = Math.min(...cs); const hi = Math.max(...cs);
      const omitted = ring.filter((v) => (v[0]! - f.centre[0]!) * e.dir < 0 && v[1]! > lo + 1e-12 && v[1]! < hi - 1e-12);
      expect(omitted.length).toBeGreaterThan(0);
      const floorY = f.centre[2] + f.dir * f.depth;
      const far = rowSegs('cam', CAM_VIEW).filter((s) => [s.A, s.E].every((p) => Math.abs(p[1] - floorY) < 1e-9 && Math.abs(p[2] - f.centre[1]) <= f.radius + 1e-9));
      const mine = far.filter((s) => [s.A, s.E].every((p) => Math.hypot(p[0] - f.centre[0], p[2] - f.centre[1]) <= f.radius + 1e-9));
      // the far ring is an OPEN path P1 .. P2: (ring - omitted) vertices plus the two P, one segment fewer than points
      expect(mine).toHaveLength(DRAWING_HOLE_SEGMENTS - omitted.length + 1);
      for (const v of omitted) {
        const k = key(W(v));
        expect(mine.some((s) => key(s.A) === k || key(s.E) === k), 'omitted vertex still drawn').toBe(false);
      }
      for (const P of g.P) expect(mine.filter((s) => key(s.A) === key(W(P)) || key(s.E) === key(W(P)))).toHaveLength(1);
    }
  });
  it("the cam's bolt-side silhouette stops at the floor: ONE piece [0, lo] (hi >= depth); the far side is one piece", () => {
    const e = bolts[0]!;
    for (const f of cams) {
      const walls = rowSegs('cam', WIDTH_VIEW).filter((s) => Math.abs(s.A[1] - s.E[1]) > 1e-9 && Math.abs(s.A[2] - f.centre[1]) < 1e-9);
      const near = walls.filter((s) => Math.abs(s.A[0] - (f.centre[0] - e.dir * f.radius)) < 1e-9);
      const far = walls.filter((s) => Math.abs(s.A[0] - (f.centre[0] + e.dir * f.radius)) < 1e-9);
      expect(near).toHaveLength(1);
      expect(far).toHaveLength(1);
      const ys = [near[0]!.A[1], near[0]!.E[1]];
      expect(Math.max(...ys)).toBeCloseTo(f.centre[2], 9);   // from the mouth
      expect(Math.min(...ys)).toBeCloseTo(e.centre[2] + e.radius, 9);   // [0, lo]: ends where the bolt's upper edge is
    }
  });
  it("edge-on, the cam's floor rim is ONE segment ending at the window's edge, not the full diameter (view along c)", () => {
    for (const f of cams) {
      const e = bolts.find((b) => Math.abs(b.centre[1] - f.centre[1]) < 1e-9)!;
      const g = grooveOf(e);
      const floorY = f.centre[2] + f.dir * f.depth;
      const rim = rowSegs('cam', WIDTH_VIEW).filter((s) => Math.abs(s.A[1] - floorY) < 1e-9 && Math.abs(s.E[1] - floorY) < 1e-9 && Math.abs(s.A[2] - f.centre[1]) <= f.radius + 1e-9);
      expect(rim).toHaveLength(1);
      const xs = [rim[0]!.A[0], rim[0]!.E[0]].sort((p, q) => p - q);
      const farX = f.centre[0] + e.dir * f.radius;
      expect(Math.abs(e.dir > 0 ? xs[1]! - farX : xs[0]! - farX)).toBeLessThan(1e-9);
      const px = g.P[0][0];
      expect(Math.abs(e.dir > 0 ? xs[0]! - px : xs[1]! - px)).toBeLessThan(1e-9);
    }
  });
  it('a touching pair draws the closed groove loop on the bolt', () => {
    const t = hafele(mm(19));
    const hs = partGeometry(t).holes;
    const e = hs.find((h) => h.row === 'bolt')!;
    const g = camGroove(e, DRAWING_HOLE_SEGMENTS)!;
    expect(g.case).toBe('touching');
    const Wt = (p: readonly number[]) => toWorld(t, { length: p[0]!, width: p[1]!, thickness: p[2]! });
    const have = keys(holeDrawingTagged(t, ISO.toward).filter((s) => s.row === 'bolt'));
    for (let i = 0; i < g.loop.length; i += 1) expect(have.has(segKey(Wt(g.loop[i]!), Wt(g.loop[(i + 1) % g.loop.length]!)))).toBe(true);
  });
  // Principal views, 2D projection: x = world x, y = world y, z = world z dropped by the view's axis.
  const proj = (v: number[], p: readonly number[]): [number, number] => {
    const keep = [0, 1, 2].filter((i) => v[i] === 0);
    return [p[keep[0]!]!, p[keep[1]!]!];
  };
  const mineOf = (e: (typeof bolts)[number], view: number[]) =>
    rowSegs('bolt', view).filter((s) => [s.A, s.E].every((p) => Math.abs(p[2] - e.centre[1]) <= e.radius + 1e-9));
  const overlaps = (view: number[], a: { A: readonly number[]; E: readonly number[] }, b: { A: readonly number[]; E: readonly number[] }): boolean => {
    const [a0, a1, b0, b1] = [proj(view, a.A), proj(view, a.E), proj(view, b.A), proj(view, b.E)];
    const d = [a1[0] - a0[0], a1[1] - a0[1]];
    const L = Math.hypot(d[0]!, d[1]!);
    if (L < 1e-9) return false;
    const u = [d[0]! / L, d[1]! / L];
    const off = (q: number[]) => Math.abs((q[0]! - a0[0]) * u[1]! - (q[1]! - a0[1]) * u[0]!);
    if (off(b0) > 1e-9 || off(b1) > 1e-9) return false;
    const t = (q: number[]) => (q[0]! - a0[0]) * u[0]! + (q[1]! - a0[1]) * u[1]!;
    const lo = Math.max(0, Math.min(t(b0), t(b1))); const hi = Math.min(L, Math.max(t(b0), t(b1)));
    return hi - lo > 1e-9;
  };
  it('in every principal view no two of a bolt\'s drawn segments overlap collinearly, and none is a point', () => {
    for (const view of [CAM_VIEW, WIDTH_VIEW, [1, 0, 0]]) {
      for (const e of bolts) {
        const segs = mineOf(e, view);
        for (const s of segs) {
          const [p, q] = [proj(view, s.A), proj(view, s.E)];
          expect(Math.hypot(p[0] - q[0], p[1] - q[1]), `${view} zero-length`).toBeGreaterThan(1e-9);
        }
        for (let i = 0; i < segs.length; i += 1) for (let j = i + 1; j < segs.length; j += 1) expect(overlaps(view, segs[i]!, segs[j]!), `${view} ${i}/${j}`).toBe(false);
      }
    }
  });
  it("seen edge-on, the bolt's bottom run and chord are ONE segment spanning Q1..Q2's extent, and the two slot lines one line", () => {
    for (const view of [CAM_VIEW, WIDTH_VIEW]) {
      for (const e of bolts) {
        const g = grooveOf(e);
        const bottomX = e.centre[0] + e.dir * e.depth;
        const onBottom = mineOf(e, view).filter((s) => [s.A, s.E].every((p) => Math.abs(p[0] - bottomX) < 1e-9));
        expect(onBottom, `${view}`).toHaveLength(1);
        const bottom = holeRing(e, e.depth, DRAWING_HOLE_SEGMENTS);
        const pts = [g.Q![0], ...g.below.map((k) => bottom[k]!), g.Q![1]].map(W);
        const along = view === CAM_VIEW ? 2 : 1;   // the in-plane axis seen: world z (width) or world y (thickness)
        const ext = [Math.min(...pts.map((p) => p[along]!)), Math.max(...pts.map((p) => p[along]!))];
        const got = [onBottom[0]!.A[along]!, onBottom[0]!.E[along]!].sort((p, q) => p - q);
        expect(got[0]).toBeCloseTo(ext[0]!, 9);
        expect(got[1]).toBeCloseTo(ext[1]!, 9);
      }
    }
    // The slot lines P1Q1 and P2Q2 run on one projected line in the view along c.
    for (const e of bolts) {
      const slots = mineOf(e, WIDTH_VIEW).filter((s) => Math.abs(s.A[1] - s.E[1]) < 1e-9 && Math.abs(s.A[0] - s.E[0]) > 1e-3 && Math.abs(s.A[1] - W(grooveOf(e).P[0])[1]) < 1e-9);
      expect(slots).toHaveLength(1);
    }
  });
  it('looking down the bolt, no slot line is drawn (each is a point) and the run and chord are both drawn', () => {
    for (const e of bolts) {
      const g = grooveOf(e);
      const have = keys(mineOf(e, [1, 0, 0]));
      expect(have.has(segKey(W(g.Q![0]), W(g.Q![1])))).toBe(true);
      expect(have.has(segKey(W(g.P[0]), W(g.Q![0])))).toBe(false);
      expect(have.has(segKey(W(g.P[1]), W(g.Q![1])))).toBe(false);
    }
  });
  it("visibleOnly draws none of the clean pair's groove lines", () => {
    expect(rowSegs('bolt', ISO.toward, true)).toHaveLength(2 * DRAWING_HOLE_SEGMENTS);
  });
});

describe('mortiseDrawingSegments: a through mortise (through-tenons spec §7.2)', () => {
  const MT = { id: 'm', face: 'thickness' as const, from: 'max' as const, along: 'length' as const, alongFrom: 'min' as const, station: 10, acrossFrom: 'min' as const, inset: 3, long: 2, short: 0.5, depth: 1 };
  const { depth: _d, ...rest } = MT;
  const blind = createBoard({ id: 'mb', length: 20, width: 6, thickness: 1.5, position: [0, 0, 0], mortises: [MT] });
  const thr = createBoard({ id: 'mt', length: 20, width: 6, thickness: 1.5, position: [0, 0, 0], mortises: [{ ...rest, through: true }] });
  const key = (s: { A: readonly number[]; E: readonly number[] }) => [...s.A, ...s.E].map((v) => v.toFixed(6)).join(',');
  const shape = partGeometry(thr).mortises[0]!;
  const P = (p: readonly number[]) => toWorld(thr, { length: p[0]!, width: p[1]!, thickness: p[2]! });
  const edgesOf = (ring: readonly (readonly number[])[]) => ring.map((p, i) => { const q = ring[(i + 1) % 4]!; return { A: P(p), E: P(q) }; });
  const has = (segs: { A: readonly number[]; E: readonly number[] }[], want: { A: readonly number[]; E: readonly number[] }) =>
    segs.some((s) => key(s) === key(want));
  it('a clean through mortise draws its mouth AND its exit outline when only the visible lines are asked for', () => {
    for (const view of [TOP, ISO]) {
      const segs = mortiseDrawingSegments(thr, view.toward, true);
      expect(segs).toHaveLength(8);
      for (const e of [...edgesOf(shape.mouth), ...edgesOf(shape.bottom)]) expect(has(segs, e), view.toward.join()).toBe(true);
    }
  });
  it('a blind mortise\'s visible lines are its mouth alone, and its full set is unchanged: mouth, four walls, bottom', () => {
    const segs = mortiseDrawingSegments(blind, TOP.toward, true);
    expect(segs).toHaveLength(4);
    expect(mortiseDrawingSegments(blind, TOP.toward)).toHaveLength(12);
    expect(mortiseDrawingSegments(thr, TOP.toward)).toHaveLength(12);   // exit outline stands where the bottom did
  });
  it('a FAULTED through mortise (off the flat) still draws its exit outline, clipped to the stock', () => {
    const bad = createBoard({ id: 'mf', length: 20, width: 6, thickness: 1.5, position: [0, 0, 0], mortises: [{ ...rest, through: true, station: 19.5 }] });
    const segs = mortiseDrawingSegments(bad, ISO.toward, true);
    expect(segs.length).toBeGreaterThan(0);
    const exits = partGeometry(bad).mortises[0]!.bottom;
    const exitT = exits[0]![2];
    expect(segs.some((s) => [s.A, s.E].every((p) => Math.abs(fromWorld(bad, p).thickness - exitT) < 1e-9))).toBe(true);
  });
});

describe('mortiseDrawingSegments: edge-on, every line drawn once (fu 723)', () => {
  const MT = { id: 'm', face: 'thickness' as const, from: 'max' as const, along: 'length' as const, alongFrom: 'min' as const, station: 10, acrossFrom: 'min' as const, inset: 3, long: 2, short: 0.5, depth: 1 };
  const blind = createBoard({ id: 'mb', length: 20, width: 6, thickness: 1.5, position: [0, 0, 0], mortises: [MT] });
  // Off the end (the main runs past length 20): faulted, every line clipped to the stock.
  const bad = createBoard({ id: 'mf', length: 20, width: 6, thickness: 1.5, position: [0, 0, 0], mortises: [{ ...MT, station: 19.5 }] });
  type S = { A: readonly number[]; E: readonly number[] };
  const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
  // The view's 2D projection: (right, up).
  const proj = (v: typeof FRONT, p: readonly number[]) => [dot(p, v.right), dot(p, v.up)];
  /** Pairs of segments that overlap on the sheet by more than a point: collinear in projection with a shared run. */
  const overlaps = (v: typeof FRONT, segs: S[]) => {
    const bad: [number, number][] = [];
    for (let i = 0; i < segs.length; i += 1) for (let j = i + 1; j < segs.length; j += 1) {
      const [a, b] = [proj(v, segs[i]!.A), proj(v, segs[i]!.E)];
      const [c, d] = [proj(v, segs[j]!.A), proj(v, segs[j]!.E)];
      const u = [b[0]! - a[0]!, b[1]! - a[1]!];
      const len = Math.hypot(u[0]!, u[1]!);
      if (len < 1e-9) continue;
      const crossOf = (p: number[]) => (u[0]! * (p[1]! - a[1]!) - u[1]! * (p[0]! - a[0]!)) / len;
      if (Math.abs(crossOf(c)) > 1e-9 || Math.abs(crossOf(d)) > 1e-9) continue;
      const t = (p: number[]) => (u[0]! * (p[0]! - a[0]!) + u[1]! * (p[1]! - a[1]!)) / len;
      const lo = Math.max(0, Math.min(t(c), t(d))), hi = Math.min(len, Math.max(t(c), t(d)));
      if (hi - lo > 1e-9) bad.push([i, j]);
    }
    return bad;
  };
  it('a clean mortise seen edge-on draws each wall line once, the nearer of a coincident pair', () => {
    for (const v of [FRONT, SIDE]) {
      const segs = mortiseDrawingSegments(blind, v.toward);
      expect(overlaps(v, segs), v.title).toEqual([]);
      // Mouth and bottom, one segment each (outline()'s rule), and two wall lines.
      expect(segs, v.title).toHaveLength(4);
      const walls = segs.filter((q) => Math.abs(q.A[1]! - q.E[1]!) > 1e-9);
      expect(walls).toHaveLength(2);
      const shape = partGeometry(blind).mortises[0]!;
      const nearest = Math.max(...shape.mouth.map((p) => dot(toWorld(blind, { length: p[0]!, width: p[1]!, thickness: p[2]! }), v.toward)));
      for (const w of walls) expect(dot(w.A, v.toward), v.title).toBeCloseTo(nearest, 9);
    }
  });
  it('a FAULTED mortise seen edge-on draws each line once too', () => {
    for (const v of [FRONT, SIDE]) {
      const segs = mortiseDrawingSegments(bad, v.toward);
      expect(segs.length, v.title).toBeGreaterThan(0);
      expect(overlaps(v, segs), v.title).toEqual([]);
    }
  });
  it('a faulted mortise run out through a MITERED end: its sides clipped at different lengths overlap in part, and merge', () => {
    // The miter across the width at the length-max end: at width 3 the end is at 17, at width 3.5 at 16.5 (45°).
    const cut = { id: 'c1', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, { length: 20, width: 6, thickness: 1.5 }) };
    const mitred = createBoard({ id: 'mm', length: 20, width: 6, thickness: 1.5, position: [0, 0, 0], angleCuts: [cut], mortises: [{ ...MT, station: 16 }] });
    expect(mortiseInStock(mitred, 'm')).toBe(false);
    const segs = mortiseDrawingSegments(mitred, FRONT.toward);
    expect(overlaps(FRONT, segs)).toEqual([]);
    // The mouth's two long sides, clipped at 17 and 16.5, are ONE line on the sheet reaching the longer's end.
    const top = segs.filter((q) => Math.abs(q.A[1]! - 1.5) < 1e-9 && Math.abs(q.E[1]! - 1.5) < 1e-9 && Math.abs(q.A[0]! - q.E[0]!) > 1e-9);
    expect(top).toHaveLength(1);
    expect(Math.max(top[0]!.A[0]!, top[0]!.E[0]!)).toBeCloseTo(17, 9);
  });
  it('not edge-on: unchanged (TOP, ISO)', () => {
    expect(mortiseDrawingSegments(blind, TOP.toward)).toHaveLength(12);
    expect(mortiseDrawingSegments(blind, ISO.toward)).toHaveLength(12);
  });
});

describe('mortiseDrawingSegments: a stepped mortise (haunched tenons spec §7.2)', () => {
  const MT = { id: 'm', face: 'thickness' as const, from: 'max' as const, along: 'length' as const, alongFrom: 'min' as const, station: 10, acrossFrom: 'min' as const, inset: 3, long: 2, short: 0.5, depth: 1, haunchSide: 'max' as const, haunchLong: 1, haunchDepth: 0.5 };
  const stepped = createBoard({ id: 'ms', length: 20, width: 6, thickness: 1.5, position: [0, 0, 0], mortises: [MT] });
  const shape = partGeometry(stepped).mortises[0]!;
  const P = (p: readonly number[]) => toWorld(stepped, { length: p[0]!, width: p[1]!, thickness: p[2]! });
  const key = (s: { A: readonly number[]; E: readonly number[] }) => [...s.A, ...s.E].map((v) => v.toFixed(6)).join(',');
  const has = (segs: { A: readonly number[]; E: readonly number[] }[], A: readonly number[], E: readonly number[]) =>
    segs.some((s) => key(s) === key({ A: P(A), E: P(E) }) || key(s) === key({ A: P(E), E: P(A) }));
  it('its visible lines are the combined mouth outline (4 edges), the shared edge not drawn', () => {
    for (const view of [TOP, ISO]) {
      const segs = mortiseDrawingSegments(stepped, view.toward, true);
      expect(segs).toHaveLength(4);
      expect(has(segs, shape.mouth[1], shape.mouth[2])).toBe(false);
      expect(has(segs, shape.mouth[0], shape.haunch!.mouth[1])).toBe(true);
      expect(has(segs, shape.haunch!.mouth[1], shape.haunch!.mouth[2])).toBe(true);
    }
  });
  it('its full set: the outline, six creases, the main floor and the step floor', () => {
    const segs = mortiseDrawingSegments(stepped, ISO.toward);
    expect(segs).toHaveLength(4 + 6 + 4 + 4);
    expect(has(segs, shape.mouth[1], shape.mouth[2])).toBe(false);
    expect(has(segs, shape.haunch!.bottom[0], shape.bottom[1])).toBe(true);    // the shared corner's crease, from the step's floor
    expect(has(segs, shape.mouth[1], shape.bottom[1])).toBe(false);
  });
  it('a FAULTED stepped mortise draws its step outline too, clipped to the stock', () => {
    const bad = createBoard({ id: 'mf', length: 20, width: 6, thickness: 1.5, position: [0, 0, 0], mortises: [{ ...MT, station: 19.5, haunchSide: 'min' as const }] });
    // The main runs off the end (off the flat); the step, toward length min, ends at 17.5 inside the stock.
    const segs = mortiseDrawingSegments(bad, ISO.toward, true);
    // The step mouth's outer edge: both ends at length 17.5 on the top face (thickness 1.5); no wall runs along it.
    expect(segs.some((s) => [s.A, s.E].every((p) => Math.abs(fromWorld(bad, p).length - 17.5) < 1e-9 && Math.abs(fromWorld(bad, p).thickness - 1.5) < 1e-9))).toBe(true);
  });
});


describe('a head\'s inner ring is seen through its own open head (code review R9, the user\'s ruling 2026-11-24)', () => {
  // `pin` deepened, under a 1/2" counterbore 1/4" deep (the step at y = 1/2) or a 90° countersink (its foot at y = 5/8).
  // Looking INTO the mouth along the axis, the line of sight from the inner ring runs up the head's own void, so the part's
  // own wood hides nothing of it: drafting draws it solid. Another part over the mouth still hides it.
  const cbore: HoleRow = { ...pin, depth: 0.5, head: 'counterbore', headDiameter: 0.5, headDepth: 0.25 };
  const csink: HoleRow = { ...pin, depth: 0.5, head: 'countersink', headDiameter: 0.5, headAngle: 90 };
  // Screen segments on the ring of radius `r` about the hole's centre (TOP: right = x, up = -z; the centre is (5, -2)).
  const onRing = (segs: { a: number[]; b: number[] }[], r: number) =>
    segs.filter(({ a, b }) => [a, b].every((p) => Math.abs(Math.hypot(p[0]! - 5, p[1]! + 2) - r) < 1e-6));
  const inner = 0.125;
  it('a counterbore in Plan: the step\'s inner ring is visible, a full ring', () => {
    const d = drawView([side([cbore])], TOP);
    expect(onRing(d.visible, inner)).toHaveLength(DRAWING_HOLE_SEGMENTS);
  });
  it('a countersink in Plan: the bore\'s mouth at the cone\'s foot is visible too (the same convention, Claude\'s call)', () => {
    const d = drawView([side([csink])], TOP);
    expect(onRing(d.visible, inner)).toHaveLength(DRAWING_HOLE_SEGMENTS);
  });
  it('with no hidden lines (the sheet\'s section and exploded views) the ring is kept in Plan', () => {
    expect(onRing(drawView([side([cbore])], TOP, undefined, { hiddenLines: false }).visible, inner)).toHaveLength(DRAWING_HOLE_SEGMENTS);
  });
  it('a section through the head, seen from above, shows the step\'s inner ring', () => {
    const section = { axis: 'top' as const, at: 0.6, flip: false };
    const view = sectionViewOf(section);
    expect(view.toward).toEqual(TOP.toward);
    const d = drawView([side([cbore])], view, undefined, { hiddenLines: false, section });
    const r = (p: number[]) => Math.hypot(p[0]! - 5, p[1]! - dotUp(view));
    expect(d.visible.filter(({ a, b }) => Math.abs(r(a) - inner) < 1e-6 && Math.abs(r(b) - inner) < 1e-6)).toHaveLength(DRAWING_HOLE_SEGMENTS);
  });
  it('another part lying over the mouth still hides the ring', () => {
    const lid = createBoard({ id: 'lid', length: 30, width: 11.25, thickness: 0.75, position: [0, 0.75, 0] });
    const d = drawView([side([cbore]), lid], TOP);
    expect(onRing(d.visible.filter((s) => s.part === 's'), inner)).toHaveLength(0);
  });
  it('from below (looking at the bore\'s far end, not into the head) nothing changes: the step stays hidden', () => {
    const BOTTOM = { ...TOP, toward: [0, -1, 0] as [number, number, number], up: [0, 0, 1] as [number, number, number] };
    const d = drawView([side([cbore])], BOTTOM);
    const r = (p: number[]) => Math.hypot(p[0]! - 5, p[1]! - 2);
    const R = 0.25;
    // The far rim r is visible from below (the bore's own mouth there is its exit: a blind bore has none, so it is hidden).
    expect(d.visible.filter(({ a, b }) => Math.abs(r(a) - R) < 1e-6 && Math.abs(r(b) - R) < 1e-6)).toHaveLength(0);
  });
  it('from the side the head\'s rings are as before (hidden)', () => {
    const d = drawView([side([cbore])], FRONT);
    expect(d.visible.filter((s) => Math.abs(s.a[1]! - 0.5) < 1e-9 && Math.abs(s.b[1]! - 0.5) < 1e-9 && Math.abs(s.a[0]! - s.b[0]!) < 0.3 && Math.abs(s.a[0]! - 5) < 0.3)).toHaveLength(0);
  });
});
// The screen `up` coordinate of the hole's centre (5, y, 2) in a view.
const dotUp = (v: { up: readonly number[] }) => 5 * v.up[0]! + 2 * v.up[2]!;

describe('fu 1085 plugged counterbores on the sheet', () => {
  // `pin` deepened under a 1/2" counterbore 1/4" deep (R = 1/4, step at y = 1/2, r = 1/8); the part is 3/4 thick, the mouth at y = 3/4.
  const cbore: HoleRow = { ...pin, depth: 0.5, head: 'counterbore', headDiameter: 0.5, headDepth: 0.25 };
  const thru: HoleRow = { ...cbore, depth: 'through', exitHead: 'counterbore', exitHeadDiameter: 0.5, exitHeadDepth: 0.125 };
  type S = { A: number[]; E: number[]; into?: number[] };
  const R = 0.25; const r = 0.125;
  // Segments with both ends on the ring of radius `rad` about the hole's axis at height `y` (axis x = 5, z = 2; a ring is flat in y).
  const ring = (segs: S[], rad: number, y: number) => segs.filter(({ A, E }) => [A, E].every((p) => Math.abs(Math.hypot(p[0]! - 5, p[2]! - 2) - rad) < 1e-6 && Math.abs(p[1]! - y) < 1e-6));
  const TOPV = [0, 1, 0]; const BOTV = [0, -1, 0];
  const segs = (b: ReturnType<typeof side>, v: number[], vis: boolean): S[] => holeDrawingTagged(b, v, vis);

  it('baseline (unplugged, from the face, visibleOnly): the mouth ring and the bore\'s step-end ring r tagged into', () => {
    const s = segs(side([cbore]), TOPV, true);
    expect(s).toHaveLength(2 * DRAWING_HOLE_SEGMENTS);
    expect(ring(s, R, 0.75)).toHaveLength(DRAWING_HOLE_SEGMENTS);
    const tagged = s.filter((x) => x.into);
    expect(tagged).toHaveLength(DRAWING_HOLE_SEGMENTS);
    expect(ring(tagged, r, 0.5)).toHaveLength(DRAWING_HOLE_SEGMENTS);
  });
  it('a plugged head, visibleOnly, from the face: the mouth ring R alone, nothing tagged into', () => {
    const s = segs(side([{ ...cbore, plug: true }]), TOPV, true);
    expect(s).toHaveLength(DRAWING_HOLE_SEGMENTS);
    expect(ring(s, R, 0.75)).toHaveLength(DRAWING_HOLE_SEGMENTS);
    expect(s.filter((x) => x.into)).toHaveLength(0);
  });
  it('a plugged head, hidden lines kept, from the face: mouth R, then the bore\'s own rings r at the step depth and the bottom (none at R past the mouth)', () => {
    const s = segs(side([{ ...cbore, plug: true }]), TOPV, false);
    expect(s).toHaveLength(3 * DRAWING_HOLE_SEGMENTS);
    expect(ring(s, R, 0.75)).toHaveLength(DRAWING_HOLE_SEGMENTS);
    expect(ring(s, r, 0.5)).toHaveLength(DRAWING_HOLE_SEGMENTS);
    expect(ring(s, r, 0.25)).toHaveLength(DRAWING_HOLE_SEGMENTS);
    expect(ring(s, R, 0.5)).toHaveLength(0);
    expect(s.filter((x) => x.into)).toHaveLength(0);
  });
  it('a plugged head from the side: no R walls over the head (the bore\'s r walls run from the step to the bottom), the mouth edge-on as one segment', () => {
    const s = segs(side([{ ...cbore, plug: true }]), [0, 0, 1], false);
    const walls = s.filter(({ A, E }) => Math.abs(A[1]! - E[1]!) > 1e-9);
    expect(walls).toHaveLength(2);
    for (const w of walls) {
      expect(Math.abs(w.A[0]! - 5)).toBeCloseTo(r, 9);
      expect([w.A[1]!, w.E[1]!].sort()).toEqual([0.25, 0.5]);   // the bore alone: step to bottom
    }
    const mouth = s.filter(({ A, E }) => Math.abs(A[1]! - 0.75) < 1e-9 && Math.abs(E[1]! - 0.75) < 1e-9);
    expect(mouth).toHaveLength(1);
    expect(Math.abs(mouth[0]!.A[0]! - mouth[0]!.E[0]!)).toBeCloseTo(2 * R, 9);
  });
  it('a plugged exit: the far face shows the exit mouth ring alone, no exit wall, and the bore\'s far ring is not tagged into', () => {
    const b = side([{ ...thru, exitPlug: true }]);
    const s = segs(b, BOTV, false);
    expect(ring(s, R, 0)).toHaveLength(DRAWING_HOLE_SEGMENTS);       // the exit mouth, on the far face
    expect(ring(s, R, 0.125)).toHaveLength(0);                       // no ring at the exit step
    expect(ring(s, r, 0.125)).toHaveLength(DRAWING_HOLE_SEGMENTS);   // the bore's far ring, kept
    expect(ring(s.filter((x) => x.into), r, 0.125)).toHaveLength(0);   // the open head's own step-end ring above is still tagged
    const side0 = segs(b, [0, 0, 1], false).filter(({ A, E }) => Math.abs(A[1]! - E[1]!) > 1e-9 && Math.abs(Math.abs(A[0]! - 5) - R) < 1e-9);
    expect(side0).toHaveLength(2);                                   // only the (open) head's R walls: none belong to the exit
    for (const w of side0) expect([w.A[1]!, w.E[1]!].sort()).toEqual([0.5, 0.75]);
  });
  it('a plugged exit, visibleOnly: no ring of the bore radius at the exit step (inside the wood); hidden lines keep it', () => {
    const b = side([{ ...thru, exitPlug: true }]);
    expect(ring(segs(b, BOTV, true), r, 0.125)).toHaveLength(0);
    expect(ring(segs(b, BOTV, false), r, 0.125)).toHaveLength(DRAWING_HOLE_SEGMENTS);
  });
  it('a plugged exit with an open head: the head\'s step-end ring (the bore\'s t=0 ring, radius r) stays tagged into', () => {
    const s = segs(side([{ ...thru, exitPlug: true }]), TOPV, false);
    const tagged = ring(s.filter((x) => x.into), r, 0.5);
    expect(tagged).toHaveLength(DRAWING_HOLE_SEGMENTS);
    for (const x of tagged) expect(x.into).toEqual([0, -1, 0]);
  });
  it('a plugged head with an open exit, from below, visibleOnly: the bore\'s far ring (radius r) stays tagged into', () => {
    const s = segs(side([{ ...thru, plug: true }]), BOTV, true);
    const tagged = ring(s.filter((x) => x.into), r, 0.125);
    expect(tagged).toHaveLength(DRAWING_HOLE_SEGMENTS);
    for (const x of tagged) expect(x.into).toEqual([0, 1, 0]);
  });
  it('an unplugged exit looked into from below keeps its bore far ring tagged into (the plug is what removes it)', () => {
    const s = segs(side([thru]), BOTV, true);
    expect(s.filter((x) => x.into && ring([x], r, 0.125).length === 1).length).toBeGreaterThan(0);
  });
  it('a plug on a hole outside the stock draws open, as the unplugged row', () => {
    const out = { ...cbore, inset: -1 };
    const open = segs(side([out]), TOPV, false);
    expect(open.length).toBeGreaterThan(0);
    expect(segs(side([{ ...out, plug: true }]), TOPV, false)).toEqual(open);
  });
});
