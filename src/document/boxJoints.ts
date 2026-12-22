import type { Board, Cut, CutFrom, Dimension, Region, SloydDocument } from './types';
import { faceSlotEndRefusal } from './biscuitText';
import { faceSlotJointRefusal } from './biscuitSlotFaults';
import type { Units } from '../units/length';
import type { JointZone } from './jointClear';
import { clippedRegion, cutsThatRemoveStock, reachedRegion } from './cuts';
import { axisDimensions, boardExtents, endFacing, positionAxisOf, snapStep, spanToWorldOffset } from './geometry';
import { leans } from './lean';
import { hasTenons } from './roundTenons';
import { hasRectTenons } from './rectTenons';
import { hasMortises } from './mortises';
import { hasMiterSlots } from './miterSlots';
import { hasMiterKeys } from './miterKeys';
import { carriesJLips, dovetailAt, dovetailsOf } from './dovetailModel';
import { nextId } from './ids';
import { fingerAtMaxOf } from './fingerParity';
import { displayNames, worldParts } from './tree';
import {
  RUN_RANK, cornerCandidate, cutRunsThrough, engagedCorner, flushWithFar, meetsEnd, meetsRegion, planCorners, restoredToward, touchingNeighbours, unevenMargins, writeCorners, type Corner, type CornerCopy, type CornerEnd, type EndFlips,
  type JointKind, type NotedZone,
} from './cornerPlan';
import {
  BOX_NO_CORNER, BOX_WIDTH_POSITIVE, boxContainers, boxCutInTheWay, boxFeatureInTheWay, boxHeights, boxHoleInTheWay, boxIgnored, boxJointedLines,
  boxLengthLine, boxLinkedDisagree, boxLinkedMate, boxLinkSplit, boxMirrored, boxOddCount, boxOddCountAny, boxPlainLine,
  boxPlainStock, boxStaggered, boxSwapKept, boxThreeWay, boxTooShort, boxTwoCorners, type BoxFeature,
  boxBesideEdgeLips, boxDovetailsTwoEdges, boxOnDovetailEnd,
} from './boxJointText';
import { MOVE_OUT_COPY } from './cornerText';
import { EPS } from './tolerance';

/**
 * Box joints (box-joints spec): the ONE home of the finger layout (§3.3), the notch cuts it writes (§3.4), the
 * recogniser that reads them back from the cuts' SHAPE (§5.1) and the box-joint kind of the shared corner planner
 * (`cornerPlan.ts`, §3, §6). Pure: no store. Imports only a TYPE from `units` (CLAUDE.md, the `→ units` edge rule);
 * every sentence lives in `boxJointText.ts` (the shared ones in `cornerText.ts`).
 */


/** One corner's fingers along the shared span (spec, Amended 2026-10-27: equal fingers): `count` (≥ 4, odd or even; fu 489)
 *  segments over `length` (`H`), every one exactly `width` except at most ONE, the odd finger, `odd` wide; `odd === width`
 *  when there is none. Which end of the span the odd one sits at is the caller's (`segment`'s `oddEnd`). */
export interface FingerLayout { count: number; width: number; odd: number; length: number }

/**
 * The layout (spec, Amended 2026-10-27, the user's ruling: equal fingers, the leftover one odd finger, a sliver merged):
 * `k = ⌊H/w⌋` (an `H` within 1e-9 of a multiple counts as that multiple), `r = H − k·w`. `r ≤ 1e-9`: `k` fingers, every
 * one `w`. `r < w/4`: `k` fingers, the odd one `w + r` (the sliver merged into its neighbour). Else `k + 1` fingers, the
 * odd one `r`. The odd finger is always `H − (N − 1)·w`, computed directly. The `w/4` bound is judged to 1e-9 too (an `r`
 * within 1e-9 of `w/4` is `w/4`, which is not a sliver), so a metric span meant as exactly a quarter finger over does not
 * fall either side by float noise. Null when `w <= 0` or `N < 4` (fu 489: three read as a tenon, and its one-notch partner as a slot, part-locally); the caller words it.
 */
export function fingerLayout(H: number, w: number): FingerLayout | null {
  if (!(w > 0) || !(H > 0)) return null;
  let k = Math.floor(H / w);
  if ((k + 1) * w - H <= EPS) k += 1;
  const r = H - k * w;
  const count = r <= EPS ? k : r < w / 4 - EPS ? k : k + 1;
  if (count < 4) return null;
  return { count, width: w, odd: r <= EPS ? w : H - (count - 1) * w, length: H };
}

/**
 * Segment `k` (1-based from the part-local `J` min), the odd segment at `oddEnd`. Computed directly, never as a running
 * sum: odd at max, `[(k − 1)w, kw]` and the last `[(N − 1)w, H]`; odd at min, the first `[0, odd]`, then
 * `[odd + (k − 2)w, odd + (k − 1)w]`, the last ending exactly at `H`.
 */
export function segment(l: FingerLayout, k: number, oddEnd: CutFrom): [number, number] {
  const { count: N, width: w, odd, length: H } = l;
  // With no odd finger the end does not matter: one formula, so both ends give the same bytes.
  if (oddEnd === 'max' || odd === w) return k === N ? [(N - 1) * w, H] : [(k - 1) * w, k * w];
  if (k === 1) return [0, odd];
  return [odd + (k - 2) * w, k === N ? H : odd + (k - 1) * w];
}

export { fingerAtMaxOf };

/**
 * The notches one part of a corner carries (§3.4): one `Cut` per notch in segment order, ids taken in order. A part with
 * a finger at `J`'s min is notched at EVEN `k`, the other at ODD `k`. `face`/`from` name the end running into the corner,
 * `along` the part's `J` dimension; offsets are segment starts from that dimension's min (part-local). A full notch is
 * exactly `width` wide, the odd one exactly `odd`, and the last one `H −` its start. `base` (uneven-corners spec §4.1) is
 * where the shared span starts in the part's own `J` terms: each offset is `base +` the segment start, the widths as
 * without it (`0` for the shorter part and every even corner, so their cuts are byte for byte as before).
 */
export function notchCuts(
  l: FingerLayout, fingerAtMin: boolean, oddEnd: CutFrom, face: Dimension, from: CutFrom, along: Dimension, depth: number,
  ids: string[], base = 0,
): Cut[] {
  // `along` is implied by `face` and `across: 'thickness'` (a cut's position axis is never stored); a caller naming any
  // other dimension has its corner's axes wrong.
  if (along !== positionAxisOf(face, 'thickness')) throw new Error(`notchCuts: ${along} is not the position axis of ${face}`);
  const out: Cut[] = [];
  for (let k = fingerAtMin ? 2 : 1; k <= l.count; k += 2) {
    const [lo] = segment(l, k, oddEnd);
    // Not `hi − lo`: a full notch is exactly `width` wide (its end may then sit an ulp off the next segment's start,
    // which every reader takes at 1e-9).
    const width = k === l.count ? l.length - lo : k === 1 && oddEnd === 'min' && l.odd !== l.width ? l.odd : l.width;
    out.push({ id: ids[out.length], face, from, across: 'thickness', offset: base + lo, width, depth, stopMin: 0, stopMax: 0 });
  }
  return out;
}

