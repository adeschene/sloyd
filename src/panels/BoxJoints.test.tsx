import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument, worldParts } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { boxJointMisfits, fingerLayout, fingerSetAt } from '../document/boxJoints';
import { boxJointedDrawer } from '../document/jointCalloutFixtures';
import { endFacing } from '../document/geometry';
import { BOX_NO_CORNER } from '../document/boxJointText';
import { Properties } from './Properties';
import { featuredCases } from '../document/featuredJointFixtures';

/** Box joints Task 4 (spec §4): the Box joints section in the multi-selection panel. */
const s = () => useStore.getState();
const id = (name: string) => worldParts(s().doc).find((b) => b.name === name)!.id;

function drawerParts(h = 4): Board[] {
  const t = 0.5, iw = 12, d = 16;
  const fb = (i: string, name: string, z: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: t, position: [t, 0, z] });
  const side = (i: string, name: string, x: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 90, length: d + 2 * t, width: h, thickness: t, position: [x, 0, 0] });
  return [fb('f', 'Front', 0), fb('b', 'Back', d + t), side('l', 'Side left', 0), side('r', 'Side right', iw + t)];
}
const open = (doc: SloydDocument, ...names: string[]) => {
  s().replaceDocument(doc);
  s().selectBoard(id(names[0]!));
  for (const n of names.slice(1)) s().toggleSelected(id(n));
  render(<Properties />);
};
const drawer = (h = 4): SloydDocument => ({ ...createDocument('Drawer'), boards: drawerParts(h) });
const ALL = ['Front', 'Back', 'Side left', 'Side right'];
const button = () => screen.getByRole('button', { name: 'Box joint the corners' });
afterEach(() => { act(() => s().setExplode(0)); });

