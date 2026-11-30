import type { AngleCut, Board, CutFrom, Dimension } from './types';
import { DIMENSION_ORDER, axisDimensions } from './geometry';
import { ANGLE_KINDS, angleCutRemovesNothing, angleCutValues, bevelAcross, bevelCut, chamferCut, miterCut, miterDegrees, miterRatio } from './angleCuts';
import { DIRS, dirToLocal, localToDir } from './taperWorld';
import type { Dir } from './taperWorld';

/**
 * Miters, bevels and chamfers in WORLD words (AI-angles spec §5): the design schema's form. The ONE place a design
 * miter, bevel or chamfer crosses to stored cuts and back, through invariant 44's helpers, writing through the
 * Properties writers so a generated cut is stored exactly as a hand-made one. Model-facing text only (no `→ units`).
 */
export interface WorldMiter { end: Dir; longPoint: Dir; angle: number }
export interface WorldBevel { face: Dir; longPoint: Dir; angle: number }
export interface WorldChamfer { edge: [Dir, Dir]; legs: [number, number] }
export interface WorldAngles { miters: WorldMiter[]; bevels: WorldBevel[]; chamfers: WorldChamfer[] }
export const noAngles = (): WorldAngles => ({ miters: [], bevels: [], chamfers: [] });

/** Which rule a cut broke — for a caller that words it for a PERSON (Refine's refusal). */
export type AngleFaultCode = 'direction' | 'angle' | 'legs' | 'no-wood';

const AXES = 'xyz';
const rank = (d: Dir) => DIRS.indexOf(d);
const tenth = (deg: number) => Math.round(deg * 10) / 10;

/**
 * The exact-angle map (`angleRatiosOf`): degree value → stored slope, and, keyed by `depthKey(degree value, run)`, the stored
 * DEPTH of each original miter or bevel (fu 877 F2). A slope keeps the first of two printing one degree value, and
 * `run × (depth ÷ run)` need not give `depth` back, so an untouched cut re-stored through the slope alone can move by an ulp;
 * its own depth, looked up by its degree value AND its run, cannot. A plain map (no `depths`) is the slope half alone.
 */
export type ExactAngles = ReadonlyMap<number, number> & { readonly depths?: ReadonlyMap<string, number> };
const depthKey = (degrees: number, run: number) => `${degrees}|${run}`;
/** The stored depth for a cut at `degrees` over `run`, else `run × ratio` (exact when the ratio is 1). */
const depthFor = (degrees: number, run: number, ratio: number, exact?: ExactAngles) => exact?.depths?.get(depthKey(degrees, run)) ?? run * ratio;

/**
 * Degrees → the stored slope: a degree value Refine wrote (`exact`, from `angleRatiosOf`) maps back to the stored ratio,
 * exactly; any other is rounded to 0.1° (the angle field's resolution) and written through `miterRatio` (45° → 1).
 */
export function ratioFor(degrees: number, exact?: ExactAngles): number {
  const hit = exact?.get(degrees);
  return hit !== undefined ? hit : miterRatio(tenth(degrees));
}

/** Kind order (`ANGLE_KINDS`), then the stored fields in `ANGLE_CUT_KEYS` order (strings before numbers never mix). */
export function sortAngleCuts<T extends Omit<AngleCut, 'id'>>(cuts: T[]): T[] {
  const cmp = (x: T, y: T) => {
    const k = ANGLE_KINDS.indexOf(x.kind) - ANGLE_KINDS.indexOf(y.kind);
    if (k !== 0) return k;
    const a = angleCutValues(x);
    const b = angleCutValues(y);
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
      const p = a[i]!;
      const q = b[i]!;
      if (p === q) continue;
      return typeof p === 'number' && typeof q === 'number' ? p - q : String(p) < String(q) ? -1 : 1;
    }
    // A cut without `across` has the shorter values (a prefix of a compound one's): it sorts first, both ways round.
    return a.length - b.length;
  };
  return [...cuts].sort(cmp);
}

/**
 * Design angles → stored cuts on `b` (oriented; legs already snapped), in the canonical order (§5.2), or the first rule
 * broken, as a phrase the caller prefixes with the part's name: "has a miter at +x, …".
 */
