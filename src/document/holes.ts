import type { Board, CutFrom, Dimension, HoleRow, Region } from './types';
import type { V3 } from './angleCuts';
import type { MortiseShape } from './mortises';
import { DIMENSION_ORDER, MAX_MAGNITUDE } from './geometry';
import { acrossOf, bitVector, isTilted } from './holeTilt';
import { dot } from './vec';

export { acrossOf };

/**
 * Every field of `HoleRow` that decides "same hole row": all but `id` (holes spec §4.2). A TABLE CHECKED AGAINST THE
 * TYPE (invariant 40's pattern): a new `HoleRow` field fails `tsc` here until it is listed.
 */
export const HOLE_FIELDS = {
  face: true, from: true, diameter: true, depth: true, along: true, alongFrom: true,
  station: true, count: true, pitch: true, acrossFrom: true, inset: true, tiltAlong: true, tiltAcross: true,
  head: true, headDiameter: true, headDepth: true, headAngle: true, point: true, pointAngle: true, plug: true, plugMaterial: true,
  exitHead: true, exitHeadDiameter: true, exitHeadDepth: true, exitPlug: true, open: true, taper: true,
  pinDiameter: true, pinAt: true, pinAcross: true, pinFrom: true, pinDepth: true, pegMaterial: true,
} as const satisfies Record<Exclude<keyof HoleRow, 'id'>, true>;

export const HOLE_KEYS = Object.keys(HOLE_FIELDS) as (keyof typeof HOLE_FIELDS)[];

/** Holes per row, at most. A hand-edited count above it is dropped on load (expanding it would freeze the view). */
export const HOLE_COUNT_MAX = 500;

/** One row's comparable values, in HOLE_KEYS order. A single bore's `pitch` reads 0: stored and ignored at count 1, it
 *  places nothing, so two single bores that once had different pitches are the same row (fu 338, the user's ruling) —
 *  on the cut list, in a link, as a no-op edit. Every other value exact. A tilt (schema 23) is appended as its key NAME then
 *  its value, only when present: a square row's array is exactly as before, and a tiltAlong-only row can never equal a
 *  tiltAcross-only one of the same value. A head (schema 30) is appended the same way, key NAME then value, so a headless row's
 *  array is exactly as before and a counterbore never equals a countersink of the same `headDiameter`. */
export function holeRowValues(r: Omit<HoleRow, 'id'>): (string | number)[] {
  const out: (string | number)[] = [];
  for (const k of HOLE_KEYS) {
    const v = r[k];
    if (v === undefined) continue;
    if (k === 'tiltAlong' || k === 'tiltAcross' || k === 'head' || k === 'headDiameter' || k === 'headDepth' || k === 'headAngle' || k === 'point' || k === 'pointAngle' || k === 'plug' || k === 'plugMaterial' || k === 'exitHead' || k === 'exitHeadDiameter' || k === 'exitHeadDepth' || k === 'exitPlug' || k === 'open' || k === 'taper'
      || k === 'pinDiameter' || k === 'pinAt' || k === 'pinAcross' || k === 'pinFrom' || k === 'pinDepth' || k === 'pegMaterial') out.push(k);
    out.push(k === 'pitch' && r.count === 1 ? 0 : v === true ? 1 : v);
  }
  return out;
}

/** A twist bit's point angle when the row stores none (pointed bottoms spec §4; bit angle spec §2, fu 1082). */
const TWIST_ANGLE = 118;
/** Whether `x` is a storable point angle (bit angle spec §2, fu 1082): 135 or 90; 118° is the absent key, never stored. */
export function validPointAngle(x: unknown): x is 135 | 90 {
  return x === 135 || x === 90;
}

/** A twist bit's point (pointed bottoms spec §4): the cone's axial reach past the full-diameter depth, `r / tan(angle / 2)`
 *  (118° included unless the row stores another, fu 1082). The ONE home of that formula. */
function coneReach(diameter: number, angle: number): number {
  return diameter / 2 / Math.tan((angle / 2) * Math.PI / 180);
}

/** Open holes spec §3 (fu 331): a row that may be open at the edge: no tilt, no head (hence no exit head), no point. The ONE
 *  row-local legality test (the loader drops a stray `open`, the store refuses one). */
export function openPlain(r: Pick<HoleRow, 'tiltAlong' | 'tiltAcross' | 'head' | 'point'>): boolean {
  return !isTilted(r) && r.head === undefined && r.point === undefined;
}

/** Tapered sockets spec §3 (fu 449): the steepest included taper, in degrees. */
const TAPER_MAX = 20;

/** Whether `x` is a storable taper: a finite number of degrees above 0 and at most `TAPER_MAX`. */
export function validTaper(x: unknown): x is number {
  return typeof x === 'number' && Number.isFinite(x) && x > 0 && x <= TAPER_MAX;
}

/** Tapered sockets spec §3 (fu 449): a row that may be tapered: no head and no exit head (a file may carry an exit head
 *  without an entry head, a kept fault: never a cone's), no point, no open edge; a tilt is
 *  allowed (a leg socket is tilted). The ONE row-local legality test (the loader drops a stray `taper`, the store refuses one). */
export function taperPlain(r: Pick<HoleRow, 'head' | 'exitHead' | 'point' | 'open'>): boolean {
  return r.head === undefined && r.exitHead === undefined && r.point === undefined && r.open === undefined;
}

/** Row-local half of `pointHonoured` (spec §6): a stored point on a BLIND row, tilted or not (fu 1079). Cam pairing, the other half,
 *  needs the board's other rows: `holeFaults.ts`' `pointHonoured` (THE decider: not cam-paired, not entering an end cut) and
 *  `honourPoints` (THE drop). */
export function pointCandidate(r: Pick<HoleRow, 'point' | 'depth'>): boolean {
  // A tilted blind row takes one too (fu 1079, tilted-point spec §2): its point runs along the bit from the bottom disc.
  return r.point !== undefined && r.depth !== 'through';
}

/** A brad-point spur's length and base diameter, as fractions of the bit's diameter (brad-point spec §3: D/4 each; nominal). */
const SPUR = 0.25;
/** The point's axial reach past the full-diameter depth (brad-point spec §4): the twist cone's `coneReach`, or a brad
 *  point's spur, D/4. The ONE reach every reader takes. 0 for a flat row. */
export function pointReach(r: Pick<HoleRow, 'point' | 'pointAngle' | 'diameter'>): number {
  return r.point === 'brad' ? r.diameter * SPUR : r.point === true ? coneReach(r.diameter, r.pointAngle ?? TWIST_ANGLE) : 0;
}
/** A brad-point spur's base radius (D/8), or null for a twist bit's cone (which starts at the bore's radius). */
function spurRadius(r: Pick<HoleRow, 'point' | 'diameter'>): number | null {
  return r.point === 'brad' ? (r.diameter * SPUR) / 2 : null;
}

export type HeadKind = 'counterbore' | 'countersink';
/** A countersink's legal included angles, degrees (counterbores spec §3.1). */
export const HEAD_ANGLES = [82, 90] as const;

export function hasHead(r: Pick<HoleRow, 'head'>): boolean {
  return r.head !== undefined;
}

/** The row carries a far-side (exit) counterbore (fu 572, schema 65): `exitHead` is its kind and the three keys agree
 *  (`headProblem` judges that). */
export function hasExitHead(r: Pick<HoleRow, 'exitHead'>): boolean {
  return r.exitHead !== undefined;
}

/** The head's AXIAL depth from the face, or null for a headless row: a counterbore's `headDepth`; a countersink's is
 *  DERIVED, `(headDiameter - diameter) / 2 / tan(headAngle / 2)`, never stored. The ONE home of that formula. */
export function headReach(
  r: Pick<HoleRow, 'diameter' | 'head' | 'headDiameter' | 'headDepth' | 'headAngle'>,
): number | null {
  if (r.head === 'counterbore') return r.headDepth ?? null;
  if (r.head === 'countersink' && r.headDiameter !== undefined && r.headAngle !== undefined) {
    const half = (r.headDiameter - r.diameter) / 2;
    return r.headAngle === 90 ? half : half / Math.tan((r.headAngle / 2) * Math.PI / 180);
  }
  return null;
}

/** THE legality decider for a row's head (counterbores spec §3.2), shared by the loader and the store. `malformed`: the
 *  keys disagree with the kind (a counterbore with an angle or without a depth, a countersink with a depth or without an
 *  angle, any head key without `head`), a number that is not finite, positive and within MAX_MAGNITUDE, or an angle outside
 *  HEAD_ANGLES. Then `not-wider`, `too-deep` (a blind row only: the head must stop short of the bottom) and `tilted`.
 *  Null when legal, and for a headless row. Fu 572 (far-side counterbore, spec §3): the three exit keys are judged here too, after
 *  the entry head's checks (`exit-blind` before the entry reach test; `exit-headless` comes from the headless branch): `malformed` (not all three, a kind other than 'counterbore', a bad number), then `exit-blind` (not a
 *  through row), `exit-not-wider` (not wider than the bore), and `exit-headless` (an exit without an entry head: one hole, one
 *  stored form). */
type HeadProblem = 'malformed' | 'not-wider' | 'too-deep' | 'tilted' | 'exit-not-wider' | 'exit-blind' | 'exit-headless';
export function headProblem(r: Omit<HoleRow, 'id'>): HeadProblem | null {
  const ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_MAGNITUDE;
  const exitPresent = r.exitHead !== undefined || r.exitHeadDiameter !== undefined || r.exitHeadDepth !== undefined;
  const exitFormed = r.exitHead === 'counterbore' && ok(r.exitHeadDiameter) && ok(r.exitHeadDepth);
  if (r.head === undefined) {
    if (r.headDiameter !== undefined || r.headDepth !== undefined || r.headAngle !== undefined) return 'malformed';
    return exitPresent ? (exitFormed ? 'exit-headless' : 'malformed') : null;
  }
  if (r.head !== 'counterbore' && r.head !== 'countersink') return 'malformed';
  if (!ok(r.headDiameter)) return 'malformed';
  if (r.head === 'counterbore') {
    if (r.headAngle !== undefined || !ok(r.headDepth)) return 'malformed';
  } else if (r.headDepth !== undefined || !(HEAD_ANGLES as readonly unknown[]).includes(r.headAngle)) {
    return 'malformed';
  }
  if (!(r.headDiameter > r.diameter)) return 'not-wider';
  // Fu 572: an exit on a blind row is `exit-blind`, judged ahead of the entry reach (a Through-off seed depth would otherwise read too-deep).
  if (exitPresent) {
    if (!exitFormed) return 'malformed';
    if (r.depth !== 'through') return 'exit-blind';
  }
  const reach = headReach(r);
  if (r.depth !== 'through' && (reach === null || !(reach < r.depth))) return 'too-deep';
  if (isTilted(r)) return 'tilted';
  if (exitPresent) {
    if (!(r.exitHeadDiameter! > r.diameter)) return 'exit-not-wider';
  }
  return null;
}

