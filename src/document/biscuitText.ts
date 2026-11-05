import type { BiscuitSize, CutFrom } from './types';
import type { BiscuitFence, MiterSlotFault } from './miterSlots';
import { checked, endWord } from './checkedText';
import { formatLength, type Units } from '../units/length';

/**
 * The words for biscuits (biscuits spec §3.3, §8.3, §9): THE one home (invariant 19) of every biscuit sentence. Copy draft, copy
 * review owed. Imports only types: `splineText.ts` reads these when a slot is a biscuit slot, so this module must never import
 * `splineText.ts` (a cycle). A later sentence that needs `endMiter` writes it out here, as `splineAlreadyDowelled` does there.
 * The Properties row (`biscuitSlotRow`) prints the slot's station, and the row, the diagram's note and the cut-list line print a
 * SLID slot's fence setting (ruling R16, `fenceText`), so this module takes the `→ units` edge (inv 52); the other sentences print
 * no length (a biscuit slot is named by its size, the joiner's setting).
 */

/** A biscuit slot's noun with its size: `#10 biscuit slot`. */
export const biscuitSlotNoun = (size: BiscuitSize) => `#${size} biscuit slot`;

/** A SLID slot's fence setting (ruling R16: `miterSlots.ts` `biscuitFence`) as the house form, with a leading comma:
 *  `, 5/16" from the thickness max side`; '' for a centred slot (null), so its line is byte for byte as before. A woodworker
 *  reading a line with no setting centres the fence. */
const fenceText = (fence: BiscuitFence | null, units: Units) => (fence === null ? '' : `, ${formatLength(fence.d, units)} from the thickness ${fence.from} side`);

/** A kept biscuit slot fault's phrase (the checks' `slot-fault` note). `size` is the biscuit's fit or the arc's (spec §3.3):
 *  never the spline's `a length, a kerf and a depth` words. */
export const BISCUIT_FAULT_PHRASE: Record<MiterSlotFault, string> = {
  size: 'is the wrong size for its biscuit',
  'no-miter': 'has no end miter to sit in',
  'off-face': 'runs off its miter face',
  'breaks-out': 'breaks out of the part',
  meets: 'runs into another cut, hole or joint',
};

/** A biscuit slot fault an edit would ADD (`addedMiterSlotFaults`), as the refusal: `name` is the slotted part's display name. */
export function biscuitSlotFaultSentence(name: string, f: MiterSlotFault): string {
  switch (f) {
    case 'size': return `This would make ${name}'s biscuit slot the wrong size for its biscuit — remove the slot first.`;
    case 'no-miter': return `This would leave ${name}'s biscuit slot without its end miter — remove the slot first.`;
    case 'off-face': return `This would leave ${name}'s biscuit slot off its miter face — move or remove the slot first.`;
    case 'breaks-out': return `This would make ${name}'s biscuit slot break out of the part — move or remove the slot first.`;
    case 'meets': return `This would run into ${name}'s biscuit slot — keep it clear or remove the slot first.`;
  }
}

/** A biscuit slot's Plans key line (biscuits spec §5, `featureKeys.ts` kind `'biscuit'`): `Biscuit slot #<size>`. No end words
 *  (a corner's two parts share the line, as a spline slot's key), no length (the size says it). */
export const biscuitSlotKeyText = (size: BiscuitSize) => `Biscuit slot #${size}`;

/** A biscuit slot's note under the part diagram's figure (biscuits spec §9, Ruling R3; inv 19: the HTML note, never a measured
 *  label): `#<size> biscuit slot in the miter at the length <end> end`, `<end>` as stored; a SLID slot names its fence setting
 *  after the noun (ruling R16: `#20 biscuit slot, 5/16" from the thickness max side, in the miter …`; `fence` is `biscuitFence`'s,
 *  `units` the document's). Its KEPT faults (`miterSlotFaults` on the part the slot is stored on, passed in, so this module stays
 *  free of the decider) noted as `miterSlotLine` notes a spline slot's: ` — check: <phrase>` with `BISCUIT_FAULT_PHRASE`, then
 *  `(and N more)`. */
export function biscuitSlotNote(size: BiscuitSize, end: CutFrom, faults: readonly MiterSlotFault[], fence: BiscuitFence | null, units: Units): string {
  const slid = fenceText(fence, units);
  return checked(`${biscuitSlotNoun(size)}${slid}${slid ? ',' : ''} in the miter at the length ${end} ${endWord('length')}`, faults.map((f) => BISCUIT_FAULT_PHRASE[f]));
}

