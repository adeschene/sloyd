import type { Band, Board, Dimension, FlatDocument, Region } from '../../document/document';
import { clippedRegion } from '../../document/cuts';
import { HOLE_EPS, holeRegion } from '../../document/holes';
import { honouredHoles } from '../../document/holeFaults';
import { bandRegions, crossSectionOverlaps, featureMeetsBox, featureTouchesEnd, runsOutThrough, shapedFeatures } from '../../document/featureRegions';
import { runDim } from '../../document/profiles';
import { hasMortises, mortiseRegion, mortisesOf } from '../../document/mortises';
import { hasRectTenons } from '../../document/rectTenons';
import { slidingHalfOf } from '../../document/slidingJoints';
import { biscuitLens, hasMiterSlots, miterSlotsOf, slotPrism } from '../../document/miterSlots';
import { isBiscuitSlot } from '../../document/biscuitModel';
import { hasMiterKeys, keyPrism, miterKeysOf } from '../../document/miterKeys';
import { biscuitSlotsOf, faceBiscuitLens, hasBiscuitSlots } from '../../document/biscuitSlots';
import { hasTenons, tenonsOf, tenonZone } from '../../document/roundTenons';
import { DIMENSION_ORDER } from '../../document/geometry';
import { cornerJointed } from '../../document/leanKeep';
import type { V3 } from '../../document/angleCuts';
import type { ShapedFeature } from '../../document/featureRegions';
import type { FeatureWord } from '../../document/ruledOutText';
import { applyJoints, tenonSection } from './recipes';
import type { JoinWatch, JointChoice } from './recipes';
import { rangesOf } from './sites';
import type { JointKind, Site } from './sites';

/** What ruled a kind out, as the summary names it (spec §3.5; P8's words, `ruledOutText.ts`). */
export type { FeatureWord };
/** A kind ruled out at a site: by a FEATURE of `part` in the way (`feature`), or, before any trial, because the site's ENTERING
 *  part `part` is one joinery leaves alone (`leftAlone`; fu 905 D2's pre-call, copy review fu 972: its line is the part's
 *  left-alone sentence, never a feature `in the way`). */
export type RuledOut = { site: number; kind: Exclude<JointKind, 'butt'>; part: number } & ({ feature: FeatureWord; leftAlone?: never } | { leftAlone: true; feature?: never });

const DIMS: readonly Dimension[] = ['length', 'width', 'thickness'];
/** Touching is allowed: a conflict is an overlap above float noise on all three dimensions (spec §3.3, amended). */
const overlaps = (a: Region, b: Region) => DIMS.every((d) => Math.min(a[d][1], b[d][1]) - Math.max(a[d][0], b[d][0]) > HOLE_EPS);
/** fu 415: how deep into the old wood the growing end's face is probed (a feature only meeting the end). */
const END_FACE = 1e-6;
// A cam-paired hole's stored point dropped (pointed bottoms spec §6: judged flat).
const holeRegions = (b: Board) => honouredHoles(b).map(holeRegion);
/** One part's mortise boxes (`mortiseRegion`, exact for each prism), read once per `featureAllowed` call off the part as
 *  `flatDocument` gave it (apron tenons spec §6), and moved into the trial's frame by the running shift. (`resizeEnd` has
 *  re-anchored mortises since fu 721, so the mid-trial board's own would agree; reading the original once keeps the cache.) */
type MortiseCache = (part: number) => Region[] | null;
/** One part's stored miter slots, key kerfs and face biscuit slots (fu 970 D3), and its round tenons' zones (fu 460 D3), each as its word and its board-local box, read
 *  once per `featureAllowed` call off the part as `flatDocument` gave it and moved into the trial's frame by the running shift,
 *  as mortises are. */
