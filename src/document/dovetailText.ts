import type { DovetailFault, DovetailMisfit } from './dovetails';
import type { Board, CutFrom, Dimension, Dovetail } from './types';
import { DOVETAIL_COUNT_MAX, carriesJLips, dovetailJLips, dovetailSpan, dovetailTailWidth, jointLineOf } from './dovetailModel';
import { formatLength, type Units } from '../units/length';
import type { ClearKind } from './jointClear';
import { CLEAR_WORDS, joinNames, ORPHAN_CAUSE, overlapSubject, type OverlapKind } from './cornerText';
import { FACE_NOUN } from './biscuitText';

/**
 * The through dovetails' copy (dovetails spec §3, §4, §6, §7; plan Global Constraints, verbatim): the ONE home of every
 * sentence the planner returns, the fault notes and the panel's labels. The sentences dovetails share with box joints
 * live in `cornerText.ts` and are re-exported here, never redefined. The cut-list line is `dovetailLine`; the bench
 * drawing's words are the `BENCH_` constants at the end (Task 7). The layout is read from the LEAF `dovetailModel.ts`, never
 * from `dovetails.ts` (whose copy table is built from this module at load: an import back would be a cycle). A slope reads `1:<s>`, `s` printed by `String(s)`.
 */

/** The corner planner's shared sentences (`cornerText.ts`): no corner, a selected part in no corner, different heights
 *  along the joint, one end in two corners, different containers, a Shape mate not jointed at the matching end, the
 *  length line, the height line, and (uneven corners spec §3.1, §5.3) the staggered sentence and the plain-wood line. */
export {
  NO_CORNER as DOVETAIL_NO_CORNER, cornerIgnored as dovetailIgnored, cornerHeights as dovetailHeights,
  cornerTwoCorners as dovetailTwoCorners, cornerContainers as dovetailContainers, cornerLinkedMate as dovetailLinkedMate,
  cornerLengthLine as dovetailLengthLine, cornerHeightLine as dovetailHeightLine, cornerStaggered as dovetailStaggered,
  cornerPlainLine as dovetailPlainLine,
} from './cornerText';

/** The slope as the user reads it: `1:8`. */
export const slopeText = (s: number) => `1:${String(s)}`;

/** A part jointed at ends of two different dimensions (no three-way corners). */
export const dovetailThreeWay = (part: string) => `${part} would be dovetailed on two different edges — that isn't supported yet.`;
/** A cut in a dovetailed end's corner region that does not run through it. */
export const dovetailCutInTheWay = (part: string) => `${part} has a cut where the dovetails go — remove it first.`;
/** A hole row touching a dovetailed end's corner region. */
export const dovetailHoleInTheWay = (part: string) => `${part} has a hole where the dovetails go — move or remove it first.`;
/** An angle cut, curve, edge profile or band not clear of a dovetailed end's corner region, less a half-blind or lipped
 *  front's show-face slab (joints on featured parts spec §4.1; `jointClear.ts` `notClear`; copy draft, copy review owed). */
export const dovetailFeatureInTheWay = (part: string, f: ClearKind) => `${part} has ${CLEAR_WORDS[f]} where the dovetails go — move or remove it first.`;
/** What a part may not carry yet (spec §3.6; joints on featured parts spec §4.1: angle cuts, curves, profiles and bands are
 *  judged by `dovetailFeatureInTheWay` instead), in the order the planner tests them. */
export type DovetailFeature = 'lean' | 'round tenon' | 'tenon' | 'mortises' | 'miter slots' | 'miter keys';
const FEATURE_WORDS: Record<DovetailFeature, string> = {
  lean: 'a lean', 'round tenon': 'a round tenon', tenon: 'a tenon', mortises: 'mortises', 'miter slots': 'spline slots', 'miter keys': 'miter keys',
};
export const dovetailPlainStock = (part: string, f: DovetailFeature) => `${part} has ${FEATURE_WORDS[f]} — dovetails work on plain stock for now.`;
/** Box joints and dovetails on one part (fu 503, mixed corner joints spec R1): an end that already holds box joints. */
export const dovetailOnBoxEnd = (part: string, d: Dimension, end: CutFrom) =>
  `${part} has box joints in its ${d} ${end} ${FACE_NOUN[d]}, where the dovetails go — remove them first.`;
