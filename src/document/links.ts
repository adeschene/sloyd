import type { Board, Shape } from './types';
import { CUT_GEOMETRY_KEYS } from './cuts';
import { copyAngleCut, sameAngleCut } from './angleCuts';
import { copyHoleRow, sameHoleRow } from './holes';
import { copyTenon, hasTenons, sameTenon } from './roundTenons';
import { copyDovetail, hasDovetails, sameDovetail } from './dovetailModel';
import { copyRectTenon, hasRectTenons, sameRectTenon } from './rectTenons';
import { copyMortise, hasMortises, sameMortise } from './mortises';
import { copyMiterSlot, hasMiterSlots, sameMiterSlot } from './miterSlots';
import { copyMiterKey, hasMiterKeys, sameMiterKey } from './miterKeys';
import { copyBiscuitSlot, hasBiscuitSlots, sameBiscuitSlot } from './biscuitSlots';
import { copyCurve, sameCurve } from './curves';
import { copyProfile, sameProfile } from './profiles';
import { copyBand, sameBands } from './bandModel';
import { copyHardwareUse, sameHardware } from './hardwareModel';

/**
 * Which Board fields a link shares (linking spec §2): the shared ones live in
 * a Shape, the own ones on each part (components spec §2). The ONE table:
 * Shape, ShapedBoard, Link and the write-back all read it, and `satisfies` makes a new
 * Board field fail tsc until it is classified (invariant 40's argument).
 */
export const LINK_FIELDS = {
  id: 'own', name: 'own', position: 'own', rotation: 'own', swing: 'own', shape: 'own', mirrored: 'own',
  length: 'shared', width: 'shared', thickness: 'shared', material: 'shared',
  grain: 'shared', posture: 'shared', cuts: 'shared', angleCuts: 'shared', holes: 'shared', curves: 'shared', profiles: 'shared',
  bands: 'shared', cornerRule: 'shared', hardware: 'shared', lean: 'shared', tenons: 'shared',
  dovetails: 'shared', rectTenons: 'shared', mortises: 'shared', miterSlots: 'shared', miterKeys: 'shared', biscuitSlots: 'shared', glueUp: 'shared',
} as const satisfies Record<keyof Board, 'shared' | 'own'>;

export type SharedField = {
  [K in keyof typeof LINK_FIELDS]: (typeof LINK_FIELDS)[K] extends 'shared' ? K : never;
}[keyof typeof LINK_FIELDS];

export const SHARED_KEYS = (Object.keys(LINK_FIELDS) as (keyof typeof LINK_FIELDS)[])
  .filter((k): k is SharedField => LINK_FIELDS[k] === 'shared');

export type OwnField = Exclude<keyof typeof LINK_FIELDS, SharedField>;

/** Fails tsc when Shape's fields and LINK_FIELDS' shared set drift apart. */
const _shapeMatchesTable: [Exclude<keyof Shape, 'id'>] extends [SharedField] ? ([SharedField] extends [Exclude<keyof Shape, 'id'>] ? true : never) : never = true;
void _shapeMatchesTable;

/**
 * `sameShared` compares every shared field except `cuts`, `angleCuts`, `holes`, `curves`, `profiles`, `bands` and `hardware` with `!==`, which is
 * only right for primitives. This fails tsc if any other shared field is ever
 * not a string or number (invariant 40's argument, one table over): such a
 * field needs its own comparison in `sameShared` before it can be classified.
 * `lean` (an object) is excluded here and compared by value in `sameShared` (exact `x`, `z`, `face` and `square`, schema 25;
 * absent equals absent only), copied by `sharedOf` and `sharedPatch`, and read by value in `resolveBoard` and `groupSignature`. `tenons` (a list,
 * round tenons spec §3.1) likewise: compared in order, ids included, by `sameTenon`; never stored empty. `dovetails` (dovetails
 * spec §3.4) exactly as `tenons`, by `sameDovetail`. `rectTenons` and `mortises` (apron tenons spec §3.1, §3.3, schema 37) likewise, by
 * `sameRectTenon` and `sameMortise`; `miterSlots` (schema 39) and `miterKeys` (keyed miters spec §3, schema 41) by `sameMiterSlot` and
 * `sameMiterKey`; `biscuitSlots` (butt biscuits spec §3.1, schema 43) by `sameBiscuitSlot`. `glueUp` (an object, stored glue-up spec §1,
 * schema 61) exactly as `lean`: by value (`strips`), absent equals absent only, a fresh copy in `sharedOf` and `sharedPatch`.
 */
