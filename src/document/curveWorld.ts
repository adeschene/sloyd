import type { Board, CurveCut, CutFrom, Dimension } from './types';
import { axisDimensions, fromWorldOffset, toWorldOffset } from './geometry';
import { CURVE_EPS, archCurve, halfCircleSlack, archFields, bowCurve, bowFields, cornerCurve, cornerFields, curveValues, deriveCurveKind, uvDims } from './curves';
import { holeSnap } from './holeWorld';
import { profileOf } from './profiles';
import { DIRS, dirToLocal, localToDir } from './taperWorld';
import type { Dir } from './taperWorld';
import type { WorldCurve } from './generated';

/**
 * Curves in WORLD words (AI-curves spec §3.1, §4.1–4.2, B6): the design schema's `arch`, `bow` and `corner` kinds of the
 * `angles` item. The ONE place a design curve crosses to a stored `CurveCut` and back (inv 53). Directions go through
 * `dirToLocal`/`localToDir`, stations through `fromWorldOffset`/`toWorldOffset` (inv 44). A station's distance from its end
 * of `along` (an arch's stored `start`, measured from `from`'s end) is the stored encoding within the part's own frame, not
 * a part↔world crossing. Model-facing text only (no `→ units`, inv 52): every number in a fault is decimal inches.
 */

type Curve = Omit<CurveCut, 'id'>;
const AXES = 'xyz';
const axisOf = (d: Dir) => AXES.indexOf(d[1]!);
const KINDS: readonly WorldCurve['kind'][] = ['arch', 'bow', 'corner'];
/** How near a hole-grid value a COMPUTED stored distance must be to be float noise: it takes the grid value (as profileWorld). */
const GRID_NOISE = 1e-9;
/** How near half its OWN span (end − start as written) a model arch's rise must be to be a Half-round notch. */
const NOTCH_NOISE = 1e-9;
/** World stations compared by `sameWorldCurve`: the world → part → `L − d` chain drifts by an ulp or so. */
const STATION_EPS = 1e-9;

const article = (k: WorldCurve['kind']) => (k === 'arch' ? 'an' : 'a');
/** The dimension of `b` on the world axis neither `p` nor `q` lies on. */
const thirdDim = (b: Board, p: Dir, q: Dir): Dimension => axisDimensions(b)[3 - axisOf(p) - axisOf(q)]!;
/**
 * The loader's half-circle rule (`validateCurveCuts`) on segment `i` of a STORED curve (an arc with a rise): `zero` (no
 * chord) and `over` (a rise past half the chord by more than `halfCircleSlack`) drop it; a rise past it by no more is
 * HELD to the bound, as the loader holds it, so `curve` is what a load would keep.
 */
function halfCircle(c: Curve, i: number): { zero: boolean; over: boolean; curve: Curve } {
  const at = i === 0 ? c.start : c.segments[i - 1]!.to;
  const a = c.segments[i]!;
  const rise = a.type === 'arc' ? a.rise! : 0;
  const chord = Math.hypot(a.to[0] - at[0], a.to[1] - at[1]);
  const past = rise - chord / 2;
  const over = past > 0 && past > halfCircleSlack(at, a.to);
  const held = past > 0 && !over ? { ...c, segments: c.segments.map((s, k) => (k === i ? { ...s, rise: chord / 2 } as typeof s : s)) } : c;
  return { zero: chord <= CURVE_EPS, over, curve: held };
}

