import type { AngleCut, Board, CutFrom, Dimension } from './types';
import { angleCutsThatRemoveStock, bevelFields, chamferFields, compoundLongCorner, depthAt, depthAtCross, throughOf, miterDegrees, miterLongSide, sawSettings, zeroStation } from './angleCuts';
import { formatLength, type Units } from '../units/length';

/** The cut's angle from square, degrees: atan(Δdepth / Δstation). A 45° miter stores depth = run (spec §2.3). */
export function angleDegrees(c: Pick<AngleCut, 'points'>): number {
  const [[s1, q1], [s2, q2]] = c.points;
  return (Math.atan(Math.abs(q2 - q1) / Math.abs(s2 - s1)) * 180) / Math.PI;
}

/** Whether a cut with an `across` slope has no other: its line is level along `along` (to 1e-9), so ONE saw angle cuts it. */
export const acrossOnly = (c: Pick<AngleCut, 'points' | 'across'>): boolean =>
  c.across !== undefined && Math.abs(c.points[1][1] - c.points[0][1]) <= 1e-9;

/** A compound miter's saw settings (`sawSettings`), whichever dimension its line runs along. */
export function compoundSaw(c: AngleCut): { miter: number; blade: number } {
  const [[s1, q1], [s2, q2]] = c.points;
  const k = (q2 - q1) / (s2 - s1), rise = c.across!.rise;
  return c.along === 'width' ? sawSettings(k, rise) : sawSettings(rise, k);
}

/** The miter row's second slope (typed compound miters spec, fu 470), shown on the edge face as the first is on the broad one. */
export const tiltLabel = (dim: 'width' | 'thickness') => `Tilt across the ${dim}`;
export const TILT_LONG = 'Long side of the tilt';
/** A compound end whose long corner a later resize moved off the end. `setIn` > 0: the corner is cut back; < 0: a flat is left there.
 *  Null when it would print as nothing (a levelled end is rounded by less than a bench can see). */
export const longCornerOff = (setIn: number, units: Units): string | null => (formatLength(Math.abs(setIn), units) === formatLength(0, units) ? null : setIn > 0
  ? `The long corner stands ${formatLength(setIn, units)} in from the end.`
  : `The cut starts ${formatLength(-setIn, units)} past the long corner, which leaves a flat there.`);
export const LONG_CORNER_TO_END = 'Cut to the long corner';

const other = (f: 'min' | 'max') => (f === 'min' ? 'max' : 'min');

/**
 * A face as the bench names it (fu 300): a LENGTH face is an end — "the length max end", as miters and tapers already
 * say — and any other face is "the width face (min side)". The one place a face's name is spelled, for every angle line.
 */
export function faceName(dim: Dimension, side: CutFrom): string {
  return dim === 'length' ? `the length ${side} end` : `the ${dim} face (${side} side)`;
}

/**
 * One angle cut as a bench line (angle-cuts spec §4.2), worded from its `kind`
 * in the cut list's existing vocabulary. THE ONE home of these strings: the cut
 * list and the part diagrams both print what this returns (invariant 19). The
 * degree sign is HTML text, never a measured SVG label.
 */
export function angleLine(board: Board, c: AngleCut, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  const deg = `${angleDegrees(c).toFixed(1)}°`;
  const side = faceName(c.face, c.from);
  const A = board[c.along];
  const z = zeroStation(c);
  const near = depthAt(c, 0);
  switch (c.kind) {
    case 'taper':
      if (near > 0 && Number.isFinite(z) && z > 0 && z <= A) {
        return `Taper ${f(near)} off ${side}, from ${f(z)} from the ${c.along} ${c.alongFrom} end to that end`;
      }
      // Deepening toward the far end: the same standard form, measured from the deep end.
      if (near <= 0 && depthAt(c, A) > 0 && Number.isFinite(z) && z >= 0 && z < A) {
        return `Taper ${f(depthAt(c, A))} off ${side}, from ${f(A - z)} from the ${c.along} ${other(c.alongFrom)} end to that end`;
      }
      return `Taper off ${side}: ${f(Math.max(0, near))} at the ${c.along} ${c.alongFrom} end, ${f(Math.max(0, depthAt(c, A)))} at the ${c.along} ${other(c.alongFrom)} end`;
    case 'miter':
      // A compound miter (square-set legs §4): both slopes in degrees, display only — the along slope as every miter
      // prints it, the across slope (`rise`) the same way — then its LONG CORNER (ruling TFa), the end face's corner of
      // least full depth, named by its side on each dimension, so mirror-twin legs print different rows.
      if (c.across) {
        const lc = compoundLongCorner(c, board)!;
        const through = throughOf(c);
        // Square along, sloped across alone (a diagonal apron's end on a plumb leg, fu 679): one saw angle, so a plain miter's line.
        if (acrossOnly(c)) return `Miter ${miterDegrees(Math.abs(c.across.rise)).toFixed(1)}° across the ${through} at the length ${c.from} end, long point on the ${through} ${lc.through} side`;
        const saw = compoundSaw(c);
        return `Compound miter at the length ${c.from} end: ${deg} across the ${c.along}, ${miterDegrees(Math.abs(c.across.rise)).toFixed(1)}° across the ${through}, long corner at the ${c.along} ${lc.along} side and the ${through} ${lc.through} side (saw: miter ${saw.miter.toFixed(1)}°, blade tilt ${saw.blade.toFixed(1)}°)`;
      }
      return `Miter ${deg} across the ${c.along} at the ${c.face} ${c.from} end, long point on the ${c.along} ${miterLongSide(c, board)} side`;
    case 'bevel': {
      const bf = bevelFields(c, board);
      if (!bf) return `Bevel ${deg} off ${side}, across the ${c.along}`;
      return `Bevel ${deg} off ${side}, across the ${c.along}, long point on the ${c.along} ${bf.longSide} side`;
    }
    case 'chamfer': {
      const cf = chamferFields(c, board);
      if (!cf) return `Chamfer ${deg} off ${side}, across the ${c.along}`;
      const through = throughOf(cf);
      const edge = `the edge between ${faceName(cf.face, cf.from)} and ${faceName(cf.along, cf.alongFrom)}, along the ${through}`;
      return cf.legFace === cf.legAlong
        ? `Chamfer ${f(cf.legFace)} on ${edge}`
        : `Chamfer ${f(cf.legFace)} into the ${cf.face} × ${f(cf.legAlong)} into the ${cf.along}, on ${edge}`;
    }
  }
}