/** Exact equality on every HOLE_FIELDS field (stored values, invariant 18), a single bore's pitch aside (fu 338). */
export function sameHoleRow(a: Omit<HoleRow, 'id'>, b: Omit<HoleRow, 'id'>): boolean {
  const x = holeRowValues(a);
  const y = holeRowValues(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

/** Whether the row stores a socket pin (fu 1099 (d), round pins spec R3): the group is all or nothing, so one key decides. */
export function hasSocketPin(r: Pick<HoleRow, 'pinDiameter'>): boolean {
  return r.pinDiameter !== undefined;
}

/** A row's pin group as stored, for a re-bore to keep (fu 1099 (d), round pins spec R8: every socket re-bore keeps the pin keys
 *  of the row it replaces, the rect Fit again rule); `{}` for an unpinned row. The decider judges the kept pin on the new bore. */
export function socketPinKeys(r: Pick<HoleRow, 'pinDiameter' | 'pinAt' | 'pinAcross' | 'pinFrom' | 'pinDepth' | 'pegMaterial'>): Pick<HoleRow, 'pinDiameter' | 'pinAt' | 'pinAcross' | 'pinFrom' | 'pinDepth' | 'pegMaterial'> {
  // The peg's wood (fu 1108, round pegs spec D2) and the stop (fu 1106, K2) ride with the group.
  return r.pinDiameter === undefined || r.pinAt === undefined || r.pinAcross === undefined || r.pinFrom === undefined ? {}
    : { pinDiameter: r.pinDiameter, pinAt: r.pinAt, pinAcross: r.pinAcross, pinFrom: r.pinFrom, ...(r.pinDepth !== undefined ? { pinDepth: r.pinDepth } : {}),
      ...(r.pegMaterial !== undefined ? { pegMaterial: r.pegMaterial } : {}) };
}

/** A copy that is not the same object, so no two parts ever hold one row. */
export function copyHoleRow(r: HoleRow): HoleRow {
  return { ...r };
}

const flip = (f: CutFrom): CutFrom => (f === 'min' ? 'max' : 'min');

/** A row reflected along dimension `d` (inv 44): a FLAG FLIP, never arithmetic on positions — the flag on whichever of
 *  face / along / across is `d`. Its own inverse. */
export function mirrorHoleRow(row: HoleRow, d: Dimension): HoleRow {
  // A socket pin (fu 1099 (d), spec R8) bored across `d` enters from the other side; its `pinAt`, from the row's own mouth, holds.
  const r = row.pinFrom !== undefined && row.pinAcross === d ? { ...row, pinFrom: flip(row.pinFrom) } : row;
  if (r.face === d) return { ...r, from: flip(r.from) };
  if (r.along === d) return { ...r, alongFrom: flip(r.alongFrom) };
  return { ...r, acrossFrom: flip(r.acrossFrom) };
}

/** Millimetres to inches, DIVIDED by 25.4 exactly as parseLength stores a typed mm (`n / MM_PER_INCH`), so a preset's
 *  32 mm and a typed "32mm" are the same number — multiplying by 1/25.4 differs in the last bit for 5 and 22.5. Not
 *  rounded. (The 25.4 is written here rather than imported: this module produces no text, so it does not import units.) */
export const mm = (n: number) => n / 25.4;

/** The broad face: the smallest dimension (a tie goes to the later of DIMENSION_ORDER: thickness, then width). */
export function broadFace(b: Pick<Board, Dimension>): Dimension {
  return DIMENSION_ORDER.reduce((best, d) => (b[d] <= b[best] ? d : best), 'length' as Dimension);
}
/** The two others, the longer first (a row runs along the longer; length on a tie). Bore leg sockets lays its rows out
 *  the same way (legSockets.ts), so every copy of a seat stores one layout. */
export function othersOf(b: Pick<Board, Dimension>, face: Dimension): [Dimension, Dimension] {
  const [x, y] = DIMENSION_ORDER.filter((d) => d !== face) as [Dimension, Dimension];
  return b[y] > b[x] ? [y, x] : [x, y];
}

/** "Hole" (spec §7): ¼" dia, ½" deep (through when the face dimension is ½" or less), centred on the broad face. */
export function defaultHole(b: Board): Omit<HoleRow, 'id'> {
  const face = broadFace(b);
  const [along, across] = othersOf(b, face);
  return {
    face, from: 'max', diameter: 0.25, depth: b[face] <= 0.5 ? 'through' : 0.5,
    along, alongFrom: 'min', station: b[along] / 2, count: 1, pitch: 0, acrossFrom: 'min', inset: b[across] / 2,
  };
}

/** "Shelf-pin row" (spec §7): ¼" × ⅜" deep in the broad face, along the longer side from its min end, first at 2",
 *  every 32 mm, as many as leave the last at least 2" from the far end; 1½" in (or centred, on stock under 3" wide).
 *  Null when not even one hole fits. */
export function defaultShelfPinRow(b: Board): Omit<HoleRow, 'id'> | null {
  const face = broadFace(b);
  const [along, across] = othersOf(b, face);
  const pitch = mm(32);
  const room = b[along] - 4;
  if (room < 0) return null;
  const count = Math.min(HOLE_COUNT_MAX, Math.floor(room / pitch + 1e-9) + 1);
  return {
    face, from: 'max', diameter: 0.25, depth: 0.375, along, alongFrom: 'min', station: 2, count, pitch,
    acrossFrom: 'min', inset: b[across] >= 3 ? 1.5 : b[across] / 2,
  };
}

/** "Hinge cup" (spec §7): a 35 mm Forstner cup, 1/2" deep, in the broad face, 3" from the min end of the longer side,
 *  22.5 mm in from the min side (the common cup-hinge spec puts the cup's edge 3–6 mm from the door edge).
 *  Orientation follows the shelf-pin convention: along the LONGER non-face dimension, whichever of length/width that is. */
export function defaultHingeCup(b: Board): Omit<HoleRow, 'id'> {
  const face = broadFace(b);
  const [along] = othersOf(b, face);
  return {
    face, from: 'max', diameter: mm(35), depth: 0.5, along, alongFrom: 'min', station: 3, count: 1, pitch: 0,
    acrossFrom: 'min', inset: mm(22.5),
  };
}

/** "Cam lock" (cam-and-bolt spec §4.1): a 15 mm cam bore in the broad face, 24 mm in from `end`, and its 8 mm bolt bore 24 mm
 *  deep into that end, at the same stations (37 mm from each side, two when the width is at least 150 mm, else one centred; a given `count` overrides that, and
 *  `camFrom` picks which broad face the cam enters, `max` by default).
 *  The cam is deep enough for the half-thickness plus 4.5 mm, rounded up to the next half millimetre. Null when the broad
 *  face is the length (a part that short has no end to join). Assumes a given `count` is an integer ≥ 1, and, when it is
 *  2 or more, that the part is wider than 2 × 37 mm along the row (else the pitch is zero or negative, which the loader
 *  drops): the caller decides both (the joint planner refuses them, ruling R17). */
export function defaultCamLock(
  b: Board, end: CutFrom, count?: number, camFrom?: CutFrom,
): [Omit<HoleRow, 'id'>, Omit<HoleRow, 'id'>] | null {
  const face = broadFace(b);
  if (face === 'length') return null;
  // Spec Amended R12 (the user's ruling 2026-10-30): only on stock thicker than 1/2" (a 15 mm housing wants depth).
  if (b[face] <= 0.5 + 1e-9) return null;
  const along: Dimension = face === 'thickness' ? 'width' : 'thickness';
  // A given count (cam-and-bolt joint spec §3.2) overrides the width rule: one is centred, two or more start 37 mm in and
  // divide the rest in ONE division, so the last lands exactly 37 mm from the far side.
  const n = count ?? (b[along] * 25.4 >= 150 - 1e-9 ? 2 : 1);
  const station = n >= 2 ? mm(37) : b[along] / 2;
  const pitch = n >= 2 ? (b[along] - 2 * mm(37)) / (n - 1) : 0;
  const cam: Omit<HoleRow, 'id'> = {
    face, from: camFrom ?? 'max', diameter: mm(15), depth: mm(Math.ceil((b[face] * 25.4 / 2 + 4.5) * 2 - 1e-9) / 2),
    along, alongFrom: 'min', station, count: n, pitch, acrossFrom: end, inset: mm(24),
  };
  const bolt: Omit<HoleRow, 'id'> = {
    face: 'length', from: end, diameter: mm(8), depth: mm(24), along, alongFrom: 'min', station, count: n, pitch,
    acrossFrom: 'min', inset: b[face] / 2,
  };
  return [cam, bolt];
}

/** "Cam bolt bore" (cam-and-bolt spec §4.2): the default hole's place, 5 mm × 12 mm deep. */
export function defaultCamBoltBore(b: Board): Omit<HoleRow, 'id'> {
  return { ...defaultHole(b), diameter: mm(5), depth: mm(12) };
}

/** "Countersunk screw" (counterbores spec §5): the default hole's place, a 3/16" bore (through in stock of 1-1/2" or less,
 *  else 1-1/4" deep) under a 3/8" countersink at 82° (metric: 4.5 mm under 9 mm at 90°). */
export function defaultCountersunkScrew(b: Board, metric: boolean): Omit<HoleRow, 'id'> {
  const base = defaultHole(b);
  return {
    ...base, diameter: metric ? mm(4.5) : 3 / 16, depth: b[base.face] <= 1.5 ? 'through' : 1.25,
    head: 'countersink', headDiameter: metric ? mm(9) : 3 / 8, headAngle: metric ? 90 : 82,
  };
}

/** "Counterbored screw" (counterbores spec §5): as the countersunk screw, under a 3/8" × 3/8" deep counterbore
 *  (metric: 10 mm × 10 mm), plugged (fu 573, plugs spec §2 decision A: the preset takes a plug). */
export function defaultCounterboredScrew(b: Board, metric: boolean): Omit<HoleRow, 'id'> {
  const base = defaultHole(b);
  return {
    ...base, diameter: metric ? mm(4.5) : 3 / 16, depth: b[base.face] <= 1.5 ? 'through' : 1.25,
    head: 'counterbore', headDiameter: metric ? mm(10) : 3 / 8, headDepth: metric ? mm(10) : 3 / 8, plug: true,
  };
}

/** "Bolt and nut" (fu 572, far-side counterbore spec §4): the default hole's place, a through 11/32" bore with a 7/8" × 3/8"
 *  counterbore at the mouth and a 7/8" × 1/2" one at the far face, no plug (metric: 9 mm under 24 × 10 mm and 24 × 12 mm). */
export function defaultBoltAndNut(b: Board, metric: boolean): Omit<HoleRow, 'id'> {
  const base = defaultHole(b);
  return {
    ...base, diameter: metric ? mm(9) : 11 / 32, depth: 'through',
    head: 'counterbore', headDiameter: metric ? mm(24) : 7 / 8, headDepth: metric ? mm(10) : 3 / 8,
    exitHead: 'counterbore', exitHeadDiameter: metric ? mm(24) : 7 / 8, exitHeadDepth: metric ? mm(12) : 1 / 2,
  };
}

/** The far-side counterbore a tick of "Counterbore the far side" stores (fu 572, spec §4): the entry's diameter; its depth
 *  (a counterbore entry's own, else 3/8", metric 10 mm), halved against what the entry leaves of the `faceDim` when the two
 *  would not clear, floored to 1/16" (metric 1 mm). Null for a row that is not a headed through row, or with no room. */
export function exitDefault(
  r: Omit<HoleRow, 'id'>, faceDim: number, metric: boolean,
): { exitHeadDiameter: number; exitHeadDepth: number } | null {
  const reach = headReach(r);
  if (r.depth !== 'through' || r.head === undefined || r.headDiameter === undefined || reach === null) return null;
  let depth = r.head === 'counterbore' ? r.headDepth! : metric ? mm(10) : 3 / 8;
  if (reach + depth >= faceDim) {
    // Count grid steps, then build the value as mm(n) (n/16): n * mm(1) can differ from mm(n) in the last bit, which would
    // break inv 40's exact match against the same depth typed in.
    const grid = metric ? mm(1) : 1 / 16;
    const n = Math.floor((faceDim - reach) / 2 / grid + 1e-9);
    depth = metric ? mm(n) : n / 16;
  }
  return depth > 0 ? { exitHeadDiameter: r.headDiameter, exitHeadDepth: depth } : null;
}

/** Board-local half-space; the kept side is n·x + d ≥ 0. */
export interface Plane { n: V3; d: number }

/** One flat-bottomed cylinder, board-local `[length, width, thickness]` inches. `axis` and `dir` name the ENTRY face:
 *  `centre` (the mouth centre) lies on its plane; `dir` is +1 when the hole runs toward +axis (entered from the min face).
 *  `bit` is the drill's direction (holeTilt's `bitVector`: its `axis` component exactly `dir`, so a square hole's is the
 *  face axis). `depth` is the face dimension for a through hole and ALONG THE BIT for a blind one; `reach` is the AXIAL
 *  distance from the entry plane to the far ring's plane (through) or the bottom disc's centre (blind) — `depth` itself
 *  on a square hole (angled holes spec §3.2, §6.1). */
export interface Hole {
  row: string; index: number; axis: Dimension; dir: 1 | -1;
  centre: V3; radius: number; depth: number; through: boolean;
  bit: V3; reach: number;
  /** A headed row's head (counterbores spec §6.1), set by holeInstances ONLY for a headed row — a headless hole has no
   *  `head` key at all (the square snapshot compares with toEqual). `radius` the head's at the face, `reach` its axial
   *  depth (headReach). A headed row is never tilted. Every geometry reader of a whole headed hole goes through holePieces. */
  head?: { kind: HeadKind; radius: number; reach: number };
  /** A far-side (exit) counterbore (fu 572, far-side counterbore spec §5), set by holeInstances ONLY for an exit row (which
   *  always has a head and is through, `headProblem`) — any other hole has no `exit` key at all. `radius` R₂ at the far
   *  face, `reach` its axial depth from that face (`exitHeadDepth`). Its piece is the last of holePieces, role `'exit'`. */
  exit?: { radius: number; reach: number };
  /** A pointed hole's cone reach past `depth` (pointed bottoms spec §7), set by holeInstances ONLY for a `pointCandidate`
   *  row and removed where `pointHonoured` refuses it (`honourPoints`); a flat hole has no `point` key at all. */
  point?: number;
  /** A BRAD-POINT hole's spur base radius (brad-point spec §7), set with `point` only for a `'brad'` row and dropped with it;
   *  absent for a twist bit's cone (it starts at `radius`). Never on a piece. */
  pointRadius?: number;
  /** ON PIECES ONLY (holePieces): a head piece's, a point piece's or an exit piece's role; absent on a bore piece and on
   *  every whole hole, so a whole hole gains no key. Read through `pieceRole`; only the entry head is taken by position (`[0]`, by design). */
  role?: 'head' | 'point' | 'exit';
  /** ON PIECES ONLY (holePieces): a frustum's far-end radius, the countersink's cone narrowing from `radius` at the mouth to
   *  `tip` at `depth`. Never set by holeInstances. */
  tip?: number;
  /** ON A PAIRED HOLE ONLY (cam-and-bolt spec §3.3; set by partGeometry's `withMates`, never by holeInstances): the PARTNER's
   *  geometry, so a hole's rim and loop are a pure function of the hole itself. `role` is the PARTNER's role. An unpaired hole
   *  has no `mate` key at all. Frozen with the hole; the per-hole memo is safe because the partner's geometry is part of the
   *  hole's identity (a different partner is a different hole object). */
  mate?: { role: 'cam' | 'bolt'; axis: Dimension; dir: 1 | -1; centre: V3; radius: number; depth: number };
  /** A socket's or mortise's PIN crossing its cavity (fu 1122, `withCrossings`, the ONE home; set in `partGeometry` only): the
   *  loops where its generators enter and leave the cavity's air, index-aligned with `holeRing(h, 0)`, and the cavity crossed (the
   *  socket hole or mortise shape as it was BEFORE its `windows` key; Plans and the diagram solve their lines against it, fu 1122
   *  D6). Absent (no key) else. */
  crossing?: { entry: readonly V3[]; exit: readonly V3[]; cavity: { socket: Hole } | { mortise: MortiseShape } };
  /** A SOCKET a pin crosses (fu 1122): the pin's loops (the same arrays as its `crossing`), each a window in this wall. */
  windows?: readonly (readonly V3[])[];
  /** An OPEN row's hole (open holes spec §3, fu 331), set by holeInstances ONLY for `open: true` on an `openPlain` row; any
   *  other hole has no `open` key at all. Which edge it opens at, if any, is `openNotch`'s. */
  open?: true;
  /** A TAPERED (reamed) row's hole (fu 449, tapered sockets spec §4), set by holeInstances ONLY for a valid taper on a
   *  `taperPlain` row: the SLOPE `tan(θ/2)`, the radius lost per inch ALONG THE UNIT BIT from the mouth centre. Read only
   *  through `radiusAlong`. Deliberately not `tip` (every `tip` reader means a countersink or point piece). Any other hole has
   *  no `taper` key at all; `holeEnvelope` drops it (faults judge the mouth cylinder). */
  taper?: number;
  /** A ROUND TENON's pin bore (fu 1099 (d), round pins spec R2, builder check Q6), set ONLY by `roundPinHole`: its mouths lie on
   *  the tenon's round surface, not on a flat face, so its wall is cut to the stock and its rims draw no edge line and offer no
   *  snap point. Any other hole has no `roundMouths` key at all. */
  roundMouths?: true;
}

/** The polygon a hole is rendered as, vertices on the true circle (spec §3.2). */
export const HOLE_SEGMENTS = 48;
/** Inches: comparisons, as BODY_EPS (holes.ts cannot import bodies.ts — bodies → cuts → holes). */
export const HOLE_EPS = 1e-9;
/** Inches the prism's caps are pushed out, so a face ON the entry plane (or a seam inside the depth) is strictly inside
 *  and is punched. Well above HOLE_EPS (clipPolygon's on-plane band), far below anything visible. */
export const PRISM_EPS = 1e-7;

const idx = (d: Dimension) => DIMENSION_ORDER.indexOf(d);

/** The axis index and the two in-plane indices, in DIMENSION_ORDER. */
function frameOf(h: Pick<Hole, 'axis'>): { a: number; u: number; v: number } {
  const a = idx(h.axis);
  const [u, v] = [0, 1, 2].filter((i) => i !== a) as [number, number];
  return { a, u, v };
}

/** The bit leaves the face axis. Every square hole takes the code paths it always did (Global Constraints). Exported
 *  as `tiltedHole` for holeFaults' branches. */
export const tiltedHole = (h: Pick<Hole, 'axis' | 'bit'>): boolean => tilted(h);
const tilted = (h: Pick<Hole, 'axis' | 'bit'>): boolean => {
  const { u, v } = frameOf(h);
  return h.bit[u] !== 0 || h.bit[v] !== 0;
};

/**
 * A tilted bore's frame: `b` the unit bit, `w1`/`w2` the orthonormal pair square to it — Gram–Schmidt from the face's +u
 * then +v, so θ = 0 leans toward +u and a ring winds from +u toward +v seen down the face axis, as a square ring does.
 */
function boreFrame(h: Hole): { b: V3; w1: V3; w2: V3 } {
  const { u, v } = frameOf(h);
  const l = Math.hypot(h.bit[0], h.bit[1], h.bit[2]);
  const b: V3 = [h.bit[0] / l, h.bit[1] / l, h.bit[2] / l];
  const unit = (p: V3): V3 => { const m = Math.hypot(p[0], p[1], p[2]); return [p[0] / m, p[1] / m, p[2] / m]; };
  const eu: V3 = [0, 0, 0]; eu[u] = 1;
  const w1 = unit([eu[0] - b[u] * b[0], eu[1] - b[u] * b[1], eu[2] - b[u] * b[2]]);
  const ev: V3 = [0, 0, 0]; ev[v] = 1;
  const p = b[v]; const q = w1[v];
  const w2 = unit([ev[0] - p * b[0] - q * w1[0], ev[1] - p * b[1] - q * w1[1], ev[2] - p * b[2] - q * w1[2]]);
  return { b, w1, w2 };
}

/** The far end of a bore's axis: the exit ring's centre (through) or the bottom disc's (blind), `reach` along the bit. */
const farCentre = (h: Hole): V3 => [h.centre[0] + h.reach * h.bit[0], h.centre[1] + h.reach * h.bit[1], h.centre[2] + h.reach * h.bit[2]];

/**
 * A tilted bore's axis-aligned box, exact for the true cylinder: a cylinder cut by two planes is the convex hull of its two
 * end curves, so the box is the union of theirs. A face-parallel ring (the mouth; a through exit) is the circle slid to
 * the plane, `r·M·w` with `M = I − dir·bit·e_aᵀ` — on axis i a sinusoid of half-extent `r·hypot(M_i·w1, M_i·w2)`, 0 on the
 * face axis; a blind bottom (the disc square to the bit) has `r·hypot(w1_i, w2_i)`.
 */
function tiltedBox(h: Hole): { lo: V3; hi: V3 } {
  const { a } = frameOf(h);
  const { w1, w2 } = boreFrame(h);
  const end = farCentre(h);
  const lo: V3 = [0, 0, 0]; const hi: V3 = [0, 0, 0];
  // A point piece or slice starts on a ring square to the bit (tilted-point spec §3), not slid to the face plane.
  const square = pieceRole(h) === 'point';
  // A reamed bore (fu 449) as the cylinder of its widest radius: every ring radius is at most that, so the box holds it.
  const R = widest(h);
  for (let i = 0; i < 3; i += 1) {
    const slid = square ? R * Math.hypot(w1[i]!, w2[i]!)
      : i === a ? 0 : R * Math.hypot(w1[i]! - h.dir * h.bit[i]! * w1[a]!, w2[i]! - h.dir * h.bit[i]! * w2[a]!);
    const far = h.through ? slid : R * Math.hypot(w1[i]!, w2[i]!);
    lo[i] = Math.min(h.centre[i]! - slid, end[i]! - far);
    hi[i] = Math.max(h.centre[i]! + slid, end[i]! + far);
  }
  return { lo, hi };
}

export function holeInstances(board: Pick<Board, Dimension>, row: HoleRow): Hole[] {
  const across = acrossOf(row);
  const through = row.depth === 'through';
  const depth = row.depth === 'through' ? board[row.face] : row.depth;
  const bit = bitVector(row);
  // Axial: the face dimension through; a blind depth runs along the bit. A square row's reach IS its depth.
  const reach = through || !isTilted(row) ? depth : depth / Math.hypot(bit[0], bit[1], bit[2]);
  const headAt = headReach(row);
  const head = row.head !== undefined && row.headDiameter !== undefined && headAt !== null
    ? { kind: row.head, radius: row.headDiameter / 2, reach: headAt } : null;
  // Fu 572: an exit only beside an entry head (legality: `exit-headless`), so a stray key can never make a piece alone.
  const exit = head && hasExitHead(row) && row.exitHeadDiameter !== undefined && row.exitHeadDepth !== undefined
    ? { radius: row.exitHeadDiameter / 2, reach: row.exitHeadDepth } : null;
  const point = pointCandidate(row) ? pointReach(row) : null;
  const spur = point !== null ? spurRadius(row) : null;
  const open = row.open === true && openPlain(row);
  const taper = validTaper(row.taper) && taperPlain(row) ? Math.tan((row.taper * Math.PI) / 360) : null;
  const out: Hole[] = [];
  for (let k = 0; k < row.count; k += 1) {
    const s = row.station + k * row.pitch;
    const c: V3 = [0, 0, 0];
    c[idx(row.face)] = row.from === 'min' ? 0 : board[row.face];
    c[idx(row.along)] = row.alongFrom === 'min' ? s : board[row.along] - s;
    c[idx(across)] = row.acrossFrom === 'min' ? row.inset : board[across] - row.inset;
    const h: Hole = { row: row.id, index: k, axis: row.face, dir: row.from === 'min' ? 1 : -1, centre: c, radius: row.diameter / 2, depth, through, bit: [bit[0], bit[1], bit[2]], reach };
    if (head) h.head = { ...head };
    if (exit) h.exit = { ...exit };
    if (point !== null) h.point = point;
    if (spur !== null) h.pointRadius = spur;
    if (open) h.open = true;
    if (taper !== null) h.taper = taper;
    out.push(h);
  }
  return out;
}

/**
 * A hole as the union of its CONVEX pieces (counterbores spec §6.1). Headless: `[h]`, the same object. Headed: `[head,
 * bore]`, neither with a `head` key — the head a cylinder of radius R over `[0, reach]` (a countersink's a frustum, R at
 * the mouth to `tip` = r at `reach`), always blind; the bore the original radius from the step (its mouth plane) to the
 * original far end. Over the head's span the bore lies inside the head, so the union is the stepped bore. An EXIT row (fu
 * 572, spec §5): `[head, bore, exit]`, the exit LAST (so `holeEnvelope(h)[0]` stays the entry head): a blind cylinder of
 * radius R₂ entered from the FAR face (`dir` and `bit` reversed, its centre on that face), `exit.reach` deep; the bore then
 * runs from the entry step to the exit step, `through` kept (it draws no floor: the exit piece owns the far face), and is
 * air (depth ≤ 0) when the two heads meet, a kept too-deep fault. For a FROZEN
 * hole the pieces are frozen and memoised by its identity, so each piece's own prism and ring memos apply.
 */
export function holePieces(h: Hole): readonly Hole[] {
  if (!multi(h)) return [h];
  if (!frozen(h)) return piecesOf(h, false);
  const memo = memoOf(h);
  if (!memo.pieces) memo.pieces = Object.freeze(piecesOf(h, true));
  return memo.pieces;
}
function piecesOf(h: Hole, freeze: boolean): Hole[] {
  const { head: hd, exit: ex, tip: _t, point: pt, pointRadius: pr, ...plain } = h;
  if (!hd && pt === undefined) return [h];
  const { a } = frameOf(h);
  const out: Hole[] = [];
  let bore: Hole;
  if (hd) {
    const step: V3 = [h.centre[0], h.centre[1], h.centre[2]];
    step[a] += h.dir * hd.reach;
    const head: Hole = { ...plain, centre: [...h.centre], bit: [...h.bit], radius: hd.radius, depth: hd.reach, reach: hd.reach, through: false, role: 'head' };
    if (hd.kind === 'countersink') head.tip = h.radius;
    out.push(head);
    const far = ex ? ex.reach : 0;
    bore = { ...plain, centre: step, bit: [...h.bit], depth: h.depth - hd.reach - far, reach: h.reach - hd.reach - far };
  } else {
    bore = { ...plain, centre: [...h.centre], bit: [...h.bit] };
  }
  out.push(bore);
  if (hd && ex) {
    // Fu 572: entered from the far face. A headed row is square (legality), so the reversed bit is the face axis, built
    // fresh (negating h.bit would leave −0 across it).
    const mouth: V3 = [h.centre[0], h.centre[1], h.centre[2]];
    mouth[a] += h.dir * h.depth;
    const bit: V3 = [0, 0, 0];
    bit[a] = -h.dir;
    out.push({ ...plain, dir: -h.dir as 1 | -1, centre: mouth, bit, radius: ex.radius, depth: ex.reach, reach: ex.reach, through: false, role: 'exit' });
  }
  if (pt !== undefined) {
    // Pointed bottoms spec §7: the cone from the bore's bottom ring (radius r) to the apex, a frustum with tip 0. Only a
    // blind hole carries `point` (pointCandidate); a square one's far end is the bore's centre along the axis. A brad
    // point's spur (brad-point spec §7) starts at its own radius on the floor: the floor between is the bore's annulus.
    // A tilted bore's (tilted-point spec §3): from the bottom disc's centre along the bit, `pt` along it (`reach` in the
    // bit's own parameter), its base ring square to the bit — the bottom disc's own ring.
    if (tilted(h)) {
      out.push({ ...plain, centre: farCentre(h), bit: [...h.bit], radius: pr ?? h.radius, tip: 0, depth: pt, reach: pt / Math.hypot(h.bit[0], h.bit[1], h.bit[2]), through: false, role: 'point' });
      return freeze ? out.map(freezePiece) : out;
    }
    const base: V3 = [h.centre[0], h.centre[1], h.centre[2]];
    base[a] += h.dir * h.depth;
    out.push({ ...plain, centre: base, bit: [...h.bit], radius: pr ?? h.radius, tip: 0, depth: pt, reach: pt, through: false, role: 'point' });
  }
  return freeze ? out.map(freezePiece) : out;
}

/**
 * Heads that MEET (fu 1091, heads-meet spec §2): THE decider of what an exit row's void looks like when its bore has no length
 * (entry reach + exit reach ≥ the face dimension: a kept `too-deep`). The void is the UNION of the entry head and the exit;
 * along the axis (t from the entry face, 0, to the far face, `h.depth`) it is `near` (the entry head cut to `at`; a
 * countersink's `tip` becomes its radius there) then `far` (the exit cut to `h.depth − at`, from the far face). Either is null
 * when it has no length (a head that swallows the other end). `step`: the floor annulus at `at` when the radii there differ,
 * facing the wider side's mouth. `crease`: a cone meeting the exit's wall at its own radius (one ring, no step). Two
 * cylinders of one radius: one smooth wall, no ring. Null for every other hole. `holePieces` is unchanged: every judging
 * reader keeps the stored pieces; this is what is drawn and snapped (rims, drawings, the mesh, the X-ray, the diagram, snaps).
 */
export interface HeadsMeet {
  near: Hole | null;
  far: Hole | null;
  at: number;
  step: { outer: number; inner: number; toward: 'entry' | 'exit' } | null;
  crease: boolean;
}
export function headsMeet(h: Hole): HeadsMeet | null {
  if (!h.head || !h.exit || h.depth - h.head.reach - h.exit.reach > HOLE_EPS) return null;
  const ps = holePieces(h);
  const head = ps.find((p) => pieceRole(p) === 'head')!;
  const exit = ps.find((p) => pieceRole(p) === 'exit')!;
  const T = h.depth;
  const R1 = head.radius;
  const R2 = exit.radius;
  const b = Math.max(T - exit.depth, 0);   // the exit's floor
  const tip = head.tip;
  const c = (t: number) => (tip === undefined ? R1 : R1 + ((tip - R1) * t) / head.depth);
  // A counterbore: the wider head's floor (equal: the exit's). A countersink: the exit's floor while the cone is no wider
  // than R₂ there, else where the cone narrows to R₂ (inside its reach: the exit is wider than the bore, `exit-not-wider`).
  const at = tip === undefined
    ? (R1 > R2 ? Math.min(head.depth, T) : b)
    : (c(b) <= R2 ? b : Math.min((head.depth * (R1 - R2)) / (R1 - tip), T));
  const near: Hole | null = at > HOLE_EPS ? { ...head, depth: at, reach: at, ...(tip !== undefined ? { tip: c(at) } : {}) } : null;
  const far: Hole | null = T - at > HOLE_EPS ? { ...exit, depth: T - at, reach: T - at } : null;
  const rn = c(at);
  const step = near && far && Math.abs(rn - R2) > HOLE_EPS
    ? { outer: Math.max(rn, R2), inner: Math.min(rn, R2), toward: rn > R2 ? 'entry' as const : 'exit' as const }
    : null;
  return { near, far, at, step, crease: tip !== undefined && near !== null && far !== null && step === null };
}

/** The rings a heads-meet union draws (fu 1091, spec §3), at `n` segments, index-aligned (vertex k at one angle): `entry` on the
 *  entry face and `exit` on the far face (each the piece that reaches that face), and `junction`, the creases at `at`: a step's
 *  two rings (the near piece's end, then the far piece's), a crease's one, or none for one smooth wall. */
function headsMeetRings(m: HeadsMeet, n = HOLE_SEGMENTS): { entry: V3[]; exit: V3[]; junction: V3[][] } {
  const { near, far } = m;
  const entry = near ? holeRing(near, 0, n) : holeRing(far!, far!.depth, n);
  const exit = far ? holeRing(far, 0, n) : holeRing(near!, near!.depth, n);
  const junction = m.step ? [holeRing(near!, near!.depth, n), holeRing(far!, far!.depth, n)] : m.crease ? [holeRing(far!, far!.depth, n)] : [];
  return { entry, exit, junction };
}

/** A whole hole that is more than one piece: headed, or pointed (pointed bottoms spec §7). */
const multi = (h: Hole): boolean => h.head !== undefined || h.point !== undefined;

/** A piece's role in its hole (pointed bottoms spec §7): `head`, `bore`, `point` or `exit` (fu 572: the far-side
 *  counterbore, its own role, never `head`). A whole one-piece hole reads `bore`. */
export function pieceRole(p: Hole): 'head' | 'bore' | 'point' | 'exit' {
  return p.role ?? 'bore';
}
const freezePiece = (p: Hole): Hole => { Object.freeze(p.centre); Object.freeze(p.bit); return Object.freeze(p); };

/** How many cylinders a point's envelope is (fu 1080, cone-envelope spec §2; the user's pick, 4). */
const POINT_SLICES = 4;
/** holePieces with every frustum judged conservatively by cylinders, the form the fault rules read: a countersink as its
 *  MOUTH cylinder (`tip` dropped, spec §6.3), a point as POINT_SLICES stacked cylinders (fu 1080). Headless: `[h]`; a
 *  counterbore's are its pieces (the same array). Memoised as they are. */
export function holeEnvelope(h: Hole): readonly Hole[] {
  // Fu 449 (tapered sockets spec §4): a reamed bore is judged as its MOUTH cylinder (the mouth is its widest), `taper` dropped.
  if (h.taper !== undefined) {
    // Its widest radius (`widest`: a tilted bore's uphill mouth is wider than R), so the cylinder holds the cone.
    const strip = (): Hole[] => { const { taper: _k, ...cyl } = h; const c = { ...cyl, radius: widest(h) }; return [frozen(h) ? freezePiece({ ...c, centre: [...c.centre], bit: [...c.bit] }) : c]; };
    if (!frozen(h)) return strip();
    const memo = memoOf(h);
    if (!memo.envelope) memo.envelope = Object.freeze(strip());
    return memo.envelope;
  }
  if (!multi(h)) return [h];
  const ps = holePieces(h);
  if (!ps.some((p) => p.tip !== undefined)) return ps;
  const env = () => ps.flatMap((p) => {
    if (p.tip === undefined) return [p];
    const { tip: _t, ...cyl } = p;
    // fu 1080 (cone-envelope spec §2): a POINT is a stack of POINT_SLICES cylinders, slice k over [k, k+1]·depth/N from
    // the floor at the cone's radius at its wider (upper) end: it still contains the cone, and over-reaches by at most r/N.
    const slices = pieceRole(p) === 'point'
      ? Array.from({ length: POINT_SLICES }, (_, k): Hole => {
        const c: V3 = [p.centre[0], p.centre[1], p.centre[2]];
        const d = p.depth / POINT_SLICES;
        // A tilted point's slices run along the bit, `reach` in its parameter (tilted-point spec §4).
        if (tilted(p)) {
          const l = Math.hypot(p.bit[0], p.bit[1], p.bit[2]);
          for (let i = 0; i < 3; i += 1) c[i] = p.centre[i]! + p.bit[i]! * ((k * p.depth) / POINT_SLICES / l);
          return { ...cyl, centre: c, bit: [...p.bit], radius: p.radius * (1 - k / POINT_SLICES), depth: d, reach: d / l };
        }
        c[idx(p.axis)] += p.dir * (k * p.depth) / POINT_SLICES;
        return { ...cyl, centre: c, bit: [...p.bit], radius: p.radius * (1 - k / POINT_SLICES), depth: d, reach: d };
      })
      : [(frozen(h) ? { ...cyl, centre: [...cyl.centre], bit: [...cyl.bit] } : cyl) as Hole];
    return frozen(h) ? slices.map(freezePiece) : slices;
  });
  if (!frozen(h)) return env();
  const memo = memoOf(h);
  if (!memo.envelope) memo.envelope = Object.freeze(env());
  return memo.envelope;
}

/** Every row's holes, rows in stored order. */
export function boardHoles(board: Pick<Board, Dimension | 'holes'>): Hole[] {
  return board.holes.flatMap((r) => holeInstances(board, r));
}

/**
 * Per-hole derived geometry at the default HOLE_SEGMENTS, memoised by Hole OBJECT identity (Task 11b: a rebuild asks for
 * the same prism once per face and the same ring once per wall and face). Only a FROZEN hole is memoised — the hole, its
 * `centre` and its `bit`, its nested fields, as partGeometry's deep freeze leaves them — so a hole that could still change
 * never answers from a stale entry; any other hole, or another `n`, computes
 * fresh. A memoised result is shared, so it is returned frozen (array, planes, normals and points alike).
 */
interface HoleMemo { loop?: V3[]; prism?: Plane[]; bottom?: V3[]; rings: Map<number, V3[]>; pieces?: readonly Hole[]; envelope?: readonly Hole[]; groove?: CamGroove | null }
const holeMemo = new WeakMap<Hole, HoleMemo>();
/**
 * What touchesPrism knows of a prism built here, beside its planes: the hole's in-plane axes and centre (to try the
 * facet facing a polygon first) and the hole's bounding box — axially the caps' span (PRISM_EPS out), across ±radius,
 * which holds every facet's vertices.
 */
interface PrismInfo { u: number; v: number; cu: number; cv: number; lo: V3; hi: V3 }
const prismInfo = new WeakMap<Plane[], PrismInfo>();
function memoOf(h: Hole): HoleMemo {
  let m = holeMemo.get(h);
  if (!m) { m = { rings: new Map() }; holeMemo.set(h, m); }
  return m;
}
const frozen = (h: Hole) => Object.isFrozen(h) && Object.isFrozen(h.centre) && Object.isFrozen(h.bit) && (h.head === undefined || Object.isFrozen(h.head))
  && (h.exit === undefined || Object.isFrozen(h.exit));
const freezeRing = (r: V3[]): V3[] => { r.forEach((p) => Object.freeze(p)); return Object.freeze(r) as V3[]; };
const freezePrism = (ps: Plane[]): Plane[] => {
  ps.forEach((q) => { Object.freeze(q.n); Object.freeze(q); });
  return Object.freeze(ps) as Plane[];
};

/**
 * The ring at axial distance `t` from the entry plane: `n` points on the true circle, θ_k = 2πk/n from +u toward +v. A
 * tilted bore's ring is where its cylinder meets that face-parallel plane, an ellipse: the circle square to the bit,
 * `c + t·bit + r·w_k`, each vertex slid along the bit back onto the plane, `+ λ_k·bit` with `λ_k = −dir·(r·w_k)[a]` (the
 * bit's axial component is exactly `dir`), so the vertex stays `r` from the bit's line and the face, wall and rim share it.
 */
export function holeRing(h: Hole, t: number, n = HOLE_SEGMENTS): V3[] {
  if (n !== HOLE_SEGMENTS || !frozen(h)) return ringOf(h, t, n);
  const memo = memoOf(h);
  let r = memo.rings.get(t);
  if (!r) { r = freezeRing(ringOf(h, t, n)); memo.rings.set(t, r); }
  return r;
}
function ringOf(h: Hole, t: number, n: number): V3[] {
  // A tilted POINT piece or slice (tilted-point spec §3): `t` is the distance ALONG THE BIT (its `depth` is), each ring square
  // to it at the interpolated radius; every other tilted ring slides to the face-parallel plane at axial `t`.
  if (tilted(h) && pieceRole(h) === 'point') return tiltedRingOf(h, t / Math.hypot(h.bit[0], h.bit[1], h.bit[2]), n, false, radiusAt(h, t));
  if (tilted(h) && h.taper !== undefined) return taperedRingOf(h, t, n);
  if (tilted(h)) return tiltedRingOf(h, t, n, true);
  const { a, u, v } = frameOf(h);
  const r = h.taper !== undefined ? radiusAlong(h, t) : radiusAt(h, t);
  return Array.from({ length: n }, (_, k) => {
    const th = (2 * Math.PI * k) / n;
    const p: V3 = [h.centre[0], h.centre[1], h.centre[2]];
    p[a] += h.dir * t;
    p[u] += r * Math.cos(th);
    p[v] += r * Math.sin(th);
    return p;
  });
}

/** The cam floor window (fu 599): how far, in inches, the bolt's section may dip below or stop short of the floor and still touch it. */
export const DIP_MIN = 1e-4;
export type CamFloorCase = 'clear' | 'touching' | 'dipping' | 'past-centre';
/**
 * Where a bolt's section stands against its cam's FLOOR (floor side only: no mouth test, no clause 6). `t` is the bolt's centre
 * from the cam's mouth along the cam's axis, `δ = t + r − D`: clear `δ < −DIP_MIN`, touching `|δ| ≤ DIP_MIN`, dipping
 * `δ > DIP_MIN`; any of them with the centre line at or past the floor (`t ≥ D − DIP_MIN`) is `past-centre`.
 */
export function camFloorCase(cam: Pick<Hole, 'axis' | 'dir' | 'centre' | 'depth'>, bolt: Pick<Hole, 'centre' | 'radius'>): CamFloorCase {
  const a = idx(cam.axis);
  const t = cam.dir * (bolt.centre[a]! - cam.centre[a]!);
  const D = cam.depth;
  if (!(t < D - DIP_MIN)) return 'past-centre';
  const delta = t + bolt.radius - D;
  if (delta < -DIP_MIN) return 'clear';
  return delta <= DIP_MIN ? 'touching' : 'dipping';
}

/**
 * The intersection loop of a BOLT bore with its cam's cylinder (cam-and-bolt spec §3.3): each vertex k of the mouth ring has
 * its `b`-coordinate (the bolt's axis) moved to where the cam's wall is, `F.centre[b] − dir·√(R² − (p[c] − F.centre[c])²)`.
 * Index-aligned with `holeRing(bolt, 0, n)`, so a band from ring to loop is ruled along the bit. A pure function of the
 * bolt's geometry and `bolt.mate` (row and index are never read), memoised per frozen hole at the default `n`.
 */
export function camLoop(bolt: Hole, n = HOLE_SEGMENTS): V3[] {
  if (n !== HOLE_SEGMENTS || !frozen(bolt)) return loopOf(bolt, n);
  const memo = memoOf(bolt);
  if (!memo.loop) memo.loop = freezeRing(loopOf(bolt, n));
  return memo.loop;
}
function loopOf(bolt: Hole, n: number): V3[] {
  const F = bolt.mate!;
  const b = idx(bolt.axis);
  const c = 3 - idx(F.axis) - b;
  return ringOf(bolt, 0, n).map((p) => {
    p[b] = F.centre[b]! - bolt.dir * Math.sqrt(F.radius * F.radius - (p[c]! - F.centre[c]!) ** 2);
    return p;
  });
}

/**
 * The partner of a paired hole, rebuilt from `h.mate`: square, blind, `bit` the unit vector `dir` along its `axis`,
 * `reach = depth`, carrying its own `mate` back at `h` (role flipped). `row` is '' and `index` -1: PLACEHOLDERS, nothing that
 * reads a mate hole may use them. Not frozen, so never memoised. `camLoop(mateHole(cam))` is bit for bit `camLoop(bolt)`.
 */
export function mateHole(h: Hole): Hole {
  const m = h.mate!;
  const bit: V3 = [0, 0, 0];
  bit[idx(m.axis)] = m.dir;
  return {
    row: '', index: -1, axis: m.axis, dir: m.dir, centre: [m.centre[0], m.centre[1], m.centre[2]], radius: m.radius,
    depth: m.depth, through: false, bit, reach: m.depth,
    mate: { role: m.role === 'cam' ? 'bolt' : 'cam', axis: h.axis, dir: h.dir, centre: [h.centre[0], h.centre[1], h.centre[2]], radius: h.radius, depth: h.depth },
  };
}

/** Inches: a bolt ring vertex this close to the cam's floor plane (along the cam's axis) is ON it, never below; a groove
 *  point this close to a cam far-ring vertex IS that vertex (fu 599 ruling R2). Far below anything visible or DIP_MIN. */
export const FLOOR_SNAP = 1e-9;

/** A touching or dipping cam pair's exact points (fu 599, spec §4, §4.1). Cam F (axis `a`), bolt E (axis `b`), `c` the third. */
export interface CamGroove {
  case: 'touching' | 'dipping';
  /** E's ring indices whose generators are BELOW the floor, in ring order from the first below (wrapping). A vertex within
   *  FLOOR_SNAP of the floor plane counts as ON it (never below). Touching: []. */
  below: readonly number[];
  /** On F's TRUE cylinder at the floor plane (a crossing at an ON vertex: that generator's loop vertex, within FLOOR_SNAP of
   *  the plane): dipping, P₁ on the crossing line ENTERING `below` (the facet from ring
   *  `below[0] − 1` to `below[0]`), P₂ on the one LEAVING it (from `below[last]` to `below[last] + 1`); touching, [P, P], the
   *  extreme generator's point. Any P within FLOOR_SNAP of a far-ring vertex of F is that vertex (R2). */
  P: readonly [V3, V3];
  /** Dipping: on E's bottom plane, the crossing lines' ends Q₁ (with P₁), Q₂ (with P₂). Touching: null. */
  Q: readonly [V3, V3] | null;
  /** Dipping: E's crossing of the floor plane on its MOUTH plane (M₁ with P₁, M₂ with P₂). Touching: null. */
  M: readonly [V3, V3] | null;
  /** The loop on F's cylinder. Dipping: OPEN, P₁, then camLoop's vertices of the generators NOT below (and not a crossing
   *  vertex) walked from P₁'s side, i.e. DESCENDING ring index `below[0] − 1, …, below[last] + 1` (wrapping), then P₂.
   *  Touching: closed, n points, camLoop's with the extreme generator's vertex replaced by P. */
  loop: readonly V3[];
}

/**
 * The ONE home of a touching or dipping cam pair's exact points (fu 599): every reader (mesh, rims, drawings, diagrams,
 * voids) takes them from here, so faces sharing an edge share its numbers bit for bit. `h` a bolt or a cam; null for a
 * clear pair or an unpaired hole. Always computed FROM THE BOLT (a cam's through `mateHole`), so `camGroove(cam)` is bit
 * for bit `camGroove(bolt)`. Memoised per frozen hole at the default `n`; the result is frozen.
 *
 * Dipping: the crossing line `cᵢ` is where the facet edge (ring k → k+1) crosses the floor plane, linear interpolation on
 * that edge from its not-below vertex; the SAME `c` gives M (mouth plane), P (F's cylinder at the floor, `b` as `loopOf`)
 * and Q (E's bottom plane). A crossing vertex ON the floor (within FLOOR_SNAP) IS the crossing: M and Q are that generator's
 * mouth and bottom ring vertices and P its loop vertex (their own numbers, so the split facet's above part is degenerate,
 * never a sliver), and that loop vertex is not repeated in `loop`'s middle run.
 */
export function camGroove(h: Hole, n = HOLE_SEGMENTS): CamGroove | null {
  if (h.mate === undefined) return null;
  if (n !== HOLE_SEGMENTS || !frozen(h)) return grooveOf(h.mate.role === 'cam' ? h : mateHole(h), n);
  const memo = memoOf(h);
  if (memo.groove === undefined) {
    const g = grooveOf(h.mate.role === 'cam' ? h : mateHole(h), n);
    memo.groove = g && freezeGroove(g);
  }
  return memo.groove;
}
function freezeGroove(g: CamGroove): CamGroove {
  const pts = new Set<V3>([...g.P, ...(g.Q ?? []), ...(g.M ?? []), ...g.loop]);
  pts.forEach((p) => Object.freeze(p));
  Object.freeze(g.below); Object.freeze(g.P); Object.freeze(g.loop);
  if (g.Q) Object.freeze(g.Q);
  if (g.M) Object.freeze(g.M);
  return Object.freeze(g);
}
function grooveOf(bolt: Hole, n: number): CamGroove | null {
  const F = bolt.mate!;
  const kind = camFloorCase(F, bolt);
  if (kind !== 'touching' && kind !== 'dipping') return null;
  const a = idx(F.axis);
  const b = idx(bolt.axis);
  const c = 3 - a - b;
  const floor = F.centre[a]! + F.dir * F.depth;              // as ringOf writes the far ring's `a`, bit for bit
  const far = ringOf(mateHole(bolt), F.depth, n);
  /** R2: a point within FLOOR_SNAP of a far-ring vertex IS that vertex (a copy of its numbers). */
  const snapFar = (p: V3): V3 => {
    for (const v of far) if (Math.hypot(v[0] - p[0], v[1] - p[1], v[2] - p[2]) <= FLOOR_SNAP) return [v[0], v[1], v[2]];
    return p;
  };
  const onCylinder = (cc: number): V3 => {
    const p: V3 = [0, 0, 0];
    p[a] = floor;
    p[b] = F.centre[b]! - bolt.dir * Math.sqrt(F.radius * F.radius - (cc - F.centre[c]!) ** 2);
    p[c] = cc;
    return snapFar(p);
  };
  const mouth = ringOf(bolt, 0, n);
  const L = loopOf(bolt, n);
  // Signed past-the-floor along F's axis, snapped: within FLOOR_SNAP is ON (0).
  const s = mouth.map((p) => { const d = F.dir * (p[a]! - floor); return Math.abs(d) <= FLOOR_SNAP ? 0 : d; });
  if (kind === 'touching') {
    let ext = 0;
    for (let k = 1; k < n; k += 1) if (s[k]! > s[ext]!) ext = k;
    const P = onCylinder(mouth[ext]![c]!);
    const loop = L.map((p, k) => (k === ext ? P : p));
    return { case: 'touching', below: [], P: [P, P], Q: null, M: null, loop };
  }
  const isBelow = (k: number) => s[(k + n) % n]! > 0;
  let first = 0;
  while (!(isBelow(first) && !isBelow(first - 1))) {             // dipping: the extreme vertex is below by > DIP_MIN
    first += 1;
    if (first >= n) throw new Error('camGroove: a dipping pair with no generator below the floor');
  }
  const below: number[] = [];
  for (let k = first; isBelow(k); k += 1) {
    if (below.length >= n) throw new Error('camGroove: every generator below the floor');
    below.push(k % n);
  }
  const last = below[below.length - 1]!;
  const bottom = ringOf(bolt, bolt.depth, n);
  const bottomB = bolt.centre[b]! + bolt.dir * bolt.depth;   // as ringOf writes the bottom ring's `b`
  const mouthB = bolt.centre[b]!;
  /** The crossing on the facet from not-below vertex `j` to below vertex `i`. */
  const cross = (j: number, i: number): { P: V3; Q: V3; M: V3; at?: number } => {
    if (s[j] === 0) {
      return { P: snapFar([...L[j]!] as V3), M: [...mouth[j]!] as V3, Q: [...bottom[j]!] as V3, at: j };
    }
    const pj = mouth[j]!; const pi = mouth[i]!;
    const f = (floor - pj[a]!) / (pi[a]! - pj[a]!);
    const cc = pj[c]! + f * (pi[c]! - pj[c]!);
    const M: V3 = [0, 0, 0]; M[a] = floor; M[b] = mouthB; M[c] = cc;
    const Q: V3 = [0, 0, 0]; Q[a] = floor; Q[b] = bottomB; Q[c] = cc;
    return { P: onCylinder(cc), Q, M };
  };
  const e1 = cross((first - 1 + n) % n, first);
  const e2 = cross((last + 1) % n, last);
  const mid: V3[] = [];
  for (let k = first - 1; ; k -= 1) {
    const kk = ((k % n) + n) % n;
    if (kk === last) break;
    if (kk !== e1.at && kk !== e2.at) mid.push(L[kk]!);
  }
  return { case: 'dipping', below, P: [e1.P, e2.P], Q: [e1.Q, e2.Q], M: [e1.M, e2.M], loop: [e1.P, ...mid, e2.P] };
}

/** The radius at axial `t`: `radius` for a cylinder; a frustum piece's interpolated linearly from `radius` (t = 0) to `tip`
 *  (t = depth), each end EXACT (a cone's far ring and the bore's mouth ring are the same points). */
function radiusAt(h: Hole, t: number): number {
  if (h.tip === undefined || t === 0) return h.radius;
  if (t === h.depth) return h.tip;
  return h.radius + ((h.tip - h.radius) * t) / h.depth;
}

/** A reamed bore's radius (fu 449, tapered sockets spec §3, §4) at `s` inches ALONG THE UNIT BIT from the mouth centre: `R − k·s`.
 *  NOT clamped at the mouth: a tilted bore's slid mouth ring reaches behind the mouth centre's square disc on its uphill side
 *  (s < 0), where the reamed cone is wider than R. A straight hole's is its radius. The ONE reader of `Hole.taper`. */
export function radiusAlong(h: Pick<Hole, 'radius' | 'taper'>, s: number): number {
  return h.taper === undefined ? h.radius : h.radius - h.taper * s;
}

/**
 * The direction of a REAMED bore's generator through `p` (fu 1099 (e), reamed-entry spec §2), board-local: `b̂ − k·ρ̂` for the
 * unit bit b̂ and ρ̂ the unit radial from the axis to `p`, so `p + t·g` stays on the cone `X(σ) = c + σ·b̂ + (R − kσ)·ρ̂` for every
 * t (σ grows by t). A point on the axis, or a straight bore's, takes b̂. The slope is `radiusAlong`'s.
 */
export function coneGenerator(h: Hole, p: readonly number[]): V3 {
  const L = Math.hypot(h.bit[0], h.bit[1], h.bit[2]);
  const b: V3 = [h.bit[0] / L, h.bit[1] / L, h.bit[2] / L];
  const k = radiusAlong(h, 0) - radiusAlong(h, 1);
  const w = [0, 1, 2].map((i) => p[i]! - h.centre[i]!);
  const s = w[0]! * b[0] + w[1]! * b[1] + w[2]! * b[2];
  const r = [0, 1, 2].map((i) => w[i]! - s * b[i]!);
  const rn = Math.hypot(r[0]!, r[1]!, r[2]!);
  if (k === 0 || rn <= 1e-12) return b;
  return [b[0] - (k * r[0]!) / rn, b[1] - (k * r[1]!) / rn, b[2] - (k * r[2]!) / rn];
}

/**
 * A REAMED bore's two silhouette generators seen along `toward` (fu 449, tapered sockets spec §4), board-local, each from its
 * crossing of the mouth plane to the far face (through) or to `depth` along the bit (blind). With b̂ the unit bit the cone is
 * `X(σ) = c + σ·b̂ + (R − kσ)·ρ̂`, outward normal `ρ̂ + k·b̂` on the generator at ρ̂, a silhouette where that is square to the view
 * d: with `e = d − (d·b̂)b̂`, `cos θ = −k(b̂·d)/|e|` (`tiltedPointLines`' rule). The end crossings are linear in σ. None looking
 * down the bit, or when |cos θ| > 1. THE one home of the cone's silhouette, read by Plans and the cut-list diagram.
 */
export function coneSilhouettes(h: Hole, toward: readonly number[]): [V3, V3][] {
  const k = h.taper ?? 0;
  const L = Math.hypot(h.bit[0], h.bit[1], h.bit[2]);
  const b: V3 = [h.bit[0] / L, h.bit[1] / L, h.bit[2] / L];
  const N: V3 = [0, 0, 0]; N[frameOf(h).a] = h.dir;
  const bN = dot(b, N);
  return coneGenerators(b, k, toward).map((rho): [V3, V3] => {
    const rN = dot(rho, N);
    // (X(σ) − c)·N = q: σ·(b̂·N) + (R − kσ)(ρ̂·N) = q, so σ = (q − R·ρ̂·N) / (b̂·N − k·ρ̂·N).
    const at = (q: number) => (q - h.radius * rN) / (bN - k * rN);
    const X = (s: number): V3 => [0, 1, 2].map((i) => h.centre[i]! + s * b[i]! + (h.radius - k * s) * rho[i]!) as V3;
    return [X(at(0)), X(h.through ? at(h.reach * L * bN) : h.depth)];
  });
}

/**
 * The radial directions ρ̂ of a cone's two silhouette generators seen along `toward` (fu 449): the cone narrowing along the UNIT
 * axis `b` at slope `k` (radius `R − kσ`), outward normal `ρ̂ + k·b̂`, square to the view d where, with `e = d − (d·b̂)b̂`,
 * `cos θ = −k(b̂·d)/|e|`. None looking down the axis, or when |cos θ| > 1. THE one home of that rule: a reamed bore's
 * (`coneSilhouettes`) and a tapered tenon's (`taperedTenonSilhouettes`) generators are both its.
 */
export function coneGenerators(b: V3, k: number, toward: readonly number[]): V3[] {
  const tn = Math.hypot(toward[0]!, toward[1]!, toward[2]!);
  const d: V3 = [toward[0]! / tn, toward[1]! / tn, toward[2]! / tn];
  const db = dot(b, d);
  const e: V3 = [d[0] - db * b[0], d[1] - db * b[1], d[2] - db * b[2]];
  const en = Math.hypot(e[0], e[1], e[2]);
  const co = en <= 1e-12 ? Infinity : (-k * db) / en;
  if (!(Math.abs(co) <= 1)) return [];
  const w1: V3 = [e[0] / en, e[1] / en, e[2] / en];
  const w2: V3 = [b[1] * w1[2] - b[2] * w1[1], b[2] * w1[0] - b[0] * w1[2], b[0] * w1[1] - b[1] * w1[0]];
  const si = Math.sqrt(1 - co * co);
  return [1, -1].map((sg): V3 => [co * w1[0] + sg * si * w2[0], co * w1[1] + sg * si * w2[1], co * w1[2] + sg * si * w2[2]]);
}

/** A hole's widest radius (fu 449): its radius, or a TILTED reamed bore's mouth ring at its uphill extreme, `R / (1 − k·L·m)`
 *  (`taperedRingOf`'s ρ at t = 0, `m = |ŵ[a]|` at most) — the cylinder that holds the whole cone, read by the envelope and the box. */
function widest(h: Hole): number {
  if (h.taper === undefined || !tilted(h)) return h.radius;
  const { a } = frameOf(h);
  const { w1, w2 } = boreFrame(h);
  return h.radius / (1 - h.taper * Math.hypot(h.bit[0], h.bit[1], h.bit[2]) * Math.hypot(w1[a]!, w2[a]!));
}

/** A reamed bore's radius at its far end ON THE AXIS (spec §8's printed far size): the bottom disc's (blind: `depth` is along the
 *  bit), or where the axis crosses the far face (through: `reach·|bit|`). A straight hole's is its radius. */
export function farRadius(h: Hole): number {
  return radiusAlong(h, h.through ? h.reach * Math.hypot(h.bit[0], h.bit[1], h.bit[2]) : h.depth);
}

/** The smallest radius at a reamed bore's far end (spec §4's closing test): a square or blind bore's far ring is square to the
 *  bit, so it is `farRadius`; a TILTED THROUGH bore's far ring is slid to the far face and its downhill side runs farther along
 *  the bit: exactly `(R − k·L·t) / (1 + k·L·m)` there (`taperedRingOf`'s ρ at its extreme, `m = |ŵ[a]|` at most). May be ≤ 0
 *  (closed). */
export function closingRadius(h: Hole): number {
  if (h.taper === undefined || !h.through || !tilted(h)) return farRadius(h);
  const { a } = frameOf(h);
  const { w1, w2 } = boreFrame(h);
  const L = Math.hypot(h.bit[0], h.bit[1], h.bit[2]);
  const top = h.radius - h.taper * L * h.reach;
  return top <= 0 ? top : top / (1 + h.taper * L * Math.hypot(w1[a]!, w2[a]!));
}

/**
 * A TILTED REAMED bore's ring at axial `t` (fu 449, spec §4): as `tiltedRingOf`'s slid ring, but each vertex at its own radius
 * on the cone. Vertex k is `c + s·bit + ρ·ŵ` with `s = t − dir·ρ·ŵ[a]` (on the plane) and `ρ = R − k·L·s` (on the cone, `L = |bit|`,
 * `s` in the bit's own parameter): linear in ρ, so `ρ = (R − k·L·t) / (1 − k·L·dir·ŵ[a])` exactly.
 */
function taperedRingOf(h: Hole, t: number, n: number): V3[] {
  const { a } = frameOf(h);
  const { w1, w2 } = boreFrame(h);
  const c = h.centre; const m = h.bit;
  const kL = h.taper! * Math.hypot(m[0], m[1], m[2]);
  return Array.from({ length: n }, (_, j) => {
    const th = (2 * Math.PI * j) / n;
    const co = Math.cos(th); const si = Math.sin(th);
    const w: V3 = [co * w1[0] + si * w2[0], co * w1[1] + si * w2[1], co * w1[2] + si * w2[2]];
    const rho = (h.radius - kL * t) / (1 - kL * h.dir * w[a]!);
    const s = t - h.dir * rho * w[a]!;
    return [c[0] + s * m[0] + rho * w[0], c[1] + s * m[1] + rho * w[1], c[2] + s * m[2] + rho * w[2]];
  });
}

/** A tilted bore's ring: slid to the face-parallel plane at axial `t` (`slide`), or the circle square to the bit at `t`. */
function tiltedRingOf(h: Hole, t: number, n: number, slide: boolean, r = h.radius): V3[] {
  const { a } = frameOf(h);
  const { w1, w2 } = boreFrame(h);
  const c = h.centre; const m = h.bit;
  return Array.from({ length: n }, (_, k) => {
    const th = (2 * Math.PI * k) / n;
    const co = r * Math.cos(th); const si = r * Math.sin(th);
    const w: V3 = [co * w1[0] + si * w2[0], co * w1[1] + si * w2[1], co * w1[2] + si * w2[2]];
    const s = t + (slide ? -h.dir * w[a]! : 0);
    return [c[0] + s * m[0] + w[0], c[1] + s * m[1] + w[1], c[2] + s * m[2] + w[2]];
  });
}

/**
 * A blind bore's bottom ring, the circle square to the bit at the bottom disc's centre (`reach` along the bit, `depth`
 * from the mouth centre). A square hole's IS `holeRing(h, h.depth)`, the same array. Memoised in its own slot.
 */
export function holeBottom(h: Hole, n = HOLE_SEGMENTS): V3[] {
  if (!tilted(h)) return holeRing(h, h.depth, n);
  // A reamed bore's bottom disc (fu 449) is at the cone's radius there; `depth` runs along the bit.
  const r = radiusAlong(h, h.depth);
  if (n !== HOLE_SEGMENTS || !frozen(h)) return tiltedRingOf(h, h.reach, n, false, r);
  const memo = memoOf(h);
  if (!memo.bottom) memo.bottom = freezeRing(tiltedRingOf(h, h.reach, n, false, r));
  return memo.bottom;
}

/**
 * The rendered cylinder as half-spaces whose kept sides are its inside: one per side facet (facet k between ring vertices
 * k and k+1, at distance r·cos(π/n) from the axis), then the entry cap, then the bottom cap — each cap pushed OUT by
 * PRISM_EPS (see there). A tilted bore's facets are parallel to its bit (facet k still between ring vertices k and k+1);
 * its entry cap is the face plane, its far cap the exit face (through) or the bottom disc's plane, square to the bit.
 */
export function holePrism(h: Hole, n = HOLE_SEGMENTS): Plane[] {
  if (n !== HOLE_SEGMENTS || !frozen(h)) return prismOf(h, n);
  const memo = memoOf(h);
  if (!memo.prism) memo.prism = freezePrism(prismOf(h, n));
  return memo.prism;
}
function prismOf(h: Hole, n: number): Plane[] {
  if (tilted(h)) return tiltedPrismOf(h, n);
  const { a, u, v } = frameOf(h);
  const out: Plane[] = [];
  const ax: V3 = [0, 0, 0];
  ax[a] = h.dir;
  if (h.tip !== undefined || h.taper !== undefined) return frustumPrismOf(h, n, out, ax);
  const inner = h.radius * Math.cos(Math.PI / n);
  for (let k = 0; k < n; k += 1) {
    const phi = (2 * Math.PI * (k + 0.5)) / n;
    const radial: V3 = [0, 0, 0];
    radial[u] = Math.cos(phi);
    radial[v] = Math.sin(phi);
    out.push({ n: [-radial[0], -radial[1], -radial[2]], d: inner + dot(radial, h.centre) });
  }
  out.push({ n: ax, d: -h.dir * h.centre[a] + PRISM_EPS });                                         // t ≥ -ε
  out.push({ n: [-ax[0], -ax[1], -ax[2]], d: h.dir * h.centre[a] + h.depth + PRISM_EPS });          // t ≤ depth + ε
  const lo: V3 = [h.centre[0] - h.radius, h.centre[1] - h.radius, h.centre[2] - h.radius];
  const hi: V3 = [h.centre[0] + h.radius, h.centre[1] + h.radius, h.centre[2] + h.radius];
  const end = h.centre[a] + h.dir * h.depth;
  lo[a] = Math.min(h.centre[a], end) - PRISM_EPS;
  hi[a] = Math.max(h.centre[a], end) + PRISM_EPS;
  prismInfo.set(out, { u, v, cu: h.centre[u], cv: h.centre[v], lo, hi });
  return out;
}
/**
 * A frustum piece's prism (a countersink's head): facet k the plane through ring vertices k and k+1 at the mouth (radius
 * R) and at the far end (radius `tip`), so the polygon is inscribed in the true cone as a cylinder's is in its circle —
 * inside means `s ≤ cos(π/n)·ρ(t)` with `s` the radial offset and ρ the interpolated radius, normalised to a unit normal.
 * The caps as a cylinder's. The box is ±max(R, tip) across, widened by what a facet gains over the caps' ε, so it holds
 * every vertex of the polytope (the mouth ring included).
 */
function frustumPrismOf(h: Hole, n: number, out: Plane[], ax: V3): Plane[] {
  const { a, u, v } = frameOf(h);
  const c = Math.cos(Math.PI / n);
  // A reamed bore (fu 449): its own slope, the far radius derived; a countersink piece's from its `tip`.
  const slope = h.taper !== undefined ? -h.taper : (h.tip! - h.radius) / h.depth;   // dρ/dt
  const far = h.tip ?? radiusAlong(h, h.depth);
  const m = Math.hypot(1, c * slope);
  for (let k = 0; k < n; k += 1) {
    const phi = (2 * Math.PI * (k + 0.5)) / n;
    const radial: V3 = [0, 0, 0];
    radial[u] = Math.cos(phi);
    radial[v] = Math.sin(phi);
    // c·R + c·slope·t − s ≥ 0, with t = dir·(x_a − c_a) and s = radial·(x − centre).
    const nv: V3 = [-radial[0], -radial[1], -radial[2]];
    nv[a] += c * slope * h.dir;
    const d = c * h.radius + dot(radial, h.centre) - c * slope * h.dir * h.centre[a];
    out.push({ n: [nv[0] / m, nv[1] / m, nv[2] / m], d: d / m });
  }
  out.push({ n: ax, d: -h.dir * h.centre[a] + PRISM_EPS });                                         // t ≥ -ε
  out.push({ n: [-ax[0], -ax[1], -ax[2]], d: h.dir * h.centre[a] + h.depth + PRISM_EPS });          // t ≤ depth + ε
  const w = Math.max(h.radius, far) + Math.abs(slope) * PRISM_EPS;
  const lo: V3 = [h.centre[0] - w, h.centre[1] - w, h.centre[2] - w];
  const hi: V3 = [h.centre[0] + w, h.centre[1] + w, h.centre[2] + w];
  const end = h.centre[a] + h.dir * h.depth;
  lo[a] = Math.min(h.centre[a], end) - PRISM_EPS;
  hi[a] = Math.max(h.centre[a], end) + PRISM_EPS;
  prismInfo.set(out, { u, v, cu: h.centre[u], cv: h.centre[v], lo, hi });
  return out;
}

function tiltedPrismOf(h: Hole, n: number): Plane[] {
  const { a, u, v } = frameOf(h);
  const { b, w1, w2 } = boreFrame(h);
  const out: Plane[] = [];
  const inner = h.radius * Math.cos(Math.PI / n);
  // A tilted frustum (a point piece, tilted-point spec §3): facet k through ring vertices k and k+1 at the base (radius R)
  // and at the far end (`tip`), as `frustumPrismOf` along the unit bit: c·R + c·slope·t − s ≥ 0, t = b·(x − centre).
  const c = Math.cos(Math.PI / n);
  // A reamed bore (fu 449): its own slope along the unit bit (`t` here is along it already).
  const slope = h.taper !== undefined ? -h.taper : h.tip === undefined ? 0 : (h.tip - h.radius) / h.depth;
  const m = Math.hypot(1, c * slope);
  for (let k = 0; k < n; k += 1) {
    const phi = (2 * Math.PI * (k + 0.5)) / n;
    const co = Math.cos(phi); const si = Math.sin(phi);
    const radial: V3 = [co * w1[0] + si * w2[0], co * w1[1] + si * w2[1], co * w1[2] + si * w2[2]];
    if (slope === 0) { out.push({ n: [-radial[0], -radial[1], -radial[2]], d: inner + dot(radial, h.centre) }); continue; }
    const nv: V3 = [-radial[0] + c * slope * b[0], -radial[1] + c * slope * b[1], -radial[2] + c * slope * b[2]];
    const d = c * h.radius + dot(radial, h.centre) - c * slope * dot(b, h.centre);
    out.push({ n: [nv[0] / m, nv[1] / m, nv[2] / m], d: d / m });
  }
  const ax: V3 = [0, 0, 0];
  ax[a] = h.dir;
  // A point piece or slice starts square to the bit (along the bit ≥ -ε); every other tilted bore at the face plane.
  if (pieceRole(h) === 'point') out.push({ n: [b[0], b[1], b[2]], d: -dot(b, h.centre) + PRISM_EPS });
  else out.push({ n: ax, d: -h.dir * h.centre[a] + PRISM_EPS });                                    // t ≥ -ε
  if (h.through) out.push({ n: [-ax[0], -ax[1], -ax[2]], d: h.dir * h.centre[a] + h.reach + PRISM_EPS });
  else out.push({ n: [-b[0], -b[1], -b[2]], d: dot(b, h.centre) + h.depth + PRISM_EPS });           // along the bit ≤ depth + ε
  // The true cylinder's box holds every facet vertex (they lie on it); a cap pushed ε out moves a vertex ε·|bit_i| ≤ ε.
  const { lo, hi } = tiltedBox(h);
  const grow = PRISM_EPS * (1 + Math.abs(slope));
  for (let i = 0; i < 3; i += 1) { lo[i] -= grow; hi[i] += grow; }
  prismInfo.set(out, { u, v, cu: h.centre[u], cv: h.centre[v], lo, hi });
  return out;
}

/** Keep the part of a convex planar polygon where n·x + d ≥ 0 (Sutherland–Hodgman). A vertex within HOLE_EPS of the
 *  plane is ON it and kept. Fewer than three points: []. Returns the SAME array when nothing is cut away. */
export function clipPolygon(verts: V3[], h: Plane): V3[] {
  return clipScalar(verts, h.n[0], h.n[1], h.n[2], h.d);
}

/**
 * clipPolygon on a plane given as four numbers (chunk c1: minusCover's planes need no Plane object). Each vertex's side is
 * `n0 * p[0] + n1 * p[1] + n2 * p[2] + d` — the expression clipPolygon always used, so the same float every time it is
 * evaluated: the first pass stops at the first vertex cut away (all kept: the same array back), and the second evaluates
 * each vertex's side again rather than keeping an array of them (Task 11b's `gs`; recomputing gives the same numbers).
 */
function clipScalar(verts: V3[], n0: number, n1: number, n2: number, d: number): V3[] {
  const len = verts.length;
  let kept = true;
  for (let i = 0; i < len; i += 1) {
    const p = verts[i]!;
    if (!(n0 * p[0] + n1 * p[1] + n2 * p[2] + d >= -HOLE_EPS)) { kept = false; break; }
  }
  if (kept) return verts;
  const out: V3[] = [];
  const p0 = verts[0]!;
  let a = p0;
  let ga = n0 * a[0] + n1 * a[1] + n2 * a[2] + d;
  for (let i = 0; i < len; i += 1) {
    const b = i + 1 < len ? verts[i + 1]! : p0;
    const gb = n0 * b[0] + n1 * b[1] + n2 * b[2] + d;
    if (ga >= -HOLE_EPS) out.push(a);
    if ((ga > HOLE_EPS && gb < -HOLE_EPS) || (ga < -HOLE_EPS && gb > HOLE_EPS)) {
      const t = ga / (ga - gb);
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]);
    }
    a = b;
    ga = gb;
  }
  return out.length >= 3 ? out : [];
}

