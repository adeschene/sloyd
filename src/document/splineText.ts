import type { BandType, Board, MiterSlot } from './types';
import { biscuitPlace, isThroughSlot, miterSlotsOf, stoppedRun, type BiscuitSetting, type MiterSlotFault } from './miterSlots';
import { miterSlotFaults } from './miterSlotFaults';
import { endWord } from './holeText';
import { checked } from './rectTenonText';
import { ceilToTick, formatLength, type Units } from '../units/length';
import { isBiscuitSlot } from './biscuitModel';
import { BISCUIT_FAULT_PHRASE, biscuitSlotCutLine, biscuitSlotFaultSentence, biscuitSlotNote, biscuitSlotNoun } from './biscuitText';
import { cap } from './textCase';

/**
 * The words for splined miters (splined miters spec §4, §7): THE one home (invariant 19) of the slot's fault copy and, later,
 * the planner's sentences. It takes the `→ units` edge (it produces strings a person reads with lengths in them): every length
 * goes through `units/length.ts` with the document's units (inv 52). Copy draft, copy review owed.
 */

/** A slot fault an edit would ADD (`addedMiterSlotFaults`), as the refusal: `name` is the slotted part's display name. A BISCUIT
 *  slot (`s` given and carrying `biscuit`, biscuits spec §3.3) reads `biscuitText.ts`' words; without `s`, or for a spline slot,
 *  the sentence is chunk 1's, byte for byte. */
export function slotFaultSentence(name: string, f: MiterSlotFault, s?: Pick<MiterSlot, 'biscuit'>): string {
  if (s && isBiscuitSlot(s)) return biscuitSlotFaultSentence(name, f);
  switch (f) {
    case 'size': return `${name}'s spline slot needs a length, a kerf and a depth more than zero.`;
    case 'no-miter': return `This would leave ${name}'s spline slot without its end miter — remove the slot first.`;
    case 'off-face': return `This would leave ${name}'s spline slot off its miter face — move or remove the slot first.`;
    case 'breaks-out': return `This would make ${name}'s spline slot break out of the part — move or remove the slot first.`;
    case 'meets': return `This would run into ${name}'s spline slot — keep it clear or remove the slot first.`;
  }
}

/** A kept fault's phrase, shared by the checks' note (`slotFaultNote`) and the bench line's `— check:` (`miterSlotLine`). */
const FAULT_PHRASE: Record<MiterSlotFault, string> = {
  size: 'needs a length, a kerf and a depth more than zero',
  'no-miter': 'has no single miter to sit in',
  'off-face': 'runs off its miter face',
  'breaks-out': 'breaks out of the part',
  meets: 'runs into another cut, hole or joint',
};

/** One slot as a bench line (spec §4, §9: Properties' slot list, the cut list's setup line, the part diagram's note; inv 19):
 *  `Spline slot <long> × <kerf>, <depth> deep, in the miter at the length <end> end`, `<end>` as stored (`min` /
 *  `max`). A KEPT fault (`miterSlotFaults` on `b`, the part the slot is stored on, with the document's band
 *  types) is NOTED as `mortiseLine` notes one: ` — check: <phrase>` (fu 787); a fault-free slot's line is unchanged. */
export function miterSlotLine(b: Board, s: MiterSlot, units: Units, bandTypes?: readonly BandType[]): string {
  const f = (n: number) => formatLength(n, units);
  // A biscuit slot (biscuits spec §9): `biscuitText.ts`' note, the ONE builder (its ` — check:` is the shared `checked`).
  if (isBiscuitSlot(s)) return biscuitSlotNote(s.biscuit!, s.end, miterSlotFaults(b, s, bandTypes), biscuitPlace(b, s), units);
  // A through slot (through splines spec §6): no run; the end named as a stopped slot's is (copy review fu 789 B).
  const base = isThroughSlot(s)
    ? `Through spline slot ${f(s.short)}, ${f(s.depth)} deep, in the miter at the length ${s.end} ${endWord('length')}`
    : `Spline slot ${f(stoppedRun(s).long)} × ${f(s.short)}, ${f(s.depth)} deep, in the miter at the length ${s.end} ${endWord('length')}`;
  return checked(base, miterSlotFaults(b, s, bandTypes).map((x) => FAULT_PHRASE[x]));
}

