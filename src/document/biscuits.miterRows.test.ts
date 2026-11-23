import { describe, expect, it } from 'vitest';
import { biscuitPlace } from './miterSlots';
import { buildCutList, createDocument, migrateDocument } from './document';
import type { Board, Definition, MiterSlot, SloydDocument } from './types';
import { boxParts, BOX, rail, stile } from './splineFixtures';
import { biscuitSpec } from './biscuitModel';
import { hardwareTotals } from './hardware';
import { linksToShapes } from './linksToShapes';
import { slotFace } from './miterSlots';
import { miterSlotFaults } from './miterSlotFaults';
import { biscuitJoints, miterCorners, type MiterCorner } from './splines';
import { flatDocument, worldParts } from './tree';
import { applyBiscuits, biscuitCorners, biscuitPlan, type BiscuitFields, type BiscuitPlan } from './biscuits';
import { biscuitedNote, biscuitNoRoomRows, biscuitTooShort } from './biscuitText';
import type { BiscuitSize } from './types';

/*
 * Doubled biscuits Task 4 (spec §3–§5, fu 833): two rows in Biscuit the miters. Every expected number is worked by hand in the
 * comments, never read off the planner. Constants: the #20 kerf `short` = 4 mm = 0.157480"; #20 depth 12.3 mm = 0.484252"; #10
 * depth 10 mm = 0.393701" (kerf 4 mm too); the wall 1/16"; the web 1/8"; the grid 1/16". Two rows sit at `c` from each across edge
 * of the shared miter face (`w` wide): `c` is the 1/16" step nearest w/3 inside
 *   [short/2 + wall, (w − short − web)/2]                          (mouth walls, web; lower 0.078740 + 0.0625 = 0.141240)
 * and, on a CASE miter, above the long-point depth bound: the inward normal heads toward the outside face at 45°, so at slope
 * distance s from the long point the depth room is s − √2·wall; the binding mouth edge is at s = c − short/2, so
 *   c ≥ depth + √2·wall + short/2                                  (#20: 0.484252 + 0.088388 + 0.078740 = 0.651380).
 * A frame miter's normal has no thickness component: no depth bound across.
 */

const AUTO: BiscuitFields = { size: null, count: null };
const SHORT = biscuitSpec('20').short;
const SQ2 = Math.SQRT2;
const g16 = (n: number) => n / 16;
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, ...over });
/** A frame `w` wide and `t` thick, 12" outside, mitered at 45°, shifted `dx` along X, ids prefixed `p`. */
const frame = (w: number, t: number, dx = 0, p = '') => [
  stile(`${p}L`, `${p}Left`, dx, -1, { width: w, thickness: t }), stile(`${p}R`, `${p}Right`, dx + 12 - w, 1, { width: w, thickness: t }),
  rail(`${p}T`, `${p}Top`, true, { width: w, thickness: t, x: dx }), rail(`${p}B`, `${p}Bottom`, false, { width: w, thickness: t, x: dx }),
];
const FR = ['L', 'R', 'T', 'B'];

function planOf(doc: SloydDocument, ids: readonly string[], f: BiscuitFields = AUTO): BiscuitPlan {
  const p = biscuitPlan(doc, ids, f);
  if (typeof p === 'string') throw new Error(p);
  return p;
}
const cornersOf = (doc: SloydDocument, ids: readonly string[]) => miterCorners(flatDocument(doc), ids) as MiterCorner[];
/** A slot's centre across its miter face from v = 0, either encoding. */
const centreV = (b: Board, s: MiterSlot) => {
  const V = slotFace(b, s.end)!.V;
  return s.insetFrom === 'max' ? V - s.inset - s.short / 2 : s.inset + s.short / 2;
};
/** The distinct across centres (to 1e-9) of part `b`'s slots at end `end`, ascending. */
const centresAt = (b: Board, end: 'min' | 'max') => b.miterSlots!.filter((s) => s.end === end).map((s) => centreV(b, s))
  .sort((x, y) => x - y).filter((x, i, a) => i === 0 || x - a[i - 1]! > 1e-9);

