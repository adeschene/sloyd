import { isSheetGood, type SheetStock } from './types';
import { catalogOf, type MaterialCatalog } from './materials';
import type { BandType, BiscuitSlot, Board, Cut, Grain, Region, FlatDocument } from './types';
import type { FacePlace } from './biscuitSlots';
import type { BiscuitSlotFault } from './biscuitSlotFaults';
import { undercutWords } from './slidingDovetailText';
import { cutKeysOf, pocketCells, cutShape, cutsThatRemoveStock } from './cuts';
import type { CutShape } from './cuts';
import { angleCutValues, angleCutsThatRemoveStock } from './angleCuts';
import { angleLine, shortPointLine } from './angleText';
import { camPairLine, holeLine } from './holeText';
import { camPairRows } from './camBolt';
import { holeRowValues } from './holes';
import { curveLines } from './curveText';
import { curveValues } from './curves';
import { boxJointMisfits, boxJointOrphans, fingerSets, type FingerSet } from './boxJoints';
import { printedFingerSets } from './fingerCornerKeys';
import { boxJointMisfitWarning, boxJointOrphanWarning, fingerSetLine } from './boxJointText';
import { findTenons } from './tenons';
import type { Tenon } from './tenons';
import { buildDiagrams, stripDiagrams } from './diagram';
import type { DiagramView } from './diagram';
import { buildNesting, grainFootprint } from './nesting';
import { glueStrips, glueUpStrips, stockFace, type GlueAllowances } from './glueStrips';
import type { Nesting } from './nesting';
import { ceilToTick, formatLength, formatSize, type Units } from '../units/length';
import { nominalName } from '../units/nominal';
import { approxWeight, formatBoardFeet, formatSquareFeet, formatWeight } from '../units/quantity';
import { coreWeight, fillDelta, jointFills, stripWeight, weightOf, withHardware, type WeightSummary } from './weight';
import { geometryBoard, profileValues, sweptProfiles } from './profiles';
import { bandSignature, stripBoard, strips } from './banding';
import { cutSize, proudCutStock, proudEnds } from './proud';
import { proudLine } from './proudText';
import type { Strip } from './banding';
import { bandLine } from './bandText';
import { tenonLine as roundTenonLine } from './tenonText';
import { hasTenons, tenonsOf, tenonValues } from './roundTenons';
import { hasRectTenons, rectTenonsOf, rectTenonValues } from './rectTenons';
import { hasMortises, mortisesOf, mortiseValues } from './mortises';
import { rectTenonLine, mortiseLine, verticalWordsOf } from './rectTenonText';
import { squareSpan } from './curves';
import { dovetailLine, dovetailMisfitWarning, dovetailOrphanWarning } from './dovetailText';
import { dovetailMisfits, dovetailOrphans } from './dovetails';
import { dovetailsOf, dovetailValues, hasDovetails } from './dovetailModel';
import { dovetailBenches } from './dovetailBench';
import type { DovetailBench } from './dovetailBench';
import { hasMiterSlots, miterSlotsOf, miterSlotValues } from './miterSlots';
import { ceilToGrid, splineJoints, splineOf } from './splines';
import { miterSlotCutLines, splinePieceName, splineRowLine } from './splineText';
import { hasMiterKeys, miterKeysOf, miterKeyValues } from './miterKeys';
import { keyJoints, keyOf as keyBlankOf } from './keyedMiters';
import { keyPieceName, keyRowLine, miterKeyCutLines } from './keyText';
import { dominoOf, hasLooseCandidates, looseTenonJoints, looseTenonOf, type LooseJoint, type LooseTenon } from './looseTenons';
import { looseTenonPieceName, looseTenonRowLine } from './looseTenonText';
import { hasWedges, wedgesOf } from './wedges';
import { wedgePieceName, wedgeRowLine } from './wedgeText';
import { hasPins, pegsOf } from './pegs';
import { hasPlugs, plugsOf, type Plug } from './plugs';
import { plugRowLine } from './plugText';
import { pegPieceName, pegRowLine } from './pegText';
import { biscuitSlotsOf, biscuitSlotValues, faceSlotPlace, hasBiscuitSlots } from './biscuitSlots';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { faceBiscuitCutLine } from './biscuitText';

/**
 * One row of the cut list: every part that is cut from the same stock, in the
 * same way, collapsed together.
 *
 * The exact numbers are the FIRST such part's — two parts collapse when they
 * print identically, not when they are equal, so a row's exact values are a
 * representative rather than a shared truth. They exist for sorting and for
 * tests; `dims` is what the user sees, and it is derived from the same
 * representative, so screen and key can never disagree.
 */
export interface CutListRow {
  /** The identity string this row was grouped by. Stable, and the React key. */
  key: string;
  qty: number;
  /** 1-based position in display order across every group (plans balloons spec §2): the ONE row number, printed on
   *  the cut list and on the Plans sheet's balloons. Assigned once, after the sort below; never stored. */
  number: number;
  /** The ids of the row's boards, in document order (`flatDocument` ids, which are `worldParts` ids). [] on a strip row. */
  boardIds: string[];
  /** A strip row's strip ids (edge banding spec §4.2), so a board layout labels a strip with its number; [] on a part row. */
  stripIds: string[];
  /** Board names, in document order. Unique per invariant 8. */
  names: string[];
  length: number;
  width: number;
  thickness: number;
  grain: Grain;
  /** e.g. `24" × 3-1/2"`, already formatted. */
  dims: string;
  /**
   * The nominal name (`2×4`) when the material is sold in nominal sizes and EVERY board on the row is that section
   * (exactly in imperial; reading the same whole mm in metric, fu 354 — `nominalName`); null otherwise (custom materials spec §5.3). Not the representative's: a row collapses boards that PRINT
   * alike, and naming them all after the first would round what is machined (invariant 18).
   */
  nominal: string | null;
  /** One line per cut and per angle cut, then the short point when mitered; already formatted. Empty for a row with no joinery. */
  setup: string[];
  /**
   * The same cuts, drawn. Always populated — a cut-free row carries its one
   * broad-face view, because the sheet's "all parts" setting renders it.
   *
   * Making this conditional would push a VIEW decision down into the
   * derivation and give the panel two shapes to handle, for no saving: the
   * work is a handful of rectangles per board.
   *
   * Representative, exactly as `setup` is: these are the first board's cuts.
   * Every number is right for every part in the row (`cutSignature` is exact);
   * only `kind` carries follow-up 55a's caveat, identically to the printed
   * word.
   */
  diagrams: DiagramView[];
  /**
   * The dovetail bench drawings (dovetails spec §5.2): present ONLY on a row whose representative has a fault-free TAILS
   * dovetail (`dovetailBenches`), absent — never `[]` — otherwise, so a dovetail-free row keeps its shape byte for byte.
   * Representative, as `setup` is: the row key carries every dovetail exactly (`dovetailSignature`).
   */
  benches?: DovetailBench[];
  /**
   * Raw accumulated inches of stock this row consumes: CUBIC inches for solid
   * lumber, SQUARE inches for sheet goods. Quantity is already included.
   *
   * THE ONE NUMBER ON THIS ROW THAT IS NOT THE REPRESENTATIVE'S. Every other
   * dimension here is the first board's (see this interface's own doc comment
   * and follow-up 55); this is summed from every board's exact dimensions as
   * the grouping loop visits it. The distinction is not pedantic: a printed
   * dimension's rounding error is invisible because every board on the row
   * prints the same string, but a SUM multiplies that error by `qty` and then
   * again across the group. Two boards 0.02" apart are one row correctly, and
   * are not the same purchase.
   *
   * The visible consequence, which is intended: this may not equal `qty` times
   * the dimensions printed beside it. The printed dimensions are rounded; this
   * is not.
   */
  stockInches: number;
  /** `stockInches` formatted with its unit, e.g. `1.38 bd ft`. */
  stock: string;
}

export interface CutListGroup {
  /** A built-in MATERIALS key or a custom material id. */
  material: string;
  /**
   * Exact inches — but the FIRST board's, exactly as `CutListRow`'s numbers
   * are: a group collapsed because its parts' thicknesses print identically,
   * not because they are equal. Representative, not consensus; do not compare
   * two groups' thicknesses for equality. `label` is what the user sees.
   */
  thickness: number;
  /** e.g. `Pine — 3/4"` */
  label: string;
  rows: CutListRow[];
  /**
   * The sum of this group's rows' `stockInches`, in the same unit — cubic
   * inches for solid lumber, square inches for sheet goods. A group is one
   * material, and `isSheetGood` is a fact about the material, so a group is
   * uniform in unit and never has to choose.
   */
  stockInches: number;
  /** `stockInches` formatted with its unit, e.g. `2.05 bd ft`. */
  stock: string;
  /**
   * Pounds of the wood this group's parts and strips keep (weight spec §5.1), summed in the same visits as `stockInches`,
   * from each board's own wood; null when the group's material has no density (a group is one material: all or nothing).
   */
  pounds: number | null;
  /** `12 lb` or `no density`, printed under `stock` in the same right-aligned column. */
  weight: string;
  /**
   * How this group's parts lay out on full sheets — present exactly when
   * `isSheetGood(material)`, absent otherwise, so the panel's existing
   * is-this-sheet-goods branch is the only condition it needs.
   *
   * Built from this group's BOARDS, not its rows: a row is representative and
   * a layout built from rounded dimensions can overflow a real sheet. See
   * buildNesting's own comment.
   */
  nesting?: Nesting;
  /** The sheet this group nests on — present exactly when `nesting` is (custom materials spec §3). */
  sheet?: SheetStock;
}

