# Sloyd — saved views on the Plans sheet and in Save image (fu 541) — design

Date 2026-12-12. Follow-up 541 (saved views spec §1 non-goal, "Plans sheet / Save image per saved view"). The user picked it
("just dive in"): every call below is Claude's. No schema change; rollback free.

## Intent

A saved view (schema 29, 50) is a named camera, section, explode, hidden set, selection and X-ray. Today it only moves the
viewport. A builder who has set up "Drawer open", "Back, sectioned" and "Joint close-up" wants those pictures on paper and
as files, without stepping through each view and pressing Save image by hand.

## What exists

- `App.saveImage`: `viewportRef.capture()` (one clean frame, `Capture` in `Viewport.tsx`) → `storage.exportImage(name, png)`.
- `App.goToSavedView(id)`: the store's `goToView` (explode, section, hidden, selection, X-ray) → the projection switch when it
  differs (React state `orthographic`) → `viewportRef.setCamera(pose)`, which parks the pose in `pendingPose` until the camera
  and controls of that projection exist.
- The Plans sheet is an overlay over the inert shell; the WebGL canvas behind it keeps rendering.

## Approaches

1. **One capture loop, two consumers (chosen).** `captureViews()` in `App`: remember the live view state, go to each saved
   view in order, wait for its pose to land and the store's view state to commit, capture a clean frame, then restore what
   was on screen. Save image's batch exports each PNG; the Plans sheet shows them as figures. One loop to get right.
2. Render each view offscreen (a second renderer and camera). Rejected: the scene's section caps, X-ray, explode and hidden
   set are the viewport's own components reading the store; an offscreen copy would duplicate all of it.
3. Vector figures from each view's camera through `drawView`. Rejected: `drawView` draws orthographic views of parts, not a
   perspective camera with section caps and X-ray; a raster of the real viewport is what the view IS.

## Design (Claude's calls)

- **C1. The loop** (`App.captureViews`, returns `{ id, name, png }[]` in list order): refuses (returns `[]`) while a gesture
  is in flight or another loop is running. Before: reads the live camera (`getCamera`), projection, explode, section, hidden
  set, selection, X-ray, tool and held points (`viewSnapshot`). Per view: `showViewForCapture(id)` (`goToView`'s writers with no
  history: a loop through `goToView` would push an undo entry per hidden-set change and clear redo), the projection, the pose, then waits for the viewport's `settled()` (new handle method: the
  pending pose applied, then two animation frames so the store-driven scene has committed; false after 120 frames still
  pending, counted in frames because a throttled window draws about one a second), then `capture()`. After (also
  on an error): puts every remembered value back through the same writers a view uses (`restoreViewSnapshot`: `setSection`,
  `applyHidden`'s no-history mode and the selection pair, invs 42, 43, 51; then the tool, X-ray and, while the document is unchanged, the
  held points), then the projection and the camera. Nothing touches the
  document: no undo entry, no autosave.
- **C2. Save image batch**: a `Save images` button in the Views footer beside `Save view`, shown when there are 2+ views
  (one view is Go to + Save image). Files are `<project> — <view>.png`, through `storage.exportImage` (the seam), one at a
  time in list order. Chrome may ask once to allow multiple downloads; that is the browser's prompt, not ours.
- **C3. Plans sheet**: a `Saved views` checkbox in the sheet header beside `Construction lines`, off by default (capturing
  moves the viewport behind the sheet for a moment), disabled with no saved views. Checked, the sheet runs the loop once and
  shows a `Saved views` section after the exploded view: one figure per view, its name as the caption, the PNG as an `<img>`
  (object URLs, revoked on unmount or uncheck). The images are a snapshot: an edit while the sheet is open does not
  re-capture (uncheck and check again). The sheet is print-ready as before.
- **C4. Not in drawings or the cut list.** Those are derived from the document, not a camera.

## Non-goals

Per-view print scale, a contact sheet of thumbnails, a zip of the batch.

## Tests

- Store: `showViewForCapture` writes no history; `restoreViewSnapshot` restores every field through its writers (held points only while
  the document is unchanged); `goToView` still passes its tests.
- App/loop (a fake viewport handle): order of go-to → settled → capture per view, restore afterwards (camera, projection,
  store state), restore after a capture throws, refusal mid-gesture, a second call while running returns `[]`.
- Views footer: `Save images` hidden under two views, calls the batch with the names.
- Plans: checkbox disabled with no views; checked, shows one figure per returned capture with its caption.
- Mutate: skip the restore → red; skip `settled()` → the order test red.

## Verification

Dev server in the user's Chrome, a test project with three views (one ortho, one sectioned, one exploded): Save images writes
three PNGs (read back by eye); the Plans sheet shows three figures; afterwards the viewport is where it was.
