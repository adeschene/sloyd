import { describe, expect, it } from 'vitest';
import { addedMiterSlotFaults, floorBreaksBox, miterSlotFaults } from './miterSlotFaults';
import { biscuitLens, slotFace, slotPrism } from './miterSlots';
import { miterCut, miterRatio, type MiterFields, type V3 } from './angleCuts';
import { HOLE_EPS } from './holes';
import { biscuitSpec } from './biscuitModel';
import { checkDesign } from './designCheck';
import { createBoard, createDocument } from './document';
import { slotFaultNote, slotFaultSentence } from './splineText';
import type { Board, BiscuitSize, Cut, HoleRow, MiterSlot } from './types';

/*
 * Biscuits Task 3 (biscuits spec §3.3): a BISCUIT slot is judged by the stopped slot's rules, in the same order, with its corners
 * read off the JUDGED lens (`biscuitLens(b, s, 'judged')`) instead of the box; `size` adds the biscuit's fit (`long ≥ L`,
 * `depth ≥ W/2`, `short ≥ T`, each to 1e-9) and the minor-arc rule (`depth < long/2`). No existing rule is widened; a slot
 * without `biscuit` is judged byte for byte as before.
 */

const S10 = biscuitSpec('10');
const FIT = 1e-9;

function mitered(dims: { length: number; width: number; thickness: number }, f: MiterFields): Board {
  const b = createBoard({ name: 'Rail', ...dims });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut(f, b) }] };
}

/** The builder check's frame (spec §3.1, Q1): 3/4" thick, 2" wide, a 45° frame miter at the max end, the long point at width 0. */
const FRAME2 = () => mitered({ length: 20, width: 2, thickness: 0.75 }, { end: 'max', across: 'width', longSide: 'min', ratio: 1 });

/** A biscuit slot at `biscuitSpec(size)`'s numbers, min/min encoded, centred on the face unless `station`/`inset` say otherwise. */
function biscuitSlot(b: Board, o: { size?: BiscuitSize; station?: number; inset?: number } = {}): MiterSlot {
  const size = o.size ?? '10';
  const sp = biscuitSpec(size);
  const f = slotFace(b, 'max')!;
  return {
    id: 'b1', end: 'max', stationFrom: 'min', station: o.station ?? (f.U - sp.long) / 2, long: sp.long,
    insetFrom: 'min', inset: o.inset ?? (f.V - sp.short) / 2, short: sp.short, depth: sp.depth, biscuit: size,
  };
}
const plainOf = (s: MiterSlot): MiterSlot => { const { biscuit: _b, ...rest } = s; return rest; };

/** A one-bore, through-thickness row centred at the part-local (length, width) point `p`. */
const boreAt = (p: V3, diameter: number): HoleRow => ({
  id: 'h', face: 'thickness', from: 'max', diameter, depth: 'through', along: 'length', alongFrom: 'min', station: p[0],
  count: 1, pitch: 0, acrossFrom: 'min', inset: p[1],
});
const at = (p: V3, d: number, dir: V3): V3 => [p[0] + d * dir[0], p[1] + d * dir[1], p[2] + d * dir[2]];

