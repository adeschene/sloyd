import { describe, expect, it } from 'vitest';
import type { Board, Cut, SloydDocument } from './types';
import { stretchPlan, type StretchPlan } from './stretch';
import { apronTable, bookcase, dovetailedDrawer, framedTable, linkedApronTable, placedChiral, placedTable } from './stretchFixtures';
import { stoolDocument } from './stoolFixture';
import { createBoard, createDocument, migrateDocument } from './document';
import { applyDovetails, dovetailPlan, dovetailRun } from './dovetails';
import { dovetailsOf } from './dovetailModel';
import { expectPartition, type WorldBox } from './dovetailFixtures';
import { cutRegion } from './cuts';
import { toWorld } from './snapPoints';
import { squareStoolDocument } from './stoolFixture';
import { stretcherPlan, type StretcherPlan } from './stretchers';
import { seatedIn, tenonJoints } from './tenonJoints';
import { builtTenons } from './roundTenons';
import { itemExtents } from './align';
import { flatDocument, partAt, worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { keyedAcross } from './keyText';
import { biscuitSlotsAcross } from './biscuitText';
import {
  copiesDiffer, crosses, dovetailMateStays, dovetailsAcross, dovetailsTooNarrow, inRemovedBand, leansText, linkDiffers, STRETCH_LINE_INSIDE, STRETCH_SIZE_POSITIVE, thicker,
} from './stretchText';

// Every expectation is computed by hand off the fixtures' input numbers (stretchFixtures.ts), never by the code under test.

const ok = (r: ReturnType<typeof stretchPlan>): StretchPlan => {
  if (r === null) throw new Error('expected a plan, got null');
  if ('refused' in r) throw new Error(`refused: ${r.refused}`);
  return r;
};
const refusal = (r: ReturnType<typeof stretchPlan>): string => {
  if (r === null || !('refused' in r)) throw new Error('expected a refusal');
  return r.refused;
};
const byName = (doc: SloydDocument, name: string): Board => {
  const b = worldParts(doc).find((p) => p.name === name);
  if (!b) throw new Error(`no part ${name}`);
  return b;
};
const idOf = (doc: SloydDocument, name: string) => byName(doc, name).id;
const idsOf = (doc: SloydDocument, ...names: string[]) => names.map((n) => idOf(doc, n));
const rootIds = (doc: SloydDocument) => [...doc.boards.map((b) => b.id), ...doc.instances.map((i) => i.id)];

/** The test's own deep compare (never the planner's): numbers within 1e-9, every other leaf exactly. */
function closeTo(a: unknown, b: unknown, path = ''): string | null {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 1e-9 ? null : `${path}: ${a} vs ${b}`;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return a === b ? null : `${path}: ${String(a)} vs ${String(b)}`;
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  if (ka.join() !== kb.join()) return `${path}: keys ${ka.join()} vs ${kb.join()}`;
  for (const key of ka) {
    const m = closeTo((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], `${path}.${key}`);
    if (m) return m;
  }
  return null;
}

const cheek = (id: string, at: number): Cut => ({
  id, face: 'thickness', from: 'max', across: 'width', offset: at, width: 1, depth: 0.25, stopMin: 0, stopMax: 0,
});

describe('stretchPlan: the apron table widened on X by 6 at the middle', () => {
  const doc = apronTable();
  const p = ok(stretchPlan(doc, rootIds(doc), 0, 54, 24));

  it('the numbers: from 48, to 54, delta 6', () => {
    expect([p.axis, p.line, p.from, p.to, p.delta]).toEqual([0, 24, 48, 54, 6]);
  });
  it('grows / moves / stays list exactly the parts, in tree order', () => {
    expect(p.grows).toEqual(idsOf(doc, 'Front apron', 'Back apron', 'Top'));
    expect(p.moves).toEqual(idsOf(doc, 'Right back leg', 'Right front leg', 'Right apron'));
    expect(p.stays).toEqual(idsOf(doc, 'Left back leg', 'Left front leg', 'Left apron'));
  });
  it('the top and both long aprons grow 6, their min corners kept', () => {
    expect(byName(p.doc, 'Top').length).toBe(54);
    expect(byName(p.doc, 'Top').position).toEqual([0, 28.5, 0]);
    for (const n of ['Front apron', 'Back apron']) expect(byName(p.doc, n).length).toBe(50.5);
    expect(byName(p.doc, 'Front apron').position).toEqual([1.75, 24.5, 22.75]);
  });
  it('each long apron: the near cheek the same object, the far cheek shifted 6 (43.5 → 49.5)', () => {
    for (const n of ['Front apron', 'Back apron']) {
      const was = partAt(doc, idOf(doc, n)) as Board;
      const now = partAt(p.doc, idOf(doc, n)) as Board;
      expect(now.cuts[0]).toBe(was.cuts[0]);
      expect(now.cuts[1]).toEqual(cheek('far', 49.5));
    }
  });
  it('the right legs and right apron move +6 on X, their mortises the same objects', () => {
    for (const [n, x] of [['Right back leg', 52.25], ['Right front leg', 52.25], ['Right apron', 52.75]] as const) {
      const was = partAt(doc, idOf(doc, n)) as Board;
      const now = partAt(p.doc, idOf(doc, n)) as Board;
      expect(now.position).toEqual([x, was.position[1], was.position[2]]);
      expect(now.cuts).toBe(was.cuts);
      expect(now.length).toBe(was.length);
    }
  });
  it('the left legs and left apron are the same stored objects', () => {
    for (const n of ['Left back leg', 'Left front leg', 'Left apron']) expect(partAt(p.doc, idOf(doc, n))).toBe(partAt(doc, idOf(doc, n)));
  });
});

describe('stretchPlan: the apron table raised on Y by 2 at the middle', () => {
  const doc = apronTable();
  const p = ok(stretchPlan(doc, rootIds(doc), 1, 32, 15));

  it('the legs grow 2 (28.5 → 30.5); the aprons and the top move up 2', () => {
    expect(p.grows).toEqual(idsOf(doc, 'Left back leg', 'Left front leg', 'Right back leg', 'Right front leg'));
    expect(p.moves).toEqual(idsOf(doc, 'Front apron', 'Back apron', 'Left apron', 'Right apron', 'Top'));
    expect(p.stays).toEqual([]);
    for (const n of ['Left back leg', 'Right back leg']) {
      expect(byName(p.doc, n).length).toBe(30.5);
      expect(byName(p.doc, n).position[1]).toBe(0);
    }
    for (const n of ['Front apron', 'Back apron', 'Left apron', 'Right apron']) expect(byName(p.doc, n).position[1]).toBe(26.5);
    expect(byName(p.doc, 'Top').position[1]).toBe(30.5);
  });
  it('the mortise stored from MIN (Left back leg): offset 25 → 27, so world y 27–30', () => {
    const c = byName(p.doc, 'Left back leg').cuts[0]!;
    expect([c.offset, c.width, c.stopMin, c.stopMax]).toEqual([27, 3, 0.5, 0.5]);
  });
  it('the mortise stored from MAX (Right back leg, stopped): stopMin 25 → 27, stopMax 0.5 kept, so world y 27–(30.5 − 0.5)', () => {
    const c = byName(p.doc, 'Right back leg').cuts[0]!;
    expect([c.stopMin, c.stopMax, c.offset, c.width]).toEqual([27, 0.5, 0.5, 0.75]);
    expect(byName(p.doc, 'Right back leg').length - c.stopMax).toBe(30);
  });
});

describe('stretchPlan: shrink back (Review Focus 4)', () => {
  it('widen 6 at x 24, then shrink 6 at x 24: every world part equals the original to 1e-9', () => {
    const doc = apronTable();
    const wide = ok(stretchPlan(doc, rootIds(doc), 0, 54, 24));
    const back = ok(stretchPlan(wide.doc, rootIds(doc), 0, 48, 24));
    expect(back.delta).toBe(-6);
    expect(closeTo(worldParts(back.doc), worldParts(doc))).toBeNull();
  });
  it('the same on the framed table deepened on Z', () => {
    const doc = framedTable();
    const deep = ok(stretchPlan(doc, rootIds(doc), 2, 30, 12));
    const back = ok(stretchPlan(deep.doc, rootIds(doc), 2, 24, 12));
    expect(closeTo(worldParts(back.doc), worldParts(doc))).toBeNull();
  });
});

describe('stretchPlan: copies (spec §6)', () => {
  const defPart = (doc: SloydDocument, name: string) => doc.definitions[0]!.boards.find((b) => b.name === name)! as Board;

  it('framedTable widened on X: the left frame stays and the right one moves as PLACEMENTS; the definition is the same object', () => {
    const doc = framedTable();
    const p = ok(stretchPlan(doc, rootIds(doc), 0, 54, 24));
    expect(p.stays).toEqual(['iL']);
    expect(p.moves).toEqual(['iR']);
    expect(p.grows).toEqual(idsOf(doc, 'Front apron', 'Back apron', 'Top'));
    expect(p.doc.definitions[0]).toBe(doc.definitions[0]);
    expect(p.doc.instances.find((i) => i.id === 'iR')!.position).toEqual([54, 0, 0]);
    expect(p.doc.instances.find((i) => i.id === 'iL')).toBe(doc.instances.find((i) => i.id === 'iL'));
  });

  it('framedTable deepened on Z: both frames span and agree; the definition is written once, its front leg moved 6 ONCE', () => {
    const doc = framedTable();
    const p = ok(stretchPlan(doc, rootIds(doc), 2, 30, 12));
    const leg = (i: string) => `${i}/${defPart(doc, 'Front leg').id}`;
    const apron = (i: string) => `${i}/${defPart(doc, 'End apron').id}`;
    expect(p.grows).toEqual([idOf(doc, 'Top'), apron('iL'), apron('iR')]);
    expect(p.moves).toEqual([idOf(doc, 'Front apron'), leg('iL'), leg('iR')]);
    // Local and world z: 22.25 + 6 = 28.25, not 34.25 (moved twice).
    expect(defPart(p.doc, 'Front leg').position).toEqual([0, 0, 28.25]);
    expect(defPart(p.doc, 'Back leg')).toBe(defPart(doc, 'Back leg'));
    expect(defPart(p.doc, 'End apron').length).toBe(26.5);
    // Turned 90, the apron's length runs toward world −Z in iL (its far end is u 0) and, mirrored, toward +Z in iR. The
    // line is at u 20.5 − (12 − 1.75) = 10.25 either way: the u 0–1 cheek stays where it is stored, the u 19.5–20.5 one
    // (at the world back, the fixed side, in iL) is shifted 6 from the min end: 25.5. Both placements lower to that.
    expect(defPart(p.doc, 'End apron').cuts).toEqual([cheek('near', 0), cheek('far', 25.5)]);
    expect(defPart(p.doc, 'End apron').cuts[0]).toBe(defPart(doc, 'End apron').cuts[0]);
    for (const i of ['iL', 'iR']) {
      const w = worldParts(p.doc);
      expect(w.find((b) => b.id === leg(i))!.position[2]).toBe(28.25);
      const a = w.find((b) => b.id === apron(i))!;
      expect(a.position[2]).toBe(1.75);
      expect(a.length).toBe(26.5);
    }
    expect(byName(p.doc, 'Top').width).toBe(30);
    expect(byName(p.doc, 'Front apron').position[2]).toBe(28.75);
  });

  it('one frame turned 180° (its front leg at the world back): copiesDiffer, naming the first placement found changed', () => {
    const doc = framedTable({ turned: true });
    const before = structuredClone(doc);
    // iR's local back leg moves (world front) while iL's local front leg does: the definition's back leg is lowered
    // through iR, so iL's back leg (expected to stay) moves too. iL's parts are walked first.
    expect(refusal(stretchPlan(doc, rootIds(doc), 2, 30, 12))).toBe(copiesDiffer('End frame'));
    expect(doc).toEqual(before);
  });

  it('a definition with a placement outside the selection, edited inside: copiesDiffer for that placement', () => {
    const doc = framedTable();
    expect(refusal(stretchPlan(doc, ['iL'], 2, 30, 12))).toBe(copiesDiffer('End frame 2'));
  });
});

describe('stretchPlan: links (spec §6)', () => {
  it('two linked aprons both grown 6: one Shape still holds both', () => {
    const doc = linkedApronTable();
    const fa = partAt(doc, idOf(doc, 'Front apron'))!;
    const ba = partAt(doc, idOf(doc, 'Back apron'))!;
    expect('shape' in fa && 'shape' in ba && fa.shape === ba.shape).toBe(true);
    const p = ok(stretchPlan(doc, rootIds(doc), 0, 54, 24));
    expect(p.doc.shapes.length).toBe(doc.shapes.length);
    const fa2 = partAt(p.doc, fa.id)!;
    const ba2 = partAt(p.doc, ba.id)!;
    expect('shape' in fa2 && 'shape' in ba2 && fa2.shape === ba2.shape).toBe(true);
    expect(byName(p.doc, 'Front apron').length).toBe(50.5);
    expect(byName(p.doc, 'Back apron').length).toBe(50.5);
  });
  it('one linked apron grown while its unselected mate is not: linkDiffers', () => {
    const doc = linkedApronTable();
    const ids = rootIds(doc).filter((id) => id !== idOf(doc, 'Back apron'));
    const before = structuredClone(doc);
    expect(refusal(stretchPlan(doc, ids, 0, 54, 24))).toBe(linkDiffers('Front apron', 'Back apron'));
    expect(doc).toEqual(before);
  });
});

describe('stretchPlan: a stretchered base (the square-set stool, front and back rungs at 6)', () => {
  const O = { height: 6, size: 1, diameter: 5 / 8 };
  const plan = (doc: SloydDocument, a: string, b: string): StretcherPlan => {
    const p = stretcherPlan(doc, [idOf(doc, a), idOf(doc, b)], O);
    if (typeof p === 'string') throw new Error(p);
    return p;
  };
  /** The plan applied by hand, as stretchers.test.ts does (the store's Task 4 path). */
  const apply = (doc: SloydDocument, p: StretcherPlan): SloydDocument => {
    let out: SloydDocument = { ...doc, boards: [...doc.boards, p.rung] };
    for (const e of p.legs) out = mapWorld(out, (w) => w.map((b) => (b.id === e.id ? { ...b, holes: e.holes } : b)));
    return out;
  };

  it('widened on X by 2 at x 0: the seat and both rungs grow 2, every tenon still seatedIn', () => {
    const one = apply(squareStoolDocument(), plan(squareStoolDocument(), 'Front right', 'Front left'));
    const doc = apply(one, plan(one, 'Back left', 'Back right'));
    const rungs = worldParts(doc).filter((b) => b.name.startsWith('Stretcher'));
    expect(rungs).toHaveLength(2);
    expect(tenonJoints(flatDocument(doc))).toHaveLength(4);
    const ext = itemExtents(doc, rootIds(doc));
    const min = Math.min(...ext.map((e) => e.min[0]!));
    const max = Math.max(...ext.map((e) => e.max[0]!));
    const p = ok(stretchPlan(doc, rootIds(doc), 0, max - min + 2, 0));
    expect(p.delta).toBeCloseTo(2, 12);
    expect([...p.grows].sort()).toEqual([idOf(doc, 'Seat'), ...rungs.map((r) => r.id)].sort());
    expect(p.moves).toEqual(idsOf(doc, 'Front right', 'Back right'));
    expect(p.stays).toEqual(idsOf(doc, 'Front left', 'Back left'));
    const legs = ['Front right', 'Front left', 'Back left', 'Back right'].map((n) => byName(p.doc, n));
    for (const r of rungs) {
      const now = worldParts(p.doc).find((b) => b.id === r.id)!;
      expect(now.length).toBe(r.length + p.delta);
      const ts = builtTenons(now);
      expect(ts).toHaveLength(2);
      for (const t of ts) expect(legs.some((leg) => leg.holes.some((row) => seatedIn(now, t, leg, row)))).toBe(true);
    }
    expect(tenonJoints(flatDocument(p.doc))).toHaveLength(4);
  });
});

describe('stretchPlan: line, size, no-op, no mutation', () => {
  const doc = apronTable();
  it('the line on the extent\'s face (either side), or outside: the line refusal', () => {
    for (const s of [0, 48, -1, 49, 1e-10]) expect(refusal(stretchPlan(doc, rootIds(doc), 0, 54, s))).toBe(STRETCH_LINE_INSIDE);
  });
  it('size 0 or less: the size refusal, before the line', () => {
    expect(refusal(stretchPlan(doc, rootIds(doc), 0, 0, 24))).toBe(STRETCH_SIZE_POSITIVE);
    expect(refusal(stretchPlan(doc, rootIds(doc), 0, -1, 0))).toBe(STRETCH_SIZE_POSITIVE);
  });
  it('|δ| ≤ 1e-9: null', () => {
    expect(stretchPlan(doc, rootIds(doc), 0, 48, 24)).toBeNull();
    expect(stretchPlan(doc, rootIds(doc), 0, 48 + 1e-10, 24)).toBeNull();
  });
  it('a refused walk (a shrink too short for the long aprons) leaves the document untouched', () => {
    const before = structuredClone(doc);
    // Shrink 46 at x 24 over Front apron and Top (extent 0–48): the apron ends at 46.25 < 24 + 46. Only spanning parts are
    // selected: with the whole table, Right back leg (x 46.25, inside the band 24–70) would refuse first (Ruling 7).
    const ids = idsOf(doc, 'Front apron', 'Top');
    expect(refusal(stretchPlan(doc, ids, 0, 2, 24))).toBe('Front apron is too short to shrink by 46" at this line.');
    expect(doc).toEqual(before);
  });
});

describe('stretchPlan: a shrink never moves a node that starts inside the removed band (Ruling 7)', () => {
  const doc = apronTable();
  const ids = idsOf(doc, 'Front apron', 'Back apron', 'Top');

  it('the repro: aprons at x 1.75, shrink 48 → 46 at x 1.5 (band 1.5–3.5): refused, naming Front apron (first in tree order)', () => {
    const before = structuredClone(doc);
    expect(refusal(stretchPlan(doc, ids, 0, 46, 1.5))).toBe(inRemovedBand('Front apron'));
    expect(inRemovedBand('Front apron')).toBe('Front apron sits in the wood this shrink removes — move the line or shrink less.');
    expect(doc).toEqual(before);
  });
  it('the boundary: shrink 48 → 46.5 at x 0.25 (band 0.25–1.75): the aprons start exactly at 1.75 = s + |δ|, so they pass and land at 0.25', () => {
    const p = ok(stretchPlan(doc, ids, 0, 46.5, 0.25));
    expect(p.delta).toBe(-1.5);
    expect(p.moves).toEqual(idsOf(doc, 'Front apron', 'Back apron'));
    expect(p.grows).toEqual(idsOf(doc, 'Top'));
    expect(byName(p.doc, 'Front apron').position).toEqual([0.25, 24.5, 22.75]);
    expect(byName(p.doc, 'Back apron').position).toEqual([0.25, 24.5, 0.5]);
    expect(byName(p.doc, 'Top').length).toBe(46.5);
  });
});

describe('stretchPlan: the apron table lowered on Y by 2 at the middle (the raise-by-2 mirrored, spec §10)', () => {
  const doc = apronTable();
  const p = ok(stretchPlan(doc, rootIds(doc), 1, 28, 15));

  it('the legs shrink 2 (28.5 → 26.5); the aprons and the top move down 2', () => {
    expect(p.delta).toBe(-2);
    expect(p.grows).toEqual(idsOf(doc, 'Left back leg', 'Left front leg', 'Right back leg', 'Right front leg'));
    expect(p.moves).toEqual(idsOf(doc, 'Front apron', 'Back apron', 'Left apron', 'Right apron', 'Top'));
    expect(p.stays).toEqual([]);
    for (const n of ['Left back leg', 'Left front leg', 'Right back leg', 'Right front leg']) {
      expect(byName(p.doc, n).length).toBe(26.5);
      expect(byName(p.doc, n).position[1]).toBe(0);
    }
    for (const n of ['Front apron', 'Back apron', 'Left apron', 'Right apron']) expect(byName(p.doc, n).position[1]).toBe(22.5);
    expect(byName(p.doc, 'Top').position[1]).toBe(26.5);
  });
  it('the mortise stored from MIN: offset 25 → 23 (world y 23–26); from MAX: stopMin 25 → 23, stopMax 0.5 kept', () => {
    const a = byName(p.doc, 'Left back leg').cuts[0]!;
    expect([a.offset, a.width, a.stopMin, a.stopMax]).toEqual([23, 3, 0.5, 0.5]);
    const b = byName(p.doc, 'Right back leg').cuts[0]!;
    expect([b.stopMin, b.stopMax, b.offset, b.width]).toEqual([23, 0.5, 0.5, 0.75]);
    expect(byName(p.doc, 'Right back leg').length - b.stopMax).toBe(26);
  });
});

describe('stretchPlan: a dovetailed drawer box (spec §10)', () => {
  const box = (x: [number, number], z: [number, number], H = 6): WorldBox => ({ min: [x[0], 0, z[0]], max: [x[1], H, z[1]] });
  const partition = (doc: SloydDocument, X: { l: [number, number]; r: [number, number] }, Z: { f: [number, number]; b: [number, number] }, H = 6) => {
    for (const fb of ['f', 'b'] as const) for (const sd of ['l', 'r'] as const) {
      const w = (id: string) => worldParts(doc).find((b) => b.id === id)!;
      expectPartition(w(sd), w(fb), box(X[sd], Z[fb], H));
    }
  };
  const doc = dovetailedDrawer();
  const ids = ['f', 'b', 'l', 'r'];

  it('the fixture: the planned drawer partitions at its four corners', () => {
    expect(byName(doc, 'Front').length).toBe(13);
    partition(doc, { l: [0, 0.5], r: [12.5, 13] }, { f: [0, 0.75], b: [16.75, 17.5] });
  });
  it('deepened on Z (the sides\' dovetail dim) by 4 at z 8.75, clear of every zone: the sides grow, Back moves, the partition holds', () => {
    const p = ok(stretchPlan(doc, ids, 2, 21.5, 8.75));
    expect(p.delta).toBe(4);
    expect(p.grows).toEqual(['l', 'r']);
    expect(p.moves).toEqual(['b']);
    expect(p.stays).toEqual(['f']);
    expect(byName(p.doc, 'Side left').length).toBe(21.5);
    partition(p.doc, { l: [0, 0.5], r: [12.5, 13] }, { f: [0, 0.75], b: [20.75, 21.5] });
  });
  it('widened on X (Front and Back\'s dovetail dim) by 4 at x 6.5: Front and Back grow, Side right moves, the partition holds', () => {
    const p = ok(stretchPlan(doc, ids, 0, 17, 6.5));
    expect(p.grows).toEqual(['f', 'b']);
    expect(p.moves).toEqual(['r']);
    expect(p.stays).toEqual(['l']);
    partition(p.doc, { l: [0, 0.5], r: [16.5, 17] }, { f: [0, 0.75], b: [16.75, 17.5] });
  });
  it('heightened on Y (the corners\' J, fu 547): all four grow, every entry kept, each corner re-lays itself and partitions', () => {
    const before = structuredClone(doc);
    for (const [to, at] of [[8, 3], [4.5, 2]] as const) {
      const p = ok(stretchPlan(doc, ids, 1, to, at));
      expect(p.grows).toEqual(['f', 'b', 'l', 'r']);
      for (const id of ids) expect(dovetailsOf(worldParts(p.doc).find((b) => b.id === id)!)).toEqual(dovetailsOf(worldParts(doc).find((b) => b.id === id)!));
      partition(p.doc, { l: [0, 0.5], r: [12.5, 13] }, { f: [0, 0.75], b: [16.75, 17.5] }, to);
    }
    expect(doc).toEqual(before);
  });
  it('a drawer definition placed twice, one placement heightened: the copies sentence, not the mate one (fu 547 review)', () => {
    const twice = migrateDocument({
      ...createDocument('Two drawers'),
      definitions: [{ id: 'dw', boards: doc.boards, instances: [], hardware: [] }],
      instances: [
        { id: 'A', name: 'Drawer A', definition: 'dw', position: [0, 0, 0], rotation: 0 },
        { id: 'B', name: 'Drawer B', definition: 'dw', position: [0, 10, 0], rotation: 0 },
      ],
    });
    expect(refusal(stretchPlan(twice, ['A'], 1, 8, 3))).toBe(copiesDiffer('Drawer B'));
  });
  it('heightened with a mate left out (fu 547 R2): refused naming the part and its mate, whichever way it is left', () => {
    expect(refusal(stretchPlan(doc, ['f'], 1, 8, 3))).toBe(dovetailMateStays('Front', 'Side left'));
    expect(refusal(stretchPlan(doc, ['f', 'b', 'l'], 1, 8, 3))).toBe(dovetailMateStays('Front', 'Side right'));
  });
  it('shrunk on Y past what its tails need (fu 547 R3): refused, the first part named; 4 still passes', () => {
    expect(refusal(stretchPlan(doc, ids, 1, 3.5, 1))).toBe(dovetailsTooNarrow('Front'));
    ok(stretchPlan(doc, ids, 1, 4, 1));
  });
});

describe('stretchPlan: half-blind and lipped drawers heightened along J (fu 547)', () => {
  for (const [joint, lipEdges] of [['half-blind', undefined], ['lipped', undefined], ['lipped', 'all'], ['lipped', 'ends-top']] as const) {
    it(`${joint}${lipEdges ? ` (lips: ${lipEdges})` : ''}: 6 → 8 at y 3, every entry kept, each corner partitions`, () => {
      const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: 6, thickness: 0.75, position: [0.5, 0, z] });
      const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 17.5, width: 6, thickness: 0.5, position: [x, 0, 0] });
      const d0: SloydDocument = { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', 16.75), side('l', 'Side left', 0), side('r', 'Side right', 12.5)] };
      const plan = dovetailPlan(d0, ['f', 'b', 'l', 'r'], { slope: 8, count: null, swap: false, joint, lap: null, ...(lipEdges ? { lipEdges } : {}) });
      if (typeof plan === 'string') throw new Error(plan);
      const doc = applyDovetails(d0, plan);
      if (lipEdges) expect(dovetailsOf(worldParts(doc).find((b) => b.id === 'f')!).every((d) => d.lipEdges === (lipEdges === 'all' ? 'both' : 'max') || d.lipEdges === 'min')).toBe(true);
      const p = ok(stretchPlan(doc, ['f', 'b', 'l', 'r'], 1, 8, 3));
      const w = (d: SloydDocument, id: string) => worldParts(d).find((b) => b.id === id)!;
      for (const id of ['f', 'b', 'l', 'r']) expect(dovetailsOf(w(p.doc, id))).toEqual(dovetailsOf(w(doc, id)));
      for (const [f, z] of [['f', [0, 0.75]], ['b', [16.75, 17.5]]] as const) for (const [sd, x] of [['l', [0, 0.5]], ['r', [12.5, 13]]] as const) {
        // The corner is the tails part's own J span (a lip on the top edge puts the overall 8 past the sides: 7-1/2 or 7-3/4).
        const t = w(p.doc, sd);
        expectPartition(t, w(p.doc, f), { min: [x[0], t.position[1], z[0]], max: [x[1], t.position[1] + t.width, z[1]] });
      }
      expect(w(p.doc, 'l').width).toBe(lipEdges === 'all' ? 7.5 : lipEdges === 'ends-top' ? 7.75 : 8);
    });
  }
});

