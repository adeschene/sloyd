export * from './bandModel';

/**
 * THE edge banding arithmetic (edge banding spec §3): a banded part's core size, its solid strips, its tape runs and its
 * band faults. Numbers only — no `units` (inv 52: `cutlist.ts` and `purchase.ts` format). Every result is memoised per
 * (part object, band types array object) and deep-frozen: never mutate them (`visibleRun`, a function of the part alone,
 * per part object and side). Strips, tape and glue lines count only a band's VISIBLE run (joinery features §4.4, P12–P14).
 * Higher layers import everything band-related from here.
 */
import { BAND_SIDES, bandValues, sideIndex } from './bandModel';
import { clippedRegion, type Point } from './cuts';
import { faceOutline, sideStretch, type OutlineChord } from './profilePath';
import type { BandType, Board, FlatDocument, ProfileSide, Region, SolidBand, TapeBand } from './types';
import { EPS } from './tolerance';

export type BandFaultKind = 'needs-straight' | 'no-side' | 'too-thick' | 'tape-narrow' | 'free-curve';
export interface BandFault { side: ProfileSide; kind: BandFaultKind }
const FAULT_TEXT: Record<BandFaultKind, string> = {
  'needs-straight': 'needs a straight edge', 'no-side': 'no such edge', 'too-thick': 'leaves no core', 'tape-narrow': 'narrower than the part',
  // fu 364 (free curves spec F5).
  'free-curve': "can't follow a free curve yet",
};
/** THE band fault words (spec §3.4). */
export const bandFaultText = (k: BandFaultKind) => FAULT_TEXT[k];

export interface StripEnd { mitre: number | null }
export interface Strip {
  part: string; partName: string; side: ProfileSide; type: SolidBand;
  finished: number; length: number; width: number; thickness: number;
  ends: [StripEnd, StripEnd];
}
export interface TapeRun { side: ProfileSide; type: TapeBand; length: number }

/** `holeText`'s `endWord`, inlined: importing it would pull `units` in (inv 52). */
const endWord = (d: ProfileSide['across']) => (d === 'length' ? 'end' : 'side');

/** Freezes what this module CONSTRUCTS; a band type (the project's object) is never recursed into. */
function freeze<T>(o: T, skip?: ReadonlySet<unknown>): T {
  if (typeof o === 'object' && o !== null && !Object.isFrozen(o) && !skip?.has(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) freeze(v, skip);
  }
  return o;
}

/** The side's dimension (its length along the outline when straight): a long edge runs along the length. */
const sideLength = (b: Pick<Board, 'length' | 'width'>, s: ProfileSide) => (s.across === 'width' ? b.length : b.width);
const typeOf = (types: readonly BandType[], id: string) => types.find((t) => t.id === id);

/** A chord's length along the outline: a chord of a true arc (it lies ON the arc) measures r × its own minor angle. */
const chordLength = (c: OutlineChord) => {
  if (!c.arc) return Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]);
  const [cx, cy] = c.arc.c;
  const ax = c.a[0] - cx, ay = c.a[1] - cy, bx = c.b[0] - cx, by = c.b[1] - cy;
  return c.arc.r * Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
};

/** Chord indices of a stretch, in order (it may wrap). */
const stretchIndices = (from: number, to: number, n: number) => {
  const out: number[] = [];
  for (let i = from; ; i = (i + 1) % n) { out.push(i); if (i === to) break; }
  return out;
};

/** A band's VISIBLE run along its side (joinery features §4.4, P12), in the run dimension's board-local coordinates
 *  (`length` for a long edge, `width` for an end). `shortLo`/`shortHi`: a qualifying cut shortens that end. */
export interface VisibleRun { lo: number; hi: number; shortLo: boolean; shortHi: boolean }
/** A side's visible run and the clipped regions of its QUALIFYING cuts (tape clips its line chords against them, P13). */
interface RunCuts { run: VisibleRun; rects: readonly Region[] }
/** Per part object, keyed by side index and band thickness; the map is filled lazily (never frozen), each entry is. */
const runMemo = new WeakMap<Board, Map<string, RunCuts>>();

