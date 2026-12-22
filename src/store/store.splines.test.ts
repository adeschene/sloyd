import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createDocument, flatDocument, worldParts } from '../document/document';
import type { Board, Definition, MiterSlot, ShapedBoard, SloydDocument } from '../document/document';
import { sharedOf } from '../document/links';
import { BOX, boxParts, FRAME, frameParts, rail, scarf, stile } from '../document/splineFixtures';
import type { SplineFields } from '../document/splines';
import {
  splineAlready, splineCompound, splineFault, splineLeaning, splineLinkedDisagree, splineLinkSplit, splineOutsideDefinition,
  splineOffset, splineRatios, splineTooShort, SPLINE_MATERIAL_UNKNOWN, splineThroughLengths,
} from '../document/splineText';

/**
 * Splined miters Task 7: the store action (spec §7.3). `splinePlan` decides every refusal before `edit()` (the document object
 * is unchanged and nothing is pushed); the write is ONE `edit` (one undo entry); refused while exploded or gesturing.
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, ...over });
const AUTO: SplineFields = { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null };
const stored = () => s().doc.boards as Board[];
/** Success: the counts the plan used (any). */
const DONE = { corners: expect.any(Number), perCorner: expect.any(Number), rows: 1 };

/** The action refuses with `sentence`, before edit(): the document object unchanged, nothing pushed. */
function refuses(ids: string[], f: SplineFields, sentence: string | null) {
  const before = s().doc;
  const past = s().past.length;
  expect(s().splineMiters(ids, f)).toBe(sentence);
  expect(s().doc).toBe(before);
  expect(s().past.length).toBe(past);
}

beforeEach(() => setup(docOf(frameParts())));

