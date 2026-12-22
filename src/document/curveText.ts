import type { Board, CurveCut, Dimension, ProfileCut, ProfileEnd, ProfileSide } from './types';
import { formatLength, type Units } from '../units/length';
import { edgeName, endWord } from './holeText';
import {
  archFields, bowFields, cornerFields, curveFaults, cutoutFields, freeFields, handholdFields, spanOf, squareSpan, tracedTwin, uvDims, type CurveFault,
} from './curves';
import { endPos, endToEnd, geometryBoard, oneSide, profileAsymmetric, profileFields, profileToFields, runDim, viewProfileFaults, type ProfileFault, type ProfileFields } from './profiles';
import { faceOutline, openingWord, sideStretch } from './profilePath';
import { faceName } from './angleText';
import { cap } from './textCase';
import { bowPlace, cornerPlace } from './curvePlace';
import { roundOf } from './roundStock';

/** A stored path's pieces in words (the fallback for a curve no preset reads): "N arcs and M lines", and, for a path
 *  holding a spline (fu 364), ", and K free curves". Counted on the STORED segments. */
export function segmentWords(c: CurveCut): string {
  const n = (t: CurveCut['segments'][number]['type']) => c.segments.filter((s) => s.type === t).length;
  const arcs = n('arc'), lines = n('line'), splines = n('spline');
  const base = `${arcs} arc${arcs === 1 ? '' : 's'} and ${lines} line${lines === 1 ? '' : 's'}`;
  return splines === 0 ? base : `${base}, and ${splines} free curve${splines === 1 ? '' : 's'}`;
}

/** A fault in words (spec §2.5, P4): THE one home (invariant 19), read by the bench line and the Properties note.
 *  Lower-case, no full stop. */
export function curveFaultText(f: CurveFault): string {
  return f.kind === 'runs-off' ? `runs past ${edgeName(f.edge!)}` : f.kind === 'crosses-itself' ? 'crosses itself'
    // fu 1158 (a) (pocket floors spec F2).
    : f.kind === 'floor-too-big' ? 'its round floor is deeper than the recess or tighter than its corners' : 'cuts right through the part';
}

const other = (through: Dimension, d: Dimension): Dimension => uvDims(through).find((x) => x !== d)!;
const radiusOf = (span: number, rise: number) => (span * span / 4 + rise * rise) / (2 * rise);

/** fu 1158 (a) (pocket floors spec F11): a recess's round floor in the size words, or nothing for a flat one. */
const floorWords = (r: NonNullable<CurveCut['recess']>, f: (x: number) => string) => (r.floor === undefined ? '' : `, ${f(r.floor)} round floor`);
/** fu 1158 (a) (pocket floors spec F11): the bit a round floor is routed with — a core-box bit as wide as the slot when the
 *  floor is round right across (r = half the narrower side), else a bowl-and-tray bit of that corner radius. */
const floorBit = (r: number, narrow: number, f: (x: number) => string) =>
  (2 * r >= narrow - 1e-9 ? `a ${f(narrow)} core-box bit` : `a bowl-and-tray bit with a ${f(r)} corner radius`);

/**
 * One curve as a bench line (spec §4.1, P2, P7): THE ONE home of these strings (invariant 19). The derived radius in
 * brackets is for the trammel. A faulted curve ends with its first fault.
 */
export function curveLine(board: Board, c: CurveCut, units: Units): string {
  return withCheck(curveLineBase(board, c, units), curveFaultWords(board, c));
}

/** A bench line with its first fault (THE one home of the ` — check: …` suffix: curves and swept profiles alike). */
const withCheck = (base: string, faults: readonly string[]): string =>
  faults.length === 0 ? base : `${base} — check: ${faults[0]!}${faults.length > 1 ? ` (and ${faults.length - 1} more)` : ''}`;

