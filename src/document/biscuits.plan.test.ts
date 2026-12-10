import { describe, expect, it } from 'vitest';
import { createDocument } from './document';
import type { Board, Definition, HardwareType, MiterSlot, SloydDocument } from './document';
import { BOX, boxParts, rail, scarf, stile } from './splineFixtures';
import { createBoard } from './document';
import { miterCut } from './angleCuts';
import { endFacing } from './geometry';
import { flatDocument, worldParts } from './tree';
import { mirrorDim } from './frames';
import { biscuitPlace, slotFace } from './miterSlots';
import { miterSlotFaults } from './miterSlotFaults';
import { biscuitJoints, applySplines, miterCorners, splinePlan, type MiterCorner, type SplineFields } from './splines';
import { applyKeys, keyPlan } from './keyedMiters';
import { applyDowels, dowelPlan } from './dowelledMiters';
import { biscuitSpec } from './biscuitModel';
import { applyBiscuits, autoBiscuitCount, biscuitCorners, biscuitPlan, type BiscuitFields, type BiscuitPlan } from './biscuits';
import {
  BISCUIT_COUNT, BISCUIT_NO_CORNER, biscuitAlready, biscuitAlreadyDowelled, biscuitAlreadyKeyed, biscuitAlreadySplined, biscuitCompound,
  biscuitDifferentWays, biscuitedNote, biscuitFault, biscuitLeaning, biscuitOffset, biscuitRatios, biscuitTwoParts, biscuitTooShort, biscuitTooSmall, biscuitTypeName, dowelAlreadyBiscuited, keyAlreadyBiscuited,
  splineAlreadyBiscuited,
} from './biscuitText';
import { endMiter } from './splineText';
import type { BiscuitSize, HoleRow } from './types';

// Biscuits spec §8 (Task 7): Biscuit the miters. Every expected number below is from the MEASURED table (the plan's "Measured
// Auto values", Task 7 Step 1), never derived from the code under test.

const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, ...over });
const METRIC = { units: { display: 'metric-mm', precision: 16 } } as const;
/** A 3/4" frame `w` wide, 12" outside, mitered at 45°. */
const frame = (w: number) => [stile('L', 'Left', 0, -1, { width: w }), stile('R', 'Right', 12 - w, 1, { width: w }), rail('T', 'Top', true, { width: w }), rail('B', 'Bottom', false, { width: w })];
const FR = ['L', 'R', 'T', 'B'];
const AUTO: BiscuitFields = { size: null, count: null };
const SPLINE: SplineFields = { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null };

function planOf(doc: SloydDocument, ids: readonly string[], f: BiscuitFields = AUTO): BiscuitPlan {
  const p = biscuitPlan(doc, ids, f);
  if (typeof p === 'string') throw new Error(p);
  return p;
}
const cornersOf = (doc: SloydDocument, ids: readonly string[]) => miterCorners(flatDocument(doc), ids) as MiterCorner[];
/** Part `a`'s new slots at its corner end, stored order. */
const aSlots = (_doc: SloydDocument, p: BiscuitPlan, c: MiterCorner): MiterSlot[] => p.parts.get(c.a)!.miterSlots!.filter((s) => s.end === c.endA);

/** Every corner a biscuit joint with `want` pairs of `size`, every slot on the written document fault-free. */
function joinedFaultFree(doc: SloydDocument, ids: readonly string[], p: BiscuitPlan, size: BiscuitSize, want: number) {
  const after = applyBiscuits(doc, p);
  const flat = flatDocument(after);
  const joints = biscuitJoints(flat);
  for (const c of cornersOf(doc, ids)) {
    const [i, j] = [flat.boards.findIndex((b) => b.id === c.a), flat.boards.findIndex((b) => b.id === c.b)];
    const joint = joints.find((x) => x.a === Math.min(i, j) && x.b === Math.max(i, j));
    expect(joint?.pairs.length).toBe(want);
    expect(joint!.pairs.every((x) => x.size === size)).toBe(true);
  }
  for (const b of flat.boards) for (const s of b.miterSlots ?? []) expect(miterSlotFaults(b, s, after.bandTypes)).toEqual([]);
  return after;
}

/** A slot's mouth distance from the NEARER edge of its miter face along v: for a slid slot, the edge it slid toward (ruling R9's
 *  one fence setting); for a centred one, either edge. */
const edgeDist = (b: Board, s: MiterSlot) => Math.min(s.inset, slotFace(b, s.end)!.V - s.inset - s.short);

