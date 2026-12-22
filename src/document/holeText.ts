import type { Board, BoltSize, CutFrom, Dimension, HoleRow } from './types';
import { MM_PER_INCH, ceilToTick, formatLength, formatMm, imperialAt, isMetric, type Units } from '../units/length';
import { endWord } from './checkedText';
import { faceName } from './angleText';
import { acrossOf, farRadius, hasExitHead, holeInstances, pointReach } from './holes';
import { isTilted, tiltDegrees, tiltResultantDeg, tiltSightlineDeg } from './holeTilt';
import { curveKindWord } from './curves';
import { entryWoodDepth, holeFaults, openNotch, pointHonoured, rowEntry, type FaultCurve, type HoleFault } from './holeFaults';
import { tiltedHole } from './holes';
import { miterFacePoint, slotFace } from './miterSlots';
import type { ProfileKind } from './profiles';
import { geometryBoard } from './profiles';
import { socketPinFaults, type SocketPinFault } from './socketPins';

/** "end" for the length, "side" for width and thickness: THE one home of the word (the Properties labels read it too). */
export { endWord };
const end = endWord;
/** An edge a hole can run past, e.g. "the length max end" (the fault text and the Properties refusal share it). */
export const edgeName = (e: { dim: Dimension; side: CutFrom }) => `the ${e.dim} ${e.side} ${endWord(e.dim)}`;
/** A face choice in the Holes and Mortises panels' Face select, e.g. "Width face — min side" (one home for both). */
export const faceOptionText = (d: Dimension, side: CutFrom) =>
  (d === 'length' ? `Length — ${side} end` : `${d[0]!.toUpperCase()}${d.slice(1)} face — ${side} side`);

const PROFILE_WORD: Record<ProfileKind, string> = { roundover: 'the roundover', cove: 'the cove', ogee: 'the Roman ogee', bead: 'the bead', thumbnail: 'the thumbnail', chamfer: 'the chamfer' };
/** A curve a hole runs into, in words: THE one home, read by the fault text and the Properties hole-into-waste refusal.
 *  An edge profile by its own name (R3); any other curve by `curveKindWord`, unchanged. */
export const curveWord = (c: Pick<FaultCurve, 'kind' | 'profile'>) => (c.profile ? PROFILE_WORD[c.profile] : curveKindWord(c.kind));

/** A fault in words (holes spec §2.4): THE one home (invariant 19), read by the cut-list line and the Properties note.
 *  Lower-case, no full stop: each reader frames it. */
export function holeFaultText(f: HoleFault, r: HoleRow): string {
  const n = f.index + 1;
  switch (f.kind) {
    case 'breaks-out': return f.curve ? `hole ${n} runs into ${curveWord(f.curve)}` : `hole ${n} runs past ${edgeName(f.edge!)}`;
    case 'off-flat': return `hole ${n} sits where a cut has removed the wood`;
    case 'meets-hole': return `hole ${n} meets ${f.other!.row === r.id ? `hole ${f.other!.index + 1}` : 'a hole of another row'}`;
    case 'meets-mortise': return `hole ${n} meets a mortise`;
    case 'too-deep':
      if (f.point) return `the point runs through the ${r.face}`;   // pointed bottoms spec §5
      // Fu 449 (tapered sockets spec §4, approved words; a blind bore's far end is its bottom, Claude's call).
      if (f.taper) return `the taper closes before the ${r.depth === 'through' ? 'far face' : 'bottom'} — reduce the taper or the depth`;
      if (r.head && r.depth === 'through') {
        // Fu 572: with a far-side counterbore the two heads meet (the entry head's name first; lower case, no stop).
        if (hasExitHead(r)) return `the ${r.head === 'countersink' ? 'countersink and counterbore' : 'counterbores'} meet inside the ${r.face}`;
        return `the ${r.head} runs through the ${r.face}`;
      }
      return `the holes are deeper than the ${r.face}`;
    case 'too-shallow': return 'too shallow for its angle';
  }
}

/**
 * fu 599: the refusal for a cam-and-bolt near miss (`HoleFault.camFloor`): the shallowest cam depth on the hole display grid
 * (0.1 mm, or the document's fraction) strictly past `camFloor.past`, or null when that depth would not stay blind.
 */
