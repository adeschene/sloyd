import type { PieceSize, ProjectPrice } from './types';
import { isGlass, isSheetGood } from './types';
import { BUILT_IN_MATERIAL_IDS } from './materials';
import type { MaterialBuying, ShopSettings } from './purchase';
import { currencySymbol, formatMoney } from '../units/quantity';
import { formatLength, imperialAt } from '../units/length';

/**
 * Per-project prices (fu 265, project prices spec): the ONE home of what a project's price means. A `ProjectPrice` is per board
 * foot for a solid, per sheet for a sheet good and per square foot for glass, the unit DERIVED from the material's kind (inv 49), never stored (D1). A SIZED
 * price (fu 1136 (a), piece prices spec) is a solid's price per board of one size, for a browser that buys it by the piece.
 */

/** A size as the Materials dialog's stock table reads it (1/64", fu 1050 (a)'s rule): the piece prices spec's P2 match key. */
export function pieceSizeKey(s: PieceSize): string {
  return [s.thickness, s.width, s.length].map((v) => formatLength(v, imperialAt(64))).join(' × ');
}

/** Whether two board sizes are the same size (P2): every dimension reads the same at 1/64". */
export const sameSize = (a: PieceSize, b: PieceSize): boolean => pieceSizeKey(a) === pieceSizeKey(b);

const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
/** A stored size, or null when it is not one (an object of three positive finite numbers). */
function validSize(raw: unknown): PieceSize | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const { thickness, width, length } = raw as Record<string, unknown>;
  return positive(thickness) && positive(width) && positive(length) ? { thickness, width, length } : null;
}

/** The shop's rule for a price (`validPrice`), null excluded: no price is no entry (D1). */
export const validProjectPrice = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Whether a material id may hold a project price in a document carrying `customIds`: a built-in, or one of its own (D8). */
export function priceableMaterial(material: string, customIds: readonly { id: string }[]): boolean {
  return BUILT_IN_MATERIAL_IDS.has(material) || customIds.some((m) => m.id === material);
}

/**
 * The loader's rule (D8): an array of well-formed entries whose material is known (`known`: built-ins and the file's custom
 * materials), the FIRST per material; anything else is dropped; a non-array is `[]`. A sized entry (piece prices spec P3): the
 * FIRST per material and size (`sameSize`), apart from the unsized one; a malformed `size`, or one on a sheet good, drops it.
 */