/** Every corner a biscuit joint with `want` pairs of `size`, every slot on the written document fault-free (`biscuits.plan.test.ts`' own). */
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
/** The JSON of a document with every minted id renumbered in order of first appearance. */
function canonical(doc: SloydDocument): string {
  const seen = new Map<string, string>();
  return JSON.stringify(doc).replace(/id_[0-9a-z]+_[0-9a-z]+/g, (m) => {
    if (!seen.has(m)) seen.set(m, `#${seen.size}`);
    return seen.get(m)!;
  });
}

describe('two rows across a thick miter (spec §3)', () => {
  it('a 1 1/2" thick flat frame on Auto: two rows, c from each thickness face = rowDistance on that span; every slot fault-free and paired; 2N biscuits', () => {
    // Frame miter: the shared face's v runs along the thickness, w = 1.5. c ∈ [0.141240, (1.5 − 0.157480 − 0.125)/2 = 0.608760];
    // w/3 = 0.5 = 8/16 exactly, inside: c = 1/2", centres 1/2" and 1" from v = 0 on every end.
    const doc = docOf(frame(2.5, 1.5));
    const p = planOf(doc, FR);
    // #20 and one per row, as the 2 1/2" frame at 3/4" (the measured table in biscuits.plan.test.ts: a frame miter's run along u
    // does not depend on its thickness).
    expect([p.size, p.perCorner, p.rows, p.corners]).toEqual(['20', 1, 2, 4]);
    for (const b of p.parts.values()) for (const end of ['min', 'max'] as const) {
      expect(centresAt(b, end)).toHaveLength(2);
      expect(centresAt(b, end)[0]).toBeCloseTo(0.5, 12);
      expect(centresAt(b, end)[1]).toBeCloseTo(1.5 - 0.5, 12);
      // One station, shared by both rows.
      expect(new Set(b.miterSlots!.filter((s) => s.end === end).map((s) => s.station)).size).toBe(1);
    }
    // Every slot's start from the LONG POINT (D8: a frame rounds from it, whichever part is side `a`): the measured 2 1/2" frame's
    // single station, 1/2", on every end of every part.
    for (const b of p.parts.values()) for (const s of b.miterSlots!) expect(biscuitPlace(b, s)!.along.d - s.long! / 2).toBeCloseTo(0.5, 12);
    const after = joinedFaultFree(doc, FR, p, '20', 2);
    // 2N biscuits per corner (N = 1), 4 corners: 8.
    expect(hardwareTotals(after).find((x) => x.type.biscuit === '20')!.total).toBe(8);
  });

  it('a 1 1/4" case miter typed 2, #20: c = 11/16" from each edge of the slope span (the long-point depth bound, interval [0.651, 0.743])', () => {
    // w = 1.25·√2 = 1.767767; the long-point bound 0.651380; the web bound (1.767767 − 0.157480 − 0.125)/2 = 0.742643. Steps
    // inside: 11/16 = 0.6875 only (10/16 = 0.625 below, 12/16 = 0.75 above). w/3 = 0.589 (9/16 nearest) is outside it.
    const t = 1.25;
    const doc = docOf(boxParts(t, 4));
    const p = planOf(doc, BOX, { size: '20', count: null, rows: 2 });
    expect([p.size, p.perCorner, p.rows]).toEqual(['20', 1, 2]);
    for (const b of p.parts.values()) for (const end of ['min', 'max'] as const) {
      const cs = centresAt(b, end);
      expect(cs).toHaveLength(2);
      expect(cs[0]).toBeCloseTo(g16(11), 12);
      expect(cs[1]).toBeCloseTo(t * SQ2 - g16(11), 12);
    }
    joinedFaultFree(doc, BOX, p, '20', 2);
  });

  it('a 3/4" case miter typed 2: refused, The miter between … has no room for 2 rows of #20 biscuits.', () => {
    // w = 0.75·√2 = 1.060660; the web bound (1.060660 − 0.157480 − 0.125)/2 = 0.389090 < the long-point bound 0.651380: empty.
    // Size Auto steps down and fails too (#10's bound 0.393701 + 0.088388 + 0.078740 = 0.560829; #0's depth 8 mm, 0.314961 +
    // 0.167128 = 0.482089: both above 0.389090), naming the smallest tried, #0 (C10).
    const doc = docOf(boxParts(0.75, 4));
    const [A, B] = (biscuitCorners(flatDocument(doc), BOX) as { sides: { b: Board }[] }[])[0]!.sides;
    expect(biscuitPlan(doc, BOX, { size: '20', count: null, rows: 2 })).toBe(biscuitNoRoomRows(A!.b.name, B!.b.name, '20'));
    expect(biscuitPlan(doc, BOX, { size: null, count: null, rows: 2 })).toBe(biscuitNoRoomRows(A!.b.name, B!.b.name, '0'));
    expect(biscuitNoRoomRows('Front', 'Side left', '20')).toBe('The miter between Front and Side left has no room for 2 rows of #20 biscuits.');
  });

  it('exactly 1 1/2" doubles on Auto; 1 7/16" does not (Review Focus 1)', () => {
    // 1.5 ≥ thick (1.5): two rows (c = 1/2", as above). 1 7/16 = 1.4375 < 1.5: one row, centred EXACTLY, inset (T − short)/2,
    // though two rows would fit it (c ∈ [0.141240, (1.4375 − 0.157480 − 0.125)/2 = 0.577510]): the gate is the thickness.
    expect(planOf(docOf(frame(2.5, 1.5)), FR).rows).toBe(2);
    const T = 1.4375;
    const doc = docOf(frame(2.5, T));
    const p = planOf(doc, FR);
    expect(p.rows).toBe(1);
    for (const b of p.parts.values()) for (const s of b.miterSlots!) expect(s.inset).toBeCloseTo((T - SHORT) / 2, 12);
    expect(planOf(doc, FR, { ...AUTO, rows: 2 }).rows).toBe(2);
  });

  it('a case miter is thick by its THICKNESS, never its slanted face (spec §4): 1 1/4" stays one row on Auto; 1 1/2" doubles, c = 11/16"', () => {
    // 1 1/4" box: its face is 1.25·√2 = 1.77" across, but the stock across is 1.25 < 1.5: one row.
    expect(planOf(docOf(boxParts(1.25, 4)), BOX).rows).toBe(1);
    // 1 1/2" box: w = 1.5·√2 = 2.121320; c ∈ [0.651380, (2.121320 − 0.157480 − 0.125)/2 = 0.919420]; w/3 = 0.707107: 11/16 =
    // 0.6875 (0.0196 away) beats 12/16 = 0.75 (0.0429 away).
    const t = 1.5;
    const doc = docOf(boxParts(t, 4));
    const p = planOf(doc, BOX);
    expect([p.size, p.rows]).toEqual(['20', 2]);
    for (const b of p.parts.values()) for (const end of ['min', 'max'] as const) {
      const cs = centresAt(b, end);
      expect(cs[0]).toBeCloseTo(g16(11), 12);
      expect(cs[1]).toBeCloseTo(t * SQ2 - g16(11), 12);
    }
    joinedFaultFree(doc, BOX, p, '20', 2 * p.perCorner!);
  });

  it('typed 2 with Size Auto steps down sizes (C10): a 1 1/8" case miter takes two rows of #10, c = 9/16"', () => {
    // w = 1.125·√2 = 1.590990; the web bound (1.590990 − 0.157480 − 0.125)/2 = 0.654255 (the same for every 4 mm kerf).
    // #20: [0.651380, 0.654255] holds no 1/16" step (10/16 = 0.625, 11/16 = 0.6875): no room.
    // #10: [0.560829, 0.654255] holds 9/16 = 0.5625 and 10/16 = 0.625; w/3 = 0.530330, so 9/16. (Neither end is within 1e-3 of a
    // step: 0.5625 − 0.560829 = 0.00167.)
    const t = 1.125;
    const doc = docOf(boxParts(t, 4));
    const p = planOf(doc, BOX, { size: null, count: null, rows: 2 });
    expect([p.size, p.rows]).toEqual(['10', 2]);
    for (const b of p.parts.values()) for (const end of ['min', 'max'] as const) {
      const cs = centresAt(b, end);
      expect(cs[0]).toBeCloseTo(g16(9), 12);
      expect(cs[1]).toBeCloseTo(t * SQ2 - g16(9), 12);
    }
    joinedFaultFree(doc, BOX, p, '10', 2 * p.perCorner!);
  });

  it('a thick and a thin corner on Auto: one size, rows 2 and 1, plan.rows === null, the note says with #20 biscuits', () => {
    // Two 2 1/2" frames apart: one 1 1/2" thick (two rows of #20, as above), one 3/4" (one row of #20, the measured table).
    const doc = docOf([...frame(2.5, 1.5), ...frame(2.5, 0.75, 20, 't')]);
    const ids = [...FR, ...FR.map((x) => `t${x}`)];
    const p = planOf(doc, ids);
    expect([p.size, p.corners, p.perCorner, p.rows]).toEqual(['20', 8, 1, null]);
    for (const [id, b] of p.parts) for (const end of ['min', 'max'] as const) {
      expect(b.miterSlots!.filter((s) => s.end === end)).toHaveLength(id.startsWith('t') ? 1 : 2);
    }
    expect(biscuitedNote(p.corners, p.perCorner, p.size, p.rows)).toBe('Biscuited 8 corners with #20 biscuits');
  });

  it('Rows 1 is byte for byte the single-row plan', () => {
    // On the 1 1/2" frame: one row centred EXACTLY (no slide on a frame miter), inset (1.5 − short)/2, the measured station 1/2".
    const T = 1.5;
    const doc = docOf(frame(2.5, T));
    const p = planOf(doc, FR, { ...AUTO, rows: 1 });
    expect([p.size, p.perCorner, p.rows]).toEqual(['20', 1, 1]);
    for (const b of p.parts.values()) {
      expect(b.miterSlots).toHaveLength(2);
      for (const s of b.miterSlots!) expect(s.inset).toBeCloseTo((T - SHORT) / 2, 12);
    }
    for (const b of p.parts.values()) for (const s of b.miterSlots!) expect(biscuitPlace(b, s)!.along.d - s.long! / 2).toBeCloseTo(0.5, 12);
    joinedFaultFree(doc, FR, p, '20', 1);
    // On a thin frame (not thick), Rows omitted, null and 1 write the same document.
    const thin = docOf(frame(2.5, 0.75));
    const base = canonical(applyBiscuits(thin, planOf(thin, FR)));
    expect(canonical(applyBiscuits(thin, planOf(thin, FR, { ...AUTO, rows: 1 })))).toBe(base);
    expect(canonical(applyBiscuits(thin, planOf(thin, FR, { ...AUTO, rows: null })))).toBe(base);
  });

  it('a rabbet near ONE row (Review Focus 3): both rows take the larger stop at each end, on either face', () => {
    // The 1 1/2" frame (rows centred 1/2" and 1" from v = 0) rabbeted 3/8" into the width at each part's inside edge (the short
    // points' side) and 1/2" deep from one thickness face: it reaches v ∈ [0, 1/2] from that face, so it crosses the near row's
    // kerf (0.5 ± 0.0787) and misses the far row's (1 ± 0.0787). Each row's own stops differ; both rows share the LARGER, so the
    // far row's smaller stop never leaves the near row's slot in the rabbet. Run once with the rabbet at each face: the near row is
    // row 0 on one and row 1 on the other, so taking either row's stops alone faults a slot on one of them.
    const inside: Record<string, 'min' | 'max'> = { L: 'max', R: 'min', T: 'min', B: 'max' };
    const rabbeted = (back: boolean) => frame(2.5, 1.5).map((b): Board => {
      const backFrom = b.id === 'L' || b.id === 'R' ? 'min' : 'max';
      const from = back ? backFrom : backFrom === 'min' ? 'max' : 'min';
      return { ...b, cuts: [{ id: 'rb', face: 'thickness', from, across: 'length', offset: inside[b.id] === 'max' ? b.width - 0.375 : 0, width: 0.375, depth: 0.5, stopMin: 0, stopMax: 0 }] };
    });
    for (const back of [true, false]) {
      const doc = docOf(rabbeted(back));
      const p = planOf(doc, FR);
      expect([p.size, p.rows]).toEqual(['20', 2]);
      // One station per end, shared by both rows.
      for (const b of p.parts.values()) for (const end of ['min', 'max'] as const) {
        expect(new Set(b.miterSlots!.filter((s) => s.end === end).map((s) => s.station)).size).toBe(1);
      }
      joinedFaultFree(doc, FR, p, '20', 2);
    }
  });

  it('a typed Count two rows\' stops leave no room for, on Rows Auto: one row at the same size (final review, DB-R9, as the butt planner); typed Rows 2 refuses', () => {
    // A 5" wide, 1 1/2" thick frame (thick), rabbeted 1 1/4" into the width at each part's inside edge (the short points' side),
    // 1/2" deep from the back face: v ∈ [0, 1/2], so it crosses the near row's kerf (centred 1/2", 0.42..0.58) and misses the far
    // row's (1 ± 0.079) and the single centred row's (0.75 ± 0.079, 0.67..0.83). Typed Count 2, #20 (Auto's first size).
    // The run: the 45° miter face, 5·√2 = 7.07107". #20 chord long = 2·√(2·50·12.3 − 12.3²) mm = 65.687 mm = 2.58612"; Count 2
    // fits (R11) when avail ≥ 2·(long + 1/4) = 5.67224".
    // One row: no rabbet in its box. At the long point (the acute 45° wedge) a lens point x along the face from the slot end and
    // δ deep is (x − δ)/√2 from the outside edge, least at the chord end (the arc's slope there, tan(asin(1.293/1.9685)) = 0.87,
    // is under 1), so the stock need is √2·wall = 0.0884; plus the 1/8" allowance, up to the 1/16": ≤ 4/16. At the short point
    // (the obtuse 135° wedge) the wood only widens inward: the need is the allowance, ≤ 4/16 rounded. avail₁ ≥ 7.07107 − 0.5 =
    // 6.57107 ≥ 5.67224 (margin 0.90"): Count 2 fits one row.
    // Two rows: both share the LARGER stop at each end. At the short end the near row's chord end, at the surface (δ = 0), must
    // clear the rabbet across the width: s0/√2 ≥ 1 1/4", s0 ≥ 1.76777, plus the allowance: ≥ 1.89277; at the long end ≥ the
    // allowance 1/8". avail₂ ≤ 7.07107 − 1.89277 − 0.125 = 5.05330 < 5.67224 (margin 0.62"): no room for Count 2 in two rows,
    // though one #20 fits: each stop rounds up less than 1/16" past its need (the long end's need ≤ 0.0884 + 1/8 as above), so
    // avail₂ ≥ 7.07107 − (1.89277 + 1/16) − 4/16 = 4.86580 ≥ 2.58612; two rows "fit" on Count Auto.
    const inside: Record<string, 'min' | 'max'> = { L: 'max', R: 'min', T: 'min', B: 'max' };
    const doc = docOf(frame(5, 1.5).map((b): Board => ({ ...b, cuts: [{
      id: 'rb', face: 'thickness', from: b.id === 'L' || b.id === 'R' ? 'min' : 'max', across: 'length',
      offset: inside[b.id] === 'max' ? b.width - 1.25 : 0, width: 1.25, depth: 0.5, stopMin: 0, stopMax: 0,
    }] })));
    // Count Auto still doubles (two rows' layout fits the chord): the fixture exercises the two-row path.
    expect(planOf(doc, FR).rows).toBe(2);
    const p = planOf(doc, FR, { size: null, count: 2 });
    expect([p.size, p.perCorner, p.rows, p.corners]).toEqual(['20', 2, 1, 4]);
    // The fallback IS the single-row plan: byte for byte typed Rows 1 at the same Count.
    expect(canonical(applyBiscuits(doc, p))).toBe(canonical(applyBiscuits(doc, planOf(doc, FR, { size: null, count: 2, rows: 1 }))));
    joinedFaultFree(doc, FR, p, '20', 2);
    // Typed Rows 2 is tried alone: the Count does not fit, the whole action refuses.
    const r = biscuitPlan(doc, FR, { size: null, count: 2, rows: 2 });
    // (the first corner the finder offers; the sentence for some pair of the four parts, Count 2, #20)
    const names = ['Left', 'Right', 'Top', 'Bottom'];
    expect(names.some((a) => names.some((b) => r === biscuitTooShort(a, b, 2, '20')))).toBe(true);
  });

  it('Auto on a thick corner two rows cannot take: one row at the same size (C4); typed 2 refuses', () => {
    // The 1 1/2" frame with each part's back cut away 1/2" deep across its WHOLE width (no stop clears it): the near row's kerf
    // (centred 1/2" from the back, 0.42..0.58) lies in it, so two rows are blocked; one row centred EXACTLY (0.67..0.83) misses it.
    const cutBack = frame(2.5, 1.5).map((b): Board => ({ ...b, cuts: [{
      id: 'g', face: 'thickness', from: b.id === 'L' || b.id === 'R' ? 'min' : 'max', across: 'length', offset: 0, width: b.width, depth: 0.5, stopMin: 0, stopMax: 0,
    }] }));
    const doc = docOf(cutBack);
    const p = planOf(doc, FR);
    expect([p.size, p.rows]).toEqual(['20', 1]);
    for (const b of p.parts.values()) for (const s of b.miterSlots!) expect(s.inset).toBeCloseTo((1.5 - SHORT) / 2, 12);
    joinedFaultFree(doc, FR, p, '20', 1);
    expect(biscuitPlan(doc, FR, { size: '20', count: null, rows: 2 })).toMatch(/^A cut in (Left|Right|Top|Bottom) sits where the biscuit slots would go/);
  });

  it('a mirrored instance (Review Focus 2): the stored slots are min-flagged and equal the unmirrored plan\'s, two rows', () => {
    const t = 1.5;
    const values = (doc: SloydDocument) => {
      const ids = worldParts(doc).map((b) => b.id);
      const p = planOf(doc, ids);
      expect(p.rows).toBe(2);
      const after = joinedFaultFree(doc, ids, p, '20', 2 * p.perCorner!);
      // Sorted by (end, station, inset): a mirror may store the two rows in either order; the SET of slots must agree.
      return (after.definitions[0]!.boards as Board[]).map((b) => b.miterSlots!.map(({ id: _id, ...rest }) => rest)
        .sort((x, y) => x.end.localeCompare(y.end) || x.station! - y.station! || x.inset - y.inset));
    };
    const d: Definition = { id: 'd', boards: boxParts(t, 4), instances: [], hardware: [] };
    const placed = (mirrored: boolean) => docOf([], { definitions: [d],
      instances: [{ id: 'i', name: 'Box', definition: 'd', position: [3, 0, 2], rotation: 0, ...(mirrored ? { mirrored: true as const } : {}) }] });
    const plain = values(placed(false));
    const mirrored = values(placed(true));
    expect(mirrored.flat()).toHaveLength(plain.flat().length);
    mirrored.forEach((ss, i) => {
      expect(ss).toHaveLength(plain[i]!.length);
      ss.forEach((s, k) => {
        const x = plain[i]![k]!;
        expect([s.stationFrom, s.insetFrom, s.end, s.biscuit]).toEqual(['min', 'min', x.end, x.biscuit]);
        for (const key of ['station', 'long', 'inset', 'short', 'depth'] as const) expect(s[key]).toBeCloseTo(x[key]!, 12);
      });
    });
    // Two rows on every stored end, 11/16" from each edge of the slope (the 1 1/2" box above).
    for (const ss of mirrored) for (const end of ['min', 'max'] as const) {
      const cs = [...new Set(ss.filter((s) => s.end === end).map((s) => s.inset + s.short / 2))].sort((x, y) => x - y);
      expect(cs).toHaveLength(2);
      expect(cs[0]).toBeCloseTo(g16(11), 12);
      expect(cs[1]).toBeCloseTo(t * SQ2 - g16(11), 12);
    }
  });
});

