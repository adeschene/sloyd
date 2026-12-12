import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument } from './document';
import { checkDesign, type DesignLimits } from './designCheck';
import { applyDovetails, dovetailPlan, type DovetailPlan } from './dovetails';
import { hardwareTotals } from './hardware';
import { toWorld } from './snapPoints';
import { worldParts } from './tree';
import { partBounds } from './worldBounds';
import { falseFrontFace, falseFrontPlan, type FalseFrontOptions } from './falseFront';

type FalseFrontPlan = Exclude<ReturnType<typeof falseFrontPlan>, string>;
import { FF_BELOW_FLOOR, FF_OVERLAP_INVALID, FF_THICKNESS_INVALID, FF_TOO_SMALL, ffOverlaps, ffShared } from './falseFrontText';
import type { Board, SloydDocument } from './types';

// fu 641: Add false front. The drawer is designCheck.dovetails.test.ts' `rawDrawer` (12" inside, 6" high, 3/4" front and back,
// 1/2" sides), half-blind front, through back, raised `lift` off the floor.
const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };
const ok = <T,>(p: T | string): T => {
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
};
const drawer = (lift = 1, h = 6, dovetailed = true): SloydDocument => {
  const tS = 0.5, tFB = 0.75, iw = 12, id = 16;
  const fb = (id_: string, name: string, z: number) => createBoard({
    id: id_, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tFB, position: [tS, lift, z],
  });
  const side = (id_: string, name: string, x: number) => createBoard({
    id: id_, name, posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: h, thickness: tS, position: [x, lift, 0],
  });
  const doc: SloydDocument = { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', id + tFB), side('l', 'Side left', 0), side('r', 'Side right', iw + tS)] };
  if (!dovetailed) return doc;
  const a = applyDovetails(doc, ok<DovetailPlan>(dovetailPlan(doc, ['f', 'l', 'r'], { slope: 8, count: null, swap: false, joint: 'half-blind' })));
  return applyDovetails(a, ok<DovetailPlan>(dovetailPlan(a, ['b', 'l', 'r'], { slope: 8, count: null, swap: false, joint: 'through' })));
};
const O: FalseFrontOptions = { sides: 0.5, ends: 0.5, thickness: 0.75, screws: true };
const part = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;
/** The plan written as the store writes it (Task 2 replaces this with the store; here, the plain-root case). */
const apply = (doc: SloydDocument, p: FalseFrontPlan, front = 'f'): SloydDocument => ({
  ...doc,
  boards: [...doc.boards.map((b) => (b.id === front && p.holes ? { ...b, holes: p.holes, hardware: p.hardware! } : b)), p.part],
  hardwareTypes: p.newType ? [...doc.hardwareTypes, p.newType] : doc.hardwareTypes,
});
const near = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 9));

describe('falseFrontFace: the section gate', () => {
  it("the drawer's front is a false-front face, outward -z, the box 0..13 × 1..7", () => {
    const f = falseFrontFace(drawer(), 'f')!;
    expect(f).toMatchObject({ id: 'f', axis: 2, outside: -1 });
    near(f.box.min, [0, 1, 0]);
    expect(f.box.max[0]).toBeCloseTo(13, 9);
    expect(f.box.max[1]).toBeCloseTo(7, 9);
  });
  it('hides a lying part, a part touching nothing, and a leaning part', () => {
    const lying = { ...createDocument('L'), boards: [createBoard({ id: 'p', posture: 'flat', length: 10, width: 6, thickness: 0.75 }), createBoard({ id: 'q', posture: 'flat', length: 10, width: 6, thickness: 0.75, position: [0, 0.75, 0] })] };
    expect(falseFrontFace(lying, 'p')).toBeNull();
    expect(falseFrontFace({ ...createDocument('A'), boards: [createBoard({ id: 'p', posture: 'on-edge' })] }, 'p')).toBeNull();
    const d = drawer();
    expect(falseFrontFace({ ...d, boards: d.boards.map((b) => (b.id === 'f' ? { ...b, posture: 'upright', lean: { x: 5, z: 0, face: 'thickness' } } as Board : b)) }, 'f')).toBeNull();
  });
  it('any outer panel of a box is a face: the side faces outward -x (geometry cannot tell a front from a side; Task 2 ruling)', () => {
    expect(falseFrontFace(drawer(), 'l')).toMatchObject({ axis: 0, outside: -1 });
  });
  it('hides once a false front is on', () => {
    const d = drawer();
    expect(falseFrontFace(apply(d, ok(falseFrontPlan(d, 'f', O))), 'f')).toBeNull();
  });
});