/**
 * One row of the Splines block (splined miters spec §6): every spline of one (material, long, width, short, through), EXACT (inv
 * 18: a spline is machined, so two sizes 1e-6 apart are two rows even when they print alike; a through spline's `long` is its
 * blank, rounded UP once by `splineOf`, through splines spec §5.1, C9). Not a part: derived from the spline
 * joints (`splineJoints`, `splineOf`), never stored. Numbered after the cut list's last row, so a Buying layout labels a
 * spline piece with the number printed here (one series).
 */
export interface SplineRow {
  key: string;
  number: number;
  qty: number;
  long: number;
  /** Across the joint: `sa.depth + sb.depth`, exact. */
  width: number;
  /** The kerf: the spline's thickness. */
  short: number;
  material: string;
  /** `4 × 1-1/2" × 3/4" × 1/8", Pine, grain across the joint` (`splineRowLine`; a through spline's adds `, trim flush`). */
  line: string;
  /** The row's pieces' ids (`CutListSplines.pieces`), in joint order. */
  pieceIds: string[];
}

/** The Splines block: its rows, and every spline as a plain solid PIECE (a `Board`, never a document part) for Buying to pack. A
 *  piece is `long` × `width` × `short` with its grain along `width` (across the joint, `grain: 'width'`), so `grainFootprint`
 *  lays the across-the-joint size along the stock. A THROUGH piece's length is its blank rounded UP to the display tick
 *  (`ceilToTick`, C9: a blank never reads short); the row's `long` stays exact. */
export interface CutListSplines { rows: SplineRow[]; pieces: Board[] }

/**
 * One row of the Keys block (keyed miters spec §6, C6): every key of one (material, base, height, kerf), EXACT (inv 18). Not a
 * part: derived from the key joints (`keyJoints`, `keyOf`), never stored. `base` × `height` is the key's BLANK, already rounded
 * UP to the grid by `keyOf`. Numbered after the Splines block's rows (one series), so a Buying layout labels a key piece with
 * the number printed here.
 */
export interface KeyRow {
  key: string;
  number: number;
  qty: number;
  /** The blank across the joint: the triangle's base, rounded UP. */
  base: number;
  /** The blank along the joint: the key's height (the kerf's depth), rounded UP. */
  height: number;
  /** The kerf: the key's thickness. */
  kerf: number;
  material: string;
  /** `4 × 1" × 1/2" × 1/8", Pine, cut to a triangle, trim flush` (`keyRowLine`). */
  line: string;
  /** The row's pieces' ids (`CutListKeys.pieces`), in joint order. */
  pieceIds: string[];
}

/** The Keys block: its rows, and every key blank as a plain solid PIECE (a `Board`, never a document part) for Buying to pack. */
export interface CutListKeys { rows: KeyRow[]; pieces: Board[] }

/**
 * One row of the Loose tenons block (loose tenons spec §5, fu 674): every loose tenon of one (material, BLANK length, width,
 * thickness), the width and thickness EXACT (inv 18), the length the rounded blank (Ruling 7: grouped as `keysOf` groups keys,
 * so two tenons with one blank are one row, never two identical lines). Not a part: derived from the loose joints (`looseTenonJoints`, `looseTenonOf`),
 * never stored. `length` is the BLANK, `hA + hB` rounded UP to the grid (`keyOf`'s rule: never short); `width` and `thickness`
 * are the mortise's section, exact. Numbered after the Keys block's rows (one series). Module-private (like
 * `CutListLooseTenons`): nothing outside reads the type by name (Ruling 1, `exports.test.ts`); readers go through `CutList`.
 */
interface LooseTenonRow {
  key: string;
  number: number;
  qty: number;
  length: number;
  width: number;
  thickness: number;
  material: string;
  /** `4 × 2" × 2" × 1/4", Pine, loose tenons` (`looseTenonRowLine`). */
  line: string;
  /** The row's pieces' ids (`CutListLooseTenons.pieces`), in joint order. */
  pieceIds: string[];
  /** Present (and `true`) only on a row of ROUND tenons (fu 898, `LooseTenon.round`): its edges are rounded over full. */
  round?: true;
}

/** The Loose tenons block: its rows, and every tenon as a plain solid PIECE (a `Board`, never a document part) for Buying to
 *  pack, `length` × `width` × `thickness`, grain along its length. */
interface CutListLooseTenons { rows: LooseTenonRow[]; pieces: Board[] }

/** One row of the Wedges block (fu 751): wedges of one exact blank, `length` × `width` × `thickness` (the fat end). */
interface WedgeRow {
  key: string;
  number: number;
  qty: number;
  /** The blank's length, already rounded UP to the grid (`wedgesOf`). */
  length: number;
  width: number;
  thickness: number;
  material: string;
  /** e.g. `2 × 2" × 1/2" × 3/16", Oak, cut to a wedge, trim flush` (`wedgeRowLine`). */
  line: string;
  /** The row's pieces' ids (`CutListWedges.pieces`), in wedge order. */
  pieceIds: string[];
}

/** The Wedges block (fu 751): its rows, and every wedge as a plain solid PIECE (a `Board`, never a document part) for Buying
 *  to pack, `length` × `width` × `thickness`, grain along its length. */
interface CutListWedges { rows: WedgeRow[]; pieces: Board[] }

/** One row of the Pegs block (fu 1057): drawbore pegs of one exact blank, `length` × `section` × `section`, plating to `diameter`. */
interface PegRow {
  key: string;
  number: number;
  qty: number;
  /** The blank's length, already rounded UP to the grid (`pegsOf`). */
  length: number;
  section: number;
  diameter: number;
  material: string;
  /** e.g. `1 × 2-1/2" × 5/16" × 5/16", Pine, drive through a 1/4" dowel plate, point one end` (`pegRowLine`). */
  line: string;
  /** The row's pieces' ids (`CutListPegs.pieces`), in peg order. */
  pieceIds: string[];
}

/** The Pegs block (fu 1057): its rows, and every peg as a plain solid PIECE (a `Board`, never a document part) for Buying to
 *  pack, `length` × `section` × `section`, grain along its length. */
interface CutListPegs { rows: PegRow[]; pieces: Board[] }

/** One row of the Plugs block (fu 573): plugs of one exact blank, `diameter` × `length`. */
interface PlugRow {
  key: string;
  number: number;
  qty: number;
  diameter: number;
  /** The blank's length, already rounded UP to the grid (`plugsOf`). */
  length: number;
  material: string;
  /** e.g. `12 × 3/8" dia × 1/2" long, Walnut, cut with a 3/8" plug cutter; glue in with the grain matched, trim flush` (`plugRowLine`). */
  line: string;
}

/** The Plugs block (fu 573): its rows only. Plugs are NOT packed in Buying (plugs spec §4: cut from offcuts), so no pieces. */
interface CutListPlugs { rows: PlugRow[] }

export interface CutList {
  groups: CutListGroup[];
  /**
   * The Splines block (splined miters spec §6): present ONLY when the document has a spline joint, absent — never `[]` or
   * `undefined` — otherwise, so a slot-free cut list keeps its shape byte for byte (G5). Not in `groups`: neither weighed (C7)
   * nor nested with the parts.
   */
  splines?: CutListSplines;
  /** The Keys block (keyed miters spec §6): present ONLY when the document has a key joint, absent otherwise (G5); not weighed
   *  here (the key's weight is its kerfs' fills, `jointFills`) nor nested with the parts. */
  keys?: CutListKeys;
  /** The Loose tenons block (loose tenons spec §5): present ONLY when the document has a loose tenon joint, absent — never `[]`
   *  or `undefined` — otherwise (G5); not weighed here (the tenon's weight is its mortises' fills, `jointFills`) nor nested with
   *  the parts. */
  looseTenons?: CutListLooseTenons;
  /** The Wedges block (fu 751): present ONLY when the document has a BUILT wedged rect tenon, absent — never `[]` or `undefined`
   *  — otherwise (G5); not weighed here nor nested with the parts. */
  wedges?: CutListWedges;
  /** The Pegs block (fu 1057): present ONLY when the document has a DRAWBORED joint, absent — never `[]` or `undefined` — otherwise;
   *  not weighed (a pin never enters a body, inv 50) nor nested with the parts. */
  pegs?: CutListPegs;
  /** The Plugs block (fu 573): present ONLY when the document has a plugged counterbore, absent — never `[]` or `undefined` —
   *  otherwise; not weighed (holes are ignored in weight) nor nested with the parts, nor packed in Buying. */
  plugs?: CutListPlugs;
  /** The stale-dovetail warning (fu 514): the whole sentence, naming each part whose dovetail no longer fits its partner. ABSENT
   *  (never '' or undefined) when every dovetail fits; rows, keys, setup lines and benches are untouched by it. */
  dovetailMisfits?: string;
  /** The stale-box-joint warning (fu 980; `boxJointMisfits`): the whole sentence, naming each part whose finger set no longer fits
   *  its partner. ABSENT (never '' or undefined) when every box joint fits; rows, row keys, setup lines and diagrams are untouched. */
  boxJointMisfits?: string;
  /** The orphaned-joint warnings (fu 979; `dovetailOrphans`, `boxJointOrphans`): the whole sentence, naming each part with a joint
   *  nothing meets. Each ABSENT (never '' or undefined) when every joint is met; nothing else on the sheet changes. */
  dovetailOrphans?: string;
  boxJointOrphans?: string;
  /** The piece's weighed WOOD, pounds: exactly the sum of the groups' non-null `pounds` (weight spec §4.3; the project line adds
   *  the hardware term, fu 522). */
  pounds: number;
  /** `Weight: about 47 lb`, partial or not known (weight spec §5.1); null when the document has no parts. */
  weight: string | null;
  /** Sheet notes (edge banding spec §4.1); [] when nothing is banded. */
  notes: string[];
}

