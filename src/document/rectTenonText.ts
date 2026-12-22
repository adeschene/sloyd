import type { AngleCut, BandType, Board, CutFrom, Dimension, Mortise, RectTenon } from './types';
import { endCutOf } from './roundTenons';
import { faultOfKey, neckOf, rectTenonClearHits, rectTenonFaults, tenonPinFaults, type RectTenonFault, type TenonPinFault } from './rectTenons';
import { rectTenonsOf } from './rectTenons';
import { hasStep, mortiseFaults, mortiseFrame, mortiseGroove, mortisePinFaults, mortisesOf, sizeFaultIsStep, stepDirection, stepToward, stepUsable, type MortiseFault, type MortisePinFault } from './mortises';
import { DIMENSION_ORDER, axisFrame } from './geometry';
import { acrossOf } from './holes';
import { asEntered, type Drawbore, type ThroughRelation } from './mortiseJoints';
import { checked } from './checkedText';
import { edgeName, endWord, holeFaceText, STOPPED_PIN_DEEP, STOPPED_PIN_SHORT, tiltText } from './holeText';
import { angleDegrees } from './angleText';
import { formatLength, type Units } from '../units/length';
import { dominoDims } from './dominos';
import { dominoName } from './looseTenonText';
import { tailWords } from './slidingDovetailText';
import { EPS } from './tolerance';

/**
 * The words for rectangular tenons and mortises (apron tenons spec §5.3): THE one home (invariant 19) of the bench lines,
 * the Plans key lines and the fault copy. Every length through `units/length.ts` with the document's units (inv 52); the
 * module takes the `→ units` edge. Each line prints the feature's OWN stored fields: a tenon's `width` may pair with a
 * mortise's `long` or its `short`, so nothing here assumes which.
 */

/** What a `clear` fault met (`rectTenonClearHits`' keys: each round-tenon `TenonFeature`, then the joint zones), as the noun
 *  the sentence names (copy review fu 737: the round tenon's twin names its feature; this one says which thing to move). */
const CLEAR_NOUN: Record<string, string> = {
  cut: 'rectangular cut', 'angle-cut': 'angle cut', hole: 'hole', curve: 'curve', profile: 'profile', band: 'band',
  mortise: 'mortise', tenon: 'round tenon', dovetail: 'dovetail', box: 'box joint', slot: 'biscuit slot',
};
/** The WORLD up component (pre-lean, `axisFrame`, inv 44) of a board-local vector indexed in `DIMENSION_ORDER`. */
const upOf = (b: Board, v: readonly number[]): number => {
  const a = axisFrame(b)[1]!;
  return (a.reversed ? -1 : 1) * (v[DIMENSION_ORDER.indexOf(a.dim)] ?? 0);
};
/** Within 45° of vertical (copy review fu 756): the cosine bound, with a tolerance for the unit vector's rounding. */
const NEAR_VERTICAL = Math.SQRT1_2 - 1e-9;
/** `top` / `bottom` when the board-local direction `v` runs within 45° of world up / down, else null. */
const verticalWord = (b: Board | undefined, v: readonly number[]): 'top' | 'bottom' | null => {
  if (!b) return null;
  const up = upOf(b, v);
  return up >= NEAR_VERTICAL ? 'top' : up <= -NEAR_VERTICAL ? 'bottom' : null;
};
/** The edge a tenon's haunch (or the Haunch select's side) lies toward (copy review fu 756 A, C): `the top edge` / `the bottom edge`
 *  when the part's width runs near world vertical and that side faces world up / down, else the face words. */
const haunchEdge = (b: Board | undefined, side: CutFrom): string => {
  const word = verticalWord(b, [0, side === 'max' ? 1 : -1, 0]);
  return word ? `the ${word} edge` : edgeName({ dim: 'width', side });
};
/** Every vertical word a part's haunched tenons and stepped mortises would print, in order, as one string (copy review fu 756,
 *  the user's ruling: a cut-list row says top / bottom only when EVERY member agrees). Two members that differ here are
 *  printed in face words. */
export function verticalWordsOf(b: Board): string {
  const words: string[] = [];
  for (const t of rectTenonsOf(b)) words.push(t.haunchFrom === undefined ? '-' : (verticalWord(b, [0, t.haunchFrom === 'max' ? 1 : -1, 0]) ?? '-'));
  for (const m of mortisesOf(b)) words.push(hasStep(m) && stepDirection(m) ? (verticalWord(b, stepDirection(m)!) ?? '-') : '-');
  return words.join(',');
}
const article = (noun: string) => (/^[aeiou]/.test(noun) ? 'an' : 'a');

/** The fault copy (copy review fu 737). A `clear` fault names what it met when `hit` is given (`rectTenonClearHits`' key). */
export function rectTenonFaultText(f: RectTenonFault, hit?: string): string {
  switch (f) {
    case 'size': return "A tenon needs a size and a length more than zero, and must leave a shoulder all round the part's end (only a plain one may be flush with its edges).";
    case 'end': return 'A tenon needs a square end or one end miter, and no other joint on that end.';
    case 'length': return 'The tenons would meet — shorten one.';
    case 'wedges': return "The wedge kerfs don't fit: use 1 to 3, each shallower than the tenon, with wood between them and at both edges.";
    // fu 1053 (W3; approved in copy review fu 1061).
    case 'wedge-fat': return "The wedges' fat end must be thicker than the kerf — type a thicker fat end, or clear it for Auto.";
    case 'haunch': return "The haunch doesn't fit: it must be shorter than the tenon, have some width beside it, and stay inside the part.";
    case 'round-haunch': return "A round-edged tenon can't have a haunch: its mortise can't be stepped. Square the tenon's edges, or remove the haunch.";
    // Sliding dovetails spec S3 (new copy, to the copy-review follow-up).
    case 'flare': return "A sliding dovetail's tail needs a square end, some neck left at the shoulder, and no wedges, haunch, round edges or pin.";
    case 'clear': {
      const noun = hit === undefined ? undefined : CLEAR_NOUN[hit];
      return noun === undefined
        ? 'The tenon would run into another feature — move or remove that feature first.'
        : `The tenon would run into ${article(noun)} ${noun} — move or remove the ${noun} first.`;
    }
  }
}

/** The words of a fault key (`addedRectTenonFaults`' `kind` or `clear|<hit>`). */
export const rectTenonKeyText = (key: string) => rectTenonFaultText(faultOfKey(key), key.split('|')[1]);

/** Every fault of stored tenon `t` on `b`, in `rectTenonFaults`' order, a `clear` fault naming the first thing it met. */
export const rectTenonFaultWords = (b: Board, t: RectTenon): string[] =>
  rectTenonFaults(b, t).map((f) => rectTenonFaultText(f, f === 'clear' ? rectTenonClearHits(b, t)[0] : undefined));

/** A lean on a part with a rectangular tenon (apron tenons spec §6: the store's lean action, beside the dovetail refusal;
 *  new copy, to the copy-review follow-up). A mortised leg leans as before. */
export const rectTenonRemoveFirst = (part: string) => `${part} has a tenon — remove it first.`;

// ---- Add tenon and tenon edits (hand-placed tenons spec §3; new copy, to the copy-review follow-up) ------------------------