describe('stretchPlan: an uneven dovetailed drawer (fu 485)', () => {
  // The Front 7" tall over 6" sides, planned over the shared span: the Front's pins carry plainMax 1.
  const doc = (() => {
    const fb = (id: string, name: string, z: number, w: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: w, thickness: 0.75, position: [0.5, 0, z] });
    const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 17.5, width: 6, thickness: 0.5, position: [x, 0, 0] });
    const d: SloydDocument = { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0, 7), fb('b', 'Back', 16.75, 6), side('l', 'Side left', 0), side('r', 'Side right', 12.5)] };
    const plan = dovetailPlan(d, ['f', 'b', 'l', 'r'], { slope: 8, count: null, swap: false });
    if (typeof plan === 'string') throw new Error(plan);
    return applyDovetails(d, plan);
  })();
  const ids = ['f', 'b', 'l', 'r'];
  it('the fixture: the Front carries the margin on its pins', () => {
    expect(dovetailsOf(byName(doc, 'Front')).every((d) => d.plainMax === 1)).toBe(true);
  });
  it('heightened on Y along the shared span (fu 547): every entry kept, the Front keeps its margin; partitioned', () => {
    const p = ok(stretchPlan(doc, ids, 1, 9, 3));
    expect(dovetailsOf(byName(p.doc, 'Front'))).toEqual(dovetailsOf(byName(doc, 'Front')));
    expect(byName(p.doc, 'Front').width).toBe(9);
    expect(byName(p.doc, 'Side left').width).toBe(8);
    const w = (id: string) => worldParts(p.doc).find((b) => b.id === id)!;
    for (const [fb, z] of [['f', [0, 0.75]], ['b', [16.75, 17.5]]] as const) for (const [sd, x] of [['l', [0, 0.5]], ['r', [12.5, 13]]] as const) {
      expectPartition(w(sd), w(fb), { min: [x[0], 0, z[0]], max: [x[1], 8, z[1]] });
    }
  });
  it('heightened in the Front\'s plain margin (y 6.5): the sides stay, so refused naming the mate (fu 547 R2)', () => {
    expect(refusal(stretchPlan(doc, ['f'], 1, 9, 6.5))).toBe(dovetailMateStays('Front', 'Side left'));
  });
  it('deepened on Z clear of every zone: plans, the Front keeps its margin key exactly', () => {
    const p = ok(stretchPlan(doc, ids, 2, 21.5, 8.75));
    expect(dovetailsOf(byName(p.doc, 'Front'))).toEqual(dovetailsOf(byName(doc, 'Front')));
    expect(byName(p.doc, 'Front').width).toBe(7);
  });
});

