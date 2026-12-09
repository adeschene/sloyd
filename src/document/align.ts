import type { Guide, SloydDocument } from './types';
import { worldParts, isCovered, partAt, instanceAt } from './tree';
import { partsBounds } from './worldBounds';
import { noRoomText, overlapText } from './alignText';

/**
 * Align and space evenly (align spec): the pure decisions. Each returns one WORLD delta per item, index for index; nothing
 * here moves anything, and nothing rounds (inv 25: these are exact moves). The store applies the deltas in one edit.
 */

/** An item of the selection: a part or an assembly at the open level, with its REAL world extent (spec §2). */
export interface AlignItem { id: string; name: string; min: readonly number[]; max: readonly number[] }
export type Axis = 0 | 1 | 2;
export type Edge = 'min' | 'centre' | 'max';
type V3 = [number, number, number];

/**
 * Inches. A move this small is "already there": a result lands within an ulp of its target, not on it (`pos + (target − max)
 * + size` rounds), so without this a second click would push an undo entry that moves a part by 1e-15 (final review I1; inv 4).
 * The same tolerance as space evenly's refusal; far below anything a check or a reader sees.
 */
export const ALIGN_EPS = 1e-9;
const along = (axis: Axis, v: number): V3 => {
  const d: V3 = [0, 0, 0];
  if (Math.abs(v) > ALIGN_EPS) d[axis] = v;
  return d;
};
const at = (it: AlignItem, axis: Axis, edge: Edge) =>
  edge === 'min' ? it.min[axis]! : edge === 'max' ? it.max[axis]! : (it.min[axis]! + it.max[axis]!) / 2;

/** Align's target (fu 534): the item selected first (today's), the floor (Y only), a typed coordinate, or a guide by id. */
export type AlignTarget = { kind: 'first' } | { kind: 'floor' } | { kind: 'value'; at: number } | { kind: 'guide'; id: string };

/** A guide's coordinate on `axis`, or null: a point has all three, an AXIS line its two fixed ones, an oblique line none. */
export function guideCoordinate(g: Guide, axis: Axis): number | null {
  if (g.to !== undefined) return null;
  if (g.axis !== undefined && g.axis === (['x', 'y', 'z'] as const)[axis]) return null;
  return g.at[axis]!;
}

/** The target's coordinate on `axis` (null: the target has none there, or the guide is not among `guides`); `first` is not one. */
export function targetCoordinate(to: Exclude<AlignTarget, { kind: 'first' }>, axis: Axis, guides: readonly Guide[]): number | null {
  if (to.kind === 'floor') return axis === 1 ? 0 : null;
  if (to.kind === 'value') return to.at;
  const g = guides.find((x) => x.id === to.id);
  return g ? guideCoordinate(g, axis) : null;
}

/**
 * Align to a fixed COORDINATE (fu 534: the floor, a guide or a typed value): EVERY item moves so its `edge` on `axis` lands on
 * `target`. Exact (inv 25); a move within `ALIGN_EPS` is no move.
 */
export function alignToDeltas(items: readonly AlignItem[], axis: Axis, edge: Edge, target: number): V3[] {
  return items.map((it) => along(axis, target - at(it, axis, edge)));
}

/** Align to the ANCHOR, `items[0]` (the item selected first), which never moves (spec §3). */
export function alignDeltas(items: readonly AlignItem[], axis: Axis, edge: Edge): V3[] {
  const target = at(items[0]!, axis, edge);
  return items.map((it, i) => (i === 0 ? [0, 0, 0] : along(axis, target - at(it, axis, edge))));
}

/**
 * Equal gaps between neighbours along `axis`, the two OUTERMOST items fixed (spec §4). Ordered by min, then max, then
 * selection order. Each inner item is placed directly from the first item's max — never from a running position — so no
 * drift accumulates. Refused, with its sentence, when the inner items do not fit between the outer two.
 */
export function distributeDeltas(items: readonly AlignItem[], axis: Axis): V3[] | { refused: string } {
  const order = items.map((it, i) => ({ it, i }))
    .sort((p, q) => p.it.min[axis]! - q.it.min[axis]! || p.it.max[axis]! - q.it.max[axis]! || p.i - q.i);
  const first = order[0]!.it, last = order[order.length - 1]!.it;
  const inner = order.slice(1, -1);
  const size = (it: AlignItem) => it.max[axis]! - it.min[axis]!;
  const g = (last.min[axis]! - first.max[axis]! - inner.reduce((s, p) => s + size(p.it), 0)) / (order.length - 1);
  if (g < -1e-9) return { refused: noRoomText(first.name, last.name, axis) };
  const out: V3[] = items.map(() => [0, 0, 0]);
  let before = 0;
  inner.forEach((p, j) => {
    const newMin = first.max[axis]! + (j + 1) * g + before;
    out[p.i] = along(axis, newMin - p.it.min[axis]!);
    before += size(p.it);
  });
  return out;
}