type SlotEntry = { word: FeatureWord; region: Region };
type SlotCache = (part: number) => SlotEntry[] | null;
const hasSlots = (b: Board) => hasMiterSlots(b) || hasMiterKeys(b) || hasBiscuitSlots(b) || hasTenons(b);
/** The whole stock: the region of a slot, kerf or face slot whose shape cannot be built (spec D3: never ignored, CONSERVATIVE). */
const stockBox = (b: Board): Region => ({ length: [0, b.length], width: [0, b.width], thickness: [0, b.thickness] });
/** The box of a feature's vertices (DIMENSION_ORDER), or the whole stock when any bound is not finite. */
const boxOf = (b: Board, ps: readonly V3[]): Region => {
  const out = {} as Region;
  DIMENSION_ORDER.forEach((d, i) => { out[d] = [Math.min(...ps.map((p) => p[i]!)), Math.max(...ps.map((p) => p[i]!))]; });
  return DIMENSION_ORDER.every((d) => Number.isFinite(out[d][0]) && Number.isFinite(out[d][1])) ? out : stockBox(b);
};
/** Each slot's, kerf's and face slot's region through its ONE reader: a spline slot's prism (`slotPrism`, mouth and floor), a
 *  biscuit slot's JUDGED lens (`biscuitLens`, never the drawn one, inv 68), a kerf's prism (`keyPrism`) and a face slot's JUDGED
 *  lens (`faceBiscuitLens`, inv 70). The box holds every vertex, so it is CONSERVATIVE (it may be larger than the feature, never
 *  smaller); a reader that returns null (no usable miter, a kerf off its edge) gives the whole stock. Then each round tenon's
 *  ZONE (fu 460 D3: `tenonZone`, THE zone, the end slab from the shoulder to the end over the full section; CONSERVATIVE, as a
 *  cut anywhere in it faults the tenon, `tenonFaults`' `meets-feature`), worded `round tenons`. */
function slotRegions(b: Board): SlotEntry[] {
  const out: SlotEntry[] = [];
  for (const s of miterSlotsOf(b)) {
    if (isBiscuitSlot(s)) {
      const l = biscuitLens(b, s, 'judged');
      out.push({ word: 'biscuit slots', region: l ? boxOf(b, [...l.near, ...l.far, ...l.mouth]) : stockBox(b) });
    } else {
      const p = slotPrism(b, s);
      out.push({ word: 'spline slots', region: p ? boxOf(b, [...p.mouth, ...p.floor]) : stockBox(b) });
    }
  }
  for (const k of miterKeysOf(b)) {
    const p = keyPrism(b, k);
    out.push({ word: 'key kerfs', region: p ? boxOf(b, [...p.near, ...p.far]) : stockBox(b) });
  }
  for (const f of biscuitSlotsOf(b)) {
    const l = faceBiscuitLens(b, f, 'judged');
    out.push({ word: 'biscuit slots', region: boxOf(b, [...l.near, ...l.far, ...l.mouth]) });
  }
  for (const t of tenonsOf(b)) out.push({ word: 'round tenons', region: tenonZone(b, t) });
  return out;
}
const hasShaped = (b: Board) => b.curves.length > 0 || b.profiles.length > 0;

/** A conflict: the part (a flat-document index) and the feature met. */
type Hit = { part: number; word: FeatureWord };
/** One part's shaped features, read once per `featureAllowed` call off the part BEFORE any trial (P5). */
type Shapes = { view: Board; features: ShapedFeature[] };
type ShapeCache = (part: number) => Shapes | null;
/** One part's bands with their regions (P9, P10), read once per `featureAllowed` call off the part BEFORE any trial. */
type Bands = { band: Band; region: Region | null }[];
type BandCache = (part: number) => Bands | null;
/** The joint kind a trial joins (every choice of one trial is one kind); only the band clause reads it (P11). `loose-tenon` is
 *  deliberately not a TrialKind: no box trial or feature rule here judges it; the loose tenon planner's own faults and stops decide
 *  (fu 905 r2 D2, the pre-call trial in `alreadyJoined.ts`). */
type TrialKind = Exclude<JointKind, 'butt' | 'loose-tenon' | 'box-joint' | 'dovetail' | 'half-blind-dovetail'>;
/** Whether a kind GROWS (mortise-tenon, dado, stopped dado) or MOVES (rabbet, half-lap) a site's ENTERING part (`site.enter`):
 *  the pre-call rule (fu 905 D2, `leftAlone`) rules out exactly these kinds at a site whose entering part has a rect tenon,
 *  a mortise, a miter slot, a key kerf or a face biscuit slot (fu 970 D2), box joints or dovetails (fu 970 residue a), since `applyJoints` would skip them after the call. Every non-butt kind does today. A table over every
 *  `TrialKind`, so a new kind does not compile until it is decided here: one that only pockets the receiver would be `false`,
 *  and stay open to the trials. */
const GROWS_OR_MOVES_E = { 'mortise-tenon': true, dado: true, 'stopped-dado': true, rabbet: true, 'half-lap': true } satisfies Record<TrialKind, boolean>;
/** A band ON the `end` face of `d` (P11): tape included, whatever its thickness. */
const onEnd = (b: Band, d: Dimension, end: 'min' | 'max') => b.side.across === d && b.side.from === end;

