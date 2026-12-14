import type { Authored, GeneratedAssembly, GeneratedDesign, GeneratedPart, PartCarry } from './generated';
import type { Board, SloydDocument } from './types';
import { copyHoleRow } from './holes';
import { copyCurve } from './curves';
import { copyProfile, oneSide } from './profiles';
import { copyBand } from './bandModel';
import { copyHardwareUse } from './hardwareModel';
import { NAME_SEPARATOR, flatDocument } from './tree';
import { curvesCarried } from './curveWorld';
import { axisDimensions, boardExtents } from './geometry';
import { carriedView, kindsText, nounsText } from './carryText';
import type { Violation } from './designCheck';
import type { FlatDocument } from './types';

export type FeatureKind = 'holes' | 'curves' | 'profiles' | 'bands' | 'hardware';

/** The feature kinds a (resolved) part carries, in the canonical order. */
export function featuredKinds(b: Board): FeatureKind[] {
  const out: FeatureKind[] = [];
  if (b.holes.length > 0) out.push('holes');
  if (b.curves.length > 0) out.push('curves');
  if (b.profiles.length > 0) out.push('profiles');
  if (b.bands.length > 0) out.push('bands');
  if (b.hardware.length > 0) out.push('hardware');
  return out;
}

/** A stored run on two sides (neither a loop nor a one-side run): a fact of the board (AI-curves spec B10). */
export function twoSideRun(b: Pick<Board, 'profiles'>): boolean {
  return b.profiles.some((p) => !('loop' in p.run) && !oneSide(p.run));
}

/**
 * A part whose profiles are CARRIED, never authored (AI-profiles spec §4.2, R6.3; AI-curves spec B1): one with curves, or
 * with any run on two sides (`twoSideRun`; a loop and a one-side run are authored in world words). Read on an ORIGINAL board
 * only (AI-curves spec B10): a result board keeps no record of whether its curves were there before, so a reader of the
 * result takes `carriedInResult` (an attempt) or `carriedFeatures(original)` (by the original's names) instead. `carryOf` and `carriedKinds` read it.
 */
export function carriesProfiles(b: Pick<Board, 'curves' | 'profiles'>): boolean {
  return b.curves.length > 0 || twoSideRun(b);
}

/** The flat names of a Refine's parts whose curves, profiles and bands are carried (AI-curves spec B10). */
export interface CarriedFeatures { curves: ReadonlySet<string>; profiles: ReadonlySet<string>; bands: ReadonlySet<string> }
/** Nothing carried: Generate, which has no original (AI-curves spec B10). */
export const NONE_CARRIED: CarriedFeatures = { curves: new Set(), profiles: new Set(), bands: new Set() };

/**
 * The carried decision on ORIGINAL parts (AI-curves spec B1, B10), for the readers that judge the original or compare with it:
 * Refine's `preexisting`, the change list and the done view. A part's curves are carried when one has no design form
 * (`curvesCarried`), its profiles when it had curves or a run on two sides (`carriesProfiles`), its bands when it had curves
 * and bands. By the original's flat name. `profiles` names every part whose ORIGINAL had curves or a run on two sides,
 * whether or not it has profiles: membership means "profiles here would be carried" (the model is shown none on that part),
 * not "has carried profiles". An ATTEMPT is judged by `carriedInResult` instead, which reads the result's own names.
 */
export function carriedFeatures(original: SloydDocument): CarriedFeatures {
  return carriedAmong(flatDocument(original).boards);
}

/** `carriedFeatures`' decision over some of the original's flat parts (Refine's KEPT parts, `carriedInResult`). */
export function carriedAmong(boards: readonly Board[]): CarriedFeatures {
  const names = (pred: (b: Board) => boolean) => new Set(boards.filter(pred).map((b) => b.name));
  return {
    curves: names(curvesCarried),
    profiles: names(carriesProfiles),
    bands: names((b) => b.curves.length > 0 && b.bands.length > 0),
  };
}

/** A part's CURVES are carried, not authored (AI-curves spec §5.1): `carryOf` fills `curves` only when one has no design form. */
export const curvesCarriedBy = (c: PartCarry | undefined): boolean => c !== undefined && c.curves.length > 0;
/** A part's PROFILES are carried, not authored (AI-profiles spec R6.3; AI-curves spec B1): its ORIGINAL had curves or a run
 *  on two sides (`carriesProfiles`' rule, read on the original's record). */
