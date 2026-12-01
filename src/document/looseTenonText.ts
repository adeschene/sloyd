import type { LooseTenon } from './looseTenons';
import { ceilToTick, formatLength, type Units } from '../units/length';

/**
 * The words for loose tenons (fu 674, loose tenons spec §5, §7): THE one home (invariant 19) of the cut list's Loose tenons block
 * and Buying's loose-tenon strings, and (Task 5) the planner's sentences. Lengths go through `units/length.ts` with the
 * document's units (inv 52). Copy draft, copy review owed.
 */

/** The cut list's Loose tenons block heading (spec §5). */
export const LOOSE_TENONS_HEADING = 'Loose tenons';

/** One Loose tenons row (spec §5): `N × <length> × <width> × <thickness>, <material>, loose tenons`, every length through the
 *  document's units (inv 52); `material` is the catalog label. The length is the blank, already rounded UP to the grid by the
 *  cut list; a coarser display precision rounds it UP again (`ceilToTick`: a blank never reads short, `keyRowLine`'s rule). */
export function looseTenonRowLine(qty: number, t: LooseTenon, materialLabel: string, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  return `${qty} × ${f(ceilToTick(t.length, units))} × ${f(t.width)} × ${f(t.thickness)}, ${materialLabel}, loose tenons`;
}

/** A loose tenon piece's name in Buying (its planing note, a board layout's key), shared by every piece of row `n`. */
export const looseTenonPieceName = (n: number) => `Loose tenons, row ${n}`;

/** Buying's label for one material's loose tenons at one thickness (board-foot and sheet lines): `Oak — 1/4" loose tenons`. */
export const looseTenonStockLabel = (material: string, thickness: number, units: Units) =>
  `${material} — ${formatLength(thickness, units)} loose tenons`;

/*
 * ---- Loose tenon the joints (spec §7; Task 5's planner, `looseTenonPlan.ts`) ----
 * Drafts; the copy review follows the build. A whole-action refusal is a sentence; a skip reason is a clause (`looseSkipped`).
 */

/** No offered joint among the selected parts (spec §7.1). */
export const LOOSE_NO_JOINT = 'Select two or more parts that meet square: an end or an edge against a face or an edge.';
/** A typed Count that is not a whole number in 1..24 (spec §7.2). */
export const LOOSE_COUNT = 'Count is a whole number from 1 to 24.';

/** The contact's across cannot hold the thickness and a 1/8" (3 mm) wall each side. */
export const looseTooThin = 'too thin for a loose tenon';
/** A side's half-depth under 3/8" (9 mm). */
export const looseTooShallow = 'too shallow for a loose tenon';
/** The width under twice the thickness, or the count and width do not fit the run between the stops. */
export const looseTooShort = 'too short for a loose tenon';
/** A recognised loose pair already at the contact. */
export const looseAlreadyJoined = 'already loose-tenoned; remove its mortises first';
/** Two joints' mortises in one part that would meet and that the corner rule cannot clear (spec §7.2 Corners): `other` is the
 *  EARLIER joint, `A – B`. */
export const looseWouldMeet = (other: string) => `would meet the ${other} joint's mortise`;
/** A rectangular cut or an edging no stop clears. */
export const looseInTheWay = (name: string) => `a cut or edging on ${name} is in the way`;

const FACE_NOUN = { length: 'end', width: 'edge', thickness: 'face' } as const;

/** A planned mortise the decider faults, or one that ADDS a fault to an existing slot, kerf or tenon (spec §7.2, C11): named by
 *  the first fault, `its mortise in Top's thickness min face would meet another mortise, slot, hole or tenon in Top`. */
export function looseFaultReason(name: string, face: 'length' | 'width' | 'thickness', from: 'min' | 'max', f: 'size' | 'tilt' | 'off-flat' | 'breaks-out' | 'meets'): string {
  const at = `its mortise in ${name}'s ${face} ${from} ${FACE_NOUN[face]}`;
  switch (f) {
    case 'size': return `${at} would be the wrong size`;
    case 'tilt': return `${at} would tilt too far`;
    case 'off-flat': return `${at} would run off the flat or into a cut or edging`;
    case 'breaks-out': return `${at} would break out of the part`;
    case 'meets': return `${at} would meet another mortise, slot, hole or tenon in ${name}`;
  }
}

