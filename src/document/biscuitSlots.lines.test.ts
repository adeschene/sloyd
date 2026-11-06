import { describe, expect, it } from 'vitest';
import { faceBiscuitLens, faceSlotLines, faceSlotPlace, faceSlotPrism } from './biscuitSlots';
import { biscuitSlotInStock } from './biscuitSlotFaults';
import { biscuitSpec } from './biscuitModel';
import { createBoard } from './document';
import { biscuitSlotDrawingSegments } from './holeDrawing';
import { drawView, type View } from './drawing';
import { boardSnapPoints, toWorld } from './snapPoints';
import { onStock } from './mortises';
import type { V3 } from './angleCuts';
import { featureTag } from './featureKeys';
import type { BiscuitSlot, Board } from './types';

/*
 * Butt biscuits Task 4 (spec §5; invs 16, 47): a FACE biscuit slot's lines are its mouth rectangle and the DRAWN arc on each
 * v-wall, no floor line; a faulted slot's are clipped to the stock; drawings tag them `part:biscuit:id`; the snap points are the
 * mouth's. A 30 × 11 1/4 × 3/4" carcase side (length on x, thickness on y, width on z) with a #20 slot centred on its min END.
 */

const SP = biscuitSpec('20');
const side = (over: Partial<Board> = {}): Board => ({ ...createBoard({ id: 'side', name: 'Side', length: 30, width: 11.25, thickness: 0.75, position: [0, 0, 0] }), ...over });
/** A #20 on the length-min end, along the width, centred on the 3/4" thickness unless `station` says otherwise. */
const slot = (o: Partial<BiscuitSlot> = {}): BiscuitSlot => ({
  id: 'f1', face: 'length', from: 'min', along: 'width', alongFrom: 'min', station: (11.25 - SP.long) / 2, long: SP.long,
  acrossFrom: 'min', inset: (0.75 - SP.short) / 2, short: SP.short, depth: SP.depth, biscuit: '20', ...o,
});
const SLOT = slot();
/** Its chord running past the end of the width. */
const OFF = slot({ station: 11.25 - SP.long / 2 });
const slotted = (s: BiscuitSlot = SLOT) => side({ biscuitSlots: [s] });

const W = (b: Board, p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
const close = (a: readonly number[], b: readonly number[], eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]!) <= eps);
const chain = (q: V3[]) => q.slice(0, -1).map((x, i) => [x, q[i + 1]!] as [V3, V3]);

describe('the fixture', () => {
  it('the centred #20 is in stock; the off-face one is not; the drawn lens has interior arc vertices', () => {
    expect(biscuitSlotInStock(slotted(), SLOT)).toBe(true);
    expect(biscuitSlotInStock(slotted(OFF), OFF)).toBe(false);
    expect(faceBiscuitLens(slotted(), SLOT, 'drawn').near.length).toBeGreaterThan(4);
  });
});

describe('faceSlotLines (spec §5, inv 16)', () => {
  it('a clean slot: the mouth rectangle, the two DRAWN arcs vertex for vertex, and no floor line', () => {
    const b = slotted();
    const l = faceSlotLines(b, SLOT, true);
    const lens = faceBiscuitLens(b, SLOT, 'drawn');
    const m = faceSlotPrism(b, SLOT).mouth;
    expect(l.mouth).toEqual(m.map((x, i) => [x, m[(i + 1) % 4]!]));
    expect(l.walls).toEqual([...chain(lens.near), ...chain(lens.far)]);
    expect(l.floor).toEqual([]);
  });
  it('no line reaches the box floor', () => {
    const b = slotted();
    const pts = Object.values(faceSlotLines(b, SLOT, true)).flat(2) as V3[];
    for (const q of faceSlotPrism(b, SLOT).floor) expect(pts.some((x) => close(x, q))).toBe(false);
  });
  it('a FAULTED slot (off the face) is clipped to the stock: no line in air, still no floor line', () => {
    const b = slotted(OFF);
    const raw = faceSlotLines(b, OFF, true);
    expect([...raw.mouth, ...raw.walls].flat().some((x) => !onStock(b, x))).toBe(true);   // the raw lines do run into air
    const l = faceSlotLines(b, OFF, false);
    for (const x of [...l.mouth, ...l.walls].flat()) expect(onStock(b, x)).toBe(true);
    expect(l.floor).toEqual([]);
    expect(l.mouth).toHaveLength(3);
    expect(l.walls.length).toBeGreaterThan(0);
    expect(l.walls.length).toBeLessThan(raw.walls.length);
  });
});

