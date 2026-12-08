// fu 905 D4: a site whose two parts already share a recognised loose pair is fixed as butt, never sent, never counted in
// the estimate, and named by its own line in place of the ruled-out one.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBoard, createDocument, flatDocument, migrateDocument } from '../../document/document';
import type { Board, Definition, FlatDocument, Mortise, RectTenon, SloydDocument } from '../../document/document';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from '../../document/looseTenonPlan';
import * as loose from '../../document/looseTenons';
import { mortiseFaults } from '../../document/mortises';
import { linkByRole } from '../../document/roleLinks';
import { alreadyLooseLine, ruledOutLine } from '../../document/ruledOutText';
import type { DominoSize } from '../../document/types';
import type { LlmClient, LlmUsage } from '../../llm/types';
import { CHARS_PER_TOKEN } from '../estimate';
import { JOINERY_OUTPUT_PER_SITE, joineryEstimateUsd, runJoinery } from '../run';
import { narrowSites } from './alreadyJoined';
import { siteMessage } from './choose';
import { featureAllowed } from './featureZones';
import { findSites } from './sites';
import type { Site } from './sites';

// The recogniser is counted only OUTSIDE the planner (fu 905 r2): `narrowSites`' own call. The pre-call trial's `looseTenonPlan`
// calls the recogniser itself; those calls are the planner's, not the narrowing's ("at most once per narrowing").
const state = vi.hoisted(() => ({ planning: 0, own: 0 }));
vi.mock('../../document/looseTenons', async (orig) => {
  const real = await orig<typeof import('../../document/looseTenons')>();
  return { ...real, looseTenonJoints: vi.fn((f: Parameters<typeof real.looseTenonJoints>[0]) => { if (state.planning === 0) state.own += 1; return real.looseTenonJoints(f); }) };
});
vi.mock('../../document/looseTenonPlan', async (orig) => {
  const real = await orig<typeof import('../../document/looseTenonPlan')>();
  return { ...real, looseTenonPlan: vi.fn((...a: Parameters<typeof real.looseTenonPlan>) => {
    state.planning += 1;
    try { return real.looseTenonPlan(...a); } finally { state.planning -= 1; }
  }) };
});
const recogniser = vi.mocked(loose.looseTenonJoints);
const planner = vi.mocked(looseTenonPlan);
beforeEach(() => { recogniser.mockClear(); planner.mockClear(); state.own = 0; });

const FIELDS = (domino: DominoSize | null = null): LooseFields =>
  ({ thickness: null, width: null, depth: null, count: null, domino, material: null, rows: null, ends: null });
const post = (id: string, name: string, x: number, z = 0) =>
  createBoard({ id, name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, z - 0.75] });
const rail = (id: string, name: string, y: number, z = 0) =>
  createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 10.5, width: 3, thickness: 0.75, position: [-5.25, y, z - 0.375] });

/** `boards` with the parts `ids` loose-tenoned by the planner (Auto), every planned joint made. */
function loosened(boards: Board[], ids: string[], joints: number, domino: DominoSize | null = null): SloydDocument {
  const base = migrateDocument({ ...createDocument('Frame'), boards }) as SloydDocument;
  const plan = looseTenonPlan(base, ids, FIELDS(domino));
  if (typeof plan === 'string') throw new Error(plan);
  expect(plan.skipped).toEqual([]);
  expect(plan.joints).toBe(joints);
  return applyLooseTenons(base, plan);
}
/** The measured probe: two posts, a rail loose-tenoned between them at y 10, a plain lower rail at y 3. */
const frame = (domino: DominoSize | null = null, extra: Board[] = []) =>
  loosened([post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10), rail('lo', 'Lower', 3), ...extra], ['pa', 'pb', 'ra'], 2, domino);

const label = (flat: FlatDocument, s: Site) => `${flat.boards[s.enter]!.name} → ${flat.boards[s.receive]!.name}`;
const idsOf = (flat: FlatDocument, sites: readonly Site[], enter: RegExp) => sites.filter((s) => enter.test(flat.boards[s.enter]!.name)).map((s) => s.id);
function narrowed(doc: SloydDocument) {
  const flat = flatDocument(doc);
  const found = findSites(flat);
  recogniser.mockClear(); planner.mockClear(); state.own = 0;
  return { flat, found, out: narrowSites(doc, flat, found) };
}

