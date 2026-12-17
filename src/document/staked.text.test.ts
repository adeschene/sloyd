import { describe, expect, it } from 'vitest';
import type { Board, SloydDocument } from './types';
import { createBoard, createDocument, migrateDocument } from './document';
import { chooseFace, leanMap, slopeOf } from './lean';
import { levelPlan } from './levelEnds';
import { levelFaces } from './leanContacts';
import { worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { stoolDocument } from './stoolFixture';
import { isSocketOf, socketPlan } from './legSockets';
import { builtTenons } from './roundTenons';
import { socketPinFarWall } from './socketPins';
import { defaultRoundPin, roundPinPlan, roundPinView } from './roundPinPlan';
import { faceOptionText, holeLine } from './holeText';
import { roundPinSideOption, tenonPinWords } from './tenonText';
import { IMPERIAL } from '../units/length';
import { MIN_PIN_SKIN } from './mortises';

// fu 1106 (staked pins spec K9, K10; plan Task 6): the defaults, the view and the words.
const world = (doc: SloydDocument) => worldParts(doc);
const seatOf = (doc: SloydDocument) => world(doc).find((b) => b.name === 'Seat')!;
const leg = (doc: SloydDocument) => world(doc).find((b) => b.name === 'Front right')!;
function bored(): SloydDocument {
  const doc = stoolDocument();
  const seat = seatOf(doc);
  const p = socketPlan(doc, seat.id, 1, true);
  if (typeof p === 'string') throw new Error(p);
  const legs = new Map((p.legs ?? []).map((l) => [l.id, l.patch]));
  return mapWorld(doc, (ws) => ws.map((b) => (b.id === seat.id ? { ...b, holes: p.holes } : legs.has(b.id) ? { ...b, ...legs.get(b.id)! } : b)));
}
const doc = bored();
const tid = builtTenons(leg(doc))[0]!.id;

describe('defaults on a staked joint (K10)', () => {
  const d = defaultRoundPin(doc, leg(doc).id, tid, IMPERIAL)!;

  it('the joint is staked: no Draw', () => expect(roundPinView(doc, leg(doc).id, tid)!.noDraw).toBe(true));

  it('bored from the side with the shortest stop, at far wall + d + 1/16, snapped up to 1/16, under the part less the skin', () => {
    const v = roundPinView(doc, leg(doc).id, tid)!;
    expect(d.across).toBe(v.sides[0]!.across);
    expect(d.from).toBe(v.sides[0]!.from);
    // Front right sits at (+5, +5): its near edges are the seat's max sides.
    expect(d.from).toBe('max');
    expect(['length', 'width']).toContain(d.across);
    // The row as the writer stores it (`at` is from the face the tenon ENTERS; the row's pinAt from its own mouth).
    const next = roundPinPlan(doc, leg(doc).id, tid, d) as SloydDocument;
    const seat = seatOf(next);
    const row = seat.holes.find((r) => isSocketOf(seat, r, leg(next)))!;
    expect(row.pinDepth).toBe(d.depth);
    const want = Math.ceil((socketPinFarWall(seat, row)! + d.diameter + 1 / 16) * 16 - 1e-9) / 16;
    expect(d.depth).toBe(want);
    expect(d.depth!).toBeLessThanOrEqual(seat.width - MIN_PIN_SKIN);
    expect(d.draw).toBe(0);
  });

  it('the default pins', () => {
    const next = roundPinPlan(doc, leg(doc).id, tid, d);
    expect(typeof next).not.toBe('string');
  });

  it('the view: no Draw on a staked joint; sides carry their stopped length, shortest first', () => {
    const v = roundPinView(doc, leg(doc).id, tid)!;
    expect(v.noDraw).toBe(true);
    const stopped = v.sides.map((s) => s.stoppedLength);
    expect(stopped.every((x) => x === undefined || x > 0)).toBe(true);
    const defined = stopped.filter((x): x is number => x !== undefined);
    expect(defined).toEqual([...defined].sort((p, q) => p - q));
    expect(v.sides[0]).toMatchObject({ across: d.across, from: d.from, stoppedLength: d.depth });
  });

  it('the stored pin reads back with its depth', () => {
    const next = roundPinPlan(doc, leg(doc).id, tid, d) as SloydDocument;
    const v = roundPinView(next, leg(next).id, tid)!;
    expect(v.stored?.depth).toBe(d.depth);
    expect(v.state).toEqual({ state: 'pinned' });
  });
});

describe('the words (drafts, K12)', () => {
  it('a stopped side option', () => {
    expect(roundPinSideOption('width', 'min', '2-3/4"', true)).toBe(`${faceOptionText('width', 'min')}, 2-3/4" deep`);
    expect(roundPinSideOption('width', 'min', '14"')).toMatch(/, 14" through$/);
  });

  it('the seat row\'s line names its stop; the leg\'s names its angle', () => {
    const d = defaultRoundPin(doc, leg(doc).id, tid, IMPERIAL)!;
    const next = roundPinPlan(doc, leg(doc).id, tid, d) as SloydDocument;
    const seat = seatOf(next);
    const row = seat.holes.find((r) => r.pinDepth !== undefined && isSocketOf(seat, r, leg(next)))!;
    expect(holeLine(seat, row, IMPERIAL)).toMatch(/, stopped \S+ deep from the (length max end|width max side)$/);
    const t = builtTenons(leg(next))[0]!;
    expect(tenonPinWords(t, IMPERIAL)).toMatch(/^, bored \d+(\.\d)?° off square for a 1\/4" pin \S+ from the shoulder$/);
    expect(tenonPinWords({ ...t, pinTilt: undefined, pinTurn: undefined }, IMPERIAL)).toMatch(/^, bored for a 1\/4" pin/);
  });

  // fu 1116 (f): the seat's tilted bore printed `13.0°` beside the leg's `13°` (two formatters); both are `tiltAngleText` now.
  // (A rake-and-splay leg's pin angle off its tenon and its seat bore's resultant are different angles: only the format is shared.)
  it('a whole-degree pin tilt prints at the seat bore\'s 0.1° (`13.0°`), as `tiltText` prints the seat row', () => {
    const t = builtTenons(leg(doc))[0]!;
    expect(tenonPinWords({ ...t, pinDiameter: 0.25, pinAt: 0.75, pinAcross: 'width', pinTilt: 13 }, IMPERIAL)).toMatch(/^, bored 13\.0° off square for/);
    expect(tenonPinWords({ ...t, pinDiameter: 0.25, pinAt: 0.75, pinAcross: 'width', pinTilt: -12.84 }, IMPERIAL)).toMatch(/^, bored 12\.8° off square for/);
  });
});

describe('a side with no room to stop (K10: under the part less the skin)', () => {
  it('a socket 3/4" from the seat\'s max width edge: the min side cannot stop, the others can', () => {
    // A 1-1/2" leg leaning 12° outward along world z under a 30 × 30 seat, its socket's mouth centre 3/4" from the max edge.
    const s = slopeOf(12);
    const l = level(createBoard({ id: 'leg', name: 'Leg', length: 16, width: 1.5, thickness: 1.5, posture: 'upright', position: [-0.75, 0, -0.75],
      lean: { x: 0, z: s, face: chooseFace(createBoard({ posture: 'upright' }), 0, s) } }));
    const p = leanMap(l)!.pivot;
    const top = levelFaces(l).find((f) => f.up)!.y;
    const seat = createBoard({ id: 'seat', name: 'Seat', length: 30, width: 30, thickness: 1.5, posture: 'flat', position: [p[0] - 15, top, p[2] + 0.75 - 30] });
    const d0 = migrateDocument({ ...createDocument('Edge'), boards: [l, seat] });
    const sp = socketPlan(d0, 'seat', 1, true);
    if (typeof sp === 'string') throw new Error(sp);
    const legs = new Map((sp.legs ?? []).map((x) => [x.id, x.patch]));
    const d1 = mapWorld(d0, (ws) => ws.map((b) => (b.id === 'seat' ? { ...b, holes: sp.holes } : legs.has(b.id) ? { ...b, ...legs.get(b.id)! } : b)));
    const lg = worldParts(d1).find((b) => b.name === 'Leg')!;
    const v = roundPinView(d1, lg.id, builtTenons(lg)[0]!.id)!;
    const side = (across: string, from: string) => v.sides.find((x) => x.across === across && x.from === from)!;
    expect(side('width', 'min').stoppedLength).toBeUndefined();
    for (const [a, f] of [['width', 'max'], ['length', 'min'], ['length', 'max']]) expect(side(a!, f!).stoppedLength, `${a} ${f}`).toBeDefined();
  });
});

function level(b: Board): Board {
  const q = levelPlan(b, IMPERIAL);
  if (typeof q === 'string') throw new Error(q);
  return { ...b, length: q.length, position: q.position, angleCuts: q.angleCuts };
}

describe('re-pinning a misaligned staked joint (K11; found in the browser check)', () => {
  it('the view reports no draw on a joint that takes none, so re-picking the shown pin re-pins it', () => {
    const d = defaultRoundPin(doc, leg(doc).id, tid, IMPERIAL)!;
    const pinned = roundPinPlan(doc, leg(doc).id, tid, d) as SloydDocument;
    // The leg's tenon pin moved 1/32" along the axis: what a changed rake leaves behind.
    const moved = mapWorld(pinned, (ws) => ws.map((b) => (b.name === 'Front right' || b.name === 'Back left'
      ? { ...b, tenons: (b.tenons ?? []).map((t) => (t.pinAt !== undefined ? { ...t, pinAt: t.pinAt + 1 / 32 } : t)) } : b)));
    const v = roundPinView(moved, leg(moved).id, tid)!;
    expect(v.state).toEqual({ state: 'misaligned' });
    expect(v.stored!.draw).toBe(0);
    const again = roundPinPlan(moved, leg(moved).id, tid, v.stored!);
    expect(typeof again).not.toBe('string');
    expect(roundPinView(again as SloydDocument, leg(moved).id, tid)!.state).toEqual({ state: 'pinned' });
  });
});
