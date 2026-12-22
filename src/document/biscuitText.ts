import type { BiscuitSize, BiscuitSlot, Board, CutFrom, Dimension } from './types';
import type { BiscuitSlotFault } from './biscuitSlotFaults';
import type { BiscuitPlace, BiscuitSetting, MiterSlotFault } from './miterSlots';
import type { FacePlace, FaceSetting } from './biscuitSlots';
import { faceSlotsAtEnd } from './biscuitSlots';
import { checked, endWord } from './checkedText';
import type { ButtKind } from './biscuits';
import type { RowCount } from './biscuitRows';
import { ceilToTick, floorToTick, formatLength, type Units } from '../units/length';
import { cap } from './textCase';
import { SMALL_BISCUIT_SIZES } from './biscuitModel';

/**
 * The words for biscuits (biscuits spec §3.3, §8.3, §9): THE one home (invariant 19) of every biscuit sentence. Copy draft, copy
 * review owed. Imports only types: `splineText.ts` reads these when a slot is a biscuit slot, so this module must never import
 * `splineText.ts` (a cycle). A later sentence that needs `endMiter` writes it out here, as `splineAlreadyDowelled` does there.
 * The Properties row and the diagram's note print the slot's place on its miter face, and the cut-list line a SLID slot's across
 * setting (copy review fu 831: `miterSlots.ts` `biscuitPlace`, every distance to the slot's CENTRE, along the slope from the long
 * point), a face slot's centres, and Biscuit the joints' too narrow and too thin skips print the joint's run and the size's need
 * (copy review fu 847 C), so this module takes the `→ units` edge (inv 52); the other sentences print no length (a biscuit slot is
 * named by its size, the joiner's setting).
 */

/** A biscuit slot's noun with its size: `#10 biscuit slot`. */
export const biscuitSlotNoun = (size: BiscuitSize) => `${biscuitSizeLabel(size)} biscuit slot`;

/** One setting in the house form (copy review fu 831 B): `1-13/16" from the long point`, `2-1/8" from the width min side`. */
const settingText = (p: BiscuitSetting, units: Units) =>
  `${formatLength(p.d, units)} from ${p.from === 'long' ? 'the long point' : `the ${p.from.dim} ${p.from.side} side`}`;

/** A slot's place after its noun (copy review fu 831 A–C): `, its centre <along>[ and <across>],`, or '' when it has no place
 *  (`biscuitPlace` null: no usable miter, a kept `no-miter` fault). A centred-across slot prints no across setting: a woodworker
 *  centres the fence unless told otherwise; the middle one of three rows (`amid`, fu 864) says ` and centred across`, its
 *  neighbours' settings being printed. */
const placeText = (place: BiscuitPlace | null, units: Units) =>
  (place === null ? '' : `, its centre ${settingText(place.along, units)}${place.across === null ? (place.amid ? ' and centred across' : '') : ` and ${settingText(place.across, units)}`},`);

/** A kept biscuit slot fault's phrase (the checks' `slot-fault` note). `size` is the biscuit's fit or the arc's (spec §3.3):
 *  never the spline's `a length, a kerf and a depth` words. */
export const BISCUIT_FAULT_PHRASE: Record<MiterSlotFault, string> = {
  size: 'is the wrong size for its biscuit',
  'no-miter': 'has no single miter to sit in',
  'off-face': 'runs off its miter face',
  'breaks-out': 'breaks out of the part',
  meets: 'runs into another cut, hole or joint',
};

/** A face slot's face in words (butt biscuits spec §9's `end / edge / face`): `the length min end`, `the width max edge`,
 *  `the thickness min face`, the side as stored (as a miter slot's `the length min end`). */
/** What a part's face across each dimension is called: its length END, width EDGE, thickness FACE (also the corner joints' end words, fu 503). */
export const FACE_NOUN: Record<Dimension, string> = { length: 'end', width: 'edge', thickness: 'face' };
const faceWords = (s: Pick<BiscuitSlot, 'face' | 'from'>) => `the ${s.face} ${s.from} ${FACE_NOUN[s.face]}`;

/** A biscuit slot fault an edit would ADD, as the refusal: `name` is the slotted part's display name. A miter biscuit slot
 *  (`addedMiterSlotFaults`; no `s`) reads the miter words, byte for byte as before. A FACE slot (`s`, `addedBiscuitSlotFaults`,
 *  butt biscuits spec §3.2) is named by its face and never by a miter: `This would run into Top's biscuit slot in the thickness
 *  min face — keep it clear or remove the slot first.` */
