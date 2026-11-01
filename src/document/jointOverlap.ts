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
