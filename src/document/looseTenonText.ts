import type { LooseTenon } from './looseTenons';
import type { DominoSize, Mortise } from './types';
import type { MortiseFault } from './mortises';
import { ceilToTick, floorToTick, formatLength, type Units } from '../units/length';

/**
 * The words for loose tenons (fu 674, loose tenons spec §5, §7): THE one home (invariant 19) of the cut list's Loose tenons block
 * and Buying's loose-tenon strings, and (Task 5) the planner's sentences. Lengths go through `units/length.ts` with the
 * document's units (inv 52). Copy reviewed 2026-12-01 (fu 906).
 */

/** The cut list's Loose tenons block heading (spec §5). */
export const LOOSE_TENONS_HEADING = 'Loose tenons';

/** One Loose tenons row (spec §5): `N × <length> × <width> × <thickness>, <material>, loose tenons`, every length through the
 *  document's units (inv 52); `material` is the catalog label. The length is the blank, already rounded UP to the grid by the
 *  cut list; a coarser display precision rounds it UP again (`ceilToTick`: a blank never reads short, `keyRowLine`'s rule). */
export function looseTenonRowLine(qty: number, t: LooseTenon, materialLabel: string, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  // A ROUND tenon (fu 898; a draft for the copy review): the blank's numbers, and its edges to round over.
  return `${qty} × ${f(ceilToTick(t.length, units))} × ${f(t.width)} × ${f(t.thickness)}, ${materialLabel}, loose tenons${t.round ? ', edges rounded' : ''}`;
}

/** A loose tenon piece's name in Buying (its planing note, a board layout's key), shared by every piece of row `n`. */
export const looseTenonPieceName = (n: number) => `Loose tenons, row ${n}`;

/** Buying's label for one material's loose tenons at one thickness (board-foot and sheet lines): `Oak — 1/4" loose tenons`. */
export const looseTenonStockLabel = (material: string, thickness: number, units: Units) =>
  `${material} — ${formatLength(thickness, units)} loose tenons`;

/*
 * ---- Loose tenon the joints (spec §7; Task 5's planner, `looseTenonPlan.ts`) ----
 * Copy reviewed 2026-12-01 (fu 906). A whole-action refusal is a sentence; a skip reason is a clause (`looseSkipped`).
 */

/** No offered joint among the selected parts (spec §7.1). */
export const LOOSE_NO_JOINT = 'Select two or more parts that meet square: an end or an edge against a face, an edge or an end.';
/** A typed Count that is not a whole number in 1..24 (spec §7.2). */
export const LOOSE_COUNT = 'Count is a whole number from 1 to 24.';

/** The contact's across cannot hold the thickness `t` and a 1/8" (3 mm) wall each side (copy review fu 906 A: the need stated, as
 *  `buttTooThin`): `the joint is too thin for a 1/4" loose tenon (needs 1/2")`. */
export const looseTooThin = (t: number, need: number, units: Units) =>
  `the joint is too thin for a ${formatLength(t, units)} loose tenon (needs ${formatLength(ceilToTick(need, units), units)})`;
/** Auto depth: a part too thin along its own normal to take the least half-depth (fu 906 B, names the part, as `buttPartTooThin`):
 *  `Top is too thin to take a loose tenon (needs 9/16")`. */
/** Two rows do not fit the contact's short side (fu 902, doubled loose tenons spec §4; biscuits' `buttTooThinRows`): `need` the
 *  least width that takes two rows (`rowsNeed`, ceiled to the planner's grid), then the display tick. */
export const looseTooThinRows = (t: number, need: number, units: Units) =>
  `the joint is too thin for 2 rows of ${formatLength(t, units)} loose tenons (needs ${formatLength(ceilToTick(need, units), units)})`;
/** As `looseTooThinRows`, for a Domino: `the joint is too thin for 2 rows of Domino 8 × 40 (needs 1-1/16")`. */
export const dominoTooThinRows = (size: DominoSize, need: number, units: Units) =>
  `the joint is too thin for 2 rows of ${dominoName(size)} (needs ${formatLength(ceilToTick(need, units), units)})`;
export const looseTooShallow = (name: string, need: number, units: Units) =>
  `${name} is too thin to take a loose tenon (needs ${formatLength(ceilToTick(need, units), units)})`;