/** Add tenon on a leaning part (spec §3.1: the lean refusal's words). */
export const rectTenonLeaning = (part: string) => `${part} leans — a rectangular tenon needs square shoulders; clear the lean first.`;

/** Add tenon on an end that already has one (at most one per end). */
export const RECT_TENON_END_TAKEN = 'This end already has a tenon.';

/** The grow would split a Shape's users (inv 61's link post-condition). */
export const rectTenonLinkSplit = (parts: readonly string[]) =>
  `A tenon here can't keep these linked parts linked: ${parts.join(', ')}. Unlink them first.`;

/** A shorter tenon (the part shrinks) on a tenon with a KEPT `clear` fault (controller ruling, Task 3 fix 1): the trimmed band
 *  lies inside the old clear zone, so the feature there could be clipped silently. Refused before any resize. */
export const rectTenonShrinkClear = (part: string) =>
  `${part} has a feature where the tenon is — remove it before shortening the tenon.`;

/** A shorter tenon (the part shrinks) would cut a hole, mortise or face biscuit slot off the part's end (fu 857). */
export const rectTenonShrinkCuts = (part: string) =>
  `Shortening the tenon would cut a hole, mortise or biscuit slot off ${part} — move or remove it first.`;

export function mortiseFaultText(f: MortiseFault, b?: Board, m?: Mortise): string {
  switch (f) {
    // Copy review fu 756 E: the step alone is at fault (the sentence names it); the fault KIND stays `size`.
    case 'size': return b && m && sizeFaultIsStep(b, m) ? 'The haunch slot must be shallower than the mortise.' : 'A mortise needs a size and a depth more than zero.';
    case 'tilt': return "A mortise can't lean that far off square.";
    case 'off-flat': return 'The mortise would run off its face or into another feature — move it or make it smaller.';
    case 'breaks-out': return 'The mortise would break out of the part — move it or make it smaller.';
    case 'meets': return 'The mortise would meet another mortise or a hole — move it or remove it first.';
    case 'round-shape': return "A round-ended mortise can't be stepped or tilted: make its ends square first.";
    case 'flare-shape': return "A flared mortise can't be stepped or round-ended: clear its flare first.";
  }
}

/** A curve or profile edit that would ADD a mortise fault (fu 735; the hole twin is `Puts hole … into …`): `n` is the
 *  mortise's 1-based place in its stored order, `curve` the curve word (`curveWord`, holeText.ts). */
export const mortiseIntoCurveText = (n: number, curve: string) => `Puts mortise ${n} into ${curve} — move it first.`;

/** fu 752 (a draft for the copy review, fu 1010): a wedged tenon whose wedges spread across its receiver's grain
 *  (`wedgeGrainRisks`), noted under its bench line. A note, never a refusal. */
export const wedgesAcrossGrainNote = (receiver: string) =>
  `These wedges spread across ${receiver}'s grain and could split it — set Wedges to None, or check ${receiver}'s grain.`;

/** A mortise added or edited into a rectangular tenon's zone (hand-placed tenons spec §4; new copy, to the copy-review follow-up). */
export const MORTISE_MEETS_RECT = 'The mortise would run into the tenon at the end of this part — move it or shorten the tenon.';

/** A bench line with its kept faults NOTED: ` — check: <first>` and `(and N more)` (mortises; miter slots, fu 787). */
export { checked };

/** A tenon without its fault words: `Tenon <thickness> × <width>, <length> long — length includes it`, and, when the tenon's
 *  end carries an end miter, `; shoulders at the end-cut angle` (the shoulder is parallel to the tip). */
export function rectTenonText(b: Board, t: RectTenon, units: Units, vertical = true): string {
  const f = (n: number) => formatLength(n, units);
  if (t.flare !== undefined) return tailWords(neckOf(t), t.thickness, t.width, t.length, t.flare, units);
  // Round-edged cut tenons (fu 926, spec §8; a draft for the copy review fu 928): a round tenon says so first.
  return `${t.ends === 'round' ? 'Round-edged tenon' : 'Tenon'} ${f(t.thickness)} × ${f(t.width)}, ${f(t.length)} long — length includes it${tenonExtras(b, t, units, vertical)}`;
}

/** What follows `length includes it` in a tenon's words: the wedge kerfs, the haunch and, for an end miter, `; shoulders at the end-cut angle`
 *  (the shoulder is parallel to the tip). THE one home, shared by `rectTenonText` and `mortiseTenonKeyText` (fu 714). */
function tenonExtras(b: Board, t: RectTenon, units: Units, vertical: boolean): string {
  const f = (n: number) => formatLength(n, units);
  const cut = endCutOf(b, t.end);
  const mitred = cut !== null && cut !== 'other';
  const n = t.wedges;
  // Through-tenons spec §7.3 (new copy, to the copy-review follow-up): the kerfs to saw and the wedges to make.
  const kerfs = n === undefined ? '' : `, ${n} wedge kerf${n > 1 ? 's' : ''} ${f(t.wedgeDepth ?? 0)} deep, ${f(t.wedgeKerf ?? 0)} kerf — make ${n} wedge${n > 1 ? 's' : ''} per tenon`;
  // Through-tenons spec §7.3 (new copy, to the copy-review follow-up): the haunch to saw, to the edge or stopping short of it.
  // Copy review fu 756 A: `with a <len> haunch to the top edge` / `… stopping <inset> short of the top edge` (face words off a vertical width).
  const edge = haunchEdge(vertical ? b : undefined, t.haunchFrom ?? 'min');
  const haunch = t.haunchFrom === undefined || t.haunchLength === undefined ? ''
    : `, with a ${f(t.haunchLength)} haunch${(t.haunchInset ?? 0) > 0 ? ` stopping ${f(t.haunchInset!)} short of ${edge}` : ` to ${edge}`}`;
  // Drawbore pins spec D9 (fu 711; approved in copy review fu 1061): the tenon's bore, from the shoulder.
  // D11: a bore off the width's centre says by how much and, since copy review fu 1061, toward which edge (never the sign).
  // Two pins spec T9 (fu 1063; approved in copy review fu 1061): a PAIR says how far apart, centre to centre.
  const pins = t.pinSpacing === undefined ? `a ${f(t.pinDiameter ?? 0)} pin ` : `two ${f(t.pinDiameter ?? 0)} pins ${f(t.pinSpacing)} apart, `;
  // Pin stagger spec G9 (fu 1064; approved in copy review fu 1061): a STAGGERED pair gives each bore's distance (the bench marks both;
  // `pinAt` is only their midpoint) and which way the farther one lies, in the haunch's edge words (`the top edge`, else the face's).
  const g = t.pinSpacing !== undefined && t.pinStagger ? t.pinStagger : 0;
  // The edge a signed offset or stagger points toward: `+` is away from the `widthFrom` side (`pinY`, `tenonPinOffsetFor`).
  const toward = (x: number) => haunchEdge(vertical ? b : undefined, (x > 0) === (t.widthFrom === 'min') ? 'max' : 'min');
  const at = t.pinAt === undefined ? ''
    : g === 0 ? `${f(t.pinAt)} from the shoulder`
      : `${f(t.pinAt - Math.abs(g) / 2)} and ${f(t.pinAt + Math.abs(g) / 2)} from the shoulder, the farther one toward ${toward(g)}`;
  // Copy review fu 1061 (1): an off-centre bore says WHICH way, in the stagger's words (the bench marks it on one side).
  const pin = t.pinDiameter === undefined || t.pinAt === undefined ? ''
    : `, bored for ${pins}${at}${t.pinOffset ? `, ${f(Math.abs(t.pinOffset))} off centre toward ${toward(t.pinOffset)}` : ''}`;
  return `${kerfs}${haunch}${pin}${mitred ? '; shoulders at the end-cut angle' : ''}`;
}

