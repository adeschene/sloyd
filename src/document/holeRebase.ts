import type { Board, CutFrom, Dimension, HoleRow, Mortise } from './types';
import { hasStep, isThrough } from './mortises';
import { acrossOf, isTilted } from './holeTilt';
import { headProblem } from './holes';

/**
 * Hole rows re-anchored when a part's end moves (joinery-holes spec §4.1; angled holes spec §7). Here, in `document`,
 * because Level the ends (the store) needs it and the store must not import `generate` (layer order); joinery imports it
 * from here.
 */

/**
 * Joinery-holes spec §4.1: `b` grew (or, negative, was trimmed) by `amount` at `end` of dimension `d`, so a hole row's
 * number MEASURED FROM that end — the station when `along` is `d`, the inset when its across dimension is `d` — shifts
 * by `amount`, and every hole stays exactly where it was in the wood. One addition per number; a row measured from the
 * other end is the same object. A `face === d` row is never shifted: it is ruled out before it reaches here (§3.4), and
 * its far-end form is correct untouched. `readJoints` (`unjoin.ts`) calls it with the opposite amount, its exact inverse.
 */
export function rebaseHoles(b: Board, d: Dimension, end: CutFrom, amount: number): void {
  b.holes = b.holes.map((r) => {
    const s = r.along === d && r.alongFrom === end ? amount : 0;
    const q = acrossOf(r) === d && r.acrossFrom === end ? amount : 0;
    if (s === 0 && q === 0) return r;
    return { ...r, station: r.station + s, inset: r.inset + q };
  });
}

/**
 * The END-FACE rule (angled holes spec §7, Level the ends): the rows after the foot grows by `eF` (the length MIN end)
 * and the top by `eT` (the MAX end), every hole kept where it was in the wood.
 *
 * - A station or inset measured along the length from an end shifts by that end's amount (`rebaseHoles`' rule).
 * - A row ENTERING an end (`face === 'length'`): its mouth moves out with the end face, back along the bit by `e`
 *   axially. A square row's station and inset stay; a blind one deepens by `e`. A TILTED row's mouth also moves sideways
 *   by `−e` times its lateral slopes — stored relative to its flags, so `station − e·tiltAlong` and `inset − e·tiltAcross`
 *   whichever flags it has — and a blind one deepens by `e·|bit|` (depth is measured along the bit). A through row keeps
 *   `'through'`; a tilted through row still shifts its mouth, or its line would move in the wood.
 *
 * Exact: one addition per number (a product then a sum for the tilted terms). A row nothing moves is the same object.
 * Faults the new ends cause are KEPT (inv 50's resize rule); `board` is the part before the change (unused by the rule
 * itself, which needs only the row's flags, and kept so a caller passes the part the rows belong to).
 */
export function levelEndHoles(rows: HoleRow[], eF: number, eT: number, _board: Board): HoleRow[] {
  const at = (f: CutFrom) => (f === 'min' ? eF : eT);
  return rows.map((r) => {
    if (r.face === 'length') {
      const e = at(r.from);
      if (e === 0) return r;
      const tilted = isTilted(r);
      if (!tilted && r.depth === 'through') return r;
      const a = r.tiltAlong ?? 0;
      const c = r.tiltAcross ?? 0;
      const depth = r.depth === 'through' ? r.depth : r.depth + (tilted ? e * Math.hypot(1, a, c) : e);
      return tilted
        ? { ...r, depth, station: a ? r.station - e * a : r.station, inset: c ? r.inset - e * c : r.inset }
        : { ...r, depth };
    }
    const s = r.along === 'length' ? at(r.alongFrom) : 0;
    const q = acrossOf(r) === 'length' ? at(r.acrossFrom) : 0;
    if (s === 0 && q === 0) return r;
    return { ...r, station: r.station + s, inset: r.inset + q };
  });
}

/** Whether the loader would keep a row's re-anchored numbers (`validateHoleRows`: station and inset ≥ 0, a blind depth
 *  > 0, and a legal head: a deepened-then-shortened blind row must still clear its head). A row failing it was cut away by the new end; storing it would drop it silently on the next load. */
export function storableRow(r: HoleRow): boolean {
  return r.station >= 0 && r.inset >= 0 && (r.depth === 'through' || r.depth > 0)
    && headProblem(r) === null;
}

/**
 * Mortises re-anchored when a part's end moves (apron tenons spec §6: a mortised leg keeps its mortises as it keeps hole
 * rows). A mortise is placed as a hole row is — its axis crosses its face at `station` along `along` and `inset` across, its
 * direction `bitVector` of the same flags and slopes (`holeTilt.ts`) — so the rows' rules carry over number for number:
 * `rebaseMortises` is `rebaseHoles`' rule, `levelEndMortises` is `levelEndHoles`' (a mortise entering a moving end face
 * deepens along its axis and, tilted, shifts its crossing by `−e` times its slopes; `depth` is measured along the axis, as a
 * hole's). The section (`long`, `short`, `twist`) is never touched: it is read off the axis and `along`, which do not change.
 * A mortise nothing moves is the same object; the list is the same array when nothing moves.
 */
export function rebaseMortises(ms: readonly Mortise[], d: Dimension, end: CutFrom, amount: number): Mortise[] {
  const out = ms.map((m) => {
    const s = m.along === d && m.alongFrom === end ? amount : 0;
    const q = acrossOf(m) === d && m.acrossFrom === end ? amount : 0;
    if (s === 0 && q === 0) return m;
    return { ...m, station: m.station + s, inset: m.inset + q };
  });
  return out.every((m, i) => m === ms[i]) ? (ms as Mortise[]) : out;
}

/** Level the ends' END-FACE rule for mortises (`levelEndHoles`' rule, above): the foot grows by `eF` (length MIN end), the
 *  top by `eT` (MAX end), every mortise kept where it was in the wood. */
export function levelEndMortises(ms: readonly Mortise[], eF: number, eT: number): Mortise[] {
  const at = (f: CutFrom) => (f === 'min' ? eF : eT);
  const out = ms.map((m) => {
    if (m.face === 'length') {
      const e = at(m.from);
      if (e === 0) return m;
      const a = m.tiltAlong ?? 0;
      const c = m.tiltAcross ?? 0;
      const along = isTilted(m) ? e * Math.hypot(1, a, c) : e;
      const depth = isThrough(m) ? {} : { depth: (m.depth as number) + along };
      // A step is measured from the same entry face (haunched tenons spec §8): its floor stays where it was in the wood too.
      const step = hasStep(m) ? { haunchDepth: (m.haunchDepth as number) + along } : {};
      return { ...m, ...depth, ...step, station: a ? m.station - e * a : m.station, inset: c ? m.inset - e * c : m.inset };
    }
    const s = m.along === 'length' ? at(m.alongFrom) : 0;
    const q = acrossOf(m) === 'length' ? at(m.acrossFrom) : 0;
    if (s === 0 && q === 0) return m;
    return { ...m, station: m.station + s, inset: m.inset + q };
  });
  return out.every((m, i) => m === ms[i]) ? (ms as Mortise[]) : out;
}

/** Whether the loader would keep a mortise's re-anchored numbers (`validateMortises`: station and inset ≥ 0, depth > 0). */
export function storableMortise(m: Mortise): boolean {
  return m.station >= 0 && m.inset >= 0 && (isThrough(m) || (m.depth ?? 0) > 0) && (!hasStep(m) || (m.haunchDepth ?? 0) > 0);
}
