import { describe, expect, it } from 'vitest';
import { createDocument } from './document';
import type { Board, HoleRow, Mortise, SloydDocument } from './types';
import { applyLooseTenons, looseTenonPlan, type LooseFields } from './looseTenonPlan';
import { dominoOf, looseTenonJoints } from './looseTenons';
import { mortiseFaults, mortiseFrame, mortisesOf, stepUsable, withMortises } from './mortises';
import { insertItems } from './treeOps';
import { apronPlan } from './aprons';
import { pairNamed } from './apronTenonsFixture';
import { LOOSE_TABLE, turnedLinkedTableDocument } from './apronLooseFixture';
import { dominoDims } from './dominos';
import { flatDocument, worldParts } from './tree';
import { toWorld } from './snapPoints';
import { plumbTable } from './looseTenonFixtures';
import { dominoLinkedMeet, dominoLinkedMeetStored, dominoNoRoomPastStored, dominoNoRoomToStagger, looseMeetsDomino } from './looseTenonText';
import { TOUCH } from './checkTolerances';

/*
 * The Domino corner stagger (fu 932 M3; spec `2026-12-02-sloyd-domino-corner-stagger-design.md`): a later Domino joint whose Dominos
 * would meet another joint's inside a corner leg is moved along its run, UP the leg, by the least grid step that clears. Expected
 * numbers come from the table (mm / 25.4), the grid and TOUCH, never from the planner's output read back.
 */

const AUTO: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null };
const docOf = (boards: SloydDocument['boards'], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Stagger'), boards, ...over });
const ALL = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);
type Plan = Exclude<ReturnType<typeof looseTenonPlan>, string>;
function plan(doc: SloydDocument, f: Partial<LooseFields> = {}, ids = ALL(doc), opts?: Parameters<typeof looseTenonPlan>[3]): Plan {
  const p = looseTenonPlan(doc, ids, { ...AUTO, ...f }, opts);
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
}
const part = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;
/** A mortise's mouth centre, world. */
const at = (b: Board, m: Mortise) => {
  const c = mortiseFrame(b, m).centre;
  return toWorld(b, { length: c[0], width: c[1], thickness: c[2] });
};
const ceil16 = (x: number) => Math.ceil(x * 16 - 1e-9) / 16;

/** One 2-1/4" leg taking two centred 3/4" × 4" aprons at one height (the plumb table's front left corner; `dominoPlan`'s fixture). The
 *  aprons span y 24..28, so a centred Domino's mouth centre is at y 26. `apronWidth` narrows both aprons (their tops stay at 28). */
const corner = (apronWidth = 4, legW = 2.25) => docOf(plumbTable(true, { leg: legW }).filter((b) => ['FL', 'AF', 'AL'].includes(b.id))
  .map((b) => (b.id === 'FL' ? b : { ...b, width: apronWidth, position: [b.position[0], 28 - apronWidth, b.position[2]] as Board['position'] })));

