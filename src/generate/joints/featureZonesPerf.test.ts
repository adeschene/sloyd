import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument } from '../../document/document';
import type { SloydDocument } from '../../document/document';
import { boxJointedDrawer, dovetailedDrawer } from '../../document/jointCalloutFixtures';
import { findSites } from './sites';
import { featureAllowed } from './featureZones';

/*
 * fu 978 (m): a project whose only features are box joints or dovetails runs no feature trial. The trials watch holes, mortises,
 * slots, curves, profiles and bands, never a corner joint, so each met nothing; corner joints count only for the pre-call (an
 * entering part they leave alone). Measured: a 16-site carcase beside a jointed drawer took ~40 ms (box) / ~33 ms (dovetail)
 * before, ~0.4 ms after. Perf guards are the MINIMUM of 9 runs, lowered only (inv 50).
 */
const T = 0.75;
/** A plain bookcase (bottom, two sides, top, six shelves: 16 butt sites) with `drawer` set 100" to its right, ids prefixed. */
function carcaseBeside(drawer: SloydDocument): SloydDocument {
  const side = (id: string, x: number) => createBoard({ id, name: id, length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [x, T, 0] });
  const flatP = (id: string, y: number) => createBoard({ id, name: id, length: 36, width: 11.25, thickness: T, position: [0, y, 0] });
  const shelves = Array.from({ length: 6 }, (_, i) => createBoard({ id: `s${i}`, name: `Shelf ${i}`, length: 36 - 2 * T, width: 11.25, thickness: T, position: [T, T + 4 * (i + 1), 0] }));
  const far = drawer.boards.map((b) => ({ ...b, id: `d-${b.id}`, name: `D ${b.name}`, position: [b.position[0] + 100, b.position[1], b.position[2]] as [number, number, number] }));
  return { ...createDocument('Bookcase'), boards: [flatP('B', 0), side('L', 0), side('R', 36 - T), flatP('T', 30 + T), ...shelves, ...far] };
}
const minOf9 = (f: () => void) => {
  const ts: number[] = [];
  for (let i = 0; i < 9; i += 1) { const t = performance.now(); f(); ts.push(performance.now() - t); }
  return Math.min(...ts);
};

describe('featureAllowed with corner joints only (fu 978 (m))', () => {
  for (const [name, drawer] of [['box-jointed', boxJointedDrawer()], ['dovetailed', dovetailedDrawer({ joint: 'through' })]] as const) {
    it(`a ${name} drawer beside a plain carcase: nothing ruled out, the same sites back`, () => {
      const flat = flatDocument(carcaseBeside(drawer));
      const sites = findSites(flat);
      expect(sites.length).toBe(16);
      const out = featureAllowed(flat, sites);
      expect(out.ruledOut).toEqual([]);
      expect(out.sites).toBe(sites);
    });
    it(`perf: a ${name} drawer beside a 16-site carcase, under 2 ms (was ~35–40; measured ~0.4 box, ~0.2 dovetail)`, () => {
      const flat = flatDocument(carcaseBeside(drawer));
      const sites = findSites(flat);
      expect(minOf9(() => featureAllowed(flat, sites))).toBeLessThan(2);
    });
  }
});
