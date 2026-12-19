import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, flatDocument, migrateDocument } from './document';
import { applyBoxJoints, boxJointPlan, fingerSets } from './boxJoints';
import { coreSize, cutStock } from './banding';
import { cutSize, proudCutStock, proudEnds } from './proud';
import { proudLine } from './proudText';
import { coreNote } from './bandText';
import { dovetailBenches } from './dovetailBench';
import { buildCutList } from './cutlist';
import { labelsOf } from './labels';
import { buildPurchase, defaultShop } from './purchase';
import { IMPERIAL } from '../units/length';
import { useStore } from '../store/store';
import type { Board, Dovetail, FlatDocument, SloydDocument } from './types';

/*
 * Proud ends (fu 487/499, proud ends spec; inv 72, schema 77): `stock.proud`; each box-jointed or THROUGH-dovetailed end is CUT
 * that much long; the model never changes.
 */

const raw = (stock: unknown, version = CURRENT_VERSION) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, stock }));
const P = 1 / 16;

describe('schema 77: stock.proud', () => {
  it('a new project is off (0)', () => expect(createDocument('T').stock.proud).toBe(0));
  it('keeps a typed allowance, 0 and just under 1/4" included', () => {
    for (const p of [0, P, 0.125, 0.2499]) expect(migrateDocument(raw({ kerf: 0.125, glueWidth: 0.125, glueLength: 1, proud: p })).stock.proud).toBe(p);
  });
  it.each([-0.01, 0.25, 1, Number.NaN, '1/16', null, true])('a proud allowance of %j is defaulted to 0, never clamped', (p) => {
    expect(migrateDocument(raw({ kerf: 0.1, glueWidth: 0.25, glueLength: 2, proud: p })).stock).toEqual({ kerf: 0.1, glueWidth: 0.25, glueLength: 2, proud: 0 });
  });
  it('a v76 file (no allowance) loads off, its other stock kept', () => {
    expect(migrateDocument(raw({ kerf: 0.0625, glueWidth: 0.25, glueLength: 2 }, 76)).stock).toEqual({ kerf: 0.0625, glueWidth: 0.25, glueLength: 2, proud: 0 });
  });
  it('this build writes 77 and refuses 78', () => {
    expect(CURRENT_VERSION).toBe(77);
    expect(() => migrateDocument(raw({ kerf: 0.125 }, 78))).toThrow(/newer version of Sloyd/i);
  });
  it('setProud: one edit; refused outside [0, 1/4"), never clamped; a no-op when unchanged', () => {
    useStore.getState().replaceDocument(createDocument('T'));
    const s = () => useStore.getState();
    s().setProud(P);
    expect(s().doc.stock.proud).toBe(P);
    for (const bad of [-0.01, 0.25, 0.5, Number.NaN]) { s().setProud(bad); expect(s().doc.stock.proud).toBe(P); }
    s().undo();
    expect(s().doc.stock.proud).toBe(0);
    const before = s().doc;
    s().setProud(0);
    expect(s().doc).toBe(before);
  });
});

/** The even 4" drawer (boxJoints.corners.test.ts' `evenDrawer`): Front/Back 12" long between two 17" sides, 1/2" stock, planned. */
function drawer(proud = 0): SloydDocument {
  const t = 0.5;
  const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: 4, thickness: t, position: [t, 0, z] });
  const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 16 + 2 * t, width: 4, thickness: t, position: [x, 0, 0] });
  const base = createDocument('Drawer');
  const doc: SloydDocument = { ...base, stock: { ...base.stock, proud }, boards: [fb('f', 'Front', 0), fb('b', 'Back', 16 + t), side('l', 'Side left', 0), side('r', 'Side right', 12 + t)] };
  const plan = boxJointPlan(doc, ['f', 'b', 'l', 'r'], { width: 0.5, swap: false });
  if (typeof plan === 'string') throw new Error(`refused: ${plan}`);
  return applyBoxJoints(doc, plan);
}
const flat = (d: SloydDocument): FlatDocument => flatDocument(d);
const part = (d: FlatDocument, id: string): Board => d.boards.find((b) => b.id === id)!;

const dt = (o: Partial<Dovetail>): Dovetail => ({ id: 'd1', dim: 'length', end: 'max', role: 'tails', count: 3, slope: 8, pin: 0.25, depth: 0.75, ...o });
const plain = (o: Partial<Board> = {}) => createBoard({ id: 'p', name: 'P', length: 20, width: 6, thickness: 0.75, ...o });

