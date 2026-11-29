import { nextId, storedAsShape } from '../../document/document';
import type { Board, Cut, Dimension } from '../../document/document';
import { DIMENSION_ORDER, axisFrame, boardExtents, spanFromWorldOffset } from '../../document/geometry';
import { EPS } from '../../document/tolerance';

export type V3 = [number, number, number];
export interface WorldBox { min: V3; max: V3 }


/**
 * A stored number within EPS of a 1/64" or a 0.1 mm grid point, as that point's exact float (fu 216); anything else as
 * computed. A box reaches a part through differences of world coordinates, and through a reflection on a reversed axis,
 * so the same physical cut came out an ulp apart by turn and by position, and the cut list's EXACT row key (inv 18)
 * split parts that print the same. Dyadic first (exact); 0.1 mm as `parseLength` stores a typed `x.y` mm. Never applied
 * to the row key: this is where the cut is stored.
 */
function onGrid(v: number): number {
  const d = Math.round(v * 64) / 64;
  if (Math.abs(v - d) <= EPS) return d;
  const m = Math.round(v * 254) / 10 / 25.4;
  return Math.abs(v - m) <= EPS ? m : v;
}

/** A part's own box in world space (invariant 2: position is the min corner). */
export function boxOf(b: Board): WorldBox {
  const e = boardExtents(b);
  return { min: [...b.position] as V3, max: [0, 1, 2].map((i) => b.position[i] + e[i]) as V3 };
}

/**
 * The ONE place a world box becomes a Cut (invariant 41). The cut removes
 * exactly `box ∩ board`.
 *
 * The box is mapped into the board's own frame (`axisFrame`, with direction),
 * then clipped. `face` is a
 * dimension where the clipped box reaches the board's boundary — the
 * shallowest such, ties to the earlier in DIMENSION_ORDER. `across` carries
 * the stops: the remaining dimension with the most boundary contact (full
 * span, then one end), ties to the earlier; the last is the position axis.
 * `across` is then re-stored as the shape's run (`storedAsShape`), so the
 * stored form matches the cut sheet; the region is unchanged.
 *
 * A box touching no face is an enclosed void, which no cut can make. That is
 * a recipe bug, so this THROWS rather than returning something wrong.
 *
 * `id`: given only by a PROBE (a pocket judged before it is cut, dovetails spec §7), so it mints no id and a
 * run's ids are as before; every real pocket mints one.
 */
export function pocketFor(board: Board, box: WorldBox, id?: string): Cut {
  const local = {} as Record<Dimension, [number, number]>;
  // Clamp in world-offset space, then convert: a turn may reverse an axis, so
  // the box's world span maps to the part's span reflected there.
  axisFrame(board).forEach(({ dim: d }, i) => {
    // Snap within EPS to the exact ends, so a non-dyadic coordinate cannot
    // leave a 1e-16 stop that validateCuts keeps and cutLabel calls a notch.
    const snap = (v: number) => (Math.abs(v) <= EPS ? 0 : Math.abs(v - board[d]) <= EPS ? board[d] : v);
    const lo = Math.max(0, box.min[i] - board.position[i]);
    const hi = Math.min(board[d], box.max[i] - board.position[i]);
    const [a, b] = spanFromWorldOffset(board, i, [lo, hi]);
    local[d] = [snap(a), snap(b)];
  });
  if (DIMENSION_ORDER.some((d) => local[d][1] - local[d][0] <= EPS)) {
    throw new Error(`pocketFor: the box misses ${board.name}`);
  }
  if (DIMENSION_ORDER.every((d) => local[d][0] <= EPS && local[d][1] >= board[d] - EPS)) {
    throw new Error(`pocketFor: the box removes the whole of ${board.name}`);
  }
  const atMin = (d: Dimension) => local[d][0] <= EPS;
  const atMax = (d: Dimension) => local[d][1] >= board[d] - EPS;
  const touching = DIMENSION_ORDER.filter((d) => atMin(d) || atMax(d));
  if (touching.length === 0) throw new Error(`pocketFor: an enclosed box cannot be cut from ${board.name}`);

  const reach = (d: Dimension) => local[d][1] - local[d][0];
  const face = touching.reduce((best, d) => (reach(d) < reach(best) - EPS ? d : best));
  const from = atMin(face) ? 'min' : 'max';
  const depth = from === 'min' ? local[face][1] : board[face] - local[face][0];

  // `across` carries the stops, so it is the dimension the box runs out along:
  // full span first, then one reaching an edge, then the earlier dimension.
  // Order alone put a stopped dado's stopped direction on the position axis
  // and cutLabel called it a "notch" (spec §4.1).
  const others = DIMENSION_ORDER.filter((d) => d !== face);
  const contacts = (d: Dimension) => (atMin(d) ? 1 : 0) + (atMax(d) ? 1 : 0);
  const across = contacts(others[1]) > contacts(others[0]) ? others[1] : others[0];
  const pos = others.find((d) => d !== across)!;
  const cut: Cut = {
    id: id ?? nextId(),
    face, from, across,
    offset: onGrid(local[pos][0]),
    width: onGrid(local[pos][1] - local[pos][0]),
    depth: onGrid(depth),
    stopMin: onGrid(local[across][0]),
    stopMax: onGrid(board[across] - local[across][1]),
  };
  // Stored the way the cut sheet reads it (cut-storage spec §3.2). The board's
  // existing cuts matter: another cut can open one of this cut's ends (the
  // shelf housing beside the back rabbet). Adding the new cut describes the
  // board as it will be stored but does not change the result, since
  // openSides only looks outside the cut's own opening. Same region.
  return storedAsShape({ ...board, cuts: [...board.cuts, cut] }, cut);
}
