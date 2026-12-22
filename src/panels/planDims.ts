import type { DimAxis, DimLine } from '../document/dimensions';
import type { PlacedAngle, PlacedLine } from '../document/placedDims';
import { labelWidth } from './diagramLabels';

/** More surviving chain segments than this and the chain is omitted (spec §5.3). */
export const CHAIN_MAX = 12;
/** Drawn room a label needs beyond its own width (SVG user units). */
export const DIM_LABEL_PAD = 8;
/** The gap between a drawing and its extension lines, and between a dimension line and its label (SVG user units). */
export const EXT_GAP = 4;

/**
 * Measure, drop and cap a chain at a drawn scale (user units per inch). The strings arrive built
 * (invariant 19); this only decides which are drawn. Nothing disappears silently: the note says so.
 */
export function fitChain(axis: DimAxis, scale: number): { chain: DimLine[]; note: string | null } {
  const total = axis.chain.length;
  if (total === 0) return { chain: [], note: null };
  const fits = axis.chain.filter((d) => labelWidth(d.label) + DIM_LABEL_PAD <= (d.to - d.from) * scale);
  const dropped = total - fits.length;
  if (fits.length > CHAIN_MAX) {
    return { chain: [], note: `${axis.name} chain omitted — too dense` };
  }
  const note = dropped === 0 ? null
    : `${dropped} small ${axis.name.toLowerCase()} spacing${dropped === 1 ? '' : 's'} not labelled`;
  return { chain: fits, note };
}

/** Where a placed dimension's label sits: centred in its span, just past `to`, or just before `from`; on a running line
 *  (fu 623) inside the span against its own end: `atTo` or `atFrom`. */
export type PlacedLabel = 'centre' | 'past' | 'before' | 'atTo' | 'atFrom';
/** `span` is the stretch of the row this line draws: its own `[from, to]`, or on a running line only the part past the end
 *  before it. `datum` is on a running line's first member only: where all of them are measured from (the circle). */
export interface PackedLine { line: PlacedLine; row: number; label: PlacedLabel; span: readonly [number, number]; datum?: number }

/** What takes a row's room: one line, or a running line of several. Scaled coordinates but for `from`, `to`. */
interface Unit { start: number; end: number; from: number; to: number; i: number; past: boolean; ask?: number; members: Omit<PackedLine, 'row'>[] }

/** Inches: two dimensions are measured from the same place. */
const DATUM_EPS = 1e-6;

/**
 * The lines as units, those measured from one place together on running lines (fu 623). The datum (a shared `from`, or a shared
 * `to`) most of the lines left have is taken first. Going away from it, each line joins the first running line whose last end
 * leaves room for its label; one alone on its running line goes back, for another datum or a row of its own. A running line
 * takes exactly its longest member's span, so there are never more rows than without them.
 */
function withRunning(singles: readonly Unit[], scale: number): Unit[] {
  // Each distinct place numbered once (values within DATUM_EPS of the one before are the same place), so a pass only counts.
  const placeOf = (end: 'from' | 'to') => {
    const ids = new Map<Unit, number>();
    let last = -Infinity;
    let id = -1;
    for (const u of [...singles].sort((p, q) => p[end] - q[end])) {
      if (u[end] - last > DATUM_EPS) id++;
      last = u[end];
      ids.set(u, id);
    }
    return { end, ids, done: new Set<number>() };
  };
  const places = [placeOf('from'), placeOf('to')];
  let left = [...singles];
  const out: Unit[] = [];
  for (;;) {
    let best: { place: (typeof places)[number]; id: number; n: number } | null = null;
    for (const place of places) {
      const n = new Map<number, number>();
      for (const u of left) {
        const id = place.ids.get(u)!;
        if (!place.done.has(id)) n.set(id, (n.get(id) ?? 0) + 1);
      }
      for (const [id, k] of n) if (k > (best?.n ?? 1)) best = { place, id, n: k };
    }
    if (!best) return [...out, ...left];
    const { place, id } = best;
    const { end } = place;
    place.done.add(id);
    const group = left.filter((u) => place.ids.get(u) === id);
    const at = group[0]![end];
    const far = (u: Unit) => (end === 'from' ? u.to : u.from);
    const runs: { last: number; units: Unit[]; members: Unit['members'] }[] = [];
    for (const u of [...group].sort((p, q) => Math.abs(far(p) - at) - Math.abs(far(q) - at) || p.i - q.i)) {
      const line = u.members[0]!.line;
      const need = labelWidth(line.label) + DIM_LABEL_PAD;
      let run = runs.find((r) => Math.abs(far(u) - r.last) * scale >= need);
      if (!run) {
        if (Math.abs(far(u) - at) * scale < need) continue;
        run = { last: at, units: [], members: [] };
        runs.push(run);
      }
      run.members.push({ line, label: end === 'from' ? 'atTo' : 'atFrom', span: end === 'from' ? [run.last, u.to] : [u.from, run.last],
        ...(run.units.length === 0 ? { datum: at } : {}) });
      run.units.push(u);
      run.last = far(u);
    }
    const taken = new Set<Unit>();
    for (const r of runs) {
      if (r.units.length < 2) continue;
      r.units.forEach((u) => taken.add(u));
      const from = Math.min(at, r.last);
      const to = Math.max(at, r.last);
      out.push({ start: from * scale, end: to * scale, from, to, i: Math.min(...r.units.map((u) => u.i)), past: false, members: r.members });
    }
    left = left.filter((u) => !taken.has(u));
  }
}

