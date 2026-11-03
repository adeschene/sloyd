import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createDocument, worldParts } from '../document/document';
import type { SloydDocument } from '../document/document';
import { BOX, FRAME, boxParts, frameParts } from '../document/splineFixtures';
import { SPLINE_PARSE_LENGTH, SPLINE_NO_CORNER } from '../document/splineText';
import { Properties } from './Properties';

/** Splined miters Task 8 (spec §7.2, §7.3): the Spline the miters section and the single-part slot list. */
const s = () => useStore.getState();
const frame = (): SloydDocument => ({ ...createDocument('Frame'), boards: frameParts() });
const open = (doc: SloydDocument, ids: string[]) => {
  s().replaceDocument(doc);
  s().selectBoard(ids[0]!);
  for (const i of ids.slice(1)) s().toggleSelected(i);
  render(<Properties />);
};
const button = () => screen.getByRole('button', { name: 'Spline the miters' }) as HTMLButtonElement;
afterEach(() => { act(() => s().setExplode(0)); });

describe('the Spline the miters section', () => {
  it('four frame parts: 4 mitered corners, Auto fields, an enabled button', () => {
    open(frame(), FRAME);
    expect(screen.getByText('4 mitered corners')).toBeTruthy();
    for (const l of ['Count', 'Kerf', 'Depth', 'Stop at the long point', 'Stop at the other end'])
      expect((screen.getByLabelText(l) as HTMLInputElement).placeholder).toBe('Auto');
    expect(screen.getByText('On a case miter: the lower end, then the upper.')).toBeTruthy();
    expect(button().disabled).toBe(false);
  });

  it('a typed parse error disables the button; clearing it enables again', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.type(screen.getByLabelText('Kerf'), 'abc');
    await user.tab();
    expect(screen.getByRole('alert').textContent).toBe(SPLINE_PARSE_LENGTH);
    expect(button().disabled).toBe(true);
    await user.clear(screen.getByLabelText('Kerf'));
    await user.tab();
    expect(button().disabled).toBe(false);
  });

  it('a count over 8 is a parse error', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.type(screen.getByLabelText('Count'), '9');
    await user.tab();
    expect(button().disabled).toBe(true);
  });

  it('success notes the corners and slots, takes typed lengths in the document units, one undo entry', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.type(screen.getByLabelText('Count'), '2');
    await user.type(screen.getByLabelText('Kerf'), '1/8');
    await user.tab();
    await user.click(button());
    expect(screen.getByText('Splined 4 corners, 2 slots each')).toBeTruthy();
    expect(s().past.length).toBe(1);
    const slots = worldParts(s().doc).find((b) => b.id === 'L')!.miterSlots!;
    expect(slots.length).toBe(4);
    expect(slots[0]!.short).toBeCloseTo(0.125, 9);
  });

  it('a field change clears the note', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.click(button());
    expect(screen.queryByText(/^Splined 4 corners/)).toBeTruthy();
    await user.type(screen.getByLabelText('Depth'), '1/4');
    await user.tab();
    expect(screen.queryByText(/^Splined/)).toBeNull();
  });

  it('a refusal shows the store sentence and changes nothing', async () => {
    const user = userEvent.setup();
    open(frame(), FRAME);
    await user.type(screen.getByLabelText('Depth'), '5'); // 5" deep through 3/4" stock
    await user.tab();
    await user.click(button());
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(s().past.length).toBe(0);
  });

  it('a case miter box shows the section too', () => {
    open({ ...createDocument('Box'), boards: boxParts(0.75) }, BOX);
    expect(screen.getByText('4 mitered corners')).toBeTruthy();
  });

  it('is absent with no mitered corner', () => {
    const doc = { ...frame(), boards: frameParts().map((b) => ({ ...b, angleCuts: [] })) };
    open(doc, FRAME);
    expect(screen.queryByRole('heading', { name: 'Spline the miters' })).toBeNull();
    expect(screen.queryByText(SPLINE_NO_CORNER)).toBeNull();
  });

  it('is disabled while exploded (inside EditLock)', () => {
    open(frame(), FRAME);
    act(() => s().setExplode(0.5));
    expect(button().closest('fieldset')!.disabled).toBe(true);
  });

  it('on one part, each slot is a read-only line with only Remove', async () => {
    const user = userEvent.setup();
    const d = frame();
    s().replaceDocument(d);
    expect(s().splineMiters(FRAME, { count: 1, kerf: null, depth: null, stops: [null, null] })).toBeNull();
    s().selectBoard('L');
    render(<Properties />);
    expect(screen.getByRole('heading', { name: /^Miter slots/ })).toBeTruthy();
    const rows = screen.getAllByRole('group', { name: /^Spline slot / });
    expect(rows.length).toBe(2);
    expect(screen.queryByRole('button', { name: 'Spline the miters' })).toBeNull();
    const before = s().past.length;
    await user.click(screen.getAllByRole('button', { name: 'Remove' })[0]!);
    expect(s().past.length).toBe(before + 1);
    expect(worldParts(s().doc).find((b) => b.id === 'L')!.miterSlots?.length).toBe(1);
  });
});