/**
 * The joinery half of a row's identity — EXACT, deliberately unlike the
 * dimensions.
 *
 * A stock dimension rounded to the precision you cut to costs you nothing; you
 * were going to cut to that precision anyway. A dado LOCATION rounded the same
 * way costs you the joint: two dados 1/32" apart are two different setups, and
 * a merged row would print one offset and be quietly wrong about the other
 * part. Being too strict splits a row, which is visible and harmless; being too
 * loose prints a wrong measurement, which is neither.
 *
 * This is not the float-equality hazard that made `cutLabel` wrong 2.8% of the
 * time — that compared a SUBTRACTION RESULT against a bound. These are stored
 * values compared to stored values, and two cuts entered as the same number are
 * the same number.
 *
 * Sorting is what makes it order-independent: the same two dados added in
 * either order produce the same signature. `id` is excluded — it is identity,
 * not geometry.
 */
function cutSignature(cuts: Cut[]): string {
  return cuts
    .map((c) => cutKeysOf(c).map((k) => String(c[k])).join(':'))
    .sort()
    .join(';');
}

/**
 * The setup line's tail: one stop for each CLOSED end of the cut's run axis,
 * or '' (cut-lines spec §2.2). An end with no stock in the gap — the board's
 * edge, or another cut's opening — is open and prints nothing, so a dado,
 * groove or rabbet, which runs through, can never carry a stop.
 */
function stopClause(s: CutShape, f: (n: number) => string): string {
  if (s.stopMin !== null && s.stopMax !== null) {
    return `, stopped ${f(s.stopMin)} short of the min end and ${f(s.stopMax)} short of the max end`;
  }
  if (s.stopMin !== null) return `, stopped ${f(s.stopMin)} short of the min end`;
  if (s.stopMax !== null) return `, stopped ${f(s.stopMax)} short of the max end`;
  return '';
}

/**
 * One cut as a line you can read at the bench, written from its SHAPE
 * (`cutShape`), never its stored fields: one pocket can be stored two ways,
 * and the line must not depend on which (follow-up 192). The drawing beside it
 * formats the same `CutShape` (diagram.ts), which is what keeps the two in
 * agreement.
 *
 * Takes the board, not just the cut, because the shape depends on the board's
 * dimensions and its other cuts. That is why setup lines are built during
 * grouping, while the board is in hand.
 */
function setupLine(board: Board, cut: Cut, units: Units, solids: Region[]): string {
  const f = (n: number) => formatLength(n, units);
  const s = cutShape(board, cut, solids);
  return (
    `${f(s.at[1] - s.at[0])} ${s.word}, ${f(cut.depth)} deep${cut.undercut === undefined ? '' : `, ${undercutWords(cut.undercut)}`} — ` +
    `into the ${cut.face} face (${cut.from} side), ` +
    `${f(s.at[0])} from the ${s.pos} min end, running across the ${s.run}` +
    stopClause(s, f)
  );
}

/** A tenon as one bench line (fu 180): it replaces the shoulder cuts it is made of. */
function tenonLine(t: Tenon, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  return `${f(t.length)} tenon, ${f(t.thickness)} thick × ${f(t.width)} wide — at the length ${t.end} end`;
}

const deg = (r: number) => `${Number(((r * 180) / Math.PI).toFixed(1))}°`;
/** A strip's bench line (spec §4.2): trim flush, then its mitred ends, each its own angle. */
function stripSetup(s: Strip): string {
  const m = s.ends.filter((e) => e.mitre !== null).map((e) => e.mitre!);
  if (m.length === 0) return 'Trim flush';
  if (m.length === 1) return `Trim flush; mitre one end ${deg(m[0]!)}`;
  return Math.abs(m[0]! - m[1]!) <= 1e-12 ? `Trim flush; mitre both ends ${deg(m[0]!)}` : `Trim flush; mitre ends ${deg(m[0]!)} and ${deg(m[1]!)}`;
}
/** A strip row's identity tail: its ends, exact (a square and a mitred strip of one cut size are two setups). */
const endsKey = (s: Strip) => s.ends.map((e) => (e.mitre === null ? 'sq' : String(e.mitre))).join(',');

/** Setup lines: one per finger set, then one per DOVETAIL (dovetails spec §5.1, every stored one, faulted or not, in canonical
 *  order: after the finger sets, before the square tenons — a corner joint's lines together, the controller's call); one per
 *  tenon (where its first cut stood), the rest one per cut, unchanged; then one per ROUND tenon (round tenons spec §8, every
 *  stored one), before the angle-cut lines; the band line last. */
function setupLines(board: Board, units: Units, types: readonly BandType[], vertical = true, printed: FingerSet[] | null = null, proud = 0): string[] {
  // Box joints (spec §5.2): finger sets are claimed FIRST, so no notch of one reaches the tenon finder or the per-cut loop;
  // one line per set, before the tenon lines. A board with none is untouched (`fingerSets` is empty, `board` the same object).
  const sets = fingerSets(board);
  const claimed = new Set(sets.flatMap((s) => s.cutIds));
  const rest = claimed.size === 0 ? board : { ...board, cuts: board.cuts.filter((c) => !claimed.has(c.id)) };
  const tenons = findTenons(rest);
  const owner = new Map(tenons.flatMap((t) => t.cutIds.map((id) => [id, t] as const)));
  const done = new Set<Tenon>();
  // The words come from the printed (paired) sets when the row agrees (PR-3); the claim above stays on `fingerSets`' cutIds.
  // Proud ends (fu 487/499, inv 72): at a proud end the joint line prints the depth to CUT (the finished depth plus the allowance),
  // and one proud line follows the joint lines. With the allowance at 0, `ends` is empty and every line is byte for byte as before.
  const ends = proud > 0 ? proudEnds(board) : [];
  const deeper = (dim: string, end: string) => (ends.some((e) => e.dim === dim && e.end === end) ? proud : 0);
  const lines: string[] = (printed ?? sets).map((s) => fingerSetLine({ ...s, depth: s.depth + deeper(s.dim, s.end) }, units));
  // Dovetails: a dovetail-free board adds nothing (`dovetailsOf` is empty).
  for (const d of dovetailsOf(board)) lines.push(dovetailLine(board, d.lap === undefined ? { ...d, depth: d.depth + deeper(d.dim, d.end) } : d, units));
  if (ends.length > 0) lines.push(proudLine(ends, proud, units));
  const solids = pocketCells(board);
  for (const cut of cutsThatRemoveStock(rest)) {
    const t = owner.get(cut.id);
    if (!t) { lines.push(setupLine(board, cut, units, solids)); continue; }
    if (!done.has(t)) { done.add(t); lines.push(tenonLine(t, units)); }
  }
  for (const t of tenonsOf(board)) lines.push(roundTenonLine(board, t, units));
  for (const t of rectTenonsOf(board)) lines.push(rectTenonLine(board, t, units, vertical));
  for (const c of angleCutsThatRemoveStock(board)) lines.push(angleLine(board, c, units));
  const short = shortPointLine(board, units);
  if (short) lines.push(short);
  // A WHOLE cam-and-bolt pair is one line at the cam's place; its bolt row prints nothing of its own.
  const pairs = new Map(camPairRows(board).map((p) => [p.cam.id, p] as const));
  const bolts = new Set([...pairs.values()].map((p) => p.bolt.id));
  for (const r of board.holes) {
    const p = pairs.get(r.id);
    if (p) lines.push(camPairLine(board, p.cam, p.bolt, units));
    else if (!bolts.has(r.id)) lines.push(holeLine(board, r, units));
  }
  // Mortises (apron tenons spec §5.3): after the holes, judged with the document's band types.
  for (const m of mortisesOf(board)) lines.push(mortiseLine(board, m, units, types, vertical));
  // Miter slots (splined miters spec §6): after the mortises, every stored one, faulted or not, in canonical order.
  lines.push(...miterSlotCutLines(board, miterSlotsOf(board), units, types));
  // Face biscuit slots (butt biscuits spec §9): after the miter slots; a face-slot-free board adds nothing (G5).
  if (hasBiscuitSlots(board)) lines.push(...faceSlotCutLines(board, units, types));
  // Miter key kerfs (keyed miters spec §6): after the slots, equal kerfs at one end as one `N keys` line; key-free adds none.
  lines.push(...miterKeyCutLines(board, units, types));
  lines.push(...curveLines(board, units));
  const band = bandLine(board, types, units);
  if (band) lines.push(band);
  return lines;
}