/**
 * The planes that can change ANY convex polygon whose vertices are among `verts` or on segments between them, when it is
 * clipped by `planes` in turn (clipPolygon) — or null when such a polygon always clips to nothing (Task 11b: one answer
 * for all of a hole's wall quads and its bottom, per body). Clipping by the returned planes, in order, gives exactly
 * what clipping by all of them gives:
 * - a plane keeping every vertex within -HOLE_EPS / 2 keeps every point between them within -HOLE_EPS / 2 too (up to
 *   rounding, far below the margin), inside clipPolygon's -HOLE_EPS band, so clipPolygon returns such a polygon
 *   unchanged — it is left out;
 * - a plane with every vertex beyond -2·HOLE_EPS has every such point beyond -HOLE_EPS, where clipPolygon keeps nothing
 *   (and stops) — null.
 */
export function clipPlan(planes: readonly Plane[], verts: readonly V3[]): Plane[] | null {
  const out: Plane[] = [];
  for (const q of planes) {
    let allOut = true;
    let allIn = true;
    for (const p of verts) {
      const g = dot(q.n, p) + q.d;
      if (!(g >= -HOLE_EPS / 2)) allIn = false;
      if (!(g < -2 * HOLE_EPS)) allOut = false;
    }
    if (allOut) return null;
    if (!allIn) out.push(q);
  }
  return out;
}