/** The measured table (Task 7 Step 1, re-measured per corner under rulings R9–R11, and under D8 narrowed, code review R5): Auto
 *  size, count, the plate joiner's reading of each slot's CENTRE along the run (`biscuitPlace`: from the long point on a frame, from
 *  the width side on a case; ascending), the SAME at every end of every part, and EVERY slot's distance from its nearer face edge
 *  (one fence setting per action, R9). D8: a frame rounds each slot from the LONG POINT (its start there on the grid, the old
 *  stations), a case corner each inset from its NEARER end, a lone slot exactly centred (it used to be rounded in part `a`'s
 *  stored frame, so equal ends read different numbers, M2). */
const L10 = biscuitSpec('10').long / 2;
const L20 = biscuitSpec('20').long / 2;
const MEASURED: { name: string; doc: () => SloydDocument; ids: string[]; size: BiscuitSize; n: number; centres: number[]; edge: number }[] = [
  { name: '2" frame', doc: () => docOf(frame(2)), ids: FR, size: '10', n: 1, centres: [4 / 16 + L10], edge: (0.75 - 4 / 25.4) / 2 },
  { name: '2 1/2" frame', doc: () => docOf(frame(2.5)), ids: FR, size: '20', n: 1, centres: [8 / 16 + L20], edge: (0.75 - 4 / 25.4) / 2 },
  { name: '1/2" box, 4" tall', doc: () => docOf(boxParts(0.5, 4)), ids: BOX, size: '10', n: 1, centres: [2], edge: 1 / 16 },
  { name: '1/2" box, 12" tall', doc: () => docOf(boxParts(0.5, 12)), ids: BOX, size: '10', n: 3, centres: [14 / 16 + L10, 6, 12 - 14 / 16 - L10], edge: 1 / 16 },
  { name: '3/4" box, 4" tall', doc: () => docOf(boxParts(0.75, 4)), ids: BOX, size: '20', n: 1, centres: [2], edge: 5 / 16 },
  { name: '3/4" box, 12" tall', doc: () => docOf(boxParts(0.75, 12)), ids: BOX, size: '20', n: 3, centres: [13 / 16 + L20, 6, 12 - 13 / 16 - L20], edge: 5 / 16 },
];

describe('the measured Auto values (spec §8.2; the plan\'s table)', () => {
  for (const m of MEASURED) {
    it(`${m.name}: #${m.size}, ${m.n} per corner, the measured stations and inset; every corner a biscuit joint, fault-free`, () => {
      const doc = m.doc();
      const p = planOf(doc, m.ids);
      expect(p.size).toBe(m.size);
      expect(p.perCorner).toBe(m.n);
      expect(p.corners).toBe(4);
      const sp = biscuitSpec(m.size);
      // Every end of every part (both sides of every corner) reads the same centres.
      for (const b of p.parts.values()) for (const end of ['min', 'max'] as const) {
        const at = b.miterSlots!.filter((s) => s.end === end).map((s) => biscuitPlace(b, s)!.along.d).sort((x, y) => x - y);
        at.forEach((d, k) => expect(d, `${b.name} ${end}`).toBeCloseTo(m.centres[k]!, 12));
        expect(at).toHaveLength(m.n);
      }
      for (const c of cornersOf(doc, m.ids)) {
        const ss = aSlots(doc, p, c);
        for (const s of ss) {
          expect([s.stationFrom, s.insetFrom, s.biscuit, s.long, s.short, s.depth]).toEqual(['min', 'min', m.size, sp.long, sp.short, sp.depth]);
          expect('material' in s || 'through' in s).toBe(false);
        }
      }
      // R9: every slot on every part (both sides of every corner), one distance from its nearer face edge.
      for (const b of p.parts.values()) for (const s of b.miterSlots!) expect(edgeDist(b, s)).toBeCloseTo(m.edge, 12);
      joinedFaultFree(doc, m.ids, p, m.size, m.n);
    });
  }

  it('a 1 1/2" frame takes no biscuit (a #0\'s 2.14" chord is longer than its 2.12" face): refused, naming the smallest size', () => {
    expect(biscuitPlan(docOf(frame(1.5)), FR, AUTO)).toBe(biscuitTooSmall('Left', 'Top', '0'));
  });

  it('the written slot\'s keys, in order: the stopped slot\'s, then `biscuit` after `depth`; no `material`, no `through`', () => {
    const doc = docOf(frame(2));
    const s = aSlots(doc, planOf(doc, FR), cornersOf(doc, FR)[0]!)[0]!;
    expect(Object.keys(s)).toEqual(['id', 'end', 'stationFrom', 'station', 'long', 'insetFrom', 'inset', 'short', 'depth', 'biscuit']);
  });
});

