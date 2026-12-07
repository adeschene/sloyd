import { flatDocument, unlinkParts, worldParts } from '../../document/document';
import type { FlatDocument, SloydDocument } from '../../document/document';
import { buttJoints, faceBlocked, type ButtJoint } from '../../document/biscuits';
import { leans } from '../../document/lean';
import { applyLooseTenons, looseTenonPlan, looseWall, type LoosePlan } from '../../document/looseTenonPlan';
import { looseLinkSplit, looseLinkedDisagree } from '../../document/looseTenonText';
import { looseTenonJoints } from '../../document/looseTenons';
import { LOOSE_AUTO, chosenContact } from './alreadyJoined';
import type { JointChoice } from './recipes';
import type { Site } from './sites';

/** The loose build's outcome (fu 905 r2 D4): the tree with the chosen loose tenons written (`tree` itself when none is), the sites
 *  joined and the sites left butt with the planner's reason (ids, site order), and one summary note per skipped site. */
interface LooseBuild { doc: SloydDocument; joined: number[]; skipped: { site: number; reason: string }[]; notes: string[] }

/** A chosen site: its `only` match (`chosenContact`), its two world ids, and its two display names. */
interface Chosen { site: Site; match: (j: Pick<ButtJoint, 'a' | 'b'>) => boolean; ids: [string, string]; enter: string; receive: string }

/** One plan over a set of chosen sites: written (`doc` with the plan applied), a whole-action refusal (`link` when it is one of the
 *  planner's two link refusals), or a STRAY: a mortise written to a part, or at a contact, that no chosen site of the set names. */
type Attempt =
  | { kind: 'ok'; doc: SloydDocument; plan: LoosePlan }
  | { kind: 'refused'; reason: string; link: boolean }
  | { kind: 'stray'; parts: ReadonlySet<string> };

/** The skip note's reason: a planner skip reason as it is, a refusal sentence without its trailing period (Global Constraints). */
const clause = (s: string) => s.replace(/\.$/, '');
/** The planner's two link refusals (`looseLinkedDisagree`, `looseLinkSplit`), recognised by their own text past the part names. */
const isLinkRefusal = (s: string) => s.endsWith(looseLinkedDisagree([''])) || s.endsWith(looseLinkSplit(['']));
/** D4's ambiguity rule at build: the site's two parts no longer meet at exactly ONE contact (unreachable today: the trial already
 *  required one on the original, and the box joints change no contact). Copy review fu 973. */
const NO_SINGLE_CONTACT = 'they do not meet at one face';

/**
 * Joinery's loose build (fu 905 r2 D4): the sites `choices` names `loose-tenon` are joined through THE planner (`looseTenonPlan` +
 * `applyLooseTenons`, inv 71), Auto fields (`LOOSE_AUTO`), `only` their own contacts (`chosenContact`, on `tree`'s flat: the box
 * joints are already written, so the loose mortises are planned around their pockets).
 *
 * The chosen sites are planned TOGETHER first, with links as they stand (four linked legs all loose plan as ONE union and stay one
 * Shape, fu 938). The plan never writes a mortise to a part, or at a contact, that no chosen site names (`strays`): when it would,
 * or the planner refuses for a link reason, the chosen parts that share a Shape with the evidence are unlinked (`unlinkParts`,
 * inv 45: each keeps its resolved fields; a Shape left one user dissolves) and the plan is made again; then every chosen Shape user;
 * past that a stray is OUR bug and throws. A whole-action refusal of the together plan: each site is planned ALONE, in site order, on
 * the running result. Every refusal or skip leaves its site butt with a note (`<enter> → <receive>: left as a butt — <reason>.`).
 *
 * ASSERTED (inv 71): every joined site's two parts share a pair `looseTenonJoints` recognises. With no loose choice, or nothing
 * joined, `doc` is `tree` itself and the planner is not called in the first case.
 */
