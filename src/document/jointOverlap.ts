/**
 * Joints on featured parts (spec §4.2): the KEPT-overlap notes. A feature a later edit (a Properties resize, a stretch)
 * brings into a joint's zone is kept, never clamped or dropped, as a fault a later edit causes is (invs 50, 53, 54); the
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
import type { BandType, Board, CutFrom, Dimension } from './types';
import { notClear, type ClearKind, type JointZone } from './jointClear';
import { dovetailJointZones } from './dovetails';
import { fingerJointZones } from './boxJoints';
import { dovetailOverlapNote } from './dovetailText';
import { boxOverlapNote } from './boxJointText';

/** One kind's lines: each zone of `zones` judged alone (`notClear`), deduped on kind | id | dim | end. */
function lines(b: Board, zones: readonly JointZone[], bandTypes: readonly BandType[], say: (f: ClearKind, dim: Dimension, end: CutFrom) => string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const z of zones) {
    for (const n of notClear(b, [z], bandTypes)) {
      const key = `${n.kind}|${n.id}|${z.dim}|${z.end}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(say(n.kind, z.dim, z.end));
    }
  }
  return out;
}

/** `b`'s dovetail notes (part-local), for its Dovetails section; empty when clear. Only the dovetail zones are judged
 *  (final review item 7: each panel computes its own half). */
export const dovetailOverlapNotes = (b: Board, bandTypes: readonly BandType[]): string[] =>
  lines(b, dovetailJointZones(b), bandTypes, dovetailOverlapNote);

/** `b`'s box-joint notes (part-local), for its Cuts section; empty when clear. Only the finger zones are judged. */
export const boxOverlapNotes = (b: Board, bandTypes: readonly BandType[]): string[] =>
  lines(b, fingerJointZones(b), bandTypes, boxOverlapNote);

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

