// The copy home FIRST (Task 5): it must load without an import cycle through `dovetails.ts`' copy table.
import { dovetailLine, dovetailMisfitWarning } from './dovetailText';
import { dovetailedDrawer } from './jointCalloutFixtures';
import { nameList } from '../panels/RepairNotice';
import { useStore } from '../store/store';
import { describe, expect, it } from 'vitest';
import { buildCutList, createBoard, createDocument, flatDocument } from './document';
import { applyDovetails, dovetailPlan, type DovetailOptions } from './dovetails';
import { sharedOf } from './links';
import { IMPERIAL, type Units } from '../units/length';
import { tenonLine } from './tenonText';
import type { Board, Dovetail, Shape, ShapedBoard, SloydDocument } from './types';
import type { CutListRow } from './cutlist';

/**
 * Dovetails Task 7 (spec §5.1–§5.2): the cut list's dovetail lines, the row identity, and the bench drawings on the TAIL
 * part's row. A dovetail-free list is byte for byte as before: no row carries a `benches` key.
 */

/** Task 4's drawer (copied, never imported from a test module). */
function drawer(): SloydDocument {
  const h = 6, tS = 0.5, tFB = 0.75, iw = 12, id = 16;
  const fb = (i: string, name: string, z: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tFB, position: [tS, 0, z] });
  const side = (i: string, name: string, x: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: h, thickness: tS, position: [x, 0, 0] });
  return { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', id + tFB), side('l', 'Side left', 0), side('r', 'Side right', iw + tS)] };
}
const dovetailed = (): SloydDocument => {
  const doc = drawer();
  const plan = dovetailPlan(doc, ['f', 'b', 'l', 'r'], { slope: 8, count: null, swap: false });
  if (typeof plan === 'string') throw new Error(plan);
  return applyDovetails(doc, plan);
};
const rows = (doc: SloydDocument): CutListRow[] => buildCutList(flatDocument(doc)).groups.flatMap((g) => g.rows);
const rowOf = (doc: SloydDocument, name: string) => rows(doc).find((r) => r.names.includes(name))!;

const HEAD = 'Through dovetails — 4 tails, 1:8, pins 1/4" at the narrow end, ';

describe('the cut list reads dovetails (spec §5.1)', () => {
  it("the drawer side's row: both ends' lines, verbatim (lengths are formatLength's, inv 52)", () => {
    const r = rowOf(dovetailed(), 'Side left');
    expect(r.setup).toEqual([
      `${HEAD}3/4" deep, at the length min end; this part has the tails, each 1-3/16" wide at the end.`,
      `${HEAD}3/4" deep, at the length max end; this part has the tails, each 1-3/16" wide at the end.`,
    ]);
  });

  it('the two sides, equal but for ids, are ONE row', () => {
    const r = rowOf(dovetailed(), 'Side left');
    expect(r.names).toEqual(['Side left', 'Side right']);
    expect(r.qty).toBe(2);
  });

  it("the front's pins lines end with its outside face; the back (outside min) is its own row", () => {
    const doc = dovetailed();
    const front = rowOf(doc, 'Front');
    expect(front.names).toEqual(['Front']);
    expect(front.setup).toEqual([
      `${HEAD}1/2" deep, at the length min end; this part has the pins, their narrow ends on its thickness max face.`,
      `${HEAD}1/2" deep, at the length max end; this part has the pins, their narrow ends on its thickness max face.`,
    ]);
    expect(rowOf(doc, 'Back').setup.every((l) => l.endsWith('their narrow ends on its thickness min face.'))).toBe(true);
  });

  const d: Dovetail = { id: 'd1', dim: 'length', end: 'max', role: 'tails', count: 4, slope: 8, pin: 0.25, depth: 0.75 };
  const two = (a: Partial<Dovetail>, b: Partial<Dovetail>) => ({
    ...createDocument('Two'),
    boards: [
      createBoard({ id: 'a', name: 'A', length: 18, width: 6, thickness: 0.5, dovetails: [{ ...d, ...a }] }),
      createBoard({ id: 'b', name: 'B', length: 18, width: 6, thickness: 0.5, dovetails: [{ ...d, ...b }] }),
    ],
  });

  it('a dovetail differing only in id does not split a row; a different slope does', () => {
    expect(rows(two({ id: 'x' }, { id: 'y' })).map((r) => r.names)).toEqual([['A', 'B']]);
    expect(rows(two({ id: 'x' }, { id: 'y', slope: 6 })).map((r) => r.names)).toHaveLength(2);
  });

  it('a dovetailed part and its dovetail-free twin are two rows', () => {
    const doc = two({}, {});
    const bare: SloydDocument = { ...doc, boards: [doc.boards[0]!, createBoard({ id: 'b', name: 'B', length: 18, width: 6, thickness: 0.5 })] };
    expect(rows(bare)).toHaveLength(2);
  });

  it('the dovetail lines sit after the finger-set lines and before the round-tenon lines', () => {
    // Stored by hand (the cut list reads what is stored; the planners never combine these on one part).
    const b: Board = createBoard({
      name: 'Mixed', length: 18, width: 6, thickness: 0.75, dovetails: [d],
      tenons: [{ id: 't1', end: 'min', diameter: 0.5, length: 1 }],
    });
    const setup = rows({ ...createDocument('M'), boards: [b] })[0]!.setup;
    const line = dovetailLine(b, d, IMPERIAL);
    expect(setup).toEqual([line, tenonLine(b, b.tenons![0]!, IMPERIAL)]);
  });
});