export function camFloorRefusal(f: HoleFault, units: Units): string | null {
  if (!f.camFloor) return null;
  const k = isMetric(units) ? MM_PER_INCH * 10 : units.precision;
  const depth = (Math.floor(f.camFloor.past * k + 1e-9) + 1) / k;
  if (depth > f.camFloor.max) return null;
  return `The bolt bore reaches the cam's floor — make the cam at least ${holeLengthText(depth, units, 'diameter')} deep.`;
}

/** A fault as what a SOCKET would do (Bore leg sockets, angled holes spec §5): the verb form of `holeFaultText`'s words,
 *  for "<Leg>'s socket would <words> — …". A socket is one bore, so no hole number. Lower-case, no full stop. */
export function socketFaultWords(f: HoleFault): string {
  switch (f.kind) {
    case 'breaks-out': return f.curve ? `run into ${curveWord(f.curve)}` : `run past ${edgeName(f.edge!)}`;
    case 'off-flat': return 'sit where a cut has removed the wood';
    case 'meets-hole': return 'meet another hole';
    case 'meets-mortise': return 'meet a mortise';
    case 'too-deep': return f.taper ? 'close before the far face' : 'run deeper than the part';
    case 'too-shallow': return 'be too shallow for its angle';
  }
}

/** A fault's identity: per hole, except too-deep and too-shallow, properties of the ROW (every hole shares its depth,
 *  diameter and tilt; ruling T2d). A
 *  breaks-out names WHAT it breaks into — an edge, or a curve by id (curves spec §6.3: whole-branch review, finding 2) —
 *  so a hole already past an edge is still refused into an arch's waste. The Properties panels' "does this edit ADD a
 *  fault" (Holes and Curves) reads it, and so does distinctFaults: one key for both, or a hole already past an edge and
 *  in a curve would collapse to one fault on one side of the test and be refused on every edit. */
export const faultKey = (f: HoleFault) => (f.kind === 'too-deep' || f.kind === 'too-shallow' ? f.kind
  : f.kind === 'breaks-out' ? `${f.index}:breaks-out:${f.curve ? `curve:${f.curve.id}` : 'edge'}` : `${f.index}:${f.kind}`);
/** One fault per key, in holeFaults' order: THE one count of a row's faults (invariant 19), read by the bench line and
 *  the Properties note, so a row thinned under its depth reads one fault, not one per hole. A hole past an edge and into
 *  a curve reads two (two things to fix). */
export const distinctFaults = (fs: HoleFault[]) => fs.filter((f, i) => fs.findIndex((g) => faultKey(g) === faultKey(f)) === i);

/** A diameter or pitch that is a whole number of millimetres AND not an exact 1/64 also prints its mm (spec §4.1,
 *  amended): the 32 mm system and 35 mm cups read as what the jig and the bit say. 5" (127 mm) does not. */
function mm(v: number): string {
  const m = v * 25.4;
  const whole = Math.round(m);
  const on64 = Math.abs(v * 64 - Math.round(v * 64)) <= 1e-9;
  return whole > 0 && Math.abs(m - whole) <= 1e-9 && !on64 ? ` (${whole} mm)` : '';
}

/** A hole's diameter or pitch as a hole is specified (spec R7): THE one home (invariant 19), read by the bench line and
 *  by the Holes section's Diameter and Every fields, so the field and the line are one string. Metric: mm to one decimal.
 *  Imperial: the diameter at the document precision, the pitch at 1/64 at least (a jig set to a rounded pitch drifts
 *  along the row). The bench line's imperial ` (35 mm)` annotation is NOT part of it: a field's text must parse back. */
export function holeLengthText(v: number, units: Units, kind: 'diameter' | 'pitch'): string {
  if (isMetric(units)) return formatMm(v, 1);
  return kind === 'pitch' ? formatLength(v, imperialAt(Math.max(units.precision, 64))) : formatLength(v, units);
}

/**
 * One hole row as a bench line (holes spec §4.1, as amended): THE ONE home of these strings (invariant 19). Lengths at
 * the document precision except the pitch, at 1/64 at least (a jig set to a rounded pitch drifts along the row). "last
 * at" is computed from the exact stored values, then rounded. A faulted row (a later edit ran it off the part, spec §2.4)
 * ends with its first fault and how many more — the user's ruling: the bench must not read a wrong row silently.
 */
/** Open holes spec §7 (fu 331): the distinct edges an open row's holes open at (`openNotch`), in hole order; empty for a closed
 *  row or one that crosses nothing. Read by the bench line and the Plans key line. */
