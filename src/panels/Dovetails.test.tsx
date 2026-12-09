import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument, worldParts } from '../document/document';
import type { Board, Dovetail, SloydDocument } from '../document/document';
import { applyDovetails, dovetailMisfits, dovetailPlan } from '../document/dovetails';
import {
  DOVETAIL_COUNT_WHOLE, DOVETAIL_LAP_PARSE, DOVETAIL_LIP_PARSE, DOVETAIL_NO_CORNER, DOVETAIL_SLOPE_RANGE, dovetailMoveClear,
} from '../document/dovetailText';
import { Properties } from './Properties';
import { BUILT_IN_BAND } from '../document/bandModel';
import { withDovetails } from '../document/dovetailModel';
import { ARCH } from '../document/curveFixtures';
import type { BandType } from '../document/types';
import { dovetailedDrawer } from '../document/jointCalloutFixtures';

/** Dovetails Task 5 (spec §4): the Dovetails section in the multi-selection panel, the single-part section, and the other
 *  sections' alerts on a dovetailed part (spec §3.6). */
const s = () => useStore.getState();
const id = (name: string) => worldParts(s().doc).find((b) => b.name === name)!.id;

/** Task 4's drawer (copied): Front/Back 3/4" on edge between the sides, 1/2", running the full depth; 6" tall. */
function drawer(): SloydDocument {
  const h = 6, tS = 0.5, tFB = 0.75, iw = 12, d = 16;
  const fb = (i: string, name: string, z: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tFB, position: [tS, 0, z] });
  const side = (i: string, name: string, x: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 90, length: d + 2 * tFB, width: h, thickness: tS, position: [x, 0, 0] });
  return { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', d + tFB), side('l', 'Side left', 0), side('r', 'Side right', iw + tS)] };
}
const ALL = ['Front', 'Back', 'Side left', 'Side right'];
function dovetailed(): SloydDocument {
  const doc = drawer();
  const plan = dovetailPlan(doc, ['f', 'b', 'l', 'r'], { slope: 8, count: null, swap: false });
  if (typeof plan === 'string') throw new Error(plan);
  return applyDovetails(doc, plan);
}
const open = (doc: SloydDocument, ...names: string[]) => {
  s().replaceDocument(doc);
  s().selectBoard(id(names[0]!));
  for (const n of names.slice(1)) s().toggleSelected(id(n));
  render(<Properties />);
};
const SOLID_EDGING: BandType = { id: 'bt-solid', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
const button = () => screen.getByRole('button', { name: 'Dovetail the corners' });
afterEach(() => { act(() => s().setExplode(0)); });

describe('the Dovetails section (spec §4)', () => {
  it('four drawer parts: Dovetails, Slope 1 : 8, Tails empty (Auto), Swap off', () => {
    open(drawer(), ...ALL);
    expect(screen.getByRole('heading', { name: 'Dovetails' })).toBeTruthy();
    const slope = screen.getByLabelText('Slope') as HTMLInputElement;
    expect(slope.value).toBe('8');
    expect(slope.parentElement!.textContent).toBe('1 :');
    const tails = screen.getByLabelText('Tails') as HTMLInputElement;
    expect(tails.value).toBe('');
    expect(tails.placeholder).toBe('Auto');
    expect((screen.getByRole('checkbox', { name: 'Swap tails and pins' }) as HTMLInputElement).checked).toBe(false);
    expect((button() as HTMLButtonElement).disabled).toBe(false);
  });

  it('Joint (four options) and Lap (placeholder Auto); Through disables Lap; a lap of 0 is the parse error and disables the button; a half-blind run notes it', async () => {
    const user = userEvent.setup();
    open(drawer(), ...ALL);
    const joint = screen.getByLabelText('Joint') as HTMLSelectElement;
    expect(joint.value).toBe('keep');
    expect([...joint.options].map((o) => o.textContent)).toEqual(['As they are', 'Through', 'Half-blind', 'Lipped']);
    const lap = screen.getByLabelText('Lap') as HTMLInputElement;
    expect(lap.placeholder).toBe('Auto');
    await user.selectOptions(joint, 'through');
    expect(lap.disabled).toBe(true);
    await user.selectOptions(joint, 'half-blind');
    expect(lap.disabled).toBe(false);
    await user.type(lap, '0');
    await user.tab();
    expect(screen.getByRole('alert').textContent).toBe(DOVETAIL_LAP_PARSE);
    expect((button() as HTMLButtonElement).disabled).toBe(true);
    await user.clear(lap);
    await user.tab();
    expect((button() as HTMLButtonElement).disabled).toBe(false);
    await user.click(button());
    expect(screen.getByText(/^Dovetailed 4 corners, half-blind: /).tagName).toBe('P');
    expect(s().past.length).toBe(1);
  });

  it('Lip (placeholder Auto) is off under Through and Half-blind; a lip of 0 is the parse error and disables the button; a lipped run notes it', async () => {
    const user = userEvent.setup();
    open(drawer(), ...ALL);
    const joint = screen.getByLabelText('Joint') as HTMLSelectElement;
    const lip = screen.getByLabelText('Lip') as HTMLInputElement;
    expect(lip.placeholder).toBe('Auto');
    expect(lip.disabled).toBe(false); // As they are
    await user.selectOptions(joint, 'through');
    expect(lip.disabled).toBe(true);
    await user.selectOptions(joint, 'half-blind');
    expect(lip.disabled).toBe(true);
    await user.selectOptions(joint, 'lipped');
    expect(lip.disabled).toBe(false);
    expect((screen.getByLabelText('Lap') as HTMLInputElement).disabled).toBe(false);
    await user.type(lip, '0');
    await user.tab();
    expect(screen.getByRole('alert').textContent).toBe(DOVETAIL_LIP_PARSE);
    expect((button() as HTMLButtonElement).disabled).toBe(true);
    await user.clear(lip);
    await user.tab();
    expect((button() as HTMLButtonElement).disabled).toBe(false);
    await user.click(button());
    expect(screen.getByText(/^Dovetailed 4 corners, lipped half-blind: /).tagName).toBe('P');
    expect(s().past.length).toBe(1);
  });

  it('Lip edges: three options, Ends and top selected, enabled only under Lipped; All round runs with all', async () => {
    const user = userEvent.setup();
    open(drawer(), ...ALL);
    const joint = screen.getByLabelText('Joint') as HTMLSelectElement;
    const edges = screen.getByLabelText('Lip edges') as HTMLSelectElement;
    expect([...edges.options].map((o) => o.textContent)).toEqual(['Ends and top', 'All round', 'Ends only']);
    expect(edges.value).toBe('ends-top');
    for (const j of ['keep', 'through', 'half-blind']) {
      await user.selectOptions(joint, j);
      expect(edges.disabled).toBe(true);
    }
    await user.selectOptions(joint, 'lipped');
    expect(edges.disabled).toBe(false);
    await user.selectOptions(edges, 'all');
    await user.click(button());
    expect(screen.getByText(/^Dovetailed 4 corners, lipped half-blind: .* lip all round\.$/).tagName).toBe('P');
    expect(s().past.length).toBe(1);
  });

  it('a typed Lip and All round reach the store: lip 0.5 on the entries, lipEdges both on the pins', async () => {
    const user = userEvent.setup();
    open(drawer(), ...ALL);
    await user.selectOptions(screen.getByLabelText('Joint'), 'lipped');
    await user.type(screen.getByLabelText('Lip'), '1/2');
    await user.selectOptions(screen.getByLabelText('Lip edges'), 'all');
    await user.click(button());
    const front = worldParts(s().doc).find((b) => b.name === 'Front')!;
    expect(front.dovetails!.map((d) => [d.lip, d.lipEdges])).toEqual([[0.5, 'both'], [0.5, 'both']]);
    const side = worldParts(s().doc).find((b) => b.name === 'Side left')!;
    expect(side.dovetails!.every((d) => d.lip === 0.5)).toBe(true);
  });

  it('is not shown for a single part', () => {
    open(drawer(), 'Front');
    expect(screen.queryByRole('button', { name: 'Dovetail the corners' })).toBeNull();
  });

  it('Dovetail the corners: the planner\'s success notes, one undo entry; a field change clears them', async () => {
    open(drawer(), ...ALL);
    await userEvent.click(button());
    for (const n of ['Dovetailed 4 corners: 4 tails, 1:8.', 'Tails on Side left, Side right.', 'Front is now 1" longer.', 'Back is now 1" longer.']) {
      expect(screen.getByText(n).tagName).toBe('P');
    }
    expect(s().past.length).toBe(1);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Swap tails and pins' }));
    expect(screen.queryByText(/Dovetailed 4 corners/)).toBeNull();
  });

  it('two parts that make no corner: the no-corner alert, nothing written', async () => {
    open(drawer(), 'Front', 'Back');
    await userEvent.click(button());
    expect(screen.getByRole('alert').textContent).toBe(DOVETAIL_NO_CORNER);
    expect(s().past.length).toBe(0);
  });

  it('Tails: a typed count is used; a non-whole entry is the field\'s error and disables the button; blank is Auto again', async () => {
    const user = userEvent.setup();
    open(drawer(), ...ALL);
    const tails = screen.getByLabelText('Tails');
    await user.type(tails, '2.5{Enter}');
    expect(screen.getByRole('alert').textContent).toBe(DOVETAIL_COUNT_WHOLE);
    expect((button() as HTMLButtonElement).disabled).toBe(true);
    await user.clear(tails); await user.type(tails, '0{Enter}');
    expect((button() as HTMLButtonElement).disabled).toBe(true);
    await user.clear(tails); await user.type(tails, '3{Enter}');
    expect(screen.queryByRole('alert')).toBeNull();
    expect((button() as HTMLButtonElement).disabled).toBe(false);
    await user.click(button());
    expect(screen.getByText('Dovetailed 4 corners: 3 tails, 1:8.')).toBeTruthy();
    expect(worldParts(s().doc).every((b) => b.dovetails!.every((d) => d.count === 3))).toBe(true);
    act(() => s().undo());
    await user.clear(tails); await user.tab();
    expect((tails as HTMLInputElement).value).toBe('');
    await user.click(button());
    expect(screen.getByText('Dovetailed 4 corners: 4 tails, 1:8.')).toBeTruthy();
  });

  it('Slope: outside 4 to 12 is the planner\'s refusal after the click, never a parse error', async () => {
    const user = userEvent.setup();
    open(drawer(), ...ALL);
    const slope = screen.getByLabelText('Slope');
    await user.clear(slope); await user.type(slope, '3{Enter}');
    expect(screen.queryByRole('alert')).toBeNull();
    expect((button() as HTMLButtonElement).disabled).toBe(false);
    await user.click(button());
    expect(screen.getByRole('alert').textContent).toBe(DOVETAIL_SLOPE_RANGE);
    expect(s().past.length).toBe(0);
    await user.clear(slope); await user.type(slope, '6{Enter}');
    await user.click(button());
    expect(screen.getByText('Dovetailed 4 corners: 4 tails, 1:6.')).toBeTruthy();
  });

  it('Slope: an untouched blur commits nothing (inv 5); an unparseable entry is the field\'s error and disables the button', async () => {
    const user = userEvent.setup();
    open(drawer(), ...ALL);
    const slope = screen.getByLabelText('Slope') as HTMLInputElement;
    // Observable: the success notes are cleared by any committed field change, so an untouched blur must leave them.
    await user.click(button());
    expect(screen.getByText('Dovetailed 4 corners: 4 tails, 1:8.')).toBeTruthy();
    await user.click(slope); await user.tab();
    expect(slope.value).toBe('8');
    expect(screen.getByText('Dovetailed 4 corners: 4 tails, 1:8.')).toBeTruthy();
    act(() => s().undo());
    await user.clear(slope); await user.type(slope, 'abc{Enter}');
    expect(screen.getByRole('alert').textContent).toBe(DOVETAIL_SLOPE_RANGE);
    expect((button() as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('the single-part Dovetails section (spec §4)', () => {
  it('a dovetailed side lists each end\'s cut-list line and Remove, with the part it reaches; Remove takes the joint (fu 504)', async () => {
    open(dovetailed(), 'Side left');
    expect(screen.getByRole('heading', { name: /^Dovetails\s*·\s*2$/ })).toBeTruthy();
    const rows = screen.getAllByRole('group', { name: /^Through dovetails/ });
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText(/at the length min end; this part has the tails, each 1-3\/16" wide at the end\.$/)).toBeTruthy();
    // Each end names its own partner, before the click.
    const reach = rows.map((r) => within(r).getByText(/^Remove takes the whole joint: the dovetail on (Front|Back) goes too\.$/).textContent);
    expect(new Set(reach).size).toBe(2);
    const partner = reach[0]!.includes('Front') ? 'f' : 'b';
    const before = worldParts(s().doc).find((b) => b.id === partner)!.dovetails!.length;
    await userEvent.click(within(rows[0]!).getByRole('button', { name: 'Remove' }));
    expect(worldParts(s().doc).find((b) => b.id === 'l')!.dovetails!.map((d) => d.end)).toEqual(['max']);
    expect(worldParts(s().doc).find((b) => b.id === partner)!.dovetails!.length).toBe(before - 1);
    expect(s().past.length).toBe(1);
  });

  it('an end with nothing to meet shows no reach note (fu 504: Remove takes only itself)', () => {
    const doc = dovetailed();
    open({ ...doc, boards: doc.boards.filter((b) => b.id !== 'f' && b.id !== 'b') }, 'Side left');
    expect(screen.getAllByRole('group', { name: /^Through dovetails/ })).toHaveLength(2);
    expect(screen.queryByText(/^Remove takes the whole joint/)).toBeNull();
  });

  it('a part resized so its dovetail faults shows the fault note', () => {
    const doc = dovetailed();
    open({ ...doc, boards: doc.boards.map((b) => (b.id === 'l' ? { ...b, width: 1.5 } : b)) }, 'Side left');
    expect(screen.getAllByText('This dovetail no longer fits: a tail is narrower than a pin.')).toHaveLength(2);
  });

  it('a kept overlap (joints on featured parts §4.2): none while the arch is clear; a resize brings it in and the note shows', () => {
    const side = withDovetails(createBoard({ id: 'l', name: 'Side left', length: 30, width: 5, thickness: 0.75, curves: [ARCH] }),
      [{ id: 'd1', dim: 'length', end: 'max', role: 'tails', count: 3, slope: 8, pin: 0.25, depth: 0.75 }]);
    open({ ...createDocument('T'), boards: [side] }, 'Side left');
    const note = 'A curve reaches the dovetails at the length max end.';
    expect(screen.getByRole('heading', { name: /^Dovetails\s*·\s*1$/ })).toBeTruthy();
    expect(screen.queryByText(note)).toBeNull();
    act(() => { s().updateBoard('l', { length: 27.5 }); });
    expect(screen.getByText(note)).toBeTruthy();
    expect(worldParts(s().doc)[0]!.curves).toEqual([ARCH]);
  });

  it('a dovetail-free part shows no Dovetails section', () => {
    open(drawer(), 'Side left');
    expect(screen.queryByRole('heading', { name: /^Dovetails/ })).toBeNull();
  });
});

describe('the other sections on a dovetailed part show the store\'s refusal as their alert (spec §3.6)', () => {
  // Joints on featured parts: angle cuts, curves, profiles and bands are judged by the joint-clear predicate now.
  const CLEAR = dovetailMoveClear('Side left');
  const alertText = () => screen.getAllByRole('alert').map((a) => a.textContent);

  it('+ Add cut on a short dovetailed part', async () => {
    const tails: Dovetail = { id: 'd1', dim: 'length', end: 'min', role: 'tails', count: 1, slope: 8, pin: 0.25, depth: 0.75 };
    s().replaceDocument({ ...createDocument('T'), boards: [createBoard({ id: 's', name: 'Short', length: 2, width: 4, thickness: 0.5, dovetails: [tails] })] });
    s().selectBoard('s');
    render(<Properties />);
    await userEvent.click(screen.getByRole('button', { name: '+ Add cut' }));
    expect(alertText()).toContain(dovetailMoveClear('Short'));
    expect(s().past.length).toBe(0);
  });

  it('a cut edited into the zone: the row\'s alert', async () => {
    const user = userEvent.setup();
    const doc = dovetailed();
    open({ ...doc, boards: doc.boards.map((b) => (b.id === 'l' ? { ...b, cuts: [
      { id: 'c1', face: 'thickness', from: 'max', across: 'width', offset: 8, width: 0.5, depth: 0.25, stopMin: 0, stopMax: 0 } as Board['cuts'][number],
    ] } : b)) }, 'Side left');
    const offset = screen.getByLabelText('From the end');
    await user.clear(offset); await user.type(offset, '1/4{Enter}');
    expect(alertText()).toContain(dovetailMoveClear('Side left'));
    expect(s().past.length).toBe(0);
  });

  it('Angles: + Add, Taper', async () => {
    open(dovetailed(), 'Side left');
    await userEvent.click(screen.getByRole('button', { name: '+ Add' }));
    await userEvent.click(screen.getByRole('button', { name: 'Taper' }));
    expect(alertText()).toContain(CLEAR);
    expect(s().past.length).toBe(0);
  });

  it('Curves: + Add curve, Rounded corner', async () => {
    open(dovetailed(), 'Side left');
    await userEvent.click(screen.getByRole('button', { name: '+ Add curve' }));
    await userEvent.click(screen.getByRole('button', { name: 'Rounded corner' }));
    expect(alertText()).toContain(CLEAR);
  });

  it('Profiles: + Add profile, the first kind', async () => {
    open(dovetailed(), 'Side left');
    await userEvent.click(screen.getByRole('button', { name: '+ Add profile' }));
    await userEvent.click(screen.getAllByRole('button').find((b) => /^Round/.test(b.textContent!))!);
    expect(alertText()).toContain(CLEAR);
  });

  it('Banding: + Add banding, solid edging: all edges (iron-on tape is 0 thick and never judged)', async () => {
    open({ ...dovetailed(), bandTypes: [BUILT_IN_BAND, SOLID_EDGING] }, 'Side left');
    await userEvent.click(screen.getByRole('button', { name: '+ Add banding' }));
    await userEvent.click(screen.getByRole('button', { name: 'Maple edging: all edges' }));
    expect(alertText()).toContain(CLEAR);
    expect(s().past.length).toBe(0);
  });
});

describe('the Tails field bound (final review, 2026-10-27)', () => {
  it('more than DOVETAIL_COUNT_MAX (101) is the field\'s error and disables the button; 100 is accepted', async () => {
    const user = userEvent.setup();
    open(drawer(), ...ALL);
    const tails = screen.getByLabelText('Tails');
    await user.type(tails, '101{Enter}');
    expect(screen.getByRole('alert').textContent).toBe(DOVETAIL_COUNT_WHOLE);
    expect((button() as HTMLButtonElement).disabled).toBe(true);
    await user.clear(tails); await user.type(tails, '100{Enter}');
    expect(screen.queryByRole('alert')).toBeNull();
    expect((button() as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('the misfit note in the single-part Dovetails section (fu 514)', () => {
  const NOTE = 'This dovetail is 3/4" deep, but Front is now 1/2" thick — select both parts and Dovetail them again.';
  const thin = (doc: SloydDocument, bid: string, t: number): SloydDocument => ({ ...doc, boards: doc.boards.map((b) => (b.id === bid ? { ...b, thickness: t } : b)) });

  it('a Front thinned to 1/2" shows one note on Side left, naming Front', () => {
    open(thin(dovetailedDrawer({ joint: 'through' }), 'f', 0.5), 'Side left');
    const notes = screen.getAllByRole('status').filter((n) => /select both parts and Dovetail them again/.test(n.textContent ?? ''));
    expect(notes).toHaveLength(1);
    expect(notes[0]!.textContent).toBe(NOTE);
  });

  it('a part whose own dovetails fit shows none (the Back, beside the thinned Front)', () => {
    open(thin(dovetailedDrawer({ joint: 'through' }), 'f', 0.5), 'Back');
    expect(screen.queryByText(/select both parts and Dovetail them again/)).toBeNull();
  });

  it('the fitting drawer shows none', () => {
    open(dovetailedDrawer({ joint: 'through' }), 'Side left');
    expect(screen.queryByText(/select both parts and Dovetail them again/)).toBeNull();
  });

  it('linked sides: only the stale side shows the note (the part filter is load-bearing)', () => {
    const a = thin(dovetailedDrawer({ joint: 'through' }), 'f', 0.5);
    const b0 = dovetailedDrawer({ joint: 'through' });
    const rename = (x: string) => `${x}2`;
    const b = b0.boards.map((x) => ({ ...x, id: rename(x.id), name: `${x.name} 2`, position: [x.position[0]! + 40, x.position[1]!, x.position[2]!] as [number, number, number] }));
    // Each part's dovetail ids must differ across drawers at first; linking then makes the sides share one Shape.
    s().replaceDocument({ ...a, boards: [...a.boards, ...b] });
    act(() => { s().linkBoards(['l', 'l2']); });
    const world = worldParts(s().doc);
    const dl = world.find((x) => x.id === 'l')!.dovetails!.map((d) => d.id);
    expect(dl.length).toBe(2);
    expect(world.find((x) => x.id === 'l2')!.dovetails!.map((d) => d.id)).toEqual(dl);
    const got = dovetailMisfits(world);
    expect(got.map((m) => m.part).sort()).toEqual(['l', 'r']);
    s().selectBoard('l');
    const { unmount } = render(<Properties />);
    expect(screen.getAllByText(/select both parts and Dovetail them again/)).toHaveLength(1);
    unmount();
    act(() => { s().selectBoard('l2'); });
    render(<Properties />);
    expect(screen.queryByText(/select both parts and Dovetail them again/)).toBeNull();
  });

  it('a Back thinned through Properties (its far face pulled in) shows the past-partner note on Side left', () => {
    open(dovetailedDrawer({ joint: 'through' }), 'Side left');
    act(() => { s().updateBoard('b', { thickness: 0.5 }); s().selectBoard('l'); });
    const notes = screen.getAllByRole('status').filter((n) => /Dovetail them again/.test(n.textContent ?? ''));
    expect(notes.map((n) => n.textContent)).toEqual([
      'This dovetail is 3/4" deep, but Back is now 1/2" thick and this end runs past it — move Back to meet this end, then select both parts and Dovetail them again.'
        + ' Or select Back with every part at its corners and Dovetail them again, which moves it out.',
    ]);
  });

  it('the note follows the document: appears when a partner is thinned, clears when restored', () => {
    const fit = dovetailedDrawer({ joint: 'through' });
    open(fit, 'Side left');
    expect(screen.queryByText(/select both parts and Dovetail them again/)).toBeNull();
    act(() => { s().replaceDocument(thin(fit, 'f', 0.5)); s().selectBoard('l'); });
    expect(screen.getByText(NOTE)).toBeTruthy();
    act(() => { s().replaceDocument(fit); s().selectBoard('l'); });
    expect(screen.queryByText(/select both parts and Dovetail them again/)).toBeNull();
  });
});

describe('the orphaned-dovetail note (fu 979)', () => {
  const ORPHAN = /^Nothing meets this dovetail now/;
  const without = (doc: SloydDocument, bid: string): SloydDocument => ({ ...doc, boards: doc.boards.filter((b) => b.id !== bid) });
  const orphanNotes = () => screen.getAllByRole('status').filter((n) => ORPHAN.test(n.textContent ?? '')).map((n) => n.textContent);

  it('the Back deleted: Side left\'s Back-end row says so, offering Remove; the Front-end row does not', () => {
    open(without(dovetailedDrawer({ joint: 'through' }), 'b'), 'Side left');
    expect(orphanNotes()).toEqual([
      'Nothing meets this dovetail now: the part it was cut to meet has been deleted, or one of the two has been moved. Move them back together, or Remove the dovetail.',
    ]);
    // The note sits in the row of the dovetail nothing meets: one of the two dovetail rows holds it.
    const rows = screen.getAllByRole('group').filter((g) => within(g).queryAllByRole('button', { name: 'Remove' }).length === 1);
    expect(rows).toHaveLength(2);
    expect(rows.filter((g) => within(g).queryByText(ORPHAN))).toHaveLength(1);
  });

  it('none on a fitting drawer, and none when the partner is back (undo)', () => {
    const fit = dovetailedDrawer({ joint: 'through' });
    open(fit, 'Side left');
    expect(screen.queryByText(ORPHAN)).toBeNull();
    act(() => { s().deleteBoards(['b']); s().selectBoard('l'); });
    expect(screen.getAllByText(ORPHAN)).toHaveLength(1);
    act(() => { s().undo(); s().selectBoard('l'); });
    expect(screen.queryByText(ORPHAN)).toBeNull();
  });

  it('a side linked with another drawer\'s side: the shared form, offering Remove with what it reaches', () => {
    const a = without(dovetailedDrawer({ joint: 'through' }), 'b');
    const b = dovetailedDrawer({ joint: 'through' }).boards.map((x) => ({ ...x, id: `${x.id}2`, name: `${x.name} 2`, position: [x.position[0]! + 40, x.position[1]!, x.position[2]!] as [number, number, number] }));
    s().replaceDocument({ ...a, boards: [...a.boards, ...b] });
    act(() => { s().linkBoards(['l', 'l2']); });
    s().selectBoard('l');
    render(<Properties />);
    expect(orphanNotes()).toEqual([
      'Nothing meets this dovetail now: the part it was cut to meet has been deleted, or one of the two has been moved. Move them back together, or Remove the dovetail: it is shared with other parts (copies or linked parts), so Remove takes it off them too, and off any part they meet.',
    ]);
  });
});