describe('the bench drawings ride on the TAIL part\'s row (spec §5.2)', () => {
  it('the side row carries one bench (`both ends`); the front row carries no `benches` key', () => {
    const doc = dovetailed();
    const side = rowOf(doc, 'Side left');
    expect(side.benches!.map((b) => b.ends)).toEqual(['both']);
    expect('benches' in rowOf(doc, 'Front')).toBe(false);
  });

  it('a faulted tails dovetail keeps its line, draws no bench, and leaves `benches` absent', () => {
    const b = createBoard({ name: 'F', length: 18, width: 6, thickness: 0.5, dovetails: [{ id: 'd', dim: 'length', end: 'max', role: 'tails', count: 4, slope: 20, pin: 0.25, depth: 0.75 }] });
    const r = rows({ ...createDocument('F'), boards: [b] })[0]!;
    expect(r.setup).toHaveLength(1);
    expect(r.setup[0]).toMatch(/^Through dovetails — 4 tails, 1:20,/);
    expect('benches' in r).toBe(false);
  });

  it('identity: a dovetail-free cut list has no `benches` key on any row', () => {
    const all = rows({
      ...createDocument('Free'),
      boards: [
        createBoard({ name: 'P', length: 24, width: 8, cuts: [{ id: 'c', face: 'thickness', from: 'min', across: 'width', offset: 6, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 }] }),
        createBoard({ name: 'Q', material: 'plywood', bands: [{ side: { across: 'width', from: 'min' }, type: 'band-iron-on' }] }),
      ],
    });
    expect(all.length).toBeGreaterThan(1);
    for (const r of all) expect('benches' in r).toBe(false);
  });
});