export const profilesCarriedBy = (c: PartCarry | undefined): boolean =>
  c !== undefined && (c.hadCurves || twoSideRun({ profiles: c.originalProfiles }));
/** A part's BANDS are carried, not authored (AI-bands spec §3.2; AI-curves spec B1): its ORIGINAL had curves (whether or not
 *  they are carried, and whatever the model did with them: it was never shown the bands). */
export const bandsCarriedBy = (c: PartCarry | undefined): boolean => c?.hadCurves === true;

/**
 * The carried set of ONE attempt (AI-curves spec B10; final review I1, the controller's ruling), for the design faults that
 * must never feed back what the model was not shown. Read off the PREPARED design's per-part `carry` (the ONE home of what
 * the converter stored as carried: the predicates above, which `convertPart` reads too), resolved to the RESULT's flat names
 * through `designToDocument`'s `authored` index, keyed there by stored id. So every placement of a definition whose part
 * carries is covered, a placement the model added included, and the load gate's name dedupe cannot defeat it (a second part
 * the model gave a carrying part's name carries too, under its deduped name). Bands are named only when there are some.
 * `kept`: Refine's KEPT parts (leaning, tilted, tenoned, corner-jointed, headed), which go in as stored and never through
 * the design, decided on their own stored records by `carriedAmong` under their kept flat names. Generate: no carry, no kept
 * parts, so nothing is carried.
 */
export function carriedInResult(authored: Authored, kept: CarriedFeatures = NONE_CARRIED): CarriedFeatures {
  const curves = new Set(kept.curves);
  const profiles = new Set(kept.profiles);
  const bands = new Set(kept.bands);
  for (const [name, a] of authored.parts) {
    if (curvesCarriedBy(a.carry)) curves.add(name);
    if (profilesCarriedBy(a.carry)) profiles.add(name);
    if (bandsCarriedBy(a.carry) && a.carry!.bands.length > 0) bands.add(name);
  }
  return { curves, profiles, bands };
}

/**
 * The kinds the model never sees and Sloyd carries over by name (AI-holes spec §4; AI-bands spec §4.1; AI-profiles spec
 * R6.3; AI-curves spec §5.1): curves only when one has no design form (`curvesCarried`), the profiles of a part with curves
 * or a run on two sides (`carriesProfiles`), the bands of a CURVED part, hardware. Holes are excluded (the design shows them
 * and the converter returns them), and so are authored curves, a plain part's bands and its authored profiles (the design
 * shows them too; a change to them is in the change list). The ONE source for the note, `featureTurned` and
 * `carriedSummary`; `featuredKinds` (holes and every curve, band and profile included) stays for the carry gate, so a
 * banded part still carries its `cornerRule`, and a featured one its originals for the exact-entry maps.
 */
export function carriedKinds(b: Board): FeatureKind[] {
  return featuredKinds(b).filter((k) => k !== 'holes' && (k !== 'curves' || curvesCarried(b)) && (k !== 'bands' || b.curves.length > 0) && (k !== 'profiles' || carriesProfiles(b)));
}

/** Board-local features, which need the original's frame (refine-features spec §3.2). Hardware has none. */
export function hasFrameFeatures(b: Board): boolean {
  return b.holes.length > 0 || b.curves.length > 0 || b.profiles.length > 0 || b.bands.length > 0;
}

const carryOf = (b: Board): PartCarry => ({
  ...(hasFrameFeatures(b) ? { frame: { posture: b.posture, rotation: b.rotation, extents: boardExtents(b) } } : {}),
  originalHoles: b.holes.map(copyHoleRow), originalProfiles: b.profiles.map(copyProfile),
  // Every stored curve for the exact-entry map; only CARRIED ones (no design form) stand as they were (AI-curves spec §5.1).
  originalCurves: b.curves.map(copyCurve), curves: curvesCarried(b) ? b.curves.map(copyCurve) : [], hadCurves: b.curves.length > 0,
  // Only carried profiles (curves or a run on two sides; AI-profiles spec R6.3); an authored part's are in the design.
  profiles: carriesProfiles(b) ? b.profiles.map(copyProfile) : [],
  // Only a curved part's bands are carried (AI-bands spec §4.1); a plain part's are in the design. `cornerRule` always.
  bands: b.curves.length > 0 ? b.bands.map(copyBand) : [], cornerRule: b.cornerRule, hardware: b.hardware.map(copyHardwareUse),
});

