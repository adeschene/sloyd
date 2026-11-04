import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import { BOX, boxParts, FRAME, frameParts, rail, scarf, stile } from './splineFixtures';
import type { Board, Definition, MiterKey, SloydDocument } from './document';
import { miterCut } from './angleCuts';
import { endFacing } from './geometry';
import { flatDocument, worldParts } from './tree';
import { keyEdge } from './miterKeys';
import { miterKeyFaults } from './miterKeyFaults';
import { toWorld } from './snapPoints';
import { applyKeys, keyCorners, keyJoints, keyPlan, type KeyCorner, type KeyFields, type KeyPlan } from './keyedMiters';
import { KEY_COUNT, KEY_MATERIAL_UNKNOWN, KEY_NO_CORNER, KEY_SIZE_POSITIVE, keyCutInTheWay, keyScarf, keyTwoParts } from './keyText';

// Keyed miters spec §7 (Task 7): the corners (§7.1), the Auto values (§7.2, C4, C5, C13) and the plan (§7.3), on
// `splineFixtures.ts`.

const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, ...over });
const AUTO: KeyFields = { count: null, kerf: null, depth: null, material: null };
const METRIC = { units: { display: 'metric-mm', precision: 16 } } as const;
function planOf(doc: SloydDocument, ids: readonly string[], f: KeyFields = AUTO): KeyPlan {
  const p = keyPlan(doc, ids, f);
  if (typeof p === 'string') throw new Error(p);
  return p;
}
const keysOf = (p: KeyPlan, id: string): MiterKey[] => p.parts.get(id)!.miterKeys!;
const allKeys = (p: KeyPlan) => [...p.parts.values()].flatMap((b) => b.miterKeys!);
const cornersOf = (doc: SloydDocument, ids: readonly string[]): KeyCorner[] => {
  const m = keyCorners(flatDocument(doc), ids);
  if (typeof m === 'string') throw new Error(m);
  return m;
};
const onGrid = (x: number, per = 16) => Math.abs(x * per - Math.round(x * per)) <= 1e-9;

/** The left stile modelled with its thickness (1.5, along X) larger than its width (3/4, along Z): a CASE miter on the same
 *  plane as the top rail's FRAME miter (splines.plan.test.ts' frame-against-case fixture). */
function caseStile(): Board {
  const b = createBoard({ id: 'L', name: 'Left', posture: 'upright', rotation: 90, position: [0, 0, 0], length: 12, width: 0.75, thickness: 1.5 });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: endFacing(b, 1, 1), across: 'thickness', longSide: endFacing(b, 0, -1), ratio: 1 }, b) }] };
}

describe('keyCorners (spec §7.1)', () => {
  it('the 4 corners of a frame and of a box, each end in one', () => {
    expect(cornersOf(docOf(frameParts()), FRAME).map((c) => `${c.a}.${c.endA}-${c.b}.${c.endB}`))
      .toEqual(['L.max-T.min', 'L.min-B.min', 'R.max-T.max', 'R.min-B.max']);
    expect(cornersOf(docOf(frameParts()), FRAME).every((c) => c.run[0] === 0 && c.run[1] === 0.75)).toBe(true);
    const box = cornersOf(docOf(boxParts(0.75)), BOX);
    expect(box).toHaveLength(4);
    expect(box.every((c) => c.run[0] === 0 && c.run[1] === 4)).toBe(true);   // the box's height, the corner's vertical edge
  });

  it('C9: a frame-type end meeting a case-type end is ONE corner (no splineDifferentWays), its run the edges\' overlap', () => {
    const c = cornersOf(docOf([caseStile(), rail('T', 'Top', true)]), ['L', 'T']);
    expect(c).toEqual([{ a: 'L', b: 'T', endA: 'max', endB: 'min', run: [0, 0.75] }]);
  });

  it('the run is the overlap of the two edges along a\'s line: a 1/2" stile against a 3/4" rail', () => {
    const c = cornersOf(docOf([stile('L', 'Left', 0, -1, { thickness: 0.5 }), rail('T', 'Top', true)]), ['L', 'T']);
    expect(c).toEqual([{ a: 'L', b: 'T', endA: 'max', endB: 'min', run: [0, 0.5] }]);
  });

  it('a collinear scarf refuses with the §7.1 sentence (mutated: the edge test dropped, red)', () => {
    expect(keyCorners(flatDocument(docOf(scarf(1))), ['A', 'B'])).toBe(keyScarf('A', 'B'));
    expect(keyScarf('A', 'B')).toBe('A and B don\'t share an outside corner edge, so there\'s nowhere to saw a key.');
  });

  it('an end meeting two parts refuses', () => {
    const boards = [...frameParts(), { ...rail('T', 'Top', true), id: 'T2', name: 'Top copy' }];
    expect(keyCorners(flatDocument(docOf(boards)), [...FRAME, 'T2'])).toBe(keyTwoParts('Left', 'max'));
  });

  it('only selected parts count; no corner is an empty list (and the plan says so)', () => {
    expect(cornersOf(docOf(frameParts()), ['L', 'R'])).toEqual([]);
    expect(keyPlan(docOf(frameParts()), ['L', 'R'], AUTO)).toBe(KEY_NO_CORNER);
  });
});

