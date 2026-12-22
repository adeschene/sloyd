import { toWorld, fromWorld } from './snapPoints';
import type { SnapPoint } from './snapPoints';
import { geometryBoard } from './profiles';
import { axisDimensions, axisFrame } from './geometry';
import { isCovered, worldParts } from './tree';
import type { Rekey } from './treeOps';
import type { AngleDimension, Board, DimAnchor, DimAxis, DimFrac, DimView, Dimension, LengthDimension, PlacedDimension, SloydDocument, TapeAxis } from './types';
import type { Vec3 } from './lineModel';
import { FRONT, SIDE, TOP, type P2, type View } from './drawing';
import { formatLengthBare, type Units } from '../units/length';
import { cross, dot, len, scale, sub } from './vec';
import { anchorsOf } from './dimAnchors';

/**
 * Placed dimensions: anchors, the D decider and re-key (placed-dimensions spec §2, §2.1, §2.2, §3).
 *
 * Imports `units/length` for `placedDimLines`' sheet labels alone (the `→ units` edge rule: a string a person reads off
 * the page); the two refusals carry no length.
 */

/** "Differ" and "zero" both mean by more than this (spec §3): a leaning part's `toWorld` carries ~1e-15 noise. */
export const DIM_EPS = 1e-9;

const DIMS: readonly Dimension[] = ['length', 'width', 'thickness'];
const AXES: readonly TapeAxis[] = ['x', 'y', 'z'];

/**
 * An anchor's world point (spec §2.1), the ONE reader of an anchor. `null` when its part is not among `parts`
 * (detached, never repaired). A `frac` anchor scales the part's CURRENT geometry size, so it follows a resize; a
 * `local` anchor is a fixed station in the part's own space; both map through `toWorld` (inv 44, lean composed),
 * and this is the only caller of `toWorld` in this module (inv 65).
 */
export function resolveAnchor(parts: readonly Board[], a: DimAnchor): [number, number, number] | null {
  if (!('part' in a)) return [a.at[0], a.at[1], a.at[2]];
  const board = parts.find((b) => b.id === a.part);
  if (!board) return null;
  if ('frac' in a) {
    const g = geometryBoard(board);
    const p = {} as Record<Dimension, number>;
    for (const d of DIMS) p[d] = a.frac[d] * g[d];
    return toWorld(board, p);
  }
  return toWorld(board, a.local);
}

/**
 * The anchor a snap point keeps (spec §2.2). A board-owned point becomes `frac` when every part-space coordinate is a
 * lattice value (0, ½ or all of the geometry size, within `DIM_EPS`), else `local`; an offset point, a guide-owned
 * point (crossing, line-face hit included) are fixed in the world as `{ at }`. Callers pass `worldParts(doc)`; `null`
 * means a board-owned point whose part is not in `parts`, and the caller refuses (never silently fixed in the world).
 */
export function anchorFor(parts: readonly Board[], p: SnapPoint): DimAnchor | null {
  if (p.kind === 'offset' || p.owner.type !== 'board') return { at: [p.at[0], p.at[1], p.at[2]] };
  const board = parts.find((b) => b.id === p.owner.id);
  if (!board) return null;
  const local = fromWorld(board, p.at);
  const g = geometryBoard(board);
  const frac = {} as Record<Dimension, DimFrac>;
  for (const d of DIMS) {
    const size = g[d];
    const v = local[d];
    const hit = ([0, 0.5, 1] as const).find((f) => Math.abs(v - f * size) <= DIM_EPS);
    if (hit === undefined) return { part: board.id, local };
    frac[d] = hit;
  }
  return { part: board.id, frac };
}

/** The least sine of an angle that is one: under it the three points are in one line and name no plane. */
const FLAT_SIN = 1e-6;
/** What an angle dimension reads (angle dimensions spec §3): `detached` when a part is gone; `flat` when a side is on the corner or the points are
 *  in one line (a resize can bring them there, and undo takes them back), so never read as detached; else its degrees, 0 to 180 exclusive. */
export type AngleReading = 'detached' | 'flat' | { deg: number; apex: P3; a: P3; b: P3 };
type P3 = [number, number, number];