export function validatePrices(raw: unknown, known: ReadonlySet<string>): ProjectPrice[] {
  if (!Array.isArray(raw)) return [];
  const out: ProjectPrice[] = [];
  const seen = new Set<string>();
  for (const e of raw) {
    if (typeof e !== 'object' || e === null) continue;
    const { material, price, size } = e as Record<string, unknown>;
    if (typeof material !== 'string' || !known.has(material) || !validProjectPrice(price)) continue;
    const s = size === undefined ? null : validSize(size);
    if (size !== undefined && (s === null || isSheetGood(material))) continue;
    const key = s === null ? material : `${material}\n${pieceSizeKey(s)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s === null ? { material, price } : { material, size: s, price });
  }
  return out;
}

/** The store's refusals (D4; draft words): a price the loader would drop, and a material the project cannot price. */
export const PROJECT_PRICE_REFUSED = 'Price must be a number or empty.';
export const PROJECT_PRICE_NO_MATERIAL = 'This project has no such material to price.';
/** A sized price on a sheet good, or a size that is not one (P4; draft words; no field offers either). */
const PROJECT_PRICE_NO_SIZE = 'Only a solid bought by the piece has a price per board.';

/** The project's (unsized) price for `material`, or undefined. */
export function projectPriceOf(prices: readonly ProjectPrice[] | undefined, material: string): number | undefined {
  return prices?.find((p) => p.material === material && p.size === undefined)?.price;
}

/** The project's price per board of `size` for `material` (P2), or undefined. */
export function piecePriceOf(prices: readonly ProjectPrice[] | undefined, material: string, size: PieceSize): number | undefined {
  return prices?.find((p) => p.material === material && p.size !== undefined && sameSize(p.size, size))?.price;
}

/** The sizes the project prices for `material`, in the order set (P5). */
export function pricedSizes(prices: readonly ProjectPrice[] | undefined, material: string): PieceSize[] {
  return (prices ?? []).flatMap((p) => (p.material === material && p.size !== undefined ? [p.size] : []));
}

/** The store's rule (P4): whether a price may be set for `material` at `size` (unsized always; sized only on a solid, at a
 *  real size). The words when not. */
export function pieceSizeRefusal(material: string, size: PieceSize | undefined): string | null {
  if (size === undefined) return null;
  return isSheetGood(material) || validSize(size) === null ? PROJECT_PRICE_NO_SIZE : null;
}

/** Whether a project price for `material` applies to how the shop buys it (D2): by the board foot for a solid, by the sheet for a
 *  sheet good, by the square foot for glass. A solid bought by the piece keeps the shop's piece prices. */
function priceApplies(material: string, buying: MaterialBuying): boolean {
  return buying.mode === (isGlass(material) ? 'area' : isSheetGood(material) ? 'sheet' : 'board-foot');
}

/** The shop's one price of a material not bought by the piece, per its unit. */
const unitPrice = (b: MaterialBuying): number | null =>
  (b.mode === 'sheet' ? b.pricePerSheet : b.mode === 'area' ? b.pricePerSquareFoot : b.mode === 'board-foot' ? b.pricePerBoardFoot : null);

/**
 * The shop Buying reads (D2): the shop with each applicable project price written into its material's entry. The SAME object
 * when the project has none. `buyingOf` is the shop's entry for a material (its stored one, or the default). A sized price (P2)
 * is written into EVERY stock size of a piece-bought material that is the same size (`sameSize`), so the packer, the price-plan
 * search and every price note read it as the browser's; on a material bought otherwise it is not used.
 */
export function projectShop(shop: ShopSettings, prices: readonly ProjectPrice[] | undefined, buyingOf: (m: string) => MaterialBuying): ShopSettings {
  if (!prices || prices.length === 0) return shop;
  const materials = { ...shop.materials };
  for (const { material, price, size } of prices) {
    if (size !== undefined) {
      const b = materials[material] ?? buyingOf(material);
      if (b.mode === 'piece') materials[material] = { ...b, stock: b.stock.map((s) => (sameSize(s, size) ? { ...s, price } : s)) };
      continue;
    }
    const b = buyingOf(material);
    if (!priceApplies(material, b)) continue;
    materials[material] = b.mode === 'sheet' ? { ...b, pricePerSheet: price } : b.mode === 'area' ? { ...b, pricePerSquareFoot: price } : b.mode === 'board-foot' ? { ...b, pricePerBoardFoot: price } : b;
  }
  return { ...shop, materials };
}

const unit = (material: string) => (isGlass(material) ? 'per sq ft' : isSheetGood(material) ? 'per sheet' : 'per bd ft');

/** The Buying entry's field label (D3, D6; draft words). */
export function projectPriceLabel(material: string, currency: string): string {
  return `This project's price ${unit(material)} (${currencySymbol(currency)})`;
}

/** The field's placeholder (D3): the browser's price as typed, or `No price`. */
export function browserPricePlaceholder(material: string, buying: MaterialBuying): string {
  if (!priceApplies(material, buying)) return 'Not used';
  const v = unitPrice(buying);
  return v === null ? 'No price' : String(v);
}

/** The Buying entry's note about a project price (D6; draft words), or null when the project has none for it. */
export function projectPriceNote(material: string, label: string, project: number | undefined, buying: MaterialBuying, currency: string): string | null {
  if (project === undefined) return null;
  if (!priceApplies(material, buying)) return `This project's price ${unit(material)} is not used: this browser buys ${label} by the piece.`;
  const browser = unitPrice(buying);
  return `Priced at this project's ${formatMoney(project, currency)} ${unit(material)} (this browser: ${browser === null ? 'no price' : formatMoney(browser, currency)}).`;
}

/** A sized price's field label (P5; draft words): `dims` is the size as Buying prints it. */
export function piecePriceLabel(dims: string, currency: string): string {
  return `This project's price per ${dims} board (${currencySymbol(currency)})`;
}

/** A sized price field's placeholder (P5): this browser's price for that size, `No price`, or `Not used` when this browser
 *  buys the material otherwise or has no such size. */
export function browserPiecePlaceholder(size: PieceSize, buying: MaterialBuying): string {
  if (buying.mode !== 'piece') return 'Not used';
  const s = buying.stock.find((x) => sameSize(x, size));
  return s === undefined ? 'Not used' : s.price === null ? 'No price' : String(s.price);
}

/**
 * The Buying entry's notes about its sized prices (P6; draft words), in the order set: a price for a size this purchase buys says
 * which price it used; one this browser cannot use says why (no such size; bought by the board foot). `buying` is the BROWSER's
 * entry; `bought` the sizes the purchase buys; `dims` prints a size as Buying does.
 */
export function piecePriceNotes(prices: readonly ProjectPrice[] | undefined, material: string, label: string, buying: MaterialBuying,
  bought: readonly PieceSize[], currency: string, dims: (s: PieceSize) => string): string[] {
  const sized = (prices ?? []).filter((p) => p.material === material && p.size !== undefined);
  if (sized.length === 0) return [];
  if (buying.mode !== 'piece') return [`This project's prices per board are not used: this browser buys ${label} by the ${buying.mode === 'sheet' ? 'sheet' : 'board foot'}.`];
  return sized.flatMap(({ size, price }) => {
    const stocked = buying.stock.find((s) => sameSize(s, size!));
    if (stocked === undefined) return [`This project's price per ${dims(size!)} board is not used: this browser has no such size of ${label}.`];
    if (!bought.some((s) => sameSize(s, size!))) return [];
    const browser = stocked.price === null ? 'no price' : formatMoney(stocked.price, currency);
    return [`Priced at this project's ${formatMoney(price, currency)} per ${dims(stocked)} board (this browser: ${browser}).`];
  });
}