/** One rectangular tenon as a bench line; a faulted (kept, not built) one ends with its first fault and how many more. */
export function rectTenonLine(b: Board, t: RectTenon, units: Units, vertical = true): string {
  // A faulted drawbore pin is noted after the tenon's own faults (drawbore pins spec D4: never a tenon fault).
  return checked(rectTenonText(b, t, units, vertical), [...rectTenonFaultWords(b, t), ...tenonPinFaults(b, t).map((f) => tenonPinFaultText(f, t.pinSpacing !== undefined))]);
}

/** A faulted drawbore pin on a tenon (drawbore pins spec D4, D9; fu 711; approved in copy review fu 1061): the note on its row. `pair`
 *  (two pins spec T4, T9, fu 1063; approved in copy review fu 1061): a PAIR's words, whose remedy may be the spacing, not the pin. */
export function tenonPinFaultText(f: TenonPinFault, pair = false): string {
  switch (f) {
    case 'leaves-tenon': return pair ? "A pin's bore would run out of the tenon — move the pins nearer the middle of the tenon's length."
      : "The pin's bore would run out of the tenon — move it nearer the middle of the tenon's length.";
    case 'too-wide': return pair ? "The two pins don't fit across the tenon — set them closer together, or choose a smaller pin."
      : 'The pin is too fat for the tenon — choose a smaller pin.';
    case 'off-centre': return pair ? "A pin's bore would run out of the side of the tenon — set the pins closer together, or move them nearer the middle of the tenon's width."
      : "The pin's bore would run out of the side of the tenon — move it nearer the middle of the tenon's width.";
    case 'crowded': return PINS_CROWDED;
  }
}

/** Two pins spec T4 (fu 1063; approved in copy review fu 1061): `crowded`, on either half. */
const PINS_CROWDED = 'The two pins are too close together — set them farther apart.';

/** A faulted drawbore pin on a mortise (drawbore pins spec D4, D9; fu 711; approved in copy review fu 1061): the note on its row. `pair`
 *  (two pins spec T4, T9, fu 1063; approved in copy review fu 1061): a PAIR's words. */
export function mortisePinFaultText(f: MortisePinFault, pair = false): string {
  switch (f) {
    case 'leaves-mortise': return pair ? "The pins' bores would run out past the mortise — move them nearer the middle of the mortise's depth."
      : "The pin's bore would run out past the mortise — move it nearer the middle of the mortise's depth.";
    case 'too-wide': return pair ? "The two pins don't fit along the mortise — set them closer together, or choose a smaller pin."
      : 'The pin is too fat for the mortise — choose a smaller pin.';
    case 'off-centre': return pair ? "A pin's bore would run past the end of the mortise — set the pins closer together, or move them nearer the middle of the mortise."
      : "The pin's bore would run past the end of the mortise — move it nearer the middle of the mortise.";
    case 'crowded': return PINS_CROWDED;
    // Stopped pin spec S4 (fu 1058; approved in copy review fu 1061).
    case 'stops-short': return pair ? 'The stopped pins end too soon to grip — bore them deeper, past the tenon by at least their own diameter.'
      : STOPPED_PIN_SHORT;
    case 'breaks-out': return pair ? 'The stopped pins are bored so deep they would break out of the far face — bore them shallower, or right through.'
      : STOPPED_PIN_DEEP;
    case 'tilted': return pair ? "Pins can't be bored through a tilted mortise yet — remove the pins."
      : "A pin can't be bored through a tilted mortise yet — remove the pin.";
    case 'meets': return pair ? "A pin's bore would meet another mortise, another pin or a hole — move the pins along the mortise, or move the other feature."
      : "The pin's bore would meet another mortise, another pin or a hole — move the pin along the mortise, or move the other feature.";
  }
}

/** A seated joint's drawbore words (drawbore pins spec D9; fu 711; approved in copy review fu 1061): `drawbored <draw>`, `pins don't
 *  line up` or `pinned on one side only`. */
export function drawboreText(d: Drawbore, units: Units): string {
  return d.state === 'drawbored' ? `drawbored ${formatLength(d.draw, units)}` : d.state === 'misaligned' ? "pins don't line up" : 'pinned on one side only';
}

/** Whether a mortise's declared Domino size matches its stored section (either pairing, to EPS): only then does its line name the
 *  Domino instead of its numbers (copy review fu 915 C). A hand-edited mark that disagrees prints the numbers, never a false name. */
function dominoSized(m: Mortise): boolean {
  if (m.domino === undefined || m.through) return false;
  const d = dominoDims(m.domino);
  const near = (a: number, x: number) => Math.abs(a - x) <= EPS;
  return (near(m.short, d.thickness) && near(m.long, d.width)) || (near(m.short, d.width) && near(m.long, d.thickness));
}

/** A mortise without its fault words: size, depth, where its centre crosses the face (a hole row's station and inset words),
 *  the chopping angles (a hole row's tilt words), the turn in degrees when the section is twisted. A Domino mortise whose section
 *  matches its size is named by it instead (`Mortise for a Domino 5 × 30 in …`; copy review fu 915 C: the size sets the cutter and
 *  the plunge, and a fraction would only approximate the metric part). */
export function mortiseText(m: Mortise, units: Units, b?: Board, vertical = true): string {
  const f = (n: number) => formatLength(n, units);
  const across = acrossOf(m);
  const size = dominoSized(m) ? `for a ${dominoName(m.domino!)}`
    : m.through ? `${f(m.short)} × ${f(m.long)}, through,` : `${f(m.short)} × ${f(m.long)} × ${f(m.depth ?? 0)} deep`;
  // A shop-made round-ended mortise (fu 898; a draft for the copy review) says so; a Domino's size already does.
  return `${m.ends === 'round' && !m.domino ? 'Round-ended mortise' : 'Mortise'} ${size} in ${holeFaceText(m)}, centred ${f(m.station)} from the ${m.along} ${m.alongFrom} ${endWord(m.along)} and ${f(m.inset)} in from the ${across} ${m.acrossFrom} ${endWord(across)}${mortiseExtras(m, units, b, vertical)}`;
}

/** A flared mortise's clause (flared mortises spec §6, fu 750, fu 753; drafts for its copy review), empty for a straight one. */
const flareWords = (m: Pick<Mortise, 'flare' | 'through'>, units: Units) => (m.flare === undefined ? ''
  : m.through ? `, ${formatLength(m.flare, units)} longer at each end on the far face` : `, undercut ${formatLength(m.flare, units)} at each end at the bottom`);

/** What follows a mortise's position words: the chopping tilt (a hole row's words), the turn in degrees and the stepped slot. THE one
 *  home, shared by `mortiseText` and `mortiseTenonKeyText` (fu 714). */
