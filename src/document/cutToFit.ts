import type { AngleCut, Board, RectTenon, SloydDocument } from './types';
import type { V3 } from './angleCuts';
import { DIMENSION_ORDER } from './geometry';
import { facesOnShoulder, mayReach, onKeptFace, stockFace, worldTenonOf, type PartFace } from './mortiseFit';
import { addedRectTenonFaults, builtRectTenons, clearZone, rectTenonAt, rectTenonClearHits, rectTenonFaults } from './rectTenons';
import { endCutOf } from './roundTenons';
import { growForTenon } from './tenonGrow';
import { legRefusal } from './stretchers';
import { fromWorld, toWorld } from './snapPoints';
import { TOUCH } from './checkTolerances';
import { EPS } from './tolerance';
import { dot, sub } from './vec';
import { displayNames, worldParts } from './tree';
import { storageKey } from './treeEdit';
import {
  cutToFitClears, cutToFitContainers, cutToFitMirrored, cutToFitTooSteep, CUT_TO_FIT_CORNER, CUT_TO_FIT_TWO, rectTenonFaultWords, rectTenonKeyText,
} from './rectTenonText';

/**
 * Cut to fit (fu 739, cut-to-fit spec): the ONE planner that cuts a hand-placed rect tenon's end so its shoulder lies on the face
 * of the part its centre line meets (a raked leg's). Pure; reads the WORLD (`worldParts`: the lean composed, hidden parts counted,
 * inv 43). Its sentences are `rectTenonText.ts`'. Nothing new is stored: the end's ordinary miter and the part's length.
 */

/** What Cut to fit will do: the part whose face it meets, the part as it will be (world), its end's miter (null: square), how much
 *  longer it gets (negative: shorter), how many world copies of it there are, whether it has Shape mates, and the document. */
export interface CutToFit { targetId: string; after: Board; cut: AngleCut | null; amount: number; copies: number; linked: boolean; doc: SloydDocument }

/** Planned numbers as stored, float noise off them (well inside `facesOnShoulder`'s 1e-9): two rails that are one piece must match
 *  EXACTLY in the cut list (inv 18). */
const tidy = (v: number) => { const r = Math.round(v * 1e11) / 1e11; return Math.abs(r) <= EPS ? 0 : r; };

/** The nearest face to the tenon's shoulder along its centre line (C1), its distance `at` (outward positive); 'two' for a tie. */
function targetOf(all: readonly Board[], part: Board, t: RectTenon): (PartFace & { at: number }) | { two: [Board, Board] } | null {
  const { w } = worldTenonOf(part, t, t.length);
  // Past the part's other end, or its shoulder there.
  const o = rectTenonAt(part, t.end === 'max' ? 'min' : 'max');
  const here = fromWorld(part, w.centre).length;
  const room = (t.end === 'max' ? here : part.length - here) - (o ? o.length : 0);
  const found: (PartFace & { at: number })[] = [];
  for (const b of all) {
    if (b.id === part.id || !mayReach(b, w.centre, w.into)) continue;
    for (const face of DIMENSION_ORDER) for (const from of ['min', 'max'] as const) {
      const f = stockFace(b, face, from);
      const facing = dot(f.n, w.into);
      if (facing >= -EPS) continue;
      const at = dot(f.n, sub(f.p, w.centre)) / facing;
      if (at <= EPS - room) continue;
      const q = w.centre.map((c, i) => c + at * w.into[i]!) as V3;
      if (onKeptFace(b, { face, from }, q, w.into)) found.push({ b, entry: { face, from }, at });
    }
  }
  found.sort((p, q) => Math.abs(p.at) - Math.abs(q.at));
  const [first, second] = found;
  if (!first) return null;
  return second && Math.abs(second.at) - Math.abs(first.at) <= TOUCH ? { two: [first.b, second.b] } : first;
}

/**
 * Cut to fit's plan for rect tenon `tenonId` of WORLD part `boardId`, a refusal, or null when nothing is offered: the tenon builds
 * nothing (its own fault is noted), its shoulder already lies on a face, or its centre line meets no part. `id` is the new miter's
 * when the end has none to take over. The store adds the slot gate and writes `doc`. Null too for a stale id.
 */