describe('size — the biscuit must fit its slot, and the arc must be minor', () => {
  const b = FRAME2();
  const base = biscuitSlot(b);

  it('the planned #10 numbers, centred on the 2" frame: no fault', () => {
    expect(miterSlotFaults(b, base)).toEqual([]);
  });

  it('long < L: size (L itself is not, nor L − 0.5e-9); the plain slot of the same numbers is not size', () => {
    expect(miterSlotFaults(b, { ...base, long: S10.L - 2 * FIT })).toEqual(['size']);
    expect(miterSlotFaults(b, { ...base, long: S10.L })).toEqual([]);
    expect(miterSlotFaults(b, { ...base, long: S10.L - 0.5 * FIT })).toEqual([]);
    expect(miterSlotFaults(b, plainOf({ ...base, long: S10.L - 2 * FIT }))).not.toContain('size');
  });

  it('depth < W/2: size (W/2 itself is not)', () => {
    expect(miterSlotFaults(b, { ...base, depth: S10.W / 2 - 2 * FIT })).toEqual(['size']);
    expect(miterSlotFaults(b, { ...base, depth: S10.W / 2 })).toEqual([]);
    expect(miterSlotFaults(b, plainOf({ ...base, depth: S10.W / 2 - 2 * FIT }))).not.toContain('size');
  });

  it('short < T: size (T itself, the planner\'s own cutter width, is not)', () => {
    expect(base.short).toBe(S10.T);
    expect(miterSlotFaults(b, { ...base, short: S10.T - 2 * FIT })).toEqual(['size']);
    expect(miterSlotFaults(b, plainOf({ ...base, short: S10.T - 2 * FIT }))).not.toContain('size');
  });

  it('depth ≥ long/2 (a half circle or more): size; a hair under is not size', () => {
    // A 10" x 3" case miter, big enough that a half-circle #10 slot stays in the wood, so `size` is the minor-arc clause alone.
    const c = mitered({ length: 20, width: 10, thickness: 3 }, { end: 'max', across: 'thickness', longSide: 'min', ratio: 1 });
    const s = biscuitSlot(c);
    expect(miterSlotFaults(c, s)).toEqual([]);
    const half = s.long! / 2;
    expect(miterSlotFaults(c, { ...s, depth: half })).toEqual(['size']);
    expect(miterSlotFaults(c, { ...s, depth: half + 0.2 })).toEqual(['size']);
    expect(miterSlotFaults(c, { ...s, depth: half - 2 * FIT })).toEqual([]);
    expect(miterSlotFaults(c, plainOf({ ...s, depth: half }))).toEqual([]);
  });

  it('the stopped slot\'s own clauses still hold for a biscuit slot (a negative station, a zero depth)', () => {
    expect(miterSlotFaults(b, { ...base, station: -0.1 })).toContain('size');
    expect(miterSlotFaults(b, { ...base, depth: 0 })).toContain('size');
    // `size` is pushed once, however many clauses fire.
    expect(miterSlotFaults(b, { ...base, long: 1, depth: 0.1, short: 0.1 }).filter((f) => f === 'size')).toHaveLength(1);
  });
});

describe('breaks-out — on the judged lens (the builder check\'s sweep)', () => {
  it('the 2" frame, a centred #10: the BOX breaks out (its floor corner at width −0.1136), the lens does not (its least width 0.1648)', () => {
    const b = FRAME2();
    const s = biscuitSlot(b);
    expect(s.station).toBeCloseTo(0.2331, 4);
    const boxLeast = Math.min(...slotPrism(b, s)!.floor.map((p) => p[1]));
    const j = biscuitLens(b, s, 'judged')!;
    const lensLeast = Math.min(...[...j.near, ...j.far].map((p) => p[1]));
    expect(boxLeast).toBeCloseTo(-0.1136, 4);
    expect(lensLeast).toBeCloseTo(0.1648, 4);
    expect(miterSlotFaults(b, plainOf(s))).toEqual(['breaks-out']);
    expect(miterSlotFaults(b, s)).toEqual([]);
  });

  it('a table over stations and sizes on the 2" frame: the box faults near the long point, the lens never does', () => {
    const b = FRAME2();
    const U = slotFace(b, 'max')!.U;
    const rows: [BiscuitSize, number, string[], string[]][] = [
      ['0', 0.1385, ['breaks-out'], []], ['0', 0.3461, [], []],
      ['10', 0.0932, ['breaks-out'], []], ['10', 0.2331, ['breaks-out'], []], ['10', 0.4196, [], []],
      ['20', 0.0969, ['breaks-out'], []], ['20', (U - biscuitSpec('20').long) / 2, ['breaks-out'], []],
    ];
    for (const [size, station, box, lens] of rows) {
      const s = biscuitSlot(b, { size, station });
      expect(miterSlotFaults(b, plainOf(s)), `box #${size} at ${station}`).toEqual(box);
      expect(miterSlotFaults(b, s), `lens #${size} at ${station}`).toEqual(lens);
    }
  });

  it('a sharper long point (ratio tan 60°, a 30° long point): a #10 at station 0.005 puts an ARC vertex past the width face, so it breaks out; centred it does not', () => {
    // On the 45° frame no station ≥ 0 does this (the arc enters at slope (long/2)/(r − depth) ≈ 0.75 < tan 45°), so the
    // "moved past the long point" case needs a long point sharper than the arc's entry angle.
    const b = mitered({ length: 20, width: 2, thickness: 0.75 }, { end: 'max', across: 'width', longSide: 'min', ratio: miterRatio(60) });
    const centred = biscuitSlot(b);
    expect(miterSlotFaults(b, centred)).toEqual([]);
    const s = biscuitSlot(b, { station: 0.005 });
    const j = biscuitLens(b, s, 'judged')!;
    const arc = [...j.near.slice(1, -1), ...j.far.slice(1, -1)];
    expect(Math.min(...arc.map((p) => p[1]))).toBeLessThan(-HOLE_EPS);
    // The mouth is on the face: it is the floor (an arc vertex), not the mouth, that breaks out.
    expect(Math.min(...j.mouth.map((p) => p[1]))).toBeGreaterThan(0);
    expect(miterSlotFaults(b, s)).toEqual(['breaks-out']);
  });

  it('zero skin: inset 0 puts the near arc vertices ON the thickness face (floorBreaksBox), so it breaks out', () => {
    const b = FRAME2();
    const s = biscuitSlot(b, { inset: 0 });
    const j = biscuitLens(b, s, 'judged')!;
    const arc = j.near.slice(1, -1);
    expect(arc.length).toBeGreaterThan(0);
    for (const p of arc) {
      expect(p[2]).toBe(0);
      expect(floorBreaksBox(b, p, false)).toBe(true);
    }
    // ON the face, not past it: only the zero-skin clause can fault it.
    expect([...j.near, ...j.far].every((p) => p[2] >= -HOLE_EPS)).toBe(true);
    expect(miterSlotFaults(b, s)).toEqual(['breaks-out']);
    expect(miterSlotFaults(b, biscuitSlot(b, { inset: 0.001 }))).toEqual([]);
  });
});

