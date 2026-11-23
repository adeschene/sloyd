import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RootErrorBoundary } from './RootErrorBoundary';

// Code review R7 (D3): a render that throws used to leave a blank page on every reload. The boundary offers the open
// project's file as stored, another project, or a new blank one; opening one makes it active and reloads.

const exportRawProject = vi.fn(() => Promise.resolve(true));
const setActiveProject = vi.fn(() => Promise.resolve());
const createProject = vi.fn(() => Promise.resolve('new'));

vi.mock('../storage', () => ({
  storage: {
    activeProjectId: () => 'bad',
    listProjects: () => Promise.resolve([
      { id: 'bad', name: 'Broken chest', savedAt: 2, createdAt: 1 },
      { id: 'ok', name: 'Hall table', savedAt: 1, createdAt: 1 },
    ]),
    exportRawProject: (...a: unknown[]) => exportRawProject(...(a as [])),
    setActiveProject: (...a: unknown[]) => setActiveProject(...(a as [])),
    createProject: (...a: unknown[]) => createProject(...(a as [])),
  },
}));

function Boom(): never { throw new Error('a part could not be drawn'); }

describe('RootErrorBoundary (code review R7)', () => {
  const reload = vi.fn();
  beforeEach(() => {
    exportRawProject.mockClear(); setActiveProject.mockClear(); createProject.mockClear(); reload.mockClear();
    Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, reload } });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('draws its children when nothing throws', () => {
    render(<RootErrorBoundary><p>workspace</p></RootErrorBoundary>);
    expect(screen.getByText('workspace')).toBeTruthy();
  });

  it('a throw shows the rescue screen naming the project; download exports the stored file', async () => {
    render(<RootErrorBoundary><Boom /></RootErrorBoundary>);
    expect(await screen.findByText('Broken chest')).toBeTruthy();
    expect(screen.getByText('a part could not be drawn')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Download this project as stored' }));
    expect(exportRawProject).toHaveBeenCalledWith('bad');
  });

  it('another project opens it and reloads; the broken one is not offered', async () => {
    render(<RootErrorBoundary><Boom /></RootErrorBoundary>);
    await userEvent.click(await screen.findByRole('button', { name: 'Hall table' }));
    expect(setActiveProject).toHaveBeenCalledWith('ok');
    expect(reload).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Broken chest' })).toBeNull();
  });

  it('a new blank project is made active and the page reloads', async () => {
    render(<RootErrorBoundary><Boom /></RootErrorBoundary>);
    await userEvent.click(screen.getByRole('button', { name: 'Start a new blank project' }));
    expect(createProject).toHaveBeenCalledWith(expect.objectContaining({ boards: [] }), { activate: true });
    expect(reload).toHaveBeenCalled();
  });
});