/**
 * A finger set re-laid over a new length of its J span (fu 547 residue, stretch box-joint corners design R1): the stretch's ONE
 * use of the layout (inv 61: `fingerLayout` and `notchCuts`, nothing re-derived). The set keeps its finger width, its depth, its
 * end and where its span starts (`span[0]`, or 0); its odd finger stays at the end it is at, full fingers starting from the
 * other end, the finger-or-notch state there kept (with no odd finger, from `start`: the caller passes the planner's start edge,
 * J's world max). Both parts of a corner stretched together re-lay from the same world end with the same layout, so they stay
 * exact complements (the caller confirms it: `stretchPlan`'s pairing post-condition). Ids: the set's own, counted from `idsFrom`
 * (the stored board's J min, read through the mirror flag by the caller); an added notch takes `<the id farthest from it>~<n>`;
 * the cuts are returned in that order too, so the result is a pure function of the part (the preview and the action, and every
 * occurrence of one storage, agree). `'short'` when the new layout has fewer than four fingers (fu 489); `'even'` when a set read over a
 * `span` (an uneven corner's taller part, notched at both edges) would get an even count.
 */
export function relaidFingerCuts(set: FingerSet, length: number, start: CutFrom, idsFrom: CutFrom = 'min'): Cut[] | 'short' | 'even' {
  const layout = fingerLayout(length, set.layout.width);
  if (!layout) return 'short';
  if (set.span && layout.count % 2 === 0) return 'even';
  const anchor: CutFrom = set.oddEnd === null ? start : flipEnd(set.oddEnd);
  const was = set.layout.count;
  const fingerAtAnchor = anchor === 'min' ? set.fingerAtMin : fingerAtMaxOf(was, set.fingerAtMin);
  const fingerAtMin = anchor === 'min' ? fingerAtAnchor : fingerAtMaxOf(layout.count, fingerAtAnchor);
  const notches = Math.floor((layout.count - (fingerAtMin ? 1 : 0) + 1) / 2);
  // Ids and order are counted from `idsFrom`: the caller passes the end that is the STORED board's J min (a linked user mirrored
  // along J reads the Shape's J reversed, review of fu 547 residue), so every user of one Shape writes the same cuts in the same order.
  const flip = <T,>(xs: readonly T[]): T[] => (idsFrom === 'min' ? [...xs] : [...xs].reverse());
  const old = flip(set.cutIds);
  const last = old[old.length - 1]!;
  const ids = Array.from({ length: notches }, (_, i) => old[i] ?? `${last}~${i - old.length + 1}`);
  const along = positionAxisOf(set.dim, 'thickness');
  return flip(notchCuts(layout, fingerAtMin, flipEnd(anchor), set.dim, set.end, along, set.depth, flip(ids), set.span?.[0] ?? 0));
}

/** A recognised box joint at one end of one dimension (§5.1). `layout` is rebuilt from what was read; `fingerAtMin`
 *  says whether `J`'s min segment carries a finger on this part, `oddEnd` which end of `J` the odd finger is at (null
 *  when every segment is `width`). Never anything world-relative. `span` (uneven-corners spec §4.3) is the part-local
 *  `J` extent the set was read over, present ONLY when the second pass peeled plain wood off an end (so every set that
 *  reads today has no `span` key); `layout.length` is then the span's length and `fingerAtMin`/`oddEnd` are read on it. */
export interface FingerSet {
  dim: Dimension; end: CutFrom; layout: FingerLayout; depth: number; fingerAtMin: boolean; oddEnd: CutFrom | null;
  cutIds: string[]; span?: [number, number];
}

const ENDS: [Dimension, CutFrom][] = [['length', 'min'], ['length', 'max'], ['width', 'min'], ['width', 'max']];

/** A finger set's zone (part-local): `[b[dim] − depth, b[dim]]` (max end) or `[0, depth]` (min end) on its `dim`, the whole
 *  of the other two dimensions; the drawing tags the set's edges by it (joint callouts spec §5). A set with a `span` has
 *  its `J` narrowed to it (uneven-corners spec §4.4), so the plain wood past the joint is never tagged as the joint. */
export function fingerSetZone(b: Pick<Board, Dimension>, set: Pick<FingerSet, 'dim' | 'end' | 'depth' | 'span'>): Region {
  const r: Region = { length: [0, b.length], width: [0, b.width], thickness: [0, b.thickness] };
  r[set.dim] = set.end === 'min' ? [0, set.depth] : [b[set.dim] - set.depth, b[set.dim]];
  if (set.span) r[positionAxisOf(set.dim, 'thickness')] = [set.span[0], set.span[1]];
  return r;
}

/** The finger joint zones `jointClear`'s predicate judges (joints on featured parts spec §3.1): one per `fingerSets` set, its
 *  zone over the WHOLE J (`span` dropped: the refusal zone, as inv 62's, never the narrowed tag zone), no slab. */
/** `b`'s finger zones with their exemptions (fu 660): a set's own notches are never judged, and a cut running through the end by
 *  the set's depth is exempt (as `fingerCutInZone`). The kept-overlap notes and the planner's re-plan exemption both read it. */
export function fingerNotedZones(b: Board): NotedZone[] {
  const sets = fingerSets(b);
  return fingerJointZones(b).map((z, i) => ({ z, through: sets[i]!.depth, own: sets[i]!.cutIds }));
}

export function fingerJointZones(b: Board): JointZone[] {
  return fingerSets(b).map((set) => ({ region: fingerSetZone(b, { ...set, span: undefined }), slab: null, dim: set.dim, end: set.end }));
}

/** A cut (after an add or edit) reaching a finger set's zone (box joints on featured parts, spec §4.3): true unless it removes
 *  no stock, is one of the set's OWN cuts (fu 658), or runs straight through that end along the set's `dim`
 *  (`cutRunsThrough`, as at planning). Judged by the corner planner's own `meetsRegion` over each set's WHOLE-J zone
 *  (`fingerSetZone`, `span` dropped, as `fingerJointZones`): the store's `cutZoneRefusal` reads it, nobody re-derives it. */
export function fingerCutInZone(b: Board, cut: Cut): boolean {
  const sets = fingerSets(b);
  if (sets.length === 0) return false;
  const probe = { ...b, cuts: [cut] };
  if (cutsThatRemoveStock(probe).length === 0) return false;
  if (sets.some((set) => set.cutIds.includes(cut.id))) return false;
  const r = reachedRegion(probe, cut);
  return sets.some((set) => meetsRegion(r, fingerSetZone(b, { ...set, span: undefined }))
    && !cutRunsThrough(probe, cut, set.dim, set.end, set.depth));
}

/** Every finger set on the board, in the order length min, length max, width min, width max. */
export function fingerSets(board: Board): FingerSet[] {
  return ENDS.flatMap(([dim, end]) => fingerSetAt(board, dim, end) ?? []);
}

