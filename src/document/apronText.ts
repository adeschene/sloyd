import { formatLength, type Units } from '../units/length';
import { STRETCHER_CONTAINERS, stretcherOutOfReach, stretcherTurnedLeg } from './stretcherText';
import { holeLengthText } from './holeText';
import type { RectTenonFault } from './rectTenons';
import type { MortiseFault } from './mortises';
import type { DominoSize } from './types';
import { dominoName } from './looseTenonText';

/**
 * The aprons' copy (aprons spec §3, §4, §6; Global Constraints, verbatim): the ONE home of every new sentence. Lengths
 * through `units/length.ts` with the document's own units (inv 52). The sentences the feature reuses stay in their own
 * homes and are re-exported here under the apron's names, never copied: out of reach, containers and the turned leg
 * (stretcherText.ts); the leg bore fault's `<words>` are `socketFaultWords`'
 * (holeText.ts), and the bench depth of a bore entering through a cut face (`… deep from the end cut`) is `holeSizeText`'s
 * (holeText.ts, the ONE home of a hole's size text).
 */

/** The two legs' axis points at the apron's mid-height differ in both X and Z (or in neither), to 1e-6. */
export const APRON_NOT_SQUARE =
  "These legs aren't square to each other at that height — an apron must run straight along the front, back or sides.";
/** A corner of an end section misses the leg's entry face, or lies past one of its angle cuts (reused: stretchers'). */
export const apronOutOfReach = stretcherOutOfReach;
/** A diagonal apron (fu 679) whose centre line misses the leg's entry face: it meets the leg at or near its corner. */
export const apronAtCorner = (leg: string) => `The apron would meet ${leg} on its corner, where it can't be joined. Try a thicker leg, or legs closer to square with each other.`;
/** Add apron's note on a diagonal: a leg nudged out of line by accident gives one too, and nothing else on screen says so. */
export const apronAngleNote = (deg: number) => (deg < 0.05 ? 'These legs are a hair out of line with each other, so the apron is not quite square.' : `The apron runs ${deg.toFixed(1)}° off square.`);
/** Loose tenons on a diagonal apron: the loose planner joins only parts square to each other. */
export const APRON_LOOSE_ANGLED = "A loose tenon can't join an apron that runs at an angle — use dowels or a mortise and tenon.";
/** A round-edged tenon on a diagonal apron: its mortise would be tilted, which a round-ended one can't be (inv 67). */
export const APRON_ROUND_ANGLED = "A round-edged tenon can't join an apron that runs at an angle — square the tenon's edges to fit it.";
/** A through tenon on a diagonal apron: it would come out of the leg at an angle. */
export const apronThroughAngled = (leg: string) => `The apron meets ${leg} at an angle, so a through tenon can't come out flush — use a blind tenon there.`;
/** The two legs are not in one container (reused). */
export const APRON_CONTAINERS = STRETCHER_CONTAINERS;
/** A leg's placement chain crosses a mirrored instance. */
export const apronMirrored = (leg: string) => `An apron can't join a leg inside a mirrored copy yet: ${leg}.`;
/** A leg leaning TURNED with a non-zero twist (reused). */
export const apronTurnedLeg = stretcherTurnedLeg;
/** The stagger search finds no shift that keeps every dowel `d` clear of the apron's top and bottom faces. */
export const APRON_TOO_FEW = "These dowels don't fit in the apron's width — use fewer or smaller dowels.";
/** A leg's dowel bore with a hole fault (`holeFaults`); `words` are `socketFaultWords`'. */
export const apronLegBoreFaulted = (leg: string, words: string) =>
  `${leg}'s dowel holes would ${words} — choose a different height, or smaller dowels.`;
/** A leg bore past the ONE tilt bound (its own words, copy review fu 681: the stretchers' says "socket"). */
export const apronTooSteep = (leg: string) => `${leg}'s dowel holes would tilt past 45° — reduce the leg's lean.`;
/** One of the apron's OWN dowel bores with a hole fault (ruling C2; copy review fu 681: a height change does not help it). */
export const apronBoreFaulted = (apron: string, words: string) =>
  `${apron}'s dowel holes would ${words} — use shallower holes, or smaller dowels.`;