const _sharedPrimitives: Board[Exclude<SharedField, 'cuts' | 'angleCuts' | 'holes' | 'curves' | 'profiles' | 'bands' | 'hardware' | 'lean' | 'tenons' | 'dovetails' | 'rectTenons' | 'mortises' | 'miterSlots' | 'miterKeys' | 'biscuitSlots' | 'glueUp'>] extends string | number ? true : never = true;
void _sharedPrimitives;

/** A board's shared fields, cuts copied (same ids, new objects) so no two
 *  members ever hold one Cut object. */
export function sharedOf(b: Board): Pick<Board, SharedField> {
  return {
    length: b.length, width: b.width, thickness: b.thickness,
    material: b.material, grain: b.grain, posture: b.posture,
    cuts: b.cuts.map((c) => ({ ...c })),
    angleCuts: b.angleCuts.map(copyAngleCut),
    holes: b.holes.map(copyHoleRow),
    curves: b.curves.map(copyCurve),
    profiles: b.profiles.map(copyProfile),
    bands: b.bands.map(copyBand), cornerRule: b.cornerRule,
    hardware: b.hardware.map(copyHardwareUse),
    // Optional (splayed legs spec §3.1): a fresh object when present, no key at all when absent.
    ...(b.lean ? { lean: { ...b.lean } } : {}),
    // Optional (round tenons spec §3.1): fresh copies when present, no key at all when absent or empty (never `[]`).
    ...(hasTenons(b) ? { tenons: b.tenons!.map(copyTenon) } : {}),
    // Optional (dovetails spec §3.4), as tenons.
    ...(hasDovetails(b) ? { dovetails: b.dovetails!.map(copyDovetail) } : {}),
    // Optional (apron tenons spec §3.1, §3.3), as tenons.
    ...(hasRectTenons(b) ? { rectTenons: b.rectTenons!.map(copyRectTenon) } : {}),
    ...(hasMortises(b) ? { mortises: b.mortises!.map(copyMortise) } : {}),
    // Optional (splined miters spec §3, schema 39), as mortises.
    ...(hasMiterSlots(b) ? { miterSlots: b.miterSlots!.map(copyMiterSlot) } : {}),
    // Optional (keyed miters spec §3, schema 41), as miter slots.
    ...(hasMiterKeys(b) ? { miterKeys: b.miterKeys!.map(copyMiterKey) } : {}),
    // Optional (butt biscuits spec §3.1, schema 43), as miter slots.
    ...(hasBiscuitSlots(b) ? { biscuitSlots: b.biscuitSlots!.map(copyBiscuitSlot) } : {}),
    // Optional (stored glue-up spec §1, schema 61), as lean.
    ...(b.glueUp ? { glueUp: { ...b.glueUp } } : {}),
  };
}

/** The shared part of a patch: what propagates to the other members. A `lean` key present with the value `undefined`
 *  is a REMOVAL and is kept as such (splayed legs spec §3.1, controller ruling 1); an absent key means untouched, as
 *  for every other field. The write-back stores a removal as a deleted key, never `lean: undefined`. `tenons` likewise
 *  (round tenons spec §3.1), a present `[]` read as the same removal: an empty list is never stored. `dovetails` likewise
 *  (dovetails spec §3.4), as do `rectTenons` and `mortises` (apron tenons spec §3.1, §3.3). */
