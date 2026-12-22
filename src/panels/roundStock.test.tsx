import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument, profileFromFields, worldParts } from '../document/document';
import type { Board } from '../document/document';
import { roundStock } from '../document/roundStock';
import { stretcherOf } from '../document/stretchers';
import { Properties } from './Properties';

const s = () => useStore.getState();
const part = () => s().doc.boards[0] as Board;
const open = (o: Partial<Board> = {}) => {
  s().replaceDocument({ ...createDocument('T'), boards: [createBoard({ id: 'r', name: 'Rung', length: 14, width: 1, thickness: 1, ...o })] });
  s().selectBoard('r');
  render(<Properties />);
};
const turn = () => screen.queryByRole('button', { name: 'Turn it round' });

describe('round stock in Properties (fu 477, R2 and R5)', () => {
  it('turns square stock, shows one row, sets the diameter, squares again', async () => {
    const user = userEvent.setup();
    open();
    await user.click(turn()!);
    expect(roundStock(part())).toBe(1);
    expect(screen.getByText('Round, 1" diameter')).toBeInTheDocument();
    expect(screen.queryByText('Roundover')).toBeNull();
    expect(turn()).toBeNull();
    const d = screen.getByLabelText('Diameter');
    await user.clear(d); await user.type(d, '1 1/4{Enter}');
    expect(roundStock(part())).toBe(1.25);
    await user.click(screen.getByRole('button', { name: 'Square it again' }));
    expect(part().profiles).toEqual([]);
    expect(turn()).not.toBeNull();
  });
  it('keeps an end profile as its own row beside the round', async () => {
    const user = userEvent.setup();
    open({ profiles: [{ id: 'e', ...profileFromFields({ through: 'width', uFrom: 'max', vFrom: 'max', kind: 'roundover', facing: 'v', size: 0.1 }) }] });
    await user.click(turn()!);
    expect(screen.getAllByText('Roundover', { selector: '.cut-label' })).toHaveLength(1);
  });
  it('is not offered on a part that is not square in section, or where a hole is in the way', () => {
    open({ width: 1.5 });
    expect(turn()).toBeNull();
    act(() => s().replaceDocument({ ...createDocument('T'), boards: [createBoard({ id: 'q', name: 'Q', length: 14, width: 1, thickness: 1, holes: [{ id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min', station: 7, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.2 }] })] }));
    act(() => s().selectBoard('q'));
    expect(turn()).toBeNull();
  });
  it('Add stretcher adds a round rung when Rung says so, a square one otherwise', async () => {
    const user = userEvent.setup();
    const leg = (id: string, x: number) => createBoard({ id, name: id, posture: 'upright', length: 28, width: 1.75, thickness: 1.75, position: [x, 0, 0] });
    s().replaceDocument({ ...createDocument('T'), boards: [leg('A', 0), leg('B', 30)] });
    s().selectBoard('A'); s().toggleSelected('B');
    render(<Properties />);
    expect((screen.getByLabelText('Rung') as HTMLSelectElement).value).toBe('square');
    await user.selectOptions(screen.getByLabelText('Rung'), 'Round');
    await user.click(screen.getByRole('button', { name: 'Add stretcher' }));
    const rung = worldParts(s().doc).find((b) => b.name === 'Stretcher')!;
    expect(roundStock(rung)).toBe(rung.width);
    expect(stretcherOf(worldParts(s().doc), rung)).toMatchObject({ seated: true });
  });
});
