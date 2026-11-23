import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument } from './document';
import type { BiscuitSize, Board, HoleRow, MiterSlot, SloydDocument } from './types';
import { biscuitSpec } from './biscuitModel';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { biscuitSlotsOf, withBiscuitSlots } from './biscuitSlots';
import { biscuitFrame, centredBiscuitSlot } from './biscuitFixtures';
import { linksToShapes } from './linksToShapes';
import { miterSlotsOf, slotFace } from './miterSlots';
import { biscuitJoints } from './splines';
import { rail, stile as fstile } from './splineFixtures';
import { flatDocument, worldParts } from './tree';
import {
  applyBiscuits, applyButtBiscuits, biscuitAgainPlan, biscuitPlan, biscuitCorners, buttAgainPlan, buttBiscuitPlan, buttJoints, faceSlotsInContact,
  type BiscuitFields, type BiscuitPlan, type ButtPlan,
} from './biscuits';
import {
  BISCUIT_AGAIN_KEPT, BISCUIT_AGAIN_MIXED, BISCUIT_AGAIN_NOTHING, biscuitAgainLinked, biscuitAgainShared, biscuitAlreadySplined, buttAlreadyJoined,
  buttBiscuitedNote,
} from './biscuitText';

/*
 * Biscuit again Task 2 (spec §3, §4, C1–C3, C6, C9): re-planning already-biscuited joints. Expected numbers are arithmetic on the
 * biscuit table and the run (centred: the slot's middle within 1/32" of the run's middle, the grid's half step), never the
 * planner's own output.
 */

const T = 0.75;
const AUTO: BiscuitFields = { size: null, count: null };
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Again'), boards, ...over });
const ALL = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);
const part = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;
const slotIds = (b: Board) => biscuitSlotsOf(b).map((s) => s.id);
const setBoard = (doc: SloydDocument, id: string, o: Partial<Board>): SloydDocument =>
  ({ ...doc, boards: doc.boards.map((b) => (b.id === id ? { ...b, ...o } : b)) });

function butt(doc: SloydDocument, f: BiscuitFields = AUTO, ids = ALL(doc)): ButtPlan {
  const p = buttBiscuitPlan(doc, ids, f);
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
}
function buttAgain(doc: SloydDocument, f: BiscuitFields = AUTO, ids = ALL(doc)): ButtPlan {
  const p = buttAgainPlan(doc, ids, f);
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
}
/** The refusal, asserting the document is untouched. */
function refusal(doc: SloydDocument, run: () => unknown): unknown {
  const before = JSON.stringify(doc);
  const r = run();
  expect(JSON.stringify(doc)).toBe(before);
  return r;
}
/** Every face slot on every part of `after` fault-free, and every slot in exactly one FACE pair of `biscuitJoints`. */
function soundFace(after: SloydDocument) {
  const flat = flatDocument(after);
  for (const b of flat.boards) for (const s of biscuitSlotsOf(b)) expect(biscuitSlotFaults(b, s, after.bandTypes)).toEqual([]);
  const paired = biscuitJoints(flat).flatMap((j) => j.pairs.filter((x) => x.kind === 'face')
    .flatMap((x) => [`${flat.boards[j.a]!.id}/${x.sa}`, `${flat.boards[j.b]!.id}/${x.sb}`]));
  const all = flat.boards.flatMap((b) => slotIds(b).map((id) => `${b.id}/${id}`));
  expect([...paired].sort()).toEqual([...all].sort());
}

// `biscuits.butt.test.ts`' face-frame pair: a rail `w` wide on edge, its end on a 1 1/2" stile's edge (y 30 − w .. 30).
const stile = () => createBoard({ id: 'S', name: 'Left stile', length: 30, width: 1.5, thickness: T, posture: 'upright', position: [0, 0, 0] });
const railAt = (id: string, name: string, w: number, y: number) =>
  createBoard({ id, name, length: 20, width: w, thickness: T, posture: 'on-edge', position: [1.5, y, 0] });
const pair = (w: number) => docOf([stile(), railAt('R', 'Top rail', w, 30 - w)]);
const biscuited = (doc: SloydDocument, f: BiscuitFields = AUTO) => applyButtBiscuits(doc, butt(doc, f));

// `biscuits.butt.test.ts`' carcase: a bottom, two upright sides, a top; `d` deep.
const side = (id: string, name: string, x: number, d: number) =>
  createBoard({ id, name, length: 30, width: d, thickness: T, posture: 'upright', rotation: 90, position: [x, T, 0] });
