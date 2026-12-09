import { afterEach, describe, expect, it, vi } from 'vitest';
import { runJoinery, runRefine } from './run';
import { REFINE_MAX, plainForRefine } from './refine';
import { documentToDesign } from '../document/refineDesign';
import { createBoard, createDocument, flatDocument, migrateDocument } from '../document/document';
import type { Board, Mortise, RectTenon, SloydDocument } from '../document/document';
import { toWireDesign } from '../document/generated';
import type { GeneratedDesign } from '../document/generated';
import type { LlmClient, LlmRequest, LlmResult } from '../llm/types';
import { findSites } from './joints/sites';
import { GATE_REFUSAL } from './joints/unjoin';
import * as fingerClaim from './joints/fingerClaim';

vi.mock('./joints/fingerClaim', async (orig) => {
  const a = await orig<typeof import('./joints/fingerClaim')>();
  return { ...a, changedKept: vi.fn(a.changedKept) };
});
// fu 978 (g): a forced `changedKept` the run never reached must not leak into the next test. `mockReset` puts back the
// implementation `vi.fn` was made with (the real one), dropping any queued `mockImplementationOnce`.
afterEach(() => { vi.mocked(fingerClaim.changedKept).mockReset(); });

/**
 * Apron tenons spec §6 (the user's ruling): Refine keeps every part with a rectangular tenon or a mortise exactly, and its
 * assembly whole, so a tenoned apron's joint survives a Refine. A joined Refine (some other part cut) is no longer refused up
 * front (fu 905 D1): the re-join leaves the tenoned and mortised parts' size and place alone (D2). The fixture is hand-built
 * (Task 8 builds the real stool).
 */
const usage = { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 };
function fakeClient(steps: unknown[]) {
  const seen: unknown[][] = [];
  let i = 0;
  const client: LlmClient = {
    userTurn: (text) => ({ role: 'user', text }),
    estimateCostUsd: () => 0,
    complete: vi.fn(async (req: LlmRequest): Promise<LlmResult> => {
      seen.push([...req.messages]);
      const step = steps[Math.min(i, steps.length - 1)] as GeneratedDesign;
      const turn = Object.freeze({ role: 'assistant', n: i++ });
      return { json: toWireDesign(step), assistantTurn: turn, usage };
    }),
  };
  return { client, seen };
}
const RS = { instruction: 'change it', width: null, depth: null, height: null, detail: 'moderate' as const };
const go = (client: LlmClient, doc: SloydDocument) => runRefine(client, doc, RS, new AbortController().signal, () => {});
const plainEcho = (d: SloydDocument) => {
  const p = plainForRefine(d); if ('refused' in p) throw new Error(p.refused.message);
  const r = documentToDesign(p.plain, REFINE_MAX); if ('refused' in r) throw new Error(r.refused.message);
  return r.design;
};

const sqTenon = (id: string, end: 'min' | 'max'): RectTenon =>
  ({ id, end, length: 1, width: 0.5, widthFrom: 'min', widthInset: 1.25, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.125 });
const mA: Mortise = { id: 'ma', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 11.5, acrossFrom: 'min', inset: 0.75, long: 0.5, short: 0.5, depth: 1 + 1 / 16 };
const mB: Mortise = { ...mA, id: 'mb', from: 'min' };
const post = (id: string, name: string, x: number, m: Mortise): Board =>
  ({ ...createBoard({ id, name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, -0.75] }), mortises: [m] });
const rail = (): Board => ({ ...createBoard({ id: 'ra', name: 'Rail', posture: 'on-edge', rotation: 0, length: 12.5, width: 3, thickness: 0.75, position: [-6.25, 10, -0.375] }),
  rectTenons: [sqTenon('t0', 'min'), sqTenon('t1', 'max')] });
const seat = (over: Partial<Board> = {}) => createBoard({ id: 'st', name: 'Seat', length: 14, width: 4, thickness: 0.75, posture: 'flat', position: [-7, 30, -2], ...over });
/** The tenoned base as one assembly under a plain seat. */
const stool = (seatOver: Partial<Board> = {}) => migrateDocument({ ...createDocument('Stool'), boards: [seat(seatOver)],
  definitions: [{ id: 'dd', boards: [post('pa', 'Post A', -6, mA), post('pb', 'Post B', 6, mB), rail()], instances: [], hardware: [] }],
  instances: [{ id: 'i1', name: 'Base', definition: 'dd', position: [0, 0, 0], rotation: 0 }] });

