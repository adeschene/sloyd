import { describe, expect, it } from 'vitest';
import { biscuitLens, miterSlotLines, slotFace, slotPrism } from './miterSlots';
import { miterSlotFaults, miterSlotInStock } from './miterSlotFaults';
import { miterCut, type MiterFields, type V3 } from './angleCuts';
import { biscuitSpec } from './biscuitModel';
import { createBoard } from './document';
import { miterSlotDrawingSegments } from './holeDrawing';
import { drawView, type View } from './drawing';
import { boardSnapPoints, toWorld } from './snapPoints';
import { onStock } from './mortises';
import { buildDiagrams } from './diagram';
import { featureTag, partFeatures } from './featureKeys';
import { IMPERIAL } from '../units/length';
import type { Board, BiscuitSize, MiterSlot } from './types';

/*
 * Biscuits Task 4 (biscuits spec §3.1, §5; invs 16, 47): a biscuit slot's lines follow the DRAWN lens — its mouth on the face,
 * the arc on each of its two v-walls, nothing across the curved floor — and so do its drawing segments; its snap points are the
 * mouth's (no floor point); the part diagram names it. A slot without `biscuit` is pinned by `miterSlots.lines.test.ts`.
 */

const FRAME: MiterFields = { end: 'max', across: 'width', longSide: 'min', ratio: 1 };
/** A 20 × 2 × 3/4" rail (length on x, thickness on y, width on z), its max end frame-mitered at 45°. */
function rail(over: Partial<Board> = {}): Board {
  const b = createBoard({ id: 'rail', name: 'Rail', length: 20, width: 2, thickness: 0.75, position: [0, 0, 0] });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut(FRAME, b) }], ...over };
}
/** A biscuit slot at `biscuitSpec(size)`'s numbers, centred on the miter face unless `station` says otherwise. */
function biscuitSlot(o: { size?: BiscuitSize; station?: number } = {}): MiterSlot {
  const sp = biscuitSpec(o.size ?? '10');
  const f = slotFace(rail(), 'max')!;
  return {
    id: 'b1', end: 'max', stationFrom: 'min', station: o.station ?? (f.U - sp.long) / 2, long: sp.long,
    insetFrom: 'min', inset: (f.V - sp.short) / 2, short: sp.short, depth: sp.depth, biscuit: o.size ?? '10',
  };
}
const plainOf = (s: MiterSlot): MiterSlot => { const { biscuit: _b, ...rest } = s; return rest; };
const SLOT = biscuitSlot();
/** Off the face's +u end: the chord runs past it. */
const OFF = biscuitSlot({ station: slotFace(rail(), 'max')!.U - biscuitSpec('10').long / 2 });
const slotted = (s: MiterSlot = SLOT) => rail({ miterSlots: [s] });

const W = (b: Board, p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
const close = (a: readonly number[], b: readonly number[], eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]!) <= eps);
const chain = (q: V3[]) => q.slice(0, -1).map((x, i) => [x, q[i + 1]!] as [V3, V3]);

describe('the fixture', () => {
  it('the centred #10 is fault-free; the off-face one is faulted; the drawn lens has interior arc vertices', () => {
    expect(miterSlotFaults(slotted(), SLOT)).toEqual([]);
    expect(miterSlotInStock(slotted(OFF), OFF)).toBe(false);
    expect(biscuitLens(slotted(), SLOT, 'drawn')!.near.length).toBeGreaterThan(4);
  });
});

