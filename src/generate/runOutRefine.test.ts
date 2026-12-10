import { describe, expect, it, vi } from 'vitest';
import { runRefine } from './run';
import { REFINE_MAX, plainForRefine } from './refine';
import { documentToDesign } from '../document/refineDesign';
import { createBoard, createDocument, flatDocument, migrateDocument, writeBackFlat } from '../document/document';
import type { Board, FlatDocument, SloydDocument } from '../document/document';
import { applyJoints } from './joints/recipes';
import type { JointChoice, RunOutEnd } from './joints/recipes';
import { findSites, rangesOf } from './joints/sites';
import { defaultChoice } from './joints/choose';
import { GATE_REFUSAL, cutBox, gateUnjoin, readJoints } from './joints/unjoin';
import { pocketFor } from './joints/pocket';
import { applyDovetails, dovetailPlan } from '../document/dovetails';
import type { DovetailOptions } from '../document/dovetails';
import { dovetailsOf } from '../document/dovetailModel';
import { applyBoxJoints, boxJointPlan } from '../document/boxJoints';
import { designToDocument, toWireDesign } from '../document/generated';
import type { GeneratedDesign } from '../document/generated';
import type { LlmClient, LlmRequest, LlmResult } from '../llm/types';

/** fu 493 Task 2: a drawer whose bottom was joined BEFORE its corners were cut (the groove now runs out past the bottom), and a
 *  hand-cut run-out groove, are read back and re-joined by Refine; anything else stays as it was. */

const usage = { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 };
function fakeClient(steps: unknown[]) {
  let i = 0;
  const client: LlmClient = {
    userTurn: (text) => ({ role: 'user', text }),
    estimateCostUsd: () => 0,
    complete: vi.fn(async (_req: LlmRequest): Promise<LlmResult> => {
      const step = steps[Math.min(i, steps.length - 1)] as Partial<GeneratedDesign>;
      const turn = Object.freeze({ role: 'assistant', n: i++ });
      const json = step && Array.isArray(step.parts) && Array.isArray(step.assemblies) ? toWireDesign(step as GeneratedDesign) : step;
      return { json, assistantTurn: turn, usage };
    }),
  };
  return { client };
}
const RS = { instruction: 'change it', width: null, depth: null, height: null, detail: 'moderate' as const };
const go = (client: LlmClient, doc: SloydDocument) => runRefine(client, doc, RS, new AbortController().signal, () => {});
const plainEcho = (d: SloydDocument) => {
  const p = plainForRefine(d); if ('refused' in p) throw new Error(p.refused.message);
  const r = documentToDesign(p.plain, REFINE_MAX); if ('refused' in r) throw new Error(r.refused.message);
  return r.design;
};
const refused = (d: SloydDocument) => { const p = plainForRefine(d); return 'refused' in p ? p.refused.message : null; };

const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: 4, thickness: 0.5, position: [0.5, 0, z] });
const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 17, width: 4, thickness: 0.5, position: [x, 0, 0] });
const DRAWER = ['Drawer front', 'Drawer back', 'Drawer left', 'Drawer right'];
const IDS = ['df', 'db', 'dl', 'dr'];
const parts = (bottomWidth = 12): Board[] => [fb('df', 'Drawer front', 0), fb('db', 'Drawer back', 16.5), side('dl', 'Drawer left', 0), side('dr', 'Drawer right', 12.5),
  createBoard({ id: 'bt', name: 'Bottom', posture: 'flat', rotation: 90, length: 16, width: bottomWidth, thickness: 0.25, position: [0.5 + (12 - bottomWidth) / 2, 0.5, 0.5] })];

