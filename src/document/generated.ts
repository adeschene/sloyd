import { linkByRole } from './roleLinks';
import { createDocument, migrateDocument } from './document';
import type { SloydDocument } from './document';
import { DIMENSION_ORDER, MAX_MAGNITUDE, SNAP_INCHES, axisDimensions } from './geometry';
import { nextId } from './ids';
import { cleanName as clean, uniqueName } from './names';
import { NAME_SEPARATOR } from './tree';
import { DIRS, taperCutsFor } from './taperWorld';
import type { Dir, WorldTaper } from './taperWorld';
import { angleCutsFor, sortAngleCuts } from './angleWorld';
import type { ExactAngles, WorldBevel, WorldChamfer, WorldMiter } from './angleWorld';
import { boardBodies } from './bodies';
import { builtInCatalog, catalogOf, woodIds } from './materials';
import type { MaterialCatalog } from './materials';
import { holeRowsFor, sameHoles, sortHoleRows } from './holeWorld';
import { CURVE_SEGMENTS_MAX, copyCurve, deriveCurveKind } from './curves';
import { CAPS, curveChords } from './caps';
import { archStations, curvesFor, sameWorldCurve, sortCurves } from './curveWorld';
import { PROFILE_KINDS, copyProfile } from './profiles';
import { profilesFor, sameWorldProfile, sortProfiles } from './profileWorld';
import { bandsCarriedBy, curvesCarriedBy, profilesCarriedBy } from './featureCarry';
import { BUILT_IN_BAND, BUILT_IN_BAND_ID, copyBand } from './bandModel';
import { bandsFor, edgingKeyOf, mintBandTypes } from './bandWorld';
import { copyHardwareUse } from './hardwareModel';
import type { KeptParts } from './leanKeep';
import type { Band, BandType, Board, BoardGlueUp, CornerRule, CurveCut, CustomMaterial, Definition, Dimension, Grain, HardwareType, HardwareUse, HoleRow, Instance, Posture, ProfileCut, ProfileKind, Rotation } from './types';

/**
 * What the model sends back (spec §4.1). The model thinks in WORLD BOXES —
 * a min-corner and an extent along each world axis — and never in Sloyd's
 * length/width/thickness + posture + rotation encoding, which is ours to
 * derive (`orient`). Vectors are objects, not tuples, because structured
 * outputs cannot constrain an array's length.
 */
export interface Vec3 { x: number; y: number; z: number }
export type MaterialKey = string;
/** TS-only (never in the schema; parseDesign's fresh object drops it). Set by Refine's carryFromOriginal. */
export interface PartCarry {
  /** Present iff the original has any hole, curve, profile or band: the ORIGINAL part's encoding (spec §3.2) and its world
   *  extents (`boardExtents`), which `keptFrame` ranks a holes-only part's returned box against (residual R1). */
  frame?: { posture: Posture; rotation: Rotation; extents: [number, number, number] };
  /** The original's stored hole rows, for the exact-row map only (AI-holes spec §3.3): never written to the output as
   *  such — the model authors holes; a returned row that IS one of these, on the new part, is restored as it was. */
  originalHoles: HoleRow[];
  /** The original's stored profiles, for the exact-entry map only (AI-profiles spec §3.4), as `originalHoles`: a returned
   *  profile whose world form on the new part IS one of these is restored as it was (id and stored ends). */
  originalProfiles: ProfileCut[];
  /** The original's stored curves, for the exact-entry map only (AI-curves spec §4.3), as `originalProfiles`. */
  originalCurves: CurveCut[];
  /** The ORIGINAL had curves (AI-curves spec B1): its profiles and bands are then carried, whatever the model does with its
   *  curves, because the model was never shown them. */
  hadCurves: boolean;
  /** `curves` holds the original's curves only when they are CARRIED (one has no design form, `curvesCarried`; AI-curves
   *  spec §5.1), else []; `profiles` only when they are CARRIED (curves or any run on two sides; AI-profiles spec R6.3);
   *  `bands` only for a part with curves (AI-bands spec §4.1). */
  curves: CurveCut[]; profiles: ProfileCut[]; bands: Band[]; cornerRule: CornerRule; hardware: HardwareUse[];
}
/** One edge band in world words (AI-bands spec §2.2): the side face banded and an edging key (`edgingKeys`). */
export interface WorldBand { edge: Dir; edging: string }
/**
 * One angle cut or curve as the model writes it (AI-profiles spec R2; AI-curves spec §3.1): the four angle kinds and the
 * three curve kinds share ONE item shape, because the API's compiled grammar pays per distinct object shape (fu 322).
 * `parseDesign` splits it into the internal `tapers`, `miters`, `bevels`, `chamfers` and `curves`; `toWireDesign` merges
 * them back. Per kind: a taper's `dirs` are its sloping faces (1–4), `toward` the thin end, `values` [start, amount]; a
 * miter's `dirs` [end], a bevel's [face], `toward` the long point, `values` [angle]; a chamfer's `dirs` the edge's two
 * faces, `values` its legs in that order, `toward` ignored (written as `dirs[0]`). An arch's or a bow's `dirs` are [edge,
 * through], a corner's its two faces; `values` an arch's [start, end, rise], a bow's [rise], a corner's [radius]; `toward`
 * ignored on all three (written as `dirs[0]`).
 */
export interface WorldAngle { kind: 'taper' | 'miter' | 'bevel' | 'chamfer' | WorldCurve['kind']; dirs: Dir[]; toward: Dir; values: number[] }
/**
 * One curve in world words (AI-curves spec §3.1, §3.2): an `angles` entry of kind `arch`, `bow` or `corner`, its `toward`
 * dropped. Parsed here; converted by curveWorld.ts.
 */
export interface WorldCurve { kind: 'arch' | 'bow' | 'corner'; dirs: Dir[]; values: number[] }
/**
 * One edge profile in world words (AI-profiles spec §2.1): `edge` the two faces meeting at the routed edge (one broad face,
 * one side), `start`/`end` along the edge from the part's `at`. Parsed here; converted by profileWorld.ts.
 */
export interface WorldProfile { edge: Dir[]; kind: ProfileKind; size: number; fillet: number; depth: number; facing: 'face' | 'edge'; allRound: boolean; start: number; end: number }

/** `role` is REQUIRED from the model (parseDesign checks it); optional here so
 *  hand-built fixtures stay terse. Conversion input only — never stored. */
export interface GeneratedPart {
  name: string; role?: string; material: MaterialKey; at: Vec3; size: Vec3;
  /** TS-only, never in the schema: set by Refine's carryFromOriginal from the original part of the same name. parseDesign drops it. */
  grain?: Grain;
  /** TS-only, never in the schema: the original part's features (Refine's carryFromOriginal). parseDesign drops it. */
  carry?: PartCarry;
  /** TS-only, never in the schema: the original part's stored glue-up (stored glue-up spec §7, fu 556; Refine's carryFromOriginal,
   *  beside `grain`). parseDesign drops it; convertPart stores it. */
  glueUp?: BoardGlueUp;
  /** Split by parseDesign from the model's required `angles` (AI-profiles spec R2); optional here like `role`. */
  tapers?: WorldTaper[];
  /** Split from `angles` likewise (AI-angles spec §5.1; AI-profiles spec R2); optional here like `tapers`. */
  miters?: WorldMiter[];
  bevels?: WorldBevel[];
  chamfers?: WorldChamfer[];
  /** Split from `angles` likewise (AI-curves spec §3.2), in array order; optional here like `tapers`. */
  curves?: WorldCurve[];
  /** TS-only, never in the schema: an `angles` entry with the wrong count of `dirs` or `values` for its kind (spec R2,
   *  R6.4), worded for the model; set by parseDesign only when there is one. convertPart rejects the part. */
  angleFaults?: string[];
  /** Required from the model (parseDesign checks it); optional here like `holes` (AI-profiles spec §2.1). Ignored for a part
   *  whose original had curves or a run on two sides (its carried profiles stand, spec R6.3; AI-curves spec B1). */
  profiles?: WorldProfile[];
  /** Required from the model (parseDesign checks it); optional here like `holes` (AI-bands spec §2.2). Ignored for a part
   *  whose original had curves (its carried bands stand; AI-curves spec B1). */
  bands?: WorldBand[];
  /** Required from the model (parseDesign checks it); optional here like `tapers` (AI-holes spec §2.1). */
  holes?: WorldHoleRow[];
}
/**
 * One hole row in world words (AI-holes spec §2.1): drilled into `face`, the FIRST centre at `offset` from the part's
 * `at` along the world axes (on the face plane), continuing `toward` for `count` holes `pitch` apart. `through` means
 * `depth` is ignored. The converter (holeWorld.ts) derives the stored `HoleRow` and checks every number.
 */
