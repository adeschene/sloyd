import type { Board, CutFrom, Dimension, RoundTenon } from './types';
import { roundPinFaults, shoulderAt, tenonFaults, tenonTip, type RoundPinFault, type TenonFault, type TenonFeature } from './roundTenons';
import type { RoundPin } from './tenonJoints';
import { formatLength, imperialAt, isMetric, type Units } from '../units/length';
import { faceOptionText, holeLengthText, taperAngleText, tiltAngleText } from './holeText';
import { joinNames } from './cornerText';

/** The words for a feature a tenon would run into (round tenons spec §3.2), verbatim. */
const FEATURE_WORD: Record<TenonFeature, string> = {
  cut: 'a rectangular cut',
  'angle-cut': 'an angle cut',
  hole: 'a hole',
  curve: 'a curve',
  profile: 'a profile',
  band: 'a band',
  mortise: 'a mortise',
};

/** The store's refusals that are not faults (ruling T8b: an action never reports success for doing nothing), verbatim. */
export const TENON_END_TAKEN = 'This end already has a round tenon.';
export const TENON_END_FIXED = "A round tenon can't change ends — remove it and add one at the other end.";
export const TENON_SIZE_POSITIVE = "A round tenon's diameter and length must be more than zero.";
/** Apron tenons spec §6 (new copy, to the copy-review follow-up): a round tenon on an end that carries a rectangular tenon,
 *  and a round tenon that would reach the rectangular tenon at the other end (`rectTenonFaults` judges the rectangular one:
 *  its `end` and `clear`, the ONE decider of what may share a part with it). */
export const TENON_END_RECT = 'This end already has a tenon.';
export const TENON_MEETS_RECT = 'The round tenon would run into the tenon at the other end — shorten one.';

/** Why joinery leaves a part with a round tenon alone (fu 460 D2, the round-1 frame, counted as fu 972): never grown, trimmed
 *  or moved, as a rect-jointed or slotted part (`recipes.ts` `leftAloneReason`). `b` is the part as `flatDocument` resolved
 *  it. The skip reason and, at the ruled-out line's place, the pre-call's note. */
export const roundTenonedLeftAlone = (part: string, b: Pick<Board, 'tenons'>) =>
  `${part} has ${(b.tenons?.length ?? 0) === 1 ? 'a round tenon' : 'round tenons'}, so joinery leaves its size and place alone`;

/** Copy (verbatim, Global Constraints): a leg found under a seat whose top tenon is not seated in it (round tenons spec
 *  §6.4, the stale-socket note's tenon twin). */
export const tenonStale = (leg: string) => `${leg}'s tenon no longer fits its socket — Bore leg sockets again.`;
/** Bore leg sockets' sentence for a leg whose fitted tenon would fault (spec §6.1): the leg named, then the fault. */
export const legTenonFaulted = (leg: string, f: TenonFault) => `${leg}'s tenon: ${tenonFaultText(f)}`;

/** Bore leg sockets with "Tenon the legs" ticked (fu 1123, the user's approved words 2026-12-18; the plural forms Claude's): a
 *  leg's copies (Shape users or placements) that cannot all take one tenon. Never the seat-copies refusal (`socketsDisagree`,
 *  `legSockets.ts`), whose "Its copies" are the seat's. The remedy ends name both copy kinds' actions (Unlink; Make Unique). */
const BORE_ALONE = 'To bore the sockets alone, clear "Tenon the legs".';
/** Case (i): `strays` are copies of `leg` that stand under no seat (`fitLegs` cannot judge them). */
export const legCopiesOffSeat = (leg: string, strays: readonly string[]) =>
  strays.length === 1
    ? `${strays[0]} is a copy of ${leg} but stands under no seat, so it can't take the same tenon — move it back under, or unlink it or make it unique first. ${BORE_ALONE}`
    : `${joinNames(strays)} are copies of ${leg} but stand under no seat, so they can't take the same tenon — move them back under, or unlink them or make them unique first. ${BORE_ALONE}`;
/** fu 1125 (linked-height spec D2, amended at build): a linked, seated leg with fitted ends refuses a typed move that would re-fit
 *  them (the follow re-seats the leg along its axis and re-levels its ends, which are stored on the Shape its copies share). */
export const fittedMoveLinked = (name: string, copies: readonly string[]) =>
  `${name} shares its fitted ends with ${joinNames(copies)} (linked): unlink it to move it alone.`;
/** Case (ii): every copy stands under a seat, but they would store different tenons, lengths or positions; `names` the
 *  representative first, then each copy that differs. */
export const legCopiesDisagree = (names: readonly string[]) =>
  `${joinNames(names)} are copies of one leg but would take different tenons — stand them alike, or unlink one or make it unique first. ${BORE_ALONE}`;