/** `box` (board-local, the board as it stands mid-trial) moved into the part's original frame: everything measured from a
 *  min end has moved by that end's growths so far in the trial (P5). */
const original = (box: Region, shift: Record<Dimension, number>): Region => {
  const out = { ...box };
  for (const d of DIMS) out[d] = [box[d][0] - shift[d], box[d][1] - shift[d]];
  return out;
};

/**
 * The watch for one trial: the first part (a flat-document index) whose features the trial's joint would cut into, grow
 * through or trim, with the feature met. At each event holes are judged first, then curves and profiles; the first hit wins.
 *
 * HOLES (chunk 1's rule, unchanged): judged board-local on the board as `applyJoints` passes it, so a part that moved, or
 * whose holes an earlier resize in the trial already re-anchored, is judged as it then stands.
 * - A pocket conflicts when its box overlaps a bore's box (spec §3.3).
 * - A GROWTH conflicts when any bore touches the end that grows (spec §3.4): `resize` fires before the change, so
 *   `board[d]` is the old dimension.
 * - A TRIM conflicts when any bore overlaps the slab it removes (spec §3.4, trimmed ends).
 * MORTISES (apron tenons spec §6) are judged as bores, by their prism's box (`mortiseRegion`), after the holes, word
 * `mortises` — but on the part as `flatDocument` gave it, moved into the trial's frame by the running min-end shift
 * (read once per call off the original; `resizeEnd` re-anchors mortises too, fu 721), as curves and bands are. Reached from the dialog and `runJoinery` (and so the
 * estimate) since joinery stopped refusing a mortised part (fu 905 D1, D3). What it rules out there: a POCKET meeting a
 * RECEIVER's mortise, and a TRIM whose slab meets the trimmed part's. Its growing-end check is a backstop: an ENTERING part with a
 * mortise never reaches a trial, because the pre-call rule below (`leftAlone`) rules out every kind that would grow or move it
 * first; and what this watch does not see (a move, growth at a mortise-free end) is left to `applyJoints`' own skip after
 * the call (D2).
 *
 * SLOTS, KERFS AND FACE SLOTS (fu 970 D3) are judged as mortises, after them, each by its region (`slotRegions`: the box of
 * its prism or JUDGED lens, or the whole stock where its shape cannot be built), word `spline slots`, `biscuit slots` or
 * `key kerfs`: a POCKET or a trim's slab meeting a receiver's slot rules the kind out before the call. An ENTERING part with
 * any of them never reaches a trial either (fu 970 D2): the pre-call `leftAlone` rules out every kind that would grow or move
 * it, as for a mortise, so the growing-end check is a backstop there too.
 *
 * CURVES AND PROFILES (joinery features P4–P7): judged on the part as `flatDocument` gave it (`shapes`, never a view of a
 * mid-trial board: `geometryBoard` is memoised per object). A pocket's box or a trim's slab is moved into that frame by
 * the part's running min-end growth in this trial (`shift`, from 0).
 * - A pocket conflicts with the first feature whose region it meets (`featureMeetsBox`; open, P4's conservative cases).
 * - A GROWTH conflicts with a feature that touches the growing end with positive area (`featureTouchesEnd`, P6), unless
 *   it takes the run-through exception (P7): the grown dimension is the length (1), it runs out through the growing face
 *   (2), and its waste clears the tenon's section (3), `tenonSection` of the board as it stands, moved into the frame.
 * - A TRIM conflicts with a feature that meets the slab, unless it runs out through the trimmed end along `d`: it is
 *   shortened with the part (spec §3.4).
 *
 * BANDS (joinery features chunk 3, P9–P11): judged as stored (P10: the type's thickness, `bandFaults` ignored; a band whose
 * type is missing is skipped) on the part as `flatDocument` gave it, each watched box or slab moved into that frame by the
 * running min-end shift, as for curves. A band's region is its strip (`bandRegions`); tape of thickness 0 has none. Judged
 * after holes and shaped features at each event.
 * - A pocket conflicts when its box meets a band's region (open), so a tenon's cheek and shoulder waste, in new wood, never
 *   meets a long-edge band (P9).
 * - A GROWTH conflicts with a band ON the growing end (tape included). A band running along `d` is exempt only when
 *   `d === 'length'` and: the trial is a dado or stopped dado (the user's ruling: an edged shelf is housed whole), or it has
 *   no region, or its strip clears the tenon's section (`[shoulder, w − shoulder]` in width, open, moved into the frame);
 *   otherwise it conflicts. A band on the far end does not. A growth through the thickness (no recipe makes one) conflicts
 *   with any band.
 * - A TRIM conflicts with a band on the trimmed end (tape included); a band running along the trimmed dimension is
 *   shortened with the part and never does; any other band conflicts when its region meets the slab.
 *
 * Known limit (final review): `featureTouchesEnd` and `runsOutThrough` judge the ORIGINAL part's end (the running shift
 * moves boxes and slabs into that frame, not the end), so a SECOND resize at the same end within one trial would be judged
 * at the original end, not where the first left it. Unreachable today: growth happens only in single-site mortise/dado
 * trials, and trims only in rabbet units. A new recipe that resizes one end twice in a trial must carry the end's running
 * offset into these tests first.
 */
