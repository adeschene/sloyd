import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument, worldParts, type AngleCut, type Board, type MiterSlot } from './document';
import { frameParts, boxParts, BOX, FRAME } from './splineFixtures';
import { chamferCut, endMiterOf, keptHalfSpace, miterCut, miterLongSide, type V3 } from './angleCuts';
import { biscuitSpec } from './biscuitModel';
import { cutoutCurve } from './curves';
import type { BandType, HoleRow } from './types';
import { convexPiece, dot, prismPlanes } from './hulls';
import { isThroughSlot, miterSlotsOf, slotFace, slotPrism } from './miterSlots';
import { miterSlotFaults, slotCore } from './miterSlotFaults';
import { slotDrawing, slotPieces, throughSlotSnaps } from './slotSolids';
import { miterSlotDrawingSegments } from './holeDrawing';
import { snapPointsFor } from './snapPoints';
import { splineFills, splineJoints, throughSplineHalves } from './splines';
import { useStore } from '../store/store';

/** A through slot running out of a shaped edge (fu 790): a chamfer, an edge profile or a curve may take the ends of its run. */
const s = () => useStore.getState();
const set = (boards: Board[]) => useStore.setState({ doc: { ...createDocument('c'), boards }, selectedIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
const part = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
type Side = 'min' | 'max';
const outer = (b: Board) => miterLongSide(endMiterOf(b, 'min')!, b);
const other = (x: Side): Side => (x === 'min' ? 'max' : 'min');
type Ease = (b: Board) => string | null;
const edgeChamfer = (side: (b: Board) => Side, leg: number, face: Side = 'max'): Ease => (b) => s().addAngleCuts(b.id, [chamferCut({ face: 'width', from: side(b), along: 'thickness', alongFrom: face, legFace: leg, legAlong: leg }, b)]);
const cornerChamfer = (leg: number): Ease => (b) => s().addAngleCuts(b.id, (['min', 'max'] as const).map((end) => {
  const m = endMiterOf(b, end)!;
  return chamferCut({ face: 'length', from: end, along: m.along, alongFrom: miterLongSide(m, b), legFace: leg, legAlong: leg }, b);
}));
const profile = (side: (b: Board) => Side, kind: 'roundover' | 'ogee' | 'cove', size: number): Ease => (b) => {
  const sd = { across: 'width', from: side(b) } as const;
  return s().addProfiles(b.id, [{ face: 'max', kind, size, fillet: 0, facing: 'face', run: { start: { side: sd, through: 'min' }, end: { side: sd, through: 'max' } } }]);
};
const THROUGH = { count: 1, kerf: null, depth: null, stops: [null, null] as [null, null], through: true, material: 'walnut' };
const splined = (ids: string[]) => s().splineMiters([...ids], THROUGH);
const ease = (ids: string[], e: Ease) => ids.map((id) => e(part(id))).find((r) => r !== null) ?? null;
const slots = () => worldParts(s().doc).flatMap((b) => miterSlotsOf(b).map((x) => [b, x] as const));
const sound = () => [slots().flatMap(([b, x]) => miterSlotFaults(b, x)), splineJoints(flatDocument(s().doc)).length];
const eased = (mk: () => Board[], ids: string[], e: Ease) => { set(mk()); expect(ease(ids, e)).toBeNull(); expect(splined(ids)).toMatchObject({ corners: 4 }); };
const frame = () => frameParts(), box = () => boxParts(0.75);
const top = (): Side => 'max';

describe('a through spline in a shaped edge (fu 790)', () => {
  const cases: [string, () => Board[], string[], Ease][] = [
    ['a frame, outside edge chamfered 1/2"', frame, FRAME, edgeChamfer(outer, 0.5)],
    ['a frame, inside edge chamfered 1/2"', frame, FRAME, edgeChamfer((b) => other(outer(b)), 0.5)],
    ['a frame, corners chamfered 1/4"', frame, FRAME, cornerChamfer(0.25)],
    ['a frame, corners chamfered 1"', frame, FRAME, cornerChamfer(1)],
    ['a frame, outside edge rounded 1/2"', frame, FRAME, profile(outer, 'roundover', 0.5)],
    ['a frame, inside edge moulded 1/2"', frame, FRAME, profile((b) => other(outer(b)), 'ogee', 0.5)],
    ['a box, top edge chamfered 1/2"', box, BOX, edgeChamfer(top, 0.5)],
    ['a box, top edge rounded 3/8"', box, BOX, profile(top, 'roundover', 0.375)],
  ];
  for (const [name, mk, ids, e] of cases) it(`${name}: before the spline or after it, four sound corners, every line on wood`, () => {
    set(mk());
    expect(splined(ids)).toMatchObject({ corners: 4 });
    const whole = slots().map(([b, x]) => slotPieces(b, x).reduce((t, p) => t + p.volume, 0));
    expect(ease(ids, e)).toBeNull();
    expect(sound()).toEqual([[], 4]);
    eased(mk, ids, e);
    expect(sound()).toEqual([[], 4]);
    slots().forEach(([b, x], i) => {
      const pieces = slotPieces(b, x);
      expect(pieces.reduce((t, p) => t + p.volume, 0)).toBeLessThan(whole[i]! - 1e-6);
      const l = slotDrawing(b, x, true);
      const inWood = (q: V3) => pieces.some((p) => p.planes.every((h) => dot(h.n, q) + h.d >= -1e-6));
      for (const seg of [...l.mouth, ...l.walls, ...l.floor]) for (const q of seg) expect(inWood(q)).toBe(true);
      expect(l.exits.length).toBeGreaterThanOrEqual(6); // three edges where it comes out at each end
    });
  });

  it('what is left is exact: the prism less the chamfer, on a frame and on a box', () => {
    for (const [mk, ids, e] of [[frame, FRAME, edgeChamfer(outer, 0.5)], [box, BOX, edgeChamfer(top, 0.5)], [frame, FRAME, cornerChamfer(1)]] as const) {
      eased(mk, [...ids], e);
      for (const [b, x] of slots()) {
        const p = slotPrism(b, x)!;
        const planes = b.angleCuts.filter((c) => c.id !== endMiterOf(b, x.end)!.id && c.kind === 'chamfer').map((c) => keptHalfSpace(b, c)!);
        const left = convexPiece([...prismPlanes(p.mouth, p.floor, 0), ...planes])!;
        expect(slotPieces(b, x).reduce((t, q) => t + q.volume, 0)).toBeCloseTo(left.volume, 9);
      }
      const flat = flatDocument(s().doc);
      const drawn = [...throughSplineHalves(flat).values()].flat().flatMap((h) => h.pieces).reduce((t, q) => t + q.volume, 0);
      expect([...splineFills(flat).values()].flat().reduce((t, f) => t + f.volume, 0)).toBeCloseTo(drawn, 9);
    }
  });

  it('its lines: one outline each for mouth and floor, the exits on the chamfer, all in a view with no hidden lines', () => {
    eased(frame, FRAME, edgeChamfer(outer, 0.5));
    const [b, x] = slots()[0]!;
    const q = keptHalfSpace(b, b.angleCuts.find((c) => c.kind === 'chamfer')!)!;
    const onChamfer = (g: readonly V3[]) => g.every((p) => Math.abs(dot(q.n, p) + q.d) < 1e-7);
    const l = slotDrawing(b, x, true);
    expect(l.exits.filter(onChamfer).length).toBeGreaterThan(0);
    const degree = new Map<string, number>();
    for (const p of l.mouth.flat()) { const k = p.map((c) => c.toFixed(6)).join(); degree.set(k, (degree.get(k) ?? 0) + 1); }
    expect([...degree.values()].every((n) => n === 2)).toBe(true); // a closed outline
    const key = (g: readonly V3[]) => g.map((p) => p.map((c) => c.toFixed(6)).join()).sort().join('|');
    const all = [...l.mouth, ...l.walls, ...l.floor].map(key);
    expect(new Set(all).size).toBe(all.length); // each edge once
    expect(l.exits.every((g) => Math.abs(g[0][1] - g[1][1]) < 0.3)).toBe(true); // none runs along the slot
    const seen = miterSlotDrawingSegments(b, [0, 0, 1], true).filter((g) => g.id === x.id);
    expect(seen).toHaveLength(l.mouth.length + l.exits.length);
  });

  it('its snaps: the four ends of the mouth\'s long lines, never a facet joint; the centre when it is in wood', () => {
    eased(frame, FRAME, profile(outer, 'roundover', 0.5));
    const [b, x] = slots()[0]!;
    const { corners, centre } = throughSlotSnaps(b, x, true, []);
    expect(corners).toHaveLength(4);
    expect(slotDrawing(b, x, true).mouth.length).toBeGreaterThan(4); // the round is facets
    expect(centre).not.toBeNull();
    const vs = new Set(corners.map((c) => { const f = slotFace(b, x.end)!; return dot(f.v, [c[0] - f.o[0], c[1] - f.o[1], c[2] - f.o[2]]).toFixed(6); }));
    expect(vs.size).toBe(2);
    expect(snapPointsFor(b).length).toBeGreaterThan(0);
    eased(frame, FRAME, cornerChamfer(1.6)); // it takes 0.8" of the mouth's 1.5", its middle with it
    const [b2, x2] = slots()[0]!;
    expect(throughSlotSnaps(b2, x2, true, []).centre).toBeNull();
  });
});

describe('what a shaped edge may not take', () => {
  /** A case-mitered part 3" long, its through slot in the middle of the miter. */
  const base = createBoard({ id: 'p', length: 3, width: 4, thickness: 0.75 });
  const m: AngleCut = { id: 'm', ...miterCut({ end: 'min', across: 'thickness', longSide: 'max', ratio: 1 }, base) };
  const SLOT: MiterSlot = { id: 'x', end: 'min', through: true, insetFrom: 'min', inset: 0.45, short: 0.125, depth: 0.3125 };
  const p: Board = { ...base, angleCuts: [m], miterSlots: [SLOT] };
  const prism = slotPrism(p, SLOT)!;
  const BIS = biscuitSpec('0');

  it('the whole length of the floor: a taper that leaves the mouth whole still breaks the slot out', () => {
    expect(miterSlotFaults(p, SLOT)).toEqual([]);
    // Off the face the floor is nearest, deepening away from the end: it passes the mouth and takes the floor's near corner.
    const near = Math.min(...prism.floor.map((q) => q[2])) < 0.375 ? 'min' : 'max';
    const depthAt = (q: V3) => (near === 'min' ? q[2] : 0.75 - q[2]);
    const floor = prism.floor.reduce((a, q) => (depthAt(q) < depthAt(a) ? q : a)), mouth = prism.mouth.reduce((a, q) => (depthAt(q) < depthAt(a) ? q : a));
    const slope = ((depthAt(floor) + 0.03) - (depthAt(mouth) - 0.03)) / (floor[0] - mouth[0]);
    const t = (l: number) => depthAt(mouth) - 0.03 + slope * (l - mouth[0]);
    const taper: AngleCut = { id: 't', kind: 'taper', face: 'thickness', from: near, along: 'length', alongFrom: 'min', points: [[mouth[0], t(mouth[0])], [floor[0], t(floor[0])]] };
    const b = { ...p, angleCuts: [m, taper] };
    const h = keptHalfSpace(b, taper)!;
    expect(prism.mouth.every((q) => dot(h.n, q) + h.d > 0)).toBe(true);
    expect(prism.floor.some((q) => dot(h.n, q) + h.d < 0)).toBe(true);
    expect(slotCore(b, SLOT)).toBeNull();
    expect(miterSlotFaults(b, SLOT)).toEqual(['breaks-out']);
  });
  it('the middle of the run: a cut-out across the slot, though each end keeps over an inch', () => {
    const hole = (at: number) => ({ ...p, curves: [{ id: 'c', ...cutoutCurve({ through: 'thickness', along: 'width', side: 'min', from: 'min', at, length: 0.75, inset: 0.75, width: 0.5, radius: 0.125 }) }] });
    expect(slotCore(hole(2), SLOT)).toBeNull();
    expect(miterSlotFaults(hole(2), SLOT)).toEqual(['meets']);
  });
  it('all but a sliver between a chamfer and a rabbet: the mouth left is measured on the core', () => {
    const chamfer: AngleCut = { id: 'c', ...chamferCut({ face: 'width', from: 'max', along: 'length', alongFrom: 'min', legFace: 3, legAlong: 1 }, p) };
    const cut = (width: number) => ({ id: 'r', face: 'thickness' as const, from: 'max' as const, across: 'length' as const, offset: 0, width, depth: 0.75, stopMin: 0, stopMax: 0 });
    const b = { ...p, angleCuts: [m, chamfer] };
    const [lo, hi] = slotCore(b, SLOT)!;
    expect(lo).toBe(0);
    expect(hi).toBeLessThan(3.7);
    expect(miterSlotFaults(b, SLOT)).toEqual([]);
    expect(miterSlotFaults({ ...b, cuts: [cut(hi - 0.1)] }, SLOT)).toEqual([]);
    expect(miterSlotFaults({ ...b, cuts: [cut(hi)] }, SLOT)).toEqual(['meets']);
    expect(miterSlotFaults({ ...p, cuts: [cut(hi)] }, SLOT)).toEqual([]); // the rabbet alone leaves the end
  });
  it('nothing shaped: the core is the whole width exactly, at any miter angle, on both ends of a frame and a case miter', () => {
    for (const deg of [22.5, 30, 37.3, 45, 52.7]) for (const across of ['width', 'thickness'] as const) for (const end of ['min', 'max'] as const) for (const longSide of ['min', 'max'] as const) for (const width of [1.5, 3.7]) {
      const part0 = createBoard({ id: 'q', length: 12.3, width, thickness: 0.8 });
      const b: Board = { ...part0, angleCuts: [{ id: 'm', ...miterCut({ end, across, longSide, ratio: Math.tan((deg * Math.PI) / 180) }, part0) }] };
      const x: MiterSlot = { ...SLOT, end, inset: 0.3 };
      expect(slotPrism(b, x)).not.toBeNull();
      expect([deg, across, slotCore({ ...b, miterSlots: [x] }, x)]).toEqual([deg, across, [0, width]]);
    }
  });
  it('a biscuit slot beside the same chamfer or roundover still faults', () => {
    const bis = (station: number): MiterSlot => ({ id: 'x', end: 'min', stationFrom: 'min', station, long: BIS.long, insetFrom: 'min', inset: 0.45, short: BIS.short, depth: BIS.depth, biscuit: '0' });
    const chamfer: AngleCut = { id: 'c', ...chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: 0.7, legAlong: 0.7 }, p) };
    const sd = { across: 'width', from: 'max' } as const;
    const round = { id: 'e', face: 'max', kind: 'roundover', size: 0.7, fillet: 0, facing: 'face', run: { start: { side: sd, through: 'min' }, end: { side: sd, through: 'max' } } } as const;
    const near = bis(4 - BIS.long - 0.02), clear = bis(0.5);
    for (const b of [{ ...p, angleCuts: [m, chamfer] }, { ...p, profiles: [round] }] as Board[]) {
      expect(miterSlotFaults({ ...b, miterSlots: [clear] }, clear)).toEqual([]);
      expect(slotCore(b, near)).toBeNull();
      expect(miterSlotFaults({ ...p, miterSlots: [near] }, near)).toEqual([]);
      expect(miterSlotFaults({ ...b, miterSlots: [near] }, near).length).toBeGreaterThan(0);
      expect(miterSlotFaults(b, SLOT)).toEqual([]);
    }
  });
  it('a band over its end, or a bore in its run, still faults beside a good core', () => {
    const chamfer: AngleCut = { id: 'c', ...chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: 0.5, legAlong: 0.5 }, p) };
    const b: Board = { ...p, angleCuts: [m, chamfer] };
    expect(slotCore(b, SLOT)).not.toBeNull();
    expect(miterSlotFaults(b, SLOT)).toEqual([]);
    const types: BandType[] = [{ id: 't', name: 'Tape', kind: 'tape', thickness: 0.02, lengthAllowance: 0, tapeWidth: 1, pricePerFoot: null }];
    expect(miterSlotFaults({ ...b, bands: [{ side: { across: 'width', from: 'min' }, type: 't' }] }, SLOT, types)).toEqual(['meets']);
    const at = prism.floor.reduce((a, q) => a + q[0] / 4, 0);
    const bore = (station: number): HoleRow => ({ id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station, count: 1, pitch: 0, acrossFrom: 'min', inset: 2 });
    expect(miterSlotFaults({ ...b, holes: [bore(at)] }, SLOT)).toEqual(['meets']);
    expect(miterSlotFaults({ ...b, holes: [bore(2.5)] }, SLOT)).toEqual([]);
  });
  it('a stopped slot is judged as before, and has no core', () => {
    const stopped: MiterSlot = { id: 'x', end: 'min', stationFrom: 'min', station: 0.25, long: 3.5, insetFrom: 'min', inset: 0.45, short: 0.125, depth: 0.3125 };
    const chamfer: AngleCut = { id: 'c', ...chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: 0.7, legAlong: 0.7 }, p) };
    const b = { ...p, angleCuts: [m, chamfer], miterSlots: [stopped] };
    expect(isThroughSlot(stopped)).toBe(false);
    expect(slotCore(b, stopped)).toBeNull();
    expect(miterSlotFaults(b, stopped).length).toBeGreaterThan(0);
    expect(miterSlotFaults(b, SLOT)).toEqual([]);
  });
  it('a plan that leaves too little says what to change', () => {
    set(frame());
    expect(ease(FRAME, cornerChamfer(2.6))).toBeNull();
    expect(splined(FRAME)).toMatch(/^An angle cut leaves too little of the miter at Left's length (min|max) end for a through slot — make the angle cut smaller, or set Slots to Stopped\.$/);
    set(frame()); // a 0.7" cove on each edge leaves under 1/4" at the slot's depth
    expect(ease(FRAME, profile(outer, 'cove', 0.7))).toBeNull();
    expect(ease(FRAME, profile((b) => other(outer(b)), 'cove', 0.7))).toBeNull();
    expect(splined(FRAME)).toMatch(/^An edge profile leaves too little of the miter at Left's length (min|max) end for a through slot — make the edge profile smaller, or set Slots to Stopped\.$/);
  });
});