describe('miterSlotLines: a biscuit slot (spec §5, inv 16)', () => {
  it('a clean slot: the mouth rectangle, the two DRAWN arcs vertex for vertex, and no floor line', () => {
    const b = slotted();
    const l = miterSlotLines(b, SLOT, true);
    const lens = biscuitLens(b, SLOT, 'drawn')!;
    const p = slotPrism(b, SLOT)!;
    expect(l.mouth).toEqual(p.mouth.map((x, i) => [x, p.mouth[(i + 1) % 4]!]));
    expect(l.walls).toEqual([...chain(lens.near), ...chain(lens.far)]);
    expect(l.floor).toEqual([]);
  });
  it('no line reaches the box floor (the flat floor is not drawn)', () => {
    const b = slotted();
    const p = slotPrism(b, SLOT)!;
    const pts = Object.values(miterSlotLines(b, SLOT, true)).flat(2) as V3[];
    for (const q of p.floor) expect(pts.some((x) => close(x, q))).toBe(false);
  });
  it('a FAULTED slot (off the face) is clipped to the stock: no line in air, still no floor line (SM-R5)', () => {
    const b = slotted(OFF);
    const raw = miterSlotLines(b, OFF, true);
    expect([...raw.mouth, ...raw.walls].flat().some((x) => !onStock(b, x))).toBe(true);   // the raw lines do run into air
    const l = miterSlotLines(b, OFF, false);
    for (const x of [...l.mouth, ...l.walls].flat()) expect(onStock(b, x)).toBe(true);
    expect(l.floor).toEqual([]);
    expect(l.mouth).toHaveLength(3);
    expect(l.walls.length).toBeGreaterThan(0);
    expect(l.walls.length).toBeLessThan(raw.walls.length);
  });
  it('a slot without `biscuit` (the same numbers) keeps the box lines: 4 walls and a 4-edge floor', () => {
    const plain = plainOf(SLOT);
    const l = miterSlotLines(slotted(plain), plain, true);
    expect(l.walls).toHaveLength(4);
    expect(l.floor).toHaveLength(4);
  });
});

describe('drawing segments (spec §5, inv 47)', () => {
  const toward = [0.3, 0.5, 0.8];
  it('a clean slot: its mouth outline then its two arcs, tagged with it; visibleOnly the mouth only', () => {
    const b = slotted();
    const lens = biscuitLens(b, SLOT, 'drawn')!;
    const arcs = 2 * (lens.near.length - 1);
    const segs = miterSlotDrawingSegments(b, toward);
    expect(segs).toHaveLength(4 + arcs);
    expect(segs.every((s) => s.id === SLOT.id)).toBe(true);
    const walls = [...chain(lens.near), ...chain(lens.far)].map(([A, E]) => [W(b, A), W(b, E)]);
    expect(segs.slice(4).map((s) => [s.A, s.E])).toEqual(walls);
    const floor = slotPrism(b, SLOT)!.floor.map((q) => W(b, q));
    for (const s of segs) for (const q of floor) expect(close(s.A, q) || close(s.E, q)).toBe(false);
    expect(miterSlotDrawingSegments(b, toward, true)).toHaveLength(4);
  });
  it('an arc edge-on to the view is the ONE segment it projects to (ruling R2), its ends the arc\'s extremes', () => {
    // The rail's blade plane (u, n) is level here (v is the thickness, world y): looking along world z it is edge-on.
    const b = slotted();
    const lens = biscuitLens(b, SLOT, 'drawn')!;
    const segs = miterSlotDrawingSegments(b, [0, 0, 1]);
    expect(segs).toHaveLength(4 + 2);
    for (const [k, arc] of [lens.near, lens.far].entries()) {
      const pts = arc.map((q) => W(b, q));
      const xs = pts.map((q) => q[0]);
      const seg = segs[4 + k]!;
      expect([seg.A[0], seg.E[0]].sort((p, q) => p - q)).toEqual([Math.min(...xs), Math.max(...xs)]);
      expect(pts.some((q) => close(q, seg.A, 0)) && pts.some((q) => close(q, seg.E, 0))).toBe(true);
    }
  });
  it('a faulted slot draws every clipped line, its walls the clipped arcs', () => {
    const b = slotted(OFF);
    const l = miterSlotLines(b, OFF, false);
    expect(miterSlotDrawingSegments(b, toward)).toHaveLength(l.mouth.length + l.walls.length);
  });
  it('drawView tags a biscuit slot\'s lines `part:biscuit:id`, the tag of its Plans key; a spline slot stays `part:slot:id`', () => {
    const b = slotted();
    const view: View = { toward: [0, 1, 0], right: [1, 0, 0], up: [0, 0, -1], title: 'Top', rightName: '', upName: '' };
    const d = drawView([b], view);
    const tag = featureTag(b.id, 'biscuit', SLOT.id);
    expect([...d.visible, ...d.hidden].some((s) => s.feature === tag)).toBe(true);
    expect([...d.visible, ...d.hidden].some((s) => s.feature === featureTag(b.id, 'slot', SLOT.id))).toBe(false);
    expect(partFeatures(b, IMPERIAL).find((f) => f.key === tag)).toBeDefined();
    const plain = plainOf(SLOT);
    const e = drawView([slotted(plain)], view);
    expect([...e.visible, ...e.hidden].some((s) => s.feature === featureTag(b.id, 'slot', SLOT.id))).toBe(true);
    expect([...e.visible, ...e.hidden].some((s) => s.feature === tag)).toBe(false);
  });
});

