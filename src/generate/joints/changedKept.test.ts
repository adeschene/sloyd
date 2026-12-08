import { afterEach, describe, expect, it, vi } from 'vitest';
import { runJoinery, runRefine } from '../run';
import { REFINE_MAX } from '../refine';
import { documentToDesign } from '../../document/refineDesign';
import { createBoard, createDocument, flatDocument, migrateDocument } from '../../document/document';
import type { Board, Cut, Mortise, SloydDocument } from '../../document/document';
import { toWireDesign } from '../../document/generated';
import type { GeneratedDesign } from '../../document/generated';
import type { LlmClient, LlmRequest, LlmResult } from '../../llm/types';
import { applyBoxJoints, boxJointPlan, fingerSets } from '../../document/boxJoints';
import { findSites } from './sites';
import * as fingerClaim from './fingerClaim';

vi.mock('./fingerClaim', async (orig) => {
  const a = await orig<typeof import('./fingerClaim')>();
  return { ...a, changedKept: vi.fn(a.changedKept) };
});
const guard = vi.mocked(fingerClaim.changedKept);
afterEach(() => guard.mockClear());

/**
 * fu 970 residue (d), option 2 (spec D6): a joined Refine's re-join guard lets a kept part that is NOT corner-jointed have
 * its joinery pockets re-cut (its size, place, stored joint features and holes exact; every cut it has in the REFINED PLAIN
 * design still there), and keeps the strict rule for a box-jointed or dovetailed kept part (inv 61 (c)). Scripted clients
 * only; no paid call.
 */
const usage = { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 };
function fakeClient(steps: unknown[]) {
  let i = 0;
  const client: LlmClient = {
    userTurn: (text) => ({ role: 'user', text }),
    estimateCostUsd: () => 0,
    complete: vi.fn(async (_req: LlmRequest): Promise<LlmResult> => {
      const step = steps[Math.min(i, steps.length - 1)] as GeneratedDesign;
      const turn = Object.freeze({ role: 'assistant', n: i++ });
      return { json: toWireDesign(step), assistantTurn: turn, usage };
    }),
  };
  return client;
}
const RS = { instruction: 'change it', width: null, depth: null, height: null, detail: 'moderate' as const };
const go = (client: LlmClient, doc: SloydDocument) => runRefine(client, doc, RS, new AbortController().signal, () => {});

const mA: Mortise = { id: 'ma', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 11.5, acrossFrom: 'min', inset: 0.75, long: 0.5, short: 0.5, depth: 1 + 1 / 16 };
const mB: Mortise = { ...mA, id: 'mb', from: 'min' };
const post = (id: string, name: string, x: number, m: Mortise): Board =>
  ({ ...createBoard({ id, name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, -0.75] }), mortises: [m] });
const seat = () => createBoard({ id: 'st', name: 'Seat', length: 14, width: 4, thickness: 0.75, posture: 'flat', position: [-7, 30, -2] });
/** A rail between the posts' inner faces, low down, clear of the mortises; thinned (and narrowed) when `t` < 0.7. */
const lower = (t: number) => createBoard({ id: 'lo', name: 'Lower', posture: 'on-edge', rotation: 0, length: 10.5, width: t < 0.7 ? 2.5 : 3, thickness: t, position: [-5.25, 3, -t / 2] });
const mortised = (t: number) => migrateDocument({ ...createDocument('Frame'), boards: [seat(), post('pa', 'Post A', -6, mA), post('pb', 'Post B', 6, mB), lower(t)] });

/** A drawer box, its corners box-jointed at 1/2" (as `fingerClaim.test.ts` builds it), with a divider between its sides. */
function boxed(t: number): SloydDocument {
  const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: 4, thickness: 0.5, position: [0.5, 0, z] });
  const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 17, width: 4, thickness: 0.5, position: [x, 0, 0] });
  const doc = { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', 16.5), side('l', 'Side left', 0), side('r', 'Side right', 12.5)] };
  const plan = boxJointPlan(doc, ['f', 'b', 'l', 'r'], { width: 0.5, swap: false });
  if (typeof plan === 'string') throw new Error(plan);
  const j = applyBoxJoints(doc, plan);
  const divider = createBoard({ id: 'dv', name: 'Divider', posture: 'on-edge', rotation: 0, length: 12, width: t < 0.7 ? 3 : 3.5, thickness: t, position: [0.5, 0, 8.5 - t / 2] });
  return migrateDocument({ ...j, boards: [...j.boards, divider] });
}