export function angleOf(parts: readonly Board[], d: Pick<AngleDimension, 'apex' | 'a' | 'b'>): AngleReading {
  const [apex, a, b] = [d.apex, d.a, d.b].map((x) => resolveAnchor(parts, x));
  if (!apex || !a || !b) return 'detached';
  const [u, v] = [sub(a, apex), sub(b, apex)];
  const [lu, lv] = [Math.hypot(...u), Math.hypot(...v)];
  if (lu <= DIM_EPS || lv <= DIM_EPS) return 'flat';
  const across = Math.hypot(...cross(u, v));
  if (across <= FLAT_SIN * lu * lv) return 'flat';
  return { deg: (Math.atan2(across, dot(u, v)) * 180) / Math.PI, apex, a, b };
}

/** An angle as every reader prints it: one decimal, none on a whole number. */
export const angleText = (deg: number): string => `${Number(deg.toFixed(1))}°`;

/** A placed length's value: `|b − a|` along its axis (an aligned one's, straight), or `null` when either end is detached (spec §2). */
export function dimensionValue(parts: readonly Board[], d: LengthDimension): number | null {
  const a = resolveAnchor(parts, d.a);
  const b = resolveAnchor(parts, d.b);
  if (!a || !b) return null;
  if (d.axis === 'aligned') return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const i = AXES.indexOf(d.axis);
  return Math.abs(b[i]! - a[i]!);
}

/**
 * How far a length's drawn line stands off its points (fu 616): the stored vector less what runs along the dimension, whose direction an edit
 * can turn; `null` when that leaves nothing. The ONE reader of `offset`; `a` and `b` are its resolved points.
 */
export function offsetOf(d: LengthDimension, a: Vec3, b: Vec3): [number, number, number] | null {
  if (d.offset === undefined) return null;
  const o: [number, number, number] = [...d.offset];
  if (d.axis === 'aligned') {
    const run = sub(b, a);
    const l = len(run);
    if (l <= DIM_EPS) return null;
    const u = scale(run, 1 / l);
    const along = dot(o, u);
    for (const i of [0, 1, 2] as const) o[i] -= along * u[i];
  } else o[AXES.indexOf(d.axis)] = 0;
  return len(o) <= DIM_EPS ? null : o;
}

/** Whether the viewport draws a placed dimension: every anchor resolves, none is on a hidden part (inv 43), and an angle is one. What is
 *  not drawn is not selected either (fu 618). */
export function dimensionShown(parts: readonly Board[], d: PlacedDimension, hidden: ReadonlySet<string>): boolean {
  const read = d.axis === 'angle' ? typeof angleOf(parts, d) === 'object' : dimensionValue(parts, d) !== null;
  return read && !anchorsOf(d).some((x) => 'part' in x && isCovered(x.part, hidden));
}

/**
 * The ONE D decider (spec §3): which axis a kept Tape measurement measures along, or why it refuses. With a lock, that
 * axis (refused when the points are level along it); otherwise the one axis they differ on. Two or three differing axes
 * with none locked refuse: guessing would print a number the user did not mean. Said before `edit()`.
 * `straight` (Shift+D, fu 617): the aligned dimension, refused under a lock, whose readout shows another number.
 */
export function dimensionAxis(a: Vec3, b: Vec3, locked: TapeAxis | null, straight = false): { axis: DimAxis } | { refusal: string } {
  if (straight) {
    if (locked) return { refusal: 'Unlock the axis to keep the straight distance.' };
    return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > DIM_EPS ? { axis: 'aligned' } : { refusal: 'The two points are in the same place.' };
  }
  const differs = AXES.filter((_, i) => Math.abs(b[i]! - a[i]!) > DIM_EPS);
  if (locked) {
    if (!differs.includes(locked)) return { refusal: `The two points are level along ${locked.toUpperCase()}.` };
    return { axis: locked };
  }
  if (differs.length === 1) return { axis: differs[0]! };
  if (differs.length === 0) return { refusal: 'The two points are level along X.' };
  return { refusal: 'Lock an axis (X, Y or Z) to keep a dimension, or press Shift+D to keep the straight distance.' };
}

/**
 * Re-key every `part` anchor with `rekey` (spec §2.3: the paths are hints, kept in step with Group/Ungroup/rename).
 * `{ at }` anchors are untouched. Returns the SAME document when nothing changes (inv 4: no work for nothing).
 */
