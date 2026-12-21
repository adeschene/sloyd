import { offAxisWords } from './offAxisText';
import type { Board, DominoSize, Mortise, SloydDocument } from './types';
import { flatDocument, worldParts } from './tree';
import { assertCovers, buttJoints, jointKey, sharedOutsideSelection, storageGroupOf, stripPerGroup, type ButtJoint } from './biscuits';
import { mortiseAcrossPlace, withMortises, mortisesOf } from './mortises';
import { rowsKept } from './biscuitRows';
import { claimedMortises, looseOldMortises, looseTenonJoints } from './looseTenons';
import { applyLooseTenons, faceOffset, looseTenonPlan, type LooseFields, type LoosePlan } from './looseTenonPlan';
import { mortiseJoints } from './mortiseJoints';
import { leans } from './lean';
import { buttLeaning } from './biscuitText';
import { LOOSE_AGAIN_KEPT, LOOSE_AGAIN_NOTHING, LOOSE_REMOVE_NOTHING, looseAgainLinked, looseAgainShared, looseAgainSharesJoint, looseAgainSharesKept, looseAgainSharesTenon, looseLeaning, looseLinkSplit } from './looseTenonText';
import { linkSplit, writePlanned } from './splines';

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
  const lean = flat.boards.find((b) => ids.includes(b.id) && leans(b) && offAxisWords(b, buttLeaning(b.name)) === found);
  if (!lean) throw new Error(`looseAgain: buttJoints refused for a reason other than a lean: ${found}`);
  return offAxisWords(lean, looseLeaning(lean.name));
}

/** The shared-storage refusal (spec §4 step 2, C9) over the parts written, or null. */
function linkedOutside(doc: SloydDocument, written: Iterable<string>, ids: readonly string[]): string | null {
  const x = sharedOutsideSelection(doc, [...new Set(written)], ids);
  return x ? looseAgainLinked(x.part, x.other) : null;
}

/** `stripPerGroup` for mortise lists, over EVERY world user of a Shape any dropped part uses (fu 941): `writeBackParts` regroups a
 *  Shape's users by their lists, so stripping (or writing) only some of them would SPLIT the link. A definition's placements need no
 *  widening: writing one edits the definition. */
const withoutMortises = (doc: SloydDocument, drop: ReadonlyMap<string, ReadonlySet<string>>) => {
  const world = worldParts(doc);
  const shapes = new Set(world.filter((b) => drop.has(b.id) && b.shape !== undefined).map((b) => b.shape!));
  const all = new Map(drop);
  for (const b of world) if (b.shape !== undefined && shapes.has(b.shape) && !all.has(b.id)) all.set(b.id, new Set());
  return stripPerGroup(doc, all, (b: Board, off) => withMortises(b, mortisesOf(b).filter((m) => !off.has(m.id))));
};

/**
 * Loose tenon the joints AGAIN (spec §4) among world parts `ids`: the plan (applied with `applyLooseTenons`), or a whole-action
 * refusal sentence, every one before any planning. The joints (`buttJoints`; a lean refuses); the LOOSE-TENONED ones, by contact
 * (`looseOldMortises`), else `LOOSE_AGAIN_NOTHING`; one old mortise in two joints refuses (`looseAgainShared`, C8, as biscuits' M8);
 * the shared-storage refusal over every loose-tenoned joint's parts (C9); then the FIXED POINT (C3, `buttAgainPlan`'s): plan on the
 * trial without the old mortises of joint set J, restricted to J, Thickness Auto KEPT (the old `min(long, short)`, the largest when
 * mixed, C1); a skipped set K leaves J and keeps its old mortises; repeat until nothing more is skipped. Each kept joint is named, its
 * reason carrying `LOOSE_AGAIN_KEPT` (only with a loose pair of its own, fu 964 (a)), in the finder's order. Width, Count and Depth Auto re-derive (C2). A DOMINO joint (old
 * mortises on BOTH sides, every one marked with one size, Dominos spec §6, C9) re-plans AT THAT SIZE, whatever the panel's pick; any other joint
 * re-plans as the panel says (`dominoFor`'s `undefined`).
 */