/** Every cut's WORLD box (its `cutRegion` corners through `toWorld`), by cut id. */
function worldCutBoxes(b: Board): Map<string, { min: number[]; max: number[] }> {
  const out = new Map<string, { min: number[]; max: number[] }>();
  for (const c of b.cuts) {
    const r = cutRegion(b, c);
    const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => toWorld(b, {
      length: r.length[i & 1]!, width: r.width[(i >> 1) & 1]!, thickness: r.thickness[(i >> 2) & 1]!,
    }));
    out.set(c.id, { min: [0, 1, 2].map((k) => Math.min(...pts.map((q) => q[k]!))), max: [0, 1, 2].map((k) => Math.max(...pts.map((q) => q[k]!))) });
  }
  return out;
}

describe('stretchPlan: a turned and a mirrored placement — features follow their WORLD side (spec §10, inv 44)', () => {
  // The table as one placement. Its long aprons' cheeks: `near` stored at u 0–1, `far` at u 43.5–44.5. Turned 90, local X runs
  // toward world −Z, so `near` is at the world FRONT (+Z) and `far` at the back; mirrored across local X, `near` is at the
  // world RIGHT (+X). Either way the stretch at the middle must shift `near` (now past the line) by exactly δ in the WORLD,
  // and leave `far` where it was.
  const cases = [
    { tag: 'turned 90°, deepened on Z by 6', o: { rotation: 90 } as const, axis: 2 as const },
    { tag: 'mirrored, widened on X by 6', o: { mirrored: true } as const, axis: 0 as const },
  ];
  for (const { tag, o, axis } of cases) {
    it(tag, () => {
      const doc = placedTable(o);
      const ext = itemExtents(doc, ['i'])[0]!;
      expect(ext.max[axis]! - ext.min[axis]!).toBe(48);
      const line = (ext.min[axis]! + ext.max[axis]!) / 2;
      const p = ok(stretchPlan(doc, ['i'], axis, 54, line));
      expect(p.delta).toBe(6);
      for (const n of ['Front apron', 'Back apron']) {
        const was = worldCutBoxes(byName(doc, n));
        const now = worldCutBoxes(byName(p.doc, n));
        // Hand-picked: `near` is the world-far cheek here, past the line.
        expect(was.get('near')!.min[axis]!).toBeGreaterThan(line);
        expect(was.get('far')!.max[axis]!).toBeLessThan(line);
        const shifted = { min: [...was.get('near')!.min], max: [...was.get('near')!.max] };
        shifted.min[axis] = shifted.min[axis]! + 6;
        shifted.max[axis] = shifted.max[axis]! + 6;
        expect(closeTo(now.get('near'), shifted)).toBeNull();
        expect(closeTo(now.get('far'), was.get('far'))).toBeNull();
        expect(byName(p.doc, n).length).toBe(50.5);
      }
      // The legs: the two on the world-far side (Left legs, local x 0, under either transform) move 6 with their mortises.
      for (const n of ['Left back leg', 'Left front leg', 'Right back leg', 'Right front leg']) {
        const was = worldCutBoxes(byName(doc, n)).get('m')!;
        const now = worldCutBoxes(byName(p.doc, n)).get('m')!;
        const d = n.startsWith('Left') ? 6 : 0;
        expect(now.min[axis]! - was.min[axis]!).toBe(d);
        expect(now.max[axis]! - was.max[axis]!).toBe(d);
      }
      // And shrunk back at the same line (the removed band on the part's far end, which the transform makes its MIN end
      // here): every world part as it was, to 1e-9.
      const back = ok(stretchPlan(p.doc, ['i'], axis, 48, line));
      expect(back.delta).toBe(-6);
      expect(closeTo(worldParts(back.doc), worldParts(doc))).toBeNull();
    });
  }
});

