import { describe, expect, it } from 'vitest';
import type { Board, Mortise, SloydDocument } from './types';
import { BUILT_IN_MATERIAL_IDS, createBoard } from './document';
import { chooseFace } from './lean';
import { displayNames, flatDocument, worldParts } from './tree';
import { insertItems } from './treeOps';
import { mortiseFaults, mortiseFrame, mortisesOf } from './mortises';
import { toWorld } from './snapPoints';
import { TOUCH } from './checkTolerances';
import { dominoOf, looseTenonJoints, looseTenonOf } from './looseTenons';
import { applyLooseTenons, looseTenonPlan } from './looseTenonPlan';
import { looseLeaning } from './looseTenonText';
import { apronOf, apronPlan, apronRefitPlan, type ApronPlan, type ApronRefitPlan, type FoundApron } from './aprons';
import { mapWorld, storageKey } from './treeEdit';
import { linkByRole } from './roleLinks';
import { withMortises } from './mortises';
import { apronClosureDisagrees, apronLooseInUse, apronLooseDifferentMortise, apronLooseLinkedMeet, apronMortiseLinkNote, APRON_JOINTS, APRON_SIZE_POSITIVE, apronAmbiguousMortise, apronLooseNoJoint, apronMirrored, apronLooseSkipped, apronLooseUnpaired, apronReadout } from './apronText';
import { formatLength } from '../units/length';
import { dominoName } from './looseTenonText';
import { applyApronPlan, linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { addLooseApron, handLooseTableDocument, LOOSE_TABLE, pairLinkedTableDocument, placedOnceTableDocument, placedTwiceTableDocument, quarterTurnedLinkedTableDocument, turnedLinkedTableDocument } from './apronLooseFixture';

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
    expect(read(d)).toBe(`Between Front left and Front right, top at 28" · round-edged loose tenons 1/4" × 2" × ${lengthOf(d)} at each end`);
  });
  it('a count of two', () => {
    const d = addLooseApron(table(), 'Front left', 'Front right', { width: 9 });
    const f = foundIn(d, 'Apron')!;
    if (f.joint !== 'loose') throw new Error('not loose');
    expect(f.looseEnds[0].count).toBe(2);
    expect(read(d)).toMatch(/ · 2 loose tenons 1\/4" × [^ ]+" × [^ ]+ at each end$/);
  });
});

/** A refit plan applied as the store's `fitApron` writes it: each apron patch, then each leg's full mortise list. */
function applyRefit(doc: SloydDocument, p: ApronRefitPlan): SloydDocument {
  const patch = new Map(p.aprons.map((a) => [a.id, a.patch]));
  const legs = new Map(p.legs.map((l) => [l.id, l]));
  return mapWorld(doc, (w) => w.map((b) => {
    const q = patch.get(b.id);
    const l = legs.get(b.id);
    let x = q ? { ...b, ...q } : b;
    if (l) x = l.mortises ? withMortises({ ...x, holes: l.holes }, l.mortises) : { ...x, holes: l.holes };
    return x;
  }));
}
const fit = (doc: SloydDocument, name = 'Apron') => apronRefitPlan(doc, named(doc, name).id);
const fitted = (doc: SloydDocument, name = 'Apron') => {
  const p = fit(doc, name);
  if (typeof p === 'string') throw new Error(p);
  return applyRefit(doc, p);
};

