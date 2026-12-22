import { useStore, shownTapeNotice, keepTapeDimension, TAPE_TYPED_PENDING } from './store';
import { createBoard, createDocument, snapPointsFor } from '../document/document';
import { worldParts } from '../document/tree';
import { dimensionValue as lengthOf } from '../document/placedDims';
import type { Board, LengthDimension, PlacedDimension } from '../document/types';
import type { SnapPoint } from '../document/document';

const st = () => useStore.getState();
const dimensionValue = (ps: readonly Board[], d: PlacedDimension) => lengthOf(ps, d as LengthDimension);
const parts = () => worldParts(st().doc);

/** Two corner points of the first part that differ along X only. */
function pair(): [SnapPoint, SnapPoint] {
  const b = parts()[0]!;
  const pts = snapPointsFor(b);
  const a = pts[0]!;
  const c = pts.find((p) => Math.abs(p.at[0] - a.at[0]) > 1e-6 && Math.abs(p.at[1] - a.at[1]) < 1e-9 && Math.abs(p.at[2] - a.at[2]) < 1e-9)!;
  return [a, c];
}

beforeEach(() => {
  st().replaceDocument(createDocument('Test'));
  st().addBoard();
});

describe('addDimension', () => {
  it('pushes one entry and appends one dimension with box-lattice anchors', () => {
    const [a, b] = pair();
    const past = st().past.length;
    expect(st().addDimension(a, b, 'x')).toBe(true);
    expect(st().past.length).toBe(past + 1);
    expect(st().doc.dimensions).toHaveLength(1);
    const d = st().doc.dimensions[0]!;
    expect('frac' in d.a && 'frac' in d.b).toBe(true);
    expect(dimensionValue(parts(), d)).toBeCloseTo(Math.abs(b.at[0] - a.at[0]));
  });

  it('never touches the held points, the axis or the selection', () => {
    const [a, b] = pair();
    st().setTapeAnchor(a);
    st().setTapeHover(b);
    st().setTapeAxis('x');
    const sel = st().selectedIds;
    const anchor = st().tapeAnchor, hover = st().tapeHover;
    st().addDimension(a, b, 'x');
    expect(st().tapeAnchor).toBe(anchor);
    expect(st().tapeHover).toBe(hover);
    expect(st().tapeAxis).toBe('x');
    expect(st().selectedIds).toBe(sel);
  });

  it('refuses a level pair with no undo entry', () => {
    const [a] = pair();
    const past = st().past.length;
    expect(st().addDimension(a, a, 'x')).toBe(false);
    expect(st().past.length).toBe(past);
    expect(st().doc.dimensions).toHaveLength(0);
  });

  it('refuses mid-gesture', () => {
    const [a, b] = pair();
    st().beginGesture();
    const past = st().past.length;
    expect(st().addDimension(a, b, 'x')).toBe(false);
    expect(st().past.length).toBe(past);
    expect(st().doc.dimensions).toHaveLength(0);
  });

  it('refuses while exploded', () => {
    const [a, b] = pair();
    st().setExplode(0.5);
    const past = st().past.length;
    expect(st().addDimension(a, b, 'x')).toBe(false);
    expect(st().past.length).toBe(past);
  });

  it('refuses a board-owned end whose part is not in the tree', () => {
    const [a, b] = pair();
    const ghost = { ...b, owner: { type: 'board' as const, id: 'no-such-part' } } as SnapPoint;
    const past = st().past.length;
    expect(st().addDimension(a, ghost, 'x')).toBe(false);
    expect(st().past.length).toBe(past);
    expect(st().doc.dimensions).toHaveLength(0);
  });
});