describe('stretchPlan: a bookcase (spec §10)', () => {
  it('a line through a shelf\'s thickness: the thickness sentence (the sides pass first: the dado grows, no pin row crosses)', () => {
    const doc = bookcase();
    const before = structuredClone(doc);
    expect(refusal(stretchPlan(doc, rootIds(doc), 1, 40, 12.375))).toBe(thicker('Lower shelf'));
    expect(doc).toEqual(before);
  });
  it('heightened two pitches with full-height pin rows (fu 546): re-laid, 16 → 18 holes per row, wherever the line falls between bores', () => {
    const doc = bookcase({ full: true });
    for (const line of [6, 18, 30]) {
      const p = ok(stretchPlan(doc, rootIds(doc), 1, 40, line));
      for (const side of ['Left side', 'Right side']) {
        const b = worldParts(p.doc).find((x) => x.name === side)!;
        expect(b.length).toBe(40);
        expect(b.holes.map((r) => [r.station, r.count, r.pitch])).toEqual([[3, 18, 2], [3, 18, 2]]);
      }
      // The preview's rows (fu 546 review): every row whose count changed, in grows order.
      expect(p.rows).toEqual([...Array(2).fill({ part: 'Left side', from: 16, to: 18 }), ...Array(2).fill({ part: 'Right side', from: 16, to: 18 })]);
    }
    const plain = bookcase();
    expect(ok(stretchPlan(plain, rootIds(plain), 1, 40, 18)).rows).toEqual([]); // no full rows: nothing re-laid
  });
  it('full-height pin rows: a line through a bore, or a stretch that is not whole pitches, still refuses (fu 546)', () => {
    const doc = bookcase({ full: true });
    expect(refusal(stretchPlan(doc, rootIds(doc), 1, 40, 5))).toBe(crosses('Left side', 'hole row'));
    expect(refusal(stretchPlan(doc, rootIds(doc), 1, 39, 6))).toBe('Left side\'s hole row crosses the stretch line — stretch by a whole number of its 2" pitch, or move the line.');
  });
  it('pin rows that stop short, the line at y 18 between their ends: passes; the upper rows and dado shift 4, the lower ones keep', () => {
    const doc = bookcase();
    const p = ok(stretchPlan(doc, rootIds(doc), 1, 40, 18));
    expect(p.grows).toEqual(idsOf(doc, 'Left side', 'Right side', 'Back'));
    expect(p.moves).toEqual(idsOf(doc, 'Upper shelf', 'Top'));
    expect(p.stays).toEqual(idsOf(doc, 'Lower shelf', 'Bottom'));
    for (const n of ['Left side', 'Right side']) {
      const was = partAt(doc, idOf(doc, n)) as Board;
      const now = partAt(p.doc, idOf(doc, n)) as Board;
      expect(now.length).toBe(40);
      expect(now.cuts[0]).toBe(was.cuts[0]);
      expect(now.cuts[1]!.offset).toBe(28);
      expect(now.holes.map((r) => r.station)).toEqual([3, 3, 31, 31]);
      expect(now.holes[0]).toBe(was.holes[0]);
    }
    expect(byName(p.doc, 'Upper shelf').position[1]).toBe(28);
    expect(byName(p.doc, 'Top').position[1]).toBe(39.25);
    expect(byName(p.doc, 'Back').length).toBe(40);
  });
  it('a shrink whose band holds a pin row\'s first bore (fu 546): 36 → 34 at y 25.5 (band 25.5–27.5) drops the bore at 27, the rest close up', () => {
    const doc = bookcase();
    const before = structuredClone(doc);
    const p = ok(stretchPlan(doc, rootIds(doc), 1, 34, 25.5));
    const high = worldParts(p.doc).find((x) => x.name === 'Left side')!.holes.filter((r) => r.id.includes('high'));
    expect(high.map((r) => [r.station, r.count])).toEqual([[27, 3], [27, 3]]); // 27 removed; 29, 31, 33 → 27, 29, 31
    expect(doc).toEqual(before);
  });
  it('a shrink whose band cuts a pin bore still refuses: 36 → 34 at y 26.95 (band 26.95–28.95 through the bore at 26.875–27.125)', () => {
    const doc = bookcase();
    expect(refusal(stretchPlan(doc, rootIds(doc), 1, 34, 26.95))).toBe(crosses('Left side', 'hole row'));
  });
});