/** A profile fault in words (P12, Q6): THE one home (invariant 19). Lower-case, no full stop. */
export function profileFaultText(f: ProfileFault): string {
  switch (f.kind) {
    // fu 1150 (b) (opening profiles spec O6).
    case 'no-opening': return 'the opening it runs round is not open on this face';
    // fu 1154 (a) (square corners spec S7).
    case 'square-opening': return 'the opening it runs round has square corners, which a bearing cannot follow';
    // fu 1156 (a) (pocket-mouth spec M2).
    case 'past-floor': return 'it reaches the floor, leaving no wall below it';
    // fu 1156 (d) (opening runs meet spec R3).
    case 'meets-opening': return 'its band runs into another opening';
    // fu 1166 (a), (b).
    case 'meets-profile': return 'its band runs into another profile';
    case 'stop-off': return 'a stop runs off the part';
    case 'overlap': return 'it overlaps another profile on this edge';
    case 'runs-off': return 'it runs off the part';
    case 'too-tight': return 'it is too tight for the curve';
    case 'chamfer-full': return 'runs the whole length of a straight edge, the same cut as an Angles chamfer';
    // fu 893 (ramp stops spec D3, D8): a stored ramp on a shaped edge, which builds the router's run-out there; fu 1134 (b)
    // (swept ramps spec S1, S7): only where a stop lies on a curve.
    case 'ramp-swept': return 'has a ramp stop on a curve, which needs a straight edge';
    // fu 1134 (a) (lamb's tongue spec T6, T8).
    case 'tongue-swept': return "has a lamb's tongue stop on a curve, which needs a straight edge";
    // fu 364 (free curves spec F5).
    case 'free-curve': return "can't follow a free curve yet";
  }
}

/** The Profiles row's note for a swept-shaped End to end that runs STRAIGHT (`runsStraight`; final review I1, the user's
 *  ruling): too tight to follow its curve, it is cut as a2 cut it. A row note only — the bench line describes what is cut. */
export const RUNS_STRAIGHT_NOTE = 'Runs straight: too tight to follow the curve.';
/** The fallback note by its cause (Q10; one home): the first kind of the profile's swept judgement (`fallbackCause`). */
export function runsStraightNote(kind: ProfileFault['kind']): string {
  switch (kind) {
    case 'too-tight': return RUNS_STRAIGHT_NOTE;
    case 'overlap': return 'Runs straight: it would overlap another profile if it followed the curve.';
    // fu 1166 (b): a stop that would run into the band round an opening only by following (`harmFaults`).
    case 'meets-profile': return 'Runs straight: it would run into another profile if it followed the curve.';
    case 'runs-off': case 'stop-off': return 'Runs straight: it would run off the part if it followed the curve.';
    // Never a cause: a run round an opening is never one-side, so it never falls back.
    case 'no-opening': case 'square-opening': case 'past-floor': case 'meets-opening': return RUNS_STRAIGHT_NOTE;
    // Never a cause: chamfer-full is decided on the shape, so a swept-shaped run (the only kind that falls back) never has it.
    case 'chamfer-full': return RUNS_STRAIGHT_NOTE;
    // Never a cause either: decided on the shape, never by the swept judgement's fit.
    case 'ramp-swept': case 'tongue-swept': return RUNS_STRAIGHT_NOTE;
    // fu 364 (F5): the cause a stop or End to end along a free curve runs straight.
    case 'free-curve': return "Runs straight: a profile can't follow a free curve yet.";
  }
}
/**
 * A stored profile fault as the Properties row's note (final fix F5), from the same words: a stop off the part, a profile
 * running off it and one too tight for its curve are what a resize causes (" at this size."); an overlap never is — every
 * row station is measured from the min end, so a resize cannot make one (an a1 file's stacked identical profiles, faulted
 * on load by P12) — so it reads without the clause.
 */
export function profileFaultNote(f: ProfileFault): string {
  const t = profileFaultText(f);
  switch (f.kind) {
    case 'overlap': return `${cap(t.replace(/^it /, ''))}.`;
    case 'too-tight': return `${cap(t.replace(/^it is /, ''))} at this size.`;
    case 'stop-off':
    case 'runs-off': return `${cap(t)} at this size.`;
    // C4: not a size's doing (a station never becomes through), so no clause.
    case 'chamfer-full': return `${cap(t)}.`;
    case 'ramp-swept': case 'tongue-swept': case 'free-curve': return `${cap(t)}.`;
    // fu 1150 (b) (O6): the opening's own edit, never a size's.
    case 'no-opening': case 'square-opening': return `${cap(t)}.`;
    // fu 1156 (a) (M2): the depth's own edit.
    case 'past-floor': return `${cap(t)}.`;
    // fu 1156 (d) (R3): either opening's edit, never a size's alone.
    case 'meets-opening': case 'meets-profile': return `${cap(t)}.`;
  }
}

