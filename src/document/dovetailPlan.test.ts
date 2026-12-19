import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument } from './document';
import { applyDovetails, autoLap, autoLip, autoTailCount, dovetailFaults, dovetailPlan, type DovetailOptions, type DovetailPlan } from './dovetails';
import {
  DOVETAIL_COUNT_WHOLE, DOVETAIL_LAP_PARSE, dovetailFeatureInTheWay, DOVETAIL_LIP_PARSE, DOVETAIL_NO_CORNER, DOVETAIL_SLOPE_RANGE, dovetailHeightLine,
  dovetailLipsOnTaller, dovetailPlainLine, dovetailStaggered, dovetailStoredLipsUneven, dovetailTailsTaller, dovetailTailsTallerLipped,
} from './dovetailText';
import { DOVETAIL_COUNT_MAX, dovetailsOf } from './dovetailModel';
import { builtDovetails, dovetailCorners, dovetailLayout, dovetailSpan } from './dovetails';
import { checkDesign, type DesignLimits } from './designCheck';
import { applyBoxJoints, boxJointPlan, fingerSets } from './boxJoints';
import { expectLapSlab, expectLipRabbet, expectPartition, type WorldBox } from './dovetailFixtures';
import { clippedRegion } from './cuts';
import { boardExtents, endFacing } from './geometry';
import { toWorld } from './snapPoints';
import { worldParts } from './tree';
import { sharedOf } from './links';
import { inverseTurn, mirrorDim } from './frames';
import { buildCutList } from './cutlist';
import { taperCut } from './angleCuts';
import { archCurve } from './curves';
import { BUILT_IN_BAND_ID, withBands } from './bandModel';
import { IMPERIAL, formatLength, type Units } from '../units/length';
import type {
  AngleCut, Board, Cut, CurveCut, Dovetail, HoleRow, Lean, Posture, ProfileCut, Rotation, Shape, ShapedBoard,
  SloydDocument,
} from './types';

/**
 * The dovetail planner (dovetails Task 4; spec §3.1–§3.3, §3.6, §6, G3): box joints' corner planner (`cornerPlan.ts`) with
 * the dovetail kind. Every corner square is read off the INPUT fixture's outside faces (inv 23), never off a planned part.
 */

const METRIC: Units = { display: 'metric-mm', precision: 1 };
const DEFAULTS: DovetailOptions = { slope: 8, count: null, swap: false };
type Vec = [number, number, number];

/** A butt drawer (box joints' planner fixture with two thicknesses): Front/Back on edge along X (thickness `tFB` on Z)
 *  between the sides, which run the full depth, on edge turned 90 along Z (thickness `tS` on X); `h` tall, inside
 *  `iw` × `id`. Its outside: X [0, iw + 2·tS], Z [0, id + 2·tFB]. */
interface DrawerOpts { h?: number; tS?: number; tFB?: number; iw?: number; id?: number }
function drawerParts(o: DrawerOpts = {}): Board[] {
  const { h = 6, tS = 0.5, tFB = 0.75, iw = 12, id = 16 } = o;
  const fb = (id_: string, name: string, z: number) => createBoard({
    id: id_, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tFB, position: [tS, 0, z],
  });
  const side = (id_: string, name: string, x: number) => createBoard({
    id: id_, name, posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: h, thickness: tS, position: [x, 0, 0],
  });
  return [fb('f', 'Front', 0), fb('b', 'Back', id + tFB), side('l', 'Side left', 0), side('r', 'Side right', iw + tS)];
}
/** The drawer's four corner squares, from its outside faces: [front-or-back id, side id, box]. */
function drawerCorners(o: DrawerOpts = {}): [string, string, WorldBox][] {
  const { h = 6, tS = 0.5, tFB = 0.75, iw = 12, id = 16 } = o;
  const X = { l: [0, tS], r: [iw + tS, iw + 2 * tS] } as const;
  const Z = { f: [0, tFB], b: [id + tFB, id + 2 * tFB] } as const;
  return (['f', 'b'] as const).flatMap((fb) => (['l', 'r'] as const).map((s) => [fb, s, {
    min: [X[s][0], 0, Z[fb][0]] as Vec, max: [X[s][1], h, Z[fb][1]] as Vec,
  }] as [string, string, WorldBox]));
}
const docOf = (boards: Board[], extra: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Drawer'), boards, ...extra });
const DRAWER_IDS = ['f', 'b', 'l', 'r'];
const ok = (p: DovetailPlan | string): DovetailPlan => {
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
};
const part = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;
/** A refusal: the sentence, and the document untouched (the same `boards` object, the same JSON). */
const expectRefusal = (doc: SloydDocument, ids: string[], sentence: string, opts: Partial<DovetailOptions> = {}) => {
  const before = JSON.stringify(doc);
  const boards = doc.boards;
  expect(dovetailPlan(doc, ids, { ...DEFAULTS, ...opts })).toBe(sentence);
  expect(doc.boards).toBe(boards);
  expect(JSON.stringify(doc)).toBe(before);
};
/** Every planned dovetail BUILDS (authoring never stores a fault) and the part's dovetails, stripped of ids. */
const noIds = (b: Board) => dovetailsOf(b).map(({ id: _id, ...rest }) => rest);
const allBuild = (doc: SloydDocument) => {
  for (const b of worldParts(doc)) expect(builtDovetails(b).length).toBe(dovetailsOf(b).length);
};
/** The world coordinate, on `axis`, of `b`'s thickness face `face` (read through `toWorld`, never `endFacing`). */
const thicknessFaceAt = (b: Board, face: 'min' | 'max', axis: number) =>
  toWorld(b, { length: b.length / 2, width: b.width / 2, thickness: face === 'min' ? 0 : b.thickness })[axis]!;
const tailsOf = (plan: DovetailPlan) => [...new Set(plan.corners.map((c) => c.tails))].sort();

describe('dovetailPlan (spec §3): the drawer, defaults', () => {
  it('4 corners, tails on the sides; the stored dovetails; pins narrow on the outside; notes; the partition', () => {
    const doc = docOf(drawerParts());
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS));
    expect(plan.corners).toHaveLength(4);
    expect(plan.corners.every((c) => c.N === 4 && c.s === 8)).toBe(true);
    expect(tailsOf(plan)).toEqual(['l', 'r']);
    expect(plan.notes).toEqual([
      'Dovetailed 4 corners: 4 tails, 1:8.',
      'Tails on Side left, Side right.',
      'Front is now 1" longer.',
      'Back is now 1" longer.',
    ]);
    const out = applyDovetails(doc, plan);
    for (const id of ['l', 'r']) {
      expect(noIds(part(out, id))).toEqual([
        { dim: 'length', end: 'min', role: 'tails', count: 4, slope: 8, pin: 0.25, depth: 0.75 },
        { dim: 'length', end: 'max', role: 'tails', count: 4, slope: 8, pin: 0.25, depth: 0.75 },
      ]);
      // Tails carry no `outside` key at all.
      expect(dovetailsOf(part(out, id)).every((d) => !('outside' in d))).toBe(true);
    }
    // Front/Back: pins, the tail part's thickness deep, narrow on the face AWAY from the drawer's inside (Front: world
    // Z = 0; Back: world Z = id + 2·tFB = 17.5), read through toWorld.
    for (const [id, outsideZ] of [['f', 0], ['b', 17.5]] as const) {
      const b = part(out, id);
      const ds = dovetailsOf(b);
      expect(ds.map((d) => [d.dim, d.end, d.role, d.count, d.slope, d.pin, d.depth])).toEqual([
        ['length', 'min', 'pins', 4, 8, 0.25, 0.5], ['length', 'max', 'pins', 4, 8, 0.25, 0.5],
      ]);
      for (const d of ds) expect(thicknessFaceAt(b, d.outside!, 2)).toBe(outsideZ);
    }
    allBuild(out);
    for (const [fb, s, box] of drawerCorners()) expectPartition(part(out, s), part(out, fb), box);
  });

  it('swap: tails on Front and Back, the sides take the pins narrow on their outside faces', () => {
    const doc = docOf(drawerParts());
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, swap: true }));
    expect(tailsOf(plan)).toEqual(['b', 'f']);
    expect(plan.notes[1]).toBe('Tails on Front, Back.');
    const out = applyDovetails(doc, plan);
    for (const [id, outsideX] of [['l', 0], ['r', 13]] as const) {
      const b = part(out, id);
      for (const d of dovetailsOf(b)) {
        expect([d.role, d.depth]).toEqual(['pins', 0.75]);
        expect(thicknessFaceAt(b, d.outside!, 0)).toBe(outsideX);
      }
    }
    for (const id of ['f', 'b']) expect(dovetailsOf(part(out, id)).map((d) => [d.role, d.depth])).toEqual([['tails', 0.5], ['tails', 0.5]]);
    allBuild(out);
    for (const [fb, s, box] of drawerCorners()) expectPartition(part(out, fb), part(out, s), box);
  });

  it('a metric drawer: the pin is 6 mm, Auto at 38 mm', () => {
    const mm = (v: number) => v / 25.4;
    const o = { h: mm(152), tS: mm(12), tFB: mm(18), iw: mm(300), id: mm(400) };
    const doc = docOf(drawerParts(o), { units: METRIC });
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS));
    expect(plan.corners.every((c) => c.N === 4)).toBe(true);
    const out = applyDovetails(doc, plan);
    expect(dovetailsOf(part(out, 'l'))[0]!.pin).toBe(6 / 25.4);
    expect(plan.notes.slice(2)).toEqual(['Front is now 24 mm longer.', 'Back is now 24 mm longer.']);
    allBuild(out);
    for (const [fb, s, box] of drawerCorners(o)) expectPartition(part(out, s), part(out, fb), box);
  });

  it('empty corners (every part between the others): every part runs out to the outside faces exactly', () => {
    const parts = drawerParts().map((b) => (b.id === 'l' || b.id === 'r' ? { ...b, length: 16, position: [b.position[0], 0, 0.75] as Vec } : b));
    const doc = docOf(parts);
    const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS)));
    expect(['f', 'b', 'l', 'r'].map((id) => part(out, id).length)).toEqual([13, 13, 17.5, 17.5]);
    allBuild(out);
    for (const [fb, s, box] of drawerCorners()) expectPartition(part(out, s), part(out, fb), box);
  });
});

describe('dovetailPlan: a run along the WIDTH', () => {
  it('a flat top jointed across its width into an upright side: dim width, the partition', () => {
    // Top: flat turned 90 (width along X, thickness Y [10, 10.75], length 6 along Z = J). Side: upright turned 90
    // (thickness X [0, 3/4], length up Y to 10.75, width 6 along Z). Corner square X [0, 3/4], Y [10, 10.75], Z [0, 6].
    const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 90, length: 6, width: 10, thickness: 0.75, position: [0, 10, 0] });
    const side = createBoard({ id: 's', name: 'Side', posture: 'upright', rotation: 90, length: 10.75, width: 6, thickness: 0.75, position: [0, 0, 0] });
    expect(boardExtents(top)).toEqual([10, 0.75, 6]);
    expect(boardExtents(side)).toEqual([0.75, 10.75, 6]);
    const doc = docOf([top, side]);
    const plan = ok(dovetailPlan(doc, ['t', 's'], DEFAULTS));
    expect(plan.corners.map((c) => [c.tails, c.N])).toEqual([['t', 4]]);
    const out = applyDovetails(doc, plan);
    expect(dovetailsOf(part(out, 't')).map((d) => [d.dim, d.role])).toEqual([['width', 'tails']]);
    expect(dovetailsOf(part(out, 's')).map((d) => [d.dim, d.role])).toEqual([['length', 'pins']]);
    allBuild(out);
    expectPartition(part(out, 't'), part(out, 's'), { min: [0, 10, 0], max: [0.75, 10.75, 6] });
  });
});

describe('dovetailPlan: the count (spec §3.2)', () => {
  it('Auto lowering: a 6" corner of two 1-1/2" parts at 1:4 starts at 4 and lowers to 2 (4 and 3 fault narrow)', () => {
    const [f, , l] = drawerParts({ tS: 1.5, tFB: 1.5 });
    const doc = docOf([f!, l!]);
    expect(autoTailCount(6, IMPERIAL)).toBe(4);
    // The planned board's narrow fault, decided by the ONE decider, at 4 and 3 and not at 2.
    const probe = (count: number): Dovetail => ({ id: 'x', dim: 'length', end: 'min', role: 'tails', count, slope: 4, pin: 0.25, depth: 1.5 });
    expect([4, 3, 2].map((n) => dovetailFaults(l!, probe(n)))).toEqual([['narrow'], ['narrow'], []]);
    const plan = ok(dovetailPlan(doc, ['f', 'l'], { ...DEFAULTS, slope: 4 }));
    expect(plan.corners.map((c) => c.N)).toEqual([2]);
    expect(plan.notes[0]).toBe('Dovetailed 1 corner: 2 tails, 1:4.');
    allBuild(applyDovetails(doc, plan));
  });

  it('a 1-1/2" corner of the same stock at 1:4: even one tail faults, so it refuses (the count that failed)', () => {
    const [f, , l] = drawerParts({ h: 1.5, tS: 1.5, tFB: 1.5 });
    expectRefusal(docOf([f!, l!]), ['f', 'l'], 'Front and Side left are too narrow for even one tail at 1:4 — try a shallower slope or a wider part.', { slope: 4 });
  });

  it('a typed count applies to every corner, and refuses a corner it faults', () => {
    const doc = docOf(drawerParts());
    expect(ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, count: 2 })).corners.map((c) => c.N)).toEqual([2, 2, 2, 2]);
    expectRefusal(doc, DRAWER_IDS, 'Front and Side left are too narrow for 9 tails at 1:8 — try fewer tails.', { count: 9 });
  });

  it('per-corner layouts: the per-corner lines', () => {
    const a = drawerParts();
    const b = drawerParts({ h: 3 }).map((p) => ({ ...p, id: `${p.id}2`, name: `${p.name} 2`, position: [p.position[0] + 40, p.position[1], p.position[2]] as Vec }));
    const doc = docOf([a[0]!, a[2]!, b[0]!, b[2]!]);
    const plan = ok(dovetailPlan(doc, ['f', 'l', 'f2', 'l2'], DEFAULTS));
    expect(plan.notes.slice(0, 4)).toEqual([
      'Dovetailed 2 corners:', 'Front and Side left: 4 tails, 1:8.', 'Front 2 and Side left 2: 2 tails, 1:8.', 'Tails on Side left, Side left 2.',
    ]);
  });
});

describe('dovetailPlan: re-plan (spec G3: change only what is asked)', () => {
  it('a null count KEEPS the stored count (not Auto) and the current tails part keeps tails', () => {
    const doc0 = docOf(drawerParts());
    const doc = applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, { ...DEFAULTS, count: 3 })));
    // Auto would be 4 at either slope (the mutation's witness).
    expect(ok(dovetailPlan(doc0, DRAWER_IDS, { ...DEFAULTS, slope: 6 })).corners.map((c) => c.N)).toEqual([4, 4, 4, 4]);
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, { slope: 6, count: null, swap: false }));
    expect(plan.corners.map((c) => [c.N, c.s])).toEqual([[3, 6], [3, 6], [3, 6], [3, 6]]);
    expect(tailsOf(plan)).toEqual(['l', 'r']);
    const out = applyDovetails(doc, plan);
    // Re-laid in place: lengths unchanged, one dovetail per end, the new slope.
    expect(['f', 'b', 'l', 'r'].map((id) => part(out, id).length)).toEqual([13, 13, 17.5, 17.5]);
    for (const id of DRAWER_IDS) expect(dovetailsOf(part(out, id)).map((d) => [d.count, d.slope])).toEqual([[3, 6], [3, 6]]);
    expect(plan.notes).toEqual(['Dovetailed 4 corners: 3 tails, 1:6.', 'Tails on Side left, Side right.']);
    allBuild(out);
    for (const [fb, s, box] of drawerCorners()) expectPartition(part(out, s), part(out, fb), box);
  });

  it('a kept count the new slope faults is lowered as Auto from the KEPT count (7 at 1:8 → 6 at 1:4; Auto would be 4)', () => {
    // 3/8" Front/Back: at 1:4 a tail at the baseline is Te − 3/16, a pin p + 3/16: 7 tails (Te 4/7) fault, 6 (Te 17/24) do not.
    const o = { tFB: 0.375 };
    const doc0 = docOf(drawerParts(o));
    const doc = applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, { ...DEFAULTS, count: 7 })));
    expect(ok(dovetailPlan(doc0, DRAWER_IDS, { ...DEFAULTS, slope: 4 })).corners.map((c) => c.N)).toEqual([4, 4, 4, 4]);
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, { slope: 4, count: null, swap: false }));
    expect(plan.corners.map((c) => c.N)).toEqual([6, 6, 6, 6]);
    allBuild(applyDovetails(doc, plan));
  });

  it('a typed count on a re-plan replaces the stored one', () => {
    const doc0 = docOf(drawerParts());
    const doc = applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, { ...DEFAULTS, count: 3 })));
    expect(ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, count: 5 })).corners.map((c) => c.N)).toEqual([5, 5, 5, 5]);
  });

  it('Swap flips relative to the CURRENT side: after a swap, swap again returns tails to the sides; no swap keeps them', () => {
    const doc0 = docOf(drawerParts());
    const swapped = applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, { ...DEFAULTS, swap: true })));
    expect(tailsOf(ok(dovetailPlan(swapped, DRAWER_IDS, { ...DEFAULTS, swap: false })))).toEqual(['b', 'f']);
    const back = ok(dovetailPlan(swapped, DRAWER_IDS, { ...DEFAULTS, swap: true }));
    expect(tailsOf(back)).toEqual(['l', 'r']);
    const out = applyDovetails(swapped, back);
    for (const id of ['l', 'r']) expect(dovetailsOf(part(out, id)).map((d) => d.role)).toEqual(['tails', 'tails']);
    for (const id of ['f', 'b']) expect(dovetailsOf(part(out, id)).every((d) => d.role === 'pins' && d.outside !== undefined)).toBe(true);
    allBuild(out);
    for (const [fb, s, box] of drawerCorners()) expectPartition(part(out, s), part(out, fb), box);
  });

  it('the re-plan rule reads the ORIGINAL parts: one corner dovetailed by hand with tails on Front stays that way', () => {
    // Only the Front–Side left corner: tails on Front (against the default) already, stored by a first swapped run.
    const [f, , l] = drawerParts();
    const doc0 = docOf([f!, l!]);
    const doc = applyDovetails(doc0, ok(dovetailPlan(doc0, ['f', 'l'], { ...DEFAULTS, swap: true })));
    const plan = ok(dovetailPlan(doc, ['f', 'l'], { ...DEFAULTS, slope: 6 }));
    expect(plan.corners.map((c) => c.tails)).toEqual(['f']);
  });
});

