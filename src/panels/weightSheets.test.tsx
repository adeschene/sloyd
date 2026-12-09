import { act, render, screen, within } from '@testing-library/react';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { CutList } from './CutList';
import { PlansSheet } from './PlansSheet';
import type { CustomMaterial, SloydDocument } from '../document/types';

/** fu 524: the piece's weight on the Plans sheet, and each Buying entry's weight in the finished piece. */
const ash: CustomMaterial = { id: 'm-s-ash00001', label: 'Ash', color: '#c0a080', kind: 'solid' };
// 24 × 12 × 1 oak = 288 in³ at 44 lb/ft³ = 7.33 lb; the ash leg has no density.
const table = (o: { metric?: boolean; ash?: boolean } = {}): SloydDocument => ({
  ...createDocument('Table'),
  ...(o.metric ? { units: { display: 'metric-mm' as const, precision: 16 } } : {}),
  materials: o.ash ? [ash] : [],
  boards: [
    createBoard({ id: 't', name: 'Top', material: 'oak', length: 24, width: 12, thickness: 1 }),
    ...(o.ash ? [createBoard({ id: 'l', name: 'Leg', material: ash.id, length: 12, width: 2, thickness: 2, position: [0, -12, 0] })] : []),
  ],
});
const buyingNote = (label: string) => {
  const entry = within(screen.getByRole('region', { name: 'Buying' })).getByRole('heading', { name: label }).parentElement!;
  return entry.querySelector('.cutlist-buying-weight')?.textContent ?? null;
};

describe('weight on the Plans sheet and in Buying (fu 524)', () => {
  it('imperial: Plans prints the cut list\'s own line; the entry says what its wood weighs in the piece', () => {
    act(() => useStore.getState().replaceDocument(table()));
    const plans = render(<PlansSheet onClose={() => {}} />);
    expect(plans.container.querySelector('.plans-weight')!.textContent).toBe('Weight: about 7.3 lb');
    plans.unmount();
    const cut = render(<CutList onClose={() => {}} />);
    expect(cut.container.querySelector('.cutlist-weight-total')!.textContent).toBe('Weight: about 7.3 lb');
    expect(buyingNote('Oak')).toBe('In the finished piece: about 7.3 lb.');
  });

  it('metric: in kg', () => {
    act(() => useStore.getState().replaceDocument(table({ metric: true })));
    const plans = render(<PlansSheet onClose={() => {}} />);
    expect(plans.container.querySelector('.plans-weight')!.textContent).toBe('Weight: about 3.3 kg');
    plans.unmount();
    render(<CutList onClose={() => {}} />);
    expect(buyingNote('Oak')).toBe('In the finished piece: about 3.3 kg.');
  });

  it('a material with no density: Plans says the total is partial and names it; its entry says not known', () => {
    act(() => useStore.getState().replaceDocument(table({ ash: true })));
    const plans = render(<PlansSheet onClose={() => {}} />);
    expect(plans.container.querySelector('.plans-weight')!.textContent).toBe('Weight: about 7.3 lb, not counting Ash (no density)');
    plans.unmount();
    render(<CutList onClose={() => {}} />);
    expect(buyingNote('Oak')).toBe('In the finished piece: about 7.3 lb.');
    expect(buyingNote('Ash')).toBe('In the finished piece: weight not known (no density).');
  });

  it('an empty sheet prints no weight', () => {
    act(() => useStore.getState().replaceDocument(createDocument('Empty')));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    expect(container.querySelector('.plans-weight')).toBeNull();
  });
});