/** A part's face slots as bench lines (butt biscuits spec §9, inv 18): one line per group, the group being every
 *  `BISCUIT_SLOT_FIELDS` field EXACTLY but `station` (`biscuitSlotValues` with the station blanked) plus the slot's kept faults
 *  (`biscuitSlotFaults`), in first-appearance order; the group's slots sit at different stations along one run, so the line prints
 *  every centre (`faceBiscuitCutLine`) and nothing machined is hidden or rounded into another. */
function faceSlotCutLines(board: Board, units: Units, types: readonly BandType[]): string[] {
  const groups = new Map<string, { slot: BiscuitSlot; places: FacePlace[]; faults: BiscuitSlotFault[] }>();
  for (const s of biscuitSlotsOf(board)) {
    const faults = biscuitSlotFaults(board, s, types);
    const k = `${biscuitSlotValues({ ...s, station: 0 })}|${faults.join(',')}`;
    const g = groups.get(k);
    if (g) g.places.push(faceSlotPlace(board, s));
    else groups.set(k, { slot: s, places: [faceSlotPlace(board, s)], faults });
  }
  return [...groups.values()].map((g) => faceBiscuitCutLine(g.slot, g.places, g.faults, units));
}

/** The angle-cut half of a row's identity: EXACT and order-independent, like cutSignature, `kind` included (spec §4.2). */
function angleSignature(board: Board): string {
  return angleCutsThatRemoveStock(board).map((c) => angleCutValues(c).join(':')).sort().join(';');
}

/** The hole half of a row's identity: EXACT and order-independent, ids ignored (holes spec §4.2). */
function holeSignature(board: Board): string {
  return board.holes.map((r) => holeRowValues(r).join(':')).sort().join(';');
}

/** The curve half of a row's identity: EXACT and order-independent, ids ignored (curves spec §4.2). */
function curveSignature(board: Board): string {
  board = geometryBoard(board);
  // A round tenon's view curves (`squareSpan`) are its drawing, not a curve cut: the tenon is keyed by `tenonSignature`.
  const curves = board.curves.filter((c) => !squareSpan(c)).map(curveValues).sort().join(';');
  // Swept profiles (profile runs b1), the same rule: exact, sorted, ids ignored; appended only when the view holds one.
  const swept = sweptProfiles(board);
  return swept.length === 0 ? curves : `${curves}|${swept.map(profileValues).sort().join(';')}`;
}

/** The round-tenon half of a row's identity (round tenons spec §8): EXACT and order-independent, ids ignored, over the
 *  STORED tenons (a faulted one is kept and still cut differently). Self-identifying (`tenons:` and `:` inside an entry, as
 *  holeSignature joins), since it and the band signature are both optional trailing fields of a `|`-joined key. */
function tenonSignature(board: Board): string {
  return `tenons:${tenonsOf(board).map((t) => tenonValues(t).split('|').join(':')).sort().join(';')}`;
}

/** The rectangular-tenon half of a row's identity (apron tenons spec §5.3, inv 40): `RECT_TENON_FIELDS`, ids ignored, exact,
 *  order-independent, self-identifying like `tenonSignature`. */
export function rectTenonSignature(board: Board): string {
  return `rectTenons:${rectTenonsOf(board).map((t) => rectTenonValues(t).split('|').join(':')).sort().join(';')}`;
}

/** The mortise half of a row's identity (`MORTISE_FIELDS`, ids ignored), as `rectTenonSignature`. */
export function mortiseSignature(board: Board): string {
  return `mortises:${mortisesOf(board).map((m) => mortiseValues(m).split('|').join(':')).sort().join(';')}`;
}

/** The dovetail half of a row's identity (dovetails spec §5.1): EXACT and order-independent over the STORED dovetails
 *  (`DOVETAIL_FIELDS`, ids ignored; a faulted one is kept and still printed), self-identifying like `tenonSignature`. */
function dovetailSignature(board: Board): string {
  return `dovetails:${dovetailsOf(board).map((d) => dovetailValues(d).split('|').join(':')).sort().join(';')}`;
}

/** The miter-slot half of a row's identity (splined miters spec §6, inv 40): `MITER_SLOT_FIELDS` (`miterSlotValues`), ids
 *  ignored, exact, order-independent (a multiset), self-identifying like `tenonSignature`. */
function slotRowSignature(board: Board): string {
  return `miterSlots:${miterSlotsOf(board).map((s) => miterSlotValues(s).split('|').join(':')).sort().join(';')}`;
}

/** The miter-key half of a row's identity (keyed miters spec §6, inv 40): `MITER_KEY_FIELDS` (`miterKeyValues`), ids ignored,
 *  exact, order-independent (a multiset), self-identifying like `slotRowSignature`. */
function keyRowSignature(board: Board): string {
  return `miterKeys:${miterKeysOf(board).map((k) => miterKeyValues(k).split('|').join(':')).sort().join(';')}`;
}

/** The face-biscuit-slot half of a row's identity (butt biscuits spec §9, inv 40): `BISCUIT_SLOT_FIELDS` (`biscuitSlotValues`),
 *  ids ignored, exact, order-independent (a multiset), self-identifying like `slotRowSignature`. */
function faceSlotRowSignature(board: Board): string {
  return `biscuitSlots:${biscuitSlotsOf(board).map((s) => biscuitSlotValues(s).split('|').join(':')).sort().join(';')}`;
}

/**
 * What makes two parts one row.
 *
 * Every NUMBER goes through `formatLength` at the document's precision, and
 * every ENUM goes in verbatim; the fields are joined with `|`, a character
 * `formatLength` never emits (its output is digits, `-`, `/` and `"`) and no
 * enum contains. So the tolerance rule is not a comparison that could disagree
 * with the screen — two rows that print identically ARE one row, by
 * construction, and no float is ever compared for equality.
 *
 * One exception, and it is on the screen: the dado/rabbet WORD in a setup line
 * is not built from this key at all. See the note at `setup:` in
 * `buildCutList` and follow-up 55a — every number agrees with the key; the
 * noun is the representative board's.
 *
 * `position`, `rotation` and `posture` are absent deliberately: they say where
 * a part sits in the model, not how it is cut from stock. Posture may be omitted
 * because every posture has one hand since v12 (fu 215): the same stored cut is
 * the same physical cut in any posture. `grain` IS present —
 * a part whose fibres run along its width is laid out on the board differently
 * from one running along its length, so collapsing those would produce a row
 * you cannot cut as a batch.
 */
/**
 * A cut's nominal section name, taken from the footprint Buying uses (`grainFootprint`; decision D13, code review R12 N2), so
 * the tag and Buying cannot disagree: the thickness × the extent ACROSS the grain (the width, or the LENGTH when the grain
 * runs across). End grain has no such section (Buying refuses to price it): null.
 */
function sectionName(cut: Board, units: Units): string | null {
  return cut.grain === 'thickness' ? null : nominalName(cut.thickness, grainFootprint(cut).h, units);
}

/** A board's GROUP: material and displayed thickness. The row key BEGINS with these, so a group can never hold a board its
 *  row does not (fu 54: two hand-written lists could drift into an empty group heading). */
function groupFields(board: Board, units: Units): string[] {
  return [board.material, formatLength(board.thickness, units)];
}

/** A stored glue-up's setup line (stored glue-up spec §3, fu 556), from the CORE-sized part (`cut`), after every other line; none
 *  where no stored glue-up applies. */
function glueSetupLines(cut: Board, allow: GlueAllowances, units: Units): string[] {
  const n = glueUpStrips(cut);
  if (n === null) return [];
  const s = glueStrips(cut, n, allow)[0]!;
  return [`Glue up from ${n} strips, each ${formatSize([s.thickness, s.width, s.length], units)}`];
}

