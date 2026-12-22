import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { plainDoorFrame } from '../document/looseTenonFixtures';
import { createBoard, createDocument } from '../document/document';
import type { SloydDocument } from '../document/document';
import { LOOSE_COUNT } from '../document/looseTenonText';
import { Properties } from './Properties';
import { LooseTenons } from './LooseTenons';

/** Loose tenons Task 7: the Loose tenons section. */
const s = () => useStore.getState();
const ALL = ['stile-l', 'stile-r', 'rail-b', 'rail-t'];
const open = (doc: SloydDocument, ids: string[]) => {
  s().replaceDocument(doc);
  s().selectBoard(ids[0]!);
  for (const i of ids.slice(1)) s().toggleSelected(i);
  render(<Properties />);
};
const button = () => screen.getByRole('button', { name: 'Loose tenon the joints' }) as HTMLButtonElement;
const real = s().looseTenonButts;
afterEach(() => { act(() => { s().setExplode(0); useStore.setState({ looseTenonButts: real }); }); });

describe('the Loose tenons section', () => {
  it('shows the heading, the joint count, four Auto fields and the button', () => {
    open(plainDoorFrame(), ALL);
    expect(screen.getByRole('heading', { name: 'Loose tenons' })).toBeTruthy();
    expect(screen.getByText('4 butt joints')).toBeTruthy();
    for (const l of ['Thickness', 'Width', 'Depth', 'Count']) {
      expect((screen.getAllByLabelText(l).at(-1) as HTMLInputElement).placeholder).toBe('Auto');
    }
    expect(button().disabled).toBe(false);
  });

  it('is absent for one part and for two parts that meet nowhere', () => {
    open(plainDoorFrame(), ['stile-l']);
    expect(screen.queryByRole('heading', { name: 'Loose tenons' })).toBeNull();
  });
  it('is absent when no joint is offered', () => {
    const a = createBoard({ id: 'a', name: 'A', length: 10, width: 3, thickness: 0.75, position: [0, 0, 0] });
    const b = createBoard({ id: 'b', name: 'B', length: 10, width: 3, thickness: 0.75, position: [0, 20, 0] });
    open({ ...createDocument('X'), boards: [a, b] }, ['a', 'b']);
    expect(screen.queryByRole('heading', { name: 'Loose tenons' })).toBeNull();
  });

  it('a Count outside 1..24 shows the error and disables the button; Auto again re-enables it', async () => {
    open(plainDoorFrame(), ALL);
    const user = userEvent.setup();
    const count = screen.getAllByLabelText('Count').at(-1)!;
    await user.type(count, '25{Enter}');
    expect(screen.getByText(LOOSE_COUNT)).toBeTruthy();
    expect(button().disabled).toBe(true);
    await user.clear(count);
    await user.type(count, '{Enter}');
    expect(button().disabled).toBe(false);
  });

  it('a bad length shows an error and disables the button', async () => {
    open(plainDoorFrame(), ALL);
    const user = userEvent.setup();
    await user.type(screen.getAllByLabelText('Thickness').at(-1)!, 'xyz{Enter}');
    expect(button().disabled).toBe(true);
  });

  it('passes the typed fields to the store and shows its note; a field change clears it', async () => {
    const spy = vi.fn(() => ({ joints: 4, skipped: 0, note: 'Loose-tenoned 4 joints.' }));
    useStore.setState({ looseTenonButts: spy });
    open(plainDoorFrame(), ALL);
    const user = userEvent.setup();
    await user.type(screen.getAllByLabelText('Thickness').at(-1)!, '3/8{Enter}');
    await user.type(screen.getAllByLabelText('Count').at(-1)!, '2{Enter}');
    await user.click(button());
    expect(spy).toHaveBeenCalledWith(expect.arrayContaining(ALL), { thickness: 0.375, width: null, depth: null, count: 2, domino: null, material: null, rows: null, ends: null });
    expect(screen.getByText('Loose-tenoned 4 joints.')).toBeTruthy();
    await user.type(screen.getAllByLabelText('Width').at(-1)!, '1{Enter}');
    expect(screen.queryByText('Loose-tenoned 4 joints.')).toBeNull();
  });

  it('shows a store refusal verbatim', async () => {
    useStore.setState({ looseTenonButts: () => 'No way.' });
    open(plainDoorFrame(), ALL);
    await userEvent.setup().click(button());
    expect(screen.getByRole('alert').textContent).toBe('No way.');
  });

  it('really loose-tenons the frame', async () => {
    open(plainDoorFrame(), ALL);
    await userEvent.setup().click(button());
    expect(screen.getByText(/Loose-tenoned 4 joints/)).toBeTruthy();
    expect(s().past.length).toBeGreaterThan(0);
  });

  it('is disabled when exploded (inside EditLock)', () => {
    open(plainDoorFrame(), ALL);
    act(() => s().setExplode(1));
    expect(button().closest('fieldset')?.disabled).toBe(true);
  });

  it('a note stays shown when the section hides afterwards (the selection shrinks to one part)', async () => {
    useStore.setState({ looseTenonButts: () => ({ joints: 4, skipped: 0, note: 'Loose-tenoned 4 joints.' }) });
    s().replaceDocument(plainDoorFrame());
    const { rerender } = render(<LooseTenons ids={ALL} />);
    await userEvent.setup().click(button());
    rerender(<LooseTenons ids={['stile-l']} />);
    expect(screen.getByText('Loose-tenoned 4 joints.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Loose tenons' })).toBeNull();
  });

  it('the Tenon select: Shop-made, then a DF 500 group of six and a DF 700 group of eight, in table order (fu 916); 14 × 140 passes its size', async () => {
    const spy = vi.fn(() => null);
    useStore.setState({ looseTenonButts: spy });
    open(plainDoorFrame(), ALL);
    const user = userEvent.setup();
    const sel = screen.getByLabelText('Tenon') as HTMLSelectElement;
    const kids = [...sel.children].map((c) => (c.tagName === 'OPTGROUP'
      ? [(c as HTMLOptGroupElement).label, [...c.children].map((o) => o.textContent)]
      : c.textContent));
    expect(kids).toEqual([
      'Shop-made',
      ['DF 500', ['Domino 4 × 20', 'Domino 5 × 30', 'Domino 6 × 40', 'Domino 8 × 40', 'Domino 8 × 50', 'Domino 10 × 50']],
      ['DF 700', ['Domino 8 × 80', 'Domino 8 × 100', 'Domino 10 × 80', 'Domino 10 × 100', 'Domino 12 × 100', 'Domino 12 × 140', 'Domino 14 × 100', 'Domino 14 × 140']],
    ]);
    await user.selectOptions(sel, 'Domino 14 × 140');
    await user.click(button());
    expect(spy).toHaveBeenCalledWith(ALL, expect.objectContaining({ domino: '14x140' }));
  });

  it('the Tenon select lists Shop-made then the six Dominos; a size hides Thickness, Width and Depth, keeps Count, and passes the size', async () => {
    const spy = vi.fn(() => null);
    useStore.setState({ looseTenonButts: spy });
    open(plainDoorFrame(), ALL);
    const user = userEvent.setup();
    const sel = screen.getByLabelText('Tenon') as HTMLSelectElement;
    expect([...sel.options].map((o) => o.text)).toEqual(['Shop-made', 'Domino 4 × 20', 'Domino 5 × 30', 'Domino 6 × 40', 'Domino 8 × 40', 'Domino 8 × 50', 'Domino 10 × 50',
      'Domino 8 × 80', 'Domino 8 × 100', 'Domino 10 × 80', 'Domino 10 × 100', 'Domino 12 × 100', 'Domino 12 × 140', 'Domino 14 × 100', 'Domino 14 × 140']);
    await user.type(screen.getAllByLabelText('Thickness').at(-1)!, '1/2{Enter}');
    await user.type(screen.getAllByLabelText('Width').at(-1)!, '2{Enter}');
    await user.type(screen.getAllByLabelText('Depth').at(-1)!, '1{Enter}');
    const n = (l: string) => screen.queryAllByLabelText(l).length;
    const [t0, w0, d0, c0] = ['Thickness', 'Width', 'Depth', 'Count'].map(n) as [number, number, number, number];
    await user.selectOptions(sel, 'Domino 5 × 30');
    expect([n('Thickness'), n('Width'), n('Depth'), n('Count')]).toEqual([t0 - 1, w0 - 1, d0 - 1, c0]);
    expect(screen.getAllByLabelText('Count').length).toBeGreaterThan(0);
    await user.click(button());
    expect(spy).toHaveBeenCalledWith(ALL, expect.objectContaining({ domino: '5x30', width: 2 }));
    await user.selectOptions(sel, 'Shop-made');
    const v = (l: string) => (screen.getAllByLabelText(l).at(-1) as HTMLInputElement).value;
    expect([v('Thickness'), v('Width'), v('Depth')]).toEqual(['1/2"', '2"', '1"']);
  });

  it('a bad length left behind by a Domino round trip does not disable the button', async () => {
    open(plainDoorFrame(), ALL);
    const user = userEvent.setup();
    await user.type(screen.getAllByLabelText('Width').at(-1)!, 'abc{Enter}');
    expect(button().disabled).toBe(true);
    const sel = screen.getByLabelText('Tenon');
    await user.selectOptions(sel, 'Domino 5 × 30');
    expect(button().disabled).toBe(false);
    await user.selectOptions(sel, 'Shop-made');
    expect(button().disabled).toBe(false);
  });
});

