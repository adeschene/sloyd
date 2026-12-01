import { describe, expect, it } from 'vitest';
import { createDocument } from './document';
import type { Board, Mortise, SloydDocument } from './types';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { looseTenonJoints } from './looseTenons';
import { mortiseAcrossPlace, mortiseFaults, mortisesOf } from './mortises';
import { flatDocument, worldParts } from './tree';
import { plumbTable, thickRail } from './looseTenonFixtures';
import { looseInTheWay, looseTooThinRows } from './looseTenonText';
import { IMPERIAL, type Units } from '../units/length';
import { mm } from './holes';

/*
 * Doubled loose tenons (fu 902, spec §3–§4). Every expected number is derived by hand in the comment beside it, from the spec's
 * formulas: sound `T ≤ 2w/7`; Auto two-row T the largest of the list that is sound; `c` the grid step in
 * `[T/2 + 1/8, (w − T − 1/8)/2]` nearest `w/3 − T/6`. The fixture is `thickRail`: a 3" leg and a `t`-thick, 4" wide apron centred
 * on its inner face (contact `t` × 4", across `t`).
 */

const AUTO: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null };
const METRIC: Units = { display: 'metric-mm', precision: 16 };
const IDS = ['FL', 'AF'];
type Plan = Exclude<ReturnType<typeof looseTenonPlan>, string>;
const docOf = (boards: Board[], units: Units = IMPERIAL): SloydDocument => ({ ...createDocument('Doubled'), units, boards });

function plan(doc: SloydDocument, f: Partial<LooseFields> = {}, opts?: Parameters<typeof looseTenonPlan>[3]): Plan {
  const p = looseTenonPlan(doc, IDS, { ...AUTO, ...f }, opts);
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
}
const part = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;
/** The NEW mortises on world part `id`. */
function fresh(doc: SloydDocument, p: Plan, id: string): readonly Mortise[] {
  const before = new Set(mortisesOf(part(doc, id)).map((m) => m.id));
  return mortisesOf(p.parts.get(id) ?? {}).filter((m) => !before.has(m.id));
}
/** The distinct across places (sorted) of part `id`'s new mortises. */
function places(doc: SloydDocument, p: Plan, id: string): number[] {
  const b = p.parts.get(id)!;
  const out: number[] = [];
  for (const m of fresh(doc, p, id)) {
    const x = mortiseAcrossPlace(b, m);
    if (!out.some((y) => Math.abs(y - x) < 1e-9)) out.push(x);
  }
  return out.sort((a, b2) => a - b2);
}
/** Written, every mortise fault-free and every new one half of a recognised pair; the pair count. */
function sound(doc: SloydDocument, p: Plan): number {
  const after = applyLooseTenons(doc, p);
  const flat = flatDocument(after);
  for (const b of flat.boards) for (const m of mortisesOf(b)) expect(mortiseFaults(b, m, after.bandTypes)).toEqual([]);
  return looseTenonJoints(flat).reduce((n, j) => n + j.pairs.length, 0);
}
/** Each row holds the same stations, and every new mortise of the part shares one depth and one short side. */
function rowsAgree(doc: SloydDocument, p: Plan, id: string, short: number) {
  const b = p.parts.get(id)!;
  const ms = fresh(doc, p, id);
  const [lo, hi] = places(doc, p, id);
  const st = (at: number) => ms.filter((m) => Math.abs(mortiseAcrossPlace(b, m) - at) < 1e-9).map((m) => m.station).sort((x, y) => x - y);
  expect(st(lo!)).toEqual(st(hi!));
  expect(new Set(ms.map((m) => m.depth)).size).toBe(1);
  for (const m of ms) expect(m.short).toBeCloseTo(short, 9);
}