export function openEdges(board: Board, r: HoleRow): { dim: Dimension; side: CutFrom }[] {
  if (r.open !== true) return [];
  const g = geometryBoard(board);
  const out: { dim: Dimension; side: CutFrom }[] = [];
  for (const h of holeInstances(g, r)) {
    const e = openNotch(g, h);
    if (e && !out.some((o) => o.dim === e.dim && o.side === e.side)) out.push(e);
  }
  return out;
}

/** A taper's included angle in words (fu 449, tapered sockets spec §8): whole degrees as `6°`, else one decimal, `12.8°`. */
export function taperAngleText(t: number): string {
  const x = Math.round(t * 10) / 10;
  return Number.isInteger(x) ? `${x}°` : `${x.toFixed(1)}°`;
}

/** A reamed row's words (fu 449, tapered sockets spec §8, approved): `, reamed 6° taper (3/4" at the far face)` (a blind bore's
 *  `at the bottom`), the far size the bore's diameter where its axis ends (`farRadius`). Empty for a straight row. THE one home,
 *  read by the bench line and the Plans key. */
export function taperWords(board: Pick<Board, Dimension>, r: HoleRow, units: Units): string {
  const h = holeInstances(board, r)[0];
  if (h?.taper === undefined || r.taper === undefined) return '';
  return `, reamed ${taperAngleText(r.taper)} taper (${holeLengthText(2 * farRadius(h), units, 'diameter')} at the ${h.through ? 'far face' : 'bottom'})`;
}

export function holeLine(board: Board, r: HoleRow, units: Units): string {
  const face = miterFacePlace(board, r);
  const open = openEdges(board, r);
  const opened = open.length > 0 ? `, open at ${open.map(edgeName).join(' and ')}` : '';
  const base = (face?.square ? squareDowelLine(board, r, units, face)
    : holeLineBase(face ? r : atTrueMouth(board, r), units, entryInWood(board, r), miterFaceWhere(board, r, units), pointHonoured(board, r))) + opened + taperWords(board, r, units)
    + socketPinWords(r, units);
  // The socket pin's own faults (fu 1099 (d), spec R5) after the hole's: never a hole fault, but named on the same line.
  const faults = [...distinctFaults(holeFaults(board, r)).map((f) => holeFaultText(f, r)), ...socketPinFaults(board, r).map(socketPinFaultText)];
  if (faults.length === 0) return base;
  return `${base} — check: ${faults[0]!}${faults.length > 1 ? ` (and ${faults.length - 1} more)` : ''}`;
}

/** A socket pin's words (fu 1099 (d), round pins spec R10, a draft for the copy review): `, bored across for a <d> pin <a> in from
 *  the face` (the row's own mouth); empty for an unpinned row. THE one home of the string (inv 19). */
function socketPinWords(r: HoleRow, units: Units): string {
  if (r.pinDiameter === undefined || r.pinAt === undefined) return '';
  // A STOPPED pin (fu 1106, staked pins spec K9) names its stop as the rect mortise line does (`rectTenonText.ts`).
  const stop = r.pinDepth === undefined || r.pinAcross === undefined ? ''
    : `, stopped ${formatLength(r.pinDepth, units)} deep from the ${r.pinAcross} ${r.pinFrom ?? 'min'} ${endWord(r.pinAcross)}`;
  return `, bored across for a ${holeLengthText(r.pinDiameter, units, 'diameter')} pin ${formatLength(r.pinAt, units)} in from the face${stop}`;
}

/** A socket pin fault's words (fu 1099 (d), spec R5; reviewed in fu 1111: E3, E6; E4's `tilted` retired by fu 1106). */
/** A stopped pin's two faults in words (stopped pin spec S4, fu 1058; approved in copy review fu 1061, 2026-12-13; the round faults reuse them since fu 1115): THE one home of the single-pin
 *  sentences, read by the rect mortise pin's faults and, since fu 1115 (E1, E2), a stopped round socket pin's. */
