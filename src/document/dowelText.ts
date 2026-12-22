import type { CutFrom } from './types';
import type { HoleFaultKind } from './holeFaults';
import { cap, endMiter } from './splineText';
import { formatLength, type Units } from '../units/length';
import { holeLengthText } from './holeText';

/**
 * The words for dowelled miters (dowelled miters spec §7; fu 680): THE one home (invariant 19) of Dowel the miters' sentences.
 * Lengths, when a sentence carries one, go through `units/length.ts` with the document's units (inv 52). An end is named
 * `the miter at <Part>'s length <end> end` (`splineText.ts`' `endMiter`). Copy draft, copy review owed.
 */

/** No two selected parts' end miters meet. */
export const DOWEL_NO_CORNER = 'Select two or more parts whose end miters meet.';
/** A typed Count that is not a whole number in 2..8 (spec §7.3). */
export const DOWEL_COUNT = 'Count is a whole number from 2 to 8.';
/** A typed diameter or depth that is not a number more than zero. */
export const DOWEL_SIZE_POSITIVE = 'Diameter and depth need to be more than zero.';

/** A leaning part (spec §7.4). */
export const dowelLeaning = (name: string) => `${name} leans — clear the lean before dowelling its miters.`;
/** A compound end miter. */
export const dowelCompound = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} is compound — a dowel needs a single miter.`;
/** An offset end miter: its line runs to neither corner of the end. */
export const dowelOffset = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} doesn't run to a corner of the end — a dowel needs a plain miter.`;
/** Two meeting miters cut at different angles. */
export const dowelRatios = (a: string, b: string) => `${a} and ${b} are mitered at different angles — a dowel needs a matching pair.`;
/** An end whose miter plane meets two other parts'. */
export const dowelTwoParts = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} meets two parts — select only the pair to dowel.`;
/** The two corner edges do not coincide: a collinear scarf (its long point meets the other's short point), or two mismatched
 *  corners (spec §7.1). */
export const dowelScarf = (a: string, b: string) => `${a} and ${b} don't share an outside corner edge, so there's no corner to dowel.`;
/** A miter steeper than 45° off square (spec §3.3, §7.4, draft verbatim). */
export const dowelSteep = (name: string) => `${name}'s miter is more than 45° off square, so a dowel square to it can't be bored from the end.`;

/** An end that already has an entering dowel bore (spec §7.4: `already dowelled; remove them first`). */
export const dowelAlready = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} is already dowelled; remove its dowels first.`;
/** An end that already has slots (spec §7.4). */
export const dowelAlreadySplined = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} is already splined; remove its slots first.`;
/** An end that already has kerfs (spec §7.4). */
export const dowelAlreadyKeyed = (name: string, end: CutFrom) => `${cap(endMiter(name, end))} is already keyed; remove its keys first.`;

/** Auto depth below the diameter (spec §7.3, draft verbatim): `d` is the diameter, formatted with the document's units. */
export const dowelTooThin = (a: string, b: string, d: string) => `The miter between ${a} and ${b} is too thin for ${d} dowels — try a smaller diameter or type a depth.`;
/** `N` dowels not fitting the run: gaps or end margins less than one diameter (spec §7.4). */
export const dowelTooMany = (a: string, b: string) => `The corner between ${a} and ${b} is too short for this many dowels.`;

/** A corner across a definition's boundary (spec §7.4, as Key the miters' C14). */
export const dowelOutsideDefinition = (name: string, definition: string) =>
  `${name}'s partner is outside ${definition}, so ${definition}'s other copies would get dowel holes with no partner — dowel the copies together or make this one unique.`;
/** A Shape (or a stored part placed twice) whose corners would give it different dowel holes (spec §7.4). */
export const dowelLinkedDisagree = (names: readonly string[]) =>
  `${names.join(', ')} are linked, but their corners would give them different dowel holes — unlink them first.`;
/** The write would split a link: a linked user with no corner here (inv 61's link post-condition, reused). */
export const dowelLinkSplit = (names: readonly string[]) =>
  `${names.join(', ')} are linked, and not all of them would get the same dowel holes — select every one's corners or unlink first.`;

/** A planned bore the decider faults (spec §7.4: named by kind, in the decider's order). */
export function dowelFault(name: string, end: CutFrom, kind: HoleFaultKind): string {
  const at = `The dowel bore in ${endMiter(name, end)}`;
  switch (kind) {
    case 'breaks-out': return `${at} would break out of the part — try a smaller diameter or a shallower depth.`;
    case 'off-flat': return `${at} would run into another cut on the part — move or remove the cut first.`;
    case 'meets-hole': return `${at} would run into another hole.`;
    case 'meets-mortise': return `${at} would run into a mortise.`;
    case 'too-deep': return `${at} would be too deep for the part.`;
    case 'too-shallow': return `${at} would be too shallow to hold a dowel.`;
  }
}

