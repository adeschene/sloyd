import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { PanelFrame } from './PanelFrame';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { worldParts } from '../document/tree';
import { mortiseJointsOf } from '../document/mortiseJoints';
import { panelFrameDefaults } from '../document/panelFrames';
import type { Board } from '../document/types';
import { FRAME, frameParts } from '../document/splineFixtures';
import { applySplines, splinePlan } from '../document/splines';

/** The Frame and panel section and the store's action (fu 1223). */
const S = { width: 2.5, thickness: 0.75 };
const IDS = ['l', 'r', 't', 'b'];
const parts = (): Board[] => [
  createBoard({ id: 'l', name: 'Left stile', ...S, length: 24, posture: 'upright' }), createBoard({ id: 'r', name: 'Right stile', ...S, length: 24, posture: 'upright', position: [14.5, 0, 0] }),
  createBoard({ id: 't', name: 'Top rail', ...S, length: 12, posture: 'on-edge', position: [2.5, 21.5, 0] }), createBoard({ id: 'b', name: 'Bottom rail', ...S, length: 12, posture: 'on-edge', position: [2.5, 0, 0] }),
];
const s = () => useStore.getState();
const button = () => screen.queryByRole('button', { name: 'Frame the panel' });
const type = (label: string, text: string) => { const f = screen.getByLabelText(label); fireEvent.focus(f); fireEvent.change(f, { target: { value: text } }); fireEvent.blur(f); };
beforeEach(() => { useStore.setState({ doc: { ...createDocument('Door'), boards: parts() }, selectedIds: IDS, past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false }); });