export const STOPPED_PIN_SHORT = 'The stopped pin ends too soon to grip — bore it deeper, past the tenon by at least its own diameter.';
export const STOPPED_PIN_DEEP = 'The stopped pin is bored so deep it would break out of the far face — bore it shallower, or right through.';
export function socketPinFaultText(f: SocketPinFault): string {
  switch (f) {
    case 'not-plain': return 'A pin is bored across a single hole with no counterbore, open edge or cam — remove the pin.';
    case 'bad-axis': return "The pin can't run along the socket — bore it from a side.";
    case 'leaves-socket': return "The pin's bore would miss the socket — move it toward the socket's middle.";
    case 'too-wide': return 'The pin is as wide as the socket — use a smaller pin.';
    case 'meets': return "The pin's bore would meet another hole, mortise or pin — bore it from another side, or move it.";
    // fu 1106 (staked pins spec K7); fu 1115 (E1, E2): the rect stopped pin's sentences, one rule, one sentence.
    case 'stops-short': return STOPPED_PIN_SHORT;
    case 'breaks-out': return STOPPED_PIN_DEEP;
  }
}

/** Refusals of an edit to a cam-and-bolt pair's row (cam-and-bolt spec §4.3), worded like the panel's other refusals. */
export const CAM_PAIR_ALONG = "This hole is half of a cam-and-bolt pair, so which way it runs can't change — remove one row and add it again.";
export const CAM_PAIR_ALONG_DIFFERS = "These two rows run different ways, so they can't move together — move each row on its own.";
export const CAM_PAIR_SEPARATED = "That would pull a cam and its bolt bore apart — keep them meeting, or remove a row.";
export const CAM_PAIR_PARTIAL = 'Only some of these holes are paired with a cam bore — move the rows one at a time.';

/**
 * A whole cam-and-bolt pair as ONE bench line (cam-and-bolt spec §6.3; invariant 19): the cam's size, face and inset from
 * its end, the bolt's size and face, then where the pairs sit along the cam row. Faults of both rows are appended as
 * `holeLine` appends them. The caller passes a WHOLE pair (`camPairRows`).
 */
export function camPairLine(board: Board, cam: HoleRow, bolt: HoleRow, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  const across = acrossOf(cam);
  const where = cam.count === 1
    ? `${f(cam.station)} from the ${cam.along} ${cam.alongFrom} ${end(cam.along)}`
    : `along the ${cam.along}: first ${f(cam.station)} from the ${cam.alongFrom} ${end(cam.along)}, every ${holePitchText(cam, units)}`;
  // A cam pair's rows are plain (`camBolt` `plain`: headless), so `holeSizeText` adds no head text; it reads the depth to 0.1 mm.
  const size = (r: HoleRow) => holeSizeText(r, units);
  const base = `Cam-and-bolt ×${cam.count}: ${size(cam)} in ${holeFaceText(cam)}, ${f(cam.inset)} in from the ${across} ${cam.acrossFrom} ${end(across)}; `
    + `${size(bolt)} from ${holeFaceText(bolt)} into each; ${where}`;
  // Each fault is worded against the row that produced it (its hole numbers and `meets-hole` test are row-relative).
  const faults = [...distinctFaults(holeFaults(board, cam)).map((f) => ({ f, r: cam })), ...distinctFaults(holeFaults(board, bolt)).map((f) => ({ f, r: bolt }))];
  if (faults.length === 0) return base;
  return `${base} — check: ${holeFaultText(faults[0]!.f, faults[0]!.r)}${faults.length > 1 ? ` (and ${faults.length - 1} more)` : ''}`;
}

/** A hole's diameter as a hole is specified, with the imperial mm aside: the bore's and the head's share it. */
const diameterText = (v: number, units: Units) => `${holeLengthText(v, units, 'diameter')}${isMetric(units) ? '' : mm(v)}`;
/** A bore's depth (row, end-cut or head): metric to 0.1 mm like the diameter, imperial at the document precision with no mm
 *  aside, byte for byte as before (fu 1021: a 10.5 mm cam bore is not 11 on the Plans key). */
const depthText = (v: number, units: Units) => holeLengthText(v, units, 'diameter');

/** Fu 572: the far-side counterbore's suffix on the bench line, empty for a row without one. */
const farText = (r: HoleRow, units: Units) => hasExitHead(r) && r.exitHeadDiameter !== undefined
  ? `, far side ${diameterText(r.exitHeadDiameter, units)} counterbore × ${depthText(r.exitHeadDepth ?? 0, units)} deep${r.exitPlug === true ? ', plugged' : ''}` : '';

/** Fu 572: the panel's refusal for an edit that makes a HEADED THROUGH row's heads run through the thickness (ONE home of
 *  the words, invariant 19): with a far-side counterbore they would meet inside it; without, the entry head would run through. */
