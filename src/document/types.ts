// Type-only: links.ts's table classifies Board's fields, and Shape/ShapedBoard derive from it.
import type { OwnField, SharedField } from './links';
import type { Units } from '../units/length';
import type { Section } from './section';
import type { Point } from './cuts';

/** Degrees about the vertical axis, counter-clockwise seen from above, applied after posture. */
export type Rotation = 0 | 90 | 180 | 270;

/** One of a board's three dimensions. */
export type Dimension = 'length' | 'width' | 'thickness';

/**
 * Which of a board's dimensions points up. That is the whole orientation model:
 * posture picks the vertical dimension, rotation orders the other two.
 *
 * `on-edge` is what v2 called `standing: true`. `upright` — the length vertical —
 * was unreachable before v3, which is why a leg, a post or a stile could not be
 * modelled at all.
 */
export type Posture = 'flat' | 'on-edge' | 'upright';

/** Which of a board's own dimensions the fibres run along. Part-local, so grain
 *  turns with the board the way real stock does. */
export type Grain = Dimension;

/** Which end of a cut's `face` dimension the cut enters from. */
export type CutFrom = 'min' | 'max';

/**
 * A rectangular cut: stock removed from a board. It runs across one of the
 * board's dimensions — fully, unless `stopMin`/`stopMax` stop it short of an
 * end. Its name (dado, rabbet, stopped dado, mortise, ...) is never stored: cutLabel
 * derives it from the opening the cut makes on its face — which sides reach the
 * board's edge, and its proportions (cut-words spec §2) — so one shape gets one
 * word however its fields happen to be stored.
 *
 * Every field is part-local — named in length/width/thickness, never in world
 * axes — so a cut survives posture and rotation exactly the way `grain` does,
 * and so the numbers are already the ones you take to the bench.
 *
 * `face` and `across` name two of the three dimensions. The third — the
 * POSITION AXIS, which `offset` and `width` are measured along — is implied
 * rather than stored, so a cut cannot name the same dimension twice.
 */
export interface Cut {
  /** Unique within its board. */
  id: string;
  /** The dimension the cut goes into. 'thickness' is a dado in the broad face. */
  face: Dimension;
  /** Which end of `face` it enters from. */
  from: CutFrom;
  /**
   * The dimension the cut runs across, fully unless `stopMin`/`stopMax` stop it
   * short. Always differs from `face`.
   */
  across: Dimension;
  /** Where the cut starts along the implied position axis, in inches. */
  offset: number;
  /** How wide the cut is along that axis, in inches. */
  width: number;
  /** How far into `face` it goes, in inches. */
  depth: number;
  /**
   * How far short of the `across` dimension's MIN end the cut stops, in
   * inches. 0 means it runs out at that end. Same min/max words as `from`.
   */
  stopMin: number;
  /** How far short of the `across` dimension's MAX end the cut stops. 0 = runs out. */
  stopMax: number;
  /** A SLIDING DOVETAIL's socket (sliding dovetails spec S1, schema 90, fu 500): inches of undercut per inch of depth on BOTH walls either
   *  side of the position axis, finite, > 0, at most 1. `width` is the MOUTH; the floor is `2 · undercut · depth` wider. ABSENT on every other
   *  cut (never 0, never undefined). Symmetric, so no mirror or turn touches it. */
  undercut?: number;
}

/** An inclusive [min, max] interval, in inches. */
export type Span = [number, number];

/** The word an angle cut's preset chose (angle-cuts spec §2.4). Names the cut and picks
 *  its row's controls; never decides geometry. */
export type AngleKind = 'taper' | 'miter' | 'bevel' | 'chamfer';

/**
 * A single-angle plane cut (angle-cuts spec §2): a straight line in the
 * `face` × `along` plane, running straight through the third dimension; the
 * stock on the `from` side of the line is removed. One half-space, unbounded:
 * a line that runs negative removes nothing there by construction.
 *
 * Board-local like `Cut`, so turns and postures cost nothing.
 */
export interface AngleCut {
  /** Unique within its board (per shape for a shape) — invariant 33's scopes. */
  id: string;
  kind: AngleKind;
  /** The dimension the cut goes into … */
  face: Dimension;
  /** … entering from its min or max face. Depths are measured from that face. */
  from: CutFrom;
  /** The second dimension of the sloped line's plane. Always differs from `face`. */
  along: Dimension;
  /** Which end of `along` stations are measured from. */
  alongFrom: CutFrom;
  /** Two points on the line: [station along `along`, depth into `face`], inches. Stations differ. */
  points: [[number, number], [number, number]];
  /** Schema 25 (square-set legs spec §3.1): a second slope, legal only on an end miter (`kind 'miter'`, `face 'length'`).
   *  The depth also grows by `rise` (> 0, finite) per inch across `throughOf(c)`, measured from that dimension's CENTRE,
   *  increasing away from its `from` side: depth(s, t) = depthAt(c, s) + rise · (t − T/2). Absent = a single slope. */
  across?: { rise: number; from: CutFrom };
}

/**
 * A row of round holes drilled square to one face (holes spec §2): `count` flat-bottomed cylinders `pitch` apart along
 * `along`, the first `station` from `alongFrom`'s end and all `inset` from `acrossFrom`'s side of the third dimension.
 * A single bore is a row of one. Board-local like `Cut`, so turns and postures cost nothing. No `kind`: the stored
 * geometry fully names what the drill does; presets only choose defaults.
 */
