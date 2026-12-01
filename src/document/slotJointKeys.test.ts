import { describe, expect, it, vi } from 'vitest';
import { createBoard, createDocument } from './document';
import type { Board, Definition, SloydDocument } from './types';
import { FRAME, frameParts, rail, stile } from './splineFixtures';
import { applySplines, splinePlan, type SplineFields } from './splines';
import { applyKeys, keyPlan } from './keyedMiters';
import { applyBiscuits, applyButtBiscuits, biscuitPlan, buttBiscuitPlan, type BiscuitFields } from './biscuits';
import { miterSlotsOf } from './miterSlots';
import { biscuitSlotsOf, mirrorBiscuitSlots, withBiscuitSlots } from './biscuitSlots';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { mirrorDim } from './frames';
import { miterKeysOf } from './miterKeys';
import { miterSlotFaults } from './miterSlotFaults';
import { linkByRole } from './roleLinks';
import { isShaped } from './shapes';
import { worldParts } from './tree';
import { planSlotJoints, type SlotJoint } from './slotJointKeys';
import { doorFrame, dominoDoorFrame, withMortisePatch } from './looseTenonFixtures';
import { tenonStoolDocument } from './apronTenonsFixture';

// The memo test counts the recogniser runs: an ESM namespace cannot be spied on, so `biscuitJoints` is wrapped in a counting
// passthrough here (never a test hook in production code).
const counted = vi.hoisted(() => ({ biscuitJoints: 0 }));
vi.mock('./splines', async (importOriginal) => {
  const real = await importOriginal<typeof import('./splines')>();
  return { ...real, biscuitJoints: (...a: Parameters<typeof real.biscuitJoints>) => { counted.biscuitJoints += 1; return real.biscuitJoints(...a); } };
});

/*
 * Slot joint callouts Task 3 (spec §3): `planSlotJoints`, the Plans sheet's lookup of which STORED slots the ONE recognisers
 * (`splineJoints`, `biscuitJoints`, `keyJoints`) pair, and which of a part's slots form one joint. Every fixture is planner output
 * (`splinePlan`, `biscuitPlan`, `keyPlan`, `buttBiscuitPlan`), never hand-built slots.
 */

const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, ...over });
const SPLINE: SplineFields = { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null };
const AUTO: BiscuitFields = { size: null, count: null };
const KEYS = { count: null, kerf: null, depth: null, material: null };
/** A frame `w` wide and `t` thick, 12" outside, mitered at 45° (biscuits.miterRows.test.ts' frame), ids prefixed `p`, moved `dx`. */
const frame = (w: number, t = 0.75, dx = 0, p = '') => [
  stile(`${p}L`, `${p}Left`, dx, -1, { width: w, thickness: t }), stile(`${p}R`, `${p}Right`, dx + 12 - w, 1, { width: w, thickness: t }),
  rail(`${p}T`, `${p}Top`, true, { width: w, thickness: t, x: dx }), rail(`${p}B`, `${p}Bottom`, false, { width: w, thickness: t, x: dx }),
];
const FR = ['L', 'R', 'T', 'B'];
const ok = <T,>(p: T | string): T => {
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
};
const allIds = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);

const splined = () => { const d = docOf(frameParts()); return applySplines(d, ok(splinePlan(d, FRAME, SPLINE))); };
const biscuited = (boards = frame(2)) => { const d = docOf(boards); return applyBiscuits(d, ok(biscuitPlan(d, allIds(d), AUTO))); };
const keyed = () => { const d = docOf(frameParts()); return applyKeys(d, ok(keyPlan(d, FRAME, KEYS))); };
/** biscuits.faceFrame.test.ts' face-frame pair: a 2 1/2" rail on edge, its end on a 1 1/2" × 3/4" stile's edge (Auto: one #0). */
const faceFrame = () => {
  const d = docOf([
    createBoard({ id: 'S', name: 'Left stile', length: 30, width: 1.5, thickness: 0.75, posture: 'upright', position: [0, 0, 0] }),
    createBoard({ id: 'R', name: 'Top rail', length: 20, width: 2.5, thickness: 0.75, posture: 'on-edge', position: [1.5, 27.5, 0] }),
  ]);
  const p = ok(buttBiscuitPlan(d, ['S', 'R'], AUTO));
  expect(p.skipped).toEqual([]);
  return applyButtBiscuits(d, p);
};

