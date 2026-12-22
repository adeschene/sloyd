import { beforeEach, describe, expect, it } from 'vitest';
import type { Board, Definition, Mortise, RectTenon, SloydDocument } from './types';
import { createBoard, createDocument, flatDocument, migrateDocument } from './document';
import { displayNames, worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { linkByRole } from './roleLinks';
import { checkDesign, type DesignLimits } from './designCheck';
import { isThrough, mortiseDepth, mortiseFrame, mortisesOf, stepCentre, withMortises } from './mortises';
import { rectTenonFaults, rectTenonsOf, tenonSectionRing } from './rectTenons';
import { plumbTable } from './looseTenonFixtures';
import { partGeometry } from './document';
import { seatedInMortise } from './mortiseJoints';
import { squareStoolDocument } from './stoolFixture';
import { addTenonApron } from './apronTenonsFixture';
import { mortiseToFitPlan, type FitPlan } from './mortiseFit';
import { STRETCHER_CONTAINERS, stretcherTurnedLeg } from './stretcherText';
import { chooseFace, slopeOf } from './lean';
import { toWorld } from './snapPoints';
import {
  MORTISE_FIT_BETWEEN, MORTISE_FIT_DONE, MORTISE_FIT_ENDS_CHANGED, MORTISE_FIT_ROUND_TILTED, MORTISE_FIT_INTERNAL, MORTISE_FIT_NO_FACE, MORTISE_FIT_NOW_THROUGH, MORTISE_FIT_SHALLOW, MORTISE_FIT_STEP_CHANGED, MORTISE_FIT_TWO, MORTISE_FIT_WEDGED_BLIND, MORTISE_MEETS_RECT, mortiseFitContainers, mortiseFitMirrored, mortiseFitText, mortiseFitHaunchAcross,
  rectTenonFaultText,
} from './rectTenonText';
import { useStore } from '../store/store';
import { snapStep } from './geometry';

/** Hand-placed tenons Task 5 (spec §5): Mortise to fit. A door frame: two upright stiles 30 × 3 × 3/4 (width along world X) at
 *  x = 0 and x = 17, an on-edge rail 14 × 3 × 3/4 between them at y 10..13, grown by a centred 2 × 1/4 × 1 tenon at either end
 *  (Add tenon: the shoulder exactly on the stile's face). */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null,
    explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const stile = (id: string, name: string, x: number, over: Partial<Board> = {}) =>
  createBoard({ id, name, posture: 'upright', length: 30, width: 3, thickness: 0.75, position: [x, 0, 0], ...over });
const rail = (over: Partial<Board> = {}) =>
  createBoard({ id: 'r', name: 'Rail', posture: 'on-edge', length: 14, width: 3, thickness: 0.75, position: [3, 10, 0], ...over });
const docOf = (...boards: Board[]): SloydDocument => migrateDocument({ ...createDocument('Door'), boards });
const F = { length: 1, width: 2, thickness: 0.25, widthOffset: 0, thicknessOffset: 0 };
const part = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
const tenonAt = (id: string, end: RectTenon['end']) => rectTenonsOf(part(id)).find((t) => t.end === end)!;
/** The door with the rail tenoned at `ends` (through the store's Add tenon), the store set up on it. */
const door = (boards: Board[], ends: RectTenon['end'][] = ['max'], railId = 'r'): SloydDocument => {
  setup(docOf(...boards));
  for (const e of ends) expect(s().addRectTenon(railId, e, F)).toBeNull();
  useStore.setState({ past: [], future: [] });
  return s().doc;
};
const planOf = (doc: SloydDocument, id: string, tenonId: string): FitPlan => {
  const p = mortiseToFitPlan(doc, id, tenonId);
  if (typeof p === 'string') throw new Error(p);
  return p;
};
const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };
const SLOPES = ['tiltAlong', 'tiltAcross', 'twist'];

beforeEach(() => setup(docOf()));

