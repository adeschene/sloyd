// TEST-ONLY (never import it from a module). Loose-tenoned aprons (fu 674, apron loose tenon spec
// `2026-12-02-sloyd-apron-loose-tenon-design.md`): the plain four-legged table (`linkedTableDocument`) and Add apron's loose branch,
// written as the store's `addApron` writes it (`applyApronPlan`, then the plan's new Domino types appended in the same document).
import type { Board, Definition, SloydDocument } from './types';
import { linkByRole } from './roleLinks';
import { apronPlan, type LooseApronOptions } from './aprons';
import { applyApronPlan, linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { insertItems } from './treeOps';
import { toWorld } from './snapPoints';
import { migrateDocument } from './document';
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

/** The plain table's four legs, each turned (0/90/180/270) so its local `+width` and `−thickness` faces look toward its two
 *  neighbours, all four LINKED as one Shape: every leg's two inward faces are the same two local faces (fu 931). Self-checked. */
export function quarterTurnedLinkedTableDocument(): SloydDocument {
  const d = linkedTableDocument(false);
  const centre = (b: Board) => [b.position[0] + 0.75, b.position[2] + 0.75];
  const others = d.boards as Board[];
  const dir = (b: Board, local: { width?: number; thickness?: number }) => {
    const o = toWorld(b, { length: 0, width: 0, thickness: 0 });
    const q = toWorld(b, { length: 0, width: local.width ?? 0, thickness: local.thickness ?? 0 });
    return [Math.round(q[0] - o[0]), Math.round(q[2] - o[2])];
  };
  const boards = others.map((b) => {
    const [cx, cz] = centre(b);
    // The two neighbours: the leg across in X (same Z) and the one across in Z (same X).
    const inward = others.filter((x) => x !== b && (x.position[0] === b.position[0] || x.position[2] === b.position[2]))
      .map((x) => { const [ox, oz] = centre(x); return [Math.sign(ox - cx), Math.sign(oz - cz)].join(); }).sort();
    for (const rotation of [0, 90, 180, 270] as const) {
      const t = { ...b, rotation };
      const got = [dir(t, { width: 1 }), dir(t, { thickness: -1 })].map((v) => v.join()).sort();
      if (got.join('|') === inward.join('|')) return t;
    }
    throw new Error(`quarterTurnedLinkedTableDocument: no turn faces ${b.name} inward`);
  });
  return linkByRole({ ...d, boards }, new Map(boards.map((b) => [b.id, 'leg'])));
}

/** The plain table's two front legs linked to EACH OTHER only (one two-user Shape). */
export function pairLinkedTableDocument(): SloydDocument {
  const d = linkedTableDocument(false);
  return linkByRole(d, new Map(d.boards.filter((b) => b.name.startsWith('Front')).map((b) => [b.id, 'leg'])));
}

/** The plain table's four legs as a DEFINITION placed twice: `i1` at the origin, `i2` at x 60 (turned `rot2`, mirrored when asked);
 *  the legs one Shape when `linked` (fu 931, definition copies: Add apron's loose branch plans inside either placement). */
export function placedTwiceTableDocument(rot2: 0 | 90 | 180 | 270 = 0, mirrored = false, linked = false): SloydDocument {
  let doc = linkedTableDocument(false);
  if (linked) doc = linkByRole(doc, new Map(doc.boards.map((b) => [b.id, 'leg'])));
  const def: Definition = { id: 'd', boards: doc.boards, instances: [], hardware: [] };
  return migrateDocument({ ...doc, boards: [], definitions: [def], instances: [
    { id: 'i1', name: 'Legs', definition: 'd', position: [0, 0, 0], rotation: 0 },
    { id: 'i2', name: 'Legs', definition: 'd', position: [60, 0, 0], rotation: rot2, ...(mirrored ? { mirrored: true } : {}) },
  ] });
}

/** The plain table's four legs as a definition placed ONCE, at x `x` (an assembly off the origin). */
export function placedOnceTableDocument(x: number): SloydDocument {
  const doc = linkedTableDocument(false);
  const def: Definition = { id: 'd', boards: doc.boards, instances: [], hardware: [] };
  return migrateDocument({ ...doc, boards: [], definitions: [def], instances: [{ id: 'i1', name: 'Legs', definition: 'd', position: [x, 0, 0], rotation: 0 }] });
}