/** An end cut's across slope (`rise`) past 1. */
export const apronEndTooSteep = (leg: string) => `${leg}'s face is too steep for an apron's end cut.`;
/** The legs already hold another apron's dowels at that height (`apron` the holder's name). */
export const apronTaken = (apron: string) => `These legs already have an apron at that height: ${apron}.`;
/** A bore the planned dowel would enter but not be paired with. */
export const apronDifferentHoles = (leg: string) => `${leg} already has different holes there — remove them first.`;
/** One line per part that received the holes through its link (a Shape's other user, a definition's other placement). */
export const apronLinkNote = (part: string) => `${part} got these holes too, through its link.`;
/** Add apron's overlap note (fu 704: noted, never refused): the new apron's wood runs into `other`'s, as the design check
 *  decides it. Names only (the check's own sentence carries a model-facing length). Copy reviewed (fu 1005, 2026-12-10). */
export const apronOverlapNote = (apron: string, other: string) => `${apron} runs into ${other} — move one of them, or undo and add the apron at a different height.`;
/** Which way a tenoned apron's tenons are offset (its OUTSIDE face, apron tenons spec §4.2), named by the world direction:
 *  +Z front, −Z back, +X right, −X left (the stool's own names: Front right stands at +X, +Z). */
export type ApronSide = 'front' | 'back' | 'left' | 'right';
export const apronSide = (crossAxis: 0 | 2, sign: 1 | -1): ApronSide =>
  (crossAxis === 2 ? (sign > 0 ? 'front' : 'back') : (sign > 0 ? 'right' : 'left'));

/** What the readout prints of a found apron (a structural subset of `aprons.ts`' `FoundApron`, by its joint). */
export type ApronReadoutFields = { top: number } & (
  | { joint: 'dowels'; dowels: number; diameter: number; legDepth: number; apronDepth: number }
  | { joint: 'tenons'; tenonOffset: number; side: ApronSide;
    tenons: readonly [ReadoutTenon, ReadoutTenon];
    /** fu 755: each end's mortise is through (the `min` end's first), and its tenon carries wedge kerfs. */
    through: readonly [boolean, boolean]; wedged: readonly [boolean, boolean] }
  | { joint: 'loose'; looseEnds: readonly [LooseReadout, LooseReadout] });
/** One loose end as the readout says it (apron loose tenon spec §6.2). */
type LooseReadout = ReadoutTenon & { count: number; domino: DominoSize | null; round: boolean };
/** One loose end's words: `2 Dominos 5 × 30`, `Domino 5 × 30`, or `[2 ][round-edged ]loose tenons <t> × <w> × <L>` (copy reviewed, fu 930:
 *  the tenon is round-EDGED, its mortise round-ended, fu 928's terms). */
const looseEndText = (e: LooseReadout, units: Units) => (e.domino !== null
  ? (e.count > 1 ? `${e.count} ${dominoName(e.domino).replace(/^Domino/, 'Dominos')}` : dominoName(e.domino))
  : `${e.count > 1 ? `${e.count} ` : ''}${e.round ? 'round-edged ' : ''}loose tenons ${tenonSize(e, units)}`);
const sameLoose = (a: LooseReadout, b: LooseReadout) => sameSize(a, b) && a.count === b.count && a.domino === b.domino && a.round === b.round;
type ReadoutTenon = { thickness: number; width: number; length: number };

/** One tenon's `<t> × <w> × <L>`. */
const tenonSize = (t: ReadoutTenon, units: Units) =>
  `${formatLength(t.thickness, units)} × ${formatLength(t.width, units)} × ${formatLength(t.length, units)}`;
/** Two tenons the same size (to 1e-9). */
const sameSize = (a: ReadoutTenon, b: ReadoutTenon) =>
  [a.thickness - b.thickness, a.width - b.width, a.length - b.length].every((d) => Math.abs(d) <= 1e-9);

/** The apron's readout (§4), the legs min-end first: the dowels (length = depth in leg + depth in apron), or the tenons
 *  (apron tenons spec §4.2: thickness × width × length, and the `min` tenon's offset toward the outside face; two tenons of
 *  different sizes print both, the `min` end's first: `… at one end, … at the other`; at offset 0, `centred` in place of the
 *  offset clause: fu 716's copy review). */
export const apronReadout = (a: string, b: string, f: ApronReadoutFields, units: Units) =>
  `Between ${a} and ${b}, top at ${formatLength(f.top, units)} · ${f.joint === 'loose'
    ? (sameLoose(f.looseEnds[0], f.looseEnds[1]) ? `${looseEndText(f.looseEnds[0], units)} at each end`
      : `${looseEndText(f.looseEnds[0], units)} at one end, ${looseEndText(f.looseEnds[1], units)} at the other`)
    : f.joint === 'dowels'
    ? `${f.dowels} dowels ${holeLengthText(f.diameter, units, 'diameter')} × ${formatLength(f.legDepth + f.apronDepth, units)} at each end`
    : `${f.through[0] && f.through[1] ? 'through ' : ''}tenons ${sameSize(f.tenons[0], f.tenons[1]) ? `${tenonSize(f.tenons[0], units)} at each end`
      : `${tenonSize(f.tenons[0], units)} at one end, ${tenonSize(f.tenons[1], units)} at the other`}${both(f.through, 'through')}${both(f.wedged, 'wedged')}, ${f.tenonOffset <= 1e-9 ? 'centred' : `offset ${formatLength(f.tenonOffset, units)} toward the ${f.side}`}`}`;
