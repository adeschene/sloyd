import { describe, expect, it, vi } from 'vitest';
import { designToDocument } from '../../document/generated';
import type { GeneratedPart } from '../../document/generated';
import { flatDocument, migrateDocument, worldParts, writeBackFlat } from '../../document/document';
import type { FlatDocument, Mortise, SloydDocument } from '../../document/document';
import { checkDesign } from '../../document/designCheck';
import { problemKey } from '../run';
import { plainForRefine } from '../refine';
import { applyJoints } from './recipes';
import type { JointChoice } from './recipes';
import { findSites, rangesOf } from './sites';
import type { Site } from './sites';
import { defaultChoice, validChoice } from './choose';
import { featureAllowed } from './featureZones';
import { sameJoined } from './unjoin';
import { narrowSites } from './alreadyJoined';
import { biscuitJoints, splineJoints } from '../../document/splines';
import { keyJoints } from '../../document/keyedMiters';
import { biscuitCarcase, keyedBoxBottomUnder, keyedBoxWithDivider, splinedBoxWithDivider } from './slotJoineryFixtures';
import { runRefine } from '../run';
import { REFINE_MAX } from '../refine';
import { documentToDesign } from '../../document/refineDesign';
import { toWireDesign } from '../../document/generated';
import type { GeneratedDesign } from '../../document/generated';
import type { LlmClient, LlmResult } from '../../llm/types';

// Code review R6 (2026-11-22, §5): ANY Add joinery output over a valid choice set must pass Refine's read-back
// (`plainForRefine`, whose core is `gateUnjoin`). G1: the read-back took a wide back's rabbets for dadoes, so Refine refused
// the output of joinery's own defaults. The fixtures vary what the older ones never did: the back's aspect (tall, wide,
// square), the top and bottom over or between the sides, set-back shelves and backs, metric stock, assemblies, twin
// placements of one definition and a turned placement.

type P = [string, [number, number, number], [number, number, number]];
const part = ([name, at, size]: P): GeneratedPart =>
  ({ name, role: '', material: 'pine', at: { x: at[0], y: at[1], z: at[2] }, size: { x: size[0], y: size[1], z: size[2] } }) as GeneratedPart;
const exactOf = (ps: P[]) => new Set(ps.flatMap(([, a, s]) => [...a, ...s]));
const loose = (name: string, ps: P[]): SloydDocument => {
  const c = designToDocument({ name, parts: ps.map(part), assemblies: [] }, { centre: false, exact: exactOf(ps) });
  if (c.rejected.length) throw new Error(`fixture rejected: ${JSON.stringify(c.rejected)}`);
  return c.doc;
};
/** The parts as one assembly placed at each origin (twins of one definition). */
const assembled = (name: string, ps: P[], at: [number, number, number][]): SloydDocument => {
  const c = designToDocument({ name, parts: [], assemblies: [{ name: 'Case', parts: ps.map(part), placements: at.map((a, i) => ({ name: `Case ${i + 1}`, at: { x: a[0], y: a[1], z: a[2] } })) }] },
    { centre: false, exact: new Set([...exactOf(ps), ...at.flat()]) });
  if (c.rejected.length) throw new Error(`fixture rejected: ${JSON.stringify(c.rejected)}`);
  return c.doc;
};

