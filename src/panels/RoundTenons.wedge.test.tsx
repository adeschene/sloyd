import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board } from '../document/document';
import { Properties } from './Properties';

// fu 1099 (b), wedged round tenons spec §9: a round tenon's Wedges select, its kerf fields, the spread, wood and fat end.
const leg = (over: Partial<Board> = {}) => createBoard({ id: 'L', name: 'Leg', length: 20, width: 2, thickness: 2, ...over });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const part = () => useStore.getState().doc.boards[0] as Board;
const row = () => within(screen.getByRole('group', { name: 'Length max end tenon' }));
afterEach(() => act(() => useStore.getState().setExplode(0)));

describe('the Round tenons row: a wedge (fu 1099 (b))', () => {
  const T = { id: 't', end: 'max' as const, diameter: 1, length: 2, depth: 0.75 };
  it('Wedges 1 adds the defaults (3/4 of the length to the grid, 1/16" kerf, the width unseated); None clears every key', async () => {
    const user = userEvent.setup();
    open(leg({ tenons: [T] }));
    expect(row().queryByLabelText('Wedge spreads along')).toBeNull();
    await user.selectOptions(row().getByLabelText('Tenon wedges'), '1');
    expect(part().tenons).toEqual([{ ...T, wedges: 1, wedgeDepth: 1.5, wedgeKerf: 1 / 16, wedgeSpread: 'width' }]);
    const spread = row().getByLabelText('Wedge spreads along') as HTMLSelectElement;
    expect([...spread.options].map((o) => o.text)).toEqual(['The width', 'The thickness']);
    await user.selectOptions(spread, 'thickness');
    expect(part().tenons![0]!.wedgeSpread).toBe('thickness');
    expect(Array.from((row().getByLabelText('Wedge wood') as HTMLSelectElement).options).map((o) => o.value)).not.toContain('glass');
    await user.selectOptions(row().getByLabelText('Wedge wood'), 'walnut');
    expect(part().tenons![0]!.wedgeMaterial).toBe('walnut');
    await user.selectOptions(row().getByLabelText('Tenon wedges'), '0');
    expect(part().tenons).toEqual([T]);
  });
  it('a kerf deeper than the tenon is refused with the approved words, nothing changed', async () => {
    const user = userEvent.setup();
    const t = { ...T, wedges: 1 as const, wedgeDepth: 1, wedgeKerf: 1 / 16, wedgeSpread: 'width' as const };
    open(leg({ tenons: [t] }));
    const f = row().getByLabelText('Tenon kerf depth');
    await user.clear(f);
    await user.type(f, '3{Enter}');
    expect(screen.getByText("The wedge kerf doesn't fit: make it shallower than the tenon and narrower than its tip.")).toBeInTheDocument();
    expect(part().tenons).toEqual([t]);
  });
  it('a diameter edit keeps the wedge and the typed depth', async () => {
    const user = userEvent.setup();
    const t = { ...T, wedges: 1 as const, wedgeDepth: 1, wedgeKerf: 1 / 16, wedgeSpread: 'width' as const };
    open(leg({ tenons: [t] }));
    const f = row().getByLabelText('Diameter');
    await user.clear(f);
    await user.type(f, '7/8{Enter}');
    expect(part().tenons).toEqual([{ ...t, diameter: 0.875 }]);
  });
});