describe('dovetailPlan: linked parts (spec §6)', () => {
  /** The drawer with the sides linked to one Shape, Side right `mirrored` (its mirrorDim is its length, the run). */
  const linkSides = (parts: Board[]): SloydDocument => {
    const l = parts.find((b) => b.id === 'l')!;
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board, mirrored: boolean): ShapedBoard =>
      ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });
    return docOf(parts.map((b) => (b.id === 'l' ? user(b, false) : b.id === 'r' ? user(b, true) : b)) as Board[], { shapes: [shape] });
  };
  const oneShapeFor = (doc: SloydDocument, ids: string[]) => {
    const shapeIds = ids.map((id) => (doc.boards.find((b) => b.id === id) as ShapedBoard).shape);
    expect(shapeIds[0]).toBeDefined();
    expect(new Set(shapeIds).size).toBe(1);
  };
  const oneRow = (doc: SloydDocument, a: string, b: string) => {
    const rows = buildCutList(flatDocument(doc)).groups.flatMap((g) => g.rows);
    expect(rows.find((r) => r.names.includes(a))!.names).toEqual([a, b]);
  };

  it('linked mirrored drawer sides (tails): one Shape, one cut-list row, the partition', () => {
    const doc = linkSides(drawerParts());
    const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS)));
    oneShapeFor(out, ['l', 'r']);
    oneRow(out, 'Side left', 'Side right');
    allBuild(out);
    for (const [fb, s, box] of drawerCorners()) expectPartition(part(out, s), part(out, fb), box);
  });

  /** Two upright sides (thickness on X, length up Y, width along Z = J; mirrorDim width) and a flat top between them,
   *  the sides linked to one Shape; `rm` Side right mirrored, `rRot` its turn. Outside: X [0, 25.5], Y [0, 30], Z [0, 11]. */
  const H = 11;
  const carcass = (rm: boolean, rRot: Rotation): SloydDocument => {
    const side = (id: string, name: string, x: number, rotation: Rotation) => createBoard({
      id, name, posture: 'upright', rotation, length: 30, width: H, thickness: 0.75, position: [x, 0, 0],
    });
    const l = side('l', 'Side left', 0, 90);
    const r = side('r', 'Side right', 24.75, rRot);
    expect(mirrorDim(l)).toBe('width');
    expect(boardExtents(r)).toEqual([0.75, 30, H]);
    const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 24, width: H, thickness: 0.75, position: [0.75, 29.25, 0] });
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board, mirrored: boolean): ShapedBoard =>
      ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });
    return docOf([user(l, false), user(r, rm), top] as Board[], { shapes: [shape] });
  };
  const CARCASS_CORNERS: [string, WorldBox][] = [
    ['l', { min: [0, 29.25, 0], max: [0.75, 30, H] }], ['r', { min: [24.75, 29.25, 0], max: [25.5, 30, H] }],
  ];
  const carcassOk = (doc: SloydDocument, swap: boolean) => {
    const plan = ok(dovetailPlan(doc, ['l', 'r', 't'], { ...DEFAULTS, swap }));
    expect(tailsOf(plan)).toEqual(swap ? ['l', 'r'] : ['t']);
    const out = applyDovetails(doc, plan);
    oneShapeFor(out, ['l', 'r']);
    oneRow(out, 'Side left', 'Side right');
    allBuild(out);
    for (const [s, box] of CARCASS_CORNERS) {
      if (swap) expectPartition(part(out, s), part(out, 't'), box);
      else expectPartition(part(out, 't'), part(out, s), box);
    }
  };

  it('linked carcass sides taking the TAILS, Side right mirrored along J at the same turn: succeeds (the palindrome)', () => {
    carcassOk(carcass(true, 90), true);
  });

  it('UNMIRRORED linked carcass sides at 90° and 270°, taking the pins: succeeds (spec §6)', () => {
    carcassOk(carcass(false, 270), false);
  });

  it("Mirror's own pair (a mirrored user at the inverse turn, as mirrorLinkedPart makes it), taking the pins: succeeds", () => {
    expect(inverseTurn(90)).toBe(270);
    carcassOk(carcass(true, inverseTurn(90)), false);
  });

  it('a mirrored side at the SAME turn taking the pins would be narrow on its INSIDE face: different dovetails, refused', () => {
    // A Z-reflection of Side left keeps its narrow face at world −X, which on the right side is the inside.
    expectRefusal(carcass(true, 90), ['l', 'r', 't'], 'These linked parts would need different dovetails: Side left, Side right.');
  });

  it('every posture and turn: mirrorDim is never the thickness (why EndFlips.thickness is false on every user)', () => {
    for (const posture of ['flat', 'on-edge', 'upright'] as Posture[]) {
      for (const rotation of [0, 90, 180, 270] as Rotation[]) {
        expect(mirrorDim(createBoard({ posture, rotation }))).not.toBe('thickness');
      }
    }
  });

  it('Front and Side left only, with the sides linked: the linked-mate sentence naming Side right', () => {
    expectRefusal(linkSides(drawerParts()), ['f', 'l'], "Side left is linked to Side right — select Side right's corner too, or Unlink first.");
  });

  it('every user mirrored on a non-dyadic size: the write would split the Shape, so the plan refuses (post-condition)', () => {
    // Box joints' fixture (found by search there): the empty metric drawer, the linked sides both mirrored, a dado across
    // Side left; lowering the run-out's re-faced dado back through the mirror is not bit-exact, so the Shape would split.
    const mm = (v: number) => v / 25.4;
    const t = mm(12);
    const parts = drawerParts({ h: mm(100), tS: t, tFB: t, iw: mm(300), id: mm(400) })
      .map((b) => (b.id === 'l' || b.id === 'r' ? { ...b, length: mm(400), position: [b.position[0], 0, t] as Vec } : b));
    const dado: Cut = { id: 'd', face: 'thickness', from: 'max', across: 'width', offset: mm(64), width: mm(12), depth: mm(6), stopMin: 0, stopMax: 0 };
    const l = { ...parts.find((b) => b.id === 'l')!, cuts: [dado] };
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board): ShapedBoard => ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', mirrored: true });
    const doc = docOf(parts.map((b) => (b.id === 'l' || b.id === 'r' ? user(b) : b)) as Board[], { shapes: [shape], units: METRIC });
    expectRefusal(doc, DRAWER_IDS, "Dovetails can't keep these linked parts linked: Side left, Side right. Unlink them first.");
  });

  it('linked fronts of two drawers that need different dovetails: the disagreement sentence', () => {
    const a = drawerParts();
    const b = drawerParts({ tS: 0.75 }).map((p) => ({
      ...p, id: `${p.id}2`, name: `${p.name} 2`, position: [p.position[0] + 40, p.position[1], p.position[2]] as Vec,
    }));
    const f = a.find((p) => p.id === 'f')!;
    const f2 = b.find((p) => p.id === 'f2')!;
    const shape: Shape = { id: 's3', ...sharedOf(f) };
    const user = (p: Board): ShapedBoard => ({ id: p.id, name: p.name, position: p.position, rotation: 0, shape: 's3' });
    const parts = [...a.filter((p) => p !== f), ...b.filter((p) => p !== f2)];
    const doc = docOf([...parts, user(f), user(f2)] as Board[], { shapes: [shape] });
    expectRefusal(doc, doc.boards.map((x) => x.id), 'These linked parts would need different dovetails: Front, Front 2.');
  });
});

describe('dovetailPlan: two drawers touching (fu 891, the shared planner\'s tie-break)', () => {
  type V = [number, number, number];
  const moved = (parts: readonly Board[], by: V, tag: string): Board[] => parts.map((b) => ({
    ...b, id: `${b.id}${tag}`, name: `${b.name}${tag}`, position: b.position.map((v, k) => v + by[k]!) as V,
  }));
  const [W, D] = [12 + 2 * 0.5, 16 + 2 * 0.75];
  const idsOf = (tag: string) => DRAWER_IDS.map((id) => `${id}${tag}`);
  const shapeOf = (b: Board) => ({
    position: b.position, length: b.length, width: b.width, cuts: b.cuts.map(({ id: _id, ...c }) => c), dovetails: noIds(b),
  });
  const expectEachAsAlone = (doc: SloydDocument) => {
    const together = ok(dovetailPlan(doc, [...idsOf(''), ...idsOf('2')], DEFAULTS));
    expect(together.corners).toHaveLength(8);
    for (const tag of ['', '2']) {
      const alone = ok(dovetailPlan(doc, idsOf(tag), DEFAULTS));
      for (const id of idsOf(tag)) expect(shapeOf(together.parts.get(id)!)).toEqual(shapeOf(alone.parts.get(id)!));
    }
  };
  it('back to back, unplanned: each drawer as alone', () => {
    expectEachAsAlone(docOf([...drawerParts(), ...moved(drawerParts(), [0, 0, D], '2')]));
  });
  it.each([
    ['side by side', [W, 0, 0] as V],
    ['back to back', [0, 0, D] as V],
  ])('%s, both already dovetailed: the re-plan takes each as alone', (_, by) => {
    let doc = docOf([...drawerParts(), ...moved(drawerParts(), by, '2')]);
    for (const tag of ['', '2']) doc = applyDovetails(doc, ok(dovetailPlan(doc, idsOf(tag), DEFAULTS)));
    allBuild(doc);
    expectEachAsAlone(doc);
  });
});

describe('dovetailPlan: refusals (each leaves the document unchanged)', () => {
  const refuses = expectRefusal;
  const drawer = () => docOf(drawerParts());

  it('a slope outside 1:4 to 1:12 (before anything else)', () => {
    for (const slope of [3.9, 12.1, Number.NaN]) refuses(drawer(), DRAWER_IDS, DOVETAIL_SLOPE_RANGE, { slope });
    refuses(drawer(), DRAWER_IDS, DOVETAIL_SLOPE_RANGE, { slope: 2, count: 0 });
    refuses(docOf([]), [], DOVETAIL_SLOPE_RANGE, { slope: 2 });
  });

  it('a typed count not a whole number, 1 or more (before any corner work)', () => {
    for (const count of [0, -1, 2.5, Number.NaN]) refuses(drawer(), DRAWER_IDS, DOVETAIL_COUNT_WHOLE, { count });
    refuses(docOf([]), [], DOVETAIL_COUNT_WHOLE, { count: 0 });
  });

  it('the extremes of the slope range plan', () => {
    for (const slope of [4, 12]) expect(typeof dovetailPlan(drawer(), DRAWER_IDS, { ...DEFAULTS, slope })).toBe('object');
  });

  it('no corner at all', () => {
    const [f, b] = drawerParts();
    refuses(docOf([f!, b!]), ['f', 'b'], DOVETAIL_NO_CORNER);
  });

  it('a part inside a mirrored copy', () => {
    const doc: SloydDocument = {
      ...createDocument('M'), boards: [],
      instances: [{ id: 'i1', name: 'Drawer', definition: 'd1', position: [0, 0, 0], rotation: 0, mirrored: true }],
      definitions: [{ id: 'd1', boards: drawerParts(), instances: [], hardware: [] }],
    };
    refuses(doc, DRAWER_IDS.map((id) => `i1/${id}`), "Dovetails can't reach a part inside a mirrored copy yet: Drawer › Front.");
  });

  it('the parts of a corner in different containers', () => {
    const [f, , l] = drawerParts();
    const doc: SloydDocument = {
      ...createDocument('C'), boards: [f!],
      instances: [{ id: 'i1', name: 'Box', definition: 'd1', position: [0, 0, 0], rotation: 0 }],
      definitions: [{ id: 'd1', boards: [l!], instances: [], hardware: [] }],
    };
    refuses(doc, ['f', 'i1/l'], 'Front and Box › Side left must be in the same assembly.');
  });

  it('different heights along the joint', () => {
    // Uneven corners Task 3: a side 1" shorter is an uneven corner now (it plans); a staggered one is what still refuses.
    refuses(docOf(drawerParts().map((b) => (b.id === 'l' ? { ...b, position: [0, -0.5, 0] as Vec } : b))), DRAWER_IDS,
      'Front and Side left each run past the other along the joint; one of them has to cover the other\'s whole height.');
  });

  it('one end meeting two parts', () => {
    const parts = drawerParts();
    refuses(docOf([...parts, { ...parts[2]!, id: 'l2', name: 'Side left 2' }]), [...DRAWER_IDS, 'l2'], 'Front meets two parts at one end.');
  });

  it('a three-way corner', () => {
    // Every part run to the outside, and a bottom under them jointed along its edges.
    const parts = drawerParts().map((b) => (b.id === 'f' || b.id === 'b' ? { ...b, length: 13, position: [0, 0, b.position[2]] as Vec } : b));
    const bottom = createBoard({ id: 'bt', name: 'Bottom', posture: 'flat', rotation: 0, length: 13, width: 17.5, thickness: 0.5, position: [0, 0, 0] });
    refuses(docOf([...parts, bottom]), [...DRAWER_IDS, 'bt'], "Front would be dovetailed on two different edges — that isn't supported yet.");
  });

  describe('plain stock only (spec §3.6)', () => {
    const tenon = { id: 'rt', end: 'max' as const, diameter: 0.25, length: 0.5 };
    const angle = { id: 'ac', ...taperCut({ face: 'thickness', from: 'max', end: 'min', amount: 0.125, start: 6 }) } as AngleCut;
    const curve = { id: 'cv', ...archCurve({ through: 'thickness', along: 'length', side: 'max', from: 'min', start: 4, span: 4, rise: 0.5 }) } as CurveCut;
    const profile: ProfileCut = { id: 'pf', face: 'max', kind: 'roundover', size: 0.125, facing: 'face',
      run: { start: { side: { across: 'width', from: 'max' }, from: 'min', at: 2 }, end: { side: { across: 'width', from: 'max' }, from: 'min', at: 8 } } };
    const bands = withBands([], [{ across: 'width', from: 'max' }], BUILT_IN_BAND_ID);
    const onBack = (patch: Partial<Board>) => drawerParts().map((b) => (b.id === 'b' ? { ...b, ...patch } : b));
    // Joints on featured parts (spec §4.1): angle cuts, curves, profiles and bands are no longer plain-stock refusals; each is
    // judged clear of the joint AFTER the ends move (`notClear`). The taper runs to the Back's min end, into its zone: the
    // in-the-way sentence. The arch (4 to 8) and the stopped roundover (2 to 8) are clear of both 1/2" zones, and the
    // built-in band is iron-on tape, 0 thick (never judged): each plans. A round tenon keeps its plain-stock sentence.
    it('an angle cut reaching the jointed end: in the way', () => {
      refuses(docOf(onBack({ angleCuts: [angle] })), DRAWER_IDS, dovetailFeatureInTheWay('Back', 'angle cut'));
    });
    it.each([
      ['a curve', { curves: [curve] }],
      ['an edge profile', { profiles: [profile] }],
      ['edge banding (tape)', { bands }],
    ] as [string, Partial<Board>][])('%s clear of the joint: plans', (_word, patch) => {
      expect(typeof dovetailPlan(docOf(onBack(patch)), DRAWER_IDS, DEFAULTS)).not.toBe('string');
    });
    it('a round tenon', () => {
      refuses(docOf(onBack({ tenons: [tenon] })), DRAWER_IDS, `Back has a round tenon — dovetails work on plain stock for now.`);
    });

    it('box joints (the part box-jointed first)', () => {
      const doc0 = drawer();
      const doc = applyBoxJoints(doc0, (() => {
        const p = boxJointPlan(doc0, DRAWER_IDS, { width: 0.5, swap: false });
        if (typeof p === 'string') throw new Error(p);
        return p;
      })());
      expect(fingerSets(part(doc, 'f')).length).toBeGreaterThan(0);
      // Mixed corner joints R1 (fu 503): the same corners, so the same ends.
      refuses(doc, DRAWER_IDS, 'Front has box joints in its length min end, where the dovetails go — remove them first.');
    });

    it('the copy order: a part with two features gets the earlier word', () => {
      // Joints on featured parts (spec §4.1): the plain-stock kinds (`featureOf`) are tested before any end moves, so a round
      // tenon is named before an angle cut in the way.
      refuses(docOf(onBack({ tenons: [tenon], angleCuts: [angle] })), DRAWER_IDS, 'Back has a round tenon — dovetails work on plain stock for now.');
    });

    it('a LEANING candidate: the lean sentence', () => {
      const side = (id: string, name: string, x: number, lean?: Lean) => createBoard({
        id, name, posture: 'upright', rotation: 90, length: 30, width: 11, thickness: 0.75, position: [x, 0, 0], ...(lean ? { lean } : {}),
      });
      const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 24, width: 11, thickness: 0.75, position: [0.75, 29.25, 0] });
      const doc = docOf([side('l', 'Side left', 0, { x: 0.05, z: 0, face: 'thickness' }), side('r', 'Side right', 24.75), top]);
      refuses(doc, ['l', 'r', 't'], 'Side left has a lean — dovetails work on plain stock for now.');
    });
  });

  /** Side left with one cut or hole at its end facing Front. */
  const sideWith = (patch: Partial<Board>) => drawerParts().map((b) => (b.id === 'l' ? { ...b, ...patch } : b));
  const frontEnd = () => endFacing(drawerParts()[2]!, 2, -1);

  it('a cut in the corner region that does not run through it', () => {
    const offset = frontEnd() === 'min' ? 0.1 : 17.5 - 0.3;
    const cut: Cut = { id: 'x', face: 'thickness', from: 'max', across: 'width', offset, width: 0.2, depth: 0.25, stopMin: 0, stopMax: 0 };
    refuses(docOf(sideWith({ cuts: [cut] })), DRAWER_IDS, 'Side left has a cut where the dovetails go — remove it first.');
  });

  it('an end-grain mortise in the jointed end (resizeEnd cannot re-face it): the cut sentence, not a throw', () => {
    // On the empty drawer the sides move, so the mortise's end must be re-faced.
    const parts = drawerParts().map((b) => (b.id === 'l' || b.id === 'r' ? { ...b, length: 16, position: [b.position[0], 0, 0.75] as Vec } : b));
    const cut: Cut = { id: 'x', face: 'length', from: endFacing(parts[2]!, 2, -1), across: 'width', offset: 0.15, width: 0.2, depth: 0.3, stopMin: 1, stopMax: 1 };
    refuses(docOf(parts.map((b) => (b.id === 'l' ? { ...b, cuts: [cut] } : b))), DRAWER_IDS, 'Side left has a cut where the dovetails go — remove it first.');
  });

  it('a hole touching the corner region', () => {
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.25, along: 'length', alongFrom: frontEnd(), station: 0.25, count: 1, pitch: 1, acrossFrom: 'min', inset: 2 };
    refuses(docOf(sideWith({ holes: [row] })), DRAWER_IDS, 'Side left has a hole where the dovetails go — move or remove it first.');
  });

  it('a part shorter than its tails are deep (a degenerate corner): too short', () => {
    // P (0.3 long, its end in Q's 3/4" slab) runs out to 0.65 and would take tails 0.75 deep.
    const q = createBoard({ id: 'q', name: 'Q', posture: 'on-edge', rotation: 0, length: 7.8, width: 3, thickness: 0.75, position: [2.2, 0, 0] });
    const p = createBoard({ id: 'p', name: 'P', posture: 'on-edge', rotation: 90, length: 0.3, width: 3, thickness: 0.5, position: [2, 0, 0.1] });
    refuses(docOf([q, p]), ['q', 'p'], 'P is too short for its dovetails.');
  });

  it('a short part between two corners whose two tails would meet: too short', () => {
    // P runs along Z between A (slab Z [0, 3/4]) and B (slab Z [3/4, 1-1/2]): it runs out to 1-1/2, exactly its two tails'
    // depths together.
    const P = createBoard({ id: 'p', name: 'P', posture: 'on-edge', rotation: 90, length: 0.9, width: 3, thickness: 0.5, position: [0, 0, 0.3] });
    const ab = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 9.5, width: 3, thickness: 0.75, position: [0.5, 0, z] });
    refuses(docOf([P, ab('a', 'A', 0), ab('b', 'B', 0.75)]), ['p', 'a', 'b'], 'P is too short for its dovetails.');
    // 1/64" more room between A and B: it plans.
    const doc = docOf([P, ab('a', 'A', 0), ab('b', 'B', 0.75 + 1 / 64)]);
    allBuild(applyDovetails(doc, ok(dovetailPlan(doc, ['p', 'a', 'b'], DEFAULTS))));
  });

  it('a bottom groove running through the corner is carried (not refused)', () => {
    const groove = (id: string): Cut => ({ id, face: 'thickness', from: 'max', across: 'length', offset: 0.25, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 });
    const doc = docOf(drawerParts().map((b) => (b.id === 'l' || b.id === 'r' ? { ...b, cuts: [groove(`g${b.id}`)] } : b)));
    const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS)));
    expect(part(out, 'l').cuts.map((c) => c.id)).toEqual(['gl']);
  });
});