describe('a dimension and its part', () => {
  it('survives deleting the part (value null) and undo brings the value back', () => {
    const [a, b] = pair();
    st().addDimension(a, b, 'x');
    const before = dimensionValue(parts(), st().doc.dimensions[0]!);
    st().deleteBoard(parts()[0]!.id);
    expect(st().doc.dimensions).toHaveLength(1);
    expect(dimensionValue(parts(), st().doc.dimensions[0]!)).toBeNull();
    st().undo();
    expect(dimensionValue(parts(), st().doc.dimensions[0]!)).toBe(before);
  });

  it('Group re-keys the anchor part, keeps the value; undo restores part and tree; Ungroup keeps the value', () => {
    st().addBoard();
    const [a, b] = pair();
    st().addDimension(a, b, 'x');
    const d0 = st().doc.dimensions[0]!;
    const before = dimensionValue(parts(), d0)!;
    const docBefore = st().doc;
    st().selectBoard(parts()[0]!.id);
    st().groupSelected();
    const d1 = st().doc.dimensions[0]!;
    expect((d1.a as { part: string }).part).not.toBe((d0.a as { part: string }).part);
    expect(dimensionValue(parts(), d1)).toBeCloseTo(before, 9);
    st().undo();
    expect(st().doc).toBe(docBefore);
    expect((st().doc.dimensions[0]!.a as { part: string }).part).toBe((d0.a as { part: string }).part);
    st().redo();
    const groupId = st().doc.instances?.[0]?.id ?? st().selectedIds[0]!;
    st().selectBoard(groupId);
    st().ungroupSelected();
    expect(dimensionValue(parts(), st().doc.dimensions[0]!)).toBeCloseTo(before, 9);
  });
});

describe('removeDimension', () => {
  it('is a no-op for an unknown id and one entry for a known one', () => {
    const [a, b] = pair();
    st().addDimension(a, b, 'x');
    const past = st().past.length;
    st().removeDimension('nope');
    expect(st().past.length).toBe(past);
    st().removeDimension(st().doc.dimensions[0]!.id);
    expect(st().past.length).toBe(past + 1);
    expect(st().doc.dimensions).toHaveLength(0);
  });

  it('is refused while exploded', () => {
    const [a, b] = pair();
    st().addDimension(a, b, 'x');
    st().setExplode(0.5);
    const past = st().past.length;
    st().removeDimension(st().doc.dimensions[0]!.id);
    expect(st().past.length).toBe(past);
    expect(st().doc.dimensions).toHaveLength(1);
  });
});

describe('tapeNotice (self-invalidating)', () => {
  const shown = () => shownTapeNotice(st());

  it('shows after setTapeNotice, hides when the axis changes', () => {
    const [a] = pair();
    st().setTapeAnchor(a);
    st().setTapeNotice('x');
    expect(shown()).toBe('x');
    st().setTapeAxis('y');
    expect(shown()).toBeNull();
  });

  it('hides when the hovered part is deleted with the anchor held', () => {
    st().addBoard();
    const [first, second] = parts();
    const a = snapPointsFor(first!)[0]!;
    const h = snapPointsFor(second!)[0]!;
    st().setTapeAnchor(a);
    st().setTapeHover(h);
    st().setTapeNotice('x');
    expect(shown()).toBe('x');
    st().deleteBoard(second!.id);
    expect(shown()).toBeNull();
  });

  it('hides when the hover moves', () => {
    const [a, b] = pair();
    st().setTapeAnchor(a);
    st().setTapeHover(a);
    st().setTapeNotice('x');
    st().setTapeHover(b);
    expect(shown()).toBeNull();
  });

  it('setTapeNotice(null) clears it', () => {
    st().setTapeNotice('x');
    st().setTapeNotice(null);
    expect(st().tapeNotice).toBeNull();
  });
});

describe('hoveredDimension', () => {
  it('is view state, cleared when its dimension is removed', () => {
    const [a, b] = pair();
    st().addDimension(a, b, 'x');
    const id = st().doc.dimensions[0]!.id;
    const past = st().past.length;
    st().setHoveredDimension(id);
    expect(st().past.length).toBe(past);
    st().removeDimension(id);
    expect(st().hoveredDimension).toBeNull();
  });

  it('replaceDocument resets it', () => {
    st().setHoveredDimension('d');
    st().replaceDocument(createDocument('B'));
    expect(st().hoveredDimension).toBeNull();
  });
});

