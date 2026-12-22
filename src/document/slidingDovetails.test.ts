import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, CURRENT_VERSION, flatDocument, migrateDocument, worldParts } from './document';
import type { Board, Cut, SloydDocument } from './types';
import { boardBodies, bodyVolume, partGeometry } from './bodies';
import { checkDesign } from './designCheck';
import { linkByRole } from './roleLinks';
import { cutLabel, cutRegion, pocketCells, storedAsShape, stretchCut } from './cuts';
import { builtRectTenons, mirrorRectTenons, rectTenonFaults } from './rectTenons';
import { slidingJointsOf, slideWays, socketFaults } from './slidingJoints';
import { removeSlidingPlan, slidingAmong, slidingDovetailPlan, type SlidingFields } from './slidingDovetails';
import { SLIDING_NO_JOINT, SLIDING_NONE_TO_REMOVE } from './slidingDovetailText';
import { mapWorld } from './treeEdit';
import { explodeOffsets } from './explode';
import { keptParts, keptWhy } from './leanKeep';
import { refaceFromEnd, resizeEnd } from './resizeEnd';
import { buildCutList } from './cutlist';
import { buildDiagrams } from './diagram';

/** Two uprights 3/4" thick standing 24" high, 10" deep, 20" apart inside, and a shelf 3/4" thick butting both, 12" up. */
function shelfDoc(over: Partial<Board> = {}, shelfDepth = 10): SloydDocument {
  const doc = createDocument('Shelf');
  // Turned half round, so both sides' inner faces are the same face of the part.
  const side = (id: string, x: number, rotation: 90 | 270) => createBoard({ id, name: id, length: 24, width: 10, posture: 'upright', rotation, position: [x, 0, 0] });
  const shelf = createBoard({ id: 's', name: 'Shelf', length: 20, width: shelfDepth, position: [0.75, 12, 0], ...over });
  return migrateDocument({ ...doc, boards: [side('l', 0, 90), side('r', 20.75, 270), shelf] } as SloydDocument);
}
const problems = (doc: SloydDocument) => checkDesign(flatDocument(doc), { width: null, depth: null, height: null, maxParts: Infinity }).map((v) => v.kind);
const cutListRows = (doc: SloydDocument) => buildCutList(flatDocument(doc)).groups.flatMap((g) => g.rows.flatMap((r) => r.setup));
let n = 0;
const mint = () => `m${(n += 1)}`;
const F: SlidingFields = { angle: 14, depth: null, stop: null };
const run = (doc: SloydDocument, ids = ['l', 'r', 's'], f = F) => {
  const p = slidingDovetailPlan(doc, ids, f, mint);
  if (typeof p === 'string') throw new Error(p);
  return p;
};
const part = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;
const volume = (b: Board) => boardBodies(b).reduce((s, x) => s + bodyVolume(x), 0);
const TAN = Math.tan((14 * Math.PI) / 180);

describe('the fixture', () => {
  it('stands the sides so their broad faces take the shelf', () => {
    expect(slidingDovetailPlan(shelfDoc(), ['l', 's'], F, mint)).toMatchObject({ joints: 1 });
  });
});