/** Joins `enter` into what it meets with a 1/4" dado by Add joinery, then Refines with a model that thins it. */
async function joinThenThin(mk: (t: number) => SloydDocument, enter: string) {
  const d0 = mk(0.75);
  const f0 = flatDocument(d0);
  const sites = findSites(f0).filter((s) => f0.boards[s.enter]!.name === enter);
  expect(sites.length).toBeGreaterThan(0);
  const joiner = {
    userTurn: (text: string) => ({ role: 'user', text }), estimateCostUsd: () => 0,
    complete: vi.fn(async () => ({ json: { joints: sites.map((s) => ({ site: s.id, joint: 'dado', depth: 0.25 })) }, assistantTurn: {}, usage })),
  } as unknown as LlmClient;
  const j = await runJoinery(joiner, d0, new AbortController().signal, () => {});
  if (!('result' in j)) throw new Error(JSON.stringify(j));
  expect(j.result.applied.filter((a) => a.joint === 'dado').length).toBeGreaterThan(0);
  const r = documentToDesign(mk(0.625), REFINE_MAX);
  if ('refused' in r) throw new Error(r.refused.message);
  const doc = j.result.doc;
  guard.mockClear();
  const out = await go(fakeClient([r.design]), doc);
  if ('refused' in out) throw new Error(out.refused.message);
  return { doc, out };
}
const by = (d: SloydDocument, n: string) => flatDocument(d).boards.find((b) => b.name === n)!;
const noId = (cs: readonly Cut[]) => cs.map(({ id: _id, ...c }) => c);
const edit = (d: SloydDocument, n: string, f: (b: Board) => Board): SloydDocument =>
  ({ ...d, boards: d.boards.map((b) => (b.name === n ? f(b as Board) : b)) });