export function sharedPatch(patch: Partial<Board>): Partial<Pick<Board, SharedField>> {
  const out: Partial<Pick<Board, SharedField>> = {};
  for (const k of SHARED_KEYS) if (patch[k] !== undefined) (out as Record<string, unknown>)[k] = patch[k];
  // Copy cuts, as sharedOf does, so no two members ever hold one Cut object.
  if (patch.cuts) out.cuts = patch.cuts.map((c) => ({ ...c }));
  if (patch.angleCuts) out.angleCuts = patch.angleCuts.map(copyAngleCut);
  if (patch.holes) out.holes = patch.holes.map(copyHoleRow);
  if (patch.curves) out.curves = patch.curves.map(copyCurve);
  if (patch.profiles) out.profiles = patch.profiles.map(copyProfile);
  if (patch.bands) out.bands = patch.bands.map(copyBand);
  if (patch.hardware) out.hardware = patch.hardware.map(copyHardwareUse);
  if (hasTenons(patch)) out.tenons = patch.tenons!.map(copyTenon);
  else if ('tenons' in patch) out.tenons = undefined;
  if (hasDovetails(patch)) out.dovetails = patch.dovetails!.map(copyDovetail);
  else if ('dovetails' in patch) out.dovetails = undefined;
  if (hasRectTenons(patch)) out.rectTenons = patch.rectTenons!.map(copyRectTenon);
  else if ('rectTenons' in patch) out.rectTenons = undefined;
  if (hasMortises(patch)) out.mortises = patch.mortises!.map(copyMortise);
  else if ('mortises' in patch) out.mortises = undefined;
  if (hasMiterSlots(patch)) out.miterSlots = patch.miterSlots!.map(copyMiterSlot);
  else if ('miterSlots' in patch) out.miterSlots = undefined;
  if (hasMiterKeys(patch)) out.miterKeys = patch.miterKeys!.map(copyMiterKey);
  else if ('miterKeys' in patch) out.miterKeys = undefined;
  if (hasBiscuitSlots(patch)) out.biscuitSlots = patch.biscuitSlots!.map(copyBiscuitSlot);
  else if ('biscuitSlots' in patch) out.biscuitSlots = undefined;
  if (patch.lean) out.lean = { ...patch.lean };
  else if ('lean' in patch && patch.lean === undefined) out.lean = undefined;
  if (patch.glueUp) out.glueUp = { ...patch.glueUp };
  else if ('glueUp' in patch && patch.glueUp === undefined) out.glueUp = undefined;
  return out;
}

/** Every shared field equal, exactly (stored values, invariant 18). Cuts and angle cuts in
 *  order, by id and every geometry field (CUT_GEOMETRY / ANGLE_CUT_FIELDS). */
