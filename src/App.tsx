import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Viewport } from './viewport/Viewport';
import type { ViewportHandle } from './viewport/Viewport';
import { Toolbar } from './panels/Toolbar';
import { ViewportControls } from './panels/ViewportControls';
import { PartsList } from './panels/PartsList';
import { Properties } from './panels/Properties';
import { GuidesFooter } from './panels/GuidesFooter';
import { ViewsFooter } from './panels/ViewsFooter';
import { viewCapturer, type ViewCapture } from './panels/captureViews';
import { DimensionsFooter } from './panels/DimensionsFooter';
import { CapRefusedBanner, ChangedElsewhereBanner, FileMenu, SaveFailedBanner, SaveIndicator, StorageBanner } from './panels/FileMenu';
import { importRefused, switchRefused } from './panels/saveText';
import type { FileMenuHandle } from './panels/FileMenu';
import { CutList } from './panels/CutList';
import { PlansSheet } from './panels/PlansSheet';
import { LabelsSheet } from './panels/LabelsSheet';
import { TapeReadout } from './panels/TapeReadout';
import { GenerateDialog } from './panels/GenerateDialog';
import { SettingsDialog } from './panels/SettingsDialog';
import { MaterialsDialog, type FreshStores } from './panels/MaterialsDialog';
import { hardwareLinkedBy, hardwareUsedBy } from './document/hardware';
import { withRememberedBuiltIn } from './document/bandModel';
import { defaultShop, type ShopSettings } from './document/purchase';
import { useGenerations } from './useGenerations';
import { useJoinery } from './useJoinery';
import { JoineryDialog } from './panels/JoineryDialog';
import { joineryEstimateUsd, refineEstimateUsd } from './generate/run';
import { refineDialogInfo } from './generate/refine';
import type { RefineSettings } from './generate/refine';
import { useRefine } from './useRefine';
import { useRepair } from './useRepair';
import { repairDocument } from './generate/joints/repair';
import type { RepairCheck } from './generate/joints/repair';
import { RepairNotice } from './panels/RepairNotice';
import { RefineDialog } from './panels/RefineDialog';
import { findSites, siteLabel } from './generate/joints/sites';
import { AnthropicClient, checkAnthropicKey, isOfferedModel } from './llm/anthropic';
import type { LlmSettings } from './storage/types';
import type { DuplicateFailure } from './panels/ProjectMenu';
import { canBeginLength } from './units/length';
import { tapeAxisFromKey, tapeLineFor, createDocument, DocumentError, flatDocument } from './document/document';
import { blurBeforeCanvasPress, keepsKey } from './textEntry';
import type { SloydDocument } from './document/document';
import { MATERIALS, isSheetGood, type BandType, type CustomMaterial, type HardwareType, type MaterialKind } from './document/types';
import { worldParts } from './document/tree';
import { joineryRefusal as decideJoineryRefusal } from './generate/joints/tapers';
import { FEATURE_CHECK_FAILED } from './generate/joints/featureZones';
import { narrowSites } from './generate/joints/alreadyJoined';
import { storage } from './storage';
import { keepTapeAngle, keepTapeDimension, useStore } from './store/store';

/** How soon a failed autosave is tried again (review L2, D2). Every edit also tries again, after the usual debounce. */
const AUTOSAVE_RETRY_MS = 5000;

/** A stable empty list for the Add menus while the hardware library is unread or unreadable. */
const NO_HARDWARE_LIBRARY: HardwareType[] = [];
/** The same for the Banding menus while the band library is unread or unreadable (fu 399). */
const NO_BAND_LIBRARY: BandType[] = [];

