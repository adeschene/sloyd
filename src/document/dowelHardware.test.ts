import { describe, expect, it, vi } from 'vitest';
import * as tree from './tree';
import * as dowelJointsModule from './dowelJoints';
import { CURRENT_VERSION, createDocument, migrateDocument } from './document';
import type { Board, HardwareType, SloydDocument } from './types';
import { apronPlan } from './aprons';
import { applyApronPlan, linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { hardwareTotals, hardwareUsedBy, newDowelType } from './hardware';
import { DOWEL_JOINTS_HOLDER, dowelTypeName } from './dowelText';
import { dowelJoints, dowelPairings } from './dowelJoints';
import { applyDowels, dowelPlan } from './dowelledMiters';
import { rail, stile } from './splineFixtures';
import { flatDocument, worldParts } from './tree';
import { sameHardwareType } from './hardwareModel';

/*
 * Dowels as hardware (fu 677, dowel hardware spec §2, §3; the user's ruling: mark by diameter). The marker loads (schema 52), the
 * derived `Dowel joints` line counts one dowel per PAIR (a single-dowel end too), the planners that make pairs add the marked type
 * in the same write, and the delete gate reads stored rows of the diameter.
 */

const D = { top: 28, width: 4, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 5 / 8, apronDepth: 1 };
const addApron = (doc: SloydDocument, a = 'Front left', b = 'Front right', o = D) => {
  const p = apronPlan(doc, pairNamed(doc, a, b), o);
  if (typeof p === 'string') throw new Error(p);
  return { plan: p, doc: applyApronPlan(doc, p) };
};
const dowelLine = (doc: SloydDocument) => hardwareTotals(doc).find((t) => t.type.dowel !== undefined);

describe('schema 52: the HardwareType.dowel marker (fu 677)', () => {
  const raw = (list: object[], version = 52) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, hardwareTypes: list }));
  const type = (over: object = {}) => ({ id: 't1', name: '3/8" dowels', packSize: 100, pricePerPack: null, ...over });
  it('this build writes 60', () => expect(CURRENT_VERSION).toBe(91));
  it('keeps a diameter, the first type per diameter (to 1e-9) only', () => {
    const got = migrateDocument(raw([type({ dowel: 0.375 }), type({ id: 't2', dowel: 0.375 + 1e-12 }), type({ id: 't3', dowel: 0.25 })])).hardwareTypes;
    expect(got.map((t) => t.dowel)).toEqual([0.375, undefined, 0.25]);
    expect('dowel' in got[1]!).toBe(false);
  });
  it.each([0, -0.25, Number.NaN, '3/8', null, true])('a marker of %j is dropped, the type kept', (d) => {
    const got = migrateDocument(raw([type({ dowel: d })])).hardwareTypes;
    expect(got).toHaveLength(1);
    expect('dowel' in got[0]!).toBe(false);
  });
  it('a v51 file loads with no marker anywhere', () => {
    expect(JSON.stringify(migrateDocument(raw([type()], 51)))).not.toContain('dowel"');
  });
});

