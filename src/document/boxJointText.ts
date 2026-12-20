import { formatLength, type Units } from '../units/length';
import type { BoxJointMisfit, BoxJointOrphan, FingerLayout, FingerSet } from './boxJoints';
import { positionAxisOf } from './geometry';
import { fingerAtMaxOf } from './fingerParity';
import type { CutFrom, Dimension } from './types';
import type { ClearKind } from './jointClear';
import { CLEAR_WORDS, joinNames, ORPHAN_CAUSE, overlapSubject, type OverlapKind } from './cornerText';
import { FACE_NOUN } from './biscuitText';
import { DOVETAIL_LIP_EDGES_ENDS } from './dovetailText';

/**
 * The box joints' copy (box-joints spec §3, §4, §5.2, §6; plan Global Constraints, verbatim): the ONE home of every
 * sentence the planner returns and of the cut-list line. Lengths go through `units/length.ts` with the document's own
 * units (inv 52), so this module takes `units` and `boxJoints.ts` stays numbers-only (CLAUDE.md, the `→ units` edge rule).
 */

/** The sentences box joints share with every corner joint (moved unchanged to `cornerText.ts`), under their old names:
 *  no corner (spec §3.1), a selected part in no corner, different heights along the joint (`CornerCopy` requires it; box
 *  joints take uneven corners since uneven corners Task 8, so the planner no longer returns it for them), one end in two
 *  corners, different containers (spec §6; no selection reaches it, Spec difference 1), a Shape mate not jointed at the
 *  matching end (spec §6), the length line, the staggered sentence and the plain-wood line (uneven corners spec §3.1,
 *  §5.3). */
export {
  NO_CORNER as BOX_NO_CORNER, cornerIgnored as boxIgnored, cornerHeights as boxHeights, cornerTwoCorners as boxTwoCorners,
  cornerContainers as boxContainers, cornerLinkedMate as boxLinkedMate, cornerLengthLine as boxLengthLine,
  cornerStaggered as boxStaggered, cornerPlainLine as boxPlainLine,
} from './cornerText';

/** A part jointed at ends of two different dimensions (no three-way corners, spec §3.1; wording for copy review). */
export const boxThreeWay = (part: string) => `${part} would be box-jointed on two different edges — that isn't supported yet.`;
/** A corner shorter than four fingers of the width (`H < 3¼w`: three, a sliver under `w/4` merged; spec §3.3, fu 489). */
export const boxTooShort = (a: string, b: string, width: number, units: Units) =>
  `${a} and ${b} are too narrow for four ${formatLength(width, units)} fingers — try narrower fingers.`;
/** An uneven corner whose layout has an EVEN count (uneven corners spec §4.2, the user's ruling 2026-11-01: `hi`, the
 *  taller part, is notched at both edges of the shared span, so `N` must be odd), with the suggested width `suggested`, the
 *  nearest grid width below the typed one that gives an odd count (copy reviewed, fu 653). */
export const boxOddCount = (a: string, b: string, hi: string, lo: string, suggested: number, units: Units) =>
  `${a} and ${b} need an odd number of fingers, so ${hi} can hold ${lo}'s fingers at both edges; try ${formatLength(suggested, units)} fingers.`;
/** `boxOddCount` when no grid width down to 1/4" (6 mm) gives an odd count (copy reviewed, fu 653). */
export const boxOddCountAny = (a: string, b: string, hi: string, lo: string) =>
  `${a} and ${b} need an odd number of fingers, so ${hi} can hold ${lo}'s fingers at both edges; try a different finger width.`;
/** A success note line per uneven corner when Swap fingers was asked (uneven corners spec §4.2): its phase is fixed, so
 *  it keeps its fingers (copy reviewed, fu 653). */
export const boxSwapKept = (a: string, b: string, hi: string, lo: string) =>
  `Swap fingers left ${a} and ${b} as they are: ${hi}'s notches have to hold ${lo}'s edge fingers.`;