/**
 * What the model never sees (refine spec §4; refine-features spec §3.1): each returned part whose flat display
 * name matches an original part takes that part's grain and, when it has any, its features (`carry`); an assembly
 * part tries each of its placements in order, and an assembly takes the hardware of the definition behind its
 * first matching placement. Every other part has neither. Runs BEFORE conversion, so role linking's sameShared
 * judges the real values. A part with nothing to carry gets no `carry` key at all.
 */
export function carryFromOriginal(design: GeneratedDesign, original: SloydDocument): GeneratedDesign {
  const byName = new Map(flatDocument(original).boards.map((b) => [b.name, b] as const));
  const set = (p: GeneratedPart, names: string[]): GeneratedPart => {
    const { grain: _grain, carry: _carry, glueUp: _glueUp, ...rest } = p;
    const hit = names.map((n) => byName.get(n)).find((b) => b !== undefined);
    if (!hit) return rest;
    // The stored glue-up rides beside grain (stored glue-up spec §7, fu 556): a fresh copy, absent when the original has none.
    const out: GeneratedPart = { ...rest, grain: hit.grain, ...(hit.glueUp ? { glueUp: { ...hit.glueUp } } : {}) };
    return featuredKinds(hit).length > 0 ? { ...out, carry: carryOf(hit) } : out;
  };
  const defHardware = (a: GeneratedAssembly) => {
    for (const pl of a.placements) {
      const inst = original.instances.find((i) => i.name === pl.name);
      const def = inst && original.definitions.find((d) => d.id === inst.definition);
      if (def) return def.hardware;
    }
    return [];
  };
  return {
    ...design,
    parts: design.parts.map((p) => set(p, [p.name])),
    assemblies: (design.assemblies ?? []).map((a) => {
      const { carry: _c, ...rest } = a;
      const hw = defHardware(a);
      return {
        ...rest,
        parts: a.parts.map((p) => set(p, a.placements.map((pl) => `${pl.name}${NAME_SEPARATOR}${p.name}`))),
        ...(hw.length > 0 ? { carry: { hardware: hw.map(copyHardwareUse) } } : {}),
      };
    }),
  };
}

/**
 * A featured part returned lying another way (refine-features spec §4): the original's holes, curves, profiles and bands
 * are anchored to its faces, so a part whose thickness ran along world axis k and whose returned thickest-to-thinnest
 * order no longer puts its smallest extent there has them on the wrong faces. Only a part whose thickness axis is
 * (tied for) its smallest extent is judged, and a tie in the result passes: a turn cannot be told from no turn.
 */
export function featureTurned(refined: FlatDocument, original: FlatDocument): Violation[] {
  const byName = new Map(original.boards.map((b) => [b.name, b] as const));
  const out: Violation[] = [];
  for (const r of refined.boards) {
    const o = byName.get(r.name);
    // A part whose only frame feature is holes is not judged (its holes come back through the design).
    if (!o || !carriedKinds(o).some((k) => k !== 'hardware')) continue;
    const k = axisDimensions(o).indexOf('thickness');
    const e0 = boardExtents(o);
    const min0 = Math.min(...e0);
    // T: every world axis tied for the original's smallest extent (exact); the thickness axis must be one of them.
    const tied = [0, 1, 2].filter((a) => e0[a]! === min0);
    if (!tied.includes(k)) continue;
    const e1 = boardExtents(r);
    const min1 = Math.min(...e1);
    // Turned only if NO tied axis is still a smallest axis of the result (a tie in the result passes too).
    if (tied.some((a) => e1[a]! === min1)) continue;
    const kinds = kindsText(carriedView(o));
    const { text, plural } = nounsText(carriedView(o));
    out.push({
      kind: 'feature-turned', parts: [r.name],
      message: `${r.name} carries ${kinds} Sloyd keeps on the part; keep it the same way round, ${+e0[k]!.toFixed(3)}in along ${'xyz'[k]}.`,
      shown: `${r.name} was turned onto another face; its ${text} ${plural ? 'are' : 'is'} now on the wrong faces.`,
    });
  }
  return out;
}