/** The cut list's biscuit slot line (biscuits spec §9): `<N> #<size> biscuit slot(s) in the miter at the length <end> end`, equal
 *  slots at one end counted together (the caller groups by the fence too, exactly), a SLID group's fence setting after the noun
 *  as the note prints it (ruling R16), a KEPT fault noted as the note and the Properties row do (the one `checked`). */
export function biscuitSlotCutLine(n: number, size: BiscuitSize, end: CutFrom, faults: readonly MiterSlotFault[], fence: BiscuitFence | null, units: Units): string {
  const slid = fenceText(fence, units);
  return checked(`${n} ${biscuitSlotNoun(size)}${n === 1 ? '' : 's'}${slid}${slid ? ',' : ''} in the miter at the length ${end} ${endWord('length')}`, faults.map((f) => BISCUIT_FAULT_PHRASE[f]));
}

/** The kinds of miter slot a part carries, in words for the Refine note, joinery and Stretch (biscuits spec §9): `splined`,
 *  `biscuited`, or `splined and biscuited` when mixed; `null` for none. */
export function slotKindWord(slots: readonly { biscuit?: unknown }[] | undefined): 'splined' | 'biscuited' | 'splined and biscuited' | null {
  if (!slots || slots.length === 0) return null;
  const b = slots.filter((x) => x.biscuit !== undefined).length;
  return b === 0 ? 'splined' : b === slots.length ? 'biscuited' : 'splined and biscuited';
}

/** The where-used holder of a marked biscuit type's derived count (biscuits spec §7): `Biscuit joints: 4` on the cut list. */
export const BISCUIT_JOINTS_HOLDER = 'Biscuit joints';

/** The Materials dialog's note under a marked biscuit type (biscuits spec §7): its count is read from the joints, never typed. */
export const BISCUIT_TYPE_NOTE = 'Counted from the biscuit joints';

/*
 * ---- Biscuit the miters: the planner's sentences (biscuits spec §8; inv 41's style, one sentence per part). Copy draft, copy
 *      review owed. The planner (`biscuits.ts` `biscuitPlan`) is numbers-only and returns these. ----
 */

/** `the miter at <Part>'s length <end> end`: `splineText.ts`' `endMiter`, written out (that module imports this one; a test
 *  pins the two equal). */
const endMiter = (name: string, end: CutFrom) => `the miter at ${name}'s length ${end} end`;
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** The hardware type the planner creates when none is marked with the size (spec §8.3, C8): `#10 biscuits`. */
export const biscuitTypeName = (size: BiscuitSize) => `#${size} biscuits`;

/** No two selected parts' end miters meet. */
export const BISCUIT_NO_CORNER = 'Select two or more parts whose end miters meet.';
/** A typed Count that is not a whole number in 1..8 (spec §8.1). */
export const BISCUIT_COUNT = 'Count is a whole number from 1 to 8.';

/** The corner finder's refusals in biscuit words (C13: never `splining` on a biscuit action). Drafts beyond §8's list. */
export const biscuitLeaning = (name: string) => `${name} leans — clear the lean before biscuiting its miters.`;
export const biscuitCompound = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} is compound — a biscuit needs a single miter.`;
export const biscuitOffset = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} doesn't run to a corner of the end — a biscuit needs a plain miter.`;
export const biscuitRatios = (a: string, b: string) => `${a} and ${b} are mitered at different angles — a biscuit needs a matching pair.`;
export const biscuitTwoParts = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} meets two parts — select only the pair to biscuit.`;
export const biscuitDifferentWays = (a: string, aAcross: 'width' | 'thickness', b: string, bAcross: 'width' | 'thickness') =>
  `${a} is mitered across its ${aAcross} and ${b} across its ${bAcross} — a biscuit needs both mitered the same way.`;

/** An end that already has biscuit slots (spec §8.3); the same sentence from Spline, Key and Dowel the miters (both ways). */
export const biscuitAlready = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} is already biscuited; remove its biscuit slots first.`;
export const splineAlreadyBiscuited = biscuitAlready;
export const keyAlreadyBiscuited = biscuitAlready;
export const dowelAlreadyBiscuited = biscuitAlready;
/** An end that already has spline slots, key kerfs or an entering dowel bore (spec §8.3): the other planners' own words. */
export const biscuitAlreadySplined = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} is already splined; remove its slots first.`;
export const biscuitAlreadyKeyed = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} is already keyed; remove its keys first.`;
export const biscuitAlreadyDowelled = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} is already dowelled; remove its dowels first.`;

/** No room on the miter for one biscuit of `size` (Auto: `#0`, the smallest) across or along it (spec §8.2). */
export const biscuitTooSmall = (a: string, b: string, size: BiscuitSize) => `The miter between ${a} and ${b} is too small for a #${size} biscuit.`;
/** A typed Count that does not fit the miter's run with its gaps (spec §8.2). */
export const biscuitTooShort = (a: string, b: string, n: number, size: BiscuitSize) =>
  `The miter between ${a} and ${b} is too short for ${n} #${size} ${n === 1 ? 'biscuit' : 'biscuits'}.`;