describe('proudEnds: which ends are cut long', () => {
  it('a plain part has none', () => expect(proudEnds(plain())).toEqual([]));
  it('each finger set\'s end: fingers', () => {
    const d = flat(drawer());
    const front = part(d, 'f');
    expect(fingerSets(front).map((s) => `${s.dim} ${s.end}`)).toEqual(['length min', 'length max']);
    expect(proudEnds(front)).toEqual([{ dim: 'length', end: 'min', what: 'fingers' }, { dim: 'length', end: 'max', what: 'fingers' }]);
  });
  it('a through dovetail\'s end: tails or pins', () => {
    expect(proudEnds(plain({ dovetails: [dt({})] }))).toEqual([{ dim: 'length', end: 'max', what: 'tails' }]);
    expect(proudEnds(plain({ dovetails: [dt({ role: 'pins', end: 'min', outside: 'max' })] }))).toEqual([{ dim: 'length', end: 'min', what: 'pins' }]);
  });
  it('a half-blind or lipped dovetail\'s end is not proud (it stops in its sockets)', () => {
    expect(proudEnds(plain({ dovetails: [dt({ lap: 0.25 })] }))).toEqual([]);
    expect(proudEnds(plain({ dovetails: [dt({ role: 'pins', outside: 'max', lap: 0.25, lip: 0.375 })] }))).toEqual([]);
  });
  it('an end with a band on it is left flush; a band elsewhere does not matter', () => {
    const band = (across: 'length' | 'width', from: 'min' | 'max') => ({ side: { across, from }, type: 'band-iron-on' });
    expect(proudEnds(plain({ dovetails: [dt({})], bands: [band('length', 'max')] }))).toEqual([]);
    expect(proudEnds(plain({ dovetails: [dt({})], bands: [band('width', 'min')] }))).toEqual([{ dim: 'length', end: 'max', what: 'tails' }]);
  });
  it('both kinds on one part, in length min, length max, width min, width max order', () => {
    const b = plain({ dovetails: [dt({ id: 'a', dim: 'width', end: 'min' }), dt({ id: 'b', end: 'min', role: 'pins', outside: 'min' })] });
    expect(proudEnds(b).map((e) => `${e.dim} ${e.end} ${e.what}`)).toEqual(['length min pins', 'width min tails']);
  });
});

describe('cutSize and proudCutStock', () => {
  it('at 0 the core itself; the same array and part objects', () => {
    const d = flat(drawer());
    const front = part(d, 'f');
    expect(cutSize(front, d.bandTypes, 0)).toEqual(coreSize(front, d.bandTypes));
    const stock = proudCutStock(d);
    expect(stock).toEqual(cutStock(d));
    expect(stock[0]).toBe(d.boards[0]);
  });
  it('adds the allowance once per proud end on its dimension, exactly', () => {
    const d = flat(drawer(P));
    // The planner runs the Front and Back out to the sides' outside faces (13"); the sides stay 17".
    expect([part(d, 'f').length, part(d, 'l').length]).toEqual([13, 17]);
    expect(cutSize(part(d, 'f'), d.bandTypes, P)).toEqual({ length: 13 + 2 * P, width: 4, thickness: 0.5 });
    expect(cutSize(part(d, 'l'), d.bandTypes, P)).toEqual({ length: 17 + 2 * P, width: 4, thickness: 0.5 });
    const one = plain({ dovetails: [dt({ dim: 'width' })] });
    expect(cutSize(one, [], P)).toEqual({ length: 20, width: 6 + P, thickness: 0.75 });
  });
  it('proudCutStock lengthens the jointed parts and leaves a plain part the same object', () => {
    const base = flat(drawer(P));
    const d: FlatDocument = { ...base, boards: [...base.boards, plain()] };
    const stock = proudCutStock(d);
    expect(stock.slice(0, 4).map((b) => b.length)).toEqual([13 + 2 * P, 13 + 2 * P, 17 + 2 * P, 17 + 2 * P]);
    expect(stock[4]).toBe(d.boards[4]);
    expect(d.boards[0]!.length).toBe(13);   // the model is never changed
  });
});