describe('Fit the apron again: a loose apron (apron loose tenon spec §7)', () => {
  it('a fitted apron writes nothing', () => {
    const d = addLooseApron(table(), 'Front left', 'Front right');
    const p = fit(d);
    if (typeof p === 'string') throw new Error(p);
    const a = named(d, 'Apron');
    for (const q of p.aprons) {
      expect(q.patch.length).toBe(a.length);
      expect(q.patch.position).toEqual(a.position);
    }
    for (const l of p.legs) {
      if (!l.mortises) continue;
      const leg = worldParts(d).find((b) => b.id === l.id)!;
      l.mortises.forEach((m, i) => expect(m).toBe(mortisesOf(leg)[i]));
    }
  });

  it('legs moved apart: the apron mortises kept, the leg mortise moved in place, paired again', () => {
    const d0 = addLooseApron(table(), 'Front left', 'Front right');
    const d = moved(d0, 'Front right', 0.5);
    expect(foundIn(d, 'Apron')!.seated).toBe(false);
    const was = mortisesOf(named(d, 'Front right'))[0]!;
    const own = mortisesOf(named(d, 'Apron'));
    const keptLeft = mortisesOf(named(d, 'Front left'))[0]!;
    const f = fitted(d);
    expect(named(f, 'Apron').length).toBe(27.5);
    mortisesOf(named(f, 'Apron')).forEach((m, i) => expect(m).toBe(own[i]));
    const now = mortisesOf(named(f, 'Front right'))[0]!;
    expect(now.id).toBe(was.id);
    for (const k of ['face', 'from', 'along', 'alongFrom', 'acrossFrom', 'long', 'short', 'depth'] as const) expect(now[k]).toEqual(was[k]);
    expect(mortisesOf(named(f, 'Front left'))[0]).toBe(keptLeft);
    expect(foundIn(f, 'Apron')!.seated).toBe(true);
  });

  it('a Domino and a picked material survive Fit', () => {
    const leg = named(table(), 'Front left');
    const material = [...BUILT_IN_MATERIAL_IDS].find((m) => m !== leg.material)!;
    const d = moved(addLooseApron(table(), 'Front left', 'Front right', { domino: '5x30', material }), 'Front right', 0.5);
    const f = fitted(d);
    const m = mortisesOf(named(f, 'Front right'))[0]!;
    expect(m.domino).toBe('5x30');
    expect(m.material).toBe(material);
    expect(foundIn(f, 'Apron')!.seated).toBe(true);
  });

  it('a neighbour\'s pair is never taken: the side apron keeps its pair through the front apron\'s Fit', () => {
    let d = addLooseApron(table(), 'Front left', 'Front right');
    d = addLooseApron(d, 'Front left', 'Back left');
    const sideLeg = mortisesOf(named(d, 'Front left'))[1]!;
    d = moved(d, 'Front right', 0.5);
    const f = fitted(d, 'Apron');
    expect(mortisesOf(named(f, 'Front left'))[1]).toBe(sideLeg);
    expect(foundIn(f, 'Apron')!.seated).toBe(true);
    expect(foundIn(f, 'Apron (1)')!.seated).toBe(true);
  });

  it('a same-face neighbour still paired is never taken: a missing mortise is cut fresh beside it', () => {
    // Two loose aprons into the same faces of Front left and Front right, one high (top 28) and one low (top 12).
    let d = addLooseApron(table(), 'Front left', 'Front right');
    d = addLooseApron(d, 'Front left', 'Front right', { top: 12 });
    const fr = named(d, 'Front right');
    const [high, low] = mortisesOf(fr);
    d = mapWorld(d, (w) => w.map((b) => (b.id === fr.id ? withMortises(b, [low!]) : b)));
    expect(foundIn(d, 'Apron')!.seated).toBe(false);
    const f = fitted(d, 'Apron');
    const ms = mortisesOf(named(f, 'Front right'));
    expect(ms[0]).toBe(low);
    expect(ms).toHaveLength(2);
    expect(ms[1]!.station).toBe(high!.station);
    expect(foundIn(f, 'Apron')!.seated).toBe(true);
    expect(foundIn(f, 'Apron (1)')!.seated).toBe(true);
  });

  it('two equally near candidates refuse', () => {
    const d0 = addLooseApron(table(), 'Front left', 'Front right');
    const fr = named(d0, 'Front right');
    const dup = { ...mortisesOf(fr)[0]!, id: 'dup' };
    const d1 = mapWorld(d0, (w) => w.map((b) => (b.id === fr.id ? withMortises(b, [...mortisesOf(b), dup]) : b)));
    expect(fit(moved(d1, 'Front right', 0.5))).toBe(apronAmbiguousMortise('Front right'));
  });

  it('a leg that can\'t take the moved mortise refuses and writes nothing', () => {
    const d0 = addLooseApron(table(), 'Front left', 'Front right');
    // Front right made 1" across the run (its inside face moved 1/2" out): the kept 1-1/16" mortise would break out of its far face.
    const d = { ...d0, boards: d0.boards.map((b) => (b.name === 'Front right'
      ? { ...b, width: 1, position: [b.position[0] + 0.5, b.position[1], b.position[2]] as Board['position'] } : b)) };
    const r = fit(d);
    expect(typeof r).toBe('string');
    expect(r).toMatch(/^Front right/);
  });

  it('a hand-made loose apron fits', () => {
    const d = moved(handLooseTableDocument(), 'Front right', 0.5);
    const f = fitted(d, 'Rail');
    expect(foundIn(f, 'Rail')!.seated).toBe(true);
    expect(named(f, 'Rail').length).toBe(27.5);
  });

  it('a missing leg mortise is cut fresh at the apron mortise\'s depth, and pairs (a corner leg keeps the side apron\'s)', () => {
    let d = addLooseApron(table(), 'Front left', 'Front right');
    d = addLooseApron(d, 'Front left', 'Back left');
    const fl = named(d, 'Front left');
    const [front, side] = mortisesOf(fl);
    d = mapWorld(d, (w) => w.map((b) => (b.id === fl.id ? withMortises(b, [side!]) : b)));
    expect(foundIn(d, 'Apron')!.seated).toBe(false);
    const f = fitted(d);
    const ms = mortisesOf(named(f, 'Front left'));
    expect(ms).toHaveLength(2);
    expect(ms[0]).toBe(side);
    expect(ms[1]!.depth).toBe(mortisesOf(named(f, 'Apron')).find((m) => m.from === 'min')!.depth);
    for (const k of ['face', 'from', 'long', 'short', 'station', 'inset'] as const) expect(ms[1]![k]).toEqual(front![k]);
    expect(foundIn(f, 'Apron')!.seated).toBe(true);
    expect(foundIn(f, 'Apron (1)')!.seated).toBe(true);
  });
});