function watchFeatures(shapes: ShapeCache, bands: BandCache, mortises: MortiseCache, slots: SlotCache, kind: TrialKind): { watch: JoinWatch; hit: () => Hit | null } {
  let hit: Hit | null = null;
  const shifts = new Map<number, Record<Dimension, number>>();
  const shiftOf = (part: number) => {
    let s = shifts.get(part);
    if (!s) shifts.set(part, (s = { length: 0, width: 0, thickness: 0 }));
    return s;
  };
  /** The bore-like feature a test (in the board's frame as it now stands) meets: its holes (re-anchored by each resize, so
   *  read off `board`), then its mortises, then its slots, kerfs and face slots (fu 970 D3; the first in `slotRegions`' order
   *  names the word), both read off the ORIGINAL part and moved into this frame by the running shift. */
  const boreHit = (part: number, board: Board, test: (r: Region) => boolean): FeatureWord | null => {
    if (holeRegions(board).some(test)) return 'holes';
    const ms = mortises(part);
    const ss = slots(part);
    if (!ms && !ss) return null;
    const shift = shiftOf(part);
    const now = (r: Region): Region => {
      const out = { ...r };
      for (const d of DIMS) out[d] = [r[d][0] + shift[d], r[d][1] + shift[d]];
      return out;
    };
    if (ms && ms.some((r) => test(now(r)))) return 'mortises';
    return ss?.find((e) => test(now(e.region)))?.word ?? null;
  };
  const meets = (part: number, box: Region, skip?: (s: Shapes, f: ShapedFeature) => boolean): Hit | null => {
    const s = shapes(part);
    if (!s) return null;
    const moved = original(box, shiftOf(part));
    const f = s.features.find((g) => !skip?.(s, g) && featureMeetsBox(s.view, g, moved));
    return f ? { part, word: f.word } : null;
  };
  /** The first band (stored order) `conflicts` names, as an edge band hit. */
  const bandHit = (part: number, conflicts: (b: Bands[number]) => boolean): Hit | null => {
    const bs = bands(part);
    return bs && bs.some(conflicts) ? { part, word: 'edge band' } : null;
  };
  const bandMeets = (part: number, box: Region) => {
    const moved = original(box, shiftOf(part));
    return bandHit(part, (b) => b.region !== null && overlaps(b.region, moved));
  };
  /** P11 at a growing end. The `d !== 'length'` clause also answers a THICKNESS growth: defensive, since no recipe grows a
   *  part through its thickness today (a probe over every joinery test never reached it). */
  const bandGrows = (part: number, board: Board, d: Dimension, end: 'min' | 'max'): Hit | null => {
    const shift = shiftOf(part);
    const { shoulder } = tenonSection(board.thickness, board.width);
    const [lo, hi] = [shoulder - shift.width, board.width - shoulder - shift.width];
    return bandHit(part, ({ band, region }) => {
      if (onEnd(band, d, end)) return true;
      if (band.side.across === d) return false;   // the far end: the new wood is not on its side
      if (d !== 'length') return true;            // the exception is for a length growth only (P11; a thickness growth meets every band)
      if (kind === 'dado' || kind === 'stopped-dado' || region === null) return false;
      return Math.min(region.width[1], hi) - Math.max(region.width[0], lo) > HOLE_EPS;
    });
  };
  /** P11 at a trimmed end. The region clause only conflicts for a THICKNESS trim (every band's strip spans the thickness)
   *  or a far-end band a slab deeper than the part less the band would reach: defensive, since rabbet units trim only a
   *  length or width end today (a probe over every joinery test reached no conflict there). */
  const bandTrims = (part: number, slab: Region, d: Dimension, end: 'min' | 'max'): Hit | null => {
    const moved = original(slab, shiftOf(part));
    return bandHit(part, ({ band, region }) => {
      if (onEnd(band, d, end)) return true;
      if (runDim(band.side) === d) return false;  // shortened with the part
      return region !== null && overlaps(region, moved);
    });
  };
  const watch: JoinWatch = {
    cut(part, board, cut) {
      if (hit !== null) return;
      const box = clippedRegion(board, cut);
      const bore = boreHit(part, board, (h) => overlaps(box, h));
      if (bore !== null) { hit = { part, word: bore }; return; }
      hit = meets(part, box) ?? bandMeets(part, box);
    },
    resize(part, board, d, end, amount) {
      if (hit !== null) return;
      if (amount > 0) {
        const bore = boreHit(part, board, (r) => (end === 'min' ? r[d][0] <= HOLE_EPS : r[d][1] >= board[d] - HOLE_EPS));
        if (bore !== null) hit = { part, word: bore };
        else hit = grows(part, board, d, end) ?? bandGrows(part, board, d, end);
      } else {
        const slab: Region = { length: [0, board.length], width: [0, board.width], thickness: [0, board.thickness] };
        slab[d] = end === 'min' ? [0, -amount] : [board[d] + amount, board[d]];
        const bore = boreHit(part, board, (r) => overlaps(r, slab));
        if (bore !== null) hit = { part, word: bore };
        else hit = meets(part, slab, (s, f) => runsOutThrough(s.view, f, d, end)) ?? bandTrims(part, slab, d, end);
      }
      if (end === 'min') shiftOf(part)[d] += amount;
    },
  };
  /** P6 and P7 at a growing end. */
  const grows = (part: number, board: Board, d: Dimension, end: 'min' | 'max'): Hit | null => {
    const s = shapes(part);
    if (!s) return null;
    const shift = shiftOf(part);
    const { cheek, shoulder } = tenonSection(board.thickness, board.width);
    const lo: [number, number] = [shoulder - shift.width, cheek - shift.thickness];
    const hi: [number, number] = [board.width - shoulder - shift.width, board.thickness - cheek - shift.thickness];
    const exempt = (f: ShapedFeature) => d === 'length' && runsOutThrough(s.view, f, d, end) && !crossSectionOverlaps(s.view, f, lo, hi);
    // fu 415: a feature that only MEETS the growing end (a Bow narrows the end by its rise) leaves the new wood alone,
    // since the stored part has none there; it conflicts only when its waste on the end face enters the tenon's section
    // (open), as P7's condition 3. Judged on a slab END_FACE deep at that end, shifted into the original frame.
    const face: Region = { length: [0, board.length], width: [shoulder, board.width - shoulder], thickness: [cheek, board.thickness - cheek] };
    face[d] = end === 'min' ? [0, END_FACE] : [board[d] - END_FACE, board[d]];
    const meetsOnly = (f: ShapedFeature) => d === 'length' && f.curve !== undefined && !featureMeetsBox(s.view, f, original(face, shift));
    const f = s.features.find((g) => featureTouchesEnd(s.view, g, d, end) && !exempt(g) && !meetsOnly(g));
    return f ? { part, word: f.word } : null;
  };
  return { watch, hit: () => hit };
}