describe('a joined Refine may re-cut a kept mortised part\'s joinery pockets (fu 970 residue d, spec D6)', () => {
  it('a rail entering a kept MORTISED post changes section: the joints are kept, the post\'s dado re-cut, its mortise identical', async () => {
    const { doc, out } = await joinThenThin(mortised, 'Lower');
    expect(out.joints?.notJoined).toBeUndefined();
    expect(out.joints!.kept).toBeGreaterThan(0);
    for (const n of ['Post A', 'Post B']) {
      const [was, now] = [by(doc, n), by(out.doc, n)];
      expect(now.mortises, n).toEqual(was.mortises);
      expect([now.length, now.width, now.thickness, now.position], n).toEqual([was.length, was.width, was.thickness, was.position]);
      // The post's one joinery pocket is the re-join's: the thinner rail's, re-cut.
      expect(was.cuts, n).toHaveLength(1);
      expect(now.cuts, n).toHaveLength(1);
      expect(noId(now.cuts), n).not.toEqual(noId(was.cuts));
    }
    // The guard was given the ORIGINAL, the refined PLAIN design (the posts uncut) and the joined result, and passed them.
    expect(guard).toHaveBeenCalledTimes(1);
    const [original, plain, joined, names] = guard.mock.calls[0]!;
    expect(original).toBe(doc);
    expect(by(plain, 'Post A').cuts).toEqual([]);
    expect(by(plain, 'Lower').thickness).toBe(0.625);
    expect(names).toEqual(['Post A', 'Post B']);
    expect(guard.mock.results[0]!.value).toBeNull();
    expect(JSON.stringify(by(joined, 'Post A'))).toBe(JSON.stringify(by(out.doc, 'Post A')));
  });

  it('the same with a kept BOX-JOINTED part: the guard names it and the design comes back unjoined (inv 61 (c), unchanged)', async () => {
    const { doc, out } = await joinThenThin(boxed, 'Divider');
    expect(fingerSets(by(doc, 'Side left')).length).toBeGreaterThan(0);
    expect(guard).toHaveBeenCalledTimes(1);
    expect(guard.mock.results[0]!.value).toBe('Side left');
    expect(out.joints?.notJoined).toBe('Joinery would have changed Side left, which Refine keeps as it is for its box joints, so the design comes back unjoined.');
  });

  describe('on the run\'s own documents, a kept mortised post that is not exactly as it was is still named', () => {
    async function captured() {
      await joinThenThin(mortised, 'Lower');
      const [original, plain, joined, names, drop] = guard.mock.calls[0]!;
      expect(fingerClaim.changedKept(original, plain, joined, names, drop)).toBeNull();
      return { original, plain, joined, names, drop };
    }
    it('its mortise moved 1/4"', async () => {
      const c = await captured();
      const moved = edit(c.joined, 'Post A', (b) => ({ ...b, mortises: b.mortises!.map((m) => ({ ...m, station: m.station + 0.25 })) }));
      expect(fingerClaim.changedKept(c.original, c.plain, moved, c.names, c.drop)).toBe('Post A');
    });
    it('a cut it has in the refined plain design (a user\'s rabbet) that the joined result lacks (Review Focus 5)', async () => {
      const c = await captured();
      const rabbet: Cut = { id: 'rb', face: 'thickness', from: 'max', across: 'width', offset: 0, width: 0.75, depth: 0.375, stopMin: 0, stopMax: 0 };
      const plain = edit(c.plain, 'Post A', (b) => ({ ...b, cuts: [...b.cuts, rabbet] }));
      expect(fingerClaim.changedKept(c.original, plain, c.joined, c.names, c.drop)).toBe('Post A');
      // Present in the joined result too (under another id): kept.
      const joined = edit(c.joined, 'Post A', (b) => ({ ...b, cuts: [...b.cuts, { ...rabbet, id: 'other' }] }));
      expect(fingerClaim.changedKept(c.original, plain, joined, c.names, c.drop)).toBeNull();
    });
    it('a cut the refined plain post has twice is needed twice (a multiset)', async () => {
      const c = await captured();
      const rabbet: Cut = { id: 'rb', face: 'thickness', from: 'max', across: 'width', offset: 0, width: 0.75, depth: 0.375, stopMin: 0, stopMax: 0 };
      const plain = edit(c.plain, 'Post A', (b) => ({ ...b, cuts: [...b.cuts, rabbet, { ...rabbet, id: 'rb2' }] }));
      const once = edit(c.joined, 'Post A', (b) => ({ ...b, cuts: [...b.cuts, rabbet] }));
      expect(fingerClaim.changedKept(c.original, plain, once, c.names, c.drop)).toBe('Post A');
    });
    it('resized', async () => {
      const c = await captured();
      expect(fingerClaim.changedKept(c.original, c.plain, edit(c.joined, 'Post A', (b) => ({ ...b, length: b.length + 0.25 })), c.names, c.drop)).toBe('Post A');
    });
    it('moved (other than by the drop)', async () => {
      const c = await captured();
      const moved = edit(c.joined, 'Post A', (b) => ({ ...b, position: [b.position[0] + 0.25, b.position[1], b.position[2]] }));
      expect(fingerClaim.changedKept(c.original, c.plain, moved, c.names, c.drop)).toBe('Post A');
    });
    it('a hole row added', async () => {
      const c = await captured();
      const holed = edit(c.joined, 'Post A', (b) => ({ ...b, holes: [{ id: 'h', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 5, acrossFrom: 'min', inset: 0.75, diameter: 0.25, depth: 0.5, count: 1, spacing: 0 } as unknown as Board['holes'][number]] }));
      expect(fingerClaim.changedKept(c.original, c.plain, holed, c.names, c.drop)).toBe('Post A');
    });
    it('gone from the joined result, or from the refined plain design (conservative)', async () => {
      const c = await captured();
      const without = (d: SloydDocument) => ({ ...d, boards: d.boards.filter((b) => b.name !== 'Post A') });
      expect(fingerClaim.changedKept(c.original, c.plain, without(c.joined), c.names, c.drop)).toBe('Post A');
      expect(fingerClaim.changedKept(c.original, without(c.plain), c.joined, c.names, c.drop)).toBe('Post A');
    });
  });
});