export interface HoleRow {
  /** Unique within its board (per shape for a shape) — invariant 33's scopes. */
  id: string;
  /** The dimension the holes go into (the drill axis) … */
  face: Dimension;
  /** … entering from its min or max face. Depth is measured from that face. */
  from: CutFrom;
  /** Inches, exact (a metric entry stores mm / 25.4 unrounded). */
  diameter: number;
  /** Inches from the `from` face, or right through the `face` dimension. */
  depth: number | 'through';
  /** The row's direction: one of the two dimensions that are not `face`. */
  along: Dimension;
  /** Which end of `along` stations are measured from. */
  alongFrom: CutFrom;
  /** The first hole's centre, from that end. */
  station: number;
  /** Integer, 1 to HOLE_COUNT_MAX. */
  count: number;
  /** Centre to centre, toward the far end. Stored, and ignored, when count is 1. */
  pitch: number;
  /** The third dimension's side the centres are measured from … */
  acrossFrom: CutFrom;
  /** … and how far. */
  inset: number;
  /** Schema 23 (angled holes spec §3.1): the bit's travel along `along` per inch of axial travel (along the face's normal), positive toward the far end
   *  from `alongFrom`. Absent = square; stored only when non-zero. */
  tiltAlong?: number;
  /** Likewise along the third dimension, positive toward the far side from `acrossFrom`. */
  tiltAcross?: number;
  /** Schema 30 (counterbores spec §3.1): the head of the bore, cut from the same face. All head keys are present
   *  together or none are; a headless row has NO `head` key (never undefined). */
  head?: 'counterbore' | 'countersink';
  /** Spec §3.1: the head's diameter at the face, inches, wider than `diameter`. Both kinds. */
  headDiameter?: number;
  /** Spec §3.1: a counterbore's depth from the face, inches. Counterbore only; a countersink's depth is derived (`headReach`). */
  headDepth?: number;
  /** Spec §3.1: a countersink's included angle in degrees, 82 or 90. Countersink only. */
  headAngle?: 82 | 90;
  /** Schema 62 (pointed bottoms spec §3, fu 334): a twist bit's 118° cone past `depth` (which stays the full-diameter
   *  depth). Present only as `true`; a flat row has NO `point` key. Used only where `pointHonoured` says (spec §6).
   *  Schema 63 (brad-point spec §2, fu 1081): `'brad'` is a brad-point bit's flat floor with a centre spur (D/4 long, D/4
   *  across); every rule about WHERE a point is used is the same for both. */
  point?: true | 'brad';
  /** Schema 71 (bit angle spec §2, fu 1082): a twist bit's included point angle, degrees: 135 (split point) or 90 (spotting
   *  bit). Absent is 118° (never stored). Present only beside `point: true`; `pointReach` is its ONE reader for geometry. */
  pointAngle?: 135 | 90;
  /** Schema 64 (plugs spec §2, fu 573): the counterbore takes a wood plug, listed in the cut list's Plugs block (`plugs.ts`;
   *  nothing counted is stored). Present only as `true`, and only on a counterbore (`head: 'counterbore'`). */
  plug?: true;
  /** Schema 67 (plug wood spec §1, fu 1084): the plugs' wood, a SOLID material id, present only beside `plug: true` (or, schema
   *  68, `exitPlug: true`) and only when picked; absent, the part's own wood (`plugsOf`). Written only through the store's `plugged`. */
  plugMaterial?: string;
  /** Schema 65 (far-side counterbore spec §3, fu 572): a counterbore at the EXIT of a through row, present as all three keys or
   *  none (`headProblem` is the ONE decider). Only on a row with an entry head, `depth: 'through'`, `exitHeadDiameter > diameter`.
   *  `exitHeadDepth` is measured from the EXIT face. `exitHead` is `'counterbore'` only in this round. */
  exitHead?: 'counterbore';
  exitHeadDiameter?: number;
  exitHeadDepth?: number;
  /** Schema 68 (exit plug spec §1, fu 1087): the far-side counterbore takes a wood plug too (one more blank per hole in the Plugs
   *  block). Present only as `true`, and only beside `exitHead: 'counterbore'`. `plugMaterial` is every plug of the row's wood. */
  exitPlug?: true;
  /** Schema 69 (open holes spec §3, fu 331): each hole may cross ONE edge of its face as an intended notch (a Forstner bit at the
   *  edge: a finger pull, a rod cradle, a half-hole). Present only as `true`, and only on a row with no tilt, head or point
   *  (`openPlain`). Which edge is never stored: `openNotch` derives it from the row and the part. */
  open?: true;
  /**
   * A REAMED (tapered) bore (fu 449, tapered sockets spec §3, schema 70): the INCLUDED angle in degrees, `0 < taper ≤ 20`.
   * `diameter` is the MOUTH's (the large end); the bore narrows along the bit. Only on a `taperPlain` row (no head, point or
   * open edge; a tilt allowed). Absent — never 0 — means straight.
   */
  taper?: number;
  /**
   * A SOCKET PIN (fu 1099 (d), round pins spec R3, schema 74): a bore of `pinDiameter` whose axis crosses this row's axis `pinAt`
   * in from the row's OWN mouth along the bit, running along `pinAcross` (never the row's `face`) from that dimension's `pinFrom`
   * side right through the part. All four or none (the loader drops the ROW otherwise). Judged only by `socketPinFaults`, never
   * `holeFaults` (spec R5); drawn only through `pinHoles` (inv 50).
   */
  pinDiameter?: number;
  pinAt?: number;
  pinAcross?: Dimension;
  pinFrom?: CutFrom;
  /** A STOPPED socket pin (fu 1106, staked pins spec K2, schema 76): the bore's depth from its `pinFrom` face along `pinAcross`,
   *  finite and > 0, only beside the pin group (else the loader drops the ROW); absent = right through. A mirror keeps it (it is
   *  measured from `pinFrom`'s face, which flips with the mirror, inv 44). */
  pinDepth?: number;
  /** The PEG's picked wood (fu 1108, round pegs spec D2, schema 75): a known SOLID material id, only beside the pin group (else the
   *  loader drops the key, the row kept); absent, the pegs are the socketed part's own wood (`pegsOf`). */
  pegMaterial?: string;
}

/**
 * One step of a curve cut's outline (curves spec §2.1), from the previous point to `to`, in STORED (u, v): each
 * coordinate measured from its named end (`uFrom`, `vFrom`). An arc is the MINOR arc (at most a half circle) bowing
 * toward `side` of its chord — left or right of travel from its start to `to`, in stored (u, v) with u to the right and v
 * up — fixed by `rise` (the sagitta) or by `radius`, whichever the user typed; the other is derived, never stored. A later
 * round adds segment types; a build that meets one it does not know refuses the document (spec §2.4).
 */
export type CurveSegment =
  | { type: 'line'; to: [number, number] }
  | { type: 'arc'; to: [number, number]; side: 'left' | 'right'; rise: number; radius?: never }
  | { type: 'arc'; to: [number, number]; side: 'left' | 'right'; radius: number; rise?: never }
  /** fu 364 (free curves spec F1): the natural cubic spline, parametrised by chord length, through the previous point, each
   *  `through` point in order, and `to` (a batten bent through them). 1–SPLINE_THROUGH_MAX points; built as its chords (F2). */
  | { type: 'spline'; to: [number, number]; through: [number, number][] };

/**
 * A cut clean through one dimension of a part along a curved outline (curves spec §2): the WASTE is the region the
 * closed outline encloses — `start`, then each segment, the last ending exactly at `start` — extruded through `through`.
 * u and v are the other two dimensions in DIMENSION_ORDER (`uvDims`). Board-local, so turns and postures cost nothing.
 * No `kind`: the preset (Arch, Bow, Rounded corner) is derived from the stored form (`deriveCurveKind`).
 */
export interface CurveCut {
  /** Unique within its board (per shape for a shape) — invariant 33's scopes. */
  id: string;
  through: Dimension;
  uFrom: CutFrom;
  vFrom: CutFrom;
  start: [number, number];
  segments: CurveSegment[];
  /** Schema 82 (fu 365, recesses spec R1): a BLIND curve — routed `depth` (inches, > 0) into the `face` side of `through`,
   *  its floor flat; absent, it runs right through. Only on a handhold form (`handholdFields`) or, from schema 83 (fu 1150 (c)),
   *  a cut-out's (`cutoutFields`: a pocket); the geometry reads it only
   *  through `recessView`. */
  recess?: {
    face: CutFrom; depth: number;
    /** Schema 84 (fu 1158 (a), pocket floors spec F1): the floor's radius (a bowl-and-tray or core-box bit's), inches, > 0;
     *  the wall turns into the floor on a quarter round of this radius. Absent: a flat floor, square walls (no key stored). */
    floor?: number;
  };
}


/**
 * An axis-aligned box in a board's own coordinate space, keyed by dimension
 * rather than by axis index — there is no world here, and keying by dimension
 * is what stops the two from being confused.
 */
export type Region = Record<Dimension, Span>;

/** A routed edge profile's kind (edge profiles spec §2; profile runs spec §3.1). */
export type ProfileKind = 'roundover' | 'cove' | 'ogee' | 'bead' | 'thumbnail' | 'chamfer';
/** One side of a broad (thickness) face: the edge at `across`'s `from` end, running along the face's other dimension. */
export interface ProfileSide { across: 'length' | 'width'; from: CutFrom }
/** Where two banded sides with thickness meet (edge banding spec §3.2; Amended (planning) P1: always present). */
export type CornerRule = 'long' | 'ends' | 'mitre';
interface BandTypeBase { id: string; name: string; thickness: number; lengthAllowance: number }
export interface TapeBand extends BandTypeBase { kind: 'tape'; tapeWidth: number; pricePerFoot: number | null }
export interface SolidBand extends BandTypeBase { kind: 'solid'; material: string; widthAllowance: number }
export type BandType = TapeBand | SolidBand;
/** An edge band on one side of the broad face, of the band type `type` (by id). Bands carry no id: keyed by side. */
export interface Band { side: ProfileSide; type: string }
/** A run's end: a station along the side measured from the named end of its run dimension, or — at a side's sharp corner —
 *  out through that end face (chunk 1's full-length profile). Chunk a1 builds only `through` ends on one side. */
export type ProfileEnd = { side: ProfileSide; from: CutFrom; at: number } | { side: ProfileSide; through: CutFrom };
/** fu 1150 (b) (opening profiles spec): `around` names a through-thickness opening (a handhold or cut-out curve on the same
 *  part, by id): the profile runs all round its mouth on `face`. */