const T = 0.75; const B = 0.25;
/** A carcass: sides, top and bottom (between the sides, or over them), shelves, and a back on the rear (or set in between the sides). */
function carcass(o: { w: number; h: number; d: number; over?: boolean; shelves?: number; shelfSetBack?: number; backIn?: boolean; t?: number; b?: number }): P[] {
  const t = o.t ?? T; const b = o.b ?? B;
  const ps: P[] = [];
  if (o.over) {
    ps.push(['Left side', [0, t, 0], [t, o.h - 2 * t, o.d]], ['Right side', [o.w - t, t, 0], [t, o.h - 2 * t, o.d]],
      ['Bottom', [0, 0, 0], [o.w, t, o.d]], ['Top', [0, o.h - t, 0], [o.w, t, o.d]]);
  } else {
    ps.push(['Left side', [0, 0, 0], [t, o.h, o.d]], ['Right side', [o.w - t, 0, 0], [t, o.h, o.d]],
      ['Bottom', [t, 0, 0], [o.w - 2 * t, t, o.d]], ['Top', [t, o.h - t, 0], [o.w - 2 * t, t, o.d]]);
  }
  const n = o.shelves ?? 0; const sb = o.shelfSetBack ?? 0;
  for (let i = 1; i <= n; i++) ps.push([`Shelf ${i}`, [t, Math.round((o.h * i) / (n + 1)), sb], [o.w - 2 * t, t, o.d - sb]]);
  if (o.backIn) {
    // Set in between the sides (full depth), flush with their rear edges; the top, bottom and shelves start in front of it.
    if (o.over) throw new Error('a set-in back is between the sides');
    for (const p of ps) if (!p[0].endsWith('side')) { p[1][2] += b; p[2][2] -= b; }
    ps.push(['Back', [t, 0, 0], [o.w - 2 * t, o.h, b]]);
  } else ps.push(['Back', [0, 0, -b], [o.w, o.h, b]]);
  return ps;
}
const mm = (v: number) => v / 25.4;

const FIXTURES: [string, () => SloydDocument][] = [
  ['tall bookcase (31.5 × 72 back)', () => loose('Bookcase', carcass({ w: 31.5, h: 72, d: 11.25, shelves: 2 }))],
  ['wide cabinet (36 × 30 back)', () => loose('Cabinet', carcass({ w: 36, h: 30, d: 16, shelves: 1 }))],
  ['square cabinet (30 × 30 back)', () => loose('Cube', carcass({ w: 30, h: 30, d: 12 }))],
  ['wide, top and bottom over the sides', () => loose('Capped', carcass({ w: 36, h: 30, d: 16, over: true }))],
  ['tall, top and bottom over the sides', () => loose('CappedTall', carcass({ w: 24, h: 60, d: 12, over: true }))],
  ['wide, set-back shelf', () => loose('SetBack', carcass({ w: 40, h: 24, d: 14, shelves: 1, shelfSetBack: 1 }))],
  ['tall, back set in', () => loose('BackIn', carcass({ w: 24, h: 48, d: 12, shelves: 1, backIn: true }))],
  ['wide, back set in', () => loose('BackInWide', carcass({ w: 48, h: 20, d: 12, backIn: true }))],
  ['metric wide cabinet', () => loose('Metric', carcass({ w: mm(900), h: mm(720), d: mm(400), shelves: 1, t: mm(18), b: mm(6) }))],
  ['drawer box, bottom under the sides', () => loose('Drawer', [
    ['Bottom', [0, 0, 0], [18, 0.25, 14]], ['Front', [0, 0.25, 13.5], [18, 4, 0.5]], ['Back', [0, 0.25, 0], [18, 4, 0.5]],
    ['Left', [0, 0.25, 0.5], [0.5, 4, 13]], ['Right', [17.5, 0.25, 0.5], [0.5, 4, 13]]])],
  ['shallow tray, bottom wider than deep', () => loose('Tray', [
    ['Bottom', [0, 0, 0], [10, 0.25, 24]], ['Front', [0, 0.25, 23.5], [10, 3, 0.5]], ['Back', [0, 0.25, 0], [10, 3, 0.5]],
    ['Left', [0, 0.25, 0.5], [0.5, 3, 23]], ['Right', [9.5, 0.25, 0.5], [0.5, 3, 23]]])],
  ['table', () => loose('Table', [
    ['Leg FL', [0, 0, 0], [1.75, 28, 1.75]], ['Leg FR', [34.25, 0, 0], [1.75, 28, 1.75]], ['Leg BL', [0, 0, 18.25], [1.75, 28, 1.75]], ['Leg BR', [34.25, 0, 18.25], [1.75, 28, 1.75]],
    ['Front apron', [1.75, 24, 0], [32.5, 4, 0.75]], ['Back apron', [1.75, 24, 19.25], [32.5, 4, 0.75]],
    ['Left apron', [0, 24, 1.75], [0.75, 4, 16.5]], ['Right apron', [35.25, 24, 1.75], [0.75, 4, 16.5]],
    ['Top', [-1, 28, -1], [38, 0.75, 22]]])],
  ['laps', () => loose('Laps', [
    ['Foot A', [0, 0, 0], [3, 1.5, 3]], ['Foot B', [21, 0, 0], [3, 1.5, 3]], ['Foot C', [0, 0, 21], [3, 1.5, 3]], ['Foot D', [21, 0, 21], [3, 1.5, 3]],
    ['Stretcher X1', [0, 1.5, 0.75], [24, 0.75, 1.5]], ['Stretcher X2', [0, 1.5, 21.75], [24, 0.75, 1.5]],
    ['Stretcher Z1', [0.75, 2.25, 0], [1.5, 0.75, 24]], ['Stretcher Z2', [21.75, 2.25, 0], [1.5, 0.75, 24]]])],
  ['one placement of a wide cabinet', () => assembled('One', carcass({ w: 36, h: 30, d: 16 }), [[0, 0, 0]])],
  ['twin placements of a wide cabinet', () => assembled('Twins', carcass({ w: 36, h: 30, d: 16, shelves: 1 }), [[0, 0, 0], [48, 0, 0]])],
  ['twin placements, the second turned 90°', () => {
    const doc = assembled('Turned', carcass({ w: 36, h: 30, d: 16 }), [[0, 0, 0], [60, 0, 0]]);
    return { ...doc, instances: doc.instances.map((x, i) => (i === 1 ? { ...x, rotation: 90 as const } : x)) };
  }],
  ['twin placements, the second mirrored', () => {
    // Reflected across its own X before it is placed, the copy spans 48–84.
    const doc = assembled('Mirror', carcass({ w: 36, h: 30, d: 16, shelves: 1 }), [[0, 0, 0], [84, 0, 0]]);
    return { ...doc, instances: doc.instances.map((x, i) => (i === 1 ? { ...x, mirrored: true } : x)) };
  }],
  ['twin placements, the second turned 180°', () => {
    const doc = assembled('Half', carcass({ w: 30, h: 30, d: 12, over: true }), [[0, 0, 0], [60, 0, 0]]);
    return { ...doc, instances: doc.instances.map((x, i) => (i === 1 ? { ...x, rotation: 180 as const } : x)) };
  }],
];

