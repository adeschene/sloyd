import type { Board, CutFrom, HoleRow, SloydDocument } from './types';
import { flatDocument } from './tree';
import { assertCovers, jointKey, sharedOutsideSelection, stripPerGroup } from './biscuits';
import { dowelRow } from './dowelJoints';
import { entryWoodDepth } from './holeFaults';
import { dowelCorners, dowelPlan, DOWEL_COUNT_MAX, DOWEL_COUNT_MIN, dowelDepthGrid, type DowelFields, type DowelKept, type DowelPlan } from './dowelledMiters';
import { EPS } from './tolerance';
import { DOWEL_AGAIN_NOTHING, dowelAgainLinked } from './dowelText';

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
 * else `DOWEL_AGAIN_NOTHING`; C9 over every part of those corners; the trial without those ends' dowel rows; `dowelPlan` on it
 * restricted to them. Each corner keeps, from the first side that holds rows and where the field is Auto: the diameter, the depth in
 * the wood and the count (the latter only within 2..8, else Auto). Any planner refusal refuses the WHOLE action; a headed bore
 * stays and is refused by the `holeFaults` decider (it meets the new rows); `dowelAlready` fires only on a leftover entering bore that
 * is not a dowel row (a cam row).
 */
export function dowelAgainPlan(doc: SloydDocument, ids: readonly string[], f: DowelFields): DowelPlan | string {
  const flat = flatDocument(doc);
  const all = dowelCorners(flat, ids);
  if (typeof all === 'string') return all;
  const byId = new Map(flat.boards.map((b) => [b.id, b]));
  const kept = new Map<string, DowelKept>();
  const drop = new Map<string, Set<string>>();
  const written: string[] = [];
  for (const c of all) {
    const sides = [{ b: byId.get(c.a)!, end: c.endA }, { b: byId.get(c.b)!, end: c.endB }].map((s) => ({ ...s, rows: dowelEndRows(s.b, s.end) }));
    if (sides.every((s) => s.rows.length === 0)) continue;
    const first = sides.find((s) => s.rows.length > 0)!;
    const rows = first.rows;
    kept.set(jointKey([c.a, c.b]), {
      ...(f.diameter === null ? { diameter: rows[0]!.diameter } : {}),
      ...(f.depth === null ? { depth: snapToGrid(entryWoodDepth(first.b, rows[0]!)!, dowelDepthGrid(doc.units)) } : {}),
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