function rowKey(board: Board, units: Units, types: readonly BandType[], proud = 0): string {
  const f = (n: number) => formatLength(n, units);
  // A banded part is cut at its CORE size (edge banding spec §4.1); a band-free part's core is its own size; a proud end adds the
  // allowance (fu 487/499, inv 72: `cutSize`, the core itself at 0).
  const core = cutSize(board, types, proud);
  const bands = bandSignature(board, types);
  return [
    ...groupFields(board, units),
    f(core.length),
    f(core.width),
    board.grain,
    // A cut a board edit has left removing nothing changes nothing you cut,
    // so it must not split a row (follow-up 178).
    cutSignature(cutsThatRemoveStock(board)),
    // An angle cut that removes nothing must not split a row either (spec §2.3).
    angleSignature(board),
    holeSignature(board),
    curveSignature(board),
    // Appended only when non-empty, so a band-free key is byte for byte what it was.
    ...(bands === '' ? [] : [bands]),
    // Round tenons: appended only when the part has one, so a tenon-free key is byte for byte what it was.
    ...(hasTenons(board) ? [tenonSignature(board)] : []),
    // Dovetails: the same rule, so a dovetail-free key is byte for byte what it was.
    ...(hasDovetails(board) ? [dovetailSignature(board)] : []),
    // Rectangular tenons and mortises (apron tenons): the same rule.
    ...(hasRectTenons(board) ? [rectTenonSignature(board)] : []),
    ...(hasMortises(board) ? [mortiseSignature(board)] : []),
    // Miter slots: the same rule, so a slot-free key is byte for byte what it was.
    ...(hasMiterSlots(board) ? [slotRowSignature(board)] : []),
    // Miter keys: the same rule, so a key-free key is byte for byte what it was.
    ...(hasMiterKeys(board) ? [keyRowSignature(board)] : []),
    // Face biscuit slots: the same rule, so a face-slot-free key is byte for byte what it was.
    ...(hasBiscuitSlots(board) ? [faceSlotRowSignature(board)] : []),
    // A stored glue-up (fu 556) where it applies: the same rule, so a key without one is byte for byte what it was.
    ...(glueUpStrips(board) !== null ? [`glue:${glueUpStrips(board)}`] : []),
  ].join('|');
}

/**
 * The stock one board consumes, in the unit its material is sold in: cubic
 * inches for solid lumber, square inches for sheet goods (which are sold by
 * the sheet — thickness is a property of the sheet you buy, not a multiplier).
 *
 * STOCK DIMENSIONS ONLY — `board.cuts` is deliberately not read. A dado does
 * not reduce the board you buy: the stock leaves the yard whole and the
 * joinery happens afterward, out of material already paid for. This is the
 * inverse of what every other consumer of `cuts` does (`pocketCells` removes
 * stock, `buildDepthField` measures the removal, `buildDiagrams` draws it), so
 * a reader arriving from `cuts.ts` will be primed to subtract here. Don't.
 */
function stockInchesOf(board: Board, allow: GlueAllowances): number {
  return isSheetGood(board.material)
    ? board.length * board.width
    // A stored glue-up (fu 556) buys its strips, allowances included: `stockFace` is the strips' area where one applies.
    : stockFace(board, allow) * board.thickness;
}

/** 1 for an edging strip row (edge banding spec §4.2), 0 for a part row: the sorts' first key, so strips come last. */
const isStripRow = (r: CutListRow) => (r.stripIds.length > 0 ? 1 : 0);
/** 1 for a group holding only strip rows, 0 for one holding any part. */
const stripOnly = (g: CutListGroup) => (g.rows.every((r) => r.stripIds.length > 0) ? 1 : 0);

export function buildCutList(doc: FlatDocument, hardware?: WeightSummary): CutList {
  const units = doc.units;
  const catalog = catalogOf(doc);
  const groups = new Map<string, CutListGroup>();
  // The spline and key fills, recognised ONCE for the whole build (the joints are found once, never per part): `jointFills`,
  // the ONE source `weightOf` and `selectionWeight` read too. The loose joints likewise: recognised once here and handed to both
  // the fills and the Loose tenons block (gated: a document with no candidate scans nothing, G5).
  const loose = hasLooseCandidates(doc) ? looseTenonJoints(doc) : null;
  const fills = jointFills(doc, loose ?? []);
  const splineUnweighed = new Set<string>();
  const rows = new Map<string, CutListRow>();
  // Boards per group, kept beside the groups rather than on them: nesting
  // needs every board's exact footprint, and CutListGroup deliberately
  // carries rows (representative) rather than boards.
  const groupBoards = new Map<CutListGroup, Board[]>();

  /**
   * One visit: `board` is what the row describes (a stored part, or a strip as a part), `cut` what is cut from stock
   * (the part at its CORE size, the same object when it has no bands; a strip is its own cut). A row is made from its
   * FIRST visit's `make()`.
   */
  const visit = (board: Board, cut: Board, key: string, make: () => Pick<CutListRow, 'setup' | 'diagrams' | 'benches'>, strip: Strip | null) => {
    const groupKey = groupFields(board, units).join('|');
    let group = groups.get(groupKey);
    if (!group) {
      group = {
        material: board.material,
        thickness: board.thickness,
        label: `${catalog.label(board.material)} — ${formatLength(board.thickness, units)}`,
        rows: [],
        stockInches: 0,
        stock: '',
        pounds: 0,
        weight: '',
      };
      groups.set(groupKey, group);
      groupBoards.set(group, []);
    }

    // rowKey starts with the group's own two fields, so a row key is unique
    // across the whole list and belongs to exactly one group.
    let row = rows.get(key);
    if (!row) {
      row = {
        key,
        qty: 0,
        number: 0,
        names: [],
        boardIds: [],
        stripIds: [],
        length: cut.length,
        width: cut.width,
        thickness: board.thickness,
        grain: board.grain,
        dims: formatSize([cut.length, cut.width], units),
        // The setup lines are the FIRST board's, and the row's other boards
        // hold numerically identical cuts — `cutSignature` is exact, so that
        // much really is by construction. The WORD is not: `cutLabel` decides
        // dado-versus-rabbet by testing the cut against the board's exact
        // dimensions, and the dimensions collapsed at display precision. Two
        // boards 24" and 24.02" long share a row, and a cut at offset 23.25
        // width 0.75 is flush on the first and not on the second — so the row
        // prints "rabbet" for a part that is really a dado 0.02" from the end.
        // Every NUMBER on the line is right for every part in the row; only
        // the noun is the representative's. Left as is deliberately: at the
        // precision the sheet is printed to, the representative's word is the
        // more useful one at the bench. Follow-up 55.
        ...make(),
        nominal: catalog.get(board.material)?.nominal ? sectionName(cut, units) : null,
        stockInches: 0,
        stock: '',
      };
      rows.set(key, row);
      group.rows.push(row);
    }
    if (row.qty > 0 && row.nominal !== null && sectionName(cut, units) !== row.nominal) row.nominal = null;
    row.qty += 1;
    row.names.push(board.name);
    // A strip row draws no part (edge banding spec §4.2): its ids are strip ids, never board ids.
    (strip !== null ? row.stripIds : row.boardIds).push(board.id);

    // Accumulated HERE, in the same visit that increments `qty`, and from this
    // board's own exact dimensions — see stockInches' doc comment. Adding to
    // the group in the same statement is what makes a subtotal and its rows
    // impossible to disagree: they are the same additions, not two passes.
    // A banded part's stock is its CORE (edge banding spec §4.1).
    const stock = stockInchesOf(cut, doc.stock);
    row.stockInches += stock;
    group.stockInches += stock;
    groupBoards.get(group)!.push(cut);
    // Weight (weight spec §4.3): a part adds its CORE at its own density (weighed on the FINISHED part, never `cut`), a strip
    // its box at its band material's density, so edging lands in the edging's group; an unweighed material nulls its group.
    const w = strip !== null ? stripWeight(strip, catalog) : coreWeight(board, doc.bandTypes, catalog);
    group.pounds = w === null || group.pounds === null ? null : group.pounds + w;
    // A spline's filled wood weighs as the SPLINE's material (through splines spec §6a, C13): the delta lands in this part's
    // group, so the total stays the sum of its groups; a spline material with no density is named on the project line.
    if (strip === null) {
      const f = fillDelta(board, fills, catalog);
      if (group.pounds !== null) group.pounds += f.delta;
      for (const m of f.missing) splineUnweighed.add(m);
    }
  };

  // What is cut from stock (banding.ts): every part at its core size, index for index with `doc.boards`. Nesting reads
  // these, never the stored boards (edge banding spec §4.3).
  const cutParts = proudCutStock(doc).slice(0, doc.boards.length);
  // Copy review fu 756 (the user's ruling): a row's haunch / slot words say top / bottom only when EVERY member of the row
  // gives the same vertical words (the key has no posture, so members may sit differently); otherwise face words. Words only:
  // no row splits and the grouping is untouched.
  const keyOf = doc.boards.map((b) => rowKey(b, units, doc.bandTypes, doc.stock.proud));
  const seenWords = new Map<string, Set<string>>();
  doc.boards.forEach((b, i) => {
    const k = keyOf[i]!;
    if (!seenWords.has(k)) seenWords.set(k, new Set());
    seenWords.get(k)!.add(verticalWordsOf(b));
  });
  // The corner's reading (uneven-corners spec, Amended 2026-11-29, PR-3 / PR-4 decision 1 (a)): a row prints the paired finger
  // sets only when EVERY board in it has the same non-null printed value; a mixed row keeps today's line. Words only.
  const printed = printedFingerSets(doc.boards);
  const seenPrinted = new Map<string, Set<string>>();
  doc.boards.forEach((_b, i) => {
    const k = keyOf[i]!;
    if (!seenPrinted.has(k)) seenPrinted.set(k, new Set());
    // Id-free: cut ids are minted per joint, so two identical drawers differ in them yet read the same (inv 40 ignores ids).
    seenPrinted.get(k)!.add(JSON.stringify(printed[i]?.map(({ cutIds: _ids, ...rest }) => rest) ?? null));
  });
  doc.boards.forEach((board, i) => {
    const vertical = seenWords.get(keyOf[i]!)!.size === 1;
    const rowPrinted = seenPrinted.get(keyOf[i]!)!.size === 1 ? printed[i]! : null;
    visit(board, cutParts[i]!, keyOf[i]!,
      () => {
        // The bench drawings (dovetails spec §5.2): on the TAIL part's row only, the key absent otherwise.
        const benches = dovetailBenches(board, units);
        return {
          setup: [...setupLines(board, units, doc.bandTypes, vertical, rowPrinted, doc.stock.proud), ...glueSetupLines(cutParts[i]!, doc.stock, units)],
          diagrams: buildDiagrams(board, units, doc.bandTypes, rowPrinted, doc.stock.proud),
          ...(benches.length > 0 ? { benches } : {}),
        };
      }, null);
  });
  // Strip rows (edge banding spec §4.2): in the group of the edging material and the strip's thickness, collapsed by cut
  // size, material and ends. "After its parts" is the SORT's job below: strip rows last in a group, strip-only groups
  // after the material's part groups.
  for (const part of doc.boards) {
    for (const s of strips(part, doc.bandTypes)) {
      const sb = stripBoard(s);
      visit(sb, sb, `${rowKey(sb, units, doc.bandTypes)}|strip|${endsKey(s)}`,
        () => ({ setup: [stripSetup(s)], diagrams: stripDiagrams(s, units) }), s);
    }
  }

  const out = [...groups.values()];
  for (const group of out) {
    // `key` as the final tiebreak so the order is total: tests assert on it
    // and React keys off it, the same reason `mergeAlong` sorts.
    // Strip rows after part rows (edge banding spec §4.2), each by the same order; a band-free group has none.
    group.rows.sort(
      (a, b) => isStripRow(a) - isStripRow(b) || b.length - a.length || b.width - a.width || a.key.localeCompare(b.key),
    );
    const format = isSheetGood(group.material) ? formatSquareFeet : formatBoardFeet;
    group.stock = format(group.stockInches);
    for (const row of group.rows) row.stock = format(row.stockInches);
    group.weight = group.pounds === null ? 'no density' : formatWeight(group.pounds, units);

    // One nesting per group, because a group IS the packing partition: one
    // material (so one sheet size and one rotation policy) and one thickness
    // (parts of different thickness cannot share a sheet).
    const sheet = catalog.get(group.material)?.sheet;
    if (sheet) {
      group.sheet = sheet;
      group.nesting = buildNesting(groupBoards.get(group)!, sheet, doc.stock.kerf, units);
    }
  }
  out.sort(
    (a, b) =>
      catalog.label(a.material).localeCompare(catalog.label(b.material)) ||
      // A material's strip-only groups after its groups holding any part (edge banding spec §4.2: "after its parts").
      stripOnly(a) - stripOnly(b) ||
      b.thickness - a.thickness,
  );
  // The ONE numbering (plans balloons spec §2): display order, after both sorts.
  let n = 0;
  for (const group of out) for (const row of group.rows) row.number = ++n;
  const notes = doc.boards.some((b) => b.bands.length > 0)
    ? ['Cut sizes are before banding; band before machining — every cut, hole and curve is measured on the banded part.']
    : [];
  const unweighed = [...new Set([...out.filter((g) => g.pounds === null).map((g) => g.material), ...splineUnweighed])]
    .sort((a, b) => catalog.ids.indexOf(a) - catalog.ids.indexOf(b));
  const pounds = out.reduce((s, g) => s + (g.pounds ?? 0), 0);
  // The project line adds the HARDWARE term (fu 522): `hardwareWeight` of the STORED document, which the caller passes (this flat
  // one has no definitions, so no assembly's hardware); `pounds` stays the WOOD, the sum of the groups.
  const wood: WeightSummary = { pounds, unweighed };
  const weight = doc.boards.length === 0 ? null : projectWeightLine(hardware ? withHardware(wood, hardware) : wood, catalog, units);
  // The thin-piece blocks number on in ONE series after the part rows, in this order: `last` is the series' last number so far.
  let last = n;
  const after = <B extends { rows: unknown[] }>(block: B | null): B | null => { last += block?.rows.length ?? 0; return block; };
  // The Splines block (splined miters spec §6): after the numbering and the weight, so it neither renumbers a part row nor
  // weighs anything (C7); the key absent on a document with no spline joint.
  const splines = after(doc.boards.some(hasMiterSlots) ? splinesOf(doc, last) : null);
  // The Keys block (keyed miters spec §6): after the Splines block, numbered after its rows (one series); absent with no key joint.
  const keys = after(doc.boards.some(hasMiterKeys) ? keysOf(doc, last) : null);
  // The Loose tenons block (loose tenons spec §5): after the Keys block, numbered after its rows; absent with no loose joint.
  const looseTenons = after(loose ? looseTenonsOf(doc, loose, last) : null);
  // The Wedges block (fu 751): after the Loose tenons block, numbered after its rows; absent with no built wedged tenon.
  const wedges = after(doc.boards.some(hasWedges) ? wedgeBlockOf(doc, last) : null);
  // The Pegs block (fu 1057): after the Wedges block, numbered after its rows; absent with no drawbored joint.
  const pegs = after(doc.boards.some(hasPins) ? pegBlockOf(doc, last) : null);
  // The Plugs block (fu 573): after the Pegs block, numbered after its rows; absent with no plugged counterbore.
  const plugs = after(doc.boards.some(hasPlugs) ? plugBlockOf(doc, last) : null);
  const misfitText = misfitWarning(doc);
  const boxMisfitText = boxMisfitWarning(doc);
  const orphanText = orphanWarning(doc, dovetailOrphans(doc.boards), dovetailOrphanWarning);
  const boxOrphanText = orphanWarning(doc, boxJointOrphans(doc.boards), boxJointOrphanWarning);
  return { groups: out, ...(splines ? { splines } : {}), ...(keys ? { keys } : {}), ...(looseTenons ? { looseTenons } : {}), ...(wedges ? { wedges } : {}), ...(pegs ? { pegs } : {}), ...(plugs ? { plugs } : {}), ...(misfitText ? { dovetailMisfits: misfitText } : {}), ...(boxMisfitText ? { boxJointMisfits: boxMisfitText } : {}), ...(orphanText ? { dovetailOrphans: orphanText } : {}), ...(boxOrphanText ? { boxJointOrphans: boxOrphanText } : {}), notes, pounds, weight };
}