export function headsRunText(r: Omit<HoleRow, 'id'>): string {
  if (hasExitHead(r)) return r.head === 'countersink' ? `The countersink and counterbore would meet inside the ${r.face}.` : `The counterbores would meet inside the ${r.face}.`;
  return `The ${r.head === 'countersink' ? 'countersink' : 'counterbore'} would run through the ${r.face}.`;
}

/** A row's counterbore or countersink in words (`3/8" counterbore × 3/8" deep`, `3/8" countersink at 82°`): ONE home
 *  (invariant 19), null for a headless row so its text is byte for byte as before. The diameter reads as the bore's does,
 *  the counterbore's depth as the bore's depth does (a countersink's depth is derived, so it is not printed). */
export function holeHeadText(r: HoleRow, units: Units): string | null {
  if (!r.head || r.headDiameter === undefined) return null;
  const dia = diameterText(r.headDiameter, units);
  if (r.head === 'countersink') return `${dia} countersink at ${r.headAngle}°${farText(r, units)}`;
  // Fu 573: a plugged counterbore says so (`, plugged`); its plugs are the cut list's Plugs block.
  return `${dia} counterbore × ${depthText(r.headDepth ?? 0, units)} deep${r.plug === true ? ', plugged' : ''}${farText(r, units)}`;
}

/** A hole's size as the bench line prints it (`1/4" dia × 3/8" deep`; imperial with the mm aside; a head appended after a
 *  comma): ONE home, read by the bench line and the Plans sheet's key lines (feature callouts spec §3). `inWood`: a bore
 *  entering through an end cut's face (`cutEntry`, aprons spec §3.4) prints its depth from the cut face, the one the drill
 *  sets (`… deep from the end cut`); such a bore is headless. Without it, the text is byte for byte as before. `pointed`
 *  (pointed bottoms spec §5): the caller's `pointHonoured(board, r)` — a row alone cannot say whether it is cam-paired — and
 *  then `, pointed (tip …)` (a brad point's `, brad point (tip …)`, fu 1081; a stored twist angle's `, pointed 135° (tip …)`, fu 1082) follows the depth: depth + pointReach rounded UP to the display grid (`ceilToTick`, a shop fraction
 *  or whole mm), so the tip never reads shallower than it is. */
export function holeSizeText(r: HoleRow, units: Units, inWood?: number, pointed = false): string {
  if (inWood !== undefined) return `${diameterText(r.diameter, units)} dia × ${depthText(inWood, units)} deep from the end cut`;
  const tip = pointed && r.depth !== 'through'
    ? `, ${r.point === 'brad' ? 'brad point' : r.pointAngle !== undefined ? `pointed ${r.pointAngle}°` : 'pointed'} (tip ${formatLength(ceilToTick(r.depth + pointReach(r), units), units)})` : '';
  const size = `${diameterText(r.diameter, units)} dia × ${r.depth === 'through' ? 'through' : `${depthText(r.depth, units)} deep`}${tip}`;
  const head = holeHeadText(r, units);
  return head ? `${size}, ${head}` : size;
}

/** A row's pitch as the bench line prints it (1/64 at least; imperial with the mm aside). */
export function holePitchText(r: HoleRow, units: Units): string {
  return `${holeLengthText(r.pitch, units, 'pitch')}${isMetric(units) ? '' : mm(r.pitch)}`;
}

/** The face a row is drilled into, as the bench names it ("the thickness face (max side)"): the bench line and the
 *  design fault's person copy (AI-holes spec §3.1) read it here. */
export const holeFaceText = (r: Pick<HoleRow, 'face' | 'from'>) => faceName(r.face, r.from);

const flip = (f: CutFrom): CutFrom => (f === 'min' ? 'max' : 'min');

/** A bore's angle off square in words, at 0.1° (`13.0°`): ONE home (inv 19) for a tilted row's line (`tiltText`), the Holes
 *  readout (`holeTiltReadout`) and a tenon's oblique pin (`tenonPinWords`), so a staked seat's bore and its leg's tenon print at
 *  one precision (fu 1116 (f): `13.0°` beside `13°` on a raked leg). */
export const tiltAngleText = (deg: number): string => `${deg.toFixed(1)}°`;

/**
 * A tilted bore's bench words (angled holes spec §8): a bit leaning in ONE plane (`verb`: the tool's word; a mortise passes `chopped`) names the end or side it leans toward
 * (a positive slope leans to the far end from `alongFrom`, the far side from `acrossFrom`); a bit leaning in both gives
 * the angle off square and its sightline from the `along` dimension. A blind bore's depth is measured along the bit. Empty for a
 * square row, so a square row's line is byte for byte as before.
 */