/** A part's miter slots as the cut list's setup lines (biscuits spec §9): a spline slot one line each (`miterSlotLine`); biscuit slots
 *  grouped by size, end, across setting (copy review fu 831: `biscuitPlace`'s `across`, its side and centre distance compared
 *  EXACTLY, inv 18: slots at different insets never share a line) and kept faults (`1 #10 biscuit slot in the miter at the length min end`), at the first one's place. */
export function miterSlotCutLines(b: Board, slots: readonly MiterSlot[], units: Units, bandTypes?: readonly BandType[]): string[] {
  const out: string[] = [];
  const groups = new Map<string, { n: number; i: number; size: NonNullable<MiterSlot['biscuit']>; end: MiterSlot['end']; faults: MiterSlotFault[]; across: BiscuitSetting | null; amid: boolean }>();
  for (const s of slots) {
    if (!isBiscuitSlot(s)) { out.push(miterSlotLine(b, s, units, bandTypes)); continue; }
    const faults = miterSlotFaults(b, s, bandTypes);
    const place = biscuitPlace(b, s);
    const across = place?.across ?? null;
    const amid = place?.amid === true;
    const from = across === null ? '' : across.from === 'long' ? 'long' : `${across.from.dim}:${across.from.side}`;
    const k = `${s.biscuit}|${s.end}|${across === null ? (amid ? 'amid' : '') : `${from}:${across.d}`}|${faults.join(',')}`;
    const g = groups.get(k);
    if (g) g.n++;
    else { groups.set(k, { n: 1, i: out.length, size: s.biscuit!, end: s.end, faults, across, amid }); out.push(''); }
  }
  for (const g of groups.values()) out[g.i] = biscuitSlotCutLine(g.n, g.size, g.end, g.faults, g.across, units, g.amid);
  return out;
}

/** One slot as the single-part Properties list reads it (through splines spec §6): `miterSlotLine` (its `— check:` too), so a
 *  through slot names its end like a stopped one (copy review fu 789 A: two through slots on one part must not read alike); a
 *  PICKED spline material is named before any check, `, <material> spline` (`material` is its catalog label, undefined for none). */
export function miterSlotPropertiesLine(b: Board, s: MiterSlot, units: Units, bandTypes: readonly BandType[] | undefined, material: string | undefined): string {
  const named = material === undefined ? '' : `, ${material} spline`;
  const line = miterSlotLine(b, s, units, bandTypes);
  if (named === '') return line;
  const i = line.indexOf(' — check: ');
  return i < 0 ? line + named : line.slice(0, i) + named + line.slice(i);
}

/** A KEPT slot fault as the checks list it (`slot-fault`, spec §9: one per slot and fault kind, as `hole-fault`), the slot named
 *  by its end and, when that end has more than one slot, its place among them in stored order (fu 779: `problemKey` keys a
 *  slot-fault by message, so two slots at one end faulted alike must not read the same): `<name>'s spline slot[ <k> of <n>]
 *  in the miter at the length <end> end <phrase>.` `b` is the part the slot is stored on. No length is printed. A BISCUIT slot
 *  (biscuits spec §3.3, §9) is named `#<size> biscuit slot` with `biscuitText.ts`' phrase; every other slot's note is unchanged. */
