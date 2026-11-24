import { beforeAll, describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument } from '../document/document';
import { worldParts } from '../document/tree';
import { partBounds } from '../document/worldBounds';
import { useStore } from './store';
import { stoolDocument, squareStoolDocument } from '../document/stoolFixture';
import { tenonStoolDocument, STOOL_TENONS } from '../document/apronTenonsFixture';
import { carcass } from '../document/camJointFixtures';
import { apronTable, linkedApronTable, bookcase, dovetailedDrawer } from '../document/stretchFixtures';
import { boxJointPlan } from '../document/boxJoints';
import { dovetailPlan } from '../document/dovetails';
import type { ApronOptions } from '../document/aprons';
import type { Board, Instance, SloydDocument } from '../document/types';

/**
 * Code review R5b: the never-throws matrix over the planners R5a did not cover — box joints, dovetails, the cam joint,
 * stretchers (Add, Fit), aprons (Add dowelled and tenoned, Fit), Mortise to fit and stretch — each through the STORE action
 * its button calls (M8 threw out of a click handler) and, for the corner planners, the pure plan too. Each fixture is built so
 * the action can plan, then placed: the part order reversed and rotated, an off-grid world offset, metric, as one placement of
 * a definition, and as two with the second turned, mirrored or both. Asserted: nothing throws; a planned action leaves a
 * finite document that reloads unchanged, ONE undo entry, undo then redo exact; a refusal or no-op changes nothing; every
 * action plans on its plain fixture (not vacuous); box joints and dovetails (one corner finder) answer alike; and the verdict
 * does not depend on part order, offset or units. Refusals under copies and mirrors are the documented ones (inv 64: a stretch
 * that would split copies; inv 46: a joint across a mirror; spec: a leaning leg not square-set).
 */
const s = () => useStore.getState();
const worldExtent = (b: Board): [number[], number[]] => { const x = partBounds(b); return [x.min, x.max]; };
const METRIC = { display: 'metric-mm', precision: 1 } as const;
const D: ApronOptions = { top: 16, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 5 / 16, apronDepth: 1 };
const load = (d: object): SloydDocument => migrateDocument(JSON.parse(JSON.stringify(d)));

/** A butt-cornered drawer box: fronts `w` wide, `tf` thick, between sides `ts` thick (off-grid sizes for the layout planners). */
function drawerBox(w = 6, tf = 0.75, ts = 0.5): SloydDocument {
  const L = 12, D = 17.5;
  const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: L, width: w, thickness: tf, position: [ts, 0, z] });
  const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: D, width: w, thickness: ts, position: [x, 0, 0] });
  return load({ ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', D - tf), side('l', 'Side left', 0), side('r', 'Side right', L + ts)] });
}
/** `doc` with the parts `ids` turned 180° in place (the same box; the drawer's parts are featureless). */
const turnedHalf = (doc: SloydDocument, ids: string[]): SloydDocument =>
  load({ ...doc, boards: doc.boards.map((b) => (ids.includes(b.id) ? { ...b, rotation: (((b as Board).rotation + 180) % 360) as Board['rotation'] } : b)) });
/** `doc` with each pair of `pairs` Shape-linked through the store (the first wins), the second of each mirrored when `mirror`. */
function linked(doc: SloydDocument, pairs: [string, string][], mirror: boolean): SloydDocument {
  reset(doc);
  for (const pr of pairs) {
    s().linkBoards(pr);
    if (mirror) s().mirrorLinkedPart(pr[1], true);
  }
  expect(s().doc.shapes.length).toBe(pairs.length);
  return s().doc;
}

type Arr = (d: SloydDocument) => SloydDocument;
const shift = (b: Board, o: number[]): Board => ({ ...b, position: [b.position[0] + o[0]!, b.position[1] + o[1]!, b.position[2] + o[2]!] });
/** The design moved into a definition placed once (`i`), and a second time (`j`) with `second`'s fields. Code review R15 (blind
 *  spot 7): `second` was typed `object` and the loader drops a bad field silently, so a misspelt `mirrored` would have run
 *  "copy mirrored" as "placed" with every assertion green; it is typed now, and the premise is asserted after the load. */
const wrap = (second: Partial<Instance> | null): Arr => (d) => {
  const out = load({ ...d, boards: [], definitions: [...d.definitions, { id: 'dd', boards: d.boards, instances: [], hardware: [] }],
    instances: [...d.instances, { id: 'i', name: 'A', definition: 'dd', position: [0, 0, 0], rotation: 0 }, ...(second ? [{ id: 'j', name: 'B', definition: 'dd', position: [90, 0, 40], rotation: 0, ...second }] : [])] });
  const j = out.instances.find((x) => x.id === 'j');
  expect(j === undefined).toBe(second === null);
  for (const [k, v] of Object.entries(second ?? {})) expect((j as unknown as Record<string, unknown>)[k], `instance j.${k}`).toEqual(v);
  return out;
};
const ARR: [string, Arr][] = [
  ['plain', (d) => d],
  ['reversed', (d) => ({ ...d, boards: [...d.boards].reverse() })],
  ['rotated', (d) => ({ ...d, boards: [...d.boards.slice(1), d.boards[0]!] })],
  ['offset', (d) => load({ ...d, boards: d.boards.map((b) => shift(b as Board, [3.3, 0.7, 2.1])) })],
  ['metric', (d) => load({ ...d, units: METRIC })],
  ['placed', wrap(null)],
  ['copy turned', wrap({ rotation: 180 })],
  ['copy mirrored', wrap({ mirrored: true })],
  ['copy both', wrap({ rotation: 180, mirrored: true })],
];

function stretchBy(axis: 0 | 1 | 2, grow: number, at: number) {
  s().selectAll();
  const ws = worldParts(s().doc);
  let lo = Infinity, hi = -Infinity;
  for (const b of ws) { const e = worldExtent(b); lo = Math.min(lo, e[0][axis]); hi = Math.max(hi, e[1][axis]); }
  return s().stretchItems(axis, hi - lo + grow, lo + at);
}
const reset = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
const named = (n: string) => worldParts(s().doc).filter((b) => b.name === n).map((b) => b.id);
function finite(v: unknown): boolean {
  if (typeof v === 'number') return Number.isFinite(v);
  if (Array.isArray(v)) return v.every(finite);
  if (v && typeof v === 'object') return Object.values(v).every(finite);
  return true;
}
const canon = (v: unknown): unknown => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => [k, canon((v as Record<string, unknown>)[k])])) : v;
const J = (d: unknown) => JSON.stringify(canon(JSON.parse(JSON.stringify(d))));