/** The success note (spec §7.4, draft): `Dowelled N corners, M dowels each, <d> × <length>.` `length` is the dowel's length
 *  (twice its depth in one part). Each of `perCorner`, `d` and `length` is `null` when Auto gave the corners different values
 *  (mixed stock): that piece is then left out rather than naming one corner's. `span` (fu 819): the shortest and longest dowel
 *  when a corner's own differ. */
export const dowelDone = (corners: number, perCorner: number | null, d: number | null, length: number | null, units: Units, span: readonly [number, number] | null = null) => {
  const each = perCorner === null ? '' : `, ${perCorner} ${perCorner === 1 ? 'dowel' : 'dowels'} each`;
  const long = span ? `${formatLength(span[0], units)} to ${formatLength(span[1], units)}` : length !== null ? formatLength(length, units) : null;
  const size = d !== null && long !== null ? `, ${holeLengthText(d, units, 'diameter')} × ${long}`
    : d !== null ? `, ${holeLengthText(d, units, 'diameter')} diameter`
    : long !== null ? `, ${long} long` : '';
  return `Dowelled ${corners} ${corners === 1 ? 'corner' : 'corners'}${each}${size}.`;
};

/** The Dowel the miters section (spec §7.3). Drafts; copy review owed. */
export const DOWEL_HEADING = 'Dowel the miters';
export const DOWEL_BUTTON = 'Dowel the miters';
export const DOWEL_FIELD_COUNT = 'Count';
export const DOWEL_FIELD_DIAMETER = 'Diameter';
export const DOWEL_FIELD_DEPTH = 'Depth';
/** One depth for a corner's dowels, or each its own (fu 819; review fu 1219). `Auto`: one, or as the corner has it on Dowel again. */
export const DOWEL_FIELD_DEPTHS = 'Depths';
export const DOWEL_DEPTHS_LABEL: Record<'auto' | 'one' | 'each', string> = { auto: 'Auto', one: 'All the same', each: 'Each as deep as fits' };
export const dowelCornersLine = (n: number) => `${n} mitered ${n === 1 ? 'corner' : 'corners'}`;

/*
 * ---- Dowels as hardware (fu 677, dowel hardware spec §2, §5). Drafts, every string to the copy review (fu 1008). ----
 */

/** The Hardware list's derived holder for a marked dowel type's count (inv 55, as `BISCUIT_JOINTS_HOLDER`). */
export const DOWEL_JOINTS_HOLDER = 'Dowel joints';

/** The Materials dialog's note under a marked dowel type (as `BISCUIT_TYPE_NOTE`): its count is read from the joints, never typed. */
export const DOWEL_TYPE_NOTE = 'Counted from the dowel joints';

/** A new marked dowel type's name, its diameter at a hole's precision: `3/8" dowels`, `8 mm dowels`. */
export const dowelTypeName = (d: number, units: Units) => `${holeLengthText(d, units, 'diameter')} dowels`;

/*
 * ---- Dowel again (fu 818). Draft words (copy review fu 1016). ----
 */
/** The button beside Dowel the miters. */
export const DOWEL_AGAIN_BUTTON = 'Dowel again';
/** Dowel again with no dowelled corner among the selection. */
export const DOWEL_AGAIN_NOTHING = 'Nothing to dowel again: none of these corners has dowels.';
/** Dowel again on parts that meet at no mitered corner (fu 1016 (e), the user's pick 2026-12-10). */
export const DOWEL_AGAIN_NO_CORNER = 'Nothing to dowel again: no mitered corner among these parts.';
/** The same, when an apron is among them: its dowels are re-fitted by Fit (fu 1016 (e)). */
export const DOWEL_AGAIN_APRON = 'Nothing to dowel again: no mitered corner among these parts. For an apron, use Fit the apron again.';
/** Dowel again would write dowel holes shared with a part not selected (C9; `splineAgainLinked`'s wording). */
export const dowelAgainLinked = (part: string, other: string) => `${part} is linked to ${other}, which isn't selected — select it too.`;

/*
 * ---- Remove dowels (fu 818). Draft words (copy review fu 1016). ----
 */
/** The button beside Dowel again. */
export const DOWEL_REMOVE_BUTTON = 'Remove dowels';
/** Remove dowels with no dowel row on the selection or joined to it. */
export const DOWEL_REMOVE_NOTHING = 'Nothing to remove: none of these parts has dowels.';
/** The note after Remove dowels (`n` bores, both halves of every joint counted). */
export const dowelHolesCount = (n: number) => `${n} dowel ${n === 1 ? 'hole' : 'holes'}`;
export const dowelsRemovedNote = (n: number) => `Removed ${dowelHolesCount(n)}.`;