describe('pins from the final review', () => {
  it('M1: Fit re-solves the leg mortise\'s station on a TURNED leg raised 1/4" (its flags kept)', () => {
    for (const rotation of [90, 180, 270] as const) {
      const t = table();
      const turned = { ...t, boards: t.boards.map((b) => (b.name === 'Front right' ? { ...b, rotation } : b)) };
      const d0 = addLooseApron(turned, 'Front left', 'Front right');
      const was = mortisesOf(named(d0, 'Front right'))[0]!;
      const d = { ...d0, boards: d0.boards.map((b) => (b.name === 'Front right' ? { ...b, position: [b.position[0], 0.25, b.position[2]] as Board['position'] } : b)) };
      expect(foundIn(d, 'Apron')!.seated).toBe(false);
      const f = fitted(d);
      const now = mortisesOf(named(f, 'Front right'))[0]!;
      for (const k of ['id', 'face', 'from', 'along', 'alongFrom', 'acrossFrom', 'inset', 'depth'] as const) expect(now[k]).toEqual(was[k]);
      // The apron's mortise centre stays at world Y 26-1/2" (top 28, width 3); the leg now starts at Y 1/4".
      expect(now.along).toBe('length');
      expect(now.alongFrom === 'min' ? now.station : 28 - now.station).toBe(26.25);
      expect(foundIn(f, 'Apron')!.seated).toBe(true);
    }
  });

  it('M2: Loose tenon the joints joins a SQUARE meeting with an existing mortise, the new one shortened alone (Ruling T1-a)', () => {
    const d0 = addLooseApron(table(), 'Front left', 'Front right');
    const front = mortisesOf(named(d0, 'Front left'))[0]!;
    // A plain side rail placed where Add apron would put it, then joined by the multi-selection planner itself.
    const p = planned(d0, 'Front left', 'Back left');
    const plain: Board = { ...p.apron, name: 'Side' };
    delete (plain as Partial<Board>).mortises;
    const doc = insertItems(d0, null, { boards: [plain] });
    const lp = looseTenonPlan(doc, [plain.id, ...pairNamed(doc, 'Front left', 'Back left')],
      { thickness: null, width: null, depth: null, count: null, domino: null, material: null, rows: null, ends: null });
    if (typeof lp === 'string') throw new Error(lp);
    expect(lp.skipped).toEqual([]);
    const d = applyLooseTenons(doc, lp);
    const ms = mortisesOf(named(d, 'Front left'));
    expect(ms[0]).toEqual(front);
    expect(ms[1]!.depth).toBe(1 / 2 + 1 / 16);
    expect(jointsOf(d)).toHaveLength(4);
  });
});

describe('copy review (fu 930): the apron loose tenon sentences, verbatim', () => {
  it('reads each sentence as reviewed', () => {
    expect(apronLooseNoJoint('Front left')).toBe('The apron\'s end wouldn\'t sit flat against Front left, so it can\'t take a loose tenon there.');
        expect(apronLooseSkipped('Apron', 'Front left', 'the joint is too thin')).toBe('Can\'t loose-tenon Apron – Front left: the joint is too thin.');
    expect(apronLooseUnpaired('Apron', 'Front right')).toBe('Apron\'s loose tenon would no longer meet its mortise in Front right — move Front right back, then fit the apron again.');
    expect(APRON_JOINTS.loose).toBe('Loose tenon');
  });
});