/**
 * One watched trial join: `choices` applied, every other site left butt (a missing choice is a butt). Null when the
 * trial meets no feature. Every recipe refusal is decided before it resizes or cuts anything (inv 41), so a joint the trial
 * skips reports nothing; its conflicts are dropped all the same (the ruling: a skipped trial rules nothing out).
 */
function trial(flat: FlatDocument, sites: readonly Site[], choices: JointChoice[], shapes: ShapeCache, bands: BandCache, mortises: MortiseCache, slots: SlotCache, kind: TrialKind): Hit | null {
  const { watch, hit } = watchFeatures(shapes, bands, mortises, slots, kind);
  const result = applyJoints(flat, sites as Site[], choices, watch);
  if (choices.every((c) => result.skipped.some((s) => s.site === c.site))) return null;
  return hit();
}

/** The first conflict over a kind's trials, or null. */
const firstHit = (flat: FlatDocument, sites: readonly Site[], trials: JointChoice[][], kind: TrialKind, shapes: ShapeCache, bands: BandCache, mortises: MortiseCache, slots: SlotCache): Hit | null => {
  for (const choices of trials) {
    const hit = trial(flat, sites, choices, shapes, bands, mortises, slots, kind);
    if (hit !== null) return hit;
  }
  return null;
};

/** The per-part feature caches every trial reads, each part read once off the part as `flatDocument` gave it. */
function featureCaches(flat: FlatDocument): { shapes: ShapeCache; bands: BandCache; mortises: MortiseCache; slots: SlotCache } {
  // Each part's curves and profiles, read once off the part as flatDocument gave it (P5; applyJoints clones, so it is
  // never mutated). A part with none is never read (a holes-only project takes chunk 1's path alone).
  const cache = new Map<number, Shapes | null>();
  const shapes: ShapeCache = (part) => {
    if (!cache.has(part)) { const b = flat.boards[part]!; cache.set(part, hasShaped(b) ? shapedFeatures(b) : null); }
    return cache.get(part)!;
  };
  // Each part's bands, likewise read once off the part as flatDocument gave it (P9); a part with none is never read.
  const bandCache = new Map<number, Bands | null>();
  const bands: BandCache = (part) => {
    if (!bandCache.has(part)) { const b = flat.boards[part]!; bandCache.set(part, b.bands.length > 0 ? bandRegions(b, flat.bandTypes) : null); }
    return bandCache.get(part)!;
  };
  // Each part's mortise boxes, likewise read once off the part as flatDocument gave it (apron tenons spec §6).
  const mortiseCache = new Map<number, Region[] | null>();
  const mortises: MortiseCache = (part) => {
    if (!mortiseCache.has(part)) { const b = flat.boards[part]!; mortiseCache.set(part, hasMortises(b) ? mortisesOf(b).map((m) => mortiseRegion(b, m)) : null); }
    return mortiseCache.get(part)!;
  };
  // Each part's slot, kerf and face slot regions, likewise read once off the part as flatDocument gave it (fu 970 D3).
  const slotCache = new Map<number, SlotEntry[] | null>();
  const slots: SlotCache = (part) => {
    if (!slotCache.has(part)) { const b = flat.boards[part]!; slotCache.set(part, hasSlots(b) ? slotRegions(b) : null); }
    return slotCache.get(part)!;
  };
  return { shapes, bands, mortises, slots };
}