export function tiltText(r: Pick<HoleRow, 'face' | 'along' | 'alongFrom' | 'acrossFrom' | 'tiltAlong' | 'tiltAcross' | 'depth'>, verb = 'bored'): string {
  if (!isTilted(r)) return '';
  const deg = tiltAngleText;
  const t = tiltDegrees(r);
  const along = r.tiltAlong ? 1 : 0;
  const acr = r.tiltAcross ? 1 : 0;
  let words: string;
  if (along + acr === 2) words = `${verb} ${deg(tiltResultantDeg(r))} off square on a ${deg(tiltSightlineDeg(r))} sightline from the ${r.along}`;
  else if (along) words = `${verb} ${deg(tiltResultantDeg(r))} off square toward the ${r.along} ${t.along > 0 ? flip(r.alongFrom) : r.alongFrom} ${end(r.along)}`;
  else words = `${verb} ${deg(tiltResultantDeg(r))} off square toward the ${acrossOf(r)} ${t.across > 0 ? flip(r.acrossFrom) : r.acrossFrom} ${end(acrossOf(r))}`;
  return `, ${words}${r.depth === 'through' ? '' : ', depth measured along the bit'}`;
}

/** The Holes section's readout on a tilted row (angled holes §4), at the bench line's own 0.1° (`tiltText`), so the
 *  two never disagree; null for a square row. */
export function holeTiltReadout(r: HoleRow): string | null {
  if (!isTilted(r)) return null;
  return `Bore ${tiltAngleText(tiltResultantDeg(r))} off square · sightline ${tiltAngleText(tiltSightlineDeg(r))} from the ${r.along}`;
}

/**
 * A single-hole row's in-wood depth when its bore enters through an end cut's face (aprons spec §3.4): from the cut face
 * along the bit (`entryWoodDepth`, the ONE formula; a tilted bore's, dowelled miters spec §5). Undefined for every other
 * row, so its line is byte for byte as before. Only a single-hole row's bore enters (`cutEntry`); a row of several through
 * an end cut stays off-flat, its line noted.
 */
export function entryInWood(board: Board, r: HoleRow): number | undefined {
  return entryWoodDepth(board, r);
}

/**
 * Where a TILTED bore entering through its end miter (a planned dowel, dowelled miters spec §5) sits ON THE MITER FACE, as a
 * doweling jig is set (the user's ruling 2026-11-05, "On the miter face"): its distance from the miter's LONG POINT along the
 * face's slope direction, and from a named stock side across the face, e.g. `on the miter face 7/8" from the long point and
 * 3/8" from the thickness min side`. Its stored mouth (spec §3.2) is the axis traced back through the waste and may lie off
 * the part, so it is not printed. The mouth centre on the plane is `c + run·bit` (`cutEntry`'s axial run; `snapPoints.ts`'
 * point). `slotFace`'s frame: on a frame miter `u` is the face's diagonal and `v` the thickness, on a case miter `u` the width
 * and `v` the diagonal; `o` at width 0, thickness 0, both axes pointing away from it, so a coordinate is its distance from the
 * min side. The long point is `miterLongSide`'s side of the miter's `along`, read through `miterSlots.ts` `miterFacePoint` (the angle cut's own flags, flipped with the part's
 * mirror, inv 44). The side across is named by the row's own flag on that dimension, as the stored line names it, so a mirrored
 * part (its flags flipped, its geometry reflected) prints the same numbers. Null for every other row (byte for byte as before),
 * and for an end cut with no face frame (`slotFace` null: a compound or offset miter).
 */
export function miterFaceWhere(board: Board, r: HoleRow, units: Units): string | null {
  const p = miterFacePlace(board, r);
  if (!p) return null;
  return `on the miter face ${formatLength(p.fromLong, units)} from the long point and ${formatLength(p.fromSide, units)} from the ${p.across} ${p.side} ${end(p.across)}`;
}

/** `miterFaceWhere`'s numbers (the ONE computation), plus whether the bit is SQUARE TO THE MITER FACE: parallel to the
 *  entered cut's normal `n` to 1e-9 (the planner's dowels, copy review fu 824 item D). Null exactly when `miterFaceWhere` is. */