export function sameShared(a: Board, b: Board): boolean {
  for (const k of SHARED_KEYS) {
    if (k === 'cuts') {
      if (a.cuts.length !== b.cuts.length) return false;
      for (let i = 0; i < a.cuts.length; i += 1) {
        const ca = a.cuts[i]!;
        const cb = b.cuts[i]!;
        if (ca.id !== cb.id || CUT_GEOMETRY_KEYS.some((f) => ca[f] !== cb[f])) return false;
      }
    } else if (k === 'angleCuts') {
      if (a.angleCuts.length !== b.angleCuts.length) return false;
      for (let i = 0; i < a.angleCuts.length; i += 1) {
        const ca = a.angleCuts[i]!;
        const cb = b.angleCuts[i]!;
        if (ca.id !== cb.id || !sameAngleCut(ca, cb)) return false;
      }
    } else if (k === 'holes') {
      if (a.holes.length !== b.holes.length) return false;
      for (let i = 0; i < a.holes.length; i += 1) {
        const ra = a.holes[i]!;
        const rb = b.holes[i]!;
        if (ra.id !== rb.id || !sameHoleRow(ra, rb)) return false;
      }
    } else if (k === 'curves') {
      if (a.curves.length !== b.curves.length) return false;
      for (let i = 0; i < a.curves.length; i += 1) {
        const ca = a.curves[i]!;
        const cb = b.curves[i]!;
        if (ca.id !== cb.id || !sameCurve(ca, cb)) return false;
      }
    } else if (k === 'profiles') {
      if (a.profiles.length !== b.profiles.length) return false;
      for (let i = 0; i < a.profiles.length; i += 1) {
        const pa = a.profiles[i]!;
        const pb = b.profiles[i]!;
        if (pa.id !== pb.id || !sameProfile(pa, pb)) return false;
      }
    } else if (k === 'bands') {
      if (!sameBands(a.bands, b.bands)) return false;
    } else if (k === 'hardware') {
      if (!sameHardware(a.hardware, b.hardware)) return false;
    } else if (k === 'tenons') {
      // In order, ids included, then every field exact (inv 40, like holes); absent equals absent only.
      const x = a.tenons ?? [];
      const y = b.tenons ?? [];
      if (x.length !== y.length || x.some((t, i) => t.id !== y[i]!.id || !sameTenon(t, y[i]!))) return false;
    } else if (k === 'dovetails') {
      // As tenons (dovetails spec §3.4): in order, ids included, every field exact; absent equals absent only.
      const x = a.dovetails ?? [];
      const y = b.dovetails ?? [];
      if (x.length !== y.length || x.some((d, i) => d.id !== y[i]!.id || !sameDovetail(d, y[i]!))) return false;
    } else if (k === 'rectTenons') {
      // As tenons (apron tenons spec §3.1): in order, ids included, every field exact; absent equals absent only.
      const x = a.rectTenons ?? [];
      const y = b.rectTenons ?? [];
      if (x.length !== y.length || x.some((t, i) => t.id !== y[i]!.id || !sameRectTenon(t, y[i]!))) return false;
    } else if (k === 'mortises') {
      // As tenons (apron tenons spec §3.3), in stored order.
      const x = a.mortises ?? [];
      const y = b.mortises ?? [];
      if (x.length !== y.length || x.some((m, i) => m.id !== y[i]!.id || !sameMortise(m, y[i]!))) return false;
    } else if (k === 'miterSlots') {
      // As mortises (splined miters spec §3), in stored (canonical) order.
      const x = a.miterSlots ?? [];
      const y = b.miterSlots ?? [];
      if (x.length !== y.length || x.some((m, i) => m.id !== y[i]!.id || !sameMiterSlot(m, y[i]!))) return false;
    } else if (k === 'miterKeys') {
      // As miter slots (keyed miters spec §3), in stored (canonical) order.
      const x = a.miterKeys ?? [];
      const y = b.miterKeys ?? [];
      if (x.length !== y.length || x.some((m, i) => m.id !== y[i]!.id || !sameMiterKey(m, y[i]!))) return false;
    } else if (k === 'biscuitSlots') {
      // As miter slots (butt biscuits spec §3.1), in stored (canonical) order.
      const x = a.biscuitSlots ?? [];
      const y = b.biscuitSlots ?? [];
      if (x.length !== y.length || x.some((m, i) => m.id !== y[i]!.id || !sameBiscuitSlot(m, y[i]!))) return false;
    } else if (k === 'lean') {
      // By value, exact, `square` included (square-set legs spec §3.1); absent equals absent only (spec §3.1).
      if (a.lean === undefined || b.lean === undefined) {
        if (a.lean !== b.lean) return false;
      } else if (a.lean.x !== b.lean.x || a.lean.z !== b.lean.z || a.lean.face !== b.lean.face || a.lean.square !== b.lean.square) {
        return false;
      }
    } else if (k === 'glueUp') {
      // By value (stored glue-up spec §1); absent equals absent only.
      if (a.glueUp?.strips !== b.glueUp?.strips) return false;
    } else if (a[k] !== b[k]) {
      return false;
    }
  }
  return true;
}

/** `shape`: the shape Link will reuse (the source's, else a selected member's), or null to mint one. */
export interface LinkPlan { source: Board; members: string[]; changing: string[]; shape: string | null }

/** Link would do something wrong, so it does nothing and says why (the panel shows `refused`). */
export interface LinkRefusal { refused: string }

