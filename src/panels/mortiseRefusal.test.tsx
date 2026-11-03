import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { archCurve, archFields, createBoard, createDocument, defaultProfile, profileOf } from '../document/document';
import type { Board, Mortise } from '../document/document';
import { Properties } from './Properties';
import { mortiseRefusal } from './curveRefusal';
import { loop } from '../document/sweepFixtures';
import { sameProfile } from '../document/profiles';

// fu 735: a curve or profile edit refuses an ADDED mortise fault (the hole twin, inv 53 / 67).
const mortise = (over: Partial<Mortise> = {}): Mortise => ({ id: 'm1', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 15, acrossFrom: 'min', inset: 0.5, long: 2, short: 0.25, depth: 0.25, ...over });
const leg = (over: Partial<Board> = {}) => createBoard({ id: 'a', name: 'Apron', length: 30, width: 5, thickness: 0.75, mortises: [mortise()], ...over } as Partial<Board>);
const arch = { id: 'c1', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 24, rise: 1.25 }) };

describe('mortiseRefusal (fu 735)', () => {
  it('an arch whose waste reaches the mortise mouth refuses, naming the arch and the mortise', () => {
    const b = leg();
    expect(mortiseRefusal(b, { ...b, curves: [arch] })).toBe('Puts mortise 1 into the arch — move it first.');
  });
  it('a mortise the stored curve already faults is KEPT: a further curve is not refused', () => {
    const b = leg({ curves: [arch] });
    const more = { ...arch, id: 'c2' };
    expect(mortiseRefusal(b, { ...b, curves: [arch, more] })).toBeNull();
  });
  it('a roundover on the mortised face edge reaching the mouth refuses by its own word', () => {
    const b = leg({ mortises: [mortise({ from: 'max', acrossFrom: 'max', inset: 0.125 })] });
    const after = { ...b, profiles: [{ id: 'p1', ...profileOf(defaultProfile(b, 'roundover'))! }] } as Board;
    expect(mortiseRefusal(b, after)).toBe('Puts mortise 1 into the roundover — move it first.');
  });
  it('an unrelated edit is not refused', () => {
    const b = leg({ mortises: [mortise({ station: 29.5 })] });
    expect(mortiseRefusal(b, b)).toBeNull();
  });
});

describe('the Curves preset list withholds a preset adding a mortise fault', () => {
  it('Arch is withheld over a mortise its waste would reach', async () => {
    const user = userEvent.setup();
    const b = leg();
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
    useStore.getState().selectBoard(b.id);
    render(<Properties />);
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    expect(screen.queryByRole('button', { name: 'Arch' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Rounded corner' })).toBeInTheDocument();
  });
});

const openBoard = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const stored = () => useStore.getState().doc.boards[0] as Board;
const typeInto = async (user: ReturnType<typeof userEvent.setup>, label: string, text: string) => {
  const el = screen.getByLabelText(label);
  await user.clear(el); await user.type(el, `${text}{Enter}`);
};

describe('row edits and the Profiles presets refuse an added mortise fault (fu 735, panel wiring)', () => {
  it('a Curves row edit that would cut into a mortise shows the sentence and stores nothing', async () => {
    const user = userEvent.setup();
    openBoard(leg({ mortises: [mortise({ inset: 2 })] }));         // clear of the preset arch's 1-1/4" rise
    await user.click(screen.getByRole('button', { name: '+ Add curve' }));
    await user.click(screen.getByRole('button', { name: 'Arch' }));
    expect(archFields(stored().curves[0]!)!.rise).toBe(1.25);
    await typeInto(user, 'Rise', '2.5');
    expect(archFields(stored().curves[0]!)!.rise).toBe(1.25);
    expect(screen.getByRole('alert')).toHaveTextContent('Puts mortise 1 into the arch — move it first.');
  });

  const top = () => createBoard({ id: 'top', name: 'Top', length: 36, width: 20, thickness: 0.75,
    mortises: [mortise({ from: 'max', acrossFrom: 'max', inset: 0.45, station: 18 })] } as Partial<Board>);   // clear of the 1/4" roundover, inside the 3/8" cove

  it('a Profiles row edit that would cut into a mortise shows the sentence and stores nothing', async () => {
    const user = userEvent.setup();
    openBoard(top());
    await user.click(screen.getByRole('button', { name: '+ Add profile' }));
    await user.click(screen.getByRole('button', { name: 'Roundover' }));
    const before = stored().profiles[0]!;
    await user.selectOptions(screen.getByLabelText('Profile'), 'cove');
    expect(stored().profiles[0]).toEqual(before);
    expect(screen.getByRole('alert')).toHaveTextContent('Puts mortise 1 into the cove — move it first.');
  });

  it('a Profiles preset whose default edge would fault a mortise is not placed there', async () => {
    const user = userEvent.setup();
    const b = createBoard({ id: 'top', name: 'Top', length: 36, width: 20, thickness: 0.75,
      mortises: [mortise({ from: 'max', acrossFrom: 'max', inset: 0.125, station: 18 })] } as Partial<Board>);   // under the default roundover
    openBoard(b);
    await user.click(screen.getByRole('button', { name: '+ Add profile' }));
    await user.click(screen.getByRole('button', { name: 'Roundover' }));
    expect(stored().profiles).toHaveLength(1);
    expect(sameProfile(stored().profiles[0]!, profileOf(defaultProfile(b, 'roundover'))!)).toBe(false);
  });

  it('a SWEPT Profiles row edit that would cut into a mortise shows the sentence and stores nothing', async () => {
    const user = userEvent.setup();
    openBoard(createBoard({ id: 'top', name: 'Top', length: 30, width: 10, thickness: 0.75, profiles: [loop('w1')],
      mortises: [mortise({ from: 'max', acrossFrom: 'max', inset: 0.45, station: 15 })] } as Partial<Board>));   // clear of the 1/4" band, inside 3/8"
    const row = screen.getByRole('button', { name: /^Remove profile \(/ }).closest('.cut') as HTMLElement;
    const radius = within(row).getByLabelText('Radius');
    await user.clear(radius); await user.type(radius, '3/8{Enter}');
    expect(stored().profiles[0]!.size).toBe(0.25);
    expect(within(row).getByRole('alert')).toHaveTextContent('Puts mortise 1 into the roundover — move it first.');
  });
});
