import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, migrateDocument, worldParts } from '../document/document';
import { linkByRole } from '../document/roleLinks';
import type { Board, HoleRow, RectTenon, SloydDocument } from '../document/document';
import { rectTenonFaults, rectTenonsOf, tenonOffset } from '../document/rectTenons';
import { RECT_TENON_END_TAKEN, rectTenonFaultText, rectTenonLeaning, rectTenonShrinkClear } from '../document/rectTenonText';
import { archCurve } from '../document/curves';

/** Hand-placed tenons Task 3 (spec §3.1, §3.2): Add tenon and tenon edits grow the part, shoulder fixed; every refusal before
 *  `edit()`, one undo entry. */
const s = () => useStore.getState();
const rail = (over: Partial<Board> = {}) => createBoard({ id: 'r', name: 'Rail', length: 20, width: 3, thickness: 0.75, ...over });
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const docOf = (...boards: Board[]): SloydDocument => ({ ...createDocument('T'), boards });
const part = (id = 'r') => worldParts(s().doc).find((b) => b.id === id)!;
/** Centred, 2 × 1/4, 1 long. */
const F = { length: 1, width: 2, thickness: 0.25, widthOffset: 0, thicknessOffset: 0 };
const T = (end: RectTenon['end'], over: Partial<RectTenon> = {}): RectTenon =>
  ({ id: `t-${end}`, end, length: 1, width: 2, widthFrom: 'min', widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25, ...over });
/** A bore into the max end face (end grain): it moves out with the end, into the tenon's zone. */
const endBore: HoleRow = { id: 'h', face: 'length', from: 'max', diameter: 0.25, depth: 0.5, along: 'width', alongFrom: 'min', station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 };

beforeEach(() => setup(docOf(rail())));

