import type { BandType, Board, FlatDocument, HardwareType, SloydDocument } from './types';
import { hardwareTotals, selectionHardware, unmarkedBiscuitNames, unmarkedCamNames } from './hardware';
import { bodyVolume, partGeometry, roundKerfWood, type PartGeometry } from './bodies';
import { strips, type Strip } from './banding';
import { catalogOf, type MaterialCatalog } from './materials';
import { splineFills } from './splines';
import { keyFills } from './keyedMiters';
import { hasMiterKeys } from './miterKeys';
import { hasLooseCandidates, looseFills, type LooseJoint } from './looseTenons';
import { hasWedges, unwedged, wedgedRoundTenons } from './wedges';
import { builtRectTenons } from './rectTenons';

/**
 * Weight (weight spec §4; invariant 63): the ONE place it is computed. The wood the MODEL keeps — every body
 * `boardBodies` builds (after cuts, angle cuts, curves, profiles, tenons and dovetails), read through `partGeometry` —
 * times its material's density. Numbers only: no `units` import; the strings are `cutlist.ts`' and `quantity.ts`'.
 *
 * - Holes are ignored (`boardBodies` is hole-free, inv 50): four 35 mm hinge cups are about 0.06 lb of oak, against a ±15%
 *   density spread.
 * - A lean moves wood, never changes it: volume is the part's own.
 * - Solid edging is weighed at its BAND's density (inv 54: the model is the finished size, bodies untouched by bands): the
 *   core is the finished part's wood less each solid strip's FINISHED box (allowances trimmed off), so core + strips is the finished wood exactly. Tape is
 *   weighed as core.
 * - `partMass` never reads density. The tip check reads it ONLY through `tipDensities` (fu 525), below; every other check never.
 * - Joint fills (inv 63): a JOINED miter slot's spline and a JOINED key kerf's key, each only when its pair stores a `material`,
 *   take their wood off the part and are weighed at their own material (`fillDelta`). An EMPTY one (fault-free, in no pair) takes
 *   its wood off the part and adds nothing (fu 794, 809: `material: null`); so does every fault-free BISCUIT slot, miter or face,
 *   paired or not (fu 835: its drawn lens), the biscuit weighed as hardware. `jointFills` is the ONE fills source
 *   (`splineFills`, `keyedMiters.ts` `keyFills`, then `looseTenons.ts` `looseFills`, each gated on its feature), so a slot-free,
 *   key-free, loose-free document is as before. A loose tenon is an EQUAL-VOLUME swap (its mortises' engaged wood weighed as
 *   the tenon's material: a pick both halves store alike, else part A's (fu 900); nothing on a side whose material is the tenon's).
 *   A WEDGE (fu 751) puts its kerfs' wood back: `wedgeFills`, one EMPTY fill of NEGATIVE volume per part with a built wedged
 *   tenon (gated on `hasWedges`), its unwedged twin's wood less its own, so the part weighs what the twin does, at its own
 *   density (nothing when it has none); a tenon whose wedges are a picked wood (fu 1053) adds a second fill moving its own kerf
 *   wood to that wood.
 * - Hardware (fu 522): a SEPARATE term, `hardwareWeight` (counts from `hardware.ts`, inv 55; each type's per-piece `weight`), added to
 *   the wood by the project line, Plans and Properties (`withHardware`). The WOOD total is the sum of the cut list's groups;
 *   `weightOf`, `weightByMaterial`, `stockWeight(s)` and Buying are wood only.
 */

const CUBIC_INCHES_PER_FOOT = 1728;

const volumes = new WeakMap<PartGeometry, number>();

/** Cubic inches of wood a part's bodies keep. Memoised on its cached geometry (keyed by `geometryKey`, inv 15/50). */
export function woodVolume(b: Board): number {
  const g = partGeometry(b);
  let v = volumes.get(g);
  if (v === undefined) {
    v = 0;
    for (const body of g.bodies) {
      v += body.box
        ? (body.box.length[1] - body.box.length[0]) * (body.box.width[1] - body.box.width[0]) * (body.box.thickness[1] - body.box.thickness[0])
        : bodyVolume(body);
    }
    volumes.set(g, v);
  }
  return v;
}

