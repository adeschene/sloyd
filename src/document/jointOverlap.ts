/**
 * Joints on featured parts (spec §4.2): the KEPT-overlap notes. A feature a later edit (a Properties resize, a stretch)
 * brings into a joint's zone is kept, never clamped or dropped, as a fault a later edit causes is (invs 50, 53, 54); the
 * part's Dovetails section and its Cuts section (box joints have no single-part section) say so, one line per feature per
 * jointed end. Read through the ONE predicate (`notClear`), judged ZONE BY ZONE as the store's `jointClearRefusal` is, so a
 * feature reaching both ends gets a line at each; a lipped front's J strip is named by its entry's `dim`/`end`, so a feature
 * meeting the end zone AND a strip is one line. A swept profile with no path counts as meeting every zone (`notClear`), so it
 * is listed at every jointed end: never under-reported.
 *
 * Its own leaf, not `jointClear.ts`: that module imports neither zone home (`dovetails.ts`, `boxJoints.ts` import it).
 */
import type { BandType, Board, CutFrom, Dimension } from './types';
import { notClear, type ClearKind, type JointZone } from './jointClear';
import { dovetailJointZones } from './dovetails';
import { fingerJointZones } from './boxJoints';
import { dovetailOverlapNote } from './dovetailText';
import { boxOverlapNote } from './boxJointText';

/** The notes for `b` (part-local): `dovetails` for its Dovetails section, `box` for its Cuts section; empty when clear. */
export function jointOverlapNotes(b: Board, bandTypes: readonly BandType[]): { dovetails: string[]; box: string[] } {
  const lines = (zones: readonly JointZone[], say: (f: ClearKind, dim: Dimension, end: CutFrom) => string): string[] => {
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
  };
  return { dovetails: lines(dovetailJointZones(b), dovetailOverlapNote), box: lines(fingerJointZones(b), boxOverlapNote) };
}
