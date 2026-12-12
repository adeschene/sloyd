import { useStore } from './store';
import { createBoard, createDocument, sectionSnapPointsFor, snapPointsFor, worldParts } from '../document/document';
import type { BoardSnapPoint, Mortise, SavedViewCamera, Section, SloydDocument } from '../document/document';

// Cap snaps spec §7 (fu 349; invs 24, 43, 51): a held cap point survives an edit that keeps it and goes with one that moves it;
// a section change drops a held point that is a cap point ONLY, never a lattice or feature point (goToView: inv 43).

const s = () => useStore.getState();

// On the width face: length 16 … 18, thickness 0.375 … 0.625, 1 deep (station and inset to the centre).
const m1: Mortise = { id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 3, acrossFrom: 'min', inset: 0.5, long: 2, short: 0.25, depth: 1 };
const fixture = (): SloydDocument => ({
  ...createDocument('Test'),
  boards: [{ ...createBoard({ id: 'p', name: 'P', length: 20, width: 6, thickness: 1.5, position: [0, 0, 0] }), mortises: [m1] }],
});
const cam: SavedViewCamera = { ortho: false, position: [10, 8, 12], target: [0, 1, 0] };

/** Flat, turn 0: length runs along world x from 0 (asserted through the cap points below). */
const across = (at: number, flip = false): Section => ({ axis: 'side', at, flip });

const part = () => worldParts(s().doc).find((b) => b.id === 'p')!;
const capOnly = (sec: Section): BoardSnapPoint[] => sectionSnapPointsFor(part(), sec).slice(snapPointsFor(part()).length);
/** The cap corner at the notch's floor, thickness 0.375 (world y), width 1 (world z). */
const floorCorner = (sec: Section) => capOnly(sec).find((p) => Math.abs(p.at[1] - 0.375) < 1e-9 && Math.abs(p.at[2] - 1) < 1e-9)!;
/** The top corner of the cut at width 6, thickness 1.5. */
const topCorner = (sec: Section) => capOnly(sec).find((p) => Math.abs(p.at[1] - 1.5) < 1e-9 && Math.abs(p.at[2] - 6) < 1e-9)!;
const lattice = () => snapPointsFor(part()).find((p) => p.kind === 'corner')!;

beforeEach(() => {
  s().replaceDocument(fixture());
  s().setSection(across(17));
});

describe('a held cap point and edits (inv 24)', () => {
  it('the fixture: a floor corner and a top corner on the cut, cap points only', () => {
    expect(floorCorner(across(17)).at).toEqual([17, 0.375, 1]);
    expect(topCorner(across(17)).at).toEqual([17, 1.5, 6]);
  });

  it('an edit that keeps a held cap corner keeps it', () => {
    const p = floorCorner(across(17));
    s().setTapeAnchor(p);
    s().setTapeHover(p);
    s().updateBoard('p', { name: 'Q' });
    expect(s().doc.boards[0]!.name).toBe('Q');
    expect(s().tapeAnchor).toBe(p);
    expect(s().tapeHover).toBe(p);
  });

  it('an edit that moves it drops it', () => {
    s().setTapeAnchor(topCorner(across(17)));
    s().updateBoard('p', { thickness: 2 });
    expect(s().tapeAnchor).toBeNull();
  });
});

describe('a section change (cap snaps spec §7)', () => {
  it('drops a cap-only anchor and its axis lock when the plane moves', () => {
    s().setTapeAnchor(floorCorner(across(17)));
    s().setTapeAxis('x');
    expect(s().tapeAxis).toBe('x');
    s().setSection(across(17.5));
    expect(s().tapeAnchor).toBeNull();
    expect(s().tapeAxis).toBeNull();
  });

  it('keeps a cap anchor the new section still offers (the same plane, flipped)', () => {
    const p = floorCorner(across(17));
    s().setTapeAnchor(p);
    s().setSection(across(17, true));
    expect(s().tapeAnchor).toBe(p);
  });

  it('drops a cap-only grab and hover when the section is turned off', () => {
    const p = floorCorner(across(17));
    s().selectBoard('p');
    s().grabSnapPoint(p);
    s().setTapeHover(p);
    expect(s().grabbed).toBe(p);
    s().setSection(null);
    expect(s().grabbed).toBeNull();
    expect(s().tapeHover).toBeNull();
  });

  it('never judges a lattice anchor: it stays through a section change and through goToView', () => {
    const id = s().saveView(cam)!;
    const p = lattice();
    s().setTapeAnchor(p);
    s().setSection(across(3));
    expect(s().tapeAnchor).toBe(p);
    s().setSection(null);
    expect(s().tapeAnchor).toBe(p);
    s().goToView(id);
    expect(s().section).toEqual(across(17));
    expect(s().tapeAnchor).toBe(p);
  });

  it('goToView drops a cap-only anchor of the section it leaves', () => {
    const id = s().saveView(cam)!;
    s().setSection(across(12));
    s().setTapeAnchor(topCorner(across(12)));
    s().goToView(id);
    expect(s().tapeAnchor).toBeNull();
  });
});
