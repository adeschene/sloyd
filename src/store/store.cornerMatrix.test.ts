// Code review R11: the corner-planner matrix — box joints and dovetails, through the store actions and the pure plans, over
// link kinds × part order × off-grid sizes × units × joint variants (through, Swap, half-blind, lipped, uneven). R5b's harness
// (`store.plannerMatrix.test.ts`) widened for the corners, plus: the no-`[]`/no-`undefined` key rule (invs 58, 62, 67, 68, 70)
// checked on the LIVE objects (JSON drops an `undefined` key), and a re-plan ("again", Joint keep) that must give the same wood.
import { beforeAll, describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument } from '../document/document';
import { worldParts } from '../document/tree';
import { useStore } from './store';
import { boxJointPlan } from '../document/boxJoints';
import { dovetailPlan, type DovetailOptions } from '../document/dovetails';
import type { Board, Instance, SloydDocument } from '../document/types';

const s = () => useStore.getState();
const METRIC = { display: 'metric-mm', precision: 1 } as const;
const load = (d: object): SloydDocument => migrateDocument(JSON.parse(JSON.stringify(d)));

/** A butt-cornered drawer box; the front `fh` tall from `fy` (uneven when it differs from `w` at 0). */
function drawerBox(w = 6, tf = 0.75, ts = 0.5, fh = w, fy = 0, backToo = false): SloydDocument {
  const L = 12, D = 17.5;
  const fb = (id: string, name: string, z: number, h: number, y: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: L, width: h, thickness: tf, position: [ts, y, z] });
  const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: D, width: w, thickness: ts, position: [x, 0, 0] });
  return load({ ...createDocument('Drawer'), boards: [fb('f', 'Front', 0, fh, fy), fb('b', 'Back', D - tf, backToo ? fh : w, backToo ? fy : 0), side('l', 'Side left', 0), side('r', 'Side right', L + ts)] });
}
/** A carcase: upright sides (rotation 90: X their thickness, Z their width) and flat top and bottom between them; J is Z. */
function carcase(W = 24, H = 30, Dp = 11.25, ts = 0.75, tt = 0.75): SloydDocument {
  const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'upright', rotation: 90, length: H, width: Dp, thickness: ts, position: [x, 0, 0] });
  const flat = (id: string, name: string, y: number) => createBoard({ id, name, posture: 'flat', length: W - 2 * ts, width: Dp, thickness: tt, position: [ts, y, 0] });
  return load({ ...createDocument('Carcase'), boards: [flat('f', 'Top', H - tt), flat('b', 'Bottom', 0), side('l', 'Side left', 0), side('r', 'Side right', W - ts)] });
}
const turnedHalf = (doc: SloydDocument, ids: string[]): SloydDocument =>
  load({ ...doc, boards: doc.boards.map((b) => (ids.includes(b.id) ? { ...b, rotation: (((b as Board).rotation + 180) % 360) as Board['rotation'] } : b)) });