/** Mirrored-instances spec §4 (amended): one Shape cannot serve both hands. */
export const LINK_ACROSS_MIRROR = "Can't link parts on opposite sides of a mirror.";

/**
 * What Link will do (linking spec §3.1). The ONE decider, used by the store's
 * linkBoards AND the panel's "will match" line, so the two cannot disagree.
 * The source is the FIRST selected part; any selected part that is already
 * linked brings its whole link. Reads WORLD parts, whose `shape` names the
 * shape each uses (components spec §3.2). Null for fewer than two parts, or
 * when the members already use one shape and match (a no-op, invariant 4).
 *
 * `keyOf` maps a world part's id to where it is STORED (treeEdit's storageKey,
 * which this layer cannot import). When given, members that are all placements
 * of ONE stored part are refused too: linking them would mint a one-user shape
 * (fu 231). Without it, ids are taken to be distinct stored parts.
 *
 * `mirroredOf` says whether an occurrence sits under an odd number of mirrors
 * (tree's `mirroredAt`, which this layer cannot import). A Shape's cuts are
 * stored once, so a user under the other parity shows them mirror-imaged
 * (mirrored-instances spec §4, amended). A member whose STORED part also sits on
 * the source's side is fine: its other-side occurrences are a live mirrored copy
 * of it, the feature itself. Only a member whose stored part has NO occurrence
 * on the source's side would show the source's cuts mirror-imaged, so Link is
 * refused with LINK_ACROSS_MIRROR (every member counts, those a linked part
 * brings along included: each becomes a user). A PICKED part on the other side
 * is refused outright (reachable only through the store API: a selection is one
 * level). `changing` counts only the members on the source's side, the ones
 * that must match it as seen.
 */
export function linkPlan(
  boards: readonly Board[],
  ids: readonly string[],
  keyOf?: (path: string) => string | null,
  mirroredOf?: (path: string) => boolean,
): LinkPlan | LinkRefusal | null {
  const chosen = [...new Set(ids)].flatMap((id) => boards.filter((b) => b.id === id));
  if (chosen.length < 2) return null;
  const source = chosen[0]!;
  const shapes = new Set(chosen.flatMap((b) => (b.shape ? [b.shape] : [])));
  const picked = new Set(chosen.map((b) => b.id));
  const members = boards.filter((b) => picked.has(b.id) || (b.shape !== undefined && shapes.has(b.shape)));
  if (keyOf && new Set(members.map((b) => keyOf(b.id) ?? b.id)).size < 2) return null;
  const side = mirroredOf?.(source.id);
  const onSide = (b: Board) => mirroredOf === undefined || mirroredOf(b.id) === side;
  // A user of the source's own Shape with the OTHER own mirror flag (fu 432, spec §5.2) is its mirror image by design: the
  // Shape is written as it is and the user keeps its flag, so it does not change — compared by world fields it would
  // read as changing. Resolved world parts carry their stored part's flag. Nothing changes for a flag-free document.
  const mirrorMate = (b: Board) => source.shape !== undefined && b.shape === source.shape && (b.mirrored === true) !== (source.mirrored === true);
  const changing = members.filter((b) => b.id !== source.id && onSide(b) && !mirrorMate(b) && !sameShared(source, b)).map((b) => b.id);
  const shape = source.shape ?? [...shapes][0] ?? null;
  const oneShape = members.every((b) => b.shape !== undefined && b.shape === members[0]!.shape);
  if (oneShape && changing.length === 0) return null;
  if (mirroredOf) {
    const key = (id: string) => keyOf?.(id) ?? id;
    const stored = new Set(boards.filter(onSide).map((b) => key(b.id)));
    // A PICKED part is judged by its own occurrence, not its stored part's: the
    // user chose that occurrence, and it must keep showing what they chose.
    if (chosen.some((b) => !onSide(b)) || members.some((b) => !stored.has(key(b.id)))) return { refused: LINK_ACROSS_MIRROR };
  }
  return { source, members: members.map((b) => b.id), changing, shape };
}