export interface WorldHoleRow {
  face: Dir; diameter: number; depth: number; through: boolean; offset: Vec3; toward: Dir; count: number; pitch: number;
  /** A blind hole's bottom, the Bottom select's three (brad-point spec §6, fu 1081; fu 1078's boolean `point` before it):
   *  `twist` a twist bit's cone, `brad` a brad point's spur, `flat`. Required from the model (`isHole` checks it); optional
   *  here, absent read as flat. Mirrors the stored `HoleRow.point`, used only where `pointHonoured` says. */
  bottom?: HoleBottom;
}
/** The design form's hole bottoms (brad-point spec §6), in the Bottom select's order. */
const HOLE_BOTTOMS = ['flat', 'twist', 'brad'] as const;
export type HoleBottom = typeof HOLE_BOTTOMS[number];
/** Where an assembly's local origin goes in the world. No turn (spec §2). */
export interface GeneratedPlacement { name: string; at: Vec3 }
/** Parts in the assembly's OWN frame, placed by translation; one level, parts only. */
/** TS-only (never in the schema): the original definition's hardware, set by Refine's carryFromOriginal. */
export interface AssemblyCarry { hardware: HardwareUse[] }
export interface GeneratedAssembly { name: string; parts: GeneratedPart[]; placements: GeneratedPlacement[]; carry?: AssemblyCarry }
/** `assemblies` is REQUIRED from the model; optional here for the same reason as `role`. */
export interface GeneratedDesign { name: string; parts: GeneratedPart[]; assemblies?: GeneratedAssembly[] }
/** `detail` is the whole message, set for `'taper'`, `'angle'`, `'curve'`, `'hole'`, `'band'` and `'profile'`. */
export interface RejectedPart { name: string; reason: 'not-finite' | 'too-small' | 'unplaced' | 'empty' | 'taper' | 'angle' | 'curve' | 'hole' | 'band' | 'profile'; detail?: string }

/** A world point/extent: defined ONCE in `$defs.vec3` and referenced (fu 322: the compiled-grammar cap, AI-bands probe 2). */
const vec3Def = {
  type: 'object',
  properties: { x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } },
  required: ['x', 'y', 'z'],
  additionalProperties: false,
};

/** A world direction: defined ONCE in `$defs` and referenced (see DESIGN_SCHEMA). */
const dirSchema = { $ref: '#/$defs/dir' };
const vec3Schema = { $ref: '#/$defs/vec3' };
const ANGLE_KINDS = ['taper', 'miter', 'bevel', 'chamfer', 'arch', 'bow', 'corner'] as const;
/** One taper, miter, bevel, chamfer, arch, bow or corner in world words, all seven in ONE item shape (`WorldAngle`;
 *  AI-profiles spec R2; AI-curves spec §3.1: the curves are three enum values, no new shape).
 *  Counts are parseDesign's to check (a wrong count rejects the part, `angleFaults`); the rest is the converters'. */
const angleSchema = {
  type: 'object',
  properties: { kind: { type: 'string', enum: [...ANGLE_KINDS] }, dirs: { type: 'array', items: dirSchema }, toward: dirSchema, values: { type: 'array', items: { type: 'number' } } },
  required: ['kind', 'dirs', 'toward', 'values'],
  additionalProperties: false,
};

/** One profile in world words (AI-profiles spec §2.1); the converter checks directions and numbers. */
const profileSchema = {
  type: 'object',
  properties: {
    edge: { type: 'array', items: dirSchema }, kind: { type: 'string', enum: [...PROFILE_KINDS] }, size: { type: 'number' },
    fillet: { type: 'number' }, depth: { type: 'number' }, facing: { type: 'string', enum: ['face', 'edge'] },
    allRound: { type: 'boolean' }, start: { type: 'number' }, end: { type: 'number' },
  },
  required: ['edge', 'kind', 'size', 'fillet', 'depth', 'facing', 'allRound', 'start', 'end'],
  additionalProperties: false,
};
/** One hole row in world words (AI-holes spec §2.1); the converter checks directions and numbers. */
const holeSchema = {
  type: 'object',
  properties: {
    face: dirSchema, diameter: { type: 'number' }, depth: { type: 'number' }, through: { type: 'boolean' },
    offset: vec3Schema, toward: dirSchema, count: { type: 'number' }, pitch: { type: 'number' }, bottom: { type: 'string', enum: [...HOLE_BOTTOMS] },
  },
  required: ['face', 'diameter', 'depth', 'through', 'offset', 'toward', 'count', 'pitch', 'bottom'],
  additionalProperties: false,
};

/** One band in world words (AI-bands spec §2.2): the side face, and an edging from a closed enum (§3.1). */
const bandSchemaFor = (edgings: readonly string[]) => ({
  type: 'object',
  properties: { edge: dirSchema, edging: { type: 'string', enum: [...edgings] } },
  required: ['edge', 'edging'],
  additionalProperties: false,
});

/**
 * The edging choices (AI-bands spec §3.1), built per call as the material enum is: `veneer` (the built-in Iron-on),
 * the project's other band types by id (stored order; `edgingKeyOf`, fu 433), then `solid <id>` for every solid material in the catalog.
 */
export function edgingKeys(catalog: MaterialCatalog, bandTypes: readonly BandType[]): string[] {
  return [
    'veneer',
    ...bandTypes.filter((t) => t.id !== BUILT_IN_BAND_ID).map((t) => edgingKeyOf(t.id)),
    ...catalog.ids.filter((id) => catalog.get(id)?.kind === 'solid').map((id) => `solid ${id}`),
  ];
}

/** The part, its material enum from a catalog's ids: the built-ins (from MATERIALS, glass apart), then a project's custom materials for Refine. Key order is pinned byte for byte (fu 322). */
const partSchemaFor = (materials: readonly string[], edgings: readonly string[]) => ({
  type: 'object',
  properties: {
    name: { type: 'string' },
    role: { type: 'string' },
    material: { type: 'string', enum: [...materials] },
    at: vec3Schema,
    size: vec3Schema,
    angles: { type: 'array', items: angleSchema },
    holes: { type: 'array', items: holeSchema },
    bands: { type: 'array', items: bandSchemaFor(edgings) },
    profiles: { type: 'array', items: profileSchema },
  },
  required: ['name', 'role', 'material', 'at', 'size', 'angles', 'holes', 'bands', 'profiles'],
  additionalProperties: false,
});

/**
 * The part and the direction are defined ONCE, in `$defs`, and referenced: the API compiles the schema into a grammar
 * and refuses one that grows too large (400 "The compiled grammar is too large"). Measured 2026-10-14 with the miter,
 * bevel and chamfer arrays: written out inline (the part twice, loose and in assemblies) it was refused; with `$defs`
 * it compiled. A new part field or enum costs once here, not twice.
 *
 * `catalog`: Generate passes the built-ins (the schema it always had, byte for byte); Refine passes the project's
 * catalog so its custom materials are choosable (custom materials spec §6), and its band types (`edging` enum). `glass`: offered only
 * to Refine, for a project with a glass part (`hasGlass`, glass spec G6).
 */
