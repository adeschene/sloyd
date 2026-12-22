import type { CustomGeometry } from '../document/labels';
import { DocumentError, createDocument, migrateDocument, nextId, validateBandLibrary, validateHardwareLibrary, validateJointHardware } from '../document/document';
import type { SloydDocument } from '../document/document';
import { derivedName } from '../document/names';
import { capFault } from '../document/caps';
import { defaultShop, validateShop, type ShopSettings } from '../document/purchase';
import { validateCustomMaterials } from '../document/materials';
import { SMALL_BISCUIT_SIZES } from '../document/biscuitModel';
import type { BandType, BiscuitSize, CustomMaterial, HardwareType } from '../document/types';
import type { LibraryIndex, ProjectEntry } from './types';
import type { LlmSettings, RecentEntry, SettingsStore, StorageAdapter, StorageCapabilities } from './types';
import { LAYOUT_VERSION, parseIndex, removeEntry, sortEntries, touchEntry } from './libraryIndex';

export const AUTOSAVE_KEY = 'sloyd.autosave.v1';
export const LIBRARY_KEY = 'sloyd.library.v1';
export const LLM_KEY = 'sloyd.llm.v1';
/** Browser-level lumber and price settings (lumber yield and cost spec §2). Never part of a project. */
export const SHOP_KEY = 'sloyd.shop.v1';
export const PROJECT_PREFIX = 'sloyd.project.';
/** Why a project whose key is missing or not JSON cannot be opened (fu 35). */
export const UNREADABLE_PROJECT = "Couldn't open — this project can't be read.";
/** The browser's custom-material library (custom materials spec §2.4). Never part of a project. */
export const MATERIALS_KEY = 'sloyd.materials.v1';
const MATERIALS_LAYOUT = 1;
/** The browser's hardware library (fu 405). Never part of a project. */
const HARDWARE_KEY = 'sloyd.hardware.v1';
const HARDWARE_LAYOUT = 1;
const BANDS_KEY = 'sloyd.bandTypes.v1';
const BANDS_LAYOUT = 1;
const JOINT_KEY = 'sloyd.jointHardware.v1';
const JOINT_LAYOUT = 1;
/** The label sheet's chosen stock (fu 529): `{ layout: 1, stock: <id> }`. */
const LABELS_KEY = 'sloyd.labels.v1';
const LABELS_LAYOUT = 1;
/** The face-frame biscuit sizes the shop can cut (fu 860): `{ layout: 1, small: ['H9', 'FF'] }`. */
const JOINER_KEY = 'sloyd.joiner.v1';
const JOINER_LAYOUT = 1;

export class BrowserStorageAdapter implements StorageAdapter {
  private store: Storage | null;
  private _available = true;
  private now: () => number;

  constructor(store: Storage | null = safeLocalStorage(), now: () => number = () => Date.now()) {
    this.store = store;
    this.now = now;
    if (!store) this._available = false;
  }

  get available(): boolean {
    return this._available;
  }

  get capabilities(): StorageCapabilities {
    return { recentFiles: false, realPaths: false };
  }

  async autoSave(id: string, doc: SloydDocument): Promise<boolean> {
    if (!this.store || !id) {
      this._available = false;
      return false;
    }
    // Refuse rather than commit an empty index over one that is present but
    // unusable — matches openLibrary's own refuse-don't-clobber rule
    // (Finding 3). `available` only goes true once BOTH writes below
    // succeed — never unconditionally, which is what silently hid a failed
    // index commit behind a successful project write (Finding 1).
    const index = this.readIndexForWrite();
    if (!index) {
      this._available = false;
      return false;
    }
    // REFUSE an id the index does not name. `touchEntry` only ever updates a
    // row that already exists, so writing here would produce a project key no
    // `listProjects` can show — invisible in the menu, gone on the next
    // reload — while the index write succeeded and flipped `available` back
    // to TRUE, so the indicator reads "Saved locally" the whole way down.
    //
    // Deliberately the BROAD remedy rather than a patch to the one path that
    // was found (a failed replacement after deleting the last project, which
    // leaves the caller holding the deleted id). It closes the class at the
    // seam: a project deleted in ANOTHER TAB leaves this tab in exactly the
    // same state with no code path of its own to fix, and no convention in
    // `App.tsx` could cover that.
    //
    // Refusing is not throwing — invariant 7's contract is intact, and
    // `available === false` is precisely the report it asks for.
    if (!index.projects.some((p) => p.id === id)) {
      this._available = false;
      return false;
    }
    try {
      this.store.setItem(PROJECT_PREFIX + id, JSON.stringify(doc));
    } catch {
      // Quota exceeded, or private browsing. Never throw from an autosave —
      // the UI surfaces `available === false` as a banner instead.
      this._available = false;
      return false;
    }
    const ok = this.writeIndex(touchEntry(index, id, doc.name, this.now()));
    if (ok) this._available = true;
    return ok;
  }

