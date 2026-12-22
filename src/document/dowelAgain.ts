import type { Board, CutFrom, HoleRow, SloydDocument } from './types';
import { flatDocument } from './tree';
import { assertCovers, jointKey, sharedOutsideSelection, storageGroupOf, stripPerGroup, type RemovePlan } from './biscuits';
import { linkSplit, writePlanned } from './splines';
import { worldParts } from './tree';
import { dowelPairings, dowelRow } from './dowelJoints';
import { entryWoodDepth } from './holeFaults';
import { dowelCorners, dowelPlan, DOWEL_COUNT_MAX, DOWEL_COUNT_MIN, dowelDepthGrid, type DowelFields, type DowelKept, type DowelPlan } from './dowelledMiters';
import { EPS } from './tolerance';
import { DOWEL_AGAIN_APRON, DOWEL_AGAIN_NOTHING, DOWEL_AGAIN_NO_CORNER, DOWEL_REMOVE_NOTHING, dowelAgainLinked, dowelLinkSplit } from './dowelText';
import { apronOf } from './aprons';

/*
 * DOWEL AGAIN (fu 818; spec `2026-12-10-sloyd-again-edits-and-dowels-design.md` section B): re-plan the selection's ALREADY-dowelled
 * corners, replacing their dowel rows, over the SAME planner (`splineAgainPlan`'s pattern): the finder (`dowelCorners`), the corners
 * whose ends hold dowel rows (`dowelEndRows`), the shared-storage refusal (C9), a trial without those rows (per STORAGE GROUP,
 * `stripPerGroup`), then `dowelPlan` on the trial RESTRICTED to them (`DowelScope`). Where a field is Auto (null) a corner KEEPS its
 * old diameter, depth (typed to the planner, C11) and count (only when a whole number in the panel's range; else Auto). The plan's
 * `parts` are full boards relative to the ORIGINAL document, so `applyDowels` writes removal and plan in ONE document. Its own module
 * (as `looseAgain.ts`). Pure; every sentence is `dowelText.ts`'.
 */

/** A part's dowel rows entering at its end `end`: single blind headless bores through an end cut's face (the Dowel the miters
 *  rows; a headed or through bore is not one), in row order. */
export function dowelEndRows(b: Board, end: CutFrom): HoleRow[] {
  return b.holes.filter((r) => dowelRow(b, r) && r.face === 'length' && r.from === end && entryWoodDepth(b, r) !== undefined);
}

/** A kept depth read back off a stored row carries the world round trip's few-ulp noise (`depth = t·‖bit‖ + wood`). Where it lies
 *  within `EPS` of a point of the planner's own depth grid (`dowelDepthGrid`: 1/16", or whole mm) it IS that grid point, so an
 *  unchanged frame re-plans bitwise; a typed depth off the grid stays as read. */
const snapToGrid = (x: number, per: number) => { const g = Math.round(x * per) / per; return Math.abs(x - g) <= EPS ? g : x; };

/**
 * Dowel the miters AGAIN (fu 818) among world parts `ids`: the plan, or the first refusal sentence (before any mutation). The
 * corners (`dowelCorners`: a finder refusal refuses as Dowel the miters does); the DOWELLED ones, where either end holds dowel rows,
 * else `DOWEL_AGAIN_NOTHING` (no corner at all: `DOWEL_AGAIN_NO_CORNER`, or `DOWEL_AGAIN_APRON` when an apron is selected); C9 over every part of those corners; the trial without those ends' dowel rows; `dowelPlan` on it
 * restricted to them. Each corner keeps, from the first side that holds rows and where the field is Auto: the diameter, the depth in
 * the wood (or each dowel's own, fu 819) and the count (the latter only within 2..8, else Auto). Any planner refusal refuses the WHOLE action; a headed bore
 * stays and is refused by the `holeFaults` decider (it meets the new rows); `dowelAlready` fires only on a leftover entering bore that
 * is not a dowel row (a cam row).
 */
