import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, worldParts } from '../document/document';
import type { SloydDocument } from '../document/document';
import { squareStoolDocument } from '../document/stoolFixture';
import { applyApronPlan, linkedTableDocument, pairNamed, STOOL_TENONS } from '../document/apronTenonsFixture';
import { rectTenonsOf } from '../document/rectTenons';
import { mortiseJoints } from '../document/mortiseJoints';
import { flatDocument } from '../document/document';
import { apronOf, apronPlan, defaultLegDepth, defaultTenonLength, defaultTop } from '../document/aprons';
import { apronLinkedOutsides, apronLinkNote, apronOverlapNote, apronStale, apronTenonsShortened, APRON_TENON_OFFSET_RANGE, APRON_TOO_FEW } from '../document/apronText';
import { tenonStoolDocument } from '../document/apronTenonsFixture';
import { formatLength, type Units } from '../units/length';
import { Properties } from './Properties';

/** Aprons Task 8 (spec §4): the Apron section (two upright parts) and the apron's readout. */
const MM: Units = { display: 'metric-mm', precision: 16 };
const s = () => useStore.getState();
const world = () => worldParts(s().doc);
const id = (name: string) => world().find((b) => b.name === name)!.id;
const aprons = () => world().filter((b) => b.name.startsWith('Apron'));
const select = (...names: string[]) => act(() => {
  s().selectBoard(id(names[0]!));
  for (const n of names.slice(1)) s().toggleSelected(id(n));
});
const open = (doc: SloydDocument, ...names: string[]) => {
  s().replaceDocument(doc);
  if (names.length > 0) {
    s().selectBoard(id(names[0]!));
    for (const n of names.slice(1)) s().toggleSelected(id(n));
  }
  render(<Properties />);
};
// The Apron section follows the part's own fields, so its Width (also the Size panel's) is the last one.
const input = (label: string) => screen.getAllByLabelText(label).at(-1) as HTMLInputElement;
const heading = () => screen.queryByRole('heading', { name: 'Apron' });
const addButton = () => screen.getByRole('button', { name: 'Add apron' });
const legs = (a: string, b: string) => [id(a), id(b)] as [string, string];

const { fitApron: realFit } = useStore.getState();
afterEach(() => { useStore.setState({ fitApron: realFit }); vi.restoreAllMocks(); act(() => s().setExplode(0)); });

