import type { Board, Mortise, SloydDocument } from './types';
import { flatDocument } from './tree';
import { assertCovers, buttJoints, jointKey, sharedOutsideSelection, stripPerGroup, type ButtJoint } from './biscuits';
import { withMortises, mortisesOf } from './mortises';
import { claimedMortises, looseOldMortises } from './looseTenons';
import { looseTenonPlan, type LooseFields, type LoosePlan } from './looseTenonPlan';
import { leans } from './lean';
import { buttLeaning } from './biscuitText';
import { LOOSE_AGAIN_KEPT, LOOSE_AGAIN_NOTHING, looseAgainLinked, looseAgainShared, looseLeaning } from './looseTenonText';

/*
 * LOOSE TENON THE JOINTS AGAIN, and REMOVE LOOSE TENONS (fu 901, loose tenon again spec `2026-12-01-sloyd-loose-tenon-again-design.md`).
 * Its own module (as `looseTenonPlan.ts`), so `looseTenons.ts` stays a leaf. Pure and numbers-only: every sentence is
 * `looseTenonText.ts`'. Nothing new is stored: both actions write mortise lists through `withMortises`, per storage group.
 */

/** The finder over `ids` (`buttJoints`), its one refusal (a lean) re-said in loose-tenon words, as `looseTenonPlan` does. */
function finder(doc: SloydDocument, ids: readonly string[]): ButtJoint[] | string {
  const flat = flatDocument(doc);
  const found = buttJoints(flat, ids);
  if (typeof found !== 'string') return found;
  const lean = flat.boards.find((b) => ids.includes(b.id) && leans(b) && buttLeaning(b.name) === found);
  if (!lean) throw new Error(`looseAgain: buttJoints refused for a reason other than a lean: ${found}`);
  return looseLeaning(lean.name);
}

/** The shared-storage refusal (spec §4 step 2, C9) over the parts written, or null. */
function linkedOutside(doc: SloydDocument, written: Iterable<string>, ids: readonly string[]): string | null {
  const x = sharedOutsideSelection(doc, [...new Set(written)], ids);
  return x ? looseAgainLinked(x.part, x.other) : null;
}

/** `stripPerGroup` for mortise lists. */
const withoutMortises = (doc: SloydDocument, drop: ReadonlyMap<string, ReadonlySet<string>>) =>
  stripPerGroup(doc, drop, (b: Board, off) => withMortises(b, mortisesOf(b).filter((m) => !off.has(m.id))));

/**
 * Loose tenon the joints AGAIN (spec §4) among world parts `ids`: the plan (applied with `applyLooseTenons`), or a whole-action
 * refusal sentence, every one before any planning. The joints (`buttJoints`; a lean refuses); the LOOSE-TENONED ones, by contact
 * (`looseOldMortises`), else `LOOSE_AGAIN_NOTHING`; one old mortise in two joints refuses (`looseAgainShared`, C8, as biscuits' M8);
 * the shared-storage refusal over every loose-tenoned joint's parts (C9); then the FIXED POINT (C3, `buttAgainPlan`'s): plan on the
 * trial without the old mortises of joint set J, restricted to J, Thickness Auto KEPT (the old `min(long, short)`, the largest when
 * mixed, C1); a skipped set K leaves J and keeps its old mortises; repeat until nothing more is skipped. Each kept joint is named, its
 * reason carrying `LOOSE_AGAIN_KEPT`, in the finder's order. Width, Count and Depth Auto re-derive (C2).
 */
export function looseAgainPlan(doc: SloydDocument, ids: readonly string[], f: LooseFields): LoosePlan | string {
  const all = finder(doc, ids);
  if (typeof all === 'string') return all;
  const claimed = claimedMortises(flatDocument(doc));
  type Job = { k: number; key: string; old: { id: string; mortises: Mortise[] }[]; thickness: number };
  const jobs: Job[] = [];
  all.forEach((j, k) => {
    const sides = looseOldMortises(j, claimed);
    const ms = sides.flat();
    if (ms.length === 0) return;
    jobs.push({ k, key: jointKey([j.a, j.b]), old: j.sides.map((s, w) => ({ id: s.b.id, mortises: sides[w]! })), thickness: Math.max(...ms.map((m) => Math.min(m.long, m.short))) });
  });
  if (jobs.length === 0) return LOOSE_AGAIN_NOTHING;
  const owner = new Map<string, Job>();
  for (const j of jobs) for (const o of j.old) for (const m of o.mortises) {
    const key = `${o.id}\u0000${m.id}`;
    const first = owner.get(key);
    if (first && first !== j) {
      const other = (job: Job) => all[job.k]!.sides.find((s) => s.b.id !== o.id)!.b.name;
      const holder = all[j.k]!.sides.find((s) => s.b.id === o.id)!.b.name;
      return looseAgainShared(holder, other(first), other(j));
    }
    owner.set(key, j);
  }
  const linked = linkedOutside(doc, jobs.flatMap((j) => j.old.filter((o) => o.mortises.length > 0).map((o) => o.id)), ids);
  if (linked) return linked;

  const J = new Map(jobs.map((j) => [j.key, j]));
  const kept: (LoosePlan['skipped'][number] & { k: number; ids: [string, string] })[] = [];
  const named = () => {
    const ks = [...kept].sort((x, y) => x.k - y.k);
    return { skipped: ks.map(({ a, b, reason }) => ({ a, b, reason })), skippedIds: ks.map((x) => x.ids) };
  };
  for (;;) {
    if (J.size === 0) return { parts: new Map(), joints: 0, ...named() };
    const drop = new Map<string, Set<string>>();
    for (const j of J.values()) for (const o of j.old) for (const m of o.mortises) drop.set(o.id, (drop.get(o.id) ?? new Set()).add(m.id));
    const { trial, parts: stripped } = withoutMortises(doc, drop);
    const plan = looseTenonPlan(trial, ids, f, {
      only: (j) => J.has(jointKey([j.a, j.b])),
      thicknessFor: (j) => J.get(jointKey([j.a, j.b]))?.thickness ?? null,
    });
    if (typeof plan === 'string') return plan;
    if (plan.skipped.length === 0) {
      assertCovers(stripped, plan.parts, 'looseAgainPlan');
      return { ...plan, ...named() };
    }
    for (const [i, s] of plan.skipped.entries()) {
      const job = J.get(jointKey(plan.skippedIds[i]!));
      if (!job) throw new Error(`looseAgainPlan: skipped ${s.a} – ${s.b} is not a joint being loose-tenoned again`);
      J.delete(job.key);
      kept.push({ ...s, reason: s.reason + LOOSE_AGAIN_KEPT, k: job.k, ids: plan.skippedIds[i]! });
    }
  }
}
