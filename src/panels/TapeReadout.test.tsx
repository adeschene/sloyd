import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { keepTapeDimension, shownTapeNotice, useStore } from '../store/store';
import { createDocument, sameSnapPoint, worldParts } from '../document/document';
import { boardSnapPoints } from '../document/snapPoints';
import { TapeReadout } from './TapeReadout';

// The readout parses the typed distance in the PROJECT's units (metric-display spec): a bare number is mm in a metric
// project. Driven like App.test's tape block — an anchor and a locked axis in the store — with the readout alone.
const anchored = (display: 'imperial-fractional' | 'metric-mm') => {
  useStore.getState().replaceDocument(createDocument('T'));
  useStore.getState().addBoard();
  if (display === 'metric-mm') useStore.getState().setUnitsDisplay('metric-mm');
  const board = worldParts(useStore.getState().doc)[0]!;
  const origin = boardSnapPoints(board).find((p) => p.at[0] === 0 && p.at[1] === 0 && p.at[2] === 0)!;
  expect(origin).toBeDefined();
  act(() => {
    useStore.getState().setTool('tape');
    useStore.getState().setTapeAnchor(origin);
    useStore.getState().setTapeAxis('x');
  });
  render(<TapeReadout />);
  return screen.getByLabelText('Guide distance from anchor');
};

describe('TapeReadout units', () => {
  it('a metric project reads a typed 250 as 250 mm: the guide lands at exactly 250 / 25.4', async () => {
    const box = anchored('metric-mm');
    await userEvent.type(box, '250{Enter}');
    const guides = useStore.getState().doc.guides;
    expect(guides).toHaveLength(1);
    expect(guides[0]!.at).toEqual([250 / 25.4, 0, 0]);
    expect(guides[0]!.at[0]).toBe(250 / 25.4);
  });
  it('an imperial project reads the same 250 as inches', async () => {
    const box = anchored('imperial-fractional');
    await userEvent.type(box, '250{Enter}');
    expect(useStore.getState().doc.guides[0]!.at[0]).toBe(250);
  });
});