/**
 * Design curves → stored curves on `b` (oriented), sorted by `sortCurves`; or the first SHAPE fault, as a phrase the caller
 * prefixes with the part's name ("has an arch on -y/-y, but its edge and its through axis are on one axis").
 *
 * - **arch** `dirs: [edge, through]`, `values: [start, end, rise]`: `edge` names the stored `side` (its dimension is the
 *   in-face dimension the arch cuts into), `through`'s axis the stored `through` (its sign is ignored), and the third axis
 *   `along`. `start` and `end` are world offsets from the part's `at` along that axis. The stored `start` is the arch's
 *   distance from the NEARER end of `along` (ties `min`; a negative distance is never chosen when the other is not, so an
 *   arch past one end is measured from the other and stores — `runs-off` is strict, never this), and the stored span is the
 *   far station's distance from the same end minus it, both on the hole grid (`holeSnap`) unless the world value is in
 *   `exact`. A COMPUTED distance within 1e-9 of its grid value takes it even then. `known` (optional) lists stored
 *   distances (each arch's stored `start` and end — its arc's `to` — and their `dim − d` counterparts: BOTH ends are
 *   needed, or a reversed axis drifts the span by an ulp): an exact station computed within 1e-9 of one takes it exactly,
 *   so a turn and its turn back cannot drift. A rise within 1e-9 of half the span AS WRITTEN (`(end − start) / 2`, before
 *   the grid) is a Half-round notch: it is written at half the stored span, and `archCurve` holds it to half the STORED
 *   chord, so a metric start with an imperial end still reads as a notch.
 * - **bow** `dirs: [edge, through]`, `values: [rise]`: written through `bowCurve` at `span = b[along]` (it follows the
 *   edge's current length, B6).
 * - **corner** `dirs: [face, face]`, `values: [radius]`: the two faces' stored sides are `uFrom`/`vFrom` (ordered by
 *   `uvDims(through)`), and it cuts through the third dimension.
 *
 * `rise` and `radius` take the hole grid unless in `exact`. The shape faults are exactly the loader's drop rules
 * (`validateCurveCuts`: a non-finite number, `rise ≤ 0`, a rise over half the STORED chord by more than the loader's
 * `halfCircleSlack` — a rise within it is held to the bound, as the loader holds it — `radius ≤ 0`, a zero chord),
 * judged on the STORED values, so every stored curve survives an echo; plus the design-form rules: a direction not in
 * DIRS, `edge` and through on one axis, a corner's two faces on one axis, an arch with `end ≤ start`, and any curve the
 * loader would move into `profiles` (`profileOf`: a corner through the length or width is a full-length roundover). A fault quotes the
 * value judged (after the grid). Strict faults (`curveFaults`: `runs-off`, `cuts-through`) are not judged here.
 */
export function curvesFor(b: Board, entries: readonly WorldCurve[], exact?: ReadonlySet<number>, known?: readonly number[]): { curves: Curve[] } | { fault: string } {
  const snap = (v: number) => (exact?.has(v) === true ? v : holeSnap(v));
  /** A stored distance computed from world value `src`; never -0 (profileWorld's rule). */
  const dist = (v: number, src: number) => {
    const g = holeSnap(v);
    const out = Math.abs(g - v) <= GRID_NOISE || exact?.has(src) !== true ? g : known?.find((x) => Math.abs(x - v) <= GRID_NOISE) ?? v;
    return out === 0 ? 0 : out;
  };
  const out: Curve[] = [];
  for (const e of entries) {
    const an = `has ${article(e.kind)} ${e.kind}`;
    const raw: unknown[] = Array.isArray(e.dirs) ? e.dirs : [];
    if (raw.length !== 2 || !raw.every((d) => DIRS.includes(d as Dir))) return { fault: `${an} on ${raw.map(String).join('/')}, which is not a pair of directions` };
    const [d0, d1] = raw as [Dir, Dir];
    const on = `${an} on ${d0}/${d1}`;
    const count = e.kind === 'arch' ? 3 : 1;
    if (!Array.isArray(e.values) || e.values.length !== count) return { fault: `${an} with ${Array.isArray(e.values) ? e.values.length : 0} values; ${article(e.kind)} ${e.kind} takes ${count}` };
    if (!e.values.every((v) => typeof v === 'number' && Number.isFinite(v))) return { fault: `${on} with a number that is not finite` };
    if (axisOf(d0) === axisOf(d1)) {
      return { fault: e.kind === 'corner'
        ? `${on}, two faces on one axis; a corner is two faces that meet`
        : `${on}, but its edge (${d0}) and its through axis (${d1}) are on one axis` };
    }
    const tooLarge = { fault: `${on} with a number too large to store` };
    /** The loader's own predicate (`validateBoard` moves every curve `profileOf` reads into `profiles`): a stored curve it
     *  would move is refused, so an authored curve is always still a curve after a load. */
    const push = (c: Curve): { fault: string } | null => {
      if (profileOf(c)) return { fault: `${on} that runs the whole edge; round an edge with a profile (a roundover) instead` };
      out.push(c);
      return null;
    };
    if (e.kind === 'corner') {
      const through = thirdDim(b, d0, d1);
      const [u] = uvDims(through);
      const [p, q] = [dirToLocal(b, d0), dirToLocal(b, d1)];
      const [fu, fv] = p.dim === u ? [p, q] : [q, p];
      const radius = snap(e.values[0]!);
      if (!Number.isFinite(radius)) return tooLarge;
      if (!(radius > 0)) return { fault: `${an} whose radius ${radius} is not above 0` };
      const bad = push(cornerCurve({ through, uFrom: fu.from, vFrom: fv.from, radius }));
      if (bad) return bad;
      continue;
    }
    const { from: side } = dirToLocal(b, d0);
    const through = dirToLocal(b, d1).dim;
    const along = thirdDim(b, d0, d1);
    const L = b[along];
    if (e.kind === 'bow') {
      const rise = snap(e.values[0]!);
      if (!Number.isFinite(rise)) return tooLarge;
      if (!(rise > 0)) return { fault: `${an} whose rise ${rise} is not above 0` };
      // The arc is segment 1, from the first line's end; judged on the stored numbers, as the loader does.
      const judged = halfCircle(bowCurve({ through, along, side, span: L, rise }), 1);
      if (judged.over) return { fault: `${an} whose rise ${rise} is more than half its length ${L}` };
      const bad = push(judged.curve);
      if (bad) return bad;
      continue;
    }
    const [ws, we, rawRise] = e.values as [number, number, number];
    if (!(we > ws)) return { fault: `${an} whose end ${we} is not past its start ${ws}` };
    const axis = axisDimensions(b).indexOf(along);
    // Part coordinates of the two world stations, low first, each with the world value it came from (its exactness).
    const [p, q] = [{ u: fromWorldOffset(b, axis, ws), src: ws }, { u: fromWorldOffset(b, axis, we), src: we }];
    const [lo, hi] = p.u <= q.u ? [p, q] : [q, p];
    // Measured from the nearer end of `along`, in the part's own frame; both distances on the grid before the choice.
    const fromMin = dist(lo.u, lo.src);
    const fromMax = dist(L - hi.u, hi.src);
    const from: CutFrom = fromMin < 0 && fromMax >= 0 ? 'max' : fromMax < 0 && fromMin >= 0 ? 'min' : fromMin <= fromMax ? 'min' : 'max';
    const start = from === 'min' ? fromMin : fromMax;
    const far = from === 'min' ? dist(hi.u, hi.src) : dist(L - lo.u, lo.src);
    const rise = snap(rawRise);
    if (![start, far, rise].every(Number.isFinite)) return tooLarge;
    const span = far - start;
    if (!(rise > 0)) return { fault: `${an} whose rise ${rise} is not above 0` };
    // A rise within NOTCH_NOISE of half the arch's own span AS WRITTEN is a Half-round notch (controller ruling, task 6): it is
    // passed as half the STORED span, which `archCurve` holds to half the stored chord, so `curveKindChoice` reads 'notch'
    // even when the two stations snapped to different grids (38 mm and 3.5 in).
    const notch = Math.abs(rawRise - (we - ws) / 2) <= NOTCH_NOISE;
    const c = archCurve({ through, along, side, from, start, span, rise: notch ? span / 2 : rise });
    const judged = halfCircle(c, 0);
    if (judged.zero) return { fault: `${an} whose span from ${ws} to ${we} rounds to 0` };
    if (judged.over) return { fault: `${an} whose rise ${rise} is more than half its span ${span}` };
    const bad = push(judged.curve);
    if (bad) return bad;
  }
  return { curves: sortCurves(out) };
}