describe('the Apron section (aprons spec §4)', () => {
  it('shows for exactly two upright parts, beside Stretcher: not one, not three, not with a flat part', () => {
    open(squareStoolDocument(), 'Front right', 'Front left');
    expect(heading()).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Stretcher' })).toBeInTheDocument();
    select('Front right');
    expect(heading()).toBeNull();
    select('Front right', 'Front left', 'Back left');
    expect(heading()).toBeNull();
    select('Front right', 'Seat');
    expect(heading()).toBeNull();
    select('Back left', 'Back right');
    expect(heading()).toBeInTheDocument();
  });

  it('the defaults come from defaultTop and defaultLegDepth; the rest are the spec\'s', () => {
    open(squareStoolDocument(), 'Front right', 'Front left');
    const pair = legs('Front right', 'Front left');
    const top = defaultTop(s().doc, pair);
    const depth = defaultLegDepth(s().doc, pair, { top, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8 });
    expect(input('Top').value).toBe('16"');
    expect(input('Width').value).toBe('3"');
    expect(input('Thickness').value).toBe('3/4"');
    expect(input('Dowels').value).toBe('2');
    expect(input('Dowel diameter').value).toBe('3/8"');
    expect(input('Depth in apron').value).toBe('1"');
    expect(depth).toBe(5 / 16);
    expect(input('Depth in leg').value).toBe('5/16"');
  });

  it('a metric project\'s defaults and readout are in mm', async () => {
    const user = userEvent.setup();
    open({ ...squareStoolDocument(), units: MM }, 'Front right', 'Front left');
    expect(input('Width').value).toBe('75 mm');
    expect(input('Thickness').value).toBe('19 mm');
    expect(input('Dowel diameter').value).toBe('10 mm');
    expect(input('Depth in apron').value).toBe('25 mm');
    expect(input('Top').value).toMatch(/^\d+ mm$/);
    expect(input('Depth in leg').value).toMatch(/^\d+ mm$/);
    await user.click(addButton());
    expect(aprons()).toHaveLength(1);
    expect(screen.getByText(/^Between Front left and Front right, top at \d+ mm · 2 dowels 10 mm × \d+ mm at each end$/)).toBeInTheDocument();
  });

  it('Add apron adds it at the fields\' values, one undo entry, selects it; readout and link notes show', async () => {
    const user = userEvent.setup();
    open(squareStoolDocument(), 'Front right', 'Front left');
    await user.click(addButton());
    expect(aprons()).toHaveLength(1);
    expect(s().past).toHaveLength(1);
    expect(s().selectedIds).toEqual([aprons()[0]!.id]);
    const f = apronOf(world(), aprons()[0]!)!;
    expect(f.top).toBe(16);
    expect(f.joint === 'dowels' && f.dowels).toBe(2);
    expect(screen.getByRole('heading', { name: 'Apron' })).toBeInTheDocument();
    expect(screen.getByText(/^Between .* and .*, top at 16" · 2 dowels 3\/8" × 1-5\/16" at each end$/)).toBeInTheDocument();
    expect(screen.getByText(apronLinkNote('Back left'))).toBeInTheDocument();
    expect(screen.getByText(apronLinkNote('Back right'))).toBeInTheDocument();
    expect(screen.queryByText(/ overlaps /)).toBeNull();   // fu 704: the leaning legs' apron is clear of every part
  });

  it('fu 704: an apron added through another part is added, and the overlap shows as a note', async () => {
    // A flat Shelf 20 × 20 × 3/4 at world Y 14 (under the apron's 13-to-16 band, Top 16, Width 3), across the whole stool.
    const doc = squareStoolDocument();
    const shelf = createBoard({ name: 'Shelf', posture: 'flat', length: 20, width: 20, thickness: 0.75, position: [-10, 14, -10] });
    const user = userEvent.setup();
    open({ ...doc, boards: [...doc.boards, shelf] }, 'Front right', 'Front left');
    await user.click(addButton());
    expect(aprons()).toHaveLength(1);
    expect(screen.getByText(apronOverlapNote('Apron', 'Shelf'))).toBeInTheDocument();
  });

  it('a refusal shows verbatim, changes nothing, and clears on a field change', async () => {
    const user = userEvent.setup();
    open(squareStoolDocument(), 'Front right', 'Front left');
    await user.clear(input('Width'));
    await user.type(input('Width'), '1{Enter}');
    await user.clear(input('Dowels'));
    await user.type(input('Dowels'), '4{Enter}');
    const before = s().doc;
    await user.click(addButton());
    expect(screen.getByRole('alert')).toHaveTextContent(APRON_TOO_FEW);
    expect(s().doc).toBe(before);
    expect(s().past).toHaveLength(0);
    await user.clear(input('Dowels'));
    await user.type(input('Dowels'), '2{Enter}');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Dowels is a whole number, 1 to 8: 9 and 1.5 are refused', async () => {
    const user = userEvent.setup();
    open(squareStoolDocument(), 'Front right', 'Front left');
    await user.clear(input('Dowels'));
    await user.type(input('Dowels'), '9{Enter}');
    expect(input('Dowels')).toHaveAttribute('aria-invalid', 'true');
    expect(addButton()).toBeDisabled();
    // 1.5 too (fu 703: the title claimed it, only 9 was typed).
    await user.clear(input('Dowels'));
    await user.type(input('Dowels'), '2{Enter}');
    expect(input('Dowels')).not.toHaveAttribute('aria-invalid', 'true');
    await user.clear(input('Dowels'));
    await user.type(input('Dowels'), '1.5{Enter}');
    expect(input('Dowels')).toHaveAttribute('aria-invalid', 'true');
    expect(addButton()).toBeDisabled();
  });
});

describe('the Joint select (tenons spec §4.2)', () => {
  const joint = () => screen.getByLabelText('Apron joint') as HTMLSelectElement;
  const toTenons = async (user: ReturnType<typeof userEvent.setup>) => user.selectOptions(joint(), 'Mortise and tenon');

  it('the Joint select defaults to Dowels and shows the dowel fields', () => {
    open(squareStoolDocument(), 'Front right', 'Front left');
    expect(joint().value).toBe('dowels');
    expect(Array.from(joint().options).map((o) => o.textContent)).toEqual(['Dowels', 'Mortise and tenon', 'Loose tenon']);
    expect(screen.getAllByLabelText('Dowels').length).toBeGreaterThan(0);
    expect(screen.queryByLabelText('Tenon')).toBeNull();
    expect(screen.queryByLabelText('Offset')).toBeNull();
  });

  it('Mortise and tenon shows Tenon, Offset and Tenon length with their defaults', async () => {
    const user = userEvent.setup();
    open(squareStoolDocument(), 'Front right', 'Front left');
    await toTenons(user);
    expect(input('Tenon').value).toBe('1/4"');
    expect(input('Offset').value).toBe('1/8"');
    const pair = legs('Front right', 'Front left');
    const expected = defaultTenonLength(s().doc, pair, {
      joint: 'tenons', top: 16, width: 3, thickness: 0.75, tenon: 0.25, offset: 0.125 });
    expect(expected).toBe(0.5);
    expect(input('Tenon length').value).toBe('1/2"');
    expect(screen.queryByLabelText('Dowel diameter')).toBeNull();
    expect(screen.queryByLabelText('Depth in leg')).toBeNull();
    expect(input('Top').value).toBe('16"');
  });

  it('fu 676, fu 708: Set back (0) under every joint, the shoulders (1/2", 1/4") under Mortise and tenon; typed, Add writes them', async () => {
    const user = userEvent.setup();
    open(squareStoolDocument(), 'Front right', 'Front left');
    expect(input('Set back').value).toBe('0"');
    expect(screen.queryByLabelText('Top shoulder')).toBeNull();
    await toTenons(user);
    expect([input('Set back').value, input('Top shoulder').value, input('Bottom shoulder').value]).toEqual(['0"', '1/2"', '1/4"']);
    for (const [label, v] of [['Set back', '1/8'], ['Top shoulder', '3/4'], ['Bottom shoulder', '1/2']] as const) {
      await user.clear(input(label));
      await user.type(input(label), `${v}{Enter}`);
    }
    await user.click(addButton());
    expect(aprons()).toHaveLength(1);
    const f = apronOf(world(), aprons()[0]!, s().doc.bandTypes, s().doc)!;
    expect(f.seated).toBe(true);
    expect(Math.abs(f.offset)).toBeCloseTo(1 / 8, 12);
    if (f.joint !== 'tenons') throw new Error(f.joint);
    expect(f.tenonWidth).toBeCloseTo(3 - 0.75 - 0.5, 12);
  });

  it('fu 1009: a typed Set back re-judges Tenon length; the second apron at a corner then adds at it', async () => {
    const user = userEvent.setup();
    // The side apron already in, set back 1/16" (as typed in the panel); the front apron's default then meets its mortise
    // unless the default is judged set back too.
    const base = squareStoolDocument();
    const { tenonLength: _l, ...o } = STOOL_TENONS;
    const sideIds = pairNamed(base, 'Front right', 'Back right');
    const sideLength = defaultTenonLength(base, sideIds, { ...o, setBack: 1 / 16 });
    const side = apronPlan(base, sideIds, { ...o, tenonLength: sideLength, setBack: 1 / 16 });
    if (typeof side === 'string') throw new Error(side);
    open(applyApronPlan(base, side), 'Front right', 'Front left');
    await toTenons(user);
    expect(input('Tenon length').value).toBe('1/2"');
    await user.clear(input('Set back'));
    await user.type(input('Set back'), '1/16{Enter}');
    const expected = defaultTenonLength(s().doc, legs('Front right', 'Front left'), { ...o, setBack: 1 / 16 });
    expect(expected).toBeLessThan(1 / 2);
    expect(input('Tenon length').value).toBe(formatLength(expected, s().doc.units));
    await user.click(addButton());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(aprons()).toHaveLength(2);
  });

  it('Add apron with Mortise and tenon adds a tenoned apron in one undo entry', async () => {
    const user = userEvent.setup();
    open(squareStoolDocument(), 'Front right', 'Front left');
    await toTenons(user);
    await user.click(addButton());
    expect(aprons()).toHaveLength(1);
    expect(s().past).toHaveLength(1);
    const f = apronOf(world(), aprons()[0]!)!;
    expect(f.joint).toBe('tenons');
    expect(screen.getByText(/· tenons /)).toBeInTheDocument();
    act(() => s().undo());
    expect(aprons()).toHaveLength(0);
  });

  it('Haunched (default off) shows only under Mortise and tenon; on, Add writes haunched tenons and stepped mortises', async () => {
    const user = userEvent.setup();
    open(squareStoolDocument(), 'Front right', 'Front left');
    expect(screen.queryByRole('checkbox', { name: 'Haunched' })).toBeNull();
    await toTenons(user);
    const box = screen.getByRole('checkbox', { name: 'Haunched' }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    await user.click(addButton());
    expect(rectTenonsOf(aprons()[0]!).every((t) => t.haunchFrom === undefined)).toBe(true);
    act(() => s().undo());
    cleanup();
    open(squareStoolDocument(), 'Front right', 'Front left');
    await toTenons(user);
    await user.click(screen.getByRole('checkbox', { name: 'Haunched' }));
    await user.click(addButton());
    expect(rectTenonsOf(aprons()[0]!).every((t) => t.haunchInset === 0 && t.haunchLength === 1 / 8)).toBe(true);
    expect(apronOf(world(), aprons()[0]!)!.seated).toBe(true);
  });

  it('fu 755: Through (default off) hides Tenon length and shows Wedged; on, Add writes flush through tenons, wedged when asked', async () => {
    const user = userEvent.setup();
    open(linkedTableDocument(false), 'Front left', 'Front right');
    expect(screen.queryByRole('checkbox', { name: 'Through' })).toBeNull();
    await toTenons(user);
    const box = screen.getByRole('checkbox', { name: 'Through' }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(screen.queryByRole('checkbox', { name: 'Wedged' })).toBeNull();
    expect(screen.queryAllByLabelText('Tenon length')).not.toHaveLength(0);
    await user.click(box);
    expect(screen.queryAllByLabelText('Tenon length')).toHaveLength(0);
    await user.click(screen.getByRole('checkbox', { name: 'Wedged' }));
    await user.click(addButton());
    const ts = rectTenonsOf(aprons()[0]!);
    expect(ts.map((t) => [t.length, t.wedges])).toEqual([[1.5, 2], [1.5, 2]]);
    const f = apronOf(world(), aprons()[0]!);
    expect(f?.joint === 'tenons' && [f.seated, f.through]).toEqual([true, [true, true]]);
  });

  it('fu 755: a bad Tenon length hidden by Through no longer disables Add; Through off brings the field back', async () => {
    const user = userEvent.setup();
    open(linkedTableDocument(false), 'Front left', 'Front right');
    await toTenons(user);
    await user.clear(input('Tenon length'));
    await user.type(input('Tenon length'), 'abc{Enter}');
    expect(addButton()).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Through' }));
    expect(addButton()).not.toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Through' }));
    expect(screen.queryAllByLabelText('Tenon length')).not.toHaveLength(0);
  });

  it('an offset of 1/4" on a 3/4" apron with a 1/4" tenon refuses in the field and disables Add', async () => {
    const user = userEvent.setup();
    open(squareStoolDocument(), 'Front right', 'Front left');
    await toTenons(user);
    await user.clear(input('Offset'));
    await user.type(input('Offset'), '1/4{Enter}');
    expect(input('Offset')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(APRON_TENON_OFFSET_RANGE)).toBeInTheDocument();
    expect(addButton()).toBeDisabled();
    await user.clear(input('Offset'));
    await user.type(input('Offset'), '3/16{Enter}');
    expect(addButton()).toBeEnabled();
  });

  it('an invalid Width keeps Add disabled across a Joint switch', async () => {
    const user = userEvent.setup();
    open(squareStoolDocument(), 'Front right', 'Front left');
    await user.clear(input('Width'));
    await user.type(input('Width'), 'abc{Enter}');
    expect(addButton()).toBeDisabled();
    await toTenons(user);
    expect(input('Width')).toHaveAttribute('aria-invalid', 'true');
    expect(addButton()).toBeDisabled();
  });

  it('an offset left out of range by a later Tenon edit shows the sentence and disables Add', async () => {
    const user = userEvent.setup();
    open(squareStoolDocument(), 'Front right', 'Front left');
    await toTenons(user);
    expect(addButton()).toBeEnabled();
    await user.clear(input('Tenon'));
    await user.type(input('Tenon'), '1/2{Enter}');
    expect(screen.getByText(APRON_TENON_OFFSET_RANGE)).toBeInTheDocument();
    expect(addButton()).toBeDisabled();
    await user.clear(input('Tenon'));
    await user.type(input('Tenon'), '1/4{Enter}');
    expect(screen.queryByText(APRON_TENON_OFFSET_RANGE)).toBeNull();
    expect(addButton()).toBeEnabled();
  });

  it('linked legs whose aprons\' outsides face opposite ways (AT-SD10): Offset defaults to 0 and Tenon length to 1/2"; all four add at the defaults; 8 joints', async () => {
    const user = userEvent.setup();
    open(linkedTableDocument(), 'Front left', 'Front right');
    for (const [a, b] of [['Front left', 'Front right'], ['Back left', 'Back right'], ['Front right', 'Back right'], ['Front left', 'Back left']] as const) {
      select(a, b);
      if ((screen.getByLabelText('Apron joint') as HTMLSelectElement).value !== 'tenons') await toTenons(user);
      expect(input('Offset').value, `${a}-${b}`).toBe('0"');
      expect(input('Tenon length').value, `${a}-${b}`).toBe('1/2"');
      await user.click(addButton());
      expect(screen.queryByRole('alert'), `${a}-${b}`).toBeNull();
    }
    expect(aprons()).toHaveLength(4);
    expect(mortiseJoints(flatDocument(s().doc))).toHaveLength(8);
  });

  it('linked legs: a typed Offset 1/8" refuses with the link sentence and writes nothing', async () => {
    const user = userEvent.setup();
    open(linkedTableDocument(), 'Front left', 'Front right');
    await toTenons(user);
    await user.clear(input('Offset'));
    await user.type(input('Offset'), '1/8{Enter}');
    await user.click(addButton());
    expect(screen.getByRole('alert')).toHaveTextContent(apronLinkedOutsides('Front left', 'Back left'));
    expect(aprons()).toHaveLength(0);
    expect(s().past).toHaveLength(0);
  });

  it('the readout of a tenoned apron prints its tenons and side', async () => {
    const user = userEvent.setup();
    open(squareStoolDocument(), 'Front right', 'Front left');
    await toTenons(user);
    await user.click(addButton());
    expect(screen.getByText(/· tenons 1\/4" × 2-1\/4" × 1\/2" at each end, offset 1\/8" toward the /)).toBeInTheDocument();
  });
});

describe('the apron readout', () => {
  it('stale after a leg edit: the sentence and Fit the apron again; Fit clears it', async () => {
    const user = userEvent.setup();
    open(squareStoolDocument(), 'Front right', 'Front left');
    await user.click(addButton());
    expect(screen.queryByRole('button', { name: 'Fit the apron again' })).toBeNull();
    act(() => {
      const all = ['Front left', 'Front right', 'Back left', 'Back right'].map(id);
      expect(s().setLean(all, { rake: 10 }, { keepSign: true })).toBeNull();
      expect(s().levelEnds(id('Front right'))).toBeNull();
      expect(s().levelEnds(id('Front left'))).toBeNull();
    });
    expect(screen.getByText(apronStale('Front left', 'Front right'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fit the apron again' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Fit the apron again' })).toBeNull();
    expect(apronOf(world(), aprons()[0]!)!.seated).toBe(true);
  });

  it('fu 719: a Fit that shortens the tenons says so, and an undo retires the note', async () => {
    const user = userEvent.setup();
    open(tenonStoolDocument(), 'Apron');
    act(() => {
      expect(s().setLean(['Front left', 'Front right', 'Back left', 'Back right'].map(id), { rake: 10 }, { keepSign: true })).toBeNull();
      s().levelEnds(id('Front right'));
      s().levelEnds(id('Front left'));
    });
    await user.click(screen.getByRole('button', { name: 'Fit the apron again' }));
    expect(screen.queryByRole('alert')).toBeNull();
    const note = apronTenonsShortened(7 / 16, s().doc.units);
    expect(note).toBe('Fitted with the tenons shortened to 7/16", so the mortises clear.');
    expect(screen.getByText(note)).toBeInTheDocument();
    expect(rectTenonsOf(aprons()[0]!).map((t) => t.length)).toEqual([7 / 16, 7 / 16]);
    act(() => s().undo());
    expect(screen.queryByText(note)).toBeNull();
  });

  it('a refused Fit shows the store\'s sentence as an alert', async () => {
    const user = userEvent.setup();
    open(squareStoolDocument(), 'Front right', 'Front left');
    await user.click(addButton());
    act(() => {
      s().setLean(['Front left', 'Front right', 'Back left', 'Back right'].map(id), { rake: 10 }, { keepSign: true });
      s().levelEnds(id('Front right'));
      s().levelEnds(id('Front left'));
    });
    useStore.setState({ fitApron: () => 'Refused for the test.' });
    await user.click(screen.getByRole('button', { name: 'Fit the apron again' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Refused for the test.');
  });
});

describe('the Apron section, Loose tenon (apron loose tenon spec §5.4)', () => {
  afterEach(cleanup);
  const joint = () => screen.getByLabelText('Apron joint') as HTMLSelectElement;
  it('the Joint select offers Loose tenon; choosing it shows the three picks and hides the other joints\' fields', async () => {
    open(linkedTableDocument(false), 'Front left', 'Front right');
    expect([...joint().options].map((o) => o.text)).toContain('Loose tenon');
    await userEvent.selectOptions(joint(), 'loose');
    expect(screen.getByLabelText('Tenon')).toBeInTheDocument();
    expect(screen.getByLabelText('Tenon material')).toBeInTheDocument();
    expect(screen.getByLabelText('Mortise ends')).toBeInTheDocument();
    expect(screen.queryByLabelText('Dowels')).toBeNull();
    expect(screen.queryByLabelText('Offset')).toBeNull();
    expect(screen.queryByLabelText('Tenon length')).toBeNull();
  });
  it('Add apron with a Domino picked writes the size on the new apron\'s mortises', async () => {
    open(linkedTableDocument(false), 'Front left', 'Front right');
    await userEvent.selectOptions(joint(), 'loose');
    await userEvent.selectOptions(screen.getByLabelText('Tenon'), '5x30');
    await userEvent.click(addButton());
    expect(aprons()).toHaveLength(1);
    const ms = aprons()[0]!.mortises ?? [];
    expect(ms).toHaveLength(2);
    for (const m of ms) expect(m.domino).toBe('5x30');
  });
  it('a picked custom material that leaves the catalog resets to Same as the part, in the section\'s own render (final review I1)', async () => {
    const ash = { id: 'm-s-ash1', label: 'Ash', color: '#d8c8a8', kind: 'solid' as const };
    const base = linkedTableDocument(false);
    const doc: SloydDocument = { ...base, materials: [ash],
      boards: [...base.boards, createBoard({ id: 'X', name: 'Spare', length: 10, width: 4, thickness: 0.75, position: [60, 0, 0], material: ash.id })] };
    open(doc, 'Front left', 'Front right');
    await userEvent.selectOptions(joint(), 'loose');
    const material = () => screen.getByLabelText('Tenon material') as HTMLSelectElement;
    await userEvent.selectOptions(material(), 'Ash');
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    act(() => { s().updateBoard('X', { material: 'pine' }); });
    expect(err.mock.calls.flat().join(' ')).not.toMatch(/while rendering a different component/);
    err.mockRestore();
    expect(material().value).toBe('');
    await userEvent.click(addButton());
    for (const m of aprons()[0]!.mortises ?? []) expect(m.material).toBeUndefined();
  });

  it('a refusal shows as the alert; switching the joint clears it', async () => {
    // Legs on a diagonal: the frame's not-square refusal, through the loose branch.
    open(linkedTableDocument(false), 'Front left', 'Back right');
    await userEvent.selectOptions(joint(), 'loose');
    await userEvent.click(addButton());
    const said = screen.getByRole('alert').textContent!;
    expect(said.length).toBeGreaterThan(0);
    await userEvent.selectOptions(joint(), 'dowels');
    expect(screen.queryByText(said)).toBeNull();
  });
});
