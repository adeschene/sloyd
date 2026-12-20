// fu 488: box joints as a joinery choice. The model picks the kind only (D1); `box-joint` is ADDED by a trial through THE
// planner (D2), built after `applyJoints` (D3), its skips a note and a repair line (D4).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBoard, createDocument, flatDocument, migrateDocument } from '../../document/document';
import type { Board, Definition, SloydDocument } from '../../document/document';
import { sharedOf } from '../../document/document';
import type { Shape, ShapedBoard } from '../../document/types';
import { applyBoxJoints, boxJointPlan, fingerSets } from '../../document/boxJoints';
import { worldParts } from '../../document/tree';
import type { LlmClient, LlmResult } from '../../llm/types';
import { runJoinery } from '../run';
import { narrowSites } from './alreadyJoined';
import { JOINERY_PROMPT, jointsRepairMessage, siteMessage } from './choose';
import { findSites } from './sites';

const state = vi.hoisted(() => ({ refuse: null as null | ((ids: readonly string[]) => string | null) }));
vi.mock('../../document/boxJoints', async (orig) => {
  const real = await orig<typeof import('../../document/boxJoints')>();
  return { ...real, boxJointPlan: vi.fn((...a: Parameters<typeof real.boxJointPlan>) => state.refuse?.(a[1]) ?? real.boxJointPlan(...a)) };
});
const planner = vi.mocked(boxJointPlan);
beforeEach(() => { planner.mockClear(); state.refuse = null; });

const T = 0.5, H = 4, IW = 12, ID = 16;
const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: IW, width: H, thickness: T, position: [T, 0, z] });
const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: ID + 2 * T, width: H, thickness: T, position: [x, 0, 0] });
const docOf = (boards: Board[]) => migrateDocument({ ...createDocument('Drawer'), boards }) as SloydDocument;
/** A drawer: front and back between the sides, every corner an end-into-face site the planner joins alone. */
const drawer = () => docOf([fb('f', 'Front', 0), fb('b', 'Back', ID + T), side('l', 'Left', 0), side('r', 'Right', IW + T)]);
/** Two case sides and a shelf housed mid-height: no corner anywhere. */
const shelf = () => docOf([
  createBoard({ id: 'l', name: 'Left', posture: 'upright', rotation: 90, length: 30, width: 11, thickness: 0.75, position: [0, 0, 0] }),
  createBoard({ id: 'r', name: 'Right', posture: 'upright', rotation: 90, length: 30, width: 11, thickness: 0.75, position: [20.75, 0, 0] }),
  createBoard({ id: 's', name: 'Shelf', posture: 'flat', rotation: 0, length: 20, width: 11, thickness: 0.75, position: [0.75, 12, 0] }),
]);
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
/** Answers `box-joint` at the sites whose label `pick` accepts, butt elsewhere. */
const answering = (doc: SloydDocument, pick: (l: string) => boolean) =>
  client({ joints: findSites(flatDocument(doc)).map((s) => ({ site: s.id, joint: pick(label(doc, s)) ? 'box-joint' : 'butt' })) });
const run = (c: LlmClient, doc: SloydDocument) => runJoinery(c, doc, new AbortController().signal, () => {});
const setsOf = (doc: SloydDocument) => new Map(worldParts(doc).map((b) => [b.name, fingerSets(b).length]));
/** The applied joints in site order (`applyJoints`' entries come first, the planners' after, as for loose tenons). */
const bySite = (a: readonly { site: number; joint: string }[]) => [...a].sort((x, y) => x.site - y.site).map((x) => x.joint);
const ALL = ['Front → Left', 'Front → Right', 'Back → Left', 'Back → Right'];

