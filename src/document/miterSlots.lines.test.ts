import { describe, expect, it } from 'vitest';
import { miterSlotLines, slotFace, slotPrism } from './miterSlots';
import { miterSlotInStock } from './miterSlotFaults';
import { keptHalfSpace, miterCut, type MiterFields, type V3 } from './angleCuts';
import { dot } from './hulls';
import { createBoard } from './document';
import { holeDrawingSegments, miterSlotDrawingSegments } from './holeDrawing';
import { drawView, type View } from './drawing';
import { boardSnapPoints, toWorld } from './snapPoints';
import { onStock } from './mortises';
import { buildDiagrams } from './diagram';
import { miterSlotLine } from './splineText';
import { IMPERIAL } from '../units/length';
import type { Board, HoleRow, MiterSlot } from './types';

/**
 * Splined miters Task 5 (spec §5): a slot's lines (`miterSlotLines`, `mortiseLines`' visibility rule), its drawing segments,
 * its snap points and its diagram note. A flat part: length on x, thickness on y, width on z (position 0).
 */
const CASE = { length: 20, width: 10, thickness: 0.75 };
const CASE_MITER: MiterFields = { end: 'max', across: 'thickness', longSide: 'min', ratio: 1 };
/** A case slot, fault-free (asserted below): across the width 5 … 7, 0.4 in along the face's diagonal, 1/8" kerf, 1/4" deep. */
const SLOT: MiterSlot = { id: 's1', end: 'max', stationFrom: 'max', station: 3, long: 2, insetFrom: 'min', inset: 0.4, short: 0.125, depth: 0.25 };
function mitered(over: Partial<Board> = {}): Board {
  const b = createBoard({ id: 'side', name: 'Side', ...CASE, position: [0, 0, 0] });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut(CASE_MITER, b) }], ...over };
}
const slotted = (s: MiterSlot = SLOT, over: Partial<Board> = {}) => mitered({ miterSlots: [s], ...over });
/** Off the face: across the width 9 … 11 (U = 10). */
const OFF: MiterSlot = { ...SLOT, stationFrom: 'min', station: 9 };

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const W = (b: Board, p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
const close = (a: readonly number[], b: readonly number[], eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]!) <= eps);

describe('miterSlotLines (spec §5)', () => {
  it('the base slot is in the stock (clean)', () => {
    expect(miterSlotInStock(slotted(), SLOT)).toBe(true);
  });
  it('the mouth is 4 segments ON the miter plane, joined end to end', () => {
    const b = slotted();
    const l = miterSlotLines(b, SLOT, true);
    expect(l.mouth).toHaveLength(4);
    const h = keptHalfSpace(b, b.angleCuts[0]!)!;
    for (const [A, E] of l.mouth) {
      expect(Math.abs(dot(h.n, A) + h.d)).toBeLessThan(1e-9);
      expect(Math.abs(dot(h.n, E) + h.d)).toBeLessThan(1e-9);
    }
    for (let i = 0; i < 4; i += 1) expect(l.mouth[i]![1]).toEqual(l.mouth[(i + 1) % 4]![0]);
  });
  it('a blind slot has 4 walls, mouth to floor, `depth` along the face normal, and a 4-edge floor parallel to the face', () => {
    const b = slotted();
    const l = miterSlotLines(b, SLOT, true);
    const n = slotFace(b, 'max')!.n;
    expect(l.walls).toHaveLength(4);
    for (const [A, E] of l.walls) {
      const d = sub(E, A);
      for (let i = 0; i < 3; i += 1) expect(d[i]).toBeCloseTo(SLOT.depth * n[i]!, 12);
    }
    expect(l.floor).toHaveLength(4);
    const h = keptHalfSpace(b, b.angleCuts[0]!)!;
    for (const [A] of l.floor) expect(dot(h.n, A) + h.d).toBeCloseTo(SLOT.depth, 12);
  });
  it('a FAULTED slot (off the face) is clipped to the stock: no line in air; the far across-edge drawn nowhere', () => {
    const b = slotted(OFF);
    expect(miterSlotInStock(b, OFF)).toBe(false);
    const raw = miterSlotLines(b, OFF, true);
    expect(raw.mouth.flat().some((p) => !onStock(b, p))).toBe(true);   // the raw outline does run into air
    const l = miterSlotLines(b, OFF, false);
    for (const p of [...l.mouth, ...l.walls, ...l.floor].flat()) expect(onStock(b, p)).toBe(true);
    expect(l.mouth).toHaveLength(3);
    expect(l.walls).toHaveLength(2);
  });
  it('no usable miter: no lines', () => {
    const l = miterSlotLines(mitered({ angleCuts: [], miterSlots: [SLOT] }), SLOT, true);
    expect(l).toEqual({ mouth: [], walls: [], floor: [] });
  });
});

