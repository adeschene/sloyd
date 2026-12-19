import { formatLength, type Units } from '../units/length';
import type { ClearKind } from './jointClear';

/**
 * The corner planner's SHARED copy (dovetails spec §3.1; plan Global Constraints, verbatim): the sentences box joints and
 * dovetails word identically, moved here unchanged from `boxJointText.ts` (which re-exports them under their old names).
 * A joint kind's own wording (the plain-stock, cut, hole, mirrored, three-way and link sentences) stays in its own text
 * module and reaches `cornerPlan.ts` through the kind's `CornerCopy`. Lengths go through `units/length.ts` with the
 * document's own units (inv 52), so this module takes `units` and `cornerPlan.ts` stays numbers-only.
 */

/** A feature's words (joints on featured parts, plan Global Constraints; copy drafts, copy review owed): the clear-of-the-joint
 *  kinds (`jointClear.ts` `ClearKind`), which re-exports it. Here, in the copy leaf, so `boxJointText.ts` and
 *  `dovetailText.ts` read it without an import cycle through the predicate (the kinds' copy tables are built at load). */
export const CLEAR_WORDS: Record<ClearKind, string> = {
  'angle cut': 'an angle cut', curve: 'a curve', 'edge profile': 'an edge profile', 'edge banding': 'edge banding',
};
/** What a kept-overlap note names (fu 506): the clear-of-the-joint kinds, plus a hole row, a rectangular cut and a mortise
 *  (apron tenons spec §6), which the store refuses in a zone by their own deciders (`holesZoneRefusal`, `cutZoneRefusal`)
 *  and a later resize can still carry there. */
export type OverlapKind = ClearKind | 'hole' | 'cut' | 'mortise';
/** The note words (the user's ruling 2026-11-02 for `A hole` / `A cut`; `A mortise` new copy, to the copy review). */
const OVERLAP_WORDS: Record<OverlapKind, string> = { ...CLEAR_WORDS, hole: 'a hole', cut: 'a cut', mortise: 'a mortise' };
/** The same words opening a sentence (the kept-overlap notes): `An angle cut`, `A curve`, `An edge profile`, `Edge banding`,
 *  `A hole`, `A cut`, `A mortise`. */
const clearWordCapital = (f: OverlapKind) => OVERLAP_WORDS[f].charAt(0).toUpperCase() + OVERLAP_WORDS[f].slice(1);
/** A kept-overlap note's subject and verb for `n` features of one kind at one end (copy review 2026-11-30, fu 659 (a): one
 *  count line, never `n` identical lines): `A curve reaches`, `Two curves reach`, `Edge banding on two edges reaches`,
 *  `Two hole rows reach` (a hole note names a ROW). Counts to ten in words, then digits. */
const OVERLAP_PLURALS: Record<OverlapKind, string> = {
  'angle cut': 'angle cuts', curve: 'curves', 'edge profile': 'edge profiles', 'edge banding': 'edges', hole: 'hole rows', cut: 'cuts',
  mortise: 'mortises',
};
const COUNT_WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export function overlapSubject(f: OverlapKind, n: number): string {
  if (n <= 1) return `${clearWordCapital(f)} reaches`;
  const count = COUNT_WORDS[n] ?? String(n);
  if (f === 'edge banding') return `Edge banding on ${count} ${OVERLAP_PLURALS[f]} reaches`;
  return `${count.charAt(0).toUpperCase()}${count.slice(1)} ${OVERLAP_PLURALS[f]} reach`;
}

/** No selected pair is a corner. */
export const NO_CORNER = "These parts don't meet at a corner.";
/** A success note line: a selected part in no corner. */
export const cornerIgnored = (part: string) => `${part} isn't at a corner with another selected part.`;
/** A candidate corner whose two parts span different intervals along the joint line. */
export const cornerHeights = (a: string, b: string) => `${a} and ${b} must be the same height along the joint.`;
/** One part end in two corners. */
export const cornerTwoCorners = (part: string) => `${part} meets two parts at one end.`;
/** A corner whose parts are in different containers. */
export const cornerContainers = (a: string, b: string) => `${a} and ${b} must be in the same assembly.`;
/** A jointed part's Shape mate that is not jointed at the matching end. */
export const cornerLinkedMate = (part: string, mate: string) => `${part} is linked to ${mate} — select ${mate}'s corner too, or Unlink first.`;
/** A success note line per part whose size along a run dimension changed (`delta` its signed change). */
export const cornerLengthLine = (part: string, delta: number, units: Units) =>
  `${part} is now ${formatLength(Math.abs(delta), units)} ${delta > 0 ? 'longer' : 'shorter'}.`;
/** A success note line per part whose size along the joint-line world axis changed (lipped fronts: the J move of step 4b).
 *  `upright`: the joint line is world Y, so the change is height (`taller`/`shorter`); else it is width (`wider`/`narrower`;
 *  copy review 2026-11-01). */
