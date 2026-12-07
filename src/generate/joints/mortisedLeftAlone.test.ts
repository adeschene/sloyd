import { describe, expect, it, vi } from 'vitest';
import { designToDocument } from '../../document/generated';
import { createBoard, createDocument, flatDocument, migrateDocument, worldParts } from '../../document/document';
import type { Board, FlatDocument, Mortise, RectTenon } from '../../document/document';
import { axisDimensions, endFacing } from '../../document/geometry';
import { fingerLayout, fingerSets, notchCuts } from '../../document/boxJoints';
import { applyDovetails, dovetailPlan } from '../../document/dovetails';
import { dovetailsOf } from '../../document/dovetailModel';
import { linkByRole } from '../../document/roleLinks';
import { mortiseFaults } from '../../document/mortises';
import { rectJointKindsNoun, rectJointedLeftAlone, rectJointedNoun } from '../../document/rectTenonText';
import { findSites } from './sites';
import type { Site } from './sites';
import { applyJoints } from './recipes';
import { featureAllowed } from './featureZones';
import { ruledOutLine } from '../../document/ruledOutText';
import type { JointChoice } from './recipes';
import { runJoinery } from '../run';
import type { LlmClient } from '../../llm/types';

/**
 * fu 905 round 1, spec D2: joinery leaves a part with a rect tenon or a mortise alone, as it does a box-jointed or dovetailed
 * one: never grown (a tenon or dado), moved (a rabbet panel, a carried rider, a half-lap) or trimmed. A pocket INTO such a
 * receiver is still cut. `applyJoints` is called directly; it never consults the whole-project refusal.
 */
type P = { name: string; at: [number, number, number]; size: [number, number, number] };
const design = (...parts: P[]) => flatDocument(designToDocument({
  name: 'T',
  parts: parts.map((p) => ({ name: p.name, material: 'oak', at: { x: p.at[0], y: p.at[1], z: p.at[2] }, size: { x: p.size[0], y: p.size[1], z: p.size[2] } })),
}).doc);
const board = (doc: FlatDocument, name: string) => worldParts(doc).find((b) => b.name === name)!;
const stored = (doc: FlatDocument, name: string) => JSON.stringify(doc.boards.find((b) => b.name === name)!);
const flat = (doc: FlatDocument, name: string) => doc.boards.find((b) => b.name === name)!;
const butt = (s: Site): JointChoice => ({ site: s.id, joint: 'butt' });
const siteOf = (doc: FlatDocument, sites: Site[], e: string, r: string) =>
  sites.find((s) => doc.boards[s.enter]!.name === e && doc.boards[s.receive]!.name === r);
const rabbetPick = (depth: number) => (s: Site): JointChoice => (s.kind === 'face-against-edge' ? { site: s.id, joint: 'rabbet', depth } : butt(s));

/** A mortise on a part's broad (thickness) face, `station` along its length: hole-like, never in the bodies. */
const broadMortise = (id: string, station: number): Mortise =>
  ({ id, face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station, acrossFrom: 'min', inset: 1, long: 1, short: 0.25, depth: 0.5 });
/** THE left-alone sentence, spelled out here (copy review fu 972), so a change to the helper's words fails these tests. */
const alone = (part: string, what: string) => `${part} has ${what}, so joinery leaves its size and place alone`;
const RT: RectTenon = { id: 'rt', end: 'max', length: 1, width: 2, widthFrom: 'min', widthInset: 0.75, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };

/** Two 1-3/4" posts, an 18" rail between them, butting both. */
const frame = () => design(
  { name: 'Post A', at: [0, 0, 0], size: [1.75, 28, 1.75] },
  { name: 'Rail', at: [1.75, 23.5, 0.5], size: [18, 3.5, 0.75] },
  { name: 'Post B', at: [19.75, 0, 0], size: [1.75, 28, 1.75] },
);