export type ProfileRun = { loop: true } | { start: ProfileEnd; end: ProfileEnd } | { around: string };
/** An edge profile (profile runs spec §3): routed from the broad face `face` along `run`; sizes as chunk 1's ProfileFields. */
export interface ProfileCut {
  id: string;
  face: CutFrom;
  kind: ProfileKind;
  /** roundover/cove/bead: radius; ogee: size; thumbnail: reach; chamfer: the leg along the broad face (the reach in plan) */
  size: number;
  /** thumbnail: 0 < depth < size; chamfer (fu 892, schema 56): the leg down the edge, > 0, only when it differs from `size`
   *  (absent: equal legs, 45 degrees). Never on another kind. */
  depth?: number;
  /** roundover/cove/ogee: fillet (0 = none); bead: quirk (> 0); absent on a thumbnail and on a chamfer */
  fillet?: number;
  /** asymmetric kinds: the profile's top on the broad face or on the side face; symmetric kinds: always 'face' */
  facing: 'face' | 'edge';
  run: ProfileRun;
  /** fu 893 (ramp stops spec D1, schema 78): a chamfer's stops are hand-cut RAMPS, the section scaled down to the arris
   *  beyond each station (`rampLength`). Only on a chamfer whose run has a station end; absent: the router's run-out.
   *  'tongue' (fu 1134 (a), lamb's tongue spec T1, schema 80): LAMB'S TONGUE stops, the same rules, the section scaled by an ogee. */
  runout?: 'ramp' | 'tongue';
}

/**
 * A part's lean (splayed legs spec §3.1): the foot's horizontal travel per inch of drop along world X (`x`) and world Z
 * (`z`), measured in the part's own frame at turn 0, before any mirror, so the lean turns and mirrors with the part.
 * `face` is which of the leg's two horizontal dimensions faces the sightline (§3.3): stored, never derived, chosen when
 * a lean is first set (the smaller twist, width on a tie) and kept by later edits. Stored ONLY when `x` or `z` is
 * non-zero, and only on an upright part (§3.2). Degrees exist only in display and typed input; every number derived
 * from a lean comes from `lean.ts`. `square` (schema 25, square-set legs spec §3.1) is present, only as `true`, when the
 * leg is square-set (tilted onto its lean, never turned about its own axis); absent means turned, as every lean stored
 * before schema 25. `face` is still stored on a square-set lean (switching back to turned uses it).
 */
export interface Lean { x: number; z: number; face: 'width' | 'thickness'; square?: true }

/** A stored edge glue-up (fu 556): the strip count, an integer 2..`GLUE_MAX_STRIPS`. */
export interface BoardGlueUp { strips: number }

export interface Board {
  id: string;
  name: string;
  /** Inches. The long dimension. */
  length: number;
  /** Inches. The across-the-face dimension. */
  width: number;
  /** Inches. Stock thickness. */
  thickness: number;
  /** Min-corner of the world-space AABB, in inches. Y is up. */
  position: [number, number, number];
  /** Degrees about the vertical axis. */
  rotation: Rotation;
  /** A LEVEL part's angle in plan past its quarter turn (diagonal stretchers spec D1, schema 86): the tangent of the angle, the
   *  same way round as `rotation` (+X toward −Z), non-zero and within ±1 (45°). Absent: square to its quarter turn. Never on an
   *  upright part. `position` stays the PRE-swing min corner; the map is `lean.ts`' (`leanMap`), about the box's centre. */
  swing?: number;
  /** Which dimension points up. */
  posture: Posture;
  /** Which dimension the fibres run along. */
  grain: Grain;
  /** A built-in MATERIALS key or a custom material id (custom materials spec §2.2). */
  material: string;
  /** Stock removed from this board. Empty for a board with no joinery. */
  cuts: Cut[];
  /** Single-angle plane cuts (tapers, miters, bevels, chamfers). Empty for most parts. */
  angleCuts: AngleCut[];
  /** Rows of round holes (holes spec §2). Empty for most parts. */
  holes: HoleRow[];
  /** Curve cuts through the part (curves spec §2). Empty for most parts. */
  curves: CurveCut[];
  /** Edge profiles (profile runs spec §3). Empty for most parts. Geometry reads them through `geometryBoard`. */
  profiles: ProfileCut[];
  /** Edge bands on the broad face's four sides (edge banding spec §2.2), canonical order, at most one per side. Empty for
   *  most parts. Numbers come only from `banding.ts`. */
  bands: Band[];
  /** Where two banded sides with thickness meet (spec §3.2; Amended (planning) P1: always present, default 'long'). */
  cornerRule: CornerRule;
  /** Hardware this part carries (hardware spec §2): per-type counts, canonical (sorted by type, one entry per type). Empty for most parts. */
  hardware: HardwareUse[];
  /** The part's lean (splayed legs spec §3.1); absent on a part that does not lean. A shared field (inv 45). */
  lean?: Lean;
  /** Round tenons on the part's ends (round tenons spec §3.1), at most one per end, `min` first. Absent on a part with none
   *  (never `[]`, so a tenon-free part keeps its bytes). */
  tenons?: RoundTenon[];
  /** Through dovetails on the part's ends (dovetails spec §3.4, schema 26), at most one per `(dim, end)`, canonical order
   *  (length min, length max, width min, width max). Absent on a part with none (never `[]`, never `undefined`), so a
   *  dovetail-free part keeps its bytes. A shared field (inv 45). */
  dovetails?: Dovetail[];
  /** Rectangular tenons on the part's ends (apron tenons spec §3.1, schema 37), at most one per end, `min` first. Absent on a
   *  part with none (never `[]`, never `undefined`). A shared field (inv 45). */
  rectTenons?: RectTenon[];
  /** Blind rectangular mortises (apron tenons spec §3.3, schema 37), in stored order. Absent on a part with none (never `[]`,
   *  never `undefined`). A shared field (inv 45). */
  mortises?: Mortise[];
  /** Stopped slots square into the part's end miter face (splined miters spec §3, schema 39), canonical order (end min first, then
   *  station). Absent on a part with none (never `[]`, never `undefined`). A shared field (inv 45). */
  miterSlots?: MiterSlot[];
  /** Key kerfs sawn square into the outside corner of the part's end miters (keyed miters spec §3, schema 41), canonical order (end
   *  min first, then `at`). Absent on a part with none (never `[]`, never `undefined`). A shared field (inv 45). */
  miterKeys?: MiterKey[];
  /** FACE biscuit slots on the part's six stock faces (butt biscuits spec §3, schema 43), canonical order (`face`, `from`, `along`,
   *  `alongFrom`, `station`, then the other fields; size-independent). Absent on a part with none (never `[]`, never `undefined`). A shared
   *  field (inv 45). Ids share ONE scope with `miterSlots` (inv 33). */
  biscuitSlots?: BiscuitSlot[];
  /** The woodworker's edge glue-up (stored glue-up spec §1, schema 61, fu 556): glue this part from `strips` equal strips side by side
   *  across its width (`glueStrips.ts` sizes them). Absent when not set (never `undefined`); ignored on end grain and sheet goods
   *  (`glueUpStrips`). A shared field (inv 45). */
  glueUp?: BoardGlueUp;
  /**
   * The Shape this part uses (components spec §2). Set ONLY on a RESOLVED part
   * (`resolveBoard`, `worldParts`); a stored plain part never has it, and a
   * stored shaped part is a `ShapedBoard`.
   */
  shape?: string;
  /** a shaped part only: its Shape reflected along mirrorDim; spec §3. Stored only when true; a plain part never carries
   *  it (the loader drops it, `plainOf` strips it). `resolveBoard` applies it and keeps it on the resolved part, so a
   *  writer knows to lower through it. */
  mirrored?: true;
}

/**
 * A rectangular tenon on one end of a part (apron tenons spec §3.1): the section prism between the shoulder (`length` back from
 * the tip) and the tip. `width` and `thickness` are the tenon's sizes along the part's width and thickness; each is placed by
 * a `*From` side and a `*Inset` from that side to the nearer tenon face.
 */