function mortiseExtras(m: Mortise, units: Units, b: Board | undefined, vertical: boolean): string {
  // In a groove (fu 759, G9; drafts for its copy review): the depth is from the face, and how much of it is past the groove.
  const groove = b ? mortiseGroove(b, m) : null;
  const past = groove && !m.through ? ` from the face, ${formatLength((m.depth ?? 0) - groove.depth, units)} past the groove` : '';
  const turn = m.twist ? `, turned ${(Math.atan(m.twist) * 180 / Math.PI).toFixed(1)}°` : '';
  const words = stepWords(m, units, b, vertical);
  const step = words ? `, ${words}` : '';
  // Drawbore pins spec D9 (fu 711; approved in copy review fu 1061): the mortised part's bore, in from the face. A STOPPED pin (stopped
  // pin spec S8, fu 1058; approved in copy review fu 1061) says how deep and from which side, which the bench needs to bore it.
  const across = acrossOf(m);
  const stop = m.pinDepth === undefined ? '' : `, stopped ${formatLength(m.pinDepth, units)} deep from the ${across} ${m.pinFrom ?? 'min'} ${endWord(across)}`;
  // Two pins spec T9 (fu 1063; approved in copy review fu 1061): a PAIR says how far apart, centre to centre.
  const pins = m.pinSpacing === undefined ? `a ${formatLength(m.pinDiameter ?? 0, units)} pin `
    : `two ${formatLength(m.pinDiameter ?? 0, units)} pins ${formatLength(m.pinSpacing, units)} apart, `;
  // Pin stagger spec G9 (fu 1064; approved in copy review fu 1061): a STAGGERED pair gives each bore's depth in from the face and which
  // way the deeper one lies (`the top end` when that runs near world vertical, as the step's words do, else the face words).
  const g = m.pinSpacing !== undefined && m.pinStagger ? m.pinStagger : 0;
  const at = m.pinAt === undefined ? ''
    : g === 0 ? `${formatLength(m.pinAt, units)} in from the face`
      : `${formatLength(m.pinAt - Math.abs(g) / 2, units)} and ${formatLength(m.pinAt + Math.abs(g) / 2, units)} in from the face, the farther one toward ${fartherEnd(m, g, b, vertical)}`;
  const pin = m.pinDiameter === undefined || m.pinAt === undefined ? ''
    : `, bored ${m.pinDepth === undefined ? 'through ' : ''}for ${pins}${at}${m.pinOffset ? `, ${formatLength(Math.abs(m.pinOffset), units)} off centre toward ${fartherEnd(m, m.pinOffset, b, vertical)}` : ''}${stop}`;
  const flare = flareWords(m, units);
  return `${past ? `, the depth${past}` : ''}${flare}${tiltText({ ...m, depth: m.through ? 'through' : m.depth ?? 0 }, 'chopped')}${turn}${step}${pin}`;
}

/** The end of a mortise's long span its staggered pair's FARTHER bore lies toward (pin stagger spec G9, fu 1064): the `+` bore (away
 *  from `alongFrom`) for a positive stagger, the `−` one for a negative. Also an off-centre bore's direction (copy review fu 1061,
 *  `pinOffset`, the same `+` frame). `the top end` / `the bottom end` when that direction (the
 *  frame's `long`, signed) runs within 45° of world up / down on the part given (`vertical`), else the face words (`edgeName`). */
function fartherEnd(m: Mortise, g: number, b: Board | undefined, vertical: boolean): string {
  const side: CutFrom = (g > 0) === (m.alongFrom === 'min') ? 'max' : 'min';
  const word = vertical && b ? verticalWord(b, mortiseFrame(b, m).long.map((x) => (g > 0 ? x : -x))) : null;
  return word ? `the ${word} end` : edgeName({ dim: m.along, side });
}

/** Where a tenon seated in a THROUGH mortise ends against the far face (through-tenons spec §7.3; new copy, to the copy-review
 *  follow-up): `flush`, `proud <by>` or `<by> short of the far face`. Printed only where ONE part is described (the Properties
 *  tenon line and the Plans key), never on the cut list. */
export function throughRelationText(r: ThroughRelation, units: Units): string {
  return r.kind === 'flush' ? 'flush' : r.kind === 'proud' ? `proud ${formatLength(r.by, units)}` : `${formatLength(r.by, units)} short of the far face`;
}

/**
 * The Plans key's ONE line for a seated tenon and its mortise (fu 714; spec §4; copy review fu 1056, Claude's call by the user's
 * leave): `Mortise and tenon <T> × <W>: tenon <L> long — length includes it<tenon extras>; mortise <D> deep | through<mortise extras>`,
 * then, for a through mortise, `; tenon flush with the far face` / `; tenon <by> proud of the far face` / `; tenon <by> short of the
 * far face` (`jointRelationText`): its own clause LAST, so it reads as the tenon's end and never as the shoulders' or the chopping's.
 * Composed from `rectTenonText`'s and `mortiseText`'s own clauses (`tenonExtras`, `mortiseExtras`). No position words: the tag
 * points at the joint. Takes the objects, never checks the seat (`mortiseJointsOf` does).
 * The mortise is read from the face this tenon enters (`asEntered`, fu 1131), so `in from the face` is one face for both halves.
 * The haunch and step edge words read the boards given, with the default `vertical`.
 * The step words read the trio part passed in (not `geometryBoard`): equal for any unfaulted seated mortise.
 */
export function mortiseTenonKeyText(tb: Board, t: RectTenon, mb: Board, m: Mortise, relation: ThroughRelation | null, units: Units, drawbore: Drawbore | null = null): string {
  const f = (n: number) => formatLength(n, units);
  // The drawbore's clause (spec D9) before the through relation, which stays LAST.
  const rel = `${drawbore ? `; ${drawboreText(drawbore, units)}` : ''}${relation ? `; tenon ${jointRelationText(relation, units)}` : ''}`;
  return `${t.ends === 'round' ? 'Round-edged mortise and tenon' : 'Mortise and tenon'} ${f(t.thickness)} × ${f(t.width)}: tenon ${f(t.length)} long — length includes it${tenonExtras(tb, t, units, true)}`
    + `; mortise ${m.through ? 'through' : `${f(m.depth ?? 0)} deep`}${mortiseExtras(asEntered(tb, t, mb, m), units, mb, true)}${rel}`;
}

/** The joint line's through relation (copy review fu 1056): `flush with the far face`, `<by> proud of the far face`, `<by> short of
 *  the far face`. The plain tenon line keeps `throughRelationText`'s shorter words, where nothing else follows them. */
function jointRelationText(r: ThroughRelation, units: Units): string {
  return r.kind === 'flush' ? 'flush with the far face' : `${formatLength(r.by, units)} ${r.kind === 'proud' ? 'proud of' : 'short of'} the far face`;
}

/**
 * A stepped mortise's slot clause (copy review fu 756 B): `with a <haunchLong> haunch slot at the <end>, <haunchDepth> deep`, THE one
 * home for `mortiseText` and `mortiseFitText`. `<end>` is `the top end` / `the bottom end` when the step's direction (the frame's
 * long edge toward the step, in the WORLD through `axisFrame`) is within 45° of world up / down, else the face words
 * (`stepToward`'s edge). Given the board, a step that is not `stepUsable` (a size fault) prints nothing; without one it prints.
 * Empty for a step-free mortise.
 */
