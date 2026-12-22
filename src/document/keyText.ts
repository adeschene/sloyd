import type { BandType, Board, MiterKey } from './types';
import { miterKeysOf, type MiterKeyFault } from './miterKeys';
import { miterKeyFaults } from './miterKeyFaults';
import { checked } from './rectTenonText';
import { ceilToTick, formatLength, type Units } from '../units/length';
import { endWord } from './holeText';
import { snapStep } from './geometry';
import type { SlotInWay } from './keySlots';
import { cap, endMiter, splineAlreadyDowelled } from './splineText';

/**
 * The words for keyed miters (keyed miters spec §4, §6, §7): THE one home (invariant 19) of the kerf's fault copy and, later,
 * the planner's and the cut list's sentences. Lengths, when a sentence carries one, go through `units/length.ts` with the
 * document's units (inv 52). An end is named `the miter at <Part>'s length <end> end` (SM-R17's form, `splineText.ts`'
 * `endMiter`). Copy draft, copy review owed.
 */

/** A kerf fault an edit would ADD (`addedMiterKeyFaults`), as the refusal: `name` is the keyed part's display name. */
export function keyFaultSentence(name: string, f: MiterKeyFault): string {
  switch (f) {
    case 'size': return `${name}'s key kerf needs a width and a depth more than zero.`;
    case 'no-miter': return `This would leave ${name}'s key kerf without its end miter — remove the key first.`;
    case 'off-face': return `This would leave ${name}'s key kerf off its miter face — move or remove the key first.`;
    case 'breaks-out': return `This would make ${name}'s key kerf break out of the part — move or remove the key first.`;
    case 'meets': return `This would run into ${name}'s key kerf — keep it clear or remove the key first.`;
  }
}

/** A kept fault's phrase (the checks' note, `keyFaultNote`; later the bench line's `— check:`). */
const FAULT_PHRASE: Record<MiterKeyFault, string> = {
  size: 'needs a width and a depth more than zero',
  'no-miter': 'has no single miter to sit in',
  'off-face': 'runs off its miter face',
  'breaks-out': 'breaks out of the part',
  meets: 'runs into another cut, hole or joint',
};

/** A KEPT kerf fault as the checks list it (`key-fault`, spec §9, beside `slot-fault`: one per kerf and fault kind), the kerf
 *  named by its end and, when that end has more than one kerf, its place among them in stored order (fu 779's reason:
 *  `problemKey` keys by message): `<name>'s key kerf[ <k> of <n>] in the miter at the length <end> end <phrase>.` `b` is the
 *  part the kerf is stored on. No length is printed. */
export function keyFaultNote(name: string, b: Pick<Board, 'miterKeys'>, k: Pick<MiterKey, 'id' | 'end'>, f: MiterKeyFault): string {
  const atEnd = miterKeysOf(b).filter((o) => o.end === k.end);
  const i = atEnd.findIndex((o) => o.id === k.id);
  const which = atEnd.length > 1 && i >= 0 ? ` ${i + 1} of ${atEnd.length}` : '';
  return `${name}'s key kerf${which} in the miter at the length ${k.end} ${endWord('length')} ${FAULT_PHRASE[f]}.`;
}

/** Key the miters: an end that already has kerfs (spec §7.3, draft `already keyed; remove its keys first`). */
export const keyAlready = (name: string, end: 'min' | 'max') => `${cap(endMiter(name, end))} is already keyed; remove its keys first.`;

/** Spline the miters: the end's kerfs leave no room for the slots (fu 802). Draft words (copy review owed). */
export const splineKeysInTheWay = (name: string, end: 'min' | 'max') =>
  `The key kerfs in ${endMiter(name, end)} leave no room for the spline — remove the keys, spline the miter, then key it again.`;

/** Key the miters: an end that already has an entering dowel bore (dowelled miters spec §9: the C8 rule both ways). The one
 *  sentence of all three planners, so `splineAlreadyDowelled`. */
export const keyAlreadyDowelled = splineAlreadyDowelled;

/** One kerf as a bench line (spec §5, §6, §8: Properties' key list, the part diagram's note; inv 19):
 *  `Key <kerf> wide, <depth> deep, <at> from the <line> <side> side, in the miter at the length <end> end`, `<line>` the kerf's
 *  `line` dimension and `<side>`/`<end>` as stored (`min` / `max`; copy review fu 801 A: the house's `the width max side` form). A KEPT fault (`miterKeyFaults` on `b`, the part the kerf is stored on, with the document's band types) is
 *  NOTED as `miterSlotLine` notes one: ` — check: <phrase>`; a fault-free kerf's line is unchanged. Draft, copy review owed. */
