// Review 2026-11-22, R1: persistence failure paths, against the REAL storage adapter over jsdom's localStorage. Every
// other App test mocks `./storage` with a fake that models the adapter; these do not, because the defects here (L1, L2,
// L3, X1, X2) live in how App and the real adapter meet. The `storage` singleton keeps its `available` flag between
// tests, so each test re-imports the module graph (`fresh()`).
import { act, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { createBoard, createDocument, CURRENT_VERSION } from './document/document';

vi.mock('./viewport/Viewport', () => ({ Viewport: () => null }));

const PROJECT = 'sloyd.project.';
const LIBRARY = 'sloyd.library.v1';

async function fresh() {
  vi.resetModules();
  const [{ default: App }, { useStore }] = await Promise.all([import('./App'), import('./store/store')]);
  return { App, useStore };
}

const ls = () => window.localStorage;
const stored = (id: string) => JSON.parse(ls().getItem(PROJECT + id)!);
const row = (id: string) => JSON.parse(ls().getItem(LIBRARY)!).projects.find((p: { id: string }) => p.id === id);
const seedLibrary = (activeId: string, rows: Array<{ id: string; name: string; savedAt: number; raw: string }>) => {
  for (const r of rows) ls().setItem(PROJECT + r.id, r.raw);
  ls().setItem(LIBRARY, JSON.stringify({
    layout: 1,
    activeId,
    projects: rows.map((r) => ({ id: r.id, name: r.name, savedAt: r.savedAt, createdAt: 1 })),
  }));
};
const docJson = (name: string, boards = 1) =>
  JSON.stringify({ ...createDocument(name), boards: Array.from({ length: boards }, () => createBoard()) });

const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const banner = () => document.querySelector('[role="alert"].banner')?.textContent ?? null;
const indicator = () => document.querySelector('.save-indicator')?.textContent ?? null;

/** QuotaExceededError on one project key; every other write (the index, other projects) still fits. */
function fullFor(id: string) {
  const real = Storage.prototype.setItem;
  return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
    if (k === PROJECT + id) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    return real.call(this, k, v);
  });
}

async function openRow(name: string | RegExp) {
  fireEvent.click(screen.getByLabelText('Open project menu'));
  await tick(0);
  fireEvent.click(screen.getByText(name).closest('button')!);
  await tick(0);
}