describe('Frame and panel', () => {
  it('frames it in one undo entry, keeps the selection, says what it made, and goes', () => {
    const before = s().doc;
    render(<PanelFrame ids={IDS} />);
    expect(screen.getByText('2 stiles, 2 rails, 1 opening')).toBeTruthy();
    fireEvent.click(button()!);
    expect(mortiseJointsOf(worldParts(s().doc))).toHaveLength(4);
    expect(s().selectedIds).toEqual(IDS);
    expect(s().past).toHaveLength(1);
    expect(screen.getByText('Framed 1 panel: 4 tenons 1-1/2" long, grooves 3/8" deep.')).toBeTruthy();
    expect(button()).toBeNull();
    fireEvent.click(document.body);
    s().undo();
    expect(s().doc).toEqual(before);
  });
  it('typed fields reach the plan; a refusal is shown and nothing changes', () => {
    render(<PanelFrame ids={IDS} />);
    type('Tenon length', '1/4');
    fireEvent.click(button()!);
    expect(screen.getByRole('alert').textContent).toBe('The tenons must be longer than the grooves are deep.');
    expect(s().past).toHaveLength(0);
    type('Tenon length', '1');
    type('Room for the panel', '1/8');
    fireEvent.click(button()!);
    expect(worldParts(s().doc).find((b) => b.name === 'Panel')).toMatchObject({ length: 19.5, width: 12.5 });
    expect(worldParts(s().doc).find((b) => b.id === 't')!.length).toBe(14);
  });
  it('a refused field does not outlive the section', () => {
    const { rerender } = render(<PanelFrame ids={IDS} />);
    type('Tenon length', 'abc');
    expect((button() as HTMLButtonElement).disabled).toBe(true);
    rerender(<PanelFrame ids={IDS.slice(1)} />);
    expect(button()).toBeNull();
    rerender(<PanelFrame ids={IDS} />);
    expect((button() as HTMLButtonElement).disabled).toBe(false);
  });
  it('the note is for the parts framed: another selection has its own form, or nothing', () => {
    const second = parts().map((b) => ({ ...b, id: `${b.id}2`, name: `${b.name} 2`, position: [b.position[0] + 30, b.position[1], 0] as [number, number, number] }));
    useStore.setState({ doc: { ...createDocument('Doors'), boards: [...parts(), ...second] } });
    const { rerender } = render(<PanelFrame ids={IDS} />);
    fireEvent.click(button()!);
    expect(screen.getByText(/^Framed 1 panel/)).toBeTruthy();
    rerender(<PanelFrame ids={second.map((b) => b.id)} />);
    expect([button() !== null, screen.queryByText(/^Framed 1 panel/)]).toEqual([true, null]);
    rerender(<PanelFrame ids={['l', 'r', 't', 'b2']} />);
    expect([button(), screen.queryByText(/^Framed 1 panel/)]).toEqual([null, null]);
    rerender(<PanelFrame ids={[...IDS].reverse()} />);
    expect(screen.getByText(/^Framed 1 panel/)).toBeTruthy();
  });
  it('cross-pieces: counted, their shorter tenons said apart', () => {
    const bars = [createBoard({ id: 'u', name: 'Centre', width: 2, thickness: 0.75, length: 19, posture: 'upright', position: [7.5, 2.5, 0] }),
      ...[2.5, 9.5].map((x, i) => createBoard({ id: `x${i}`, name: `Cross ${i}`, width: 2, thickness: 0.75, length: 5, posture: 'on-edge', position: [x, 11, 0] }))];
    useStore.setState({ doc: { ...createDocument('Door'), boards: [...parts(), ...bars] } });
    render(<PanelFrame ids={[...IDS, 'u', 'x0', 'x1']} />);
    expect(screen.getByText('2 stiles, 2 rails, 1 muntin, 2 cross-pieces, 4 openings')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Frame the panels' }));
    expect(screen.getByText('Framed 4 panels: 6 tenons 1-1/2" long and 4 in the cross-pieces 13/16" long, grooves 3/8" deep.')).toBeTruthy();
    expect(s().past).toHaveLength(1);
  });
  it('three rails: two panels, said so', () => {
    useStore.setState({ doc: { ...createDocument('Door'), boards: [...parts(), createBoard({ id: 'm', name: 'Middle rail', ...S, length: 12, posture: 'on-edge', position: [2.5, 11, 0] })] } });
    render(<PanelFrame ids={[...IDS, 'm']} />);
    expect(screen.getByText('2 stiles, 3 rails, 2 openings')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Frame the panels' }));
    expect(screen.getByText('Framed 2 panels: 6 tenons 1-1/2" long, grooves 3/8" deep.')).toBeTruthy();
  });
  it('muntins: counted, and their own tenons said when they differ', () => {
    const upright = (id: string, y: number, length: number, x = 7.5) => createBoard({ id, name: id, width: 2, thickness: 0.75, length, posture: 'upright', position: [x, y, 0] });
    const rail = (width: number) => createBoard({ id: 'm', name: 'Middle rail', width, thickness: 0.75, length: 12, posture: 'on-edge', position: [2.5, 10, 0] });
    const set = (w: number) => act(() => useStore.setState({ doc: { ...createDocument('Door'), boards: [...parts(), rail(w), upright('d', 2.5, 7.5), upright('u', 10 + w, 11.5 - w)] } }));
    set(3);
    render(<PanelFrame ids={[...IDS, 'm', 'd', 'u']} />);
    expect(screen.getByText('2 stiles, 3 rails, 2 muntins, 4 openings')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Frame the panels' }));
    expect(screen.getByText('Framed 4 panels: 6 tenons 1-1/2" long and 4 in the muntins 1-5/16" long, grooves 3/8" deep.')).toBeTruthy();
    set(4);
    fireEvent.click(screen.getByRole('button', { name: 'Frame the panels' }));
    expect(screen.getByText('Framed 4 panels: 10 tenons 1-1/2" long, grooves 3/8" deep.')).toBeTruthy();
  });
  it('rabbets: their own fields and defaults, nothing carried over from grooves, the other face, and the note', () => {
    render(<PanelFrame ids={IDS} />);
    expect(screen.queryByLabelText('Lip')).toBeNull();
    type('Panel thickness', '3/8');
    type('Tenon length', 'abc');
    fireEvent.change(screen.getByLabelText('Panel held in'), { target: { value: 'rabbets' } });
    expect((screen.getByLabelText('Panel thickness') as HTMLInputElement).value).toBe('1/8"');
    expect((button() as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByLabelText('Groove depth')).toBeNull();
    type('Rabbet depth', '1/2');
    type('Lip', '3/16');
    fireEvent.click(screen.getByLabelText('Rabbet the other face'));
    fireEvent.click(button()!);
    expect(screen.getByText('Framed 1 panel: 4 tenons 1-1/2" long, rabbets 1/2" deep, 4 stops.')).toBeTruthy();
    const panel = worldParts(s().doc).find((b) => b.name === 'Panel')!;
    expect([panel.position[2], panel.thickness, panel.width]).toEqual([0.1875, 0.125, 12.875]);
  });
  it('raised panels: with grooves only, their own fields, and said', () => {
    render(<PanelFrame ids={IDS} />);
    const sel = (label: string) => screen.getByLabelText(label) as HTMLSelectElement;
    expect(sel('Panels').value).toBe('flat');
    expect([screen.queryByLabelText('Bevel width'), screen.queryByLabelText('Groove width'), screen.queryByLabelText('Raise the other face')]).toEqual([null, null, null]);
    fireEvent.change(sel('Panels'), { target: { value: 'raised' } });
    expect((screen.getByLabelText('Groove width') as HTMLInputElement).value).toBe('1/4"');
    type('Bevel width', 'abc');
    expect((button() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(sel('Panels'), { target: { value: 'flat' } }); // the refused field goes, and its refusal with it
    expect((button() as HTMLButtonElement).disabled).toBe(false);
    fireEvent.change(sel('Panels'), { target: { value: 'raised' } });
    type('Panel thickness', '5/8');
    type('Bevel width', '2');
    fireEvent.click(screen.getByLabelText('Raise the other face'));
    fireEvent.change(sel('Panel held in'), { target: { value: 'rabbets' } });
    expect(screen.queryByLabelText('Panels')).toBeNull();
    fireEvent.change(sel('Panel held in'), { target: { value: 'grooves' } });
    expect(sel('Panels').value).toBe('flat'); // the defaults go with the choice
    fireEvent.change(sel('Panels'), { target: { value: 'raised' } });
    type('Panel thickness', '5/8');
    type('Bevel width', '2');
    fireEvent.click(screen.getByLabelText('Raise the other face'));
    fireEvent.click(button()!);
    expect(screen.getByText('Framed 1 panel: 4 tenons 1-1/2" long, grooves 3/8" deep, bevels 2" wide leaving 3/16" at the edge.')).toBeTruthy();
    const p = worldParts(s().doc).find((b) => b.name === 'Panel')!;
    expect([p.thickness, p.position[2], p.angleCuts.length]).toEqual([0.625, -0.125, 4]);
    expect(s().past).toHaveLength(1);
  });
  it('a mitered frame: no joints or tenons to choose, said so; a stopped spline in the way refuses and nothing changes', () => {
    const plain = { ...createDocument('Frame'), boards: frameParts() };
    useStore.setState({ doc: plain, selectedIds: FRAME });
    const { unmount } = render(<PanelFrame ids={FRAME} />);
    expect(screen.getByText('Mitered frame, 1 opening')).toBeTruthy();
    expect([screen.queryByLabelText('Joints'), screen.queryByLabelText('Tenon length')]).toEqual([null, null]);
    expect(screen.getByLabelText('Panels')).toBeTruthy();
    fireEvent.click(button()!);
    expect(screen.getByText('Framed 1 panel: grooves 3/8" deep.')).toBeTruthy();
    expect(button()).toBeNull();
    act(() => { s().undo(); });
    expect(button()).toBeTruthy(); // its miters make it a frame still
    unmount();
    const p = splinePlan(plain, FRAME, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null });
    if (typeof p === 'string') throw new Error(p);
    const splined = applySplines(plain, p);
    useStore.setState({ doc: splined, selectedIds: FRAME, past: [] });
    render(<PanelFrame ids={FRAME} />);
    fireEvent.click(button()!);
    expect(screen.getByRole('alert').textContent).toMatch(/^This would run into Left's spline slot/);
    expect(s().doc).toBe(splined);
  });
  it('stub tenons: with grooves only, no Tenon length to type, and said', () => {
    render(<PanelFrame ids={IDS} />);
    const sel = () => screen.getByLabelText('Joints') as HTMLSelectElement;
    expect([sel().value, ...[...sel().options].map((o) => o.text)]).toEqual(['mortise', 'Mortise and tenon', 'Stub tenons in the grooves']);
    type('Tenon length', 'abc');
    expect((button() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(sel(), { target: { value: 'stub' } });
    expect(screen.queryByLabelText('Tenon length')).toBeNull();
    expect((button() as HTMLButtonElement).disabled).toBe(false);
    fireEvent.change(screen.getByLabelText('Panel held in'), { target: { value: 'rabbets' } });
    expect(screen.queryByLabelText('Joints')).toBeNull();
    fireEvent.change(screen.getByLabelText('Panel held in'), { target: { value: 'grooves' } });
    expect(sel().value).toBe('mortise');
    fireEvent.change(sel(), { target: { value: 'stub' } });
    fireEvent.click(button()!);
    expect(screen.getByText('Framed 1 panel: 4 stub tenons 3/8" long, grooves 3/8" deep.')).toBeTruthy();
    expect(mortiseJointsOf(worldParts(s().doc))).toEqual([]);
  });
  it('stops: with rabbets only, mitered until picked, and none said when none', () => {
    render(<PanelFrame ids={IDS} />);
    expect(screen.queryByLabelText('Stops')).toBeNull();
    fireEvent.change(screen.getByLabelText('Panel held in'), { target: { value: 'rabbets' } });
    const sel = screen.getByLabelText('Stops') as HTMLSelectElement;
    expect([sel.value, ...[...sel.options].map((o) => o.text)]).toEqual(['mitered', 'Mitered', 'Square', 'None']);
    fireEvent.change(sel, { target: { value: 'none' } });
    fireEvent.click(button()!);
    expect(screen.getByText('Framed 1 panel: 4 tenons 1-1/2" long, rabbets 3/8" deep.')).toBeTruthy();
    expect(worldParts(s().doc)).toHaveLength(5);
  });
  it('nothing for three of them, and nothing done while exploded', () => {
    const { container } = render(<PanelFrame ids={IDS.slice(1)} />);
    expect(container.innerHTML).toBe('');
    useStore.setState({ explode: 0.5 });
    expect(s().framePanel(IDS, panelFrameDefaults(s().doc.units))).toBeNull();
    expect(s().past).toHaveLength(0);
  });
  it('the panel is the first rail\'s wood in grooves and glass in rabbets, until picked (glass spec G5)', () => {
    const made = () => worldParts(s().doc).find((b) => b.name === 'Panel')!.material;
    const sel = () => screen.getByLabelText('Panel material') as HTMLSelectElement;
    act(() => useStore.setState({ doc: { ...s().doc, boards: parts().map((b) => (b.id === 't' || b.id === 'b' ? { ...b, material: 'oak' } : b)) } }));
    render(<PanelFrame ids={IDS} />);
    expect(sel().value).toBe('oak');
    fireEvent.click(button()!);
    expect(made()).toBe('oak');
    act(() => s().undo());
    fireEvent.change(screen.getByLabelText('Panel held in'), { target: { value: 'rabbets' } });
    expect(sel().value).toBe('glass');
    fireEvent.click(button()!);
    expect(made()).toBe('glass');
    act(() => s().undo());
    fireEvent.change(sel(), { target: { value: 'mdf' } });
    fireEvent.click(button()!);
    expect(made()).toBe('mdf');
  });
  it('a picked material the project no longer has: the first rail\'s', () => {
    expect(s().framePanel(IDS, { ...panelFrameDefaults(s().doc.units), material: 'm-s-gone1' })).toMatchObject({ panels: 1 });
    expect(worldParts(s().doc).find((b) => b.name === 'Panel')!.material).toBe('pine');
  });
});