describe('ruling R5: every judged vertex is a floor vertex, the mouth corners (the arc\'s ends) included', () => {
  it('station 0 (a chord end ON a box face) breaks out, as the box version does (SM-R3): the case miter and the 2" frame', () => {
    const c = mitered({ length: 20, width: 10, thickness: 0.75 }, { end: 'max', across: 'thickness', longSide: 'min', ratio: 1 });
    const cs = biscuitSlot(c, { station: 0 });
    // On the case miter the box version faults ONLY by zero skin (its floor corner exactly ON the width face, SM-R3) …
    expect(slotPrism(c, plainOf(cs))!.floor[0][1]).toBe(0);
    expect(miterSlotFaults(c, plainOf(cs))).toEqual(['breaks-out']);
    // … and the lens's only vertices on that face are its mouth corners: the arc's interior vertices are inside the wood.
    const j = biscuitLens(c, cs, 'judged')!;
    expect([...j.near.slice(1, -1), ...j.far.slice(1, -1)].every((p) => p[1] > HOLE_EPS)).toBe(true);
    expect(Math.min(...j.mouth.map((p) => p[1]))).toBe(0);
    expect(miterSlotFaults(c, cs)).toEqual(['breaks-out']);
    const f = FRAME2();
    expect(miterSlotFaults(f, plainOf(biscuitSlot(f, { station: 0 })))).toEqual(['breaks-out']);
    expect(miterSlotFaults(f, biscuitSlot(f, { station: 0 }))).toEqual(['breaks-out']);
    // Moved in off the face, the case-miter slot is clean.
    expect(miterSlotFaults(c, biscuitSlot(c, { station: 0.01 }))).toEqual([]);
  });

  it('no mouth corner of a fault-free slot here lies within 10·HOLE_EPS of a box face (so R5 costs them nothing)', () => {
    const wide = mitered({ length: 20, width: 10, thickness: 3 }, { end: 'max', across: 'thickness', longSide: 'min', ratio: 1 });
    const sharp = mitered({ length: 20, width: 2, thickness: 0.75 }, { end: 'max', across: 'width', longSide: 'min', ratio: miterRatio(60) });
    const b = FRAME2();
    const clean: [string, Board, MiterSlot][] = [
      ['2" centred', b, biscuitSlot(b)], ['2" #0 0.1385', b, biscuitSlot(b, { size: '0', station: 0.1385 })],
      ['2" #10 0.0932', b, biscuitSlot(b, { station: 0.0932 })], ['2" #20 0.0969', b, biscuitSlot(b, { size: '20', station: 0.0969 })],
      ['2" #10 0.45', b, biscuitSlot(b, { station: 0.45 })], ['2" inset 0.001', b, biscuitSlot(b, { inset: 0.001 })],
      ['case 10x3', wide, biscuitSlot(wide)], ['30° long point centred', sharp, biscuitSlot(sharp)],
    ];
    for (const [label, part, s] of clean) {
      expect(miterSlotFaults(part, s), label).toEqual([]);
      const gap = Math.min(...slotPrism(part, s)!.mouth.flatMap((p) => (['length', 'width', 'thickness'] as const).map((d, i) => Math.min(Math.abs(p[i]!), Math.abs(part[d] - p[i]!)))));
      expect(gap, label).toBeGreaterThan(10 * HOLE_EPS);
    }
  });
});