/** The ONE home of the tenon fault copy (Global Constraints, verbatim). Pure: imports nothing from store or panels. */
export function tenonFaultText(f: TenonFault): string {
  switch (f.kind) {
    case 'too-wide': return "A round tenon must be narrower than the part's section.";
    case 'too-long': return 'The tenons would meet — shorten one.';
    case 'cut-reaches-shoulder': return "The end's cut reaches the shoulder — lengthen the tenon.";
    case 'shoulder-past-end': return 'The angled shoulder would run past the end — lengthen the tenon.';
    case 'meets-feature':
      return `The tenon would run into ${f.feature ? FEATURE_WORD[f.feature] : 'a feature'} — move it or remove it first.`;
    // Fu 449 (tapered sockets spec §8, approved words, in this copy's sentence form).
    case 'taper-closes': return 'The taper closes before the tip — shorten the tenon or reduce the taper.';
    // Fu 1099 (b) (wedged round tenons spec §9, approved words); the fat end reuses the rect tenon's words verbatim.
    case 'wedges': return "The wedge kerf doesn't fit: make it shallower than the tenon and narrower than its tip.";
    case 'wedge-fat': return "The wedges' fat end must be thicker than the kerf — type a thicker fat end, or clear it for Auto.";
  }
}

/** Fu 1099 (b) (wedged round tenons spec §9, approved): the Round tenon row's spread select and its two options. */
export const WEDGE_SPREAD_LABEL = 'Wedge spreads along';
export const WEDGE_SPREAD_OPTION = { width: 'The width', thickness: 'The thickness' } as const;

/** Fu 1099 (h) (wedge angle spec §4, approved): the refusal of a typed turn outside the bound. */
export const WEDGE_TURN_BOUND = 'Type a turn between \u221290\u00b0 and 90\u00b0.';

/** Fu 1099 (h) (wedge angle spec §9, approved): the turn field's label, the button and the note when the kerf is already square. */
export const WEDGE_TURN_LABEL = 'Wedge turned';
export const squareButtonText = (receiver: string) => `Square to ${receiver}'s grain`;
export const squareNoteText = (receiver: string) => `Square to ${receiver}'s grain.`;

/** Fu 1099 (b) (wedged round tenons spec §9, approved): a wedged round tenon whose wedge spreads across its through receiver's grain. */
export const roundWedgeAcrossGrainNote = (receiver: string) =>
  `This wedge spreads across ${receiver}'s grain and could split it — turn it to spread along the grain, or check ${receiver}'s grain.`;

/** The shoulder's distance from the OTHER end, at the centre (where the axis meets that end's face: `shoulderAt` with a
 *  zero length is that point). The ONE home of the number the bench line and the Properties readout both print. */
export function shoulderFromFarEnd(b: Board, t: RoundTenon): number {
  const far = shoulderAt(b, { end: t.end === 'min' ? 'max' : 'min', length: 0 });
  return Math.abs(shoulderAt(b, t) - far);
}

/**
 * One round tenon as a bench line (round tenons spec §8): THE one home of the string (invariant 19). Every length through the
 * document's units (inv 52), the diameter at a hole's precision (`holeLengthText`), so a tenon and its socket read the same
 * number. `<s>` is the shoulder's distance from the OTHER end at the centre: where the axis meets that end's face, square or
 * mitered (`shoulderAt` with a zero length is that point), never its long point. A far end with any other cut (a bevel, a
 * chamfer, a second cut: `endCutOf`'s `'other'`) is measured from its uncut END FACE, as `shoulderAt` models it — right for a
 * corner chamfer, which leaves the axis on the square face; approximate for a cut that crosses the axis. Printed for every
 * STORED tenon; a faulted one (kept, not built) ends with its first fault and how many more (ruling T6b, `holeLine`'s shape).
 */
/** A tapered tenon's words (fu 449, tapered sockets spec §8), after its length on the bench line and in the Plans key: `, 6° taper
 *  (7/8" at the tip)`; empty for a straight tenon. THE one home of the string (inv 19). */
export function tenonTaperWords(t: RoundTenon, units: Units): string {
  return t.taper !== undefined ? `, ${taperAngleText(t.taper)} taper (${tenonDiameterText(t, tenonTip(t), units)} at the tip)` : '';
}

/** A wedged tenon's words (fu 1099 (b), wedged round tenons spec §9, approved), after its taper words on the bench line and in the
 *  Plans key: the rect tenon's kerf words with the spread, `, 1 wedge kerf 1" deep, 1/16" kerf, spreading along the width — make 1
 *  wedge per tenon`; empty for an unwedged tenon. THE one home of the string (inv 19). */