/**
 * Cubic inches of one solid strip AS FINISHED: its finished run × the band's thickness × the part's thickness. Never the cut
 * blank (`stripBoard`): its `length` and `thickness` carry the length and width allowances, which are trimmed off — weighing
 * them made edging heavy and could drive a small part's core negative (final review I1). The part's thickness is the strip's
 * cut thickness less its width allowance.
 */
export const stripVolume = (s: Strip): number => s.finished * s.width * (s.thickness - s.type.widthAllowance);

const pounds = (cubicInches: number, density: number) => (cubicInches / CUBIC_INCHES_PER_FOOT) * density;

/** Pounds of a part's CORE at its own material's density; null when that material has no density. */
export function coreWeight(part: Board, types: readonly BandType[], catalog: MaterialCatalog): number | null {
  const density = catalog.get(part.material)?.density;
  if (density === undefined) return null;
  const edging = strips(part, types).reduce((s, x) => s + stripVolume(x), 0);
  return pounds(woodVolume(part) - edging, density);
}

/** Pounds of one solid strip at its band type's material's density; null when that material has no density. */
export function stripWeight(s: Strip, catalog: MaterialCatalog): number | null {
  const density = catalog.get(s.type.material)?.density;
  return density === undefined ? null : pounds(stripVolume(s), density);
}

/** One fill of a part (`jointFills`): cubic inches of its wood a spline, key or loose tenon of `material` fills; `material: null`
 *  an EMPTY slot or kerf (fu 794, 809): the wood is gone and nothing fills it. A NEGATIVE `volume` (always `material: null`) is
 *  wood RESTORED at the part's own density: wedges filling their kerfs (fu 751, `wedgeFills`); every reader is linear in it. A picked
 *  wedge wood (fu 1053) is an ordinary positive fill of that wood beside it. */
export type SplineFill = { volume: number; material: string | null };
/** Every part's fills, by flat board id (`splineFills`); computed ONCE per weighing and passed down. */
export type SplineFills = ReadonlyMap<string, readonly SplineFill[]>;

/**
 * The change a part's spline fills make to its weight (through splines spec §6a, C13): per fill, `pounds(volume, ρ_spline) −
 * pounds(volume, ρ_part)`, the filled wood weighed as the spline's material instead of the part's. A fill whose material has no
 * density SUBTRACTS `pounds(volume, ρ_part)` (its wood is removed from the part, never weighed as the part's: the ruling) and
 * names its spline material in `missing`. A part whose own material has no density takes no delta from any fill (the part is
 * unweighed already). No fills: `{ delta: 0, missing: [] }`.
 */
export function fillDelta(part: Board, fills: SplineFills | undefined, catalog: MaterialCatalog): { delta: number; missing: string[] } {
  const own = catalog.get(part.material)?.density;
  let delta = 0;
  const missing: string[] = [];
  for (const f of fills?.get(part.id) ?? []) {
    // An empty slot or kerf (fu 794, 809): its wood comes off the part; nothing is weighed in it and nothing is missing.
    if (f.material === null) {
      if (own !== undefined) delta -= pounds(f.volume, own);
      continue;
    }
    const d = catalog.get(f.material)?.density;
    if (d === undefined) {
      // Spline wood we cannot weigh: removed from the part (ruling), and the material named.
      missing.push(f.material);
      if (own !== undefined) delta -= pounds(f.volume, own);
    } else if (own !== undefined) delta += pounds(f.volume, d) - pounds(f.volume, own);
  }
  return { delta, missing };
}

/** A weight, and the materials it could not weigh: their ids, in catalog order ([] when complete). `unweighedHardware` (fu 522): the
 *  hardware it could not weigh, by NAME (a type with no `weight`, `doc.hardwareTypes` order, then a biscuit size with no marked type);
 *  absent or [] when none. The two are kept apart: one is a density, the other a weight each. */
export interface WeightSummary { pounds: number; unweighed: string[]; unweighedHardware?: string[] }