/**
 * The finger set at one end, decided from the cuts' SHAPE, never their stored fields (§5.1): a resize re-stores a notch
 * as a thickness-face pocket (`refaceFromEnd`), and it must still be seen. The stock-removing cuts whose clipped region
 * is open at that end face of `dim` and spans the whole thickness must ALL reach one depth into `dim` (a different one
 * means no set). Read along the other face dimension, those notches and the fingers between them alternate across all
 * of it in `N ≥ 4` segments (spec, Amended 2026-10-27; fu 489): every segment the same width `w`, except at most ONE END segment,
 * which may be any width in `(0, 1.25w)` (a width within 1e-9 of `w` is `w`, one within 1e-9 of `1.25w` is not under it).
 * Two differing end segments are not a set. `N` may be even (a finger at one edge, a notch at the other).
 *
 * Uneven-corners spec §4.3, the SECOND pass, only when that reading is no set: peel EVERY end segment that is wood (no
 * order, no choice); what is left is a set when it reads by the same rule with a NOTCH at both ends (an odd `N`), and it
 * records its part-local `span`. The taller part of an uneven corner is notched at both edges of the shared span (§4.2),
 * so a peeled segment is always its plain wood. Pass 1 runs first, so every set that reads today reads exactly the same.
 */
export function fingerSetAt(board: Board, dim: Dimension, end: CutFrom): FingerSet | null {
  const at = segmentsAt(board, dim, end);
  if (!at) return null;
  const { segs, depth, cutIds, H } = at;
  // Pass 1: today's reading over the whole of `J`, unchanged (no `span` key).
  const whole = readSegments(segs, H);
  if (whole) return { dim, end, layout: whole.layout, depth, fingerAtMin: whole.fingerAtMin, oddEnd: whole.oddEnd, cutIds };
  return peeled(dim, end, at);
}

/** One end's notches as a run of segments (`fingerSetAt`'s first half): `segs` `[lo, hi, isNotch]` in order over the whole
 *  of `J` (`H` long), the one notch `depth`, the cut ids in segment order. Null when the notches are no run (fewer than
 *  two, differing depths, overlapping or touching). */
function segmentsAt(board: Board, dim: Dimension, end: CutFrom): { segs: [number, number, boolean][]; depth: number; cutIds: string[]; H: number } | null {
  if (dim === 'thickness') return null;
  const P = positionAxisOf(dim, 'thickness');
  const H0 = board[P];
  // A CORNER cut (fu 882 B-1, inv 61) also opens on an edge of `J` (P's min or max): on a part jointed at two neighbouring
  // ends, the other end's corner notch is open at this end too, at its own depth, and read as one of this end's it broke
  // both readings (no set at either end). It is set aside here when it plainly belongs to that neighbouring end: its depth
  // here is not the one this end's other notches share, and its depth into the neighbour IS the one the neighbour's other
  // notches share. Any other corner cut is read as ever.
  const here = notchesAt(board, dim, end);
  const own = sharedDepth(here.filter((n) => !n.corner));
  const notches = here.filter((n) => {
    if (!n.corner || own === null || Math.abs(n.depth - own) <= EPS) return true;
    const side: CutFrom = n.lo <= EPS ? 'min' : 'max';
    const theirs = sharedDepth(notchesAt(board, P, side).filter((m) => !m.corner));
    const into = side === 'min' ? n.hi : H0 - n.lo;
    return theirs === null || Math.abs(into - theirs) > EPS;
  });
  if (notches.length < 2) return null;
  const depth = notches[0].depth;
  if (notches.some((n) => Math.abs(n.depth - depth) > EPS)) return null;
  notches.sort((a, b) => a.lo - b.lo);

  // The segments in order: [lo, hi, isNotch].
  const segs: [number, number, boolean][] = [];
  let at = 0;
  for (const n of notches) {
    if (n.lo > at + EPS) segs.push([at, n.lo, false]);
    else if (n.lo < at - EPS) return null; // overlapping notches
    else if (segs.length > 0) return null; // two notches touching: no finger between
    segs.push([n.lo, n.hi, true]);
    at = n.hi;
  }
  const H = board[P];
  if (at < H - EPS) segs.push([at, H, false]);
  else if (at > H + EPS) return null;
  return { segs, depth, cutIds: notches.map((n) => n.id), H };
}

/** The stock-removing cuts open at one end of `dim` and through the whole thickness, as `[lo, hi]` on the other face
 *  dimension (`J`), their depth into `dim`, and whether they also open on an edge of `J` (a corner cut). */
function notchesAt(board: Board, dim: Dimension, end: CutFrom): { id: string; lo: number; hi: number; depth: number; corner: boolean }[] {
  if (dim === 'thickness') return [];
  const P = positionAxisOf(dim, 'thickness');
  const D = board[dim];
  const T = board.thickness;
  const H = board[P];
  const out: { id: string; lo: number; hi: number; depth: number; corner: boolean }[] = [];
  for (const cut of cutsThatRemoveStock(board)) {
    if (cut.undercut !== undefined) continue;   // a sliding dovetail's socket is no finger notch (sliding dovetails spec S7)
    const r = clippedRegion(board, cut);
    const open = end === 'min' ? r[dim][0] <= EPS : r[dim][1] >= D - EPS;
    if (!open || r.thickness[0] > EPS || r.thickness[1] < T - EPS) continue;
    out.push({ id: cut.id, lo: r[P][0], hi: r[P][1], depth: end === 'min' ? r[dim][1] : D - r[dim][0], corner: r[P][0] <= EPS || r[P][1] >= H - EPS });
  }
  return out;
}

/** The one depth every given notch reaches (within EPS), or null when there is none or they differ. */
function sharedDepth(ns: readonly { depth: number }[]): number | null {
  if (ns.length === 0) return null;
  return ns.every((n) => Math.abs(n.depth - ns[0]!.depth) <= EPS) ? ns[0]!.depth : null;
}

/** Pass 2 on one end's segments: peel every wood end segment; a set only with a notch at BOTH ends of what is left, and
 *  only when something was peeled (with nothing peeled it is pass 1's reading). Its part-local `span` recorded. */
function peeled(dim: Dimension, end: CutFrom, { segs, depth, cutIds }: { segs: [number, number, boolean][]; depth: number; cutIds: string[] }): FingerSet | null {
  const rest = segs.slice(segs[0][2] ? 0 : 1, segs[segs.length - 1][2] ? segs.length : segs.length - 1);
  if (rest.length === segs.length || rest.length === 0 || !rest[0][2] || !rest[rest.length - 1][2]) return null;
  const span: [number, number] = [rest[0][0], rest[rest.length - 1][1]];
  const read = readSegments(rest, span[1] - span[0]);
  return read && { dim, end, layout: read.layout, depth, fingerAtMin: read.fingerAtMin, oddEnd: read.oddEnd, cutIds, span };
}

/**
 * A part's SECOND reading of its own cuts at one end (uneven-corners spec, Amended 2026-11-29, PR-1): pass 2's peel even
 * where pass 1 reads. Every number comes from the part's own notches; nothing is stored. Null when nothing is peeled or the
 * rest is no set. `fingerCorners` chooses between the two readings by the partner; `planFingerSets` re-reads it on the asking board.
 */
export function peeledSetAt(board: Board, dim: Dimension, end: CutFrom): FingerSet | null {
  const at = segmentsAt(board, dim, end);
  return at && peeled(dim, end, at);
}

