import type { AngleCut, BandType, Board, CurveCut, CutFrom, Dimension, HoleRow, ProfileSide, RectTenon, RoundTenon, Span } from './types';
import { camGroove, coneSilhouettes, farRadius, HOLE_EPS, headsMeet, holeRing, tiltedHole, type CamGroove, type Hole } from './holes';
import { holeLine } from './holeText';
import { drawnMouth, mortisesOf } from './mortises';
import { pinHoles } from './drawbore';
import { boreSpan, cavitySpan } from './pinCrossings';
import { cutEntry, honouredHoles, openNotch, slideToCut, type CutEntry } from './holeFaults';
import { partGeometry } from './bodies';
import { DIMENSION_ORDER } from './geometry';
import { pocketCells, clippedRegion, cutShape, cutRemovesNothing, type CutKind } from './cuts';
import { buildDepthField, type FaceCell } from './depthField';
import { formatLengthBare, type Units } from '../units/length';
import { angleCutsThatRemoveStock, keptHalfSpace, throughOf } from './angleCuts';
import { angleLine } from './angleText';
import { curveOutline, cutoutFields, handholdFields, jointSpan, recessView, spanOf, twiceArea, uvDims } from './curves';
import { builtTenons, endCutOf, kerfTheta, shoulderAt, shoulderStationAt, slopedShoulder, tenonSlope, tenonTip } from './roundTenons';
import { builtRectTenons, hasHaunch, isTail, kerfBottomPlane, kerfSlabs, sectionOf, shoulderPlane, tenonSectionRing } from './rectTenons';
import { curveLineEntries } from './curveText';
import { DRAWING_CURVE_TOLERANCE, DRAWING_CURVE_SEGMENTS_MAX } from './curveDrawing';
import { fingerSets, type FingerSet } from './boxJoints';
import { fingerSetLine } from './boxJointText';
import { geometryBoard } from './profiles';
import { builtSwept, sweptInnerLine } from './sweep';
import { bandFaults, sameSide, stripBoard, type Strip } from './banding';
import { bandLine, coreNote } from './bandText';
import { biscuitPlace, miterSlotsOf, slotMiter } from './miterSlots';
import { miterSlotLine } from './splineText';
import { isBiscuitSlot } from './biscuitModel';
import { biscuitSlotNote, faceBiscuitNote } from './biscuitText';
import { biscuitSlotsOf, faceSlotPlace } from './biscuitSlots';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { miterSlotFaults } from './miterSlotFaults';
import { miterKeysOf } from './miterKeys';
import { miterKeyLine } from './keyText';
import { faceOutline, sideStretch } from './profilePath';

/** One angle cut in a view (spec §4.3): the wedge it removes, in (h, v) board inches, and its bench line. */
export interface DiagramAngle { id: string; poly: [number, number][]; label: string }

/**
 * One cut as it appears in a view, in BOARD INCHES.
 *
 * No pixels, no drawing units — those belong to `panels/diagramScale.ts`.
 * Keeping them out is what lets this module be tested against measurements
 * rather than against a rendering.
 */
export interface DiagramCut {
  /** `Cut.id` verbatim. Stable within the view; the React key. */
  id: string;
  /** [min, max] along the view's HORIZONTAL axis, board inches: the cut's box clipped to the board (fu 197). */
  h: Span;
  /** [min, max] along the view's VERTICAL axis, board inches: the cut's box clipped to the board (fu 197). */
  v: Span;
  /** Which axis the cut's position is measured along (`CutShape.pos`). */
  axis: 'h' | 'v';
  /** e.g. `3/8" deep`, already formatted. */
  depthLabel: string;
  /** e.g. `6"` — where the opening starts, from the position axis's min end. */
  offsetLabel: string;
  /** e.g. `3/4"` — the opening's extent along the position axis. */
  widthLabel: string;
  /**
   * The word from `cutShape` (the same `CutShape` the setup line formats). Representative of its
   * row, not consensus — see follow-up 55a in docs/follow-ups.md.
   */
  kind: CutKind;
  /** e.g. `1"` — how far short of the RUN axis's min end; present only where that end is closed. */
  stopMinLabel?: string;
  /** How far short of the RUN axis's max end; present only where that end is closed. */
  stopMaxLabel?: string;
  /** The opening's extent along its run axis; present exactly when a stop is. */
  lengthLabel?: string;
}

/**
 * A hole seen down its axis (spec §4.3): a circle, board inches, in the view's (h, v). A TILTED bore's mouth (and a
 * through bore's exit) is an ellipse (angled holes spec §8), and only then carries `rx`, `ry` and `rot`: `rx = r` across
 * the tilt, `ry = r / cos θ` along it, and `rot` the degrees SVG's `rotate()` turns the ellipse's rx axis by from +h
 * toward +v, in (−90, 90] — so the ry axis lies along the bit's lateral travel, at the sightline. A square hole's entry
 * has none of them (diagramIdentity). A tilted bore ENTERING through its end miter (dowelled miters spec §5) draws its
 * mouth on the cut plane instead (`slidEllipse`: centred on `c + run·bit`, `rx` the major semi-axis). A HEADED row's entry circle also carries `headR`, the counterbore's or countersink's
 * radius, concentric with `r` (counterbores spec §8); the exit circle never does, and a headless hole has no such key.
 * A REAMED bore's mouth or exit whose true outline is not the circle (fu 1099 (f): tilted, or entering through an end cut) is
 * the EXACT ellipse through that ring seen down the face axis (`ringEllipse`): `rx` its major semi-axis, and `eh`, `ev` its
 * centre when it is not (h, v) — a cone's section sits off the axis crossing, which stays the centre mark (where the bit goes).
 */
export interface DiagramHole {
  row: string; index: number; h: number; v: number; r: number; rx?: number; ry?: number; rot?: number; headR?: number;
  eh?: number; ev?: number;
  /** An OPEN notch's circle (open holes spec §5, fu 331: `openNotch`): drawn clipped to the outline, which is broken across its
   *  chord; its centre cross only where the centre is on the part. Absent on every other hole. */
  open?: true;
}
/** A hole seen across its axis: the box of its depth, drawn dashed (the two walls and, when blind, the bottom). */
export interface DiagramHoleSide {
  row: string; index: number; h: Span; v: Span;
  /** Which in-plane axis the hole's depth runs along: its two walls are lines along it. */
  axis: 'h' | 'v';
  /** Where the bottom line is drawn (blind holes only); null for a through hole. */
  bottomAt: 'hmin' | 'hmax' | 'vmin' | 'vmax' | null;
  /** An OPEN notch seen in the view of the side it opens through (open holes spec §5, fu 331): the opening is visible, so its
   *  box is drawn SOLID. Absent on every other side (a closed hole's, or a notch's seen from any other side: dashed). */
  open?: true;
  /**
   * A TILTED bore only (angled holes spec §8): the slanted band's four corners in (h, v) — `[mouth₊, far₊, far₋, mouth₋]`.
   * The walls are mouth₊→far₊ and mouth₋→far₋, the silhouette generators r either side of the bit's projected line; the
   * mouths sit on the entry face, a through bore's far corners on the exit face, a blind bore's at the ends of its bottom
   * disc's projected diameter (square to the bit), the bottom drawn between them. `h` and `v` are then the band's box.
   */
  quad?: [[number, number], [number, number], [number, number], [number, number]];
  /**
   * A HEADED hole only (counterbores spec §8): the head's box in (h, v), `h` and `v` the bore's as before. Axially it runs
   * from the mouth over the head's reach (clamped to the hole's depth), laterally ±R. The side drawing is stepped, or for
   * `cone` a trapezoid from the head box's mouth corners to the bore's at the end of the reach. `mouth` is the side of the
   * hole's box the head opens on (from `dir`, never inferred from the spans: a head that outruns a through bore spans it all).
   * Absent for a headless hole.
   */
  head?: { h: Span; v: Span; cone: boolean; mouth: 'hmin' | 'hmax' | 'vmin' | 'vmax' };
  /**
   * A FAR-SIDE counterbore only (fu 572, far-side counterbore spec §7): its box in (h, v), built as `head`'s, from the far
   * face over its reach (clamped to the hole's depth), laterally ±R₂; drawn stepped. `mouth` is the side of the hole's box it
   * opens on, the far side (from `dir`, the end opposite the head's). Absent unless the row has one.
   */
  exit?: { h: Span; v: Span; mouth: 'hmin' | 'hmax' | 'vmin' | 'vmax' };
  /**
   * Heads that MEET only (fu 1091, heads-meet spec §3, `headsMeet`): `head` then runs from the mouth to the junction and `exit`
   * from the far face back to it, so the two boxes share that end. `step`: draw the floor annulus there (outer to inner);
   * `end`: a countersink's box at the junction, ±its radius there (its walls end on that, not on the bore). Absent otherwise.
   */
  meet?: { step: boolean; end?: { h: Span; v: Span } };
  /**
   * A POINTED hole only (pointed bottoms spec §7): the cone's box beyond the bore's bottom, axially from the bottom over
   * `coneReach`, laterally the bore's ±r (a brad point's spur: `pointReach`, ±pointRadius, brad-point spec §7). Drawn as
   * two lines from the box's base corners to the apex (the box's far end, on the axis); the bottom line stays (the crease). Absent for a flat hole, and for a point the hole does not honour.
   */
  point?: { h: Span; v: Span };
  /**
   * A TILTED band's point only (fu 1079, tilted-point spec §5), in (h, v): the two base points and the apex. The base points
   * are the bottom's silhouette points (a twist bit's: the quad's far corners; a brad spur's: ±D/8 from the bottom's centre
   * along the same in-plane normal), the apex `point` along the bit past the bottom's centre. Drawn as two lines to the
   * apex; the bottom line stays. Absent on every other band.
   */
  pointTri?: [[number, number], [number, number], [number, number]];
  /**
   * A paired CAM's band only (cam-and-bolt spec §6.2), in a view whose lateral axis is the bolt's: the wall on the bolt's side
   * is open across the bolt's opening, `[from, to]` along the cam's axis (clamped to the band). Drawn as two pieces. Absent
   * for every other band (diagramIdentity).
   */
  gap?: { wall: 'hmin' | 'hmax' | 'vmin' | 'vmax'; from: number; to: number };
  /**
   * A pin crossing its socket or mortise (fu 1122 D6, pin crossings drawn spec E3), on the PIN's band and on the crossed
   * SOCKET's: each wall left open over `[from, to]` along the hole's axis (axial coordinates, `from < to`), where the pin's wall
   * runs through the cavity's air or the socket's wall through the pin's bore. `wall` 0 is the band's first wall (a box's
   * min-lateral one, a `quad`'s mouth₊ → far₊), 1 the other. Solved only by `pinCrossings.ts` (`cavitySpan`, `boreSpan`; inv 50).
   * Absent on every other band, and never beside `gap` (a cam pair is no pin).
   */
  breaks?: { wall: 0 | 1; from: number; to: number }[];
}

/** A tilted bore's entry or exit ellipse (DiagramHole's doc): the view draws `hi` horizontal, `vi` vertical. */
function tiltedEllipse(h: Hole, hi: number, vi: number, r = h.radius): { rx: number; ry: number; rot: number } {
  let rot = (Math.atan2(h.bit[vi]!, h.bit[hi]!) * 180) / Math.PI - 90;
  if (rot <= -90) rot += 180;
  return { rx: r, ry: r * Math.hypot(h.bit[0], h.bit[1], h.bit[2]), rot };
}

/**
 * A tilted ENTERING bore's mouth seen down its face axis (dowelled miters spec §5): the ring slid along the bit onto the cut
 * plane (`slideToCut`) is the image of the bore's circle under a linear map, so ring vertices 0 and ¼ (radii square to each
 * other) slid and projected are CONJUGATE semi-diameters p, q of the drawn ellipse. Its semi-axes are the square roots of
 * the eigenvalues of `ppᵀ + qqᵀ`, `rot` the major axis's angle from +h toward +v in (−90, 90] (`rx` along it). Centre: the
 * slid mouth centre, `c + run·bit`.
 */