  async loadAutoSaved(): Promise<SloydDocument | null> {
    if (!this.store) return null;
    let raw: string | null;
    try {
      raw = this.store.getItem(AUTOSAVE_KEY);
    } catch {
      this._available = false;
      return null;
    }
    if (!raw) return null;
    try {
      return migrateDocument(JSON.parse(raw));
    } catch {
      // Corrupt or foreign autosave: start clean rather than block the app.
      return null;
    }
  }

  /**
   * The boot path. Reads the library, adopting the legacy single autosave
   * slot the first time. Never throws: a failure here degrades to the
   * pre-library app rather than to an empty one.
   *
   * Adoption fires on exactly one condition: LIBRARY_KEY is ABSENT — tested
   * on the RAW `getItem` result, before any JSON.parse. A present-but-empty
   * string still counts as present: something wrote that key. A
   * present-but-unusable index (corrupt JSON, or a layout this build does
   * not recognise — in particular a NEWER one) must never be treated as an
   * absent one: doing so would silently clobber real project data with a
   * fresh single-entry index built from the stale legacy document. Refuse
   * instead, the same way the document layer refuses an unrecognised
   * `version` rather than guessing at it.
   */
  async openLibrary(): Promise<{ activeId: string; doc: SloydDocument; libraryAvailable: boolean }> {
    const legacy = (await this.loadAutoSaved()) ?? createDocument();

    if (!this.store) return { activeId: '', doc: legacy, libraryAvailable: false };

    const rawLibrary = readRaw(this.store, LIBRARY_KEY);
    if (rawLibrary === null) {
      // The only route that adopts: the key is genuinely absent (or the
      // read itself failed, which this build treats the same way).
      return this.adopt(legacy);
    }

    // Present. Parse it through the same string->index path `readIndex`
    // uses, rather than going through readJSON, which collapses "present
    // but unparseable" into the same null as "absent" — exactly the
    // distinction this branch exists to preserve.
    const existing = this.parseIndexString(rawLibrary);
    if (!existing) {
      // Present but corrupt JSON, or a layout we don't understand. Do not
      // adopt over it — write nothing, degrade to a GENUINELY read-only
      // legacy view, not a session that claims to save and doesn't.
      //
      // `_available` goes false here on purpose, ruled rather than assumed:
      // a refused index means an index EXISTS, so adoption already happened
      // and AUTOSAVE_KEY is stale by definition — writing to it would
      // destroy this round's entire rollback story (that key must never be
      // written again after adoption) for a slot nothing reads once the
      // index is repaired. So there is no honest place left to persist to,
      // and the banner ("Sloyd can't save to this browser — your work
      // exists only in this tab. Use Export before closing it.") must say
      // so rather than let SaveIndicator keep claiming "Saved locally"
      // while nothing is written anywhere and a reload loses the session.
      this._available = false;
      return { activeId: '', doc: legacy, libraryAvailable: false };
    }

    if (existing.projects.length === 0) {
      // Adoption already happened once (the index exists). Add a fresh
      // project rather than re-adopting the now-stale legacy document.
      return this.addUntitledProject(existing);
    }

    // Try the recorded active project first, then fall back to the most
    // recently saved loadable one. Never re-adopt here either.
    const ordered = [
      existing.activeId,
      ...sortEntries(existing.projects)
        .map((p) => p.id)
        .filter((id) => id !== existing.activeId),
    ];
    for (const id of ordered) {
      const doc = await this.loadProject(id);
      if (doc) return { activeId: id, doc, libraryAvailable: true };
    }

    // The index names projects but none of their keys are loadable. An
    // index exists, so adoption already happened and the legacy document is
    // stale by definition — the honest answer is the same as the
    // empty-projects case: add a fresh Untitled project, never re-adopt.
    return this.addUntitledProject(existing);
  }

  /**
   * Write a project's document and verify the round-trip before any caller
   * commits an index that points at it. THE single home for that ordering —
   * `adopt`, `addUntitledProject` and `createProject` all funnel through
   * here rather than each carrying their own copy. A safety rule written out
   * three times is a rule that holds in two places after the next edit
   * (R10). Throws rather than swallowing, so every caller shares one catch
   * block instead of re-deriving this order; callers must guarantee
   * `this.store` is non-null before calling.
   */
  private writeVerifiedProject(id: string, doc: SloydDocument): void {
    this.store!.setItem(PROJECT_PREFIX + id, JSON.stringify(doc));
    if (!this.store!.getItem(PROJECT_PREFIX + id)) throw new Error('project did not persist');
  }

  /** Best-effort removal of a project key whose index row was never committed. Never throws. */
  private removeProjectKey(id: string): void {
    try {
      this.store?.removeItem(PROJECT_PREFIX + id);
    } catch {
      // Nothing more to do: the caller already reports the failure through `available`.
    }
  }