describe('half-blind on the cut list (half-blind spec §5, Review Focus 3)', () => {
  /** A drawer with a 3/4" front and a `tB` back, the sides running the full depth and linked to ONE Shape (Side right
   *  `mirrored` when asked, at its mate's turn `rRot`). */
  function linkedDrawer(tB: number, mirrored: boolean): SloydDocument {
    const h = 6, tS = 0.5, tF = 0.75, iw = 12, id = 16;
    const fb = (i: string, name: string, t: number, z: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: t, position: [tS, 0, z] });
    const side = (i: string, name: string, x: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 90, length: id + tF + tB, width: h, thickness: tS, position: [x, 0, 0] });
    const l = side('l', 'Side left', 0);
    const r = side('r', 'Side right', iw + tS);
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board, m: boolean): ShapedBoard =>
      ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', ...(m ? { mirrored: true as const } : {}) });
    return { ...createDocument('Drawer'), boards: [fb('f', 'Front', tF, 0), fb('b', 'Back', tB, id + tF), user(l, false), user(r, mirrored)] as Board[], shapes: [shape] };
  }
  const plan = (doc: SloydDocument, ids: string[], opts: Partial<DovetailOptions>) => {
    const p = dovetailPlan(doc, ids, { slope: 8, count: null, swap: false, ...opts });
    if (typeof p === 'string') throw new Error(p);
    return applyDovetails(doc, p);
  };
  const HB = 'Half-blind dovetails — 4 tails, 1:8, pins 1/4" at the narrow end, ';

  it('a real drawer: a half-blind front, a through 1/2" back; the linked sides ONE row with TWO benches (one per kind)', () => {
    // The front corners half-blind (Auto lap: 3/4 / 3 = 1/4"), then the back corners new under `keep` (through). The side's
    // front end (its length max: on edge turned 90°) stops at the lap plane, depth 3/4 − 1/4 = 1/2"; its back end is the
    // 1/2" back's thickness deep, 1/2" too: the SAME depth, told apart by the lap alone.
    const doc = plan(plan(linkedDrawer(0.5, false), ['f', 'l', 'r'], { joint: 'half-blind' }), ['f', 'b', 'l', 'r'], {});
    const sides = rowOf(doc, 'Side left');
    expect(sides.names).toEqual(['Side left', 'Side right']);
    expect(sides.setup).toEqual([
      `${HEAD}1/2" deep, at the length min end; this part has the tails, each 1-3/16" wide at the end.`,
      `${HB}1/2" deep, at the length max end; this part has the tails, each 1-3/16" wide at the end.`,
    ]);
    const benches = sides.benches!;
    expect(benches.map((b) => b.ends)).toEqual(['one', 'one']);
    // Figure B's height is the pin board's thickness: the back's 1/2" (through: its depth), the front's 3/4" (1/2 + 1/4).
    expect(benches.map((b) => b.pin.height)).toEqual([0.5, 0.75]);
    expect(benches.map((b) => b.pin.lap)).toEqual([undefined, 0.25]);
    expect(rowOf(doc, 'Front').setup).toEqual([
      `${HB}1/2" deep, at the length min end; this part has the pins, their narrow ends behind a 1/4" lap on its thickness max face.`,
      `${HB}1/2" deep, at the length max end; this part has the pins, their narrow ends behind a 1/4" lap on its thickness max face.`,
    ]);
    expect(rowOf(doc, 'Back').setup.every((l) => l.startsWith(HEAD) && l.endsWith('their narrow ends on its thickness min face.'))).toBe(true);
  });

  it('linked mirror-twin sides (Side right mirrored along its run), half-blind at all four corners: one row, one `both ends` bench', () => {
    const doc = plan(linkedDrawer(0.75, true), ['f', 'b', 'l', 'r'], { joint: 'half-blind' });
    const sides = rowOf(doc, 'Side left');
    expect(sides.names).toEqual(['Side left', 'Side right']);
    expect(sides.setup).toEqual([
      `${HB}1/2" deep, at the length min end; this part has the tails, each 1-3/16" wide at the end.`,
      `${HB}1/2" deep, at the length max end; this part has the tails, each 1-3/16" wide at the end.`,
    ]);
    expect(sides.benches!.map((b) => [b.ends, b.pin.height, b.pin.lap])).toEqual([['both', 0.75, 0.25]]);
  });
});

