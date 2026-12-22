import { ceilToTick, formatLength, type Units } from '../units/length';

/**
 * The stretchers' copy (stretchers spec §3, §4, §6; Global Constraints, verbatim): the ONE home of every new sentence.
 * Lengths through `units/length.ts` with the document's own units (inv 52). The sentences the feature reuses stay in their
 * own homes: `socketTooSteep` (legSockets.ts), the too-wide tenon sentence (`tenonFaultText`, tenonText.ts) and the
 * socket fault words (`socketFaultWords`, holeText.ts).
 */

/** H stretchers (fu 476, spec §4.2, §4.2b): two rails a middle rung cannot join. Draft words (copy review). */
export const STRETCHER_RAILS_NOT_PARALLEL =
  "These rungs aren't parallel — a middle stretcher runs straight across between two parallel rungs.";
export const stretcherRailsNoOverlap = (a: string, b: string) => `${a} and ${b} don't overlap enough for a rung between them.`;
/** Fit again on a middle rung moved along its rails past either rail's shoulders. */
export const stretcherPastShoulders = (rung: string, a: string, b: string) =>
  `${rung} has moved past the shoulders of ${a} or ${b} — move it back between them.`;
/** The two rails share one storage target (a link) and one shared socket cannot be where the rung needs it in both: they
 *  face the same way (it lands on the other's outer face), or the rung is off their middle (a turned twin mirrors it). */
export const stretcherRailsLinked = (a: string, b: string) =>
  `${a} and ${b} are linked, so they share their sockets, and one socket can't sit where this rung needs it in both — unlink them first.`;

/** A leg leaning TURNED with a non-zero twist (`leanTwist`): its faces are not square to a rung along the sides (spec
 *  Amended S1). Checked first. */
export const stretcherTurnedLeg = (leg: string) => `Set ${leg} square to the sides first (Lean).`;
/** The two legs' axis points at the height differ in both X and Z (or in neither), to 1e-6. */
export const STRETCHER_NOT_SQUARE =
  "These legs aren't square to each other at that height — a stretcher must run straight along the front, back or sides.";
/** The height is not strictly inside the leg's axis, or the rung's section would not lie on one of its long faces. */
export const stretcherOutOfReach = (leg: string) => `${leg} doesn't reach that height.`;
/** A diagonal rung whose socket would not lie on one of the leg's faces (diagonal stretchers spec D9, D11): it meets the leg at or
 *  near its corner. */
export const stretcherAtCorner = (leg: string) => `The stretcher would meet ${leg} on its corner, where a socket can't go. Try a thinner tenon, a thicker leg, or legs closer to square with each other.`;
/** Add stretcher's note on a diagonal: a leg nudged out of line by accident gives one too, and nothing else on screen says so. */
export const stretcherAngleNote = (deg: number) => (deg < 0.05 ? 'These legs are a hair out of line with each other, so the stretcher is not quite square.' : `The stretcher runs ${deg.toFixed(1)}° off square.`);
/** The two legs are not in one container. */
export const STRETCHER_CONTAINERS = 'Select two legs in the same assembly.';
/** A leg's placement chain crosses a mirrored instance (a later round can lower through the mirror). */
export const stretcherMirrored = (leg: string) => `A stretcher can't join a leg inside a mirrored copy yet: ${leg}.`;
/** A socket with a hole fault (`holeFaults`); `words` are `socketFaultWords`' (Bore leg sockets' `socketFaulted` shape). */
export const stretcherSocketFaulted = (leg: string, words: string) =>
  `${leg}'s socket would ${words} — choose a different height, or a smaller tenon.`;
/** The planned tenon would be seated in a row that already holds ANOTHER part's seated tenon in this leg (`rung` the
 *  holder's name): a second rung on the first (ruling TFa). */
export const stretcherTaken = (rung: string) => `These legs already have a stretcher at that height: ${rung}.`;
/** A height, rung size or tenon diameter that is not finite and more than zero (the loader would drop such a socket;
 *  final review M2). Checked first. */