export function designSchema(catalog: MaterialCatalog = builtInCatalog(), bandTypes: readonly BandType[] = [BUILT_IN_BAND], glass = false): Record<string, unknown> {
  return {
    $defs: { dir: { type: 'string', enum: [...DIRS] }, vec3: vec3Def, part: partSchemaFor(glass ? catalog.ids : woodIds(catalog), edgingKeys(catalog, bandTypes)) },
    type: 'object',
    properties: {
      name: { type: 'string' },
      parts: { type: 'array', items: { $ref: '#/$defs/part' } },
      assemblies: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            parts: { type: 'array', items: { $ref: '#/$defs/part' } },
            placements: {
              type: 'array',
              items: {
                type: 'object',
                properties: { name: { type: 'string' }, at: vec3Schema },
                required: ['name', 'at'],
                additionalProperties: false,
              },
            },
          },
          required: ['name', 'parts', 'placements'],
          additionalProperties: false,
        },
      },
    },
    required: ['name', 'parts', 'assemblies'],
    additionalProperties: false,
  };
}
export const DESIGN_SCHEMA: Record<string, unknown> = designSchema();

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isVec3 = (v: unknown): v is Vec3 =>
  isObj(v) && (['x', 'y', 'z'] as const).every((k) => typeof v[k] === 'number');

const isDir = (v: unknown) => (DIRS as readonly unknown[]).includes(v);
// Types only: a wrong COUNT for the kind is a per-part shape fault (`angleFaultOf`), never a whole-response refusal.
const isAngle = (a: unknown): boolean => isObj(a) && (ANGLE_KINDS as readonly unknown[]).includes(a.kind) &&
  Array.isArray(a.dirs) && a.dirs.every(isDir) && isDir(a.toward) && Array.isArray(a.values) && a.values.every((n) => typeof n === 'number');
const isProfile = (p: unknown): boolean => isObj(p) && Array.isArray(p.edge) && p.edge.every(isDir) &&
  (PROFILE_KINDS as readonly unknown[]).includes(p.kind) && (p.facing === 'face' || p.facing === 'edge') && typeof p.allRound === 'boolean' &&
  (['size', 'fillet', 'depth', 'start', 'end'] as const).every((k) => typeof p[k] === 'number');

/** How many `dirs` and `values` each kind takes (spec R2's table): the counts the old four-array form accepted; the
 *  curves' from AI-curves spec §3.1. */
const ANGLE_COUNTS: Record<WorldAngle['kind'], { dirs: [number, number]; values: number }> = {
  taper: { dirs: [1, 4], values: 2 }, miter: { dirs: [1, 1], values: 1 }, bevel: { dirs: [1, 1], values: 1 }, chamfer: { dirs: [2, 2], values: 2 },
  arch: { dirs: [2, 2], values: 3 }, bow: { dirs: [2, 2], values: 1 }, corner: { dirs: [2, 2], values: 1 },
};
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
/** The shape fault of a wrong count for its kind, worded for the model (`has a miter with 2 directions; a miter takes 1`;
 *  `an arch`), or null. */
function angleFaultOf(a: WorldAngle): string | null {
  const { dirs: [lo, hi], values } = ANGLE_COUNTS[a.kind];
  const an = a.kind === 'arch' ? 'an' : 'a';
  if (a.dirs.length < lo || a.dirs.length > hi) return `has ${an} ${a.kind} with ${plural(a.dirs.length, 'direction')}; ${an} ${a.kind} takes ${lo === hi ? lo : `${lo} to ${hi}`}`;
  if (a.values.length !== values) return `has ${an} ${a.kind} with ${plural(a.values.length, 'value')}; ${an} ${a.kind} takes ${values}`;
  return null;
}
/** A fault `angleFaultOf` wrote for a taper entry: its reason is `'taper'`. */
const isTaperFault = (f: string) => f.startsWith('has a taper ');
/** A fault `angleFaultOf` wrote for a curve entry: its reason is `'curve'` (AI-curves spec §3.2), every other kind's `'angle'`. */
const isCurveFault = (f: string) => f.startsWith('has an arch ') || f.startsWith('has a bow ') || f.startsWith('has a corner ');
const isCurveKind = (k: WorldAngle['kind']): k is WorldCurve['kind'] => k === 'arch' || k === 'bow' || k === 'corner';
const isHole = (h: unknown): boolean => isObj(h) && isDir(h.face) && isDir(h.toward) && typeof h.through === 'boolean' && (HOLE_BOTTOMS as readonly unknown[]).includes(h.bottom) &&
  isVec3(h.offset) && (['diameter', 'depth', 'count', 'pitch'] as const).every((k) => typeof h[k] === 'number');

const isBand = (b: unknown, edgings: ReadonlySet<string>): boolean => isObj(b) && isDir(b.edge) && typeof b.edging === 'string' && edgings.has(b.edging);

const isPart = (p: unknown, catalog: MaterialCatalog, edgings: ReadonlySet<string>): boolean =>
  isObj(p) && typeof p.name === 'string' && typeof p.role === 'string' && typeof p.material === 'string' &&
  catalog.get(p.material) !== undefined && isVec3(p.at) && isVec3(p.size) &&
  Array.isArray(p.angles) && p.angles.every(isAngle) && Array.isArray(p.holes) && p.holes.every(isHole) &&
  Array.isArray(p.bands) && p.bands.every((b) => isBand(b, edgings)) && Array.isArray(p.profiles) && p.profiles.every(isProfile);
const isPlacement = (p: unknown): boolean => isObj(p) && typeof p.name === 'string' && isVec3(p.at);
const isAssembly = (a: unknown, catalog: MaterialCatalog, edgings: ReadonlySet<string>): boolean =>
  isObj(a) && typeof a.name === 'string' && Array.isArray(a.parts) && a.parts.every((p) => isPart(p, catalog, edgings)) &&
  Array.isArray(a.placements) && a.placements.every(isPlacement);

const vec = (o: unknown): Vec3 => { const v = o as Vec3; return { x: v.x, y: v.y, z: v.z }; };
/** A part as the model writes it: `angles` merged (spec R2); `profiles` required. */
type WirePart = Omit<GeneratedPart, 'tapers' | 'miters' | 'bevels' | 'chamfers' | 'curves' | 'angleFaults' | 'grain' | 'carry'> & { angles: WorldAngle[] };
const partOf = (o: unknown): GeneratedPart => {
  const p = o as WirePart;
  // Split `angles` by kind, in array order (spec R2; AI-curves spec §3.2); an entry with the wrong count for its kind goes
  // to angleFaults only.
  const tapers: WorldTaper[] = [], miters: WorldMiter[] = [], bevels: WorldBevel[] = [], chamfers: WorldChamfer[] = [], curves: WorldCurve[] = [];
  const angleFaults: string[] = [];
  for (const a of p.angles) {
    const fault = angleFaultOf(a);
    if (fault) { angleFaults.push(fault); continue; }
    const [d0, d1] = a.dirs as [Dir, Dir];
    if (isCurveKind(a.kind)) curves.push({ kind: a.kind, dirs: [...a.dirs], values: [...a.values] });
    else if (a.kind === 'taper') tapers.push({ faces: [...a.dirs], toward: a.toward, start: a.values[0]!, amount: a.values[1]! });
    else if (a.kind === 'miter') miters.push({ end: d0, longPoint: a.toward, angle: a.values[0]! });
    else if (a.kind === 'bevel') bevels.push({ face: d0, longPoint: a.toward, angle: a.values[0]! });
    else chamfers.push({ edge: [d0, d1], legs: [a.values[0]!, a.values[1]!] });
  }
  return { name: p.name, role: p.role, material: p.material, at: vec(p.at), size: vec(p.size),
    tapers, miters, bevels, chamfers, curves, ...(angleFaults.length > 0 ? { angleFaults } : {}),
    holes: (p.holes ?? []).map((h) => ({ face: h.face, diameter: h.diameter, depth: h.depth, through: h.through, offset: vec(h.offset),
      toward: h.toward, count: h.count, pitch: h.pitch, bottom: h.bottom })),
    bands: (p.bands ?? []).map((b) => ({ edge: b.edge, edging: b.edging })),
    profiles: (p.profiles ?? []).map((f) => ({ edge: [...f.edge], kind: f.kind, size: f.size, fillet: f.fillet, depth: f.depth, facing: f.facing,
      allRound: f.allRound, start: f.start, end: f.end })) };
};