/**
 * Ungroup never lands a path a dimension anchor names (final review, Critical; spec Amended (build) ruling 13). A
 * shared definition's part ids are the same in every copy, so without the rule a detached anchor re-attaches,
 * silently, to a DIFFERENT part that lands at its old path.
 */
describe('a detached dimension stays detached through Ungroup', () => {
  const corner = { length: 0, width: 0, thickness: 0 } as const;
  const guideAt = (x: number): SnapPoint => ({ kind: 'corner', at: [x, 0, 0], owner: { type: 'guide', id: 'g' } } as SnapPoint);
  const cornerOf = (path: string): SnapPoint => {
    const b = parts().find((p) => p.id === path)!;
    return snapPointsFor(b).find((p) => p.at.every((v, i) => Math.abs(v - b.position[i]!) < 1e-9))!;
  };
  const drawerDoc = (rootPart: boolean) => {
    const doc = createDocument('Drawers');
    const part = createBoard({ id: 'b1', name: 'Side', position: [20, 0, 0] });
    return {
      ...doc,
      boards: rootPart ? [createBoard({ id: 'b1', name: 'Loose', position: [20, 0, 0] })] : [],
      definitions: [{ id: 'def', boards: [part], instances: [], hardware: [] }],
      instances: [
        ...(rootPart ? [] : [{ id: 'd1', name: 'Drawer 1', definition: 'def', position: [0, 0, 0] as [number, number, number], rotation: 0 as const }]),
        { id: 'd2', name: 'Drawer 2', definition: 'def', position: [50, 0, 0] as [number, number, number], rotation: 0 as const },
      ],
    };
  };
  const value = () => dimensionValue(parts(), st().doc.dimensions[0]!);
  const ungroup = (id: string) => { st().selectBoard(id); st().ungroupSelected(); };

  it('two copies of one definition: delete the first ungrouped part, ungroup the second — still detached', () => {
    st().replaceDocument(drawerDoc(false));
    ungroup('d1');
    expect(parts().map((p) => p.id)).toContain('b1');
    expect(st().addDimension(guideAt(-10), cornerOf('b1'), 'x')).toBe(true);
    expect(value()).toBeCloseTo(30, 9);
    st().deleteBoard('b1');
    expect(value()).toBeNull();
    ungroup('d2');
    expect(value()).toBeNull(); // the list says `(part deleted)`, never 80
    const landed = parts().filter((p) => p.name === 'Side');
    expect(landed).toHaveLength(1);
    expect(landed[0]!.id).not.toBe('b1'); // re-minted
    expect(st().doc.dimensions[0]!.b).toEqual({ part: 'b1', frac: corner });
  });

  it('a deleted root part, then Ungroup of a copy holding the same id — still detached', () => {
    st().replaceDocument(drawerDoc(true));
    expect(st().addDimension(guideAt(-10), cornerOf('b1'), 'x')).toBe(true);
    expect(value()).toBeCloseTo(30, 9);
    st().deleteBoard('b1');
    expect(value()).toBeNull();
    ungroup('d2');
    expect(value()).toBeNull();
    const landed = parts().filter((p) => p.name === 'Side');
    expect(landed).toHaveLength(1);
    expect(landed[0]!.id).not.toBe('b1');
  });

  it('positive control: an anchor on the part being ungrouped follows it, same value', () => {
    st().replaceDocument(drawerDoc(false));
    expect(st().addDimension(guideAt(-10), cornerOf('d1/b1'), 'x')).toBe(true);
    expect(value()).toBeCloseTo(30, 9);
    ungroup('d1');
    expect(st().doc.dimensions[0]!.b).toEqual({ part: 'b1', frac: corner }); // re-keyed onto the child, which kept its id
    expect(value()).toBeCloseTo(30, 9);
  });
});