const flatP = (id: string, name: string, y: number, d: number, len = 36, x = 0) =>
  createBoard({ id, name, length: len, width: d, thickness: T, position: [x, y, 0] });
const carcase = (d: number) => [flatP('B', 'Bottom', 0, d), side('L', 'Left', 0, d), side('R', 'Right', 36 - T, d), flatP('T', 'Top', 30 + T, d)];

describe('buttAgainPlan (spec §4)', () => {
  it('a 2 1/2" rail biscuited (#0), made 3" wide: Auto keeps #0, the old slots go, the new one is centred on the 3" run', () => {
    const doc0 = biscuited(pair(2.5));
    const oldR = slotIds(part(doc0, 'R'));
    const oldS = slotIds(part(doc0, 'S'));
    expect(biscuitSlotsOf(part(doc0, 'R')).map((s) => s.biscuit)).toEqual(['0']);
    const doc = setBoard(doc0, 'R', { width: 3, position: [1.5, 27, 0] });
    // The joint is still found, by contact, and its old slots are in it.
    const js = buttJoints(flatDocument(doc), ['S', 'R']);
    if (typeof js === 'string') throw new Error(js);
    expect(js).toHaveLength(1);
    expect(js[0]!.sides.map((s) => faceSlotsInContact(s).length)).toEqual([1, 1]);
    // A fresh Auto on this run would take a #20 (the measured 3" row); Again keeps #0.
    const p = buttAgain(doc);
    expect(p.joints).toBe(1);
    expect(p.sizes).toEqual(['0']);
    expect(p.skipped).toEqual([]);
    const after = applyButtBiscuits(doc, p);
    const rs = biscuitSlotsOf(part(after, 'R'));
    expect(rs.map((s) => s.biscuit)).toEqual(['0']);
    expect(rs.some((s) => oldR.includes(s.id))).toBe(false);
    expect(slotIds(part(after, 'S')).some((id) => oldS.includes(id))).toBe(false);
    // Count Auto: round(3" / 6") is 0, so one. Centred on the 3" run (old: 3/16" + long/2 off-centre).
    const long = biscuitSpec('0').long;
    expect(Math.abs(rs[0]!.station + long / 2 - 1.5)).toBeLessThanOrEqual(1 / 32 + 1e-9);
    expect(Math.abs(biscuitSlotsOf(part(doc, 'R'))[0]!.station + long / 2 - 1.5)).toBeGreaterThan(1 / 32);
    soundFace(after);
  });

  it('the same rail, a typed #20: #20 (a typed Size replaces the kept one)', () => {
    const doc = setBoard(biscuited(pair(2.5)), 'R', { width: 3, position: [1.5, 27, 0] });
    const p = buttAgain(doc, { size: '20', count: null });
    expect(p.sizes).toEqual(['20']);
    const after = applyButtBiscuits(doc, p);
    expect(biscuitSlotsOf(part(after, 'R')).map((s) => s.biscuit)).toEqual(['20']);
    soundFace(after);
  });

  it('Count Auto re-counts: a carcase biscuited 11 1/4" deep, made 18" deep: two per joint become three', () => {
    const doc0 = biscuited(docOf(carcase(11.25)));
    expect(biscuitSlotsOf(part(doc0, 'L')).length).toBe(2 * 2);   // round(11.25 / 6) = 2, two joints on Left
    let doc = doc0;
    for (const id of ['B', 'L', 'R', 'T']) doc = setBoard(doc, id, { width: 18 });
    const p = buttAgain(doc);
    expect(p.joints).toBe(4);
    const after = applyButtBiscuits(doc, p);
    expect(biscuitSlotsOf(part(after, 'L')).length).toBe(2 * Math.round(18 / 6));
    expect(new Set(biscuitSlotsOf(part(after, 'L')).map((s) => s.biscuit))).toEqual(new Set(biscuitSlotsOf(part(doc0, 'L')).map((s) => s.biscuit)));
    soundFace(after);
  });

  it('FF kept: a 1 1/2" rail biscuited at FF, Again at Auto: FF again, not skipped', () => {
    const doc0 = biscuited(pair(1.5), { size: 'FF', count: null });
    expect(biscuitSlotsOf(part(doc0, 'R')).map((s) => s.biscuit)).toEqual(['FF']);
    const p = buttAgain(doc0);
    expect(p.skipped).toEqual([]);
    expect(p.sizes).toEqual(['FF']);
    const after = applyButtBiscuits(doc0, p);
    expect(biscuitSlotsOf(part(after, 'R')).map((s) => s.biscuit)).toEqual(['FF']);
    soundFace(after);
  });

  it('a kept #0 joint, a typed #20 on a wide rail: #20 (Size typed honoured over the kept size)', () => {
    const doc = biscuited(pair(3), { size: '0', count: null });
    const after = applyButtBiscuits(doc, buttAgain(doc, { size: '20', count: null }));
    expect(biscuitSlotsOf(part(after, 'S')).map((s) => s.biscuit)).toEqual(['20']);
  });

  it('a joint whose old slots hold two sizes (by hand) keeps the LARGEST on Auto', () => {
    const doc0 = biscuited(pair(3), { size: '0', count: null });
    const S = doc0.boards.find((b) => b.id === 'S')! as Board;
    const sp = biscuitSpec('20');
    const doc = setBoard(doc0, 'S', withBiscuitSlots(S, biscuitSlotsOf(S).map((x) => ({ ...x, long: sp.long, short: sp.short, depth: sp.depth, biscuit: '20' as const }))));
    // The rail (the finder's first side) still holds the #0.
    expect(biscuitSlotsOf(part(doc, 'R')).map((s) => s.biscuit)).toEqual(['0']);
    expect(buttAgain(doc).sizes).toEqual(['20']);
  });

  it('the fixed point: a stile with two rails; the bottom made too narrow keeps its old slots, the top is re-planned against them', () => {
    const doc0 = biscuited(docOf([stile(), railAt('R1', 'Top rail', 2.5, 27.5), railAt('R2', 'Bottom rail', 2.5, 0)]));
    const oldS = biscuitSlotsOf(part(doc0, 'S'));
    expect(oldS.map((s) => s.biscuit)).toEqual(['0', '0']);
    const oldR1 = slotIds(part(doc0, 'R1'));
    const oldR2 = slotIds(part(doc0, 'R2'));
    const doc = setBoard(doc0, 'R2', { width: 2.2 });
    // Both joints still found by contact, each with its old slots on both sides.
    const js = buttJoints(flatDocument(doc), ALL(doc));
    if (typeof js === 'string') throw new Error(js);
    expect(js).toHaveLength(2);
    for (const j of js) expect(j.sides.map((s) => faceSlotsInContact(s).length)).toEqual([1, 1]);
    const r2OnS = js.find((j) => j.a === 'R2' || j.b === 'R2')!.sides.find((s) => s.b.id === 'S')!;
    const keptOnS = faceSlotsInContact(r2OnS).map((s) => s.id);

    const p = buttAgain(doc);
    expect(p.joints).toBe(1);
    expect(p.skipped).toHaveLength(1);
    expect(p.skipped[0]!.a).toBe('Bottom rail');
    expect(p.skipped[0]!.reason.endsWith(BISCUIT_AGAIN_KEPT)).toBe(true);
    expect(buttBiscuitedNote(p.joints, p.sizes, p.skipped).endsWith(' — its old biscuits are kept.')).toBe(true);
    const after = applyButtBiscuits(doc, p);
    // R2 is untouched; its partner's slots on the stile are still there, the top rail's old ones are gone.
    expect(part(after, 'R2')).toEqual(part(doc, 'R2'));
    expect(slotIds(part(after, 'R2'))).toEqual(oldR2);
    const finalS = biscuitSlotsOf(part(after, 'S'));
    for (const id of keptOnS) expect(finalS.map((s) => s.id)).toContain(id);
    expect(finalS).toHaveLength(2);
    expect(slotIds(part(after, 'R1')).some((id) => oldR1.includes(id))).toBe(false);
    // The stile's final list, kept and new slots together, is fault-free.
    const S = part(after, 'S');
    for (const s of finalS) expect(biscuitSlotFaults(S, s, after.bandTypes)).toEqual([]);
  });

  it('a contact with another feature (a bore in the stile\'s edge): skipped as already joined, its old slots kept', () => {
    const doc0 = biscuited(pair(2.5));
    const bore: HoleRow = { id: 'h', face: 'width', from: 'max', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min', station: 27.6, count: 1, pitch: 0, acrossFrom: 'min', inset: T / 2 };
    const doc = setBoard(doc0, 'S', { holes: [bore] });
    const p = buttAgain(doc);
    expect(p.joints).toBe(0);
    expect(p.parts.size).toBe(0);
    expect(p.skipped).toEqual([{ a: 'Top rail', b: 'Left stile', reason: buttAlreadyJoined('Left stile', 'width', 'max') + BISCUIT_AGAIN_KEPT }]);
    expect(applyButtBiscuits(doc, p)).toBe(doc);
  });

  it('nothing biscuited: refuses; a never-biscuited joint beside a biscuited one is not touched', () => {
    const doc = docOf(carcase(11.25));
    expect(refusal(doc, () => buttAgainPlan(doc, ALL(doc), AUTO))).toBe(BISCUIT_AGAIN_NOTHING);
    const one = applyButtBiscuits(doc, butt(doc, AUTO, ['B', 'L']));
    const p = buttAgain(one, AUTO, ['B', 'L', 'R']);
    expect(p.joints).toBe(1);
    expect(p.parts.has('R')).toBe(false);
    const after = applyButtBiscuits(one, p);
    expect(slotIds(part(after, 'R'))).toEqual([]);
  });

  describe('shared storage (C9)', () => {
    // Two stiles, two identical rails linked as a Shape.
    const linkedPair = () => {
      const raw = docOf([
        stile(), railAt('R', 'Top rail', 2.5, 27.5),
        { ...stile(), id: 'S2', name: 'Right stile', position: [40, 0, 0] as [number, number, number] },
        { ...railAt('R2', 'Top rail 2', 2.5, 27.5), position: [41.5, 27.5, 0] as [number, number, number] },
      ]);
      const doc = migrateDocument(linksToShapes(raw, new Map([[raw.boards[1]!, 'L'], [raw.boards[3]!, 'L']])));
      expect(doc.shapes).toHaveLength(1);
      return biscuited(doc);
    };
    it('a Shape user whose sharer is not selected refuses, naming it; nothing changes', () => {
      const doc = linkedPair();
      expect(slotIds(part(doc, 'R')).length).toBe(1);
      expect(refusal(doc, () => buttAgainPlan(doc, ['S', 'R'], AUTO))).toBe(biscuitAgainLinked('Top rail', 'Top rail 2'));
      expect(biscuitAgainLinked('Top rail', 'Top rail 2')).toBe('Top rail is linked to Top rail 2, which isn\'t selected — select it too.');
    });
    it('every sharer selected: both joints re-planned (a typed Size), one list each, sound', () => {
      const doc = linkedPair();
      const p = buttAgain(doc, { size: 'FF', count: null });
      expect(p.joints).toBe(2);
      const after = applyButtBiscuits(doc, p);
      expect(biscuitSlotsOf(part(after, 'R')).map((s) => s.biscuit)).toEqual(['FF']);
      expect(biscuitSlotsOf(part(after, 'R2')).map((s) => s.biscuit)).toEqual(['FF']);
      soundFace(after);
    });
  });
});

describe('biscuitAgainPlan (spec §4, miters)', () => {
  const FRAME = ['L', 'R', 'T', 'B'];
  function again(doc: SloydDocument, f: BiscuitFields = AUTO, ids = FRAME): BiscuitPlan {
    const p = biscuitAgainPlan(doc, ids, f);
    if (typeof p === 'string') throw new Error(`refused: ${p}`);
    return p;
  }
  const OLD = new Set(['kmin', 'kmax']);
  /** The written document: no old id left, every biscuit slot of `size`, `n` per corner, four miter joints of n pairs. */
  function soundMiter(doc: SloydDocument, p: BiscuitPlan, size: BiscuitSize, n: number) {
    const after = applyBiscuits(doc, p);
    const flat = flatDocument(after);
    for (const id of FRAME) {
      const ss = miterSlotsOf(part(after, id));
      expect(ss.some((s) => OLD.has(s.id))).toBe(false);
      expect(ss.map((s) => s.biscuit)).toEqual(Array(2 * n).fill(size));
    }
    const js = biscuitJoints(flat);
    expect(js).toHaveLength(4);
    for (const j of js) expect(j.pairs.filter((x) => x.kind === 'miter' && x.size === size)).toHaveLength(n);
    return after;
  }

  it('a #0 frame (a fresh Auto would take #10): Auto keeps #0, one per corner re-counted', () => {
    const doc = docOf(biscuitFrame('0'));
    const p = again(doc);
    expect(p.size).toBe('0');
    expect(p.corners).toBe(4);
    soundMiter(doc, p, '0', p.perCorner!);
  });

  it('a resize: the #10 frame made 2 1/2" wide (stored width and position edited, its miters as stored): the corners are still found; Auto keeps #10, re-centred', () => {
    const doc0 = docOf(biscuitFrame('10'));
    const moved: Record<string, [number, number, number]> = { R: [9.5, 0, 0], T: [0, 9.5, 0] };
    let doc = doc0;
    for (const id of FRAME) doc = setBoard(doc, id, { width: 2.5, ...(moved[id] ? { position: moved[id] } : {}) });
    const cs = biscuitCorners(flatDocument(doc), FRAME);
    if (typeof cs === 'string') throw new Error(cs);
    expect(cs).toHaveLength(4);
    const long = biscuitSpec('10').long;
    const off = (b: Board, x: MiterSlot) => Math.abs(x.station! + long / 2 - slotFace(b, x.end)!.U / 2);
    // The old slots were centred on the 2" miter face: on the 2 1/2" one they sit off-centre.
    for (const id of FRAME) for (const x of miterSlotsOf(part(doc, id))) expect(off(part(doc, id), x)).toBeGreaterThan(1 / 32);
    const p = again(doc);
    expect(p.size).toBe('10');
    expect(p.corners).toBe(4);
    const after = soundMiter(doc, p, '10', p.perCorner!);
    for (const id of FRAME) for (const x of miterSlotsOf(part(after, id))) expect(off(part(after, id), x)).toBeLessThanOrEqual(1 / 32 + 1e-9);
  });

  it('a typed Count 2 on a 4" frame biscuited #0: two per corner, the kept size (a fresh Auto would take #20)', () => {
    const parts = [fstile('L', 'Left', 0, -1, { width: 4 }), fstile('R', 'Right', 8, 1, { width: 4 }), rail('T', 'Top', true, { width: 4 }), rail('B', 'Bottom', false, { width: 4 })];
    const doc0 = docOf(parts);
    const fresh = biscuitPlan(doc0, FRAME, { size: '0', count: 1 });
    if (typeof fresh === 'string') throw new Error(fresh);
    const doc = applyBiscuits(doc0, fresh);
    const old = new Set(FRAME.flatMap((id) => miterSlotsOf(part(doc, id)).map((s) => s.id)));
    expect(old.size).toBeGreaterThan(0);
    expect((biscuitPlan(doc0, FRAME, AUTO) as BiscuitPlan).size).toBe('20');
    const p = again(doc, { size: null, count: 2 });
    for (const id of FRAME) expect(miterSlotsOf(p.parts.get(id)!).some((s) => old.has(s.id))).toBe(false);
    expect(p.perCorner).toBe(2);
    soundMiter(doc, p, '0', 2);
  });

  it('a kept #0 frame, a typed #10: #10', () => {
    const doc = docOf(biscuitFrame('0'));
    const p = again(doc, { size: '10', count: null });
    expect(p.size).toBe('10');
    soundMiter(doc, p, '10', p.perCorner!);
  });

  it('mixed kept sizes refuse at Auto; a typed Size plans them', () => {
    const parts = biscuitFrame('10');
    const doc0 = docOf(parts);
    const cs = biscuitCorners(flatDocument(doc0), FRAME);
    if (typeof cs === 'string') throw new Error(cs);
    // The corner at Left's max end, both sides #0.
    const c = cs.find((x) => x.sides.some((s) => s.b.id === 'L' && s.end === 'max'))!;
    let doc = doc0;
    for (const s of c.sides) {
      const b = doc.boards.find((x) => x.id === s.b.id)! as Board;
      const ss = miterSlotsOf(b).map((x) => (x.end === s.end ? centredBiscuitSlot(b, x.id, s.end, '0') : x));
      doc = setBoard(doc, b.id, { miterSlots: ss });
    }
    expect(refusal(doc, () => biscuitAgainPlan(doc, FRAME, AUTO))).toBe(BISCUIT_AGAIN_MIXED);
    expect(again(doc, { size: '0', count: null }).size).toBe('0');
  });

  it('the restriction: a never-biscuited corner splined at both ends is not looked at; the other three are re-planned', () => {
    const doc0 = docOf(biscuitFrame('10'));
    const cs = biscuitCorners(flatDocument(doc0), FRAME);
    if (typeof cs === 'string') throw new Error(cs);
    const c = cs.find((x) => x.sides.some((s) => s.b.id === 'L' && s.end === 'max'))!;
    let doc = doc0;
    for (const s of c.sides) {
      const b = doc.boards.find((x) => x.id === s.b.id)! as Board;
      const { biscuit: _b, ...plain } = centredBiscuitSlot(b, 'sp', s.end, '10');
      doc = setBoard(doc, b.id, { miterSlots: [...miterSlotsOf(b).filter((x) => x.end !== s.end), plain as MiterSlot] });
    }
    expect(biscuitPlan(doc, FRAME, AUTO)).toBe(biscuitAlreadySplined('Left', 'max'));
    const p = again(doc);
    expect(p.corners).toBe(3);
    const after = applyBiscuits(doc, p);
    for (const s of c.sides) expect(miterSlotsOf(part(after, s.b.id)).filter((x) => x.end === s.end)).toEqual(miterSlotsOf(part(doc, s.b.id)).filter((x) => x.end === s.end));
  });

  it('a corner with a spline slot at an end refuses as today, nothing changes', () => {
    const parts = biscuitFrame('10');
    const L = parts[0]!;
    const { biscuit: _b, ...plain } = centredBiscuitSlot(L, 's1', 'max', '10');
    parts[0] = { ...L, miterSlots: [...miterSlotsOf(L), plain as MiterSlot] };
    const doc = docOf(parts);
    expect(refusal(doc, () => biscuitAgainPlan(doc, FRAME, AUTO))).toBe(biscuitAlreadySplined('Left', 'max'));
  });

  it('nothing biscuited refuses', () => {
    const doc = docOf(biscuitFrame('10').map((b) => { const { miterSlots: _m, ...rest } = b; return rest as Board; }));
    expect(refusal(doc, () => biscuitAgainPlan(doc, FRAME, AUTO))).toBe(BISCUIT_AGAIN_NOTHING);
  });

  it('a Shape user whose sharer is not selected refuses with the linked sentence', () => {
    const parts = biscuitFrame('10');
    const T0 = parts[2]!;
    const spare: Board = { ...T0, id: 'X', name: 'Spare', position: [40, 40, 0] };
    const raw = docOf([...parts, spare]);
    const doc = migrateDocument(linksToShapes(raw, new Map([[raw.boards[2]!, 'K'], [raw.boards[4]!, 'K']])));
    expect(doc.shapes).toHaveLength(1);
    expect(refusal(doc, () => biscuitAgainPlan(doc, FRAME, AUTO))).toBe(biscuitAgainLinked('Top', 'Spare'));
  });
});

/**
 * Code review M8 (found in R4, fixed in R5): two joints that share ONE old slot (two parts overlapping where they meet a third) made
 * Biscuit again strip the shared slot for the joint it re-planned while keeping the other, and the planner's output assertion THREW
 * out of the click handler. Refused whole, before any planning, naming the parts.
 */
describe('Biscuit again on butt joints that share a slot (M8)', () => {
  const leg = createBoard({ id: 'leg', name: 'Leg', posture: 'upright', length: 28, width: 1.75, thickness: 1.75, position: [0, 0, 0] });
  const ap = createBoard({ id: 'ap', name: 'Apron', posture: 'on-edge', length: 20, width: 4, thickness: 0.75, position: [1.75, 20, 0.5] });
  const biscuited = () => {
    const one = migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('M8'), boards: [leg, ap] })));
    const p = buttBiscuitPlan(one, ['leg', 'ap'], { size: null, count: null });
    if (typeof p === 'string') throw new Error(p);
    return applyButtBiscuits(one, p);
  };
  for (const [label, keepSlot] of [['the copy carries the apron\'s slot', true], ['the copy has no slot', false]] as const) {
    it(`a coincident copy of the apron (${label}): refused, naming both aprons and the leg; nothing thrown`, () => {
      const done = biscuited();
      const apNow = done.boards.find((b) => b.id === 'ap') as Board;
      const copy = keepSlot ? { ...apNow, id: 'dup', name: 'Apron (1)' } : { ...withBiscuitSlots(apNow, []), id: 'dup', name: 'Apron (1)' };
      const doc = migrateDocument(JSON.parse(JSON.stringify({ ...done, boards: [...done.boards, copy] })));
      expect(buttAgainPlan(doc, ['leg', 'ap', 'dup'], { size: null, count: null })).toBe(biscuitAgainShared('Apron', 'Apron (1)', 'Leg'));
    });
  }
  it('one apron alone still biscuits again', () => {
    const done = biscuited();
    const r = buttAgainPlan(done, ['leg', 'ap'], { size: null, count: null });
    expect(typeof r === 'string' ? r : r.joints).toBe(1);
  });
});
