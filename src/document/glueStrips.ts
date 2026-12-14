/**
 * An edge glue-up's strips (stored glue-up spec §2, fu 556): the ONE home of their geometry. `gluePlan` (Buying's derived
 * glue-ups), the cut list, Buying's stored glue-ups and Properties all size strips here, so a derived and a stored strip can never
 * differ. Produces no string a person reads, so it does not import `units`.
 */
import { grainFootprint } from './nesting';
import { isSheetGood, type Board, type SloydDocument } from './types';

/** The most strips (or layers, or scarf pieces) one glue-up may take (fu 564, the user's ruling 2026-10-29: cap the count, fewest
 *  strips wins). It also bounds the work: a stored stock width just over the width allowance would otherwise ask for thousands.
 *  A stored glue-up's count is bounded by it too (schema 61). */
export const GLUE_MAX_STRIPS = 24;

/** The tag between a part's id and its glue-up piece's number (`${part.id}#glue:${i}`): `glueStripPart` walks it back. */
export const GLUE_TAG = '#glue:';

/** Glue-ups (glue-ups spec §4): what each strip gets added to its width (`glueWidth`: jointing both glue edges, the final rip)
 *  and its length (`glueLength`: trimming both ends square after clamping), inches. The PROJECT's (fu 557, schema 53:
 *  `doc.stock`, typed beside Saw kerf; defaults `DEFAULT_GLUE_WIDTH` / `DEFAULT_GLUE_LENGTH`). */
export type GlueAllowances = Pick<SloydDocument['stock'], 'glueWidth' | 'glueLength'>;

/** `n` equal strips of `part` side by side across its grain footprint: each the part's thickness, `h / n + glueWidth` wide and
 *  `w + glueLength` long, plain solid boards (never stored). A banded part is passed at its CORE size (inv 54) by every caller. */
export function glueStrips(part: Board, n: number, allow: GlueAllowances): Board[] {
  const f = grainFootprint(part);
  const along = f.w + allow.glueLength;
  return Array.from({ length: n }, (_, i): Board => ({
    id: `${part.id}${GLUE_TAG}${i + 1}`, name: `${part.name} strip ${i + 1} of ${n}`,
    length: along, width: f.h / n + allow.glueWidth, thickness: part.thickness, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length',
    material: part.material, cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [],
  }));
}

/** A part's stored strip count WHERE IT APPLIES (stored glue-up spec §1): a solid material and long grain. End grain and sheet
 *  goods keep a stored value but every output ignores it (null). */
export function glueUpStrips(part: Board): number | null {
  if (part.glueUp === undefined || isSheetGood(part.material) || part.grain === 'thickness') return null;
  return part.glueUp.strips;
}

/** The face area (length × width) of the stock a part takes: its strips' summed area when a stored glue-up applies, else its own. */
export function stockFace(part: Board, allow: GlueAllowances): number {
  const n = glueUpStrips(part);
  if (n === null) return part.length * part.width;
  return glueStrips(part, n, allow).reduce((a, s) => a + s.length * s.width, 0);
}