/**
 * A dimension turns with its parts (spec Amended (build) ruling 17, the user's request 2026-10-31; fu 629, the user's ruling
 * 2026-12-10): the axis is still stored as a WORLD axis (no schema change), and when an edit changes which of a part's own
 * dimensions runs along each world axis (a turn, a posture change, an assembly turned), the stored axis is remapped through the
 * part's old frame and its new one, so a shelf's length dimension stays its length. Both ends must be on parts, and BOTH ends'
 * parts must remap the axis to the SAME new axis (a same-part dimension trivially; two parts turned together, as an assembly or
 * a group is). When only one end's part turns, the dimension keeps its world axis and reads the real new distance along it (fu
 * 629: turning it with one part printed a number along an axis nobody measured). A world (`at`) end keeps the axis too.
 * `worldParts` composes every turn on the path, and `axisDimensions` reads `axisFrame` (inv 44), so a lean, a mirror or a move
 * changes nothing here. Run by the store's ONE `edit()` on every edit, so no path that turns a part can miss it; returns `after`
 * itself when nothing changed (the no-op test in `edit()` relies on it). A part missing from either document (deleted, or
 * re-keyed by Group/Ungroup, which turn nothing) is skipped.
 */
export function turnDimensions(before: SloydDocument, after: SloydDocument): SloydDocument {
  const onParts = after.dimensions.filter((d) => 'part' in d.a && 'part' in d.b);
  if (onParts.length === 0 || before.boards === after.boards && before.instances === after.instances
    && before.definitions === after.definitions && before.shapes === after.shapes) return after;
  const was = new Map(worldParts(before).map((b) => [b.id, b]));
  const now = new Map(worldParts(after).map((b) => [b.id, b]));
  /** The world axis `axis` becomes through part `id`'s turn, or null when the part is missing from either document. */
  const remap = (id: string, axis: TapeAxis): TapeAxis | null => {
    const b0 = was.get(id);
    const b1 = now.get(id);
    if (!b0 || !b1) return null;
    const dim = axisDimensions(b0)[AXES.indexOf(axis)]!;
    return AXES[axisDimensions(b1).indexOf(dim)]!;
  };
  /** World vector `v` carried by part `id`'s turn (fu 616), through the ONE turn table (inv 44): exact, and `v`'s own numbers when it did not turn. */
  const carry = (id: string, v: Vec3): [number, number, number] | null => {
    const b0 = was.get(id);
    const b1 = now.get(id);
    if (!b0 || !b1) return null;
    const [f0, f1] = [axisFrame(b0), axisFrame(b1)];
    return f1.map((m) => {
      const i = f0.findIndex((x) => x.dim === m.dim);
      return f0[i]!.reversed === m.reversed ? v[i]! : 0 - v[i]!;
    }) as [number, number, number];
  };
  /** A line off its points stays on the side of the parts it was put (fu 616), when both ends' parts turned alike; else it keeps its place in
   *  the world. A half turn keeps the axis and still flips it, so this is asked before the axis is. */
  const turnedOffset = (d: PlacedDimension): PlacedDimension => {
    if (d.offset === undefined || !('part' in d.a) || !('part' in d.b)) return d;
    const [oa, ob] = [carry(d.a.part, d.offset), carry(d.b.part, d.offset)];
    if (!oa || !ob || oa.some((c, i) => c !== ob[i]) || oa.every((c, i) => c === d.offset![i])) return d;
    changed = true;
    return { ...d, offset: oa };
  };
  let changed = false;
  const dimensions = after.dimensions.map((d0) => {
    if (!onParts.includes(d0)) return d0;
    const d = turnedOffset(d0);
    // An aligned dimension and an angle have no axis to turn (fu 617, 1204).
    if (d.axis === 'aligned' || d.axis === 'angle' || !('part' in d.a) || !('part' in d.b)) return d;
    const ta = remap(d.a.part, d.axis);
    const tb = d.b.part === d.a.part ? ta : remap(d.b.part, d.axis);
    if (ta === null || ta !== tb || ta === d.axis) return d;
    changed = true;
    return { ...d, axis: ta };
  });
  return changed ? { ...after, dimensions } : after;
}