let seed = 20261123;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
/** An end of the range, or a 1/16" step inside it. */
const inRange = ([lo, hi]: [number, number]) => pick([lo, hi, lo + Math.floor(rnd() * (Math.round((hi - lo) * 16) + 1)) / 16]);
function randomChoice(s: Site, flat: FlatDocument): JointChoice {
  const j = pick(s.allowed);
  const r = rangesOf(s, flat);
  switch (j) {
    case 'mortise-tenon': return { site: s.id, joint: j, tenonLength: inRange(r.tenonLength) };
    case 'dado': return { site: s.id, joint: j, depth: inRange(r.dadoDepth) };
    case 'stopped-dado': { const at = pick(s.stopEnds); return { site: s.id, joint: j, depth: inRange(r.dadoDepth), stopAt: at, inset: inRange(r.inset(at)) }; }
    case 'rabbet': return { site: s.id, joint: j, depth: inRange(r.rabbetDepth) };
    default: return { site: s.id, joint: j };
  }
}

const RUNS = 40;

/** Joins `doc` as runJoinery's build does (narrowed sites, written back into the tree) and reads it back as Refine does. */
function trial(doc: SloydDocument, flat: FlatDocument, sites: Site[], choices: JointChoice[], old: Set<string>) {
  const joined = applyJoints(flat, sites, choices);
  const limits = { width: null, depth: null, height: null, maxParts: flat.boards.length };
  const clean = checkDesign(flatDocument(joined.doc), limits).every((v) => old.has(problemKey(v)));
  const tree = migrateDocument(writeBackFlat(doc, flat.boards, worldParts(joined.doc)));
  const base = plainForRefine(tree);
  return { clean, refused: 'refused' in base ? base.refused.message : null };
}