/** Run one store action; its verdict, and any post-condition broken. */
function act(f: () => unknown): { v: string; bad: string | null } {
  const before = s().doc; const n = s().past.length;
  let r: unknown;
  try { r = f(); } catch (e) { return { v: 'THREW', bad: `threw ${(e as Error).message}` }; }
  const after = s().doc;
  const wrote = s().past.length > n;
  const v = typeof r === 'string' ? `refused «${r}»` : wrote ? 'planned' : r && typeof r === 'object' && 'notes' in (r as object) ? 'planned?' : 'nothing';
  if (!wrote) return { v, bad: after !== before ? 'changed the document with no undo entry' : null };
  if (s().past.length !== n + 1) return { v, bad: `${s().past.length - n} undo entries` };
  if (!finite(after)) return { v, bad: 'non-finite' };
  let round: SloydDocument;
  try { round = load(after); } catch (e) { return { v, bad: `reload refused: ${(e as Error).message}` }; }
  if (J(round) !== J(after)) return { v, bad: 'reload changes the document' };
  s().undo();
  if (J(s().doc) !== J(before)) return { v, bad: 'undo is not the pre-state' };
  s().redo();
  if (J(s().doc) !== J(after)) return { v, bad: 'redo is not the post-state' };
  return { v, bad: null };
}
const pure = (f: () => unknown): string => { try { const r = f(); return typeof r === 'string' ? `refused «${r}»` : 'planned'; } catch (e) { return `THREW ${(e as Error).message}`; } };