export function biscuitSlotFaultSentence(name: string, f: MiterSlotFault): string;
export function biscuitSlotFaultSentence(name: string, f: BiscuitSlotFault, s: Pick<BiscuitSlot, 'face' | 'from'>): string;
export function biscuitSlotFaultSentence(name: string, f: MiterSlotFault, s?: Pick<BiscuitSlot, 'face' | 'from'>): string {
  if (s && f !== 'no-miter') {
    const slot = `${name}'s biscuit slot in ${faceWords(s)}`;
    switch (f) {
      case 'size': return `This would make ${slot} the wrong size for its biscuit — remove the slot first.`;
      case 'off-face': return `This would leave ${slot} running off the ${FACE_NOUN[s.face]} — move or remove the slot first.`;
      case 'breaks-out': return `This would make ${slot} break out of the part — move or remove the slot first.`;
      case 'meets': return `This would run into ${slot} — keep it clear or remove the slot first.`;
    }
  }
  switch (f) {
    case 'size': return `This would make ${name}'s biscuit slot the wrong size for its biscuit — remove the slot first.`;
    case 'no-miter': return `This would leave ${name}'s biscuit slot without a miter face to sit in — remove the slot first.`;
    case 'off-face': return `This would leave ${name}'s biscuit slot off its miter face — move or remove the slot first.`;
    case 'breaks-out': return `This would make ${name}'s biscuit slot break out of the part — move or remove the slot first.`;
    case 'meets': return `This would run into ${name}'s biscuit slot — keep it clear or remove the slot first.`;
  }
}

/** A KEPT face slot fault's phrase (butt biscuits spec §9: the checks' `slot-fault` and the bench lines' ` — check:`): the miter
 *  biscuit slot's phrases, but `off-face` never names a miter face: it names the slot's own face by its noun (copy review fu 847
 *  F): `runs off its end`, `runs off its edge`, `runs off its face`, `face` the slot's stored face. */
const FACE_FAULT_PHRASE: Record<BiscuitSlotFault, (face: Dimension) => string> = {
  size: () => BISCUIT_FAULT_PHRASE.size,
  'off-face': (face) => `runs off its ${FACE_NOUN[face]}`,
  'breaks-out': () => BISCUIT_FAULT_PHRASE['breaks-out'],
  meets: () => BISCUIT_FAULT_PHRASE.meets,
};
export const biscuitSlotFaultNote = (f: BiscuitSlotFault, face: Dimension): string => FACE_FAULT_PHRASE[f](face);

/** A KEPT face slot fault as the checks list it (`slot-fault`, butt biscuits spec §9: one per slot and fault kind), named by
 *  size and face and, when that face has more than one face slot, its place among them in stored order (fu 779: `problemKey`
 *  keys a slot-fault by message): `<name>'s #<size> biscuit slot[ <k> of <n>] in the thickness min face <phrase>.` `b` is the
 *  part the slot is stored on. No length is printed. */
export function faceSlotCheckNote(name: string, b: Pick<Board, 'biscuitSlots'>, s: Pick<BiscuitSlot, 'id' | 'face' | 'from' | 'biscuit'>, f: BiscuitSlotFault): string {
  const onFace = (b.biscuitSlots ?? []).filter((o) => o.face === s.face && o.from === s.from);
  const k = onFace.findIndex((o) => o.id === s.id);
  const which = onFace.length > 1 && k >= 0 ? ` ${k + 1} of ${onFace.length}` : '';
  return `${name}'s ${biscuitSlotNoun(s.biscuit)}${which} in ${faceWords(s)} ${biscuitSlotFaultNote(f, s.face)}.`;
}

/** A biscuit slot's Plans key line (biscuits spec §5, `featureKeys.ts` kind `'biscuit'`): `Biscuit slot #<size>` (`Biscuit slot FF`, `Biscuit slot H9`). No end words
 *  (a corner's two parts share the line, as a spline slot's key), no length (the size says it). */
export const biscuitSlotKeyText = (size: BiscuitSize) => `Biscuit slot ${biscuitSizeLabel(size)}`;

/** A biscuit slot's line (biscuits spec §9, Ruling R3; copy review fu 831 A–C): the part diagram's note (inv 19: the HTML note,
 *  never a measured label) and, through `biscuitSlotRow`, Properties' row. `#<size> biscuit slot, its centre <along>[ and
 *  <across>], in the miter at the length <end> end`, `<end>` as stored, `place` `biscuitPlace`'s (along the slope from the long
 *  point, the other way from a named side; no across setting when centred across), `units` the document's:
 *  `#20 biscuit slot, its centre 1-13/16" from the long point, in the miter at the length min end` (a frame miter),
 *  `#20 biscuit slot, its centre 2-1/8" from the width min side and 11/16" from the long point, in the miter …` (a slid case
 *  miter). No place (null) prints none: `#20 biscuit slot in the miter …`. Its KEPT faults (`miterSlotFaults` on the part the slot
 *  is stored on, passed in, so this module stays free of the decider) noted as `miterSlotLine` notes a spline slot's:
 *  ` — check: <phrase>` with `BISCUIT_FAULT_PHRASE`, then `(and N more)`. */