describe('TapeReadout lines (construction-lines spec §3.2, plan A1)', () => {
  const lockZ = (withLine = false) => {
    useStore.getState().replaceDocument(createDocument('T'));
    if (withLine) useStore.getState().addGuideLine({ at: [1, 2, 0], axis: 'z' });
    act(() => {
      useStore.getState().setTool('tape');
      useStore.getState().setTapeAnchor({ at: [1, 2, 3], owner: { type: 'guide', id: 'x' } } as never);
      useStore.getState().setTapeAxis('z');
    });
    render(<TapeReadout />);
    return screen.getByLabelText('Guide distance from anchor');
  };
  const hint = () => document.querySelector('.tape-readout-hint')!.textContent;

  it('Enter with nothing typed places the line and clears anchor and axis', async () => {
    const box = lockZ();
    expect(hint()).toBe('Along Z — Enter for a line, or type a distance');
    await userEvent.type(box, '{Enter}');
    expect(useStore.getState().doc.guides).toEqual([expect.objectContaining({ at: [1, 2, 0], axis: 'z' })]);
    expect(useStore.getState().tapeAnchor).toBeNull();
    expect(useStore.getState().tapeAxis).toBeNull();
    expect(screen.queryByTestId('tape-readout-error')).toBeNull();
  });

  it('a duplicate adds nothing, keeps anchor and axis, and the hint says so', async () => {
    const box = lockZ(true);
    expect(hint()).toBe('Along Z — that line is already there; type a distance');
    await userEvent.type(box, '{Enter}');
    expect(useStore.getState().doc.guides).toHaveLength(1);
    expect(useStore.getState().tapeAnchor).not.toBeNull();
    expect(useStore.getState().tapeAxis).toBe('z');
  });

  it('typing restores "Enter to place"; a typed distance still places a point', async () => {
    const box = lockZ();
    await userEvent.type(box, '3');
    expect(hint()).toBe('Along Z — Enter to place, Shift+Enter to move the anchor there');
    await userEvent.type(box, '{Enter}');
    const g = useStore.getState().doc.guides;
    expect(g).toHaveLength(1);
    expect(g[0]).toEqual(expect.objectContaining({ at: [1, 2, 6] }));
    expect(g[0]!.axis).toBeUndefined();
  });

  it('anchored with no axis, empty Enter adds no guide (no-direction as before)', async () => {
    const box = lockZ();
    act(() => useStore.getState().setTapeAxis(null));
    await userEvent.type(box, '{Enter}');
    expect(useStore.getState().doc.guides).toHaveLength(0);
    expect(screen.getByTestId('tape-readout-error').textContent).toBe('Hover a point, or press X / Y / Z');
  });

  describe('no axis, a hover', () => {
    const hov = { at: [4, 6, 3], owner: { type: 'guide', id: 'h' } } as never;
    const oblique = (stored = false) => {
      const box = lockZ();
      if (stored) useStore.getState().addGuideLine({ at: [1, 2, 3], to: [4, 6, 3] });
      act(() => {
        useStore.getState().setTapeAxis(null);
        useStore.getState().setTapeHover(hov);
      });
      return box;
    };

    it('Enter in the input adds one oblique guide and clears the anchor', async () => {
      const box = oblique();
      await userEvent.type(box, '{Enter}');
      expect(useStore.getState().doc.guides).toEqual([expect.objectContaining({ at: [1, 2, 3], to: [4, 6, 3] })]);
      expect(useStore.getState().tapeAnchor).toBeNull();
    });

    it('Enter with no hover shows the no-direction error and adds nothing', async () => {
      const box = lockZ();
      act(() => useStore.getState().setTapeAxis(null));
      await userEvent.type(box, '{Enter}');
      expect(useStore.getState().doc.guides).toHaveLength(0);
      expect(screen.getByTestId('tape-readout-error').textContent).toBe('Hover a point, or press X / Y / Z');
    });

    it('the hint offers the line with a hover, the distance without', () => {
      oblique();
      expect(hint()).toBe('Enter for a line through both points, or type a distance · Shift+D keeps the straight distance · A marks one side of an angle');
      act(() => useStore.getState().setTapeHover(null));
      expect(hint()).toBe('Type a distance, Enter to place');
    });

    it('the hint says an already-stored line is there', () => {
      oblique(true);
      expect(hint()).toBe('That line is already there; type a distance · Shift+D keeps the straight distance · A marks one side of an angle');
    });

    it('a typed 3 with a hover still adds a guide point', async () => {
      const box = oblique();
      await userEvent.type(box, '3{Enter}');
      const g = useStore.getState().doc.guides;
      expect(g).toHaveLength(1);
      expect('to' in g[0]! ? g[0]!.to : undefined).toBeUndefined();
      expect(g[0]!.axis).toBeUndefined();
    });
  });
});