export function stepWords(m: Mortise, units: Units, b?: Board, vertical = true): string {
  const toward = stepToward(m);
  if (!toward || !hasStep(m)) return '';
  if (b && !stepUsable(b, m)) return '';
  const f = (n: number) => formatLength(n, units);
  const word = vertical ? verticalWord(b, stepDirection(m)!) : null;
  // The groove is deep enough for the haunch already (fu 759, G13): nothing more is cut for it.
  const g = b ? mortiseGroove(b, m) : null;
  if (g && (m.haunchDepth as number) <= g.depth + EPS) return 'the haunch fills the groove';
  const end = word ? `the ${word} end` : edgeName(toward);
  return `with a ${f(m.haunchLong as number)} haunch slot at ${end}, ${f(m.haunchDepth as number)} deep`;
}

/** One mortise as a bench line, judged with the document's band types (an edged face is its finished size). */
export function mortiseLine(b: Board, m: Mortise, units: Units, bandTypes?: readonly BandType[], vertical = true): string {
  // A faulted drawbore pin is noted after the mortise's own faults (drawbore pins spec D4: never a mortise fault).
  return checked(mortiseText(m, units, b, vertical), [...mortiseFaults(b, m, bandTypes).map((f) => mortiseFaultText(f, b, m)), ...mortisePinFaults(b, m).map((f) => mortisePinFaultText(f, m.pinSpacing !== undefined))]);
}

// ---- Mortise to fit (hand-placed tenons spec §5; new copy beyond the spec's quoted words, to the copy-review follow-up) ------

/** No other part's flat face lies on the tenon's shoulder with the tip inside its wood (spec §5.1). `part` names the tenoned
 *  part. */
export const MORTISE_FIT_NO_FACE = (part: string) => `${part}'s tenon shoulder doesn't sit on another part's face.`;

/** The shoulder sits on two parts' faces (spec §5.1: "more than one: refuse naming two"). */
export const MORTISE_FIT_TWO = (a: string, b: string) => `The tenon's shoulder sits on both ${a} and ${b} — move one apart.`;

/** The receiver has the tenon's mortise in place, but shallower than the tenon is long (a Length edit after Mortise to fit):
 *  the planned mortise is that one with only the depth larger (copy review fu 737: the panel said nothing of it). */
export const MORTISE_FIT_SHALLOW = (part: string, receiver: string) =>
  `${part}'s tenon is longer than its mortise in ${receiver} is deep — deepen that mortise, or shorten the tenon.`;

/** The receiver has the tenon's mortise in place, BLIND, but the tenon now runs through it (a Length edit into the through band
 *  after a blind Mortise to fit; final review item 1, copy-review candidate). */
export const MORTISE_FIT_NOW_THROUGH = (part: string, receiver: string) =>
  `${part}'s tenon now runs through ${receiver} — tick Through on its mortise there, or remove that mortise first.`;

/** The receiver has a mortise at the planned place that differs from the planned one only in its step (a haunch added to or
 *  removed from the tenon after the fit; haunched tenons spec §6.2, copy-review candidate): it holds the tenon no longer. */
export const MORTISE_FIT_STEP_CHANGED = (part: string, receiver: string) =>
  `${part}'s mortise in ${receiver} no longer fits its tenon — remove it, then Mortise to fit.`;

/** Round-edged cut tenons (fu 926, spec §6; drafts for the copy review fu 928): a round tenon whose mortise would tilt (a raked
 *  leg; a round mortise is never tilted), and a mortise at the planned place whose ends no longer match the tenon's. */
export const MORTISE_FIT_ROUND_TILTED = "A round-edged tenon can't go into a raked leg: its mortise would be tilted, and a round-ended one can't be. Square the tenon's edges to fit it.";
/** Copy review fu 928: names the parts and the mismatch, as `MORTISE_FIT_STEP_CHANGED` does. `round`: the TENON is round-edged. */
export const MORTISE_FIT_ENDS_CHANGED = (part: string, receiver: string, round: boolean) =>
  `${part}'s mortise in ${receiver} has ${round ? 'square' : 'round'} ends but its tenon is ${round ? 'round-edged' : 'square-edged'} — set the mortise's Ends to match, or remove it, then Mortise to fit.`;

/** The tenoned part and the part its shoulder meets sit in different assemblies (`legRefusal`'s container check, in Mortise
 *  to fit's words: copy review fu 737, the stretcher's `Select two legs …` read wrong here). */
export const mortiseFitContainers = (part: string, receiver: string) =>
  `${part} and ${receiver} are in different assemblies — Mortise to fit works within one assembly.`;

/** A mortise of the receiver's already seats the tenon (spec §5.1). */
export const MORTISE_FIT_DONE = (part: string) => `${part}'s tenon already has its mortise.`;

/** The planned mortise faults nothing but does not seat the tenon: an internal error (spec §5.1). */
/** The tenon never reaches the mortise under the groove it passes through (panel grooves spec G10, fu 759). */
export const MORTISE_FIT_GROOVE_SHORT = (part: string, receiver: string) => `${part}'s tenon is no longer than ${receiver}'s groove is deep — lengthen the tenon.`;

export const MORTISE_FIT_INTERNAL = 'The mortise would not hold the tenon — please report this.';

/** A part reached through a mirrored instance (`legRefusal`'s mirrored sentence; `part` is the tenoned part). */
export const mortiseFitMirrored = (part: string) => `Mortise to fit can't reach a part inside a mirrored copy yet: ${part}.`;

/** The mortise past the ONE tilt bound (`mortiseFor` null): `apronMortiseTooSteep`'s form, naming the receiver. */
export const mortiseFitTooSteep = (part: string) => `${part}'s mortise would tilt past 45° — square the tenon to it.`;

/** A haunched tenon whose width runs across the receiver's face (copy review fu 756 F; the old `mortiseFitTooSteep` said the
 *  mortise would tilt, which it would not): a haunch needs the tenon's width along the mortise. */
export const mortiseFitHaunchAcross = (part: string, receiver: string) =>
  `${part}'s haunch would run across ${receiver}'s face — a haunch needs the tenon's width along the mortise; clear the haunch.`;

/** The tenon stops short of the receiver's far face by more than the clearance and less than a through tenon needs (through
 *  spec §6.2; copy-review candidate). `lengthen` / `shorten` are inches, text through `formatLength`. */
export const MORTISE_FIT_BETWEEN = (part: string, receiver: string, lengthen: number, shorten: number, units: Units) =>
  `${part}'s tenon stops ${formatLength(lengthen, units)} short of ${receiver}'s far face: lengthen it by that for a through tenon, or shorten it by ${formatLength(shorten, units)} for a blind one.`;

/** A wedged tenon would plan a blind mortise (through spec §6.2; copy-review candidate): wedges need the far face, or a flared blind mortise
 *  whose floor drives them (`fox`: this tenon could have one; flared mortises spec M9, fu 753). */