/**
 * The short point of a part cut at one or both ends (spec §4.2, amended
 * 2026-10-12, fu 281): the shortest long edge. At each corner of the end-face
 * rectangle (width × thickness) an end's depth is its deepest end cut there
 * (a cut on the length face, whatever its `kind`: kind never decides geometry),
 * clamped to [0, length] (an end chamfer leaving a tongue excluded, fu 385); the short point is the least over the corners of
 * length less both ends' depths, clamped at 0. (Each end's depth is a max of
 * linear functions, so convex; the remaining length is concave and its least is at a corner.) A compound end's depth
 * is its full depth at the corner (`depthAtCross`, square-set legs §4). Null when the part has no end cut that removes stock.
 */
export function shortPointLine(board: Board, units: Units): string | null {
  // fu 385 (the user's ruling): an end CHAMFER that leaves part of the end face standing (a raised panel's tongue) is not a
  // length-setting cut — the stock is cut to length first — so it never sets the short point. One whose leg reaches the
  // far face is a miter by geometry and still counts.
  const tongued = (c: AngleCut) => {
    if (c.kind !== 'chamfer') return false;
    const cf = chamferFields(c, board);
    return cf !== null && cf.face === 'length' && cf.legAlong < board[cf.along] - 1e-9;
  };
  const ends = angleCutsThatRemoveStock(board).filter((c) => c.face === 'length' && !tongued(c));
  if (ends.length === 0) return null;
  const L = board.length;
  const depth = (end: 'min' | 'max', corner: { width: number; thickness: number }) => Math.max(0, ...ends.filter((c) => c.from === end).map((c) => {
    const x = corner[c.along as 'width' | 'thickness'];
    const s = c.alongFrom === 'min' ? x : board[c.along] - x;
    if (!c.across) return Math.min(L, Math.max(0, depthAt(c, s)));
    // A compound end's FULL depth at the corner (square-set legs §4): t from `across.from`'s side of the through dimension.
    const through = throughOf(c) as 'width' | 'thickness';
    const t = c.across.from === 'min' ? corner[through] : board[through] - corner[through];
    return Math.min(L, Math.max(0, depthAtCross(c, board, s, t)));
  }));
  let least = L;
  for (const width of [0, board.width]) for (const thickness of [0, board.thickness]) {
    const corner = { width, thickness };
    least = Math.min(least, L - depth('min', corner) - depth('max', corner));
  }
  return `Short point ${formatLength(Math.max(0, least), units)}`;
}

/** "Stop it" (fu 894, stop-chamfer spec S8; approved in copy review fu 1061): the Angles chamfer row's button, its title (the seeded
 *  inset, `stoppedSeed`'s, in the project's units) and the note when it is withheld (fu 388: the refusal's own words up to
 *  its dash, as `optionReason` reads them). */
export const STOP_CHAMFER_BUTTON = 'Make it stopped';
export const stopChamferTitle = (inset: number, units: Units): string =>
  `Replace with a stopped chamfer under Profiles, ${formatLength(inset, units)} in from each end`;
export const stopChamferWithheld = (reason: string): string => `Can't make it stopped: ${reason}.`;
