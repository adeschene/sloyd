/**
 * Joints on featured parts (spec §4.2): the KEPT-overlap notes. A feature a later edit (a Properties resize, a stretch)
 * — an angle cut, curve, profile or band, and (fu 506) a hole row or a rectangular cut — brings into a joint's zone is kept, never clamped or dropped, as a fault a later edit causes is (invs 50, 53, 54); the
 * part's Dovetails section and its Cuts section (box joints have no single-part section) say so, one line per feature per
 * jointed end. Read through the ONE predicate (`notClear`), judged ZONE BY ZONE as the store's `jointClearRefusal` is, so a
 * feature reaching both ends gets a line at each; a lipped front's J strip is named by its entry's `dim`/`end`, so a feature
 * meeting the end zone AND a strip is one line. A swept profile with no path counts as meeting every zone (`notClear`), so it
 * is listed at every jointed end: never under-reported.
 *
 * Also the store's ADDED-hit decider (`addedJointHit`, spec §4.2, JF-SD4) over every joint zone of a part (`jointZones`), and
 * the Add presets' placement on a corner-jointed part (`clearPlacement`, JF-SD14), which asks that same decider.
 *
 * Its own leaf, not `jointClear.ts`: that module imports neither zone home (`dovetails.ts`, `boxJoints.ts` import it).
 */
import type { BandType, Board, CutFrom, Dimension, Mortise } from './types';
import { notClear, type JointZone } from './jointClear';
import { dovetailJointZones, dovetailRun } from './dovetails';
import { dovetailsOf } from './dovetailModel';
import { fingerJointZones, fingerSets } from './boxJoints';
import { dovetailOverlapNote } from './dovetailText';
import { boxOverlapNote } from './boxJointText';
import type { OverlapKind } from './cornerText';
import { clippedRegion, cutsThatRemoveStock } from './cuts';
import { boardHoles, HOLE_EPS, holeTouchesBox } from './holes';
import { cutRunsThrough, meetsRegion } from './cornerPlan';
import { mortiseRegion, mortisesOf } from './mortises';
import { DIMENSION_ORDER } from './geometry';

/** A zone with what the store's add-time deciders exempt there (fu 506): `through`, the run depth a cut running straight
 *  through the end along `dim` must pass (`cutRunsThrough`), or null for a lipped front's J strip (no exemption); `own`, the
 *  ids of the joint's own cuts (a finger set's notches). */
interface NotedZone { z: JointZone; through: number | null; own: readonly string[] }

/** The mortises of `ms` (on part `b`) whose prism's box (`mortiseRegion`, exact for the prism) touches `region`: a mortise
 *  is judged against a joint zone as a hole is (apron tenons spec §6), CLOSED with `HOLE_EPS` slack (`holeTouchesBox`'s
 *  test), so a mortise face lying on a zone face touches it. */
const mortisesIn = (b: Board, ms: readonly Mortise[], region: JointZone['region']): Mortise[] =>
  ms.filter((m) => {
    const box = mortiseRegion(b, m);
    return DIMENSION_ORDER.every((d) => box[d][0] <= region[d][1] + HOLE_EPS && box[d][1] >= region[d][0] - HOLE_EPS);
  });

/** The hole rows, stock-removing cuts and mortises meeting zone `n` (fu 506; apron tenons spec §6), judged as the store
 *  judges an add (`holesZoneRefusal`: `holeTouchesBox`, and `mortiseZoneHit` for a mortise; `cutZoneRefusal`: `meetsRegion`
 *  over the cut's `clippedRegion`, the run-through and own-cut exemptions). */
function holesAndCuts(b: Board, n: NotedZone): { kind: OverlapKind; id: string }[] {
  const holes = boardHoles(b).filter((h) => holeTouchesBox(h, n.z.region)).map((h) => h.row);
  const cuts = cutsThatRemoveStock(b).filter((c) => !n.own.includes(c.id)
    && meetsRegion(clippedRegion(b, c), n.z.region)
    && !(n.through !== null && cutRunsThrough(b, c, n.z.dim, n.z.end, n.through)));
  const mortises = mortisesIn(b, mortisesOf(b), n.z.region);
  return [...[...new Set(holes)].map((id) => ({ kind: 'hole' as const, id })), ...cuts.map((c) => ({ kind: 'cut' as const, id: c.id })),
    ...mortises.map((m) => ({ kind: 'mortise' as const, id: m.id }))];
}

/** The store's add-time decider for mortises (apron tenons spec §6): the kind of the first joint zone of `b` (`jointZones`,
 *  dovetails first) that one of `ms` (new or moved mortises, judged on `b`) meets, or null. The store's `holesZoneRefusal`
 *  words it as it words a hole. */
export function mortiseZoneHit(b: Board, ms: readonly Mortise[]): 'box' | 'dovetail' | null {
  if (ms.length === 0) return null;
  const hit = jointZones(b).find(({ z }) => mortisesIn(b, ms, z.region).length > 0);
  return hit === undefined ? null : hit.box ? 'box' : 'dovetail';
}

/** One kind's lines: each zone of `zones` judged alone (`notClear`, then its hole rows and cuts), deduped on kind | id | dim | end,
 *  then ONE line per kind | dim | end carrying how many distinct features it holds (copy review 2026-11-30, fu 659 (a): two
 *  curves at one end read `Two curves reach …`, never two identical lines), in first-seen order. */
