import { Profiler } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { formatLength, IMPERIAL } from '../units/length';
import { ViewportControls, EXPLODED_TITLE } from './ViewportControls';

beforeEach(() => useStore.getState().replaceDocument(createDocument('Test')));

const noop = () => {};
function renderControls(overrides: Partial<Parameters<typeof ViewportControls>[0]> = {}) {
  return render(
    <ViewportControls orthographic={false} onToggleProjection={noop} showGrid onToggleGrid={noop}
      showAxes onToggleAxes={noop} showGuides onToggleGuides={noop} showSizes onToggleSizes={noop}
      onView={noop} onSaveImage={() => Promise.resolve()} {...overrides} />,
  );
}
const btn = (name: string) => screen.getByRole('button', { name });

describe('ViewportControls tools', () => {
  afterEach(() => { act(() => useStore.getState().setTool('select')); });

  it('presses the active tool and switches tool on click', async () => {
    renderControls();
    expect(btn('Select')).toHaveAttribute('aria-pressed', 'true');
    expect(btn('Tape')).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(btn('Tape'));
    expect(useStore.getState().tool).toBe('tape');
    expect(btn('Tape')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(btn('Move'));
    expect(useStore.getState().tool).toBe('move');
  });

  it('shows "Select a part to move" in the Move tool exactly while nothing is selected', () => {
    renderControls();
    act(() => useStore.getState().setTool('move'));
    expect(screen.getByText('Select a part to move')).toBeInTheDocument();
    act(() => useStore.getState().addBoard());
    expect(screen.queryByText('Select a part to move')).not.toBeInTheDocument();
    act(() => {
      useStore.getState().addBoard();
      useStore.getState().selectAll();
    });
    expect(screen.queryByText('Select a part to move')).not.toBeInTheDocument();
    act(() => useStore.getState().selectBoard(null));
    expect(screen.getByText('Select a part to move')).toBeInTheDocument();
  });
});

describe('ViewportControls while exploded', () => {
  afterEach(() => { act(() => useStore.getState().setExplode(0)); });

  it('disables Move and Tape (not Select) and says why', () => {
    renderControls();
    act(() => useStore.getState().setExplode(0.4));
    expect(btn('Move')).toBeDisabled();
    expect(btn('Tape')).toBeDisabled();
    expect(btn('Select')).not.toBeDisabled();
    expect(btn('Move')).toHaveAttribute('title', EXPLODED_TITLE);
    act(() => useStore.getState().setExplode(0));
    expect(btn('Move')).not.toBeDisabled();
  });
});

describe('ViewportControls projection', () => {
  it('presses Perspective or Orthographic to match, and only the other one toggles', async () => {
    const onToggleProjection = vi.fn();
    renderControls({ orthographic: false, onToggleProjection });
    expect(btn('Perspective')).toHaveAttribute('aria-pressed', 'true');
    expect(btn('Orthographic')).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(btn('Perspective'));
    expect(onToggleProjection).not.toHaveBeenCalled();
    await userEvent.click(btn('Orthographic'));
    expect(onToggleProjection).toHaveBeenCalledTimes(1);
  });

  it('when orthographic, Orthographic is pressed and Perspective toggles', async () => {
    const onToggleProjection = vi.fn();
    renderControls({ orthographic: true, onToggleProjection });
    expect(btn('Orthographic')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(btn('Orthographic'));
    expect(onToggleProjection).not.toHaveBeenCalled();
    await userEvent.click(btn('Perspective'));
    expect(onToggleProjection).toHaveBeenCalledTimes(1);
  });
});

describe('ViewportControls construction-line copy', () => {
  it('names the construction line in the Tape title', () => {
    renderControls();
    expect(btn('Tape')).toHaveAttribute('title', expect.stringContaining('; lock X, Y or Z and press Enter for a construction line (T)'));
  });
  it('calls the toggle guide points and lines', () => {
    renderControls();
    expect(btn('Guides')).toHaveAttribute('title', 'Show guide points and lines');
  });

  it('titles the Sizes toggle (live dimensions spec §7)', () => {
    renderControls();
    expect(btn('Sizes')).toHaveAttribute('title', "Show the selection's overall width, height and depth");
  });
});

describe('ViewportControls view toggles', () => {
  it.each([
    ['Grid', 'showGrid', 'onToggleGrid'],
    ['Origin', 'showAxes', 'onToggleAxes'],
    ['Guides', 'showGuides', 'onToggleGuides'],
    ['Sizes', 'showSizes', 'onToggleSizes'],
  ] as const)('%s reflects its state with aria-pressed and asks its parent to toggle', async (name, flag, cb) => {
    const { unmount } = renderControls({ [flag]: false });
    expect(btn(name)).toHaveAttribute('aria-pressed', 'false');
    unmount();
    const spy = vi.fn();
    renderControls({ [flag]: true, [cb]: spy });
    expect(btn(name)).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(btn(name));
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('drives the grid and the origin axes independently (follow-up 30)', async () => {
    const onToggleGrid = vi.fn();
    const onToggleAxes = vi.fn();
    renderControls({ showGrid: true, showAxes: false, onToggleGrid, onToggleAxes });
    await userEvent.click(btn('Origin'));
    expect(onToggleAxes).toHaveBeenCalledTimes(1);
    expect(onToggleGrid).not.toHaveBeenCalled();
  });

  it('keeps the toggles out of the document and off the undo stack', async () => {
    renderControls();
    const docBefore = useStore.getState().doc;
    const undoDepthBefore = useStore.getState().past.length;
    await userEvent.click(btn('Grid'));
    await userEvent.click(btn('Origin'));
    await userEvent.click(btn('Guides'));
    expect(useStore.getState().doc).toBe(docBefore);
    expect(useStore.getState().past.length).toBe(undoDepthBefore);
  });
});

describe('ViewportControls explode', () => {
  afterEach(() => { act(() => useStore.getState().setExplode(0)); });

  it('sets the explode amount from the slider and shows it as a percentage', () => {
    renderControls();
    const slider = screen.getByRole('slider', { name: 'Explode' });
    expect(slider).toHaveValue('0');
    fireEvent.change(slider, { target: { value: '0.5' } });
    expect(useStore.getState().explode).toBe(0.5);
    expect(screen.getByText('50%')).toBeInTheDocument();
  });

  it('shows the store value when a change is refused inside a gesture', () => {
    renderControls();
    const slider = screen.getByRole('slider', { name: 'Explode' });
    act(() => useStore.getState().beginGesture());
    fireEvent.change(slider, { target: { value: '0.5' } });
    act(() => useStore.getState().endGesture());
    expect(slider).toHaveValue('0');
  });
});

describe('ViewportControls standard views and Save image', () => {
  afterEach(() => { act(() => useStore.getState().setExplode(0)); });

  it('asks for each standard view by name', async () => {
    const onView = vi.fn();
    renderControls({ onView });
    for (const [name, view] of [['Front', 'front'], ['Side', 'side'], ['Top', 'top'], ['Iso', 'iso']] as const) {
      await userEvent.click(btn(name));
      expect(onView).toHaveBeenLastCalledWith(view);
    }
    expect(onView).toHaveBeenCalledTimes(4);
  });

  it('keeps the views and Save image enabled while exploded (they change nothing)', () => {
    renderControls();
    act(() => useStore.getState().setExplode(0.5));
    for (const name of ['Front', 'Side', 'Top', 'Iso', 'Save image']) expect(btn(name)).toBeEnabled();
  });

  it('saves once for a double click: the button is disabled while saving', async () => {
    let finish!: () => void;
    const onSaveImage = vi.fn(() => new Promise<void>((r) => { finish = r; }));
    renderControls({ onSaveImage });
    await userEvent.click(btn('Save image'));
    expect(btn('Save image')).toBeDisabled();
    await userEvent.click(btn('Save image'));
    expect(onSaveImage).toHaveBeenCalledTimes(1);
    await act(async () => { finish(); });
    expect(btn('Save image')).toBeEnabled();
  });

  it('shows "Could not save the image." when saving fails, and clears it on the next attempt', async () => {
    const onSaveImage = vi.fn()
      .mockRejectedValueOnce(new Error('no canvas'))
      .mockResolvedValueOnce(undefined);
    renderControls({ onSaveImage });
    await userEvent.click(btn('Save image'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save the image.');
    await userEvent.click(btn('Save image'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('ViewportControls section', () => {
  const withPart = () => {
    const doc = createDocument('Test');
    doc.boards = [createBoard({ id: 'a', length: 20, width: 6, thickness: 1.5, position: [0, 0, 0] })];
    useStore.getState().replaceDocument(doc);
  };
  afterEach(() => { act(() => { useStore.getState().setSection(null); useStore.setState({ hiddenIds: [] }); }); });
  it('is disabled with no parts', () => {
    renderControls();
    expect(btn('Section')).toBeDisabled();
  });
  it('turns on at the middle of the parts, seen from the front', async () => {
    withPart();
    renderControls();
    await userEvent.click(btn('Section'));
    expect(useStore.getState().section).toEqual({ axis: 'front', at: 3, flip: false });
    expect(btn('Section')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('group', { name: 'Section' })).toBeInTheDocument();
  });
  it('changing axis re-centres; Flip toggles; turning off clears', async () => {
    withPart();
    renderControls();
    await userEvent.click(btn('Section'));
    await userEvent.click(btn('Section side'));
    expect(useStore.getState().section).toEqual({ axis: 'side', at: 10, flip: false });
    await userEvent.click(btn('Flip'));
    expect(useStore.getState().section?.flip).toBe(true);
    await userEvent.click(btn('Section'));
    expect(useStore.getState().section).toBeNull();
  });
  it('the position field refuses a value outside the parts, never clamps', async () => {
    withPart();
    renderControls();
    await userEvent.click(btn('Section'));
    const field = screen.getByLabelText('Position');
    await userEvent.clear(field);
    await userEvent.type(field, '9{Enter}');
    expect(useStore.getState().section?.at).toBe(3);
    expect(field).toHaveAttribute('aria-invalid', 'true');
    await userEvent.clear(field);
    await userEvent.type(field, '1 1/2{Enter}');
    expect(useStore.getState().section?.at).toBe(1.5);
  });
  it('a stored position outside the span is shown, not moved', () => {
    withPart();
    act(() => useStore.getState().setSection({ axis: 'front', at: 40, flip: false }));
    renderControls();
    expect(useStore.getState().section?.at).toBe(40);
    expect((screen.getByLabelText('Position') as HTMLInputElement).value).toBe(formatLength(40, IMPERIAL));
  });
  it('off, follows whether any part is drawn: hiding the only part disables it, showing it enables it', () => {
    withPart();
    renderControls();
    expect(btn('Section')).not.toBeDisabled();
    act(() => useStore.setState({ hiddenIds: ['a'] }));
    expect(btn('Section')).toBeDisabled();
    act(() => useStore.setState({ hiddenIds: [] }));
    expect(btn('Section')).not.toBeDisabled();
  });
  it('off, a document edit that keeps parts drawn does not re-render the controls; on, it does', () => {
    withPart();
    let commits = 0;
    render(
      <Profiler id="vc" onRender={() => { commits += 1; }}>
        <ViewportControls orthographic={false} onToggleProjection={noop} showGrid onToggleGrid={noop}
          showAxes onToggleAxes={noop} showGuides onToggleGuides={noop} showSizes onToggleSizes={noop}
          onView={noop} onSaveImage={() => Promise.resolve()} />
      </Profiler>,
    );
    commits = 0;
    act(() => useStore.getState().updateBoard('a', { position: [1, 0, 0] }));
    act(() => useStore.getState().updateBoard('a', { position: [2, 0, 0] }));
    expect(commits).toBe(0);
    act(() => useStore.getState().setSection({ axis: 'front', at: 3, flip: false }));
    commits = 0;
    act(() => useStore.getState().updateBoard('a', { position: [3, 0, 0] }));
    expect(commits).toBeGreaterThan(0);
  });
  it('with every part hidden: the group stays usable and writes no NaN', async () => {
    withPart();
    renderControls();
    await userEvent.click(btn('Section'));
    act(() => useStore.setState({ hiddenIds: ['a'] }));
    await userEvent.click(btn('Section top'));
    expect(Number.isFinite(useStore.getState().section!.at)).toBe(true);
    expect(useStore.getState().section!.axis).toBe('front');
  });
});

describe('ViewportControls X-ray', () => {
  afterEach(() => { act(() => { useStore.getState().setXray(false); useStore.getState().setExplode(0); }); });

  it('the X-ray button toggles the store and shows its state', async () => {
    renderControls();
    expect(btn('X-ray')).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(btn('X-ray'));
    expect(useStore.getState().xray).toBe(true);
    expect(btn('X-ray')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(btn('X-ray'));
    expect(useStore.getState().xray).toBe(false);
  });

  it('it reflects a change made elsewhere', () => {
    renderControls();
    act(() => useStore.getState().setXray(true));
    expect(btn('X-ray')).toHaveAttribute('aria-pressed', 'true');
  });

  it('it carries the title and is enabled while exploded', () => {
    renderControls();
    expect(btn('X-ray')).toHaveAttribute('title', 'Fade every part but the selection, to see the joints inside');
    act(() => useStore.getState().setExplode(0.5));
    expect(btn('X-ray')).not.toBeDisabled();
  });
});

describe('ViewportControls: the Move tool notice (fu 1126)', () => {
  afterEach(() => { act(() => useStore.setState({ moveNotice: null, tool: 'select' })); });
  it('shows a refused commit under the Move tool while it stands, and hides it on any change', () => {
    renderControls();
    act(() => { useStore.getState().addBoard(); useStore.getState().setTool('move'); });
    const { doc, selectedIds } = useStore.getState();
    act(() => useStore.setState({ moveNotice: { text: 'Refused here.', doc, selectedIds } }));
    expect(screen.getByRole('alert')).toHaveTextContent('Refused here.');
    act(() => useStore.getState().setTool('select'));
    expect(screen.queryByText('Refused here.')).not.toBeInTheDocument();
    act(() => useStore.getState().setTool('move'));
    expect(screen.queryByText('Refused here.')).not.toBeInTheDocument();
  });
});