/** R2: the part is box-jointed on another dimension (a three-way corner; `dovetailThreeWay`'s form). */
export const dovetailBoxTwoEdges = (part: string) => `${part} would be dovetailed and box-jointed on two different edges — that isn't supported yet.`;
/** R3: a lipped corner's J move (lips along the edges) on a part with box joints. */
export const dovetailLipsBesideBox = (part: string) =>
  `${part} has box joints, so its lips can't run along its edges — choose Lip edges ${DOVETAIL_LIP_EDGES_ENDS}, or remove the box joints first.`;
/** The post-condition (spec §3): a box-joint corner that paired before the plan no longer pairs after it. */
export const dovetailPartsBoxJoints = (part: string, mate: string) => `Dovetails here would part ${part}'s box joints from ${mate} — that isn't supported yet.`;
/** A part reached through a mirrored instance. */
export const dovetailMirrored = (part: string) => `Dovetails can't reach a part inside a mirrored copy yet: ${part}.`;
/** The users of one Shape would need different dovetails. */
export const dovetailLinkedDisagree = (parts: readonly string[]) => `These linked parts would need different dovetails: ${parts.join(', ')}.`;
/** The written result would no longer keep a Shape's users on one Shape. */
export const dovetailLinkSplit = (parts: readonly string[]) => `Dovetails can't keep these linked parts linked: ${parts.join(', ')}. Unlink them first.`;
/** A typed slope outside 1:4 to 1:12. */
export const DOVETAIL_SLOPE_RANGE = 'A slope must be between 1:4 and 1:12.';
/** A typed tail count that is not a whole number from 1 to DOVETAIL_COUNT_MAX (the bound: final review, 2026-10-27). */
export const DOVETAIL_COUNT_WHOLE = `A tail count must be a whole number from 1 to ${DOVETAIL_COUNT_MAX}.`;
/** The word after a count of tails: `1 tail`, `2 tails` (final review, 2026-10-27: every printed count reads through it). */
export const tailWord = (n: number) => (n === 1 ? 'tail' : 'tails');
/** A corner whose `count` tails (the count that failed) fault on either part (spec §3.2). At one tail (Auto bottomed out,
 *  or a typed 1) fewer is no advice: the even-one-tail sentence (final review, 2026-10-27). */
export const dovetailTooNarrow = (a: string, b: string, count: number, slope: number) => (count === 1
  ? `${a} and ${b} are too narrow for even one tail at ${slopeText(slope)} — try a shallower slope or a wider part.`
  : `${a} and ${b} are too narrow for ${count} ${tailWord(count)} at ${slopeText(slope)} — try fewer tails.`);

/** A half-blind corner whose lap (typed, kept or Auto) is not strictly inside the pin part's thickness (half-blind spec §3.2,
 *  §4): refused before any end moves, naming the pin part. */
export const dovetailTooThin = (part: string, lap: number, units: Units) => `${part} is too thin for a ${formatLength(lap, units)} lap.`;

/** A part whose lipped corners would end up with different lips, laps or lip edges (lipped fronts spec §4; copy review
 *  2026-11-01): refused before any change, naming the part (its other lipped corner may be outside the selection). */
export const dovetailLipsDisagree = (part: string) =>
  `${part}'s lipped corners must have the same lip, lap and lip edges; select both of its corners and run them together.`;
/** A part whose lipped corners would lap OPPOSITE faces of it (code review R11, F3; the user's ruling 2026-11-24): a Z-shaped
 *  front, one part behind it and one in front. Refused before any change, naming the part (copy review 2026-11-30, fu 882). */
export const dovetailLipsFacing = (part: string) =>
  `${part}'s lipped corners must both lap the same face of it; here one corner laps its front face and the other its back.`;
/** Swap on a lipped corner (lipped fronts spec §4; copy review 2026-11-01): the part with the stored lip would take the
 *  tails. */
export const dovetailSwapLip = (part: string) =>
  `${part} has a lip, so it must keep the pins; to swap, run Half-blind first to take the lip off.`;

/** `Ends and top` on a corner whose joint line is not world Y (lipped fronts spec §3.5; copy review 2026-11-01), naming the
 *  pin part. */