const flipPlane = (h: Plane): Plane => ({ n: [-h.n[0], -h.n[1], -h.n[2]], d: -h.d });

/** Twice-area > this: a piece thinner than a sliver is no piece (bodies.ts' SLIVER, squared). */
const MIN_AREA = 1e-12;
function twiceArea(p: V3[]): number {
  // Chunk c1: the same expressions as before (e = p[i] − p[0], f = p[i+1] − p[0], x += e1·f2 − e2·f1, …), as scalars.
  let x = 0; let y = 0; let z = 0;
  const q = p[0]!;
  const q0 = q[0], q1 = q[1], q2 = q[2];
  for (let i = 1; i + 1 < p.length; i += 1) {
    const a = p[i]!, b = p[i + 1]!;
    const e0 = a[0] - q0, e1 = a[1] - q1, e2 = a[2] - q2;
    const f0 = b[0] - q0, f1 = b[1] - q1, f2 = b[2] - q2;
    x += e1 * f2 - e2 * f1; y += e2 * f0 - e0 * f2; z += e0 * f1 - e1 * f0;
  }
  return Math.hypot(x, y, z);
}

/** True when the hole reaches into the polygon: their bounding boxes meet (closed, HOLE_EPS), and no plane of the
 *  prism has the whole polygon on or outside it. */