/** Every fault of a curve in words: the curve's own first (`curveFaults`), then, for a geometry view's profile curve, the
 *  STORED profile's (`viewProfileFaults`). */
function curveFaultWords(board: Board, c: CurveCut): string[] {
  return [...curveFaults(board, c).map(curveFaultText), ...viewProfileFaults(c).map(profileFaultText)];
}
/** A curve with any fault, its own or its stored profile's: never collapsed, keyed with the fault suffix. */
export const curveFaulted = (board: Board, c: CurveCut): boolean => curveFaults(board, c).length > 0 || viewProfileFaults(c).length > 0;

/** A stopped profile's stations (P15), lo then hi along the run from its min end; a through end reads as that end. */
function spanWords(c: CurveCut, units: Units): string {
  const span = spanOf(c);
  if (!span) return '';
  const lo = span.stopLo ? formatLength(span.lo, units) : `the ${c.through} min end`;
  const hi = span.stopHi ? formatLength(span.hi, units) : `the ${c.through} max end`;
  return `, from ${lo} to ${hi} ${stoppedWord(span.tongue ? 'tongue' : span.ramp !== undefined ? 'ramp' : undefined)}`;
}
/** fu 893 (ramp stops spec D8): the stopped run's closing words, THE one home: a ramp-stopped chamfer says so, and a lamb's
 *  tongue (fu 1134 (a), T8). */
const stoppedWord = (stop: ProfileCut['runout']) => (stop === 'tongue' ? "(stopped, lamb's tongue)" : stop === 'ramp' ? '(stopped, ramped)' : '(stopped)');
/** The Plans key's closing words (featureKeys), beside `stoppedWord`: `, stopped`, `, stopped, ramped`, `, stopped, lamb's tongue`. */
export const stoppedKey = (span: { ramp?: number; tongue?: true }): string => stopKeyWords(span.tongue ? 'tongue' : span.ramp !== undefined ? 'ramp' : undefined);
/** `stoppedKey` by the stored stops (fu 1134 (b), S7): a swept run's key, which has no span. */
export const stopKeyWords = (stop: ProfileCut['runout']): string => (stop === 'tongue' ? ", stopped, lamb's tongue" : stop === 'ramp' ? ', stopped, ramped' : ', stopped');

/** A profile's short words (spec §4): THE one home, read by the bench line and the Plans key. */
type ProfileWords = Pick<ProfileFields, 'kind' | 'size' | 'depth' | 'fillet'>;
export function profileName(p: ProfileWords, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  switch (p.kind) {
    case 'roundover': return `Roundover ${f(p.size)}`;
    case 'cove': return `Cove ${f(p.size)}`;
    case 'ogee': return `Roman ogee ${f(p.size)}`;
    case 'bead': return `Bead ${f(p.size)} with a ${f(p.fillet!)} quirk`;
    case 'thumbnail': return `Thumbnail ${f(p.size)} × ${f(p.depth!)}`;
    // fu 892 (C7): face × edge when the legs differ, as a thumbnail's reach × depth.
    // Copy review fu 1061 (3): unequal legs name each by the row's own labels (Reach, Depth).
    case 'chamfer': return p.depth === undefined ? `Chamfer ${f(p.size)}` : `Chamfer ${f(p.size)} reach, ${f(p.depth)} deep`;
  }
}
const topFace = (p: ProfileFields) => { const [u, v] = uvDims(p.through); return p.facing === 'v' ? faceName(v, p.vFrom) : faceName(u, p.uFrom); };
/** A profile's fillet in words, or nothing (THE one home: the bench line, the four-edge collapse and the Plans key). */
export const filletWords = (p: ProfileWords, units: Units) => (p.kind !== 'bead' && (p.fillet ?? 0) > 0 ? `, with a ${formatLength(p.fillet!, units)} fillet` : '');
function profileLine(p: ProfileFields, units: Units): string {
  const [u, v] = uvDims(p.through);
  const top = profileAsymmetric(p) ? `, top on ${topFace(p)}` : '';
  return `${profileName(p, units)} on the edge between ${faceName(u, p.uFrom)} and ${faceName(v, p.vFrom)}, along the ${p.through}${top}${filletWords(p, units)}`;
}