  /**
   * Write new, verify, THEN commit the index. Never overwrite in place, and
   * NEVER delete AUTOSAVE_KEY — it costs a few KB and it is the entire
   * rollback story for this round. Nothing writes to it after this point.
   */
  private async adopt(doc: SloydDocument): Promise<{ activeId: string; doc: SloydDocument; libraryAvailable: boolean }> {
    const id = nextId();
    const at = this.now();
    try {
      this.writeVerifiedProject(id, doc);
      const index: LibraryIndex = {
        layout: LAYOUT_VERSION,
        activeId: id,
        projects: [{ id, name: doc.name, savedAt: at, createdAt: at }],
      };
      this.store!.setItem(LIBRARY_KEY, JSON.stringify(index));
      this._available = true;
      return { activeId: id, doc, libraryAvailable: true };
    } catch {
      this._available = false;
      // Adoption is retried on the next boot: the absent index is the only
      // thing that triggers it, so nothing has to remember this failed. The
      // project key goes with it (L6): left behind, every failed boot would
      // mint another copy and tighten the quota that failed this one.
      this.removeProjectKey(id);
      return { activeId: '', doc, libraryAvailable: false };
    }
  }

  /**
   * Adds a fresh Untitled project to an already-existing index — NOT
   * necessarily empty: the "index names projects but none are loadable"
   * branch in `openLibrary` passes one with entries already in it.
   * Deliberately distinct from `adopt`: adoption has already happened once
   * by the time this runs, so the legacy key is stale and must not be
   * re-read. Same write-verify-then-commit shape as `adopt`, via
   * `writeVerifiedProject`.
   */
  private async addUntitledProject(
    index: LibraryIndex,
  ): Promise<{ activeId: string; doc: SloydDocument; libraryAvailable: boolean }> {
    const doc = createDocument();
    const id = nextId();
    const at = this.now();
    try {
      this.writeVerifiedProject(id, doc);
      const updated: LibraryIndex = {
        ...index,
        activeId: id,
        projects: [...index.projects, { id, name: doc.name, savedAt: at, createdAt: at }],
      };
      this.store!.setItem(LIBRARY_KEY, JSON.stringify(updated));
      this._available = true;
      return { activeId: id, doc, libraryAvailable: true };
    } catch {
      this._available = false;
      this.removeProjectKey(id); // as `adopt` (L6)
      return { activeId: '', doc, libraryAvailable: false };
    }
  }

  /** Parse a raw string into a usable index, or null. The one place a raw
   * LIBRARY_KEY string becomes a `LibraryIndex` — `openLibrary` (which needs
   * to tell "absent" apart from "present but unparseable") and `readIndex`
   * (which doesn't care which, and defaults either way) both call this
   * rather than each re-deriving the JSON.parse + parseIndex pair (R1). */
  private parseIndexString(raw: string): LibraryIndex | null {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
    return parseIndex(parsed);
  }

  /**
   * Read the index for a READ, defaulting to empty. Never throws.
   *
   * Deliberately more forgiving than `readIndexForWrite`: `listProjects` is
   * the only caller, and a listing that comes back empty rather than
   * refusing is the graceful-degradation half of Finding 3's ruling —
   * "reads may keep degrading gracefully." Do not reach for this from a
   * mutating method; that was Finding 3's Critical/Important defect
   * (`setActiveProject` in particular could commit an empty index over one
   * `openLibrary` had refused to touch). Mutating methods use
   * `readIndexForWrite` instead.
   */
  private readIndex(): LibraryIndex {
    const empty: LibraryIndex = { layout: LAYOUT_VERSION, activeId: '', projects: [] };
    if (!this.store) return empty;
    const raw = readRaw(this.store, LIBRARY_KEY);
    if (raw === null) return empty;
    return this.parseIndexString(raw) ?? empty;
  }

  /**
   * Read the index for a MUTATION. Null means REFUSE — the caller must
   * write nothing and report `available = false` — and that happens
   * precisely when the key is PRESENT but unusable (corrupt JSON, or an
   * unrecognised layout): the same condition `openLibrary` refuses to adopt
   * over, for the same reason. Committing an empty index over that would
   * silently drop every real project row it named — the exact harm
   * `openLibrary`'s refusal exists to prevent, and this enforces it at the
   * seam itself rather than trusting every caller (App included) to check
   * `libraryAvailable` first (Finding 3).
   *
   * An ABSENT key still defaults to an empty index and returns it, not
   * null: nothing has been written yet, so there is nothing to protect —
   * the same distinction `openLibrary` draws between "absent" (proceed) and
   * "present but unparseable" (refuse).
   */
  private readIndexForWrite(): LibraryIndex | null {
    const empty: LibraryIndex = { layout: LAYOUT_VERSION, activeId: '', projects: [] };
    if (!this.store) return empty;
    const raw = readRaw(this.store, LIBRARY_KEY);
    if (raw === null) return empty;
    return this.parseIndexString(raw);
  }

  /** Write the index. Returns false on failure; never throws. */
  private writeIndex(index: LibraryIndex): boolean {
    if (!this.store) return false;
    try {
      this.store.setItem(LIBRARY_KEY, JSON.stringify(index));
      return true;
    } catch {
      this._available = false;
      return false;
    }
  }