export const MORTISE_FIT_WEDGED_BLIND = (part: string, lengthen: number, units: Units, fox = false) =>
  `${part}'s wedged tenon needs a through mortise: lengthen it by ${formatLength(lengthen, units)}${fox ? ', or give the mortise a flare to wedge it blind (fox wedging)' : ''}.`;

/** A flare typed for a tenon whose width lies across the mortise (a flat rail into a post; flared mortises spec M9): the flare is at the mortise's
 *  two ends, and the wedges would spread past its sides, across the receiver's grain. Draft for its copy review. */
export const MORTISE_FIT_FLARE_ACROSS = (part: string, receiver: string) =>
  `${part}'s wedges would spread across ${receiver}'s mortise, not toward its ends: leave the flare blank.`;

/** The ready readout (spec §5.2): `Cuts a <short> × <long>, <depth> deep mortise in <Receiver>` (`<short> × <long> through mortise in <Receiver>` when through), `in all N copies of
 *  <Receiver>` for a receiver placed more than once, `and its linked parts` for one with Shape mates, `, tilted` when the
 *  mortise has a slope or a twist, `, with a <by> haunch slot at the <end>, <depth> deep` (before `, tilted`) for a haunched tenon's; `receiverBoard` (the world receiver) lets the end read top / bottom. */
export function mortiseFitText(p: { mortise: Omit<Mortise, 'id'>; tilted: boolean; copies: number; linked: boolean },
  receiver: string, units: Units, receiverBoard?: Board): string {
  const f = (n: number) => formatLength(n, units);
  const where = p.copies > 1 ? `in all ${p.copies} copies of ${receiver}` : `in ${receiver}`;
  const size = `${f(p.mortise.short)} × ${f(p.mortise.long)}`;
  // Copy review fu 928: a round-ended mortise (a round-edged tenon's) says so.
  const noun = p.mortise.ends === 'round' ? 'round-ended mortise' : 'mortise';
  const kind = p.mortise.through ? `${size} through ${noun}` : `${size}, ${f(p.mortise.depth ?? 0)} deep ${noun}`;
  // A stepped mortise (haunched tenons spec §6.2; copy review fu 756 B): the slot clause (`stepWords`), BEFORE `, tilted`.
  const words = stepWords(p.mortise as Mortise, units, receiverBoard);
  const flare = flareWords(p.mortise, units);
  return `Cuts a ${kind} ${where}${p.linked ? ' and its linked parts' : ''}${flare}${words ? `, ${words}` : ''}${p.tilted ? ', tilted' : ''}`;
}

/** Fit again's readout (fu 738): which mortise goes, then what is cut (`mortiseFitText`). `moved` 0: the old one is in the new one's
 *  way; else how far apart their mouths are. */
export function mortiseRefitText(p: Parameters<typeof mortiseFitText>[0] & { moved: number }, receiver: string, units: Units, receiverBoard?: Board): string {
  const cuts = mortiseFitText(p, receiver, units, receiverBoard);
  const away = formatLength(p.moved, units);
  return `Fit again replaces the empty mortise ${p.moved > 0 && away !== formatLength(0, units) ? `${away} away` : 'there'}: c${cuts.slice(1)}`;
}

// ---- Cut to fit (fu 739; drafts for its copy review) -----------------------------------------------------------------------

export const CUT_TO_FIT = 'Cut to fit';
/** The readout: which face the end is cut to, how (`miter`, the end's bench line, or square) and what it does to the length. */
export function cutToFitText(p: { copies: number; linked: boolean; amount: number }, part: string, target: string, miter: string | null, units: Units): string {
  return `Cut to fit puts the shoulder on ${target}'s face: ${fitWords(p, part, miter, units)}`;
}
/** How the end is cut and what it does to the length. */
function fitWords(p: { copies: number; linked: boolean; amount: number }, part: string, miter: string | null, units: Units): string {
  const by = formatLength(Math.abs(p.amount), units);
  const long = by === formatLength(0, units) ? 'its length stays the same' : `${part} gets ${by} ${p.amount > 0 ? 'longer' : 'shorter'}`;
  const all = `${p.copies > 1 ? `, in all ${p.copies} copies` : ''}${p.linked ? `${p.copies > 1 ? ' and' : ', with'} its linked parts` : ''}`;
  return `${miter === null ? 'a square end' : `${miter.charAt(0).toLowerCase()}${miter.slice(1)}`}; ${long}${all}.`;
}
/** Two parts' faces cross the tenon's centre line equally far from its shoulder. */
export const CUT_TO_FIT_TWO = (a: string, b: string) => `${a} and ${b} are equally near this tenon — move one to say which the end is cut to.`;
/** It crosses two faces of ONE part at their shared corner. */
export const CUT_TO_FIT_CORNER = (target: string) => `This tenon meets ${target} right on a corner — move or turn one so it meets a face.`;
export const cutToFitTooSteep = (part: string, target: string) =>
  `${part} meets ${target}'s face at more than 45° off square — too steep for a tenon's shoulder.`;
/** The shoulder would move back over a feature. `hit` is `rectTenonClearHits`' key. */
export const cutToFitClears = (part: string, target: string, hit: string) => {
  const noun = CLEAR_NOUN[hit] ?? 'feature';
  return `Cutting ${part} back to ${target}'s face would run into ${article(noun)} ${noun} — move or remove the ${noun} first.`;
};
export const cutToFitContainers = (part: string, target: string) =>
  `${part} and ${target} are in different assemblies — Cut to fit works within one assembly.`;
export const cutToFitMirrored = (part: string) => `Cut to fit can't reach a part inside a mirrored copy yet: ${part}.`;

// ---- Cut to fit on an end with no tenon (fu 1209 (b); the Angles section's + Add menu; drafts for its copy review) ---------------

export const cutEndToFit = (end: CutFrom) => `Cut the ${end} end to fit`;
/** The end's new miter, short enough for a menu; its row in Angles gives the bench line. */
export const endMiterWords = (c: Pick<AngleCut, 'points' | 'across'>) => (c.across ? 'a compound miter' : `a miter of ${angleDegrees(c).toFixed(1)}°`);
/** The menu item's second line: the face, how the end is cut (`endMiterWords`, or square) and what it does to the length. */
export const cutEndToFitText = (p: { copies: number; linked: boolean; amount: number }, part: string, target: string, miter: string | null, units: Units) =>
  `To ${target}'s face: ${fitWords(p, part, miter, units)}`;
export const CUT_END_TWO = (a: string, b: string) => `${a} and ${b} are equally near this end — move one to say which it is cut to.`;
export const CUT_END_CORNER = (target: string) => `This end meets ${target} right on a corner — move or turn one so it meets a face.`;
export const cutEndTooSteep = (part: string, target: string) =>
  `${target}'s face slopes more than 45° across ${part}'s thickness as well as its width — too steep for a compound miter.`;
export const cutEndCrosses = (part: string, target: string) => `Cutting ${part} to ${target}'s face would run into ${part}'s other end — move them further apart first.`;
/** `hit` is `CLEAR_NOUN`'s key. */
export const cutEndInTheWay = (part: string, end: CutFrom, hit: string) => {
  const noun = CLEAR_NOUN[hit] ?? 'feature';
  return `${part} has ${article(noun)} ${noun} at its length ${end} end — move or remove it before cutting that end to fit.`;
};
export const cutEndOffPart = (part: string) => `Cutting ${part} to fit would cut a hole, mortise or biscuit slot off it — move or remove it first.`;
export const cutEndLinkSplit = (parts: readonly string[]) => `Cutting this end can't keep these linked parts linked: ${parts.join(', ')}. Unlink them first.`;

