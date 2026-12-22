import type { Board, MiterKey, MiterSlot, SloydDocument } from './types';
import { flatDocument } from './tree';
import { assertCovers, jointKey, sharedOutsideSelection, stripPerGroup, type RemovePlan } from './biscuits';
import { isThroughSlot, miterSlotsOf, slotFace, slotMiter, withMiterSlots } from './miterSlots';
import { miterKeysOf, withMiterKeys } from './miterKeys';
import { isBiscuitSlot } from './biscuitModel';
import { miterLongSide } from './angleCuts';
import { findCorners, splineJoints, splinePlan, type FoundCorner, type Side, type SplineFields, type SplineKept, type SplinePlan } from './splines';
import { keyCorners, keyJoints, keyPlan, type KeyFields, type KeyKept, type KeyPlan } from './keyedMiters';
import { acrossPlace, rowsKept } from './biscuitRows';
import { SPLINE_AGAIN_NOTHING, SPLINE_REMOVE_NOTHING, splineAgainLinked } from './splineText';
import { KEY_AGAIN_NOTHING, KEY_REMOVE_NOTHING, keyAgainLinked } from './keyText';
import { EPS } from './tolerance';

/*
 * SPLINE AGAIN and KEY AGAIN (fu 771, 806; spec `2026-12-10-sloyd-cam-support-again-actions-design.md` §4): re-plan the selection's
 * ALREADY-splined (or keyed) corners, replacing their slots (kerfs), over the SAME planners: the finder, the corners whose ends hold
 * the kind, a trial document without their old slots (the ONE writers, `withMiterSlots` / `withMiterKeys`, per STORAGE GROUP through
 * `stripPerGroup`), then the planner on the trial RESTRICTED to them (`SplineScope` / `KeyScope`, `PlanScope`'s pattern). On Auto a
 * corner KEEPS its old values (`SplineKept` / `KeyKept`): kerf, depth and material (on both halves or neither, inv 68), and for a
 * spline its through flag (only on As now, `through: null`: a through slot never pairs with a stopped one, C3), its count and its place across. The plan's
 * `parts` are full boards relative to the ORIGINAL document (every part the trial strips is a planned part, `assertCovers`), so
 * `applySplines` / `applyKeys` write the removal and the plan in ONE document (one `edit()`). Old slots may be FAULTED after a
 * resize: stripping them is the point. Its own module (as `looseAgain.ts`): `biscuits.ts` imports `splines.ts`. Pure; every
 * sentence is `splineText.ts`' or `keyText.ts`'.
 */

/** Again's `As now` for the Material field (fu 792): keep each corner's own material. Distinct from `null` (Same as the part) and from any id. */
export const KEEP: unique symbol = Symbol('keep');

/** Spline again's fields: Spline the miters' with Count Auto (null): each corner keeps its old count. `through` null is `As now` (each
 *  corner keeps its kind); a boolean converts every corner to it (fu 793). `material` `KEEP` is `As now`; null removes it, an id sets it (fu 792). */
