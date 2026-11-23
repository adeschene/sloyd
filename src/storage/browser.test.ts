import { BrowserStorageAdapter, AUTOSAVE_KEY, LIBRARY_KEY, LLM_KEY, PROJECT_PREFIX, UNREADABLE_PROJECT } from './browser';
import { createBoard, createDocument, DocumentError } from '../document/document';
import { LAYOUT_VERSION } from './libraryIndex';

class FakeStorage implements Storage {
  private map = new Map<string, string>();
  full = false;
  /** Every key ever passed to setItem, success or failure, in call order. */
  written: string[] = [];

  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.get(k) ?? null; }
  removeItem(k: string) { this.map.delete(k); }
  setItem(k: string, v: string) {
    this.written.push(k);
    if (this.full) {
      const e = new Error('QuotaExceededError');
      e.name = 'QuotaExceededError';
      throw e;
    }
    this.map.set(k, v);
  }
}

/**
 * Simulates a write that silently does not persist: setItem for a
 * `sloyd.project.*` key succeeds (no throw) but reading it straight back
 * returns null, as a corrupted/dropped write would. Exists to pin
 * `adopt`'s write-verify-then-commit ORDER: without the round-trip check
 * gating the index write, this storage would still end up with a committed
 * index pointing at an unreadable project.
 */
class GhostProjectWriteStorage extends FakeStorage {
  getItem(k: string) {
    if (k.startsWith(PROJECT_PREFIX)) return null;
    return super.getItem(k);
  }
}

/**
 * Project writes stop ROUND-TRIPPING once this is set: `setItem` still
 * succeeds, but reading a `sloyd.project.*` key back returns null, the way a
 * dropped or corrupted write would. Index writes keep working throughout, and
 * that combination is the whole point — the QUOTA variant self-recovers (the
 * index write fails too, so the row survives and the next autosave restores
 * it), and only a dropped project write with a working index loses data.
 * Toggleable, unlike `GhostProjectWriteStorage` above, so a test can set a
 * library up normally and then break it partway through.
 */
class DroppedProjectWriteStorage extends FakeStorage {
  dropProjectWrites = false;
  getItem(k: string) {
    if (this.dropProjectWrites && k.startsWith(PROJECT_PREFIX)) return null;
    return super.getItem(k);
  }
}

const docWithBoard = () => {
  const doc = createDocument('Bench');
  doc.boards.push(createBoard({ name: 'Top' }));
  return doc;
};

/**
 * Seed an index naming exactly these ids. `autoSave` REFUSES an id with no
 * index row (see its own comment), so any test calling it directly has to say
 * which projects the library knows about — seeding is not incidental setup.
 */
const seedIndex = (store: Storage, ...ids: string[]) => {
  store.setItem(
    LIBRARY_KEY,
    JSON.stringify({
      layout: LAYOUT_VERSION,
      activeId: ids[0] ?? '',
      projects: ids.map((id) => ({ id, name: id, savedAt: 1, createdAt: 1 })),
    }),
  );
};

describe('autoSave / loadAutoSaved', () => {
  it('round-trips a document through the id it is given', async () => {
    // autoSave now writes to the project it is told, not to AUTOSAVE_KEY —
    // loadAutoSaved is the legacy read path openLibrary uses for adoption,
    // not autoSave's counterpart any more. loadProject is.
    const fake = new FakeStorage();
    seedIndex(fake, 'some-id');
    const a = new BrowserStorageAdapter(fake);
    const doc = docWithBoard();
    await a.autoSave('some-id', doc);
    expect(await a.loadProject('some-id')).toEqual(doc);
  });

  // fu 13: a storage that throws on READ (Safari's blocked storage, a privacy setting) reads as nothing saved and flips
  // the adapter's `available`, rather than throwing out of boot.
  it('reads nothing and reports storage unavailable when getItem throws', async () => {
    const fake = new FakeStorage();
    fake.getItem = () => { throw new Error('SecurityError'); };
    const a = new BrowserStorageAdapter(fake);
    expect(await a.loadAutoSaved()).toBeNull();
    expect(a.available).toBe(false);
  });

  it('returns null when nothing has been saved', async () => {
    const a = new BrowserStorageAdapter(new FakeStorage());
    expect(await a.loadAutoSaved()).toBeNull();
  });

  it('returns null rather than throwing on malformed stored JSON', async () => {
    const fake = new FakeStorage();
    fake.setItem(AUTOSAVE_KEY, '{not json');
    const a = new BrowserStorageAdapter(fake);
    expect(await a.loadAutoSaved()).toBeNull();
  });

  it('returns null when stored JSON is valid but not a Sloyd document', async () => {
    const fake = new FakeStorage();
    fake.setItem(AUTOSAVE_KEY, '{"hello":"world"}');
    const a = new BrowserStorageAdapter(fake);
    expect(await a.loadAutoSaved()).toBeNull();
  });

  it('reports unavailability instead of throwing when the quota is exceeded', async () => {
    const fake = new FakeStorage();
    // Seeded BEFORE `full` is set, and load-bearing: without a row for
    // 'some-id' the refusal added for Finding 1 short-circuits ahead of
    // `setItem` and this test goes green without ever reaching the quota path
    // it is named for — a cannot-fail test manufactured by an unrelated fix.
    seedIndex(fake, 'some-id');
    fake.full = true;
    const a = new BrowserStorageAdapter(fake);
    await a.autoSave('some-id', docWithBoard());
    expect(a.available).toBe(false);
  });

  it('refuses an id with no index row rather than writing a project nothing lists (Finding 1)', async () => {
    const fake = new FakeStorage();
    const a = new BrowserStorageAdapter(fake, () => 1000);
    const { activeId } = await a.openLibrary();

    await a.autoSave('ghost', createDocument('Ghost'));

    // `touchEntry` only ever updates a row that ALREADY exists, so writing
    // here would produce a key no `listProjects` can ever show while
    // reporting success — and, worse, would flip `available` back to true
    // after a real failure had turned it off.
    expect(a.available).toBe(false);
    expect(fake.getItem(PROJECT_PREFIX + 'ghost')).toBeNull();
    expect((await a.listProjects()).map((p) => p.id)).toEqual([activeId]);
  });

  it('reports unavailability when storage itself is missing', async () => {
    const a = new BrowserStorageAdapter(null);
    await a.autoSave('some-id', docWithBoard());
    expect(a.available).toBe(false);
    expect(await a.loadAutoSaved()).toBeNull();
  });
});

describe('parseProjectFile', () => {
  it('accepts a serialized document', () => {
    const a = new BrowserStorageAdapter(new FakeStorage());
    const doc = docWithBoard();
    expect(a.parseProjectFile(JSON.stringify(doc))).toEqual(doc);
  });

  it('throws DocumentError with a readable message on malformed JSON', () => {
    const a = new BrowserStorageAdapter(new FakeStorage());
    expect(() => a.parseProjectFile('{not json')).toThrow(DocumentError);
    expect(() => a.parseProjectFile('{not json')).toThrow(/not a valid Sloyd project file/i);
  });

  it('propagates the version message for a future-version file', () => {
    const a = new BrowserStorageAdapter(new FakeStorage());
    const future = JSON.stringify({ ...createDocument(), version: 99 });
    expect(() => a.parseProjectFile(future)).toThrow(/newer version of Sloyd/i);
  });
});