function summarise(parts: readonly Board[], types: readonly BandType[], catalog: MaterialCatalog, fills: SplineFills): WeightSummary {
  let total = 0;
  const missing = new Set<string>();
  const add = (w: number | null, material: string) => {
    if (w === null) missing.add(material);
    else total += w;
  };
  for (const part of parts) {
    add(coreWeight(part, types, catalog), part.material);
    const f = fillDelta(part, fills, catalog);
    total += f.delta;
    for (const m of f.missing) missing.add(m);
    for (const s of strips(part, types)) add(stripWeight(s, catalog), s.type.material);
  }
  const order = catalog.ids;
  const unweighed = [...missing].sort((a, b) => rank(order, a) - rank(order, b) || a.localeCompare(b));
  return { pounds: total, unweighed };
}
/** Catalog position; an id the catalog does not know sorts last. */
const rank = (ids: readonly string[], id: string) => {
  const i = ids.indexOf(id);
  return i < 0 ? ids.length : i;
};

/**
 * Every part's fills, by flat board id: its spline fills (`splineFills`), then its key fills (`keyedMiters.ts` `keyFills`, keyed
 * miters spec §6), then its loose tenon fills (`looseTenons.ts` `looseFills`, fu 674 spec §5), then its wedge fills (`wedgeFills`, fu 751), the lists JOINED per part (a part may carry slots at one end and kerfs at the other: never one replacing the
 * other). Each term is gated on its feature's presence, so a slot-free or key-free document computes exactly what it did. The ONE
 * fills source for the cut list, `weightOf` and `selectionWeight`, so the three agree. `loose` is the document's loose joints when
 * the caller has already recognised them (the cut list, which lists the tenons too: one recogniser run per build); omitted, they
 * are recognised here behind the same gate.
 */
export function jointFills(flat: FlatDocument, loose?: readonly LooseJoint[]): SplineFills {
  // A face biscuit slot is a fill too (fu 835), so the gate takes either kind of slot.
  const out = flat.boards.some((b) => b.miterSlots?.length || b.biscuitSlots?.length) ? splineFills(flat) : new Map<string, SplineFill[]>();
  if (flat.boards.some(hasMiterKeys)) for (const [id, l] of keyFills(flat)) out.set(id, [...(out.get(id) ?? []), ...l]);
  if (loose ? loose.length > 0 : hasLooseCandidates(flat)) for (const [id, l] of looseFills(flat, loose)) out.set(id, [...(out.get(id) ?? []), ...l]);
  if (flat.boards.some(hasWedges)) for (const [id, l] of wedgeFills(flat)) out.set(id, [...(out.get(id) ?? []), ...l]);
  return out;
}

/**
 * The wedges' wood (fu 751, wedge pieces spec "Weight"; inv 63), by flat board id: per part with a BUILT wedged tenon, one empty
 * fill of NEGATIVE volume, `-(woodVolume(unwedged twin) - woodVolume(part))`: exactly the wood its kerfs carve, by construction
 * (round ends, where a kerf cuts only a chord of the stadium, and any tip or shoulder angle alike). Every fills reader takes
 * `-pounds(volume, own)` for an empty fill, so the wood comes back at the part's own density (nothing when it has none) in
 * `fillDelta` and `weightByMaterial` alike: a wedged part weighs what its unwedged twin does. A faulted tenon draws no kerfs and
 * takes no fill. Both volumes are memoised on the cached geometry, so each distinct part's twin is built once. Then, per tenon
 * with a picked `wedgeMaterial` other than the part's (fu 1053), a second fill of that tenon's own kerf wood at the picked wood.
 */
function wedgeFills(flat: FlatDocument): Map<string, SplineFill[]> {
  const out = new Map<string, SplineFill[]>();
  for (const b of flat.boards) {
    if (!hasWedges(b)) continue;
    // Fu 1099 (b): a round tenon's kerf wood is measured on its own path (`roundKerfWood`), added to the rect twin's.
    const fills: SplineFill[] = [{ volume: -(woodVolume(unwedged(b)) - woodVolume(b) + roundKerfWood(b)), material: null }];
    // fu 1053 (W6): a tenon whose wedges are a picked wood other than the part's moves ITS kerf wood (that tenon alone unwedged)
    // to that wood: with the restoring fill above, `pounds(V_t, ρ_wedge)` exactly; a wood with no density is named, partial.
    for (const t of builtRectTenons(b)) {
      if (t.wedges === undefined || t.wedgeMaterial === undefined || t.wedgeMaterial === b.material) continue;
      fills.push({ volume: woodVolume(unwedged(b, t.id)) - woodVolume(b), material: t.wedgeMaterial });
    }
    for (const t of wedgedRoundTenons(b)) {
      if (t.wedgeMaterial === undefined || t.wedgeMaterial === b.material) continue;
      fills.push({ volume: roundKerfWood(b, t.id), material: t.wedgeMaterial });
    }
    out.set(b.id, fills);
  }
  return out;
}