describe('the rules (spec §8.2)', () => {
  it('Auto count (R11): round(run / 4"), 1..8, reduced until the PLANNED gap run/N − long is at least 1/4" (metric 100 mm, 6 mm)', () => {
    const imp = createDocument('x').units;
    expect(autoBiscuitCount(11.75, 2.5, imp)).toBe(3);   // 11.75/3 − 2.5 = 1.42
    expect(autoBiscuitCount(3.75, 2.5, imp)).toBe(1);
    expect(autoBiscuitCount(1, 0.5, imp)).toBe(1);       // round(0.25) = 0, clamped up
    expect(autoBiscuitCount(60, 2.5, imp)).toBe(8);      // round(15), clamped down
    expect(autoBiscuitCount(7.5, 3.5, imp)).toBe(2);     // round(1.875) = 2; 7.5/2 − 3.5 = 1/4 exactly
    expect(autoBiscuitCount(7.25, 3.5, imp)).toBe(1);    // 7.25/2 − 3.5 = 1/8 < 1/4 (the old N·long + (N−1)·gap test passed it)
    expect(autoBiscuitCount(152 / 25.4, 70 / 25.4, METRIC.units)).toBe(2);   // 76 − 70 = 6 mm
    expect(autoBiscuitCount(150 / 25.4, 70 / 25.4, METRIC.units)).toBe(1);   // 75 − 70 = 5 mm < 6
  });

  it('fu 842: the gap is judged on the WRITTEN stations: Count 2 #0 on a 3 9/16" frame (planned gap over 1/4", written 3.82/16) refuses; 3 5/8" plans, every written gap ≥ 1/4"; a 9 13/16" box at Count 4 refuses (mutated: the written test dropped, red)', () => {
    // Found by a scan of 2"–10" frames and boxes at 1/16" (fu 842): before the fix these planned with a written gap of
    // 3.82/16" (frame) and 3.82/16" (box), each slot's station rounded alone to 1/16" after the even centres passed R11.
    expect(biscuitPlan(docOf(frame(3.5625)), FR, { size: '0', count: 2 })).toBe(biscuitTooShort('Left', 'Top', 2, '0'));
    expect(biscuitPlan(docOf(boxParts(0.75, 9.8125)), BOX, { size: '0', count: 4 })).toBe(biscuitTooShort('Front', 'Side left', 4, '0'));
    const p = biscuitPlan(docOf(frame(3.625)), FR, { size: '0', count: 2 });
    if (typeof p === 'string') throw new Error(p);
    for (const b of p.parts.values()) for (const end of ['min', 'max'] as const) {
      const ss = b.miterSlots!.filter((s) => s.end === end).sort((x, y) => x.station! - y.station!);
      expect(ss).toHaveLength(2);
      expect(ss[1]!.station! - ss[0]!.station! - ss[0]!.long!).toBeGreaterThanOrEqual(0.25 - 1e-9);
    }
  });

  it('even spacing: biscuit i of N centred at stop0 + run·(2i+1)/(2N); on a case corner each inset from its NEARER end rounded to the NEAREST 1/16", the middle exact (the 12" box; D8)', () => {
    // By hand: run 12, stops 1/8 + 1/8, avail 11.75; #20 long 65.7 mm. Centres 0.125 + 11.75·(1, 3, 5)/6. The first slot's start
    // rounded from the near end, the last slot's far end from the far end, the lone middle one exactly centred (code review D8).
    const long = biscuitSpec('20').long;
    const r16 = (x: number) => Math.round(x * 16) / 16;
    const exact = [1, 3, 5].map((k) => 0.125 + (11.75 * k) / 6 - long / 2);
    const want = [r16(exact[0]!), exact[1]!, 12 - r16(12 - exact[2]! - long) - long];
    const doc = docOf(boxParts(0.75, 12));
    const c = cornersOf(doc, BOX)[0]!;
    aSlots(doc, planOf(doc, BOX), c).map((s) => s.station).forEach((x, k) => expect(x).toBeCloseTo(want[k]!, 12));
  });

  it('R9/R13: the slide\'s distance from the edge it slides toward is the NEAREST 1/16" to the least slide that KEEPS the 1/16" wall, else the step the other way (5/16 for #20 and 3/8 for #10 on a 3/4" box); one wall inside the edge (1/16 on a 1/2" box)', () => {
    // The wall the slot's floor leaves to the thickness faces, read off the face frame by hand (not the planner's depthLimit).
    const wall = (b: Board, s: MiterSlot) => {
      const f = slotFace(b, s.end)!;
      const t = (y: number) => f.o[2] + y * f.v[2] + s.depth * f.n[2];
      // The floor approaches ONE thickness face (n's thickness component has one sign): the wall to that face.
      return Math.min(...[s.inset, s.inset + s.short].map((y) => (f.n[2] > 0 ? b.thickness - t(y) : t(y))));
    };
    const doc = docOf(boxParts(0.75, 4));
    for (const size of ['20', '10'] as const) {
      const p = planOf(doc, BOX, { size, count: null });
      for (const c of cornersOf(doc, BOX)) {
        const A = p.parts.get(c.a)!;
        const s = aSlots(doc, p, c)[0]!;
        const V = slotFace(A, s.end)!.V;
        // The least slide by hand: the wall is linear in the inset; where it reaches 1/16, measured as the distance from the edge.
        const toLow = s.inset < (V - s.short) / 2;
        const at = (dist: number) => wall(A, { ...s, inset: toLow ? dist : V - dist - s.short });
        const [w0, w1] = [at(0), at(1)];
        const least = (1 / 16 - w0) / (w1 - w0);
        const near = Math.round(least * 16) / 16;
        const want = at(near) >= 1 / 16 - 1e-9 ? near : near + (least >= near ? 1 : -1) / 16;
        expect(edgeDist(A, s)).toBeCloseTo(want, 12);
        expect(wall(A, s)).toBeGreaterThanOrEqual(1 / 16 - 1e-9);   // R13: rounding never undoes the wall
      }
    }
    // Measured: #20 at 5/16 from the outside edge (the nearest step keeps the wall); #10's least slide is 0.426 from the edge, its
    // nearest step 7/16 would leave a 0.051" wall, so R13 takes the step the other way, 3/8 (a 0.095" wall).
    const c0 = cornersOf(doc, BOX)[0]!;
    const p20 = planOf(doc, BOX, { size: '20', count: null });
    expect(edgeDist(p20.parts.get(c0.a)!, aSlots(doc, p20, c0)[0]!)).toBeCloseTo(5 / 16, 12);
    const p10 = planOf(doc, BOX, { size: '10', count: null });
    const s10 = aSlots(doc, p10, c0)[0]!;
    expect(edgeDist(p10.parts.get(c0.a)!, s10)).toBeCloseTo(3 / 8, 12);
    expect(wall(p10.parts.get(c0.a)!, s10)).toBeGreaterThanOrEqual(1 / 16);
    expect(wall(p10.parts.get(c0.a)!, { ...s10, inset: s10.inset + Math.sign((slotFace(p10.parts.get(c0.a)!, s10.end)!.V - s10.short) / 2 - s10.inset) / 16 })).toBeLessThan(1 / 16);
    // Centred, #0 fits with no slide (unrounded, the face's middle).
    const p0 = planOf(doc, BOX, { size: '0', count: null });
    const s0 = aSlots(doc, p0, c0)[0]!;
    expect(s0.inset).toBeCloseTo((slotFace(p0.parts.get(c0.a)!, s0.end)!.V - s0.short) / 2, 12);
    // The 1/2" box's #10 stops at the edge rule on EVERY slot: its mouth one wall (1/16") inside the face's edge.
    const half = docOf(boxParts(0.5, 4));
    const ph = planOf(half, BOX);
    for (const b of ph.parts.values()) for (const s of b.miterSlots!) expect(edgeDist(b, s)).toBeCloseTo(1 / 16, 12);
  });

  it('a typed size and a typed count are used as typed', () => {
    const doc = docOf(boxParts(0.75, 12));
    const p = planOf(doc, BOX, { size: '0', count: 2 });
    expect([p.size, p.perCorner]).toEqual(['0', 2]);
    joinedFaultFree(doc, BOX, p, '0', 2);
  });

  it('perCorner is null when Auto gives the corners different counts (KM-R8); the note then names no number', () => {
    // Two boxes in one selection, 4" and 12" tall: measured 1 and 3 per corner.
    const tall = boxParts(0.75, 12).map((b) => ({ ...b, id: `t${b.id}`, name: `Tall ${b.name}`, position: [b.position[0] + 40, b.position[1], b.position[2]] as [number, number, number] }));
    const doc = docOf([...boxParts(0.75, 4), ...tall]);
    const p = planOf(doc, [...BOX, ...tall.map((b) => b.id)]);
    expect(p.corners).toBe(8);
    expect(p.perCorner).toBeNull();
    // The note names the size (doubled biscuits spec §8.2, fu 861 item 2, approved copy).
    expect(biscuitedNote(8, null, p.size, p.rows)).toBe(`Biscuited 8 corners with #${p.size} biscuits`);
    expect(biscuitedNote(4, 3, '20', 1)).toBe('Biscuited 4 corners, 3 #20 biscuits each');
    expect(biscuitedNote(1, 1, '20', 1)).toBe('Biscuited 1 corner, 1 #20 biscuit each');
  });

  it('Auto size is ONE size for the action: the largest that fits every corner (a 2" and a 2 1/2" frame together take #10)', () => {
    const wide = frame(2.5).map((b) => ({ ...b, id: `w${b.id}`, name: `Wide ${b.name}`, position: [b.position[0] + 40, b.position[1], b.position[2]] as [number, number, number] }));
    const doc = docOf([...frame(2), ...wide]);
    expect(planOf(doc, [...FR, ...wide.map((b) => b.id)]).size).toBe('10');
  });

  // D8: the 12" box, since a lone slot (the 4" box's) now sits exactly centred, which is off the mm grid by design; its first slot is
  // rounded from its near end, so on whole mm.
  it('Review Focus 5, metric: the same long, depth and short as imperial; a\'s first station and the slide (from its edge) on whole mm', () => {
    const imp = planOf(docOf(boxParts(0.75, 12)), BOX);
    const doc = docOf(boxParts(0.75, 12), METRIC);
    const met = planOf(doc, BOX);
    expect(met.size).toBe(imp.size);
    const c = cornersOf(doc, BOX)[0]!;
    const [m] = aSlots(doc, met, c);
    const [i] = aSlots(doc, imp, c);
    expect([m!.long, m!.depth, m!.short]).toEqual([i!.long, i!.depth, i!.short]);
    const mm = (x: number) => Math.abs(x * 25.4 - Math.round(x * 25.4)) <= 1e-9;
    expect(mm(m!.station!)).toBe(true);
    // R9: every slot's distance from the edge it slid toward is a whole mm, the same on every part. Measured: #20 at 7 mm (R13:
    // the nearest step, 8 mm, would leave less than the 2 mm wall, so the step the other way).
    for (const b of met.parts.values()) for (const x of b.miterSlots!) expect(edgeDist(b, x)).toBeCloseTo(7 / 25.4, 12);
    expect(mm(edgeDist(met.parts.get(c.a)!, m!))).toBe(true);
  });

  it('C13 through a MIRRORED instance: the stored slots are min-flagged and equal the unmirrored plan\'s', () => {
    const values = (doc: SloydDocument) => {
      const ids = worldParts(doc).map((b) => b.id);
      const after = applyBiscuits(doc, planOf(doc, ids));
      return (after.definitions[0]!.boards as Board[]).map((b) => b.miterSlots!.map(({ id: _id, ...rest }) => rest));
    };
    const d: Definition = { id: 'd', boards: boxParts(0.75, 4), instances: [], hardware: [] };
    const placed = (mirrored: boolean) => docOf([], { definitions: [d],
      instances: [{ id: 'i', name: 'Box', definition: 'd', position: [3, 0, 2], rotation: 0, ...(mirrored ? { mirrored: true as const } : {}) }] });
    const plain = values(placed(false));
    const mirrored = values(placed(true));
    expect(mirrored.length).toBe(plain.length);
    mirrored.forEach((ss, i) => ss.forEach((s, k) => {
      const t = plain[i]![k]!;
      expect([s.stationFrom, s.insetFrom, s.end, s.biscuit]).toEqual(['min', 'min', t.end, t.biscuit]);
      for (const key of ['station', 'long', 'inset', 'short', 'depth'] as const) expect(s[key]).toBeCloseTo(t[key]!, 12);
    }));
    // R9 through the mirror: the slid #20 is 5/16 from its edge on every stored slot.
    const after = applyBiscuits(placed(true), planOf(placed(true), worldParts(placed(true)).map((b) => b.id)));
    for (const b of after.definitions[0]!.boards as Board[]) for (const x of b.miterSlots!) expect(edgeDist(b, x)).toBeCloseTo(5 / 16, 12);
  });
});

