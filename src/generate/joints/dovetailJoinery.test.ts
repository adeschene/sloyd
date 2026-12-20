// fu 501: dovetails as a joinery choice (fu 488's twin). The model picks the kind only (D1: through, 1:8, Auto count, the
// planner's tails side); `dovetail` is ADDED by a trial through THE planner (D2), built after the box joints (D3), its skips a note
// and a repair line (D4).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBoard, createDocument, flatDocument, migrateDocument } from '../../document/document';
import type { Board, Definition, SloydDocument } from '../../document/document';
import { sharedOf } from '../../document/document';
import type { Shape, ShapedBoard } from '../../document/types';
import { applyBoxJoints, boxJointPlan, fingerSets } from '../../document/boxJoints';
import { applyDovetails, dovetailPlan } from '../../document/dovetails';
import { dovetailsOf } from '../../document/dovetailModel';
import { worldParts } from '../../document/tree';
import type { LlmClient, LlmResult } from '../../llm/types';
import { runJoinery } from '../run';
import { narrowSites } from './alreadyJoined';
import { JOINERY_PROMPT, jointsRepairMessage, siteMessage } from './choose';
import { findSites } from './sites';

const state = vi.hoisted(() => ({ refuse: null as null | ((ids: readonly string[]) => string | null) }));
vi.mock('../../document/dovetails', async (orig) => {
  const real = await orig<typeof import('../../document/dovetails')>();
  return { ...real, dovetailPlan: vi.fn((...a: Parameters<typeof real.dovetailPlan>) => state.refuse?.(a[1]) ?? real.dovetailPlan(...a)) };
});
const planner = vi.mocked(dovetailPlan);
beforeEach(() => { planner.mockClear(); state.refuse = null; });

const T = 0.5, H = 4, IW = 12, ID = 16;
const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: IW, width: H, thickness: T, position: [T, 0, z] });
const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: ID + 2 * T, width: H, thickness: T, position: [x, 0, 0] });
const docOf = (boards: Board[]) => migrateDocument({ ...createDocument('Drawer'), boards }) as SloydDocument;
/** A drawer: front and back between the sides (the sides run front to back, along Z), every corner an end-into-face site. */
const drawer = () => docOf([fb('f', 'Front', 0), fb('b', 'Back', ID + T), side('l', 'Left', 0), side('r', 'Right', IW + T)]);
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
/** Answers `joint(label)` at every site (`butt` where it returns null). */
const answering = (doc: SloydDocument, joint: (l: string) => string | null) =>
  client({ joints: findSites(flatDocument(doc)).map((s) => ({ site: s.id, joint: joint(label(doc, s)) ?? 'butt' })) });
const run = (c: LlmClient, doc: SloydDocument) => runJoinery(c, doc, new AbortController().signal, () => {});
/** Each part's dovetails as roles, by name. */
const rolesOf = (doc: SloydDocument) => Object.fromEntries(worldParts(doc).map((b) => [b.name, dovetailsOf(b).map((d) => d.role)]));
const bySite = (a: readonly { site: number; joint: string }[]) => [...a].sort((x, y) => x.site - y.site).map((x) => x.joint);
const ALL = ['Front → Left', 'Front → Right', 'Back → Left', 'Back → Right'];
const offered = (doc: SloydDocument) => {
  const flat = flatDocument(doc);
  return narrowSites(doc, flat, findSites(flat)).sites.filter((s) => s.allowed.includes('dovetail')).map((s) => label(doc, s));
};