export type SplineAgainFields = Omit<SplineFields, 'count' | 'through' | 'material'> & { count: number | null; through: boolean | null; material: string | null | typeof KEEP };
/** Key again's fields (fu 792): Key the miters' with `material` `KEEP` as `As now`. */
export type KeyAgainFields = Omit<KeyFields, 'material'> & { material: string | null | typeof KEEP };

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
    const was = isThroughSlot(x0);
    // `converts` is an equivalent (dead) term: the planner ignores count for a through slot, so `converts || was` equals `was` in effect.
    const converts = f.through !== null && f.through !== was;
    // Its rows (fu 798), by the slots' places across the face; the count is then per row.
    const V = slotFace(w.b, w.end)!.V;
    const rows = rowsKept(mine.map((x) => acrossPlace(x.inset, x.insetFrom, x.short, V)));
    kept.set(jointKey(c.sides.map((s) => s.b.id)), {
      ...(f.rows == null ? { rows } : {}),
      ...(f.through === null ? { through: was } : {}),
      ...(f.count === null ? { count: converts || was ? 1 : Math.ceil(mine.length / rows) } : {}),
      ...(f.kerf === null ? { kerf: x0.short } : {}),
      // A case corner's depth is what its slots' places leave: with a new number of rows it is derived again (fu 798).
      ...(f.depth === null && !(f.rows != null && f.rows !== rows && slotMiter(w.b, w.end)!.along === 'thickness') ? { depth: x0.depth } : {}),
      ...(f.material === KEEP ? { material: x0.material ?? null } : {}),
      ...(f.across == null ? { across: rows === 2 || f.rows === 2 ? null : keptAcross(c, w, x0) } : {}),
    });
    for (const { s, x } of old) drop.set(s.b.id, (drop.get(s.b.id) ?? new Set()).add(x.id));
    written.push(...c.sides.map((s) => s.b.id));
  }
  if (kept.size === 0) return SPLINE_AGAIN_NOTHING;
  // C9 covers every splined corner's parts, a superset of those finally written, so every refusal stays before planning.
  const shared = sharedOutsideSelection(doc, [...new Set(written)], ids);
  if (shared) return splineAgainLinked(shared.part, shared.other);
  const { trial, parts: stripped } = stripPerGroup(doc, drop, (b: Board, off) => withMiterSlots(b, miterSlotsOf(b).filter((x) => !off.has(x.id))));
  const plan = splinePlan(trial, ids, { ...f, rows: f.rows ?? 1, count: f.count ?? 1, through: f.through ?? false, material: f.material === KEEP ? null : f.material }, {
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
export function keyAgainPlan(doc: SloydDocument, ids: readonly string[], f: KeyAgainFields): KeyPlan | string {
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
      ...(f.material === KEEP ? { material: x0.material ?? null } : {}),
    });
    for (const { id, x } of old) drop.set(id, (drop.get(id) ?? new Set()).add(x.id));
    written.push(c.a, c.b);
  }
  if (kept.size === 0) return KEY_AGAIN_NOTHING;
  const shared = sharedOutsideSelection(doc, [...new Set(written)], ids);
  if (shared) return keyAgainLinked(shared.part, shared.other);
  const { trial, parts: stripped } = stripPerGroup(doc, drop, (b: Board, off) => withMiterKeys(b, miterKeysOf(b).filter((x) => !off.has(x.id))));
  const plan = keyPlan(trial, ids, { ...f, material: f.material === KEEP ? null : f.material }, {
    only: (s) => kept.has(jointKey(s)),
    kept: (s) => kept.get(jointKey(s)) ?? null,
  });
  if (typeof plan === 'string') return plan;
  assertCovers(stripped, plan.parts, 'keyAgainPlan');
  return plan;
}

/*
 * ---- REMOVE SPLINES, REMOVE KEYS (R3, fu 771 + 806; `removeBiscuitsPlan`'s pattern): the selection's spline slots (kerfs) and each
 *      one's recognised partner, with NO finder (a leaning part, a compound miter or an end in two corners would refuse it, and those
 *      slots would be removable only one at a time). ---- */

type Kind = 'spline' | 'key';

/**
 * The slots (kerfs) Remove takes among world parts `ids`, as world part id → ids, or the first refusal sentence: the ONE walk under
 * `removeMiterPlan` and `removableMiterCount`. Every SPLINE slot (a miter slot that is not a biscuit slot) or every kerf on a
 * selected part; each one's partner from the ONE recogniser (`splineJoints` / `keyJoints`) wherever it is (a recognised joint is
 * taken whole); a biscuit slot, a face slot or a bore is never named. Nothing found: `SPLINE_REMOVE_NOTHING` / `KEY_REMOVE_NOTHING`.
 * The shared-storage refusal (C9) runs over every part written, partners included. Nothing is written here.
 */