describe('importProject', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('rejects (does not hang) when the file picker is cancelled via the `cancel` event', async () => {
    const a = new BrowserStorageAdapter(new FakeStorage());
    let capturedInput: HTMLInputElement | undefined;
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
      this: HTMLInputElement,
    ) {
      capturedInput = this;
    });

    const promise = a.importProject();
    expect(capturedInput).toBeDefined();
    capturedInput!.dispatchEvent(new Event('cancel'));

    await expect(promise).rejects.toMatchObject({
      name: 'DocumentError',
      message: expect.stringMatching(/cancel/i),
      // FileMenu branches on this field, not the message text (see Fix 7 in
      // the final review) — pin the producer side of that contract here so
      // a change to this constructor call can't silently break it.
      cancelled: true,
    });
  });

  it('rejects via the focus-fallback when the browser fires neither `change` nor `cancel`', async () => {
    vi.useFakeTimers();
    const a = new BrowserStorageAdapter(new FakeStorage());
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});

    const promise = a.importProject();
    // Attach the rejection handler before advancing timers so the rejection
    // that fires mid-`advanceTimersByTimeAsync` is never briefly unhandled.
    const assertion = expect(promise).rejects.toMatchObject({
      name: 'DocumentError',
      message: expect.stringMatching(/cancel/i),
      cancelled: true,
    });
    window.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(400);

    await assertion;
  });

  it('resolves normally when a file is chosen, and does not also fire the focus-fallback', async () => {
    vi.useFakeTimers();
    const a = new BrowserStorageAdapter(new FakeStorage());
    const doc = docWithBoard();
    const file = new File([JSON.stringify(doc)], 'bench.sloyd', { type: 'application/json' });

    let capturedInput: HTMLInputElement | undefined;
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
      this: HTMLInputElement,
    ) {
      capturedInput = this;
      Object.defineProperty(this, 'files', { value: [file], configurable: true });
    });

    const promise = a.importProject();
    window.dispatchEvent(new Event('focus'));
    capturedInput!.dispatchEvent(new Event('change'));
    await vi.advanceTimersByTimeAsync(400);

    await expect(promise).resolves.toEqual(doc);
  });

  // Fu 2: the fallback timer is cleared the instant a selection arrives. The test above cannot see it — its file reads
  // in a microtask, long before 300 ms. Here the read takes 500 ms (a large file), so an uncleared timer rejects the import
  // as "cancelled" mid-read, and FileMenu swallows a cancel silently. MUTATE: drop onChange's clearTimeout — red.
  it('a slow file read is not cut off by the focus-fallback', async () => {
    vi.useFakeTimers();
    const a = new BrowserStorageAdapter(new FakeStorage());
    const doc = docWithBoard();
    const file = new File([JSON.stringify(doc)], 'bench.sloyd', { type: 'application/json' });
    const json = JSON.stringify(doc);
    Object.defineProperty(file, 'text', { value: () => new Promise<string>((r) => setTimeout(() => r(json), 500)) });

    let capturedInput: HTMLInputElement | undefined;
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
      this: HTMLInputElement,
    ) {
      capturedInput = this;
      Object.defineProperty(this, 'files', { value: [file], configurable: true });
    });

    const promise = a.importProject();
    const assertion = expect(promise).resolves.toEqual(doc);
    window.dispatchEvent(new Event('focus'));
    capturedInput!.dispatchEvent(new Event('change'));
    await vi.advanceTimersByTimeAsync(600);
    await assertion;
  });
});

describe('exportProject', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    // jsdom does not implement these; stub them for the duration of this suite.
    URL.createObjectURL = vi.fn(() => 'blob:mock-url');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it('names the file from the sanitized document name', async () => {
    const a = new BrowserStorageAdapter(new FakeStorage());
    const doc = { ...docWithBoard(), name: 'My Bench!' };

    // jsdom would otherwise attempt (and log a warning about) a real
    // navigation to the fake blob: URL when the anchor is clicked.
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    let capturedAnchor: HTMLAnchorElement | undefined;
    vi.spyOn(document.body, 'appendChild').mockImplementation(function (
      this: HTMLElement,
      node: Node,
    ) {
      if (node instanceof HTMLAnchorElement) capturedAnchor = node;
      return HTMLElement.prototype.appendChild.call(this, node) as Node;
    });

    await a.exportProject(doc);

    expect(capturedAnchor?.download).toBe('My-Bench.sloyd');
  });

  // Fu 7: Windows refuses a file named for a device (CON, PRN, AUX, NUL, COM1-9, LPT1-9), whatever its extension or case.
  it.each([
    ['con', 'con-project.sloyd'], ['PRN', 'PRN-project.sloyd'], ['Aux', 'Aux-project.sloyd'], ['nul', 'nul-project.sloyd'],
    ['COM1', 'COM1-project.sloyd'], ['lpt9', 'lpt9-project.sloyd'], ['com0', 'com0-project.sloyd'], ['LPT0', 'LPT0-project.sloyd'], [' con! ', 'con-project.sloyd'],
    ['console', 'console.sloyd'], ['com10', 'com10.sloyd'], ['con table', 'con-table.sloyd'],
  ])('a project named %j exports as %j', async (name, file) => {
    const a = new BrowserStorageAdapter(new FakeStorage());
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    let capturedAnchor: HTMLAnchorElement | undefined;
    vi.spyOn(document.body, 'appendChild').mockImplementation(function (this: HTMLElement, node: Node) {
      if (node instanceof HTMLAnchorElement) capturedAnchor = node;
      return HTMLElement.prototype.appendChild.call(this, node) as Node;
    });
    await a.exportProject({ ...docWithBoard(), name });
    expect(capturedAnchor?.download).toBe(file);
  });

  it('removes the anchor and revokes the object URL even when click() throws', async () => {
    const a = new BrowserStorageAdapter(new FakeStorage());
    const doc = docWithBoard();

    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      throw new Error('blocked by CSP');
    });

    let capturedAnchor: HTMLAnchorElement | undefined;
    vi.spyOn(document.body, 'appendChild').mockImplementation(function (
      this: HTMLElement,
      node: Node,
    ) {
      if (node instanceof HTMLAnchorElement) capturedAnchor = node;
      return HTMLElement.prototype.appendChild.call(this, node) as Node;
    });

    await expect(a.exportProject(doc)).rejects.toThrow('blocked by CSP');

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
    expect(capturedAnchor).toBeDefined();
    expect(document.body.contains(capturedAnchor!)).toBe(false);
  });
});

describe('capabilities', () => {
  it('reports no recent files or real paths in the browser', () => {
    const a = new BrowserStorageAdapter(new FakeStorage());
    expect(a.capabilities).toEqual({ recentFiles: false, realPaths: false });
  });

  it('lists no recent projects', async () => {
    const a = new BrowserStorageAdapter(new FakeStorage());
    expect(await a.listRecent()).toEqual([]);
  });
});

