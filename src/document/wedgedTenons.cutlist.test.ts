import { describe, expect, it } from 'vitest';
import { buildCutList, createBoard, createDocument } from './document';
import { catalogOf, materialUses } from './materials';
import { hasWedges, wedgesOf } from './wedges';
import { weightByMaterial, weightOf, woodVolume } from './weight';
import { roundKerfWood } from './bodies';
import type { Board, FlatDocument, RoundTenon } from './types';

// fu 1099 (b), wedged round tenons spec §6: the wedge piece, its wood and the weight.
const T: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 1.5 };
const W = { wedges: 1 as const, wedgeDepth: 1, wedgeKerf: 1 / 16, wedgeSpread: 'width' as const };
const leg = (t: RoundTenon, id = 'L'): Board => createBoard({ id, name: 'Leg', material: 'maple', posture: 'upright', length: 18, width: 1.5, thickness: 1.5, position: [0, 0, 0], tenons: [t] });
const flat = (boards: Board[]): FlatDocument => ({ ...createDocument('Wedges'), boards });

describe('the wedge piece (spec §6)', () => {
  it('a straight tenon: 1-1/2" long (depth + 1/2"), as wide as the tenon, the Auto fat end, the part\'s wood', () => {
    expect(wedgesOf(flat([leg({ ...T, ...W })]))).toEqual([{ length: 1.5, width: 1, thickness: 3 / 16, material: 'maple' }]);
  });
  it('a tapered tenon: as wide as the tenon at the KERF BOTTOM (0.5" from the shoulder), never the tip', () => {
    const [w] = wedgesOf(flat([leg({ ...T, taper: 6, ...W })]));
    expect(w!.width).toBeCloseTo(1 - 2 * 0.5 * Math.tan((3 * Math.PI) / 180), 12);
  });
  it('a typed fat end and a picked wood', () => {
    expect(wedgesOf(flat([leg({ ...T, ...W, wedgeFat: 1 / 4, wedgeMaterial: 'walnut' })]))).toEqual([{ length: 1.5, width: 1, thickness: 1 / 4, material: 'walnut' }]);
  });
  it('a faulted wedge (or none) makes no piece and no block', () => {
    expect(wedgesOf(flat([leg({ ...T, ...W, wedgeDepth: 2 })]))).toEqual([]);
    expect(hasWedges(leg({ ...T, ...W, wedgeDepth: 2 }))).toBe(false);
    expect(buildCutList(flat([leg(T)])).wedges).toBeUndefined();
  });
  it('the cut list\'s Wedges block lists it (the rect tenon\'s words)', () => {
    const cl = buildCutList(flat([leg({ ...T, ...W }), leg({ ...T, ...W }, 'L2')]));
    expect(cl.wedges!.rows).toHaveLength(1);
    expect(cl.wedges!.rows[0]!.line).toMatch(/^2 × 1-1\/2" × 1" × 3\/16", Maple/);
  });
  it('a picked wood is a material the document uses (inv 49: never pruned)', () => {
    expect(materialUses(flat([leg({ ...T, ...W, wedgeMaterial: 'walnut' })])).has('walnut')).toBe(true);
  });
});

describe('the weight (spec §6)', () => {
  it('the kerf wood is the kerf slab within the tenon (1/16" × 1" × 1", to 1%), 0 unwedged', () => {
    expect(roundKerfWood(leg({ ...T, ...W }))).toBeGreaterThan(0.0625 * 0.99);
    expect(roundKerfWood(leg({ ...T, ...W }))).toBeLessThan(0.0625 * 1.01);
    expect(roundKerfWood(leg(T))).toBe(0);
  });
  const rho = (f: FlatDocument, m: string) => catalogOf(f).get(m)!.density!;
  const lb = (v: number, d: number) => (v / 1728) * d;
  it('a wedged leg in its own wood weighs its kerfed wood plus the kerf back (the wedge fills it)', () => {
    const b = leg({ ...T, ...W });
    const f = flat([b]);
    expect(weightOf(f).pounds).toBeCloseTo(lb(woodVolume(b) + roundKerfWood(b), rho(f, 'maple')), 12);
  });
  it('a picked wedge wood moves exactly the kerf wood to that wood', () => {
    const b = leg({ ...T, ...W, wedgeMaterial: 'walnut' });
    const f = flat([b]);
    const by = weightByMaterial(f);
    expect(by.get('walnut')!).toBeCloseTo(lb(roundKerfWood(b), rho(f, 'walnut')), 12);
    expect(by.get('maple')!).toBeCloseTo(lb(woodVolume(b), rho(f, 'maple')), 12);
  });
});