describe('box joints on a dovetailed part (spec §3.6)', () => {
  it('boxJointPlan refuses with the dovetails word', () => {
    const doc0 = docOf(drawerParts());
    const doc = applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, DEFAULTS)));
    const before = JSON.stringify(doc);
    const boards = doc.boards;
    expect(boxJointPlan(doc, DRAWER_IDS, { width: 0.5, swap: false })).toBe('Front has dovetails in its length min end, where the box joints go — remove them first.');
    expect(doc.boards).toBe(boards);
    expect(JSON.stringify(doc)).toBe(before);
  });

  it('a part dovetailed at an end outside the selection keeps that dovetail through a re-plan of the other end', () => {
    const doc0 = docOf(drawerParts());
    const doc = applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, DEFAULTS)));
    const out = applyDovetails(doc, ok(dovetailPlan(doc, ['f', 'l'], { ...DEFAULTS, slope: 6 })));
    expect(dovetailsOf(part(out, 'l')).map((d) => d.slope).sort()).toEqual([6, 8]);
    expect(dovetailsOf(part(out, 'r')).map((d) => d.slope)).toEqual([8, 8]);
  });
});


describe('final review fixes (2026-10-27): the count bound, one tail, the kept pin', () => {
  it('a typed count over DOVETAIL_COUNT_MAX refuses with the count sentence (load would drop it); the max itself plans', () => {
    expect(DOVETAIL_COUNT_MAX).toBe(100);
    // A part wide enough that 100 and 101 tails both build: the refusal is the bound's, not a fault's.
    const doc = docOf(drawerParts({ h: 160 }));
    expectRefusal(doc, DRAWER_IDS, DOVETAIL_COUNT_WHOLE, { count: DOVETAIL_COUNT_MAX + 1 });
    expect(ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, count: DOVETAIL_COUNT_MAX })).corners.map((c) => c.N))
      .toEqual([100, 100, 100, 100]);
  });

  it('Auto starts at most at DOVETAIL_COUNT_MAX (a 160" joint: round(160 / 1.5) = 107 → 100)', () => {
    expect(autoTailCount(160, IMPERIAL)).toBe(107);
    const plan = ok(dovetailPlan(docOf(drawerParts({ h: 160 })), DRAWER_IDS, DEFAULTS));
    expect(plan.corners.map((c) => c.N)).toEqual([100, 100, 100, 100]);
  });

  it('Auto bottoming out at one tail: the even-one-tail sentence', () => {
    const [f, , l] = drawerParts({ h: 1.5, tS: 1.5, tFB: 1.5 });
    expectRefusal(docOf([f!, l!]), ['f', 'l'],
      'Front and Side left are too narrow for even one tail at 1:4 — try a shallower slope or a wider part.', { slope: 4 });
  });

  it('a typed count of one that faults reads the same; a typed 2 or more keeps "try fewer tails"', () => {
    const [f, , l] = drawerParts({ h: 1.5, tS: 1.5, tFB: 1.5 });
    expectRefusal(docOf([f!, l!]), ['f', 'l'],
      'Front and Side left are too narrow for even one tail at 1:4 — try a shallower slope or a wider part.', { slope: 4, count: 1 });
    expectRefusal(docOf([f!, l!]), ['f', 'l'], 'Front and Side left are too narrow for 2 tails at 1:4 — try fewer tails.', { slope: 4, count: 2 });
  });

  it('one tail: the success note reads "1 tail"', () => {
    const doc = docOf(drawerParts());
    expect(ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, count: 1 })).notes[0]).toBe('Dovetailed 4 corners: 1 tail, 1:8.');
  });

  it('a re-plan keeps the stored pin width (G3): imperial dovetails, units switched to metric, Swap only → pin stays 1/4"', () => {
    const doc0 = docOf(drawerParts());
    const doc = applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, DEFAULTS)));
    const metric = { ...doc, units: METRIC };
    const out = applyDovetails(metric, ok(dovetailPlan(metric, DRAWER_IDS, { ...DEFAULTS, swap: true })));
    for (const id of DRAWER_IDS) expect(dovetailsOf(part(out, id)).map((d) => d.pin)).toEqual([0.25, 0.25]);
    // The swap happened (the re-plan ran), and a NEW corner in the metric project takes 6 mm.
    expect(dovetailsOf(part(out, 'f')).map((d) => d.role)).toEqual(['tails', 'tails']);
    const fresh = applyDovetails({ ...doc0, units: METRIC }, ok(dovetailPlan({ ...doc0, units: METRIC }, DRAWER_IDS, DEFAULTS)));
    for (const id of DRAWER_IDS) expect(dovetailsOf(part(fresh, id)).map((d) => d.pin)).toEqual([6 / 25.4, 6 / 25.4]);
  });
});

// ---- Half-blind (half-blind dovetails spec §3.1, §3.2, §4, §6, §8; Task 3) ------------------------------------------

/** The half-blind corner squares of the drawer (the tail part's world box within the pin part, read off the INPUT fixture's
 *  outside faces, inv 23): the sides' Z span stops `lap` inside the Front's or Back's outside face. The lap slabs: the pin
 *  part's wood from its outside face to the lap plane, over the side's X span. */
function halfBlindCorners(lap: number, o: DrawerOpts = {}): [string, string, WorldBox, WorldBox][] {
  return drawerCorners(o).map(([fb, s, box]) => {
    const [z0, z1] = [box.min[2], box.max[2]];
    const inner: WorldBox = fb === 'f'
      ? { min: [box.min[0], box.min[1], z0 + lap], max: [...box.max] as Vec }
      : { min: [...box.min] as Vec, max: [box.max[0], box.max[1], z1 - lap] };
    const slab: WorldBox = fb === 'f'
      ? { min: [...box.min] as Vec, max: [box.max[0], box.max[1], z0 + lap] }
      : { min: [box.min[0], box.min[1], z1 - lap], max: [...box.max] as Vec };
    return [fb, s, inner, slab];
  });
}
const HB: DovetailOptions = { ...DEFAULTS, joint: 'half-blind' };
/** The world span of `b` on `axis`. */
const spanW = (b: Board, axis: number): [number, number] => [b.position[axis]!, b.position[axis]! + boardExtents(b)[axis]!];
const halfBlindDrawer = (o: DrawerOpts = {}, opts: Partial<DovetailOptions> = {}) => {
  const doc0 = docOf(drawerParts(o));
  return applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, { ...HB, ...opts })));
};

describe('half-blind: the run-out (spec §3.1)', () => {
  for (const rotation of [90, 270] as Rotation[]) {
    it(`sides turned ${rotation}°: each side's front end lands on the lap plane (min side AND max side); depths; laps; the partition`, () => {
      const parts = drawerParts().map((b) => (b.id === 'l' || b.id === 'r' ? { ...b, rotation } : b));
      const doc = docOf(parts);
      // The lap planes, off the INPUT fixture: Front's outside face (world Z min) + 1/4", Back's outside face (world Z max) − 1/4".
      const front = parts.find((b) => b.id === 'f')!;
      const back = parts.find((b) => b.id === 'b')!;
      const zMin = spanW(front, 2)[0] + 0.25;
      const zMax = spanW(back, 2)[1] - 0.25;
      const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, HB)));
      for (const id of ['l', 'r']) {
        const s = part(out, id);
        const [a, b] = spanW(s, 2);
        expect(a).toBe(zMin);   // the min side: the moving MIN face lands exactly on the lap plane
        expect(b).toBe(zMax);   // the max side
        expect(s.length).toBe(17);
        for (const d of dovetailsOf(s)) expect([d.role, d.depth, d.lap]).toEqual(['tails', 0.5, 0.25]);
      }
      for (const id of ['f', 'b']) {
        const p = part(out, id);
        expect(p.length).toBe(13);
        for (const d of dovetailsOf(p)) expect([d.role, d.depth, d.lap]).toEqual(['pins', 0.5, 0.25]);
      }
      allBuild(out);
      for (const [fb, s, box, slab] of halfBlindCorners(0.25)) {
        expectPartition(part(out, s), part(out, fb), box);
        expectLapSlab(part(out, s), part(out, fb), slab);
      }
    });
  }

  it('a Shape-less re-plan back to through moves the end out to the outside face again', () => {
    const doc = halfBlindDrawer();
    const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, joint: 'through' })));
    for (const id of ['l', 'r']) expect(spanW(part(out, id), 2)).toEqual([0, 17.5]);
  });
});

describe('half-blind: the lap (spec §3.2, Global Constraints)', () => {
  it('autoLap: a third, to 1/16" (at least 1/8") or a whole mm (at least 3 mm)', () => {
    expect([0.75, 0.625, 0.875, 0.5, 0.25].map((t) => autoLap(t, IMPERIAL))).toEqual([0.25, 0.1875, 0.3125, 0.1875, 0.125]);
    expect(autoLap(18 / 25.4, METRIC)).toBe(6 / 25.4);
    expect(autoLap(6 / 25.4, METRIC)).toBe(3 / 25.4);
  });

  it('Auto on the planner: 3/4" → 1/4", 5/8" → 3/16", 7/8" → 5/16", metric 18 mm → 6 mm; a typed lap is stored exactly', () => {
    const lapOf = (doc: SloydDocument) => [...new Set(DRAWER_IDS.flatMap((id) => dovetailsOf(part(doc, id)).map((d) => d.lap)))];
    expect(lapOf(halfBlindDrawer())).toEqual([0.25]);
    expect(lapOf(halfBlindDrawer({ tFB: 0.625 }))).toEqual([0.1875]);
    expect(lapOf(halfBlindDrawer({ tFB: 0.875 }))).toEqual([0.3125]);
    const mm = (v: number) => v / 25.4;
    const o = { h: mm(152), tS: mm(12), tFB: mm(18), iw: mm(300), id: mm(400) };
    const doc0 = docOf(drawerParts(o), { units: METRIC });
    expect(lapOf(applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, HB))))).toEqual([6 / 25.4]);
    const typed = halfBlindDrawer({}, { lap: 0.3 });
    expect(lapOf(typed)).toEqual([0.3]);
    expect(dovetailsOf(part(typed, 'l')).map((d) => d.depth)).toEqual([0.75 - 0.3, 0.75 - 0.3]);
  });

  it("the narrow probe judges the pins on the TRUE extent (tP − lap): a 1-1/2\" front at 1:4 takes 3 tails half-blind, 2 through", () => {
    // Side left's tails: X = 1.5 − 0.5 = 1; a tail at the baseline Te − 1/2 against a pin 1/4 + 1/2 (Te < 1-1/4 faults):
    // 4 tails (Te 1-3/16) fault, 3 (Te 1-2/3) do not. Through, X = 1-1/2 (Te < 1-3/4 faults): 3 fault, 2 (Te 2-5/8) do not.
    const [f, , l] = drawerParts({ tFB: 1.5 });
    const doc = docOf([f!, l!]);
    expect(autoLap(1.5, IMPERIAL)).toBe(0.5);
    expect(ok(dovetailPlan(doc, ['f', 'l'], { ...DEFAULTS, slope: 4 })).corners.map((c) => c.N)).toEqual([2]);
    const plan = ok(dovetailPlan(doc, ['f', 'l'], { ...HB, slope: 4 }));
    expect(plan.corners.map((c) => c.N)).toEqual([3]);
    allBuild(applyDovetails(doc, plan));
  });

  it('a typed lap that is not more than 0 (0, negative, NaN) refuses with the Lap field\'s parse sentence', () => {
    for (const lap of [0, -0.1, Number.NaN]) {
      expectRefusal(docOf(drawerParts()), DRAWER_IDS, DOVETAIL_LAP_PARSE, { joint: 'half-blind', lap });
    }
  });

  it('a typed lap at or past the pin part\'s thickness refuses with the lap sentence, naming it', () => {
    for (const lap of [0.75, 1]) {
      expectRefusal(docOf(drawerParts()), DRAWER_IDS, `Front is too thin for a ${formatLength(lap, IMPERIAL)} lap.`, { joint: 'half-blind', lap });
    }
  });

  it('a typed lap on an all-through action is ignored: no lap key anywhere, the same plan as without it', () => {
    const doc = docOf(drawerParts());
    for (const joint of ['through', 'keep'] as const) {
      const a = ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, joint, lap: 0.3 }));
      const b = ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS));
      const out = applyDovetails(doc, a);
      for (const id of DRAWER_IDS) expect(dovetailsOf(part(out, id)).every((d) => !('lap' in d))).toBe(true);
      expect(a.notes).toEqual(b.notes);
      expect(DRAWER_IDS.map((id) => noIds(part(out, id)))).toEqual(DRAWER_IDS.map((id) => noIds(part(applyDovetails(doc, b), id))));
    }
  });
});