describe('Auto doubles a thick joint where two sound rows fit', () => {
  it('1 1/2": two rows of 3/8" at 7/16" from each face', () => {
    // 2w/7 = 0.4286 → 3/8 (1/2 is not sound); c* = 0.5 − 0.0625 = 7/16, inside [5/16, 1/2].
    const doc = docOf(thickRail({ t: 1.5 }));
    const p = plan(doc);
    expect(p.joints).toBe(1);
    expect(p.doubled).toBe(1);
    expect(places(doc, p, 'AF')).toEqual([7 / 16, 17 / 16]);
    // The leg's face: the apron sits 3/4" in ((3 − 1 1/2)/2), so 3/4 + 7/16 and 3/4 + 17/16.
    expect(places(doc, p, 'FL')).toEqual([19 / 16, 29 / 16]);
    rowsAgree(doc, p, 'AF', 3 / 8);
    rowsAgree(doc, p, 'FL', 3 / 8);
    expect(sound(doc, p)).toBe(fresh(doc, p, 'AF').length);
    expect(fresh(doc, p, 'AF').length % 2).toBe(0);
  });

  it('1 3/4": two rows of 1/2" at 1/2"', () => {
    // 2w/7 = 0.5 → 1/2 (sound to EPS); c* = 0.5833 − 0.0833 = 1/2, inside [3/8, 9/16].
    const doc = docOf(thickRail({ t: 1.75 }));
    const p = plan(doc);
    expect(p.doubled).toBe(1);
    expect(places(doc, p, 'AF')).toEqual([1 / 2, 5 / 4]);
    rowsAgree(doc, p, 'AF', 1 / 2);
    sound(doc, p);
  });

  it('1 7/16" is not thick: one centred row of 3/8"', () => {
    // autoThickness(1.4375): the largest ≤ 0.479 is 3/8, centred at 1.4375 / 2.
    const doc = docOf(thickRail({ t: 1.4375 }));
    const p = plan(doc);
    expect(p.doubled).toBe(0);
    expect(places(doc, p, 'AF')).toEqual([1.4375 / 2]);
    for (const m of fresh(doc, p, 'AF')) expect(m.short).toBe(3 / 8);
  });

  it('a typed 1/2" on 1 1/2" stays one row (2w/7 = 0.4286 < 1/2: not sound)', () => {
    const doc = docOf(thickRail({ t: 1.5 }));
    const p = plan(doc, { thickness: 0.5 });
    expect(p.doubled).toBe(0);
    expect(places(doc, p, 'AF')).toEqual([0.75]);
  });

  it('metric 38 mm: two rows of 10 mm at 11 mm', () => {
    // 2·38/7 = 10.86 → 10 mm; c* = 12.667 − 1.667 = 11 mm, inside [8, 12.5].
    const doc = docOf(thickRail({ t: mm(38) }), METRIC);
    const p = plan(doc);
    expect(p.doubled).toBe(1);
    const got = places(doc, p, 'AF');
    expect(got).toHaveLength(2);
    expect(got[0]).toBeCloseTo(mm(11), 9);
    expect(got[1]).toBeCloseTo(mm(27), 9);
    rowsAgree(doc, p, 'AF', mm(10));
  });
});

describe('Dominos double too (the size\'s own thickness)', () => {
  it('Domino 8x40 on 38 mm: rows at 11 mm', () => {
    // 8 ≤ 10.86 sound; c* = 12.667 − 1.333 = 11.33 → 11, inside [7, 13.5].
    const doc = docOf(thickRail({ t: mm(38) }), METRIC);
    const p = plan(doc, { domino: '8x40' });
    expect(p.doubled).toBe(1);
    const got = places(doc, p, 'AF');
    expect(got[0]).toBeCloseTo(mm(11), 9);
    expect(got[1]).toBeCloseTo(mm(27), 9);
    for (const m of fresh(doc, p, 'AF')) expect(m.domino).toBe('8x40');
  });

  it('Domino 10x50 on a 1 1/2" apron: rows at 7/16"', () => {
    // 10 mm = 0.394 ≤ 0.4286 sound; c* = 0.5 − 0.0656 = 0.4344 → 7/16, inside [0.322, 0.491].
    const doc = docOf(thickRail({ t: 1.5 }));
    const p = plan(doc, { domino: '10x50' });
    expect(p.doubled).toBe(1);
    expect(places(doc, p, 'AF')).toEqual([7 / 16, 17 / 16]);
  });

  it('a stale typed Thickness 1/2" with Domino 8x40: the Domino\'s 8 mm', () => {
    const doc = docOf(thickRail({ t: 1.5 }));
    const p = plan(doc, { domino: '8x40', thickness: 0.5 });
    expect(p.doubled).toBe(1);
    for (const m of fresh(doc, p, 'AF')) expect(m.short).toBeCloseTo(mm(8), 9);
  });
});