/**
 * Units into rows when some ask for one (fu 616): those first, each into the row it asks for, else the nearest one further out it clears, else
 * the nearest further in; then the rest as `intoRows` does, round them. A row nobody took closes up. Null when a line is left out: a
 * preference never costs a drawn dimension, and the caller packs without them.
 */
function intoAskedRows(units: readonly Unit[], hi: number, maxRows: number): { packed: PackedLine[]; dropped: PlacedLine[]; overhang: number } | null {
  const rows: Unit[][] = [];
  // By what is asked, never by how many lines there are: two that ask for far rows keep their order when the empty ones close up.
  const most = Math.min(maxRows, units.length + Math.max(...units.map((u) => u.ask ?? 0)));
  const clears = (row: number, u: Unit) => (rows[row] ?? []).every((o) => o.end + DIM_LABEL_PAD <= u.start || u.end + DIM_LABEL_PAD <= o.start);
  const inOrder = [...units].sort((p, q) => p.start - q.start || p.from - q.from || p.to - q.to || p.i - q.i);
  const put = (u: Unit, first: number): boolean => {
    const at = Math.min(first, most - 1);
    for (const row of [...Array.from({ length: most - at }, (_, k) => at + k), ...Array.from({ length: at }, (_, k) => at - 1 - k)]) {
      if (!clears(row, u)) continue;
      (rows[row] ??= []).push(u);
      return true;
    }
    return false;
  };
  const asked = inOrder.filter((u) => u.ask !== undefined);
  if (!asked.every((u) => put(u, u.ask!)) || !inOrder.filter((u) => u.ask === undefined).every((u) => put(u, 0))) return null;
  const packed = rows.filter((r) => r !== undefined).flatMap((r, row) => r.flatMap((u) => u.members.map((m) => ({ ...m, row }))));
  return { packed, dropped: [], overhang: Math.max(0, ...units.filter((u) => u.past).map((u) => u.end - hi)) };
}

/** Units into rows: sorted by the occupied start, then `from`, `to`, input order; each into the first row it clears. */
function intoRows(units: readonly Unit[], hi: number, maxRows: number): { packed: PackedLine[]; dropped: PlacedLine[]; overhang: number } {
  const ends: number[] = [];
  const packed: PackedLine[] = [];
  const dropped: PlacedLine[] = [];
  let overhang = 0;
  for (const u of [...units].sort((p, q) => p.start - q.start || p.from - q.from || p.to - q.to || p.i - q.i)) {
    let row = ends.findIndex((e) => e + DIM_LABEL_PAD <= u.start);
    if (row < 0) {
      if (ends.length >= maxRows) { dropped.push(...u.members.map((m) => m.line)); continue; }
      row = ends.length;
      ends.push(u.end);
    } else ends[row] = u.end;
    if (u.past) overhang = Math.max(overhang, u.end - hi);
    packed.push(...u.members.map((m) => ({ ...m, row })));
  }
  return { packed, dropped, overhang };
}

