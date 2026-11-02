import { beforeEach, describe, expect, it } from 'vitest';
import type { Board, Definition, RectTenon, SloydDocument } from './types';
import { createBoard, createDocument, flatDocument, migrateDocument } from './document';
import { displayNames, worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { linkByRole } from './roleLinks';
import { checkDesign, type DesignLimits } from './designCheck';
import { mortisesOf, withMortises } from './mortises';
import { rectTenonFaults, rectTenonsOf } from './rectTenons';
import { seatedInMortise } from './mortiseJoints';
import { squareStoolDocument } from './stoolFixture';
import { addTenonApron } from './apronTenonsFixture';
import { mortiseToFitPlan, type FitPlan } from './mortiseFit';
import { STRETCHER_CONTAINERS } from './stretcherText';
import {
  MORTISE_FIT_DONE, MORTISE_FIT_INTERNAL, MORTISE_FIT_NO_FACE, MORTISE_FIT_TWO, MORTISE_MEETS_RECT, mortiseFitMirrored, mortiseFitText,
  rectTenonFaultText,
} from './rectTenonText';
import { useStore } from '../store/store';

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
    expect(mortiseToFitPlan(s().doc, 'r', tenonAt('r', 'max').id)).toBe(STRETCHER_CONTAINERS);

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
