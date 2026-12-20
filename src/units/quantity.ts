import { isMetric, type Units } from './length';

/**
 * How much stock a part consumes, printed.
 *
 * A sibling of `length.ts` rather than an addition to it: `units` owns how
 * measured quantities print for this app, and a volume is not a length.
 * Widening `length.ts` to print cubic inches would make its filename a lie.
 *
 * Both units are 144 of something per foot — 144 cubic inches to the board
 * foot, 144 square inches to the square foot — which is a coincidence of
 * arithmetic, not one idea. They are named separately so that a future unit
 * that is not 144 does not have to fight a shared constant.
 */

/** 144 cubic inches of solid lumber. The unit lumber is sold in. */
export const INCHES_PER_BOARD_FOOT = 144;

/** 144 square inches of sheet. The unit sheet goods are measured in. */
export const INCHES_PER_SQUARE_FOOT = 144;

/**
 * Two decimal places, always — including trailing zeros, so a column of these
 * aligns on the point under `font-variant-numeric: tabular-nums`.
 *
 * Fixed rather than taking the document's `units.precision`: that value is a
 * fractional-inch DENOMINATOR (16 meaning sixteenths). Applied to a decimal it
 * is a category error that happens to typecheck.
 *
 * `toFixed` rounds rather than truncating, which is what we want — but it
 * never rounds UP to the next whole unit either. A yard that sells in whole
 * board feet is applying a purchasing policy; reporting the true number and
 * letting the user round is honest, and the reverse is not recoverable.
 *
 * Its rounding is binary, not decimal: 144.72 cubic inches is 1.00499...9 as a
 * double, so it prints 1.00 where decimal-exact rounding would give 1.01. At a
 * hundredth of a board foot that is about a tenth of a cubic inch of lumber —
 * nothing at the yard — and it is pinned by a test so it reads as known rather
 * than as a bug waiting to be found.
 */
const DECIMALS = 2;

/** e.g. `1.38 bd ft`. Takes CUBIC inches — length x width x thickness. */
export function formatBoardFeet(cubicInches: number): string {
  return `${(cubicInches / INCHES_PER_BOARD_FOOT).toFixed(DECIMALS)} bd ft`;
}

/** e.g. `15.00 sq ft`. Takes SQUARE inches — length x width, no thickness. */
export function formatSquareFeet(squareInches: number): string {
  return `${(squareInches / INCHES_PER_SQUARE_FOOT).toFixed(DECIMALS)} sq ft`;
}

/** A well-formed ISO 4217 code (fu 270): three capital letters. What `validateShop` keeps and `formatMoney` prints. */
export const isCurrencyCode = (v: unknown): v is string => typeof v === 'string' && /^[A-Z]{3}$/.test(v);

const moneyFormats = new Map<string, Intl.NumberFormat>();
/** en-US grouping always (every machine prints the same string), in `currency`; a malformed code is US dollars, never a throw. */
function moneyFormat(currency: string): Intl.NumberFormat {
  const code = isCurrencyCode(currency) ? currency : 'USD';
  let f = moneyFormats.get(code);
  if (!f) {
    try {
      f = new Intl.NumberFormat('en-US', { style: 'currency', currency: code });
    } catch {
      f = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
    }
    moneyFormats.set(code, f);
  }
  return f;
}

/**
 * A price, printed in the shop's currency (fu 270; US dollars by default): thousands separators, the currency's own
 * decimals — `$1,234.50`, `£1,234.50`, `CA$1,234.50`, `¥1,235`. The one home of money formatting (lumber yield and cost
 * spec §3.4); the cut list's Buying section never formats a price itself. Sums are kept exact by the caller and rounded
 * only here, for display. The currency LABELS the number: nothing converts it.
 */
export function formatMoney(amount: number, currency = 'USD'): string {
  return moneyFormat(currency).format(amount);
}

/** The symbol `formatMoney` prints for `currency` (`$`, `£`, `CA$`, `CHF`): the price fields' labels (fu 270). */
export function currencySymbol(currency: string): string {
  return moneyFormat(currency).formatToParts(1).find((p) => p.type === 'currency')?.value ?? '$';
}

/** Pounds to the kilogram: the exact international pound (weight spec §6). */
const KG_PER_LB = 0.45359237;
/** kg/m³ in one lb/ft³. Stored density is lb/ft³, as stored lengths are inches (weight spec §3.1). */
export const KG_M3_PER_LB_FT3 = 16.018463;
const DENSITY_RE = /^(?:\d+\.?\d*|\.\d+)$/;

/** One decimal while the value, so rounded, is under 10; whole from 10 up — a ±15% material does not deserve `47.3`. */
const estimate = (v: number) => (Number(v.toFixed(1)) < 10 ? v.toFixed(1) : String(Math.round(v)));

/**
 * A weight, printed: `6.2 lb` / `47 lb`, or kg in a metric project. Takes POUNDS. One that would print `0.0` reads `under 0.1 lb`
 * instead (the user's ruling 2026-10-28): a weighed part never reads as weightless. The word `about` is `approxWeight`'s.
 */
export function formatWeight(pounds: number, units: Units): string {
  const unit = isMetric(units) ? 'kg' : 'lb';
  const text = estimate(isMetric(units) ? pounds * KG_PER_LB : pounds);
  return text === '0.0' ? `under 0.1 ${unit}` : `${text} ${unit}`;
}