describe('mortiseToFitPlan (spec §5.1)', () => {
  it('(a) door frame: finds the right stile, a square 1-1/16" deep mortise that seats the tenon; both ends fitted, the rail is held', () => {
    const doc = door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()], ['max', 'min']);
    const t = tenonAt('r', 'max');
    const p = planOf(doc, 'r', t.id);
    expect(p.receiverId).toBe('R');
    expect(p.mortise.depth).toBe(1 + 1 / 16);
    expect([p.mortise.face, p.mortise.from, p.mortise.long, p.mortise.short]).toEqual(['width', 'min', 2, 0.25]);
    expect(Object.keys(p.mortise).filter((k) => SLOPES.includes(k))).toEqual([]);
    expect([p.tilted, p.copies, p.linked]).toEqual([false, 1, false]);
    expect(mortiseFitText(p, 'Right stile', doc.units)).toBe('Cuts a 1/4" × 2", 1-1/16" deep mortise in Right stile');

    expect(s().mortiseToFit('r', t.id)).toBeNull();
    expect(s().past.length).toBe(1);
    const m = mortisesOf(part('R'));
    expect(m).toEqual([{ ...p.mortise, id: expect.any(String) }]);
    expect(seatedInMortise(part('r'), t, part('R'), m[0]!, s().doc.bandTypes)).toBe(true);
    // A second press: already seated.
    expect(mortiseToFitPlan(s().doc, 'r', t.id)).toBe(MORTISE_FIT_DONE('Rail'));

    // The other end into the left stile; then the rail is held by its two joints and its tenons overlap nothing.
    const tm = tenonAt('r', 'min');
    expect(planOf(s().doc, 'r', tm.id).receiverId).toBe('L');
    expect(s().mortiseToFit('r', tm.id)).toBeNull();
    const v = checkDesign(flatDocument(s().doc), NO_LIMITS).filter((x) => (x.kind === 'unsupported' || x.kind === 'overlap') && x.parts.includes('Rail'));
    expect(v).toEqual([]);
  });

  it('(a) without the mortises the same rail is unsupported (the check above can fail)', () => {
    const doc = door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()], ['max', 'min']);
    const v = checkDesign(flatDocument(doc), NO_LIMITS).filter((x) => (x.kind === 'unsupported' || x.kind === 'overlap') && x.parts.includes('Rail'));
    expect(v.length).toBeGreaterThan(0);
  });

  it('(b) a tenoned apron into a raked stool leg whose mortise was removed: tilted, and it seats', () => {
    let d = addTenonApron(squareStoolDocument(), 'Front right', 'Front left');
    const apron = worldParts(d).find((b) => b.name === 'Apron')!;
    const t = rectTenonsOf(apron).find((x) => x.end === 'min')!;
    const leg = worldParts(d).find((b) => mortisesOf(b).some((m) => seatedInMortise(apron, t, b, m, d.bandTypes)))!;
    const gone = mortisesOf(leg).find((m) => seatedInMortise(apron, t, leg, m, d.bandTypes))!;
    d = mapWorld(d, (w) => w.map((b) => (b.id === leg.id ? withMortises(b, mortisesOf(b).filter((m) => m.id !== gone.id)) : b)));
    const legNow = worldParts(d).find((b) => b.id === leg.id)!;
    expect(mortisesOf(legNow).some((m) => seatedInMortise(apron, t, legNow, m, d.bandTypes))).toBe(false);

    const p = planOf(d, apron.id, t.id);
    expect(p.receiverId).toBe(leg.id);
    expect(p.tilted).toBe(true);
    expect(p.linked).toBe(true);
    // The twist is not zero, so flipping its sign (the mutation step) is a real change.
    expect(p.mortise.twist ?? 0).not.toBe(0);
    expect(mortiseFitText(p, 'Front right', d.units)).toMatch(/ and its linked parts, tilted$/);

    setup(d);
    expect(s().mortiseToFit(apron.id, t.id)).toBeNull();
    const after = worldParts(s().doc);
    const legAfter = after.find((b) => b.id === leg.id)!;
    const apronAfter = after.find((b) => b.id === apron.id)!;
    expect(mortisesOf(legAfter).some((m) => seatedInMortise(apronAfter, t, legAfter, m, s().doc.bandTypes))).toBe(true);
  });

  it('(c) the rail 1/16" off the stile\'s face: no face', () => {
    const doc = door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail({ position: [3 - 1 / 16, 10, 0] })]);
    expect(mortiseToFitPlan(doc, 'r', tenonAt('r', 'max').id)).toBe(MORTISE_FIT_NO_FACE('Rail'));
  });

  it('(d) two stiles overlapping at the face: refused naming both', () => {
    const doc = door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), stile('R2', 'Second stile', 17), rail()]);
    expect(mortiseToFitPlan(doc, 'r', tenonAt('r', 'max').id)).toBe(MORTISE_FIT_TWO('Right stile', 'Second stile'));
  });

  it('(e) a mirror-linked stile pair: fitting the right end gives the left stile the mirrored mortise; the left end is done', () => {
    const linked = linkByRole(docOf(stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()),
      new Map([['L', 'stile'], ['R', 'stile']]));
    const mirrored = { ...linked, boards: linked.boards.map((b) => (b.id === 'L' ? { ...b, mirrored: true as const } : b)) };
    setup(mirrored);
    expect(worldParts(s().doc).find((b) => b.id === 'L')!.mirrored).toBe(true);
    expect(s().addRectTenon('r', 'max', F)).toBeNull();
    expect(s().addRectTenon('r', 'min', F)).toBeNull();
    const p = planOf(s().doc, 'r', tenonAt('r', 'max').id);
    expect(p.linked).toBe(true);
    expect(mortiseFitText(p, 'Right stile', s().doc.units)).toBe('Cuts a 1/4" × 2", 1-1/16" deep mortise in Right stile and its linked parts');
    expect(s().mortiseToFit('r', tenonAt('r', 'max').id)).toBeNull();
    const left = part('L');
    expect(mortisesOf(left)).toHaveLength(1);
    expect(mortisesOf(left)[0]!.from).toBe('max');
    expect(seatedInMortise(part('r'), tenonAt('r', 'min'), left, mortisesOf(left)[0]!, s().doc.bandTypes)).toBe(true);
    expect(mortiseToFitPlan(s().doc, 'r', tenonAt('r', 'min').id)).toBe(MORTISE_FIT_DONE('Rail'));
  });

  it('(f) rail and stile in different containers: the container sentence; through a mirrored instance: its own; a plain copy plans', () => {
    const def: Definition = { id: 'd', boards: [stile('R', 'Right stile', 17)], instances: [], hardware: [] };
    const two = docOf(stile('L', 'Left stile', 0), rail());
    setup(migrateDocument({ ...two, definitions: [def], instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [0, 0, 0], rotation: 0 }] }));
    expect(s().addRectTenon('r', 'max', F)).toBeNull();
    // Mortise to fit's own words (copy review fu 737), never the stretcher's `Select two legs …`.
    const inside = worldParts(s().doc).find((b) => b.name === 'Right stile')!;
    const said = mortiseToFitPlan(s().doc, 'r', tenonAt('r', 'max').id);
    expect(said).toBe(mortiseFitContainers('Rail', displayNames(s().doc).get(inside.id)!));
    expect(said).not.toBe(STRETCHER_CONTAINERS);
    expect(mortiseFitContainers('Rail', 'Right stile')).toBe('Rail and Right stile are in different assemblies — Mortise to fit works within one assembly.');

    const both = (mirrored: boolean): SloydDocument => {
      const d: Definition = { id: 'd', boards: [stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()], instances: [], hardware: [] };
      setup(migrateDocument({ ...createDocument('Door'), definitions: [d],
        instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [0, 0, 0], rotation: 0, ...(mirrored ? { mirrored: true } : {}) }] }));
      expect(s().addRectTenon('i/r', 'max', F)).toBeNull();
      return s().doc;
    };
    const plain = both(false);
    const pp = planOf(plain, 'i/r', tenonAt('i/r', 'max').id);
    expect([pp.receiverId, pp.copies]).toEqual(['i/R', 1]);
    const mir = both(true);
    expect(mortiseToFitPlan(mir, 'i/r', tenonAt('i/r', 'max').id)).toBe(mortiseFitMirrored(displayNames(mir).get('i/r')!));
  });

  it('copies: a receiver in a definition placed twice is cut in all copies', () => {
    const d: Definition = { id: 'd', boards: [stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()], instances: [], hardware: [] };
    setup(migrateDocument({ ...createDocument('Door'), definitions: [d], instances: [
      { id: 'i', name: 'Frame', definition: 'd', position: [0, 0, 0], rotation: 0 },
      { id: 'j', name: 'Frame', definition: 'd', position: [0, 0, 10], rotation: 0 },
    ] }));
    expect(s().addRectTenon('i/r', 'max', F)).toBeNull();
    const p = planOf(s().doc, 'i/r', tenonAt('i/r', 'max').id);
    expect(p.copies).toBe(2);
    expect(mortiseFitText(p, 'Right stile', s().doc.units)).toBe('Cuts a 1/4" × 2", 1-1/16" deep mortise in all 2 copies of Right stile');
  });

  it('a faulted tenon: its fault words, before any geometry', () => {
    const doc = door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()]);
    const bad = mapWorld(doc, (w) => w.map((b) => (b.id === 'r' ? { ...b, rectTenons: b.rectTenons!.map((t) => ({ ...t, width: 5 })) } : b)));
    const t = rectTenonsOf(worldParts(bad).find((b) => b.id === 'r')!)[0]!;
    expect(rectTenonFaults(worldParts(bad).find((b) => b.id === 'r')!, t)[0]).toBe('size');
    expect(mortiseToFitPlan(bad, 'r', t.id)).toBe(rectTenonFaultText('size'));
  });

  it('MORTISE_FIT_INTERNAL is the spec\'s sentence', () => {
    expect(MORTISE_FIT_INTERNAL).toBe('The mortise would not hold the tenon — please report this.');
  });
});

