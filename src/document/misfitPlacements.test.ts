import { describe, expect, it } from 'vitest';
import { worldParts } from './tree';
import { boxJointMisfits, boxJointOrphans } from './boxJoints';
import { dovetailMisfits, dovetailOrphans } from './dovetails';
import { boxJointedDrawer, dovetailedDrawer } from './jointCalloutFixtures';
import type { Instance, Rotation, SloydDocument } from './types';

/**
 * fu 982 (b): the misfit deciders' restored-thickness retry on a COPY. A part thinned through Properties keeps its STORED min
 * corner; on a copy mirrored (across local X) or turned (180, or a quarter turn for the pair whose thickness axis it reverses) that
 * corner can be the WORLD max face, so a retry that only restored from the world min face found no corner there and the copy got no note. Measured
 * before the fix (2026-12-08): box Back thinned, the turned copy 0 of 2; Side right thinned, the mirrored and turned copies
 * 0 of 2 each; dovetails the same.
 */
type Kind = { name: string; make: () => SloydDocument; decide: (w: ReturnType<typeof worldParts>) => { part: string; partner: string; pastPartner: boolean }[]; thin: Record<string, number>;
  orphans: (w: ReturnType<typeof worldParts>) => unknown[] };
const KINDS: Kind[] = [
  { name: 'box joints', make: () => boxJointedDrawer(), decide: boxJointMisfits, thin: { b: 0.375, r: 0.375, f: 0.375, l: 0.375 }, orphans: (w) => boxJointOrphans(w) },
  { name: 'dovetails', make: () => dovetailedDrawer({ joint: 'through' }), decide: dovetailMisfits, thin: { b: 0.5, r: 0.375, f: 0.5, l: 0.375 }, orphans: (w) => dovetailOrphans(w) },
];
const PARTNERS: Record<string, string[]> = { f: ['l', 'r'], b: ['l', 'r'], l: ['b', 'f'], r: ['b', 'f'] };
const PLACEMENTS = ['plain', 'mir', 'turn', 'q90', 'q270', 'mq90'] as const;
/** One placement of definition `d1`. */
const at = (id: string, x: number, rotation: Rotation, mirrored = false): Instance =>
  ({ id, name: id, definition: 'd1', position: [x, 0, 0], rotation, ...(mirrored ? { mirrored: true } : {}) });

/** The drawer as a definition with `id` thinned in place (stored min corner kept), placed plain, mirrored and turned 180. */
function placed(k: Kind, id: string): SloydDocument {
  const d = k.make();
  const boards = d.boards.map((b) => (b.id === id ? { ...b, thickness: k.thin[id]! } : b));
  return { ...d, boards: [], instances: [at('plain', 0, 0), at('mir', 40, 0, true), at('turn', 80, 180), at('q90', 120, 90), at('q270', 160, 270), at('mq90', 200, 90, true)], definitions: [{ id: 'd1', boards, instances: [], hardware: [] }] };
}

describe('the misfit retry on mirrored and turned copies (fu 982 (b))', () => {
  for (const k of KINDS) {
    for (const id of ['b', 'r', 'f', 'l']) {
      it(`${k.name}, ${id} thinned: every placement names the same two partners of ${id}, once each`, () => {
        const world = worldParts(placed(k, id));
        const got = k.decide(world);
        const storedOf = (wid: string) => wid.split('/').pop()!;
        for (const p of PLACEMENTS) {
          const mine = got.filter((m) => m.part.startsWith(`${p}/`));
          expect(mine.map((m) => storedOf(m.part)).sort(), p).toEqual(PARTNERS[id]);
          for (const m of mine) {
            expect(storedOf(m.partner)).toBe(id);
            expect(m.partner.startsWith(`${p}/`)).toBe(true); // never another copy's part
          }
        }
        expect(got).toHaveLength(2 * PLACEMENTS.length);
        expect(k.orphans(world)).toEqual([]); // fu 979: a misfit is never an orphan (the restored retry meets it)
      });
    }

    it(`${k.name}: fitting copies, mirrored and turned, and copies set flush side by side report nothing`, () => {
      const d = k.make();
      // Width 13" on X: the second and third copies touch the first's sides (the second twin may face a neighbour there).
      const doc: SloydDocument = { ...d, boards: [], instances: [at('a', 0, 0), at('m', 26, 0, true), at('t', 26, 180), at('q', 60, 90), at('w', 100, 270, true)], definitions: [{ id: 'd1', boards: d.boards, instances: [], hardware: [] }] };
      expect(k.decide(worldParts(doc))).toEqual([]);
      expect(k.orphans(worldParts(doc))).toEqual([]); // fu 979
    });
  }
});