describe('openLibrary — adoption', () => {
  it('adopts an existing autosave as project one', async () => {
    const store = new FakeStorage();
    const legacy = docWithBoard();
    store.setItem(AUTOSAVE_KEY, JSON.stringify(legacy));

    const adapter = new BrowserStorageAdapter(store, () => 1000);
    const { activeId, doc, libraryAvailable } = await adapter.openLibrary();

    expect(libraryAvailable).toBe(true);
    expect(doc).toEqual(legacy);
    const index = JSON.parse(store.getItem(LIBRARY_KEY)!);
    expect(index.layout).toBe(LAYOUT_VERSION);
    expect(index.activeId).toBe(activeId);
    expect(index.projects).toHaveLength(1);
    expect(JSON.parse(store.getItem(PROJECT_PREFIX + activeId)!)).toEqual(legacy);
  });

  it('LEAVES THE OLD KEY BYTE-FOR-BYTE INTACT', async () => {
    // This assertion IS the rollback story: a build from before this round
    // must find sloyd.autosave.v1 exactly as it left it. Do not delete this
    // test to tidy up, and do not "clean up" the old key it guards.
    const store = new FakeStorage();
    const raw = JSON.stringify(docWithBoard());
    store.setItem(AUTOSAVE_KEY, raw);

    await new BrowserStorageAdapter(store, () => 1000).openLibrary();

    expect(store.getItem(AUTOSAVE_KEY)).toBe(raw);
  });

  it('creates an Untitled project when there is no autosave', async () => {
    const store = new FakeStorage();
    const { doc } = await new BrowserStorageAdapter(store, () => 1000).openLibrary();
    expect(doc.name).toBe('Untitled');
    expect(doc.boards).toEqual([]);
    expect(JSON.parse(store.getItem(LIBRARY_KEY)!).projects).toHaveLength(1);
  });

  it('treats a corrupt autosave as an absent one, without throwing', async () => {
    const store = new FakeStorage();
    store.setItem(AUTOSAVE_KEY, '{not json');
    const { doc, libraryAvailable } = await new BrowserStorageAdapter(store, () => 1000).openLibrary();
    expect(libraryAvailable).toBe(true);
    expect(doc.name).toBe('Untitled');
    expect(store.getItem(AUTOSAVE_KEY)).toBe('{not json');
  });

  it('reads an existing library instead of re-adopting', async () => {
    const store = new FakeStorage();
    store.setItem(AUTOSAVE_KEY, JSON.stringify(docWithBoard()));
    const adapter = new BrowserStorageAdapter(store, () => 1000);
    const first = await adapter.openLibrary();

    // A later boot must not mint a second project from the same old key.
    const second = await new BrowserStorageAdapter(store, () => 2000).openLibrary();
    expect(second.activeId).toBe(first.activeId);
    expect(JSON.parse(store.getItem(LIBRARY_KEY)!).projects).toHaveLength(1);
  });

  it('degrades to the legacy document when the project write fails', async () => {
    // A failed adoption must leave TODAY'S APP, not an empty one.
    const store = new FakeStorage();
    const legacy = docWithBoard();
    store.setItem(AUTOSAVE_KEY, JSON.stringify(legacy));
    store.full = true;

    const { doc, libraryAvailable } = await new BrowserStorageAdapter(store, () => 1000).openLibrary();

    expect(libraryAvailable).toBe(false);
    expect(doc).toEqual(legacy);
    expect(store.getItem(LIBRARY_KEY)).toBeNull();
  });

  it('does not commit the index when the adopted project write silently fails to persist', async () => {
    // Pins the write-verify-THEN-commit ORDER in `adopt`: setItem succeeds
    // (no throw) but the round-trip read comes back null, as a dropped or
    // corrupted write would. If the index write were ever moved ahead of
    // the verification, this would still end up with a committed index
    // pointing at an unreadable project.
    const store = new GhostProjectWriteStorage();
    const legacy = docWithBoard();
    store.setItem(AUTOSAVE_KEY, JSON.stringify(legacy));

    const { libraryAvailable, doc } = await new BrowserStorageAdapter(store, () => 1000).openLibrary();

    expect(libraryAvailable).toBe(false);
    expect(doc).toEqual(legacy);
    expect(store.getItem(LIBRARY_KEY)).toBeNull();
  });

  it('never calls setItem on AUTOSAVE_KEY during adoption', async () => {
    // Finding 3: the byte-identity test above cannot distinguish "never
    // written" from "written back with identical bytes" — a v6 document
    // round-trips through migrateDocument unchanged either way. Assert on
    // the call log itself instead.
    const store = new FakeStorage();
    store.setItem(AUTOSAVE_KEY, JSON.stringify(docWithBoard()));
    store.written = []; // isolate to writes made by openLibrary itself

    await new BrowserStorageAdapter(store, () => 1000).openLibrary();

    expect(store.written).not.toContain(AUTOSAVE_KEY);
  });

  it('refuses to adopt over a present index it cannot parse (an unrecognised layout)', async () => {
    // The worst case from Finding 2: a newer build's `layout: 2` index,
    // naming real projects, must not be silently rewritten to a
    // single-entry layout-1 index built from the stale legacy document.
    const store = new FakeStorage();
    const foreignIndex = {
      layout: 2,
      activeId: 'p1',
      projects: [{ id: 'p1', name: 'Future Project', savedAt: 5, createdAt: 5 }],
    };
    const rawIndex = JSON.stringify(foreignIndex);
    store.setItem(LIBRARY_KEY, rawIndex);
    store.setItem(AUTOSAVE_KEY, JSON.stringify(docWithBoard()));
    store.written = []; // isolate to writes made by openLibrary itself

    const { doc, libraryAvailable } = await new BrowserStorageAdapter(store, () => 1000).openLibrary();

    expect(libraryAvailable).toBe(false);
    // Byte-identical: nothing was written, to the index or anywhere else.
    expect(store.getItem(LIBRARY_KEY)).toBe(rawIndex);
    expect(store.written).toEqual([]);
    expect(doc.name).toBe('Bench');
  });

  it('falls back to the most recently saved loadable project when activeId names a missing key', async () => {
    const store = new FakeStorage();
    const older = docWithBoard();
    older.name = 'Older';
    const newer = docWithBoard();
    newer.name = 'Newer';
    store.setItem(PROJECT_PREFIX + 'older-id', JSON.stringify(older));
    store.setItem(PROJECT_PREFIX + 'newer-id', JSON.stringify(newer));
    const index = {
      layout: LAYOUT_VERSION,
      activeId: 'missing-id',
      projects: [
        { id: 'older-id', name: 'Older', savedAt: 1000, createdAt: 1000 },
        { id: 'newer-id', name: 'Newer', savedAt: 2000, createdAt: 2000 },
      ],
    };
    store.setItem(LIBRARY_KEY, JSON.stringify(index));

    const { activeId, doc, libraryAvailable } = await new BrowserStorageAdapter(store, () => 3000).openLibrary();

    expect(libraryAvailable).toBe(true);
    expect(activeId).toBe('newer-id');
    expect(doc.name).toBe('Newer');
    // Must not re-adopt: still exactly the two projects the index named.
    expect(JSON.parse(store.getItem(LIBRARY_KEY)!).projects).toHaveLength(2);
  });

  it('adds a fresh Untitled project to an existing empty index, never re-adopting the legacy key', async () => {
    const store = new FakeStorage();
    const staleLegacy = docWithBoard();
    staleLegacy.name = 'Stale';
    store.setItem(AUTOSAVE_KEY, JSON.stringify(staleLegacy));
    const index = { layout: LAYOUT_VERSION, activeId: '', projects: [] };
    store.setItem(LIBRARY_KEY, JSON.stringify(index));

    const { doc, libraryAvailable } = await new BrowserStorageAdapter(store, () => 1000).openLibrary();

    expect(libraryAvailable).toBe(true);
    expect(doc.name).toBe('Untitled');
    expect(doc.boards).toEqual([]);
    const updated = JSON.parse(store.getItem(LIBRARY_KEY)!);
    expect(updated.projects).toHaveLength(1);
  });

  it('refuses to adopt over a present index that is corrupt JSON, even with a real project key present', async () => {
    // Fix round 2, finding 2 reopened: readJSON collapsed "present but
    // corrupt" into the same null as "absent", so this shape used to sail
    // past the absent-key check and adopt over a real, orphaned project.
    const store = new FakeStorage();
    const real = docWithBoard();
    store.setItem(PROJECT_PREFIX + 'p1', JSON.stringify(real));
    const rawIndex = '{not json at all';
    store.setItem(LIBRARY_KEY, rawIndex);
    store.setItem(AUTOSAVE_KEY, JSON.stringify(docWithBoard()));
    store.written = []; // isolate to writes made by openLibrary itself

    const { doc, libraryAvailable } = await new BrowserStorageAdapter(store, () => 1000).openLibrary();

    expect(libraryAvailable).toBe(false);
    expect(store.getItem(LIBRARY_KEY)).toBe(rawIndex);
    expect(store.written).toEqual([]);
    expect(doc.name).toBe('Bench');
  });

  // Fix round on Task 4, Finding 2: this refusal branch used to leave
  // `_available` untouched, so a working store with an unusable index left
  // the app claiming "Saved locally" while writing nothing anywhere and a
  // reload would lose the session. A refused index means one EXISTS, so
  // adoption already happened and AUTOSAVE_KEY is stale by definition —
  // writing to it would destroy the round's entire rollback story, so there
  // is no honest place left to persist to and `available` must say so.
  it('flips `available` false on a refused (corrupt or unrecognised) index, even with a working store', async () => {
    const store = new FakeStorage();
    store.setItem(LIBRARY_KEY, '{not json at all');

    const adapter = new BrowserStorageAdapter(store, () => 1000);
    expect(adapter.available).toBe(true); // sanity: the store itself works

    const { libraryAvailable } = await adapter.openLibrary();

    expect(libraryAvailable).toBe(false);
    expect(adapter.available).toBe(false);
  });

  it('treats a present-but-empty-string index as PRESENT, not absent', async () => {
    const store = new FakeStorage();
    store.setItem(LIBRARY_KEY, '');
    store.setItem(AUTOSAVE_KEY, JSON.stringify(docWithBoard()));
    store.written = []; // isolate to writes made by openLibrary itself

    const { doc, libraryAvailable } = await new BrowserStorageAdapter(store, () => 1000).openLibrary();

    expect(libraryAvailable).toBe(false);
    expect(store.getItem(LIBRARY_KEY)).toBe('');
    expect(store.written).toEqual([]);
    expect(doc.name).toBe('Bench');
  });

  it('adds a fresh Untitled project when the index names projects but none of them are loadable (R9)', async () => {
    const store = new FakeStorage();
    const index = {
      layout: LAYOUT_VERSION,
      activeId: 'missing-a',
      projects: [
        { id: 'missing-a', name: 'A', savedAt: 1000, createdAt: 1000 },
        { id: 'missing-b', name: 'B', savedAt: 2000, createdAt: 2000 },
      ],
    };
    store.setItem(LIBRARY_KEY, JSON.stringify(index));
    store.setItem(AUTOSAVE_KEY, JSON.stringify(docWithBoard()));

    const { activeId, doc, libraryAvailable } = await new BrowserStorageAdapter(store, () => 3000).openLibrary();

    expect(libraryAvailable).toBe(true);
    expect(doc.name).toBe('Untitled');
    expect(doc.boards).toEqual([]);
    const updated = JSON.parse(store.getItem(LIBRARY_KEY)!);
    // The two unloadable entries are kept as-is; a third, loadable one joins them.
    expect(updated.projects).toHaveLength(3);
    expect(updated.activeId).toBe(activeId);
  });

  it('does not commit the index when addUntitledProject writes a project that silently fails to persist', async () => {
    // Extends the write-verify-then-commit pin (finding 1) to the second
    // place that shape is written, not just `adopt`.
    const store = new GhostProjectWriteStorage();
    const rawIndex = JSON.stringify({ layout: LAYOUT_VERSION, activeId: '', projects: [] });
    store.setItem(LIBRARY_KEY, rawIndex);

    const { libraryAvailable } = await new BrowserStorageAdapter(store, () => 1000).openLibrary();

    expect(libraryAvailable).toBe(false);
    expect(store.getItem(LIBRARY_KEY)).toBe(rawIndex);
  });
});