/** A cut in a jointed end's corner region that does not run through it (spec §3.5). */
export const boxCutInTheWay = (part: string) => `${part} has a cut where the fingers go — remove it first.`;
/** A hole row touching a jointed end's corner region (spec §3.5). */
export const boxHoleInTheWay = (part: string) => `${part} has a hole where the fingers go — move or remove it first.`;
/** A cut, hole, angle cut, curve, profile or band added or edited into a box-jointed end's zone (the store; copy review owed). */
export const boxMoveClear = (part: string) => `${part} has box joints at that end — keep other features clear of the joint.`;
/** A lean or round tenon on a box-jointed part (the store; copy review owed). */
export const boxRemoveFirst = (part: string) => `${part} has box joints — remove them first.`;
/** A feature a LATER edit (a resize, a stretch) brought into a fingered end's zone: KEPT, and noted in the part's Cuts section
 *  (joints on featured parts spec §4.2, §6; `jointOverlap.ts`; copy review 2026-11-30, fu 659: `n` of one kind is one count line). */
export const boxOverlapNote = (f: OverlapKind, dim: Dimension, end: CutFrom, n = 1) => `${overlapSubject(f, n)} the box joints at the ${dim} ${end} end.`;
/** An angle cut, curve, edge profile or band not clear of a fingered end's corner region (joints on featured parts spec
 *  §4.1; `jointClear.ts` `notClear`; copy draft, copy review owed). */
export const boxFeatureInTheWay = (part: string, f: ClearKind) => `${part} has ${CLEAR_WORDS[f]} where the fingers go — move or remove it first.`;
/** What a part may not carry yet (spec §3.5; dovetails, dovetails spec §3.6; a rectangular tenon and mortises, apron tenons
 *  spec §6; joints on featured parts spec §4.1: angle cuts,
 *  curves, profiles and bands are judged by `boxFeatureInTheWay` instead), in the order the planner tests them. */
export type BoxFeature = 'lean' | 'round tenon' | 'tenon' | 'mortises' | 'miter slots' | 'miter keys';
const FEATURE_WORDS: Record<BoxFeature, string> = {
  lean: 'a lean', 'round tenon': 'a round tenon', tenon: 'a tenon', mortises: 'mortises', 'miter slots': 'spline slots', 'miter keys': 'miter keys',
};
export const boxPlainStock = (part: string, f: BoxFeature) => `${part} has ${FEATURE_WORDS[f]} — box joints work on plain stock for now.`;
/** Box joints and dovetails on one part (fu 503, mixed corner joints spec R1): an end that already holds dovetails (the biscuit
 *  slot sentence's form, `faceSlotsOnJointEnd`). */
export const boxOnDovetailEnd = (part: string, d: Dimension, end: CutFrom) =>
  `${part} has dovetails in its ${d} ${end} ${FACE_NOUN[d]}, where the box joints go — remove them first.`;
/** R2: the part is dovetailed on another dimension (a three-way corner; `boxThreeWay`'s form). */
export const boxDovetailsTwoEdges = (part: string) => `${part} would be box-jointed and dovetailed on two different edges — that isn't supported yet.`;
/** R4: the part's stored dovetail lips run along its edges (`carriesJLips`). */
export const boxBesideEdgeLips = (part: string) =>
  `${part}'s dovetail lips run along its edges, so box joints can't go on its other end — Dovetail the corners again with Lip edges ${DOVETAIL_LIP_EDGES_ENDS} first.`;
/** A part reached through a mirrored instance (spec §6). */
export const boxMirrored = (part: string) => `Box joints can't reach a part inside a mirrored copy yet: ${part}.`;
/** The users of one Shape would need different joints (spec §6). */
export const boxLinkedDisagree = (parts: readonly string[]) => `These linked parts would need different box joints: ${parts.join(', ')}.`;
/** The written result would no longer keep a Shape's users on one Shape (plan Spec difference 3 revised). */
export const boxLinkSplit = (parts: readonly string[]) => `Box joints can't keep these linked parts linked: ${parts.join(', ')}. Unlink them first.`;
/** A finger width that is not more than zero. */
export const BOX_WIDTH_POSITIVE = 'A finger width must be more than zero.';