const reset = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
function linked(doc: SloydDocument, pairs: [string, string][], mirror: boolean): SloydDocument | null {
  reset(doc);
  for (const pr of pairs) {
    s().linkBoards(pr);
    if (mirror) s().mirrorLinkedPart(pr[1], true);
  }
  return s().doc.shapes.length === pairs.length ? s().doc : null;
}
type Arr = (d: SloydDocument) => SloydDocument | null;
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
  ['offset', (d) => load({ ...d, boards: d.boards.map((b) => shift(b as Board, [3.3, 0.7, 2.1])) })],
  ['metric', (d) => load({ ...d, units: METRIC })],
  ['linked', (d) => linked(turnedHalf(d, ['b', 'r']), [['f', 'b'], ['l', 'r']], false)],
  ['mirror-linked', (d) => linked(turnedHalf(d, ['b', 'r']), [['f', 'b'], ['l', 'r']], true)],
  ['sides linked', (d) => linked(turnedHalf(d, ['r']), [['l', 'r']], false)],
  ['sides mirror-linked', (d) => linked(d, [['l', 'r']], true)],
  ['placed', wrap(null)],
  ['copy turned', wrap({ rotation: 180 })],
  ['copy mirrored', wrap({ mirrored: true })],
];
const FIX: [string, () => SloydDocument][] = [
  ['std', () => drawerBox()],
  ['offgrid 4-1/32 x 23/32', () => drawerBox(4 + 1 / 32, 23 / 32, 23 / 32)],
  ['front taller both ways', () => drawerBox(6, 0.75, 0.5, 7, -0.5)],
  ['front taller above', () => drawerBox(4 + 1 / 32, 23 / 32, 0.5, 4 + 1 / 32 + 0.5, 0)],
  ['front and back taller', () => drawerBox(4 + 1 / 32, 23 / 32, 0.5, 5 + 1 / 32, -0.25, true)],
  ['front and back taller, sides off-grid', () => drawerBox(4 + 1 / 32, 23 / 32, 23 / 32, 4 + 17 / 32, -1 / 32, true)],
  ['carcase', () => carcase()],
  ['carcase off-grid 23/32, depth 11-1/32', () => carcase(24 + 1 / 64, 30, 11 + 1 / 32, 23 / 32, 23 / 32)],
  ['carcase metric', () => load({ ...carcase(600 / 25.4, 760 / 25.4, 286 / 25.4, 18 / 25.4, 19 / 25.4), units: METRIC })],
  ['metric 103 x 18 x 12 mm', () => load({ ...drawerBox(103 / 25.4, 18 / 25.4, 12 / 25.4), units: METRIC })],
  ['metric off-lattice 4.1 x 0.7', () => load({ ...drawerBox(4.1, 0.7, 0.55, 4.6, -0.2), units: METRIC })],
];
type Act = [string, (ids: string[]) => unknown];
const DV = (o: Partial<DovetailOptions>): DovetailOptions => ({ slope: 8, count: null, swap: false, ...o });
const ACTS: Act[] = [
  ['box 1/2', (ids) => s().boxJointCorners(ids, 0.5, false)],
  ['box 23/64 swap', (ids) => s().boxJointCorners(ids, 23 / 64, true)],
  ['dt through', (ids) => s().dovetailCorners(ids, 8, null, false, 'through')],
  ['dt through swap', (ids) => s().dovetailCorners(ids, 6, null, true, 'through')],
  ['dt half-blind', (ids) => s().dovetailCorners(ids, 8, null, false, 'half-blind')],
  ['dt lipped ends', (ids) => s().dovetailCorners(ids, 8, null, false, 'lipped', null, null, 'ends')],
  ['dt lipped all', (ids) => s().dovetailCorners(ids, 8, null, false, 'lipped', null, null, 'all')],
  ['dt lipped ends-top', (ids) => s().dovetailCorners(ids, 8, null, false, 'lipped', null, null, 'ends-top')],
];
const PURE: [string, (d: SloydDocument, ids: string[]) => unknown][] = [
  ['P box 1/2', (d, ids) => boxJointPlan(d, ids, { width: 0.5, swap: false })],
  ['P dt half-blind', (d, ids) => dovetailPlan(d, ids, DV({ joint: 'half-blind' }))],
  ['P dt lipped all', (d, ids) => dovetailPlan(d, ids, DV({ joint: 'lipped', lipEdges: 'all' }))],
];

