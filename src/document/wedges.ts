import type { Board, FlatDocument } from './types';
import { builtRectTenons } from './rectTenons';
import { ceilToGrid } from './splines';

/**
 * Wedges as cut-list pieces (fu 751, wedge pieces spec): THE one home of a wedge's BLANK. Nothing about a wedge is stored
 * (inv 55's spirit): every wedge is derived from a BUILT wedged rect tenon (`builtRectTenons`: a faulted tenon draws no kerfs
 * and gets no wedges), seated or not. Words are `wedgeText.ts`'; this file imports no `units` (the `→ units` edge rule).
 */

/** The drive-and-trim allowance added to a kerf's depth (spec: "length `ceilToGrid(wedgeDepth + 1/2")`"). */
const WEDGE_DRIVE = 0.5;
/** The fat end: `WEDGE_FAT_FACTOR` × the kerf, never under `WEDGE_FAT_MIN` (spec; Claude's call, one named pair to retune). */
const WEDGE_FAT_FACTOR = 3;
const WEDGE_FAT_MIN = 3 / 16;

/** One wedge's blank: `length` along the kerf (rounded UP to the document's grid, never short), `width` across the tenon
 *  (its `thickness`, exact), `thickness` the fat end; `material` the tenon part's own. */
export interface Wedge { length: number; width: number; thickness: number; material: string }

/** Whether `b` has a BUILT wedged rect tenon. */
export const hasWedges = (b: Board) => builtRectTenons(b).some((t) => t.wedges !== undefined);

/** Every wedge of `flat` (hidden parts and every Definition copy count, inv 43): board order, then tenon order, one entry per
 *  wedge (a tenon with `wedges: 2` gives two). */
export function wedgesOf(flat: FlatDocument): Wedge[] {
  const out: Wedge[] = [];
  for (const b of flat.boards) {
    for (const t of builtRectTenons(b)) {
      if (t.wedges === undefined || t.wedgeDepth === undefined || t.wedgeKerf === undefined) continue;
      const w: Wedge = {
        length: ceilToGrid(t.wedgeDepth + WEDGE_DRIVE, flat.units),
        width: t.thickness,
        thickness: Math.max(WEDGE_FAT_FACTOR * t.wedgeKerf, WEDGE_FAT_MIN),
        material: b.material,
      };
      for (let i = 0; i < t.wedges; i += 1) out.push({ ...w });
    }
  }
  return out;
}

/**
 * `b`'s UNWEDGED twin (fu 751): every BUILT wedged rect tenon with its wedge keys (`wedges`, `wedgeDepth`, `wedgeKerf`) taken
 * off, nothing else changed (a faulted tenon is left as stored: it draws no kerfs). Weight reads its wood (`weight.ts`
 * `wedgeFills`): the wedges fill exactly what the kerfs carve, whatever the tenon's ends or tip and shoulder angles.
 */
export function unwedged(b: Board): Board {
  const ids = new Set(builtRectTenons(b).filter((t) => t.wedges !== undefined).map((t) => t.id));
  return {
    ...b,
    rectTenons: (b.rectTenons ?? []).map((t) => {
      if (!ids.has(t.id)) return t;
      const { wedges: _n, wedgeDepth: _d, wedgeKerf: _k, ...rest } = t;
      return rest;
    }),
  };
}