describe('half-blind: the Joint option on a re-plan (spec §4, H3)', () => {
  const sizes = (doc: SloydDocument) => DRAWER_IDS.map((id) => [part(doc, id).length, ...part(doc, id).position]);

  it('keep with only a new slope: still half-blind, the same lap, the sides unchanged (Review Focus 1)', () => {
    const doc = halfBlindDrawer();
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, slope: 6 }));
    const out = applyDovetails(doc, plan);
    expect(sizes(out)).toEqual(sizes(doc));
    for (const id of DRAWER_IDS) expect(dovetailsOf(part(out, id)).map((d) => [d.slope, d.lap])).toEqual([[6, 0.25], [6, 0.25]]);
    expect(plan.notes).toEqual(['Dovetailed 4 corners, half-blind: 4 tails, 1:6, 1/4" lap.', 'Tails on Side left, Side right.']);
    allBuild(out);
  });

  it('keep on new corners: through, byte for byte the plan with no joint given', () => {
    const doc = docOf(drawerParts());
    const a = ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, joint: 'keep' }));
    const b = ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS));
    expect(a.notes).toEqual(b.notes);
    const strip = (p: DovetailPlan) => JSON.stringify([...p.parts].map(([id, x]) => [id, { ...x, dovetails: noIds(x) }]));
    expect(strip(a)).toBe(strip(b));
  });

  it('through on a half-blind drawer: the sides lengthen by exactly the lap, and no lap key is left', () => {
    const doc = halfBlindDrawer();
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, joint: 'through' }));
    const out = applyDovetails(doc, plan);
    // Each side end moves out by exactly the lap (two ends: the side is 2 × 1/4" longer).
    for (const id of ['l', 'r']) {
      const [a0, a1] = spanW(part(doc, id), 2);
      expect(spanW(part(out, id), 2)).toEqual([a0 - 0.25, a1 + 0.25]);
      expect(part(out, id).length).toBe(part(doc, id).length + 0.5);
    }
    for (const id of DRAWER_IDS) expect(dovetailsOf(part(out, id)).every((d) => !('lap' in d))).toBe(true);
    expect(plan.notes.slice(0, 1)).toEqual(['Dovetailed 4 corners: 4 tails, 1:8.']);
    allBuild(out);
    for (const [fb, s, box] of drawerCorners()) expectPartition(part(out, s), part(out, fb), box);
  });

  it('half-blind on a through drawer: Auto lap (no stored lap to keep); the sides shorten by it', () => {
    const doc0 = docOf(drawerParts());
    const doc = applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, DEFAULTS)));
    const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, HB)));
    for (const id of ['l', 'r']) expect(part(out, id).length).toBe(17);
    for (const id of DRAWER_IDS) expect(dovetailsOf(part(out, id)).map((d) => d.lap)).toEqual([0.25, 0.25]);
  });

  it('a re-plan with the pins part unchanged keeps a typed (non-Auto) stored lap', () => {
    const doc = halfBlindDrawer({}, { lap: 0.3 });
    for (const joint of ['keep', 'half-blind'] as const) {
      const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, joint, slope: 6 })));
      for (const id of DRAWER_IDS) expect(dovetailsOf(part(out, id)).map((d) => d.lap)).toEqual([0.3, 0.3]);
    }
  });

  it('Swap on a half-blind corner: the lap is re-chosen by Auto from the NEW pin part (a 1/2" side: 3/16")', () => {
    const doc = halfBlindDrawer();
    for (const joint of ['keep', 'half-blind'] as const) {
      const plan = ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, joint, swap: true }));
      expect(tailsOf(plan)).toEqual(['b', 'f']);
      const out = applyDovetails(doc, plan);
      for (const id of ['l', 'r']) {
        expect(dovetailsOf(part(out, id)).map((d) => [d.role, d.depth, d.lap])).toEqual([['pins', 0.75, 0.1875], ['pins', 0.75, 0.1875]]);
        expect(spanW(part(out, id), 2)).toEqual([0, 17.5]);
      }
      for (const id of ['f', 'b']) {
        expect(dovetailsOf(part(out, id)).map((d) => [d.role, d.depth, d.lap])).toEqual([['tails', 0.5 - 0.1875, 0.1875], ['tails', 0.5 - 0.1875, 0.1875]]);
        // Front and Back stop 3/16" inside the sides' outside faces (X 0 and 13, off the input fixture).
        expect(spanW(part(out, id), 0)).toEqual([0.1875, 13 - 0.1875]);
      }
      allBuild(out);
    }
  });

  it('Swap with a typed lap thicker than the new pin part refuses with the lap sentence, never too-short (Review Focus 4)', () => {
    const sentence = `Side left is too thin for a ${formatLength(0.6, IMPERIAL)} lap.`;
    expectRefusal(halfBlindDrawer(), DRAWER_IDS, sentence, { joint: 'keep', swap: true, lap: 0.6 });
    expectRefusal(docOf(drawerParts()), DRAWER_IDS, sentence, { joint: 'half-blind', swap: true, lap: 0.6 });
    // The lap is decided before any end moves (planCorners 3a), so before step 4's plain-stock test on another part.
    const featured = docOf(drawerParts().map((b) => (b.id === 'b' ? { ...b, tenons: [{ id: 'rt', end: 'max' as const, diameter: 0.25, length: 0.5 }] } : b)));
    expectRefusal(featured, DRAWER_IDS, sentence, { joint: 'half-blind', swap: true, lap: 0.6 });
    // Without Swap the 3/4" front takes it.
    expect(typeof dovetailPlan(halfBlindDrawer(), DRAWER_IDS, { ...DEFAULTS, lap: 0.6 })).toBe('object');
  });

  it("disagreeing ends under keep (spec §8): the PINS entry's lap decides", () => {
    // Front + Side left dovetailed through, then a lap written by hand on one entry only.
    const [f, , l] = drawerParts();
    const doc0 = docOf([f!, l!]);
    const through = applyDovetails(doc0, ok(dovetailPlan(doc0, ['f', 'l'], DEFAULTS)));
    // Every part here is a plain board (no Shape), so the stored part is the world part.
    const withLap = (doc: SloydDocument, id: string): SloydDocument => ({
      ...doc, boards: (doc.boards as Board[]).map((b) => (b.id === id ? { ...b, dovetails: dovetailsOf(b).map((d) => ({ ...d, lap: 0.25 })) } : b)),
    });
    const onPins = withLap(through, 'f');
    const a = applyDovetails(onPins, ok(dovetailPlan(onPins, ['f', 'l'], DEFAULTS)));
    for (const id of ['f', 'l']) expect(dovetailsOf(part(a, id)).map((d) => d.lap)).toEqual([0.25]);
    expect(part(a, 'l').length).toBe(part(through, 'l').length - 0.25);
    const onTails = withLap(through, 'l');
    const b = applyDovetails(onTails, ok(dovetailPlan(onTails, ['f', 'l'], DEFAULTS)));
    for (const id of ['f', 'l']) expect(dovetailsOf(part(b, id)).every((d) => !('lap' in d))).toBe(true);
    expect(part(b, 'l').length).toBe(part(through, 'l').length);
  });
});

describe('half-blind: linked parts (spec §6)', () => {
  it('linked mirror-twin sides: succeed, the Shape carries the lap, one cut-list row, the partition', () => {
    const parts = drawerParts();
    const l = parts.find((b) => b.id === 'l')!;
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board, mirrored: boolean): ShapedBoard =>
      ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });
    const doc = docOf(parts.map((b) => (b.id === 'l' ? user(b, false) : b.id === 'r' ? user(b, true) : b)) as Board[], { shapes: [shape] });
    const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, HB)));
    const shapes = out.shapes.filter((s) => out.boards.some((b) => (b as ShapedBoard).shape === s.id && (b.id === 'l' || b.id === 'r')));
    expect(shapes).toHaveLength(1);
    expect((shapes[0]!.dovetails ?? []).map((d) => [d.role, d.depth, d.lap])).toEqual([['tails', 0.5, 0.25], ['tails', 0.5, 0.25]]);
    const rows = buildCutList(flatDocument(out)).groups.flatMap((g) => g.rows);
    expect(rows.find((r) => r.names.includes('Side left'))!.names).toEqual(['Side left', 'Side right']);
    allBuild(out);
    for (const [fb, s, box, slab] of halfBlindCorners(0.25)) {
      expectPartition(part(out, s), part(out, fb), box);
      expectLapSlab(part(out, s), part(out, fb), slab);
    }
  });
});

describe('half-blind: the success notes (spec §4)', () => {
  it('one shared layout; a mix of kinds takes the per-corner form', () => {
    const doc0 = docOf(drawerParts());
    const plan = ok(dovetailPlan(doc0, ['f', 'l', 'r'], HB));
    expect(plan.notes[0]).toBe('Dovetailed 2 corners, half-blind: 4 tails, 1:8, 1/4" lap.');
    // The front corners half-blind already, the back ones new (through under keep).
    const doc = applyDovetails(doc0, plan);
    const mixed = ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS));
    expect(mixed.notes.slice(0, 5)).toEqual([
      'Dovetailed 4 corners:',
      'Front and Side left: 4 tails, 1:8, half-blind, 1/4" lap.',
      'Front and Side right: 4 tails, 1:8, half-blind, 1/4" lap.',
      'Back and Side left: 4 tails, 1:8.',
      'Back and Side right: 4 tails, 1:8.',
    ]);
    expect(mixed.corners.map((c) => c.lap)).toEqual([0.25, 0.25, null, null]);
  });
});

// ---- Lipped (lipped fronts spec §3.1, §4; Task 3) -----------------------------------------------------------------

const LIPPED: DovetailOptions = { ...DEFAULTS, joint: 'lipped' };
/** The lipped corner boxes of the drawer, off the INPUT fixture's outside faces (inv 23): `halfBlindCorners`' box and lap
 *  slab, and the end rabbet (the box's Y and Z, X the last `lip` of the front's or back's run past the side's outside face)
 *  and the lip (the slab's Y and Z on the same X span). */
function lippedCorners(lap: number, lip: number, o: DrawerOpts = {}): [string, string, WorldBox, WorldBox, WorldBox, WorldBox][] {
  return halfBlindCorners(lap, o).map(([fb, s, box, slab]) => {
    const [x0, x1] = [box.min[0], box.max[0]];
    const run: [number, number] = s === 'l' ? [x0 - lip, x0] : [x1, x1 + lip];
    const onRun = (b: WorldBox): WorldBox => ({ min: [run[0], b.min[1], b.min[2]], max: [run[1], b.max[1], b.max[2]] });
    return [fb, s, box, slab, onRun(box), onRun(slab)];
  });
}
const lippedDrawerDoc = (o: DrawerOpts = {}, opts: Partial<DovetailOptions> = {}) => {
  const doc0 = docOf(drawerParts(o));
  return applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, { ...LIPPED, ...opts })));
};
const expectLippedCorners = (out: SloydDocument, lap: number, lip: number) => {
  for (const [fb, s, box, slab, rabbet, lipBox] of lippedCorners(lap, lip)) {
    expectPartition(part(out, s), part(out, fb), box);
    expectLapSlab(part(out, s), part(out, fb), slab);
    expectLipRabbet(part(out, s), part(out, fb), rabbet, lipBox);
  }
};
const SWAP_LIP = 'Front has a lip, so it must keep the pins; to swap, run Half-blind first to take the lip off.';
const LIPS_DISAGREE = "Front's lipped corners must have the same lip, lap and lip edges; select both of its corners and run them together.";

describe('lipped: the run-out (spec §3.1)', () => {
  for (const rotation of [90, 270] as Rotation[]) {
    it(`sides turned ${rotation}°: the front runs 1/4" past each side (min side AND max side); the sides on the lap plane; the entries; the partition`, () => {
      const parts = drawerParts().map((b) => (b.id === 'l' || b.id === 'r' ? { ...b, rotation } : b));
      // Off the INPUT fixture: the sides' outside faces (X 0 and 13), the front's and back's outside faces (Z 0 and 17.5).
      const l = parts.find((b) => b.id === 'l')!;
      const r = parts.find((b) => b.id === 'r')!;
      const xMin = spanW(l, 0)[0] - 0.25;
      const xMax = spanW(r, 0)[1] + 0.25;
      const zMin = spanW(parts.find((b) => b.id === 'f')!, 2)[0] + 0.25;
      const zMax = spanW(parts.find((b) => b.id === 'b')!, 2)[1] - 0.25;
      const doc = docOf(parts);
      const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, LIPPED)));
      for (const id of ['f', 'b']) {
        const p = part(out, id);
        const [a, b] = spanW(p, 0);
        expect(a).toBe(xMin);   // the min side: the moving MIN face lands exactly 1/4" past Side left's outside face
        expect(b).toBe(xMax);   // the max side
        for (const d of dovetailsOf(p)) expect([d.role, d.depth, d.lap, d.lip]).toEqual(['pins', 0.5, 0.25, 0.25]);
      }
      for (const id of ['l', 'r']) {
        const [a, b] = spanW(part(out, id), 2);
        expect([a, b]).toEqual([zMin, zMax]);
        for (const d of dovetailsOf(part(out, id))) expect([d.role, d.depth, d.lap, d.lip]).toEqual(['tails', 0.5, 0.25, 0.25]);
      }
      allBuild(out);
      expectLippedCorners(out, 0.25, 0.25);
    });
  }

  it('the corner region of a lipped end is the last depth + lip: a hole in the sockets behind the shoulder refuses', () => {
    // Front's min end starts INSIDE Side left's slab (X 0.1); lipped, it runs out to X −1/4, so its sockets lie at world
    // X [0, 1/2] (local [1/4, 3/4]). A hole at world X 0.325–0.425 is in them (but not in the last `depth` alone, X < 1/4).
    const [f, , l] = drawerParts();
    const front: Board = { ...f!, length: 12.9, position: [0.1, 0, 0] };
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.1, depth: 0.25, along: 'length', alongFrom: 'min', station: 0.275, count: 1, pitch: 1, acrossFrom: 'min', inset: 2 };
    expectRefusal(docOf([{ ...front, holes: [row] }, l!]), ['f', 'l'], 'Front has a hole where the dovetails go — move or remove it first.', LIPPED);
    // Without the hole it plans, the front's end 1/4" past the side.
    const out = applyDovetails(docOf([front, l!]), ok(dovetailPlan(docOf([front, l!]), ['f', 'l'], LIPPED)));
    expect(spanW(part(out, 'f'), 0)).toEqual([-0.25, 13]);
  });
});

describe('lipped: the lip (spec §3.2, Global Constraints)', () => {
  const values = (doc: SloydDocument) => [...new Set(DRAWER_IDS.flatMap((id) => dovetailsOf(part(doc, id)).map((d) => `${d.lap}/${d.lip}`)))];

  it('autoLip: 1/4" imperial, 6 mm metric', () => {
    expect(autoLip(IMPERIAL)).toBe(0.25);
    expect(autoLip(METRIC)).toBe(6 / 25.4);
  });

  it('a typed lip is stored exactly; metric 18 mm: lip and lap each 6 mm (Review Focus 3)', () => {
    const typed = lippedDrawerDoc({}, { lip: 0.3 });
    expect(values(typed)).toEqual(['0.25/0.3']);
    expect(spanW(part(typed, 'f'), 0)).toEqual([-0.3, 13.3]);
    const mm = (v: number) => v / 25.4;
    const o = { h: mm(152), tS: mm(12), tFB: mm(18), iw: mm(300), id: mm(400) };
    const doc0 = docOf(drawerParts(o), { units: METRIC });
    const out = applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, LIPPED)));
    expect(values(out)).toEqual([`${6 / 25.4}/${6 / 25.4}`]);
    allBuild(out);
  });

  it('a typed lip that is not more than 0 (0, negative, NaN) refuses with the Lip field\'s parse sentence', () => {
    for (const lip of [0, -0.1, Number.NaN]) expectRefusal(docOf(drawerParts()), DRAWER_IDS, DOVETAIL_LIP_PARSE, { joint: 'lipped', lip });
    // The lap's refusals come first.
    expectRefusal(docOf(drawerParts()), DRAWER_IDS, DOVETAIL_LAP_PARSE, { joint: 'lipped', lip: 0, lap: 0 });
  });

  it('a typed lip on a corner that is not lipped is ignored: no lip key anywhere', () => {
    for (const joint of ['through', 'half-blind', 'keep'] as const) {
      const doc = docOf(drawerParts());
      const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, joint, lip: 0.3 })));
      for (const id of DRAWER_IDS) expect(dovetailsOf(part(out, id)).every((d) => !('lip' in d))).toBe(true);
    }
  });
});

describe('lipped: the Joint option on a re-plan (spec §3.1, §4)', () => {
  const sizes = (doc: SloydDocument) => DRAWER_IDS.map((id) => [part(doc, id).length, ...part(doc, id).position]);

  it('keep with only a new slope: still lipped, the same lip and lap, every size and position unchanged (Review Focus 1)', () => {
    const doc = lippedDrawerDoc();
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, slope: 6 }));
    const out = applyDovetails(doc, plan);
    const [a, b] = [sizes(out).flat(), sizes(doc).flat()];
    a.forEach((v, i) => expect(Math.abs(v - b[i]!)).toBeLessThanOrEqual(1e-9));
    for (const id of DRAWER_IDS) expect(dovetailsOf(part(out, id)).map((d) => [d.slope, d.lap, d.lip])).toEqual([[6, 0.25, 0.25], [6, 0.25, 0.25]]);
    expect(plan.notes.slice(0, 1)).toEqual(['Dovetailed 4 corners, lipped half-blind: 4 tails, 1:6, 1/4" lap, 1/4" lip on the ends.']);
    allBuild(out);
    expectLippedCorners(out, 0.25, 0.25);
  });

  it('a kept typed lip: keep and lipped re-plans keep a stored 0.3 lip', () => {
    const doc = lippedDrawerDoc({}, { lip: 0.3 });
    for (const joint of ['keep', 'lipped'] as const) {
      const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, joint, slope: 6 })));
      for (const id of DRAWER_IDS) expect(dovetailsOf(part(out, id)).map((d) => d.lip)).toEqual([0.3, 0.3]);
    }
  });

  it('half-blind on a lipped drawer: the front shortens by exactly 2 × 1/4", no lip key is left; lipped again restores the sizes (Review Focus 2)', () => {
    const doc = lippedDrawerDoc();
    const hb = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, HB)));
    for (const id of ['f', 'b']) {
      const [a0, a1] = spanW(part(doc, id), 0);
      expect(spanW(part(hb, id), 0)).toEqual([a0 + 0.25, a1 - 0.25]);
      expect(part(hb, id).length).toBe(part(doc, id).length - 0.5);
    }
    for (const id of DRAWER_IDS) {
      expect(dovetailsOf(part(hb, id)).every((d) => !('lip' in d))).toBe(true);
      expect(dovetailsOf(part(hb, id)).map((d) => d.lap)).toEqual([0.25, 0.25]);
    }
    allBuild(hb);
    for (const [fb, s, box, slab] of halfBlindCorners(0.25)) {
      expectPartition(part(hb, s), part(hb, fb), box);
      expectLapSlab(part(hb, s), part(hb, fb), slab);
    }
    const again = applyDovetails(hb, ok(dovetailPlan(hb, DRAWER_IDS, LIPPED)));
    expect(sizes(again)).toEqual(sizes(doc));
    expectLippedCorners(again, 0.25, 0.25);
  });

  it('through on a lipped drawer: every end back on the outside faces, no lap or lip key', () => {
    const doc = lippedDrawerDoc();
    const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, joint: 'through' })));
    for (const id of ['f', 'b']) expect(spanW(part(out, id), 0)).toEqual([0, 13]);
    for (const id of ['l', 'r']) expect(spanW(part(out, id), 2)).toEqual([0, 17.5]);
    for (const id of DRAWER_IDS) expect(dovetailsOf(part(out, id)).every((d) => !('lip' in d) && !('lap' in d))).toBe(true);
  });

  it('a front overhanging by hand (no STORED lip), with keep: not a corner', () => {
    // The lipped drawer with every lip key taken off: half-blind entries, the front still 1/4" past the side.
    const doc = lippedDrawerDoc();
    const stripped: SloydDocument = {
      ...doc, boards: (doc.boards as Board[]).map((b) => ({ ...b, dovetails: dovetailsOf(b).map(({ lip: _lip, ...d }) => d) })),
    };
    expectRefusal(stripped, ['f', 'l'], DOVETAIL_NO_CORNER);
  });
});

