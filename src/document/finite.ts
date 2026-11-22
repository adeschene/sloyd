/**
 * Every number in a plain-data value is finite (code review R4). JSON writes NaN and ±Infinity as `null`, and the loader
 * then refuses the whole project, so the store's `edit()` refuses a document that fails this (its backstop for a computed
 * value; typed text cannot produce one, `parseLength`). A walk of the whole document: 0.33 ms at 700 parts (measured).
 */
export function allFinite(v: unknown): boolean {
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v !== 'object' || v === null) return true;
  if (Array.isArray(v)) {
    for (const x of v) if (!allFinite(x)) return false;
    return true;
  }
  for (const k in v) if (!allFinite((v as Record<string, unknown>)[k])) return false;
  return true;
}