describe('Rows typed', () => {
  it('Rows 2 on 3/4" skips, needing 7/8"', () => {
    // Two-row Auto T: nothing ≤ 2·0.75/7 = 0.214, so the smallest, 1/4; c in [1/4, 3/16] is empty.
    // need: c = ceil((1/8 + 1/8)·16)/16 = 1/4; 2·1/4 + 1/4 + 1/8 = 7/8.
    const doc = docOf(thickRail({ t: 0.75 }));
    const p = plan(doc, { rows: 2 });
    expect(p.joints).toBe(0);
    expect(p.skipped.map((s) => s.reason)).toEqual([looseTooThinRows(1 / 4, 7 / 8, IMPERIAL)]);
    expect(looseTooThinRows(1 / 4, 7 / 8, IMPERIAL)).toBe('the joint is too thin for 2 rows of 1/4" loose tenons (needs 7/8")');
  });

  it('Rows 2 with a typed 3/8" on 1" skips, needing 1-1/8"', () => {
    // c in [5/16, 1/4] empty; need: c = 5/16, 5/8 + 3/8 + 1/8 = 1 1/8.
    const doc = docOf(thickRail({ t: 1 }));
    const p = plan(doc, { rows: 2, thickness: 3 / 8 });
    expect(p.skipped.map((s) => s.reason)).toEqual([looseTooThinRows(3 / 8, 9 / 8, IMPERIAL)]);
  });

  it('Rows 2 on 1" with a typed 1/4" doubles (hard constraints only)', () => {
    // c in [1/4, (1 − 1/4 − 1/8)/2 = 5/16]; c* = 1/3 − 1/24 = 0.2917 → 5/16 (0.0208 away) over 1/4 (0.0417).
    const doc = docOf(thickRail({ t: 1 }));
    const p = plan(doc, { rows: 2, thickness: 1 / 4 });
    expect(p.doubled).toBe(1);
    expect(places(doc, p, 'AF')).toEqual([5 / 16, 11 / 16]);
  });

  it('Rows 1 on 1 1/2" is the single row: 1/2" (largest ≤ w/3) centred', () => {
    const doc = docOf(thickRail({ t: 1.5 }));
    const p = plan(doc, { rows: 1 });
    expect(p.doubled).toBe(0);
    expect(places(doc, p, 'AF')).toEqual([0.75]);
    for (const m of fresh(doc, p, 'AF')) expect(m.short).toBe(1 / 2);
  });

  it('a typed Count 2 is per row: 4 mortises a side', () => {
    const doc = docOf(thickRail({ t: 1.5 }));
    const p = plan(doc, { count: 2 });
    expect(p.doubled).toBe(1);
    expect(fresh(doc, p, 'AF')).toHaveLength(4);
    expect(fresh(doc, p, 'FL')).toHaveLength(4);
    rowsAgree(doc, p, 'AF', 3 / 8);
    expect(sound(doc, p)).toBe(4);
  });
});

/** A 0.15"-wide groove the whole height of the leg's inner face, 0.9"..1.05" across (z): row 0's mouth (1"..1 3/8") crosses it, the
 *  centred single row's 1/2" mouth (1 1/4"..1 3/4") clears it. */
function grooved(t = 1.5): SloydDocument {
  const groove = { id: 'g', face: 'width' as const, from: 'max' as const, across: 'length' as const, offset: 0.9, width: 0.15, depth: 0.5, stopMin: 0, stopMax: 0 };
  return docOf(thickRail({ t }).map((b) => (b.id === 'FL' ? { ...b, cuts: [groove] } : b)));
}