describe('mortiseToFit (store)', () => {
  it('(g) the receiver hidden: still found and fitted', () => {
    door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()]);
    useStore.setState({ hiddenIds: ['R'] });
    expect(s().mortiseToFit('r', tenonAt('r', 'max').id)).toBeNull();
    expect(mortisesOf(part('R'))).toHaveLength(1);
    expect(s().hiddenIds).toEqual(['R']);
  });

  it('(h) the receiver\'s own rect tenon in the mortise\'s way: refused by the store, the tenon still built, nothing written', () => {
    const own: RectTenon = { id: 'st', end: 'max', length: 1, width: 1, widthFrom: 'min', widthInset: 1, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
    door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17, { rectTenons: [own] }), rail({ position: [3, 27, 0] })]);
    expect(rectTenonFaults(part('R'), own)).toEqual([]);
    const t = tenonAt('r', 'max');
    // The plan itself is clean: mortiseFaults does not see rect-tenon zones; the store's gate does.
    expect(planOf(s().doc, 'r', t.id).receiverId).toBe('R');
    const before = s().doc;
    // ONE decision (fix round 1, ruling 2): the check the readout uses says the same as the click.
    expect(s().mortiseToFitCheck('r', t.id)).toBe(MORTISE_MEETS_RECT);
    expect(s().doc).toBe(before);
    expect(s().mortiseToFit('r', t.id)).toBe(MORTISE_MEETS_RECT);
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
    expect(rectTenonFaults(part('R'), own)).toEqual([]);
  });

  it('a refusal writes nothing; stale ids, exploded and gesturing are null and do nothing', () => {
    door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail({ position: [3 - 1 / 16, 10, 0] })]);
    const t = tenonAt('r', 'max');
    expect(s().mortiseToFit('r', t.id)).toBe(MORTISE_FIT_NO_FACE('Rail'));
    expect(s().past.length).toBe(0);
    expect(s().mortiseToFit('nope', t.id)).toBeNull();
    expect(s().mortiseToFit('r', 'nope')).toBeNull();
    door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()]);
    useStore.setState({ explode: 0.5 });
    expect(s().mortiseToFit('r', tenonAt('r', 'max').id)).toBeNull();
    useStore.setState({ explode: 0, gesturing: true });
    expect(s().mortiseToFit('r', tenonAt('r', 'max').id)).toBeNull();
    expect(mortisesOf(part('R'))).toEqual([]);
    expect(s().past.length).toBe(0);
  });
});

describe('fix round 1 (controller rulings 1-4)', () => {
  it('ruling 1: a 3/4 x 3/4 FLAT rail (its tenon width horizontal) between upright stiles: the thickness pairing, and it seats', () => {
    door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail({ posture: 'flat', width: 0.75, thickness: 0.75 })], []);
    expect(s().addRectTenon('r', 'max', { ...F, width: 1 / 2, thickness: 1 / 4 })).toBeNull();
    const t = tenonAt('r', 'max');
    const p = planOf(s().doc, 'r', t.id);
    expect(p.receiverId).toBe('R');
    // The width edge lies across the face (world Z): its pairing's twist is infinite, so long is the tenon's thickness.
    expect([p.mortise.long, p.mortise.short]).toEqual([t.thickness, t.width]);
    expect(Object.keys(p.mortise).filter((k) => SLOPES.includes(k))).toEqual([]);
    expect(s().mortiseToFit('r', t.id)).toBeNull();
    expect(seatedInMortise(part('r'), t, part('R'), mortisesOf(part('R'))[0]!, s().doc.bandTypes)).toBe(true);
  });

  it('ruling 1: the on-edge rail keeps the width pairing (long is the tenon\'s width)', () => {
    const doc = door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()]);
    const t = tenonAt('r', 'max');
    expect(planOf(doc, 'r', t.id).mortise.long).toBe(t.width);
  });

  it('ruling 3: a stile face rebated where the shoulder lands is not a candidate: no face (not off-flat, not two)', () => {
    const rebate = { id: 'c', face: 'width', from: 'min', across: 'thickness', offset: 9, width: 5, depth: 0.25, stopMin: 0, stopMax: 0 } as const;
    // A second stile on the same face plane, rebated too: without the kept-wood test this would be MORTISE_FIT_TWO.
    const doc = door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17, { cuts: [rebate] }),
      stile('R2', 'Second stile', 17, { cuts: [rebate] }), rail()]);
    expect(mortiseToFitPlan(doc, 'r', tenonAt('r', 'max').id)).toBe(MORTISE_FIT_NO_FACE('Rail'));
    // The same stile unrebated (one of them) is the receiver: the rebate alone decides it.
    const one = door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), stile('R2', 'Second stile', 17, { cuts: [rebate] }), rail()]);
    expect(planOf(one, 'r', tenonAt('r', 'max').id).receiverId).toBe('R');
  });

  it('ruling 4: a part leaning TURNED with a twist: legRefusal\'s turned sentence', () => {
    const x = slopeOf(12);
    const z = slopeOf(8);
    const lean = { x, z, face: chooseFace(createBoard({ posture: 'upright' }), x, z) };
    const T: RectTenon = { id: 't', end: 'max', length: 1, width: 1, widthFrom: 'min', widthInset: 0.25, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.5 };
    const a = createBoard({ id: 'a', name: 'Post A', posture: 'upright', length: 20, width: 1.5, thickness: 1.5, position: [0, 0, 0], lean, rectTenons: [T] });
    // B leans the same way, so the same map turns it; a translation moves it rigidly (its pivot moves with it), so B's bottom
    // face is placed exactly on A's shoulder: B's bottom centre onto A's shoulder centre.
    const b0 = createBoard({ id: 'b', name: 'Post B', posture: 'upright', length: 6, width: 1.5, thickness: 1.5, position: [0, 0, 0], lean });
    const sh = toWorld(a, { length: 19, width: 0.75, thickness: 0.75 });
    const w0 = toWorld(b0, { length: 0, width: 0.75, thickness: 0.75 });
    const b = { ...b0, position: [sh[0] - w0[0], sh[1] - w0[1], sh[2] - w0[2]] as [number, number, number] };
    const doc = docOf(a, b);
    expect(rectTenonFaults(worldParts(doc).find((p) => p.id === 'a')!, T)).toEqual([]);
    expect(mortiseToFitPlan(doc, 'a', 't')).toBe(stretcherTurnedLeg('Post A'));
  });

  it('ruling 4: the store on a definition placed twice: one click, both copies seated, one undo entry', () => {
    const d: Definition = { id: 'd', boards: [stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()], instances: [], hardware: [] };
    setup(migrateDocument({ ...createDocument('Door'), definitions: [d], instances: [
      { id: 'i', name: 'Frame', definition: 'd', position: [0, 0, 0], rotation: 0 },
      { id: 'j', name: 'Frame', definition: 'd', position: [0, 0, 10], rotation: 0 },
    ] }));
    expect(s().addRectTenon('i/r', 'max', F)).toBeNull();
    useStore.setState({ past: [] });
    expect(s().mortiseToFit('i/r', tenonAt('i/r', 'max').id)).toBeNull();
    expect(s().past.length).toBe(1);
    for (const c of ['i', 'j']) {
      const ms = mortisesOf(part(`${c}/R`));
      expect(ms).toHaveLength(1);
      expect(seatedInMortise(part(`${c}/r`), tenonAt(`${c}/r`, 'max'), part(`${c}/R`), ms[0]!, s().doc.bandTypes)).toBe(true);
    }
    expect(mortiseToFitPlan(s().doc, 'j/r', tenonAt('j/r', 'max').id)).toBe(MORTISE_FIT_DONE(displayNames(s().doc).get('j/r')!));
  });
});