/** The drawer with its bottom joined by joinery's DEFAULT choices (a plain dado into the front and back), corners butt. */
function joinedFirst(bottomWidth = 12, runOut?: readonly RunOutEnd[]): SloydDocument {
  const before = migrateDocument({ ...createDocument('Drawer'), boards: parts(bottomWidth) });
  const flat = flatDocument(before);
  const sites = findSites(flat);
  const choices: JointChoice[] = sites.map((s) => {
    if (flat.boards[s.enter]!.name !== 'Bottom') return { site: s.id, joint: 'butt' };
    const c = defaultChoice(s, flat, sites);
    expect(c.joint).toBe('dado');
    return runOut ? { ...c, runOut } : c;
  });
  const joined = applyJoints(flat, sites, choices);
  expect(joined.skipped).toEqual([]);
  return migrateDocument(writeBackFlat(before, flat.boards, joined.doc.boards));
}
const dovetailed = (doc: SloydDocument, ids: string[], opts: Partial<DovetailOptions> = {}) => {
  const plan = dovetailPlan(doc, ids, { slope: 8, count: null, swap: false, ...opts });
  if (typeof plan === 'string') throw new Error(plan);
  return migrateDocument(applyDovetails(doc, plan));
};
const boxJointed = (doc: SloydDocument) => {
  const plan = boxJointPlan(doc, IDS, { width: 0.5, swap: false });
  if (typeof plan === 'string') throw new Error(plan);
  return migrateDocument(applyBoxJoints(doc, plan));
};
const board = (d: FlatDocument, n: string) => d.boards.find((b) => b.name === n)!;
/** Ids ignored: a part's (a plain part comes back from the model's design with a new one) and every cut's. */
const noCutIds = ({ id: _bid, ...b }: Board) => ({ ...b, cuts: b.cuts.map(({ id: _id, ...c }) => c) });
const sortCuts = (b: Board) => ({ ...noCutIds(b), cuts: noCutIds(b).cuts.map((c) => JSON.stringify(c)).sort() });

async function refinedUnchanged(doc: SloydDocument) {
  expect(refused(doc)).toBeNull();
  const { client } = fakeClient([plainEcho(doc)]);
  const out = await go(client, doc);
  if ('refused' in out) throw new Error(out.refused.message);
  expect(out.joints!.notJoined).toBeUndefined();
  expect(out.joints!.kept).toBe(2);
  const [fo, fd] = [flatDocument(out.doc), flatDocument(doc)];
  for (const n of [...DRAWER, 'Bottom']) {
    expect(sortCuts(board(fo, n)), n).toEqual(sortCuts(board(fd, n)));
    expect(dovetailsOf(board(fo, n)), n).toEqual(dovetailsOf(board(fd, n)));
  }
}

describe('join the bottom first, then cut the corners: Refine reads the run-out groove (fu 493)', () => {
  it('the fixture: before the corners the strict reading proves; after, the grooves run past the bottom', () => {
    const j = joinedFirst();
    expect(refused(j)).toBeNull();
    const d = dovetailed(j, IDS);
    const f = board(flatDocument(d), 'Drawer front');
    expect([f.position[0], f.length]).toEqual([0, 13]);
    const g = cutBox(f, f.cuts[0]!);
    expect([g.min[0], g.max[0]]).toEqual([0, 13]);
  });
  it('through dovetails', async () => { await refinedUnchanged(dovetailed(joinedFirst(), IDS)); });
  it('half-blind dovetails', async () => { await refinedUnchanged(dovetailed(joinedFirst(), IDS, { joint: 'half-blind', lap: null })); });
  it('lipped dovetails', async () => { await refinedUnchanged(dovetailed(joinedFirst(), IDS, { joint: 'lipped', lap: null })); });
  it('box joints', async () => { await refinedUnchanged(boxJointed(joinedFirst())); });

  it('one corner only (Front and Left): the Front\'s groove runs out at ONE end, recorded as that end alone', async () => {
    const d = dovetailed(joinedFirst(), ['df', 'dl']);
    const g = gateUnjoin(flatDocument(d));
    if ('refused' in g) throw new Error(g.refused);
    const front = g.joints.find((j) => j.receive === 'Drawer front')!;
    expect(front.choice.runOut).toEqual(['min']);
    expect(g.joints.find((j) => j.receive === 'Drawer back')!.choice.runOut).toBeUndefined();
    const { client } = fakeClient([plainEcho(d)]);
    const out = await go(client, d);
    if ('refused' in out) throw new Error(out.refused.message);
    expect(out.joints!.notJoined).toBeUndefined();
    for (const n of ['Drawer front', 'Drawer back']) expect(sortCuts(board(flatDocument(out.doc), n)), n).toEqual(sortCuts(board(flatDocument(d), n)));
  });
});