export function biscuitSlotNote(size: BiscuitSize, end: CutFrom, faults: readonly MiterSlotFault[], place: BiscuitPlace | null, units: Units): string {
  const at = placeText(place, units);
  return checked(`${biscuitSlotNoun(size)}${at} in the miter at the length ${end} ${endWord('length')}`, faults.map((f) => BISCUIT_FAULT_PHRASE[f]));
}

/** One face-slot setting in the house form: `3" from the width min side`. */
const faceSettingText = (p: FaceSetting, units: Units) => `${formatLength(p.d, units)} from the ${p.dim} ${p.side} side`;

/** A FACE biscuit slot's line (butt biscuits spec §8.4, BI-R16's form, every distance to the slot's CENTRE; the part diagram's
 *  note, inv 19: the HTML note, never a measured label): `#20 biscuit slot in the length min end, its centre 3" from the width min
 *  side` and, only when the slot is not centred across its face, ` and 1/2" from the thickness min side`. The face is named as
 *  `faceWords` names it (`end` / `edge` / `face`), `place` is `faceSlotPlace`'s. Its KEPT faults (`biscuitSlotFaults`, passed in,
 *  so this module stays free of the decider) are noted as the miter slot's are: ` — check: <phrase>`, then `(and N more)`. Copy
 *  draft, copy review owed. */
export function faceBiscuitNote(s: Pick<BiscuitSlot, 'face' | 'from' | 'biscuit'>, place: FacePlace, faults: readonly BiscuitSlotFault[], units: Units): string {
  const across = place.across === null ? (place.amid ? ' and centred across' : '') : ` and ${faceSettingText(place.across, units)}`;
  return checked(`${biscuitSlotNoun(s.biscuit)} in ${faceWords(s)}, its centre ${faceSettingText(place.along, units)}${across}`, faults.map((f) => biscuitSlotFaultNote(f, s.face)));
}

/** The cut list's biscuit slot line (biscuits spec §9; copy review fu 831 B): `<N> #<size> biscuit slot(s) in the miter at the
 *  length <end> end`, equal slots at one end counted together (the caller groups by the across setting too, exactly); no
 *  along-position (the slots of a group sit at different stations); a SLID group's across setting after the noun, to the centres:
 *  `3 #20 biscuit slots, centres 11/16" from the long point, in the miter …` (`1 #20 biscuit slot, centre …` for one), `across` being
 *  `biscuitPlace`'s (null: centred, nothing printed, or `, centred across,` for the middle one of three rows, `amid`); a KEPT fault noted as the note and the Properties row do (the one `checked`). */
export function biscuitSlotCutLine(n: number, size: BiscuitSize, end: CutFrom, faults: readonly MiterSlotFault[], across: BiscuitSetting | null, units: Units, amid = false): string {
  const slid = across === null ? (amid ? ', centred across,' : '') : `, ${n === 1 ? 'centre' : 'centres'} ${settingText(across, units)},`;
  return checked(`${n} ${biscuitSlotNoun(size)}${n === 1 ? '' : 's'}${slid} in the miter at the length ${end} ${endWord('length')}`, faults.map((f) => BISCUIT_FAULT_PHRASE[f]));
}

/** The kinds of miter slot a part carries, in words for the Refine note and Stretch (biscuits spec §9): `splined`,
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
/** `a`, `a and b`, `a, b and c`. */
const listed = (xs: readonly string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** The hardware type the planner creates when none is marked with the size (spec §8.3, C8): `#10 biscuits`. */
export const biscuitTypeName = (size: BiscuitSize) => `${biscuitSizeLabel(size)} biscuits`;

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

/** An end that already has biscuit slots (spec §8.3); the same sentence from Spline and Dowel the miters (both ways). */
export const biscuitAlready = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} is already biscuited; remove its biscuit slots first.`;
export const splineAlreadyBiscuited = biscuitAlready;
export const dowelAlreadyBiscuited = biscuitAlready;
/** An end that already has spline slots or an entering dowel bore (spec §8.3): the other planners' own words. */
export const biscuitAlreadySplined = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} is already splined; remove its slots first.`;
/** The end's kerfs leave no room for the biscuits (fu 802). Draft words (copy review owed). */
export const biscuitKeysInTheWay = (name: string, end: CutFrom) =>
  `The key kerfs in ${endMiter(name, end)} leave no room for the biscuits — remove the keys, biscuit the miter, then key it again.`;