describe('the trial adds dovetail where THE planner dovetails the corner (D2)', () => {
  it('a drawer offers it at all four corners, after box-joint and before butt, with no ruled-out entry', () => {
    const doc = drawer();
    const flat = flatDocument(doc);
    const out = narrowSites(doc, flat, findSites(flat));
    // The half-blind round's kind follows it (fu 501 half-blind D3).
    expect(out.sites.map((s) => [label(doc, s), s.allowed.slice(-4)])).toEqual(ALL.map((l) => [l, ['box-joint', 'dovetail', 'half-blind-dovetail', 'butt']]));
    expect(out.ruledOut).toEqual([]);
    expect(siteMessage(flat, out.sites)).toContain('box-joint, dovetail, half-blind-dovetail (lap in Front), butt.');
    // One together plan per dovetail trial (through, then half-blind), the first with joinery's through options (D1).
    expect(planner).toHaveBeenCalledTimes(2);
    expect(planner.mock.calls[0]![2]).toEqual({ slope: 8, count: null, swap: false, joint: 'through' });
  });

  it('a shelf housed mid-height is no corner: nothing added', () => {
    expect(offered(shelf())).toEqual([]);
  });

  it('a face-against-edge site is never offered it (D2: end into face only)', () => {
    const doc = docOf([
      createBoard({ id: 's', name: 'Side', posture: 'on-edge', rotation: 90, length: 12, width: 4, thickness: 0.5, position: [0, 0.5, 0] }),
      createBoard({ id: 'bt', name: 'Bottom', posture: 'flat', rotation: 0, length: 10, width: 12, thickness: 0.5, position: [0, 0, 0] }),
    ]);
    const flat = flatDocument(doc);
    const found = findSites(flat);
    expect(found.map((s) => s.kind)).toEqual(['face-against-edge']);
    expect(narrowSites(doc, flat, found).sites[0]!.allowed).not.toContain('dovetail');
  });

  it('a part joinery leaves alone is never offered it: the front corners dovetailed already, the back corners are not', () => {
    const doc0 = drawer();
    const plan = dovetailPlan(doc0, ['f', 'l', 'r'], { slope: 8, count: null, swap: false });
    if (typeof plan === 'string') throw new Error(plan);
    const doc = applyDovetails(doc0, plan);
    const flat = flatDocument(doc);
    const out = narrowSites(doc, flat, findSites(flat));
    expect(out.sites.map((s) => label(doc, s))).toEqual(['Back → Left', 'Back → Right']);
    expect(out.sites.some((s) => s.allowed.includes('dovetail'))).toBe(false);
  });

  it('a drawer defined once and placed TWICE is never offered it (a definition copy); placed once, it is', () => {
    const def: Definition = { id: 'd', boards: drawer().boards, instances: [], hardware: [] };
    const placed = (n: number) => migrateDocument({ ...createDocument('Chest'), boards: [], definitions: [def], instances: [
      { id: 'i1', name: 'Upper', definition: 'd', position: [0, 10, 0], rotation: 0 },
      ...(n === 2 ? [{ id: 'i2', name: 'Lower', definition: 'd', position: [0, 0, 0], rotation: 0 as const }] : []),
    ] }) as SloydDocument;
    expect(offered(placed(2))).toEqual([]);
    expect(offered(placed(1))).toHaveLength(4);
  });

  it('a corner the planner refuses is not offered (the together plan refuses, so each is planned alone)', () => {
    state.refuse = (ids) => (ids.includes('b') ? 'Back is in the way.' : null);
    expect(offered(drawer())).toEqual(['Front → Left', 'Front → Right']);
    expect(planner).toHaveBeenCalledTimes(10); // together, then the four alone; for each dovetail trial
  });
});

/** The drawer with its sides one Shape (the right mirrored, as Mirror makes it) and its front and back another, the back TURNED
 *  180° (so both pin parts' outside faces are the Shape's same face) unless `turned` is false. */
const linkedDrawer = (turned = true) => {
  const parts = drawer().boards as Board[];
  const by = (id: string) => parts.find((b) => b.id === id)!;
  const sides: Shape = { id: 's1', ...sharedOf(by('l')) };
  const ends: Shape = { id: 's2', ...sharedOf(by('f')) };
  const user = (b: Board, shape: string, mirrored = false): ShapedBoard =>
    ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape, ...(mirrored ? { mirrored: true as const } : {}) });
  return migrateDocument({ ...createDocument('Linked drawer'), shapes: [sides, ends],
    boards: [user(by('f'), 's2'), { ...user(by('b'), 's2'), rotation: turned ? 180 : 0 }, user(by('l'), 's1'), user(by('r'), 's1', true)] as Board[] }) as SloydDocument;
};

describe('a LINKED drawer (sides one Shape, front and back another)', () => {
  it('front and back linked UNTURNED: THE planner refuses (their pins would face opposite Shape faces), so nothing is offered', () => {
    expect(dovetailPlan(linkedDrawer(false), ['f', 'b', 'l', 'r'], { slope: 8, count: null, swap: false, joint: 'through' }))
      .toBe('These linked parts would need different dovetails: Front, Back.');
    expect(offered(linkedDrawer(false))).toEqual([]);
  });

  it('offers dovetail at all four corners and builds all four, the Shapes kept whole', async () => {
    expect(offered(linkedDrawer())).toEqual(ALL);
    const out = await run(answering(linkedDrawer(), () => 'dovetail'), linkedDrawer());
    if (!('result' in out)) throw new Error('no result');
    expect(bySite(out.result.applied)).toEqual(['dovetail', 'dovetail', 'dovetail', 'dovetail']);
    expect(rolesOf(out.result.doc)).toEqual({ Front: ['pins', 'pins'], Back: ['pins', 'pins'], Left: ['tails', 'tails'], Right: ['tails', 'tails'] });
    expect(out.result.doc.shapes).toHaveLength(2);
  });
});