  async listProjects(): Promise<ProjectEntry[]> {
    return sortEntries(this.readIndex().projects);
  }

  async createProject(doc: SloydDocument, options?: { activate?: boolean }): Promise<string | null> {
    if (!this.store) return null;
    // Refuse before writing anything if the index is present but unusable
    // (Finding 3) — same rule as autoSave, stated once there.
    const index = this.readIndexForWrite();
    if (!index) {
      this._available = false;
      return null;
    }
    // Explicit, not implicit: `activate` defaults true because most callers
    // want it, but `duplicateProject` passes `false` rather than relying on
    // this method to activate and then having the caller restore the prior
    // id — that shape leaves the trap armed for the NEXT caller (fix round
    // 1, Finding 1).
    const activate = options?.activate ?? true;
    // A project past a size limit (code review R7, `caps.ts`) is never written: the loader would refuse to open it. Storage
    // itself is fine, so `available` is left as it is. The store refuses such an edit first; this is the backstop for every
    // other way a project is made (Generate, Refine, duplicate).
    if (capFault(doc)) return null;
    const id = nextId();
    const at = this.now();
    try {
      this.writeVerifiedProject(id, doc);
    } catch {
      this._available = false;
      return null;
    }
    const ok = this.writeIndex({
      ...index,
      activeId: activate ? id : index.activeId,
      projects: [...index.projects, { id, name: doc.name, savedAt: at, createdAt: at }],
    });
    if (!ok) {
      // The project key persisted but got no index row, and `touchEntry`
      // only ever updates a row that already exists — no later `autoSave`
      // could add one. Left alone, that key is a permanent, invisible
      // orphan (Finding 1). Best-effort clean it up rather than return an
      // id that looks real but names nothing `listProjects` will ever show.
      this.removeProjectKey(id);
      return null;
    }
    this._available = true;
    return id;
  }

  async duplicateProject(id: string): Promise<string | null> {
    const doc = await this.loadProject(id);
    if (!doc) return null;
    // " copy", then " copy 2", " copy 3" — counted from the source name (`derivedName`, fu 237).
    // No uniqueness enforced across the library: projects are keyed by id,
    // and invariant 8 governs BOARD names inside a document, not project
    // names. A library that renamed your projects at you would be worse
    // than two rows alike.
    //
    // `{ activate: false }`: duplicate does NOT switch — you asked for a
    // copy, not to leave what you're doing. Without this, the copy silently
    // becomes the persisted active project (the index's `activeId` moves to
    // it) while the on-screen document, React's `activeId` and the menu's
    // `aria-current` all stay on the original — no data loss, but the next
    // boot opens the wrong project (fix round 1, Finding 1).
    return this.createProject({ ...doc, name: derivedName(doc.name, ' copy') }, { activate: false });
  }

