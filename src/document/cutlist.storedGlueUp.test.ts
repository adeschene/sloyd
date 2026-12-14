import { describe, expect, it } from 'vitest';
import type { Units } from '../units/length';
import { buildCutList } from './cutlist';
import { createBoard, createDocument } from './document';
import { BAND_SIDES, BUILT_IN_BAND } from './banding';
import type { Board, BandType, FlatDocument } from './types';

/** fu 556 (stored glue-up spec §3): a stored glue-up prints a setup line, splits rows, and counts the strips' stock. Project
 *  allowances are the defaults, 1/8" and 1". Hand values: 40 × 22 × 3/4, 4 strips → 3/4 × 5-5/8 × 41; stock 4 × 0.75 × 5.625 × 41. */
const maple: BandType = { id: 'm', name: 'Maple edging 1/4"', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
const top = (id: string, over: Partial<Board> = {}): Board =>
  ({ ...createBoard({ id, name: 'Top', length: 40, width: 22, thickness: 0.75, material: 'pine' }), ...over });
const flat = (boards: Board[], units?: Units): FlatDocument =>
  ({ ...createDocument('T'), boards, bandTypes: [BUILT_IN_BAND, maple], ...(units ? { units } : {}) } as FlatDocument);
const rows = (d: FlatDocument) => buildCutList(d).groups.flatMap((g) => g.rows);
const LINE = 'Glue up from 4 strips, each 3/4" × 5-5/8" × 41"';

describe('the cut list with a stored glue-up (fu 556)', () => {
  it('the row prints the setup line, last', () => {
    const r = rows(flat([top('a', { glueUp: { strips: 4 } })]))[0]!;
    expect(r.setup[r.setup.length - 1]).toBe(LINE);
    expect(r.dims).toBe('40" × 22"');
  });
  it('a metric project prints millimetres', () => {
    const r = rows(flat([top('a', { glueUp: { strips: 4 } })], { display: 'metric-mm', precision: 16 } as Units))[0]!;
    expect(r.setup).toContain('Glue up from 4 strips, each 19 × 143 × 1041 mm');
  });
  it('parts differing only in glue-up are separate rows; equal ones share one', () => {
    expect(rows(flat([top('a', { glueUp: { strips: 3 } }), top('b', { glueUp: { strips: 4 } })])).length).toBe(2);
    expect(rows(flat([top('a', { glueUp: { strips: 4 } }), top('b')])).length).toBe(2);
    const one = rows(flat([top('a', { glueUp: { strips: 4 } }), top('b', { glueUp: { strips: 4 } })]));
    expect(one.length).toBe(1);
    expect(one[0]!.qty).toBe(2);
  });
  it('the row and group stock count the strips, not the part', () => {
    const list = buildCutList(flat([top('a', { glueUp: { strips: 4 } })]));
    expect(list.groups[0]!.rows[0]!.stockInches).toBeCloseTo(691.875, 9);
    expect(list.groups[0]!.stockInches).toBeCloseTo(691.875, 9);
  });
  it('a banded part takes its strips from the core', () => {
    // Maple 1/4" on both long edges: core width 21-1/2, strips 21.5/4 + 1/8 = 5-1/2.
    const d = flat([top('a', { glueUp: { strips: 4 }, bands: [{ side: BAND_SIDES[0]!, type: 'm' }, { side: BAND_SIDES[1]!, type: 'm' }] })]);
    const r = rows(d).find((x) => x.names.includes('Top'))!;
    expect(r.setup).toContain('Glue up from 4 strips, each 3/4" × 5-1/2" × 41"');
    expect(r.stockInches).toBeCloseTo(4 * 0.75 * 5.5 * 41, 9);
  });
  it('end grain and sheet goods ignore a stored glue-up', () => {
    for (const over of [{ grain: 'thickness' as const }, { material: 'plywood' }]) {
      const without = buildCutList(flat([top('a', over)]));
      const withIt = buildCutList(flat([top('a', { ...over, glueUp: { strips: 4 } })]));
      expect(JSON.stringify(withIt)).toBe(JSON.stringify(without));
    }
  });
});