describe('sliding dovetails: the plan (spec S5)', () => {
  it('cuts both ends: the shelf grows by the tails, the sockets are the necks', () => {
    const p = run(shelfDoc());
    expect(p.joints).toBe(2);
    const s = part(p.doc, 's');
    expect(s.length).toBeCloseTo(20.5, 12);
    expect(s.position[0]).toBeCloseTo(0.5, 12);
    expect(builtRectTenons(s).map((t) => [t.end, t.length, t.width, t.thickness, t.widthInset])).toEqual([['min', 0.25, 10, 0.625, 0], ['max', 0.25, 10, 0.625, 0]]);
    for (const id of ['l', 'r']) {
      const c = part(p.doc, id).cuts[0]!;
      expect([c.depth, c.stopMin, c.stopMax]).toEqual([0.25, 0, 0]);
      expect(c.width).toBeCloseTo(0.625 - 0.5 * TAN, 12);
      expect(c.undercut).toBeCloseTo(TAN, 12);
      expect(socketFaults(part(p.doc, id), c)).toEqual([]);
    }
    expect(slidingJointsOf(worldParts(p.doc))).toHaveLength(2);
    expect(problems(p.doc)).toEqual([]);
  });
  it('the wood adds up: each socket takes exactly its tail', () => {
    const doc = shelfDoc();
    const p = run(doc);
    const total = (d: SloydDocument) => worldParts(d).reduce((s, b) => s + volume(b), 0);
    expect(total(p.doc)).toBeCloseTo(total(doc), 9);
    // A socket's waste: the mouth box and two wedges.
    const l = part(p.doc, 'l');
    const c = l.cuts[0]!;
    expect(24 * 10 * 0.75 - volume(l)).toBeCloseTo((c.width * c.depth + TAN * c.depth * c.depth) * 10, 9);
    expect(24 * 10 * 0.75 - volume(l)).toBeGreaterThan(c.width * c.depth * 10 + 0.1);
  });
  it('Auto depth is a third of the socketed part, a typed one is taken; the angle is kept', () => {
    const p = run(shelfDoc(), ['l', 's'], { ...F, angle: 8, depth: 0.375 });
    expect(part(p.doc, 's').length).toBeCloseTo(20.375, 12);
    expect(part(p.doc, 'l').cuts[0]!.undercut).toBeCloseTo(Math.tan((8 * Math.PI) / 180), 12);
    expect(part(p.doc, 'r').cuts).toEqual([]);
  });
  it.each([[1], [-1]] as const)('stops short of the %d side: the tail is cut back and the socket ends with it', (side) => {
    const p = run(shelfDoc(), ['l', 'r', 's'], { ...F, stop: { side, by: 0.75 } });
    const s = part(p.doc, 's');
    const t = builtRectTenons(s);
    expect(t.map((x) => [x.width, x.widthInset])).toEqual([[9.25, 0.75], [9.25, 0.75]]);
    for (const id of ['l', 'r']) {
      const b = part(p.doc, id);
      const c = b.cuts[0]!;
      expect([c.stopMin, c.stopMax].sort()).toEqual([0, 0.75]);
      // The open end is the other world side of the run.
      expect(slideWays(b, c)).toEqual([{ k: 2, sign: -side }]);
    }
    expect(slidingJointsOf(worldParts(p.doc))).toHaveLength(2);
    expect(problems(p.doc)).toEqual([]);
  });
  it('a shelf shallower than its sides, stopped at the front, measures the stop to the side\'s own edge', () => {
    const p = run(shelfDoc({ position: [0.75, 12, 1] }, 8), ['l', 's'], { ...F, stop: { side: 1, by: 0.5 } });
    const c = part(p.doc, 'l').cuts[0]!;
    expect([c.stopMin, c.stopMax].sort()).toEqual([0, 1.5]);
  });
  it('a socket may run out into a rabbet behind the shelf, not into one under it', () => {
    const doc = shelfDoc({ position: [0.75, 12, 0.5] }, 9.5);
    const rabbeted = (width: number) => {
      const probe = run(doc, ['l', 's']);
      const c = part(probe.doc, 'l').cuts[0]!;
      const l = part(doc, 'l');
      const back = slideWays(part(probe.doc, 'l'), c).length === 2;
      expect(back).toBe(true);
      const cut: Cut = { id: 'rab', face: c.face, from: c.from, across: 'length', offset: 0, width, depth: 0.25, stopMin: 0, stopMax: 0 };
      const flip = { ...cut, offset: l.width - width };
      // Whichever end of the side's width is the back.
      const at = (x: Cut) => mapWorld(doc, (w) => w.map((b) => (b.id === 'l' ? { ...b, cuts: [x] } : b)));
      return [at(cut), at(flip)].map((d) => slidingDovetailPlan(d, ['l', 's'], F, mint));
    };
    // One of the two is behind the shelf: it joins. Under the shelf, neither does.
    expect(rabbeted(0.5).filter((x) => typeof x !== 'string')).toHaveLength(1);
    expect(rabbeted(1).filter((x) => typeof x !== 'string')).toHaveLength(0);
  });
  it('metric: whole millimetres', () => {
    const mm = 25.4;
    const doc = { ...shelfDoc(), units: { ...createDocument('x').units, display: 'metric-mm' as const } };
    const p = run(doc, ['l', 's']);
    expect(part(p.doc, 'l').cuts[0]!.depth * mm).toBeCloseTo(6, 9);
    expect(builtRectTenons(part(p.doc, 's'))[0]!.thicknessInset * mm).toBeCloseTo(1.5, 9);
  });
});

