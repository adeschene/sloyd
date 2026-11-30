import type { Board, SloydDocument } from './types';
import { flatDocument, storedGroup, type Container } from './tree';
import { fingerCorners, fingerSets, peeledSetAt, type FingerCorner, type FingerSet } from './boxJoints';

/*
 * The Plans sheet's PRINTED box-joint set lookup (uneven-corners spec, Amended 2026-11-29, PR-4): which set a part prints at an
 * end, when the ONE corner pairing (`fingerCorners`) paired that end. A reader of the pairing, never a second one.
 *
 * `slotJointKeys.ts`' shape: computed once per document over its world parts, mapped back to the STORED part through
 * `storedGroup`, and a stored part's end prints its paired set only when EVERY world copy of it is paired there to the same
 * reading (compared frame-free, so a mirrored copy still agrees), and the answer is re-read on the ASKING board (R8).
 */

/** The set a board prints at one of its ends, or undefined: the caller prints `set` itself (its own `fingerSets` entry). The
 *  caller passes the WORLD board it draws (in the trio's frame) and that board's own entry, and the answer is in that board's own
 *  frame (R8): `dim`, `end`, `cutIds` and `span` are the asking board's, never another copy's. */
export type FingerSetOf = (b: Board, set: FingerSet) => FingerSet | undefined;

const endKey = (at: string, dim: string, end: string) => `${at}|${dim}-${end}`;

/** Each end of a pairing's corners, flat (the one place both readers walk them). */
const endsOf = (corners: readonly FingerCorner[]) => corners.flatMap((c) => c.ends);

/** A set's identity across copies: its cut ids, sorted (a mirrored copy keeps them at the opposite world end). */
const sig = (s: FingerSet) => [...s.cutIds].sort().join(',');
const groupKey = (at: string, s: FingerSet) => `${at}|${sig(s)}`;

/** Two copies' paired sets agree FRAME-FREE: count, width, odd, depth and the span's LENGTH (never its bounds: a mirror along J
 *  reflects them), never an end label. */
const sameReading = (a: FingerSet, b: FingerSet) => {
  const near = (x: number, y: number) => Math.abs(x - y) <= 1e-9;
  const [p, q] = [a.layout, b.layout];
  if (p.count !== q.count || !near(p.width, q.width) || !near(p.odd, q.odd) || !near(a.depth, b.depth)) return false;
  if (!a.span || !b.span) return false;
  return near(a.span[1] - a.span[0], b.span[1] - b.span[0]);
};

const groupCache = new WeakMap<SloydDocument, Map<string, FingerSet | null>>();

/** Per STORED end (`groupKey`): a paired PEELED set when every world copy pairs that end peeled, to a reading agreeing frame-free
 *  with the others; else null. An unpaired copy, a pass-1 one or a disagreeing one makes it null (`groupJoints`' rule). */
function groupSets(doc: SloydDocument): Map<string, FingerSet | null> {
  const hit = groupCache.get(doc);
  if (hit) return hit;
  const flat = flatDocument(doc);
  const pairedBy = new Map<number, Map<string, FingerSet>>();
  for (const e of endsOf(fingerCorners(flat.boards))) {
    if (e.peeled) pairedBy.set(e.part, (pairedBy.get(e.part) ?? new Map()).set(sig(e.set), e.set));
  }
  const out = new Map<string, FingerSet | null>();
  flat.boards.forEach((b, k) => {
    const g = storedGroup(doc, doc, '', b.id);
    if (g === null) return;
    for (const s of fingerSets(b)) {
      const key = groupKey(g, s);
      const p = pairedBy.get(k)?.get(sig(s)) ?? null;
      if (!out.has(key)) out.set(key, p);
      else {
        const prev = out.get(key)!;
        if (prev === null || p === null || !sameReading(prev, p)) out.set(key, null);
      }
    }
  });
  groupCache.set(doc, out);
  return out;
}

/** The Plans key's printed-set lookup for the trio of `container` (null: the whole piece; else a definition, its id). */
export function planFingerSets(doc: SloydDocument, container: (Container & { id: string }) | null): FingerSetOf {
  const groups = groupSets(doc);
  return (b, set) => {
    const g = storedGroup(doc, container ?? doc, container?.id ?? '', b.id);
    if (g === null || !groups.get(groupKey(g, set))) return undefined;
    const mine = peeledSetAt(b, set.dim, set.end);
    return mine && sig(mine) === sig(set) ? mine : undefined;
  };
}

/**
 * Each board's printed sets, index-aligned with `boards`: its `fingerSets` in order with each paired end's PEELED set put in
 * place, or null when no end of that board prints other than `fingerSets` does (the caller then reads `fingerSets` itself, byte
 * for byte as before).
 */
export function printedFingerSets(boards: readonly Board[]): (FingerSet[] | null)[] {
  const paired = new Map<string, FingerSet>();
  const peeledAt = new Set<number>();
  for (const e of endsOf(fingerCorners(boards))) {
    paired.set(endKey(String(e.part), e.dim, e.end), e.set);
    if (e.peeled) peeledAt.add(e.part);
  }
  return boards.map((b, k) => (peeledAt.has(k) ? fingerSets(b).map((s) => paired.get(endKey(String(k), s.dim, s.end)) ?? s) : null));
}