describe('the Auto values (spec §7.2, C4): exact', () => {
  it('1/2" box at 45°: depth 9/16 (R = 0.707, 1/8" short, rounded down); 4" box: count 2; kerf 1/8', () => {
    const p = planOf(docOf(boxParts(0.5)), BOX);
    expect(p.perCorner).toBe(2);
    expect(allKeys(p).every((k) => k.depth === 9 / 16 && k.kerf === 1 / 8)).toBe(true);
  });

  it('3/4" box and 2" frame: depth 3/4 (the cap)', () => {
    expect(allKeys(planOf(docOf(boxParts(0.75)), BOX)).every((k) => k.depth === 3 / 4)).toBe(true);
    const frame2 = [stile('L', 'Left', 0, -1, { width: 2 }), rail('T', 'Top', true, { width: 2 })];
    const p = planOf(docOf(frame2), ['L', 'T']);
    expect(allKeys(p).every((k) => k.depth === 3 / 4)).toBe(true);
  });

  it('3/4" frame: count 1 (floor(0.75 / 1.5) clamped up); 6" box: count 4; a long run clamps to 8', () => {
    expect(planOf(docOf(frameParts()), FRAME).perCorner).toBe(1);
    expect(planOf(docOf(boxParts(0.75, 6)), BOX).perCorner).toBe(4);
    expect(planOf(docOf(boxParts(0.75, 14)), BOX).perCorner).toBe(8);
  });

  it('Review Focus 5 (metric): 3 mm kerf, whole-mm depth, every `at` a whole mm (1/2" box: 14 mm deep, ats 24 and 75 mm)', () => {
    const p = planOf(docOf(boxParts(0.5), METRIC), BOX);
    const ks = allKeys(p);
    expect(ks.every((k) => k.kerf === 3 / 25.4)).toBe(true);
    expect(ks.every((k) => onGrid(k.depth, 25.4) && onGrid(k.at, 25.4))).toBe(true);
    expect(ks.every((k) => Math.abs(k.depth * 25.4 - 14) <= 1e-9)).toBe(true);
    expect([...new Set(ks.map((k) => Math.round(k.at * 25.4)))].sort((x, y) => x - y)).toEqual([24, 75]);
  });

  it('typed values are used as typed', () => {
    const ks = allKeys(planOf(docOf(boxParts(0.75)), BOX, { count: 3, kerf: 3 / 16, depth: 1 / 2, material: null }));
    expect(ks).toHaveLength(4 * 2 * 3);
    expect(ks.every((k) => k.kerf === 3 / 16 && k.depth === 1 / 2)).toBe(true);
  });

  it('a rectangular cut region at the corner bounds Auto depth (closed form): a back rabbet 1" in, 1/2" deep → 11/16 (mutated: dropped, red)', () => {
    // Each part's rabbet at its own INSIDE edge, at the back, 1" wide and 1/2" deep: the kerf's box along the width is
    // [0, depth/√2], so depth < 0.5·√2 = 0.707, rounded down: 11/16 (the cap, 3/4, would meet it).
    const inside: Record<string, 'min' | 'max'> = { L: 'max', R: 'min', T: 'min', B: 'max' };
    const boards = frameParts().map((b) => ({ ...b, cuts: [{
      id: 'rb', face: 'thickness' as const, from: (b.id === 'L' || b.id === 'R' ? 'min' : 'max') as 'min' | 'max', across: 'length' as const,
      offset: inside[b.id] === 'max' ? b.width - 1 : 0, width: 1, depth: 0.5, stopMin: 0, stopMax: 0,
    }] }));
    const doc = docOf(boards);
    const p = planOf(doc, FRAME);
    expect(allKeys(p).every((k) => k.depth === 11 / 16)).toBe(true);
    for (const [id, b] of p.parts) for (const k of b.miterKeys!) expect(miterKeyFaults(b, k, doc.bandTypes), id).toEqual([]);
    // A region AT the corner's edge (an outside back rabbet) leaves no depth at all: refused, naming the part.
    const outside = frameParts().map((b) => ({ ...b, cuts: [{
      id: 'rb', face: 'thickness' as const, from: (b.id === 'L' || b.id === 'R' ? 'min' : 'max') as 'min' | 'max', across: 'length' as const,
      offset: inside[b.id] === 'max' ? 0 : b.width - 0.375, width: 0.375, depth: 0.375, stopMin: 0, stopMax: 0,
    }] }));
    expect(keyPlan(docOf(outside), FRAME, AUTO)).toBe(keyCutInTheWay('Left'));
    expect(keyCutInTheWay('Left')).toBe('A cut in Left sits at the corner where the key kerfs would go — move or remove the cut first.');
  });
});