/** fu 755: `, wedged` when both ends are, `, one end <word>` when one is (the word `through` itself leads the clause when both
 *  are, so it adds nothing here then). */
const both = (ends: readonly [boolean, boolean], word: 'through' | 'wedged') =>
  (ends[0] && ends[1] ? (word === 'wedged' ? ', wedged' : '') : ends[0] || ends[1] ? `, one end ${word}` : '');
/** An apron whose joints are no longer recognised but whose legs are still found (§6.2). */
export const apronStale = (a: string, b: string) => `No longer fits ${a} and ${b} — Fit the apron again.`;
/** A re-fit's closure plans one shared row in two places (§6.3), or a used row a round tenon is seated in; names the parts. */
export const apronClosureDisagrees = (parts: readonly string[]) =>
  `${parts.join(', ')} need the linked legs' shared holes in different places.`;
/** Fit again: two LINKED aprons (one Shape) in one closure that need different shared values (final fix wave, AP-R18). */
export const apronLinkedDisagree = (aprons: readonly string[]) =>
  `These linked aprons need different lengths or end cuts: ${aprons.join(', ')} — unlink them, then fit again.`;
/** Fit again: two LINKED tenoned aprons whose one shared tenon sits toward the outside of one and the inside of the other,
 *  so the legs' shared mortise is needed in two places (fix round 2). Fit keeps a tenon as found, so unlinking alone does not
 *  resolve it, nor does deleting one and adding it again (its mortise stays in the shared leg until the other is fitted);
 *  deleting one, fitting the other again and adding it back does (pinned, in that order). New copy, copy review. */
export const apronLinkedTenons = (aprons: readonly string[]) =>
  `These linked aprons share one tenon, offset toward the outside of one and the inside of the other: ${aprons.join(', ')} — delete one, fit the other again, then add it back.`;
/** A re-fit whose run now lies along the other world axis (§6.4). */
export const apronTurned = (apron: string) => `${apron} would now run the other way — delete it and add a new one.`;
/** A stale dowel with two equally near candidate bores (§6.2). */
export const apronAmbiguous = (leg: string) => `${leg} has two holes this dowel could be in — remove one.`;
/** A stale tenon with two equally near free mortises (apron tenons spec §4.3; new copy, copy review). */
export const apronAmbiguousMortise = (leg: string) => `${leg} has two mortises this tenon could be in — remove one.`;
/** A top, width, thickness, dowel size or depth that is not finite and more than zero. Checked first. */
export const APRON_SIZE_POSITIVE = "An apron's top, width, thickness, dowel size and depths must be more than zero.";

/** The section's heading, fields and buttons (§4). */
export const APRON_HEADING = 'Apron';
export const APRON_FIELDS = {
  top: 'Top', width: 'Width', thickness: 'Thickness', dowels: 'Dowels', diameter: 'Dowel diameter',
  legDepth: 'Depth in leg', apronDepth: 'Depth in apron',
  joint: 'Joint', tenon: 'Tenon', offset: 'Offset', tenonLength: 'Tenon length', haunched: 'Haunched',
  // fu 755 (drafts for the copy review): a through tenon, flush with each leg's far face, and its wedge kerfs.
  through: 'Through', wedged: 'Wedged',
  // fu 676, fu 708 (drafts, copy review fu 1008).
  setBack: 'Set back', topShoulder: 'Top shoulder', bottomShoulder: 'Bottom shoulder',
} as const;
/** The Joint select's options (apron tenons spec §4.2). */
export const APRON_JOINTS = { dowels: 'Dowels', tenons: 'Mortise and tenon', loose: 'Loose tenon' } as const;
export const ADD_APRON = 'Add apron';
export const FIT_APRON = 'Fit the apron again';
/** fu 719: Fit the apron again shortened the tenons so the re-fitted mortises clear (a draft for the copy review). */
export const apronTenonsShortened = (length: number, units: Units) =>
  `Fitted with the tenons shortened to ${formatLength(length, units)}, so the mortises clear.`;

