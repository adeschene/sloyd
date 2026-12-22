import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createDocument, flatDocument, worldParts } from '../document/document';
import type { AngleCut, Board, Definition, SloydDocument } from '../document/document';
import { BOX, boxParts, FRAME, frameParts, rail, scarf, stile } from '../document/splineFixtures';
import type { KeyFields } from '../document/keyedMiters';
import { IMPERIAL } from '../units/length';
import type { SplineFields } from '../document/splines';
import {
  KEY_MATERIAL_UNKNOWN, keyAlready, keyCompound, keyFault, keyLeaning, keyLinkedDisagree, keyOffset,
  keyOutsideDefinition, keyKerfsCrowded, keyRatios, keyScarf, keySlotInTheWay, keyTooShort,
} from '../document/keyText';

/**
 * Keyed miters Task 7: the store actions (spec §7.3). `keyPlan` decides every refusal before `edit()` (the document object is
 * unchanged and nothing is pushed); the write is ONE `edit` (one undo entry); exploded is a silent no-op (SM-R8).
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, ...over });
const AUTO: KeyFields = { count: null, kerf: null, depth: null, material: null };
const stored = () => s().doc.boards as Board[];
const DONE = { corners: expect.any(Number), perCorner: expect.any(Number) };

/** The action refuses with `sentence`, before edit(): the document object unchanged (`===`), nothing pushed. */
function refuses(ids: string[], f: KeyFields, sentence: string | null) {
  const before = s().doc;
  const past = s().past.length;
  expect(s().keyMiters(ids, f)).toBe(sentence);
  expect(s().doc).toBe(before);
  expect(s().past.length).toBe(past);
}

beforeEach(() => setup(docOf(frameParts())));

