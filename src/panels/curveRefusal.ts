import {
  bowFields, archFields, cornerFields, curveFaults, holeFaults, uvDims, deriveCurveKind, CURVE_EPS, profileFields,
} from '../document/document';
import { handholdFields } from '../document/curves';
import type { Board, CurveCut, Dimension } from '../document/document';
import { freeFields, runsOffEdges } from '../document/curves';
import { bandFaults, bandFaultText, bandOn, sideIndex } from '../document/banding';
import type { BandType } from '../document/types';
import { profileAsCurve, profileFaults } from '../document/profiles';
import { isSwept } from '../document/profilePath';
import { geometryBoard } from '../document/document';
import { curveFaultText } from '../document/curveText';
import type { ProfileFault } from '../document/profiles';
import type { ProfileCut } from '../document/document';
import { profileFaultText } from '../document/curveText';
import { mortisesOf, addedMortiseFaults } from '../document/mortises';
import { mortiseIntoCurveText } from '../document/rectTenonText';
import { curveWord, distinctFaults, edgeName, faultKey } from '../document/holeText';

export type Draft = Omit<CurveCut, 'id'>;
export type Control = 'Rise' | 'Span' | 'Radius' | 'Start' | 'Size' | 'Reach' | 'Depth' | 'Fillet' | 'Quirk' | 'Offsets' | 'Slot length' | 'Slot width' | 'Opening length' | 'Opening width' | 'Corner radius' | 'Centre' | 'Inset' | 'Floor radius';
/** The remedy a refusal names: a free curve's offsets have no one direction to move (fu 364: raising a depth can be the cure). */
const remedy = (c: Control) => (c === 'Offsets' ? 'change the offsets' : c === 'Centre' || c === 'Inset' ? 'move it in' : `reduce the ${c}`);

/** The dimension a cut-through crosses, for the refusal's words: an Arch's or Bow's depth dimension (the in-face one
 *  that is not `along`); otherwise the smaller of u and v. */
export function cutDim(board: Board, next: Draft): Dimension {
  const along = archFields(next)?.along ?? bowFields(next, board)?.along;
  const [u, v] = uvDims(next.through);
  if (along) return along === u ? v : u;
  return board[u] <= board[v] ? u : v;
}

/** The first hole fault `after` adds that the stored part lacks and that is a hole into a curve's waste, in words; or
 *  null. faultKey names the curve, so a hole already past an EDGE is still refused (finding 2). */
export function holeRefusal(board: Board, after: Board): string | null {
  for (const row of board.holes) {
    const was = new Set(distinctFaults(holeFaults(board, row)).map(faultKey));
    const hit = distinctFaults(holeFaults(after, row)).find((f) => !was.has(faultKey(f)) && f.curve);
    if (hit) return `Puts hole ${hit.index + 1} into ${curveWord(hit.curve!)} — move it first.`;
  }
  return null;
}

/** The curve or profile an edit changed or added (by id, whole value), as `curveWord` words it; a profile by its own name. A combined curve + profile edit names the curve. */
function editedCurveWord(board: Board, after: Board): string {
  const same = (a: object, b: object | undefined) => b !== undefined && JSON.stringify(a) === JSON.stringify(b);
  const c = after.curves.find((x) => !same(x, board.curves.find((y) => y.id === x.id)));
  const p = after.profiles.find((x) => !same(x, board.profiles.find((y) => y.id === x.id)));
  return curveWord(c ? { kind: deriveCurveKind(c, after), ...(profileFields(c) ? { profile: profileFields(c)!.kind } : {}) } : p ? { kind: null, profile: p.kind } : { kind: null });
}

/** The first mortise fault `after` ADDS that `board` lacks, in words (fu 735; the twin of `holeRefusal`, inv 67's edit rule:
 *  kind-level, so a fault the stored part already has is KEPT and the edit is not refused); or null. */