describe('lipped on the cut list (lipped fronts spec §5, Task 6)', () => {
  it('a lipped drawer: the front\'s pins line names the lip and the rabbet; the side\'s tails line wears the lipped head', () => {
    const h = 6, tS = 0.5, tF = 0.75, iw = 12, id = 16;
    const fb = (i: string, name: string, z: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tF, position: [tS, 0, z] });
    const sd = (i: string, name: string, x: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 90, length: id + 2 * tF, width: h, thickness: tS, position: [x, 0, 0] });
    const doc0: SloydDocument = { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', id + tF), sd('l', 'Side left', 0), sd('r', 'Side right', iw + tS)] };
    const p = dovetailPlan(doc0, ['f', 'b', 'l', 'r'], { slope: 8, count: null, swap: false, joint: 'lipped' });
    if (typeof p === 'string') throw new Error(p);
    const doc = applyDovetails(doc0, p);
    const LH = 'Lipped half-blind dovetails — 4 tails, 1:8, pins 1/4" at the narrow end, 1/2" deep, at the length ';
    expect(rowOf(doc, 'Front').setup).toEqual(['min', 'max'].map((e) =>
      `${LH}${e} end; this part has the pins, their narrow ends behind a 1/4" lap on its thickness max face; a 1/4" lip past the joint, rabbeted 1/2" deep on its thickness min face at this end.`));
    const sides = rowOf(doc, 'Side left');
    expect(sides.setup).toEqual(['min', 'max'].map((e) => `${LH}${e} end; this part has the tails, each 1-3/16" wide at the end.`));
    expect(sides.benches).toHaveLength(1);
    expect(sides.benches![0]!.ends).toBe('both');
  });
});

describe('uneven corners on the cut list (uneven corners spec §5.1, Global Constraints; fu 485)', () => {
  // Hand-built entries on a 7" × 1/2" part, every number by hand (inv 23): H = 7 − margins; Te = (H − 5 × 1/4) / 4.
  const d: Dovetail = { id: 'd1', dim: 'length', end: 'max', role: 'tails', count: 4, slope: 8, pin: 0.25, depth: 0.75 };
  const e = (over: Partial<Dovetail>): Dovetail => ({ ...d, ...over });
  const b = (dv: Dovetail) => createBoard({ id: 'a', name: 'A', length: 18, width: 7, thickness: 0.5, dovetails: [dv] });
  const line = (dv: Dovetail) => dovetailLine(b(dv), dv, IMPERIAL);
  const AT = '3/4" deep, at the length max end; ';

  it('a tails entry: each margin form, before the final period; the tail width over the shared span', () => {
    // H = 6 (1/2 + 1/2 off, or 1 off): Te = 4.75 / 4 = 1-3/16".
    expect(line(e({ plainMin: 1 }))).toBe(`${HEAD}${AT}this part has the tails, each 1-3/16" wide at the end; 1" plain at its width min edge.`);
    expect(line(e({ plainMax: 1 }))).toBe(`${HEAD}${AT}this part has the tails, each 1-3/16" wide at the end; 1" plain at its width max edge.`);
    expect(line(e({ plainMin: 0.5, plainMax: 0.5 }))).toBe(
      `${HEAD}${AT}this part has the tails, each 1-3/16" wide at the end; 1/2" plain at its width min edge and 1/2" at its width max edge.`);
  });

  it('a pins entry, through, half-blind and lipped (Ends only): the margin clause after the pins clause', () => {
    const pins = e({ role: 'pins', outside: 'max' });
    expect(line({ ...pins, plainMax: 1 })).toBe(`${HEAD}${AT}this part has the pins, their narrow ends on its thickness max face; 1" plain at its width max edge.`);
    expect(line({ ...pins, lap: 0.25, plainMin: 0.5 })).toBe(
      `Half-blind dovetails — 4 tails, 1:8, pins 1/4" at the narrow end, ${AT}this part has the pins, their narrow ends behind a 1/4" lap on its thickness max face; 1/2" plain at its width min edge.`);
    expect(line({ ...pins, lap: 0.25, lip: 0.25, plainMin: 0.5, plainMax: 1 })).toBe(
      `Lipped half-blind dovetails — 4 tails, 1:8, pins 1/4" at the narrow end, ${AT}this part has the pins, their narrow ends behind a 1/4" lap on its thickness max face; `
      + 'a 1/4" lip past the joint, rabbeted 1/4" deep on its thickness min face at this end; 1/2" plain at its width min edge and 1" at its width max edge.');
  });

  it('an entry without margins reads exactly as before (no clause)', () => {
    expect(line(d)).toBe(`${HEAD}${AT}this part has the tails, each 1-7/16" wide at the end.`);
  });

  /** A drawer in `t` stock, the sides `h` tall, the Front `below` lower and `above` higher (on edge, width up world Y). */
  function unevenDrawer(units: Units, h: number, t: number, below: number, above: number): SloydDocument {
    const iw = 12, id = 16;
    const fb = (i: string, name: string, z: number, w: number, y: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 0, length: iw, width: w, thickness: t, position: [t, y, z] });
    const sd = (i: string, name: string, x: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 90, length: id + 2 * t, width: h, thickness: t, position: [x, 0, 0] });
    const doc0: SloydDocument = { ...createDocument('Drawer'), units, boards: [fb('f', 'Front', 0, h + below + above, -below), fb('b', 'Back', id + t, h, 0), sd('l', 'Side left', 0), sd('r', 'Side right', iw + t)] };
    const p = dovetailPlan(doc0, ['f', 'b', 'l', 'r'], { slope: 8, count: null, swap: false });
    if (typeof p === 'string') throw new Error(p);
    return applyDovetails(doc0, p);
  }

  it('a real drawer, the Front 1" taller above: its pins lines carry the clause; the sides\' and the Back\'s do not', () => {
    const doc = unevenDrawer(IMPERIAL, 6, 0.75, 0, 1);
    const front = rowOf(doc, 'Front').setup;
    expect(front).toHaveLength(2);
    for (const l of front) expect(l.endsWith('their narrow ends on its thickness max face; 1" plain at its width max edge.'), l).toBe(true);
    for (const n of ['Side left', 'Back']) for (const l of rowOf(doc, n).setup) expect(l, n).not.toContain('plain');
  });

  it('Review Focus 4, metric: sides 140 mm, a front 160 mm, 18 mm stock — the margin prints mm', () => {
    const mm = (x: number) => x / 25.4;
    const units: Units = { display: 'metric-mm', precision: 1 };
    const doc = unevenDrawer(units, mm(140), mm(18), 0, mm(20));
    for (const l of rowOf(doc, 'Front').setup) expect(l.endsWith('their narrow ends on its thickness max face; 20 mm plain at its width max edge.'), l).toBe(true);
    const both = unevenDrawer(units, mm(140), mm(18), mm(10), mm(10));
    for (const l of rowOf(both, 'Front').setup) expect(l.endsWith('; 10 mm plain at its width min edge and 10 mm at its width max edge.'), l).toBe(true);
    for (const l of rowOf(both, 'Side left').setup) expect(l).not.toContain('plain');
  });
});