/**
 * THE visible-run decision (P12): a stored rectangular cut QUALIFIES for side `s` (across `a`, run `r`) when its clipped
 * region covers the whole thickness, reaches THROUGH the band (from the side at least the band's thickness `t` into the part
 * along `a`; any depth for a band with no thickness, t = 0), reaches an end of the run, and has positive extent along `r` and `a` — a tenon's
 * shoulder or a stopped dado's notch (each ONE full-thickness cut), or a hand notch at a banded end. A cheek, a rabbet
 * along the edge, a mid-run notch or a cut shallower than the band never qualifies. A function of the part's cuts,
 * dimensions and `t` alone (never the band types), with no knowledge of joints.
 */
function runCuts(part: Board, side: ProfileSide, t: number): RunCuts {
  const key = `${sideIndex(side)}|${t}`;
  let m = runMemo.get(part);
  if (!m) { m = new Map(); runMemo.set(part, m); }
  const hit = m.get(key);
  if (hit) return hit;
  const a = side.across;
  const r: 'length' | 'width' = a === 'width' ? 'length' : 'width';
  let lo = 0;
  let hi = part[r];
  let shortLo = false;
  let shortHi = false;
  const rects: Region[] = [];
  for (const c of part.cuts) {
    const R = clippedRegion(part, c);
    const whole = R.thickness[0] <= EPS && R.thickness[1] >= part.thickness - EPS;
    // It touches the side and reaches through the band: a cut shallower than the band leaves edging (and the core's
    // reduction) beyond it, so it shortens nothing.
    const through = side.from === 'min'
      ? R[a][0] <= EPS && R[a][1] >= t - EPS
      : R[a][1] >= part[a] - EPS && R[a][0] <= part[a] - t + EPS;
    const atLo = R[r][0] <= EPS;
    const atHi = R[r][1] >= part[r] - EPS;
    const extent = R[r][1] - R[r][0] > EPS && R[a][1] - R[a][0] > EPS;
    if (!whole || !through || !(atLo || atHi) || !extent) continue;
    rects.push(R);
    if (atLo) { shortLo = true; lo = Math.max(lo, R[r][1]); }
    if (atHi) { shortHi = true; hi = Math.min(hi, R[r][0]); }
  }
  const out = freeze({ run: { lo, hi, shortLo, shortHi }, rects });
  m.set(key, out);
  return out;
}

/** A band's visible run on `side` (P12), `t` the band TYPE's thickness (tape too: 0 for most): `[lo, hi]` along the run dimension;
 *  `hi − lo ≤ EPS` means nothing is visible. Memoised per part object, side and t, deep-frozen. */
export function visibleRun(part: Board, side: ProfileSide, t: number): VisibleRun {
  return runCuts(part, side, t).run;
}

/** A shortened end's start (P12 amended): where the band gives way at that end it still starts no nearer the corner than
 *  the neighbour's thickness `tn`, so a corner cut shorter along the run than the neighbour leaves no overlap and no gap. */
const startAt = (lo: number, givesWay: boolean, tn: number) => (givesWay ? Math.max(lo, tn) : lo);
const endAt = (hi: number, givesWay: boolean, far: number) => (givesWay ? Math.min(hi, far) : hi);

/** No part of a run is visible: no strip, no tape run, no glue line (P12). */
const nothingVisible = (run: VisibleRun) => run.hi - run.lo <= EPS;

/** A LINE chord's length outside every rectangle (P13): each rectangle is closed, in the outline's (length, width) plan,
 *  clipped Liang–Barsky style. EPS is a TOLERANCE, not growth: a chord within EPS of parallel to a bound is inside when
 *  within EPS of the rectangle (the step a bow leaves on a shoulder's bound); a crossing's parameter comes from the TRUE
 *  bound, and the crossing point takes that bound's coordinate exactly, so an axis-aligned chord's remainder is exact. */