/** The document rules (spec §7.1: `buttBiscuitPlan`'s, in loose-tenon words). */
export const looseOutsideDefinition = (name: string, definition: string) =>
  `${name}'s partner is outside ${definition}, so ${definition}'s other copies would get a mortise with no tenon — loose tenon the copies together or make this one unique.`;
export const looseLinkedDisagree = (names: readonly string[]) =>
  `${names.join(', ')} are linked, but their joints would give them different mortises — unlink them first.`;
export const looseLinkSplit = (names: readonly string[]) =>
  `${names.join(', ')} are linked, and not all of them would get the same mortises — select every one's joints or unlink first.`;

/** A leaning part in an offered joint (spec §7.1, a whole-action refusal; Ruling 9: this action's own words). */
export const looseLeaning = (name: string) => `${name} leans — clear the lean before loose-tenoning its joints.`;

/** The existing feature a planned mortise would fault (spec §7.2, C11). */
export type LooseFeature = 'slot' | 'kerf' | 'biscuit slot' | 'tenon';

/** A planned mortise that ADDS a fault to an existing slot, kerf or tenon of its part (spec §7.2, C11; Ruling 11: named by the
 *  feature and the fault's kind, the feature decider's own word: a slot's `MiterSlotFault`, a face slot's, a rect tenon's
 *  `RectTenonFault`, a round tenon's `TenonFault` kind): `its mortise in Block's length min end would cut into the wood around a
 *  tenon in Block`. */
export function looseFeatureFaultReason(name: string, face: 'length' | 'width' | 'thickness', from: 'min' | 'max', feature: LooseFeature, fault: string): string {
  const at = `its mortise in ${name}'s ${face} ${from} ${FACE_NOUN[face]}`;
  const it = `a ${feature} in ${name}`;
  switch (fault) {
    case 'meets': return `${at} would meet ${it}`;
    case 'off-face': return `${at} would put ${it} off its face`;
    case 'breaks-out': return `${at} would make ${it} break out of the part`;
    case 'clear': case 'meets-feature': return `${at} would cut into the wood around ${it}`;
    default: return `${at} would leave ${it} faulted`;
  }
}

/** One skipped joint: `Skipped Top rail – Left stile: too short for a loose tenon.` */
const looseSkipped = (a: string, b: string, reason: string) => `Skipped ${a} – ${b}: ${reason}.`;

/** The action's note (spec §7.3): `Loose-tenoned N joints.` (`Nothing loose-tenoned.` when every joint was skipped), then one
 *  `looseSkipped` sentence per skip, in plan order. */
export function looseTenonedNote(joints: number, skipped: readonly { a: string; b: string; reason: string }[]): string {
  const head = joints === 0 ? 'Nothing loose-tenoned.' : `Loose-tenoned ${joints} ${joints === 1 ? 'joint' : 'joints'}.`;
  return [head, ...skipped.map((s) => looseSkipped(s.a, s.b, s.reason))].join(' ');
}

/*
 * ---- The Loose tenons section and a paired mortise (spec §7.2, §8; Task 7). Drafts; the copy review follows the build. ----
 */

export const LOOSE_HEADING = 'Loose tenons';
export const LOOSE_BUTTON = 'Loose tenon the joints';
export const LOOSE_FIELD_THICKNESS = 'Thickness';
export const LOOSE_FIELD_WIDTH = 'Width';
export const LOOSE_FIELD_DEPTH = 'Depth';
export const LOOSE_FIELD_COUNT = 'Count';
/** A typed Thickness, Width or Depth that is not a positive length. */
export const LOOSE_PARSE_LENGTH = 'Enter a positive measurement, e.g. 3/8 or 10';
/** The section's count of offered joints. */
export const looseJointsCount = (n: number) => `${n} butt ${n === 1 ? 'joint' : 'joints'}`;

/** A paired mortise's row in Properties (read-only; Remove only). */
export const looseMortiseRow = (partner: string) => `for a loose tenon into ${partner}`;
/** The store's refusal of an edit to a paired mortise. */
export const LOOSE_MORTISE_LOCKED = 'This mortise is half of a loose tenon; remove it and loose tenon the joint again.';
