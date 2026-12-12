import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FalseFront } from './FalseFront';
import { Properties } from './Properties';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { worldParts } from '../document/tree';
import type { SloydDocument } from '../document/types';

// fu 641: the False front section. Collapsed by default (ruling: the gate passes every outer panel of a box).
const s = () => useStore.getState();
const drawer = (): SloydDocument => {
  const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: 6, thickness: 0.75, position: [0.5, 1, z] });
  const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 17.5, width: 6, thickness: 0.5, position: [x, 1, 0] });
  return { ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', 16.75), side('l', 'Side left', 0), side('r', 'Side right', 12.5)] };
};
const setup = (doc: SloydDocument = drawer()) => useStore.setState({ doc, selectedIds: ['f'], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const toggle = () => screen.getByRole('button', { name: /^False front/ });
const field = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;
const type = (name: string, v: string) => { fireEvent.change(field(name), { target: { value: v } }); fireEvent.blur(field(name)); };
const addBtn = () => screen.getByRole('button', { name: 'Add false front' });

afterEach(cleanup);

describe('False front section (fu 641)', () => {
  it('shows collapsed for a false-front face, and nothing for a part that is not one', () => {
    setup();
    const { unmount } = render(<FalseFront id="f" />);
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Add false front' })).toBeNull();
    unmount();
    setup({ ...createDocument('Lone'), boards: [createBoard({ id: 'p', posture: 'on-edge' })] });
    const { container } = render(<FalseFront id="p" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('Properties shows it for one selected front, and not for two selected parts (the mount)', () => {
    setup();
    const { unmount } = render(<Properties />);
    expect(toggle()).toBeInTheDocument();
    unmount();
    useStore.setState({ selectedIds: ['f', 'b'] });
    render(<Properties />);
    expect(screen.queryByRole('button', { name: /^False front/ })).toBeNull();
  });

  it('opens on the defaults: 1/2", 1/2", 3/4", Screw it on (4 screws) ticked', () => {
    setup();
    render(<FalseFront id="f" />);
    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(field('Overlap at the sides').value).toBe('1/2"');
    expect(field('Overlap at top and bottom').value).toBe('1/2"');
    expect(field('Thickness').value).toBe('3/4"');
    expect(screen.getByRole('checkbox', { name: 'Screw it on (4 screws)' })).toBeChecked();
  });

  it('Add false front adds it and selects it', () => {
    setup();
    render(<FalseFront id="f" />);
    fireEvent.click(toggle());
    fireEvent.click(addBtn());
    const ff = worldParts(s().doc).find((b) => b.name === 'False front')!;
    expect(ff).toBeDefined();
    expect(s().selectedIds).toEqual([ff.id]);
  });

  it('a refusal shows as an alert, cleared by a field change', () => {
    const doc = drawer();
    const rail = createBoard({ id: 'rail', name: 'Rail', posture: 'on-edge', rotation: 0, length: 20, width: 1, thickness: 0.75, position: [-3, 7.25, -0.6] });
    setup({ ...doc, boards: [...doc.boards, rail] });
    render(<FalseFront id="f" />);
    fireEvent.click(toggle());
    fireEvent.click(addBtn());
    expect(screen.getByRole('alert')).toHaveTextContent('The false front would overlap Rail.');
    type('Overlap at top and bottom', '0');
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(addBtn());
    expect(worldParts(s().doc).some((b) => b.name === 'False front')).toBe(true);
  });

  it('unticked, the false front adds with no screws', () => {
    setup();
    render(<FalseFront id="f" />);
    fireEvent.click(toggle());
    fireEvent.click(screen.getByRole('checkbox', { name: 'Screw it on (4 screws)' }));
    fireEvent.click(addBtn());
    expect(worldParts(s().doc).find((b) => b.id === 'f')!.holes).toHaveLength(0);
  });

  it('a metric typing in an imperial project: 12mm past the sides', () => {
    setup();
    render(<FalseFront id="f" />);
    fireEvent.click(toggle());
    type('Overlap at the sides', '12mm');
    fireEvent.click(addBtn());
    const ff = worldParts(s().doc).find((b) => b.name === 'False front')!;
    expect(ff.length).toBeCloseTo(13 + 2 * 12 / 25.4, 9);
  });
});