export default function App() {
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const doc = useStore((s) => s.doc);
  const exploded = useStore((s) => s.explode > 0);
  const replaceDocument = useStore((s) => s.replaceDocument);
  const capRefused = useStore((s) => s.capRefused);
  const dismissCapRefused = useStore((s) => s.dismissCapRefused);
  const deleteBoards = useStore((s) => s.deleteBoards);
  const [saving, setSaving] = useState(false);
  const [available, setAvailable] = useState(true);
  const [orthographic, setOrthographic] = useState(false);
  const viewportRef = useRef<ViewportHandle | null>(null);
  // Save image (standard-views spec §3): the clean frame from the viewport, out through the storage seam.
  const saveImage = useCallback(async () => {
    // The name of the project on screen when the button was pressed, not after the frame.
    const name = useStore.getState().doc.name;
    const png = await (viewportRef.current?.capture() ?? Promise.resolve(null));
    if (!png) throw new Error('The viewport gave no image.');
    await storage.exportImage(name, png);
  }, []);
  // Go to a saved view (saved views spec §4–§5): the store applies explode, section and hidden; the camera is
  // the viewport's. A view in the other projection switches it FIRST — the viewport holds the pose until the new
  // camera's controls exist and applies it instead of that swap's re-frame.
  // Views out (fu 541, spec C1): the ONE capture loop, shared by the Views footer's Save images and the Plans sheet. The
  // projection is read through a ref (current across the loop's awaits); the setter writes the ref at once too.
  const orthoRef = useRef(orthographic);
  useEffect(() => { orthoRef.current = orthographic; }, [orthographic]);
  const capturer = useMemo(() => viewCapturer({
    store: () => useStore.getState(),
    viewport: () => viewportRef.current,
    ortho: () => orthoRef.current,
    setOrtho: (o) => { orthoRef.current = o; setOrthographic(o); },
  }), []);
  // While the loop runs the shell is inert and shortcuts are off (`modalOpen`), so nothing edits under it.
  const [capturing, setCapturing] = useState(false);
  const capturingRef = useRef(false);
  const captureViews = useCallback(async (): Promise<ViewCapture[]> => {
    if (capturingRef.current) return [];
    capturingRef.current = true;
    setCapturing(true);
    try { return await capturer(); } finally { capturingRef.current = false; setCapturing(false); }
  }, [capturer]);
  // Save images (spec C2): one PNG per saved view, `<project> — <view>`, through the storage seam, in list order.
  const saveViewImages = useCallback(async () => {
    // The shell goes inert for the loop: focus comes back to the button that started it (App's modalOpen-keyed return).
    opener.current = document.activeElement as HTMLElement | null;
    const name = useStore.getState().doc.name;
    const shots = await captureViews();
    for (const c of shots) await storage.exportImage(`${name} — ${c.name}`, c.png);
  }, [captureViews]);
  const goToSavedView = useCallback((id: string) => {
    const v = useStore.getState().goToView(id);
    if (!v) return;
    if (v.camera.ortho !== orthographic) setOrthographic(v.camera.ortho);
    viewportRef.current?.goToCamera(v.camera);
  }, [orthographic]);
  // View state, deliberately not part of the document: whether the grid and
  // the origin axes are drawn is a property of how you're looking at a
  // project, not of the project, so neither saves nor lands on the undo stack.
  // They are two independent flags because they answer different questions —
  // "how big is this" and "where is the origin".
  const [showGrid, setShowGrid] = useState(true);
  const [showAxes, setShowAxes] = useState(true);
  const [showGuides, setShowGuides] = useState(true);
  // The selection's live overall sizes (fu 258): view state, like the three above.
  const [showSizes, setShowSizes] = useState(true);
  // Also view state, and also deliberately outside the document and the undo
  // stack: the cut list is a way of looking at a project, not part of one.
  const [cutListOpen, setCutListOpen] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);
  // The Labels sheet (part labels spec §4.1): opened from the cut list IN ITS PLACE, and closing it reopens the cut list.
  const [labelsOpen, setLabelsOpen] = useState(false);
  // Which dialog is open. View state like `cutListOpen`, and it joins that
  // flag as a reason the shell is inert and every window shortcut is
  // suspended (invariant 27). Not because of typing in the description —
  // isTextEntry already covers text fields — but because the dialog's sheet
  // and buttons hold focus too, and `inert` cannot reach a window listener:
  // `m`, Backspace or Ctrl+Z pressed there would arm Move, delete the
  // selected board, or undo, behind the dialog.
  const [dialog, setDialog] = useState<'generate' | 'settings' | 'joinery' | 'refine' | 'prices' | null>(null);
  // Joinery reads the FLAT design (assemblies spec §10): the tree document's own
  // `boards` hold only the root parts, so a grouped design would show no sites.
  const joineryFlat = useMemo(() => {
    if (dialog !== 'joinery') return null;
    const flat = flatDocument(doc);
    // Features rule out joint kinds per site (joinery-features spec §3). The trials live HERE, behind the dialog gate, so
    // none runs while the dialog is closed and a drag frame never pays for them. `found` is what the refusal reads.
    const found = findSites(flat);
    // The refusal is decided FIRST, from the un-narrowed sites, in runJoinery's own order: a refused project never pays
    // for (or risks) the trials.
    const refusal = decideJoineryRefusal('joinery', doc, flat, found);
    if (refusal) return { flat, found, sites: found, loose: [], biscuited: [], usesLoose: false, refusal };
    try {
      // THE narrowing runJoinery uses (fu 905 D4, fu 970 D4): a contact already joined with a loose tenon or with face biscuits
      // is fixed as butt and not priced.
      const { sites, loose, biscuited, usesLoose } = narrowSites(doc, flat, found);
      return { flat, found, sites, loose, biscuited, usesLoose, refusal: null };
    } catch (e) {
      // A latent recipe throw must not blank the app (fu 244). The dialog is REFUSED: it must never run with
      // un-narrowed sites, which would cut into a feature.
      console.error('Sloyd: checking features against joints threw', e);
      return { flat, found, sites: found, loose: [], biscuited: [], usesLoose: false, refusal: FEATURE_CHECK_FAILED };
    }
  }, [dialog, doc]);
  const joinerySites = useMemo(() => (joineryFlat ? joineryFlat.sites.map((s) => siteLabel(s, joineryFlat.flat)) : []), [joineryFlat]);
  // THE joinery refusal (AI-tapers spec §4.2) — the same decider runJoinery calls, decided in the memo above.
  const joineryRefusal = useMemo(() => (joineryFlat ? joineryFlat.refusal : null), [joineryFlat]);
  const joineryRepair = useMemo(() => (dialog === 'joinery' ? repairDocument(doc) : null), [dialog, doc]);
  // THE ONE FLAG every "something covers the app" consumer reads — the inert
  // shell, the keydown effect, `shortcutsSuspended`, the focus restore. One
  // derived value rather than `cutListOpen || plansOpen || dialog !== null` spelled out at
  // each site, so a third modal joins in one place and no consumer can be
  // left reading only the old flag.
  const modalOpen = cutListOpen || plansOpen || labelsOpen || dialog !== null || capturing;
  const [llmSettings, setLlmSettingsState] = useState<LlmSettings | null>(null);
  // THE ONE gate on a stored model (G4, R16): one Settings no longer offers is never sent — no run starts and no estimate is
  // shown until a model is chosen there. Settings itself still reads `llmSettings`, to say what was saved.
  const llmReady = llmSettings && isOfferedModel(llmSettings.model) ? llmSettings : null;
  const llmSetupLabel = llmSettings && !llmReady ? 'Choose a model in Settings' : undefined;
  // Over the NARROWED sites, so only the sites still sent to Claude are counted; null when every one is left butt.
  const joineryEstimate = useMemo(
    () => (llmReady && joineryFlat && !joineryRefusal
      ? joineryEstimateUsd(new AnthropicClient(llmReady.apiKey, llmReady.model), doc, joineryFlat.sites, [...joineryFlat.loose, ...joineryFlat.biscuited], joineryFlat.usesLoose) : null),
    [llmReady, joineryFlat, joineryRefusal, doc],
  );
  // The browser-level lumber and price settings (lumber yield and cost spec §2): read once, replaced on a
  // successful save. Not document state — never on the undo stack, never exported with a project.
  const [shop, setShop] = useState<ShopSettings>(defaultShop);
  const [shopReadFailed, setShopReadFailed] = useState(false);
  // fu 1050 (b): only the rough-sizes table was damaged (the standard is showing); the prices were read.
  const [surfacingReadFailed, setSurfacingReadFailed] = useState(false);
  // fu 270: only the stored currency was malformed (US dollars are showing); the prices were read.
  const [currencyReadFailed, setCurrencyReadFailed] = useState(false);
  // The browser's custom-material library (custom materials spec §4.1), read once like the prices and replaced
  // on a successful save. Opening a project never writes it.
  const [library, setLibrary] = useState<{ materials: CustomMaterial[]; readFailed: boolean }>({ materials: [], readFailed: false });
  // The browser's hardware library (hardware library spec), read once and replaced on a successful save like the one above.
  const [hardwareLibrary, setHardwareLibrary] = useState<{ types: HardwareType[]; readFailed: boolean }>({ types: [], readFailed: false });
  // The browser's band library (fu 399), read once, refreshed by another tab's write and replaced on a successful save, like the one above.
  const [bandLibrary, setBandLibrary] = useState<{ types: BandType[]; readFailed: boolean }>({ types: [], readFailed: false });
  // fu 1039: New project reads the library through a ref, so its callback never holds the first (empty) value.
  const bandLibraryRef = useRef(bandLibrary);
  useEffect(() => { bandLibraryRef.current = bandLibrary; }, [bandLibrary]);
  // The remembered joint-hardware prices (fu 1032): read once, refreshed by another tab's write, pushed to the store for `edit()`'s fill.
  const [jointHardware, setJointHardware] = useState<{ types: HardwareType[]; readFailed: boolean }>({ types: [], readFailed: false });
  useEffect(() => { useStore.getState().setRememberedHardware(jointHardware.readFailed ? [] : jointHardware.types); }, [jointHardware]);
  // "New material…" (spec §4.2): the parts that take the dialog's new material on Save. Cleared whenever the
  // dialog closes, so a later plain opening starts no new row.
  const [newMaterialFor, setNewMaterialFor] = useState<{ ids: string[]; kind: MaterialKind } | null>(null);
  const [newBandFor, setNewBandFor] = useState<'solid' | null>(null);
  const [newHardware, setNewHardware] = useState(false);
  // Generated this session and not yet opened (spec §6.3). Session-only:
  // not persisted and not in the store — a badge is a property of this
  // sitting, and nothing about it belongs on the undo stack.
  const [newIds, setNewIds] = useState<ReadonlySet<string>>(new Set());
  // How many runs the live batch started with, for the Toolbar's
  // "Generating done/total…". `useGenerations` knows how many are LIVE; the
  // total is the count the user picked, so it is held here beside the call.
  const [batchSize, setBatchSize] = useState(0);
  // The runs belong to App, not to the dialog, so closing the dialog does not
  // cancel them and reopening it shows the same rows (spec §3.4).
  //
  // NOT A FIFTH ADOPTING HANDLER (spec §3.3, invariant 32): a finished run
  // writes with `createProject(doc, { activate: false })` and nothing else —
  // no switchToken bump, no setActiveId, no replaceDocument. The only way a
  // generated project becomes the open one is the user clicking Open, which
  // goes through `openProject` like any other row. Do not "help" by adopting
  // the first finished design: three can land at unrelated moments, and each
  // would yank the user out of what they were editing.
  const generations = useGenerations({
    onCreated: (id) => setNewIds((s) => new Set(s).add(id)),
    // The same verdict-reporting rule the four switch handlers follow: a
    // failed write must reach the banner, not only the run's row.
    onStorageVerdict: () => setAvailable(storage.available),
    bandLibrary: bandLibrary.readFailed ? [] : bandLibrary.types,
  });
  // Joinery likewise never adopts (invariant 36): createProject with
  // `activate: false`, opened only through `openProject`.
  const joinery = useJoinery({
    onCreated: (id) => setNewIds((s) => new Set(s).add(id)),
    onStorageVerdict: () => setAvailable(storage.available),
  });
  // Refine likewise never adopts (invariant 36).
  const refine = useRefine({
    onCreated: (id) => setNewIds((s) => new Set(s).add(id)),
    onStorageVerdict: () => setAvailable(storage.available),
  });
  // Repair likewise never adopts (invariant 36).
  const repair = useRepair({
    onCreated: (id) => setNewIds((s) => new Set(s).add(id)),
    onStorageVerdict: () => setAvailable(storage.available),
  });
  // Closing a dialog clears a finished repair, so it does not show in the next one.
  useEffect(() => { if (dialog === null) repair.reset(); }, [dialog, repair.reset]);
  const refineInfo = useMemo(
    // ONE plainForRefine (one joint-gate run) per document; its base goes back to the estimate.
    () => (dialog === 'refine' ? refineDialogInfo(doc) : null),
    [dialog, doc],
  );
  // Stable across renders that change none of its inputs, so the dialog's memo holds (fix wave).
  const refineEstimate = useCallback(
    (s: RefineSettings) => (llmReady && refineInfo ? refineEstimateUsd(new AnthropicClient(llmReady.apiKey, llmReady.model), doc, s, refineInfo.base) : null),
    [llmReady, doc, refineInfo],
  );
  const repairNotice = (check: RepairCheck, context: 'refine' | 'joinery') => check && (
    <RepairNotice check={check} context={context} libraryAvailable={libraryAvailable} run={repair.run}
      onRepair={() => void repair.repair(useStore.getState().doc)}
      // The ONE adopting path (invariant 36): the existing openProject.
      onOpenProject={(id) => { setDialog(null); void openProject(id); }} />
  );
  useEffect(() => {
    void storage.getLlmSettings().then(setLlmSettingsState);
    void storage.getShopSettings().then(({ settings, readFailed, surfacingReadFailed: tableFailed, currencyReadFailed: codeFailed }) => {
      setShop(settings);
      setShopReadFailed(readFailed);
      setSurfacingReadFailed(tableFailed);
      setCurrencyReadFailed(codeFailed);
    });
    void storage.getMaterialLibrary().then(setLibrary);
    void storage.getHardwareLibrary().then(setHardwareLibrary);
    void storage.getBandLibrary().then(setBandLibrary);
    void storage.getJointHardware().then(setJointHardware);
  }, []);
  // fu 1033: another tab changed a settings store; re-read it into state. (An open Materials & prices keeps its rows; its Save re-reads.)
  useEffect(() => storage.watchSettings((which) => {
    if (which === 'materials') void storage.getMaterialLibrary().then(setLibrary);
    else if (which === 'hardware') void storage.getHardwareLibrary().then(setHardwareLibrary);
    else if (which === 'shop') {
      void storage.getShopSettings().then(({ settings, readFailed, surfacingReadFailed: tableFailed, currencyReadFailed: codeFailed }) => {
        setShop(settings);
        setShopReadFailed(readFailed);
        setSurfacingReadFailed(tableFailed);
        setCurrencyReadFailed(codeFailed);
      });
    }
    else if (which === 'joint') void storage.getJointHardware().then(setJointHardware);
    else if (which === 'bands') void storage.getBandLibrary().then(setBandLibrary);
  }), []);
  // Where focus was when the sheet or a dialog opened, so closing it puts
  // focus back. Captured HERE, in each opener, rather than in CutList's or a
  // dialog's mount effect: `inert` on the shell
  // blurs whatever was focused behind the scrim, so by the time the modal
  // mounts the opener is already gone from `document.activeElement`.
  const opener = useRef<HTMLElement | null>(null);
  // The prices dialog can open ABOVE the cut list, where `modalOpen` stays true throughout, so the
  // modalOpen-keyed focus return below never fires for it. It gets its own return trip.
  const pricesOpener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (dialog !== null || !pricesOpener.current) return;
    const back = pricesOpener.current;
    pricesOpener.current = null;
    back.focus();
  }, [dialog]);
  const restored = useRef(false);
  const [activeId, setActiveId] = useState('');
  // False when adoption failed (spec §2.2). The session runs the legacy
  // single-slot path and the caret is not rendered — a failed adoption must
  // degrade to TODAY'S APP, not to an empty one or to a menu that lies.
  const [libraryAvailable, setLibraryAvailable] = useState(false);

  // What storage holds for the open project: the document last LOADED into it or last WRITTEN to it (review D1). The
  // autosave effect writes only when the screen differs from this, so a load is never a save — no rewrite at the
  // current schema, no `savedAt` bump, nothing a newer loader dropped persisted — and an undo back to what storage
  // already holds writes nothing. It is "last written", not "last loaded": edit, write, then undo back to the loaded
  // object, and storage holds the edit, so that undo IS written. Set by `adoptProject` and by the write thunk below on
  // success, never anywhere else.
  const committed = useRef<{ id: string; doc: SloydDocument } | null>(null);
  // The open project's last write FAILED and is being retried (review L2, D2). Per open project and owned here: the
  // adapter's `available` is one flag for the last write of any kind, which a later small write (a duplicate, a
  // Generate run landing, `setActiveProject`) sets true again over a project that was never saved.
  const [writeFailed, setWriteFailed] = useState(false);
  // Another tab wrote or removed the open project (review X2). This tab stops saving it — no merge — until the project
  // is opened again, which loads the other tab's version.
  const [changedElsewhere, setChangedElsewhere] = useState(false);

  // Restore once on mount, before any autosave can overwrite it.
  //
  // An edit that lands while the restore is in flight (a slower backend than localStorage) WINS, and becomes a NEW
  // project: it is never written into the stored project's slot (review L5, D1). If that create fails, `activeId`
  // stays '' and nothing saves — the banner says so — rather than the scratch landing on a real project.
  //
  // `cancelled` stops a stale continuation from StrictMode's double-invoke firing after its effect was cleaned up.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const before = useStore.getState().doc;
      try {
        const { activeId: id, doc: saved, libraryAvailable: libraryOk } = await storage.openLibrary();
        if (cancelled) return;
        setLibraryAvailable(libraryOk);
        const current = useStore.getState().doc;
        if (current !== before) {
          if (libraryOk) {
            const newId = await storage.createProject(current, { activate: false });
            if (cancelled) return;
            if (newId) {
              committed.current = { id: newId, doc: current };
              // Before `setActiveId`, not in `finally`: the await below can let React run the autosave effect for
              // the new id, and an effect that still read "not restored" would never run again.
              restored.current = true;
              // `activeId` changes here with no `doc` change; if the user edited again while the create was out,
              // `doc` differs from `committed`, and this is the change that arms the autosave (inv 29's dep entry).
              setActiveId(newId);
              await storage.setActiveProject(newId);
            }
          }
          if (!cancelled) setAvailable(storage.available);
          return;
        }
        if (libraryOk) committed.current = { id, doc: saved };
        setActiveId(id);
        replaceDocument(saved);
        setAvailable(storage.available);
      } catch {
        // openLibrary never throws by contract; this is for anything after it. `activeId` stays '' (autosave off).
        if (!cancelled) setAvailable(storage.available);
      } finally {
        if (!cancelled) restored.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [replaceDocument]);

  // Debounced autosave on every document change.
  //
  // The SWITCH RACE is closed by `activeId` being passed as an EXPLICIT ARGUMENT captured in the same closure as
  // `doc`, never read back off adapter state, plus `doc` changing on every switch, so this effect's cleanup clears
  // the outgoing project's timer before the incoming one's arms (the race test in App.test.tsx). `activeId` is a
  // dependency in its own right: the mid-restore path above changes it without changing `doc`.
  //
  // THE PENDING WRITE, held as ONE record: the timer, and a THUNK that closes over the id and the document it was
  // armed for. PROHIBITION: do not split the pair into separate refs, and do not read `activeId` back off state
  // inside the flush. Every flush path writes a MATCHED pair, whichever record it reads; two refs can be updated one
  // render apart, and the failure is A's document landing in B's slot, silently (follow-up 158: with no `doc` on the
  // record, the mismatched line does not compile).
  const pending = useRef<{ write: () => Promise<boolean>; timer: ReturnType<typeof setTimeout> } | null>(null);

  /**
   * Write the pending autosave NOW, if there is one, and resolve whether storage now holds the open project (true
   * when nothing was pending). Called by the debounce timer, by `pagehide`, and by every handler about to switch the
   * open project — the effect's cleanup would otherwise cancel the outgoing project's last <=600 ms of edits.
   *
   * A FAILED write is kept and retried (review L2, D2): the record stays, with a retry timer, and the caller is told,
   * so a switch can stay on the project rather than discard its edits under "Saved locally".
   *
   * `p.write()` is called BEFORE any await: on this adapter the write is then synchronous, which is what lets a
   * `pagehide` flush land before the page goes (review X1).
   */
  const flushAutoSave = useCallback(async (): Promise<boolean> => {
    const p = pending.current;
    if (!p) return true;
    clearTimeout(p.timer);
    const ok = await p.write();
    setAvailable(storage.available);
    // Replaced (a newer edit) or dropped (the project went) while the write was out: that record reports itself.
    if (pending.current !== p) return ok;
    if (ok) {
      pending.current = null;
      setSaving(false);
    } else {
      pending.current = { write: p.write, timer: setTimeout(() => void flushAutoSave(), AUTOSAVE_RETRY_MS) };
    }
    setWriteFailed(!ok);
    return ok;
  }, []);

  useEffect(() => {
    if (!restored.current || !activeId || changedElsewhere) return;
    const c = committed.current;
    if (c && c.id === activeId && c.doc === doc) {
      // Storage already holds what is on screen (D1): a load, or an undo back to the last write. Nothing to write,
      // and any older pending write is moot.
      if (pending.current) clearTimeout(pending.current.timer);
      pending.current = null;
      setSaving(false);
      setWriteFailed(false);
      return;
    }
    setSaving(true);
    const timer = setTimeout(() => {
      void flushAutoSave();
    }, 600);
    // THE CAPTURE POINT: the one scope holding a matched (id, document) pair, because the effect reran for exactly
    // these two values. On success the pair becomes what storage holds.
    const write = async () => {
      const ok = await storage.autoSave(activeId, doc);
      if (ok) committed.current = { id: activeId, doc };
      return ok;
    };
    // A rerun supersedes the record: the newer document for the same project, or — on a switch — a record whose
    // outgoing pair the handler already flushed. A kept failure's retry timer goes with the record it belonged to.
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { write, timer };
    return () => clearTimeout(timer);
  }, [doc, activeId, flushAutoSave, changedElsewhere]);

  /** Drop the pending write without writing it: its project changed in another tab. */
  const discardPending = useCallback(() => {
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = null;
    setSaving(false);
  }, []);

  // X1: closing the tab, or the page going to the background (where a mobile browser may kill it unannounced), writes
  // the pending edit at once. Not a shortcut, so inv 27's modal flag does not apply.
  useEffect(() => {
    const flush = () => { void flushAutoSave(); };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [flushAutoSave]);

  // X2: another tab wrote or removed the open project. Stop saving it from here; no merge.
  useEffect(() => {
    if (!activeId) return;
    return storage.watchProject(activeId, () => {
      discardPending();
      setChangedElsewhere(true);
    });
  }, [activeId, discardPending]);

  /** Make `id` the open project with `doc` as what storage holds for it. Every adopting handler goes through here. */
  const adoptProject = useCallback((id: string, doc: SloydDocument) => {
    committed.current = { id, doc };
    setWriteFailed(false);
    setChangedElsewhere(false);
    setActiveId(id);
    replaceDocument(doc);
  }, [replaceDocument]);

  // Switching IS a replaceDocument call (invariant 24, spec §3.1): a fresh
  // action would have to re-derive every held-point clearing rule, and a
  // wholesale rewrite of doc.boards is exactly what that invariant names.
  //
  // Every switch handler FLUSHES first: the pending write is for the project
  // being left, and the effect's cleanup would otherwise throw it away. A flush
  // that FAILS blocks the switch (review L2, D2): the user stays on the project,
  // its edits kept and retried, the banner up. The token is bumped BEFORE the
  // flush, so a blocked switch never declines a later click — that one flushes
  // again, and wins if the write now lands (invariant 32).
  //
  // ONE SHARED IN-FLIGHT TOKEN for every handler that adopts a new active
  // project, and the rule it enforces is one sentence: THE LAST HANDLER TO
  // START OWNS THE OUTCOME. Each bumps the token on entry and re-reads it
  // after its awaits; a handler that finds the token moved abandons its
  // adoption and persists nothing.
  //
  // All four are async-before-mutation, so two can be in flight at once —
  // click a row, then reopen the caret and pick another, or pick New while
  // the first load is still out. No wrong-slot WRITE is possible (every write
  // is a matched pair, invariant 29), so the casualty is narrower and quieter:
  // the persisted active id ends on the project the user did not finish on,
  // and the next boot opens it (follow-up 157).
  //
  // This REPLACES `openProject`'s earlier boolean re-entry guard, which
  // declined the second click. A decline cannot be right here: it ends the
  // session on the row the user did NOT click last. Four separate guards
  // would each have had to re-derive that, so there is one token.
  //
  // The bump sits BEFORE the `id === activeId` early return on purpose, so
  // "last click wins" holds uniformly: clicking the already-open row while a
  // switch to another project is out means "stay here", and cancels it.
  const switchToken = useRef(0);
  // Resolves null when the project opened (or the click was superseded or a no-op), else why it cannot be opened (fu 35).
  const openProject = useCallback(async (id: string): Promise<string | null> => {
    const token = ++switchToken.current;
    // The open row is a no-op — unless another tab changed it (X2), when opening it again loads that version.
    if (id === activeId && !changedElsewhere) return null;
    if (!(await flushAutoSave())) return token === switchToken.current ? switchRefused(useStore.getState().doc.name) : null;
    const next = await storage.loadProject(id);
    if (token !== switchToken.current) return null;
    if (!next) {
      // Only on failure, a second read for the reason: the switch path keeps `loadProject`, which the race tests hang.
      const r = await storage.readProject(id);
      return 'error' in r ? r.error : null;
    }
    // Opening a project is what "not yet opened" ends, by whatever route —
    // the dialog's Open, or the project menu's row. Here rather than in the
    // dialog's handler so the menu route clears it too. Returns the SAME set
    // when there is nothing to clear, so an ordinary switch re-renders
    // nothing on its account.
    setNewIds((s) => {
      if (!s.has(id)) return s;
      const n = new Set(s);
      n.delete(id);
      return n;
    });
    adoptProject(id, next);
    await storage.setActiveProject(id);
    // BELOW the token check, unlike the other three handlers, and for the
    // reason 158's limit states rather than by drift: `loadProject` moves no
    // verdict — a missing or unreadable project returns null while the store
    // goes on working — so the only verdict this handler has to report is
    // `setActiveProject`'s, and that call only happens when it wins. Reporting
    // above the check would report nothing.
    setAvailable(storage.available);
    return null;
  }, [activeId, changedElsewhere, adoptProject, flushAutoSave]);

  // Creates a fresh project, makes it the active one, and swaps the document
  // in — the same replaceDocument-based shape as openProject and for the same
  // reason (invariant 24, spec §3.1): a wholesale swap of what "the document"
  // means belongs on that path, not on a bespoke action that would have to
  // re-derive every held-point clearing rule undo/redo/openProject already
  // gets for free.
  //
  // `createProject` returns `string | null` — null means the write failed and
  // nothing was persisted (storage/types.ts). Nothing here is adopted in that
  // case: no activeId change, no replaceDocument, so the session stays
  // exactly where it was rather than switching to a project that does not
  // exist on disk.
  //
  // ONE RULE FOR ALL FOUR HANDLERS, WITH ONE KNOWN LIMIT: every one of them
  // reports the storage layer's verdict by calling
  // `setAvailable(storage.available)` when it finishes, success or failure.
  // Without it a refused delete or a failed create is invisible until some
  // later autosave happens to move the flag — the user acts, nothing happens,
  // and nothing says why.
  //
  // THE LIMIT, stated because this comment claimed a rule it did not have
  // (follow-up 158): `onDuplicateProject` can report a stale `true`. A
  // missing or unreadable source returns null through `loadProject`, which
  // deliberately moves nothing — the store is working, one project is gone —
  // so `storage.available` is still whatever it last was. Flipping it false
  // there would make the banner say persistence is broken when it is not,
  // which browser.ts rules against for the same reason it does at its own
  // `_available` sites. That limit STILL HOLDS and is still right; what
  // changed (follow-up 159) is that the banner is no longer the only place
  // a duplicate could have reported itself, so the limit costs nothing.
  // `onDuplicateProject` now returns WHY it failed and ProjectMenu prints it
  // on the failing row — the same reasoning that gives `importIntoLibrary`
  // its throw, applied to the one handler that had nowhere to put a verdict.
  //
  // `importIntoLibrary` ADDITIONALLY throws, and that is not an
  // inconsistency: it is the only one of the four invoked from a flow that
  // already owns a visible error surface at the point of action (FileMenu's,
  // where a corrupt file reports itself). The banner is easy to miss right
  // after a deliberate action; the other three have nowhere else to put it.
  //
  // `{ activate: false }` plus an explicit `setActiveProject` AFTER the token
  // check, rather than letting `createProject` activate what it writes. This
  // is browser.ts's own ruling applied to its next caller: an implicit
  // activate leaves the trap armed, and here the trap is real — a superseded
  // handler that had already let the adapter move the index's `activeId`
  // would leave the persisted project pointing at a document the user is not
  // looking at, which is the very thing the token exists to prevent. Moving
  // the persisted id and adopting it are now one step, on one side of the
  // check.
  const onNewProject = useCallback(async () => {
    // fu 1039: an untouched built-in tape takes the remembered one (never when the band library could not be read).
    const bands = bandLibraryRef.current;
    const next = withRememberedBuiltIn(createDocument('Untitled'), bands.readFailed ? [] : bands.types);
    const token = ++switchToken.current;
    // A failed flush leaves the user where they are; the banner already says why.
    if (!(await flushAutoSave())) return;
    const id = await storage.createProject(next, { activate: false });
    setAvailable(storage.available);
    if (!id || token !== switchToken.current) return;
    adoptProject(id, next);
    await storage.setActiveProject(id);
  }, [adoptProject, flushAutoSave]);

  // Duplicate does NOT switch: you asked for a copy, not to leave what you
  // were doing. The new row appears in the list on the menu's own refresh.
  // It still flushes — the copy is taken from what is STORED, so an unwritten
  // edit would be missing from a duplicate of the project you are looking at.
  // The cause is READ OFF `storage.available` rather than plumbed out of the
  // adapter, and that is exact rather than convenient: `duplicateProject`
  // returns null for two reasons, and they are told apart by precisely this
  // flag. A source it could not load moves nothing, so the store is still
  // available; a write it could not commit sets `_available = false` on its
  // way out.
  //
  // **`storage.available`, NOT the `available` React state** — that is the
  // load-bearing half, and it was pinned by mutation rather than argued.
  // `available` is a render behind and `setAvailable` does not update it
  // synchronously, so reading it here reports the PREVIOUS attempt's verdict:
  // swapping the two turns the write-failure case red. What is NOT
  // load-bearing, despite looking like it: the position relative to
  // `setAvailable`. That call sets React state and mutates nothing on the
  // adapter, so hoisting the read above it changes no behaviour and no test —
  // checked, so that a later reader does not preserve an ordering that means
  // nothing while feeling protected by it.
  const onDuplicateProject = useCallback(async (id: string): Promise<DuplicateFailure | null> => {
    // A copy taken from storage would be missing the open project's unsaved edits.
    if (!(await flushAutoSave())) return { kind: 'unsaved', name: useStore.getState().doc.name };
    const copyId = await storage.duplicateProject(id);
    setAvailable(storage.available);
    if (copyId) return null;
    return storage.available ? 'source-missing' : 'write-failed';
  }, [flushAutoSave]);

  // `deleteProject` resolves `{ activeId, doc } | null`, where null means
  // there is nothing to adopt — covering THREE cases: a refused delete
  // (unusable index), a successful delete of a project that was not the
  // active one, and a last-project delete whose replacement could not be
  // written (browser.ts states the list). The adapter has already
  // made that decision; re-deriving it here with an `id === activeId` check
  // would risk replacing a document that did not need replacing, dropping
  // unsaved edits.
  //
  // The flush covers a BACKGROUND delete: the open project keeps its
  // document, and its pending write must not be cancelled by the rerender the
  // delete causes. Deleting the open project flushes into a key that is about
  // to be removed, which is harmless.
  //
  // Unlike the other three, a FAILED flush does not block a delete (review
  // D2): at quota, deleting a project is how the user frees room. A background
  // delete then retries the kept write at once. Deleting the open project
  // adopts its replacement, whose committed document drops the kept write in
  // the autosave effect, so no stale retry reaches the deleted id.
  //
  // `null` also covers a third case nobody enumerated at first — the open
  // project was destroyed and its replacement could not be written — where
  // `activeId` below goes on naming a project that no longer exists. That is
  // deliberately NOT patched up here: `storage.autoSave` refuses an id the
  // index does not name (see its comment), so `available` reports it and the
  // banner tells the truth, at the seam, for every route into that state
  // including one caused by another tab.
  //
  // The token check covers the ADOPTION only, and that is the honest limit:
  // `deleteProject`'s own move of the index `activeId` is intrinsic — the
  // project is gone and the adapter must name a replacement — so it cannot be
  // deferred to the far side of the check the way the other three handlers'
  // `setActiveProject` calls are (invariant 32).
  //
  // Follow-up 160 filed that as a residue and it is CLOSED, by neither the
  // remedy it named nor a change here. Two facts closed it. The named remedy —
  // `deleteProject` taking the caller's intended active id — cannot work: this
  // handler captures `activeId` BEFORE its awaits, so on the only path that
  // matters the captured value names the project being deleted, and writing it
  // would leave the index naming something that no longer exists. And the
  // residue is unreachable here anyway, because every index write in
  // `deleteProject` lands in the same synchronous run as its index read (a
  // prohibition and two tests now hold that), so a later-started switch's own
  // write is always the last one. An adapter with genuinely async I/O owes
  // atomic read-modify-write on the index — which every index writer needs,
  // not just this one.
  const onDeleteProject = useCallback(async (id: string) => {
    const token = ++switchToken.current;
    await flushAutoSave();
    const next = await storage.deleteProject(id);
    setAvailable(storage.available);
    if (next && token === switchToken.current) {
      adoptProject(next.activeId, next.doc);
      return;
    }
    if (pending.current) await flushAutoSave();
  }, [adoptProject, flushAutoSave]);

  // The trigger for Import now lives in ProjectMenu; the flow itself and its
  // error surface stay owned by FileMenu (see fileMenuRef below). This is
  // what App hands FileMenu as `onImported`: given a document the user just
  // picked off disk, store it as a NEW library entry and switch to it — the
  // same replaceDocument-based shape as onNewProject/openProject (invariant
  // 24, spec §3.1).
  //
  // Superseding an import does NOT lose it: the project is written and listed
  // either way, and only the switch to it is abandoned. Being a file-picker
  // gesture it is the least likely of the four to be overtaken, which is why
  // the throw below stays about the write failing and says nothing about the
  // token.
  const importIntoLibrary = useCallback(async (doc: SloydDocument) => {
    const token = ++switchToken.current;
    if (!(await flushAutoSave())) {
      throw new DocumentError(importRefused(useStore.getState().doc.name));
    }
    const id = await storage.createProject(doc, { activate: false });
    // Before the throw below, not after it: the banner must not lag behind
    // the error the user is already reading.
    setAvailable(storage.available);
    if (!id) {
      // A silent no-op here would leave the user staring at whatever was on
      // screen with no sign the import they just did anything did not take
      // effect — `StorageBanner` covers the underlying `available` flip,
      // but that banner is easy to miss right after an action was taken.
      // Thrown INSIDE `importProjectIntoLibrary`'s try block (FileMenu.tsx),
      // so it surfaces exactly where the user acted, the same as a corrupt
      // file would.
      throw new DocumentError('Could not save the imported project.');
    }
    if (token !== switchToken.current) return;
    adoptProject(id, doc);
    await storage.setActiveProject(id);
  }, [adoptProject, flushAutoSave]);

  const fileMenuRef = useRef<FileMenuHandle>(null);
  const onImportProject = useCallback(() => {
    void fileMenuRef.current?.importProjectIntoLibrary();
  }, []);

  // Closing the sheet puts focus back where it was. In an effect rather than
  // in `onClose` because the shell is still `inert` when the handler runs —
  // focusing an inert element does nothing — and effects run after the commit
  // that removes the attribute. Fires on mount too, harmlessly: `opener` is
  // null until something opens the sheet.
  //
  // Keyed on `modalOpen`, not `cutListOpen`, so the dialogs get the same
  // return trip. A hop from Generate to Settings (the "Set up your API key"
  // button) keeps `modalOpen` true throughout, so this does not fire in
  // between and focus lands back on the toolbar button the user started from.
  useEffect(() => {
    if (modalOpen) return;
    const back = opener.current;
    opener.current = null;
    back?.focus();
  }, [modalOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Never steal keys from a field the user is typing in.
      if (keepsKey(e.target as HTMLElement, e)) return;

      // The cut list or a dialog covers the app, so board shortcuts must not
      // fire behind it — Delete/Backspace especially, which would silently
      // delete the selected board while the user is reading a sheet that never
      // shows a selection. Escape is handled by CutList and the dialogs
      // themselves.
      //
      // This guard exists BECAUSE the listener is on `window`: the `inert`
      // shell below makes the covered UI unfocusable and unclickable, but a
      // window listener never sees the DOM tree the event came from as a
      // reason not to fire. Every window-level shortcut in the app needs the
      // flag reaching it explicitly — which is why `Viewport` takes it as a
      // prop rather than inferring it.
      //
      // `modalOpen` rather than `cutListOpen` since the Generate and Settings
      // dialogs (spec §6.4): their sheet takes focus on mount and is not a
      // text field, so isTextEntry above does not stop `m`, Backspace or
      // Ctrl+Z pressed there. Both dialogs own their Escape, as CutList does.
      if (modalOpen) return;

      // Escape backs out one level: drop what is held first, then the tool.
      // Note this sits below the modalOpen guard on purpose — CutList and both
      // dialogs own Escape while open, and a grab or anchor behind them must
      // survive it.
      if (e.key === 'Escape') {
        const { grabbed, tapeAxis, tapeAnchor, tool, cancelGrab, setTapeAxis, clearTapeAnchor, setTool, openPath, closeAssembly, selectedGuideIds, selectGuides, selectedDimension, selectDimension } =
          useStore.getState();
        if (grabbed) {
          e.preventDefault();
          cancelGrab();
        } else if (tapeAxis) {
          // A rung above the anchor, keeping this ladder's back-out-one-level
          // shape: an axis is a level, and dropping the whole measurement to
          // correct a mis-pressed axis key would cost the anchor too.
          e.preventDefault();
          setTapeAxis(null);
        } else if (tapeAnchor) {
          e.preventDefault();
          clearTapeAnchor();
        } else if (tool !== 'select') {
          e.preventDefault();
          setTool('select');
        } else if (openPath !== null) {
          // The last rung (assemblies spec §3.3): close one assembly level.
          e.preventDefault();
          closeAssembly();
        } else if (selectedGuideIds.length > 0) {
          // The new last rung (selectable guides spec §5): drop the guide selection.
          e.preventDefault();
          selectGuides([]);
        } else if (selectedDimension !== null) {
          // Beside the guide rung: the two never coexist (fu 618).
          e.preventDefault();
          selectDimension(null);
        }
        return;
      }

      // M toggles the Move tool. Modifier chords are left alone — Ctrl+M and
      // Cmd+M are the browser's and the OS's.
      if (e.key === 'm' || e.key === 'M') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        const { tool, setTool } = useStore.getState();
        setTool(tool === 'move' ? 'select' : 'move');
        return;
      }

      // T toggles the Tape tool, the same shape as M. Modifier chords are left
      // alone — Ctrl+T and Cmd+T are the browser's.
      if (e.key === 't' || e.key === 'T') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        const { tool, setTool } = useStore.getState();
        setTool(tool === 'tape' ? 'select' : 'tape');
        return;
      }

      // D keeps the Tape measurement as a placed dimension (placed-dimensions spec §3). The modifier test is part of
      // the condition, so Ctrl+D (the browser's bookmark) falls through untouched, as does D with no anchor and hover.
      // The key is NOT in the type-anywhere capture (`canBeginLength`: digits, '.' and '-' only).
      // `keepTapeDimension` is the ONE action, shared with TapeReadout's focused-box twin.
      if ((e.key === 'd' || e.key === 'D') && !e.ctrlKey && !e.metaKey && !e.altKey && keepTapeDimension(e.shiftKey)) {
        e.preventDefault();
        return;
      }

      // A marks an angle's side, then keeps the angle (angle dimensions spec §4), as D does a length. Ctrl+A is Select all, below.
      if ((e.key === 'a' || e.key === 'A') && !e.ctrlKey && !e.metaKey && !e.altKey && keepTapeAngle()) {
        e.preventDefault();
        return;
      }

      // R toggles X-ray (x-ray spec §5), the same shape as M and T. Modifier
      // chords are left alone — Ctrl+R and Cmd+R reload the page.
      if (e.key === 'r' || e.key === 'R') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        const { xray, setXray } = useStore.getState();
        setXray(!xray);
        return;
      }

      // H hides the selection, Shift+H everything else, Alt+H shows all
      // (hide/unhide spec §4.3). Alt+H matches the PHYSICAL key: on a Mac,
      // Option+H types '˙', so matching e.key would make it dead there (the
      // same reason Backspace counts as Delete). Plain and Shift+H match by
      // e.key only: matching the code there would make the key that types 'd'
      // on Dvorak/Colemak hide parts. Ctrl/Cmd+H is left alone: Cmd+H hides
      // the browser on a Mac.
      if ((e.altKey && e.code === 'KeyH') || e.key === 'h' || e.key === 'H') {
        if (e.ctrlKey || e.metaKey) return;
        const { hideSelected, hideUnselected, showAll, selectedGuideIds, hideSelectedGuides, hideOtherGuides } = useStore.getState();
        e.preventDefault();
        // A part selection and a guide selection never coexist; with guides
        // selected H and Shift+H act on guides. Alt+H shows parts AND guides.
        if (e.altKey) showAll();
        else if (selectedGuideIds.length > 0) {
          if (e.shiftKey) hideOtherGuides();
          else hideSelectedGuides();
        } else if (e.shiftKey) hideUnselected();
        else hideSelected();
        return;
      }

      // X / Y / Z lock a world axis, so a typed distance can run somewhere no
      // second snap point happens to lie. In this EXISTING listener with M and
      // T rather than in one of its own, which is CLAUDE.md's standing rule for
      // window-level shortcuts — and here the inheritance buys behaviour rather
      // than merely satisfying the rule: `modalOpen` above means nothing arms
      // an axis behind a sheet or a dialog, and `isTextEntry` at the top is why the twin
      // branch in TapeReadout has to exist at all (once the box has focus this
      // listener never sees the key).
      //
      // The modifier test is part of the CONDITION and deliberately not an
      // early `return` like M's and T's: Ctrl+Z is `e.key === 'z'`, so a
      // returning guard here would swallow undo before the block below ever
      // runs. Same spelling the capture below uses, for the same reason.
      if (!e.ctrlKey && !e.metaKey && !e.altKey && tapeAxisFromKey(e.key)) {
        const { tool, tapeAnchor, setTapeAxis } = useStore.getState();
        // An axis with no anchor names no ray. The store refuses it anyway;
        // testing here is what keeps the key FALLING THROUGH when the tape is
        // not armed, rather than being swallowed by a tool that is not in use —
        // the rule the capture below states for its own early return.
        if (tool === 'tape' && tapeAnchor) {
          e.preventDefault();
          setTapeAxis(tapeAxisFromKey(e.key));
          return;
        }
      }

      // Enter (or Shift+Enter, which is Enter here: the step is the readout's own, with a distance typed) with nothing typed places a construction LINE (construction-lines spec §3.2) under an axis lock, or
      // with no axis when a point is hovered (a line through both points); the readout's own Enter does the same once
      // its box has focus. Modifier test in the CONDITION, as above. Anything else (no anchor, something typed, no
      // axis and no hover, a duplicate line) falls through; a duplicate keeps the anchor.
      // A focused button, link or summary falls through too: Enter on it is that control's own activation, which the
      // preventDefault below would swallow.
      const onControl = e.target instanceof Element && e.target.closest('button, a, summary, [role="button"]') !== null;
      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey && !onControl) {
        const { tool, tapeAnchor, tapeAxis, tapeTyped, tapeHover, addGuideLine, clearTapeAnchor } = useStore.getState();
        const line = tool === 'tape' ? tapeLineFor(tapeAnchor?.at ?? null, tapeAxis, tapeTyped, tapeHover?.at ?? null) : null;
        if (line) {
          e.preventDefault();
          if (addGuideLine(line)) clearTapeAnchor();
          return;
        }
      }

      // TYPE-ANYWHERE DISTANCE ENTRY — SketchUp's VCB, and the reason the Tape
      // tool is worth having at all.
      //
      // Clicking a second snap point only ever places a guide where a snap
      // point already was, which duplicates a point that existed. Typing a
      // distance places one where nothing was — but the box that takes it lives
      // in the corner of the canvas, is deliberately not autofocused, and
      // announces itself with a placeholder. Reaching it means taking the
      // pointer off the target you are measuring to. So the feature was
      // present and effectively unreachable. This routes the first character
      // into the box and focuses it, so a distance is typed where the eye
      // already is.
      //
      // It lives inside this EXISTING listener rather than in one of its own,
      // which is the rule CLAUDE.md states for every window-level shortcut: a
      // window listener never sees which subtree an event came from, so each
      // one needs the modal flag explicitly. Here that inheritance buys two
      // guards rather than one — `modalOpen` above (no seeding a hidden box
      // while a sheet or a dialog is up) and `isTextEntry` at the top, which is
      // also why only the FIRST character needs capturing: once the input has
      // focus every later keystroke matches isTextEntry and returns early,
      // reaching the field directly.
      //
      // Only characters that can BEGIN a length (canBeginLength, derived from
      // parseLength's own patterns) — letters would eat the `t` and `m` tool
      // shortcuts. Modifier chords are left alone, matching the M and T blocks
      // above: Ctrl+0 and Cmd+- are the browser's zoom.
      //
      // The predicate stays "can BEGIN a length" even though the write below
      // appends, and the mismatch is deliberate: it is what decides whether an
      // unfocused keystroke is a NUMBER or a SHORTCUT, and that question is
      // asked afresh each time. Widening it to "can appear in a length" would
      // hand `/` and `"` to a box that may be empty. The cost is that a blurred
      // `3` cannot be continued with `/4` from the canvas — the user is one
      // click from the box, which is now visibly holding their number.
      //
      // No `e.key.length === 1` test here beside canBeginLength: that rule is
      // canBeginLength's own (it is what rejects 'Enter', 'ArrowLeft' and the
      // rest in one line, and a test pins it there). Two predicates that agree
      // today are two places for a future rule to disagree, and the redundant
      // one reads as load-bearing — follow-ups 113 and 125.
      if (!e.ctrlKey && !e.metaKey && !e.altKey && canBeginLength(e.key)) {
        const { tool, tapeAnchor, tapeTyped, setTapeTyped } = useStore.getState();
        if (tool === 'tape' && tapeAnchor) {
          // preventDefault because some of these characters are browser
          // shortcuts with nothing focused ('/' opens quick-find in Firefox,
          // and '-' is a zoom-out chord on some layouts).
          e.preventDefault();
          // APPENDS rather than replaces, and this is a correction: the first
          // version replaced, on the reasoning that an unfocused keystroke
          // cannot be a continuation of anything. It can, by the one gesture
          // this tool is built around.
          //
          // A drag past CLICK_DRAG_SLOP_PX is an orbit, not a click — that is
          // exactly why OrbitControls is left ungated between anchoring and
          // placing, and the snap-move design (§1) sells it as the payoff ("the
          // camera stays fully usable mid-move"). But a pointerdown on the canvas BLURS this input
          // while leaving the anchor alive. So the encouraged gesture is: type
          // `1`, orbit to see the face, type `2` — and replacing gives you `2`
          // while the box read `1` the whole way round. The displayed text and
          // the next keystroke's effect must not disagree; appending is what
          // makes the box behave the same whether or not it has focus, which is
          // the only rule a person can hold in their head about a text field.
          //
          // The cost is the case this comment used to claim was the common one:
          // a number abandoned rather than interrupted gets typed onto. That is
          // recoverable in one keystroke (the box takes focus below, so
          // Backspace works) and is visible while it happens, where the
          // interrupted-number case was neither.
          setTapeTyped(tapeTyped + e.key);
          // Returning INSIDE the tape branch, not below it: a digit that was
          // not captured has not been handled, so it must fall through to
          // whatever else this listener grows rather than being swallowed by a
          // tool that is not even armed.
          return;
        }
      }

      // Shift+1 … Shift+9 go to the first nine saved views, in list order (fu 542). By `e.code`, since Shift changes what a digit key
      // types ('!', '"', '&' by layout); Shift, since a plain digit begins a length and Alt or Ctrl with one switches browser tabs.
      // Below the capture block, which keeps a layout whose digits ARE shifted (French) typing lengths while the tape wants them.
      const nth = /^Digit([1-9])$/.exec(e.code);
      if (nth && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const view = useStore.getState().doc.views[Number(nth[1]) - 1];
        if (!view) return;
        e.preventDefault();
        if (!e.repeat) goToSavedView(view.id);
        return;
      }

      // Ctrl/Cmd+G groups, Ctrl/Cmd+Shift+G ungroups (assemblies spec §4.1).
      // preventDefault: Ctrl+G is the browser's find-next.
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (e.shiftKey) useStore.getState().ungroupSelected();
        else useStore.getState().groupSelected();
        return;
      }

      // Ctrl/Cmd+A selects every part (multi-select spec §3). In this ONE
      // listener (invariant 27), so it inherits both guards above:
      // isTextEntry (in a field, Ctrl+A must select the field's text — and
      // that early return is why it is not preventDefaulted there) and
      // modalOpen (nothing is selected behind a sheet or a dialog). Below
      // the axis and capture blocks, which both require no modifier, so
      // neither can swallow it. preventDefault so the browser does not
      // select the page's text.
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        useStore.getState().selectAll();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
        return;
      }

      // Backspace as well as Delete: the key labeled "delete" on a Mac
      // keyboard is Backspace, and binding only Delete would mean this
      // feature does not exist there.
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        // Deleting the board being carried — or the one the tape is anchored
        // on — would leave the held point naming something that no longer
        // exists. The store drops both defensively; this stops the delete
        // happening at all.
        if (useStore.getState().grabbed || useStore.getState().tapeAnchor) return;
        const guideIds = useStore.getState().selectedGuideIds;
        if (guideIds.length > 0) {
          e.preventDefault();
          useStore.getState().removeGuides(guideIds);
          return;
        }
        const dimension = useStore.getState().selectedDimension;
        if (dimension !== null) {
          e.preventDefault();
          useStore.getState().removeDimension(dimension);
          return;
        }
        const ids = useStore.getState().selectedIds;
        if (ids.length === 0) return;
        e.preventDefault();
        // Every selected part, as one undo entry (spec §4.3).
        deleteBoards(ids);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, deleteBoards, modalOpen, goToSavedView]);

  return (
    <div className="app">
      {/*
        Everything except the sheet and the dialogs lives in one wrapper so it
        can be made `inert` in a single place while any of them is open
        (`modalOpen`). Without it Tab
        walks out of the modal into NameField, the project-name field and the
        DimensionFields behind the scrim — all of which commit on change or
        blur, so the user silently edits the document while reading a sheet
        that shows no selection. `inert` removes the whole subtree from the tab
        order, from hit-testing and from the accessibility tree at once, which
        is why no hand-rolled Tab cycler is needed here.

        The wrapper is still a direct child of `.app`, so the print rule
        (`.app > *:not(.cutlist-overlay)`) hides it exactly as it hid the three
        elements it replaced.
      */}
      <div className="app-shell" inert={modalOpen}>
        <Toolbar
          onOpenCutList={() => {
            opener.current = document.activeElement as HTMLElement | null;
            setCutListOpen(true);
          }}
          onOpenPlans={() => {
            opener.current = document.activeElement as HTMLElement | null;
            setPlansOpen(true);
          }}
          libraryAvailable={libraryAvailable}
          activeId={activeId}
          onOpenProject={openProject}
          onNewProject={onNewProject}
          onDuplicateProject={onDuplicateProject}
          onDeleteProject={onDeleteProject}
          onImportProject={onImportProject}
          onOpenGenerate={() => {
            opener.current = document.activeElement as HTMLElement | null;
            setDialog('generate');
          }}
          onOpenJoinery={() => {
            opener.current = document.activeElement as HTMLElement | null;
            joinery.reset();
            setDialog('joinery');
          }}
          onOpenRefine={() => {
            opener.current = document.activeElement as HTMLElement | null;
            refine.reset();
            setDialog('refine');
          }}
          onOpenSettings={() => {
            opener.current = document.activeElement as HTMLElement | null;
            setDialog('settings');
          }}
          generating={generations.live > 0 ? { live: generations.live, total: batchSize } : null}
          newIds={newIds}
        >
          <SaveIndicator saving={saving} available={available && !writeFailed && !changedElsewhere} />
          <FileMenu ref={fileMenuRef} onImported={importIntoLibrary} />
        </Toolbar>
        {/* A kept, retrying write names itself (fu 871 D); the general banner is for storage that does not work at all. */}
        {writeFailed ? <SaveFailedBanner /> : <StorageBanner available={available} />}
        {changedElsewhere && <ChangedElsewhereBanner />}
        {capRefused !== null && <CapRefusedBanner text={capRefused} onDismiss={dismissCapRefused} />}
        <main className="workspace">
          {/*
            The viewport and anything drawn OVER it share one positioned
            wrapper. `.workspace` is a plain flex row with no positioning of
            its own and R3F's canvas div is a sibling rather than an ancestor,
            so an absolutely positioned overlay with no wrapper would resolve
            against the initial containing block and land under the sidebar.
            The wrapper is the workspace's first child, so the existing
            `.workspace > :first-child { flex: 1; min-width: 0 }` rule sizes it
            exactly as it sized the Viewport before — this follows the layout
            rather than adding a second one.

            It stays inside `.app-shell` on purpose: TapeReadout contains an
            <input> that commits to the document, which is precisely the class
            of control the cut list's `inert` shell exists to take out of the
            tab order (follow-up 56). Hoisting it to a child of `.app` would
            reopen that defect and lose the print rule as well.
          */}
          <div className="viewport-stack" onPointerDownCapture={(e) => { blurBeforeCanvasPress(e.target); }}>
            <Viewport
              orthographic={orthographic}
              showGrid={showGrid}
              showAxes={showAxes}
              showGuides={showGuides}
              showSizes={showSizes}
              shortcutsSuspended={modalOpen}
              handleRef={viewportRef}
            />
            <ViewportControls
              orthographic={orthographic}
              onToggleProjection={() => setOrthographic((v) => !v)}
              showGrid={showGrid}
              onToggleGrid={() => setShowGrid((v) => !v)}
              showAxes={showAxes}
              onToggleAxes={() => setShowAxes((v) => !v)}
              showGuides={showGuides}
              onToggleGuides={() => {
                // Spec §7: nothing drawn, nothing selected (Delete/H on an invisible selection is a trap).
                if (showGuides) useStore.getState().selectGuides([]);
                setShowGuides((v) => !v);
              }}
              showSizes={showSizes}
              onToggleSizes={() => setShowSizes((v) => !v)}
              onView={(v) => viewportRef.current?.showView(v)}
              onSaveImage={saveImage}
            />
            {/*
              UNCONDITIONALLY MOUNTED, and that is load-bearing rather than
              lazy. It returns null unless the tape is anchored, so
              `{tool === 'tape' && <TapeReadout />}` looks like a free tidy —
              but its hooks run above that early return, and one of them is the
              effect keyed on `[anchor]` that resets `tapeTyped` when a
              measurement ends. Every anchor-clearing path except `setTool`
              relies on it (the store clears the anchor and leaves the text),
              so an unmounted readout leaves a stale number in the store to
              surface the next time a point is anchored. See follow-up 143.
            */}
            <TapeReadout />
          </div>
          <aside className="sidebar">
            <section className="panel panel-parts">
              <h2>Parts</h2>
              <PartsList />
            </section>
            <section className="panel panel-props">
              <h2>Properties</h2>
              {/* Properties locks its own editing regions while exploded (EditLock, fu 262), so its view actions stay live. */}
              {/* Each route records its opener, as the toolbar's do, so Cancel puts focus back (code review R13, P9). */}
              <Properties library={library.materials} hardwareLibrary={hardwareLibrary.readFailed ? NO_HARDWARE_LIBRARY : hardwareLibrary.types}
                bandLibrary={bandLibrary.readFailed ? NO_BAND_LIBRARY : bandLibrary.types} onNewMaterial={(ids, kind) => { opener.current = document.activeElement as HTMLElement | null; setNewMaterialFor({ ids, kind }); setDialog('prices'); }}
                onNewBandType={() => { opener.current = document.activeElement as HTMLElement | null; setNewBandFor('solid'); setDialog('prices'); }}
                onNewHardwareType={() => { opener.current = document.activeElement as HTMLElement | null; setNewHardware(true); setDialog('prices'); }} />
            </section>
            {/*
              Keyed per project (ui-polish spec §4.5): the footer opens itself
              when the guide count goes UP, judged against the count at mount.
              A fresh instance per project makes a load or a switch its new
              baseline, so opening a project with guides leaves it closed.
            */}
            <GuidesFooter key={activeId} />
            {/* Not `key={activeId}`: sibling keys must differ, or React merges the two footers. */}
            <DimensionsFooter key={`dims-${activeId}`} />
            <ViewsFooter key={`views-${activeId}`} getCamera={() => viewportRef.current?.getCamera() ?? null} onGoTo={goToSavedView} onSaveImages={saveViewImages} />
          </aside>
        </main>
      </div>
      {cutListOpen && (
        <CutList
          onClose={() => setCutListOpen(false)}
          shop={shop}
          suspended={dialog !== null}
          onOpenPrices={() => {
            pricesOpener.current = document.activeElement as HTMLElement | null;
            setDialog('prices');
          }}
          onOpenLabels={() => {
            setCutListOpen(false);
            setLabelsOpen(true);
          }}
        />
      )}
      {plansOpen && <PlansSheet onClose={() => setPlansOpen(false)} captureViews={captureViews} />}
      {labelsOpen && <LabelsSheet shop={shop} onClose={() => { setLabelsOpen(false); setCutListOpen(true); }} />}
      {/*
        The two dialogs sit beside CutList, outside `.app-shell`, for the same
        reasons it does: the shell goes `inert` behind them, and the print rule
        (`.app > *:not(.cutlist-overlay)`) hides them without a rule of their
        own.
      */}
      {dialog === 'settings' && (
        <SettingsDialog
          settings={llmSettings}
          checkKey={checkAnthropicKey}
          onSave={async (s) => {
            const ok = await storage.setLlmSettings(s);
            if (ok) setLlmSettingsState(s);
            return ok;
          }}
          // Closes here because SettingsDialog does not close itself on
          // Forget — left open, it would go on showing a form whose "Saved —
          // type to replace" placeholder describes a key that no longer exists.
          onForget={async () => {
            await storage.clearLlmSettings();
            setLlmSettingsState(null);
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
          onOpenPrices={() => setDialog('prices')}
        />
      )}
      {dialog === 'prices' && (
        <MaterialsDialog
          shop={shop}
          readFailed={shopReadFailed}
          surfacingReadFailed={surfacingReadFailed}
          currencyReadFailed={currencyReadFailed}
          project={doc.materials}
          library={library.materials}
          libraryReadFailed={library.readFailed}
          locked={exploded}
          newFor={newMaterialFor}
          newBand={newBandFor}
          bandTypes={doc.bandTypes}
          newHardware={newHardware}
          hardwareTypes={doc.hardwareTypes}
          hardwareLibrary={hardwareLibrary.types}
          hardwareLibraryReadFailed={hardwareLibrary.readFailed}
          bandLibrary={bandLibrary.types}
          bandLibraryReadFailed={bandLibrary.readFailed}
          jointHardware={jointHardware.types}
          jointHardwareReadFailed={jointHardware.readFailed}
          hardwareUsedBy={(id) => hardwareUsedBy(doc, id)}
          hardwareLinkedBy={(id) => hardwareLinkedBy(doc, id)}
          units={doc.units}
          parts={worldParts(doc)}
          // Amended (planning) P4: a solid band type names a built-in solid or a custom solid already in this project.
          solids={[...Object.keys(MATERIALS).filter((m) => !isSheetGood(m)), ...doc.materials.filter((m) => m.kind === 'solid').map((m) => m.id)]}
          // ONE Save (spec §4.1): the project's copies and band types in one edit (one undo entry), then the library, then the
          // prices. A failed browser write is reported and does not roll back the project edit.
          readFresh={async (): Promise<FreshStores> => {
            const [shopNow, materials, hardware, joint, bands] = await Promise.all([
              storage.getShopSettings(), storage.getMaterialLibrary(), storage.getHardwareLibrary(), storage.getJointHardware(),
              storage.getBandLibrary(),
            ]);
            return { shop: { settings: shopNow.settings, readFailed: shopNow.readFailed }, materials, hardware, joint, bands };
          }}
          onSave={async ({ shop: s, plan }) => {
            if (plan.project.length > 0 || plan.assign || plan.bandTypes || plan.hardwareTypes) {
              useStore.getState().applyMaterials(plan.project, plan.assign ?? undefined, plan.bandTypes ?? undefined, plan.hardwareTypes ?? undefined);
            }
            const failed: string[] = [];
            if (plan.unwritten?.library) failed.push('your material library');
            if (plan.unwritten?.hardwareLibrary) failed.push('your hardware library');
            if (plan.unwritten?.jointHardware) failed.push('your joint hardware prices');
            if (plan.unwritten?.bandLibrary) failed.push('your band library');
            if (plan.library) {
              if (await storage.setMaterialLibrary(plan.library)) setLibrary({ materials: plan.library, readFailed: false });
              else failed.push('your material library');
            }
            if (plan.hardwareLibrary) {
              if (await storage.setHardwareLibrary(plan.hardwareLibrary)) setHardwareLibrary({ types: plan.hardwareLibrary, readFailed: false });
              else failed.push('your hardware library');
            }
            if (plan.jointHardware) {
              if (await storage.setJointHardware(plan.jointHardware)) setJointHardware({ types: plan.jointHardware, readFailed: false });
              else failed.push('your joint hardware prices');
            }
            if (plan.bandLibrary) {
              if (await storage.setBandLibrary(plan.bandLibrary)) setBandLibrary({ types: plan.bandLibrary, readFailed: false });
              else failed.push('your band library');
            }
            if (await storage.setShopSettings(s)) {
              setShop(s);
              setShopReadFailed(false);
              setSurfacingReadFailed(false);
              setCurrencyReadFailed(false);
            } else failed.push('your prices');
            if (failed.length === 0) return null;
            // Claimed only when this Save did change the project (not for prices, the library alone, or exploded).
            const projectChanged = plan.project.length > 0 || plan.assign !== null || plan.bandTypes !== null || plan.hardwareTypes !== null;
            return `Could not save ${failed.join(' or ')}: this browser is not letting Sloyd store settings.`
              + (projectChanged ? " The project's changes were made." : '');
          }}
          onClose={() => { setDialog(null); setNewMaterialFor(null); setNewBandFor(null); setNewHardware(false); }}
        />
      )}
      {dialog === 'generate' && (
        <GenerateDialog
          hasKey={llmReady !== null}
          setupLabel={llmSetupLabel}
          libraryAvailable={libraryAvailable}
          rows={generations.rows}
          live={generations.live}
          plan={generations.plan}
          onGenerate={(s, n) => {
            if (!llmReady) return;
            setBatchSize(n);
            generations.start(new AnthropicClient(llmReady.apiKey, llmReady.model), s, n);
          }}
          onCancel={generations.cancel}
          // The ONE adopting path generation uses (spec §3.3): the existing
          // `openProject`, token and flush and all.
          onOpenProject={(id) => {
            setDialog(null);
            void openProject(id);
          }}
          onOpenSettings={() => setDialog('settings')}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'joinery' && (
        <JoineryDialog
          hasKey={llmReady !== null}
          setupLabel={llmSetupLabel}
          libraryAvailable={libraryAvailable}
          projectName={doc.name}
          sites={joinerySites}
          model={llmReady?.model ?? null}
          refusal={joineryRefusal}
          estimate={joineryEstimate}
          run={joinery.run}
          repairNotice={repairNotice(joineryRepair, 'joinery')}
          live={joinery.live}
          onRun={() => {
            if (!llmReady) return;
            joinery.start(new AnthropicClient(llmReady.apiKey, llmReady.model), useStore.getState().doc);
          }}
          onCancel={joinery.cancel}
          // The ONE adopting path (invariant 36): the existing openProject.
          onOpenProject={(id) => { setDialog(null); void openProject(id); }}
          onOpenSettings={() => setDialog('settings')}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'refine' && refineInfo && (
        <RefineDialog
          hasKey={llmReady !== null}
          setupLabel={llmSetupLabel}
          libraryAvailable={libraryAvailable}
          projectName={doc.name}
          refusal={refineInfo.refusal}
          repairNotice={repairNotice(refineInfo.repair, 'refine')}
          joined={refineInfo.joined}
          initialDetail={refineInfo.detail}
          model={llmReady?.model ?? null}
          estimate={refineEstimate}
          run={refine.run}
          live={refine.live}
          onRun={(s) => {
            if (!llmReady) return;
            refine.start(new AnthropicClient(llmReady.apiKey, llmReady.model), useStore.getState().doc, s);
          }}
          onCancel={refine.cancel}
          // The ONE adopting path (invariant 36): the existing openProject.
          onOpenProject={(id) => { setDialog(null); void openProject(id); }}
          onOpenSettings={() => setDialog('settings')}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
