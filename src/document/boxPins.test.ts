import { createBoard, createDocument, flatDocument } from './document';
import { applyBoxJoints, boxJointPlan, fingerSetAt } from './boxJoints';
import { applyBoxPins, boxPinPlan, boxPinSet, boxPinStock, boxPinnedCorners, defaultPinDiameter, maxPinDiameter } from './boxPins';
import { BOX_PIN_NO_CORNER, BOX_PIN_POSITIVE, boxPinFaulted, boxPinTooThick, boxPinUneven } from './boxPinText';
import { holeFaults } from './holeFaults';
import { pegsOf } from './pegs';
import { buildCutList } from './cutlist';
import { worldParts } from './tree';
import { unevenBoxDrawer } from './boxJointsUnevenFixtures';
import { IMPERIAL, type Units } from '../units/length';
import type { Board, HoleRow, SloydDocument } from './types';
import { useStore } from '../store/store';
import { boxOverlapNotes } from './jointOverlap';

const METRIC: Units = { display: 'metric-mm', precision: 1 };
const T = 0.5;
const H = 4;

/** A drawer (as boxJoints.test.ts' butt drawer), box-jointed at 1/2" fingers: Front/Back along X, the sides along Z. */
function drawer(o: { t?: number; tf?: number; units?: Units } = {}): SloydDocument {
  const t = o.t ?? T;
  const tf = o.tf ?? t; // Front and Back's thickness (the sides are `t`)
  const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: H, thickness: tf, position: [t, 0, z] });
  const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 16 + 2 * tf, width: H, thickness: t, position: [x, 0, 0] });
  const doc: SloydDocument = { ...createDocument('Drawer'), ...(o.units ? { units: o.units } : {}), boards: [fb('f', 'Front', 0), fb('b', 'Back', 16 + tf), side('l', 'Side left', 0), side('r', 'Side right', 12 + t)] };
  const plan = boxJointPlan(doc, ['f', 'b', 'l', 'r'], { width: 0.5, swap: false });
  if (typeof plan === 'string') throw new Error(plan);
  return applyBoxJoints(doc, plan);
}
const IDS = ['f', 'b', 'l', 'r'];
type Plan = Exclude<ReturnType<typeof boxPinPlan>, string>;
const ok = (p: Plan | string): Plan => { if (typeof p === 'string') throw new Error(`refused: ${p}`); return p; };
const pinned = (doc: SloydDocument, d = 0.25, ids = IDS) => applyBoxPins(doc, ok(boxPinPlan(doc, ids, d)));
const part = (doc: SloydDocument, id: string): Board => worldParts(doc).find((b) => b.id === id)!;
const pinRows = (b: Board) => b.holes.filter((r) => boxPinSet(b, r) !== null);
/** Front's pin row at its length-min end, as the planner writes it. */
const frontRow = (over: Partial<HoleRow> = {}): HoleRow => ({
  id: 'x', face: 'width', from: 'min', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: 0.25,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 0.25, ...over,
});

describe('boxPinSet (spec D2)', () => {
  const f = part(drawer(), 'f');
  it('a plain through bore along J, inside the set zone, is a box-pin bore at that set', () => {
    const s = boxPinSet(f, frontRow());
    expect(s && [s.dim, s.end]).toEqual(['length', 'min']);
    const s2 = boxPinSet(f, frontRow({ station: f.length - 0.25 }));
    expect(s2 && [s2.dim, s2.end]).toEqual(['length', 'max']);
  });
  it('each clause refuses', () => {
    expect(boxPinSet(f, frontRow({ depth: 3 }))).toBeNull(); // blind
    expect(boxPinSet(f, frontRow({ count: 2, pitch: 1 }))).toBeNull();
    expect(boxPinSet(f, frontRow({ head: 'countersink', headDiameter: 0.5, headAngle: 82 }))).toBeNull();
    expect(boxPinSet(f, frontRow({ tiltAlong: 0.1 }))).toBeNull();
    expect(boxPinSet(f, frontRow({ face: 'thickness', along: 'length', acrossFrom: 'min', inset: 1 }))).toBeNull();
    expect(boxPinSet(f, frontRow({ station: 0.4 }))).toBeNull(); // the disc past the zone (0.4 + 0.125 > 0.5, the partner's thickness)
    expect(boxPinSet(f, frontRow({ station: 0.375 + 1e-6 }))).toBeNull();
    expect(boxPinSet(f, frontRow({ inset: 0.1 }))).toBeNull(); // past the thickness face
    expect(boxPinSet(f, frontRow({ station: 6 }))).toBeNull(); // mid-length: no set
    // At the zone's edge exactly (the disc touching the baseline): still the pin.
    expect(boxPinSet(f, frontRow({ station: 0.375 }))).not.toBeNull();
    expect(boxPinSet(f, frontRow({ station: 0.25, diameter: 0.5 }))).not.toBeNull();
  });
});