/** Today's rule over one run of segments (`[lo, hi, isNotch]`, in order, `length` long): `N ≥ 4` (fu 489), every inner segment the
 *  same width, at most ONE end segment differing and that one in `(0, 1.25w)`. Null when they are no set. */
function readSegments(
  segs: [number, number, boolean][], length: number,
): Pick<FingerSet, 'layout' | 'fingerAtMin' | 'oddEnd'> | null {
  const N = segs.length;
  if (N < 4) return null;
  const len = (s: [number, number, boolean]) => s[1] - s[0];
  const width = len(segs[1]);
  if (segs.slice(1, N - 1).some((s) => Math.abs(len(s) - width) > EPS)) return null;
  const offMin = Math.abs(len(segs[0]) - width) > EPS;
  const offMax = Math.abs(len(segs[N - 1]) - width) > EPS;
  if (offMin && offMax) return null;
  const oddEnd: CutFrom | null = offMin ? 'min' : offMax ? 'max' : null;
  const odd = oddEnd === null ? width : len(segs[oddEnd === 'min' ? 0 : N - 1]);
  if (odd >= 1.25 * width - EPS) return null;
  return { layout: { count: N, width, odd, length }, fingerAtMin: !segs[0][2], oddEnd };
}

/** One part end of a paired box-joint corner: its index in the boards `fingerCorners` was given, the end, the PRINTED
 *  set (one of the part's own two readings) and whether that is the peeled one. */
interface FingerCornerSide { part: number; dim: Dimension; end: CutFrom; set: FingerSet; peeled: boolean }
/** A paired box-joint corner (uneven-corners spec, Amended 2026-11-29, PR-2): `ends[0].part < ends[1].part`; `key` names
 *  both ends, the lower index first (`i:dim-end|j:dim-end`), the key the joint callouts merge by (fu 638). */
export interface FingerCorner { ends: [FingerCornerSide, FingerCornerSide]; key: string }

/**
 * The ONE box-joint corner pairing (uneven-corners spec, Amended 2026-11-29, PR-2), over world parts (a `FlatDocument`'s
 * `boards`). Two part ends pair when (a) the corner planner's own test holds (`cornerCandidate`: perpendicular thickness
 * axes, each end in the other's slab to `TOUCH`, the J spans overlapping), each end FLUSH with the other's outside face
 * (`flushWithFar`, fu 891) and (b) a choice of the two parts' readings at
 * those ends CONFIRMS (`confirms`). The choice: pass 1 (`fingerSetAt`) on both when that confirms; else the ONE choice with
 * exactly one part peeled (`peeledSetAt`, offered only where `fingerSetAt` read no `span`) that confirms; two such choices,
 * or none, pair nothing. Never both peeled (a peeled set has a notch at both ends, so two of them are the same phase and
 * could never confirm). An end confirming at more than one corner pairs NOTHING there: every corner holding it is
 * dropped. Proximity alone never pairs; the partner only chooses between a part's own readings, never supplies a number.
 */
export function fingerCorners(boards: readonly Board[]): FingerCorner[] {
  const found: FingerCorner[] = [];
  // A part with no rectangular cuts holds no finger set (pass 1 reads none, so it never pairs or confirms twice): skipped
  // before the pair loop, the corners keeping ORIGINAL indices (`printedFingerSets` runs this on every cut list render).
  const cut = boards.flatMap((b, k) => (b.cuts.length > 0 ? [k] : []));
  for (let x = 0; x < cut.length; x += 1) {
    for (let y = x + 1; y < cut.length; y += 1) {
      const [i, j] = [cut[x]!, cut[y]!];
      // Inv 57: a LEANING part's pre-lean box is never presented as its extent, and `cornerCandidate` reads that box; the
      // planner refuses a leaning candidate at the same step (`planCorners`), so the pairing skips one (`leans`, its predicate).
      if (leans(boards[i]!) || leans(boards[j]!)) continue;
      const c = cornerCandidate(boards[i]!, boards[j]!);
      if (!c || !c.ends.every(flushWithFar)) continue;
      const sides = cornerReadings(c, i, j, true);
      if (!sides) continue;
      found.push({ ends: sides, key: sides.map(endKey).join('|') });
    }
  }
  const uses = new Map<string, number>();
  for (const k of found.flatMap((c) => c.ends.map(endKey))) uses.set(k, (uses.get(k) ?? 0) + 1);
  return found.filter((c) => c.ends.every((e) => uses.get(endKey(e)) === 1));
}

const endKey = (e: Pick<FingerCornerSide, 'part' | 'dim' | 'end'>): string => `${e.part}:${e.dim}-${e.end}`;

/**
 * The pairing's reading choice at ONE candidate corner (`fingerCorners`' step (b), PR-2), as the two sides, or null. Pass 1 on
 * both when that confirms; else the ONE choice with exactly one part peeled that confirms; two such choices, or none, null.
 * `depth` false (fu 980, `boxJointMisfits` only) drops `confirms`' two depth clauses and nothing else: the layout, the world
 * span and the opposite phase still have to agree, so a stale depth is still the SAME joint.
 */
function cornerReadings(c: Corner, i: number, j: number, depth: boolean): [FingerCornerSide, FingerCornerSide] | null {
  const [a, b] = [readingsAt(c.ends[0]), readingsAt(c.ends[1])];
  if (!a.pass1 || !b.pass1) return null;
  type Pick = [FingerSet, FingerSet, boolean, boolean];
  let pick: Pick | undefined;
  if (confirms(c, a.pass1, b.pass1, depth)) pick = [a.pass1, b.pass1, false, false];
  else {
    const one: Pick[] = [];
    if (a.peeled && confirms(c, a.peeled, b.pass1, depth)) one.push([a.peeled, b.pass1, true, false]);
    if (b.peeled && confirms(c, a.pass1, b.peeled, depth)) one.push([a.pass1, b.peeled, false, true]);
    // The two cannot both confirm (a peeled set has fewer segments than its own pass 1, so equal counts both ways would
    // give peeled A < pass-1 A = peeled B < pass-1 B = peeled A); the guard is the spec's rule, kept for safety.
    if (one.length === 1) pick = one[0];
  }
  if (!pick) return null;
  return [
    { part: i, dim: a.dim, end: a.end, set: pick[0], peeled: pick[2] },
    { part: j, dim: b.dim, end: b.end, set: pick[1], peeled: pick[3] },
  ];
}

/** A corner end's part dimension and end (the world axis it runs along into the corner, the world side it faces, read
 *  through `endFacing`), and the part's two readings there: pass 1 (`fingerSetAt`) and, only where that read no `span`,
 *  the peeled one. */
function readingsAt(e: CornerEnd): { dim: Dimension; end: CutFrom; pass1: FingerSet | null; peeled: FingerSet | null } {
  const dim = axisDimensions(e.part)[e.k]!;
  const end = endFacing(e.part, e.k, e.side);
  const pass1 = fingerSetAt(e.part, dim, end);
  return { dim, end, pass1, peeled: pass1 && !pass1.span ? peeledSetAt(e.part, dim, end) : null };
}