export const dovetailTopNotUp = (part: string) =>
  `${part} has no top edge at this corner (the joint line isn't upright); choose All round or Ends only.`;
/** A part that would carry J lips beside a dovetail that is not a lipped pins entry (lipped fronts spec §3.5; copy review
 *  2026-11-01: it reads right both to someone adding a lip and to someone taking one off at one corner). */
export const dovetailLipMixing = (part: string) =>
  `${part} is lipped along its edges, so its dovetailed ends must all be lipped or none; select both of its corners to change them together.`;

/** A half-blind or lipped corner on an uneven corner whose TAILS part is the taller one (uneven corners spec §3.4, Global
 *  Constraints, verbatim; copy reviewed, fu 653): its plain wood would end `lap` short of the corner. Swap is the fix. */
export const dovetailTailsTaller = (tails: string, pins: string) =>
  `${tails} is taller than ${pins}, and a half-blind corner needs the pins on the taller part; try Swap tails and pins.`;
/** The same on a re-plan of a STORED lipped corner, where Swap itself refuses (`dovetailSwapLip`): through first. */
export const dovetailTailsTallerLipped = (tails: string, pins: string) =>
  `${tails} is taller than ${pins}, and a half-blind corner needs the pins on the taller part; make the corner Through first, then use Swap tails and pins.`;
/** New lips on the top or bottom (`lipEdges`) of a pin part taller than the tail part (uneven corners spec §3.5, Global
 *  Constraints, verbatim; copy reviewed, fu 653): step 4b would trim the overhang. */
export const dovetailLipsOnTaller = (pins: string, tails: string) =>
  `${pins} stands past ${tails} along the joint; for lips on its top or bottom, make it ${tails}'s height first, or choose Ends only.`;
/** A pin part with STORED J lips on an uneven corner, whatever the Joint (uneven corners spec §3.5, the plan's own sentence;
 *  copy reviewed, fu 653): every Joint would give step 4b a move that cuts the overhang off. */
export const dovetailStoredLipsUneven = (pins: string, tails: string) =>
  `${pins} has lips on its top or bottom, so it must be exactly ${tails}'s height plus its lips; make the heights match that first.`;

/** Where a lipped corner's lips are, in WORLD terms (+Y is top; lipped fronts spec §4, Global Constraints): `below`/`above`
 *  whether the pin part's world J faces below and above carry a lip, and `vertical` whether the joint line is world Y.
 *  ONE edge on a joint line that is not world Y (a top-lipped part since laid on its side, re-planned with `As they are`)
 *  fits none of the four ruled phrases: it reads `on the ends and one edge` (Task 9's wording, kept by the copy review 2026-11-01). */
export function lipWhere(below: boolean, above: boolean, vertical: boolean): string {
  if (below && above) return 'all round';
  if (!below && !above) return 'on the ends';
  if (!vertical) return 'on the ends and one edge';
  return above ? 'on the ends and top' : 'on the ends and bottom';
}

/** A planned dovetail that would fault anything but `narrow` (the count handles that): the part is too short along its run
 *  for its dovetails (one deeper than the part, or two meeting). Wording ruled 2026-10-27 (Task 4 fix). */
export const dovetailTooShort = (part: string) => `${part} is too short for its dovetails.`;

/** One corner's planned numbers, as the success note reads them: the count, the slope and, on a half-blind corner, the lap
 *  (absent or null: through); on a lipped corner also the lip (absent or null: not lipped) and where the lips are
 *  (`where`, world words; absent: `on the ends`, the only answer before chunk 2). */
export interface DovetailedLayout { count: number; slope: number; lap?: number | null; lip?: number | null; where?: string }
const layoutWords = (l: DovetailedLayout) => `${l.count} ${tailWord(l.count)}, ${slopeText(l.slope)}`;
const lapOf = (l: DovetailedLayout) => l.lap ?? null;
const lipOf = (l: DovetailedLayout) => l.lip ?? null;
const whereOf = (l: DovetailedLayout) => l.where ?? 'on the ends';