describe('the trial adds box-joint where THE planner joins the corner (D2)', () => {
  it('a drawer offers it at all four corners, before butt, with no ruled-out entry', () => {
    const doc = drawer();
    const flat = flatDocument(doc);
    const out = narrowSites(doc, flat, findSites(flat));
    // fu 501 D2 adds dovetail after it, and its half-blind round half-blind-dovetail, before butt.
    expect(out.sites.map((s) => [label(doc, s), s.allowed.slice(-4)])).toEqual(ALL.map((l) => [l, ['box-joint', 'dovetail', 'half-blind-dovetail', 'butt']]));
    expect(out.ruledOut).toEqual([]);
    expect(siteMessage(flat, out.sites)).toContain('+Z with inset 0.25–0.25), box-joint, dovetail, half-blind-dovetail (lap in Back), butt.');
  });

  it('a shelf housed mid-height is no corner: nothing added, the sites as the finder made them', () => {
    const doc = shelf();
    const flat = flatDocument(doc);
    const found = findSites(flat);
    const out = narrowSites(doc, flat, found);
    expect(out.sites.some((s) => s.allowed.includes('box-joint'))).toBe(false);
    expect(planner).toHaveBeenCalled();
  });

  it('a divider between front and back is no corner: the together plan offers the four corners only', () => {
    const divider = createBoard({ id: 'd', name: 'Divider', posture: 'on-edge', rotation: 90, length: ID, width: 3, thickness: T, position: [6.25, 0, T] });
    const doc = docOf([...(drawer().boards as Board[]), divider]);
    const flat = flatDocument(doc);
    const out = narrowSites(doc, flat, findSites(flat));
    expect(out.sites.filter((s) => s.allowed.includes('box-joint')).map((s) => label(doc, s))).toEqual(ALL);
    expect(out.sites.filter((s) => label(doc, s).startsWith('Divider')).length).toBeGreaterThan(0);
  });

  it('a face-against-edge site is never offered it, though the planner would joint that corner (D2: end into face only)', () => {
    const doc = docOf([
      createBoard({ id: 's', name: 'Side', posture: 'on-edge', rotation: 90, length: 12, width: 4, thickness: 0.5, position: [0, 0.5, 0] }),
      createBoard({ id: 'bt', name: 'Bottom', posture: 'flat', rotation: 0, length: 10, width: 12, thickness: 0.5, position: [0, 0, 0] }),
    ]);
    const flat = flatDocument(doc);
    const found = findSites(flat);
    expect(found.map((s) => s.kind)).toEqual(['face-against-edge']);
    expect(typeof boxJointPlan(doc, ['s', 'bt'], { width: 0.5, swap: false })).not.toBe('string');
    expect(narrowSites(doc, flat, found).sites[0]!.allowed).not.toContain('box-joint');
  });

  it('a part joinery leaves alone is never offered it: the front corners box-jointed already, the back corners are not', () => {
    const doc0 = drawer();
    const plan = boxJointPlan(doc0, ['f', 'l', 'r'], { width: 0.5, swap: false });
    if (typeof plan === 'string') throw new Error(plan);
    const doc = applyBoxJoints(doc0, plan);
    const flat = flatDocument(doc);
    const out = narrowSites(doc, flat, findSites(flat));
    expect(out.sites.map((s) => label(doc, s))).toEqual(['Back → Left', 'Back → Right']);
    expect(out.sites.some((s) => s.allowed.includes('box-joint'))).toBe(false);
  });

  it('a drawer defined once and placed TWICE is never offered it (a definition copy); placed once, it is', () => {
    const def: Definition = { id: 'd', boards: drawer().boards, instances: [], hardware: [] };
    const placed = (n: number) => migrateDocument({ ...createDocument('Chest'), boards: [], definitions: [def], instances: [
      { id: 'i1', name: 'Upper', definition: 'd', position: [0, 10, 0], rotation: 0 },
      ...(n === 2 ? [{ id: 'i2', name: 'Lower', definition: 'd', position: [0, 0, 0], rotation: 0 as const }] : []),
    ] }) as SloydDocument;
    const offered = (doc: SloydDocument) => {
      const flat = flatDocument(doc);
      return narrowSites(doc, flat, findSites(flat)).sites.filter((s) => s.allowed.includes('box-joint')).length;
    };
    expect(offered(placed(2))).toBe(0);
    expect(offered(placed(1))).toBe(4);
  });

  it('a corner the planner refuses is not offered (the together plan refuses, so each is planned alone)', () => {
    state.refuse = (ids) => (ids.includes('b') ? 'Back is in the way.' : null);
    const doc = drawer();
    const flat = flatDocument(doc);
    const out = narrowSites(doc, flat, findSites(flat));
    expect(out.sites.filter((s) => s.allowed.includes('box-joint')).map((s) => label(doc, s))).toEqual(['Front → Left', 'Front → Right']);
  });
});

/** The drawer with its sides one Shape (the right mirrored, as Mirror makes it) and its front and back another. */
const linkedDrawer = () => {
  const parts = drawer().boards as Board[];
  const by = (id: string) => parts.find((b) => b.id === id)!;
  const sides: Shape = { id: 's1', ...sharedOf(by('l')) };
  const ends: Shape = { id: 's2', ...sharedOf(by('f')) };
  const user = (b: Board, shape: string, mirrored = false): ShapedBoard =>
    ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape, ...(mirrored ? { mirrored: true as const } : {}) });
  return migrateDocument({ ...createDocument('Linked drawer'), shapes: [sides, ends],
    boards: [user(by('f'), 's2'), user(by('b'), 's2'), user(by('l'), 's1'), user(by('r'), 's1', true)] as Board[] }) as SloydDocument;
};

describe('a LINKED drawer (sides one Shape, front and back another)', () => {
  it('offers box-joint at all four corners', () => {
    const doc = linkedDrawer();
    const flat = flatDocument(doc);
    const out = narrowSites(doc, flat, findSites(flat));
    expect(out.sites.map((s) => [label(doc, s), s.allowed.includes('box-joint')])).toEqual(ALL.map((l) => [l, true]));
  });

  it('builds all four, the Shapes kept whole', async () => {
    const out = await run(answering(linkedDrawer(), () => true), linkedDrawer());
    if (!('result' in out)) throw new Error('no result');
    expect(bySite(out.result.applied)).toEqual(['box-joint', 'box-joint', 'box-joint', 'box-joint']);
    expect(Object.fromEntries(setsOf(out.result.doc))).toEqual({ Front: 2, Back: 2, Left: 2, Right: 2 });
    expect(out.result.doc.shapes).toHaveLength(2);
  });
});

