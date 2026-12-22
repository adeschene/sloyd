import type { Board } from './types';
import { bodiesCollide, contactSolids, realBodied, worldSolids } from './designCheck';
import { TOUCH } from './checkTolerances';
import { leans } from './lean';

/**
 * HOUSINGS (explode every joint spec X5, fu 1142): two parts joined by plain rectangular cuts alone — a dado, groove, rabbet,
 * lap, a cut mortise and tenon, a finger corner — told from the WOOD each part has left (`worldSolids`), never from a cut's words:
 * a tenon's shoulder cuts face across the way it comes out. A beveled part's box runs through wood that is not in its way, so a pair whose
 * boxes are in one place is read again on the flat wood of each (`contactSolids`; a raised panel in its grooves, fu 1240). Read by the exploded view only; it decides no check and no support.
 * Leaning parts are never housed (their solids are pre-lean boxes, inv 57).
 */

/** A world direction out: the axis and which way along it. */
export interface WayOut { k: 0 | 1 | 2; sign: 1 | -1 }
/** Part `a` housed with part `b` (indices into the boards given, `a < b`): the ways `a` comes out; `b` comes out the other way. */
interface Housing { a: number; b: number; ways: WayOut[] }

/**
 * Of several ways out, those a reader expects (spec X5): a SHORT one, clear within `SHORT` times the shortest way's travel (a
 * panel lifts out of its rabbets in its own thickness), or one leading AWAY, the parts' centres already apart along it by `AWAY` of
 * what would clear their boxes (a lapped rail drawn off its stile). A shelf in stopped dados fails both toward the open back: a
 * foot of travel against a quarter inch, its centre level with the side's. Each carries slack (`TOUCH`, 1e-6), so a common size
 * landing exactly on a limit reads alike at every one of a part's housings, float noise or not.
 */
const SHORT = 4;
const AWAY = 0.5;

interface Box { min: number[]; max: number[] }
const AXES = [0, 1, 2] as const;
const shared = (p: Box, q: Box, k: number) => Math.min(p.max[k]!, q.max[k]!) - Math.max(p.min[k]!, q.min[k]!);
const centre = (p: Box, k: number) => (p.min[k]! + p.max[k]!) / 2;
const hull = (ps: readonly Box[]): Box => ({
  min: AXES.map((k) => Math.min(...ps.map((p) => p.min[k]!))), max: AXES.map((k) => Math.max(...ps.map((p) => p.max[k]!))),
});

/** How far apart the parts' centres stand along a way out, as a share of what would clear their boxes; negative: toward it. */
const apart = (p: Box, q: Box, w: WayOut) =>
  (w.sign * (centre(p, w.k) - centre(q, w.k)) * 2) / (p.max[w.k]! - p.min[w.k]! + q.max[w.k]! - q.min[w.k]!);

/** How far `p` travels along a way out before its box is clear of `q`'s. */
const travel = (p: Box, q: Box, w: WayOut) => (w.sign === 1 ? q.max[w.k]! - p.min[w.k]! : p.max[w.k]! - q.min[w.k]!);

/** The ways `ps` slides clear of `qs`, or null when the two are not housed. */
function waysOut(ps: readonly Box[], qs: readonly Box[], P: Box, Q: Box): WayOut[] | null {
  let touching = false;
  const blocked = new Set<string>();
  for (const p of ps) {
    for (const q of qs) {
      const s = AXES.map((k) => shared(p, q, k));
      if (s.every((v) => v > TOUCH)) return null;
      for (const k of AXES) {
        // `q` stands square in `p`'s path along `k`: that way is blocked, on the side `q` is.
        if (!AXES.every((o) => o === k || s[o]! > TOUCH)) continue;
        blocked.add(`${k}|${centre(q, k) > centre(p, k) ? 1 : -1}`);
        if (s[k]! >= -TOUCH) touching = true;
      }
    }
  }
  if (!touching) return null;
  const open = AXES.flatMap((k) => ([1, -1] as const).map((sign): WayOut => ({ k, sign }))).filter((w) => !blocked.has(`${w.k}|${w.sign}`));
  // An axis open both ways is the joint's run: not a way out while there is another.
  const oneWay = open.filter((w) => !open.some((o) => o.k === w.k && o.sign !== w.sign));
  const ways = oneWay.length > 0 ? oneWay : open;
  if (ways.length <= 1) return ways;
  const shortest = Math.min(...ways.map((w) => travel(P, Q, w)));
  return ways.filter((w) => travel(P, Q, w) <= SHORT * shortest + TOUCH || apart(P, Q, w) >= AWAY - 1e-6);
}