/** Stored canonical order: by `curveValues` (CURVE_FIELDS order, exact), so `sameShared` compares in one order (inv 40). */
export function sortCurves<T extends Curve>(cs: readonly T[]): T[] {
  return [...cs].sort((x, y) => {
    const p = curveValues(x);
    const q = curveValues(y);
    return p < q ? -1 : p > q ? 1 : 0;
  });
}

/** The positive direction of the world axis dimension `d` lies on (an arch's or bow's through axis: an echo is stable). */
const plusDir = (b: Board, d: Dimension): Dir => `+${AXES[axisDimensions(b).indexOf(d)]}` as Dir;

/** One stored curve in design form on `b`, or null when it has none (no preset reads it, or a bow not at full length). */
function worldOf(b: Board, c: Curve): WorldCurve | null {
  const kind = deriveCurveKind(c, b);
  if (kind === 'arch') {
    const f = archFields(c)!;
    const sideDim = uvDims(f.through).find((d) => d !== f.along)!;
    const L = b[f.along];
    const k = uvDims(f.through)[0] === f.along ? 0 : 1;
    // The arc's stored ends, measured from `from`'s end of `along`, as part coordinates (within the part's own frame).
    const s = c.start[k]!;
    const t = c.segments[0]!.to[k]!;
    const [lo, hi] = f.from === 'min' ? [s, t] : [L - t, L - s];
    const axis = axisDimensions(b).indexOf(f.along);
    const [x, y] = [toWorldOffset(b, axis, lo), toWorldOffset(b, axis, hi)];
    return { kind, dirs: [localToDir(b, sideDim, f.side), plusDir(b, f.through)], values: [Math.min(x, y), Math.max(x, y), f.rise] };
  }
  if (kind === 'bow') {
    const f = bowFields(c, b)!;
    // fu 417: model-facing, strict. A Bow at a start, or a MAX-measured one short of the edge, has no design form (as before).
    if (f.start !== undefined || f.span !== b[f.along]) return null;
    const sideDim = uvDims(f.through).find((d) => d !== f.along)!;
    return { kind, dirs: [localToDir(b, sideDim, f.side), plusDir(b, f.through)], values: [f.rise] };
  }
  if (kind === 'corner') {
    const f = cornerFields(c)!;
    // fu 417: model-facing, strict. A corner at an offset has no design form (never a corner at the part's corner).
    if (f.start !== undefined) return null;
    const [u, v] = uvDims(f.through);
    const faces = [localToDir(b, u, f.uFrom), localToDir(b, v, f.vFrom)].sort((p, q) => DIRS.indexOf(p) - DIRS.indexOf(q));
    return { kind, dirs: faces, values: [f.radius] };
  }
  return null;
}