function finite(v: unknown): boolean {
  if (typeof v === 'number') return Number.isFinite(v);
  if (Array.isArray(v)) return v.every(finite);
  if (v && typeof v === 'object') return Object.values(v).every(finite);
  return true;
}
const canon = (v: unknown): unknown => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => [k, canon((v as Record<string, unknown>)[k])])) : v;
const J = (d: unknown) => JSON.stringify(canon(JSON.parse(JSON.stringify(d))));
const LIST_KEYS = ['dovetails', 'tenons', 'rectTenons', 'mortises', 'miterSlots', 'miterKeys', 'biscuitSlots', 'lean'] as const;
/** Inv 58/62/67/68/70: a feature-list key is absent or non-empty — never `[]`, never `undefined` — on the LIVE objects. */
function keyFaults(doc: SloydDocument): string[] {
  const out: string[] = [];
  const look = (where: string, o: Record<string, unknown>) => {
    for (const k of LIST_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(o, k)) continue;
      const v = o[k];
      if (v === undefined || (Array.isArray(v) && v.length === 0)) out.push(`${where}.${k}=${v === undefined ? 'undefined' : '[]'}`);
    }
  };
  for (const b of doc.boards) look(`board ${(b as { name?: string }).name ?? (b as { id: string }).id}`, b as unknown as Record<string, unknown>);
  for (const d of doc.definitions) for (const b of d.boards) look(`def ${d.id} ${(b as { name?: string }).name}`, b as unknown as Record<string, unknown>);
  for (const sh of doc.shapes) look(`shape ${sh.id}`, sh as unknown as Record<string, unknown>);
  return out;
}
function planKeyFaults(r: unknown): string[] {
  if (!r || typeof r !== 'object' || !('parts' in r)) return [];
  const out: string[] = [];
  for (const [id, b] of (r as { parts: Map<string, Board> }).parts) {
    for (const k of LIST_KEYS) if (Object.prototype.hasOwnProperty.call(b, k) && (b[k] === undefined || (Array.isArray(b[k]) && (b[k] as unknown[]).length === 0))) out.push(`plan ${id}.${k}`);
  }
  return out;
}
/** The wood: each world part's name, sizes and position (rounded to 1e-9), sorted. */
const wood = (d: SloydDocument) => worldParts(d).map((b) => `${b.name}|${[b.length, b.width, b.thickness, ...b.position].map((x) => x.toFixed(9)).join(',')}|${b.cuts.length}|${(b.dovetails ?? []).length}`).sort().join('\n');

function act(f: () => unknown): { v: string; bad: string | null } {
  const before = s().doc; const n = s().past.length;
  let r: unknown;
  try { r = f(); } catch (e) { return { v: 'THREW', bad: `threw ${(e as Error).message}` }; }
  const after = s().doc;
  const wrote = s().past.length > n;
  const v = typeof r === 'string' ? `refused «${r}»` : wrote ? 'planned' : 'nothing';
  if (!wrote) return { v, bad: after !== before ? 'changed the document with no undo entry' : null };
  if (s().past.length !== n + 1) return { v, bad: `${s().past.length - n} undo entries` };
  if (!finite(after)) return { v, bad: 'non-finite' };
  const kf = keyFaults(after);
  if (kf.length) return { v, bad: `key rule: ${kf.join(', ')}` };
  let round: SloydDocument;
  try { round = load(after); } catch (e) { return { v, bad: `reload refused: ${(e as Error).message}` }; }
  if (J(round) !== J(after)) return { v, bad: 'reload changes the document' };
  s().undo();
  if (J(s().doc) !== J(before)) return { v, bad: 'undo is not the pre-state' };
  s().redo();
  if (J(s().doc) !== J(after)) return { v, bad: 'redo is not the post-state' };
  return { v, bad: null };
}