/** Every miter slot of `b` grouped by its end, stored order: the joint each slot's lookup must give. */
const byEnd = (b: Board) => {
  const out = new Map<string, string[]>();
  for (const s of miterSlotsOf(b)) out.set(s.end, [...(out.get(s.end) ?? []), s.id]);
  return out;
};

describe('planSlotJoints: each joint kind, every part, every slot (spec §3)', () => {
  it('a splined frame: each slot gives `spline` and its part\'s slots at that end; the two ends are two joints', () => {
    const doc = splined();
    const look = planSlotJoints(doc, null);
    for (const b of doc.boards as Board[]) {
      const ends = byEnd(b);
      expect([...ends.keys()].sort()).toEqual(['max', 'min']);
      for (const s of miterSlotsOf(b)) expect(look(b.id, s.id, 'slot')).toEqual({ kind: 'spline', slots: ends.get(s.end) });
      const [a, z] = [look(b.id, ends.get('min')![0]!, 'slot'), look(b.id, ends.get('max')![0]!, 'slot')];
      expect(a).not.toEqual(z);
    }
  });

  it('a biscuited frame gives `miter-biscuit`', () => {
    const doc = biscuited();
    const look = planSlotJoints(doc, null);
    for (const b of doc.boards as Board[]) {
      const ends = byEnd(b);
      expect(miterSlotsOf(b).length).toBeGreaterThan(0);
      for (const s of miterSlotsOf(b)) expect(look(b.id, s.id, 'slot')).toEqual({ kind: 'miter-biscuit', slots: ends.get(s.end) });
    }
  });

  it('a face frame gives `face-biscuit`, the part\'s face slots at that face', () => {
    const doc = faceFrame();
    const look = planSlotJoints(doc, null);
    for (const b of doc.boards as Board[]) {
      const slots = biscuitSlotsOf(b);
      expect(slots.length).toBe(1);
      expect(look(b.id, slots[0]!.id, 'slot')).toEqual({ kind: 'face-biscuit', slots: [slots[0]!.id] });
    }
  });

  it('a keyed frame gives `key` under the `key` family, and nothing under `slot`', () => {
    const doc = keyed();
    const look = planSlotJoints(doc, null);
    for (const b of doc.boards as Board[]) {
      const ks = miterKeysOf(b);
      expect(ks.length).toBe(2);
      for (const k of ks) {
        expect(look(b.id, k.id, 'key')).toEqual({ kind: 'key', slots: ks.filter((x) => x.end === k.end).map((x) => x.id) });
        expect(look(b.id, k.id, 'slot')).toBeUndefined();
      }
    }
  });
});

describe('planSlotJoints: no pair, no joint (spec §2: the ONE recogniser decides)', () => {
  it('an unpaired slot (the partner\'s slots deleted) gives undefined; the part\'s other, still-paired end keeps its joint', () => {
    const doc = splined();
    const cut: SloydDocument = { ...doc, boards: (doc.boards as Board[]).map((b) => (b.id === 'T' ? { ...b, miterSlots: undefined } : b)) };
    const look = planSlotJoints(cut, null);
    // T is the top rail: the stiles' max ends meet it (L.max at the top left corner, R.max at the top right).
    for (const id of ['L', 'R']) {
      const b = cut.boards.find((x) => x.id === id) as Board;
      const ends = byEnd(b);
      for (const s of ends.get('max')!) expect(look(id, s, 'slot')).toBeUndefined();
      for (const s of ends.get('min')!) expect(look(id, s, 'slot')).toEqual({ kind: 'spline', slots: ends.get('min') });
    }
  });

  it('a faulted slot gives undefined, and so does its partner', () => {
    const doc = splined();
    const L = doc.boards.find((b) => b.id === 'L') as Board;
    const bad = { ...L, miterSlots: miterSlotsOf(L).map((s) => (s.end === 'max' ? { ...s, depth: 5 } : s)) };
    for (const s of bad.miterSlots.filter((x) => x.end === 'max')) expect(miterSlotFaults(bad, s).length).toBeGreaterThan(0);
    const faulted: SloydDocument = { ...doc, boards: doc.boards.map((b) => (b.id === 'L' ? bad : b)) };
    const look = planSlotJoints(faulted, null);
    for (const s of bad.miterSlots.filter((x) => x.end === 'max')) expect(look('L', s.id, 'slot')).toBeUndefined();
    const T = faulted.boards.find((b) => b.id === 'T') as Board;
    // The top rail's min end is the top left corner (it starts at x = 0, beside the left stile).
    for (const s of byEnd(T).get('min')!) expect(look('T', s, 'slot')).toBeUndefined();
    for (const s of byEnd(T).get('max')!) expect(look('T', s, 'slot')).toEqual({ kind: 'spline', slots: byEnd(T).get('max') });
  });

  it('a slot-free document: undefined for every call', () => {
    const doc = docOf(frameParts());
    const look = planSlotJoints(doc, null);
    for (const b of doc.boards) for (const f of ['slot', 'key'] as const) expect(look(b.id, 'anything', f)).toBeUndefined();
    expect(look('nope', 'x', 'slot')).toBeUndefined();
  });
});