/**
 * A recorded dado's or stopped dado's (fu 986) RUN-OUT (fu 493) judged as `featureAllowed` judges a fresh dado: joined alone in a watched trial, true when
 * it cuts into no hole, mortise, slot, kerf, curve, profile or band. `featureAllowed` judges only the plain groove (no
 * `runOut`), so a Refine that adds a feature in the run-out stretch is caught here, before the recorded choice is kept.
 */
export function runOutClear(flat: FlatDocument, sites: readonly Site[], c: JointChoice): boolean {
  const { shapes, bands, mortises, slots } = featureCaches(flat);
  return trial(flat, sites, [c], shapes, bands, mortises, slots, c.joint === 'stopped-dado' ? 'stopped-dado' : 'dado') === null;
}

/** The kinds a KEPT choice may be re-admitted for at its own size (fu 421): each judged per site. Rabbet and half-lap are
 *  judged as UNITS (`featureAllowed`), so one kept member's trial is not the real apply: never re-admitted. */
export const KEPT_SIZE_KINDS: readonly JointKind[] = ['mortise-tenon', 'dado', 'stopped-dado'];

/**
 * A KEPT joint (Refine's recorded choice) judged at its OWN size (fu 421): `featureAllowed` rules a kind, or a stopped dado's
 * end, out at the size that reaches furthest (`tenonLength[1]`, `dadoDepth[1]`, the smallest inset), but a kept joint has one
 * size, so a feature only the largest would meet must not re-choose it. Joined alone in a watched trial of `c.joint`, its
 * recorded run-out included: true only when it cuts into no hole, mortise, slot, kerf, curve, profile or band AND the trial
 * did not skip it (`trial` reads a skipped choice as clear: a left-alone part would pass and the real apply drop the joint).
 * Only for `KEPT_SIZE_KINDS`; false for any other.
 */
export function keptClear(flat: FlatDocument, sites: readonly Site[], c: JointChoice): boolean {
  if (!KEPT_SIZE_KINDS.includes(c.joint)) return false;
  const { shapes, bands, mortises, slots } = featureCaches(flat);
  const { watch, hit } = watchFeatures(shapes, bands, mortises, slots, c.joint as TrialKind);
  const result = applyJoints(flat, sites as Site[], [c], watch);
  return !result.skipped.some((x) => x.site === c.site) && hit() === null;
}