// ---- The Tenons and Mortises sections' controls (hand-placed tenons spec §3, §4; new copy, to the copy-review follow-up) -----

export const ADD_TENON = 'Add tenon';
export const ADD_MORTISE = 'Add mortise';
export const MORTISE_TO_FIT = 'Mortise to fit';
export const MORTISE_REFIT = 'Fit again';

/** The tenon fields (spec §3.1). Each names its feature: Properties shows the part's own Length, Width and Thickness, and
 *  the Add forms are always mounted, so a bare label would be a second field of the same name on the page. The offsets are
 *  labelled by the face a positive value pushes toward (`tenonOffsetLabel`). */
export const TENON_FIELDS = {
  end: 'Tenon end', thickness: 'Tenon thickness', width: 'Tenon width', length: 'Tenon length',
  wedges: 'Tenon wedges', wedgeDepth: 'Tenon kerf depth', wedgeKerf: 'Tenon kerf width',
  // fu 1053 (schema 56 spec W7; approved in copy review fu 1061): the wedges' wood and their typed fat end (blank is Auto).
  wedgeMaterial: 'Wedge wood', wedgeFat: 'Wedge fat end',
  // Haunched tenons spec §6.1 (copy-review candidates, fu 756): the select, the haunch's length and how far short of the edge it stops (0 = to the edge).
  haunch: 'Tenon haunch', haunchLength: 'Tenon haunch length', haunchInset: 'Tenon haunch stops short by',
  // Round-edged cut tenons (fu 926, spec §8; copy review fu 928): Square or Round.
  // Copy review fu 928: `Tenon edges`, not `Tenon ends` (beside `Tenon end`, a near-duplicate; a tenon's rounded parts are its edges).
  ends: 'Tenon edges',
} as const;
/** The Wedge wood select's default (fu 1053): the tenon part's own wood. */
export const WEDGE_WOOD_SAME = 'Same as the part';
/** The Wedge fat end field's refusal (fu 1053 W3; approved in copy review fu 1061): not a length, or not thicker than the kerf. */
export const WEDGE_FAT_ERROR = 'Type a length thicker than the kerf, or leave it blank for Auto.';
/** The Wedges select's None option (through-tenons spec §6.1); the others print as the count. */
export const WEDGES_NONE = 'None';
/** The Haunch select's None option, and its side options in Holes' face words (haunched tenons spec §6.1; fu 756 C): "Toward the top edge" on a vertical-width part, else "Toward the width max side". */
export const HAUNCH_NONE = 'None';
export const haunchOption = (side: CutFrom, b?: Board) => `Toward ${haunchEdge(b, side)}`;
/** A signed offset's label (spec §3.1): positive toward the `max` face of `dim`, 0 centred — "Offset toward the width max side". */
export const tenonOffsetLabel = (dim: Extract<Dimension, 'width' | 'thickness'>) => `Offset toward ${edgeName({ dim, side: 'max' })}`;
/** An End select's option: `Length min end` (the Holes panel's end words). */
export const tenonEndOption = (end: RectTenon['end']) => `Length ${end} ${endWord('length')}`;

/** The mortise fields (spec §4.1): Face, Along, the station's end and the inset's side (Holes' words), then the placement and
 *  size; every label names the mortise (as `TENON_FIELDS`; copy review fu 737 prefixed the four that were bare). `long` and
 *  `short` are the shop's length and width of a mortise, as the bench line prints them (`<short> × <long> × <depth>`). */
export const MORTISE_FIELDS_TEXT = {
  face: 'Mortise face', along: 'Mortise along', alongFrom: 'Mortise from', acrossFrom: 'Mortise side', station: 'Mortise station',
  inset: 'Mortise inset', long: 'Mortise length', short: 'Mortise width', depth: 'Mortise depth', through: 'Mortise through',
  ends: 'Mortise ends',
  // Flared mortises spec M9, M15 (drafts for its copy review): blank is `None`.
  flare: 'Flare each end',
} as const;
/** The flare fields' refusal. */
export const FLARE_ERROR = 'Type a length more than zero, or leave it blank for none.';

/** Why an Ends or Haunch select is disabled (round-edged cut tenons spec §5, fu 926; drafts for the copy review fu 928). */
export const ENDS_HAUNCHED = "A haunched tenon can't have round edges: remove the haunch first.";
export const HAUNCH_ROUND = "A round-edged tenon can't have a haunch: square its edges first.";
export const MORTISE_ENDS_LOCKED = "A stepped or tilted mortise can't have round ends.";

/** The four shoulders a tenon leaves (spec §3.1), each side by its stored flag and inset: the `min` side's shoulder is the inset
 *  when the flag is `min`, else what the section and the inset leave of the dimension. `null` when any shoulder is NEGATIVE (past
 *  1e-9): the tenon is wider or thicker than the part there, and its fault sentence says so; a negative shoulder is never printed
 *  beside it (fu 744). */
export function rectTenonShoulders(b: Pick<Board, 'width' | 'thickness'>,
  t: Pick<RectTenon, 'width' | 'widthFrom' | 'widthInset' | 'thickness' | 'thicknessFrom' | 'thicknessInset'>, units: Units): string | null {
  const f = (n: number) => formatLength(n, units);
  const pair = (dim: number, size: number, from: RectTenon['widthFrom'], inset: number) => {
    const far = dim - size - inset;
    return from === 'min' ? [inset, far] : [far, inset];
  };
  const [w0, w1] = pair(b.width, t.width, t.widthFrom, t.widthInset);
  const [t0, t1] = pair(b.thickness, t.thickness, t.thicknessFrom, t.thicknessInset);
  if ([w0!, w1!, t0!, t1!].some((x) => x < -1e-9)) return null;
  return `Shoulders ${f(w0!)} and ${f(w1!)} on the width min and max sides, ${f(t0!)} and ${f(t1!)} on the thickness min and max sides`;
}

/** A stub tenon's line in the Plans' key (stub frames spec ST3, fu 1226 (b)): the tenon's own, said to be held by the groove alone. */
export const stubTenonKeyText = (line: string) => `Stub ${line.charAt(0).toLowerCase()}${line.slice(1)}, in a groove`;

/** The Add form's grow note (spec §3.1: the part grows by the tenon; its length then includes it, as the cut list says). */
export const rectTenonGrows = (length: number, units: Units) =>
  `The part grows by ${formatLength(length, units)} — its length includes the tenon.`;

const more = (n: number) => (n > 1 ? ` (and ${n - 1} more)` : '');

// ---- Drawbore pin authoring (drawbore pins spec D6, D7; fu 711; approved in copy review fu 1061) ------------------------------

