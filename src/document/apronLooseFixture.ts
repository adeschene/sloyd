// TEST-ONLY (never import it from a module). Loose-tenoned aprons (fu 674, apron loose tenon spec
// `2026-12-02-sloyd-apron-loose-tenon-design.md`): the plain four-legged table (`linkedTableDocument`) and Add apron's loose branch,
// written as the store's `addApron` writes it (`applyApronPlan`, then the plan's new Domino types appended in the same document).
import type { Board, SloydDocument } from './types';
import { linkByRole } from './roleLinks';
import { apronPlan, type LooseApronOptions } from './aprons';
import { applyApronPlan, linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { insertItems } from './treeOps';
import { applyLooseTenons, looseTenonPlan } from './looseTenonPlan';

/** The table's loose defaults: Top 28 (the legs' tops), 3 × 3/4, shop-made, Same as the part, square ends. */
export const LOOSE_TABLE: LooseApronOptions = { joint: 'loose', top: 28, width: 3, thickness: 0.75, domino: null, material: null, ends: null };

/** Add a loose apron between the parts named `a` and `b`; throws on a refusal. */
export function addLooseApron(doc: SloydDocument, a: string, b: string, o: Partial<LooseApronOptions> = {}): SloydDocument {
  const p = apronPlan(doc, pairNamed(doc, a, b), { ...LOOSE_TABLE, ...o });
  if (typeof p === 'string') throw new Error(p);
  const d = applyApronPlan(doc, p);
  return p.newTypes ? { ...d, hardwareTypes: [...d.hardwareTypes, ...p.newTypes] } : d;
}

/** The plain table with `Front right` and `Back right` turned 180 (so each leg's inside faces read alike), all four LINKED as one
 *  Shape: the usual way a linked set is made to face inward. */
export function turnedLinkedTableDocument(): SloydDocument {
  const d = linkedTableDocument(false);
  const turned = { ...d, boards: d.boards.map((b) => (b.name.endsWith('right') ? { ...b, rotation: 180 as const } : b)) };
  return linkByRole(turned, new Map(turned.boards.map((b) => [b.id, 'leg'])));
}

/** The plain table with a HAND-MADE loose apron between `Front left` and `Front right` (spec §6.4): a plain on-edge part placed where
 *  Add apron would place it, then Loose tenon the joints (THE planner, all Auto) on it and both legs. */
export function handLooseTableDocument(): SloydDocument {
  const t = linkedTableDocument(false);
  const p = apronPlan(t, pairNamed(t, 'Front left', 'Front right'), LOOSE_TABLE);
  if (typeof p === 'string') throw new Error(p);
  const plain: Board = { ...p.apron, name: 'Rail' };
  delete (plain as Partial<Board>).mortises;
  const doc = insertItems(t, null, { boards: [plain] });
  const lp = looseTenonPlan(doc, [plain.id, ...pairNamed(doc, 'Front left', 'Front right')],
    { thickness: null, width: null, depth: null, count: null, domino: null, material: null, rows: null, ends: null });
  if (typeof lp === 'string') throw new Error(lp);
  return applyLooseTenons(doc, lp);
}