/**
 * THE one decider of which joint kinds features rule out, per site (joinery-holes spec §3.5; P1: zones by trial). Each
 * (site, kind) is joined alone in a watched trial at the size that reaches furthest, and the kind is ruled out when the
 * trial would cut, grow or trim into a hole, a mortise, a miter slot, a key kerf, a face biscuit slot (fu 970 D3), a curve, a profile (P4–P7) or an edge band (P9–P11). Pure, and decided before any call or mutation (inv 41).
 * - Pre-call (fu 905 D2): at a site whose ENTERING part has a rect tenon or a mortise, every non-butt kind, before any
 *   trial, naming that part (`mortises` when it has a mortise, else `tenons`): `applyJoints` leaves that part alone.
 * - mortise-tenon at `tenonLength[1]`, dado at `dadoDepth[1]`.
 * - half-lap once per UNIT (the entering part's half-lap sites on one axis and side, as `applyJoints` drops it into all
 *   its partners together); a conflict rules half-lap out at every member.
 * - stopped-dado once per stop end, at `dadoDepth[1]` and that end's smallest inset. An end whose trial conflicts is
 *   DROPPED from the site's `stopEnds` (the user's ruling, 2026-10-22: "Offer clear ends", reversing chunk 1's "any
 *   conflicting end rules the kind out"); the kind is ruled out, naming the first end's hit, only when no end clears. With
 *   some end clear the kind is kept and nothing is written to `ruledOut` (no summary line: the coordinator's call). The
 *   site message, `parseChoices` and `validChoice` read the narrowed `stopEnds`, so a dropped end is never offered. A KEPT
 *   joint (Refine) whose kind or end this narrowing dropped is judged again at its own size (`keptClear`, fu 421).
 * - rabbet once per UNIT (the panel's rabbet sites on one face, `applyJoints`' `rabbetUnits`), all members rabbeted
 *   together at their smallest depths (the panel's trims are largest) and again at their largest (the pockets are). A
 *   conflict rules rabbet out at every member, a trimmed part's included: a unit is resolved as one.
 *
 * `sites` comes back in order with the same ids; a narrowed site (fewer kinds or fewer stop ends) is a new object, every
 * other keeps its identity, and with nothing narrowed the same array comes back (with no hole, mortise, rect tenon, round tenon, box joint, dovetail, slot, kerf, curve, profile or band anywhere, byte for byte). `ruledOut` lists each
 * (site, kind) in site order then `allowed` order, which `allowedFor` builds in JOINTS order, naming the first part met.
 */