function lengthOutside(c: OutlineChord, rects: readonly Region[]): number {
  type Hit = { t: number; p: readonly [number, number] };
  const [ax, ay] = c.a;
  const dx = c.b[0] - ax, dy = c.b[1] - ay;
  const covered: [Hit, Hit][] = [];
  for (const R of rects) {
    let enter: Hit = { t: 0, p: c.a };
    let exit: Hit = { t: 1, p: c.b };
    let miss = false;
    for (const [d, o, [lo, hi], axis] of [[dx, ax, R.length, 0], [dy, ay, R.width, 1]] as const) {
      if (Math.abs(d) <= EPS) {
        if (o < lo - EPS || o > hi + EPS) { miss = true; break; }
        continue;
      }
      const [bIn, bOut] = d > 0 ? [lo, hi] : [hi, lo];
      const tIn = (bIn - o) / d, tOut = (bOut - o) / d;
      const at = (t: number, b: number): Hit['p'] => (axis === 0 ? [b, ay + t * dy] : [ax + t * dx, b]);
      if (tIn > enter.t) enter = { t: tIn, p: at(tIn, bIn) };
      if (tOut < exit.t) exit = { t: tOut, p: at(tOut, bOut) };
    }
    if (!miss && exit.t > enter.t) covered.push([enter, exit]);
  }
  covered.sort((p, q) => p[0].t - q[0].t);
  const dist = (p: Hit['p'], q: Hit['p']) => Math.hypot(q[0] - p[0], q[1] - p[1]);
  let at: Hit = { t: 0, p: c.a };
  let out = 0;
  for (const [enter, exit] of covered) {
    if (enter.t > at.t) out += dist(at.p, enter.p);
    if (exit.t > at.t) at = exit;
  }
  if (at.t < 1) out += dist(at.p, c.b);
  return out;
}

/** The judged bands of a part, by canonical side index (0–3). `t`: an UNFAULTED band's thickness (0 otherwise);
 *  `type`: an unfaulted band's type (null otherwise); `chords`: a side's stretch chords (null without one). */
interface Judged {
  faults: readonly BandFault[];
  t: readonly number[];
  type: readonly (BandType | null)[];
  chords: readonly (readonly number[] | null)[];
  /** An unfaulted band's visible run (null otherwise). It changes no fault, thickness or core (P12 names strips, tape
   *  and glue lines only). */
  runs: readonly (VisibleRun | null)[];
  outline: ReturnType<typeof faceOutline>;
}

/** A per-(part, band types) memo: its own WeakMap pair, never a property on a frozen record. */
function memoised<R>(compute: (part: Board, types: readonly BandType[]) => R) {
  const memo = new WeakMap<Board, WeakMap<readonly BandType[], R>>();
  return (part: Board, types: readonly BandType[]): R => {
    let m = memo.get(part);
    if (!m) { m = new WeakMap(); memo.set(part, m); }
    if (m.has(types)) return m.get(types)!;
    const out = compute(part, types);
    m.set(types, out);
    return out;
  };
}

/** THE judgement of a part's bands against the project's band types (spec §3.4). */
const judge = memoised((part: Board, types: readonly BandType[]): Judged => {
  const faults: BandFault[] = [];
  const t = [0, 0, 0, 0];
  const type: (BandType | null)[] = [null, null, null, null];
  const chords: (number[] | null)[] = [null, null, null, null];
  const outline = part.bands.length === 0 ? null : faceOutline(part);
  for (const band of part.bands) {
    const bt = typeOf(types, band.type);
    if (!bt) continue;   // the loader drops a band naming no type; an in-memory one contributes nothing
    const i = sideIndex(band.side);
    const side = BAND_SIDES[i]!;
    const st = outline ? sideStretch(part, outline, side) : null;
    if (!outline || !st) { faults.push({ side, kind: 'no-side' }); continue; }
    const idx = stretchIndices(st.from, st.to, outline.chords.length);
    chords[i] = idx;
    const only = outline.chords[idx[0]!]!;
    // fu 364 (free curves spec F5): no band follows a free curve in v1 (tape over its chords would show facets).
    if (idx.some((k) => outline.chords[k]!.spline)) { faults.push({ side, kind: 'free-curve' }); continue; }
    const straight = idx.length === 1 && !only.arc && only.curve === undefined
      && Math.abs(chordLength(only) - sideLength(part, side)) <= EPS;
    if (bt.thickness > 0 && !straight) { faults.push({ side, kind: 'needs-straight' }); continue; }
    if (bt.kind === 'tape' && bt.tapeWidth < part.thickness - EPS) { faults.push({ side, kind: 'tape-narrow' }); continue; }
    t[i] = bt.thickness;
    type[i] = bt;
  }
  // too-thick: an opposite pair whose unfaulted thicknesses leave no core; each band of the pair WITH thickness carries it
  // (a zero-thickness band opposite is spared and keeps its tape run).
  for (const [a, b, dim] of [[0, 1, 'width'], [2, 3, 'length']] as const) {
    const sum = t[a]! + t[b]!;   // judged before either is cleared
    if (sum > 0 && sum >= part[dim] - EPS) {
      for (const k of [a, b]) if (type[k] && t[k]! > 0) { faults.push({ side: BAND_SIDES[k]!, kind: 'too-thick' }); t[k] = 0; type[k] = null; }
    }
  }
  faults.sort((p, q) => sideIndex(p.side) - sideIndex(q.side));
  const runs = type.map((bt, k) => (bt ? visibleRun(part, BAND_SIDES[k]!, t[k]!) : null));
  return freeze({ faults, t, type, chords, runs, outline }, new Set(type));
});