function curveLineBase(board: Board, c: CurveCut, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  const through = c.through === 'thickness' ? '' : `, cut through the ${c.through}`;
  const prof = profileFields(c);
  if (prof) return `${profileLine(prof, units)}${spanWords(c, units)}`;
  const arch = archFields(c);
  if (arch) {
    const edge = edgeName({ dim: other(c.through, arch.along), side: arch.side });
    const end = endWord(arch.along);
    if (arch.rise === arch.span / 2) {
      return `Half-round notch on ${edge}, ${f(arch.span)} wide, centred ${f(arch.start + arch.span / 2)} from the ${arch.along} ${arch.from} ${end} (radius ${f(arch.span / 2)})${through}`;
    }
    const r = f(radiusOf(arch.span, arch.rise));
    if (Math.abs(board[arch.along] - (arch.start + arch.span) - arch.start) <= 1e-9) {
      return `Arch on ${edge}, ${f(arch.start)} in from each ${arch.along} ${end}: ${f(arch.span)} span, ${f(arch.rise)} rise (radius ${r})${through}`;
    }
    return `Arch on ${edge}, from ${f(arch.start)} to ${f(arch.start + arch.span)} from the ${arch.along} ${arch.from} ${end}: ${f(arch.rise)} rise (radius ${r})${through}`;
  }
  const bow = bowFields(c, board);
  if (bow) {
    const edge = edgeName({ dim: other(c.through, bow.along), side: bow.side });
    const r = f(radiusOf(bow.span, bow.rise));
    const head = `Bow ${edge} ${f(bow.rise)}`;
    // fu 417 (D5): a shifted Bow reads by where it SITS (`bowPlace`), never by comparing its span to the edge (a shifted Bow's span
    // can be an ulp off). `edge` and `short` are today's text, byte for byte.
    switch (bowPlace(bow, board)) {
      case 'shoulders': return `${head} between the shoulders (radius ${r})${through}`;
      case 'across': return `${head} across the shoulders (radius ${r})${through}`;
      case 'literal': {
        const a = bow.start ?? 0;
        return `${head} from ${f(a)} to ${f(a + bow.span)} from the ${bow.along} ${bow.from ?? 'min'} ${endWord(bow.along)} (radius ${r})${through}`;
      }
      case 'edge': return `${head} (radius ${r})${through}`;
      case 'short': return `${head} over ${f(bow.span)} from the ${bow.along} ${bow.from ?? 'min'} ${endWord(bow.along)} (radius ${r})${through}`;
    }
  }
  const corner = cornerFields(c);
  if (corner) {
    const [u, v] = uvDims(c.through);
    const base = `Round the corner of ${edgeName({ dim: u, side: corner.uFrom })} and ${edgeName({ dim: v, side: corner.vFrom })}`;
    const radius = `to a ${f(corner.radius)} radius${through}`;
    if (corner.start) {
      const { dim, at } = corner.start;
      const end = dim === u ? corner.uFrom : corner.vFrom;
      // The corner is no longer at `dim`'s end, so only the edge it rounds is named (the user's copy review, 2026-12-11).
      const edge = `Round the corner of ${dim === u ? edgeName({ dim: v, side: corner.vFrom }) : edgeName({ dim: u, side: corner.uFrom })}`;
      if (cornerPlace(corner, board) === 'shoulder') return `${edge} at the ${dim} ${end} shoulder ${radius}`;
      return `${edge}, ${f(at)} from the ${dim} ${end} ${endWord(dim)}, ${radius}`;
    }
    return `${base} ${radius}`;
  }
  // fu 364 (free curves spec F6): the stations from the same end as the Start, each offset's depth first (a tape and a square).
  const free = freeFields(c);
  if (free) {
    const edge = edgeName({ dim: other(c.through, free.along), side: free.side });
    const offsets = free.offsets.map((o) => `${f(o.depth)} in at ${f(o.at)}`).join(', ');
    return `Free curve on ${edge}, from ${f(free.start)} to ${f(free.start + free.span)} from the ${free.along} ${free.from} ${endWord(free.along)}: offsets ${offsets}${through}`;
  }
  // fu 1146 (b) (handholds spec H6): the size, the centre by a tape and a square, then the shop order (bore each end, saw between).
  const hold = handholdFields(c);
  // fu 365 (recesses spec R11): a recess — its size, depth and face, its centre as a handhold's, then the shop order.
  if (hold && c.recess) {
    const edge = edgeName({ dim: other(c.through, hold.along), side: hold.side });
    return `Recess ${f(hold.length)} × ${f(hold.width)}, ${f(c.recess.depth)} deep in the ${c.through} ${c.recess.face} face${floorWords(c.recess, f)}, centred ${f(hold.at)} from the ${hold.along} ${hold.from} ${endWord(hold.along)} and ${f(hold.inset)} in from ${edge}: rout with ${c.recess.floor === undefined ? `a ${f(hold.width)} straight bit` : floorBit(c.recess.floor, hold.width, f)} between stops`;
  }
  if (hold) {
    const edge = edgeName({ dim: other(c.through, hold.along), side: hold.side });
    return `Handhold ${f(hold.length)} × ${f(hold.width)}${through}, centred ${f(hold.at)} from the ${hold.along} ${hold.from} ${endWord(hold.along)} and ${f(hold.inset)} in from ${edge}: bore each end with a ${f(hold.width)} bit, saw between`;
  }
  // fu 1150 (c) (cut-outs spec C7): a cut-out (bored at each corner, sawn between) or a pocket (routed with a bit that fits its
  // corners), its size, its corners and its centre as a handhold's.
  const cut = cutoutFields(c);
  if (cut) {
    const edge = edgeName({ dim: other(c.through, cut.along), side: cut.side });
    const centre = `centred ${f(cut.at)} from the ${cut.along} ${cut.from} ${endWord(cut.along)} and ${f(cut.inset)} in from ${edge}`;
    // fu 1154 (a) (square corners spec S5): square corners are routed (or sawn) and then chopped or pared square.
    if (cut.radius === 0) return c.recess
      ? `Pocket ${f(cut.length)} × ${f(cut.width)}, ${f(c.recess.depth)} deep in the ${c.through} ${c.recess.face} face${floorWords(c.recess, f)}, square corners, ${centre}: rout with a straight bit, then chop the corners square`
      : `Cut-out ${f(cut.length)} × ${f(cut.width)}, square corners${through}, ${centre}: bore inside the waste, saw to the lines, pare the corners square`;
    if (c.recess) return `Pocket ${f(cut.length)} × ${f(cut.width)}, ${f(c.recess.depth)} deep in the ${c.through} ${c.recess.face} face${floorWords(c.recess, f)}, ${f(cut.radius)} corners, ${centre}: rout with ${c.recess.floor === undefined ? `a straight bit no wider than ${f(2 * cut.radius)}` : floorBit(c.recess.floor, Math.min(cut.width, cut.length), f)}`;
    return `Cut-out ${f(cut.length)} × ${f(cut.width)}, ${f(cut.radius)} corners${through}, ${centre}: bore each corner with a ${f(2 * cut.radius)} bit, saw between`;
  }
  return `Curve cut through the ${c.through}: ${segmentWords(c)}`;
}