export function looseAgainPlan(doc: SloydDocument, ids: readonly string[], f: LooseFields): LoosePlan | string {
  const all = finder(doc, ids);
  if (typeof all === 'string') return all;
  const flat0 = flatDocument(doc);
  const claimed = claimedMortises(flat0);
  // Fu 941: the recognised loose joints BEFORE Again, by their two parts' (flat path) names, to judge the planner's `extra`.
  const pairOfNames = (a: string, b: string) => [a, b].sort().join('\u0000');
  const before = new Set(looseTenonJoints(flat0).map((lj) => pairOfNames(flat0.boards[lj.a]!.name, flat0.boards[lj.b]!.name)));
  // Fu 957 (final review): each recognised loose joint's OWN halves, `${part}\u0000${mortise}` keyed by `jointKey`. A Shape user carries
  // the union of every corner's mortises, so a contact's old mortises (`looseOldMortises`) may hold another joint's half; the face
  // placement is measured on this joint's halves alone (else a second Again reads a centred joint as offset and moves it).
  const ownPairs = new Map<string, Set<string>>();
  for (const lj of looseTenonJoints(flat0)) {
    const [A, B] = [flat0.boards[lj.a]!, flat0.boards[lj.b]!];
    const key = jointKey([A.id, B.id]);
    const set = ownPairs.get(key) ?? new Set<string>();
    for (const p of lj.pairs) set.add(`${A.id}\u0000${p.ma}`).add(`${B.id}\u0000${p.mb}`);
    ownPairs.set(key, set);
  }
  /** Per side, the old mortises that are the joint's own recognised halves; a joint with NO recognised pair (a lone half, a pair
   *  `looseTenonJoints` does not recognise) keeps every old mortise of the contact, so a lone half's offset still reads. */
  const ownHalves = (key: string, sides: readonly { id: string; mortises: readonly Mortise[] }[]): Mortise[][] => {
    const own = ownPairs.get(key);
    return sides.map((o) => (own ? o.mortises.filter((m) => own.has(`${o.id}\u0000${m.id}`)) : [...o.mortises]));
  };
  type Job = { k: number; key: string; old: { id: string; mortises: Mortise[] }[]; thickness: number; domino: DominoSize | undefined; material: string | null; rows: 1 | 2; ends: 'round' | null };
  const jobs: Job[] = [];
  all.forEach((j, k) => {
    const sides = looseOldMortises(j, claimed);
    const ms = sides.flat();
    if (ms.length === 0) return;
    // Spec §6: BOTH old halves present and every old mortise marked with one size (a lone half, or any unmarked one: the panel's).
    const marks = new Set(ms.map((m) => m.domino));
    const domino = sides.every((x) => x.length > 0) && marks.size === 1 ? ms[0]!.domino : undefined;
    // Loose tenon material spec §5 (fu 900): BOTH old halves present and every old mortise storing one material keeps it; else none.
    const mats = new Set(ms.map((m) => m.material));
    const material = sides.every((x) => x.length > 0) && mats.size === 1 ? ms[0]!.material ?? null : null;
    // Doubled loose tenons spec §4 (fu 902, C4): the rows KEPT, `rowsKept` over side A's old mortises' across centres (1 when none).
    const placesA = sides[0]!.map((m) => mortiseAcrossPlace(j.sides[0].b, m));
    const rows = placesA.length > 0 ? rowsKept(placesA) : 1;
    // Round-ended mortises spec §7 (fu 898, C5): the ends KEPT — BOTH old halves present and every old mortise round — whatever the panel says.
    const ends = sides.every((x) => x.length > 0) && ms.every((m) => m.ends === 'round') ? 'round' as const : null;
    jobs.push({ k, key: jointKey([j.a, j.b]), old: j.sides.map((s, w) => ({ id: s.b.id, mortises: sides[w]! })), thickness: Math.max(...ms.map((m) => Math.min(m.long, m.short))), domino, material, rows, ends });
  });
  if (jobs.length === 0) return LOOSE_AGAIN_NOTHING;
  const owner = new Map<string, Job>();
  for (const j of jobs) for (const o of j.old) for (const m of o.mortises) {
    const key = `${o.id}\u0000${m.id}`;
    const first = owner.get(key);
    if (first && first !== j) {
      const other = (job: Job) => all[job.k]!.sides.find((s) => s.b.id !== o.id)!.b.name;
      const holder = all[j.k]!.sides.find((s) => s.b.id === o.id)!.b.name;
      return looseAgainShared(other(first), other(j), holder);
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
  // Fu 941 (spec `2026-12-04-sloyd-loose-again-linked-design.md`): a mortise id names ONE stored mortise across its STORAGE GROUP (a
  // Shape's users, a definition's placements), so two joints on two world parts can share it. `gid` is that stored mortise.
  const world = new Map(worldParts(doc).map((b) => [b.id, b]));
  const nameOf = (id: string) => flat0.boards.find((b) => b.id === id)?.name ?? world.get(id)!.name;
  const gid = (part: string, m: string) => `${storageGroupOf(doc, world.get(part)!)}\u0000${m}`;
  const gidsOf = (job: Job) => new Set(job.old.flatMap((o) => o.mortises.map((m) => gid(o.id, m.id))));
  /** `LOOSE_AGAIN_KEPT` only on a joint with a recognised loose pair of its own (fu 964 (a)): a contact whose old mortises are
   *  another joint's, seen through shared storage, or a lone half, has no loose tenons to keep. */
  const keptTail = (key: string) => (ownPairs.has(key) ? LOOSE_AGAIN_KEPT : '');
  const keep = (job: Job, reason: string) => {
    J.delete(job.key);
    const j = all[job.k]!;
    kept.push({ a: j.sides[0].b.name, b: j.sides[1].b.name, reason: reason + keptTail(job.key), k: job.k, ids: [j.a, j.b] });
  };
  // What a re-plan must not CHANGE (spec §2): every half of a recognised loose pair that is not a job's, and every mortise a cut
  // tenon claims, each judged after a pass by an EXACT twin on its own world part (a kept job WITH a loose pair of its own never has its mortises dropped: the closure below; since fu 968 a pairless kept job's
  // borrowed or lone mortise may be dropped when a job still planned shares it).
  const jobKeys = new Set(jobs.map((j) => j.key));
  type Guard = { part: string; m: Mortise; joint?: [string, string]; tenon?: string };
  const guards: Guard[] = [
    ...looseTenonJoints(flat0).flatMap((lj) => {
      const [A, B] = [flat0.boards[lj.a]!, flat0.boards[lj.b]!];
      if (jobKeys.has(jointKey([A.id, B.id]))) return [];
      return lj.pairs.flatMap((p) => [
        { part: A.id, m: mortisesOf(A).find((m) => m.id === p.ma)!, joint: [A.name, B.name] as [string, string] },
        { part: B.id, m: mortisesOf(B).find((m) => m.id === p.mb)!, joint: [A.name, B.name] as [string, string] },
      ]);
    }),
    ...(claimed.size === 0 ? [] : mortiseJoints(flat0).map((mj) => {
      const P = flat0.boards[mj.mortisePart]!;
      return { part: P.id, m: mortisesOf(P).find((m) => m.id === mj.mortise)!, tenon: flat0.boards[mj.tenonPart]!.name };
    })),
  ];
  for (;;) {
    // The CLOSURE (spec §2, build ruling): a joint whose old mortise IS a kept joint's stored mortise is kept too (dropping it would
    // change the kept joint, whatever the re-plan builds). Fu 968: only a kept joint with a recognised loose pair of its OWN holds.
    // A kept job with none holds no tenon: its old mortise is BORROWED (another joint's half, seen through a Shape's union or a
    // definition's copies), so the joint owning it is re-made, not kept with it; or it is a LONE half (its partner deleted), and a
    // sharer's re-plan may rewrite it (measured: 24 of 7,168 lone-half layouts then re-make the pair, none worse).
    for (let moved = true; moved;) {
      moved = false;
      const held = new Map(kept.flatMap((x) => {
        const xj = jobs.find((j) => j.k === x.k)!;
        return ownPairs.has(xj.key) ? [...gidsOf(xj)].map((g) => [g, x] as const) : [];
      }));
      for (const job of J.values()) {
        // Fu 968: `held` holds only joints with a loose pair of their own, so the blamed joint really "stays as it is" (fu 964 (a)'s
        // through-linked-parts words for a pairless blamer are unreachable since, and gone).
        const hit = job.old.flatMap((o) => o.mortises.map((m) => held.get(gid(o.id, m.id)))).find((x) => x);
        if (!hit) continue;
        keep(job, looseAgainSharesKept(hit.a, hit.b));
        moved = true;
        break;
      }
    }
    if (J.size === 0) return { parts: new Map(), joints: 0, ...named(), newTypes: [], doubled: 0 };
    const drop = new Map<string, Set<string>>();
    for (const j of J.values()) for (const o of j.old) for (const m of o.mortises) drop.set(o.id, (drop.get(o.id) ?? new Set()).add(m.id));
    const { trial, parts: stripped } = withoutMortises(doc, drop);
    const plan = looseTenonPlan(trial, ids, f, {
      only: (j) => J.has(jointKey([j.a, j.b])),
      thicknessFor: (j) => J.get(jointKey([j.a, j.b]))?.thickness ?? null,
      dominoFor: (j) => J.get(jointKey([j.a, j.b]))?.domino,
      // A panel pick re-marks every joint (`undefined`: the field's); `Same as the part` keeps each joint's stored material (C7).
      materialFor: (j) => (f.material !== null ? undefined : J.get(jointKey([j.a, j.b]))?.material ?? null),
      // Rows Auto keeps each joint's rows (C4) and its FACE PLACEMENT (fu 957: a stored 2 reads as typed, so a joint whose stored
      // mortises sit centred, `faceOffset` (the mean station along the run), is planned as before fu 951's face rule); a typed Rows goes through the
      // field (BA-R1's precedence) and is face-ruled as a fresh plan. `faceOffset` is handed the joint's OWN recognised halves (`ownHalves`),
      // never another joint's mortise in the contact (a Shape's union), and all of the contact's old mortises when none is recognised.
      ...(f.rows == null ? {
        rowsFor: (j: ButtJoint) => J.get(jointKey([j.a, j.b]))?.rows ?? null,
        faceRuleFor: (j: ButtJoint, centred: readonly [readonly Mortise[], readonly Mortise[]]) => {
          const job = J.get(jointKey([j.a, j.b]));
          return job && faceOffset(j, ownHalves(job.key, j.sides.map((s) => ({ id: s.b.id, mortises: job.old.find((o) => o.id === s.b.id)?.mortises ?? [] }))), centred);
        },
      } : {}),
      // Ends are KEPT always (fu 898, C5): the panel's Ends never reaches a re-planned joint.
      endsFor: (j) => J.get(jointKey([j.a, j.b]))?.ends ?? null,
    });
    if (typeof plan === 'string') return plan;
    if (plan.skipped.length > 0) {
      for (const [i, s] of plan.skipped.entries()) {
        const job = J.get(jointKey(plan.skippedIds[i]!));
        if (!job) throw new Error(`looseAgainPlan: skipped ${s.a} – ${s.b} is not a joint being loose-tenoned again`);
        J.delete(job.key);
        kept.push({ ...s, reason: s.reason + keptTail(job.key), k: job.k, ids: plan.skippedIds[i]! });
      }
      continue;
    }
    // The OUTCOME (spec §2): a guarded mortise left without an exact twin on its world part keeps every joint sharing it.
    const after = new Map(worldParts(applyLooseTenons(trial, plan)).map((b) => [b.id, b]));
    const broken = guards.filter((g) => !mortisesOf(after.get(g.part)!).some((m) => sameMortise(m, g.m)));
    if (broken.length > 0) {
      // Judged against J as the pass planned it: one stored mortise is broken on every world part of its group at once.
      const live = [...J.values()];
      for (const g of broken) {
        const sharers = live.filter((job) => gidsOf(job).has(gid(g.part, g.m.id)));
        if (sharers.length === 0) {
          throw new Error(`looseAgainPlan: ${nameOf(g.part)}'s mortise ${g.m.id} changed with no joint sharing it`);
        }
        for (const job of sharers.filter((x) => J.has(x.key))) {
          keep(job, g.tenon !== undefined ? looseAgainSharesTenon(nameOf(g.part), g.tenon) : looseAgainSharesJoint(nameOf(g.part), g.joint![0], g.joint![1]));
        }
      }
      continue;
    }
    assertCovers(stripped, plan.parts, 'looseAgainPlan');
    // The link post-condition on the ORIGINAL document (fu 941): the plan is written there, so every Shape must stay whole.
    const split = linkSplit(doc, writePlanned(doc, plan.parts), worldParts(doc), nameOf, looseLinkSplit);
    if (split) return split;
    // Fu 941: the planner's `extra` is judged on the TRIAL, where a shared mortise Again stripped is gone, so a joint the union
    // rewrote as its exact twin reads as new: only a pair that was NOT a recognised loose joint in `doc` is extra.
    const extra = plan.extra?.filter(([a, b]) => !before.has(pairOfNames(a, b)));
    const { extra: _, ...rest } = plan;
    return { ...rest, ...(extra && extra.length > 0 ? { extra } : {}), ...named() };
  }
}

/** Two mortises the same in every field but `id` (numbers within 1e-9): Again's "unchanged" (fu 941). */
function sameMortise(x: Mortise, y: Mortise): boolean {
  const keys = new Set([...Object.keys(x), ...Object.keys(y)].filter((k) => k !== 'id'));
  return [...keys].every((k) => {
    const [u, v] = [(x as unknown as Record<string, unknown>)[k], (y as unknown as Record<string, unknown>)[k]];
    return typeof u === 'number' && typeof v === 'number' ? Math.abs(u - v) <= 1e-9 : u === v;
  });
}

/*
 * ---- Remove loose tenons (spec §5, C5, C7): NO refusing finder (Remove biscuits' rule: a lean, a part no longer offered, or two
 *      parts no longer touching would otherwise leave one-at-a-time removal as the only way). ---- */

/** Remove's plan: every written world part with its new list; the mortises taken; the joints they came from. */
interface LooseRemovePlan { parts: Map<string, Board>; mortises: number; joints: number }

/**
 * The ONE walk under `removeLoosePlan` and `looseJointsInSelection`: (a) every RECOGNISED loose pair (`looseTenonJoints`) with
 * either part in `ids`, both halves; (b) when `buttJoints` does not refuse, every selected contact's old loose mortises
 * (`looseOldMortises`: by contact, a lone half too). A joint (part pair) counts once. `linked` is the shared-storage refusal (C9),
 * or null; nothing is written here.
 */
function removeDrop(doc: SloydDocument, ids: readonly string[]): { drop: Map<string, Set<string>>; joints: number; linked: string | null } {
  const flat = flatDocument(doc);
  const picked = new Set(ids);
  const drop = new Map<string, Set<string>>();
  const joints = new Set<string>();
  const take = (part: string, m: string) => drop.set(part, (drop.get(part) ?? new Set()).add(m));
  for (const lj of looseTenonJoints(flat)) {
    const [a, b] = [flat.boards[lj.a]!.id, flat.boards[lj.b]!.id];
    if (!picked.has(a) && !picked.has(b)) continue;
    for (const p of lj.pairs) { take(a, p.ma); take(b, p.mb); }
    joints.add(jointKey([a, b]));
  }
  const found = buttJoints(flat, ids);
  if (typeof found !== 'string') {
    const claimed = claimedMortises(flat);
    for (const j of found) {
      const sides = looseOldMortises(j, claimed);
      if (sides[0].length + sides[1].length === 0) continue;
      j.sides.forEach((s, w) => { for (const m of sides[w]!) take(s.b.id, m.id); });
      joints.add(jointKey([j.a, j.b]));
    }
  }
  return { drop, joints: joints.size, linked: drop.size === 0 ? null : linkedOutside(doc, drop.keys(), ids) };
}

/**
 * Remove loose tenons among world parts `ids` (spec §5): the plan, or a refusal sentence (before any mutation): nothing found,
 * `LOOSE_REMOVE_NOTHING`; a written part sharing its mortises with an unselected part, `looseAgainLinked` (C9). The lists are written
 * per storage group (`stripPerGroup`), so a Shape's users and every placement of a stored part stay in agreement.
 */
export function removeLoosePlan(doc: SloydDocument, ids: readonly string[]): LooseRemovePlan | string {
  const { drop, joints, linked } = removeDrop(doc, ids);
  if (drop.size === 0) return LOOSE_REMOVE_NOTHING;
  if (linked) return linked;
  const { parts } = withoutMortises(doc, drop);
  return { parts, mortises: [...drop.values()].reduce((n, x) => n + x.size, 0), joints };
}

/** Write a Remove plan: the stripped parts through `writePlanned` (keepWorld, inv 46), in ONE document (one `edit()`). */
export function applyRemoveLoose(doc: SloydDocument, plan: LooseRemovePlan): SloydDocument {
  return plan.parts.size === 0 ? doc : writePlanned(doc, plan.parts);
}

/** How many loose-tenoned joints Remove sees among `ids` (the panel shows Again and Remove when it is above 0). The SAME walk, no
 *  list written; a shared-storage refusal does not hide the buttons (pressing one says why). */
export function looseJointsInSelection(doc: SloydDocument, ids: readonly string[]): number {
  return removeDrop(doc, ids).joints;
}