/** Each side's band thickness, in `BAND_SIDES` order (width min, width max, length min, length max), as `coreSize` takes it
 *  off; zeros for a band-free part. For the glue seams' core (fu 562). */
export function bandSideThicknesses(part: Board, types: readonly BandType[]): readonly number[] {
  return NO_BANDS(part) ? [0, 0, 0, 0] : judge(part, types).t;
}

export const bandFaults = (part: Board, types: readonly BandType[]): readonly BandFault[] => judge(part, types).faults;

const NO_BANDS = (part: Board) => part.bands.length === 0;

/** Adjacent side pairs, as `BAND_SIDES` indices: each long edge with each end. */
const CORNERS: readonly (readonly [number, number])[] = [[0, 2], [0, 3], [1, 2], [1, 3]];

/** THE corner rule's reach (spec §3.2, Amended (planning) P5): two ADJACENT unfaulted bands with thickness meet and one is
 *  solid. The cut list prints its corner words, and Properties shows its Corners select, only where this holds. */
export function bandsMeetAtCorner(part: Board, types: readonly BandType[]): boolean {
  if (NO_BANDS(part)) return false;
  const j = judge(part, types);
  return CORNERS.some(([a, c]) => {
    const p = j.type[a], q = j.type[c];
    return !!p && !!q && j.t[a]! > 0 && j.t[c]! > 0 && (p.kind === 'solid' || q.kind === 'solid');
  });
}

/** The part's CORE size (spec §3.1): each unfaulted banded side's thickness off its dimension, whatever the corner rule. */
export function coreSize(part: Board, types: readonly BandType[]): { length: number; width: number; thickness: number } {
  if (NO_BANDS(part)) return { length: part.length, width: part.width, thickness: part.thickness };
  const { t } = judge(part, types);
  return { length: part.length - t[2]! - t[3]!, width: part.width - t[0]! - t[1]!, thickness: part.thickness };
}

const EMPTY: readonly never[] = Object.freeze([]);

/** How a band meets the band beside it at one corner: a mitre, running through, or giving way (square ends). */
type EndMode = 'mitre' | 'through' | 'gives';

/**
 * Each band's mode at its two corners, by canonical side index then end (end k of a long edge meets end band 2 + k; end k of
 * an end band meets long edge k). Under Long or Ends, the rule everywhere. Under Mitred, a corner is mitred only where a
 * mitre can be cut (fu 419): a corner where either band's visible run is shortened (a cut took the corner), or where a
 * strip's mitred inner edge would be ≤ EPS (a notch left less than its mitre), is joined as under Long at that corner — the
 * long edge runs through, the end band gives way, both square. Breaking a corner only lengthens a long strip's inner edge
 * and leaves an end band's unchanged (it loses the neighbour's thickness and that mitre together), so the loop settles.
 */
