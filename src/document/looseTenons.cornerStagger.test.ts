import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { Board, SloydDocument } from './types';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { mortisesOf } from './mortises';
import { worldParts } from './tree';
import { insertItems } from './treeOps';
import { apronPlan } from './aprons';
import { linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { LOOSE_TABLE } from './apronLooseFixture';

/*
 * Shop-made loose tenons at a corner (fu 947, spec `2026-12-04-sloyd-shop-made-corner-stagger-design.md`): where a SQUARE corner of
 * two shop-made joints, the later one TYPED Rows 2, would skip the later one, the later joint is staggered along its run (tier 1).
 * Everything else (Rows Auto, Rows 1, Dominos, linked legs, head-on pairs) is byte for byte as master (the snapshots, taken on
 * master before the change).
 */

type Pair = readonly [string, string];
const PAIRS: readonly Pair[] = [['Front left', 'Front right'], ['Back left', 'Back right'], ['Front left', 'Back left'], ['Front right', 'Back right']];
const FIELDS: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null, rows: null, ends: null };
const ALL = (d: SloydDocument) => worldParts(d).map((b) => b.id);

/** The table (`linkedTableDocument(linked)`, unlinked by default) with four plain rails `Rail 0..3`, `width` × `thickness`, where Add
 *  apron would put each pair's apron (planned on the UNLINKED table, its mortises dropped; `looseTenons.linked.test.ts`' `railsAt`). */
function railTable(width: number, thickness: number, linked = false): SloydDocument {
  const base = linkedTableDocument(false);
  const rails: Board[] = PAIRS.map(([a, b], i) => {
    const p = apronPlan(base, pairNamed(base, a, b), { ...LOOSE_TABLE, width, thickness });
    if (typeof p === 'string') throw new Error(p);
    const x: Board = { ...p.apron, name: `Rail ${i}` };
    delete (x as Partial<Board>).mortises;
    return x;
  });
  return insertItems(linkedTableDocument(linked), null, { boards: rails });
}

/** `looseTenons.headOn.test.ts`' fixture: an upright post `d` thick and two flat shelves `t` thick butted to its two faces at y 15. */
function post(d: number, t: number): SloydDocument {
  const p = createBoard({ id: 'M', name: 'Post', length: 30, width: 11.25, thickness: d, posture: 'upright', rotation: 90, position: [18, 0, 0] });
  const shelf = (id: string, name: string, x: number) => createBoard({ id, name, length: 12, width: 11.25, thickness: t, position: [x, 15, 0] });
  return { ...createDocument('Head-on'), boards: [p, shelf('A', 'Left shelf', 6), shelf('B', 'Right shelf', 18 + d)] };
}

/** What a plan writes, for a snapshot: the joints, the skips, and every part's mortises after writing (ids are minted: stripped). */
function written(d: SloydDocument, f: LooseFields) {
  const lp = looseTenonPlan(d, ALL(d), f);
  if (typeof lp === 'string') return lp;
  return {
    joints: lp.joints, skipped: lp.skipped,
    mortises: worldParts(applyLooseTenons(d, lp)).map((b) => [b.name, mortisesOf(b).map(({ id: _id, ...m }) => m)]),
  };
}

describe('byte for byte: every plan master joins or skips outside the gates is unchanged (fu 947)', () => {
  it('Rows Auto and Rows 1 at every matrix size: exactly master\'s plan (snapshot taken before the change)', () => {
    for (const w of [1.5, 3, 4, 5, 6, 8]) for (const t of [1, 1.5]) for (const rows of [null, 1] as const) {
      expect(written(railTable(w, t), { ...FIELDS, rows })).toMatchSnapshot(`${w}x${t} rows ${rows}`);
    }
  });

  it('a Rows-2 Domino (5x30) table at 8": master\'s plan', () => {
    expect(written(railTable(8, 1.5), { ...FIELDS, domino: '5x30', rows: 2 })).toMatchSnapshot('domino 5x30 8x1.5 rows 2');
  });

  it('a LINKED turn-0 Rows-2 table at 8": master\'s plan (no stagger on a shared part)', () => {
    for (const thickness of [0.25, null]) {
      expect(written(railTable(8, 1.5, true), { ...FIELDS, thickness, rows: 2 })).toMatchSnapshot(`linked 8x1.5 rows 2 T ${thickness}`);
    }
  });

  it('head-on (a 3/4" middle side, fu 907) with Rows 2 typed: master\'s plan', () => {
    expect(written(post(0.75, 0.75), { ...FIELDS, rows: 2 })).toMatchSnapshot('head-on 0.75 rows 2');
    expect(written(post(0.75, 1.5), { ...FIELDS, rows: 2 })).toMatchSnapshot('head-on 0.75 shelves 1.5 rows 2');
  });
});
