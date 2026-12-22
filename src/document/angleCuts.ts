import type { AngleCut, AngleKind, Board, CutFrom, Dimension, Region, Span } from './types';
import { DIMENSION_ORDER } from './geometry';

/**
 * A board-local vector or point with components in DIMENSION_ORDER
 * (length, width, thickness). Never world axes.
 */
export type V3 = [number, number, number];

export const ANGLE_KINDS: AngleKind[] = ['taper', 'miter', 'bevel', 'chamfer'];

/**
 * Every field of `AngleCut` that decides "same angle cut": all but `id`, `kind`
 * INCLUDED (angle-cuts spec §2.4, §4.2) — two cuts that would print different
 * words cannot share a cut-list line or a Shape. A TABLE CHECKED AGAINST THE
 * TYPE (invariant 40's pattern, one type over): a new `AngleCut` field fails
 * `tsc` here until it is listed.
 */
export const ANGLE_CUT_FIELDS = {
  kind: true, face: true, from: true, along: true, alongFrom: true, points: true, across: true,
} as const satisfies Record<Exclude<keyof AngleCut, 'id'>, true>;

export const ANGLE_CUT_KEYS = Object.keys(ANGLE_CUT_FIELDS) as (keyof typeof ANGLE_CUT_FIELDS)[];

/** One angle cut's comparable values, in ANGLE_CUT_KEYS order, `points` and `across` flattened. An absent `across`
 *  adds NOTHING (it is last), so a single-slope cut's values are byte for byte as before schema 25. */
export function angleCutValues(c: Omit<AngleCut, 'id'>): (string | number)[] {
  return ANGLE_CUT_KEYS.flatMap((k): (string | number)[] => {
    if (k === 'points') return [c.points[0][0], c.points[0][1], c.points[1][0], c.points[1][1]];
    if (k === 'across') return c.across ? [c.across.rise, c.across.from] : [];
    return [c[k]];
  });
}

