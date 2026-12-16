import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { partGeometry } from './bodies';
import { holeVoid, type VoidPiece } from './holeFaults';
import { holePieces, holeRing, pieceRole, type Hole } from './holes';
import { DRAWING_HOLE_SEGMENTS, holeDrawingTagged } from './holeDrawing';
import { drawView, ISO, TOP } from './drawing';
import { buildDiagrams } from './diagram';
import { boardSnapPoints, fromWorld, toWorld } from './snapPoints';
import { IMPERIAL } from '../units/length';
import type { Board, HoleRow } from './types';

// fu 572, far-side counterbore spec §7: the exit counterbore in the X-ray void, the drawings, the part diagram and the snaps.
// Flat at turn 0: length on X, thickness on Y (up), width on Z. The hole's axis is at (5, ·, 2); 11/32" bore (r 11/64), a
// 7/8" counterbore 3/8" deep at the mouth (thickness max) and a 7/8" one 1/2" deep at the far face (R₂ 7/16).
const R: HoleRow = {
  id: 'x1', face: 'thickness', from: 'max', diameter: 11 / 32, depth: 'through', along: 'length', alongFrom: 'min',
  station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 2,
  head: 'counterbore', headDiameter: 7 / 8, headDepth: 3 / 8,
};
const RX: HoleRow = { ...R, exitHead: 'counterbore', exitHeadDiameter: 7 / 8, exitHeadDepth: 1 / 2 };
const r = 11 / 64, R2 = 7 / 16;
const part = (row: HoleRow, thickness = 1.5, over: Partial<Board> = {}) => createBoard({ id: 's', length: 12, width: 4, thickness, ...over, holes: [row] });
const holeOf = (b: Board): Hole => partGeometry(b).holes[0]!;
const BOTTOM = { ...TOP, toward: [0, -1, 0] as [number, number, number], up: [0, 0, 1] as [number, number, number] };

describe('holeVoid of an exit row (fu 572, spec §7)', () => {
  it('three pieces: the bore opens into the exit, whose step is an ANNULUS (R₂ to r) and whose mouth is capped', () => {
    const b = part(RX);
    const h = holeOf(b);
    const [, bore, exit] = holePieces(h) as [Hole, Hole, Hole];
    expect(pieceRole(exit)).toBe('exit');
    const pieces = holeVoid(b, h);
    expect(pieces).toHaveLength(3);
    const boreFar = holeRing(bore, bore.depth);
    // No disc across the bore at the exit step: no cap is the bore's far ring alone.
    expect(pieces.flatMap((p) => p.caps).some((c) => c.outer === boreFar && !c.inner)).toBe(false);
    expect(pieces[1]!.caps).toEqual([]);
    const ex = pieces[2]!;
    expect(ex.walls[0]).toBe(holeRing(exit, 0));
    expect(ex.walls[1]).toBe(holeRing(exit, exit.depth));
    expect(ex.caps).toHaveLength(2);
    expect(ex.caps[0]).toEqual({ outer: holeRing(exit, 0) });
    expect(ex.caps[1]!.outer).toBe(holeRing(exit, exit.depth));
    expect(ex.caps[1]!.inner).toBe(boreFar);
    // The mouth cap is a full disc of R₂ on the far face (y = 0); the annulus R₂ to r at y = 1/2.
    for (const p of ex.caps[0]!.outer!) { expect(p[2]).toBeCloseTo(0, 12); expect(Math.hypot(p[0] - 5, p[1] - 2)).toBeCloseTo(R2, 12); }
    for (const p of ex.caps[1]!.outer!) { expect(p[2]).toBeCloseTo(0.5, 12); expect(Math.hypot(p[0] - 5, p[1] - 2)).toBeCloseTo(R2, 12); }
    for (const p of ex.caps[1]!.inner!) { expect(p[2]).toBeCloseTo(0.5, 12); expect(Math.hypot(p[0] - 5, p[1] - 2)).toBeCloseTo(r, 12); }
  });
  it('a row without the exit keeps its two pieces and the bore\'s far cap', () => {
    const b = part(R);
    const pieces = holeVoid(b, holeOf(b));
    expect(pieces).toHaveLength(2);
    expect(pieces[1]!.caps).toHaveLength(1);
  });
  it('heads that meet (a faulted 3/4" part): the union, each piece capped on its face, the step an annulus on the wider (fu 1091)', () => {
    // Equal heads open into each other at the junction (no cap there); a wider head carries the step's annulus.
    for (const [row, toward] of [[RX, null], [{ ...RX, headDiameter: 1 }, 'entry'], [{ ...RX, exitHeadDiameter: 1 }, 'exit']] as const) {
      const b = part(row, 0.75);
      const pieces = holeVoid(b, holeOf(b));
      expect(pieces).toHaveLength(2);
      expect(pieces.map((p) => p.caps.length)).toEqual([toward === 'entry' ? 2 : 1, toward === 'exit' ? 2 : 1]);
      // Every ring lies within the part (nothing in air past either face) and the junction rings agree across the pieces.
      for (const p of pieces) for (const r of p.walls) for (const q of r) { expect(q[2]).toBeGreaterThanOrEqual(-1e-9); expect(q[2]).toBeLessThanOrEqual(0.75 + 1e-9); }
      const [n, f] = pieces as [VoidPiece, VoidPiece];
      expect(n.walls[1][0]![2]).toBeCloseTo(f.walls[1][0]![2], 12);
      const ann = [...n.caps, ...f.caps].find((c) => c.inner);
      if (toward) expect(ann!.inner![0]![2]).toBeCloseTo(ann!.outer![0]![2], 12);
      else expect(ann).toBeUndefined();
    }
  });
});