describe('narrowSites (fu 905 D4)', () => {
  it('fixes the loose rail\'s two sites as butt and reports them; the lower rail keeps its kinds', () => {
    const { flat, found, out } = narrowed(frame());
    expect(loose.looseTenonJoints(flat)).toHaveLength(2);
    const rails = idsOf(flat, found, /^Rail$/);
    expect(found.filter((s) => rails.includes(s.id)).map((s) => label(flat, s))).toEqual(['Rail → Post A', 'Rail → Post B']);
    expect(out.loose).toEqual(rails);
    for (const s of out.sites.filter((x) => rails.includes(x.id))) expect(s.allowed).toEqual(['butt']);
    expect(out.ruledOut.filter((r) => rails.includes(r.site))).toEqual([]);
    const lower = out.sites.filter((s) => flat.boards[s.enter]!.name === 'Lower');
    expect(lower).toHaveLength(2);
    for (const s of lower) expect(s.allowed).toEqual(['mortise-tenon', 'dado', 'loose-tenon', 'butt']);
    expect(out.ruledOut).toEqual([]);
  });

  it('calls the recogniser once itself (the trial\'s planner calls are its own)', () => {
    narrowed(frame());
    expect(state.own).toBe(1);
    // The lower rail's two sites offer loose-tenon, so the trial ran: one together-plan.
    expect(planner).toHaveBeenCalledTimes(1);
  });

  it('matches a pair in either order: the rail stored before the posts', () => {
    const doc = loosened([rail('ra', 'Rail', 10), rail('lo', 'Lower', 3), post('pa', 'Post A', -6), post('pb', 'Post B', 6)], ['pa', 'pb', 'ra'], 2);
    const { flat, found, out } = narrowed(doc);
    // The rail is flat part 0: every pair has the rail as `a`, and every rail site has it as `enter`.
    expect(loose.looseTenonJoints(flat).map((j) => j.a)).toEqual([0, 0]);
    const rails = idsOf(flat, found, /^Rail$/);
    expect(rails).toHaveLength(2);
    expect(out.loose).toEqual(rails);
    expect(out.ruledOut).toEqual([]);
  });

  it('the line', () => {
    expect(alreadyLooseLine('Rail', 'Post A')).toBe('Rail → Post A: left as it is — already loose-tenoned.');
  });

  it('a faulted half is not already joined: that site keeps its pre-call line (the rail, mortised, is left alone)', () => {
    // Post A's mortise made deeper than the post: it breaks out through the back, so the recogniser drops it.
    const doc = frame();
    const pa = doc.boards.find((b) => b.id === 'pa') as Board;
    const deep: Mortise = { ...pa.mortises![0]!, depth: 2 };
    expect(mortiseFaults(pa, deep).length).toBeGreaterThan(0);
    const faulted = { ...doc, boards: doc.boards.map((b) => (b.id === 'pa' ? { ...pa, mortises: [deep] } : b)) } as SloydDocument;
    const { flat, found, out } = narrowed(faulted);
    const [toA, toB] = idsOf(flat, found, /^Rail$/);
    expect(out.loose).toEqual([toB]);
    const mine = out.ruledOut.filter((r) => r.site === toA);
    const r = flat.boards.findIndex((b) => b.name === 'Rail');
    expect(mine).toEqual([{ site: toA, kind: 'mortise-tenon', part: r, leftAlone: true }, { site: toA, kind: 'dado', part: r, leftAlone: true }]);
    // The trial withholds loose-tenon too: the planner skips Rail → Post A (`Rail's length min end is already joined`: the rail's own
    // half of the pair is at that end).
    expect(out.sites.find((s) => s.id === toA)!.allowed).toEqual(['butt']);
  });

  it('a Domino pair is already joined', () => {
    const { flat, found, out } = narrowed(frame('5x30'));
    expect(out.loose).toEqual(idsOf(flat, found, /^Rail$/));
    expect(out.loose).toHaveLength(2);
    expect(out.ruledOut).toEqual([]);
  });

  it('Shape users: two frames whose rails are one Shape (the mortises stored on it)', () => {
    const doc0 = loosened([post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10), post('qa', 'Post C', -6, 20), post('qb', 'Post D', 6, 20), rail('rb', 'Rail 2', 10, 20)],
      ['pa', 'pb', 'ra', 'qa', 'qb', 'rb'], 4);
    const doc = linkByRole(doc0, new Map([['ra', 'rail'], ['rb', 'rail']]));
    expect(doc.shapes).toHaveLength(1);
    expect(doc.boards.filter((b) => b.name.startsWith('Rail')).every((b) => (b as { mortises?: unknown }).mortises === undefined)).toBe(true);
    const { flat, found, out } = narrowed(doc);
    expect(out.loose.map((id) => label(flat, found.find((s) => s.id === id)!))).toEqual(['Rail → Post A', 'Rail → Post B', 'Rail 2 → Post C', 'Rail 2 → Post D']);
    expect(out.ruledOut).toEqual([]);
  });

  it('copied placements: each placement\'s own two sites, never a rail of one with a post of another', () => {
    const one = frame();
    const def: Definition = { id: 'd', boards: one.boards, instances: [], hardware: [] };
    const doc = migrateDocument({ ...one, boards: [], definitions: [def], instances: [
      { id: 'i1', name: 'Near', definition: 'd', position: [0, 0, 0], rotation: 0 },
      { id: 'i2', name: 'Far', definition: 'd', position: [0, 0, 20], rotation: 0 },
    ] }) as SloydDocument;
    const { flat, found, out } = narrowed(doc);
    expect(loose.looseTenonJoints(flat)).toHaveLength(4);
    expect(out.loose.map((id) => label(flat, found.find((s) => s.id === id)!))).toEqual([
      'Near › Rail → Near › Post A', 'Near › Rail → Near › Post B', 'Far › Rail → Far › Post A', 'Far › Rail → Far › Post B',
    ]);
    // Every part is a definition copy (two placements): the trial withdraws loose-tenon without asking the planner (fu 905 r2 D1).
    for (const s of out.sites.filter((x) => /Lower/.test(flat.boards[x.enter]!.name))) expect(s.allowed).toEqual(['mortise-tenon', 'dado', 'butt']);
    expect(planner).not.toHaveBeenCalled();
    expect(out.ruledOut).toEqual([]);
  });

  it('a pocket meeting ANOTHER joint\'s mortise keeps today\'s ruled-out line (spec D3, precedence)', () => {
    // A plain side rail entering Post A's +Z face at the rail's height: its tenon or dado would meet Post A's mortise.
    const side = createBoard({ id: 'sd', name: 'Side', posture: 'on-edge', rotation: 90, length: 10, width: 3, thickness: 0.75, position: [-6.375, 10, 0.75] });
    const { flat, found, out } = narrowed(frame(null, [side]));
    const [s] = idsOf(flat, found, /^Side$/);
    expect(label(flat, found.find((x) => x.id === s)!)).toBe('Side → Post A');
    expect(out.loose).not.toContain(s);
    const mine = out.ruledOut.filter((r) => r.site === s);
    expect(mine.map((r) => [r.kind, flat.boards[r.part]!.name, r.feature])).toEqual([['mortise-tenon', 'Post A', 'mortises'], ['dado', 'Post A', 'mortises']]);
    expect(ruledOutLine({ enter: 'Side', receive: 'Post A', kinds: mine.map((r) => r.kind), butt: true, part: 'Post A', feature: 'mortises' }))
      .toBe("Side → Post A: left as a butt — Post A's mortises are in the way of every joint.");
  });

  it('a cut-tenoned contact makes no site (the stool shape)', () => {
    const tenon = (id: string, end: 'min' | 'max'): RectTenon =>
      ({ id, end, length: 1, width: 0.5, widthFrom: 'min', widthInset: 1.25, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.125 });
    const mA: Mortise = { id: 'ma', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 11.5, acrossFrom: 'min', inset: 0.75, long: 0.5, short: 0.5, depth: 1 + 1 / 16 };
    const tenonedRail: Board = { ...createBoard({ id: 'ra', name: 'Rail', posture: 'on-edge', rotation: 0, length: 12.5, width: 3, thickness: 0.75, position: [-6.25, 10, -0.375] }),
      rectTenons: [tenon('t0', 'min'), tenon('t1', 'max')] };
    const doc = migrateDocument({ ...createDocument('Stool'), boards: [
      { ...post('pa', 'Post A', -6), mortises: [mA] }, { ...post('pb', 'Post B', 6), mortises: [{ ...mA, id: 'mb', from: 'min' }] }, tenonedRail,
    ] }) as SloydDocument;
    const flat = flatDocument(doc);
    const r = flat.boards.findIndex((b) => b.name === 'Rail');
    expect(findSites(flat).filter((s) => s.enter === r || s.receive === r)).toEqual([]);
  });

  it('no mortise, no change: exactly featureAllowed\'s result (the trial joins every site), the recogniser never called by the narrowing', () => {
    const doc = migrateDocument({ ...createDocument('Plain'), boards: [post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10), rail('lo', 'Lower', 3)] }) as SloydDocument;
    const { flat, found, out } = narrowed(doc);
    expect(found.length).toBe(4);
    expect(out).toEqual({ ...featureAllowed(flat, found), loose: [], usesLoose: false, biscuited: [] });
    expect(out.sites).toBe(found);
    expect(state.own).toBe(0);
    expect(planner).toHaveBeenCalledTimes(1);
  });
});

