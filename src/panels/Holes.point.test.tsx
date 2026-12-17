import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import type { AngleCut, Board, HoleRow } from '../document/document';
import { depthAt } from '../document/angleCuts';
import { Properties } from './Properties';
import { CAM, BOLT, camPart } from '../document/camBoltFixtures';

// fu 334, pointed bottoms spec §5 and §6 (the Bottom select, the unhonoured note); plan Task 4, RF3.
const pin: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 2 };
// fu 1083: one note per reason `pointRefusal` gives (wording approved 2026-12-14).
const NOTE = 'The point is kept but not used: only a blind hole takes one.';   // fu 1079 (was "a straight blind hole")
const CAM_NOTE = 'The point is kept but not used: a cam-and-bolt hole keeps a flat bottom.';
const END_NOTE = 'The point is kept but not used: a hole entering through an end cut keeps a flat bottom.';
const ANY_NOTE = /The point is kept but not used/;
const side = (holes: HoleRow[], thickness = 0.75) => createBoard({ id: 'side', name: 'Side', length: 30, width: 11.25, thickness, holes });
const open = (b: Board) => {
  useStore.getState().replaceDocument({ ...createDocument('T'), boards: [b] });
  useStore.getState().selectBoard(b.id);
  render(<Properties />);
};
const rows = () => (useStore.getState().doc.boards[0] as Board).holes;
const bottom = () => screen.queryByLabelText('Bottom') as HTMLSelectElement | null;

afterEach(cleanup);

describe('the Bottom select (pointed bottoms spec §5)', () => {
  it('a blind straight row shows Flat; choosing Pointed stores point: true', async () => {
    const user = userEvent.setup();
    open(side([pin]));
    expect(bottom()!.value).toBe('flat');
    expect([...bottom()!.options].map((o) => o.text)).toEqual(['Flat', 'Pointed (twist bit, 118°)', 'Pointed (split point, 135°)', 'Pointed (spotting bit, 90°)', 'Brad point']);
    await user.selectOptions(bottom()!, 'pointed');
    expect(rows()[0]!.point).toBe(true);
    expect(bottom()!.value).toBe('pointed');
  });
  it('choosing Flat writes the row without the key (never point: undefined)', async () => {
    const user = userEvent.setup();
    open(side([{ ...pin, point: true }]));
    await user.selectOptions(bottom()!, 'flat');
    expect('point' in rows()[0]!).toBe(false);
  });
  it('choosing Pointed is refused when the tip would break through, and nothing is stored', async () => {
    const user = userEvent.setup();
    open(side([{ ...pin, depth: 0.4375 }], 0.5));
    const before = rows();
    await user.selectOptions(bottom()!, 'pointed');
    expect(rows()).toBe(before);
    expect(screen.getByRole('alert').textContent).toMatch(/point runs through/);
    expect(bottom()!.value).toBe('flat');
  });
  it('hidden on a through row and on a cam row; no note on a flat one', () => {
    open(side([{ ...pin, depth: 'through' }]));
    expect(bottom()).toBeNull();
    expect(screen.queryByText(ANY_NOTE)).toBeNull();
    cleanup();
    open(camPart({ id: 'side' }));
    expect(bottom()).toBeNull();
  });
  it('a cam row that stores a point shows the cam note, and only it (fu 1083)', () => {
    open(camPart({ id: 'side', holes: [{ ...CAM, point: true }, { ...BOLT }] }));
    expect(screen.getByText(CAM_NOTE)).toBeInTheDocument();
    expect(screen.getAllByText(ANY_NOTE)).toHaveLength(1);
  });
  it('a straight blind row entering through an end miter shows the end-cut note, and only it (fu 1083)', () => {
    const T12 = Math.tan((12 * Math.PI) / 180);
    const miter: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
    const r: HoleRow = { id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: depthAt(miter, 1.5) + 1, along: 'width', alongFrom: 'min', station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375, point: true };
    open(createBoard({ id: 'side', name: 'Rail', length: 20, width: 3, thickness: 0.75, posture: 'on-edge', angleCuts: [miter], holes: [r] }));
    expect(screen.getByText(END_NOTE)).toBeInTheDocument();
    expect(screen.getAllByText(ANY_NOTE)).toHaveLength(1);
    expect(bottom()).toBeNull();
  });
  it('RF3: a pointed row made through keeps point: true and shows the note; made blind again shows Pointed', async () => {
    const user = userEvent.setup();
    open(side([{ ...pin, point: true }]));
    await user.click(screen.getByLabelText('Through'));
    expect(rows()[0]!.depth).toBe('through');
    expect(rows()[0]!.point).toBe(true);
    expect(screen.getByText(NOTE)).toBeInTheDocument();
    expect(screen.getAllByText(ANY_NOTE)).toHaveLength(1);
    expect(bottom()).toBeNull();
    await user.click(screen.getByLabelText('Through'));
    expect(rows()[0]!.depth).not.toBe('through');
    expect(bottom()!.value).toBe('pointed');
    expect(screen.queryByText(ANY_NOTE)).toBeNull();
  });
  it('a tilted blind pointed row shows the Bottom select and no note (fu 1079)', () => {
    open(side([{ ...pin, point: true, tiltAlong: 0.2 }], 1.5));
    expect(bottom()!.value).toBe('pointed');
    expect(screen.queryByText(ANY_NOTE)).toBeNull();
  });
  it('a through pointed row shows the shape note in its new words (fu 1079)', () => {
    open(side([{ ...pin, point: true, depth: 'through' }]));
    expect(screen.getByText(NOTE)).toBeInTheDocument();
  });
});

