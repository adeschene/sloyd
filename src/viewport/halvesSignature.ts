import type { ConvexPiece } from '../document/hulls';
import type { InsertHalf } from '../document/insertCaps';

/**
 * What `BoardMesh`'s spline/key/loose-tenon half meshes read from a part's halves (fu 814): each half's material and every
 * piece's vertices, exact (part-local, so a drag frame that keeps a joint keeps them). `Viewport` rebuilds the halves map per
 * document, so keying the mesh memo on the map's identity rebuilt every half each pointer move (measured 3.5–5.5 ms a frame on
 * `splineFixtures`' keyed box, 64 pieces); keyed on this string, only a part whose own halves or frame changed rebuilds
 * (the signature costs about 0.25 ms for the whole box). The empty string for no halves.
 */
export function halvesSignature(halves: readonly { pieces: readonly Pick<ConvexPiece, 'verts'>[]; material: string }[] | undefined): string {
  if (!halves || halves.length === 0) return '';
  return halves.map((h) => `${h.material}:${h.pieces.map((p) => p.verts.map((v) => v.join(',')).join(';')).join('|')}`).join('/');
}

/** `halvesSignature` for a section's inserts (fu 796): what `BoardMesh`'s insert fills read of them. `jointInserts` builds new arrays
 *  per document, so a drag of ANY part would rebuild every fill. The empty string for none. */
export function insertsSignature(halves: readonly InsertHalf[] | undefined): string {
  if (!halves || halves.length === 0) return '';
  return halves.map((h) => `${h.material ?? '-'}:${h.pieces.map((verts) => verts.map((v) => v.join(',')).join(';')).join('|')}`).join('/');
}
