import { describe, expect, it, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useStore } from '../store/store';
import { apronTable } from '../document/stretchFixtures';
import { StretchSection } from './StretchSection';
import { EditLock } from './EditLock';
import { itemExtents } from '../document/align';

/**
 * Code review R14 (reader A). (1) An armed stretch held its typed text RAW and parsed it with the units of the moment, so a
 * units switch re-read `1300` (mm) as 1300" and the Stretch button applied it (a 108-foot table). The armed text now keeps
 * the units it was typed in, and a switch re-shows it in the new units (inv 52; DimensionField's adopt, R13 P10).
 * (2) Exploding clears the stretch guide (spec §8), and returning left an armed stretch with no plane drawn.
 */
const load = () => act(() => {
  const doc = apronTable();
  useStore.getState().replaceDocument(doc);
  useStore.setState({ selectedIds: doc.boards.map((b) => b.id) });
});
const view = () => render(<EditLock><StretchSection /></EditLock>);
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const val = (label: string) => (screen.queryByLabelText(label) as HTMLInputElement | null)?.value ?? null;
afterEach(() => act(() => { useStore.getState().setExplode(0); useStore.getState().setStretchGuide(null); }));

describe('an armed stretch through a units switch (R14)', () => {
  it('1300 typed in metric still means 1300 mm after a switch to imperial: shown in inches, stretched to 1300 mm', () => {
    load(); act(() => useStore.getState().setUnitsDisplay('metric-mm'));
    view();
    type('Width (X)', '1300');
    act(() => useStore.getState().setUnitsDisplay('imperial-fractional'));
    expect(val('Width (X)')).toBe('51-3/16"');
    const past = useStore.getState().past.length;
    fireEvent.click(screen.getByRole('button', { name: 'Stretch' }));
    expect(useStore.getState().past.length).toBe(past + 1);
    // The overall width now, as the section measures it (its field shows the extent once disarmed): 1300 mm exactly.
    expect(val('Width (X)')).toBe('51-3/16"');
    act(() => useStore.getState().setUnitsDisplay('metric-mm'));
    expect(val('Width (X)')).toBe('1300 mm');
    // Exactly, not the re-shown 51-3/16" (51.1875"): the armed text kept the value it stands for.
    const st = useStore.getState();
    const items = itemExtents(st.doc, st.selectedIds);
    expect(Math.max(...items.map((i) => i.max[0]!)) - Math.min(...items.map((i) => i.min[0]!))).toBeCloseTo(1300 / 25.4, 9);
  });
  it('54 typed in imperial is shown as 1372 mm after a switch to metric', () => {
    load(); view();
    type('Width (X)', '54');
    act(() => useStore.getState().setUnitsDisplay('metric-mm'));
    expect(val('Width (X)')).toBe('1372 mm');
  });
  it('unparseable text is kept as typed through a switch', () => {
    load(); view();
    type('Width (X)', 'abc');
    act(() => useStore.getState().setUnitsDisplay('metric-mm'));
    expect(val('Width (X)')).toBe('abc');
  });
});

describe('the stretch guide comes back after exploding (R14)', () => {
  it('armed, exploded and back: the plane is drawn again', () => {
    load(); view();
    type('Width (X)', '54"');
    const g0 = useStore.getState().stretchGuide;
    expect(g0).not.toBeNull();
    act(() => useStore.getState().setExplode(0.5));
    expect(useStore.getState().stretchGuide).toBeNull();
    act(() => useStore.getState().setExplode(0));
    expect(useStore.getState().stretchGuide).toEqual(g0);
  });
});
