import type { Board, FlatDocument, SheetStock, SloydDocument, TapeBand } from './types';
import { GLUE_MAX_STRIPS, GLUE_TAG, glueStrips, glueUpStrips, stockFace, type GlueAllowances } from './glueStrips';
import { tapeRuns } from './banding';
import { proudCutStock } from './proud';
import { MATERIALS, isCustomMaterialId, isGlass, isSheetGood } from './types';
import type { HardwareTotal } from './hardware';
import { catalogOf } from './materials';
import { isKeyPiece, isLooseTenonPiece, isPegPiece, isSplinePiece, isWedgePiece, type CutList, type CutListGroup } from './cutlist';
import { buildNesting, fitsStock, packOnto, grainFootprint, type Nesting, type PlacedPart } from './nesting';
import { splinePlaneNote, splineStockLabel } from './splineText';
import { keyPlaneNote, keyStockLabel } from './keyText';
import { looseTenonPlaneNote, looseTenonRoundNote, looseTenonStockLabel } from './looseTenonText';
import { wedgeFatText, wedgePlaneNote, wedgeStockLabel } from './wedgeText';
import { pegPlaneNote, pegStockLabel } from './pegText';
import { formatLength, formatLengthBare, formatSize, imperialAt, isMetric, mmBracket, mmTicks, tradeLength, tradeSize, type Units } from '../units/length';
import { NOMINAL_SECTIONS, nominalName, stockLengthText } from '../units/nominal';
import { formatBoardFeet, formatMoney, formatSquareFeet, INCHES_PER_BOARD_FOOT, INCHES_PER_SQUARE_FOOT, isCurrencyCode } from '../units/quantity';
import { piecePriceNotes, projectPriceNote, projectPriceOf, projectShop } from './projectPrices';

/** One by-the-piece stock size, inches; `price` per board, or null when not set. */
export interface StockBoard { id: string; thickness: number; width: number; length: number; price: number | null }

/** How one material is bought (lumber yield and cost spec §2.1). */
export type MaterialBuying =
  | { mode: 'board-foot'; pricePerBoardFoot: number | null; wasteFactor: number; rough?: false }
  | { mode: 'piece'; stock: StockBoard[] }
  | { mode: 'sheet'; pricePerSheet: number | null }
  /** Glass, bought cut to size (glass spec G3). */
  | { mode: 'area'; pricePerSquareFoot: number | null };

/** The browser-level shop settings stored under `sloyd.shop.v1`. NOT document state. */
export interface ShopSettings {
  layout: 1;
  materials: Record<string, MaterialBuying>;
  /**
   * Stored entries for materials this build does not know (a newer build's custom material), carried through
   * untouched so this build's next save does not erase them (final review, fu 266's hazard). Never read here.
   */
  extra?: Record<string, unknown>;
  /** The shop's rough sizes (fu 1027), sorted by `tally`; ABSENT = `STANDARD_SURFACING`. Written only when it differs. */
  surfacing?: RoughSize[];
  /**
   * fu 270: the ISO 4217 code every price is in (`isCurrencyCode`); ABSENT = US dollars, and dollars are stored as absent. It
   * LABELS the prices: switching it converts nothing.
   */
  currency?: string;
}

/**
 * fu 271: hardwood is sold rough, in quarters of an inch (4/4 ... 16/4), and tallied at the NOMINAL thickness `tally`. `surfaced` is
 * what that size planes down to (S2S, NHLA), inches. A part's size is the first row (by `tally`) whose `surfaced` holds it
 * (`roughFor`). fu 1027: the shop may edit the table (`ShopSettings.surfacing`); this is the standard one it starts from.
 */
export interface RoughSize { tally: number; surfaced: number }
export const STANDARD_SURFACING: readonly RoughSize[] = Object.freeze([
  { tally: 1, surfaced: 13 / 16 },
  { tally: 1.25, surfaced: 17 / 16 },
  { tally: 1.5, surfaced: 21 / 16 },
  { tally: 2, surfaced: 28 / 16 },
  { tally: 2.5, surfaced: 35 / 16 },
  { tally: 3, surfaced: 44 / 16 },
  { tally: 4, surfaced: 60 / 16 },
].map((r) => Object.freeze(r)));

/** What `surfacingFault` refuses: its message, and the rows it names (indexes in the order the rows were given). */
interface SurfacingFault { message: string; rows: number[] }

/** A bought thickness as the Rough sizes table shows it (1/64"): two that read the same are the same size (fu 1050 (a)). */
const boughtReading = (tally: number) => formatLength(tally, imperialAt(64));

/**
 * The ONE rule a rough-sizes table must meet (fu 1027), read by the dialog's Save and by `validateShop`: at least one row, every
 * planed thickness under its bought one, no bought thickness twice (as the table reads it, fu 1050 (a): `1.25` and `31.75mm`
 * differ by an ulp, 1" and 1.001" both read `1"`). Values that are not positive numbers are the parser's to refuse. The message
 * numbers rows 1, 2, … in the order given, as the dialog labels its fields (fu 1050 (c)); `rows` are their indexes.
 */
export function surfacingFault(rows: readonly RoughSize[]): SurfacingFault | null {
  if (rows.length === 0) return { message: 'Keep at least one rough size.', rows: [] };
  const over = rows.findIndex((r) => r.surfaced >= r.tally);
  if (over >= 0) return { message: `Rough size ${over + 1}: its planed thickness must be less than its bought thickness.`, rows: [over] };
  const seen = new Map<string, number>();
  for (const [i, r] of rows.entries()) {
    const first = seen.get(boughtReading(r.tally));
    if (first !== undefined) return { message: `Rough sizes ${first + 1} and ${i + 1} are bought at the same thickness.`, rows: [first, i] };
    seen.set(boughtReading(r.tally), i);
  }
  return null;
}

/** A rough size's name: quarters (`4/4`, `7/4`) when its bought thickness is a whole number of quarter inches, else the length. */
export function roughName(tally: number, units: Units): string {
  const q = tally * 4;
  return Math.abs(q - Math.round(q)) < EPS ? `${Math.round(q)}/4` : formatLength(tally, units);
}

/** The shop's table, sorted by bought thickness here (whoever built the settings), so "the first row that holds it" is the cheapest. */
const surfacingOf = (shop: ShopSettings): readonly RoughSize[] =>
  shop.surfacing ? [...shop.surfacing].sort((a, b) => a.tally - b.tally) : STANDARD_SURFACING;
/** A board-foot material is bought rough unless its entry says `rough: false` (ABSENT = on; only `false` is ever stored). */
const isRough = (b: MaterialBuying) => b.mode === 'board-foot' && b.rough !== false;

export const SHOP_LAYOUT = 1;
export const DEFAULT_WASTE_FACTOR = 1.3;
/** A waste factor outside [MIN, MAX] is refused, never clamped (spec §2.2). */
export const WASTE_FACTOR_MIN = 1;
export const WASTE_FACTOR_MAX = 3;
/** Same tolerance as the cut list's flush tests: far below 1/16", far above float drift. */
const EPS = 1e-9;

const S4S_WIDTHS = [1.5, 2.5, 3.5, 5.5, 7.25, 9.25, 11.25];
const S4S_LENGTHS = [72, 96];

/** A new nominal material's stock (spec §5.4): 1× at 8′; 2× at 8′, 10′, 12′; 4×4 at 8′. No prices. */
export const NOMINAL_DEFAULT_STOCK: readonly StockBoard[] = [
  ...NOMINAL_SECTIONS.filter((s) => s.thickness === 0.75).map((s) => [s, 96] as const),
  ...NOMINAL_SECTIONS.filter((s) => s.thickness === 1.5).flatMap((s) => [96, 120, 144].map((l) => [s, l] as const)),
  ...NOMINAL_SECTIONS.filter((s) => s.name === '4×4').map((s) => [s, 96] as const),
].map(([s, l]) => ({ id: `n${s.name.replace('×', 'x')}x${l}`, thickness: s.thickness, width: s.width, length: l, price: null }));

/** A material's default buying entry. No default carries a price: prices are local facts.
 *  `nominal`: a custom solid sold in nominal sizes (spec §5.4). Pine keeps its own 1× list (6′ and 8′, its own ids)
 *  and adds the nominal list's thicker sizes, so a 2×4 in pine buys a 2×4 (fu 360). */
export function defaultBuying(material: string, nominal = false): MaterialBuying {
  if (isGlass(material)) return { mode: 'area', pricePerSquareFoot: null };
  if (isSheetGood(material)) return { mode: 'sheet', pricePerSheet: null };
  if (material === 'pine') {
    return {
      mode: 'piece',
      stock: [
        ...S4S_WIDTHS.flatMap((w) => S4S_LENGTHS.map((l) => ({ id: `s${w}x${l}`, thickness: 0.75, width: w, length: l, price: null }))),
        ...NOMINAL_DEFAULT_STOCK.filter((s) => s.thickness > 0.75).map((s) => ({ ...s })),
      ],
    };
  }
  if (nominal) return { mode: 'piece', stock: NOMINAL_DEFAULT_STOCK.map((s) => ({ ...s })) };
  return { mode: 'board-foot', pricePerBoardFoot: null, wasteFactor: DEFAULT_WASTE_FACTOR };
}

/** Fresh defaults for every MATERIALS key (spec §2.1). A new object each call, so nothing shares state. */
export function defaultShop(): ShopSettings {
  return { layout: SHOP_LAYOUT, materials: Object.fromEntries(Object.keys(MATERIALS).map((m) => [m, defaultBuying(m)])) };
}

/**
 * The shop settings a Save writes (fu 1033): what is stored NOW (`fresh`) with this Save's changes applied. `changed` is
 * the material ids whose entry the person changed in the dialog (judged against what it opened with, not against
 * `fresh`); each takes `saved`'s entry, or is removed when `saved` has none. Every other entry, and `extra`, are fresh's.
 */