export function cutToFitPlan(doc: SloydDocument, boardId: string, tenonId: string, id: string): CutToFit | string | null {
  const all = worldParts(doc);
  const part = all.find((b) => b.id === boardId);
  const t = part && builtRectTenons(part).find((x) => x.id === tenonId);
  if (!part || !t || facesOnShoulder(all, part, t).length > 0) return null;
  const target = targetOf(all, part, t);
  if (!target) return null;
  const names = displayNames(doc);
  const nameOf = (b: Board) => names.get(b.id) ?? b.name;
  if ('two' in target) return target.two[0].id === target.two[1].id ? CUT_TO_FIT_CORNER(nameOf(target.two[0])) : CUT_TO_FIT_TWO(nameOf(target.two[0]), nameOf(target.two[1]));
  const to = target.b;
  const refused = legRefusal(doc, [part, to], nameOf, cutToFitMirrored, cutToFitContainers(nameOf(part), nameOf(to)));
  if (refused) return refused;

  // The face's plane in the part's own frame, as the shoulder's length coordinate `x = x0 + a·width + b·thickness` (exact: a plane,
  // through three points each carried along the part's length onto the face).
  const f = stockFace(to, target.entry.face, target.entry.from);
  const { w } = worldTenonOf(part, t, t.length);
  const out = t.end === 'max' ? 1 : -1;
  const facing = dot(f.n, w.into);
  const shoulderX = (width: number, thickness: number) => {
    const q = toWorld(part, { length: 0, width, thickness });
    return (out * dot(f.n, sub(f.p, q))) / facing;
  };
  const x0 = shoulderX(0, 0);
  const a = (shoulderX(part.width, 0) - x0) / part.width;
  const b = (shoulderX(0, part.thickness) - x0) / part.thickness;
  if (Math.abs(a) > 1 + EPS || Math.abs(b) > 1 + EPS) return cutToFitTooSteep(nameOf(part), nameOf(to));

  // The tip is the shoulder moved out by the tenon's length (C2); how far each section corner reaches out past the origin end.
  const reach = (width: number, thickness: number) => out * (x0 + a * width + b * thickness) + t.length;
  const corners = [reach(0, 0), reach(part.width, 0), reach(0, part.thickness), reach(part.width, part.thickness)];
  const far = Math.max(...corners);
  const amount = tidy(far - (t.end === 'max' ? part.length : 0));

  // Back into the part (C6): nothing may stand between the new shoulder and the old end, judged on the part as it is.
  const deepest = Math.min(...corners) - t.length;
  const zone = clearZone(part, t).length;
  const back = (t.end === 'max' ? zone[0] : 0 - zone[1]) - deepest;
  if (back > EPS) {
    const hit = rectTenonClearHits(part, { ...t, length: t.length + back })[0];
    if (hit !== undefined) return cutToFitClears(nameOf(part), nameOf(to), hit);
  }

  const old = endCutOf(part, t.end);
  const cut = miterOf(part, t.end, corners.map((r) => far - r) as [number, number, number, number], old && old !== 'other' ? old.id : id);
  const grown = growForTenon(doc, boardId, t.end, amount, (g) => [...(g.rectTenons ?? [])], cut);
  if (typeof grown === 'string') return grown;
  const world = worldParts(grown);
  const after = world.find((p) => p.id === boardId)!;
  const now = rectTenonAt(after, t.end)!;
  if (rectTenonFaults(after, now).length > 0) return rectTenonFaultWords(after, now)[0]!;
  // The other end's tenon too: two short slanted ends can fault it alone (its `clear` zone is a box, and this miter reaches into it).
  const added = addedRectTenonFaults(part, after, t.end === 'max' ? 'min' : 'max')[0];
  if (added) return rectTenonKeyText(added);
  const key = storageKey(doc, part.id);
  return {
    targetId: to.id, after, cut, amount, doc: grown,
    copies: key === null ? 1 : all.filter((u) => storageKey(doc, u.id) === key).length,
    linked: part.shape !== undefined && all.some((u) => u.id !== part.id && u.shape === part.shape && (key === null || storageKey(doc, u.id) !== key)),
  };
}

/** The end's miter from its depths at the section corners [w0t0, w1t0, w0t1, w1t1] (0 at the long point), or null for a square end (C3):
 *  a slope on one dimension is that dimension's plain miter, on both Add apron's compound one (anchored at the thickness's centre). */
function miterOf(b: Board, end: RectTenon['end'], d: readonly [number, number, number, number], id: string): AngleCut | null {
  const slopeW = d[1] - d[0];
  const slopeT = d[2] - d[0];
  const overW = Math.abs(slopeW) > EPS;
  const overT = Math.abs(slopeT) > EPS;
  if (!overW && !overT) return null;
  const base = { id, kind: 'miter', face: 'length', from: end, alongFrom: 'min' } as const;
  if (!overW) return { ...base, along: 'thickness', points: [[0, tidy(d[0])], [b.thickness, tidy(d[2])]] };
  if (!overT) return { ...base, along: 'width', points: [[0, tidy(d[0])], [b.width, tidy(d[1])]] };
  return {
    ...base, along: 'width', points: [[0, tidy((d[0] + d[2]) / 2)], [b.width, tidy((d[1] + d[3]) / 2)]],
    across: { rise: tidy(Math.abs(slopeT) / b.thickness), from: slopeT > 0 ? 'min' : 'max' },
  };
}