describe('addRectTenon (spec §3.1)', () => {
  it('on a free end: the part grows by the tenon, one undo entry, undo restores the document', () => {
    const before = structuredClone(s().doc);
    expect(s().addRectTenon('r', 'max', F)).toBeNull();
    expect(part().length).toBe(21);
    expect(part().position).toEqual([0, 0, 0]);
    expect(rectTenonsOf(part())).toEqual([{ id: expect.any(String), end: 'max', length: 1, width: 2, widthFrom: 'min', widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 }]);
    expect(rectTenonFaults(part(), rectTenonsOf(part())[0]!)).toEqual([]);
    expect(s().past.length).toBe(1);
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('places an offset section by tenonPlace (signed, toward the max face)', () => {
    expect(s().addRectTenon('r', 'min', { ...F, widthOffset: 0.25, thicknessOffset: -0.125 })).toBeNull();
    const t = rectTenonsOf(part())[0]!;
    expect([t.widthFrom, t.widthInset, t.thicknessFrom, t.thicknessInset]).toEqual(['max', 0.25, 'min', 0.125]);
    expect(part().position).toEqual([-1, 0, 0]);
  });

  it('refuses each fault kind with its words, before edit()', () => {
    // size: wider than the stock.
    expect(s().addRectTenon('r', 'max', { ...F, width: 3.5 })).toBe(rectTenonFaultText('size'));
    // end: the end carries a round tenon.
    setup(docOf(rail({ tenons: [{ id: 'rt', end: 'max', diameter: 0.5, length: 1 }] })));
    expect(s().addRectTenon('r', 'max', F)).toBe(rectTenonFaultText('end'));
    // length: the other end's (kept, faulted) tenon reaches past the old end. The grow puts the new shoulder ON the old end,
    // so only a tenon already reaching there can meet it.
    setup(docOf(rail({ rectTenons: [T('min', { length: 20.5 })] })));
    expect(s().addRectTenon('r', 'max', F)).toBe(rectTenonFaultText('length'));
    // clear: a bore in the end grain.
    setup(docOf(rail({ holes: [endBore] })));
    expect(s().addRectTenon('r', 'max', F)).toBe(rectTenonFaultText('clear', 'hole'));
    expect(rectTenonFaultText('clear', 'hole')).toBe('The tenon would run into a hole — move or remove the hole first.');
    expect(s().past.length).toBe(0);
    expect(part().length).toBe(20);
  });

  it('a non-positive length refuses with the size words and grows nothing', () => {
    expect(s().addRectTenon('r', 'max', { ...F, length: 0 })).toBe(rectTenonFaultText('size'));
    expect(s().addRectTenon('r', 'max', { ...F, length: Number.NaN })).toBe(rectTenonFaultText('size'));
    expect(part().length).toBe(20);
    expect(s().past.length).toBe(0);
  });

  it('a leaning part refuses, before the end-taken check', () => {
    // The chosen end is already tenoned (a loaded state): without the lean gate this would say the end is taken.
    setup(docOf(rail({ posture: 'upright', lean: { x: 0.1, z: 0, face: 'width' }, rectTenons: [T('max')] })));
    expect(s().addRectTenon('r', 'max', F)).toBe(rectTenonLeaning('Rail'));
    expect(rectTenonLeaning('Rail')).toBe('Rail leans — a rectangular tenon needs square shoulders; clear the lean first.');
    expect(s().past.length).toBe(0);
  });

  it('an end that already has a tenon takes no second', () => {
    s().addRectTenon('r', 'max', F);
    expect(s().addRectTenon('r', 'max', F)).toBe(RECT_TENON_END_TAKEN);
    expect(s().past.length).toBe(1);
  });

  it('a stale id does nothing', () => {
    expect(s().addRectTenon('gone', 'max', F)).toBeNull();
    expect(s().past.length).toBe(0);
  });

  it('refused while exploded and while gesturing', () => {
    useStore.setState({ explode: 0.5 });
    expect(s().addRectTenon('r', 'max', F)).toBeNull();
    useStore.setState({ explode: 0, gesturing: true });
    expect(s().addRectTenon('r', 'max', F)).toBeNull();
    useStore.setState({ gesturing: false });
    expect(part().length).toBe(20);
    expect(s().past.length).toBe(0);
  });
});

describe('updateRectTenon (spec §3.2)', () => {
  beforeEach(() => setup(docOf(rail({ length: 21, rectTenons: [T('max')] }))));

  it('fix round 1: a Length edit keeps an Add-apron-style tenon\'s `max` flags and insets exactly (an unchanged dimension is never re-placed)', () => {
    // Centred, flagged `max` (as Add apron stores): `tenonPlace` would re-place both as `min`.
    const apron = T('max', { widthFrom: 'max', widthInset: 0.5, thicknessFrom: 'max', thicknessInset: 0.25 });
    setup(docOf(rail({ length: 21, rectTenons: [apron] })));
    const input = { length: 1.5, width: 2, thickness: 0.25, widthOffset: tenonOffset(2, 'max', 0.5, 3), thicknessOffset: tenonOffset(0.25, 'max', 0.25, 0.75) };
    expect(s().updateRectTenon('r', 't-max', input)).toBeNull();
    const t = rectTenonsOf(part())[0]!;
    expect(t.length).toBe(1.5);
    expect(t.widthFrom).toBe('max');
    expect(t.widthInset).toBe(0.5);
    expect(t.thicknessFrom).toBe('max');
    expect(t.thicknessInset).toBe(0.25);
    // A dimension the user DID change is re-placed (`tenonPlace`): a new width offset of -1/4.
    expect(s().updateRectTenon('r', 't-max', { ...input, widthOffset: -0.25 })).toBeNull();
    const u = rectTenonsOf(part())[0]!;
    expect([u.widthFrom, u.widthInset, u.thicknessFrom, u.thicknessInset]).toEqual(['min', 0.25, 'max', 0.25]);
  });

  it('Length 1 → 1.25 grows the part by exactly 0.25, the shoulder fixed; one undo entry', () => {
    expect(s().updateRectTenon('r', 't-max', { ...F, length: 1.25 })).toBeNull();
    expect(part().length).toBe(21.25);
    expect(part().position).toEqual([0, 0, 0]);
    expect(rectTenonsOf(part())[0]!.length).toBe(1.25);
    expect(s().past.length).toBe(1);
    // And down: the part shrinks by the change.
    expect(s().updateRectTenon('r', 't-max', { ...F, length: 0.75 })).toBeNull();
    expect(part().length).toBe(20.75);
  });

  it('on the min end the position moves back by the change', () => {
    setup(docOf(rail({ length: 21, position: [-1, 0, 0], rectTenons: [T('min')] })));
    expect(s().updateRectTenon('r', 't-min', { ...F, length: 1.5 })).toBeNull();
    expect(part().length).toBe(21.5);
    expect(part().position).toEqual([-1.5, 0, 0]);
  });

  it('an edit that ADDS a fault refuses; one keeping an existing kept fault goes through', () => {
    expect(s().updateRectTenon('r', 't-max', { ...F, width: 3.25 })).toBe(rectTenonFaultText('size'));
    expect(s().past.length).toBe(0);
    // A kept clear fault (an end-grain bore) does not block an edit that adds nothing.
    setup(docOf(rail({ length: 21, holes: [endBore], rectTenons: [T('max')] })));
    expect(rectTenonFaults(part(), T('max'))).toContain('clear');
    expect(s().updateRectTenon('r', 't-max', { ...F, width: 1.5 })).toBeNull();
    expect(rectTenonsOf(part())[0]!.width).toBe(1.5);
    expect(s().past.length).toBe(1);
  });

  it('a Length SHRINK refuses on a tenon with a KEPT clear fault, before any resize; the same edit UP goes through', () => {
    // A curve in the tenon's zone (the last 1" of the 21" rail): a kept `clear` fault.
    const curve = { id: 'c', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'max', start: 0.2, span: 0.6, rise: 0.2 }) };
    setup(docOf(rail({ length: 21, curves: [curve], rectTenons: [T('max')] })));
    expect(rectTenonFaults(part(), T('max'))).toContain('clear');
    const before = structuredClone(s().doc);
    expect(s().updateRectTenon('r', 't-max', { ...F, length: 0.75 })).toBe(rectTenonShrinkClear('Rail'));
    expect(s().past.length).toBe(0);
    expect(s().doc).toEqual(before);
    expect(s().updateRectTenon('r', 't-max', { ...F, length: 1.25 })).toBeNull();
    expect(part().length).toBe(21.25);
    expect(s().past.length).toBe(1);
  });

  it('a no-op returns null and pushes no entry', () => {
    expect(s().updateRectTenon('r', 't-max', F)).toBeNull();
    expect(s().past.length).toBe(0);
  });

  it('a stale part or tenon id does nothing', () => {
    expect(s().updateRectTenon('r', 'gone', F)).toBeNull();
    expect(s().updateRectTenon('gone', 't-max', F)).toBeNull();
    expect(s().past.length).toBe(0);
  });

  it('refused while exploded and while gesturing', () => {
    useStore.setState({ explode: 0.5 });
    expect(s().updateRectTenon('r', 't-max', { ...F, length: 2 })).toBeNull();
    useStore.setState({ explode: 0, gesturing: true });
    expect(s().updateRectTenon('r', 't-max', { ...F, length: 2 })).toBeNull();
    useStore.setState({ gesturing: false });
    expect(part().length).toBe(21);
    expect(s().past.length).toBe(0);
  });
});