/** The Drawbore pin block's heading and field labels (spec D6). */
export const DRAWBORE_TEXT = {
  heading: 'Drawbore pin', pin: 'Pin', at: 'From the shoulder', draw: 'Draw', from: 'Bored from', none: 'None',
  // D11: the mortise pin's offset along the mortise, signed (label approved in copy review fu 1061).
  along: 'Along the mortise',
  // Stopped pin spec S8 (fu 1058; labels approved in copy review fu 1061): right through or stopped, and a stopped pin's depth.
  runs: 'Pin runs', through: 'Right through', stopped: 'Stopped', depth: 'Bore depth',
  // Two pins spec T8 (fu 1063; labels approved in copy review fu 1061): one pin or a pair, and the pair's centre-to-centre spacing.
  pins: 'Pins', one: 'One', two: 'Two', spacing: 'Spacing',
  // Pin stagger spec G8 (fu 1064; label approved in copy review fu 1061): how much farther in the pair's `+` bore sits, signed.
  stagger: 'Stagger',
  // Peg wood (fu 1067, P4; labels owed to the copy review): the wood the pegs are made of, and the default.
  pegWood: 'Peg wood', pegSame: 'Same as the mortised part',
} as const;
/** The covered-mouth note (stopped pin spec S5, fu 1058; approved in copy review fu 1061): which part sits over a mouth of the pin's bore.
 *  A note, never a fault: a covered tip may be trimmed flush before that part goes on. */
const pinExitCovered = (part: string, pair: boolean) => (pair ? `The pins' far ends come out under ${part}.` : `The pin's far end comes out under ${part}.`);
const pinEntryCovered = (part: string, pair: boolean) => (pair ? `The pins' entries are under ${part}.` : `The pin's entry is under ${part}.`);
/** Both mouths' notes in one line (entry first); null when neither is covered. `pair` (two pins spec T9, fu 1063; drafts for the copy
 *  review): a PAIR's words (either bore's mouth covered covers the pair's, `pinMouthCover`). */
export const pinCoverNote = (entry: string | null, exit: string | null, pair = false): string | null =>
  entry === null && exit === null ? null
    : [entry !== null ? pinEntryCovered(entry, pair) : null, exit !== null ? pinExitCovered(exit, pair) : null].filter((x) => x !== null).join(' ');
/** A diameter option the defaults suggest (spec D7). */
export const drawborePinOption = (d: string, suggested: boolean) => (suggested ? `${d} (suggested)` : d);
/** `setDrawbore` on a tenon that is not seated in a mortise (spec D6: a pin crosses both parts). */
export const DRAWBORE_NOT_SEATED = 'Seat the tenon in a mortise first — a drawbore pin crosses both parts.';
/** The note under `Peg wood` when the pegs would default to a sheet good (fu 1072): `sheet` is the mortised part's catalog label.
 *  Words approved in the copy review (2026-12-14): the note names it a sheet, since a custom sheet's label may read as a wood.
 *  A note, never a refusal or a fault: nothing is written, and the cut list still prints the sheet until a solid wood is picked. */
export const pegSheetNote = (sheet: string) => `${sheet} is a sheet, not solid wood: pick a solid wood for the pegs.`;
/** `setDrawbore` refused (fu 1067, P3): the picked peg wood is a sheet good or not in the catalog. Draft, for the copy review. */
export const PEG_WOOD_NOT_SOLID = 'Pegs are split or ripped from solid wood: pick a solid wood or Same as the mortised part.';
/** `setDrawbore` refused: the pin would gain a fault on `part` (spec D4, D6), with the fault's own sentence. */
export const drawboreRefused = (part: string, why: string) => `Can't pin ${part}: ${why}`;
/** `setDrawbore` refused (D11): a closure member's tenon is shared with another joint whose mortise puts its pin elsewhere, so the two
 *  bores in that tenon cannot both line up. */
export const DRAWBORE_TWO_PLACES = "its linked joints would need the tenon's bore in two places — pin each joint where the other's pin lines up.";
/** The note under a pinned tenon or mortise whose pin is faulted (spec D4: kept and noted, never refused after the fact). `pair` (two
 *  pins spec T9, fu 1063; approved in copy review fu 1061): a PAIR's words (one decider: both bores drawn, or neither). */
export const pinKept = (words: readonly string[], pair = false) =>
  `${words[0]!}${more(words.length)} ${pair ? "The pins' bores aren't drawn until they are fixed." : "The pin's bore isn't drawn until it is fixed."}`;
/** The note under a stored tenon with a KEPT fault (spec §3.2, inv 67: a faulted tenon builds nothing). */
export const rectTenonKept = (words: readonly string[]) =>
  `${words[0]!}${more(words.length)} This tenon builds nothing until it is fixed.`;
/** The note under a stored mortise with a KEPT fault (spec §4.2). */
export const mortiseKept = (faults: readonly MortiseFault[], ctx?: { board: Board; mortise: Mortise }) =>
  `${mortiseFaultText(faults[0]!, ctx?.board, ctx?.mortise)}${more(faults.length)} Kept as stored until it is fixed.`;

/**
 * What a part with rect tenons or mortises HAS, in words (copy review fu 972): THE one home of these words, read by joinery's
 * left-alone sentence (`rectJointedLeftAlone`) and the joined Refine's unjoined note (`leanKeep.ts` `tenonJoinChanged`, through
 * `rectJointedNoun` and `rectJointKindsNoun`). By count: one kind alone is `a tenon` / `tenons` / `a mortise` / `mortises` (no
 * article when `article` is false), both kinds `tenons and mortises`. A part with neither never reaches a caller.
 */
function rectJointWords(tenons: number, mortises: number, article: boolean): string {
  if (tenons === 0 && mortises === 0) throw new Error('rectJointWords: a part with no rect tenon and no mortise');
  const kind = (n: number, noun: string) => (n === 1 ? (article ? `a ${noun}` : noun) : `${noun}s`);
  return tenons > 0 && mortises > 0 ? 'tenons and mortises' : tenons > 0 ? kind(tenons, 'tenon') : kind(mortises, 'mortise');
}
/** The STORED count of each kind (faulted ones count, as `hasRectTenons` and `hasMortises` read them). */
const rectJointWordsOf = (b: Pick<Board, 'rectTenons' | 'mortises'>, article: boolean) =>
  rectJointWords(rectTenonsOf(b).length, mortisesOf(b).length, article);

/** Why joinery leaves a part with a rect tenon or a mortise alone (fu 905 D2; copy review fu 972): never grown, trimmed or
 *  moved, as a box-jointed or dovetailed part (`recipes.ts` `leftAloneReason`, after their own sentences). `b` is the part as
 *  `flatDocument` resolved it. The skip reason and, at the ruled-out line's place, the pre-call's note. */
export const rectJointedLeftAlone = (part: string, b: Pick<Board, 'rectTenons' | 'mortises'>) =>
  `${part} has ${rectJointWordsOf(b, true)}, so joinery leaves its size and place alone`;
/** The kinds a kept part is kept for, as the joined Refine's unjoined note names them (fu 972): `tenon`, `mortises`, … */
export const rectJointedNoun = (b: Pick<Board, 'rectTenons' | 'mortises'>) => rectJointWordsOf(b, false);
/** A kept ASSEMBLY's kinds (its definition holds tenons, mortises or both), always plural (fu 972). */
export const rectJointKindsNoun = (tenons: boolean, mortises: boolean) =>
  rectJointWords(tenons ? 2 : 0, mortises ? 2 : 0, false);