export function tenonWedgeWords(t: RoundTenon, units: Units): string {
  if (t.wedges === undefined || t.wedgeDepth === undefined || t.wedgeKerf === undefined || t.wedgeSpread === undefined) return '';
  // Fu 1099 (h) (spec §9): a turned kerf prints the SIGNED turn as the Wedge turned field shows it (U+2212 minus), from the
  // spread's own dimension toward the other; absent or 0 is today's words.
  const a = t.wedgeAngle ?? 0;
  const way = a === 0 ? `along the ${t.wedgeSpread}`
    : `${a < 0 ? '\u2212' : ''}${taperAngleText(Math.abs(a))} from the ${t.wedgeSpread} toward the ${t.wedgeSpread === 'width' ? 'thickness' : 'width'}`;
  return `, 1 wedge kerf ${formatLength(t.wedgeDepth, units)} deep, ${formatLength(t.wedgeKerf, units)} kerf, spreading ${way} — make 1 wedge per tenon`;
}

/** A round tenon's diameter `v` (its shoulder's, or a tapered one's tip) as printed: THE one home for the bench line, the Plans
 *  key and the Round tenons field. A hole's diameter (`holeLengthText`) for a straight tenon; a TAPERED one's (fu 449) at 1/64"
 *  at least, as a pitch is, because Bore leg sockets fits its shoulder to a 1/64" size and the seat tolerance is 1/64": a
 *  1-1/64" shoulder printed `1"` would be cut wrong by the whole tolerance. Metric: mm to one decimal either way. */
export function tenonDiameterText(t: Pick<RoundTenon, 'taper'>, v: number, units: Units): string {
  if (t.taper === undefined || isMetric(units)) return holeLengthText(v, units, 'diameter');
  return formatLength(v, imperialAt(Math.max(units.precision, 64)));
}

/** Fu 478 (F11): squares a sloped shoulder by hand, on a part that is no stretcher. */
export const SQUARE_THE_SHOULDER = 'Square the shoulder';

/** A sloped shoulder's words (fu 478, F9): per section dimension the cut's angle off square and the edge the stock runs longer on;
 *  empty when square. ` at its middle` says which point the distance before it was measured to. */
export function shoulderSlopeWords(t: Pick<RoundTenon, 'end' | 'slopeWidth' | 'slopeThickness'>): string {
  const u = t.end === 'max' ? 1 : -1;
  const one = (d: 'width' | 'thickness', v: number | undefined) => (v === undefined ? []
    : [`${taperAngleText(Math.abs(Math.atan(v) * 180 / Math.PI))} across the ${d} (longer at the ${d} ${u * v > 0 ? 'max' : 'min'} edge)`]);
  const parts = [...one('width', t.slopeWidth), ...one('thickness', t.slopeThickness)];
  return parts.length === 0 ? '' : ` at its middle, cut ${parts.join(' and ')}`;
}

export function tenonLine(b: Board, t: RoundTenon, units: Units): string {
  const s = shoulderFromFarEnd(b, t);
  const base = `${tenonDiameterText(t, t.diameter, units)} round tenon, ${formatLength(t.length, units)} long${tenonTaperWords(t, units)}${tenonWedgeWords(t, units)}${tenonPinWords(t, units)} — at the length ${t.end} end, shoulder ${formatLength(s, units)} from the other end${shoulderSlopeWords(t)}`;
  // The pin's own faults (fu 1099 (d), spec R5) after the tenon's: never a tenon fault, but named on the same line.
  const faults = [...tenonFaults(b, t).map(tenonFaultText), ...roundPinFaults(b, t).map(roundPinFaultText)];
  if (faults.length === 0) return base;
  return `${base} — check: ${faults[0]!}${faults.length > 1 ? ` (and ${faults.length - 1} more)` : ''}`;
}

/** A pinned tenon's words (fu 1099 (d), round pins spec R10, a draft for the copy review): `, bored for a <d> pin <a> from the
 *  shoulder`; empty for an unpinned tenon. THE one home of the string (inv 19). */
export function tenonPinWords(t: RoundTenon, units: Units): string {
  if (t.pinDiameter === undefined || t.pinAt === undefined) return '';
  // An OBLIQUE pin (fu 1106, staked pins spec K9; a draft for the copy review, K12) names its angle off square to the tenon (its
  // tilt; a turn alone keeps it square to the tenon and reads as before).
  // At the seat bore's own 0.1° (`tiltAngleText`, fu 1116 (f): the leg printed `13°` beside the seat's `13.0°`).
  const off = t.pinTilt !== undefined ? ` ${tiltAngleText(Math.abs(t.pinTilt))} off square` : ''; // fu 1115 B2
  return `, bored${off} for a ${holeLengthText(t.pinDiameter, units, 'diameter')} pin ${formatLength(t.pinAt, units)} from the shoulder`;
}

