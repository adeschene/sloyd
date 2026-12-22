import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { assemblyDoc } from '../document/treeFixtures';
import type { PlacedDimension, SloydDocument } from '../document/types';
import { DimensionsList } from './DimensionsList';
import { Properties } from './Properties';

const st = () => useStore.getState();
const F0 = { length: 0, width: 0, thickness: 0 } as const;

/** Origin to the min corner of a flat part at y = 29: a Y dimension of exactly 29 in, computed by hand. */
function docWith(dims: PlacedDimension[], extra: Partial<SloydDocument> = {}): SloydDocument {
  const top = createBoard({ id: 'r1', name: 'Top', position: [0, 29, 0] });
  return { ...createDocument('Test'), boards: [top], dimensions: dims, ...extra };
}
const toTop: PlacedDimension = { id: 'd1', a: { at: [0, 0, 0] }, b: { part: 'r1', frac: F0 }, axis: 'y' };

beforeEach(() => st().replaceDocument(docWith([toTop])));

describe('DimensionsList (placed-dimensions spec §5)', () => {
  it('prints axis, value and what it spans', () => {
    render(<DimensionsList />);
    expect(screen.getByRole('listitem')).toHaveTextContent('Y 29" a point to Top');
  });

  it('names a nested part by its display path', () => {
    const doc = assemblyDoc();
    st().replaceDocument({ ...doc, dimensions: [{ id: 'd1', a: { at: [0, 0, 0] }, b: { part: 'i1/b1', frac: F0 }, axis: 'x' }] });
    render(<DimensionsList />);
    expect(screen.getByRole('listitem')).toHaveTextContent('a point to Drawer › Side');
  });

  it('says (part deleted) for a detached row, which still deletes', async () => {
    st().replaceDocument(docWith([{ ...toTop, b: { part: 'gone', frac: F0 } }]));
    render(<DimensionsList />);
    expect(screen.getByRole('listitem')).toHaveTextContent('Y a point to a deleted part (part deleted)');
    await userEvent.click(screen.getByRole('button', { name: /^Delete dimension/ }));
    expect(st().doc.dimensions).toHaveLength(0);
  });

  it('says (hidden) when an anchor part is hidden', () => {
    render(<DimensionsList />);
    expect(screen.getByRole('listitem')).not.toHaveTextContent('(hidden)');
    act(() => st().setHidden('r1', true));
    expect(screen.getByRole('listitem')).toHaveTextContent('(hidden)');
  });

  it('an angle: its value, then its part, or both sides and the corner; and why it is not drawn (fu 1204)', () => {
    const c = (n: 0 | 1, w: 0 | 1) => ({ part: 'r1', frac: { length: n, width: w, thickness: 0 as const } });
    const one = { id: 'g', axis: 'angle' as const, apex: c(0, 0), a: c(1, 0), b: c(0, 1) };
    st().replaceDocument(docWith([one, { ...one, id: 'h', apex: { at: [0, 29, 0] } }, { ...one, id: 'i', b: c(1, 0) }, { ...one, id: 'j', apex: { ...c(0, 0), part: 'gone' } }]));
    render(<DimensionsList />);
    const rows = screen.getAllByRole('listitem').map((x) => x.textContent!.replace('✕', '').trim());
    expect(rows).toEqual(['Angle 90° Top', 'Angle 90° Top to Top, corner on a point', 'Angle Top (its points are in one line)', 'Angle Top to Top, corner on a deleted part (part deleted)']);
    act(() => st().setHidden('r1', true));
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Angle 90° Top (hidden)');
  });

  it('its text selects it and lets it go (fu 618)', async () => {
    render(<DimensionsList />);
    const text = screen.getByRole('button', { name: 'Y 29" a point to Top' });
    expect(text).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(text);
    expect(st().selectedDimension).toBe('d1');
    expect(text).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('listitem')).toHaveClass('selected');
    await userEvent.click(text);
    expect(st().selectedDimension).toBeNull();
  });

  it('one that is not drawn cannot be selected (fu 618)', () => {
    render(<DimensionsList />);
    act(() => st().setHidden('r1', true));
    expect(screen.getByRole('button', { name: /^Y 29"/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Delete dimension/ })).toBeEnabled();
  });

  it('hover sets hoveredDimension and leaving clears it', async () => {
    render(<DimensionsList />);
    const row = screen.getByRole('listitem');
    await userEvent.hover(row);
    expect(st().hoveredDimension).toBe('d1');
    await userEvent.unhover(row);
    expect(st().hoveredDimension).toBeNull();
  });

  it('delete removes the dimension in one undo entry', async () => {
    render(<DimensionsList />);
    await userEvent.click(within(screen.getByRole('listitem')).getByRole('button', { name: /^Delete dimension/ }));
    expect(st().doc.dimensions).toHaveLength(0);
    act(() => st().undo());
    expect(st().doc.dimensions).toHaveLength(1);
  });

  it('the selected row offers the sheet row it asks for, and puts back a line dragged off its points (fu 616)', async () => {
    render(<DimensionsList />);
    act(() => st().selectDimension('d1'));
    const pick = screen.getByRole('combobox', { name: 'Row on the sheet' });
    expect(within(pick).getAllByRole('option').map((o) => o.textContent)).toEqual(['Row: Auto', 'Row 1', 'Row 2', 'Row 3', 'Row 4', 'Row 5', 'Row 6']);
    expect(pick).toHaveValue('');
    await userEvent.selectOptions(pick, 'Row 2');
    expect(st().doc.dimensions[0]!.row).toBe(1);
    await userEvent.selectOptions(pick, 'Row: Auto');
    expect('row' in st().doc.dimensions[0]!).toBe(false);
    expect(screen.queryByRole('button', { name: 'Put back' })).toBeNull();
    act(() => st().setDimensionOffset('d1', [3, 0, 0]));
    await userEvent.click(screen.getByRole('button', { name: 'Put back' }));
    expect(st().doc.dimensions[0]).toEqual(toTop);
  });

  it('Properties says a selected length can be dragged, and an angle only that Delete removes it (fu 616)', () => {
    const c = (n: 0 | 1, w: 0 | 1) => ({ part: 'r1', frac: { length: n, width: w, thickness: 0 as const } });
    st().replaceDocument(docWith([toTop, { id: 'g', axis: 'angle', apex: c(0, 0), a: c(1, 0), b: c(0, 1) }]));
    render(<Properties />);
    act(() => st().selectDimension('d1'));
    expect(screen.getByText(/dimension selected/)).toHaveTextContent('1 dimension selected — drag it to move its line. Delete removes it.');
    act(() => st().selectDimension('g'));
    expect(screen.getByText(/dimension selected/)).toHaveTextContent('1 dimension selected — Delete removes it.');
  });

  it('the selected row offers the views it can print in; a pick is one undo entry, the default no key (fu 615)', async () => {
    render(<DimensionsList />);
    expect(screen.queryByRole('combobox')).toBeNull();
    act(() => st().selectDimension('d1'));
    const pick = screen.getByRole('combobox', { name: 'View it prints in' });
    expect(pick).toHaveValue('front');
    expect(within(pick).getAllByRole('option').map((o) => o.textContent)).toEqual(['Front', 'Side']);
    const before = st().past.length;
    await userEvent.selectOptions(pick, 'Side');
    expect(st().doc.dimensions[0]!.view).toBe('side');
    expect(st().past.length).toBe(before + 1);
    expect(st().selectedDimension).toBe('d1');
    await userEvent.selectOptions(pick, 'Front');
    expect('view' in st().doc.dimensions[0]!).toBe(false);
    act(() => { st().setDimensionView('d1', 'top'); st().setDimensionView('d1', 'front'); st().setDimensionView('no', 'front'); });
    expect(st().past.length).toBe(before + 2);
  });

  it('a straight one reads Straight, and offers no view when it reads true in one only (fu 617)', () => {
    st().replaceDocument(docWith([{ id: 'd1', a: { at: [0, 0, 0] }, b: { at: [3, 4, 0] }, axis: 'aligned' }]));
    render(<DimensionsList />);
    act(() => st().selectDimension('d1'));
    expect(screen.getByRole('listitem')).toHaveTextContent('Straight 5" a point to a point');
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});