/** A typed Depth under the least half-depth: `a 1/4" deep loose tenon is too shallow (needs 3/8")`. */
export const looseTypedTooShallow = (depth: number, need: number, units: Units) =>
  `a ${formatLength(depth, units)} deep loose tenon is too shallow (needs ${formatLength(ceilToTick(need, units), units)})`;
/** The run between the stops cannot hold the tenon (fu 906 C, as `buttTooNarrow`): `the joint is 1-1/4" long, and a loose tenon
 *  needs 1-1/2"`. */
export const looseTooShort = (run: number, need: number, units: Units) =>
  `the joint is ${formatLength(floorToTick(run, units), units)} long, and a loose tenon needs ${formatLength(ceilToTick(need, units), units)}`;
/** A typed Count that does not fit the run (fu 906 C, as `buttTooShortFor`): `too short for 6 loose tenons`. */
export const looseTooShortFor = (n: number) => `too short for ${n} loose ${n === 1 ? 'tenon' : 'tenons'}`;
/** A recognised loose pair already at the contact (fu 906 D, as `buttAlreadyBiscuited`). */
export const looseAlreadyJoined = 'already loose-tenoned (remove the mortises there first)';
/** Fu 940: a side on a linked part carries a spare mortise at the contact (the link's copy of a mate's joint) that the planned one is
 *  not (another place or size, or deeper than Auto's, or not a typed depth). The spare is usually a link-mate's working mortise, so
 *  the remedies are matching it or unlinking, never removing it. Copy reviewed (fu 944). */
export const looseDifferentMortise = (part: string) =>
  `${part} already has a different mortise there through its link — match its size and depth, or unlink ${part}`;
/** Two joints' mortises in one part that would meet and that the corner rule cannot clear (spec §7.2 Corners): `other` is the
 *  EARLIER joint, `A – B`. */
export const looseWouldMeet = (other: string) => `would meet the ${other} joint's mortise`;
/*
 * ---- Dominos (fu 899, Dominos spec §6, C8, C11, C12): a size prints in mm, `5 × 30` (thickness × length, as on the box),
 *      in either units. ----
 */

const dominoMm = (size: DominoSize) => size.replace('x', ' × ');
/** One Domino: `Domino 5 × 30` (every Domino sentence is built here; the panel's Tenon select reads it for its options). */
export const dominoName = (size: DominoSize) => `Domino ${dominoMm(size)}`;
/** The hardware type Loose tenon the joints makes for a size (inv 55's rule for biscuits): `Dominos 5 × 30`. */
export const dominoTypeName = (size: DominoSize) => `Dominos ${dominoMm(size)}`;
/** A part too thin along its mortise's axis for the Domino's half-length, its clearance and a wall (C11; copy review fu 915 B, as
 *  `looseTooShallow`): `Leg is too thin to take a Domino 8 × 50 (needs 1-1/8")`. */
export const dominoTooThin = (name: string, size: DominoSize, need: number, units: Units) =>
  `${name} is too thin to take a ${dominoName(size)} (needs ${formatLength(ceilToTick(need, units), units)})`;
/** A Domino joint whose across cannot take the Domino's thickness and two walls (fu 919, `looseTooThin`'s sentence with the Domino
 *  named, never its thickness as a fraction): `the joint is too thin for a Domino 14 × 100 (needs 13/16")`. */
export const dominoAcrossTooThin = (size: DominoSize, need: number, units: Units) =>
  `the joint is too thin for a ${dominoName(size)} (needs ${formatLength(ceilToTick(need, units), units)})`;
/** A Domino joint whose run cannot take one Domino between its stops (`looseTooShort`'s sentence with the Domino named): `the joint
 *  is 1-1/2" long, and a Domino 14 × 100 needs 1-15/16"`. */
export const dominoTooShort = (size: DominoSize, run: number, need: number, units: Units) =>
  `the joint is ${formatLength(floorToTick(run, units), units)} long, and a ${dominoName(size)} needs ${formatLength(ceilToTick(need, units), units)}`;