// fu 844(2), its mechanism replaced by D8 (code review R5): `flipW` (rounding in part `a`'s stored frame) is gone; a frame corner rounds
// from the LONG POINT, which a mirror carries with the geometry, so the purpose holds with no mirror logic at all.
describe('fu 844(2): a width-mirrored UPRIGHT part plans the unmirrored stations, each on the grid from the long point', () => {
  it('the 2" frame through a MIRRORED instance: every corner\'s part `a` stores the unmirrored plan\'s stations, on the 1/16" grid from the long point', () => {
    const d: Definition = { id: 'd', boards: frame(2), instances: [], hardware: [] };
    const placed = (mirrored: boolean) => docOf([], { definitions: [d],
      instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [3, 0, 2], rotation: 0, ...(mirrored ? { mirrored: true as const } : {}) }] });
    /** Every stored (definition) slot's station by part and end, and each corner's part `a` with its mirror dimension. */
    const run = (doc: SloydDocument) => {
      const ids = worldParts(doc).map((b) => b.id);
      const after = applyBiscuits(doc, planOf(doc, ids));
      const stations = new Map<string, MiterSlot>((after.definitions[0]!.boards as Board[]).flatMap((b) => b.miterSlots!.map((x) => [`${b.id}.${x.end}`, x] as [string, MiterSlot])));
      const as = cornersOf(doc, ids).map((c) => ({ key: `${c.a.split('/').pop()}.${c.endA}`, dim: mirrorDim(worldParts(doc).find((b) => b.id === c.a)!) }));
      return { stations, as };
    };
    const plain = run(placed(false));
    const mirrored = run(placed(true));
    // The premise: through the mirror some corner's `a` is an upright stile (mirrored along its WIDTH), where flipW applies.
    const flipped = mirrored.as.filter((x) => x.dim === 'width');
    expect(flipped.length).toBeGreaterThan(0);
    // The 2" frame's face is U = 2√2 and a #10 is 2.362 long: U − long is off the 1/16" grid, so a station rounded in the
    // mirrored frame lands off it.
    expect(Math.abs(((2 * Math.SQRT2 - biscuitSpec('10').long) * 16) % 1)).toBeGreaterThan(0.1);
    const def = placed(true).definitions[0]!.boards as Board[];
    for (const { key } of flipped) {
      const x = mirrored.stations.get(key)!;
      expect(x.stationFrom, key).toBe('min');
      expect(x.station, key).toBe(plain.stations.get(key)!.station);
      // On the grid as the long point reads it (the bench text's reading, less half the slot): the stored part's own face.
      const b = { ...def.find((p) => p.id === key.split('.')[0])!, miterSlots: [x] };
      expect(Number.isInteger(Math.round((biscuitPlace(b, x)!.along.d - x.long! / 2) * 16 * 1e6) / 1e6), `${key}`).toBe(true);
    }
  });
});