describe('spacing (spec §7.2, C5)', () => {
  it('centres at L(2i+1)/(2N) before rounding; every `at` on the grid; a\'s near faces as planned', () => {
    for (const [height, N] of [[4, 2], [6, 4], [4, 3]] as const) {
      const doc = docOf(boxParts(0.75, height));
      const p = planOf(doc, BOX, { ...AUTO, count: N === 3 ? 3 : null });
      for (const b of p.parts.values()) {
        for (const end of ['min', 'max'] as const) {
          const ks = b.miterKeys!.filter((k) => k.end === end);
          expect(ks).toHaveLength(N);
          ks.forEach((k, i) => {
            expect(onGrid(k.at)).toBe(true);
            const centre = (height * (2 * i + 1)) / (2 * N);
            expect(Math.abs(k.at + k.kerf / 2 - centre)).toBeLessThanOrEqual(1 / 32 + 1e-12);
          });
        }
      }
    }
  });

  it('rounding is to the NEAREST step: Count 3 on a 4" box puts the near faces at 10/16, 31/16, 52/16 (mutated: floor, none: red)', () => {
    const p = planOf(docOf(boxParts(0.75)), BOX, { ...AUTO, count: 3 });
    for (const b of p.parts.values()) {
      for (const end of ['min', 'max'] as const) {
        expect(b.miterKeys!.filter((k) => k.end === end).map((k) => k.at)).toEqual([10 / 16, 31 / 16, 52 / 16]);
      }
    }
  });

  it('four equal corners write bitwise-equal kerfs (values without ids and ends, ===)', () => {
    for (const doc of [docOf(boxParts(0.75, 6)), docOf(frameParts()), docOf(boxParts(0.5), METRIC)]) {
      const ids = worldParts(doc).map((b) => b.id);
      const rows = allKeys(planOf(doc, ids)).map(({ id: _id, end: _end, ...rest }) => rest);
      const per = rows.length / 8;
      for (let i = 0; i < rows.length; i += 1) {
        const r = rows[i]!;
        const s = rows[i % per]!;
        for (const f of ['line', 'from', 'at', 'kerf', 'depth'] as const) expect(r[f]).toBe(s[f]);
      }
    }
  });

  it('Auto counts that differ between corners give perCorner null (the controller ruling); equal counts give the number', () => {
    // Thick stiles and a thick top rail meet in 3" corners (2 keys); the thin bottom rail makes 3/4" corners (1 key).
    const thick = [stile('L', 'Left', 0, -1, { thickness: 3 }), stile('R', 'Right', 10.5, 1, { thickness: 3 }), { ...rail('T', 'Top', true), thickness: 3 }, rail('B', 'Bottom', false)];
    const p = planOf(docOf(thick), FRAME);
    expect(new Set([...p.parts.values()].map((b) => b.miterKeys!.length)).size).toBeGreaterThan(1);
    expect(p.perCorner).toBeNull();
    expect(planOf(docOf(frameParts()), FRAME).perCorner).toBe(1);
  });

  it('C13: Count 3 on a 3/4" frame (L = 2N·kerf exactly, gaps of one kerf) plans; Count 4 refuses (tested in the store)', () => {
    const p = planOf(docOf(frameParts()), FRAME, { ...AUTO, count: 3 });
    expect(p.perCorner).toBe(3);
  });
});

