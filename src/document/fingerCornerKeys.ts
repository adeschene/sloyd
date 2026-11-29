import type { Board, CutFrom, Dimension, SloydDocument } from './types';
import { flatDocument, resolvedPartAt, storedGroup, type Container } from './tree';
import { fingerCorners, fingerSets, type FingerSet } from './boxJoints';

/*
 * The Plans sheet's PRINTED box-joint set lookup (uneven-corners spec, Amended 2026-11-29, PR-4): which set a part prints at an
 * end, when the ONE corner pairing (`fingerCorners`) paired that end. A reader of the pairing, never a second one.
 *
 * `slotJointKeys.ts`' shape: computed once per document over its world parts, mapped back to the STORED part through
 * `storedGroup`, and a stored part's end prints its paired set only when EVERY world copy of it is paired there to the same
 * reading (compared part-locally, so a mirrored copy, which reads its own notches in its own J terms, still agrees).
 */

/** A stored part's printed set at `(dim, end)`, or undefined: the caller prints `fingerSets`' reading. */
export type FingerSetOf = (partId: string, dim: Dimension, end: CutFrom) => FingerSet | undefined;

const endKey = (at: string, dim: Dimension, end: CutFrom) => `${at}|${dim}-${end}`;

/** Two readings agree part-locally: layout, span (absent vs present, then the numbers) and the cut ids as a set. */
const sameReading = (a: FingerSet, b: FingerSet) => {
  const near = (x: number, y: number) => Math.abs(x - y) <= 1e-9;
  const [p, q] = [a.layout, b.layout];
  if (p.count !== q.count || !near(p.width, q.width) || !near(p.odd, q.odd) || !near(p.length, q.length)) return false;
  if ((a.span === undefined) !== (b.span === undefined)) return false;
  if (a.span && b.span && (!near(a.span[0], b.span[0]) || !near(a.span[1], b.span[1]))) return false;
  const [x, y] = [[...a.cutIds].sort(), [...b.cutIds].sort()];
  return x.length === y.length && x.every((s, i) => s === y[i]);
};

/** A set's identity across copies: its cut ids, sorted. */
const sig = (s: FingerSet) => [...s.cutIds].sort().join(',');

const groupCache = new WeakMap<SloydDocument, Map<string, FingerSet | null>>();

/** Per STORED part end (`endKey(storedGroup, dim, end)`): the one set all its world copies are paired to, else null. A copy with
 *  no pairing there, or paired to a different reading, makes it null (`groupJoints`' rule). */
function groupSets(doc: SloydDocument): Map<string, FingerSet | null> {
  const hit = groupCache.get(doc);
  if (hit) return hit;
  const flat = flatDocument(doc);
  // Per world copy: its paired sets by cut-id signature. A mirrored copy reads the same notches at the OPPOSITE world end
  // (`mirrorFeaturesAlong` flips the flags, so `min` is the stored `max`), and a set's cut ids are the one thing a copy keeps
  // of its stored part, so the stored end is found by them (`resolvedPartAt`, the stored part's own `fingerSets`).
  const pairedBy = new Map<number, Map<string, FingerSet>>();
  for (const c of fingerCorners(flat.boards)) {
    for (const e of c.ends) pairedBy.set(e.part, (pairedBy.get(e.part) ?? new Map()).set(sig(e.set), e.set));
  }
  const out = new Map<string, FingerSet | null>();
  flat.boards.forEach((b, k) => {
    const g = storedGroup(doc, doc, '', b.id);
    const stored = resolvedPartAt(doc, b.id);
    if (g === null || !stored) return;
    for (const s of fingerSets(stored)) {
      const key = endKey(g, s.dim, s.end);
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

/** The Plans key's printed-set lookup for the trio of `container` (null: the whole piece; else a definition, its id), computed
 *  from the WHOLE document's world parts and mapped back to the stored part. */
export function planFingerSets(doc: SloydDocument, container: (Container & { id: string }) | null): FingerSetOf {
  const groups = groupSets(doc);
  return (partId, dim, end) => {
    const g = storedGroup(doc, container ?? doc, container?.id ?? '', partId);
    return g === null ? undefined : groups.get(endKey(g, dim, end)) ?? undefined;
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
  for (const c of fingerCorners(boards)) {
    for (const e of c.ends) {
      paired.set(endKey(String(e.part), e.dim, e.end), e.set);
      if (e.peeled) peeledAt.add(e.part);
    }
  }
  return boards.map((b, k) => (peeledAt.has(k) ? fingerSets(b).map((s) => paired.get(endKey(String(k), s.dim, s.end)) ?? s) : null));
}