export function mortiseRefusal(board: Board, after: Board, bandTypes?: readonly BandType[]): string | null {
  for (const [i, m] of mortisesOf(board).entries()) {
    if (addedMortiseFaults(board, after, m.id, bandTypes).length > 0) return mortiseIntoCurveText(i + 1, editedCurveWord(board, after));
  }
  return null;
}

export const HALF_CIRCLE = 'An arc is at most a half circle — reduce the Rise first.';

/** True when an arc of `next` is one the loader drops (`validateCurveCuts`): a rise over half its chord, a radius under
 *  half its chord, or no chord. EXACT, the loader's own tests — a tolerance here would store an arc the next load drops
 *  (silent loss). Judged on EVERY candidate, typed or selected: a Bow re-seated onto a narrow dimension is refit to a
 *  short span at its old rise. */
export function pastHalfCircle(next: Draft): boolean {
  let at = next.start;
  for (const s of next.segments) {
    if (s.type === 'arc') {
      const chord = Math.hypot(s.to[0] - at[0], s.to[1] - at[1]);
      if (chord <= CURVE_EPS) return true;
      if (s.rise !== undefined ? s.rise > chord / 2 : s.radius! < chord / 2) return true;
    }
    at = s.to;
  }
  return false;
}

/** The refusal for an edit that ADDS a curve fault, or a hole fault, the stored state lacks (spec §8), or null. `control`
 *  names the field the user changed, for "reduce the … first"; a select change passes null. `curve` is the stored curve,
 *  or null when there is none to compare with (a swept profile made straight, profile runs b1: every fault of `next` is
 *  then added); `after` is then required. */
export function refusalFor(board: Board, curve: CurveCut | null, next: Draft, control: Control | null, after?: Board): string | null {
  if (pastHalfCircle(next)) return HALF_CIRCLE;
  const had = new Set(curve ? curveFaults(board, curve).map((f) => f.kind) : []);
  // Runs-off is compared EDGE by edge (code review R14, the user's ruling): an edit onto an edge the stored curve does not
  // pass is refused, naming it; staying on the stored curve's edges is allowed. `curveFaults` names only the first edge.
  const edgeKey = (e: { dim: string; side: string }) => `${e.dim}|${e.side}`;
  const hadEdges = new Set(curve ? runsOffEdges(board, curve).map(edgeKey) : []);
  const newEdge = runsOffEdges(board, next).find((e) => !hadEdges.has(edgeKey(e)));
  // In the decider's order (runs-off before cuts-through), so the sentence chosen is as before.
  const added = curveFaults(board, next)
    .map((f) => (f.kind === 'runs-off' ? (newEdge ? { kind: 'runs-off' as const, edge: newEdge } : undefined) : had.has(f.kind) ? undefined : f))
    .find((f) => f !== undefined);
  if (added?.kind === 'cuts-through') return `Removes more than the ${cutDim(board, next)} — ${remedy(control ?? (freeFields(next) ? 'Offsets' : 'Rise'))} first.`;
  // fu 364 (free curves spec F4): a free curve whose batten would cross itself.
  if (added?.kind === 'crosses-itself') return 'The curve would cross itself — change the offsets first.';
  // fu 365 (recesses spec R5): a recess reaching the far face.
  if (added?.kind === 'too-deep') return `Goes through the ${next.through} — reduce the Depth first.`;
  // fu 1158 (a) (pocket floors spec F2): a round floor deeper than the recess, or tighter than its corners (or ends).
  if (added?.kind === 'floor-too-big') return `The round floor would be deeper than the recess or tighter than its ${handholdFields(next) ? 'ends' : 'corners'} — reduce the Floor radius first.`;
  if (added) {
    // A select change (no control) names the field that sizes this kind: a Bow has no Span (its Rise), a corner its
    // Radius (finding 3).
    const prof = profileFields(next) ?? (curve && profileFields(curve));
    const sizer: Control = control ?? (prof ? (prof.kind === 'ogee' ? 'Size' : prof.kind === 'thumbnail' || prof.kind === 'chamfer' ? 'Reach' : 'Radius')
      : bowFields(next, board) || (curve && bowFields(curve, board)) ? 'Rise' : cornerFields(next) || (curve && cornerFields(curve)) ? 'Radius'
        : freeFields(next) || (curve && freeFields(curve)) ? 'Offsets' : 'Span');
    return sizer === 'Radius'
      ? `A radius can't run past ${edgeName(added.edge!)} — reduce it first.`
      : `Runs past ${edgeName(added.edge!)} — ${remedy(sizer)} first.`;
  }
  const post: Board = after ?? { ...board, curves: board.curves.map((c) => (c.id === curve!.id ? { ...next, id: curve!.id } : c)) };
  return holeRefusal(board, post);
}

