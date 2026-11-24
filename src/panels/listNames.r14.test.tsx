import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { useStore } from '../store/store';
import { createDocument } from '../document/document';
import { GuidesList } from './GuidesList';

/**
 * Code review R14 (reader B): two lines along X shared their eye and select buttons' accessible names ("Hide Line along X",
 * "Line along X"), and every placed dimension's delete button was "Delete dimension". Each now names its own item in full,
 * as the guide's Remove button and ViewsList's buttons already did. MUTATE: name the eye by the short row text — red.
 */
describe('list buttons name their own item (R14)', () => {
  it('two lines along X: every button name is distinct', () => {
    act(() => {
      useStore.getState().replaceDocument(createDocument('T'));
      useStore.getState().addGuideLine({ axis: 'x', at: [0, 1, 1] } as never);
      useStore.getState().addGuideLine({ axis: 'x', at: [0, 2, 3] } as never);
    });
    render(<GuidesList />);
    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);
    expect(useStore.getState().doc.guides).toHaveLength(2);
    expect(new Set(names).size).toBe(names.length);
  });
});