  /**
   * Delete a project and resolve with what the caller's open project should
   * become — or `null`, meaning there is NOTHING for the caller to adopt.
   * `null` deliberately covers THREE different situations, not one:
   *
   *  1. the delete refused outright (index present but unusable);
   *  2. a delete that succeeded but removed a project OTHER than the active
   *     one — a background delete;
   *  3. the last project was deleted and its replacement could not be
   *     written, so the caller is left holding an id naming a project that
   *     no longer exists.
   *
   * The first two mean "the project you already have open is still correct."
   * The third does not, and is deliberately not papered over here: an id is
   * not fabricated for a project that was never stored, and `autoSave`
   * refuses an id the index does not name, so `available` reports the state
   * honestly for every route into it — including one caused by another tab.
   * Callers need react to none of the three beyond `available` (App also
   * retries a kept write after a background delete, which may have freed the
   * room it needed). A
   * non-null result means the open project changed and must be adopted,
   * e.g. `const next = await deleteProject(id); if (next) { setActiveId(next.activeId);
   * replaceDocument(next.doc); }` — the merged null keeps that the only
   * reasonable way to call it; an unconditional `replaceDocument` on every
   * result would otherwise silently discard unsaved edits on a background
   * delete (Finding 4).
   *
   * DO NOT PUT AN `await` BETWEEN THE INDEX READ AND THE INDEX WRITES BELOW.
   * Every write here lands in the same synchronous run as the
   * `readIndexForWrite` it derives from — including the walk to a loadable
   * survivor, which reads through `readProjectNow` (never the async
   * `loadProject`), and the two branches that add a fresh Untitled (no
   * survivor, or none loads), which write through `createProject`'s
   * synchronous body. That is what
   * makes follow-up 160's residue unreachable on this adapter: the index
   * `activeId` cannot move on the far side of a suspension point, so a
   * later-started switch's own write is always the last one. Pinned by two
   * tests in `browser.test.ts` that call this WITHOUT awaiting it; a single
   * `await Promise.resolve()` here turns them red. An adapter with genuinely
   * async I/O owes atomic read-modify-write on the index instead — a property
   * of the seam, not of this method's signature (160's closure).
   */
  async deleteProject(id: string): Promise<{ activeId: string; doc: SloydDocument } | null> {
    // Refuse before touching anything — including the project key itself —
    // if the index is present but unusable (Finding 3). A partial delete
    // (key gone, corrupt index left alone) would be worse than no delete.
    const index = this.readIndexForWrite();
    if (!index) {
      this._available = false;
      return null;
    }

    try {
      this.store?.removeItem(PROJECT_PREFIX + id);
    } catch {
      this._available = false;
    }
    // Captured BEFORE removeEntry, which drops the row but never touches
    // `activeId` itself — this is the only source of truth for whether the
    // project being deleted was the one open (Finding 2).
    const wasActive = index.activeId === id;
    const remaining = removeEntry(index, id);

    // Never a no-project state: the last delete makes a fresh Untitled.
    if (remaining.projects.length === 0) {
      this.writeIndex(remaining);
      const doc = createDocument();
      const newId = await this.createProject(doc);
      // A failed create here means nothing usable was produced — same
      // "nothing to adopt" signal as the other null returns (Finding 5),
      // not a fabricated id for a project that was never actually stored.
      if (!newId) return null;
      return { activeId: newId, doc };
    }

    if (!wasActive) {
      // A background delete must not move the caret out from under
      // whatever the caller is currently looking at — and now that the
      // caller is open project is provably untouched, there is nothing for
      // it to adopt.
      if (this.writeIndex(remaining)) this._available = true;
      return null;
    }

    // The first survivor that LOADS, most recently saved first, as `openLibrary` walks (L1). Read synchronously, so
    // the index write below stays in the same run as its read (the prohibition above). An unreadable project (a newer
    // build's, a damaged one) is skipped and left exactly as stored — never handed back as a blank stand-in, which the
    // caller would adopt and autosave over its key.
    for (const entry of sortEntries(remaining.projects)) {
      const r = this.readProjectNow(entry.id);
      if ('doc' in r) {
        // A delete that commits reports it, as every other committed write does: left alone, a failure before it
        // (a quota-refused autosave of the project just deleted) would keep the banner up over a project that is fine.
        if (this.writeIndex({ ...remaining, activeId: entry.id })) this._available = true;
        return { activeId: entry.id, doc: r.doc };
      }
    }
    // None of them loads: a fresh Untitled joins the unreadable rows, as `openLibrary`'s own "none loadable" branch.
    this.writeIndex(remaining);
    const doc = createDocument();
    const newId = await this.createProject(doc);
    if (!newId) return null;
    return { activeId: newId, doc };
  }

  watchProject(id: string, onChange: () => void): () => void {
    if (!id || typeof window === 'undefined') return () => {};
    const key = PROJECT_PREFIX + id;
    // `storage` fires only in the OTHER tabs of this origin. A null key is `clear()`, which removed this project too.
    // Another storage area (sessionStorage) is not ours.
    const on = (e: StorageEvent) => {
      if (e.storageArea && e.storageArea !== this.store) return;
      if (e.key === key || e.key === null) onChange();
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }

  async setActiveProject(id: string): Promise<void> {
    const index = this.readIndexForWrite();
    if (!index) {
      this._available = false;
      return;
    }
    const ok = this.writeIndex({ ...index, activeId: id });
    if (ok) this._available = true;
  }

  async loadProject(id: string): Promise<SloydDocument | null> {
    const r = await this.readProject(id);
    return 'doc' in r ? r.doc : null;
  }

  async readProject(id: string): Promise<{ doc: SloydDocument } | { error: string }> {
    return this.readProjectNow(id);
  }

  /** `readProject`'s synchronous body: `deleteProject` walks survivors with it without suspending between its index
   *  read and its index write. */
  private readProjectNow(id: string): { doc: SloydDocument } | { error: string } {
    if (!this.store || !id) return { error: UNREADABLE_PROJECT };
    const raw = readJSON(this.store, PROJECT_PREFIX + id);
    if (raw === null) return { error: UNREADABLE_PROJECT };
    try {
      return { doc: migrateDocument(raw) };
    } catch (e) {
      // A DocumentError's message is written for the user (the import path shows it too): a newer version's refusal names
      // itself. Anything else is a bug, and reads as unreadable rather than as its stack.
      return { error: e instanceof DocumentError ? e.message : UNREADABLE_PROJECT };
    }
  }

  /** Validate a project file's text. Throws DocumentError with a reason. */
  parseProjectFile(text: string): SloydDocument {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new DocumentError('That file is not a valid Sloyd project file.');
    }
    return migrateDocument(parsed);
  }

  async exportProject(doc: SloydDocument): Promise<void> {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    download(blob, `${sanitizeFilename(doc.name)}.sloyd`);
  }

  activeProjectId(): string {
    return this.readIndex().activeId;
  }

  async exportRawProject(id: string): Promise<boolean> {
    if (!this.store || !id) return false;
    const raw = readRaw(this.store, PROJECT_PREFIX + id);
    if (raw === null) return false;
    const name = this.readIndex().projects.find((p) => p.id === id)?.name ?? 'sloyd-project';
    download(new Blob([raw], { type: 'application/json' }), `${sanitizeFilename(name)}.sloyd`);
    return true;
  }