describe('Refine keeps a tenoned apron and its mortised legs exactly, and their assembly whole', () => {
  it('refined unchanged: one call, the base back as stored (the same keys), the reasons named to the model and the dialog', async () => {
    const doc = stool();
    const { client, seen } = fakeClient([plainEcho(doc)]);
    const out = await go(client, doc);
    if ('refused' in out) throw new Error(out.refused.message);
    expect(client.complete).toHaveBeenCalledTimes(1);
    expect(out.leaning).toEqual({ kept: ['Base'], why: ['tenons and mortises'], replaced: [] });
    expect(out.doc.definitions).toHaveLength(1);
    const [a, b, r] = out.doc.definitions[0]!.boards as Board[];
    expect(a!.mortises).toEqual([mA]);
    expect(b!.mortises).toEqual([mB]);
    expect(r!.rectTenons).toEqual([sqTenon('t0', 'min'), sqTenon('t1', 'max')]);
    expect(flatDocument(out.doc).boards.map((x) => x.name).sort()).toEqual(['Base › Post A', 'Base › Post B', 'Base › Rail', 'Seat']);
    const sent = JSON.stringify(seen[0]);
    expect(sent).toContain('These parts lean, have angled holes, have tenons or have mortises, which the design format cannot describe');
    expect(sent).toContain('\\"Base\\" is an assembly with tenons and mortises and is kept as is:');
  });

  it('at the ROOT: the tenoned rail and the mortised posts each kept as stored (the same keys), the rest refined', async () => {
    const doc = migrateDocument({ ...createDocument('Frame'), boards: [seat(), post('pa', 'Post A', -6, mA), post('pb', 'Post B', 6, mB), rail()] });
    const { client, seen } = fakeClient([plainEcho(doc)]);
    const out = await go(client, doc);
    if ('refused' in out) throw new Error(out.refused.message);
    expect(out.leaning).toEqual({ kept: ['Post A', 'Post B', 'Rail'], why: ['mortise', 'mortise', 'tenon'], replaced: [] });
    const by = (n: string) => out.doc.boards.find((b) => b.name === n) as Board;
    expect(by('Post A').mortises).toEqual([mA]);
    expect(by('Post B').mortises).toEqual([mB]);
    expect(by('Rail').rectTenons).toEqual([sqTenon('t0', 'min'), sqTenon('t1', 'max')]);
    expect([...by('Rail').position, by('Rail').length]).toEqual([-6.25, 10, -0.375, 12.5]);
    expect(by('Seat')).toBeDefined();
    const sent = JSON.stringify(seen[0]);
    expect(sent).toContain('\\"Rail\\" has tenons and is kept as is:');
    expect(sent).toContain('\\"Post A\\" has mortises and is kept as is:');
  });

  it('a joined Refine is no longer refused up front: a lone hand-cut dado nothing enters is the GATE\'s refusal, before any call', async () => {
    // Measured (fu 905 D1): with the tenon-or-mortise step gone, this fixture's lone seat dado reaches `gateUnjoin`, which
    // cannot read it as a joint (no part enters it) and refuses in its own words, reason `joints`. Not a D2 refusal: the
    // tenoned and mortised parts play no part in it. The real joined case is the next test.
    const CUT = { id: 'c1', face: 'thickness' as const, from: 'max' as const, across: 'width' as const, offset: 6, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 };
    const doc = stool({ cuts: [CUT] });
    const { client } = fakeClient([]);
    const out = await go(client, doc);
    expect(out).toEqual({ refused: { reason: 'joints', message: GATE_REFUSAL } });
    expect(client.complete).not.toHaveBeenCalled();
  });

  it('a joined Refine (a back slat tenoned into the seat by joinery) keeps the base whole and re-joins the recorded joint', async () => {
    // The seat's joint is a REAL one: a plain back slat standing on the seat, joined by `runJoinery` (mortise-tenon 1/2").
    // The posts' tops meet the seat too; their growing kinds are ruled out before the call (the posts are mortised: fu 905 D2's
    // pre-call), and the planner's trial keeps loose-tenon there (fu 905 r2 D1), so they are sent; this client answers only
    // Back → Seat, so the only joint is Back → Seat and the posts' sites are noted `no answer; used butt`.
    const back = createBoard({ id: 'bk', name: 'Back', posture: 'upright', length: 10, width: 3, thickness: 0.75, position: [-1.5, 30.75, -0.375] });
    const d0 = migrateDocument({ ...stool(), boards: [...stool().boards, back] });
    const f0 = flatDocument(d0);
    const sites = findSites(f0);
    const backSites = sites.filter((s) => f0.boards[s.enter]!.name === 'Back');
    expect(backSites.map((s) => f0.boards[s.receive]!.name)).toEqual(['Seat']);
    const joiner = {
      userTurn: (text: string) => ({ role: 'user', text }), estimateCostUsd: () => 0,
      complete: vi.fn(async () => ({ json: { joints: backSites.map((s) => ({ site: s.id, joint: 'mortise-tenon', tenonLength: 0.5 })) }, assistantTurn: {}, usage })),
    } as unknown as LlmClient;
    const j = await runJoinery(joiner, d0, new AbortController().signal, () => {});
    if (!('result' in j)) throw new Error(JSON.stringify(j));
    expect(j.result.applied.filter((a) => a.joint !== 'butt')).toHaveLength(1);
    const doc = j.result.doc;
    expect(JSON.stringify(doc.definitions)).toBe(JSON.stringify(stool().definitions));
    const p = plainForRefine(doc);
    if ('refused' in p) throw new Error(p.refused.message);
    expect(p.joints).toEqual([{ enter: 'Back', receive: 'Seat', axis: 1, side: -1, choice: { joint: 'mortise-tenon', tenonLength: 0.5 } }]);

    const { client } = fakeClient([plainEcho(doc)]);
    const out = await go(client, doc);
    if ('refused' in out) throw new Error(out.refused.message);
    // ONE call: the refine. The re-join's every site is fixed (the recorded joint, and butts at the kept base), so joinery
    // asks nothing.
    expect(client.complete).toHaveBeenCalledTimes(1);
    expect(out.leaning).toEqual({ kept: ['Base'], why: ['tenons and mortises'], replaced: [] });
    // The base's three parts are byte-identical (`keptWhole`, its assembly kept whole).
    expect(JSON.stringify(out.doc.definitions)).toBe(JSON.stringify(doc.definitions));
    // The recorded joint is re-applied: kept 1, nothing chosen, the posts' butts noted as before.
    expect(out.joints).toEqual({ kept: 1, chosen: 0, dropped: 0, skipped: [], notes: j.notes.filter((x) => !x.includes('no answer; used butt')) });
    const by = (d: SloydDocument, n: string) => flatDocument(d).boards.find((b) => b.name === n)!;
    const shape = (b: Board) => ({ length: b.length, position: b.position, cuts: b.cuts.map(({ id: _id, ...c }) => c) });
    expect(shape(by(out.doc, 'Back'))).toEqual(shape(by(doc, 'Back')));
    expect(shape(by(out.doc, 'Seat'))).toEqual(shape(by(doc, 'Seat')));
    expect(by(out.doc, 'Seat').cuts).toHaveLength(1);
  });
});