export interface RectTenon {
  id: string;
  end: 'min' | 'max';
  length: number;
  width: number;
  widthFrom: CutFrom;
  widthInset: number;
  thickness: number;
  thicknessFrom: CutFrom;
  thicknessInset: number;
  /** Wedge kerfs (through-tenons spec §4.2, schema 38): `wedges` kerfs (1 to 3) cut `wedgeDepth` back from the tip, each
   *  `wedgeKerf` wide. All three keys or none. */
  wedges?: 1 | 2 | 3;
  wedgeDepth?: number;
  wedgeKerf?: number;
  /** The wedges' picked wood (fu 1053, schema 56): a material id, only on a wedged tenon, only when picked (absent: the part's own,
   *  never `undefined`). An unknown id loads without the key (fu 900's rule). Counted by `materialUses`. */
  wedgeMaterial?: string;
  /** The wedges' typed fat end in inches (fu 1053, schema 56), only on a wedged tenon; absent: Auto, `max(3 × kerf, 3/16")`
   *  (`wedges.ts`). At or below `wedgeKerf` it is the `wedges` fault. */
  wedgeFat?: number;
  /** A haunch (through-tenons spec §4.3, schema 38): the short extra shoulder-side prism at one WIDTH edge of the tenon.
   *  `haunchFrom` the width side of the part it stands toward, `haunchInset` (>= 0, 0 = to the edge: a real value) the
   *  distance from that side's face of the PART to the haunch's outer face, `haunchLength` (> 0) from the shoulder toward
   *  the tip. All three keys or none. */
  haunchFrom?: CutFrom;
  haunchInset?: number;
  haunchLength?: number;
  /** Round ends (round-edged cut tenons spec §3, schema 49, fu 926): the section is a STADIUM, the rectangle's two ends along its
   *  LONGER side rounded to half circles (a square section is a circle). Present only when round; never `undefined`, never
   *  `'square'`; never with a haunch (a round mortise is never stepped). Seats only in a round-ended mortise (`seatedInMortise`). */
  ends?: 'round';
  /** A SLIDING DOVETAIL's tail (sliding dovetails spec S1, schema 90, fu 500): the slope of both THICKNESS faces, inches per inch of length, the
   *  same number as its socket's `Cut.undercut`; finite, > 0, at most 1. `thickness` is the TIP, the widest; the neck at the shoulder is
   *  `2 · flare · length` thinner (`neckOf`). ABSENT on every other tenon; never with wedges, a haunch, round ends, a pin or a mitered end. */
  flare?: number;
  /** A drawbore pin's bore (drawbore pins spec D1, schema 57, fu 711): a bore of `pinDiameter` (> 0), centred on the tenon's width,
   *  its centre `pinAt` (> 0) from the shoulder toward the tip, square through the tenon's thickness. Both keys or none. */
  pinDiameter?: number;
  pinAt?: number;
  /** The tenon pin's centre offset across the tenon's WIDTH from its centre, positive AWAY from the `widthFrom` side (so a mirror's
   *  `widthFrom` flip keeps it in place; drawbore pins spec D11, schema 57). Never typed: `setDrawbore` COMPUTES it so the tenon's
   *  bore lines up with its mortise's. Present only beside the pin group, finite and non-zero (0 writes no key). */
  pinOffset?: number;
  /** A PAIR of pins (two pins spec T1, schema 58, fu 1063): present, the tenon is bored twice, centre to centre `pinSpacing` apart
   *  across its WIDTH, symmetric about the `pinOffset` centre (bores at `pinOffset ∓ pinSpacing/2`); absent, one pin. Finite and
   *  > 0, present only beside the pin group. No sign (a symmetric pair), so no mirror rule: a `widthFrom` flip swaps the two bores
   *  and keeps the pair in place. Both halves of a drawbored joint carry the same spacing (`drawbore` reads a mismatch misaligned). */
  pinSpacing?: number;
  /** A STAGGERED pair (pin stagger spec G1, schema 59, fu 1064): the pair's `+` bore (the one at `pinOffset + pinSpacing/2`, away
   *  from `widthFrom`) sits `pinStagger` FARTHER from the shoulder than its `−` bore; `pinAt` stays the pair's MIDPOINT, so the
   *  bores sit at `pinAt ∓ pinStagger/2` (`pinBores`) and the draw is the same for both. Signed, finite and non-zero (0 writes no
   *  key; absent, in line), present only beside `pinSpacing`. Read in the `+` side's frame, which flips with `widthFrom` exactly as
   *  `pinOffset` does (inv 44's flag flips), so a mirror keeps it as a number. Drawbored only when it is the mortise's times σ
   *  (`pinSense`: +1 when this tenon's `+` width direction is the mortise's `+` long direction in the world, else −1). */
  pinStagger?: number;
}

/**
 * A slot square into the miter face at one end of the part's length (splined miters spec §3, schema 39; through slots and
 * `material`, through splines spec §3, §6a, schema 40). STOPPED (no `through`): all of `stationFrom`, `station`, `long`. THROUGH
 * (`through: true`): it runs the whole face along u and out through both width faces, and stores none of the three
 * (`isThroughSlot`, `miterSlots.ts`, is the ONE predicate; a stopped-run reader narrows with `stoppedRun`).
 */
export interface MiterSlot {
  id: string;            // inv 33: scope per board (per Shape for a Shape), as tenons
  end: 'min' | 'max';    // which end of `length`; that end's ONE end miter is the face
  /** Present (and `true`) only on a THROUGH slot (schema 40); never `false`; a through slot carries no `stationFrom`, `station`, `long`. */
  through?: true;
  stationFrom?: CutFrom; // stopped only: the side of the WIDTH dimension `station` is measured from
  station?: number;      // stopped only: along the face's long axis u, from that edge of the face to the slot's near end (>= 0 on load; > 0 for a stopped slot)
  long?: number;         // stopped only: the slot's length along u (> 0)
  insetFrom: CutFrom;    // the side of the THICKNESS dimension `inset` is measured from
  inset: number;         // along the face's across axis v, from that edge of the face to the slot's near side (>= 0 on load; the planner writes > 0)
  short: number;         // the kerf, along v (> 0)
  depth: number;         // the WOOD depth, square to the face, from the face (> 0); the floor is parallel to the face
  /** The spline's material (schema 40, spec §6a): present exactly when the user PICKED one; absent means the part's own. */
  material?: string;
  /** Present only on a BISCUIT slot (schema 42): the size of the biscuit it takes. A biscuit slot is STOPPED (never `through`), carries no
   *  `material` (a biscuit is bought, not cut), and its floor is a circular arc, not a plane. Written right after `depth`. */
  biscuit?: BiscuitSize;
}

/** A biscuit's size number (biscuits spec §1, schema 42): #0, #10, #20. */
export type BiscuitSize = '0' | '10' | '20' | 'H9' | 'FF';

/** A Domino's size, `<thickness mm>x<length mm>` (Dominos spec §3, schema 45): the DF 500 range, table in `dominos.ts`. */
export type DominoSize = '4x20' | '5x30' | '6x40' | '8x40' | '8x50' | '10x50'
  | '8x80' | '8x100' | '10x80' | '10x100' | '12x100' | '12x140' | '14x100' | '14x140';

/** A biscuit slot on one of a part's six stock faces (butt biscuits spec §3, schema 43): placed as a mortise is, its numbers as a
 *  stopped miter biscuit slot's. Hole-like (never in the bodies); its floor is the blade's minor circular arc. */
export interface BiscuitSlot {
  id: string;            // inv 33: scope per board (per Shape for a Shape), ONE scope with the part's miter slots
  face: Dimension;       // the dimension the mouth's face is square to: 'length' an END, 'width' an EDGE, 'thickness' a BROAD face
  from: CutFrom;         // which of that dimension's two faces
  along: Dimension;      // the chord's direction, one of the face's two in-plane dimensions (never `face`)
  alongFrom: CutFrom;    // the side of `along` that `station` is measured from
  station: number;       // to the mouth's near end along `along` (>= 0 on load; the planner writes > 0)
  long: number;          // the chord, the slot's length at the face (> 0)
  acrossFrom: CutFrom;   // the side of the third dimension that `inset` is measured from
  inset: number;         // to the mouth's near side along the third dimension (>= 0 on load)
  short: number;         // the cutter's width, 4 mm (> 0)
  depth: number;         // the deepest point, square to the face, into the wood (> 0)
  biscuit: BiscuitSize;  // the size it takes; REQUIRED (every face slot is a biscuit slot)
}

