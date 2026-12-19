import { act, fireEvent, render, screen } from '@testing-library/react';
import { useStore } from '../store/store';
import { apronTable, framedTable } from '../document/stretchFixtures';
import { StretchSection } from './StretchSection';
import { EditLock } from './EditLock';
import { previewText } from '../document/stretchText';
import { worldParts } from '../document/tree';

/** Parametric-resize spec §8: the Overall size section. The apron table is x 0-48, y 0-30, z 0-24. */
const load = (ids: string[] | 'all' | 'one') => act(() => {
  const doc = apronTable();
  useStore.getState().replaceDocument(doc);
  useStore.setState({ selectedIds: ids === 'all' ? doc.boards.map((b) => b.id) : ids === 'one' ? [doc.boards[0]!.id] : ids });
});
const view = () => render(<EditLock><StretchSection /></EditLock>);
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const xOf = (name: string) => useStore.getState().doc.boards.find((b) => b.name === name)!.position[0];

describe('StretchSection', () => {
  afterEach(() => act(() => { useStore.getState().setExplode(0); useStore.getState().setStretchGuide(null); }));

  it('shown for 2+ items under Overall size, with three fields', () => {
    load('all');
    view();
    expect(screen.getByRole('heading', { name: 'Overall size' })).toBeInTheDocument();
    expect(screen.getAllByRole('textbox')).toHaveLength(3);
  });

  // fu 545 (part-stretch spec C1-C3): one part shows the section headed Stretch, without its thickness axis.
  const loadPart = (name: string, patch: Record<string, unknown> = {}) => act(() => {
    const doc = apronTable();
    const boards = doc.boards.map((b) => (b.name === name ? { ...b, ...patch } : b));
    useStore.getState().replaceDocument({ ...doc, boards });
    useStore.setState({ selectedIds: [boards.find((b) => b.name === name)!.id] });
  });
  const part = (name: string) => worldParts(useStore.getState().doc).find((b) => b.name === name)!;

  it('one part: headed Stretch, its two non-thickness axes (the Top: X 48", Z 24", no Y)', () => {
    loadPart('Top');
    view();
    expect(screen.getByRole('heading', { name: 'Stretch' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Overall size' })).toBeNull();
    expect(screen.getByLabelText('Width (X)')).toHaveValue('48"');
    expect(screen.getByLabelText('Depth (Z)')).toHaveValue('24"');
    expect(screen.queryByLabelText('Height (Y)')).toBeNull();
  });

  it('one part standing on edge: the thickness on X, so Y and Z are offered', () => {
    loadPart('Left apron');
    view();
    expect(screen.queryByLabelText('Width (X)')).toBeNull();
    expect(screen.getByLabelText('Height (Y)')).toHaveValue('4"');
    expect(screen.getByLabelText('Depth (Z)')).toHaveValue('20-1/2"');
  });

  it('previewText: both counts are left off only when both are zero (C5)', () => {
    const u = apronTable().units;
    expect(previewText({ from: 48, to: 54, moves: [], stays: [] }, ['Top'], u)).toBe('48" → 54": grows Top');
    expect(previewText({ from: 48, to: 54, moves: ['a'], stays: [] }, ['Top'], u)).toBe('48" → 54": grows Top · moves 1 · 0 stay');
    expect(previewText({ from: 48, to: 54, moves: [], stays: ['a'] }, ['Top'], u)).toBe('48" → 54": grows Top · moves 0 · 1 stay');
  });

  it('previewText names every hole row a stretch re-lays, alike ones counted (fu 546 review)', () => {
    const u = { display: 'imperial-fractional', precision: 16 } as const;
    const rows = [{ part: 'Side', from: 16, to: 18 }, { part: 'Side', from: 16, to: 18 }, { part: 'Rail', from: 2, to: 1 }];
    expect(previewText({ from: 36, to: 40, moves: [], stays: [], rows }, ['Side', 'Rail'], u))
      .toBe('36" → 40": grows Side, Rail · Side\'s hole row 16 → 18 holes ×2 · Rail\'s hole row 2 → 1 holes');
    expect(previewText({ from: 36, to: 40, moves: [], stays: [], rows: [] }, ['Side'], u)).toBe('36" → 40": grows Side');
  });

  it('one part: arm, preview, Stretch, one undo restores', () => {
    loadPart('Top');
    view();
    type('Width (X)', '54"');
    expect(screen.getByLabelText('Stretch at')).toHaveValue('24"');
    expect(screen.getByText('48" → 54": grows Top')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stretch' }));
    expect(part('Top').length).toBe(54);
    act(() => useStore.getState().undo());
    expect(part('Top').length).toBe(48);
  });

  it('shown with one assembly selected', () => {
    act(() => {
      useStore.getState().replaceDocument(apronTable());
      useStore.setState({ selectedIds: useStore.getState().doc.boards.slice(0, 2).map((b) => b.id) });
      useStore.getState().groupSelected();
    });
    view();
    expect(screen.getByRole('heading', { name: 'Overall size' })).toBeInTheDocument();
    expect(screen.getByLabelText('Width (X)')).toHaveValue('1-3/4"');
  });

  it('the three fields show the extent', () => {
    load('all');
    view();
    expect(screen.getByLabelText('Width (X)')).toHaveValue('48"');
    expect(screen.getByLabelText('Height (Y)')).toHaveValue('30"');
    expect(screen.getByLabelText('Depth (Z)')).toHaveValue('24"');
  });

  it('typing arms the line at the middle and the guide; nothing commits on blur', () => {
    load('all');
    view();
    const before = useStore.getState().doc;
    type('Width (X)', '54"');
    fireEvent.blur(screen.getByLabelText('Width (X)'));
    expect(useStore.getState().doc).toBe(before);
    expect(screen.getByLabelText('Stretch at')).toHaveValue('24"');
    expect(screen.getByText('from the left')).toBeInTheDocument();
    expect(useStore.getState().stretchGuide).toEqual({ axis: 0, at: 24 });
    type('Height (Y)', '36"');
    expect(screen.getByLabelText('Stretch at')).toHaveValue('15"');
    expect(screen.getByText('from the bottom')).toBeInTheDocument();
    expect(useStore.getState().stretchGuide).toEqual({ axis: 1, at: 15 });
  });

  it('the preview reads previewText', () => {
    load('all');
    view();
    type('Width (X)', '54"');
    expect(screen.getByText('48" → 54": grows Front apron, Back apron, Top · moves 3 · 3 stay')).toBeInTheDocument();
  });

  it('a refusal shows as a status and Stretch is disabled', () => {
    load('all');
    view();
    type('Width (X)', '54"');
    type('Stretch at', '50"');
    expect(screen.getByRole('status')).toHaveTextContent('The stretch line must be inside the selection.');
    expect(screen.getByRole('button', { name: 'Stretch' })).toBeDisabled();
  });

  it('Stretch applies, clears the armed state and the guide', () => {
    load('all');
    view();
    type('Width (X)', '54"');
    fireEvent.click(screen.getByRole('button', { name: 'Stretch' }));
    expect(xOf('Right back leg')).toBe(52.25);
    expect(xOf('Left back leg')).toBe(0);
    expect(useStore.getState().stretchGuide).toBeNull();
    expect(screen.queryByLabelText('Stretch at')).toBeNull();
    expect(screen.getByLabelText('Width (X)')).toHaveValue('54"');
  });

  it('Cancel restores the fields and clears the guide; Middle resets the line', () => {
    load('all');
    view();
    type('Width (X)', '54"');
    type('Stretch at', '10"');
    expect(useStore.getState().stretchGuide).toEqual({ axis: 0, at: 10 });
    fireEvent.click(screen.getByRole('button', { name: 'Middle' }));
    expect(screen.getByLabelText('Stretch at')).toHaveValue('24"');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByLabelText('Width (X)')).toHaveValue('48"');
    expect(useStore.getState().stretchGuide).toBeNull();
    expect(screen.queryByLabelText('Stretch at')).toBeNull();
  });

  it('a selection change disarms', () => {
    load('all');
    view();
    type('Width (X)', '54"');
    act(() => useStore.setState({ selectedIds: useStore.getState().doc.boards.slice(0, 3).map((b) => b.id) }));
    expect(screen.queryByLabelText('Stretch at')).toBeNull();
  });

  it('disabled while exploded', () => {
    load('all');
    act(() => useStore.getState().setExplode(0.5));
    view();
    expect(screen.getByLabelText('Width (X)')).toBeDisabled();
  });

  it('editing the size of the armed axis keeps the line and the guide', () => {
    load('all');
    view();
    type('Width (X)', '54"');
    type('Stretch at', '10"');
    type('Width (X)', '56"');
    expect(screen.getByLabelText('Stretch at')).toHaveValue('10"');
    expect(useStore.getState().stretchGuide).toEqual({ axis: 0, at: 10 });
  });

  it('a stale refusal from Stretch clears on the next edit', () => {
    load('all');
    view();
    type('Width (X)', '54"');
    const real = useStore.getState().stretchItems;
    act(() => useStore.setState({ stretchItems: () => 'Refused by the store.' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stretch' }));
    expect(screen.getByRole('status')).toHaveTextContent('Refused by the store.');
    type('Stretch at', '12"');
    expect(screen.queryByRole('status')).toBeNull();
    act(() => useStore.setState({ stretchItems: real }));
  });

  it("the preview names a part inside an assembly by its own name, not a path name", () => {
    act(() => {
      const doc = framedTable();
      useStore.getState().replaceDocument(doc);
      useStore.setState({ selectedIds: [...doc.boards.map((b) => b.id), ...doc.instances.map((i) => i.id)] });
    });
    view();
    type('Depth (Z)', '30"');
    // Z 0-24, line at 12: End apron (z 1.75-22.25, in both frames) and Top span; the front leg, front apron move.
    expect(screen.getByText('24" → 30": grows Top, End apron, End apron · moves 3 · 3 stay')).toBeInTheDocument();
    expect(screen.queryByText(/›/)).toBeNull();
  });
});