describe('Add apron, Loose tenon, on LINKED legs (fu 931)', () => {
  const four = (d0: SloydDocument, o = {}) => {
    let d = addLooseApron(d0, 'Front left', 'Front right', o);
    d = addLooseApron(d, 'Back left', 'Back right', o);
    d = addLooseApron(d, 'Front left', 'Back left', o);
    return addLooseApron(d, 'Front right', 'Back right', o);
  };
  /** Every leg occurrence's mortises, split into paired and unpaired (`looseTenonJoints`). */
  const legUse = (d: SloydDocument) => {
    const flat = flatDocument(d);
    const used = new Set<string>();
    for (const j of looseTenonJoints(flat)) for (const p of j.pairs) { used.add(`${j.a}|${p.ma}`); used.add(`${j.b}|${p.mb}`); }
    return flat.boards.map((b, i) => ({ name: b.name, all: mortisesOf(b).length, unpaired: mortisesOf(b).filter((m) => !used.has(`${i}|${m.id}`)).length }))
      .filter((x) => !x.name.startsWith('Apron'));
  };

  it('quarter-turned linked legs: four aprons one at a time, every leg mortise used', () => {
    const d1 = addLooseApron(quarterTurnedLinkedTableDocument(), 'Front left', 'Front right');
    for (const m of mortisesOf(named(d1, 'Front left'))) expect(m.depth).toBe(1 / 2 + 1 / 16);
    const d = four(quarterTurnedLinkedTableDocument());
    expect(jointsOf(d)).toHaveLength(8);
    for (const u of legUse(d)) expect(u.unpaired).toBe(0);
  });

  it('the link note names the link-mates', () => {
    const p = planned(quarterTurnedLinkedTableDocument(), 'Front left', 'Front right');
    expect(p.notes).toContain(apronMortiseLinkNote('Back left'));
    expect(p.notes).toContain(apronMortiseLinkNote('Back right'));
  });

  it('unturned linked legs: four aprons; the unused mortises sit on outside faces', () => {
    const d = four(linkedTableDocument(true));
    expect(jointsOf(d)).toHaveLength(8);
    for (const u of legUse(d)) { expect(u.all).toBe(4); expect(u.unpaired).toBe(2); }
  });

  it('half-turned linked legs: four aprons; each leg ends with 3 mortises, one unused', () => {
    const d = four(turnedLinkedTableDocument());
    expect(jointsOf(d)).toHaveLength(8);
    for (const u of legUse(d)) { expect(u.all).toBe(3); expect(u.unpaired).toBe(1); }
  });

  it('fu 940 (final review I1, the user\'s ruling to accept): a side apron meeting TWO stored leg mortises plans at Auto; legs unchanged', () => {
    // Before fu 940 fu 922 cleared exactly one stored mortise, so the side aprons' first attempt refused and the linked search went
    // shallower on BOTH sides (turn 0: 9/16"; right pair turned: the last apron 7/8"). Now the leg side is shortened clear of both
    // and the apron keeps Auto's depth (1-1/16", as on unlinked legs); every leg mortise is as it was.
    const depths = (d: SloydDocument) => worldParts(d).map((b) => `${b.name}: ${mortisesOf(b).map((m) => m.depth).join(',')}`);
    expect(depths(four(linkedTableDocument(true)))).toEqual([
      'Front left: 0.6875,0.6875,0.5625,0.5625', 'Front right: 0.6875,0.6875,0.5625,0.5625', 'Back left: 0.6875,0.6875,0.5625,0.5625',
      'Back right: 0.6875,0.6875,0.5625,0.5625', 'Apron: 0.6875,0.6875', 'Apron (1): 0.6875,0.6875', 'Apron (2): 1.0625,1.0625', 'Apron (3): 1.0625,1.0625']);
    expect(depths(four(turnedLinkedTableDocument()))).toEqual([
      'Front left: 1.0625,0.5625,0.5625', 'Front right: 1.0625,0.5625,0.5625', 'Back left: 1.0625,0.5625,0.5625', 'Back right: 1.0625,0.5625,0.5625',
      'Apron: 1.0625,1.0625', 'Apron (1): 1.0625,1.0625', 'Apron (2): 1.0625,1.0625', 'Apron (3): 1.0625,1.0625']);
  });

  it('two legs linked only to each other', () => {
    const d = addLooseApron(pairLinkedTableDocument(), 'Front left', 'Front right');
    expect(jointsOf(d)).toHaveLength(2);
  });

  it('a reuse candidate of another size in the way, used by another apron, names that apron', () => {
    const d1 = addLooseApron(quarterTurnedLinkedTableDocument(), 'Front left', 'Front right');
    const bl = named(d1, 'Back left');
    // Back left's link-given mortise where the back apron's would go, made shorter: no longer an exact match.
    const flat = flatDocument(d1);
    const i = flat.boards.findIndex((b) => b.id === bl.id);
    const used = new Set(looseTenonJoints(flat).flatMap((j) => j.pairs.map((p) => (j.a === i ? p.ma : j.b === i ? p.mb : ''))));
    const spare = mortisesOf(bl).filter((m) => !used.has(m.id));
    expect(spare.length).toBeGreaterThan(0);
    const d2 = mapWorld(d1, (w) => w.map((b) => (b.id === bl.id
      ? withMortises(b, mortisesOf(b).map((m) => (m.id === spare[0]!.id ? { ...m, long: 1.5 } : m))) : b)));
    // The mortise in the way is the front apron's (shared through the link): never "remove it first" (final review I2).
    const r = plan(d2, 'Back left', 'Back right');
    expect(r === apronLooseInUse('Back left', 'Apron') || r === apronLooseInUse('Back right', 'Apron')).toBe(true);
  });

  it('an UNUSED stray mortise of another size in the way refuses "remove it first"', () => {
    const q = quarterTurnedLinkedTableDocument();
    // Where the back apron's Back left mortise would go, a stray 1-1/2" one (a new id), through the link on every leg.
    const want = planned(q, 'Back left', 'Back right').legs.find((l) => l.id === named(q, 'Back left').id)!.mortises!;
    const bl = named(q, 'Back left');
    const stray = { ...want[want.length - 1]!, id: 'stray', long: 1.5 };
    const d = mapWorld(q, (w) => w.map((b) => (b.id === bl.id ? withMortises(b, [...mortisesOf(b), stray]) : b)));
    const r = plan(d, 'Back left', 'Back right');
    expect(r === apronLooseDifferentMortise('Back left') || r === apronLooseDifferentMortise('Back right')).toBe(true);
  });

  it('a Domino never reuses a shop-made mortise', () => {
    const d1 = addLooseApron(quarterTurnedLinkedTableDocument(), 'Front left', 'Front right');
    const r = plan(d1, 'Back left', 'Back right', { domino: '5x30' });
    expect(typeof r).toBe('string');
    // fu 936: the Domino on the offset (thickness) side no longer lines up with the shop-made one there: in use by the front apron.
    expect([apronLooseDifferentMortise('Back left'), apronLooseDifferentMortise('Back right'),
      apronLooseLinkedMeet('Back left'), apronLooseLinkedMeet('Back right'),
      apronLooseInUse('Back left', 'Apron'), apronLooseInUse('Back right', 'Apron')]).toContain(r);
  });
});