describe('the Bottom select: brad point (fu 1081, brad-point spec §5)', () => {
  it('offers five bottoms; Brad point stores \'brad\', and reads back', async () => {
    const user = userEvent.setup();
    open(side([pin]));
    expect([...bottom()!.options].map((o) => o.text)).toEqual(['Flat', 'Pointed (twist bit, 118°)', 'Pointed (split point, 135°)', 'Pointed (spotting bit, 90°)', 'Brad point']);
    await user.selectOptions(bottom()!, 'brad');
    expect(rows()[0]!.point).toBe('brad');
    expect(bottom()!.value).toBe('brad');
    expect(screen.getByText(/brad point \(tip 7\/16"\)/)).toBeInTheDocument();
    await user.selectOptions(bottom()!, 'pointed');
    expect(rows()[0]!.point).toBe(true);
    await user.selectOptions(bottom()!, 'flat');
    expect('point' in rows()[0]!).toBe(false);
  });
  it('refused when the spur would break through: 3/8" deep in 7/16" stock', async () => {
    const user = userEvent.setup();
    open(side([pin], 0.4375));
    const before = rows();
    await user.selectOptions(bottom()!, 'brad');
    expect(rows()).toBe(before);
    expect(screen.getByRole('alert').textContent).toMatch(/point runs through/);
  });
  it('a stored brad point on a cam row shows the cam note', () => {
    open(camPart({ id: 'side', holes: [{ ...CAM, point: 'brad' }, { ...BOLT }] }));
    expect(screen.getByText(CAM_NOTE)).toBeInTheDocument();
  });
  it('a tilted blind row can be made brad-point (fu 1079)', async () => {
    const user = userEvent.setup();
    open(side([{ ...pin, tiltAlong: 0.2 }]));
    await user.selectOptions(bottom()!, 'brad');
    expect(rows()[0]!.point).toBe('brad');
    expect(screen.queryByText(ANY_NOTE)).toBeNull();
  });
});

describe('the Bottom select: twist point angles (fu 1082, bit angle spec §6)', () => {
  it('135° and 90° store the angle beside point: true, read back, and say it on the bench line; 118° and Brad drop it', async () => {
    const user = userEvent.setup();
    open(side([pin]));
    await user.selectOptions(bottom()!, 'pointed135');
    expect(rows()[0]!.point).toBe(true);
    expect(rows()[0]!.pointAngle).toBe(135);
    expect(bottom()!.value).toBe('pointed135');
    expect(screen.getByText(/pointed 135° \(tip/)).toBeInTheDocument();
    await user.selectOptions(bottom()!, 'pointed90');
    expect(rows()[0]!.pointAngle).toBe(90);
    expect(bottom()!.value).toBe('pointed90');
    await user.selectOptions(bottom()!, 'pointed');
    expect(rows()[0]!.point).toBe(true);
    expect('pointAngle' in rows()[0]!).toBe(false);
    expect(bottom()!.value).toBe('pointed');
    await user.selectOptions(bottom()!, 'pointed135');
    await user.selectOptions(bottom()!, 'brad');
    expect(rows()[0]!.point).toBe('brad');
    expect('pointAngle' in rows()[0]!).toBe(false);
    await user.selectOptions(bottom()!, 'pointed90');
    await user.selectOptions(bottom()!, 'flat');
    expect('point' in rows()[0]!).toBe(false);
    expect('pointAngle' in rows()[0]!).toBe(false);
  });
  it('a 90° point that would break through is refused where 118° fits: 1/4" bore 3/8" deep in 15/32" stock (tips 0.450 and 0.500)', async () => {
    const user = userEvent.setup();
    open(side([{ ...pin, depth: 0.375 }], 15 / 32));
    await user.selectOptions(bottom()!, 'pointed');
    expect(rows()[0]!.point).toBe(true);
    const before = rows();
    await user.selectOptions(bottom()!, 'pointed90');
    expect(rows()).toBe(before);
    expect(screen.getByRole('alert').textContent).toMatch(/point runs through/);
  });
});