/**
 * Two readings CONFIRM a corner (PR-2 (b)): the same count, width and odd finger (1e-9); each set's depth the OTHER part's
 * thickness (1e-9); the same world J span (each set's `span`, or the whole J, crossed to the world by `spanToWorldOffset`,
 * inv 44); and opposite phase segment for segment: at the shared span's world min one part has a finger and the other a
 * notch, and the odd finger (when there is one) sits at the same world end of the span, each read in the part's OWN J
 * terms through `endFacing`, never by comparing world positions segment by segment.
 */
function confirms(c: Corner, sa: FingerSet, sb: FingerSet, depth = true): boolean {
  const [ea, eb] = c.ends;
  const { J } = c;
  const [la, lb] = [sa.layout, sb.layout];
  if (la.count !== lb.count || Math.abs(la.width - lb.width) > EPS || Math.abs(la.odd - lb.odd) > EPS) return false;
  if (depth && (Math.abs(sa.depth - ea.depth) > EPS || Math.abs(sb.depth - eb.depth) > EPS)) return false;
  const [wa, wb] = [worldJSpan(ea.part, J, sa), worldJSpan(eb.part, J, sb)];
  if (Math.abs(wa[0] - wb[0]) > EPS || Math.abs(wa[1] - wb[1]) > EPS) return false;
  if (fingerAtWorldMin(ea.part, J, sa) === fingerAtWorldMin(eb.part, J, sb)) return false;
  return oddAtWorld(ea.part, J, sa) === oddAtWorld(eb.part, J, sb);
}

/** A set's J extent in the world: its `span`, or the part's whole J, through the part's position on `J`. */
function worldJSpan(b: Board, J: number, set: FingerSet): [number, number] {
  const [lo, hi] = spanToWorldOffset(b, J, set.span ?? [0, b[axisDimensions(b)[J]!]]);
  return [b.position[J]! + lo, b.position[J]! + hi];
}

/** Whether a set's segment at the world J min of its span is a finger (the part's J min faces world min, or its J max does). */
const fingerAtWorldMin = (b: Board, J: number, set: FingerSet): boolean =>
  endFacing(b, J, -1) === 'min' ? set.fingerAtMin : fingerAtMaxOf(set.layout.count, set.fingerAtMin);

/** The world side (-1 min, +1 max) of J the set's odd finger sits at, or null with none. */
const oddAtWorld = (b: Board, J: number, set: FingerSet): -1 | 1 | null =>
  set.oddEnd === null ? null : set.oddEnd === endFacing(b, J, -1) ? -1 : 1;

/** One part's finger set whose stored `depth` no longer matches its partner's thickness (fu 980). `dim`/`end` name the set on
 *  `part` (part-local, as `fingerSetLine` prints them); `wanted` is the partner's REAL thickness, what a re-plan writes.
 *  `pastPartner`: the corner was found only with THIS set's partner RESTORED to the thickness the set was cut for (the end now
 *  runs past the thinned partner's far face, so neither the pairing nor the planner finds the corner); the partner's own set
 *  at that corner, when it too is stale, is not past. */
export interface BoxJointMisfit {
  part: string; dim: Dimension; end: CutFrom; partner: string; stored: number; wanted: number; pastPartner: boolean;
  /** The set's finger width (`layout.width`), what Box joint must be given again to keep this corner's layout (fu 987: the
   *  section's Finger width otherwise defaults from the thinnest selected part, so a thinned partner would change it). */
  width: number;
}

/**
 * The retry pairing (fu 980, fu 514's C1 for box joints): `updateBoard` keeps a part's min corner, so thinning the part at the
 * MAX position of a corner pulls its far face in and its partner's end now runs past the slab; `cornerCandidate` (and so the
 * planner) finds nothing. For each distinct stored depth `t` of one part's (`keep`'s) sets, the other part's twin is RESTORED to
 * that thickness (`restoredToward`: keeping its face toward the other part, the world min or max face as the placement puts it, fu 982 (b))
 * and the pairing re-run. A twin corner is accepted only when (1) its readings confirm as the
 * same joint (`cornerReadings(…, false)`, exactly the test every other corner passes: layout, world span, opposite phase) and
 * (2) `keep`'s set at the found end was cut for EXACTLY `t` (to `EPS`): the restoration is the thickness that end was cut
 * against, so the retry never invents a corner. The twin's own depth is NOT required to fit `keep` (a corner where both parts
 * were resized is still found, and both sets reported). The first accepted twin wins. `twin` is the corner end index holding
 * the TWIN board (its id is the real part's: the caller maps ids back).
 */
function restoredFingerCorner(
  a: Board, b: Board, setsOf: (x: Board) => readonly FingerSet[],
): { c: Corner; sides: [FingerCornerSide, FingerCornerSide]; twin: 0 | 1 } | null {
  for (const [keep, grow] of [[a, b], [b, a]] as const) {
    const tried = new Set<number>();
    for (const set of setsOf(keep)) {
      const t = set.depth;
      if (tried.has(t) || Math.abs(t - grow.thickness) <= EPS) continue;
      tried.add(t);
      const twin = restoredToward(grow, t, keep);
      const c = keep === a ? cornerCandidate(a, twin) : cornerCandidate(twin, b);
      if (!c) continue;
      const sides = cornerReadings(c, 0, 1, false);
      const twinAt = keep === a ? 1 : 0;
      if (sides && Math.abs(sides[1 - twinAt]!.set.depth - t) <= EPS) return { c, sides, twin: twinAt };
    }
  }
  return null;
}

/** Drop every corner holding an end two corners hold ambiguously (`touchingNeighbours` returns such an end; the planner
 *  refuses it, the decider pairs neither), until none is left (as `dovetails.ts`' own). */
function withoutTouchingNeighbours<T extends { c: Corner }>(found: readonly T[]): T[] {
  let left = [...found];
  for (;;) {
    const kept = touchingNeighbours(left.map((f) => f.c));
    if (Array.isArray(kept)) return left.filter((f) => kept.includes(f.c));
    const same = (e: CornerEnd) => e.part.id === kept.part.id && e.k === kept.k && e.side === kept.side;
    left = left.filter((f) => !f.c.ends.some(same));
  }
}

/**
 * THE box-joint misfit decider (inv 61, fu 980): notes only, never a check kind. `boards` are WORLD parts (`worldParts(doc)`,
 * or a `FlatDocument`'s boards). The oracle is the PLANNER's corner test (`cornerCandidate`), never `fingerCorners`: that
 * pairing requires each set's depth to be the partner's thickness and each end flush with the partner's outside face, so it
 * stops pairing exactly when a depth goes stale. A corner counts when the two ends' readings CONFIRM with the depth clauses
 * dropped (`cornerReadings(…, false)`: the same layout, world span and opposite phase, so it is the same joint), or, where
 * the candidate test finds nothing and the thickness axes differ, through the restored-thickness retry
 * (`restoredFingerCorner`; the misfit whose partner was restored is `pastPartner`). Leaning parts are skipped (inv 57, as the pairing). A corner
 * whose ends do not both engage their partners (`engagedCorner`, fu 983) is dropped; the rest then go through the planner's `touchingNeighbours` (fu 891): an end flush with one partner's outside face only touches a
 * neighbouring assembly's part. Each side whose set's `depth` differs from the REAL partner's thickness by more than `EPS` is
 * a misfit. Gate: fewer than two parts with a finger set returns `[]` before any pairing. Order: pairs in board order, then
 * the corner's ends.
 */
