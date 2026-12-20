import type { FlatDocument, SloydDocument } from '../../document/document';
import { buttJoints, type ButtJoint } from '../../document/biscuits';
import { hasBiscuitSlots } from '../../document/biscuitSlots';
import { looseTenonPlan, type LooseFields } from '../../document/looseTenonPlan';
import { looseTenonJoints } from '../../document/looseTenons';
import { hasMortises } from '../../document/mortises';
import { biscuitJoints, definitionCopy } from '../../document/splines';
import { BOX, DOVETAIL, HALF_BLIND, type CornerKind } from './cornerKinds';
import { featureAllowed } from './featureZones';
import { jointed } from './recipes';
import type { RuledOut } from './featureZones';
import type { Site } from './sites';

/** `featureAllowed`'s result after the loose-tenon trial, the sites already joined with a loose tenon (ids, in site order),
 *  whether the document has ANY recognised loose pair (the site message says so, fu 905 r2 D3), and the sites already joined
 *  with face biscuits (ids, in site order; fu 970 D4). */
interface NarrowedSites { sites: Site[]; ruledOut: RuledOut[]; loose: number[]; usesLoose: boolean; biscuited: number[] }

/**
 * The sites joinery may still offer kinds at (fu 905 D4): THE narrowing, shared by `runJoinery` and the dialog's site step
 * (whose sites feed the estimate). `featureAllowed` first; then a site whose two parts already share a recognised loose pair
 * (`looseTenonJoints`, THE recogniser, inv 71; `a`/`b` flat indices, matched to `enter`/`receive` in either order) is fixed as
 * butt, its ruled-out entries removed (its own summary line replaces them) and its id reported in `loose`.
 *
 * Matching by the two parts is matching "across that contact": two axis-aligned part boxes touch on at most one plane, and the
 * recogniser requires the two mouths to coincide, so a pair between a site's two parts lies on that site's contact. A pair
 * the recogniser does not return (a FAULTED half, a seated cut tenon's mortise) fixes nothing: the site keeps whatever
 * `featureAllowed` decided, with today's ruled-out line.
 *
 * Fixing the kinds: both halves of a pair are mortised, so `featureAllowed`'s pre-call (fu 905 D2) has already narrowed every
 * such site to butt and `loose-tenon` (which it never judges, D2); this step removes `loose-tenon` too, the ruled-out entries, and
 * reports `loose`. `usesLoose` is whether that one recogniser call returned any pair (false, with no call, when no part has a
 * mortise). Then `looseTrial` (fu 905 r2 D1) keeps `loose-tenon` only where the planner joins the site.
 *
 * Already biscuited (fu 970 D4), the same way: a site whose two parts are the `a`/`b` of a `biscuitJoints` entry (THE recogniser,
 * inv 70) with at least one FACE pair is fixed as butt, its ruled-out entries removed (its own line replaces the left-alone line
 * the pre-call gives its slotted entering part, fu 970 D2) and its id reported in `biscuited`. The same "across that contact"
 * argument holds: face pairs need opposed mouths within `TOUCH`, so a pair between the site's two parts lies on its contact.
 * A miter pair never matches: mitered corners make no site. Precedence as round 1: a site already in `loose` is not also put
 * in `biscuited`. A pair the recogniser does not return (a faulted slot, a slot of another size) fixes nothing.
 *
 * With no mortise on any part the loose recogniser is not called here, with no face slot on any part the biscuit recogniser is
 * not either; with no site left offering `loose-tenon` the planner is not called, and the result is `featureAllowed`'s,
 * `loose: []`, `usesLoose: false`, `biscuited: []` (byte for byte).
 */