/** The success note's dovetailed line(s) (spec §4; half-blind spec §4; lipped fronts spec §4): one line when every corner
 *  shares one layout (count, slope, lap, lip and where), else a heading and one line per corner, `pairs` naming each
 *  corner's two parts. A through layout reads as before, byte for byte; a half-blind one names the kind and the lap; a
 *  lipped one (a lap AND a lip) names `lipped half-blind`, the lap, the lip and where (`formatLength` with `units`, which
 *  a layout with a lap requires: there is no default to fall back on). */
export function dovetailedLines(
  layouts: readonly DovetailedLayout[], pairs: readonly (readonly [string, string])[], units?: Units,
): string[] {
  const len = (v: number) => {
    if (units === undefined) throw new Error('dovetailedLines: a half-blind layout needs the units');
    return formatLength(v, units);
  };
  const lapText = (lap: number) => `${len(lap)} lap`;
  const lipText = (l: DovetailedLayout, lip: number) => `${len(lip)} lip ${whereOf(l)}`;
  const n = layouts.length;
  const first = layouts[0]!;
  const same = layouts.every((l) => l.count === first.count && l.slope === first.slope && lapOf(l) === lapOf(first)
    && lipOf(l) === lipOf(first) && (lipOf(l) === null || whereOf(l) === whereOf(first)));
  if (same) {
    const lap = lapOf(first);
    const lip = lipOf(first);
    const corners = `${n} ${n === 1 ? 'corner' : 'corners'}`;
    if (lap === null) return [`Dovetailed ${corners}: ${layoutWords(first)}.`];
    return [lip === null
      ? `Dovetailed ${corners}, half-blind: ${layoutWords(first)}, ${lapText(lap)}.`
      : `Dovetailed ${corners}, lipped half-blind: ${layoutWords(first)}, ${lapText(lap)}, ${lipText(first, lip)}.`];
  }
  return [`Dovetailed ${n} corners:`, ...layouts.map((l, i) => {
    const lap = lapOf(l);
    const lip = lipOf(l);
    const kind = lap === null ? '' : lip === null ? `, half-blind, ${lapText(lap)}` : `, lipped half-blind, ${lapText(lap)}, ${lipText(l, lip)}`;
    return `${pairs[i]![0]} and ${pairs[i]![1]}: ${layoutWords(l)}${kind}.`;
  })];
}
/** The success note's line naming the parts that took the tails (spec §3.3). */
export const dovetailTailsOn = (parts: readonly string[]) => `Tails on ${parts.join(', ')}.`;

/** Another feature added to a dovetailed part. */
export const dovetailRemoveFirst = (part: string) => `${part} has dovetails — remove them first.`;
/** A cut, hole, angle cut, curve, edge profile or band reaching a dovetailed end. */
export const dovetailMoveClear = (part: string) => `${part} has dovetails at that end — keep other features clear of the joint.`;
/** A feature a LATER edit (a resize, a stretch) brought into a dovetailed end's zone: KEPT, and noted in the part's Dovetails
 *  section (joints on featured parts spec §4.2; `jointOverlap.ts`; copy review 2026-11-30, fu 659: `n` of one kind is one count line). A J strip's is its lipped
 *  entry's `dim` and `end`. */
export const dovetailOverlapNote = (f: OverlapKind, dim: Dimension, end: CutFrom, n = 1) => `${overlapSubject(f, n)} the dovetails at the ${dim} ${end} end.`;
/** Add joinery's skip (or refusal) reason for a site that would resize, trim or move a dovetailed part (spec §7). */
export const dovetailedLeftAlone = (part: string) => `${part} has dovetails, so joinery leaves its size and place alone`;
/** Refine's refusal when a kept assembly with dovetails (and no box joints) has a part linked outside it (spec §7; the
 *  box-joint sentence stays beside its decider, `leanKeep.ts`). */
export const dovetailedAssemblyLinked = (part: string) =>
  `Refine can't keep an assembly with dovetails whose parts are linked to parts outside it — Unlink first: ${part}.`;
/** The same for a kept assembly with box joints AND dovetails. */
export const mixedAssemblyLinked = (part: string) =>
  `Refine can't keep an assembly with box joints and dovetails whose parts are linked to parts outside it — Unlink first: ${part}.`;
/** Refine's kept why-word (spec §7). */
export const DOVETAIL_KEPT_WHY = 'has dovetails';
/** A joined Refine's `notJoined` reason when the re-join would change a kept part whose only kept kind is dovetails. */
export const dovetailJoinChanged = (part: string) => `Joinery would have changed ${part}, which Refine keeps as it is for its dovetails, so the design comes back unjoined.`;