describe('a later Domino joint is staggered at a corner (fu 932 M3)', () => {
  it('8x50 at a 2-1/4" corner: both joints; one centred, the later up by ceilGrid(W + TOUCH)', () => {
    const doc = corner();
    const p = plan(doc, { domino: '8x50' });
    expect(p.skipped).toEqual([]);
    expect(p.joints).toBe(2);
    const after = applyLooseTenons(doc, p);
    const leg = part(after, 'FL');
    const ys = mortisesOf(leg).map((m) => at(leg, m)[1]).sort((a, b) => a - b);
    const W = dominoDims('8x50').width;
    expect(ys[0]).toBeCloseTo(26, 9);
    expect(ys[1]).toBeCloseTo(26 + ceil16(W + TOUCH), 9);
    expect(ceil16(W + TOUCH)).toBe(15 / 16);
    // Each apron's mortise sits where its leg half does: the pair coincides, both recognised as 8x50 Dominos.
    for (const id of ['AF', 'AL']) {
      const b = part(after, id);
      expect(mortisesOf(b)).toHaveLength(1);
      expect([26, 26 + 15 / 16].some((y) => Math.abs(at(b, mortisesOf(b)[0]!)[1] - y) < 1e-9)).toBe(true);
    }
    const flat = flatDocument(after);
    for (const b of flat.boards) for (const m of mortisesOf(b)) expect(mortiseFaults(b, m, after.bandTypes)).toEqual([]);
    const js = looseTenonJoints(flat);
    expect(js).toHaveLength(2);
    for (const j of js) expect(dominoOf(flat, j, 0)).toBe('8x50');
  });

  it('the earlier joint is never moved: it is what that joint alone plans', () => {
    const doc = corner();
    const both = applyLooseTenons(doc, plan(doc, { domino: '8x50' }));
    const centred = mortisesOf(part(both, 'FL')).find((m) => Math.abs(at(part(both, 'FL'), m)[1] - 26) < 1e-9)!;
    const earlierApron = ['AF', 'AL'].find((id) => Math.abs(at(part(both, id), mortisesOf(part(both, id))[0]!)[1] - 26) < 1e-9)!;
    const alone = applyLooseTenons(doc, plan(doc, { domino: '8x50' }, ['FL', earlierApron]));
    const { id: _a, ...want } = mortisesOf(part(alone, 'FL'))[0]!;
    const { id: _b, ...got } = centred;
    expect(got).toEqual(want);
  });

  it('no room along a 1-3/4" apron: the later joint skipped in the new words', () => {
    const doc = corner(1.75);
    const p = plan(doc, { domino: '8x50' });
    expect(p.joints).toBe(1);
    expect(p.skipped).toHaveLength(1);
    const s = p.skipped[0]!;
    const earlier = [s.a, s.b].includes('Left apron') ? 'Front apron' : 'Left apron';
    expect([dominoNoRoomToStagger(`${earlier} – Front left leg`, 'Front left leg'), dominoNoRoomToStagger(`Front left leg – ${earlier}`, 'Front left leg')])
      .toContain(s.reason);
    expect(dominoNoRoomToStagger('Front apron – Front left leg', 'Front left leg'))
      .toBe('its Dominos would meet the Front apron – Front left leg joint\'s mortises inside Front left leg, and the joint isn\'t long enough to offset them clear (try a shorter size)');
  });

  it('a mixed 10x50 corner: a shop-made LATER joint keeps today\'s skip; a Domino later joint is staggered or skipped for room', () => {
    // `dominoPlan`'s mixed corner: the Left apron's joint is the later one. Shop-made Left: not staggered, `looseMeetsDomino`.
    // Shop-made Front (Auto 2" wide): the Left Domino would have to move 1" + W/2 + TOUCH, past its run: no room.
    const doc = corner();
    const run = (shop: string) => plan(doc, { domino: '10x50' }, ALL(doc), { dominoFor: (j) => ([j.a, j.b].includes(shop) ? null : undefined) });
    const shopLater = run('AL');
    expect(shopLater.joints).toBe(1);
    expect(shopLater.skipped).toEqual([{ a: 'Left apron', b: 'Front left leg', reason: looseMeetsDomino('Front apron – Front left leg', 'Front left leg') }]);
    const dominoLater = run('AF');
    expect(dominoLater.joints).toBe(1);
    expect(dominoLater.skipped).toEqual([{ a: 'Left apron', b: 'Front left leg', reason: dominoNoRoomToStagger('Front apron – Front left leg', 'Front left leg') }]);
  });

  it('Count 2: the later joint\'s two Dominos shift as one block; all four pairs recognised, nothing faulted', () => {
    // A 1-1/2" leg (a centred 5x30 reaches 1/32" into the crossing one) and 5-1/2" aprons: the later block moves up by
    // ceilGrid(W + TOUCH) = 13/16", its lower Domino into the gap between the earlier two, its upper one still inside the run.
    const doc = corner(5.5, 1.5);
    const p = plan(doc, { domino: '5x30', count: 2 });
    expect(p.skipped).toEqual([]);
    expect(p.joints).toBe(2);
    const after = applyLooseTenons(doc, p);
    const flat = flatDocument(after);
    for (const b of flat.boards) for (const m of mortisesOf(b)) expect(mortiseFaults(b, m, after.bandTypes)).toEqual([]);
    const js = looseTenonJoints(flat);
    expect(js.flatMap((j) => j.pairs)).toHaveLength(4);
    // The later's two are the earlier's two moved by ONE shift (their spacing kept).
    const leg = part(after, 'FL');
    const ys = mortisesOf(leg).map((m) => at(leg, m)[1]);
    const byApron = (id: string) => mortisesOf(part(after, id)).map((m) => at(part(after, id), m)[1]).sort((a, b) => a - b);
    const [f, l] = [byApron('AF'), byApron('AL')];
    expect(f[1]! - f[0]!).toBeCloseTo(l[1]! - l[0]!, 9);
    expect(Math.abs(Math.abs(f[0]! - l[0]!) - 13 / 16)).toBeLessThan(1e-9);
    expect(ys).toHaveLength(4);
  });

  it('metric: the shift is whole millimetres', () => {
    const doc = docOf(corner().boards, { units: { display: 'metric-mm', precision: 16 } });
    const p = plan(doc, { domino: '8x50' });
    expect(p.joints).toBe(2);
    const leg = part(applyLooseTenons(doc, p), 'FL');
    const ys = mortisesOf(leg).map((m) => at(leg, m)[1]).sort((a, b) => a - b);
    const s = (ys[1]! - ys[0]!) * 25.4;
    expect(Math.abs(s - Math.round(s))).toBeLessThan(1e-6);
    // 22 mm wide, TOUCH (1/32") past it, rounded up to the next whole mm.
    expect(Math.round(s)).toBe(Math.ceil(22 + TOUCH * 25.4 - 1e-9));
  });

  it('a skip resets the stagger: when the earlier joint goes at step 8, the later one is planned centred', () => {
    // Measured: the FRONT joint is the earlier (its leg mortise centred, y 25.57..26.43), the left one staggered past it. A 1/4" bore
    // down through the FRONT APRON's top edge, 1/2" from its leg end, centred across: inside the front apron's own Domino mortise, so
    // step 8 skips the front joint AFTER step 7 staggered the left one. (A bore in the LEG would not do: a mortise meeting something
    // else alone is no corner, and nothing would be staggered.) The left joint must then be planned CENTRED (y 26).
    const base = corner();
    const bore: HoleRow = { id: 'bore', face: 'width', from: 'max', diameter: 1 / 4, depth: 3, along: 'length', alongFrom: 'min', station: 1 / 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 3 / 8 };
    const doc = { ...base, boards: base.boards.map((b) => (b.id === 'AF' ? { ...b, holes: [bore] } : b)) };
    const staggered = plan(base, { domino: '8x50' });
    const left = part(applyLooseTenons(base, staggered), 'AL');
    expect(at(left, mortisesOf(left)[0]!)[1]).toBeCloseTo(26 + 15 / 16, 9);
    const p = plan(doc, { domino: '8x50' });
    expect(p.joints).toBe(1);
    expect(p.skipped.map((s) => [s.a, s.b].sort().join(' + '))).toEqual(['Front apron + Front left leg']);
    const after = part(applyLooseTenons(doc, p), 'FL');
    expect(mortisesOf(after).map((m) => at(after, m)[1])).toEqual([expect.closeTo(26, 9)]);
  });



  /** The corner with ONLY the front joint's leg mortise stored (its apron half removed: an unpaired mortise), as the front joint
   *  alone plans it. */
  const storedOnly = (apronWidth: number) => {
    const base = corner(apronWidth);
    const one = applyLooseTenons(base, plan(base, { domino: '8x50' }, ['FL', 'AF']));
    return { ...one, boards: one.boards.map((b) => (b.id === 'AF' ? withMortises(b as Board, []) : b)) };
  };

  it('clause (b): a Domino meeting an UNPAIRED stored mortise is staggered past it; the stored one never moves', () => {
    const doc = storedOnly(4);
    const kept = mortisesOf(part(doc, 'FL'))[0]!;
    const p = plan(doc, { domino: '8x50' }, ['FL', 'AL']);
    expect(p.skipped).toEqual([]);
    expect(p.joints).toBe(1);
    const leg = part(applyLooseTenons(doc, p), 'FL');
    expect(mortisesOf(leg)[0]).toEqual(kept);
    expect(at(leg, mortisesOf(leg)[1]!)[1]).toBeCloseTo(26 + 15 / 16, 9);
  });

  it('clause (b) with no room: named as a mortise already in the leg', () => {
    const doc = storedOnly(1.75);
    const p = plan(doc, { domino: '8x50' }, ['FL', 'AL']);
    expect(p.joints).toBe(0);
    expect(p.skipped[0]!.reason).toBe(dominoNoRoomPastStored('Front left leg'));
    expect(dominoNoRoomPastStored('Front left leg'))
      .toBe('its Dominos would meet a mortise already in Front left leg, and the joint isn\'t long enough to offset them clear (try a shorter size)');
  });

  it('copy review fu 948 (b): a STORED paired joint is named as a planned one, the end part first ("Front apron – Front left leg")', () => {
    const base = corner(1.75);
    const doc = applyLooseTenons(base, plan(base, { domino: '8x50' }, ['FL', 'AF']));
    // Recogniser order would read the leg first: the leg (FL) comes before the apron in the document.
    expect(worldParts(doc).map((b) => b.id).indexOf('FL')).toBeLessThan(worldParts(doc).map((b) => b.id).indexOf('AF'));
    const p = plan(doc, { domino: '8x50' }, ['FL', 'AL']);
    expect(p.joints).toBe(0);
    expect(p.skipped[0]!.reason).toBe(dominoNoRoomToStagger('Front apron – Front left leg', 'Front left leg'));
  });

  it('LINKED legs (one Shape), all four rails at once: the union joins all eight (fu 938)', () => {
    const t = turnedLinkedTableDocument();
    const rails: Board[] = ([['Front left', 'Front right'], ['Back left', 'Back right'], ['Front left', 'Back left'], ['Front right', 'Back right']] as const)
      .map(([a, b], i) => {
        const ap = apronPlan(t, pairNamed(t, a, b), { ...LOOSE_TABLE, domino: '5x30' as const });
        if (typeof ap === 'string') throw new Error(ap);
        const x: Board = { ...ap.apron, name: `Rail ${i}` };
        delete (x as Partial<Board>).mortises;
        return x;
      });
    const doc = insertItems(t, null, { boards: rails });
    const u = plan(doc, { domino: '5x30' });
    expect(u.joints).toBe(8);
    expect(u.skipped).toEqual([]);
    // The unlink words stay reachable (a definition's copies; Add apron's `noStagger` legs).
    expect(dominoLinkedMeet('Rail 0 – Front left', 'Front left'))
      .toBe('its Dominos would meet the Rail 0 – Front left joint\'s mortises inside Front left, and they can\'t be offset there because Front left shares its mortises with other parts (unlink it or make it unique first, or try a shorter size)');
  });

  it('final review I1: a stored mortise\'s STEP piece blocks too, so the stagger goes the other way instead of refusing', () => {
    // A 1-3/4" leg, 4" aprons: the front joint's leg mortise stored shop-made, 3/8" x 1-1/2" x 1" deep, haunched on its max side
    // (1" long, 3/4" deep). Up (27-1/4") lands in the haunch; down (24-3/4", the mirror image of the min-side haunch's 27-1/4") is
    // clear. Before the fix the step was not a blocker: up was picked, `meets` caught it, and the joint was refused for "no room".
    const base = corner(4, 1.75);
    const first = applyLooseTenons(base, plan(base, { thickness: 3 / 8, width: 3 / 2, depth: 1 }, ['FL', 'AF']));
    const m0 = mortisesOf(part(first, 'FL'))[0]!;
    const haunched: Mortise = { ...m0, haunchSide: 'max', haunchLong: 1, haunchDepth: 3 / 4 };
    const doc = { ...first, boards: first.boards.map((b) => (b.id === 'FL' ? withMortises(b as Board, [haunched]) : b.id === 'AF' ? withMortises(b as Board, []) : b)) };
    expect(stepUsable(part(doc, 'FL'), haunched)).toBe(true);
    const p = plan(doc, { domino: '8x50' }, ['FL', 'AL']);
    expect(p.skipped).toEqual([]);
    expect(p.joints).toBe(1);
    const after = applyLooseTenons(doc, p);
    const leg = part(after, 'FL');
    expect(at(leg, mortisesOf(leg)[1]!)[1]).toBeCloseTo(24.75, 9);
    for (const m of mortisesOf(leg)) expect(mortiseFaults(leg, m, after.bandTypes)).toEqual([]);
  });

  it('copy review (fu 935): the four sentences, verbatim', () => {
    expect(dominoLinkedMeetStored('Front left'))
      .toBe('its Dominos would meet a mortise already in Front left, and they can\'t be offset there because Front left shares its mortises with other parts (unlink it or make it unique first, or try a shorter size)');
    for (const t of [dominoNoRoomToStagger('A – B', 'Leg'), dominoNoRoomPastStored('Leg'), dominoLinkedMeet('A – B', 'Leg'), dominoLinkedMeetStored('Leg')]) {
      expect(t).not.toMatch(/stagger|set them past/);
      expect(t).toMatch(/\(.*try a shorter size\)$/);
    }
  });

  it('fu 936: a FACE-RULE offset survives another joint\'s skip (the left apron enters the leg\'s thickness face)', () => {
    // `offsetFaces` names the leg: the left joint (thickness face) is offset up 15/16" from the start. A bore in the front apron's end
    // makes step 8 skip the front joint; the left one must KEEP its offset (a face offset depends on no other joint).
    const base = corner();
    const bore: HoleRow = { id: 'bore', face: 'width', from: 'max', diameter: 1 / 4, depth: 3, along: 'length', alongFrom: 'min', station: 1 / 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 3 / 8 };
    const doc = { ...base, boards: base.boards.map((b) => (b.id === 'AF' ? { ...b, holes: [bore] } : b)) };
    const p = plan(doc, { domino: '8x50' }, ALL(doc), { offsetFaces: new Set(['FL']) });
    expect(p.joints).toBe(1);
    expect(p.skipped.map((s) => [s.a, s.b].sort().join(' + '))).toEqual(['Front apron + Front left leg']);
    const leg = part(applyLooseTenons(doc, p), 'FL');
    expect(mortisesOf(leg).map((m) => [m.face, at(leg, m)[1]])).toEqual([['thickness', expect.closeTo(26 + 15 / 16, 9)]]);
  });
});