describe('copies (spec §7): a Shape\'s two users and a definition\'s copies, two rows', () => {
  // The 1 1/2" frame doubles at c = 1/2" (w = 1.5 across the thickness, w/3 = 0.5 exactly, inside [0.141240, 0.608760]).
  const strip = (ss: readonly MiterSlot[]) => ss.map(({ id: _id, ...rest }) => rest);
  const lone = () => { const d = docOf(frame(2.5, 1.5)); return applyBiscuits(d, planOf(d, FR)); };

  it('two frames whose Top rails are linked as a Shape: one stored list, two rows on each end, every corner sound', () => {
    const raw = docOf([...frame(2.5, 1.5), ...frame(2.5, 1.5, 30, 'p')]);
    const doc = migrateDocument(linksToShapes(raw, new Map([[raw.boards[2]!, 'K'], [raw.boards[6]!, 'K']])));
    expect(doc.shapes).toHaveLength(1);
    const ids = worldParts(doc).map((b) => b.id);
    const p = planOf(doc, ids);
    expect([p.size, p.perCorner, p.rows, p.corners]).toEqual(['20', 1, 2, 8]);
    const after = joinedFaultFree(doc, ids, p, '20', 2);
    const shared = after.shapes[0]!.miterSlots!;
    for (const end of ['min', 'max'] as const) {
      const cs = shared.filter((s) => s.end === end).map((s) => s.inset + s.short / 2).sort((x, y) => x - y);
      expect(cs).toHaveLength(2);
      expect(cs[0]).toBeCloseTo(0.5, 12);
      expect(cs[1]).toBeCloseTo(1.0, 12);
    }
    // The Shape's list equals the unlinked frame's Top list, ids aside.
    expect(strip(shared)).toEqual(strip(worldParts(lone()).find((b) => b.id === 'T')!.miterSlots!));
  });

  it('a definition placed twice, both copies selected: the stored lists two rows each, every copy\'s corners sound', () => {
    const d: Definition = { id: 'd', boards: frame(2.5, 1.5), instances: [], hardware: [] };
    const inst = (id: string, x: number) => ({ id, name: `Frame ${id}`, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const });
    const doc = docOf([], { definitions: [d], instances: [inst('i1', 0), inst('i2', 30)] });
    const ids = worldParts(doc).map((b) => b.id);
    expect(ids).toHaveLength(8);
    const p = planOf(doc, ids);
    expect([p.size, p.perCorner, p.rows, p.corners]).toEqual(['20', 1, 2, 8]);
    const after = joinedFaultFree(doc, ids, p, '20', 2);
    const loneDoc = lone();
    for (const b of after.definitions[0]!.boards as Board[]) {
      for (const end of ['min', 'max'] as const) {
        const cs = centresAt(b, end);
        expect(cs).toHaveLength(2);
        expect(cs[0]).toBeCloseTo(0.5, 12);
        expect(cs[1]).toBeCloseTo(1.0, 12);
      }
      expect(strip(b.miterSlots!)).toEqual(strip((loneDoc.boards as Board[]).find((x) => x.id === b.id)!.miterSlots!));
    }
  });
});