describe('Refine reads back every Add joinery output (code review R6)', () => {
  for (const [name, make] of FIXTURES) {
    it(name, () => {
      const doc = make();
      const flat = flatDocument(doc);
      const { sites } = featureAllowed(flat, findSites(flat));
      expect(sites.length).toBeGreaterThan(0);
      const old = new Set(checkDesign(flat, { width: null, depth: null, height: null, maxParts: flat.boards.length }).map(problemKey));
      // A sound fixture: nothing overlaps or floats before joinery (a mirrored copy placed over its twin once did).
      expect([...old]).toEqual([]);
      const sets: JointChoice[][] = [sites.map((s) => defaultChoice(s, flat, sites))];
      for (let n = 0; n < RUNS; n++) sets.push(sites.map((s) => { const c = randomChoice(s, flat); return validChoice(c, s, flat) ? c : { site: s.id, joint: 'butt' as const }; }));
      const failures: string[] = [];
      let cleanRuns = 0;
      for (const [i, choices] of sets.entries()) {
        const r = trial(doc, flat, sites, choices, old);
        if (r.clean) cleanRuns++;
        if (r.refused !== null) failures.push(`${i === 0 ? 'defaults' : `run ${i}`}${r.clean ? '' : ' (introduces a problem)'}: ${r.refused}\n    ${JSON.stringify(choices.filter((c) => c.joint !== 'butt'))}`);
      }
      // The defaults must be clean, or the fixture is not testing what it claims.
      expect(trial(doc, flat, sites, sets[0]!, old).clean).toBe(true);
      expect(cleanRuns).toBeGreaterThan(RUNS / 4);
      expect(failures.slice(0, 5)).toEqual([]);
    });
  }
});