export function buildLoose(tree: SloydDocument, flat: FlatDocument, sites: readonly Site[], choices: readonly JointChoice[]): LooseBuild {
  const wanted = new Set(choices.filter((c) => c.joint === 'loose-tenon').map((c) => c.site));
  const picked = sites.filter((s) => wanted.has(s.id));
  if (picked.length === 0) return { doc: tree, joined: [], skipped: [], notes: [] };
  const cur = flatDocument(tree);
  if (cur.boards.length !== flat.boards.length || cur.boards.some((b, i) => b.id !== flat.boards[i]!.id)) {
    throw new Error('buildLoose: the written tree\'s parts do not line up with the sites\' flat document');
  }
  const skipped: { site: number; reason: string }[] = [];
  const all: Chosen[] = [];
  for (const s of picked) {
    const [E, R] = [cur.boards[s.enter]!, cur.boards[s.receive]!];
    const one = buttJoints(cur, [E.id, R.id]);
    if (typeof one === 'string' || one.length !== 1) { skipped.push({ site: s.id, reason: NO_SINGLE_CONTACT }); continue; }
    all.push({ site: s, match: chosenContact(cur, s), ids: [E.id, R.id], enter: E.name, receive: R.name });
  }
  const joined: number[] = [];
  let doc = tree;
  /** A written plan's outcome per site of `set`: a skipped contact keeps the planner's reason, the rest are joined. */
  const settle = (set: readonly Chosen[], plan: LoosePlan) => {
    for (const c of set) {
      const k = plan.skippedIds.findIndex(([a, b]) => c.match({ a, b }));
      if (k >= 0) skipped.push({ site: c.site.id, reason: plan.skipped[k]!.reason });
      else joined.push(c.site.id);
    }
  };
  const together = all.length > 0 ? planSet(tree, all) : null;
  if (together?.kind === 'ok') {
    settle(all, together.plan);
    doc = together.doc;
  } else if (together) {
    for (const c of all) {
      const r = planSet(doc, [c]);
      if (r.kind === 'refused') { skipped.push({ site: c.site.id, reason: clause(r.reason) }); continue; }
      const before = joined.length;
      settle([c], r.plan);
      if (joined.length > before) doc = r.doc;
    }
  }
  const order = (x: number, y: number) => x - y;
  joined.sort(order);
  skipped.sort((x, y) => order(x.site, y.site));
  if (joined.length === 0) doc = tree;
  else assertRecognised(doc, all.filter((c) => joined.includes(c.site.id)));
  const name = new Map(all.map((c) => [c.site.id, c] as const));
  const notes = skipped.map((s) => {
    const site = picked.find((x) => x.id === s.site)!;
    const c = name.get(s.site);
    const [enter, receive] = c ? [c.enter, c.receive] : [cur.boards[site.enter]!.name, cur.boards[site.receive]!.name];
    return `${enter} → ${receive}: left as a butt — ${s.reason}.`;
  });
  return { doc, joined, skipped, notes };
}

/** One set planned with links as they stand, then (on a stray or a link refusal) with the evidence's chosen Shape users unlinked, then
 *  with every chosen Shape user unlinked; the first written or non-link-refused outcome wins. A stray past both throws. */
function planSet(doc: SloydDocument, set: readonly Chosen[]): Exclude<Attempt, { kind: 'stray' }> {
  let d = doc;
  let r = attempt(d, set);
  for (const level of ['evidence', 'every'] as const) {
    if (!(r.kind === 'stray' || (r.kind === 'refused' && r.link))) break;
    const next = unlinkParts(d, unlinkSet(d, set, r, level));
    if (next === d) continue;
    d = next;
    r = attempt(d, set);
  }
  if (r.kind === 'stray') throw new Error('buildLoose: the loose plan would write a mortise to a part or at a contact no chosen site names');
  return r;
}

/** The chosen parts to unlink: at `evidence`, the chosen Shape users sharing a Shape with a stray's part (a stray), or with a part no
 *  chosen site of the set names (a link refusal); at `every`, every chosen Shape user. */