function removeDrop(doc: SloydDocument, ids: readonly string[], kind: Kind): Map<string, Set<string>> | string {
  const flat = flatDocument(doc);
  const picked = new Set(ids);
  const own = (b: Board): readonly { id: string }[] => (kind === 'spline' ? miterSlotsOf(b).filter((x) => !isBiscuitSlot(x)) : miterKeysOf(b));
  const drop = new Map<string, Set<string>>();
  const take = (part: string, id: string) => drop.set(part, (drop.get(part) ?? new Set()).add(id));
  for (const b of flat.boards) if (picked.has(b.id)) for (const x of own(b)) take(b.id, x.id);
  if (drop.size === 0) return kind === 'spline' ? SPLINE_REMOVE_NOTHING : KEY_REMOVE_NOTHING;
  const pairs = kind === 'spline'
    ? splineJoints(flat).flatMap((j) => j.pairs.map((p) => ({ a: j.a, b: j.b, sa: p.sa, sb: p.sb })))
    : keyJoints(flat).flatMap((j) => j.pairs.map((p) => ({ a: j.a, b: j.b, sa: p.ka, sb: p.kb })));
  for (const p of pairs) {
    const [a, b] = [flat.boards[p.a]!.id, flat.boards[p.b]!.id];
    if (drop.get(a)?.has(p.sa)) take(b, p.sb);
    if (drop.get(b)?.has(p.sb)) take(a, p.sa);
  }
  const shared = sharedOutsideSelection(doc, [...drop.keys()], ids);
  return shared ? (kind === 'spline' ? splineAgainLinked : keyAgainLinked)(shared.part, shared.other) : drop;
}
const dropCount = (drop: ReadonlyMap<string, ReadonlySet<string>>) => [...drop.values()].reduce((n, x) => n + x.size, 0);

/**
 * Remove splines (`kind` 'spline') or Remove keys ('key') among world parts `ids`: the plan, or the first refusal sentence (before
 * any mutation). The slots and refusals are `removeDrop`'s; the lists are written through the kind's ONE writer (`withMiterSlots` /
 * `withMiterKeys`) per storage group (`stripPerGroup`: a Shape's users and every placement of a stored part stay in agreement), so
 * `writePlanned` writes them in ONE document (one `edit()`). `slots` counts both sides of every joint.
 */
function removeMiterPlan(doc: SloydDocument, ids: readonly string[], kind: Kind): RemovePlan | string {
  const drop = removeDrop(doc, ids, kind);
  if (typeof drop === 'string') return drop;
  const { parts } = stripPerGroup(doc, drop, (b: Board, off) => (kind === 'spline'
    ? withMiterSlots(b, miterSlotsOf(b).filter((x) => !off.has(x.id)))
    : withMiterKeys(b, miterKeysOf(b).filter((x) => !off.has(x.id)))));
  return { parts, slots: dropCount(drop) };
}

/** How many slots (kerfs) Remove would take among world parts `ids`, or null where `removeMiterPlan` refuses: the panels' number
 *  beside the buttons. The SAME walk (`removeDrop`), with nothing written, so it equals `removeMiterPlan(...).slots`. */
function removableMiterCount(doc: SloydDocument, ids: readonly string[], kind: Kind): number | null {
  const drop = removeDrop(doc, ids, kind);
  return typeof drop === 'string' ? null : dropCount(drop);
}

/** Remove splines (R3, fu 771): `removeMiterPlan` of spline slots. */
export const removeSplinesPlan = (doc: SloydDocument, ids: readonly string[]) => removeMiterPlan(doc, ids, 'spline');
/** Remove keys (R3, fu 806): `removeMiterPlan` of kerfs. */
export const removeKeysPlan = (doc: SloydDocument, ids: readonly string[]) => removeMiterPlan(doc, ids, 'key');
/** The Spline panel's number beside its buttons: `removableMiterCount` of spline slots. */
export const removableSplineCount = (doc: SloydDocument, ids: readonly string[]) => removableMiterCount(doc, ids, 'spline');
/** The Key panel's number beside its buttons: `removableMiterCount` of kerfs. */
export const removableKeyCount = (doc: SloydDocument, ids: readonly string[]) => removableMiterCount(doc, ids, 'key');
