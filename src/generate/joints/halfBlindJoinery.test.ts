// fu 501's half-blind residue: half-blind dovetails as a joinery choice. A second dovetail kind (D1), offered by the same corner
// trial, which records the pin part as `lapIn` so the site says where the lap goes (D2, D3); built after the through dovetails (D4).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBoard, createDocument, flatDocument, migrateDocument } from '../../document/document';
import type { Board, SloydDocument } from '../../document/document';
import { applyDovetails, dovetailPlan } from '../../document/dovetails';
import { dovetailsOf } from '../../document/dovetailModel';
import { worldParts } from '../../document/tree';
import type { LlmClient, LlmResult } from '../../llm/types';
import { runJoinery } from '../run';
import { narrowSites } from './alreadyJoined';
import { JOINERY_PROMPT, jointsRepairMessage, siteMessage } from './choose';
import { findSites } from './sites';

const state = vi.hoisted(() => ({ refuse: null as null | ((ids: readonly string[], joint: string | undefined) => string | null) }));
vi.mock('../../document/dovetails', async (orig) => {
  const real = await orig<typeof import('../../document/dovetails')>();
  return { ...real, dovetailPlan: vi.fn((...a: Parameters<typeof real.dovetailPlan>) => state.refuse?.(a[1], a[2].joint) ?? real.dovetailPlan(...a)) };
});
const planner = vi.mocked(dovetailPlan);
beforeEach(() => { planner.mockClear(); state.refuse = null; });

const T = 0.5, H = 4, IW = 12, ID = 16;
const fb = (id: string, name: string, z: number, t = T) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: IW, width: H, thickness: t, position: [T, 0, z] });
const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: ID + 2 * T, width: H, thickness: T, position: [x, 0, 0] });
const docOf = (boards: Board[]) => migrateDocument({ ...createDocument('Drawer'), boards }) as SloydDocument;
const drawer = (tf = T) => docOf([fb('f', 'Front', 0, tf), fb('b', 'Back', ID + tf), side('l', 'Left', 0), side('r', 'Right', IW + T)]);
const label = (doc: SloydDocument, s: { enter: number; receive: number }) => {
  const flat = flatDocument(doc);
  return `${flat.boards[s.enter]!.name} → ${flat.boards[s.receive]!.name}`;
};
const usage = { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 };
const client = (...answers: unknown[]): LlmClient => {
  let i = 0;
  return {
    complete: vi.fn(async (): Promise<LlmResult> => ({ json: answers[Math.min(i++, answers.length - 1)], assistantTurn: { n: i }, usage })),
    userTurn: (t) => t,
    estimateCostUsd: () => 0.01,
  };
};
const answering = (doc: SloydDocument, joint: (l: string) => string | null) =>
  client({ joints: findSites(flatDocument(doc)).map((s) => ({ site: s.id, joint: joint(label(doc, s)) ?? 'butt' })) });
const run = (c: LlmClient, doc: SloydDocument) => runJoinery(c, doc, new AbortController().signal, () => {});
/** Each part's dovetails as [role, lap], by name. */
const lapsOf = (doc: SloydDocument) => Object.fromEntries(worldParts(doc).map((b) => [b.name, dovetailsOf(b).map((d) => [d.role, d.lap ?? null])]));
const bySite = (a: readonly { site: number; joint: string }[]) => [...a].sort((x, y) => x.site - y.site).map((x) => x.joint);
/** Sides between a front and back that run the full width: the sides (Z) enter and still take the tails. */
const wideFront = () => {
  const wide = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: IW + 2 * T, width: H, thickness: T, position: [0, 0, z] });
  const inner = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: ID, width: H, thickness: T, position: [x, 0, T] });
  return docOf([wide('f', 'Front', 0), wide('b', 'Back', ID + T), inner('l', 'Left', 0), inner('r', 'Right', IW + T)]);
};
const ALL = ['Front → Left', 'Front → Right', 'Back → Left', 'Back → Right'];
const FRONT_HB_BACK_THROUGH = (l: string) => (l.startsWith('Front') ? 'half-blind-dovetail' : 'dovetail');

describe('the trial adds half-blind-dovetail and names the lap\'s part (D2, D3)', () => {
  it('a drawer offers it at all four corners after dovetail, the lap in the front or back (the sides take the tails)', () => {
    const doc = drawer();
    const flat = flatDocument(doc);
    const out = narrowSites(doc, flat, findSites(flat));
    expect(out.sites.map((s) => [label(doc, s), s.allowed.slice(-3), flat.boards[s.lapIn!]!.name]))
      .toEqual(ALL.map((l) => [l, ['dovetail', 'half-blind-dovetail', 'butt'], l.split(' → ')[0]]));
    const msg = siteMessage(flat, out.sites);
    expect(msg).toContain('box-joint, dovetail, half-blind-dovetail (lap in Front), butt.');
    expect(msg).toContain('half-blind-dovetail (lap in Back), butt.');
    // The half-blind trial's one together plan, with joinery's half-blind options (D1).
    expect(planner.mock.calls.map((c) => c[2])).toEqual([
      { slope: 8, count: null, swap: false, joint: 'through' },
      { slope: 8, count: null, swap: false, joint: 'half-blind', lap: null },
    ]);
  });

  it('a site the half-blind planner refuses is not offered it, and carries no lapIn (byte for byte as before)', () => {
    state.refuse = (_ids, joint) => (joint === 'half-blind' ? 'The lap does not fit.' : null);
    const doc = drawer();
    const flat = flatDocument(doc);
    const out = narrowSites(doc, flat, findSites(flat));
    expect(out.sites.every((s) => !s.allowed.includes('half-blind-dovetail') && !('lapIn' in s))).toBe(true);
    expect(out.sites.every((s) => s.allowed.includes('dovetail'))).toBe(true);
  });

  it('planned ALONE (the together plan refuses), each offered site still names its lap\'s part', () => {
    state.refuse = (ids, joint) => (joint === 'half-blind' && ids.length > 2 ? 'Together refused.' : null);
    for (const doc of [drawer(), wideFront()]) {
      const flat = flatDocument(doc);
      const out = narrowSites(doc, flat, findSites(flat)).sites;
      expect(out.filter((s) => s.allowed.includes('half-blind-dovetail'))).toHaveLength(4);
      // The lap is always in the front or back, whichever part enters.
      expect(out.map((s) => flat.boards[s.lapIn!]!.name)).toEqual(out.map((s) => [s.enter, s.receive].map((i) => flat.boards[i]!.name).find((nm) => nm === 'Front' || nm === 'Back')));
    }
  });

  it('a site where the corner\'s tails part is the ENTERING part names the receiving part as the lap\'s', () => {
    const doc = wideFront();
    const flat = flatDocument(doc);
    const out = narrowSites(doc, flat, findSites(flat)).sites.filter((s) => s.allowed.includes('half-blind-dovetail'));
    expect(out.length).toBe(4);
    // The sides enter and take the tails, so the lap is in the RECEIVING part, the front or the back.
    expect(out.map((s) => flat.boards[s.enter]!.name).sort()).toEqual(['Left', 'Left', 'Right', 'Right']);
    expect(out.every((s) => s.lapIn === s.receive)).toBe(true);
  });
});