describe('runJoinery builds chosen dovetails (D3, D5)', () => {
  it('all four corners: four dovetails, the tails on the sides (the planner\'s run rank), the planner\'s notes in the summary', async () => {
    const out = await run(answering(drawer(), () => 'dovetail'), drawer());
    if (!('result' in out)) throw new Error('no result');
    expect(bySite(out.result.applied)).toEqual(['dovetail', 'dovetail', 'dovetail', 'dovetail']);
    expect(rolesOf(out.result.doc)).toEqual({ Front: ['pins', 'pins'], Back: ['pins', 'pins'], Left: ['tails', 'tails'], Right: ['tails', 'tails'] });
    expect(out.notes).toContain('Dovetailed 4 corners: 3 tails, 1:8.');
    expect(out.notes).toContain('Tails on Left, Right.');
    expect(out.notes).toContain('Front is now 1" longer.');
    expect(out.violations).toEqual([]);
  });

  it('three corners chosen: the together plan would dovetail the fourth (a stray), so each is planned alone; Back → Right stays butt', async () => {
    const out = await run(answering(drawer(), (l) => (l !== 'Back → Right' ? 'dovetail' : null)), drawer());
    if (!('result' in out)) throw new Error('no result');
    expect(bySite(out.result.applied)).toEqual(['dovetail', 'dovetail', 'dovetail', 'butt']);
    expect(rolesOf(out.result.doc)).toEqual({ Front: ['pins', 'pins'], Back: ['pins'], Left: ['tails', 'tails'], Right: ['tails'] });
    expect(out.notes.filter((n) => n === 'Dovetailed 1 corner: 3 tails, 1:8.')).toHaveLength(3);
  });

  it('a corner the planner refuses at build is left butt with a note naming its reason (no violation, so no repair round)', async () => {
    const c = answering(drawer(), () => 'dovetail');
    let calls = 0;
    // Offered by the trial (one together call), then the build: the together plan and Back → Right alone refuse.
    state.refuse = (ids) => (calls++ >= 1 && ids.includes('b') && ids.includes('r') ? 'Right has a hole in the way.' : null);
    const out = await run(c, drawer());
    if (!('result' in out)) throw new Error('no result');
    expect(bySite(out.result.applied)).toEqual(['dovetail', 'dovetail', 'dovetail', 'butt']);
    expect(out.notes).toContain('Back → Right: left as a butt — Right has a hole in the way.');
    expect(out.violations).toEqual([]);
    expect(c.complete).toHaveBeenCalledTimes(1);
  });

  it('box-jointed back corners and dovetailed front corners in one run: both built, boxes first (D3)', async () => {
    const out = await run(answering(drawer(), (l) => (l.startsWith('Front') ? 'dovetail' : 'box-joint')), drawer());
    if (!('result' in out)) throw new Error('no result');
    expect(bySite(out.result.applied)).toEqual(['dovetail', 'dovetail', 'box-joint', 'box-joint']);
    const sets = Object.fromEntries(worldParts(out.result.doc).map((b) => [b.name, fingerSets(b).length]));
    expect(sets).toEqual({ Front: 0, Back: 2, Left: 1, Right: 1 });
    expect(rolesOf(out.result.doc)).toEqual({ Front: ['pins', 'pins'], Back: [], Left: ['tails'], Right: ['tails'] });
    expect(out.violations).toEqual([]);
  });

  it('the same drawer built in the other order (dovetails, then boxes) gives the same parts (D3, measured)', () => {
    const doc0 = drawer();
    const box = (d: SloydDocument) => { const p = boxJointPlan(d, ['b', 'l', 'r'], { width: 0.5, swap: false }); if (typeof p === 'string') throw new Error(p); return applyBoxJoints(d, p); };
    const dt = (d: SloydDocument) => { const p = dovetailPlan(d, ['f', 'l', 'r'], { slope: 8, count: null, swap: false, joint: 'through' }); if (typeof p === 'string') throw new Error(p); return applyDovetails(d, p); };
    const strip = (d: SloydDocument) => worldParts(d).map((b) => ({ name: b.name, position: b.position, length: b.length, cuts: b.cuts.length, dovetails: dovetailsOf(b).map((x) => x.role) }));
    expect(strip(box(dt(doc0)))).toEqual(strip(dt(box(doc0))));
  });

  it('a drawer nobody dovetails: the planner is not called past the trial, and the run is as before', async () => {
    const out = await run(answering(drawer(), () => null), drawer());
    if (!('result' in out)) throw new Error('no result');
    expect(planner).toHaveBeenCalledTimes(2); // each dovetail trial's one together plan
    expect(bySite(out.result.applied)).toEqual(['butt', 'butt', 'butt', 'butt']);
  });
});

describe('the prompt (D6)', () => {
  it('carries the dovetail line after box-joint and the split rule of thumb', () => {
    const line = "- dovetail: through dovetails at a corner where two parts' ends meet: angled tails in one part, pins in the other, end grain showing on both outside faces. No sizes: the program sizes it.";
    // The half-blind round's line follows it.
    expect(JOINERY_PROMPT).toContain(`outside face. No sizes: the program sizes it.\n${line}\n- half-blind-dovetail:`);
    expect(JOINERY_PROMPT).toContain('Drawer, box and chest corners take dovetails where dovetail is offered, or box joints where only box-joint is.');
  });
});

describe('the repair turn (D4)', () => {
  it('names each skipped dovetail after the box joints, and is unchanged with none', () => {
    expect(jointsRepairMessage([], [], [{ site: 3, reason: 'X' }], [{ site: 4, reason: 'Right has a hole in the way' }]))
      .toContain('\nSite 3: the box joint could not be made (X); choose another joint.\nSite 4: the dovetail could not be made (Right has a hole in the way); choose another joint.');
    expect(jointsRepairMessage([], [], [], [])).toBe(jointsRepairMessage([], []));
  });
});
