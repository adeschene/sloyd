import { formatLength, type Units } from '../units/length';
import { STRETCHER_CONTAINERS, stretcherOutOfReach, stretcherTurnedLeg } from './stretcherText';
import { socketTooSteep } from './legSockets';
import { holeLengthText } from './holeText';

/**
 * The aprons' copy (aprons spec §3, §4, §6; Global Constraints, verbatim): the ONE home of every new sentence. Lengths
 * through `units/length.ts` with the document's own units (inv 52). The sentences the feature reuses stay in their own
 * homes and are re-exported here under the apron's names, never copied: out of reach, containers and the turned leg
 * (stretcherText.ts), too steep (`socketTooSteep`, legSockets.ts); the leg bore fault's `<words>` are `socketFaultWords`'
 * (holeText.ts), and the bench depth of a bore entering through a cut face (`… deep from the end cut`) is `holeSizeText`'s
 * (holeText.ts, the ONE home of a hole's size text).
 */

/** The two legs' axis points at the apron's mid-height differ in both X and Z (or in neither), to 1e-6. */
export const APRON_NOT_SQUARE =
  "These legs aren't square to each other at that height — an apron must run straight along the front, back or sides.";
/** A corner of an end section misses the leg's entry face, or lies past one of its angle cuts (reused: stretchers'). */
export const apronOutOfReach = stretcherOutOfReach;
/** The two legs are not in one container (reused). */
export const APRON_CONTAINERS = STRETCHER_CONTAINERS;
/** A leg's placement chain crosses a mirrored instance. */
export const apronMirrored = (leg: string) => `An apron can't join a leg inside a mirrored copy yet: ${leg}.`;
/** A leg leaning TURNED with a non-zero twist (reused). */
export const apronTurnedLeg = stretcherTurnedLeg;
/** The stagger search finds no shift that keeps every dowel `d` clear of the apron's top and bottom faces. */
export const APRON_TOO_FEW = 'Fewer or smaller dowels would fit this apron.';
/** A leg's dowel bore with a hole fault (`holeFaults`); `words` are `socketFaultWords`'. */
export const apronLegBoreFaulted = (leg: string, words: string) =>
  `${leg}'s dowel holes would ${words} — choose a different height, or smaller dowels.`;
/** A leg bore past the ONE tilt bound (reused). */
export const apronTooSteep = socketTooSteep;
/** An end cut's across slope (`rise`) past 1. */
export const apronEndTooSteep = (leg: string) => `${leg}'s face is too steep for an apron's end cut.`;
/** The legs already hold another apron's dowels at that height (`apron` the holder's name). */
export const apronTaken = (apron: string) => `These legs already have an apron at that height: ${apron}.`;
/** A bore the planned dowel would enter but not be paired with. */
export const apronDifferentHoles = (leg: string) => `${leg} already has different holes there — remove them first.`;
/** One line per part that received the holes through its link (a Shape's other user, a definition's other placement). */
export const apronLinkNote = (part: string) => `${part} got these holes too, through its link.`;
/** The apron's readout (§4): the legs min-end first, `len` = depth in leg + depth in apron. */
export const apronReadout = (a: string, b: string, top: number, n: number, d: number, len: number, units: Units) =>
  `Between ${a} and ${b}, top at ${formatLength(top, units)} · ${n} dowels ${holeLengthText(d, units, 'diameter')} × ${formatLength(len, units)} at each end`;
/** An apron whose joints are no longer recognised but whose legs are still found (§6.2). */
export const apronStale = (a: string, b: string) => `No longer fits ${a} and ${b} — Fit the apron again.`;
/** A re-fit's closure plans one shared row in two places (§6.3). */
export const apronClosureDisagrees = (aprons: readonly string[]) =>
  `These linked legs need their shared holes in different places: ${aprons.join(', ')}.`;
/** Fit again: two LINKED aprons (one Shape) in one closure that need different shared values (final fix wave, AP-R18). */
export const apronLinkedDisagree = (aprons: readonly string[]) =>
  `These linked aprons need different lengths or end cuts: ${aprons.join(', ')} — unlink them, then fit again.`;
/** A re-fit whose run now lies along the other world axis (§6.4). */
export const apronTurned = (apron: string) => `${apron} would now run the other way — add it again.`;
/** A stale dowel with two equally near candidate bores (§6.2). */
export const apronAmbiguous = (leg: string) => `${leg} has two holes this dowel could be in — remove one.`;
/** A top, width, thickness, dowel size or depth that is not finite and more than zero. Checked first. */
export const APRON_SIZE_POSITIVE = "An apron's top, width, thickness, dowel size and depths must be more than zero.";

/** The section's heading, fields and buttons (§4). */
export const APRON_HEADING = 'Apron';
export const APRON_FIELDS = {
  top: 'Top', width: 'Width', thickness: 'Thickness', dowels: 'Dowels', diameter: 'Dowel diameter',
  legDepth: 'Depth in leg', apronDepth: 'Depth in apron',
} as const;
export const ADD_APRON = 'Add apron';
export const FIT_APRON = 'Fit the apron again';
