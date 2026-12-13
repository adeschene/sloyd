import type { Board, FlatDocument, ProfileCut } from './types';
import type { Units } from '../units/length';
import type { Violation } from './designCheck';
import { curveFaults } from './curves';
import { faceName } from './angleText';
import { formatLength } from '../units/length';
import { PROFILE_KIND_WORD, oneSide, profileAsCurve, profileFaults } from './profiles';
import { worldProfiles } from './profileWorld';
import { boardExtents } from './geometry';
import { isSwept } from './profilePath';
import { localToDir } from './taperWorld';
import { NONE_CARRIED, twoSideRun, type CarriedFeatures } from './featureCarry';
import { profileFaultText } from './curveText';

/** The kinds a design profile can fault with: `profileFaults`' and a straight run's prism faults (`curveFaults`). */
type Kind = 'overlap' | 'runs-off' | 'stop-off' | 'too-tight' | 'chamfer-full' | 'cuts-through';

/** Each fault in the design's words (AI-profiles spec R6.1); the edge is named before it. */
const PHRASE: Record<Kind, string> = {
  overlap: 'runs into another profile',
  'runs-off': 'is bigger than the edge',
  'stop-off': 'stops off its edge',
  'too-tight': 'is too big for a curve on its path',
  // Stopped chamfers C4 (fu 275): the whole length of a straight edge is an "angles" chamfer.
  'chamfer-full': 'runs the whole length of a straight edge; a chamfer like that belongs in "angles", or stop it short of an end',
  'cuts-through': 'cuts right through the part',
};

/**
 * A profile's fault kinds as the design path judges them (AI-profiles spec R6.1; the controller's ruling 2): the stored
 * part's `profileFaults` kinds, plus `curveFaults` kinds (`runs-off`, `cuts-through`) of its chunk-1 curve when the run is
 * STRAIGHT (one side, not swept) — the Profiles panel's oversized-bit refusal. ONE helper: the design check and the Refine
 * done view (`carryText.faultKeys`) both read it. Each kind once, `profileFaults`' order first.
 */
export function profileFaultKinds(b: Board, p: ProfileCut): string[] {
  const kinds = new Set<string>(profileFaults(b, p).map((f) => f.kind));
  if (oneSide(p.run) && !isSwept(b, p)) for (const f of curveFaults(b, profileAsCurve(p))) kinds.add(f.kind);
  return [...kinds];
}

/**
 * The STRICT profile faults of a converted design (AI-profiles spec R6.1): one `'profile-fault'` per (part, edge, profile
 * kind, fault kind), the edge in world words (`message`: the broad face and the side, as the design writes `edge`) and in
 * the bench's words (`shown`). A faulted profile is stored, never rejected (inv 53: KEPT and noted). A part whose profiles
 * are CARRIED is skipped (R6.3; AI-curves spec B1, B10), so the model sees none: one in `carried.profiles` (Refine's
 * ORIGINAL had curves or a run on two sides; an attempt's set from `carriedInResult`, the original's from `carriedFeatures`) or with a run on two sides now. A part the model has just
 * curved keeps its authored profiles judged and fed back (`profileFaults` reads its curves). Not part of
 * checkDesign: evaluateDesign adds it (Task 5). A stopped run's span reaches `message` in decimal inches (model-facing); `shown` prints the size in `display`'s units.
 */
export function profileDesignFaults(flat: FlatDocument, display: Units, carried: CarriedFeatures = NONE_CARRIED): Violation[] {
  const out: Violation[] = [];
  for (const b of flat.boards) {
    if (b.profiles.length === 0 || carried.profiles.has(b.name) || twoSideRun(b)) continue;
    const seen = new Set<string>();
    for (const p of b.profiles) {
      const broad = localToDir(b, 'thickness', p.face);
      const side = oneSide(p.run) ? p.run.start.side : null;
      const edge = side ? `${broad}/${localToDir(b, side.across, side.from)}` : `${broad} all round`;
      const bench = side
        ? `the edge between ${faceName('thickness', p.face)} and ${faceName(side.across, side.from)}`
        : `all round ${faceName('thickness', p.face)}`;
      // The kind in the bench's words (Roman ogee keeps its capital R, Ruling 12) and the size in the display's units.
      const f = (n: number) => formatLength(n, display);
      const word = PROFILE_KIND_WORD[p.kind];
      const name = p.kind === 'bead' ? `${word} ${f(p.size)} with a ${f(p.fillet ?? 0)} quirk`
        : p.kind === 'thumbnail' || (p.kind === 'chamfer' && p.depth !== undefined) ? `${word} ${f(p.size)} × ${f(p.depth ?? 0)}` : `${word} ${f(p.size)}`;
      // A stopped run's span rides in the model-facing message (the holes precedent: with the edge, the profile's identity),
      // so two faulted runs on one edge read, key and dedupe apart. A full-length run and a loop add nothing.
      const w = worldProfiles({ ...b, profiles: [p] })![0]!;
      const extents = boardExtents(b);
      const along = side ? [0, 1, 2].find((k) => 'xyz'[k] !== w.edge[0]![1] && 'xyz'[k] !== w.edge[1]![1])! : -1;
      const span = side && !(w.start === 0 && w.end === extents[along]!) ? ` from ${+w.start.toFixed(3)}in to ${+w.end.toFixed(3)}in` : '';
      const shownSpan = span ? ` from ${f(w.start)} to ${f(w.end)}` : '';
      const on = side ? 'on ' : '';
      for (const kind of profileFaultKinds(b, p) as Kind[]) {
        const message = `${b.name}'s ${p.kind} on ${edge}${span} ${PHRASE[kind]}.`;
        if (seen.has(message)) continue;
        seen.add(message);
        out.push({
          kind: 'profile-fault', parts: [b.name], message,
          // The model's phrase names its `"angles"` array; the person reads the bench note's words (copy review fu 897, D).
          shown: `${b.name}'s ${name} ${on}${bench}${shownSpan} ${kind === 'chamfer-full' ? profileFaultText({ kind }) : PHRASE[kind]}.`,
        });
      }
    }
  }
  return out;
}
