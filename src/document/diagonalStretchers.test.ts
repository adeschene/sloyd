import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument, worldParts } from './document';
import { checkDesign } from './designCheck';
import { boardCenter } from './geometry';
import { degreesOf } from './lean';
import { defaultHeight, refitPlan, rungLine, stretcherEnds, stretcherOf, stretcherPlan } from './stretchers';
import { STRETCHER_NOT_SQUARE } from './stretcherText';
import { mapWorld } from './treeEdit';
import type { Board, SloydDocument } from './types';

const leg = (id: string, x: number, z: number, o: Partial<Board> = {}) =>
  createBoard({ id, name: `Leg ${id}`, posture: 'upright', length: 28, width: 1.75, thickness: 1.75, position: [x, 0, z], ...o });
/** A 48 x 24 table's four legs, outside to outside. */
const table = (o: Partial<Board> = {}): SloydDocument => ({ ...createDocument(),
  boards: [leg('A', 0, 0, o), leg('B', 46.25, 0, o), leg('C', 0, 22.25, o), leg('D', 46.25, 22.25, o)] });
const O = { height: 8, size: 1, diameter: 5 / 8 };
/** The document with the plan written, as the store writes it. */
const add = (doc: SloydDocument, a: string, b: string, o = O): { doc: SloydDocument; id: string } => {
  const p = stretcherPlan(doc, [a, b], o);
  if (typeof p === 'string') throw new Error(p);
  const holes = new Map(p.legs.map((l) => [l.id, l.holes]));
  const next = mapWorld(doc, (w) => w.map((b2) => (holes.has(b2.id) ? { ...b2, holes: holes.get(b2.id)! } : b2)));
  return { doc: { ...next, boards: [...next.boards, p.rung] }, id: p.rung.id };
};
const part = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;
const LIMITS = { width: null, depth: null, height: null, maxParts: Infinity };
const overlaps = (doc: SloydDocument) => checkDesign(flatDocument(doc), LIMITS).filter((v) => v.kind === 'overlap').map((v) => v.message);

describe('a diagonal stretcher (fu 475)', () => {
  it('joins opposite legs of a 48 x 24 table, seated at both ends and clear of the legs', () => {
    const { doc, id } = add(table(), 'A', 'D');
    const rung = part(doc, id);
    expect(degreesOf(Math.abs(rung.swing!))).toBeCloseTo(Math.atan2(22.25, 46.25) * 180 / Math.PI, 6);
    const found = stretcherOf(worldParts(doc), rung)!;
    expect(found.legs.map((l) => l.id).sort()).toEqual(['A', 'D']);
    expect(found.seated).toBe(true);
    expect(overlaps(doc)).toEqual([]);
    expect(checkDesign(flatDocument(doc), LIMITS).filter((v) => v.parts.includes(rung.name)).map((v) => v.message)).toEqual([]);
    for (const e of stretcherEnds(worldParts(doc), rung)!) expect(e.depth).toBeGreaterThan(0.5);
  });
  it('runs either diagonal and in either order of legs', () => {
    for (const [a, b] of [['A', 'D'], ['D', 'A'], ['B', 'C'], ['C', 'B']] as const) {
      const { doc, id } = add(table(), a, b);
      expect(stretcherOf(worldParts(doc), part(doc, id))!.seated).toBe(true);
      expect([0, 90]).toContain(part(doc, id).rotation);
    }
  });
  it('is steeper than 45 degrees as a swing off the other axis', () => {
    const doc = { ...createDocument(), boards: [leg('A', 0, 0), leg('D', 18, 40)] };
    const r = add(doc, 'A', 'D');
    expect(part(r.doc, r.id).rotation).toBe(90);
    expect(stretcherOf(worldParts(r.doc), part(r.doc, r.id))!.seated).toBe(true);
    expect(overlaps(r.doc)).toEqual([]);
  });
  it("clears the leg's own edge where that stands inside the rung's width", () => {
    // 30 degrees: the leg's edge is 0.32 off the axis, inside a 1 in rung, 1.195 out; every corner line leaves the leg sooner.
    const h = 40 * Math.tan(Math.PI / 6);
    const doc = { ...createDocument(), boards: [leg('A', 0, 0), leg('D', 40, h)] };
    const p = stretcherPlan(doc, ['A', 'D'], O);
    if (typeof p === 'string') throw new Error(p);
    const D = Math.hypot(40, h);
    const shoulders = p.rung.length - p.rung.tenons![0]!.length - p.rung.tenons![1]!.length;
    expect(shoulders).toBeLessThanOrEqual(D - 2 * 0.875 * (Math.cos(Math.PI / 6) + 0.5) + 1e-9);
    expect(shoulders).toBeGreaterThan(D - 2 * 0.875 * (Math.cos(Math.PI / 6) + 0.5) - 1 / 16 - 1e-9);
    const r = add(doc, 'A', 'D');
    expect(overlaps(r.doc)).toEqual([]);
  });
  it('refuses a square table, in words about the corner', () => {
    const doc = { ...createDocument(), boards: [leg('A', 0, 0), leg('D', 30, 30)] };
    expect(stretcherPlan(doc, ['A', 'D'], O)).toMatch(/^The stretcher would meet Leg A on its corner/);
  });
  it('leaves the shared line refusing, so an apron still does', () => {
    const [a, , , d] = table().boards as Board[];
    expect(rungLine(a!, d!, 8)).toBe(STRETCHER_NOT_SQUARE);
    expect(rungLine(a!, d!, 8, ['a', 'd'], 'own words')).toBe('own words');
  });
  it('a square pair is planned as before: no swing key', () => {
    const p = stretcherPlan(table(), ['A', 'B'], O);
    if (typeof p === 'string') throw new Error(p);
    expect('swing' in p.rung).toBe(false);
  });
  it('the second diagonal of an X starts clear of the first', () => {
    const one = defaultHeight(table(), ['A', 'D'], 5 / 8);
    const { doc } = add(table(), 'A', 'D', { ...O, height: one });
    const two = defaultHeight(doc, ['B', 'C'], 5 / 8);
    expect(two).toBe(one + 1.5);
    expect(overlaps(add(doc, 'B', 'C', { ...O, height: two }).doc)).toEqual([]);
  });
});