export function rekeyDimensions(doc: SloydDocument, rekey: Rekey): SloydDocument {
  let changed = false;
  const anchor = (a: DimAnchor): DimAnchor => {
    if (!('part' in a)) return a;
    const part = rekey(a.part);
    if (part === a.part) return a;
    changed = true;
    return { ...a, part };
  };
  const dimensions = doc.dimensions.map((d) => {
    const na = anchor(d.a);
    const nb = anchor(d.b);
    if (d.axis === 'angle') {
      const apex = anchor(d.apex);
      return apex === d.apex && na === d.a && nb === d.b ? d : { ...d, apex, a: na, b: nb };
    }
    return na === d.a && nb === d.b ? d : { ...d, a: na, b: nb };
  });
  return changed ? { ...doc, dimensions } : doc;
}

const VIEWS: Record<DimView, View> = { front: FRONT, side: SIDE, top: TOP };
const AXIS_VIEWS: Record<TapeAxis, readonly DimView[]> = { x: ['front', 'top'], y: ['front', 'side'], z: ['side', 'top'] };
/** Inches: how far an aligned dimension may lean out of a view and still read true there. */
const TRUE_EPS = 1e-6;

/** The views a dimension can print in (fu 615), its default first: the two its axis lies in; for an aligned one those it reads TRUE in
 *  (it lies parallel to the paper), so none for one that slants out of all three; an angle's, the one its plane is parallel to. Empty when
 *  detached, or when an angle is none. */
export function dimensionViews(parts: readonly Board[], d: PlacedDimension): readonly DimView[] {
  if (d.axis === 'angle') {
    const r = angleOf(parts, d);
    return typeof r === 'string' ? [] : trueViews([sub(r.a, r.apex), sub(r.b, r.apex)]);
  }
  const a = resolveAnchor(parts, d.a);
  const b = resolveAnchor(parts, d.b);
  if (!a || !b) return [];
  if (d.axis !== 'aligned') return AXIS_VIEWS[d.axis];
  return trueViews([sub(b, a)]);
}

/** The views every one of `runs` lies parallel to the paper of. */
const trueViews = (runs: readonly Vec3[]): DimView[] =>
  (['front', 'side', 'top'] as const).filter((v) => runs.every((r) => Math.abs(dot(r, VIEWS[v].toward)) <= TRUE_EPS));

/** The view it prints in: the one picked, when it can print there, else the default; null when it can print in none. */
export function printView(d: PlacedDimension, views: readonly DimView[]): DimView | null {
  return d.view !== undefined && views.includes(d.view) ? d.view : views[0] ?? null;
}

/** Which way a length runs on the paper of `view`: 0 along it, 1 up it, null for a slanted aligned one, which is drawn beside its points. */
const paperAxis = (axis: DimAxis, view: View, a: P2, b: P2): 0 | 1 | null => {
  const level = (k: 0 | 1) => Math.abs(b[k] - a[k]) <= TRUE_EPS;
  return axis !== 'aligned' ? (Math.abs(view.right[AXES.indexOf(axis)]!) === 1 ? 0 : 1) : level(1) ? 0 : level(0) ? 1 : null;
};

/** Whether it takes a row on the sheet (fu 616): it prints in a view, and not as an angle or a slanted length. */
export function takesRow(parts: readonly Board[], d: PlacedDimension): boolean {
  const name = printView(d, dimensionViews(parts, d));
  if (name === null || d.axis === 'angle') return false;
  const { right, up } = VIEWS[name];
  const [a, b] = [d.a, d.b].map((x) => resolveAnchor(parts, x)!).map((p): P2 => [dot(p, right), dot(p, up)]) as [P2, P2];
  return paperAxis(d.axis, VIEWS[name], a, b) !== null;
}

/** One placed dimension on the Plans sheet (spec §6.2), in its view's drawing coordinates (inches): `from < to` along the
 *  view direction, `a` and `b` the anchors projected into the view, the label built here (inv 19); `row` the row it asks for (fu 616). */
export interface PlacedLine { id: string; from: number; to: number; a: P2; b: P2; label: string; axis: DimAxis; row?: number }
/** One angle on the sheet (fu 1204), its three points in its view's drawing coordinates. `ring`: how many of the view's angles at the same
 *  corner come before it, each drawn wider than the last. */
export interface PlacedAngle { id: string; apex: P2; a: P2; b: P2; label: string; ring: number }
/** One view's placed dimensions: rows along the paper, rows up it, the slanted ones drawn beside what they measure (fu 617), and the angles. */
export interface ViewLines { h: PlacedLine[]; v: PlacedLine[]; slanted: PlacedLine[]; angles: PlacedAngle[] }
/** The sheet's placed dimensions by view; `skew` and `skewAngles` those that read true in no view, `flat` how many angles are none now,
 *  `detached` how many lost their part. */