describe('sliding dovetails: refusals', () => {
  const said = (doc: SloydDocument, f = F, ids = ['l', 'r', 's']) => slidingDovetailPlan(doc, ids, f, mint);
  it('says why, and never half does it', () => {
    expect(said(shelfDoc(), F, ['l', 'r'])).toBe(SLIDING_NO_JOINT);
    expect(said(shelfDoc(), { ...F, depth: 0.75 })).toBe('The socket would go right through l — make it shallower.');
    expect(said(shelfDoc({ thickness: 0.25 }))).toMatch(/^Shelf is too thin for a tail this deep/);
    expect(said(shelfDoc(), { ...F, stop: { side: 1, by: 10 } })).toBe('The stop leaves Shelf no tail — make it shorter.');
  });
  it('an end with a tenon already', () => {
    const doc = mapWorld(shelfDoc(), (w) => w.map((b) => (b.id === 's' ? { ...b, rectTenons: [{ id: 't', end: 'min' as const, length: 1, width: 9, widthFrom: 'min' as const, widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min' as const, thicknessInset: 0.25 }] } : b)));
    expect(said(doc)).toBe('Shelf already has a tenon on that end — remove it first.');
  });
  it('a linked side left with an empty socket refuses, naming it; both sides chosen, it joins', () => {
    const doc = shelfDoc();
    const linked = linkByRole(doc, new Map([['l', 'side'], ['r', 'side']]));
    expect(new Set(linked.boards.filter((b) => 'shape' in b).map((b) => (b as { shape: string }).shape)).size).toBe(1);
    expect(said(linked, F, ['l', 's'])).toMatch(/^r is linked, and would be left with half a sliding dovetail/);
    const p = run(linked);
    expect(slidingJointsOf(worldParts(p.doc))).toHaveLength(2);
    expect(part(p.doc, 'l').cuts).toHaveLength(1);
    expect(part(p.doc, 'r').cuts).toHaveLength(1);
    expect(p.doc.shapes).toHaveLength(1);
  });
  it('two linked shelves share one pair of tails', () => {
    const base = shelfDoc();
    const two = { ...base, boards: [...base.boards, { ...base.boards[2]!, id: 's2', name: 'Shelf 2', position: [0.75, 6, 0] }] } as SloydDocument;
    const linked = linkByRole(two, new Map([['s', 'shelf'], ['s2', 'shelf']]));
    expect(linked.shapes).toHaveLength(1);
    expect(said(linked)).toBe('Shelf 2 is linked, and would be left with half a sliding dovetail — select the parts it meets too, or unlink it first.');
    const p = run(linked, ['l', 'r', 's', 's2']);
    expect(p.joints).toBe(4);
    expect(slidingJointsOf(worldParts(p.doc))).toHaveLength(4);
    expect(p.doc.shapes).toHaveLength(1);
    expect(problems(p.doc)).toEqual([]);
    const back = removeSlidingPlan(p.doc, ['l', 'r', 's', 's2']);
    if (typeof back === 'string') throw new Error(back);
    expect(back.joints).toBe(4);
    expect(part(back.doc, 's2').length).toBeCloseTo(20, 12);
  });
});

describe('sliding dovetails: Remove', () => {
  it('puts both parts back', () => {
    const doc = shelfDoc();
    const p = run(doc);
    const back = removeSlidingPlan(p.doc, ['l', 'r', 's']);
    if (typeof back === 'string') throw new Error(back);
    for (const id of ['l', 'r', 's']) {
      const [was, is] = [part(doc, id), part(back.doc, id)];
      expect(is.length).toBeCloseTo(was.length, 12);
      is.position.forEach((x, i) => expect(x).toBeCloseTo(was.position[i]!, 12));
      expect(is.cuts).toEqual([]);
      expect('rectTenons' in is).toBe(false);
    }
    expect(removeSlidingPlan(doc, ['l', 's'])).toBe(SLIDING_NONE_TO_REMOVE);
  });
  it('takes only the joints between the chosen parts', () => {
    const p = run(shelfDoc());
    expect(slidingAmong(p.doc, ['l', 's'])).toHaveLength(1);
    const back = removeSlidingPlan(p.doc, ['l', 's']);
    if (typeof back === 'string') throw new Error(back);
    expect(slidingJointsOf(worldParts(back.doc))).toHaveLength(1);
  });
});

describe('sliding dovetails: the recogniser (spec S4)', () => {
  const p = run(shelfDoc());
  const count = (fn: (b: Board) => Board) => slidingJointsOf(worldParts(mapWorld(p.doc, (w) => w.map(fn)))).length;
  const cut = (id: string, patch: Partial<Cut>) => (b: Board) => (b.id === id ? { ...b, cuts: b.cuts.map((c) => ({ ...c, ...patch })) } : b);
  it('slope, depth, place and stops each unseat', () => {
    expect(count((b) => b)).toBe(2);
    expect(count(cut('l', { undercut: 0.2 }))).toBe(1);
    expect(count(cut('l', { depth: 0.2 }))).toBe(1);
    expect(count(cut('l', { offset: 5 }))).toBe(1);
    expect(count(cut('l', { width: 0.45 }))).toBe(1);
    expect(count(cut('l', { stopMin: 1 }))).toBe(1);
    expect(count(cut('l', { stopMin: 1, stopMax: 1 }))).toBe(1);
    expect(count(cut('l', { from: part(p.doc, 'l').cuts[0]!.from === 'min' ? 'max' : 'min' }))).toBe(1);
  });
  it('a part slid along its socket stays joined while it is inside the run, lifted it does not', () => {
    const move = (d: number[]) => (b: Board) => (b.id === 's' ? { ...b, position: b.position.map((x, i) => x + d[i]!) as Board['position'] } : b);
    expect(count(move([0, 0, 2]))).toBe(0);   // the tail leaves the run at one end
    expect(count(move([0, 0.5, 0]))).toBe(0);
    expect(count(move([0.5, 0, 0]))).toBe(0);
  });
  it('socket faults: too near the end, stopped at both ends, another feature', () => {
    const l = part(p.doc, 'l');
    const c = l.cuts[0]!;
    expect(socketFaults(l, { ...c, offset: 0.05 })).toContain('size');
    expect(socketFaults(l, { ...c, depth: 0.75 })).toContain('size');
    expect(socketFaults(l, { ...c, stopMin: 1, stopMax: 1 })).toEqual(['closed']);
    // A dado beside the mouth but inside the floor.
    const near: Cut = { ...c, id: 'x', undercut: undefined, offset: c.offset + c.width + 0.02, width: 0.5 };
    delete near.undercut;
    expect(socketFaults({ ...l, cuts: [c, near] }, c)).toEqual(['meets']);
    expect(socketFaults({ ...l, cuts: [c, { ...near, offset: c.offset + c.width + 0.07 }] }, c)).toEqual([]);
  });
});

describe('sliding dovetails: the tail', () => {
  const p = run(shelfDoc());
  const s = part(p.doc, 's');
  const t = builtRectTenons(s)[0]!;
  it('may run the full width only while flared; its thickness shoulders never reach 0', () => {
    expect(rectTenonFaults(s, t)).toEqual([]);
    const { flare: _f, ...plain } = t;
    expect(rectTenonFaults(s, plain)).toContain('size');
    expect(rectTenonFaults(s, { ...t, thickness: 0.75, thicknessInset: 0 })).toContain('size');
  });
  it('takes nothing else with it, and keeps a neck', () => {
    expect(rectTenonFaults(s, { ...t, ends: 'round' })).toContain('flare');
    expect(rectTenonFaults(s, { ...t, wedges: 1, wedgeDepth: 0.1, wedgeKerf: 0.06 })).toContain('flare');
    expect(rectTenonFaults(s, { ...t, pinDiameter: 0.1, pinAt: 0.1 })).toContain('flare');
    expect(rectTenonFaults(s, { ...t, flare: 1, thickness: 0.4, thicknessInset: 0.1, length: 0.25 })).toContain('flare');
  });
  it('a mirror turns the flags and keeps the slope', () => {
    expect(mirrorRectTenons(mirrorRectTenons([t], 'length'), 'length')).toEqual([t]);
    expect(mirrorRectTenons([t], 'thickness')[0]!.flare).toBe(t.flare);
  });
});

describe('sliding dovetails: drawn, checked and listed', () => {
  it('the socket keeps its slopes in the drawn edges, and its floor corners are snap points on wood', () => {
    const p = run(shelfDoc());
    const l = part(p.doc, 'l');
    const c = l.cuts[0]!;
    const g = partGeometry(l);
    const sloped = g.edges.filter(([a, b]) => ['length', 'width', 'thickness'].filter((d) => Math.abs((a as never)[d] - (b as never)[d]) > 1e-9).length === 2);
    expect(sloped).toHaveLength(4);   // each wall's line, both ends of the run
    expect(pocketCells(l).length).toBeGreaterThan(1);
    expect(cutRegion(l, c).length[1] - cutRegion(l, c).length[0]).toBeCloseTo(c.width, 12);
    expect(cutLabel(l, c)).toBe('sliding dovetail socket');
    expect(storedAsShape(l, c)).toBe(c);
    expect(refaceFromEnd(l, c, 'length')).toBeNull();
  });
  it('the cut list gives the angle once and the tail its neck and tip', () => {
    const rows = cutListRows(run(shelfDoc()).doc);
    expect(rows).toContainEqual(expect.stringMatching(/^1\/2" sliding dovetail socket, 1\/4" deep, sides undercut 14° — into the /));
    expect(rows).toContainEqual('Sliding dovetail tail 1/2" thick at the shoulder and 5/8" at the tip, 10" wide, 1/4" long, sides 14° — length includes it');
  });
  it('the part diagram opens the edge view, the tail leaning in to its neck', () => {
    const s = part(run(shelfDoc()).doc, 's');
    const v = buildDiagrams(s, createDocument('x').units).find((x) => x.face === 'width')!;
    const t = v.rectTenons!.find((x) => x.end === 'max')!;
    const [, lo, hi] = t.lines;
    expect(lo!.map(([x]) => x)).toEqual([20.25, 20.5]);
    expect(lo![0]![1]).toBeCloseTo(0.0625 + 0.25 * TAN, 12);
    expect(lo![1]![1]).toBeCloseTo(0.0625, 12);
    expect(hi![0]![1]).toBeCloseTo(0.6875 - 0.25 * TAN, 12);
    expect(hi![1]![1]).toBeCloseTo(0.6875, 12);
  });
  it('the exploded joint slides out of the open end, never off the tail', () => {
    const p = run(shelfDoc({}, 10), ['l', 's'], { ...F, stop: { side: 1, by: 0.75 } });
    const o = explodeOffsets({ ...p.doc, boards: p.doc.boards.filter((b) => b.id !== 'r') }, 1, 'joints');
    const s = o.get('s')!, l = o.get('l')!;
    expect(s[2] - l[2]).toBeLessThan(-0.5);
    expect(Math.abs(s[0] - l[0])).toBeLessThan(1e-9);
  });
  it('growing the side past the socket keeps the joint', () => {
    const p = run(shelfDoc());
    const grown = mapWorld(p.doc, (w) => w.map((b) => { if (b.id !== 'l') return b; const c = structuredClone(b); resizeEnd(c, 1, -1, 2); return c; }));
    expect(part(grown, 'l').length).toBe(26);
    expect(slidingJointsOf(worldParts(grown))).toHaveLength(2);
  });
  it('a stretch along the socket keeps it; one across its width or depth is refused', () => {
    const l = part(run(shelfDoc()).doc, 'l');
    const c = l.cuts[0]!;
    const mid = c.offset + c.width / 2;
    expect(stretchCut(l, c, 'width', [5, 5], 'max', 1)).toBe(c);
    expect(stretchCut(l, c, 'length', [mid, mid], 'max', 1)).toBe('crosses');
    expect(stretchCut(l, { ...c, from: 'min' }, 'thickness', [0.1, 0.1], 'max', 0.25)).toBe('crosses');
    expect(stretchCut(l, c, 'length', [2, 2], 'max', 1)).toEqual({ ...c, offset: c.offset + 1 });
  });
  it('Refine keeps both parts whole and says why', () => {
    const p = run(shelfDoc(), ['l', 's']);
    const kept = keptParts(p.doc);
    expect(kept.names.sort()).toEqual(['Shelf', 'l']);
    expect(keptWhy(p.doc, kept)).toEqual(['sliding dovetails', 'sliding dovetails']);
  });
});

describe('schema 90', () => {
  const p = run(shelfDoc());
  it('round-trips, and refuses a later version', () => {
    expect(CURRENT_VERSION).toBe(90);
    expect(migrateDocument(JSON.parse(JSON.stringify(p.doc)))).toEqual(p.doc);
    expect(() => migrateDocument({ ...p.doc, version: 91 })).toThrow(/newer version/);
  });
  it.each([[0], [-0.1], [1.5], ['x'], [null]])('a slope of %s drops the entry, never the key alone', (bad) => {
    const raw = JSON.parse(JSON.stringify(p.doc)) as { boards: { id: string; cuts?: { undercut: unknown }[]; rectTenons?: { flare: unknown }[] }[] };
    raw.boards.find((b) => b.id === 'l')!.cuts![0]!.undercut = bad;
    raw.boards.find((b) => b.id === 's')!.rectTenons![0]!.flare = bad;
    const d = migrateDocument(raw);
    expect(part(d, 'l').cuts).toEqual([]);
    expect(part(d, 's').rectTenons).toHaveLength(1);
  });
});