/** `<N> fingers, <w> wide (one odd finger <x>)`, the parenthesis dropped when `odd === width` (a PLANNED layout: exact). */
const layoutWords = (l: FingerLayout, units: Units) =>
  `${l.count} fingers, ${formatLength(l.width, units)} wide${l.odd === l.width ? '' : ` (one odd finger ${formatLength(l.odd, units)})`}`;

/** The success note's jointed line(s) (spec §4): one line when every corner shares one layout, else a heading and one
 *  line per corner, `pairs` naming each corner's two parts. */
export function boxJointedLines(layouts: readonly FingerLayout[], pairs: readonly (readonly [string, string])[], units: Units): string[] {
  const n = layouts.length;
  const same = layouts.every((l) => l.count === layouts[0]!.count && l.width === layouts[0]!.width && l.odd === layouts[0]!.odd);
  if (same) return [`Jointed ${n} ${n === 1 ? 'corner' : 'corners'}: ${layoutWords(layouts[0]!, units)}.`];
  return [`Jointed ${n} corners:`, ...layouts.map((l, i) => `${pairs[i]![0]} and ${pairs[i]![1]}: ${layoutWords(l, units)}.`)];
}

/**
 * The cut list's and diagram's line for a recognised finger set (spec, Amended 2026-10-27): `Box joint — <N> fingers <w>
 * wide (one odd finger <x> at the <J> <oddEnd> edge), <d> deep, at the <dim> <end> end; this part has a <finger | notch> at
 * the <J> <start> edge.`, `J` the part's own joint-line dimension and the start edge the end opposite the odd finger. With
 * no odd finger the parenthesis is dropped and the start edge is `J`'s max (a part-local convention). Part-local words
 * only, never world ones (the recogniser reports nothing world-relative).
 *
 * A set with a `span` (uneven-corners spec §4.4, §5.1: the taller part, plain wood beyond the joint) reads on the span, so
 * its edges are the SPAN's, never the part's (the part's edges are plain wood): `, over the <J> from <x> to <y> (plain wood
 * beyond)` follows the end, before the `;`, and each edge reads `… edge of the span`. A set without one is
 * byte for byte as before.
 */
export function fingerSetLine(set: FingerSet, units: Units): string {
  const { count, width, odd } = set.layout;
  const J = positionAxisOf(set.dim, 'thickness');
  const edge = (e: CutFrom) => `${J} ${e} edge${set.span ? ' of the span' : ''}`;
  const oddWords = set.oddEnd === null ? '' : ` (one odd finger ${formatLength(odd, units)} at the ${edge(set.oddEnd)})`;
  const start = set.oddEnd === 'max' ? 'min' : 'max';
  const finger = start === 'min' ? set.fingerAtMin : fingerAtMaxOf(count, set.fingerAtMin);
  const over = set.span
    ? `, over the ${J} from ${formatLength(set.span[0], units)} to ${formatLength(set.span[1], units)} (plain wood beyond);`
    : ';';
  return `Box joint — ${count} fingers ${formatLength(width, units)} wide${oddWords}, ${formatLength(set.depth, units)} deep, `
    + `at the ${set.dim} ${set.end} end${over} this part has a ${finger ? 'finger' : 'notch'} at the ${edge(start)}.`;
}

/** A finger set cut for a partner that has since changed thickness (fu 980; `boxJointMisfits`): named by its partner, its stored
 *  depth, the partner's thickness now, and the finger width to give Box joint again (copy review fu 987, the user's picks: the
 *  partner names the end, since the Cuts list shows the notches only as cut rows; the width, since the section's Finger width
 *  defaults from the thinnest selected part and would change this corner's layout). Past the partner, the end runs past it and
 *  they must be brought back together first. Fu 985's dovetail form. */
