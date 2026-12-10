import type { Board, MiterKey, MiterSlot, SloydDocument } from './types';
import { flatDocument } from './tree';
import { assertCovers, jointKey, sharedOutsideSelection, stripPerGroup } from './biscuits';
import { isThroughSlot, miterSlotsOf, slotFace, slotMiter, withMiterSlots } from './miterSlots';
import { miterKeysOf, withMiterKeys } from './miterKeys';
import { isBiscuitSlot } from './biscuitModel';
import { miterLongSide } from './angleCuts';
import { findCorners, splinePlan, type FoundCorner, type Side, type SplineFields, type SplineKept, type SplinePlan } from './splines';
import { keyCorners, keyPlan, type KeyFields, type KeyKept, type KeyPlan } from './keyedMiters';
import { SPLINE_AGAIN_NOTHING, splineAgainLinked } from './splineText';
import { KEY_AGAIN_NOTHING, keyAgainLinked } from './keyText';
import { EPS } from './tolerance';

/*
 * SPLINE AGAIN and KEY AGAIN (fu 771, 806; spec `2026-12-10-sloyd-cam-support-again-actions-design.md` §4): re-plan the selection's
 * ALREADY-splined (or keyed) corners, replacing their slots (kerfs), over the SAME planners: the finder, the corners whose ends hold
 * the kind, a trial document without their old slots (the ONE writers, `withMiterSlots` / `withMiterKeys`, per STORAGE GROUP through
 * `stripPerGroup`), then the planner on the trial RESTRICTED to them (`SplineScope` / `KeyScope`, `PlanScope`'s pattern). On Auto a
 * corner KEEPS its old values (`SplineKept` / `KeyKept`): kerf, depth and material (on both halves or neither, inv 68), and for a
 * spline its through flag (always: a through slot never pairs with a stopped one, C3), its count and its place across. The plan's
 * `parts` are full boards relative to the ORIGINAL document (every part the trial strips is a planned part, `assertCovers`), so
 * `applySplines` / `applyKeys` write the removal and the plan in ONE document (one `edit()`). Old slots may be FAULTED after a
 * resize: stripping them is the point. Its own module (as `looseAgain.ts`): `biscuits.ts` imports `splines.ts`. Pure; every
 * sentence is `splineText.ts`' or `keyText.ts`'.
 */

/** Spline again's fields: Spline the miters' with Count Auto (null): each corner keeps its old count. */
export type SplineAgainFields = Omit<SplineFields, 'count'> & { count: number | null };

/** The slot's near face from its part's INSIDE face (fu 772's Across) on a CASE corner, or null (Auto: centred) when the corner is a
 *  frame corner or the slot sits centred across the shared face of its side `w` (to 1e-9, at its own kerf). */
function keptAcross(c: FoundCorner, w: Side, x: MiterSlot): number | null {
  if (slotMiter(c.sides[0].b, c.sides[0].end)!.along !== 'thickness') return null;
  const V = slotFace(w.b, w.end)!.V;
  const y = x.insetFrom === 'min' ? x.inset : V - x.inset - x.short;
  if (Math.abs(y - (w.q[0] + w.q[1] - x.short) / 2) <= EPS) return null;
  return miterLongSide(slotMiter(w.b, w.end)!, w.b) === 'max' ? y : V - y - x.short;
}

/**
 * Spline the miters AGAIN (fu 771) among world parts `ids`: the plan, or the first refusal sentence (every refusal before any
 * mutation). The corners (`findCorners`: a finder refusal refuses as Spline the miters does); the SPLINED ones, where either side's
 * end holds a spline slot (a miter slot that is not a biscuit slot), else `SPLINE_AGAIN_NOTHING`; the shared-storage refusal (C9,
 * `sharedOutsideSelection`, over every part of every splined corner); the trial without those ends' spline slots; `splinePlan` on
 * it restricted to them, each corner keeping, from its old slots on the first side that holds any: its kind (through or stopped,
 * always), and where the field is Auto its count, kerf, depth, material and place across (`keptAcross`). The stops follow the
 * fields (Auto re-derived). Any planner refusal refuses the WHOLE action.
 */