/** fu 366 (compound curves spec C4): a curve's trace on the next face judged as an Add is — the curve's own faults (no stored
 *  curve), a hole it would put into the waste, then a profile, band or mortise fault it would ADD; null when it may be added
 *  (the store's own joint refusal, `addCurves`, still follows). */
export function traceRefusal(board: Board, trace: Draft, bandTypes: readonly BandType[]): string | null {
  const after: Board = { ...board, curves: [...board.curves, { ...trace, id: '__trace' }] };
  return refusalFor(board, null, trace, null, after) ?? profileRefusal(board, after)
    ?? bandCurveRefusal(board, after, bandTypes) ?? mortiseRefusal(board, after, bandTypes);
}

/** Stopped chamfers spec C4: an End to end chamfer on a straight side is an Angles chamfer. */
const CHAMFER_FULL_REFUSAL = 'A chamfer the whole length of a straight edge is an Angles chamfer — stop it short of an end, or add it under Angles.';
/** The refusal for a profile fault an edit would ADD (P12; b1's Q6): THE one home, read by the Profiles row and by Curves
 *  (an edit of the curve under a profile, Review Focus 2). */
export const PROFILE_REFUSAL: Record<ProfileFault['kind'], string> = {
  // fu 1150 (b) (opening profiles spec O6): never an Add's own (the Add menu offers only openings), but kept whole.
  'no-opening': 'Runs round an opening that is not open on this face — pick a handhold, cut-out or pocket open on this face first.',
  // fu 1154 (a) (square corners spec S7): never an Add's own (the Add menu withholds a square opening), but kept whole.
  'square-opening': 'Runs round an opening with square corners, which a bearing cannot follow — give it rounded corners first.',
  // fu 1156 (a) (pocket-mouth spec M2).
  'past-floor': 'Reaches the floor, leaving no wall below it — make it shallower first.',
  // fu 1156 (d) (opening runs meet spec R3).
  'meets-opening': 'Runs into another opening — reduce the size first.',
  // fu 1166 (a), (b).
  'meets-profile': 'Runs into another profile — reduce the size first.',
  'stop-off': 'A stop runs off the part — move it first.',
  overlap: 'Overlaps another profile on this edge — move it first.',
  'runs-off': 'Runs off the part — reduce the size first.',
  'too-tight': 'Too tight for the curve — reduce the size first.',
  'chamfer-full': CHAMFER_FULL_REFUSAL,
  // fu 893 (ramp stops spec D3, D8)
  'ramp-swept': 'A ramp stop needs a straight edge — use Routed stops where a stop falls on a curve.',
  // fu 1134 (a) (lamb's tongue spec T6, T8)
  'tongue-swept': "A lamb's tongue needs a straight edge — use Routed stops where a stop falls on a curve.",
  // fu 364 (free curves spec F5)
  'free-curve': "A profile can't follow a free curve yet — keep it off that edge.",
};

/** Each stored profile's fault kinds as JUDGED (`profileFaults`, swept where swept-shaped — never the view's straight
 *  faults, or a profile that runs straight would lose its too-tight), by id: what `profileRefusal` compares against.
 *  Computed once by a caller trying several edits of one part (Curves' presets; final review M1). */