describe('Auto falls back to one row, never skips for doubling (C10, inline)', () => {
  it('a groove in one row\'s way: Auto plans one centred row', () => {
    const doc = grooved();
    const p = plan(doc);
    expect(p.joints).toBe(1);
    expect(p.doubled).toBe(0);
    expect(places(doc, p, 'AF')).toEqual([0.75]);
    sound(doc, p);
  });

  it('typed Rows 2 skips there, in the way', () => {
    const p = plan(grooved(), { rows: 2 });
    expect(p.joints).toBe(0);
    expect(p.skipped.map((s) => s.reason)).toEqual([looseInTheWay('Front left leg')]);
  });

  it('rowsFor 2 behaves as typed: no fallback', () => {
    const p = plan(grooved(), {}, { rowsFor: () => 2 });
    expect(p.joints).toBe(0);
    expect(p.skipped.map((s) => s.reason)).toEqual([looseInTheWay('Front left leg')]);
  });
});

describe('both rows share one run (spec §3)', () => {
  it('a stopped groove crossing only row 0 near the top raises BOTH rows\' stop there', () => {
    // The leg is 28" tall, the apron's contact y 24"..28". The groove (0.9"..1.05" across, row 0's mouth only) runs from y 26.5" to
    // the top (stopMin 26.5), so row 0's stop at the top end clears 1.5" of it; row 1 alone would keep the plain stop.
    const groove = { id: 'g', face: 'width' as const, from: 'max' as const, across: 'length' as const, offset: 0.9, width: 0.15, depth: 0.5, stopMin: 26.5, stopMax: 0 };
    const doc = docOf(thickRail({ t: 1.5 }).map((b) => (b.id === 'FL' ? { ...b, cuts: [groove] } : b)));
    const p = plan(doc);
    expect(p.doubled).toBe(1);
    rowsAgree(doc, p, 'AF', 3 / 8);
    rowsAgree(doc, p, 'FL', 3 / 8);
    // Against the plain joint the mortises are narrower (a shorter usable run), on both rows alike.
    const plain = docOf(thickRail({ t: 1.5 }));
    const q = plan(plain);
    const width = (d: SloydDocument, x: Plan) => [...new Set(fresh(d, x, 'AF').map((m) => m.long))];
    expect(width(doc, p)).toHaveLength(1);
    expect(width(doc, p)[0]!).toBeLessThan(width(plain, q)[0]!);
    sound(doc, p);
  });
});

describe('mirrored copies store one list (C11)', () => {
  /** A definition of the leg and the LEFT apron (thickness along world X: the joint's across axis) placed twice, plain and mirrored
   *  (across its local X), so the copy's world rows run the other way across. */
  function mirroredAcross(t: number): SloydDocument {
    const d = { id: 'd', boards: thickRail({ t, withLeft: true }).filter((b) => b.id !== 'AF'), instances: [], hardware: [] };
    const inst = (id: string, x: number, mirrored: boolean) => ({
      id, name: `Corner ${id}`, definition: 'd', position: [x, 0, 0] as [number, number, number],
      rotation: 0 as const, ...(mirrored ? { mirrored: true as const } : {}),
    });
    return { ...createDocument('Doubled'), definitions: [d], instances: [inst('i1', 0, false), inst('i2', 100, true)] };
  }
  const all = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);

  it('doubled: plans, and both copies pair every mortise', () => {
    const doc = mirroredAcross(1.5);
    const p = looseTenonPlan(doc, all(doc), AUTO);
    if (typeof p === 'string') throw new Error(`refused: ${p}`);
    expect(p.joints).toBe(2);
    expect(p.doubled).toBe(2);
    const after = applyLooseTenons(doc, p);
    const flat = flatDocument(after);
    const pairs = looseTenonJoints(flat).reduce((n, j) => n + j.pairs.length, 0);
    const stored = (after.definitions[0]!.boards as Board[]).find((b) => b.id === 'AL')!;
    expect(pairs).toBe(2 * mortisesOf(stored).length);
  });

  it('single-row (thin) copies plan as before', () => {
    const doc = mirroredAcross(0.75);
    const p = looseTenonPlan(doc, all(doc), AUTO);
    if (typeof p === 'string') throw new Error(`refused: ${p}`);
    expect(p.doubled).toBe(0);
    expect(p.joints).toBe(2);
  });
});

