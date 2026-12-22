import { worldParts } from './document';
import { shoulderStationAt } from './roundTenons';
import { roundStock } from './roundStock';
import { toWorld } from './snapPoints';
import { bodySpans, stretcherOf } from './stretchers';
import type { SloydDocument } from './types';

/** TEST-ONLY. Each end's least distance from the rung's shoulder on to its leg's wood, measured on the leg's own bodies from points round
 *  the shoulder's outline (a circle's, or a square's corners and sides); below 0 it stands in the leg. */
export function clearance(doc: SloydDocument, id: string): number[] {
  const world = worldParts(doc);
  const r = world.find((b) => b.id === id)!;
  const legs = stretcherOf(world, r)!.legs;
  const pts = roundStock(r) !== null
    ? Array.from({ length: 360 }, (_, n) => [0.5 + 0.5 * Math.cos(n * Math.PI / 180), 0.5 + 0.5 * Math.sin(n * Math.PI / 180)])
    : Array.from({ length: 81 }, (_, n) => [(n % 9) / 8, Math.floor(n / 9) / 8]);
  return r.tenons!.map((t, i) => Math.min(...pts.map(([a, b]) => {
    const [width, thickness] = [a! * r.width, b! * r.thickness];
    const l = shoulderStationAt(r, t, width, thickness);
    const p = toWorld(r, { length: l, width, thickness }), q = toWorld(r, { length: l + (t.end === 'max' ? 1 : -1), width, thickness });
    return bodySpans(legs[i]!, p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]]).find((s) => s[1] > 0)?.[0] ?? Infinity;
  })));
}