export const boxJointMisfitNote = (m: BoxJointMisfit, partnerName: string, units: Units): string => {
  const L = (x: number) => formatLength(x, units);
  const head = `The box joint with ${partnerName} is ${L(m.stored)} deep, but ${partnerName} is now ${L(m.wanted)} thick`;
  const again = `select both parts and Box joint them again with ${L(m.width)} fingers.`;
  // The second route (fu 988, as `dovetailMisfitNote`): Box joint moves the partner out itself when it is selected with every part
  // at its corners (fu 982 (a)), unless it refuses; moving it by hand always works, so it stays first.
  return m.pastPartner
    ? `${head} and this end runs past it — move ${partnerName} to meet this end, then ${again}`
      + ` Or select ${partnerName} with every part at its corners and Box joint them again with ${L(m.width)} fingers, which moves it out.`
    : `${head} — ${again}`;
};

/** A finger set nothing meets (fu 979; `boxJointOrphans`), named by its end (the Cuts list shows its notches only as cut rows).
 *  Worded as `dovetailOrphanNote` (fu 990): the cause for either part; deleting the notches always offered, and on a copy or a
 *  linked part (`shared`) what deleting them reaches. No lengths. Copy review fu 990 (Claude's call, delegated). */
export const boxJointOrphanNote = (o: BoxJointOrphan, shared: boolean): string =>
  `Nothing meets the box joint at the ${o.dim} ${o.end} end now: ${ORPHAN_CAUSE} Move them back together, or delete its notches below`
  + (shared
    ? ': they are shared with other parts (copies or linked parts), so deleting them takes them off those too.'
    : '.');

/** The cut-list warning for orphaned box joints (fu 979), as `dovetailOrphanWarning`. Copy review fu 990. */
export const boxJointOrphanWarning = (parts: readonly string[]): string =>
  `Box joints with nothing to meet: ${joinNames(parts)}. The part each was cut to meet has been deleted, or one of the two has been `
  + 'moved; their lines and diagram notes below still show the joint — move them back together or delete the notches before cutting.';

/** The cut-list warning (fu 980; `dovetailMisfitWarning`'s form, fu 985): the stale parts first, grouped by partner; a group
 *  whose ends now run past its partner (`past`) says to move the partner first, because Box joint cannot find that corner yet.
 *  No lengths. Box joints print their depth in the setup line and the diagram's finger note (no bench drawing). Kept as
 *  drafted by the copy review (fu 987). */
export const boxJointMisfitWarning = (groups: readonly { partner: string; parts: readonly string[]; past: boolean }[]): string =>
  `Box joints out of date: ${groups.map((g) => `${joinNames(g.parts)} (at ${g.partner}${
    g.past ? ` — move ${g.partner} to meet their ends first` : ''})`).join(', ')
  }. Their lines and diagram notes below show the old depth — box joint those corners again before cutting.`;

/** Add joinery's skip (or refusal) reason for a site whose recipe would resize, trim or move a part with any
 *  recognised finger set, at whatever end or axis (spec §7; a pocket INTO one stays allowed). */
export const boxJointedLeftAlone = (part: string) => `${part} has box joints, so joinery leaves its size and place alone`;

/** Refine's refusal when reading a joined project's other joints back would change a part's box joints (spec §7). */
export const boxJointsThroughJoints = (part: string) => `Refine can't yet keep box joints on a part with other joints too: ${part}.`;
/** A joined Refine's `notJoined` reason when the re-join would change a kept part: a box-jointed one, or any part of a kept box-jointed assembly (spec §7, inv 41). */
export const boxJointJoinChanged = (part: string) => `Joinery would have changed ${part}, which Refine keeps as it is for its box joints, so the design comes back unjoined.`;

/** The panel section's copy (spec §4). */
export const BOX_HEADING = 'Box joints';
export const BOX_FIELD_WIDTH = 'Finger width';
export const BOX_SWAP = 'Swap fingers';
export const BOX_BUTTON = 'Box joint the corners';