describe('TapeReadout Shift+Enter steps the anchor (construction-lines 2, spec §4.1)', () => {
  const corner = () => {
    useStore.getState().replaceDocument(createDocument('T'));
    useStore.getState().addBoard();
    const board = worldParts(useStore.getState().doc)[0]!;
    const c = boardSnapPoints(board).find((p) => p.at[0] === 24 && p.at[1] === 0.75 && p.at[2] === 0)!;
    expect(c).toBeDefined();
    act(() => {
      useStore.getState().setTool('tape');
      useStore.getState().setTapeAnchor(c);
      useStore.getState().setTapeAxis('z');
    });
    render(<TapeReadout />);
    return { box: screen.getByLabelText('Guide distance from anchor'), c };
  };
  const hint = () => document.querySelector('.tape-readout-hint')!.textContent;

  it('moves the anchor to the offset point: no guide, no undo entry, axis kept, text cleared', async () => {
    const { box, c } = corner();
    const past = useStore.getState().past.length;
    await userEvent.type(box, '3{Shift>}{Enter}{/Shift}');
    const a = useStore.getState().tapeAnchor!;
    expect(a.kind).toBe('offset');
    expect(a.at).toEqual([24, 0.75, 3]);
    expect(sameSnapPoint(a.base!, c)).toBe(true);
    expect(useStore.getState().doc.guides).toHaveLength(0);
    expect(useStore.getState().past.length).toBe(past);
    expect(useStore.getState().tapeAxis).toBe('z');
    expect((box as HTMLInputElement).value).toBe('');
  });

  it('end to end: step along Z, lock X, Enter adds the X line through the stepped point', async () => {
    const { box } = corner();
    await userEvent.type(box, '3{Shift>}{Enter}{/Shift}');
    act(() => useStore.getState().setTapeAxis('x'));
    await userEvent.type(box, '{Enter}');
    expect(useStore.getState().doc.guides).toEqual([expect.objectContaining({ at: [0, 0.75, 3], axis: 'x' })]);
  });

  it('chains: a second step keeps base at the original corner', async () => {
    const { box, c } = corner();
    await userEvent.type(box, '3{Shift>}{Enter}{/Shift}');
    await userEvent.type(box, '2{Shift>}{Enter}{/Shift}');
    const a = useStore.getState().tapeAnchor!;
    expect(a.at).toEqual([24, 0.75, 5]);
    expect(sameSnapPoint(a.base!, c)).toBe(true);
    expect(a.base!.base).toBeUndefined();
  });

  it('an unreadable length errors and moves nothing', async () => {
    const { box, c } = corner();
    await userEvent.type(box, 'abc{Shift>}{Enter}{/Shift}');
    expect(screen.getByTestId('tape-readout-error').textContent).toBe("Can't read that as a length");
    expect(useStore.getState().tapeAnchor).toBe(c);
  });

  it('with nothing typed Shift+Enter is Enter: it places the line', async () => {
    const { box } = corner();
    await userEvent.type(box, '{Shift>}{Enter}{/Shift}');
    expect(useStore.getState().doc.guides).toHaveLength(1);
    expect(useStore.getState().tapeAnchor).toBeNull();
  });

  it('the hint names Shift+Enter once a distance is typed, with an axis or a hover', async () => {
    const { box } = corner();
    await userEvent.type(box, '3');
    expect(hint()).toBe('Along Z — Enter to place, Shift+Enter to move the anchor there');
    act(() => {
      useStore.getState().setTapeAxis(null);
      useStore.getState().setTapeHover({ at: [4, 6, 3], owner: { type: 'guide', id: 'h' } } as never);
    });
    expect(hint()).toBe('Enter to place, Shift+Enter to move the anchor there');
  });

  it('typed text with no axis and no hover keeps the plain hint (Amended A7: Shift+Enter is not offered)', async () => {
    const { box } = corner();
    act(() => {
      useStore.getState().setTapeAxis(null);
      useStore.getState().setTapeHover(null);
    });
    await userEvent.type(box, '3');
    expect(hint()).toBe('Type a distance, Enter to place');
  });

  it('undo right after a step: the guide is gone and the anchor is null (review focus 2)', async () => {
    const { box } = corner();
    act(() => useStore.getState().addGuide([1, 1, 1]));
    await userEvent.type(box, '3{Shift>}{Enter}{/Shift}');
    expect(useStore.getState().tapeAnchor!.kind).toBe('offset');
    act(() => useStore.getState().undo());
    expect(useStore.getState().doc.guides).toHaveLength(0);
    expect(useStore.getState().tapeAnchor).toBeNull();
  });
});

