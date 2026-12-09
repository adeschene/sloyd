import { act, fireEvent, render, screen } from '@testing-library/react';
import { useStore } from '../store/store';
import { createBoard, createDocument, worldParts } from '../document/document';
import type { SloydDocument } from '../document/document';
import { AlignSection } from './AlignSection';
import { EditLock } from './EditLock';

/** Align spec §6: the Align section of the multi-selection panel. */
const B = (id: string, name: string, x: number, y: number) => createBoard({ id, name, length: 10, width: 2, thickness: 1, position: [x, y, 0] });
const load = (boards: ReturnType<typeof B>[], selected: string[]) => act(() => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards } as SloydDocument);
  useStore.setState({ selectedIds: selected });
});
const pos = (id: string) => worldParts(useStore.getState().doc).find((b) => b.id === id)!.position;
const view = () => render(<EditLock><AlignSection /></EditLock>);

describe('AlignSection', () => {
  it('two selected: the heading, the anchor note, nine align buttons, no Space evenly', () => {
    load([B('a', 'Left side', 0, 0), B('b', 'Shelf', 3, 4)], ['a', 'b']);
    view();
    expect(screen.getByRole('heading', { name: 'Align' })).toBeInTheDocument();
    expect(screen.getByText('to Left side (selected first)')).toBeInTheDocument();
    for (const n of ['Align left (X)', 'Align centre (X)', 'Align right (X)', 'Align bottom (Y)', 'Align middle (Y)', 'Align top (Y)', 'Align back (Z)', 'Align centre (Z)', 'Align front (Z)']) {
      expect(screen.getByRole('button', { name: n })).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: 'Space evenly along X' })).toBeNull();
  });

  it('the anchor is the first selected, and a click moves the others', () => {
    load([B('a', 'A', 0, 0), B('b', 'B', 3, 4)], ['b', 'a']);
    view();
    expect(screen.getByText('to B (selected first)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Align top (Y)' }));
    expect(pos('a')).toEqual([0, 4, 0]);
    expect(pos('b')).toEqual([3, 4, 0]);
  });

  it('three selected: Space evenly; a refusal shows, and a new selection clears it', () => {
    const tall = createBoard({ id: 'x', name: 'X', length: 10, width: 2, thickness: 20, position: [0, 1, 0] });
    load([B('a', 'A', 0, 0), tall, B('c', 'C', 0, 5)], ['a', 'x', 'c']);
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Space evenly along Y' }));
    expect(screen.getByRole('status')).toHaveTextContent("These parts don't fit between A and C along Y.");
    act(() => useStore.setState({ selectedIds: ['a', 'c', 'x'] }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('disabled while exploded', () => {
    load([B('a', 'A', 0, 0), B('b', 'B', 3, 4)], ['a', 'b']);
    act(() => useStore.getState().setExplode(0.5));
    view();
    expect(screen.getByRole('button', { name: 'Align left (X)' })).toBeDisabled();
    act(() => useStore.getState().setExplode(0));
  });

  it('fu 535: Equal centres with three or more; a click spaces the centres; a refusal shows its sentence', () => {
    load([B('a', 'A', 0, 0), B('b', 'B', 0, 5), B('c', 'C', 0, 9)], ['a', 'b', 'c']);
    view();
    expect(screen.getByText('Equal centres')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Space centres evenly along Y' }));
    // Y centres 0.5, 5.5, 9.5: B's centre to 5, its y to 4.5.
    expect(pos('b')[1]).toBe(4.5);
  });

  it('fu 535: no Equal centres row with two selected', () => {
    load([B('a', 'A', 0, 0), B('b', 'B', 0, 5)], ['a', 'b']);
    view();
    expect(screen.queryByRole('button', { name: 'Space centres evenly along X' })).toBeNull();
  });

  it('fu 535: the overlap refusal is shown', () => {
    const W = (id: string, x: number, length: number) => createBoard({ id, name: id.toUpperCase(), length, width: 2, thickness: 1, position: [x, 0, 0] });
    load([W('a', 0, 2), W('b', 1.5, 13), W('c', 12, 2)], ['a', 'b', 'c']);
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Space centres evenly along X' }));
    expect(screen.getByRole('status')).toHaveTextContent('These parts would overlap with equal centres along X.');
  });

  it('fu 534: Floor disables X and Z and moves every part to Y 0; the note says every part moves', () => {
    load([B('a', 'A', 0, 2), B('b', 'B', 3, 4)], ['a', 'b']);
    view();
    fireEvent.change(screen.getByRole('combobox', { name: 'Align to' }), { target: { value: 'floor' } });
    expect(screen.getByText('every selected part moves')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Align left (X)' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Align back (Z)' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Align bottom (Y)' }));
    expect([pos('a')[1], pos('b')[1]]).toEqual([0, 0]);
  });

  it('fu 534: a typed value; a guide line offered by its fixed coordinates, its own axis disabled; an oblique line not offered', () => {
    act(() => {
      useStore.getState().replaceDocument({ ...createDocument('T'), boards: [B('a', 'A', 0, 2), B('b', 'B', 3, 4)],
        guides: [{ id: 'l', at: [0, 1, 6], axis: 'x' }, { id: 'r', at: [0, 0, 0], to: [1, 2, 3] }] } as SloydDocument);
      useStore.setState({ selectedIds: ['a', 'b'] });
    });
    view();
    const select = screen.getByRole('combobox', { name: 'Align to' });
    expect([...(select as HTMLSelectElement).options].map((o) => o.text)).toEqual(['Selected first', 'Floor', 'A value', 'Line along X at Y 1", Z 6"']);
    fireEvent.change(select, { target: { value: 'g:l' } });
    expect(screen.getByRole('button', { name: 'Align left (X)' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Align top (Y)' }));
    expect([pos('a')[1], pos('b')[1]]).toEqual([0, 0]); // thickness 1: tops to Y 1
    fireEvent.change(select, { target: { value: 'value' } });
    const field = screen.getByLabelText('Coordinate');
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: '-2 1/2' } });
    fireEvent.blur(field);
    fireEvent.click(screen.getByRole('button', { name: 'Align left (X)' }));
    expect([pos('a')[0], pos('b')[0]]).toEqual([-2.5, -2.5]);
  });

  it('fu 536: Space at a typed pitch: Along disabled at 0, a typed pitch places the parts; two parts are enough', () => {
    load([B('a', 'A', 0, 0), B('b', 'B', 0, 5)], ['a', 'b']);
    view();
    expect(screen.getByText('the lowest part along the axis stays')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Spacing kind' }), { target: { value: 'pitch' } });
    expect(screen.getByRole('button', { name: 'Space at the typed pitch along Y' })).toBeDisabled();
    const field = screen.getByLabelText('Spacing');
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: '3 1/4' } });
    fireEvent.blur(field);
    fireEvent.click(screen.getByRole('button', { name: 'Space at the typed pitch along Y' }));
    // Y centres 0.5 and 5.5: B's centre to 3.75, its y to 3.25.
    expect(pos('b')[1]).toBe(3.25);
  });

  it('fu 536: the default gap 0 butts them', () => {
    load([B('a', 'A', 0, 0), B('b', 'B', 0, 5)], ['a', 'b']);
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Space at the typed gap along Y' }));
    expect(pos('b')[1]).toBe(1);
  });
});