/** The single-part section's note for a stored dovetail that faults (spec §3.5): one reason per fault. */
const FAULT_REASONS: Record<DovetailFault, string> = {
  narrow: 'a tail is narrower than a pin',
  count: "the tail count isn't a whole number, 1 or more",
  slope: 'the slope is outside 1:4 to 1:12',
  depth: 'the part is too short for it',
  lap: 'the lap is too thick for the part',
  lip: "the lips disagree with the part's other dovetails or leave no room for the joint",
  plain: "the plain wood doesn't fit the part",
};
export const dovetailFaultText = (f: DovetailFault) => `This dovetail no longer fits: ${FAULT_REASONS[f]}.`;

/** The panel's copy (spec §4): the multi-part section, then the single-part section. */
export const DOVETAIL_HEADING = 'Dovetails';
export const DOVETAIL_FIELD_SLOPE = 'Slope';
export const DOVETAIL_SLOPE_PREFIX = '1 :';
export const DOVETAIL_FIELD_TAILS = 'Tails';
export const DOVETAIL_TAILS_PLACEHOLDER = 'Auto';
export const DOVETAIL_SWAP = 'Swap tails and pins';
export const DOVETAIL_FIELD_JOINT = 'Joint';
export const DOVETAIL_JOINT_KEEP = 'As they are';
export const DOVETAIL_JOINT_THROUGH = 'Through';
export const DOVETAIL_JOINT_HALF_BLIND = 'Half-blind';
export const DOVETAIL_JOINT_LIPPED = 'Lipped';
export const DOVETAIL_FIELD_LAP = 'Lap';
export const DOVETAIL_FIELD_LIP = 'Lip';
/** A typed lap that is not a length more than 0 (half-blind spec §4): the Lap field's parse error, and the planner's answer
 *  to a typed lap of 0, below 0 or NaN (a lap at or past the pin part's thickness is `dovetailTooThin`). */
export const DOVETAIL_LAP_PARSE = 'A lap must be a length more than 0.';
/** A typed lip that is not a length more than 0 (lipped fronts spec §3.2, §4, Global Constraints, verbatim): the Lip field's
 *  parse error, and the planner's answer to a typed lip of 0, below 0 or NaN on a lipped corner. */
export const DOVETAIL_FIELD_LIP_EDGES = 'Lip edges';
export const DOVETAIL_LIP_EDGES_TOP = 'Ends and top';
export const DOVETAIL_LIP_EDGES_ALL = 'All round';
export const DOVETAIL_LIP_EDGES_ENDS = 'Ends only';
export const DOVETAIL_LIP_PARSE = 'A lip must be a length more than 0.';
export const DOVETAIL_BUTTON = 'Dovetail the corners';
export const DOVETAIL_REMOVE = 'Remove';
/** Under a dovetail's Remove when it reaches other parts (fu 504: Remove takes the JOINT, `dovetailPartners`): the parts whose
 *  dovetail goes with it, by display name, in board order. Never shown when it reaches none (an orphan, or no stored partner). */
export const dovetailRemoveReach = (parts: readonly string[]): string =>
  `${DOVETAIL_REMOVE} takes the whole joint: the ${parts.length === 1 ? 'dovetail' : 'dovetails'} on ${joinNames(parts)} ${parts.length === 1 ? 'goes' : 'go'} too.`;

/**
 * A stored dovetail's cut-list line (spec §5.1, Global Constraints, verbatim): the count, the slope `1:<s>`, the pin at the
 * narrow end, the depth, the end; then the tails part's tail width at the end (`Te` from the ONE layout, on the part's own
 * joint line) or the pins part's narrow thickness face. Lengths through `formatLength` with the document's units (inv 52).
 */