describe('joinery leaves a tenoned or mortised part\'s size and place alone (fu 905 D2)', () => {
  it('a mortised rail is not grown at an end its mortise does not touch', () => {
    const doc = frame();
    flat(doc, 'Rail').mortises = [broadMortise('m1', 9)];
    const sites = findSites(doc);
    const a = siteOf(doc, sites, 'Rail', 'Post A')!;
    const b = siteOf(doc, sites, 'Rail', 'Post B')!;
    expect([a, b].every(Boolean)).toBe(true);
    const out = applyJoints(doc, sites, sites.map((s) => (s === a || s === b ? { site: s.id, joint: 'mortise-tenon' as const, tenonLength: 1 } : butt(s))));
    expect(out.skipped).toEqual([a, b].map((s) => ({ site: s.id, reason: alone('Rail', 'a mortise') })));
    expect(out.skipped[0]!.reason).toBe('Rail has a mortise, so joinery leaves its size and place alone');
    for (const n of ['Rail', 'Post A', 'Post B']) expect(stored(out.doc, n), n).toBe(stored(doc, n));
    expect(flat(out.doc, 'Post A').cuts).toEqual([]);
    expect(flat(out.doc, 'Post B').cuts).toEqual([]);
  });

  it('a rect-tenoned part is not grown', () => {
    // The rail butts Post A at its min end; its max end, free in the air, carries the tenon.
    const doc = design(
      { name: 'Post A', at: [0, 0, 0], size: [1.75, 28, 1.75] },
      { name: 'Rail', at: [1.75, 23.5, 0.5], size: [18, 3.5, 0.75] },
    );
    const rail = flat(doc, 'Rail');
    expect(axisDimensions(rail)[0]).toBe('length');
    expect(endFacing(rail, 0, 1)).toBe('max');
    rail.rectTenons = [{ ...RT }];
    const sites = findSites(doc);
    const a = siteOf(doc, sites, 'Rail', 'Post A')!;
    expect(a).toBeDefined();
    const out = applyJoints(doc, sites, sites.map((s) => (s === a ? { site: s.id, joint: 'dado' as const, depth: 0.25 } : butt(s))));
    expect(out.skipped).toEqual([{ site: a.id, reason: alone('Rail', 'a tenon') }]);
    expect(stored(out.doc, 'Rail')).toBe(stored(doc, 'Rail'));
    expect(flat(out.doc, 'Post A').cuts).toEqual([]);
  });

  describe('a rabbet unit', () => {
    /** Case sides, a shelf butting the back, and a thin back on the sides' back edges (the rabbet fixture in `recipes.test.ts`):
     *  the back moves -z by its thickness into both sides' rabbets, which trims the shelf by 1/4". */
    const casework = () => design(
      { name: 'Left', at: [0, 0, 0], size: [0.75, 30, 11.25] },
      { name: 'Right', at: [20.75, 0, 0], size: [0.75, 30, 11.25] },
      { name: 'Shelf', at: [0.75, 12, 0], size: [20, 0.75, 11.25] },
      { name: 'Back', at: [0, 0, 11.25], size: [21.5, 30, 0.25] },
    );

    it('the plain casework: the back moves and the shelf is trimmed (the fixture reaches both branches)', () => {
      const doc = casework();
      const sites = findSites(doc);
      const out = applyJoints(doc, sites, sites.map(rabbetPick(0.375)));
      expect(out.skipped).toEqual([]);
      expect(out.moved).toEqual(['Back']);
      expect([...out.trimmed].sort()).toEqual(['Back', 'Shelf']);
    });

    it('a mortised panel is not moved into a rabbet', () => {
      const doc = casework();
      flat(doc, 'Back').mortises = [broadMortise('m1', 10)];
      const sites = findSites(doc);
      const backSites = sites.filter((s) => s.kind === 'face-against-edge' && doc.boards[s.enter]!.name === 'Back');
      expect(backSites).toHaveLength(2);
      const out = applyJoints(doc, sites, sites.map(rabbetPick(0.375)));
      expect(out.skipped).toEqual(backSites.map((s) => ({ site: s.id, reason: alone('Back', 'a mortise') })));
      expect(out.moved).toEqual([]);
      expect(out.trimmed).toEqual([]);
      for (const n of ['Left', 'Right', 'Shelf', 'Back']) expect(stored(out.doc, n), n).toBe(stored(doc, n));
    });

    it('a mortised rider or trimmed part refuses the rabbet unit', () => {
      // The trimmed part: the back plain, the shelf it would trim mortised (recipes.ts' trim branch).
      const doc = casework();
      flat(doc, 'Shelf').mortises = [broadMortise('m1', 10)];
      const sites = findSites(doc);
      const backSites = sites.filter((s) => s.kind === 'face-against-edge' && doc.boards[s.enter]!.name === 'Back');
      expect(backSites).toHaveLength(2);
      const out = applyJoints(doc, sites, sites.map(rabbetPick(0.375)));
      expect(out.skipped).toEqual(backSites.map((s) => ({ site: s.id, reason: alone('Shelf', 'a mortise') })));
      expect(out.moved).toEqual([]);
      expect(out.trimmed).toEqual([]);
      for (const n of ['Left', 'Right', 'Shelf', 'Back']) expect(stored(out.doc, n), n).toBe(stored(doc, n));
    });

    it('a mortised rider the back would carry refuses the unit, naming the rider', () => {
      // A cleat on the back's OUTSIDE face rides with it (recipes.ts' panel-or-rider branch, the rider).
      const doc = design(
        { name: 'Left', at: [0, 0, 0], size: [0.75, 30, 11.25] },
        { name: 'Right', at: [20.75, 0, 0], size: [0.75, 30, 11.25] },
        { name: 'Back', at: [0, 0, 11.25], size: [21.5, 30, 0.25] },
        { name: 'Cleat', at: [6, 10, 11.5], size: [8, 3, 0.75] },
      );
      const plain = applyJoints(doc, findSites(doc), findSites(doc).map(rabbetPick(0.375)));
      expect(plain.skipped).toEqual([]);
      expect([...plain.moved].sort()).toEqual(['Back', 'Cleat']);
      flat(doc, 'Cleat').mortises = [broadMortise('m1', 4)];
      const sites = findSites(doc);
      const backSites = sites.filter((s) => s.kind === 'face-against-edge' && doc.boards[s.enter]!.name === 'Back');
      expect(backSites).toHaveLength(2);
      const out = applyJoints(doc, sites, sites.map(rabbetPick(0.375)));
      expect(out.skipped).toEqual(backSites.map((s) => ({ site: s.id, reason: alone('Cleat', 'a mortise') })));
      expect(out.moved).toEqual([]);
      for (const n of ['Left', 'Right', 'Back', 'Cleat']) expect(stored(out.doc, n), n).toBe(stored(doc, n));
    });
  });

  it('a mortised part is not moved by a half-lap', () => {
    // Two crossing stretchers of equal thickness: E (above) would drop into R's plane.
    const doc = design(
      { name: 'R', at: [0, 0, 9], size: [20, 0.5, 3] },
      { name: 'E', at: [9, 0.5, 0], size: [2, 0.5, 20] },
    );
    const site: Site = { id: 1, kind: 'crossing', enter: 1, receive: 0, axis: 1, side: -1, allowed: ['half-lap'], stopEnds: [] };
    const plain = applyJoints(doc, [site], [{ site: 1, joint: 'half-lap' }]);
    expect(plain.skipped).toEqual([]);
    expect(plain.moved).toEqual(['E']);
    const e = flat(doc, 'E');
    e.mortises = [{ ...broadMortise('m1', 3), inset: 0.5, long: 0.5 }];
    const out = applyJoints(doc, [site], [{ site: 1, joint: 'half-lap' }]);
    expect(out.skipped).toEqual([{ site: 1, reason: alone('E', 'a mortise') }]);
    expect(out.moved).toEqual([]);
    for (const n of ['R', 'E']) expect(stored(out.doc, n), n).toBe(stored(doc, n));
  });

  it('a pocket INTO a mortised receiver away from its mortise is still cut', () => {
    const doc = design(
      { name: 'Post A', at: [0, 0, 0], size: [1.75, 28, 1.75] },
      { name: 'Rail', at: [1.75, 23.5, 0.5], size: [18, 3.5, 0.75] },
    );
    const post = flat(doc, 'Post A');
    expect(axisDimensions(post)[1]).toBe('length');
    // The rail meets the post from y 23.5 to 27; the mortise sits about 10" below, at y 12.5–13.5.
    post.mortises = [{ id: 'm1', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 12.5, acrossFrom: 'min', inset: 0.625, long: 1, short: 0.5, depth: 1 }];
    const mortises = JSON.stringify(post.mortises);
    const sites = findSites(doc);
    const a = siteOf(doc, sites, 'Rail', 'Post A')!;
    expect(a).toBeDefined();
    const out = applyJoints(doc, sites, sites.map((s) => (s === a ? { site: s.id, joint: 'mortise-tenon' as const, tenonLength: 1 } : butt(s))));
    expect(out.skipped).toEqual([]);
    expect(out.applied).toContainEqual({ site: a.id, joint: 'mortise-tenon' });
    expect(flat(out.doc, 'Post A').cuts).toHaveLength(1);
    expect(JSON.stringify(flat(out.doc, 'Post A').mortises)).toBe(mortises);
    expect(board(out.doc, 'Rail').length).toBe(19);
  });

  it('a linked mortised part (Shape) is left alone through every user', () => {
    // Two rails, each between its own pair of posts, linked as one Shape carrying the mortise.
    const post = (id: string, name: string, x: number): Board => createBoard({ id, name, posture: 'upright', length: 28, width: 1.75, thickness: 1.75, position: [x, 0, 0] });
    const rail = (id: string, name: string, x: number): Board =>
      ({ ...createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 18, width: 3.5, thickness: 0.75, position: [x + 1.75, 23.5, 0.5] }), mortises: [broadMortise('m1', 9)] });
    const base = migrateDocument({ ...createDocument('Frames'), boards: [
      post('a1', 'Post A1', 0), rail('L', 'Left rail', 0), post('b1', 'Post B1', 19.75),
      post('a2', 'Post A2', 40), rail('R', 'Right rail', 40), post('b2', 'Post B2', 59.75),
    ] });
    const linked = linkByRole(base, new Map([['L', 'rail'], ['R', 'rail']]));
    expect(linked.shapes).toHaveLength(1);
    expect(linked.boards.some((b) => 'mortises' in b)).toBe(false);
    const doc = flatDocument(linked);
    const sites = findSites(doc);
    const picks = ['Left rail', 'Right rail'].flatMap((r) => sites.filter((s) => doc.boards[s.enter]!.name === r));
    expect(picks).toHaveLength(4);
    const out = applyJoints(doc, sites, sites.map((s) => (picks.includes(s) ? { site: s.id, joint: 'mortise-tenon' as const, tenonLength: 1 } : butt(s))));
    expect(out.skipped).toEqual(picks.map((s) => ({ site: s.id, reason: alone(doc.boards[s.enter]!.name, 'a mortise') })));
    expect(new Set(out.skipped.map((s) => s.reason)).size).toBe(2);
    // `applyJoints` hands back a re-migrated flat document, which drops the `shape` key (and orders keys its own way): every
    // other field, the mortise included, is exactly as it was.
    const unlinked = ({ shape: _s, ...rest }: Board) => rest;
    for (const b of doc.boards) expect(unlinked(flat(out.doc, b.name)), b.name).toEqual(unlinked(b));
  });

  describe('box-jointed and dovetailed parts keep their own sentences', () => {
    it('a dovetailed AND mortised top: the dovetail sentence', () => {
      const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'upright', rotation: 90, length: 30, width: 11.25, thickness: 0.75, position: [x, 0, 0] });
      const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 20, width: 11.25, thickness: 0.75, position: [0.75, 29.25, 0] });
      const base = { ...createDocument('Carcass'), boards: [side('l', 'Left side', 0), side('r', 'Right side', 20.75), top] };
      const plan = dovetailPlan(base, ['l', 'r', 't'], { slope: 8, count: null, swap: false });
      if (typeof plan === 'string') throw new Error(plan);
      const done = applyDovetails(base, plan);
      const cap = createBoard({ id: 'c', name: 'Cap', posture: 'upright', rotation: 90, length: 4, width: 11.25, thickness: 0.75, position: [-0.75, 27, 0] });
      const doc = flatDocument(migrateDocument({ ...done, boards: [...done.boards, cap] }));
      const t = flat(doc, 'Top');
      expect(dovetailsOf(t).length).toBeGreaterThan(0);
      t.mortises = [broadMortise('m1', 10)];
      const sites = findSites(doc);
      const topCap = siteOf(doc, sites, 'Top', 'Cap')!;
      expect(topCap).toBeDefined();
      const out = applyJoints(doc, sites, sites.map((s) => (s === topCap ? { site: s.id, joint: 'mortise-tenon' as const, tenonLength: 0.5 } : butt(s))));
      expect(out.skipped).toEqual([{ site: topCap.id, reason: 'Top has dovetails, so joinery leaves its size and place alone' }]);
      expect(stored(out.doc, 'Top')).toBe(stored(doc, 'Top'));
    });

    it('a box-jointed AND mortised rail: the box-joint sentence', () => {
      const doc = design(
        { name: 'Leg', at: [0, 0, 0], size: [1.75, 28, 1.75] },
        { name: 'Rail', at: [1.75, 23.5, 0.5], size: [18, 3.5, 0.75] },
      );
      const rail = flat(doc, 'Rail');
      const l = fingerLayout(rail.length, 0.75)!;
      rail.cuts.push(...notchCuts(l, true, 'max', 'width', endFacing(rail, 1, 1), 'length', 0.75, Array.from({ length: l.count }, (_, i) => `n${i}`)));
      expect(fingerSets(rail)).toHaveLength(1);
      rail.mortises = [broadMortise('m1', 9)];
      const sites = findSites(doc);
      const site = siteOf(doc, sites, 'Rail', 'Leg')!;
      const out = applyJoints(doc, sites, sites.map((s) => (s === site ? { site: s.id, joint: 'mortise-tenon' as const, tenonLength: 1 } : butt(s))));
      expect(out.skipped).toEqual([{ site: site.id, reason: 'Rail has box joints, so joinery leaves its size and place alone' }]);
      expect(stored(out.doc, 'Rail')).toBe(stored(doc, 'Rail'));
    });
  });
});