describe('keyMiters (spec §7.3)', () => {
  it('the 4-part frame: ONE undo entry for 4 corners; undo leaves no miterKeys key; redo restores', () => {
    const before = s().doc;
    expect(s().keyMiters(FRAME, AUTO)).toEqual({ corners: 4, perCorner: 1 });
    expect(s().past.length).toBe(1);
    expect(stored().every((b) => b.miterKeys!.length === 2)).toBe(true);
    s().undo();
    expect(s().doc).toEqual(before);
    expect(stored().some((b) => 'miterKeys' in b)).toBe(false);
    s().redo();
    expect(stored().every((b) => b.miterKeys!.length === 2)).toBe(true);
  });

  it('a 4" box: one entry, 2 keys per corner', () => {
    setup(docOf(boxParts(0.75)));
    expect(s().keyMiters(BOX, AUTO)).toEqual({ corners: 4, perCorner: 2 });
    expect(s().past.length).toBe(1);
    expect(stored().every((b) => b.miterKeys!.length === 4)).toBe(true);
  });

  describe('every refusal before edit()', () => {
    it('ratios that differ (a 2:1 stile against a 1:2 rail: one plane, two angles)', () => {
      setup(docOf([stile('L', 'Left', 0, -1, { ratio: 2 }), rail('T', 'Top', true, { ratio: 0.5 })]));
      refuses(['L', 'T'], AUTO, keyRatios('Left', 'Top'));
    });

    it('a compound miter', () => {
      const [A, B] = scarf(1);
      const tilt = (b: Board, from: 'min' | 'max'): Board => ({ ...b, angleCuts: [{ ...b.angleCuts[0]!, across: { rise: 0.2, from } }] });
      setup(docOf([tilt(A!, 'min'), tilt(B!, 'max')]));
      refuses(['A', 'B'], AUTO, keyCompound('A', 'max'));
    });

    it('an offset miter (its line runs to neither corner of the end)', () => {
      const [A, B] = scarf(1);
      const c = A!.angleCuts[0]!;
      const offset: Board = { ...A!, angleCuts: [{ ...c, points: c.points.map(([p, q]) => [p, q + 0.2]) as AngleCut['points'] }] };
      setup(docOf([offset, { ...B!, position: [B!.position[0] - 0.2, 0, 0] }]));
      refuses(['A', 'B'], AUTO, keyOffset('A', 'max'));
    });

    it('a leaning part', () => {
      const [L, ...rest] = frameParts();
      setup(docOf([{ ...L!, lean: { x: 1e-12, z: 0, face: 'width' } }, ...rest]));
      refuses(FRAME, AUTO, keyLeaning('Left'));
    });

    it('a collinear scarf (no outside corner)', () => {
      setup(docOf(scarf(1)));
      refuses(['A', 'B'], AUTO, keyScarf('A', 'B'));
    });

    it('an end already keyed; the other corners are still free', () => {
      expect(s().keyMiters(['L', 'T'], AUTO)).toEqual(DONE);
      refuses(FRAME, AUTO, keyAlready('Left', 'max'));
      expect(s().keyMiters(['L', 'R', 'B'], AUTO)).toEqual(DONE);
    });

    it('an end already splined is keyed round its slot (fu 802); a typed depth that reaches it refuses', () => {
      const SPLINE: SplineFields = { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null };
      expect(s().splineMiters(['L', 'T'], SPLINE)).toEqual({ ...DONE, rows: 1 });
      refuses(FRAME, { ...AUTO, depth: 1 }, keySlotInTheWay('Left', 'max', 'spline'));
      expect(keySlotInTheWay('Left', 'max', 'spline')).toBe('The spline slots in the miter at Left\'s length max end leave no room for the key kerfs — change the Depth or Count, or move the slots first.');
      expect(s().keyMiters(FRAME, AUTO)).toEqual(DONE);
    });

    it('C13: L < 2N·kerf refuses (Count 4 on a 3/4" frame); Count 3 (L = 2N·kerf) plans', () => {
      refuses(FRAME, { ...AUTO, count: 4 }, keyTooShort('Left', 'Top'));
      refuses(FRAME, { ...AUTO, count: 2, kerf: 0.25 }, keyTooShort('Left', 'Top'));
      expect(s().keyMiters(FRAME, { ...AUTO, count: 3 })).toEqual({ corners: 4, perCorner: 3 });
    });

    it('fu 812: kerfs under one grid step that round onto one step refuse in their own words, not as `meets`', () => {
      // A 3/8" frame: the corner's run L = 3/8". Count 8 at 1/64" passes C13 (2N·kerf = 1/4" ≤ 3/8"), but the near faces
      // are L/8 = 3/64" apart before rounding, under the 1/16" step, so two round onto the same step and overlap.
      const thin = { thickness: 0.375 };
      const parts = () => [stile('L', 'Left', 0, -1, thin), stile('R', 'Right', 10.5, 1, thin), rail('T', 'Top', true, thin), rail('B', 'Bottom', false, thin)];
      setup(docOf(parts()));
      refuses(FRAME, { ...AUTO, count: 8, kerf: 1 / 64 }, keyKerfsCrowded('Left', 'Top', IMPERIAL));
      expect(keyKerfsCrowded('Left', 'Top', IMPERIAL)).toBe(
        'The keys at the corner between Left and Top are too close together for the 1/16" grid and would overlap — use a kerf of at least 1/16", or fewer keys.');
      // Metric: the step is 1 mm (a 10 mm frame, Count 8 at 0.5 mm: 2N·kerf = 8 mm ≤ 10 mm; L/8 = 1.25 mm, and the faces
      // 1.25·i + 0.375 mm round 0, 2, 3, 4, 5, 7, 8, 9: no two share a step, so it plans; Count 8 on 6 mm crowds).
      const mm = (t: number) => ({ thickness: t / 25.4 });
      const metric = (t: number) => docOf([stile('L', 'Left', 0, -1, mm(t)), stile('R', 'Right', 10.5, 1, mm(t)), rail('T', 'Top', true, mm(t)), rail('B', 'Bottom', false, mm(t))],
        { units: { display: 'metric-mm', precision: 1 } });
      setup(metric(6));
      refuses(FRAME, { ...AUTO, count: 8, kerf: 0.25 / 25.4, depth: 2 / 25.4 }, keyKerfsCrowded('Left', 'Top', { display: 'metric-mm', precision: 1 }));
      // One step of kerf never crowds (faces a whole step apart are at least one kerf apart): the same thin frame plans.
      setup(docOf(parts()));
      expect(s().keyMiters(FRAME, { ...AUTO, count: 3, kerf: 1 / 16 })).toEqual({ corners: 4, perCorner: 3 });
    });

    it('a kerf fault, named by kind (a typed depth past the face on a 1/2" box: off-face)', () => {
      setup(docOf(boxParts(0.5)));
      refuses(BOX, { ...AUTO, depth: 0.75 }, keyFault('Front', 'min', 'off-face'));
    });

    it('an unknown material', () => {
      refuses(FRAME, { ...AUTO, material: 'm-s-wenge' }, KEY_MATERIAL_UNKNOWN);
    });

    it('a partner outside a definition (C14), unless every copy\'s corner is keyed', () => {
      const d: Definition = { id: 'd', boards: [rail('T', 'Top', true)], instances: [], hardware: [] };
      const inst = (id: string, y: number) => ({ id, name: `Rail ${id}`, definition: 'd', position: [0, y, 0] as [number, number, number], rotation: 0 as const });
      setup(docOf([stile('L', 'Left', 0, -1)], { definitions: [d], instances: [inst('i1', 0)] }));
      expect(s().keyMiters(['L', 'i1/T'], AUTO)).toEqual(DONE);
      const twice = docOf([stile('L', 'Left', 0, -1)], { definitions: [d], instances: [inst('i1', 0), inst('i2', 40)] });
      setup(twice);
      const name = flatDocument(twice).boards.find((b) => b.id === 'i1/T')!.name;
      refuses(['L', 'i1/T'], AUTO, keyOutsideDefinition(name, 'Rail i1'));
      const L2 = { ...stile('L2', 'Left 2', 0, -1), position: [0, 40, 0] as [number, number, number] };
      setup(docOf([stile('L', 'Left', 0, -1), L2], { definitions: [d], instances: [inst('i1', 0), inst('i2', 40)] }));
      expect(s().keyMiters(['L', 'L2', 'i1/T', 'i2/T'], AUTO)).toEqual(DONE);
    });

    describe('links', () => {
      /** Two corners (a stile and a top rail each), the second 50 to the right, its stile `t2` thick; the rails linked. */
      function twoCorners(t2 = 0.75) {
        const far = (b: Board, id: string, name: string): Board => ({ ...b, id, name, position: [b.position[0] + 50, b.position[1], b.position[2]] });
        setup(docOf([stile('L1', 'Left 1', 0, -1), rail('T1', 'Top 1', true), far(stile('x', 'x', 0, -1, { thickness: t2 }), 'L2', 'Left 2'), far(rail('x', 'x', true), 'T2', 'Top 2')]));
        s().linkBoards(['T1', 'T2']);
        expect(s().doc.shapes).toHaveLength(1);
        useStore.setState({ past: [], future: [] });
      }

      it('a Shape whose two corners agree: one Shape still, both users keyed', () => {
        twoCorners();
        expect(s().keyMiters(['L1', 'T1', 'L2', 'T2'], AUTO)).toEqual(DONE);
        expect(s().doc.shapes).toHaveLength(1);
        expect(s().doc.shapes[0]!.miterKeys).toHaveLength(1);
        expect(worldParts(s().doc).filter((b) => b.id.startsWith('T')).every((b) => b.miterKeys!.length === 1)).toBe(true);
      });

      it('a Shape whose corners plan different kerfs (a 1/2" stile at the second: a shorter edge run): refused', () => {
        twoCorners(0.5);
        refuses(['L1', 'T1', 'L2', 'T2'], AUTO, keyLinkedDisagree(['Top 1', 'Top 2']));
      });
    });

    it('exploded and gesturing: null, nothing done (a silent no-op, never the planner\'s sentence); a stale id: null', () => {
      useStore.setState({ explode: 1 });
      refuses(FRAME, AUTO, null);
      refuses(FRAME, { ...AUTO, count: 0 }, null);
      useStore.setState({ explode: 0, gesturing: true });
      refuses(FRAME, AUTO, null);
      useStore.setState({ gesturing: false });
      refuses([...FRAME, 'gone'], AUTO, null);
    });
  });
});

