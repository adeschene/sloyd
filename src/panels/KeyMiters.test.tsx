import { vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createDocument, worldParts } from '../document/document';
import type { SloydDocument } from '../document/document';
import { BOX, FRAME, boxParts, frameParts } from '../document/splineFixtures';
import { KEY_COUNT, KEY_NO_CORNER, KEY_PARSE_LENGTH } from '../document/keyText';
import { Properties } from './Properties';

/** Keyed miters Task 8 (spec §7.2, §7.3): the Key the miters section and the single-part kerf list. */
const s = () => useStore.getState();
const frame = (): SloydDocument => ({ ...createDocument('Frame'), boards: frameParts() });
const open = (doc: SloydDocument, ids: string[]) => {
  s().replaceDocument(doc);
  s().selectBoard(ids[0]!);
  for (const i of ids.slice(1)) s().toggleSelected(i);
  render(<Properties />);
};
const button = () => screen.getByRole('button', { name: 'Key the miters' }) as HTMLButtonElement;
const AUTO = { count: null, kerf: null, depth: null, material: null };
const realKeyMiters = s().keyMiters;
afterEach(() => { act(() => { s().setExplode(0); useStore.setState({ keyMiters: realKeyMiters }); }); });

describe('the Key the miters section', () => {
  it('four frame parts: 4 mitered corners, Auto fields, Same as the part, an enabled button', () => {
    open(frame(), FRAME);
    expect(screen.getAllByText('4 mitered corners').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Key the miters' })).toBeTruthy();
    for (const l of ['Count', 'Kerf', 'Depth']) {
      const all = screen.getAllByLabelText(l) as HTMLInputElement[];
      expect(all.some((i) => i.placeholder === 'Auto')).toBe(true);
    }
    const sel = screen.getByLabelText('Key material') as HTMLSelectElement;
    const opts = Array.from(sel.options).map((o) => o.text);
    expect(Array.from(sel.options).map((o) => o.value)).not.toContain('glass');
    expect(opts[0]).toBe('Same as the part');
    expect(opts).toContain('Walnut');
    expect(button().disabled).toBe(false);
  });

  it('a parse error disables the button; clearing it enables again', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    const kerf = screen.getAllByLabelText('Kerf').at(-1)!;
    await user.type(kerf, 'abc');
    await user.tab();
    expect(screen.getByRole('alert').textContent).toBe(KEY_PARSE_LENGTH);
    expect(button().disabled).toBe(true);
    await user.clear(kerf);
    await user.tab();
    expect(button().disabled).toBe(false);
  });

  it('success reads Keyed 4 corners, 1 key each; typed lengths are in document units; one undo entry', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.type(screen.getAllByLabelText('Kerf').at(-1)!, '3/16');
    await user.tab();
    await user.click(button());
    expect(screen.getByText('Keyed 4 corners, 1 key each')).toBeTruthy();
    expect(s().past.length).toBe(1);
    const keys = worldParts(s().doc).find((b) => b.id === 'L')!.miterKeys!;
    expect(keys[0]!.kerf).toBeCloseTo(0.1875, 9);
  });

  it('a refusal about the keys goes once they are removed, and Biscuit then plans (fu 802)', async () => {
    const user = userEvent.setup();
    open({ ...createDocument('Box'), boards: boxParts(0.75) }, BOX);
    await user.click(button());
    await user.click(screen.getByRole('button', { name: 'Spline the miters' }));
    await user.click(screen.getByRole('button', { name: 'Biscuit the miters' }));
    expect(screen.getAllByText(/^The key kerfs in the miter at .* leave no room for the (spline|biscuits)/)).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Remove keys' }));
    expect(screen.queryByText(/leave no room/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Biscuit the miters' }));
    expect(screen.getByText(/^Biscuited 4 corners/)).toBeTruthy();
  });

  it('the success note without a per-corner number when Auto counts differ (ruling)', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    act(() => useStore.setState({ keyMiters: vi.fn(() => ({ corners: 4, perCorner: null })) }));
    await user.click(button());
    expect(screen.getByText('Keyed 4 corners')).toBeTruthy();
  });

  it('submits the picked material and Auto fields; a field change clears the note', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    const fn = vi.fn(() => ({ corners: 4, perCorner: 1 }));
    act(() => useStore.setState({ keyMiters: fn }));
    await user.selectOptions(screen.getByLabelText('Key material'), 'Walnut');
    await user.click(button());
    expect(fn).toHaveBeenCalledWith(FRAME, { ...AUTO, material: 'walnut' });
    expect(screen.getByText('Keyed 4 corners, 1 key each')).toBeTruthy();
    await user.type(screen.getAllByLabelText('Depth').at(-2)!, '1/4');
    await user.tab();
    expect(screen.queryByText(/^Keyed/)).toBeNull();
  });

  it('a refusal shows the store sentence and changes nothing', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.type(screen.getAllByLabelText('Depth').at(-2)!, '5');
    await user.tab();
    await user.click(button());
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(s().past.length).toBe(0);
  });

  it('a case miter box shows the section too', () => {
    open({ ...createDocument('Box'), boards: boxParts(0.75) }, BOX);
    expect(screen.getByRole('button', { name: 'Key the miters' })).toBeTruthy();
  });

  it('is absent with no mitered corner', () => {
    open({ ...frame(), boards: frameParts().map((b) => ({ ...b, angleCuts: [] })) }, FRAME);
    expect(screen.queryByRole('heading', { name: 'Key the miters' })).toBeNull();
    expect(screen.queryByText(KEY_NO_CORNER)).toBeNull();
  });

  it('a parse error does not outlive the section: the corners gone (the same selection: an undo), then back, the button is enabled, no error (final review)', async () => {
    const user = userEvent.setup();
    const doc = frame();
    open(doc, FRAME);
    await user.type(screen.getAllByLabelText('Count').at(-3)!, '9');
    await user.tab();
    expect(button().disabled).toBe(true);
    // The document changes under the same selection (as an undo of the miters would), so the panel is not remounted.
    act(() => useStore.setState({ doc: { ...doc, boards: frameParts().map((b) => ({ ...b, angleCuts: [] })) } }));
    expect(screen.queryByRole('heading', { name: 'Key the miters' })).toBeNull();
    act(() => useStore.setState({ doc }));
    expect(screen.queryByText(KEY_COUNT)).toBeNull();
    expect(button().disabled).toBe(false);
  });

  it('is disabled while exploded (inside EditLock)', () => {
    open(frame(), FRAME);
    act(() => s().setExplode(0.5));
    expect(button().closest('fieldset')!.disabled).toBe(true);
  });

  it('on one part, each kerf is a read-only line with only Remove', async () => {
    const user = userEvent.setup();
    s().replaceDocument(frame());
    expect(s().keyMiters(FRAME, AUTO)).toEqual({ corners: 4, perCorner: 1 });
    s().selectBoard('L');
    render(<Properties />);
    expect(screen.getByRole('heading', { name: /^Miter keys/ })).toBeTruthy();
    const rows = screen.getAllByRole('group', { name: /^Key / });
    expect(rows.length).toBe(2);
    expect(rows[0]!.querySelectorAll('input').length).toBe(0);
    const before = worldParts(s().doc).find((b) => b.id === 'L')!.miterKeys!.length;
    await user.click(rows[0]!.querySelector('button')!);
    expect(worldParts(s().doc).find((b) => b.id === 'L')?.miterKeys?.length ?? 0).toBeLessThan(before);
  });
});