describe('meets — the judged lens, not the box', () => {
  const b = FRAME2();
  // A station where the plain box is clean too (the table above), so the bore alone decides.
  const s = biscuitSlot(b, { station: 0.45 });
  const f = slotFace(b, 'max')!;
  const p = slotPrism(b, s)!;
  // Just inside the box's −u floor corner: 0.03 back along u and n from it; the arc is ~0.02 deep there, the bore 0.36 deep.
  const corner = at(at(p.floor[0], 0.03, f.u), -0.03, f.n);
  const inLens = at(at(p.mouth[0], s.long! / 2, f.u), s.depth / 2, f.n);
  const D = 0.025;

  it('both slots are clean without the bore', () => {
    expect(miterSlotFaults(b, s)).toEqual([]);
    expect(miterSlotFaults(b, plainOf(s))).toEqual([]);
  });

  it('a bore in the box\'s floor corner meets the plain slot, not the biscuit slot; one inside the lens meets both', () => {
    const cornerBored = { ...b, holes: [boreAt(corner, D)] };
    expect(miterSlotFaults(cornerBored, plainOf(s))).toEqual(['meets']);
    expect(miterSlotFaults(cornerBored, s)).toEqual([]);
    const lensBored = { ...b, holes: [boreAt(inLens, D)] };
    expect(miterSlotFaults(lensBored, plainOf(s))).toEqual(['meets']);
    expect(miterSlotFaults(lensBored, s)).toEqual(['meets']);
  });

  it('the zone test reads the LENS\'s box (boxOf over the judged vertices): a dado ending between the two boxes meets only the plain slot', () => {
    const j = biscuitLens(b, s, 'judged')!;
    const least = (ps: readonly V3[]) => Math.min(...ps.map((q) => q[0]));
    const boxMin = least([...p.mouth, ...p.floor]);
    const lensMin = least([...j.near, ...j.far]);
    expect(lensMin - boxMin).toBeGreaterThan(0.05);
    const x = (boxMin + lensMin) / 2;
    const dado: Cut = { id: 'd', face: 'thickness', from: 'max', across: 'width', offset: x - 0.5, width: 0.5, depth: 0.5, stopMin: 0, stopMax: 0 };
    expect(miterSlotFaults({ ...b, cuts: [dado] }, plainOf(s))).toEqual(['meets']);
    expect(miterSlotFaults({ ...b, cuts: [dado] }, s)).toEqual([]);
    // Ending ON the lens's box: touching meets (the rule is not widened).
    expect(miterSlotFaults({ ...b, cuts: [{ ...dado, offset: lensMin - 0.5 }] }, s)).toEqual(['meets']);
  });

  it('the hole row\'s edit (the store guard, addedMiterSlotFaults): the corner bore adds nothing to a biscuit slot, the lens bore adds meets', () => {
    const slotted = { ...b, miterSlots: [s] };
    expect(addedMiterSlotFaults(slotted, { ...slotted, holes: [boreAt(corner, D)] })).toBeNull();
    expect(addedMiterSlotFaults(slotted, { ...slotted, holes: [boreAt(inLens, D)] })).toEqual({ id: 'b1', fault: 'meets' });
    const plain = { ...b, miterSlots: [plainOf(s)] };
    expect(addedMiterSlotFaults(plain, { ...plain, holes: [boreAt(corner, D)] })).toEqual({ id: 'b1', fault: 'meets' });
  });

  it('a major arc (size-faulted) is still judged on its lens, which leaves the box in u: a bore past the chord\'s end under the face meets it', () => {
    // A wide frame miter (8" wide), so the bore's axis (thickness) is the slot's v and the major arc stays in the wood.
    const c = mitered({ length: 20, width: 8, thickness: 0.75 }, { end: 'max', across: 'width', longSide: 'min', ratio: 1 });
    const m = { ...biscuitSlot(c), depth: 0.75 * S10.long };
    const cf = slotFace(c, 'max')!;
    const cp = slotPrism(c, m)!;
    // 0.05 before the chord's −u end, 0.5 deep: outside the box (u < 0), inside the true circle (r = 1.2797, centre 0.4921 deep
    // at u = long/2: 1.2310 from it, 0.049 inside, more than the bore's radius).
    const past = at(at(cp.mouth[0], -0.05, cf.u), 0.5, cf.n);
    expect(miterSlotFaults(c, m)).toEqual(['size']);
    expect(miterSlotFaults({ ...c, holes: [boreAt(past, 0.04)] }, m)).toEqual(['size', 'meets']);
    expect(miterSlotFaults({ ...c, holes: [boreAt(past, 0.04)] }, plainOf(m))).toEqual([]);
  });
});