type Case = [string, () => SloydDocument, (log: (k: string, v: { v: string; bad: string | null } | string) => void) => void];
const legsOf = () => worldParts(s().doc).filter((b) => /leg|^Front|^Back/i.test(b.name) && b.length >= 15 && b.width <= 2);
const CASES: Case[] = [
  ['drawer box', drawerBox, (log) => {
    const ids = worldParts(s().doc).map((b) => b.id);
    log('boxJointPlan', pure(() => boxJointPlan(s().doc, ids, { width: 0.5, swap: false } as never)));
    log('dovetailPlan', pure(() => dovetailPlan(s().doc, ids, { slope: 8, count: null, swap: false })));
    const d0 = s().doc;
    log('boxJointCorners', act(() => s().boxJointCorners(ids, 0.5, false)));
    reset(d0);
    log('dovetailCorners', act(() => s().dovetailCorners(ids, 8, null, false)));
    log('stretch X', act(() => stretchBy(0, 4, 6)));
  }],
  ...([
    ['drawer box 4.1 x 23/32', () => drawerBox(4.1, 23 / 32, 23 / 32)],
    // Linked the way the parts face: the back and the right side turned 180° to match the front and the left (linked as they
    // are placed, the front's and back's pins face opposite outsides, and the dovetails refuse the split link: its own test).
    ['drawer box linked', () => linked(turnedHalf(drawerBox(), ['b', 'r']), [['f', 'b'], ['l', 'r']], false)],
    ['drawer box mirror-linked', () => linked(turnedHalf(drawerBox(), ['b', 'r']), [['f', 'b'], ['l', 'r']], true)],
  ] as const).map(([n, make]): Case => [n, make, (log) => {
    const ids = worldParts(s().doc).map((b) => b.id);
    log('boxJointPlan', pure(() => boxJointPlan(s().doc, ids, { width: 0.5, swap: false } as never)));
    log('dovetailPlan', pure(() => dovetailPlan(s().doc, ids, { slope: 8, count: null, swap: false })));
    const d0 = s().doc;
    log('boxJointCorners', act(() => s().boxJointCorners(ids, 0.5, false)));
    reset(d0);
    log('dovetailCorners', act(() => s().dovetailCorners(ids, 8, null, false)));
  }]),
  ['dovetailed drawer', dovetailedDrawer, (log) => {
    log('stretch Z', act(() => stretchBy(2, 4, 8)));
    log('dovetail again', act(() => s().dovetailCorners(worldParts(s().doc).map((b) => b.id), 6, null, false)));
  }],
  ['carcass', () => carcass().doc, (log) => {
    const [shelf] = named('Shelf'); const [left] = named('Left side'); const [right] = named('Right side');
    log('cam L', act(() => s().addCamJoint([shelf!, left!], null, null)));
    log('cam R', act(() => s().addCamJoint([shelf!, right!], null, null)));
  }],
  ['carcass mm', () => carcass(METRIC as never).doc, (log) => {
    const [shelf] = named('Shelf'); const [left] = named('Left side');
    log('cam L', act(() => s().addCamJoint([shelf!, left!], null, null)));
  }],
  ...([true]).map((mirror): Case => ['carcass mirror-linked', () => linked(carcass().doc, [['left', 'right']], mirror), (log) => {
    const [shelf] = named('Shelf'); const [left] = named('Left side'); const [right] = named('Right side');
    const d0 = s().doc;
    log('cam L', act(() => s().addCamJoint([shelf!, left!], null, null)));
    reset(d0);
    log('cam R', act(() => s().addCamJoint([shelf!, right!], null, null)));
  }]),
  ...(['stool', 'square stool'] as const).map((k): Case => [k, k === 'stool' ? stoolDocument : squareStoolDocument, (log) => {
    const d0 = s().doc;
    const id = (n: string, i = 0) => named(n)[i]!;
    const copies = named('Front right').length;
    for (let c = 0; c < copies; c += 1) {
      reset(d0); log(`stretcher@${c}`, act(() => s().addStretcher([id('Front right', c), id('Back right', c)], 6, 0.75, 5 / 8)));
      reset(d0); log(`apron dowels@${c}`, act(() => s().addApron([id('Front right', c), id('Front left', c)], D)));
      reset(d0); log(`apron tenons@${c}`, act(() => s().addApron([id('Back left', c), id('Back right', c)], STOOL_TENONS)));
    }
    // Fit: add on copy 0, splay, then fit from EACH copy on its own.
    reset(d0);
    if (s().addStretcher([id('Front right'), id('Back right')], 6, 0.75, 5 / 8) !== null) return;
    if (s().addApron([id('Front right'), id('Front left')], D) !== null) return;
    const all = ['Front left', 'Front right', 'Back left', 'Back right'].flatMap(named);
    s().setLean(all, { rake: 10 }, { keepSign: true });
    for (const n of ['Front left', 'Front right', 'Back left', 'Back right']) for (const x of named(n)) s().levelEnds(x);
    const d1 = s().doc;
    const rungs = worldParts(d1).filter((b) => b.name.startsWith('Stretcher'));
    const aprons = worldParts(d1).filter((b) => b.name.startsWith('Apron'));
    rungs.forEach((r, c) => { reset(d1); log(`fitStretcher@${c}`, act(() => s().fitStretcher(r.id))); });
    aprons.forEach((a, c) => { reset(d1); log(`fitApron@${c}`, act(() => s().fitApron(a.id))); });
  }]),
  ['tenon stool', tenonStoolDocument, (log) => {
    const ap = worldParts(s().doc).find((b) => (b.rectTenons ?? []).length > 0);
    if (!ap) { log('setup', 'no tenoned apron'); return; }
    for (const leg of legsOf()) for (const m of leg.mortises ?? []) s().removeMortise(leg.id, m.id);
    const a = worldParts(s().doc).find((b) => b.id === ap.id)!;
    for (const t of a.rectTenons ?? []) log('mortiseToFit', act(() => s().mortiseToFit(a.id, t.id)));
  }],
  ['apron table', apronTable, (log) => {
    log('stretch X', act(() => stretchBy(0, 4, 20)));
    log('stretch Y', act(() => stretchBy(1, 4, 10)));
  }],
  ['linked apron table', linkedApronTable, (log) => log('stretch X', act(() => stretchBy(0, 4, 20)))],
  ['bookcase', () => bookcase(), (log) => log('stretch Y', act(() => stretchBy(1, 4, 18)))],
];