describe('Fit the apron again on LINKED legs (fu 931 §6)', () => {
  const four = (d0: SloydDocument) => {
    let d = addLooseApron(d0, 'Front left', 'Front right');
    d = addLooseApron(d, 'Back left', 'Back right');
    d = addLooseApron(d, 'Front left', 'Back left');
    return addLooseApron(d, 'Front right', 'Back right');
  };
  const nudge = (d: SloydDocument, name: string, dy: number, dz = 0): SloydDocument =>
    ({ ...d, boards: d.boards.map((b) => (b.name === name ? { ...b, position: [b.position[0], b.position[1] + dy, b.position[2] + dz] as Board['position'] } : b)) });

  it('a fitted apron on quarter-turned linked legs writes nothing', () => {
    const d = four(quarterTurnedLinkedTableDocument());
    const p = fit(d, 'Apron');
    if (typeof p === 'string') throw new Error(p);
    for (const l of p.legs) {
      if (!l.mortises) continue;
      const leg = worldParts(d).find((b) => b.id === l.id)!;
      l.mortises.forEach((m, i) => expect(m).toBe(mortisesOf(leg)[i]));
    }
  });

  it('one leg raised: its shared mortise is every link-mate\'s, so the aprons through the others disagree', () => {
    // Front right up 1/8": the front apron's end there needs the shared mortise 1/8" lower in the leg; the aprons using that stored
    // mortise through the other (unmoved) legs need it where it is. The closure holds both: they disagree.
    const d = nudge(four(quarterTurnedLinkedTableDocument()), 'Front right', 0.125);
    const r = fit(d, 'Apron');
    expect(typeof r).toBe('string');
    expect(r).toMatch(/need the linked legs' shared holes in different places/);
  });

  it('one stored mortise at BOTH ends of one apron: a raised leg refuses, never a silent one-end write', () => {
    const t = linkedTableDocument(false);
    const turned = { ...t, boards: t.boards.map((b) => (b.name === 'Front right' ? { ...b, rotation: 180 as const } : b)) };
    const d0 = linkByRole(turned, new Map(turned.boards.filter((b) => b.name.startsWith('Front')).map((b) => [b.id, 'leg'])));
    const d1 = addLooseApron(d0, 'Front left', 'Front right');
    // The two legs' mortises are ONE stored mortise (the same id, reused at the second end).
    expect(mortisesOf(named(d1, 'Front left')).map((m) => m.id)).toEqual(mortisesOf(named(d1, 'Front right')).map((m) => m.id));
    expect(mortisesOf(named(d1, 'Front left'))).toHaveLength(1);
    // Front right raised 1/8": its end needs the one stored mortise 1/8" lower, Front left's end needs it where it is.
    const r = fit(nudge(d1, 'Front right', 0.125), 'Apron');
    expect(r).toBe(apronClosureDisagrees(['Apron']));
  });
});

describe('final review fixes (fu 931)', () => {
  it('I1: a MIRRORED link-mate\'s identical mortise is reused (the same box, flags normalised)', () => {
    const q = quarterTurnedLinkedTableDocument();
    const d0 = { ...q, boards: q.boards.map((b) => (b.name.endsWith('right') ? { ...b, mirrored: true as const } : b)) };
    let d = addLooseApron(d0, 'Front left', 'Front right');
    d = addLooseApron(d, 'Back left', 'Back right');
    d = addLooseApron(d, 'Front left', 'Back left');
    d = addLooseApron(d, 'Front right', 'Back right');
    expect(jointsOf(d)).toHaveLength(8);
  });

  it('I2: a different mortise in the way that ANOTHER apron uses through a link-mate names that apron, never "remove it first"', () => {
    const d1 = addLooseApron(quarterTurnedLinkedTableDocument(), 'Front left', 'Back left');
    const r = plan(d1, 'Front left', 'Front right', { width: 2.5 });
    expect(r).toBe(apronLooseInUse('Front left', 'Apron'));
  });
});

describe('copy review (fu 933): the linked-legs sentences, verbatim', () => {
  it('reads each sentence as reviewed', () => {
    expect(apronLooseDifferentMortise('Back left')).toBe('Back left already has a different mortise there — remove it first.');
    expect(apronLooseLinkedMeet('Back left')).toBe('Back left would get mortises through its link that meet inside it — turn the linked legs so their inside faces match, or unlink Back left.');
    expect(apronLooseInUse('Front left', 'Apron')).toBe('Front left already has a different mortise there through its link, used by Apron — give the two aprons the same size and height, or unlink Front left.');
  });
});

describe('fu 934: a DOWELLED apron whose two ends share one stored leg row (Fit)', () => {
  it('a leg raised 1" refuses apronClosureDisagrees, never a silent one-end write', () => {
    const t = linkedTableDocument(false);
    const turned = { ...t, boards: t.boards.map((b) => (b.name === 'Front right' ? { ...b, rotation: 180 as const } : b)) };
    const d0 = linkByRole(turned, new Map(turned.boards.filter((b) => b.name.startsWith('Front')).map((b) => [b.id, 'leg'])));
    const p = apronPlan(d0, pairNamed(d0, 'Front left', 'Front right'),
      { top: 28, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 1, apronDepth: 1 });
    if (typeof p === 'string') throw new Error(p);
    const d1 = applyApronPlan(d0, p);
    // The two legs' rows are the SAME stored rows (the second end reused the first's through the link).
    expect(named(d1, 'Front left').holes.map((r) => r.id)).toEqual(named(d1, 'Front right').holes.map((r) => r.id));
    expect(named(d1, 'Front left').holes).toHaveLength(2);
    // Front right raised 1": its end's rows plan 1" lower in the shared storage, clear of Front left's (3/8" dowels 1-1/2" apart, so
    // the Add plan's own bore check passes); the one stored row is then planned in two places.
    const d = { ...d1, boards: d1.boards.map((b) => (b.name === 'Front right' ? { ...b, position: [b.position[0], 1, b.position[2]] as Board['position'] } : b)) };
    expect(fit(d, 'Apron')).toBe(apronClosureDisagrees(['Apron']));
  });
});

describe('Domino corners: the later apron is staggered (fu 932 M3)', () => {
  const PAIRS = [['Front left', 'Front right'], ['Back left', 'Back right'], ['Front left', 'Back left'], ['Front right', 'Back right']] as const;
  const DOM = { domino: '5x30' as const };
  /** Every leg mortise's mouth centre (world, 1e-6) and depth, sorted: what is cut, ids and order aside. */
  const legSig = (d: SloydDocument) => worldParts(d).filter((b) => / (left|right)$/.test(b.name)).flatMap((b) => mortisesOf(b).map((m) => {
    const c = mortiseFrame(b, m).centre;
    const w = toWorld(b, { length: c[0], width: c[1], thickness: c[2] });
    return `${b.name} ${w.map((x) => x.toFixed(6)).join(',')} ${m.depth!.toFixed(6)} ${m.domino}`;
  })).sort();
  const legY = (b: Board, m: Mortise) => { const c = mortiseFrame(b, m).centre; return toWorld(b, { length: c[0], width: c[1], thickness: c[2] })[1]; };

  it('four 5x30 aprons one at a time: every Add succeeds, 8 joints, all Dominos', () => {
    let d = table();
    for (const [a, b] of PAIRS) d = addLooseApron(d, a, b, DOM);
    expect(jointsOf(d)).toHaveLength(8);
    const flat = flatDocument(d);
    for (const j of looseTenonJoints(flat)) expect(dominoOf(flat, j, 0)).toBe('5x30');
  });

  it('the second apron at a corner leg is staggered UP by ceilGrid(19 mm + TOUCH) = 13/16"; the first leg mortise is the stored object', () => {
    const d1 = addLooseApron(table(), 'Front left', 'Front right', DOM);
    const first = mortisesOf(named(d1, 'Front left'))[0]!;
    const d2 = addLooseApron(d1, 'Front left', 'Back left', DOM);
    const leg = named(d2, 'Front left');
    const ms = mortisesOf(leg);
    expect(ms).toHaveLength(2);
    expect(ms[0]).toBe(first);
    expect(Math.ceil((19 / 25.4 + TOUCH) * 16 - 1e-9) / 16).toBe(13 / 16);
    expect(legY(leg, ms[1]!) - legY(leg, ms[0]!)).toBeCloseTo(13 / 16, 9);
    // The Domino keeps its full half-length (never shortened, C12).
    expect(ms[1]!.depth).toBe(ms[0]!.depth);
  });

  it('one at a time cuts exactly what Loose tenon the joints cuts on all four at once', () => {
    let d = table();
    for (const [a, b] of PAIRS) d = addLooseApron(d, a, b, DOM);
    const t = table();
    const plains: Board[] = PAIRS.map(([a, b], i) => {
      const p = planned(t, a, b, DOM);
      const x: Board = { ...p.apron, name: `Rail ${i}` };
      delete (x as Partial<Board>).mortises;
      return x;
    });
    const doc = insertItems(t, null, { boards: plains });
    const lp = looseTenonPlan(doc, worldParts(doc).map((b) => b.id),
      { thickness: null, width: null, depth: null, count: null, domino: '5x30', material: null, rows: null, ends: null });
    if (typeof lp === 'string') throw new Error(lp);
    expect(lp.skipped).toEqual([]);
    expect(lp.joints).toBe(8);
    expect(legSig(applyLooseTenons(doc, lp))).toEqual(legSig(d));
  });

  it('linked legs (fu 936, was a refusal): the second 5x30 apron at a corner goes on, its thickness-side Domino offset', () => {
    let d = addLooseApron(turnedLinkedTableDocument(), 'Front left', 'Front right', DOM);
    d = addLooseApron(d, 'Back left', 'Back right', DOM);
    d = addLooseApron(d, 'Front left', 'Back left', DOM);
    expect(jointsOf(d)).toHaveLength(6);
  });


  it('Fit after a leg move keeps the stagger', () => {
    let d = addLooseApron(table(), 'Front left', 'Front right', DOM);
    d = addLooseApron(d, 'Front left', 'Back left', DOM);
    const before = legY(named(d, 'Front left'), mortisesOf(named(d, 'Front left'))[1]!);
    d = moved(d, 'Back left', 0, 0.5);
    const f = fitted(d, 'Apron (1)');
    const leg = named(f, 'Front left');
    expect(legY(leg, mortisesOf(leg)[1]!)).toBeCloseTo(before, 9);
    expect(foundIn(f, 'Apron (1)')!.seated).toBe(true);
    expect(jointsOf(f)).toHaveLength(4);
  });
});

describe('Domino corners on LINKED legs: the face rule (fu 936)', () => {
  const PAIRS = [['Front left', 'Front right'], ['Back left', 'Back right'], ['Front left', 'Back left'], ['Front right', 'Back right']] as const;
  const DOM = { domino: '5x30' as const };
  const perms = <T,>(a: readonly T[]): T[][] => (a.length <= 1 ? [[...a]] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r])));
  /** Every leg mortise: its part, face, mouth centre (world, 1e-4) and Domino mark, sorted. */
  const legSig = (d: SloydDocument) => worldParts(d).filter((b) => / (left|right)$/.test(b.name)).flatMap((b) => mortisesOf(b).map((m) => {
    const c = mortiseFrame(b, m).centre;
    const w = toWorld(b, { length: c[0], width: c[1], thickness: c[2] });
    return `${b.name} ${m.face} ${w.map((x) => x.toFixed(4)).join(',')} ${m.domino}`;
  })).sort();

  for (const [label, mk] of [['turn-0 linked legs', () => linkedTableDocument(true)], ['quarter-turned linked legs', quarterTurnedLinkedTableDocument]] as const) {
    it(`${label}: all 24 add orders give 8 Domino joints and the SAME leg mortises; width sides centred (y 26.5), thickness sides up 13/16"`, () => {
      const sigs = new Set<string>();
      for (const order of perms(PAIRS)) {
        let d = mk();
        for (const [a, b] of order) d = addLooseApron(d, a, b, DOM);
        expect(jointsOf(d)).toHaveLength(8);
        sigs.add(legSig(d).join('\n'));
      }
      expect(sigs.size).toBe(1);
      const lines = [...sigs][0]!.split('\n');
      for (const l of lines) expect(l).toMatch(l.includes(' width ') ? /,26\.5000,/ : /,27\.3125,/);
      expect(lines.some((l) => l.includes(' thickness '))).toBe(true);
    });
  }

  it('quarter-turned: the FIRST apron (was refused) has one end centred and one offset', () => {
    const d = addLooseApron(quarterTurnedLinkedTableDocument(), 'Front left', 'Front right', DOM);
    const apron = named(d, 'Apron');
    const ys = mortisesOf(apron).map((m) => { const c = mortiseFrame(apron, m).centre; return toWorld(apron, { length: c[0], width: c[1], thickness: c[2] })[1]; }).sort((a, b) => a - b);
    expect(ys[0]).toBeCloseTo(26.5, 9);
    expect(ys[1]).toBeCloseTo(26.5 + 13 / 16, 9);
  });

  it('final review I1: on two linked legs a 2-1/2" side apron the offset does not fit stays CENTRED, as before the rule', () => {
    // Only the two left legs, linked; Front left – Back left enters their thickness faces. 5x30 offset 13/16" is past the 2" usable
    // run, and nothing meets a centred Domino: built centred (top 28, so y 26.75), never refused.
    const base = linkedTableDocument(false);
    const two = { ...base, boards: base.boards.filter((b) => b.name.endsWith('left')) };
    const d0 = linkByRole(two, new Map(two.boards.map((b) => [b.id, 'leg'])));
    const d = addLooseApron(d0, 'Front left', 'Back left', { ...DOM, width: 2.5 });
    const leg = named(d, 'Front left');
    const m = mortisesOf(leg)[0]!;
    const c = mortiseFrame(leg, m).centre;
    expect(m.face).toBe('thickness');
    expect(toWorld(leg, { length: c[0], width: c[1], thickness: c[2] })[1]).toBeCloseTo(26.75, 9);
    expect(jointsOf(d)).toHaveLength(2);
  });

  it('a 2" quarter-turned linked table: the offset does not fit, so the first apron\'s centred Dominos meet through the link (refused)', () => {
    const r = plan(quarterTurnedLinkedTableDocument(), 'Front left', 'Front right', { ...DOM, width: 2, top: 28 });
    expect(typeof r).toBe('string');
    expect([apronLooseLinkedMeet('Front left'), apronLooseLinkedMeet('Front right')]).toContain(r);
  });


  it('unlinked legs are untouched by the face rule: the side apron is centred when it is alone', () => {
    const d = addLooseApron(table(), 'Front left', 'Back left', DOM);
    const leg = named(d, 'Front left');
    const m = mortisesOf(leg)[0]!;
    const c = mortiseFrame(leg, m).centre;
    expect(m.face).toBe('thickness');
    expect(toWorld(leg, { length: c[0], width: c[1], thickness: c[2] })[1]).toBeCloseTo(26.5, 9);
  });

  it('Fit after a linked leg moves keeps the offset side\'s Domino where it was, never centred', () => {
    // Turn 0: the front apron, then the left side (thickness faces, offset). Front left moves out 1/2" along X; Fit the side apron.
    let d = addLooseApron(linkedTableDocument(true), 'Front left', 'Front right', DOM);
    d = addLooseApron(d, 'Front left', 'Back left', DOM);
    const y = (doc: SloydDocument) => {
      const leg = named(doc, 'Front left');
      const m = mortisesOf(leg).find((x) => x.face === 'thickness')!;
      const c = mortiseFrame(leg, m).centre;
      return toWorld(leg, { length: c[0], width: c[1], thickness: c[2] })[1];
    };
    expect(y(d)).toBeCloseTo(26.5 + 13 / 16, 9);
    const p = fit(moved(d, 'Back left', 0, -0.5), 'Apron (1)');
    if (typeof p === 'string') throw new Error(p);
    expect(y(applyRefit(moved(d, 'Back left', 0, -0.5), p))).toBeCloseTo(26.5 + 13 / 16, 9);
  });
});