// ---- Mortise-and-tenon aprons (apron tenons spec §4.1, §4.2; Global Constraints). New copy, every string to the copy-review
// follow-up. The refusals use the aprons' sentence shapes: `<Leg>'s mortise would <words> — …` and `<Apron>'s tenon would
// <words> — …`.

/** fu 676 (draft, copy review fu 1008): a set-back below 0 or not finite. */
export const APRON_SET_BACK_RANGE = "An apron's set back must be at least zero.";
/** fu 676 (draft, copy review fu 1008): a set-back above 0 on a lone pair of legs, whose centred apron passes through the middle
 *  of the piece: there is no inside to set it back toward. */
export const APRON_SET_BACK_NO_MIDDLE = 'Set back needs the rest of the piece to tell which way is in — add the other legs first, or leave it at 0.';

/** Add apron (fu 676, found in the browser check): the CENTRED apron meets both legs but the set-back one does not (it is set back
 *  past a leg's inside face). Its own sentence, never the frame's reach refusal, which names a height. Draft (fu 1008). */
export const APRON_SET_BACK_OFF_LEGS = 'That set back takes the apron off the legs — set it back less.';
/** fu 708 (draft, copy review fu 1008): a typed shoulder below 0 or not finite. */
export const APRON_SHOULDER_RANGE = "The tenon's shoulders must be at least zero.";
/** A top, width, thickness, tenon or tenon length that is not finite and more than zero. Checked first. */
export const APRON_TENON_SIZE_POSITIVE = "An apron's top, width, thickness, tenon and tenon length must be more than zero.";
/** An offset below 0, not finite, or leaving no shoulder on the apron's outside face (`offset < (T − tenon)/2`). */
export const APRON_TENON_OFFSET_RANGE = "The tenon's offset must be at least zero and leave a shoulder on the apron's outside face — use a smaller offset.";
/** A planned mortise with a fault (`mortiseFaults`); `words` are `apronMortiseWords`'. */
export const apronMortiseFaulted = (leg: string, words: string) =>
  `${leg}'s mortise would ${words} — choose a different height, or a smaller tenon.`;
/** A planned mortise past the ONE tilt bound (`withinTiltBound`): the leg's lean is what to change. */
export const apronMortiseTooSteep = (leg: string) => `${leg}'s mortise would tilt past 45° — reduce the leg's lean.`;
/** Add apron, Through, on legs sharing their mortises (fu 755 D9, reworded fu 1131; draft for the copy review): one plain hole serves
 *  both ends, but a haunch slot is cut from one face, and two holes that overlap without lining up are not one. */
export const apronThroughShared = (leg: string, haunched: boolean): string => (haunched
  ? `${leg} is linked to the other end's leg, and a haunched through mortise takes a tenon from one side only — leave off the haunches, or unlink the legs.`
  : `${leg} is linked to the other end's leg, and their through mortises would overlap without lining up — unlink the legs, or use blind tenons.`);
/** Add apron, Through (fu 755, Claude's call D4; draft for the copy review): the leg's through mortise would tilt or twist (a
 *  leaning or raked leg), where a square tenon's tip cannot lie flush with the far face. */
export const apronThroughLeaning = (leg: string) => `${leg} leans, so a through tenon can't come out flush — use a blind tenon there.`;
/** One of the apron's own tenons with a fault (`rectTenonFaults`); `words` are `apronTenonWords`'. */
export const apronTenonFaulted = (apron: string, words: string) =>
  `${apron}'s tenon would ${words} — choose a shorter or smaller tenon.`;
/** A leg linked to a mate (one Shape or definition) whose apron's OUTSIDE lies the other way in the shared frame, so one
 *  shared mortise cannot sit toward both outsides (Amended (build) AT-SD10): a typed non-zero offset, or a mortise the plan
 *  meets that a tenon is seated in through the mate. */
export const apronLinkedOutsides = (leg: string, mate: string) =>
  `${leg} is linked to ${mate}, and their aprons' outsides face opposite ways — use Offset 0, or unlink the legs.`;
/** The plan meets a mortise of `leg`'s whose tenon is SEATED only through a linked `mate` (`metMortise`, AT-SD10). Offset 0
 *  does not help here (a centred mortise still meets the mate's), so only unlinking is offered; after it, the leg's own copy
 *  is an unused mortise (`apronDifferentMortise`). fu 716's copy review. */
export const apronLinkedSeated = (leg: string, mate: string) =>
  `${leg} is linked to ${mate}, and the mortise there holds ${mate}'s apron — unlink the legs.`;