describe('the Box joints section (box joints spec §4)', () => {
  it('the layout the sentence names is the layout of a 4" part at 1/2"', () => {
    expect(fingerLayout(4, 0.5)).toEqual({ count: 8, width: 0.5, odd: 0.5, length: 4 });
    expect(fingerLayout(4.25, 0.5)).toEqual({ count: 9, width: 0.5, odd: 0.25, length: 4.25 });
  });

  it('shows for two or more parts, with the default width of the thinnest part', () => {
    open(drawer(), ...ALL);
    expect(screen.getByRole('heading', { name: 'Box joints' })).toBeTruthy();
    expect((screen.getByLabelText('Finger width') as HTMLInputElement).value).toBe('1/2"');
    expect(screen.getByRole('checkbox', { name: 'Swap fingers' })).toBeTruthy();
  });

  it('is not shown for a single part', () => {
    s().replaceDocument(drawer());
    s().selectBoard(id('Front'));
    render(<Properties />);
    expect(screen.queryByRole('heading', { name: 'Box joints' })).toBeNull();
  });

  it('the drawer: the success note, one <p>; a field change clears it', async () => {
    open(drawer(), ...ALL);
    await userEvent.click(button());
    expect(screen.getByText('Jointed 4 corners: 8 fingers, 1/2" wide.').tagName).toBe('P');
    expect(s().past.length).toBe(1);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Swap fingers' }));
    expect(screen.queryByText(/Jointed 4 corners/)).toBeNull();
  });

  it('a 4-1/4" drawer: the odd finger named in the success note', async () => {
    open(drawer(4.25), ...ALL);
    await userEvent.click(button());
    expect(screen.getByText('Jointed 4 corners: 9 fingers, 1/2" wide (one odd finger 1/4").').tagName).toBe('P');
  });

  it('committing a new width clears the notes', async () => {
    open(drawer(), ...ALL);
    await userEvent.click(button());
    expect(screen.queryByText(/Jointed 4 corners/)).not.toBeNull();
    const field = screen.getByLabelText('Finger width') as HTMLInputElement;
    await userEvent.clear(field);
    await userEvent.type(field, '3/8{Enter}');
    expect(screen.queryByText(/Jointed 4 corners/)).toBeNull();
  });

  it('two parts that make no corner: the planner refusal as an alert, nothing done', async () => {
    open(drawer(), 'Front', 'Back');
    await userEvent.click(button());
    expect(screen.getByRole('alert').textContent).toBe(BOX_NO_CORNER);
    expect(s().past.length).toBe(0);
  });

  it('a parse error in the width field disables the button', async () => {
    open(drawer(), ...ALL);
    const field = screen.getByLabelText('Finger width') as HTMLInputElement;
    await userEvent.clear(field);
    await userEvent.type(field, 'abc');
    await userEvent.tab();
    expect((button() as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('the single-part Cuts section: a kept overlap with the box joints (joints on featured parts §4.2)', () => {
  it('none while the arch is clear; a resize brings it into the fingers and the note shows above the cut list', () => {
    open({ ...createDocument('T'), boards: [{ ...featuredCases()[5]!.both, id: 'a', name: 'Apron' }] }, 'Apron');
    const note = 'A curve reaches the box joints at the length max end.';
    expect(screen.queryByText(note)).toBeNull();
    act(() => { s().updateBoard('a', { length: 27.5 }); });
    const shown = screen.getByText(note);
    const heading = screen.getByRole('heading', { name: /^Cuts/ });
    const firstCut = screen.getAllByRole('button', { name: /^Remove cut/ })[0]!;
    expect(heading.compareDocumentPosition(shown) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(shown.compareDocumentPosition(firstCut) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

/** fu 980: the misfit note above the Cuts list of ONE selected part. */
describe('the box-joint misfit note in the single-part Cuts section (fu 980)', () => {
  const thin = (doc: SloydDocument, bid: string, t: number): SloydDocument => ({ ...doc, boards: doc.boards.map((b) => (b.id === bid ? { ...b, thickness: t } : b)) });
  const AGAIN = /Box joint them again/;

  it('a Front thinned to 3/8": one note on Side left, naming Front and the 1/2" finger width (fu 987)', () => {
    const doc = thin(boxJointedDrawer(), 'f', 0.375);
    // The end, read independently: Side left runs along Z from z = 0 (the Front), turned 90 degrees, so the end facing world
    // min Z (the Front) is its length MAX end (`endFacing`), the Back's its length min end.
    const l = worldParts(doc).find((b) => b.id === 'l')!;
    expect(l.position[2]).toBe(0);
    expect(endFacing(l, 2, -1)).toBe('max');
    expect(fingerSetAt(l, 'length', 'max')!.depth).toBe(0.5);
    open(doc, 'Side left');
    const notes = screen.getAllByRole('status').filter((n) => AGAIN.test(n.textContent ?? ''));
    expect(notes.map((n) => n.textContent)).toEqual([
      'The box joint with Front is 1/2" deep, but Front is now 3/8" thick — select both parts and Box joint them again with 1/2" fingers.',
    ]);
  });

  it('sits above the Cuts list, under its heading', () => {
    open(thin(boxJointedDrawer(), 'f', 0.375), 'Side left');
    const heading = screen.getByRole('heading', { name: /^Cuts/ });
    const note = screen.getByText(AGAIN);
    const firstCut = screen.getAllByRole('button', { name: /^Remove cut/ })[0]!;
    expect(heading.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(note.compareDocumentPosition(firstCut) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('none on the thinned part itself', () => {
    open(thin(boxJointedDrawer(), 'f', 0.375), 'Front');
    expect(screen.queryByText(AGAIN)).toBeNull();
  });

  it('none on a fitting drawer', () => {
    open(boxJointedDrawer(), 'Side left');
    expect(screen.queryByText(AGAIN)).toBeNull();
  });

  it('a Back thinned through Properties: the past-partner note on Side left', () => {
    open(boxJointedDrawer(), 'Side left');
    act(() => { s().updateBoard('b', { thickness: 0.375 }); s().selectBoard('l'); });
    expect(screen.getAllByRole('status').filter((n) => AGAIN.test(n.textContent ?? '')).map((n) => n.textContent)).toEqual([
      'The box joint with Back is 1/2" deep, but Back is now 3/8" thick and this end runs past it — move Back to meet this end, then select both parts and Box joint them again with 1/2" fingers.'
        + ' Or select Back with every part at its corners and Box joint them again with 1/2" fingers, which moves it out.',
    ]);
  });

  it('the note follows the document: Box joint again clears it (one undo entry, and undo brings it back)', () => {
    open(thin(boxJointedDrawer(), 'f', 0.375), 'Side left');
    expect(screen.getAllByText(AGAIN)).toHaveLength(1);
    act(() => { expect(s().boxJointCorners(['f', 'b', 'l', 'r'], 0.5, false)).toBeNull(); s().selectBoard('l'); });
    expect(boxJointMisfits(worldParts(s().doc))).toEqual([]);
    expect(screen.queryByText(AGAIN)).toBeNull();
    act(() => { s().undo(); s().selectBoard('l'); });
    expect(screen.getAllByText(AGAIN)).toHaveLength(1);
  });

  it('linked sides of two drawers: only the stale drawer\'s side shows the note (the part filter is load-bearing)', () => {
    const a = thin(boxJointedDrawer(), 'f', 0.375);
    const b = boxJointedDrawer().boards.map((x) => ({ ...x, id: `${x.id}2`, name: `${x.name} 2`, position: [x.position[0]! + 40, x.position[1]!, x.position[2]!] as [number, number, number] }));
    s().replaceDocument({ ...a, boards: [...a.boards, ...b] });
    act(() => { s().linkBoards(['l', 'l2']); });
    expect(boxJointMisfits(worldParts(s().doc)).map((m) => m.part).sort()).toEqual(['l', 'r']);
    s().selectBoard('l');
    const { unmount } = render(<Properties />);
    expect(screen.getAllByText(AGAIN)).toHaveLength(1);
    unmount();
    act(() => { s().selectBoard('l2'); });
    render(<Properties />);
    expect(screen.queryByText(AGAIN)).toBeNull();
  });
});

describe('the orphaned box-joint note (fu 979)', () => {
  const ORPHAN = /^Nothing meets the box joint at the /;
  const orphanNotes = () => screen.getAllByRole('status').filter((n) => ORPHAN.test(n.textContent ?? '')).map((n) => n.textContent);

  it('the Back deleted: Side left names its Back end, offering to delete the notches; undo clears it', () => {
    open(boxJointedDrawer(), 'Side left');
    expect(screen.queryByText(ORPHAN)).toBeNull();
    act(() => { s().deleteBoards(['b']); s().selectBoard('l'); });
    const l = worldParts(s().doc).find((b) => b.id === 'l')!;
    const end = endFacing(l, 2, 1);
    expect(orphanNotes()).toEqual([
      `Nothing meets the box joint at the length ${end} end now: the part it was cut to meet has been deleted, or one of the two has been moved. Move them back together, or delete its notches below.`,
    ]);
    act(() => { s().undo(); s().selectBoard('l'); });
    expect(screen.queryByText(ORPHAN)).toBeNull();
  });

  it('a side linked with another drawer\'s side: the shared form', () => {
    const a = { ...boxJointedDrawer(), boards: boxJointedDrawer().boards.filter((b) => b.id !== 'b') };
    const b = boxJointedDrawer().boards.map((x) => ({ ...x, id: `${x.id}2`, name: `${x.name} 2`, position: [x.position[0]! + 40, x.position[1]!, x.position[2]!] as [number, number, number] }));
    s().replaceDocument({ ...a, boards: [...a.boards, ...b] });
    act(() => { s().linkBoards(['l', 'l2']); });
    s().selectBoard('l');
    render(<Properties />);
    expect(orphanNotes()).toHaveLength(1);
    expect(orphanNotes()[0]).toMatch(/ Move them back together, or delete its notches below: they are shared with other parts \(copies or linked parts\), so deleting them takes them off those too\.$/);
  });
});

describe('Pin the corners (fu 490, pinned box joints spec D7)', () => {
  it('defaults to a third of the thinnest part; pins every corner; the notes; a refusal shown verbatim', async () => {
    open(drawer(), ...ALL);
    await userEvent.click(button());
    expect((screen.getByLabelText('Pin diameter') as HTMLInputElement).value).toBe('1/8"');
    await userEvent.click(screen.getByRole('button', { name: 'Pin the corners' }));
    expect(screen.getByText('Pinned Front and Side left with a 1/8" pin.').tagName).toBe('P');
    expect(s().past.length).toBe(2);
    const pins = worldParts(s().doc).flatMap((b) => b.holes.filter((r) => r.depth === 'through'));
    expect(pins).toHaveLength(8);
    const field = screen.getByLabelText('Pin diameter');
    await userEvent.clear(field);
    await userEvent.type(field, '3/8{Enter}');
    expect(screen.queryByText(/^Pinned /)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Pin the corners' }));
    expect(screen.getByRole('alert').textContent).toBe('A 3/8" pin is too thick for the corner of Front and Side left — at most 1/4", half the thinner part.');
    expect(s().past.length).toBe(2);
  });
});