describe('drawing segments (spec §5, inv 47)', () => {
  const toward = [0.3, 0.5, 0.8];
  it('a clean slot: its mouth outline then its two arcs, tagged with it; visibleOnly the mouth only', () => {
    const b = slotted();
    const lens = faceBiscuitLens(b, SLOT, 'drawn');
    const segs = biscuitSlotDrawingSegments(b, toward);
    expect(segs).toHaveLength(4 + 2 * (lens.near.length - 1));
    expect(segs.every((s) => s.id === SLOT.id)).toBe(true);
    const walls = [...chain(lens.near), ...chain(lens.far)].map(([A, E]) => [W(b, A), W(b, E)]);
    expect(segs.slice(4).map((s) => [s.A, s.E])).toEqual(walls);
    for (const q of faceSlotPrism(b, SLOT).floor.map((x) => W(b, x))) for (const s of segs) expect(close(s.A, q) || close(s.E, q)).toBe(false);
    expect(biscuitSlotDrawingSegments(b, toward, true)).toHaveLength(4);
  });
  it('an arc edge-on to the view is the ONE segment it projects to, its ends the arc\'s extremes', () => {
    // Each arc lies in a plane of constant thickness (world y): looking along the length (world x) it is edge-on, the mouth face-on.
    const b = slotted();
    const lens = faceBiscuitLens(b, SLOT, 'drawn');
    const segs = biscuitSlotDrawingSegments(b, [1, 0, 0]);
    expect(segs).toHaveLength(4 + 2);
    for (const [k, arc] of [lens.near, lens.far].entries()) {
      const pts = arc.map((q) => W(b, q));
      const seg = segs[4 + k]!;
      expect(pts.some((q) => close(q, seg.A, 0)) && pts.some((q) => close(q, seg.E, 0))).toBe(true);
      expect(Math.abs(seg.A[2] - seg.E[2])).toBeCloseTo(Math.max(...pts.map((q) => q[2])) - Math.min(...pts.map((q) => q[2])), 9);   // the arc's full extent across the width
    }
  });
  it('a faulted slot draws every clipped line', () => {
    const b = slotted(OFF);
    const l = faceSlotLines(b, OFF, false);
    expect(biscuitSlotDrawingSegments(b, toward)).toHaveLength(l.mouth.length + l.walls.length);
  });
  it('a part with no face slot draws nothing from this reader', () => {
    expect(biscuitSlotDrawingSegments(side(), toward)).toEqual([]);
  });
  it('drawView tags the lines `part:biscuit:id`, the tag of the Plans key; a top view of a face-slotted TOP draws its mouth', () => {
    // A top: the slot on the thickness MAX face (y max), seen from above its mouth is visible face-on.
    const sp = biscuitSpec('10');
    const top = createBoard({ id: 'top', name: 'Top', length: 30, width: 11.25, thickness: 0.75, position: [0, 0, 0] });
    const s: BiscuitSlot = { id: 't1', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 4, long: sp.long, acrossFrom: 'min', inset: (11.25 - sp.short) / 2, short: sp.short, depth: sp.depth, biscuit: '10' };
    const b = { ...top, biscuitSlots: [s] };
    expect(biscuitSlotInStock(b, s)).toBe(true);
    const tag = featureTag(b.id, 'biscuit', s.id);
    const view: View = { toward: [0, 1, 0], right: [1, 0, 0], up: [0, 0, -1], title: 'Top', rightName: '', upName: '' };
    const d = drawView([b], view);
    const mine = d.visible.filter((x) => x.feature === tag);
    expect(mine.length).toBeGreaterThanOrEqual(4);
    // The mouth's four corners, projected, all sit on a segment end.
    const proj = (p: readonly number[]) => [p[0]! * view.right[0] + p[1]! * view.right[1] + p[2]! * view.right[2], p[0]! * view.up[0] + p[1]! * view.up[1] + p[2]! * view.up[2]];
    for (const q of faceSlotPrism(b, s).mouth.map((x) => proj(W(b, x)))) expect(mine.some((x) => close(x.a, q) || close(x.b, q))).toBe(true);
    expect([...d.visible, ...d.hidden].some((x) => x.feature === featureTag(b.id, 'slot', s.id))).toBe(false);
    // Seen from below, the same slot is on the far face: not a visible line.
    const below = drawView([b], { ...view, toward: [0, -1, 0], title: 'Bottom' });
    expect(below.visible.some((x) => x.feature === tag)).toBe(false);
  });
});