describe('inv 68: judged on the JUDGED lens, never the drawn one (final review I2)', () => {
  // The judged lens (circumscribed) reaches past the drawn one (inscribed) by about twice the sagitta. Each case below sits in
  // that gap, so a decider reading the drawn lens would clear it: the PROHIBITION "do not judge it on the drawn lens".
  const least = (l: { near: V3[]; far: V3[] }, k: number) => Math.min(...[...l.near, ...l.far].map((p) => p[k]!));
  const sharp = () => mitered({ length: 20, width: 2, thickness: 0.75 }, { end: 'max', across: 'width', longSide: 'min', ratio: miterRatio(60) });

  it('breaks-out: a #10 at station 0.0292 on the 30° long point puts a JUDGED vertex past the width face while every DRAWN vertex is inside', () => {
    const b = sharp();
    const s = biscuitSlot(b, { station: 0.0292 });
    // Measured: judged least width −0.00057, drawn +0.00054 (the drawn mouth corners and arc samples all inside the wood).
    expect(least(biscuitLens(b, s, 'judged')!, 1)).toBeLessThan(-1e-4);
    expect(least(biscuitLens(b, s, 'drawn')!, 1)).toBeGreaterThan(1e-4);
    expect(miterSlotFaults(b, s)).toEqual(['breaks-out']);
  });

  it('meets (the zone box): a back rabbet at the long-point edge ending between the drawn and the judged lens\'s least width meets the slot', () => {
    const b = sharp();
    const s = biscuitSlot(b, { station: 0.2 });
    const [j, d] = [least(biscuitLens(b, s, 'judged')!, 1), least(biscuitLens(b, s, 'drawn')!, 1)];
    expect(d - j).toBeGreaterThan(1e-3);   // measured 0.00112
    const rabbet = (w: number): Cut => ({ id: 'r', face: 'thickness', from: 'min', across: 'length', offset: 0, width: w, depth: 0.375, stopMin: 0, stopMax: 0 });
    expect(miterSlotFaults(b, s)).toEqual([]);
    expect(miterSlotFaults({ ...b, cuts: [rabbet((j + d) / 2)] }, s)).toEqual(['meets']);
    // Short of the judged lens: clear.
    expect(miterSlotFaults({ ...b, cuts: [rabbet(j - 1e-4)] }, s)).toEqual([]);
  });

  it('meets (the hull): a fine bore on the TRUE arc, inside the judged lens and outside the drawn one, meets the slot', () => {
    const b = FRAME2();
    const s = biscuitSlot(b, { station: 0.45 });
    const j = biscuitLens(b, s, 'judged')!;
    const d = biscuitLens(b, s, 'drawn')!;
    // A middle tangent vertex J of the judged near polygon (its i-th arc vertex) and the drawn chord it stands over (drawn vertices
    // i and i + 1, the samples whose tangents meet at J): halfway between J and that chord's middle M lies the true arc, outside
    // the drawn lens and inside the judged one.
    const i = (j.near.length - 2) / 2;
    const J = j.near[1 + i]!;
    const M = [0, 1, 2].map((k) => (d.near[i]![k]! + d.near[i + 1]![k]!) / 2) as V3;
    const P = [0, 1, 2].map((k) => (J[k]! + M[k]!) / 2) as V3;
    const gap = Math.hypot(J[0] - M[0], J[1] - M[1], J[2] - M[2]) / 2;
    const D = 0.003;
    // Measured gap 0.0041: the bore's square hull (half-diagonal 0.0021) stays clear of the drawn chord, its centre inside J.
    expect((D / 2) * Math.SQRT2 * 1.5).toBeLessThan(gap);
    expect(miterSlotFaults(b, s)).toEqual([]);
    expect(miterSlotFaults({ ...b, holes: [boreAt(P, D)] }, s)).toEqual(['meets']);
  });
});

