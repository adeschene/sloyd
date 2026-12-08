// fu 905 round 2, Task 2 (spec D1): `loose-tenon` stays offered only where THE planner (`looseTenonPlan`, inv 71) joins the site on
// the original document, Auto fields, planned together; a definition copy never offers it; a whole-action refusal falls back to
// per-site trials. No ruled-out entry for any of it (a kind not offered is not news).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBoard, createDocument, flatDocument, migrateDocument } from '../../document/document';
import type { Board, Definition, FlatDocument, Mortise, SloydDocument } from '../../document/document';
import { designToDocument } from '../../document/generated';
import { applyLooseTenons, looseTenonPlan, type LoosePlan } from '../../document/looseTenonPlan';
import * as loose from '../../document/looseTenons';
import type { LlmClient } from '../../llm/types';
import { runJoinery } from '../run';
import { LOOSE_AUTO as AUTO, narrowSites } from './alreadyJoined';
import { featureAllowed } from './featureZones';
import { findSites } from './sites';
import type { Site } from './sites';

// The planner passes through unless a test sets `refuse` (a whole-action refusal for the ids it names); the recogniser is counted
// only OUTSIDE the planner (`own`: `narrowSites`' own call; the planner calls it itself).
const state = vi.hoisted(() => ({ planning: 0, own: 0, refuse: null as null | ((ids: readonly string[]) => string | LoosePlan | null) }));
vi.mock('../../document/looseTenons', async (orig) => {
  const real = await orig<typeof import('../../document/looseTenons')>();
  return { ...real, looseTenonJoints: vi.fn((f: Parameters<typeof real.looseTenonJoints>[0]) => { if (state.planning === 0) state.own += 1; return real.looseTenonJoints(f); }) };
});
vi.mock('../../document/looseTenonPlan', async (orig) => {
  const real = await orig<typeof import('../../document/looseTenonPlan')>();
  return { ...real, looseTenonPlan: vi.fn((...a: Parameters<typeof real.looseTenonPlan>) => {
    const refused = state.refuse?.(a[1]);
    if (refused) return refused;
    state.planning += 1;
    try { return real.looseTenonPlan(...a); } finally { state.planning -= 1; }
  }) };
});
const planner = vi.mocked(looseTenonPlan);
beforeEach(() => { planner.mockClear(); vi.mocked(loose.looseTenonJoints).mockClear(); state.own = 0; state.refuse = null; });

const post = (id: string, name: string, x: number, z = 0, size = 1.5) =>
  createBoard({ id, name, posture: 'upright', length: 30, width: size, thickness: size, position: [x - size / 2, 0, z - size / 2] });
const rail = (id: string, name: string, y: number, z = 0, thickness = 0.75) =>
  createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 10.5, width: 3, thickness, position: [-5.25, y, z - thickness / 2] });
const docOf = (boards: Board[]) => migrateDocument({ ...createDocument('Frame'), boards }) as SloydDocument;
const label = (flat: FlatDocument, s: Site) => `${flat.boards[s.enter]!.name} → ${flat.boards[s.receive]!.name}`;
function narrowed(doc: SloydDocument) {
  const flat = flatDocument(doc);
  const found = findSites(flat);
  planner.mockClear(); state.own = 0;
  const out = narrowSites(doc, flat, found);
  const offers = (enter: string, receive: string) => {
    const s = out.sites.find((x) => label(flat, x) === `${enter} → ${receive}`);
    if (!s) throw new Error(`no site ${enter} → ${receive}`);
    return s.allowed.includes('loose-tenon');
  };
  return { flat, found, out, offers };
}
const noLooseRuledOut = (out: { ruledOut: readonly { kind: string }[] }) => expect(out.ruledOut.filter((r) => r.kind === 'loose-tenon')).toEqual([]);

/** A post 1" square with two rails 1" tall entering two adjacent faces at one height: each joins alone, the second together skips. */
const corner = () => docOf([
  createBoard({ id: 'p', name: 'Post', posture: 'upright', length: 20, width: 1, thickness: 1, position: [0, 0, 0] }),
  createBoard({ id: 'rx', name: 'Rail X', posture: 'on-edge', rotation: 0, length: 10, width: 1, thickness: 0.75, position: [1, 10, 0.125] }),
  createBoard({ id: 'rz', name: 'Rail Z', posture: 'on-edge', rotation: 90, length: 10, width: 1, thickness: 0.75, position: [0.125, 10, 1] }),
]);