describe('the corner rule keeps one depth per doubled side (C9)', () => {
  it('two 1 1/2" aprons into adjacent faces of a 3" leg: each joint\'s leg mortises share one depth, 15/16"', () => {
    // On the leg, the front apron's rows run −x from x = 3 (z 1"..1 3/8" and 1 5/8"..2"), the left apron's −z from z = 3 (x the same
    // two bands). Only the two OUTER rows meet (both in x, z ∈ [1 15/16, 2]). Each is shortened to clear the other's prism: its
    // nearest corner is 1" in, so h = floor16(1 − 1/16 − TOUCH) = 7/8, depth 15/16; C9 gives the INNER row of the same side that
    // depth too. 15/16" clears (x ≥ 2 1/16 against the other row's x ≤ 2).
    const doc = docOf(thickRail({ t: 1.5, withLeft: true }));
    const p = looseTenonPlan(doc, ['FL', 'AF', 'AL'], AUTO);
    if (typeof p === 'string') throw new Error(p);
    expect(p.joints).toBe(2);
    expect(p.doubled).toBe(2);
    const leg = fresh(doc, p, 'FL');
    // Count Auto: round(4" / 6") = 1 per row, two rows, two joints.
    expect(leg).toHaveLength(4);
    for (const m of leg) expect(m.depth).toBe(15 / 16);
    sound(doc, p);
  });
});

/** A 0.15" bore 5" down from the leg's top, at x 2.4", z 1.1": inside the front apron's row 0 mortise (z 1"..1 3/8", x 1 15/16"..3")
 *  but clear of the centred single row (z 1 1/4"..1 3/4") and of the contact probe (1/8" deep from x = 3). */
function bored(): SloydDocument {
  const bore = { id: 'h', face: 'length' as const, from: 'max' as const, diameter: 0.15, depth: 5, along: 'width' as const, alongFrom: 'min' as const, station: 2.4, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 1.1 };
  return docOf(thickRail({ t: 1.5 }).map((b) => (b.id === 'FL' ? { ...b, holes: [bore] } : b)));
}

describe('Auto falls back to one row after the decider (C10, the re-run)', () => {
  it('a step-8 fault on row 0 only: Auto plans one centred row, no skip', () => {
    const doc = bored();
    const p = plan(doc);
    expect(p.skipped).toEqual([]);
    expect(p.joints).toBe(1);
    expect(p.doubled).toBe(0);
    expect(places(doc, p, 'AF')).toEqual([0.75]);
    sound(doc, p);
  });

  it('typed Rows 2 there skips, the decider\'s reason', () => {
    const p = plan(bored(), { rows: 2 });
    expect(p.joints).toBe(0);
    expect(p.skipped).toHaveLength(1);
    expect(p.skipped[0]!.reason).toMatch(/would meet/);
  });
  // The corner rule's own skip of a doubled Auto joint needs a leg too small to shorten into (h under 3/8"): a 3" leg never reaches
  // it with these aprons, so the re-run is tested through step 8 only (the same loop serves both).
});

