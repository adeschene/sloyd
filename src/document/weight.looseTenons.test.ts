import { describe, expect, it } from 'vitest';
import { buildCutList, selectionWeight } from './document';
import type { CustomMaterial, FlatDocument } from './types';
import { coreWeight, jointFills, weightOf } from './weight';
import { catalogOf } from './materials';
import { doorFrame, dominoDoorFrame } from './looseTenonFixtures';
import { looseFills, looseTenonJoints } from './looseTenons';

// Loose tenons (fu 674, spec §5, inv 63, C10): weight is an EQUAL-VOLUME swap. Each joined mortise's engaged wood `T × W × h`
// (its depth less the clearance) is weighed as the tenon's material (part A's); side A swaps like for like (nothing), side B
// changes only when its material differs.

const lb = (v: number, d: number) => (v / 1728) * d;
/** The engaged volume of one half: 1/4" × 2" × (1 1/16" − 1/16"). */
const V = 0.25 * 2 * 1;
const noMortises = (f: FlatDocument): FlatDocument => ({ ...f, boards: f.boards.map((b) => ({ ...b, mortises: undefined })) });
/** The door frame with the RAILS first, so each rail is its joints' part A (the tenon's material): `[rails…, stiles…]`. */
function railsFirst(rail: string, stile: string, over: Partial<FlatDocument> = {}): FlatDocument {
  const f = doorFrame();
  const [sl, sr, rb, rt] = f.boards;
  return { ...f, ...over, boards: [{ ...rb!, material: rail }, { ...rt!, material: rail }, { ...sl!, material: stile }, { ...sr!, material: stile }] };
}

describe('loose tenon weight (spec §5, inv 63)', () => {
  it('a same-material door frame weighs EXACTLY what the frame with no mortises weighs; no fills', () => {
    const flat = doorFrame();
    expect(looseTenonJoints(flat)).toHaveLength(4);
    expect(looseFills(flat).size).toBe(0);
    expect(jointFills(flat).size).toBe(0);
    expect(weightOf(flat)).toEqual(weightOf(noMortises(flat)));
    const list = buildCutList(flat), plain = buildCutList(noMortises(flat));
    expect(list.pounds).toBe(plain.pounds);
    expect(list.groups.map((g) => g.pounds)).toEqual(plain.groups.map((g) => g.pounds));
    expect(list.weight).toBe(plain.weight);
  });

  it('walnut rails, oak stiles: each stile changes by exactly pounds(T·W·hB, walnut) − pounds(T·W·hB, oak) per mortise', () => {
    const flat = railsFirst('walnut', 'oak');
    const joints = looseTenonJoints(flat);
    expect(joints).toHaveLength(4);
    // Every joint's part A is a rail (indices 0, 1): the tenons are walnut, the stiles are side B.
    expect(joints.every((j) => j.a < 2 && j.b >= 2)).toBe(true);
    const catalog = catalogOf(flat);
    const rw = catalog.get('walnut')!.density!, ro = catalog.get('oak')!.density!;
    const fills = looseFills(flat);
    expect([...fills.keys()].sort()).toEqual(['stile-l', 'stile-r']);
    expect(fills.get('stile-l')).toEqual([{ volume: V, material: 'walnut' }, { volume: V, material: 'walnut' }]);
    let stiles = 0;
    for (const id of ['stile-l', 'stile-r']) {
      const b = flat.boards.find((x) => x.id === id)!;
      // `fillDelta`'s order: the core, then each fill's two-term delta.
      const expected = 0 + coreWeight(b, [], catalog)! + (0 + (lb(V, rw) - lb(V, ro)) + (lb(V, rw) - lb(V, ro)));
      expect(selectionWeight(flat, new Set([id])).pounds).toBe(expected);
      stiles += expected;
    }
    // A rail (side A) weighs as its plain self.
    const rail = flat.boards[0]!;
    expect(selectionWeight(flat, new Set([rail.id])).pounds).toBe(0 + coreWeight(rail, [], catalog)!);
    const list = buildCutList(flat);
    expect(list.pounds).toBe(list.groups.reduce((s, g) => s + (g.pounds ?? 0), 0));
    const plain = buildCutList(noMortises(flat));
    const oak = (l: typeof list) => l.groups.find((g) => g.material === 'oak')!.pounds!;
    expect(oak(list) - oak(plain)).toBeCloseTo(4 * (lb(V, rw) - lb(V, ro)), 12);
    expect(oak(list)).toBeCloseTo(stiles, 12);
    expect(list.groups.find((g) => g.material === 'walnut')!.pounds).toBe(plain.groups.find((g) => g.material === 'walnut')!.pounds);
    expect(list.pounds).toBeCloseTo(weightOf(flat).pounds, 12);
  });

  it('a rail material with no density: the stile loses that wood, the total is partial and names it', () => {
    const nd: CustomMaterial = { id: 'm-s-loose001', label: 'NoDens', color: '#a08060', kind: 'solid' };
    const flat = railsFirst(nd.id, 'oak', { materials: [nd] });
    const catalog = catalogOf(flat);
    const ro = catalog.get('oak')!.density!;
    const stile = flat.boards.find((b) => b.id === 'stile-l')!;
    // Side B alone (the rail's own group is unweighed anyway): the stile names the tenon material and loses its wood.
    const w = selectionWeight(flat, new Set([stile.id]));
    expect(w.unweighed).toEqual([nd.id]);
    expect(w.pounds).toBe(0 + coreWeight(stile, [], catalog)! + (0 - lb(V, ro) - lb(V, ro)));
    expect(weightOf(flat).unweighed).toEqual([nd.id]);
    expect(buildCutList(flat).weight).toContain('not counting NoDens');
  });
});