describe('stretchPlan: leaning legs (the staked stool, spec §10, inv 57)', () => {
  it('a spanning leaning leg refuses: Y at 8, naming Front right (first in tree order)', () => {
    const doc = stoolDocument();
    const before = structuredClone(doc);
    expect(refusal(stretchPlan(doc, rootIds(doc), 1, 20, 8))).toBe(leansText('Front right'));
    expect(doc).toEqual(before);
  });
  it('legs that move whole pass: X by 2 at x 0, the right legs\' lean unchanged, position and pivot moved by exactly δ', () => {
    const doc = stoolDocument();
    const ext = itemExtents(doc, rootIds(doc));
    const from = Math.max(...ext.map((e) => e.max[0]!)) - Math.min(...ext.map((e) => e.min[0]!));
    const p = ok(stretchPlan(doc, rootIds(doc), 0, from + 2, 0));
    expect(Math.abs(p.delta - 2)).toBeLessThanOrEqual(1e-12);
    expect(p.moves).toEqual(idsOf(doc, 'Front right', 'Back right'));
    expect(p.stays).toEqual(idsOf(doc, 'Front left', 'Back left'));
    expect(p.grows).toEqual(idsOf(doc, 'Seat'));
    for (const n of ['Front right', 'Back right']) {
      const was = byName(doc, n);
      const now = byName(p.doc, n);
      expect(now.lean).toEqual(was.lean);
      expect(now.position).toEqual([was.position[0] + p.delta, was.position[1], was.position[2]]);
      // The pivot: the top's centre (inv 57), fixed by the lean, so its world point is the pre-lean one.
      const top = (b: Board) => toWorld(b, { length: b.length, width: b.width / 2, thickness: b.thickness / 2 });
      const [a, z] = [top(was), top(now)];
      expect(Math.abs(z[0] - a[0] - p.delta)).toBeLessThanOrEqual(1e-12);
      expect(Math.abs(z[1] - a[1]) + Math.abs(z[2] - a[2])).toBeLessThanOrEqual(1e-12);
    }
  });
});