export const biscuitAlreadyDowelled = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} is already dowelled; remove its dowels first.`;

/** No room on the miter for one biscuit of `size` (Auto: `#0`, the smallest) across or along it (spec §8.2). */
export const biscuitTooSmall = (a: string, b: string, size: BiscuitSize) => `The miter between ${a} and ${b} is too small for ${biscuitSizeWithArticle(size)} biscuit.`;
/** Typed Rows 2 or 3 with no room for them across the miter at `size` (doubled biscuits spec §8.4; with Size Auto, the smallest
 *  size tried, C10). */
export const biscuitNoRoomRows = (a: string, b: string, size: BiscuitSize, rows: 2 | 3 = 2) =>
  `The miter between ${a} and ${b} has no room for ${rows} rows of ${biscuitSizeLabel(size)} biscuits.`;
/** A typed Count that does not fit the miter's run with its gaps (spec §8.2). */
export const biscuitTooShort = (a: string, b: string, n: number, size: BiscuitSize) =>
  `The miter between ${a} and ${b} is too short for ${n} ${biscuitSizeLabel(size)} ${n === 1 ? 'biscuit' : 'biscuits'}.`;
/** A rectangular cut on the part where the biscuit slots would go that no stop clears (SM-R14's rule; a draft beyond §8's list). */
export const biscuitCutInTheWay = (name: string) => `A cut in ${name} sits where the biscuit slots would go — move or remove the cut first.`;

/** A planned biscuit slot the decider faults (spec §8.3: named by kind, in the decider's order). */
export function biscuitFault(name: string, end: CutFrom, f: MiterSlotFault): string {
  const at = `The biscuit slot in ${endMiter(name, end)}`;
  switch (f) {
    case 'size': return `${at} would be the wrong size for its biscuit.`;
    case 'no-miter': return `${at} would have no single miter to sit in.`;
    case 'off-face': return `${at} would run off its miter face.`;
    case 'breaks-out': return `${at} would break out of the part.`;
    case 'meets': return `${at} would run into another cut, hole or joint.`;
  }
}

/** Biscuit again's miter planner (Biscuit again spec §4 step 4, C6): a scope's kept corners whose sizes differ (copy draft). */
export const BISCUIT_AGAIN_MIXED = 'These corners have different biscuit sizes — pick a Size to biscuit them again.';
/** Biscuit again, both planners (spec §4 step 1): no selected joint holds biscuit slots (copy draft). */
export const BISCUIT_AGAIN_NOTHING = 'Nothing to biscuit again: none of these joints has biscuit slots.';
/** Biscuit again's butt planner (spec §4 step 5, C3): the tail on a skipped joint's reason; `buttSkipped` adds the full stop. */
export const BISCUIT_AGAIN_KEPT = ' — its old biscuits are kept';
/** Remove biscuits (spec §5 step 5): no selected part holds a biscuit slot of the panel's kind (copy draft). */
export const BISCUIT_REMOVE_NOTHING = 'Nothing to remove: none of these parts has biscuit slots.';
/** Biscuit again and Remove biscuits (spec §4 "Shared storage", C9): a written part's slot list is shared with an unselected
 *  part (`sharedOutsideSelection`'s pair, display names; copy draft). */
export const biscuitAgainLinked = (part: string, other: string) => `${part} is linked to ${other}, which isn't selected — select it too.`;
/** Biscuit again (butt joints), code review M8: two joints meet ONE slot of a third part (the two parts overlap there). Refused whole. */
export const biscuitAgainShared = (a: string, b: string, part: string) => `${a} and ${b} both meet the same biscuit slot in ${part} — they overlap there. Move one of them, then biscuit again.`;

/** A corner across a definition's boundary (C14), a Shape whose corners disagree, and the link post-condition. */
export const biscuitOutsideDefinition = (name: string, definition: string) =>
  `${name}'s partner is outside ${definition}, so ${definition}'s other copies would get a slot with no biscuit — biscuit the copies together or make this one unique.`;
export const biscuitLinkedDisagree = (names: readonly string[]) =>
  `${names.join(', ')} are linked, but their corners would give them different biscuit slots — unlink them first.`;
export const biscuitLinkSplit = (names: readonly string[]) =>
  `${names.join(', ')} are linked, and not all of them would get the same biscuit slots — select every one's corners or unlink first.`;

/** The success note (spec §8.3; doubled biscuits spec §8.2, fu 861 item 2: it names the size): `Biscuited 4 corners, 3 #20
 *  biscuits each`; doubled `Biscuited 4 corners, 2 rows of 3 #20 biscuits each`; `Biscuited 4 corners with #20 biscuits` when Auto
 *  gave the corners different counts or rows (KM-R8's rule widened to rows: `perCorner` or `rows` null). */