export function holeTouches(h: Hole, poly: V3[]): boolean {
  return touchesPrism(holePrism(h), poly);
}
/** `touchesPrism` for any convex prism built in holePrism's form (side planes, then the two caps, kept sides inside): a
 *  mortise's (mortises.ts `mortisePrism`, apron tenons spec §5.2). */
export function prismTouches(prism: Plane[], poly: V3[]): boolean {
  return touchesPrism(prism, poly);
}
/**
 * The prism-touch test (Task 11b). First a bounding-box reject for a prism built here (ruling R10): a polygon whose box
 * misses the hole's by more than HOLE_EPS is untouched. The plane test alone over-reports — a long face beside a hole
 * but clear of it is on the inside of every single plane — and such a face used to be split for nothing (ruling R10
 * accepts the new, unsplit triangulation there; the covered area is the same). Then the separating-plane test, whose
 * answer does not depend on the order the planes are tried in, so the likeliest separators go first: the caps
 * (holePrism puts them last), then the facet facing the polygon's centroid, then the rest.
 */
function touchesPrism(prism: Plane[], poly: V3[]): boolean {
  const m = prism.length;
  const info = prismInfo.get(prism);
  if (info) {
    for (let i = 0; i < 3; i += 1) {
      let min = Infinity; let max = -Infinity;
      for (const p of poly) { if (p[i]! < min) min = p[i]!; if (p[i]! > max) max = p[i]!; }
      if (min > info.hi[i]! + HOLE_EPS || max < info.lo[i]! - HOLE_EPS) return false;
    }
  }
  if (m >= 2 && (separates(prism[m - 1]!, poly) || separates(prism[m - 2]!, poly))) return false;
  let best = -1;
  if (info) {
    const { u, v } = info;
    let cu = 0; let cv = 0;
    for (const p of poly) { cu += p[u]!; cv += p[v]!; }
    const th = Math.atan2(cv / poly.length - info.cv, cu / poly.length - info.cu);
    const k = Math.floor(((th < 0 ? th + 2 * Math.PI : th) * (m - 2)) / (2 * Math.PI));
    best = k >= 0 && k < m - 2 ? k : -1;
  }
  if (best >= 0 && separates(prism[best]!, poly)) return false;
  for (let i = 0; i < m - 2; i += 1) if (i !== best && separates(prism[i]!, poly)) return false;
  // Exact (fu 878 G-c): no single plane of the prism separates, yet a convex polygon can still miss it (a miter face 0.05"
  // beside a bore, at an angle to every facet). Its part inside every plane is then empty. Over-reported, such a face took
  // the hole path (split, or fanned) and left its neighbours' edges unmatched: 52 open edges on R7's mitered part.
  let rest = poly;
  for (const q of prism) { rest = clipPolygon(rest, q); if (!rest.length) return false; }
  return true;
}
function separates(q: Plane, poly: V3[]): boolean {
  for (const p of poly) if (!(dot(q.n, p) + q.d <= HOLE_EPS)) return false;
  return true;
}