export function boxJointMisfits(boards: readonly Board[]): BoxJointMisfit[] {
  // Each part's sets read ONCE (the retry asks for them per pair).
  const sets = new Map<string, FingerSet[]>();
  for (const b of boards) if (b.cuts.length > 0 && !leans(b)) sets.set(b.id, fingerSets(b));
  const fingered = boards.filter((b) => (sets.get(b.id)?.length ?? 0) > 0);
  if (fingered.length < 2) return [];
  const real = new Map(fingered.map((b) => [b.id, b]));
  // `twin`: the end index holding a RESTORED twin (its partner's misfit is `pastPartner`), or null for an ordinary corner.
  const found: { c: Corner; sides: [FingerCornerSide, FingerCornerSide]; twin: 0 | 1 | null }[] = [];
  for (let i = 0; i < fingered.length; i++) {
    for (let j = i + 1; j < fingered.length; j++) {
      const [a, b] = [fingered[i]!, fingered[j]!];
      const c = cornerCandidate(a, b);
      if (c) {
        const sides = cornerReadings(c, 0, 1, false);
        if (sides) found.push({ c, sides, twin: null });
        continue;
      }
      if (axisDimensions(a).indexOf('thickness') === axisDimensions(b).indexOf('thickness')) continue;
      const r = restoredFingerCorner(a, b, (x) => sets.get(x.id)!);
      if (r) found.push(r);
    }
  }
  const out: BoxJointMisfit[] = [];
  for (const { c, sides, twin } of withoutTouchingNeighbours(found.filter((f) => engagedCorner(f.c)))) {
    const parts = c.ends.map((e) => real.get(e.part.id)!);
    for (let n = 0; n < 2; n++) {
      const { set, dim, end } = sides[n]!;
      const partner = parts[1 - n]!;
      if (Math.abs(set.depth - partner.thickness) > EPS) {
        out.push({
          part: parts[n]!.id, dim, end, partner: partner.id, stored: set.depth, wanted: partner.thickness, pastPartner: twin === 1 - n,
          width: set.layout.width,
        });
      }
    }
  }
  return out;
}

/** A finger set no part meets (fu 979): its partner was moved away or deleted. Named by its end (a finger set IS cuts). */
export interface BoxJointOrphan { part: string; dim: Dimension; end: CutFrom }

/**
 * THE box-joint orphan decider (fu 979, orphaned joints spec D1; notes only, never a check kind, inv 61). `boards` are WORLD
 * parts. A finger set is orphaned when no other part meets its end (`meetsEnd`, the ONE meeting test: the planner's candidate
 * corner, engaged, as they are or with one side restored: the other part to the set's `depth`, or this part to the other's
 * finger-set depths), so an end the misfit decider reads, or drops as
 * ambiguous, is never orphaned. A leaning part is skipped (inv 57). `of`: only that world part's (the panel). Order: board order,
 * then `fingerSets`' order.
 */
export function boxJointOrphans(boards: readonly Board[], of?: string): BoxJointOrphan[] {
  // Each part's finger-set depths (what they were cut for; `meetsEnd` restores `x` to these), read once.
  const depths = new Map<string, number[]>();
  const cutForOf = (y: Board): number[] => {
    let v = depths.get(y.id);
    if (v === undefined) depths.set(y.id, v = y.cuts.length === 0 || leans(y) ? [] : [...new Set(fingerSets(y).map((f) => f.depth))]);
    return v;
  };
  const out: BoxJointOrphan[] = [];
  for (const x of boards) {
    if ((of !== undefined && x.id !== of) || x.cuts.length === 0 || leans(x)) continue;
    for (const set of fingerSets(x)) {
      if (!meetsEnd(x, set.dim, set.end, [set.depth], boards, cutForOf)) out.push({ part: x.id, dim: set.dim, end: set.end });
    }
  }
  return out;
}

/**
 * Spec §3.3: the thinner part's thickness rounded DOWN to the drag grid (`snapStep`; metric, whole mm, stored as
 * `k / 25.4` as `snapToGrid` does), never below 1/4" (6 mm). The 1e-9 slack keeps a thickness already on the grid where
 * it is (`12 / 25.4 * 25.4` is not exactly 12).
 */
export function defaultFingerWidth(thinner: number, units: Units): number {
  const perInch = units.display === 'metric-mm' ? 25.4 : 1 / snapStep(units);
  const least = units.display === 'metric-mm' ? 6 : 0.25 * perInch;
  return Math.max(Math.floor(thinner * perInch + EPS), least) / perInch;
}

/**
 * Uneven corners spec §4.2 (`w′`; the spec governs over the plan's literal `w − n·g`, controller ruling, Task 8 review):
 * the nearest GRID width strictly below the typed `w` (`snapStep`, 1 mm in metric), then each grid width below it down to
 * 1/4" (6 mm), the first whose layout over `H` has an ODD count, or null when none does. Counted in whole grid steps, so the
 * width checked is exactly the width the sentence prints (metric stored as `k / 25.4`, as `defaultFingerWidth`); a typed
 * width within 1e-6 of a grid step counts as that step.
 */