/** A typed Count of Dominos that does not fit the run (`looseTooShortFor`'s sentence): `too short for 4 Dominos 14 × 100`. */
export const dominoTooShortFor = (n: number, size: DominoSize) => `too short for ${n} ${n === 1 ? 'Domino' : 'Dominos'} ${dominoMm(size)}`;
/** Two joints' Dominos meeting square inside one part, which the corner rule may not shorten (C12): `other` is the EARLIER joint,
 *  `A – B`; `part` the part they meet in. Copy review fu 915 A: `try`, since a shorter size does not always clear (DA-R1). */
export const dominoWouldMeet = (other: string, part: string) =>
  `its Dominos would meet the ${other} joint's Dominos inside ${part} (try a shorter size)`;
/** A later DOMINO joint that would meet another joint's mortises inside `part`, where no stagger along its run fits (fu 932 M3,
 *  Domino corner stagger spec): `other` the joint it meets, `A – B`. Copy review fu 935: the shop's word "offset" (not the
 *  internal "stagger"), and the cause said as the joint's length; a shorter size can still clear by depth, so the hint stays. */
export const dominoNoRoomToStagger = (other: string, part: string) =>
  `its Dominos would meet the ${other} joint's mortises inside ${part}, and the joint isn't long enough to offset them clear (try a shorter size)`;
/** The same, inside a part whose mortises are SHARED (a link or a copy), where no stagger is tried (the spec's linked-legs ruling).
 *  Copy review fu 935: says WHY no offset is tried, and names both remedies (a Shape's unlink, a copy's Make unique; fu 933's pair). */
export const dominoLinkedMeet = (other: string, part: string) =>
  `its Dominos would meet the ${other} joint's mortises inside ${part}, and they can't be offset there because ${part} shares its mortises with other parts (unlink it or make it unique first, or try a shorter size)`;
/** A planned Domino meeting a mortise already in `part` that is half of no loose pair (fu 932 M3, clause (b)), where no stagger
 *  fits. Copy review fu 935, as `dominoNoRoomToStagger`. */
export const dominoNoRoomPastStored = (part: string) =>
  `its Dominos would meet a mortise already in ${part}, and the joint isn't long enough to offset them clear (try a shorter size)`;
/** Why a later SHOP-MADE joint could not be offset clear at a square corner (fu 947, Rows typed 2; fu 949 adds a SINGLE-ROW later joint, below; fu 950, a HEAD-ON pair; copy review fu 948): `rows`, every
 *  narrower Auto width was tried too (the remedy Rows 1); `width`, the Width was TYPED, so nothing was narrowed (a narrower Width may
 *  clear); `{ shared }`, the joint has a mortise on a part whose storage other parts share (a Shape user, a definition's copy), where
 *  it is never narrowed (fu 947 final review C1): named, with fu 933's two remedies, as `dominoLinkedMeet`. */
export type LooseNoRoom = 'rows' | 'width' | 'single' | 'single-width' | { shared: string; single?: true };
/** Fu 949 adds the single-row (Rows 1 or Auto-single) causes: `single`, Auto width, nothing offsets clear (a thinner tenon may: a
 *  TYPED one, Auto's floor is the table's thinnest); `single-width`, the Width was TYPED (Auto may narrow it to fit, or a narrower
 *  typed one); `{ shared, single: true }`, a shared part, the remedies of fu 933 without Rows 1 (already single). Copy reviewed
 *  (fu 960, the user's picks 2026-12-07): the fields named as the panel labels them, and the shared clause after a semicolon (one
 *  shape with fu 948's typed-2 variant). Each remedy is pinned to join (`looseTenons.singleRowTiers.test.ts`, 'fu 960: the named remedies join' and gate (b) of the post). */
const noRoomTail = (why: LooseNoRoom) => {
  const base = `, and the joint isn't long enough to offset them clear`;
  if (typeof why === 'object') {
    return `${base}; ${why.shared}'s tenons can't be made narrower, since it shares its mortises with other parts (unlink it or make it unique first${why.single ? '' : ', or try Rows 1'})`;
  }
  if (why === 'single') return `${base} (type a thinner ${LOOSE_FIELD_THICKNESS})`;
  if (why === 'single-width') return `${base} (set ${LOOSE_FIELD_WIDTH} to Auto, or type a narrower one)`;
  return `${base} (try Rows 1${why === 'width' ? ' or a narrower Width' : ''})`;
};
/** A later SHOP-MADE joint (Rows typed 2, a single-row one since fu 949, a head-on pair since fu 950) whose loose tenons would meet the `other` joint's (`A – B`) inside `part`, a square corner,
 *  where no offset along its run fits (fu 947, shop-made corner stagger spec; copy review fu 948: the cause by `why`).
 *  `dominoNoRoomToStagger`'s shape. A corner where the offset was not the obstacle (a tilted mortise in the way, or nothing met at
 *  full depth) keeps the words before fu 947 (`looseWouldMeet`). */