/** A key kerf sawn square into the outside corner of the miter at one end of the part's length (keyed miters spec §3, schema 41). */
export interface MiterKey {
  id: string;                    // inv 33: scope per board (per Shape for a Shape), as slots
  end: 'min' | 'max';            // which end of `length`; that end's ONE usable end miter
  line: 'width' | 'thickness';   // the dimension the corner's edge runs along (the miter's other cross dimension)
  from: CutFrom;                 // the side of `line` that `at` is measured from
  at: number;                    // from that side to the kerf's near face, along `line` (>= 0)
  kerf: number;                  // the kerf's width along `line` (> 0)
  depth: number;                 // how far in from the corner's edge, measured ON the miter face, square to the edge (> 0)
  material?: string;             // the key's material, present only when picked (the spline material's rule, through splines spec §6a)
}

/**
 * A blind rectangular mortise (apron tenons spec §3.3): placed like a hole row (`face`/`from` the entering face, `along`/
 * `alongFrom`/`station`, `acrossFrom`/`inset`), a `long` by `short` section, `depth` along its axis. The three optional
 * numbers are present only when non-zero: the two slopes tilt the axis (as a hole row's), `twist` turns the section.
 */
export interface Mortise {
  id: string;
  face: Dimension;
  from: CutFrom;
  along: Dimension;
  alongFrom: CutFrom;
  station: number;
  acrossFrom: CutFrom;
  inset: number;
  long: number;
  short: number;
  /** Blind mortises only: a positive depth. A THROUGH mortise stores none (`mortiseDepth` derives it). */
  depth?: number;
  /** Present (and `true`) only on a through mortise (schema 38): it runs to the opposite face. Never `false`. */
  through?: true;
  /** A stepped mortise (spec §4.3, schema 38): `haunchSide` which end of the frame's `long` edge the step extends (flag-relative,
   *  `max` = the +long end), `haunchLong` (> 0) how far past the section's long end, `haunchDepth` (> 0) along the axis from the
   *  entry face (the pocket is blind even in a through mortise). All three keys or none. */
  haunchSide?: CutFrom;
  haunchLong?: number;
  haunchDepth?: number;
  tiltAlong?: number;
  tiltAcross?: number;
  twist?: number;
  /** Present only on a mortise the Domino planner made (schema 45), on BOTH halves of the pair: the size of the Domino it takes. A Domino mortise is blind and step-free. */
  domino?: DominoSize;
  /** Present (and `'round'`) only on a SHOP-MADE round-ended mortise (schema 48, fu 898): written by the loose tenon planner on BOTH
   *  halves of a pair, and (fu 926) by Properties, Mortise to fit and an apron's Fit for a round cut tenon; never on a Domino (always round by its size, C9), never on a stepped, tilted or twisted mortise. Read only
   *  through `roundEnded`. Never `undefined`, never `'square'`. */
  ends?: 'round';
  /** Present only on a mortise the loose tenon planner wrote with a picked tenon material (schema 47, fu 900), on BOTH halves of the
   *  pair: a material id in the document's catalog. `looseTenonOf` is its ONE reader (both alike, else part A's); never a joint condition. */
  material?: string;
  /** A FLARED mortise (flared mortises spec M1, schema 92, fu 750, fu 753): how much further EACH long end lies out at the far end (a
   *  through one's exit, a blind one's bottom) than at the mouth, finite and > 0; absent: straight. Never on a stepped, round-ended or
   *  Domino mortise. Room for a wedged tenon to spread into. */
  flare?: number;
  /** A drawbore pin's bore (drawbore pins spec D1, schema 57, fu 711): a bore of `pinDiameter` (> 0), centred on the mortise's long
   *  span, its centre `pinAt` (> 0) in from the mouth along the mortise's axis, bored square to the mortise's long cheeks, i.e. along
   *  the across dimension, from that dimension's `pinFrom` side, right through the part (or `pinDepth` deep, fu 1058). All three keys or none. */
  pinDiameter?: number;
  pinAt?: number;
  pinFrom?: CutFrom;
  /** The mortise pin's centre offset along the mortise's LONG span from its centre, positive AWAY from the `alongFrom` end (so
   *  `mirrorMortise`'s `alongFrom` flip keeps it in place; drawbore pins spec D11, schema 57): two pins in one part at one height
   *  stagger. Present only beside the pin group, finite and non-zero (0 writes no key). */
  pinOffset?: number;
  /** A STOPPED pin (stopped pin spec S1, fu 1058; schema 57, unshipped, so no bump): the bore's depth from its `pinFrom` face along
   *  the across dimension, finite and > 0. ABSENT means right through. Present only beside the pin group. A mirror never changes it:
   *  it is measured from `pinFrom`'s face, which flips with the mirror (inv 44). */
  pinDepth?: number;
  /** A PAIR of pins (two pins spec T1, schema 58, fu 1063): present, the mortise is bored twice, centre to centre `pinSpacing` apart
   *  along its LONG span, symmetric about the `pinOffset` centre (bores at `pinOffset ∓ pinSpacing/2`); absent, one pin. Finite and
   *  > 0, present only beside the pin group. No sign (a symmetric pair), so no mirror rule: an `alongFrom` flip swaps the two bores
   *  and keeps the pair in place. One diameter, `pinAt`, `pinFrom` and `pinDepth` serve both bores. */
  pinSpacing?: number;
  /** A STAGGERED pair (pin stagger spec G1, schema 59, fu 1064): the pair's `+` bore (the one at `pinOffset + pinSpacing/2`, away
   *  from `alongFrom`) sits `pinStagger` FARTHER in from the mouth than its `−` bore; `pinAt` stays the pair's MIDPOINT, so the
   *  bores sit at `pinAt ∓ pinStagger/2` (`pinBores`) and the draw is the same for both. Signed, finite and non-zero (0 writes no
   *  key; absent, in line), present only beside `pinSpacing`. Read in the `+` side's frame, which flips with `alongFrom` exactly as
   *  `pinOffset` does (inv 44's flag flips: `mirrorMortise` keeps the number). */
  pinStagger?: number;
  /** The pegs' wood (peg wood spec P1, schema 60, fu 1067): the id of a SOLID material (built-in or custom) the drawbore pins of this
   *  joint are made of. Stored on the mortise (the half that owns the joint's pin); absent = no pick (the pegs read as the mortised
   *  part's wood). Present only beside the pin group; an unknown or sheet id loads without the key (a loose tenon `material`'s rule). */
  pegMaterial?: string;
}

/**
 * A round tenon turned on one end of a part (round tenons spec §3.1): coaxial with the length, centred on the section.
 * `length` runs along the axis from the shoulder (a plane of constant length coordinate) to the end's centre.
 */
export interface RoundTenon {
  id: string;
  /** An end of the part's `length` dimension. */
  end: 'min' | 'max';
  diameter: number;
  length: number;
  /**
   * A STRETCHER tenon's typed depth into its leg (fu 479, schema 51): from the socket's mouth (where the rung's axis enters the
   * leg's face) to the tip, along the axis. Absent — never `undefined` — means the default, the tip to the leg's axis; so a
   * depth-free document keeps its bytes. Fit the stretcher again keeps it (`fitOn`); nothing else reads it. Finite and > 0.
   */
  depth?: number;
  /**
   * A TAPERED tenon (fu 449, tapered sockets spec §3, schema 70): the INCLUDED angle in degrees, `0 < taper ≤ 20`; `diameter`
   * is then the diameter AT THE SHOULDER (the large end), the tip's derived (`tenonTip`). Absent — never 0 — means straight.
   */
  taper?: number;
  /**
   * A WEDGED tenon (fu 1099 (b), wedged round tenons spec §3, schema 72): ONE kerf (`wedges: 1`), `wedgeDepth` back from the tip
   * along the axis, `wedgeKerf` wide, through the axis and square to `wedgeSpread` (the part's own dimension the wedge spreads the
   * tenon along: a round section has no width of its own). All four or none (the loader drops a partial group).
   */
  wedges?: 1;
  wedgeDepth?: number;
  wedgeKerf?: number;
  wedgeSpread?: 'width' | 'thickness';
  /**
   * The kerf turned about the tenon's axis (fu 1099 (h), wedge angle spec §4, schema 73): degrees in (-45, 45] from `wedgeSpread`'s
   * own direction, stored to 0.1°. Absent — never 0 — means square to the spread; only beside the wedge group. The loader folds
   * any angle to this form (`foldKerf`).
   */
  wedgeAngle?: number;
  /** The wedge's picked wood and typed fat end, as a rect tenon's (fu 1053): only on a wedged tenon; absent: the part's own, Auto. */
  wedgeMaterial?: string;
  wedgeFat?: number;
  /**
   * A PIN through the tenon (fu 1099 (d), round pins spec R2, schema 74): a bore of `pinDiameter` square to the axis, its axis
   * crossing the tenon's `pinAt` from the shoulder toward the tip, running along the part's `pinAcross`. All three or none (the
   * loader drops the TENON otherwise). Judged only by `roundPinFaults`, never `tenonFaults` (spec R5).
   */
  pinDiameter?: number;
  pinAt?: number;
  pinAcross?: 'width' | 'thickness';
  /**
   * A SLOPED shoulder (fu 478, fitted shoulders spec F1, schema 87): how far the shoulder's length station moves, toward the
   * length's max, per inch along the part's width and thickness, from the section's centre; finite, non-zero, within ±1.5.
   * Absent — never 0 — means square that way. `length` stays the axis's: shoulder to tip where the axis crosses both.
   */
  slopeWidth?: number;
  slopeThickness?: number;
  /** An OBLIQUE pin (fu 1106, staked pins spec K3, schema 76), degrees, only beside the pin group (else the loader drops the
   *  TENON): `pinTurn` turns the pin about the tenon's axis from `pinAcross` (width toward thickness, thickness toward −width),
   *  in (−45, 45]; `pinTilt` tilts it toward the TIP, |·| < 45. The pin is a LINE: `foldPin` keeps one stored form. Absent = 0
   *  (never stored as 0): a square pin, as schema 74's. */
  pinTurn?: number;
  pinTilt?: number;
}

