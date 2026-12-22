import type { SloydDocument } from './types';

/**
 * The two-row rule of doubled biscuits (doubled-biscuits spec §3, §4, §8.5): the few pure numbers the butt and miter planners
 * share when they place two rows of slots across a joint. Imports only the document type, so any planner can read it.
 */

/** The rows field of a loose tenon plan: one row, two rows, or `null` for Auto. */
export type RowsField = 1 | 2 | null;
/** A biscuit joint's rows (fu 864: three only when typed, or kept by Biscuit again; Auto never takes three). */
export type RowCount = 1 | 2 | 3;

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

/** The upper bound on the row distance `c` that keeps the web between the rows: `(w - short - web) / 2` (spec §3 constraint 2); with a
 *  THIRD row down the middle (fu 864) a web on each side of it, `w/2 - short - web`. */
export function webBound(w: number, short: number, web: number, rows: 2 | 3 = 2): number {
  return (w - (rows - 1) * (short + web)) / 2;
}

/** The least width that fits two rows, or three (spec §8.5; fu 864): `c*` is the least grid step with `c >= short/2 + wall`, then `2c*` and a slot
 *  and a web for each further row. Not rounded; the sentence rounds. */
export function rowsNeed(short: number, wall: number, web: number, per: number, rows: 2 | 3 = 2): number {
  const c = Math.ceil((short / 2 + wall) * per - TOL) / per;
  return 2 * c + (rows - 1) * (short + web);
}

/** How many rows survive on a joint: its across places' distinct values (to 1e-9), at least 1 and at most `most` (spec C5): 2, or 3 for
 *  biscuits (fu 864). */
export function rowsKept(acrossPlaces: readonly number[]): 1 | 2;
export function rowsKept(acrossPlaces: readonly number[], most: 3): RowCount;
export function rowsKept(acrossPlaces: readonly number[], most: 2 | 3 = 2): RowCount {
  const seen: number[] = [];
  for (const p of acrossPlaces) if (!seen.some((q) => Math.abs(p - q) <= TOL)) seen.push(p);
  return Math.min(most, Math.max(1, seen.length)) as RowCount;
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
 * and each value holds the same number of entries; 3 likewise, only for a caller that has a word for it (`most` 3: biscuits, fu 864);
 * anything else (one value, more, unequal counts, none) is 1.
 */
export function printedRows(places: readonly number[]): 1 | 2;
export function printedRows(places: readonly number[], most: 2 | 3): RowCount;
export function printedRows(places: readonly number[], most: 2 | 3 = 2): RowCount {
  const groups: { at: number; n: number }[] = [];
  for (const p of places) {
    const g = groups.find((q) => Math.abs(q.at - p) <= TOL);
    if (g) g.n++;
    else groups.push({ at: p, n: 1 });
  }
  return groups.length >= 2 && groups.length <= most && groups.every((g) => g.n === groups[0]!.n) ? (groups.length as RowCount) : 1;
}

/**
 * What the hardware line says of doubled joints (fu 863), each given as its pairs' across places on one part: `2 rows of 4` when the one joint is doubled, else `2 rows of 4 in each of 3 joints`,
 * one item per rows and row length, more rows first, then longer ones. A joint is doubled (or, `most` 3, tripled) as the Plans callouts read
 * it (`printedRows`). Null when none is.
 */
export function rowsNote(joints: readonly (readonly number[])[], most: 2 | 3 = 2): string | null {
  const by = new Map<string, { rows: number; n: number; k: number }>();
  for (const places of joints) {
    const rows = printedRows(places, most);
    if (rows === 1) continue;
    const n = places.length / rows;
    const at = by.get(`${rows}|${n}`);
    if (at) at.k += 1; else by.set(`${rows}|${n}`, { rows, n, k: 1 });
  }
  if (by.size === 0) return null;
  return [...by.values()].sort((a, b) => b.rows - a.rows || b.n - a.n)
    .map(({ rows, n, k }) => `${rows} rows of ${n}${joints.length === 1 ? '' : k === 1 ? ' in 1 joint' : ` in each of ${k} joints`}`).join(', ');
}