describe('lipped: Swap and agreement (spec §4)', () => {
  it('Swap on a lipped corner refuses with the Swap sentence under every Joint, the document unchanged', () => {
    const doc = lippedDrawerDoc();
    for (const joint of ['lipped', 'through', 'half-blind', 'keep'] as const) expectRefusal(doc, DRAWER_IDS, SWAP_LIP, { joint, swap: true });
  });

  it('Swap on NEW corners with lipped: the sides take the pins and the lip (Auto), the front and back the tails', () => {
    const doc = docOf(drawerParts());
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, { ...LIPPED, swap: true }));
    expect(tailsOf(plan)).toEqual(['b', 'f']);
    const out = applyDovetails(doc, plan);
    const lap = autoLap(0.5, IMPERIAL);
    for (const id of ['l', 'r']) {
      expect(dovetailsOf(part(out, id)).map((d) => [d.role, d.depth, d.lap, d.lip])).toEqual([['pins', 0.75, lap, 0.25], ['pins', 0.75, lap, 0.25]]);
      expect(spanW(part(out, id), 2)).toEqual([-0.25, 17.75]);
    }
    for (const id of ['f', 'b']) expect(spanW(part(out, id), 0)).toEqual([lap, 13 - lap]);
    allBuild(out);
  });

  it('disagreeing lips: Front + Side left only, a typed 3/8" lip on a drawer lipped 1/4" — the other corner is read from the store', () => {
    expectRefusal(lippedDrawerDoc(), ['f', 'l'], LIPS_DISAGREE, { lip: 0.375 });
    expectRefusal(lippedDrawerDoc(), ['f', 'l'], LIPS_DISAGREE, { joint: 'lipped', lap: 0.3 });
  });

  it('agreeing lips: every corner selected with a typed 3/8" lip plans, every entry 3/8"', () => {
    const doc = lippedDrawerDoc();
    const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, lip: 0.375 })));
    for (const id of DRAWER_IDS) expect(dovetailsOf(part(out, id)).map((d) => d.lip)).toEqual([0.375, 0.375]);
    expectLippedCorners(out, 0.25, 0.375);
  });

  it('a front lipped at one end and half-blind at the other is allowed (no two lipped entries)', () => {
    const doc = lippedDrawerDoc();
    const out = applyDovetails(doc, ok(dovetailPlan(doc, ['f', 'l'], HB)));
    expect(dovetailsOf(part(out, 'f')).map((d) => d.lip)).toEqual([undefined, 0.25]);
    allBuild(out);
  });
});

describe('lipped: a drawer-bottom groove through the front (Review Focus 4)', () => {
  // The front's inside face is its thickness max (world Z 0.75); the groove runs the whole length.
  const groove: Cut = { id: 'g', face: 'thickness', from: 'max', across: 'length', offset: 0.25, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
  /** The groove's world box (through `toWorld` of its clipped region's corners) and whether it runs end to end. */
  const grooveOf = (b: Board) => {
    const c = b.cuts.find((x) => x.id === 'g')!;
    const r = clippedRegion(b, c);
    const lo = toWorld(b, { length: r.length[0], width: r.width[0], thickness: r.thickness[0] });
    const hi = toWorld(b, { length: r.length[1], width: r.width[1], thickness: r.thickness[1] });
    return { through: r.length[0] === 0 && r.length[1] === b.length, y: [lo[1], hi[1]].sort(), z: [lo[2], hi[2]].sort() };
  };

  it('survives lipped, then half-blind, then lipped again: end to end, at the same world height and depth', () => {
    const doc0 = docOf(drawerParts().map((b) => (b.id === 'f' ? { ...b, cuts: [groove] } : b)));
    const want = grooveOf(part(doc0, 'f'));
    expect(want.through).toBe(true);
    const lipped = applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, LIPPED)));
    const hb = applyDovetails(lipped, ok(dovetailPlan(lipped, DRAWER_IDS, HB)));
    const again = applyDovetails(hb, ok(dovetailPlan(hb, DRAWER_IDS, LIPPED)));
    for (const doc of [lipped, hb, again]) expect(grooveOf(part(doc, 'f'))).toEqual(want);
    expect(part(lipped, 'f').length).toBe(13.5);
    expect(part(hb, 'f').length).toBe(13);
  });
});

describe('lipped: linked parts (spec §6)', () => {
  /** The drawer's sides linked to one Shape: Side right `mirrored` (the existing mirror twins), or, for the pins, UNMIRRORED
   *  at the opposite turn (270°; a mirrored side at the same turn taking the pins is refused, as for every kind). */
  const linked = (rightMirrored = true) => {
    const parts = drawerParts().map((b) => (b.id === 'r' && !rightMirrored ? { ...b, rotation: 270 as Rotation } : b));
    const l = parts.find((b) => b.id === 'l')!;
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board, mirrored: boolean): ShapedBoard =>
      ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });
    return docOf(parts.map((b) => (b.id === 'l' ? user(b, false) : b.id === 'r' ? user(b, rightMirrored) : b)) as Board[], { shapes: [shape] });
  };
  const sidesShape = (out: SloydDocument) => {
    const shapes = out.shapes.filter((s) => out.boards.some((b) => (b as ShapedBoard).shape === s.id && (b.id === 'l' || b.id === 'r')));
    expect(shapes).toHaveLength(1);
    return shapes[0]!;
  };

  it('linked mirror-twin sides (tails): succeed, the Shape carries the lip, the users resolve to the planned parts', () => {
    const doc = linked();
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, LIPPED));
    const out = applyDovetails(doc, plan);
    expect((sidesShape(out).dovetails ?? []).map((d) => [d.role, d.depth, d.lap, d.lip])).toEqual([['tails', 0.5, 0.25, 0.25], ['tails', 0.5, 0.25, 0.25]]);
    for (const id of ['l', 'r']) expect(part(out, id)).toEqual(plan.parts.get(id));
    allBuild(out);
    expectLippedCorners(out, 0.25, 0.25);
  });

  it('linked sides at 90° and 270° taking the PINS (Swap, new corners): the Shape replays the outset; one Shape, the users resolve to the planned parts', () => {
    const doc = linked(false);
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, { ...LIPPED, swap: true }));
    const out = applyDovetails(doc, plan);
    const lap = autoLap(0.5, IMPERIAL);
    expect((sidesShape(out).dovetails ?? []).map((d) => [d.role, d.depth, d.lap, d.lip])).toEqual([['pins', 0.75, lap, 0.25], ['pins', 0.75, lap, 0.25]]);
    expect(sidesShape(out).length).toBe(18);
    for (const id of ['l', 'r']) {
      expect(part(out, id)).toEqual(plan.parts.get(id));
      expect(spanW(part(out, id), 2)).toEqual([-0.25, 17.75]);
    }
    allBuild(out);
  });
});

describe('lipped: the linked signature carries the lip (spec §3.3)', () => {
  it('linked fronts taking the TAILS of two drawers whose sides hold different stored lips: the disagreement sentence', () => {
    // Two drawers 40" apart, the fronts linked; lipped with Swap (the sides take the pins and the lip, the fronts the tails).
    const a = drawerParts();
    const b = drawerParts().map((p) => ({ ...p, id: `${p.id}2`, name: `${p.name} 2`, position: [p.position[0] + 40, p.position[1], p.position[2]] as Vec }));
    const f = a.find((p) => p.id === 'f')!;
    const f2 = b.find((p) => p.id === 'f2')!;
    const shape: Shape = { id: 's3', ...sharedOf(f) };
    const user = (p: Board): ShapedBoard => ({ id: p.id, name: p.name, position: p.position, rotation: 0, shape: 's3' });
    const doc0 = docOf([...a.filter((p) => p !== f), ...b.filter((p) => p !== f2), user(f), user(f2)] as Board[], { shapes: [shape] });
    const ids = doc0.boards.map((x) => x.id);
    const doc = applyDovetails(doc0, ok(dovetailPlan(doc0, ids, { ...LIPPED, swap: true })));
    // The second drawer's sides edited by hand to a 0.3 lip (a loaded file): a keep re-plan gives the two linked fronts'
    // tails entries different lips, which only the kind's signature tells apart (a tails end's op carries no lip).
    const edited: SloydDocument = {
      ...doc, boards: (doc.boards as Board[]).map((x) => (x.id === 'l2' || x.id === 'r2' ? { ...x, dovetails: dovetailsOf(x).map((d) => ({ ...d, lip: 0.3 })) } : x)),
    };
    expectRefusal(edited, ids, 'These linked parts would need different dovetails: Front, Front 2.');
    // Unedited, the same keep re-plan plans.
    expect(typeof dovetailPlan(doc, ids, DEFAULTS)).toBe('object');
  });
});

describe('lipped: the success notes (spec §4)', () => {
  it('one shared layout; a mix with through corners takes the per-corner form', () => {
    const doc0 = docOf(drawerParts());
    const plan = ok(dovetailPlan(doc0, ['f', 'l', 'r'], LIPPED));
    expect(plan.notes[0]).toBe('Dovetailed 2 corners, lipped half-blind: 4 tails, 1:8, 1/4" lap, 1/4" lip on the ends.');
    expect(plan.corners.map((c) => [c.lap, c.lip])).toEqual([[0.25, 0.25], [0.25, 0.25]]);
    const doc = applyDovetails(doc0, plan);
    const mixed = ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS));
    expect(mixed.notes.slice(0, 5)).toEqual([
      'Dovetailed 4 corners:',
      'Front and Side left: 4 tails, 1:8, lipped half-blind, 1/4" lap, 1/4" lip on the ends.',
      'Front and Side right: 4 tails, 1:8, lipped half-blind, 1/4" lap, 1/4" lip on the ends.',
      'Back and Side left: 4 tails, 1:8.',
      'Back and Side right: 4 tails, 1:8.',
    ]);
    expect(mixed.corners.map((c) => c.lip)).toEqual([0.25, 0.25, null, null]);
  });
});

// ---- Lips on the edges (lipped fronts spec §3.5, §4; Task 9) -----------------------------------------------------

const LIPPED_TOP: DovetailOptions = { ...LIPPED, lipEdges: 'ends-top' };
const LIPPED_ALL: DovetailOptions = { ...LIPPED, lipEdges: 'all' };
const TOP_SENTENCE = (p: string) => `${p} has no top edge at this corner (the joint line isn't upright); choose All round or Ends only.`;
const MIXING = 'Front is lipped along its edges, so its dovetailed ends must all be lipped or none; select both of its corners to change them together.';
const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };
/** Every part's run size, J size and position, flat (the drawer's front and back run on length, the sides too; J is width). */
const allSizes = (doc: SloydDocument) => DRAWER_IDS.flatMap((id) => [part(doc, id).length, part(doc, id).width, ...part(doc, id).position]);
const expectSizesWithin = (a: SloydDocument, b: SloydDocument) => {
  const [x, y] = [allSizes(a), allSizes(b)];
  x.forEach((v, i) => expect(Math.abs(v - y[i]!)).toBeLessThanOrEqual(1e-9));
};
const topDrawer = (o: DrawerOpts = {}, opts: Partial<DovetailOptions> = {}) => lippedDrawerDoc(o, { lipEdges: 'ends-top', ...opts });
/** The world Y of a part's J (width) face `face`, through `toWorld`. */
const jFaceY = (b: Board, face: 'min' | 'max') => toWorld(b, { length: b.length / 2, width: face === 'min' ? 0 : b.width, thickness: 0 })[1]!;

describe('lips on the edges: Ends and top (spec §3.5)', () => {
  it('the front\'s top lands exactly 1/4" above the sides\' tops, its bottom stays on theirs; lipEdges is its world-top face', () => {
    const out = topDrawer();
    for (const id of ['f', 'b']) {
      const p = part(out, id);
      expect(spanW(p, 1)).toEqual([0, 6.25]);
      const pins = dovetailsOf(p);
      expect(pins.map((d) => [d.role, d.lip, d.lap])).toEqual([['pins', 0.25, 0.25], ['pins', 0.25, 0.25]]);
      // Read off the world, not `endFacing`: the face named is the one at world Y 6.25.
      for (const d of pins) expect(jFaceY(p, d.lipEdges as 'min' | 'max')).toBe(6.25);
    }
    for (const id of ['l', 'r']) {
      expect(spanW(part(out, id), 1)).toEqual([0, 6]);
      expect(dovetailsOf(part(out, id)).every((d) => !('lipEdges' in d))).toBe(true);
    }
    allBuild(out);
    expectLippedCorners(out, 0.25, 0.25);
  });

  it('the layout bounds sit within the sides\' J extent (world Y [0, 6])', () => {
    const out = topDrawer();
    const f = part(out, 'f');
    for (const d of dovetailsOf(f)) {
      const [j0, j1] = dovetailSpan(f, d);
      const ys = [j0, j1].map((j) => toWorld(f, { length: 0, width: j, thickness: 0 })[1]!);
      expect(ys).toEqual([0, 6]);
      const bounds = dovetailLayout(j1 - j0, d.count, d.slope, d.pin).bounds.map((x) => x + j0);
      for (const x of bounds) {
        const y = toWorld(f, { length: 0, width: x, thickness: 0 })[1]!;
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(6);
      }
    }
    // Auto's count reads the shared span: 6" / 1.5" = 4 tails (not 6.25" / 1.5").
    expect(dovetailsOf(f).map((d) => d.count)).toEqual([4, 4]);
  });

  it('Auto on a new corner of a top-lipped part reads its height less the STORED J lip (Ruling B): 5.2" gives 3 tails, not 5.45"\'s 4', () => {
    const doc0 = docOf(drawerParts({ h: 5.2 }));
    const one = applyDovetails(doc0, ok(dovetailPlan(doc0, ['f', 'l'], LIPPED_TOP)));
    expect(dovetailsOf(part(one, 'f')).map((d) => d.count)).toEqual([3]);
    const both = applyDovetails(one, ok(dovetailPlan(one, ['f', 'r'], LIPPED_TOP)));
    expect(dovetailsOf(part(both, 'f')).map((d) => d.count)).toEqual([3, 3]);
    allBuild(both);
  });

  it('the success note: on the ends and top', () => {
    const doc = docOf(drawerParts());
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, LIPPED_TOP));
    expect(plan.notes[0]).toBe('Dovetailed 4 corners, lipped half-blind: 4 tails, 1:8, 1/4" lap, 1/4" lip on the ends and top.');
  });

  it('a drawer-bottom groove through the front keeps its world place as the top grows (and shrinks back)', () => {
    const groove: Cut = { id: 'g', face: 'thickness', from: 'max', across: 'length', offset: 0.25, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
    const doc0 = docOf(drawerParts().map((b) => (b.id === 'f' ? { ...b, cuts: [groove] } : b)));
    const world = (doc: SloydDocument) => {
      const f = part(doc, 'f');
      const r = clippedRegion(f, f.cuts.find((c) => c.id === 'g')!);
      return [r.length[0] === 0 && r.length[1] === f.length, ...[r.width[0], r.width[1]].map((w) => toWorld(f, { length: 0, width: w, thickness: 0 })[1]!).sort()];
    };
    const want = world(doc0);
    const top = applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, LIPPED_TOP)));
    const all = applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, LIPPED_ALL)));
    const hb = applyDovetails(all, ok(dovetailPlan(all, DRAWER_IDS, HB)));
    for (const doc of [top, all, hb]) expect(world(doc)).toEqual(want);
  });
});

describe('lips on the edges: All round (spec §3.5, §10)', () => {
  it('the bottom lands 1/4" below the sides\' bottoms (below the floor); the checks pass all the same (pinned, spec §10)', () => {
    const doc = docOf(drawerParts());
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, LIPPED_ALL));
    expect(plan.notes[0]).toBe('Dovetailed 4 corners, lipped half-blind: 4 tails, 1:8, 1/4" lap, 1/4" lip all round.');
    const out = applyDovetails(doc, plan);
    for (const id of ['f', 'b']) {
      expect(spanW(part(out, id), 1)).toEqual([-0.25, 6.25]);
      expect(dovetailsOf(part(out, id)).map((d) => d.lipEdges)).toEqual(['both', 'both']);
    }
    allBuild(out);
    expectLippedCorners(out, 0.25, 0.25);
    expect(checkDesign(flatDocument(out), NO_LIMITS)).toEqual([]);
  });

  it('All round needs no direction: a corner whose J is world X plans, and the note reads all round', () => {
    const doc = docOf(lyingCorner());
    const plan = ok(dovetailPlan(doc, ['f', 'u'], LIPPED_ALL));
    expect(plan.notes[0]).toBe('Dovetailed 1 corner, lipped half-blind: 8 tails, 1:8, 1/4" lap, 1/4" lip all round.');
    // The joint line is level, so the J move is a change of width, not height (copy review 2026-11-01).
    expect(plan.notes.filter((n) => /wider|narrower|taller|shorter\./.test(n) && n.startsWith('Front'))).toEqual(['Front is now 1/2" wider.']);
    const out = applyDovetails(doc, plan);
    expect(spanW(part(out, 'f'), 0)).toEqual([-0.25, 12.25]);
    expect(spanW(part(out, 'u'), 0)).toEqual([0, 12]);
    allBuild(out);
  });
});