/** The piece: every part of the FLAT document (every Definition copy; hidden parts too, inv 43), cores and strips. */
export function weightOf(flat: FlatDocument): WeightSummary {
  return summarise(flat.boards, flat.bandTypes, catalogOf(flat), jointFills(flat));
}

/**
 * The piece's weight BY MATERIAL (fu 524, Buying): pounds per material id, or null for a material with no density. The same terms
 * as `weightOf`, attributed to the material whose wood they are: a core to its part's material, a solid strip to its band's, and
 * each fill (`jointFills`: a spline, key or loose tenon) moved from the part's material to the fill's, exactly as `fillDelta` nets
 * it (no move when the part's own material has no density; a fill with none comes off the part and its material reads null). So
 * the known values sum to `weightOf(flat).pounds` (to float order) and the nulls are its `unweighed`. Every material that holds
 * any wood is a key, in catalog order (an unknown id last). `loose`: as `jointFills`.
 */
export function weightByMaterial(flat: FlatDocument, loose?: readonly LooseJoint[]): Map<string, number | null> {
  const catalog = catalogOf(flat);
  const fills = jointFills(flat, loose);
  const acc = new Map<string, number | null>();
  const add = (material: string, w: number | null) => {
    const cur = acc.get(material);
    acc.set(material, w === null || cur === null ? null : (cur ?? 0) + w);
  };
  for (const part of flat.boards) {
    add(part.material, coreWeight(part, flat.bandTypes, catalog));
    for (const x of strips(part, flat.bandTypes)) add(x.type.material, stripWeight(x, catalog));
    const own = catalog.get(part.material)?.density;
    for (const f of fills.get(part.id) ?? []) {
      if (f.material === null) {
        // An empty slot or kerf (fu 794, 809): off the part's own material, never a key of its own.
        if (own !== undefined) add(part.material, -pounds(f.volume, own));
        continue;
      }
      const d = catalog.get(f.material)?.density;
      if (d === undefined) add(f.material, null);
      if (own === undefined) continue;
      add(part.material, -pounds(f.volume, own));
      if (d !== undefined) add(f.material, pounds(f.volume, d));
    }
  }
  const order = catalog.ids;
  return new Map([...acc].sort(([a], [b]) => rank(order, a) - rank(order, b) || a.localeCompare(b)));
}

/**
 * Pounds of STOCK BOUGHT (fu 995): `cubicInches` of `material` (`buildPurchase`'s `bought` volume, what Buying's lines buy, offcuts
 * and allowances included) at the catalog's density; null when the material has none. The one weight that is not the wood the
 * model keeps: Buying's "As bought" note reads it, and nothing else (never the cut list, `weightOf` or any check).
 */
export function stockWeight(material: string, cubicInches: number, catalog: MaterialCatalog): number | null {
  const density = catalog.get(material)?.density;
  return density === undefined ? null : pounds(cubicInches, density);
}

/**
 * The stock bought IN ALL (fu 996, Buying's total): every material that buys something (`bought` > 0), weighed by `stockWeight`;
 * a material with no density adds nothing and is named in `unweighed` (catalog order). Never a silent undercount (inv 63).
 */
export function stockWeights(bought: ReadonlyMap<string, number>, catalog: MaterialCatalog): WeightSummary {
  let total = 0;
  const missing: string[] = [];
  for (const [material, v] of bought) {
    if (!(v > 0)) continue;
    const w = stockWeight(material, v, catalog);
    if (w === null) missing.push(material);
    else total += w;
  }
  const order = catalog.ids;
  return { pounds: total, unweighed: missing.sort((a, b) => rank(order, a) - rank(order, b) || a.localeCompare(b)) };
}

