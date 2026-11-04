import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument } from './document';
import type { Board, Definition, MiterKey, SloydDocument } from './document';
import { miterCut } from './angleCuts';
import { endFacing } from './geometry';
import { keyPrism } from './miterKeys';
import { flatDocument } from './tree';
import { keyHalves, keyJoints } from './keyedMiters';

// Keyed miters spec §5 (the key drawn as wood): `keyHalves`, `throughSplineHalves`' keying. The frame is keys.joints.test.ts'
// upright mitered frame with hand-placed canonical kerfs.

function stileOf(id: string, name: string, x: number, outer: -1 | 1): Board {
  const b = createBoard({ id, name, posture: 'upright', position: [x, 0, 0], length: 12, width: 1.5, thickness: 0.75 });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: endFacing(b, 1, 1), across: 'width', longSide: endFacing(b, 0, outer), ratio: 1 }, b) }] };
}
function railOf(): Board {
  const b = createBoard({ id: 'r', name: 'Top rail', posture: 'on-edge', position: [0, 10.5, 0], length: 12, width: 1.5, thickness: 0.75 });
  return { ...b, angleCuts: ([-1, 1] as const).map((s, i) =>
    ({ id: `m${i}`, ...miterCut({ end: endFacing(b, 0, s), across: 'width', longSide: endFacing(b, 1, 1), ratio: 1 }, b) })) };
}
const KEY = { line: 'thickness', from: 'min', at: 0.3125, kerf: 0.125, depth: 0.5 } as const;
const key = (id: string, end: 'min' | 'max', over: Partial<MiterKey> = {}): MiterKey => ({ id, end, ...KEY, ...over });
function frame(over: { rail?: Partial<MiterKey>; material?: string } = {}): Board[] {
  return [
    { ...stileOf('L', 'Left', 0, -1), miterKeys: [key('k', 'max', over.material ? { material: over.material } : {})] },
    { ...stileOf('R', 'Right', 10.5, 1), miterKeys: [key('k', 'max')] },
    { ...railOf(), miterKeys: [key('a', 'min', over.rail), key('b', 'max')] },
  ];
}
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Frame'), boards });
const sameSet = (p: readonly (readonly number[])[], q: readonly (readonly number[])[]) =>
  p.length === q.length && p.every((x) => q.some((y) => x.every((c, i) => Math.abs(c - y[i]!) <= 1e-9)));
const prismVerts = (b: Board, k: MiterKey) => { const p = keyPrism(b, k)!; return [...p.near, ...p.far]; };

describe('keyHalves (spec §5)', () => {
  it('two halves per joined pair, each the part\'s kerf prism, one convex piece, in the part\'s material', () => {
    const flat = flatDocument(docOf(frame()));
    const halves = keyHalves(flat);
    expect([...halves.keys()].sort()).toEqual(['L', 'R', 'r']);
    expect(halves.get('L')).toHaveLength(1);
    expect(halves.get('R')).toHaveLength(1);
    expect(halves.get('r')).toHaveLength(2);
    for (const b of flat.boards) {
      for (const h of halves.get(b.id)!) {
        expect(h.pieces).toHaveLength(1);
        expect(h.material).toBe(b.material);
        expect(b.miterKeys!.some((k) => sameSet(h.pieces[0]!.verts, prismVerts(b, k)))).toBe(true);
      }
      // each kerf is drawn once
      const hs = halves.get(b.id)!;
      for (const k of b.miterKeys!) expect(hs.filter((h) => sameSet(h.pieces[0]!.verts, prismVerts(b, k)))).toHaveLength(1);
    }
  });

  it('the key\'s material is the first part\'s kerf material, on BOTH halves', () => {
    const halves = keyHalves(flatDocument(docOf(frame({ material: 'oak' }))));
    // The left corner's pair is (Left, Top rail): Left's kerf names oak.
    expect(halves.get('L')!.map((h) => h.material)).toEqual(['oak']);
    const plain = flatDocument(docOf(frame())).boards[2]!.material;
    expect(halves.get('r')!.map((h) => h.material)).toEqual(['oak', plain]);
  });

  it('keyed by the world occurrence id under an instance, mirrored or not', () => {
    const d: Definition = { id: 'd', boards: frame(), instances: [], hardware: [] };
    for (const mirrored of [false, true]) {
      const doc = migrateDocument({ ...createDocument('Mirror'), definitions: [d],
        instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [3, 0, 2], rotation: 0, ...(mirrored ? { mirrored: true } : {}) }] });
      const flat = flatDocument(doc);
      const halves = keyHalves(flat);
      expect([...halves.keys()].sort()).toEqual(['i/L', 'i/R', 'i/r']);
      for (const b of flat.boards) {
        const hs = halves.get(b.id)!;
        expect(hs).toHaveLength(b.miterKeys!.length);
        for (const k of b.miterKeys!) expect(hs.filter((h) => sameSet(h.pieces[0]!.verts, prismVerts(b, k))), `${mirrored} ${b.id}`).toHaveLength(1);
      }
    }
  });

  it('a corner across two assemblies is drawn', () => {
    const [l, r, rail] = frame();
    const d1: Definition = { id: 'd1', boards: [l!], instances: [], hardware: [] };
    const d2: Definition = { id: 'd2', boards: [r!, rail!], instances: [], hardware: [] };
    const doc = migrateDocument({ ...createDocument('Two'), definitions: [d1, d2], instances: [
      { id: 'i1', name: 'Left side', definition: 'd1', position: [0, 0, 0], rotation: 0 },
      { id: 'i2', name: 'The rest', definition: 'd2', position: [0, 0, 0], rotation: 0 },
    ] });
    expect([...keyHalves(flatDocument(doc)).keys()].sort()).toEqual(['i1/L', 'i2/R', 'i2/r']);
  });

  it('nothing for a faulted kerf (the rail\'s deeper than its face) and nothing for an unpaired one', () => {
    const faulted = frame({ rail: { depth: 2.2 } });
    const f = keyHalves(flatDocument(docOf(faulted)));
    expect(f.has('L')).toBe(false);          // its partner kerf is faulted
    expect(f.get('r')!).toHaveLength(1);     // only the right corner
    const lone = frame().filter((b) => b.id === 'r');
    expect(keyJoints(flatDocument(docOf(lone)))).toEqual([]);
    expect(keyHalves(flatDocument(docOf(lone))).size).toBe(0);
  });

  it('empty for a key-free document', () => {
    const plain = frame().map(({ miterKeys: _k, ...b }) => b);
    expect(keyHalves(flatDocument(docOf(plain))).size).toBe(0);
  });
});