/**
 * A through dovetail on one end of a part (dovetails spec §3.4, schema 26). The layout along J (the part's non-thickness
 * dimension other than `dim`) is `dovetails.ts`' `dovetailLayout`, from the part's own sizes: a palindrome, so a turn or a
 * mirror along J moves nothing. Every mirror is a flag flip (inv 44): along `dim` flips `end`; along the thickness flips
 * `outside` (pins only).
 */
export interface Dovetail {
  /** Invariant 33's scope: per board (per Shape for a Shape). */
  id: string;
  /** The run dimension (into the corner). */
  dim: 'length' | 'width';
  /** Which end of `dim`. */
  end: 'min' | 'max';
  role: 'tails' | 'pins';
  /** N, the tail count: an integer from 1 to DOVETAIL_COUNT_MAX (100; load drops more). */
  count: number;
  /** s, of the slope 1:s. */
  slope: number;
  /** p, the pin width at the narrow end, inches (fixed by the project's units at planning, never typed). */
  pin: number;
  /** Tails: the pins part's thickness (the baseline's distance from the end); pins: the tails part's thickness. */
  depth: number;
  /** Pins ONLY: the thickness face the pins are NARROW on (the corner's outside face). Absent on tails. */
  outside?: 'min' | 'max';
  /** Half-blind only (half-blind dovetails spec §3.3, schema 27), on BOTH entries of the corner, the same value: the pin
   *  part's lap, inches, > 0 — the solid wood kept in front of its sockets, from its `outside` face. ABSENT on a through
   *  dovetail (never 0, never undefined). Pins: read by the geometry and the fault (`X = thickness − lap`); tails: a record. */
  lap?: number;
  /** Lipped only (lipped fronts spec §3.3, schema 34), on BOTH entries of the corner, the same value, alongside `lap`: how
   *  far the pin part's end runs past the tail part's outside face, inches, > 0 — also the end rabbet's width. ABSENT on a
   *  through or half-blind dovetail (never 0, never undefined). Pins: read by the geometry, the faults and the zone (the run
   *  is `depth + lip`); tails: a record. */
  lip?: number;
  /** Lips on the edges (lipped fronts spec §3.3, §3.5; chunk 2, schema 34): on a lipped PINS entry only, the pin part's J faces
   *  (part-local, `jointLineOf(dim)`) that are lipped too — the part's J span shrinks by the lip on each (`dovetailSpan`) and
   *  each gets a J rabbet. ABSENT means the ends only (never `undefined`). Flips `min` ↔ `max` under a mirror along J. */
  lipEdges?: 'min' | 'max' | 'both';
  /** Uneven corners only (uneven corners spec §3.3, schema 35), on the TALLER part's entry (Hi) only: the plain wood at the
   *  part's J min edge (part-local, `jointLineOf(dim)`), inches, > 1e-9 — the part runs that far past its mate along the
   *  joint, and the layout sits over the SHARED span (`dovetailSpan`). ABSENT means none (never 0, never undefined). Swaps
   *  with `plainMax` under a mirror along J. */
  plainMin?: number;
  /** Uneven corners only: the plain wood at the part's J max edge (`plainMin`'s twin; Hi only, part-local, > 1e-9, absent = none). */
  plainMax?: number;
}

/**
 * A position the user placed with the tape measure, as a snap target for
 * later work. Persistent — unlike a snap point, which is derived on demand
 * from a board — so it is document data and lands on the undo stack.
 *
 * No name. A guide's position is what identifies it, and inventing a naming
 * scheme would drag in uniqueName, invariant 8's four-place enforcement, and
 * a rename field, for a marker whose only job is to be somewhere.
 */
export interface GuidePoint {
  id: string;
  /** World position, inches. */
  at: [number, number, number];
  /** Never present on a point. Typed `undefined` so a GuideLine is NOT assignable to a GuidePoint (construction-lines spec §2.3). */
  axis?: undefined;
  /** Never present on a point (oblique-lines spec §2.3). */
  to?: undefined;
}

/**
 * A world axis the tape can lock its typed offset to.
 *
 * WORLD, not board-local, and that is the round's central decision rather than
 * a default. `axisDimensions` maps a board's length/width/thickness onto the
 * world axes, and by construction it is always a PERMUTATION of [X, Y, Z] —
 * `posture` names which dimension is up and `rotation` is one of four quarter
 * turns about Y (any horizontal axis possibly reversed, which flips a
 * direction but never makes one oblique), so each dimension lands on exactly
 * one axis and no two share one. There is no
 * oblique case the document can express. So board-local axes would reach the
 * same six directions and buy a LABEL, not a capability — and they would be
 * unreachable from a guide-owned anchor, which owns no board. See design §2.
 */
export type TapeAxis = 'x' | 'y' | 'z';

/** A construction line (construction-lines spec §2): parallel to `axis` through `at`. */
export interface GuideLine {
  id: string;
  /** World position, inches; the coordinate ON `axis` is always 0 (canonical, spec §2.2). */
  at: [number, number, number];
  axis: TapeAxis;
  /** Never present on an axis line. */
  to?: undefined;
}

/** An oblique construction line (construction-lines-2 spec §2): through `at` and `to`, which differ and are never axis-parallel. */
export interface GuideRay {
  id: string;
  at: [number, number, number];
  to: [number, number, number];
  axis?: undefined;
}

/** One coordinate of a box-lattice anchor: 0, half or all of the part's own dimension (placed-dimensions spec §2). */
export type DimFrac = 0 | 0.5 | 1;

/**
 * Where one end of a placed dimension sits (placed-dimensions spec §2). `part` is a flat path id, a HINT resolved at read time:
 * never repaired or dropped on load (spec §2.3; the `views[].hidden` exception to inv 33).
 */
export type DimAnchor =
  /** A box-lattice point of a part: each of the part's OWN dimensions at 0, ½ or 1 of it. */
  | { part: string; frac: Record<Dimension, DimFrac> }
  /** Any other point on a part, in the part's own space, inches from its min corner. */
  | { part: string; local: Point }
  /** A fixed world point, inches (a guide point, a line, a crossing, a stepped offset). */
  | { at: [number, number, number] };

/** A dimension the user placed (schema 33, spec §2): a length, or an angle (schema 89, fu 1204). Its value is never stored (inv 65). */
export type PlacedDimension = LengthDimension | AngleDimension;