describe('the estimate counts only the open sites (fu 905 D4)', () => {
  const client: LlmClient = { userTurn: (text) => ({ role: 'user', text }), estimateCostUsd: () => 0, complete: vi.fn() };
  const shapeOf = (doc: SloydDocument, sites?: readonly Site[], looseIds?: readonly number[], usesLoose?: boolean) => {
    const spy = vi.fn((u: LlmUsage) => u.inputTokens);
    joineryEstimateUsd({ ...client, estimateCostUsd: spy }, doc, sites, looseIds, usesLoose);
    return spy.mock.calls[0]?.[0];
  };

  it('the loose frame: only the lower rail\'s two sites are priced, passed or narrowed by the estimate itself', () => {
    const doc = frame();
    const { flat, out } = narrowed(doc);
    const lower = out.sites.filter((s) => flat.boards[s.enter]!.name === 'Lower');
    expect(out.usesLoose).toBe(true);
    const passed = shapeOf(doc, out.sites, out.loose, out.usesLoose)!;
    expect(passed.outputTokens).toBe(2 * JOINERY_OUTPUT_PER_SITE);
    expect(passed.inputTokens).toBe(Math.ceil(siteMessage(flat, lower, true).length / CHARS_PER_TOKEN));
    expect(shapeOf(doc)).toEqual(passed);
  });

  it('a loose site the finder offered only butt is neither priced nor sent', () => {
    // Post B made 3/16" thick across the joint with a 0.1" mortise: the pair is sound, and the raw site offers only butt.
    const doc = frame();
    const pb = doc.boards.find((b) => b.id === 'pb') as Board;
    const thin: Board = { ...pb, width: 0.1875, mortises: [{ ...pb.mortises![0]!, depth: 0.1 }] };
    const d = { ...doc, boards: doc.boards.map((b) => (b.id === 'pb' ? thin : b)) } as SloydDocument;
    const { flat, found, out } = narrowed(d);
    const toB = found.find((s) => label(flat, s) === 'Rail → Post B')!;
    expect(toB.allowed).toEqual(['loose-tenon', 'butt']);
    expect(out.loose).toContain(toB.id);
    // Lower → Post B is butt-only from the finder too, and is still sent, as before: only the loose site leaves.
    const lower = out.sites.filter((s) => flat.boards[s.enter]!.name === 'Lower');
    // The trial withholds loose-tenon at Lower → Post B (the post is too thin to mortise), so it is butt alone, as before round 2.
    expect(lower.map((s) => s.allowed)).toEqual([['mortise-tenon', 'dado', 'loose-tenon', 'butt'], ['butt']]);
    const passed = shapeOf(d, out.sites, out.loose, out.usesLoose)!;
    expect(passed.inputTokens).toBe(Math.ceil(siteMessage(flat, lower, true).length / CHARS_PER_TOKEN));
    expect(passed.outputTokens).toBe(2 * JOINERY_OUTPUT_PER_SITE);
    expect(shapeOf(d)).toEqual(passed);
  });
});