type Key = number[];
const designKey = (w: WorldCurve): Key => [KINDS.indexOf(w.kind), DIRS.indexOf(w.dirs[0]!), DIRS.indexOf(w.dirs[1]!), ...w.values];
const compareKeys = (a: Key, c: Key): number => {
  for (let i = 0; i < Math.max(a.length, c.length); i += 1) {
    const p = a[i] ?? -Infinity;
    const q = c[i] ?? -Infinity;
    if (p !== q) return p < q ? -1 : 1;
  }
  return 0;
};

/**
 * A part's curves in design form (spec §4.2), sorted canonically (kind arch, bow, corner; then `DIRS` index of `dirs[0]`,
 * `dirs[1]`; then values); null when any curve has none: no preset reads it (`deriveCurveKind` null), or a bow whose stored
 * span is not exactly `b[along]`. That null is the ONE predicate for "this part's curves are carried" (`curvesCarried`).
 * An arch's or bow's through axis is written with `+`; a corner's two faces in DIRS order; an arch's `start` < `end`,
 * world offsets from the part's min corner.
 */
export function worldCurves(b: Board): WorldCurve[] | null {
  const out: WorldCurve[] = [];
  for (const c of b.curves) {
    const w = worldOf(b, c);
    if (!w) return null;
    out.push(w);
  }
  return out.sort((x, y) => compareKeys(designKey(x), designKey(y)));
}

/**
 * The same curve in WORLD words (spec §4.3): `a`'s design form on `aBoard` equals `c`'s on `board` — kind and directions
 * exactly, an arch's stations and rise within 1e-9 (a notch's rise is half its stored chord), a bow's rise and a corner's
 * radius exactly. Never `sameCurve` on the stored fields: an arch's
 * `from` is not in the design form. False when either has no design form (carried, never matched). `aBoard` (default
 * `board`) is the part `a` is read on: Refine passes the ORIGINAL part (AI-profiles Ruling 10; a bow is matched on the new
 * part only, B6 — the caller's rule).
 */
export function sameWorldCurve(a: Curve, c: Curve, board: Board, aBoard: Board = board): boolean {
  const x = worldOf(aBoard, a);
  const y = worldOf(board, c);
  if (!x || !y || x.kind !== y.kind || x.dirs[0] !== y.dirs[0] || x.dirs[1] !== y.dirs[1]) return false;
  if (x.kind !== 'arch') return x.values[0] === y.values[0];
  // The rise too: a notch's is half its STORED chord, which differs by an ulp between a from-min and a from-max encoding.
  return x.values.every((v, i) => Math.abs(v - y.values[i]!) <= STATION_EPS);
}

/**
 * The stored distances `curvesFor`'s `known` takes (AI-curves spec §4.1, B4; controller rulings, tasks 7 and 9): each ARCH's
 * stored `start` and its arc's `to` along `along`, and `dim − ` each, on `b` — both ends, or a reversed axis drifts the far end
 * by an ulp. It reads the arches `archFields` recognises, whose arc is `segments[0]`; a bow and a corner store no distance.
 * The ONE helper for both callers: Refine's convertPart (the ORIGINAL part in the kept frame and its original curves) and
 * `turnCandidates` (the part itself and its own curves).
 */
export function archStations(b: Pick<Board, Dimension>, curves: readonly CurveCut[]): number[] {
  return curves.flatMap((c) => {
    const f = archFields(c);
    if (!f) return [];
    const k = uvDims(f.through)[0] === f.along ? 0 : 1;
    const s = c.start[k]!;
    const t = c.segments[0]!.to[k]!;
    const L = b[f.along];
    return [s, t, L - s, L - t];
  });
}

/** A part whose curves are CARRIED (spec §4.2): it has curves and at least one has no design form. */
export function curvesCarried(b: Board): boolean {
  return b.curves.length > 0 && worldCurves(b) === null;
}