/**
 * How a SWEPT profile (profile runs b1, Q2) runs, in words: a loop goes `all round`; an End to end run whose side's stretch
 * carries round corner arcs (an `'arc'` end: B1's station or B1a's mitre) goes `round the corner` for one and `round the
 * corners` for two (Q7 amended, implementation b1); an End to end run that only follows its own side (an arch, a notch, a
 * bow) has no clause — it reads as chunk 1's line. Judged on the stretch, never the path, so a faulted profile (no path)
 * reads the same. THE one home: the bench line, the Plans key, the row.
 */
export function sweptRun(view: Pick<Board, Dimension | 'curves'>, p: ProfileCut): 'all round' | 'round the corner' | 'round the corners' | `round the ${ReturnType<typeof openingWord>}` | null {
  if ('around' in p.run) return `round the ${openingWord(view, p.run.around)}`;   // fu 1150 (b) (spec O7)
  if ('loop' in p.run) return 'all round';
  const outline = faceOutline(view);
  let arcs = 0;
  for (const e of [p.run.start, p.run.end]) {
    const s = outline ? sideStretch(view, outline, e.side) : null;
    if (!s) continue;
    if (endToEnd(p.run)) { arcs = (s.startEnd === 'arc' ? 1 : 0) + (s.endEnd === 'arc' ? 1 : 0); break; }
    // Any other run (profile runs b2) takes the corner arcs of its THROUGH ends only: a station ends the run where it stands.
    if (!('through' in e)) continue;
    // The stretch runs plan-CCW: ascending along the run dimension on the width-min and length-max sides, descending on the others.
    const ascending = e.side.across === 'width' ? e.side.from === 'min' : e.side.from === 'max';
    const atStart = ascending === (e.through === 'min');
    if ((atStart ? s.startEnd : s.endEnd) === 'arc') arcs++;
  }
  return arcs === 0 ? null : arcs === 1 ? 'round the corner' : 'round the corners';
}