describe('runJoinery over a loose-tenoned frame (fu 905 D1, D4)', () => {
  const usage: LlmUsage = { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 };
  /** A joinery client answering mortise-tenon (1/2") at every site the LOWER rail enters that offers it, butt elsewhere. */
  const lowerTenons = (doc: SloydDocument) => {
    const flat = flatDocument(doc);
    const joints = findSites(flat).filter((s) => flat.boards[s.enter]!.name === 'Lower')
      .map((s) => (s.allowed.includes('mortise-tenon') ? { site: s.id, joint: 'mortise-tenon', tenonLength: 0.5 } : { site: s.id, joint: 'butt' }));
    const complete = vi.fn(async () => ({ json: { joints }, assistantTurn: {}, usage }));
    return { complete, client: { userTurn: (text: string) => ({ role: 'user', text }), estimateCostUsd: () => 0, complete } as unknown as LlmClient };
  };
  const firstMessage = (complete: ReturnType<typeof vi.fn>) => (complete.mock.calls[0] as unknown as [{ messages: { text: string }[] }])[0].messages[0]!.text;
  const sitesOf = (text: string) => text.slice(text.indexOf('Sites:'));
  const mortisesOf = (doc: SloydDocument) => flatDocument(doc).boards.map((b) => JSON.stringify(b.mortises));

  it('the loose rail\'s sites are not sent and get the loose line; the lower rail is joined; every mortise is unchanged', async () => {
    const doc = frame();
    const { client, complete } = lowerTenons(doc);
    const out = await runJoinery(client, doc, new AbortController().signal, () => {});
    if (!('result' in out)) throw new Error(JSON.stringify(out));
    expect(complete).toHaveBeenCalledTimes(1);
    const sites = sitesOf(firstMessage(complete));
    expect(sites).toContain('Lower → Post A — end into face');
    expect(sites).toContain('Lower → Post B — end into face');
    expect(sites).not.toMatch(/\bRail → /);
    // The document already has a recognised loose pair: the message says so, once (fu 905 r2 D3).
    expect(firstMessage(complete).split('The design already uses loose tenons.')).toHaveLength(2);
    expect(out.notes).toEqual([
      'Rail → Post A: left as it is — already loose-tenoned.',
      'Rail → Post B: left as it is — already loose-tenoned.',
    ]);
    expect(out.result.applied.filter((a) => a.joint === 'mortise-tenon')).toHaveLength(2);
    expect(mortisesOf(out.result.doc)).toEqual(mortisesOf(doc));
    const rail = (d: SloydDocument) => JSON.stringify(flatDocument(d).boards.find((b) => b.name === 'Rail'));
    expect(rail(out.result.doc)).toBe(rail(doc));
  });

  it('the thin receiver: a loose site the finder offered only butt is not sent either (the `sent` predicate\'s second clause), and gets the loose line', async () => {
    const doc = frame();
    const pb = doc.boards.find((b) => b.id === 'pb') as Board;
    const thin: Board = { ...pb, width: 0.1875, mortises: [{ ...pb.mortises![0]!, depth: 0.1 }] };
    const d = { ...doc, boards: doc.boards.map((b) => (b.id === 'pb' ? thin : b)) } as SloydDocument;
    const flat = flatDocument(d);
    expect(findSites(flat).find((s) => label(flat, s) === 'Rail → Post B')!.allowed).toEqual(['loose-tenon', 'butt']);
    const { client, complete } = lowerTenons(d);
    const out = await runJoinery(client, d, new AbortController().signal, () => {});
    if (!('result' in out)) throw new Error(JSON.stringify(out));
    const sites = sitesOf(firstMessage(complete));
    // Lower → Post B (butt-only from the finder, no loose pair) is still sent, as before; Rail → Post B is not.
    expect(sites).toContain('Lower → Post B — end into face');
    expect(sites).not.toMatch(/\bRail → /);
    expect(out.notes).toEqual([
      'Rail → Post A: left as it is — already loose-tenoned.',
      'Rail → Post B: left as it is — already loose-tenoned.',
    ]);
    expect(mortisesOf(out.result.doc)).toEqual(mortisesOf(d));
  });
  it('the notes, end to end: a faulted half\'s site reads the left-alone sentence, a real mortise collision keeps `… in the way`', async () => {
    // Post A's mortise made deeper than the post (the faulted-half case above): Rail → Post A is left butt by the pre-call
    // (the rail has two mortises), Rail → Post B is already loose-tenoned. A plain Side entering Post A at the rail's height
    // (the precedence case above) meets Post A's mortise: a COLLISION, worded as before.
    const doc = frame(null, [createBoard({ id: 'sd', name: 'Side', posture: 'on-edge', rotation: 90, length: 10, width: 3, thickness: 0.75, position: [-6.375, 10, 0.75] })]);
    const pa = doc.boards.find((b) => b.id === 'pa') as Board;
    const d = { ...doc, boards: doc.boards.map((b) => (b.id === 'pa' ? { ...pa, mortises: [{ ...pa.mortises![0]!, depth: 2 }] } : b)) } as SloydDocument;
    const { client } = lowerTenons(d);
    const out = await runJoinery(client, d, new AbortController().signal, () => {});
    if (!('result' in out)) throw new Error(JSON.stringify(out));
    expect(out.notes).toEqual([
      // The trial withholds loose-tenon at Rail → Post A (the planner: the rail's end is already joined; left butt, not sent) and
      // keeps it at Side → Post A (the planner joins it, no skip), so Side is sent, and this client answers only the lower rail.
      'Rail → Post A: left as a butt — Rail has mortises, so joinery leaves its size and place alone.',
      'Rail → Post B: left as it is — already loose-tenoned.',
      "Side → Post A: mortise and tenon and dado ruled out — Post A's mortises are in the way.",
      'Site 5 (Side → Post A: end into face): no answer; used butt.',
    ]);
  });
});