describe('planSlotJoints: a joint is the entry split by PLACE, never by partner (spec §3, builder check 1)', () => {
  it('a shape-linked frame (stiles one Shape): each rail meets that Shape at both ends, and gives two joints of 2, never one of 4', () => {
    const linked = linkByRole(docOf(frame(2.5, 1.5)), new Map([['L', 'stile'], ['R', 'stile'], ['T', 'rail'], ['B', 'rail']]));
    // The premise: the stiles are one Shape's users; the rails are plain parts.
    const [L, R, T, B] = FR.map((id) => linked.boards.find((b) => b.id === id)!);
    expect(isShaped(L!) && isShaped(R!) && L.shape === R.shape).toBe(true);
    expect(isShaped(T!) || isShaped(B!)).toBe(false);
    const doc = applyBiscuits(linked, ok(biscuitPlan(linked, FR, AUTO)));
    const look = planSlotJoints(doc, null);
    for (const id of ['T', 'B']) {
      const b = doc.boards.find((x) => x.id === id) as Board;
      const ends = byEnd(b);
      expect([ends.get('min')!.length, ends.get('max')!.length]).toEqual([2, 2]);
      for (const s of miterSlotsOf(b)) expect(look(id, s.id, 'slot')).toEqual({ kind: 'miter-biscuit', slots: ends.get(s.end) });
    }
    // A stile, keyed through its Shape: both users agree, so the joint stands.
    const w = worldParts(doc).find((x) => x.id === 'L')!;
    const ends = byEnd(w);
    for (const s of miterSlotsOf(w)) expect(look('L', s.id, 'slot')).toEqual({ kind: 'miter-biscuit', slots: ends.get(s.end) });
  });
});