describe('copy review fu 737: a tenon lengthened past its fitted mortise', () => {
  it('Mortise to fit names the shallow mortise, never "meets another mortise"; shortening back seats it again', () => {
    door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()], ['max']);
    const t = tenonAt('r', 'max');
    expect(s().mortiseToFit('r', t.id)).toBeNull();
    expect(s().updateRectTenon('r', t.id, { ...F, length: 1.25 })).toBeNull();
    const said = mortiseToFitPlan(s().doc, 'r', t.id);
    expect(said).toBe(MORTISE_FIT_SHALLOW('Rail', 'Right stile'));
    expect(MORTISE_FIT_SHALLOW('Rail', 'Right stile')).toBe("Rail's tenon is longer than its mortise in Right stile is deep — deepen that mortise, or shorten the tenon.");
    // Deepening the mortise by hand to the tenon's length plus the clearance seats it again.
    const m = mortisesOf(part('R'))[0]!;
    expect(s().updateMortise('R', m.id, { station: m.station, inset: m.inset, long: m.long, short: m.short, depth: 1.25 + 1 / 16 })).toBeNull();
    expect(mortiseToFitPlan(s().doc, 'r', t.id)).toBe(MORTISE_FIT_DONE('Rail'));
  });
  it('a mortise elsewhere on the receiver is no twin: the plan goes ahead', () => {
    door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()], ['max']);
    const t = tenonAt('r', 'max');
    const p = planOf(s().doc, 'r', t.id);
    const other = { ...p.mortise, station: p.mortise.station + 6, depth: 0.5 };
    setup(mapWorld(s().doc, (w) => w.map((b) => (b.id === 'R' ? withMortises(b, [{ ...other, id: 'o' }]) : b))));
    expect(typeof mortiseToFitPlan(s().doc, 'r', t.id)).toBe('object');
  });
});