function slidEllipse(h: Hole, cut: CutEntry, hi: number, vi: number): { h: number; v: number; r: number; rx: number; ry: number; rot: number } {
  const ring = holeRing(h, 0);
  const c = slideToCut(cut, h, h.centre);
  const semi = (k: number) => { const m = slideToCut(cut, h, ring[k]!); return [m[hi]! - c[hi]!, m[vi]! - c[vi]!] as const; };
  const [p, q] = [semi(0), semi(ring.length / 4)];
  const a = p[0] * p[0] + q[0] * q[0]; const b = p[0] * p[1] + q[0] * q[1]; const d = p[1] * p[1] + q[1] * q[1];
  const mid = (a + d) / 2; const half = Math.hypot((a - d) / 2, b);
  let rot = (Math.atan2(2 * b, a - d) * 90) / Math.PI;
  if (rot <= -90) rot += 180;
  return { h: c[hi]!, v: c[vi]!, r: h.radius, rx: Math.sqrt(mid + half), ry: Math.sqrt(Math.max(0, mid - half)), rot };
}

/**
 * The exact ellipse through a planar ring's points seen down the face axis (fu 1099 (f)): a reamed bore's mouth or exit is the
 * cone cut by a plane (the face, or an entered cut), an ellipse, and an orthographic view of an ellipse is an ellipse, so the
 * conic `A x² + B xy + C y² + D x + E y = 1` (about the points' mean, which lies inside it) through every point is solved by
 * least squares (exact up to rounding: the ring's points lie on it) and read back as centre, semi-axes (`rx` the major) and
 * `rot`, the major axis's angle from +h toward +v in (−90, 90].
 */
function ringEllipse(pts: readonly (readonly [number, number])[]): { h: number; v: number; rx: number; ry: number; rot: number } {
  const n = pts.length;
  const mh = pts.reduce((t, p) => t + p[0], 0) / n;
  const mv = pts.reduce((t, p) => t + p[1], 0) / n;
  const M = Array.from({ length: 5 }, () => new Array<number>(6).fill(0));
  for (const [ph, pv] of pts) {
    const x = ph - mh, y = pv - mv;
    const row = [x * x, x * y, y * y, x, y];
    for (let i = 0; i < 5; i++) { for (let j = 0; j < 5; j++) M[i]![j]! += row[i]! * row[j]!; M[i]![5]! += row[i]!; }
  }
  // Gaussian elimination with partial pivoting on the 5×5 normal equations.
  for (let c = 0; c < 5; c++) {
    let p = c;
    for (let r = c + 1; r < 5; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[p]![c]!)) p = r;
    [M[c], M[p]] = [M[p]!, M[c]!];
    for (let r = 0; r < 5; r++) {
      if (r === c) continue;
      const f = M[r]![c]! / M[c]![c]!;
      for (let k = c; k < 6; k++) M[r]![k]! -= f * M[c]![k]!;
    }
  }
  const [A, B, C, Dx, Ey] = [0, 1, 2, 3, 4].map((i) => M[i]![5]! / M[i]![i]!) as [number, number, number, number, number];
  // Centre: the gradient's zero, [2A B; B 2C]·c = −[D; E].
  const det = 4 * A * C - B * B;
  const cx = (B * Ey - 2 * C * Dx) / det;
  const cy = (B * Dx - 2 * A * Ey) / det;
  // About the centre: A x² + B xy + C y² = 1 − (D cx + E cy)/2 =: K; the semi-axes are √(K/λ) over the eigenvalues λ of [A B/2; B/2 C].
  const K = 1 - (Dx * cx + Ey * cy) / 2;
  const mid = (A + C) / 2, half = Math.hypot((A - C) / 2, B / 2);
  const lo = mid - half, hi = mid + half;   // lo: the major axis
  let rot = (Math.atan2(-B, C - A) * 90) / Math.PI;
  if (rot <= -90) rot += 180;
  if (rot > 90) rot -= 180;
  return { h: mh + cx, v: mv + cy, rx: Math.sqrt(K / lo), ry: Math.sqrt(K / hi), rot };
}

/**
 * A tilted bore seen across its axis, in the view of (axial `a`, in-plane `d`): the cylinder's orthographic silhouette is
 * a band 2r wide square to the bit's projection `(dir, bit[d])`, whatever the bit's component along the view. Its walls
 * are the lines ±r·n off the projected axis (n the unit normal to it); each meets the entry face at a mouth corner, a
 * through bore's exit face `reach` further along the bit, and a blind bore's bottom disc at its projected centre ± r·n.
 * Corners as `[axial, d]`. A bore ENTERING through its end miter (`entry`, dowelled miters spec §5): each wall's mouth
 * corner is where its generator meets the cut plane instead, the offset point slid along the bit onto it (`slideToCut`);
 * the stored mouth lies in the waste. Without `entry`, as before.
 */
function tiltedBand(h: Hole, a: number, d: number, entry: CutEntry | null = null): [number, number][] {
  const bd = h.bit[d]!;
  const L = Math.hypot(1, bd);
  const n = [-bd / L, h.dir / L];
  const s0 = h.centre[a]!; const c = h.centre[d]!;
  const onCut = (k: 1 | -1): [number, number] => {
    const p: [number, number, number] = [h.centre[0], h.centre[1], h.centre[2]];
    p[a] += k * h.radius * n[0]!; p[d] += k * h.radius * n[1]!;
    const m = slideToCut(entry!, h, p);
    return [m[a]!, m[d]!];
  };
  const wall = (k: 1 | -1): [[number, number], [number, number]] => {
    const t = (-k * h.radius * n[0]!) / h.dir;   // slide the offset point along the bit back onto the entry face
    const mouth: [number, number] = entry ? onCut(k) : [s0, c + k * h.radius * n[1]! + t * bd];
    const far: [number, number] = h.through
      ? [s0 + h.dir * h.reach, mouth[1] + h.reach * bd]
      // A blind bottom is the straight chord between the disc's two silhouette points: exact when the bit lies in the
      // view plane; otherwise the disc's shallow projected bulge is omitted, as a square hole's bottom is a straight line.
      : [s0 + h.dir * h.reach + k * h.radius * n[0]!, c + h.reach * bd + k * h.radius * n[1]!];
    return [mouth, far];
  };
  const [[m1, f1], [m2, f2]] = [wall(1), wall(-1)];
  return [m1, f1, f2, m2];
}

/** A tilted blind bore's point in `tiltedBand`'s (axial, lateral) coordinates (fu 1079): base points ±ρ along the band's
 *  in-plane normal from the bottom's centre (ρ the spur's radius, or the bore's: then they are the quad's far corners, the
 *  same expressions), and the apex `point` (pointReach, along the bit) past that centre. */
function tiltedPointTri(h: Hole, a: number, d: number): [number, number][] {
  const bd = h.bit[d]!;
  const L = Math.hypot(1, bd);
  const n = [-bd / L, h.dir / L];
  const s0 = h.centre[a]!; const c = h.centre[d]!;
  const rho = h.pointRadius ?? h.radius;
  const base = (k: 1 | -1): [number, number] => [s0 + h.dir * h.reach + k * rho * n[0]!, c + h.reach * bd + k * rho * n[1]!];
  const t = h.reach + h.point! / Math.hypot(h.bit[0], h.bit[1], h.bit[2]);
  return [base(1), base(-1), [s0 + h.dir * t, c + t * bd]];
}

/**
 * A round tenon drawn in a view (round tenons spec §8), board inches: `end` the end of the length it sits on, `diameter`
 * its diameter, `shoulder` the shoulder's length coordinate. Coaxial with the length, so an END view (face `length`) draws a
 * circle of the diameter at the section's centre, and a SIDE view (face width or thickness: `horizontal` is the length)
 * the narrowed outline — the shoulder line across the section at h = `shoulder`, and the tenon's two sides at v = V/2 ± r
 * from the shoulder to the end. Only a tenon that builds is drawn (a faulted one builds nothing).
 */
export interface DiagramTenon {
  end: 'min' | 'max'; diameter: number; shoulder: number;
  /**
   * A SIDE view of a tenon whose end is mitered (fix round 1): where each side stops, the length station at which the
   * side's silhouette generator (v = V/2 − r, then V/2 + r, at the section's centre in depth) meets the end's miter plane.
   * Absent on a square end (the sides run to the end) and on an end view, so the brief's three fields are all a square
   * tenon carries.
   */
  tip?: [number, number];
  /** A TAPERED tenon (fu 449): its slope (radius lost per inch from the shoulder, `tenonSlope`) and its tip's diameter (`tenonTip`).
   *  A side view draws each side from the shoulder's radius to the radius at its stop; an end view the tip's circle inside the
   *  shoulder's. Absent on a straight tenon. */
  taper?: { slope: number; tip: number };
  /**
   * A WEDGED tenon's kerf (fu 1099 (i), diagram kerf spec §4): polylines in this view's (h, v) board inches. On an END view
   * the kerf's two walls seen down the axis, `[chord at n·q = −w, chord at n·q = +w]`, each reaching the radius at the kerf
   * bottom; on a SIDE view its hidden outline, `[bottom, low edge, high edge]`: the line across at the kerf bottom, then each
   * edge from the bottom toward the tip at `V/2 ∓ m(ρ)` (two points straight, `KERF_EDGE_POINTS` tapered). Absent unless the
   * tenon carries a wedge, so an unwedged tenon keeps exactly its keys.
   */
  kerf?: [number, number][][];
  /** A SLOPED shoulder (fu 478, F9), side views only: `line` the shoulder's station on the view's near face at v = 0 and v = V,
   *  `start` where each side (v = V/2 − r, then + r, at the section's centre in depth) leaves it. Absent when square. */
  slope?: { line: [number, number]; start: [number, number] };
}

/**
 * A rect tenon drawn in a view (fu 1104, rect tenon diagram spec §4): polylines in the view's (h, v) board inches. `lines`
 * are drawn solid, `hidden` dashed (absent when empty). On its END view: the section ring (closed; a stadium on a round-ended
 * tenon), a haunch's strip (closed) and each kerf wall across the thickness, clipped to the ring. On a SIDE view, the slice at
 * the tenon's centre in depth (`tipStations`' convention): the shoulder line across the part, the two cheeks from the
 * shoulder to the tip, and on a thickness view a haunch's step and each kerf's slot (solid); on a width view each kerf's
 * bottom (hidden). Only a tenon that builds is drawn.
 */
interface DiagramRectTenon { end: 'min' | 'max'; lines: [number, number][][]; hidden?: [number, number][][] }

/** What `buildDiagrams`' hole passes read of a row: a stored `HoleRow`, or a drawbore pin's (fu 1105: `pin:<id>`, `pin` set). */
type DrawnRow = Pick<HoleRow, 'id' | 'face' | 'from'> & { pin?: true };

/** The section ring's extent in thickness at width `y`, `[min, max]`, or null where the line misses it (fu 1104). */
function ringChord(ring: readonly [number, number][], y: number): [number, number] | null {
  const zs: number[] = [];
  ring.forEach((a, i) => {
    const q = ring[(i + 1) % ring.length]!;
    if (a[0] === q[0]) { if (a[0] === y) zs.push(a[1], q[1]); return; }
    if ((a[0] - y) * (q[0] - y) <= 0) zs.push(a[1] + ((y - a[0]) / (q[0] - a[0])) * (q[1] - a[1]));
  });
  return zs.length > 0 ? [Math.min(...zs), Math.max(...zs)] : null;
}

