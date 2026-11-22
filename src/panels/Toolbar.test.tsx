import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from '../store/store';
import { createDocument } from '../document/document';
import { Toolbar } from './Toolbar';

const reset = () => useStore.getState().replaceDocument(createDocument('Test'));

beforeEach(reset);

const noop = () => {};
const asyncNoop = async () => {};
// Duplicate reports a cause or null (follow-up 159); null is "it worked".
const asyncOk = async () => null;

function renderToolbar(overrides: Partial<Parameters<typeof Toolbar>[0]> = {}) {
  return render(
    <Toolbar
      onOpenCutList={noop}
      onOpenPlans={noop}
      libraryAvailable={false}
      activeId=""
      onOpenProject={async () => null}
      onNewProject={noop}
      onDuplicateProject={asyncOk}
      onDeleteProject={asyncNoop}
      onImportProject={noop}
      onOpenGenerate={noop}
      onOpenJoinery={noop}
      onOpenRefine={noop}
      onOpenSettings={noop}
      generating={null}
      {...overrides}
    />,
  );
}

describe('Toolbar', () => {
  it('opens the cut list', async () => {
    let opened = false;
    renderToolbar({ onOpenCutList: () => { opened = true; } });
    await userEvent.click(screen.getByText('Cut list'));
    expect(opened).toBe(true);
  });
});

describe('Project menu gating', () => {
  // The menu is gated behind `libraryAvailable` so a failed library adoption
  // degrades to today's single-project app rather than to a menu that lies
  // about being able to switch, duplicate, delete or import anything —
  // flipping this to `libraryAvailable ||` (i.e. always rendering) would
  // still pass every other test in this file, since none of them assert on
  // its absence. These two are what close that gap.
  it('does not render the project menu when the library is unavailable', () => {
    renderToolbar({ libraryAvailable: false });
    expect(screen.queryByLabelText('Open project menu')).toBeNull();
  });

  it('renders the project menu when the library is available', () => {
    renderToolbar({ libraryAvailable: true, activeId: 'p1' });
    expect(screen.getByLabelText('Open project menu')).toBeInTheDocument();
  });
});

const claude = (name = 'Claude') => screen.getByRole('button', { name });

describe('Toolbar Claude menu', () => {
  it.each([
    ['Generate…', 'onOpenGenerate'],
    ['Refine…', 'onOpenRefine'],
    ['Add joinery…', 'onOpenJoinery'],
  ] as const)('%s asks its parent to open its dialog', async (item, cb) => {
    const spy = vi.fn();
    renderToolbar({ [cb]: spy });
    await userEvent.click(claude());
    await userEvent.click(screen.getByRole('button', { name: item }));
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('reads Claude when nothing is running', () => {
    renderToolbar();
    expect(claude()).toBeInTheDocument();
  });

  it('counts finished runs on the trigger while a batch is live — done = total − live', () => {
    renderToolbar({ generating: { live: 1, total: 3 } });
    expect(claude('Claude · Generating 2/3…')).toBeInTheDocument();
  });

  it('still opens Generate while a batch is live', async () => {
    const onOpenGenerate = vi.fn();
    renderToolbar({ generating: { live: 2, total: 2 }, onOpenGenerate });
    await userEvent.click(claude('Claude · Generating 0/2…'));
    await userEvent.click(screen.getByRole('button', { name: 'Generate…' }));
    expect(onOpenGenerate).toHaveBeenCalledTimes(1);
  });

  it('opens Settings from the gear', async () => {
    const onOpenSettings = vi.fn();
    renderToolbar({ onOpenSettings });
    await userEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });
});

describe('Toolbar while exploded', () => {
  afterEach(() => { act(() => useStore.getState().setExplode(0)); });
  it('disables the project name, Add board, Undo and Redo', () => {
    act(() => { useStore.getState().addBoard(); useStore.getState().setExplode(0.4); });
    renderToolbar();
    expect(screen.getByRole('textbox', { name: 'Project name' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '+ Add board' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Redo' })).toBeDisabled();
  });
});

// Review V2 and S5, decision D4(b): the project name commits once, on blur or Enter, and never owns `gesturing`.
describe('the project name box', () => {
  const box = () => screen.getByRole('textbox', { name: 'Project name' });

  it('typing writes nothing until blur; the blur is ONE undo entry', async () => {
    const user = userEvent.setup();
    renderToolbar();
    await user.clear(box());
    await user.type(box(), 'Kitchen');
    expect(useStore.getState().doc.name).toBe('Test');
    expect(useStore.getState().past).toHaveLength(0);
    act(() => { box().blur(); });
    expect(useStore.getState().doc.name).toBe('Kitchen');
    expect(useStore.getState().past).toHaveLength(1);
  });

  it('an emptied name reverts and writes nothing (S5: it used to store "")', async () => {
    const user = userEvent.setup();
    renderToolbar();
    await user.clear(box());
    act(() => { box().blur(); });
    expect(useStore.getState().doc.name).toBe('Test');
    expect(box()).toHaveValue('Test');
    expect(useStore.getState().past).toHaveLength(0);
  });

  // MUTATE: give the box back its onFocus beginGesture / onBlur endGesture — red.
  it('focus and blur never touch the gesture flag: a gizmo drag begun while it is focused stays one gesture', async () => {
    const user = userEvent.setup();
    renderToolbar();
    await user.click(box());
    expect(useStore.getState().gesturing).toBe(false);
    act(() => { useStore.getState().beginGesture(); });   // the gizmo's press
    act(() => { box().blur(); });                         // the press's blur of the box
    expect(useStore.getState().gesturing).toBe(true);
    act(() => { useStore.getState().endGesture(); });
  });
});