/**
 * Simulates a store where every OTHER key persists normally but a write to
 * LIBRARY_KEY throws while `failIndex` is set — e.g. that key straddling a
 * quota boundary a smaller project key does not. Distinct from
 * GhostProjectWriteStorage (which drops a PROJECT key's write silently):
 * this one throws, and only on the index key, so a caller's own project
 * write can genuinely succeed while the index commit that is supposed to
 * follow it fails. Exists to probe fix-round-1 Finding 1: `available` must
 * not be set true after a successful project write if the index write that
 * follows it fails — `FakeStorage.full` can't isolate this because it fails
 * on the FIRST setItem, masking the ordering bug behind a single catch.
 * `failIndex` starts false so tests can seed LIBRARY_KEY before arming it.
 */
class FailingIndexWriteStorage extends FakeStorage {
  failIndex = false;
  setItem(k: string, v: string) {
    if (this.failIndex && k === LIBRARY_KEY) {
      this.written.push(k);
      const e = new Error('QuotaExceededError');
      e.name = 'QuotaExceededError';
      throw e;
    }
    super.setItem(k, v);
  }
}

// Review 2026-11-22, L6: `adopt` and `addUntitledProject` wrote the project key, then failed the index write and left
// the key behind. Adoption retries on every boot (the index is still absent), so each boot minted another copy of the
// legacy document and tightened the quota that caused the failure. MUTATE: drop the `removeItem` in either catch.
describe('a failed index commit leaves no project key behind (L6)', () => {
  const projectKeys = (store: Storage) =>
    Array.from({ length: store.length }, (_, i) => store.key(i)!).filter((k) => k.startsWith(PROJECT_PREFIX));

  it('adoption: three failed boots leave no project key, and the legacy slot untouched', async () => {
    const store = new FailingIndexWriteStorage();
    const legacy = JSON.stringify(docWithBoard());
    store.setItem(AUTOSAVE_KEY, legacy);
    store.failIndex = true;
    for (let boot = 0; boot < 3; boot++) {
      const r = await new BrowserStorageAdapter(store, () => 1000).openLibrary();
      expect(r.libraryAvailable).toBe(false);
    }
    expect(projectKeys(store)).toEqual([]);
    expect(store.getItem(AUTOSAVE_KEY)).toBe(legacy);
  });

  it('a fresh Untitled over an empty index: no project key left when the index write fails', async () => {
    const store = new FailingIndexWriteStorage();
    store.setItem(LIBRARY_KEY, JSON.stringify({ layout: LAYOUT_VERSION, activeId: '', projects: [] }));
    store.failIndex = true;
    const r = await new BrowserStorageAdapter(store, () => 1000).openLibrary();
    expect(r.libraryAvailable).toBe(false);
    expect(projectKeys(store)).toEqual([]);
  });
});