type Row = { name: string; arr: string; got: Map<string, string> };
const rows: Row[] = [];
beforeAll(() => {
 for (const [name, make, run] of CASES) {
  for (const [arr, place] of ARR) {
    reset(place(make()));
    const got = new Map<string, string>();
    const bad: string[] = [];
    run((k, r) => {
      const v = typeof r === 'string' ? r : r.v;
      if (typeof r !== 'string' && r.bad) bad.push(`${k}: ${r.bad}`);
      if (v.startsWith('THREW')) bad.push(`${k}: ${v}`);
      got.set(k, v);
    });
    rows.push({ name, arr, got });
    if (bad.length > 0) got.set('!!', bad.join('; '));
  }
 }
}, 600_000);
const plainOf = (name: string) => rows.find((r) => r.name === name && r.arr === 'plain')!;
const verdict = (v: string) => v.replace(/ «.*»$/, '');

describe('every planner over every arrangement (R5b)', () => {
  for (const [name] of CASES) for (const [arr] of ARR) {
    it(`${name} | ${arr}: never throws; every planned action reloads, undoes and redoes exactly`, () => {
      const row = rows.find((r) => r.name === name && r.arr === arr)!;
      expect(row.got.get('!!') ?? null).toBeNull();
      expect([...row.got.values()].filter((v) => /run the other way/.test(v))).toEqual([]);
    });
  }
  for (const [name] of CASES) {
    it(`${name}: plans on its plain fixture, and its verdict does not depend on part order, offset or units`, () => {
      const plain = plainOf(name);
      // Every action plans on the plain fixture (the non-square stool aside: its sentence is its own test below).
      if (name !== 'stool') for (const [k, v] of plain.got) expect(verdict(v), k).toBe('planned');
      for (const arr of ['reversed', 'rotated', 'offset', 'metric']) {
        const other = rows.find((r) => r.name === name && r.arr === arr)!;
        for (const [k, v] of plain.got) expect(verdict(other.got.get(k) ?? 'missing'), `${arr} ${k}`).toBe(verdict(v));
      }
    });
  }
  it('box joints and dovetails find the same corners: one verdict per arrangement', () => {
    for (const row of rows.filter((r) => r.name === 'drawer box')) expect(verdict(row.got.get('boxJointPlan')!), row.arr).toBe(verdict(row.got.get('dovetailPlan')!));
  });
  it('documented refusals: dovetails on a front and back linked as placed (a split link); a cam joint through a plain link', () => {
    reset(linked(drawerBox(), [['f', 'b'], ['l', 'r']], false));
    const ids = worldParts(s().doc).map((b) => b.id);
    expect(typeof boxJointPlan(s().doc, ids, { width: 0.5, swap: false } as never)).toBe('object');
    expect(dovetailPlan(s().doc, ids, { slope: 8, count: null, swap: false })).toBe('These linked parts would need different dovetails: Front, Back.');
    reset(linked(carcass().doc, [['left', 'right']], false));
    const d0 = s().doc;
    expect(s().addCamJoint(['shelf', 'left'], null, null))
      .toBe('Right side would get a bore through its link that opens onto a bare face — make the link a mirrored pair, or unlink Right side, first.');
    expect(s().doc).toBe(d0);
  });
  it('the plain stool (legs not square-set) refuses every leg planner with its own sentence', () => {
    for (const [k, v] of plainOf('stool').got) expect(v, k).toMatch(/square to the sides first/);
  });
});