export function dovetailLine(b: Pick<Board, 'length' | 'width' | 'thickness' | 'dovetails'>, d: Dovetail, units: Units): string {
  // Half-blind (half-blind spec §5.1, Global Constraints, verbatim; copy reviewed, fu 653): the same numbers under the
  // `Half-blind` head, and the pins part's clause names the lap. One head, one tails clause for both kinds; an absent `lap`
  // (through) reads byte for byte as before.
  // Lipped (lipped fronts spec §5): a `lip` (only ever alongside a `lap`, on BOTH entries) swaps the head; the tails clause
  // is shared, and the pins part adds the lip and its rabbet (`thickness − lap` deep, derived, on the inside face).
  // Uneven corners (uneven corners spec §5.1, Global Constraints, verbatim; copy reviewed, fu 653): an entry with plain margins
  // (Hi's, either role) names its plain wood before the final period, on the part's own J; an entry without reads as before.
  const J = jointLineOf(d.dim);
  const plain = d.plainMin !== undefined && d.plainMax !== undefined
    ? `; ${formatLength(d.plainMin, units)} plain at its ${J} min edge and ${formatLength(d.plainMax, units)} at its ${J} max edge`
    : d.plainMin !== undefined ? `; ${formatLength(d.plainMin, units)} plain at its ${J} min edge`
      : d.plainMax !== undefined ? `; ${formatLength(d.plainMax, units)} plain at its ${J} max edge` : '';
  const kind = d.lap === undefined ? 'Through' : d.lip === undefined ? 'Half-blind' : 'Lipped half-blind';
  const head = `${kind} dovetails — ${d.count} ${tailWord(d.count)}, ${slopeText(d.slope)}, pins ${formatLength(d.pin, units)} at the narrow end, `
    + `${formatLength(d.depth, units)} deep, at the ${d.dim} ${d.end} end`;
  if (d.role === 'tails') {
    // `H` is the ONE J span's length (`dovetailSpan`; `b[J]` exactly on a part without J lips, lipped fronts spec §3.5).
    const [j0, j1] = dovetailSpan(b, d);
    const Te = dovetailTailWidth(j1 - j0, d.count, d.pin);
    return `${head}; this part has the tails, each ${formatLength(Te, units)} wide at the end${plain}.`;
  }
  if (d.lap === undefined) return `${head}; this part has the pins, their narrow ends on its thickness ${d.outside} face${plain}.`;
  const lapped = `${head}; this part has the pins, their narrow ends behind a ${formatLength(d.lap, units)} lap on its thickness ${d.outside} face`;
  if (d.lip === undefined) return `${lapped}${plain}.`;
  const inside = d.outside === 'max' ? 'min' : 'max';
  // `<edges>` (lipped fronts spec §5.1): '' for ends only; else the J lips of a pins entry that SHARES the part's J lips
  // (the source and its agreeing twin, `dovetailSpan`'s test), named on the part's own J (`jointLineOf`).
  const src = b.dovetails?.find(carriesJLips);
  const shares = src !== undefined && d.dim === src.dim && d.lip === src.lip && d.lap === src.lap && d.lipEdges === src.lipEdges;
  const lips = shares ? dovetailJLips(b) : { min: 0, max: 0 };
  const edges = lips.min > 0 && lips.max > 0 ? ` and along both ${J} edges`
    : lips.min > 0 ? ` and along its ${J} min edge` : lips.max > 0 ? ` and along its ${J} max edge` : '';
  return `${lapped}; a ${formatLength(d.lip, units)} lip past the joint, rabbeted ${formatLength(b.thickness - d.lap, units)} deep on its thickness ${inside} face at this end${edges}${plain}.`;
}

/** The bench drawings' words (spec §5.2, Global Constraints; built in `dovetailBench.ts`, measured there as labels, inv 19).
 *  ASCII only, so `labelWidth`'s monospace arithmetic holds without a browser measurement. */
export const BENCH_OUTSIDE_FACE = 'outside face';
export const BENCH_INSIDE_FACE = 'inside face';
export const BENCH_BOTH_ENDS = 'both ends';
/** Figure A's dashed baseline, with the depth it sits at: `baseline 3/4"`. */
export const benchBaseline = (depth: string) => `baseline ${depth}`;
/** Figure A's end note for a layout on ONE end (two equal ends read `both ends`): `length max end`. New copy (Task 7). */
export const benchEnd = (dim: Dovetail['dim'], end: Dovetail['end']) => `${dim} ${end} end`;
/** Figure B's lap on a half-blind bench (half-blind spec §5.2, Global Constraints): `lap 1/4"`. */
export const benchLap = (lap: string) => `lap ${lap}`;
/** The bench's stations line (fu 515, the user's pick): every tick's distance from the board's left edge (J's min) in order,
 *  each rounded ONCE, so the last is the joint's far edge exactly — the span chain's values are each rounded on their own and
 *  may not sum to `H`. An HTML note under figure A (not measured; CSS wraps it). Copy draft. */
