import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createDocument } from '../document/document';
import { Properties } from './Properties';

/**
 * Code review R14 (reader B): Copy in a row's Apply closed the form whatever the store did. Past a size limit `copyInRow`
 * declines (the banner says why, R7) and returns void like success, so the count, direction and gap were thrown away with
 * nothing made. The form now closes only when the document changed. MUTATE: close unconditionally — red.
 */
const s = () => useStore.getState();
const openRow = async () => {
  act(() => s().replaceDocument(createDocument('T')));
  act(() => {
    s().addBoard();
    const id = s().doc.boards[0]!.id;
    s().updateBoard(id, { length: 24, width: 3.5, thickness: 0.75, position: [0, 0, 0] });
    s().selectBoard(id);
  });
  render(<Properties />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'More' }));
  await user.click(screen.getByRole('button', { name: 'Copy in a row…' }));
  return user;
};
const setRow = async (user: ReturnType<typeof userEvent.setup>, count: string, gap: string) => {
  const c = screen.getByRole('spinbutton', { name: 'Count' });
  await user.clear(c); await user.type(c, count);
  const g = screen.getByRole('textbox', { name: 'Gap' });
  await user.clear(g); await user.type(g, `${gap}{Enter}`);
};

describe('Copy in a row past a size limit (R14)', () => {
  it('Apply refused by the store: the form stays open with its values; the banner says why', async () => {
    const user = await openRow();
    await setRow(user, '100', '200');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(s().doc.boards).toHaveLength(1);
    expect(s().capRefused).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Apply' })).not.toBeNull();
    expect((screen.getByRole('spinbutton', { name: 'Count' }) as HTMLInputElement).value).toBe('100');
  });
  it('control: a row that fits is made and the form closes', async () => {
    const user = await openRow();
    await setRow(user, '3', '1');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(s().doc.boards).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull();
  });
});