/** Every rim line on the ring of radius `rad` about the axis at local thickness `y`, from the tagged lines. */
const ringAt = (b: Board, lines: ReturnType<typeof holeDrawingTagged>, y: number, rad: number) => lines.filter((l) => [l.A, l.E].every((p) => {
  const q = fromWorld(b, p);
  return Math.abs(q.thickness - y) < 1e-9 && Math.abs(Math.hypot(q.length - 5, q.width - 2) - rad) < 1e-9;
}));

describe('headedLines of an exit row (fu 572, spec §7: R9 mirrored)', () => {
  const b = part(RX);
  it('under visibleOnly both mouth rims (R and R₂) are kept and neither is into-tagged', () => {
    for (const toward of [TOP.toward, BOTTOM.toward, ISO.toward]) {
      const lines = holeDrawingTagged(b, toward, true);
      for (const y of [1.5, 0]) {
        const ring = ringAt(b, lines, y, 7 / 16);
        expect(ring, `${toward} ${y}`).toHaveLength(DRAWING_HOLE_SEGMENTS);
        expect(ring.every((l) => l.into === undefined)).toBe(true);
      }
    }
  });
  it('the exit step\'s inner ring (r, the bore\'s far ring) is into-tagged along the axis INTO the exit head (+thickness)', () => {
    const ring = ringAt(b, holeDrawingTagged(b, ISO.toward), 0.5, r);
    expect(ring).toHaveLength(DRAWING_HOLE_SEGMENTS);
    for (const l of ring) {
      expect(l.into![0]).toBeCloseTo(0, 12);
      expect(l.into![1]).toBeCloseTo(1, 12);
      expect(l.into![2]).toBeCloseTo(0, 12);
    }
    // The entry's inner ring keeps its own: into the entry head (−thickness).
    for (const l of ringAt(b, holeDrawingTagged(b, ISO.toward), 1.125, r)) expect(l.into![1]).toBeCloseTo(-1, 12);
  });
  it('under visibleOnly the exit\'s inner ring is kept only when seen into the exit head (from below)', () => {
    expect(ringAt(b, holeDrawingTagged(b, BOTTOM.toward, true), 0.5, r)).toHaveLength(DRAWING_HOLE_SEGMENTS);
    expect(ringAt(b, holeDrawingTagged(b, TOP.toward, true), 0.5, r)).toHaveLength(0);
    expect(ringAt(b, holeDrawingTagged(b, ISO.toward, true), 0.5, r)).toHaveLength(0);
  });
  it('drawView from below shows the exit\'s inner ring solid (the part\'s own wood does not hide it)', () => {
    const d = drawView([b], BOTTOM);
    const rad = (p: number[]) => Math.hypot(p[0]! - 5, p[1]! - 2);
    // From below the entry's inner ring (at 1 1/8) projects onto the same circle but is hidden: only the exit's is visible.
    expect(d.visible.filter(({ a, b: e }) => Math.abs(rad(a) - r) < 1e-6 && Math.abs(rad(e) - r) < 1e-6)).toHaveLength(DRAWING_HOLE_SEGMENTS);
  });
  it.each([['meeting heads, 3/4"', 0.75], ['an exit deeper than the part, 0.4"', 0.4]] as const)('a faulted row (%s) draws no line outside the part\'s box', (_n, T) => {
    const f = part(RX, T);
    expect(partGeometry(f).holes).toHaveLength(1);
    for (const from of ['max', 'min'] as const) {
      const g = part({ ...RX, from }, T);
      for (const toward of [TOP.toward, BOTTOM.toward, ISO.toward, [0, 0, 1]]) {
        const lines = holeDrawingTagged(g, toward);
        expect(lines.length).toBeGreaterThan(0);
        for (const l of lines) for (const p of [l.A, l.E]) {
          const q = fromWorld(g, p);
          expect(q.thickness).toBeGreaterThanOrEqual(-1e-9);
          expect(q.thickness).toBeLessThanOrEqual(T + 1e-9);
        }
      }
    }
  });
});