/**
 * Equal CENTRES along `axis` (fu 535): the two OUTERMOST items fixed, ordered by centre, then min, then selection order. Each inner
 * item's centre is placed directly at `c_first + j × pitch` — never from a running position — so no drift accumulates (inv 25).
 * Refused, with its sentence, when two neighbours would overlap at the result.
 */
export function pitchDeltas(items: readonly AlignItem[], axis: Axis): V3[] | { refused: string } {
  const centre = (it: AlignItem) => (it.min[axis]! + it.max[axis]!) / 2;
  const order = items.map((it, i) => ({ it, i }))
    .sort((p, q) => centre(p.it) - centre(q.it) || p.it.min[axis]! - q.it.min[axis]! || p.i - q.i);
  const c0 = centre(order[0]!.it);
  const pitch = (centre(order[order.length - 1]!.it) - c0) / (order.length - 1);
  const out: V3[] = items.map(() => [0, 0, 0]);
  const placed = order.map((p, j) => {
    const d = j === 0 || j === order.length - 1 ? 0 : c0 + j * pitch - centre(p.it);
    return { p, min: p.it.min[axis]! + d, max: p.it.max[axis]! + d, d };
  });
  for (let j = 1; j < placed.length; j += 1) {
    if (placed[j]!.min < placed[j - 1]!.max - ALIGN_EPS) return { refused: overlapText(axis) };
  }
  for (const { p, d } of placed) out[p.i] = along(axis, d);
  return out;
}

/**
 * A TYPED spacing along `axis` (fu 536): the item lowest along the axis stays; every other item is placed from it — never from a
 * running position (inv 25). `gap`: ordered by min (then max, then selection order), item j's min at the first's max + j·value + the
 * sizes of the items before it. `pitch`: ordered by centre (then min, then selection order), item j's centre at the first's + j·value;
 * refused with equal centres' sentence when two neighbours would overlap. Two or more items; `value` ≥ 0 (a gap) or > 0 (a pitch).
 */
export function spacedDeltas(items: readonly AlignItem[], axis: Axis, mode: 'gap' | 'pitch', value: number): V3[] | { refused: string } {
  const centre = (it: AlignItem) => (it.min[axis]! + it.max[axis]!) / 2;
  const order = items.map((it, i) => ({ it, i })).sort(mode === 'gap'
    ? (p, q) => p.it.min[axis]! - q.it.min[axis]! || p.it.max[axis]! - q.it.max[axis]! || p.i - q.i
    : (p, q) => centre(p.it) - centre(q.it) || p.it.min[axis]! - q.it.min[axis]! || p.i - q.i);
  const first = order[0]!.it;
  const out: V3[] = items.map(() => [0, 0, 0]);
  let before = 0;
  let lastMax = first.max[axis]!;
  for (let j = 1; j < order.length; j += 1) {
    const p = order[j]!;
    const size = p.it.max[axis]! - p.it.min[axis]!;
    const d = mode === 'gap'
      ? first.max[axis]! + j * value + before - p.it.min[axis]!
      : centre(first) + j * value - centre(p.it);
    if (mode === 'pitch' && p.it.min[axis]! + d < lastMax - ALIGN_EPS) return { refused: overlapText(axis) };
    out[p.i] = along(axis, d);
    before += size;
    lastMax = p.it.max[axis]! + d;
  }
  return out;
}

/** Each selected item's extent: `partsBounds` over the world parts it covers (a leaning part leaned, an assembly whole). */
export function itemExtents(doc: SloydDocument, ids: readonly string[]): AlignItem[] {
  const world = worldParts(doc);
  return ids.flatMap((id) => {
    const b = partsBounds(world.filter((p) => isCovered(p.id, new Set([id]))));
    if (!b) return [];
    const name = partAt(doc, id)?.name ?? instanceAt(doc, id)?.name ?? id;
    return [{ id, name, min: b.min, max: b.max }];
  });
}