export function featureAllowed(flat: FlatDocument, sites: readonly Site[]): { sites: Site[]; ruledOut: RuledOut[] } {
  // A feature a trial can meet (`watchFeatures` reads holes, mortises, slots, kerfs, face slots, round tenons' zones (`hasSlots`), curves, profiles and bands; rect
  // tenons kept as before). Box joints and dovetails are no such feature: they count only for the pre-call below, so a project
  // whose only features are corner joints runs no trial (fu 978 (m): every trial there met nothing, at ~40 ms a 16-site carcase).
  const trials = flat.boards.some((b) => b.holes.length > 0 || hasMortises(b) || hasRectTenons(b) || hasShaped(b) || b.bands.length > 0 || hasSlots(b));
  if (!trials && !flat.boards.some(cornerJointed)) return { sites: sites as Site[], ruledOut: [] };
  const { shapes, bands, mortises, slots } = featureCaches(flat);
  const units = new Map<string, Hit | null>();
  const unitKey = (s: Site) => `${s.enter}|${s.axis}|${s.side}`;
  const rabbetUnit = (s: Site): Hit | null => {
    const key = unitKey(s);
    if (!units.has(key)) {
      const members = sites.filter((m) => m.allowed.includes('rabbet') && unitKey(m) === key);
      const at = (i: 0 | 1) => members.map((m): JointChoice => ({ site: m.id, joint: 'rabbet', depth: rangesOf(m, flat).rabbetDepth[i] }));
      units.set(key, firstHit(flat, sites, [at(0), at(1)], 'rabbet', shapes, bands, mortises, slots));
    }
    return units.get(key)!;
  };
  // A part's half-laps along one axis are one UNIT: the real run can drop it into all its chosen partners at once and
  // may refuse a partial set (an unchosen partner in the drop path; the unit over-rules by design), so a lone crossing's trial skips.
  const laps = new Map<string, Hit | null>();
  const lapUnit = (s: Site): Hit | null => {
    const key = unitKey(s);
    if (!laps.has(key)) {
      const members = sites.filter((m) => m.allowed.includes('half-lap') && unitKey(m) === key);
      laps.set(key, firstHit(flat, sites, [members.map((m): JointChoice => ({ site: m.id, joint: 'half-lap' }))], 'half-lap', shapes, bands, mortises, slots));
    }
    return laps.get(key)!;
  };
  const conflict = (s: Site, kind: TrialKind): Hit | null => {
    const r = rangesOf(s, flat);
    switch (kind) {
      case 'mortise-tenon': return firstHit(flat, sites, [[{ site: s.id, joint: kind, tenonLength: r.tenonLength[1] }]], kind, shapes, bands, mortises, slots);
      case 'dado': return firstHit(flat, sites, [[{ site: s.id, joint: kind, depth: r.dadoDepth[1] }]], kind, shapes, bands, mortises, slots);
      case 'stopped-dado': throw new Error('stopped-dado is judged per end (`endHits`)');
      case 'half-lap': return lapUnit(s);
      case 'rabbet': return rabbetUnit(s);
    }
  };

  /** Each stop end's trial alone (in `stopEnds` order): its first conflict, or null when that end clears. */
  const endHits = (s: Site): (Hit | null)[] => {
    const r = rangesOf(s, flat);
    return s.stopEnds.map((e) => firstHit(flat, sites, [[{ site: s.id, joint: 'stopped-dado', depth: r.dadoDepth[1], stopAt: e, inset: r.inset(e)[0] }]], 'stopped-dado', shapes, bands, mortises, slots));
  };

  // Pre-call (fu 905 D2): a kind that grows or moves the ENTERING part (`GROWS_OR_MOVES_E`: every non-butt kind today) would
  // be skipped by `applyJoints` on a part with a rect tenon or a mortise, or (fu 970 D2) a miter slot, a key kerf or a face
  // biscuit slot, or (fu 970 residue a) box joints or dovetails (`cornerJointed`), or (fu 460 D2) a round tenon, so its trial would rule nothing out. Each
  // such kind is ruled out here, before any trial, marked `leftAlone` (its line is the part's left-alone sentence, fu 972),
  // never sent or priced. A carried rider or a trimmed third part stays a post-call refusal.
  const leftAlone = (s: Site): boolean => {
    const b = flat.boards[s.enter]!;
    return cornerJointed(b) || hasMortises(b) || hasRectTenons(b) || hasMiterSlots(b) || hasMiterKeys(b) || hasBiscuitSlots(b) || hasTenons(b) || slidingHalfOf(b);
  };

  const ruledOut: RuledOut[] = [];
  const out = sites.map((s) => {
    const gone = new Set<JointKind>();
    let stopEnds = s.stopEnds;
    const alone = leftAlone(s);
    for (const kind of s.allowed) {
      if (kind === 'butt' || kind === 'loose-tenon' || kind === 'box-joint' || kind === 'dovetail' || kind === 'half-blind-dovetail') continue;
      if (alone && GROWS_OR_MOVES_E[kind]) {
        gone.add(kind);
        ruledOut.push({ site: s.id, kind, part: s.enter, leftAlone: true });
        continue;
      }
      if (!trials) continue;
      let hit: Hit | null;
      if (kind === 'stopped-dado') {
        const hits = endHits(s);
        const clear = s.stopEnds.filter((_, i) => hits[i] === null);
        // Some end clears: keep the kind at those ends only. None does: rule it out, naming the first end's hit.
        if (clear.length > 0) { if (clear.length < s.stopEnds.length) stopEnds = clear; continue; }
        hit = hits[0]!;
      } else {
        hit = conflict(s, kind);
      }
      if (hit === null) continue;
      gone.add(kind);
      ruledOut.push({ site: s.id, kind, part: hit.part, feature: hit.word });
    }
    if (gone.size === 0 && stopEnds === s.stopEnds) return s;
    return { ...s, allowed: s.allowed.filter((k) => !gone.has(k)), stopEnds };
  });
  return out.every((s, i) => s === sites[i]) ? { sites: sites as Site[], ruledOut } : { sites: out, ruledOut };
}

/** Shown when checking features against joints throws (fu 244): the dialog refuses, Refine returns its design unjoined. */
export const FEATURE_CHECK_FAILED = "Sloyd couldn't check this project's holes, curves, profiles and edging against its joints. Add joinery before drilling, shaping or edging, or remove those first.";