describe('a joined Refine whose re-join would change a kept tenoned or mortised part names its kinds (fu 905 final review; fu 972)', () => {
  // Before the fix `joinChangedText` fell back to the box-joint sentence for a kept part with no finger sets, dovetails or
  // heads, so this read `… for its box joints …` of a part that has none. Measured by the final review's probe.
  // fu 970 residue (d), option 2 (spec D6): thinning `Lower` only re-cuts the kept part's joinery pocket, which the guard now
  // allows, so each case first comes back JOINED (rewritten from the old unjoined pin); the sentence is then pinned with the
  // guard FORCED to name the same part (as run.test.ts forces it for box joints).
  const lower = (t: number, z: number) => createBoard({ id: 'lo', name: 'Lower', posture: 'on-edge', rotation: 0, length: 10.5, width: t < 0.7 ? 2.5 : 3, thickness: t, position: [-5.25, 3, z - t / 2] });
  /** Joins `Lower` into what it meets by Add joinery (mortise-tenon 1/2"), then Refines with a model that thins it. */
  async function joinThenThin(mk: (t: number) => SloydDocument, force?: string) {
    const d0 = mk(0.75);
    const f0 = flatDocument(d0);
    const sites = findSites(f0).filter((s) => f0.boards[s.enter]!.name === 'Lower');
    expect(sites.length).toBeGreaterThan(0);
    const joiner = {
      userTurn: (text: string) => ({ role: 'user', text }), estimateCostUsd: () => 0,
      complete: vi.fn(async () => ({ json: { joints: sites.map((s) => ({ site: s.id, joint: 'mortise-tenon', tenonLength: 0.5 })) }, assistantTurn: {}, usage })),
    } as unknown as LlmClient;
    const j = await runJoinery(joiner, d0, new AbortController().signal, () => {});
    if (!('result' in j)) throw new Error(JSON.stringify(j));
    expect(j.result.applied.filter((a) => a.joint !== 'butt').length).toBeGreaterThan(0);
    const r = documentToDesign(mk(0.625), REFINE_MAX);
    if ('refused' in r) throw new Error(r.refused.message);
    const { client } = fakeClient([r.design]);
    if (force !== undefined) vi.mocked(fingerClaim.changedKept).mockImplementationOnce(() => force);
    const out = await go(client, j.result.doc);
    if ('refused' in out) throw new Error(out.refused.message);
    return { doc: j.result.doc, out };
  }
  /** D6: unforced, the run keeps its joints and `name` keeps its size, place and joint features; forced to name it, the sentence. */
  async function joinedThenForced(mk: (t: number) => SloydDocument, name: string) {
    const { doc, out } = await joinThenThin(mk);
    expect(out.joints?.notJoined).toBeUndefined();
    expect(out.joints!.kept).toBeGreaterThan(0);
    const by = (d: SloydDocument) => flatDocument(d).boards.find((b) => b.name === name)!;
    const pick = (b: Board) => ({ length: b.length, width: b.width, thickness: b.thickness, position: b.position, mortises: b.mortises, rectTenons: b.rectTenons });
    expect(pick(by(out.doc))).toEqual(pick(by(doc)));
    return (await joinThenThin(mk, name)).out;
  }

  it('at the ROOT: a mortised post', async () => {
    const mk = (t: number) => migrateDocument({ ...createDocument('Frame'), boards: [seat(), post('pa', 'Post A', -6, mA), post('pb', 'Post B', 6, mB), rail(), lower(t, 0)] });
    const out = await joinedThenForced(mk, 'Post A');
    expect(out.joints?.notJoined).toBe('Joinery would have changed Post A, which Refine keeps as it is for its mortise, so the design comes back unjoined.');
  });

  it('at the ROOT: a post with two mortises names them plural, by its own count (copy review fu 972)', async () => {
    const two = (id: string, name: string, x: number, m: Mortise) => ({ ...post(id, name, x, m), mortises: [m, { ...m, id: `${m.id}2`, station: 20 }] });
    const mk = (t: number) => migrateDocument({ ...createDocument('Frame'), boards: [seat(), two('pa', 'Post A', -6, mA), two('pb', 'Post B', 6, mB), rail(), lower(t, 0)] });
    const out = await joinedThenForced(mk, 'Post A');
    expect(out.joints?.notJoined).toBe('Joinery would have changed Post A, which Refine keeps as it is for its mortises, so the design comes back unjoined.');
  });

  it('in a kept assembly: a plain part of the tenoned base, named by its assembly\'s kind', async () => {
    const plain = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, 4.25] });
    const mk = (t: number) => migrateDocument({ ...createDocument('Stool'), boards: [seat(), lower(t, 5)],
      definitions: [{ id: 'dd', boards: [post('pa', 'Post A', -6, mA), post('pb', 'Post B', 6, mB), rail(), plain('pc', 'Post C', -6), plain('pd', 'Post D', 6)], instances: [], hardware: [] }],
      instances: [{ id: 'i1', name: 'Base', definition: 'dd', position: [0, 0, 0], rotation: 0 }] });
    const out = await joinedThenForced(mk, 'Base › Post C');
    expect(out.joints?.notJoined).toBe('Joinery would have changed Base › Post C, which Refine keeps as it is for its tenons and mortises, so the design comes back unjoined.');
  });

  it('in a kept assembly of mortised posts only: its kind, plural (`mortises`), never the part\'s own count', async () => {
    const plain = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, 4.25] });
    const bare = (): Board => { const { rectTenons: _t, ...r } = rail(); return r as Board; };
    const mk = (t: number) => migrateDocument({ ...createDocument('Stool'), boards: [seat(), lower(t, 5)],
      definitions: [{ id: 'dd', boards: [post('pa', 'Post A', -6, mA), post('pb', 'Post B', 6, mB), bare(), plain('pc', 'Post C', -6), plain('pd', 'Post D', 6)], instances: [], hardware: [] }],
      instances: [{ id: 'i1', name: 'Base', definition: 'dd', position: [0, 0, 0], rotation: 0 }] });
    const out = await joinedThenForced(mk, 'Base › Post C');
    expect(out.joints?.notJoined).toBe('Joinery would have changed Base › Post C, which Refine keeps as it is for its mortises, so the design comes back unjoined.');
  });
});