/** The rectangle's sides in plan-CCW order; a run on face max travels this way round, on face min the other (Q21). */
const SIDE_ORDER: readonly ProfileSide[] = [
  { across: 'width', from: 'min' }, { across: 'length', from: 'max' }, { across: 'width', from: 'max' }, { across: 'length', from: 'min' },
];
const sideIndex = (s: ProfileSide) => SIDE_ORDER.findIndex((x) => x.across === s.across && x.from === s.from);
const sideName = (s: ProfileSide) => edgeName({ dim: s.across, side: s.from });

/**
 * A stopped run's stations in words (profile runs b2, Q21): THE one home (invariant 19). One side: `, from <a> to <b>
 * (stopped)`, lo then hi along the run dimension, a through end reading as that end. Two sides: `, from <Start> round
 * <between> to <Stop> (stopped)`, each end `<side> at <station>` or `<side> at its <runDim> <min|max> end`; <between> names
 * the sides strictly between Start and Stop in the FACE's travel order (face max plan-CCW, face min the reverse): none
 * `the corner`, one its name, two `<a> and <b>`. Stations go through `formatLength` and `endPos`, never typed.
 */
export function stopWords(view: Pick<Board, Dimension>, p: ProfileCut, units: Units): string {
  if (!('start' in p.run) || endToEnd(p.run)) return '';
  const { start, end } = p.run;
  const rd = (e: ProfileEnd) => runDim(e.side);
  const one = (e: ProfileEnd) => ('through' in e ? `the ${rd(e)} ${e.through} ${endWord(rd(e))}` : formatLength(endPos(view, e), units));
  if (oneSide(p.run)) {
    const [lo, hi] = endPos(view, start) <= endPos(view, end) ? [start, end] : [end, start];
    return `, from ${one(lo)} to ${one(hi)} ${stoppedWord(p.runout)}`;
  }
  const at = (e: ProfileEnd) => `${sideName(e.side)} at ${'through' in e ? `its ${rd(e)} ${e.through} ${endWord(rd(e))}` : formatLength(endPos(view, e), units)}`;
  const i = sideIndex(start.side), j = sideIndex(end.side);
  const step = p.face === 'max' ? 1 : 3;
  const between: string[] = [];
  for (let k = (i + step) % 4; k !== j; k = (k + step) % 4) between.push(sideName(SIDE_ORDER[k]!));
  const round = between.length === 0 ? 'the corner' : between.join(' and ');
  // fu 1134 (b) (swept ramps spec S7): a two-side run's stops are worded as a one-side run's.
  return `, from ${at(start)} round ${round} to ${at(end)} ${stoppedWord(p.runout)}`;
}

