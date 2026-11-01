/**
 * Joints on featured parts (spec §3.1–§3.2): THE ONE clear-of-the-joint predicate. A corner joint (a dovetail, a box joint)
 * and an angle cut, curve, edge profile or edge band share a part only when the feature is CLEAR of the joint's zones; the
 * planner, the store and the kept-overlap note all ask `notClear`, and nobody re-derives a zone test. The zones come from
 * their homes (`dovetailJointZones`, `fingerJointZones`), which import this module's TYPE only: this module imports neither
 * (profiles.ts → dovetails.ts → cornerPlan.ts already form a cycle). Board-local throughout.
 *
 * "Meets" is more than 1e-9 overlap on every dimension (`meetsRegion`, `dovetailZoneRefusal`), with two exceptions: a swept
 * profile is judged by `sweptWasteMeetsBox` (CLOSED and conservative: touching meets), a curve or a straight/stopped
 * profile's view curve by `featureMeetsBox` (OPEN). So at a slab boundary (a profile exactly `lap` deep) a swept profile
 * meets and a view curve does not.
 */
import type { BandType, Board, CutFrom, Dimension, Region } from './types';
import { touchedRegion } from './angleCuts';
import { bandRegions, featureMeetsBox, shapedFeatures } from './featureRegions';
import { profilePath } from './profilePath';
import { sweptWasteMeetsBox } from './sweep';

/** Float noise: an overlap must exceed it (`featureRegions`' OVERLAP, `dovetailZoneRefusal`'s EPS). */
const OVERLAP = 1e-9;
const DIMS: readonly Dimension[] = ['length', 'width', 'thickness'];

export type ClearKind = 'angle cut' | 'curve' | 'edge profile' | 'edge banding';

/** One joint zone (part-local): its `region`, the show-face `slab` on thickness that the joint leaves solid (a lapped pins
 *  entry's: half-blind or lipped; null for every other entry and every box joint), and the `dim`/`end` it is named by (a J
 *  strip's are its lipped entry's). */
export interface JointZone { region: Region; slab: [number, number] | null; dim: Dimension; end: CutFrom }

/** A feature not clear of the joint: its kind, its id (a band's: `band:${across}:${from}`) and the FIRST zone it meets. */
export interface NotClear { kind: ClearKind; id: string; zone: JointZone }

/** A feature's words (copy drafts; copy review owed): their home is the copy leaf `cornerText.ts`, re-exported here. */
export { CLEAR_WORDS } from './cornerText';

/** A lapped pins end's show-face slab on a part `thickness` thick (plan Global Constraints, "Slab"): `[thickness − lap,
 *  thickness]` when its `outside` face is max, else `[0, lap]`. The ONE range: the stored zones (`dovetailJointZones`) and
 *  the planner (`cornerPlan.ts`, from the PLAN) both read it. */
export function slabOn(thickness: number, lap: number, outside: CutFrom): [number, number] {
  return outside === 'max' ? [thickness - lap, thickness] : [0, lap];
}

/** The zone less its slab on thickness (the zone's thickness range clipped to [0, `thickness`] first); null when nothing is
 *  left. A slab inside the range (never planned: a slab sits on a face) leaves the whole range, conservatively. */
export function effectiveZone(z: JointZone, thickness: number): Region | null {
  const t0 = Math.max(0, z.region.thickness[0]), t1 = Math.min(thickness, z.region.thickness[1]);
  if (!(t1 > t0)) return null;
  if (!z.slab) return { ...z.region, thickness: [t0, t1] };
  const [s0, s1] = z.slab;
  const below: [number, number] = [t0, Math.min(t1, s0)];
  const above: [number, number] = [Math.max(t0, s1), t1];
  const left = [below, above].filter(([a, b]) => b > a);
  if (left.length === 0) return null;
  return { ...z.region, thickness: left.length === 1 ? left[0]! : [t0, t1] };
}

/** More than 1e-9 overlap on every dimension. */
const meets = (a: Region, b: Region): boolean => DIMS.every((x) => Math.min(a[x][1], b[x][1]) - Math.max(a[x][0], b[x][0]) > OVERLAP);

/** A judgement that throws counts as MEETING (conservative: a refusal, never a silent admit), and the cause is logged as the
 *  store's `addCamJoint` logs a planner throw; nothing escapes into a store action (final review item 6). */
function orMeets(what: string, judge: () => boolean): boolean {
  try {
    return judge();
  } catch (e) {
    console.error(`notClear: ${what} threw`, e);
    return true;
  }
}

/** Every feature of `b` not clear of `zones`, in order: angle cuts, curves, profiles (view-curve then swept, stored order),
 *  bands; each feature once, with the FIRST zone it meets. Swept profiles are EVERY stored one the profile view holds, not
 *  only those `builtSwept` builds: a faulted one would build into the joint once fixed (Review Focus 3). One with no path
 *  (`sweptWasteMeetsBox` cannot judge it, and would answer false) counts as meeting; so does any view-curve or swept
 *  judgement that throws (`orMeets`). */
export function notClear(b: Board, zones: readonly JointZone[], bandTypes: readonly BandType[]): NotClear[] {
  const eff = zones.flatMap((zone) => {
    const region = effectiveZone(zone, b.thickness);
    return region ? [{ zone, region }] : [];
  });
  if (eff.length === 0) return [];
  const out: NotClear[] = [];
  const first = (kind: ClearKind, id: string, test: (r: Region) => boolean) => {
    const hit = eff.find((e) => test(e.region));
    if (hit) out.push({ kind, id, zone: hit.zone });
  };
  for (const c of b.angleCuts) {
    const t = touchedRegion(b, c);
    if (t) first('angle cut', c.id, (r) => meets(t, r));
  }
  const { view, features } = shapedFeatures(b);
  for (const f of features) {
    if (!f.curve) continue;
    first(f.word === 'curve' ? 'curve' : 'edge profile', f.curve.id, (r) => orMeets('featureMeetsBox', () => featureMeetsBox(view, f, r)));
  }
  for (const p of view.profiles) {
    first('edge profile', p.id, (r) => orMeets('sweptWasteMeetsBox', () => profilePath(view, p) === null || sweptWasteMeetsBox(view, p, r)));
  }
  for (const { band, region } of bandRegions(b, bandTypes)) {
    if (region) first('edge banding', `band:${band.side.across}:${band.side.from}`, (r) => meets(region, r));
  }
  return out;
}