export const looseNoRoomToStagger = (other: string, part: string, why: LooseNoRoom = 'rows') =>
  `its loose tenons would meet the ${other} joint's mortises inside ${part}${noRoomTail(why)}`;
/** The same against a mortise already in `part` that is half of no loose pair (fu 947, clause (b); copy review fu 948). */
export const looseNoRoomPastStored = (part: string, why: LooseNoRoom = 'rows') =>
  `its loose tenons would meet a mortise already in ${part}${noRoomTail(why)}`;
/** The same inside a part whose mortises are shared (no stagger tried). Copy review fu 935, as `dominoLinkedMeet`. */
export const dominoLinkedMeetStored = (part: string) =>
  `its Dominos would meet a mortise already in ${part}, and they can't be offset there because ${part} shares its mortises with other parts (unlink it or make it unique first, or try a shorter size)`;
/** Fu 940 (final review I2): a Domino joint that RE-USES `leg`'s stored mortise would meet the `other` joint's mortises (or, `Stored`,
 *  a mortise already) inside `part`; it is never offset, since that would move it off the stored mortise. Copy reviewed (fu 944). */
export const dominoReusedMeet = (other: string, part: string, leg: string) =>
  `its Dominos would meet the ${other} joint's mortises inside ${part} and can't be offset, since they use ${leg}'s existing mortise (try a shorter size, or move the other mortise)`;
export const dominoReusedMeetStored = (part: string, leg: string) =>
  `its Dominos would meet a mortise already in ${part} and can't be offset, since they use ${leg}'s existing mortise (try a shorter size, or move the other mortise)`;
/** A SHOP-MADE joint whose mortises would meet the EARLIER joint's Dominos inside one part (C12, DA-R3: the later joint is skipped,
 *  never the Domino shortened); it has no Dominos of its own, so `dominoWouldMeet`'s "its Dominos … pick a shorter size" would be
 *  wrong. `other` is the earlier joint, `A – B`. Kept by the copy review (fu 915 A). */
export const looseMeetsDomino = (other: string, part: string) => `would meet the ${other} joint's Dominos inside ${part}`;

/** A rectangular cut or an edging no stop clears. */
export const looseInTheWay = (name: string) => `a cut or edging on ${name} is in the way`;

const FACE_NOUN = { length: 'end', width: 'edge', thickness: 'face' } as const;

/** A planned mortise the decider faults, or one that ADDS a fault to an existing slot, kerf or tenon (spec §7.2, C11): named by
 *  the first fault, `its mortise in Top's thickness min face would meet another mortise, slot, hole or tenon in Top`. */
export function looseFaultReason(name: string, face: 'length' | 'width' | 'thickness', from: 'min' | 'max', f: MortiseFault): string {
  const at = `its mortise in ${name}'s ${face} ${from} ${FACE_NOUN[face]}`;
  switch (f) {
    case 'size': return `${at} would be the wrong size`;
    case 'tilt': return `${at} would tilt too far`;
    case 'off-flat': return `${at} would run off the flat or into a cut or edging`;
    case 'breaks-out': return `${at} would break out of the part`;
    case 'meets': return `${at} would meet another mortise, slot, hole or tenon in ${name}`;
    case 'round-shape': return `${at} would be round-ended and stepped or tilted`;
    case 'flare-shape': return `${at} would be flared and stepped or round-ended`;
  }
}

/** The document rules (spec §7.1: `buttBiscuitPlan`'s, in loose-tenon words). */
export const looseOutsideDefinition = (name: string, definition: string) =>
  `${name}'s partner is outside ${definition}, so ${definition}'s other copies would get a mortise with no tenon — loose tenon the copies together or make this one unique.`;