describe('planSlotJoints: every copy agrees, or no joint (spec §3, C4)', () => {
  it('a definition holding the biscuited frame, placed twice: the definition\'s lookup gives the joint', () => {
    const flat = biscuited();
    const d: Definition = { id: 'd', boards: flat.boards, instances: [], hardware: [] };
    const doc = docOf([], { definitions: [d], instances: [
      { id: 'i1', name: 'Frame', definition: 'd', position: [0, 0, 0], rotation: 0 },
      { id: 'i2', name: 'Frame 2', definition: 'd', position: [40, 0, 0], rotation: 0 },
    ] });
    const look = planSlotJoints(doc, { ...d, id: 'd' });
    for (const b of d.boards as Board[]) for (const s of miterSlotsOf(b)) expect(look(b.id, s.id, 'slot')).toEqual({ kind: 'miter-biscuit', slots: byEnd(b).get(s.end) });
    // The piece's lookup reaches the same stored slot through either copy's world path.
    const top = planSlotJoints(doc, null);
    for (const b of d.boards as Board[]) for (const s of miterSlotsOf(b)) {
      expect(top(`i1/${b.id}`, s.id, 'slot')).toEqual({ kind: 'miter-biscuit', slots: byEnd(b).get(s.end) });
      expect(top(`i2/${b.id}`, s.id, 'slot')).toEqual({ kind: 'miter-biscuit', slots: byEnd(b).get(s.end) });
    }
  });

  it('a definition of the rails used twice, stiles outside: joined where both copies meet stiles; one copy\'s stiles deleted gives undefined', () => {
    // Planned on the final tree: the rails' definition placed at x = 0 and x = 40, each copy between its own stiles.
    const [L, R, T, B] = frame(2);
    const [L2, R2] = frame(2, 0.75, 40, 'q');
    const d: Definition = { id: 'd', boards: [T!, B!], instances: [], hardware: [] };
    const at = (x: number, id: string) => ({ id, name: `Rails ${id}`, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const });
    const plain = docOf([L!, R!, L2!, R2!], { definitions: [d], instances: [at(0, 'i1'), at(40, 'i2')] });
    const doc = applyBiscuits(plain, ok(biscuitPlan(plain, allIds(plain), AUTO)));
    const rails = doc.definitions[0]!.boards as Board[];
    const def = { ...doc.definitions[0]!, id: 'd' };
    const both = planSlotJoints(doc, def);
    for (const b of rails) {
      expect(miterSlotsOf(b).length).toBeGreaterThan(0);
      for (const s of miterSlotsOf(b)) expect(both(b.id, s.id, 'slot')).toEqual({ kind: 'miter-biscuit', slots: byEnd(b).get(s.end) });
    }
    // Delete the SECOND copy's stiles: the first copy (i1, visited first) is still paired, the second is not, so no joint.
    const lone: SloydDocument = { ...doc, boards: doc.boards.filter((b) => b.id !== 'qL' && b.id !== 'qR') };
    expect(worldParts(lone).map((b) => b.id)).toEqual(['L', 'R', 'i1/T', 'i1/B', 'i2/T', 'i2/B']);
    const one = planSlotJoints(lone, { ...lone.definitions[0]!, id: 'd' });
    for (const b of rails) for (const s of miterSlotsOf(b)) expect(one(b.id, s.id, 'slot')).toBeUndefined();
    // The stiles that remain are stored once, so they keep their joints.
    const top = planSlotJoints(lone, null);
    const sL = lone.boards.find((b) => b.id === 'L') as Board;
    for (const s of miterSlotsOf(sL)) expect(top('L', s.id, 'slot')).toEqual({ kind: 'miter-biscuit', slots: byEnd(sL).get(s.end) });
  });

  it('the same definition placed once mirrored gives the same joint as unmirrored', () => {
    const d: Definition = { id: 'd', boards: biscuited().boards, instances: [], hardware: [] };
    const placed = (mirrored: boolean) => docOf([], { definitions: [d],
      instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [3, 0, 2], rotation: 0, ...(mirrored ? { mirrored: true as const } : {}) }] });
    const [plain, mirror] = [placed(false), placed(true)].map((doc) => planSlotJoints(doc, { ...d, id: 'd' }));
    for (const b of d.boards as Board[]) for (const s of miterSlotsOf(b)) {
      const want: SlotJoint = { kind: 'miter-biscuit', slots: byEnd(b).get(s.end)! };
      expect(plain!(b.id, s.id, 'slot')).toEqual(want);
      expect(mirror!(b.id, s.id, 'slot')).toEqual(want);
    }
  });

  it('mixed `acrossFrom` at one face, placed plain and mirrored along that across dimension: the copies list the slots in another order and still agree', () => {
    // A thick T (final review item 1): a 1 1/2" rail on edge, turned 90, its end on an upright stile's broad face; Rows 2 gives the
    // stile two slots at one station across its WIDTH, which is the upright stile's mirror dimension (`mirrorDim`). The planner
    // stores both `acrossFrom: 'min'`; the second is re-expressed from the max side (the same mouth: inset 3 − inset − short), so
    // the canonical order is [min, max] and the mirrored copy's flipped flags sort it [max, min].
    const plain = docOf([
      createBoard({ id: 'S', name: 'Stile', length: 30, width: 3, thickness: 0.75, posture: 'upright', position: [0, 0, 0] }),
      createBoard({ id: 'R', name: 'Rail', length: 20, width: 3, thickness: 1.5, posture: 'on-edge', rotation: 90, position: [0.75, 10, 0.75] }),
    ]);
    const p = ok(buttBiscuitPlan(plain, ['S', 'R'], { ...AUTO, rows: 2 }));
    expect(p.skipped).toEqual([]);
    const planned = applyButtBiscuits(plain, p).boards as Board[];
    const S0 = planned.find((b) => b.id === 'S')!;
    const [lo, hi] = biscuitSlotsOf(S0);
    expect([lo!.acrossFrom, hi!.acrossFrom, lo!.station, biscuitSlotsOf(S0).length]).toEqual(['min', 'min', hi!.station, 2]);
    const S = withBiscuitSlots(S0, [lo!, { ...hi!, acrossFrom: 'max', inset: S0.width - hi!.inset - hi!.short }]);
    const ids = biscuitSlotsOf(S).map((s) => s.id);
    expect(biscuitSlotsOf(S).map((s) => s.acrossFrom)).toEqual(['min', 'max']);
    expect(mirrorBiscuitSlots([...biscuitSlotsOf(S)], mirrorDim(S)).map((s) => s.id)).toEqual([...ids].reverse());
    for (const s of biscuitSlotsOf(S)) expect(biscuitSlotFaults(S, s, [])).toEqual([]);
    const boards = planned.map((b) => (b.id === 'S' ? S : b));
    const d: Definition = { id: 'd', boards, instances: [], hardware: [] };
    const doc = docOf([], { definitions: [d], instances: [
      { id: 'i1', name: 'T', definition: 'd', position: [0, 0, 0], rotation: 0 },
      { id: 'i2', name: 'T 2', definition: 'd', position: [40, 0, 0], rotation: 0, mirrored: true },
    ] });
    const look = planSlotJoints(doc, { ...d, id: 'd' });
    for (const id of ids) expect(look('S', id, 'slot')).toEqual({ kind: 'face-biscuit', slots: ids });
    const R = boards.find((b) => b.id === 'R')!;
    for (const s of biscuitSlotsOf(R)) expect(look('R', s.id, 'slot')).toEqual({ kind: 'face-biscuit', slots: biscuitSlotsOf(R).map((x) => x.id) });
  });
});