export const cornerHeightLine = (part: string, delta: number, units: Units, upright: boolean) =>
  `${part} is now ${formatLength(Math.abs(delta), units)} ${upright ? (delta > 0 ? 'taller' : 'shorter') : (delta > 0 ? 'wider' : 'narrower')}.`;
/** A candidate corner neither of whose J spans contains the other's (uneven corners spec §3.1; draft, copy reviewed, fu 653): for a
 *  kind that takes uneven corners (`JointKind.unevenCorners`), in place of `cornerHeights`. */
export const cornerStaggered = (a: string, b: string) =>
  `${a} and ${b} each run past the other along the joint; one of them has to cover the other's whole height.`;
/** A success note line per uneven corner (uneven corners spec §5.3, plan Global Constraints; draft, copy reviewed, fu 653): `hi`
 *  runs `below` past `lo` at the joint line's world min and `above` at its max (each exactly 0 when none). `vertical`: the
 *  joint line is world Y, so the sides are `below`/`above`; else `on one side` (the world-min margin first). */
export function cornerPlainLine(hi: string, lo: string, below: number, above: number, units: Units, vertical: boolean): string {
  const f = (v: number) => formatLength(v, units);
  const tail = 'that wood is left plain.';
  if (below > 0 && above > 0) {
    return vertical
      ? `${hi} runs ${f(below)} past ${lo} below the joint and ${f(above)} above it; ${tail}`
      : `${hi} runs ${f(below)} past ${lo} on one side of the joint and ${f(above)} on the other; ${tail}`;
  }
  const a = below > 0 ? below : above;
  if (!vertical) return `${hi} runs ${f(a)} past ${lo} on one side of the joint; ${tail}`;
  return `${hi} runs ${f(a)} past ${lo} ${below > 0 ? 'below' : 'above'} the joint; ${tail}`;
}

/** `A`, `A and B`, `A, B and C`: the misfit warnings' joiner (`dovetailMisfitWarning`, `boxJointMisfitWarning`; moved here from
 *  `dovetailText.ts` for fu 980, unchanged). The same output as `nameList` in `panels/RepairNotice.tsx` (a layer below may not
 *  import it; a panel-side test pins the two together). */
export const joinNames = (names: readonly string[]): string =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/**
 * Re-plan past a thinned part (fu 982 (a), spec 2026-12-08-sloyd-replan-past-thinned-design.md): the corner planners' words when a
 * part thinned on the MAX side of its corners is moved out onto its partners' ends (D2), and the four refusals (D4), each naming
 * the part. Shared by box joints and dovetails (`CornerCopy.moveOut`).
 */
export const MOVE_OUT_COPY = {
  /** D5: the success line, after the kind's jointed line(s). */
  moved: (part: string, delta: number, partners: readonly string[], units: Units) =>
    `Moved ${part} ${formatLength(delta, units)} out to meet the ends of ${joinNames(partners)}.`,
  /** D4.1: its corners restore different thicknesses of it (a corner re-cut alone between two thinnings). */
  disagree: (part: string) => `The ends at ${part}'s corners were cut for different thicknesses of ${part}: move ${part} to meet them first.`,
  /** D4.2: an unselected part's end runs past it too (or meets it at a corner): moving it would leave that corner wrong. */
  closure: (part: string, other: string) => `${other}'s end runs past ${part} too: select ${other} as well, so ${part} can move out to meet every end.`,
  /** D4.3 (fu 989): a feature of it that pairs with `other` (a recognised joint the move would break), or a hole reaching `other`
   *  (which may pair with something there no recogniser reads). Worded as D4.4. */
  feature: (part: string, delta: number, word: string, other: string, units: Units) =>
    `${part} would move ${formatLength(delta, units)} out to meet the ends, which would pull its ${word} away from ${other}: move it yourself first.`,
  /** D4.3 (fu 503, mixed corner joints): the OTHER corner kind on the moved part, which moves with it; `other` the part meeting
   *  that end (`feature`'s sentence names it), else this. */
  carried: (part: string, delta: number, word: string, units: Units) =>
    `${part} would move ${formatLength(delta, units)} out to meet the ends, and its ${word} would move with it: move it yourself first.`,
  /** D4.4: the move would break a contact (`into`: make an overlap; else lose a touch or an engagement). */
  contact: (part: string, delta: number, other: string, into: boolean, units: Units) =>
    `${part} would move ${formatLength(delta, units)} out to meet the ends, which would ${into ? 'push it into' : 'pull it away from'} ${other}: move it yourself first.`,
};

/** The orphan notes' cause, dovetails and box joints alike (fu 979; copy review fu 990): worded for either part, because the note
 *  shows on the part that was moved as well as on the one left behind. */
export const ORPHAN_CAUSE = 'the part it was cut to meet has been deleted, or one of the two has been moved.';