describe('holeFaults judges a box-pin bore with its own notches filled (spec D3)', () => {
  const doc = drawer();
  const f = part(doc, 'f');
  it('today\'s off-flat goes; a bore beside the zone keeps it', () => {
    expect(holeFaults(f, frontRow())).toEqual([]);
    // Mutation: judged on the real stock (no exemption), the same bore is off the flat.
    expect(boxPinStock(f, frontRow())!.cuts.length).toBeLessThan(f.cuts.length);
    expect(holeFaults(f, frontRow({ station: 0.4 })).map((x) => x.kind)).toContain('off-flat');
  });
  it('another cut the pin meets still faults (a groove along the inside face)', () => {
    const groove = { id: 'g', face: 'thickness', from: 'max', across: 'length', offset: 0.5, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
    const grooved = { ...f, cuts: [...f.cuts, groove] } as unknown as Board;
    expect(fingerSetAt(grooved, 'length', 'min')).not.toBeNull();
    expect(holeFaults(grooved, frontRow()).map((x) => x.kind)).toContain('off-flat');
  });
});

describe('boxPinnedCorners (spec D4) and pegs (D5)', () => {
  it('a planned pin pins all four corners; one peg each, the corner\'s J + 1" drive, the first part\'s wood', () => {
    const doc = pinned(drawer());
    const flat = flatDocument(doc);
    expect(boxPinnedCorners(flat.boards)).toHaveLength(4);
    const pegs = pegsOf(flat);
    expect(pegs).toHaveLength(4);
    expect(pegs[0]).toEqual({ length: H + 1, section: 0.25 + 1 / 16, diameter: 0.25, material: flat.boards[0]!.material });
    const block = buildCutList(flatDocument(doc)).pegs!;
    expect(block.rows).toHaveLength(1);
    expect(block.rows[0]!.qty).toBe(4);
    for (const b of worldParts(doc)) for (const r of pinRows(b)) expect(holeFaults(b, r)).toEqual([]);
  });
  it('one side only, another diameter, or off the axis: not pinned, no peg', () => {
    const doc = pinned(drawer());
    const strip = (id: string, f: (r: HoleRow) => HoleRow | null): SloydDocument => ({
      ...doc, boards: doc.boards.map((b) => (b.id === id ? { ...b, holes: (b as Board).holes.flatMap((r) => f(r) ?? []) } : b)),
    });
    const lessLeft = strip('l', () => null);
    expect(boxPinnedCorners(flatDocument(lessLeft).boards)).toHaveLength(2);
    expect(pegsOf(flatDocument(lessLeft))).toHaveLength(2);
    const other = strip('l', (r) => ({ ...r, diameter: 0.1875 }));
    expect(boxPinnedCorners(flatDocument(other).boards)).toHaveLength(2);
    const off = strip('l', (r) => ({ ...r, inset: r.inset + 0.0625 }));
    expect(boxPinnedCorners(flatDocument(off).boards)).toHaveLength(2);
  });
  it('an unpinned drawer has no Pegs block', () => {
    expect(buildCutList(flatDocument(drawer())).pegs).toBeUndefined();
  });
});

describe('boxPinPlan (spec D7)', () => {
  it('refusals, in order, leave the document untouched', () => {
    const doc = drawer();
    expect(boxPinPlan(doc, ['f'], 0.25)).toBe(BOX_PIN_NO_CORNER);
    expect(boxPinPlan(doc, ['f', 'b'], 0.25)).toBe(BOX_PIN_NO_CORNER); // no corner between them
    expect(boxPinPlan(doc, IDS, 0)).toBe(BOX_PIN_POSITIVE);
    expect(boxPinPlan(doc, IDS, Number.NaN)).toBe(BOX_PIN_POSITIVE);
    expect(boxPinPlan(doc, ['f', 'l'], 0.3)).toBe(boxPinTooThick('Front', 'Side left', 0.3, 0.25, IMPERIAL));
    expect(ok(boxPinPlan(doc, ['f', 'l'], 0.25)).notes).toEqual(['Pinned Front and Side left with a 1/4" pin.']);
  });
  it('only corners with both parts selected', () => {
    const doc = pinned(drawer(), 0.25, ['f', 'l']);
    expect(boxPinnedCorners(flatDocument(doc).boards)).toHaveLength(1);
    expect(pinRows(part(doc, 'f'))).toHaveLength(1);
    expect(pinRows(part(doc, 'b'))).toHaveLength(0);
  });
  it('Pin again replaces each pin, keeping its row id', () => {
    const once = pinned(drawer(), 0.25);
    const ids = pinRows(part(once, 'f')).map((r) => r.id);
    const twice = pinned(once, 0.1875);
    const rows = pinRows(part(twice, 'f'));
    expect(rows.map((r) => r.id)).toEqual(ids);
    expect(rows.every((r) => r.diameter === 0.1875)).toBe(true);
    expect(part(twice, 'f').holes).toHaveLength(2);
  });
  it('a pin into other work refuses, naming the part', () => {
    const doc = drawer();
    const groove = { id: 'g', face: 'thickness', from: 'max', across: 'length', offset: 0.5, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
    const grooved = { ...doc, boards: doc.boards.map((b) => (b.id === 'f' ? { ...b, cuts: [...(b as Board).cuts, groove] } : b)) } as SloydDocument;
    expect(boxPinPlan(grooved, IDS, 0.25)).toBe(boxPinFaulted('Front'));
  });
  it('an uneven corner refuses', () => {
    expect(boxPinPlan(unevenBoxDrawer(), ['f', 'l'], 0.125)).toBe(boxPinUneven('Front', 'Side left'));
  });
  it('box joint the corners again keeps the pins (a kept overlap) and they stay pinned', () => {
    const doc = pinned(drawer());
    const plan = boxJointPlan(doc, IDS, { width: 0.5, swap: true });
    if (typeof plan === 'string') throw new Error(plan);
    const again = applyBoxJoints(doc, plan);
    expect(boxPinnedCorners(flatDocument(again).boards)).toHaveLength(4);
  });
});

describe('defaultPinDiameter', () => {
  it('a third of the thinner part, down to the grid, at least 1/8" (3 mm)', () => {
    expect(defaultPinDiameter(0.75, IMPERIAL)).toBe(0.25);
    expect(defaultPinDiameter(0.5, IMPERIAL)).toBe(0.125);
    expect(defaultPinDiameter(0.25, IMPERIAL)).toBe(0.125);
    expect(defaultPinDiameter(19 / 25.4, METRIC)).toBe(6 / 25.4);
    expect(defaultPinDiameter(12 / 25.4, METRIC)).toBe(4 / 25.4);
    expect(defaultPinDiameter(6 / 25.4, METRIC)).toBe(3 / 25.4);
    expect(defaultPinDiameter(0.75 - 1e-12, IMPERIAL)).toBe(0.25); // float noise under a grid value is that value
  });
});

describe('Pin the corners through the store (spec D7)', () => {
  it('linked sides and linked Front/Back stay one Shape each, every corner pinned; one undo entry', () => {
    useStore.getState().replaceDocument(drawer());
    useStore.getState().linkBoards(['l', 'r']);
    useStore.getState().linkBoards(['f', 'b']);
    const before = useStore.getState().doc;
    const shapes = (before.shapes ?? []).length;
    expect(shapes).toBe(2);
    expect(useStore.getState().pinBoxCorners(IDS, 0.25)).toBeNull();
    const after = useStore.getState().doc;
    expect((after.shapes ?? []).length).toBe(shapes);
    expect(boxPinnedCorners(flatDocument(after).boards)).toHaveLength(4);
    expect(pegsOf(flatDocument(after))).toHaveLength(4);
    useStore.getState().undo();
    expect(useStore.getState().doc).toBe(before);
  });
  it('a refusal changes nothing', () => {
    useStore.getState().replaceDocument(drawer());
    const before = useStore.getState().doc;
    expect(useStore.getState().pinBoxCorners(IDS, 0.3)).toBe(boxPinTooThick('Front', 'Side left', 0.3, 0.25, IMPERIAL));
    expect(useStore.getState().doc).toBe(before);
  });
});

describe('a box pin is its set\'s own, never an overlap of the zone (spec D3a)', () => {
  it('no kept-overlap note for a pin; a bore beside it still notes', () => {
    const doc = pinned(drawer());
    const f = part(doc, 'f');
    expect(boxOverlapNotes(f, doc.bandTypes)).toEqual([]);
    const stray = { ...f, holes: [...f.holes, frontRow({ id: 'stray', face: 'thickness', along: 'length', station: 0.25, acrossFrom: 'min', inset: 1, depth: 0.25 })] };
    expect(boxOverlapNotes(stray, doc.bandTypes)).toHaveLength(1);
  });
  it('a pin row edited under Holes, or drawn by hand, is not refused for the zone; a stray bore still is', () => {
    useStore.getState().replaceDocument(pinned(drawer()));
    const row = pinRows(part(useStore.getState().doc, 'f'))[0]!;
    const { id: _id, ...rest } = row;
    expect(useStore.getState().updateHoleRow('f', row.id, { ...rest, diameter: 0.1875 })).toBeNull();
    expect(pinRows(part(useStore.getState().doc, 'f')).find((r) => r.id === row.id)!.diameter).toBe(0.1875);
    useStore.getState().replaceDocument(drawer());
    const { id: _x, ...hand } = frontRow();
    expect(useStore.getState().addHoleRows('f', [hand])).toBeNull();
    expect(pinRows(part(useStore.getState().doc, 'f'))).toHaveLength(1);
    const { id: _y, ...strayRow } = frontRow({ face: 'thickness', along: 'length', station: 0.25, inset: 1, depth: 0.25 });
    expect(useStore.getState().addHoleRows('f', [strayRow])).not.toBeNull();
  });
});

describe('mixed thicknesses (a 3/4" Front and Back, 1/2" sides)', () => {
  it('every corner pinned at the centre of the T×T overlap; no fault; four pegs; the bound is the sides\'', () => {
    const doc0 = drawer({ tf: 0.75 });
    expect(boxPinPlan(doc0, IDS, 0.3)).toBe(boxPinTooThick('Front', 'Side left', 0.3, 0.25, IMPERIAL));
    const doc = pinned(doc0, 0.25);
    expect(boxPinnedCorners(flatDocument(doc).boards)).toHaveLength(4);
    expect(pegsOf(flatDocument(doc))).toHaveLength(4);
    for (const b of worldParts(doc)) for (const r of pinRows(b)) expect(holeFaults(b, r)).toEqual([]);
    // Front's bore: along its length at the middle of the 1/2" side's thickness, across at the middle of its own 3/4".
    const f = pinRows(part(doc, 'f')).find((r) => r.station < 1)!;
    expect([f.station, f.inset]).toEqual([0.25, 0.375]);
    const l = pinRows(part(doc, 'l')).find((r) => r.station < 1)!;
    expect([l.station, l.inset]).toEqual([0.375, 0.25]);
  });
});

describe('maxPinDiameter: the printed bound is the accepted bound (whole grid steps)', () => {
  it('19 mm and 11/16" stock', () => {
    expect(maxPinDiameter(19 / 25.4, METRIC)).toBe(9 / 25.4);
    expect(maxPinDiameter(11 / 16, IMPERIAL)).toBe(5 / 16);
    const m = drawer({ t: 19 / 25.4, units: METRIC });
    expect(typeof boxPinPlan(m, IDS, 9 / 25.4)).not.toBe('string');
    expect(boxPinPlan(m, IDS, 9.5 / 25.4)).toBe(boxPinTooThick('Front', 'Side left', 9.5 / 25.4, 9 / 25.4, METRIC));
    expect(boxPinTooThick('Front', 'Side left', 9.5 / 25.4, 9 / 25.4, METRIC)).toContain('at most 9 mm');
    const i = drawer({ t: 11 / 16 });
    expect(typeof boxPinPlan(i, IDS, 5 / 16)).not.toBe('string');
    expect(boxPinTooThick('Front', 'Side left', 3 / 8, 5 / 16, IMPERIAL)).toContain('at most 5/16"');
  });
});