describe('project CRUD', () => {
  const boot = async (now = () => 1000) => {
    const store = new FakeStorage();
    const adapter = new BrowserStorageAdapter(store, now);
    const { activeId } = await adapter.openLibrary();
    return { store, adapter, activeId };
  };

  it('autoSave writes to the id it is given, not to a remembered one', async () => {
    const { store, adapter, activeId } = await boot();
    const other = await adapter.createProject(createDocument('Other'));

    const doc = docWithBoard();
    await adapter.autoSave(activeId, doc);

    expect(JSON.parse(store.getItem(PROJECT_PREFIX + activeId)!)).toEqual(doc);
    expect(JSON.parse(store.getItem(PROJECT_PREFIX + other!)!).boards).toEqual([]);
  });

  it('autoSave updates the index name and timestamp', async () => {
    let clock = 1000;
    const { store, adapter, activeId } = await boot(() => clock);
    clock = 5000;
    await adapter.autoSave(activeId, createDocument('Renamed'));

    const row = JSON.parse(store.getItem(LIBRARY_KEY)!).projects[0];
    expect(row).toMatchObject({ name: 'Renamed', savedAt: 5000 });
  });

  it('autoSave never throws when storage is full', async () => {
    const { store, adapter, activeId } = await boot();
    store.full = true;
    await expect(adapter.autoSave(activeId, createDocument())).resolves.toBe(false);
    expect(adapter.available).toBe(false);
  });

  it('autoSave resolves true when the document and its row are committed', async () => {
    const { adapter, activeId } = await boot();
    await expect(adapter.autoSave(activeId, docWithBoard())).resolves.toBe(true);
  });

  it('autoSave resolves false for an id with no row, and for a failed index commit', async () => {
    const { adapter } = await boot();
    await expect(adapter.autoSave('ghost', docWithBoard())).resolves.toBe(false);
    const store = new FailingIndexWriteStorage();
    seedIndex(store, 'p1');
    store.failIndex = true;
    await expect(new BrowserStorageAdapter(store).autoSave('p1', docWithBoard())).resolves.toBe(false);
  });

  it('autoSave does not report available when the index write fails, even though the project write persisted (Finding 1)', async () => {
    const store = new FailingIndexWriteStorage();
    store.setItem(LIBRARY_KEY, JSON.stringify({
      layout: LAYOUT_VERSION,
      activeId: 'p1',
      projects: [{ id: 'p1', name: 'Bench', savedAt: 1, createdAt: 1 }],
    }));
    store.failIndex = true;
    const adapter = new BrowserStorageAdapter(store, () => 5000);

    await adapter.autoSave('p1', createDocument('Renamed'));

    // The project write DID persist...
    expect(JSON.parse(store.getItem(PROJECT_PREFIX + 'p1')!).name).toBe('Renamed');
    // ...but `available` must reflect the index write's failure, not the
    // unrelated project write's success. This is the half of invariant 7
    // that `autoSave` not throwing does not by itself satisfy.
    expect(adapter.available).toBe(false);
  });

  it('listProjects returns most recently saved first', async () => {
    let clock = 1000;
    const { adapter } = await boot(() => clock);
    clock = 3000;
    const second = await adapter.createProject(createDocument('Second'));

    const list = await adapter.listProjects();
    expect(list[0].id).toBe(second);
    expect(list).toHaveLength(2);
  });

  it('createProject stores the document and adds a row', async () => {
    const { store, adapter } = await boot();
    const id = await adapter.createProject(createDocument('Fresh'));
    expect(JSON.parse(store.getItem(PROJECT_PREFIX + id!)!).name).toBe('Fresh');
    expect((await adapter.listProjects()).map((p) => p.name)).toContain('Fresh');
  });

  it('createProject writes nothing for a project past a size limit, and storage stays available (code review R7)', async () => {
    const { adapter } = await boot();
    const before = (await adapter.listProjects()).length;
    const huge = { ...createDocument('Huge'), boards: [createBoard({ name: 'Slab', length: 1e6, width: 10, thickness: 1 })] };
    expect(await adapter.createProject(huge)).toBeNull();
    expect((await adapter.listProjects()).length).toBe(before);
    expect(adapter.available).toBe(true);
  });

  it('does not commit the index when createProject writes a project that silently fails to persist', async () => {
    // Extends the write-verify-then-commit pin to the third caller of the
    // shared primitive (R10) — adopt and addUntitledProject already have
    // this test's siblings in the openLibrary suite above.
    const store = new GhostProjectWriteStorage();
    const rawIndex = JSON.stringify({
      layout: LAYOUT_VERSION,
      activeId: 'existing',
      projects: [{ id: 'existing', name: 'Existing', savedAt: 1, createdAt: 1 }],
    });
    store.setItem(LIBRARY_KEY, rawIndex);
    const adapter = new BrowserStorageAdapter(store, () => 1000);

    await adapter.createProject(createDocument('Doomed'));

    expect(adapter.available).toBe(false);
    expect(store.getItem(LIBRARY_KEY)).toBe(rawIndex);
  });

  it('createProject does not report available, returns null, and cleans up the orphaned key when the index write fails (Finding 1)', async () => {
    const store = new FailingIndexWriteStorage();
    store.setItem(LIBRARY_KEY, JSON.stringify({ layout: LAYOUT_VERSION, activeId: '', projects: [] }));
    store.failIndex = true;
    const adapter = new BrowserStorageAdapter(store, () => 1000);
    const before = store.length;

    const id = await adapter.createProject(createDocument('Doomed'));

    expect(id).toBeNull();
    expect(adapter.available).toBe(false);
    // No permanent orphan: the project key that was written before the
    // index commit failed is cleaned up, not left behind with no row.
    expect(store.length).toBe(before);
  });

  it('deleting the last project reports failure when the replacement cannot be written, and no later autosave claims success for the deleted one (Finding 1)', async () => {
    // The end-to-end shape of the critical finding. The storage double fails
    // PROJECT writes while letting INDEX writes through: the quota variant
    // self-recovers, this one does not.
    const store = new DroppedProjectWriteStorage();
    const adapter = new BrowserStorageAdapter(store, () => 1000);
    const { activeId } = await adapter.openLibrary();
    store.dropProjectWrites = true;

    const next = await adapter.deleteProject(activeId);

    // The index is now empty and the replacement `createProject` failed, so
    // there is nothing for the caller to adopt — which leaves React's
    // `activeId` still naming the DELETED project.
    expect(next).toBeNull();
    expect(adapter.available).toBe(false);
    expect(await adapter.listProjects()).toEqual([]);

    // That stale id is exactly what the next autosave arrives with. It must
    // stay refused: writing the key would succeed, `touchEntry` would map no
    // row, the index write would succeed, and `available` would flip back to
    // TRUE — the indicator reading "Saved locally" while the work is
    // invisible to the menu and gone on the next reload.
    await adapter.autoSave(activeId, docWithBoard());

    expect(adapter.available).toBe(false);
    expect(await adapter.listProjects()).toEqual([]);
  });

  it('duplicateProject copies the document under a new id', async () => {
    const { adapter, activeId } = await boot();
    await adapter.autoSave(activeId, docWithBoard());

    const copyId = await adapter.duplicateProject(activeId);
    expect(copyId).not.toBe(activeId);
    const copy = await adapter.loadProject(copyId!);
    expect(copy!.boards).toHaveLength(1);
    expect(copy!.name).toBe('Bench copy');
  });

  it('duplicateProject carries saved views (saved views spec §7)', async () => {
    const { adapter, activeId } = await boot();
    const view = { id: 'v-keep', name: 'Joint', camera: { ortho: true, position: [10, 20, 30] as [number, number, number], target: [0, 1, 2] as [number, number, number], height: 40 }, section: { axis: 'side' as const, at: 3, flip: true }, explode: 0.5, hidden: ['p-gone', 'p-other'] };
    await adapter.autoSave(activeId, { ...docWithBoard(), views: [view] });
    const copyId = await adapter.duplicateProject(activeId);
    expect((await adapter.loadProject(copyId!))!.views).toEqual([view]);
  });

  it('duplicating a copy counts instead of stacking (fu 237)', async () => {
    const { adapter, activeId } = await boot();
    await adapter.autoSave(activeId, docWithBoard());
    const first = await adapter.duplicateProject(activeId);
    const second = await adapter.duplicateProject(first!);
    expect((await adapter.loadProject(second!))!.name).toBe('Bench copy 2');
    const third = await adapter.duplicateProject(second!);
    expect((await adapter.loadProject(third!))!.name).toBe('Bench copy 3');
  });

  it('duplicateProject returns null for an unknown id', async () => {
    const { adapter } = await boot();
    expect(await adapter.duplicateProject('ghost')).toBeNull();
  });

  // Fix round 1, Finding 1: `duplicateProject` delegates to `createProject`,
  // which used to unconditionally activate the id it just wrote — so a
  // duplicate silently repointed the PERSISTED active project at the copy
  // while the caller's own `activeId` state, the on-screen document and the
  // menu's `aria-current` all stayed on the original. No data loss (both
  // documents persist, autosave keeps writing the original id), but the
  // NEXT BOOT would open the copy instead of what the user was looking at.
  // Read the index straight off `store`, not through `listProjects` (which
  // doesn't expose `activeId`) or `openLibrary` (which would itself repair
  // a wrong value by re-deriving `ordered` — this test needs the raw
  // written value, not openLibrary's best effort to recover from it).
  it('duplicateProject does not move the persisted active project to the copy', async () => {
    const { store, adapter, activeId } = await boot();

    const copyId = await adapter.duplicateProject(activeId);

    const index = JSON.parse(store.getItem(LIBRARY_KEY)!);
    expect(index.activeId).toBe(activeId);
    expect(index.activeId).not.toBe(copyId);
  });

  // Follow-up 157: `App`'s onNewProject and importIntoLibrary now pass
  // `{ activate: false }` and call `setActiveProject` themselves, on the far
  // side of the in-flight token — so that a handler overtaken by a later one
  // cannot have already moved the persisted active project to a document the
  // user is not looking at. That makes the parameter load-bearing for a
  // second caller, and it is pinned HERE, against the real adapter, because
  // `App.test.tsx`'s fake models storage rather than being it (follow-up
  // 156). Read the index straight off `store` for the reason the test above
  // states.
  it('createProject leaves the persisted active project alone when activate is false', async () => {
    const { store, adapter, activeId } = await boot();

    const id = await adapter.createProject(createDocument('Quiet'), { activate: false });

    expect(id).not.toBeNull();
    expect(JSON.parse(store.getItem(LIBRARY_KEY)!).activeId).toBe(activeId);
    expect((await adapter.listProjects()).map((p) => p.id)).toContain(id);
  });

  it('createProject activates by default', async () => {
    const { store, adapter, activeId } = await boot();

    const id = await adapter.createProject(createDocument('Loud'));

    expect(id).not.toBe(activeId);
    expect(JSON.parse(store.getItem(LIBRARY_KEY)!).activeId).toBe(id);
  });

  it('deleteProject removes the key and the row', async () => {
    const { store, adapter, activeId } = await boot();
    const other = await adapter.createProject(createDocument('Other'));

    await adapter.deleteProject(other!);

    expect(store.getItem(PROJECT_PREFIX + other!)).toBeNull();
    expect((await adapter.listProjects()).map((p) => p.id)).toEqual([activeId]);
  });

  it('deleting a project that is NOT active leaves the active project untouched (Finding 2)', async () => {
    // Bounds against `activeId`, a value pinned via `setActiveProject` —
    // a call independent of `deleteProject` — rather than a value
    // `deleteProject` picks itself (invariant 23's shape: a test that
    // derives its expectation from the call under test cannot fail).
    let clock = 1000;
    const { store, adapter, activeId } = await boot(() => clock);
    clock = 2000;
    const other = await adapter.createProject(createDocument('Other'));
    clock = 3000;
    const another = await adapter.createProject(createDocument('Another'));
    // createProject moves the active pointer to whatever it just created —
    // pin it back to the original project, independent of the delete below.
    await adapter.setActiveProject(activeId);

    const result = await adapter.deleteProject(other!);

    // null means "nothing about the open project changed" (Finding 4) — a
    // background delete must never hand the caller a different active
    // project than the one it already had open.
    expect(result).toBeNull();
    const index = JSON.parse(store.getItem(LIBRARY_KEY)!);
    expect(index.activeId).toBe(activeId);
    expect((await adapter.listProjects()).map((p) => p.id).sort()).toEqual(
      [activeId, another].sort(),
    );
  });

  it('deleting the active project switches to the most recently saved survivor, not merely the last-inserted or first-inserted one (Finding 6)', async () => {
    // The survivor with the highest savedAt sits in the MIDDLE of the
    // remaining projects' insertion order, so this can only pass if the
    // code actually sorts by savedAt — picking `[0]` or `[length - 1]`
    // without sorting both land on the wrong project.
    let clock = 1000;
    const { adapter, activeId } = await boot(() => clock);
    clock = 2000;
    await adapter.createProject(createDocument('InsertedFirst'));
    clock = 5000;
    const mostRecent = await adapter.createProject(createDocument('MostRecentlySaved'));
    clock = 3000;
    await adapter.createProject(createDocument('InsertedLast'));
    // createProject already left `InsertedLast` active as a side effect —
    // pin it back to the ORIGINAL boot project explicitly so this test
    // actually deletes the active project.
    await adapter.setActiveProject(activeId);

    const next = await adapter.deleteProject(activeId);

    expect(next).not.toBeNull();
    expect(next!.activeId).toBe(mostRecent);
    expect(next!.doc.name).toBe('MostRecentlySaved');
  });

  // Review 2026-11-22, L1: the next project was picked without checking it loads, and an unreadable one came back as
  // `createDocument(next.name)` — which App adopted and autosaved over the unreadable key (a newer build's project
  // became an empty schema-44 document). `openLibrary` already walks to the first loadable project; delete now does too.
  // MUTATE: restore the `?? createDocument(next.name)` fallback — the first test goes red.
  describe('deleting the open project never hands back a blank stand-in for an unreadable one (L1)', () => {
    const newerBuild = () => JSON.stringify({ ...docWithBoard(), name: 'Kitchen (newer)', version: 999 });

    it('skips an unreadable most-recent survivor and opens the next loadable one, leaving the unreadable key alone', async () => {
      let clock = 1000;
      const { store, adapter, activeId } = await boot(() => clock);
      clock = 2000;
      const loadable = await adapter.createProject({ ...docWithBoard(), name: 'Older but readable' });
      clock = 3000;
      const unreadable = await adapter.createProject(createDocument('Kitchen (newer)'));
      store.setItem(PROJECT_PREFIX + unreadable!, newerBuild());
      const raw = store.getItem(PROJECT_PREFIX + unreadable!);
      await adapter.setActiveProject(activeId);

      const next = await adapter.deleteProject(activeId);

      expect(next).not.toBeNull();
      expect(next!.activeId).toBe(loadable);
      expect(next!.doc.name).toBe('Older but readable');
      expect(JSON.parse(store.getItem(LIBRARY_KEY)!).activeId).toBe(loadable);
      expect(store.getItem(PROJECT_PREFIX + unreadable!)).toBe(raw);
      expect((await adapter.listProjects()).map((p) => p.id)).toContain(unreadable);
    });

    it('when no survivor loads, adds a fresh Untitled and keeps every unreadable row and key', async () => {
      let clock = 1000;
      const { store, adapter, activeId } = await boot(() => clock);
      clock = 2000;
      const unreadable = await adapter.createProject(createDocument('Kitchen (newer)'));
      store.setItem(PROJECT_PREFIX + unreadable!, newerBuild());
      const raw = store.getItem(PROJECT_PREFIX + unreadable!);
      await adapter.setActiveProject(activeId);

      const next = await adapter.deleteProject(activeId);

      expect(next).not.toBeNull();
      expect(next!.activeId).not.toBe(unreadable);
      expect(next!.doc.name).toBe('Untitled');
      expect(store.getItem(PROJECT_PREFIX + unreadable!)).toBe(raw);
      const ids = (await adapter.listProjects()).map((p) => p.id);
      expect(ids).toHaveLength(2);
      expect(ids).toContain(unreadable);
      expect(JSON.parse(store.getItem(LIBRARY_KEY)!).activeId).toBe(next!.activeId);
    });

    it('commits the move to the loadable survivor before the promise settles (follow-up 160 holds on the walk)', async () => {
      let clock = 1000;
      const { store, adapter, activeId } = await boot(() => clock);
      clock = 2000;
      const loadable = await adapter.createProject(createDocument('Readable'));
      clock = 3000;
      const unreadable = await adapter.createProject(createDocument('Kitchen (newer)'));
      store.setItem(PROJECT_PREFIX + unreadable!, newerBuild());
      await adapter.setActiveProject(activeId);

      const promise = adapter.deleteProject(activeId);

      expect(JSON.parse(store.getItem(LIBRARY_KEY)!).activeId).toBe(loadable);
      await promise;
    });
  });

  it('a delete that commits reports available again after an earlier failed write', async () => {
    const { store, adapter, activeId } = await boot();
    const other = await adapter.createProject(createDocument('Other'), { activate: false });
    store.full = true;
    await adapter.autoSave(activeId, docWithBoard());
    expect(adapter.available).toBe(false);
    store.full = false;
    await adapter.deleteProject(other!);
    expect(adapter.available).toBe(true);
  });

  it('deleting the last project leaves a fresh Untitled active', async () => {
    // There is never a no-project state, so no component has to render one.
    const { adapter, activeId } = await boot();
    const next = await adapter.deleteProject(activeId);

    expect(next).not.toBeNull();
    expect(next!.doc.name).toBe('Untitled');
    expect(next!.doc.boards).toEqual([]);
    expect(await adapter.listProjects()).toHaveLength(1);
    expect(next!.activeId).toBe((await adapter.listProjects())[0].id);
  });

  // ---- Follow-up 160: the index move lands before the promise settles -----
  //
  // 160 filed a residue: `onDeleteProject`'s in-flight token (invariant 32)
  // covers its ADOPTION but not the adapter's own move of the index
  // `activeId`, so a delete overtaken by a later-started switch could leave
  // the persisted id on the replacement rather than on the project now open.
  //
  // What closes it is not a signature change but a property this adapter
  // already has and nothing pinned: **every index write in `deleteProject`
  // lands in the same synchronous run as the `readIndexForWrite` it derives
  // from.** No `await` separates them on either branch that moves `activeId`
  // — the last-project branch writes through `createProject`, whose body is
  // synchronous end to end. Because every method on this adapter is
  // synchronous-bodied, no two of `App`'s four adopting handlers can ever
  // overlap in production at all: microtasks drain before the next click is
  // dispatched, so each runs to completion inside its own task. That is why
  // 157's race tests have to hang a mocked `loadProject` to construct one.
  //
  // These two tests are what make the property falsifiable rather than
  // accidental: they call `deleteProject` WITHOUT awaiting it and read the
  // committed index straight out of the store. Inserting a single
  // `await Promise.resolve()` between the read and the write turns both red
  // — checked. Do not "tidy" them by awaiting the call first; awaiting is
  // precisely what makes the assertion unable to fail.
  it('commits the active-project move before the delete promise settles (follow-up 160)', async () => {
    let clock = 1000;
    const { store, adapter, activeId } = await boot(() => clock);
    clock = 2000;
    const other = await adapter.createProject(createDocument('Other'));
    await adapter.setActiveProject(activeId);

    const promise = adapter.deleteProject(activeId);

    const index = JSON.parse(store.getItem(LIBRARY_KEY)!);
    expect(index.projects.map((p: { id: string }) => p.id)).toEqual([other]);
    expect(index.activeId).toBe(other);

    await promise;
  });

  it('commits the replacement of a deleted LAST project before the promise settles (follow-up 160)', async () => {
    // The other branch that moves `activeId`, and the one where the write
    // happens inside `createProject` rather than inline — so it pins that
    // callee's synchronous body too.
    const { store, adapter, activeId } = await boot();

    const promise = adapter.deleteProject(activeId);

    const index = JSON.parse(store.getItem(LIBRARY_KEY)!);
    expect(index.projects).toHaveLength(1);
    expect(index.activeId).toBe(index.projects[0].id);
    expect(index.activeId).not.toBe(activeId);

    await promise;
  });

  it('setActiveProject records which project is open', async () => {
    const { store, adapter, activeId } = await boot();
    await adapter.createProject(createDocument('Other'));

    await adapter.setActiveProject(activeId);

    expect(JSON.parse(store.getItem(LIBRARY_KEY)!).activeId).toBe(activeId);
  });
});

