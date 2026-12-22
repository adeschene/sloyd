import type { SloydDocument } from './types';

/**
 * The two-row rule of doubled biscuits (doubled-biscuits spec §3, §4, §8.5): the few pure numbers the butt and miter planners
 * share when they place two rows of slots across a joint. Imports only the document type, so any planner can read it.
 */

/** The rows field of a biscuit plan: one row, two rows, or `null` for Auto. */
export type RowsField = 1 | 2 | null;

const TOL = 1e-9;

/** The web left between two rows and the least stock thickness that takes two rows, in inches: imperial 1/8" and 1-1/2", metric 3 mm and 38 mm. */
export function rowConsts(units: SloydDocument['units']): { web: number; thick: number } {
  return units.display === 'metric-mm' ? { web: 3 / 25.4, thick: 38 / 25.4 } : { web: 1 / 8, thick: 1.5 };
}

/**
 * The row distance `c` for a part of width `w`: the grid step `m/per` inside `[lo, hi]` (both ends widened by 1e-9) nearest
 * `target`, the LOWER of two equally near; `null` when no step lies in the interval. `target` defaults to `w/3` (doubled biscuits);
 * doubled loose tenons (fu 902) pass `w/3 − T/6`, equal wall and web. Steps `ok` refuses are passed over (fu 798: splines, for depth).
 */
export function rowDistance(lo: number, hi: number, w: number, per: number, target: number = w / 3, ok: (c: number) => boolean = () => true): number | null {
  let best: number | null = null;
  for (let m = Math.ceil((lo - TOL) * per); m / per <= hi + TOL; m++) {
    const c = m / per;
    if (c < lo - TOL || !ok(c)) continue;
    if (best === null || Math.abs(c - target) < Math.abs(best - target) - TOL) best = c;
  }
  return best;
}

/** The upper bound on the row distance `c` that keeps the web between the rows: `(w - short - web) / 2` (spec §3 constraint 2). */
export function webBound(w: number, short: number, web: number): number {
  return (w - short - web) / 2;
}

/** The least width that fits two rows (spec §8.5): `c*` is the least grid step with `c >= short/2 + wall`, then `2c* + short + web`. Not rounded; the sentence rounds. */
export function twoRowNeed(short: number, wall: number, web: number, per: number): number {
  const c = Math.ceil((short / 2 + wall) * per - TOL) / per;
  return 2 * c + short + web;
}

/** How many rows survive on a joint: 2 when the across places hold two or more distinct values (to 1e-9), else 1 (spec C5). */
export function rowsKept(acrossPlaces: readonly number[]): 1 | 2 {
  const first = acrossPlaces[0];
  return acrossPlaces.some((p) => Math.abs(p - first) > TOL) ? 2 : 1;
}

/**
 * A slot's across place measured from the across dimension's min side (slot joint callouts spec §4.2):
 * `inset` from the min side, or `V - inset - short` from the max side, `V` the part's across extent.
 */
export function acrossPlace(inset: number, from: 'min' | 'max', short: number, V: number): number {
  return from === 'max' ? V - inset - short : inset;
}

/**
 * How many rows a joint PRINTS (spec §4.3): 2 only when the places hold exactly two distinct values (at `TOL`)
 * and each value holds the same number of entries; anything else (one value, three or more, unequal counts, none) is 1.
 */
export function printedRows(places: readonly number[]): 1 | 2 {
  const groups: { at: number; n: number }[] = [];
  for (const p of places) {
    const g = groups.find((q) => Math.abs(q.at - p) <= TOL);
    if (g) g.n++;
    else groups.push({ at: p, n: 1 });
  }
  return groups.length === 2 && groups[0]!.n === groups[1]!.n ? 2 : 1;
}

/**
 * What the hardware line says of doubled joints (fu 863), each given as its pairs' across places on one part: `2 rows of 4` when the one joint is doubled, else `2 rows of 4 in each of 3 joints`,
 * one item per row length, longest first. A joint is doubled as the Plans callouts read it (`printedRows`). Null when none is.
 */
export function rowsNote(joints: readonly (readonly number[])[]): string | null {
  const by = new Map<number, number>();
  for (const places of joints) if (printedRows(places) === 2) by.set(places.length / 2, (by.get(places.length / 2) ?? 0) + 1);
  if (by.size === 0) return null;
  return [...by].sort((a, b) => b[0] - a[0])
    .map(([n, k]) => `2 rows of ${n}${joints.length === 1 ? '' : k === 1 ? ' in 1 joint' : ` in each of ${k} joints`}`).join(', ');
}
