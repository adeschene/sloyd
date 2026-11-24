/**
 * A price as a Materials-dialog draft (lumber yield and cost spec §2.3; edge banding and hardware spec §5.2): the ONE home
 * of its text, its parse and its keep rule, shared by the materials, band type and hardware sections (code review R13).
 * Empty means "no price"; anything else must be a non-negative decimal. Refused, never clamped.
 */
export const priceText = (v: number | null) => (v === null ? '' : String(v));
const PRICE_RE = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

/** A typed price: null for empty, undefined while refused. */
export function parsePrice(text: string): number | null | undefined {
  const s = text.trim();
  if (s === '') return null;
  // Finite too (code review R4): 400 digits match the pattern and read as Infinity.
  return PRICE_RE.test(s) && Number.isFinite(Number(s)) ? Number(s) : undefined;
}

/**
 * A price field's value: an UNTOUCHED field keeps its stored value exactly (inv 5; `undefined` = nothing stored), else the
 * typed text parsed. `String(v)` prints a very small or very large stored price in exponent form (`1e-7`), which the pattern
 * refuses: without the keep, a stored legal price failed its own field and disabled Save for everything (R13).
 */
export function keptPrice(text: string, stored: number | null | undefined): number | null | undefined {
  return stored !== undefined && text === priceText(stored) ? stored : parsePrice(text);
}