/** `|resolve(b)[axis] − resolve(a)[axis]|`. */
export interface LengthDimension {
  id: string;
  a: DimAnchor;
  b: DimAnchor;
  /** The world axis the dimension measures along, or `aligned` (schema 88, fu 617): the straight distance between the two points. */
  axis: DimAxis;
  /** The sheet view it prints in (schema 88, fu 615); absent, or one it cannot print in: the first of `dimensionViews`. */
  view?: DimView;
  /** How far the drawn line stands off its points in the viewport (schema 91, fu 616): a world vector, inches; absent: on them. Read only
   *  through `offsetOf`, which takes out what runs along the dimension. It moves the picture, never the value or an anchor (inv 65). */
  offset?: [number, number, number];
  /** The row it asks for on the Plans sheet, 0 the nearest the drawing (schema 91, fu 616); absent: packed where it fits. A preference:
   *  `packPlaced` gives it up when honouring it would leave a dimension out. */
  row?: number;
  apex?: undefined;
}
/** The angle at `apex` between `a` and `b` (schema 89, fu 1204; angle dimensions spec §2). No `view`: its plane is parallel to one at most. */
export interface AngleDimension {
  id: string;
  axis: 'angle';
  apex: DimAnchor;
  a: DimAnchor;
  b: DimAnchor;
  view?: undefined;
  offset?: undefined;
  row?: undefined;
}
export type DimAxis = TapeAxis | 'aligned';
export type DimView = 'front' | 'side' | 'top';

export type Guide = GuidePoint | GuideLine | GuideRay;
export type AnyLine = GuideLine | GuideRay;

/** An AXIS line only; an oblique line is `isGuideRay`, and either is `isAnyLine`. */
export const isGuideLine = (g: Guide): g is GuideLine => g.axis !== undefined;
export const isGuideRay = (g: Guide): g is GuideRay => g.to !== undefined;
export const isAnyLine = (g: Guide): g is AnyLine => g.axis !== undefined || g.to !== undefined;
export const isGuidePoint = (g: Guide): g is GuidePoint => g.axis === undefined && g.to === undefined;

/** A saved view's camera (saved views spec §2). `height` is the visible world height in inches, ortho only. */
export interface SavedViewCamera {
  ortho: boolean;
  position: [number, number, number];
  target: [number, number, number];
  height?: number;
}

/** A named camera + section + explode + hidden set (saved views spec §2). View state kept in the document. */
export interface SavedView {
  id: string;
  name: string;
  camera: SavedViewCamera;
  section: Section | null;
  explode: number;
  hidden: string[];
  /**
   * Schema 50 (fu 540): the selection (item ids at the level it was saved, the order selected; a HINT never repaired on load, inv
   * 33) and X-ray, a PAIR: both written by Save and Update, both absent on a view saved before 50, which then leaves the selection
   * and X-ray alone.
   */
  selection?: string[];
  xray?: boolean;
}

/**
 * An assembly placed in its parent (assemblies spec §2). `position` is the
 * frame's ORIGIN in the parent's frame, NOT a min corner: invariant 2 is a
 * rule about parts. The frame is turned about the vertical through the
 * origin, then translated. Never constructed by hand outside treeOps.ts and
 * document.ts.
 */
export interface Instance {
  id: string;
  name: string;
  /** A Definition id. */
  definition: string;
  position: [number, number, number];
  rotation: Rotation;
  /** Reflected across its own local X before its turn (mirrored-instances spec §2). Stored only when true. */
  mirrored?: boolean;
}

/**
 * The parts and nested assemblies of one assembly, in its own frame. Referenced
 * by id; in round 1 every definition has exactly one instance.
 */
export interface Definition {
  id: string;
  boards: StoredBoard[];
  instances: Instance[];
  /** Hardware of the assembly itself, once per copy (hardware spec §2). */
  hardware: HardwareUse[];
}

/** The bolt sizes the Bolt and nut preset makes (fu 1093): each picks its nut and washer allowances and its stock table. */
export type BoltSize = '5/16' | 'M8';
/** fu 1093: a bolt type's declaration, `length` in inches, finite and > 0. */
export interface BoltDeclaration { size: BoltSize; length: number }

/** A kind of hardware (hardware spec §2.1): bought in packs of `packSize`, at `pricePerPack` when known. */
export interface HardwareType {
  id: string;
  name: string;
  packSize: number;
  pricePerPack: number | null;
  /** Present only on a project's BISCUIT type (schema 42): this type counts the biscuits of that size from the biscuit joints. */
  biscuit?: BiscuitSize;
  /** Present only on a project's DOMINO type (schema 45): this type counts the Dominos of that size from the Domino joints. One marked type per size. */
  domino?: DominoSize;
  /** Present only on a project's DOWEL type (schema 52, fu 677): a DIAMETER in inches; this type counts one dowel per dowel pair of
   *  that diameter (`dowelPairings`, to 1e-9). One marked type per diameter. */
  dowel?: number;
  /** Present only on a project's CAM type (schema 54, fu 600, ruling R1): this type counts ONE set (cam + bolt) per drilled fitting
   *  of every recognised cam pair (`camPairRows`), joined or not. One marked type per document. */
  cam?: true;
  /** fu 1093 (schema 66): a BOLT type's declared size and length (inches), written by the Bolt and nut preset; `boltFit`
   *  (`boltHardware.ts`) reads it. A declaration, not a counted marker: the type is linked as any type is. Absent on every other
   *  type, never `undefined`; nothing is ever read from the type's name (inv 55). */
  bolt?: BoltDeclaration;
  /** POUNDS per piece (schema 53, fu 522): finite and > 0; absent = no weight (never stored 0). `weight.ts`' hardware term reads
   *  it; a Domino- or dowel-marked type is never weighed as hardware (its wood is already weighed), so its weight is ignored. */
  weight?: number;
}

/** `count` of hardware type `type` carried by a part, an assembly or the project. With `row`, a LINK: `count` per hole of that
 *  hole row of the holder (absent on a typed entry, never `undefined`). */
export interface HardwareUse {
  type: string;
  count: number;
  row?: string;
  /** fu 666: on a LINK only, the holes per group: `count` is then per GROUP of `per` holes, the groups of a row rounded UP
   *  (`linkedCount`, the one product). Absent = per hole; an integer > 1, never 1, never `undefined`. */
  per?: number;
}

/** A part's shared fields, stored once and used by every part naming it
 *  (components spec §2). Its cut ids are its own (invariant 33). */
export interface Shape extends Pick<Board, SharedField> {
  id: string;
}

/** A stored part that uses a Shape: its OWN fields and the shape's id, nothing
 *  else. Derived from LINK_FIELDS, so a field classified 'own' lands here. */
export type ShapedBoard = Pick<Board, Exclude<OwnField, 'shape'>> & { shape: string };

/** What a container stores: a plain part, or a shaped one. */
export type StoredBoard = Board | ShapedBoard;

export interface SloydDocument {
  version: number;
  name: string;
  units: Units;
  /**
   * Facts about the SHOP, not about the project's materials. A table saw takes
   * 1/8", a thin-kerf blade less, a CNC router 1/4" — that belongs to the
   * person, so it travels with their file and is undoable like anything else.
   * Sheet SIZE deliberately lives on MATERIALS instead; see SheetStock.
   * `glueWidth` / `glueLength` (schema 53, fu 557): the glue-up allowances, inches, a strip's extra width and length
   * (`gluePlan`); always present, defaulted on load like `kerf`.
   * `proud` (schema 77, fu 487/499): the proud allowance, inches: each box-jointed or through-dovetailed end is CUT this much long,
   * so its fingers, tails or pins stand proud to be sanded flush (`proud.ts`, inv 72; the model stays the finished joint). Always
   * present, 0 = off, defaulted on load like `kerf`.
   */
  stock: { kerf: number; glueWidth: number; glueLength: number; proud: number };
  /**
   * Tape-measure guide points. Document-level like `stock`, so the v5 -> v6
   * migration step has no rawBoards.map — see document.ts.
   */
  guides: Guide[];
  /** Saved views (schema 29), in the order the user sees. */
  views: SavedView[];
  /** Placed dimensions (schema 33, placed-dimensions spec §2), in the order kept. */
  dimensions: PlacedDimension[];
  boards: StoredBoard[];
  /** The root's assemblies. The root is an implicit definition (spec §2). */
  instances: Instance[];
  /** Document-wide, referenced by Instance.definition. */
  definitions: Definition[];
  /** Document-wide shared part fields (components spec §2). */
  shapes: Shape[];
  /** Exactly the custom materials this document's parts and shapes use (custom materials spec §2.3). */
  materials: CustomMaterial[];
  /** This project's band types (edge banding spec §2.1); the built-in `band-iron-on` always present, first. Kept when unused. */
  bandTypes: BandType[];
  /** This project's hardware types (hardware spec §2.1). */
  hardwareTypes: HardwareType[];
  /** Hardware of the project itself (hardware spec §2), canonical. */
  hardware: HardwareUse[];
  /**
   * Schema 79 (fu 265, project prices spec D1): the project's own prices, one per material, in the order set; ALWAYS present
   * (`[]` = none). Read only through `projectPrices.ts`. Schema 81 (fu 1136 (a), piece prices spec P1): also one per board SIZE
   * of a solid (`size`), its price per board when the browser buys that material by the piece.
   */
  prices: ProjectPrice[];
}