/** A rectangular cut on the part where the biscuit slots would go that no stop clears (SM-R14's rule; a draft beyond §8's list). */
export const biscuitCutInTheWay = (name: string) => `A cut in ${name} sits where the biscuit slots would go — move or remove the cut first.`;

/** A planned biscuit slot the decider faults (spec §8.3: named by kind, in the decider's order). */
export function biscuitFault(name: string, end: CutFrom, f: MiterSlotFault): string {
  const at = `The biscuit slot in ${endMiter(name, end)}`;
  switch (f) {
    case 'size': return `${at} would be the wrong size for its biscuit.`;
    case 'no-miter': return `${at} would have no miter face to sit in.`;
    case 'off-face': return `${at} would run off its miter face.`;
    case 'breaks-out': return `${at} would break out of the part.`;
    case 'meets': return `${at} would run into another cut, hole or joint.`;
  }
}

/** A corner across a definition's boundary (C14), a Shape whose corners disagree, and the link post-condition. */
export const biscuitOutsideDefinition = (name: string, definition: string) =>
  `${name}'s partner is outside ${definition}, so ${definition}'s other copies would get a slot with no biscuit — biscuit the copies together or make this one unique.`;
export const biscuitLinkedDisagree = (names: readonly string[]) =>
  `${names.join(', ')} are linked, but their corners would give them different biscuit slots — unlink them first.`;
export const biscuitLinkSplit = (names: readonly string[]) =>
  `${names.join(', ')} are linked, and not all of them would get the same biscuit slots — select every one's corners or unlink first.`;

/** The success note (spec §8.3): `Biscuited N corners, M biscuits each`; `Biscuited N corners` when Auto gave the corners
 *  different counts (KM-R8). */
export const biscuitedNote = (corners: number, perCorner: number | null) =>
  `Biscuited ${corners} ${corners === 1 ? 'corner' : 'corners'}${perCorner === null ? '' : `, ${perCorner} ${perCorner === 1 ? 'biscuit' : 'biscuits'} each`}`;

/*
 * ---- The Biscuit the miters panel and the Properties row (biscuits spec §8.1, §8.3). Copy draft, copy review owed. ----
 */

export const BISCUIT_HEADING = 'Biscuit the miters';
export const BISCUIT_BUTTON = 'Biscuit the miters';
export const BISCUIT_FIELD_SIZE = 'Size';
export const BISCUIT_FIELD_COUNT = 'Count';
export const BISCUIT_SIZE_AUTO = 'Auto';
/** The size select's labels, by size. */
export const BISCUIT_SIZE_LABEL: Record<BiscuitSize, string> = { '0': '#0', '10': '#10', '20': '#20' };

/** A biscuit slot's Properties row (spec §8.3): `#10 biscuit slot, 1/2" from the width min side, in the miter at the length max end`; a
 *  SLID slot adds its fence setting after the station (ruling R16: `…, 1/2" from the width min side, 5/16" from the thickness max side,
 *  in the miter …`), then a KEPT fault as the spline rows note one (` — check: <phrase>`, then `(and N more)`). Read-only; `station`
 *  is from the `stationFrom` side of the width; `fence` is `biscuitFence`'s (null: centred). */
export function biscuitSlotRow(s: { biscuit: BiscuitSize; end: CutFrom; stationFrom?: CutFrom; station?: number }, units: Units, fence: BiscuitFence | null, faults: readonly MiterSlotFault[] = []): string {
  const base = `${biscuitSlotNoun(s.biscuit)}, ${formatLength(s.station ?? 0, units)} from the width ${s.stationFrom ?? 'min'} side${fenceText(fence, units)}, in the miter at the length ${s.end} ${endWord('length')}`;
  return checked(base, faults.map((f) => BISCUIT_FAULT_PHRASE[f]));
}
