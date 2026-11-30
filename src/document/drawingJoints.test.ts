import { describe, expect, it } from 'vitest';
import { FRONT, ISO, SIDE, TOP, drawView, type Seg2 } from './drawing';
import { boxJointedDrawer, dovetailedDrawer } from './jointCalloutFixtures';
import { createBoard, createDocument } from './document';
import { applyDovetails, dovetailPlan, dovetailTagZone, dovetailZone, type DovetailOptions } from './dovetails';
import { worldParts } from './tree';
import { dovetailsOf } from './dovetailModel';
import { fingerSets } from './boxJoints';
import { planFingerSets } from './fingerCornerKeys';
import { unevenBoxDrawer } from './boxJointsUnevenFixtures';
import { toWorld } from './snapPoints';
import type { Board } from './types';

// Joint callouts spec §5: each joint's own segments carry its own tag, in the one hidden-line pass.
const all = (d: ReturnType<typeof drawView>) => [...d.visible, ...d.hidden];
const VIEWS = [FRONT, SIDE, TOP, ISO];

describe('drawView: dovetails are tagged as themselves (joint callouts spec §5)', () => {
  it.each([
    ['through', {}],
    ['half-blind', { joint: 'half-blind' as const, lap: 0.25 }],
  ])('a %s dovetailed drawer: every dovetail view-curve edge carries its dovetail\'s tag, none a curve tag', (_n, opts) => {
    const parts = worldParts(dovetailedDrawer(opts));
    const segs = VIEWS.flatMap((v) => all(drawView(parts, v)));
    for (const s of segs) expect(s.feature ?? '', `${s.part} ${s.a} → ${s.b}`).not.toMatch(/:curve:dovetail\//);
    for (const id of ['f', 'b', 'l', 'r']) {
      const ds = dovetailsOf(parts.find((b) => b.id === id)!);
      expect(ds.length, id).toBeGreaterThan(0);
      for (const d of ds) expect(segs.some((s) => s.feature === `${id}:dovetail:${d.id}`), `${id}:dovetail:${d.id}`).toBe(true);
    }
  });
});

describe('drawView: box joints are tagged by their finger zone (joint callouts spec §5)', () => {
  /** The zone of a set at a LENGTH end of `b`, projected into FRONT: its x and y range. */
  const zoneRange = (b: Board, end: 'min' | 'max', depth: number) => {
    const lo = end === 'max' ? b.length - depth : 0;
    const hi = end === 'max' ? b.length : depth;
    const corners = [lo, hi].flatMap((u) => [0, b.width].flatMap((w) => [0, b.thickness].map((t) =>
      toWorld(b, { length: u, width: w, thickness: t }))));
    const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
    return { x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)] };
  };
  const inside = (r: { x: number[]; y: number[] }, p: readonly number[]) =>
    p[0]! >= r.x[0]! - 1e-9 && p[0]! <= r.x[1]! + 1e-9 && p[1]! >= r.y[0]! - 1e-9 && p[1]! <= r.y[1]! + 1e-9;

  it('front: the Front\'s in-zone edges carry its set\'s tag; a long edge crossing the zone carries none', () => {
    const parts = worldParts(boxJointedDrawer());
    const f = parts.find((b) => b.id === 'f')!;
    const sets = fingerSets(f);
    expect(sets.map((st) => st.dim)).toEqual(['length', 'length']);
    const segs = all(drawView(parts, FRONT)).filter((s) => s.part === 'f');
    const ranges = sets.map((st) => zoneRange(f, st.end, st.depth));
    sets.forEach((st, i) => {
      const tagged = segs.filter((s) => s.feature === `f:box:${st.dim}-${st.end}`);
      expect(tagged.length, `${st.dim}-${st.end}`).toBeGreaterThan(0);
      for (const s of tagged) expect(inside(ranges[i]!, s.a) && inside(ranges[i]!, s.b), `${s.a} → ${s.b}`).toBe(true);
      // And the converse: every Front segment wholly in the zone is the joint's — its own notches included (a finger set's
      // cuts are never "another cut", final review #1).
      for (const s of segs.filter((x) => inside(ranges[i]!, x.a) && inside(ranges[i]!, x.b))) expect(s.feature, `${s.a} → ${s.b}`).toBe(`f:box:${st.dim}-${st.end}`);
    });
    const crossing = segs.filter((s: Seg2) => ranges.every((r) => !inside(r, s.a) || !inside(r, s.b)));
    expect(crossing.length).toBeGreaterThan(0);
    expect(crossing.some((s) => !('feature' in s))).toBe(true);
  });

  // Final review #1: a drawer-bottom groove through the joint's end (inv 62's `cutRunsThrough`; inv 61 refuses nothing there)
  // is the groove's, never the joint's. A 1/4" groove, 1/4" deep, 1/2" up from the bottom edge, along the side's whole length.
  const GROOVE = { id: 'g', face: 'thickness' as const, from: 'max' as const, across: 'length' as const, offset: 0.5, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
  it.each([
    ['box-jointed', () => boxJointedDrawer(), ':box:'],
    ['dovetailed', () => dovetailedDrawer(), ':dovetail:'],
  ] as const)('a groove through a %s end keeps no joint tag', (_n, make, kind) => {
    const doc = make();
    const grooved = { ...doc, boards: doc.boards.map((b) => (b.id !== 'l' ? b : { ...b, cuts: [...(b as Board).cuts, GROOVE] })) };
    const l = worldParts(grooved).find((b) => b.id === 'l')!;
    // The groove's region in world, by its stored numbers (thickness max face, `offset` along width).
    const corners = [l.thickness - 0.25, l.thickness].flatMap((t) => [0.5, 0.75].flatMap((w) => [0, l.length].map((u) =>
      toWorld(l, { length: u, width: w, thickness: t }))));
    // FRONT only: it looks along the side's length, so the groove's section is a rectangle no other edge of the side lies in;
    // SIDE collapses the thickness, where the fingers' inside-face edges share the groove's heights.
    for (const view of [FRONT]) {
      const P = (c: readonly number[]) => [c[0] * view.right[0] + c[1] * view.right[1] + c[2] * view.right[2], c[0] * view.up[0] + c[1] * view.up[1] + c[2] * view.up[2]];
      const pc = corners.map(P);
      const r = { x: [Math.min(...pc.map((c) => c[0]!)), Math.max(...pc.map((c) => c[0]!))], y: [Math.min(...pc.map((c) => c[1]!)), Math.max(...pc.map((c) => c[1]!))] };
      const segs = all(drawView(worldParts(grooved), view)).filter((s) => s.part === 'l');
      const onGroove = segs.filter((s) => inside(r, s.a) && inside(r, s.b));
      expect(onGroove.length, view.title).toBeGreaterThan(0);
      for (const s of onGroove) expect(s.feature ?? '', `${view.title} ${s.a} → ${s.b}`).not.toContain(kind);
      // The joint is still tagged on this part.
      expect(segs.some((s) => s.feature?.includes(kind)), view.title).toBe(true);
    }
  });
});

