import type { CustomGeometry } from '../document/labels';
import type { SloydDocument } from '../document/document';
import type { ShopSettings } from '../document/purchase';
import type { BandType, BiscuitSize, CustomMaterial, HardwareType } from '../document/types';

/** The browser settings stores another tab may change (`StorageAdapter.watchSettings`). */
export type SettingsStore = 'materials' | 'hardware' | 'shop' | 'joint' | 'bands';

export interface RecentEntry {
  id: string;
  name: string;
  savedAt: number;
}

/** One row in the project library. Index metadata, never document data. */
export interface ProjectEntry {
  id: string;
  /** Mirrors doc.name so the list renders without parsing every project. */
  name: string;
  savedAt: number;
  createdAt: number;
}

/**
 * The library index. `layout` versions the ARRANGEMENT OF KEYS, which is a
 * different thing from a document's `version` and must never be compared
 * against CURRENT_VERSION — they change for unrelated reasons.
 */
export interface LibraryIndex {
  layout: number;
  activeId: string;
  projects: ProjectEntry[];
}

export interface StorageCapabilities {
  /** Can the platform offer a recent-files menu? */
  recentFiles: boolean;
  /** Does the platform expose real filesystem paths? */
  realPaths: boolean;
}

/**
 * The bring-your-own-key settings for Generate. Stored in this browser only,
 * under its own key — never in the library index and never inside a
 * SloydDocument, so no export can carry it.
 */
export interface LlmSettings {
  provider: 'anthropic';
  apiKey: string;
  model: string;
}

/**
 * The single seam between Sloyd and any platform's persistence. Nothing else
 * in the app may touch localStorage, build a download link, or open a file
 * picker. A desktop build is a second implementation of this interface.
 */
export interface StorageAdapter {
  /** True while persistence is working. Goes false on quota/unavailability. */
  readonly available: boolean;
  readonly capabilities: StorageCapabilities;

