import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument } from './document';
import type { Board, Cut, SloydDocument } from './types';
import { panelFrameDefaults, panelFrameOf, panelFramePlan, type PanelFrameFields } from './panelFrames';
import { rectTenonFaults, rectTenonsOf } from './rectTenons';
import { mortiseFaults, mortiseGroove, mortisesOf } from './mortises';
import { mortiseJointsOf } from './mortiseJoints';
import { mortiseToFitPlan } from './mortiseFit';
import { stubTenonsOf } from './stubTenons';
import { checkDesign, worldSolids } from './designCheck';
import { partGeometry } from './bodies';
import { bodyMesh } from '../viewport/grainTiling';
import { flatDocument, worldParts } from './tree';
import { boardExtents, axisFrame, endFacing } from './geometry';
import { miterFields } from './angleCuts';
import { findSites } from '../generate/joints/sites';
import { cutLabel, cutRegion } from './cuts';
import { partBounds } from './worldBounds';
import { linkByRole } from './roleLinks';
import { PF_CONTAINERS, PF_RAISED_GLASS, PF_RAISED_THIN } from './panelFrameText';
import { explodeOffsets } from './explode';
import { chamferFields } from './angleCuts';
import { buildCutList } from './cutlist';
import { BOX, boxParts, FRAME, frameParts, stile as mStile, rail as mRail } from './splineFixtures';
import { applySplines, findCorners, splinePlan } from './splines';
import { applyBiscuits, biscuitPlan } from './biscuits';
import { applyDowels, dowelPlan } from './dowelledMiters';
import { applyKeys, keyPlan } from './keyedMiters';
import { miterCut } from './angleCuts';
import { applyBoxJoints, boxJointPlan } from './boxJoints';
import { applyDovetails, dovetailPlan } from './dovetails';
import { slidingEndTaken } from './slidingDovetailText';

/** Frame and panel in one action (fu 1223): docs/superpowers/specs/2026-12-22-sloyd-frame-and-panel-design.md. */
type Plan = { doc: SloydDocument; panels: number; tenons: number; length: number; muntins: { tenons: number; length: number } | null; crosses: { tenons: number; length: number } | null; stops: number; raised: { bevel: number; edge: number } | null };
const docOf = (...boards: Board[]): SloydDocument => ({ ...createDocument('d'), boards });
const S = { width: 2.5, thickness: 0.75 };
const stile = (id: string, x: number, o: Partial<Board> = {}) => createBoard({ id, name: `Stile ${id}`, ...S, length: 24, posture: 'upright', position: [x, 0, 0], ...o });
const rail = (id: string, y: number, o: Partial<Board> = {}) => createBoard({ id, name: `Rail ${id}`, ...S, length: 12, posture: 'on-edge', position: [2.5, y, 0], ...o });
const DOOR = ['l', 'r', 't', 'b'];
const door = (o: Partial<Board> = {}) => docOf(stile('l', 0, o), stile('r', 14.5, o), rail('t', 21.5, o), rail('b', 0, o));
const fields = (d: SloydDocument, o: Partial<PanelFrameFields> = {}) => ({ ...panelFrameDefaults(d.units), ...o });
let n = 0;
const run = (d: SloydDocument, ids: string[], o: Partial<PanelFrameFields> = {}) => panelFramePlan(d, ids, fields(d, o), () => `new-${n += 1}`);
const made = (d: SloydDocument, ids: string[], o: Partial<PanelFrameFields> = {}): Plan => { const p = run(d, ids, o); if (p === null || typeof p === 'string') throw new Error(`refused: ${p}`); return p; };
const findings = (d: SloydDocument) => checkDesign(flatDocument(d), { width: null, depth: null, height: null, maxParts: 99 });
/** Every tenon seated, no fault on any part, no finding the plain parts did not have, and `per` joints for each rail. */
function sound(before: SloydDocument, p: Plan, held: 'grooves' | 'rabbets' = 'grooves') {
  const parts = worldParts(p.doc);
  expect(mortiseJointsOf(parts)).toHaveLength(p.tenons + (p.muntins?.tenons ?? 0) + (p.crosses?.tenons ?? 0));
  for (const b of parts) {
    for (const t of rectTenonsOf(b)) expect(rectTenonFaults(b, t)).toEqual([]);
    for (const m of mortisesOf(b)) { expect(mortiseFaults(b, m)).toEqual([]); expect(mortiseGroove(b, m) === null).toBe(held === 'rabbets'); }
  }
  expect(findings(p.doc).filter((v) => !findings(before).some((x) => x.kind === v.kind))).toEqual([]);
}
const box = (d: SloydDocument, name: string) => { const b = partBounds(worldParts(d).find((x) => x.name === name)!); return [...b.min, ...b.max].map((v) => Math.round(v * 1e6) / 1e6); };
const by = (d: SloydDocument, id: string) => worldParts(d).find((b) => b.id === id)!;

/** A plan's document as a short hash, its made-up ids by their order (a counter in base 36: letters too); the version as it was when they were taken. */
const print = (p: Plan) => {
  const seen = new Map<string, string>();
  return createHash('sha256').update(JSON.stringify({ ...p.doc, version: 92 }).replace(/(?:id_[a-z0-9]+_[a-z0-9]+|new-\d+)/g, (x) => { if (!seen.has(x)) seen.set(x, `#${seen.size}`); return seen.get(x)!; })).digest('hex').slice(0, 16);
};

describe('grooved frames are made as they were: without a muntin before there were any (hashes taken on 402b1e8b), with one before rabbets (on d1c49afc)', () => {
  const up = (id: string, x: number, y: number, length: number) => createBoard({ id, name: `Muntin ${id}`, width: 2, thickness: 0.75, length, posture: 'upright', position: [x, y, 0] });
  const leg = { width: 1.5, thickness: 1.5 };
  const mm = (v: number) => v / 25.4;
  const sm = { width: mm(63), thickness: mm(19) };
  const linkedStiles = () => linkByRole(docOf(stile('l', 0), stile('r', 14.5, { rotation: 180 }), rail('t', 21.5), rail('b', 0)), new Map([['l', 'x'], ['r', 'x']]));
  it.each<[string, () => SloydDocument, string[], string]>([
    ['a door', () => door(), DOOR, 'ea99eda31c5e905d'],
    ['three rails', () => docOf(...door().boards as Board[], rail('m', 11)), [...DOOR, 'm'], '655b6b79b07e3180'],
    ['legs running past', () => docOf(stile('l', 0, leg), stile('r', 13.5, leg), rail('t', 21.5, { position: [1.5, 21.5, 0.375] }), rail('b', 5, { position: [1.5, 5, 0.375] })), DOOR, '9b08c51c76c502c5'],
    ['a horn on one stile', () => docOf(stile('l', 0, { length: 25 }), stile('r', 14.5), rail('t', 21.5), rail('b', 0)), DOOR, 'a3a6cc37f418d765'],
    ['metric', () => ({ ...docOf(stile('l', 0, { ...sm, length: mm(600) }), stile('r', mm(363), { ...sm, length: mm(600) }), rail('t', 0, { ...sm, length: mm(300), position: [mm(63), mm(537), 0] }),
      rail('b', 0, { ...sm, length: mm(300), position: [mm(63), 0, 0] })), units: { display: 'metric-mm', precision: 1 } as unknown as SloydDocument['units'] }), DOOR, 'd811793ffb29143c'],
    ['linked stiles', linkedStiles, DOOR, '1082d0f858aa4a9b'],
    ['an assembly placed twice', () => ({ ...createDocument('d'), definitions: [{ id: 'D', boards: door().boards, instances: [], hardware: [] }],
      instances: [0, 1].map((k) => ({ id: `i${k}`, name: `Door ${k}`, definition: 'D', position: [30 * k, 2, 0], rotation: k * 90 })) as SloydDocument['instances'] }), DOOR.map((id) => `i0/${id}`), 'f78ec138866b5100'],
    ['a four-panel door', () => docOf(...door().boards as Board[], rail('m', 10, { width: 4 }), up('d', 7.5, 2.5, 7.5), up('u', 7.5, 14, 7.5)), [...DOOR, 'm', 'd', 'u'], 'c77be07e7d27c5d7'],
    ['a muntin on one side of a middle rail', () => docOf(...door().boards as Board[], rail('m', 10, { width: 1.75 }), up('d', 7.5, 2.5, 7.5)), [...DOOR, 'm', 'd'], 'ee68b2cd00b75c45'],
    ['muntins past one another', () => docOf(...door().boards as Board[], rail('m', 10, { width: 3 }), up('d', 7.5, 2.5, 7.5), up('u', 8.75 + 1 / 32, 13, 8.5)), [...DOOR, 'm', 'd', 'u'], '6944681e2bd97c0c'],
  ])('%s', (_n, d, ids, want) => { expect(print(made(d(), ids))).toBe(want); });
});

describe('what is a frame (F1, F2)', () => {
  it('two stiles and the rails between them, in any order of selection', () => {
    expect(panelFrameOf(door(), ['t', 'r', 'b', 'l'])).toEqual({ stiles: ['l', 'r'], rails: ['b', 't'], bars: [], openings: [{ left: 'l', right: 'r', lower: 'b', upper: 't' }], up: 1, run: 0, through: 2 });
  });
  it.each<[string, SloydDocument, string[]]>([
    ['three parts', door(), ['l', 'r', 't']],
    ['a fifth part', docOf(...door().boards as Board[], createBoard({ id: 'x', position: [40, 0, 0] })), [...DOOR, 'x']],
    ['a rail short of one stile', docOf(stile('l', 0), stile('r', 14.5), rail('t', 21.5), rail('b', 0, { length: 11 })), DOOR],
    ['two rails touching', docOf(stile('l', 0), stile('r', 14.5), rail('t', 2.5), rail('b', 0)), DOOR],
    ['shelves between two sides', docOf(stile('l', 0, { width: 0.75, thickness: 10, posture: 'upright' }), stile('r', 12.75, { width: 0.75, thickness: 10 }),
      ...[0, 12].map((y, i) => createBoard({ id: `s${i}`, length: 12, width: 10, thickness: 0.75, posture: 'flat', position: [0.75, y, 0] }))), ['l', 'r', 's0', 's1']],
    ['a leaning stile', docOf(stile('l', 0, { lean: { x: 3, z: 0, face: 'thickness' } } as Partial<Board>), stile('r', 14.5), rail('t', 21.5), rail('b', 0)), DOOR],
  ])('not %s', (_n, d, ids) => { expect(panelFrameOf(d, ids)).toBeNull(); expect(run(d, ids)).toBeNull(); });
});

