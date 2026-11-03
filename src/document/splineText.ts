import type { MiterSlot } from './types';
import type { MiterSlotFault } from './miterSlots';
import { endWord } from './holeText';
import { formatLength, type Units } from '../units/length';

/**
 * The words for splined miters (splined miters spec §4, §7): THE one home (invariant 19) of the slot's fault copy and, later,
 * the planner's sentences. It takes the `→ units` edge (it produces strings a person reads with lengths in them): every length
 * goes through `units/length.ts` with the document's units (inv 52). Copy draft, copy review owed.
 */

/** A slot fault an edit would ADD (`addedMiterSlotFaults`), as the refusal: `name` is the slotted part's display name. */
export function slotFaultSentence(name: string, f: MiterSlotFault): string {
  switch (f) {
    case 'size': return `${name}'s spline slot needs a length, a kerf and a depth more than zero.`;
    case 'no-miter': return `This would leave ${name}'s spline slot without its end miter — remove the slot first.`;
    case 'off-face': return `This would leave ${name}'s spline slot off its miter face — move or remove the slot first.`;
    case 'breaks-out': return `This would make ${name}'s spline slot break out of the part — move or remove the slot first.`;
    case 'meets': return `This would run into ${name}'s spline slot — keep it clear or remove the slot first.`;
  }
}

/** One slot as a bench line (spec §9, the part diagram's note; inv 19): `Spline slot <long> × <kerf>, <depth> deep, in the
 *  <end> miter`, `<end>` in the tenon panels' end words (`min end` / `max end`, `endWord`). */
export function miterSlotLine(s: MiterSlot, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  return `Spline slot ${f(s.long)} × ${f(s.short)}, ${f(s.depth)} deep, in the ${s.end} ${endWord('length')} miter`;
}

/** A KEPT slot fault as the checks list it (`slot-fault`, spec §9: one per slot and fault kind, as `hole-fault`), the slot named
 *  by its end: `<name>'s spline slot in the <end> end miter <phrase>.` No length is printed. */
export function slotFaultNote(name: string, s: Pick<MiterSlot, 'end'>, f: MiterSlotFault): string {
  const phrase: Record<MiterSlotFault, string> = {
    size: 'needs a length, a kerf and a depth more than zero',
    'no-miter': 'has no end miter to sit in',
    'off-face': 'runs off its miter face',
    'breaks-out': 'breaks out of the part',
    meets: 'runs into another cut, hole or joint',
  };
  return `${name}'s spline slot in the ${s.end} ${endWord('length')} miter ${phrase[f]}.`;
}

/*
 * ---- Spline the miters: the planner's sentences (spec §7; inv 41's style, one sentence per part). Copy draft, copy
 *      review owed. The planner (`splines.ts` `splinePlan`) is numbers-only and returns these. ----
 */

/** No two selected parts' end miters meet. */
export const SPLINE_NO_CORNER = 'Select two or more parts whose end miters meet.';
/** Count is not a whole number in 1..8 (spec §7.2). */
export const SPLINE_COUNT = 'Count is a whole number from 1 to 8.';
/** A typed kerf, depth or stop that is not a number more than zero. */
export const SPLINE_SIZE_POSITIVE = 'Kerf, depth and stops need to be more than zero.';

const endMiter = (end: 'min' | 'max') => `${end} ${endWord('length')} miter`;

/** An end whose miter plane meets two other parts' (spec §7.1). */
export const splineTwoParts = (name: string, end: 'min' | 'max') => `${name}'s ${endMiter(end)} meets two parts.`;
/** A frame-type miter against a case-type one (spec §7.1: their u axes are square to each other). */
export const splineDifferentWays = (a: string, b: string) => `${a} and ${b}'s miters would run their slots different ways.`;
/** Two meeting miters cut at different angles (spec §7.1, §7.3). */
export const splineRatios = (a: string, b: string) => `${a} and ${b} are mitered at different angles — a spline needs a matching pair.`;
/** A compound end miter (spec §7.3: not in v1). */
export const splineCompound = (name: string, end: 'min' | 'max') => `${name}'s ${endMiter(end)} is compound — a spline needs a single miter.`;
/** An offset end miter: its line runs to neither corner of the end (`miterFields` null; spec §7.3). */
export const splineOffset = (name: string, end: 'min' | 'max') => `${name}'s ${endMiter(end)} doesn't run to a corner of the end — a spline needs a plain miter.`;
/** A leaning part (spec §7.3). */
export const splineLeaning = (name: string) => `${name} leans — clear the lean before splining its miters.`;
/** An end that already has slots (C5: no re-plan over existing slots). */
export const splineAlready = (name: string, end: 'min' | 'max') => `${name}'s ${endMiter(end)} is already splined; remove its slots first.`;
/** The stops (and the count's gaps) leave no slot on the shared face. */
export const splineTooShort = (a: string, b: string) => `${a} and ${b}'s miter is too short for these stops and this count.`;