describe('the Tenon material select (fu 900)', () => {
  const select = () => screen.getByLabelText('Tenon material') as HTMLSelectElement;
  it('lists Same as the part, then the catalog by label, and Same as the part is the default', () => {
    open(plainDoorFrame(), ALL);
    const opts = [...select().options].map((o) => o.text);
    expect(Array.from(select().options).map((o) => o.value)).not.toContain('glass');
    expect(opts[0]).toBe('Same as the part');
    expect(opts).toContain('Maple');
    expect(select().value).toBe('');
  });
  it('picking Maple and Loose tenon the joints stores maple on both halves of every pair', async () => {
    const user = userEvent.setup();
    open(plainDoorFrame(), ALL);
    await user.selectOptions(select(), 'Maple');
    await user.click(button());
    const ms = s().doc.boards.flatMap((b) => ('mortises' in b ? b.mortises ?? [] : []));
    expect(ms).toHaveLength(8);
    expect(ms.every((m) => m.material === 'maple')).toBe(true);
  });
  it('shows under a Domino too, and passes both', async () => {
    const user = userEvent.setup();
    open(plainDoorFrame(), ALL);
    const fn = vi.fn(() => null);
    act(() => { useStore.setState({ looseTenonButts: fn }); });
    await user.selectOptions(screen.getByLabelText('Tenon') as HTMLSelectElement, '5x30');
    await user.selectOptions(select(), 'Maple');
    await user.click(button());
    expect(fn).toHaveBeenCalledWith(ALL, expect.objectContaining({ domino: '5x30', material: 'maple' }));
  });
  it('a picked custom material that leaves the catalog resets to Same as the part', async () => {
    const user = userEvent.setup();
    const ash = { id: 'm-s-ash1', label: 'Ash', color: '#d8c8a8', kind: 'solid' as const };
    const base = plainDoorFrame();
    const doc: SloydDocument = { ...base, materials: [ash], boards: [...base.boards, createBoard({ id: 'X', name: 'Spare', length: 10, width: 4, thickness: 0.75, position: [60, 0, 0], material: ash.id })] };
    open(doc, ALL);
    const fn = vi.fn(() => null);
    act(() => { useStore.setState({ looseTenonButts: fn }); });
    await user.selectOptions(select(), 'Ash');
    expect(select().value).toBe(ash.id);
    // The reset happens in the section's OWN render (final review I1): never a parent update from the picks' render.
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    act(() => { s().updateBoard('X', { material: 'pine' }); });
    expect(err.mock.calls.flat().join(' ')).not.toMatch(/while rendering a different component/);
    err.mockRestore();
    expect(s().doc.materials).toEqual([]);
    expect(select().value).toBe('');
    await user.click(button());
    expect(fn).toHaveBeenCalledWith(ALL, expect.objectContaining({ material: null }));
  });
});