describe('the Dowel joints line (fu 677)', () => {
  it('Add apron adds `3/8" dowels`, marked 3/8", pack 100, no price, and the line counts one dowel per pair', () => {
    const { plan, doc } = addApron(linkedTableDocument(false));
    expect(plan.newTypes).toHaveLength(1);
    expect(plan.newTypes![0]).toMatchObject({ name: '3/8" dowels', packSize: 100, pricePerPack: null, dowel: 0.375 });
    const line = dowelLine(doc)!;
    expect(line.total).toBe(4);
    expect(line.uses).toEqual([{ holder: DOWEL_JOINTS_HOLDER, each: 4, times: 1, fromHoles: 0 }]);
  });

  it('ONE dowel per end: no dowel JOINT, yet both pairs are counted (never a silent undercount)', () => {
    const { doc } = addApron(linkedTableDocument(false), 'Front left', 'Front right', { ...D, dowels: 1 });
    expect(dowelJoints(flatDocument(doc))).toEqual([]);
    expect(dowelPairings(flatDocument(doc))).toHaveLength(2);
    expect(dowelLine(doc)!.total).toBe(2);
  });

  it('a second apron reuses the marked type; the line counts both', () => {
    const one = addApron(linkedTableDocument(false)).doc;
    const two = addApron(one, 'Back left', 'Back right');
    expect(two.plan.newTypes).toBeUndefined();
    expect(two.doc.hardwareTypes.filter((t) => t.dowel !== undefined)).toHaveLength(1);
    expect(dowelLine(two.doc)!.total).toBe(8);
  });

  it('Fit (a keep) never adds a type', () => {
    const doc = linkedTableDocument(false);
    const p = apronPlan(doc, pairNamed(doc, 'Front left', 'Front right'), D, { offset: 0, stagger: 0 });
    if (typeof p === 'string') throw new Error(p);
    expect(p.newTypes).toBeUndefined();
  });

  it('the gate: with no marked type there is no dowel line; another diameter\'s type counts nothing', () => {
    const { doc } = addApron(linkedTableDocument(false));
    const unmarked = { ...doc, hardwareTypes: doc.hardwareTypes.map(({ dowel: _, ...t }) => t) };
    expect(hardwareTotals(unmarked)).toEqual([]);
    const other = { ...doc, hardwareTypes: doc.hardwareTypes.map((t) => (t.dowel !== undefined ? { ...t, dowel: 0.25 } : t)) };
    expect(hardwareTotals(other)).toEqual([]);
  });

  it('in use while a single, blind, headless row of its diameter is stored; free once the rows go', () => {
    const { doc } = addApron(linkedTableDocument(false));
    const t = doc.hardwareTypes.find((x) => x.dowel !== undefined)!;
    expect(hardwareUsedBy(doc, t.id)).toBe(1);
    const bare = { ...doc, boards: (doc.boards as Board[]).map((b) => ({ ...b, holes: [] })), shapes: doc.shapes.map((s) => ({ ...s, holes: [] })) };
    expect(hardwareUsedBy(bare as SloydDocument, t.id)).toBe(0);
  });

  it('in use: a THROUGH row, a two-hole row or a headed row of the diameter does not count (only a dowel row can be one)', () => {
    const { doc } = addApron(linkedTableDocument(false));
    const t = doc.hardwareTypes.find((x) => x.dowel !== undefined)!;
    const swap = (f: (r: Board['holes'][number]) => Board['holes'][number]) => ({
      ...doc, boards: (doc.boards as Board[]).map((b) => ({ ...b, holes: b.holes.map(f) })), shapes: doc.shapes.map((x) => ({ ...x, holes: x.holes.map(f) })),
    }) as SloydDocument;
    expect(hardwareUsedBy(swap((r) => ({ ...r, depth: 'through' })), t.id)).toBe(0);
    expect(hardwareUsedBy(swap((r) => ({ ...r, count: 2, pitch: 1 })), t.id)).toBe(0);
    expect(hardwareUsedBy(swap((r) => ({ ...r, head: 'counterbore' as const })), t.id)).toBe(0);
    expect(hardwareUsedBy(swap((r) => r), t.id)).toBe(1);
  });

  it('the gate: with no marked dowel type, neither flatDocument nor dowelPairings is called', () => {
    const { doc } = addApron(linkedTableDocument(false));
    const unmarked = { ...doc, hardwareTypes: doc.hardwareTypes.map(({ dowel: _, ...t }) => t) };
    const flat = vi.spyOn(tree, 'flatDocument');
    const pairs = vi.spyOn(dowelJointsModule, 'dowelPairings');
    hardwareTotals(unmarked);
    expect(flat).not.toHaveBeenCalled();
    expect(pairs).not.toHaveBeenCalled();
    hardwareTotals({ ...doc });   // control: a marked type does call them
    expect(flat).toHaveBeenCalled();
    expect(pairs).toHaveBeenCalled();
    flat.mockRestore(); pairs.mockRestore();
  });

  it('newDowelType: null when a type is marked with the diameter (to 1e-9); else a fresh name through uniqueName', () => {
    const doc = createDocument('T');
    const taken: HardwareType = { id: 'x', name: '3/8" dowels', packSize: 50, pricePerPack: 4 };
    const t = newDowelType({ ...doc, hardwareTypes: [taken] }, 0.375)!;
    expect(t.name).not.toBe('3/8" dowels');
    expect(t.dowel).toBe(0.375);
    expect(newDowelType({ ...doc, hardwareTypes: [{ ...taken, dowel: 0.375 + 1e-12 }] }, 0.375)).toBeNull();
    expect(dowelTypeName(0.375, doc.units)).toBe('3/8" dowels');
  });

  it('sameHardwareType reads the marker', () => {
    const t: HardwareType = { id: 'x', name: 'n', packSize: 1, pricePerPack: null, dowel: 0.375 };
    expect(sameHardwareType(t, { ...t })).toBe(true);
    expect(sameHardwareType(t, { ...t, dowel: 0.25 })).toBe(false);
  });
});

describe('Dowel the miters adds the marked type (fu 677)', () => {
  const frame = [stile('L', 'Left', 0, -1, { width: 2 }), stile('R', 'Right', 10, 1, { width: 2 }), rail('T', 'Top', true, { width: 2 }), rail('B', 'Bottom', false, { width: 2 })];
  const doc = { ...createDocument('Frame'), boards: frame } as SloydDocument;
  it('one type for the diameter the plan bores, in the same write, counted per pair', () => {
    const p = dowelPlan(doc, worldParts(doc).map((b) => b.id), { count: 2, diameter: null, depth: null });
    if (typeof p === 'string') throw new Error(p);
    expect(p.newTypes.map((t) => t.dowel)).toEqual([p.d]);
    const after = applyDowels(doc, p);
    expect(after.hardwareTypes).toEqual(p.newTypes);
    expect(dowelLine(after)!.total).toBe(8);
    const again = dowelPlan({ ...doc, hardwareTypes: after.hardwareTypes }, worldParts(doc).map((b) => b.id), { count: 2, diameter: null, depth: null });
    expect(typeof again === 'string' ? again : again.newTypes).toEqual([]);
  });
});
