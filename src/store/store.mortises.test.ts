import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, worldParts } from '../document/document';
import type { Board, Mortise, RectTenon, SloydDocument } from '../document/document';
import { rectTenonFaults } from '../document/rectTenons';
import { squareStoolLegs } from '../document/stoolFixture';

/** Apron tenons Task 1's owed write-back test (schema 37): `mortises` and `rectTenons` are SHARED (inv 45); a removal written
 *  through the store's ordinary edit path, the key present as `undefined`, leaves no key on the Shape (never `[]`, never
 *  `undefined`; inv 46's removal rule). */
const s = () => useStore.getState();
const m: Mortise = { id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 3, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1 };
const t: RectTenon = { id: 'r1', end: 'min', length: 1, width: 1, widthFrom: 'min', widthInset: 0.25, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.5 };
const leg = (over: Partial<Board> = {}) => createBoard({ id: 'a', name: 'Leg', length: 28, width: 1.5, thickness: 1.5, posture: 'upright', ...over });
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};

describe('mortises and rect tenons through the store and links (apron tenons spec §3)', () => {
  beforeEach(() => setup({ ...createDocument('T'), boards: [leg({ mortises: [m], rectTenons: [t] }), leg({ id: 'b', name: 'Leg 2', position: [10, 0, 0], mortises: [m], rectTenons: [t] })] }));

  it('linked: the Shape holds the mortise once; removing it as `undefined` through updateBoard leaves no key anywhere', () => {
    s().linkBoards(['a', 'b']);
    expect(s().doc.shapes).toHaveLength(1);
    expect(s().doc.shapes[0]!.mortises).toEqual([m]);
    s().updateBoard('a', { mortises: undefined });
    const doc = s().doc;
    expect('mortises' in doc.shapes[0]!).toBe(false);
    expect(worldParts(doc).every((p) => !('mortises' in p))).toBe(true);
    // The rect tenons were not touched, and are still shared by both users.
    expect(doc.shapes[0]!.rectTenons).toEqual([t]);
    s().updateBoard('b', { rectTenons: undefined });
    expect('rectTenons' in s().doc.shapes[0]!).toBe(false);
    expect(worldParts(s().doc).every((p) => !('rectTenons' in p))).toBe(true);
  });
});