export function miterKeyLine(b: Board, k: MiterKey, units: Units, bandTypes?: readonly BandType[]): string {
  const f = (n: number) => formatLength(n, units);
  const base = `Key ${f(k.kerf)} wide, ${f(k.depth)} deep, ${f(k.at)} from the ${k.line} ${k.from} side, in the miter at the length ${k.end} ${endWord('length')}`;
  return checked(base, miterKeyFaults(b, k, bandTypes).map((x) => FAULT_PHRASE[x]));
}

/** A kerf's Plans key line (feature callouts spec §3: what it is and its key size, never where): `Miter key <kerf>, <depth>
 *  deep` — no end words, so a corner's two parts print one string and share a letter. */
export function miterKeyKeyText(k: MiterKey, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  return `Miter key ${f(k.kerf)}, ${f(k.depth)} deep`;
}

/*
 * ---- Key the miters: the planner's sentences (spec §7.1, §7.3; inv 41's style, one sentence per part). Copy draft, copy
 *      review owed. The planner (`keyedMiters.ts` `keyPlan`) is numbers-only and returns these. ----
 */

/** No two selected parts' end miters meet. */
export const KEY_NO_CORNER = 'Select two or more parts whose end miters meet.';
/** A typed Count that is not a whole number in 1..8 (spec §7.2). */
export const KEY_COUNT = 'Count is a whole number from 1 to 8.';
/** A typed kerf or depth that is not a number more than zero. */
export const KEY_SIZE_POSITIVE = 'Kerf and depth need to be more than zero.';
/** A picked key material that is not in the project's catalog (spec §7.3): a guard, unreachable from the panel. */
export const KEY_MATERIAL_UNKNOWN = 'The key material is not in this project — pick another.';

/** A leaning part (spec §7.3). */
export const keyLeaning = (name: string) => `${name} leans — clear the lean before keying its miters.`;
/** A compound end miter (spec §7.3). */
export const keyCompound = (name: string, end: 'min' | 'max') => `${cap(endMiter(name, end))} is compound — a key needs a single miter.`;
/** An offset end miter: its line runs to neither corner of the end (spec §7.3). */
export const keyOffset = (name: string, end: 'min' | 'max') => `${cap(endMiter(name, end))} doesn't run to a corner of the end — a key needs a plain miter.`;
/** Two meeting miters cut at different angles (spec §7.3). */
export const keyRatios = (a: string, b: string) => `${a} and ${b} are mitered at different angles — a key needs a matching pair.`;
/** An end whose miter plane meets two other parts' (spec §7.1). */
export const keyTwoParts = (name: string, end: 'min' | 'max') => `${cap(endMiter(name, end))} meets two parts — select only the pair to key.`;
/** The two corner edges do not coincide: a collinear scarf, or two mismatched corners (spec §7.1; copy review fu 801 C: one
 *  sentence true of both). */
export const keyScarf = (a: string, b: string) => `${a} and ${b} don't share an outside corner edge, so there's nowhere to saw a key.`;
/** Kerfs with no room beside the end's spline slots or biscuits (fu 802). Draft words (copy review owed). */
export const keySlotInTheWay = (name: string, end: 'min' | 'max', kind: SlotInWay) => kind === 'through'
  ? `The through spline in ${endMiter(name, end)} runs where the key kerfs would go — change the Count so they clear it.`
  : `The ${kind === 'spline' ? 'spline slots' : 'biscuit slots'} in ${endMiter(name, end)} leave no room for the key kerfs — change the Depth or Count, or ${kind === 'spline' ? 'move the slots' : 'use smaller biscuits'} first.`;
/** `N` keys not fitting the corner's edge run: `L < 2N·kerf` (C13, draft verbatim). */
export const keyTooShort = (a: string, b: string) => `The corner between ${a} and ${b} is too short for this many keys.`;
/** Kerfs typed under one grid step whose near faces round onto the same step, so two would overlap (fu 812): the cause is the
 *  kerf against the grid, not another cut, which the decider's `meets` sentence would name. The grid is the planner's step
 *  (`snapStep`: 1/16", or 1 mm in a metric project), in the document's units (inv 52). Copy reviewed (fu 1005, 2026-12-10). */