describe('the pre-call trial (fu 905 r2 D1)', () => {
  it('a plain rail into two posts keeps loose-tenon (the trial joins both)', () => {
    const { out, offers } = narrowed(docOf([post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10)]));
    expect(offers('Rail', 'Post A')).toBe(true);
    expect(offers('Rail', 'Post B')).toBe(true);
    expect(planner).toHaveBeenCalledTimes(1);
    expect(out.ruledOut).toEqual([]);
  });

  it('a site the planner skips loses it, with no ruled-out line: a rail just under the thinnest Auto tenon plus two walls', () => {
    // IMPERIAL_RULES: thicknesses[0] 1/4" + 2 × wall 1/8" = 1/2" across; the rail is 7/16" thick (the contact's short side).
    const doc = docOf([post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10, 0, 7 / 16)]);
    const real = looseTenonPlan(doc, ['pa', 'pb', 'ra'], AUTO);
    if (typeof real === 'string') throw new Error(real);
    expect(real.joints).toBe(0);
    expect(real.skipped.map((s) => s.reason)).toEqual([expect.stringMatching(/too thin/), expect.stringMatching(/too thin/)]);
    const { out, offers } = narrowed(doc);
    expect(offers('Rail', 'Post A')).toBe(false);
    expect(offers('Rail', 'Post B')).toBe(false);
    noLooseRuledOut(out);
    // At 1/2" the walls fit, and the kind is offered: the fixture sits just under the threshold.
    expect(narrowed(docOf([post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10, 0, 1 / 2)])).offers('Rail', 'Post A')).toBe(true);
  });

  it('planned together: of two rails into one post\'s adjacent faces, exactly the one the together-plan skips loses it', () => {
    const doc = corner();
    // Each clears ALONE.
    for (const r of ['rx', 'rz']) {
      const alone = looseTenonPlan(doc, ['p', r], AUTO);
      if (typeof alone === 'string') throw new Error(alone);
      expect(alone.joints, r).toBe(1);
    }
    const together = looseTenonPlan(doc, ['p', 'rx', 'rz'], AUTO);
    if (typeof together === 'string') throw new Error(together);
    expect(together.skipped.map((s) => [s.a, s.b])).toEqual([['Rail Z', 'Post']]);
    const { out, offers } = narrowed(doc);
    expect(offers('Rail X', 'Post')).toBe(true);
    expect(offers('Rail Z', 'Post')).toBe(false);
    expect(planner).toHaveBeenCalledTimes(1);
    noLooseRuledOut(out);
  });

  it('a whole-action refusal falls back per site: the refusing site loses it, the others keep it', () => {
    // No real fixture reproduces a whole-action string here (linked posts plan as one union, fu 938; a leaning part never reaches
    // the trial, `contactOf`): the planner is made to refuse any call that plans Rail 2.
    const doc = docOf([post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10), rail('rb', 'Rail 2', 3)]);
    state.refuse = (ids) => (ids.includes('rb') ? 'Rail 2 refuses.' : null);
    const { out, offers } = narrowed(doc);
    expect(offers('Rail', 'Post A')).toBe(true);
    expect(offers('Rail', 'Post B')).toBe(true);
    expect(offers('Rail 2', 'Post A')).toBe(false);
    expect(offers('Rail 2', 'Post B')).toBe(false);
    // Together (refused), each of the four alone, the two survivors together.
    expect(planner).toHaveBeenCalledTimes(6);
    noLooseRuledOut(out);
  });

  it('a second refusal, of the survivors together, withdraws it from every one of them', () => {
    const doc = docOf([post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10)]);
    state.refuse = (ids) => (ids.length > 2 ? 'Refused together.' : null);
    const { out, offers } = narrowed(doc);
    expect(offers('Rail', 'Post A')).toBe(false);
    expect(offers('Rail', 'Post B')).toBe(false);
    expect(planner).toHaveBeenCalledTimes(4);
    noLooseRuledOut(out);
  });

  it('a plan whose joints and skips do not account for every site is read as a refusal (fail safe), never as joined', () => {
    // A planner that returns a plan joining nothing and skipping nothing for the two sites together (a mocked lie: no real plan
    // reproduces it); each site alone is planned for real, then the survivors together lie again.
    const doc = docOf([post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10)]);
    const lie: LoosePlan = { parts: new Map(), joints: 0, skipped: [], skippedIds: [], newTypes: [], doubled: 0 };
    state.refuse = (ids) => (ids.length > 2 ? lie : null);
    const { out, offers } = narrowed(doc);
    expect(offers('Rail', 'Post A')).toBe(false);
    expect(offers('Rail', 'Post B')).toBe(false);
    expect(planner).toHaveBeenCalledTimes(4);
    noLooseRuledOut(out);
  });

  it('a definition copy never offers it, and the run is not refused', async () => {
    const one = docOf([post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10)]);
    const def: Definition = { id: 'd', boards: one.boards, instances: [], hardware: [] };
    const doc = migrateDocument({ ...one, boards: [], definitions: [def], instances: [
      { id: 'i1', name: 'Near', definition: 'd', position: [0, 0, 0], rotation: 0 },
      { id: 'i2', name: 'Far', definition: 'd', position: [0, 0, 20], rotation: 0 },
    ] }) as SloydDocument;
    const { flat, out } = narrowed(doc);
    expect(out.sites).toHaveLength(4);
    for (const s of out.sites) expect(s.allowed, label(flat, s)).toEqual(['mortise-tenon', 'dado', 'butt']);
    expect(planner).not.toHaveBeenCalled();
    noLooseRuledOut(out);
    const usage = { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 };
    const client = { userTurn: (text: string) => ({ role: 'user', text }), estimateCostUsd: () => 0,
      complete: vi.fn(async () => ({ json: { joints: [] }, assistantTurn: {}, usage })) } as unknown as LlmClient;
    const run = await runJoinery(client, doc, new AbortController().signal, () => {});
    expect('result' in run).toBe(true);
  });

  it('a definition placed ONCE is no copy: the trial decides there', () => {
    const one = docOf([post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10)]);
    const def: Definition = { id: 'd', boards: one.boards, instances: [], hardware: [] };
    const doc = migrateDocument({ ...one, boards: [], definitions: [def], instances: [{ id: 'i1', name: 'Near', definition: 'd', position: [0, 0, 0], rotation: 0 }] }) as SloydDocument;
    const { out } = narrowed(doc);
    for (const s of out.sites) expect(s.allowed).toContain('loose-tenon');
    expect(planner).toHaveBeenCalledTimes(1);
  });

  it('a left-alone part keeps it: a rail with a stored mortise elsewhere on its face, joined by the trial', () => {
    const t = (name: string, at: [number, number, number], size: [number, number, number]) =>
      ({ name, material: 'oak', at: { x: at[0], y: at[1], z: at[2] }, size: { x: size[0], y: size[1], z: size[2] } });
    const doc = designToDocument({ name: 'T', parts: [t('Leg', [0, 0, 0], [1.75, 28, 1.75]), t('Rail', [1.75, 23.5, 0.5], [18, 3.5, 0.75])] }).doc;
    const r = doc.boards.find((b) => b.name === 'Rail') as Board;
    // A blind mortise in the rail's broad face, 9" along: nowhere near its end at the leg.
    const m: Mortise = { id: 'm1', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 9, acrossFrom: 'min', inset: 1.75, long: 1, short: 0.25, depth: 0.375 };
    r.mortises = [m];
    const flat = flatDocument(doc);
    const found = findSites(flat);
    const fa = featureAllowed(flat, found);
    expect(fa.sites[0]!.allowed).toEqual(['loose-tenon', 'butt']);
    expect(fa.ruledOut.every((x) => 'leftAlone' in x)).toBe(true);
    const { out, offers } = narrowed(doc);
    expect(offers('Rail', 'Leg')).toBe(true);
    expect(out.ruledOut).toEqual(fa.ruledOut);
  });
});