describe('the store\'s other readers refuse or keep a tenon or mortise (apron tenons spec §6)', () => {
  /** An on-edge apron, tenoned at both ends (`t` at min, a 1/2" one at max). */
  const apron = (over: Partial<Board> = {}) => createBoard({ id: 'ap', name: 'Apron', length: 12, width: 3, thickness: 0.75, posture: 'on-edge', position: [20, 10, 0],
    rectTenons: [{ ...t, width: 2, widthInset: 0.5, thickness: 0.25, thicknessInset: 0.25 }, { ...t, id: 'r2', end: 'max', width: 2, widthInset: 0.5, thickness: 0.25, thicknessInset: 0.25 }], ...over });
  const refusedUnchanged = (act: () => string | null, sentence: string) => {
    const before = s().doc;
    expect(act()).toBe(sentence);
    expect(s().doc).toBe(before);
    expect(s().past).toHaveLength(0);
  };

  it('setLean refuses a tenoned apron and changes nothing; Clear is never refused', () => {
    setup({ ...createDocument('T'), boards: [apron({ posture: 'upright' })] });
    refusedUnchanged(() => s().setLean(['ap'], { rake: 5 }), 'Apron has a tenon — remove it first.');
    expect(s().setLean(['ap'], null)).toBeNull();
  });

  it('a mortised leg still leans, keeping its mortises', () => {
    setup({ ...createDocument('T'), boards: [leg({ mortises: [m] })] });
    expect(s().setLean(['a'], { rake: 5 })).toBeNull();
    const after = worldParts(s().doc)[0]!;
    expect(after.lean).toBeDefined();
    expect(after.mortises).toEqual([m]);
  });

  it('Level the ends carries a mortised leg\'s mortises (as hole rows): one undo entry, the station rebased with the foot', () => {
    const lv = squareStoolLegs()[0]!;
    const M: Mortise = { ...m, along: 'length', alongFrom: 'min', station: 8, face: 'width', from: 'max', long: 1, short: 0.25, depth: 0.5 };
    // Re-leaned at half its rake: the foot is shortened by 3/8" (levelEnds.test.ts), so a station from the foot drops by it.
    setup({ ...createDocument('T'), boards: [{ ...lv, id: 'a', lean: { ...lv.lean!, x: lv.lean!.x * 0.5 }, mortises: [M] }] });
    expect(s().levelEnds('a')).toBeNull();
    expect(s().past).toHaveLength(1);
    expect(worldParts(s().doc)[0]!.mortises).toEqual([{ ...M, station: 7.625 }]);
  });

  it('Level the ends refuses a rect-tenoned leg inside an instance by its display name (`nameOf`), and changes nothing', () => {
    const lv = squareStoolLegs()[0]!;
    setup({ ...createDocument('T'), boards: [],
      definitions: [{ id: 'dd', boards: [{ ...lv, id: 'lg', name: 'Leg', rectTenons: [t] }], instances: [], hardware: [] }],
      instances: [{ id: 'i1', name: 'Base', definition: 'dd', position: [0, 0, 0], rotation: 0 }] });
    refusedUnchanged(() => s().levelEnds('i1/lg'), "Remove Base › Leg's tenons first, then level the ends.");
  });

  it('addTenon refuses a round tenon on an end with a rectangular tenon, and one reaching the other end\'s', () => {
    setup({ ...createDocument('T'), boards: [apron({ rectTenons: [apron().rectTenons![0]!] })] });
    refusedUnchanged(() => s().addTenon('ap', 'min', 0.5, 0.5), 'This end already has a tenon.');
    // Reaching the min end's rect tenon (its shoulder 1" in) from the max end: an 11.5" round tenon.
    refusedUnchanged(() => s().addTenon('ap', 'max', 0.5, 11.5), 'The round tenon would run into the tenon at the other end — shorten one.');
    // A short one at the max end is clear of it and taken.
    expect(s().addTenon('ap', 'max', 0.5, 1)).toBeNull();
    expect(worldParts(s().doc)[0]!.tenons).toHaveLength(1);
  });

  it('a rectangular tenon already faulted (`clear`, a hole in its zone) is not blamed on a round tenon that adds nothing to it', () => {
    const hole = { id: 'h', face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 0.25, along: 'length' as const, alongFrom: 'min' as const,
      station: 0.5, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 1.5 };
    const b = apron({ rectTenons: [apron().rectTenons![0]!], holes: [hole] });
    expect(rectTenonFaults(b, b.rectTenons![0]!)).toContain('clear');
    setup({ ...createDocument('T'), boards: [b] });
    expect(s().addTenon('ap', 'max', 0.5, 1)).toBeNull();
  });

  it('updateTenon refuses lengthening a round tenon into the rectangular tenon at the other end', () => {
    setup({ ...createDocument('T'), boards: [apron({ rectTenons: [apron().rectTenons![0]!], tenons: [{ id: 'rd', end: 'max', diameter: 0.5, length: 1 }] })] });
    refusedUnchanged(() => s().updateTenon('ap', 'rd', { end: 'max', diameter: 0.5, length: 11.5 }), 'The round tenon would run into the tenon at the other end — shorten one.');
    expect(s().updateTenon('ap', 'rd', { end: 'max', diameter: 0.5, length: 2 })).toBeNull();
  });
});

describe('Mortise ends through the store (fu 926, spec §3, §5)', () => {
  const step = { haunchSide: 'max' as const, haunchLong: 0.5, haunchDepth: 0.25 };
  const edit = (over: Partial<Mortise> = {}) => ({ station: m.station, inset: m.inset, long: m.long, short: m.short, depth: m.depth, ...over });
  it('addMortise writes round ends', () => {
    setup({ ...createDocument('T'), boards: [leg()] });
    expect(s().addMortise('a', { face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 3, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1, ends: 'round' })).toBeNull();
    expect(worldParts(s().doc)[0]!.mortises![0]!.ends).toBe('round');
  });
  it('updateMortise sets and removes ends; an absent ends keeps it', () => {
    setup({ ...createDocument('T'), boards: [leg({ mortises: [m] })] });
    expect(s().updateMortise('a', 'm1', { ...edit(), ends: 'round' })).toBeNull();
    expect(worldParts(s().doc)[0]!.mortises![0]!.ends).toBe('round');
    expect(s().updateMortise('a', 'm1', edit({ station: 4 }))).toBeNull();
    expect(worldParts(s().doc)[0]!.mortises![0]!.ends).toBe('round');
    expect(s().updateMortise('a', 'm1', { ...edit({ station: 4 }), ends: null })).toBeNull();
    expect('ends' in worldParts(s().doc)[0]!.mortises![0]!).toBe(false);
  });
  it('Round on a stepped mortise is refused, nothing changes', () => {
    setup({ ...createDocument('T'), boards: [leg({ mortises: [{ ...m, ...step }] })] });
    const before = s().doc;
    expect(s().updateMortise('a', 'm1', { ...edit(), ends: 'round' })).toBe("A round-ended mortise can't be stepped or tilted: make its ends square first.");
    expect(s().doc).toBe(before);
    expect(s().past).toHaveLength(0);
  });
});