/** The fields every thin-piece row shares (fu 1069); each block's row adds its own sizes. */
interface ThinRowBase {
  key: string;
  number: number;
  qty: number;
  material: string;
  line: string;
  pieceIds: string[];
}

/** One thin-piece block's recipe for `thinBlock` (fu 1069). A row's representative is the FIRST item of its key. */
interface ThinBlockSpec<T extends { material: string }, F> {
  /** The piece id tag (`#spline:`, …): a piece's id is `<tag><row number>.<i>`, a tag no stored or flat id holds (`#`). */
  tag: string;
  /** The collapse key: the items of one key are one row (EXACT sizes, inv 18, but where a block keys a rounded blank). */
  key: (t: T) => string;
  /** The sizes the rows sort by, each descending, after the material's label (then the key). */
  sizes: (t: T) => readonly number[];
  /** A piece's blank and grain; the rest of the piece is a plain solid's. */
  piece: (t: T) => Pick<Board, 'length' | 'width' | 'thickness' | 'grain'>;
  pieceName: (number: number) => string;
  line: (qty: number, t: T, label: string, units: Units) => string;
  /** The row's own sizes, from the representative. */
  fields: (t: T) => F;
  /** The row's own flags, after `pieceIds` (a round loose tenon's `round`); absent when the block has none. */
  flags?: (t: T) => Partial<F>;
}

/** The ONE builder of the thin-piece blocks (Splines, Keys, Loose tenons, Wedges, Pegs; fu 1069): `items` collapsed by
 *  `spec.key`, rows sorted by material label, then `spec.sizes` descending, then key, numbered from `last + 1` (one series with
 *  the part rows); every item one plain solid PIECE (a `Board`, never a document part) for Buying to pack, its id mapping it back
 *  to its row. Null when there is no item. */
function thinBlock<T extends { material: string }, F>(
  doc: FlatDocument, last: number, items: Iterable<T>, spec: ThinBlockSpec<T, F>,
): { rows: (ThinRowBase & F)[]; pieces: Board[] } | null {
  const catalog = catalogOf(doc);
  const byKey = new Map<string, { t: T; pieces: Board[] }>();
  for (const item of items) {
    const key = spec.key(item);
    let row = byKey.get(key);
    if (!row) { row = { t: item, pieces: [] }; byKey.set(key, row); }
    const { length, width, thickness, grain } = spec.piece(item);
    row.pieces.push({
      id: '', name: '', length, width, thickness, position: [0, 0, 0], rotation: 0, posture: 'flat', grain,
      material: item.material, cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [],
    });
  }
  if (byKey.size === 0) return null;
  const bySize = (a: T, b: T) => {
    const sa = spec.sizes(a);
    const sb = spec.sizes(b);
    for (let i = 0; i < sa.length; i += 1) { const d = sb[i] - sa[i]; if (d) return d; }
    return 0;
  };
  const sorted = [...byKey].sort(([ka, a], [kb, b]) =>
    catalog.label(a.t.material).localeCompare(catalog.label(b.t.material)) || bySize(a.t, b.t) || ka.localeCompare(kb));
  const rows: (ThinRowBase & F)[] = [];
  const pieces: Board[] = [];
  for (const [key, { t, pieces: own }] of sorted) {
    const number = last + rows.length + 1;
    own.forEach((p, i) => { p.id = `${spec.tag}${number}.${i + 1}`; p.name = spec.pieceName(number); });
    rows.push({ key, number, qty: own.length, ...spec.fields(t), material: t.material,
      line: spec.line(own.length, t, catalog.label(t.material), doc.units), pieceIds: own.map((p) => p.id), ...spec.flags?.(t) });
    pieces.push(...own);
  }
  return { rows, pieces };
}

