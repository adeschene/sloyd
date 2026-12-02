import { describe, expect, it } from 'vitest';
import type { Board, Mortise, SloydDocument } from './types';
import { BUILT_IN_MATERIAL_IDS, createBoard } from './document';
import { chooseFace } from './lean';
import { flatDocument, worldParts } from './tree';
import { insertItems } from './treeOps';
import { mortisesOf } from './mortises';
import { looseTenonJoints, looseTenonOf } from './looseTenons';
import { applyLooseTenons, looseTenonPlan } from './looseTenonPlan';
import { looseLeaning } from './looseTenonText';
import { apronOf, apronPlan, type ApronPlan, type FoundApron } from './aprons';
import { APRON_SIZE_POSITIVE, apronLooseLinked, apronReadout } from './apronText';
import { formatLength } from '../units/length';
import { dominoName } from './looseTenonText';
import { applyApronPlan, linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { addLooseApron, handLooseTableDocument, LOOSE_TABLE, turnedLinkedTableDocument } from './apronLooseFixture';

const table = () => linkedTableDocument(false);
const named = (doc: SloydDocument, name: string) => worldParts(doc).find((b) => b.name === name)!;
const plan = (doc: SloydDocument, a: string, b: string, o = {}) => apronPlan(doc, pairNamed(doc, a, b), { ...LOOSE_TABLE, ...o });
const planned = (doc: SloydDocument, a: string, b: string, o = {}): ApronPlan => {
  const p = plan(doc, a, b, o);
  if (typeof p === 'string') throw new Error(p);
  return p;
};
/** Two mortise lists alike but for ids: flags exact, numbers to 1e-9. */
const sameButIds = (x: readonly Mortise[], y: readonly Mortise[]) => {
  expect(x.length).toBe(y.length);
  x.forEach((m, i) => {
    const n = y[i]!;
    for (const k of Object.keys({ ...m, ...n }) as (keyof Mortise)[]) {
      if (k === 'id') continue;
      const a = m[k];
      const b = n[k];
      if (typeof a === 'number' && typeof b === 'number') expect(Math.abs(a - b)).toBeLessThanOrEqual(1e-9);
      else expect(a).toEqual(b);
    }
  });
};
const jointsOf = (doc: SloydDocument) => {
  const flat = flatDocument(doc);
  return looseTenonJoints(flat).map((j) => [flat.boards[j.a]!.name, flat.boards[j.b]!.name].sort().join(' + ')).sort();
};

describe('Add apron, Loose tenon (apron loose tenon spec §5)', () => {
  it('adds a shop-made loose apron between Front left and Front right', () => {
    const t = table();
    const p = planned(t, 'Front left', 'Front right');
    expect(p.apron.posture).toBe('on-edge');
    expect(p.apron.length).toBe(27);
    expect(p.apron.holes).toEqual([]);
    expect(p.apron.angleCuts).toEqual([]);
    const ms = mortisesOf(p.apron);
    expect(ms.map((m) => [m.face, m.from]).sort()).toEqual([['length', 'max'], ['length', 'min']]);
    for (const l of p.legs) expect(l.mortises).toHaveLength(1);
    expect(p.legs).toHaveLength(2);
    const d = applyApronPlan(t, p);
    expect(jointsOf(d)).toEqual(['Apron + Front left', 'Apron + Front right']);
  });

  it('goes through THE planner: the same mortises Loose tenon the joints cuts on a hand-placed plain apron', () => {
    const t = table();
    const p = planned(t, 'Front left', 'Front right');
    const plain: Board = { ...p.apron, mortises: undefined };
    delete (plain as Partial<Board>).mortises;
    const doc = insertItems(t, null, { boards: [plain] });
    const lp = looseTenonPlan(doc, [plain.id, ...pairNamed(doc, 'Front left', 'Front right')],
      { thickness: null, width: null, depth: null, count: null, domino: null, material: null, rows: null, ends: null });
    if (typeof lp === 'string') throw new Error(lp);
    const by = applyLooseTenons(doc, lp);
    sameButIds(mortisesOf(named(by, 'Apron')), mortisesOf(p.apron));
    for (const l of p.legs) sameButIds(mortisesOf(worldParts(by).find((b) => b.id === l.id)!), l.mortises!);
  });

  it('the Auto size on a 3/4" x 3" apron is one 1/4" x 2" tenon per end', () => {
    const d = addLooseApron(table(), 'Front left', 'Front right');
    const flat = flatDocument(d);
    const js = looseTenonJoints(flat);
    expect(js).toHaveLength(2);
    for (const j of js) {
      expect(j.pairs).toHaveLength(1);
      const t = looseTenonOf(flat, j, 0);
      expect(t.thickness).toBe(1 / 4);
      expect(t.width).toBe(2);
    }
  });

  it('a Domino apron marks both halves and adds one type; a second of the same size adds none', () => {
    const p = planned(table(), 'Front left', 'Front right', { domino: '5x30' });
    for (const m of [...mortisesOf(p.apron), ...p.legs.flatMap((l) => l.mortises!)]) expect(m.domino).toBe('5x30');
    expect(p.newTypes).toHaveLength(1);
    expect(p.newTypes![0]!.domino).toBe('5x30');
    const d = addLooseApron(table(), 'Front left', 'Front right', { domino: '5x30' });
    const q = planned(d, 'Back left', 'Back right', { domino: '5x30' });
    expect(q.newTypes ?? []).toEqual([]);
  });

  it('a picked material and round ends reach both halves', () => {
    const leg = named(table(), 'Front left');
    const material = [...BUILT_IN_MATERIAL_IDS].find((m) => m !== leg.material)!;
    const p = planned(table(), 'Front left', 'Front right', { material, ends: 'round' });
    const all = [...mortisesOf(p.apron), ...p.legs.flatMap((l) => l.mortises!)];
    expect(all).toHaveLength(4);
    for (const m of all) { expect(m.material).toBe(material); expect(m.ends).toBe('round'); }
  });

  it('a second apron at the same corner leg leaves the first one\'s pair alone and is shortened to clear it (Ruling T1-a)', () => {
    const d1 = addLooseApron(table(), 'Front left', 'Front right');
    const first = mortisesOf(named(d1, 'Front left'))[0]!;
    const d2 = addLooseApron(d1, 'Front left', 'Back left');
    const ms = mortisesOf(named(d2, 'Front left'));
    expect(ms).toHaveLength(2);
    expect(ms[0]).toBe(first);
    expect(first.depth).toBe(1 + 1 / 16);
    // The side mortise enters the 1-1/2" leg's other face, centred: the front mortise's prism is 5/8" in from that face, so the
    // new one stops at floorGrid(5/8 − 1/16 − TOUCH) = 1/2" plus the clearance (never a value the planner produced for itself).
    expect(ms[1]!.depth).toBe(1 / 2 + 1 / 16);
    expect(jointsOf(d2)).toHaveLength(4);
  });

  it('all four aprons of the table, one at a time', () => {
    let d = addLooseApron(table(), 'Front left', 'Front right');
    d = addLooseApron(d, 'Back left', 'Back right');
    d = addLooseApron(d, 'Front left', 'Back left');
    d = addLooseApron(d, 'Front right', 'Back right');
    expect(jointsOf(d)).toHaveLength(8);
  });

  it('linked legs refuse in the apron\'s words, turned or not (Ruling T1-b)', () => {
    expect(plan(turnedLinkedTableDocument(), 'Front left', 'Front right')).toBe(apronLooseLinked('Front left'));
    expect(plan(linkedTableDocument(true), 'Front left', 'Front right')).toBe(apronLooseLinked('Front left'));
  });

  describe('refusals, in order (spec §5.2)', () => {
    it('a non-positive size', () => {
      expect(plan(table(), 'Front left', 'Front right', { top: 0 })).toBe(APRON_SIZE_POSITIVE);
    });
    it('a leaning leg, in the loose planner\'s words', () => {
      const t = table();
      const leaning = { ...t, boards: t.boards.map((b) => (b.name === 'Front left'
        ? { ...b, lean: { x: 0.1, z: 0, face: chooseFace(createBoard({ posture: 'upright' }), 0.1, 0) } } : b)) };
      expect(plan(leaning, 'Front left', 'Front right')).toBe(looseLeaning('Front left'));
    });
    it('the frame\'s own refusal (not square)', () => {
      const t = table();
      const r = plan(t, 'Front left', 'Back right');
      expect(typeof r).toBe('string');
      expect(r).toBe(apronPlan(t, pairNamed(t, 'Front left', 'Back right'),
        { top: 28, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 1, apronDepth: 1 }));
    });
    it('a joint the planner skips refuses the whole Add, naming a leg', () => {
      const r = plan(table(), 'Front left', 'Front right', { thickness: 0.3 });
      expect(r).toMatch(/^Can't loose-tenon (Apron – Front left|Front left – Apron): the joint is too thin/);
    });
  });
});

/** `apronOf` on the named part of `doc`, with the document (a loose end needs it). */
const foundIn = (doc: SloydDocument, name: string): FoundApron | null => apronOf(worldParts(doc), named(doc, name), doc.bandTypes, doc);
const moved = (doc: SloydDocument, name: string, dx: number, dz = 0): SloydDocument =>
  ({ ...doc, boards: doc.boards.map((b) => (b.name === name ? { ...b, position: [b.position[0] + dx, b.position[1], b.position[2] + dz] as Board['position'] } : b)) });

describe('apronOf: a loose apron (apron loose tenon spec §6.1)', () => {
  it('finds a loose apron, legs min end first, seated', () => {
    const d = addLooseApron(table(), 'Front left', 'Front right');
    const f = foundIn(d, 'Apron')!;
    expect(f.joint).toBe('loose');
    expect(f.legs.map((l) => l.name)).toEqual(['Front left', 'Front right']);
    expect(f.seated).toBe(true);
    expect(f.top).toBe(28);
    expect(f.offset).toBe(0);
    if (f.joint !== 'loose') return;
    for (const e of f.looseEnds) {
      expect(e).toMatchObject({ thickness: 1 / 4, width: 2, count: 1, domino: null, round: false });
    }
  });
  it('finds a hand-made loose apron (spec §6.4)', () => {
    const f = foundIn(handLooseTableDocument(), 'Rail')!;
    expect(f?.joint).toBe('loose');
    expect(f.seated).toBe(true);
  });
  it('stale after a leg moves: still found, both legs, not seated', () => {
    const d = moved(addLooseApron(table(), 'Front left', 'Front right'), 'Front right', 0.5);
    const f = foundIn(d, 'Apron')!;
    expect(f.joint).toBe('loose');
    expect(f.seated).toBe(false);
    expect(f.legs.map((l) => l.name)).toEqual(['Front left', 'Front right']);
  });
  it('mixed ends are a plain part', () => {
    const d = addLooseApron(table(), 'Front left', 'Front right');
    const a = named(d, 'Apron');
    const oneEnd = { ...a, mortises: mortisesOf(a).filter((m) => m.from === 'min') };
    expect(apronOf(worldParts(d), oneEnd, d.bandTypes, d)).toBeNull();
  });
  it('a loose end without the document is a programming error, never a silent plain part', () => {
    const d = addLooseApron(table(), 'Front left', 'Front right');
    expect(() => apronOf(worldParts(d), named(d, 'Apron'), d.bandTypes)).toThrow(/document/);
  });
});

describe('the loose readout (apron loose tenon spec §6.2)', () => {
  const read = (d: SloydDocument) => {
    const f = foundIn(d, 'Apron')!;
    return apronReadout('Front left', 'Front right', f, d.units);
  };
  const lengthOf = (d: SloydDocument) => {
    const flat = flatDocument(d);
    return formatLength(looseTenonOf(flat, looseTenonJoints(flat)[0]!, 0).length, d.units);
  };
  it('shop-made', () => {
    const d = addLooseApron(table(), 'Front left', 'Front right');
    expect(read(d)).toBe(`Between Front left and Front right, top at 28" · loose tenons 1/4" × 2" × ${lengthOf(d)} at each end`);
  });
  it('a Domino', () => {
    const d = addLooseApron(table(), 'Front left', 'Front right', { domino: '5x30' });
    expect(read(d)).toBe(`Between Front left and Front right, top at 28" · ${dominoName('5x30')} at each end`);
  });
  it('round-ended shop-made', () => {
    const d = addLooseApron(table(), 'Front left', 'Front right', { ends: 'round' });
    expect(read(d)).toBe(`Between Front left and Front right, top at 28" · round-ended loose tenons 1/4" × 2" × ${lengthOf(d)} at each end`);
  });
  it('a count of two', () => {
    const d = addLooseApron(table(), 'Front left', 'Front right', { width: 9 });
    const f = foundIn(d, 'Apron')!;
    if (f.joint !== 'loose') throw new Error('not loose');
    expect(f.looseEnds[0].count).toBe(2);
    expect(read(d)).toMatch(/ · 2 loose tenons 1\/4" × [^ ]+" × [^ ]+ at each end$/);
  });
});