export const keyKerfsCrowded = (a: string, b: string, units: Units) => {
  const grid = formatLength(snapStep(units), units);
  return `The keys at the corner between ${a} and ${b} are too close together for the ${grid} grid and would overlap — use a kerf of at least ${grid}, or fewer keys.`;
};
/** A rectangular cut on the part that sits at the corner's edge where a kerf goes, so Auto depth has no room (SM-R14's rule
 *  turned to depth). New copy (not drafted in the spec). */
export const keyCutInTheWay = (name: string) => `A cut in ${name} sits at the corner where the key kerfs would go — move or remove the cut first.`;

/** A planned kerf the decider faults (spec §7.3: named by kind, in the decider's order; `meets` is the spec's draft). */
export function keyFault(name: string, end: 'min' | 'max', f: MiterKeyFault): string {
  const at = `The key kerf in ${endMiter(name, end)}`;
  switch (f) {
    case 'size': return `${at} would have no depth — the stock is too thin for it.`;
    case 'no-miter': return `${at} would have no single miter to sit in.`;
    case 'off-face': return `${at} would run off its miter face — make it shallower or use fewer keys.`;
    case 'breaks-out': return `${at} would break out of the part — make it shallower.`;
    case 'meets': return `${at} would run into another cut, hole or joint.`;
  }
}

/** A corner across a definition's boundary (C14). */
export const keyOutsideDefinition = (name: string, definition: string) =>
  `${name}'s partner is outside ${definition}, so ${definition}'s other copies would get a kerf with no key — key the copies together or make this one unique.`;
/** A Shape (or a stored part placed twice) whose corners would give it different kerfs (spec §7.3). */
export const keyLinkedDisagree = (names: readonly string[]) =>
  `${names.join(', ')} are linked, but their corners would give them different key kerfs — unlink them first.`;
/** The write would split a link: a linked user with no corner here (inv 61's link post-condition, reused). */
export const keyLinkSplit = (names: readonly string[]) =>
  `${names.join(', ')} are linked, and not all of them would get the same key kerfs — select every one's corners or unlink first.`;

/** The success note (spec §7.3, draft): `Keyed N corners, M keys each`. */
export const keyedNote = (corners: number, perCorner: number | null) =>
  `Keyed ${corners} ${corners === 1 ? 'corner' : 'corners'}${perCorner === null ? '' : `, ${perCorner} ${perCorner === 1 ? 'key' : 'keys'} each`}`;

/** The Key the miters section (spec §7.2). Drafts; copy review owed. */
export const KEY_HEADING = 'Key the miters';
export const KEY_BUTTON = 'Key the miters';
/** Key again's first option for Material: keep each corner's own (fu 792). Draft words (copy review fu 1016). */
export const KEY_AS_NOW = 'As now';

/*
 * ---- Key again and Remove keys (fu 806; R3). Draft words (copy review fu 1014). ----
 */
/** Key again with no keyed corner among the selection. Draft words (copy review fu 1014). */
export const KEY_AGAIN_NOTHING = 'Nothing to key again: none of these corners has key kerfs.';
/** Key again or Remove keys would write kerfs shared with a part not selected (C9). Draft words (copy review fu 1014). */
export const keyAgainLinked = (part: string, other: string) => `${part} is linked to ${other}, which isn't selected — select it too.`;
/** The button beside Key the miters. Draft words (copy review fu 1014). */
export const KEY_AGAIN_BUTTON = 'Key again';
/** Remove keys with no kerf on the selection. Draft words (copy review fu 1014). */
export const KEY_REMOVE_NOTHING = 'Nothing to remove: none of these parts has key kerfs.';
export const KEY_REMOVE_BUTTON = 'Remove keys';
/** The count beside the buttons, and the note after Remove keys. Draft words (copy review fu 1014). */
export const keyKerfsCount = (n: number) => `${n} key kerf${n === 1 ? '' : 's'}`;
export const keysRemovedNote = (n: number) => `Removed ${keyKerfsCount(n)}.`;
export const KEY_FIELD_COUNT = 'Count';
export const KEY_FIELD_KERF = 'Kerf';
export const KEY_FIELD_DEPTH = 'Depth';
export const KEY_FIELD_MATERIAL = 'Key material';
export const KEY_MATERIAL_SAME = 'Same as the part';
export const KEY_PARSE_LENGTH = 'Enter a length more than zero.';
export const keyCornersLine = (n: number) => `${n} mitered ${n === 1 ? 'corner' : 'corners'}`;
/** Properties' kerf list (spec §7.3). */
export const MITER_KEYS_HEADING = 'Miter keys';
export const MITER_KEY_REMOVE = 'Remove';