// A picked tenon material (fu 900, spec §6, C4, C11): each side fills when the TENON's material differs from its own.
const picked = (f: FlatDocument, material: string): FlatDocument =>
  ({ ...f, boards: f.boards.map((b) => ({ ...b, mortises: b.mortises?.map((m) => ({ ...m, material })) })) });

describe('a picked loose-tenon material weighs (fu 900)', () => {
  it('three woods: oak rails (A), walnut stiles (B), maple tenons → both sides fill in maple', () => {
    const fills = looseFills(picked(railsFirst('oak', 'walnut'), 'maple'));
    expect([...fills.keys()].sort()).toEqual(['rail-b', 'rail-t', 'stile-l', 'stile-r']);
    for (const id of fills.keys()) expect(fills.get(id)).toEqual([{ volume: V, material: 'maple' }, { volume: V, material: 'maple' }]);
  });
  it("a pick equal to part A's material fills only side B, exactly as unpicked", () => {
    expect(looseFills(picked(railsFirst('oak', 'walnut'), 'oak'))).toEqual(looseFills(railsFirst('oak', 'walnut')));
  });
  it('a one-material project with a maple pick still fills both sides (the early return must not swallow it)', () => {
    const fills = looseFills(picked(doorFrame(), 'maple'));
    expect([...fills.keys()].sort()).toEqual(['rail-b', 'rail-t', 'stile-l', 'stile-r']);
    expect(fills.get('stile-l')).toEqual([{ volume: V, material: 'maple' }, { volume: V, material: 'maple' }]);
  });
  it('a one-material project with no pick has no fills', () => {
    expect(looseFills(doorFrame()).size).toBe(0);
  });
  it('a Domino pair with a maple pick fills both sides in maple at h = l / 2 (Review Focus 4)', () => {
    const fills = looseFills(picked(dominoDoorFrame('5x30'), 'maple'));
    // A Domino is round-ended (fu 898, C2): its section is the stadium, (W − T)·T + π·T²/4 with T 5 mm, W 19 mm; h = l / 2.
    const [T, W] = [5 / 25.4, 19 / 25.4];
    const half = ((W - T) * T + (Math.PI * T ** 2) / 4) * (30 / 25.4) / 2;
    expect([...fills.keys()].sort()).toEqual(['rail-b', 'rail-t', 'stile-l', 'stile-r']);
    for (const v of fills.get('stile-l')!) {
      expect(v.material).toBe('maple');
      expect(v.volume).toBeCloseTo(half, 12);
    }
  });
});