export function biscuitedNote(corners: number, perCorner: number | null, size: BiscuitSize, rows: RowCount | null): string {
  const head = `Biscuited ${corners} ${corners === 1 ? 'corner' : 'corners'}`;
  if (perCorner === null || rows === null) return `${head} with ${biscuitSizeLabel(size)} biscuits`;
  const each = `${perCorner} ${biscuitSizeLabel(size)} ${perCorner === 1 ? 'biscuit' : 'biscuits'} each`;
  return rows > 1 ? `${head}, ${rows} rows of ${each}` : `${head}, ${each}`;
}

/*
 * ---- The Biscuit the miters panel and the Properties row (biscuits spec §8.1, §8.3). Copy draft, copy review owed. ----
 */

export const BISCUIT_HEADING = 'Biscuit the miters';
export const BISCUIT_BUTTON = 'Biscuit the miters';
export const BISCUIT_FIELD_SIZE = 'Size';
export const BISCUIT_FIELD_COUNT = 'Count';
export const BISCUIT_FIELD_ROWS = 'Rows';
/** The Rows select's option labels (fu 833, 851, 864): Auto, one row, two, three (biscuits only). */
export const BISCUIT_ROWS_LABEL: Record<'auto' | '1' | '2' | '3', string> = { auto: 'Auto', '1': '1', '2': '2', '3': '3' };
export const BISCUIT_SIZE_AUTO = 'Auto';
/** The size select's labels, by size. */
export const BISCUIT_SIZE_LABEL: Record<BiscuitSize, string> = { '0': '#0', '10': '#10', '20': '#20', H9: 'H9', FF: 'FF' };
/** The ONE printed form of a size (fu 848): `#0`, `#10`, `#20`, `H9`, `FF`; every sentence below reads it. */
export const biscuitSizeLabel = (size: BiscuitSize): string => BISCUIT_SIZE_LABEL[size];
/** With its indefinite article: `a #0`, `an FF`, `an H9` (the sound of the first letter: "eff-eff", "aitch"). */
export const biscuitSizeWithArticle = (size: BiscuitSize): string => `${size === 'H9' || size === 'FF' ? 'an' : 'a'} ${biscuitSizeLabel(size)}`;

/** A biscuit slot's Properties row (spec §8.3; copy review fu 831 A–C): read-only, the diagram's note's words exactly
 *  (`biscuitSlotNote`: `#20 biscuit slot, its centre 1-13/16" from the long point, in the miter at the length min end`), then a
 *  KEPT fault as the spline rows note one (` — check: <phrase>`, then `(and N more)`). `place` is `biscuitPlace`'s. */
export function biscuitSlotRow(s: { biscuit: BiscuitSize; end: CutFrom }, units: Units, place: BiscuitPlace | null, faults: readonly MiterSlotFault[] = []): string {
  return biscuitSlotNote(s.biscuit, s.end, faults, place, units);
}

/*
 * ---- Biscuit the joints (butt biscuits spec §8): the planner's sentences (copy review fu 847). The planner (`biscuits.ts`
 *      `buttBiscuitPlan`) is numbers-only and returns these: a joint is named by its parts, a slot by its size; only the too
 *      narrow and too thin skips print lengths, the numbers the planner passes formatted here with the document's units. ----
 */

/** A stock face in words, as stored: `length min end`, `width max edge`, `thickness min face`. */
export const faceWord = (face: Dimension, from: CutFrom) => `${face} ${from} ${FACE_NOUN[face]}`;

/** The section's heading, button and list heading (spec §8.1, §8.4). */
export const BUTT_HEADING = 'Biscuit the joints';
export const BUTT_BUTTON = 'Biscuit the joints';
export const FACE_SLOTS_HEADING = 'Biscuit slots';

/** The section's count of offered joints (spec §8.1; copy review fu 847 A), from their kinds: `8 joints` when every one is of one
 *  kind group, `8 joints: 6 butt, 2 edge` when mixed (butt: the end classes, `end-face`, `end-edge`; edge: the edge classes,
 *  `edge-edge`, `edge-face`); `1 joint` for one. */
export function buttJointsCount(kinds: readonly ButtKind[]): string {
  const n = kinds.length;
  const butt = kinds.filter((k) => k.startsWith('end')).length;
  const head = `${n} ${n === 1 ? 'joint' : 'joints'}`;
  return butt === 0 || butt === n ? head : `${head}: ${butt} butt, ${n - butt} edge`;
}
/** No offered joint among the selected parts (spec §8.1). */
export const BUTT_NO_JOINT = 'Select two or more parts that meet square: an end or an edge against a face, an edge or an end.';
/** A typed Count that is not a whole number in 1..24 (spec §8.2). */
export const BUTT_COUNT = 'Count is a whole number from 1 to 24.';
/** A leaning part in an offered joint (spec §8.1, a whole-action refusal). */
export const buttLeaning = (name: string) => `${name} leans — clear the lean before biscuiting its joints.`;