describe('pre-call (fu 905 D2): featureAllowed rules out every kind that would grow or move a rect-jointed ENTERING part', () => {
  const railPost = () => design(
    { name: 'Post A', at: [0, 0, 0], size: [1.75, 28, 1.75] },
    { name: 'Rail', at: [1.75, 23.5, 0.5], size: [18, 3.5, 0.75] },
  );

  it('a rect-tenon-only entering rail: every non-butt kind ruled out, marked left alone (never a feature), the line says so', () => {
    const doc = railPost();
    flat(doc, 'Rail').rectTenons = [{ ...RT }];
    const sites = findSites(doc);
    expect(sites).toHaveLength(1);
    const kinds = sites[0]!.allowed.filter((k) => k !== 'butt' && k !== 'loose-tenon');
    expect(kinds.length).toBeGreaterThan(0);
    const rail = doc.boards.findIndex((b) => b.name === 'Rail');
    const out = featureAllowed(doc, sites);
    expect(out.sites[0]!.allowed).toEqual(['loose-tenon', 'butt']);
    expect(out.ruledOut).toEqual(kinds.map((kind) => ({ site: sites[0]!.id, kind, part: rail, leftAlone: true })));
    expect(ruledOutLine({ enter: 'Rail', receive: 'Post A', kinds: [], butt: true, leftAlone: rectJointedLeftAlone('Rail', flat(doc, 'Rail')) }))
      .toBe('Rail → Post A: left as a butt — Rail has a tenon, so joinery leaves its size and place alone.');
  });

  it('a rail with both: marked left alone too', () => {
    const doc = railPost();
    Object.assign(flat(doc, 'Rail'), { rectTenons: [{ ...RT }], mortises: [broadMortise('m1', 9)] });
    const out = featureAllowed(doc, findSites(doc));
    expect(out.ruledOut.length).toBeGreaterThan(0);
    expect(out.ruledOut.every((r) => r.leftAlone === true && r.feature === undefined)).toBe(true);
  });

  it('the MOVE kinds too: a mortised panel\'s rabbet and a mortised crossing part\'s half-lap (no trial would see either)', () => {
    // Each kind of `featureZones.ts`' GROWS_OR_MOVES_E is reached here or above: a move is not watched by any trial, so
    // without the pre-call these two would stay offered and only be skipped after the call.
    const doc = design(
      { name: 'Left', at: [0, 0, 0], size: [0.75, 30, 11.25] },
      { name: 'Right', at: [20.75, 0, 0], size: [0.75, 30, 11.25] },
      { name: 'Back', at: [0, 0, 11.25], size: [21.5, 30, 0.25] },
    );
    flat(doc, 'Back').mortises = [broadMortise('m1', 10)];
    const sites = findSites(doc);
    const back = doc.boards.findIndex((b) => b.name === 'Back');
    const rabbets = sites.filter((s) => s.enter === back && s.allowed.includes('rabbet'));
    expect(rabbets).toHaveLength(2);
    const out = featureAllowed(doc, sites);
    for (const s of rabbets) {
      expect(out.sites.find((x) => x.id === s.id)!.allowed).toEqual(['butt']);
      expect(out.ruledOut.filter((r) => r.site === s.id)).toContainEqual({ site: s.id, kind: 'rabbet', part: back, leftAlone: true });
    }
    const lap = design(
      { name: 'R', at: [0, 0, 9], size: [20, 0.5, 3] },
      { name: 'E', at: [9, 0.5, 0], size: [2, 0.5, 20] },
    );
    flat(lap, 'E').mortises = [{ ...broadMortise('m1', 3), inset: 0.5, long: 0.5 }];
    const site: Site = { id: 1, kind: 'crossing', enter: 1, receive: 0, axis: 1, side: -1, allowed: ['half-lap', 'butt'], stopEnds: [] };
    const lapOut = featureAllowed(lap, [site]);
    expect(lapOut.sites[0]!.allowed).toEqual(['butt']);
    expect(lapOut.ruledOut).toEqual([{ site: 1, kind: 'half-lap', part: 1, leftAlone: true }]);
  });

  it('a mortised RECEIVER is not pre-ruled: a post mortise away from the joint rules nothing out (the same sites back)', () => {
    const doc = railPost();
    flat(doc, 'Post A').mortises = [{ id: 'm1', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 12.5, acrossFrom: 'min', inset: 0.625, long: 1, short: 0.5, depth: 1 }];
    const sites = findSites(doc);
    const out = featureAllowed(doc, sites);
    expect(out.ruledOut).toEqual([]);
    expect(out.sites).toBe(sites);
  });

  it('a project with no rect tenon and no mortise: the same sites back, nothing ruled out', () => {
    const doc = railPost();
    const sites = findSites(doc);
    const out = featureAllowed(doc, sites);
    expect(out.sites).toBe(sites);
    expect(out.ruledOut).toEqual([]);
  });
});