  async exportImage(name: string, png: Blob): Promise<void> {
    download(png, `${sanitizeFilename(name)}.png`);
  }

  async importProject(): Promise<SloydDocument> {
    return new Promise((resolve, reject) => {
      const input = window.document.createElement('input');
      input.type = 'file';
      input.accept = '.sloyd,application/json';

      let settled = false;
      let focusTimer: ReturnType<typeof setTimeout> | undefined;

      const cleanup = () => {
        input.removeEventListener('change', onChange);
        input.removeEventListener('cancel', onCancel);
        window.removeEventListener('focus', onFocus);
        if (focusTimer !== undefined) clearTimeout(focusTimer);
      };

      const settle = (fn: () => void) => {
        if (settled) return;
        settled = true;
        cleanup();
        fn();
      };

      const rejectCancelled = () =>
        settle(() => reject(new DocumentError('File selection was cancelled.', { cancelled: true })));

      const onChange = async () => {
        // The window regains focus as soon as the native picker dialog
        // closes, which fires before `change` when the OS delivers focus
        // eagerly. If the focus-fallback timer below is still pending when
        // that happens, it can fire mid-await (file.text() can take a
        // while) and reject with a cancellation error that FileMenu
        // silently swallows — the user picked a real file and the app does
        // nothing. Clear the timer the instant we know a selection is
        // actually being processed.
        if (focusTimer !== undefined) {
          clearTimeout(focusTimer);
          focusTimer = undefined;
        }
        const file = input.files?.[0];
        if (!file) {
          rejectCancelled();
          return;
        }
        try {
          const parsed = this.parseProjectFile(await file.text());
          settle(() => resolve(parsed));
        } catch (err) {
          settle(() => reject(err));
        }
      };

      const onCancel = () => {
        rejectCancelled();
      };

      const onFocus = () => {
        // Not all browsers fire `cancel` on picker dismissal. As a fallback,
        // if focus returns to the window and neither `change` nor `cancel`
        // has fired shortly after, assume the picker was dismissed with no
        // selection and settle so callers never hang.
        focusTimer = setTimeout(rejectCancelled, 300);
      };

      input.addEventListener('change', onChange);
      input.addEventListener('cancel', onCancel);
      window.addEventListener('focus', onFocus);

      input.click();
    });
  }

  async getLlmSettings(): Promise<LlmSettings | null> {
    if (!this.store) return null;
    const raw = readRaw(this.store, LLM_KEY);
    if (raw === null) return null;
    try {
      const v = JSON.parse(raw) as Record<string, unknown>;
      if (
        typeof v === 'object' && v !== null && !Array.isArray(v) &&
        v.provider === 'anthropic' &&
        typeof v.apiKey === 'string' && v.apiKey.length > 0 &&
        typeof v.model === 'string' && v.model.length > 0
      ) {
        return { provider: 'anthropic', apiKey: v.apiKey, model: v.model };
      }
    } catch {
      // fall through: malformed reads as absent
    }
    return null;
  }

  async setLlmSettings(settings: LlmSettings): Promise<boolean> {
    if (!this.store) return false;
    try {
      this.store.setItem(LLM_KEY, JSON.stringify(settings));
      return true;
    } catch {
      return false;
    }
  }