describe('Key again (fu 806)', () => {
  const again = () => screen.queryByRole('button', { name: 'Key again' });
  it('is absent while no selected part holds a kerf', () => {
    open({ ...createDocument('Box'), boards: boxParts(0.75) }, BOX);
    expect(again()).toBeNull();
  });
  it('shows while a selected part holds a kerf; a press re-saws in one undo entry with the note', async () => {
    const user = userEvent.setup();
    const doc = { ...createDocument('Box'), boards: boxParts(0.75) };
    act(() => { s().replaceDocument(doc); s().keyMiters(BOX, { ...AUTO, count: 1 }); });
    open(s().doc, BOX);
    const past = s().past.length;
    await user.click(again()!);
    expect(s().past.length).toBe(past + 1);
    expect(screen.getByText('Keyed 4 corners, 2 keys each')).toBeTruthy();
  });
});

describe('Remove keys (R3)', () => {
  it('one selected keyed part shows Key again, Remove keys and the count; a press removes in one undo entry', async () => {
    const user = userEvent.setup();
    act(() => { s().replaceDocument({ ...createDocument('Box'), boards: boxParts(0.75) }); s().keyMiters(BOX, { ...AUTO, count: 1 }); });
    open(s().doc, ['f']);
    expect(screen.getByRole('button', { name: 'Key again' })).toBeTruthy();
    expect(screen.getByText('4 key kerfs')).toBeTruthy();
    const past = s().past.length;
    await user.click(screen.getByRole('button', { name: 'Remove keys' }));
    expect(s().past.length).toBe(past + 1);
    expect(screen.getByText('Removed 4 key kerfs.')).toBeTruthy();
  });
});

