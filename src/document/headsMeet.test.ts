import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { partGeometry } from './bodies';
import { headsMeet, HOLE_SEGMENTS, holePieces, holeRims, pieceRole, type Hole } from './holes';
import type { HoleRow } from './types';
import { DRAWING_HOLE_SEGMENTS, holeDrawingTagged } from './holeDrawing';
import { drawView, ISO, TOP } from './drawing';
import { boardSnapPoints, fromWorld } from './snapPoints';

// fu 1091, heads-meet spec §2: the ONE decider of what a heads-meet row's union looks like along its axis. Fixture: an 11/32"
// through bore, a 3/8"-deep counterbore at the mouth and a 1/2"-deep far-side one; in 3/4" stock they meet (the exit's floor
// at t = 1/4", the entry's at 3/8").
const RX: HoleRow = {
  id: 'x1', face: 'thickness', from: 'max', diameter: 11 / 32, depth: 'through', along: 'length', alongFrom: 'min',
  station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 2,
  head: 'counterbore', headDiameter: 7 / 8, headDepth: 3 / 8, exitHead: 'counterbore', exitHeadDiameter: 7 / 8, exitHeadDepth: 1 / 2,
};
const SINK: HoleRow = { ...RX, head: 'countersink', headDepth: undefined, headAngle: 82 };
const holeOf = (row: HoleRow, thickness = 0.75): Hole => partGeometry(createBoard({ id: 's', length: 12, width: 4, thickness, holes: [row] })).holes[0]!;
const r = 11 / 64;