/** The wire form of one internal part (spec R6.4): schema key order; `angles` merged tapers, miters, bevels, chamfers,
 *  then curves (AI-curves spec §3.2), a curve's `toward` written as `dirs[0]`. */
const wirePart = (p: GeneratedPart): WirePart => ({
  name: p.name, role: p.role ?? '', material: p.material, at: vec(p.at), size: vec(p.size),
  angles: [
    ...(p.tapers ?? []).map((t): WorldAngle => ({ kind: 'taper', dirs: [...t.faces], toward: t.toward, values: [t.start, t.amount] })),
    ...(p.miters ?? []).map((m): WorldAngle => ({ kind: 'miter', dirs: [m.end], toward: m.longPoint, values: [m.angle] })),
    ...(p.bevels ?? []).map((m): WorldAngle => ({ kind: 'bevel', dirs: [m.face], toward: m.longPoint, values: [m.angle] })),
    ...(p.chamfers ?? []).map((c): WorldAngle => ({ kind: 'chamfer', dirs: [c.edge[0], c.edge[1]], toward: c.edge[0], values: [c.legs[0], c.legs[1]] })),
    ...(p.curves ?? []).map((c): WorldAngle => ({ kind: c.kind, dirs: [...c.dirs], toward: c.dirs[0]!, values: [...c.values] })),
  ],
  holes: (p.holes ?? []).map((h) => ({ face: h.face, diameter: h.diameter, depth: h.depth, through: h.through, offset: vec(h.offset),
    toward: h.toward, count: h.count, pitch: h.pitch, bottom: h.bottom ?? 'flat' })),
  bands: (p.bands ?? []).map((b) => ({ edge: b.edge, edging: b.edging })),
  profiles: (p.profiles ?? []).map((f) => ({ edge: [...f.edge], kind: f.kind, size: f.size, fillet: f.fillet, depth: f.depth, facing: f.facing,
    allRound: f.allRound, start: f.start, end: f.end })),
});

/**
 * The design as the model reads and writes it (AI-profiles spec R6.4), the ONE serialiser for `refineMessage` and the
 * estimate: the four angle arrays and `curves` merged into `angles` (in the order tapers, miters, bevels, chamfers, curves —
 * each array's own order kept, so an echo round-trips; a curve's `toward` written as `dirs[0]`, AI-curves spec §3.2), every
 * required array present, and the TS-only fields (`grain`, `carry`, `angleFaults`, an assembly's `carry`) dropped.
 * `parseDesign(toWireDesign(d))` gives `d`'s parts back.
 */
export function toWireDesign(d: GeneratedDesign): unknown {
  return {
    name: d.name,
    parts: d.parts.map(wirePart),
    assemblies: (d.assemblies ?? []).map((a) => ({ name: a.name, parts: a.parts.map(wirePart), placements: a.placements.map((pl) => ({ name: pl.name, at: vec(pl.at) })) })),
  };
}

/**
 * Shape check on the parsed output. The API enforces the schema, but this is
 * the client's own gate — a provider without structured outputs, or a
 * truncated stream, must not reach the converter. Numbers are only checked
 * for TYPE here; non-finite values are the converter's to reject per part.
 * A design with no parts anywhere (loose or in an assembly) is unusable.
 * A material must be in `catalog` (Refine: the project's, custom materials spec §6; otherwise the built-ins), and a band's
 * `edging` one of `edgingKeys(catalog, bandTypes)`.
 */
export function parseDesign(json: unknown, catalog: MaterialCatalog = builtInCatalog(), bandTypes: readonly BandType[] = [BUILT_IN_BAND]): GeneratedDesign | null {
  const edgings = new Set(edgingKeys(catalog, bandTypes));
  if (!isObj(json) || typeof json.name !== 'string' || !Array.isArray(json.parts) || !Array.isArray(json.assemblies)) return null;
  if (!json.parts.every((p) => isPart(p, catalog, edgings)) || !json.assemblies.every((a) => isAssembly(a, catalog, edgings))) return null;
  const total = json.parts.length + (json.assemblies as { parts: unknown[] }[]).reduce((n, a) => n + a.parts.length, 0);
  if (total === 0) return null;
  // A fresh object with ONLY the schema's fields, so nothing the model adds
  // (a `grain`, say) reaches the converter.
  return {
    name: json.name,
    parts: json.parts.map(partOf),
    assemblies: (json.assemblies as { name: string; parts: unknown[]; placements: { name: string; at: unknown }[] }[]).map((a) => ({
      name: a.name,
      parts: a.parts.map(partOf),
      placements: a.placements.map((pl) => ({ name: pl.name, at: vec(pl.at) })),
    })),
  };
}

const snap = (v: number) => Math.round(v / SNAP_INCHES) * SNAP_INCHES;

/** Re-exported: its home is geometry.ts, so holeWorld.ts can read it without an import cycle (final review I2). */
export { MAX_MAGNITUDE };
const usable = (v: number) => Number.isFinite(v) && Math.abs(v) <= MAX_MAGNITUDE;


const POSTURE_FOR_UP: Record<Dimension, Posture> = {
  thickness: 'flat',
  width: 'on-edge',
  length: 'upright',
};

/**
 * World extents → Sloyd's encoding. Longest side is length, shortest is
 * thickness. Three postures × two rotations cover all six assignments of
 * dimensions to axes, so this is total; the rotation is found by asking the
 * ONE mapping (`axisDimensions`) which of the two reproduces the target,
 * rather than restating that mapping here. Ties sort by axis index, so the
 * choice is deterministic — and any choice has identical extents.
 */
export function orient(size: [number, number, number]): Pick<Board, 'length' | 'width' | 'thickness' | 'posture' | 'rotation'> {
  const order = [0, 1, 2].sort((a, b) => size[b] - size[a] || a - b);
  const onAxis: Dimension[] = [];
  onAxis[order[0]] = 'length';
  onAxis[order[1]] = 'width';
  onAxis[order[2]] = 'thickness';
  const dims = { length: size[order[0]], width: size[order[1]], thickness: size[order[2]] };
  const posture = POSTURE_FOR_UP[onAxis[1]];
  for (const rotation of [0, 90] as Rotation[]) {
    const probe = { ...dims, posture, rotation } as Board;
    const got = axisDimensions(probe);
    if (got[0] === onAxis[0] && got[2] === onAxis[2]) return { ...dims, posture, rotation };
  }
  // Unreachable: DIMENSION_ORDER has three entries and two rotations swap the
  // two horizontals. Kept as a loud failure rather than a silent default.
  throw new Error(`orient: no encoding for ${DIMENSION_ORDER.join('/')} ${size.join('x')}`);
}

/**
 * World extents → Sloyd's encoding in a GIVEN frame (refine-features spec §3.2): a carried part keeps the original's
 * posture and rotation, and the dimension `axisDimensions` puts on world axis k takes `size[k]` — the same box, the
 * original's hand, so board-local features stay on the same wood. The turn table is read, never restated.
 */
export function frameFor(size: [number, number, number], frame: { posture: Posture; rotation: Rotation }): Pick<Board, 'length' | 'width' | 'thickness' | 'posture' | 'rotation'> {
  const dims = axisDimensions({ posture: frame.posture, rotation: frame.rotation } as Board);
  const out = { posture: frame.posture, rotation: frame.rotation } as Pick<Board, 'length' | 'width' | 'thickness' | 'posture' | 'rotation'>;
  dims.forEach((d, k) => { out[d] = size[k]!; });
  return out;
}

/** `carry`: the design part's carry, when it had one (Refine), matched by the stored id it was minted with, so `carriedInResult`
 *  reads what was carried under the RESULT's flat name (AI-curves spec B10; final review I1). */