describe('Mortise to fit: through or blind from the tenon length (through spec §6.2)', () => {
  /** A plumb post 1-1/2" thick (the tenon enters its width face, depth 1-1/2) with the rail tenoned into it, tenon length `len`. */
  const post = (len: number, extra: Partial<RectTenon> = {}) => {
    const boards = [stile('L', 'Left stile', 0), stile('R', 'Post', 17, { width: 1.5, thickness: 1.5 }), rail({ position: [3, 10, 0.375] })];
    setup(docOf(...boards));
    expect(s().addRectTenon('r', 'max', { ...F, length: len })).toBeNull();
    if (Object.keys(extra).length > 0) {
      setup(mapWorld(s().doc, (w) => w.map((b) => (b.id === 'r' ? { ...b, rectTenons: rectTenonsOf(b).map((t) => ({ ...t, ...extra })) } : b))));
    }
    useStore.setState({ past: [], future: [] });
    return { doc: s().doc, id: tenonAt('r', 'max').id };
  };
  const c = 1 / 16;

  it('a flush tenon plans a through mortise that seats: through true, no depth', () => {
    const { doc, id } = post(1.5);
    const p = planOf(doc, 'r', id);
    expect(p.receiverId).toBe('R');
    expect(p.mortise.through).toBe(true);
    expect('depth' in p.mortise).toBe(false);
    expect(mortiseFitText(p, 'Post', doc.units)).toBe('Cuts a 1/4" × 2" through mortise in Post');
    expect(s().mortiseToFit('r', id)).toBeNull();
    const m = mortisesOf(part('R'))[0]!;
    expect(isThrough(m)).toBe(true);
    expect(seatedInMortise(part('r'), tenonAt('r', 'max'), part('R'), m, s().doc.bandTypes)).toBe(true);
  });

  it('a PROUD tenon (tip outside the post) plans through and seats (was MORTISE_FIT_NO_FACE)', () => {
    const { doc, id } = post(1.75);
    const p = planOf(doc, 'r', id);
    expect(p.receiverId).toBe('R');
    expect(p.mortise.through).toBe(true);
    expect(s().mortiseToFit('r', id)).toBeNull();
    expect(seatedInMortise(part('r'), tenonAt('r', 'max'), part('R'), mortisesOf(part('R'))[0]!, s().doc.bandTypes)).toBe(true);
  });

  it('a proud tip reaching a THIRD part is still the post, not MORTISE_FIT_TWO; the design check reports the overlap', () => {
    const third = createBoard({ id: 'T', name: 'Third', posture: 'upright', length: 30, width: 3, thickness: 1.5, position: [18.6, 0, 0] });
    const boards = [stile('L', 'Left stile', 0), stile('R', 'Post', 17, { width: 1.5, thickness: 1.5 }), third, rail({ position: [3, 10, 0.375] })];
    setup(docOf(...boards));
    expect(s().addRectTenon('r', 'max', { ...F, length: 1.75 })).toBeNull();
    const p = mortiseToFitPlan(s().doc, 'r', tenonAt('r', 'max').id);
    expect(typeof p).not.toBe('string');
    expect((p as FitPlan).receiverId).toBe('R');
    const v = checkDesign(flatDocument(s().doc), NO_LIMITS).filter((x) => x.kind === 'overlap' && x.parts.includes('Third'));
    expect(v.length).toBeGreaterThan(0);
  });

  it('L = 1 plans blind, depth L + c', () => {
    const { doc, id } = post(1);
    const p = planOf(doc, 'r', id);
    expect(p.mortise.through).toBeUndefined();
    expect(p.mortise.depth).toBe(1 + c);
    expect(s().mortiseToFit('r', id)).toBeNull();
  });

  it('L between D - c and D - TOUCH refuses with both numbers (literal strings)', () => {
    const { doc, id } = post(1.45);
    // D = 1-1/2, L = 1.45: lengthen 0.05 -> 1/16"; shorten L + c - D + grid = 0.0125 + 1/32 -> 1/16". Metric c is larger (2 mm), so 2 mm.
    expect(mortiseToFitPlan(doc, 'r', id)).toBe(
      "Rail's tenon stops 1/16\" short of Post's far face: lengthen it by that for a through tenon, or shorten it by 1/16\" for a blind one.");
    expect(MORTISE_FIT_BETWEEN('Rail', 'Post', 0.05, 0.0125 + snapStep(doc.units), doc.units)).toBe(mortiseToFitPlan(doc, 'r', id));
  });

  it('metric: BETWEEN and WEDGED_BLIND print whole mm', () => {
    const m = post(1.45);
    const metric = { ...m.doc, units: { display: 'metric-mm', precision: 1 } } as SloydDocument;
    expect(mortiseToFitPlan(metric, 'r', m.id)).toBe(
      "Rail's tenon stops 1 mm short of Post's far face: lengthen it by that for a through tenon, or shorten it by 2 mm for a blind one.");
    const w = post(1, { wedges: 2, wedgeDepth: 0.75, wedgeKerf: 1 / 16 });
    const wm = { ...w.doc, units: { display: 'metric-mm', precision: 1 } } as SloydDocument;
    expect(mortiseToFitPlan(wm, 'r', w.id)).toBe("Rail's wedged tenon needs a through mortise: lengthen it by 13 mm, or give the mortise a flare to wedge it blind (fox wedging).");
  });

  it('a wedged tenon at L = 1 refuses blind, naming 1/2"', () => {
    const { doc, id } = post(1, { wedges: 2, wedgeDepth: 0.75, wedgeKerf: 1 / 16 });
    expect(mortiseToFitPlan(doc, 'r', id)).toBe("Rail's wedged tenon needs a through mortise: lengthen it by 1/2\", or give the mortise a flare to wedge it blind (fox wedging).");
  });

  it('a wedged tenon in the between band gets WEDGED_BLIND, never the "shorten it" advice', () => {
    const { doc, id } = post(1.45, { wedges: 2, wedgeDepth: 1, wedgeKerf: 1 / 16 });
    expect(mortiseToFitPlan(doc, 'r', id)).toBe(MORTISE_FIT_WEDGED_BLIND('Rail', 0.05, doc.units));
    expect(mortiseToFitPlan(doc, 'r', id)).toBe("Rail's wedged tenon needs a through mortise: lengthen it by 1/16\".");
  });

  it('final review item 1: blind fit at L = 1, lengthened into the through band, names the blind mortise; ticking Through seats it', () => {
    const { id } = post(1);
    expect(s().mortiseToFit('r', id)).toBeNull();
    const m = mortisesOf(part('R'))[0]!;
    expect(isThrough(m)).toBe(false);
    for (const len of [1.5, 1.75]) {                                  // flush, then proud
      expect(s().updateRectTenon('r', id, { ...F, length: len })).toBeNull();
      expect(mortiseToFitPlan(s().doc, 'r', id)).toBe(MORTISE_FIT_NOW_THROUGH('Rail', 'Post'));
    }
    expect(MORTISE_FIT_NOW_THROUGH('Rail', 'Post')).toBe("Rail's tenon now runs through Post — tick Through on its mortise there, or remove that mortise first.");
    expect(s().updateMortise('R', m.id, { station: m.station, inset: m.inset, long: m.long, short: m.short, through: true })).toBeNull();
    const now = mortisesOf(part('R'))[0]!;
    expect(isThrough(now)).toBe(true);
    expect(seatedInMortise(part('r'), tenonAt('r', 'max'), part('R'), now, s().doc.bandTypes)).toBe(true);
    expect(mortiseToFitPlan(s().doc, 'r', id)).toBe(MORTISE_FIT_DONE('Rail'));
  });

  it('a wedged flush tenon plans through', () => {
    const { doc, id } = post(1.5, { wedges: 2, wedgeDepth: 1, wedgeKerf: 1 / 16 });
    expect(planOf(doc, 'r', id).mortise.through).toBe(true);
  });

  it('a raked leg with a flush tenon: a tilted through mortise that seats', () => {
    let d = addTenonApron(squareStoolDocument(), 'Front right', 'Front left');
    const apron = worldParts(d).find((b) => b.name === 'Apron')!;
    const t = rectTenonsOf(apron).find((x) => x.end === 'min')!;
    const leg = worldParts(d).find((b) => mortisesOf(b).some((m) => seatedInMortise(apron, t, b, m, d.bandTypes)))!;
    d = mapWorld(d, (w) => w.map((b) => (b.id === leg.id ? withMortises(b, []) : b)));
    // Proud first (length 3) to read the leg's through depth D along the tilted axis, then the tenon at exactly D: flush.
    const input = (length: number) => ({ length, width: t.width, thickness: t.thickness, widthOffset: (t.widthFrom === 'min' ? 1 : -1) * (t.widthInset + t.width / 2 - apron.width / 2),
      thicknessOffset: (t.thicknessFrom === 'min' ? 1 : -1) * (t.thicknessInset + t.thickness / 2 - apron.thickness / 2) });
    setup(d);
    expect(s().updateRectTenon(apron.id, t.id, input(3))).toBeNull();
    const proud = planOf(s().doc, apron.id, t.id);
    expect(proud.mortise.through).toBe(true);
    const D = mortiseDepth(part(proud.receiverId), { ...proud.mortise, id: 'x' });
    expect(s().updateRectTenon(apron.id, t.id, input(D))).toBeNull();
    const p = planOf(s().doc, apron.id, t.id);
    expect(p.mortise.through).toBe(true);
    expect(p.tilted).toBe(true);
    expect(s().mortiseToFit(apron.id, t.id)).toBeNull();
    const recv = part(p.receiverId);
    expect(seatedInMortise(part(apron.id), rectTenonsOf(part(apron.id)).find((x) => x.id === t.id)!, recv, mortisesOf(recv).find(isThrough)!, s().doc.bandTypes)).toBe(true);
  });
});

// ---- Haunched tenons (haunched tenons spec §6.2) ----------------------------------------------------------------------------