export function narrowSites(doc: SloydDocument, flat: FlatDocument, found: readonly Site[]): NarrowedSites {
  const allowed = featureAllowed(flat, found);
  let { sites, ruledOut } = allowed;
  const loose: number[] = [];
  let usesLoose = false;
  if (flat.boards.some(hasMortises)) {
    const pairs = new Set(looseTenonJoints(flat).map((j) => `${Math.min(j.a, j.b)}|${Math.max(j.a, j.b)}`));
    usesLoose = pairs.size > 0;
    if (usesLoose) {
      const fixed = sites.map((s) => {
        if (!pairs.has(`${Math.min(s.enter, s.receive)}|${Math.max(s.enter, s.receive)}`)) return s;
        loose.push(s.id);
        return s.allowed.length === 1 && s.allowed[0] === 'butt' ? s : { ...s, allowed: ['butt' as const] };
      });
      if (loose.length > 0) {
        const done = new Set(loose);
        sites = fixed;
        ruledOut = ruledOut.filter((r) => !done.has(r.site));
      }
    }
  }
  const biscuited: number[] = [];
  if (flat.boards.some(hasBiscuitSlots)) {
    const key = (a: number, b: number) => `${Math.min(a, b)}|${Math.max(a, b)}`;
    const pairs = new Set(biscuitJoints(flat).filter((j) => j.pairs.some((p) => p.kind === 'face')).map((j) => key(j.a, j.b)));
    if (pairs.size > 0) {
      const fixed = sites.map((s) => {
        if (loose.includes(s.id) || !pairs.has(key(s.enter, s.receive))) return s;
        biscuited.push(s.id);
        return s.allowed.length === 1 && s.allowed[0] === 'butt' ? s : { ...s, allowed: ['butt' as const] };
      });
      if (biscuited.length > 0) {
        const done = new Set(biscuited);
        sites = fixed;
        ruledOut = ruledOut.filter((r) => !done.has(r.site));
      }
    }
  }
  const cornered = cornerTrial(HALF_BLIND, doc, flat, cornerTrial(DOVETAIL, doc, flat, cornerTrial(BOX, doc, flat, looseTrial(doc, flat, sites))));
  return { sites: cornered, ruledOut, loose, usesLoose, biscuited };
}

/** The loose tenon planner's fields for joinery (fu 905 r2, Global Constraints): every one Auto; the model supplies no size. The
 *  trial's and the build's (`looseBuild.ts`). */
export const LOOSE_AUTO: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null, rows: null, ends: null };

/** The ONE `ButtJoint` between site `s`'s two parts (`buttJoints` over just those two, unordered by world id), or null when there is
 *  none, when there is MORE than one (spec D4's ambiguity rule: never guess which contact the site is), or when `buttJoints`
 *  refuses (a leaning part). */
function contactOf(flat: FlatDocument, s: Site): ButtJoint | null {
  const found = buttJoints(flat, [flat.boards[s.enter]!.id, flat.boards[s.receive]!.id]);
  return typeof found !== 'string' && found.length === 1 ? found[0]! : null;
}

/** Whether joint (or skipped pair) `j` is contact `c`, by its two world ids in either order: the trial's `only` and skip match. */
const samePair = (j: { a: string; b: string }, c: ButtJoint) => (j.a === c.a && j.b === c.b) || (j.a === c.b && j.b === c.a);

/** The build's match for a chosen site (fu 905 r2 D4): true exactly for a joint (or skipped pair, `{ a, b }`) that is site `s`'s ONE
 *  contact (`contactOf`, by its two world ids, unordered); never true when the site has no single contact (D4's ambiguity rule). */
export function chosenContact(flat: FlatDocument, s: Site): (j: Pick<ButtJoint, 'a' | 'b'>) => boolean {
  const c = contactOf(flat, s);
  return (j) => c !== null && samePair(j, c);
}

/**
 * The pre-call TRIAL (fu 905 r2 D1): `loose-tenon` stays offered only where THE planner (`looseTenonPlan`, inv 71) joins the site's
 * contact on the ORIGINAL document, Auto fields (`LOOSE_AUTO`). A site whose entering or receiving part is a DEFINITION COPY
 * (`definitionCopy`, the planner's own test) loses the kind first, as does one with no single contact (`contactOf`). The rest are
 * planned TOGETHER, `only` their contacts, so a skip for meeting another planned loose joint is seen; a skipped contact loses the
 * kind. A whole-action refusal (a string): each site is trialled ALONE (a refusal or a skip loses it), then the survivors together
 * once more (a string loses it at all of them; a skip at that one). Never a ruled-out entry: a kind not offered is not news.
 * With no site offering the kind, the planner is not called and `sites` is returned as it is; likewise when nothing is withdrawn.
 */