/**
 * A convex planar polygon minus a convex prism, as DISJOINT convex pieces: piece i is the polygon outside plane i and
 * inside planes 0…i-1. A polygon the prism misses comes back whole (the same array). The fallback split (spec §3.2,
 * amended): it leaves T-junctions where a piece's edge passes ring vertices, so a face whose rings sit strictly inside
 * it is triangulated with them as holes instead (grainTiling's faceTriangles).
 */
export function minusPrism(poly: V3[], prism: Plane[]): V3[][] {
  if (!touchesPrism(prism, poly)) return [poly];
  const out: V3[][] = [];
  let rest = poly;
  for (const q of prism) {
    const outside = clipPolygon(rest, flipPlane(q));
    if (outside.length && twiceArea(outside) > MIN_AREA) out.push(outside);
    rest = clipPolygon(rest, q);
    if (!rest.length) break;
  }
  return out;
}

/**
 * The part of a convex planar polygon INSIDE a convex prism (every plane's kept side), or null when none of it is (or only a
 * sliver under MIN_AREA): `minusPrism`'s complement, the same planes in the same order, so the two meet along the same cuts.
 * The section cap's plug pieces (fu 1100 (a), `section.ts`).
 */
export function insidePrism(poly: V3[], prism: Plane[]): V3[] | null {
  if (!touchesPrism(prism, poly)) return null;
  let rest = poly;
  for (const q of prism) {
    rest = clipPolygon(rest, q);
    if (!rest.length) return null;
  }
  return twiceArea(rest) > MIN_AREA ? rest : null;
}