/** A rect tenon's lines in one view (fu 1104, spec §4), from `rectTenons.ts`' own planes and spans. `t` builds. */
function rectTenonLines(b: Board, t: RectTenon, v: Pick<DiagramView, 'face' | 'horizontal' | 'vertical'>): DiagramRectTenon {
  const hi = DIMENSION_ORDER.indexOf(v.horizontal), vi = DIMENSION_ORDER.indexOf(v.vertical);
  const at = (p: readonly number[]): [number, number] => [p[hi]!, p[vi]!];
  const s = sectionOf(b, t);
  const slabs = kerfSlabs(b, t);
  const gaps = slabs.slice(1).map((q, i): [number, number] => [slabs[i]![1], q[0]]);   // the kerfs, between slabs
  const lines: [number, number][][] = [];
  const hidden: [number, number][][] = [];
  const strip = hasHaunch(t) && t.haunchInset !== undefined && t.haunchLength !== undefined
    ? (t.haunchFrom === 'min' ? { outer: t.haunchInset, inner: s.width[0] } : { outer: b.width - t.haunchInset, inner: s.width[1] })
    : null;
  if (v.face === 'length') {
    const ring = tenonSectionRing(b, t);
    lines.push([...ring, ring[0]!].map(([y, z]) => at([0, y, z])));
    if (strip) {
      const [y0, y1] = strip.outer < strip.inner ? [strip.outer, strip.inner] : [strip.inner, strip.outer];
      const [z0, z1] = s.thickness;
      lines.push(([[y0, z0], [y1, z0], [y1, z1], [y0, z1], [y0, z0]] as const).map(([y, z]) => at([0, y, z])));
    }
    // Each kerf wall across the section at its width, clipped to the ring (exact for the faceted stadium too).
    for (const y of gaps.flat()) {
      const c = ringChord(ring, y);
      if (c) lines.push([at([0, y, c[0]]), at([0, y, c[1]])]);
    }
    return { end: t.end, lines };
  }
  const sh = shoulderPlane(b, t)!;
  const u = t.end === 'max' ? 1 : -1;
  const di = 3 - vi;
  const span = (i: number) => (i === 1 ? s.width : s.thickness);
  const m = (span(di)[0] + span(di)[1]) / 2;
  // The point at (vertical = vv, depth = dd) on a plane, board-local; `shift` moves it along the length.
  const on = (pl: { n: readonly number[]; d: number }, vv: number, dd: number, shift = 0): number[] => {
    const p = [0, 0, 0];
    p[vi] = vv; p[di] = dd;
    p[0] = -(pl.n[1]! * p[1]! + pl.n[2]! * p[2]! + pl.d) / pl.n[0]! + shift;
    return p;
  };
  lines.push([at(on(sh, 0, m)), at(on(sh, b[v.vertical], m))]);
  // A haunch is flush with the tenon's faces, so on a thickness view the haunch-side cheek starts at the haunch's end (final
  // review 1: drawn from the shoulder it was an edge the part does not have).
  const haunchHere = v.face === 'thickness' && strip !== null;
  for (const a of span(vi)) {
    const from = haunchHere && a === strip!.inner ? u * t.haunchLength! : 0;
    // A sliding dovetail's tail leans in toward its shoulder on the view that shows its thickness (sliding dovetails spec S6).
    const lean = t.flare !== undefined && vi === 2 ? (a === span(vi)[0] ? 1 : -1) * t.flare * t.length : 0;
    lines.push([at(on(sh, a + lean, m, from)), at(on(sh, a, m, u * t.length))]);
  }
  if (haunchHere) {
    const k = u * t.haunchLength!;
    lines.push([at(on(sh, strip.outer, m)), at(on(sh, strip.outer, m, k))]);
    lines.push([at(on(sh, strip.outer, m, k)), at(on(sh, strip.inner, m, k))]);
  }
  const bottom = gaps.length > 0 ? kerfBottomPlane(b, t) : null;
  if (bottom) {
    for (const [lo, hiY] of gaps) {
      if (v.face === 'thickness') {
        for (const y of [lo, hiY]) lines.push([at(on(bottom, y, m)), at(on(sh, y, m, u * t.length))]);
        lines.push([at(on(bottom, lo, m)), at(on(bottom, hiY, m))]);
      } else {
        // Clipped to the section at the kerf's centre (final review 2: a round end is shorter there than the full span).
        const c = (lo + hiY) / 2;
        const [z0, z1] = ringChord(tenonSectionRing(b, t), c) ?? s.thickness;
        hidden.push([at(on(bottom, z0, c)), at(on(bottom, z1, c))]);
      }
    }
  }
  return hidden.length > 0 ? { end: t.end, lines, hidden } : { end: t.end, lines };
}

/** The part of a segment p(t), t ∈ [−1, 1], where an affine g ≥ 0, from g's values at the two ends: [−1, 1] when both are wood
 *  (exactly, so an uncut wall keeps its ends), null when none is (fu 1099 (i) residue). */
function clipSpan(g0: number, g1: number): [number, number] | null {
  const e = WOOD_EPS;   // `floorSpan`'s tolerance, so a wall and the bottom line agree where a miter grazes them
  if (g0 >= -e && g1 >= -e) return [-1, 1];
  if (g0 < -e && g1 < -e) return null;
  const tz = -1 + (2 * g0) / (g0 - g1);   // where g = 0
  const span: [number, number] = g0 >= -e ? [-1, Math.min(1, tz)] : [Math.max(-1, tz), 1];
  return span[1] - span[0] > 1e-12 ? span : null;   // nothing of it is wood (final review: never a reversed dot)
}

/** The kerf clip's one tolerance (inches; fu 1099 (i) residue): a point this close to the end's plane, or the floor's edge, is wood. */
const WOOD_EPS = 1e-9;

/**
 * A kerf floor's extent along a side view's vertical `l` that is wood (fu 1099 (i) residue: the bottom line past a steep miter):
 * the floor is the slab |n·q| ≤ w inside the disc of radius R, cut by the half-plane `wood(q) ≥ 0`. Convex, so its extremes in
 * l·q are among the slab-and-circle corners, ±R·l (where in the slab), and where the plane's line meets a wall or the circle.
 * `[−m, m]` exactly when both full extremes are wood; null when no floor is.
 */
function floorSpan(n: readonly [number, number], w: number, R: number, l: readonly [number, number],
  wood: (q: readonly [number, number]) => number, m: number): [number, number] | null {
  const e = 1e-12;
  const k: [number, number] = [-n[1], n[0]];
  const dot = (a: readonly [number, number], q: readonly [number, number]) => a[0] * q[0] + a[1] * q[1];
  const h = Math.sqrt(Math.max(0, R * R - w * w));
  const inFloor = (q: readonly [number, number]) => Math.abs(dot(n, q)) <= w + WOOD_EPS && dot(q, q) <= R * R + WOOD_EPS;
  const cands: [number, number][] = [];
  for (const sg of [-1, 1]) for (const tg of [-1, 1]) cands.push([sg * w * n[0] + tg * h * k[0], sg * w * n[1] + tg * h * k[1]]);
  for (const sg of [-1, 1]) cands.push([sg * R * l[0], sg * R * l[1]]);
  // The plane's line A·q + E = 0 (A from two evaluations: wood is affine): against each wall n·q = ±w and the circle |q| = R.
  const E = wood([0, 0]);
  const A: [number, number] = [wood([1, 0]) - E, wood([0, 1]) - E];
  const aa = dot(A, A);
  if (aa > e) {
    const q0: [number, number] = [-E * A[0] / aa, -E * A[1] / aa];   // the line's point nearest the centre
    const d: [number, number] = [-A[1], A[0]];                          // its direction (|d| = |A|)
    for (const sg of [-1, 1]) {
      const dn = dot(n, d);
      if (Math.abs(dn) > e) { const s = (sg * w - dot(n, q0)) / dn; cands.push([q0[0] + s * d[0], q0[1] + s * d[1]]); }
    }
    const disc = R * R - dot(q0, q0);
    if (disc >= 0) for (const sg of [-1, 1]) {
      const s = (sg * Math.sqrt(disc)) / Math.sqrt(aa);
      cands.push([q0[0] + s * d[0], q0[1] + s * d[1]]);
    }
  }
  const vs = cands.filter((q) => inFloor(q) && wood(q) >= -WOOD_EPS).map((q) => dot(l, q));
  if (vs.length === 0) return null;
  const lo = Math.min(...vs), hi = Math.max(...vs);
  return [lo <= -m + WOOD_EPS ? -m : lo, hi >= m - WOOD_EPS ? m : hi];
}

/** Stations sampled along a TAPERED tenon's kerf edge in a side view (fu 1099 (i)): its reach is not linear in the length. */
const KERF_EDGE_POINTS = 16;

/**
 * A wedged tenon's kerf in one view (fu 1099 (i), diagram kerf spec §4), board inches; null on an unwedged tenon. The kerf's
 * normal is n = (cos θ, sin θ) in (width, thickness), θ = `kerfTheta` (inv 58), its in-plane direction k = (−sin θ, cos θ),
 * its half-width w; its bottom at `xb` (as `roundKerf`), the radius ρ(x) narrowing from the shoulder on a taper.
 */