describe('keepTapeDimension (the ONE D action, spec §3)', () => {
  const arm = () => {
    const [a, b] = pair();
    st().setTool('tape');
    st().setTapeAnchor(a);
    st().setTapeHover(b);
  };

  it('keeps one dimension for an aligned pair', () => {
    arm();
    expect(keepTapeDimension()).toBe(true);
    expect(st().doc.dimensions).toHaveLength(1);
  });

  it('straight (Shift+D, fu 617): one aligned dimension for an oblique pair, which D alone refuses; refused under a lock', () => {
    const b = parts()[0]!;
    const pts = snapPointsFor(b);
    const a = pts[0]!;
    const far = pts.reduce((p, q) => (Math.hypot(...q.at.map((v, i) => v - a.at[i]!)) > Math.hypot(...p.at.map((v, i) => v - a.at[i]!)) ? q : p));
    st().setTool('tape');
    st().setTapeAnchor(a);
    st().setTapeHover(far);
    expect(keepTapeDimension()).toBe(true);
    expect(st().doc.dimensions).toHaveLength(0);
    expect(shownTapeNotice(st())).toMatch(/Shift\+D/);
    expect(keepTapeDimension(true)).toBe(true);
    expect(st().doc.dimensions.map((d) => d.axis)).toEqual(['aligned']);
    expect(dimensionValue(parts(), st().doc.dimensions[0]!)).toBeCloseTo(Math.hypot(b.length, b.width, b.thickness), 9);
    st().setTapeAxis('x');
    expect(keepTapeDimension(true)).toBe(true);
    expect(st().doc.dimensions).toHaveLength(1);
    expect(shownTapeNotice(st())).toBe('Unlock the axis to keep the straight distance.');
  });

  it('refuses while a typed distance is pending: the notice, no dimension, no undo entry', () => {
    arm();
    st().setTapeTyped('3');
    const past = st().past.length;
    expect(keepTapeDimension()).toBe(true);
    expect(st().doc.dimensions).toHaveLength(0);
    expect(st().past.length).toBe(past);
    expect(shownTapeNotice(st())).toBe(TAPE_TYPED_PENDING);
    expect(TAPE_TYPED_PENDING).toBe('Clear the typed distance to keep a dimension.');
  });

  it('does not apply (false, so the key falls through) with no hover or another tool', () => {
    arm();
    st().setTapeHover(null);
    expect(keepTapeDimension()).toBe(false);
    st().setTool('select');
    expect(keepTapeDimension()).toBe(false);
    expect(st().doc.dimensions).toHaveLength(0);
  });

  // Spec Amended (build) ruling 16 (inv 28): the notice is raised against the typed text too, so it never outlives it.
  it('the typed-pending notice goes when the box is cleared', () => {
    arm();
    st().setTapeTyped('3');
    keepTapeDimension();
    expect(shownTapeNotice(st())).toBe(TAPE_TYPED_PENDING);
    st().setTapeTyped('');
    expect(shownTapeNotice(st())).toBeNull();
  });

  it('a lock notice raised with nothing typed goes once a distance is typed', () => {
    const [a] = pair();
    st().setTool('tape');
    st().setTapeAnchor(a);
    st().setTapeHover(a);
    st().setTapeNotice('Lock an axis (X, Y or Z) to keep a dimension.');
    expect(shownTapeNotice(st())).not.toBeNull();
    st().setTapeTyped('3');
    expect(shownTapeNotice(st())).toBeNull();
  });
});

