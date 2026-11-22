import { describe, expect, it } from 'vitest';
import { applyWorldEdits, mapWorld, writeBackFlat, writeBackParts } from './treeEdit';
import { createDocument } from './document';
import { worldParts } from './tree';
import { sharedOf } from './links';
import { chiralAll } from './sweepFixtures';
import { assemblyDoc } from './treeFixtures';
import type { Board, Instance, Posture, Rotation, ShapedBoard, SloydDocument } from './types';

/**
 * No-op identity through write-back (code review R3, finding S1). Every no-op guard in the store rests on one property:
 * a world edit that changes nothing returns the SAME document object. It held for plain parts and failed for every
 * linked one (`lowerEdit`'s cuts test compared against `resolveBoard`'s fresh copy). Here it is asserted for each part
 * kind × each same-value patch × each write-back entry point a store action can reach with an unchanged part.
 */

const user = (id: string, position: [number, number, number], rotation: Rotation, mirrored: boolean): ShapedBoard =>
  ({ id, name: id.toUpperCase(), position, rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });

/** Two users of one Shape (every feature kind with a hand, chiralAll); `b` optionally flagged, in an assembly, mirrored. */
const linkDoc = (posture: Posture, opts: { bMirrored: boolean; inAssembly?: Partial<Instance> }): SloydDocument => {
  const base = { ...createDocument('Links'), shapes: [{ id: 's1', ...sharedOf(chiralAll(posture)) }] };
  const b = user('b', [40, 0.5, 3.3], 90, opts.bMirrored);
  if (!opts.inAssembly) return { ...base, boards: [user('a', [0.1, 0, 0.2], 0, false), b] };
  return {
    ...base,
    boards: [user('a', [0.1, 0, 0.2], 0, false)],
    instances: [{ id: 'i1', name: 'Side', definition: 'd1', position: [60.3, 0, 1.1], rotation: 90, ...opts.inAssembly }],
    definitions: [{ id: 'd1', boards: [b], instances: [], hardware: [] }],
  };
};

const mirroredAssembly = (): SloydDocument => {
  const d = assemblyDoc();
  return { ...d, instances: d.instances.map((i) => ({ ...i, mirrored: true as const })) };
};

/** [label, document, occurrence ids to edit]. */
const KINDS: Array<[string, () => SloydDocument, string[]]> = [
  ['plain, root', assemblyDoc, ['r1']],
  ['plain, in a definition', assemblyDoc, ['i1/b1', 'i1/b2']],
  ['plain, nested', assemblyDoc, ['i1/i2/b3']],
  ['plain, in a mirrored instance', mirroredAssembly, ['i1/b1', 'i1/b2', 'i1/i2/b3']],
  ...(['flat', 'on-edge', 'upright'] as Posture[]).flatMap((p): Array<[string, () => SloydDocument, string[]]> => [
    [`linked (${p}), root`, () => linkDoc(p, { bMirrored: false }), ['a', 'b']],
    [`linked (${p}), mirrored user`, () => linkDoc(p, { bMirrored: true }), ['b']],
    [`linked (${p}), in an assembly`, () => linkDoc(p, { bMirrored: false, inAssembly: {} }), ['i1/b']],
    [`linked (${p}), flagged user in an assembly`, () => linkDoc(p, { bMirrored: true, inAssembly: {} }), ['i1/b']],
    [`linked (${p}), in a mirrored instance`, () => linkDoc(p, { bMirrored: false, inAssembly: { mirrored: true } }), ['i1/b']],
    [`linked (${p}), flagged user in a mirrored instance`, () => linkDoc(p, { bMirrored: true, inAssembly: { mirrored: true } }), ['i1/b']],
  ]),
];

/** Same-value patches, as the store builds them (`{ ...b, ...patch }`): scalars repeated, a position as a fresh array. */
const PATCHES: Array<[string, (b: Board) => Partial<Board>]> = [
  ['nothing', () => ({})],
  ['position (fresh array)', (b) => ({ position: [b.position[0], b.position[1], b.position[2]] })],
  ['rotation', (b) => ({ rotation: b.rotation })],
  ['length', (b) => ({ length: b.length })],
  ['width', (b) => ({ width: b.width })],
  ['thickness', (b) => ({ thickness: b.thickness })],
  ['name', (b) => ({ name: b.name })],
  ['material', (b) => ({ material: b.material })],
  ['grain', (b) => ({ grain: b.grain })],
  ['posture', (b) => ({ posture: b.posture })],
  ['cornerRule', (b) => ({ cornerRule: b.cornerRule })],
  ['every field', (b) => ({ ...b, position: [b.position[0], b.position[1], b.position[2]] })],
];

const occ = (d: SloydDocument, id: string): Board => worldParts(d).find((p) => p.id === id)!;

describe('a same-value world edit returns the same document (R3, S1)', () => {
  for (const [kind, make, ids] of KINDS) {
    describe(kind, () => {
      for (const [patch, fn] of PATCHES) {
        it(`${patch}: applyWorldEdits, mapWorld`, () => {
          const d = make();
          for (const id of ids) {
            const before = occ(d, id);
            const after = { ...before, ...fn(before) };
            expect(applyWorldEdits(d, [{ before, after }]), `${id} applyWorldEdits`).toBe(d);
            expect(applyWorldEdits(d, [{ before, after }], { keepWorld: true }), `${id} keepWorld`).toBe(d);
            expect(mapWorld(d, (w) => w.map((b) => (b.id === id ? { ...b, ...fn(b) } : b))), `${id} mapWorld`).toBe(d);
          }
        });
      }
    });
  }
});

/**
 * The guard S1's fix must keep: through a mirror, `lowerCuts` maps value-equal cuts back to the STORED array, so an
 * edit carrying freshly copied but equal cuts writes nothing. (Through no mirror a fresh array is a write, plain or
 * linked alike: cuts are compared by reference, and value no-ops are the store's guard to make, S4.)
 */
describe('value-equal fresh cuts through a mirror write nothing', () => {
  for (const [kind, make, ids] of KINDS.filter(([k]) => k.includes('mirrored instance'))) {
    it(kind, () => {
      const d = make();
      let checked = 0;
      for (const id of ids) {
        const before = occ(d, id);
        if (before.cuts.length === 0) continue;
        checked += 1;
        const after = { ...before, cuts: before.cuts.map((c) => ({ ...c })) };
        expect(applyWorldEdits(d, [{ before, after }]), id).toBe(d);
      }
      expect(checked).toBeGreaterThan(0);
    });
  }
});

/**
 * writeBackParts and writeBackFlat make shaped parts plain first (`plainWithMarkers`) and regroup after, so an unchanged
 * edit comes back EQUAL, not the same object. No store action reaches either with nothing changed (checked at R3): Grow
 * for a tenon (`growForTenon`) is guarded by `sameRectTenon`, stretch skips an empty set, the planners write only
 * planned parts, and Generate, Refine and Repair make a new project through `migrateDocument`. Equality is the property.
 */
describe('write-back of unchanged parts (writeBackParts, writeBackFlat)', () => {
  for (const [kind, make, ids] of KINDS) {
    it(kind, () => {
      const d = make();
      const edits = ids.map((id) => { const before = occ(d, id); return { before, after: { ...before } }; });
      expect(JSON.stringify(writeBackParts(d, edits)), 'writeBackParts').toBe(JSON.stringify(d));
      const flat = worldParts(d);
      expect(JSON.stringify(writeBackFlat(d, flat, flat.map((b) => ({ ...b })))), 'writeBackFlat').toBe(JSON.stringify(d));
    });
  }
});
