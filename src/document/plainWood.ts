import type { Board, CutFrom, Dimension, Dovetail } from './types';
import { fingerCorners, fingerSets, type FingerSet } from './boxJoints';
import type { FingerSetOf } from './fingerCornerKeys';
import { dovetailFaults, storedCorners } from './dovetails';
import { dovetailSpan, jointLineOf } from './dovetailModel';
import { toWorld } from './snapPoints';
import { EPS } from './tolerance';
import { formatLength, type Units } from '../units/length';

/**
 * The plain wood an uneven corner leaves past its joint, as the Plans sheet's callouts name it (fu 652, plain wood callouts spec
 * §2): THE one home of those words. Said by the way it faces in the drawing (`1" plain above`), never by the part's own edges, so
 * two parts turned or mirrored unlike each other read alike; read off the stored margins, never re-derived from the two parts.
 */

/** One world axis's two directions, in reading order: the side its MIN end names, its MAX end's, and which is said first. */
const SIDES = [
  { min: 'at the left', max: 'at the right', first: 'min' },
  { min: 'below', max: 'above', first: 'max' },
  { min: 'at the back', max: 'at the front', first: 'max' },
] as const;

/** The words for `lo` of plain wood at `b`'s min edge along `along` and `hi` at its max; '' when there is none. */
function plainWords(b: Board, along: Dimension, lo: number, hi: number, units: Units): string {
  const at = (v: number) => toWorld(b, { length: 0, width: 0, thickness: 0, [along]: v });
  const [p, q] = [at(0), at(b[along])];
  const axis = [0, 1, 2].find((i) => Math.abs(Math.abs(q[i]! - p[i]!) - b[along]) <= EPS);
  const up = axis === undefined ? lo <= hi : q[axis]! > p[axis]!;
  const [min, max] = up ? [lo, hi] : [hi, lo];
  const f = (n: number) => formatLength(n, units);
  // Off the drawing's axes there is no such name: the smaller first, so two copies agree.
  if (axis === undefined) {
    if (max <= EPS) return '';
    if (min <= EPS) return `${f(max)} plain at one edge`;
    return f(min) === f(max) ? `${f(min)} plain at each edge` : `${f(min)} plain at one edge and ${f(max)} at the other`;
  }
  const s = SIDES[axis]!;
  const both = [{ n: min, where: s.min }, { n: max, where: s.max }];
  if (s.first === 'max') both.reverse();
  const [one, two] = both.filter((x) => x.n > EPS);
  if (!one) return '';
  if (!two) return `${f(one.n)} plain ${one.where}`;
  return f(one.n) === f(two.n) ? `${f(one.n)} plain ${one.where} and ${two.where}` : `${f(one.n)} plain ${one.where} and ${f(two.n)} ${two.where}`;
}

/** What dovetail `d` leaves plain on its own part. Only its stored margins: lips are named by their own words. */
export function dovetailPlainWords(b: Board, d: Dovetail, units: Units): string {
  if (d.plainMin === undefined && d.plainMax === undefined) return '';
  const J = jointLineOf(d.dim);
  const [lo, hi] = dovetailSpan(b, d);
  return plainWords(b, J, lo, b[J] - hi, units);
}

/** What finger set `set` leaves plain on its own part. */
export function fingerPlainWords(b: Board, set: Pick<FingerSet, 'dim' | 'span'>, units: Units): string {
  if (!set.span) return '';
  const J = jointLineOf(set.dim as Dovetail['dim']);
  return plainWords(b, J, set.span[0], b[J] - set.span[1], units);
}

/** A part's joint end, as `trioPlainWood` keys it. */
export const plainKey = (part: string, dim: Dimension, end: CutFrom) => `${part}|${dim}-${end}`;

/**
 * The plain wood at each paired corner of a drawing's parts, under BOTH its ends: only the taller part keeps any, and its partner's
 * callout must say it too, or one joint would take two letters. Paired by the two joints' own pairings (`storedCorners`,
 * `fingerCorners`), never by nearness; a corner with a faulted dovetail is not looked up (a sound
 * taller part then names its own). `fingerSetOf` is the callouts' own lookup: a box
 * corner speaks only where BOTH callouts print the corner's reading, for the other one counts the plain wood as an odd finger.
 */
export function trioPlainWood(parts: readonly Board[], units: Units, fingerSetOf?: FingerSetOf): Map<string, string> {
  const out = new Map<string, string>();
  const put = (ends: readonly { part: string; dim: Dimension; end: CutFrom; words: string }[]) => {
    const words = ends.find((e) => e.words !== '')?.words;
    if (words !== undefined) for (const e of ends) out.set(plainKey(e.part, e.dim, e.end), words);
  };
  for (const { pair, parts: ps } of storedCorners(parts)) {
    if (pair.some((d, n) => dovetailFaults(ps[n]!, d).length > 0)) continue;
    put(pair.map((d, n) => ({ part: ps[n]!.id, dim: d.dim, end: d.end, words: dovetailPlainWords(ps[n]!, d, units) })));
  }
  const asPrinted = (b: Board, set: FingerSet) => {
    const own = fingerSets(b).find((x) => x.dim === set.dim && x.end === set.end);
    return own !== undefined && (fingerSetOf?.(b, own) ?? own).layout.count === set.layout.count;
  };
  for (const c of fingerCorners(parts)) {
    if (!c.ends.every((e) => asPrinted(parts[e.part]!, e.set))) continue;
    put(c.ends.map((e) => ({ part: parts[e.part]!.id, dim: e.dim, end: e.end, words: fingerPlainWords(parts[e.part]!, e.set, units) })));
  }
  return out;
}