describe('runJoinery builds chosen half-blind dovetails (D4)', () => {
  it('front corners half-blind, back corners through: the front keeps a 3/16" lap, the back none', async () => {
    const out = await run(answering(drawer(), FRONT_HB_BACK_THROUGH), drawer());
    if (!('result' in out)) throw new Error('no result');
    expect(bySite(out.result.applied)).toEqual(['half-blind-dovetail', 'half-blind-dovetail', 'dovetail', 'dovetail']);
    const laps = lapsOf(out.result.doc);
    expect(laps.Front).toEqual([['pins', 0.1875], ['pins', 0.1875]]);
    expect(laps.Back).toEqual([['pins', null], ['pins', null]]);
    expect(out.notes).toContain('Dovetailed 2 corners, half-blind: 3 tails, 1:8, 3/16" lap.');
    expect(out.notes).toContain('Dovetailed 2 corners: 3 tails, 1:8.');
    expect(out.violations).toEqual([]);
  });

  it('a 3/4" front keeps a 1/4" lap (Auto, the pin part\'s thickness)', async () => {
    const out = await run(answering(drawer(0.75), (l) => (l.startsWith('Front') ? 'half-blind-dovetail' : null)), drawer(0.75));
    if (!('result' in out)) throw new Error('no result');
    expect(lapsOf(out.result.doc).Front).toEqual([['pins', 0.25], ['pins', 0.25]]);
  });

  it('either build order gives the same parts (measured)', () => {
    const doc0 = drawer();
    const plan = (d: SloydDocument, ids: string[], joint: 'through' | 'half-blind') => {
      const p = dovetailPlan(d, ids, { slope: 8, count: null, swap: false, joint, ...(joint === 'half-blind' ? { lap: null } : {}) });
      if (typeof p === 'string') throw new Error(p);
      return applyDovetails(d, p);
    };
    const strip = (d: SloydDocument) => worldParts(d).map((b) => ({ name: b.name, position: b.position, length: b.length, laps: dovetailsOf(b).map((x) => [x.role, x.end, x.lap ?? null]) }));
    expect(strip(plan(plan(doc0, ['f', 'l', 'r'], 'half-blind'), ['b', 'l', 'r'], 'through')))
      .toEqual(strip(plan(plan(doc0, ['b', 'l', 'r'], 'through'), ['f', 'l', 'r'], 'half-blind')));
  });

  it('a half-blind corner refused at build is left butt with a note (no violation)', async () => {
    const c = answering(drawer(), FRONT_HB_BACK_THROUGH);
    let hb = 0;
    // The trial's half-blind plan passes; at build the together plan and Front → Right alone refuse.
    state.refuse = (ids, joint) => (joint === 'half-blind' && hb++ >= 1 && ids.includes('r') ? 'Right has a hole in the way.' : null);
    const out = await run(c, drawer());
    if (!('result' in out)) throw new Error('no result');
    expect(bySite(out.result.applied)).toEqual(['half-blind-dovetail', 'butt', 'dovetail', 'dovetail']);
    expect(out.notes).toContain('Front → Right: left as a butt — Right has a hole in the way.');
    expect(out.violations).toEqual([]);
  });
});

describe('the prompt and the repair turn (D5)', () => {
  it('carries the half-blind line after dovetail and the front-corner rule of thumb', () => {
    const line = "- half-blind-dovetail: dovetails whose pin part keeps a solid lap at its outside face, so the joint does not show on that face; the site names the part that keeps the lap. No sizes: the program sizes it.";
    expect(JOINERY_PROMPT).toContain(`on both outside faces. No sizes: the program sizes it.\n${line}\n- butt:`);
    expect(JOINERY_PROMPT).toContain("A drawer's front corners take half-blind dovetails where half-blind-dovetail is offered with the lap in the front.");
  });
  it('names each skipped half-blind dovetail last, and is unchanged with none', () => {
    expect(jointsRepairMessage([], [], [], [{ site: 3, reason: 'X' }], [{ site: 4, reason: 'Y' }]))
      .toContain('\nSite 3: the dovetail could not be made (X); choose another joint.\nSite 4: the half-blind dovetail could not be made (Y); choose another joint.');
    expect(jointsRepairMessage([], [], [], [], [])).toBe(jointsRepairMessage([], []));
  });
});