export type ProfileFaultsBefore = ReadonlyMap<string, ReadonlySet<string>>;
/** A profile fault's identity, THE one home: an overlap is WHICH profile it overlaps, every other fault its kind (code review
 *  R14, the user's ruling 2026-11-24: an edit that moves an overlap onto another profile adds a fault). */
export const profileFaultKey = (f: ProfileFault) => ('other' in f ? `${f.kind}|${f.other}` : f.kind);
export function profileFaultsBefore(board: Board): ProfileFaultsBefore {
  return new Map(board.profiles.map((p) => [p.id, new Set(profileFaults(board, p).map(profileFaultKey))]));
}

/** The first profile fault `after` ADDS (by `profileFaultKey`, per profile, matched by id) that `board` lacks, as its refusal; or null.
 *  Both are STORED parts (curves included): Curves' edits change the curves under the profiles, so every profile is judged
 *  before and after (Review Focus 2) — a fault a resize already caused is kept, never a reason to refuse an unrelated edit. */
export function profileRefusal(board: Board, after: Board, before: ProfileFaultsBefore = profileFaultsBefore(board)): string | null {
  for (const p of board.profiles) {
    const q = after.profiles.find((x) => x.id === p.id);
    if (!q) continue;
    const had = before.get(p.id)!;
    const added = profileFaults(after, q).find((f) => !had.has(profileFaultKey(f)));
    if (added) return curveEditRefusal(added, q);
  }
  return null;
}

/**
 * THE fit decider for a profile ADDED to a part (fu 894 S5): the Profiles Add menu's preset test (a preset whose default would
 * fault is withheld) and Stop it's (judged on the part with the Angles row already gone). In order, the first refusal:
 * the chunk-1 `curve`'s faults when the profile is not swept (its cross-section faults are a stopped run's too; default: the
 * profile's own, `profileAsCurve`); the new profile's own faults; a fault it ADDS to a stored profile (`profileRefusal`,
 * inv 53; R14); a hole it would put into the waste; a mortise it would break. Null: it fits.
 */
export function profileAddRefusal(stored: Board, preset: ProfileCut, bandTypes?: readonly BandType[], curve?: Omit<CurveCut, 'id'>): string | null {
  const board = geometryBoard(stored);
  if (!isSwept(stored, preset)) {
    const hit = curveFaults(board, curve ?? profileAsCurve(preset))[0];
    if (hit) return `${curveFaultText(hit).replace(/^./, (c) => c.toUpperCase())} — reduce the size first.`;
  }
  const after: Board = { ...stored, profiles: [...stored.profiles, preset] };
  const own = profileFaults(after, preset)[0];
  if (own) return PROFILE_REFUSAL[own.kind];
  return profileRefusal(stored, after) ?? holeRefusal(board, after) ?? mortiseRefusal(stored, after, bandTypes);
}

/**
 * A profile fault a CURVE edit would add, in the Curves row's words (Task 9 fix round 1, the user's ruling): the profile
 * named by `curveWord` (THE home of "the roundover", "the cove", …), and the remedy aimed at it — in the Curves row "the
 * size" would read as the curve's. Built from `profileFaultText` where its words fit. A curve edit CAN add stop-off: it
 * moves a corner arc under a station (a station off its stretch, or a two-side run's stations crossed on the arc its sides
 * share — the b2 final review's I1), so it names the profile too: `A stop on the roundover runs off the part — move it first.`
 */