describe('a head that outruns the part, drawn without hidden lines (fu 1092, closed by measurement)', () => {
  // fu 577 (1) clamps the head's far ring onto the far face. Seen from that face it is the head's visible edge there: with
  // hidden lines off (the exploded isometric, the section figure) it must still be drawn, and drawn VISIBLE. A faulted row is
  // never culled under visibleOnly (only clean rows are), and drawView classes a ring on the near face as seen.
  const ISO_BELOW = { ...ISO, toward: [ISO.toward[0], -ISO.toward[1], ISO.toward[2]] as [number, number, number], up: [ISO.up[0], -ISO.up[1], ISO.up[2]] as [number, number, number] };
  it.each([['max', ISO_BELOW, 0], ['min', ISO, 0.75], ['max', BOTTOM, 0]] as const)('from %s, the far ring is in visibleOnly\'s lines and drawn visible', (from, view, farY) => {
    const b = part({ ...R, from, headDepth: 1 }, 0.75);
    const far = holeDrawingTagged(b, view.toward, true).filter((l) => [l.A, l.E].every((p) => Math.abs(fromWorld(b, p).thickness - farY) < 1e-9));
    expect(far).toHaveLength(DRAWING_HOLE_SEGMENTS);
    const proj = (p: readonly number[]) => [0, 1].map((k) => { const ax = k === 0 ? view.right : view.up; return p[0]! * ax[0] + p[1]! * ax[1] + p[2]! * ax[2]; });
    const key = (a: readonly number[], e: readonly number[]) => [a, e].map((q) => q.map((x) => x.toFixed(6)).join(',')).sort().join('|');
    const want = new Set(far.map((l) => key(proj(l.A), proj(l.E))));
    for (const hiddenLines of [false, true]) {
      const d = drawView([b], view, undefined, { hiddenLines });
      const seen = new Set(d.visible.filter((s) => s.feature).map((s) => key(s.a, s.b)));
      for (const k of want) expect(seen.has(k), `${from} hiddenLines ${hiddenLines}`).toBe(true);
    }
  });
});