// Fu 154: two tabs are two adapters over ONE storage. Every index write re-reads the index (`readIndexForWrite`), so a
// tab never writes from the copy it last saw and cannot drop the other tab's row. MUTATE: cache the index in the adapter
// after its first read — tab A's project vanishes from the list, red.
describe('two tabs on one origin (fu 154)', () => {
  it('a project each tab creates keeps its row, and a delete in one tab is seen by the other', async () => {
    const store = new FakeStorage();
    const tabA = new BrowserStorageAdapter(store);
    const tabB = new BrowserStorageAdapter(store);
    const { activeId: first } = await tabA.openLibrary();
    await tabB.openLibrary();
    // Interleaved: B writes, A writes, B writes again — B's second write must start from A's row, not B's last read.
    const fromB0 = await tabB.createProject(createDocument('From B first'), { activate: false });
    const fromA = await tabA.createProject(createDocument('From A'), { activate: false });
    const fromB = await tabB.createProject(createDocument('From B'), { activate: false });
    expect((await tabA.listProjects()).map((p) => p.id).sort()).toEqual([first, fromB0, fromA, fromB].sort());
    await tabA.deleteProject(fromB!);
    expect((await tabB.listProjects()).map((p) => p.id)).not.toContain(fromB);
    // Tab B, still holding the deleted project, cannot write it back into a row (autoSave refuses an id with no row).
    await tabB.autoSave(fromB!, createDocument('From B'));
    expect((await tabA.listProjects()).map((p) => p.id)).not.toContain(fromB);
  });
});