function miterFacePlace(board: Board, r: HoleRow): { fromLong: number; fromSide: number; across: Dimension; side: CutFrom; square: boolean } | null {
  const x = rowEntry(board, r);
  if (!x || !tiltedHole(x.h)) return null;
  const f = slotFace(board, r.from);
  if (!f) return null;
  const { h, e } = x;
  const rel = [0, 1, 2].map((i) => h.centre[i]! + e.run * h.bit[i]! - f.o[i]!);
  const on = (w: readonly number[]) => rel[0]! * w[0]! + rel[1]! * w[1]! + rel[2]! * w[2]!;
  // The long point and the face's other axis: `miterSlots.ts` `miterFacePoint`, the ONE reading (the biscuits' too, fu 831).
  const p = miterFacePoint(board, r.from, on(f.u), on(f.v));
  if (!p) return null;
  const { fromLong, across } = p;
  const side = r.along === across ? r.alongFrom : r.acrossFrom;
  const coord = p.acrossAt;
  const fromSide = side === 'min' ? coord : board[across] - coord;
  const [b, n] = [h.bit, e.n];
  const cross = Math.hypot(b[1]! * n[2]! - b[2]! * n[1]!, b[2]! * n[0]! - b[0]! * n[2]!, b[0]! * n[1]! - b[1]! * n[0]!);
  const square = cross <= 1e-9 * Math.hypot(b[0]!, b[1]!, b[2]!) * Math.hypot(n[0]!, n[1]!, n[2]!);
  return { fromLong, fromSide, across, side, square };
}

/**
 * A TILTED single bore entering through an end cut with NO miter-face frame (fu 829: a compound or offset miter, where
 * `slotFace` is null, so `miterFaceWhere` cannot read it from the long point): the row with its `station` and `inset`
 * replaced by where its axis actually meets the cut (`c + run·bit`, `cutEntry`'s point, the one `miterFacePlace` reads),
 * measured from the same stock sides the row names. Its stored mouth is the axis traced back through the waste and may lie
 * off the part, so it is never printed (inv 59: a reader of a compound-cut part is correct or refuses). Every other row is
 * returned as it is.
 */
function atTrueMouth(board: Board, r: HoleRow): HoleRow {
  if (r.count !== 1) return r;
  const x = rowEntry(board, r);
  if (!x || !tiltedHole(x.h)) return r;
  const at = (d: Dimension) => x.h.centre[DIM_INDEX[d]]! + x.e.run * x.h.bit[DIM_INDEX[d]]!;
  const from = (d: Dimension, side: CutFrom) => (side === 'min' ? at(d) : board[d] - at(d));
  return { ...r, station: from(r.along, r.alongFrom), inset: from(acrossOf(r), r.acrossFrom) };
}
const DIM_INDEX: Record<Dimension, 0 | 1 | 2> = { length: 0, width: 1, thickness: 2 };

/** The Holes section's note on a bore entering through an end cut (fu 820): its line gives the place and depth on the cut, while its Depth
 *  field, and a tilted one's First at and In from, are the stored numbers, traced back through the waste to the square end. Null for every
 *  other row. Draft words (copy review fu 1203). */
export function tracedBackNote(board: Board, r: HoleRow): string | null {
  const x = r.count === 1 ? rowEntry(board, r) : null;
  if (!x) return null;
  return tiltedHole(x.h) ? 'Depth, First at and In from are measured from the square end, before the angle is cut. The line at the top gives the place and depth on the cut.'
    : 'Depth is measured from the square end, before the angle is cut. The line at the top gives the depth from the cut.';
}

/** A dowel SQUARE TO ITS MITER FACE (copy review fu 824 item D): `Hole <dia> dia × <wood depth> deep, bored square to the
 *  miter face at the length <end> end, <x> from the long point and <y> from the <dim> <side> side`. The depth is the in-wood
 *  depth from the face (`entryInWood`), which, the bit being square to the face, is the depth the jig sets; no tilt words. */
function squareDowelLine(board: Board, r: HoleRow, units: Units, p: NonNullable<ReturnType<typeof miterFacePlace>>): string {
  const f = (n: number) => formatLength(n, units);
  const inWood = entryInWood(board, r)!;
  return `Hole ${diameterText(r.diameter, units)} dia × ${depthText(inWood, units)} deep, bored square to the miter face at ${holeFaceText(r)}, `
    + `${f(p.fromLong)} from the long point and ${f(p.fromSide)} from the ${p.across} ${p.side} ${end(p.across)}`;
}