describe('stretchPlan: a CHIRAL part turned 90 and mirrored, the line off-centre (inv 44: never a symmetric fixture)', () => {
  // chiralPart: c1 at length u 4–4.75, c2 at u 2–8, c3 at u 0–15, on a 20 long part whose u 0 end is at the world MAX of the
  // axis under either transform. The line at u 6 (world max − 6): c1 lies wholly past it (world-far) and shifts δ; c2 and
  // c3 cross it and grow, their world-far faces (u 2 and u 0) moving δ and their near faces (u 8, u 15) staying. Read at the
  // reflected station (u 14) instead, c2 would be wholly far and shift whole: this is the case that tells the two apart.
  // (u is the DEFINITION's stored station. Turned, the world part's length is a reversed axis, so this case reads the frame;
  // mirrored, the world part is unreversed with its features flag-flipped (inv 44), so this case checks the mirror's lowering.)
  const cases = [
    { tag: 'turned 90°, on Z', o: { rotation: 90 } as const, axis: 2 as const },
    { tag: 'mirrored, on X', o: { mirrored: true } as const, axis: 0 as const },
  ];
  for (const { tag, o, axis } of cases) {
    it(tag, () => {
      const doc = placedChiral(o);
      const ext = itemExtents(doc, ['i'])[0]!;
      expect(ext.max[axis]! - ext.min[axis]!).toBe(20);
      const line = ext.max[axis]! - 6;
      const was = worldCutBoxes(byName(doc, 'Chiral'));
      // The hand claim that u 0 is at the world max: c3 (u 0–15) reaches it, and c2 (u 2–8) spans max − 8 to max − 2.
      expect(was.get('c3')!.max[axis]).toBe(ext.max[axis]);
      expect([was.get('c2')!.min[axis], was.get('c2')!.max[axis]]).toEqual([ext.max[axis]! - 8, ext.max[axis]! - 2]);
      const p = ok(stretchPlan(doc, ['i'], axis, 24, line));
      expect(p.delta).toBe(4);
      const now = worldCutBoxes(byName(p.doc, 'Chiral'));
      const moved = (b: { min: number[]; max: number[] }, lo: number, hi: number) => {
        const out = { min: [...b.min], max: [...b.max] };
        out.min[axis] = out.min[axis]! + lo;
        out.max[axis] = out.max[axis]! + hi;
        return out;
      };
      expect(closeTo(now.get('c1'), moved(was.get('c1')!, 4, 4))).toBeNull();
      expect(closeTo(now.get('c2'), moved(was.get('c2')!, 0, 4))).toBeNull();
      expect(closeTo(now.get('c3'), moved(was.get('c3')!, 0, 4))).toBeNull();
      expect(byName(p.doc, 'Chiral').length).toBe(24);
      // Shrunk back at the same line (the removed band toward the part's MIN end): every world part as it was.
      const back = ok(stretchPlan(p.doc, ['i'], axis, 20, line));
      expect(closeTo(worldParts(back.doc), worldParts(doc))).toBeNull();
    });
  }
});