describe('usesLoose (fu 905 r2 D3)', () => {
  it('true on round 1\'s loose-tenoned frame, from narrowSites\' one recogniser call', () => {
    const base = docOf([post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10), rail('lo', 'Lower', 3)]);
    const plan = looseTenonPlan(base, ['pa', 'pb', 'ra'], AUTO);
    if (typeof plan === 'string') throw new Error(plan);
    expect(plan.joints).toBe(2);
    const { out } = narrowed(applyLooseTenons(base, plan));
    expect(out.usesLoose).toBe(true);
    expect(state.own).toBe(1);
  });

  it('false on a project with no mortise, and narrowSites never calls the recogniser', () => {
    const { out } = narrowed(docOf([post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10)]));
    expect(out.usesLoose).toBe(false);
    expect(state.own).toBe(0);
  });
});

describe('no end-into-face site', () => {
  it('the trial is not run, and the result is featureAllowed\'s, loose [] and usesLoose false', () => {
    const t = (name: string, at: [number, number, number], size: [number, number, number]) =>
      ({ name, material: 'oak', at: { x: at[0], y: at[1], z: at[2] }, size: { x: size[0], y: size[1], z: size[2] } });
    const doc = designToDocument({ name: 'T', parts: [
      t('Side', [0, 0, 0], [0.75, 30, 11.25]), t('Back', [0, 0, 11.25], [21.5, 30, 0.25]),
      t('Lower', [0, 5, 30], [20, 0.75, 2]), t('Upper', [9, 5.75, 21], [2, 0.75, 20]),
    ] }).doc;
    const { flat, found, out } = narrowed(doc);
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((s) => s.kind !== 'end-into-face')).toBe(true);
    expect(out).toEqual({ ...featureAllowed(flat, found), loose: [], usesLoose: false, biscuited: [] });
    expect(out.sites).toBe(found);
    expect(planner).not.toHaveBeenCalled();
  });
});