describe('a hand-cut run-out groove, no corners (fu 493 as first recorded)', () => {
  // An 11" bottom in a 12" front: the groove is stopped 1/2" short of each end unless it runs out.
  it('one end and both ends: Refine is not refused and re-cuts the groove exactly', async () => {
    for (const runOut of [['max'], ['min', 'max']] as RunOutEnd[][]) {
      const doc = joinedFirst(11, runOut);
      const g = gateUnjoin(flatDocument(doc));
      if ('refused' in g) throw new Error(`${runOut}: ${g.refused}`);
      expect(g.joints.map((j) => j.choice.runOut)).toEqual([runOut, runOut]);
      await refinedUnchanged(doc);
    }
  });
  it('a stopped groove (no run-out) still reads strictly, with no runOut', () => {
    const g = gateUnjoin(flatDocument(joinedFirst(11)));
    if ('refused' in g) throw new Error(g.refused);
    expect(g.joints.map((j) => j.choice.runOut)).toEqual([undefined, undefined]);
  });
});

describe('still refused (fu 493)', () => {
  /** The 11" drawer with the Front's groove replaced by a pocket over `box` (world), as a hand edit would leave it. */
  const editedGroove = (edit: (g: { min: number[]; max: number[] }) => void) => {
    const doc = joinedFirst(11);
    const flat = flatDocument(doc);
    const f = board(flat, 'Drawer front');
    const g = cutBox(f, f.cuts[0]!);
    const box = { min: [...g.min], max: [...g.max] } as typeof g;
    edit(box);
    const boards = flat.boards.map((b) => (b.name === 'Drawer front' ? { ...b, cuts: [pocketFor(b, box)] } : b));
    return migrateDocument(writeBackFlat(doc, flat.boards, boards));
  };
  it('a groove past the bottom but stopping 1/4" short of the Front\'s end', () => {
    expect(refused(editedGroove((b) => { b.max[0] = 12.25; }))).toBe(GATE_REFUSAL);
  });
  it('a groove run out across the Front\'s WIDTH (to its top edge), not its length', () => {
    expect(refused(editedGroove((b) => { b.max[1] = 4; }))).toBe(GATE_REFUSAL);
  });
});

describe('the run-out reading is a fallback only (fu 493)', () => {
  it('a joined cabinet reads exactly as the strict reading, with no runOut', () => {
    const bp = (name: string, at: [number, number, number], size: [number, number, number]) =>
      ({ name, role: '', miters: [], bevels: [], chamfers: [], holes: [], bands: [], tapers: [], material: 'pine', at: { x: at[0], y: at[1], z: at[2] }, size: { x: size[0], y: size[1], z: size[2] } });
    const flat = flatDocument(designToDocument({ name: 'Case', assemblies: [], parts: [
      bp('Left side', [0, 0, 0], [0.75, 30, 11.25]), bp('Right side', [20.75, 0, 0], [0.75, 30, 11.25]),
      bp('Bottom', [0.75, 0, 0], [20, 0.75, 11.25]), bp('Top', [0.75, 29.25, 0], [20, 0.75, 11.25]), bp('Shelf', [0.75, 15, 0], [20, 0.75, 11.25]),
      bp('Back', [0, 0, 11.25], [21.5, 30, 0.25]),
    ] } as GeneratedDesign).doc);
    const sites = findSites(flat);
    const joined = flatDocument(migrateDocument(applyJoints(flat, sites, sites.map((s) => defaultChoice(s, flat, sites))).doc));
    const g = gateUnjoin(joined);
    const strict = readJoints(joined);
    if ('refused' in g || 'refused' in strict) throw new Error('refused');
    expect(g.joints.length).toBeGreaterThan(0);
    expect(g.joints).toEqual(strict.joints);
    expect(g.joints.every((j) => j.choice.runOut === undefined)).toBe(true);
  });
});