describe('the Rows select (fu 902)', () => {
  // Biscuit the joints has its own Rows select above this section: the Loose tenons one is the last.
  const rows = () => {
    const heading = screen.getByRole('heading', { name: 'Loose tenons' });
    const after = screen.queryAllByLabelText('Rows').filter((x) => heading.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(after).toHaveLength(1);
    return after[0] as HTMLSelectElement;
  };

  it('sits after Count with Auto, 1, 2 (Auto by default); Rows 2 is passed to the store; a change clears the note', async () => {
    const spy = vi.fn(() => ({ joints: 4, skipped: 0, note: 'Loose-tenoned 4 joints.' }));
    useStore.setState({ looseTenonButts: spy });
    open(plainDoorFrame(), ALL);
    const user = userEvent.setup();
    const sel = rows();
    expect([...sel.options].map((o) => o.text)).toEqual(['Auto', '1', '2']);
    expect(sel.value).toBe('auto');
    const count = screen.getAllByLabelText('Count').at(-1)!;
    expect(count.compareDocumentPosition(sel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.selectOptions(sel, '2');
    await user.click(button());
    expect(spy).toHaveBeenCalledWith(expect.arrayContaining(ALL), expect.objectContaining({ rows: 2 }));
    expect(screen.getByText('Loose-tenoned 4 joints.')).toBeTruthy();
    await user.selectOptions(sel, 'auto');
    expect(screen.queryByText('Loose-tenoned 4 joints.')).toBeNull();
  });

  it('shows with a Domino picked too', async () => {
    open(plainDoorFrame(), ALL);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Tenon'), 'Domino 5 × 30');
    expect([...rows().options].map((o) => o.text)).toEqual(['Auto', '1', '2']);
  });
});

/* Round-ended mortises Task 6 (spec §7, fu 898): the Ends select. */
describe('the Mortise ends select (fu 898, label by the copy review fu 924)', () => {
  const ends = () => screen.getByLabelText('Mortise ends') as HTMLSelectElement;
  it('Square (the default) and Round; Round passes ends round', async () => {
    const spy = vi.fn(() => null);
    useStore.setState({ looseTenonButts: spy });
    open(plainDoorFrame(), ALL);
    const user = userEvent.setup();
    expect([...ends().options].map((o) => o.text)).toEqual(['Square', 'Round']);
    expect(ends().value).toBe('square');
    await user.click(button());
    expect(spy).toHaveBeenLastCalledWith(ALL, expect.objectContaining({ ends: null }));
    await user.selectOptions(ends(), 'Round');
    await user.click(button());
    expect(spy).toHaveBeenLastCalledWith(ALL, expect.objectContaining({ ends: 'round' }));
  });
  it('a Domino shows Round, disabled; back to Shop-made restores the choice', async () => {
    open(plainDoorFrame(), ALL);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Tenon'), 'Domino 5 × 30');
    expect(ends().value).toBe('round');
    expect(ends().disabled).toBe(true);
    await user.selectOptions(screen.getByLabelText('Tenon'), 'Shop-made');
    expect(ends().value).toBe('square');
    expect(ends().disabled).toBe(false);
  });
});