// The shrunk cases, one per mechanism (the property above found them; these pin them without a seed or a run count).
describe('the smallest joined designs each mechanism refused (code review R6)', () => {
  type Pick = Record<string, Omit<JointChoice, 'site'>>;
  /** Join `doc` with only the named sites (`Enter->Receive`) non-butt, write back, read back as Refine does. */
  function readBack(doc: SloydDocument, pick: Pick): string | null {
    const flat = flatDocument(doc);
    const { sites } = featureAllowed(flat, findSites(flat));
    const name = (s: Site) => `${flat.boards[s.enter]!.name}->${flat.boards[s.receive]!.name}`;
    for (const k of Object.keys(pick)) expect(sites.map(name)).toContain(k);
    const choices = sites.map((s) => { const c = pick[name(s)]; const ch = c ? { site: s.id, ...c } : { site: s.id, joint: 'butt' as const }; expect(validChoice(ch, s, flat)).toBe(true); return ch; });
    const old = new Set(checkDesign(flat, { width: null, depth: null, height: null, maxParts: flat.boards.length }).map(problemKey));
    const r = trial(doc, flat, sites, choices, old);
    expect(r.clean).toBe(true);
    return r.refused;
  }
  const wide = () => loose('Cabinet', carcass({ w: 36, h: 30, d: 16, shelves: 1 }));
  const tall = () => loose('Bookcase', carcass({ w: 31.5, h: 72, d: 11.25, shelves: 2 }));
  const drawer = () => loose('Drawer', [
    ['Bottom', [0, 0, 0], [18, 0.25, 14]], ['Front', [0, 0.25, 13.5], [18, 4, 0.5]], ['Back', [0, 0.25, 0], [18, 4, 0.5]],
    ['Left', [0, 0.25, 0.5], [0.5, 4, 13]], ['Right', [17.5, 0.25, 0.5], [0.5, 4, 13]]]);
  it('G1: a back rabbeted into one side and the top (the side\'s rabbet is a dado at its edge, and the panel moves out)', () => {
    expect(readBack(wide(), { 'Back->Right side': { joint: 'rabbet', depth: 0.375 }, 'Back->Top': { joint: 'rabbet', depth: 0.375 } })).toBeNull();
  });
  it('a dado into a side the back trimmed (fu 201): the groove covers only the trimmed side', () => {
    expect(readBack(tall(), { 'Top->Left side': { joint: 'dado', depth: 0.375 }, 'Back->Top': { joint: 'rabbet', depth: 0.375 } })).toBeNull();
  });
  it('the drawer: Left dadoed into a Back the bottom trimmed, so the dado is not taken for a rabbet', () => {
    expect(readBack(drawer(), { 'Bottom->Left': { joint: 'rabbet', depth: 0.125 }, 'Left->Back': { joint: 'dado', depth: 0.25 } })).toBeNull();
  });
  const fixture = (n: string) => FIXTURES.find(([k]) => k === n)![1]();
  it('a turned copy: the trimming panel must share area with the overlap, or a part of the other copy passes for it', () => {
    expect(readBack(fixture('twin placements, the second turned 180°'), { 'Case 2 › Back->Case 2 › Right side': { joint: 'rabbet', depth: 0.125 } })).toBeNull();
    expect(readBack(fixture('twin placements, the second turned 90°'), {
      'Case 2 › Bottom->Case 2 › Left side': { joint: 'mortise-tenon', tenonLength: 0.5 }, 'Case 2 › Back->Case 2 › Bottom': { joint: 'rabbet', depth: 0.375 } })).toBeNull();
  });
  it('R6b (fu 877 F4): a back rabbeted into its sides alone reads FLUSH (spec §3.1), so the plain is the original', () => {
    const doc = wide();
    const flat = flatDocument(doc);
    const { sites } = featureAllowed(flat, findSites(flat));
    const name = (s: Site) => `${flat.boards[s.enter]!.name}->${flat.boards[s.receive]!.name}`;
    const pick: Pick = { 'Back->Left side': { joint: 'rabbet', depth: 0.375 }, 'Back->Right side': { joint: 'rabbet', depth: 0.375 } };
    const joined = applyJoints(flat, sites, sites.map((s) => (pick[name(s)] ? { site: s.id, ...pick[name(s)]! } : { site: s.id, joint: 'butt' as const })));
    const base = plainForRefine(migrateDocument(writeBackFlat(doc, flat.boards, worldParts(joined.doc))));
    if ('refused' in base) throw new Error(base.refused.message);
    expect(flatDocument(base.plain).boards.map((b) => [b.name, b.position, b.length, b.width, b.thickness]))
      .toEqual(flat.boards.map((b) => [b.name, b.position, b.length, b.width, b.thickness]));
    expect(base.joints!.map((j) => `${j.enter}->${j.receive} ${j.choice.joint}`).sort()).toEqual(['Back->Left side rabbet', 'Back->Right side rabbet']);
  });
  it('a stopped dado whose stop is at the trimmed face: its notch lies wholly outside the receiver', () => {
    expect(readBack(wide(), { 'Top->Right side': { joint: 'stopped-dado', depth: 0.125, stopAt: { axis: 2, end: 'min' }, inset: 0.25 }, 'Back->Top': { joint: 'rabbet', depth: 0.375 } })).toBeNull();
  });
});