/** Exact equality on every ANGLE_CUT_FIELDS field (stored values, invariant 18). */
export function sameAngleCut(a: AngleCut, b: AngleCut): boolean {
  const x = angleCutValues(a);
  const y = angleCutValues(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

/** A copy sharing no array or object with the original, so no two parts ever hold one cut's points or `across`. */
export function copyAngleCut(c: AngleCut): AngleCut {
  const out: AngleCut = { ...c, points: [[c.points[0][0], c.points[0][1]], [c.points[1][0], c.points[1][1]]] };
  if (c.across) out.across = { rise: c.across.rise, from: c.across.from };
  return out;
}

/** A part with a compound end cut (square-set legs spec §4): a miter whose depth also slopes across its through dimension
 *  (`across`). The ONE predicate: joinery's refusal (`compoundRefusal`) and Refine's keep (`keepsExactly`) read it. */
export const hasCompoundCut = (b: Pick<Board, 'angleCuts'>): boolean => b.angleCuts.some((c) => c.across !== undefined);

/** The dimension the cut runs straight through. */
export function throughOf(c: Pick<AngleCut, 'face' | 'along'>): Dimension {
  return DIMENSION_ORDER.find((d) => d !== c.face && d !== c.along)!;
}

/** Depth into `face` of the line at station `s` (measured from `alongFrom`'s end). */
export function depthAt(c: Pick<AngleCut, 'points'>, s: number): number {
  const [[s1, q1], [s2, q2]] = c.points;
  return q1 + ((q2 - q1) * (s - s1)) / (s2 - s1);
}

/**
 * The FULL depth into `face` at station `s` (from `alongFrom`'s end) and cross position `t` (from `across.from`'s side,
 * along `throughOf(c)`): `depthAt(c, s) + rise · (t − T/2)`, anchored at the through dimension's centre (square-set legs
 * spec §3.1), so on the part's centre line it is `depthAt` exactly. A single-slope cut returns `depthAt(c, s)` itself,
 * with no arithmetic added (byte for byte as before schema 25). Every reader that wants a corner's or a disc edge's depth
 * calls this, never `depthAt`.
 */
export function depthAtCross(c: Pick<AngleCut, 'points' | 'face' | 'along' | 'across'>, b: Pick<Board, Dimension>, s: number, t: number): number {
  if (!c.across) return depthAt(c, s);
  return depthAt(c, s) + c.across.rise * (t - b[throughOf(c)] / 2);
}

/**
 * The deepest the cut reaches into `face` over the part's section: the full depth is affine in station and cross
 * position, so its greatest value is at one of the four corners (at `t = T` for a stored `rise > 0`). A single-slope cut
 * reads the two ends of `along` exactly as before schema 25.
 */
export function deepestCorner(c: AngleCut, b: Pick<Board, Dimension>): number {
  if (!c.across) return Math.max(depthAt(c, 0), depthAt(c, b[c.along]));
  // Every corner, not only t = T: the loader keeps rise > 0 only, but a Board built in code is answered, not trusted.
  const T = b[throughOf(c)];
  const A = b[c.along];
  return Math.max(depthAtCross(c, b, 0, 0), depthAtCross(c, b, 0, T), depthAtCross(c, b, A, 0), depthAtCross(c, b, A, T));
}

/** The station where the line reaches depth 0; NaN when the depths are equal (the line never does). */
export function zeroStation(c: Pick<AngleCut, 'points'>): number {
  const [[s1, q1], [s2, q2]] = c.points;
  if (q1 === q2) return NaN;
  return s1 - (q1 * (s2 - s1)) / (q2 - q1);
}

const sign = (f: CutFrom) => (f === 'min' ? 1 : -1);

/**
 * The cut's KEPT side as a half-space n·x + d >= 0 in board-local inches,
 * |n| = 1 (angle-cuts spec §2.2). With q(x) the depth from the `from` face and
 * s(x) the station from `alongFrom`'s end, the kept side is
 * q(x) − depthAt(s(x)) >= 0. A compound cut (schema 25) also subtracts its across
 * term, rise · (t(x) − T/2) with t(x) the position from `across.from` along
 * `throughOf(c)`: the kept side is q(x) − depthAtCross(s(x), t(x)) >= 0, so every
 * plane reader (bodies, probes, snapping, hole faults, drawing tags, diagram
 * polygons) follows. Null for equal stations (validation drops such a
 * cut; a Board built in code is answered, not thrown at).
 */
export function keptHalfSpace(board: Pick<Board, Dimension>, c: AngleCut): { n: V3; d: number } | null {
  const [[s1, q1], [s2, q2]] = c.points;
  if (s1 === s2) return null;
  const k = (q2 - q1) / (s2 - s1);
  const sf = sign(c.from);
  const cf = c.from === 'min' ? 0 : board[c.face];
  const sa = sign(c.alongFrom);
  const ca = c.alongFrom === 'min' ? 0 : board[c.along];
  const n: V3 = [0, 0, 0];
  n[DIMENSION_ORDER.indexOf(c.face)] = sf;
  n[DIMENSION_ORDER.indexOf(c.along)] = -k * sa;
  const d = cf - q1 - k * (ca - s1);
  if (!c.across) {
    const len = Math.hypot(1, k);
    return { n: [n[0] / len, n[1] / len, n[2] / len], d: d / len };
  }
  // The across term (square-set legs spec §3.1): t(x) = st·x + ct, and the kept side loses rise · (t(x) − T/2).
  const { rise } = c.across;
  const through = throughOf(c);
  const st = sign(c.across.from);
  const ct = c.across.from === 'min' ? 0 : board[through];
  n[DIMENSION_ORDER.indexOf(through)] = -rise * st;
  const dx = d - rise * (ct - board[through] / 2);
  const len = Math.hypot(1, k, rise);
  return { n: [n[0] / len, n[1] / len, n[2] / len], d: dx / len };
}

/**
 * True when the cut takes no stock out of this part: its full depth is at or
 * below 0 at every corner of the section (`deepestCorner`; affine, so nowhere in
 * between is deeper). A compound cut biting at one across corner only removes
 * stock (square-set legs Review Focus 1). Kept in the document and noted in
 * Properties (spec §2.3); never dropped on load. `!(x > 0)` so a NaN counts as
 * nothing removed.
 */
export function angleCutRemovesNothing(board: Pick<Board, Dimension>, c: AngleCut): boolean {
  return !(deepestCorner(c, board) > 0);
}

/**
 * The end's own cut (spec §3.3): null for a square end, the miter when the end carries exactly one end miter (`kind
 * 'miter'`, `face 'length'`, `from` that end: what Level the ends writes), `'other'` for anything else on that end (a
 * bevel, a chamfer, a second cut). A cut that removes nothing is not on the end.
 */
export function endCutOf(b: Pick<Board, Dimension | 'angleCuts'>, end: CutFrom): AngleCut | null | 'other' {
  const on = b.angleCuts.filter((c) => c.face === 'length' && c.from === end && !angleCutRemovesNothing(b, c));
  if (on.length === 0) return null;
  return on.length === 1 && on[0]!.kind === 'miter' ? on[0]! : 'other';
}

/**
 * The end's miter with any CHAMFERS beside it (fu 1207 (a), chamfered miters spec): the one end miter there, when every other cut on
 * the end is a chamfer (a mitered corner eased through Angles), else null. What the miter joints read (`slotMiter`, the corner search, a
 * bore entering the miter): each judges the chamfer's plane itself. `endCutOf` stays the rule for a tenon, whose tip is the whole end.
 */
export function endMiterOf(b: Pick<Board, Dimension | 'angleCuts'>, end: CutFrom): AngleCut | null {
  const on = b.angleCuts.filter((c) => c.face === 'length' && c.from === end && !angleCutRemovesNothing(b, c));
  const miters = on.filter((c) => c.kind === 'miter');
  return miters.length === 1 && on.every((c) => c.kind === 'miter' || c.kind === 'chamfer') ? miters[0]! : null;
}

/** The angle cuts that actually remove stock — what the cut list prints and groups by. */
export function angleCutsThatRemoveStock(board: Board): AngleCut[] {
  return board.angleCuts.filter((c) => !angleCutRemovesNothing(board, c));
}

/** The cut's line on its deepest cross line (`t = T`): a compound cut's points shifted by rise · T/2; a single-slope
 *  cut is its own line (the same object, so its readers are byte for byte as before). */
function deepestLine(c: AngleCut, b: Pick<Board, Dimension>): Pick<AngleCut, 'points'> {
  if (!c.across) return c;
  const h = (Math.abs(c.across.rise) * b[throughOf(c)]) / 2; // the deeper side for either sign (a Board built in code)
  const [[s1, q1], [s2, q2]] = c.points;
  return { points: [[s1, q1 + h], [s2, q2 + h]] };
}

/**
 * The smallest board-local box holding every point the cut can remove (AI-angles spec §2.1): along `along`, the
 * stations where the line is deeper than 0; into `face`, from the `from` face to the line's greatest depth there
 * (clamped to the dimension); all of `throughOf(c)`. Depth is linear in station, so the greatest depth is at an end.
 * A compound cut (schema 25) is read on its DEEPEST cross line (`t = T` for `rise > 0`): the line shifted by |rise| · T/2,
 * which is at or above the full depth at every cross position of its station.
 * Null for a cut that removes nothing. Board-local: a caller crosses it to world space through `worldBox` (invariant 44).
 */
export function touchedRegion(board: Pick<Board, Dimension>, c: AngleCut): Region | null {
  if (angleCutRemovesNothing(board, c)) return null;
  const A = board[c.along];
  const F = board[c.face];
  const line = deepestLine(c, board);
  const d0 = depthAt(line, 0);
  const d1 = depthAt(line, A);
  const z = Math.min(A, Math.max(0, zeroStation(line)));
  // Stations from `alongFrom` where the line is deeper than 0: up to (or from) its zero, or all of `along`.
  const lo = d0 > 0 ? 0 : z;
  const hi = d1 > 0 ? A : z;
  const deep = Math.min(F, Math.max(d0, d1));
  const r: Region = { length: [0, board.length], width: [0, board.width], thickness: [0, board.thickness] };
  r[c.along] = c.alongFrom === 'min' ? [lo, hi] : [A - hi, A - lo];
  r[c.face] = c.from === 'min' ? [0, deep] : [F - deep, F];
  return r;
}

/**
 * `cell` minus a cut's touched box `t` (AI-angles spec §2.2), as boxes that do not overlap: the stations along
 * `c.along` outside `t`, at full size, and the stations inside `t`, kept only past `t`'s greatest depth into `c.face`.
 * A cell `t` does not reach comes back alone, unchanged. A cell already of zero size along `along` (a taper's end slab)
 * inside `t`'s stations is split by depth only, so it is never duplicated. Pieces the split leaves empty are dropped.
 */
export function splitRegion(cell: Region, t: Region, c: Pick<AngleCut, 'face' | 'from' | 'along'>): Region[] {
  const meets = DIMENSION_ORDER.every((d) => {
    const [a, b] = cell[d];
    const [p, q] = t[d];
    return a === b ? a >= p && a <= q : Math.min(b, q) - Math.max(a, p) > 0;
  });
  if (!meets) return [cell];
  const out: Region[] = [];
  const [a, b] = cell[c.along];
  const [p, q] = t[c.along];
  const zero = a === b;
  if (!zero && Math.min(b, p) > a) out.push({ ...cell, [c.along]: [a, Math.min(b, p)] });
  if (!zero && b > Math.max(a, q)) out.push({ ...cell, [c.along]: [Math.max(a, q), b] });
  const s: Span = zero ? [a, b] : [Math.max(a, p), Math.min(b, q)];
  const [f0, f1] = cell[c.face];
  const f: Span = c.from === 'min' ? [Math.max(f0, t[c.face][1]), f1] : [f0, Math.min(f1, t[c.face][0])];
  if (f[1] > f[0] || (f0 === f1 && f[0] === f[1])) out.push({ ...cell, [c.along]: s, [c.face]: f });
  return out;
}

/**
 * The fallback word for a file without a valid `kind` (spec §2.4): an end cut
 * is a miter; a slope along the length is a taper; a slope whose line meets
 * depth 0 inside the part and never reaches the far face is a chamfer;
 * anything else is a bevel.
 */
export function deriveKind(c: Omit<AngleCut, 'id' | 'kind'> & { id?: string; kind?: AngleKind }, board: Pick<Board, Dimension>): AngleKind {
  if (c.face === 'length') return 'miter';
  if (c.along === 'length') return 'taper';
  const z = zeroStation(c);
  const deepest = Math.max(depthAt(c, 0), depthAt(c, board[c.along]));
  return z > 0 && z < board[c.along] && deepest < board[c.face] ? 'chamfer' : 'bevel';
}

const flip = (f: CutFrom): CutFrom => (f === 'min' ? 'max' : 'min');

/**
 * One angle cut reflected along part dimension `d` (u -> size - u): stations
 * are measured from `alongFrom` and depths from `from`, so a reflection is a
 * flag flip and NO arithmetic (angle-cuts spec 5.2; invariant 44's one hand
 * reflection stays `mirrorCutAlong`, for rectangular cuts). Exact, and an
 * involution. Always a fresh object with fresh points. Along the through
 * dimension only a compound cut changes: `across.from` flips (square-set legs
 * spec §3.1); a single-slope cut runs straight through it and is unchanged.
 */
export function mirrorAngleCut(c: AngleCut, d: Dimension): AngleCut {
  const out = copyAngleCut(c);
  if (c.face === d) out.from = flip(c.from);
  else if (c.along === d) out.alongFrom = flip(c.alongFrom);
  else if (out.across) out.across.from = flip(out.across.from);
  return out;
}

/** A taper as the shop reads it (spec §7): which face, from which end, where it starts, how much it removes there. */
export interface TaperFields { face: 'width' | 'thickness'; from: CutFrom; end: CutFrom; start: number; amount: number }

/** Exact: the stored points are the typed numbers (invariant 25). */
export function taperCut(f: TaperFields): Omit<AngleCut, 'id'> {
  return { kind: 'taper', face: f.face, from: f.from, along: 'length', alongFrom: f.end, points: [[0, f.amount], [f.start, 0]] };
}

/**
 * The shop numbers of a stored taper, described from its DEEP end (the wording's
 * rule, Task 9): a line that is already at or past zero at `alongFrom`'s end and
 * deepens toward the far end reads from that far end, so `amount` is never negative.
 * Editing any field then rewrites the cut in canonical form through `taperCut`.
 * A hand-edited line that never reaches zero gives a non-finite start (passed through).
 */
export function taperFields(c: AngleCut, board: Pick<Board, Dimension>): TaperFields {
  const face = c.face === 'thickness' ? 'thickness' : 'width';
  const a = board[c.along];
  if (depthAt(c, 0) <= 0 && depthAt(c, a) > 0) {
    return { face, from: c.from, end: flip(c.alongFrom), start: a - zeroStation(c), amount: depthAt(c, a) };
  }
  return { face, from: c.from, end: c.alongFrom, start: zeroStation(c), amount: depthAt(c, 0) };
}

/** A visible, legal starting point on any part: ¼ of the width off over ¾ of the length, from the min end. */
export function defaultTaper(board: Pick<Board, Dimension>): Omit<AngleCut, 'id'> {
  return taperCut({ face: 'width', from: 'min', end: 'min', start: board.length * 0.75, amount: board.width / 4 });
}

/** One face a taper shortcut slopes (fu 278). */
export interface TaperFace { face: 'width' | 'thickness'; from: CutFrom }
/** A leg's two inside faces: adjacent, both min. */
export const TAPER_TWO: readonly TaperFace[] = [{ face: 'width', from: 'min' }, { face: 'thickness', from: 'min' }];
export const TAPER_FOUR: readonly TaperFace[] = [
  { face: 'width', from: 'min' }, { face: 'width', from: 'max' }, { face: 'thickness', from: 'min' }, { face: 'thickness', from: 'max' },
];

/** The taper shortcuts (fu 278): one plain taper per face, each from the min end over ¾ of the length, ONE amount — a
 *  quarter of the thinner cross dimension — so a square leg stays square. Independent rows; no linked edit. */
export function defaultTaperFaces(board: Pick<Board, Dimension>, faces: readonly TaperFace[]): Omit<AngleCut, 'id'>[] {
  const amount = Math.min(board.width, board.thickness) / 4;
  return faces.map(({ face, from }) => taperCut({ face, from, end: 'min', start: board.length * 0.75, amount }));
}

/** A miter as the shop reads it (spec §7). `ratio` is the stored slope (|Δdepth| / |Δstation|), NOT degrees, so an
 *  untouched angle never round-trips through atan/tan (45° is ratio 1, exactly — spec §2.3). */
export interface MiterFields { end: CutFrom; across: 'width' | 'thickness'; longSide: CutFrom; ratio: number }

/** Degrees → stored slope. 45 is exactly 1 (`Math.tan(π/4)` is 0.9999999999999999). */
export function miterRatio(degrees: number): number {
  return degrees === 45 ? 1 : Math.tan((degrees * Math.PI) / 180);
}

/** Stored slope → degrees, for display and the angle field. */
export function miterDegrees(ratio: number): number {
  return (Math.atan(ratio) * 180) / Math.PI;
}

/** Canonical: depth 0 at the long-point side, run × ratio across the part (exact when ratio is 1). */
export function miterCut(f: MiterFields, board: Pick<Board, Dimension>): Omit<AngleCut, 'id'> {
  const run = board[f.across];
  return { kind: 'miter', face: 'length', from: f.end, along: f.across, alongFrom: f.longSide, points: [[0, 0], [run, run * f.ratio]] };
}

/** The side of `along` holding a miter's long point: where the stored line is shallower. ONE reader for the row and the bench line. */
export function miterLongSide(c: AngleCut, board: Pick<Board, Dimension>): CutFrom {
  return depthAt(c, 0) <= depthAt(c, board[c.along]) ? c.alongFrom : flip(c.alongFrom);
}

/**
 * A COMPOUND miter's long corner (ruling TFa, square-set legs final review M1): the corner of the end face where the end
 * is longest — the least full depth, the corner a woodworker marks first. The single miter's long-point rule
 * (`miterLongSide`, ties to `alongFrom`) picks the `along` side; `depthAtCross` at that station then picks the through
 * side (ties to `across.from`). The full depth is affine and separable in station and cross position, so the two choices
 * together are the corner minimum. Null for a single-slope cut.
 */
export function compoundLongCorner(c: AngleCut, board: Pick<Board, Dimension>): { along: CutFrom; through: CutFrom } | null {
  if (!c.across) return null;
  const along = miterLongSide(c, board);
  const s = along === c.alongFrom ? 0 : board[c.along];
  const through = depthAtCross(c, board, s, 0) <= depthAtCross(c, board, s, board[throughOf(c)]) ? c.across.from : flip(c.across.from);
  return { along, through };
}

/**
 * The shop numbers of a stored miter. The long point is the side where the line is shallower; the ratio is read
 * straight off the stored points (no trigonometry), so editing only the end or side keeps it exactly. A miter whose
 * `along` is somehow `length` (hand-edited) reads as across the width. Editing rewrites it canonically via `miterCut`.
 * Null for an OFFSET line (fu 297; hand-edited: depth 0 at neither side of `along`), as `bevelFields` is: the row then
 * shows the line and Remove, never a control whose first edit would rewrite it into a different cut. Null too for a
 * COMPOUND miter (`across`, square-set legs §4): the row has no control for its second slope, and `miterCut` never writes one.
 */
export function miterFields(c: AngleCut, board: Pick<Board, Dimension>): MiterFields | null {
  const eps = 1e-9;   // local, as bevelFields' (bodies.ts imports this module)
  if (c.across) return null;
  if (!(Math.abs(depthAt(c, 0)) <= eps || Math.abs(depthAt(c, board[c.along])) <= eps)) return null;
  const across = c.along === 'thickness' ? 'thickness' : 'width';
  const [[s1, q1], [s2, q2]] = c.points;
  const ratio = Math.abs(q2 - q1) / Math.abs(s2 - s1);
  const longSide = miterLongSide(c, board);
  return { end: c.from, across, longSide, ratio };
}

/** A miter with a second slope as the shop reads it (typed compound miters spec, fu 470): `MiterFields`, plus `tilt`, the slope
 *  across the OTHER cross dimension (stored, like `ratio`, never degrees), the side of it the long corner is on, and `setIn`, how far
 *  the long corner stands in from the end: 0 as written, off it after a resize of that dimension (the slope is anchored at its centre). */
export interface CompoundFields extends MiterFields { tilt: number; tiltLong: CutFrom; setIn: number }

/** Canonical: the long corner `setIn` in from the end, both slopes deepening away from it. No tilt: the plain miter, no `across` key. */
export function compoundCut(f: CompoundFields, board: Pick<Board, Dimension>): Omit<AngleCut, 'id'> {
  const plain = miterCut(f, board);
  if (!(f.tilt > 0)) return plain;
  const run = board[f.across];
  const centre = f.setIn + (f.tilt * board[throughOf(plain)]) / 2; // the depth on the centre line, where `rise` is anchored
  return { ...plain, points: [[0, centre], [run, centre + run * f.ratio]], across: { rise: f.tilt, from: f.tiltLong } };
}

/** The slope a typed angle stores, read back off a line that starts at an offset: the subtraction leaves a last-bit error, and cut
 *  list rows match exactly (inv 18), so a slope within 1e-12 of a whole micro-degree's IS that angle's. Any other is itself. */
function typedRatio(read: number): number {
  const typed = miterRatio(Math.round(miterDegrees(read) * 1e6) / 1e6);
  return Math.abs(typed - read) <= 1e-12 * Math.max(1, read) ? typed : read;
}

/** The shop numbers of a stored compound miter (`compoundCut` its inverse); null for any other cut, and for one level along
 *  `along` (one saw angle: `acrossOnly`), which these fields would name by the wrong dimension. */
export function compoundFields(c: AngleCut, board: Pick<Board, Dimension>): CompoundFields | null {
  if (c.kind !== 'miter' || c.face !== 'length' || c.along === 'length' || !c.across) return null;
  const [[s1, q1], [s2, q2]] = c.points;
  const ratio = typedRatio(Math.abs(q2 - q1) / Math.abs(s2 - s1));
  if (!(ratio > 1e-9)) return null;
  const long = compoundLongCorner(c, board)!;
  const s = long.along === c.alongFrom ? 0 : board[c.along];
  const t = long.through === c.across.from ? 0 : board[throughOf(c)];
  const setIn = depthAtCross(c, board, s, t);
  return { end: c.from, across: c.along, longSide: long.along, ratio, tilt: Math.abs(c.across.rise), tiltLong: long.through, setIn: Math.abs(setIn) <= 1e-9 ? 0 : setIn };
}

/**
 * The saw settings of an end sloping `w` across the width and `t` across the thickness, the part lying on its broad face: the miter
 * gauge reads the width's slope as it is, but the blade's tilt is square to the CUT, not to the edge, so it is less than the slope
 * seen on the edge face (tan B = t / √(1 + w²)). Degrees.
 */
export function sawSettings(w: number, t: number): { miter: number; blade: number } {
  return { miter: miterDegrees(Math.abs(w)), blade: miterDegrees(Math.abs(t) / Math.hypot(1, w)) };
}

/** 45° across the width at the length max end, long point on the width min side. */
export function defaultMiter(board: Pick<Board, Dimension>): Omit<AngleCut, 'id'> {
  return miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, board);
}

/** The picture-frame pair: the default miter and its match at the min end, long points on the SAME side (a trapezoid). */
export function defaultMiterPair(board: Pick<Board, Dimension>): Omit<AngleCut, 'id'>[] {
  return [defaultMiter(board), miterCut({ end: 'min', across: 'width', longSide: 'min', ratio: 1 }, board)];
}

/** A bevel as the shop reads it (spec §7): an edge face cut at a blade tilt, along the length. `ratio` is the stored
 *  slope, like MiterFields — never re-derived through trigonometry. */
export interface BevelFields { face: 'width' | 'thickness'; from: CutFrom; longSide: CutFrom; ratio: number }

/** A bevel slopes across the part's OTHER cross dimension (it runs along the length). */
export function bevelAcross(face: 'width' | 'thickness'): 'thickness' | 'width' {
  return face === 'width' ? 'thickness' : 'width';
}

export function bevelCut(f: BevelFields, board: Pick<Board, Dimension>): Omit<AngleCut, 'id'> {
  const along = bevelAcross(f.face);
  const run = board[along];
  return { kind: 'bevel', face: f.face, from: f.from, along, alongFrom: f.longSide, points: [[0, 0], [run, run * f.ratio]] };
}

/** Null for a cut the bevel row cannot show (an end cut, or a slope along the length — that is a taper). */
export function bevelFields(c: AngleCut, board: Pick<Board, Dimension>): BevelFields | null {
  if (c.face === 'length' || c.along === 'length') return null;
  // A bevel's line starts at depth 0 on one side of `along`; an offset or zero-inside line would be silently rewritten
  // into a different cut by an unrelated edit. (Local epsilon: bodies.ts imports this module.)
  const eps = 1e-9;
  if (!(Math.abs(depthAt(c, 0)) <= eps || Math.abs(depthAt(c, board[c.along])) <= eps)) return null;
  const [[s1, q1], [s2, q2]] = c.points;
  return { face: c.face, from: c.from, longSide: miterLongSide(c, board), ratio: Math.abs(q2 - q1) / Math.abs(s2 - s1) };
}

/** 15 degrees off the width face (max side), long point on the thickness min side. */
export function defaultBevel(board: Pick<Board, Dimension>): Omit<AngleCut, 'id'> {
  return bevelCut({ face: 'width', from: 'max', longSide: 'min', ratio: miterRatio(15) }, board);
}

/** One of a part's twelve edges, canonical: `face` before `along` in DIMENSION_ORDER. */
export interface ChamferEdge { face: Dimension; from: CutFrom; along: Dimension; alongFrom: CutFrom }

export const CHAMFER_EDGES: ChamferEdge[] = DIMENSION_ORDER.flatMap((through) => {
  const [face, along] = DIMENSION_ORDER.filter((d) => d !== through) as [Dimension, Dimension];
  return (['min', 'max'] as CutFrom[]).flatMap((from) => (['min', 'max'] as CutFrom[]).map((alongFrom) => ({ face, from, along, alongFrom })));
});

/** A chamfer's edge and its two legs: `legFace` into `face`, `legAlong` into `along` (stored values, exact). */
export interface ChamferFields extends ChamferEdge { legFace: number; legAlong: number }

export function chamferCut(f: ChamferFields, _board: Pick<Board, Dimension>): Omit<AngleCut, 'id'> {
  return { kind: 'chamfer', face: f.face, from: f.from, along: f.along, alongFrom: f.alongFrom, points: [[0, f.legFace], [f.legAlong, 0]] };
}

/**
 * The edge and legs of a stored chamfer, canonical (`face` before `along`). A line that deepens toward the far side of
 * `along` is read from that side (as taperFields does); null when the line is not a corner chamfer — it never reaches
 * depth 0 inside the part. A leg longer than its dimension (the part was resized below it) still reads: the row stays
 * editable, and `chamferCut` with the same legs rewrites the identical line. Editing rewrites it canonically via `chamferCut`.
 */
export function chamferFields(c: AngleCut, board: Pick<Board, Dimension>): ChamferFields | null {
  const A = board[c.along];
  let alongFrom = c.alongFrom;
  const [[s1, q1], [s2, q2]] = c.points;
  let legFace = depthAt(c, 0);
  let legAlong = zeroStation(c);
  // Read the legs straight off the stored points when they sit on the faces (exact for decimal legs).
  if (s1 === 0 && q2 === 0) { legFace = q1; legAlong = s2; }
  if (legFace <= 0 && depthAt(c, A) > 0) {
    alongFrom = flip(c.alongFrom);
    if (s2 === A && q1 === 0) { legFace = q2; legAlong = A - s1; } else { legFace = depthAt(c, A); legAlong = A - legAlong; }
  }
  if (!(Number.isFinite(legFace) && legFace > 0 && Number.isFinite(legAlong) && legAlong > 0)) return null;
  const swap = DIMENSION_ORDER.indexOf(c.face) > DIMENSION_ORDER.indexOf(c.along);
  return swap
    ? { face: c.along, from: alongFrom, along: c.face, alongFrom: c.from, legFace: legAlong, legAlong: legFace }
    : { face: c.face, from: c.from, along: c.along, alongFrom, legFace, legAlong };
}

/** The width-max / thickness-max edge, both legs 1/8 (smaller on a tiny part). */
export function defaultChamfer(board: Pick<Board, Dimension>): Omit<AngleCut, 'id'> {
  const leg = Math.min(0.125, board.width / 4, board.thickness / 4);
  return chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: leg, legAlong: leg }, board);
}