describe('snap points (spec §5, inv 16)', () => {
  it('the mouth\'s 4 corners and its centre; never a floor point (the box\'s, or the arc\'s deepest)', () => {
    const b = slotted();
    const p = slotPrism(b, SLOT)!;
    const pts = boardSnapPoints(b);
    const has = (q: readonly number[]) => pts.some((s) => close(s.at, W(b, q)));
    for (const q of p.mouth) expect(has(q)).toBe(true);
    const c = [0, 1, 2].map((i) => p.mouth.reduce((a, q) => a + q[i]!, 0) / 4);
    expect(pts.find((s) => close(s.at, W(b, c)))?.kind).toBe('face-center');
    for (const q of p.floor) expect(has(q)).toBe(false);
    const lens = biscuitLens(b, SLOT, 'drawn')!;
    for (const q of [...lens.near, ...lens.far].slice(1, -1).filter((x) => !p.mouth.some((m) => close(m, x)))) expect(has(q)).toBe(false);
  });
  it('a faulted slot offers its clipped mouth ends, none in air', () => {
    const b = slotted(OFF);
    const p = slotPrism(b, OFF)!;
    const pts = boardSnapPoints(b);
    for (const q of p.mouth.filter((x) => !onStock(b, x))) expect(pts.some((s) => close(s.at, W(b, q)))).toBe(false);
    for (const [A] of miterSlotLines(b, OFF, false).mouth) expect(pts.some((s) => close(s.at, W(b, A)))).toBe(true);
  });
});

describe('the part diagram\'s note (spec §9, inv 19; Ruling R3)', () => {
  it('a biscuit slot is named by its size, centre and end, never as a spline slot', () => {
    // Copy review fu 831 C: the note carries the slot's centre. The rail's face diagonal U = 2·√2 = 2.828, the slot centred on it:
    // its centre U/2 = 1.414 (1-7/16") from the long point (width min, `longSide: 'min'`).
    const views = buildDiagrams(slotted(), IMPERIAL);
    const noted = views.filter((v) => v.slotNotes);
    expect(noted).toHaveLength(1);
    expect(noted[0]!.slotNotes).toEqual([{ key: 'b1', text: '#10 biscuit slot, its centre 1-7/16" from the long point, in the miter at the length max end' }]);
  });
  it('a faulted one notes its fault in biscuit words', () => {
    const views = buildDiagrams(slotted(OFF), IMPERIAL);
    const note = views.find((v) => v.slotNotes)!.slotNotes![0]!;
    // OFF's centre sits on the face's +u end: U = 2.828 (2-13/16") from the long point.
    expect(note.text).toBe('#10 biscuit slot, its centre 2-13/16" from the long point, in the miter at the length max end — check: runs off its miter face (and 1 more)');
  });
  it('a spline slot of the same numbers keeps its spline line', () => {
    const plain = plainOf(SLOT);
    const note = buildDiagrams(slotted(plain), IMPERIAL).find((v) => v.slotNotes)!.slotNotes![0]!;
    expect(note.text.startsWith('Spline slot ')).toBe(true);
  });
});