// Fu 931, definition copies (spec `2026-12-07-sloyd-apron-loose-copies-design.md`): a loose apron between two legs of an assembly
// placed more than once goes INTO the assembly, as a dowel apron does, so every placement gets the apron and its joints. An assembly
// placed off the origin plans too (the apron was inserted at its WORLD position as a local one: `wouldn't sit flat`).
describe('fu 931: a loose apron in an assembly placed more than once', () => {
  const idIn = (d: SloydDocument, inst: string, name: string) => worldParts(d).find((b) => b.id.startsWith(`${inst}/`) && b.name === name)!.id;
  const PAIRS: [string, string][] = [['Front left', 'Front right'], ['Back left', 'Back right'], ['Front left', 'Back left'], ['Front right', 'Back right']];
  const addAll = (d0: SloydDocument, inst: string) => {
    let d = d0;
    for (const [a, b] of PAIRS) {
      const p = apronPlan(d, [idIn(d, inst, a), idIn(d, inst, b)], LOOSE_TABLE);
      if (typeof p === 'string') throw new Error(p);
      d = applyApronPlan(d, p);
    }
    return d;
  };
  /** Mortises in no recognised pair, once per storage target (a Shape's users share one list). */
  const strays = (d: SloydDocument) => {
    const flat = flatDocument(d);
    const key = (i: number) => { const b = flat.boards[i]!; return b.shape !== undefined ? `shape:${b.shape}` : `k:${storageKey(d, b.id) ?? b.id}`; };
    const used = new Map<string, Set<string>>();
    const mark = (i: number, id: string) => { const k = key(i); (used.get(k) ?? used.set(k, new Set()).get(k)!).add(id); };
    for (const j of looseTenonJoints(flat)) for (const q of j.pairs) { mark(j.a, q.ma); mark(j.b, q.mb); }
    const seen = new Set<string>();
    let n = 0;
    flat.boards.forEach((b, i) => { const k = key(i); if (seen.has(k)) return; seen.add(k); n += mortisesOf(b).filter((m) => !used.get(k)?.has(m.id)).length; });
    return n;
  };
  const faultFree = (d: SloydDocument) => worldParts(d).every((b) => mortisesOf(b).every((m) => mortiseFaults(b, m, d.bandTypes).length === 0));

  for (const rot of [0, 90, 180, 270] as const) for (const mirrored of [false, true]) for (const linked of [false, true]) {
    it(`through the first placement, the second turned ${rot}${mirrored ? ', mirrored' : ''}${linked ? ', the legs linked' : ''}: 16 joints, Fit keeps all`, () => {
      const d = addAll(placedTwiceTableDocument(rot, mirrored, linked), 'i1');
      expect(looseTenonJoints(flatDocument(d))).toHaveLength(16);
      expect(faultFree(d)).toBe(true);
      expect(strays(d)).toBe(0);
      // The aprons live in the definition: four stored, eight placed.
      expect(d.definitions[0]!.boards.filter((b) => b.name.startsWith('Apron'))).toHaveLength(4);
      for (const a of worldParts(d).filter((b) => b.id.startsWith('i1/') && b.name.startsWith('Apron'))) {
        const f = apronRefitPlan(d, a.id);
        if (typeof f === 'string') throw new Error(f);
        expect(applyRefit(d, f)).toEqual(d);
      }
    });
  }

  it('through the second placement (x 60): the same 16 joints; through a mirrored one, the mirrored-copy sentence', () => {
    const d = addAll(placedTwiceTableDocument(90), 'i2');
    expect(looseTenonJoints(flatDocument(d))).toHaveLength(16);
    expect(faultFree(d)).toBe(true);
    expect(strays(d)).toBe(0);
    const linked = addAll(placedTwiceTableDocument(0, false, true), 'i2');
    expect(looseTenonJoints(flatDocument(linked))).toHaveLength(16);
    expect(faultFree(linked)).toBe(true);
    expect(strays(linked)).toBe(0);
    const m = placedTwiceTableDocument(0, true);
    expect(apronPlan(m, [idIn(m, 'i2', 'Front left'), idIn(m, 'i2', 'Front right')], LOOSE_TABLE))
      .toBe(apronMirrored(displayNames(m).get(idIn(m, 'i2', 'Front left'))!));
  });

  it('an assembly placed ONCE off the origin plans, the apron where it plans at the origin moved by the offset', () => {
    const at = (x: number) => {
      const d = placedOnceTableDocument(x);
      const p = apronPlan(d, [idIn(d, 'i1', 'Front left'), idIn(d, 'i1', 'Front right')], LOOSE_TABLE);
      if (typeof p === 'string') throw new Error(p);
      return worldParts(applyApronPlan(d, p)).find((b) => b.name.startsWith('Apron'))!;
    };
    const [o, x] = [at(0), at(60)];
    expect(x.position).toEqual([o.position[0] + 60, o.position[1], o.position[2]]);
    expect(looseTenonJoints(flatDocument(addAll(placedOnceTableDocument(60), 'i1')))).toHaveLength(8);
  });

  // Final review I1: a Domino on copied legs is never staggered (the planner's `storageShared`), so the copies take linked legs' FACE
  // RULE (fu 936): without it the second pair of aprons refused (8 joints), in either add order.
  for (const sidesFirst of [false, true]) for (const rot of [0, 90] as const) {
    it(`Dominos 5 × 30 on unlinked copies (the second turned ${rot}), ${sidesFirst ? 'sides' : 'front and back'} first: 16 joints`, () => {
      const order = sidesFirst ? [PAIRS[2]!, PAIRS[3]!, PAIRS[0]!, PAIRS[1]!] : PAIRS;
      let d = placedTwiceTableDocument(rot);
      for (const [a, b] of order) {
        const p = apronPlan(d, [idIn(d, 'i1', a), idIn(d, 'i1', b)], { ...LOOSE_TABLE, domino: '5x30' as const });
        if (typeof p === 'string') throw new Error(p);
        d = applyApronPlan(d, p);
        if (p.newTypes) d = { ...d, hardwareTypes: [...d.hardwareTypes, ...p.newTypes] };
      }
      expect(looseTenonJoints(flatDocument(d))).toHaveLength(16);
      expect(faultFree(d)).toBe(true);
      expect(strays(d)).toBe(0);
    });
  }

  it('the other placement\'s legs are named in the link note', () => {
    const d = placedTwiceTableDocument();
    const p = apronPlan(d, [idIn(d, 'i1', 'Front left'), idIn(d, 'i1', 'Front right')], LOOSE_TABLE);
    if (typeof p === 'string') throw new Error(p);
    const names = displayNames(d);
    expect(p.notes).toEqual([apronMortiseLinkNote(names.get(idIn(d, 'i2', 'Front left'))!), apronMortiseLinkNote(names.get(idIn(d, 'i2', 'Front right'))!)]);
  });
});
