import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { Board, HoleRow, RoundTenon, SloydDocument } from '../document/document';
import { ROUND_PIN_TEXT as PT, roundPinRefused } from '../document/tenonText';
import { socketPinFaultText } from '../document/holeText';
import { Properties } from './Properties';

// fu 1099 (d), round pins spec R7: the Pin block on a seated round tenon's row.
const ROW: HoleRow = {
  id: 's', face: 'length', from: 'max', diameter: 1, depth: 1.5, along: 'width', alongFrom: 'min', station: 1,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 1,
};
const T: RoundTenon = { id: 't', end: 'min', diameter: 1, length: 1.25 };
// A hole on the thickness pin's line (length 19.5, width 1): either thickness side's pin meets it.
const BLOCK: HoleRow = { id: 'x', face: 'thickness', from: 'min', diameter: 0.25, depth: 0.25, along: 'length', alongFrom: 'min', station: 19.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 1 };
function open({ x = 18.75, taper, rows = [ROW], tenonPin, select = 'rung', postMaterial = 'pine' }: { x?: number; taper?: number; rows?: HoleRow[]; tenonPin?: Partial<RoundTenon>; select?: string; postMaterial?: string } = {}) {
  const doc: SloydDocument = {
    ...createDocument('Pair'),
    boards: [
      createBoard({ id: 'post', name: 'Post', material: postMaterial, length: 20, width: 2, thickness: 2, position: [0, 0, 0], holes: rows.map((r) => (r.id === 's' && taper ? { ...r, taper } : r)) }),
      createBoard({ id: 'rung', name: 'Rung', length: 10, width: 2, thickness: 2, position: [x, 0, 0], tenons: [{ ...(taper ? { ...T, taper } : T), ...tenonPin }] }),
    ],
  };
  useStore.getState().replaceDocument(doc);
  useStore.getState().selectBoard(select);
  render(<Properties />);
}
const block = () => within(screen.getByRole('group', { name: PT.heading }));
const board = (id: string) => useStore.getState().doc.boards.find((b) => b.id === id) as Board;

describe('the Pin block (spec R7)', () => {
  it('is shown only on a seated tenon', () => {
    open({ x: 30 });
    expect(screen.queryByRole('group', { name: PT.heading })).toBeNull();
  });

  it('None → a diameter writes the defaults on both halves; the joint reads pinned', async () => {
    const user = userEvent.setup();
    open();
    const pin = block().getByLabelText(PT.pin) as HTMLSelectElement;
    expect(pin.value).toBe('');
    await user.selectOptions(pin, block().getByRole('option', { name: '1/4" (suggested)' }));
    expect(board('post').holes[0]).toMatchObject({ pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'width', pinFrom: 'min' });
    expect(board('rung').tenons![0]).toMatchObject({ pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'width' });
    expect(block().getByText('Pinned.')).toBeInTheDocument();
  });

  it('In from the socket\'s face, Draw and Bored from, while pinned; Bored from in the shortest-bore order, in the socket part\'s words', async () => {
    const user = userEvent.setup();
    open();
    await user.selectOptions(block().getByLabelText(PT.pin), '0.25');
    const at = block().getByLabelText(PT.at);
    await user.clear(at); await user.type(at, '3/8{Enter}');
    expect(board('post').holes[0]!.pinAt).toBe(0.375);
    const draw = block().getByLabelText(PT.draw);
    await user.clear(draw); await user.type(draw, '1/16{Enter}');
    expect(board('rung').tenons![0]!.pinAt).toBe(0.3125);
    expect(block().getByText('Drawbored 1/16".')).toBeInTheDocument();
    const from = block().getByLabelText(PT.from) as HTMLSelectElement;
    expect([...from.options].map((o) => o.textContent)).toEqual([
      'Width face — min side, 2" through', 'Width face — max side, 2" through', 'Thickness face — min side, 2" through', 'Thickness face — max side, 2" through',
    ]);
    await user.selectOptions(from, 'thickness max');
    expect(board('post').holes[0]).toMatchObject({ pinAcross: 'thickness', pinFrom: 'max' });
  });

  it('no Draw on a reamed joint', async () => {
    const user = userEvent.setup();
    open({ taper: 6 });
    await user.selectOptions(block().getByLabelText(PT.pin), '0.25');
    expect(block().getByLabelText(PT.at)).toBeInTheDocument();
    expect(block().queryByLabelText(PT.draw)).toBeNull();
  });

  it('a refused side shows the store\'s words under the select; nothing is written', async () => {
    const user = userEvent.setup();
    open({ rows: [ROW, BLOCK] });
    await user.selectOptions(block().getByLabelText(PT.pin), '0.25');
    const before = useStore.getState().doc;
    await user.selectOptions(block().getByLabelText(PT.from), 'thickness min');
    expect(block().getByRole('alert')).toHaveTextContent(roundPinRefused('Post', socketPinFaultText('meets')));
    expect(useStore.getState().doc).toBe(before);
  });

  it('None clears both halves', async () => {
    const user = userEvent.setup();
    open();
    await user.selectOptions(block().getByLabelText(PT.pin), '0.25');
    await user.selectOptions(block().getByLabelText(PT.pin), '');
    expect(board('post').holes[0]!.pinDiameter).toBeUndefined();
    expect(board('rung').tenons![0]!.pinDiameter).toBeUndefined();
  });
});