/**
 * Every housed pair of `boards` (world parts), `a < b` in their order, but those `claimed` says a named joint already joins. Two
 * parts are housed when their solids' bounding boxes interpenetrate past `TOUCH` on all three axes (one stands inside the
 * other's outline), no two of their solids do, and some two of their solids touch. A pair with no way out is left out.
 */
export function housings(boards: readonly Board[], claimed: (a: number, b: number) => boolean): Housing[] {
  const solids: (Box[] | null)[] = boards.map((b) => { const s = leans(b) ? [] : worldSolids(b); return s.length > 0 ? s : null; });
  const hulls = solids.map((s) => s && hull(s));
  const flats = new Map<number, Box[]>();
  const flatOf = (i: number) => { const f = flats.get(i) ?? contactSolids(boards[i]!); flats.set(i, f); return f; };
  /** The ways out read on the parts' flat wood alone: never more wood than is there, so parts whose real bodies collide are ruled out first (a fault, not a joint). */
  const flatWays = (a: number, b: number) => {
    const [ps, qs] = [flatOf(a), flatOf(b)];
    if (ps.length === 0 || qs.length === 0) return null;
    const [P, Q] = [hull(ps), hull(qs)];
    return AXES.every((k) => shared(P, Q, k) > TOUCH) && !bodiesCollide(boards[a]!, boards[b]!) ? waysOut(ps, qs, P, Q) : null;
  };
  const out: Housing[] = [];
  for (let a = 0; a < boards.length; a += 1) {
    for (let b = a + 1; b < boards.length; b += 1) {
      const [P, Q] = [hulls[a], hulls[b]];
      if (!P || !Q || !AXES.every((k) => shared(P, Q, k) > TOUCH) || claimed(a, b)) continue;
      const ways = waysOut(solids[a]!, solids[b]!, P, Q) ?? (realBodied(boards[a]!) || realBodied(boards[b]!) ? flatWays(a, b) : null);
      if (ways && ways.length > 0) out.push({ a, b, ways });
    }
  }
  return out;
}

/**
 * The world directions a part's housings add to those its other joints already give (spec X6). `its` is, per housing, the ways out
 * and the partner's direction from it (`away`, own centre − partner centre). A housing with ONE way out gives it; a housing any
 * direction so far already serves (`has`) adds nothing; the rest share ONE way open in all of them, the one leading furthest from
 * their partners, and with none each gives its own furthest.
 */
export function housedDirections(its: readonly { ways: readonly WayOut[]; away: readonly number[] }[], has: (w: WayOut) => boolean): WayOut[] {
  const out: WayOut[] = its.filter((h) => h.ways.length === 1).map((h) => h.ways[0]!);
  const same = (x: WayOut, y: WayOut) => x.k === y.k && x.sign === y.sign;
  const rest = its.filter((h) => h.ways.length > 1 && !h.ways.some((w) => has(w) || out.some((o) => same(o, w))));
  if (rest.length === 0) return out;
  const furthest = (ways: readonly WayOut[], hs: typeof rest) => {
    const gain = (w: WayOut) => hs.reduce((t, h) => t + w.sign * h.away[w.k]!, 0);
    return ways.reduce((x, y) => (gain(y) > gain(x) ? y : x));
  };
  const common = rest[0]!.ways.filter((w) => rest.every((h) => h.ways.some((x) => same(x, w))));
  return common.length > 0 ? [...out, furthest(common, rest)] : [...out, ...rest.map((h) => furthest(h.ways, [h]))];
}
