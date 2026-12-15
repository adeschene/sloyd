import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { worldParts } from '../document/tree';
import { stoolDocument } from '../document/stoolFixture';
import { builtTenons } from '../document/roundTenons';
import { Properties } from './Properties';

// fu 449 (tapered sockets spec §7, §8): Bore leg sockets' Taper field.
const openSeat = (doc = stoolDocument()) => {
  useStore.getState().replaceDocument(doc);
  useStore.getState().selectBoard(worldParts(useStore.getState().doc).find((b) => b.name === 'Seat')!.id);
  render(<Properties />);
};
const seat = () => worldParts(useStore.getState().doc).find((b) => b.name === 'Seat')!;
/** The form's Taper is the section's LAST (a reamed row shows its own above). */
const taperField = () => screen.getAllByLabelText('Taper').at(-1)!;
afterEach(cleanup);

describe('Bore leg sockets: Taper (fu 449)', () => {
  it('6: the sockets reamed from the underside, the legs tenoned to the cone; the diameter\'s label names the underside', async () => {
    const user = userEvent.setup();
    openSeat();
    expect(taperField()).toHaveValue('0.0°');
    await user.clear(taperField()); await user.type(taperField(), '6{Enter}');
    expect(screen.getByLabelText('Socket diameter (at the underside)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    expect(seat().holes).toHaveLength(4);
    expect(seat().holes.every((r) => r.taper === 6 && r.from === 'min' && r.diameter === 1)).toBe(true);
    for (const leg of worldParts(useStore.getState().doc).filter((b) => b.name !== 'Seat')) expect(builtTenons(leg)[0]!.taper).toBe(6);
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('the field starts from the sockets already reamed', async () => {
    const user = userEvent.setup();
    openSeat();
    await user.clear(taperField()); await user.type(taperField(), '6{Enter}');
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    const doc = useStore.getState().doc;
    cleanup();
    openSeat(doc);
    expect(taperField()).toHaveValue('6.0°');
    expect(screen.getByLabelText('Socket diameter (at the underside)')).toBeInTheDocument();
  });
  it('25 is refused with the bound\'s words', async () => {
    const user = userEvent.setup();
    openSeat();
    await user.clear(taperField()); await user.type(taperField(), '25{Enter}');
    expect(screen.getByText('A taper must be between 0° and 20°.')).toBeInTheDocument();
    expect(screen.getByLabelText('Socket diameter')).toBeInTheDocument();
  });
});