/** Every spline of `doc`'s spline joints (hidden parts count, inv 43), collapsed EXACTLY by (material, long, width, short,
 *  through), rows numbered from `last + 1`; null when there is none. A through spline's `long` is its blank, already rounded UP
 *  to the document's grid by `splineOf` (through splines spec §5.1, C9), its row's line `trim flush`. */
function splinesOf(doc: FlatDocument, last: number): CutListSplines | null {
  function* splines() { for (const j of splineJoints(doc)) for (let k = 0; k < j.pairs.length; k += 1) yield splineOf(doc, j, k); }
  return thinBlock(doc, last, splines(), {
    tag: SPLINE_TAG,
    // A through spline's key adds `through` (a stopped row's key is byte for byte chunk 1's).
    key: (s) => [s.material, String(s.long), String(s.width), String(s.short), ...(s.through ? ['through'] : [])].join('|'),
    sizes: (s) => [s.long, s.width, s.short],
    // C9 (final review fix 5): a THROUGH piece is its blank rounded UP to the display tick (`ceilToTick`, as `splineRowLine`
    // prints it), so Buying's labels, nesting and board feet never read short; a stopped piece is its exact `long`.
    piece: (s) => ({ length: s.through ? ceilToTick(s.long, doc.units) : s.long, width: s.width, thickness: s.short, grain: 'width' }),
    pieceName: splinePieceName,
    line: splineRowLine,
    fields: (s) => ({ long: s.long, width: s.width, short: s.short }),
  });
}

/** Every key of `doc`'s key joints (JOINED kerfs only: an unjoined or faulted kerf is an empty kerf; hidden parts count, inv
 *  43), collapsed EXACTLY by (material, base, height, kerf), rows numbered from `last + 1`; null when there is none. A piece is
 *  the key's BLANK (`keyOf`: the triangle's bounding rectangle, rounded UP to the grid, C6), `height` long along the joint and
 *  `base` wide across it, its grain across the joint (`grain: 'width'`, the spline piece's convention), each size rounded UP
 *  again to the display tick (`ceilToTick`, as `keyRowLine` prints it) so Buying never reads a blank short. */
function keysOf(doc: FlatDocument, last: number): CutListKeys | null {
  function* keys() { for (const j of keyJoints(doc)) for (let i = 0; i < j.pairs.length; i += 1) yield keyBlankOf(doc, j, i); }
  return thinBlock(doc, last, keys(), {
    tag: KEY_TAG,
    key: (k) => [k.material, String(k.base), String(k.height), String(k.kerf)].join('|'),
    sizes: (k) => [k.base, k.height, k.kerf],
    piece: (k) => ({ length: ceilToTick(k.height, doc.units), width: ceilToTick(k.base, doc.units), thickness: k.kerf, grain: 'width' }),
    pieceName: keyPieceName,
    line: keyRowLine,
    fields: (k) => ({ base: k.base, height: k.height, kerf: k.kerf }),
  });
}

/** Misfits grouped by partner in first-seen order, parts by first-seen order without duplicates, named from the FLAT boards
 *  (path names). Keyed on the world part, never a feature id. A group is `past` when any of its misfits runs past the partner
 *  (fu 985). The dovetail (fu 514) and box-joint (fu 980) warnings share it. */
function misfitGroups(doc: FlatDocument, misfits: readonly { part: string; partner: string; pastPartner: boolean }[]) {
  const nameOf = new Map(doc.boards.map((b) => [b.id, b.name]));
  const groups = new Map<string, { parts: string[]; past: boolean }>();
  for (const m of misfits) {
    const partner = nameOf.get(m.partner) ?? m.partner;
    const part = nameOf.get(m.part) ?? m.part;
    const g = groups.get(partner) ?? { parts: [], past: false };
    if (!g.parts.includes(part)) g.parts.push(part);
    g.past ||= m.pastPartner;
    groups.set(partner, g);
  }
  return [...groups].map(([partner, g]) => ({ partner, ...g }));
}

/** The stale-dovetail warning of a document ('' when none; `misfitGroups`). */
function misfitWarning(doc: FlatDocument): string {
  const misfits = dovetailMisfits(doc.boards);
  return misfits.length === 0 ? '' : dovetailMisfitWarning(misfitGroups(doc, misfits));
}

/** The stale-box-joint warning of a document ('' when none; fu 980, `misfitGroups`). */
function boxMisfitWarning(doc: FlatDocument): string {
  const misfits = boxJointMisfits(doc.boards);
  return misfits.length === 0 ? '' : boxJointMisfitWarning(misfitGroups(doc, misfits));
}

/** An orphaned-joint warning of a document ('' when none; fu 979): the orphans' parts by FLAT (path) name, first-seen order,
 *  without duplicates. */
function orphanWarning(doc: FlatDocument, orphans: readonly { part: string }[], words: (parts: readonly string[]) => string): string {
  if (orphans.length === 0) return '';
  const nameOf = new Map(doc.boards.map((b) => [b.id, b.name]));
  return words([...new Set(orphans.map((o) => nameOf.get(o.part) ?? o.part))]);
}

/** Every SHOP-MADE loose tenon of `doc`'s loose joints (a Domino pair, `dominoOf`, is skipped: Dominos spec §7; hidden parts and
 *  every Definition copy count, inv 43), collapsed by
 *  (material, BLANK length, width, thickness) — the blank as `keysOf` keys a key's (Ruling 7), width and thickness exact —
 *  rows numbered from `last + 1`, sorted by material label, then size descending; null
 *  when there is none. A row's `length` is the blank, rounded UP to the grid (`ceilToGrid`, `keyOf`'s rule); a piece's length
 *  is rounded UP again to the display tick (`ceilToTick`, as `looseTenonRowLine` prints it) so Buying never reads it short. */
function looseTenonsOf(doc: FlatDocument, joints: readonly LooseJoint[], last: number): CutListLooseTenons | null {
  function* tenons(): Generator<LooseTenon> {
    for (const j of joints) {
      for (let i = 0; i < j.pairs.length; i += 1) {
        // A Domino pair is bought, not cut (Dominos spec §7, G3): counted on the Hardware list instead, never a row or a piece.
        if (dominoOf(doc, j, i) !== null) continue;
        const exact = looseTenonOf(doc, j, i);
        yield { ...exact, length: ceilToGrid(exact.length, doc.units) };
      }
    }
  }
  return thinBlock(doc, last, tenons(), {
    tag: LOOSE_TAG,
    // Round and square tenons of one size are two rows (fu 898); a square row's key is as before.
    key: (t) => [t.material, String(t.length), String(t.width), String(t.thickness), ...(t.round ? ['round'] : [])].join('|'),
    sizes: (t) => [t.length, t.width, t.thickness],
    piece: (t) => ({ length: ceilToTick(t.length, doc.units), width: t.width, thickness: t.thickness, grain: 'length' }),
    pieceName: looseTenonPieceName,
    line: looseTenonRowLine,
    fields: (t): { length: number; width: number; thickness: number; round?: true } => ({ length: t.length, width: t.width, thickness: t.thickness }),
    flags: (t) => (t.round ? { round: true } : {}),
  });
}

/** A wedge piece's id tag (`#wedge:<row>.<i>`). */
const WEDGE_TAG = '#wedge:';
/** Whether `id` is a wedge piece's (`CutListWedges.pieces`). */
export const isWedgePiece = (id: string) => id.startsWith(WEDGE_TAG);

/** Every wedge of `doc` (`wedgesOf`: BUILT wedged rect tenons, and round ones (fu 1099 (b)); hidden parts and every Definition copy count, inv 43),
 *  collapsed EXACTLY by (material, length, width, thickness) (inv 18), rows numbered from `last + 1`, sorted by material label,
 *  then size descending (as keys); null when there is none. A piece's length, width and thickness are rounded UP to the display
 *  tick (`ceilToTick`, as `wedgeRowLine` prints them) so Buying never reads a blank short; the row keeps the EXACT sizes. */
