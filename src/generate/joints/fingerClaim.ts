import { fingerSets } from '../../document/boxJoints';
import { dovetailsOf } from '../../document/dovetailModel';
import { flatDocument } from '../../document/document';
import type { Board, Cut, FlatDocument, SloydDocument } from '../../document/document';
import { claimedCutIds, cornerJointed } from '../../document/leanKeep';
import { EPS } from '../../document/tolerance';
import { sameCut, sameCutSet } from './unjoin';

/**
 * Box joints and the joint read-back (box-joints spec §7). A finger set is no joint `readJoints` explains, so Refine's
 * gate and Repair both CLAIM every recognised set before reading joints back, and put the claimed cuts (the same
 * objects) back afterwards; the reader judges only the cuts that are left. Pure.
 */

/** Every recognised finger set's cuts, and every sliding dovetail's socket (sliding dovetails spec S7), taken off its part, per flat index. A part with neither keeps its object; one with
 *  a set gets a copy with a new `cuts` array (flat twins of a definition share one). With no set anywhere, the input
 *  flat comes back as it is. */
export function claimFingerSets(flat: FlatDocument): { flat: FlatDocument; claimed: Map<number, Cut[]> } {
  const claimed = new Map<number, Cut[]>();
  const boards = flat.boards.map((b, i) => {
    const ids = claimedCutIds(b);
    if (ids.size === 0) return b;
    claimed.set(i, b.cuts.filter((c) => ids.has(c.id)));
    return { ...b, cuts: b.cuts.filter((c) => !ids.has(c.id)) };
  });
  return { flat: claimed.size === 0 ? flat : { ...flat, boards }, claimed };
}

/** Claim, then decide (box-joints spec §7): the ONE step both Refine's gate (`plainForRefine`) and Repair
 *  (`repairDocument`) take first. `joined` is decided on the CLAIMED flat, so a project cut only by box joints is not
 *  joined and reaches none of the leaning, tenon or compound refusals. */
export function claimThenDecide(flat: FlatDocument): { unclaimed: FlatDocument; claimed: Map<number, Cut[]>; joined: boolean } {
  const { flat: unclaimed, claimed } = claimFingerSets(flat);
  return { unclaimed, claimed, joined: unclaimed.boards.some((b) => b.cuts.length > 0) };
}

/** `boards` (index-aligned with the claimed flat) with each part's claimed cuts appended again. */
export const restoreFingerSets = (boards: readonly Board[], claimed: ReadonlyMap<number, Cut[]>): Board[] =>
  boards.map((b, i) => (claimed.has(i) ? { ...b, cuts: [...b.cuts, ...claimed.get(i)!] } : b));

/** JSON with every object's keys SORTED (fu 493 browser check): the same stored values written by a planner and by the loader
 *  can differ in field ORDER (a dovetail's `role`), and plain `JSON.stringify` then called an untouched kept part changed.
 *  List order still counts (arrays are kept in order); `undefined` fields are dropped as `JSON.stringify` drops them. */
const stableJson = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, (x as Record<string, unknown>)[k]])) : x));

const setsKey = (b: Board) => stableJson(fingerSets(b));
/** A part's stored dovetails, exactly (dovetails spec §7): `[]` for none. Field order ignored (`stableJson`). */
const dovetailsKey = (b: Board) => stableJson(dovetailsOf(b));

/** The name of the first claimed part whose recognised finger sets are not what they were (`before`, index-aligned), or null:
 *  the read-back resized a part along its fingers, and putting the claimed cuts back cannot keep them. A socket's place is
 *  measured from its part's ends, so a socketed part must keep its size exactly. */
export function firstBrokenSet(before: readonly Board[], after: readonly Board[], claimed: ReadonlyMap<number, Cut[]>): string | null {
  for (const [i, cuts] of claimed) {
    const p = before[i]!, q = after[i]!;
    if (setsKey(p) !== setsKey(q)) return p.name;
    if (cuts.some((c) => c.undercut !== undefined) && (['length', 'width', 'thickness'] as const).some((d) => Math.abs(p[d] - q[d]) > EPS)) return p.name;
  }
  return null;
}

