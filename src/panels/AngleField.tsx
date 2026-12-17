import { DimensionField } from './DimensionField';
import { IMPERIAL } from '../units/length';

// A leading sign (ASCII or U+2212) parses only where `signed` (a field whose `min` is below 0: the wedge's turn).
const parseDegrees = (text: string, signed = false): number | null => {
  const t = text.trim().replace(/°\s*$/, '').trim();
  const m = (signed ? /^([-\u2212])?(\d+(\.\d+)?)$/ : /^()(\d+(\.\d+)?)$/).exec(t);
  if (!m) return null;
  return m[1] ? -Number(m[2]) : Number(m[2]);
};
const formatDegrees = (v: number) => `${v < 0 ? '\u2212' : ''}${Math.abs(v).toFixed(1)}°`;

/** Degrees, 0 < a < 90 and ≤ `max` (spec §7); `min0` admits 0 itself (the Lean section: no rake is a legal rake). A null
 *  `value` is MIXED (several parts differ; DimensionField's empty box, inv 5). `min` (below 0 admits a signed entry, reaching
 *  ±90) and `invalid` (the words for unparseable AND out-of-range text) are optional; every other caller keeps today's bounds
 *  and message. `onCommit` may return a refusal message: the field shows it as its own error and keeps focus (DimensionField,
 *  R7). DimensionField with a degree parse/format: one set of edit rules. */
export function AngleField({ label, value, onCommit, max, min0, min, invalid }: { label: string; value: number | null; onCommit: (degrees: number) => string | void; max?: number; min0?: boolean; min?: number; invalid?: string }) {
  // Floored to the 0.1° the field displays (epsilon keeps an exact 45.0): the stated bound is always typeable (fu 293). A
  // signed field (`min` below 0, fu 1099 (h)'s turn) may reach 90: its own bound is ±90.
  const signed = min !== undefined && min < 0;
  const limit = Math.floor(Math.min(max ?? Infinity, signed ? 90 : 89.9) * 10 + 1e-9) / 10;
  return (
    <DimensionField label={label} value={value} onCommit={onCommit} max={limit} min={min ?? (min0 ? 0 : undefined)}
      units={IMPERIAL} // unused: parse and format are supplied
      parse={(t) => {
        // A signed field (the wedge's turn) reads a blank as 0, no turn (spec §9): the store then writes no key.
        const v = signed && t.trim() === '' ? 0 : parseDegrees(t, signed);
        // A caller's own `invalid` words also refuse an out-of-range entry (fu 1099 (h): "Type a turn between −90° and 90°.").
        return v !== null && invalid !== undefined && (v > limit + 1e-9 || (min !== undefined && v < min - 1e-9)) ? null : v;
      }} format={formatDegrees} invalid={invalid ?? 'Enter an angle in degrees, e.g. 45 or 22.5'} />
  );
}