/**
 * A convex planar polygon minus a convex COPLANAR polygon `cover` (the face normal `n` is shared), as disjoint convex
 * pieces: piece i is the polygon outside cover edge i and inside edges 0…i-1, a piece under MIN_AREA dropped (an edge
 * the two share would otherwise leave an on-the-line sliver). A polygon the cover does not overlap comes back as the
 * same array, alone. Each edge's inside is decided by the cover's centroid, not its winding (a seam's cover faces the
 * other way). Ruling R11's seam faces (grainTiling's bodyMesh).
 */
export function minusCover(poly: V3[], n: V3, cover: readonly V3[]): V3[][] {
  // Chunk c1: scalars throughout, the same expressions in the same order (the centroid a sum from 0 then a division; m
  // = n × e, divided by its hypot, flipped toward the centroid by dot's left-to-right sum; d = −(m·a)); the flipped plane
  // is (−m, −d), the numbers flipPlane gave.
  const k = cover.length;
  let c0 = 0, c1 = 0, c2 = 0;
  for (let j = 0; j < k; j += 1) c0 += cover[j]![0];
  for (let j = 0; j < k; j += 1) c1 += cover[j]![1];
  for (let j = 0; j < k; j += 1) c2 += cover[j]![2];
  c0 /= k; c1 /= k; c2 /= k;
  const n0 = n[0], n1 = n[1], n2 = n[2];
  const out: V3[][] = [];
  let rest = poly;
  for (let i = 0; i < k; i += 1) {
    const a = cover[i]!;
    const b = cover[(i + 1) % k]!;
    const e0 = b[0] - a[0], e1 = b[1] - a[1], e2 = b[2] - a[2];
    let m0 = n1 * e2 - n2 * e1, m1 = n2 * e0 - n0 * e2, m2 = n0 * e1 - n1 * e0;
    const l = Math.hypot(m0, m1, m2);
    if (!(l > 0)) continue;
    m0 /= l; m1 /= l; m2 /= l;
    if (m0 * (c0 - a[0]) + m1 * (c1 - a[1]) + m2 * (c2 - a[2]) < 0) { m0 = -m0; m1 = -m1; m2 = -m2; }
    const d = -(m0 * a[0] + m1 * a[1] + m2 * a[2]);
    const outside = clipScalar(rest, -m0, -m1, -m2, -d);
    if (outside === rest) return out.length ? [...out, rest] : [poly];
    if (outside.length && twiceArea(outside) > MIN_AREA) out.push(outside);
    rest = clipScalar(rest, m0, m1, m2, d);
    if (!rest.length) return out;
  }
  return out;
}

/** The face's axial distance from the hole's entry plane when the face is perpendicular to the axis, else null. Faces
 *  square to the FACE axis: a tilted bore's rings lie on face-parallel planes too (holeRing), so it holds for them. */
export function axialOffset(h: Hole, face: { n: V3; verts: V3[] }): number | null {
  const { a } = frameOf(h);
  if (Math.abs(Math.abs(face.n[a]) - 1) > HOLE_EPS) return null;
  return h.dir * (face.verts[0]![a] - h.centre[a]);
}

/** Every ring vertex strictly inside the convex polygon (by more than HOLE_EPS from each edge). */
export function ringInside(poly: V3[], n: V3, ring: V3[]): boolean {
  const c: V3 = [0, 1, 2].map((k) => poly.reduce((s, p) => s + p[k]!, 0) / poly.length) as V3;
  return poly.every((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    const e: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    let m: V3 = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]];
    const l = Math.hypot(...m);
    m = [m[0] / l, m[1] / l, m[2] / l];
    if (dot(m, [c[0] - a[0], c[1] - a[1], c[2] - a[2]]) < 0) m = [-m[0], -m[1], -m[2]];
    // dot(m, p - a), written out: it runs for every ring vertex against every edge (Task 11b), the same arithmetic.
    for (const p of ring) if (!(m[0] * (p[0] - a[0]) + m[1] * (p[1] - a[1]) + m[2] * (p[2] - a[2]) > HOLE_EPS)) return false;
    return true;
  });
}

