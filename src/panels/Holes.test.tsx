import { readFileSync } from 'node:fs';
import type { Cut } from '../document/types';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument, defaultProfile, migrateDocument, worldParts } from '../document/document';
import { isSocketOf } from '../document/legSockets';
import { stoolDocument, stoolLegs, stoolSeat } from '../document/stoolFixture';
import type { Board } from '../document/document';
import { ARCH } from '../document/curveFixtures';
import { Properties } from './Properties';
import { holeLengthText } from '../document/holeText';
import { slopeOf } from '../document/lean';
import { CAM, BOLT, camPart } from '../document/camBoltFixtures';
import { mm } from '../document/holes';
import { formatLength, IMPERIAL } from '../units/length';
import { camPairRows } from '../document/camBolt';
import { holeFaults } from '../document/holeFaults';
import { CAM_PAIR_ALONG, CAM_PAIR_ALONG_DIFFERS, CAM_PAIR_PARTIAL, CAM_PAIR_SEPARATED } from '../document/holeText';

const side = (over: Partial<Board> = {}) => createBoard({ id: 'side', name: 'Side', length: 30, width: 11.25, thickness: 0.75, ...over });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard('side');
  render(<Properties />);
};
const add = async (user: ReturnType<typeof userEvent.setup>, item: string) => {
  await user.click(screen.getByRole('button', { name: '+ Add hole' }));
  await user.click(screen.getByRole('button', { name: item }));
};
const rows = () => (useStore.getState().doc.boards[0] as Board).holes;

