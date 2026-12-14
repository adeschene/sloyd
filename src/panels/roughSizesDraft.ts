import { STANDARD_SURFACING, surfacingFault, type RoughSize } from '../document/purchase';
import { IMPERIAL, formatLength, imperialAt, parseLength } from '../units/length';

/**
 * The Rough sizes section's drafts (fu 1027). Sizes are typed and shown in inches whatever the project's units, as every size in
 * Lumber & prices is (ruling P1); the table is the shop's, not a project's. `from` is the stored row a draft opened with: an
 * untouched field keeps its stored value exactly.
 */
export interface RoughDraft { id: string; tally: string; surfaced: string; from?: RoughSize }

const text = (v: number) => formatLength(v, imperialAt(64));

export function toRoughDrafts(rows: readonly RoughSize[]): RoughDraft[] {
  return rows.map((r, i) => ({ id: `r${i}`, tally: text(r.tally), surfaced: text(r.surfaced), from: r }));
}

/** A field's value: untouched keeps the stored size; else the typed text as inches, positive, or undefined. */
function field(t: string, stored: number | undefined): number | undefined {
  if (stored !== undefined && t === text(stored)) return stored;
  const v = parseLength(t, IMPERIAL);
  return v !== null && v > 0 ? v : undefined;
}

/**
 * The table the drafts make: `invalid` names each field that does not parse (`<id>:tally` / `<id>:surfaced`); else
 * `surfacingFault`'s message as `refused`, judged in DRAFT order so its row numbers are the fields' labels (fu 1050 (c)), with
 * the `fields` it names (a row's planed field, or both rows' bought fields); else the rows, sorted by bought thickness.
 */
export function parseRoughDrafts(
  drafts: readonly RoughDraft[],
): { rows: RoughSize[] } | { invalid: Set<string> } | { refused: string; fields: Set<string> } {
  const invalid = new Set<string>();
  const rows: RoughSize[] = [];
  for (const d of drafts) {
    const tally = field(d.tally, d.from?.tally);
    const surfaced = field(d.surfaced, d.from?.surfaced);
    if (tally === undefined) invalid.add(`${d.id}:tally`);
    if (surfaced === undefined) invalid.add(`${d.id}:surfaced`);
    if (tally !== undefined && surfaced !== undefined) rows.push({ tally, surfaced });
  }
  if (invalid.size > 0) return { invalid };
  // Every draft parsed, so rows[i] is drafts[i]: the fault's indexes are the drafts'.
  const fault = surfacingFault(rows);
  if (fault !== null) {
    const named = fault.rows.length === 1 ? 'surfaced' : 'tally';
    return { refused: fault.message, fields: new Set(fault.rows.map((i) => `${drafts[i]!.id}:${named}`)) };
  }
  return { rows: rows.sort((a, b) => a.tally - b.tally) };
}

/** What a Save stores: nothing for the standard table (a shop that never changes it stores nothing new), else the rows. */
export function storedSurfacing(rows: readonly RoughSize[]): RoughSize[] | undefined {
  const standard = rows.length === STANDARD_SURFACING.length
    && rows.every((r, i) => r.tally === STANDARD_SURFACING[i]!.tally && r.surfaced === STANDARD_SURFACING[i]!.surfaced);
  return standard ? undefined : rows.map((r) => ({ ...r }));
}
