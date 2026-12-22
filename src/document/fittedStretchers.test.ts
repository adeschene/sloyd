import { describe, expect, it } from 'vitest';
import { bodySpans, refitPlan, stretcherOf, stretcherPlan } from './stretchers';
import { checkDesign } from './designCheck';
import { createBoard, createDocument, flatDocument, worldParts } from './document';
import { shoulderStationAt } from './roundTenons';
import { squareStoolDocument, stoolDocument } from './stoolFixture';
import { toWorld } from './snapPoints';
import { mapWorld } from './treeEdit';
import type { Board, SloydDocument } from './types';

const LIMITS = { width: null, depth: null, height: null, maxParts: Infinity };
const overlaps = (doc: SloydDocument) => checkDesign(flatDocument(doc), LIMITS).filter((v) => v.kind === 'overlap').map((v) => v.message);
const leg = (id: string, x: number, z: number, o: Partial<Board> = {}) =>
  createBoard({ id, name: `Leg ${id}`, posture: 'upright', length: 28, width: 1.75, thickness: 1.75, position: [x, 0, z], ...o });
const pair = (dx: number, dz: number): SloydDocument => ({ ...createDocument(), boards: [leg('A', 0, 0), leg('D', dx, dz)] });
const part = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;
type O = { height: number; size: number; diameter: number; fitted?: boolean };
const add = (doc: SloydDocument, a: string, b: string, o: O) => {
  const p = stretcherPlan(doc, [a, b], o);
  if (typeof p === 'string') throw new Error(p);
  const holes = new Map(p.legs.map((l) => [l.id, l.holes]));
  const next = mapWorld(doc, (w) => w.map((x) => (holes.has(x.id) ? { ...x, holes: holes.get(x.id)! } : x)));
  return { doc: { ...next, boards: [...next.boards, p.rung] }, id: p.rung.id, plan: p };
};
const refit = (doc: SloydDocument, id: string, shoulders?: 'square' | 'fitted') => {
  const p = refitPlan(doc, id, shoulders);
  if (typeof p === 'string') throw new Error(p);
  const rungs = new Map(p.rungs.map((r) => [r.id, r.patch]));
  const holes = new Map(p.legs.map((l) => [l.id, l.holes]));
  return mapWorld(doc, (w) => w.map((b) => ({ ...b, ...rungs.get(b.id), ...(holes.has(b.id) ? { holes: holes.get(b.id)! } : {}) })));
};
/** Each shoulder corner's distance to its leg's wood along the rung, read off the leg's bodies; null where the corner is past the leg's edge. */
const stands = (doc: SloydDocument, id: string) => {
  const rung = part(doc, id);
  const legs = stretcherOf(worldParts(doc), rung)!.legs;
  return rung.tenons!.flatMap((t, i) => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([w, th]) => {
    const l = shoulderStationAt(rung, t, w! * rung.width, th! * rung.thickness);
    const at = (x: number) => toWorld(rung, { length: x, width: w! * rung.width, thickness: th! * rung.thickness });
    const p = at(l), q = at(l + (t.end === 'max' ? 1 : -1));
    const span = bodySpans(legs[i]!, p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]])[0];
    return span ? span[0] : null;
  }));
};
const O1: O = { height: 8, size: 1, diameter: 5 / 8, fitted: true };