describe('readProject: why a project cannot be opened (fu 35)', () => {
  it('returns the document when it reads', async () => {
    const store = new FakeStorage();
    seedIndex(store, 'p');
    const a = new BrowserStorageAdapter(store);
    const doc = docWithBoard();
    await a.autoSave('p', doc);
    expect(await a.readProject('p')).toEqual({ doc });
  });
  it('says a project saved by a newer version was, in the loader\'s own words', async () => {
    const store = new FakeStorage();
    store.setItem(PROJECT_PREFIX + 'p', JSON.stringify({ ...createDocument('Future'), version: 999 }));
    const r = await new BrowserStorageAdapter(store).readProject('p');
    expect(r).toEqual({ error: expect.stringContaining('saved by a newer version of Sloyd') });
    expect(await new BrowserStorageAdapter(store).loadProject('p')).toBeNull();
  });
  it('says an unreadable or missing project cannot be read', async () => {
    const store = new FakeStorage();
    store.setItem(PROJECT_PREFIX + 'p', '{not json');
    expect(await new BrowserStorageAdapter(store).readProject('p')).toEqual({ error: UNREADABLE_PROJECT });
    expect(await new BrowserStorageAdapter(store).readProject('gone')).toEqual({ error: UNREADABLE_PROJECT });
  });
});