describe('the Holes section', () => {
  it('adds a shelf-pin row and shows its bench line', async () => {
    const user = userEvent.setup();
    open(side());
    await add(user, 'Shelf-pin row');
    expect(rows()[0]).toMatchObject({ count: 21, station: 2 });
    expect(screen.getByText(/^Row of 21 holes 1\/4" dia × 3\/8" deep/)).toBeInTheDocument();
    // Every shows the pitch at 1/64 at least, as the bench line does (spec §4.1, amended): 32 mm = 81/64 at 1/64,
    // where the document's 1/16 would read 1-1/4".
    expect(screen.getByLabelText('Every')).toHaveValue('1-17/64"');
  });
  it('the Angles menu is still "+ Add" (two popovers do not collide)', () => {
    open(side());
    expect(screen.getByRole('button', { name: '+ Add' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Add hole' })).toBeInTheDocument();
  });
  it('refuses a count that runs off the part, keeping the stored count and focus', async () => {
    const user = userEvent.setup();
    open(side());
    await add(user, 'Shelf-pin row');
    const count = screen.getByLabelText('Count');
    await user.clear(count); await user.type(count, '24{Enter}');
    expect(rows()[0]!.count).toBe(21);
    expect(screen.getByRole('alert')).toHaveTextContent('Puts hole 24 past the length max end');
    // Ruling R6: the refused field keeps what was typed, and focus, rather than reading 24 beside "Row of 21".
    expect(count).toHaveFocus();
    expect(count).toHaveValue('24');
  });
  it('a refused Count keeps its own error through a sibling\'s successful edit, and an untouched blur commits nothing (ruling R7)', async () => {
    const user = userEvent.setup();
    open(side());
    await add(user, 'Shelf-pin row');
    const count = screen.getByLabelText('Count');
    await user.clear(count); await user.type(count, '24{Enter}');
    expect(count).toHaveFocus();
    // A valid First at edit (1-1/2": the last of 21 at 1.5 + 20 x 32mm = 26.7" still fits) succeeds beside it.
    const first = screen.getByLabelText('First at');
    await user.clear(first); await user.type(first, '1-1/2{Enter}');
    expect(rows()[0]!.station).toBe(1.5);
    expect(count).toHaveValue('24');
    expect(count).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Puts hole 24 past the length max end');
    expect(rows()[0]!.count).toBe(21);
    // Focus and blur Count with nothing typed: no silent commit.
    await user.click(count);
    await user.tab();
    expect(rows()[0]!.count).toBe(21);
  });
  it('accepts 23, the most that fit', async () => {
    const user = userEvent.setup();
    open(side());
    await add(user, 'Shelf-pin row');
    const count = screen.getByLabelText('Count');
    await user.clear(count); await user.type(count, '23{Enter}');
    expect(rows()[0]!.count).toBe(23);
  });
  it('a row a resize faulted shows a note, and an edit that removes the fault is accepted (Review Focus 2)', async () => {
    const user = userEvent.setup();
    open(side());
    await add(user, 'Shelf-pin row');
    act(() => useStore.getState().updateBoard('side', { length: 26 }));
    expect(rows()[0]!.count).toBe(21);                                     // kept, never trimmed
    // At length 26 hole k (1-based) breaks out when 2 + (k-1)·32mm + 1/8 > 26: k = 20 and 21. The note names the first.
    expect(screen.getByText(/^Hole 20 runs past the length max end at this size\. \(and 1 more\)$/)).toBeInTheDocument();
    const count = screen.getByLabelText('Count');
    await user.clear(count); await user.type(count, '20{Enter}');      // still faulted (hole 20) but ADDS nothing
    expect(rows()[0]!.count).toBe(20);
  });
  it('Through hides Depth and stores through; unchecking restores a depth', async () => {
    const user = userEvent.setup();
    open(side());
    await add(user, 'Hole');
    await user.click(screen.getByLabelText('Through'));
    expect(rows()[0]!.depth).toBe('through');
    expect(screen.queryByLabelText('Depth')).toBeNull();
    await user.click(screen.getByLabelText('Through'));
    expect(rows()[0]!.depth).toBe(0.375);
  });
  it('unchecking Through on an end-grain row seeds a bench depth, not half the part (final review 3)', async () => {
    // A dowel bore in the length max end of a 30" rail: half the face dimension would be 15"; the seed is capped at 1/2".
    const user = userEvent.setup();
    const dowel = { id: 'h1', face: 'length', from: 'max', diameter: 0.375, depth: 'through', along: 'width', alongFrom: 'min',
      station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 } as const;
    open(side({ holes: [dowel] }));
    await user.click(screen.getByLabelText('Through'));
    expect(rows()[0]!.depth).toBe(0.5);
  });
  it('accepts a metric pitch exactly', async () => {
    const user = userEvent.setup();
    open(side());
    await add(user, 'Shelf-pin row');
    const every = screen.getByLabelText('Every');
    await user.clear(every); await user.type(every, '30mm{Enter}');     // 21 holes at 30 mm: last centre 25.6" on 30"
    expect(rows()[0]!.pitch).toBe(30 / 25.4);
  });
  it('adds a hinge cup; its line prints the millimetres', async () => {
    const user = userEvent.setup();
    open(side({ length: 20, width: 15 }));
    await add(user, 'Hinge cup');
    expect(rows()[0]).toMatchObject({ diameter: 35 / 25.4, depth: 0.5, station: 3, count: 1 });
    expect(screen.getByText(/^Hole 1-3\/8" \(35 mm\) dia × 1\/2" deep/)).toBeInTheDocument();
  });
  it('withholds the hinge cup on stock too thin for a 1/2" cup', async () => {
    const user = userEvent.setup();
    open(side({ length: 20, width: 15, thickness: 0.5 }));
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.queryByRole('button', { name: 'Hinge cup' })).toBeNull();
  });
  it('lists a Cam lock for each end and a Cam bolt bore; a Cam lock is two rows in one undo entry', async () => {
    const user = userEvent.setup();
    open(side());
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.getByRole('button', { name: 'Cam lock, right end' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cam bolt bore' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cam lock, left end' }));
    expect(rows()).toHaveLength(2);
    act(() => useStore.getState().undo());
    expect(rows()).toHaveLength(0);
  });
  it('a Cam lock adds the marked `Cam fittings` type in its own undo entry when none is marked (fu 600); never links to it', async () => {
    const user = userEvent.setup();
    open(side());
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    await user.click(screen.getByRole('button', { name: 'Cam lock, left end' }));
    const types = useStore.getState().doc.hardwareTypes;
    expect(types).toHaveLength(1);
    expect(types[0]).toMatchObject({ name: 'Cam fittings', cam: true });
    act(() => useStore.getState().undo());
    expect(useStore.getState().doc.hardwareTypes).toEqual([]);
  });
  it('names the metric hardware in an imperial project, as the Hinge cup does (browser check 1)', async () => {
    const user = userEvent.setup();
    open(side());
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.getByText('15 mm cam and 8 mm bolt bore, 24 mm in from the left end')).toBeInTheDocument();
    expect(screen.getByText('5 mm bore, 12 mm deep, centred on the broad face')).toBeInTheDocument();
  });
  const dado = (over: Partial<Cut>) => ({
    id: 'd', face: 'thickness', across: 'width', stopMin: 0, stopMax: 0, ...over,
  }) as Board['cuts'][number];
  it('withholds the min-end (left) Cam lock when only its bolt row would fault (a dado the bolt runs through)', async () => {
    const user = userEvent.setup();
    open(side({ cuts: [dado({ from: 'min', offset: 0.3, width: 0.2, depth: 0.3 })] }));
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.queryByRole('button', { name: 'Cam lock, left end' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cam lock, right end' })).toBeInTheDocument();
  });
  it('withholds the min-end (left) Cam lock when only its cam row would fault (a dado under the cam)', async () => {
    const user = userEvent.setup();
    open(side({ cuts: [dado({ from: 'max', offset: 0.9, width: 0.2, depth: 0.1 })] }));
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.queryByRole('button', { name: 'Cam lock, left end' })).toBeNull();
  });
  it('the max-end (right) Cam lock enters both rows from the max end', async () => {
    const user = userEvent.setup();
    open(side());
    await add(user, 'Cam lock, right end');
    expect(rows()).toHaveLength(2);
    expect(rows()[0]).toMatchObject({ acrossFrom: 'max' });
    expect(rows()[1]).toMatchObject({ from: 'max' });
  });
  it('fu 606: a Cam lock names its end by the world direction it faces — half-turned, the left end is the MAX end', async () => {
    const user = userEvent.setup();
    open(side({ rotation: 180 }));
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.getByText('15 mm cam and 8 mm bolt bore, 24 mm in from the left end')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cam lock, left end' }));
    expect(rows()).toHaveLength(2);
    expect(rows()[0]).toMatchObject({ acrossFrom: 'max' });
    expect(rows()[1]).toMatchObject({ from: 'max' });
  });
  it('fu 606: on an upright part the Cam locks are the bottom and top ends', async () => {
    const user = userEvent.setup();
    open(side({ posture: 'upright' }));
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.getByRole('button', { name: 'Cam lock, bottom end' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cam lock, top end' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cam lock, bottom end' }));
    expect(rows()[1]).toMatchObject({ from: 'min' });
  });
  it('adds a Cam bolt bore', async () => {
    const user = userEvent.setup();
    open(side());
    await add(user, 'Cam bolt bore');
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({ diameter: 5 / 25.4, depth: 12 / 25.4 });
  });
  it('withholds the Cam lock on 1/4" stock, where the 8 mm bolt is wider than the part', async () => {
    const user = userEvent.setup();
    open(side({ thickness: 0.25 }));
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.queryByRole('button', { name: /^Cam lock/ })).toBeNull();
  });
  it('withholds a preset that would fault on this part', async () => {
    const user = userEvent.setup();
    open(side({ length: 3, width: 3 }));
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.queryByRole('button', { name: 'Shelf-pin row' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Hole' })).toBeInTheDocument();
  });
  it('withholds a preset that exists but would fault: 3/8" pins in 3/8" stock are too deep', async () => {
    // The 3x3 case above has no preset at all (null); this one has 21 pins whose depth equals the stock (too-deep's
    // >= rule), so only fits() withholds it. The Hole preset is through on stock 1/2" or thinner, so it is offered.
    const user = userEvent.setup();
    open(side({ thickness: 0.375 }));
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.queryByRole('button', { name: 'Shelf-pin row' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Hole' })).toBeInTheDocument();
  });
  it('withholds both presets on a part narrower than the bit, and says so instead of an empty menu', () => {
    // 10 x 0.2 x 0.2: the broad face is thickness (a tie goes to the later), across is width 0.2, so a centred 1/4" bore
    // (radius 1/8 > 0.1) breaks out of the width sides for the Hole and every pin.
    open(side({ length: 10, width: 0.2, thickness: 0.2 }));
    expect(screen.queryByRole('button', { name: '+ Add hole' })).toBeNull();
    expect(screen.getByText('No hole preset fits this part.')).toBeInTheDocument();
  });
  it('a single hole becomes a row: raising Count seeds a 32 mm pitch in the same edit (ruling R5)', async () => {
    const user = userEvent.setup();
    open(side());
    await add(user, 'Hole');
    expect(rows()[0]!.pitch).toBe(0);
    const count = screen.getByLabelText('Count');
    await user.clear(count); await user.type(count, '3{Enter}');
    expect(rows()[0]).toMatchObject({ count: 3, pitch: 32 / 25.4 });
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('a bore 32 mm or wider seeds twice its diameter (ruling R5)', async () => {
    const user = userEvent.setup();
    const big = { id: 'h1', face: 'thickness', from: 'max', diameter: 1.5, depth: 0.5, along: 'length', alongFrom: 'min',
      station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 5 } as const;
    open(side({ holes: [big] }));
    const count = screen.getByLabelText('Count');
    await user.clear(count); await user.type(count, '2{Enter}');
    expect(rows()[0]).toMatchObject({ count: 2, pitch: 3 });
  });
  it('Every is hidden at count 1 and shown at 2', async () => {
    const user = userEvent.setup();
    open(side());
    await add(user, 'Hole');
    expect(screen.queryByLabelText('Every')).toBeNull();
    const count = screen.getByLabelText('Count');
    await user.clear(count); await user.type(count, '2{Enter}');
    expect(screen.getByLabelText('Every')).toHaveValue('1-17/64"');
  });
  it.each([
    ['1.5', 'Enter a whole number of holes, e.g. 12'],
    ['0', 'Must be at least 1'],
    ['501', 'Must be at most 500'],
  ])('Count refuses %s and keeps the stored count', async (typed, message) => {
    const user = userEvent.setup();
    open(side());
    await add(user, 'Shelf-pin row');
    const count = screen.getByLabelText('Count');
    await user.clear(count); await user.type(count, `${typed}{Enter}`);
    expect(rows()[0]!.count).toBe(21);
    expect(screen.getByRole('alert')).toHaveTextContent(message);
  });
  it('a face change onto the row\'s direction swaps the two', async () => {
    // A hole 1/2" along the length and 1/2" in from the width min side, 1/4" deep. Moved onto the length min end, the row
    // now runs along the thickness (the old face): 1/2" along 3/4" stock and 1/4" into a 30" length both fit.
    const user = userEvent.setup();
    const h = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.25, along: 'length', alongFrom: 'min',
      station: 0.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.5 } as const;
    open(side({ holes: [h] }));
    await user.selectOptions(screen.getByLabelText('Face'), 'length|min');
    expect(rows()[0]).toMatchObject({ face: 'length', from: 'min', along: 'thickness', acrossFrom: 'min', inset: 0.5 });
  });
  it('too-deep is a row-level fault: noted once, and the count can still change', async () => {
    const user = userEvent.setup();
    const deep = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 1, along: 'length', alongFrom: 'min',
      station: 2, count: 21, pitch: 32 / 25.4, acrossFrom: 'min', inset: 1.5 } as const;
    open(side({ holes: [deep] }));
    expect(screen.getByText('The holes are deeper than the thickness at this size.')).toBeInTheDocument();
    const count = screen.getByLabelText('Count');
    await user.clear(count); await user.type(count, '22{Enter}');
    expect(rows()[0]!.count).toBe(22);
  });
  it('a row thinned under its depth: the bench line and the note both count too-deep once (final review 1)', () => {
    const pins = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min',
      station: 2, count: 21, pitch: 32 / 25.4, acrossFrom: 'min', inset: 1.5 } as const;
    open(side({ thickness: 0.375, holes: [pins] }));
    expect(screen.getByText(/ — check: the holes are deeper than the thickness$/)).toBeInTheDocument();
    expect(screen.getByText('The holes are deeper than the thickness at this size.')).toBeInTheDocument();
    expect(screen.queryByText(/more\)$/)).toBeNull();
  });
  it('the Shelf-pin row names its real direction', async () => {
    const user = userEvent.setup();
    open(side({ length: 10, width: 30 }));
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.getByText('¼" pins every 32 mm along the width')).toBeInTheDocument();
  });
  it('a row label reads "Row of 6", not capitalised word by word like a cut kind (final review 7)', () => {
    // jsdom applies no stylesheet, so the label is pinned two ways: the span carries hole-label beside cut-label, and
    // styles.css gives that pair text-transform: none (cut-label's capitalize would print "Row Of 6"). Not `?raw`:
    // Vitest hands CSS back as '' (palette.test.ts reads it the same way).
    const six = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min',
      station: 2, count: 6, pitch: 32 / 25.4, acrossFrom: 'min', inset: 1.5 } as const;
    open(side({ holes: [six] }));
    const label = screen.getByText('Row of 6');
    expect(label).toHaveClass('cut-label', 'hole-label');
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toMatch(/\.cut-label\.hole-label\s*\{[^}]*text-transform:\s*none;/);
  });
  it('removes a row', async () => {
    const user = userEvent.setup();
    open(side());
    await add(user, 'Hole');
    await user.click(screen.getByRole('button', { name: /Remove hole row/ }));
    expect(rows()).toEqual([]);
  });
  it('a metric project shows a shelf-pin row\'s Every and Diameter in mm (spec R7)', async () => {
    const user = userEvent.setup();
    open(side());
    act(() => useStore.getState().setUnitsDisplay('metric-mm'));
    await add(user, 'Shelf-pin row');
    expect(screen.getByLabelText('Every')).toHaveValue('32 mm');
    expect(screen.getByLabelText('Diameter')).toHaveValue('6.4 mm');
  });
  // fu 1019: Depth and Head depth read to 0.1 mm in metric, as Diameter does (they read whole mm: 14.5 showed `15 mm`).
  it('a metric project shows Depth and Head depth to 0.1 mm; imperial reads as before (fu 1019)', () => {
    const row = { id: 'h', face: 'thickness' as const, from: 'max' as const, along: 'length' as const, alongFrom: 'min' as const, station: 2, count: 1, pitch: 0,
      acrossFrom: 'min' as const, inset: 1, diameter: mm(8), depth: mm(14.5), head: 'counterbore' as const, headDiameter: mm(15), headDepth: mm(6.5) };
    open(side({ holes: [row] }));
    const imperial = [screen.getByLabelText('Depth'), screen.getByLabelText('Head depth')].map((i) => (i as HTMLInputElement).value);
    expect(imperial).toEqual([formatLength(mm(14.5), IMPERIAL), formatLength(mm(6.5), IMPERIAL)]);
    act(() => useStore.getState().setUnitsDisplay('metric-mm'));
    expect(screen.getByLabelText('Depth')).toHaveValue('14.5 mm');
    expect(screen.getByLabelText('Head depth')).toHaveValue('6.5 mm');
  });
  it('Every and Diameter are the bench line\'s own strings, in either units (one formatter, inv 19)', async () => {
    const user = userEvent.setup();
    open(side());
    await add(user, 'Shelf-pin row');
    const r = rows()[0]!;
    for (const display of ['imperial-fractional', 'metric-mm'] as const) {
      act(() => useStore.getState().setUnitsDisplay(display));
      const units = useStore.getState().doc.units;
      expect(screen.getByLabelText('Every')).toHaveValue(holeLengthText(r.pitch, units, 'pitch'));
      expect(screen.getByLabelText('Diameter')).toHaveValue(holeLengthText(r.diameter, units, 'diameter'));
    }
    expect(screen.getByLabelText('Every')).toHaveValue('32 mm');
    act(() => useStore.getState().setUnitsDisplay('imperial-fractional'));
    expect(screen.getByLabelText('Every')).toHaveValue('1-17/64"');
  });
  it('an edit that puts a hole into a curve\'s waste is refused in words, keeping the stored inset (curves Task 10)', async () => {
    const user = userEvent.setup();
    const bore = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.5, depth: 'through', along: 'length', alongFrom: 'min',
      station: 15, count: 1, pitch: 0, acrossFrom: 'min', inset: 3 } as const;
    open(side({ width: 5, curves: [ARCH], holes: [bore] }));
    const inset = screen.getByLabelText('In from');
    await user.clear(inset); await user.type(inset, '1{Enter}');            // the arch's waste runs to v = 1.5 at 15"
    expect(rows()[0]!.inset).toBe(3);
    expect(screen.getByRole('alert')).toHaveTextContent('Puts hole 1 into the arch — move it first.');
  });
  // Task 7 fix round 2 (R3): a hole edited into an edge profile's waste names the profile, never "the rounded corner".
  it.each([['roundover', '0.1', 'the roundover'], ['cove', '0.3', 'the cove']] as const)(
    'an edit that puts a hole into a %s profile\'s waste names it', async (kind, to, word) => {
      const user = userEvent.setup();
      const bore = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.0625, depth: 0.0625, along: 'length', alongFrom: 'min',
        station: 15, count: 1, pitch: 0, acrossFrom: 'max', inset: 0.5 } as const;
      const b = side();
      open({ ...b, holes: [bore], curves: [{ id: 'p1', ...defaultProfile(b, kind) }] });
      const inset = screen.getByLabelText('In from');
      await user.clear(inset); await user.type(inset, `${to}{Enter}`);
      expect(rows()[0]!.inset).toBe(0.5);
      expect(screen.getByRole('alert')).toHaveTextContent(`Puts hole 1 into ${word} — move it first.`);
    });
  // Whole-branch review, finding 2: an edge breaks-out and a curve breaks-out are different faults (faultKey names the
  // curve), so a hole ALREADY past an edge is still refused into the arch's waste — and one already in both may be edited.
  const pastEdge = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.5, depth: 'through', along: 'length', alongFrom: 'min',
    station: 15, count: 1, pitch: 0, acrossFrom: 'max', inset: 0.1 } as const;   // runs past the width max side
  it('a hole already past an edge is still refused into the arch\'s waste (finding 2)', async () => {
    const user = userEvent.setup();
    open(side({ width: 5, curves: [ARCH], holes: [pastEdge] }));
    await user.selectOptions(document.getElementById('hole-side-h1')!, 'min');   // 0.1" in from the arched side, at 15"
    expect(rows()[0]!.acrossFrom).toBe('max');
    expect(screen.getByRole('alert')).toHaveTextContent('Puts hole 1 into the arch — move it first.');
  });
  it('a hole already past an edge AND in the arch\'s waste can still be edited (it adds no fault)', async () => {
    const user = userEvent.setup();
    open(side({ width: 5, curves: [ARCH], holes: [{ ...pastEdge, acrossFrom: 'min' }] }));
    const dia = screen.getByLabelText('Diameter');
    await user.clear(dia); await user.type(dia, '3/8{Enter}');
    expect(rows()[0]!.diameter).toBe(0.375);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('preset details read the project units (presets minors 3)', () => {
  it('imperial keeps its text; metric reads mm', async () => {
    const user = userEvent.setup();
    open(side());
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.getByText('¼" pins every 32 mm along the length')).toBeInTheDocument();
    expect(screen.getByText('35 mm cup, ½" deep, 22.5 mm in from the edge')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    act(() => useStore.getState().setUnitsDisplay('metric-mm'));
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.getByText('6.4 mm pins every 32 mm along the length')).toBeInTheDocument();
    expect(screen.getByText('35 mm cup, 12.7 mm deep, 22.5 mm in from the edge')).toBeInTheDocument();
  });
});

// Angled holes §4 (Task 9): a row's tilt is two magnitude fields, each with the end or side it leans toward.
describe('tilting a row', () => {
  const H = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min',
    station: 6, count: 1, pitch: 0, acrossFrom: 'min', inset: 4 } as const;
  const T = (deg: number) => Math.tan((deg * Math.PI) / 180);

  it('a square row reads 0 in both, with no readout', () => {
    open(side({ holes: [H] }));
    expect(screen.getByLabelText('Tilt toward end')).toHaveValue('0.0°');
    expect(screen.getByLabelText('Tilt toward side')).toHaveValue('0.0°');
    expect(screen.queryByText(/off square ·/)).toBeNull();
  });

  it('Tilt toward end 10 with the far-end select writes tiltAlong = tan 10° and leaves tiltAcross untouched', async () => {
    const user = userEvent.setup();
    const c = -T(5) / 3;
    open(side({ holes: [{ ...H, tiltAcross: c }] }));
    await user.selectOptions(screen.getByLabelText('Tilt end'), 'max');
    const f = screen.getByLabelText('Tilt toward end');
    await user.clear(f); await user.type(f, '10{Enter}');
    expect(rows()[0]!.tiltAlong).toBe(slopeOf(10));
    expect(rows()[0]!.tiltAcross).toBe(c);
    expect(useStore.getState().past.length).toBe(1);
  });

  it('the near-end select leans it the other way; switching the select on a tilted row negates the slope exactly', async () => {
    const user = userEvent.setup();
    open(side({ holes: [H] }));
    await user.selectOptions(screen.getByLabelText('Tilt end'), 'min');
    const f = screen.getByLabelText('Tilt toward end');
    await user.clear(f); await user.type(f, '10{Enter}');
    expect(rows()[0]!.tiltAlong).toBe(-slopeOf(10));
    expect(screen.getByLabelText('Tilt end')).toHaveValue('min');
    await user.selectOptions(screen.getByLabelText('Tilt end'), 'max');
    expect(rows()[0]!.tiltAlong).toBe(slopeOf(10));
    // A typed magnitude keeps the stored direction.
    await user.clear(f); await user.type(f, '12{Enter}');
    expect(rows()[0]!.tiltAlong).toBe(slopeOf(12));
  });

  it('Tilt toward side writes tiltAcross toward the side named', async () => {
    const user = userEvent.setup();
    open(side({ holes: [{ ...H, acrossFrom: 'max' }] }));
    await user.selectOptions(screen.getByLabelText('Tilt side'), 'min');
    const f = screen.getByLabelText('Tilt toward side');
    await user.clear(f); await user.type(f, '20{Enter}');
    expect(rows()[0]!.tiltAcross).toBe(slopeOf(20));   // min is the far side from acrossFrom 'max'
    expect('tiltAlong' in rows()[0]!).toBe(false);
  });

  it('typing both angles back to 0 leaves no tilt key', async () => {
    const user = userEvent.setup();
    open(side({ holes: [{ ...H, tiltAlong: T(10), tiltAcross: T(5) }] }));
    for (const label of ['Tilt toward end', 'Tilt toward side']) {
      const f = screen.getByLabelText(label);
      await user.clear(f); await user.type(f, '0{Enter}');
    }
    expect(Object.keys(rows()[0]!).some((k) => k.startsWith('tilt'))).toBe(false);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('changing From keeps the bore\'s direction (retilt): the stored slope flips with the flag', async () => {
    const user = userEvent.setup();
    open(side({ holes: [{ ...H, tiltAlong: T(10), tiltAcross: T(5) }] }));
    await user.selectOptions(screen.getByLabelText('From'), 'max');
    expect(rows()[0]).toMatchObject({ alongFrom: 'max', tiltAlong: -T(10), tiltAcross: T(5) });
    // The select still names the same end of the part (the bit still leans toward the length max end).
    expect(screen.getByLabelText('Tilt end')).toHaveValue('max');
  });

  it('a diameter edit keeps the tilt exactly; the other entry side keeps the line (slopes negated); a face change is a new bore (square)', async () => {
    const user = userEvent.setup();
    open(side({ holes: [{ ...H, station: 0.375, tiltAlong: T(10), tiltAcross: T(5) }] }));
    const d = screen.getByLabelText('Diameter');
    await user.clear(d); await user.type(d, '3/8{Enter}');
    expect(rows()[0]).toMatchObject({ diameter: 0.375, tiltAlong: T(10), tiltAcross: T(5) });
    // Final review F2: entering from the other side of the same face keeps the bore's angle through the wood.
    await user.selectOptions(screen.getByLabelText('Face'), 'thickness|min');
    expect(rows()[0]).toMatchObject({ from: 'min', tiltAlong: -T(10), tiltAcross: -T(5) });
    // A new face is a new bore (ruling T2c): square.
    await user.selectOptions(screen.getByLabelText('Face'), 'length|min');
    expect(rows()[0]!.face).toBe('length');
    expect(Object.keys(rows()[0]!).some((k) => k.startsWith('tilt'))).toBe(false);
  });

  it('the readout on a tilted row: the angle off square and the sightline from the along dimension', () => {
    open(side({ holes: [{ ...H, tiltAlong: 0.2, tiltAcross: 0.15 }] }));
    // atan(hypot(0.2, 0.15)) = atan(0.25) = 14.04°; atan2(0.15, 0.2) = 36.87°.
    expect(screen.getByText('Bore 14.0° off square · sightline 36.9° from the length')).toBeInTheDocument();
  });

  it('a tilt past 45° in all is refused as the field\'s own error, nothing stored', async () => {
    const user = userEvent.setup();
    open(side({ holes: [{ ...H, tiltAlong: T(40) }] }));
    const f = screen.getByLabelText('Tilt toward side');
    await user.clear(f); await user.type(f, '40{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent("The bore can't tilt past 45° in all — reduce an angle.");
    expect(f).toHaveValue('40');
    expect('tiltAcross' in rows()[0]!).toBe(false);
  });

  it('a holed leaning part shows the Holes section working: a row can be tilted there too', async () => {
    const user = userEvent.setup();
    open(side({ length: 16, width: 1.5, thickness: 1.25, posture: 'upright', lean: { x: T(12), z: T(8), face: 'width' },
      holes: [{ ...H, face: 'width', from: 'min', station: 4, inset: 0.625 }] }));
    const f = screen.getByLabelText('Tilt toward end');
    await user.clear(f); await user.type(f, '10{Enter}');
    expect(rows()[0]!.tiltAlong).toBe(slopeOf(10));
  });
});

describe('Bore leg sockets (angled holes §5)', () => {
  const openPart = (doc: ReturnType<typeof stoolDocument>, name: string) => {
    useStore.getState().replaceDocument(doc);
    const id = worldParts(useStore.getState().doc).find((b) => b.name === name)!.id;
    useStore.getState().selectBoard(id);
    render(<Properties />);
    return id;
  };
  const seat = () => worldParts(useStore.getState().doc).find((b) => b.name === 'Seat')!;

  it('the button shows on a part with leaning legs under it, and bores a socket per leg', async () => {
    const user = userEvent.setup();
    openPart(stoolDocument(), 'Seat');
    expect(screen.getByLabelText('Socket diameter')).toHaveValue('1"');
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    expect(seat().holes).toHaveLength(4);
    expect(seat().holes.every((r) => r.diameter === 1 && r.depth === 'through')).toBe(true);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('the typed diameter is used, and a refusal shows', async () => {
    const user = userEvent.setup();
    openPart(stoolDocument(), 'Seat');
    const d = screen.getByLabelText('Socket diameter');
    await user.clear(d); await user.type(d, '1-1/2{Enter}');
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    expect(screen.getByRole('alert')).toHaveTextContent('The socket must be narrower than Front right.');
    expect(seat().holes).toHaveLength(0);
    await user.clear(d); await user.type(d, '3/4{Enter}');
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    expect(seat().holes.map((r) => r.diameter)).toEqual([0.75, 0.75, 0.75, 0.75]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('fu 453: Socket diameter starts at the sockets already bored, so pressing again re-bores nothing; 1" when they differ', async () => {
    const user = userEvent.setup();
    openPart(stoolDocument(), 'Seat');
    const d = screen.getByLabelText('Socket diameter');
    await user.clear(d); await user.type(d, '3/4{Enter}');
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    const bored = seat().holes;
    expect(bored.map((r) => r.diameter)).toEqual([0.75, 0.75, 0.75, 0.75]);
    // Another selection and back: the panel remounts, and the field reads the bored sockets, not 1".
    cleanup();
    useStore.getState().selectBoard(worldParts(useStore.getState().doc).find((b) => b.name === 'Front right')!.id);
    useStore.getState().selectBoard(seat().id);
    render(<Properties />);
    expect(screen.getByLabelText('Socket diameter')).toHaveValue('3/4"');
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    expect(seat().holes).toBe(bored);
    // Sockets that disagree: the field falls back to 1".
    cleanup();
    const { id: first, ...row } = bored[0]!;
    expect(useStore.getState().updateHoleRow(seat().id, first, { ...row, diameter: 0.5 })).toBeNull();
    render(<Properties />);
    expect(seat().holes.map((r) => r.diameter).sort()).toEqual([0.5, 0.75, 0.75, 0.75]);
    expect(screen.getByLabelText('Socket diameter')).toHaveValue('1"');
  });

  it('fu 452: a partial bore shows its note as a status (not the alert slot); a refusal after it replaces it with an alert', async () => {
    const user = userEvent.setup();
    // The seat's max end overhangs the right legs too little: their sockets fault, the left two are bored.
    openPart(migrateDocument({ ...createDocument('Edge'), boards: [...stoolLegs(),
      createBoard({ name: 'Seat', length: 12.2, width: 14, thickness: 1.5, posture: 'flat', position: [-7, 16, -7] })] }), 'Seat');
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    expect(seat().holes).toHaveLength(2);
    expect(screen.queryByRole('alert')).toBeNull();
    const note = screen.getByText(/^Front right's socket would run past the length max end/);
    expect(note).toHaveAttribute('role', 'status');
    expect(note).toHaveClass('link-note');
    const d = screen.getByLabelText('Socket diameter');
    await user.clear(d); await user.type(d, '1-1/2{Enter}');
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    expect(screen.getByRole('alert')).toHaveTextContent('The socket must be narrower than');
    expect(screen.queryByText(/socket would run past/)).toBeNull();
  });

  it('fu 452: a part with every socket faulted is still a refusal, in the alert slot', async () => {
    const user = userEvent.setup();
    openPart(migrateDocument({ ...createDocument('Edge'), boards: [...stoolLegs(),
      createBoard({ name: 'Seat', length: 12.2, width: 14, thickness: 1.5, posture: 'flat', position: [-7, 16, -7] })] }), 'Seat');
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    // The left two now hold their sockets; with the right two faulted, a second press bores nothing new and says so as before.
    cleanup();
    const doc = useStore.getState().doc;
    const leftless = migrateDocument({ ...doc, boards: worldParts(doc).filter((b) => b.name !== 'Front left' && b.name !== 'Back left')
      .map((b) => (b.name === 'Seat' ? { ...b, holes: [] } : b)) });
    openPart(leftless, 'Seat');
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/^Front right's socket would run past the length max end/);
    expect(seat().holes).toHaveLength(0);
  });

  it('a socket diameter of 0 is refused by the field, and the button does not act while it is', async () => {
    const user = userEvent.setup();
    openPart(stoolDocument(), 'Seat');
    const d = screen.getByLabelText('Socket diameter');
    await user.clear(d); await user.type(d, '0{Enter}');
    expect(d).toHaveAttribute('aria-invalid', 'true');
    expect(d).toHaveFocus();
    const bore = screen.getByRole('button', { name: 'Bore leg sockets' });
    expect(bore).toBeDisabled();
    await user.click(bore);
    expect(seat().holes).toHaveLength(0);
    await user.clear(d); await user.type(d, '7/8{Enter}');
    expect(bore).toBeEnabled();
    await user.click(bore);
    expect(seat().holes.map((r) => r.diameter)).toEqual([0.875, 0.875, 0.875, 0.875]);
  });

  it('not shown on a leg, nor on a part with nothing leaning under it', () => {
    openPart(stoolDocument(), 'Front right');
    expect(screen.queryByRole('button', { name: 'Bore leg sockets' })).toBeNull();
    cleanup();
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [side()] });
    useStore.getState().selectBoard('side');
    render(<Properties />);
    expect(screen.queryByRole('button', { name: 'Bore leg sockets' })).toBeNull();
    expect(screen.queryByLabelText('Socket diameter')).toBeNull();
  });

  it("a stale socket is noted per leg: \"Front right's socket no longer follows its leg — Bore leg sockets again.\"", async () => {
    const user = userEvent.setup();
    // Bored, then Front right moved a quarter inch along X (still standing under the seat).
    const doc0 = stoolDocument();
    useStore.getState().replaceDocument(doc0);
    useStore.getState().boreLegSockets(seat().id, 1);
    const fr = worldParts(useStore.getState().doc).find((b) => b.name === 'Front right')!;
    const bored = useStore.getState().doc;
    const moved = migrateDocument({ ...bored, shapes: [], boards: worldParts(bored).map((b) => (b.id === fr.id
      ? { ...b, position: [b.position[0] - 0.25, b.position[1], b.position[2]] as [number, number, number], shape: undefined }
      : { ...b, shape: undefined })) });
    openPart(moved, 'Seat');
    expect(screen.getAllByText(/socket no longer follows its leg/)).toHaveLength(1);
    expect(screen.getByText("Front right's socket no longer follows its leg — Bore leg sockets again.")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    expect(screen.queryByText(/socket no longer follows its leg/)).toBeNull();
    expect(seat().holes).toHaveLength(4);
  });
});

describe('Bore leg sockets after a lean edit, through the store (spec §5)', () => {
  it('bore, then move a leg 1/4" (a gizmo drag does not follow, fu 436 + 448, 1120 (c)): the stale note shows; boring again replaces the socket and the note goes', async () => {
    const user = userEvent.setup();
    const st = () => useStore.getState();
    // Plain (unlinked) legs: a linked stool would carry the rake to Back left too.
    st().replaceDocument(migrateDocument({ ...createDocument('Stool'), boards: [...stoolLegs(), stoolSeat()] }));
    const part = (name: string) => worldParts(st().doc).find((b) => b.name === name)!;
    expect(st().boreLegSockets(part('Seat').id, 1)).toBeNull();
    const fr = part('Front right').id;
    const old = part('Seat').holes.find((r) => isSocketOf(part('Seat'), r, part('Front right')))!;
    const p = part('Front right').position;
    // A gizmo drag (a gesture): unfollowed (fu 1120 (c): a typed move carries the socket).
    st().beginGesture();
    st().updateBoard(fr, { position: [p[0] + 0.25, p[1], p[2]] });
    st().endGesture();
    st().selectBoard(part('Seat').id);
    render(<Properties />);
    expect(screen.getByText("Front right's socket no longer follows its leg — Bore leg sockets again.")).toBeInTheDocument();
    expect(screen.getAllByText(/socket no longer follows its leg/)).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    expect(screen.queryByText(/socket no longer follows its leg/)).toBeNull();
    const seat = part('Seat');
    expect(seat.holes).toHaveLength(4);
    expect(isSocketOf(seat, seat.holes.find((r) => r.id === old.id)!, part('Front right'))).toBe(true);
  });

  it('fu 456 (2): a leg moved PAST its top (1-1/2") orphans its socket: the same note shows, and boring again replaces it in place', async () => {
    const user = userEvent.setup();
    const st = () => useStore.getState();
    st().replaceDocument(migrateDocument({ ...createDocument('Stool'), boards: [...stoolLegs(), stoolSeat()] }));
    const part = (name: string) => worldParts(st().doc).find((b) => b.name === name)!;
    expect(st().boreLegSockets(part('Seat').id, 1)).toBeNull();
    const old = part('Seat').holes.find((r) => isSocketOf(part('Seat'), r, part('Front right')))!;
    const p = part('Front right').position;
    st().beginGesture(); // a gizmo drag: unfollowed (fu 1120 (c))
    st().updateBoard(part('Front right').id, { position: [p[0] - 1.5, p[1], p[2]] });
    st().endGesture();
    st().selectBoard(part('Seat').id);
    render(<Properties />);
    expect(screen.getByText("Front right's socket no longer follows its leg — Bore leg sockets again.")).toBeInTheDocument();
    expect(screen.getAllByText(/socket no longer follows its leg/)).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    expect(screen.queryByText(/socket no longer follows its leg/)).toBeNull();
    const seat = part('Seat');
    expect(seat.holes.map((r) => r.id)).toContain(old.id);
    expect(seat.holes).toHaveLength(4);
    expect(isSocketOf(seat, seat.holes.find((r) => r.id === old.id)!, part('Front right'))).toBe(true);
  });
});

describe('Bore leg sockets tenons the legs (round tenons §6)', () => {
  const st = () => useStore.getState();
  const part = (name: string) => worldParts(st().doc).find((b) => b.name === name)!;
  const legNames = ['Front right', 'Front left', 'Back left', 'Back right'];
  const openSeat = () => {
    st().selectBoard(part('Seat').id);
    render(<Properties />);
  };

  it('the checkbox sits beside the diameter, ON by default: one press bores the sockets and tenons the legs', async () => {
    const user = userEvent.setup();
    st().replaceDocument(stoolDocument());
    openSeat();
    const box = screen.getByLabelText('Tenon the legs (replaces their top tenons)');
    expect(box).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    expect(part('Seat').holes).toHaveLength(4);
    for (const n of legNames) expect(part(n).tenons?.map((t) => t.end), n).toEqual(['max']);
    expect(st().past.length).toBe(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/tenon no longer fits its socket/)).toBeNull();
  });

  it('unchecked: the sockets only, no leg touched', async () => {
    const user = userEvent.setup();
    st().replaceDocument(stoolDocument());
    const shapes = st().doc.shapes;
    openSeat();
    await user.click(screen.getByLabelText('Tenon the legs (replaces their top tenons)'));
    expect(screen.getByLabelText('Tenon the legs (replaces their top tenons)')).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    expect(part('Seat').holes).toHaveLength(4);
    expect(st().doc.shapes).toBe(shapes);
  });

  it("the stale tenon note: after a 1/4\" move (a gizmo drag does not follow, fu 436 + 448, 1120 (c)), \"Front right's tenon no longer fits its socket — Bore leg sockets again.\"; boring again clears it", async () => {
    const user = userEvent.setup();
    // Plain (unlinked) legs: a linked stool would carry the rake to Back left too.
    st().replaceDocument(migrateDocument({ ...createDocument('Stool'), boards: [...stoolLegs(), stoolSeat()] }));
    expect(st().boreLegSockets(part('Seat').id, 1, true)).toBeNull();
    const fr = part('Front right').id;
    const p = part('Front right').position;
    st().beginGesture(); // a gizmo drag: unfollowed (fu 1120 (c))
    st().updateBoard(fr, { position: [p[0] + 0.25, p[1], p[2]] });
    st().endGesture();
    openSeat();
    expect(screen.getByText("Front right's tenon no longer fits its socket — Bore leg sockets again.")).toBeInTheDocument();
    expect(screen.getAllByText(/tenon no longer fits its socket/)).toHaveLength(1);
    expect(screen.getByText("Front right's socket no longer follows its leg — Bore leg sockets again.")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bore leg sockets' }));
    expect(screen.queryByText(/tenon no longer fits its socket/)).toBeNull();
    expect(screen.queryByText(/socket no longer follows its leg/)).toBeNull();
  });
});

describe('the tilt end / side picks (Task 9 review)', () => {
  const H = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min',
    station: 6, count: 1, pitch: 0, acrossFrom: 'min', inset: 4 } as const;
  const T = (deg: number) => Math.tan((deg * Math.PI) / 180);

  it('a past-bound tilt that would also break out reads as the bound, not the fault', async () => {
    const user = userEvent.setup();
    // 0.2" in from the width min side; 40° toward that side at 3/8" deep runs 0.31" sideways: past the edge too.
    open(side({ holes: [{ ...H, inset: 0.2, tiltAlong: T(40) }] }));
    await user.selectOptions(screen.getByLabelText('Tilt side'), 'min');
    const f = screen.getByLabelText('Tilt toward side');
    await user.clear(f); await user.type(f, '40{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent("The bore can't tilt past 45° in all — reduce an angle.");
    expect('tiltAcross' in rows()[0]!).toBe(false);
  });

  it('a refused flip is not remembered: the select stays on the stored direction, and a later square row reads the default', async () => {
    const user = userEvent.setup();
    // Leaning 40° toward the far (max) side is fine; toward the near side, 0.2" in, it would run past the edge.
    open(side({ holes: [{ ...H, inset: 0.2, tiltAcross: T(40) }] }));
    const sel = screen.getByLabelText('Tilt side');
    await user.selectOptions(sel, 'min');
    expect(screen.getByRole('alert')).toHaveTextContent('Puts hole 1 past the width min side');
    expect(rows()[0]!.tiltAcross).toBe(T(40));
    expect(sel).toHaveValue('max');
    // Another face is a new bore: square, and the select reads its default (the far side), not the refused pick. (The
    // other entry side of the same face keeps the line since final review F2, so it is not a square row.)
    await user.selectOptions(screen.getByLabelText('Face'), 'width|max');
    expect(rows()[0]!.face).toBe('width');
    expect('tiltAcross' in rows()[0]!).toBe(false);
    expect(screen.getByLabelText('Tilt side')).toHaveValue('max');
  });

  it('a slope typed back to 0 keeps showing its direction; the next typed angle leans that way', async () => {
    const user = userEvent.setup();
    open(side({ holes: [{ ...H, tiltAlong: -T(10) }] }));   // toward the length min end (the near one)
    expect(screen.getByLabelText('Tilt end')).toHaveValue('min');
    const f = screen.getByLabelText('Tilt toward end');
    await user.clear(f); await user.type(f, '0{Enter}');
    expect('tiltAlong' in rows()[0]!).toBe(false);
    expect(screen.getByLabelText('Tilt end')).toHaveValue('min');
    await user.clear(f); await user.type(f, '12{Enter}');
    expect(rows()[0]!.tiltAlong).toBe(-slopeOf(12));
  });

  it('a pick is reset when Along changes', async () => {
    const user = userEvent.setup();
    open(side({ holes: [H] }));
    await user.selectOptions(screen.getByLabelText('Tilt end'), 'min');
    await user.selectOptions(screen.getByLabelText('Along'), 'width');
    expect(rows()[0]!.along).toBe('width');
    expect(screen.getByLabelText('Tilt end')).toHaveValue('max');   // the far end from alongFrom min: the default
    const f = screen.getByLabelText('Tilt toward end');
    await user.clear(f); await user.type(f, '10{Enter}');
    expect(rows()[0]!.tiltAlong).toBe(slopeOf(10));
  });
});

describe('counterbores and countersinks in the Holes section (counterbores §4, §5)', () => {
  const hole = async (user: ReturnType<typeof userEvent.setup>, over: Partial<Board> = {}) => {
    open(side(over));
    await add(user, 'Hole');
    // The default hole is 1/4" dia and 1/2" deep; make it through (the brief's 1/4" through hole).
    await user.click(screen.getByLabelText('Through'));
  };
  it('choosing Counterbore on a 1/4" through hole in 3/4" stock seeds 2 x diameter and min(diameter, face / 2)', async () => {
    const user = userEvent.setup();
    await hole(user);
    expect(rows()[0]!.depth).toBe('through');
    await user.selectOptions(screen.getByLabelText('Head'), 'counterbore');
    expect(rows()[0]).toMatchObject({ head: 'counterbore', headDiameter: 0.5, headDepth: 0.25 });
    expect('headAngle' in rows()[0]!).toBe(false);
    expect(screen.getByLabelText('Head dia')).toBeInTheDocument();
    expect(screen.getByLabelText('Head depth')).toBeInTheDocument();
  });
  it('Countersink seeds 82 degrees (imperial) and shows its derived depth; the angle select changes it', async () => {
    const user = userEvent.setup();
    await hole(user);
    await user.selectOptions(screen.getByLabelText('Head'), 'countersink');
    expect(rows()[0]).toMatchObject({ head: 'countersink', headDiameter: 0.5, headAngle: 82 });
    expect('headDepth' in rows()[0]!).toBe(false);
    expect(screen.getByText(/^Depth /, { selector: 'p.field-note' })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Angle'), '90');
    expect(rows()[0]!.headAngle).toBe(90);
  });
  it('metric seeds a 90 degree countersink', async () => {
    const user = userEvent.setup();
    open(side());
    act(() => useStore.getState().setUnitsDisplay('metric-mm'));
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.getByText('4.5 mm screw, 9 mm countersink at 90°')).toBeInTheDocument();
    expect(screen.getByText('4.5 mm screw, 10 mm counterbore 10 mm deep')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hole' }));
    await user.click(screen.getByLabelText('Through'));
    await user.selectOptions(screen.getByLabelText('Head'), 'countersink');
    expect(rows()[0]!.headAngle).toBe(90);
  });
  it('None removes every head key', async () => {
    const user = userEvent.setup();
    await hole(user);
    await user.selectOptions(screen.getByLabelText('Head'), 'counterbore');
    await user.selectOptions(screen.getByLabelText('Head'), '');
    for (const k of ['head', 'headDiameter', 'headDepth', 'headAngle']) expect(k in rows()[0]!, k).toBe(false);
  });
  it('a Diameter typed to the head size shows HEAD_NOT_WIDER and stores nothing', async () => {
    const user = userEvent.setup();
    await hole(user);
    await user.selectOptions(screen.getByLabelText('Head'), 'counterbore');
    const dia = screen.getByLabelText('Diameter');
    await user.clear(dia); await user.type(dia, '1/2{Enter}');
    expect(rows()[0]!.diameter).toBe(0.25);
    expect(screen.getByText('The counterbore or countersink must be wider than the hole.')).toBeInTheDocument();
  });
  it('a typed tilt on a headed row is refused with TILT_ON_HEAD', async () => {
    const user = userEvent.setup();
    await hole(user);
    await user.selectOptions(screen.getByLabelText('Head'), 'counterbore');
    const f = screen.getByLabelText('Tilt toward end');
    await user.clear(f); await user.type(f, '10{Enter}');
    expect(rows()[0]!.tiltAlong).toBeUndefined();
    expect(screen.getByText('Remove the counterbore or countersink before tilting the hole.')).toBeInTheDocument();
  });
  it('a tilted row disables the Head select and says why', async () => {
    const user = userEvent.setup();
    await hole(user);
    const f = screen.getByLabelText('Tilt toward end');
    await user.clear(f); await user.type(f, '10{Enter}');
    expect(screen.getByLabelText('Head')).toBeDisabled();
    expect(screen.getByText("A tilted hole can't take a counterbore or countersink yet.")).toBeInTheDocument();
  });
  it('both presets appear on a 3/4" panel and add a through row with the exact values', async () => {
    const user = userEvent.setup();
    open(side());
    await add(user, 'Countersunk screw');
    expect(rows()[0]).toMatchObject({ diameter: 3 / 16, depth: 'through', head: 'countersink', headDiameter: 3 / 8, headAngle: 82 });
    cleanup();
    open(side());
    await add(user, 'Counterbored screw');
    expect(rows()[0]).toMatchObject({ head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8 });
  });
  it('preset details read as the brief says', async () => {
    const user = userEvent.setup();
    open(side());
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.getByText('3/16" screw, 3/8" countersink at 82°')).toBeInTheDocument();
    expect(screen.getByText('3/16" screw, 3/8" counterbore 3/8" deep')).toBeInTheDocument();
  });
  it('on 1/4" stock the counterbored screw is withheld, the countersunk screw stays', async () => {
    const user = userEvent.setup();
    open(side({ thickness: 0.25 }));
    await user.click(screen.getByRole('button', { name: '+ Add hole' }));
    expect(screen.queryByRole('button', { name: 'Counterbored screw' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Countersunk screw' })).toBeInTheDocument();
  });

  describe('editing a cam-and-bolt pair', () => {
    const pair = (over: Partial<Board> = {}) => camPart({ id: 'side', name: 'Side', ...over });
    const faultsOf = () => { const b = worldParts(useStore.getState().doc)[0]!; return b.holes.flatMap((r) => holeFaults(b, r)); };
    const field = async (user: ReturnType<typeof userEvent.setup>, label: string, nth: number, text: string) => {
      const f = screen.getAllByLabelText(label)[nth]!;
      await user.clear(f); await user.type(f, `${text}{Enter}`);
    };
    it('First at on the cam moves both rows, with no fault and one undo', async () => {
      const user = userEvent.setup();
      open(pair());
      const before = useStore.getState().past.length;
      await field(user, 'First at', 0, '50mm');
      expect(rows().map((r) => r.station)).toEqual([mm(50), mm(50)]);
      expect(faultsOf()).toEqual([]);
      expect(useStore.getState().past.length).toBe(before + 1);
      act(() => useStore.getState().undo());
      expect(rows().map((r) => r.station)).toEqual([mm(37), mm(37)]);
    });
    it('Count 2 to 3 moves both rows', async () => {
      const user = userEvent.setup();
      open(pair({ width: 20 }));
      await field(user, 'Count', 1, '3');
      expect(rows().map((r) => r.count)).toEqual([3, 3]);
      expect(faultsOf()).toEqual([]);
    });
    it('Every moves both rows', async () => {
      const user = userEvent.setup();
      open(pair({ width: 20 }));
      await field(user, 'Every', 0, '150mm');
      expect(rows().map((r) => r.pitch)).toEqual([mm(150), mm(150)]);
      expect(faultsOf()).toEqual([]);
    });
    it('the bolt\'s From copies all four along fields onto the cam', async () => {
      const user = userEvent.setup();
      open(pair());
      const sel = screen.getAllByLabelText('From')[1]!;
      await user.selectOptions(sel, 'max');
      expect(rows().map((r) => [r.alongFrom, r.station, r.count, r.pitch])).toEqual(
        [['max', BOLT.station, 2, BOLT.pitch], ['max', BOLT.station, 2, BOLT.pitch]]);
    });
    it('the bolt\'s edit overwrites a cam that encoded its stations differently', async () => {
      const user = userEvent.setup();
      open(pair({ holes: [{ ...CAM, alongFrom: 'max' }, { ...BOLT }] }));
      await field(user, 'First at', 1, '40mm');
      expect(rows().map((r) => [r.alongFrom, r.station])).toEqual([['min', mm(40)], ['min', mm(40)]]);
    });
    it('an Along edit on either row is refused and changes nothing', async () => {
      const user = userEvent.setup();
      open(pair());
      const before = rows();
      await user.selectOptions(screen.getAllByLabelText('Along')[0]!, 'length');
      expect(screen.getByRole('alert')).toHaveTextContent(CAM_PAIR_ALONG);
      expect(rows()).toEqual(before);
    });
    it('a station edit on a partly paired row is refused', async () => {
      const user = userEvent.setup();
      open(pair({ holes: [{ ...CAM }, { ...BOLT, count: 1 }] }));
      await field(user, 'First at', 0, '50mm');
      expect(screen.getAllByRole('alert').map((a) => a.textContent).join()).toContain(CAM_PAIR_PARTIAL);
      expect(rows()[0]!.station).toBe(mm(37));
    });
    it('a whole pair whose rows run different ways refuses with its own wording', async () => {
      const user = userEvent.setup();
      const holes = [{ ...CAM, count: 1, pitch: 0 }, { ...BOLT, count: 1, pitch: 0, along: 'thickness' as const, station: 0.375, inset: mm(37) }];
      const b = pair({ holes });
      expect(camPairRows(b)).toHaveLength(1);
      open(b);
      await field(user, 'First at', 0, '50mm');
      expect(screen.getAllByRole('alert').map((a) => a.textContent).join()).toContain(CAM_PAIR_ALONG_DIFFERS);
      expect(rows()[0]!.station).toBe(mm(37));
    });
    it('a non-shared field edits only its row', async () => {
      const user = userEvent.setup();
      open(pair());
      await field(user, 'Depth', 0, '15mm');
      expect(rows()[0]!.depth).toBeCloseTo(mm(15));
      expect(rows()[1]).toEqual(BOLT);
      expect(faultsOf()).toEqual([]);
    });
    it('R11: moving the cam away from its bolt is refused, though no fault would follow', async () => {
      const user = userEvent.setup();
      open(pair());
      await field(user, 'In from', 0, '60mm');
      expect(screen.getAllByRole('alert').map((a) => a.textContent).join()).toContain(CAM_PAIR_SEPARATED);
      expect(rows()).toEqual([CAM, BOLT]);
    });
    it('R11: a bolt shortened so it stops short of the cam is refused', async () => {
      const user = userEvent.setup();
      open(pair());
      await field(user, 'Depth', 1, '10mm');
      expect(screen.getAllByRole('alert').map((a) => a.textContent).join()).toContain(CAM_PAIR_SEPARATED);
      expect(rows()).toEqual([CAM, BOLT]);
    });
    it('R11: fewer fittings is not a separation (both rows lose the same holes)', async () => {
      const user = userEvent.setup();
      open(pair());
      await field(user, 'Count', 0, '1');
      expect(rows().map((r) => r.count)).toEqual([1, 1]);
      expect(faultsOf()).toEqual([]);
    });
    it('a cam shallower than the bolt\'s centre is refused with the depth that pairs (fu 599)', async () => {
      const user = userEvent.setup();
      open(pair());
      await field(user, 'Depth', 0, '9.5mm');
      expect(screen.getAllByRole('alert').map((a) => a.textContent).join()).toContain("The bolt bore reaches the cam's floor — make the cam at least 7/16\" deep.");
      expect(rows()[0]).toEqual(CAM);
    });
    it('the catalogue cam depth (13.5 mm) pairs on 3/4" stock: no refusal, the depth is stored (fu 599)', async () => {
      const user = userEvent.setup();
      open(pair());
      await field(user, 'Depth', 0, '13.5mm');
      expect(screen.queryAllByRole('alert')).toEqual([]);
      expect(rows()[0]!.depth).toBeCloseTo(13.5 / 25.4, 9);
    });
    it('a depth that unpairs the rows is refused as meets-hole', async () => {
      const user = userEvent.setup();
      open(pair());
      // a bolt ending inside the cam's wall (tangent) is no pair and meets the cam
      await field(user, 'Depth', 1, '17mm');
      expect(screen.getAllByRole('alert').map((a) => a.textContent).join()).toMatch(/into hole 1 of another row/);
      expect(rows()[1]).toEqual(BOLT);
    });
  });
});

describe('the Takes block (hardware-from-holes spec §4.4)', () => {
  const TYPES = [
    { id: 'h1', name: 'Screw', packSize: 1, pricePerPack: null },
    { id: 'h2', name: 'Washer', packSize: 1, pricePerPack: null },
  ];
  const openWith = async (types = TYPES) => {
    const user = userEvent.setup();
    useStore.getState().replaceDocument({ ...createDocument('T'), hardwareTypes: types, boards: [side()] });
    useStore.getState().selectBoard('side');
    render(<Properties />);
    await add(user, 'Shelf-pin row');
    return user;
  };
  const hw = () => (useStore.getState().doc.boards[0] as Board).hardware;
  it('counted types are never offered; a stored link to one still shows (fu 1015 (a))', async () => {
    const CAM_T = { id: 'h3', name: 'Cam fittings', packSize: 100, pricePerPack: null, cam: true as const };
    const user = await openWith([CAM_T] as unknown as typeof TYPES);
    expect(screen.getByText('Add a hardware type in Hardware first.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add hardware…' })).toBeNull();
    cleanup();
    const u2 = await openWith([CAM_T, ...TYPES] as unknown as typeof TYPES);
    await u2.click(screen.getByRole('button', { name: 'Add hardware…' }));
    expect(screen.queryByRole('menuitem', { name: /Cam fittings/ }) ?? screen.queryByText('Cam fittings')).toBeNull();
    expect(screen.getByText('Screw')).toBeInTheDocument();
    void user;
    // A link stored before this rule keeps its row and its Remove button.
    cleanup();
    useStore.getState().replaceDocument({ ...createDocument('T'), hardwareTypes: [CAM_T], boards: [side()] });
    useStore.getState().selectBoard('side');
    render(<Properties />);
    await add(userEvent.setup(), 'Shelf-pin row');
    const row = (useStore.getState().doc.boards[0] as Board).holes[0]!;
    act(() => { useStore.getState().setHoleHardware('side', row.id, 'h3', 1); });
    expect(screen.getByRole('button', { name: 'Remove Cam fittings from this row' })).toBeInTheDocument();
    expect(screen.queryByText('Add a hardware type in Hardware first.')).toBeNull();
  });
  it('with no hardware types, the note shows and no menu', async () => {
    await openWith([]);
    expect(screen.getByText('Add a hardware type in Hardware first.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add hardware…' })).toBeNull();
  });
  it('Add hardware… links a type at 1 per hole, shows per hole and the total, and offers only unlinked types', async () => {
    const user = await openWith();
    expect(screen.getByText('Takes')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add hardware…' }));
    await user.click(screen.getByRole('button', { name: 'Screw' }));
    const rowId = rows()[0]!.id;
    expect(hw()).toEqual([{ type: 'h1', count: 1, row: rowId }]);
    expect(screen.getByLabelText('Screw count')).toHaveValue('1');
    expect(screen.getByText('Takes 21 Screw in all')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add hardware…' }));
    expect(screen.queryByRole('button', { name: 'Screw' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Washer' })).toBeInTheDocument();
  });
  it('Screw per hole commits on blur and refuses 0; Remove removes the link', async () => {
    const user = await openWith();
    await user.click(screen.getByRole('button', { name: 'Add hardware…' }));
    await user.click(screen.getByRole('button', { name: 'Screw' }));
    const f = screen.getByLabelText('Screw count');
    await user.clear(f); await user.type(f, '2'); await user.tab();
    expect(hw()![0]!.count).toBe(2);
    expect(screen.getByText('Takes 42 Screw in all')).toBeInTheDocument();
    await user.clear(f); await user.type(f, '0{Enter}');
    expect(f).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(/^Must be at least 1$/);
    expect(hw()![0]!.count).toBe(2);
    await user.clear(f); await user.type(f, '2.5{Enter}');
    expect(screen.getByText('Enter a whole number, 1 to 999')).toBeInTheDocument();
    expect(hw()![0]!.count).toBe(2);
    await user.click(screen.getByRole('button', { name: 'Remove Screw from this row' }));
    expect(hw()).toEqual([]);
  });
  it('a link takes one item per group of holes: the holes field sets per, 1 removes it, a bad value stores nothing (fu 666)', async () => {
    const user = await openWith();
    await user.click(screen.getByRole('button', { name: 'Add hardware…' }));
    await user.click(screen.getByRole('button', { name: 'Screw' }));
    const per = screen.getByLabelText('Screw: holes per group');
    expect(per).toHaveValue('1');
    // Layout A (browser check row 7): a visible `Holes per group` label, no floating `Screw per` / `hole(s)` words.
    expect(screen.getByText('Holes per group')).toBeInTheDocument();
    expect(screen.queryByText('Screw per')).toBeNull();
    expect(screen.queryByText('hole')).toBeNull();
    await user.clear(per); await user.type(per, '4'); await user.tab();
    expect(screen.getByText('Takes 6 Screw in all')).toBeInTheDocument();
    expect(hw()![0]!.per).toBe(4);
    expect(screen.queryByText('holes')).toBeNull();
    const count = screen.getByLabelText('Screw count');
    await user.clear(count); await user.type(count, '2'); await user.tab();
    expect(screen.getByText('Takes 12 Screw in all')).toBeInTheDocument();
    await user.clear(per); await user.type(per, '0{Enter}');
    expect(per).toHaveAttribute('aria-invalid', 'true');
    expect(hw()![0]!.per).toBe(4);
    await user.clear(per); await user.type(per, '2.5{Enter}');
    expect(screen.getByText('Enter a whole number, 1 to 999')).toBeInTheDocument();
    expect(hw()![0]!.per).toBe(4);
    await user.clear(per); await user.type(per, '1'); await user.tab();
    expect(screen.getByText('Takes 42 Screw in all')).toBeInTheDocument();
    expect('per' in hw()![0]!).toBe(false);
  });
  it('the link line is Hardware-shaped: a Remove text button, no field-note box around the name', async () => {
    const user = await openWith();
    await user.click(screen.getByRole('button', { name: 'Add hardware…' }));
    await user.click(screen.getByRole('button', { name: 'Screw' }));
    const btn = screen.getByRole('button', { name: 'Remove Screw from this row' });
    expect(btn).toHaveTextContent('Remove');
    expect(btn).not.toHaveClass('cut-remove');
    expect(btn.closest('.takes-link')).toHaveClass('field-grid'); // two fields + Remove in one grid row (fu 666 layout A)
    expect(screen.queryByText('Screw', { selector: '.field-note' })).toBeNull();
  });
  it('the Takes block follows a countersink\'s Depth readout', async () => {
    const user = await openWith();
    await user.selectOptions(screen.getByLabelText('Head'), 'countersink');
    const depth = screen.getByText(/^Depth /, { selector: 'p.field-note' });
    const takes = screen.getByText('Takes');
    expect(depth.compareDocumentPosition(takes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('the Hinge cup link (fu 665)', () => {
  const HINGE = { id: 'h-hinge', name: 'Hinge', packSize: 1, pricePerPack: 2 };
  const openWith = (types: typeof HINGE[]) => {
    useStore.getState().replaceDocument({ ...createDocument('T'), hardwareTypes: types, boards: [side({ length: 20, width: 15 })] });
    useStore.getState().selectBoard('side');
    render(<Properties />);
  };
  const choice = () => screen.getByLabelText('Hinge cup takes') as HTMLSelectElement;
  const hardware = () => (useStore.getState().doc.boards[0] as Board).hardware;

  it('a project with no types: New Hinge type by default; one press adds the cup, the type and the link in ONE undo entry', async () => {
    const user = userEvent.setup();
    openWith([]);
    expect(choice().selectedOptions[0]!.textContent).toBe('New Hinge type');
    const past = useStore.getState().past.length;
    await add(user, 'Hinge cup');
    const types = useStore.getState().doc.hardwareTypes;
    expect(types).toEqual([{ id: types[0]!.id, name: 'Hinge', packSize: 1, pricePerPack: null }]);
    expect(hardware()).toEqual([{ type: types[0]!.id, count: 1, row: rows()[0]!.id }]);
    expect(useStore.getState().past.length).toBe(past + 1);
    // The new type is now the session's last pick: another part in a project holding it reads it.
    cleanup();
    openWith([{ ...types[0]!, pricePerPack: 2 }]);
    expect(choice().selectedOptions[0]!.textContent).toBe('Link to Hinge');
  });

  it('types but no live memory: Don\'t link by default, and the cup is added alone', async () => {
    const user = userEvent.setup();
    openWith([HINGE]);
    expect(choice().selectedOptions[0]!.textContent).toBe("Don't link");
    await add(user, 'Hinge cup');
    expect(rows()).toHaveLength(1);
    expect(hardware()).toEqual([]);
    expect(useStore.getState().doc.hardwareTypes).toEqual([HINGE]);
  });

  it('counted types are not offered and do not turn the New Hinge type default off (fu 1015 (a), (d))', () => {
    const counted = [
      { id: 'c-cam', name: 'Cam fittings', packSize: 100, pricePerPack: null, cam: true as const },
      { id: 'c-bis', name: '#20 biscuits', packSize: 100, pricePerPack: null, biscuit: '20' as const },
      { id: 'c-dom', name: 'Dominos', packSize: 100, pricePerPack: null, domino: '5x30' as const },
      { id: 'c-dow', name: '3/8 dowels', packSize: 100, pricePerPack: null, dowel: 0.375 },
    ];
    for (const t of counted) {
      openWith([t] as unknown as typeof HINGE[]);
      expect(choice().selectedOptions[0]!.textContent, t.name).toBe('New Hinge type');
      expect([...choice().options].map((o) => o.textContent), t.name).toEqual(['New Hinge type', "Don't link"]);
      cleanup();
    }
    openWith([counted[0], HINGE] as unknown as typeof HINGE[]);
    expect([...choice().options].map((o) => o.textContent)).toEqual(['Link to Hinge', 'New Hinge type', "Don't link"]);
  });

  it('a picked type is linked, then remembered for the next cup', async () => {
    const user = userEvent.setup();
    openWith([HINGE]);
    await user.selectOptions(choice(), 'Link to Hinge');
    await add(user, 'Hinge cup');
    expect(hardware()).toEqual([{ type: 'h-hinge', count: 1, row: rows()[0]!.id }]);
    cleanup();
    openWith([HINGE]);
    expect(choice().selectedOptions[0]!.textContent).toBe('Link to Hinge');
  });
});
