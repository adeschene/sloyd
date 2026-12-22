import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, flatDocument, worldParts } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { checkDesign } from '../document/designCheck';
import { roundStock } from '../document/roundStock';
import { clearance } from '../document/roundStockFixtures';
import { ROUND_MEETS_HOLE, ROUND_NOT_POSITIVE } from '../document/roundStockText';
import { tenonJoints } from '../document/tenonJoints';
import { toWorld } from '../document/snapPoints';
import { stretcherOf } from '../document/stretchers';
import { squareStoolDocument } from '../document/stoolFixture';

const s = () => useStore.getState();
const setup = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const world = () => worldParts(s().doc);
const get = (id: string) => world().find((b) => b.id === id)!;
const axis = (b: Board) => [0, b.length].flatMap((l) => toWorld(b, { length: l, width: b.width / 2, thickness: b.thickness / 2 }));
const along = (b: Board) => { const p = axis(b); return [0, 1, 2].map((i) => (p[i + 3]! - p[i]!) / b.length); };
const near = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 9));
const bar = (id: string, o: Partial<Board> = {}) => createBoard({ id, name: id, posture: 'flat', length: 14, width: 1, thickness: 1, position: [0, 5, 0], ...o });

describe('setRound (fu 477)', () => {
  beforeEach(() => setup({ ...createDocument(), boards: [bar('r')] }));
  it('turns, resizes about the centre line and squares, one entry each; the same diameter none', () => {
    const was = axis(get('r'));
    expect(s().setRound('r', 1)).toBeNull();
    expect(roundStock(get('r'))).toBe(1);
    expect(s().setRound('r', 1)).toBeNull();
    expect(s().past).toHaveLength(1);
    expect(s().setRound('r', 1.25)).toBeNull();
    expect(roundStock(get('r'))).toBe(1.25);
    near(axis(get('r')), was);
    expect(s().setRound('r', null)).toBeNull();
    expect(get('r').profiles).toEqual([]);
    expect(s().past).toHaveLength(3);
    s().undo(); s().undo();
    expect(roundStock(get('r'))).toBe(1);
  });
  it('refuses, writing nothing: a size not above zero, a tenon it could not carry, a hole in the waste', () => {
    expect(s().setRound('r', 0)).toBe(ROUND_NOT_POSITIVE);
    setup({ ...createDocument(), boards: [bar('r', { tenons: [{ id: 't', end: 'min', diameter: 0.625, length: 1 }] })] });
    expect(s().setRound('r', 1)).toBeNull();
    const before = s().doc;
    expect(s().setRound('r', 0.5)).toEqual(expect.any(String));
    expect(s().doc).toBe(before);
    setup({ ...createDocument(), boards: [bar('r', { holes: [{ id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min', station: 7, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.2 }] })] });
    expect(s().setRound('r', 1)).toBe(ROUND_MEETS_HOLE);
    expect(s().past).toHaveLength(0);
  });
  it('does nothing while exploded', () => {
    useStore.setState({ explode: 1 });
    expect(s().setRound('r', 1)).toBeNull();
    expect(roundStock(get('r'))).toBeNull();
  });
  it('linked rungs: a new diameter keeps each on its own centre line, both still seated, one entry', () => {
    setup(squareStoolDocument());
    const id = (n: string) => world().find((b) => b.name === n)!.id;
    expect(s().addStretcher([id('Front left'), id('Front right')], 5, 0.875, 0.5, false, true)).toBeNull();
    const a = s().selectedIds[0]!;
    expect(s().addStretcher([id('Back left'), id('Back right')], 5, 0.875, 0.5, false, true)).toBeNull();
    const b = s().selectedIds[0]!;
    s().linkBoards([a, b]);
    expect(get(a).shape).toBeDefined();
    expect(get(b).shape).toBe(get(a).shape);
    const was = [a, b].map((x) => axis(get(x)));
    const n = s().past.length;
    expect(s().setRound(a, 1)).toBeNull();
    expect(s().past).toHaveLength(n + 1);
    [a, b].forEach((x, i) => {
      near(axis(get(x)), was[i]!);
      expect(roundStock(get(x))).toBe(1);
      expect(stretcherOf(world(), get(x))).toMatchObject({ seated: true });
      for (const d of clearance(s().doc, x)) expect(d).toBeGreaterThanOrEqual(-1e-9);
    });
  });
  describe('on a seated rung: its shoulder re-fitted in the same edit', () => {
    const lean = { x: 0.15, z: 0.1, face: 'width' as const, square: true as const };
    const leg = (id: string, x: number, z: number) => createBoard({ id, name: id, posture: 'upright', length: 28, width: 1.75, thickness: 1.75, position: [x, 0, z], lean });
    const rung = (fitted: boolean) => {
      setup({ ...createDocument(), boards: [leg('A', 0, 0), leg('D', 46.25, 22.25)] });
      expect(s().addStretcher(['A', 'D'], 8, 1, 0.5, fitted, true)).toBeNull();
      return s().selectedIds[0]!;
    };
    it.each([[false, 1.25], [false, null], [true, 1.25], [true, null]] as const)('cut to the legs %s, to %s: never into the leg, one entry, undone whole', (fitted, to) => {
      const id = rung(fitted);
      const before = s().doc, n = s().past.length;
      expect(s().setRound(id, to)).toBeNull();
      for (const d of clearance(s().doc, id)) { expect(d).toBeGreaterThanOrEqual(-1e-9); expect(d).toBeLessThanOrEqual(fitted ? 1e-9 : 0.05); }
      expect(stretcherOf(world(), get(id))).toMatchObject({ seated: true, ...(fitted ? { fitted: 'flush' } : {}) });
      expect(roundStock(get(id))).toBe(to);
      expect(s().past).toHaveLength(n + 1);
      s().undo();
      expect(s().doc).toBe(before);
    });
    it('a refused fit writes nothing', () => {
      const id = rung(false);
      const before = s().doc;
      expect(s().setRound(id, 4)).toEqual(expect.any(String));
      expect(s().doc).toBe(before);
    });
  });
  it('linked splayed legs bored into the seat: a linked pair turned and made thicker, all four stay seated', () => {
    setup(squareStoolDocument());
    const legs = () => world().filter((b) => b.name !== 'Seat');
    const seat = world().find((b) => b.name === 'Seat')!.id;
    expect(typeof s().boreLegSockets(seat, 0.75, true)).not.toBe('string');
    const joints = () => tenonJoints(flatDocument(s().doc)).length;
    const kinds = () => checkDesign(flatDocument(s().doc), { width: null, depth: null, height: null, maxParts: 99 }).map((v) => v.kind).sort();
    const before = kinds();
    expect(joints()).toBe(4);
    const d = legs()[0]!.width;
    expect(s().setRound(legs()[0]!.id, d)).toBeNull();
    const was = legs().map((b) => ({ top: axis(b).slice(3), dir: along(b), length: b.length }));
    const shape = legs()[0]!.shape;
    expect(legs().filter((b) => b.shape === shape)).toHaveLength(2); // the other two are its mirror images
    expect(s().setRound(legs()[0]!.id, d + 0.25)).toBeNull();
    // The follow lets a leg grow at its FOOT (its shoulder moves with its thickness); its top and its line stay.
    legs().forEach((b, i) => {
      expect(roundStock(b)).toBe(b.shape === shape ? d + 0.25 : null);
      if (b.shape === shape) expect(b.length).toBeGreaterThan(was[i]!.length); else expect(b.length).toBe(was[i]!.length);
      near(axis(b).slice(3), was[i]!.top); near(along(b), was[i]!.dir);
    });
    expect(joints()).toBe(4);
    expect(kinds()).toEqual(before);
  });
});