/**
 * Placed dimensions into rows beyond the overall dimension (placed-dimensions spec §6.2, as amended, rulings 1–3). A span
 * is `[from, to]·scale`, in the view's own direction (up the paper for a vertical one). A centred label lies inside its own
 * span, so only DIM_LABEL_PAD parts two neighbours (ruling 1). A label that does not fit its span (with its pad) sits by
 * ROOM (ruling 3), `lo`/`hi` being how far the figure lets a label reach before `from` and after `to`, in the same scaled
 * coordinates: just past `to` (occupying `EXT_GAP + labelWidth` more) when it ends by `hi`; else just before `from` when
 * it starts by `lo`; else past `to` all the same, and `overhang` says how far beyond `hi` the farthest such label reaches,
 * for the layout to reserve: a label is never clipped.
 * Each goes into the first row whose last occupied end + DIM_LABEL_PAD ≤ its start, else a new row, but never more than
 * `maxRows`. A line that asks for a row (fu 616) is placed first (`intoAskedRows`), given up when a line would be left out. Only when that leaves a line out are the lines sharing a datum put on running lines (`withRunning`, fu 623) and
 * packed again, kept only if fewer are left out (a long running line can take a row several short ones shared); what still has no row is `dropped`, for the figure's note to name (ruling 2). The strings arrive built
 * (inv 19). `packed` and `dropped` are in packing order.
 */
export function packPlaced(lines: readonly PlacedLine[], scale: number, room: { lo?: number; hi?: number; maxRows?: number } = {}):
  { packed: PackedLine[]; dropped: PlacedLine[]; overhang: number } {
  const lo = room.lo ?? -Infinity;
  const hi = room.hi ?? Infinity;
  const maxRows = room.maxRows ?? Infinity;
  const singles = lines.map((line, i): Unit => {
    const w = labelWidth(line.label);
    const pastEnd = line.to * scale + EXT_GAP + w;
    const beforeStart = line.from * scale - EXT_GAP - w;
    const label: PlacedLabel = w + DIM_LABEL_PAD <= (line.to - line.from) * scale ? 'centre'
      : pastEnd <= hi || beforeStart < lo ? 'past' : 'before';
    return {
      start: label === 'before' ? beforeStart : line.from * scale, end: label === 'past' ? pastEnd : line.to * scale,
      from: line.from, to: line.to, i, past: label === 'past', ...(line.row !== undefined ? { ask: line.row } : {}), members: [{ line, label, span: [line.from, line.to] }],
    };
  });
  const asked = singles.some((u) => u.ask !== undefined) ? intoAskedRows(singles, hi, maxRows) : null;
  if (asked) return asked;
  const plain = intoRows(singles, hi, maxRows);
  if (plain.dropped.length === 0) return plain;
  const running = intoRows(withRunning(singles, scale), hi, maxRows);
  return running.dropped.length < plain.dropped.length ? running : plain;
}

/** One view's note when any of its placed dimensions are on a running line (fu 623). */
export const runningNote = (view: string, packed: readonly PackedLine[]) =>
  (packed.some((p) => p.datum !== undefined) ? `${view}: dimensions sharing one line are each measured from its circle` : null);

type NotDrawn = readonly (PlacedLine | PlacedAngle)[];
/** A dimension as the sheet's notes name it: its axis letter, `straight` (fu 617) or `angle` (fu 1204). */
const axisName = (l: PlacedLine | PlacedAngle) => ('apex' in l ? 'angle' : l.axis === 'aligned' ? 'straight' : l.axis.toUpperCase());
const notDrawn = (view: string, dropped: NotDrawn, why: (n: number) => string): string | null => {
  if (dropped.length === 0) return null;
  const n = dropped.length;
  return `${view}: ${n} placed dimension${n === 1 ? '' : 's'} not drawn — ${why(n)} (${dropped.map((d) => `${axisName(d)} ${d.label}`).join(', ')})`;
};

/** One view's note for the placed dimensions its rows had no room for (ruling 2), each named by its axis and its own
 *  label as `placedDimLines` built it; `null` when none. */
export const noRoomNote = (view: string, dropped: NotDrawn) => notDrawn(view, dropped, () => 'no room');

/** One view's note for the placed dimensions with an end too far off the piece (ruling 4, fu 624), named as `noRoomNote` names them. */
export const offDrawingNote = (view: string, dropped: NotDrawn) =>
  notDrawn(view, dropped, (n) => (n === 1 ? 'it reaches too far from the piece' : 'they reach too far from the piece'));