describe('drawView: an uneven corner tags only the joint, never the plain wood (uneven corners spec §3.6; fu 485)', () => {
  /** `dovetailedDrawer`'s drawer (copied: 6" sides, 1/2" sides, 3/4" Front/Back, 3 tails at 1:8) with the Front `up` taller
   *  above the sides (on edge, its width up world Y). */
  const H = 6;
  const unevenDrawer = (up: number, opts: Partial<DovetailOptions> = {}) => {
    const tS = 0.5, tFB = 0.75, iw = 12, id = 16;
    const fb = (i: string, name: string, z: number, w: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 0, length: iw, width: w, thickness: tFB, position: [tS, 0, z] });
    const side = (i: string, name: string, x: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: H, thickness: tS, position: [x, 0, 0] });
    const doc = { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0, H + up), fb('b', 'Back', id + tFB, H), side('l', 'Side left', 0), side('r', 'Side right', iw + tS)] };
    const plan = dovetailPlan(doc, ['f', 'b', 'l', 'r'], { slope: 8, count: 3, swap: false, ...opts });
    if (typeof plan === 'string') throw new Error(plan);
    return applyDovetails(doc, plan);
  };

  it.each([
    ['through', {}],
    ['half-blind', { joint: 'half-blind' as const, lap: 0.25 }],
    ['lipped', { joint: 'lipped' as const, lap: 0.25, lip: 0.25 }],
  ])('%s: on the 1" taller Front, no edge reaching past the sides\' 6" carries the dovetail tag; the joint\'s edges still do', (_n, opts) => {
    const parts = worldParts(unevenDrawer(1, opts));
    const f = parts.find((b) => b.id === 'f')!;
    expect(dovetailsOf(f).map((d) => d.plainMax)).toEqual([1, 1]);
    // FRONT and SIDE look level: a segment's second coordinate is world Y.
    for (const view of [FRONT, SIDE]) {
      const segs = all(drawView(parts, view)).filter((s) => s.part === 'f');
      const past = segs.filter((s) => Math.max(s.a[1]!, s.b[1]!) > H + 1e-6);
      expect(past.length, view.title).toBeGreaterThan(0);
      for (const s of past) expect(s.feature ?? '', `${view.title} ${s.a} → ${s.b}`).not.toContain(':dovetail:');
      for (const d of dovetailsOf(f)) expect(segs.some((s) => s.feature === `f:dovetail:${d.id}`), `${view.title} ${d.id}`).toBe(true);
    }
  });

  it('every even fixture\'s tag zone IS its refusal zone (so every even tag is as before), J lips included', () => {
    for (const opts of [
      {}, { joint: 'half-blind' as const, lap: 0.25 }, { joint: 'lipped' as const, lap: 0.25, lip: 0.25 },
      { joint: 'lipped' as const, lap: 0.25, lip: 0.25, lipEdges: 'ends-top' as const }, { joint: 'lipped' as const, lap: 0.25, lip: 0.25, lipEdges: 'all' as const },
    ]) {
      for (const b of worldParts(dovetailedDrawer(opts))) {
        for (const d of dovetailsOf(b)) expect(dovetailTagZone(b, d), `${JSON.stringify(opts)} ${b.id} ${d.id}`).toEqual(dovetailZone(b, d));
      }
    }
  });

  it('an uneven entry\'s tag zone is its refusal zone narrowed on J to the shared span; the refusal zone stays whole', () => {
    const f = worldParts(unevenDrawer(1)).find((b) => b.id === 'f')!;
    for (const d of dovetailsOf(f)) {
      const z = dovetailZone(f, d);
      expect(z.width).toEqual([0, H + 1]);
      expect(dovetailTagZone(f, d)).toEqual({ ...z, width: [0, H] });
    }
  });
});