/**
 * A swept profile as a bench line (profile runs b1, Q7): THE one home (invariant 19). A loop reads `<name> all round
 * <face><top><fillet>` (the four-edge collapse's own face words); an asymmetric one (`profileAsymmetric`) facing the EDGE
 * names its top before the fillet, as chunk 1 does — `, top on the edge`, since the outline's edge is no single named face;
 * facing the face (the stored default) it says nothing more, the face being named already (Q7 amended, implementation b1). An End to end run reads chunk 1's line (its facing
 * words included), plus `, round the corner(s)` when it takes corner arcs. A faulted one ends with its first fault (the
 * stored profile's, `viewProfileFaults`). `p` is the geometry view's copy (`view.profiles`).
 */
export function sweptLine(view: Pick<Board, Dimension | 'curves'>, p: ProfileCut, units: Units): string {
  const run = sweptRun(view, p);
  const face = faceName('thickness', p.face);
  const top = profileAsymmetric(p) && p.facing === 'edge' ? ', top on the edge' : '';
  // A run with ends on two sides (profile runs b2) has no chunk-1 line: Q21's head `<name> on <face><top><fillet>`, then its stops.
  const base = 'around' in p.run
    ? `${profileName(p, units)} ${run} on ${face}${top}${filletWords(p, units)}`
    : 'loop' in p.run
    ? `${profileName(p, units)} all round ${face}${top}${filletWords(p, units)}`
    : !oneSide(p.run) ? `${profileName(p, units)} on ${face}${top}${filletWords(p, units)}${stopWords(view, p, units)}`
      : `${profileLine(profileToFields(p), units)}${run ? `, ${run}` : ''}${stopWords(view, p, units)}`;
  return withCheck(base, viewProfileFaults(p).map(profileFaultText));
}

/** Every curve's line as `{ ids, text }` (spec §4.2, ruling Q6): THE ONE home of the collapse; `ids` names every curve the
 *  line covers (four for a collapsed set of corners), so a part diagram can list the lines of the curves it draws. Four
 *  corner curves on one face with one radius and no fault collapse to one line, printed where the first of them stands. */
