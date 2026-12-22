import type { AngleCut, Board, Cut, CutFrom, Dimension, ProfileCut, RectTenon, Region, SloydDocument } from './types';
import type { V3 } from './angleCuts';
import { DIMENSION_ORDER } from './geometry';
import { facesOnShoulder, mayReach, onKeptFace, stockFace, worldTenonOf, type PartFace } from './mortiseFit';
import { addedRectTenonFaults, builtRectTenons, clearZone, isTail, rectTenonAt, rectTenonClearHits, rectTenonCorners, rectTenonFaults } from './rectTenons';
import { addedTenonFaults, endCutOf, featuresMeeting, tenonAt } from './roundTenons';
import { pocketCells, stockProbe, storedAsShape } from './cuts';
import { dovetailsOf } from './dovetailModel';
import { fingerJointZones } from './boxJoints';
import { miterSlotsOf } from './miterSlots';
import { miterKeysOf } from './miterKeys';
import { biscuitSlotsOf, faceSlotHull } from './biscuitSlots';
import { boxOf } from './miterSlotFaults';
import { growForTenon } from './tenonGrow';
import { containerRefusal, legRefusal } from './stretchers';
import { fromWorld, toWorld } from './snapPoints';
import { TOUCH } from './checkTolerances';
import { EPS } from './tolerance';
import { dot, sub } from './vec';
import { displayNames, worldParts } from './tree';
import { storageKey } from './treeEdit';
import {
  CUT_END_CORNER, CUT_END_TWO, cutEndCrosses, cutEndInTheWay, cutEndTooSteep, cutToFitClears, cutToFitContainers, cutToFitMirrored, cutToFitTooSteep, CUT_TO_FIT_CORNER, CUT_TO_FIT_TWO, rectTenonFaultWords, rectTenonKeyText,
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
type Target = PartFace & { at: number };
function targetOf(all: readonly Board[], part: Board, t: RectTenon): Target | { two: [Board, Board] } | null {
  const { w } = worldTenonOf(part, t, t.length);
  // Past the part's other end, or its shoulder there.
  const o = rectTenonAt(part, t.end === 'max' ? 'min' : 'max');
  const here = fromWorld(part, w.centre).length;
  const room = (t.end === 'max' ? here : part.length - here) - (o ? o.length : 0);
  const found: Target[] = [];
  for (const b of all) {
    if (b.id === part.id || !mayReach(b, w.centre, w.into)) continue;
    for (const face of DIMENSION_ORDER) for (const from of ['min', 'max'] as const) {
      const f = stockFace(b, face, from);
      const facing = dot(f.n, w.into);
      if (facing >= -EPS) continue;
      const at = dot(f.n, sub(f.p, w.centre)) / facing;
      if (at <= EPS - room) continue;
      const q = w.centre.map((c, i) => c + at * w.into[i]!) as V3;
      if (onKeptFace(b, { face, from }, q, w.into, part, t)) found.push({ b, entry: { face, from }, at });
    }
  }
  found.sort((p, q) => Math.abs(p.at) - Math.abs(q.at));
  const [first, second] = found;
  if (!first) return null;
  return second && Math.abs(second.at) - Math.abs(first.at) <= TOUCH ? { two: [first.b, second.b] } : first;
}

/** The target's face in the part's own frame, as the end's length coordinate `x = x0 + a·width + b·thickness` (exact: a plane, through
 *  three points each carried along the part's length onto the face). */
function faceAcross(part: Board, t: RectTenon, to: Target): { x0: number; a: number; b: number } {
  const f = stockFace(to.b, to.entry.face, to.entry.from);
  const { w } = worldTenonOf(part, t, t.length);
  const out = t.end === 'max' ? 1 : -1;
  const facing = dot(f.n, w.into);
  const x = (width: number, thickness: number) => (out * dot(f.n, sub(f.p, toWorld(part, { length: 0, width, thickness })))) / facing;
  const x0 = x(0, 0);
  return { x0, a: (x(part.width, 0) - x0) / part.width, b: (x(0, part.thickness) - x0) / part.thickness };
}

/** How many world copies of `part` there are, and whether it has Shape mates in other storage. */
function sharing(doc: SloydDocument, all: readonly Board[], part: Board): { copies: number; linked: boolean } {
  const key = storageKey(doc, part.id);
  return {
    copies: key === null ? 1 : all.filter((u) => storageKey(doc, u.id) === key).length,
    linked: part.shape !== undefined && all.some((u) => u.id !== part.id && u.shape === part.shape && (key === null || storageKey(doc, u.id) !== key)),
  };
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
  if (!part || !t || isTail(t) || facesOnShoulder(all, part, t).length > 0) return null;
  const target = targetOf(all, part, t);
  if (!target) return null;
  const names = displayNames(doc);
  const nameOf = (b: Board) => names.get(b.id) ?? b.name;
  if ('two' in target) return target.two[0].id === target.two[1].id ? CUT_TO_FIT_CORNER(nameOf(target.two[0])) : CUT_TO_FIT_TWO(nameOf(target.two[0]), nameOf(target.two[1]));
  const to = target.b;
  const refused = legRefusal(doc, [part, to], nameOf, cutToFitMirrored, cutToFitContainers(nameOf(part), nameOf(to)));
  if (refused) return refused;

  const { x0, a, b } = faceAcross(part, t, target);
  const out = t.end === 'max' ? 1 : -1;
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
  return { targetId: to.id, after, cut, amount, doc: grown, ...sharing(doc, all, part) };
}

// ---- An end with no tenon (fu 1209 (b)) ------------------------------------------------------------------------------------

/** The end as a tenon of no length over the whole section, for the geometry alone (`worldTenonOf`, `facesOnShoulder`, `targetOf`): its
 *  shoulder and its tip are both the end's own plane. Never stored, and never judged as a tenon. */
const bareEnd = (b: Board, end: CutFrom): RectTenon => ({
  id: 'cut-to-fit/end', end, length: 0, width: b.width, widthFrom: 'min', widthInset: 0, thickness: b.thickness, thicknessFrom: 'min', thicknessInset: 0,
});

/** Whether every mitered end of WORLD part `boardId` lies on another part's face: cut to fit there, whatever the floor says (the Lean
 *  section's stale-level note asks; a leg whose lean changed since has left its face, and still reads as stale). */
export function miteredEndsOnFaces(doc: SloydDocument, boardId: string): boolean {
  const all = worldParts(doc);
  const part = all.find((b) => b.id === boardId);
  return part !== undefined && (['min', 'max'] as const).every((end) => {
    const cut = endCutOf(part, end);
    return cut === null || (cut !== 'other' && facesOnShoulder(all, part, bareEnd(part, end)).length > 0);
  });
}

/** An end that already has a joint of its own: a tenon (a rect one has its own Cut to fit), a dovetail, fingers, slots or keys. */
function jointed(b: Board, end: CutFrom): boolean {
  const here = (z: { dim: Dimension; end: CutFrom }) => z.dim === 'length' && z.end === end;
  return rectTenonAt(b, end) !== undefined || tenonAt(b, end) !== undefined || dovetailsOf(b).some(here) || fingerJointZones(b).some(here)
    || miterSlotsOf(b).some((s) => s.end === end) || miterKeysOf(b).some((k) => k.end === end);
}

/** The other parts whose wood is just past the end's centre: what the end stands on, or in. */
function holders(all: readonly Board[], part: Board, c: V3, into: V3): Board[] {
  const q = c.map((v, i) => v + TOUCH * into[i]!) as V3;
  return all.filter((b) => {
    if (b.id === part.id || !mayReach(b, q)) return false;
    const at = fromWorld(b, q);
    return DIMENSION_ORDER.every((d) => at[d] >= 0 && at[d] <= b[d]) && stockProbe(b)(at);
  });
}

/**
 * What stands in `zone` at `end` that a new end there would spoil, as `CLEAR_NOUN` keys. What runs along the part and OUT through the end
 * is not in the way, longer or shorter: a groove or rabbet, a taper, a bevel, a long edge's chamfer, profile or band.
 */
function inTheWay(b: Board, end: CutFrom, zone: Region): string[] {
  const farMiter = endCutOf(b, end === 'min' ? 'max' : 'min');   // judged corner by corner, not by its box (`cutEndCrosses`)
  const cells = pocketCells(b);
  const runsOut = (c: Cut) => { const s = storedAsShape(b, c, cells); return s.across === 'length' && s[end === 'min' ? 'stopMin' : 'stopMax'] <= EPS; };
  const profileRunsOut = (p: ProfileCut) => 'start' in p.run && [p.run.start, p.run.end].every((e) => e.side.across === 'width')
    && [p.run.start, p.run.end].some((e) => 'through' in e && e.through === end);
  const rest: Board = {
    ...b, cuts: b.cuts.filter((c) => !runsOut(c)), profiles: b.profiles.filter((p) => !profileRunsOut(p)), bands: b.bands.filter((x) => x.side.across === 'length'),
    angleCuts: b.angleCuts.filter((c) => c !== farMiter && (c.face === 'length' || (c.kind === 'chamfer' && c.along === 'length'))),
  };
  const hits: string[] = featuresMeeting(rest, zone, end, endCutOf(b, end));
  const slot = biscuitSlotsOf(b).some((s) => { const r = boxOf(faceSlotHull(b, s).verts); return Math.min(r.length[1], zone.length[1]) - Math.max(r.length[0], zone.length[0]) > EPS; });
  return slot ? [...hits, 'slot'] : hits;
}

/**
 * Cut to fit's plan for the bare end `end` of WORLD part `boardId` (fu 1209 (b)): the end cut to lie on the face its centre line meets, a
 * miter, a compound miter or square, the part longer or shorter to reach it and its other end where it was. A refusal, or null when
 * nothing is offered: the end has a joint of its own (`jointed`) or more than one cut, it already lies on a face, on a mitered end or in
 * a housing, or its centre line meets no part. A leaning part is taken (a butt has no shoulders to be square). The store adds the
 * joint and slot gates and writes `doc`.
 */
export function cutEndToFitPlan(doc: SloydDocument, boardId: string, end: CutFrom, id: string): CutToFit | string | null {
  const all = worldParts(doc);
  const part = all.find((b) => b.id === boardId);
  if (!part || jointed(part, end)) return null;
  const old = endCutOf(part, end);
  if (old === 'other') return null;
  const t = bareEnd(part, end);
  if (facesOnShoulder(all, part, t).length > 0) return null;
  const target = targetOf(all, part, t);
  if (!target) return null;
  const { w } = worldTenonOf(part, t, 0);
  // In a mortise or a bore of the target's own: no wood just behind its face there, so the end is seated, not too long.
  if (!('two' in target) && target.at < -TOUCH) {
    const behind = w.centre.map((c, i) => c + (target.at + TOUCH) * w.into[i]!) as V3;
    if (!stockProbe(target.b)(fromWorld(target.b, behind))) return null;
  }
  const met = 'two' in target ? target.two : [target.b];
  if (holders(all, part, w.centre, w.into).some((b) => !met.some((x) => x.id === b.id))) return null;   // housed, or a miter joint: the mate's face behind the plane is cut away
  const names = displayNames(doc);
  const nameOf = (b: Board) => names.get(b.id) ?? b.name;
  if ('two' in target) return target.two[0].id === target.two[1].id ? CUT_END_CORNER(nameOf(target.two[0])) : CUT_END_TWO(nameOf(target.two[0]), nameOf(target.two[1]));
  const to = target.b;
  const refused = containerRefusal(doc, [part, to], nameOf, cutToFitMirrored, cutToFitContainers(nameOf(part), nameOf(to)));
  if (refused) return refused;

  const { x0, a, b } = faceAcross(part, t, target);
  // The file format's bound is on a compound cut's second slope; a plain miter may be as steep as the part is long.
  if (Math.abs(a) > EPS && Math.abs(b) > 1 + EPS) return cutEndTooSteep(nameOf(part), nameOf(to));
  const out = end === 'max' ? 1 : -1;
  /** An end plane's section corners: w0t0, w1t0, w1t1, w0t1. */
  const corners = (e: CutFrom) => rectTenonCorners(part, bareEnd(part, e)).slice(0, 4);
  const was = corners(end);
  const at = was.map(([, y, z]) => x0 + a * y + b * z);
  // Every line of the part must keep some length: two slanted ends can cross at one corner though the centre line is long. An end of
  // more than one cut (no plane of its own) counts as the stock's.
  const far = end === 'max' ? 'min' : 'max';
  const farAt = corners(far);
  if (at.some((x, i) => out * (x - (farAt[i]?.[0] ?? (far === 'min' ? 0 : part.length))) <= TOUCH)) return cutEndCrosses(nameOf(part), nameOf(to));

  // From the deeper of the old and new end planes to the end's own reach, a little further in so a square end that grows has a zone too.
  const ends = [...at, ...was.map((p) => p[0])];
  const zone: Region = {
    length: end === 'max' ? [Math.max(0, Math.min(...ends) - TOUCH), part.length] : [0, Math.min(part.length, Math.max(...ends) + TOUCH)],
    width: [0, part.width], thickness: [0, part.thickness],
  };
  const hit = inTheWay(part, end, zone)[0];
  if (hit !== undefined) return cutEndInTheWay(nameOf(part), end, hit);

  const reach = at.map((x) => out * x);
  const tip = Math.max(...reach);
  const amount = tidy(tip - (end === 'max' ? part.length : 0));
  const [d00, d10, d11, d01] = reach.map((r) => tip - r) as [number, number, number, number];
  const cut = miterOf(part, end, [d00, d10, d01, d11], old ? old.id : id);
  const grown = growForTenon(doc, boardId, end, amount, (g) => [...(g.rectTenons ?? [])], cut, true);
  if (typeof grown === 'string') return grown;
  const after = worldParts(grown).find((p) => p.id === boardId)!;
  // The other end's tenon, rect or round: this end can now reach into its shoulder.
  if (addedRectTenonFaults(part, after, far).length > 0 || addedTenonFaults(part, after, far).length > 0) return cutEndCrosses(nameOf(part), nameOf(to));
  return { targetId: to.id, after, cut, amount, doc: grown, ...sharing(doc, all, part) };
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