// Uneven corners (spec §4.4): the zone of a set with a span is narrowed to it on J, so the plain wood past the joint is never
// tagged as the joint. The Front stands 1/2" below and above its sides (world Y -1/2 to 5 3/4; the joint, y 0 to 5 1/4).
describe('drawView: an uneven Front\'s plain bands carry no box tag (uneven corners spec §4.4)', () => {
  it('front: every box-tagged edge lies in the joint\'s y range, and the edges that run into the plain bands carry none', () => {
    const parts = worldParts(unevenBoxDrawer());
    const f = parts.find((b) => b.id === 'f')!;
    const sets = fingerSets(f);
    expect(sets.map((s) => s.span)).toEqual([[0.5, 5.75], [0.5, 5.75]]);
    const segs = all(drawView(parts, FRONT)).filter((s) => s.part === 'f');
    const tagged = segs.filter((s) => (s.feature ?? '').startsWith('f:box:'));
    expect(tagged.length).toBeGreaterThan(0);
    for (const s of tagged) {
      expect(Math.min(s.a[1], s.b[1]), `${s.a} → ${s.b}`).toBeGreaterThanOrEqual(-1e-9);
      expect(Math.max(s.a[1], s.b[1]), `${s.a} → ${s.b}`).toBeLessThanOrEqual(5.25 + 1e-9);
    }
    // The plain band below (y -1/2 to 0) and above (5 1/4 to 5 3/4): its edges exist, and none is the joint's.
    const inBand = segs.filter((s) => Math.max(s.a[1], s.b[1]) <= 1e-9 && Math.min(s.a[1], s.b[1]) < -1e-9
      || Math.min(s.a[1], s.b[1]) >= 5.25 - 1e-9 && Math.max(s.a[1], s.b[1]) > 5.25 + 1e-9);
    expect(inBand.length).toBeGreaterThan(0);
    for (const s of inBand) expect(s.feature ?? '', `${s.a} → ${s.b}`).not.toMatch(/:box:/);
  });
});

// Uneven corners PR-3: the tag zones follow the printed-set lookup (the front's whole joint is the sides' 5 1/4").
describe('drawView: the tag zones follow the printed-set lookup (fu 869, PR-3)', () => {
  const D = () => unevenBoxDrawer({ below: 0, above: 0.5 });
  it('drawer D\'s front: no edge above y 5.25 carries a box tag, the edges below do', () => {
    const doc = D();
    const parts = worldParts(doc);
    const segs = all(drawView(parts, FRONT, undefined, { fingerSetOf: planFingerSets(doc, null) })).filter((s) => s.part === 'f');
    const tagged = (s: Seg2) => (s.feature ?? '').startsWith('f:box:');
    const above = segs.filter((s) => Math.min(s.a[1], s.b[1]) >= 5.25 - 1e-9 && Math.max(s.a[1], s.b[1]) > 5.25 + 1e-9);
    expect(above.length).toBeGreaterThan(0);
    for (const s of above) expect(s.feature ?? '', `${s.a} → ${s.b}`).not.toMatch(/:box:/);
    expect(segs.filter((s) => Math.max(s.a[1], s.b[1]) <= 5.25 + 1e-9).some(tagged)).toBe(true);
  });
  it('drawer D\'s sides: their box tags are identical with and without the lookup (pass-1 reading)', () => {
    const doc = D();
    const parts = worldParts(doc);
    const get = planFingerSets(doc, null);
    for (const view of VIEWS) {
      const tags = (d: ReturnType<typeof drawView>) => all(d).filter((s) => s.part === 'l' || s.part === 'r').map((s) => [s.part, s.feature ?? '']);
      const withLookup = tags(drawView(parts, view, undefined, { fingerSetOf: get }));
      expect(withLookup.some(([, t]) => /:box:/.test(t!))).toBe(true);
      expect(withLookup).toEqual(tags(drawView(parts, view)));
    }
  });
  it.each([['the even drawer', () => unevenBoxDrawer({ below: 0, above: 0 })], ['drawer B', () => unevenBoxDrawer()]])(
    '%s: drawView is the same with and without the lookup', (_n, make) => {
      const doc = make();
      const parts = worldParts(doc);
      for (const view of VIEWS) {
        expect(drawView(parts, view, undefined, { fingerSetOf: planFingerSets(doc, null) })).toEqual(drawView(parts, view));
      }
    });
});