describe('final review fixes (fu 902)', () => {
  it('Important 1 (C11): a leg definition placed plain and mirrored, a plain 1 1/2" apron into each: Auto plans both, doubled', () => {
    // The leg (3" × 3" × 28") is the definition; the second copy is mirrored across its local X, which is the joint's across axis
    // (the left-apron arrangement: thickness along X). Each apron is a plain world part.
    const [leg, , al] = thickRail({ t: 1.5, withLeft: true }).sort((a, b) => a.id.localeCompare(b.id)).reduce((acc, b) => {
      if (b.id === 'FL') acc[0] = b; else if (b.id === 'AF') acc[1] = b; else acc[2] = b;
      return acc;
    }, [] as Board[]);
    const X = 40;
    const d = { id: 'd', boards: [leg!], instances: [], hardware: [] };
    const inst = (id: string, x: number, mirrored: boolean) => ({ id, name: `Leg ${id}`, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const, ...(mirrored ? { mirrored: true as const } : {}) });
    const legs: SloydDocument = { ...createDocument('Legs'), definitions: [d], instances: [inst('i1', 0, false), inst('i2', X, true)] };
    // The mirrored copy's world min corner, read back (never assumed): the right apron sits on it as the left one sits on the first.
    const leg2 = worldParts(legs).find((b) => b.id.startsWith('i2'))!;
    const right = { ...al!, id: 'AR', name: 'Right apron', position: [leg2.position[0] + (al!.position[0] as number), al!.position[1], al!.position[2]] as [number, number, number] };
    const doc: SloydDocument = { ...legs, boards: [{ ...al!, name: 'Left apron' }, right] };
    const ids = worldParts(doc).map((b) => b.id);
    const rows1 = looseTenonPlan(doc, ids, { ...AUTO, rows: 1 });
    if (typeof rows1 === 'string') throw new Error(`rows 1 refused: ${rows1}`);
    expect(rows1.joints).toBe(2);
    const p = looseTenonPlan(doc, ids, AUTO);
    if (typeof p === 'string') throw new Error(`refused: ${p}`);
    expect(p.joints).toBe(2);
    expect(p.doubled).toBe(2);
    sound(doc, p);
  });

  it('C11: each part stores a station\'s two mortises min side first in its own frame', () => {
    const doc = docOf(thickRail({ t: 1.5 }));
    const p = plan(doc);
    for (const id of ['FL', 'AF']) {
      const b = p.parts.get(id)!;
      const at = fresh(doc, p, id).map((m) => mortiseAcrossPlace(b, m));
      expect(at).toEqual([...at].sort((x, y) => x - y));
    }
  });

  it('Important 2 (C10): a 1 3/4" leg with two 1 1/2" aprons (1/8" in): Auto loses no joint Rows 1 cuts', () => {
    const doc = docOf(plumbTable(true, { leg: 1.75, apron: 1.5 }).filter((b) => ['FL', 'AF', 'AL'].includes(b.id)));
    const ids = ['FL', 'AF', 'AL'];
    const one = looseTenonPlan(doc, ids, { ...AUTO, rows: 1 });
    if (typeof one === 'string') throw new Error(one);
    expect(one.joints).toBe(2);
    const p = looseTenonPlan(doc, ids, AUTO);
    if (typeof p === 'string') throw new Error(p);
    expect(p.skipped).toEqual([]);
    expect(p.joints).toBe(2);
    sound(doc, p);
  });

  it('Important 2 (C10): a 1 3/4" leg, a 1 1/2" apron and a 3/4" apron: Auto loses no joint Rows 1 cuts', () => {
    // The 3/4" apron is centred on its face (1/2" in); the 1 1/2" one 1/8" in.
    const thick = plumbTable(true, { leg: 1.75, apron: 1.5 }).filter((b) => ['FL', 'AF'].includes(b.id));
    const thin = plumbTable(true, { leg: 1.75, apron: 0.75 }).filter((b) => b.id === 'AL');
    const doc = docOf([...thick, ...thin]);
    const ids = ['FL', 'AF', 'AL'];
    const one = looseTenonPlan(doc, ids, { ...AUTO, rows: 1 });
    if (typeof one === 'string') throw new Error(one);
    const p = looseTenonPlan(doc, ids, AUTO);
    if (typeof p === 'string') throw new Error(p);
    expect(p.joints).toBe(one.joints);
    expect(p.skipped).toEqual([]);
    sound(doc, p);
  });
});