describe('drawing segments (spec §5, inv 47)', () => {
  it('miterSlotDrawingSegments: a slot\'s 12 lines, each tagged with it; a slot-free part\'s `[]`; holeDrawingSegments is the holes\' alone', () => {
    const pin: HoleRow = { id: 'r', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min', station: 3, count: 1, pitch: 0, acrossFrom: 'min', inset: 2 };
    const toward = [0.3, 0.5, 0.8];
    const segs = miterSlotDrawingSegments(slotted(SLOT, { holes: [pin] }), toward);
    expect(segs).toHaveLength(12);
    expect(segs.every((s) => s.id === SLOT.id)).toBe(true);
    expect(miterSlotDrawingSegments(mitered(), toward)).toEqual([]);
    // The holes' list never carries a slot (drawView takes the slots through `miterSlotDrawingSegments`, with their tag).
    expect(holeDrawingSegments(slotted(SLOT, { holes: [pin] }), toward)).toEqual(holeDrawingSegments(mitered({ holes: [pin] }), toward));
    expect(holeDrawingSegments(slotted(), toward)).toEqual([]);
  });
  it('visibleOnly: a clean slot draws its mouth only; a faulted one every clipped line', () => {
    const toward = [0.3, 0.5, 0.8];
    expect(miterSlotDrawingSegments(slotted(), toward, true)).toHaveLength(4);
    expect(miterSlotDrawingSegments(slotted(OFF), toward, true)).toHaveLength(3 + 2 + 3);
  });
  it('drawView, looking square at the miter face: the mouth is visible, the walls and floor hidden, each tagged with the slot', () => {
    const b = slotted();
    const n = slotFace(b, 'max')!.n;
    // Outward is −n (n points into the wood); board-local (l, w, t) → world (x, z, y) here, so map the direction by hand.
    const toward: [number, number, number] = [-n[0], -n[2], -n[1]];
    const right: [number, number, number] = [0, 0, 1];
    const up: [number, number, number] = [toward[1] * right[2] - toward[2] * right[1], toward[2] * right[0] - toward[0] * right[2], toward[0] * right[1] - toward[1] * right[0]];
    const view: View = { toward, right, up, title: 'Miter', rightName: '', upName: '' };
    const d = drawView([b], view);
    const tag = 'side:slot:s1';
    expect(d.visible.filter((s) => s.feature === tag)).toHaveLength(4);
    // Seen square on, each wall projects to a point (dropped); the floor's 4 edges are hidden behind the mouth's wood.
    expect(d.hidden.filter((s) => s.feature === tag)).toHaveLength(4);
    // From the opposite side the mouth is behind the part: hidden.
    const back: View = { ...view, toward: [-toward[0], -toward[1], -toward[2]], up: [-up[0], -up[1], -up[2]] };
    const e = drawView([b], back);
    expect(e.visible.filter((s) => s.feature === tag)).toHaveLength(0);
  });
});

describe('snap points (spec §5, inv 16)', () => {
  it('the mouth\'s 4 corners and its centre are offered; never a floor corner', () => {
    const b = slotted();
    const p = slotPrism(b, SLOT)!;
    const pts = boardSnapPoints(b);
    const has = (q: V3) => pts.some((s) => close(s.at, W(b, q)));
    for (const q of p.mouth) expect(has(q)).toBe(true);
    const c = [0, 1, 2].map((i) => p.mouth.reduce((a, q) => a + q[i]!, 0) / 4) as V3;
    expect(pts.find((s) => close(s.at, W(b, c)))?.kind).toBe('face-center');
    for (const q of p.floor) expect(has(q)).toBe(false);
    // A slot-free twin offers none of them.
    const plain = boardSnapPoints(mitered());
    expect(plain.some((s) => close(s.at, W(b, c)))).toBe(false);
  });
  it('a faulted slot offers its clipped mouth ends, none in air', () => {
    const b = slotted(OFF);
    const p = slotPrism(b, OFF)!;
    const pts = boardSnapPoints(b);
    for (const q of p.mouth.filter((x) => !onStock(b, x))) expect(pts.some((s) => close(s.at, W(b, q)))).toBe(false);
    for (const [A] of miterSlotLines(b, OFF, false).mouth) expect(pts.some((s) => close(s.at, W(b, A)))).toBe(true);
  });
});

describe('the part diagram\'s note (spec §9, inv 19)', () => {
  it('one line per slot, in splineText\'s words, on the view that draws the miter', () => {
    const second: MiterSlot = { ...SLOT, id: 's2', station: 7, long: 1 };
    // Holes into the min end and the top face open a view before and after the miter's (the width face's), so the note's view is
    // neither the first nor the last.
    const endPin: HoleRow = { id: 'e', face: 'length', from: 'min', diameter: 0.25, depth: 1, along: 'width', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 };
    const topPin: HoleRow = { id: 't', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min', station: 3, count: 1, pitch: 0, acrossFrom: 'min', inset: 2 };
    const b = slotted(SLOT, { miterSlots: [SLOT, second], holes: [endPin, topPin] });
    const views = buildDiagrams(b, IMPERIAL);
    expect(views.length).toBeGreaterThanOrEqual(3);
    const noted = views.filter((v) => v.slotNotes);
    expect(noted).toHaveLength(1);
    expect(noted[0]).not.toBe(views[0]);
    expect(noted[0]).not.toBe(views[views.length - 1]);
    expect(noted[0]!.angles.some((a) => a.id === 'm')).toBe(true);
    expect(noted[0]!.slotNotes).toEqual([
      { key: 's1', text: 'Spline slot 2" × 1/8", 1/4" deep, in the miter at the length max end' },
      { key: 's2', text: 'Spline slot 1" × 1/8", 1/4" deep, in the miter at the length max end' },
    ]);
    expect(miterSlotLine(slotted(), SLOT, IMPERIAL)).toBe('Spline slot 2" × 1/8", 1/4" deep, in the miter at the length max end');
  });
  it('a slot-free part\'s views carry no slotNotes key, and a slotted part opens no extra view', () => {
    const plain = buildDiagrams(mitered(), IMPERIAL);
    expect(plain.every((v) => !('slotNotes' in v))).toBe(true);
    const withSlot = buildDiagrams(slotted(), IMPERIAL);
    expect(withSlot.map((v) => v.key)).toEqual(plain.map((v) => v.key));
    const { slotNotes: _n, ...rest } = withSlot.find((v) => v.slotNotes)!;
    expect(rest).toEqual(plain.find((v) => v.key === rest.key));
  });
});
