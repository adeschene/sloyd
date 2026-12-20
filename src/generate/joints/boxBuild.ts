import { flatDocument } from '../../document/document';
import type { FlatDocument, SloydDocument } from '../../document/document';
import { applyBoxJoints, boxJointPlan, type BoxJointPlan } from '../../document/boxJoints';
import { boxAuto } from './alreadyJoined';
import type { JointChoice } from './recipes';
import type { Site } from './sites';

/** The box build's outcome (fu 488 D3): the tree with the chosen box joints written (`tree` itself when none is), the sites joined
 *  and the sites left butt with the planner's reason (ids, site order), and the notes: the plans' own lines, then one per skip. */
interface BoxBuild { doc: SloydDocument; joined: number[]; skipped: { site: number; reason: string }[]; notes: string[] }

/** The skip note's reason: a planner refusal sentence without its trailing period (as the loose build's). */
const clause = (s: string) => s.replace(/\.$/, '');
const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * Joinery's box build (fu 488 D3): the sites `choices` names `box-joint` are jointed through THE planner (`boxJointPlan` +
 * `applyBoxJoints`, inv 61) with joinery's fields (`boxAuto`: the thinnest part's default width, the planner's phase), on the
 * written tree (after `applyJoints`, before the loose build).
 *
 * The chosen sites' parts are planned TOGETHER first (linked Shapes stay whole). The planner has no `only`: it joints every
 * corner among the parts it is given, so the together plan is used only when its corners are EXACTLY the chosen sites' pairs.
 * Otherwise (a refusal, a stray corner, a missing one) each site is planned ALONE, its two parts, in site order on the running
 * result; one that refuses (or finds other than its one corner) is left butt with a note
 * (`<enter> → <receive>: left as a butt — <reason>.`). With no box choice the planner is not called and `doc` is `tree`.
 */
export function buildBoxes(tree: SloydDocument, flat: FlatDocument, sites: readonly Site[], choices: readonly JointChoice[]): BoxBuild {
  const wanted = new Set(choices.filter((c) => c.joint === 'box-joint').map((c) => c.site));
  const picked = sites.filter((s) => wanted.has(s.id));
  if (picked.length === 0) return { doc: tree, joined: [], skipped: [], notes: [] };
  const cur = flatDocument(tree);
  if (cur.boards.length !== flat.boards.length || cur.boards.some((b, i) => b.id !== flat.boards[i]!.id)) {
    throw new Error('buildBoxes: the written tree\'s parts do not line up with the sites\' flat document');
  }
  const idsOf = (s: Site) => [cur.boards[s.enter]!.id, cur.boards[s.receive]!.id] as const;
  const nameOf = (i: number) => cur.boards[i]!.name;
  /** Whether `plan` joints exactly the pairs of `set`. */
  const exactly = (plan: BoxJointPlan, set: readonly Site[]) => {
    const want = new Set(set.map((s) => pairKey(...idsOf(s))));
    const got = new Set(plan.corners.map((c) => pairKey(c.a, c.b)));
    return got.size === want.size && plan.corners.length === want.size && [...want].every((k) => got.has(k));
  };
  const parts = [...new Set(picked.flatMap((s) => [s.enter, s.receive]))];
  const together = boxJointPlan(tree, [...new Set(picked.flatMap(idsOf))], boxAuto(tree, cur, parts));
  if (typeof together !== 'string' && exactly(together, picked)) {
    return { doc: applyBoxJoints(tree, together), joined: picked.map((s) => s.id), skipped: [], notes: [...together.notes] };
  }
  let doc = tree;
  const joined: number[] = [];
  const skipped: { site: number; reason: string }[] = [];
  const planNotes: string[] = [];
  for (const s of picked) {
    const plan = boxJointPlan(doc, [...idsOf(s)], boxAuto(doc, cur, [s.enter, s.receive]));
    if (typeof plan === 'string') { skipped.push({ site: s.id, reason: clause(plan) }); continue; }
    if (!exactly(plan, [s])) { skipped.push({ site: s.id, reason: NOT_ONE_CORNER }); continue; }
    doc = applyBoxJoints(doc, plan);
    joined.push(s.id);
    planNotes.push(...plan.notes);
  }
  const notes = skipped.map((k) => {
    const s = picked.find((x) => x.id === k.site)!;
    return `${nameOf(s.enter)} → ${nameOf(s.receive)}: left as a butt — ${k.reason}.`;
  });
  return { doc: joined.length === 0 ? tree : doc, joined, skipped, notes: [...planNotes, ...notes] };
}

/** A pair planned alone that does not come back as its one corner (unreachable today: two parts meet at one corner at most). */
const NOT_ONE_CORNER = 'they do not meet at one corner';