const endModesOf = memoised((part: Board, types: readonly BandType[]): readonly (readonly [EndMode, EndMode])[] => {
  const j = judge(part, types);
  const rule = part.cornerRule;
  const base = (i: number): EndMode => (rule === 'mitre' ? 'mitre' : (rule === 'long') === (i < 2) ? 'through' : 'gives');
  const modes = [0, 1, 2, 3].map((i): [EndMode, EndMode] => [base(i), base(i)]);
  if (rule !== 'mitre') return freeze(modes);
  const meets = (a: number, e: number) => !!j.type[a] && !!j.type[e] && j.t[a]! > 0 && j.t[e]! > 0;
  const short = (i: number, k: number) => (k === 0 ? j.runs[i]!.shortLo : j.runs[i]!.shortHi);
  const brk = (a: number, e: number) => { modes[a]![e - 2] = 'through'; modes[e]![a] = 'gives'; };
  for (const [a, e] of CORNERS) if (meets(a, e) && (short(a, e - 2) || short(e, a))) brk(a, e);
  for (let changed = true; changed;) {
    changed = false;
    for (let i = 0; i < 4; i += 1) {
      if (!j.type[i] || j.t[i]! <= 0) continue;
      const nb = i < 2 ? [2, 3] : [0, 1];
      const mitred = [0, 1].filter((k) => modes[i]![k] === 'mitre' && meets(i < 2 ? i : nb[k]!, i < 2 ? nb[k]! : i));
      if (mitred.length === 0) continue;
      const { start, stop } = runEnds(part, j, i, modes[i]!, false);
      if (stop - start - mitred.reduce((sum, k) => sum + j.t[nb[k]!]!, 0) > EPS) continue;
      for (const k of mitred) (i < 2 ? brk(i, nb[k]!) : brk(nb[k]!, i));
      changed = true;
    }
  }
  return freeze(modes);
});

/**
 * Where band `i`'s strip (`glue` false) or glue line (`glue` true) starts and stops along its run, by end mode: a mitred
 * strip runs to the corner and its glue line stops at the core corner; a band that gives way stops at the neighbour's inner
 * face; one that runs through goes to the corner. A shortened end starts at its visible end, no nearer the corner than a
 * neighbour it gives way to (P12 amended).
 */
function runEnds(part: Board, j: Judged, i: number, modes: readonly [EndMode, EndMode], glue: boolean): { start: number; stop: number } {
  const run = j.runs[i]!;
  const nb = i < 2 ? [2, 3] : [0, 1];
  const len = sideLength(part, BAND_SIDES[i]!);
  const yields = (k: number) => modes[k] === 'gives' || (glue && modes[k] === 'mitre');
  const t0 = j.t[nb[0]!]!, t1 = j.t[nb[1]!]!;
  return {
    start: run.shortLo ? startAt(run.lo, yields(0), t0) : yields(0) ? t0 : 0,
    stop: run.shortHi ? endAt(run.hi, yields(1), len - t1) : len - (yields(1) ? t1 : 0),
  };
}

const stripsOf = memoised((part: Board, types: readonly BandType[]): readonly Strip[] => {
  const j = judge(part, types);
  const modes4 = endModesOf(part, types);
  const out: Strip[] = [];
  for (let i = 0; i < 4; i += 1) {
    const bt = j.type[i];
    if (!bt || bt.kind !== 'solid') continue;
    const side = BAND_SIDES[i]!;
    const run = j.runs[i]!;
    if (nothingVisible(run)) continue;
    const nb = i < 2 ? [2, 3] : [0, 1];
    const own = bt.thickness;
    // P12 (amended), fu 419: each end by its corner's mode (`endModesOf`), a shortened end from its visible end. With
    // neither end shortened and one mode at both, the number is today's expression, bit for bit.
    const modes = modes4[i]!;
    const t0 = j.t[nb[0]!]!, t1 = j.t[nb[1]!]!;
    const len = sideLength(part, side);
    const { start, stop } = runEnds(part, j, i, modes, false);
    // F1: nothing visible is judged AFTER give-way — a shortened end's visible wood can lie wholly inside the far
    // neighbour's give-way (no strip, never a negative one). Unshortened, `too-thick` already leaves a core > EPS.
    if (stop - start <= EPS) continue;
    const plain = !run.shortLo && !run.shortHi && modes[0] === modes[1];
    const finished = plain ? len - (modes[0] === 'gives' ? t0 + t1 : 0) : stop - start;
    const end = (k: number): StripEnd => {
      const n = j.t[nb[k]!]!;
      return { mitre: modes[k] === 'mitre' && n > 0 ? Math.atan(n / own) : null };
    };
    out.push({
      part: part.id, partName: part.name, side, type: bt, finished, length: finished + bt.lengthAllowance,
      width: own, thickness: part.thickness + bt.widthAllowance, ends: [end(0), end(1)],
    });
  }
  return freeze(out, new Set(out.map((s) => s.type)));
});