function unlinkSet(doc: SloydDocument, set: readonly Chosen[], r: Attempt, level: 'evidence' | 'every'): string[] {
  const world = worldParts(doc);
  const named = new Set(set.flatMap((c) => c.ids));
  const users = world.filter((b) => named.has(b.id) && b.shape !== undefined);
  if (level === 'every') return users.map((b) => b.id);
  const shapes = r.kind === 'stray'
    ? new Set(world.filter((b) => r.parts.has(b.id) && b.shape !== undefined).map((b) => b.shape))
    : new Set(world.filter((b) => !named.has(b.id) && b.shape !== undefined).map((b) => b.shape));
  return users.filter((b) => shapes.has(b.shape)).map((b) => b.id);
}

/** One `looseTenonPlan` over `set`'s parts, `only` its contacts, written and checked for strays. */
function attempt(doc: SloydDocument, set: readonly Chosen[]): Attempt {
  const ids = [...new Set(set.flatMap((c) => c.ids))];
  const plan = looseTenonPlan(doc, ids, LOOSE_AUTO, { only: (j) => set.some((c) => c.match(j)) });
  if (typeof plan === 'string') return { kind: 'refused', reason: plan, link: isLinkRefusal(plan) };
  const after = applyLooseTenons(doc, plan);
  const parts = strays(doc, after, plan, set);
  // A joint completed through a link (`extra`) is a mortise at a contact no chosen site names, whatever `strays` saw.
  if (parts.size > 0 || plan.extra) return { kind: 'stray', parts };
  return { kind: 'ok', doc: after, plan };
}

/**
 * The parts a plan writes a mortise to that no chosen site of `set` names, and the written parts on a contact no chosen site names
 * that the plan newly BLOCKS (`faceBlocked`, the planner's own probe, one `looseWall` deep: null before, a reason after). A mortise a
 * Shape's union puts on a named part at NO contact (an outside face of a linked leg) is the union's accepted cost (fu 938), not a stray.
 */
function strays(before: SloydDocument, after: SloydDocument, plan: LoosePlan, set: readonly Chosen[]): Set<string> {
  const named = new Set(set.flatMap((c) => c.ids));
  const out = new Set([...plan.parts.keys()].filter((id) => !named.has(id)));
  const written = new Set(plan.parts.keys());
  const [fb, fa] = [flatDocument(before), flatDocument(after)];
  const ids = fb.boards.filter((b) => !leans(b)).map((b) => b.id);
  const [jb, ja] = [buttJoints(fb, ids), buttJoints(fa, ids)];
  if (typeof jb === 'string' || typeof ja === 'string' || jb.length !== ja.length) throw new Error('buildLoose: the contacts changed under a loose plan');
  const wall = looseWall(before);
  jb.forEach((j, k) => {
    const a = ja[k]!;
    if (a.a !== j.a || a.b !== j.b) throw new Error('buildLoose: the contacts changed under a loose plan');
    if (set.some((c) => c.match(j))) return;
    for (const w of [0, 1] as const) {
      if (!written.has(j.sides[w].b.id)) continue;
      if (faceBlocked(j.sides[w], wall, before.bandTypes) === null && faceBlocked(a.sides[w], wall, after.bandTypes) !== null) out.add(j.sides[w].b.id);
    }
  });
  return out;
}

/** Inv 71, ASSERTED: THE recogniser returns a pair between every joined site's two parts. */
function assertRecognised(doc: SloydDocument, joined: readonly Chosen[]): void {
  const flat = flatDocument(doc);
  const pairs = looseTenonJoints(flat).map((j) => [flat.boards[j.a]!.id, flat.boards[j.b]!.id] as const);
  for (const c of joined) {
    if (!pairs.some(([a, b]) => c.match({ a, b }))) throw new Error(`buildLoose: ${c.enter} → ${c.receive} was planned but no loose pair is recognised there`);
  }
}