describe('a recorded run-out is judged against features (fu 493 final review)', () => {
  it('the model drills a hole in the run-out stretch: the run-out is not kept, so the groove never cuts the hole', async () => {
    const doc = joinedFirst(11, ['max']); // the groove runs out from x 12 (the bottom's edge) to 12.5 (the Front's end)
    const design = plainEcho(doc);
    const front = design.parts.find((p) => p.name === 'Drawer front')!;
    // Through the Front's thickness at x 12.25 (0.25 past the bottom), at the groove's height.
    front.holes = [{ face: '-z', diameter: 0.125, depth: 0, through: true, offset: { x: 12.25 - front.at.x, y: 0.625 - front.at.y, z: 0 }, toward: '+x', count: 1, pitch: 0 }];
    const { client } = fakeClient([design, { nonsense: true }]);
    const out = await go(client, doc);
    if ('refused' in out) throw new Error(out.refused.message);
    const f = board(flatDocument(out.doc), 'Drawer front');
    expect(f.holes).toHaveLength(1);
    const g = cutBox(f, f.cuts[0]!);
    expect(g.max[0]).toBeLessThanOrEqual(12 + 1e-9);
  });
});

describe('Refine straight after Dovetail, the document as the planner left it (fu 493 browser check)', () => {
  // The browser check's first Refine came back unjoined: the planner writes a dovetail's fields in another ORDER than the
  // loader does, and the kept-part guard compared dovetails as JSON strings. The fixtures above migrate after cornering,
  // which hid it; this one does not.
  it('not migrated after the corners: the joints are kept', async () => {
    const j = joinedFirst();
    const plan = dovetailPlan(j, IDS, { slope: 8, count: null, swap: false, joint: 'keep' });
    if (typeof plan === 'string') throw new Error(plan);
    const doc = applyDovetails(j, plan);
    const f = board(flatDocument(doc), 'Drawer front');
    const g = board(flatDocument(migrateDocument(JSON.parse(JSON.stringify(doc)))), 'Drawer front');
    // The precondition this test exists for: same dovetails, different field order.
    expect(dovetailsOf(f)).toEqual(dovetailsOf(g));
    expect(JSON.stringify(dovetailsOf(f))).not.toBe(JSON.stringify(dovetailsOf(g)));
    await refinedUnchanged(doc);
  });
});

/** fu 986: the bottom joined with a STOPPED dado (stopped at `at` on X, the smallest inset), corners butt; `runOut` as `joinedFirst`. */
function joinedStopped(at: RunOutEnd, bottomWidth = 12, runOut?: readonly RunOutEnd[]): SloydDocument {
  const before = migrateDocument({ ...createDocument('Drawer'), boards: parts(bottomWidth) });
  const flat = flatDocument(before);
  const sites = findSites(flat);
  const choices: JointChoice[] = sites.map((s) => {
    if (flat.boards[s.enter]!.name !== 'Bottom') return { site: s.id, joint: 'butt' };
    const e = s.stopEnds.find((x) => x.axis === 0 && x.end === at)!;
    const r = rangesOf(s, flat);
    const c: JointChoice = { site: s.id, joint: 'stopped-dado', depth: r.dadoDepth[0], stopAt: e, inset: r.inset(e)[0] };
    return runOut ? { ...c, runOut } : c;
  });
  const joined = applyJoints(flat, sites, choices);
  expect(joined.skipped).toEqual([]);
  return migrateDocument(writeBackFlat(before, flat.boards, joined.doc.boards));
}
const other = (e: RunOutEnd): RunOutEnd => (e === 'min' ? 'max' : 'min');