/** A corner whose joint line is world X: Front on edge (thickness on Z, width up), standing on Bottom (flat: thickness on
 *  Y, width along Z), both 12" along X. Bottom's run axis is Z (it ranks first, RUN_RANK), so it takes the tails and Front
 *  the pins. */
function lyingCorner(): Board[] {
  return [
    createBoard({ id: 'f', name: 'Front', posture: 'on-edge', rotation: 0, length: 12, width: 6, thickness: 0.75, position: [0, 0, 0] }),
    createBoard({ id: 'u', name: 'Bottom', posture: 'flat', rotation: 0, length: 12, width: 10, thickness: 0.75, position: [0, 0, 0] }),
  ];
}

describe('lips on the edges: the height line (final review)', () => {
  const notesOf = (doc: SloydDocument, opts: Partial<DovetailOptions>) => ok(dovetailPlan(doc, DRAWER_IDS, { ...LIPPED, ...opts })).notes;
  const lines = (notes: string[], name: string) => notes.filter((n) => n.startsWith(`${name} is now`));
  it('Ends and top: the front is 1/4" taller, right after its length line; All round: 1/2"', () => {
    const top = lines(notesOf(docOf(drawerParts()), { lipEdges: 'ends-top' }), 'Front');
    expect(top[0]).toMatch(/^Front is now .* longer\.$/);
    expect(top[1]).toBe('Front is now 1/4" taller.');
    expect(lines(notesOf(docOf(drawerParts()), { lipEdges: 'all' }), 'Front')[1]).toBe('Front is now 1/2" taller.');
    expect(lines(notesOf(docOf(drawerParts()), { lipEdges: 'ends' }), 'Front').some((n) => /taller|shorter/.test(n))).toBe(false);
  });
  it('converting to Half-blind brings it back: shorter', () => {
    const doc = topDrawer();
    expect(lines(ok(dovetailPlan(doc, DRAWER_IDS, HB)).notes, 'Front')).toContain('Front is now 1/4" shorter.');
  });
  it('a through / half-blind run reports no height', () => {
    for (const joint of ['through', 'half-blind'] as const) {
      // (a half-blind run's sides get a length 'shorter' line; the height lines are the 'taller' ones, and none ends 'shorter' on Front/Back)
      expect(notesOf(docOf(drawerParts()), { joint }).some((n) => /taller/.test(n) || /^(Front|Back) is now .* shorter/.test(n))).toBe(false);
    }
  });
});

describe('lips on the edges: converting (spec §3.5 L4; Review Focus 1, 2)', () => {
  it('keep with only a new slope: the edges kept, no size or position moves by more than 1e-9 (Review Focus 1)', () => {
    for (const opts of [{}, { lipEdges: 'all' as const }]) {
      const doc = topDrawer({}, opts);
      const plan = ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, slope: 6, lipEdges: 'ends' }));
      const out = applyDovetails(doc, plan);
      expectSizesWithin(out, doc);
      for (const id of DRAWER_IDS) {
        expect(dovetailsOf(part(out, id)).map((d) => [d.slope, d.lip, d.lipEdges])).toEqual(dovetailsOf(part(doc, id)).map((d) => [6, d.lip, d.lipEdges]));
      }
      allBuild(out);
    }
  });

  it('half-blind returns the top and the ends exactly to the sides\' faces, no lip or lipEdges key; Lipped again restores the sizes (Review Focus 2)', () => {
    for (const opts of [{}, { lipEdges: 'all' as const }]) {
      const doc = topDrawer({}, opts);
      const hb = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, HB)));
      for (const id of ['f', 'b']) {
        expect(spanW(part(hb, id), 0)).toEqual([0, 13]);
        expect(spanW(part(hb, id), 1)).toEqual([0, 6]);
      }
      for (const id of DRAWER_IDS) expect(dovetailsOf(part(hb, id)).every((d) => !('lip' in d) && !('lipEdges' in d) && d.lap === 0.25)).toBe(true);
      allBuild(hb);
      const again = applyDovetails(hb, ok(dovetailPlan(hb, DRAWER_IDS, { ...LIPPED, lipEdges: opts.lipEdges ?? 'ends-top' })));
      expect(allSizes(again)).toEqual(allSizes(doc));
    }
  });

  it('Ends only on a top-lipped front trims the top back; the lip stays on the ends', () => {
    const doc = topDrawer();
    const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, { ...LIPPED, lipEdges: 'ends' })));
    for (const id of ['f', 'b']) {
      expect(spanW(part(out, id), 1)).toEqual([0, 6]);
      expect(spanW(part(out, id), 0)).toEqual([-0.25, 13.25]);
      expect(dovetailsOf(part(out, id)).every((d) => d.lip === 0.25 && !('lipEdges' in d))).toBe(true);
    }
    allBuild(out);
    expectLippedCorners(out, 0.25, 0.25);
  });

  it('through on a top-lipped drawer: the ends and the top back on the sides\' faces', () => {
    const doc = topDrawer();
    const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, joint: 'through' })));
    for (const id of ['f', 'b']) expect([spanW(part(out, id), 0), spanW(part(out, id), 1)]).toEqual([[0, 13], [0, 6]]);
  });
});

describe('lips on the edges: refusals (each leaves the document unchanged)', () => {
  it('half-blind + Swap and through + Swap on a top-lipped drawer: the Swap sentence', () => {
    const doc = topDrawer();
    for (const joint of ['half-blind', 'through'] as const) expectRefusal(doc, DRAWER_IDS, SWAP_LIP, { joint, swap: true });
  });

  it('Ends and top on a corner whose J is world X: the top sentence naming the pin part', () => {
    expectRefusal(docOf(lyingCorner()), ['f', 'u'], TOP_SENTENCE('Front'), LIPPED_TOP);
    // Ends only plans there.
    expect(typeof dovetailPlan(docOf(lyingCorner()), ['f', 'u'], { ...LIPPED, lipEdges: 'ends' })).toBe('object');
  });

  it('a J-lipped front whose other end would be half-blind (or through): the mixing sentence', () => {
    expectRefusal(topDrawer(), ['f', 'l'], MIXING, HB);
    expectRefusal(topDrawer(), ['f', 'l'], MIXING, { joint: 'through' });
    // A front lipped at one end, its other end new: the new corner through (keep) beside a J lip refuses too.
    const one = applyDovetails(docOf(drawerParts()), ok(dovetailPlan(docOf(drawerParts()), ['f', 'l'], LIPPED_TOP)));
    expectRefusal(one, ['f', 'r'], MIXING);
    // Lipped there with the same edges plans, and the top is unchanged.
    const both = applyDovetails(one, ok(dovetailPlan(one, ['f', 'r'], LIPPED_TOP)));
    expect(spanW(part(both, 'f'), 1)).toEqual([0, 6.25]);
    allBuild(both);
  });

  it('edges differing between the front\'s two corners: the disagree sentence', () => {
    expectRefusal(topDrawer(), ['f', 'l'], LIPS_DISAGREE, LIPPED_ALL);
    expectRefusal(topDrawer(), ['f', 'l'], LIPS_DISAGREE, { ...LIPPED, lipEdges: 'ends' });
  });
});

describe('lips on the edges: the heights test (spec §3.5)', () => {
  it('a top-lipped front re-plans (its STORED J lip is subtracted); a front made 1/4" taller by hand is an uneven corner (fu 485)', () => {
    const doc = topDrawer();
    expect(typeof dovetailPlan(doc, DRAWER_IDS, DEFAULTS)).toBe('object');
    // New top lips on a taller front refuse, the document untouched (uneven corners spec §3.5).
    const taller = docOf(drawerParts().map((b) => (b.id === 'f' ? { ...b, width: 6.25 } : b)));
    expectRefusal(taller, ['f', 'l'], "Front stands past Side left along the joint; for lips on its top or bottom, make it Side left's height first, or choose Ends only.", LIPPED_TOP);
    // The top-lipped drawer with its lipEdges taken off (an ends-only lip stored, the Front and Back still 6.25 tall): Ends only
    // on a taller front plans (spec §3.5), the 1/4" left plain above the joint.
    const stripped: SloydDocument = {
      ...doc, boards: (doc.boards as Board[]).map((b) => ({ ...b, dovetails: dovetailsOf(b).map(({ lipEdges: _e, ...d }) => d) })),
    };
    const out = applyDovetails(stripped, ok(dovetailPlan(stripped, DRAWER_IDS, DEFAULTS)));
    for (const id of ['f', 'b']) expect(dovetailsOf(part(out, id)).map((d) => [d.lip, d.plainMax, d.plainMin])).toEqual([[0.25, 0.25, undefined], [0.25, 0.25, undefined]]);
    allBuild(out);
  });
});

describe('lips on the edges: linked parts (spec §6)', () => {
  it('linked mirror-twin sides: a top-lipped run succeeds, the users resolve to the planned parts', () => {
    const parts = drawerParts();
    const l = parts.find((b) => b.id === 'l')!;
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board, mirrored: boolean): ShapedBoard =>
      ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });
    const doc = docOf(parts.map((b) => (b.id === 'l' ? user(b, false) : b.id === 'r' ? user(b, true) : b)) as Board[], { shapes: [shape] });
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, LIPPED_TOP));
    const out = applyDovetails(doc, plan);
    for (const id of ['l', 'r']) expect(part(out, id)).toEqual(plan.parts.get(id));
    for (const id of ['f', 'b']) expect(spanW(part(out, id), 1)).toEqual([0, 6.25]);
    allBuild(out);
    expectLippedCorners(out, 0.25, 0.25);
  });

  it('Shape-linked fronts of two drawers re-plan; the Shape carries lip and lipEdges, its J size the lipped one', () => {
    const a = drawerParts();
    const b = drawerParts().map((p) => ({ ...p, id: `${p.id}2`, name: `${p.name} 2`, position: [p.position[0] + 40, p.position[1], p.position[2]] as Vec }));
    const f = a.find((p) => p.id === 'f')!;
    const f2 = b.find((p) => p.id === 'f2')!;
    const shape: Shape = { id: 's3', ...sharedOf(f) };
    const user = (p: Board): ShapedBoard => ({ id: p.id, name: p.name, position: p.position, rotation: 0, shape: 's3' });
    const doc0 = docOf([...a.filter((p) => p !== f), ...b.filter((p) => p !== f2), user(f), user(f2)] as Board[], { shapes: [shape] });
    const ids = doc0.boards.map((x) => x.id);
    const front = (doc: SloydDocument) => doc.shapes.find((s) => doc.boards.some((x) => x.id === 'f' && (x as ShapedBoard).shape === s.id))!;
    const plan = ok(dovetailPlan(doc0, ids, LIPPED_TOP));
    const out = applyDovetails(doc0, plan);
    const s = front(out);
    expect(out.boards.find((x) => x.id === 'f2')).toMatchObject({ shape: s.id });
    expect((s.dovetails ?? []).map((d) => [d.role, d.lip, d.lipEdges])).toEqual([['pins', 0.25, 'max'], ['pins', 0.25, 'max']]);
    expect(s.width).toBe(6.25);
    for (const id of ['f', 'f2']) {
      expect(part(out, id)).toEqual(plan.parts.get(id));
      expect(spanW(part(out, id), 1)).toEqual([0, 6.25]);
    }
    allBuild(out);
    // The re-plan (keep, a new slope) keeps it all.
    const again = applyDovetails(out, ok(dovetailPlan(out, ids, { ...DEFAULTS, slope: 6 })));
    expect((front(again).dovetails ?? []).map((d) => [d.slope, d.lipEdges])).toEqual([[6, 'max'], [6, 'max']]);
    expect(front(again).width).toBe(6.25);
  });
});

describe('lips on the edges: fix round 1 (the J move at 1e-9; the J strips judged)', () => {
  it('a side an ulp off on J (a moved group\'s delta): the J moves compare at 1e-9, the action plans, the top lands on the first side\'s top + lip', () => {
    const ulp = 0.1 + 0.2 - 0.3;
    expect(ulp).not.toBe(0);
    const parts = drawerParts().map((b) => (b.id === 'r' ? { ...b, position: [b.position[0], ulp, b.position[2]] as Vec } : b));
    const doc = docOf(parts);
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, LIPPED_TOP));
    const out = applyDovetails(doc, plan);
    const top = spanW(part(doc, 'l'), 1)[1] + 0.25;
    for (const id of ['f', 'b']) expect(Math.abs(spanW(part(out, id), 1)[1] - top)).toBeLessThanOrEqual(1e-9);
    allBuild(out);
  });

  it('a groove on the front\'s inside face running out at its top: the cut sentence (resizeEnd would run it into the lip)', () => {
    const groove: Cut = { id: 'v', face: 'thickness', from: 'max', across: 'width', offset: 6, width: 0.25, depth: 0.25, stopMin: 1, stopMax: 0 };
    const doc = docOf(drawerParts().map((b) => (b.id === 'f' ? { ...b, cuts: [groove] } : b)));
    expectRefusal(doc, DRAWER_IDS, 'Front has a cut where the dovetails go — remove it first.', LIPPED_TOP);
    // Ends only leaves the top where it is: it plans.
    expect(typeof dovetailPlan(doc, DRAWER_IDS, { ...LIPPED, lipEdges: 'ends' })).toBe('object');
  });

  it('a hole bored into the front\'s top edge: the hole sentence', () => {
    const row: HoleRow = { id: 'h', face: 'width', from: 'max', diameter: 0.25, depth: 1, along: 'length', alongFrom: 'min', station: 6, count: 1, pitch: 1, acrossFrom: 'min', inset: 0.375 };
    const doc = docOf(drawerParts().map((b) => (b.id === 'f' ? { ...b, holes: [row] } : b)));
    expectRefusal(doc, DRAWER_IDS, 'Front has a hole where the dovetails go — move or remove it first.', LIPPED_TOP);
    expect(typeof dovetailPlan(doc, DRAWER_IDS, { ...LIPPED, lipEdges: 'ends' })).toBe('object');
  });

  it('a drawer-bottom groove near the bottom, Ends and top: plans (the strip is the top\'s only)', () => {
    const groove: Cut = { id: 'g', face: 'thickness', from: 'max', across: 'length', offset: 0.25, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
    const doc = docOf(drawerParts().map((b) => (b.id === 'f' ? { ...b, cuts: [groove] } : b)));
    allBuild(applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, LIPPED_TOP))));
    // All round puts a strip at the bottom too: that groove (Y [1/4, 1/2]) is clear of [−1/4, 0], so it plans as well.
    expect(typeof dovetailPlan(doc, DRAWER_IDS, LIPPED_ALL)).toBe('object');
  });
});

describe('lips on the edges: a Shape mirrored along J (the flips.j branches; fix round 1)', () => {
  /**
   * Two lying corners (`lyingCorner`: J is world X, the Front's length; `mirrorDim` of an on-edge part at turn 0 is its
   * length, so a mirrored Front is mirrored ALONG J), 40" apart on Z. Each Front lipped on its ends, then its length grown
   * 1/4" and `lipEdges` written BY HAND: one stored edge on a horizontal J (a top-lipped front since laid on its back, or a
   * loaded file). The Fronts share one Shape, `lipEdges: 'max'` Shape-local. `mirrored` lists which users are mirrored: a
   * mirrored user's lip resolves to its world-min end, so its Front sits 1/4" further toward world X min.
   * The Shape carries a stopped dado `offset` 3" from its local length min (clear of every zone), so the J replay's side shows.
   */
  const linkedLying = (mirrored: [boolean, boolean]) => {
    const dado: Cut = { id: 'd', face: 'thickness', from: 'max', across: 'width', offset: 3, width: 0.25, depth: 0.1, stopMin: 2, stopMax: 2 };
    const at = (dz: number, sfx: string) => lyingCorner().map((b) => ({ ...b, id: `${b.id}${sfx}`, name: `${b.name}${sfx ? ' 2' : ''}`, position: [0, 0, dz] as Vec }));
    const raw = docOf([...at(0, ''), ...at(40, '2')]);
    const lipped = applyDovetails(raw, ok(dovetailPlan(raw, raw.boards.map((b) => b.id), { ...LIPPED, lipEdges: 'ends' })));
    const f = part(lipped, 'f');
    expect(endFacing(f, 0, 1)).toBe('max');
    const shapeBoard: Board = { ...f, length: f.length + 0.25, cuts: [dado], dovetails: dovetailsOf(f).map((d) => ({ ...d, lipEdges: 'max' as const })) };
    const shape: Shape = { id: 'sf', ...sharedOf(shapeBoard) };
    const user = (id: string, name: string, z: number, m: boolean): ShapedBoard => ({
      id, name, position: [m ? -0.25 : 0, f.position[1], z], rotation: 0, shape: 'sf', ...(m ? { mirrored: true as const } : {}),
    });
    const others = (lipped.boards as Board[]).filter((b) => b.id === 'u' || b.id === 'u2');
    return docOf([...others, user('f', 'Front', 0, mirrored[0]), user('f2', 'Front 2', 40, mirrored[1])] as Board[], { shapes: [shape] });
  };
  const IDS = ['f', 'u', 'f2', 'u2'];
  const shapeOf = (doc: SloydDocument) => doc.shapes.find((s) => doc.boards.some((b) => b.id === 'f' && (b as ShapedBoard).shape === s.id))!;
  /** The dado's world X span on a Front. */
  const dadoX = (b: Board) => {
    const r = clippedRegion(b, b.cuts.find((c) => c.id === 'd')!);
    return [r.length[0], r.length[1]].map((u) => toWorld(b, { length: u, width: 3, thickness: 0 })[0]!).sort((p, q) => p - q);
  };

  it('the fixture: each Front lipped at the world end its resolved edge names, every dovetail builds, the J faces 1/4" past Bottom', () => {
    for (const m of [[false, true], [true, true]] as [boolean, boolean][]) {
      const doc = linkedLying(m);
      allBuild(doc);
      for (const [id, mm] of [['f', m[0]], ['f2', m[1]]] as const) {
        const p = part(doc, id);
        expect(spanW(p, 0)).toEqual(mm ? [-0.25, 12] : [0, 12.25]);
        expect(dovetailsOf(p).map((d) => d.lipEdges)).toEqual(mm ? ['min'] : ['max']);
      }
    }
  });

  it('one user mirrored along J, keep with a new slope: the signature reads both users\' edges Shape-local (flips.j), so it plans; nothing moves', () => {
    const doc = linkedLying([false, true]);
    const out = applyDovetails(doc, ok(dovetailPlan(doc, IDS, { ...DEFAULTS, slope: 6 })));
    expect((shapeOf(out).dovetails ?? []).map((d) => [d.slope, d.lipEdges])).toEqual([[6, 'max']]);
    for (const id of ['f', 'f2']) {
      expect([spanW(part(out, id), 0), part(out, id).length]).toEqual([spanW(part(doc, id), 0), 12.25]);
      expect(dadoX(part(out, id))).toEqual(dadoX(part(doc, id)));
    }
    allBuild(out);
  });

  it('every user mirrored along J: keep writes the Shape\'s edges Shape-local (addAt\'s flips.j); Ends only replays the J trim on the Shape\'s own board on the flipped side (the dado stays put)', () => {
    const doc = linkedLying([true, true]);
    const kept = applyDovetails(doc, ok(dovetailPlan(doc, IDS, { ...DEFAULTS, slope: 6 })));
    expect((shapeOf(kept).dovetails ?? []).map((d) => d.lipEdges)).toEqual(['max']);
    allBuild(kept);
    const trimmed = applyDovetails(doc, ok(dovetailPlan(doc, IDS, { ...LIPPED, lipEdges: 'ends' })));
    expect(shapeOf(trimmed).length).toBe(12);
    for (const id of ['f', 'f2']) {
      expect(spanW(part(trimmed, id), 0)).toEqual([0, 12]);
      expect(dovetailsOf(part(trimmed, id)).every((d) => !('lipEdges' in d))).toBe(true);
      expect(dadoX(part(trimmed, id))).toEqual(dadoX(part(doc, id)));
    }
    allBuild(trimmed);
  });
});