describe('As now on Key again (fu 792)', () => {
  const mat = () => screen.getByLabelText('Key material') as HTMLSelectElement;
  const keys = () => worldParts(s().doc).flatMap((b) => b.miterKeys ?? []);
  const keyed = (material: string | null) => {
    act(() => { s().replaceDocument({ ...createDocument('Box'), boards: boxParts(0.75) }); s().keyMiters(BOX, { ...AUTO, count: 1, material }); });
    open(s().doc, BOX);
  };
  it('Material lists As now first when Again is offered, and defaults to it', () => {
    keyed(null);
    expect(Array.from(mat().options).map((o) => o.text).slice(0, 2)).toEqual(['As now', 'Same as the part']);
    expect(mat().value).toBe('__keep');
  });
  it('As now keeps a key material; Same as the part + Again removes it', async () => {
    const user = userEvent.setup();
    keyed('walnut');
    expect(keys().every((k) => k.material === 'walnut')).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Key again' }));
    expect(keys().every((k) => k.material === 'walnut')).toBe(true);
    await user.selectOptions(mat(), 'Same as the part');
    await user.click(screen.getByRole('button', { name: 'Key again' }));
    expect(keys().length).toBeGreaterThan(0);
    expect(keys().every((k) => k.material === undefined)).toBe(true);
  });
  it('on an unkeyed selection there is no As now, and Key the miters submits null', async () => {
    const user = userEvent.setup();
    open({ ...createDocument('Box'), boards: boxParts(0.75) }, BOX);
    expect(Array.from(mat().options).map((o) => o.text)).not.toContain('As now');
    const fn = vi.fn(() => ({ corners: 4, perCorner: 1 }));
    act(() => useStore.setState({ keyMiters: fn }));
    await user.click(button());
    expect(fn).toHaveBeenCalledWith(BOX, { ...AUTO, material: null });
  });
  it('a stale draft resets to Same as the part when Again stops being offered', () => {
    keyed(null);
    act(() => { s().removeKeys(BOX); });
    expect(keys().length).toBe(0);
    expect(mat().value).toBe('');
  });
  it('comes back as As now when Again is offered again (undo), and Key again keeps walnut', async () => {
    const user = userEvent.setup();
    keyed('walnut');
    act(() => { s().removeKeys(BOX); });
    expect(mat().value).toBe('');
    act(() => { s().undo(); });
    expect(mat().value).toBe('__keep');
    await user.click(screen.getByRole('button', { name: 'Key again' }));
    expect(keys().length).toBeGreaterThan(0);
    expect(keys().every((k) => k.material === 'walnut')).toBe(true);
  });
});