describe('the left-alone words, by kind and count (copy review fu 972)', () => {
  const M = (id: string): Mortise => broadMortise(id, 9);
  const T = (id: string): RectTenon => ({ ...RT, id });
  const cases: { name: string; b: Pick<Board, 'rectTenons' | 'mortises'>; what: string; noun: string }[] = [
    { name: 'one mortise', b: { mortises: [M('m1')] }, what: 'a mortise', noun: 'mortise' },
    { name: 'two mortises', b: { mortises: [M('m1'), M('m2')] }, what: 'mortises', noun: 'mortises' },
    { name: 'one tenon', b: { rectTenons: [T('t1')] }, what: 'a tenon', noun: 'tenon' },
    { name: 'two tenons', b: { rectTenons: [T('t1'), { ...T('t2'), end: 'min' }] }, what: 'tenons', noun: 'tenons' },
    { name: 'one of each', b: { rectTenons: [T('t1')], mortises: [M('m1')] }, what: 'tenons and mortises', noun: 'tenons and mortises' },
    { name: 'two tenons and one mortise', b: { rectTenons: [T('t1'), { ...T('t2'), end: 'min' }], mortises: [M('m1')] }, what: 'tenons and mortises', noun: 'tenons and mortises' },
  ];
  for (const c of cases) {
    it(`${c.name}: \`${c.what}\``, () => {
      expect(rectJointedLeftAlone('Rail', c.b)).toBe(alone('Rail', c.what));
      expect(rectJointedNoun(c.b)).toBe(c.noun);
    });
  }

  it('a kept assembly\'s kinds are always plural', () => {
    expect(rectJointKindsNoun(true, false)).toBe('tenons');
    expect(rectJointKindsNoun(false, true)).toBe('mortises');
    expect(rectJointKindsNoun(true, true)).toBe('tenons and mortises');
  });

  it('a FAULTED tenon or mortise counts (stored is what the user has)', () => {
    // A mortise deeper than the rail is thick breaks out; it is stored, so it is counted.
    const doc = frame();
    const rail = flat(doc, 'Rail');
    rail.mortises = [{ ...broadMortise('m1', 9), depth: 2 }, broadMortise('m2', 12)];
    expect(mortiseFaults(rail, rail.mortises[0]!).length).toBeGreaterThan(0);
    expect(rectJointedLeftAlone('Rail', rail)).toBe('Rail has mortises, so joinery leaves its size and place alone');
  });

  it('through applyJoints: a rail with two mortises and one with a tenon and a mortise', () => {
    for (const [extra, what] of [[{ mortises: [broadMortise('m1', 9), broadMortise('m2', 12)] }, 'mortises'],
      [{ rectTenons: [{ ...RT }], mortises: [broadMortise('m1', 9)] }, 'tenons and mortises']] as const) {
      const doc = frame();
      Object.assign(flat(doc, 'Rail'), extra);
      const sites = findSites(doc);
      const a = siteOf(doc, sites, 'Rail', 'Post A')!;
      const out = applyJoints(doc, sites, sites.map((s) => (s === a ? { site: s.id, joint: 'mortise-tenon' as const, tenonLength: 1 } : butt(s))));
      expect(out.skipped).toEqual([{ site: a.id, reason: alone('Rail', what) }]);
    }
  });
});