describe('splineMiters (spec §7.3)', () => {
  it('the 4-part frame: ONE undo entry for 4 corners; undo restores the before with no miterSlots key left (Review Focus 3)', () => {
    const before = s().doc;
    expect(s().splineMiters(FRAME, AUTO)).toEqual({ corners: 4, perCorner: 1, rows: 1 });   // the counts the plan used (the panel's note)
    expect(s().past.length).toBe(1);
    expect(stored().every((b) => b.miterSlots!.length === 2)).toBe(true);
    s().undo();
    expect(s().doc).toEqual(before);
    expect(stored().some((b) => 'miterSlots' in b)).toBe(false);
    s().redo();
    expect(stored().every((b) => b.miterSlots!.length === 2)).toBe(true);
  });

  it('a mitered box and a scarf, one entry each', () => {
    setup(docOf(boxParts(0.75)));
    expect(s().splineMiters(BOX, AUTO)).toEqual({ corners: 4, perCorner: 1, rows: 1 });
    expect(s().past.length).toBe(1);
    setup(docOf(scarf(1)));
    expect(s().splineMiters(['A', 'B'], AUTO)).toEqual({ corners: 1, perCorner: 1, rows: 1 });
    expect(s().past.length).toBe(1);
  });

  describe('every refusal before edit()', () => {
    it('ratios that differ (a 2:1 stile against a 1:2 rail: one plane, two angles)', () => {
      setup(docOf([stile('L', 'Left', 0, -1, { ratio: 2 }), rail('T', 'Top', true, { ratio: 0.5 })]));
      refuses(['L', 'T'], AUTO, splineRatios('Left', 'Top'));
    });

    it('a compound miter', () => {
      const [A, B] = scarf(1);
      const tilt = (b: Board, from: 'min' | 'max'): Board => ({ ...b, angleCuts: [{ ...b.angleCuts[0]!, across: { rise: 0.2, from } }] });
      setup(docOf([tilt(A!, 'min'), tilt(B!, 'max')]));
      refuses(['A', 'B'], AUTO, splineCompound('A', 'max'));
    });

    it('an offset miter (its line runs to neither corner of the end)', () => {
      const [A, B] = scarf(1);
      const c = A!.angleCuts[0]!;
      const offset: Board = { ...A!, angleCuts: [{ ...c, points: c.points.map(([p, q]) => [p, q + 0.2]) as typeof c.points }] };
      setup(docOf([offset, { ...B!, position: [B!.position[0] - 0.2, 0, 0] }]));
      refuses(['A', 'B'], AUTO, splineOffset('A', 'max'));
    });

    it('a leaning part', () => {
      const [L, ...rest] = frameParts();
      setup(docOf([{ ...L!, lean: { x: 1e-12, z: 0, face: 'width' } }, ...rest]));
      refuses(FRAME, AUTO, splineLeaning('Left'));
    });

    it('an end already slotted (C5)', () => {
      expect(s().splineMiters(['L', 'T'], AUTO)).toEqual(DONE);
      refuses(FRAME, AUTO, splineAlready('Left', 'max'));
      // The bottom corners alone are still free.
      expect(s().splineMiters(['L', 'R', 'B'], AUTO)).toEqual(DONE);
    });

    it('stops (or a count) leaving no slot on the shared face', () => {
      refuses(FRAME, { ...AUTO, stops: [1.5, 1] }, splineTooShort('Left', 'Top'));
    });

    it('a slot fault (typed depth past the long point), named by kind', () => {
      refuses(FRAME, { count: 1, kerf: null, depth: 0.6, stops: [0.5, 0.125], through: false, material: null }, splineFault('Left', 'max', 'breaks-out'));
    });

    it('exploded, gesturing and a stale id: null, nothing done', () => {
      useStore.setState({ explode: 1 });
      refuses(FRAME, AUTO, null);
      refuses(FRAME, { ...AUTO, count: 0 }, null);   // null, never the planner's sentence: refused at entry
      useStore.setState({ explode: 0, gesturing: true });
      refuses(FRAME, AUTO, null);
      useStore.setState({ gesturing: false });
      refuses([...FRAME, 'gone'], AUTO, null);
    });

    it('a corner across a definition boundary (C14), unless every copy\'s corner is splined', () => {
      const d: Definition = { id: 'd', boards: [rail('T', 'Top', true)], instances: [], hardware: [] };
      const inst = (id: string, y: number) => ({ id, name: `Rail ${id}`, definition: 'd', position: [0, y, 0] as [number, number, number], rotation: 0 as const });
      const once = docOf([stile('L', 'Left', 0, -1)], { definitions: [d], instances: [inst('i1', 0)] });
      setup(once);
      expect(s().splineMiters(['L', 'i1/T'], AUTO)).toEqual(DONE);   // one copy: every copy's corner is splined
      const twice = docOf([stile('L', 'Left', 0, -1)], { definitions: [d], instances: [inst('i1', 0), inst('i2', 40)] });
      setup(twice);
      const name = flatDocument(twice).boards.find((b) => b.id === 'i1/T')!.name;
      refuses(['L', 'i1/T'], AUTO, splineOutsideDefinition(name, 'Rail i1'));
      // Both copies met by their own stile, splined by the same plan: allowed.
      const L2 = { ...stile('L2', 'Left 2', 0, -1), position: [0, 40, 0] as [number, number, number] };
      setup(docOf([stile('L', 'Left', 0, -1), L2], { definitions: [d], instances: [inst('i1', 0), inst('i2', 40)] }));
      expect(s().splineMiters(['L', 'L2', 'i1/T', 'i2/T'], AUTO)).toEqual(DONE);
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

      it('a Shape whose two corners agree: one Shape still, both users slotted', () => {
        twoCorners();
        expect(s().splineMiters(['L1', 'T1', 'L2', 'T2'], AUTO)).toEqual(DONE);
        expect(s().doc.shapes).toHaveLength(1);
        expect(s().doc.shapes[0]!.miterSlots).toHaveLength(1);
        expect(worldParts(s().doc).filter((b) => b.id.startsWith('T')).every((b) => b.miterSlots!.length === 1)).toBe(true);
      });

      it('a Shape whose two corners plan different slots (a 1/2" stile at the second): refused', () => {
        twoCorners(0.5);
        refuses(['L1', 'T1', 'L2', 'T2'], AUTO, splineLinkedDisagree(['Top 1', 'Top 2']));
      });

      it('a MIRRORED Shape user (own flag): the stiles linked as a mirrored pair, Count 1 and 2 — one Shape, its slots min and sorted', () => {
        const [L, , T, B] = frameParts();
        const { id: _id, name: _n, position: _p, rotation: _r, ...shared } = L!;
        const shapeDoc = (): SloydDocument => docOf([
          { id: 'L', name: 'Left', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard,
          { id: 'R', name: 'Right', position: [10.5, 0, 0], rotation: 0, shape: 's1', mirrored: true } satisfies ShapedBoard,
          T!, B!,
        ] as unknown as Board[], { shapes: [{ id: 's1', ...sharedOf(shared as Board) }] });
        for (const count of [1, 2]) {
          setup(shapeDoc());
          // The mirrored user resolves to the right stile: its long points on the outside (world X max).
          expect(worldParts(s().doc).find((b) => b.id === 'R')!.angleCuts).toEqual(stile('R', 'Right', 10.5, 1).angleCuts);
          expect(s().splineMiters(FRAME, { ...AUTO, count })).toEqual({ corners: 4, perCorner: count, rows: 1 });
          expect(s().doc.shapes).toHaveLength(1);
          const ss = s().doc.shapes[0]!.miterSlots!;
          expect(ss).toHaveLength(2 * count);
          expect(ss.every((x) => x.stationFrom === 'min' && x.insetFrom === 'min')).toBe(true);
          const rank = (x: MiterSlot) => (x.end === 'min' ? 0 : 1);
          expect([...ss].sort((x, y) => rank(x) - rank(y) || x.station! - y.station!)).toEqual(ss);
          expect(stored().filter((b) => b.id === 'L' || b.id === 'R').every((b) => !('miterSlots' in b))).toBe(true);
        }
      });

      it('a Shape user with no corner here would split the link: refused', () => {
        twoCorners();
        refuses(['L1', 'T1'], AUTO, splineLinkSplit(['Top 1', 'Top 2']));
      });
    });
  });
});

describe('removeMiterSlot (C6)', () => {
  it('removes one slot (one undo entry); the last removal drops the key', () => {
    expect(s().splineMiters(['L', 'T'], AUTO)).toEqual(DONE);
    const [a, b] = [stored().find((x) => x.id === 'T')!.miterSlots!, stored().find((x) => x.id === 'L')!.miterSlots!];
    expect([a.length, b.length]).toEqual([1, 1]);
    s().removeMiterSlot('T', 'nope');
    expect(s().past.length).toBe(1);
    s().removeMiterSlot('T', a[0]!.id);
    expect(s().past.length).toBe(2);
    expect('miterSlots' in stored().find((x) => x.id === 'T')!).toBe(false);
    expect(stored().find((x) => x.id === 'L')!.miterSlots).toEqual(b);
    // With two on one end (Count 2), one removal keeps the other.
    setup(docOf(frameParts()));
    expect(s().splineMiters(['L', 'T'], { ...AUTO, count: 2 })).toEqual({ corners: 1, perCorner: 2, rows: 1 });
    const [k0, k1] = stored().find((x) => x.id === 'L')!.miterSlots!;
    s().removeMiterSlot('L', k0!.id);
    expect(stored().find((x) => x.id === 'L')!.miterSlots).toEqual([k1]);
  });

  it('refused while exploded or gesturing', () => {
    expect(s().splineMiters(['L', 'T'], AUTO)).toEqual(DONE);
    const id = stored().find((x) => x.id === 'T')!.miterSlots![0]!.id;
    const before = s().doc;
    useStore.setState({ explode: 1 });
    s().removeMiterSlot('T', id);
    expect(s().doc).toBe(before);
    useStore.setState({ explode: 0, gesturing: true });
    s().removeMiterSlot('T', id);
    expect(s().doc).toBe(before);
  });
});


describe('splineMiters, Through and the spline material (through splines spec §6, §6a)', () => {
  const THROUGH: SplineFields = { ...AUTO, through: true };

  it('the frame, the box and the scarf through: ONE undo entry each, one slot per end; undo leaves no miterSlots key', () => {
    for (const [doc, ids, n] of [[docOf(frameParts()), FRAME, 4], [docOf(boxParts(0.75)), BOX, 4], [docOf(scarf(1)), ['A', 'B'], 1]] as const) {
      setup(doc);
      const before = s().doc;
      expect(s().splineMiters([...ids], THROUGH)).toEqual({ corners: n, perCorner: 1, rows: 1 });
      expect(s().past.length).toBe(1);
      expect(stored().filter((b) => b.miterSlots).every((b) => b.miterSlots!.every((x) => x.through === true))).toBe(true);
      s().undo();
      expect(s().doc).toEqual(before);
      expect(stored().some((b) => 'miterSlots' in b)).toBe(false);
    }
  });

  it('a different-length miter or an unknown material refuses before edit()', () => {
    setup(docOf(frameParts({ railWidth: 1.25 })));
    refuses(FRAME, THROUGH, splineThroughLengths('Left', 'Top'));
    setup(docOf(frameParts()));
    refuses(FRAME, { ...THROUGH, material: 'm-s-wenge' }, SPLINE_MATERIAL_UNKNOWN);
  });

  it('Review Focus 5: a custom spline material is kept by the slots alone, gone after undo, and pruned once the slots go', () => {
    // A custom material is in the catalog only while something uses it (edit() prunes), so it is seeded with setState on the
    // stiles; they go to pine AFTER the spline, leaving wenge used by the spline slots alone.
    const wenge = { id: 'm-s-wenge', kind: 'solid' as const, label: 'Wenge', color: '#3a2a20' };
    setup(docOf(frameParts().map((b) => (b.id === 'L' || b.id === 'R' ? { ...b, material: wenge.id } : b)), { materials: [wenge] }));
    const before = s().doc;
    for (const through of [false, true]) {
      expect(s().splineMiters(FRAME, { ...AUTO, through, material: wenge.id })).toEqual({ corners: 4, perCorner: 1, rows: 1 });
      expect(stored().every((b) => b.miterSlots!.every((x) => x.material === wenge.id))).toBe(true);
      s().updateBoards(['L', 'R'], { material: 'pine' });
      expect(stored().every((b) => b.material === 'pine')).toBe(true);
      expect(s().doc.materials).toEqual([wenge]);   // kept by the spline slots alone (materialUses counts them)
      s().undo();
      s().undo();
      expect(s().doc).toEqual(before);
      expect(stored().some((b) => 'miterSlots' in b)).toBe(false);
    }
    // Redo both; then remove every slot: the custom material goes with the last of them.
    s().redo();
    s().redo();
    for (const b of stored()) for (const x of b.miterSlots ?? []) s().removeMiterSlot(b.id, x.id);
    expect(stored().some((b) => 'miterSlots' in b)).toBe(false);
    expect(s().doc.materials).toEqual([]);
  });

  it('a corner across a definition boundary (C14) refuses through as stopped does', () => {
    const d: Definition = { id: 'd', boards: [rail('T', 'Top', true)], instances: [], hardware: [] };
    const inst = (id: string, y: number) => ({ id, name: `Rail ${id}`, definition: 'd', position: [0, y, 0] as [number, number, number], rotation: 0 as const });
    const twice = docOf([stile('L', 'Left', 0, -1)], { definitions: [d], instances: [inst('i1', 0), inst('i2', 40)] });
    setup(twice);
    const name = flatDocument(twice).boards.find((b) => b.id === 'i1/T')!.name;
    refuses(['L', 'i1/T'], THROUGH, splineOutsideDefinition(name, 'Rail i1'));
    setup(docOf([stile('L', 'Left', 0, -1)], { definitions: [d], instances: [inst('i1', 0)] }));
    expect(s().splineMiters(['L', 'i1/T'], THROUGH)).toEqual(DONE);
    expect((s().doc.definitions[0]!.boards[0] as Board).miterSlots![0]!.through).toBe(true);
  });

  describe('links (agree)', () => {
    function twoCorners(t2 = 0.75) {
      const far = (b: Board, id: string, name: string): Board => ({ ...b, id, name, position: [b.position[0] + 50, b.position[1], b.position[2]] });
      setup(docOf([stile('L1', 'Left 1', 0, -1), rail('T1', 'Top 1', true), far(stile('x', 'x', 0, -1, { thickness: t2 }), 'L2', 'Left 2'), far(rail('x', 'x', true), 'T2', 'Top 2')]));
      s().linkBoards(['T1', 'T2']);
      useStore.setState({ past: [], future: [] });
    }

    it('a Shape\'s two users get EQUAL through slots, with the material: one Shape still, one through slot on it', () => {
      twoCorners();
      expect(s().splineMiters(['L1', 'T1', 'L2', 'T2'], { ...THROUGH, material: 'walnut' })).toEqual(DONE);
      expect(s().doc.shapes).toHaveLength(1);
      const [x] = s().doc.shapes[0]!.miterSlots!;
      expect(s().doc.shapes[0]!.miterSlots).toHaveLength(1);
      expect([x!.through, x!.material]).toEqual([true, 'walnut']);
    });

    it('a Shape whose corners would plan different through slots (a 1/2" stile at the second): refused (mutated: agree true, red)', () => {
      twoCorners(0.5);
      refuses(['L1', 'T1', 'L2', 'T2'], THROUGH, splineLinkedDisagree(['Top 1', 'Top 2']));
    });

    it('a MIRRORED Shape user: the stiles linked as a mirrored pair — one Shape, its through slots insetFrom min', () => {
      const [L, , T, B] = frameParts();
      const { id: _id, name: _n, position: _p, rotation: _r, ...shared } = L!;
      setup(docOf([
        { id: 'L', name: 'Left', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard,
        { id: 'R', name: 'Right', position: [10.5, 0, 0], rotation: 0, shape: 's1', mirrored: true } satisfies ShapedBoard,
        T!, B!,
      ] as unknown as Board[], { shapes: [{ id: 's1', ...sharedOf(shared as Board) }] }));
      expect(s().splineMiters(FRAME, THROUGH)).toEqual({ corners: 4, perCorner: 1, rows: 1 });
      expect(s().doc.shapes).toHaveLength(1);
      const ss = s().doc.shapes[0]!.miterSlots!;
      expect(ss.map((x) => [x.end, x.through, x.insetFrom])).toEqual([['min', true, 'min'], ['max', true, 'min']]);
    });
  });
});