export type PlacedLines = Record<DimView, ViewLines> & { skew: string[]; skewAngles: string[]; flat: number; detached: number };

/**
 * The sheet's placed dimensions (spec §6.1; fu 615): each in its own view (`dimensionViews`: X in Front or Plan, Y in Front or Side, Z
 * in Side or Plan; Side's right is −Z), along the paper or up it. An aligned one that runs along or up the paper takes a row like any
 * other; a slanted one is drawn beside its two points. Anchors resolve through `resolveAnchor` only (inv 65); a detached dimension is
 * counted, never listed. Labels are `formatLengthBare` (inv 52: bare mm in metric), measured later by the panel layer (inv 19).
 */
export function placedDimLines(parts: readonly Board[], dims: readonly PlacedDimension[], units: Units): PlacedLines {
  const none = (): ViewLines => ({ h: [], v: [], slanted: [], angles: [] });
  const out: PlacedLines = { front: none(), side: none(), top: none(), skew: [], skewAngles: [], flat: 0, detached: 0 };
  for (const d of dims) {
    if (d.axis === 'angle') {
      const r = angleOf(parts, d);
      if (r === 'detached') { out.detached++; continue; }
      if (r === 'flat') { out.flat++; continue; }
      const label = angleText(r.deg);
      const name = dimensionViews(parts, d)[0];
      if (name === undefined) { out.skewAngles.push(label); continue; }
      const on = (p: P3): P2 => [dot(p, VIEWS[name].right), dot(p, VIEWS[name].up)];
      const apex = on(r.apex);
      const ring = out[name].angles.filter((o) => Math.hypot(o.apex[0] - apex[0], o.apex[1] - apex[1]) <= TRUE_EPS).length;
      out[name].angles.push({ id: d.id, apex, a: on(r.a), b: on(r.b), label, ring });
      continue;
    }
    const pa = resolveAnchor(parts, d.a);
    const pb = resolveAnchor(parts, d.b);
    if (!pa || !pb) { out.detached++; continue; }
    const name = printView(d, dimensionViews(parts, d));
    if (name === null) { out.skew.push(formatLengthBare(dimensionValue(parts, d)!, units)); continue; }
    const view = VIEWS[name];
    const a: P2 = [dot(pa, view.right), dot(pa, view.up)];
    const b: P2 = [dot(pb, view.right), dot(pb, view.up)];
    const k = paperAxis(d.axis, view, a, b);
    const from = k === null ? 0 : Math.min(a[k], b[k]);
    const to = k === null ? dimensionValue(parts, d)! : Math.max(a[k], b[k]);
    out[name][k === null ? 'slanted' : k === 0 ? 'h' : 'v'].push({ id: d.id, from, to, a, b, label: formatLengthBare(to - from, units), axis: d.axis, ...(d.row !== undefined ? { row: d.row } : {}) });
  }
  return out;
}

/** The sheet's note for aligned dimensions no view shows at their true length (fu 617). Draft words (copy review fu 1203). */
export const skewNote = (labels: readonly string[]) =>
  `${labels.length === 1 ? '1 straight dimension' : `${labels.length} straight dimensions`} not drawn: ${labels.length === 1 ? 'it slants' : 'they slant'} out of all three views (${labels.join(', ')})`;

/** The same for angles (fu 1204). Draft words (copy review fu 1217). */
export const skewAngleNote = (labels: readonly string[]) =>
  `${labels.length === 1 ? '1 angle' : `${labels.length} angles`} not drawn: ${labels.length === 1 ? 'it slants' : 'they slant'} out of all three views (${labels.join(', ')})`;

/** The sheet's note for angles whose points an edit brought into one line (fu 1204). */
export const flatNote = (n: number) =>
  n === 1 ? '1 angle not drawn: its points are in one line' : `${n} angles not drawn: their points are in one line`;

/** The sheet's one note for detached dimensions (spec §6.3): nothing disappears silently. */
export const detachedNote = (n: number) =>
  n === 1 ? '1 placed dimension not drawn — its part was deleted' : `${n} placed dimensions not drawn — their parts were deleted`;