/** A skipped joint (spec §8.1, the user's ruling 2026-11-06), one sentence: `Skipped Top rail – Left stile: too narrow for a #0
 *  biscuit.` */
export const buttSkipped = (a: string, b: string, reason: string) => `Skipped ${a} – ${b}: ${reason}.`;
/** Its reasons (copy review fu 847 C). The run left between the stops has no room for the size's chord: `the joint is 2" long,
 *  and a #0 biscuit needs 2-7/16"`, `run` the contact's long side FLOORED and `need` (the chord plus the stops the planner used)
 *  CEILED to the grid by the planner, and again here to the display tick (a coarser precision), so a skipped joint's run never
 *  reads at or above its need, and the need is never understated. */
export const buttTooNarrow = (size: BiscuitSize, run: number, need: number, units: Units) =>
  `the joint is ${formatLength(floorToTick(run, units), units)} long, and ${biscuitSizeWithArticle(size)} biscuit needs ${formatLength(ceilToTick(need, units), units)}`;
/** Beside Size on Auto: the face-frame sizes the shop has a cutter for (fu 860). */
export const BISCUIT_AUTO_SMALL = 'Auto may also use';
/** On Auto only (Rows Auto or 1), appended to a joint's too-narrow reason at #0, Auto's last size (face-frame biscuits spec §5.3;
 *  fu 861 items 6, 8): the small sizes that DO fit this joint with one row, in the order given (the planner passes H9 then FF).
 *  `[]` reads nothing. Decided by the layout's `narrow` flag and a real one-row layout, never by the text. */
export const buttPickSmall = (fits: readonly BiscuitSize[]): string =>
  fits.length === 0 ? ''
    : fits.length === 1 ? ` — ${biscuitSizeWithArticle(fits[0]!)} biscuit fits; pick it in Size`
      : ` — ${fits.map((z) => BISCUIT_SIZE_LABEL[z]).join(' and ')} biscuits fit; pick one in Size`;
/** A part's extent along its slot's normal is less than the size's depth and a wall: `Divider is too thin for a #0 biscuit
 *  (needs 7/16")`, `need` the depth and a wall CEILED (the planner's grid, then the display tick). */
export const buttPartTooThin = (name: string, size: BiscuitSize, need: number, units: Units) =>
  `${name} is too thin for ${biscuitSizeWithArticle(size)} biscuit (needs ${formatLength(ceilToTick(need, units), units)})`;
/** The contact's SHORT side cannot hold the slot's width and a wall each side (BB-R26): `the joint is too thin for a #0 biscuit
 *  (needs 5/16")`, `need` the width and two walls CEILED as `buttPartTooThin`'s. */
export const buttTooThin = (size: BiscuitSize, need: number, units: Units) =>
  `the joint is too thin for ${biscuitSizeWithArticle(size)} biscuit (needs ${formatLength(ceilToTick(need, units), units)})`;
/** Two rows, or three, do not fit the contact's short side (doubled biscuits spec §8.5): `the joint is too thin for 2 rows of #20 biscuits
 *  (needs 11/16")`, `need` the least width that takes them (`rowsNeed`), CEILED by the planner's grid, then the display tick. */
export const buttTooThinRows = (size: BiscuitSize, need: number, units: Units, rows: 2 | 3 = 2) =>
  `the joint is too thin for ${rows} rows of ${biscuitSizeLabel(size)} biscuits (needs ${formatLength(ceilToTick(need, units), units)})`;
/** A face slot already inside the contact (copy review fu 847 E; `buttBiscuitedNote` groups it when it repeats). */
export const buttAlreadyBiscuited = 'already biscuited (remove the slots there first)';
/** A slot, kerf, bore, mortise, tenon, dovetail or box-joint cut at the contact. */
export const buttAlreadyJoined = (name: string, face: Dimension, from: CutFrom) => `${name}'s ${faceWord(face, from)} is already joined`;
/** An angle cut, curve or profile whose waste meets the contact. */
export const buttShaped = (name: string, face: Dimension, from: CutFrom) => `${name}'s ${faceWord(face, from)} is shaped where they meet`;
/** A typed Count that does not fit the run with its gaps. */
export const buttTooShortFor = (n: number, size: BiscuitSize) => `too short for ${n} ${biscuitSizeLabel(size)} ${n === 1 ? 'biscuit' : 'biscuits'}`;
/** A rectangular cut or an edging no stop clears (a draft beyond §8's list). */
export const buttInTheWay = (name: string) => `a cut or edging on ${name} is in the way`;