describe('a same-part dimension turns with its part (ruling 17)', () => {
  /** An X dimension along the first part's length (a default board lies flat, length along X at turn 0). */
  function alongLength() {
    const [a, b] = pair();
    st().addDimension(a, b, 'x');
    return st().doc.dimensions[0]!;
  }

  it('a Turn of 90° moves the axis X → Z and keeps the value; undo restores X', () => {
    const d = alongLength();
    const id = parts()[0]!.id;
    const len = dimensionValue(parts(), d)!;
    expect(len).toBeGreaterThan(1);
    st().updateBoard(id, { rotation: 90 });
    const t = st().doc.dimensions[0]!;
    expect(t.axis).toBe('z');
    expect(dimensionValue(parts(), t)).toBeCloseTo(len, 9);
    st().undo();
    expect(st().doc.dimensions[0]!.axis).toBe('x');
  });

  it('a posture change carries the axis with the dimension it measured (thickness: Y flat → Z on-edge)', () => {
    const b = parts()[0]!;
    const pts = snapPointsFor(b);
    const lo = pts.find((p) => p.at[1] === b.position[1])!;
    const hi = pts.find((p) => p.at[0] === lo.at[0] && p.at[2] === lo.at[2] && p.at[1] > lo.at[1] + 1e-9)!;
    st().addDimension(lo, hi, 'y');
    const v = dimensionValue(parts(), st().doc.dimensions[0]!)!;
    expect(v).toBeGreaterThan(0);
    st().updateBoard(b.id, { posture: 'on-edge' });
    const t = st().doc.dimensions[0]!;
    expect(t.axis).toBe('z');
    expect(dimensionValue(parts(), t)).toBeCloseTo(v, 9);
  });

  it('turning the assembly a part sits in turns its dimension too', () => {
    alongLength();
    st().selectBoard(parts()[0]!.id);
    st().groupSelected();
    const path = st().doc.instances[0]!.id;
    st().turnAssembly(path, 90);
    expect(st().doc.dimensions[0]!.axis).toBe('z');
  });

  it('a dimension between two parts keeps its world axis', () => {
    st().addBoard();
    const [p0, p1] = parts();
    const a = snapPointsFor(p0!)[0]!;
    const b = snapPointsFor(p1!).find((q) => q.at[1] === a.at[1] && q.at[2] === a.at[2] && q.at[0] !== a.at[0]);
    if (!b) return expect.fail('fixture: no X-aligned corner on the second part');
    st().addDimension(a, b, 'x');
    st().updateBoard(p0!.id, { rotation: 90 });
    expect(st().doc.dimensions[0]!.axis).toBe('x');
  });

  /** fu 629: an X dimension from the first part's corner to the second's, the two parts then grouped (path) or not. */
  function across(): { p0: string; p1: string; v: number } {
    st().addBoard();
    const [p0, p1] = parts();
    const a = snapPointsFor(p0!)[0]!;
    const b = snapPointsFor(p1!).find((q) => q.at[1] === a.at[1] && q.at[2] === a.at[2] && Math.abs(q.at[0] - a.at[0]) > 1)!;
    st().addDimension(a, b, 'x');
    return { p0: p0!.id, p1: p1!.id, v: dimensionValue(parts(), st().doc.dimensions[0]!)! };
  }

  it('fu 629: a dimension between two parts turned TOGETHER (their assembly) turns, and keeps its value', () => {
    const { p0, p1, v } = across();
    expect(v).toBeGreaterThan(1);
    st().selectBoard(p0);
    st().toggleSelected(p1);
    st().groupSelected();
    st().turnAssembly(st().doc.instances[0]!.id, 90);
    const t = st().doc.dimensions[0]!;
    expect(t.axis).toBe('z');
    expect(dimensionValue(parts(), t)).toBeCloseTo(v, 9);   // kept on X it read 0
  });

  it('fu 629: only the SECOND end\'s part turned keeps the world axis too (the ends disagree)', () => {
    const { p1 } = across();
    st().updateBoard(p1, { rotation: 90 });
    expect(st().doc.dimensions[0]!.axis).toBe('x');
  });

  it('fu 629: a dimension with a world end keeps its axis when its part turns', () => {
    const p = parts()[0]!;
    const a = snapPointsFor(p)[0]!;
    const off: SnapPoint = { kind: 'offset', at: [a.at[0] + 30, a.at[1], a.at[2]] } as SnapPoint;
    st().addDimension(a, off, 'x');
    expect('at' in st().doc.dimensions[0]!.b).toBe(true);
    st().updateBoard(p.id, { rotation: 90 });
    expect(st().doc.dimensions[0]!.axis).toBe('x');
  });

  it('an edit that turns nothing keeps the same dimensions array (no rewrite)', () => {
    alongLength();
    const dims = st().doc.dimensions;
    st().updateBoard(parts()[0]!.id, { position: [3, 0, 0] });
    expect(st().doc.dimensions).toBe(dims);
  });
});