const TENON_PIN = { pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'width' } as const;
describe('pins the Pin block cannot reach (fu 1110 (d), (e))', () => {
  it('a seated joint pinned on the tenon only shows that pin, and None clears it', async () => {
    const user = userEvent.setup();
    open({ tenonPin: TENON_PIN });
    expect(block().getByText('Pinned on one side only.')).toBeInTheDocument();
    const pin = block().getByLabelText(PT.pin) as HTMLSelectElement;
    expect(pin.value).toBe('0.25');
    await user.selectOptions(pin, '');
    expect(board('rung').tenons![0]!.pinDiameter).toBeUndefined();
  });

  it('an unseated tenon still bored for a pin: Remove pin on its row clears it', async () => {
    const user = userEvent.setup();
    open({ x: 30, tenonPin: TENON_PIN });
    expect(screen.queryByRole('group', { name: PT.heading })).toBeNull();
    await user.click(within(screen.getByRole('group', { name: 'Length min end tenon' })).getByRole('button', { name: PT.remove }));
    expect(board('rung').tenons![0]).toEqual(T);
  });

  it('a refused Remove pin says why (the store judges the whole part)', async () => {
    const user = userEvent.setup();
    open({ x: 30, tenonPin: TENON_PIN });
    useStore.setState({ updateTenon: () => 'refused for a test' });
    await user.click(within(screen.getByRole('group', { name: 'Length min end tenon' })).getByRole('button', { name: PT.remove }));
    expect(screen.getByRole('alert')).toHaveTextContent('refused for a test');
  });

  it('a socket row bored for a pin: Remove pin on its Holes row clears that half', async () => {
    const user = userEvent.setup();
    open({ x: 30, rows: [{ ...ROW, pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'width', pinFrom: 'min' }], select: 'post' });
    await user.click(screen.getByRole('button', { name: PT.remove }));
    expect(board('post').holes[0]).toEqual(ROW);
    expect('pinDiameter' in board('post').holes[0]!).toBe(false);
  });
});

const PINNED_ROW: HoleRow = { ...ROW, pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'width', pinFrom: 'min' };
describe('the peg wood (fu 1108, round pegs spec D4)', () => {
  it('Same as the socketed part, then the solid woods only; a pick is stored on the socket row and survives a size change', async () => {
    const user = userEvent.setup();
    open({ rows: [PINNED_ROW], tenonPin: TENON_PIN });
    const wood = block().getByLabelText(PT.pegWood) as HTMLSelectElement;
    const options = [...wood.options].map((o) => o.textContent);
    expect(options[0]).toBe('Same as the socketed part');
    expect(options).toContain('Walnut');
    expect(options.some((o) => /plywood|mdf/i.test(o ?? ''))).toBe(false);
    await user.selectOptions(wood, 'Walnut');
    expect(board('post').holes[0]!.pegMaterial).toBe('walnut');
    await user.selectOptions(block().getByLabelText(PT.pin) as HTMLSelectElement, '0.375');
    expect(board('post').holes[0]).toMatchObject({ pinDiameter: 0.375, pegMaterial: 'walnut' });
    await user.selectOptions(block().getByLabelText(PT.pegWood) as HTMLSelectElement, '');
    expect('pegMaterial' in board('post').holes[0]!).toBe(false);
  });

  it('a sheet-good socketed part with no pick: the sheet note', () => {
    open({ rows: [PINNED_ROW], tenonPin: TENON_PIN, postMaterial: 'plywood' });
    expect(block().getAllByRole('status').some((e) => /^Plywood is a sheet, not solid wood: pick a solid wood for the pegs\.$/i.test(e.textContent ?? ''))).toBe(true);
  });
});