describe('planSlotJoints: once per document (the WeakMap memo)', () => {
  it('two lookups built from one document run the recognisers once; a new document runs them again', () => {
    for (const doc of [docOf(frameParts()), biscuited()]) {
      counted.biscuitJoints = 0;
      const a = planSlotJoints(doc, null);
      const b = planSlotJoints(doc, null);
      a('L', 'x', 'slot');
      b('R', 'y', 'slot');
      expect(counted.biscuitJoints).toBe(1);
      planSlotJoints({ ...doc }, null);
      expect(counted.biscuitJoints).toBe(2);
    }
  });
});

/*
 * Loose tenon callouts Task 1 (fu 904; spec §4.1): the lookup reads `looseTenonJoints`' pairs as kind `loose-tenon`, family
 * `mortise`, each part's mortises grouped by `face:from`. Fixtures: `looseTenonFixtures.ts`' door frame (four pairs, each stile's
 * two mortises in two joints) and the tenoned stool (blind mortises seated by CUT tenons: never loose).
 */
describe('planSlotJoints: loose tenons (fu 904)', () => {
  const frameDoc = (flat = doorFrame()) => docOf(flat.boards as Board[], { units: flat.units });
  const MORTISES: [string, string][] = [['stile-l', 'sl-b'], ['stile-l', 'sl-t'], ['stile-r', 'sr-b'], ['stile-r', 'sr-t'],
    ['rail-b', 'rb-0'], ['rail-b', 'rb-1'], ['rail-t', 'rt-0'], ['rail-t', 'rt-1']];

  it('every mortise of the door frame keys its own joint, kind loose-tenon', () => {
    const look = planSlotJoints(frameDoc(), null);
    for (const [part, id] of MORTISES) expect(look(part, id, 'mortise')).toEqual({ kind: 'loose-tenon', slots: [id] });
  });

  it('a mortise id asked in the slot or key family is not a joint', () => {
    const look = planSlotJoints(frameDoc(), null);
    for (const [part, id] of MORTISES) {
      expect(look(part, id, 'slot')).toBeUndefined();
      expect(look(part, id, 'key')).toBeUndefined();
    }
  });

  it('one pair broken (the rail mortise moved 0.1" along): both its halves undefined, the other six unchanged', () => {
    const flat = doorFrame();
    const rb0 = (flat.boards[2] as Board).mortises!.find((m) => m.id === 'rb-0')!;
    const look = planSlotJoints(frameDoc(withMortisePatch(flat, 2, 'rb-0', { station: rb0.station + 0.1 })), null);
    for (const [part, id] of MORTISES) {
      if (id === 'rb-0' || id === 'sl-b') expect(look(part, id, 'mortise')).toBeUndefined();
      else expect(look(part, id, 'mortise')).toEqual({ kind: 'loose-tenon', slots: [id] });
    }
  });

  it('mortises seated by cut tenons (the tenoned stool) are never loose', () => {
    const doc = tenonStoolDocument();
    const look = planSlotJoints(doc, null);
    const legs = worldParts(doc).filter((b) => (b.mortises ?? []).length > 0);
    expect(legs.length).toBeGreaterThan(0);
    for (const b of legs) for (const m of b.mortises!) expect(look(b.id, m.id, 'mortise')).toBeUndefined();
  });

  it('a definition of the rails placed twice: joined where both copies meet stiles; one copy\'s stiles gone gives undefined', () => {
    const [L, R, B, T] = doorFrame().boards as Board[];
    const shifted = (b: Board, id: string) => ({ ...b, id, name: `${b.name} 2`, position: [b.position[0] + 40, b.position[1], b.position[2]] as Board['position'] });
    const d: Definition = { id: 'd', boards: [B!, T!], instances: [], hardware: [] };
    const at = (x: number, id: string) => ({ id, name: `Rails ${id}`, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const });
    const doc = docOf([L!, R!, shifted(L!, 'qL'), shifted(R!, 'qR')], { definitions: [d], instances: [at(0, 'i1'), at(40, 'i2')] });
    const both = planSlotJoints(doc, { ...d, id: 'd' });
    for (const [part, id] of MORTISES.filter(([p]) => p.startsWith('rail'))) expect(both(part, id, 'mortise')).toEqual({ kind: 'loose-tenon', slots: [id] });
    const lone: SloydDocument = { ...doc, boards: doc.boards.filter((b) => b.id !== 'qL' && b.id !== 'qR') };
    const one = planSlotJoints(lone, { ...d, id: 'd' });
    for (const [part, id] of MORTISES.filter(([p]) => p.startsWith('rail'))) expect(one(part, id, 'mortise')).toBeUndefined();
    const top = planSlotJoints(lone, null);
    expect(top('stile-l', 'sl-b', 'mortise')).toEqual({ kind: 'loose-tenon', slots: ['sl-b'] });
  });

  it('the frame as a definition placed mirrored keys the same joints as unmirrored', () => {
    const d: Definition = { id: 'd', boards: doorFrame().boards as Board[], instances: [], hardware: [] };
    for (const mirrored of [false, true]) {
      const doc = docOf([], { definitions: [d],
        instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [3, 0, 2], rotation: 0, ...(mirrored ? { mirrored: true as const } : {}) }] });
      const look = planSlotJoints(doc, { ...d, id: 'd' });
      for (const [part, id] of MORTISES) expect(look(part, id, 'mortise')).toEqual({ kind: 'loose-tenon', slots: [id] });
    }
  });

  it('two mortises on one face in one joint form ONE joint (grouped by face:from)', () => {
    const flat = doorFrame();
    // A second pair on the bottom-left joint, 0.25" up the stile and across the rail's width (both copies of the section moved
    // the same world distance, so the mouths still coincide).
    const sl = (flat.boards[0] as Board).mortises!.find((m) => m.id === 'sl-b')!;
    const rb = (flat.boards[2] as Board).mortises!.find((m) => m.id === 'rb-0')!;
    const boards = (flat.boards as Board[]).map((b, i) => (i === 0 ? { ...b, mortises: [...b.mortises!, { ...sl, id: 'sl-b2', long: 0.75, station: sl.station - 0.5 }].map((m) => (m.id === 'sl-b' ? { ...m, long: 0.75, station: sl.station + 0.5 } : m)) }
      : i === 2 ? { ...b, mortises: [...b.mortises!, { ...rb, id: 'rb-02', long: 0.75, station: rb.station - 0.5 }].map((m) => (m.id === 'rb-0' ? { ...m, long: 0.75, station: rb.station + 0.5 } : m)) } : b));
    const look = planSlotJoints(docOf(boards, { units: flat.units }), null);
    expect(look('stile-l', 'sl-b', 'mortise')).toEqual({ kind: 'loose-tenon', slots: ['sl-b', 'sl-b2'] });
    expect(look('stile-l', 'sl-b2', 'mortise')).toEqual({ kind: 'loose-tenon', slots: ['sl-b', 'sl-b2'] });
    expect(look('rail-b', 'rb-02', 'mortise')).toEqual({ kind: 'loose-tenon', slots: ['rb-0', 'rb-02'] });
    expect(look('stile-l', 'sl-t', 'mortise')).toEqual({ kind: 'loose-tenon', slots: ['sl-t'] });
  });
});