describe('the J-move note names height only on an upright joint line (copy review 2026-11-01)', () => {
  it('upright: taller / shorter; level: wider / narrower', () => {
    expect(dovetailHeightLine('Front', 0.25, IMPERIAL, true)).toBe('Front is now 1/4" taller.');
    expect(dovetailHeightLine('Front', -0.25, IMPERIAL, true)).toBe('Front is now 1/4" shorter.');
    expect(dovetailHeightLine('Front', 0.5, IMPERIAL, false)).toBe('Front is now 1/2" wider.');
    expect(dovetailHeightLine('Front', -0.5, IMPERIAL, false)).toBe('Front is now 1/2" narrower.');
  });
});

describe('uneven corners (fu 485; uneven corners spec §3.1, §3.2, §3.4): through dovetails over the shared span', () => {
  // A drawer in 3/4" stock (sides along Z, Front/Back along X), the sides 6" tall; every expectation is read off the INPUTS.
  const O = { tS: 0.75 };
  const H = 6;
  /** The drawer with each named part patched. */
  const drawerWith = (patch: Record<string, Partial<Board>>, o: DrawerOpts = O) =>
    docOf(drawerParts(o).map((b) => (patch[b.id] ? { ...b, ...patch[b.id] } : b)));
  /** The Front `below` lower and `above` higher than the sides (on edge, its width up Y). */
  const frontTaller = (below: number, above: number) =>
    drawerWith({ f: { width: H + below + above, position: [0.75, 0 - below, 0] } });
  /**
   * The margin keys an entry along `dim` of `b` must carry for world `below` / `above` on world axis `J`, read through
   * `toWorld` (never `endFacing`): the key at the part's own J min takes the margin on whichever world side local J = 0 lies.
   */
  const marginsFor = (b: Board, dim: Dovetail['dim'], J: number, below: number, above: number) => {
    const jd = dim === 'length' ? 'width' : 'length';
    const at = (u: number) => toWorld(b, { length: b.length / 2, width: b.width / 2, thickness: 0, [jd]: u })[J]!;
    const [mn, mx] = at(0) < at(b[jd]) ? [below, above] : [above, below];
    return { ...(mn > 1e-9 ? { plainMin: mn } : {}), ...(mx > 1e-9 ? { plainMax: mx } : {}) };
  };
  /** An entry's margin keys only (absent keys absent). */
  const keysOf = (d: Dovetail) => ({
    ...('plainMin' in d ? { plainMin: d.plainMin } : {}), ...('plainMax' in d ? { plainMax: d.plainMax } : {}),
  });
  const noMargins = (b: Board) => dovetailsOf(b).every((d) => !('plainMin' in d) && !('plainMax' in d));
  /** Every built socket corner of `b`'s entries, in world J, inside `[lo, hi]` (1e-9). */
  const cornersWithin = (b: Board, J: number, lo: number, hi: number) => {
    const js = builtDovetails(b).flatMap((d) => dovetailCorners(b, d).map((p) => toWorld(b, p)[J]!));
    expect(js.length).toBeGreaterThan(0);
    for (const j of js) {
      expect(j).toBeGreaterThanOrEqual(lo - 1e-9);
      expect(j).toBeLessThanOrEqual(hi + 1e-9);
    }
    return js;
  };
  const corners = drawerCorners(O);

  it('a Front 1" taller above: plans; the Front\'s pins carry the margin on the right key, the sides none; Auto over the sides\' 6"; the partition', () => {
    const doc = frontTaller(0, 1);
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS));
    expect(plan.corners.map((c) => c.N)).toEqual([autoTailCount(H, IMPERIAL), autoTailCount(H, IMPERIAL), 4, 4]);
    expect(tailsOf(plan)).toEqual(['l', 'r']);
    const out = applyDovetails(doc, plan);
    const f = part(out, 'f');
    expect(dovetailsOf(f).map((d) => d.role)).toEqual(['pins', 'pins']);
    for (const d of dovetailsOf(f)) expect(keysOf(d)).toEqual(marginsFor(part(doc, 'f'), 'length', 1, 0, 1));
    expect(marginsFor(part(doc, 'f'), 'length', 1, 0, 1)).toEqual({ plainMax: 1 });
    for (const id of ['l', 'r', 'b']) expect(noMargins(part(out, id))).toBe(true);
    // The Front is unmoved on J: 7" from world Y 0.
    expect(spanW(f, 1)).toEqual([0, 7]);
    allBuild(out);
    for (const [fb, s, box] of corners) expectPartition(part(out, s), part(out, fb), box);
    cornersWithin(f, 1, 0, H);
    // The notes: the jointed lines, then one plain line per uneven corner (corner order), then the lengths.
    expect(plan.notes).toEqual([
      'Dovetailed 4 corners: 4 tails, 1:8.',
      'Tails on Side left, Side right.',
      'Front runs 1" past Side left above the joint; that wood is left plain.',
      'Front runs 1" past Side right above the joint; that wood is left plain.',
      'Front is now 1-1/2" longer.',
      'Back is now 1-1/2" longer.',
    ]);
  });

  it('selection order: the Front first or a side first gives the same plan (Review Focus 1)', () => {
    const doc = frontTaller(0, 1);
    const view = (ids: string[]) => {
      const plan = ok(dovetailPlan(doc, ids, DEFAULTS));
      const out = applyDovetails(doc, plan);
      return {
        N: plan.corners.map((c) => c.N).sort(), tails: tailsOf(plan), notes: [...plan.notes].sort(),
        parts: DRAWER_IDS.map((id) => { const b = part(out, id); return [b.position, b.length, b.width, noIds(b)]; }),
      };
    };
    expect(view(['l', 'f'])).toEqual(view(['f', 'l']));
    expect(view(['l', 'f']).N).toEqual([autoTailCount(H, IMPERIAL)]);
    expect(view(['l', 'r', 'f', 'b'])).toEqual(view(DRAWER_IDS));
  });

  it('taller below (1/2"), and both (1/2", 1"): the margins on the right keys', () => {
    for (const [below, above] of [[0.5, 0], [0.5, 1]] as const) {
      const doc = frontTaller(below, above);
      const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS)));
      const want = marginsFor(part(doc, 'f'), 'length', 1, below, above);
      expect(Object.keys(want).length).toBe(above > 0 ? 2 : 1);
      for (const d of dovetailsOf(part(out, 'f'))) expect(keysOf(d)).toEqual(want);
      expect(spanW(part(out, 'f'), 1)).toEqual([-below, H + above]);
      allBuild(out);
      for (const [fb, s, box] of corners) expectPartition(part(out, s), part(out, fb), box);
      cornersWithin(part(out, 'f'), 1, 0, H);
      expect(ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS)).notes.slice(2, 4)).toEqual(['Side left', 'Side right'].map((s) => (above > 0
        ? `Front runs 1/2" past ${s} below the joint and 1" above it; that wood is left plain.`
        : `Front runs 1/2" past ${s} below the joint; that wood is left plain.`)));
    }
  });

  it('the tails taller (Side left 1" taller than the Front and Back, through): plans, the side\'s tails carry the margin', () => {
    const doc = drawerWith({ l: { width: H + 1 } });
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS));
    expect(tailsOf(plan)).toEqual(['l', 'r']);
    const out = applyDovetails(doc, plan);
    const l = part(out, 'l');
    expect(dovetailsOf(l).map((d) => d.role)).toEqual(['tails', 'tails']);
    for (const d of dovetailsOf(l)) expect(keysOf(d)).toEqual(marginsFor(part(doc, 'l'), d.dim, 1, 0, 1));
    expect(Object.keys(marginsFor(part(doc, 'l'), 'length', 1, 0, 1))).toHaveLength(1);
    for (const id of ['f', 'b', 'r']) expect(noMargins(part(out, id))).toBe(true);
    allBuild(out);
    for (const [fb, s, box] of corners) expectPartition(part(out, s), part(out, fb), box);
    cornersWithin(l, 1, 0, H);
    expect(plan.notes).toContain('Side left runs 1" past Front above the joint; that wood is left plain.');
    expect(plan.notes).toContain('Side left runs 1" past Back above the joint; that wood is left plain.');
  });

  it('staggered (the Front up 1/2", Side left down 1/2"): the staggered sentence, the document untouched', () => {
    const doc = drawerWith({ f: { position: [0.75, 0.5, 0] }, l: { position: [0, -0.5, 0] } });
    expectRefusal(doc, DRAWER_IDS, 'Front and Side left each run past the other along the joint; one of them has to cover the other\'s whole height.');
    expect(dovetailStaggered('A', 'B')).toBe('A and B each run past the other along the joint; one of them has to cover the other\'s whole height.');
  });

  it('within 1e-9 (the Front 1e-12 taller): an even corner, no margin keys, no plain line', () => {
    const doc = drawerWith({ f: { width: H + 1e-12 } });
    const plan = ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS));
    const out = applyDovetails(doc, plan);
    for (const id of DRAWER_IDS) expect(noMargins(part(out, id))).toBe(true);
    expect(plan.notes.some((n) => n.includes('plain'))).toBe(false);
    allBuild(out);
  });

  it('re-plan: As they are keeps the count and slope and re-derives the margins; a side grown 1/2" leaves 1/2" less; sides as tall as the Front, none (Review Focus 2)', () => {
    const doc0 = frontTaller(0, 1);
    const doc = applyDovetails(doc0, ok(dovetailPlan(doc0, DRAWER_IDS, { ...DEFAULTS, count: 3, slope: 6 })));
    const again = ok(dovetailPlan(doc, DRAWER_IDS, { ...DEFAULTS, slope: 6 }));
    expect(again.corners.map((c) => [c.N, c.s])).toEqual([[3, 6], [3, 6], [3, 6], [3, 6]]);
    const out = applyDovetails(doc, again);
    for (const d of dovetailsOf(part(out, 'f'))) expect(keysOf(d)).toEqual({ plainMax: 1 });
    expect(noIds(part(out, 'f'))).toEqual(noIds(part(doc, 'f')));
    allBuild(out);
    // Both sides grown 1/2" on top, by hand (their stored tails stretch with them): the margin re-planned to 1/2".
    const grow = (d: SloydDocument, w: number, back = false): SloydDocument => ({
      ...d, boards: (d.boards as Board[]).map((b) => (b.id === 'l' || b.id === 'r' || (back && b.id === 'b') ? { ...b, width: w } : b)),
    });
    const grown = grow(out, H + 0.5);
    const g = applyDovetails(grown, ok(dovetailPlan(grown, DRAWER_IDS, { ...DEFAULTS, slope: 6 })));
    for (const d of dovetailsOf(part(g, 'f'))) expect(keysOf(d)).toEqual({ plainMax: 0.5 });
    expect(dovetailsOf(part(g, 'f')).every((d) => d.count === 3)).toBe(true);
    allBuild(g);
    // The Front's corners over the sides' 6 1/2"; the Back's (now uneven too: the sides are Hi, their tails plain above) over
    // the Back's 6".
    for (const [fb, s, box] of drawerCorners({ ...O, h: H + 0.5 })) {
      if (fb === 'b') box.max[1] = H;
      expectPartition(part(g, s), part(g, fb), box);
    }
    // As tall as the Front: an even corner again, both keys gone (not 0, not undefined).
    // (The Back with them, so every corner of the drawer is even.)
    const level = grow(g, H + 1, true);
    const e = applyDovetails(level, ok(dovetailPlan(level, DRAWER_IDS, { ...DEFAULTS, slope: 6 })));
    for (const id of DRAWER_IDS) expect(noMargins(part(e, id))).toBe(true);
    allBuild(e);
  });

  it('a drawer-bottom groove along the Front\'s run, inside the shared span, survives, still open at both ends (Review Focus 5)', () => {
    const groove: Cut = { id: 'g', face: 'thickness', from: 'max', across: 'length', offset: 0.25, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
    const doc = drawerWith({ f: { width: H + 1, cuts: [groove] } });
    const before = part(doc, 'f');
    const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS)));
    const f = part(out, 'f');
    const r = clippedRegion(f, f.cuts.find((c) => c.id === 'g')!);
    expect([r.length[0], r.length[1]]).toEqual([0, f.length]);
    const r0 = clippedRegion(before, before.cuts[0]!);
    expect([r.width, r.thickness]).toEqual([r0.width, r0.thickness]);
    // Inside the shared span (world Y [0, 6]).
    expect(toWorld(f, { length: 0, width: r.width[1], thickness: 0 })[1]).toBeLessThanOrEqual(H);
    expect(dovetailsOf(f).every((d) => d.plainMax === 1)).toBe(true);
    allBuild(out);
  });

  it('linked sides (one Shape, Side right mirrored) on an uneven drawer: plans, one Shape, the partition', () => {
    const parts = drawerParts(O).map((b) => (b.id === 'f' ? { ...b, width: H + 1 } : b));
    const l = parts.find((b) => b.id === 'l')!;
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board, m: boolean): ShapedBoard =>
      ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', ...(m ? { mirrored: true as const } : {}) });
    const doc = docOf(parts.map((b) => (b.id === 'l' ? user(b, false) : b.id === 'r' ? user(b, true) : b)) as Board[], { shapes: [shape] });
    const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, DEFAULTS)));
    const shapeIds = ['l', 'r'].map((id) => (out.boards.find((b) => b.id === id) as ShapedBoard).shape);
    expect(shapeIds[0]).toBeDefined();
    expect(new Set(shapeIds).size).toBe(1);
    for (const id of ['l', 'r']) expect(noMargins(part(out, id))).toBe(true);
    for (const d of dovetailsOf(part(out, 'f'))) expect(keysOf(d)).toEqual({ plainMax: 1 });
    allBuild(out);
    for (const [fb, s, box] of corners) expectPartition(part(out, s), part(out, fb), box);
  });

  /** Two drawers, the second at `dy` up and 40" back on Z, their Fronts linked (one Shape, both unmirrored); Front 2 `below`
   *  lower and `above` higher than its sides. Front 1 is 1" taller above. */
  const twoDrawers = (dy: number, below: number, above: number, dy1 = 0) => {
    const one = drawerParts(O).map((b) => ({
      ...b, position: [b.position[0], b.position[1] + dy1, b.position[2]] as Vec, ...(b.id === 'f' ? { width: H + 1 } : {}),
    }));
    const two = drawerParts(O).map((b) => ({
      ...b, id: `${b.id}2`, name: `${b.name} 2`,
      position: [b.position[0], b.position[1] + dy - (b.id === 'f' ? below : 0), b.position[2] + 40] as Vec,
      ...(b.id === 'f' ? { width: H + below + above } : {}),
    }));
    const f = one.find((b) => b.id === 'f')!;
    const shape: Shape = { id: 'sf', ...sharedOf(f) };
    const user = (b: Board): ShapedBoard => ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 'sf' });
    return docOf([...one, ...two].map((b) => (b.id === 'f' || b.id === 'f2' ? user(b) : b)) as Board[], { shapes: [shape] });
  };
  const TWO_IDS = [...DRAWER_IDS, ...DRAWER_IDS.map((id) => `${id}2`)];

  it('linked Fronts with the same margins at another world height (y + 7.3) plan: one Shape, the margins Shape-local', () => {
    const doc = twoDrawers(7.3, 0, 1);
    const out = applyDovetails(doc, ok(dovetailPlan(doc, TWO_IDS, DEFAULTS)));
    for (const id of ['f', 'f2']) for (const d of dovetailsOf(part(out, id))) expect(keysOf(d)).toEqual({ plainMax: 1 });
    expect(new Set(['f', 'f2'].map((id) => (out.boards.find((b) => b.id === id) as ShapedBoard).shape)).size).toBe(1);
    allBuild(out);
  });

  it('linked Fronts at y = 1.03 and y = 20 plan: the margins are world subtractions, compared at 1e-9 (fix round 1)', () => {
    // (1.03 + 7) − (1.03 + 6) is 0.9999999999999991, not 1: compared exactly, these would refuse as different dovetails.
    expect((1.03 + 7) - (1.03 + 6)).not.toBe(1);
    const doc = twoDrawers(20, 0, 1, 1.03);
    const out = applyDovetails(doc, ok(dovetailPlan(doc, TWO_IDS, DEFAULTS)));
    for (const id of ['f', 'f2']) {
      for (const d of dovetailsOf(part(out, id))) {
        expect(d.plainMin).toBeUndefined();
        expect(Math.abs(d.plainMax! - 1)).toBeLessThanOrEqual(1e-9);
      }
    }
    expect(new Set(['f', 'f2'].map((id) => (out.boards.find((b) => b.id === id) as ShapedBoard).shape)).size).toBe(1);
    allBuild(out);
  });

  it('linked Fronts whose margins would differ refuse with the disagreement sentence, the document untouched', () => {
    // Same J size (7"), Front 2 standing 1/2" below and 1/2" above its sides.
    expectRefusal(twoDrawers(0, 0.5, 0.5), TWO_IDS, 'These linked parts would need different dovetails: Front, Front 2.');
  });

  /**
   * A carcass on its side of J: two upright sides (length up Y, thickness on X, width along Z = J; `mirrorDim` width) 1"
   * deeper on Z than the flat Top between them (Z [0, 11]), linked to one Shape; a side `mirrored` (ALONG J, so `flips.j`
   * swaps its margin keys Shape-local) resolves the Shape's plain wood to its world-min edge, so it stands at Z [−1, 11]
   * (plain below), an unmirrored one at Z [0, 12] (plain above), unless `same` puts every side at Z [0, 12]. The Top would
   * take the tails (X ranks before Y); Swap puts them on the sides, where a mirror along J at the same turn is the palindrome
   * (the linked-carcass precedent above), so only the margins can make the users disagree.
   */
  const carcass = (lm: boolean, rm: boolean, same = false): SloydDocument => {
    const side = (id: string, name: string, x: number, m: boolean) => createBoard({
      id, name, posture: 'upright', rotation: 90, length: 30, width: 12, thickness: 0.75, position: [x, 0, m && !same ? -1 : 0],
    });
    const l = side('l', 'Side left', 0, lm);
    const r = side('r', 'Side right', 24.75, rm);
    expect(mirrorDim(l)).toBe('width');
    expect(boardExtents(l)).toEqual([0.75, 30, 12]);
    const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 24, width: 11, thickness: 0.75, position: [0.75, 29.25, 0] });
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board, m: boolean): ShapedBoard =>
      ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', ...(m ? { mirrored: true as const } : {}) });
    return docOf([user(l, lm), user(r, rm), top] as Board[], { shapes: [shape] });
  };
  const SWAP: DovetailOptions = { ...DEFAULTS, swap: true };
  const CARCASS: [string, WorldBox][] = [
    ['l', { min: [0, 29.25, 0], max: [0.75, 30, 11] }], ['r', { min: [24.75, 29.25, 0], max: [25.5, 30, 11] }],
  ];

  for (const [lm, rm] of [[false, true], [true, true]] as const) {
    it(`a Shape mirrored along J (Side left ${lm ? 'mirrored' : 'not'}, Side right mirrored): the margin keys read Shape-local (flips.j in addAt and signature)`, () => {
      const doc = carcass(lm, rm);
      const plan = ok(dovetailPlan(doc, ['l', 'r', 't'], SWAP));
      expect(tailsOf(plan)).toEqual(['l', 'r']);
      const out = applyDovetails(doc, plan);
      expect(new Set(['l', 'r'].map((id) => (out.boards.find((b) => b.id === id) as ShapedBoard).shape)).size).toBe(1);
      for (const [id, m] of [['l', lm], ['r', rm]] as const) {
        const b = part(out, id);
        const [d] = dovetailsOf(b);
        expect(dovetailsOf(b)).toHaveLength(1);
        expect(keysOf(d!)).toEqual(marginsFor(part(doc, id), d!.dim, 2, m ? 1 : 0, m ? 0 : 1));
        expect(Object.keys(keysOf(d!))).toHaveLength(1);
      }
      // The Shape's own entry: the margin on the Shape-local edge an unmirrored user would read at world +Z.
      const shape = out.shapes.find((x) => x.id === (out.boards.find((b) => b.id === 'l') as ShapedBoard).shape)!;
      expect((shape.dovetails ?? []).map(keysOf)).toEqual([marginsFor(part(carcass(false, false), 'l'), 'length', 2, 0, 1)]);
      expect(noMargins(part(out, 't'))).toBe(true);
      allBuild(out);
      for (const [s, box] of CARCASS) expectPartition(part(out, s), part(out, 't'), box);
      for (const id of ['l', 'r']) cornersWithin(part(out, id), 2, 0, 11);
      // A joint line that is not world Y: `on one side`.
      expect(plan.notes).toContain('Side left runs 1" past Top on one side of the joint; that wood is left plain.');
    });
  }

  it('a Shape mirrored along J whose users stand with their plain wood on the SAME world side refuse (Shape-local margins differ)', () => {
    expectRefusal(carcass(false, true, true), ['l', 'r', 't'], 'These linked parts would need different dovetails: Side left, Side right.', SWAP);
  });

  it('the plain-wood line (cornerPlainLine): below, above, both, and a joint line that is not world Y', () => {
    expect(dovetailPlainLine('Front', 'Side', 0.5, 0, IMPERIAL, true)).toBe('Front runs 1/2" past Side below the joint; that wood is left plain.');
    expect(dovetailPlainLine('Front', 'Side', 0, 1, IMPERIAL, true)).toBe('Front runs 1" past Side above the joint; that wood is left plain.');
    expect(dovetailPlainLine('Front', 'Side', 0.5, 1, IMPERIAL, true)).toBe('Front runs 1/2" past Side below the joint and 1" above it; that wood is left plain.');
    expect(dovetailPlainLine('Front', 'Side', 0, 1, IMPERIAL, false)).toBe('Front runs 1" past Side on one side of the joint; that wood is left plain.');
    expect(dovetailPlainLine('Front', 'Side', 0.5, 0, IMPERIAL, false)).toBe('Front runs 1/2" past Side on one side of the joint; that wood is left plain.');
    expect(dovetailPlainLine('Front', 'Side', 0.5, 1, IMPERIAL, false)).toBe('Front runs 1/2" past Side on one side of the joint and 1" on the other; that wood is left plain.');
    expect(dovetailPlainLine('Front', 'Side', 20 / 25.4, 0, METRIC, true)).toBe('Front runs 20 mm past Side below the joint; that wood is left plain.');
  });
});