describe('headsMeet (fu 1091, spec §2)', () => {
  it('is null for a clean exit row, a headed row with no exit and a plain hole', () => {
    expect(headsMeet(holeOf(RX, 1.5))).toBeNull();
    expect(headsMeet(holeOf({ ...RX, exitHead: undefined, exitHeadDiameter: undefined, exitHeadDepth: undefined }, 0.25))).toBeNull();
    expect(headsMeet(holeOf({ ...RX, head: undefined, headDiameter: undefined, headDepth: undefined, exitHead: undefined, exitHeadDiameter: undefined, exitHeadDepth: undefined }))).toBeNull();
  });
  it('touching heads (3/8 + 3/8 in 3/4") meet: the bore has no length', () => {
    expect(headsMeet(holeOf({ ...RX, exitHeadDepth: 3 / 8 }))).not.toBeNull();
  });
  it('equal heads: one smooth wall, the junction at the exit floor, no step, no crease', () => {
    const m = headsMeet(holeOf(RX))!;
    expect(m.at).toBeCloseTo(0.25, 12);
    expect(m.near!.depth).toBeCloseTo(0.25, 12);
    expect(m.far!.depth).toBeCloseTo(0.5, 12);
    expect(m.step).toBeNull();
    expect(m.crease).toBe(false);
  });
  it('entry wider: the junction at the entry floor, a step facing the entry (R₁ to R₂)', () => {
    const m = headsMeet(holeOf({ ...RX, headDiameter: 1 }))!;
    expect(m.at).toBeCloseTo(0.375, 12);
    expect(m.far!.depth).toBeCloseTo(0.375, 12);
    expect(m.step).toEqual({ outer: 0.5, inner: 7 / 16, toward: 'entry' });
  });
  it('exit wider: the junction at the exit floor, a step facing the exit (R₂ to R₁)', () => {
    const m = headsMeet(holeOf({ ...RX, exitHeadDiameter: 1 }))!;
    expect(m.at).toBeCloseTo(0.25, 12);
    expect(m.near!.depth).toBeCloseTo(0.25, 12);
    expect(m.step).toEqual({ outer: 0.5, inner: 7 / 16, toward: 'exit' });
  });
  it('a countersink narrower than R₂ at the exit floor: a step from R₂ in to the cone there', () => {
    const h = holeOf(SINK);
    const head = holePieces(h).find((p) => pieceRole(p) === 'head')!;
    const cAt = 7 / 16 + ((r - 7 / 16) * 0.25) / head.depth;
    const m = headsMeet(h)!;
    expect(m.at).toBeCloseTo(0.25, 12);
    expect(m.near!.tip).toBeCloseTo(cAt, 12);
    expect(m.near!.radius).toBe(7 / 16);
    expect(m.step!.outer).toBe(7 / 16);
    expect(m.step!.inner).toBeCloseTo(cAt, 12);
    expect(m.step!.toward).toBe('exit');
    expect(m.crease).toBe(false);
  });
  it('a countersink still wider than R₂ at the exit floor: the junction where the cone narrows to R₂, a crease, no step', () => {
    const h = holeOf({ ...SINK, headDiameter: 1, exitHeadDiameter: 1 / 2 });
    const d1 = holePieces(h).find((p) => pieceRole(p) === 'head')!.depth;
    const m = headsMeet(h)!;
    expect(m.at).toBeCloseTo((d1 * (0.5 - 0.25)) / (0.5 - r), 12);
    expect(m.at).toBeGreaterThan(0.25);
    expect(m.near!.tip).toBeCloseTo(0.25, 12);
    expect(m.far!.depth).toBeCloseTo(0.75 - m.at, 12);
    expect(m.step).toBeNull();
    expect(m.crease).toBe(true);
  });
  it('a head that swallows the other end: no far piece (entry wider, through) or no near piece (exit wider, through)', () => {
    const a = headsMeet(holeOf({ ...RX, headDiameter: 1, headDepth: 0.8 }))!;
    expect(a.at).toBeCloseTo(0.75, 12);
    expect(a.far).toBeNull();
    expect(a.step).toBeNull();
    const b = headsMeet(holeOf({ ...RX, exitHeadDiameter: 1, exitHeadDepth: 0.8 }))!;
    expect(b.at).toBe(0);
    expect(b.near).toBeNull();
    expect(b.step).toBeNull();
  });
  it('the drawn profile is the union of the stored head and exit, everywhere along the axis (swept)', () => {
    const rows: HoleRow[] = [];
    for (const R1 of [0.4, 0.5, 0.6]) for (const R2 of [0.3, 0.5, 0.7]) for (const d1 of [0.3, 0.5, 0.9]) for (const d2 of [0.3, 0.5, 0.9]) {
      rows.push({ ...RX, headDiameter: 2 * R1, headDepth: d1, exitHeadDiameter: 2 * R2, exitHeadDepth: d2 });
    }
    for (const R1 of [0.4, 0.6, 1]) for (const R2 of [0.2, 0.3, 0.5]) for (const d2 of [0.3, 0.5, 0.9]) {
      rows.push({ ...SINK, headDiameter: 2 * R1, exitHeadDiameter: 2 * R2, exitHeadDepth: d2 });
    }
    let met = 0;
    for (const row of rows) {
      const h = holeOf(row);
      const m = headsMeet(h);
      if (!m) continue;
      met += 1;
      const ps = holePieces(h);
      const head = ps.find((p) => pieceRole(p) === 'head')!;
      const exit = ps.find((p) => pieceRole(p) === 'exit')!;
      const headR = (t: number) => (t > head.depth + 1e-12 ? 0 : head.tip === undefined ? head.radius : head.radius + ((head.tip - head.radius) * t) / head.depth);
      const exitR = (t: number) => (t < h.depth - exit.depth - 1e-12 ? 0 : exit.radius);
      const pieceR = (p: Hole | null, t: number, from: number) => {
        if (!p || t < from - 1e-12 || t > from + p.depth + 1e-12) return 0;
        const s = t - from;
        return p.tip === undefined ? p.radius : p.radius + ((p.tip - p.radius) * s) / p.depth;
      };
      for (let k = 1; k < 200; k += 1) {
        const t = (k / 200) * h.depth;
        if (Math.abs(t - m.at) < 1e-6) continue;
        const want = Math.max(headR(t), exitR(t));
        const got = t < m.at ? pieceR(m.near, t, 0) : pieceR(m.far ? { ...m.far, depth: m.far.depth } : null, h.depth - t, 0);
        expect(got, `${JSON.stringify(row)} t=${t}`).toBeCloseTo(want, 9);
      }
    }
    expect(met).toBeGreaterThan(30);
  });
});