/** A part's stored joint features (round tenons too, fu 460 D6) and holes, exactly (fu 970 D6): what the re-join must never change on a kept part. Stored
 *  ORDER is compared on purpose: a kept part comes back exactly, so a reordered list is a change (field order within an
 *  entry is not: `stableJson`). */
const featuresKey = (b: Board) => stableJson([b.mortises, b.rectTenons, b.miterSlots, b.miterKeys, b.biscuitSlots, dovetailsOf(b), b.holes, b.tenons]);

/** Every cut of `need` is one of `have`'s, as a multiset (each matched to a distinct cut by `sameCut`, ids ignored; the free
 *  list `sameCutSet` uses). Extra cuts in `have` are allowed. */
function cutsWithin(need: readonly Cut[], have: readonly Cut[]): boolean {
  const free = [...have];
  return need.every((c) => {
    const i = free.findIndex((d) => sameCut(c, d));
    if (i < 0) return false;
    free.splice(i, 1);
    return true;
  });
}

/**
 * The joined Refine's re-join guard (box-joints spec §7, inv 61 (c); fu 970 D6): the first of `names` (flat names of the
 * guarded kept parts) that `joined` changed, or null when every one is kept. `original` is the joined design Refine was
 * given, `refinedPlain` the joinery-free design the re-join started from (the one `runJoinery` was given), `joined` its
 * result. Per name, `p` is `original`'s part and `q` is `joined`'s:
 * - a box-jointed or dovetailed part (`cornerJointed(p)`): its recognised finger sets, its dovetails, its size, its world
 *   position and its cuts (as a set, ids ignored) exactly as `p`'s — unchanged by D6 (inv 61 (c));
 * - any other part: its size and world position, and its stored mortises, rect tenons, miter slots, miter keys, face biscuit
 *   slots, dovetails, holes and round tenons exactly as `p`'s, and every cut of the refined plain part (`refinedPlain`'s of that name) in
 *   `q`'s cuts as a multiset (ids ignored). An extra cut in `q` is one the re-join added (`joined` is `applyJoints` over
 *   `refinedPlain`), so a kept part's joinery pockets may be re-cut. A part missing from `refinedPlain` is named
 *   (conservative).
 * A part gone from `joined` is named. A conflicting result comes back UNJOINED (inv 41). `drop` (fu 494) is the re-ground's
 * uniform Y drop (`JoinResult.drop`): a kept part moved by exactly it (to 1e-9: a computed difference, inv 22) is unchanged;
 * X and Z, and everything else, stay exact.
 */
export function changedKept(original: SloydDocument, refinedPlain: SloydDocument, joined: SloydDocument, names: readonly string[], drop = 0): string | null {
  const a = new Map(flatDocument(original).boards.map((b) => [b.name, b]));
  const r = new Map(flatDocument(refinedPlain).boards.map((x) => [x.name, x]));
  const b = new Map(flatDocument(joined).boards.map((x) => [x.name, x]));
  for (const n of names) {
    const p = a.get(n);
    const q = b.get(n);
    if (!p) continue;
    if (!q || p.length !== q.length || p.width !== q.width || p.thickness !== q.thickness ||
      p.position[0] !== q.position[0] || p.position[2] !== q.position[2] || Math.abs(p.position[1] - drop - q.position[1]) > 1e-9) return n;
    if (cornerJointed(p)) {
      if (setsKey(p) !== setsKey(q) || dovetailsKey(p) !== dovetailsKey(q) || !sameCutSet(p.cuts, q.cuts)) return n;
    } else {
      const plain = r.get(n);
      if (!plain || featuresKey(p) !== featuresKey(q) || !cutsWithin(plain.cuts, q.cuts)) return n;
    }
  }
  return null;
}