export const STRETCHER_SIZE_POSITIVE = "A stretcher's height, rung size and tenon diameter must be more than zero.";
/** A bore along the rung's axis that the planned tenon would enter but not be seated in. */
export const stretcherDifferentSocket = (leg: string) => `${leg} already has a different socket there — remove it first.`;
/** One line per part that received the socket through its link (a Shape's other user, a definition's other placement). */
/** Add stretcher's overlap note (fu 1004 (e), fu 704's rule for Add apron: noted, never refused): the new rung's wood runs
 *  into `other`'s, as the design check decides it. Draft words (copy review fu 1013). */
export const stretcherOverlapNote = (rung: string, other: string) =>
  `${rung} runs into ${other} — move one of them, or undo and add the stretcher at a different height.`;
export const stretcherLinkNote = (part: string) => `${part} got this socket too, through its link.`;
/** The rung's readout (§4): `g` the larger end's widest shoulder-corner gap (§5.3), rounded UP to the display grid
 *  (`ceilToTick`; final review M1): it prints under "up to", a bound never understated. */
export const stretcherReadout = (a: string, b: string, h: number, g: number, units: Units) =>
  `Between ${a} and ${b}, ${formatLength(h, units)} up · shoulder gap up to ${formatLength(ceilToTick(g, units), units)}`;
/** A stretcher whose shoulders are cut to its legs and lie on them (fu 478, fitted shoulders spec F8). */
export const stretcherFittedReadout = (a: string, b: string, h: number, units: Units) =>
  `Between ${a} and ${b}, ${formatLength(h, units)} up · shoulders cut to the legs`;
/** The Shoulders select (F8), on Add stretcher and on a found one. */
export const STRETCHER_SHOULDERS = 'Shoulders';
export const STRETCHER_SHOULDER_OPTIONS = { square: 'Square', fitted: 'Cut to the legs' } as const;
/** A stretcher whose tenons are no longer seated (§6.2). */
export const stretcherStale = (a: string, b: string) => `No longer fits ${a} and ${b} — Fit the stretcher again.`;
/** A re-fit's closure plans one shared row in two places (§6.3). */
export const stretcherClosureDisagrees = (rungs: readonly string[]) =>
  `These linked legs need their shared socket in different places: ${rungs.join(', ')}.`;
/** Fit again: two LINKED stretchers (one Shape) in one closure that need different shared values (aprons final fix wave). */
export const stretcherLinkedDisagree = (rungs: readonly string[]) =>
  `These linked stretchers need different lengths or ends: ${rungs.join(', ')} — unlink them, then fit again.`;
/** A re-fit whose axis now runs along the other world axis (§6.4). */
export const stretcherTurned = (rung: string) => `${rung} would now run the other way — add it again.`;
/** A stale tenon with two equally near candidate bores (§6.2). */
export const stretcherAmbiguous = (leg: string) => `${leg} has two sockets this tenon could be in — remove one.`;

/** Typed depths (fu 479) leaving no rung between the tips (legs all but touching: a deeper depth makes the rung LONGER; a depth
 *  past a leg's far side is the socket fault). */
export const stretcherTooDeep = (a: string, b: string) => `${a} and ${b} are too close for a rung with those depths.`;
/** A typed depth under the floor (`STRETCHER_MIN_DEPTH`, fu 479), for a programmatic caller (the field refuses it first, with its
 *  own `Must be at least …`). */
export const stretcherTooShallow = (leg: string, min: number, units: Units) =>
  `The tenon into ${leg} must go at least ${formatLength(min, units)} deep.`;
/** A tenon's typed depth into its leg (fu 479): the field's label, and the button that puts the default back. */
export const stretcherDepthLabel = (leg: string) => `Depth into ${leg}`;
export const STRETCHER_TO_AXIS = "To the leg's axis";
export const stretcherToAxisLabel = (leg: string) => `Depth into ${leg}: back to the leg's axis`;

/** INTERNAL (the store's `fitStretcher` on a part `stretcherOf` does not find; the button is never shown for one): not
 *  user copy from the spec, so it is short and plain. */
export const STRETCHER_NOT_A_STRETCHER = 'This part is not a stretcher.';

/** The section's heading, fields and buttons (§4). */
export const STRETCHER_HEADING = 'Stretcher';
export const STRETCHER_FIELDS = { height: 'Height', size: 'Rung size', diameter: 'Tenon diameter' } as const;
export const ADD_STRETCHER = 'Add stretcher';
export const FIT_STRETCHER = 'Fit the stretcher again';
