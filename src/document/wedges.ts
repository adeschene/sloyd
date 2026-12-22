import type { Board, FlatDocument, Mortise, RectTenon, RoundTenon } from './types';
import { flareAtWidth, mortiseJointsOf, relationKey } from './mortiseJoints';
import { isFlared, isThrough, mortiseDepth, mortisesOf } from './mortises';
import { floorToGrid } from './stretchers';
import { builtRectTenons, rectTenonsOf } from './rectTenons';
import { builtTenons, tenonSlope } from './roundTenons';
import { ceilToGrid } from './splines';

/**
 * Wedges as cut-list pieces (fu 751, wedge pieces spec): THE one home of a wedge's BLANK. No wedge count, size or product is
 * stored (inv 55's spirit); the tenon may store only a picked wood and a typed fat end (fu 1053, schema 56: `wedgeMaterial`,
 * `wedgeFat`), read here. Every wedge is derived from a BUILT wedged rect tenon (`builtRectTenons`: a faulted tenon draws no kerfs
 * and gets no wedges), seated or not. Words are `wedgeText.ts`'; this file imports no `units` (the `→ units` edge rule).
 */

/** The drive-and-trim allowance added to a kerf's depth (spec: "length `ceilToGrid(wedgeDepth + 1/2")`"). */
const WEDGE_DRIVE = 0.5;
/** The fat end: `WEDGE_FAT_FACTOR` × the kerf, never under `WEDGE_FAT_MIN` (spec; Claude's call, one named pair to retune). */
const WEDGE_FAT_FACTOR = 3;
const WEDGE_FAT_MIN = 3 / 16;

/** One wedge's blank: `length` along the kerf (rounded UP to the document's grid, never short), `width` across the tenon
 *  (its `thickness`, exact), `thickness` the fat end (typed `wedgeFat`, else Auto); `material` the picked `wedgeMaterial`, else
 *  the tenon part's own (fu 1053). `fox` (flared mortises spec M13, fu 753; no key on any other): driven by a blind mortise's floor, so every size is a
 *  MOST, `length` rounded DOWN, and its row says so. */
export interface Wedge { length: number; width: number; thickness: number; material: string; fox?: true }

/** Whether `b` has a BUILT wedged rect tenon. */
export const hasWedges = (b: Board) => builtRectTenons(b).some((t) => t.wedges !== undefined) || wedgedRoundTenons(b).length > 0;

/** `b`'s BUILT wedged ROUND tenons (fu 1099 (b), wedged round tenons spec §6): a faulted one draws no kerf and gets no wedge. */
export const wedgedRoundTenons = (b: Board): readonly RoundTenon[] => (b.tenons ? builtTenons(b).filter((t) => t.wedges !== undefined) : []);

/** Every tenon seated in a FLARED mortise (`mortiseJointsOf`, THE recogniser) with its width along the flare (`flareAtWidth`), keyed `relationKey`: the mortise and its depth. Empty,
 *  with nothing recognised, when no mortise of `flat` is flared. */
function flaredSeats(flat: FlatDocument): Map<string, { m: Mortise; depth: number }> {
  const out = new Map<string, { m: Mortise; depth: number }>();
  if (!flat.boards.some((b) => mortisesOf(b).some(isFlared))) return out;
  for (const j of mortiseJointsOf(flat.boards, flat.bandTypes)) {
    const b = flat.boards[j.mortisePart]!;
    const a = flat.boards[j.tenonPart]!;
    const m = mortisesOf(b).find((x) => x.id === j.mortise);
    const t = rectTenonsOf(a).find((x) => x.id === j.tenon);
    if (m && t && isFlared(m) && flareAtWidth(a, t, b, m)) out.set(relationKey(a.id, t.id), { m, depth: mortiseDepth(b, m) });
  }
  return out;
}

/**
 * A wedge's length and Auto fat end in a flared mortise (flared mortises spec M12, M13). The `n` wedges fill the spread, so at the tenon's tip each
 * kerf opens from `k` to `k + 2·flare / n`.
 * - Blind (FOX): the floor drives the wedge home, so it is exactly that thick and no longer than its kerf is deep (rounded DOWN): any more and the
 *   joint never closes.
 * - Through: at least that thick at the FAR FACE, `u` up from its thin end (the kerf's depth less what the tenon stands proud), on a blank `length`
 *   long; never under `auto`. A kerf that barely passes the far face, or stops short of it (`u` at most half its depth), keeps `auto`.
 */