describe('snap points (spec §5, inv 16)', () => {
  it('the mouth\'s 4 corners and its centre; never a floor point or an arc point', () => {
    const b = slotted();
    const mouth = faceSlotPrism(b, SLOT).mouth;
    const pts = boardSnapPoints(b);
    const has = (q: readonly number[]) => pts.some((s) => close(s.at, W(b, q)));
    for (const q of mouth) expect(has(q)).toBe(true);
    const c = [0, 1, 2].map((i) => mouth.reduce((a, q) => a + q[i]!, 0) / 4);
    expect(pts.find((s) => close(s.at, W(b, c)))?.kind).toBe('face-center');
    for (const q of faceSlotPrism(b, SLOT).floor) expect(has(q)).toBe(false);
    const lens = faceBiscuitLens(b, SLOT, 'drawn');
    for (const q of [...lens.near, ...lens.far].filter((x) => !mouth.some((m) => close(m, x)))) expect(has(q)).toBe(false);
    // The slot adds exactly its 4 corners (its centre is the face's own centre here); a slot-free part has none of them.
    const bare = boardSnapPoints(side());
    expect(pts).toHaveLength(bare.length + 4);
    for (const q of mouth) expect(bare.some((s) => close(s.at, W(b, q)))).toBe(false);
  });
  it('a faulted slot offers its clipped mouth ends, none in air', () => {
    const b = slotted(OFF);
    const pts = boardSnapPoints(b);
    for (const q of faceSlotPrism(b, OFF).mouth.filter((x) => !onStock(b, x))) expect(pts.some((s) => close(s.at, W(b, q)))).toBe(false);
    for (const [A] of faceSlotLines(b, OFF, false).mouth) expect(pts.some((s) => close(s.at, W(b, A)))).toBe(true);
  });
});

describe('faceSlotPlace (spec §8.4, every distance to the slot\'s centre)', () => {
  it('a centred slot: the centre along, from the stored side; no across place', () => {
    expect(faceSlotPlace(side(), SLOT)).toEqual({ along: { dim: 'width', side: 'min', d: (11.25 - SP.long) / 2 + SP.long / 2 }, across: null });
  });
  it('a slid slot names its across place from the NEARER side, in both encodings', () => {
    const b = side();
    const min = slot({ inset: 1 / 16 });
    const max = slot({ acrossFrom: 'max', inset: 0.75 - 1 / 16 - SP.short });
    expect(faceSlotPlace(b, min).across).toEqual({ dim: 'thickness', side: 'min', d: 1 / 16 + SP.short / 2 });
    const got = faceSlotPlace(b, max).across!;
    expect([got.dim, got.side]).toEqual(['thickness', 'min']);
    expect(got.d).toBeCloseTo(1 / 16 + SP.short / 2, 12);
    const nearMax = slot({ acrossFrom: 'max', inset: 1 / 16 });
    expect(faceSlotPlace(b, nearMax).across).toEqual({ dim: 'thickness', side: 'max', d: 1 / 16 + SP.short / 2 });
  });
  it('a max-side station reads from the max side as stored', () => {
    expect(faceSlotPlace(side(), slot({ alongFrom: 'max', station: 2 })).along).toEqual({ dim: 'width', side: 'max', d: 2 + SP.long / 2 });
  });
});