/** Rail tenon `end` of `doc` gains a haunch on the width side that points toward world UP (the side whose world Y is larger),
 *  `inset` short of the part's face, `len` long. */
const haunched = (doc: SloydDocument, partId: string, tenonId: string, len: number, inset = 0, side: 'up' | 'down' = 'up'): SloydDocument =>
  mapWorld(doc, (w) => w.map((b) => {
    if (b.id !== partId) return b;
    const y = (width: number) => toWorld(b, { length: 0, width, thickness: 0 })[1]!;
    const from = (y(1) > y(0)) === (side === 'up') ? 'max' : 'min';
    return { ...b, rectTenons: rectTenonsOf(b).map((t) => (t.id === tenonId ? { ...t, haunchFrom: from, haunchInset: inset, haunchLength: len } : t)) };
  }));
const stepOf = (m: Omit<Mortise, 'id'>) => [m.haunchSide, m.haunchLong, m.haunchDepth];

describe('Mortise to fit plans the step (haunched tenons spec §6.2)', () => {
  const base = () => {
    const d0 = door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()]);
    return haunched(d0, 'r', tenonAt('r', 'max').id, 0.25);
  };

  it('a haunched rail tenon into a plumb post: a stepped mortise, haunchLong the strip, haunchDepth = haunchLength + clearance, seated', () => {
    const doc = base();
    setup(doc);
    const t = tenonAt('r', 'max');
    expect(rectTenonFaults(part('r'), t)).toEqual([]);
    const p = planOf(doc, 'r', t.id);
    // The strip: the 2-wide tenon centred in the 3-wide rail leaves 1/2 beside it; the step reaches 1/4 + 1/16 deep.
    expect(stepOf(p.mortise)).toEqual([expect.stringMatching(/^(min|max)$/), 0.5, 0.25 + 1 / 16]);
    expect(Object.keys(p.mortise)).toEqual(['face', 'from', 'along', 'alongFrom', 'station', 'acrossFrom', 'inset', 'long', 'short', 'depth', 'haunchSide', 'haunchLong', 'haunchDepth']);
    expect(p.mortise.depth).toBe(1 + 1 / 16);
    expect(mortiseFitText(p, 'Right stile', doc.units)).toMatch(/^Cuts a 1\/4" × 2", 1-1\/16" deep mortise in Right stile, with a 1\/2" haunch slot at the .+, 5\/16" deep$/);
    expect(s().mortiseToFit('r', t.id)).toBeNull();
    const m = mortisesOf(part('R'))[0]!;
    expect(seatedInMortise(part('r'), tenonAt('r', 'max'), part('R'), m, s().doc.bandTypes)).toBe(true);
    expect(mortiseToFitPlan(s().doc, 'r', t.id)).toBe(MORTISE_FIT_DONE('Rail'));
  });

  it('the step lies on the haunch\'s world side: toward up for an up haunch, toward down for a down one', () => {
    for (const side of ['up', 'down'] as const) {
      const d0 = door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()]);
      const doc = haunched(d0, 'r', tenonAt('r', 'max').id, 0.25, 0, side);
      setup(doc);
      expect(s().mortiseToFit('r', tenonAt('r', 'max').id), side).toBeNull();
      const r = part('R');
      const m = mortisesOf(r)[0]!;
      const fr = mortiseFrame(r, m);
      const y = (p: readonly number[]) => toWorld(r, { length: p[0]!, width: p[1]!, thickness: p[2]! })[1]!;
      expect(Math.sign(y(stepCentre(r, m)!) - y(fr.centre)), side).toBe(side === 'up' ? 1 : -1);
      expect(seatedInMortise(part('r'), tenonAt('r', 'max'), r, m, s().doc.bandTypes), side).toBe(true);
    }
  });

  it('B: with the world receiver the slot sits at the top end for an up haunch and the bottom end for a down one; without it, the face words; a tilt follows the slot', () => {
    for (const side of ['up', 'down'] as const) {
      const d0 = door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()]);
      const doc = haunched(d0, 'r', tenonAt('r', 'max').id, 0.25, 0, side);
      const p = planOf(doc, 'r', tenonAt('r', 'max').id);
      const recv = worldParts(doc).find((b) => b.id === 'R')!;
      expect(mortiseFitText(p, 'Right stile', doc.units, recv), side).toBe(
        `Cuts a 1/4" × 2", 1-1/16" deep mortise in Right stile, with a 1/2" haunch slot at the ${side === 'up' ? 'top' : 'bottom'} end, 5/16" deep`);
      expect(mortiseFitText(p, 'Right stile', doc.units), side).toMatch(/, with a 1\/2" haunch slot at the length (min|max) end, 5\/16" deep$/);
      expect(mortiseFitText({ ...p, tilted: true }, 'Right stile', doc.units, recv), side).toMatch(/haunch slot at the (top|bottom) end, 5\/16" deep, tilted$/);
    }
  });

  it('a haunch stopping short of the edge plans the narrower strip', () => {
    const d0 = door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()]);
    const doc = haunched(d0, 'r', tenonAt('r', 'max').id, 0.25, 0.25);
    expect(stepOf(planOf(doc, 'r', tenonAt('r', 'max').id).mortise)[1]).toBe(0.25);
  });

  it('a flat rail whose width runs across the post\'s face refuses (HT-R8 would turn it; a haunch forces width ↔ long); without the haunch it plans', () => {
    const flat = (len?: number) => {
      door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail({ posture: 'flat', width: 0.75, thickness: 0.75 })], []);
      expect(s().addRectTenon('r', 'max', { ...F, width: 1 / 2, thickness: 1 / 4 })).toBeNull();
      const d0 = s().doc;
      const t = tenonAt('r', 'max');
      if (len === undefined) return { doc: d0, id: t.id };
      return { doc: mapWorld(d0, (w) => w.map((b) => (b.id === 'r' ? { ...b, rectTenons: rectTenonsOf(b).map((x) => (x.id === t.id ? { ...x, haunchFrom: 'max' as const, haunchInset: 0, haunchLength: len } : x)) } : b))), id: t.id };
    };
    const plain = flat();
    expect(typeof mortiseToFitPlan(plain.doc, 'r', plain.id)).not.toBe('string');
    const h = flat(0.25);
    expect(rectTenonFaults(worldParts(h.doc).find((b) => b.id === 'r')!, rectTenonsOf(worldParts(h.doc).find((b) => b.id === 'r')!).find((x) => x.id === h.id)!)).toEqual([]);
    expect(mortiseToFitPlan(h.doc, 'r', h.id)).toBe(mortiseFitHaunchAcross('Rail', 'Right stile'));
    expect(mortiseFitHaunchAcross('Rail', 'Right stile')).toBe("Rail's haunch would run across Right stile's face — a haunch needs the tenon's width along the mortise; clear the haunch.");
  });

  it('the haunch removed after the fit: the stepped mortise no longer fits (not "meets another mortise"); remove it, and the plain fit works', () => {
    const doc = base();
    setup(doc);
    const id = tenonAt('r', 'max').id;
    expect(s().mortiseToFit('r', id)).toBeNull();
    const stripped = mapWorld(s().doc, (w) => w.map((b) => (b.id === 'r'
      ? { ...b, rectTenons: rectTenonsOf(b).map((t) => { const { haunchFrom: _a, haunchInset: _b, haunchLength: _c, ...rest } = t; return rest; }) } : b)));
    expect(mortiseToFitPlan(stripped, 'r', id)).toBe(MORTISE_FIT_STEP_CHANGED('Rail', 'Right stile'));
    const cleared = mapWorld(stripped, (w) => w.map((b) => (b.id === 'R' ? withMortises(b, []) : b)));
    const p = planOf(cleared, 'r', id);
    expect(p.mortise.haunchSide).toBeUndefined();
  });

  it('a haunch ADDED after a plain fit reads the same way, and a changed haunch width too', () => {
    const d0 = door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()]);
    setup(d0);
    const id = tenonAt('r', 'max').id;
    expect(s().mortiseToFit('r', id)).toBeNull();
    const added = haunched(s().doc, 'r', id, 0.25);
    expect(mortiseToFitPlan(added, 'r', id)).toBe(MORTISE_FIT_STEP_CHANGED('Rail', 'Right stile'));
    setup(haunched(d0, 'r', id, 0.25));
    expect(s().mortiseToFit('r', id)).toBeNull();
    const narrower = haunched(s().doc, 'r', id, 0.25, 0.25);
    expect(mortiseToFitPlan(narrower, 'r', id)).toBe(MORTISE_FIT_STEP_CHANGED('Rail', 'Right stile'));
  });

  it('through + haunched: the main piece through, the step blind', () => {
    // A 3/4"-thick... the rail's tenon runs the stile's 3" width: a proud tenon (length 3) planned through.
    const d0 = door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()]);
    setup(d0);
    const id = tenonAt('r', 'max').id;
    expect(s().updateRectTenon('r', id, { length: 3, width: 2, thickness: 0.25, widthOffset: 0, thicknessOffset: 0 })).toBeNull();
    const doc = haunched(s().doc, 'r', id, 1);
    const p = planOf(doc, 'r', id);
    expect(p.mortise.through).toBe(true);
    expect(p.mortise.depth).toBeUndefined();
    expect(p.mortise.haunchDepth).toBe(1 + 1 / 16);
    expect(Object.keys(p.mortise)).toEqual(['face', 'from', 'along', 'alongFrom', 'station', 'acrossFrom', 'inset', 'long', 'short', 'through', 'haunchSide', 'haunchLong', 'haunchDepth']);
    expect(mortiseFitText(p, 'Right stile', doc.units)).toMatch(/^Cuts a 1\/4" × 2" through mortise in Right stile, with a 1\/2" haunch slot at /);
    setup(doc);
    expect(s().mortiseToFit('r', id)).toBeNull();
    expect(seatedInMortise(part('r'), tenonAt('r', 'max'), part('R'), mortisesOf(part('R'))[0]!, s().doc.bandTypes)).toBe(true);
  });

  it('a raked stool leg with a haunched apron tenon: stepped, tilted, and it seats', () => {
    let d = addTenonApron(squareStoolDocument(), 'Front right', 'Front left');
    const apron = worldParts(d).find((b) => b.name === 'Apron')!;
    const t = rectTenonsOf(apron).find((x) => x.end === 'min')!;
    const leg = worldParts(d).find((b) => mortisesOf(b).some((m) => seatedInMortise(apron, t, b, m, d.bandTypes)))!;
    d = mapWorld(d, (w) => w.map((b) => (b.id === leg.id ? withMortises(b, []) : b)));
    d = haunched(d, apron.id, t.id, 0.25);
    const ap = worldParts(d).find((b) => b.id === apron.id)!;
    expect(rectTenonFaults(ap, rectTenonsOf(ap).find((x) => x.id === t.id)!)).toEqual([]);
    const p = planOf(d, apron.id, t.id);
    expect(p.tilted).toBe(true);
    expect(p.mortise.haunchSide).toBeDefined();
    setup(d);
    expect(s().mortiseToFit(apron.id, t.id)).toBeNull();
    const recv = part(p.receiverId);
    const ap2 = part(apron.id);
    expect(mortisesOf(recv).some((m) => seatedInMortise(ap2, rectTenonsOf(ap2).find((x) => x.id === t.id)!, recv, m, s().doc.bandTypes && s().doc.bandTypes))).toBe(true);
  });
});