describe('the note and the cut list', () => {
  it('the note', () => {
    expect(biscuitedNote(4, 3, '20', 1)).toBe('Biscuited 4 corners, 3 #20 biscuits each');
    expect(biscuitedNote(4, 3, '20', 2)).toBe('Biscuited 4 corners, 2 rows of 3 #20 biscuits each');
    expect(biscuitedNote(4, null, '20', 1)).toBe('Biscuited 4 corners with #20 biscuits');
    expect(biscuitedNote(4, 3, '20', null)).toBe('Biscuited 4 corners with #20 biscuits');
    expect(biscuitedNote(1, 1, '20', 1)).toBe('Biscuited 1 corner, 1 #20 biscuit each');
    expect(biscuitedNote(1, 1, '20', 2)).toBe('Biscuited 1 corner, 2 rows of 1 #20 biscuit each');
    expect(biscuitedNote(4, 2, 'FF', 1)).toBe('Biscuited 4 corners, 2 FF biscuits each');
  });

  it('the cut list (spec §5.2): two miter-slot lines per end, one per row, each with its across setting', () => {
    // The 1 1/2" frame: rows centred 1/2" from v = 0 and 1/2" from v = 1.5; a frame miter's v is the thickness, so the lines name
    // the thickness min and max sides.
    const doc = docOf(frame(2.5, 1.5));
    const after = applyBiscuits(doc, planOf(doc, FR));
    const rows = buildCutList(flatDocument(after)).groups.flatMap((g) => g.rows);
    for (const name of ['Left', 'Right', 'Top', 'Bottom']) {
      const lines = rows.find((r) => r.names.includes(name))!.setup.filter((l) => l.includes('biscuit'));
      expect(lines, name).toHaveLength(4);
      for (const end of ['min', 'max']) for (const side of ['min', 'max']) {
        expect(lines, `${name} ${end} ${side}`).toContain(`1 #20 biscuit slot, centre 1/2" from the thickness ${side} side, in the miter at the length ${end} end`);
      }
    }
  });
});