export function angleCutsFor(b: Board, a: WorldAngles, exact?: ExactAngles): { cuts: Omit<AngleCut, 'id'>[] } | { fault: string; code: AngleFaultCode } {
  const L = AXES[axisDimensions(b).indexOf('length')]!.toUpperCase();
  const angleOk = (deg: number) => exact?.has(deg) === true || (tenth(deg) > 0 && tenth(deg) < 90);
  const cuts: Omit<AngleCut, 'id'>[] = [];
  const ends = new Set<CutFrom>();
  for (const m of a.miters) {
    const e = dirToLocal(b, m.end);
    if (e.dim !== 'length') return { fault: `has a miter at ${m.end}, which is not an end of the part; a miter cuts an end (its length runs along ${L})`, code: 'direction' };
    if (ends.has(e.from)) return { fault: `has two miters at its ${m.end} end`, code: 'direction' };
    ends.add(e.from);
    const lp = dirToLocal(b, m.longPoint);
    if (lp.dim === 'length') return { fault: `has a miter at its ${m.end} end whose long point ${m.longPoint} is an end; the long point is on a side`, code: 'direction' };
    if (!angleOk(m.angle)) return { fault: `has a miter at its ${m.end} end whose angle (${m.angle}) is not between 0 and 90 degrees`, code: 'angle' };
    const ratio = ratioFor(m.angle, exact);
    if (b[lp.dim] * ratio > b.length) return { fault: `has a miter at its ${m.end} end that cuts deeper than the part is long`, code: 'no-wood' };
    const cut = miterCut({ end: e.from, across: lp.dim as 'width' | 'thickness', longSide: lp.from, ratio }, b);
    const [, [run]] = cut.points;
    cuts.push({ ...cut, points: [[0, 0], [run, depthFor(m.angle, run, ratio, exact)]] });
  }
  // No pair check (final review M1): a miter removes nothing along its long-point side, so at the corner where both long
  // points lie two miters, each shallower than the length, remove nothing — they always leave wood. The converter's
  // bodies check (`boardBodies`, generated.ts) still refuses a part its cuts empty together.
  for (const v of a.bevels) {
    const f = dirToLocal(b, v.face);
    if (f.dim === 'length') return { fault: `has a bevel on ${v.face}, which is an end of the part; a bevel is cut on a side`, code: 'direction' };
    const across = bevelAcross(f.dim as 'width' | 'thickness');
    const lp = dirToLocal(b, v.longPoint);
    if (lp.dim !== across) {
      return { fault: `has a bevel on ${v.face} whose long point ${v.longPoint} is not across that face (use ${localToDir(b, across, 'min')} or ${localToDir(b, across, 'max')})`, code: 'direction' };
    }
    if (!angleOk(v.angle)) return { fault: `has a bevel on ${v.face} whose angle (${v.angle}) is not between 0 and 90 degrees`, code: 'angle' };
    const ratio = ratioFor(v.angle, exact);
    if (b[across] * ratio > b[f.dim]) return { fault: `has a bevel on ${v.face} that cuts deeper than the part is thick there`, code: 'no-wood' };
    const cut = bevelCut({ face: f.dim as 'width' | 'thickness', from: f.from, longSide: lp.from, ratio }, b);
    const [, [run]] = cut.points;
    cuts.push({ ...cut, points: [[0, 0], [run, depthFor(v.angle, run, ratio, exact)]] });
  }
  for (const c of a.chamfers) {
    const [p, q] = c.edge.map((d) => dirToLocal(b, d)) as [{ dim: Dimension; from: CutFrom }, { dim: Dimension; from: CutFrom }];
    const edge = `${c.edge[0]}/${c.edge[1]}`;
    if (p.dim === q.dim) return { fault: `has a chamfer on ${edge}, which is not an edge (both faces are on one axis)`, code: 'direction' };
    if (!(c.legs[0] > 0 && c.legs[1] > 0)) return { fault: `has a chamfer on the ${edge} edge whose legs are not both above 0`, code: 'legs' };
    if (c.legs[0] > b[p.dim] || c.legs[1] > b[q.dim]) return { fault: `has a chamfer on the ${edge} edge with a leg longer than the part is across`, code: 'no-wood' };
    const first = DIMENSION_ORDER.indexOf(p.dim) < DIMENSION_ORDER.indexOf(q.dim);
    const [f, g, lf, lg] = first ? [p, q, c.legs[0], c.legs[1]] : [q, p, c.legs[1], c.legs[0]];
    cuts.push(chamferCut({ face: f.dim, from: f.from, along: g.dim, alongFrom: g.from, legFace: lf, legAlong: lg }, b));
  }
  const seen = new Set<string>();
  for (const c of cuts) {
    const key = `${c.kind}|${c.face}|${c.from}|${c.along}|${c.alongFrom}`;
    if (seen.has(key)) return { fault: `has two ${c.kind}s on the same ${c.kind === 'chamfer' ? 'edge' : 'face with the same long point'}`, code: 'direction' };
    seen.add(key);
    if (angleCutRemovesNothing(b, c as AngleCut)) return { fault: `has a ${c.kind} that removes no wood`, code: 'no-wood' };
  }
  return { cuts: sortAngleCuts(cuts) };
}