export interface AuthoredPart { label: string; assembly: string | null; placement: string | null; carry?: PartCarry }
/** What the model wrote, for naming violations back to it (spec §5.3). */
export interface Authored {
  /** Flat display name (as flatDocument names it) → what the model wrote. */
  parts: Map<string, AuthoredPart>;
  /** Assembly label → its placements' STORED (deduped) names, in order. */
  placements: Map<string, string[]>;
}

type Vec = [number, number, number];

/** migrateDocument also coerces grain, so this guard is belt-and-braces. */
const isGrain = (g: unknown): g is Grain => (DIMENSION_ORDER as readonly unknown[]).includes(g);

/**
 * Snap, check, encode one part; null (and a rejection) when unusable. A value in
 * `exact` (Refine: the original's own numbers) is kept as it is (refine spec §4).
 */
function convertPart(p: GeneratedPart, label: string, rejected: RejectedPart[], idOf: (key: string) => string, exact?: ReadonlySet<number>, exactAngles?: ExactAngles): Omit<Board, 'id'> | null {
  // Checked AFTER the snap: a finite value near Number.MAX_VALUE overflows
  // to Infinity on the division by SNAP_INCHES. Covers NaN/±Infinity too,
  // and anything beyond MAX_MAGNITUDE.
  const snapped = [p.at.x, p.at.y, p.at.z, p.size.x, p.size.y, p.size.z].map((v) => (exact?.has(v) ? v : snap(v)));
  if (!snapped.every(usable)) {
    rejected.push({ name: label, reason: 'not-finite' });
    return null;
  }
  const [ax, ay, az, sx, sy, sz] = snapped;
  if (sx <= 0 || sy <= 0 || sz <= 0) {
    rejected.push({ name: label, reason: 'too-small' });
    return null;
  }
  // A wrong count for its kind in `angles` (AI-profiles spec R2, R6.4; AI-curves spec §3.2): a shape fault, the part rejected
  // and fed back. A taper fault decides the reason first, as tapers are converted first below; then a curve fault.
  if (p.angleFaults && p.angleFaults.length > 0) {
    const fault = p.angleFaults.find(isTaperFault) ?? p.angleFaults.find(isCurveFault) ?? p.angleFaults[0]!;
    rejected.push({ name: label, reason: isTaperFault(fault) ? 'taper' : isCurveFault(fault) ? 'curve' : 'angle', detail: `${label} ${fault}.` });
    return null;
  }
  // A part carrying a board-local feature keeps the original's frame (spec §3.2); everything else is encoded by orient.
  const frame = keptFrame(p.carry, [sx, sy, sz]);
  const fields = { name: clean(p.name), material: p.material, grain: isGrain(p.grain) ? p.grain : 'length', cuts: [], position: [ax, ay, az] as Vec,
    ...(frame ? frameFor([sx, sy, sz], frame) : orient([sx, sy, sz])),
    // A carried stored glue-up (fu 556), a fresh copy; absent otherwise.
    ...(p.glueUp ? { glueUp: { strips: p.glueUp.strips } } : {}) };
  // Tapers (spec §2.1): numbers snapped as size is, unless exact; checked after the snap; mapped through taperWorld.
  const tapers = (p.tapers ?? []).map((t) => ({ ...t, start: exact?.has(t.start) ? t.start : snap(t.start), amount: exact?.has(t.amount) ? t.amount : snap(t.amount) }));
  if (!tapers.every((t) => usable(t.start) && usable(t.amount))) {
    // Its own words (fu 313): the 'not-finite' text speaks of a position or size.
    rejected.push({ name: label, reason: 'taper', detail: `${label} has a taper whose start or amount is not a finite number or is beyond 10,000in.` });
    return null;
  }
  const made = taperCutsFor({ id: '', angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [], ...fields } as Board, tapers);
  if ('fault' in made) {
    rejected.push({ name: label, reason: 'taper', detail: `${label} ${made.fault}.` });
    return null;
  }
  // Miters, bevels and chamfers (AI-angles spec §5.2): legs snapped as size is, unless exact; angles through ratioFor.
  const chamfers = (p.chamfers ?? []).map((c) => ({ ...c, legs: c.legs.map((l) => (exact?.has(l) ? l : snap(l))) as [number, number] }));
  if (!chamfers.every((c) => c.legs.every(usable)) || ![...(p.miters ?? []), ...(p.bevels ?? [])].every((m) => Number.isFinite(m.angle))) {
    rejected.push({ name: label, reason: 'angle', detail: `${label} has a miter, bevel or chamfer whose numbers are not finite or are beyond 10,000in.` });
    return null;
  }
  const board = { id: '', angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [], ...fields } as Board;
  const angled = angleCutsFor(board, { miters: p.miters ?? [], bevels: p.bevels ?? [], chamfers }, exactAngles);
  if ('fault' in angled) {
    rejected.push({ name: label, reason: 'angle', detail: `${label} ${angled.fault}.` });
    return null;
  }
  const angleCuts = [...made.cuts, ...sortAngleCuts(angled.cuts)].map((c) => ({ id: nextId(), ...c }));
  // Together they must leave wood (spec §5.2): the part's real bodies are not empty.
  if (angleCuts.length > 0 && boardBodies({ ...board, angleCuts }).length === 0) {
    rejected.push({ name: label, reason: 'angle', detail: `${label} has angle cuts that together leave no wood.` });
    return null;
  }
  // Hole rows (AI-holes spec §3.1): converted on the part as encoded (the carried frame, or orient's); a SHAPE fault
  // rejects the part, a strict fault (holeFaults) does not — the row is stored and holeDesignFaults flags it.
  const derived = holeRowsFor({ ...board, angleCuts }, p.holes ?? [], exact);
  if ('fault' in derived) {
    rejected.push({ name: label, reason: 'hole', detail: `${label} ${derived.fault}.` });
    return null;
  }
  const holes = restoreHoles({ ...board, angleCuts }, derived.rows, frame ? p.carry!.originalHoles : []);
  const c = p.carry;
  // The original part in the kept frame (its box), for the exact-entry maps' match on the ORIGINAL part (Ruling 10).
  const original = frame ? { ...board, angleCuts, ...frameFor(frame.extents, frame) } : undefined;
  // Curves (AI-curves spec §4.1, §4.3, §5.1): from the model's world words on the part as encoded, unless the original's
  // are CARRIED (one has no design form) — then the carried ones stand and the model's are ignored, silently (its design
  // showed none). A SHAPE fault rejects the part; a strict fault (`curveFaults`) does not. Untouched curves come back
  // exactly through the exact-entry map, only in a kept frame; `known` (the original's stored arch distances, kept frame
  // only) keeps an exact station from drifting by an ulp.
  let curves: CurveCut[];
  if (curvesCarriedBy(c)) curves = c!.curves.map(copyCurve);
  else {
    const made = curvesFor({ ...board, angleCuts }, p.curves ?? [], exact, original ? archStations(original, c!.originalCurves) : undefined);
    if ('fault' in made) {
      rejected.push({ name: label, reason: 'curve', detail: `${label} ${made.fault}.` });
      return null;
    }
    curves = restoreCurves({ ...board, angleCuts }, made.curves, frame ? c!.originalCurves : [], original);
  }
  // The curve limit (fu 878, `caps.ts`), before any body is built from them: a model part past it is rejected and fed back,
  // never drawn (the project would be refused at `createProject` anyway, after its checks had built every curve).
  if (curveChords(curves) > CAPS.chordsPerPart) {
    rejected.push({ name: label, reason: 'curve', detail: `${label} has more curve detail than Sloyd can draw: each arc counts ${CURVE_SEGMENTS_MAX} and each line 1, and a part's curves may count ${CAPS.chordsPerPart} in all.` });
    return null;
  }
  // Bands (AI-bands spec §3.2; AI-curves spec B1): from the model's world words on the part as encoded, unless the ORIGINAL
  // had curves — then its carried bands stand and the model's are ignored (its design showed none). A SHAPE fault rejects
  // the part; a band fault (bandFaults) does not — the band is stored and bandDesignFaults flags it. No exact-band map: the
  // canonical bands of the same sides and types ARE the stored ones (controller ruling 2).
  let bands: Band[];
  if (bandsCarried(p)) bands = c!.bands.map(copyBand);
  else {
    const made = bandsFor({ ...board, angleCuts }, p.bands ?? [], idOf);
    if ('fault' in made) {
      rejected.push({ name: label, reason: 'band', detail: `${label} ${made.fault}.` });
      return null;
    }
    bands = made.bands;
  }
  // Profiles (AI-profiles spec §3.2, §3.4, R6.3; AI-curves spec B1): from the model's world words on the part as encoded,
  // unless the part's profiles are CARRIED (its ORIGINAL had curves, or a run on two sides) — then the carried ones stand
  // and the model's are ignored, silently (its design showed none). A SHAPE fault rejects the part; a strict fault does not
  // (profileDesignFaults flags it). Untouched entries come back exactly through the exact-entry map, only in a kept frame.
  let profiles: ProfileCut[];
  if (profilesCarried(p)) profiles = c!.profiles.map(copyProfile);
  else {
    const made = profilesFor({ ...board, angleCuts }, p.profiles ?? [], exact);
    if ('fault' in made) {
      rejected.push({ name: label, reason: 'profile', detail: `${label} ${made.fault}.` });
      return null;
    }
    profiles = restoreProfiles({ ...board, angleCuts }, made.profiles, frame ? c!.originalProfiles : [], original);
  }
  // The carried features, copied again (ids kept, numbers never snapped): on the part BEFORE migrateDocument and
  // linkByRole, so the load gate and sameShared judge the real values (spec §3.3).
  return {
    ...fields, angleCuts,
    holes, curves, profiles,
    bands, cornerRule: c?.cornerRule ?? 'long',
    // A link keeps only a row that came back as it was (hardware-from-holes spec §6): `restoreHoles` returns an untouched row
    // under its ORIGINAL id, every other under a fresh one, so a link naming a changed row is dropped here (carriedSummary says so).
    // The loader (`validateHardware`) would drop the same dangling entries too; this filter is deliberate belt-and-braces,
    // so Refine's result is self-consistent BEFORE migrateDocument and linkByRole judge it (final review D2).
    hardware: c ? c.hardware.filter((u) => u.row === undefined || holes.some((r) => r.id === u.row)).map(copyHardwareUse) : [],
  };
}

