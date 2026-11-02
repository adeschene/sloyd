// TEST-ONLY (never import it from a module). Mortise-and-tenon aprons (apron tenons spec §4.1, §4.2): the square-set stool
// (`squareStoolDocument`) with four tenoned aprons added at the defaults — front, back, right side, left side, in that order,
// each through THE add plan (`apronPlan`'s tenon branch) and written as the store's `addApron` writes it (the apron inserted
// into the legs' container, each leg storage target's mortises through `mapWorld`, a Shape once). The back and left aprons
// REUSE the mortises the link gave Back left / Back right and Front left / Back left (8 seated joints, 8 mortises). Shared by
// the plan's own tests (aprons.test.ts) and the finder, Fit again and the panel (Tasks 9, 10), so they cannot drift.
import type { SloydDocument } from './types';
import { squareStoolDocument } from './stoolFixture';
import { apronPlan, type ApronPlan, type TenonApronOptions } from './aprons';
import { withMortises } from './mortises';
import { joinPath, worldParts } from './tree';
import { insertItems } from './treeOps';
import { mapWorld } from './treeEdit';

/** The stool's tenon defaults: Top 16 (the legs' levelled tops), 3 × 3/4, Tenon 1/4" (`defaultTenon`), Offset 1/8"
 *  (`APRON_TENON_OFFSET`), Tenon length 1/2" (`defaultTenonLength` on the square stool, pinned in aprons.test.ts). */
export const STOOL_TENONS: TenonApronOptions = { joint: 'tenons', top: 16, width: 3, thickness: 0.75, tenon: 1 / 4, tenonLength: 1 / 2, offset: 1 / 8 };

/** The world ids of the parts named `a` and `b`. */
export const pairNamed = (doc: SloydDocument, a: string, b: string): [string, string] =>
  [worldParts(doc).find((x) => x.name === a)!.id, worldParts(doc).find((x) => x.name === b)!.id];

/** A plan written as the store's `addApron` writes it: the apron into its container at its world placement, then each leg
 *  entry's holes, and its mortises when the plan carries them (`withMortises`: never `[]`). */
export function applyApronPlan(doc: SloydDocument, p: ApronPlan): SloydDocument {
  const at = joinPath(p.container, p.apron.id);
  const legs = new Map(p.legs.map((l) => [l.id, l]));
  return mapWorld(insertItems(doc, p.container, { boards: [p.apron] }), (w) => w.map((b) => {
    if (b.id === at) return { ...p.apron, id: at };
    const l = legs.get(b.id);
    if (!l) return b;
    const holes = { ...b, holes: l.holes };
    return l.mortises ? withMortises(holes, l.mortises) : holes;
  }));
}

/** Add apron between the parts named `a` and `b`; throws on a refusal. */
export function addTenonApron(doc: SloydDocument, a: string, b: string, o: TenonApronOptions = STOOL_TENONS): SloydDocument {
  const p = apronPlan(doc, pairNamed(doc, a, b), o);
  if (typeof p === 'string') throw new Error(p);
  return applyApronPlan(doc, p);
}

/** The square stool with its four tenoned aprons at the defaults (`Apron` front, `Apron (1)` back, `Apron (2)` right,
 *  `Apron (3)` left). */
export function tenonStoolDocument(): SloydDocument {
  let d = addTenonApron(squareStoolDocument(), 'Front right', 'Front left');
  d = addTenonApron(d, 'Back left', 'Back right');
  d = addTenonApron(d, 'Front right', 'Back right');
  return addTenonApron(d, 'Front left', 'Back left');
}