describe('TapeReadout placed dimensions (spec §3)', () => {
  const hintText = () => document.querySelector('.tape-readout-hint')!.textContent;
  const mount = (n: number) => {
    useStore.getState().replaceDocument(createDocument('T'));
    useStore.getState().addBoard();
    const pts = boardSnapPoints(worldParts(useStore.getState().doc)[0]!);
    let pair: [typeof pts[number], typeof pts[number]] | null = null;
    for (const a of pts) for (const b of pts) {
      if (!pair && a.at.filter((v, i) => Math.abs(v - b.at[i]!) > 1e-9).length === n) pair = [a, b];
    }
    act(() => {
      useStore.getState().setTool('tape');
      useStore.getState().setTapeAnchor(pair![0]);
      useStore.getState().setTapeHover(pair![1]);
    });
    render(<TapeReadout />);
  };

  it('the hint gains the D suffix for an aligned pair and not for an oblique one', () => {
    mount(1);
    expect(hintText()).toMatch(/ · D keeps it as a dimension · A marks one side of an angle$/);
  });
  it('no suffix for an oblique pair with no lock', () => {
    mount(2);
    expect(hintText()).not.toMatch(/D keeps it/);
  });
  // A fixed pair (not one derived from the tested condition): the origin corner and the corner across the bottom face,
  // differing on X and Z only. A lock on X or Z decides; a lock on Y, which they are level along, does not.
  it('a fixed oblique pair: X and Z locks bring the suffix, a Y lock does not', () => {
    useStore.getState().replaceDocument(createDocument('T'));
    useStore.getState().addBoard();
    const pts = boardSnapPoints(worldParts(useStore.getState().doc)[0]!);
    const at = (x: number, y: number, z: number) => pts.find((p) => p.at[0] === x && p.at[1] === y && p.at[2] === z)!;
    const b = worldParts(useStore.getState().doc)[0]!;
    const far = at(b.length, 0, b.width);
    expect(far).toBeDefined();
    act(() => {
      useStore.getState().setTool('tape');
      useStore.getState().setTapeAnchor(at(0, 0, 0));
      useStore.getState().setTapeHover(far);
    });
    render(<TapeReadout />);
    expect(hintText()).not.toMatch(/D keeps it/);
    act(() => { useStore.getState().setTapeAxis('x'); });
    expect(hintText()).toMatch(/ · D keeps it as a dimension$/);
    act(() => { useStore.getState().setTapeAxis('y'); });
    expect(hintText()).not.toMatch(/D keeps it/);
    act(() => { useStore.getState().setTapeAxis('z'); });
    expect(hintText()).toMatch(/ · D keeps it as a dimension$/);
  });
  it('no suffix once a distance is typed', async () => {
    mount(1);
    await userEvent.type(screen.getByLabelText('Guide distance from anchor'), '2');
    expect(hintText()).not.toMatch(/D keeps it/);
  });
  it('the typed-pending refusal goes when the box is cleared, and the hint offers D again (ruling 16)', () => {
    mount(1);
    act(() => { useStore.getState().setTapeTyped('3'); keepTapeDimension(); });
    expect(screen.getByTestId('tape-readout-error')).toHaveTextContent('Clear the typed distance to keep a dimension.');
    act(() => { useStore.getState().setTapeTyped(''); });
    expect(shownTapeNotice(useStore.getState())).toBeNull();
    expect(screen.queryByTestId('tape-readout-error')).toBeNull();
    expect(hintText()).toMatch(/ · D keeps it as a dimension · A marks one side of an angle$/);
  });
  it('a notice shows in the error slot and clears when the axis changes', () => {
    mount(2);
    act(() => { useStore.getState().setTapeNotice('Lock an axis (X, Y or Z) to keep a dimension.'); });
    expect(screen.getByTestId('tape-readout-error')).toHaveTextContent('Lock an axis');
    act(() => { useStore.getState().setTapeAxis('y'); });
    expect(screen.queryByText('Lock an axis (X, Y or Z) to keep a dimension.')).toBeNull();
  });
});

describe('TapeReadout angles (angle dimensions spec §4)', () => {
  const at = (x: number, y: number, z: number): import('../document/document').SnapPoint => ({ kind: 'guide', at: [x, y, z], owner: { type: 'guide', id: 'g' } });
  const s = () => useStore.getState();
  const hintText = () => document.querySelector('.tape-readout-hint')!.textContent;
  const start = () => {
    s().replaceDocument(createDocument('T'));
    act(() => { s().setTool('tape'); s().setTapeAnchor(at(0, 0, 0)); s().setTapeHover(at(3, 4, 0)); });
    render(<TapeReadout />);
    return screen.getByLabelText('Guide distance from anchor');
  };

  it('A in the empty box marks a side, says so, reads the angle to the next point, and keeps it', async () => {
    const box = start();
    await userEvent.type(box, 'a');
    expect(box).toHaveValue('');
    expect(hintText()).toBe('One side marked · hover the other side and press A');
    act(() => s().setTapeHover(at(0, 7, 0)));
    expect(hintText()).toBe('One side marked · A keeps the angle, 36.9°');
    await userEvent.type(box, 'A');
    expect(s().doc.dimensions).toHaveLength(1);
    expect(hintText()).not.toContain('One side marked');
  });
  it('with text in the box A is a character, and nothing is marked', async () => {
    const box = start();
    await userEvent.type(box, '2a');
    expect(box).toHaveValue('2a');
    expect(s().tapeSide).toBeNull();
  });
  it('an axis lock offers no angle', () => {
    start();
    act(() => s().setTapeAxis('x'));
    expect(hintText()).not.toContain('angle');
  });
});