/** A part whose bands or profiles are CARRIED, not authored: featureCarry.ts' predicates, the ONE home (`carriedInResult`,
 *  which tells the design faults what was carried, reads them too; final review I1). */
const bandsCarried = (p: GeneratedPart) => bandsCarriedBy(p.carry);
const profilesCarried = (p: GeneratedPart) => profilesCarriedBy(p.carry);

/**
 * The frame a returned part is encoded in (refine-features spec §3.2; final review C1, residual R1; AI-bands spec §4.1;
 * AI-curves spec §5.1, B2), the ONE decision: the original's (`carry.frame`) for a part with CARRIED curves (one has no
 * design form), CARRIED profiles (the original had curves or a run on two sides; AI-profiles spec R6.3) or CARRIED bands
 * (the original had curves and bands), always (a turn of one is `featureTurned`'s fault); for a part whose ONLY frame
 * features are holes, authored curves, and authored profiles and bands (all authored in world words), only while (1) EVERY
 * world extent keeps its rank against the original's — no pair of world axes strictly ordered one way in the original and strictly the other way in the result
 * (a tie on either side may stay or swap) — and (2) the world axis carrying `thickness` is still a smallest extent of the
 * result (ties ok), or the original's thickness was not a smallest extent of the original, and (3) that axis is still a smallest
 * extent among the axes the ORIGINAL tied with it (fu 429). Otherwise the model turned it (onto another face, or about its thickness
 * axis in plan), and its holes, curves, bands and profiles, written in world words, convert in the frame `orient` gives
 * (the exact-row and exact-entry swaps skipped, their stored fields meaning nothing there). Undefined: `orient`.
 */
function keptFrame(carry: PartCarry | undefined, size: [number, number, number]): PartCarry['frame'] {
  const frame = carry?.frame;
  if (!frame || carry!.curves.length > 0 || carry!.profiles.length > 0 || carry!.bands.length > 0) return frame;
  const e = frame.extents;
  // (1) The rank rule (residual R1): no pair of world axes strictly inverted; ties allowed both ways.
  if ([0, 1, 2].some((i) => [0, 1, 2].some((j) => e[i]! < e[j]! && size[i]! > size[j]!))) return undefined;
  // (2) The tie clause (re-review): an original TIED at its smallest extent passes (1) whatever comes back, so the
  // thickness's world axis must still be a smallest extent of the result (ties ok) — unless the original's thickness was
  // not a smallest extent of the original (an oddly encoded original stays as it was on an echo, fu 428 (9)).
  const k = axisDimensions({ posture: frame.posture, rotation: frame.rotation } as Board).indexOf('thickness');
  // (3) fu 429: the thickness's world axis stays a smallest extent WITHIN its tie group in the original (every axis the
  // original tied with it), so the waiver above never keeps a thickness the model grew past the axis it was tied with.
  // Implied by (2)'s first branch; it bites only under the waiver.
  if ([0, 1, 2].some((j) => e[j] === e[k] && size[k]! > size[j]!)) return undefined;
  return size[k] === Math.min(...size) || e[k] !== Math.min(...e) ? frame : undefined;
}

/**
 * The exact-row map (AI-holes spec §3.3): each re-derived row is swapped for the first UNUSED original row of the same
 * part that drills the same holes on the NEW part (`sameHoles`), kept as it was — its id, `alongFrom`, `acrossFrom` and
 * numbers — so an untouched row (or one on a part that only moved) comes back exactly, however a person measured it. Its
 * POINT is the model's (`withPoint`, fu 1078): a point-only change keeps the row, its links and the order.
 * `originals` is empty unless the part kept the original's frame (`keptFrame`): the stored fields mean nothing in
 * another. Every other row gets a fresh id. When EVERY row is restored and none is added or dropped, the ORIGINAL stored
 * order is kept (final review M3: Plans letters and the Holes panel follow `b.holes`' order); otherwise the rows are
 * sorted canonically after the swap (a swapped row's fields can sort apart).
 */
function restoreHoles(board: Board, rows: readonly Omit<HoleRow, 'id'>[], originals: readonly HoleRow[]): HoleRow[] {
  const used = new Map<number, HoleRow['point']>();
  const out = rows.map((r): HoleRow => {
    const i = originals.findIndex((o, k) => !used.has(k) && sameHoles(o, r, board));
    if (i < 0) return { id: nextId(), ...r };
    used.set(i, r.point);
    return withPoint(originals[i]!, r.point);
  });
  if (originals.length > 0 && used.size === rows.length && rows.length === originals.length) return originals.map((o, k) => withPoint(o, used.get(k)!));
  return sortHoleRows(out);
}

/** fu 1078 (design-form-point spec §5, the user's ruling): `sameHoles` is blind to the point, so a matched original keeps its
 *  id, encoding, links and order, and takes the MODEL's point (`true`, `'brad'` (fu 1081), or no key). The design form has no
 *  point angle (bit angle spec §8, fu 1082): the original's `pointAngle` is kept while the model's point is still a twist
 *  point, and dropped with it (never a stray). */
function withPoint(o: HoleRow, point: HoleRow['point']): HoleRow {
  const { point: _p, pointAngle, ...rest } = o;
  return point === true ? { ...rest, point, ...(pointAngle !== undefined ? { pointAngle } : {}) } : point !== undefined ? { ...rest, point } : rest;
}

