import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument, displayNames, worldParts } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { squareStoolDocument } from '../document/stoolFixture';
import { carcass } from '../document/camJointFixtures';
import { camJointLine } from '../document/camJointText';
import { Properties } from './Properties';
import { CamJointSection } from './CamJoint';

/**
 * Code review R14 (readers A and B): an action section's message described a document that was no longer there. Box joints'
 * success notes and refusal, the Stretcher and Apron add sections' refusal, and Cam-and-bolt's notes stayed on screen after
 * an undo or an edit; Cam-and-bolt's joint line kept an assembly's old path name (its plans memo keys on the pair's
 * geometry only). A message is now bound to the document it was about (`useDocBound`): shown only while that document is
 * current. The readouts (`Apron.tsx`, `Stretcher.tsx`) already cleared on the document.
 */
const s = () => useStore.getState();
const id = (name: string) => worldParts(s().doc).find((b) => b.name === name)!.id;
const open = (doc: SloydDocument, ...names: string[]) => {
  s().replaceDocument(doc);
  s().selectBoard(id(names[0]!));
  for (const n of names.slice(1)) s().toggleSelected(id(n));
  render(<Properties />);
};
const alerts = () => screen.queryAllByRole('alert').map((e) => e.textContent);
function drawerParts(h = 4): Board[] {
  const t = 0.5, iw = 12, d = 16;
  const fb = (i: string, name: string, z: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: t, position: [t, 0, z] });
  const side = (i: string, name: string, x: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 90, length: d + 2 * t, width: h, thickness: t, position: [x, 0, 0] });
  return [fb('f', 'Front', 0), fb('b', 'Back', d + t), side('l', 'Side left', 0), side('r', 'Side right', iw + t)];
}

describe('box joints', () => {
  it('the success note goes with the undo that removes the joints', async () => {
    open({ ...createDocument('Drawer'), boards: drawerParts() }, 'Front', 'Back', 'Side left', 'Side right');
    await userEvent.click(screen.getByRole('button', { name: 'Box joint the corners' }));
    expect(screen.queryByText(/Jointed 4 corners/)).not.toBeNull();
    act(() => s().undo());
    expect(screen.queryByText(/Jointed 4 corners/)).toBeNull();
  });
  it('a refusal goes once the document changes', async () => {
    const doc: SloydDocument = { ...createDocument('T'), boards: [
      createBoard({ id: 'a', name: 'A', length: 10, width: 4, thickness: 0.5, position: [0, 0, 0] }),
      createBoard({ id: 'b', name: 'B', length: 10, width: 4, thickness: 0.5, position: [30, 0, 0] }) ] };
    open(doc, 'A', 'B');
    await userEvent.click(screen.getByRole('button', { name: 'Box joint the corners' }));
    expect(alerts().length).toBe(1);
    act(() => { s().updateBoards(['a', 'b'], { length: 12 }); });
    expect(alerts()).toEqual([]);
  });
});

describe('dovetails', () => {
  it('the success note goes with the undo', async () => {
    open({ ...createDocument('Drawer'), boards: drawerParts(6) }, 'Front', 'Back', 'Side left', 'Side right');
    await userEvent.click(screen.getByRole('button', { name: /^Dovetail/ }));
    expect(screen.queryAllByText(/Dovetailed/).length).toBe(1);
    act(() => s().undo());
    expect(worldParts(s().doc).every((b) => !b.dovetails)).toBe(true);
    expect(screen.queryAllByText(/Dovetailed/).length).toBe(0);
  });
});

describe('stretcher and apron add sections', () => {
  const shortLegs = () => { open(squareStoolDocument(), 'Front right', 'Front left'); act(() => { s().updateBoards([id('Front right'), id('Front left')], { length: 4 }); }); };
  it('Stretcher: a refusal goes with the undo that fixes it', async () => {
    shortLegs();
    const h = screen.getByLabelText('Height') as HTMLInputElement;
    await userEvent.clear(h); await userEvent.type(h, '10{Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Add stretcher' }));
    expect(alerts().some((a) => /doesn.t reach/.test(a ?? ''))).toBe(true);
    act(() => s().undo());
    expect(alerts().some((a) => /doesn.t reach/.test(a ?? ''))).toBe(false);
  });
  it('Apron: the same', async () => {
    shortLegs();
    const top = screen.getAllByLabelText('Top').at(-1) as HTMLInputElement;
    await userEvent.clear(top); await userEvent.type(top, '12{Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Add apron' }));
    expect(alerts().some((a) => /doesn.t reach/.test(a ?? ''))).toBe(true);
    act(() => s().undo());
    expect(alerts().some((a) => /doesn.t reach/.test(a ?? ''))).toBe(false);
  });
});

describe('cam-and-bolt', () => {
  it('the joint line follows an undone assembly rename', () => {
    const c = carcass();
    act(() => { s().replaceDocument(c.doc); s().selectBoard(c.shelf); s().toggleSelected(c.left); s().groupSelected(); });
    const inst = s().doc.instances[0]!;
    act(() => { s().renameItem(inst.id, 'Cabinet'); });
    const ids = worldParts(s().doc).map((p) => p.id);
    const sh = ids.find((i) => i.endsWith('shelf'))!, le = ids.find((i) => i.endsWith('left'))!;
    act(() => { s().openAssembly(inst.id); s().selectBoard(sh); s().toggleSelected(le); });
    render(<Properties />);
    const line = () => { const n = displayNames(s().doc); return camJointLine(n.get(sh)!, 'left', n.get(le)!); };
    const before = line();
    expect(screen.queryByText(before)).not.toBeNull();
    act(() => s().undo());
    expect(line()).not.toBe(before);
    expect(screen.queryByText(before)).toBeNull();
    expect(screen.queryByText(line())).not.toBeNull();
  });
  it('a note goes with the undo that removes the joint', async () => {
    const c = carcass();
    act(() => { s().replaceDocument(c.doc); });
    render(<CamJointSection ids={[c.shelf, c.left]} />);
    const real = s().addCamJoint;
    useStore.setState({ addCamJoint: (ids, n, f) => { const r = real(ids, n, f); return typeof r === 'object' && r ? { notes: ['NOTE-X'] } : r; } });
    try {
      await userEvent.click(screen.getByRole('button', { name: 'Add joint' }));
      expect(screen.queryByText('NOTE-X')).not.toBeNull();
      act(() => s().undo());
      expect(screen.queryByText('NOTE-X')).toBeNull();
    } finally { useStore.setState({ addCamJoint: real }); }
  });
});