export function curveEditRefusal(f: ProfileFault, p: ProfileCut): string {
  const w = curveWord({ kind: null, profile: p.kind });
  const said = (t: string) => `${w[0]!.toUpperCase()}${w.slice(1)}${t.replace(/^it/, '')}`;
  switch (f.kind) {
    case 'too-tight': return `Too tight for ${w} — reduce ${w} first.`;
    case 'runs-off': return `${said(profileFaultText(f))} — reduce ${w} first.`;
    case 'overlap': return `${said(profileFaultText(f))} — move ${w} first.`;
    case 'stop-off': return `A stop on ${w} runs off the part — move it first.`;
    // fu 1150 (b) (O6): deleting the opening, recessing it or turning it into another form under a profile round it.
    case 'no-opening': return `${w[0]!.toUpperCase()}${w.slice(1)} runs round this opening — remove ${w} first.`;
    // fu 1154 (a) (square corners spec S7): squaring the corners of an opening a profile runs round.
    case 'square-opening': return `${w[0]!.toUpperCase()}${w.slice(1)} runs round this opening, and a bearing cannot follow square corners — remove ${w} first.`;
    // fu 1156 (a) (M2): a shallower recess or pocket under a profile round its mouth.
    case 'past-floor': return `${w[0]!.toUpperCase()}${w.slice(1)} would reach the floor — reduce ${w} first.`;
    // fu 1156 (d) (R3): an opening moved, grown or added into the band, or the opening under the run moved toward another.
    case 'meets-opening': return `${w[0]!.toUpperCase()}${w.slice(1)} would run into another opening — reduce ${w} first.`;
    // fu 1166 (a), (b).
    case 'meets-profile': return `${w[0]!.toUpperCase()}${w.slice(1)} would run into another profile — reduce ${w} first.`;
    // A curve edit that straightens the side under a following End to end chamfer (C4; copy review fu 897, I-1): the remedy
    // aimed at the chamfer, as the other cases aim theirs — never the row's "add it under Angles".
    case 'chamfer-full': return `${w[0]!.toUpperCase()}${w.slice(1)} would run the whole length of a straight edge — stop it short of an end first.`;
    // fu 893: a curve edit that shapes the side under a ramp-stopped chamfer.
    case 'ramp-swept': return `${w[0]!.toUpperCase()}${w.slice(1)} has a ramp stop on a curve, which needs a straight edge — set its Stops to Routed first.`;
    // fu 1134 (a): a lamb's tongue the same.
    case 'tongue-swept': return `${w[0]!.toUpperCase()}${w.slice(1)} has a lamb's tongue stop on a curve, which needs a straight edge — set its Stops to Routed first.`;
    // fu 364 (F5): a free curve put under a profile that would follow it.
    case 'free-curve': return `${w[0]!.toUpperCase()}${w.slice(1)} can't follow a free curve yet — move it off that edge first.`;
  }
}

/** A greyed select option's reason: the refusal's own words up to its dash (presets minors 2; fu 388), so
 *  `Puts hole 1 into the cove — move it first.` reads `Cove — puts hole 1 into the cove`. */
export function optionReason(refused: string): string {
  return refused.split(' — ')[0]!.replace(/^./, (c) => c.toLowerCase()).replace(/\.$/, '');
}

/** A curve edit that ADDS a band fault (edge banding spec §3.4), named by its side; the first added, or null. */
export function bandCurveRefusal(before: Board, after: Board, types: readonly BandType[]): string | null {
  if (after.bands.length === 0) return null;
  const had = new Set(bandFaults(before, types).map((f) => `${sideIndex(f.side)}:${f.kind}`));
  const added = bandFaults(after, types).find((f) => !had.has(`${sideIndex(f.side)}:${f.kind}`));
  if (!added) return null;
  const side = edgeName({ dim: added.side.across, side: added.side.from }).replace(/^the /, '');
  if (added.kind === 'no-side') return `The band on the ${side} would have no edge left — remove the band first.`;
  // Worded by the band's kind (final review 3): solid `Edging on …`, tape `Tape on …`.
  const id = bandOn(after.bands, added.side)?.type;
  const tape = types.find((t) => t.id === id)?.kind === 'tape';
  const words = added.kind === 'tape-narrow' ? `is ${bandFaultText(added.kind)}` : bandFaultText(added.kind);
  return `${tape ? 'Tape' : 'Edging'} on the ${side} ${words} — remove the band first.`;
}