/** Each closed loop of `segs` as [t from the entry face, radius], rounded; segments grouped by their first point's (t, radius). */
function loopsOf(h: Hole, segs: readonly (readonly [readonly number[], readonly number[]])[]): string[] {
  const key = (p: readonly number[]) => `${(0.75 - p[2]!).toFixed(4)}@${Math.hypot(p[0]! - 5, p[1]! - 2).toFixed(4)}`;
  const n = new Map<string, number>();
  for (const [a, e] of segs) {
    expect(key(a)).toBe(key(e));   // every segment lies on one ring
    n.set(key(a), (n.get(key(a)) ?? 0) + 1);
  }
  expect([...n.values()].every((c) => c === HOLE_SEGMENTS), `${h.row}`).toBe(true);
  return [...n.keys()].sort();
}
const ring = (t: number, rad: number) => `${t.toFixed(4)}@${rad.toFixed(4)}`;

describe('holeRims of a heads-meet row (fu 1091, spec §3)', () => {
  it.each([
    ['equal heads: the two mouths only', RX, () => [ring(0, 7 / 16), ring(0.75, 7 / 16)]],
    ['entry wider: the step at the entry floor', { ...RX, headDiameter: 1 }, () => [ring(0, 0.5), ring(0.375, 0.5), ring(0.375, 7 / 16), ring(0.75, 7 / 16)]],
    ['exit wider: the step at the exit floor', { ...RX, exitHeadDiameter: 1 }, () => [ring(0, 7 / 16), ring(0.25, 7 / 16), ring(0.25, 0.5), ring(0.75, 0.5)]],
    ['a countersink narrower than R₂ there: the step at the exit floor, in to the cone', SINK, (h: Hole) => [ring(0, 7 / 16), ring(0.25, headsMeet(h)!.near!.tip!), ring(0.25, 7 / 16), ring(0.75, 7 / 16)]],
    ['a countersink crossing R₂: one crease ring', { ...SINK, headDiameter: 1, exitHeadDiameter: 1 / 2 }, (h: Hole) => [ring(0, 0.5), ring(headsMeet(h)!.at, 0.25), ring(0.75, 0.25)]],
    ['an entry head swallowing the far end: its two rings', { ...RX, headDiameter: 1, headDepth: 0.8 }, () => [ring(0, 0.5), ring(0.75, 0.5)]],
    ['an exit swallowing the entry end: its two rings', { ...RX, exitHeadDiameter: 1, exitHeadDepth: 0.8 }, () => [ring(0, 0.5), ring(0.75, 0.5)]],
  ] as const)('%s', (_n, row, want) => {
    const h = holeOf(row as HoleRow);
    expect(loopsOf(h, holeRims(h))).toEqual([...want(h)].sort());
  });
});