export function splineAgainPlan(doc: SloydDocument, ids: readonly string[], f: SplineAgainFields): SplinePlan | string {
  const all = findCorners(flatDocument(doc), ids);
  if (typeof all === 'string') return all;
  const kept = new Map<string, SplineKept>();
  const drop = new Map<string, Set<string>>();
  const written: string[] = [];
  for (const c of all) {
    const old = c.sides.flatMap((s) => miterSlotsOf(s.b).filter((x) => x.end === s.end && !isBiscuitSlot(x)).map((x) => ({ s, x })));
    if (old.length === 0) continue;
    const w = c.sides.find((s) => old.some((o) => o.s === s))!;
    const mine = old.filter((o) => o.s === w).map((o) => o.x);
    const x0 = mine[0]!;
    const through = isThroughSlot(x0);
    kept.set(jointKey(c.sides.map((s) => s.b.id)), {
      through,
      ...(f.count === null ? { count: through ? 1 : mine.length } : {}),
      ...(f.kerf === null ? { kerf: x0.short } : {}),
      ...(f.depth === null ? { depth: x0.depth } : {}),
      ...(f.material === null ? { material: x0.material ?? null } : {}),
      ...(f.across == null ? { across: keptAcross(c, w, x0) } : {}),
    });
    for (const { s, x } of old) drop.set(s.b.id, (drop.get(s.b.id) ?? new Set()).add(x.id));
    written.push(...c.sides.map((s) => s.b.id));
  }
  if (kept.size === 0) return SPLINE_AGAIN_NOTHING;
  // C9 covers every splined corner's parts, a superset of those finally written, so every refusal stays before planning.
  const shared = sharedOutsideSelection(doc, [...new Set(written)], ids);
  if (shared) return splineAgainLinked(shared.part, shared.other);
  const { trial, parts: stripped } = stripPerGroup(doc, drop, (b: Board, off) => withMiterSlots(b, miterSlotsOf(b).filter((x) => !off.has(x.id))));
  const plan = splinePlan(trial, ids, { ...f, count: f.count ?? 1 }, {
    only: (s) => kept.has(jointKey(s)),
    kept: (s) => kept.get(jointKey(s)) ?? null,
  });
  if (typeof plan === 'string') return plan;
  assertCovers(stripped, plan.parts, 'splineAgainPlan');
  return plan;
}

/**
 * Key the miters AGAIN (fu 806) among world parts `ids`: as `splineAgainPlan` over `keyCorners` and the kerfs (`miterKeysOf`):
 * the KEYED corners, else `KEY_AGAIN_NOTHING`; C9 (`keyAgainLinked`); the trial without those ends' kerfs; `keyPlan` restricted to
 * them, each corner keeping, where the field is Auto, its old kerfs' kerf, depth and material (from the first side that holds
 * any). The count follows the field (Auto re-derived from the edge run). Any planner refusal refuses the WHOLE action.
 */
export function keyAgainPlan(doc: SloydDocument, ids: readonly string[], f: KeyFields): KeyPlan | string {
  const flat = flatDocument(doc);
  const all = keyCorners(flat, ids);
  if (typeof all === 'string') return all;
  const byId = new Map(flat.boards.map((b) => [b.id, b]));
  const kept = new Map<string, KeyKept>();
  const drop = new Map<string, Set<string>>();
  const written: string[] = [];
  for (const c of all) {
    const sides = [{ id: c.a, end: c.endA }, { id: c.b, end: c.endB }];
    const old = sides.flatMap((s) => miterKeysOf(byId.get(s.id)!).filter((x) => x.end === s.end).map((x) => ({ id: s.id, x })));
    if (old.length === 0) continue;
    const x0: MiterKey = old[0]!.x;
    kept.set(jointKey([c.a, c.b]), {
      ...(f.kerf === null ? { kerf: x0.kerf } : {}),
      ...(f.depth === null ? { depth: x0.depth } : {}),
      ...(f.material === null ? { material: x0.material ?? null } : {}),
    });
    for (const { id, x } of old) drop.set(id, (drop.get(id) ?? new Set()).add(x.id));
    written.push(c.a, c.b);
  }
  if (kept.size === 0) return KEY_AGAIN_NOTHING;
  const shared = sharedOutsideSelection(doc, [...new Set(written)], ids);
  if (shared) return keyAgainLinked(shared.part, shared.other);
  const { trial, parts: stripped } = stripPerGroup(doc, drop, (b: Board, off) => withMiterKeys(b, miterKeysOf(b).filter((x) => !off.has(x.id))));
  const plan = keyPlan(trial, ids, f, {
    only: (s) => kept.has(jointKey(s)),
    kept: (s) => kept.get(jointKey(s)) ?? null,
  });
  if (typeof plan === 'string') return plan;
  assertCovers(stripped, plan.parts, 'keyAgainPlan');
  return plan;
}
