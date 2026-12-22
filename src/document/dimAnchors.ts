import type { DimAnchor, PlacedDimension } from './types';

/** Every anchor a placed dimension holds, an angle's corner included (angle dimensions spec V3): the ONE list for whoever re-keys, keeps a
 *  path taken, or asks whether one is gone or hidden. A leaf, so `treeOps.ts` and `placedDims.ts` both read it. */
export const anchorsOf = (d: PlacedDimension): DimAnchor[] => (d.axis === 'angle' ? [d.apex, d.a, d.b] : [d.a, d.b]);