/** The parts `partIds` names (flat ids), each core plus its own strips. `loose`: `flat`'s loose joints when the caller has them
 *  (Properties' `looseJointsOf`, fu 910); omitted, `jointFills` recognises them. */
export function selectionWeight(flat: FlatDocument, partIds: ReadonlySet<string>, loose?: readonly LooseJoint[]): WeightSummary {
  return summarise(flat.boards.filter((b) => partIds.has(b.id)), flat.bandTypes, catalogOf(flat), jointFills(flat, loose));
}

/**
 * Whether a type is weighed AS HARDWARE (hardware weight spec §3, Claude's call): never a DOMINO-marked type (inv 63 already swaps
 * its mortises' volume for the tenon's, `looseFills`) nor a DOWEL-marked one (holes are ignored in weight, so the bored wood stands
 * in for the dowel). Neither adds a term nor is ever named.
 */
const weighsAsHardware = (t: HardwareType) => t.domino === undefined && t.dowel === undefined;

/** Pounds of `counts` (per type, `count × weight`); a type with no weight adds nothing and is NAMED. */
function weighCounts(counts: readonly { type: HardwareType; count: number }[], extraNames: readonly string[] = []): WeightSummary {
  let pounds = 0;
  const names: string[] = [];
  for (const { type, count } of counts) {
    if (!weighsAsHardware(type) || count <= 0) continue;
    if (type.weight === undefined) names.push(type.name);
    else pounds += count * type.weight;
  }
  return { pounds, unweighed: [], unweighedHardware: [...names, ...extraNames] };
}

/**
 * The project's HARDWARE term (hardware weight spec §3, fu 522, 835; inv 63): Σ `total × weight` over `hardwareTotals` (inv 55's ONE
 * counter: every stored holder per placement, the project, and the derived biscuit lines), over the STORED document — never a flat
 * one (`flatDocument` empties the definitions, and with them every assembly's hardware). A type in use with no `weight` is named; so
 * is a biscuit size whose pairs have no marked type (`unmarkedBiscuitNames`), and cam locks with no marked cam type (`unmarkedCamNames`,
 * fu 600). Domino- and dowel-marked types are never weighed here; a cam-marked type IS (its fittings are metal, not wood).
 */
export function hardwareWeight(doc: SloydDocument): WeightSummary {
  return weighCounts(hardwareTotals(doc).map((t) => ({ type: t.type, count: t.total })), [...unmarkedBiscuitNames(doc), ...unmarkedCamNames(doc)]);
}

/** The hardware a SELECTION carries (`selectionHardware`: its own holders' stored entries, each occurrence once; no derived joint
 *  lines), weighed as `hardwareWeight` weighs. `selected`: item paths (the store's `selectedIds`). */
export function selectionHardwareWeight(doc: SloydDocument, selected: ReadonlySet<string>): WeightSummary {
  return weighCounts(selectionHardware(doc, selected));
}

/** Wood and hardware together: the pounds summed, the materials and the hardware names kept apart (fu 522). */
export function withHardware(wood: WeightSummary, hardware: WeightSummary): WeightSummary {
  return { pounds: wood.pounds + hardware.pounds, unweighed: wood.unweighed, unweighedHardware: [...(wood.unweighedHardware ?? []), ...(hardware.unweighedHardware ?? [])] };
}

/**
 * The tip check's densities (fu 525): each GROUNDED part's material density by part index, ONLY when those parts carry two or
 * more DISTINCT densities and every one of them has a density; otherwise null, and the check weighs by volume exactly as before
 * (a single-material piece, or one with a material of unknown density, is byte for byte as before: never a guessed density for
 * one part, so every verdict is explainable). The density multiplies the part's wood as the check measures it (its box or real
 * body); edging and joint fills are not weighed by the check.
 */
export function tipDensities(parts: readonly Board[], grounded: Iterable<number>, catalog: MaterialCatalog): ReadonlyMap<number, number> | null {
  const out = new Map<number, number>();
  for (const i of grounded) {
    const d = catalog.get(parts[i]!.material)?.density;
    if (d === undefined) return null;
    out.set(i, d);
  }
  return new Set(out.values()).size >= 2 ? out : null;
}