describe('stretchPlan: the removed band includes the line itself (Ruling 9)', () => {
  const doc = apronTable();
  it('the repro: aprons at x 1.75, shrink 48 → 46 at x 1.75: refused, naming Front apron (first in tree order); document untouched', () => {
    const before = structuredClone(doc);
    const ids = idsOf(doc, 'Front apron', 'Back apron', 'Top');
    expect(refusal(stretchPlan(doc, ids, 0, 46, 1.75))).toBe('Front apron sits in the wood this shrink removes — move the line or shrink less.');
    expect(doc).toEqual(before);
  });
  it('a line on a leg face: Right legs at 46.25, line 46.25, shrink to 46: refused, naming Right back leg', () => {
    const ids = idsOf(doc, 'Right back leg', 'Right front leg', 'Top');
    expect(refusal(stretchPlan(doc, ids, 0, 46, 46.25))).toBe(inRemovedBand('Right back leg'));
  });
});

describe('stretchPlan: Ruling 7 names an ASSEMBLY by its own name', () => {
  it('framedTable, [Top, End frame, End frame 2] on X, 48 → 46 at x 46 (band 46–48): End frame 2 (x 46.25) refuses', () => {
    const doc = framedTable();
    const before = structuredClone(doc);
    expect(refusal(stretchPlan(doc, [idOf(doc, 'Top'), 'iL', 'iR'], 0, 46, 46))).toBe(inRemovedBand('End frame 2'));
    expect(doc).toEqual(before);
  });
});

