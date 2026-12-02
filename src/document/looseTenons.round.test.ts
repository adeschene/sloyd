import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument } from './document';
import type { Board, Mortise, SloydDocument } from './types';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { looseFills, looseTenonHalves, looseTenonJoints, looseTenonOf } from './looseTenons';
import { inMortiseAir, mortiseClearance, mortiseShapes, mortisesOf, withMortises } from './mortises';

/*
 * Round-ended mortises Task 5 (spec §6–§8, fu 898): `looseTenonOf.round` (EITHER half, C6), the weight's stadium fill and the drawn
 * halves. A 1 3/4" walnut leg and a 3/4" oak apron butted into it, loose-tenoned by the planner (one 1/4" × 2" tenon); round ends
 * are then written on one or both halves by hand.
 */
const AUTO: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null };
function joined(): SloydDocument {
  const doc: SloydDocument = { ...createDocument('Round'), boards: [
    createBoard({ id: 'L', name: 'Leg', length: 28, width: 1.75, thickness: 1.75, posture: 'upright', material: 'walnut' }),
    createBoard({ id: 'A', name: 'Apron', length: 10, width: 4, thickness: 0.75, posture: 'on-edge', position: [1.75, 24, 0.5], material: 'oak' }),
  ] };
  const p = looseTenonPlan(doc, ['L', 'A'], AUTO);
  if (typeof p === 'string') throw new Error(p);
  return applyLooseTenons(doc, p);
}
/** The document with `ends: 'round'` on every mortise of the parts named. */
const rounded = (doc: SloydDocument, ids: string[]): SloydDocument => ({
  ...doc, boards: (doc.boards as Board[]).map((b) => (ids.includes(b.id) ? withMortises(b, mortisesOf(b).map((m): Mortise => ({ ...m, ends: 'round' }))) : b)),
});
const tenon = (doc: SloydDocument) => { const f = flatDocument(doc); const j = looseTenonJoints(f); expect(j).toHaveLength(1); return looseTenonOf(f, j[0]!, 0); };

describe('looseTenonOf.round (C6: either half)', () => {
  it('neither, one, both', () => {
    const doc = joined();
    expect(tenon(doc).round).toBe(false);
    expect(tenon(rounded(doc, ['L'])).round).toBe(true);
    expect(tenon(rounded(doc, ['A'])).round).toBe(true);
    expect(tenon(rounded(doc, ['L', 'A'])).round).toBe(true);
  });
});

describe('the weight (looseFills, inv 63): the stadium section for a round pair', () => {
  it('a round pair fills the other-material side with the stadium area × h; the square control is T × W × h exactly', () => {
    const doc = joined();
    const c = mortiseClearance(doc.units);
    // The tenon is part A's wood (no pick), so exactly one side (the other material) carries the fill.
    const fillOf = (d: SloydDocument) => {
      const f = flatDocument(d);
      const fills = [...looseFills(f)];
      expect(fills).toHaveLength(1);
      const [id, [fill]] = fills[0]! as [string, { volume: number }[]];
      return { v: fill!.volume, h: (mortisesOf(f.boards.find((b) => b.id === id)!)[0]!.depth as number) - c };
    };
    const t = tenon(doc);
    const sq = fillOf(doc);
    expect(sq.v).toBe(t.thickness * t.width * sq.h);
    const rd = fillOf(rounded(doc, ['L', 'A']));
    expect(rd.v).toBeCloseTo(((t.width - t.thickness) * t.thickness + (Math.PI * t.thickness ** 2) / 4) * rd.h, 12);
  });
});

describe('the drawn halves (looseTenonHalves)', () => {
  const pieceOf = (doc: SloydDocument, id: string) => looseTenonHalves(flatDocument(doc)).get(id)![0]!.pieces[0]!;
  it('a round pair\'s halves are stadium prisms, every vertex in (or on) the drawn air', () => {
    const doc = rounded(joined(), ['L', 'A']);
    const f = flatDocument(doc);
    for (const id of ['L', 'A']) {
      const p = pieceOf(doc, id);
      expect(p.verts.length).toBeGreaterThan(8);
      const b = f.boards.find((x) => x.id === id)!;
      const s = mortiseShapes(b)[0]!;
      for (const v of p.verts) {
        const inward = [0, 1, 2].map((k) => v[k]! + 1e-7 * (((s.mouth[0]![k]! + s.mouth[2]![k]!) / 2) - v[k]!));
        expect(inMortiseAir(s, inward)).toBe(true);
      }
    }
  });
  it('a mixed imported pair (one half round) draws a stadium piece on BOTH sides (C12)', () => {
    const doc = rounded(joined(), ['L']);
    for (const id of ['L', 'A']) expect(pieceOf(doc, id).verts.length).toBeGreaterThan(8);
  });
  it('a square pair draws as before: eight vertices', () => {
    for (const id of ['L', 'A']) expect(pieceOf(joined(), id).verts).toHaveLength(8);
  });
});