type Row = { fix: string; arr: string; got: Map<string, string>; bad: string[]; wood: Map<string, string> };
const rows: Row[] = [];
let cases = 0;
beforeAll(() => {
  for (const [fix, make] of FIX) for (const [arr, place] of ARR) {
    const d0 = place(make());
    const row: Row = { fix, arr, got: new Map(), bad: [], wood: new Map() };
    rows.push(row);
    if (d0 === null) { row.got.set('setup', 'link failed'); continue; }
    const ids = worldParts(d0).map((b) => b.id);
    for (const [k, f] of PURE) {
      cases += 1;
      try {
        const r = f(d0, ids);
        row.got.set(k, typeof r === 'string' ? `refused «${r}»` : 'planned');
        const pk = planKeyFaults(r);
        if (pk.length) row.bad.push(`${k}: ${pk.join(', ')}`);
      } catch (e) { row.got.set(k, 'THREW'); row.bad.push(`${k}: threw ${(e as Error).message}`); }
    }
    for (const [k, f] of ACTS) {
      cases += 1;
      reset(d0);
      const r = act(() => f(ids));
      row.got.set(k, r.v);
      if (r.bad) row.bad.push(`${k}: ${r.bad}`);
      if (r.v !== 'planned') continue;
      row.wood.set(k, wood(s().doc));
      // Again (the same action, Joint keep for dovetails): the same wood, and the same properties.
      if (k.startsWith('dt')) {
        // Then every OTHER dovetail variant on the dovetailed result (a re-plan changing the Joint, Swap or edges).
        const jointed = s().doc;
        for (const [k2, f2] of ACTS.filter(([x]) => x.startsWith('dt') && x !== k)) {
          cases += 1;
          reset(jointed);
          const r2 = act(() => f2(worldParts(jointed).map((b) => b.id)));
          row.got.set(`${k} then ${k2}`, r2.v);
          if (r2.bad) row.bad.push(`${k} then ${k2}: ${r2.bad}`);
        }
        reset(jointed);
        cases += 1;
        const once = wood(s().doc);
        const w = worldParts(s().doc).map((b) => b.id);
        const again = act(() => s().dovetailCorners(w, k.includes('swap') ? 6 : 8, null, false, 'keep', null, null, 'ends-top'));
        row.got.set(`${k} again`, again.v);
        if (again.bad) row.bad.push(`${k} again: ${again.bad}`);
        if (again.v === 'planned' && wood(s().doc) !== once) row.bad.push(`${k} again: the wood changed\n${once}\n---\n${wood(s().doc)}`);
      } else {
        cases += 1;
        const once = wood(s().doc);
        const w = worldParts(s().doc).map((b) => b.id);
        const again = act(() => s().boxJointCorners(w, k.includes('23') ? 23 / 64 : 0.5, k.includes('swap')));
        row.got.set(`${k} again`, again.v);
        if (again.bad) row.bad.push(`${k} again: ${again.bad}`);
        if (again.v === 'planned' && wood(s().doc) !== once) row.bad.push(`${k} again: the wood changed\n${once}\n---\n${wood(s().doc)}`);
      }
    }
  }
  expect(cases).toBeGreaterThan(4000);
}, 600_000);
const verdict = (v: string) => v.replace(/ «.*»$/, '');

describe('corner planners over every arrangement (R11)', () => {
  it('not vacuous: the standard drawer plans every first action (a follow-on may refuse by rule: a lipped front swapped)', () => {
    const std = rows.find((r) => r.fix === 'std' && r.arr === 'plain')!;
    expect([...std.got].filter(([k, v]) => !k.includes(' then ') && v !== 'planned')).toEqual([]);
  });
  for (const [fix] of FIX) for (const [arr] of ARR) {
    it(`${fix} | ${arr}: never throws; key rule; reload/undo/redo identity; again gives the same wood`, () => {
      const row = rows.find((r) => r.fix === fix && r.arr === arr)!;
      expect(row.bad).toEqual([]);
    });
  }
  for (const [fix] of FIX) {
    it(`${fix}: verdicts and wood do not depend on part order or offset; verdicts not on units`, () => {
      const plain = rows.find((r) => r.fix === fix && r.arr === 'plain')!;
      for (const arr of ['reversed', 'offset', 'metric', 'placed']) {
        const other = rows.find((r) => r.fix === fix && r.arr === arr)!;
        for (const [k, v] of plain.got) expect(verdict(other.got.get(k) ?? 'missing'), `${arr} ${k}: ${other.got.get(k)} vs ${v}`).toBe(verdict(v));
        if (arr === 'reversed') for (const [k, w] of plain.wood) expect(other.wood.get(k), `${arr} ${k}`).toBe(w);
      }
    });
  }
});
