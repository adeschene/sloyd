import type { SloydDocument } from './document';
import type { Lift, Rekey } from './treeOps';

/**
 * Saved views follow Group / Ungroup (saved views spec §2): every view's `hidden` ids (and its `selection`, fu 540) are re-keyed exactly as the
 * live hidden set is (`rekeyHeld`) — per id `lift(id) ?? [rekey(id)]`, deduplicated, order kept. Returns the SAME
 * document when no view's `hidden` changes (inv 4: no work for nothing).
 */
export function rekeyViews(doc: SloydDocument, rekey: Rekey, lift: Lift = () => null): SloydDocument {
  let changed = false;
  const re = (ids: readonly string[]) => [...new Set(ids.flatMap((id) => lift(id) ?? [rekey(id)]))];
  const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, i) => id === b[i]);
  const views = doc.views.map((v) => {
    const hidden = re(v.hidden);
    // A view's selection (schema 50, fu 540) follows by the same rule; a view saved before 50 has none and gains none.
    const selection = v.selection ? re(v.selection) : undefined;
    if (same(hidden, v.hidden) && (!selection || same(selection, v.selection!))) return v;
    changed = true;
    return { ...v, hidden, ...(selection ? { selection } : {}) };
  });
  return changed ? { ...doc, views } : doc;
}