/** The "Raised panel" preset (fu 298, presets-batch spec §3.2): the four edges of the thickness max face (the panel's
 *  front) chamfered with UNEQUAL legs — 1-1/2" into the face (at most ¼ of the narrower in-face side), leaving a 1/4"
 *  tongue at the edge. The four planes meet on the corner diagonals (each body is an intersection of half-spaces), so the
 *  mitred corners need no geometry of their own. Null under 1/2" thick: the bevel would be under 1/4" deep. Canonical rows,
 *  `face` before `along` (as CHAMFER_EDGES). */
export function defaultRaisedPanel(board: Pick<Board, Dimension>): Omit<AngleCut, 'id'>[] | null {
  if (board.thickness < 0.5) return null;
  const legFace = Math.min(1.5, Math.min(board.length, board.width) / 4);
  const legAlong = board.thickness - 0.25;
  return raisedEdges(board, 'max', legFace, legAlong);
}

/** The four edges of thickness face `front` beveled alike: `legFace` into the face, `legAlong` into the thickness (the preset; Frame and panel's raised panels, fu 1240). */
export function raisedEdges(board: Pick<Board, Dimension>, front: CutFrom, legFace: number, legAlong: number): Omit<AngleCut, 'id'>[] {
  const edges: [Dimension, CutFrom][] = [['width', 'min'], ['width', 'max'], ['length', 'min'], ['length', 'max']];
  return edges.map(([face, from]) => chamferCut({ face, from, along: 'thickness', alongFrom: front, legFace, legAlong }, board));
}