export function mergeShop(fresh: ShopSettings, saved: ShopSettings, changed: ReadonlySet<string>, surfacingChanged = false, currencyChanged = false): ShopSettings {
  const materials = { ...fresh.materials };
  for (const id of changed) {
    const s = saved.materials[id];
    if (s) materials[id] = s;
    else delete materials[id];
  }
  // fu 1027: the rough-sizes table follows the same rule as one material: this Save's when the person changed it, else fresh's.
  const surfacing = surfacingChanged ? saved.surfacing : fresh.surfacing;
  // fu 270: the currency too (dollars are stored as nothing).
  const currency = currencyChanged ? saved.currency : fresh.currency;
  return {
    layout: SHOP_LAYOUT, materials, ...(fresh.extra ? { extra: fresh.extra } : {}), ...(surfacing ? { surfacing } : {}),
    ...(currency && currency !== 'USD' ? { currency } : {}),
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const validPrice = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0);
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

function validateSurfacing(raw: unknown): RoughSize[] | null {
  if (!Array.isArray(raw)) return null;
  const rows: RoughSize[] = [];
  for (const r of raw) {
    if (!isObj(r) || !positive(r.tally) || !positive(r.surfaced)) return null;
    rows.push({ tally: r.tally, surfaced: r.surfaced });
  }
  rows.sort((a, b) => a.tally - b.tally);
  return surfacingFault(rows) === null ? rows : null;
}

function validateBuying(material: string, raw: unknown): MaterialBuying | null {
  if (!isObj(raw)) return null;
  if (isGlass(material)) return raw.mode === 'area' && validPrice(raw.pricePerSquareFoot) ? { mode: 'area', pricePerSquareFoot: raw.pricePerSquareFoot } : null;
  if (isSheetGood(material)) {
    return raw.mode === 'sheet' && validPrice(raw.pricePerSheet) ? { mode: 'sheet', pricePerSheet: raw.pricePerSheet } : null;
  }
  if (raw.mode === 'board-foot') {
    const f = raw.wasteFactor;
    if (!validPrice(raw.pricePerBoardFoot)) return null;
    if (typeof f !== 'number' || !Number.isFinite(f) || f < WASTE_FACTOR_MIN || f > WASTE_FACTOR_MAX) return null;
    const base = { mode: 'board-foot' as const, pricePerBoardFoot: raw.pricePerBoardFoot, wasteFactor: f };
    return raw.rough === false ? { ...base, rough: false } : base;
  }
  if (raw.mode === 'piece' && Array.isArray(raw.stock)) {
    const seen = new Set<string>();
    const stock: StockBoard[] = [];
    for (const s of raw.stock) {
      if (!isObj(s) || !positive(s.thickness) || !positive(s.width) || !positive(s.length) || !validPrice(s.price)) continue;
      let id = typeof s.id === 'string' && s.id.length > 0 && !seen.has(s.id) ? s.id : '';
      for (let n = stock.length; !id; n++) if (!seen.has(`s${n}`)) id = `s${n}`;
      seen.add(id);
      stock.push({ id, thickness: s.thickness, width: s.width, length: s.length, price: s.price });
    }
    return { mode: 'piece', stock };
  }
  return null;
}

/**
 * Read stored shop settings (spec §2.2). Never throws. `ok` is false when the stored value had to be
 * replaced, wholly (not an object, another layout) or in part (an entry failed validation and took its
 * default) — the dialog then says so. `surfacingOk` is false when only the rough-sizes table was damaged and the
 * standard took its place (fu 1050 (b)); a wholly replaced value reports `ok` alone. A material absent from the stored value takes its default
 * silently: that is a new MATERIALS key, not damage. A key that is neither built in nor custom-shaped
 * (another build's, or one no longer in MATERIALS) is kept, untouched, in `extra`, so a write puts it back.
 * A top-level `extra` object (left by an earlier faulty write) is folded in as stored entries; `materials`
 * wins a key both hold.
 */
export function validateShop(raw: unknown): { settings: ShopSettings; ok: boolean; surfacingOk: boolean; currencyOk: boolean } {
  if (!isObj(raw) || raw.layout !== SHOP_LAYOUT || !isObj(raw.materials)) return { settings: defaultShop(), ok: false, surfacingOk: true, currencyOk: true };
  const stored: Record<string, unknown> = { ...(isObj(raw.extra) ? raw.extra : {}), ...raw.materials };
  let ok = true;
  const materials: Record<string, MaterialBuying> = {};
  // Known = built-in OR custom-shaped (amended §2.5): the kind is in the id, so a custom entry validates
  // without knowing which project is open, and an id never moves between `materials` and `extra`.
  const known = (k: string) => k in MATERIALS || isCustomMaterialId(k);
  const extra = Object.fromEntries(Object.entries(stored).filter(([k]) => !known(k)));
  for (const m of Object.keys(MATERIALS)) {
    if (!(m in stored)) { materials[m] = defaultBuying(m); continue; }
    const v = validateBuying(m, stored[m]);
    if (!v) ok = false;
    materials[m] = v ?? defaultBuying(m);
  }
  for (const m of Object.keys(stored).filter(isCustomMaterialId)) {
    const v = validateBuying(m, stored[m]);
    if (!v) ok = false;
    materials[m] = v ?? defaultBuying(m);
  }
  const settings: ShopSettings = { layout: SHOP_LAYOUT, materials };
  if (Object.keys(extra).length > 0) settings.extra = extra;
  // fu 1027: a stored table is kept sorted when every row is two positive numbers and it meets `surfacingFault`; else the standard.
  // fu 1050 (b): a damaged table is reported on its own (`surfacingOk`), so the dialog does not say the PRICES could not be read.
  let surfacingOk = true;
  if ('surfacing' in raw) {
    const rows = validateSurfacing(raw.surfacing);
    if (rows) settings.surfacing = rows;
    else surfacingOk = false;
  }
  // fu 270: a well-formed code is kept (dollars as nothing); anything else is dropped to dollars and reported on its own.
  let currencyOk = true;
  if ('currency' in raw) {
    if (isCurrencyCode(raw.currency)) { if (raw.currency !== 'USD') settings.currency = raw.currency; }
    else currencyOk = false;
  }
  return { settings, ok, surfacingOk, currencyOk };
}

/** One material's lines in the cut list's Buying section; every string is built here (invariant 19). */
export interface PurchaseEntry {
  material: string;
  /** `Pine` — the MATERIALS label. */
  label: string;
  mode: MaterialBuying['mode'];
  lines: string[];
  /** Planing notes and unplaceable parts. */
  notes: string[];
  /** By-the-piece board layouts, one per stock size used, ready for SheetLayout. */
  layouts: { key: string; title: string; stock: SheetStock; nesting: Nesting }[];
  /** Exact dollars, or null when a price this material needs is not set. */
  cost: number | null;
  unplaceable: number;
}
/** A glued part's final pieces (fu 563), in glue-up order: filled through `buildPurchase`'s out array for the Labels sheet, so
 *  the stickers name exactly what Buying cuts. `partId` is the placed part's id (an end-grain panel's for its strips, fu 561). */
export interface GlueUp { partId: string; pieces: Board[] }
/** A by-the-piece material's sizes (fu 1136 (a)), filled through `buildPurchase`'s `sizes`: the sizes its line buys, and the
 *  smaller unpriced sizes its notes say would hold its parts (fu 273), for the Buying entry's per-board price fields. */
export interface PieceSizes { bought: StockBoard[]; unpriced: StockBoard[] }
export interface Purchase {
  entries: PurchaseEntry[];
  banding: { lines: string[]; cost: number | null } | null;
  /** Hardware to buy (hardware spec §4.2); null when the project carries none. */
  hardware: { lines: string[]; cost: number | null } | null;
  total: number;
  totalLabel: string;
}

/** A stock size as the yard names it: `2×4 × 8′` for a nominal material's section, else actual `t × w × l`. */
const sizeDims = (s: Pick<StockBoard, 'thickness' | 'width' | 'length'>, units: Units, nominal: boolean) => {
  const name = nominal ? nominalName(s.thickness, s.width, units) : null;
  if (name === null) return tradeSize([s.thickness, s.width, s.length], units);
  return `${name} × ${stockLengthText(s.length, units.precision)}${mmBracket([s.thickness, s.width, s.length], units)}`;
};
/** A stock size as Buying prints it (fu 1136 (a): the Buying entry's per-board price fields name their size so). */
export const stockSizeText = sizeDims;
/** A PART as the user sees it: in the project's units (a metric project reads mm). */
const partDims = (b: Board, units: Units) => formatSize([b.thickness, b.width, b.length], units);
/** A cost as Buying prints it, in the shop's currency (fu 270). */
const priceText = (cost: number | null, currency: string) => (cost === null ? 'no price' : formatMoney(cost, currency));
/** The packer's own stock test (`fitsStock`, fu 354), so a part admitted here always gets a board. */
const fitsIn = (f: { w: number; h: number }, s: StockBoard, units: Units) => fitsStock(f.w, s.length, units) && fitsStock(f.h, s.width, units);
/** Stock at least as thick as the part: in metric, reading no thinner at whole mm (fu 354); in imperial, at least as thick at EPS
 *  OR reading the same at the document's precision (the user's ruling 2026-12-14, fu 559's final review: a 1.5001" part, which
 *  reads 1-1/2", comes from 1-1/2" stock — never a lamination that says no stock is 1-1/2" thick; fu 359's same-reading rule). */
const thickEnough = (t: number, part: number, units: Units) => (isMetric(units) ? mmTicks(t) >= mmTicks(part)
  : t >= part - EPS || formatLengthBare(t, units) === formatLengthBare(part, units));

/** Two thicknesses that print the same (whole mm in metric, fu 354; the document's precision in imperial, fu 359): a hair thinner
 *  stock that reads as the board's is not "thinner" to a woodworker (fu 558 second half, final review C1). */
const readsSame = (a: number, b: number, units: Units) => (isMetric(units) ? mmTicks(a) === mmTicks(b)
  : formatLengthBare(a, units) === formatLengthBare(b, units));

/** The first rough size (by bought thickness) whose planed thickness holds a part of `thickness`; null past the table (fu 271, 1027). */
function roughFor(table: readonly RoughSize[], thickness: number, units: Units): RoughSize | null {
  return table.find((q) => thickEnough(q.surfaced, thickness, units)) ?? null;
}

/** First minimum by `key`, so ties keep list order (spec §3.2 step 4). */
function minBy<T>(items: readonly T[], key: (t: T) => number): T {
  let best = items[0] as T;
  for (const t of items) if (key(t) < key(best)) best = t;
  return best;
}

/** One part bought as a glue-up: the stock thickness the strips come from, the width across the grain they make up, and the
 *  N equal strips — plain solid parts, never stored. `others` (fu 558): every OTHER thickness that can supply the part, thinner
 *  first, each with its own fewest strips (within the cap), for `byThePiece` to price; `thickness`/`strips` are the default. */
export interface GluePlan { thickness: number; across: number; strips: Board[]; others: readonly { thickness: number; strips: Board[] }[] }
/** Why a candidate is not glued up: no size is long enough for a strip, or every thickness needs more than `GLUE_MAX_STRIPS`. */
export type GlueRefusal = 'too long' | 'too many';


/**
 * A part no listed size is wide enough for, as N equal strips (glue-ups spec §4). The caller has already decided it is a
 * candidate (§3: today's reason is `too wide`). At each thickness at least as thick as the part with a size long enough for a
 * strip, N is the fewest (≥ 2) whose strip fits that thickness's widest such size, by `fitsStock` (whole mm in a metric project),
 * up to `GLUE_MAX_STRIPS`; the thickness needing the FEWEST strips wins, a tie going to the thinner (fu 564, the user's ruling).
 * That winner is the DEFAULT (`thickness`/`strips`); every other thickness that can supply the part goes in `others`, thinner
 * first, each at its own fewest strips, for `byThePiece` to price (fu 558: a strictly cheaper whole purchase replaces the default).
 * `too long` when no thickness has a size long enough; `too many` when each that has one needs more than the cap. Exact: nothing
 * is rounded (inv 18). With `below` (fu 558 second half: the thickness of the board a planed part gets), only thicknesses strictly
 * thinner than it AND reading thinner (`readsSame`) are tried, so a part that fits a board is offered glue-ups only in place of
 * planing: a board that needs no planing reads as the part, and so does every thick-enough thickness below it.
 */
export function gluePlan(part: Board, stock: readonly StockBoard[], units: Units, allow: GlueAllowances, below?: number): GluePlan | GlueRefusal {
  const f = grainFootprint(part);
  const along = f.w + allow.glueLength;
  const across = f.h;
  const thicknesses = [...new Set(stock.map((s) => s.thickness))].sort((a, b) => a - b)
    .filter((t) => thickEnough(t, part.thickness, units) && (below === undefined || (t < below - EPS && !readsSame(t, below, units))));
  let long = false;
  let best: { t: number; n: number } | null = null;
  const fit: { t: number; n: number }[] = [];
  for (const t of thicknesses) {
    const sizes = stock.filter((s) => Math.abs(s.thickness - t) <= EPS && fitsStock(along, s.length, units) && s.width > allow.glueWidth);
    if (sizes.length === 0) continue;
    long = true;
    const widest = Math.max(...sizes.map((s) => s.width));
    let n = 2;
    while (n <= GLUE_MAX_STRIPS && !fitsStock(across / n + allow.glueWidth, widest, units)) n += 1;
    if (n > GLUE_MAX_STRIPS) continue;
    const plan = { t, n };
    fit.push(plan);
    // Strictly fewer only: thicknesses ascend, so a tie keeps the thinner (less to plane).
    if (best === null || n < best.n) best = plan;
  }
  if (best === null) return long ? 'too many' : 'too long';
  const stripsOf = (n: number) => glueStrips(part, n, allow);
  const chosen = best;
  const others = fit.filter((o) => o !== chosen).map((o) => ({ thickness: o.t, strips: stripsOf(o.n) }));
  return { thickness: chosen.t, across, strips: stripsOf(chosen.n), others };
}

/** Why a too-thick part is not laminated: no size is long enough for a layer, none at a long-enough thickness is wide enough,
 *  or every thickness that holds a layer needs more than `GLUE_MAX_STRIPS` layers. */
type LaminateRefusal = 'too long' | 'too wide' | 'too many';

/**
 * A part thicker than every listed thickness, as N equal layers glued face to face (fu 559, face lamination spec). The caller has
 * decided it is a candidate (today's reason is `too thick`). Each layer is the stock as bought: `t` thick, the part's grain
 * footprint plus the glue allowances (`glueLength` to trim the ends, `glueWidth` to true the edges). At each thickness with a size
 * holding a layer (`fitsIn`), N is the fewest whose stack is thick enough (`thickEnough`: whole mm in metric), up to
 * `GLUE_MAX_STRIPS`. The DEFAULT leaves the least to plane off (`N·t − T`, at EPS), a tie going to the fewer layers; every other
 * such thickness goes in `others`, thinner first, for `byThePiece` to price (fu 558's rule). `across` is the part's width. Exact.
 */
function laminatePlan(part: Board, stock: readonly StockBoard[], units: Units, allow: GlueAllowances): GluePlan | LaminateRefusal {
  const f = grainFootprint(part);
  const layer = { w: f.w + allow.glueLength, h: f.h + allow.glueWidth };
  if (!stock.some((s) => fitsStock(layer.w, s.length, units))) return 'too long';
  const thicknesses = [...new Set(stock.map((s) => s.thickness))].sort((a, b) => a - b);
  let wide = false;
  let best: { t: number; n: number } | null = null;
  const fit: { t: number; n: number }[] = [];
  for (const t of thicknesses) {
    if (!stock.some((s) => Math.abs(s.thickness - t) <= EPS && fitsIn(layer, s, units))) continue;
    wide = true;
    let n = 2;
    while (n <= GLUE_MAX_STRIPS && !thickEnough(n * t, part.thickness, units)) n += 1;
    if (n > GLUE_MAX_STRIPS) continue;
    const plan = { t, n };
    fit.push(plan);
    const excess = (p: { t: number; n: number }) => p.n * p.t - part.thickness;
    if (best === null || excess(plan) < excess(best) - EPS || (Math.abs(excess(plan) - excess(best)) <= EPS && n < best.n)) best = plan;
  }
  if (best === null) return wide ? 'too many' : 'too wide';
  const layersOf = (t: number, n: number) => Array.from({ length: n }, (_, i): Board => ({
    id: `${part.id}${GLUE_TAG}${i + 1}`, name: `${part.name} layer ${i + 1} of ${n}`,
    length: layer.w, width: layer.h, thickness: t, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length',
    material: part.material, cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [],
  }));
  const chosen = best;
  const others = fit.filter((o) => o !== chosen).map((o) => ({ thickness: o.t, strips: layersOf(o.t, o.n) }));
  return { thickness: chosen.t, across: f.h, strips: layersOf(chosen.t, chosen.n), others };
}

/** A scarf joint's slope (fu 560, the user's choice: fixed 1:8): each joint's lap is this many times the part's thickness. */
const SCARF_SLOPE = 8;
/** End grain (fu 561): added to an end-grain part's height for flattening both end-grain faces, inches. */
const END_GRAIN_ALLOWANCE = 1 / 4;

/**
 * A part longer than every board it could come from, as N equal pieces scarfed end to end at 1:8 (fu 560, scarf joints spec).
 * The caller has decided it is a candidate (today's reason is `too long`). The pieces are planed to the part's thickness `T`
 * before they are scarfed, so each joint laps `SCARF_SLOPE · T`; together they make the part, one `glueLength` for both end
 * trims, and every lap, so each is `(L + glueLength + (N − 1)·lap) / N` long and `W + glueWidth` wide (true the edges). At each
 * thickness at least as thick as the part with sizes wide enough for a piece, N is the fewest (≥ 2) whose piece fits the longest
 * of them, up to `GLUE_MAX_STRIPS`; a middle piece (N ≥ 3) must hold two laps, or that thickness has no plan. The DEFAULT is the
 * fewest pieces, a tie going to the thinner; every other planned thickness goes in `others`, thinner first (fu 558). Exact.
 */
function scarfPlan(part: Board, stock: readonly StockBoard[], units: Units, allow: GlueAllowances): GluePlan | 'too wide' | 'too many' {
  const f = grainFootprint(part);
  const lap = SCARF_SLOPE * part.thickness;
  const width = f.h + allow.glueWidth;
  const pieceAt = (n: number) => (f.w + allow.glueLength + (n - 1) * lap) / n;
  const thicknesses = [...new Set(stock.map((s) => s.thickness))].sort((a, b) => a - b).filter((t) => thickEnough(t, part.thickness, units));
  let wide = false;
  let best: { t: number; n: number } | null = null;
  const fit: { t: number; n: number }[] = [];
  for (const t of thicknesses) {
    const sizes = stock.filter((s) => Math.abs(s.thickness - t) <= EPS && fitsStock(width, s.width, units));
    if (sizes.length === 0) continue;
    wide = true;
    const longest = Math.max(...sizes.map((s) => s.length));
    let n = 2;
    while (n <= GLUE_MAX_STRIPS && !fitsStock(pieceAt(n), longest, units)) n += 1;
    if (n > GLUE_MAX_STRIPS || (n >= 3 && pieceAt(n) < 2 * lap - EPS)) continue;
    const plan = { t, n };
    fit.push(plan);
    // Strictly fewer only: thicknesses ascend, so a tie keeps the thinner (less to plane).
    if (best === null || n < best.n) best = plan;
  }
  if (best === null) return wide ? 'too many' : 'too wide';
  const piecesOf = (n: number) => Array.from({ length: n }, (_, i): Board => ({
    id: `${part.id}${GLUE_TAG}${i + 1}`, name: `${part.name} piece ${i + 1} of ${n}`,
    length: pieceAt(n), width, thickness: part.thickness, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length',
    material: part.material, cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [],
  }));
  const chosen = best;
  const others = fit.filter((o) => o !== chosen).map((o) => ({ thickness: o.t, strips: piecesOf(o.n) }));
  return { thickness: chosen.t, across: f.h, strips: piecesOf(chosen.n), others };
}

/** The part a glue strip's id belongs to (the id before its LAST tag), or null for any other id. */
export function glueStripPart(id: string): string | null {
  const i = id.lastIndexOf(GLUE_TAG);
  return i < 0 ? null : id.slice(0, i);
}

/** A spline, key, loose tenon, wedge or peg piece (`CutList.splines`, `CutList.keys`, `CutList.looseTenons`, `CutList.wedges`, `CutList.pegs`): one
 *  small piece, its note said once per row, never glued up. */
const thinPiece = (id: string) => isSplinePiece(id) || isKeyPiece(id) || isLooseTenonPiece(id) || isWedgePiece(id) || isPegPiece(id);

/** One thickness group's packing (lumber yield spec; fu 269): largest-first, then (when every board has a price) the price-plan
 *  search and the swap-down. `cost` is null when any board it buys has no price. Pure in its inputs: `packMaterial` caches it by
 *  the group's exact contents (fu 558). */
function packGroup(group: Board[], sizes: StockBoard[], kerf: number, units: Units) {
  const byId = new Map(group.map((b) => [b.id, b]));
  const area = (s: StockBoard) => s.length * s.width;
  // The largest-first plan, then — only when its every board has a price — one plan per size preferred as the opener
  // (fu 269: largest-first alone paid up to 44% more). Each board is swapped down to the cheapest size that still holds
  // its parts, proved by re-packing. Without prices there is no money to compare, so the plan stays largest-first (the
  // default pine stock is unpriced; the user's approval was for price).
  const plan = (prefer: StockBoard | undefined) =>
    packOnto(group, sizes, kerf, units, prefer).bins.map((bin) => {
      const own = bin.parts.map((pp) => byId.get(pp.boardId)!);
      const holds = (s: StockBoard) => {
        const r = packOnto(own, [s], kerf, units);
        return r.bins.length === 1 && r.unplaceable.length === 0 ? r.bins[0]!.parts : null;
      };
      const fitting = sizes.filter((s) => s === bin.bin || holds(s) !== null);
      const priced = fitting.filter((s) => s.price !== null);
      const pick = priced.length > 0 ? minBy(priced, (s) => s.price!) : minBy(fitting, area);
      return { pick, fitting, parts: pick === bin.bin ? bin.parts : holds(pick)! };
    });
  // A plan's price, or null when any board it buys has none.
  const price = (p: ReturnType<typeof plan>) =>
    p.every((b) => b.pick.price !== null) ? p.reduce((sum, b) => sum + b.pick.price!, 0) : null;
  let best = plan(undefined);
  let bestPrice = price(best);
  if (bestPrice !== null) {
    for (const s of sizes) {
      const p = plan(s);
      const cost = price(p);
      // Strictly cheaper only: a tie keeps the largest-first plan (fewer boards).
      if (cost !== null && cost < bestPrice - EPS) { best = p; bestPrice = cost; }
    }
  }
  return { bins: best, cost: bestPrice };
}
type GroupPack = ReturnType<typeof packGroup>;

/** The packing of one by-the-piece material: each thickness group packed on its own sizes (`packGroup`), in thickness order.
 *  `cost` is the purchase's total, null when any board bought has no price. Factored out of `byThePiece` so a glue-up can be
 *  priced at each thickness (fu 558); `cache` keeps each group's packing by its thickness and part ids, so an option re-packs only
 *  the two groups it moves strips between (a glue strip's id and size are fixed per part and thickness, so equal keys are equal groups). */
function packMaterial(groups: ReadonlyMap<number, Board[]>, thicknesses: readonly number[], stock: readonly StockBoard[], kerf: number, units: Units, cache = new Map<string, GroupPack>()) {
  const count = new Map<string, number>();
  // fu 273: boards bought as a priced size where a SMALLER unpriced size would also hold the parts, by pair.
  const cheaperUnknown = new Map<string, { priced: StockBoard; smaller: StockBoard; boards: number }>();
  const chosen: { size: StockBoard; parts: PlacedPart[] }[] = [];
  const area = (s: StockBoard) => s.length * s.width;
  let cost: number | null = 0;
  for (const t of thicknesses) {
    const group = groups.get(t);
    if (!group) continue;
    const key = `${t}|${group.map((b) => b.id).join('\u0000')}`;
    let packed = cache.get(key);
    if (packed === undefined) {
      packed = packGroup(group, stock.filter((s) => Math.abs(s.thickness - t) <= EPS), kerf, units);
      cache.set(key, packed);
    }
    cost = cost === null || packed.cost === null ? null : cost + packed.cost;
    for (const { pick, fitting, parts } of packed.bins) {
      chosen.push({ size: pick, parts });
      const smaller = fitting.filter((s) => s.price === null && area(s) < area(pick));
      if (pick.price !== null && smaller.length > 0) {
        const alt = minBy(smaller, area);
        const key = `${pick.id}|${alt.id}`;
        const seen = cheaperUnknown.get(key);
        cheaperUnknown.set(key, { priced: pick, smaller: alt, boards: (seen?.boards ?? 0) + 1 });
      }
      count.set(pick.id, (count.get(pick.id) ?? 0) + 1);
    }
  }
  return { count, cheaperUnknown, chosen, cost };
}

function byThePiece(material: string, label: string, parts: Board[], stock: StockBoard[], shopStock: SloydDocument['stock'], units: Units, currency: string, nominal: boolean, edging: ReadonlySet<string>, rounded: ReadonlySet<string> = new Set(), glueUps: GlueUp[] = []): { entry: PurchaseEntry; bought: number; used: StockBoard[]; unpriced: StockBoard[] } {
  const notes: string[] = [];
  // A spline, key, loose tenon, wedge or peg piece's note is its ROW's (every piece of a row shares its name, `splinePieceName`,
  // `keyPieceName`, `looseTenonPieceName`, `wedgePieceName`, `pegPieceName`; a loose tenon has its own, `looseTenonPlaneNote`, fu 906 F), so it is
  // said once; every other note is pushed as before (no two other parts share a name, inv 8, so nothing else is ever merged).
  const note = (text: string, part?: Board) => { if (!(part && thinPiece(part.id) && notes.includes(text))) notes.push(text); };
  let unplaceable = 0;
  const thicknesses = [...new Set(stock.map((s) => s.thickness))].sort((a, b) => a - b);
  // Each placed part's slot, in parts order: a part at its thickness, or a glue-up (an index into `glued`) whose thickness is
  // chosen after the loop (fu 558). Groups are rebuilt from the slots, so a group's order is always the parts' order.
  const slots: ({ t: number; part: Board } | { glue: number })[] = [];
  // `texts` gives a glued part's notes at a pick: a glue-up's strips (`glueTexts`) or a lamination's layers (`laminateTexts`, fu 559).
  type Pick = { thickness: number; strips: Board[] };
  const glued: { part: Board; plan: GluePlan; pick: Pick; texts: (pick: Pick) => string[]; noteAt: number; noteCount: number }[] = [];
  // Stock and part that READ the same leave nothing to plane to say: a 19 mm part from 3/4" stock (the same whole mm),
  // or a 0.748" part from 3/4" stock (both 3/4" at display precision; fu 359, the user's ruling — imperial too).
  const planeText = (part: Board, t: number): string | null => {
    const same = formatLengthBare(t, units) === formatLengthBare(part.thickness, units);
    if (t > part.thickness + EPS && !same) {
      const stockText = tradeLength(t, units), to = formatLength(part.thickness, units);
      return isSplinePiece(part.id) ? splinePlaneNote(part.name, stockText, to)
        : isKeyPiece(part.id) ? keyPlaneNote(part.name, stockText, to)
        : isLooseTenonPiece(part.id) ? looseTenonPlaneNote(part.name, stockText, to, rounded.has(part.id))
        : isWedgePiece(part.id) ? wedgePlaneNote(part.name, stockText, wedgeFatText(part.thickness, units))
        : isPegPiece(part.id) ? pegPlaneNote(part.name, stockText, to)
        : `${part.name}: plane ${stockText} stock to ${to}`;
    }
    // A ROUND loose tenon from stock its thickness already (fu 898): its rounding is still to do.
    return rounded.has(part.id) ? looseTenonRoundNote(part.name) : null;
  };
  const planeNote = (part: Board, t: number) => { const text = planeText(part, t); if (text !== null) note(text, part); };
  // A glued part's notes at its picked thickness: the glue-up note, then the planing note when the stock reads thicker.
  const glueTexts = (part: Board, across: number, pick: { thickness: number; strips: Board[] }) => {
    const strip = pick.strips[0]!;
    const plane = planeText(part, pick.thickness);
    return [`${part.name} (${partDims(part, units)}): glue up from ${pick.strips.length} strips, ${formatSize([strip.thickness, strip.width, strip.length], units)}`
      + ` — no ${label.toLowerCase()} stock is ${formatLength(across, units)} wide`, ...(plane === null ? [] : [plane])];
  };
  // A laminated part's notes at its picked thickness (fu 559): the lamination note, then planing the stack when it reads thicker.
  const laminateTexts = (part: Board, pick: Pick) => {
    const layer = pick.strips[0]!;
    const stack = pick.strips.length * pick.thickness;
    const same = formatLengthBare(stack, units) === formatLengthBare(part.thickness, units);
    return [`${part.name} (${partDims(part, units)}): laminate from ${pick.strips.length} layers, ${formatSize([layer.thickness, layer.width, layer.length], units)}`
      + ` — no ${label.toLowerCase()} stock is ${formatLength(part.thickness, units)} thick`,
    ...(same ? [] : [`${part.name}: plane the ${formatLength(stack, units)} stack to ${formatLength(part.thickness, units)}`])];
  };
  // A scarfed part's notes at its picked thickness (fu 560): the scarf note, then the planing note when the stock reads thicker.
  const scarfTexts = (part: Board, pick: Pick) => {
    const piece = pick.strips[0]!;
    const plane = planeText(part, pick.thickness);
    return [`${part.name} (${partDims(part, units)}): scarf from ${pick.strips.length} pieces, ${formatSize([piece.thickness, piece.width, piece.length], units)}`
      + `, 1:${SCARF_SLOPE} scarfs (${formatLength(SCARF_SLOPE * part.thickness, units)} laps) — no ${label.toLowerCase()} stock is ${formatLength(grainFootprint(part).w, units)} long`,
    ...(plane === null ? [] : [plane])];
  };
  // A planed part glued in place of planing (fu 558 second half): the glue-up note says why (no size is too narrow here), then the
  // strips' own planing note when they still read thicker. At the board pick (`strips[0]` is the part), today's planing note.
  const inPlaceTexts = (part: Board, t: number, pick: Pick) => {
    if (pick.strips[0] === part) { const plane = planeText(part, t); return plane === null ? [] : [plane]; }
    const strip = pick.strips[0]!;
    const plane = planeText(part, pick.thickness);
    return [`${part.name} (${partDims(part, units)}): glue up from ${pick.strips.length} strips, ${formatSize([strip.thickness, strip.width, strip.length], units)}`
      + ` — cheaper than planing ${tradeLength(t, units)} stock`, ...(plane === null ? [] : [plane])];
  };
  // A STORED glue-up's notes at its picked thickness (fu 556): the woodworker's strips, then planing them when the stock reads thicker.
  const storedTexts = (part: Board, pick: Pick) => {
    const strip = pick.strips[0]!;
    const plane = planeText(part, pick.thickness);
    return [`${part.name} (${partDims(part, units)}): glue up from ${pick.strips.length} strips, ${formatSize([strip.thickness, strip.width, strip.length], units)}`
      + ' — as set on the part', ...(plane === null ? [] : [plane])];
  };
  const pushGlued = (part: Board, plan: GluePlan, texts: (pick: Pick) => string[]) => {
    const pick = { thickness: plan.thickness, strips: plan.strips };
    const t = texts(pick);
    slots.push({ glue: glued.length });
    glued.push({ part, plan, pick, texts, noteAt: notes.length, noteCount: t.length });
    notes.push(...t);
  };
  // The thinnest stock at least as thick as the part ON WHICH SOME SIZE HOLDS ITS FOOTPRINT (spec §3.2, amended in the plan): a
  // 10"-wide 3/4" shelf comes from 1x12 stock even when the 3/4" list stops at 1x8. Undefined when no size holds it.
  const plainThickness = (part: Board) => {
    const f = grainFootprint(part);
    return thicknesses.filter((t) => thickEnough(t, part.thickness, units))
      .find((th) => stock.some((s) => Math.abs(s.thickness - th) <= EPS && fitsIn(f, s, units)));
  };
  // A long-grain part's placement (factored out for end grain's stand-ins, fu 561): a board, a glue-up, a lamination, a scarf, or
  // a refusal note. `standIn`: an end-grain block or panel (fu 561), whose stock the end-grain rule chose; never glued for price.
  const place = (part: Board, standIn = false) => {
    const f = grainFootprint(part);
    // A STORED glue-up (stored glue-up spec §4, fu 556) governs its part before anything is derived: its N strips at every
    // thickness thick enough with a size holding one, thinnest the default, the price loop and the joint switch choosing among
    // them; the count never changes. None → its own refusal, never a derived glue-up, a board or gluing in place of planing.
    const stored = standIn || edging.has(part.id) || thinPiece(part.id) ? null : glueUpStrips(part);
    if (stored !== null) {
      const strips = glueStrips(part, stored, shopStock);
      const s0 = strips[0]!;
      const fit = thicknesses.filter((th) => thickEnough(th, part.thickness, units)
        && stock.some((s) => Math.abs(s.thickness - th) <= EPS && fitsStock(s0.length, s.length, units) && fitsStock(s0.width, s.width, units)));
      if (fit.length === 0) {
        // The real cause, in the derived path's words (fu 1074); the strip size only when a thickness is thick enough but no
        // size holds a strip.
        const why = stock.length === 0 ? `no ${label.toLowerCase()} sizes listed`
          : !thicknesses.some((th) => thickEnough(th, part.thickness, units)) ? 'too thick'
          : `its ${stored} glue-up strips are ${formatSize([s0.width, s0.length], units)}`;
        note(`${part.name} (${partDims(part, units)}) fits no ${label.toLowerCase()} stock — ${why}`, part);
        unplaceable += 1;
        return;
      }
      const others = fit.slice(1).map((th) => ({ thickness: th, strips: glueStrips(part, stored, shopStock) }));
      pushGlued(part, { thickness: fit[0]!, across: f.h, strips, others }, (pick) => storedTexts(part, pick));
      return;
    }
    const thick = thicknesses.filter((t) => thickEnough(t, part.thickness, units));
    // The thinnest stock at least as thick as the part ON WHICH SOME SIZE HOLDS ITS FOOTPRINT (spec §3.2,
    // amended in the plan): a 10"-wide 3/4" shelf comes from 1x12 stock even when the 3/4" list stops at 1x8.
    const t = thick.find((th) => stock.some((s) => Math.abs(s.thickness - th) <= EPS && fitsIn(f, s, units)));
    if (t === undefined) {
      const reason = stock.length === 0 ? `no ${label.toLowerCase()} sizes listed`
        : thick.length === 0 ? 'too thick'
        : stock.some((s) => thickEnough(s.thickness, part.thickness, units) && fitsStock(f.h, s.width, units)) ? 'too long' : 'too wide';
      // Glue-ups (glue-ups spec §3): ONLY where the answer is `too wide`, and never an edging strip or a spline piece (a spline
      // is one piece of cross-grain stock, never a glue-up: it says it fits no stock instead), so every part that gets a board
      // today gets exactly the same board. End grain was refused above.
      // A key blank is the same (keyed miters spec §6): one cross-grain piece, never glued up.
      const glue = reason === 'too wide' && !edging.has(part.id) && !thinPiece(part.id) ? gluePlan(part, stock, units, shopStock) : null;
      if (glue !== null && typeof glue !== 'string') {
        pushGlued(part, glue, (pick) => glueTexts(part, glue.across, pick));
        return;
      }
      // Face lamination (fu 559): ONLY where the answer is `too thick`, under the strips' own gate.
      const lam = reason === 'too thick' && !edging.has(part.id) && !thinPiece(part.id) ? laminatePlan(part, stock, units, shopStock) : null;
      if (lam !== null && typeof lam !== 'string') {
        pushGlued(part, lam, (pick) => laminateTexts(part, pick));
        return;
      }
      // Scarf joints (fu 560): ONLY where the answer is `too long`, under the same gate.
      const scarf = reason === 'too long' && !edging.has(part.id) && !thinPiece(part.id) ? scarfPlan(part, stock, units, shopStock) : null;
      if (scarf !== null && typeof scarf !== 'string') {
        pushGlued(part, scarf, (pick) => scarfTexts(part, pick));
        return;
      }
      const why = glue === 'too long' ? `too wide, and too long to glue up (strips need ${formatLength(shopStock.glueLength, units)} to trim)`
        : glue === 'too many' ? `too wide, and it would take more than ${GLUE_MAX_STRIPS} strips to glue up`
        : lam === 'too long' ? `too thick, and too long to laminate (layers need ${formatLength(shopStock.glueLength, units)} to trim)`
        : lam === 'too wide' ? 'too thick, and too wide to laminate'
        : lam === 'too many' ? `too thick, and it would take more than ${GLUE_MAX_STRIPS} layers to laminate`
        : scarf === 'too wide' ? 'too long, and too wide to scarf'
        : scarf === 'too many' ? `too long, and it would take more than ${GLUE_MAX_STRIPS} pieces to scarf`
        : reason;
      note(`${part.name} (${partDims(part, units)}) fits no ${label.toLowerCase()} stock — ${why}`, part);
      unplaceable += 1;
      return;
    }
    // fu 558 (second half; spec 2026-12-14-sloyd-glue-in-place-of-planing-design.md): a part planed from a thicker board may be
    // glued from thinner strips instead. The BOARD is the default pick; the glue-ups below `t`, thinner first, are the options the
    // price loop below weighs (both priced and strictly cheaper to win). Never an edging strip, a thin piece or a stand-in.
    const glue = standIn || edging.has(part.id) || thinPiece(part.id) ? null : gluePlan(part, stock, units, shopStock, t);
    if (glue !== null && typeof glue !== 'string') {
      const options = [{ thickness: glue.thickness, strips: glue.strips }, ...glue.others].sort((a, b) => a.thickness - b.thickness);
      pushGlued(part, { thickness: t, across: f.h, strips: [part], others: options }, (pick) => inPlaceTexts(part, t, pick));
      return;
    }
    planeNote(part, t);
    slots.push({ t, part });
  };
  // An end-grain stand-in can be bought as it stands: a board holds it, or the existing strip glue-up takes it (never lamination
  // or a scarf: a panel is sized to fit). Side-effect free.
  const buyable = (standIn: Board) => {
    if (plainThickness(standIn) !== undefined) return true;
    const f = grainFootprint(standIn);
    const wideEnough = stock.some((s) => thickEnough(s.thickness, standIn.thickness, units) && fitsStock(f.h, s.width, units));
    const thickEnoughSome = thicknesses.some((t) => thickEnough(t, standIn.thickness, units));
    return thickEnoughSome && !wideEnough && typeof gluePlan(standIn, stock, units, shopStock) !== 'string';
  };
  // End grain (fu 561, 274; end-grain spec): one block crosscut from a board when one holds it, else the two-glue-up method — a
  // long-grain panel, crosscut into strips `T + E` wide, turned end grain up and glued side by side. False when no panel can be bought.
  const placeEndGrain = (part: Board): boolean => {
    const solid = (id: string, name: string, thickness: number, width: number, length: number): Board => ({
      id, name, length, width, thickness, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length',
      material: part.material, cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [],
    });
    const T = part.thickness, strip = T + END_GRAIN_ALLOWANCE;
    const short = Math.min(part.length, part.width), long = Math.max(part.length, part.width);
    const block = solid(`${part.id}${GLUE_TAG}1`, `${part.name} block`, short, long, strip);
    if (plainThickness(block) !== undefined) {
      note(`${part.name} (${partDims(part, units)}): end grain — cut one block ${formatSize([short, long, strip], units)} across a board, grain up`);
      place(block, true);
      return true;
    }
    // Per thickness (ascending): N strips across the short side, then the fewest K equal panels that can each be bought.
    const plans: { t: number; strips: number; panels: number; length: number }[] = [];
    for (const t of thicknesses) {
      const strips = Math.ceil((short + shopStock.glueWidth) / t - EPS);
      for (let panels = 1; panels <= Math.min(strips, GLUE_MAX_STRIPS); panels += 1) {
        const n = Math.ceil(strips / panels);
        const length = n * strip + (n - 1) * shopStock.kerf + shopStock.glueLength;
        if (buyable(solid(`${part.id}${GLUE_TAG}p1`, `${part.name} panel`, t, long + shopStock.glueWidth, length))) {
          plans.push({ t, strips, panels, length });
          break;
        }
      }
    }
    if (plans.length === 0) return false;
    // The thickest no thicker than a strip is wide (blocks about as wide as the board is tall), else the thinnest.
    const under = plans.filter((q) => q.t <= strip + EPS);
    const pick = under.length > 0 ? under[under.length - 1]! : plans[0]!;
    const width = long + shopStock.glueWidth;
    note(`${part.name} (${partDims(part, units)}): end grain — glue ${pick.panels === 1 ? 'a long-grain panel' : `${pick.panels} long-grain panels`} `
      + `${formatSize([pick.t, width, pick.length], units)}, crosscut ${pick.strips} strips ${formatLength(strip, units)} wide, turn them end grain up and glue them side by side`);
    for (let k = 1; k <= pick.panels; k += 1) {
      place(solid(`${part.id}${GLUE_TAG}p${k}`, pick.panels === 1 ? `${part.name} panel` : `${part.name} panel ${k} of ${pick.panels}`, pick.t, width, pick.length), true);
    }
    return true;
  };
  for (const part of parts) {
    if (part.grain === 'thickness') {
      if (edging.has(part.id) || thinPiece(part.id)) {
        // An edging strip or a thin piece is one piece of stock; end grain stays refused for it, as before fu 561.
        note(`${part.name} (${partDims(part, units)}) has end grain — not priced as ${label.toLowerCase()} stock`, part);
        unplaceable += 1;
      } else if (!placeEndGrain(part)) {
        note(`${part.name} (${partDims(part, units)}) fits no ${label.toLowerCase()} stock — end grain, and no panel can be glued up for it`);
        unplaceable += 1;
      }
      continue;
    }
    place(part);
  }

  const groupsOf = () => {
    const groups = new Map<number, Board[]>();
    const add = (t: number, boards: Board[]) => groups.set(t, [...(groups.get(t) ?? []), ...boards]);
    for (const slot of slots) if ('glue' in slot) add(glued[slot.glue]!.pick.thickness, glued[slot.glue]!.pick.strips); else add(slot.t, [slot.part]);
    return groups;
  };
  // fu 558 (first half): a glued part's thickness by price. One part at a time, in parts order, every other glued part held at its
  // current pick; the material's WHOLE purchase is priced per option (strips share boards). An option replaces the pick only when
  // both totals are priced and it is strictly cheaper; a tie keeps the earlier (the default, then the thinner). The count at each
  // thickness is `gluePlan`'s fewest.
  const packs = new Map<string, GroupPack>();
  for (const g of glued) {
    if (g.plan.others.length === 0) continue;
    const base = packMaterial(groupsOf(), thicknesses, stock, shopStock.kerf, units, packs).cost;
    // Work saved, not a rule: with `base` null, `cost < best.cost - EPS` is false for every option (null - EPS is -EPS), so the
    // default would be kept anyway. An unpriced purchase on either side keeps the default.
    if (base === null) continue;
    const start = g.pick;
    let best = { pick: start, cost: base };
    for (const option of g.plan.others) {
      g.pick = option;
      const cost = packMaterial(groupsOf(), thicknesses, stock, shopStock.kerf, units, packs).cost;
      if (cost !== null && cost < best.cost - EPS) best = { pick: option, cost };
    }
    g.pick = best.pick;
  }
  // fu 558 second half, the joint switch (final review I2; spec addendum): parts that share boards never move one at a time (two
  // planed shelves on one board: each alone pays for its strips AND the board its partner keeps). So, thinnest first, every glued
  // part offering a pick at `u` and not already there moves to it TOGETHER; kept only when both totals are priced and strictly
  // cheaper, else all go back. One pass; no subsets.
  for (const u of thicknesses) {
    const moves = glued.flatMap((g) => {
      if (Math.abs(g.pick.thickness - u) <= EPS) return [];
      const to = [{ thickness: g.plan.thickness, strips: g.plan.strips }, ...g.plan.others].find((o) => Math.abs(o.thickness - u) <= EPS);
      return to === undefined ? [] : [{ g, from: g.pick, to }];
    });
    if (moves.length === 0) continue;
    const base = packMaterial(groupsOf(), thicknesses, stock, shopStock.kerf, units, packs).cost;
    if (base === null) continue; // Work saved, not a rule: `cost < null - EPS` is false, so the move would be undone anyway.
    for (const m of moves) m.g.pick = m.to;
    const cost = packMaterial(groupsOf(), thicknesses, stock, shopStock.kerf, units, packs).cost;
    if (cost === null || !(cost < base - EPS)) for (const m of moves) m.g.pick = m.from;
  }
  // The notes follow each pick, in the part's own place (last first, so the earlier places stay put).
  for (const g of [...glued].reverse()) notes.splice(g.noteAt, g.noteCount, ...g.texts(g.pick));
  const { count, cheaperUnknown, chosen } = packMaterial(groupsOf(), thicknesses, stock, shopStock.kerf, units, packs);
  // fu 563: each glue-up's final pieces, for the Labels sheet; a planed part's board pick (fu 558) is not a glue-up.
  for (const g of glued) if (g.pick.strips[0] !== g.part) glueUps.push({ partId: g.part.id, pieces: g.pick.strips });

  for (const { priced, smaller, boards } of cheaperUnknown.values()) {
    note(boards === 1
      ? `1 board priced as ${sizeDims(priced, units, nominal)} — a ${sizeDims(smaller, units, nominal)} would hold its parts (no price set)`
      : `${boards} boards priced as ${sizeDims(priced, units, nominal)} — a ${sizeDims(smaller, units, nominal)} would hold each one's parts (no price set)`);
  }
  const used = stock.filter((s) => count.has(s.id));
  const cost = used.some((s) => s.price === null) ? null : used.reduce((n, s) => n + count.get(s.id)! * s.price!, 0);
  const lines = used.length > 0 ? [`Buy ${used.map((s) => `${count.get(s.id)} × ${sizeDims(s, units, nominal)}`).join(', ')} · ${priceText(cost, currency)}`] : [];
  const layouts = used.map((s) => {
    const dims = sizeDims(s, units, nominal);
    return {
      key: s.id,
      title: `${dims} — board`,
      stock: { length: s.length, width: s.width, rotate: 'grain' as const },
      // Actual dimensions on purpose: nothing reads `sheet` for a Buying layout (it is the sheet-goods unplaceable noun); the caption names the section.
      nesting: { sheets: chosen.filter((c) => c.size === s).map((c) => ({ parts: c.parts })), unplaceable: [], label: '', sheet: sizeDims(s, units, false) },
    };
  });
  // The stock its line buys (fu 995): every board counted, at its stored (ACTUAL) size; glue-up strips are inside these boards.
  const bought = used.reduce((n, s) => n + count.get(s.id)! * s.thickness * s.width * s.length, 0);
  // Nothing bought is not "priced at $0" (final review): null, and with no buy line it is not counted as unpriced.
  // fu 1136 (a): the smaller unpriced sizes fu 273's notes name, so Buying can offer a project price for each.
  const unpriced = [...new Set([...cheaperUnknown.values()].map((c) => c.smaller))];
  return { entry: { material, label, mode: 'piece', lines, notes, layouts, cost: used.length > 0 ? cost : null, unplaceable }, bought, used, unpriced };
}

/** Tape to buy (edge banding spec §4.4): per tape type, the runs' total rounded UP to whole feet (what is bought is rounded,
 *  inv 18); priced by the foot; metric reads metres to 0.1 with the bought feet beside. Null when nothing is taped. `cost` is
 *  null only when no line is priced; `unpriced` counts the lines with no price. */
function tapeToBuy(doc: FlatDocument, currency: string): { banding: Purchase['banding']; unpriced: number } {
  const inches = new Map<string, number>();
  for (const b of doc.boards) for (const r of tapeRuns(b, doc.bandTypes)) inches.set(r.type.id, (inches.get(r.type.id) ?? 0) + r.length);
  if (inches.size === 0) return { banding: null, unpriced: 0 };
  let cost = 0;
  let priced = false;
  let unpriced = 0;
  const lines = doc.bandTypes.filter((t): t is TapeBand => t.kind === 'tape' && inches.has(t.id)).map((t) => {
    const total = inches.get(t.id)!;
    const feet = Math.ceil(total / 12 - EPS);
    const c = t.pricePerFoot === null ? null : feet * t.pricePerFoot;
    if (c === null) unpriced++; else { cost += c; priced = true; }
    const amount = isMetric(doc.units) ? `${(total * 0.0254).toFixed(1)} m, buy ${feet}′` : `buy ${feet}′`;
    return `${t.name}, ${tradeLength(t.tapeWidth, doc.units)} wide: ${amount} · ${priceText(c, currency)}`;
  });
  return { banding: { lines, cost: priced ? cost : null }, unpriced };
}

/**
 * What to buy and what it costs (lumber yield and cost spec §3). Pure. Takes the cut list already built
 * from `doc`, so its groups (material x thickness, exact `stockInches`, sheet nesting) are the ones the
 * sheet shows above. Costs are summed exactly; only `formatMoney` rounds.
 *
 * The by-the-piece packer is a HEURISTIC, not an optimum: open the largest size that fits, then swap each
 * board down to the cheapest size that still holds its parts, proved by re-packing them.
 */
/** Buying's unpriced tail: materials, band types (fu 395(3)) and hardware items (hardware spec §4.2) counted apart; one kind
 *  alone reads as it always did, two or three join as `a, b and c`. */
function unpricedTail(materials: number, bandTypes: number, hardware: number): string {
  const n = (k: number, word: string) => `${k} ${word}${k === 1 ? '' : 's'}`;
  const parts = [
    materials > 0 ? n(materials, 'material') : '',
    bandTypes > 0 ? n(bandTypes, 'band type') : '',
    hardware > 0 ? n(hardware, 'hardware item') : '',
  ].filter(Boolean);
  if (parts.length === 0) return '';
  const list = parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `(${list} ${(materials || bandTypes || hardware) === 1 && parts.length === 1 ? 'has' : 'have'} no price)`;
}

/** Hardware to buy (hardware spec §4.2): packs rounded UP (what is bought is rounded, inv 18), priced per pack. Null when
 *  there is none. `cost` is null only when no line is priced; `unpriced` counts the lines with no price. */
function hardwareToBuy(hardware: readonly HardwareTotal[], currency: string): { hardware: Purchase['hardware']; unpriced: number } {
  if (hardware.length === 0) return { hardware: null, unpriced: 0 };
  let cost = 0;
  let priced = false;
  let unpriced = 0;
  const lines = hardware.map(({ type, total }) => {
    const packs = Math.ceil(total / type.packSize);
    const c = type.pricePerPack === null ? null : packs * type.pricePerPack;
    if (c === null) unpriced++; else { cost += c; priced = true; }
    const what = type.packSize === 1 ? `buy ${total}` : `${total}, buy ${packs} pack${packs === 1 ? '' : 's'} of ${type.packSize}`;
    return `${type.name}: ${what} · ${priceText(c, currency)}`;
  });
  return { hardware: { lines, cost: priced ? cost : null }, unpriced };
}

/**
 * What to buy. `bought` (fu 995), when given, is filled with the stock bought: cubic inches per material, exactly what its lines
 * buy (board feet: each line's `net × wasteFactor`; sheets: each line's sheets × the sheet's area × that line's thickness; by the
 * piece: each board bought at its actual size). A volume, never a weight: `weight.ts` weighs it (inv 63). Kept beside the purchase,
 * never in it, so every purchase is byte for byte as before. `glueUps` (fu 563), when given, is filled the same way with every
 * by-the-piece glue-up's final pieces (`GlueUp`), the Labels sheet's source.
 */
export function buildPurchase(doc: FlatDocument, list: CutList, browserShop: ShopSettings, hardwareList: readonly HardwareTotal[] = [], bought = new Map<string, number>(), glueUps: GlueUp[] = [], sizes = new Map<string, PieceSizes>()): Purchase {
  const catalog = catalogOf(doc);
  const browserBuying = (m: string) => browserShop.materials[m] ?? defaultBuying(m, catalog.get(m)?.nominal === true);
  // fu 265 (project prices spec D2): the ONE place a project's prices enter; everything below reads this shop.
  const shop = projectShop(browserShop, doc.prices, browserBuying);
  // fu 270: every price Buying prints is in the shop's currency (absent = US dollars).
  const currency = shop.currency ?? 'USD';
  const stock = proudCutStock(doc);
  // Edging strips follow the parts in `cutStock`; they are never glued up (glue-ups spec §3).
  const edging = new Set(stock.slice(doc.boards.length).map((b) => b.id));
  // Groups' materials first, then a spline-only one (a picked spline material, through splines spec §6a), then a key-only one
  // (a picked key material, keyed miters spec §6), in piece order.
  const keyPieces = list.keys?.pieces ?? [];
  // Loose tenons (loose tenons spec §5): part A's material, or a picked one (fu 900) that may be no group's; packed as keys are.
  const loosePieces = list.looseTenons?.pieces ?? [];
  // The ROUND tenons' pieces (fu 898): their notes say to round the edges over.
  const rounded = new Set((list.looseTenons?.rows ?? []).filter((r) => r.round).flatMap((r) => r.pieceIds));
  // Wedges (fu 751): the wedged part's material, packed as loose tenons are, after them.
  const wedgePieces = list.wedges?.pieces ?? [];
  // Drawbore pegs (fu 1057): the mortised part's material, packed as wedges are, after them.
  const pegPieces = list.pegs?.pieces ?? [];
  const materials = [...new Set([...list.groups.map((g) => g.material), ...(list.splines?.pieces ?? []).map((b) => b.material),
    ...keyPieces.map((b) => b.material), ...loosePieces.map((b) => b.material), ...wedgePieces.map((b) => b.material), ...pegPieces.map((b) => b.material)])];
  // The splines (splined miters spec §6): each a piece of its material (its picked material, else part a's, C4: a spline-only material has no group), packed
  // as any part. Board-foot and sheet materials buy them at their own thickness: a 1/8" spline never shares a 3/4" sheet.
  const splinePieces = list.splines?.pieces ?? [];
  // One material's pieces of one kind (splines, or keys: keyed miters spec §6, packed as a spline is), by thickness, thickest first.
  const piecesIn = (pieces: readonly Board[], m: string) => {
    const by = new Map<string, Board[]>();
    for (const b of pieces) {
      if (b.material !== m) continue;
      const t = formatLength(b.thickness, doc.units);
      by.set(t, [...(by.get(t) ?? []), b]);
    }
    return [...by.values()].sort((a, b) => b[0]!.thickness - a[0]!.thickness);
  };
  const splinesIn = (m: string) => piecesIn(splinePieces, m);
  const keysIn = (m: string) => piecesIn(keyPieces, m);
  const looseIn = (m: string) => piecesIn(loosePieces, m);
  const wedgesIn = (m: string) => piecesIn(wedgePieces, m);
  const pegsIn = (m: string) => piecesIn(pegPieces, m);
  const built: PurchaseEntry[] = materials.map((m) => {
    const label = catalog.label(m);
    const nominal = catalog.get(m)?.nominal === true;
    const buying = shop.materials[m] ?? defaultBuying(m, nominal);
    const groups = list.groups.filter((g) => g.material === m);
    if (buying.mode === 'piece' && !isSheetGood(m)) {
      const parts = [...stock.filter((b) => b.material === m), ...splinePieces.filter((b) => b.material === m), ...keyPieces.filter((b) => b.material === m),
        ...loosePieces.filter((b) => b.material === m), ...wedgePieces.filter((b) => b.material === m), ...pegPieces.filter((b) => b.material === m)];
      const { entry, bought: v, used, unpriced } = byThePiece(m, label, parts, buying.stock, doc.stock, doc.units, currency, nominal, edging, rounded, glueUps);
      bought.set(m, v);
      sizes.set(m, { bought: used, unpriced });
      return entry;
    }
    if (buying.mode === 'board-foot' && !isSheetGood(m)) {
      // A stored glue-up's strips (fu 556) for the Labels sheet, in both board-foot paths (before the rough branch returns).
      for (const b of stock.slice(0, doc.boards.length)) {
        const n = b.material === m ? glueUpStrips(b) : null;
        if (n !== null) glueUps.push({ partId: b.id, pieces: glueStrips(b, n, doc.stock) });
      }
      const price = buying.pricePerBoardFoot;
      let sum = 0;
      // `basis` names what the board feet before waste are: `net` (finished volume), or on a rough line `at 4/4` (the tallied
      // volume; fu 1029, the user's wording).
      const line = (what: string, net: number, basis = 'net') => {
        const buy = net * buying.wasteFactor;
        bought.set(m, (bought.get(m) ?? 0) + buy);
        const cost = price === null ? null : (buy / INCHES_PER_BOARD_FOOT) * price;
        sum += cost ?? 0;
        return `${what}: buy ${formatBoardFeet(buy)} (${formatBoardFeet(net)} ${basis} × ${buying.wasteFactor}) · ${priceText(cost, currency)}`;
      };
      // fu 786 (the user's ruling): splines, keys, loose tenons, wedges (fu 751) and pegs (fu 1057) are resawn from the material's own lumber, so each thickness of
      // them FOLDS into the line of the THINNEST group of the material at least as thick (the board they come out of with the
      // least waste), its label naming them (`foldedStockLabel`; the anti-goal "a spline missing from Buying" binds). Only a
      // thickness no group can supply (a spline-only material, or thicker than every part) keeps a line of its own, after the
      // parts', splines then keys then loose tenons then wedges then pegs, as before. A material with none of them prints exactly the group lines.
      const net = (ps: readonly Board[]) => ps.reduce((n, b) => n + b.length * b.width * b.thickness, 0);
      const extra = new Map<CutListGroup, { volume: number; what: string[] }>();
      const own: [string, number][] = [];
      const thin: [Board[][], (t: number, l?: string) => string, (t: number) => string][] = [
        [splinesIn(m), (t, l = label) => splineStockLabel(l, t, doc.units), (t) => foldedPart(t, 'splines', doc.units)],
        [keysIn(m), (t, l = label) => keyStockLabel(l, t, doc.units), (t) => foldedPart(t, 'keys', doc.units)],
        [looseIn(m), (t, l = label) => looseTenonStockLabel(l, t, doc.units), (t) => foldedPart(t, 'loose tenons', doc.units)],
        [wedgesIn(m), (t, l = label) => wedgeStockLabel(l, t, doc.units), (t) => foldedPart(t, 'wedges', doc.units)],
        [pegsIn(m), (t, l = label) => pegStockLabel(l, t, doc.units), (t) => foldedPart(t, 'pegs', doc.units)],
      ];
      if (isRough(buying)) {
        // fu 271: rough lumber. Boards re-bucket by quarter class; an area (length x width) is bought at the class's tally
        // thickness. Thin pieces fold into the thinnest class line that holds them (their NET volume, as fu 786), else a line of
        // their own at their class, tallied. A group past what the table's thickest row planes to keeps today's line, with a note: nothing drops out.
        // The class and the tally are decided PER BOARD, by its own exact thickness: a group merges thicknesses that print alike (13/16"
        // and 21 mm), so the group's own `thickness` (its first board's) would price both by visit order. The boards are the ones the
        // cut list summed (`cutStock`: parts at their core size, then edging strips), found again through the rows' ids.
        const byId = new Map(stock.map((b) => [b.id, b]));
        const table = surfacingOf(shop);
        const byClass = new Map<RoughSize, { area: number; thicknesses: Set<number> }>();
        const tooThick: { group: CutListGroup; volume: number }[] = [];
        for (const g of groups) {
          let thick = 0;
          let any = false;
          for (const id of g.rows.flatMap((r) => [...r.boardIds, ...r.stripIds])) {
            const b = byId.get(id);
            if (b === undefined) continue;
            const q = roughFor(table, b.thickness, doc.units);
            // A stored glue-up (fu 556) buys its strips' area, allowances included (`stockFace`); any other board its own.
            if (q === null) { thick += stockFace(b, doc.stock) * b.thickness; any = true; continue; }
            const e = byClass.get(q) ?? { area: 0, thicknesses: new Set<number>() };
            e.area += stockFace(b, doc.stock);
            e.thicknesses.add(b.thickness);
            byClass.set(q, e);
          }
          if (any) tooThick.push({ group: g, volume: thick });
        }
        const classes = table.filter((q) => byClass.has(q));
        const fold = new Map<RoughSize, { volume: number; what: string[] }>();
        const ownRough: [string, number, string][] = [];
        for (const [sets, ownLabel, part] of thin) {
          for (const ps of sets) {
            const t = ps[0]!.thickness;
            const host = classes.find((q) => thickEnough(q.surfaced, t, doc.units));
            if (host !== undefined) {
              const e = fold.get(host) ?? { volume: 0, what: [] };
              fold.set(host, { volume: e.volume + net(ps), what: [...e.what, part(t)] });
              continue;
            }
            const q = roughFor(table, t, doc.units);
            if (q === null) ownRough.push([ownLabel(t), net(ps), 'net']);
            else {
              ownRough.push([ownLabel(t, `${label} ${roughName(q.tally, doc.units)}`), (net(ps) / t) * q.tally, `at ${roughName(q.tally, doc.units)}`]);
            }
          }
        }
        const roughLines = classes.map((q) => {
          const c = byClass.get(q)!;
          const ts = [...new Set([...c.thicknesses].sort((a, b) => a - b).map((t) => formatLength(t, doc.units)))];
          const e = fold.get(q);
          const head = `${label} — ${roughName(q.tally, doc.units)} (${ts.join(', ')} parts)`;
          const volume = c.area * q.tally;
          return e ? line(foldedStockLabel(head, e.what), volume + e.volume, `at ${roughName(q.tally, doc.units)}`) : line(head, volume, `at ${roughName(q.tally, doc.units)}`);
        });
        const thickOrder = tooThick.sort((a, b) => a.group.thickness - b.group.thickness);
        for (const { group, volume } of thickOrder) roughLines.push(line(group.label, volume));
        for (const [what, v, basis] of ownRough) roughLines.push(line(what, v, basis));
        // The part is past what the table's THICKEST-PLANING row yields (planed sizes need not rise with bought ones, review
        // M1), so the note names that row and says "planes to" (the user's wording, 2026-12-12): a 4" part is not thicker than
        // 16/4 bought, only than what 16/4 planes to.
        const top = table.reduce((a, b) => (b.surfaced > a.surfaced ? b : a));
        const roughNotes = thickOrder.map(({ group: g }) => `${g.label}: thicker than ${roughName(top.tally, doc.units)} planes to, priced at its own thickness`);
        return { material: m, label, mode: 'board-foot', lines: roughLines, notes: roughNotes, layouts: [], cost: price === null ? null : sum, unplaceable: 0 };
      }
      for (const [sets, ownLabel, part] of thin) {
        for (const ps of sets) {
          const t = ps[0]!.thickness;
          const host = groups.filter((g) => thickEnough(g.thickness, t, doc.units)).reduce<CutListGroup | null>((a, g) => (a === null || g.thickness < a.thickness ? g : a), null);
          if (host === null) { own.push([ownLabel(t), net(ps)]); continue; }
          const e = extra.get(host) ?? { volume: 0, what: [] };
          extra.set(host, { volume: e.volume + net(ps), what: [...e.what, part(t)] });
        }
      }
      const lines = groups.map((g) => {
        const e = extra.get(g);
        return e ? line(foldedStockLabel(g.label, e.what), g.stockInches + e.volume) : line(g.label, g.stockInches);
      });
      for (const [what, v] of own) lines.push(line(what, v));
      return { material: m, label, mode: 'board-foot', lines, notes: [], layouts: [], cost: price === null ? null : sum, unplaceable: 0 };
    }
    if (isGlass(m)) {
      // Glass spec G3: each group's pieces at their own size, by area. Nothing thin is made of it (G4), so a group is all there is.
      const price = buying.mode === 'area' ? buying.pricePerSquareFoot : null;
      const costOf = (g: CutListGroup) => (price === null ? null : (g.stockInches / INCHES_PER_SQUARE_FOOT) * price);
      bought.set(m, groups.reduce((n, g) => n + g.stockInches * g.thickness, 0));
      const lines = groups.map((g) => {
        const n = g.rows.reduce((q, r) => q + r.qty, 0);
        return `${g.label}: ${n} piece${n === 1 ? '' : 's'} cut to size, ${formatSquareFeet(g.stockInches)} · ${priceText(costOf(g), currency)}`;
      });
      return { material: m, label, mode: 'area', lines, notes: [], layouts: [], cost: price === null ? null : groups.reduce((n, g) => n + costOf(g)!, 0), unplaceable: 0 };
    }
    const price = buying.mode === 'sheet' ? buying.pricePerSheet : null;
    let sum = 0;
    let unplaceable = 0;
    const sheetOf = catalog.get(m)?.sheet;
    const line = (what: string, nesting: Nesting | undefined, thickness: number) => {
      const n = nesting?.sheets.length ?? 0;
      if (sheetOf) bought.set(m, (bought.get(m) ?? 0) + n * sheetOf.length * sheetOf.width * thickness);
      unplaceable += nesting?.unplaceable.length ?? 0;
      const cost = price === null ? null : n * price;
      sum += cost ?? 0;
      return `${what}: buy ${n} sheet${n === 1 ? '' : 's'} · ${priceText(cost, currency)}`;
    };
    const lines = groups.map((g) => line(g.label, g.nesting, g.thickness));
    // Splines, then keys, then loose tenons, then wedges, then pegs: their own nesting per thickness on the material's sheet, drawn in Buying (a
    // cut-list group draws its own).
    const notes: string[] = [];
    const layouts: PurchaseEntry['layouts'] = [];
    const sheet = catalog.get(m)?.sheet;
    // The guard is for the type only: this branch is reached only by a sheet good (`validateBuying` pairs sheet mode with sheet
    // goods, and a solid material falls to its default board-foot or piece mode above), and every sheet good but glass (above) has a `sheet`.
    const thin = sheet ? [
      ...splinesIn(m).map((ps) => ({ ps, kind: 'splines', what: splineStockLabel(label, ps[0]!.thickness, doc.units) })),
      ...keysIn(m).map((ps) => ({ ps, kind: 'keys', what: keyStockLabel(label, ps[0]!.thickness, doc.units) })),
      ...looseIn(m).map((ps) => ({ ps, kind: 'loose', what: looseTenonStockLabel(label, ps[0]!.thickness, doc.units) })),
      ...wedgesIn(m).map((ps) => ({ ps, kind: 'wedges', what: wedgeStockLabel(label, ps[0]!.thickness, doc.units) })),
      ...pegsIn(m).map((ps) => ({ ps, kind: 'pegs', what: pegStockLabel(label, ps[0]!.thickness, doc.units) })),
    ] : [];
    for (const { ps, kind, what } of thin) {
      const nesting = buildNesting(ps, sheet!, doc.stock.kerf, doc.units);
      lines.push(line(what, nesting, ps[0]!.thickness));
      // Said once per Splines, Keys, Loose tenons, Wedges or Pegs row: its pieces share one name (`splinePieceName`, `keyPieceName`,
      // `looseTenonPieceName`, `wedgePieceName`, `pegPieceName`).
      for (const p of nesting.unplaceable) {
        const text = `${p.name} (${p.dims}) does not fit a ${nesting.sheet} sheet.`;
        if (!notes.includes(text)) notes.push(text);
      }
      if (nesting.sheets.length > 0) layouts.push({ key: `${kind}|${ps[0]!.thickness}`, title: `${what} — sheet`, stock: sheet!, nesting });
    }
    return { material: m, label, mode: 'sheet', lines, notes, layouts, cost: price === null ? null : sum, unplaceable };
  });

  const { banding, unpriced: tapeUnpriced } = tapeToBuy(doc, currency);
  const { hardware, unpriced: hardwareUnpriced } = hardwareToBuy(hardwareList, currency);
  // fu 265 (D6): an entry whose material the project prices says which price it used, first among its notes; then its sized
  // prices' (fu 1136 (a), P6), in the order set.
  const entries = built.map((e) => {
    const note = projectPriceNote(e.material, e.label, projectPriceOf(doc.prices, e.material), browserBuying(e.material), currency);
    const nominal = catalog.get(e.material)?.nominal === true;
    const pieces = piecePriceNotes(doc.prices, e.material, e.label, browserBuying(e.material), sizes.get(e.material)?.bought ?? [], currency, (s) => sizeDims(s, doc.units, nominal));
    const first = [...(note === null ? [] : [note]), ...pieces];
    return first.length === 0 ? e : { ...e, notes: [...first, ...e.notes] };
  });
  const total = entries.reduce((n, e) => n + (e.cost ?? 0), 0) + (banding?.cost ?? 0) + (hardware?.cost ?? 0);
  // A material is unpriced when it has something to buy (a buy line) but no cost; one that bought nothing is not.
  const unpriced = entries.filter((e) => e.cost === null && e.lines.length > 0).length;
  const unplaced = entries.reduce((n, e) => n + e.unplaceable, 0);
  const tail = [
    unpricedTail(unpriced, tapeUnpriced, hardwareUnpriced),
    unplaced > 0 ? `(${unplaced} part${unplaced === 1 ? '' : 's'} not placed)` : '',
  ].filter(Boolean).join(' ');
  const amount = entries.some((e) => e.cost !== null) || banding?.cost != null || hardware?.cost != null ? formatMoney(total, currency) : '—';
  return { entries, banding, hardware, total, totalLabel: `Estimated materials: ${amount}${tail ? ` ${tail}` : ''}` };
}

/** fu 786: one kind of thin piece folded into a board-foot line, `the 1/8" splines`. Draft words (copy review fu 1013). */
function foldedPart(thickness: number, kind: 'splines' | 'keys' | 'loose tenons' | 'wedges' | 'pegs', units: Units): string {
  return `the ${formatLength(thickness, units)} ${kind}`;
}

/** fu 786: a board-foot group line that also buys thin pieces resawn from it, `Oak — 3/4" with the 1/8" splines and the 1/4"
 *  loose tenons`. Draft words (copy review fu 1013). */
function foldedStockLabel(group: string, parts: readonly string[]): string {
  const list = parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)!}`;
  return `${group} with ${list}`;
}