describe('uneven corners (fu 485; uneven corners spec §3.4, §3.5): half-blind and lipped — the pins on the taller part, no top lips', () => {
  // The same 3/4" drawer as the through describe (sides 6" tall); every expectation is read off the INPUTS (inv 23).
  const O = { tS: 0.75 };
  const H = 6;
  const drawerWith = (doc0: SloydDocument, patch: Record<string, (b: Board) => Partial<Board>>): SloydDocument => ({
    ...doc0, boards: (doc0.boards as Board[]).map((b) => (patch[b.id] ? { ...b, ...patch[b.id]!(b) } : b)),
  });
  const plainDrawer = () => docOf(drawerParts(O));
  /** The Front `below` lower and `above` higher than the sides (on edge, its width up Y). */
  const frontTaller = (doc0: SloydDocument, below: number, above: number) =>
    drawerWith(doc0, { f: (b) => ({ width: b.width + below + above, position: [b.position[0], b.position[1] - below, b.position[2]] as Vec }) });
  /** Side left `above` higher. */
  const sideTaller = (doc0: SloydDocument, above: number) => drawerWith(doc0, { l: (b) => ({ width: b.width + above }) });
  /** The margin keys for world `below`/`above` on `b`'s entries along `dim`, read through `toWorld` (never `endFacing`). */
  const marginsFor = (b: Board, dim: Dovetail['dim'], J: number, below: number, above: number) => {
    const jd = dim === 'length' ? 'width' : 'length';
    const at = (u: number) => toWorld(b, { length: b.length / 2, width: b.width / 2, thickness: 0, [jd]: u })[J]!;
    const [mn, mx] = at(0) < at(b[jd]) ? [below, above] : [above, below];
    return { ...(mn > 1e-9 ? { plainMin: mn } : {}), ...(mx > 1e-9 ? { plainMax: mx } : {}) };
  };
  const keysOf = (d: Dovetail) => ({
    ...('plainMin' in d ? { plainMin: d.plainMin } : {}), ...('plainMax' in d ? { plainMax: d.plainMax } : {}),
  });
  const TAILS_TALLER = 'Side left is taller than Front, and a half-blind corner needs the pins on the taller part; try Swap tails and pins.';
  const TAILS_TALLER_LIPPED = 'Side left is taller than Front, and a half-blind corner needs the pins on the taller part; make the corner Through first, then use Swap tails and pins.';
  const LIPS_ON_TALLER = (t: string) => `Front stands past ${t} along the joint; for lips on its top or bottom, make it ${t}'s height first, or choose Ends only.`;
  const STORED_LIPS = (t: string) => `Front has lips on its top or bottom, so it must be exactly ${t}'s height plus its lips; make the heights match that first.`;
  const SHAPES: [number, number][] = [[0, 1], [0.5, 0], [0.5, 1]];

  for (const [below, above] of SHAPES) {
    it(`half-blind on a Front ${below}" lower and ${above}" higher: the pins on the Front, its entries carry the lap and the margins; the partition, the lap slab`, () => {
      const doc = frontTaller(plainDrawer(), below, above);
      const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, HB)));
      const want = marginsFor(part(doc, 'f'), 'length', 1, below, above);
      for (const d of dovetailsOf(part(out, 'f'))) expect([d.role, d.lap, keysOf(d)]).toEqual(['pins', 0.25, want]);
      for (const id of ['l', 'r', 'b']) expect(dovetailsOf(part(out, id)).every((d) => !('plainMin' in d) && !('plainMax' in d))).toBe(true);
      expect(spanW(part(out, 'f'), 1)).toEqual([0 - below, H + above]);
      allBuild(out);
      for (const [fb, s, box, slab] of halfBlindCorners(0.25, O)) {
        expectPartition(part(out, s), part(out, fb), box);
        expectLapSlab(part(out, s), part(out, fb), slab);
      }
    });

    it(`lipped Ends only on a Front ${below}" lower and ${above}" higher: lap, lip and margins, no lipEdges; the end rabbet runs the Front's whole J`, () => {
      for (const opts of [LIPPED, { ...LIPPED, lipEdges: 'ends' as const }]) {
        const doc = frontTaller(plainDrawer(), below, above);
        const out = applyDovetails(doc, ok(dovetailPlan(doc, DRAWER_IDS, opts)));
        const want = marginsFor(part(doc, 'f'), 'length', 1, below, above);
        for (const d of dovetailsOf(part(out, 'f'))) {
          expect([d.role, d.lap, d.lip, keysOf(d), 'lipEdges' in d]).toEqual(['pins', 0.25, 0.25, want, false]);
        }
        // The Front's J is untouched by the lip (no J move on an uneven corner).
        expect(spanW(part(out, 'f'), 1)).toEqual([0 - below, H + above]);
        allBuild(out);
        const onJ = (b: WorldBox): WorldBox => ({ min: [b.min[0], 0 - below, b.min[2]], max: [b.max[0], H + above, b.max[2]] });
        for (const [fb, s, box, slab, rabbet, lipBox] of lippedCorners(0.25, 0.25, O)) {
          expectPartition(part(out, s), part(out, fb), box);
          expectLapSlab(part(out, s), part(out, fb), slab);
          // The Front's end rabbet and lip over its WHOLE J (the plain wood too); the Back's (even) over the sides' 6".
          if (fb === 'f') expectLipRabbet(part(out, s), part(out, fb), onJ(rabbet), onJ(lipBox));
          else expectLipRabbet(part(out, s), part(out, fb), rabbet, lipBox);
        }
      }
    });
  }

  it('refusal 1: a taller TAILS part on half-blind or (new) lipped refuses, naming Swap; Swap plans with the pins on the taller side; through takes either', () => {
    const doc = sideTaller(plainDrawer(), 1);
    for (const joint of ['half-blind', 'lipped'] as const) expectRefusal(doc, ['f', 'l'], TAILS_TALLER, { joint });
    // A stored half-blind corner whose side is made taller since: `As they are` refuses the same way.
    const hb = sideTaller(applyDovetails(plainDrawer(), ok(dovetailPlan(plainDrawer(), DRAWER_IDS, HB))), 1);
    expectRefusal(hb, ['f', 'l'], TAILS_TALLER);
    // Swap: the side takes the pins (Hi) and carries the margin and the lap.
    const out = applyDovetails(doc, ok(dovetailPlan(doc, ['f', 'l'], { ...HB, swap: true })));
    const want = marginsFor(part(doc, 'l'), 'length', 1, 0, 1);
    expect(want).not.toEqual({});
    for (const d of dovetailsOf(part(out, 'l'))) expect([d.role, d.lap, keysOf(d)]).toEqual(['pins', 0.25, want]);
    allBuild(out);
    expect(typeof dovetailPlan(doc, ['f', 'l'], { ...DEFAULTS, joint: 'through' })).toBe('object');
  });

  it('refusal 1, lipped form: a stored lipped drawer whose side is then made taller, re-planned; Swap keeps the Swap-lip sentence; Through plans', () => {
    const lipped = applyDovetails(plainDrawer(), ok(dovetailPlan(plainDrawer(), DRAWER_IDS, LIPPED)));
    const doc = sideTaller(lipped, 1);
    for (const joint of ['keep', 'half-blind', 'lipped'] as const) expectRefusal(doc, ['f', 'l'], TAILS_TALLER_LIPPED, { joint });
    // The Swap-lip refusal still runs first, for every Joint.
    for (const joint of ['keep', 'through', 'half-blind', 'lipped'] as const) expectRefusal(doc, ['f', 'l'], SWAP_LIP, { joint, swap: true });
    // Through first (either role on a through corner), then Swap: the pins on the taller side, half-blind.
    const through = applyDovetails(doc, ok(dovetailPlan(doc, ['f', 'l'], { ...DEFAULTS, joint: 'through' })));
    allBuild(through);
    const swapped = applyDovetails(through, ok(dovetailPlan(through, ['f', 'l'], { ...HB, swap: true })));
    // Side left's Front-corner entry (its Back corner stays the stored lipped tails): the pins, half-blind, the margin.
    const atFront = dovetailsOf(part(swapped, 'l')).filter((x) => x.lip === undefined);
    expect(atFront.map((d) => [d.role, d.lap, keysOf(d)])).toEqual([['pins', 0.25, marginsFor(part(doc, 'l'), 'length', 1, 0, 1)]]);
    allBuild(swapped);
  });

  it('refusal 2: an All-round lipped drawer whose Front is dragged 1" taller refuses whatever the Joint (Ends only, Through, Half-blind, As they are)', () => {
    const all = applyDovetails(plainDrawer(), ok(dovetailPlan(plainDrawer(), DRAWER_IDS, LIPPED_ALL)));
    const doc = drawerWith(all, { f: (b) => ({ width: b.width + 1 }) });
    // The Front's first corner in corner order is Side left's.
    for (const opts of [{ ...LIPPED, lipEdges: 'ends' as const }, { ...DEFAULTS, joint: 'through' as const }, HB, DEFAULTS]) {
      expectRefusal(doc, DRAWER_IDS, STORED_LIPS('Side left'), opts);
    }
    // One corner alone (Front and Side left) names that side.
    for (const opts of [{ ...LIPPED, lipEdges: 'ends' as const }, { ...DEFAULTS, joint: 'through' as const }, HB, DEFAULTS]) {
      expectRefusal(doc, ['f', 'l'], STORED_LIPS('Side left'), opts);
    }
    // At its stored height (the sides' plus its lips) it re-plans.
    expect(typeof dovetailPlan(all, DRAWER_IDS, DEFAULTS)).toBe('object');
  });

  it('refusal 2 when the J-lipped Front is the SHORTER part (Side left made taller): every Joint, BEFORE the tails-taller refusal', () => {
    // Without it, Through's `[0, 0]` J move would snap the Front's J faces to the taller side's, growing it without a word; and
    // it runs before refusal 1 (controller ruling), so the tails-taller "make it Through first" never leads to it.
    const all = applyDovetails(plainDrawer(), ok(dovetailPlan(plainDrawer(), DRAWER_IDS, LIPPED_ALL)));
    const doc = sideTaller(all, 1);
    for (const opts of [{ joint: 'through' as const }, HB, LIPPED, { ...LIPPED, lipEdges: 'ends' as const }, DEFAULTS]) {
      expectRefusal(doc, ['f', 'l'], STORED_LIPS('Side left'), opts);
    }
  });

  it('refusal 3: Ends and top or All round on a taller Front refuses; Ends only plans', () => {
    for (const [below, above] of SHAPES) {
      const doc = frontTaller(plainDrawer(), below, above);
      for (const opts of [LIPPED_TOP, LIPPED_ALL]) expectRefusal(doc, ['f', 'l'], LIPS_ON_TALLER('Side left'), opts);
      expect(typeof dovetailPlan(doc, ['f', 'l'], { ...LIPPED, lipEdges: 'ends' })).toBe('object');
    }
  });

  it('the copy (verbatim)', () => {
    expect(dovetailTailsTaller('Side left', 'Front')).toBe(TAILS_TALLER);
    expect(dovetailTailsTallerLipped('Side left', 'Front')).toBe(TAILS_TALLER_LIPPED);
    expect(dovetailLipsOnTaller('Front', 'Side left')).toBe(LIPS_ON_TALLER('Side left'));
    expect(dovetailStoredLipsUneven('Front', 'Side left')).toBe(STORED_LIPS('Side left'));
  });
});