// The full Refine path over what the gate accepts: a model that echoes the design it is sent must get the joined design back
// (`documentToDesign`, `designToDocument`, and `runJoinery` re-applying the recorded joints, refine-joined spec §4) whenever
// every recorded joint is still valid on the read-back plain — and every one is (R6b, fu 877 F4: a panel rabbeted into its sides
// alone is read FLUSH, so the parts it trimmed regain their size and a recorded stopped dado stays in range).
describe('an echoed Refine of a joined design comes back as it was (code review R6)', () => {
  const echoClient = (design: GeneratedDesign): LlmClient => ({
    userTurn: (text) => ({ role: 'user', text }), estimateCostUsd: () => 0,
    complete: vi.fn(async (): Promise<LlmResult> => ({ json: toWireDesign(design), assistantTurn: Object.freeze({ role: 'assistant' }), usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 } })),
  });
  const byName = (d: SloydDocument) => { const f = flatDocument(d); return { ...f, boards: [...f.boards].sort((a, b) => a.name.localeCompare(b.name)) }; };
  const ECHOED = ['tall bookcase (31.5 × 72 back)', 'wide cabinet (36 × 30 back)', 'square cabinet (30 × 30 back)', 'wide, top and bottom over the sides',
    'tall, back set in', 'wide, back set in', 'metric wide cabinet', 'drawer box, bottom under the sides', 'shallow tray, bottom wider than deep', 'one placement of a wide cabinet', 'twin placements of a wide cabinet'];
  for (const name of ECHOED) {
    it(name, async () => {
      const doc = FIXTURES.find(([k]) => k === name)![1]();
      const flat = flatDocument(doc);
      const { sites } = featureAllowed(flat, findSites(flat));
      const old = new Set(checkDesign(flat, { width: null, depth: null, height: null, maxParts: flat.boards.length }).map(problemKey));
      const sets: JointChoice[][] = [sites.map((s) => defaultChoice(s, flat, sites))];
      for (let n = 0; n < 8; n++) sets.push(sites.map((s) => { const c = randomChoice(s, flat); return validChoice(c, s, flat) ? c : { site: s.id, joint: 'butt' as const }; }));
      const failures: string[] = [];
      for (const [i, choices] of sets.entries()) {
        const joined = applyJoints(flat, sites, choices);
        const limits = { width: null, depth: null, height: null, maxParts: flat.boards.length };
        if (!checkDesign(flatDocument(joined.doc), limits).every((v) => old.has(problemKey(v)))) continue;
        const tree = migrateDocument(writeBackFlat(doc, flat.boards, worldParts(joined.doc)));
        const base = plainForRefine(tree);
        if ('refused' in base) { failures.push(`${i}: gate ${base.refused.message}`); continue; }
        const design = documentToDesign(base.plain, REFINE_MAX);
        if ('refused' in design) { failures.push(`${i}: design ${design.refused.message}`); continue; }
        // The recorded joints no longer valid on the read-back plain: only F4's class.
        const pf = flatDocument(base.plain);
        const ps = findSites(pf);
        const stale = base.joints!.filter((j) => {
          const st = ps.find((x) => pf.boards[x.enter]!.name === j.enter && pf.boards[x.receive]!.name === j.receive && x.axis === j.axis && x.side === j.side);
          return !st || !validChoice({ site: st.id, ...j.choice }, st, pf);
        });
        for (const j of stale) failures.push(`${i}: a ${j.choice.joint} ${j.enter}->${j.receive} is not valid on the plain`);
        const out = await runRefine(echoClient(design.design), tree, { instruction: 'keep it', width: null, depth: null, height: null, detail: 'moderate' }, new AbortController().signal, () => {});
        if ('refused' in out) { failures.push(`${i}: refine ${out.refused.message}`); continue; }
        if (!sameJoined(byName(out.doc), byName(tree))) failures.push(`${i}: came back different${out.joints?.notJoined ? ` (${out.joints.notJoined})` : ''}`);
      }
      expect(failures).toEqual([]);
    });
  }
});