export function slotFaultNote(name: string, b: Pick<Board, 'miterSlots'>, s: Pick<MiterSlot, 'id' | 'end' | 'through' | 'biscuit'>, f: MiterSlotFault): string {
  const atEnd = miterSlotsOf(b).filter((o) => o.end === s.end);
  const k = atEnd.findIndex((o) => o.id === s.id);
  const which = atEnd.length > 1 && k >= 0 ? ` ${k + 1} of ${atEnd.length}` : '';
  const biscuit = isBiscuitSlot(s);
  const noun = biscuit ? biscuitSlotNoun(s.biscuit!) : isThroughSlot(s) ? 'through spline slot' : 'spline slot';
  const phrase = biscuit ? BISCUIT_FAULT_PHRASE[f] : FAULT_PHRASE[f];
  return `${name}'s ${noun}${which} in the miter at the length ${s.end} ${endWord('length')} ${phrase}.`;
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

/** `the miter at <Part>'s length <end> end` (lower-case; a sentence-initial use capitalises it with `cap`). */
export const endMiter = (name: string, end: 'min' | 'max') => `the miter at ${name}'s length ${end} ${endWord('length')}`;
/** Re-exported for the text modules that read it from here (`dowelText.ts`, `keyText.ts`). */
export { cap };

/** An end whose miter plane meets two other parts' (spec §7.1). */
export const splineTwoParts = (name: string, end: 'min' | 'max') => `${cap(endMiter(name, end))} meets two parts — select only the pair to spline.`;
/** A frame-type miter against a case-type one (spec §7.1: their u axes are square to each other). */
export const splineDifferentWays = (a: string, aAcross: 'width' | 'thickness', b: string, bAcross: 'width' | 'thickness') =>
  `${a} is mitered across its ${aAcross} and ${b} across its ${bAcross} — a spline needs both mitered the same way.`;
/** Two meeting miters cut at different angles (spec §7.1, §7.3). */
export const splineRatios = (a: string, b: string) => `${a} and ${b} are mitered at different angles — a spline needs a matching pair.`;
/** A compound end miter (spec §7.3: not in v1). */
export const splineCompound = (name: string, end: 'min' | 'max') => `${cap(endMiter(name, end))} is compound — a spline needs a single miter.`;
/** An offset end miter: its line runs to neither corner of the end (`miterFields` null; spec §7.3). */
export const splineOffset = (name: string, end: 'min' | 'max') => `${cap(endMiter(name, end))} doesn't run to a corner of the end — a spline needs a plain miter.`;
/** A leaning part (spec §7.3). */
export const splineLeaning = (name: string) => `${name} leans — clear the lean before splining its miters.`;
/** An end that already has slots (C5: no re-plan over existing slots). */
export const splineAlready = (name: string, end: 'min' | 'max') => `${cap(endMiter(name, end))} is already splined; remove its slots first.`;
/** An end that already has an entering dowel bore (dowelled miters spec §9: the C8 rule both ways; the sentence is
 *  `dowelText.ts`' `dowelAlready`, written out here: dowelText imports this module). */
export const splineAlreadyDowelled = (name: string, end: 'min' | 'max') => `${cap(endMiter(name, end))} is already dowelled; remove its dowels first.`;
/** The stops (and the count's gaps) leave no slot on the shared face. */
export const splineTooShort = (a: string, b: string) => `The miter between ${a} and ${b} is too short for these stops and this many slots.`;

/** A planned slot the decider faults (spec §7.3: named by kind, in the decider's order). */
export function splineFault(name: string, end: 'min' | 'max', f: MiterSlotFault): string {
  const at = `The spline slot in ${endMiter(name, end)}`;
  switch (f) {
    case 'size': return `${at} would have no depth — the stock is too thin for it.`;
    case 'no-miter': return `${at} would have no single miter to sit in.`;
    case 'off-face': return `${at} would run off its miter face — make it shorter or narrower.`;
    case 'breaks-out': return `${at} would break out of the part — make it shallower or move it in.`;
    case 'meets': return `${at} would run into another cut, hole or joint — keep it clear first.`;
  }
}

/** A planned slot that would meet another cut, hole or joint toward ONE end of its run (SM-R14 (b)): the stop to raise, by its
 *  field's words (`stop` 0: `Stop at the long point`, 1: `Stop at the other end`; SM-R9's physical stops). */
export function splineMeetsAt(name: string, end: 'min' | 'max', stop: 0 | 1): string {
  return `The spline slot in ${endMiter(name, end)} would run into another cut, hole or joint — raise the stop at ${stop === 0 ? 'the long point' : 'the other end'}.`;
}
/** A cut on the part the slots would meet that no stop can clear with a slot left (SM-R14). */
/** Fu 772: a typed `Across from inside` on a FRAME corner, whose miter has no inside face across it. Draft words (copy review fu 1014). */
export const splineAcrossFrame = (a: string, b: string) => `The miter between ${a} and ${b} is a frame miter, with no inside face to measure Across from — leave Across on Auto.`;
/** Fu 772: a typed Across that runs the slot off the shared miter face. Draft words (copy review fu 1014). */
export const splineAcrossOut = (a: string, b: string) => `At that Across the slots would run off the miter between ${a} and ${b} — reduce Across.`;
/** Fu 772: a typed Across that leaves less than the wall beside the slot, or no Auto depth. Draft words (copy review fu 1014). */
export const splineAcrossWall = (a: string, b: string) => `At that Across the slots in the miter between ${a} and ${b} would leave too thin a wall — move them toward the middle.`;
export const splineCutInTheWay = (name: string) => `A cut in ${name} sits where the spline slots would go, and no stop clears it — move or remove the cut first.`;

/** Spline the miters, Through (through splines spec §6): the two sides' miter faces are not each whole and equal along u, so a
 *  through spline would stop inside one of them. */
export const splineThroughLengths = (a: string, b: string) =>
  `${a}'s and ${b}'s miters are different lengths, so a through spline would stop inside one of them — set Slots to Stopped.`;

/** What a planned through slot would meet, as a short noun (`splinePlan`'s diagnosis by the ONE decider), or null when no one
 *  kind is to blame. */
export type ThroughMeetsKind = 'curve' | 'box joint' | 'hole' | 'joint' | 'edge profile' | 'band';

/** A planned through slot a shaped edge leaves too little of (fu 790: it may take only the ends of the slot's run). Draft words (copy
 *  review fu 1212). */
export const splineThroughShaped = (name: string, end: 'min' | 'max', kind: 'curve' | 'edge profile' | 'angle cut') =>
  `${kind === 'curve' ? 'A' : 'An'} ${kind} leaves too little of ${endMiter(name, end)} for a through slot — make the ${kind} smaller, or set Slots to Stopped.`;

/** A planned through slot the decider faults `meets` (through splines spec §6): it runs the whole miter, so no stop can clear
 *  what it meets. With no single `kind` to blame, the generic sentence. */
export function splineThroughMeets(name: string, end: 'min' | 'max', kind: ThroughMeetsKind | null): string {
  const at = `The through slot in ${endMiter(name, end)} would run into`;
  return kind === null
    ? `${at} another cut, hole or joint — a through slot runs the whole miter, so set Slots to Stopped.`
    : `${at} ${kind === 'edge profile' ? 'an' : 'a'} ${kind} — a through slot runs the whole miter, so set Slots to Stopped, or remove the ${kind}.`;
}

/** A picked spline material that is not in the project's catalog (through splines spec §6a): a guard, unreachable from the panel. */
export const SPLINE_MATERIAL_UNKNOWN = 'The spline material is not in this project — pick another.';

/** A corner across a definition's boundary (C14). */
export const splineOutsideDefinition = (name: string, definition: string) =>
  `${name}'s partner is outside ${definition}, so ${definition}'s other copies would get a slot with no spline — spline the copies together or make this one unique.`;
/** A Shape (or a stored part placed twice) whose corners would give it different slots (spec §7.3). */
export const splineLinkedDisagree = (names: readonly string[]) =>
  `${names.join(', ')} are linked, but their corners would give them different slots — unlink them first.`;
/** The write would split a link: a linked user with no corner here (inv 61's link post-condition, reused). */
export const splineLinkSplit = (names: readonly string[]) =>
  `${names.join(', ')} are linked, and not all of them would get the same slots — select every one's corners or unlink first.`;

/** Two rows of slots (fu 798) that a corner has no room for: on its face, or behind the row nearest the outside. Draft words. */
export const splineRowsTooThin = (a: string, b: string) => `${a} and ${b} are too thin where they meet for 2 rows of splines — set Rows to 1, or try a thinner kerf.`;
/** A typed Across with two rows, which are always laid evenly about the middle (fu 798). Draft words. */
export const SPLINE_ROWS_ACROSS = 'Across places a single row — clear it, or set Rows to 1.';

/** The success note (spec §7.3): `Splined N corners, M splines each`; without `M` when Spline again kept different counts (fu 771); `2 rows of M
 *  splines each` where every corner has two rows (fu 798). */
export const splinedNote = (corners: number, perCorner: number | null, rows: 1 | 2 | null = 1) =>
  `Splined ${corners} ${corners === 1 ? 'corner' : 'corners'}${perCorner === null ? '' : `, ${rows === 2 ? '2 rows of ' : ''}${perCorner} ${perCorner === 1 ? 'spline' : 'splines'} each`}`;

/** The success note for through splines (through splines spec §6): `Splined N corners with through splines`. */
export const splinedThroughNote = (corners: number, rows: 1 | 2 | null = 1) => `Splined ${corners} ${corners === 1 ? 'corner' : 'corners'} with ${rows === 2 ? '2 rows of ' : ''}through splines`;

/*
 * ---- The Spline the miters panel (spec §7.2, §7.3; Task 8). Copy draft, copy review owed. ----
 */
export const SPLINE_HEADING = 'Spline the miters';
export const SPLINE_BUTTON = 'Spline the miters';
export const splineCornersLine = (n: number) => `${n} mitered ${n === 1 ? 'corner' : 'corners'}`;
export const SPLINE_FIELD_COUNT = 'Count';
export const SPLINE_FIELD_KERF = 'Kerf';
/** Fu 798. Draft words. */
export const SPLINE_FIELD_ROWS = 'Rows';
export const SPLINE_FIELD_DEPTH = 'Depth';
export const SPLINE_FIELD_STOP_FIRST = 'Stop at the long point';
export const SPLINE_FIELD_STOP_SECOND = 'Stop at the other end';
export const SPLINE_FIELD_SLOTS = 'Slots';
export const SPLINE_SLOTS_STOPPED = 'Stopped';
export const SPLINE_SLOTS_THROUGH = 'Through';
/** Spline again's first option for Slots and Material: keep each corner's own (fu 792, 793). Draft words (copy review fu 1016). */
export const SPLINE_AS_NOW = 'As now';
export const SPLINE_FIELD_MATERIAL = 'Spline material';
/** Fu 772: the typed place across the miter, from its inside face; blank is Auto (centred). Draft words (copy review fu 1014). */
export const SPLINE_FIELD_ACROSS = 'Across from inside';

/*
 * ---- Spline again and Remove splines (fu 771; R3). Draft words (copy review fu 1014). ----
 */
/** Spline again with no splined corner among the selection. Draft words (copy review fu 1014). */
export const SPLINE_AGAIN_NOTHING = 'Nothing to spline again: none of these corners has spline slots.';
/** Spline again or Remove splines would write slots shared with a part not selected (C9). Draft words (copy review fu 1014). */
export const splineAgainLinked = (part: string, other: string) => `${part} is linked to ${other}, which isn't selected — select it too.`;
/** The buttons beside Spline the miters. Draft words (copy review fu 1014). */
export const SPLINE_AGAIN_BUTTON = 'Spline again';
/** Remove splines with no spline slot on the selection. Draft words (copy review fu 1014). */
export const SPLINE_REMOVE_NOTHING = 'Nothing to remove: none of these parts has spline slots.';
export const SPLINE_REMOVE_BUTTON = 'Remove splines';
/** The count beside the buttons, and the note after Remove splines. Draft words (copy review fu 1014). */
export const splineSlotsCount = (n: number) => `${n} spline slot${n === 1 ? '' : 's'}`;
export const splinesRemovedNote = (n: number) => `Removed ${splineSlotsCount(n)}.`;
export const SPLINE_MATERIAL_SAME = 'Same as the part';
export const SPLINE_PLACEHOLDER = 'Auto';
export const SPLINE_STOPS_NOTE = 'On a case miter, the first stop is at the lower end.';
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
 *  document's units (inv 52); `material` is the catalog label. The row's numbers are exact; only this text rounds. A THROUGH
 *  spline's row (through splines spec §5.1) adds `, trim flush`: its `long` is a blank, rounded up. Copy draft, copy review owed. */
export function splineRowLine(qty: number, s: { long: number; width: number; short: number; through?: boolean }, material: string, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  // C9: a blank must never read short, so a through spline's `long` prints rounded UP at the display precision.
  const long = s.through ? ceilToTick(s.long, units) : s.long;
  return `${qty} × ${f(long)} × ${f(s.width)} × ${f(s.short)}, ${material}, grain across the joint${s.through ? ', trim flush' : ''}`;
}

/** A spline piece's name in Buying (its planing note, a board layout's key), shared by every piece of Splines row `n` so the
 *  row's note is printed once. */
export const splinePieceName = (n: number) => `Splines, row ${n}`;

/** Buying's planing note for a spline piece (C: a spline is cut across the grain of thin stock): `Splines, row 3: resaw or plane
 *  3/4" stock to 1/8", then cut the splines across its grain`. `stock` and `thickness` are the caller's length texts. */
export const splinePlaneNote = (name: string, stock: string, thickness: string) =>
  `${name}: resaw or plane ${stock} stock to ${thickness}, then cut the splines across its grain`;

/** Buying's label for one material's splines at one thickness (board-foot and sheet lines): `Oak — 1/8" splines`. */
export const splineStockLabel = (material: string, thickness: number, units: Units) => `${material} — ${formatLength(thickness, units)} splines`;

/** A slot's Plans key line (feature callouts spec §3: what it is and its key size, never where): `Spline slot <long> ×
 *  <kerf>, <depth> deep` — no end words, so a corner's two parts print one string and share a letter. */
export function miterSlotKeyText(s: MiterSlot, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  if (isThroughSlot(s)) return `Through spline slot ${f(s.short)}, ${f(s.depth)} deep`;
  return `Spline slot ${f(stoppedRun(s).long)} × ${f(s.short)}, ${f(s.depth)} deep`;
}

/** A splined corner's Plans key line (slot joint callouts spec §4.1): the joint, its slot count and the one slot's key size, never
 *  where. `Splined miter, 2 slots 2" × 1/8", 1/2" deep`; a through corner `Splined miter, through slot 1/8", 1/2" deep` (`2 through
 *  slots …` when more than one). Every slot prints the same `miterSlotKeyText` (the caller guarantees it); the count is `slots.length`;
 *  `rows` 2 (only from `printedRows`, stopped slots) prints `2 rows of 3 slots …` (fu 798). */
export function splinedMiterKeyText(slots: readonly MiterSlot[], units: Units, rows: 1 | 2 = 1): string {
  const n = slots.length;
  const f = (x: number) => formatLength(x, units);
  const s = slots[0];
  if (isThroughSlot(s)) return `Splined miter, ${n > 1 ? `${n} through slots` : 'through slot'} ${f(s.short)}, ${f(s.depth)} deep`;
  const per = rows === 2 ? n / 2 : n;
  return `Splined miter, ${rows === 2 ? '2 rows of ' : ''}${per} ${per === 1 ? 'slot' : 'slots'} ${f(stoppedRun(s).long)} × ${f(s.short)}, ${f(s.depth)} deep`;
}