/** A project's price for one material (fu 265): per board foot for a solid, per sheet for a sheet good (the unit derived from
 *  the material's kind, inv 49, never stored); a non-negative finite number in the shop's currency (spec D7). With `size`
 *  (schema 81, fu 1136 (a)): a solid's price per board of that size (inches), matched to the browser's stock sizes by
 *  `sameSize`; never on a sheet good. */
export interface ProjectPrice { material: string; size?: PieceSize; price: number }
/** A board size bought by the piece, inches (fu 1136 (a)). */
export interface PieceSize { thickness: number; width: number; length: number }

/**
 * A document whose parts are all resolved, plain Boards: what `flatDocument`
 * returns and what the cut list, `checkDesign` and joinery read.
 */
export interface FlatDocument extends SloydDocument {
  boards: Board[];
}

/**
 * The stock a sheet good is sold as.
 *
 * A property of the MATERIAL, not of the project: a 4x8 sheet is a fact about
 * plywood the same way `sheet: true` used to be, and Baltic birch comes 5x5
 * because of what it is rather than because of what you are building.
 *
 * This is deliberately the shape a later custom-materials round fills in — a
 * custom unveneered plywood is an entry with `rotate: 'free'`, Baltic birch is
 * one with `length: 60, width: 60` — so nothing in `nesting.ts` changes when
 * these entries move from a module constant into document data.
 */
export interface SheetStock {
  /** Inches. The long dimension of a full sheet. */
  length: number;
  /** Inches. */
  width: number;
  /**
   * 'grain' — the part's own `grain` field determines its orientation on the
   *   sheet and the packer never turns it. Correct for veneered plywood, where
   *   a part turned 90 degrees has its face veneer running the wrong way in
   *   the finished piece.
   * 'free'  — the packer may lay the part either way. Correct for MDF, which
   *   has no grain at all.
   */
  rotate: 'grain' | 'free';
}

/**
 * `density`: lb/ft³, air-dry (about 12% moisture), from the USDA Wood Handbook and the Wood Database's averages (weight spec
 * §3.2). Pine is construction pine (ponderosa / SPF; eastern white is 25, southern yellow 36–42); oak is red oak (white is
 * 47); maple is hard maple. A built-in's density is fixed: white oak is a custom material.
 */
export const MATERIALS: Record<string, { label: string; color: string; density: number; nominal?: true; sheet?: SheetStock }> = {
  // Sold in nominal sizes (spec §5): a ¾ × 3½ pine part is a 1×4.
  pine:    { label: 'Pine',     color: '#d9b98a', density: 28, nominal: true },
  oak:     { label: 'Oak',      color: '#c69c6d', density: 44 },
  maple:   { label: 'Maple',    color: '#e6d2b5', density: 44 },
  walnut:  { label: 'Walnut',   color: '#6b4630', density: 38 },
  cherry:  { label: 'Cherry',   color: '#a4552f', density: 35 },
  // A 3/4" 4×8 sheet weighs about 70–75 lb (2 ft³).
  plywood: { label: 'Plywood',  color: '#cbb391', density: 36,
             sheet: { length: 96, width: 48, rotate: 'grain' } },
  // A 3/4" 4×8 sheet weighs about 95–100 lb.
  mdf:     { label: 'MDF',      color: '#a89a86', density: 48,
             sheet: { length: 96, width: 48, rotate: 'free' } },
  // Bought cut to size, so no sheet (glass spec G1, G3). 1/8" weighs about 1.6 lb a square foot. Read through `isGlass`.
  glass:   { label: 'Glass',    color: '#b7d1c9', density: 156 },
};

/** lb/ft³: the most a stored density may be (weight spec §3.3; the densest commercial wood, lignum vitae, is about 80). */
export const DENSITY_MAX = 150;

export const DEFAULT_MATERIAL = 'pine';

/** Inches. A standard table-saw blade. */
export const DEFAULT_KERF = 0.125;

/** Inches: the glue-up allowances' defaults (fu 557, schema 53; `stock.glueWidth` / `stock.glueLength`): a strip's extra width,
 *  for jointing its edges, and extra length, to trim the panel's ends square. */
export const DEFAULT_GLUE_WIDTH = 1 / 8;
export const DEFAULT_GLUE_LENGTH = 1;
/** Inches, exclusive: the loader keeps a glue allowance in [0, max) and DEFAULTS one outside (as `kerf`'s "a typo, not a saw"). */
export const GLUE_WIDTH_LIMIT = 1;
export const GLUE_LENGTH_LIMIT = 12;
/** Inches: the proud allowance's default (fu 487/499, schema 77; `stock.proud`): off. */
export const DEFAULT_PROUD = 0;
/** Inches, exclusive: the loader keeps a proud allowance in [0, 1/4") and DEFAULTS one outside (a typo, not an allowance). */
export const PROUD_LIMIT = 0.25;

/** How a material is made, fixed at creation (custom materials spec §2.2). */
export type MaterialKind = 'solid' | 'sheet-veneered' | 'sheet-plain';

/**
 * A user-defined material (custom materials spec §2.2). Stored in the document (`materials`) and in the
 * browser library. The KIND is encoded in the id (amended §2.2), so a kind-only reader never needs a catalog.
 */
export interface CustomMaterial {
  id: string;
  label: string;
  /** Lower-case `#rrggbb`. */
  color: string;
  kind: MaterialKind;
  /** Sold in nominal sizes (chunk 2 reads it). Solid only; stored only when true. */
  nominal?: true;
  /** Inches. Present exactly when `kind` is a sheet kind. */
  sheet?: { length: number; width: number };
  /** lb/ft³, in (0, DENSITY_MAX] (weight spec §3.3). Any kind; stored only when known — never null, 0 or undefined. */
  density?: number;
}

/** `m-` + kind letter + `-` + 4–32 of [a-z0-9]: never a built-in key, never a `/`. */
export const CUSTOM_MATERIAL_ID = /^m-([svp])-[a-z0-9]{4,32}$/;
const LETTER_KIND: Record<string, MaterialKind> = { s: 'solid', v: 'sheet-veneered', p: 'sheet-plain' };

export function isCustomMaterialId(id: string): boolean {
  return CUSTOM_MATERIAL_ID.test(id);
}

/** Glass (fu 1232 (b), glass spec G1): a plain sheet in kind, but see-through, bought cut to size, and never joined. */
export const isGlass = (id: string): boolean => id === 'glass';

/**
 * The kind of any material id: a custom one by its letter, a built-in by its `sheet` (MDF's free rotation is
 * the plain kind). Anything else reads as solid — the pine fallback (a part cannot carry one after load).
 */
export function materialKind(id: string): MaterialKind {
  if (isGlass(id)) return 'sheet-plain';
  const m = CUSTOM_MATERIAL_ID.exec(id);
  if (m) return LETTER_KIND[m[1]!]!;
  const sheet = Object.hasOwn(MATERIALS, id) ? MATERIALS[id]!.sheet : undefined;
  if (sheet === undefined) return 'solid';
  return sheet.rotate === 'free' ? 'sheet-plain' : 'sheet-veneered';
}

/**
 * Sheet goods are a different domain thing from solid stock: their "grain" is a face-veneer direction that
 * always lies in the sheet plane, so 'Through thickness' is not a meaningful value for one — see grainFamily
 * in viewport/grainFaces.ts. A fact about the material's KIND, read off its id.
 */
export function isSheetGood(material: string): boolean {
  return materialKind(material) !== 'solid';
}