/*
 * ---- The cut list's and Buying's words (spec §6, C6). Copy draft, copy review owed. ----
 */

/**
 * A keyed part's kerfs as its cut-list setup lines (spec §6): one line per run of EQUAL kerfs at one end — same end, kerf,
 * depth and kept faults — `N keys <kerf> wide, <depth> deep, in the miter at the length <end> end` (`1 key` for one), groups in
 * stored (canonical) order of first appearance. The spec's draft names `<Part>'s` end; a cut-list row collapses several parts, so
 * the line names the end as `miterKeyLine` and the slot line do (no part name). A KEPT fault is noted as `miterKeyLine` notes
 * it (` — check: <phrase>`), never merged into a clean group. Positions (`at`) are the bench line's, not the cut list's. A
 * key-free part: [].
 */
export function miterKeyCutLines(b: Board, units: Units, bandTypes?: readonly BandType[]): string[] {
  const f = (n: number) => formatLength(n, units);
  const groups = new Map<string, { k: MiterKey; n: number; faults: string[] }>();
  for (const k of miterKeysOf(b)) {
    const faults = miterKeyFaults(b, k, bandTypes).map((x) => FAULT_PHRASE[x]);
    const id = [k.end, String(k.kerf), String(k.depth), ...faults].join('|');
    const g = groups.get(id);
    if (g) g.n += 1;
    else groups.set(id, { k, n: 1, faults });
  }
  return [...groups.values()].map(({ k, n, faults }) => checked(
    `${n} ${n === 1 ? 'key' : 'keys'} ${f(k.kerf)} wide, ${f(k.depth)} deep, in the miter at the length ${k.end} ${endWord('length')}`, faults));
}

/** The cut list's Keys block heading (spec §6). */
export const KEYS_HEADING = 'Keys';

/** One Keys row (spec §6, C6): `N × <base> × <height> × <kerf>, <material>, cut to a triangle, trim flush`, every length through
 *  the document's units (inv 52); `material` is the catalog label. The blank is already rounded UP to the grid (`keyOf`); a
 *  coarser display precision rounds it UP again (`ceilToTick`: a blank never reads short, TS's C9). */
export function keyRowLine(qty: number, k: { base: number; height: number; kerf: number }, material: string, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  return `${qty} × ${f(ceilToTick(k.base, units))} × ${f(ceilToTick(k.height, units))} × ${f(k.kerf)}, ${material}, cut to a triangle, trim flush`;
}

/** A key piece's name in Buying (its planing note, a board layout's key), shared by every piece of Keys row `n`. */
export const keyPieceName = (n: number) => `Keys, row ${n}`;

/** Buying's planing note for a key piece: `Keys, row 5: resaw or plane 3/4" stock to 1/8", then cut the keys with the grain
 *  across the joint`. `stock` and `thickness` are the caller's length texts. */
export const keyPlaneNote = (name: string, stock: string, thickness: string) =>
  `${name}: resaw or plane ${stock} stock to ${thickness}, then cut the keys with the grain across the joint`;

/** Buying's label for one material's keys at one thickness (board-foot and sheet lines): `Oak — 1/8" keys`. */
export const keyStockLabel = (material: string, thickness: number, units: Units) => `${material} — ${formatLength(thickness, units)} keys`;

/** Stretch refuses a keyed part across its line (keyed miters spec §9), as a splined one. */
export const keyedAcross = (part: string) => `${part} has keyed miters, so it can't be stretched — move the line off it.`;

/** A keyed corner's Plans key line (slot joint callouts spec §4.1): `Keyed miter, 3 keys 1/8", 3/8" deep`. Every kerf prints the
 *  same `miterKeyKeyText` (the caller guarantees it); the count is `kerfs.length`. */
export function keyedMiterKeyText(kerfs: readonly MiterKey[], units: Units): string {
  const f = (n: number) => formatLength(n, units);
  const n = kerfs.length;
  return `Keyed miter, ${n} ${n === 1 ? 'key' : 'keys'} ${f(kerfs[0].kerf)}, ${f(kerfs[0].depth)} deep`;
}