/** A tenon pin fault's words (fu 1099 (d), spec R5; a draft for the copy review). */
export function roundPinFaultText(f: RoundPinFault): string {
  return f === 'leaves-tenon' ? "The pin's bore would run out of the tenon — move it along the tenon, or use a smaller pin."
    : 'The pin is as wide as the tenon — use a smaller pin.';
}

/** A seated round joint's pin words (fu 1099 (d), spec R10; the rect `drawboreText`'s, with `pinned`): `pinned`, `drawbored
 *  <draw>`, `pins don't line up` or `pinned on one side only`. */
export function roundPinText(p: RoundPin, units: Units): string {
  return p.state === 'pinned' ? 'pinned' : p.state === 'drawbored' ? `drawbored ${formatLength(p.draw, units)}`
    : p.state === 'misaligned' ? "the pin's bores don't line up — choose the pin again to re-bore them" : 'pinned on one side only'; // fu 1115 C1
}

/** `setRoundPin` refused (fu 1099 (d), round pins spec R7): the drawbore's sentence shape. Words of this block reviewed in fu 1111
 *  (2026-12-17, `docs/copy-review-round-pins.md`; the user took every proposal). */
export const roundPinRefused = (part: string, why: string) => `Can't pin ${part}: ${why}`;
export const ROUND_PIN_NOT_SEATED = 'Seat the tenon in a socket first — a pin crosses both parts.';
/** The draw's bound (spec R4: a drawbore draws 0 to `max`, the caller's `MAX_DRAW`, passed in so this module takes no edge to
 *  `tenonJoints`), in the document's own units (fu 1111 D2). */
export const roundPinDrawBound = (max: number, units: Units) => `the draw runs from 0 to ${formatLength(max, units)}.`;
/** Two tenons seated in one socket (fu 1110 (b); a draft for the copy review): one socket row stores one pin, which can cross only
 *  one of them. */
export const ROUND_PIN_SHARED_SOCKET = (other: string) => `its socket also seats ${other}'s tenon — one pin can cross only one of them.`;
/** A picked peg wood that is not a solid wood in the document (fu 1108, round pegs spec D4): fu 1067's sentence, this block's choice. */
export const ROUND_PIN_PEG_NOT_SOLID = 'Pegs are split or ripped from solid wood: pick a solid wood or Same as the socketed part.';
// fu 1111 D5: the Draw field is hidden on a reamed joint, so the words name no field.
export const ROUND_PIN_REAMED_DRAW = 'a reamed joint takes no draw.';
// fu 1111 D6: no "yet" (fu 1106, pins through tilted sockets, is open and ask-first).
/** K1's successor (fu 1106, staked pins spec K1; a draft for the copy review, K12): the pin would run within 45° of the socket. */
export const ROUND_PIN_SQUARE = "the pin would run almost along the socket — bore it from another side."; // fu 1115 D1
/** An oblique pin takes no draw (fu 1106, K8; a draft for the copy review, K12). */
export const ROUND_PIN_OBLIQUE_DRAW = "a pin bored at an angle to the tenon takes no draw.";
export const ROUND_PIN_TWO_PLACES = "its linked joints would need the pin in two places — pin each joint where the other's pin lines up.";

/** The Pin block's words on a seated round tenon (fu 1099 (d), round pins spec R7; reviewed in fu 1111). `at`: from the face of the
 *  SOCKET the tenon enters (builder check Q3), named so (fu 1111 A4); the tenon's own line measures the same pin from its shoulder. */
export const ROUND_PIN_TEXT = { heading: 'Pin', pin: 'Pin', none: 'None', at: "In from the socket's face", draw: 'Draw', from: 'Bored from',
  // fu 1110 (d): a half's own pin cleared where the Pin block cannot reach it (an unseated tenon, a socket row).
  remove: 'Remove pin',
  // fu 1108 (round pegs spec D4): the peg's wood, unpicked the socketed part's.
  pegWood: 'Peg wood', pegSame: 'Same as the socketed part' } as const;
/** A `Bored from` option (spec R7, Q4): the socket part's side in the app's face words (`faceOptionText`, fu 1111 A7: a length
 *  side is an END), and how far the pin's bore runs through it. */
export const roundPinSideOption = (across: Dimension, from: CutFrom, length: string, stopped = false) =>
  `${faceOptionText(across, from)}, ${length} ${stopped ? 'deep' : 'through'}`;