describe('runJoinery builds chosen box joints (D3, D5)', () => {
  it('all four corners: four box joints applied, two finger sets per part, the planner\'s notes in the summary', async () => {
    const out = await run(answering(drawer(), () => true), drawer());
    if (!('result' in out)) throw new Error('no result');
    expect(bySite(out.result.applied)).toEqual(['box-joint', 'box-joint', 'box-joint', 'box-joint']);
    expect(Object.fromEntries(setsOf(out.result.doc))).toEqual({ Front: 2, Back: 2, Left: 2, Right: 2 });
    expect(out.notes).toContain('Jointed 4 corners: 8 fingers, 1/2" wide.');
    expect(out.notes).toContain('Front is now 1" longer.');
    expect(out.violations).toEqual([]);
  });

  it('three corners chosen: the together plan would joint the fourth (a stray), so each is planned alone; Back → Right stays butt', async () => {
    const out = await run(answering(drawer(), (l) => l !== 'Back → Right'), drawer());
    if (!('result' in out)) throw new Error('no result');
    expect(bySite(out.result.applied)).toEqual(['box-joint', 'box-joint', 'box-joint', 'butt']);
    expect(Object.fromEntries(setsOf(out.result.doc))).toEqual({ Front: 2, Back: 1, Left: 2, Right: 1 });
    // Each alone plan's own lines reach the summary.
    expect(out.notes.filter((n) => n === 'Jointed 1 corner: 8 fingers, 1/2" wide.')).toHaveLength(3);
  });

  it('the width is the THINNEST chosen part\'s default (3/4" front and back, 1/2" sides: 1/2" fingers)', async () => {
    const tf = 0.75;
    const thick = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: IW, width: H, thickness: tf, position: [T, 0, z] });
    const sideT = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: ID + 2 * tf, width: H, thickness: T, position: [x, 0, 0] });
    const mixed = () => docOf([thick('f', 'Front', 0), thick('b', 'Back', ID + tf), sideT('l', 'Left', 0), sideT('r', 'Right', IW + T)]);
    const out = await run(answering(mixed(), () => true), mixed());
    if (!('result' in out)) throw new Error('no result');
    expect(bySite(out.result.applied)).toEqual(['box-joint', 'box-joint', 'box-joint', 'box-joint']);
    expect(out.notes).toContain('Jointed 4 corners: 8 fingers, 1/2" wide.');
  });

  it('a corner the planner refuses at build is left butt with a note naming its reason (no violation, so no repair round)', async () => {
    const c = answering(drawer(), () => true);
    let calls = 0;
    // Offered by the trial (one together call), then the build: the together plan and Back → Right alone refuse.
    state.refuse = (ids) => (calls++ >= 1 && ids.includes('b') && ids.includes('r') ? 'Right has a hole in the way.' : null);
    const out = await run(c, drawer());
    if (!('result' in out)) throw new Error('no result');
    expect(bySite(out.result.applied)).toEqual(['box-joint', 'box-joint', 'box-joint', 'butt']);
    expect(out.notes).toContain('Back → Right: left as a butt — Right has a hole in the way.');
    expect(out.violations).toEqual([]);
  });

  it('a drawer nobody box-joints: the planner is not called past the trial, and the run is as before', async () => {
    const out = await run(answering(drawer(), () => false), drawer());
    if (!('result' in out)) throw new Error('no result');
    expect(planner).toHaveBeenCalledTimes(1); // the trial's one together plan
    expect(bySite(out.result.applied)).toEqual(['butt', 'butt', 'butt', 'butt']);
  });
});

describe('the prompt (D6)', () => {
  it('carries the box-joint line after loose-tenon and the rule of thumb', () => {
    const line = "- box-joint: interlocking square fingers cut in both parts at a corner where their ends meet; the entering part grows to the receiving part's outside face. No sizes: the program sizes it.";
    // fu 501 D6: the dovetail line follows it, and the drawer rule of thumb names both.
    expect(JOINERY_PROMPT).toContain(`No sizes: the program sizes it.\n${line}\n- dovetail:`);
    expect(JOINERY_PROMPT).toContain('Drawer, box and chest corners take dovetails where dovetail is offered, or box joints where only box-joint is.');
  });
});

describe('the repair turn (D4)', () => {
  it('names each skipped box joint, and is unchanged with none', () => {
    expect(jointsRepairMessage([], [], [{ site: 4, reason: 'Right has a hole in the way' }]))
      .toContain('\nSite 4: the box joint could not be made (Right has a hole in the way); choose another joint.');
    expect(jointsRepairMessage([], [], [])).toBe(jointsRepairMessage([], []));
  });
});