/** fu 514 Task 3: the cut list's stale-dovetail warning. */
describe('the cut list warns of a dovetail that no longer fits (fu 514)', () => {
  const thinFront = (doc: SloydDocument): SloydDocument => ({ ...doc, boards: doc.boards.map((b) => (b.id === 'f' ? { ...b, thickness: 0.5 } : b)) });
  const WARNING = 'Dovetails out of date: Side left and Side right (at Front). Their lines and bench drawings below show the old depth — dovetail those corners again before cutting.';

  it('a fitting drawer has no dovetailMisfits key', () => {
    for (const joint of ['through', 'half-blind', 'lipped'] as const) {
      expect('dovetailMisfits' in buildCutList(flatDocument(dovetailedDrawer({ joint })))).toBe(false);
    }
    expect('dovetailMisfits' in buildCutList(flatDocument(drawer()))).toBe(false);
  });

  it('Front thinned: the warning names both sides at Front', () => {
    expect(buildCutList(flatDocument(thinFront(dovetailed()))).dovetailMisfits).toBe(WARNING);
  });

  it('Back thinned through Properties (the retry pairing, pastPartner): the group says to move Back first (fu 985)', () => {
    useStore.getState().replaceDocument(dovetailedDrawer({ joint: 'through' }));
    useStore.getState().updateBoard('b', { thickness: 0.5 });
    expect(buildCutList(flatDocument(useStore.getState().doc)).dovetailMisfits)
      .toBe(WARNING.replace('(at Front)', '(at Back — move Back to meet their ends first)'));
  });

  it('rows, setup lines and benches are unchanged by a misfit', () => {
    const r = rowOf(thinFront(dovetailed()), 'Side left');
    expect(r.setup!.join('\n')).toContain('3/4" deep');
    expect(r.benches!.length).toBe(rowOf(dovetailed(), 'Side left').benches!.length);
  });

  it('names come from the flat document: inside an assembly the path names are used', () => {
    const base = thinFront(dovetailed());
    const doc: SloydDocument = { ...createDocument('Asm'), boards: [],
      instances: [{ id: 'i1', name: 'Drawer', definition: 'd1', position: [0, 0, 0], rotation: 0 }],
      definitions: [{ id: 'd1', boards: base.boards, instances: [], hardware: [] }] };
    const text = buildCutList(flatDocument(doc)).dovetailMisfits!;
    const names = flatDocument(doc).boards.map((b) => b.name);
    expect(names).toContain('Drawer › Side left');
    expect(text).toContain('Drawer › Side left and Drawer › Side right (at Drawer › Front)');
  });

  it('dovetailMisfitWarning: groups by partner, joined like nameList', () => {
    expect(dovetailMisfitWarning([{ partner: 'Front', parts: ['A', 'B', 'C'], past: false }, { partner: 'Back', parts: ['D'], past: true }]))
      .toBe('Dovetails out of date: A, B and C (at Front), D (at Back — move Back to meet their ends first). Their lines and bench drawings below show the old depth — dovetail those corners again before cutting.');
  });

  it('the private joiner agrees with nameList for 0 to 4 names', () => {
    for (const n of [0, 1, 2, 3, 4]) {
      const names = ['A', 'B', 'C', 'D'].slice(0, n);
      expect(dovetailMisfitWarning([{ partner: 'P', parts: names, past: false }])).toContain(`date: ${nameList(names)} (at P)`);
    }
  });
});