/** A planned face slot the decider faults (spec §8.3): a skip reason (the controller's ruling, fix round 1: the user's skip-and-name
 *  rule covers it, C11), named by the decider's first fault (copy review fu 847 D): `its slot in Top's thickness min face would meet
 *  another slot, hole or cut in Top`. */
export function buttFaultReason(name: string, face: Dimension, from: CutFrom, f: 'size' | 'off-face' | 'breaks-out' | 'meets'): string {
  const at = `its slot in ${name}'s ${faceWord(face, from)}`;
  switch (f) {
    case 'size': return `${at} would be the wrong size for its biscuit`;
    case 'off-face': return `${at} would run off the ${FACE_NOUN[face]}`;
    case 'breaks-out': return `${at} would break out of the part`;
    case 'meets': return `${at} would meet another slot, hole or cut in ${name}`;
  }
}

/** The document rules (spec §8.1: the miter planner's, in joint words). */
export const buttOutsideDefinition = (name: string, definition: string) =>
  `${name}'s partner is outside ${definition}, so ${definition}'s other copies would get a slot with no biscuit — biscuit the copies together or make this one unique.`;
export const buttLinkedDisagree = (names: readonly string[]) =>
  `${names.join(', ')} are linked, but their joints would give them different biscuit slots — unlink them first.`;
export const buttLinkSplit = (names: readonly string[]) =>
  `${names.join(', ')} are linked, and not all of them would get the same biscuit slots — select every one's joints or unlink first.`;

/** The action's note (spec §8.3): `Biscuited N joints.`, with the sizes when more than one was used (`Biscuited 6 joints with #20 and
 *  #10 biscuits.`) or the one is a face-frame size, which needs a cutter of its own (`Biscuited 1 joint with FF biscuits.`, fu 860), and the doubled joints (doubled biscuits spec §8: `Biscuited 6 joints in 2 rows.` when every one has two rows,
 *  `Biscuited 6 joints, 2 in 2 rows.` when some do, `…, 2 in 2 rows and 1 in 3 rows.` with `tripled` ones too, fu 864), or `Nothing biscuited.` when every joint was skipped; then the skips (copy review fu 847 B), grouped by IDENTICAL
 *  reason in the order of each reason's first skip: a reason given twice or more is ONE sentence, capitalised, its joints listed
 *  (`Already biscuited (remove the slots there first): Left – Bottom, Right – Bottom and Divider – Bottom.`), a reason given once
 *  its own `buttSkipped` sentence. */
export function buttBiscuitedNote(joints: number, sizes: readonly BiscuitSize[], skipped: readonly { a: string; b: string; reason: string }[], doubled = 0, tripled = 0): string {
  const many = ([[2, doubled], [3, tripled]] as const).filter(([, n]) => n > 0);
  const rows = many.length === 0 ? '' : many[0]![1] === joints ? ` in ${many[0]![0]} rows` : `, ${listed(many.map(([r, n]) => `${n} in ${r} rows`))}`;
  const head = joints === 0 ? 'Nothing biscuited.'
    : `Biscuited ${joints} ${joints === 1 ? 'joint' : 'joints'}${sizes.length > 1 || sizes.some((z) => SMALL_BISCUIT_SIZES.includes(z)) ? ` with ${listed(sizes.map((z) => biscuitSizeLabel(z)))} biscuits` : ''}${rows}.`;
  const groups = new Map<string, { a: string; b: string }[]>();
  for (const s of skipped) groups.set(s.reason, [...(groups.get(s.reason) ?? []), s]);
  const lines = [...groups].map(([reason, js]) => (js.length === 1 ? buttSkipped(js[0]!.a, js[0]!.b, reason)
    : `${cap(reason)}: ${listed(js.map((j) => `${j.a} – ${j.b}`))}.`));
  return [head, ...lines].join(' ');
}

/*
 * ---- Every other reader (butt biscuits spec §9). Copy draft, copy review owed. ----
 */

/** The cut list's face slot line (butt biscuits spec §9, BI-R16's form, to the CENTRES): one group of a part's face slots that
 *  agree on every stored field but `station` (the caller groups, `cutlist.ts`), so they share one face, one chord direction and
 *  one across place, and every centre is printed (inv 18: nothing machined is hidden): `2 #20 biscuit slots in the length max
 *  end, centres 3" and 8-1/4" from the width min side`, `1 #20 biscuit slot …, centre 5" from …`, and, only when the group is
 *  not centred across its face, `, 1/4" from the thickness min side`. `places` are `faceSlotPlace`'s, one per slot in stored
 *  order; a KEPT fault noted as every bench line notes one (`checked`). Copy draft, copy review owed. */