beforeEach(() => {
  ls().clear();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('D1: a load is not a save (L3)', () => {
  // MUTATE: drop the "unchanged since committed" skip in App's autosave effect — both go red.
  it('booting writes nothing to the open project: its version and savedAt are as stored', async () => {
    const v6 = readFileSync('src/document/fixtures/simple-workbench.sloyd', 'utf8');
    seedLibrary('A', [{ id: 'A', name: 'Simple workbench', savedAt: 1000, raw: v6 }]);
    const { App } = await fresh();
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    render(<App />);
    await tick(2000);
    expect(setItem.mock.calls.map((c) => c[0])).not.toContain(PROJECT + 'A');
    expect(ls().getItem(PROJECT + 'A')).toBe(v6);
    expect(row('A').savedAt).toBe(1000);
  });

  it('opening a row writes nothing to it', async () => {
    const b = docJson('Second');
    seedLibrary('A', [
      { id: 'A', name: 'First', savedAt: 1000, raw: docJson('First') },
      { id: 'B', name: 'Second', savedAt: 900, raw: b },
    ]);
    const { App, useStore } = await fresh();
    render(<App />);
    await tick(0);
    await openRow('Second');
    expect(useStore.getState().doc.name).toBe('Second');
    await tick(2000);
    expect(ls().getItem(PROJECT + 'B')).toBe(b);
    expect(row('B').savedAt).toBe(900);
  });

  it('an edit is still written, and an undo back to the loaded document is written too', async () => {
    seedLibrary('A', [{ id: 'A', name: 'First', savedAt: 1000, raw: docJson('First', 1) }]);
    const { App, useStore } = await fresh();
    render(<App />);
    await tick(0);
    act(() => { useStore.getState().addBoard(); });
    await tick(700);
    expect(stored('A').boards).toHaveLength(2);
    // Undo returns the store to the very object that was loaded. Storage holds the edit, so this must be written:
    // the skip compares against what was last WRITTEN, not what was loaded.
    act(() => { useStore.getState().undo(); });
    await tick(700);
    expect(stored('A').boards).toHaveLength(1);
  });

  it('an edit undone before its write fires writes nothing', async () => {
    const a = docJson('First', 1);
    seedLibrary('A', [{ id: 'A', name: 'First', savedAt: 1000, raw: a }]);
    const { App, useStore } = await fresh();
    render(<App />);
    await tick(0);
    act(() => { useStore.getState().addBoard(); });
    await tick(100);
    act(() => { useStore.getState().undo(); });
    await tick(2000);
    expect(ls().getItem(PROJECT + 'A')).toBe(a);
    expect(indicator()).toBe('Saved locally');
  });
});

describe('L1 end to end: deleting the open project never empties an unreadable one', () => {
  it('a newer build’s project next in line is left byte for byte, and nothing is written over it', async () => {
    const newer = JSON.stringify({ ...createDocument('Kitchen (newer build)'), version: CURRENT_VERSION + 1, boards: [createBoard(), createBoard()] });
    seedLibrary('A', [
      { id: 'A', name: 'Scratch', savedAt: 2000, raw: docJson('Scratch') },
      { id: 'B', name: 'Kitchen (newer build)', savedAt: 1000, raw: newer },
    ]);
    const { App } = await fresh();
    render(<App />);
    await tick(0);
    fireEvent.click(screen.getByLabelText('Open project menu'));
    await tick(0);
    fireEvent.click(screen.getByLabelText('Delete Scratch'));
    fireEvent.click(screen.getByLabelText('Delete Scratch?'));
    await tick(2000);
    expect(ls().getItem(PROJECT + 'B')).toBe(newer);
  });
});

describe('D2: a failed write is kept, retried, and blocks the switch (L2)', () => {
  const twoProjects = () => seedLibrary('A', [
    { id: 'A', name: 'Big project', savedAt: 2000, raw: docJson('Big project', 1) },
    { id: 'B', name: 'Other', savedAt: 1000, raw: docJson('Other', 1) },
  ]);

  // MUTATE: let a failed flush return true (or drop the switch handlers' check) — the switch goes through and A's
  // edits are gone; red.
  it('edit, then switch inside the debounce at quota: the switch is refused, the banner is up, the edit is kept', async () => {
    twoProjects();
    const { App, useStore } = await fresh();
    render(<App />);
    await tick(0);
    const quota = fullFor('A');
    act(() => { useStore.getState().addBoard(); useStore.getState().addBoard(); });
    await tick(50);
    await openRow('Other');
    expect(useStore.getState().doc.name).toBe('Big project');
    expect(useStore.getState().doc.boards).toHaveLength(3);
    expect(banner()).not.toBeNull();
    expect(indicator()).not.toBe('Saved locally');
    // fu 871 copy, items A and D (approved 2026-11-22).
    expect(screen.getByText("Couldn't switch — your latest changes to “Big project” aren't saved yet. Delete a project you don't need to make room, then try again.")).toBeInTheDocument();
    expect(banner()).toBe('Sloyd couldn’t save your latest changes — this browser’s storage may be full. It keeps trying; delete a project you don’t need to make room, and use Export before closing this tab.');
    // Room frees up: the kept write is retried without another edit.
    quota.mockRestore();
    await tick(10_000);
    expect(stored('A').boards).toHaveLength(3);
    expect(banner()).toBeNull();
    expect(indicator()).toBe('Saved locally');
    // ...and now the switch goes through. (The refused attempt left the menu open on its message.)
    if (!screen.queryByText('Other')) fireEvent.click(screen.getByLabelText('Open project menu'));
    await tick(0);
    fireEvent.click(screen.getByText('Other').closest('button')!);
    await tick(0);
    expect(useStore.getState().doc.name).toBe('Other');
  });

  // A copy is taken from storage, so while the open project is unsaved a Duplicate is refused (it would miss the
  // edits) and says so; the banner stays. The "a later small write clears the banner" half of L2 is pinned in
  // App.test.tsx through a Generate run landing, the route that still writes here.
  it('duplicating while the open project is unsaved is refused, and the banner stays', async () => {
    twoProjects();
    const { App, useStore } = await fresh();
    render(<App />);
    await tick(0);
    fullFor('A');
    act(() => { useStore.getState().addBoard(); });
    await tick(700);
    expect(banner()).not.toBeNull();
    fireEvent.click(screen.getByLabelText('Open project menu'));
    await tick(0);
    fireEvent.click(screen.getByLabelText('Duplicate Other'));
    await tick(50);
    // fu 871 copy, item C.
    expect(screen.getByText("Couldn't duplicate — your latest changes to “Big project” aren't saved yet.")).toBeInTheDocument();
    expect(banner()).not.toBeNull();
    expect(indicator()).not.toBe('Saved locally');
    expect(stored('A').boards).toHaveLength(1);
  });

  it('deleting ANOTHER project at quota goes through, and the kept write is retried at once', async () => {
    twoProjects();
    const { App, useStore } = await fresh();
    render(<App />);
    await tick(0);
    // A fits only once B is gone: the delete itself frees the room. MUTATE: drop the retry after a background
    // delete — A stays unsaved until the 5 s timer; red.
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k === PROJECT + 'A' && this.getItem(PROJECT + 'B') !== null) {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      }
      return real.call(this, k, v);
    });
    act(() => { useStore.getState().addBoard(); });
    await tick(700);
    expect(banner()).not.toBeNull();
    fireEvent.click(screen.getByLabelText('Open project menu'));
    await tick(0);
    fireEvent.click(screen.getByLabelText('Delete Other'));
    fireEvent.click(screen.getByLabelText('Delete Other?'));
    await tick(0);
    expect(ls().getItem(PROJECT + 'B')).toBeNull();
    expect(stored('A').boards).toHaveLength(2);
    expect(banner()).toBeNull();
  });

  it('deleting the OPEN project at quota goes through and leaves no stale retry behind', async () => {
    twoProjects();
    const { App, useStore } = await fresh();
    render(<App />);
    await tick(0);
    fullFor('A');
    act(() => { useStore.getState().addBoard(); });
    await tick(700);
    fireEvent.click(screen.getByLabelText('Open project menu'));
    await tick(0);
    fireEvent.click(screen.getByLabelText('Delete Big project'));
    fireEvent.click(screen.getByLabelText('Delete Big project?'));
    await tick(0);
    expect(useStore.getState().doc.name).toBe('Other');
    await tick(10_000);
    // A stale retry would write to the deleted id, be refused, and raise the banner over a project that is fine.
    expect(banner()).toBeNull();
    expect(ls().getItem(PROJECT + 'A')).toBeNull();
  });
});