function looseTrial(doc: SloydDocument, flat: FlatDocument, sites: Site[]): Site[] {
  const offering = sites.filter((s) => s.allowed.includes('loose-tenon'));
  if (offering.length === 0) return sites;
  const lose = new Set<number>();
  const contacts = new Map<number, ButtJoint>();
  for (const s of offering) {
    const copy = [s.enter, s.receive].some((i) => definitionCopy(doc, flat.boards, flat.boards[i]!));
    const c = copy ? null : contactOf(flat, s);
    if (c) contacts.set(s.id, c);
    else lose.add(s.id);
  }
  /** The sites of `ids` the planner joins together, or null on a whole-action refusal. */
  const joined = (ids: readonly number[]): Set<number> | null => {
    const set = offering.filter((s) => ids.includes(s.id));
    const parts = [...new Set(set.flatMap((s) => [flat.boards[s.enter]!.id, flat.boards[s.receive]!.id]))];
    const plan = looseTenonPlan(doc, parts, LOOSE_AUTO, { only: (j) => set.some((s) => samePair(j, contacts.get(s.id)!)) });
    if (typeof plan === 'string') return null;
    const skipped = (s: Site) => plan.skippedIds.some(([a, b]) => samePair({ a, b }, contacts.get(s.id)!));
    // Fail safe (Task 2 review): a plan whose joints and skips at these contacts do not account for every site is read as a
    // whole-action refusal, never as "joined".
    if (plan.joints + set.filter(skipped).length !== set.length) return null;
    return new Set(set.filter((s) => !skipped(s)).map((s) => s.id));
  };
  const keep = (ids: readonly number[], out: Set<number> | null) => { for (const id of ids) if (!out?.has(id)) lose.add(id); };
  const trial = [...contacts.keys()];
  if (trial.length > 0) {
    const together = joined(trial);
    if (together) keep(trial, together);
    else {
      for (const id of trial) keep([id], joined([id]));
      const survivors = trial.filter((id) => !lose.has(id));
      if (survivors.length > 0) keep(survivors, joined(survivors));
    }
  }
  if (lose.size === 0) return sites;
  return sites.map((s) => (lose.has(s.id) ? { ...s, allowed: s.allowed.filter((k) => k !== 'loose-tenon') } : s));
}

/**
 * The corner TRIAL (fu 488 D2, fu 501 D2), one per corner kind (`BOX`, `DOVETAIL`, then `HALF_BLIND`, which also records each offered
 * site's pin part as `lapIn`, fu 501 half-blind D2): `kind.joint` is ADDED (before `butt`) at an
 * end-into-face site when THE planner (`kind.plan`: box joints inv 61, dovetails inv 62) joints that site's two parts at their
 * corner, on the original document. Never where either part is one joinery leaves alone (`jointed`: box joints, dovetails, tenons,
 * mortises, slots, kerfs, so never at a site already loose-tenoned or face-biscuited either; its size and place are kept, and a
 * joined Refine's kept parts come back byte for byte, inv 61, 62), nor where either is a DEFINITION COPY (`definitionCopy`, as the
 * loose trial: the write-back would follow into another placement).
 *
 * The candidates' parts are planned TOGETHER first (one call; linked Shapes, which refuse a corner planned without their mates, are
 * jointed whole), and a candidate is offered when its pair is one of the plan's corners. On a refusal, each candidate is planned
 * ALONE (its two parts, exactly their one corner). Never a ruled-out entry (a kind not offered is not news). The finder
 * (`allowedFor`) never offers the kind, so a project with no corner keeps `sites` as it is (the same array).
 */
function cornerTrial(kind: CornerKind, doc: SloydDocument, flat: FlatDocument, sites: Site[]): Site[] {
  const candidates = sites.filter((s) => {
    if (s.kind !== 'end-into-face') return false;
    const [E, R] = [flat.boards[s.enter]!, flat.boards[s.receive]!];
    if (jointed(E) || jointed(R)) return false;
    return ![s.enter, s.receive].some((i) => definitionCopy(doc, flat.boards, flat.boards[i]!));
  });
  if (candidates.length === 0) return sites;
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const pairOf = (s: Site) => key(flat.boards[s.enter]!.id, flat.boards[s.receive]!.id);
  /** Offered sites by id, with the corner's tails part (world id) where the planner names one. */
  const offer = new Map<number, string | undefined>();
  const parts = [...new Set(candidates.flatMap((s) => [s.enter, s.receive]))];
  const together = kind.plan(doc, flat, parts);
  if (typeof together !== 'string') {
    const corners = new Map(together.corners.map((c) => [key(c.a, c.b), c.tails]));
    for (const s of candidates) if (corners.has(pairOf(s))) offer.set(s.id, corners.get(pairOf(s)));
  } else {
    for (const s of candidates) {
      const plan = kind.plan(doc, flat, [s.enter, s.receive]);
      if (typeof plan !== 'string' && plan.corners.length === 1) offer.set(s.id, plan.corners[0]!.tails);
    }
  }
  if (offer.size === 0) return sites;
  /** The pin part (fu 501 half-blind D2): the site's part that is not the corner's tails part. */
  const lapIn = (s: Site) => (offer.get(s.id) === flat.boards[s.enter]!.id ? s.receive : s.enter);
  return sites.map((s) => (offer.has(s.id)
    ? { ...s, allowed: [...s.allowed.filter((k) => k !== 'butt'), kind.joint, 'butt' as const], ...(kind.lap ? { lapIn: lapIn(s) } : {}) }
    : s));
}