/**
 * The exact-entry map (AI-profiles spec §3.4), as `restoreHoles`: each converted profile is swapped for the first UNUSED
 * original of the same part whose WORLD form on the NEW part is the same (`sameWorldProfile`; never `sameProfile` on the
 * stored fields — a station's `from` is not in the design form, B1), kept as it was — its id and its stored ends (a stop
 * measured from its far end, a station at exactly 0 or L that reads back as a through end) — so an untouched profile, or one
 * on a part that only moved or was resized along a through run, comes back exactly. `originals` is empty unless the part
 * kept the original's frame (`keptFrame`). Every other entry gets a fresh id. When EVERY entry is restored and none is added
 * or dropped, the ORIGINAL stored order is kept (the holes M3 rule); otherwise the list is sorted canonically.
 * An entry also matches an original's world form on the ORIGINAL part (`original`, the kept frame's box; controller
 * Ruling 10, spec §3.4 "a full-length run stays full-length"): the model echoed the old numbers onto a resized part, so
 * the stored entry is restored as it was — its through ends follow the new extent, a stop keeps the end it is measured from.
 */
function restoreProfiles(board: Board, made: readonly Omit<ProfileCut, 'id'>[], originals: readonly ProfileCut[], original?: Board): ProfileCut[] {
  const used = new Set<number>();
  const out = made.map((r): ProfileCut => {
    const i = originals.findIndex((o, k) => !used.has(k) && (sameWorldProfile(o, r, board) || (original !== undefined && sameWorldProfile(o, r, board, original))));
    if (i < 0) return { id: nextId(), ...r };
    used.add(i);
    return copyProfile(originals[i]!);
  });
  if (originals.length > 0 && used.size === made.length && made.length === originals.length) return originals.map(copyProfile);
  return sortProfiles(out);
}

/**
 * The exact-entry map for curves (AI-curves spec §4.3, B6), as `restoreProfiles`: each converted curve is swapped for the
 * first UNUSED original of the same part whose WORLD form is the same (`sameWorldCurve`; never `sameCurve` on the stored
 * fields — an arch's `from` is not in the design form), on the NEW part or on the ORIGINAL part (`original`, the kept
 * frame's box; Ruling 10), kept as it was — its id and its stored `uFrom`/`vFrom` — so an untouched arch on a part that
 * only moved comes back exactly, and an echoed arch on a resized part stays measured from its stored end. A BOW is matched
 * on the new part only (B6): its world form has no span, so an echoed bow on a lengthened part is re-derived at the new
 * length. `originals` is empty unless the part kept the original's frame (`keptFrame`). Every other curve gets a fresh id.
 * When EVERY curve is restored and none is added or dropped, the ORIGINAL stored order is kept (holes M3); otherwise the
 * list is sorted canonically (`sortCurves`).
 */
function restoreCurves(board: Board, made: readonly Omit<CurveCut, 'id'>[], originals: readonly CurveCut[], original?: Board): CurveCut[] {
  const used = new Set<number>();
  const out = made.map((r): CurveCut => {
    const i = originals.findIndex((o, k) => !used.has(k) && (sameWorldCurve(o, r, board) ||
      (original !== undefined && deriveCurveKind(o, original) !== 'bow' && sameWorldCurve(o, r, board, original))));
    if (i < 0) return { id: nextId(), ...r };
    used.add(i);
    return copyCurve(originals[i]!);
  });
  if (originals.length > 0 && used.size === made.length && made.length === originals.length) return originals.map(copyCurve);
  return sortCurves(out);
}

/**
 * Model output → a trusted TREE document (spec §3). Round first (invariant 25:
 * model output is a FREE value, like a drag), then encode, then build one
 * Definition per assembly and one unturned Instance per placement, then
 * translate the whole design onto the floor with its footprint centred — by a
 * multiple of SNAP_INCHES, shifting loose parts and instance ORIGINS only,
 * never definition-local coordinates (`opts.centre === false` skips the
 * horizontal centring and keeps only the floor rule; `opts.exact` lists values to keep unsnapped; `opts.exactAngles` maps a
 * degree value Refine wrote to the stored slope, AI-angles spec §6.2; `opts.materials`, Refine: the project's custom
 * materials, so the load gate keeps a part naming one instead of falling it back to pine, custom materials spec §6;
 * `opts.bandTypes` / `opts.hardwareTypes`, Refine: the project's, so carried bands and hardware survive the gate; the
 * band types are first widened by `mintBandTypes` over every `edging` the design names, AI-bands spec §3.1; `opts.kept`,
 * Refine: the original's leaning parts and their Shapes, put in as stored, with no floor shift, and a model part reusing
 * one's flat name dropped and listed in `replaced`, splayed legs spec §8; and its box-jointed assemblies, definition and
 * placements, the same way, a model placement or loose part reusing a kept placement's name dropped too, box-joints spec §7, and a
 * model placement reusing a kept root part's name, fu 443) —
 * then migrateDocument, the same gate an imported file passes, which dedupes names (inv 8), checks ids (inv 33) and
 * prunes a custom material no part uses.
 *
 * Every id is minted here with nextId so `roles` (stored part id → role) and
 * the definition → assembly label map survive the load gate.
 */