describe('X1: closing the tab inside the debounce', () => {
  // MUTATE: drop the pagehide listener — red. The write must land synchronously: no timer, no awaited microtask.
  it('pagehide writes the pending edit at once', async () => {
    seedLibrary('A', [{ id: 'A', name: 'First', savedAt: 1000, raw: docJson('First', 1) }]);
    const { App, useStore } = await fresh();
    render(<App />);
    await tick(0);
    act(() => { useStore.getState().addBoard(); });
    window.dispatchEvent(new Event('pagehide'));
    expect(stored('A').boards).toHaveLength(2);
  });

  it('the page going hidden writes the pending edit at once', async () => {
    seedLibrary('A', [{ id: 'A', name: 'First', savedAt: 1000, raw: docJson('First', 1) }]);
    const { App, useStore } = await fresh();
    render(<App />);
    await tick(0);
    act(() => { useStore.getState().addBoard(); });
    const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(stored('A').boards).toHaveLength(2);
    vis.mockRestore();
  });
});

describe('X2: the open project changed in another tab', () => {
  const otherTabWrites = (id: string, raw: string) => {
    ls().setItem(PROJECT + id, raw);
    window.dispatchEvent(new StorageEvent('storage', { key: PROJECT + id, newValue: raw, storageArea: ls() }));
  };

  // MUTATE: drop the watch — this tab's next autosave overwrites the other tab's edit; red.
  it('shows a banner and stops this tab saving over it', async () => {
    seedLibrary('A', [{ id: 'A', name: 'First', savedAt: 1000, raw: docJson('First', 1) }]);
    const { App, useStore } = await fresh();
    render(<App />);
    await tick(0);
    act(() => { useStore.getState().addBoard(); });
    const theirs = docJson('First', 5);
    otherTabWrites('A', theirs);
    await tick(0);
    // fu 871 copy, item E.
    expect(banner()).toBe('This project was changed in another tab, so this tab has stopped saving it. To keep this tab’s version, use Export first; opening it again from the project menu loads the other tab’s version.');
    act(() => { useStore.getState().addBoard(); });
    await tick(2000);
    window.dispatchEvent(new Event('pagehide'));
    expect(ls().getItem(PROJECT + 'A')).toBe(theirs);
  });

  it('another tab writing a DIFFERENT project changes nothing here', async () => {
    seedLibrary('A', [
      { id: 'A', name: 'First', savedAt: 1000, raw: docJson('First', 1) },
      { id: 'B', name: 'Other', savedAt: 900, raw: docJson('Other', 1) },
    ]);
    const { App, useStore } = await fresh();
    render(<App />);
    await tick(0);
    otherTabWrites('B', docJson('Other', 3));
    act(() => { useStore.getState().addBoard(); });
    await tick(700);
    expect(banner()).toBeNull();
    expect(stored('A').boards).toHaveLength(2);
  });

  // MUTATE: keep the open row a no-op after a change elsewhere — red.
  it('clicking the open project’s own row loads the other tab’s version', async () => {
    seedLibrary('A', [{ id: 'A', name: 'First', savedAt: 1000, raw: docJson('First', 1) }]);
    const { App, useStore } = await fresh();
    render(<App />);
    await tick(0);
    otherTabWrites('A', docJson('First', 5));
    await tick(0);
    await openRow('First');
    expect(useStore.getState().doc.boards).toHaveLength(5);
    expect(banner()).toBeNull();
  });

  it('reopening the project from the menu loads the other tab’s version and saves again', async () => {
    seedLibrary('A', [
      { id: 'A', name: 'First', savedAt: 1000, raw: docJson('First', 1) },
      { id: 'B', name: 'Other', savedAt: 900, raw: docJson('Other', 1) },
    ]);
    const { App, useStore } = await fresh();
    render(<App />);
    await tick(0);
    otherTabWrites('A', docJson('First', 5));
    await tick(0);
    await openRow('Other');
    await openRow('First');
    expect(useStore.getState().doc.boards).toHaveLength(5);
    expect(banner()).toBeNull();
    act(() => { useStore.getState().addBoard(); });
    await tick(700);
    expect(stored('A').boards).toHaveLength(6);
  });
});