/** The solid strips a part's bands are cut as (spec §3.2), in canonical side order. */
export function strips(part: Board, types: readonly BandType[]): readonly Strip[] {
  return NO_BANDS(part) ? EMPTY : stripsOf(part, types);
}

const tapeRunsOf = memoised((part: Board, types: readonly BandType[]): readonly TapeRun[] => {
  const j = judge(part, types);
  const ch = j.outline?.chords ?? [];
  const isTape = (k: number) => j.type[k]?.kind === 'tape';
  const out: TapeRun[] = [];
  for (let i = 0; i < 4; i += 1) {
    const bt = j.type[i];
    if (!bt || bt.kind !== 'tape') continue;
    const { run, rects } = runCuts(part, BAND_SIDES[i]!, bt.thickness);   // a thick tape: only a cut through it qualifies
    if (nothingVisible(run)) continue;
    const adjacent = i < 2 ? [2, 3] : [0, 1];
    let length = 0;
    for (const c of j.chords[i]!) {
      // A chord in an adjacent TAPED side's stretch too (a shared corner arc) is bought once: half each.
      const shared = adjacent.some((k) => isTape(k) && j.chords[k]!.includes(c));
      // P13: a LINE chord loses what lies inside a qualifying cut; an ARC chord counts whole (an over-buy, never under).
      const chord = ch[c]!;
      const visible = chord.arc || rects.length === 0 ? chordLength(chord) : lengthOutside(chord, rects);
      length += visible * (shared ? 0.5 : 1);
    }
    out.push({ side: BAND_SIDES[i]!, type: bt, length: length + bt.lengthAllowance });
  }
  return freeze(out, new Set(out.map((r) => r.type)));
});

/** The tape a part's bands use (spec §3.3), along each side's TRUE outline, allowance included; canonical side order. */
export function tapeRuns(part: Board, types: readonly BandType[]): readonly TapeRun[] {
  return NO_BANDS(part) ? EMPTY : tapeRunsOf(part, types);
}

export const stripId = (s: Pick<Strip, 'part' | 'side'>) => `${s.part}#band:${s.side.across}-${s.side.from}`;

/** A strip as a plain solid part (spec §4.2, §4.4): ripped off a board's edge — its stock thickness is the strip's width
 *  across the panel's edge, its width the band's thickness — grain along its length. Never stored. */
export function stripBoard(s: Strip): Board {
  return {
    id: stripId(s), name: `${s.partName} edging (${s.side.across} ${s.side.from} ${endWord(s.side.across)})`,
    length: s.length, width: s.width, thickness: s.thickness, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length',
    material: s.type.material, cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [],
  };
}

/** A part's bands for grouping keys: sides and type ids, exact; '' with no bands. The corner rule is appended ONLY where
 *  `bandsMeetAtCorner` holds — the one case its words and strips depend on it (the core never does) — so two parts reading
 *  the same are one row whatever rule a part not reaching a corner carries (final review 1). */
export const bandSignature = (part: Board, types: readonly BandType[]) => {
  if (part.bands.length === 0) return '';
  const bands = part.bands.map(bandValues).join(';');
  return bandsMeetAtCorner(part, types) ? `${bands}/${part.cornerRule}` : bands;
};