export function designToDocument(design: GeneratedDesign, opts: { centre?: boolean; exact?: ReadonlySet<number>; exactAngles?: ExactAngles; materials?: readonly CustomMaterial[]; bandTypes?: readonly BandType[]; hardwareTypes?: readonly HardwareType[]; kept?: KeptParts } = {}): {
  doc: SloydDocument; rejected: RejectedPart[]; authored: Authored; replaced: string[];
} {
  const rejected: RejectedPart[] = [];
  // Refine's kept parts (splayed legs spec §8, constraint (e)): a model part reusing a kept part's flat name is DROPPED
  // before anything converts, so the load gate's name dedupe never renames it past the drop. A kept part is a root part,
  // so only a loose part can share its flat name (an assembly part's is `Placement › Part`).
  // A kept ASSEMBLY's placement names join them (box-joints spec §7, Amended, R2): a loose part or a model placement reusing
  // one is dropped, and so is a model placement reusing a kept ROOT part's name (fu 443, the user's ruling 2026-12-08: the model
  // was shown the kept part by that name, so it is an echo, as a loose part is; before, the gate renamed it and nothing said so).
  // A placement is compared EXACTLY (R1: one the gate only TRIMS onto a kept name is renamed, never the kept one). An assembly
  // left with no placement goes silently (it echoed the kept one; never `unplaced`). A loose
  // part is compared with a kept placement in the gate's form (trimmed, blank as `Board`: `validateBoard`'s): the root's dedupe runs parts
  // BEFORE assemblies, so prepending (R1) cannot save a kept placement from a part only whitespace sets apart.
  const keptNames = new Set([...(opts.kept?.names ?? []), ...(opts.kept?.placements ?? [])]);
  const keptPlacementNames = new Set(opts.kept?.placements ?? []);
  const echoes = (n: string) => keptNames.has(n) || keptPlacementNames.has(n.trim() || 'Board');
  const looseNames = design.parts.map((p) => clean(p.name));
  const looseParts = design.parts.filter((_, i) => !echoes(looseNames[i]!));
  const assembliesIn = (design.assemblies ?? []).flatMap((a) => {
    const placements = a.placements.filter((pl) => !keptNames.has(clean(pl.name)));
    if (placements.length === a.placements.length) return [a];
    return placements.length === 0 ? [] : [{ ...a, placements }];
  });
  const replaced = [...new Set([...looseNames.filter(echoes).map((n) => (keptNames.has(n) ? n : n.trim() || 'Board')),
    ...(design.assemblies ?? []).flatMap((a) => a.placements.map((pl) => clean(pl.name)).filter((n) => keptNames.has(n)))])];
  // Every edging key the design names, minted once design-wide BEFORE any part converts (AI-bands spec §3.1, builder check
  // B4), against the catalog parseDesign judged the keys by (controller ruling 1). A part whose bands are carried (its
  // original had curves, AI-curves spec B1) is skipped: its bands are ignored, and an edging it names must not leave an
  // orphan type in the project's list.
  const keys = [...looseParts, ...assembliesIn.flatMap((a) => a.parts)]
    .filter((p) => !bandsCarried(p)).flatMap((p) => (p.bands ?? []).map((b) => b.edging));
  const minted = mintBandTypes(keys, opts.bandTypes ?? [BUILT_IN_BAND], catalogOf({ materials: opts.materials ?? [] }));
  const roles = new Map<string, string>();
  // Stored part id → the design part's carry (Refine), for `authored` (final review I1): the id survives the load gate, the name may not.
  const carries = new Map<string, PartCarry>();
  const mint = (p: GeneratedPart, board: Omit<Board, 'id'>): Board => {
    const b: Board = { id: nextId(), ...board };
    const role = (p.role ?? '').trim().toLowerCase();
    if (role) roles.set(b.id, role);
    if (p.carry) carries.set(b.id, p.carry);
    return b;
  };

  const loose: Board[] = looseParts.flatMap((p) => {
    const b = convertPart(p, clean(p.name), rejected, minted.idOf, opts.exact, opts.exactAngles);
    return b ? [mint(p, b)] : [];
  });

  const definitions: Definition[] = [];
  const instances: Instance[] = [];
  const labelOf = new Map<string, string>(); // definition id → assembly label
  const taken: { id: string; name: string }[] = [];
  for (const a of assembliesIn) {
    // Assembly names are the model's handle in feedback, so they are unique
    // among themselves (they are not stored: a Definition has no name).
    const label = uniqueName(clean(a.name).trim() || 'Assembly', taken);
    taken.push({ id: label, name: label });
    const parts = a.parts.flatMap((p) => {
      const b = convertPart(p, `${clean(p.name)} (in assembly ${label})`, rejected, minted.idOf, opts.exact, opts.exactAngles);
      return b ? [mint(p, b)] : [];
    });
    const origins = a.placements.flatMap((pl) => {
      const at = [pl.at.x, pl.at.y, pl.at.z].map((v) => (opts.exact?.has(v) ? v : snap(v))) as Vec;
      const plName = clean(pl.name);
      if (at.every(usable)) return [{ name: plName, at }];
      rejected.push({ name: `${plName} (placement of ${label})`, reason: 'not-finite' });
      return [];
    });
    if (parts.length === 0) { rejected.push({ name: label, reason: 'empty' }); continue; }
    if (origins.length === 0) { rejected.push({ name: label, reason: 'unplaced' }); continue; }
    const def: Definition = { id: nextId(), boards: parts, instances: [], hardware: a.carry ? a.carry.hardware.map(copyHardwareUse) : [] };
    definitions.push(def);
    labelOf.set(def.id, label);
    for (const o of origins) instances.push({ id: nextId(), name: o.name, definition: def.id, position: o.at, rotation: 0 });
  }

  // Bounds over the PLACED world parts. Unturned, so world = origin + local.
  const placed: [Vec, Vec][] = [
    ...loose.map((b) => [b.position, extentsOf(b)] as [Vec, Vec]),
    ...instances.flatMap((i) => definitions.find((d) => d.id === i.definition)!.boards.map((b) => {
      const p = b.position;
      return [[i.position[0] + p[0], i.position[1] + p[1], i.position[2] + p[2]], extentsOf(b as Board)] as [Vec, Vec];
    })),
  ];
  if (placed.length > 0) {
    const min = [0, 1, 2].map((k) => Math.min(...placed.map(([p]) => p[k])));
    const max = [0, 1, 2].map((k) => Math.max(...placed.map(([p, e]) => p[k] + e[k])));
    // Refine passes centre: false, so untouched parts keep the original's
    // coordinates (refine spec §4); the floor rule holds either way — except around KEPT parts (splayed legs spec §8,
    // constraint (b)): they hold their world pose exactly, where the original stood them, so nothing is shifted at all; a
    // kept assembly's placements count as kept parts (box-joints spec §7, Amended).
    // The model's parts never move away from them, nor they from the model's (a part the model put below the floor
    // stays there, for the checks to report).
    const shift = (opts.kept?.boards.length ?? 0) + (opts.kept?.instances.length ?? 0) > 0 ? [0, 0, 0]
      : opts.centre === false
        ? [0, -min[1], 0]
        : [snap(-(min[0] + max[0]) / 2), -min[1], snap(-(min[2] + max[2]) / 2)];
    const move = (p: Vec): Vec => [p[0] + shift[0], p[1] + shift[1], p[2] + shift[2]];
    for (const b of loose) b.position = move(b.position);
    for (const i of instances) i.position = move(i.position);
  }

  const name = design.name.trim() || 'Generated design';
  // Band and hardware types go in BEFORE the load gate, which drops a band or hardware use naming an unknown type
  // (spec §3.3). Band types: always the minted list (the project's, or the built-in, plus any minted); hardware types,
  // absent (Generate), createDocument's default stands.
  // Kept parts go in as stored, with their Shapes, BEFORE the load gate and linkByRole (splayed legs spec §8, constraints
  // (c), (d); inv 56's ordering): FIRST, so the gate's first-wins id and name repairs (invs 33, 8) keep theirs, and with
  // no role, so linkByRole never judges them (their Shapes survive with their ids). A kept assembly's definition and
  // placements likewise go first (box-joints spec §7, Amended, R1).
  const kept = opts.kept;
  // Minting walked every part before any converted (spec §3.1); a type minted HERE for a part, assembly or placement that
  // never landed would be an orphan in the project's list (code review R6, K1). The project's own types all stay.
  const given = new Set((opts.bandTypes ?? [BUILT_IN_BAND]).map((t) => t.id));
  const usedTypes = new Set([...loose, ...definitions.flatMap((d) => d.boards)].flatMap((b) => ('bands' in b ? b.bands.map((x) => x.type) : [])));
  const doc = linkByRole(migrateDocument({
    ...createDocument(name), boards: [...(kept?.boards ?? []), ...loose], instances: [...(kept?.instances ?? []), ...instances],
    definitions: [...(kept?.definitions ?? []), ...definitions], materials: [...(opts.materials ?? [])],
    ...(kept && kept.shapes.length > 0 ? { shapes: kept.shapes } : {}),
    bandTypes: minted.types.filter((t) => given.has(t.id) || usedTypes.has(t.id)).map((t) => ({ ...t })),
    ...(opts.hardwareTypes ? { hardwareTypes: opts.hardwareTypes.map((t) => ({ ...t })) } : {}),
  }), roles);
  return { doc, rejected, authored: authoredIndex(doc, labelOf, carries), replaced };
}

/**
 * Flat display name → authored label. Built from the MIGRATED document's stored
 * (deduped) names with flatDocument's naming rule (`Instance › Part`, one level),
 * so it agrees with displayNames — a test pins the agreement.
 */
function authoredIndex(doc: SloydDocument, labelOf: ReadonlyMap<string, string>, carries: ReadonlyMap<string, PartCarry>): Authored {
  const parts = new Map<string, AuthoredPart>();
  const placements = new Map<string, string[]>();
  const carry = (id: string) => { const c = carries.get(id); return c ? { carry: c } : {}; };
  for (const b of doc.boards) parts.set(b.name, { label: b.name, assembly: null, placement: null, ...carry(b.id) });
  const defs = new Map(doc.definitions.map((d) => [d.id, d]));
  for (const inst of doc.instances) {
    const d = defs.get(inst.definition);
    const label = labelOf.get(inst.definition);
    if (!d || label === undefined) continue;
    placements.set(label, [...(placements.get(label) ?? []), inst.name]);
    for (const b of d.boards) {
      parts.set(`${inst.name}${NAME_SEPARATOR}${b.name}`, { label: `${label}${NAME_SEPARATOR}${b.name}`, assembly: label, placement: inst.name, ...carry(b.id) });
    }
  }
  return { parts, placements };
}

function extentsOf(b: Omit<Board, 'id'>): [number, number, number] {
  const [x, y, z] = axisDimensions(b as Board);
  return [b[x], b[y], b[z]];
}