describe('stretchPlan: a LIPPED drawer box (lipped fronts spec §3.4, §7)', () => {
  const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: 6, thickness: 0.75, position: [0.5, 0, z] });
  const sd = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 17.5, width: 6, thickness: 0.5, position: [x, 0, 0] });
  const doc0: SloydDocument = { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', 16.75), sd('l', 'Side left', 0), sd('r', 'Side right', 12.5)] };
  const plan = dovetailPlan(doc0, ['f', 'b', 'l', 'r'], { slope: 8, count: null, swap: false, joint: 'lipped', lap: null });
  if (typeof plan === 'string') throw new Error(plan);
  const doc = applyDovetails(doc0, plan);
  const ids = ['f', 'b', 'l', 'r'];
  const front = worldParts(doc).find((b) => b.id === 'f')!;
  const pins = dovetailsOf(front).find((d) => d.end === 'max')!;
  const run = dovetailRun(pins);
  const E = front.position[0] + front.length;   // the front's max end on X (world +X, rotation 0)

  it('the fixture: a lipped front, its zone deeper than the joint by the lip', () => {
    expect(pins.lip).toBeGreaterThan(0);
    expect(run).toBe(pins.depth + pins.lip!);
  });
  it('a line inside [E - (depth + lip), E] refuses with dovetailsAcross, the document untouched', () => {
    const before = structuredClone(doc);
    for (const at of [E - 0.05, E - pins.depth - 0.05, E - run + 0.05]) {
      expect(refusal(stretchPlan(doc, ids, 0, 17, at)), String(at)).toBe(dovetailsAcross('Front'));
    }
    expect(doc).toEqual(before);
  });
  it('a line just outside the zone (past the lip) is not refused for the dovetails', () => {
    const r = stretchPlan(doc, ids, 0, 17, E - run - 0.05);
    expect(r !== null && 'refused' in r ? r.refused : null).not.toBe(dovetailsAcross('Front'));
    ok(r);
  });
});

describe('splined miters (spec §9): a slotted part wholly on one side of the line is placed, not refused', () => {
  const SLOT = { id: 's1', end: 'max' as const, stationFrom: 'min' as const, station: 1, long: 2, insetFrom: 'min' as const, inset: 0.5, short: 0.125, depth: 0.25 };
  const base = apronTable();
  const doc = { ...base, boards: base.boards.map((b) => (b.name === 'Right apron' || b.name === 'Left apron' ? { ...b, miterSlots: [{ ...SLOT }] } : b)) } as SloydDocument;
  it('widening on X moves the far slotted apron +6 keeping its slots, and leaves the near one the same object', () => {
    const p = ok(stretchPlan(doc, rootIds(doc), 0, 54, 24));
    const was = partAt(doc, idOf(doc, 'Right apron')) as Board;
    const now = partAt(p.doc, idOf(doc, 'Right apron')) as Board;
    expect(now.position[0]).toBe(was.position[0] + 6);
    expect(now.miterSlots).toEqual(was.miterSlots);
    expect(partAt(p.doc, idOf(doc, 'Left apron'))).toBe(partAt(doc, idOf(doc, 'Left apron')));
  });
});

describe('keyed miters (spec §9): a keyed part across the line refuses; wholly on one side it is placed', () => {
  const KERF = { id: 'k1', end: 'max' as const, line: 'thickness' as const, from: 'min' as const, at: 0.3, kerf: 0.125, depth: 0.5 };
  const base = apronTable();
  const keyed = (names: string[]) => ({ ...base, boards: base.boards.map((b) => (names.includes(b.name) ? { ...b, miterKeys: [{ ...KERF }] } : b)) }) as SloydDocument;
  it('across a keyed long apron: refused whole, naming it', () => {
    const doc = keyed(['Front apron']);
    expect(refusal(stretchPlan(doc, rootIds(doc), 0, 54, 24))).toBe(keyedAcross('Front apron'));
  });
  it('wholly on one side: the far keyed apron moves +6 keeping its kerfs, the near one stays the same object', () => {
    const doc = keyed(['Right apron', 'Left apron']);
    const p = ok(stretchPlan(doc, rootIds(doc), 0, 54, 24));
    const was = partAt(doc, idOf(doc, 'Right apron')) as Board;
    const now = partAt(p.doc, idOf(doc, 'Right apron')) as Board;
    expect(now.position[0]).toBe(was.position[0] + 6);
    expect(now.miterKeys).toEqual(was.miterKeys);
    expect(partAt(p.doc, idOf(doc, 'Left apron'))).toBe(partAt(doc, idOf(doc, 'Left apron')));
  });
});

describe('face biscuit slots (butt biscuits spec §9; inv 64): a face-slotted part across the line refuses; wholly on one side it is placed', () => {
  const FACE = { id: 'f1', face: 'thickness' as const, from: 'min' as const, along: 'length' as const, alongFrom: 'min' as const, station: 2, long: 2.5,
    acrossFrom: 'min' as const, inset: 1, short: 0.16, depth: 0.5, biscuit: '20' as const };
  const base = apronTable();
  const slotted = (names: string[]) => ({ ...base, boards: base.boards.map((b) => (names.includes(b.name) ? { ...b, biscuitSlots: [{ ...FACE }] } : b)) }) as SloydDocument;
  it('across a face-slotted long apron: refused whole, naming it, the document untouched', () => {
    const doc = slotted(['Front apron']);
    const before = structuredClone(doc);
    expect(refusal(stretchPlan(doc, rootIds(doc), 0, 54, 24))).toBe(biscuitSlotsAcross('Front apron'));
    expect(doc).toEqual(before);
  });
  it('the same table without the slots stretches (the refusal is the slots\')', () => {
    ok(stretchPlan(base, rootIds(base), 0, 54, 24));
  });
  it('wholly on one side: the far face-slotted apron moves +6 keeping its slots, the near one stays the same object', () => {
    const doc = slotted(['Right apron', 'Left apron']);
    const p = ok(stretchPlan(doc, rootIds(doc), 0, 54, 24));
    const was = partAt(doc, idOf(doc, 'Right apron')) as Board;
    const now = partAt(p.doc, idOf(doc, 'Right apron')) as Board;
    expect(now.position[0]).toBe(was.position[0] + 6);
    expect(now.biscuitSlots).toEqual(was.biscuitSlots);
    expect(partAt(p.doc, idOf(doc, 'Left apron'))).toBe(partAt(doc, idOf(doc, 'Left apron')));
  });
});
