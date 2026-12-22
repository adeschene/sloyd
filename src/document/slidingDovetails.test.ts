import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, CURRENT_VERSION, flatDocument, migrateDocument, worldParts } from './document';
import type { Board, Cut, SloydDocument } from './types';
import { boardBodies, bodyVolume, partGeometry } from './bodies';
import { checkDesign } from './designCheck';
import { linkByRole } from './roleLinks';
import { cutLabel, cutRegion, pocketCells, stockProbe, storedAsShape, stretchCut } from './cuts';
import { builtRectTenons, mirrorRectTenons, rectTenonAt, rectTenonCorners, rectTenonFaults } from './rectTenons';
import { slidingJointsOf, slideWays, socketFaults } from './slidingJoints';
import { removeSlidingHalfPlan, removeSlidingPlan, slidingAmong, slidingDovetailPlan, type SlidingFields } from './slidingDovetails';
import { SLIDING_NO_JOINT, SLIDING_NONE_TO_REMOVE } from './slidingDovetailText';
import { mapWorld } from './treeEdit';
import { explodeOffsets } from './explode';
import { keptParts, keptWhy } from './leanKeep';
import { refaceFromEnd, resizeEnd } from './resizeEnd';
import { buildCutList } from './cutlist';
import { buildDiagrams } from './diagram';
import { boxJointPlan, fingerSets } from './boxJoints';
import { dovetailPlan } from './dovetails';
import { findTenons } from './tenons';
import { holeFaults } from './holeFaults';
import { seatSide } from './mortiseJoints';
import { mortiseFaults } from './mortises';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { woodVolume } from './weight';
import { builtTenons } from './roundTenons';
import { snapPointsFor, toWorld } from './snapPoints';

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
  it('may run the full width, as a plain tongue may (fu 1226 (b)); the thickness shoulders of both never reach 0', () => {
    expect(rectTenonFaults(s, t)).toEqual([]);
    const { flare: _f, ...plain } = t;
    expect(rectTenonFaults(s, plain)).toEqual([]);
    expect(rectTenonFaults(s, { ...plain, thickness: 0.75, thicknessInset: 0 })).toContain('size');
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

describe('sliding dovetails: what stands beside them', () => {
  const said = (doc: SloydDocument, ids = ['l', 's']) => slidingDovetailPlan(doc, ids, F, mint);
  /** The case with a top across both sides, its corners joined, and the shelf up under it. */
  const topped = (join: (doc: SloydDocument) => { parts: ReadonlyMap<string, Board> } | string, y: number) => {
    const base = shelfDoc({ position: [0.75, y, 0] });
    const doc = { ...base, boards: [...base.boards, createBoard({ id: 'top', name: 'Top', length: 21.5, width: 10, position: [0, 24, 0] })] } as SloydDocument;
    const p = join(doc);
    if (typeof p === 'string') throw new Error(p);
    return mapWorld(doc, (w) => w.map((b) => p.parts.get(b.id) ?? b));
  };
  it.each([
    ['dovetails', (d: SloydDocument) => dovetailPlan(d, ['l', 'r', 'top'], { slope: 8, count: 3, swap: false })],
    ['box joints', (d: SloydDocument) => boxJointPlan(d, ['l', 'r', 'top'], { width: 1, swap: false })],
  ])('a corner of %s in the socket\'s way refuses; clear of it, it joins', (_n, join) => {
    expect(said(topped(join, 23.4))).toMatch(/^The socket would (run into another (joint|feature) on|break out of) l/);
    expect(said(topped(join, 12))).toMatchObject({ joints: 1 });
  });
  it('a tenon on the socketed part keeps its shoulder', () => {
    const doc = mapWorld(shelfDoc({ position: [0.75, 0.6, 0] }), (w) => w.map((b) => (b.id === 'l' ? { ...b, rectTenons: [{ id: 't', end: 'min' as const, length: 1, width: 9, widthFrom: 'min' as const, widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min' as const, thicknessInset: 0.25 }] } : b)));
    expect(typeof said(doc)).toBe('string');
    expect(said(doc)).toMatch(/ l/);
  });
  it('a round tenon on the socketed part keeps its shoulder', () => {
    const doc = mapWorld(shelfDoc({ position: [0.75, 0.6, 0] }), (w) => w.map((b) => (b.id === 'l' ? { ...b, tenons: [{ id: 't', end: 'min' as const, diameter: 0.5, length: 1 }] } : b)));
    expect(builtTenons(part(doc, 'l'))).toHaveLength(1);
    expect(said(doc)).toBe('The socket would run into another joint on l.');
  });
  it('a banded front edge is no obstacle', () => {
    const base = shelfDoc();
    const doc = migrateDocument({ ...base, bandTypes: [{ id: 'bt', name: 'Tape', kind: 'tape', thickness: 0.02, lengthAllowance: 1, tapeWidth: 0.875, pricePerFoot: null }],
      boards: base.boards.map((b) => (b.id === 'l' ? { ...b, bands: [{ side: { across: 'width', from: 'min' }, type: 'bt' }, { side: { across: 'width', from: 'max' }, type: 'bt' }] } : b)) });
    expect(part(doc, 'l').bands).toHaveLength(2);
    const p = run(doc, ['l', 's']);
    expect(slidingJointsOf(worldParts(p.doc))).toHaveLength(1);
  });
  it('half a joint already elsewhere does not block a new one', () => {
    const base = shelfDoc();
    const stray = createBoard({ id: 'x', name: 'Stray', length: 24, width: 10, position: [40, 0, 0], cuts: [{ id: 'c', face: 'thickness', from: 'max', across: 'width', offset: 5, width: 0.5, depth: 0.25, stopMin: 0, stopMax: 0, undercut: 0.25 }] });
    expect(said({ ...base, boards: [...base.boards, stray] } as SloydDocument)).toMatchObject({ joints: 1 });
  });
  it('Remove follows a linked copy to its own joints, never leaving half of one', () => {
    const base = shelfDoc();
    const two = { ...base, boards: [...base.boards, { ...base.boards[2]!, id: 's2', name: 'Shelf 2', position: [0.75, 6, 0] }] } as SloydDocument;
    const p = run(linkByRole(two, new Map([['s', 'shelf'], ['s2', 'shelf']])), ['l', 'r', 's', 's2']);
    // The two shelves are one Shape: the tails off the first are off the second, whose sockets close too, though it was not chosen.
    const back = removeSlidingPlan(p.doc, ['l', 'r', 's']);
    if (typeof back === 'string') throw new Error(back);
    expect(back.joints).toBe(4);
    expect(worldParts(back.doc).flatMap((b) => [...b.cuts, ...(b.rectTenons ?? [])])).toEqual([]);
    expect(part(back.doc, 's2').length).toBeCloseTo(20, 12);
  });
  it('a row takes its whole joint and names the other parts; linked sides take both ends', () => {
    const p = run(shelfDoc());
    const c = part(p.doc, 'l').cuts[0]!, t = rectTenonAt(part(p.doc, 's'), 'max')!;
    for (const [id, feature, others, left] of [['l', c.id, ['Shelf'], 'r'], ['s', t.id, ['r'], 'l']] as const) {
      const q = removeSlidingHalfPlan(p.doc, id, feature);
      if (q === null || typeof q === 'string') throw new Error(String(q));
      expect([q.joints, q.others]).toEqual([1, others]);
      expect(slidingJointsOf(worldParts(q.doc))).toHaveLength(1);
      expect(part(q.doc, left).cuts).toHaveLength(1);
      expect(part(q.doc, 's').length).toBeCloseTo(20.25, 12);
    }
    expect(removeSlidingHalfPlan(p.doc, 'l', 'gone')).toBeNull();
    const linked = run(linkByRole(shelfDoc(), new Map([['l', 'side'], ['r', 'side']])));
    const q = removeSlidingHalfPlan(linked.doc, 'l', part(linked.doc, 'l').cuts[0]!.id);
    if (q === null || typeof q === 'string') throw new Error(String(q));
    expect([q.joints, q.others.sort()]).toEqual([2, ['Shelf', 'r']]);
    expect(part(q.doc, 's').length).toBeCloseTo(20, 12);
  });
  describe('past the tail of a part narrower than the side', () => {
    const narrow = (patch: Partial<Board>) => mapWorld(shelfDoc({}, 5), (w) => w.map((b) => (b.id === 'l' ? { ...b, ...patch } : b)));
    const c = part(run(narrow({}), ['l', 's']).doc, 'l').cuts[0]!;
    const mid = c.offset + c.width / 2;
    it('a hole or a mortise in the socket\'s way refuses, a rabbet does not', () => {
      const at = { face: 'thickness' as const, from: c.from, alongFrom: 'min' as const, along: 'length' as const, station: mid, acrossFrom: 'min' as const };
      for (const inset of [1.5, 8.5]) {
        const hole = { id: 'h', ...at, inset, diameter: 0.25, depth: 0.5, count: 1, pitch: 1 };
        const mortise = { id: 'm', ...at, inset, long: 0.4, short: 0.3, depth: 0.5 };
        const [h, m] = [said(narrow({ holes: [hole] })), said(narrow({ mortises: [mortise] }))];
        for (const x of [h, m]) expect(x).toBe('The socket would run into another feature on l — move or remove that feature first.');
      }
      const rabbet: Cut = { id: 'x', face: 'thickness', from: c.from, across: 'length', offset: 0, width: 0.5, depth: 0.375, stopMin: 0, stopMax: 0 };
      const far = { ...rabbet, offset: 9.5 };
      expect([rabbet, far].map((x) => said(narrow({ cuts: [x] }))).filter((x) => typeof x !== 'string')).not.toEqual([]);
    });
  });
  it('a narrow part lined up with one finger refuses', () => {
    const joined = topped((d) => boxJointPlan(d, ['l', 'r', 'top'], { width: 2, swap: false }), 12);
    const l = part(joined, 'l');
    const set = fingerSets(l)[0]!;
    expect(set).toBeDefined();
    const notches = l.cuts.map((x) => [x.offset, x.offset + x.width]);
    // A strip a finger wide, butting the side's outer face at the fingers, standing where the wood is.
    const free = [0, 2, 4, 6, 8].filter((z) => !notches.some(([a, b]) => a! < z + 1.9 && b! > z + 0.1));
    expect(free.length).toBeGreaterThan(0);
    for (const z of free) {
      const doc = mapWorld(joined, (w) => w.map((b) => (b.id === 's' ? { ...b, width: 1.5, position: [-20, 24, z + 0.25] as Board['position'] } : b)));
      expect(said(doc)).toBe('The socket would run into another joint on l.');
    }
  });
});

describe('sliding dovetails: the recogniser, one rule at a time (spec S4)', () => {
  const p = run(shelfDoc(), ['l', 's']);
  const [l, s] = [part(p.doc, 'l'), part(p.doc, 's')];
  const at = (b: Board, d: number[]): Board => ({ ...b, position: b.position.map((x, i) => x + d[i]!) as Board['position'] });
  it('a leaning part seats nothing', () => {
    expect(slidingJointsOf([l, s])).toHaveLength(1);
    // So little that every distance is still within tolerance: only the rule itself tells.
    expect(slidingJointsOf([l, { ...s, swing: 1e-6 }])).toEqual([]);
    expect(slidingJointsOf([{ ...l, lean: { x: 1e-6, z: 0, face: 'width' } }, s])).toEqual([]);
  });
  it('a tail out of either end of the run is not seated', () => {
    expect(slidingJointsOf([l, at(s, [0, 0, -1])])).toEqual([]);
    expect(slidingJointsOf([l, at(s, [0, 0, 1])])).toEqual([]);
  });
  it('a narrow tail turned a quarter in the mouth is not seated', () => {
    const c = l.cuts[0]!;
    const t = { ...rectTenonAt(s, 'min')!, width: c.width, widthFrom: 'min' as const, widthInset: 1 };
    // On edge: its thickness along the run, its neck flush with the end the run is measured from, its width just filling the mouth.
    const turned: Board = { ...s, posture: 'on-edge', rotation: 0, rectTenons: [t], position: [s.position[0], 0, 0] };
    const corner = rectTenonCorners(turned, t).slice(0, 4).map((p) => toWorld(turned, { length: p[0]!, width: p[1]!, thickness: p[2]! }));
    const mouth = toWorld(l, { length: c.offset, width: 0, thickness: 0 })[1];
    const seat = at(turned, [0, mouth - Math.min(...corner.map((p) => p[1])), 0 - Math.min(...corner.map((p) => p[2]))]);
    expect(builtRectTenons(seat)).toHaveLength(1);
    expect(slidingJointsOf([l, seat])).toEqual([]);
  });
  it('a tail pointing away from the socket is not seated', () => {
    const r = part(run(shelfDoc(), ['r', 's']).doc, 's');
    const tail = builtRectTenons(r)[0]!;
    expect(tail.end).toBe('max');
    // Its shoulder on the left side's inner face, its tip out in the room.
    const off = 0.75 - (r.position[0] + r.length - tail.length);
    expect(slidingJointsOf([l, at(r, [off, 0, 0])])).toEqual([]);
  });
});

describe('sliding dovetails: the socket is no other joint, and its flare is air (spec S2, S3, S7)', () => {
  const l = part(run(shelfDoc(), ['l', 's']).doc, 'l');
  const c = l.cuts[0]!;
  const by = c.undercut! * c.depth;
  const plain = ({ undercut: _u, ...x }: Cut): Cut => x;
  it('never re-written the other way round', () => {
    // A mouth wider than the run is long: a plain cut like it is stored the other way.
    const b = createBoard({ length: 24, width: 1, cuts: [{ ...c, offset: 0, width: 24, depth: 0.25, stopMin: 0, stopMax: 0.5 }] });
    const wide = b.cuts[0]!;
    expect(storedAsShape({ ...b, cuts: [plain(wide)] }, plain(wide)).across).toBe('length');
    expect(storedAsShape(b, wide)).toBe(wide);
  });
  it('the flare is air to a snap, and the floor corners are the wide ones', () => {
    const floor = c.from === 'min' ? c.depth : l.thickness - c.depth;
    const near = c.from === 'min' ? c.depth - 0.01 : l.thickness - c.depth + 0.01;
    const at = { length: c.offset - by / 2, width: 5, thickness: near };
    expect(stockProbe(l)(at)).toBe(false);
    expect(stockProbe({ ...l, cuts: [plain(c)] })(at)).toBe(true);
    const has = (length: number) => { const w = toWorld(l, { length, width: 0, thickness: floor }); return snapPointsFor(l).some((x) => x.at.every((v, i) => Math.abs(v - w[i]!) < 1e-9)); };
    expect(has(c.offset - by)).toBe(true);
    expect(has(c.offset + c.width + by)).toBe(true);
    expect(has(c.offset)).toBe(false);
  });
  it('a tail never seats in a mortise its own size', () => {
    const s = part(run(shelfDoc(), ['l', 's']).doc, 's');
    const t = builtRectTenons(s)[0]!;
    const { flare: _f, ...square } = { ...t, width: 9, widthInset: 0.5 };
    const mid = 12.375;
    const bare = { ...l, cuts: [], mortises: [{ id: 'm', face: 'thickness' as const, from: c.from, along: 'length' as const, alongFrom: 'min' as const, station: mid, acrossFrom: 'min' as const, inset: 5, long: t.thickness, short: 9, depth: 0.25 }] };
    const m = bare.mortises[0]!;
    const cross = { ...m, along: 'width' as const, station: 5, inset: mid, long: 9, short: t.thickness };
    const seats = (x: typeof t) => seatSide({ ...s, rectTenons: [x] }, x, { ...bare, mortises: [cross] }, cross);
    expect(seats(square)).toBe('mouth');
    expect(seats({ ...square, flare: t.flare! })).toBeNull();
  });
  it('is not a finger notch or a tenon\'s shoulder', () => {
    const notch = (id: string, offset: number): Cut => ({ id, face: 'length', from: 'max', across: 'thickness', offset, width: 1, depth: 0.75, stopMin: 0, stopMax: 0 });
    const fingers = createBoard({ length: 12, width: 5, cuts: [notch('a', 1), notch('b', 3)] });
    expect(fingerSets(fingers)).toHaveLength(1);
    expect(fingerSets({ ...fingers, cuts: fingers.cuts.map((x) => ({ ...x, undercut: 0.1 })) })).toEqual([]);
    const cheek = (id: string, from: 'min' | 'max'): Cut => ({ id, face: 'thickness', from, across: 'width', offset: 0, width: 1, depth: 0.25, stopMin: 0, stopMax: 0 });
    const tenon = createBoard({ length: 12, width: 5, cuts: [cheek('a', 'min'), cheek('b', 'max')] });
    expect(findTenons(tenon)).toHaveLength(1);
    expect(findTenons({ ...tenon, cuts: tenon.cuts.map((x) => ({ ...x, undercut: 0.1 })) })).toEqual([]);
  });
  it('so are a mortise and a face biscuit slot, and the wood weighed is the wood left', () => {
    const { cuts: _c, ...rest } = l;
    const [square, sloped] = [{ ...rest, cuts: [plain(c)] }, { ...rest, cuts: [c] }];
    const m = { id: 'm', face: 'width' as const, from: 'min' as const, along: 'length' as const, alongFrom: 'min' as const, station: c.offset - 0.155, acrossFrom: c.from, inset: c.depth - 0.06, long: 0.3, short: 0.1, depth: 1 };
    expect(mortiseFaults({ ...square, mortises: [m] }, m)).toEqual([]);
    expect(mortiseFaults({ ...sloped, mortises: [m] }, m)).not.toEqual([]);
    const slot = { id: 's', face: 'width' as const, from: 'min' as const, along: 'length' as const, alongFrom: 'min' as const, station: c.offset - 2.605, long: 2.586119752840296, acrossFrom: c.from, inset: 0.05, short: 4 / 25.4, depth: 0.48425196850393704, biscuit: '20' as const };
    expect(biscuitSlotFaults({ ...square, biscuitSlots: [slot] }, slot)).toEqual([]);
    expect(biscuitSlotFaults({ ...sloped, biscuitSlots: [slot] }, slot)).not.toEqual([]);
    const lost = 2 * 0.5 * by * c.depth * l.width;
    expect(volume(square) - volume(sloped)).toBeCloseTo(lost, 9);
    expect(woodVolume(square) - woodVolume(sloped)).toBeCloseTo(lost, 9);
  });
  it('a hole into the flare is a fault though it clears the mouth', () => {
    const r = 0.05;
    const row = { id: 'h', face: 'width' as const, from: 'min' as const, diameter: 2 * r, depth: 1, along: 'length' as const, alongFrom: 'min' as const, station: c.offset - r - 0.005, count: 1, pitch: 1,
      acrossFrom: c.from, inset: c.depth - 0.06 };
    const { cuts: _c, ...rest } = l;
    expect(holeFaults({ ...rest, cuts: [plain(c)], holes: [row] }, row)).toEqual([]);
    expect(holeFaults({ ...l, holes: [row] }, row)).not.toEqual([]);
  });
});

describe('schema 90', () => {
  const p = run(shelfDoc());
  it('round-trips, and refuses a later version', () => {
    expect(CURRENT_VERSION).toBe(93);
    expect(migrateDocument(JSON.parse(JSON.stringify(p.doc)))).toEqual(p.doc);
    expect(() => migrateDocument({ ...p.doc, version: 94 })).toThrow(/newer version/);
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