describe('the warning keys on the world part (fu 514, linked parts)', () => {
  it('two drawers with linked sides: only the stale drawer\'s sides are named, each once', () => {
    const a = { ...dovetailedDrawer({ joint: 'through' }), boards: dovetailedDrawer({ joint: 'through' }).boards.map((b) => (b.id === 'f' ? { ...b, thickness: 0.5 } : b)) };
    const b = dovetailedDrawer({ joint: 'through' }).boards.map((x) => ({ ...x, id: `${x.id}2`, name: `${x.name} 2`, position: [x.position[0]! + 40, x.position[1]!, x.position[2]!] as [number, number, number] }));
    useStore.getState().replaceDocument({ ...a, boards: [...a.boards, ...b] });
    useStore.getState().linkBoards(['l', 'l2']);
    const text = buildCutList(flatDocument(useStore.getState().doc)).dovetailMisfits!;
    expect(text).toContain('Side left and Side right (at Front)');
    expect(text).not.toContain('Side left 2');
  });
});

/** fu 979: the cut list's orphaned-dovetail warning. */
describe('the cut list warns of a dovetail nothing meets (fu 979)', () => {
  it('a fitting drawer has no dovetailOrphans key', () => {
    for (const joint of ['through', 'half-blind', 'lipped'] as const) {
      expect('dovetailOrphans' in buildCutList(flatDocument(dovetailedDrawer({ joint })))).toBe(false);
    }
  });
  it('the Back deleted: names both sides, once each; rows and benches unchanged', () => {
    const fit = dovetailedDrawer({ joint: 'through' });
    const gone = { ...fit, boards: fit.boards.filter((b) => b.id !== 'b') };
    const l = buildCutList(flatDocument(gone));
    expect(l.dovetailOrphans).toBe('Dovetails with nothing to meet: Side left and Side right. The part each was cut to meet has been deleted, or one of the two has been moved; '
      + 'their lines and bench drawings below still show the joint — move them back together or remove the dovetail before cutting.');
    expect('dovetailMisfits' in l).toBe(false);
  });
});