describe('the frame made', () => {
  it('a door: grooves, haunched tenons, mortises, a panel 1/16" short of each groove', () => {
    const d = door();
    const p = made(d, DOOR);
    sound(d, p);
    expect([p.panels, p.tenons, p.length]).toEqual([1, 4, 1.5]);
    expect(box(p.doc, 'Panel')).toEqual([2.1875, 2.1875, 0.25, 14.8125, 21.8125, 0.5]);
    const panel = worldParts(p.doc).find((b) => b.name === 'Panel')!;
    expect([panel.length, panel.width, panel.thickness, panel.posture, panel.material]).toEqual([19.625, 12.625, 0.25, 'upright', by(d, 'l').material]);
    expect(by(p.doc, 't').length).toBe(15);
    expect(rectTenonsOf(by(p.doc, 'b')).map((t) => [t.width, t.widthFrom, t.widthInset, t.haunchFrom, t.haunchLength])).toEqual(Array(2).fill([1.4375, 'max', 0.375, 'min', 0.375]));
    for (const id of DOOR) expect(by(p.doc, id).cuts.map((c) => [c.across, c.offset, c.width, c.depth, c.stopMin, c.stopMax])).toEqual([['length', 0.25, 0.25, 0.375, 0, 0]]);
  });
  it('two panels: the middle rail grooved on both edges, its tenons without a haunch', () => {
    const d = docOf(...door().boards as Board[], rail('m', 11));
    const p = made(d, [...DOOR, 'm']);
    sound(d, p);
    expect([p.panels, p.tenons]).toEqual([2, 6]);
    expect(by(p.doc, 'm').cuts).toHaveLength(2);
    expect(rectTenonsOf(by(p.doc, 'm')).map((t) => [t.width, t.haunchFrom])).toEqual([[1.75, undefined], [1.75, undefined]]);
    expect(worldParts(p.doc).slice(-2).map((b) => b.name)).toEqual(['Panel', 'Panel (1)']);
    expect(box(p.doc, 'Panel').slice(1, 5)).toEqual([2.1875, 0.25, 14.8125, 11.3125]);
  });
  it('legs running past the lower rail: the groove stops at its tenon, no haunch there; thicker legs keep the panel in line', () => {
    const leg = { width: 1.5, thickness: 1.5 };
    const d = docOf(stile('l', 0, leg), stile('r', 13.5, leg), rail('t', 21.5, { position: [1.5, 21.5, 0.375] }), rail('b', 5, { position: [1.5, 5, 0.375] }));
    const p = made(d, DOOR);
    sound(d, p);
    expect(p.length).toBe(1.1875);
    expect(by(p.doc, 'l').cuts.map((c) => [c.offset, c.stopMin, c.stopMax])).toEqual([[0.625, 5.6875, 0]]);
    expect(rectTenonsOf(by(p.doc, 'b')).map((t) => t.haunchFrom)).toEqual([undefined, undefined]);
    expect(rectTenonsOf(by(p.doc, 't')).map((t) => t.haunchFrom)).toEqual(['max', 'max']);
    expect(box(p.doc, 'Panel').filter((_, i) => i % 3 === 2)).toEqual([0.625, 0.875]);
  });
  it('a horn on one stile only: that end alone has no haunch', () => {
    const d = docOf(stile('l', 0, { length: 25 }), stile('r', 14.5), rail('t', 21.5), rail('b', 0));
    const p = made(d, DOOR);
    sound(d, p);
    expect(rectTenonsOf(by(p.doc, 't')).filter((t) => t.haunchFrom === undefined)).toHaveLength(1);
    expect(by(p.doc, 'l').cuts[0]!.stopMax).toBe(1.6875);
  });
  it.each([90, 180, 270] as const)('turned %s°', (rotation) => {
    // The door about the vertical, each part by its own turn, set where the turned door has it.
    const at = (x: number, len: number, y: number): [number, number, number] => (rotation === 180 ? [17 - x - len, y, 0] : [0, y, rotation === 90 ? 17 - x - len : x]);
    const d = docOf(stile('l', 0, { rotation, position: at(0, 2.5, 0) }), stile('r', 0, { rotation, position: at(14.5, 2.5, 0) }),
      rail('t', 0, { rotation, position: at(2.5, 12, 21.5) }), rail('b', 0, { rotation, position: at(2.5, 12, 0) }));
    sound(d, made(d, DOOR));
  });
  it('lying flat, the panel along the stiles; stiles lying across a standing frame, the panel upright', () => {
    const flat = (id: string, o: Partial<Board>) => createBoard({ id, name: id, ...S, posture: 'flat', ...o });
    const f = docOf(flat('l', { length: 24, position: [0, 0, 0] }), flat('r', { length: 24, position: [0, 0, 14.5] }),
      flat('t', { length: 12, rotation: 90, position: [0, 0, 2.5] }), flat('b', { length: 12, rotation: 90, position: [21.5, 0, 2.5] }));
    const p = made(f, DOOR);
    sound(f, p);
    const panel = worldParts(p.doc).find((b) => b.name === 'Panel')!;
    expect([panel.posture, panel.length, panel.width]).toEqual(['flat', 19.625, 12.625]);
    const w = docOf(createBoard({ id: 'l', ...S, length: 24, posture: 'on-edge' }), createBoard({ id: 'r', ...S, length: 24, posture: 'on-edge', position: [0, 14.5, 0] }),
      createBoard({ id: 't', ...S, length: 12, posture: 'upright', position: [0, 2.5, 0] }), createBoard({ id: 'b', ...S, length: 12, posture: 'upright', position: [21.5, 2.5, 0] }));
    const q = made(w, DOOR);
    sound(w, q);
    const up = worldParts(q.doc).find((b) => b.name === 'Panel')!;
    expect([up.posture, up.length, up.width]).toEqual(['upright', 12.625, 19.625]);
  });
  it('in metric', () => {
    const mm = (v: number) => v / 25.4;
    const s = { width: mm(63), thickness: mm(19) };
    const d: SloydDocument = { ...docOf(stile('l', 0, { ...s, length: mm(600) }), stile('r', mm(363), { ...s, length: mm(600) }),
      rail('t', 0, { ...s, length: mm(300), position: [mm(63), mm(537), 0] }), rail('b', 0, { ...s, length: mm(300), position: [mm(63), 0, 0] })), units: { display: 'metric-mm', precision: 1 } as unknown as SloydDocument['units'] };
    const p = made(d, DOOR);
    sound(d, p);
    expect(p.length * 25.4).toBeCloseTo(38, 9);
    const panel = worldParts(p.doc).find((b) => b.name === 'Panel')!;
    expect([panel.length * 25.4, panel.width * 25.4, panel.thickness * 25.4].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([491, 317, 6]);
  });
  it('parts overlapping elsewhere already are no reason to refuse', () => {
    const d = docOf(...door().boards as Board[], createBoard({ id: 'x', name: 'X', position: [40, 0, 0] }), createBoard({ id: 'y', name: 'Y', position: [41, 0, 0] }));
    expect(findings(d).some((v) => v.kind === 'overlap')).toBe(true);
    expect(made(d, DOOR).tenons).toBe(4);
  });
  it('a groove already there is kept, not cut twice; a different one refuses', () => {
    const g: Cut = { id: 'mine', face: 'width', from: 'max', across: 'length', offset: 0.25, width: 0.25, depth: 0.375, stopMin: 0, stopMax: 0 };
    const d = docOf(stile('l', 0, { cuts: [g] }), stile('r', 14.5), rail('t', 21.5), rail('b', 0));
    const p = made(d, DOOR);
    sound(d, p);
    expect(by(p.doc, 'l').cuts).toEqual([g]);
    expect(run(docOf(stile('l', 0, { cuts: [{ ...g, depth: 0.25 }] }), stile('r', 14.5), rail('t', 21.5), rail('b', 0)), DOOR)).toMatch(/groove would run into another feature on Stile l/);
  });
});

describe('mortises already there', () => {
  /** `d` framed, then `plain` put back as they were and the panels taken out: the rest keeps its grooves and mortises. */
  const undone = (d: SloydDocument, ids: string[], plain: string[]) => {
    const p = made(d, ids).doc;
    return { ...d, boards: d.boards.map((b) => (plain.includes(b.id) ? b : p.boards.find((x) => x.id === b.id)!)) } as SloydDocument;
  };
  it('the stiles\' own are used again, none cut twice', () => {
    const d = undone(door(), DOOR, ['t', 'b']);
    const p = made(d, DOOR);
    sound(d, p);
    expect(['l', 'r'].map((id) => mortisesOf(by(p.doc, id)))).toEqual(['l', 'r'].map((id) => mortisesOf(by(d, id))));
  });
  it('one stile\'s own and the other\'s cut now', () => {
    const d = undone(door(), DOOR, ['t', 'b', 'r']);
    const p = made(d, DOOR);
    sound(d, p);
    expect(['l', 'r'].map((id) => mortisesOf(by(p.doc, id)).length)).toEqual([2, 2]);
  });
  it('a middle rail\'s own for the muntins', () => {
    const up = (id: string, y: number, length: number) => createBoard({ id, name: id, width: 2, thickness: 0.75, length, posture: 'upright', position: [7.5, y, 0] });
    const plain = docOf(...door().boards as Board[], rail('m', 10, { width: 3 }), up('d', 2.5, 7.5), up('u', 13, 8.5));
    const ids = [...DOOR, 'm', 'd', 'u'];
    const p = made(plain, ids).doc;
    // The middle rail grooved and mortised, its own tenons taken off again.
    const m = p.boards.find((b) => b.id === 'm') as Board;
    const d = { ...plain, boards: plain.boards.map((b) => (b.id === 'm' ? { ...b, cuts: m.cuts, mortises: m.mortises!.map((x) => ({ ...x, station: x.station - 1.5 })) } : b)) } as SloydDocument;
    const q = made(d, ids);
    sound(d, q);
    expect(mortisesOf(by(q.doc, 'm'))).toHaveLength(2);
  });
});

describe('refusals', () => {
  const refused = (d: SloydDocument, ids: string[], o: Partial<PanelFrameFields> = {}) => { const p = run(d, ids, o); expect(typeof p).toBe('string'); return p as string; };
  it('fields', () => {
    expect(refused(door(), DOOR, { panel: 0 })).toMatch(/more than zero/);
    expect(refused(door(), DOOR, { room: 0.375 })).toMatch(/less than the grooves are deep/);
    expect(refused(door(), DOOR, { room: -0.1 })).toMatch(/zero or more/);
    expect(refused(door(), DOOR, { tenon: 0.375 })).toMatch(/longer than the grooves are deep/);
    sound(door(), made(door(), DOOR, { room: 0 }));
    expect(made(door(), DOOR, { tenon: 0.5 }).length).toBe(0.5); // typed: any longer than the groove
  });
  it('too thin beside the groove, a stile too narrow, a rail too narrow, each named', () => {
    expect(refused(door(), DOOR, { panel: 0.5625 })).toMatch(/^Stile l would keep less than 1\/8"/);
    expect(refused(docOf(stile('l', 1.75, { width: 0.75 }), stile('r', 14.5), rail('t', 21.5), rail('b', 0)), DOOR)).toMatch(/^Stile l is too narrow/);
    expect(refused(docOf(stile('l', 0), stile('r', 14.5), rail('t', 23, { width: 1 }), rail('b', 0)), DOOR)).toMatch(/^Rail t is too narrow/);
  });
  it('Auto by the narrower stile, whichever it is', () => {
    expect(made(docOf(stile('l', 0), stile('r', 14.5, { width: 1.5 }), rail('t', 21.5), rail('b', 0)), DOOR).length).toBe(1.1875);
    expect(made(docOf(stile('l', 1, { width: 1.5 }), stile('r', 14.5), rail('t', 21.5), rail('b', 0)), DOOR).length).toBe(1.1875);
  });
  it('a rail with a tenon already, and another part standing where a stile is', () => {
    const t = { id: 'own', end: 'min' as const, length: 1, width: 1.5, widthFrom: 'min' as const, widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min' as const, thicknessInset: 0.25 };
    expect(refused(docOf(stile('l', 0), stile('r', 14.5), rail('t', 21.5, { rectTenons: [t] }), rail('b', 0)), DOOR)).toBe('Rail t already has a tenon on that end — remove it first.');
    expect(refused(docOf(stile('z', 0, { name: 'Twin' }), ...door().boards as Board[]), DOOR)).toMatch(/sits on both Twin and Stile l/);
  });
  it('dovetails or box joints on a stile\'s end', () => {
    const cap = createBoard({ id: 'c', name: 'Cap', width: 2.5, thickness: 0.75, length: 9, posture: 'flat', rotation: 90, position: [0, 23.25, 0.75] });
    const d = docOf(...door().boards as Board[], cap);
    const boxed = applyBoxJoints(d, boxJointPlan(d, ['l', 'c'], { width: 0.5, swap: false }) as never);
    expect(by(boxed, 'l').cuts.length).toBeGreaterThan(0);
    expect(run(boxed, DOOR)).toBe('The groove would run into another feature on Stile l — move or remove that feature first.');
    const tailed = applyDovetails(d, dovetailPlan(d, ['l', 'c'], { slope: 8, count: null, swap: false, joint: 'through' }) as never);
    expect(by(tailed, 'l').dovetails).toBeDefined();
    expect(run(tailed, DOOR)).toBe('The mortise would run off its face or into another feature — move it or make it smaller.');
  });
  it('a panel already standing in the opening', () => {
    const d = docOf(...door().boards as Board[], createBoard({ id: 'p', name: 'Old panel', length: 19, width: 12, thickness: 0.25, posture: 'upright', position: [2.5, 2.5, 0.25] }));
    expect(refused(d, DOOR)).toBe('Panel would run into Old panel — move or delete Old panel first.');
  });
});

describe('linked parts and assemblies (F10, F11)', () => {
  const linked = (d: SloydDocument, ...groups: string[][]) => linkByRole(d, new Map(groups.flatMap((g, i) => g.map((id) => [id, `role${i}`] as [string, string]))));
  it('linked stiles, one turned half round: one groove and one set of mortises serve both, and they stay linked', () => {
    const d = linked(docOf(stile('l', 0), stile('r', 14.5, { rotation: 180 }), rail('t', 21.5), rail('b', 0)), ['l', 'r']);
    expect(d.shapes).toHaveLength(1);
    const p = made(d, DOOR);
    sound(d, p);
    expect(p.doc.shapes).toHaveLength(1);
    expect([by(p.doc, 'l').cuts.length, mortisesOf(by(p.doc, 'r')).length]).toEqual([1, 2]);
  });
  it('linked stiles the same way round, and linked rails, refuse and are named', () => {
    expect(run(linked(door(), ['l', 'r']), DOOR)).toBe('Stile l and Stile r are linked, but the frame cuts them differently — unlink them first.');
    expect(run(linked(door(), ['t', 'b']), DOOR)).toMatch(/^Rail [tb] and Rail [tb] are linked, but the frame cuts them differently/);
  });
  it('linked middle rails share their grooves and tenons', () => {
    const d = linked(docOf(...door().boards as Board[], rail('m', 7), rail('k', 14)), ['m', 'k']);
    const p = made(d, [...DOOR, 'm', 'k']);
    sound(d, p);
    expect([p.panels, p.tenons, p.doc.shapes.length]).toEqual([3, 8, 1]);
  });
  it('a part linked to one outside the frame refuses', () => {
    const d = linked(docOf(...door().boards as Board[], stile('z', 40)), ['l', 'z']);
    expect(run(d, DOOR)).toBe('Stile l is linked to Stile z, which is not in this frame and would be cut too — unlink Stile l first.');
  });
  const placed = (...instances: Partial<SloydDocument['instances'][number]>[]): SloydDocument => ({ ...createDocument('d'), definitions: [{ id: 'D', boards: door().boards, instances: [], hardware: [] }],
    instances: instances.map((i, k) => ({ id: `i${k}`, name: `Door ${k}`, definition: 'D', position: [30 * k, 2, 0], rotation: 0, ...i })) as SloydDocument['instances'] });
  it('an assembly placed twice, the second turned: both get the panel, stored once', () => {
    const d = placed({}, { rotation: 90 });
    const p = made(d, DOOR.map((id) => `i0/${id}`));
    expect(p.doc.definitions[0]!.boards).toHaveLength(5);
    expect(mortiseJointsOf(worldParts(p.doc))).toHaveLength(8);
    expect(findings(p.doc).filter((v) => v.kind === 'overlap')).toEqual([]);
    expect(worldParts(p.doc).filter((b) => b.name === 'Panel').map((b) => partBounds(b).min[1])).toEqual([4.1875, 4.1875]);
  });
  it('linked stiles as a mirrored pair share one groove', () => {
    const d = linked(door(), ['l', 'r']);
    const pair = { ...d, boards: d.boards.map((b) => (b.id === 'r' ? { ...b, mirrored: true } : b)) } as SloydDocument;
    const p = made(pair, DOOR);
    sound(pair, p);
    expect([by(p.doc, 'l').cuts.length, p.doc.shapes.length]).toEqual([1, 1]);
  });
  it('two placements whose doors stand in one another: said without a part to delete', () => {
    const d = placed({}, { position: [6, 2, 0] });
    const s = run(d, DOOR.map((id) => `i0/${id}`));
    expect(s).toBe('Door 0 › Panel would run into Door 1 › Stile l once the frame is made — move them apart first.');
  });
  it('inside a mirrored copy, and parts of two assemblies, refuse', () => {
    expect(run(placed({}, { mirrored: true, position: [80, 0, 0] } as object), DOOR.map((id) => `i1/${id}`))).toMatch(/mirrored copy yet/);
    expect(typeof run(placed({}, { mirrored: true, position: [80, 0, 0] } as object), DOOR.map((id) => `i0/${id}`))).toBe('object');
    const two: SloydDocument = { ...placed({ position: [0, 0, 0] }), boards: [stile('q', 14.5)], definitions: [{ id: 'D', boards: door().boards.filter((b) => b.id !== 'r'), instances: [], hardware: [] }] };
    expect(run(two, ['i0/l', 'i0/t', 'i0/b', 'q'])).toBe(PF_CONTAINERS);
  });
  it('two frames on one leg: the second frame\'s tenons would meet the first\'s in the leg, which refuses; shorter ones fit', () => {
    // A cabinet corner: legs 1-1/2" square, a side frame along x and a back frame along z on the same leg, the rails flush with the legs' outsides.
    const leg = (id: string, x: number, z: number) => stile(id, 0, { width: 1.5, thickness: 1.5, position: [x, 0, z] });
    const d = docOf(leg('l', 0, 0), leg('r', 13.5, 0), leg('f', 0, 13.5), rail('t', 0, { position: [1.5, 21.5, 0] }), rail('b', 0, { position: [1.5, 3, 0] }),
      rail('u', 0, { rotation: 90, position: [0, 21.5, 1.5] }), rail('v', 0, { rotation: 90, position: [0, 3, 1.5] }));
    const one = made(d, DOOR);
    const said = run(one.doc, ['l', 'f', 'u', 'v']);
    expect(said).toBe('A mortise would run into another mortise or a hole in Stile l — try shorter tenons, or move it.');
    const short = made(d, DOOR, { tenon: 0.875 });
    const both = made(short.doc, ['l', 'f', 'u', 'v'], { tenon: 0.875 });
    expect(mortiseJointsOf(worldParts(both.doc))).toHaveLength(8);
    expect(findings(both.doc).filter((v) => v.kind === 'overlap')).toEqual([]);
  });
});

describe('muntins (fu 1226 (a); docs/superpowers/specs/2026-12-22-sloyd-muntins-design.md)', () => {
  const linked = (d: SloydDocument, ...groups: string[][]) => linkByRole(d, new Map(groups.flatMap((g, i) => g.map((id) => [id, `role${i}`] as [string, string]))));
  /** An upright `w` wide between two rails, from `y`, its left edge at `x`. */
  const muntin = (id: string, x: number, y: number, length: number, o: Partial<Board> = {}) =>
    createBoard({ id, name: `Muntin ${id}`, width: 2, thickness: 0.75, length, posture: 'upright', position: [x, y, 0], ...o });
  /** The door with a middle rail `w` wide from y = 10; rails at 0 to 2.5 and 21.5 to 24. */
  const three = (w: number, ...more: Board[]) => docOf(...door().boards as Board[], rail('m', 10, { width: w }), ...more);
  const lower = (x: number, id = 'd', o: Partial<Board> = {}) => muntin(id, x, 2.5, 7.5, o);
  const upper = (x: number, w: number, id = 'u', o: Partial<Board> = {}) => muntin(id, x, 10 + w, 11.5 - w, o);
  const IDS = [...DOOR, 'm'];
  const refused = (d: SloydDocument, ids: string[], o: Partial<PanelFrameFields> = {}) => { const p = run(d, ids, o); expect(typeof p).toBe('string'); return p as string; };
  const tenonLengths = (d: SloydDocument, id: string) => rectTenonsOf(by(d, id)).map((t) => t.length);

  it('read by place, whatever the order they are selected in', () => {
    const d = three(3, upper(7.5, 3), lower(9, 'e'), lower(4));
    expect(panelFrameOf(d, ['u', 'e', 'm', 't', 'd', 'l', 'b', 'r'])).toEqual({ stiles: ['l', 'r'], rails: ['b', 'm', 't'], bars: [{ id: 'd', upright: true, into: ['b', 'm'] }, { id: 'e', upright: true, into: ['b', 'm'] }, { id: 'u', upright: true, into: ['m', 't'] }],
      openings: [['l', 'd', 'b', 'm'], ['d', 'e', 'b', 'm'], ['e', 'r', 'b', 'm'], ['l', 'u', 'm', 't'], ['u', 'r', 'm', 't']].map(([left, right, lower, upper]) => ({ left, right, lower, upper })), up: 1, run: 0, through: 2 });
  });
  it('a four-panel door: muntins grooved on both edges, tenoned into both rails, a panel in each opening', () => {
    const d = three(4, lower(7.5), upper(7.5, 4));
    const p = made(d, [...IDS, 'd', 'u']);
    sound(d, p);
    // The middle rail 4": half of what is left with 1/4" between, less the clearance.
    expect([p.panels, p.tenons, p.length, p.muntins]).toEqual([4, 6, 1.5, { tenons: 4, length: 1.5 }]);
    for (const id of ['d', 'u']) {
      expect(by(p.doc, id).cuts.map((c) => [c.face, c.offset, c.width, c.depth, c.stopMin, c.stopMax])).toEqual([['width', 0.25, 0.25, 0.375, 0, 0], ['width', 0.25, 0.25, 0.375, 0, 0]]);
      expect(rectTenonsOf(by(p.doc, id)).map((t) => [t.width, t.widthInset, t.thickness, t.haunchFrom])).toEqual(Array(2).fill([1.25, 0.375, 0.25, undefined]));
    }
    const boxes = worldParts(p.doc).filter((b) => /^Panel/.test(b.name)).map((b) => box(p.doc, b.name));
    expect(boxes).toEqual([[2.1875, 2.1875, 0.25, 7.8125, 10.3125, 0.5], [9.1875, 2.1875, 0.25, 14.8125, 10.3125, 0.5],
      [2.1875, 13.6875, 0.25, 7.8125, 21.8125, 0.5], [9.1875, 13.6875, 0.25, 14.8125, 21.8125, 0.5]]);
  });
  it('several in a row, and none in another', () => {
    const d = three(3, lower(4, 'd', { width: 1.5 }), lower(7.75, 'e', { width: 1.5 }), lower(11.5, 'g', { width: 1.5 }));
    const p = made(d, [...IDS, 'g', 'd', 'e']);
    sound(d, p);
    expect([p.panels, p.muntins!.tenons]).toEqual([5, 6]);
  });
  describe('how long their tenons are (N7)', () => {
    /** The wood left between the middle rail's lower mortise and its upper groove's floor. */
    const left = (d: SloydDocument, w: number) => w - 0.375 - Math.max(...mortisesOf(by(d, 'm')).map((m) => m.depth!));
    it.each([[1.75, 1.0625], [2, 1.3125], [2.25, 1.5]])('one side only of a %s" middle rail: short of the groove in its other edge', (w, length) => {
      const d = three(w, lower(7.5));
      const p = made(d, [...IDS, 'd']);
      sound(d, p);
      expect(p.muntins).toEqual({ tenons: 2, length });
      expect(left(p.doc, w)).toBeGreaterThanOrEqual(0.25 - 1e-9);
      expect(tenonLengths(p.doc, 'm')).toEqual([1.5, 1.5]);
    });
    it('an outer rail has no groove on its far edge: its whole width less the clearance and 1/4"', () => {
      const d = docOf(stile('l', 0), stile('r', 14.5), rail('t', 21.5), rail('b', 0, { width: 1.75 }), muntin('d', 7.5, 1.75, 19.75));
      const p = made(d, [...DOOR, 'd']);
      sound(d, p);
      expect(p.muntins!.length).toBe(1.4375);
    });
    it('both sides of it: half each with wood between, also when they miss each other by a hair; well apart, their full room', () => {
      const at = (x: number) => { const d = three(3, lower(7.5), upper(x, 3)); const p = made(d, [...IDS, 'd', 'u']); sound(d, p); return p.muntins!.length; };
      expect(at(7.5)).toBe(1.3125);
      // Tenons 1-1/4" wide: past each other by 1/32", then by 1/4".
      expect(at(7.5 + 1.25 + 1 / 32)).toBe(1.3125);
      expect(at(7.5 - 1.25 - 1 / 32)).toBe(1.3125);
      expect(at(7.5 + 1.25 + 0.25)).toBe(1.5);
    });
    it('a middle rail too narrow for both refuses and is named; for one it is wide enough', () => {
      expect(refused(three(1.5, lower(7.5), upper(7.5, 1.5)), [...IDS, 'd', 'u'])).toBe('Rail m is too narrow for tenons from both sides — set them further apart along it, or try shallower grooves or stub tenons, or make it wider.');
      expect(made(three(1.5, lower(7.5)), [...IDS, 'd']).muntins!.length).toBe(0.8125);
    });
    it('a short length typed for the rails binds them too; a long one does not', () => {
      const d = three(3, lower(7.5), upper(7.5, 3));
      const p = made(d, [...IDS, 'd', 'u'], { tenon: 0.5 });
      sound(d, p);
      expect([p.length, p.muntins!.length]).toEqual([0.5, 0.5]);
      expect(made(d, [...IDS, 'd', 'u'], { tenon: 2 }).muntins!.length).toBe(1.3125);
    });
  });
  it('one too narrow for its grooves refuses; a thinner one keeps the panels in line, or refuses', () => {
    expect(refused(three(3, lower(7.5, 'd', { width: 1.125 })), [...IDS, 'd'])).toMatch(/^Muntin d is too narrow: beside its grooves/);
    const d = three(3, lower(7.5, 'd', { thickness: 0.625, position: [7.5, 2.5, 0.0625] }));
    const p = made(d, [...IDS, 'd']);
    sound(d, p);
    expect(by(p.doc, 'd').cuts[0]!.offset).toBe(0.1875);
    expect(refused(three(3, lower(7.5, 'd', { thickness: 0.375, position: [7.5, 2.5, 0.1875] })), [...IDS, 'd'])).toMatch(/^Muntin d would keep less than/);
  });
  it('one with a tenon already refuses', () => {
    const t = { id: 'x', end: 'max' as const, length: 1, width: 1, widthFrom: 'min' as const, widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min' as const, thicknessInset: 0.25 };
    const d = three(3, muntin('d', 7.5, 2.5, 8.5, { rectTenons: [t] }));
    expect(panelFrameOf(d, [...IDS, 'd'])).toBeNull(); // its end is no longer on the rail
    const s = three(3, lower(7.5, 'd', { rectTenons: [t] }));
    expect(refused(s, [...IDS, 'd'])).toBe(slidingEndTaken('Muntin d'));
  });
  it.each<[string, SloydDocument, string[]]>([
    ['one past a rail', docOf(...door().boards as Board[], rail('m', 10, { position: [2.5, 10, 2] }), muntin('d', 7.5, 2.5, 19)), [...IDS, 'd']],
    ['one touching a stile', three(3, lower(2.5)), [...IDS, 'd']],
    ['two touching', three(3, lower(6), lower(8, 'e')), [...IDS, 'd', 'e']],
    ['one short of its rail', three(3, muntin('d', 7.5, 2.5, 7)), [...IDS, 'd']],
    ['one with its width across the frame', docOf(...door().boards as Board[], muntin('d', 7.5, 2.5, 19, { width: 0.75, thickness: 0.7 , rotation: 90 })), [...DOOR, 'd']],
  ])('not a frame: %s', (_n, d, ids) => { expect(panelFrameOf(d, ids)).toBeNull(); });
  it.each([90, 180, 270] as const)('a four-panel door turned %s°', (rotation) => {
    const at = (x: number, len: number, y: number): [number, number, number] => (rotation === 180 ? [17 - x - len, y, 0] : [0, y, rotation === 90 ? 17 - x - len : x]);
    const d = docOf(stile('l', 0, { rotation, position: at(0, 2.5, 0) }), stile('r', 0, { rotation, position: at(14.5, 2.5, 0) }), rail('t', 0, { rotation, position: at(2.5, 12, 21.5) }), rail('b', 0, { rotation, position: at(2.5, 12, 0) }),
      rail('m', 0, { width: 3, rotation, position: at(2.5, 12, 10) }), muntin('d', 0, 0, 7.5, { rotation, position: at(5, 2, 2.5) }), muntin('u', 0, 0, 8.5, { rotation, position: at(9, 2, 13) }));
    const p = made(d, [...IDS, 'd', 'u']);
    sound(d, p);
    expect([p.panels, p.muntins]).toEqual([4, { tenons: 4, length: 1.5 }]);
  });
  it('lying flat, and in metric', () => {
    const flat = (id: string, o: Partial<Board>) => createBoard({ id, name: id, ...S, posture: 'flat', ...o });
    const f = docOf(flat('l', { length: 24, position: [0, 0, 0] }), flat('r', { length: 24, position: [0, 0, 14.5] }), flat('t', { length: 12, rotation: 90, position: [0, 0, 2.5] }),
      flat('b', { length: 12, rotation: 90, position: [21.5, 0, 2.5] }), flat('d', { length: 19, position: [2.5, 0, 7.25] }));
    const p = made(f, [...DOOR, 'd']);
    sound(f, p);
    expect([p.panels, p.muntins!.tenons]).toEqual([2, 2]);
    const m: SloydDocument = { ...three(3, lower(7.5), upper(7.5, 3)), units: { display: 'metric-mm', precision: 1 } as unknown as SloydDocument['units'] };
    const q = made(m, [...IDS, 'd', 'u']);
    sound(m, q);
    // 76.2 mm: (76.2 - 6) / 2 - 2, down to the millimetre.
    expect(q.muntins!.length * 25.4).toBeCloseTo(33, 9);
  });
  describe('linked (N10)', () => {
    const rails = (...more: Board[]) => linked(docOf(stile('l', 0, { length: 36 }), stile('r', 14.5, { length: 36 }), rail('t', 33.5), rail('b', 0), rail('m', 10, { width: 3 }), rail('k', 22, { width: 3 }), ...more), ['m', 'k']);
    const all = [...IDS, 'k'];
    const row = (id: string, x: number, i: number) => muntin(id, x, [2.5, 13, 25][i]!, [7.5, 9, 8.5][i]!);
    it('muntins share their grooves and tenons; the middle rails too, with the same muntins on every side', () => {
      const d = linked(three(3, lower(4.5, 'd'), lower(9.5, 'e')), ['d', 'e']);
      const p = made(d, [...IDS, 'd', 'e']);
      sound(d, p);
      expect(p.doc.shapes).toHaveLength(1);
      const r = rails(row('d', 7.5, 0), row('u', 7.5, 1), row('v', 7.5, 2));
      const q = made(r, [...all, 'd', 'u', 'v']);
      sound(r, q);
      expect(['m', 'k'].map((id) => mortisesOf(by(q.doc, id)).length)).toEqual([2, 2]);
    });
    it('middle rails whose muntins stand elsewhere, or in some rows only, refuse: neither is given the other\'s mortises', () => {
      const said = 'Rail m and Rail k are linked, but the frame cuts them differently — unlink them first.';
      expect(refused(rails(row('d', 7.5, 0), row('u', 7.5, 1), row('v', 4, 2)), [...all, 'd', 'u', 'v'])).toBe(said);
      expect(refused(rails(row('d', 7.5, 0)), [...all, 'd'])).toBe(said);
      // Half over one another: the second mortise would run into the linked one.
      expect(refused(rails(row('d', 7.5, 0), row('u', 7.5, 1), row('v', 8, 2)), [...all, 'd', 'u', 'v'])).toBe(said);
    });
  });
  it('in an assembly placed twice: stored once, sound in both', () => {
    const own = three(3, lower(7.5), upper(7.5, 3)).boards;
    const d: SloydDocument = { ...createDocument('d'), definitions: [{ id: 'D', boards: own, instances: [], hardware: [] }],
      instances: [0, 1].map((k) => ({ id: `i${k}`, name: `Door ${k}`, definition: 'D', position: [30 * k, 2, 0], rotation: 90 * k })) as SloydDocument['instances'] };
    const p = made(d, [...IDS, 'd', 'u'].map((id) => `i0/${id}`));
    expect(p.doc.definitions[0]!.boards).toHaveLength(11);
    expect(mortiseJointsOf(worldParts(p.doc))).toHaveLength(20);
    expect(findings(p.doc).filter((v) => v.kind === 'overlap')).toEqual([]);
  });
});

describe('rabbets (fu 1226 (c); docs/superpowers/specs/2026-12-22-sloyd-rabbeted-frames-design.md)', () => {
  const linked = (d: SloydDocument, ...groups: string[][]) => linkByRole(d, new Map(groups.flatMap((g, i) => g.map((id) => [id, `role${i}`] as [string, string]))));
  const mm = (v: number) => v / 25.4;
  const metric = { display: 'metric-mm', precision: 1 } as unknown as SloydDocument['units'];
  const rab = (d: SloydDocument, ids: string[], o: Partial<PanelFrameFields> = {}) => panelFramePlan(d, ids, { ...panelFrameDefaults(d.units, 'rabbets'), ...o }, () => `new-${n += 1}`);
  const framed = (d: SloydDocument, ids: string[], o: Partial<PanelFrameFields> = {}): Plan => { const p = rab(d, ids, o); if (p === null || typeof p === 'string') throw new Error(`refused: ${p}`); sound(d, p, 'rabbets'); return p; };
  const refused = (d: SloydDocument, ids: string[], o: Partial<PanelFrameFields> = {}) => { const p = rab(d, ids, o); expect(typeof p).toBe('string'); return p as string; };
  const r6 = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
  /** Part `id`'s cuts as world boxes [x0, y0, z0, x1, y1, z1], in order; each must read as a rabbet. */
  const cutsOf = (d: SloydDocument, id: string) => {
    const b = by(d, id);
    const f = axisFrame(b);
    return b.cuts.map((c) => {
      expect(cutLabel(b, c)).toMatch(/^(stopped )?rabbet$/);
      expect(Math.min(c.stopMin, c.stopMax)).toBeGreaterThanOrEqual(0);
      const r = cutRegion(b, c);
      const s = f.map((x, i) => { const [lo, hi] = r[x.dim]; const [p, q] = x.reversed ? [b[x.dim] - hi, b[x.dim] - lo] : [lo, hi]; return [r6(b.position[i]! + p), r6(b.position[i]! + q)]; });
      return [...s.map((x) => x[0]!), ...s.map((x) => x[1]!)];
    }).sort((x, y) => x[1]! - y[1]! || x[0]! - y[0]!);
  };
  const up = (id: string, x: number, y: number, length: number, o: Partial<Board> = {}) => createBoard({ id, name: `Muntin ${id}`, width: 2, thickness: 0.75, length, posture: 'upright', position: [x, y, 0], ...o });
  const four = (o: Partial<Board> = {}) => docOf(...door(o).boards as Board[], rail('m', 10, { width: 3, ...o }), up('d', 4, 2.5, 7.5, o), up('e', 9, 2.5, 7.5, o), up('u', 7.5, 13, 8.5, o));
  const FOUR = [...DOOR, 'm', 'd', 'e', 'u'];

  it('a door: the opening widened 3/8" all round and open at the back, whole tenons past it, the pane against a 1/4" lip', () => {
    const p = framed(door(), DOOR);
    expect([p.panels, p.tenons, p.length, p.muntins]).toEqual([1, 4, 1.5, null]);
    expect(cutsOf(p.doc, 'l')).toEqual([[2.125, 2.125, 0, 2.5, 21.875, 0.5]]);
    expect(cutsOf(p.doc, 'r')).toEqual([[14.5, 2.125, 0, 14.875, 21.875, 0.5]]);
    expect(cutsOf(p.doc, 'b')).toEqual([[1, 2.125, 0, 16, 2.5, 0.5]]);
    expect(cutsOf(p.doc, 't')).toEqual([[1, 21.5, 0, 16, 21.875, 0.5]]);
    // 1/2" in from the opening, so 1/8" past the rabbet; no haunch; a third of 3/4" in the middle.
    expect(rectTenonsOf(by(p.doc, 'b')).map((t) => [t.width, t.widthFrom, t.widthInset, t.thickness, t.thicknessInset, t.haunchFrom])).toEqual(Array(2).fill([1.375, 'max', 0.5, 0.25, 0.25, undefined]));
    expect(box(p.doc, 'Panel')).toEqual([2.1875, 2.1875, 0.375, 14.8125, 21.8125, 0.5]);
  });
  it('from the other face: the same, seen from the back', () => {
    const p = framed(door(), DOOR, { other: true });
    expect(cutsOf(p.doc, 'l')).toEqual([[2.125, 2.125, 0.25, 2.5, 21.875, 0.75]]);
    expect(box(p.doc, 'Panel')).toEqual([2.1875, 2.1875, 0.25, 14.8125, 21.8125, 0.375]);
  });
  it('muntins: each opening its own rabbets, a rail\'s stopping under them, still in place on the rails grown for their tenons', () => {
    const p = framed(four(), FOUR);
    expect([p.panels, p.tenons, p.muntins]).toEqual([5, 6, { tenons: 6, length: 1.5 }]);
    expect(cutsOf(p.doc, 'l').map((c) => [c[1], c[4]])).toEqual([[2.125, 10.375], [12.625, 21.875]]);
    const runs = (id: string) => cutsOf(p.doc, id).map((c) => [c[0], c[3], c[1], c[4]]);
    expect(runs('m')).toEqual([[1, 4.375, 10, 10.375], [5.625, 9.375, 10, 10.375], [10.625, 16, 10, 10.375], [1, 7.875, 12.625, 13], [9.125, 16, 12.625, 13]]);
    expect(runs('b').map((c) => [c[0], c[1]])).toEqual([[1, 4.375], [5.625, 9.375], [10.625, 16]]);
    expect(cutsOf(p.doc, 'd').map((c) => [c[0], c[3]])).toEqual([[4, 4.375], [5.625, 6]]);
    expect(rectTenonsOf(by(p.doc, 'd')).map((t) => [t.width, t.widthInset])).toEqual([[1, 0.5], [1, 0.5]]);
    expect(worldParts(p.doc).filter((b) => /^Panel/.test(b.name)).map((b) => box(p.doc, b.name).filter((_, i) => i !== 2 && i !== 5))).toEqual([
      [2.1875, 2.1875, 4.3125, 10.3125], [5.6875, 2.1875, 9.3125, 10.3125], [10.6875, 2.1875, 14.8125, 10.3125], [2.1875, 12.6875, 7.8125, 21.8125], [9.1875, 12.6875, 14.8125, 21.8125]]);
  });
  it('thick legs running past: cut right through to their own back, the pane in line with the rails', () => {
    const leg = { width: 1.5, thickness: 1.5 };
    const d = docOf(stile('l', 0, leg), stile('r', 13.5, leg), rail('t', 21.5, { position: [1.5, 21.5, 0.375] }), rail('b', 5, { position: [1.5, 5, 0.375] }));
    const p = framed(d, DOOR);
    expect(cutsOf(p.doc, 'l')).toEqual([[1.125, 7.125, 0, 1.5, 21.875, 0.875]]);
    expect(cutsOf(p.doc, 'b')).toEqual([[r6(1.5 - p.length), 7.125, 0.375, r6(13.5 + p.length), 7.5, 0.875]]);
    expect(box(p.doc, 'Panel').filter((_, i) => i % 3 === 2)).toEqual([0.75, 0.875]);
    expect(cutsOf(framed(d, DOOR, { other: true }).doc, 'l')[0]!.filter((_, i) => i % 3 === 2)).toEqual([0.625, 1.5]);
  });
  it('a horn changes nothing', () => {
    const d = docOf(stile('l', 0, { length: 25 }), stile('r', 14.5), rail('t', 21.5), rail('b', 0));
    expect(cutsOf(framed(d, DOOR).doc, 'l')).toEqual([[2.125, 2.125, 0, 2.5, 21.875, 0.5]]);
  });
  it.each([90, 180, 270] as const)('turned %s°: on the low side across the frame, each cut a rabbet', (rotation) => {
    const at = (x: number, len: number, y: number): [number, number, number] => (rotation === 180 ? [17 - x - len, y, 0] : [0, y, rotation === 90 ? 17 - x - len : x]);
    const d = docOf(stile('l', 0, { rotation, position: at(0, 2.5, 0) }), stile('r', 0, { rotation, position: at(14.5, 2.5, 0) }), rail('t', 0, { rotation, position: at(2.5, 12, 21.5) }), rail('b', 0, { rotation, position: at(2.5, 12, 0) }),
      rail('m', 0, { width: 3, rotation, position: at(2.5, 12, 10) }), up('d', 0, 0, 7.5, { rotation, position: at(5, 2, 2.5) }), up('u', 0, 0, 8.5, { rotation, position: at(9, 2, 13) }));
    const p = framed(d, [...DOOR, 'm', 'd', 'u']);
    const k = rotation === 180 ? 2 : 0;
    for (const id of [...DOOR, 'm', 'd', 'u']) for (const c of cutsOf(p.doc, id)) expect([c[k], c[k + 3]]).toEqual([0, 0.5]);
    expect(worldParts(p.doc).filter((b) => /^Panel/.test(b.name)).map((b) => box(p.doc, b.name)).every((x) => x[k] === 0.375 && x[k + 3] === 0.5)).toBe(true);
  });
  it('lying flat: on top, the pane on its lip; the other face is underneath', () => {
    const flat = (id: string, o: Partial<Board>) => createBoard({ id, name: id, ...S, posture: 'flat', ...o });
    const f = docOf(flat('l', { length: 24, position: [0, 0, 0] }), flat('r', { length: 24, position: [0, 0, 14.5] }), flat('t', { length: 12, rotation: 90, position: [0, 0, 2.5] }),
      flat('b', { length: 12, rotation: 90, position: [21.5, 0, 2.5] }), flat('d', { length: 19, position: [2.5, 0, 7.25] }));
    const p = framed(f, [...DOOR, 'd']);
    for (const id of [...DOOR, 'd']) for (const c of cutsOf(p.doc, id)) expect([c[1], c[4]]).toEqual([0.25, 0.75]);
    expect(box(p.doc, 'Panel').filter((_, i) => i % 3 === 1)).toEqual([0.25, 0.375]);
    expect(box(framed(f, [...DOOR, 'd'], { other: true }).doc, 'Panel').filter((_, i) => i % 3 === 1)).toEqual([0.375, 0.5]);
  });
  it('in metric: whole millimetres, each cut a rabbet to the face', () => {
    const s = { width: mm(63), thickness: mm(19) };
    const d: SloydDocument = { ...docOf(stile('l', 0, { ...s, length: mm(600) }), stile('r', mm(363), { ...s, length: mm(600) }),
      rail('t', 0, { ...s, length: mm(300), position: [mm(63), mm(537), 0] }), rail('b', 0, { ...s, length: mm(300), position: [mm(63), 0, 0] })), units: metric };
    const p = framed(d, DOOR);
    expect(cutsOf(p.doc, 'l')[0]!.map((v) => Math.round(v * 25.4 * 1e3) / 1e3)).toEqual([53, 53, 0, 63, 547, 13]);
    expect(rectTenonsOf(by(p.doc, 'b')).map((t) => [r6(t.thickness * 25.4), r6(t.widthInset * 25.4)])).toEqual([[6, 13], [6, 13]]);
    const panel = worldParts(p.doc).find((b) => b.name === 'Panel')!;
    expect([panel.length, panel.width, panel.thickness].map((v) => r6(v * 25.4))).toEqual([491, 317, 4]);
  });
  it('a typed tenon may be shorter than the rabbets are deep; the muntins\' go no longer', () => {
    const p = framed(four(), FOUR, { tenon: 0.25 });
    expect([p.length, p.muntins!.length]).toEqual([0.25, 0.25]);
    expect(refused(four(), FOUR, { tenon: 0 })).toBe('Panel thickness, rabbet depth and tenon length must be more than zero.');
  });
  it('a narrow stile takes a 1/2" tenon, its mortise in whole wood; a groove needs more', () => {
    const d = docOf(stile('l', 1.6875, { width: 0.8125 }), stile('r', 14.5), rail('t', 21.5), rail('b', 0));
    expect(framed(d, DOOR).length).toBe(0.5);
    expect(run(d, DOOR)).toMatch(/^Stile l is too narrow for a tenon longer than the groove/);
  });
  it('a rabbet already there is kept, not cut twice', () => {
    const g: Cut = { id: 'mine', face: 'width', from: 'max', across: 'length', offset: 0, width: 0.5, depth: 0.375, stopMin: 2.125, stopMax: 2.125 };
    const p = framed(docOf(stile('l', 0, { cuts: [g] }), stile('r', 14.5), rail('t', 21.5), rail('b', 0)), DOOR);
    expect(by(p.doc, 'l').cuts).toEqual([g]);
    // On a rail, whose rabbet runs out at both ends.
    const q = framed(docOf(stile('l', 0), stile('r', 14.5), rail('t', 21.5), rail('b', 0, { cuts: [{ ...g, offset: 0.25, stopMin: 0, stopMax: 0 }] })), DOOR);
    expect(by(q.doc, 'b').cuts.map((c) => c.id)).toEqual(['mine']);
  });
  it('refusals', () => {
    expect(refused(door(), DOOR, { room: 0.375 })).toBe('The room for the panel must be zero or more, and less than the rabbets are deep.');
    expect(refused(door(), DOOR, { lip: 0.0625 })).toBe('The lip must be at least 1/8" thick.');
    expect(refused(door(), DOOR, { lip: 0.6875 })).toBe('Stile l is too thin for the panel to lie behind that lip — try a thinner lip or panel, or line the parts up.');
    expect(typeof rab(door(), DOOR, { lip: 0.625, stops: 'none' })).toBe('object');
    expect(refused(door({ thickness: 0.25 }), DOOR, { lip: 0.125 })).toBe('Stile l would keep less than 1/8" of wood beside its joints — use thicker parts, or line the parts up.');
    expect(refused(docOf(stile('l', 0), stile('r', 14.5), rail('t', 22.875, { width: 1.125 }), rail('b', 0)), DOOR)).toBe('Rail t is too narrow: beside its rabbets, its tenons would be under 1/2" wide.');
    expect(refused(docOf(stile('l', 1.75, { width: 0.75 }), stile('r', 14.5), rail('t', 21.5), rail('b', 0)), DOOR)).toBe('Stile l is too narrow for a tenon that holds — type a shorter one, or make it wider.');
    const cut: Cut = { id: 'x', face: 'width', from: 'max', across: 'length', offset: 0.25, width: 0.25, depth: 0.375, stopMin: 0, stopMax: 0 };
    expect(refused(docOf(stile('l', 0, { cuts: [cut] }), stile('r', 14.5), rail('t', 21.5), rail('b', 0)), DOOR)).toBe('The rabbet would run into another feature on Stile l — move or remove that feature first.');
  });
  it('linked stiles: a mirrored pair made; the same way round, or turned half round, refused as linked', () => {
    const d = linked(door(), ['l', 'r']);
    const pair = { ...d, boards: d.boards.map((b) => (b.id === 'r' ? { ...b, mirrored: true } : b)) } as SloydDocument;
    expect(framed(pair, DOOR).doc.shapes).toHaveLength(1);
    const said = 'Stile l and Stile r are linked, but the frame cuts them differently — unlink them first.';
    expect(refused(d, DOOR)).toBe(said);
    expect(refused(linked(docOf(stile('l', 0), stile('r', 14.5, { rotation: 180 }), rail('t', 21.5), rail('b', 0)), ['l', 'r']), DOOR)).toBe(said);
  });
  it('linked middle rails: the same muntins made, others refused as linked', () => {
    const rails = (...more: Board[]) => linked(docOf(stile('l', 0, { length: 36 }), stile('r', 14.5, { length: 36 }), rail('t', 33.5), rail('b', 0), rail('m', 10, { width: 3 }), rail('k', 22, { width: 3 }), ...more), ['m', 'k']);
    const row = (id: string, x: number, i: number) => up(id, x, [2.5, 13, 25][i]!, [7.5, 9, 8.5][i]!);
    expect(framed(rails(row('d', 7.5, 0), row('u', 7.5, 1), row('v', 7.5, 2)), [...DOOR, 'm', 'k', 'd', 'u', 'v']).panels).toBe(6);
    expect(refused(rails(row('d', 7.5, 0), row('u', 7.5, 1), row('v', 4, 2)), [...DOOR, 'm', 'k', 'd', 'u', 'v'])).toBe('Rail m and Rail k are linked, but the frame cuts them differently — unlink them first.');
  });
  describe('two frames on one leg (R10)', () => {
    /** A cabinet's corner: a frame along x and one along z on leg l at the origin, the rails flush outside; its inside is the high side of both. */
    const corner = (o: Partial<Board> = {}) => {
      const leg = (id: string, x: number, z: number, p: Partial<Board> = {}) => stile(id, 0, { width: 1.5, thickness: 1.5, position: [x, 0, z], ...p });
      return docOf(leg('l', 0, 0, o), leg('r', 13.5, 0), leg('f', 0, 13.5), rail('t', 0, { position: [1.5, 21.5, 0] }), rail('b', 0, { position: [1.5, 3, 0] }),
        rail('u', 0, { rotation: 90, position: [0, 21.5, 1.5] }), rail('v', 0, { rotation: 90, position: [0, 3, 1.5] }));
    };
    const SIDE = ['l', 'f', 'u', 'v'];
    it('both panes in from the inside: the rabbets meet at the leg\'s corner, everything seated, both lips whole', () => {
      const one = framed(corner(), DOOR, { other: true, tenon: 0.5 });
      const two = rab(one.doc, SIDE, { other: true, tenon: 0.5 }) as Plan;
      const parts = worldParts(two.doc);
      expect(mortiseJointsOf(parts)).toHaveLength(8);
      for (const b of parts) { for (const m of mortisesOf(b)) expect(mortiseFaults(b, m)).toEqual([]); for (const t of rectTenonsOf(b)) expect(rectTenonFaults(b, t)).toEqual([]); }
      expect(findings(two.doc)).toEqual(findings(corner()));
      expect(cutsOf(two.doc, 'l')).toEqual([[0.25, 5.125, 1.125, 1.5, 21.875, 1.5], [1.125, 5.125, 0.25, 1.5, 21.875, 1.5]]);
      expect(['Panel', 'Panel (1)'].map((x) => box(two.doc, x))).toEqual([[1.1875, 5.1875, 0.25, 13.8125, 21.8125, 0.375], [0.25, 5.1875, 1.1875, 0.375, 21.8125, 13.8125]]);
    });
    it('a groove refuses the same rabbet: it would open the groove\'s side', () => {
      // The side rails flush inside, so their groove would come out into the front frame's rabbet.
      const d = corner();
      const one = framed({ ...d, boards: d.boards.map((b) => (b.id === 'u' || b.id === 'v' ? { ...b, position: [0.75, b.position[1], b.position[2]] } : b)) } as SloydDocument, DOOR, { other: true, tenon: 0.5 });
      expect(run(one.doc, SIDE, { tenon: 0.5 })).toBe('The groove would run into another feature on Stile l — move or remove that feature first.');
    });
    it('a groove in the way still refuses, and so does a rabbet on the same face', () => {
      const across: Cut = { id: 'x', face: 'thickness', from: 'max', across: 'length', offset: 0.75, width: 0.5, depth: 0.375, stopMin: 0, stopMax: 0 };
      expect(refused(corner({ cuts: [across] }), DOOR, { other: true, tenon: 0.5 })).toBe('The rabbet would run into another feature on Stile l — move or remove that feature first.');
      const same: Cut = { id: 'x', face: 'width', from: 'max', across: 'length', offset: 1, width: 0.5, depth: 0.25, stopMin: 0, stopMax: 0 };
      expect(refused(corner({ cuts: [same] }), DOOR, { other: true, tenon: 0.5 })).toBe('The rabbet would run into another feature on Stile l — move or remove that feature first.');
    });
  });
  it('in an assembly placed twice', () => {
    const d: SloydDocument = { ...createDocument('d'), definitions: [{ id: 'D', boards: four().boards, instances: [], hardware: [] }],
      instances: [0, 1].map((k) => ({ id: `i${k}`, name: `Door ${k}`, definition: 'D', position: [30 * k, 2, 0], rotation: 90 * k })) as SloydDocument['instances'] };
    const p = rab(d, FOUR.map((id) => `i0/${id}`)) as Plan;
    expect(p.doc.definitions[0]!.boards).toHaveLength(8 + 5 + 20);
    expect(mortiseJointsOf(worldParts(p.doc))).toHaveLength(24);
    expect(findings(p.doc).filter((v) => v.kind === 'overlap')).toEqual([]);
  });

  describe('the stops (fu 1232 (a); docs/superpowers/specs/2026-12-22-sloyd-glazing-stops-design.md)', () => {
    const stopsOf = (d: SloydDocument) => worldParts(d).filter((b) => /^Stop/.test(b.name));
    const spans = (d: SloydDocument) => stopsOf(d).map((b) => box(d, b.name));
    it('mitered: the rabbet filled behind the pane, flush with the opening and the back, 45° with the long side outward', () => {
      const p = framed(door({ material: 'oak' }), DOOR);
      expect(p.stops).toBe(4);
      expect(spans(p.doc)).toEqual([[2.125, 2.125, 0, 14.875, 2.5, 0.375], [2.125, 21.5, 0, 14.875, 21.875, 0.375], [2.125, 2.125, 0, 2.5, 21.875, 0.375], [14.5, 2.125, 0, 14.875, 21.875, 0.375]]);
      for (const [i, b] of stopsOf(p.doc).entries()) {
        expect([b.material, b.grain, b.width, b.thickness]).toEqual(['oak', 'length', 0.375, 0.375]);
        expect(b.angleCuts.map((c) => miterFields(c, b))).toEqual((['min', 'max'] as const).map((end) => ({ end, across: 'width', ratio: 1, longSide: endFacing(b, i < 2 ? 1 : 0, i % 2 === 0 ? -1 : 1) })));
      }
    });
    it('square: the ones along the rails run full, the others between them', () => {
      const p = framed(door(), DOOR, { stops: 'square' });
      expect(spans(p.doc)).toEqual([[2.125, 2.125, 0, 14.875, 2.5, 0.375], [2.125, 21.5, 0, 14.875, 21.875, 0.375], [2.125, 2.5, 0, 2.5, 21.5, 0.375], [14.5, 2.5, 0, 14.875, 21.5, 0.375]]);
      expect(stopsOf(p.doc).every((b) => b.angleCuts.length === 0)).toBe(true);
    });
    it('none, and none in grooves whatever is asked', () => {
      const p = framed(door(), DOOR, { stops: 'none' });
      expect([p.stops, stopsOf(p.doc).length, worldParts(p.doc).length]).toEqual([0, 0, 5]);
      const g = made(door(), DOOR, { stops: 'mitered' });
      expect([g.stops, stopsOf(g.doc).length]).toEqual([0, 0]);
    });
    it('from the other face, and four to every opening between muntins', () => {
      expect(spans(framed(door(), DOOR, { other: true }).doc).every((x) => x[2] === 0.375 && x[5] === 0.75)).toBe(true);
      const p = framed(four(), FOUR);
      expect([p.stops, stopsOf(p.doc).length]).toEqual([20, 20]);
      expect(spans(p.doc).slice(4, 8).map((x) => [x[0], x[1], x[3], x[4]])).toEqual([[5.625, 2.125, 9.375, 2.5], [5.625, 10, 9.375, 10.375], [5.625, 2.125, 6, 10.375], [9, 2.125, 9.375, 10.375]]);
    });
    it('flush with the thinnest part round its own opening, not the frame\'s', () => {
      const leg = { width: 1.5, thickness: 1.5 };
      const legs = docOf(stile('l', 0, leg), stile('r', 13.5, leg), rail('t', 21.5, { position: [1.5, 21.5, 0.375] }), rail('b', 5, { position: [1.5, 5, 0.375] }));
      expect(spans(framed(legs, DOOR).doc).every((x) => x[2] === 0.375 && x[5] === 0.75)).toBe(true);
      expect(spans(framed(legs, DOOR, { other: true }).doc).every((x) => x[2] === 0.75 && x[5] === 1.125)).toBe(true);
      // The muntin between the lower two openings set in 1/16" from the back: the upper opening's stops still fill to it.
      const p = framed(docOf(...door().boards as Board[], rail('m', 10, { width: 3 }), up('d', 7.5, 2.5, 7.5, { thickness: 0.6875, position: [7.5, 2.5, 0.0625] })), [...DOOR, 'm', 'd']);
      expect(spans(p.doc).map((x) => x[2])).toEqual([...Array(8).fill(0.0625), ...Array(4).fill(0)]);
    });
    it('too little behind the pane refuses and names the thinnest part; no stops still frames it', () => {
      expect(framed(door(), DOOR, { lip: 0.5 }).stops).toBe(4);
      expect(refused(door(), DOOR, { lip: 0.5625 })).toBe('Stile l leaves less than 1/8" behind the panel for its stops — try a thinner lip or panel, or no stops.');
      expect(framed(door(), DOOR, { lip: 0.5625, stops: 'none' }).stops).toBe(0);
      const d = docOf(stile('l', 0), stile('r', 14.5), rail('t', 21.5, { thickness: 0.5, position: [2.5, 21.5, 0.25] }), rail('b', 0));
      expect(refused(d, DOOR, { lip: 0.3125 })).toMatch(/^Rail t leaves less than/);
    });
    it('joinery finds nothing to join at a mitered stop', () => {
      const p = framed(door(), DOOR);
      const flat = flatDocument(p.doc).boards;
      expect(findSites(flatDocument(p.doc)).filter((s) => [s.enter, s.receive].some((i) => /^Stop/.test(flat[i]!.name)))).toEqual([]);
    });
    it('in an assembly turned a quarter: the miters come round with it', () => {
      const d: SloydDocument = { ...createDocument('d'), definitions: [{ id: 'D', boards: door().boards, instances: [], hardware: [] }],
        instances: [{ id: 'i', name: 'Door', definition: 'D', position: [30, 0, 0], rotation: 90 }] as SloydDocument['instances'] };
      const p = rab(d, DOOR.map((id) => `i/${id}`)) as Plan;
      expect(findings(p.doc)).toEqual(findings(d));
      expect(stopsOf(p.doc)).toHaveLength(4);
      for (const b of stopsOf(p.doc)) expect(b.angleCuts.map((c) => miterFields(c, b)!.ratio)).toEqual([1, 1]);
    });
  });
});

describe('stub tenons (fu 1226 (b); docs/superpowers/specs/2026-12-22-sloyd-stub-frames-design.md)', () => {
  const linked = (d: SloydDocument, ...groups: string[][]) => linkByRole(d, new Map(groups.flatMap((g, i) => g.map((id) => [id, `role${i}`] as [string, string]))));
  const stub = (d: SloydDocument, ids: string[], o: Partial<PanelFrameFields> = {}) => run(d, ids, { joints: 'stub', ...o });
  /** Framed, every tongue fault-free and held by its groove, no mortise, and nothing found that the plain parts did not have. */
  const framed = (d: SloydDocument, ids: string[], o: Partial<PanelFrameFields> = {}): Plan => {
    const p = stub(d, ids, o);
    if (p === null || typeof p === 'string') throw new Error(`refused: ${p}`);
    const parts = worldParts(p.doc);
    expect(parts.flatMap((b) => mortisesOf(b))).toEqual([]);
    expect(parts.flatMap((b) => rectTenonsOf(b).flatMap((t) => rectTenonFaults(b, t)))).toEqual([]);
    expect(stubTenonsOf(parts)).toHaveLength(parts.flatMap((b) => rectTenonsOf(b)).length);
    expect(findings(p.doc).filter((v) => !findings(d).some((x) => x.kind === v.kind))).toEqual([]);
    // What is made opens again as it was.
    expect(worldParts(migrateDocument(JSON.parse(JSON.stringify(p.doc))))).toEqual(parts);
    return p;
  };
  const up = (id: string, x: number, y: number, length: number) => createBoard({ id, name: `Muntin ${id}`, width: 2, thickness: 0.75, length, posture: 'upright', position: [x, y, 0] });
  const runs = (d: SloydDocument, id: string) => by(d, id).cuts.map((c) => [c.stopMin, c.stopMax]);

  it('a door: grooves right along, a tongue the rail\'s full height bar its own groove, the panel as before', () => {
    const p = framed(door(), DOOR);
    expect([p.panels, p.tenons, p.length, p.muntins, p.stops]).toEqual([1, 4, 0.375, null, 0]);
    expect(DOOR.map((id) => runs(p.doc, id))).toEqual(Array(4).fill([[0, 0]]));
    for (const id of ['t', 'b']) {
      expect(by(p.doc, id).length).toBe(12.75);
      expect(rectTenonsOf(by(p.doc, id)).map((t) => [t.length, t.width, t.widthInset, t.thickness, t.haunchFrom])).toEqual(Array(2).fill([0.375, 2.125, 0, 0.25, undefined]));
    }
    expect(box(p.doc, 'Panel')).toEqual(box(made(door(), DOOR).doc, 'Panel'));
  });
  it('muntins on both sides of a middle rail: stubs in its two grooves, however near each other', () => {
    const p = framed(docOf(...door().boards as Board[], rail('m', 10, { width: 1.5 }), up('d', 7.5, 2.5, 7.5), up('u', 7.75, 11.5, 10)), [...DOOR, 'm', 'd', 'u']);
    expect([p.panels, p.tenons, p.length, p.muntins]).toEqual([4, 6, 0.375, { tenons: 4, length: 0.375 }]);
    expect(rectTenonsOf(by(p.doc, 'm')).map((t) => [t.width, t.widthInset])).toEqual([[0.75, 0.375], [0.75, 0.375]]);
  });
  it('a horn, and legs running past: the groove stops where the tongue does', () => {
    const horn = framed(docOf(stile('l', 0, { length: 25 }), stile('r', 14.5), rail('t', 21.5), rail('b', 0)), DOOR);
    expect(runs(horn.doc, 'l')[0]!.map((v) => v + 0).sort()).toEqual([0, 1]);
    expect(runs(horn.doc, 'r')).toEqual([[0, 0]]);
    const leg = { width: 1.5, thickness: 1.5 };
    const legs = framed(docOf(stile('l', 0, leg), stile('r', 13.5, leg), rail('t', 21.5, { position: [1.5, 21.5, 0.375] }), rail('b', 5, { position: [1.5, 5, 0.375] })), DOOR);
    expect(runs(legs.doc, 'l')[0]!.map((v) => v + 0).sort()).toEqual([0, 5]);
  });
  it('lying flat, and in metric', () => {
    const flat = (id: string, o: Partial<Board>) => createBoard({ id, name: id, ...S, posture: 'flat', ...o });
    framed(docOf(flat('l', { length: 24, position: [0, 0, 0] }), flat('r', { length: 24, position: [0, 0, 14.5] }), flat('t', { length: 12, rotation: 90, position: [0, 0, 2.5] }), flat('b', { length: 12, rotation: 90, position: [21.5, 0, 2.5] })), DOOR);
    const mm = (v: number) => v / 25.4;
    const s = { width: mm(63), thickness: mm(19) };
    const p = framed({ ...docOf(stile('l', 0, { ...s, length: mm(600) }), stile('r', mm(363), { ...s, length: mm(600) }), rail('t', 0, { ...s, length: mm(300), position: [mm(63), mm(537), 0] }),
      rail('b', 0, { ...s, length: mm(300), position: [mm(63), 0, 0] })), units: { display: 'metric-mm', precision: 1 } as unknown as SloydDocument['units'] }, DOOR);
    expect(rectTenonsOf(by(p.doc, 'b')).map((t) => [t.length, t.width, t.thickness].map((v) => Math.round(v * 25.4 * 1e6) / 1e6))).toEqual([[10, 53, 6], [10, 53, 6]]);
  });
  it('two frames on one leg: grooves in two faces, both held', () => {
    const leg = (id: string, x: number, z: number) => stile(id, 0, { width: 1.5, thickness: 1.5, position: [x, 0, z] });
    const d = docOf(leg('l', 0, 0), leg('r', 13.5, 0), leg('f', 0, 13.5), rail('t', 0, { position: [1.5, 21.5, 0] }), rail('b', 0, { position: [1.5, 3, 0] }),
      rail('u', 0, { rotation: 90, position: [0, 21.5, 1.5] }), rail('v', 0, { rotation: 90, position: [0, 3, 1.5] }));
    const one = framed(d, DOOR);
    expect(framed(one.doc, ['l', 'f', 'u', 'v']).panels).toBe(1);
  });
  it('linked stiles: a mirrored pair and one turned half round are made; the same way round refuses', () => {
    const d = linked(door(), ['l', 'r']);
    expect(framed({ ...d, boards: d.boards.map((b) => (b.id === 'r' ? { ...b, mirrored: true } : b)) } as SloydDocument, DOOR).doc.shapes).toHaveLength(1);
    framed(linked(docOf(stile('l', 0), stile('r', 14.5, { rotation: 180 }), rail('t', 21.5), rail('b', 0)), ['l', 'r']), DOOR);
    expect(stub(d, DOOR)).toBe('Stile l and Stile r are linked, but the frame cuts them differently — unlink them first.');
  });
  it('in an assembly placed twice', () => {
    const d: SloydDocument = { ...createDocument('d'), definitions: [{ id: 'D', boards: door().boards, instances: [], hardware: [] }],
      instances: [0, 1].map((k) => ({ id: `i${k}`, name: `Door ${k}`, definition: 'D', position: [30 * k, 0, 0], rotation: 90 * k })) as SloydDocument['instances'] };
    expect(stubTenonsOf(worldParts(framed(d, DOOR.map((id) => `i0/${id}`)).doc))).toHaveLength(8);
  });
  it('refuses a stile with too little behind its groove; a typed tenon length means nothing to it', () => {
    const thin = (width: number) => docOf(stile('l', 2.5 - width, { width }), stile('r', 14.5), rail('t', 21.5), rail('b', 0));
    expect(framed(thin(0.625), DOOR).panels).toBe(1);
    expect(stub(thin(0.5625), DOOR)).toBe('Stile l is too narrow: its groove would leave less than 1/4" of wood behind it.');
    expect(framed(door(), DOOR, { tenon: 0.25 }).length).toBe(0.375);
    expect(framed(door(), DOOR, { tenon: 3 }).length).toBe(0.375);
  });
  it('every part it makes in metric is watertight, with no sliver, whichever edge a tongue is placed from', () => {
    const mm = (v: number) => v / 25.4;
    const units = { display: 'metric-mm', precision: 1 } as unknown as SloydDocument['units'];
    const metric = (w: number, o: Partial<Board> = {}): SloydDocument => {
      const s = { width: mm(w), thickness: mm(19), ...o };
      const at = (x: number, len: number, y: number): [number, number, number] => (o.rotation === 180 ? [mm(400 - x - len), mm(y), 0] : [mm(x), mm(y), 0]);
      return { ...docOf(stile('l', 0, { ...s, length: mm(600), position: at(0, w, 0) }), stile('r', 0, { ...s, length: mm(600), position: at(400 - w, w, 0) }),
        rail('t', 0, { ...s, length: mm(400 - 2 * w), position: at(w, 400 - 2 * w, 600 - w) }), rail('b', 0, { ...s, length: mm(400 - 2 * w), position: at(w, 400 - 2 * w, 0) })), units };
    };
    const pair = linked(metric(63), ['l', 'r']);
    const docs = [...Array.from({ length: 61 }, (_, k) => metric(40 + k)), ...[41, 63, 70, 89].map((w) => metric(w, { rotation: 180 })),
      { ...pair, boards: pair.boards.map((b) => (b.id === 'r' ? { ...b, mirrored: true } : b)) } as SloydDocument];
    for (const d of docs) for (const b of worldParts(framed(d, DOOR).doc)) {
      const g = partGeometry(b);
      const count = new Map<string, number>();
      let flat = 0;
      for (const p of g.bodies.map((x) => bodyMesh(b, x, g.holes, g.bodies).positions)) {
        const key = (i: number) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`;
        for (let t = 0; t < p.length / 9; t += 1) {
          const k = [key(3 * t), key(3 * t + 1), key(3 * t + 2)];
          if (new Set(k).size < 3) flat += 1;
          for (let e = 0; e < 3; e += 1) count.set(`${k[e]}|${k[(e + 1) % 3]}`, (count.get(`${k[e]}|${k[(e + 1) % 3]}`) ?? 0) + 1);
        }
      }
      const open = [...count].filter(([edge, n]) => { const [a, c] = edge.split('|'); return (count.get(`${c}|${a}`) ?? 0) !== n; }).length;
      const short = g.edges.filter(([p, q]) => Math.hypot(p.length - q.length, p.width - q.width, p.thickness - q.thickness) < 1e-6).length;
      const thin = worldSolids(b).filter((s) => [0, 1, 2].some((i) => s.max[i]! - s.min[i]! < 1e-6)).length;
      expect([b.name, Math.round(b.width * 25.4), open, flat, short, thin]).toEqual([b.name, Math.round(b.width * 25.4), 0, 0, 0, 0]);
    }
  });
  it('is found fault with no more than the same frame mortised', () => {
    const leg = { width: 1.5, thickness: 1.5 };
    const c = (id: string, x: number, z: number) => stile(id, 0, { ...leg, position: [x, 0, z] });
    const frames: [SloydDocument, string[]][] = [[door(), DOOR], [docOf(stile('l', 0, { length: 25 }), stile('r', 14.5), rail('t', 21.5), rail('b', 0)), DOOR],
      [docOf(c('l', 0, 0), c('r', 13.5, 0), rail('t', 21.5, { position: [1.5, 21.5, 0.375] }), rail('b', 5, { position: [1.5, 5, 0.375] })), DOOR],
      [docOf(...door().boards as Board[], rail('m', 10, { width: 3 }), up('d', 7.5, 2.5, 7.5), up('u', 7.75, 13, 8.5)), [...DOOR, 'm', 'd', 'u']]];
    for (const [d, ids] of frames) expect(findings(framed(d, ids).doc)).toEqual(findings(made(d, ids).doc));
  });
  it('with rabbets it means nothing', () => {
    const f = { ...panelFrameDefaults(door().units, 'rabbets') };
    let k = 0;
    const plan = (joints: 'mortise' | 'stub') => { k = 0; return panelFramePlan(door(), DOOR, { ...f, joints }, () => `n${k += 1}`); };
    expect(plan('stub')).toEqual(plan('mortise'));
  });
  it('Mortise to fit on a finished stub says the tenon is too short', () => {
    const p = framed(door(), DOOR);
    expect(mortiseToFitPlan(p.doc, 'b', rectTenonsOf(by(p.doc, 'b'))[0]!.id)).toMatch(/no longer than Stile [lr]'s groove is deep/);
  });
});

describe('raised panels (fu 1240; docs/superpowers/specs/2026-12-22-sloyd-raised-panels-design.md)', () => {
  const RAISED = { shape: 'raised' as const };
  const mm = (v: number) => v / 25.4;
  const metricUnits = { display: 'metric-mm', precision: 1 } as unknown as SloydDocument['units'];
  const up = (id: string, x: number, y: number, length: number, width = 2) => createBoard({ id, name: `Muntin ${id}`, width, thickness: 0.75, length, posture: 'upright', position: [x, y, 0] });
  const panelsOf = (d: SloydDocument) => worldParts(d).filter((b) => /^Panel/.test(b.name));
  const offsets = (d: SloydDocument) => [...explodeOffsets(d, 1, 'joints').values()].map((v) => v.map((x) => Math.round(x * 1e6) / 1e6 + 0));
  /** How thick panel `b` is, read from its drawn body, `s` in from each of its four edges halfway along it; and its raised thickness face. */
  const thickAt = (b: Board, s: number) => {
    const bodies = partGeometry(b).bodies;
    expect(bodies).toHaveLength(1);
    const tris = bodyMesh(b, bodies[0]!, [], bodies).positions;
    const pts = Array.from({ length: tris.length / 3 }, (_, i) => [tris[3 * i]!, tris[3 * i + 1]!, tris[3 * i + 2]!]);
    // The mesh is about the part's middle, length, thickness and width along its own axes: found by size, so no turn is assumed.
    const size = [0, 1, 2].map((k) => [Math.min(...pts.map((p) => p[k]!)), Math.max(...pts.map((p) => p[k]!))] as const);
    const t = [0, 1, 2].find((k) => Math.abs(size[k]![1] - size[k]![0] - b.thickness) < 1e-5)!;
    const others = [0, 1, 2].filter((k) => k !== t);
    const hits = (at: number[]) => {
      const zs: number[] = [];
      for (let i = 0; i < pts.length; i += 3) {
        const [p, q, r] = [pts[i]!, pts[i + 1]!, pts[i + 2]!];
        const [u, v] = others as [number, number];
        const den = (q[v]! - r[v]!) * (p[u]! - r[u]!) + (r[u]! - q[u]!) * (p[v]! - r[v]!);
        if (Math.abs(den) < 1e-12) continue;
        const l0 = ((q[v]! - r[v]!) * (at[u]! - r[u]!) + (r[u]! - q[u]!) * (at[v]! - r[v]!)) / den;
        const l1 = ((r[v]! - p[v]!) * (at[u]! - r[u]!) + (p[u]! - r[u]!) * (at[v]! - r[v]!)) / den;
        if (l0 < -1e-9 || l1 < -1e-9 || l0 + l1 > 1 + 1e-9) continue;
        zs.push(l0 * p[t]! + l1 * q[t]! + (1 - l0 - l1) * r[t]!);
      }
      return Math.max(...zs) - Math.min(...zs);
    };
    return others.flatMap((k) => ([0, 1] as const).map((end) => {
      const at = [0, 1, 2].map((j) => (size[j]![0] + size[j]![1]) / 2 + (j === k ? 0 : 0.0123));
      at[k] = end === 0 ? size[k]![0] + s : size[k]![1] - s;
      return hits(at);
    }));
  };
  /** Framed raised: fits at the mouth, finds and comes apart as the flat-paneled frame does, everything but the panels the same. */
  const fits = (d: SloydDocument, ids: string[], o: Partial<PanelFrameFields> = {}): Plan => {
    const f = fields(d, o);
    const flat = made(d, ids, o);
    const p = made(d, ids, { ...o, ...RAISED });
    const reach = f.groove - f.room;
    expect(panelsOf(p.doc)).toHaveLength(panelsOf(flat.doc).length);
    for (const b of panelsOf(p.doc)) {
      for (const t of thickAt(b, reach)) expect(t).toBeCloseTo(f.panel, 5);
      for (const t of thickAt(b, 1e-6)) expect(t).toBeCloseTo(p.raised!.edge, 5);
      for (const t of thickAt(b, p.raised!.bevel + 0.01)) expect(t).toBeCloseTo(b.thickness, 5);
      expect(b.angleCuts.map((c) => chamferFields(c, b)!.legFace)).toEqual(Array(4).fill(p.raised!.bevel));
      expect(new Set(b.angleCuts.map((c) => c.id)).size).toBe(4);
    }
    expect(findings(p.doc)).toEqual(findings(flat.doc));
    const rest = (x: SloydDocument) => JSON.stringify(worldParts(x).filter((b) => !/^Panel/.test(b.name))).replace(/new-\d+/g, '#');
    expect(rest(p.doc)).toBe(rest(flat.doc));
    return p;
  };
  const apart = (d: SloydDocument, ids: string[], o: Partial<PanelFrameFields> = {}) => expect(offsets(made(d, ids, { ...o, ...RAISED }).doc)).toEqual(offsets(made(d, ids, o).doc));
  const lying = () => docOf(stile('l', 0, { posture: 'flat', rotation: 90 }), stile('r', 14.5, { posture: 'flat', rotation: 90 }),
    rail('t', 0, { posture: 'flat', position: [2.5, 0, 21.5] }), rail('b', 0, { posture: 'flat', position: [2.5, 0, 0] }));

  it('a door: the panel flush with the front, 1/2" thick, its bevels 1-1/2" wide, as thick as the groove where it comes out of it', () => {
    const p = fits(door(), DOOR);
    expect(p.raised!.bevel).toBe(1.5);
    expect(p.raised!.edge).toBeCloseTo(0.5 - (0.25 / 1.1875) * 1.5, 12);
    expect(box(p.doc, 'Panel').filter((_, i) => i % 3 === 2)).toEqual([0.25, 0.75]);
    apart(door(), DOOR);
    expect(made(door(), DOOR).raised).toBeNull();
  });
  it('the other face: flush with the back', () => {
    const p = fits(door(), DOOR, { other: true });
    expect(box(p.doc, 'Panel').filter((_, i) => i % 3 === 2)).toEqual([0, 0.5]);
    const front = (q: Plan) => { const b = panelsOf(q.doc)[0]!; return b.angleCuts.map((c) => chamferFields(c, b)!.alongFrom === endFacing(b, 2, 1)); };
    expect([front(p), front(fits(door(), DOOR))]).toEqual([Array(4).fill(false), Array(4).fill(true)]);
    apart(door(), DOOR, { other: true });
  });
  it('two equal panels are one row of the cut list, inches and millimetres', () => {
    for (const u of [undefined, metricUnits]) {
      const k = u ? 1 / 1.016 : 1; // 2-1/2" to 62.5 mm, and so on: nothing on the grid
      const s = { width: 2.5 * k, thickness: 0.75 * k };
      const d0 = docOf(stile('l', 0, { ...s, length: 24 * k }), stile('r', 20 * k, { ...s, length: 24 * k }), rail('t', 21.5 * k, { ...s, length: 17.5 * k, position: [2.5 * k, 21.5 * k, 0] }),
        rail('b', 0, { ...s, length: 17.5 * k, position: [2.5 * k, 0, 0] }), createBoard({ id: 'd', name: 'Muntin d', width: 2.5 * k, thickness: 0.75 * k, length: 19 * k, posture: 'upright', position: [10 * k, 2.5 * k, 0] }));
      const p = fits(u ? { ...d0, units: u } : d0, [...DOOR, 'd']);
      const rows = buildCutList(flatDocument(p.doc)).groups.flatMap((g) => g.rows).filter((r) => /^Panel/.test(r.names[0]!));
      expect(rows.map((r) => r.qty)).toEqual([2]);
    }
  });
  it('panels of different widths take one bevel, the narrowest one\'s quarter', () => {
    const d = docOf(...door().boards as Board[], rail('m', 10, { width: 3 }), up('d', 6.5, 2.5, 7.5), up('u', 7.5, 13, 8.5));
    const ids = [...DOOR, 'm', 'd', 'u'];
    const p = fits(d, ids);
    expect(p.panels).toBe(4);
    expect(p.raised!.bevel).toBe(1.125); // the 4" opening and its reach, 4-5/8", over four, down to the grid
    apart(d, ids);
  });
  it('a narrow opening: Auto is the least bevel that leaves the edge 1/8"; a hair narrower refuses', () => {
    const d = docOf(stile('l', 0), stile('r', 5.5), rail('t', 21.5, { length: 3 }), rail('b', 0, { length: 3 }));
    const p = fits(d, DOOR);
    expect(p.raised!.bevel).toBe(0.9375);
    expect(p.raised!.edge).toBeCloseTo(0.125, 12);
    expect(run(d, DOOR, { ...RAISED, bevel: 0.875 })).toBe('The bevels must be at least 15/16" wide, or the panel\'s edge would be under 1/8" thick.');
    expect(run(docOf(stile('l', 0), stile('r', 4), rail('t', 21.5, { length: 1.5 }), rail('b', 0, { length: 1.5 })), DOOR, RAISED))
      .toBe('The bevels would leave less than 1/2" of flat panel between them — try a narrower bevel, a thinner panel or shallower grooves.');
  });
  it('a thicker panel stands proud, and Auto widens the bevel for it; as thin as the groove, or glass, refuses', () => {
    const p = fits(door(), DOOR, { stock: 0.75 });
    expect(box(p.doc, 'Panel').filter((_, i) => i % 3 === 2)).toEqual([0.25, 1]);
    expect(p.raised!.bevel).toBe(1.5625);
    expect(run(door(), DOOR, { ...RAISED, stock: 0.25 })).toBe(PF_RAISED_THIN);
    expect(run(door(), DOOR, { ...RAISED, material: 'glass' })).toBe(PF_RAISED_GLASS);
    expect(run(door(), DOOR, { ...RAISED, stock: 0 })).toBe('Panel thickness, groove depth and tenon length must be more than zero.');
  });
  it('no room left in the groove, stubs, thick legs, lying flat both ways up, turned half round, metric', () => {
    fits(door(), DOOR, { room: 0 });
    fits(door(), DOOR, { joints: 'stub' });
    apart(door(), DOOR, { joints: 'stub' });
    const leg = { width: 1.5, thickness: 1.5 };
    const c = (id: string, x: number) => stile(id, 0, { ...leg, position: [x, 0, 0] });
    const legs = docOf(c('l', 0), c('r', 13.5), rail('t', 21.5, { position: [1.5, 21.5, 0.375] }), rail('b', 5, { position: [1.5, 5, 0.375] }));
    expect(box(fits(legs, DOOR).doc, 'Panel').filter((_, i) => i % 3 === 2)).toEqual([0.625, 1.125]);
    apart(legs, DOOR);
    for (const other of [false, true]) { fits(lying(), DOOR, { other }); apart(lying(), DOOR, { other }); }
    expect(box(fits(lying(), DOOR).doc, 'Panel').filter((_, i) => i % 3 === 1)).toEqual([0.25, 0.75]);
    fits(door({ rotation: 180 }), DOOR);
    const s = { width: mm(63), thickness: mm(19) };
    const metric = { ...docOf(stile('l', 0, { ...s, length: mm(600) }), stile('r', mm(337), { ...s, length: mm(600) }), rail('t', mm(537), { ...s, length: mm(274), position: [mm(63), mm(537), 0] }),
      rail('b', 0, { ...s, length: mm(274), position: [mm(63), 0, 0] })), units: metricUnits };
    const p = fits(metric, DOOR);
    expect(p.raised!.bevel * 25.4).toBeCloseTo(38, 9);
    expect(panelsOf(p.doc)[0]!.thickness * 25.4).toBeCloseTo(12, 9);
  });
  it('a frame facing sideways, turned each way: raised toward the right, or toward the left', () => {
    for (const rotation of [90, 270] as const) for (const other of [false, true]) {
      const side = docOf(stile('l', 0, { rotation, position: [0, 0, 0] }), stile('r', 0, { rotation, position: [0, 0, 14.5] }),
        rail('t', 0, { rotation, position: [0, 21.5, 2.5] }), rail('b', 0, { rotation, position: [0, 0, 2.5] }));
      const p = fits(side, DOOR, { other });
      expect(box(p.doc, 'Panel').filter((_, i) => i % 3 === 0)).toEqual(other ? [0, 0.5] : [0.25, 0.75]);
      const b = panelsOf(p.doc)[0]!;
      expect(b.angleCuts.map((c) => chamferFields(c, b)!.alongFrom)).toEqual(Array(4).fill(endFacing(b, 0, other ? -1 : 1)));
      apart(side, DOOR, { other });
    }
  });
  it('in an assembly placed twice, the second turned: stored once, fitting in both', () => {
    const d: SloydDocument = { ...createDocument('d'), definitions: [{ id: 'D', boards: door().boards, instances: [], hardware: [] }],
      instances: [0, 1].map((k) => ({ id: `i${k}`, name: `Door ${k}`, definition: 'D', position: [30 * k, 2, 0], rotation: k * 90 })) as SloydDocument['instances'] };
    const p = fits(d, DOOR.map((id) => `i0/${id}`));
    expect(panelsOf(p.doc)).toHaveLength(2);
    expect(p.doc.definitions[0]!.boards).toHaveLength(5);
  });
  it('saved and opened again: the same panels, still fitting', () => {
    const p = made(door(), DOOR, RAISED);
    const again = migrateDocument(JSON.parse(JSON.stringify(p.doc)));
    expect(worldParts(again)).toEqual(worldParts(p.doc));
  });
});

describe('mitered frames (fu 1226 (d); docs/superpowers/specs/2026-12-22-sloyd-mitered-frames-design.md)', () => {
  const mitered = (o: Parameters<typeof frameParts>[0] = {}) => docOf(...frameParts(o));
  const SPLINE = { count: 1, kerf: null, depth: null, stops: [null, null] as [null, null], through: false, material: null };
  const ok = <T,>(p: T | string): T => { if (typeof p === 'string') throw new Error(p); return p; };
  const splined = (d: SloydDocument, through: boolean) => applySplines(d, ok(splinePlan(d, FRAME, { ...SPLINE, through })));
  const keyed = (d: SloydDocument) => applyKeys(d, ok(keyPlan(d, FRAME, { count: null, kerf: null, depth: null, material: null } as never)));
  /** Watertight, with no flat triangle and no stray short line. */
  const clean = (d: SloydDocument) => {
    for (const b of worldParts(d)) {
      const g = partGeometry(b);
      const count = new Map<string, number>();
      let flat = 0;
      for (const p of g.bodies.map((x) => bodyMesh(b, x, g.holes, g.bodies).positions)) {
        const key = (i: number) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`;
        for (let t = 0; t < p.length / 9; t += 1) {
          const k = [key(3 * t), key(3 * t + 1), key(3 * t + 2)];
          if (new Set(k).size < 3) flat += 1;
          for (let e = 0; e < 3; e += 1) count.set(`${k[e]}|${k[(e + 1) % 3]}`, (count.get(`${k[e]}|${k[(e + 1) % 3]}`) ?? 0) + 1);
        }
      }
      const open = [...count].filter(([edge, n]) => { const [a, c] = edge.split('|'); return (count.get(`${c}|${a}`) ?? 0) !== n; }).length;
      const short = g.edges.filter(([p, q]) => Math.hypot(p.length - q.length, p.width - q.width, p.thickness - q.thickness) < 1e-6).length;
      expect([b.name, open, flat, short]).toEqual([b.name, 0, 0, 0]);
    }
  };
  const RABBETS = panelFrameDefaults(createDocument('d').units, 'rabbets');
  const KINDS: [string, Partial<PanelFrameFields>][] = [['grooves', {}], ['a raised panel', { shape: 'raised' }], ['glass and mitered stops', RABBETS], ['glass and square stops', { ...RABBETS, stops: 'square' }]];

  /** A cabinet's case: top and bottom flat, taller sides upright, mitered through their thickness. */
  const carcass = () => {
    const part = (id: string, axis: 0 | 1, far: boolean) => {
      const b = createBoard({ id, name: id, width: 10, thickness: 0.75, length: axis === 0 ? 20 : 30, posture: axis === 0 ? 'flat' : 'upright', rotation: axis === 0 ? 0 : 90,
        position: axis === 0 ? [0, far ? 29.25 : 0, 0] : [far ? 19.25 : 0, 0, 0] });
      return { ...b, angleCuts: ([-1, 1] as const).map((e, i) => ({ id: `m${i}`, ...miterCut({ end: endFacing(b, axis, e), across: 'thickness', longSide: endFacing(b, axis === 0 ? 1 : 0, far ? 1 : -1), ratio: 1 }, b) })) };
    };
    return docOf(part('T', 0, true), part('B', 0, false), part('L', 1, false), part('R', 1, true));
  };
  /** An upright 18 x 24 frame of parts `w` wide. */
  const sized = (w: number) => {
    const part = (id: string, axis: 0 | 1, far: boolean) => {
      const b = createBoard({ id, name: id, width: w, thickness: 0.75, length: axis === 1 ? 24 : 18, posture: axis === 1 ? 'upright' : 'on-edge', position: axis === 1 ? [far ? 18 - w : 0, 0, 0] : [0, far ? 24 - w : 0, 0] });
      return { ...b, angleCuts: ([-1, 1] as const).map((e, i) => ({ id: `m${i}`, ...miterCut({ end: endFacing(b, axis, e), across: 'width', longSide: endFacing(b, axis === 1 ? 0 : 1, far ? 1 : -1), ratio: 1 }, b) })) };
    };
    return docOf(part('L', 1, false), part('R', 1, true), part('T', 0, true), part('B', 0, false));
  };
  it('the carcass is mitered at all four corners', () => {
    const c = findCorners(flatDocument(carcass()), FRAME);
    expect(typeof c === 'string' ? c : c.length).toBe(4);
  });
  it.each(KINDS)('%s in wide parts, then biscuits or dowels; biscuits first where they are clear', (_n, o) => {
    const biscuits = (d: SloydDocument) => applyBiscuits(d, ok(biscuitPlan(d, FRAME, { size: null, count: null })));
    const dowels = (d: SloydDocument) => applyDowels(d, ok(dowelPlan(d, FRAME, { count: null, diameter: null, depth: null })));
    const p = made(sized(3), FRAME, o).doc;
    // A bore's wall is a mesh of its own, so a dowelled part's bodies are open at the mouth, framed or not: findings only.
    expect(findings(dowels(p))).toEqual([]);
    for (const d of [biscuits(p), made(biscuits(sized(3)), FRAME, o).doc]) { expect(findings(d)).toEqual([]); clean(d); }
    expect(run(dowels(sized(3)), FRAME, o)).toMatch(/^The (groove|rabbet) would run into another feature on L — move or remove that feature first\.$/);
  });
  it('a narrow frame has no room for dowels beside its groove: they refuse, in their own words', () => {
    expect(dowelPlan(made(sized(1.5), FRAME).doc, FRAME, { count: null, diameter: null, depth: null })).toMatch(/would run into another cut on the part/);
  });
  it('a square frame lying flat: the same stiles whatever was picked first', () => {
    const flat = docOf(...(['L', 'R', 'T', 'B'] as const).map((id) => {
      const axis = id === 'L' || id === 'R' ? 0 : 2; const far = id === 'R' || id === 'B';
      const b = createBoard({ id, name: id, posture: 'flat', rotation: axis === 0 ? 0 : 90, length: 12, width: 1.5, thickness: 0.75, position: axis === 0 ? [0, 0, far ? 10.5 : 0] : [far ? 10.5 : 0, 0, 0] });
      return { ...b, angleCuts: ([-1, 1] as const).map((e, i) => ({ id: `m${i}`, ...miterCut({ end: endFacing(b, axis, e), across: 'width', longSide: endFacing(b, axis === 0 ? 2 : 0, far ? 1 : -1), ratio: 1 }, b) })) };
    }));
    for (const ids of [FRAME, ['T', 'B', 'L', 'R'], ['B', 'R', 'T', 'L']]) expect(panelFrameOf(flat, ids)).toMatchObject({ stiles: ['T', 'B'], up: 2 });
  });
  it('found standing, keyed or splined or not; the stiles the upright pair', () => {
    const want = { stiles: ['L', 'R'], rails: ['B', 'T'], bars: [], openings: [{ left: 'L', right: 'R', lower: 'B', upper: 'T' }], up: 1, run: 0, through: 2, mitered: true };
    for (const d of [mitered(), splined(mitered(), false), keyed(mitered())]) expect(panelFrameOf(d, ['T', 'R', 'B', 'L'])).toEqual(want);
  });
  it.each<[string, () => SloydDocument, string[]]>([
    ['three of the four', mitered, FRAME.slice(1)],
    ['a fifth part', () => docOf(...frameParts(), createBoard({ id: 'x', position: [40, 0, 0] })), [...FRAME, 'x']],
    ['a fifth part in the frame\'s own plane', () => docOf(...frameParts(), createBoard({ id: 'x', posture: 'upright', position: [40, 0, 0] })), [...FRAME, 'x']],
    ['a fifth part standing across', () => docOf(...frameParts(), createBoard({ id: 'x', posture: 'flat', rotation: 90, position: [40, 0, 0] })), [...FRAME, 'x']],
    ['a narrower rail', () => mitered({ railWidth: 1 }), FRAME],
    ['a box\'s miters', () => docOf(...boxParts(0.75)), BOX],
    ['a carcass, its top picked first', carcass, ['T', 'B', 'L', 'R']],
    ['a carcass, a side picked first', carcass, ['L', 'R', 'T', 'B']],
    ['a part standing off', () => docOf(mStile('L', 'Left', 0, -1), mStile('R', 'Right', 10.75, 1), mRail('T', 'Top', true), mRail('B', 'Bottom', false)), FRAME],
  ])('not %s', (_n, d, ids) => { expect(panelFrameOf(d(), ids)).toBeNull(); expect(run(d(), ids)).toBeNull(); });

  it.each(KINDS)('%s: cut the parts\' whole length, watertight, nothing found; then splined, through splined or keyed; keys or a through spline first alike', (_n, o) => {
    const p = made(mitered(), FRAME, o);
    expect([p.panels, p.tenons, p.length === 0 || p.tenons === 0]).toEqual([1, 0, true]);
    for (const id of FRAME) {
      const b = by(p.doc, id);
      expect(b.cuts.map((c) => [c.across, c.stopMin, c.stopMax, c.depth])).toEqual([['length', 0, 0, 0.375]]);
      expect([rectTenonsOf(b).length, mortisesOf(b).length, b.length]).toEqual([0, 0, 12]);
    }
    clean(p.doc);
    expect(findings(p.doc)).toEqual([]);
    for (const d of [splined(p.doc, false), splined(p.doc, true), keyed(p.doc)]) { expect(findings(d)).toEqual([]); clean(d); }
    for (const d of [splined(mitered(), true), keyed(mitered())]) { const q = made(d, FRAME, o).doc; expect(findings(q)).toEqual([]); clean(q); }
  });
  it('the panel, its bevels and its stops are where a butted frame has them', () => {
    expect(box(made(mitered(), FRAME).doc, 'Panel')).toEqual([1.1875, 1.1875, 0.25, 10.8125, 10.8125, 0.5]);
    const raised = made(mitered(), FRAME, { shape: 'raised' });
    expect(box(raised.doc, 'Panel').filter((_, i) => i % 3 === 2)).toEqual([0.25, 0.75]);
    const glass = made(mitered(), FRAME, RABBETS);
    expect([glass.stops, worldParts(glass.doc).find((b) => b.name === 'Panel')!.material]).toEqual([4, 'glass']);
    expect(box(glass.doc, 'Panel')).toEqual([1.1875, 1.1875, 0.375, 10.8125, 10.8125, 0.5]);
    expect(FRAME.map((id) => cutLabel(by(glass.doc, id), by(glass.doc, id).cuts[0]!))).toEqual(FRAME.map(() => expect.stringMatching(/rabbet$/)));
  });
  it('a groove the parts already have is kept; one part too narrow behind it refuses', () => {
    const once = made(mitered(), FRAME).doc;
    const bare = { ...once, boards: once.boards.filter((b) => !/^Panel/.test((b as Board).name)) } as SloydDocument;
    expect(by(made(bare, FRAME).doc, 'L').cuts).toHaveLength(1);
    expect(run(mitered(), FRAME, { groove: 1.3125 })).toBe('Left is too narrow: its groove would leave less than 1/4" of wood behind it.');
    expect(run(mitered(), FRAME, { ...RABBETS, groove: 1.3125 })).toBe('Left is too narrow: its rabbet would leave less than 1/4" of wood behind it.');
    expect(typeof made(mitered(), FRAME, { groove: 1.25 })).toBe('object');
  });
  it('opposite sides linked, a mirrored pair: one cut between them, and nothing else changed', () => {
    const d0 = linkByRole(mitered(), new Map([['L', 'side'], ['R', 'side']]));
    const d = { ...d0, boards: d0.boards.map((b) => (b.id === 'R' ? { ...b, rotation: 0, mirrored: true } : b)) } as SloydDocument;
    expect(panelFrameOf(d, FRAME)).toMatchObject({ stiles: ['L', 'R'], mitered: true });
    for (const [, o] of KINDS) {
      const p = made(d, FRAME, o);
      expect(p.doc.shapes).toHaveLength(1);
      expect([by(p.doc, 'L').cuts.length, by(p.doc, 'R').cuts.length]).toEqual([1, 1]);
      expect(findings(p.doc)).toEqual([]);
      clean(p.doc);
    }
  });
  it('opposite sides linked, one turned half round: a groove serves both; a rabbet would be on the front of one, and refuses', () => {
    const d = linkByRole(mitered(), new Map([['L', 'side'], ['R', 'side']]));
    expect((d.boards[1] as Board).rotation).toBe(180);
    expect(findings(made(d, FRAME).doc)).toEqual([]);
    expect(run(d, FRAME, RABBETS)).toBe('Left and Right are linked, but the frame cuts them differently — unlink them first.');
  });
  it('framed twice: the second panel refuses', () => {
    expect(run(made(mitered(), FRAME).doc, FRAME)).toBe('Panel (1) would run into Panel — move or delete Panel first.');
  });
  it('a tenon length or a kind of joint left from a butted frame changes nothing', () => {
    for (const o of [{ tenon: 0.25 }, { joints: 'stub' as const }]) expect(print(made(mitered(), FRAME, o))).toBe(print(made(mitered(), FRAME)));
  });
  it('a frame 1/4" thick, rabbeted: no tenon asks for wood beside it', () => {
    const thin = docOf(...frameParts().map((b) => ({ ...b, thickness: 0.25 })));
    const o = { ...RABBETS, lip: 0.125, stops: 'none' as const };
    clean(made(thin, FRAME, o).doc);
    expect(run(thin, FRAME)).toMatch(/^Left would keep less than 1\/8" of wood beside its groove/);
  });
  it('a chamfer in the groove\'s way still refuses', () => {
    const d = mitered();
    const chamfer = { id: 'k', kind: 'chamfer' as const, face: 'width' as const, from: 'max' as const, along: 'thickness' as const, alongFrom: 'max' as const, points: [[0, 0.4], [0.4, 0]] as [[number, number], [number, number]] };
    const cut = { ...d, boards: d.boards.map((b) => (b.id === 'L' ? { ...b, angleCuts: [...(b as Board).angleCuts, chamfer] } : b)) } as SloydDocument;
    expect(run(cut, FRAME)).toBe('The groove would run into another feature on Left — move or remove that feature first.');
  });
  it('lying flat: the longer pair are the stiles, whichever way they lie; in metric; in an assembly placed twice', () => {
    const k = 1 / 1.016;
    const flat = (long: 0 | 2, s = 1): SloydDocument => {
      const part = (id: string, axis: 0 | 2, far: boolean) => {
        const length = (axis === long ? 20 : 12) * s;
        const off = far ? ((axis === long ? 12 : 20) - 1.5) * s : 0;
        const b = createBoard({ id, name: id, posture: 'flat', rotation: axis === 0 ? 0 : 90, length, width: 1.5 * s, thickness: 0.75 * s, position: axis === 0 ? [0, 0, off] : [off, 0, 0] });
        return { ...b, angleCuts: ([-1, 1] as const).map((e, i) => ({ id: `m${i}`, ...miterCut({ end: endFacing(b, axis, e), across: 'width', longSide: endFacing(b, axis === 0 ? 2 : 0, far ? 1 : -1), ratio: 1 }, b) })) };
      };
      return docOf(part('L', 0, false), part('R', 0, true), part('T', 2, false), part('B', 2, true));
    };
    for (const long of [0, 2] as const) {
      expect(panelFrameOf(flat(long), FRAME)).toMatchObject({ stiles: long === 0 ? ['L', 'R'] : ['T', 'B'], up: long, through: 1 });
      for (const [, o] of KINDS) { const p = made(flat(long), FRAME, o); clean(p.doc); expect(findings(p.doc)).toEqual([]); }
    }
    const metric = { ...flat(0, k), units: { display: 'metric-mm', precision: 1 } as unknown as SloydDocument['units'] };
    for (const held of ['grooves', 'rabbets'] as const) { const p = made(metric, FRAME, panelFrameDefaults(metric.units, held)); clean(p.doc); expect(findings(p.doc)).toEqual([]); }
    const twice: SloydDocument = { ...createDocument('d'), definitions: [{ id: 'D', boards: frameParts(), instances: [], hardware: [] }],
      instances: [0, 1].map((i) => ({ id: `i${i}`, name: `Frame ${i}`, definition: 'D', position: [30 * i, 0, 0], rotation: i * 90 })) as SloydDocument['instances'] };
    expect(panelFrameOf(twice, FRAME.map((id) => `i1/${id}`))).toMatchObject({ up: 1, run: 2, through: 0, mitered: true });
    for (const i of ['i0', 'i1']) for (const [, o] of KINDS) {
      const p = made(twice, FRAME.map((id) => `${i}/${id}`), o);
      expect([p.doc.definitions[0]!.boards.length, findings(p.doc)]).toEqual([5 + p.stops, []]);
      clean(p.doc);
    }
  });
});

describe('cross-pieces (fu 1230 (b); docs/superpowers/specs/2026-12-22-sloyd-cross-pieces-design.md)', () => {
  type Way = 'front' | 'side' | 'flat';
  interface Bar2 { id: string; upright: boolean; at: number; from: number; to: number; w: number }
  /** An upright part with its left edge at `at`, from `from` to `to` up the frame; a level one with its lower edge there, along it. */
  const v = (id: string, at: number, from: number, to: number, w = 2): Bar2 => ({ id, upright: true, at, from, to, w });
  const h = (id: string, at: number, from: number, to: number, w = 2): Bar2 => ({ id, upright: false, at, from, to, w });
  /** A 24 x 36 door and what is inside it, standing, turned a quarter or lying flat, `k` times the size. */
  const lay = (inner: Bar2[], way: Way = 'front', k = 1) => docOf(...[v('l', 0, 0, 36, 2.5), v('r', 21.5, 0, 36, 2.5), h('t', 33.5, 2.5, 21.5, 2.5), h('b', 0, 2.5, 21.5, 2.5), ...inner].map((b) => {
    const [along, up] = (b.upright ? [b.at, b.from] : [b.from, b.at]).map((x) => x * k) as [number, number];
    return createBoard({ id: b.id, name: `Part ${b.id}`, length: (b.to - b.from) * k, width: b.w * k, thickness: 0.75 * k,
      ...(way === 'flat' ? { posture: 'flat' as const, rotation: b.upright ? 0 as const : 90 as const, position: [up, 0, along] as [number, number, number] }
        : { posture: b.upright ? 'upright' as const : 'on-edge' as const, rotation: way === 'side' ? 90 as const : 0 as const, position: (way === 'side' ? [0, up, along] : [along, up, 0]) as [number, number, number] }) });
  }));
  const idsOf = (d: SloydDocument) => d.boards.map((b) => b.id);
  const LEVEL = [v('u', 11, 2.5, 33.5), h('x', 16, 2.5, 11), h('y', 16, 13, 21.5)];
  /** Each layout, its openings (left, right, lower, upper), and the tenons' lengths: the uprights', the cross-pieces'. */
  const LAYOUTS: [string, Bar2[], string, number, number][] = [
    ['level either side of an upright', LEVEL, 'lubx urby luxt uryt', 1.5, 0.8125],
    ['staggered', [v('u', 11, 2.5, 33.5), h('x', 12, 2.5, 11), h('y', 20, 13, 21.5)], 'lubx urby luxt uryt', 1.5, 1.3125],
    ['on one side only', [v('u', 11, 2.5, 33.5), h('x', 16, 2.5, 11)], 'lubx urbt luxt', 1.5, 1.3125],
    ['between two uprights', [v('u', 7, 2.5, 33.5), v('w', 15, 2.5, 33.5), h('x', 16, 9, 15)], 'lubt uwbx wrbt uwxt', 1.5, 1.3125],
    ['an upright standing on one', [v('u', 11, 2.5, 33.5), h('x', 16, 2.5, 11), v('w', 6, 18, 33.5)], 'lubx urbt lwxt wuxt', 1.3125, 1.3125],
    ['above a middle rail', [h('m', 16, 2.5, 21.5), v('u', 11, 18, 33.5), h('x', 25, 13, 21.5)], 'lrbm lumt urmx urxt', 1.3125, 1.3125],
    ['a pinwheel', [v('p', 8, 2.5, 22), h('q', 22, 2.5, 15), v('s', 15, 12, 33.5), h('k', 10, 10, 21.5)], 'lpbq prbk pskq srkt lsqt', 1.3125, 1.3125],
  ];
  const MODES: [string, Partial<PanelFrameFields>][] = [['mortised', {}], ['stubbed', { joints: 'stub' }], ['raised', { shape: 'raised' }],
    ['rabbeted', panelFrameDefaults(createDocument('d').units, 'rabbets')], ['rabbeted, square stops', { ...panelFrameDefaults(createDocument('d').units, 'rabbets'), stops: 'square' }]];
  /** The panel's own way in the frame: the wood it covers seen from the front. */
  const front = (b: Board, through: number) => boardExtents(b).filter((_, i) => i !== through).reduce((a, x) => a * x, 1);

  it.each(LAYOUTS)('%s: the openings, each part on its own hosts, whatever is picked first', (_n, inner, want) => {
    const d = lay(inner);
    const f = panelFrameOf(d, idsOf(d))!;
    expect(f.openings.map((o) => o.left + o.right + o.lower + o.upper).join(' ')).toBe(want);
    expect(panelFrameOf(d, [...idsOf(d)].reverse())).toEqual(f);
    const at = (id: string, k: number) => { const b = by(d, id); return [b.position[k]!, b.position[k]! + boardExtents(b)[k]!] as const; };
    // Openings and parts fill the door's outline exactly: none missed, none twice.
    const open = f.openings.reduce((s, o) => s + (at(o.right, 0)[0] - at(o.left, 0)[1]) * (at(o.upper, 1)[0] - at(o.lower, 1)[1]), 0);
    expect(open + worldParts(d).reduce((s, b) => s + front(b, 2), 0)).toBeCloseTo(24 * 36, 9);
  });
  it.each(LAYOUTS.flatMap(([name, inner, want, up, level]) => MODES.map(([mode, o]) => [name, mode, inner, want, up, level, o] as const)))('%s, %s: a panel in every opening, every tenon in its own part, nothing found', (_n, mode, inner, want, up, level, o) => {
    const d = lay(inner);
    const p = made(d, idsOf(d), o);
    const count = want.split(' ').length;
    const [ups, levels] = [true, false].map((u) => inner.filter((b) => b.upright === u && b.id !== 'm').length) as [number, number];
    const stub = o.joints === 'stub';
    expect([p.panels, p.muntins, p.crosses, p.stops]).toEqual([count, { tenons: 2 * ups, length: stub ? 0.375 : up }, { tenons: 2 * levels, length: stub ? 0.375 : level }, mode.startsWith('rabbeted') ? 4 * count : 0]);
    expect(worldParts(p.doc).filter((b) => /^Panel/.test(b.name))).toHaveLength(count);
    expect(findings(p.doc)).toEqual([]);
    if (stub) { expect(worldParts(p.doc).flatMap((b) => mortisesOf(b))).toEqual([]); return; }
    sound(d, p, mode.startsWith('rabbeted') ? 'rabbets' : 'grooves');
    const f = panelFrameOf(d, idsOf(d))!;
    const parts = worldParts(p.doc);
    const seated = mortiseJointsOf(parts).map((j) => `${parts[j.tenonPart]!.id}>${parts[j.mortisePart]!.id}`).sort();
    expect(seated).toEqual([...f.rails.flatMap((r) => f.stiles.map((s) => `${r}>${s}`)), ...f.bars.flatMap((b) => b.into.map((x) => `${b.id}>${x}`))].sort());
  });
  it('the panels are where the openings are, 1/16" short of each groove', () => {
    const p = made(lay(LEVEL), ['l', 'r', 't', 'b', 'u', 'x', 'y']);
    expect(['Panel', 'Panel (1)', 'Panel (2)', 'Panel (3)'].map((x) => { const q = box(p.doc, x); return [q[0], q[1], q[3], q[4]]; })).toEqual([
      [2.1875, 2.1875, 11.3125, 16.3125], [12.6875, 2.1875, 21.8125, 16.3125], [2.1875, 17.6875, 11.3125, 33.8125], [12.6875, 17.6875, 21.8125, 33.8125]]);
    for (const id of ['u', 'x', 'y']) expect(by(p.doc, id).cuts.map((c) => [c.from, c.across, c.stopMin, c.stopMax]).sort()).toEqual([['max', 'length', 0, 0], ['min', 'length', 0, 0]]);
  });
  describe('room for the tenons (CP4)', () => {
    const NARROW = [v('u', 11.25, 2.5, 33.5, 1.5), h('x', 16, 2.5, 11.25), h('y', 16, 12.75, 21.5)];
    it('a 1-1/2" upright with level cross-pieces both sides refuses and says what would do; each of those does', () => {
      const d = lay(NARROW);
      expect(run(d, idsOf(d))).toBe('Part u is too narrow for tenons from both sides — set them further apart along it, or try shallower grooves or stub tenons, or make it wider.');
      expect(made(d, idsOf(d), { joints: 'stub' }).crosses).toEqual({ tenons: 4, length: 0.375 });
      expect(made(d, idsOf(d), { groove: 0.25 }).crosses!.length).toBe(0.5625);
      const apart = lay([NARROW[0]!, NARROW[1]!, h('y', 18, 12.75, 21.5)]);
      expect(made(apart, idsOf(apart)).crosses!.length).toBe(0.8125);
      expect(made(d, idsOf(d), panelFrameDefaults(d.units, 'rabbets')).crosses!.length).toBe(0.5625);
    });
    it('one too narrow for a tenon from one side says only that', () => {
      const d = lay([v('u', 11, 2.5, 33.5, 1.25), h('x', 16, 2.5, 11)]);
      expect(run(d, idsOf(d))).toBe('Part u is too narrow for a muntin\'s tenon — try shallower grooves or stub tenons, or make it wider.');
    });
    it('too narrow for one side alone: moving them apart is not offered', () => {
      const d = lay([v('u', 11, 2.5, 33.5, 1.25), h('x', 16, 2.5, 11), h('y', 16, 12.25, 21.5)]);
      expect(run(d, idsOf(d))).toBe('Part u is too narrow for a muntin\'s tenon — try shallower grooves or stub tenons, or make it wider.');
    });
    it('into a stile: no groove on its far edge to keep clear of', () => {
      const d0 = lay([v('u', 11, 2.5, 33.5, 3), h('x', 16, 2.5, 11)]);
      const narrow = { ...d0, boards: d0.boards.map((b) => (b.id === 'l' ? { ...b, width: 1.75, position: [0.75, 0, 0] } : b)) } as SloydDocument;
      const p = made(narrow, idsOf(narrow));
      expect([p.length, p.crosses!.length]).toEqual([1.4375, 1.4375]); // 1-3/4 - 1/4 - 1/16, the groove's 3/8" not taken off
    });
    it('how near across the part counts, not along the frame', () => {
      const near = (y: number) => { const d = lay([v('u', 11, 2.5, 33.5), h('x', 12, 2.5, 11), h('y', y, 13, 21.5)]); return made(d, idsOf(d)).crosses!.length; };
      // Two tenons 1-1/4" wide, 3/8" in from each edge: 1/4" apart at 13-1/2", less just under it.
      expect([near(13.5), near(13.5 - 1 / 32), near(10.5), near(10.5 + 1 / 32)]).toEqual([1.3125, 0.8125, 1.3125, 0.8125]);
    });
  });
  it.each<[string, SloydDocument]>([
    ['two that cross', lay([v('u', 11, 2.5, 33.5), h('x', 16, 2.5, 21.5)])],
    ['a cross-piece past an upright, in front of it', (() => { const d = lay([v('u', 11, 2.5, 33.5), v('w', 6, 2.5, 33.5), h('x', 16, 2.5, 11)]); return { ...d, boards: d.boards.map((b) => (b.id === 'w' ? { ...b, position: [6, 2.5, 0.75] } : b)) } as SloydDocument; })()],
    ['one short of its upright', lay([v('u', 11, 2.5, 33.5), h('x', 16, 2.5, 10)])],
    ['one half on an upright\'s end', lay([h('m', 16, 2.5, 21.5), v('u', 11, 18, 33.5), h('x', 17, 13, 21.5)])],
    ['a centre stile past the rails', docOf(...(lay([]).boards as Board[]).filter((b) => b.id === 'l' || b.id === 'r'), ...(lay([v('c', 11, 0, 36), h('t1', 33.5, 2.5, 11), h('t2', 33.5, 13, 21.5), h('b1', 0, 2.5, 11), h('b2', 0, 13, 21.5)]).boards as Board[]).slice(4))],
    ['two touching along their length', lay([v('u', 11, 2.5, 33.5), h('x', 16, 2.5, 11), h('y', 18, 2.5, 11)])],
  ])('no frame: %s', (_n, d) => { expect(panelFrameOf(d, idsOf(d))).toBeNull(); expect(run(d, idsOf(d))).toBeNull(); });
  it.each(['side', 'flat'] as const)('%s, in inches and in metric', (way) => {
    for (const [, inner, want] of LAYOUTS) for (const units of [null, { display: 'metric-mm', precision: 1 } as unknown as SloydDocument['units']]) for (const held of ['grooves', 'rabbets'] as const) {
      const d = { ...lay(inner, way, units ? 1 / 1.016 : 1), ...(units ? { units } : {}) };
      const p = made(d, idsOf(d), panelFrameDefaults(d.units, held));
      expect(p.panels).toBe(want.split(' ').length);
      sound(d, p, held);
      expect(findings(p.doc)).toEqual([]);
    }
  });
  it('the two cross-pieces linked, as they lie or one turned half round: one shape still', () => {
    for (const turn of [0, 180] as const) {
      const base = lay(LEVEL);
      const d = linkByRole({ ...base, boards: base.boards.map((b) => (b.id === 'y' ? { ...b, rotation: turn } : b)) } as SloydDocument, new Map([['x', 'cross'], ['y', 'cross']]));
      const p = made(d, idsOf(d));
      sound(d, p);
      expect([p.doc.shapes!.length, findings(p.doc)]).toEqual([1, []]);
    }
  });
  it('two uprights linked with a cross-piece between them: made with one turned half round, refused as they lie', () => {
    for (const turn of [180, 0] as const) {
      const base = lay([v('u', 7, 2.5, 33.5), v('w', 15, 2.5, 33.5), h('x', 16, 9, 15)]);
      const d = linkByRole({ ...base, boards: base.boards.map((b) => (b.id === 'w' ? { ...b, rotation: turn } : b)) } as SloydDocument, new Map([['u', 'up'], ['w', 'up']]));
      expect(d.shapes).toHaveLength(1);
      if (turn === 0) { expect(run(d, idsOf(d))).toBe('Part u and Part w are linked, but the frame cuts them differently — unlink them first.'); continue; }
      const p = made(d, idsOf(d));
      sound(d, p);
      expect([p.doc.shapes!.length, findings(p.doc)]).toEqual([1, []]);
    }
  });
  it('lying flat, an upright linked to a cross-piece: one tenon cannot be two lengths, so it refuses', () => {
    const inner = [h('m', 25, 2.5, 21.5, 3), v('a', 11, 28, 33.5), v('u', 7, 2.5, 25), v('w', 14.5, 2.5, 25), h('x', 12, 9, 14.5)];
    const plain = lay(inner, 'flat');
    expect([made(plain, idsOf(plain)).muntins!.length, made(plain, idsOf(plain)).crosses!.length]).toEqual([1.5, 1.3125]);
    const d = linkByRole(plain, new Map([['a', 'bar'], ['x', 'bar']]));
    expect(d.shapes).toHaveLength(1);
    expect(run(d, idsOf(d))).toBe('Part a and Part x are linked, but the frame cuts them differently — unlink them first.');
    expect(made(d, idsOf(d), { tenon: 1 }).crosses!.length).toBe(1); // the same length for both: made
  });
  it('in an assembly placed twice: once made, both have it', () => {
    const d: SloydDocument = { ...createDocument('d'), definitions: [{ id: 'D', boards: lay(LEVEL).boards, instances: [], hardware: [] }],
      instances: [0, 1].map((i) => ({ id: `i${i}`, name: `Door ${i}`, definition: 'D', position: [40 * i, 0, 0], rotation: 90 * i })) as SloydDocument['instances'] };
    const p = made(d, lay(LEVEL).boards.map((b) => `i1/${b.id}`));
    expect([p.doc.definitions[0]!.boards.length, p.panels, findings(p.doc)]).toEqual([11, 4, []]);
  });
});