export function faceBiscuitCutLine(s: Pick<BiscuitSlot, 'face' | 'from' | 'biscuit'>, places: readonly FacePlace[], faults: readonly BiscuitSlotFault[], units: Units): string {
  const n = places.length;
  const first = places[0]!;
  const centres = listed(places.map((p) => formatLength(p.along.d, units)));
  const along = `${n === 1 ? 'centre' : 'centres'} ${centres} from the ${first.along.dim} ${first.along.side} side`;
  const across = first.across === null ? (first.amid ? ', centred across' : '') : `, ${faceSettingText(first.across, units)}`;
  return checked(`${n} ${biscuitSlotNoun(s.biscuit)}${n === 1 ? '' : 's'} in ${faceWords(s)}, ${along}${across}`, faults.map((f) => biscuitSlotFaultNote(f, s.face)));
}
/** Refine's kept-kind word for a part with face slots (`leanKeep.ts`): never containing `biscuited miters`. */
export const FACE_BISCUITS_KIND = 'biscuited joints';
/** Stretch (inv 64): a spanning part with face slots refuses whole. */
export const biscuitSlotsAcross = (part: string) => `${part} has biscuit slots, so it can't be stretched — move the line off it.`;
/** Dovetails and box joints (C10): a face slot ON the end's (or a lipped J edge's) face, where the joint goes:
 *  `Back has biscuit slots in its length min end, where the dovetails go — remove them first.` */
export const faceSlotsOnJointEnd = (part: string, joint: 'dovetails' | 'box joints', d: Dimension, end: CutFrom) =>
  `${part} has biscuit slots in its ${d} ${end} ${FACE_NOUN[d]}, where the ${joint} go — remove them first.`;
/** THE `JointKind.endRefusal` of dovetails and box joints (C10, narrowed by fu 857): the ON sentence for end `end` of `d`, or null
 *  (`faceSlotsAtEnd`). A slot set out from the end is rebased by the move and judged on the trial parts instead. Here rather than in
 *  `biscuitSlots.ts` (which prints nothing, no → units edge): it returns words. */
export const faceSlotEndRefusal = (joint: 'dovetails' | 'box joints') => (b: Pick<Board, 'biscuitSlots'>, d: Dimension, end: CutFrom, name: string): string | null =>
  faceSlotsAtEnd(b, end, d) ? faceSlotsOnJointEnd(name, joint, d, end) : null;
/** A face slot the planned joint would cut into (fix round 1 ruling: the planners confirm every face slot on the trial parts,
 *  `addedBiscuitSlotFaults`): `The dovetails would cut into Side left's biscuit slot in the thickness min face — move or remove
 *  the slot first.` */
export const faceSlotCutByJoint = (part: string, joint: 'dovetails' | 'box joints' | 'dowel bores', s: Pick<BiscuitSlot, 'face' | 'from'>) =>
  `The ${joint} would cut into ${part}'s biscuit slot in ${faceWords(s)} — move or remove the slot first.`;

/** The panels' count beside Biscuit again / Remove biscuits (Biscuit again spec §6): `3 biscuit slots`, `1 biscuit slot`. */
export const biscuitSlotsCount = (n: number) => `${n} biscuit slot${n === 1 ? '' : 's'}`;
/** Remove biscuits' note (spec §6): `Removed 3 biscuit slots.` */
export const biscuitsRemovedNote = (n: number) => `Removed ${biscuitSlotsCount(n)}.`;
/** The two buttons (spec §6). */
export const BISCUIT_AGAIN_BUTTON = 'Biscuit again';
export const BISCUIT_REMOVE_BUTTON = 'Remove biscuits';

/** A biscuited corner's Plans key line (slot joint callouts spec §4.1): `Biscuited miter, 3 #20 biscuits` (miter), `Biscuit joint,
 *  4 FF biscuits` (face). `count` is the TOTAL; `rows` 2 or 3 (the caller passes it only from `printedRows`, so it divides `count`) prints
 *  `2 rows of <count / 2> #10 biscuits each` (the user's ruling 2026-11-13: `each`, as `biscuitedNote` says it). The noun is
 *  plural unless the printed count is 1. */
export function biscuitJointKeyText(kind: 'miter' | 'face', size: BiscuitSize, count: number, rows: RowCount): string {
  const per = count / rows;
  const noun = per === 1 ? 'biscuit' : 'biscuits';
  const lead = kind === 'miter' ? 'Biscuited miter' : 'Biscuit joint';
  return `${lead}, ${rows > 1 ? `${rows} rows of ${per}` : `${per}`} ${biscuitSizeLabel(size)} ${noun}${rows > 1 ? ' each' : ''}`;
}