export const benchStations = (marks: readonly string[]) => `Marks from the left edge: ${marks.join(', ')}`;
/** The two figures' captions (HTML, not measured). Copy review owed with fu 491's. */
export const BENCH_TAIL_HEADING = "Dovetails — the tail board's face";
export const BENCH_PIN_HEADING = "Dovetails — the pin board's end grain";

/** A dovetail cut for a partner that has since changed thickness (fu 514; `dovetailMisfits`): the stored depth, the partner's
 *  name, and what it now wants (its thickness, or for a half-blind or lipped corner the depth it takes, with its lap); past the
 *  partner, the end runs past it and they must be brought back together first. Copy draft, copy review owed. */
export const dovetailMisfitNote = (m: DovetailMisfit, partnerName: string, units: Units): string => {
  const L = (x: number) => formatLength(x, units);
  // Copy review fu 985 (the user's picks): the dovetail's own depth first, as its line above says it; a lap form shows the
  // partner's thickness so the wanted depth can be checked by hand.
  const fit = m.lap === null
    ? `${partnerName} is now ${L(m.wanted)} thick`
    : `${partnerName} now takes ${L(m.wanted)} (${L(m.wanted + m.lap)} less its ${L(m.lap)} lap)`;
  const head = `This dovetail is ${L(m.stored)} deep, but ${fit}`;
  // `pastPartner` (fu 514, final review C1): the end runs past the thinned partner. Moving it back by hand always works; Dovetail
  // moves it out itself when the partner is selected with every part at its corners (fu 982 (a)), unless it refuses, so that
  // route is offered SECOND (fu 988, the user's pick: panel notes only, the cut-list warning unchanged).
  return m.pastPartner
    ? `${head} and this end runs past it — move ${partnerName} to meet this end, then select both parts and Dovetail them again.`
      + ` Or select ${partnerName} with every part at its corners and Dovetail them again, which moves it out.`
    : `${head} — select both parts and Dovetail them again.`;
};

/** A dovetail nothing meets (fu 979; `dovetailOrphans`): its partner was deleted, or one of the two moved. The cause is worded
 *  for either part (fu 990: the note shows on the part that moved as well as on the one left behind). Remove is always offered; on
 *  a copy or a linked part (`shared`) the note says Remove takes it off the others too (fu 990: right when every sharer is
 *  orphaned, a cost to weigh when not). No lengths. Copy review fu 990 (Claude's call, delegated). */
export const dovetailOrphanNote = (shared: boolean): string =>
  `Nothing meets this dovetail now: ${ORPHAN_CAUSE} Move them back together, or ${DOVETAIL_REMOVE} the dovetail`
  + (shared
    ? `: it is shared with other parts (copies or linked parts), so ${DOVETAIL_REMOVE} takes it off them too, and off any part they meet.`
    : '.');

/** The cut-list warning for orphaned dovetails (fu 979): the parts, by path name, first-seen order. Copy review fu 990. */
export const dovetailOrphanWarning = (parts: readonly string[]): string =>
  `Dovetails with nothing to meet: ${joinNames(parts)}. The part each was cut to meet has been deleted, or one of the two has been `
  + 'moved; their lines and bench drawings below still show the joint — move them back together or remove the dovetail before cutting.';

/** The cut-list warning (fu 514; copy review fu 985): the stale parts first, grouped by partner; a group whose ends now run
 *  past its partner (`past`) says to move the partner first, because Dovetail cannot find that corner yet. No lengths. */
export const dovetailMisfitWarning = (groups: readonly { partner: string; parts: readonly string[]; past: boolean }[]): string =>
  `Dovetails out of date: ${groups.map((g) => `${joinNames(g.parts)} (at ${g.partner}${
    g.past ? ` — move ${g.partner} to meet their ends first` : ''})`).join(', ')
  }. Their lines and bench drawings below show the old depth — dovetail those corners again before cutting.`;