/** What is cut from stock (spec §4.3, §4.4): every part at its CORE size (the same object when it has no bands or no
 *  unfaulted thickness), then every solid strip as a part. THE input for nesting and by-the-piece packing. */
export function cutStock(doc: Pick<FlatDocument, 'boards' | 'bandTypes'>): Board[] {
  const parts = doc.boards.map((b) => {
    if (b.bands.length === 0) return b;
    const c = coreSize(b, doc.bandTypes);
    return c.length === b.length && c.width === b.width ? b : { ...b, length: c.length, width: c.width, bands: [] };
  });
  return [...parts, ...doc.boards.flatMap((b) => strips(b, doc.bandTypes).map(stripBoard))];
}

/** One solid band's glue line: a segment on the part's finished outline, board-local, at one thickness coordinate. */
export interface GlueLine { side: ProfileSide; type: string; a: Point; b: Point }

const glueLinesOf = memoised((part: Board, types: readonly BandType[]): readonly GlueLine[] => {
  const j = judge(part, types);
  const modes4 = endModesOf(part, types);
  const out: GlueLine[] = [];
  for (let i = 0; i < 4; i += 1) {
    const bt = j.type[i];
    if (!bt || bt.kind !== 'solid') continue;   // Q4: only a solid band draws a glue line; a faulted one is null here
    const side = BAND_SIDES[i]!;
    const run = j.runs[i]!;
    if (nothingVisible(run)) continue;                             // P12, P14: nothing visible, no line
    const long = i < 2;
    const nb = long ? [2, 3] : [0, 1];
    const r: 'length' | 'width' = long ? 'length' : 'width';
    const across = side.across;
    const o = side.from === 'min' ? j.t[i]! : part[across] - j.t[i]!;
    // P14 (inv 16), fu 419: by each corner's mode — a line stops at the core corner where its strip is mitred or gives way,
    // runs to the corner where it runs through, and a shortened end's line stops at the visible end.
    const modes = modes4[i]!;
    const { start: lo, stop: hi } = runEnds(part, j, i, modes, true);
    const point = (rc: number, ac: number, th: number): Point => ({ [r]: rc, [across]: ac, thickness: th } as Point);
    const push = (rc0: number, ac0: number, rc1: number, ac1: number) => {
      for (const th of [0, part.thickness]) out.push({ side, type: bt.id, a: point(rc0, ac0, th), b: point(rc1, ac1, th) });
    };
    // F1: the run line and each mitre line are decided apart, AFTER give-way: a run with nothing left between its ends
    // draws no run line (never a backward one). A mitre line exists only at a corner still mitred (fu 419): never at a
    // shortened corner, never where the notch left less than the mitre, so its core corner is always on standing wood.
    if (hi - lo > EPS) push(lo, o, hi, o);
    for (const k of [0, 1] as const) {
      const n = nb[k]!;
      if (modes[k] !== 'mitre') continue;                          // a butt corner (the rule, or fu 419's) draws no mitre
      if (j.t[n]! <= 0) continue;                                  // a zero-thickness neighbour makes no mitre
      if (!long && j.type[n]!.kind === 'solid') continue;          // the long strip beside it draws this mitre line, once
      push(k ? hi : lo, o, k ? part[r] : 0, side.from === 'min' ? 0 : part[across]);
    }
  }
  return freeze(out);
});

/** The solid bands' glue lines on a part's finished outline (chunk 2, Q4/Q5): a strip that runs through draws its line over the
 *  full side, one that gives way (or any strip under Mitred) from core corner to core corner; a mitre between two bands with
 *  thickness adds its line, core corner to finished corner, once. A shortened end (P12) stops the line at the visible end and
 *  draws no mitre; a run with nothing visible draws nothing (P14), judged after give-way, and a mitre whose core corner was
 *  cut away draws nothing (final review F1). Per side in canonical order: the run at thickness 0, then at
 *  the part's thickness, then each mitre (end 0, end 1) the same way. */
export function glueLines(part: Board, types: readonly BandType[]): readonly GlueLine[] {
  return NO_BANDS(part) ? EMPTY : glueLinesOf(part, types);
}