describe('falseFrontPlan', () => {
  it('plans a 14 × 7 × 3/4 false front 1/2" past the box, on the outside face, and the drawer checks clean', () => {
    // On a shelf under the box behind the front (so the drawer is held; the shelf stops short of where the false front goes).
    const base = drawer();
    const shelf = createBoard({ id: 'sh', name: 'Shelf', posture: 'flat', rotation: 0, length: 13, width: 15, thickness: 1, position: [0, 0, 2] });
    const d = { ...base, boards: [...base.boards, shelf] };
    const p = ok(falseFrontPlan(d, 'f', O));
    const after = apply(d, p);
    expect(checkDesign(flatDocument(d), NO_LIMITS)).toEqual([]);
    const bb = partBounds(part(after, p.part.id));
    near(bb.min, [-0.5, 0.5, -0.75]);
    near(bb.max, [13.5, 7.5, 0]);
    expect(p.part.name).toBe('False front');
    expect(p.part.material).toBe(part(d, 'f').material);
    expect(p.part.grain).toBe('length');
    expect(p.container).toBeNull();
    expect(checkDesign(flatDocument(after), NO_LIMITS).map((v) => `${v.kind}:${JSON.stringify((v as { parts?: unknown }).parts)}`)).toEqual([]);
  });

  it('sizes from the BOX, not the front: a butt-jointed front between its sides still gets 1/2" past the sides (ruling)', () => {
    const d = drawer(1, 6, false);
    expect(partBounds(part(d, 'f')).min[0]).toBeCloseTo(0.5, 9);
    const p = ok(falseFrontPlan(d, 'f', { ...O, screws: false }));
    const bb = partBounds(part(apply(d, p), p.part.id));
    near(bb.min, [-0.5, 0.5, -0.75]);
    near(bb.max, [13.5, 7.5, 0]);
  });

  it('a drawer resting on a cabinet bottom: the bottom does not widen the outline (review C1)', () => {
    const base = drawer();
    const bottom = createBoard({ id: 'cb', name: 'Cabinet bottom', posture: 'flat', rotation: 0, length: 30, width: 20, thickness: 1, position: [-8, 0, 0] });
    const d = { ...base, boards: [...base.boards, bottom] };
    const p = ok(falseFrontPlan(d, 'f', { ...O, ends: 0, screws: false }));
    const bb = partBounds(part(apply(d, p), p.part.id));
    near(bb.min, [-0.5, 1, -0.75]);
    near(bb.max, [13.5, 7, 0]);
  });

  it('the false front just added shows no section of its own (touched only on its broad face)', () => {
    const d = drawer();
    const p = ok(falseFrontPlan(d, 'f', O));
    expect(falseFrontFace(apply(d, p), p.part.id)).toBeNull();
  });

  it('four countersunk screws: two through rows from the inside, linked to a new Screw type', () => {
    const d = drawer();
    const p = ok(falseFrontPlan(d, 'f', O));
    const f = part(d, 'f');
    const own = new Set(f.holes.map((r) => r.id));
    const rows = p.holes!.filter((r) => !own.has(r.id));
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      // The half-blind front runs the box's full 13" (it covers the sides' ends): pitch 13 - 2 × 1-1/2".
      expect(f.length).toBeCloseTo(13, 9);
      expect(r).toMatchObject({ face: 'thickness', depth: 'through', diameter: 3 / 16, count: 2, station: 1.5, pitch: 10, along: 'length', inset: 1.25, head: 'countersink', headDiameter: 3 / 8, headAngle: 82 });
      // The mouth is on the INSIDE face (world z = 3/4), the rows 1-1/4" up from the bottom and down from the top.
      const mouth = toWorld(f, { length: r.alongFrom === 'min' ? 1.5 : f.length - 1.5, width: r.acrossFrom === 'min' ? 1.25 : f.width - 1.25, thickness: r.from === 'min' ? 0 : f.thickness });
      expect(mouth[2]).toBeCloseTo(0.75, 9);
      expect(mouth[0]).toBeCloseTo(1.5, 9);
    }
    expect(rows.map((r) => r.acrossFrom).sort()).toEqual(['max', 'min']);
    expect(p.hardware!.filter((u) => rows.some((r) => r.id === u.row))).toEqual(rows.map((r) => ({ type: p.newType!.id, count: 1, row: r.id })).sort((a, b) => (a.row < b.row ? -1 : 1)));
    expect(p.newType).toMatchObject({ name: 'Screw', packSize: 100, pricePerPack: null });
    const totals = hardwareTotals(apply(d, p));
    expect(totals.find((t) => t.type.id === p.newType!.id)!.total).toBe(4);
  });

  it("reuses the project's Screw type; a marked one is not a Screw", () => {
    const d = { ...drawer(), hardwareTypes: [{ id: 'sc', name: 'Screw', packSize: 50, pricePerPack: 4 }] };
    const p = ok(falseFrontPlan(d, 'f', O));
    expect(p.newType).toBeNull();
    expect(p.hardware!.every((u) => u.type === 'sc')).toBe(true);
    const marked = { ...drawer(), hardwareTypes: [{ id: 'dw', name: 'Screw', packSize: 50, pricePerPack: null, dowel: 0.375 }] };
    const q = ok(falseFrontPlan(marked, 'f', O));
    expect(q.newType).toMatchObject({ name: 'Screw (1)' }); // `uniqueName`'s form
  });

  it('unscrewed: no holes, no links, no type', () => {
    expect(ok(falseFrontPlan(drawer(), 'f', { ...O, screws: false }))).toMatchObject({ holes: null, hardware: null, newType: null });
  });

  it('refusals: overlaps, thickness, a front too small for the screws, a part in the way', () => {
    const d = drawer();
    expect(falseFrontPlan(d, 'f', { ...O, sides: -0.1 })).toBe(FF_OVERLAP_INVALID);
    expect(falseFrontPlan(d, 'f', { ...O, ends: Number.NaN })).toBe(FF_OVERLAP_INVALID);
    expect(falseFrontPlan(d, 'f', { ...O, thickness: 0 })).toBe(FF_THICKNESS_INVALID);
    const low = drawer(1, 2);
    expect(falseFrontPlan(low, 'f', O)).toBe(FF_TOO_SMALL);
    expect(typeof falseFrontPlan(low, 'f', { ...O, screws: false })).toBe('object');
    const rail = createBoard({ id: 'rail', name: 'Rail', posture: 'on-edge', rotation: 0, length: 20, width: 1, thickness: 0.75, position: [-3, 7.25, -0.6] }); // above the box, across where the false front goes
    expect(falseFrontPlan({ ...d, boards: [...d.boards, rail] }, 'f', O)).toBe(ffOverlaps('Rail'));
  });

  it('a Shape-user front refuses screws, adds without them', () => {
    const d = drawer();
    const f = d.boards.find((b) => b.id === 'f')! as Board;
    const { id, name, position, rotation, ...shared } = f;
    const twin = createBoard({ id: 'twin', name: 'Front 2', posture: 'on-edge', length: 1, width: 1, thickness: 1, position: [40, 0, 0] });
    const linked: SloydDocument = {
      ...d,
      shapes: [{ ...(shared as Omit<Board, 'id' | 'name' | 'position' | 'rotation'>), id: 's1' } as never],
      boards: [...d.boards.filter((b) => b.id !== 'f'), { id, name, position, rotation, shape: 's1' } as never, { id: twin.id, name: twin.name, position: twin.position, rotation: 0, shape: 's1' } as never],
    };
    expect(falseFrontPlan(linked, 'f', O)).toBe(ffShared('Front'));
    expect(typeof falseFrontPlan(linked, 'f', { ...O, screws: false })).toBe('object');
  });

  it('a drawer on the floor: the bottom overlap stops at the floor, the top and sides keep theirs (fu 1052e, Claude\'s call)', () => {
    const d = drawer(0);
    const p = ok(falseFrontPlan(d, 'f', O));
    const bb = partBounds(part(apply(d, p), p.part.id));
    near(bb.min, [-0.5, 0, -0.75]);
    near(bb.max, [13.5, 6.5, 0]);
  });

  it('a drawer 1/4" up trims the bottom overlap to 1/4"; at 1/2" up nothing is trimmed', () => {
    const d = drawer(0.25);
    const p = ok(falseFrontPlan(d, 'f', O));
    const bb = partBounds(part(apply(d, p), p.part.id));
    expect(bb.min[1]).toBeCloseTo(0, 9);
    expect(bb.max[1]).toBeCloseTo(6.75, 9);
    const q = ok(falseFrontPlan(drawer(0.5), 'f', O));
    const cc = partBounds(part(apply(drawer(0.5), q), q.part.id));
    expect(cc.min[1]).toBeCloseTo(0, 9);
    expect(cc.max[1]).toBeCloseTo(7, 9);
  });

  it('a box front already below the floor refuses', () => {
    expect(falseFrontPlan(drawer(-0.25), 'f', O)).toBe(FF_BELOW_FLOOR);
    expect(falseFrontPlan(drawer(-0.25), 'f', { ...O, ends: 0 })).toBe(FF_BELOW_FLOOR);
  });
});