/** A planned slot the decider faults (spec §7.3: named by kind, in the decider's order). */
export function splineFault(name: string, end: 'min' | 'max', f: MiterSlotFault): string {
  const at = `The spline slot in ${name}'s ${endMiter(end)}`;
  switch (f) {
    case 'size': return `${at} would have no depth — the stock is too thin for it.`;
    case 'no-miter': return `${at} would have no miter face to sit in.`;
    case 'off-face': return `${at} would run off its miter face — make it shorter or narrower.`;
    case 'breaks-out': return `${at} would break out of the part — make it shallower or move it in.`;
    case 'meets': return `${at} would run into another cut, hole or joint — keep it clear first.`;
  }
}

/** A corner across a definition's boundary (C14). */
export const splineOutsideDefinition = (name: string, definition: string) =>
  `${name}'s partner is outside ${definition}, so its other copies would get a slot with no spline.`;
/** A Shape (or a stored part placed twice) whose corners would give it different slots (spec §7.3). */
export const splineLinkedDisagree = (names: readonly string[]) =>
  `${names.join(', ')} are linked, but their corners would give them different slots — unlink them first.`;
/** The write would split a link: a linked user with no corner here (inv 61's link post-condition, reused). */
export const splineLinkSplit = (names: readonly string[]) =>
  `${names.join(', ')} are linked, and not all of them would get the same slots — select every one's corners or unlink first.`;

/** The success note (spec §7.3): `Splined N corners, M slots each`. */
export const splinedNote = (corners: number, perCorner: number) =>
  `Splined ${corners} ${corners === 1 ? 'corner' : 'corners'}, ${perCorner} ${perCorner === 1 ? 'slot' : 'slots'} each`;

/*
 * ---- The Spline the miters panel (spec §7.2, §7.3; Task 8). Copy draft, copy review owed. ----
 */
export const SPLINE_HEADING = 'Spline the miters';
export const SPLINE_BUTTON = 'Spline the miters';
export const splineCornersLine = (n: number) => `${n} mitered ${n === 1 ? 'corner' : 'corners'}`;
export const SPLINE_FIELD_COUNT = 'Count';
export const SPLINE_FIELD_KERF = 'Kerf';
export const SPLINE_FIELD_DEPTH = 'Depth';
export const SPLINE_FIELD_STOP_FIRST = 'Stop at the long point';
export const SPLINE_FIELD_STOP_SECOND = 'Stop at the other end';
export const SPLINE_PLACEHOLDER = 'Auto';
export const SPLINE_STOPS_NOTE = 'On a case miter: the lower end, then the upper.';
export const SPLINE_PARSE_LENGTH = 'Enter a length more than zero.';
/** The single-part slot list's heading and its Remove button. */
export const MITER_SLOTS_HEADING = 'Miter slots';
export const MITER_SLOT_REMOVE = 'Remove';

/*
 * ---- The splines as wood to cut and buy (spec §5, §6; Task 9). Copy draft, copy review owed. ----
 */

/** The cut list's Splines block heading (after Hardware). */
export const SPLINES_HEADING = 'Splines';

/** One Splines row (spec §6): `N × <long> × <width> × <short>, <material>, grain across the joint`, every length through the
 *  document's units (inv 52); `material` is the catalog label. The row's numbers are exact; only this text rounds. */
export function splineRowLine(qty: number, s: { long: number; width: number; short: number }, material: string, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  return `${qty} × ${f(s.long)} × ${f(s.width)} × ${f(s.short)}, ${material}, grain across the joint`;
}

/** A spline piece's name in Buying (its planing note, a board layout's key), shared by every piece of Splines row `n` so the
 *  row's note is printed once. */
export const splinePieceName = (n: number) => `Splines, row ${n}`;

/** Buying's label for one material's splines at one thickness (board-foot and sheet lines): `Oak — 1/8" splines`. */
export const splineStockLabel = (material: string, thickness: number, units: Units) => `${material} — ${formatLength(thickness, units)} splines`;

/** A slot's Plans key line (feature callouts spec §3: what it is and its key size, never where): `Spline slot <long> ×
 *  <kerf>, <depth> deep` — no end words, so a corner's two parts print one string and share a letter. */
export function miterSlotKeyText(s: MiterSlot, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  return `Spline slot ${f(s.long)} × ${f(s.short)}, ${f(s.depth)} deep`;
}