describe('the pre-call\'s note is THE left-alone sentence (copy review fu 972; fu 971 (a))', () => {
  /** A client whose answer leaves every site to the defaults (all butt here): the mortised rail's site still offers loose-tenon,
   *  since the planner's trial joins it there (fu 905 r2 D1, D2: the left-alone rule never removes loose-tenon), so it is sent. */
  const answersNothing = () => ({ userTurn: (text: string) => ({ role: 'user', text }), estimateCostUsd: () => 0,
    complete: vi.fn(async () => ({ json: { joints: [] }, assistantTurn: {}, usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 } })) }) as unknown as LlmClient;
  /** A client that must never be called: the site is left butt before the call (the trial withholds loose-tenon too). */
  const never = () => ({ userTurn: (text: string) => ({ role: 'user', text }), estimateCostUsd: () => 0,
    complete: vi.fn(async () => { throw new Error('called'); }) }) as unknown as LlmClient;
  const leg = () => designToDocument({ name: 'T', parts: [
    { name: 'Leg', material: 'oak', at: { x: 0, y: 0, z: 0 }, size: { x: 1.75, y: 28, z: 1.75 } },
    { name: 'Rail', material: 'oak', at: { x: 1.75, y: 23.5, z: 0.5 }, size: { x: 18, y: 3.5, z: 0.75 } },
  ] }).doc;

  it('a rail with mortises: `Rail has mortises, …`, never `… in the way`', async () => {
    const doc = leg();
    (doc.boards.find((b) => b.name === 'Rail') as Board).mortises = [broadMortise('m1', 9), broadMortise('m2', 12)];
    const client = answersNothing();
    const out = await runJoinery(client, doc, new AbortController().signal, () => {});
    if (!('result' in out)) throw new Error(JSON.stringify(out));
    expect(client.complete).toHaveBeenCalledTimes(1);
    expect(out.notes).toEqual(['Rail → Leg: mortise and tenon and dado ruled out — Rail has mortises, so joinery leaves its size and place alone.']);
  });

  it('a box-jointed AND mortised entering rail reads the box-joint sentence before and after the call alike', async () => {
    const doc = leg();
    const rail = doc.boards.find((b) => b.name === 'Rail') as Board;
    const l = fingerLayout(rail.length, 0.75)!;
    rail.cuts.push(...notchCuts(l, true, 'max', 'width', endFacing(rail, 1, 1), 'length', 0.75, Array.from({ length: l.count }, (_, i) => `n${i}`)));
    expect(fingerSets(rail)).toHaveLength(1);
    rail.mortises = [broadMortise('m1', 9)];
    const out = await runJoinery(never(), doc, new AbortController().signal, () => {});
    if (!('result' in out)) throw new Error(JSON.stringify(out));
    expect(out.notes).toEqual(['Rail → Leg: left as a butt — Rail has box joints, so joinery leaves its size and place alone.']);
  });
});