describe('shoulders cut to the legs (fu 478)', () => {
  it('a diagonal rung: every corner that meets the leg lies on its face, and nothing overlaps', () => {
    const { doc, id, plan } = add(pair(46.25, 22.25), 'A', 'D', O1);
    expect(plan.gap).toBe(0);
    // By hand: the rung crosses the 1 3/4 leg's face 7/8·tan a off its middle, so its outer edge hangs 0.1008 past the leg's corner; from
    // there the leg's SIDE is 0.1008/sin a further on. The other edge lies on the face.
    const a = Math.atan(22.25 / 46.25);
    const over = 0.875 * Math.tan(a) + 0.5 / Math.cos(a) - 0.875;
    const s = stands(doc, id).map((v) => +v!.toFixed(9)).sort((x, y) => x - y);
    expect(s.slice(0, 4).every((v) => Math.abs(v) < 1e-9)).toBe(true);
    for (const v of s.slice(4)) expect(v).toBeCloseTo(over / Math.sin(a), 8);
    expect(overlaps(doc)).toEqual([]);
    expect(stretcherOf(worldParts(doc), part(doc, id))).toMatchObject({ seated: true, fitted: 'flush', gap: 0 });
  });
  it('the square-set stool, compound: all four rungs, flush, and opposite rungs alike', () => {
    let doc = squareStoolDocument();
    const names = ['Front left', 'Front right', 'Back right', 'Back left'];
    const legIds = names.map((n) => worldParts(doc).find((b) => b.name === n)!.id);
    const byPlace = [...legIds].map((id) => ({ id, b: part(doc, id) }));
    const at = (sx: number, sz: number) => byPlace.find(({ b }) => Math.sign(b.position[0] + 0.75) === sx && Math.sign(b.position[2] + 0.75) === sz)!.id;
    const ids: string[] = [];
    for (const [a, b, h] of [[at(-1, -1), at(1, -1), 5], [at(-1, 1), at(1, 1), 5], [at(-1, -1), at(-1, 1), 7], [at(1, -1), at(1, 1), 7]] as const) {
      const r = add(doc, a, b, { height: h, size: 7 / 8, diameter: 1 / 2, fitted: true });
      doc = r.doc;
      ids.push(r.id);
    }
    for (const id of ids) {
      for (const v of stands(doc, id)) expect(v).toBeCloseTo(0, 9);
      expect(stretcherOf(worldParts(doc), part(doc, id))).toMatchObject({ seated: true, fitted: 'flush' });
    }
    expect(overlaps(doc)).toEqual([]);
    // Front and back are ONE piece turned end for end (its length and width flipped): each end's slope is the other's, the thickness one
    // negated, to the last bit. The cut list still lists them apart (residue 1173 (i)).
    const at2 = (id: string, end: 'min' | 'max') => part(doc, id).tenons!.find((t) => t.end === end)!;
    for (const [end, other] of [['min', 'max'], ['max', 'min']] as const) {
      const f = at2(ids[0]!, end), b = at2(ids[1]!, other);
      expect([f.length, f.slopeWidth, f.slopeThickness]).toEqual([b.length, b.slopeWidth, -b.slopeThickness!]);
    }
  });
  it('legs square to the rung: exactly the square plan, and no slope', () => {
    const doc = pair(40.03, 0); // off the grid, so the square plan has slack to split
    const bare = (o: O) => { const p = stretcherPlan(doc, ['A', 'D'], o); if (typeof p === 'string') throw new Error(p); return { ...p.rung, id: '', tenons: p.rung.tenons!.map((t) => ({ ...t, id: '' })) }; };
    expect(bare(O1)).toEqual(bare({ ...O1, fitted: false }));
    const { doc: d, id } = add(doc, 'A', 'D', O1);
    expect(stretcherOf(worldParts(d), part(d, id))).toMatchObject({ slopes: false });
    expect('fitted' in stretcherOf(worldParts(d), part(d, id))!).toBe(false);
  });
  it('fitting a fitted rung again changes nothing, bit for bit', () => {
    const { doc, id } = add(pair(46.25, 22.25), 'A', 'D', O1);
    expect(part(refit(doc, id), id)).toEqual(part(doc, id));
  });
  it('goes square and back to where it was', () => {
    const { doc, id } = add(pair(46.25, 22.25), 'A', 'D', O1);
    const sq = refit(doc, id, 'square');
    const plain = add(pair(46.25, 22.25), 'A', 'D', { ...O1, fitted: false });
    expect(part(sq, id).tenons!.map((t) => [t.length, t.slopeWidth])).toEqual(part(plain.doc, plain.id).tenons!.map((t) => [t.length, undefined]));
    expect(stretcherOf(worldParts(sq), part(sq, id))).toMatchObject({ seated: true, slopes: true });
    expect(part(sq, id).tenons!.every((t) => !('slopeWidth' in t) && !('slopeThickness' in t))).toBe(true);
    expect(overlaps(sq)).toEqual([]);
    const back = part(refit(sq, id, 'fitted'), id);
    back.tenons!.forEach((t, i) => { expect(t.length).toBeCloseTo(part(doc, id).tenons![i]!.length, 9); expect(t.slopeWidth).toBeCloseTo(part(doc, id).tenons![i]!.slopeWidth!, 9); });
  });
  it('follows a moved leg, stays fitted, and comes square on square legs', () => {
    const { doc, id } = add(pair(40, 3), 'A', 'D', O1);
    const move = (d: SloydDocument, z: number) => mapWorld(d, (w) => w.map((b) => (b.id === 'D' ? { ...b, position: [40, 0, z] as [number, number, number] } : b)));
    const next = refit(move(doc, 2.4), id);
    expect(stretcherOf(worldParts(next), part(next, id))).toMatchObject({ seated: true, fitted: 'flush' });
    expect(overlaps(next)).toEqual([]);
    let d = next;
    for (const z of [1.8, 1.2, 0.6, 0]) d = refit(move(d, z), id);
    expect(part(d, id).tenons!.some((t) => 'slopeWidth' in t)).toBe(false);
  });
  it('reads off once the leg is no longer under its shoulder, though the tenon still sits in its socket', () => {
    const { doc, id } = add(pair(46.25, 22.25), 'A', 'D', O1);
    const bent = mapWorld(doc, (w) => w.map((b) => (b.id === id ? { ...b, tenons: b.tenons!.map((t, i) => (i === 0 ? { ...t, slopeWidth: t.slopeWidth! * 0.9 } : t)) } : b)));
    expect(stretcherOf(worldParts(bent), part(bent, id))).toMatchObject({ seated: true, fitted: 'off' });
    const long = mapWorld(doc, (w) => w.map((b) => (b.id === id ? { ...b, tenons: b.tenons!.map((t, i) => (i === 0 ? { ...t, length: t.length + 0.01 } : t)) } : b)));
    expect(stretcherOf(worldParts(long), part(long, id))).toMatchObject({ seated: true, fitted: 'off' });
  });
  it('keeps a typed depth, and a pin where it is in the leg', () => {
    const { doc, id } = add(pair(46.25, 22.25), 'A', 'D', { ...O1, fitted: false });
    const pinned = mapWorld(doc, (w) => w.map((b) => (b.id === id ? { ...b, tenons: b.tenons!.map((t) => ({ ...t, pinDiameter: 0.125, pinAt: t.length - 0.35, pinAcross: 'thickness' as const })) } : b)));
    const pinTip = (d: SloydDocument) => part(d, id).tenons!.map((t) => t.length - t.pinAt!);
    const cut = refit(pinned, id, 'fitted');
    pinTip(cut).forEach((v) => expect(v).toBeCloseTo(0.35, 9));
    pinTip(refit(cut, id, 'square')).forEach((v) => expect(v).toBeCloseTo(0.35, 9));
    const typed = mapWorld(doc, (w) => w.map((b) => (b.id === id ? { ...b, tenons: b.tenons!.map((t) => (t.end === 'min' ? { ...t, depth: 0.75 } : t)) } : b)));
    const deep = refit(typed, id, 'fitted');
    // The SOCKET is the typed depth exactly; the tip stops at most half a grid step short of its bottom (fu 479, `socketFor`).
    const short = 0.75 - part(deep, id).tenons![0]!.length;
    expect(short).toBeGreaterThanOrEqual(-1e-9);
    expect(short).toBeLessThanOrEqual(1 / 32 + 1e-9);
    expect(worldParts(deep).flatMap((b) => b.holes).some((h) => h.depth === 0.75)).toBe(true);
    expect(part(deep, id).tenons![0]!.depth).toBe(0.75);
    expect(stretcherOf(worldParts(deep), part(deep, id))).toMatchObject({ seated: true, fitted: 'flush' });
    expect(overlaps(deep)).toEqual([]);
  });
  it('cutting one rung to the legs leaves another in the closure as it is', () => {
    let doc = squareStoolDocument();
    const by = (n: string) => worldParts(doc).find((b) => b.name === n)!.id;
    const f = add(doc, by('Front right'), by('Front left'), { ...O1, height: 5, fitted: false });
    doc = f.doc;
    const k = add(doc, by('Back left'), by('Back right'), { ...O1, height: 5, fitted: false });
    doc = k.doc;
    const p = refitPlan(doc, f.id, 'fitted');
    if (typeof p === 'string') throw new Error(p);
    expect(p.rungs.map((r) => r.id).sort()).toEqual([f.id, k.id].sort()); // linked legs: one closure
    const next = refit(doc, f.id, 'fitted');
    expect(stretcherOf(worldParts(next), part(next, f.id))).toMatchObject({ seated: true, fitted: 'flush' });
    expect('fitted' in stretcherOf(worldParts(next), part(next, k.id))!).toBe(false);
    expect(overlaps(next)).toEqual([]);
  });
  it('a twisted splay is still asked to be set square first', () => {
    const doc = stoolDocument();
    const w = worldParts(doc).filter((b) => b.posture === 'upright');
    expect(stretcherPlan(doc, [w[0]!.id, w[1]!.id], O1)).toMatch(/square to the sides first/);
  });
});