function flaredWedge(t: RectTenon, depth: number, m: Mortise, length: number, auto: number, units: FlatDocument['units']): { length: number; thickness: number; fox?: true } {
  const open = t.wedgeKerf! + (2 * m.flare!) / t.wedges!;
  if (!isThrough(m)) return { length: floorToGrid(t.wedgeDepth!, units), thickness: open, fox: true };
  const u = t.wedgeDepth! - Math.max(0, t.length - depth);
  return { length, thickness: u > t.wedgeDepth! / 2 ? Math.max(auto, (open * length) / u) : auto };
}

/** Every wedge of `flat` (hidden parts and every Definition copy count, inv 43): board order, then tenon order, one entry per
 *  wedge (a tenon with `wedges: 2` gives two). */
export function wedgesOf(flat: FlatDocument): Wedge[] {
  const out: Wedge[] = [];
  const seats = flaredSeats(flat);
  for (const b of flat.boards) {
    for (const t of builtRectTenons(b)) {
      if (t.wedges === undefined || t.wedgeDepth === undefined || t.wedgeKerf === undefined) continue;
      const length = ceilToGrid(t.wedgeDepth + WEDGE_DRIVE, flat.units);
      const auto = Math.max(WEDGE_FAT_FACTOR * t.wedgeKerf, WEDGE_FAT_MIN);
      const seat = seats.get(relationKey(b.id, t.id));
      const cut = seat ? flaredWedge(t, seat.depth, seat.m, length, auto, flat.units) : { length, thickness: auto };
      const w: Wedge = {
        ...cut,
        width: t.thickness,
        // fu 1053 (W5): a typed fat end and a picked wood, else Auto and the part's own.
        thickness: t.wedgeFat ?? cut.thickness,
        material: t.wedgeMaterial ?? b.material,
      };
      for (let i = 0; i < t.wedges; i += 1) out.push({ ...w });
    }
    // Fu 1099 (b) (spec §6): a wedged round tenon's one wedge, as wide as the tenon at the KERF BOTTOM (the widest the kerf reaches:
    // a tapered tenon narrows toward its tip, so the blank is never short); after the part's rect tenons' wedges.
    for (const t of wedgedRoundTenons(b)) {
      if (t.wedgeDepth === undefined || t.wedgeKerf === undefined) continue;
      out.push({
        length: ceilToGrid(t.wedgeDepth + WEDGE_DRIVE, flat.units),
        width: t.diameter - 2 * tenonSlope(t) * (t.length - t.wedgeDepth),
        thickness: t.wedgeFat ?? Math.max(WEDGE_FAT_FACTOR * t.wedgeKerf, WEDGE_FAT_MIN),
        material: t.wedgeMaterial ?? b.material,
      });
    }
  }
  return out;
}

/**
 * `b`'s UNWEDGED twin (fu 751): RECT tenons only (a round tenon's kerf wood is `bodies.ts`' `roundKerfWood`: its twin would build
 * by another path). Every BUILT wedged rect tenon (or, given `only`, that one tenon alone: fu 1053's per-tenon wood)
 * with its wedge keys (`wedges`, `wedgeDepth`, `wedgeKerf`, `wedgeMaterial`, `wedgeFat`) taken off, nothing else changed (a
 * faulted tenon is left as stored: it draws no kerfs). Weight reads its wood (`weight.ts` `wedgeFills`): the wedges fill exactly
 * what the kerfs carve, whatever the tenon's ends or tip and shoulder angles.
 */
export function unwedged(b: Board, only?: string): Board {
  const ids = new Set(builtRectTenons(b).filter((t) => t.wedges !== undefined && (only === undefined || t.id === only)).map((t) => t.id));
  return {
    ...b,
    rectTenons: (b.rectTenons ?? []).map((t) => {
      if (!ids.has(t.id)) return t;
      const { wedges: _n, wedgeDepth: _d, wedgeKerf: _k, wedgeMaterial: _m, wedgeFat: _f, ...rest } = t;
      return rest;
    }),
  };
}