describe('the part diagram of an exit row (fu 572, spec §7)', () => {
  // A rabbet opens the width view (the side view); a dado on thickness min opens the exit face's view.
  const rabbet = { id: 'c1', face: 'width' as const, from: 'min' as const, across: 'length' as const, offset: 0, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
  const dado = { id: 'c2', face: 'thickness' as const, from: 'min' as const, across: 'width' as const, offset: 9, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 };
  const views = (row: HoleRow) => buildDiagrams(part(row, 1.5, { cuts: [rabbet, dado] }), IMPERIAL);
  it('the exit face\'s view carries headR R₂; the entry face\'s keeps R', () => {
    const v = views(RX);
    expect(v.find((x) => x.key === 'thickness|min')!.holes[0]).toMatchObject({ r: r, headR: R2 });
    expect(v.find((x) => x.key === 'thickness|max')!.holes[0]).toMatchObject({ r: r, headR: 7 / 16 });
    // Without the exit, the far view's circle has no head ring.
    expect('headR' in views(R).find((x) => x.key === 'thickness|min')!.holes[0]!).toBe(false);
  });
  it('heads that meet (fu 1091): no bore circle; the union\'s narrowest opening, and each face\'s mouth ring when wider', () => {
    const meetViews = (row: HoleRow) => {
      const v = buildDiagrams(part(row, 0.75, { cuts: [rabbet, dado] }), IMPERIAL);
      return { entry: v.find((x) => x.key === 'thickness|max')!.holes[0]!, exit: v.find((x) => x.key === 'thickness|min')!.holes[0]! };
    };
    // Equal heads: one 7/8" opening straight through, no second ring on either face.
    const eq = meetViews(RX);
    expect(eq.entry.r).toBe(7 / 16); expect('headR' in eq.entry).toBe(false);
    expect(eq.exit.r).toBe(7 / 16); expect('headR' in eq.exit).toBe(false);
    // Entry wider (1"): seen through, the 7/8" exit; the entry face's mouth ring is the 1".
    const ew = meetViews({ ...RX, headDiameter: 1 });
    expect(ew.entry).toMatchObject({ r: 7 / 16, headR: 0.5 });
    expect(ew.exit.r).toBe(7 / 16); expect('headR' in ew.exit).toBe(false);
    // Exit wider (1"): mirrored.
    const xw = meetViews({ ...RX, exitHeadDiameter: 1 });
    expect(xw.exit).toMatchObject({ r: 7 / 16, headR: 0.5 });
    expect(xw.entry.r).toBe(7 / 16); expect('headR' in xw.entry).toBe(false);
  });
  it.each(['max', 'min'] as const)('the side view\'s exit box spans the far 1/2" axially and ±R₂ across (from %s)', (from) => {
    const s = views({ ...RX, from }).find((x) => x.key === 'width|min')!.holeSides[0]!;
    expect(s.exit).toBeDefined();
    const ax = s.axis === 'v' ? s.exit!.v : s.exit!.h;
    const lat = s.axis === 'v' ? s.exit!.h : s.exit!.v;
    expect(ax).toEqual(from === 'max' ? [0, 0.5] : [1, 1.5]);
    expect(lat[0]).toBeCloseTo(5 - R2, 12);
    expect(lat[1]).toBeCloseTo(5 + R2, 12);
    // The exit opens on the far side, the head on the mouth side: opposite ends of the hole's box.
    expect(s.exit!.mouth).not.toBe(s.head!.mouth);
    expect(s.exit!.mouth.slice(0, 1)).toBe(s.head!.mouth.slice(0, 1));
    expect('exit' in views({ ...R, from }).find((x) => x.key === 'width|min')!.holeSides[0]!).toBe(false);
  });
});

describe('snap points of an exit row (fu 572, spec §7)', () => {
  const near = (pts: ReturnType<typeof boardSnapPoints>, at: readonly number[]) => pts.filter((p) => p.at.every((v, i) => Math.abs(v - at[i]!) < 1e-9));
  it.each(['max', 'min'] as const)('the exit counterbore\'s floor centre, on the axis 1/2" in from the far face (from %s)', (from) => {
    const b = part({ ...RX, from });
    const plain = boardSnapPoints(part({ ...R, from }));
    const pts = boardSnapPoints(b);
    expect(pts).toHaveLength(plain.length + 1);
    const f = near(pts, toWorld(b, { length: 5, width: 2, thickness: from === 'max' ? 0.5 : 1 }));
    expect(f).toHaveLength(1);
    expect(f[0]!.kind).toBe('face-center');
  });
  it('heads that meet leave no exit floor to mark', () => {
    const b = part(RX, 0.75);
    expect(near(boardSnapPoints(b), toWorld(b, { length: 5, width: 2, thickness: 0.5 }))).toHaveLength(0);
  });
});