// fu 905 round 1 (spec Testing, D5; Task 4 step 4): a mortised RECEIVER. The table with a Mortise added after
// `designToDocument` to Leg FL, which the front and left aprons enter. The file's own property — any Add joinery output over a
// valid choice set reads back through `plainForRefine` — and the mortise byte-identical in the joined output and in the plain.
// Leg FL also ENTERS the Top, so D2's pre-call rules out its own grow kinds there (marked left alone, fu 972), measured below.
describe('a mortised receiver still reads back (fu 905)', () => {
  type M = Mortise;
  const base: Omit<M, 'face' | 'from' | 'station' | 'inset'> = { id: 'm1', along: 'length', alongFrom: 'min', acrossFrom: 'min', long: 1, short: 0.25, depth: 0.5 };
  /** Low on the leg's OUTER (-X) face, world y 4.5–5.5: away from every contact (the aprons and the Top meet it at y ≥ 24). */
  const AWAY: M = { ...base, face: 'width', from: 'min', station: 5, inset: 0.5 };
  /** MUTATION: on its +X face at y 25.5–26.5, x 1.25–1.75, z 0.125–0.375 — inside the front apron's default mortise pocket
   *  (x 0.5625–1.75, y 24.5–27.5, z 0.25–0.5), so `featureAllowed` must rule that site's kinds out instead. */
  const IN_POCKET: M = { ...base, face: 'width', from: 'max', station: 26, inset: 0.25 };
  const mortisedTable = (m: M): SloydDocument => {
    const doc = FIXTURES.find(([k]) => k === 'table')![1]();
    return migrateDocument({ ...doc, boards: doc.boards.map((b) => (b.name === 'Leg FL' ? { ...b, mortises: [m] } : b)) });
  };
  const legMortises = (d: SloydDocument | FlatDocument) => JSON.stringify(flatDocument(d as SloydDocument).boards.find((b) => b.name === 'Leg FL')!.mortises);
  const cases: [string, M, string[]][] = [
    ['away from every contact', AWAY, ['Leg FL->Top dado', 'Leg FL->Top mortise-tenon']],
    ['MUTATED: inside the front apron\'s default pocket (ruled out instead)', IN_POCKET,
      ['Front apron->Leg FL dado', 'Front apron->Leg FL mortise-tenon', 'Front apron->Leg FL stopped-dado', 'Leg FL->Top dado', 'Leg FL->Top mortise-tenon']],
  ];
  for (const [name, m, ruled] of cases) {
    it(name, () => {
      const doc = mortisedTable(m);
      const flat = flatDocument(doc);
      expect(flat.boards.find((b) => b.name === 'Leg FL')!.mortises).toEqual([m]);
      const stored = legMortises(doc);
      const all = findSites(flat);
      const { sites, ruledOut } = featureAllowed(flat, all);
      const label = (id: number) => { const s = all.find((x) => x.id === id)!; return `${flat.boards[s.enter]!.name}->${flat.boards[s.receive]!.name}`; };
      expect(ruledOut.map((r) => `${label(r.site)} ${r.kind}`).sort()).toEqual(ruled);
      // Leg FL's own sites are the pre-call's (left alone, fu 972); the apron's pocket meeting the mortise is a collision.
      for (const r of ruledOut) {
        if (label(r.site).startsWith('Leg FL->')) expect([r.leftAlone, r.feature]).toEqual([true, undefined]);
        else expect([r.leftAlone, r.feature]).toEqual([undefined, 'mortises']);
      }
      const old = new Set(checkDesign(flat, { width: null, depth: null, height: null, maxParts: flat.boards.length }).map(problemKey));
      expect([...old]).toEqual([]);
      const sets: JointChoice[][] = [sites.map((s) => defaultChoice(s, flat, sites))];
      for (let n = 0; n < RUNS; n++) sets.push(sites.map((s) => { const c = randomChoice(s, flat); return validChoice(c, s, flat) ? c : { site: s.id, joint: 'butt' as const }; }));
      const failures: string[] = [];
      let joinedRuns = 0;
      for (const [i, choices] of sets.entries()) {
        const joined = applyJoints(flat, sites, choices);
        const tree = migrateDocument(writeBackFlat(doc, flat.boards, worldParts(joined.doc)));
        if (flatDocument(tree).boards.find((b) => b.name === 'Leg FL')!.cuts.length > 0) joinedRuns++;
        if (legMortises(tree) !== stored) failures.push(`${i}: the joined output moved the mortise ${legMortises(tree)}`);
        const r = plainForRefine(tree);
        if ('refused' in r) { failures.push(`${i}: ${r.refused.message}`); continue; }
        if (legMortises(r.plain) !== stored) failures.push(`${i}: the plain moved the mortise ${legMortises(r.plain)}`);
      }
      // The defaults must be clean (the file's own guard), and the leg actually cut (a pocket INTO the mortised receiver)
      // in most runs, or the property is not about it.
      expect(trial(doc, flat, sites, sets[0]!, old).clean).toBe(true);
      expect(joinedRuns).toBeGreaterThan(RUNS / 4);
      expect(failures.slice(0, 5)).toEqual([]);
    });
  }
});