describe('the refusals, each before any write (spec §8.3)', () => {
  const doc = docOf(frame(2));

  it('the fields: a typed Count a whole number 1..8; no corner', () => {
    for (const count of [0, 9, 1.5, NaN]) expect(biscuitPlan(doc, FR, { size: null, count })).toBe(BISCUIT_COUNT);
    expect(biscuitPlan(doc, ['L'], AUTO)).toBe(BISCUIT_NO_CORNER);
  });

  it('a typed size that does not fit names that size; a typed count that does not fit names the count and size', () => {
    expect(biscuitPlan(doc, FR, { size: '20', count: null })).toBe(biscuitTooSmall('Left', 'Top', '20'));
    expect(biscuitPlan(doc, FR, { size: null, count: 2 })).toBe(biscuitTooShort('Left', 'Top', 2, '10'));
    expect(biscuitTooSmall('Left', 'Top', '0')).toBe('The miter between Left and Top is too small for a #0 biscuit.');
    expect(biscuitTooShort('Left', 'Top', 2, '10')).toBe('The miter between Left and Top is too short for 2 #10 biscuits.');
  });

  it('a leaning part and ratios that differ speak biscuit words', () => {
    const [L, ...rest] = frame(2);
    expect(biscuitPlan(docOf([{ ...L!, lean: { x: 1e-12, z: 0, face: 'width' } }, ...rest]), FR, AUTO)).toBe(biscuitLeaning('Left'));
    expect(biscuitPlan(docOf([stile('L', 'Left', 0, -1, { ratio: 2 }), rail('T', 'Top', true, { ratio: 0.5 })]), ['L', 'T'], AUTO)).toBe(biscuitRatios('Left', 'Top'));
  });

  it('fu 844(1): the corner finder\'s other refusals speak biscuit words, through biscuitCorners and biscuitPlan alike', () => {
    /** The sentence both entry points return (the panel's gate reads `biscuitCorners`, the action `biscuitPlan`). */
    const both = (boards: Board[], ids: string[]) => {
      const d = docOf(boards);
      const viaCorners = biscuitCorners(flatDocument(d), ids);
      expect(biscuitPlan(d, ids, AUTO)).toBe(viaCorners);
      return viaCorners;
    };
    // A compound miter (a scarf tilted across its thickness).
    const [A, B] = scarf(1);
    const tilt = (b: Board, from: 'min' | 'max'): Board => ({ ...b, angleCuts: [{ ...b.angleCuts[0]!, across: { rise: 0.2, from } }] });
    expect(both([tilt(A!, 'min'), tilt(B!, 'max')], ['A', 'B'])).toBe(biscuitCompound('A', 'max'));
    expect(biscuitCompound('A', 'max')).toBe('The miter at A\'s length max end is compound — a biscuit needs a single miter.');
    // An offset miter (its line runs to neither corner of the end).
    const c = A!.angleCuts[0]!;
    const offset: Board = { ...A!, angleCuts: [{ ...c, points: c.points.map(([p, q]) => [p, q + 0.2]) as typeof c.points }] };
    expect(both([offset, { ...B!, position: [B!.position[0] - 0.2, 0, 0] }], ['A', 'B'])).toBe(biscuitOffset('A', 'max'));
    expect(biscuitOffset('A', 'max')).toBe('The miter at A\'s length max end doesn\'t run to a corner of the end — a biscuit needs a plain miter.');
    // An end meeting two parts (a second top rail on the first).
    const two = [...frame(2), { ...rail('T', 'Top', true, { width: 2 }), id: 'T2', name: 'Top copy' }];
    expect(both(two, [...FR, 'T2'])).toBe(biscuitTwoParts('Left', 'max'));
    expect(biscuitTwoParts('Left', 'max')).toBe('The miter at Left\'s length max end meets two parts — select only the pair to biscuit.');
    // A frame-type miter against a case-type one (the stile modelled thickness-wide: its miter runs along its thickness).
    const b = createBoard({ id: 'L', name: 'Left', posture: 'upright', rotation: 90, position: [0, 0, 0], length: 12, width: 0.75, thickness: 1.5 });
    const L = { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: endFacing(b, 1, 1), across: 'thickness', longSide: endFacing(b, 0, -1), ratio: 1 }, b) }] };
    expect(both([L, rail('T', 'Top', true)], ['L', 'T'])).toBe(biscuitDifferentWays('Left', 'thickness', 'Top', 'width'));
    expect(biscuitDifferentWays('Left', 'thickness', 'Top', 'width')).toBe('Left is mitered across its thickness and Top across its width — a biscuit needs both mitered the same way.');
  });

  it('an end already biscuited, splined, keyed or dowelled', () => {
    const biscuited = applyBiscuits(doc, planOf(doc, ['L', 'T']));
    expect(biscuitPlan(biscuited, FR, AUTO)).toBe(biscuitAlready('Left', 'max'));
    const splined = applySplines(doc, splinePlan(doc, ['L', 'T'], SPLINE) as never);
    expect(biscuitPlan(splined, FR, AUTO)).toBe(biscuitAlreadySplined('Left', 'max'));
    const keyed = applyKeys(doc, keyPlan(doc, ['L', 'T'], { count: null, kerf: null, depth: null, material: null }) as never);
    expect(biscuitPlan(keyed, FR, AUTO)).toBe(biscuitAlreadyKeyed('Left', 'max'));
    const dowelled = applyDowels(doc, dowelPlan(doc, ['L', 'T'], { count: null, diameter: null, depth: null }) as never);
    expect(biscuitPlan(dowelled, FR, AUTO)).toBe(biscuitAlreadyDowelled('Left', 'max'));
    expect(biscuitAlready('Left', 'max')).toBe('The miter at Left\'s length max end is already biscuited; remove its biscuit slots first.');
  });

  it('both ways: Spline, Key and Dowel the miters on a biscuited end each return the biscuit sentence', () => {
    const biscuited = applyBiscuits(doc, planOf(doc, ['L', 'T']));
    expect(splinePlan(biscuited, FR, SPLINE)).toBe(splineAlreadyBiscuited('Left', 'max'));
    expect(keyPlan(biscuited, FR, { count: null, kerf: null, depth: null, material: null })).toBe(keyAlreadyBiscuited('Left', 'max'));
    expect(dowelPlan(biscuited, FR, { count: null, diameter: null, depth: null })).toBe(dowelAlreadyBiscuited('Left', 'max'));
    expect(splineAlreadyBiscuited('Left', 'max')).toBe(biscuitAlready('Left', 'max'));
  });

  it('a planned slot fault, named by kind: a bore through the slot\'s place (meets); the bore elsewhere plans', () => {
    const p = planOf(doc, FR);
    const L = p.parts.get('L')!;
    const s = L.miterSlots!.find((x) => x.end === 'max')!;
    const f = slotFace(L, 'max')!;
    // The mouth's middle, a little into the wood, read off the face frame.
    const at = [0, 1, 2].map((k) => f.o[k]! + (s.station! + s.long! / 2) * f.u[k]! + (s.inset + s.short / 2) * f.v[k]! + 0.1 * f.n[k]!);
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: at[0]!, count: 1, pitch: 0, acrossFrom: 'min', inset: at[1]! };
    const holed = (r: HoleRow) => docOf(frame(2).map((b) => (b.id === 'L' ? { ...b, holes: [r] } : b)));
    expect(biscuitPlan(holed(row), FR, AUTO)).toBe(biscuitFault('Left', 'max', 'meets'));
    expect(typeof biscuitPlan(holed({ ...row, station: 6 }), FR, AUTO)).toBe('object');
    expect(biscuitFault('Left', 'max', 'meets')).toBe('The biscuit slot in the miter at Left\'s length max end would run into another cut, hole or joint.');
  });

  it('biscuitText\'s written-out end phrase is splineText\'s endMiter', () => {
    expect(biscuitAlready('Left', 'min')).toContain(endMiter('Left', 'min').replace(/^t/, 'T'));
    expect(biscuitFault('Top', 'max', 'size')).toContain(endMiter('Top', 'max'));
  });
});