  async getShopSettings(): Promise<{ settings: ShopSettings; readFailed: boolean; surfacingReadFailed: boolean; currencyReadFailed: boolean }> {
    const raw = this.store ? readRaw(this.store, SHOP_KEY) : null;
    if (raw === null) return { settings: defaultShop(), readFailed: false, surfacingReadFailed: false, currencyReadFailed: false };
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      // unparseable reads as damaged: validateShop(null) gives defaults and the flag
    }
    const { settings, ok, surfacingOk, currencyOk } = validateShop(parsed);
    return { settings, readFailed: !ok, surfacingReadFailed: !surfacingOk, currencyReadFailed: !currencyOk };
  }

  async setShopSettings(settings: ShopSettings): Promise<boolean> {
    if (!this.store) return false;
    try {
      // Unknown ids (`extra`) are stored back INSIDE `materials`, never as a top-level field: that is the
      // shape every build reads (a v14 build included), so a price no build here knows survives a Save.
      // fu 1027: the rough-sizes table rides as its own top-level key; a build before it ignores the key (and drops it on its Save).
      // fu 270: the currency likewise (absent = US dollars).
      const { layout, materials, extra, surfacing, currency } = settings;
      this.store.setItem(SHOP_KEY, JSON.stringify({
        layout, materials: { ...extra, ...materials }, ...(surfacing ? { surfacing } : {}), ...(currency && currency !== 'USD' ? { currency } : {}),
      }));
      return true;
    } catch {
      return false;
    }
  }

  async getMaterialLibrary(): Promise<{ materials: CustomMaterial[]; readFailed: boolean }> {
    const raw = this.store ? readRaw(this.store, MATERIALS_KEY) : null;
    if (raw === null) return { materials: [], readFailed: false };
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { materials: [], readFailed: true };
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { materials: [], readFailed: true };
    const v = parsed as Record<string, unknown>;
    // A layout-1 value without a materials ARRAY is damaged, not empty: reading it as empty would let a Save
    // replace it.
    if (v.layout !== MATERIALS_LAYOUT || !Array.isArray(v.materials)) return { materials: [], readFailed: true };
    return { materials: validateCustomMaterials(v.materials), readFailed: false };
  }

  async setMaterialLibrary(materials: CustomMaterial[]): Promise<boolean> {
    if (!this.store) return false;
    try {
      this.store.setItem(MATERIALS_KEY, JSON.stringify({ layout: MATERIALS_LAYOUT, materials }));
      return true;
    } catch {
      return false;
    }
  }

  async getHardwareLibrary(): Promise<{ types: HardwareType[]; readFailed: boolean }> {
    const raw = this.store ? readRaw(this.store, HARDWARE_KEY) : null;
    if (raw === null) return { types: [], readFailed: false };
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { types: [], readFailed: true };
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { types: [], readFailed: true };
    const v = parsed as Record<string, unknown>;
    if (v.layout !== HARDWARE_LAYOUT || !Array.isArray(v.types)) return { types: [], readFailed: true };
    return { types: validateHardwareLibrary(v.types), readFailed: false };
  }

  async setHardwareLibrary(types: HardwareType[]): Promise<boolean> {
    if (!this.store) return false;
    try {
      this.store.setItem(HARDWARE_KEY, JSON.stringify({ layout: HARDWARE_LAYOUT, types }));
      return true;
    } catch {
      return false;
    }
  }

  async getBandLibrary(): Promise<{ types: BandType[]; readFailed: boolean }> {
    const raw = this.store ? readRaw(this.store, BANDS_KEY) : null;
    if (raw === null) return { types: [], readFailed: false };
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { types: [], readFailed: true };
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { types: [], readFailed: true };
    const v = parsed as Record<string, unknown>;
    if (v.layout !== BANDS_LAYOUT || !Array.isArray(v.types)) return { types: [], readFailed: true };
    return { types: validateBandLibrary(v.types), readFailed: false };
  }

  async setBandLibrary(types: BandType[]): Promise<boolean> {
    if (!this.store) return false;
    try {
      this.store.setItem(BANDS_KEY, JSON.stringify({ layout: BANDS_LAYOUT, types }));
      return true;
    } catch {
      return false;
    }
  }

  async getJointHardware(): Promise<{ types: HardwareType[]; readFailed: boolean }> {
    const raw = this.store ? readRaw(this.store, JOINT_KEY) : null;
    if (raw === null) return { types: [], readFailed: false };
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { types: [], readFailed: true };
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { types: [], readFailed: true };
    const v = parsed as Record<string, unknown>;
    if (v.layout !== JOINT_LAYOUT || !Array.isArray(v.types)) return { types: [], readFailed: true };
    return { types: validateJointHardware(v.types), readFailed: false };
  }

  async setJointHardware(types: HardwareType[]): Promise<boolean> {
    if (!this.store) return false;
    try {
      this.store.setItem(JOINT_KEY, JSON.stringify({ layout: JOINT_LAYOUT, types }));
      return true;
    } catch {
      return false;
    }
  }

  watchSettings(onChange: (store: SettingsStore) => void): () => void {
    if (typeof window === 'undefined') return () => {};
    const keys: [string, SettingsStore][] = [[MATERIALS_KEY, 'materials'], [HARDWARE_KEY, 'hardware'], [SHOP_KEY, 'shop'], [JOINT_KEY, 'joint'], [BANDS_KEY, 'bands']];
    // `storage` fires only in the OTHER tabs of this origin; a null key is `clear()`, which changed all five. Another area is not ours.
    const on = (e: StorageEvent) => {
      if (e.storageArea && e.storageArea !== this.store) return;
      for (const [key, name] of keys) if (e.key === null || e.key === key) onChange(name);
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }

  async getSmallBiscuits(): Promise<BiscuitSize[]> {
    const raw = this.store ? readRaw(this.store, JOINER_KEY) : null;
    if (raw === null) return [];
    try {
      const v = JSON.parse(raw) as { layout?: unknown; small?: unknown } | null;
      const small = v?.layout === JOINER_LAYOUT && Array.isArray(v.small) ? (v.small as unknown[]) : [];
      return SMALL_BISCUIT_SIZES.filter((z) => small.includes(z));
    } catch {
      return [];
    }
  }

  async setSmallBiscuits(sizes: readonly BiscuitSize[]): Promise<boolean> {
    if (!this.store) return false;
    try {
      this.store.setItem(JOINER_KEY, JSON.stringify({ layout: JOINER_LAYOUT, small: SMALL_BISCUIT_SIZES.filter((z) => sizes.includes(z)) }));
      return true;
    } catch {
      return false;
    }
  }

  async getLabelStock(): Promise<string | null> {
    const raw = this.store ? readRaw(this.store, LABELS_KEY) : null;
    if (raw === null) return null;
    try {
      const v = JSON.parse(raw) as unknown;
      if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
      const r = v as Record<string, unknown>;
      return r.layout === LABELS_LAYOUT && typeof r.stock === 'string' && r.stock !== '' ? r.stock : null;
    } catch {
      return null;
    }
  }

  /** The stored labels record when it is this layout's object, else null (a malformed or newer one is rewritten from scratch). */
  private labelsRecord(): Record<string, unknown> | null {
    const raw = this.store ? readRaw(this.store, LABELS_KEY) : null;
    if (raw === null) return null;
    try {
      const v = JSON.parse(raw) as unknown;
      return typeof v === 'object' && v !== null && !Array.isArray(v) && (v as Record<string, unknown>).layout === LABELS_LAYOUT
        ? v as Record<string, unknown> : null;
    } catch {
      return null;
    }
  }

  private writeLabels(patch: Record<string, unknown>): boolean {
    if (!this.store) return false;
    try {
      // Each write keeps the other field (the chosen id beside the typed stock, fu 528). An older build writes `{ layout, stock }`
      // only, dropping a typed stock: browser-level settings, never a document.
      const { stock, custom } = this.labelsRecord() ?? {};
      this.store.setItem(LABELS_KEY, JSON.stringify({ layout: LABELS_LAYOUT, stock, custom, ...patch }));
      return true;
    } catch {
      return false;
    }
  }

  async setLabelStock(id: string): Promise<boolean> {
    return this.writeLabels({ stock: id });
  }

  async getCustomLabelStock(): Promise<CustomGeometry | null> {
    const c = this.labelsRecord()?.custom;
    if (typeof c !== 'object' || c === null || Array.isArray(c)) return null;
    const g = c as Record<string, unknown>;
    const whole = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 1000;
    const len = (v: unknown, floor: number) => typeof v === 'number' && Number.isFinite(v) && v >= floor && v <= 100;
    if (g.page !== 'letter' && g.page !== 'a4') return null;
    if (!whole(g.cols) || !whole(g.rows)) return null;
    if (![g.width, g.height, g.colPitch, g.rowPitch].every((v) => len(v, Number.MIN_VALUE)) || !len(g.top, 0) || !len(g.left, 0)) return null;
    return { page: g.page, cols: g.cols as number, rows: g.rows as number, width: g.width as number, height: g.height as number,
      top: g.top as number, left: g.left as number, colPitch: g.colPitch as number, rowPitch: g.rowPitch as number };
  }

  async setCustomLabelStock(g: CustomGeometry): Promise<boolean> {
    // Exactly the geometry's keys, whatever object is passed (fu 528's browser check: a whole LabelStock once leaked id and name).
    const { page, cols, rows, width, height, top, left, colPitch, rowPitch } = g;
    return this.writeLabels({ custom: { page, cols, rows, width, height, top, left, colPitch, rowPitch } });
  }

  async clearLlmSettings(): Promise<void> {
    try {
      this.store?.removeItem(LLM_KEY);
    } catch {
      // nothing to report: the key is either gone or storage is unusable
    }
  }

  async listRecent(): Promise<RecentEntry[]> {
    return [];
  }
}

function safeLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    // Accessing localStorage throws outright in some privacy modes.
    return null;
  }
}

/**
 * Raw `getItem`, with read errors folded into `null`. Distinct from
 * `readJSON` on purpose: `openLibrary` needs to know whether the key is
 * PRESENT (even as an unparseable or empty string) before it decides
 * whether to adopt, and `readJSON` cannot answer that — it already
 * collapses "present but corrupt" into the same null as "absent".
 */
function readRaw(store: Storage, key: string): string | null {
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

/** Read and JSON.parse a key. Null for absent, unreadable or corrupt. */
function readJSON(store: Storage, key: string): unknown {
  const raw = readRaw(store, key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** The one anchor download, shared by both exports so they cannot drift. */
function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = window.document.createElement('a');
  a.href = url;
  a.download = filename;
  window.document.body.appendChild(a);
  try {
    a.click();
  } finally {
    // Always clean up, even if click() throws (sandboxed iframe, CSP, etc.) —
    // otherwise the anchor stays in the DOM and the blob URL leaks.
    a.remove();
    URL.revokeObjectURL(url);
  }
}

/** Windows refuses a file named for a device, whatever its extension or case (fu 7: `con.sloyd`); Microsoft's list has
 *  COM0/LPT0 and superscript digits too; superscripts never survive the cleaning below. */
const DEVICE_NAME = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;

function sanitizeFilename(name: string): string {
  const cleaned = name.replace(/[^a-z0-9\-_ ]/gi, '').trim().replace(/\s+/g, '-');
  if (DEVICE_NAME.test(cleaned)) return `${cleaned}-project`;
  return cleaned || 'sloyd-project';
}

export const storage: StorageAdapter = new BrowserStorageAdapter();