// fu 970 (spec Testing, "Property"; Task 8): the slot family. Each project's slots, kerfs and face slots come from the real
// planners (`slotJoineryFixtures`), with plain parts for joinery to join. The sites are `runJoinery`'s (`narrowSites`: the
// pre-call rules out a slotted part's grow kinds, D2; pockets meeting a slot, D3; a biscuited contact fixed butt, D4). The
// file's own property — any Add joinery output over a valid choice set reads back through `plainForRefine` — every
// stored slot, kerf and face slot byte-identical in the joined output and in the plain, and every recognised spline, key
// and biscuit joint kept. MUTATED: `hasMiterKeys` dropped from `recipes.ts`' `jointed` → the keyed bottom-under family goes
// red (a single rabbet trims and lifts the walls, `keyJoints` 4 → fewer); restored, green.
describe('a slotted, keyed or face-biscuited project still reads back (fu 970)', () => {
  const stored = (d: SloydDocument) => JSON.stringify(flatDocument(d).boards
    .map((b) => [b.name, b.miterSlots ?? null, b.miterKeys ?? null, b.biscuitSlots ?? null])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
  /** The recognised joints (THE recognisers, invs 68–70): a trimmed or moved slotted part keeps its stored slots LOCALLY, so
   *  only these see a joint broken in the world (the anti-goal). */
  const joints = (f: FlatDocument) => [splineJoints(f).length, keyJoints(f).length, biscuitJoints(f).reduce((n, j) => n + j.pairs.length, 0)];
  const families: [string, () => SloydDocument, number][] = [
    // [name, fixture, sites left for the model to join (allowed beyond butt) — measured, so a family that silently
    //  loses every joinable site fails here instead of passing vacuously]
    ['splined box + bottom between the walls + divider', splinedBoxWithDivider, 4],
    ['keyed box + bottom between the walls + divider', keyedBoxWithDivider, 4],
    ['face-biscuited carcase + shelf + divider', biscuitCarcase, 4],
    // The rabbet sites trim and move the keyed walls unless every rabbet is chosen; D2's guard refuses the subsets post-call.
    ['keyed box + bottom under the walls', keyedBoxBottomUnder, 4],
  ];
  for (const [name, make, joinable] of families) {
    it(name, () => {
      const doc = migrateDocument(make());
      const flat = flatDocument(doc);
      const { sites } = narrowSites(doc, flat, findSites(flat));
      expect(sites.filter((s) => s.allowed.some((k) => k !== 'butt')).length).toBe(joinable);
      const before = stored(doc);
      const recognised = joints(flat);
      expect(recognised.some((n) => n > 0)).toBe(true);
      const old = new Set(checkDesign(flat, { width: null, depth: null, height: null, maxParts: flat.boards.length }).map(problemKey));
      expect([...old]).toEqual([]);
      const sets: JointChoice[][] = [sites.map((s) => defaultChoice(s, flat, sites))];
      for (let n = 0; n < RUNS; n++) sets.push(sites.map((s) => { const c = randomChoice(s, flat); return validChoice(c, s, flat) ? c : { site: s.id, joint: 'butt' as const }; }));
      const failures: string[] = [];
      let cleanRuns = 0;
      for (const [i, choices] of sets.entries()) {
        const joined = applyJoints(flat, sites, choices);
        if (JSON.stringify(joints(joined.doc)) !== JSON.stringify(recognised)) failures.push(`${i}: a joint broken ${JSON.stringify(joints(joined.doc))}`);
        const tree = migrateDocument(writeBackFlat(doc, flat.boards, worldParts(joined.doc)));
        if (stored(tree) !== before) failures.push(`${i}: the joined output moved a slot ${stored(tree)}`);
        const r = trial(doc, flat, sites, choices, old);
        if (r.clean) cleanRuns++;
        if (r.refused !== null) { failures.push(`${i}${r.clean ? '' : ' (introduces a problem)'}: ${r.refused}`); continue; }
        const base = plainForRefine(tree);
        if (!('refused' in base) && stored(base.plain) !== before) failures.push(`${i}: the plain moved a slot ${stored(base.plain)}`);
      }
      expect(trial(doc, flat, sites, sets[0]!, old).clean).toBe(true);
      expect(cleanRuns).toBeGreaterThan(RUNS / 4);
      expect(failures.slice(0, 5)).toEqual([]);
    });
  }
});