describe('removeMiterKey', () => {
  it('removes one kerf (one undo entry); the last removal drops the key', () => {
    expect(s().keyMiters(['L', 'T'], { ...AUTO, count: 2, kerf: 1 / 16 })).toEqual({ corners: 1, perCorner: 2 });
    const [k0, k1] = stored().find((x) => x.id === 'L')!.miterKeys!;
    const t = stored().find((x) => x.id === 'T')!.miterKeys!;
    s().removeMiterKey('L', 'nope');
    expect(s().past.length).toBe(1);
    s().removeMiterKey('L', k0!.id);
    expect(s().past.length).toBe(2);
    expect(stored().find((x) => x.id === 'L')!.miterKeys).toEqual([k1]);
    expect(stored().find((x) => x.id === 'T')!.miterKeys).toEqual(t);
    s().removeMiterKey('L', k1!.id);
    expect('miterKeys' in stored().find((x) => x.id === 'L')!).toBe(false);
    s().undo();
    expect(stored().find((x) => x.id === 'L')!.miterKeys).toEqual([k1]);
  });

  it('refused while exploded', () => {
    expect(s().keyMiters(['L', 'T'], AUTO)).toEqual(DONE);
    const k = stored().find((x) => x.id === 'L')!.miterKeys![0]!;
    useStore.setState({ explode: 1 });
    const before = s().doc;
    s().removeMiterKey('L', k.id);
    expect(s().doc).toBe(before);
  });
});