describe('a three-legged stool (fu 481)', () => {
  // Legs at 90, 210 and 330 degrees on a 7 in circle: one pair square, the other two 30 degrees off a face.
  const stool = (splay: number, square: boolean): SloydDocument => ({ ...createDocument(), boards: [90, 210, 330].map((a, i) => {
    const c = Math.cos(a * Math.PI / 180);
    const s = Math.sin(a * Math.PI / 180);
    const k = Math.tan(splay * Math.PI / 180);
    return leg(`${i}`, 7 * c - 0.875, 7 * s - 0.875, { length: 17, ...(splay ? { lean: { x: k * c, z: k * s, face: 'width' as const, ...(square ? { square: true as const } : {}) } } : {}) });
  }) });
  it.each([[0, 5 / 8], [6, 5 / 8], [10, 1 / 2]])('takes all three rungs, splayed %d degrees', (splay, diameter) => {
    let doc = stool(splay, true);
    const ids: string[] = [];
    for (const [i, [a, b]] of ([['0', '1'], ['1', '2'], ['0', '2']] as const).entries()) {
      const r = add(doc, a, b, { height: 5 + 1.5 * i, size: 7 / 8, diameter });
      doc = r.doc;
      ids.push(r.id);
    }
    for (const id of ids) expect(stretcherOf(worldParts(doc), part(doc, id))!.seated).toBe(true);
    expect(ids.filter((id) => part(doc, id).swing !== undefined)).toHaveLength(2);
    expect(overlaps(doc)).toEqual([]);
  });
  it('asks a twisted splay to be set square first', () => {
    expect(stretcherPlan(stool(6, false), ['0', '1'], { height: 5, size: 7 / 8, diameter: 1 / 2 })).toMatch(/square to the sides first/);
  });
});

describe('Fit again on a diagonal (spec D8a)', () => {
  const refit = (doc: SloydDocument, id: string) => {
    const p = refitPlan(doc, id);
    if (typeof p === 'string') throw new Error(p);
    const rungs = new Map(p.rungs.map((r) => [r.id, r.patch]));
    const holes = new Map(p.legs.map((l) => [l.id, l.holes]));
    return { plan: p, doc: mapWorld(doc, (w) => w.map((b) => ({ ...b, ...rungs.get(b.id), ...(holes.has(b.id) ? { holes: holes.get(b.id)! } : {}) }))) };
  };
  const move = (doc: SloydDocument, id: string, position: [number, number, number]) => mapWorld(doc, (w) => w.map((b) => (b.id === id ? { ...b, position } : b)));

  it('changes nothing on a fitted one', () => {
    const { doc, id } = add(table(), 'A', 'D');
    const before = part(doc, id);
    const patch = refit(doc, id).plan.rungs[0]!.patch;
    expect(patch).toMatchObject({ length: before.length, position: before.position, rotation: before.rotation, swing: before.swing });
  });
  it('bores a typed depth exact, and moves the rung toward the end that stops short', () => {
    const { doc, id } = add(table(), 'A', 'D');
    const ends = (d: SloydDocument) => stretcherEnds(worldParts(d), part(d, id))!.map((e) => e.depth);
    const [d0, d1] = ends(doc);
    const typed = mapWorld(doc, (w) => w.map((b) => (b.id === id ? { ...b, tenons: b.tenons!.map((t) => (t.end === 'min' ? { ...t, depth: 0.75 } : t)) } : b)));
    const next = refit(typed, id).doc;
    expect(d0).toBeGreaterThan(0.8);
    expect(ends(next)[0]).toBeCloseTo(0.75, 9);
    // The untyped end takes its share of the length's 1/16 in rounding, and no more.
    expect(Math.abs(ends(next)[1]! - d1!)).toBeLessThanOrEqual(1 / 32 + 1e-9);
    expect(stretcherOf(worldParts(next), part(next, id))!.seated).toBe(true);
    // The rung's middle, along its own line: half the difference of the two tips further from the min end's leg.
    const mid = (d: SloydDocument) => boardCenter(part(d, id));
    const [a, b] = [mid(doc), mid(next)];
    expect(Math.hypot(b[0] - a[0], b[2] - a[2])).toBeGreaterThan(0.05);
    expect((b[2] - a[2]) / (b[0] - a[0])).toBeCloseTo(22.25 / 46.25, 6);
  });
  it('follows a leg to a new angle, and back to square', () => {
    const doc0: SloydDocument = { ...createDocument(), boards: [leg('A', 0, 0), leg('D', 40, 0)] };
    const { doc, id } = add(doc0, 'A', 'D');
    let next = doc;
    for (const z of [0.6, 1.2, 0.6, 0]) {
      next = refit(move(next, 'D', [40, 0, z]), id).doc;
      const rung = part(next, id);
      expect(stretcherOf(worldParts(next), rung)!.seated).toBe(true);
      expect(overlaps(next)).toEqual([]);
      if (z === 0) expect('swing' in rung).toBe(false);
      else expect(degreesOf(rung.swing!)).toBeCloseTo(-Math.atan2(z, 40) * 180 / Math.PI, 9);
    }
    expect(part(next, id).length).toBe(part(doc, id).length);
  });
});
