import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { CutList } from './CutList';
import { LabelsSheet } from './LabelsSheet';

/**
 * Code review R13 (P7, and the Labels sheet reader B found): the sheets' window Escape listener had no text-entry test, so
 * Escape in a draft field both abandoned the draft (the field's own Escape) AND closed the sheet. Escape in a field is the
 * field's; Escape anywhere else on the sheet still closes it. MUTATE: drop the text-entry test — red.
 */
beforeEach(() => useStore.getState().replaceDocument({ ...createDocument('T'), boards: [createBoard({ id: 'a', name: 'A' })] }));

describe('Escape in a sheet field is the field\'s (R13, P7)', () => {
  it.each([
    ['the cut list\'s Saw kerf', (c: () => void) => render(<CutList onClose={c} />), 'Saw kerf'],
    ['the labels sheet\'s Start at', (c: () => void) => render(<LabelsSheet onClose={c} />), 'Start at'],
  ])('%s: Escape reverts the draft and leaves the sheet open; Escape again closes it', async (_n, mount, label) => {
    const onClose = vi.fn();
    mount(onClose);
    const f = screen.getByLabelText(label) as HTMLInputElement;
    const before = f.value;
    await userEvent.clear(f);
    await userEvent.type(f, '7{Escape}');
    expect(f.value).toBe(before);
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
