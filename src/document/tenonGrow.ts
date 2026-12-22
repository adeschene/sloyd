import { offAxisWords } from './offAxisText';
import type { AngleCut, Board, RectTenon, SloydDocument } from './types';
import { mirrorAngleCut } from './angleCuts';
import { displayNames, partAt, sideAt, worldParts } from './tree';
import { storageKey, writeBackParts } from './treeEdit';
import { mirrorDim } from './frames';
import { axisDimensions, endFacing } from './geometry';
import { EndCutIntoError, resizeEnd } from './resizeEnd';
import { leans } from './lean';
import { storableMortise, storableRow } from './holeRebase';
import { biscuitSlotsOf, storableBiscuitSlot } from './biscuitSlots';
import { mirrorRectTenons, rectTenonAt, rectTenonFaults, withRectTenons } from './rectTenons';
import { endCutOf } from './roundTenons';
import { toWorld } from './snapPoints';
import { cutEndInTheWay, cutEndLinkSplit, cutEndOffPart, rectTenonFaultText, rectTenonLeaning, rectTenonLinkSplit, rectTenonShrinkClear, rectTenonShrinkCuts } from './rectTenonText';

const flip = (e: RectTenon['end']): RectTenon['end'] => (e === 'min' ? 'max' : 'min');

/**
 * Grow (or, `amount` negative, shrink) world part `boardId` at its length end `end` by `amount`, and give it the tenons
 * `tenons` returns (hand-placed tenons spec §3.1: "the part grows by the tenon"). The shoulder stays where the end was:
 * the end face moves `amount` out, exact (inv 25), through `resizeEnd`, whose rebase keeps every OTHER feature in the
 * world (holes, mortises, cuts, angle cuts, curves, profiles) — but for the end's own miter (`endCutOf`), which moves out
 * with the end (it becomes the tip): it keeps its stored numbers, measured from that end. `amount === 0` resizes nothing (an edit that keeps the length).
 *
 * `tenons` is called ONCE, on the part's own grown clone (its world frame). Every other world user of the same Shape
 * grows too, at ITS end of the same Shape end, and takes that list reflected through its mirror: a user on the other
 * side of a mirror (`sideAt`: chain parity XOR its own flag) sees the Shape reflected along `mirrorDim`, so its end flips
 * only when that dimension is the length, and its tenons are `mirrorRectTenons(list, mirrorDim)` (inv 44's flag flips).
 * Definition copies share a storage target: `writeBackParts` keeps one edit per target (`oneEditPerTarget`'s rule), the
 * part's own first. Write-back is `keepWorld` (inv 46).
 *
 * Refused, with its sentence, before anything is returned: a leaning part (`rectTenonLeaning`: square shoulders); a shrink
 * on a tenon at `end` with a KEPT `clear` fault (`rectTenonShrinkClear`, before any resize); a cut
 * stored into the moving end that `resizeEnd` cannot re-face (the tenon would run into it: the `clear` words); a shrink
 * leaving a hole row or mortise the loader would drop (`rectTenonShrinkCuts`; a KEPT fault can put one in the trimmed
 * band); and a Shape whose users the write-back would split (inv 61's link post-condition, `rectTenonLinkSplit`).
 * A stale id returns the document unchanged.
 *
 * `tip` (Cut to fit, fu 739) is the end's NEW miter, on the part's own frame, in place of the kept one: null for a square end,
 * absent to keep it. It is written whatever `amount` is (a miter turned the other way can leave the length as it was). The
 * shoulder MOVES then, so the caller judges what a trim would clip (`cutToFitPlan`, C6).
 *
 * `bare` (fu 1209 (b), `cutEndToFitPlan` only): the end has no tenon. A leaning part is taken, its other end held where it is in the
 * world, and the refusals speak of the end.
 */