describe('the plan (spec §7.3)', () => {
  const joinedFaultFree = (doc: SloydDocument, ids: readonly string[], p: KeyPlan) => {
    const after = applyKeys(doc, p);
    const flat = flatDocument(after);
    const joints = keyJoints(flat);
    for (const c of cornersOf(doc, ids)) {
      const [i, j] = [flat.boards.findIndex((b) => b.id === c.a), flat.boards.findIndex((b) => b.id === c.b)];
      expect(joints.find((x) => x.a === Math.min(i, j) && x.b === Math.max(i, j))?.pairs.length).toBe(p.perCorner);
    }
    for (const b of flat.boards) for (const k of b.miterKeys ?? []) expect(miterKeyFaults(b, k, after.bandTypes)).toEqual([]);
    return after;
  };

  it('every planned pair is a key joint by keyJoints, fault-free: the frame, boxes, C9\'s mixed corner, Count 3', () => {
    joinedFaultFree(docOf(frameParts()), FRAME, planOf(docOf(frameParts()), FRAME));
    joinedFaultFree(docOf(boxParts(0.75)), BOX, planOf(docOf(boxParts(0.75)), BOX));
    joinedFaultFree(docOf(boxParts(0.5)), BOX, planOf(docOf(boxParts(0.5)), BOX));
    joinedFaultFree(docOf(boxParts(0.5), METRIC), BOX, planOf(docOf(boxParts(0.5), METRIC), BOX));
    const mixed = docOf([caseStile(), rail('T', 'Top', true)]);
    joinedFaultFree(mixed, ['L', 'T'], planOf(mixed, ['L', 'T']));
    joinedFaultFree(docOf(frameParts()), FRAME, planOf(docOf(frameParts()), FRAME, { ...AUTO, count: 3 }));
  });

  it('Review Focus 1: on the standing box every kerf\'s world line direction is ±Y (level kerfs up the vertical edge)', () => {
    const doc = docOf(boxParts(0.75));
    const after = applyKeys(doc, planOf(doc, BOX));
    for (const b of worldParts(after)) {
      for (const k of b.miterKeys!) {
        const g = keyEdge(b, k.end)!;
        const w = (p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
        const a = w(g.p0);
        const z = w([g.p0[0] + g.l[0], g.p0[1] + g.l[1], g.p0[2] + g.l[2]]);
        const d = [z[0] - a[0], z[1] - a[1], z[2] - a[2]];
        expect(Math.abs(d[0]!)).toBeLessThanOrEqual(1e-12);
        expect(Math.abs(Math.abs(d[1]!) - 1)).toBeLessThanOrEqual(1e-12);
        expect(Math.abs(d[2]!)).toBeLessThanOrEqual(1e-12);
      }
    }
  });

  it('canonical: `from` min and the list in (end, at) order; Count 2', () => {
    const p = planOf(docOf(boxParts(0.75)), BOX);
    for (const id of BOX) {
      const ks = keysOf(p, id);
      expect(ks.every((k) => k.from === 'min')).toBe(true);
      const rank = (k: MiterKey) => (k.end === 'min' ? 0 : 1);
      expect([...ks].sort((x, y) => rank(x) - rank(y) || x.at - y.at)).toEqual(ks);
      expect(ks).toHaveLength(4);
    }
  });

  it('canonical through a MIRRORED instance: the stored (definition) kerfs are min-flagged, equal the unmirrored plan\'s, joined', () => {
    // The box (the mirror runs along the front's length and the sides' thickness: no kerf's line) and C9's mixed corner, whose
    // upright case-mitered stile has its LINE (width) on the mirror's axis, so its world kerfs are measured from max (mutated:
    // `worldKey0` always 'min', red). Count 2 with a 1/16 kerf on the mixed corner, so the kerfs are not symmetric on the edge.
    const cases: [Board[], KeyFields][] = [
      [boxParts(0.75), { ...AUTO, count: 2 }],
      [[caseStile(), rail('T', 'Top', true)], { ...AUTO, count: 2, kerf: 1 / 16 }],
    ];
    for (const [boards, f] of cases) {
      const values = (doc: SloydDocument) => {
        const ids = worldParts(doc).map((b) => b.id);
        const after = joinedFaultFree(doc, ids, planOf(doc, ids, f));
        return (after.definitions[0]!.boards as Board[]).map((b) => b.miterKeys!.map(({ id: _id, ...rest }) => rest));
      };
      const d: Definition = { id: 'd', boards, instances: [], hardware: [] };
      const placed = (mirrored: boolean) => docOf([], { definitions: [d],
        instances: [{ id: 'i', name: 'Box', definition: 'd', position: [3, 0, 2], rotation: 0, ...(mirrored ? { mirrored: true as const } : {}) }] });
      const plain = values(placed(false));
      const mirrored = values(placed(true));
      for (const ks of mirrored) for (const k of ks) expect(k.from).toBe('min');
      expect(mirrored.length).toBe(plain.length);
      mirrored.forEach((ks, i) => ks.forEach((k, j) => {
        const t = plain[i]![j]!;
        expect([k.end, k.line]).toEqual([t.end, t.line]);
        for (const g of ['at', 'kerf', 'depth'] as const) expect(k[g]).toBeCloseTo(t[g], 12);
      }));
    }
  });

  it('a picked material is written on BOTH kerfs of every pair; Same as the part writes none', () => {
    for (const k of allKeys(planOf(docOf(frameParts()), FRAME))) expect('material' in k).toBe(false);
    const doc = docOf(frameParts());
    const after = applyKeys(doc, planOf(doc, FRAME, { ...AUTO, material: 'walnut' }));
    const flat = flatDocument(after);
    const joints = keyJoints(flat);
    expect(joints).toHaveLength(4);
    for (const j of joints) for (const pr of j.pairs) {
      const [ka, kb] = [flat.boards[j.a]!.miterKeys!.find((k) => k.id === pr.ka)!, flat.boards[j.b]!.miterKeys!.find((k) => k.id === pr.kb)!];
      expect([ka.material, kb.material]).toEqual(['walnut', 'walnut']);
    }
    expect(Object.keys(flat.boards[0]!.miterKeys![0]!)).toEqual(['id', 'end', 'line', 'from', 'at', 'kerf', 'depth', 'material']);
  });

  it('the field refusals: Count 1..8 whole, typed sizes > 0, a material not in the catalog (each mutated: dropped, red)', () => {
    const doc = docOf(frameParts());
    for (const count of [0, 9, 1.5, NaN]) expect(keyPlan(doc, FRAME, { ...AUTO, count })).toBe(KEY_COUNT);
    expect(keyPlan(doc, FRAME, { ...AUTO, count: 1 })).not.toBe(KEY_COUNT);
    for (const bad of [0, -1, NaN, Infinity]) {
      expect(keyPlan(doc, FRAME, { ...AUTO, kerf: bad })).toBe(KEY_SIZE_POSITIVE);
      expect(keyPlan(doc, FRAME, { ...AUTO, depth: bad })).toBe(KEY_SIZE_POSITIVE);
    }
    expect(keyPlan(doc, FRAME, { ...AUTO, material: 'unobtainium' })).toBe(KEY_MATERIAL_UNKNOWN);
  });
});