describe('a STOPPED-dado bottom joined first, then the corners: Refine reads the run-out (fu 986)', () => {
  for (const at of ['min', 'max'] as const) {
    it(`stopped at X ${at}: the fixture reads strictly before the corners; after, the groove runs out at the other end only`, () => {
      const j = joinedStopped(at);
      expect(refused(j)).toBeNull();
      const s = gateUnjoin(flatDocument(j));
      if ('refused' in s) throw new Error(s.refused);
      expect(s.joints.map((x) => [x.choice.joint, x.choice.runOut])).toEqual([['stopped-dado', undefined], ['stopped-dado', undefined]]);
      const d = dovetailed(j, IDS);
      const g = gateUnjoin(flatDocument(d));
      if ('refused' in g) throw new Error(g.refused);
      expect(g.joints.map((x) => [x.choice.joint, x.choice.stopAt, x.choice.runOut]))
        .toEqual([0, 1].map(() => ['stopped-dado', { axis: 0, end: at }, [other(at)]]));
    });
    it(`stopped at X ${at}: through, half-blind and lipped dovetails and box joints`, async () => {
      await refinedUnchanged(dovetailed(joinedStopped(at), IDS));
      await refinedUnchanged(dovetailed(joinedStopped(at), IDS, { joint: 'half-blind', lap: null }));
      await refinedUnchanged(dovetailed(joinedStopped(at), IDS, { joint: 'lipped', lap: null }));
      await refinedUnchanged(boxJointed(joinedStopped(at)));
    });
  }
  it('one corner only, at the stopped end: nothing runs out, and the kept stop end (no longer flush) is kept', async () => {
    // Front and Left: the Front grows at its min end, where its groove is stopped; the groove's max end is unchanged. The
    // strict reading proves, but the Refine side's site offers no stop at the Front's min end any more (the Bottom is 1/2" in
    // from it), so before fu 986 the kept joint was re-chosen and the drawer came back unjoined (master's behaviour too).
    const d = dovetailed(joinedStopped('min'), ['df', 'dl']);
    const g = gateUnjoin(flatDocument(d));
    if ('refused' in g) throw new Error(g.refused);
    expect(g.joints.map((x) => x.choice.runOut)).toEqual([undefined, undefined]);
    const { client } = fakeClient([plainEcho(d)]);
    const out = await go(client, d);
    if ('refused' in out) throw new Error(out.refused.message);
    expect(out.joints!.notJoined).toBeUndefined();
    expect(out.joints!.kept).toBe(2);
    for (const n of [...DRAWER, 'Bottom']) expect(sortCuts(board(flatDocument(out.doc), n)), n).toEqual(sortCuts(board(flatDocument(d), n)));
  });
  it('one corner only, at the open end: that end alone runs out', async () => {
    const d = dovetailed(joinedStopped('min'), ['df', 'dr']);
    const g = gateUnjoin(flatDocument(d));
    if ('refused' in g) throw new Error(g.refused);
    expect(g.joints.find((j) => j.receive === 'Drawer front')!.choice.runOut).toEqual(['max']);
    expect(g.joints.find((j) => j.receive === 'Drawer back')!.choice.runOut).toBeUndefined();
    const { client } = fakeClient([plainEcho(d)]);
    const out = await go(client, d);
    if ('refused' in out) throw new Error(out.refused.message);
    expect(out.joints!.notJoined).toBeUndefined();
    for (const n of ['Drawer front', 'Drawer back']) expect(sortCuts(board(flatDocument(out.doc), n)), n).toEqual(sortCuts(board(flatDocument(d), n)));
  });
  it('the recipe never runs a groove out over its own stop', () => {
    // A recorded run-out at the stopped end (not one the read-back writes) is ignored there: the groove stays stopped.
    const plain = flatDocument(joinedStopped('min'));
    const both = flatDocument(joinedStopped('min', 12, ['min', 'max']));
    const f0 = cutBox(board(plain, 'Drawer front'), board(plain, 'Drawer front').cuts[0]!);
    const f1 = cutBox(board(both, 'Drawer front'), board(both, 'Drawer front').cuts[0]!);
    expect(f0.min[0]).toBe(0.75);
    expect(f1.min[0]).toBe(0.75);
    expect(f1.max[0]).toBe(12.5);
  });
  it('still refused: a stopped groove past the bottom but short of the Front\'s open end', () => {
    const doc = dovetailed(joinedStopped('min'), IDS);
    const flat = flatDocument(doc);
    const f = board(flat, 'Drawer front');
    const k = f.cuts.findIndex((c) => { const b = cutBox(f, c); return b.max[0] - b.min[0] > 6; });
    const g = cutBox(f, f.cuts[k]!);
    expect([g.min[0], g.max[0]]).toEqual([0.75, 13]);
    const box = { min: [...g.min], max: [...g.max] } as typeof g;
    box.max[0] = 12.75;
    const boards = flat.boards.map((b) => (b.name === 'Drawer front' ? { ...b, cuts: b.cuts.map((c, i) => (i === k ? pocketFor(b, box) : c)) } : b));
    expect(refused(migrateDocument(writeBackFlat(doc, flat.boards, boards)))).toBe(GATE_REFUSAL);
  });
});