/** A convex body's faces as inside half-spaces (closed): the wall and bottom are clipped to the stock with these. */
export function bodyPlanes(faces: readonly { n: V3; verts: V3[] }[]): Plane[] {
  // A frozen face list (partGeometry's bodies) is asked for once per hole of the part: memoised by identity, frozen.
  if (!Object.isFrozen(faces)) return planesOf(faces);
  let ps = planesMemo.get(faces);
  if (!ps) { ps = freezePrism(planesOf(faces)); planesMemo.set(faces, ps); }
  return ps;
}
const planesMemo = new WeakMap<readonly unknown[], Plane[]>();
function planesOf(faces: readonly { n: V3; verts: V3[] }[]): Plane[] {
  return faces.map((f) => ({ n: [-f.n[0], -f.n[1], -f.n[2]], d: dot(f.n, f.verts[0]!) }));
}

/** Rim segments (spec §3.3, amended): the entry ring, and the ring at the far end — the exit rim of a through hole, the
 *  bottom crease of a blind one (a tilted bore's bottom disc, square to the bit). Closed loops. A whole headed hole: every
 *  piece's rims (a counterbore's step adds the annulus' two rings), a countersink's cone/bore junction ring once. An exit
 *  (fu 572) appends its mouth ring on the far face and its step's outer ring; the bore's far ring is the step's inner one.
 *  Fu 577 (1): a head's far ring is clamped to the hole's depth, so on a faulted row (a head outrunning the part, or two
 *  heads meeting) no rim lies outside the stock on the face axis. */
export function holeRims(h: Hole): [V3, V3][] {
  if (h.point !== undefined && !h.head && !tilted(h)) {
    // Pointed bottoms spec §7: the mouth and the crease where the wall meets the cone; no ring at the apex. A tilted
    // pointed hole's rims are its flat ones below (the mouth and the bottom disc's ring; tilted-point spec §3).
    return [holeRing(h, 0), holeRing(h, h.depth)].flatMap((r) => r.map((p, i) => [p, r[(i + 1) % r.length]!] as [V3, V3]));
  }
  const meet = headsMeet(h);
  if (meet) {
    // Heads that meet (fu 1091): the union's rings only, never a piece's end inside the other's air.
    const { entry, exit, junction } = headsMeetRings(meet);
    return [entry, exit, ...junction].flatMap(closedSegs);
  }
  if (h.head) {
    // Every piece's rims; a countersink's cone ends on the bore's mouth ring (the same points), drawn once.
    // A bore piece with no length (a through head that outruns the part: a kept too-deep fault) is air: no rings (inv 16).
    // A point piece adds no rim: the bore's far ring is its crease (pointed bottoms spec §7).
    const ps = holePieces(h);
    const head = ps.find((p) => pieceRole(p) === 'head')!;
    const bore = ps.find((p) => pieceRole(p) === 'bore')!;
    const exit = ps.find((p) => pieceRole(p) === 'exit');
    const bored = bore.depth > HOLE_EPS;
    // Math.min returns head.depth itself on a clean row: the junction ring stays the bore's mouth ring, exactly.
    const headFar = holeRing(head, Math.min(head.depth, h.depth));
    const loops = head.tip !== undefined ? [holeRing(head, 0), headFar, ...(bored ? [holeRing(bore, bore.depth)] : [])]
      : [holeRing(head, 0), headFar, ...(bored ? [holeRing(bore, 0), holeRing(bore, bore.depth)] : [])];
    if (exit) loops.push(holeRing(exit, 0), holeRing(exit, Math.min(exit.depth, h.depth)));
    return loops.flatMap((r) => r.map((p, i) => [p, r[(i + 1) % r.length]!] as [V3, V3]));
  }
  const groove = camGroove(h);
  if (groove) return [...closedSegs(holeRing(h, 0)), ...camGrooveRims(h, groove)];
  // A bolt's far loop is the cam's wall, not its bottom ring (cam-and-bolt spec §3.3).
  if (h.mate?.role === 'cam') return [holeRing(h, 0), camLoop(h)].flatMap((r) => r.map((p, i) => [p, r[(i + 1) % r.length]!] as [V3, V3]));
  const far = !tilted(h) ? holeRing(h, h.depth) : h.through ? holeRing(h, h.reach) : holeBottom(h);
  return [holeRing(h, 0), far].flatMap((r) => r.map((p, i) => [p, r[(i + 1) % r.length]!] as [V3, V3]));
}

const closedSegs = (r: readonly V3[]): [V3, V3][] => r.map((p, i) => [p, r[(i + 1) % r.length]!] as [V3, V3]);
const openSegs = (r: readonly V3[]): [V3, V3][] => r.slice(1).map((p, i) => [r[i]!, p] as [V3, V3]);

/**
 * Rims of a touching or dipping cam pair BEYOND the mouth ring (fu 599, spec §5.2, §5.3, inv 16: every line sits on a crease the mesh
 * draws), at `n` segments (the viewport's HOLE_SEGMENTS, or the drawing's; `g` must be `camGroove(h, n)`). Each
 * shared crease is drawn ONCE, by the BOLT: its mouth ring, the loop (closed for a touching pair, the open `P₁ … P₂`
 * polyline for a dipping one), the slot lines `P₁Q₁` and `P₂Q₂`, the bottom ring's below-floor part `Q₁ … Q₂` and the chord
 * `Q₁Q₂` (the floor notch's edges all belong to the bolt). The CAM draws its mouth ring and its far ring: with P inserted
 * (touching, or none when P is a ring vertex, R2), or with P₁, P₂ inserted and the window's run left out (dipping). Every
 * endpoint is a `camGroove` point or a ring vertex, by identity of numbers; nothing is re-derived. No line along M→P: the
 * crossing facet is one flat polygon (R9).
 */
export function camGrooveRims(h: Hole, g: CamGroove, n = HOLE_SEGMENTS): [V3, V3][] {
  if (h.mate!.role === 'cam') {
    if (g.case === 'touching') return closedSegs(g.loop);
    const [Q1, Q2] = g.Q!;
    const bottom = holeRing(h, h.depth, n);
    const run: V3[] = [Q1, ...g.below.map((k) => bottom[k]!), Q2];
    return [...openSegs(g.loop), [g.P[0], Q1], [g.P[1], Q2], ...openSegs(run), [Q1, Q2]];
  }
  const run = camFloorRun(h, g, n);
  return g.case === 'touching' ? closedSegs(run) : openSegs(run);
}

/**
 * The CAM's far ring as the groove leaves it (fu 599), at `n` segments (`g` must be `camGroove(cam, n)`): touching, the
 * closed ring with P in its place between the far-ring vertices it falls between (the ring itself when P IS a vertex, R2);
 * dipping, the OPEN run `[P, …kept far-ring vertices…, P]` round the side away from the window (the window's run left
 * out). The ONE ordering: the cam's rims (`camGrooveRims`) draw it, its X-ray floor cap (`holeVoid`) closes it through
 * the notch. Ordered by angle about the cam's axis, measured from the bolt's side (φ = 0 there).
 */
export function camFloorRun(h: Hole, g: CamGroove, n = HOLE_SEGMENTS): V3[] {
  const bolt = mateHole(h);
  const F = h;
  const b = idx(bolt.axis);
  const c = 3 - idx(F.axis) - b;
  const phi = (p: readonly number[]) => Math.atan2(p[c]! - F.centre[c]!, -bolt.dir * (p[b]! - F.centre[b]!));
  const eq = (p: V3, q: V3) => p[0] === q[0] && p[1] === q[1] && p[2] === q[2];
  const ring = holeRing(h, h.depth, n);
  const ps = g.case === 'touching' ? [g.P[0]] : [g.P[0], g.P[1]];
  const rest = ring.filter((v) => !ps.some((p) => eq(p, v)));
  if (g.case === 'touching') {
    if (rest.length === ring.length) {                         // P is no ring vertex: insert it at its angle
      return [...rest, g.P[0]].sort((p, q) => phi(p) - phi(q));
    }
    return ring;
  }
  const f1 = phi(g.P[0]); const f2 = phi(g.P[1]);
  const lo = Math.min(f1, f2); const hi = Math.max(f1, f2);
  const hiP = f1 >= f2 ? g.P[0] : g.P[1]; const loP = f1 >= f2 ? g.P[1] : g.P[0];
  const key = (p: V3) => { const k = phi(p) - hi; return k < 0 ? k + 2 * Math.PI : k; };
  const kept = rest.filter((v) => { const f = phi(v); return !(f > lo && f < hi); }).sort((p, q) => key(p) - key(q));
  return [hiP, ...kept, loP];
}

/** The bore's board-local box (joinery-holes spec §3.3): mouth to bottom along `axis`, centre ± radius across. Not clipped
 *  to the board; a through hole spans its whole dimension. A tilted bore's is its true cylinder's box (tiltedBox). */
export function holeRegion(h: Hole): Region {
  if (multi(h)) return headedRegion(h);
  const out = {} as Region;
  if (tilted(h)) {
    const { lo, hi } = tiltedBox(h);
    DIMENSION_ORDER.forEach((d, i) => { out[d] = [lo[i]!, hi[i]!]; });
    return out;
  }
  const { a } = frameOf(h);
  DIMENSION_ORDER.forEach((d, i) => {
    out[d] = i === a
      ? [Math.min(h.centre[a], h.centre[a] + h.dir * h.depth), Math.max(h.centre[a], h.centre[a] + h.dir * h.depth)]
      : [h.centre[i]! - h.radius, h.centre[i]! + h.radius];
  });
  return out;
}

/** A headed hole's box: the box of its pieces' boxes (±R across over the full depth). A reject test's box, conservative. */
function headedRegion(h: Hole): Region {
  const boxes = holePieces(h).map(holeRegion);
  const out = {} as Region;
  for (const d of DIMENSION_ORDER) {
    out[d] = [Math.min(...boxes.map((b) => b[d][0])), Math.max(...boxes.map((b) => b[d][1]))];
  }
  return out;
}

/** The hole's bounding box overlaps the region (closed). Conservative: it decides only whether a body leaves the box path.
 *  A headed hole's box is its pieces' (headedRegion). */
export function holeTouchesBox(h: Hole, r: Region): boolean {
  if (multi(h)) {
    const box = headedRegion(h);
    return DIMENSION_ORDER.every((d) => box[d][0] <= r[d][1] + HOLE_EPS && box[d][1] >= r[d][0] - HOLE_EPS);
  }
  if (tilted(h)) {
    const { lo, hi } = tiltedBox(h);
    return DIMENSION_ORDER.every((d, i) => lo[i]! <= r[d][1] + HOLE_EPS && hi[i]! >= r[d][0] - HOLE_EPS);
  }
  const { a } = frameOf(h);
  return DIMENSION_ORDER.every((d, i) => {
    const [lo, hi] = i === a
      ? [Math.min(h.centre[a], h.centre[a] + h.dir * h.depth), Math.max(h.centre[a], h.centre[a] + h.dir * h.depth)]
      : [h.centre[i]! - h.radius, h.centre[i]! + h.radius];
    return lo <= r[d][1] + HOLE_EPS && hi >= r[d][0] - HOLE_EPS;
  });
}

/** The mouth is air (spec §3.5, amended): within the radius (open: the rim is stock) and between the caps (closed). A
 *  frustum piece by its interpolated radius; a whole headed hole when inside ANY piece (exact). */
export function insideHole(h: Hole, p: V3): boolean {
  if (multi(h)) return holePieces(h).some((q) => insideHole(q, p));
  if (tilted(h)) return insideTilted(h, p);
  const { a, u, v } = frameOf(h);
  const t = h.dir * (p[a] - h.centre[a]);
  const r = h.taper !== undefined ? radiusAlong(h, Math.min(t, h.depth)) : h.tip === undefined ? h.radius : radiusAt(h, Math.min(Math.max(t, 0), h.depth));
  return t >= -HOLE_EPS && t <= h.depth + HOLE_EPS && Math.hypot(p[u] - h.centre[u], p[v] - h.centre[v]) < r - HOLE_EPS;
}

/** A tilted bore: past the entry plane, short of the far cap (the exit plane, or the bottom disc along the bit), and less
 *  than the radius from the bit's line — perpendicular distance, the line through the mouth centre. */
function insideTilted(h: Hole, p: V3): boolean {
  const { a } = frameOf(h);
  const q: V3 = [p[0] - h.centre[0], p[1] - h.centre[1], p[2] - h.centre[2]];
  const t = h.dir * q[a]!;
  const mm2 = dot(h.bit, h.bit);
  const along = dot(q, h.bit);
  // A point piece or slice starts square to the bit (tilted-point spec §3); a frustum by its interpolated radius.
  if (pieceRole(h) === 'point' ? along / Math.sqrt(mm2) < -HOLE_EPS : t < -HOLE_EPS) return false;
  if (h.through ? t > h.reach + HOLE_EPS : along / Math.sqrt(mm2) > h.depth + HOLE_EPS) return false;
  const s = along / mm2;
  const r = h.taper !== undefined ? radiusAlong(h, along / Math.sqrt(mm2))
    : h.tip === undefined ? h.radius : radiusAt(h, Math.min(Math.max(along / Math.sqrt(mm2), 0), h.depth));
  return Math.hypot(q[0] - s * h.bit[0], q[1] - s * h.bit[1], q[2] - s * h.bit[2]) < r - HOLE_EPS;
}