export function growForTenon(
  doc: SloydDocument, boardId: string, end: RectTenon['end'], amount: number, tenons: (b: Board) => RectTenon[], tip?: AngleCut | null, bare = false,
): SloydDocument | string {
  const world = worldParts(doc);
  const part = world.find((b) => b.id === boardId);
  if (!part) return doc;
  const names = displayNames(doc);
  const nameOf = (b: Board) => names.get(b.id) ?? b.name;
  const users = part.shape === undefined ? [part] : [part, ...world.filter((w) => w.shape === part.shape && w.id !== part.id)];
  const leaning = users.find(leans);
  if (leaning && !bare) return offAxisWords(leaning, rectTenonLeaning(nameOf(leaning)));

  // A shrink on a tenon with a KEPT `clear` fault (controller ruling, fix 1): the trimmed band lies inside the old clear
  // zone, so with no clear fault nothing there can be clipped; with one, the feature in it could be. Refused before any resize.
  const own = rectTenonAt(part, end);
  if (amount < 0 && own && rectTenonFaults(part, own).includes('clear')) return rectTenonShrinkClear(nameOf(part));

  const side = sideAt(doc, part.id);
  const seen = new Set<string>();
  const edits: { before: Board; after: Board }[] = [];
  let list: RectTenon[] | null = null;
  for (const u of users) {
    const key = storageKey(doc, u.id) ?? u.id;
    if (seen.has(key)) continue;
    seen.add(key);
    const reflected = sideAt(doc, u.id) !== side;
    const md = mirrorDim(u);
    const uEnd = reflected && md === 'length' ? flip(end) : end;
    const clone = structuredClone(u);
    if (amount !== 0) {
      const k = axisDimensions(clone).indexOf('length');
      const s: -1 | 1 = endFacing(clone, k, -1) === uEnd ? -1 : 1;
      try {
        resizeEnd(clone, k, s, amount);
      } catch (e) {
        // resizeEnd's one refusal (rebaseCuts): a cut stored into the moving end that cannot be re-faced.
        if (e instanceof EndCutIntoError) return bare ? cutEndInTheWay(nameOf(u), uEnd, 'cut') : rectTenonFaultText('clear');
        throw e;
      }
      // The end's miter moves OUT with the end (spec §3.1: it becomes the tip), so it keeps its stored numbers, which are
      // measured from that end; resizeEnd's rebase would have kept it in the world instead.
      const own = endCutOf(u, uEnd);
      if (own !== null && own !== 'other') clone.angleCuts = clone.angleCuts.map((c) => (c.id === own.id ? structuredClone(own) : c));
      // Face biscuit slots too (fu 857): resizeEnd rebases them, so a trim can leave one with a negative station or inset.
      if (!clone.holes.every(storableRow) || !(clone.mortises ?? []).every(storableMortise) || !biscuitSlotsOf(clone).every(storableBiscuitSlot)) {
        return bare ? cutEndOffPart(nameOf(u)) : rectTenonShrinkCuts(nameOf(u));
      }
    }
    if (tip !== undefined) {
      const was = endCutOf(u, uEnd);
      const kept = was !== null && was !== 'other' ? clone.angleCuts.filter((c) => c.id !== was.id) : clone.angleCuts;
      clone.angleCuts = tip === null ? kept : [...kept, reflected ? mirrorAngleCut(tip, md) : structuredClone(tip)];
    }
    // A lean turns about the box, so a leaning part's far end moves as it grows: put it back (exact to rounding, the map being affine).
    if (bare && leans(u)) {
      const at = (b: Board) => toWorld(b, { length: uEnd === 'max' ? 0 : b.length, width: 0, thickness: 0 });
      const [p, q] = [at(u), at(clone)];
      clone.position = clone.position.map((v, i) => v + p[i]! - q[i]!) as Board['position'];
    }
    if (list === null) list = tenons(clone);
    edits.push({ before: u, after: withRectTenons(clone, reflected ? mirrorRectTenons(list, md) : list) });
  }
  const after = writeBackParts(doc, edits);

  // The link post-condition (inv 61, stretch's form): a Shape with users in two or more storage targets keeps them all.
  if (part.shape !== undefined && new Set(users.map((u) => storageKey(doc, u.id))).size >= 2) {
    const shapeOf = (id: string) => {
      const p = partAt(after, id);
      return p && 'shape' in p && !('length' in p) ? p.shape : `plain:${storageKey(doc, id)}`;
    };
    if (users.some((u) => shapeOf(u.id) !== shapeOf(part.id))) return (bare ? cutEndLinkSplit : rectTenonLinkSplit)(users.map(nameOf));
  }
  return after;
}
