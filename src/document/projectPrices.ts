import type { ProjectPrice } from './types';
import { isSheetGood } from './types';
import { BUILT_IN_MATERIAL_IDS } from './materials';
import type { MaterialBuying, ShopSettings } from './purchase';
import { currencySymbol, formatMoney } from '../units/quantity';

/**
 * Per-project prices (fu 265, project prices spec): the ONE home of what a project's price means. A `ProjectPrice` is per board
 * foot for a solid and per sheet for a sheet good, the unit DERIVED from the material's kind (inv 49), never stored (D1).
 */

/** The shop's rule for a price (`validPrice`), null excluded: no price is no entry (D1). */
export const validProjectPrice = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Whether a material id may hold a project price in a document carrying `customIds`: a built-in, or one of its own (D8). */
export function priceableMaterial(material: string, customIds: readonly { id: string }[]): boolean {
  return BUILT_IN_MATERIAL_IDS.has(material) || customIds.some((m) => m.id === material);
}

/**
 * The loader's rule (D8): an array of well-formed entries whose material is known (`known`: built-ins and the file's custom
 * materials), the FIRST per material; anything else is dropped; a non-array is `[]`.
 */
export function validatePrices(raw: unknown, known: ReadonlySet<string>): ProjectPrice[] {
  if (!Array.isArray(raw)) return [];
  const out: ProjectPrice[] = [];
  const seen = new Set<string>();
  for (const e of raw) {
    if (typeof e !== 'object' || e === null) continue;
    const { material, price } = e as Record<string, unknown>;
    if (typeof material !== 'string' || !known.has(material) || seen.has(material) || !validProjectPrice(price)) continue;
    seen.add(material);
    out.push({ material, price });
  }
  return out;
}

/** The store's refusals (D4; draft words): a price the loader would drop, and a material the project cannot price. */
export const PROJECT_PRICE_REFUSED = 'Price must be a number or empty.';
export const PROJECT_PRICE_NO_MATERIAL = 'This project has no such material to price.';

/** The project's price for `material`, or undefined. */
export function projectPriceOf(prices: readonly ProjectPrice[] | undefined, material: string): number | undefined {
  return prices?.find((p) => p.material === material)?.price;
}

/** Whether a project price for `material` applies to how the shop buys it (D2): by the board foot for a solid, by the sheet for a
 *  sheet good. A solid bought by the piece keeps the shop's piece prices. */
export function priceApplies(material: string, buying: MaterialBuying): boolean {
  return isSheetGood(material) ? buying.mode === 'sheet' : buying.mode === 'board-foot';
}

/**
 * The shop Buying reads (D2): the shop with each applicable project price written into its material's entry. The SAME object
 * when the project has none. `buyingOf` is the shop's entry for a material (its stored one, or the default).
 */
export function projectShop(shop: ShopSettings, prices: readonly ProjectPrice[] | undefined, buyingOf: (m: string) => MaterialBuying): ShopSettings {
  if (!prices || prices.length === 0) return shop;
  const materials = { ...shop.materials };
  for (const { material, price } of prices) {
    const b = buyingOf(material);
    if (!priceApplies(material, b)) continue;
    materials[material] = b.mode === 'sheet' ? { ...b, pricePerSheet: price } : b.mode === 'board-foot' ? { ...b, pricePerBoardFoot: price } : b;
  }
  return { ...shop, materials };
}

const unit = (material: string) => (isSheetGood(material) ? 'per sheet' : 'per bd ft');

/** The Buying entry's field label (D3, D6; draft words). */
export function projectPriceLabel(material: string, currency: string): string {
  return `This project's price ${unit(material)} (${currencySymbol(currency)})`;
}

/** The field's placeholder (D3): the browser's price as typed, or `No price`. */
export function browserPricePlaceholder(material: string, buying: MaterialBuying): string {
  if (!priceApplies(material, buying)) return 'Not used';
  const v = buying.mode === 'sheet' ? buying.pricePerSheet : buying.mode === 'board-foot' ? buying.pricePerBoardFoot : null;
  return v === null ? 'No price' : String(v);
}

/** The Buying entry's note about a project price (D6; draft words), or null when the project has none for it. */
export function projectPriceNote(material: string, label: string, project: number | undefined, buying: MaterialBuying, currency: string): string | null {
  if (project === undefined) return null;
  if (!priceApplies(material, buying)) return `This project's price ${unit(material)} is not used: this browser buys ${label} by the piece.`;
  const browser = buying.mode === 'sheet' ? buying.pricePerSheet : buying.mode === 'board-foot' ? buying.pricePerBoardFoot : null;
  return `Priced at this project's ${formatMoney(project, currency)} ${unit(material)} (this browser: ${browser === null ? 'no price' : formatMoney(browser, currency)}).`;
}