function tenonKerf(b: Board, t: RoundTenon, face: Dimension, vertical: Dimension): [number, number][][] | null {
  if (t.wedges === undefined || t.wedgeDepth === undefined || t.wedgeKerf === undefined || t.wedgeSpread === undefined) return null;
  const th = kerfTheta(t);
  const n: [number, number] = [Math.cos(th), Math.sin(th)];
  const k: [number, number] = [-Math.sin(th), Math.cos(th)];
  const w = t.wedgeKerf / 2;
  const u = t.end === 'max' ? 1 : -1;
  const s = shoulderAt(b, t);
  const xb = s + u * (t.length - t.wedgeDepth);
  const slope = tenonSlope(t);
  const rho = (x: number) => t.diameter / 2 - slope * Math.abs(x - s);
  const half = (r: number) => Math.sqrt(Math.max(0, r * r - w * w));
  const cut = endCutOf(b, t.end);
  const plane = cut && cut !== 'other' ? keptHalfSpace(b, cut) : null;
  // The end's plane at the kerf bottom, over section offsets q about the centre: wood where A·q + E ≥ 0 (fu 1099 (i) residue: a
  // steep end cuts the floor; the plane only loses wood toward the end, so what is air at the bottom is air above it too).
  const inWood = plane ? (q: readonly [number, number]) => plane.n[1] * q[0] + plane.n[2] * q[1]
    + plane.n[0] * xb + plane.n[1] * (b.width / 2) + plane.n[2] * (b.thickness / 2) + plane.d : null;
  if (face === 'length') {
    // Down the axis: the two walls n·q = ±w, from −√(R² − w²) to +√(R² − w²) along k, R the radius at the bottom; on a mitered
    // end each kept only where it is wood at the bottom (dropped where none is).
    const cw = b.width / 2, ct = b.thickness / 2, h = half(rho(xb));
    if (!inWood) {   // no end plane: the walls exactly as before the clip (final review: same arithmetic, bit for bit)
      const at0 = (sg: number, tg: number): [number, number] => [cw + sg * w * n[0] + tg * h * k[0], ct + sg * w * n[1] + tg * h * k[1]];
      return [[at0(-1, -1), at0(-1, 1)], [at0(1, -1), at0(1, 1)]];
    }
    const pt = (sg: number, tg: number): [number, number] => [sg * w * n[0] + tg * h * k[0], sg * w * n[1] + tg * h * k[1]];
    const at = (sg: number, tg: number): [number, number] => { const q = pt(sg, tg); return [cw + q[0], ct + q[1]]; };
    const out: [number, number][][] = [];
    for (const sg of [-1, 1]) {
      const span = clipSpan(inWood(pt(sg, -1)), inWood(pt(sg, 1)));
      if (span) out.push([at(sg, span[0]), at(sg, span[1])]);
    }
    return out;
  }
  // A side view: l the view's vertical as a unit vector in (width, thickness); the slab |n·q| ≤ w inside the disc of radius ρ
  // reaches m(ρ) along l.
  const l: [number, number] = vertical === 'width' ? [1, 0] : [0, 1];
  const snl = n[0] * l[0] + n[1] * l[1], skl = k[0] * l[0] + k[1] * l[1];
  const nl = Math.abs(snl), kl = Math.abs(skl);
  const m = (r: number) => (r * nl <= w ? r : w * nl + half(r) * kl);
  // The section point (about the centre) that reaches m(ρ) on the `sg` side: ρ·l when the whole radius lies in the slab, else
  // where a wall meets the circle. Its depth coordinate is not 0 then, and a mitered end's stop depends on it.
  const reach = (r: number, sg: number): [number, number] => {
    if (r * nl <= w) return [sg * r * l[0], sg * r * l[1]];
    // Seen edge-on (k ⊥ l) a wall is a segment along the view's depth, every point at the same reach: the edge runs until its
    // LAST point leaves the wood, the end toward which the end's plane keeps more wood (final review 1; sign(k·l) is noise there).
    const zs = kl < 1e-9 ? (plane ? Math.sign(plane.n[1] * k[0] + plane.n[2] * k[1]) : 0) : sg * Math.sign(skl);
    const a = w * Math.sign(snl), z = half(r) * zs;
    return [sg * (a * n[0]) + z * k[0], sg * (a * n[1]) + z * k[1]];
  };
  const c = b[vertical] / 2;
  const end = t.end === 'max' ? b.length : 0;
  // Where an edge stops: the part's end, or on a mitered end where its reach point meets the end's plane (wood on n·p + d ≥ 0),
  // by bisection: affine in the length on a straight tenon, the slope's small term on a taper. Null when the plane already
  // passes the kerf bottom there.
  const stopOf = (sg: number): number | null => {
    if (!plane) return end;
    const f = (x: number) => {
      const q = reach(rho(x), sg);
      return plane.n[0] * x + plane.n[1] * (b.width / 2 + q[0]) + plane.n[2] * (b.thickness / 2 + q[1]) + plane.d;
    };
    if (f(xb) < 0) return null;
    if (f(end) >= 0) return end;
    let lo = xb, hi = end;
    for (let i = 0; i < 60; i += 1) {
      const mid = (lo + hi) / 2;
      if (f(mid) >= 0) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const count = slope === 0 ? 2 : KERF_EDGE_POINTS;
  const edge = (sg: number): [number, number][] | null => {
    const stop = stopOf(sg);
    if (stop === null) return null;
    return Array.from({ length: count }, (_, i) => xb + ((stop - xb) * i) / (count - 1)).map((x) => [x, c + sg * m(rho(x))]);
  };
  const mb = m(rho(xb));
  const floor = inWood ? floorSpan(n, w, rho(xb), l, inWood, mb) : [-mb, mb];
  const out: [number, number][][] = floor ? [[[xb, c + floor[0]], [xb, c + floor[1]]]] : [];
  for (const sg of [-1, 1]) {
    const e = edge(sg);
    if (e) out.push(e);
  }
  return out;
}

/** A side view's tip stations for a tenon on a mitered end (`DiagramTenon.tip`): each side's generator against the miter's
 *  plane, n·p + d = 0, solved for the length. Null on a square end. */
function tipStations(b: Board, t: RoundTenon, vertical: Dimension): [number, number] | null {
  const cut = endCutOf(b, t.end);
  if (!cut || cut === 'other') return null;   // 'other' never builds (a meets-feature fault); square: no tip
  const h = keptHalfSpace(b, cut);
  if (!h) return null;
  const vi = DIMENSION_ORDER.indexOf(vertical);
  const di = 3 - vi;                          // the view's depth axis (length is 0; width 1, thickness 2)
  const depth = DIMENSION_ORDER[di]!;
  // A side's generator at the section's centre in depth: v = c + sg·ρ(x), ρ(x) = r − k·u·(x − s) (k = 0 straight; fu 449), which is
  // linear in x, so n·p + d = 0 solves for x: x·(n_0 − sg·n_v·k·u) = −(d + n_d·D/2 + n_v·(c + sg·(r + k·u·s))).
  const c = b[vertical] / 2, r = t.diameter / 2;
  const k = tenonSlope(t), u = t.end === 'max' ? 1 : -1, s = shoulderAt(b, t);
  const at = (sg: number) => -(h.d + h.n[di]! * (b[depth] / 2) + h.n[vi]! * (c + sg * (r + k * u * s))) / (h.n[0] - sg * h.n[vi]! * k * u);
  return [at(-1), at(1)];
}

/** A sloped shoulder in a side view (`DiagramTenon.slope`, fu 478). A side's generator v = c + sg·(r − k·u·(x − s)) meets the
 *  shoulder x = s + m·(v − c), m the slope along the view's vertical, at x − s = m·sg·r / (1 + m·sg·k·u). */
function shoulderLine(b: Board, t: RoundTenon, view: { face: Dimension; from: CutFrom; vertical: Dimension }): { line: [number, number]; start: [number, number] } {
  const near = view.from === 'max' ? b[view.face] : 0;
  const at = (v: number) => (view.vertical === 'width' ? shoulderStationAt(b, t, v, near) : shoulderStationAt(b, t, near, v));
  const m = (view.vertical === 'width' ? t.slopeWidth : t.slopeThickness) ?? 0;
  const k = tenonSlope(t), u = t.end === 'max' ? 1 : -1, s = shoulderAt(b, t);
  const start = (sg: number) => s + (m * sg * t.diameter) / 2 / (1 + m * sg * k * u);
  return { line: [at(0), at(b[view.vertical])], start: [start(-1), start(1)] };
}

/** A curve's waste outline seen down its `through`, clipped to the face, board inches. */
export interface DiagramCurve { id: string; poly: [number, number][] }

/** An opening (a cut-out, a handhold, or a pocket on either form) dimensioned in a view of its through face (fu 1154 (e), opening
 *  dimensions spec D2): its box in (h, v) board inches from each dimension's min end, as `DiagramCut`'s, and each axis's three
 *  runs already formatted (inv 19): the min edge to the opening, the opening, the opening to the max edge. A pocket's depth stays
 *  in its bench line (D3: trailing the far-edge run, `2" 1/4" deep` read as one number). */
export interface DiagramOpening {
  id: string;
  h: Span;
  v: Span;
  hLabels: [string, string, string];
  vLabels: [string, string, string];
}

/** An opening's box (D1, D6): read ONLY through `cutoutFields` / `handholdFields` (inv 53), measured from each dimension's min
 *  end; null for any other curve, or one whose box does not lie strictly inside the face. */
function openingBox(board: Board, c: CurveCut, horizontal: Dimension, vertical: Dimension): { h: Span; v: Span } | null {
  const o = cutoutFields(c) ?? handholdFields(c);
  if (!o) return null;
  const across = uvDims(o.through).find((d) => d !== o.along)!;
  const centre = (d: Dimension, from: CutFrom, at: number) => (from === 'min' ? at : board[d] - at);
  const ca = centre(o.along, o.from, o.at), cc = centre(across, o.side, o.inset);
  const spans: Partial<Record<Dimension, Span>> = {
    [o.along]: [ca - o.length / 2, ca + o.length / 2],
    [across]: [cc - o.width / 2, cc + o.width / 2],
  };
  const h = spans[horizontal], v = spans[vertical];
  if (!h || !v) return null;
  const inside = (s: Span, size: number) => s[0] > 1e-9 && s[1] < size - 1e-9;
  return inside(h, board[horizontal]) && inside(v, board[vertical]) ? { h, v } : null;
}
/** A line across the part at a curve's sharp outline vertex on this face (`along` the axis it runs, `at` on the other).
 *  A stopped profile's line runs over [lo, hi] along `along` only (its full-profile stretch, P16); absent, end to end. */
export interface DiagramCurveLine { id: string; along: 'h' | 'v'; at: number; lo?: number; hi?: number }

/** Whether a curve reaches its `through` dimension's `from` end face: always, unless a stopped profile stops short of it
 *  (profile runs a2, P16). Only a view of an end the curve reaches shows its waste. */
function reachesEnd(c: CurveCut, from: CutFrom): boolean {
  const span = spanOf(c);
  return !span || !(from === 'min' ? span.stopLo : span.stopHi);
}
/** A stopped profile that reaches neither end face: it is drawn (and noted) in the view of its SIDE face instead. */
function sideOnly(c: CurveCut): CutFrom | null {
  return reachesEnd(c, 'min') || reachesEnd(c, 'max') ? null : c.uFrom;
}

export interface DiagramView {
  /** Holes seen down their axis in this view (circles). */
  holes: DiagramHole[];
  /** Holes seen across their axis in this view (dashed depth boxes). */
  holeSides: DiagramHoleSide[];
  /** One bench line per hole row drawn in this view (inv 19: built in holeText.ts). */
  holeNotes: { row: string; text: string }[];
  /** `${face}|${from}`. Stable across renders; the React key. */
  key: string;
  /** e.g. `Thickness face — min side` */
  heading: string;
  face: Dimension;
  from: CutFrom;
  /** The in-plane dimension drawn horizontal: the earlier in DIMENSION_ORDER. */
  horizontal: Dimension;
  /** The in-plane dimension drawn vertical: the later in DIMENSION_ORDER. */
  vertical: Dimension;
  /** Board inches. The outline is [0, h] x [0, v]. */
  h: number;
  v: number;
  hLabel: string;
  vLabel: string;
  /** In `h[0]`, `v[0]`, `id` order. Empty for a cut-free board. */
  cuts: DiagramCut[];
  /**
   * The vertical is drawn UPWARD (page v grows up from the bottom edge) rather
   * than down. Geometry (`v`, cells) stays in board inches; only the drawing
   * flips. One hand in the model since schema 12, so under "later dimension
   * runs down" exactly these three sides are mirror images; flipping them makes
   * every view a true view of its face from outside. Derived in the fu 215
   * probe and pinned by the true-view test in diagram.test.ts.
   */
  vUp: boolean;
  /** This face's depth field, from `buildDepthField`. */
  cells: FaceCell[];
  /** Angle cuts seen edge-on as a line: drawn in every view looking along their through dimension (the min side opened when neither exists); a compound miter also in its along dimension's views, each side its own face's wedge (square-set legs §4). Empty for most views. */
  angles: DiagramAngle[];
  /** One line per distinct crossing depth, already formatted. Empty when none. */
  crossings: string[];
  /** Curve waste outlines seen down a curve's `through`, clipped to the face, board inches. */
  curves: DiagramCurve[];
  /** Lines across the part at a curve's sharp outline vertices on this face (Q5). */
  curveLines: DiagramCurveLine[];
  /** Bench lines of the curves drawn here (inv 19, Q6): built in curveText.ts. */
  curveNotes: { key: string; text: string }[];
  /** The openings dimensioned here (fu 1154 (e), opening dimensions spec D1–D6). Present only on a view that dimensions one, so
   *  every other view is byte for byte as it was (D5). */
  openings?: DiagramOpening[];
  /** Mortise mouths seen down their entry face (apron tenons spec §5.2): each mouth's four corners in this view's (h, v),
   *  board inches. Present only on a view that draws one, so every other part's views are byte for byte as they were. */
  mortises?: { id: string; poly: [number, number][] }[];
  /** One bench line per box-joint finger set at this view's end (box joints §5.2), the cut list's own line; the notches
   *  carry no leaders. Present only on a view that has one, so every other part's views are byte for byte as they were. */
  fingerNotes?: { key: string; text: string }[];
  /** One bench line per miter slot (splined miters spec §9, inv 19: built in splineText.ts), on the view that draws its
   *  miter (the first view when none does). Present only on a view that has one, so every other part's views are byte for
   *  byte as they were. No slot polygon in v1. */
  slotNotes?: { key: string; text: string }[];
  /** One bench line per miter key kerf (keyed miters spec §5, inv 19: built in keyText.ts), on the view that draws its miter, as
   *  `slotNotes`; absent on a key-free part, so every other part's view is byte as it was. */
  keyNotes?: { key: string; text: string }[];
  /** Swept profiles' inner lines (profile runs b1, Q8): the path offset by the reach, in this face's (h, v), board inches.
   *  Present only on a view that draws one, so every other part's views are byte for byte as they were. */
  sweeps?: { id: string; pts: [number, number][]; closed: boolean }[];
  /** A banded part's heavy marks (edge banding 2, Q1), on every thickness view: each unfaulted band's side stretch along
   *  the FINISHED outline, in (h, v) = (length, width) board inches. Present only on a banded view. */
  bands?: { side: ProfileSide; points: [number, number][] }[];
  /** The band line, then the core note when the core differs (Q1): on the first thickness view only (inv 19: built in
   *  bandText.ts). Present only on a banded part's view. */
  bandNotes?: string[];
  /** A strip's mitred ends' waste (Q7), in the strip's own (h, v) = (cut length, band thickness). Present only on a mitred strip's view. */
  mitres?: { poly: [number, number][] }[];
  /** Round tenons drawn here (round tenons spec §8): on the tenon's own end view and every side view. Present only on a
   *  tenoned part's view, so every other part's views are byte for byte as they were (diagramIdentity). */
  tenons?: DiagramTenon[];
  /** Rect tenons drawn here (fu 1104, rect tenon diagram spec §4): on the tenon's own end view and every side view. Present
   *  only on a view with one, so a part without a built rect tenon keeps exactly its keys. */
  rectTenons?: DiagramRectTenon[];
}

const capitalise = (d: Dimension): string => d[0].toUpperCase() + d.slice(1);

/** A curve's waste outline at the drawing tolerance, clipped to the face rectangle [0, W] x [0, H] (Sutherland–Hodgman:
 *  a non-convex subject against a convex window), consecutive repeats dropped; null when nothing is left. */
function wasteOnFace(board: Board, c: CurveCut, W: number, H: number): [number, number][] | null {
  let poly: [number, number][] = curveOutline(board, c, DRAWING_CURVE_TOLERANCE, DRAWING_CURVE_SEGMENTS_MAX).pts.map(([x, y]) => [x, y]);
  const sides: ((p: [number, number]) => number)[] = [(p) => p[0], (p) => W - p[0], (p) => p[1], (p) => H - p[1]];
  for (const g of sides) {
    const next: [number, number][] = [];
    for (let i = 0; i < poly.length; i += 1) {
      const p = poly[i]!;
      const q = poly[(i + 1) % poly.length]!;
      if (g(p) >= 0) next.push(p);
      if ((g(p) >= 0) !== (g(q) >= 0)) {
        const t = g(p) / (g(p) - g(q));
        next.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      }
    }
    poly = next;
    if (poly.length === 0) return null;
  }
  const clean = poly.filter((p, i) => { const q = poly[(i + poly.length - 1) % poly.length]!; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9; });
  return clean.length >= 3 && Math.abs(twiceArea(clean)) > 1e-12 ? clean : null;
}

/**
 * An angle cut's removed side on one face's rectangle (n·x + d < 0), in the face's (horizontal, vertical) board inches:
 * Sutherland–Hodgman, one edge. `at` is the face's own coordinate along `face` (0 on the min side, the dimension on the
 * max side), read only for a compound cut, whose plane is not square to the face (square-set legs §4); a single-slope
 * cut's plane holds `face`'s direction, so both sides share one polygon and `at` is never read. Null when under 3 vertices remain.
 */
function wedgeOn(board: Board, h: { n: readonly number[]; d: number }, face: Dimension, at?: number): [number, number][] | null {
  const [horizontal, vertical] = DIMENSION_ORDER.filter((d) => d !== face);
  const hi = DIMENSION_ORDER.indexOf(horizontal!);
  const vi = DIMENSION_ORDER.indexOf(vertical!);
  const W = board[horizontal!];
  const H = board[vertical!];
  const off = at === undefined ? h.d : h.n[DIMENSION_ORDER.indexOf(face)]! * at + h.d;
  const rect: [number, number][] = [[0, 0], [W, 0], [W, H], [0, H]];
  const g = ([x, y]: [number, number]) => -(h.n[hi]! * x + h.n[vi]! * y + off);
  const poly: [number, number][] = [];
  for (let i = 0; i < rect.length; i += 1) {
    const p = rect[i]!;
    const q = rect[(i + 1) % rect.length]!;
    if (g(p) >= 0) poly.push(p);
    if ((g(p) >= 0) !== (g(q) >= 0)) {
      const t = g(p) / (g(p) - g(q));
      poly.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  // A vertex exactly on the line is kept AND is its own crossing point: drop consecutive repeats.
  const clean = poly.filter((p, i) => { const q = poly[(i + poly.length - 1) % poly.length]!; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9; });
  return clean.length < 3 ? null : clean;
}

/**
 * A compound miter's wedges (square-set legs §4): it slopes across BOTH cross dimensions, so it shows in the views of its
 * through face AND of its along face, each side drawing the plane's own boundary on that side's face (the two sides
 * differ). Per face, every existing view with a non-empty wedge takes it; when neither side exists, the min side is
 * opened, or the max side when only it shows the cut (a cut biting at one corner).
 */
function compoundWedges(board: Board, c: AngleCut, h: { n: readonly number[]; d: number }, label: string,
  views: Map<string, DiagramView>, ensure: (face: Dimension, from: CutFrom) => DiagramView): void {
  for (const face of [throughOf(c), c.along]) {
    const polys = { min: wedgeOn(board, h, face, 0), max: wedgeOn(board, h, face, board[face]) };
    const existing = (['min', 'max'] as const).filter((from) => views.has(`${face}|${from}`));
    const sides = existing.length > 0 ? existing : polys.min ? ['min' as const] : polys.max ? ['max' as const] : [];
    for (const from of sides) {
      const poly = polys[from];
      if (poly) ensure(face, from).angles.push({ id: c.id, poly, label });
    }
  }
}

/**
 * A board's setups, drawn.
 *
 * ONE VIEW PER PHYSICAL FACE — keyed on `(face, from)`, not `(face, across)`.
 * A face admits two `across` values with different position axes; keying on
 * `across` used to split a single physical face into two drawings whenever
 * both were used, each showing one cut and neither showing where they cross.
 * Keying on the face itself means both in-plane dimensions are always drawn —
 * the earlier in `DIMENSION_ORDER` horizontal, the later vertical — and every
 * cut is a band along whichever of the two is its `across` (fully across it
 * unless stopped),
 * positioned along whichever is its implied position axis (`axis: 'h' | 'v'`
 * on the cut records which). `from` DOES split a view now: near and far sides
 * of one face are physically different surfaces, so each gets its own
 * drawing — the reverse of the old `across` split.
 *
 * The geometry is entirely `cutRegion`'s. It is already the only place `from`
 * is consumed and it already returns the removed box keyed by dimension, so a
 * band is two of its three spans read out by name. No projection, no
 * `boardEdges`, no hidden-line computation.
 *
 * `cells` and `crossings` come from `buildDepthField`, one call per view —
 * this module does not recompute what counts as a crossing (see
 * `depthField.ts`'s own doc comment for that rule).
 */
export function buildDiagrams(board: Board, units: Units, bandTypes: readonly BandType[] = [], printed: FingerSet[] | null = null, proud = 0): DiagramView[] {
  const stored = board;
  board = geometryBoard(board);
  const u = units;
  const f = (n: number) => formatLengthBare(n, units);
  const views = new Map<string, DiagramView>();

  const ensure = (face: Dimension, from: CutFrom): DiagramView => {
    const key = `${face}|${from}`;
    let view = views.get(key);
    if (!view) {
      // Both in-plane dimensions; the earlier in DIMENSION_ORDER runs horizontal.
      const inPlane = DIMENSION_ORDER.filter((d) => d !== face);
      const [horizontal, vertical] = inPlane;
      view = {
        key,
        heading: `${capitalise(face)} face — ${from} side`,
        face,
        from,
        horizontal,
        vertical,
        h: board[horizontal],
        v: board[vertical],
        hLabel: f(board[horizontal]),
        vLabel: f(board[vertical]),
        vUp: (face === 'thickness' && from === 'min') || (face === 'width' && from === 'max') || (face === 'length' && from === 'min'),
        cuts: [],
        holes: [],
        holeSides: [],
        holeNotes: [],
        angles: [],
        cells: [],
        crossings: [],
        curves: [],
        curveLines: [],
        curveNotes: [],
      };
      views.set(key, view);
    }
    return view;
  };

  const solids = pocketCells(board);
  // Box joints (spec §5.2): a finger-set notch still opens its view and still draws (`view.cells` comes from the board), but
  // is never a `view.cuts` entry, so it has no leaders and no labels; the set is one note, the cut list's own line.
  const fingers = fingerSets(stored);
  const fingerCut = new Set(fingers.flatMap((s) => s.cutIds));
  // The note is the cut list's own line, so it reads the same printed sets (`printed`, null = today's).
  for (const set of printed ?? fingers) (ensure(set.dim, set.end).fingerNotes ??= []).push({ key: set.cutIds[0]!, text: fingerSetLine(set, u) });
  for (const cut of board.cuts) {
    // A cut a board edit has left removing nothing is not drawn: there is no
    // stock for it to remove, and the 3D view already shows none (fu 178).
    if (cutRemovesNothing(board, cut)) continue;
    // A cut naming one dimension twice has no position axis to draw against.
    // `validateCuts` drops it on load, but a Board built in code can still
    // reach here — the same totality reasoning `cutRegion`'s own doc comment
    // gives. Skip it; do not draw a view for it, and do not let it invent one.
    if (cut.face === cut.across) continue;

    const view = ensure(cut.face, cut.from);
    if (fingerCut.has(cut.id)) continue;
    const region = clippedRegion(board, cut);
    const s = cutShape(board, cut, solids);
    view.cuts.push({
      id: cut.id,
      h: region[view.horizontal],
      v: region[view.vertical],
      // Every label from the same CutShape the setup line formats (cut-lines
      // spec §2.4), so the drawing and the prose cannot disagree.
      axis: s.pos === view.horizontal ? 'h' : 'v',
      depthLabel: `${f(cut.depth)} deep`,
      offsetLabel: f(s.at[0]),
      widthLabel: f(s.at[1] - s.at[0]),
      kind: s.word,
      // Assembled here, never in the panel: the measured string and the drawn
      // string must be the same string (invariant 19).
      ...(s.stopMin !== null ? { stopMinLabel: f(s.stopMin) } : {}),
      ...(s.stopMax !== null ? { stopMaxLabel: f(s.stopMax) } : {}),
      ...(s.stopMin !== null || s.stopMax !== null
        ? { lengthLabel: f(s.along[1] - s.along[0]) }
        : {}),
    });
  }

  // Round tenons (round tenons spec §8): only a tenon that builds. Each opens its own END view here, before the angle cuts
  // (so an end's own wedge and a hole's circle are drawn in it), and a side view is opened after every other feature's
  // (below), only when none exists.
  const tenons = builtTenons(stored);
  for (const t of tenons) ensure('length', t.end);
  // Rect tenons (fu 1104, spec §4): the round tenons' rule, each opening its own END view here.
  const rects = builtRectTenons(stored);
  for (const t of rects) ensure('length', t.end);

  // Angle cuts: each wedge is drawn in EVERY view whose face is the cut's through dimension (spec §4.3,
  // "each face view where a slope shows"), and only the min-side view is opened when neither side exists.
  // Decided after the pocket cuts' views, so a dado's far-side view takes the wedge without a second view.
  for (const c of angleCutsThatRemoveStock(board)) {
    const h = keptHalfSpace(board, c);
    if (!h) continue;
    if (c.across) { compoundWedges(board, c, h, angleLine(board, c, u), views, ensure); continue; }
    const face = throughOf(c);
    // Both sides of one face share (horizontal, vertical) and the outline: the polygon, in board inches,
    // is the same in either view (vUp, the far side's flip, is the panel's job).
    const clean = wedgeOn(board, h, face);
    if (!clean) continue;
    const existing = (['min', 'max'] as const).map((from) => views.get(`${face}|${from}`)).filter((v): v is DiagramView => v !== undefined);
    const targets = existing.length > 0 ? existing : [ensure(face, 'min')];
    const label = angleLine(board, c, u);
    for (const view of targets) view.angles.push({ id: c.id, poly: clean.map(([x, y]) => [x, y] as [number, number]), label });
  }

  // Holes (holes spec §4.3, amended). Down the axis: a circle in the ENTRY face's view (opened, like a cut's), and on the
  // exit side of a through hole only when that view already exists. Across the axis: the depth box, only in views that
  // exist for another reason (a hole opens no view of its own across its axis). The note is the row's bench line (inv 19).
  // Three passes so the result never depends on row order: (1) every row opens its entry view; (2) circles, then sides,
  // over the views that now exist; (3) notes, per view, in STORED row order.
  const used = new Map<DiagramView, Set<string>>();
  const mark = (view: DiagramView, r: DrawnRow) => {
    if (!used.has(view)) used.set(view, new Set());
    used.get(view)!.add(r.id);
  };
  for (const r of board.holes) ensure(r.face, r.from);
  // Mortises (apron tenons spec §5.2): each opens its entry face's view, as a hole row does, and draws its mouth there.
  const mortises = stored.mortises && stored.mortises.length > 0 ? partGeometry(stored).mortises : [];
  for (const m of mortisesOf(stored)) {
    const shape = mortises.find((x) => x.id === m.id);
    if (!shape) continue;
    const view = ensure(m.face, m.from);
    const hi = DIMENSION_ORDER.indexOf(view.horizontal);
    const vi = DIMENSION_ORDER.indexOf(view.vertical);
    (view.mortises ??= []).push({ id: m.id, poly: drawnMouth(shape).map((p) => [p[hi]!, p[vi]!] as [number, number]) });   // a stepped one's whole opening
  }
  // Drawbore pins (fu 1105, diagram pins spec §4): each DRAWN pin bore (`pinHoles`, the ONE gather: clean pins on built tenons,
  // never a `board.holes` row) is drawn as a hole row's bore, keyed by its `pin:<feature id>` row, and opens its ENTRY face's view
  // (the face its bit enters: a tenon's min cheek, a mortise's `pinFrom`), as a row opens its entry view. No note: pass (3)
  // reads `board.holes` only (the pin's bench line names it).
  // A part with no pinned tenon or mortise never calls `pinHoles`.
  // Round pins (fu 1099 (d)): a pinned round tenon or socket row too.
  const pins = stored.rectTenons?.some((t) => t.pinDiameter !== undefined) || mortisesOf(stored).some((m) => m.pinDiameter !== undefined)
    || stored.tenons?.some((t) => t.pinDiameter !== undefined) || stored.holes.some((r) => r.pinDiameter !== undefined)
    ? pinHoles(stored) : [];
  const pinRows: DrawnRow[] = [];
  for (const h of pins) {
    if (pinRows.some((r) => r.id === h.row)) continue;
    pinRows.push({ id: h.row, face: h.axis, from: h.dir > 0 ? 'min' : 'max', pin: true });
  }
  for (const r of pinRows) ensure(r.face, r.from);
  // Curves (curves spec §5.2, ruling Q5): a curve opens its through face's min side when neither side exists — after
  // every hole has opened its entry view, so a hole's view takes the curve instead of a second view appearing.
  // A stopped profile (P16) counts only the end views it runs out through — the min one opened when neither exists — and,
  // reaching neither, opens its side face's view instead.
  // Swept profiles (profile runs b1, Q8): each opens its face's thickness view — after the holes', before the curves' rule
  // (so a curve whose through face is the thickness takes that view rather than opening the min side). A FAULTED one opens
  // it too and is noted there (Task 8: as a faulted curve lists its line in the view it opened); only a built one draws.
  const swept = board.profiles.length > 0 ? builtSwept(board) : [];
  for (const p of board.profiles) ensure('thickness', p.face);
  // A round tenon's waste rides in the geometry view as view curves (round tenons spec §7): never drawn, lined or noted as a
  // curve here (it is not one to the user); the tenon draws itself below. Every curve loop reads THIS list.
  // fu 365 (recesses spec R13): a recess through its view, so it opens and is drawn in its OWN face's view only (its span stops
  // at the other face: `reachesEnd`), never as a through opening seen from the far face.
  const curves = board.curves.map((c) => recessView(board, c)).filter((c) => !jointSpan(c));
  for (const c of curves) {
    const side = sideOnly(c);
    if (side) { ensure(uvDims(c.through)[0], side); continue; }
    const ends = (['min', 'max'] as const).filter((from) => reachesEnd(c, from));
    if (!ends.some((from) => views.has(`${c.through}|${from}`))) ensure(c.through, ends[0]!);
  }
  // A tenoned part with no side view opens the thickness view (the band precedent), so it always shows its shoulder —
  // after every feature has opened its views and before the holes and curves are drawn into them.
  // A sloped shoulder (fu 478) shows only in the view across its slope: each axis it slopes on opens that view when neither side is there.
  for (const [k, face] of [['slopeWidth', 'thickness'], ['slopeThickness', 'width']] as const) {
    if (tenons.some((t) => t[k] !== undefined) && ![...views.values()].some((v) => v.face === face)) ensure(face, 'min');
  }
  if ((tenons.length > 0 || rects.length > 0) && ![...views.values()].some((v) => v.face !== 'length')) ensure('thickness', 'min');
  // A sliding dovetail's shape shows only on the edge: its view too.
  if (rects.some(isTail) && !views.has('width|min') && !views.has('width|max')) ensure('width', 'min');
  // A banded part's marks ride on every thickness view, so one is opened when there is none (edge banding 2, Q1) — here, with
  // the tenon's, so the holes and curves below are drawn into it like any other view (code review R9: opened after them, it
  // carried the band marks but not a hole's depth box or note). Nothing between here and the band marks opens a view, so the
  // view order is as before.
  const banded = bandTypes.length > 0 && stored.bands.length > 0 && bandLine(stored, bandTypes, units) !== null;
  if (banded && ![...views.values()].some((v) => v.face === 'thickness')) ensure('thickness', 'min');
  // Every hole of the part once, with a cam-paired hole's stored point dropped (pointed bottoms spec §6: judged and drawn flat).
  const instances = honouredHoles(board);
  const instancesOf = (r: DrawnRow) => (r.pin ? pins : instances).filter((h) => h.row === r.id);
  const drawnRows: DrawnRow[] = [...board.holes, ...pinRows];
  // Pin crossings (fu 1122 D6, E3): only a pin `partGeometry` crossed (`withCrossings`, inv 50), and the socket it crosses, by
  // `row:index`. A part with no pin never reads the geometry for it (diagramIdentity).
  const crossedPins = new Map<string, Hole>();
  const socketPins = new Map<string, { sock: Hole; pins: Hole[] }>();
  if (pinRows.length > 0) for (const g of partGeometry(stored).holes) {
    if (!g.crossing) continue;
    crossedPins.set(`${g.row}:${g.index}`, g);
    const c = g.crossing.cavity;
    if (!('socket' in c)) continue;
    const key = `${c.socket.row}:${c.socket.index}`;
    const e = socketPins.get(key) ?? { sock: c.socket, pins: [] };
    e.pins.push(g); socketPins.set(key, e);
  }
  /** A band's breaks (DiagramHoleSide.breaks) in a view: `a` the hole's face (axial) index, `d` the view's lateral index, `mouths`
   *  the drawn walls' mouth corners in (axial, lateral), wall 0 first. A crossed pin's wall k is its generator ±r along `d`
   *  (the box's walls); a crossed socket's are its two silhouettes seen along the view's normal (`coneSilhouettes`, a cylinder's
   *  at k = 0), each the wall whose drawn mouth is nearer. */
  const breaksOf = (key: string, a: number, d: number, mouths: readonly (readonly [number, number])[]): DiagramHoleSide['breaks'] => {
    const out: NonNullable<DiagramHoleSide['breaks']> = [];
    const push = (wall: 0 | 1, p: readonly number[], e: readonly number[], s: [number, number] | null) => {
      if (!s) return;
      const at = (f: number) => p[a]! + f * (e[a]! - p[a]!);
      out.push({ wall, from: Math.min(at(s[0]), at(s[1])), to: Math.max(at(s[0]), at(s[1])) });
    };
    const pin = crossedPins.get(key);
    if (pin) {
      const L = pin.through ? pin.reach : pin.depth;
      const bl = Math.hypot(pin.bit[0], pin.bit[1], pin.bit[2]);
      for (const wall of [0, 1] as const) {
        const p: [number, number, number] = [pin.centre[0], pin.centre[1], pin.centre[2]];
        p[d] += (wall === 0 ? -1 : 1) * pin.radius;
        const e = p.map((x, i) => x + (L * pin.bit[i]!) / bl);
        push(wall, p, e, cavitySpan(pin, p, e));
      }
    }
    const crossed = socketPins.get(key);
    if (crossed) {
      const toward: [number, number, number] = [0, 0, 0]; toward[3 - a - d] = 1;
      for (const [M, F] of coneSilhouettes(crossed.sock, toward)) {
        const dist = (m: readonly [number, number]) => Math.hypot(m[0] - M[a]!, m[1] - M[d]!);
        const wall = dist(mouths[0]!) <= dist(mouths[1]!) ? 0 : 1;
        for (const p of crossed.pins) push(wall, M, F, boreSpan(p, M, F));
      }
    }
    return out.length > 0 ? out : undefined;
  };
  for (const r of drawnRows) for (const h of instancesOf(r)) {
    const entry = views.get(`${r.face}|${r.from}`);
    const exit = h.through ? views.get(`${r.face}|${r.from === 'min' ? 'max' : 'min'}`) : undefined;
    for (const view of [entry, exit]) {
      if (!view) continue;
      const hi = DIMENSION_ORDER.indexOf(view.horizontal);
      const vi = DIMENSION_ORDER.indexOf(view.vertical);
      // A tilted bore ENTERING through its end miter (dowelled miters spec §5): its mouth is on the cut plane, not at the
      // stored mouth (in the waste, often off the end face): the slid ring seen down the face axis.
      const cut = view === entry && (tiltedHole(h) || h.taper !== undefined) && board.angleCuts.length > 0 ? cutEntry(board, h) : null;
      // A REAMED bore's mouth or exit that is not a circle (fu 1099 (f)): the exact ellipse through its true ring, the one the
      // mesh cuts (the face ring, `holeRims`' far ring, or the mouth ring slid along its generators onto the cut), centred off
      // the axis crossing (the mark stays there). A square one on a face is a circle and keeps the branch below.
      const reamed = h.taper !== undefined && (cut || tiltedHole(h))
        ? (cut ? holeRing(h, 0).map((p) => slideToCut(cut, h, p)) : holeRing(h, view === exit ? h.reach : 0)) : null;
      if (reamed) {
        const c = cut ? slideToCut(cut, h, h.centre) : h.centre;
        const k = cut || view !== exit ? 0 : h.reach;
        const at = { h: c[hi]! + k * h.bit[hi]!, v: c[vi]! + k * h.bit[vi]! };
        const e = ringEllipse(reamed.map((p) => [p[hi]!, p[vi]!] as const));
        view.holes.push({ row: r.id, index: h.index, ...at, r: view === exit ? farRadius(h) : h.radius, rx: e.rx, ry: e.ry, rot: e.rot, eh: e.h, ev: e.v });
      } else if (cut) {
        view.holes.push({ row: r.id, index: h.index, ...slidEllipse(h, cut, hi, vi) });
      } else if (tiltedHole(h)) {
        // The exit ellipse sits `reach` along the bit: T·tan θ along the tilt (angled holes spec §8).
        const k = view === exit ? h.reach : 0;
        // A reamed bore's exit (fu 449) at its far radius on the axis: schematic, the ellipse round the axis crossing.
        const rad = view === exit ? farRadius(h) : h.radius;
        view.holes.push({ row: r.id, index: h.index, h: h.centre[hi]! + k * h.bit[hi]!, v: h.centre[vi]! + k * h.bit[vi]!, r: rad, ...tiltedEllipse(h, hi, vi, rad) });
      } else if (headsMeet(h)) {
        // Heads that meet (fu 1091, heads-meet spec §3): there is no bore. `r` is the union's narrowest opening (seen through
        // from either face: the step's inner ring, or the one radius where they agree), `headR` this face's mouth ring when wider.
        const m = headsMeet(h)!;
        const narrow = m.near && m.far ? (m.step ? m.step.inner : m.far.radius) : m.near ? (m.near.tip ?? m.near.radius) : m.far!.radius;
        const mouthR = view === entry ? (m.near ? m.near.radius : m.far!.radius) : (m.far ? m.far.radius : (m.near!.tip ?? m.near!.radius));
        view.holes.push({ row: r.id, index: h.index, h: h.centre[hi]!, v: h.centre[vi]!, r: narrow, ...(mouthR - narrow > HOLE_EPS ? { headR: mouthR } : {}) });
      } else view.holes.push({ row: r.id, index: h.index, h: h.centre[hi]!, v: h.centre[vi]!, r: view === exit ? farRadius(h) : h.radius, ...(openNotch(board, h) ? { open: true as const } : {}), ...(h.head && view === entry ? { headR: h.head.radius } : h.exit && view === exit ? { headR: h.exit.radius } : {}) });
      mark(view, r);
    }
  }
  // A recognised cam pair (cam-and-bolt spec §6.2): the mates come from the cached part geometry, matched by row and index.
  // Only a part with two rows can hold a pair; every other part never touches partGeometry (diagramIdentity).
  const mates = new Map<string, NonNullable<Hole['mate']>>();
  const grooves = new Map<string, CamGroove>();   // a DIPPING pair's, by its bolt (fu 599, spec §5.4)
  if (board.holes.length > 1) {
    for (const g of partGeometry(board).holes) {
      if (!g.mate) continue;
      mates.set(`${g.row}:${g.index}`, g.mate);
      if (g.mate.role === 'cam') { const gr = camGroove(g); if (gr?.case === 'dipping') grooves.set(`${g.row}:${g.index}`, gr); }
    }
  }
  for (const r of drawnRows) for (const h of instancesOf(r)) {
    const mate = mates.get(`${r.id}:${h.index}`);
    for (const view of views.values()) {
      if (view.face === r.face) continue;
      const a = DIMENSION_ORDER.indexOf(r.face);
      const s0 = h.centre[a]!;
      const s1 = s0 + h.dir * h.depth;
      let axial: Span = [Math.min(s0, s1), Math.max(s0, s1)];
      const spanOf = (d: Dimension): Span => {
        if (d === r.face) return axial;
        const i = DIMENSION_ORDER.indexOf(d);
        return [h.centre[i]! - h.radius, h.centre[i]! + h.radius];
      };
      const axisIsH = view.horizontal === r.face;
      let gap: DiagramHoleSide['gap'];
      let paired = false;
      let groove: DiagramHoleSide | undefined;   // a dipping bolt's second band: the part that runs past the cam's floor
      if (mate && !h.head && !tiltedHole(h)) {
        const lateral = axisIsH ? view.vertical : view.horizontal;
        const ai = DIMENSION_ORDER.indexOf(mate.axis);
        if (mate.role === 'cam') {
          // The bolt's band ends on the cam's cylinder: R in the view across the cam's axis, √(R² − r²) in the cam's entry
          // view (the wall sits r off the cam's centre line). It has no bottom.
          const ci = 3 - DIMENSION_ORDER.indexOf(r.face) - ai;
          const R = mate.radius;
          const w = lateral === mate.axis ? R : DIMENSION_ORDER[ci] === lateral ? Math.sqrt(Math.max(0, R * R - h.radius * h.radius)) : undefined;
          if (w !== undefined) {
            const e = mate.centre[DIMENSION_ORDER.indexOf(r.face)]! - h.dir * w;
            axial = [Math.min(s0, e), Math.max(s0, e)];
            paired = true;
            const gr = grooves.get(`${r.id}:${h.index}`);
            if (gr) {
              // Dipping (fu 599, spec §5.4): past the circle the bolt runs on to its bottom where it dips below the floor, drawn
              // as a second band with its bottom line; the first band is as before. Every number is `camGroove`'s.
              const far = s0 + h.dir * h.depth;
              const bottom: NonNullable<DiagramHoleSide['bottomAt']> = axisIsH ? (h.dir > 0 ? 'hmax' : 'hmin') : (h.dir > 0 ? 'vmax' : 'vmin');
              let lat: Span | undefined;
              let from = e;
              if (lateral === mate.axis) {
                // Across the cam's axis: the bolt's lateral part beyond the floor, from where the first band ends.
                const floor = mate.centre[ai]! + mate.dir * mate.depth;
                const lo = h.centre[ai]! - h.radius; const hi = h.centre[ai]! + h.radius;
                lat = mate.dir > 0 ? [floor, hi] : [lo, floor];
              } else {
                // Down the cam's axis: the slot c₁..c₂ in the floor, from the circle at the crossing further along the bolt.
                const [p1, p2] = gr.P;
                lat = [Math.min(p1[ci]!, p2[ci]!), Math.max(p1[ci]!, p2[ci]!)];
                // The band starts at the farther P for the whole c₁..c₂ width: a schematic stand-in for the arc-shaped notch edge (within about 0.0004" on the Häfele dip).
                from = h.dir > 0 ? Math.max(p1[a]!, p2[a]!) : Math.min(p1[a]!, p2[a]!);
              }
              const run: Span = [Math.min(from, far), Math.max(from, far)];
              groove = { row: r.id, index: h.index, h: axisIsH ? run : lat, v: axisIsH ? lat : run, axis: axisIsH ? 'h' : 'v', bottomAt: bottom };
            }
          }
        } else if (lateral === mate.axis) {
          // The cam's wall on the bolt's side is open across the bolt's window along the cam's axis.
          const lo = Math.max(axial[0], mate.centre[a]! - mate.radius);
          const hi = Math.min(axial[1], mate.centre[a]! + mate.radius);
          const towardMin = mate.dir > 0;   // the bolt lies on the side it comes from, opposite its direction
          if (lo < hi) gap = { wall: axisIsH ? (towardMin ? 'vmin' : 'vmax') : (towardMin ? 'hmin' : 'hmax'), from: lo, to: hi };
        }
      }
      const bottomAt = h.through || paired ? null : axisIsH ? (h.dir > 0 ? 'hmax' : 'hmin') : (h.dir > 0 ? 'vmax' : 'vmin');
      // A reamed bore (fu 449, tapered sockets spec §4), square or tilted: the band is the cone's two silhouettes seen along the
      // view's normal (`coneSilhouettes`, Plans' own), `[mouth₊, far₊, far₋, mouth₋]` in (axial, lateral). One entering through
      // its end cut (fu 1099 (e)): each mouth slid along its generator onto the cut plane (`slideToCut`), as Plans draws it.
      const coneEntry = h.taper !== undefined && board.angleCuts.length > 0 ? cutEntry(board, h) : null;
      const cone = h.taper !== undefined && !mate ? (() => {
        const d = DIMENSION_ORDER.indexOf(axisIsH ? view.vertical : view.horizontal);
        const toward: [number, number, number] = [0, 0, 0]; toward[3 - a - d] = 1;
        const g = coneSilhouettes(h, toward);
        if (g.length !== 2) return null;
        const at = (p: readonly number[]) => (axisIsH ? [p[a]!, p[d]!] : [p[d]!, p[a]!]) as [number, number];
        const mouth = (p: readonly number[]) => at(coneEntry ? slideToCut(coneEntry, h, p) : p);
        return [mouth(g[0]![0]), at(g[0]![1]), at(g[1]![1]), mouth(g[1]![0])] as NonNullable<DiagramHoleSide['quad']>;
      })() : null;
      if (cone) {
        const box = (i: 0 | 1): Span => [Math.min(...cone.map((p) => p[i])), Math.max(...cone.map((p) => p[i]))];
        const coneBreaks = breaksOf(`${r.id}:${h.index}`, a, DIMENSION_ORDER.indexOf(axisIsH ? view.vertical : view.horizontal), [0, 3].map((i) => (axisIsH ? cone[i]! : [cone[i]![1], cone[i]![0]]) as [number, number]));
        view.holeSides.push({ row: r.id, index: h.index, h: box(0), v: box(1), axis: axisIsH ? 'h' : 'v', bottomAt, quad: cone, ...(coneBreaks ? { breaks: coneBreaks } : {}) });
        mark(view, r);
        continue;
      }
      if (tiltedHole(h)) {
        const d = DIMENSION_ORDER.indexOf(axisIsH ? view.vertical : view.horizontal);
        const band = tiltedBand(h, a, d, board.angleCuts.length > 0 ? cutEntry(board, h) : null);
        const quad = band.map(([s, t]) => (axisIsH ? [s, t] : [t, s]) as [number, number]);
        const tiltBreaks = breaksOf(`${r.id}:${h.index}`, a, d, [band[0]!, band[3]!]);
        const tri = h.point !== undefined && !h.through ? tiltedPointTri(h, a, d).map(([s, t]) => (axisIsH ? [s, t] : [t, s]) as [number, number]) : null;
        const pts = tri ? [...quad, ...tri] : quad;
        const box = (i: 0 | 1): Span => [Math.min(...pts.map((p) => p[i])), Math.max(...pts.map((p) => p[i]))];
        view.holeSides.push({ row: r.id, index: h.index, h: box(0), v: box(1), axis: axisIsH ? 'h' : 'v', bottomAt, quad: quad as NonNullable<DiagramHoleSide['quad']>, ...(tri ? { pointTri: tri as NonNullable<DiagramHoleSide['pointTri']> } : {}), ...(tiltBreaks ? { breaks: tiltBreaks } : {}) });
        mark(view, r);
        continue;
      }
      // A bore entering through an end cut's face (aprons spec §3.4) is seen across its axis as a slanted band, as a tilted
      // bore's: each wall runs from where ITS generator meets the cut plane (the stock end's run is air) to the bottom.
      const entry = board.angleCuts.length > 0 ? cutEntry(board, h) : null;
      if (entry && !gap && !paired) {
        const d = DIMENSION_ORDER.indexOf(axisIsH ? view.vertical : view.horizontal);
        const wall = (k: 1 | -1): [[number, number], [number, number]] => {
          const p: [number, number, number] = [h.centre[0], h.centre[1], h.centre[2]];
          p[d] += k * h.radius;
          const m = slideToCut(entry, h, p);
          return [[m[a]!, p[d]!], [s0 + h.dir * h.depth, p[d]!]];
        };
        const [mp, fp] = wall(1);
        const [mm, fm] = wall(-1);
        const quad = [mp, fp, fm, mm].map(([s, t]) => (axisIsH ? [s, t] : [t, s]) as [number, number]);
        const box = (i: 0 | 1): Span => [Math.min(...quad.map((q) => q[i])), Math.max(...quad.map((q) => q[i]))];
        // A crossed socket entering through its end cut (fu 1122 D6, the final review): its walls broken over the pin, wall 0
        // here the +r side (`mp`), matched by the nearer mouth as on every band.
        const cutBreaks = breaksOf(`${r.id}:${h.index}`, a, d, [mp, mm]);
        view.holeSides.push({ row: r.id, index: h.index, h: box(0), v: box(1), axis: axisIsH ? 'h' : 'v', bottomAt, quad: quad as NonNullable<DiagramHoleSide['quad']>, ...(cutBreaks ? { breaks: cutBreaks } : {}) });
        mark(view, r);
        continue;
      }
      let head: DiagramHoleSide['head'];
      // Heads that meet (fu 1091): each box ends at the junction, never in the other head's air.
      const meetH = headsMeet(h);
      let meet: DiagramHoleSide['meet'];
      if (meetH) {
        const nearEnd = meetH.near?.tip;
        const endSpan = (d: Dimension): Span => {
          if (d === r.face) { const e = s0 + h.dir * meetH.at; return [e, e]; }
          const i = DIMENSION_ORDER.indexOf(d);
          return [h.centre[i]! - nearEnd!, h.centre[i]! + nearEnd!];
        };
        meet = { step: meetH.step !== null, ...(nearEnd !== undefined ? { end: { h: endSpan(view.horizontal), v: endSpan(view.vertical) } } : {}) };
      }
      if (h.head) {
        // The head's box: the mouth over min(reach, depth) axially (a faulted head can outrun a through bore), ±R across.
        const e = s0 + h.dir * (meetH ? meetH.at : Math.min(h.head.reach, h.depth));
        const headAxial: Span = [Math.min(s0, e), Math.max(s0, e)];
        const headSpan = (d: Dimension): Span => {
          if (d === r.face) return headAxial;
          const i = DIMENSION_ORDER.indexOf(d);
          return [h.centre[i]! - h.head!.radius, h.centre[i]! + h.head!.radius];
        };
        const mouth = axisIsH ? (h.dir > 0 ? 'hmin' : 'hmax') : (h.dir > 0 ? 'vmin' : 'vmax');
        head = { h: headSpan(view.horizontal), v: headSpan(view.vertical), cone: h.head.kind === 'countersink', mouth };
      }
      let exitBox: DiagramHoleSide['exit'];
      if (h.exit) {
        // Fu 572: the far face over min(reach, depth) back toward the mouth, ±R₂; heads that meet (fu 1091) end at the junction.
        const e = s1 - h.dir * (meetH ? h.depth - meetH.at : Math.min(h.exit.reach, h.depth));
        const exitAxial: Span = [Math.min(s1, e), Math.max(s1, e)];
        const exitSpan = (d: Dimension): Span => {
          if (d === r.face) return exitAxial;
          const i = DIMENSION_ORDER.indexOf(d);
          return [h.centre[i]! - h.exit!.radius, h.centre[i]! + h.exit!.radius];
        };
        const mouth = axisIsH ? (h.dir > 0 ? 'hmax' : 'hmin') : (h.dir > 0 ? 'vmax' : 'vmin');
        exitBox = { h: exitSpan(view.horizontal), v: exitSpan(view.vertical), mouth };
      }
      let point: DiagramHoleSide['point'];
      if (h.point !== undefined) {
        const tip = s0 + h.dir * (h.depth + h.point);
        // A brad point's spur is narrower than the bore (brad-point spec §7): ±pointRadius across.
        const across = (d: Dimension): Span => { const i = DIMENSION_ORDER.indexOf(d); return [h.centre[i]! - h.pointRadius!, h.centre[i]! + h.pointRadius!]; };
        const coneSpan = (d: Dimension): Span => (d === r.face ? [Math.min(s1, tip), Math.max(s1, tip)] : h.pointRadius !== undefined ? across(d) : spanOf(d));
        point = { h: coneSpan(view.horizontal), v: coneSpan(view.vertical) };
      }
      // Open holes spec §5 (fu 331): seen from the side it opens through, a notch's opening is the CHORD wide, not the bore.
      const notch = openNotch(board, h);
      const seen = notch !== null && view.face === notch.dim && view.from === notch.side;
      const ni = notch ? DIMENSION_ORDER.indexOf(notch.dim) : -1;
      const half = notch ? Math.sqrt(Math.max(0, h.radius ** 2 - ((notch.side === 'min' ? 0 : board[notch.dim]) - h.centre[ni]!) ** 2)) : 0;
      const sideSpan = (d: Dimension): Span => {
        if (!seen || d === r.face) return spanOf(d);
        const i = DIMENSION_ORDER.indexOf(d);
        return [h.centre[i]! - half, h.centre[i]! + half];
      };
      // A pin's or crossed socket's breaks (fu 1122 D6): its box's walls at ∓ its radius along the view's lateral dimension.
      const lat = DIMENSION_ORDER.indexOf(axisIsH ? view.vertical : view.horizontal);
      const breaks = mate ? undefined : breaksOf(`${r.id}:${h.index}`, a, lat, [[s0, h.centre[lat]! - h.radius], [s0, h.centre[lat]! + h.radius]]);
      view.holeSides.push({ row: r.id, index: h.index, h: sideSpan(view.horizontal), v: sideSpan(view.vertical), axis: axisIsH ? 'h' : 'v', bottomAt, ...(seen ? { open: true as const } : {}), ...(head ? { head } : {}), ...(exitBox ? { exit: exitBox } : {}), ...(meet ? { meet } : {}), ...(gap ? { gap } : {}), ...(point ? { point } : {}), ...(breaks ? { breaks } : {}) });
      if (groove) view.holeSides.push(groove);
      mark(view, r);
    }
  }
  for (const [view, ids] of used) for (const r of board.holes) if (ids.has(r.id)) view.holeNotes.push({ row: r.id, text: holeLine(board, r, u) });

  // Curves drawn (spec §5.2; Q5, Q6): the waste in every view of the through face; a line at each SHARP vertex on the
  // viewed face of another view, never along the outline's own edges; the bench lines of whatever this view draws.
  const curveEntries = curveLineEntries(board, u);
  for (const view of views.values()) {
    const drawn = new Set<string>();
    for (const c of curves) {
      if (view.face === c.through) {
        if (!reachesEnd(c, view.from)) continue;   // a stopped end: the end face is whole (P16)
        const poly = wasteOnFace(board, c, view.h, view.v);
        if (poly) view.curves.push({ id: c.id, poly });
        // fu 1154 (e) (opening dimensions spec D1–D3): read from the STORED curve (`curves` holds its recess view).
        const own = board.curves.find((s) => s.id === c.id);
        const ob = poly && own ? openingBox(board, own, view.horizontal, view.vertical) : null;
        if (ob) {
          const runs = (s: Span, size: number): [string, string, string] => [f(s[0]), f(s[1] - s[0]), f(size - s[1])];
          (view.openings ??= []).push({ id: c.id, h: ob.h, v: ob.v, hLabels: runs(ob.h, view.h), vLabels: runs(ob.v, view.v) });
        }
        drawn.add(c.id); // a curve run wholly off its face still lists its (faulted) bench line
        continue;
      }
      const [cu, cv] = uvDims(c.through);
      const F = view.face;
      if (F === cu && view.from === sideOnly(c)) drawn.add(c.id);   // noted on its side face (P16)
      const span = spanOf(c);
      if (F !== cu && F !== cv) continue;
      const G = F === cu ? cv : cu;
      const { pts, smooth } = curveOutline(board, c);
      pts.forEach((q, i) => {
        if (smooth[i]) return;
        const qF = F === cu ? q[0] : q[1];
        const qG = G === cu ? q[0] : q[1];
        const onFace = view.from === 'min' ? Math.abs(qF) <= 1e-9 : Math.abs(qF - board[F]) <= 1e-9;
        if (!onFace || qG <= 1e-9 || qG >= board[G] - 1e-9) return;
        view.curveLines.push({ id: c.id, along: view.horizontal === c.through ? 'h' : 'v', at: qG, ...(span ? { lo: span.lo, hi: span.hi } : {}) });
        drawn.add(c.id);
      });
    }
    if (view.face === 'thickness') for (const p of board.profiles) {
      if (p.face !== view.from) continue;
      drawn.add(p.id);   // a faulted (unbuilt) one still lists its bench line here
      if (!swept.includes(p)) continue;
      const line = sweptInnerLine(board, p);
      if (!line) continue;
      // The thickness view's horizontal is length and its vertical width: plan (u, v) as they are.
      (view.sweeps ??= []).push({ id: p.id, pts: line.pts.map(([x, y]) => [x, y] as [number, number]), closed: line.closed });
    }
    for (const e of curveEntries) if (e.ids.some((id) => drawn.has(id))) view.curveNotes.push({ key: e.ids[0]!, text: e.text });
  }

  // A banded part's marks (edge banding 2, Q1): every thickness view carries them (one was opened above when there was
  // none). The part is drawn at its FINISHED size, so the marks are the finished outline's side stretches (model points,
  // judged on the STORED part as banding.ts does). A faulted band is not marked; it still shows in the band line.
  if (banded) {
    const faults = bandFaults(stored, bandTypes);
    const outline = faceOutline(stored);
    const marks: NonNullable<DiagramView['bands']> = [];
    for (const b of stored.bands) {
      if (!bandTypes.some((t) => t.id === b.type) || faults.some((f) => sameSide(f.side, b.side))) continue;
      const st = outline ? sideStretch(stored, outline, b.side) : null;
      if (!outline || !st) continue;
      const n = outline.chords.length;
      const points: [number, number][] = [];
      for (let i = st.from; ; i = (i + 1) % n) {
        const c = outline.chords[i]!;
        if (points.length === 0) points.push([c.a[0] + 0, c.a[1] + 0]);
        points.push([c.b[0] + 0, c.b[1] + 0]);
        if (i === st.to) break;
      }
      marks.push({ side: b.side, points });
    }
    if (marks.length > 0) {
      for (const v of views.values()) if (v.face === 'thickness') v.bands = marks.map((m) => ({ side: m.side, points: m.points.map((p) => [p[0], p[1]] as [number, number]) }));
    }
  }

  // Round tenons drawn (round tenons spec §8): on each tenon's own end view and on every side view.
  if (tenons.length > 0) {
    for (const v of views.values()) {
      const here = tenons.filter((t) => v.face !== 'length' || v.from === t.end);
      if (here.length === 0) continue;
      v.tenons = here.map((t) => {
        const tip = v.face === 'length' ? null : tipStations(stored, t, v.vertical);
        const kerf = tenonKerf(stored, t, v.face, v.vertical);
        return { end: t.end, diameter: t.diameter, shoulder: shoulderAt(stored, t), ...(tip ? { tip } : {}),
          ...(t.taper !== undefined ? { taper: { slope: tenonSlope(t), tip: tenonTip(t) } } : {}),
          ...(kerf ? { kerf } : {}), ...(v.face !== 'length' && slopedShoulder(t) ? { slope: shoulderLine(stored, t, v) } : {}) };
      });
    }
  }

  // Rect tenons drawn (fu 1104, spec §4): on each tenon's own end view and on every side view.
  if (rects.length > 0) {
    for (const v of views.values()) {
      const here = rects.filter((t) => v.face !== 'length' || v.from === t.end);
      if (here.length > 0) v.rectTenons = here.map((t) => rectTenonLines(stored, t, v));
    }
  }

  // A cut-free board still gets a drawing, for the "all parts" setting: broad
  // face on, length running horizontally — the view a woodworker draws by hand.
  if (views.size === 0) ensure('thickness', 'min');

  const out = [...views.values()];
  for (const view of out) {
    view.cuts.sort(
      (a, b) => a.h[0] - b.h[0] || a.v[0] - b.v[0] || a.id.localeCompare(b.id),
    );
    view.cells = buildDepthField(board, view.face, view.from, view.horizontal, view.vertical);
    const depths = [...new Set(view.cells.filter((c) => c.crossing).map((c) => c.depth))].sort(
      (a, b) => a - b,
    );
    view.crossings = depths.map((d) => `overlap: ${f(d)} deep governs`);
  }
  // 'min' before 'max' — the near side is the one a person reads first, it is
  // the default `from` for a new cut, and it matches the "(min side)" phrasing
  // the prose setup lines already use. NOT localeCompare: 'max' sorts before
  // 'min' alphabetically, which is the opposite of the intent and is what this
  // comment used to describe while the code did the reverse.
  const FROM_ORDER: CutFrom[] = ['min', 'max'];
  out.sort(
    (a, b) =>
      DIMENSION_ORDER.indexOf(a.face) - DIMENSION_ORDER.indexOf(b.face) ||
      FROM_ORDER.indexOf(a.from) - FROM_ORDER.indexOf(b.from),
  );
  // Miter slots (spec §9): a note each, in stored order, on the first view (final order) that draws the slot's miter, else the
  // first view; a slot opens no view of its own, so no other feature's view choice moves.
  for (const sl of miterSlotsOf(stored)) {
    const miter = slotMiter(stored, sl.end);
    const view = (miter ? out.find((v) => v.angles.some((a) => a.id === miter.id)) : undefined) ?? out[0]!;
    // A BISCUIT slot's note names its size (biscuits spec §9, Ruling R3: `biscuitText.ts`' words); every other slot's is unchanged.
    const text = isBiscuitSlot(sl) ? biscuitSlotNote(sl.biscuit!, sl.end, miterSlotFaults(stored, sl, bandTypes), biscuitPlace(stored, sl), u) : miterSlotLine(stored, sl, u, bandTypes);
    (view.slotNotes ??= []).push({ key: sl.id, text });
  }
  // FACE biscuit slots (butt biscuits spec §8.4, §9; inv 19): a note each, in stored order, on the view of the slot's own face when
  // that face is drawn here, else the first view; a slot opens no view of its own. `faceBiscuitNote` is the HTML note under the
  // figure (never a measured label). A part with none adds nothing.
  for (const sl of biscuitSlotsOf(stored)) {
    const view = out.find((v) => v.face === sl.face && v.from === sl.from) ?? out[0]!;
    (view.slotNotes ??= []).push({ key: sl.id, text: faceBiscuitNote(sl, faceSlotPlace(stored, sl), biscuitSlotFaults(stored, sl, bandTypes), u) });
  }
  // Miter key kerfs (keyed miters spec §5): a note each, in stored order, on the view a slot's note would take (the first that draws
  // the kerf's miter, else the first); a kerf opens no view of its own.
  for (const k of miterKeysOf(stored)) {
    const miter = slotMiter(stored, k.end);
    const view = (miter ? out.find((v) => v.angles.some((a) => a.id === miter.id)) : undefined) ?? out[0]!;
    (view.keyNotes ??= []).push({ key: k.id, text: miterKeyLine(stored, k, u, bandTypes) });
  }
  if (banded) {
    // The notes ride on the FIRST thickness view in the final order, once (Q1).
    const note = [bandLine(stored, bandTypes, units)!, coreNote(stored, bandTypes, units, proud)].filter((x): x is string => x !== null);
    out.find((v) => v.face === 'thickness')!.bandNotes = note;
  }
  return out;
}

/**
 * A strip's diagrams (edge banding 2, Q7): its blank (chunk 1's view: cut length × band thickness) with each mitred
 * end's waste as a polygon. The long point sits on v = 0 (the strip's finished edge), half the length allowance in from
 * the blank's end; the short point on v = width, `width · tan(mitre)` further in. A square-ended strip is exactly
 * `buildDiagrams(stripBoard(s), units)`.
 */
export function stripDiagrams(s: Strip, units: Units): DiagramView[] {
  const views = buildDiagrams(stripBoard(s), units);
  if (s.ends.every((e) => e.mitre === null)) return views;
  const w = s.width, h = s.length, a = (s.length - s.finished) / 2;
  const mitres: NonNullable<DiagramView['mitres']> = [];
  s.ends.forEach((e, k) => {
    if (e.mitre === null) return;
    const n = w * Math.tan(e.mitre);
    mitres.push({ poly: k === 0 ? [[0, 0], [a, 0], [a + n, w], [0, w]] : [[h, 0], [h - a, 0], [h - a - n, w], [h, w]] });
  });
  views[0]!.mitres = mitres;
  return views;
}