/*
 * Dominos Task 4 (fu 899, Dominos spec §7): a loose joint's pairs split by `dominoOf` (THE decision): a Domino pair keys kind
 * `domino`, family `mortise`; anything else (a half-marked pair included) stays `loose-tenon`.
 */
describe('planSlotJoints: Dominos (fu 899)', () => {
  const frameDoc = (flat = dominoDoorFrame()) => docOf(flat.boards as Board[], { units: flat.units });
  const MORTISES: [string, string][] = [['stile-l', 'sl-b'], ['stile-l', 'sl-t'], ['stile-r', 'sr-b'], ['stile-r', 'sr-t'],
    ['rail-b', 'rb-0'], ['rail-b', 'rb-1'], ['rail-t', 'rt-0'], ['rail-t', 'rt-1']];

  it('every mortise of the Domino frame keys its own joint, kind domino, family mortise', () => {
    const look = planSlotJoints(frameDoc(), null);
    for (const [part, id] of MORTISES) {
      expect(look(part, id, 'mortise')).toEqual({ kind: 'domino', slots: [id] });
      expect(look(part, id, 'slot')).toBeUndefined();
    }
  });

  it('a half-marked pair (only the stile\'s half) is a loose tenon on BOTH sides; the others stay domino', () => {
    const look = planSlotJoints(frameDoc(dominoDoorFrame('5x30', MORTISES.map(([, id]) => id).filter((id) => id !== 'rb-0'))), null);
    expect(look('stile-l', 'sl-b', 'mortise')).toEqual({ kind: 'loose-tenon', slots: ['sl-b'] });
    expect(look('rail-b', 'rb-0', 'mortise')).toEqual({ kind: 'loose-tenon', slots: ['rb-0'] });
    expect(look('rail-b', 'rb-1', 'mortise')).toEqual({ kind: 'domino', slots: ['rb-1'] });
  });

  it('one Domino pair and one shop-made pair on one face: two joints, never one', () => {
    const flat = dominoDoorFrame('5x30', ['sl-b', 'rb-0', 'sl-t', 'rt-0', 'sr-b', 'rb-1', 'sr-t', 'rt-1']);
    const sl = (flat.boards[0] as Board).mortises!.find((m) => m.id === 'sl-b')!;
    const rb = (flat.boards[2] as Board).mortises!.find((m) => m.id === 'rb-0')!;
    const plain = (m: typeof sl, id: string, dz: number) => { const { domino: _d, ...r } = m; return { ...r, id, station: m.station + dz }; };
    const two = (b: Board, m: typeof sl, id: string): Board => ({ ...b, mortises: [...b.mortises!.map((x) => (x.id === m.id ? { ...x, station: m.station - 0.5 } : x)), plain(m, id, 0.5)] });
    const boards = (flat.boards as Board[]).map((b, i) => (i === 0 ? two(b, sl, 'sl-b2') : i === 2 ? two(b, rb, 'rb-02') : b));
    const look = planSlotJoints(frameDoc({ ...flat, boards }), null);
    expect(look('stile-l', 'sl-b', 'mortise')).toEqual({ kind: 'domino', slots: ['sl-b'] });
    expect(look('stile-l', 'sl-b2', 'mortise')).toEqual({ kind: 'loose-tenon', slots: ['sl-b2'] });
    expect(look('rail-b', 'rb-0', 'mortise')).toEqual({ kind: 'domino', slots: ['rb-0'] });
    expect(look('rail-b', 'rb-02', 'mortise')).toEqual({ kind: 'loose-tenon', slots: ['rb-02'] });
  });
});