export function oddFingerWidth(H: number, w: number, units: Units): number | null {
  const metric = units.display === 'metric-mm';
  const perInch = metric ? 25.4 : 1 / snapStep(units);
  const least = metric ? 6 : 0.25 * perInch;
  for (let k = Math.ceil(w * perInch - 1e-6) - 1; k >= least; k -= 1) {
    const c = k / perInch;
    const l = fingerLayout(H, c);
    if (l !== null && l.count % 2 === 1) return c;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// The planner (spec §3, §6; plan Spec difference 3 revised): box joints' kind over the shared corner planner
// (`cornerPlan.ts`)
// ---------------------------------------------------------------------------------------------------------------------

/** The action's inputs (spec §4): the typed finger width and Swap fingers. */
export interface BoxJointOptions { width: number; swap: boolean }
/** One jointed corner: its two parts' WORLD ids and the ONE layout they share. */
export interface BoxJointCorner { a: string; b: string; layout: FingerLayout }
/**
 * The plan. `parts` maps every jointed WORLD part (its occurrence id) to its full new world board; another placement of
 * a definition follows through the write-back (inv 46). A Shape's users all carry the Shape's ONE new set of shared
 * fields, read through their own flags (Spec difference 3 revised). `notes` are the success lines in order: the jointed
 * line(s), then the Swap-kept and plain-wood lines of uneven corners (uneven corners spec §4.2, §5.3), then the length
 * lines, then the ignored lines.
 */
export interface BoxJointPlan { parts: Map<string, Board>; corners: BoxJointCorner[]; notes: string[] }

/** One side's notches in its WORLD part's own `J` terms: the phase (`fingerAtMin`) and the odd finger's end. */
interface FingerSide { fingerAtMin: boolean; oddEnd: CutFrom }
/**
 * One corner's box-joint plan: the ONE layout, and each side's part-local phase and odd end (side 0, side 1). Uneven
 * corners spec §4.1, §4.2: `hi` the taller side (null on an even corner); `base` each side's part-local `J` offset of the
 * shared span's start on its WORLD board (Hi's `plainMin`, Lo's `0`; `[0, 0]` on an even corner), `baseAtMax` the margin at
 * its `J` max (Hi's `plainMax`), which is where the span starts on a Shape's own board mirrored along `J` (inv 44: the
 * flag picks the other margin, never arithmetic on stations); `swapKept` when Swap fingers was asked on an uneven corner,
 * whose phase it leaves alone.
 */
interface FingerCornerPlan {
  layout: FingerLayout; sides: [FingerSide, FingerSide];
  hi: 0 | 1 | null; base: [number, number]; baseAtMax: [number, number]; swapKept: boolean;
}

/** The first feature a part may not carry yet (spec §3.5; dovetails spec §3.6: dovetails last; joints on featured parts
 *  spec §4.1: angle cuts, curves, profiles and bands are judged clear of the joint by the planner's `notClear` instead;
 *  apron tenons spec §6: a rectangular tenon, and mortises, which an end move would leave behind; splined miters C15: miter
 *  slots, likewise; keyed miters §9: miter keys, likewise), in the copy's order, or null. */
function featureOf(b: Board): BoxFeature | null {
  if (leans(b)) return 'lean';
  if (hasTenons(b)) return 'round tenon';
  if (hasRectTenons(b)) return 'tenon';
  if (hasMortises(b)) return 'mortises';
  if (hasMiterSlots(b)) return 'miter slots'; // splined miters C15: an end move would leave them behind, as mortises
  if (hasMiterKeys(b)) return 'miter keys'; // keyed miters §9 (C15 there): an end move would leave the kerfs behind, as slots
  return null;
}

const flipEnd = (e: CutFrom): CutFrom => (e === 'min' ? 'max' : 'min');

/** A side's phase and odd end read through a Shape's own board's `j` flip (the finger at J's min becomes the one at
 *  J's max; the odd end flips). */
function localSide(l: FingerLayout, s: FingerSide, flips: EndFlips): FingerSide {
  return flips.j ? { fingerAtMin: fingerAtMaxOf(l.count, s.fingerAtMin), oddEnd: flipEnd(s.oddEnd) } : s;
}

const BOX_COPY: CornerCopy<BoxFeature> = {
  noCorner: BOX_NO_CORNER, mirrored: boxMirrored, containers: boxContainers, heights: boxHeights, twoCorners: boxTwoCorners,
  threeWay: boxThreeWay, plainStock: boxPlainStock, cutInTheWay: boxCutInTheWay, holeInTheWay: boxHoleInTheWay, featureInTheWay: boxFeatureInTheWay,
  linkedMate: boxLinkedMate, linkedDisagree: boxLinkedDisagree, linkSplit: boxLinkSplit, ignored: boxIgnored,
  length: boxLengthLine, staggered: boxStaggered, plain: boxPlainLine, moveOut: MOVE_OUT_COPY,
};

/** Box joints as a corner joint kind (`JointKind`), for the typed width and Swap fingers. */
function boxKind(opts: BoxJointOptions): JointKind<FingerCornerPlan, BoxFeature> {
  return {
    copy: BOX_COPY,
    featureOf,
    storedZones: fingerNotedZones,
    // Butt biscuits spec §12 C10, narrowed by fu 857: a face slot refuses here only at the end it lies ON. One set out from either
    // end keeps its world place through the end move (`resizeEnd` rebases it), and one the joint would cut is refused on the trial
    // parts (`faceSlotJointRefusal`), so a carcase side biscuited on its broad face can be jointed at either end.
    // Mixed corner joints (fu 503): dovetails may sit at the OTHER end of the jointed dimension (R1: never at this end; R4: never
    // with lips along the part's edges, `carriesJLips`). The box planner moves its corners' run ends, so with R1, R2 and R4 a stored
    // dovetail sits only at the other end, an end feature `resizeEnd` keeps; a part MOVED out whole (fu 982) is `crossJoints`' D4.3.
    endRefusal: (b, d, end, name) => faceSlotEndRefusal('box joints')(b, d, end, name)
      ?? (d !== 'thickness' && dovetailAt(b, d, end) ? boxOnDovetailEnd(name, d, end) : null)
      ?? (dovetailsOf(b).some(carriesJLips) ? boxBesideEdgeLips(name) : null),
    jointedDims: (b) => fingerSets(b).map((x) => x.dim),
    // The move-out's D4.3 (fu 503, review finding 1): a moved part's dovetails move with it.
    crossJoints: (b) => ({ word: 'dovetails', ends: dovetailsOf(b).map((x) => ({ dim: x.dim, end: x.end })) }),
    // R2: dovetails stored on another dimension would make a three-way corner.
    crossDimRefusal: (b, d, name) => (dovetailsOf(b).some((x) => x.dim !== d) ? boxDovetailsTwoEdges(name) : null),
    removeAt(b, d, end) {
      const set = fingerSetAt(b, d, end);
      if (set) b.cuts = b.cuts.filter((c) => !set.cutIds.includes(c.id));
    },
    /**
     * The layout over the joint's `H` (an even corner: `ea.part`'s J extent, as before; an uneven corner: the SHORTER
     * part's, the shared span, so the order of selection cannot change it, uneven corners spec §3.1), then the start edge
     * and the phase. On an uneven corner (§4.2) an even count refuses (`boxOddCount` with `oddFingerWidth`, or
     * `boxOddCountAny`), and the phase is fixed: Hi notched at odd `k`, Lo fingered there (with `N` odd, at both ends,
     * whichever way each part's `J` runs), Swap fingers set aside (`swapKept`).
     */
    planCorner(c, _ops, doc, nameOf) {
      const { ends: [ea, eb], J, uneven } = c;
      const H = uneven === undefined ? boardExtents(ea.part)[J]! : boardExtents(c.ends[uneven.hi === 0 ? 1 : 0].part)[J]!;
      const layout = fingerLayout(H, opts.width);
      if (!layout) return boxTooShort(nameOf(ea.part), nameOf(eb.part), opts.width, doc.units);
      // The start edge (full fingers start there, the odd one is at the other end): J's world MAX on every axis, so the
      // odd finger is at J's world MIN — the bottom for Y, the BACK for Z (+Z is the front, `drawing.ts`), the left for X
      // (ruled 2026-10-27 after review). Each part reads it in its OWN J terms (`endFacing`) and computes its segments
      // directly from there; the two parts share J's world span (on an uneven corner the shared span, Hi's notches offset by
      // `base`), so their notches are exact complements over it.
      const startSide: -1 | 1 = 1;
      const side = (e: CornerEnd, startFinger: boolean): FingerSide => {
        const start = endFacing(e.part, J, startSide);
        return { oddEnd: flipEnd(start), fingerAtMin: start === 'min' ? startFinger : fingerAtMaxOf(layout.count, startFinger) };
      };
      if (uneven === undefined) {
        const aStartFinger = (RUN_RANK[ea.k]! < RUN_RANK[eb.k]!) !== opts.swap;
        return { layout, sides: [side(ea, aStartFinger), side(eb, !aStartFinger)], hi: null, base: [0, 0], baseAtMax: [0, 0], swapKept: false };
      }
      const { hi } = uneven;
      const [hiPart, loPart] = [c.ends[hi].part, c.ends[hi === 0 ? 1 : 0].part];
      if (layout.count % 2 === 0) {
        const names = [nameOf(ea.part), nameOf(eb.part), nameOf(hiPart), nameOf(loPart)] as const;
        const suggested = oddFingerWidth(H, opts.width, doc.units);
        return suggested === null ? boxOddCountAny(...names) : boxOddCount(...names, suggested, doc.units);
      }
      // N odd: a finger at the start edge is a finger at both ends, so Lo's `true` and Hi's `false` hold in either J frame.
      const m = unevenMargins(hiPart, J, uneven);
      const base: [number, number] = [0, 0];
      const baseAtMax: [number, number] = [0, 0];
      base[hi] = m.plainMin ?? 0;
      baseAtMax[hi] = m.plainMax ?? 0;
      return { layout, sides: [side(ea, hi !== 0), side(eb, hi !== 1)], hi, base, baseAtMax, swapKept: opts.swap };
    },
    /** Add `op`'s notches at `end` (spec §3.4), ids minted here, the side's phase and odd end in `b`'s own `J` terms, each
     *  offset by where the shared span starts in them (uneven corners spec §4.1: `base`, or under the `j` flip the other
     *  margin, `baseAtMax`; `0` for Lo and every even corner, so their cuts are byte for byte as before). */
    addAt(b, op, end, plan, side, flips) {
      const { fingerAtMin, oddEnd } = localSide(plan.layout, plan.sides[side], flips);
      const along = positionAxisOf(op.d, 'thickness');
      const ids = Array.from({ length: plan.layout.count }, () => nextId());
      const base = flips.j ? plan.baseAtMax[side] : plan.base[side];
      b.cuts = [...b.cuts, ...notchCuts(plan.layout, fingerAtMin, oddEnd, op.d, end, along, op.depth, ids, base)];
    },
    /** The layout, the phase and the odd finger's end, Shape-local (with no odd finger its end is no part of the
     *  layout: null). Not the uneven margins: the generic part compares every uneven end's Shape-local margins at 1e-9
     *  (uneven corners Task 3 fix round 1); an exact copy here would refuse the same drawer at another world offset. */
    signature(plan, side, flips) {
      const l = plan.layout;
      const s = localSide(l, plan.sides[side], flips);
      return [l.count, l.width, l.odd, s.fingerAtMin, l.odd === l.width ? null : s.oddEnd];
    },
    /** Uneven corners (uneven corners spec §4.1, §4.2): the joint over the shared span, Hi notched at both its edges. */
    unevenCorners: true,
    /** Re-plan past a thinned part (fu 982 (a) D1): the misfit decider's own retry, `restoredFingerCorner`, never proximity. */
    restored: (a, b) => restoredFingerCorner(a, b, cachedFingerSets)?.c ?? null,
  };
}

/** `fingerSets` per world board object, for the planner's restored retry (fu 982 (a)): the misfit decider's lesson (fu 980,
 *  170 ms on 80 parts without its per-board cache). A world board is never mutated after `worldParts` builds it. */
const fingerSetsCache = new WeakMap<Board, readonly FingerSet[]>();
function cachedFingerSets(b: Board): readonly FingerSet[] {
  let sets = fingerSetsCache.get(b);
  if (sets === undefined) {
    sets = fingerSets(b);
    fingerSetsCache.set(b, sets);
  }
  return sets;
}

/**
 * Box joint the corners among the selected world parts `ids` (spec §3, §6). Every refusal is decided before any
 * mutation, in this order:
 * 1. `width` not finite and more than zero.
 * 2.–4. and 6. The shared corner planner (`planCorners`, `cornerPlan.ts`): a part in a mirrored copy; the corners and
 *    their refusals; per part end the plain-stock test (`featureOf`), the old finger set removed (`fingerSetAt`), the
 *    exact run-out and the corner region; linked parts and the link post-condition.
 * 5. Per corner (the kind's `planCorner`), `fingerLayout` on the shared `H` (too short refuses); the start edge (J's
 *    world max on every axis; the odd finger at J's world min); the phase (Z, X, Y take a finger at the start edge;
 *    `swap` inverts); the notches. Linked users compare the layout, phase and odd end Shape-local (through the flag
 *    when `mirrorDim` is `J`).
 * On an uneven corner (uneven corners spec §4.1, §4.2) the layout is over the shared span, an even count refuses, and the
 * phase is fixed. `notes`: the jointed line(s), then one Swap-kept line per uneven corner Swap left alone, then one
 * plain-wood line per uneven corner (`cornerPlainLine`), then the length lines, then the ignored lines.
 * Selected ids that are not world parts are skipped.
 */
export function boxJointPlan(doc: SloydDocument, ids: readonly string[], opts: BoxJointOptions): BoxJointPlan | string {
  if (!(Number.isFinite(opts.width) && opts.width > 0)) return BOX_WIDTH_POSITIVE;
  const planned = planCorners(doc, ids, boxKind(opts));
  if (typeof planned === 'string') return planned;
  const names = displayNames(doc);
  const byId = new Map(worldParts(doc).map((b) => [b.id, b]));
  const nameOf = (id: string) => names.get(id) ?? byId.get(id)!.name;
  // Fix round 1 ruling (butt biscuits C10): a face slot the planned fingers cut into, or any other face slot fault they ADD, refuses.
  const faceSlotHit = faceSlotJointRefusal(byId, planned.parts, doc.bandTypes, nameOf, 'box joints');
  if (faceSlotHit) return faceSlotHit;
  const corners = planned.corners.map(({ a, b, plan }) => ({ a, b, layout: plan.layout }));
  // Uneven corners spec §4.2: one line per uneven corner Swap fingers left alone, in corner order, naming Hi then Lo.
  const kept = planned.corners.filter(({ plan }) => plan.swapKept).map(({ a, b, plan }) => {
    const [hi, lo] = plan.hi === 0 ? [a, b] : [b, a];
    return boxSwapKept(nameOf(a), nameOf(b), nameOf(hi), nameOf(lo));
  });
  const notes = [
    ...boxJointedLines(corners.map((c) => c.layout), corners.map((c) => [nameOf(c.a), nameOf(c.b)] as const), doc.units),
    ...planned.moved, ...kept, ...planned.plain, ...planned.lengths, ...planned.ignored,
  ];
  return { parts: planned.parts, corners, notes };
}

/** Write a plan (Spec difference 3 revised): `writeCorners` (`writeBackParts`, one `{ before, after }` per planned world
 *  part, with `keepWorld`, spec §6), so every placement of a definition and every user of a Shape follows. */
export function applyBoxJoints(doc: SloydDocument, plan: BoxJointPlan): SloydDocument {
  return writeCorners(doc, plan.parts);
}