describe('the hardware type (spec §8.3, C8)', () => {
  it('created once when none is marked: `#10 biscuits`, pack 100, no price, marked; appended in the same document', () => {
    const doc = docOf(frame(2));
    const p = planOf(doc, ['L', 'T']);
    expect(p.newType).toEqual({ id: expect.any(String), name: '#10 biscuits', packSize: 100, pricePerPack: null, biscuit: '10' });
    expect(Object.keys(p.newType!)).toEqual(['id', 'name', 'packSize', 'pricePerPack', 'biscuit']);
    expect(biscuitTypeName('20')).toBe('#20 biscuits');
    const after = applyBiscuits(doc, p);
    expect(after.hardwareTypes).toEqual([p.newType]);
    // A second run on the other corners reuses it.
    const q = planOf(after, ['R', 'B']);
    expect(q.newType).toBeNull();
    expect(applyBiscuits(after, q).hardwareTypes).toEqual([p.newType]);
  });

  it('a user-renamed marked type is reused as it is; an unmarked type of the same name is not taken, and the new one is renamed unique', () => {
    const mine: HardwareType = { id: 'h1', name: 'Lamello #10', packSize: 1000, pricePerPack: 40, biscuit: '10' };
    const doc = docOf(frame(2), { hardwareTypes: [mine] });
    const p = planOf(doc, FR);
    expect(p.newType).toBeNull();
    expect(applyBiscuits(doc, p).hardwareTypes).toEqual([mine]);
    const other: HardwareType = { id: 'h2', name: '#10 biscuits', packSize: 50, pricePerPack: null };
    const q = planOf(docOf(frame(2), { hardwareTypes: [other] }), FR);
    expect(q.newType!.biscuit).toBe('10');
    expect(q.newType!.name).not.toBe('#10 biscuits');
  });

  it('a #20 marked type does not serve #10 slots', () => {
    const doc = docOf(frame(2), { hardwareTypes: [{ id: 'h1', name: 'Twenties', packSize: 100, pricePerPack: null, biscuit: '20' }] });
    expect(planOf(doc, FR).newType!.biscuit).toBe('10');
  });
});