describe('a kept joint is judged at its own size, not the largest (fu 421)', () => {
  // `featureAllowed` trials each kind at the size that reaches furthest (the deepest dado, the longest tenon, the smallest stop
  // inset). A hole the model adds where only that size would reach must not re-choose a kept joint that clears it.
  type Hole = NonNullable<GeneratedDesign['parts'][number]['holes']>[number];
  const blind = (face: Hole['face'], depth: number, at: { x: number; y: number; z: number }, p: { at: { x: number; y: number; z: number } }): Hole =>
    ({ face, diameter: 0.125, depth, through: false, offset: { x: at.x - p.at.x, y: at.y - p.at.y, z: at.z - p.at.z }, toward: face === '-x' ? '+y' : '+x', count: 1, pitch: 0 });
  const cutsOf = (b: Board) => sortCuts(b).cuts;
  const refineWith = async (doc: SloydDocument, part: string, hole: (p: GeneratedDesign['parts'][number]) => Hole) => {
    const design = plainEcho(doc);
    const p = design.parts.find((x) => x.name === part)!;
    p.holes = [hole(p)];
    const { client } = fakeClient([design, { nonsense: true }]);
    const out = await go(client, doc);
    if ('refused' in out) throw new Error(out.refused.message);
    return out;
  };

  it('a stopped dado whose stop end the largest trial drops: kept, the hole drilled', async () => {
    // Stopped at the Front's min X end (the groove runs to x 12.5, its floor at z 0.375 for the kept 1/8" depth). A blind hole
    // 5/16" in from the Front's outside (z 0 to 0.3125) at x 12.4: the trial stopped at min runs to the end at 1/4" deep (floor
    // z 0.25) and meets it, so that end is dropped; the kept groove clears it by 1/16".
    const doc = joinedStopped('min');
    const out = await refineWith(doc, 'Drawer front', (p) => blind('-z', 0.3125, { x: 12.4, y: 0.625, z: 0 }, p));
    expect(out.joints!.notJoined).toBeUndefined();
    expect(out.joints!.kept).toBe(2);
    // No ruled-out line for the kept joint's site: it was ruled out only at the largest size (it read "left as a butt").
    expect(out.joints!.notes).toEqual([]);
    const [fo, fd] = [flatDocument(out.doc), flatDocument(doc)];
    expect(board(fo, 'Drawer front').holes).toHaveLength(1);
    for (const n of [...DRAWER, 'Bottom']) expect(cutsOf(board(fo, n)), n).toEqual(cutsOf(board(fd, n)));
  });

  it('a plain dado shallower than the deepest: kept', async () => {
    // The default dado is 3/16" deep (floor z 0.3125); a hole 0.28" in from the outside at mid-length clears it by 1/32", but
    // the deepest (1/4", floor z 0.25) meets it.
    const doc = joinedFirst();
    const out = await refineWith(doc, 'Drawer front', (p) => blind('-z', 0.28, { x: 6, y: 0.625, z: 0 }, p));
    expect(out.joints!.notJoined).toBeUndefined();
    expect(out.joints!.kept).toBe(2);
    // No ruled-out line for the kept joint's site: it was ruled out only at the largest size (it read "left as a butt").
    expect(out.joints!.notes).toEqual([]);
    const [fo, fd] = [flatDocument(out.doc), flatDocument(doc)];
    for (const n of [...DRAWER, 'Bottom']) expect(cutsOf(board(fo, n)), n).toEqual(cutsOf(board(fd, n)));
  });

  it('a tenon shorter than the longest: kept', async () => {
    // A 10" rail between two 1-1/2" legs: joinery's default tenons are 1" (the mortise from x 0.5 to 1.5 in the left leg), the
    // longest 1-1/4" (to x 0.25). A hole 3/8" in from the leg's outside (x 0 to 0.375) at the mortise's centre clears the kept
    // tenon by 1/8" and meets the longest.
    const before = migrateDocument({ ...createDocument('T'), boards: [
      createBoard({ id: 'lg', name: 'Leg', posture: 'upright', length: 20, width: 1.5, thickness: 1.5, position: [0, 0, 0] }),
      createBoard({ id: 'lr', name: 'Leg R', posture: 'upright', length: 20, width: 1.5, thickness: 1.5, position: [11.5, 0, 0] }),
      createBoard({ id: 'rl', name: 'Rail', posture: 'on-edge', rotation: 0, length: 10, width: 3, thickness: 0.75, position: [1.5, 15, 0.375] })] });
    const flat = flatDocument(before);
    const sites = findSites(flat);
    const choices = sites.map((st) => defaultChoice(st, flat, sites));
    expect(choices.map((c) => [c.joint, c.tenonLength])).toEqual([['mortise-tenon', 1], ['mortise-tenon', 1]]);
    expect(sites.map((st) => rangesOf(st, flat).tenonLength[1])).toEqual([1.25, 1.25]);
    const doc = migrateDocument(writeBackFlat(before, flat.boards, applyJoints(flat, sites, choices).doc.boards));
    const out = await refineWith(doc, 'Leg', (p) => blind('-x', 0.375, { x: 0, y: 16.5, z: 0.75 }, p));
    expect(out.joints!.notJoined).toBeUndefined();
    expect(out.joints!.kept).toBe(2);
    // No ruled-out line for the kept joint's site: it was ruled out only at the largest size (it read "left as a butt").
    expect(out.joints!.notes).toEqual([]);
    const [fo, fd] = [flatDocument(out.doc), flatDocument(doc)];
    expect(board(fo, 'Leg').holes).toHaveLength(1);
    for (const n of ['Leg', 'Leg R', 'Rail']) expect(cutsOf(board(fo, n)), n).toEqual(cutsOf(board(fd, n)));
  });

  it('a hole the kept size ALSO meets: the joint is chosen again, and no groove cuts the hole', async () => {
    // As the first case, the hole 7/16" in (to z 0.4375): past the kept groove's floor (z 0.375), so it is not kept.
    const doc = joinedStopped('min');
    const out = await refineWith(doc, 'Drawer front', (p) => blind('-z', 0.4375, { x: 12.4, y: 0.625, z: 0 }, p));
    expect(out.joints!.kept).toBe(1);
    expect(out.joints!.notes).toEqual(['Bottom → Drawer front: dado ruled out — Drawer front\'s holes are in the way.']);
    const f = board(flatDocument(out.doc), 'Drawer front');
    expect(f.holes).toHaveLength(1);
    // No cut of the Front reaches the hole (x 12.3375 to 12.4625, y 0.5625 to 0.6875, z 0 to 0.4375).
    for (const c of f.cuts) {
      const g = cutBox(f, c);
      const meets = g.max[0] > 12.3375 && g.min[0] < 12.4625 && g.max[1] > 0.5625 && g.min[1] < 0.6875 && g.min[2] < 0.4375;
      expect(meets).toBe(false);
    }
  });
});