export function dowelAgainPlan(doc: SloydDocument, ids: readonly string[], f: DowelFields): DowelPlan | string {
  const flat = flatDocument(doc);
  const all = dowelCorners(flat, ids);
  if (typeof all === 'string') return all;
  // No mitered corner at all (fu 1016 (e)): say so, and point an apron's dowels to Fit.
  if (all.length === 0) {
    const world = worldParts(doc);
    const picked = new Set(ids);
    return world.some((b) => picked.has(b.id) && apronOf(world, b, doc.bandTypes, doc) !== null) ? DOWEL_AGAIN_APRON : DOWEL_AGAIN_NO_CORNER;
  }
  const byId = new Map(flat.boards.map((b) => [b.id, b]));
  const kept = new Map<string, DowelKept>();
  const drop = new Map<string, Set<string>>();
  const written: string[] = [];
  const per = dowelDepthGrid(doc.units);
  for (const c of all) {
    const sides = [{ b: byId.get(c.a)!, end: c.endA }, { b: byId.get(c.b)!, end: c.endB }].map((s) => ({ ...s, rows: dowelEndRows(s.b, s.end) }));
    if (sides.every((s) => s.rows.length === 0)) continue;
    const first = sides.find((s) => s.rows.length > 0)!;
    const rows = first.rows;
    // Fu 819: a corner whose dowels differ in depth stays so unless told otherwise, its deepest the most any may have; made one
    // depth, it takes the least (the one that fits every dowel). `each` ASKED for keeps no depth: every dowel is fitted afresh.
    const depths = rows.map((r) => snapToGrid(entryWoodDepth(first.b, r)!, per));
    const differ = Math.max(...depths) - Math.min(...depths) > EPS;
    const each = f.each ?? differ;
    const depth = !each ? Math.min(...depths) : f.each ? null : Math.max(...depths);
    kept.set(jointKey([c.a, c.b]), {
      each,
      ...(f.diameter === null ? { diameter: rows[0]!.diameter } : {}),
      ...(f.depth === null && depth !== null ? { depth } : {}),
      ...(f.count === null && rows.length >= DOWEL_COUNT_MIN && rows.length <= DOWEL_COUNT_MAX ? { count: rows.length } : {}),
    });
    for (const s of sides) for (const r of s.rows) drop.set(s.b.id, (drop.get(s.b.id) ?? new Set()).add(r.id));
    written.push(c.a, c.b);
  }
  if (kept.size === 0) return DOWEL_AGAIN_NOTHING;
  const shared = sharedOutsideSelection(doc, [...new Set(written)], ids);
  if (shared) return dowelAgainLinked(shared.part, shared.other);
  // Every dowelled corner's parts are stripped, even a part with no rows at the corner's other end (an empty set is harmless).
  const { trial, parts: stripped } = stripPerGroup(doc, drop, (b: Board, off) => ({ ...b, holes: b.holes.filter((r) => !off.has(r.id)) }));
  const plan = dowelPlan(trial, ids, f, {
    only: (s) => kept.has(jointKey(s)),
    kept: (s) => kept.get(jointKey(s)) ?? null,
  });
  if (typeof plan === 'string') return plan;
  assertCovers(stripped, plan.parts, 'dowelAgainPlan');
  return plan;
}

/*
 * ---- REMOVE DOWELS (fu 818; `removeMiterPlan`'s pattern): the selection's dowel rows and each one's recognised partner. ---- */

/**
 * The rows Remove dowels takes among world parts `ids`, as world part id -> row ids, or the first refusal sentence: the ONE walk
 * under `removeDowelsPlan` and `removableDowelCount`. Taken: both rows of every `dowelPairings` pair where either row's part is
 * selected, plus every `dowelEndRows` row (both ends) on a selected part that is in no pair. Never taken: a shelf-pin row, a
 * face bore, a headed or through bore, a cam row. Nothing found: `DOWEL_REMOVE_NOTHING`. C9 runs over every part written,
 * partners included. Nothing is written here.
 */