function lines(b: Board, zones: readonly NotedZone[], bandTypes: readonly BandType[], say: (f: OverlapKind, dim: Dimension, end: CutFrom, n: number) => string): string[] {
  const seen = new Set<string>();
  const groups = new Map<string, { kind: OverlapKind; dim: Dimension; end: CutFrom; n: number }>();
  for (const n of zones) {
    const { z } = n;
    for (const f of [...notClear(b, [z], bandTypes), ...holesAndCuts(b, n)]) {
      const key = `${f.kind}|${f.id}|${z.dim}|${z.end}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const at = `${f.kind}|${z.dim}|${z.end}`;
      const g = groups.get(at);
      if (g) g.n += 1;
      else groups.set(at, { kind: f.kind, dim: z.dim, end: z.end, n: 1 });
    }
  }
  return [...groups.values()].map((g) => say(g.kind, g.dim, g.end, g.n));
}

/** `b`'s dovetail notes (part-local), for its Dovetails section; empty when clear. Only the dovetail zones are judged
 *  (final review item 7: each panel computes its own half). An entry's zone exempts a cut running through it by its RUN
 *  (`dovetailRun`, as `dovetailCutRefusal`); a J strip (after the entries' zones) exempts nothing. */
export const dovetailOverlapNotes = (b: Board, bandTypes: readonly BandType[]): string[] => {
  const list = dovetailsOf(b);
  return lines(b, dovetailJointZones(b).map((z, i) => ({ z, through: i < list.length ? dovetailRun(list[i]!) : null, own: [] })), bandTypes, dovetailOverlapNote);
};

/** `b`'s box-joint notes (part-local), for its Cuts section; empty when clear. Only the finger zones are judged; a set's own
 *  notches are never noted, and a cut running through the end by the set's depth is exempt (as `fingerCutInZone`). */
export const boxOverlapNotes = (b: Board, bandTypes: readonly BandType[]): string[] => {
  const sets = fingerSets(b);
  return lines(b, fingerJointZones(b).map((z, i) => ({ z, through: sets[i]!.depth, own: sets[i]!.cutIds })), bandTypes, boxOverlapNote);
};

/** Both halves at once. No production caller (each panel reads its own half); kept for the tests, which assert both. */
export function jointOverlapNotes(b: Board, bandTypes: readonly BandType[]): { dovetails: string[]; box: string[] } {
  return { dovetails: dovetailOverlapNotes(b, bandTypes), box: boxOverlapNotes(b, bandTypes) };
}

/** The joint zones a part's other features must stay clear of (spec §3.1): every dovetail zone (`dovetailJointZones`, J strips
 *  included), then every finger set's (`fingerJointZones`), each tagged with its joint kind. The ONE extension point. */
export const jointZones = (b: Board): { z: JointZone; box: boolean }[] =>
  [...dovetailJointZones(b).map((z) => ({ z, box: false })), ...fingerJointZones(b).map((z) => ({ z, box: true }))];

/** Spec §4.2 (JF-SD4): `after` (`before` with an angle cut, curve, profile or band added or changed) has a feature not clear of
 *  one of the joint's zones (`notClear`) that `before` did not meet THERE — judged zone by zone, keyed by kind, id and zone, so a
 *  kept overlap at one end can go deeper into the SAME zone but not reach another end's joint. The kind of the first such
 *  zone's joint, or null. The store's `jointClearRefusal` words it; the Add presets' `clearPlacement` asks it. */
export function addedJointHit(before: Board, after: Board, bandTypes: readonly BandType[]): 'box' | 'dovetail' | null {
  if (jointZones(after).length === 0) return null;
  const keys = (b: Board) => new Set(jointZones(b).flatMap(({ z, box }, i) => notClear(b, [z], bandTypes).map((n) => `${box ? 'box' : 'dovetail'}|${n.kind}|${n.id}|${i}`)));
  const was = keys(before);
  const hit = [...keys(after)].find((k) => !was.has(k));
  return hit === undefined ? null : hit.startsWith('box|') ? 'box' : 'dovetail';
}

/** The distinct dims of `b`'s joint zones, in zone order: the dims an Add preset is mirrored along (`clearPlacement`). */
export const jointDims = (b: Board): Dimension[] => [...new Set(jointZones(b).map(({ z }) => z.dim))];

/**
 * An Add preset's placement on a corner-jointed part (final review item 2, JF-SD14): the FIRST of `candidates` (the preset's
 * default placement, then its mirrors along `jointDims` — flag flips, inv 44: the miter at the other end, the other corner)
 * whose add the store would take (`addedJointHit` on `add(b, candidate)`, the store's own decider, never a re-derived test);
 * none clear, the default (`candidates[0]`), which the store then refuses as before. A part with no joint zones gets the
 * default untouched, so a plain part's presets are byte for byte as before.
 */
export function clearPlacement<T>(b: Board, bandTypes: readonly BandType[], candidates: readonly T[], add: (b: Board, c: T) => Board): T {
  if (candidates.length <= 1 || jointZones(b).length === 0) return candidates[0]!;
  return candidates.find((c) => addedJointHit(b, add(b, c), bandTypes) === null) ?? candidates[0]!;
}