export function curveLineEntries(board: Board, units: Units): { ids: string[]; text: string; round?: number }[] {
  board = geometryBoard(board);
  // A corner with a `start` (fu 417: one at a shoulder) is never one of four: only corners with none collapse.
  const corners = board.curves.map((c) => ({ c, f: cornerFields(c) })).filter((x) => x.f && !x.f.start && !profileFields(x.c) && !curveFaulted(board, x.c));
  const groups = new Map<string, CurveCut[]>();
  for (const { c, f } of corners) {
    const key = `${f!.through}|${f!.radius}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(c);
  }
  const collapsed = new Map<CurveCut, { ids: string[]; text: string; round?: number }>();
  const skip = new Set<CurveCut>();
  for (const [, cs] of groups) {
    // One curve per distinct corner, the first of each in stored order; a duplicate corner keeps its own line.
    const firstAt = new Map<string, CurveCut>();
    for (const c of cs) { const k = `${c.uFrom}${c.vFrom}`; if (!firstAt.has(k)) firstAt.set(k, c); }
    if (firstAt.size !== 4) continue;
    const four = [...firstAt.values()].sort((a, b) => board.curves.indexOf(a) - board.curves.indexOf(b));
    const f = cornerFields(four[0]!)!;
    const through = f.through === 'thickness' ? '' : `, cut through the ${f.through}`;
    collapsed.set(four[0]!, { ids: four.map((c) => c.id), text: `Round all four corners to a ${formatLength(f.radius, units)} radius${through}` });
    for (const c of four.slice(1)) skip.add(c);
  }
  // Four equal profiles round one face's four edges (thickness faces only can hold four): one line, printed where the
  // first stands. A faulted profile, or one differing in kind, size, depth or fillet, or whose top is another face, keeps its
  // own; so does a stopped one (P15).
  const profs = board.curves.map((c) => ({ c, p: profileFields(c) }))
    .filter((x): x is { c: CurveCut; p: ProfileFields } => !!x.p && !spanOf(x.c) && !curveFaulted(board, x.c));
  const done = new Set<CurveCut>();
  // Round stock (fu 477, R3): the four that make the part round are ONE line, claimed before a face's four edges.
  const round = roundOf(board);
  if (round) {
    collapsed.set(round.curves[0]!, { ids: round.curves.map((c) => c.id), text: `Turn it round, ${formatLength(round.diameter, units)} diameter, end to end`, round: round.diameter });
    for (const c of round.curves) { done.add(c); if (c !== round.curves[0]) skip.add(c); }
  }
  for (const D of ['length', 'width', 'thickness'] as const) {
    for (const S of ['min', 'max'] as const) {
      const here = profs.filter(({ c, p }) => {
        if (done.has(c)) return false;
        const [u, v] = uvDims(p.through);
        if (!((u === D && p.uFrom === S) || (v === D && p.vFrom === S))) return false;
        return !profileAsymmetric(p) || topFace(p) === faceName(D, S);
      });
      const byKind = new Map<string, typeof here>();
      for (const x of here) {
        const key = `${x.p.kind}|${x.p.size}|${x.p.depth ?? ''}|${x.p.fillet ?? ''}`;
        (byKind.get(key) ?? byKind.set(key, []).get(key)!).push(x);
      }
      for (const [, xs] of byKind) {
        const firstAt = new Map<string, { c: CurveCut; p: ProfileFields }>();
        for (const x of xs) { const k = `${x.p.through}${x.p.uFrom}${x.p.vFrom}`; if (!firstAt.has(k)) firstAt.set(k, x); }
        if (firstAt.size !== 4) continue;
        const four = [...firstAt.values()].sort((a, b) => board.curves.indexOf(a.c) - board.curves.indexOf(b.c));
        const p = four[0]!.p;
        collapsed.set(four[0]!.c, { ids: four.map((x) => x.c.id), text: `${profileName(p, units)} on all four edges of ${faceName(D, S)}${filletWords(p, units)}` });
        for (const x of four) { done.add(x.c); if (x !== four[0]) skip.add(x.c); }
      }
    }
  }
  // fu 366 (compound curves spec C6): a curve and its exact trace on the next face (`tracedTwin`), both unfaulted, are ONE line,
  // printed where the first stands; the part's first such line carries the shop order. A faulted curve keeps its own line.
  let compound = false;
  for (const c of board.curves) {
    if (skip.has(c) || collapsed.has(c) || squareSpan(c) || spanOf(c) || profileFields(c) || curveFaulted(board, c)) continue;
    const twin = tracedTwin(board, c);
    if (!twin || skip.has(twin) || collapsed.has(twin) || curveFaulted(board, twin)) continue;
    // The twin's OWN side: on a mirrored leg it is the other diagonal's (`tracedTwin`).
    const t = (archFields(twin) ?? freeFields(twin))!;
    const order = compound ? '' : ' (a compound curve: saw one face, tape the offcuts back on, saw the other)';
    compound = true;
    collapsed.set(c, { ids: [c.id, twin.id], text: `${curveLine(board, c, units)}; traced on ${edgeName({ dim: c.through, side: t.side })} too${order}` });
    skip.add(twin);
  }
  // Q7: curves, then straight profiles (the view's curves, in that order), then swept profiles, each in stored order.
  return [
    // A round tenon's view curves (`squareSpan`) are its drawing, not curve cuts: no line (its own `tenonLine` is the bench
    // line), so no cut-list line, curve key on the Plans sheet or diagram note either (round tenons spec §8; rulings T4b, T5a;
    // the tenon keys itself as a tenon, `featureKeys.ts` `jointFeatures`, joint callouts spec §3). Judged
    // here, not by removing them from `board`: every other line is read off the whole view, as before.
    ...board.curves.flatMap((c) => (skip.has(c) || squareSpan(c) ? [] : [collapsed.get(c) ?? { ids: [c.id], text: curveLine(board, c, units) }])),
    ...(board.profiles ?? []).map((p) => ({ ids: [p.id], text: sweptLine(board, p, units) })),
  ];
}

/** Every curve's line, stored order (spec §4.2). */
export function curveLines(board: Board, units: Units): string[] {
  return curveLineEntries(board, units).map((e) => e.text);
}
