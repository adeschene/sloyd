import { describe, expect, it } from 'vitest';
import { createDocument } from './document';
import type { Board, Mortise, SloydDocument } from './types';
import { looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { mortisesOf } from './mortises';
import { worldParts } from './tree';
import { gluedTop, looseCarcase, plainDoorFrame, plumbTable } from './looseTenonFixtures';
import { mm } from './holes';

/*
 * Loose tenons Task 5, Step 1 (spec §7.2's closing paragraph): what Auto MEASURES through the real planner on §14's fixtures, kept
 * as a pinned record. Numbers in sixteenths (imperial) or mm (metric). Every one agreed with the brief's hand arithmetic (the
 * report's "Measured" table): door frame T 1/4", N 1, rail end h 1", stile edge h 1", W 2"; the carcase's broad faces h 9/16";
 * the 1/2" divider T 1/4"; the centred table's legs h 5/8" both sides (the corner rule), the flush table's 1" (no corner meets).
 */

const AUTO: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null };
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Measure'), boards });
const s16 = (x: number) => Math.round(x * 16 * 1e6) / 1e6;
const smm = (x: number) => Math.round(x * 25.4 * 1e6) / 1e6;

/** Each world part's NEW mortises as `face from: station inset | W × T, h` (h = depth − c), in the given unit. */
function measured(doc: SloydDocument, unit: (x: number) => number, c: number): Record<string, string[]> {
  const p = looseTenonPlan(doc, worldParts(doc).map((b) => b.id), AUTO);
  if (typeof p === 'string') throw new Error(p);
  expect(p.skipped).toEqual([]);
  const out: Record<string, string[]> = {};
  for (const [id, b] of p.parts) {
    const old = new Set(mortisesOf(worldParts(doc).find((x) => x.id === id)!).map((m) => m.id));
    out[id] = mortisesOf(b).filter((m) => !old.has(m.id)).map((m: Mortise) =>
      `${m.face} ${m.from}: ${unit(m.station)} ${unit(m.inset)} | ${unit(m.long)} × ${unit(m.short)}, h ${unit((m.depth as number) - c)}`);
  }
  return out;
}

describe('Measured Auto values (Task 5 Step 1)', () => {
  it('the door frame: T 1/4", N 1, W 2", h 1" both sides (rail end and stile edge), centred on the rail', () => {
    expect(measured(plainDoorFrame(), s16, 1 / 16)).toEqual({
      'rail-b': ['length min: 20 6 | 32 × 4, h 16', 'length max: 20 6 | 32 × 4, h 16'],
      'stile-l': ['width max: 68 6 | 32 × 4, h 16', 'width max: 412 6 | 32 × 4, h 16'],
      'rail-t': ['length min: 20 6 | 32 × 4, h 16', 'length max: 20 6 | 32 × 4, h 16'],
      'stile-r': ['width min: 68 6 | 32 × 4, h 16', 'width min: 412 6 | 32 × 4, h 16'],
    });
  });

  it('the door frame, metric: T 6 mm, W 50 mm, h 25 mm both sides', () => {
    const doc = plainDoorFrame({ display: 'metric-mm', precision: 16 } as SloydDocument['units']);
    const m = measured(doc, smm, mm(2));
    expect(m['rail-b']).toEqual(['length min: 31.5 9.5 | 50 × 6, h 25', 'length max: 31.5 9.5 | 50 × 6, h 25']);
    expect(m['stile-l']).toEqual(['width max: 106.5 9.5 | 50 × 6, h 25', 'width max: 643.5 9.5 | 50 × 6, h 25']);
  });

  it('a carcase with a 1/2" divider: N 2 over 11 1/4", W 2"; the sides\' ends h 1", the 3/4" broad faces h 9/16", the divider T 1/4"', () => {
    const m = measured(docOf(looseCarcase({ divider: true })), s16, 1 / 16);
    expect(m.L).toEqual(['length min: 47 6 | 32 × 4, h 16', 'length min: 133 6 | 32 × 4, h 16', 'length max: 47 6 | 32 × 4, h 16', 'length max: 133 6 | 32 × 4, h 16']);
    expect(m.D).toEqual(['length min: 47 4 | 32 × 4, h 16', 'length min: 133 4 | 32 × 4, h 16', 'length max: 47 4 | 32 × 4, h 16', 'length max: 133 4 | 32 × 4, h 16']);
    expect(m.B).toEqual([
      'thickness max: 133 6 | 32 × 4, h 9', 'thickness max: 47 6 | 32 × 4, h 9', 'thickness max: 133 570 | 32 × 4, h 9',
      'thickness max: 47 570 | 32 × 4, h 9', 'thickness max: 133 288 | 32 × 4, h 9', 'thickness max: 47 288 | 32 × 4, h 9',
    ]);
  });

  it('a 30" top of three boards edge to edge: N 4 (round(30/8)), W 2", h 1" each edge', () => {
    const m = measured(docOf(gluedTop()), s16, 1 / 16);
    expect(m['1']).toEqual([63, 181, 299, 417].map((x) => `width max: ${x} 6 | 32 × 4, h 16`));
    expect(m['2']).toEqual([...[63, 181, 299, 417].map((x) => `width min: ${x} 6 | 32 × 4, h 16`), ...[63, 181, 299, 417].map((x) => `width max: ${x} 6 | 32 × 4, h 16`)]);
  });

  it('a plumb table, plain 3/4" × 4" aprons FLUSH with the legs\' outsides: no corner meets, every leg h 1"', () => {
    const m = measured(docOf(plumbTable(false)), s16, 1 / 16);
    expect(m.FL).toEqual(['width max: 416 6 | 32 × 4, h 16', 'thickness max: 416 6 | 32 × 4, h 16']);
    expect(m.AF).toEqual(['length min: 32 6 | 32 × 4, h 16', 'length max: 32 6 | 32 × 4, h 16']);
  });

  it('the same table with the aprons CENTRED on the legs: the corner rule shortens both leg mortises to h 5/8"; the aprons keep 1"', () => {
    const m = measured(docOf(plumbTable(true)), s16, 1 / 16);
    for (const leg of ['FL', 'FR', 'BL', 'BR']) for (const x of m[leg]!) expect(x).toMatch(/: 416 14 \| 32 × 4, h 10$/);
    for (const apron of ['AF', 'AB', 'AL', 'AR']) expect([...m[apron]!].sort()).toEqual(['length max: 32 6 | 32 × 4, h 16', 'length min: 32 6 | 32 × 4, h 16']);
  });
});