describe('the cut list, Buying and labels read the cut size', () => {
  // At 0 the sheet is byte for byte as before: pinned by the rest of the suite (no expected cut list, Buying or label output changed
  // in this round) and the two identity renders' hashes (CutList.dovetailIdentity, CutList.splineIdentity). This one pins only that
  // an in-memory document with no `proud` key (one built before the loader ran) reads as off.
  it('a document with no allowance key reads as off', () => {
    const d = flat(drawer());
    const { proud: _p, ...rest } = d.stock;
    const without = { ...d, stock: rest } as unknown as FlatDocument;
    expect(JSON.stringify(buildCutList(d))).toBe(JSON.stringify(buildCutList(without)));
    expect(JSON.stringify(buildCutList(d))).not.toContain('Proud');
  });
  it('a proud drawer: rows at the cut length, the joint line at the depth to cut, one proud line', () => {
    const list = buildCutList(flat(drawer(P)));
    const rows = list.groups.flatMap((g) => g.rows);
    expect(rows.map((r) => r.dims).sort()).toEqual(['13-1/8" × 4"', '17-1/8" × 4"'].sort());
    const front = rows.find((r) => r.dims.startsWith('13'))!;
    const box = front.setup.filter((l) => l.startsWith('Box joint'));
    expect(box).toHaveLength(2);
    for (const l of box) expect(l).toContain('9/16" deep');
    expect(front.setup.filter((l) => l.startsWith('Proud'))).toEqual([
      'Proud 1/16": cut this part 1/16" over at each of the length min and max ends, so its fingers stand proud; sand or plane flush after glue-up. '
      + 'Every other mark on it is from the finished ends, 1/16" in from the cut ends; its drawings show the finished joint.',
    ]);
    // The proud line sits after the joint lines.
    expect(front.setup.findIndex((l) => l.startsWith('Proud'))).toBeGreaterThan(front.setup.map((l) => l.startsWith('Box joint')).lastIndexOf(true));
  });
  it('a through dovetail prints the depth to cut; a half-blind one is unchanged', () => {
    const doc = (lap?: number): FlatDocument => {
      const base = createDocument('D');
      const b = plain({ dovetails: [dt(lap === undefined ? {} : { lap })] });
      return { ...flatDocument({ ...base, boards: [b] }), stock: { ...base.stock, proud: P } };
    };
    const line = (d: FlatDocument) => buildCutList(d).groups[0]!.rows[0]!.setup.find((l) => l.includes('dovetails'))!;
    expect(line(doc())).toContain('13/16" deep');
    expect(line(doc(0.25))).toContain('3/4" deep');
  });
  it('Buying buys the cut length', () => {
    const buy = (d: FlatDocument) => JSON.stringify(buildPurchase(d, buildCutList(d), defaultShop()));
    expect(buy(flat(drawer(P)))).toContain('"w":17.125');
    expect(buy(flat(drawer()))).toContain('"w":17,');
  });
  it('labels say the finished size when the part is cut proud', () => {
    const d = flat(drawer(P));
    const labels = labelsOf(d, buildCutList(d));
    const front = labels.find((l) => 'name' in l && l.name === 'Front') as { size: string; finished?: string | null };
    expect([front.size, front.finished]).toEqual(['13-1/8" × 4" × 1/2"', 'Finished 13" × 4"']);
    const d0 = flat(drawer());
    expect(JSON.stringify(labelsOf(d0, buildCutList(d0)))).not.toContain('Finished');
  });
});

describe('the drawings that print what is cut (final review)', () => {
  const band = { side: { across: 'width' as const, from: 'min' as const }, type: 'm' };
  const maple = { id: 'm', name: 'Maple edging', kind: 'solid' as const, thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
  it('coreNote: a banded part cut proud prints the cut size, as its row does; band-free, no note at all', () => {
    const types = [...createDocument('T').bandTypes, maple];
    const b = plain({ dovetails: [dt({})], bands: [band] });
    const core = coreSize(b, types);
    expect(core.width).toBeLessThan(6);
    expect(coreNote(b, types, IMPERIAL, P)).toContain(`cut 20-1/16" × `);
    expect(coreNote(b, types, IMPERIAL)).toContain(`cut 20" × `);
    expect(coreNote(plain({ dovetails: [dt({})] }), types, IMPERIAL, P)).toBeNull();
  });
  it('the dovetail bench stays the finished joint on a proud row (its baseline a mark from the finished end): the same drawing', () => {
    // Deepening the bench's dovetail would move every tail outline (the slope over a deeper baseline, the pin fixed at the end):
    // measured 2026-12-19, 40 values moved. The cut list must call it exactly as before, with the stored dovetail.
    const d = flat(drawer(P));
    const tails = { ...plain({ dovetails: [dt({})] }) };
    const withProud: FlatDocument = { ...d, boards: [tails] };
    const row = buildCutList(withProud).groups[0]!.rows[0]!;
    expect(JSON.stringify(row.benches)).toBe(JSON.stringify(dovetailBenches(tails, IMPERIAL)));
    expect(JSON.stringify(row.benches)).toContain('baseline 3/4');
  });
});

describe('proudLine', () => {
  it('one end, one kind', () => {
    expect(proudLine([{ dim: 'width', end: 'max', what: 'tails' }], 0.125, IMPERIAL))
      .toBe('Proud 1/8": cut this part 1/8" over at the width max end, so its tails stand proud; sand or plane flush after glue-up. '
        + 'Every other mark on it is from the finished end, 1/8" in from the cut end; its drawings show the finished joint.');
  });
  it('two dimensions, two kinds', () => {
    expect(proudLine([{ dim: 'length', end: 'min', what: 'pins' }, { dim: 'width', end: 'min', what: 'fingers' }], P, IMPERIAL))
      .toContain('1/16" over at each of the length min end and the width min end, so its pins and fingers stand proud');
  });
});