describe('removeRectTenon (fu 728: untested at the store)', () => {
  beforeEach(() => setup(docOf(rail({ length: 21, rectTenons: [T('max'), T('min')] }))));

  it('fu 740: removes that tenon only and SHORTENS the part by it, the shoulder fixed; one undo entry, undo restores', () => {
    const before = structuredClone(s().doc);
    expect(s().removeRectTenon('r', 't-max')).toBeNull();
    expect(rectTenonsOf(part()).map((t) => t.id)).toEqual(['t-min']);
    expect(part().length).toBe(20);
    expect(part().position).toEqual([0, 0, 0]);
    expect(s().past.length).toBe(1);
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('fu 740: at the min end the min corner moves in by the tenon (the shoulder stays in the world)', () => {
    expect(s().removeRectTenon('r', 't-min')).toBeNull();
    expect(part().length).toBe(20);
    expect(part().position).toEqual([1, 0, 0]);
  });

  it('fu 740: Remove is Add tenon\'s inverse: add then remove gives back the document', () => {
    setup(docOf(rail()));
    const before = structuredClone(s().doc);
    expect(s().addRectTenon('r', 'min', F)).toBeNull();
    s().removeRectTenon('r', rectTenonsOf(part())[0]!.id);
    expect(s().doc).toEqual(before);
  });

  it('fu 740: a FAULTED tenon (it builds nothing, inv 67) comes off and the part keeps its length', () => {
    // A kept clear fault (a bore in the tenon's zone) and a kept length fault (past the other end): no shortening either way.
    setup(docOf(rail({ length: 21, holes: [{ ...endBore, station: 1.5 }], rectTenons: [T('max')] })));
    expect(rectTenonFaults(part(), rectTenonsOf(part())[0]!)).toContain('clear');
    expect(s().removeRectTenon('r', 't-max')).toBeNull();
    expect('rectTenons' in part()).toBe(false);
    expect(part().length).toBe(21);
    setup(docOf(rail({ rectTenons: [T('min', { length: 20.5 })] })));
    expect(rectTenonFaults(part(), rectTenonsOf(part())[0]!)).toContain('length');
    expect(s().removeRectTenon('r', 't-min')).toBeNull();
    expect(part().length).toBe(20);
    expect(part().position).toEqual([0, 0, 0]);
  });

  it('fu 740: every user of a Shape shortens with it (the tenon is SHARED, inv 45)', () => {
    const raw = migrateDocument(docOf(rail({ length: 21, rectTenons: [T('max')] }), rail({ id: 'q', name: 'Rail 2', length: 21, position: [0, 0, 10], rectTenons: [T('max')] })));
    const doc = linkByRole(raw, new Map([['r', 'rail'], ['q', 'rail']]));
    expect(doc.shapes).toHaveLength(1);
    setup(doc);
    expect(s().removeRectTenon('r', 't-max')).toBeNull();
    for (const id of ['r', 'q']) { expect(part(id).length).toBe(20); expect('rectTenons' in part(id)).toBe(false); }
    expect(s().past.length).toBe(1);
  });

  it('the last one removed leaves NO key (never `[]`, inv 67)', () => {
    s().removeRectTenon('r', 't-max');
    s().removeRectTenon('r', 't-min');
    expect('rectTenons' in part()).toBe(false);
  });

  it('a stale part or tenon id does nothing', () => {
    s().removeRectTenon('r', 'gone');
    s().removeRectTenon('gone', 't-max');
    expect(s().past.length).toBe(0);
  });

  it('refused while exploded and while gesturing', () => {
    useStore.setState({ explode: 0.5 });
    s().removeRectTenon('r', 't-max');
    useStore.setState({ explode: 0, gesturing: true });
    s().removeRectTenon('r', 't-max');
    useStore.setState({ gesturing: false });
    expect(rectTenonsOf(part())).toHaveLength(2);
    expect(s().past.length).toBe(0);
  });
});

describe('addRectTenonCheck (fu 749): the decision the click runs, for the readout', () => {
  const cases: [string, () => void, RectTenon['end'], typeof F][] = [
    ['fits', () => setup(docOf(rail())), 'max', F],
    ['leaning', () => setup(docOf(rail({ posture: 'upright', lean: { x: 0.1, z: 0, face: 'width' } }))), 'max', F],
    ['end taken', () => setup(docOf(rail({ rectTenons: [T('max')] }))), 'max', F],
    ['too wide', () => setup(docOf(rail())), 'max', { ...F, width: 3.5 }],
    ['zero length', () => setup(docOf(rail())), 'min', { ...F, length: 0 }],
    ['end bore', () => setup(docOf(rail({ holes: [endBore] }))), 'max', F],
  ];
  for (const [name, arrange, end, input] of cases) {
    it(`${name}: the check says what the click returns, and edits nothing`, () => {
      arrange();
      const before = structuredClone(s().doc);
      const said = s().addRectTenonCheck('r', end, input);
      expect(s().doc).toEqual(before);
      expect(s().past.length).toBe(0);
      expect(s().addRectTenon('r', end, input)).toBe(said);
      expect(s().past.length).toBe(said === null ? 1 : 0);
    });
  }
  it('a stale part id is null', () => {
    expect(s().addRectTenonCheck('gone', 'max', F)).toBeNull();
  });
});


describe('wedge kerfs (through-tenons spec §6.1)', () => {
  const W = { wedges: 2 as const, wedgeDepth: 0.75, wedgeKerf: 0.0625 };

  it('addRectTenon with wedges stores the three fields; with none stores no wedge key at all (the old stored tenon, byte for byte)', () => {
    expect(s().addRectTenon('r', 'max', { ...F, ...W })).toBeNull();
    const t = rectTenonsOf(part())[0]!;
    expect([t.wedges, t.wedgeDepth, t.wedgeKerf]).toEqual([2, 0.75, 0.0625]);
    setup(docOf(rail()));
    expect(s().addRectTenon('r', 'max', F)).toBeNull();
    expect(Object.keys(rectTenonsOf(part())[0]!).sort()).toEqual(['end', 'id', 'length', 'thickness', 'thicknessFrom', 'thicknessInset', 'width', 'widthFrom', 'widthInset'].sort());
    // `undefined` inputs are none, never a stored `undefined`.
    setup(docOf(rail()));
    expect(s().addRectTenon('r', 'max', { ...F, wedges: undefined, wedgeDepth: undefined, wedgeKerf: undefined })).toBeNull();
    expect('wedges' in rectTenonsOf(part())[0]!).toBe(false);
  });

  it('a partial or faulted wedge input refuses with the wedges words, before edit()', () => {
    expect(s().addRectTenon('r', 'max', { ...F, wedges: 2 })).toBe(rectTenonFaultText('wedges'));
    expect(s().addRectTenon('r', 'max', { ...F, ...W, wedgeDepth: 1 })).toBe(rectTenonFaultText('wedges'));
    expect(s().addRectTenonCheck('r', 'max', { ...F, ...W, wedgeKerf: 1 })).toBe(rectTenonFaultText('wedges'));
    expect(part().length).toBe(20);
    expect(s().past.length).toBe(0);
  });

  describe('updateRectTenon on a wedged tenon', () => {
    beforeEach(() => setup(docOf(rail({ length: 21, rectTenons: [T('max', W)] }))));

    it('a Length SHRINK to at or under the kerf depth refuses with the wedges words and changes nothing', () => {
      const before = structuredClone(s().doc);
      expect(s().updateRectTenon('r', 't-max', { ...F, ...W, length: 0.75 })).toBe(rectTenonFaultText('wedges'));
      expect(s().updateRectTenon('r', 't-max', { ...F, ...W, length: 0.5 })).toBe(rectTenonFaultText('wedges'));
      expect(s().past.length).toBe(0);
      expect(s().doc).toEqual(before);
      // Just above the depth is fine.
      expect(s().updateRectTenon('r', 't-max', { ...F, ...W, length: 0.875 })).toBeNull();
      expect(rectTenonsOf(part())[0]!.length).toBe(0.875);
    });

    it('a GROW keeps wedgeDepth (measured from the new tip)', () => {
      expect(s().updateRectTenon('r', 't-max', { ...F, ...W, length: 1.5 })).toBeNull();
      const t = rectTenonsOf(part())[0]!;
      expect([t.length, t.wedges, t.wedgeDepth, t.wedgeKerf]).toEqual([1.5, 2, 0.75, 0.0625]);
      expect(s().past.length).toBe(1);
    });

    it('setting Wedges to None removes all three keys, one undo entry', () => {
      expect(s().updateRectTenon('r', 't-max', F)).toBeNull();
      const t = rectTenonsOf(part())[0]!;
      expect(['wedges', 'wedgeDepth', 'wedgeKerf'].filter((k) => k in t)).toEqual([]);
      expect(s().past.length).toBe(1);
      s().undo();
      expect(rectTenonsOf(part())[0]!.wedges).toBe(2);
    });

    it('changing the count or the kerf width is an edit; the same values are a no-op', () => {
      expect(s().updateRectTenon('r', 't-max', { ...F, ...W })).toBeNull();
      expect(s().past.length).toBe(0);
      expect(s().updateRectTenon('r', 't-max', { ...F, ...W, wedges: 3, wedgeKerf: 0.125 })).toBeNull();
      const t = rectTenonsOf(part())[0]!;
      expect([t.wedges, t.wedgeKerf]).toEqual([3, 0.125]);
    });
  });
});

describe('haunched tenons (haunched tenons spec §4.3, §6.1, §8)', () => {
  const H = { haunchFrom: 'max' as const, haunchInset: 0, haunchLength: 0.5 };

  it('addRectTenon stores the group in field order, `haunchInset: 0` (to the edge) included; none stores no haunch key', () => {
    expect(s().addRectTenon('r', 'max', { ...F, ...H })).toBeNull();
    const t = rectTenonsOf(part())[0]!;
    expect([t.haunchFrom, t.haunchInset, t.haunchLength]).toEqual(['max', 0, 0.5]);
    expect(Object.keys(t).slice(-3)).toEqual(['haunchFrom', 'haunchInset', 'haunchLength']);
    expect(rectTenonFaults(part(), t)).toEqual([]);
    setup(docOf(rail()));
    expect(s().addRectTenon('r', 'max', { ...F, haunchFrom: undefined, haunchInset: undefined, haunchLength: undefined })).toBeNull();
    expect(Object.keys(rectTenonsOf(part())[0]!).some((k) => k.startsWith('haunch'))).toBe(false);
  });

  it('a faulted haunch refuses with the haunch words, before edit() (add and check alike)', () => {
    // Longer than the tenon, partial group.
    expect(s().addRectTenon('r', 'max', { ...F, ...H, haunchLength: 1 })).toBe(rectTenonFaultText('haunch'));
    expect(s().addRectTenonCheck('r', 'max', { ...F, haunchFrom: 'max' })).toBe(rectTenonFaultText('haunch'));
    expect(s().past.length).toBe(0);
  });

  describe('updateRectTenon on a haunched tenon', () => {
    beforeEach(() => setup(docOf(rail({ length: 21, rectTenons: [T('max', H)] }))));

    it('a Length SHRINK to at or under the haunch length refuses with the haunch words and changes nothing', () => {
      const before = structuredClone(s().doc);
      expect(s().updateRectTenon('r', 't-max', { ...F, ...H, length: 0.5 })).toBe(rectTenonFaultText('haunch'));
      expect(s().updateRectTenon('r', 't-max', { ...F, ...H, length: 0.25 })).toBe(rectTenonFaultText('haunch'));
      expect(s().past.length).toBe(0);
      expect(s().doc).toEqual(before);
      expect(s().updateRectTenon('r', 't-max', { ...F, ...H, length: 0.75 })).toBeNull();
      expect(rectTenonsOf(part())[0]!.length).toBe(0.75);
    });

    it('a GROW keeps haunchLength, measured from the fixed shoulder', () => {
      const shoulder = part().length - 1;
      expect(s().updateRectTenon('r', 't-max', { ...F, ...H, length: 1.5 })).toBeNull();
      const t = rectTenonsOf(part())[0]!;
      expect([t.length, t.haunchFrom, t.haunchInset, t.haunchLength]).toEqual([1.5, 'max', 0, 0.5]);
      expect(part().length - t.length).toBe(shoulder);
      expect(s().past.length).toBe(1);
    });

    it('setting Haunch to None removes all three keys, one undo entry; an edit that keeps the group keeps it exactly', () => {
      expect(s().updateRectTenon('r', 't-max', F)).toBeNull();
      expect(Object.keys(rectTenonsOf(part())[0]!).some((k) => k.startsWith('haunch'))).toBe(false);
      expect(s().past.length).toBe(1);
      s().undo();
      expect(rectTenonsOf(part())[0]!.haunchLength).toBe(0.5);
      expect(s().updateRectTenon('r', 't-max', { ...F, ...H, haunchInset: 0.25 })).toBeNull();
      expect(rectTenonsOf(part())[0]!.haunchInset).toBe(0.25);
      expect(s().updateRectTenon('r', 't-max', { ...F, ...H })).toBeNull();
      expect(rectTenonsOf(part())[0]!.haunchInset).toBe(0);
    });
  });
});