function removeDrop(doc: SloydDocument, ids: readonly string[]): Map<string, Set<string>> | string {
  const flat = flatDocument(doc);
  const picked = new Set(ids);
  const drop = new Map<string, Set<string>>();
  const take = (part: string, id: string) => drop.set(part, (drop.get(part) ?? new Set()).add(id));
  const paired = new Set<string>();
  for (const j of dowelPairings(flat)) {
    const [a, b] = [flat.boards[j.a]!, flat.boards[j.b]!];
    for (const p of j.pairs) {
      paired.add(`${a.id}#${p.rowA}`);
      paired.add(`${b.id}#${p.rowB}`);
      if (picked.has(a.id) || picked.has(b.id)) { take(a.id, p.rowA); take(b.id, p.rowB); }
    }
  }
  for (const b of flat.boards) {
    if (!picked.has(b.id)) continue;
    for (const end of ['min', 'max'] as CutFrom[]) for (const r of dowelEndRows(b, end)) if (!paired.has(`${b.id}#${r.id}`)) take(b.id, r.id);
  }
  if (drop.size === 0) return DOWEL_REMOVE_NOTHING;
  const shared = sharedOutsideSelection(doc, [...drop.keys()], ids);
  if (shared) return dowelAgainLinked(shared.part, shared.other);
  // Every world part of a taken part's STORAGE GROUP (a Shape's users, every placement of one stored part) stores the SAME rows,
  // so it is named too, with the group's union: else `writeBackParts` would write only some users and split the Shape (inv 45).
  // C9 above has already refused an unselected mate, so every part added here is selected. `slots` counts every such copy, as
  // Remove splines counts every world part's slots.
  const world = worldParts(doc);
  const union = new Map<string, Set<string>>();
  for (const [id, rows] of drop) {
    const g = storageGroupOf(doc, world.find((b) => b.id === id)!);
    const u = union.get(g) ?? new Set<string>();
    for (const r of rows) u.add(r);
    union.set(g, u);
  }
  for (const b of world) {
    const u = union.get(storageGroupOf(doc, b));
    if (u && !drop.has(b.id)) drop.set(b.id, new Set([...u].filter((r) => b.holes.some((h) => h.id === r))));
  }
  return drop;
}

/** Remove dowels among world parts `ids`: the plan (`slots` counts every row taken, both halves), or the first refusal sentence
 *  (before any mutation). Rows leave through `stripPerGroup`, so a Shape's users and every placement stay in agreement. */
export function removeDowelsPlan(doc: SloydDocument, ids: readonly string[]): RemovePlan | string {
  const drop = removeDrop(doc, ids);
  if (typeof drop === 'string') return drop;
  const { parts } = stripPerGroup(doc, drop, (b: Board, off) => ({ ...b, holes: b.holes.filter((r) => !off.has(r.id)) }));
  // The link post-condition (inv 61's pattern, as Dowel the miters): no Shape may end up split across its users.
  const world0 = worldParts(doc);
  const names = new Map(world0.map((b) => [b.id, b.name]));
  const split = linkSplit(doc, writePlanned(doc, parts), world0, (id) => names.get(id) ?? id, dowelLinkSplit);
  if (split) return split;
  return { parts, slots: [...drop.values()].reduce((n, x) => n + x.size, 0) };
}

/** The Dowel panel's number beside Remove dowels, or null where `removeDowelsPlan` refuses: the SAME walk, nothing written.
 *  Deliberately skips the `linkSplit` guard (unreachable after the storage-group expansion; the button would refuse with a sentence if it ever fired). */
export function removableDowelCount(doc: SloydDocument, ids: readonly string[]): number | null {
  const drop = removeDrop(doc, ids);
  return typeof drop === 'string' ? null : [...drop.values()].reduce((n, x) => n + x.size, 0);
}