function wedgeBlockOf(doc: FlatDocument, last: number): CutListWedges | null {
  return thinBlock(doc, last, wedgesOf(doc), {
    tag: WEDGE_TAG,
    key: (w) => [w.material, String(w.length), String(w.width), String(w.thickness)].join('|'),
    sizes: (w) => [w.length, w.width, w.thickness],
    piece: (w) => ({ length: ceilToTick(w.length, doc.units), width: ceilToTick(w.width, doc.units), thickness: ceilToTick(w.thickness, doc.units), grain: 'length' }),
    pieceName: wedgePieceName,
    line: wedgeRowLine,
    fields: (w) => ({ length: w.length, width: w.width, thickness: w.thickness }),
  });
}

/** A peg piece's id tag (`#peg:<row>.<i>`). */
const PEG_TAG = '#peg:';
/** Whether `id` is a peg piece's (`CutListPegs.pieces`). */
export const isPegPiece = (id: string) => id.startsWith(PEG_TAG);

/** Every peg of `doc` (`pegsOf`: DRAWBORED rect joints, PINNED or DRAWBORED round ones, fu 1108; hidden parts and every Definition copy count, inv 43), collapsed EXACTLY by
 *  (material, length, section, diameter) (inv 18), rows numbered from `last + 1`, sorted by material label, then size descending
 *  (as wedges); null when there is none. A piece's length and section are rounded UP to the display tick (`ceilToTick`, as
 *  `pegRowLine` prints them) so Buying never reads a blank short; the row keeps the EXACT sizes. */
function pegBlockOf(doc: FlatDocument, last: number): CutListPegs | null {
  return thinBlock(doc, last, pegsOf(doc), {
    tag: PEG_TAG,
    key: (p) => [p.material, String(p.length), String(p.section), String(p.diameter)].join('|'),
    sizes: (p) => [p.length, p.section, p.diameter],
    piece: (p) => { const section = ceilToTick(p.section, doc.units); return { length: ceilToTick(p.length, doc.units), width: section, thickness: section, grain: 'length' }; },
    pieceName: pegPieceName,
    line: pegRowLine,
    fields: (p) => ({ length: p.length, section: p.section, diameter: p.diameter }),
  });
}

/** The Plugs block (fu 573): every plug collapsed EXACTLY by (material, diameter, length), rows numbered from `last + 1`
 *  through `thinBlock`; its pieces are dropped (plugs are not packed in Buying, plugs spec §4). Null when there is none. */
function plugBlockOf(doc: FlatDocument, last: number): CutListPlugs | null {
  const block = thinBlock<Plug, { diameter: number; length: number }>(doc, last, plugsOf(doc), {
    tag: PLUG_TAG,
    key: (p) => [p.material, String(p.diameter), String(p.length)].join('|'),
    sizes: (p) => [p.diameter, p.length],
    piece: (p) => ({ length: p.length, width: p.diameter, thickness: p.diameter, grain: 'length' }),
    pieceName: () => '',
    line: plugRowLine,
    fields: (p) => ({ diameter: p.diameter, length: p.length }),
  });
  return block ? { rows: block.rows.map(({ pieceIds: _ids, ...r }) => r) } : null;
}
const PLUG_TAG = '#plug:';

const LOOSE_TAG = '#loose:';
/** Whether `id` is a loose tenon piece's (`CutListLooseTenons.pieces`). */
export const isLooseTenonPiece = (id: string) => id.startsWith(LOOSE_TAG);

const KEY_TAG = '#key:';
/** Whether `id` is a key piece's (`CutListKeys.pieces`). */
export const isKeyPiece = (id: string) => id.startsWith(KEY_TAG);

const SPLINE_TAG = '#spline:';
/** Whether `id` is a spline piece's (`CutListSplines.pieces`). */
export const isSplinePiece = (id: string) => id.startsWith(SPLINE_TAG);

/** `A`, `A and B`, `A, B and C` (weight spec §5.1). */
const joinNames = (names: readonly string[]) =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
const joinLabels = (ids: readonly string[], catalog: MaterialCatalog) => joinNames(ids.map((id) => catalog.label(id)));
/** The hardware a summary could not weigh, by name (fu 522); [] when none. */
const hardwareLeft = (s: WeightSummary): readonly string[] => s.unweighedHardware ?? [];
/** Nothing weighed at all: the piece's weight is not known (never `about 0 lb`). A material with no density or hardware with no
 *  weight left out, and nothing else weighed. */
const nothingWeighed = (s: WeightSummary) => (s.unweighed.length > 0 || hardwareLeft(s).length > 0) && s.pounds === 0;

/** What a total leaves out, in the cut list's words (weight spec §5.1; fu 522): `Ash (no density)`, `Hinge (no weight)`, or both
 *  joined by `and`, the materials first. Draft words for the hardware half (copy review fu 1013). */
const leftOut = (s: WeightSummary, catalog: MaterialCatalog) => [
  ...(s.unweighed.length > 0 ? [`${joinLabels(s.unweighed, catalog)} (no density)`] : []),
  ...(hardwareLeft(s).length > 0 ? [`${joinNames(hardwareLeft(s))} (no weight)`] : []),
].join(' and ');

/** The cut list's project line (weight spec §5.1; the hardware term, fu 522): every string built here (inv 19). `not known` only when
 *  NOTHING at all is weighed: `Weight: not known (Ash has no density and Hinge has no weight)` (the hardware half: draft words,
 *  copy review fu 1013). */
function projectWeightLine(s: WeightSummary, catalog: MaterialCatalog, units: Units): string {
  if (nothingWeighed(s)) {
    const has = (n: number) => (n === 1 ? 'has' : 'have');
    const why = [
      ...(s.unweighed.length > 0 ? [`${joinLabels(s.unweighed, catalog)} ${has(s.unweighed.length)} no density`] : []),
      ...(hardwareLeft(s).length > 0 ? [`${joinNames(hardwareLeft(s))} ${has(hardwareLeft(s).length)} no weight`] : []),
    ].join(' and ');
    return `Weight: not known (${why})`;
  }
  const about = `Weight: ${approxWeight(s.pounds, units)}`;
  const left = leftOut(s, catalog);
  return left === '' ? about : `${about}, not counting ${left}`;
}

/** The Plans sheet's weight line (fu 524): the cut list's own project line, over `weightOf` (the same terms, inv 63) plus the
 *  hardware term (`hardwareWeight` of the STORED document, fu 522: the caller's, as `buildCutList`'s). */
export const plansWeightLine = (flat: FlatDocument, hardware: WeightSummary): string =>
  projectWeightLine(withHardware(weightOf(flat), hardware), catalogOf(flat), flat.units);

/**
 * A Buying entry's weight note (fu 524): what this material's wood weighs IN THE FINISHED PIECE (`weightByMaterial`), never the
 * stock bought (its offcuts and allowances are not weighed). `null`: the material has no density.
 */
export const buyingWeightNote = (pounds: number | null, units: Units): string =>
  pounds === null ? 'In the finished piece: weight not known (no density).' : `In the finished piece: ${approxWeight(pounds, units)}.`;

/**
 * A Buying entry's stock weight (fu 995): what its lines BUY weighs, offcuts and allowances included (`stockWeight`). A part Buying
 * could not place is not in it, and the note says so (never a silent undercount, inv 63). Shown only when the material has a
 * density and something is bought (the finished-piece note already says `not known`).
 */
export const boughtWeightNote = (pounds: number, unplaced: number, units: Units): string =>
  `As bought: ${approxWeight(pounds, units)}${unplaced === 0 ? '' : `, not counting ${unplaced === 1 ? '1 part' : `${unplaced} parts`} not placed`}.`;

/**
 * Buying's total stock weight (fu 996), under the money total: `stockWeights`, with what it leaves out NAMED (a material with no
 * density; parts Buying could not place). Nothing weighed at all reads `not known` (never `about 0 lb`), as the project line does.
 */
export function boughtTotalLine(s: WeightSummary, unplaced: number, catalog: MaterialCatalog, units: Units): string {
  if (nothingWeighed(s)) return `Stock to buy: weight not known (${joinLabels(s.unweighed, catalog)} ${s.unweighed.length === 1 ? 'has' : 'have'} no density)`;
  const left = [
    ...(s.unweighed.length > 0 ? [`${joinLabels(s.unweighed, catalog)} (no density)`] : []),
    ...(unplaced > 0 ? [`${unplaced} part${unplaced === 1 ? '' : 's'} not placed`] : []),
  ];
  return `Stock to buy: ${approxWeight(s.pounds, units)}${left.length > 0 ? `, not counting ${left.join(' and ')}` : ''}`;
}

/** Properties' Weight value (weight spec §5.2): `about 6.2 lb`, `about 6.2 lb, not counting Ash`, or `not known`. With hardware
 *  left out (fu 522) it takes the cut list's form, so a material and a hardware type are never confused: `about 6.2 lb, not counting
 *  Hinge (no weight)`, `…, not counting Ash (no density) and Hinge (no weight)` (draft words, copy review fu 1013). */
export function weightSentence(s: WeightSummary, catalog: MaterialCatalog, units: Units): string {
  if (nothingWeighed(s)) return 'not known';
  const about = approxWeight(s.pounds, units);
  if (hardwareLeft(s).length > 0) return `${about}, not counting ${leftOut(s, catalog)}`;
  return s.unweighed.length === 0 ? about : `${about}, not counting ${joinLabels(s.unweighed, catalog)}`;
}