export const looseLinkedDisagree = (names: readonly string[]) =>
  `${names.join(', ')} are linked, but their joints would give them different mortises — unlink them first.`;
/** Fu 959: a joint skipped because the SAME stored contact on another copy of its definition was skipped (`joint`, display words,
 *  `A – B`). Copies share their mortises, so one copy's joint there skips every copy's. Copy review fu 965 (the user's pick): "matching",
 *  since the two copies name the joint differently (Front left, Back left); no second "skipped" after `looseSkipped`'s; fu 933's
 *  Make unique remedy (a unique copy no longer shares the skipped twin's mortises). */
export const looseCopySkip = (joint: string) =>
  `the matching joint on another copy, ${joint}, was skipped, and a part's copies share their mortises (make this copy unique to join it)`;
/** Fu 849: an end-to-end joint skipped because `open`, linked to `part`, would show its mortise in an end nothing meets. */
export const looseOpenLinkedEnd = (part: string, open: string) =>
  `${part} and ${open} are linked, so ${open} would get an open mortise in an end nothing meets — unlink them first`;
export const looseLinkSplit = (names: readonly string[]) =>
  `${names.join(', ')} are linked, and not all of them would get the same mortises — select every one's joints or unlink first.`;

/** `a`, `a and b`, `a, b and c`. */
const listed = (xs: readonly string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
/** Joinery's loose build unlinked chosen Shape users (fu 905 r2 fix wave, spec A13): ONE note per build, the parts' flat display names
 *  in flat order. Copy review fu 973 (the user's pick: true when every user of the Shape is unlinked). */
export const looseUnlinked = (names: readonly string[]) =>
  `Unlinked ${listed(names)}, so each keeps its own joints.`;

/** A leaning part in an offered joint (spec §7.1, a whole-action refusal; Ruling 9: this action's own words). */
export const looseLeaning = (name: string) => `${name} leans — clear the lean before loose-tenoning its joints.`;

/** The existing feature a planned mortise would fault (spec §7.2, C11). */
export type LooseFeature = 'slot' | 'kerf' | 'biscuit slot' | 'tenon';

/** A planned mortise that ADDS a fault to an existing slot, kerf or tenon of its part (spec §7.2, C11; Ruling 11: named by the
 *  feature and the fault's kind, the feature decider's own word: a slot's `MiterSlotFault`, a face slot's, a rect tenon's
 *  `RectTenonFault`, a round tenon's `TenonFault` kind): `its mortise in Block's length min end would cut into the wood around a
 *  tenon in Block`. */
export function looseFeatureFaultReason(name: string, face: 'length' | 'width' | 'thickness', from: 'min' | 'max', feature: LooseFeature, fault: string): string {
  const at = `its mortise in ${name}'s ${face} ${from} ${FACE_NOUN[face]}`;
  const it = `a ${feature} in ${name}`;
  switch (fault) {
    case 'meets': return `${at} would meet ${it}`;
    case 'off-face': return `${at} would put ${it} off its face`;
    case 'breaks-out': return `${at} would make ${it} break out of the part`;
    case 'clear': case 'meets-feature': return `${at} would cut into the wood around ${it}`;
    default: return `${at} would leave ${it} faulted`;
  }
}

/** One skipped joint: `Skipped Top rail – Left stile: too short for a loose tenon.` */
const looseSkipped = (a: string, b: string, reason: string) => `Skipped ${a} – ${b}: ${reason}.`;

/** The doubled joints' tail (fu 902, spec §5.7, biscuits' words): ` in 2 rows` when every joint has two rows, `, N in 2 rows` when
 *  some do, else nothing. */
const rowsTail = (joints: number, doubled: number) => (doubled > 0 && doubled === joints ? ' in 2 rows' : doubled > 0 ? `, ${doubled} in 2 rows` : '');

/** The action's note (spec §7.3): `Loose-tenoned N joints.` (`Nothing loose-tenoned.` when every joint was skipped), with
 *  `rowsTail` for the `doubled` joints (fu 902) and, for joints the plan completed through linked parts (`extra`, fu 942 M3; draft,
 *  copy reviewed, fu 943), `, and N more through linked parts: A – B, …`; then one `looseSkipped` sentence per skip, in plan order. */
/** The joints a linked union completes (fu 942 M3; Again too, fu 941): `, and N more through linked parts: A – B, …`; '' when none. */
const moreTail = (extra: readonly (readonly [string, string])[]) =>
  (extra.length > 0 ? `, and ${extra.length} more through linked parts: ${extra.map(([a, b]) => `${a} – ${b}`).join(', ')}` : '');

export function looseTenonedNote(joints: number, skipped: readonly { a: string; b: string; reason: string }[], doubled = 0,
  extra: readonly (readonly [string, string])[] = []): string {
  const head = joints === 0 ? 'Nothing loose-tenoned.' : `Loose-tenoned ${joints} ${joints === 1 ? 'joint' : 'joints'}${rowsTail(joints, doubled)}${moreTail(extra)}.`;
  return [head, ...skipped.map((s) => looseSkipped(s.a, s.b, s.reason))].join(' ');
}

/*
 * ---- The Loose tenons section and a paired mortise (spec §7.2, §8; Task 7). Copy reviewed (fu 906). ----
 */

export const LOOSE_HEADING = 'Loose tenons';
export const LOOSE_BUTTON = 'Loose tenon the joints';
export const LOOSE_FIELD_TENON = 'Tenon';
export const LOOSE_SHOP_MADE = 'Shop-made';
/** The Tenon select's groups, one per joiner (fu 916): `dominoMachine`'s values, printed as the maker names the machines. */
export const LOOSE_GROUP_DF500 = 'DF 500';
export const LOOSE_GROUP_DF700 = 'DF 700';
export const LOOSE_FIELD_THICKNESS = 'Thickness';
export const LOOSE_FIELD_WIDTH = 'Width';
export const LOOSE_FIELD_DEPTH = 'Depth';
export const LOOSE_FIELD_COUNT = 'Count';
/** The Rows select (fu 902): biscuits' label and option words, one home (`biscuitText.ts`). */
export { BISCUIT_FIELD_ROWS as LOOSE_FIELD_ROWS, BISCUIT_ROWS_LABEL as LOOSE_ROWS_LABEL } from './biscuitText';
/** A typed Thickness, Width or Depth that is not a positive length. */
export const LOOSE_PARSE_LENGTH = 'Enter a length more than zero.';
/** The section's count of offered joints. */
export const looseJointsCount = (n: number) => `${n} butt ${n === 1 ? 'joint' : 'joints'}`;

/** A paired mortise's row in Properties (read-only; Remove only): `for a loose tenon into Left stile`; on a part whose mortise is
 *  paired only through a linked copy sharing its storage (`via`, fu 906 E): `for Bottom rail's loose tenon into Left stile (a linked
 *  copy)`. A picked tenon material (fu 900, C10) names its catalog label after the partner, with no article
 *  before it (fu 921: a label's sound is unknowable, `Oak`, `MDF`): `for a loose tenon into Left stile, in Maple`. */
export const looseMortiseRow = (partner: string, via?: string, material?: string) => {
  const into = material === undefined ? partner : `${partner}, in ${material}`;
  return via === undefined ? `for a loose tenon into ${into}` : `for ${via}'s loose tenon into ${into} (a linked copy)`;
};
/** The Loose tenons section's material select (fu 900, loose tenon material spec §5) and its first option. */
export const LOOSE_FIELD_MATERIAL = 'Tenon material';
/** The Mortise ends select (round-ended mortises spec §7, fu 898): square, as before, or round (a router bit's or a Domino's
 *  half-circle ends). A Domino shows Round, disabled. `Mortise ends`, not `Ends` (copy review fu 924): beside `Tenon` and `Tenon
 *  material` a bare `Ends` reads as the tenon's. */
export const LOOSE_FIELD_ENDS = 'Mortise ends';
export const LOOSE_ENDS_SQUARE = 'Square';
export const LOOSE_ENDS_ROUND = 'Round';
export const LOOSE_MATERIAL_SAME = 'Same as the part';
/** The store's refusal of an edit to a paired mortise (fu 906 H). */
export const LOOSE_MORTISE_LOCKED = 'This mortise is half of a loose tenon. To change it, remove it and loose-tenon the joint again.';

/** Buying's planing note for a loose tenon piece (fu 906 F, as `keyPlaneNote`): `Loose tenons, row 4: resaw or plane 3/4" stock
 *  to 1/4", grain along the tenon`. */
export const looseTenonPlaneNote = (name: string, stock: string, thickness: string, round = false) =>
  `${name}: resaw or plane ${stock} stock to ${thickness}, grain along the tenon${round ? LOOSE_ROUND_TAIL : ''}`;
/** A ROUND tenon's own Buying note (fu 898): appended to the planing note, or, when the stock is the tenon's thickness already, said
 *  alone (`looseTenonRoundNote`). Copy review fu 924: `round over` is the router's verb, and `a half-round` says how far (a radius of
 *  half the thickness, the mortise's half-circle ends) without printing a radius a fraction display could round. */
const LOOSE_ROUND_WORDS = 'round over both edges to a half-round';
const LOOSE_ROUND_TAIL = `; ${LOOSE_ROUND_WORDS}`;
export const looseTenonRoundNote = (name: string) => `${name}: ${LOOSE_ROUND_WORDS}`;

/**
 * The Plans key's line for ONE part's side of a loose-tenon joint (fu 904, loose tenon callouts spec §4.3; copy reviewed
 * 2026-12-01, fu 912): `Loose tenon, <n> mortise(s) <T> × <W>, <depth> deep`, the grammar of `Splined miter, 3 slots …`,
 * thickness first as every other mortise line reads (fu 912 A). `T` and `W` are the smaller and larger section sizes and `depth`
 * THIS part's mortise depth, all from the first member (a joint's members share one line, `partFeatures` splits any that differ).
 */
export function looseTenonKeyText(mortises: readonly Mortise[], units: Units, rows: 1 | 2 = 1): string {
  const f = (n: number) => formatLength(n, units);
  const m = mortises[0]!;
  return `Loose tenon, ${mortiseCount(mortises.length, rows, m.ends === 'round')} ${f(Math.min(m.long, m.short))} × ${f(Math.max(m.long, m.short))}, ${f(m.depth ?? 0)} deep`;
}

/** `N mortise(s)`, or with two rows (fu 902, spec §5.6, biscuits' grammar) `2 rows of <N/2> mortise(s)`. */
const mortiseCount = (n: number, rows: 1 | 2, round = false) => {
  const per = rows === 2 ? n / 2 : n;
  // Round ends (fu 898; a draft for the copy review): `round-ended mortise(s)`.
  const words = `${per} ${round ? 'round-ended ' : ''}${per === 1 ? 'mortise' : 'mortises'}`;
  return rows === 2 ? `2 rows of ${words}` : words;
};

/*
 * ---- Loose tenon the joints again, and Remove loose tenons (fu 901, loose tenon again spec §4–§6). Copy reviewed (fu 913). ----
 */

export const LOOSE_AGAIN_BUTTON = 'Loose tenon again';
export const LOOSE_REMOVE_BUTTON = 'Remove loose tenons';
export const LOOSE_AGAIN_NOTHING = 'Nothing to loose-tenon again: none of these joints has loose-tenon mortises.';
export const LOOSE_REMOVE_NOTHING = 'Nothing to remove: none of these parts has loose-tenon mortises.';
/** Appended to a kept joint's skip reason (spec §4 step 3, C3), only when the joint HAS a recognised loose pair: a contact Again
 *  reached through another joint's mortise in shared storage has no loose tenons to keep (fu 964 (a)). */
export const LOOSE_AGAIN_KEPT = ' — its old loose tenons are kept';
/** One old mortise in two joints (spec §4 step 2a, C8): parts `a` and `b` both meet one mortise in `part` (fu 913 E: biscuits' pattern). */
export const looseAgainShared = (a: string, b: string, part: string) =>
  `${a} and ${b} both meet the same mortise in ${part}. Remove it, then loose-tenon again.`;
/** Fu 941 (copy reviewed, fu 945): a joint Again KEEPS because its old mortise is one stored mortise with another joint's (linked
 *  parts, or a definition's copies) and the re-plan would change it; `part` is where that other joint uses it. `LOOSE_AGAIN_KEPT`
 *  follows. */
export const looseAgainSharesJoint = (part: string, a: string, b: string) =>
  `it shares a mortise with ${a} – ${b} through linked parts; select that joint too, or unlink ${part}`;
/** …the other joint is itself kept (so this one's mortise, which IS that joint's, stays too). Since fu 968 only a joint with a
 *  loose pair of its own is ever named here (a pairless kept job holds nothing). */
export const looseAgainSharesKept = (a: string, b: string) => `it shares a mortise with ${a} – ${b}, which stays as it is`;
/** …the shared mortise seats a cut tenon in `part`. */
export const looseAgainSharesTenon = (part: string, tenonPart: string) =>
  `it shares a mortise with ${tenonPart}'s tenon in ${part} through linked parts; unlink ${part} to change it`;
/** A written part sharing its mortises with an unselected part (spec §4 step 2, C9), both actions. */
export const looseAgainLinked = (part: string, other: string) => `${part} is linked to ${other}, which isn't selected — select it too.`;
export function looseAgainNote(joints: number, skipped: readonly { a: string; b: string; reason: string }[], doubled = 0,
  extra: readonly (readonly [string, string])[] = []): string {
  const head = joints === 0 ? 'Nothing loose-tenoned again.' : `Loose-tenoned ${joints} ${joints === 1 ? 'joint' : 'joints'} again${rowsTail(joints, doubled)}${moreTail(extra)}.`;
  return [head, ...skipped.map((s) => looseSkipped(s.a, s.b, s.reason))].join(' ');
}
export const looseRemovedNote = (mortises: number, joints: number) =>
  `Removed ${mortises} loose-tenon ${mortises === 1 ? 'mortise' : 'mortises'} from ${joints} ${joints === 1 ? 'joint' : 'joints'}.`;

/*
 * ---- The readers' Domino words (fu 899, Dominos spec §7): the Hardware list, the Plans key, Properties. ----
 */

/** The Hardware list's derived holder for a marked Domino type's count (inv 55, as `BISCUIT_JOINTS_HOLDER`). */
export const DOMINO_JOINTS_HOLDER = 'Domino joints';

/** The Materials dialog's note under a marked Domino type (Dominos spec §7, as `BISCUIT_TYPE_NOTE`): its count is read from the
 *  joints, never typed. Kept by the copy review (fu 915). */
export const DOMINO_TYPE_NOTE = 'Counted from the Domino joints';

/** The Plans key's line for ONE part's side of a Domino joint (spec §7), `looseTenonKeyText`'s grammar with the size named in place
 *  of the section and the depth (copy review fu 915 C: the size sets the cutter and the plunge): `Domino 5 × 30, <n> mortise(s)`.
 *  The size from the first member: the joint's kind is decided by `dominoOf` (`slotJointKeys.ts`), which confirmed every member
 *  carries it. */
export function dominoKeyText(mortises: readonly Mortise[], rows: 1 | 2 = 1): string {
  return `${dominoName(mortises[0]!.domino!)}, ${mortiseCount(mortises.length, rows)}`;
}

/** A paired Domino mortise's row in Properties (read-only; Remove only), `looseMortiseRow`'s shape: `for a Domino 5 × 30 into Left
 *  stile`; paired only through a linked copy sharing its storage (`via`): `for Bottom rail's Domino 5 × 30 into Left stile (a linked
 *  copy)`. A picked material (fu 900) names it as `looseMortiseRow` does (fu 921): `for a Domino 5 × 30 into Left stile, in Maple`. */
export const dominoMortiseRow = (size: DominoSize, partner: string, via?: string, material?: string) => {
  const into = material === undefined ? partner : `${partner}, in ${material}`;
  return via === undefined ? `for a ${dominoName(size)} into ${into}` : `for ${via}'s ${dominoName(size)} into ${into} (a linked copy)`;
};
/** An unpaired Domino mortise's row (read-only, C5; copy review fu 915 D, `dominoMortiseRow`'s shape): `for a Domino 5 × 30 (its
 *  other half is gone)`. */
export const dominoUnpairedRow = (size: DominoSize) => `for a ${dominoName(size)} (its other half is gone)`;
/** The store's refusal of an edit to a Domino mortise that is not paired (a paired one says `LOOSE_MORTISE_LOCKED`; C5). */
export const DOMINO_MORTISE_LOCKED = 'This mortise is cut for a Domino. To change it, remove it and loose-tenon the joint again.';