describe('copy review fu 756 E: the fit planner names a too-deep step', () => {
  it('a long haunch on a tenon that runs through a thin receiver: the fit faults on its step, with the step sentence', () => {
    setup(docOf(stile('L', 'Left stile', 0), stile('R', 'Right stile', 17, { width: 1 }), rail()));
    expect(s().addRectTenon('r', 'max', { ...F, length: 1.5 })).toBeNull();
    const doc = haunched(s().doc, 'r', tenonAt('r', 'max').id, 1.4);
    const plan = mortiseToFitPlan(doc, 'r', tenonAt('r', 'max').id);
    expect(plan).toBe('The haunch slot must be shallower than the mortise.');
  });
});

/* Round-edged cut tenons (fu 926, spec §6): a round tenon seats only in a round-ended mortise, both or neither; Mortise to fit and
 * an apron's Fit carry the tenon's ends. */
const roundTenon = (doc: SloydDocument, id: string, tenonId: string, round = true): SloydDocument => mapWorld(doc, (w) => w.map((b) => (b.id !== id ? b
  : { ...b, rectTenons: b.rectTenons!.map((x) => { if (x.id !== tenonId) return x; const { ends: _e, ...sq } = x; return round ? { ...sq, ends: 'round' as const } : sq; }) })));
describe('round-edged cut tenons: seating and fitting (fu 926)', () => {
  const frame = () => door([stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()]);
  it('four combinations', () => {
    const d0 = frame();
    const t = tenonAt('r', 'max');
    const p = planOf(d0, 'r', t.id);
    const r = worldParts(d0).find((b) => b.id === 'r')!, R = worldParts(d0).find((b) => b.id === 'R')!;
    const m: Mortise = { ...p.mortise, id: 'm' };
    const tr: RectTenon = { ...t, ends: 'round' };
    const mr: Mortise = { ...m, ends: 'round' };
    const seat = (tt: RectTenon, mm: Mortise) => seatedInMortise({ ...r, rectTenons: [tt] }, tt, withMortises(R, [mm]), mm);
    expect([seat(t, m), seat(tr, mr), seat(tr, m), seat(t, mr)]).toEqual([true, true, false, false]);
  });
  it('a Domino mortise seats no cut tenon', () => {
    const d0 = frame();
    const t = tenonAt('r', 'max');
    const m: Mortise = { ...planOf(d0, 'r', t.id).mortise, id: 'm', domino: '5x30' };
    const r = worldParts(d0).find((b) => b.id === 'r')!, R = worldParts(d0).find((b) => b.id === 'R')!;
    for (const tt of [t, { ...t, ends: 'round' as const }]) expect(seatedInMortise({ ...r, rectTenons: [tt] }, tt, withMortises(R, [m]), m)).toBe(false);
  });
  it('Mortise to fit copies ends, seats, and the pair is flush', () => {
    setup(roundTenon(frame(), 'r', tenonAt('r', 'max').id));
    const t = tenonAt('r', 'max');
    expect(planOf(s().doc, 'r', t.id).mortise.ends).toBe('round');
    expect(s().mortiseToFit('r', t.id)).toBeNull();
    const R = part('R'), m = mortisesOf(R)[0]!;
    expect(m.ends).toBe('round');
    expect(seatedInMortise(part('r'), t, R, m)).toBe(true);
    // Flush: the tenon's section ring at its shoulder and the mortise's drawn mouth are one point set in the world.
    const key = (p: readonly number[]) => p.map((v) => (Math.abs(v) < 5e-10 ? 0 : v).toFixed(9)).join(',');
    const sh = 3 + 14;   // the rail's max end: its shoulder on the stile's face
    const tenonPts = tenonSectionRing(part('r'), t).map(([y, z]) => key(toWorld(part('r'), { length: sh - 3, width: y, thickness: z })));
    const mouth = partGeometry(R).mortises[0]!.round!.mouth.map((p) => key(toWorld(R, { length: p[0]!, width: p[1]!, thickness: p[2]! })));
    expect(new Set(tenonPts)).toEqual(new Set(mouth));
  });
  it('round on a raked leg refuses; square plans as before', () => {
    let d = addTenonApron(squareStoolDocument(), 'Front right', 'Front left');
    const apron = worldParts(d).find((b) => b.name === 'Apron')!;
    const t = rectTenonsOf(apron).find((x) => x.end === 'min')!;
    const leg = worldParts(d).find((b) => mortisesOf(b).some((m) => seatedInMortise(apron, t, b, m, d.bandTypes)))!;
    const gone = mortisesOf(leg).find((m) => seatedInMortise(apron, t, leg, m, d.bandTypes))!;
    d = mapWorld(d, (w) => w.map((b) => (b.id === leg.id ? withMortises(b, mortisesOf(b).filter((m) => m.id !== gone.id)) : b)));
    expect(typeof mortiseToFitPlan(d, apron.id, t.id)).toBe('object');
    expect(mortiseToFitPlan(roundTenon(d, apron.id, t.id), apron.id, t.id)).toBe(MORTISE_FIT_ROUND_TILTED);
  });
  it('ends twin refuses: fitted square, then rounded', () => {
    const d0 = frame();
    const t = tenonAt('r', 'max');
    expect(s().mortiseToFit('r', t.id)).toBeNull();
    const d = roundTenon(s().doc, 'r', t.id);
    expect(mortiseToFitPlan(d, 'r', t.id)).toBe(MORTISE_FIT_ENDS_CHANGED('Rail', 'Right stile', true));
    expect(d0).toBeDefined();
  });
  it('turned pairing: a tenon rounded across its thickness (Review Focus 4)', () => {
    setup(docOf(stile('L', 'Left stile', 0, { thickness: 1.5 }), stile('R', 'Right stile', 17, { thickness: 1.5 }), rail({ thickness: 1.5 })));
    expect(s().addRectTenon('r', 'max', { length: 1, width: 0.5, thickness: 1, widthOffset: 0, thicknessOffset: 0 })).toBeNull();
    const t0 = tenonAt('r', 'max');
    setup(roundTenon(s().doc, 'r', t0.id));
    const t = tenonAt('r', 'max');
    expect(s().mortiseToFit('r', t.id)).toBeNull();
    const m = mortisesOf(part('R'))[0]!;
    expect(m.ends).toBe('round');
    expect(seatedInMortise(part('r'), t, part('R'), m)).toBe(true);
  });
  it('mirrored copy seats (Review Focus 2)', () => {
    const d: Definition = { id: 'd', boards: [stile('L', 'Left stile', 0), stile('R', 'Right stile', 17), rail()], instances: [], hardware: [] };
    setup(migrateDocument({ ...createDocument('Door'), definitions: [d], instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [0, 0, 0], rotation: 0 }] }));
    expect(s().addRectTenon('i/r', 'max', F)).toBeNull();
    setup(roundTenon(s().doc, 'i/r', tenonAt('i/r', 'max').id));
    expect(s().mortiseToFit('i/r', tenonAt('i/r', 'max').id)).toBeNull();
    const mir = { ...s().doc, instances: s().doc.instances.map((x) => ({ ...x, mirrored: true as const })) };
    const w = worldParts(mir);
    const r = w.find((b) => b.id === 'i/r')!, R = w.find((b) => b.id === 'i/R')!;
    expect(rectTenonsOf(r)[0]!.ends).toBe('round');
    expect(seatedInMortise(r, rectTenonsOf(r)[0]!, R, mortisesOf(R)[0]!)).toBe(true);
  });
  it('apron Fit re-cuts its leg mortises round', () => {
    const legs = plumbTable(true).filter((b) => b.name.endsWith('leg'));
    let d = addTenonApron(migrateDocument({ ...createDocument('Table'), boards: legs }), 'Front left leg', 'Front right leg',
      { joint: 'tenons', top: 28, width: 4, thickness: 0.75, tenon: 1 / 4, tenonLength: 1 / 2, offset: 0 });
    const apron = worldParts(d).find((b) => b.name === 'Apron')!;
    for (const t of rectTenonsOf(apron)) d = roundTenon(d, apron.id, t.id);
    setup(d);
    expect(s().fitApron(apron.id)).toBeNull();
    expect(s().past).toHaveLength(1);
    const a = part(apron.id);
    for (const t of rectTenonsOf(a)) {
      const held = worldParts(s().doc).flatMap((b) => mortisesOf(b).filter((m) => seatedInMortise(a, t, b, m)));
      expect(held).toHaveLength(1);
      expect(held[0]!.ends).toBe('round');
    }
  });
});