describe('a slot without biscuit is judged byte for byte as before (G5)', () => {
  it('a hard-coded spline slot\'s fault list, pinned from the decider before biscuits Task 3 (0132c8a5)', () => {
    const b0 = createBoard({ name: 'Side', length: 20, width: 2.5, thickness: 0.75 });
    const b: Board = { ...b0, angleCuts: [{ id: 'm', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, b0) }] };
    const s: MiterSlot = { id: 's1', end: 'max', stationFrom: 'max', station: -0.1, long: 0.5, insetFrom: 'min', inset: 0.7, short: 0.125, depth: 3 };
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: 16.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.3 };
    expect(miterSlotFaults({ ...b, holes: [row] }, s)).toEqual(['size', 'off-face', 'breaks-out', 'meets']);
    expect(miterSlotFaults(b, s)).toEqual(['size', 'off-face', 'breaks-out']);
    expect(miterSlotFaults(b, { ...s, station: 1, inset: 0.3125 })).toEqual(['breaks-out']);
    expect(miterSlotFaults(b, { ...s, station: 1, inset: 0.3125, depth: 0.25 })).toEqual([]);
  });
});

describe('the words name a biscuit slot (biscuitText.ts, read by splineText.ts)', () => {
  const lim = { width: null, depth: null, height: null, maxParts: 20 };

  it('the design check\'s slot-fault for a faulted biscuit slot names a biscuit slot; a spline slot\'s is unchanged', () => {
    const b = { ...FRAME2(), miterSlots: [biscuitSlot(FRAME2(), { inset: 0 })] };
    const doc = { ...createDocument(), boards: [b] };
    const listed = checkDesign(doc, lim).filter((v) => v.kind === 'slot-fault');
    expect(listed.map((v) => v.message)).toEqual(["Rail's #10 biscuit slot in the miter at the length max end breaks out of the part."]);
    expect(slotFaultNote('Rail', b, plainOf(b.miterSlots[0]!), 'breaks-out')).toBe("Rail's spline slot in the miter at the length max end breaks out of the part.");
  });

  it('every kind\'s note and refusal name the biscuit slot, and the size words never speak of a kerf', () => {
    const s = biscuitSlot(FRAME2());
    for (const f of ['size', 'no-miter', 'off-face', 'breaks-out', 'meets'] as const) {
      expect(slotFaultNote('Rail', {}, s, f), f).toContain("Rail's #10 biscuit slot in the miter at the length max end");
      expect(slotFaultSentence('Rail', f, s), f).toContain("Rail's biscuit slot");
      expect(slotFaultNote('Rail', {}, s, f), f).not.toContain('kerf');
      expect(slotFaultSentence('Rail', f, s), f).not.toContain('kerf');
      // Without the slot (or with a spline slot) the sentence is chunk 1's, byte for byte.
      expect(slotFaultSentence('Rail', f, plainOf(s))).toBe(slotFaultSentence('Rail', f));
    }
  });
});