describe('refusing to write over an unusable (but present) index (Finding 3)', () => {
  // Reuses the same corrupt-JSON shape the openLibrary suite above already
  // pins for the read/adopt path; this describes the write path's mirror
  // rule — mutations must refuse it exactly like openLibrary does, not
  // default past it the way a plain read is allowed to.
  const corruptStore = () => {
    const store = new FakeStorage();
    const raw = '{not json at all';
    store.setItem(LIBRARY_KEY, raw);
    return { store, raw };
  };

  it('autoSave refuses rather than committing an empty index over a corrupt one', async () => {
    const { store, raw } = corruptStore();
    store.setItem(PROJECT_PREFIX + 'p1', JSON.stringify(createDocument('Existing')));

    const adapter = new BrowserStorageAdapter(store, () => 1000);
    await adapter.autoSave('p1', createDocument('Renamed'));

    expect(adapter.available).toBe(false);
    expect(store.getItem(LIBRARY_KEY)).toBe(raw);
  });

  it('createProject refuses rather than committing an empty index over a corrupt one', async () => {
    const { store, raw } = corruptStore();
    const adapter = new BrowserStorageAdapter(store, () => 1000);

    const id = await adapter.createProject(createDocument('New'));

    expect(id).toBeNull();
    expect(adapter.available).toBe(false);
    expect(store.getItem(LIBRARY_KEY)).toBe(raw);
  });

  it('deleteProject refuses rather than committing an empty index over a corrupt one, and leaves the project key alone too', async () => {
    const { store, raw } = corruptStore();
    store.setItem(PROJECT_PREFIX + 'p1', JSON.stringify(createDocument('Existing')));
    const adapter = new BrowserStorageAdapter(store, () => 1000);

    const result = await adapter.deleteProject('p1');

    expect(result).toBeNull();
    expect(adapter.available).toBe(false);
    expect(store.getItem(LIBRARY_KEY)).toBe(raw);
    // A partial delete — key gone, corrupt index left untouched — would be
    // worse than refusing the whole operation.
    expect(store.getItem(PROJECT_PREFIX + 'p1')).not.toBeNull();
  });

  it('setActiveProject refuses rather than committing an empty index over a corrupt one', async () => {
    const { store, raw } = corruptStore();
    const adapter = new BrowserStorageAdapter(store, () => 1000);

    await adapter.setActiveProject('p1');

    expect(adapter.available).toBe(false);
    expect(store.getItem(LIBRARY_KEY)).toBe(raw);
  });
});

describe('LLM settings', () => {
  const settings = { provider: 'anthropic' as const, apiKey: 'sk-ant-SECRET-123', model: 'claude-opus-5-5' };

  it('round-trips', async () => {
    const a = new BrowserStorageAdapter(new FakeStorage());
    expect(await a.getLlmSettings()).toBeNull();
    expect(await a.setLlmSettings(settings)).toBe(true);
    expect(await a.getLlmSettings()).toEqual(settings);
    await a.clearLlmSettings();
    expect(await a.getLlmSettings()).toBeNull();
  });

  it.each(['not json', '{}', '{"provider":"anthropic","apiKey":"","model":"m"}', '{"provider":"other","apiKey":"k","model":"m"}', '[]'])(
    'reads %s as no settings, never a throw', async (raw) => {
      const s = new FakeStorage();
      s.setItem(LLM_KEY, raw);
      expect(await new BrowserStorageAdapter(s).getLlmSettings()).toBeNull();
    });

  it('reports a failed write as false and does not touch `available`', async () => {
    const s = new FakeStorage();
    const a = new BrowserStorageAdapter(s);
    s.full = true;
    expect(await a.setLlmSettings(settings)).toBe(false);
    expect(a.available).toBe(true);
  });

  it('never writes the key into any other storage key', async () => {
    const s = new FakeStorage();
    const a = new BrowserStorageAdapter(s);
    await a.openLibrary();
    await a.setLlmSettings(settings);
    const id = await a.createProject(createDocument('P'), { activate: false });
    await a.autoSave(id!, createDocument('P'));
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i)!;
      if (k !== LLM_KEY) expect(s.getItem(k)).not.toContain('SECRET');
    }
  });
});

describe('exportImage', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock-url');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  const captureAnchor = () => {
    const seen: { a?: HTMLAnchorElement } = {};
    vi.spyOn(document.body, 'appendChild').mockImplementation(function (this: HTMLElement, node: Node) {
      if (node instanceof HTMLAnchorElement) seen.a = node;
      return HTMLElement.prototype.appendChild.call(this, node) as Node;
    });
    return seen;
  };
  const png = () => new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' });

  it('downloads the given PNG as <sanitized name>.png', async () => {
    const a = new BrowserStorageAdapter(new FakeStorage());
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const seen = captureAnchor();
    const blob = png();
    await a.exportImage('My Bench!', blob);
    expect(seen.a?.download).toBe('My-Bench.png');
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
  });

  it('falls back to sloyd-project.png for a name with nothing usable in it', async () => {
    const a = new BrowserStorageAdapter(new FakeStorage());
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const seen = captureAnchor();
    await a.exportImage('!!!', png());
    expect(seen.a?.download).toBe('sloyd-project.png');
  });

  it('removes the anchor and revokes the object URL even when click() throws', async () => {
    const a = new BrowserStorageAdapter(new FakeStorage());
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => { throw new Error('blocked by CSP'); });
    const seen = captureAnchor();
    await expect(a.exportImage('Bench', png())).rejects.toThrow('blocked by CSP');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
    expect(document.body.contains(seen.a!)).toBe(false);
  });
});

// Review X2: another tab writing or removing the open project. `storage` events fire only in OTHER tabs.
describe('watchProject', () => {
  const fire = (init: StorageEventInit) => window.dispatchEvent(new StorageEvent('storage', init));

  it('calls back for this project’s key and for a clear(), and for nothing else', () => {
    const adapter = new BrowserStorageAdapter(new FakeStorage());
    const seen = vi.fn();
    const stop = adapter.watchProject('p1', seen);
    fire({ key: PROJECT_PREFIX + 'p2', newValue: '{}' });
    fire({ key: LIBRARY_KEY, newValue: '{}' });
    fire({ key: PROJECT_PREFIX + 'p1', newValue: '{}', storageArea: window.sessionStorage });
    expect(seen).not.toHaveBeenCalled();
    fire({ key: PROJECT_PREFIX + 'p1', newValue: null });
    fire({ key: null });
    expect(seen).toHaveBeenCalledTimes(2);
    stop();
    fire({ key: PROJECT_PREFIX + 'p1', newValue: '{}' });
    expect(seen).toHaveBeenCalledTimes(2);
  });
});