/** A weight in a sentence: `about 6.2 lb`, or `under 0.1 lb` alone (never `about under 0.1 lb`). */
export function approxWeight(pounds: number, units: Units): string {
  const text = formatWeight(pounds, units);
  return text.startsWith('under ') ? text : `about ${text}`;
}

export const DENSITY_UNIT = (units: Units): 'lb/ft³' | 'kg/m³' => (isMetric(units) ? 'kg/m³' : 'lb/ft³');

/** A density's bare number in the project's unit (the Density field's text): whole kg/m³; whole lb/ft³, one decimal under 10. */
export function densityText(lbPerFt3: number, units: Units): string {
  return isMetric(units) ? String(Math.round(lbPerFt3 * KG_M3_PER_LB_FT3)) : estimate(lbPerFt3);
}

/** e.g. `44 lb/ft³`, `705 kg/m³`. */
export const formatDensity = (lbPerFt3: number, units: Units) => `${densityText(lbPerFt3, units)} ${DENSITY_UNIT(units)}`;

/** The most a typed density may be, said in the project's unit: rounded DOWN, so the stated limit is itself accepted. */
export function densityLimitText(lbPerFt3: number, units: Units): string {
  return isMetric(units) ? `${Math.floor(lbPerFt3 * KG_M3_PER_LB_FT3)} kg/m³` : `${Math.floor(lbPerFt3)} lb/ft³`;
}

/** A typed density, in the project's unit, as lb/ft³; null unless a plain decimal number above 0. Never throws. */
export function parseDensity(text: string, units: Units): number | null {
  const t = text.trim();
  if (!DENSITY_RE.test(t)) return null;
  const v = Number(t);
  if (!(v > 0)) return null;
  return isMetric(units) ? v / KG_M3_PER_LB_FT3 : v;
}

/** The most a hardware type's weight EACH may be, in pounds (hardware weight spec §2): a typo bound, never a clamp. */
const MASS_EACH_MAX_LB = 100;
const OZ_PER_LB = 16;
const G_PER_LB = 453.59237;
const MASS_EACH_RE = /^(\d+\.?\d*|\.\d+)\s*(oz|lb|g|kg)?$/i;

/** `v` to at most `d` decimals, trailing zeros (and a bare point) trimmed: `2`, `2.5`, `1.25`. */
const trimmed = (v: number, d: number) => {
  const s = v.toFixed(d);
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
};

/** The small unit's text at one decimal; a value that would print 0 reads `under 0.1` instead (`formatWeight`'s rule, the user's
 *  ruling 2026-10-28: a weighed piece never reads as weightless). */
function smallMass(v: number, unit: string): string {
  return Number(v.toFixed(1)) > 0 ? `${trimmed(v, 1)} ${unit}` : `under 0.1 ${unit}`;
}

/**
 * A hardware type's weight EACH (hardware weight spec §2, fu 522), printed: takes POUNDS. Imperial: under 1 lb in ounces (`2 oz`,
 * `0.5 oz`: at most one decimal), else pounds (`1.5 lb`, at most two decimals). Metric: under 1 kg in grams (whole; one decimal
 * under 10 g: `3.5 g`), else kg (at most two decimals). Trailing zeros trimmed; the ROUNDED value decides the unit (15.96 oz is
 * `1 lb`, 999.6 g `1 kg`). A piece that would print 0 at that precision reads `under 0.1 oz` / `under 0.1 g` (`formatWeight`'s
 * rule; a #0, H9 or FF biscuit, about 0.04 oz, reads `under 0.1 oz`). Draft words (copy review fu 1013).
 */
export function massEachText(pounds: number, units: Units): string {
  if (isMetric(units)) {
    const g = pounds * G_PER_LB;
    // Under 10 g at one decimal (9.96 g prints `10 g` there too, trimmed).
    if (g < 10) return smallMass(g, 'g');
    if (Math.round(g) < 1000) return `${Math.round(g)} g`;
    return `${trimmed(pounds * KG_PER_LB, 2)} kg`;
  }
  const oz = pounds * OZ_PER_LB;
  if (Number(oz.toFixed(1)) < OZ_PER_LB) return smallMass(oz, 'oz');
  return `${trimmed(pounds, 2)} lb`;
}

/**
 * A typed weight each, as POUNDS (hardware weight spec §2): a plain decimal number with an optional unit `oz`, `lb`, `g` or `kg`
 * (case-insensitive, the space optional); a BARE number is ounces in an imperial project and grams in a metric one. Null (refused,
 * never clamped) when empty, not such a number, 0 or less, or over `MASS_EACH_MAX_LB`. Never throws.
 */
export function parseMassEach(text: string, units: Units): number | null {
  const m = MASS_EACH_RE.exec(text.trim());
  if (!m) return null;
  const v = Number(m[1]);
  if (!Number.isFinite(v) || !(v > 0)) return null;
  const unit = (m[2] ?? (isMetric(units) ? 'g' : 'oz')).toLowerCase();
  const pounds = unit === 'lb' ? v : unit === 'oz' ? v / OZ_PER_LB : unit === 'kg' ? v / KG_PER_LB : v / G_PER_LB;
  return pounds <= MASS_EACH_MAX_LB ? pounds : null;
}

/** `MASS_EACH_MAX_LB` said in the project's unit, rounded DOWN so the stated limit is itself accepted: `100 lb`, `45 kg`. */
export const massEachLimitText = (units: Units): string =>
  isMetric(units) ? `${Math.floor(MASS_EACH_MAX_LB * KG_PER_LB)} kg` : `${MASS_EACH_MAX_LB} lb`;