describe('Plans lines of a heads-meet row (fu 1091, spec §3: headedLines)', () => {
  const boardOf = (row: HoleRow) => createBoard({ id: 's', length: 12, width: 4, thickness: 0.75, holes: [row] });
  const rimKey = (b: ReturnType<typeof boardOf>, p: readonly number[]) => {
    const q = fromWorld(b, p as [number, number, number]);
    return `${(0.75 - q.thickness).toFixed(4)}@${Math.hypot(q.length - 5, q.width - 2).toFixed(4)}`;
  };
  const cases = [
    ['equal heads', RX],
    ['entry wider', { ...RX, headDiameter: 1 }],
    ['exit wider', { ...RX, exitHeadDiameter: 1 }],
    ['a countersink narrower than R₂ there', SINK],
    ['a countersink crossing R₂', { ...SINK, headDiameter: 1, exitHeadDiameter: 1 / 2 }],
  ] as const;
  it.each(cases)('%s: the rings are holeRims\' (iso), the walls two per piece, all within the part', (_n, row) => {
    const b = boardOf(row as HoleRow);
    const h = partGeometry(b).holes[0]!;
    const m = headsMeet(h)!;
    const lines = holeDrawingTagged(b, ISO.toward);
    const rims = lines.filter((l) => rimKey(b, l.A) === rimKey(b, l.E));
    const walls = lines.filter((l) => rimKey(b, l.A) !== rimKey(b, l.E));
    const got = [...new Set(rims.map((l) => rimKey(b, l.A)))].sort();
    expect(got).toEqual(loopsOf(h, holeRims(h)));
    expect(rims).toHaveLength(got.length * DRAWING_HOLE_SEGMENTS);
    expect(walls).toHaveLength(2 * [m.near, m.far].filter(Boolean).length);
    for (const l of lines) for (const p of [l.A, l.E]) {
      const q = fromWorld(b, p);
      expect(q.thickness).toBeGreaterThanOrEqual(-1e-9);
      expect(q.thickness).toBeLessThanOrEqual(0.75 + 1e-9);
    }
    // Only a junction ring is into-tagged: along the axis from the mouth the step faces (entry: down, −Y; exit: up), a crease from the entry.
    const tagged = rims.filter((l) => l.into);
    expect(tagged).toHaveLength(m.step ? 2 * DRAWING_HOLE_SEGMENTS : m.crease ? DRAWING_HOLE_SEGMENTS : 0);
    for (const l of tagged) {
      expect(Math.abs(0.75 - fromWorld(b, l.A).thickness - m.at)).toBeLessThan(1e-9);
      expect(l.into![1]).toBeCloseTo(m.step?.toward === 'exit' ? 1 : -1, 12);
    }
  });
  it.each(cases)('%s: edge-on (front), one segment per ring', (_n, row) => {
    const b = boardOf(row as HoleRow);
    const h = partGeometry(b).holes[0]!;
    const rings = loopsOf(h, holeRims(h)).length;
    const m = headsMeet(h)!;
    expect(holeDrawingTagged(b, [0, 0, 1])).toHaveLength(rings + 2 * [m.near, m.far].filter(Boolean).length);
  });
  it('drawView: a step is seen from the mouth it faces (entry wider from the top, exit wider from below), solid', () => {
    const BOTTOM = { ...TOP, toward: [0, -1, 0] as [number, number, number], up: [0, 0, 1] as [number, number, number] };
    for (const [row, view] of [[{ ...RX, headDiameter: 1 }, TOP], [{ ...RX, exitHeadDiameter: 1 }, BOTTOM]] as const) {
      const d = drawView([boardOf(row)], view);
      // The axis at local (length 5, width 2): world (5, ·, 2), projected onto the view's right and up.
      const cx = 5 * view.right[0] + 2 * view.right[2], cy = 5 * view.up[0] + 2 * view.up[2];
      const rad = (p: readonly number[]) => Math.hypot(p[0]! - cx, p[1]! - cy);
      // The inner ring (7/16) of the step: no mouth has that radius on this side, so a visible 7/16 ring is the step's.
      expect(d.visible.filter(({ a, b: e }) => Math.abs(rad(a) - 7 / 16) < 1e-6 && Math.abs(rad(e) - 7 / 16) < 1e-6)).toHaveLength(DRAWING_HOLE_SEGMENTS);
    }
  });
});

describe('floor snaps of a heads-meet row (fu 1091, spec §3)', () => {
  /** The local thickness of every snap point on the hole's axis (length 5, width 2), from the far face (0) up. */
  const onAxis = (row: HoleRow, thickness = 0.75) => {
    const b = createBoard({ id: 's', length: 12, width: 4, thickness, holes: [row] });
    return boardSnapPoints(b).map((q) => fromWorld(b, q.at)).filter((q) => Math.abs(q.length - 5) < 1e-9 && Math.abs(q.width - 2) < 1e-9).map((q) => Number(q.thickness.toFixed(6))).sort();
  };
  it.each([
    ['equal heads: the two mouth centres only', RX, [0, 0.75]],
    ['entry wider: the step at the entry floor', { ...RX, headDiameter: 1 }, [0, 0.375, 0.75]],
    ['exit wider: the step at the exit floor', { ...RX, exitHeadDiameter: 1 }, [0, 0.5, 0.75]],
    ['a countersink narrower than R₂ there: the step at the exit floor', SINK, [0, 0.5, 0.75]],
    ['a countersink crossing R₂: no floor', { ...SINK, headDiameter: 1, exitHeadDiameter: 1 / 2 }, [0, 0.75]],
  ] as const)('%s', (_n, row, want) => {
    expect(onAxis(row as HoleRow)).toEqual(want);
  });
  it('a clean exit row keeps both floors (the control)', () => {
    expect(onAxis(RX, 1.5)).toEqual([0, 0.5, 1.125, 1.5]);
  });
});