/** A mortise on the tenon's entry face that the planned one would meet but is not the same mortise (as `apronDifferentHoles`);
 *  only when no tenon is seated in it through any user of its Shape (AT-SD10: else taken, or `apronLinkedOutsides`). */
export const apronDifferentMortise = (leg: string) => `${leg} already has a different mortise there — remove it first.`;
/** Fit again cannot keep a haunched tenon's step at `leg`: a different mortise is in the way, or the step has no mortise there.
 *  Never re-planned as a plain mortise (inv 67; haunched tenons spec §6.3). */
export const apronHaunchUnkept = (leg: string) =>
  `${leg} has a mortise there that cannot take this apron's haunch — remove it first.`;
/** Fit again: `leg` is turned so far that a mortise cannot take the haunch's width (no mortise is in the way). Never re-planned
 *  as a plain mortise (inv 67). */
export const apronHaunchAngle = (leg: string) =>
  `${leg}'s mortise can't take this apron's haunch at this angle — clear the haunch or re-make the joint.`;
/** One line per part that received a mortise through its link (a Shape's other user, a definition's other placement). */
/** Add apron, Loose tenon (apron loose tenon spec §5.2): a leg whose face the apron's end does not sit square against, so the
 *  loose planner finds no joint there. Copy reviewed (fu 930). */
export const apronLooseNoJoint = (leg: string) => `The apron's end wouldn't sit flat against ${leg}, so it can't take a loose tenon there.`;
/** Add apron, Loose tenon on LINKED legs (fu 931 §4): an unpaired mortise in the way that is not an exact match. Copy reviewed (fu 933). */
export const apronLooseDifferentMortise = (leg: string) => `${leg} already has a different mortise there — remove it first.`;
/** Add apron, Loose tenon on LINKED legs (fu 931, final review I2): the different mortise in the way is one ANOTHER apron uses through a
 *  link-mate (so it is locked, `looseLockedMortises`): name that apron and the real remedies. Copy reviewed (fu 933). */
export const apronLooseInUse = (leg: string, apron: string) =>
  `${leg} already has a different mortise there through its link, used by ${apron} — give the two aprons the same size and height, or unlink ${leg}.`;
/** Add apron, Loose tenon on LINKED legs (fu 931 §4): the union meets inside a leg even at the shallowest depth. Copy reviewed (fu 933; "copies" is kept for an assembly's placements, and a Domino is never made shallower). */
export const apronLooseLinkedMeet = (leg: string) =>
  `${leg} would get mortises through its link that meet inside it — turn the linked legs so their inside faces match, or unlink ${leg}.`;
/** Add apron, Loose tenon: one of the two joints the loose planner skips (its reason a clause, `looseSkipped`'s shape). New copy, copy review. */
export const apronLooseSkipped = (a: string, b: string, reason: string) => `Can't loose-tenon ${a} – ${b}: ${reason}.`;
/** Fit again, a loose apron (apron loose tenon spec §7.3): a moved leg mortise that would not pair with the apron's. New copy, copy review. */
export const apronLooseUnpaired = (apron: string, leg: string) =>
  `${apron}'s loose tenon would no longer meet its mortise in ${leg} — move ${leg} back, then fit the apron again.`;
export const apronMortiseLinkNote = (part: string) => `${part} got this mortise too, through its link.`;

/** The `<words>` of a mortise fault. `meets` is told apart: another mortise, or a hole (`hole`). */
export function apronMortiseWords(f: MortiseFault, hole = false): string {
  switch (f) {
    case 'size': return 'have no size';
    case 'tilt': return 'tilt past 45°';
    case 'off-flat': return 'run off the leg\'s face or into another feature';
    case 'breaks-out': return 'break out of the leg';
    case 'meets': return hole ? 'meet a hole' : 'meet another mortise';
    case 'round-shape': return 'be round-ended and stepped or tilted';
    case 'flare-shape': return 'be flared and stepped or round-ended';
  }
}

/** The `<words>` of a rectangular tenon fault. */
export function apronTenonWords(f: RectTenonFault): string {
  switch (f) {
    case 'size': return 'leave no shoulder';
    case 'end': return 'sit on an end that has another joint';
    case 'length': return 'meet the other tenon';
    case 'wedges': return 'have wedge kerfs that do not fit';
    case 'wedge-fat': return 'have wedges no thicker than their kerf';
    case 'haunch': return 'have a haunch that does not fit';
    case 'round-haunch': return 'be round-edged with a haunch';
    case 'flare': return 'be half of a sliding dovetail';
    case 'clear': return 'run into another feature';
  }
}