function holeLineBase(r: HoleRow, units: Units, inWood?: number, onFace?: string | null, pointed = false): string {
  return holeLineSquare(r, units, inWood, onFace, pointed) + tiltText(r);
}

function holeLineSquare(r: HoleRow, units: Units, inWood?: number, onFace?: string | null, pointed = false): string {
  const f = (n: number) => formatLength(n, units);
  const size = holeSizeText(r, units, inWood, pointed);
  const where = `in ${holeFaceText(r)}`;
  if (onFace) return `Hole ${size} ${where}, ${onFace}`;            // a single-hole row (only one enters)
  const across = acrossOf(r);
  const inset = `${f(r.inset)} in from the ${across} ${r.acrossFrom} ${end(across)}`;
  if (r.count === 1) return `Hole ${size} ${where}, ${f(r.station)} from the ${r.along} ${r.alongFrom} ${end(r.along)}, ${inset}`;
  const pitch = holePitchText(r, units);
  const last = r.station + (r.count - 1) * r.pitch;
  return `Row of ${r.count} holes ${size} ${where}, along the ${r.along}: first ${f(r.station)} from the ${r.alongFrom} ${end(r.along)}, every ${pitch}, last at ${f(last)}; ${inset}`;
}

/*
 * ---- The Hinge cup link (fu 665, R2). Draft words (copy review fu 1014). ----
 */
/** The Hinge cup preset's link choice: its label. Draft words (copy review fu 1014). */
export const HINGE_LINK_LABEL = 'Hinge cup takes';
/** The choice that makes a new type from the Hinge preset. Draft words (copy review fu 1014). */
export const HINGE_LINK_NEW = 'New Hinge type';
/** The choice that adds the cup with no link. Draft words (copy review fu 1014). */
export const HINGE_LINK_NONE = "Don't link";
/** The choice that links the cup to an existing type, named as stored (never parsed, inv 55). Draft words (copy review fu 1014). */
export const hingeLinkTo = (type: string) => `Link to ${type}`;

/*
 * ---- Bolt and nut hardware (fu 1090). Draft words (copy review owed). ----
 */
/** The hex bolt type a Bolt and nut row brings, e.g. `5/16" × 1" hex bolts` (metric `M8 × 25 mm hex bolts`). The size word is fixed;
 *  the length goes through `formatLength` in the size's own system (`boltNameUnits`, fu 1093; inv 52). The `×` is U+00D7. */
export const boltTypeName = (length: number, units: Units, size: BoltSize) =>
  `${size === 'M8' ? 'M8' : '5/16"'} × ${formatLength(length, boltNameUnits(units, size))} hex bolts`;
/** fu 1093 (spec §3): a bolt type is named in its SIZE's own system: the document's units when they are of that system, else
 *  inches (at the document's precision) for 5/16 and millimetres for M8, so a units switch alone never changes the name planned. */
const boltNameUnits = (units: Units, size: BoltSize): Units =>
  isMetric(units) === (size === 'M8') ? units : size === 'M8' ? { display: 'metric-mm', precision: units.precision } : imperialAt(units.precision);
/** fu 1093 (spec §4): the Holes row's note for a linked bolt that no longer fits, its declared `length` in the bolt SIZE's own system
 *  (fu 1095, the user's pick: `boltNameUnits`, as the type the button makes is named). */
export const boltFitText = (fit: 'short' | 'long', length: number, units: Units, size: BoltSize) => fit === 'short'
  ? `This ${formatLength(length, boltNameUnits(units, size))} bolt is now too short to take the washer and nut.`
  : `This ${formatLength(length, boltNameUnits(units, size))} bolt now stands out past the far counterbore.`;
/** fu 1093: the note's button, the length the preset would pick now, in the size's own system (fu 1095). */
export const boltUseLabel = (pick: number, units: Units, size: BoltSize) => `Use ${formatLength(pick, boltNameUnits(units, size))} bolts`;
/** The nut type a Bolt and nut row brings: `5/16" nuts` (metric `M8 nuts`). */
export const nutTypeName = (metric: boolean) => (metric ? 'M8 nuts' : '5/16" nuts');
/** The washer type a Bolt and nut row brings: `5/16" washers` (metric `M8 washers`). */
export const washerTypeName = (metric: boolean) => (metric ? 'M8 washers' : '5/16" washers');