  /**
   * Persist one project. Callers debounce; this must never throw (inv 7). Resolves true when the document and its
   * index row are both committed, false otherwise — THIS write's verdict, which `available` (the last write of any
   * kind) cannot give: a later small write sets `available` true again over a project that was never saved (L2).
   *
   * The id is an EXPLICIT ARGUMENT, not adapter state, and that is what
   * closes the switch race: a debounce armed while project A was open would
   * otherwise fire after a switch and write A's document into B's slot —
   * silent data loss, invisible in any screenshot. Do not "simplify" this
   * back to a remembered active id.
   */
  autoSave(id: string, doc: SloydDocument): Promise<boolean>;
  /** Boot: read the library, adopting the legacy autosave slot on first run. */
  openLibrary(): Promise<{ activeId: string; doc: SloydDocument; libraryAvailable: boolean }>;
  /** One project's document, or null if its key is missing or unusable. */
  loadProject(id: string): Promise<SloydDocument | null>;
  /** One project's document, or why it cannot be opened — a newer version's refusal names itself (fu 35). */
  readProject(id: string): Promise<{ doc: SloydDocument } | { error: string }>;
  /** Every project, most recently saved first. */
  listProjects(): Promise<ProjectEntry[]>;
  /**
   * Store a new project and return its id, or null if the write failed.
   *
   * `activate` defaults to true — most callers (new project, import) mean
   * "make this the open project." `duplicateProject` is the one caller that
   * does not: a copy appears in the list without moving the caret. This is
   * an EXPLICIT parameter rather than an implicit "create always activates,
   * duplicateProject restores the prior id afterward" because the restore
   * shape leaves the trap armed for the next caller — every call site must
   * say which behaviour it means.
   */
  createProject(doc: SloydDocument, options?: { activate?: boolean }): Promise<string | null>;
  /**
   * Copy a project under a new id, suffixed "copy". Null if id is unknown.
   * Does NOT activate the copy — see `createProject`'s `activate` doc.
   */
  duplicateProject(id: string): Promise<string | null>;
  /**
   * Delete a project and resolve with what the open project should become,
   * or null if nothing about it should change — the delete refused, or it
   * removed a project other than the active one. A non-null result must be
   * adopted (switch to it); null must not trigger a `replaceDocument` call.
   */
  deleteProject(id: string): Promise<{ activeId: string; doc: SloydDocument } | null>;
  /**
   * Call `onChange` when ANOTHER tab writes or removes this project (X2); a tab's own writes never call it. Returns
   * the unsubscribe. Never throws.
   */
  watchProject(id: string, onChange: () => void): () => void;
  /** Record which project is open, so the next boot returns to it. */
  setActiveProject(id: string): Promise<void>;
  /** "Save as" — writes the project out. May prompt the user. */
  exportProject(doc: SloydDocument): Promise<void>;
  /** The open project's id as the library index records it, or '' (none, or no index). For the error screen (code review R7). */
  activeProjectId(): string;
  /** Offer a stored project's text for download EXACTLY as stored, never parsed — the way out for a project that will not
   *  open or draw (code review R7, D3). False when there is nothing stored under `id`. */
  exportRawProject(id: string): Promise<boolean>;
  /** Offer a PNG for download as `<name>.png`. Rejects if triggering the download throws. */
  exportImage(name: string, png: Blob): Promise<void>;
  /** "Open" — prompts and resolves with the chosen project. Rejects on cancel. */
  importProject(): Promise<SloydDocument>;
  /** Recently opened projects. Returns [] where unsupported. */
  listRecent(): Promise<RecentEntry[]>;
  /** The LLM settings, or null when none are set or the stored value is unusable. Never throws. */
  getLlmSettings(): Promise<LlmSettings | null>;
  /**
   * Store the LLM settings; false if the write failed. Deliberately does NOT
   * move `available`, which reports PROJECT persistence — a settings write
   * failing says nothing about whether autosave works.
   */
  setLlmSettings(settings: LlmSettings): Promise<boolean>;
  /** Forget the key. */
  clearLlmSettings(): Promise<void>;
  /**
   * The browser-level shop settings (lumber yield and cost spec §2). Never throws. Absent → defaults;
   * unreadable, another layout or an invalid entry → defaults for what failed and `readFailed: true`. A damaged rough-sizes
   * table alone → the standard table and `surfacingReadFailed: true`, `readFailed` false (fu 1050 (b)). A malformed currency
   * alone → US dollars and `currencyReadFailed: true` (fu 270).
   * Reading NEVER writes: a value a newer build stored must survive a rollback.
   */
  getShopSettings(): Promise<{ settings: ShopSettings; readFailed: boolean; surfacingReadFailed: boolean; currencyReadFailed: boolean }>;
  /** Store the shop settings. False, changing nothing, when storage is unavailable or the write fails. */
  setShopSettings(settings: ShopSettings): Promise<boolean>;
  /** The browser's custom-material library (custom materials spec §2.4). Never throws; reading never writes.
   *  `readFailed`: a stored value exists but is unusable or newer — callers must not save over it. */
  getMaterialLibrary(): Promise<{ materials: CustomMaterial[]; readFailed: boolean }>;
  /** Resolves false when the write failed. */
  setMaterialLibrary(materials: CustomMaterial[]): Promise<boolean>;
  /** The browser's hardware library (fu 405; no marked types). Never throws; reading never writes.
   *  `readFailed`: a stored value exists but is unusable or newer: callers must not save over it. */
  getHardwareLibrary(): Promise<{ types: HardwareType[]; readFailed: boolean }>;
  /** Resolves false when the write failed. */
  setHardwareLibrary(types: HardwareType[]): Promise<boolean>;
  /** The browser's remembered joint-hardware prices (fu 1032): each type carries exactly one marker. Never throws; reading never writes.
   *  `readFailed`: a stored value exists but is unusable or newer: callers must not save over it. */
  getJointHardware(): Promise<{ types: HardwareType[]; readFailed: boolean }>;
  /** Resolves false when the write failed. */
  setJointHardware(types: HardwareType[]): Promise<boolean>;
  /** The browser's band-type library (fu 399; never the built-in). Never throws; reading never writes.
   *  `readFailed`: a stored value exists but is unusable or newer: callers must not save over it. */
  getBandLibrary(): Promise<{ types: BandType[]; readFailed: boolean }>;
  /** Resolves false when the write failed. */
  setBandLibrary(types: BandType[]): Promise<boolean>;
  /** Call `onChange` when ANOTHER tab changes a settings store (a `storage` event for that store's key; `clear()` reports all five,
   *  in `SettingsStore` order). Returns the unsubscribe. */
  watchSettings(onChange: (store: SettingsStore) => void): () => void;
  /** The face-frame biscuit sizes this shop can cut, which Auto may use (fu 860), larger first; none when nothing usable is stored.
   *  Never throws. */
  getSmallBiscuits(): Promise<BiscuitSize[]>;
  /** False, changing nothing, when storage is unavailable or the write fails. */
  setSmallBiscuits(sizes: readonly BiscuitSize[]): Promise<boolean>;
  /** The label sheet's last chosen sticker stock, as its id (fu 529), or null when none is stored or the stored value is unusable.
   *  Never throws; reading never writes. The caller judges the id against the stocks it knows (a newer build's reads as none). */
  getLabelStock(): Promise<string | null>;
  /** Remember the chosen stock's id. False, changing nothing, when storage is unavailable or the write fails. A typed stock is kept. */
  setLabelStock(id: string): Promise<boolean>;
  /** The typed label stock (fu 528), in inches, or null when none is stored or it is malformed. Shape only: the caller judges its
   *  fit (`customFault`). Never throws; reading never writes. */
  getCustomLabelStock(): Promise<CustomGeometry | null>;
  /** Remember the typed stock, keeping the chosen id. False, changing nothing, when storage is unavailable or the write fails. */
  setCustomLabelStock(g: CustomGeometry): Promise<boolean>;
}