/**
 * A part's miters, bevels and chamfers in design form (§5.3), each list in one canonical order (DIRS rank), a chamfer's
 * edge normalised to DIRS rank with its legs following. Recognised STRUCTURALLY — the shape its writer stores (a miter
 * or bevel at any run: a resize does not rewrite it) — so its numbers read back exactly; null when any non-taper cut has another shape (Refine refuses those, §6.1).
 */
export function worldAngles(b: Board): WorldAngles | null {
  const out = noAngles();
  for (const c of b.angleCuts) {
    if (c.kind === 'taper') continue;
    // A compound miter (square-set legs spec §4, ruling T6b) has no design form: its points alone read as a plain miter
    // and `across` would be lost. Null, so every caller refuses or keeps (Refine's 'angle-form', no turn), never drops it.
    if (c.across !== undefined) return null;
    const [[s0, q0], [s1, q1]] = c.points;
    if (c.kind === 'miter' || c.kind === 'bevel') {
      const shaped = c.kind === 'miter'
        ? c.face === 'length' && c.along !== 'length'
        : c.face !== 'length' && c.along === bevelAcross(c.face as 'width' | 'thickness');
      // The writer stores the run as the part's dimension then; a later resize leaves the cut's numbers alone (final review
      // I1), so any run is accepted: the line through station 0 at depth 0 with slope q1/s1 is the same plane.
      if (!(shaped && s0 === 0 && q0 === 0 && Number.isFinite(s1) && s1 > 0 && Number.isFinite(q1) && q1 > 0)) return null;
      const angle = miterDegrees(q1 / s1);
      const longPoint = localToDir(b, c.along, c.alongFrom);
      if (c.kind === 'miter') out.miters.push({ end: localToDir(b, 'length', c.from), longPoint, angle });
      else out.bevels.push({ face: localToDir(b, c.face, c.from), longPoint, angle });
    } else {
      const canonical = c.face !== c.along && DIMENSION_ORDER.indexOf(c.face) < DIMENSION_ORDER.indexOf(c.along);
      if (!(canonical && s0 === 0 && q1 === 0 && Number.isFinite(q0) && q0 > 0 && Number.isFinite(s1) && s1 > 0)) return null;
      const p = { d: localToDir(b, c.face, c.from), leg: q0 };
      const q = { d: localToDir(b, c.along, c.alongFrom), leg: s1 };
      const [x, y] = rank(p.d) <= rank(q.d) ? [p, q] : [q, p];
      out.chamfers.push({ edge: [x.d, y.d], legs: [x.leg, y.leg] });
    }
  }
  out.miters.sort((x, y) => rank(x.end) - rank(y.end) || rank(x.longPoint) - rank(y.longPoint) || x.angle - y.angle);
  out.bevels.sort((x, y) => rank(x.face) - rank(y.face) || rank(x.longPoint) - rank(y.longPoint) || x.angle - y.angle);
  out.chamfers.sort((x, y) => rank(x.edge[0]) - rank(y.edge[0]) || rank(x.edge[1]) - rank(y.edge[1]) || x.legs[0] - y.legs[0] || x.legs[1] - y.legs[1]);
  return out;
}

/**
 * The exact-angle map (§6.2): each degree value `worldAngles` writes for a miter or bevel on these parts → its stored
 * slope (depth ÷ run, read off the points). `ratioFor` uses it so an untouched angle is re-stored exactly. Two slopes
 * printing the same degree value keep the first (they differ by float noise only). `depths` holds each cut's own stored
 * depth by its degree value and run (fu 877 F2), so an untouched cut comes back to the bit; two cuts sharing both (their
 * depths then at most an ulp apart) keep one, a known limit.
 * A compound miter contributes nothing (ruling T6b): `worldAngles` writes no degree value for one.
 */
export function angleRatiosOf(boards: readonly Board[]): Map<number, number> & { depths: Map<string, number> } {
  const depths = new Map<string, number>();
  const out = Object.assign(new Map<number, number>(), { depths });
  for (const b of boards) {
    for (const c of b.angleCuts) {
      if (c.kind !== 'miter' && c.kind !== 'bevel') continue;
      // A compound miter's along slope is not its angle (ruling T6b): never read as a plain miter's degree value.
      if (c.across !== undefined) continue;
      const [[, ], [s1, q1]] = c.points;
      if (!(s1 > 0 && q1 > 0)) continue;
      const deg = miterDegrees(q1 / s1);
      if (!out.has(deg)) out.set(deg, q1 / s1);
      depths.set(depthKey(deg, s1), q1);
    }
  }
  return out;
}
