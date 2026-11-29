# Sloyd code review, 2026-11-22

Reviewed at `38c161df` (production is `622d94c1`; the commits between are docs only). Nothing in the
repo was changed by this review except this file. Line numbers below are at `38c161df`.

**Progress (update with every row):**

| Row | Status | Findings closed | Record |
|---|---|---|---|
| R1 | DEPLOYED 2026-11-22 (`5433d84c`, copy `a7ca99a4`) | L1, L2, L3, L5, L6, X1, X2 (D1, D2 built) | fu 871, `docs/browser-verification-persistence-r1.md` |
| R2 | DEPLOYED 2026-11-22 (`f54b5d80`) | V1, V2, V3, V4, V5, V6, S5, S8 (D4, D5 built; invs 3, 25, 42) | fu 872, `docs/browser-verification-gesture-r2.md` |
| R3 | DEPLOYED 2026-11-22 (`916b131c`) | S1, S4, S6 | fu 873, `docs/browser-verification-noop-r3.md` |
| R4 | DEPLOYED 2026-11-22 (`c48b192e`) | S2, L8 (settled), L9, L10 found and fixed; S9 recorded; M8 handed to R5 | fu 874, `docs/browser-verification-store-loader-r4.md` |
| R5a | DEPLOYED 2026-11-23 (`8faa1b31`) | M1, M2, M3, M4 (D8 narrowed), M6, M8; M9 found | fu 875, `docs/browser-verification-planners-r5.md` |
| R5b | DEPLOYED 2026-11-23 (`338c9ab1`) | the never-throws matrix: no throw; Fit the apron in either direction (the user's ruling) | fu 876, `docs/browser-verification-planners-r5b.md` |
| R6 | DEPLOYED 2026-11-23 (`ec84cd9b`) | G1 (wider: 13 of 18 fixture families), K1 found and fixed; F1–F4 found and recorded (F4, pre-existing, next as R6b) | fu 877, `docs/browser-verification-joinery-readback-r6.md` |
| R6b | DEPLOYED 2026-11-23 (`92394a7c`) | F4 (pre-existing: a back rabbeted into its sides alone read as set in) | fu 877 |
| R7 | DEPLOYED 2026-11-23 (`552ed1d2`) | L4 (limits for size, parts, holes, nesting; cuts and chords open), D3 built (limits and error screen), the curvedPart cache lead (fixed); G-a to G-d found and recorded | fu 878, `docs/browser-verification-geometry-r7.md` |
| R7b | DEPLOYED 2026-11-23 (`ceb1ba78`) | G-a (a loop profile under a narrow neck double-counted wood) | fu 878 |
| R8a | MERGED `648732bf`, DEPLOYED 2026-11-24 as `d3219460` (`index-Bcu0HK3g.js`); browser check 2/2 PASS | N1's mutual lap and misattribution (D6 built: held without me in (a) and (c)); D6's sliver hypothesis measured and rejected, so N1's sliver rest stays OPEN; N1-d found (clause (d) has the same mutual hole), recorded for the owner | fu 879 |
| R8b (part 1) | MERGED `9a73b670`, DEPLOYED 2026-11-24 as `8735984d` (`index-B6CEU0yp.js`); browser check 3/3 PASS | N1-d FIXED (user, 2026-11-24, T7g amended): a joint partner held only THROUGH the part does not hold it; a partner that hangs anyway still does (the peg stays unblamed, user's ruling). THE CLEAT UNDER A TOP fixed (user's option 1): D6's side-lap guard flagged a strip glued to a cleat under a top, on production; the inner test now counts the cleat's top contact for (c)'s side lap and (d) only. No recorded check result changed | fu 879 |
| R8b (part 2) | DONE 2026-11-24 (tests and docs only) | Adversarial fixtures for (b), the leaning rests and the hall table pinned (8, each mutation-checked); `leanContacts.ts` read, no defect. FOUND: a three-part cycle through (b) passes silently (the one-level family); a naive (b) guard flags sound compression chains, so a fix needs a new global rule, ask first | fu 879 |
| R9 | MERGED and DEPLOYED 2026-11-24 as `eaf1de18` (`index-DeYCPixf.js`); browser pass PASS by the user's eye | Three readers, every finding re-run. FIXED: a banded part's thickness view without its holes (and a test that asserted nothing, its hole built from fields `HoleRow` lacks); placed extension lines through labels (the user's halo); a counterbore's step ring dashed in Plan (the user's ruling: inv 47's one exception); an empty sheet silent about detached dimensions. KEPT by ruling: chain sums, no spline/key stickers. Drawings: no defect (an independent hidden-line oracle) | fu 880 |
| R10 (and S3) | MERGED and DEPLOYED 2026-11-24 as `23c8dc4e` (`index-D_TFajmo.js`); browser check 2/2 PASS | FIXED: S3 (rect tenon faults compared by hit); Add apron on Shape-linked twins turned 180° refused its own copies; Fit the stretcher put a rung in another rung's sockets; a slot in a mitered rect tenon's shoulder waste unreported (wrong zone). Fuzz: 30,000 cases, no under-report in the four deciders. A faulted socket seats no round tenon (the user's ruling) | fu 881 |
| R15 | DEPLOYED 2026-11-29 (`597b3e88`) | Mutation sampling over R1–R11's modules (273 mutants in three samplers, 217 killed; each survivor re-checked in the main tree) and a fixture inventory (8 ranked blind spots). FIXED: the size limits judged a duplicate shape or definition id by the first object, not the one the loader keeps, so a crafted file passed R7's limits; imperial `-0"` and the prime as feet (N6, N7). 10 gaps killed by new tests (invs 48, 56, 60, 61, 67 among them); 15 survivors equivalent, argued; the rest recorded. Open: G9 (ask first) | fu 886 |
| R16 | DEPLOYED 2026-11-29 (`1cc989db`, `index-XJTDQ3WG.js`); browser check PASS | Checked against the live docs and the SDK source. FIXED: Sonnet 5.5's cache-read price; fallback usage read from `usage.iterations`, each attempt at its own model's rates (G8); a refusal's billed usage counted; `model_context_window_exceeded` and stray stop reasons; a mid-reply drop is `network`; a 404 model is a settings error and an unoffered stored model is never sent (G4, D14); `MAX_TOKENS` 64,000 (D16). fu 887. |
| R17 | DEPLOYED 2026-11-29 (`15830b3d`, `index-h3ylsp8q.js`); browser check PASS | `npm audit` 8 to 0 (all dev tooling; Vite's reach the tunnelled dev server); SDK 0.131 to 1.8 (API 2026-10-21, bearer key); base images pinned by tag and digest, nginx 1.31.8 to 1.31.10 (eleven Security items); CSP checked against the bundle, unchanged. fu 888. |
| Cleanup | DEPLOYED 2026-11-29 (`d09648c9`, `index-DoEl1evg.js`); browser check PASS | §5's cleanup row: dead items, the barrel (156 re-exports), stale comments and the rule texts of invs 16, 47 and 68, one home each for the vector helpers, `EPS` and `cap`, the planners' count limits in their panels, and two guard tests (layer order; no new unimported export). fu 889. |
| R14 | DEPLOYED 2026-11-24 (`ed1fa870`, `index-BMu7b4f6.js`); browser check 2/2 PASS | Three readers over the 18 unread panels (+ R13's two leftovers: Copy in a row's cap, the tape's typed commit), every finding re-run as a failing test. FIXED: an armed Stretch re-read in new units after a switch (1300 mm became 1300"); stale action messages (box joints, dovetails, Cam-and-bolt, Stretcher, Apron; Cam-and-bolt's path names); Copy in a row closing on a declined Apply; + Add profile adding a fault to a stored profile (inv 53); curve and profile edits refuse a worse fault (the user's ruling); a tape distance that overflows; the guide plane after exploding; duplicate button names. D11: TypeScript 7 can't run `@typescript-eslint/parser`; Babel parses instead (five pinned dev packages, installed by the user); `rules-of-hooks` gates the build and found nothing; `exhaustive-deps` stays off (56 deliberate) | fu 885 |
| R13 | DEPLOYED 2026-11-24 (`8e44a347`, `index-CkpzuVWy.js`); browser check 5/5 PASS | Three readers (store actions a field reaches; the six draft fields; Materials & prices), every finding re-run as a failing test. Also took P4, P6, P7, P9, P11 (§3.6 findings no row named). FIXED: P3 and a size-limit refusal (a settled field shows the stored value; kerf in an `EditLock`), P4 (`keepsKey`, D13), P5 and P8, P6 (+ the taper's Starts), P7 (+ the Labels sheet), P9, P10 (a, f; (g) by the user's ruling: cut rows follow R7), P11; NEW: Use library version rewrote the library's sheet rounded; a stored `1e-7` price or a sub-1/64" size locked Save | fu 884 |
| R12 | DEPLOYED 2026-11-24 (`dd505e36`, `index-Cp-Nz6aZ.js`); browser check 2/2 PASS | Small row, read by Claude alone (five files, about 1,900 lines). A probe ran one part through each grain value, two shapes and two materials, comparing row dims, nominal tag, label, sheet `turned` and Buying notes. FIXED: N2 (the tag read thickness × width whatever the grain; now off `grainFootprint`, D13; end grain untagged). The rest agree: rows and labels print length × width with the grain stated, sheet `turned` and glue-up strips follow `grainFootprint`, end grain is unreachable on sheet goods (store and loader reset it) | fu 883 |
| R11 | DEPLOYED 2026-11-24 (`e303f2da`, `index-BTnGpKAB.js`) | Three readers, every finding re-run. FIXED: A-1 (a corner plan's trim stored a hole row at a negative station, dropped on load), F1 (a faulted lap emptied its pins zone), F2 (a dovetailed part's finger zone unjudged by the store), F3 (lipped corners on opposite faces: faulted, the user's ruling). Fuzz: inv 61 complement and inverse, inv 62 partition, `dovetailFaults` against built bodies, `notClear`: no under-report. OPEN: B-1 (two-way box joints lose a set; ask first) | fu 882 |

Every other finding is still a report. Findings fixed out of their row: none. Section 4.4's `CLAUDE.md` rollback-line item
is closed (R1). Items this file names that have moved: `CLAUDE.md`'s inv 29 condensed text now points to the full text;
`dimDraw.ts`' `COMMON` is gone (R2, `DimLine.tsx`). Process notes for the next row: the dev server's page exposes the app's
own store and R3F root through Vite module URLs (`performance.getEntriesByType('resource')`), and a synthetic pointer
move must carry `button: -1` for three-stdlib to treat it as a drag; gate the build with `npm run build >log || fail`,
never a grep that matches "error". From R5: the tunnel drops between sessions (ask the user to reconnect; the VPS's own
`curl 127.0.0.1:5199` answering does not prove the user's Chrome can reach it), and a resumed session must restart the dev
server (`npm run dev -- --port 5199 --strictPort`, in the background) if the old one died with its session; the page's first
load after a restart can take a few seconds, so wait for `[aria-label="Open project menu"]` before driving it. The R5b matrix
(`src/store/store.plannerMatrix.test.ts`, ~5 s) is the harness to extend for a planner R6 or later touches; a refusal found
there is a finding only when it matches no written rule. `console.log` is silenced in vitest here: probes write to
`process.stderr`. From R6–R7b: a page loaded before an edit keeps its OLD modules (Vite's `?t=` URLs), so reload before reading a result, and
import the app's own modules by the exact URLs `performance.getEntriesByType('resource')` lists (a bare `/src/…` import makes a
second, empty store). A file import is driven by answering the detached file input's `click()` in-page with a `File`
(`DataTransfer`), never the native picker. The user's Chrome is a Windows machine whose production storage holds one empty project:
real projects are not there to measure. Never mutate source while a full `npm test` runs in the background (it tests the mutant);
probes kept under `tmp/` are renamed `.txt` so `npm test` does not collect them. The `curvesPerf` timing guard fails under load
now and then; re-run it alone. Reviewers' findings stood every time they were re-run, but their proposed REMEDIES were wrong twice
(F1's `known`, and a first `waveCrosses` that took open chains' end rays): measure a remedy before adopting it. **From R8a:** to check a rule change against every check result, a temporary wrapper around the function under change logged
each call keyed by `__vitest_worker__`'s `filepath`, `current.name` and a per-test ordinal (random ids make document hashes useless),
one file per pid; diff kinds and parts separately from message text, and record the FINAL tree too, not only the logic change. Kept in
`tmp/code-review-r8/` (the diffs and a stored-design probe). `pkill -f <pattern>` inside a Bash call matches its own shell and kills it.
**For R8b (the rest of R8):** ALL DONE (part 2, 2026-11-24: fixtures pinned, cycle through (b) recorded). N1-d DONE (part 1, fu 879: the guard is "not held only through me", one level; a ring of three is a
known limit), adversarial fixtures for (b), (d) and the leaning rests
(`leanContacts.ts` not yet read), real pieces (the stool, the hall table).
**From R9–R10 (for R11 on):** a big row went fastest as THREE parallel readers (general-purpose subagents), each with a narrow
file scope, told to read every line, PROVE each finding with a throwaway probe (`src/…/r<row>probe<X>.test.ts`, deleted after) and
never to use `git stash` or `git checkout`; every finding was re-run by Claude with a failing test before any fix. Independent
oracles found what reading did not: a ray-cast hidden-line oracle (R9, clean) and a sampled-true-volume fuzz of the fault deciders
(R10, ~30,000 cases; it found the rect-tenon zone slip in `slotMeets`). Not yet fuzzed: bands, heads, curves, profiles, DOVETAILS and
BOX JOINTS — R11's deciders. Two pitfalls: (1) readers' probe files sit in the shared tree, so stage EXPLICIT paths while one runs —
a `git add -A` committed one (rebuilt out of the unmerged branch); (2) never `git stash` here: a `stash pop` after a stash that saved
nothing applies whatever older entry exists (an old `section-cut` WIP did, conflicting in `section.ts`; restored with
`git checkout HEAD -- <file>`; that entry was dropped 2026-11-24). The build DOES typecheck tests, but helpers typed `over: object` hide wrong fields (10 test files;
an R15 lead, fu 880). A browser check reuses `window.__r9import(name)` (defined in-page each session: it answers Import's file
input with a file fetched from `/tmp/code-review-r8/`); a React `<select>` is set through the prototype's `value` setter plus a
`change` event.

**For a session picking this up:** work one row of section 5 per session, in order. Section 6 holds
the decisions the plan depends on; the owner delegated them to Claude's judgement on 2026-11-22, so
they are decided, and each says what to check before building on it. Treat every finding as a
hypothesis until you have reproduced it (the archive in section 2 has a failing test for most).
`CLAUDE.md`'s working agreements apply unchanged: a failing test first, mutate the test, a changed
invariant written in full in `docs/invariants.md` and condensed in `CLAUDE.md`, and the deployment
rule for anything that ships.

## 1. Summary

The codebase is in better mechanical shape than "extensively AI-written" suggests. Typecheck is
clean, all 15,164 tests pass (2 todo, 458 files, matching `CLAUDE.md`), there are no TODO/FIXME
markers, no `@ts-ignore`, no unused CSS selectors, no hook called after an early return, and very
little truly dead code. Single modules, read alone, are careful and usually correct.

The real defects are at the **seams**: where two features meet (a text field and the gizmo, a link
and a planner, Add joinery and Refine), where a failure path was never exercised (quota, an
unreadable project), and where one feature was copied to make the next and the copies drifted.
Seven area reviews found 29 defects a user can hit (the bold IDs in section 3), six of them able
to lose or overwrite work.
The existing tests miss them for one recurring reason: fixtures and expectations were written by
the same hand as the code (every cabinet back in the joinery tests is taller than wide; a test pins
the autosave writing a scratch document into a stored project's slot; a test pins `-0"`).

The six that can lose work, all in section 3:

1. **L1** Deleting the open project overwrites an unreadable next project with an empty document.
2. **L2** A failed autosave is never retried, and any later small write clears the warning banner.
3. **L3** Every load is a save: opening a project rewrites it at the current schema with no edit.
4. **V1** Pressing a gizmo handle while a Properties field holds an uncommitted value moves the
   part off its corner, or reverts the typed value.
5. **L4** A small hostile or damaged file can hang the app on every reload, with no way back in.
6. **X1** Closing the tab inside the 600 ms autosave debounce drops the last edit.

## 2. What was done, and what was not

**Mechanical sweeps (whole of `src/`, 76,900 non-test lines):** unused and test-only exports,
duplicate function and constant names, tolerance constants, CSS selectors against class names,
layer-order imports, the storage seam, function and file sizes, churn and fix counts per file,
`docs/module-map.md` against the files on disk. Unused code was then checked with `knip` 6.47.0
(run through `npx`, nothing installed in the repo), once as-is and once in production mode with
`src/main.tsx` as the only entry; the reports are in `tmp/code-review-2026-11-22-knip*.txt` and
section 4.1 is written from them.

**Seven area reviews**, each by a separate reviewer told to execute, not only read:

| Area | Lines | Read | Executed |
|---|---|---|---|
| `store/store.ts` | 3,900 | all | fuzz: 1,300 seeds, 54 action kinds; undo/redo and reload identity |
| Load path, `storage/`, App persistence | 2,900 | all | 9,000 fuzzed documents (schemas 1–44); real `App` + real adapter in jsdom |
| `llm/`, `generate/`, AI hooks and dialogs | 4,300 | all but `RepairNotice` | joinery fuzz (7 designs × 150 choice sets); failing-client runs |
| Miter/slot joint family | 5,500 | all; text modules grepped | 60,000-case fault-decider fuzz; link × order matrices |
| Panels and the App shell | ~6,000 of 11,500 | 30 files | failing React Testing Library tests |
| `viewport/` | ~5,400 of 6,900 | all but the grain maths | store and three-stdlib probes; no browser |
| Units, cut list, nesting, Buying, design checks | 4,500 | all but `diagram.ts`, `PartDiagram.tsx` | exhaustive length round trips; 1,500 nesting and 600 purchase fuzz cases |

**Verified by me after the reviewers reported:** G1, L1 and L3 were re-run from their reproductions
and behaved as reported. For P3, P4, V2, V3, M1, M6, S1, S2 and S3 I read the cited code and it
matches the report. Everything else stands on its reviewer's evidence, marked per finding:
**E** executed, **R** by reading, **B** needs one check in a real browser.

**Not reviewed at all (about 35,000 lines):** the geometry core (`bodies.ts`, `holes.ts`,
`curves.ts`, `profiles.ts`, `sweep.ts`, `cuts.ts`), the tree and link modules (`tree.ts`,
`treeEdit.ts`, `links.ts`, `shapes.ts`), box joints and dovetails, the whole tenon / mortise /
apron / stretcher / cam family, lean, drawings and Plans, the AI converters under `document/`
(`generated.ts`, `refineDesign.ts`, `featureCarry.ts`, the `*World.ts` files), 21 panels and
sheets, and the test suite itself. Section 5 is the plan for these.

**Reproductions:** the reviewers' throwaway tests (about 120 files) are archived at
`tmp/code-review-2026-11-22-repros.tar.gz` (gitignored). Each folder has its own vitest config with
absolute imports into the repo; some need a `node_modules` symlink to the repo's, which the archive
leaves out. Unpack them outside the repo, or `npm test` will pick them up.

## 3. Findings

IDs are stable for reference. Line numbers are at `38c161df`.

### 3.1 Load, save and persistence

| ID | Where | Finding | Ev. |
|---|---|---|---|
| **L1** | `storage/browser.ts:472-474`, `App.tsx:587-596` | Deleting the open project picks the next row without checking it loads, returns `createDocument(next.name)` when it does not, and the autosave then writes that empty document over the unreadable project's key. Reproduced: project B (saved by a newer build, 2 parts) became schema 44 with 0 parts 800 ms after deleting A; no banner, indicator "Saved locally". `openLibrary` already walks to the first loadable project and never writes over an unreadable one. This is the rollback case the version gate exists to protect. | E (re-run) |
| **L2** | `App.tsx:363-371, 422-455`; `browser.ts:84-85, 371, 483` | `flushAutoSave` clears the pending write before attempting it and never re-arms on failure; the switch handlers do not check that the flush succeeded; `_available` is one "last write succeeded" flag, so a later small write (`setActiveProject`, a duplicate, a Generate run finishing) sets it true again. At quota: edit, switch project, and the edits are gone under "Saved locally". | E |
| **L3** | `App.tsx:373-390` | The autosave effect arms on `replaceDocument`, so boot rewrites the active project and opening a row rewrites that one, with no edit. Reproduced: a schema-6 project was stored at 44 with `savedAt` bumped after page load alone. Consequences: rollback strands every project **opened** since a bump, not only those edited (`CLAUDE.md`'s rollback line says "saved"); whatever a new loader drops is persisted on first open; `savedAt` means "last opened", which feeds L1's choice of next project. | E (re-run) |
| **L4** | `document.ts:631-678, 1379, 1458`; `treeRepair.ts:32`; `App.tsx:610-631` | The loader bounds per-row counts but not magnitudes, row totals or instance fan-out (`MAX_MAGNITUDE` is applied to AI output only). Files that load cleanly: a curved part 1e12 wide (`boardEdges` did not return in 40 s); 40 rows of 500 holes, 8 KB (`partGeometry` 85 s); 17 definitions each placing the next twice, 4 KB (65,537 parts). Import activates the project before first render, boot opens the active project, and there is no error boundary in `src/`, so the app is frozen on every reload. | E timings, R lock-out |
| L5 | `App.tsx:246-296`, pinned by `App.test.tsx:560-581` | The restore's "edit wins" branch adopts `activeId` but keeps the scratch document, and autosave writes the scratch into the stored project's slot. The test asserts exactly that. Unreachable on today's synchronous adapter; on the slower backend the comment anticipates, one click before restore resolves replaces the real project. | R, latent |
| **L6** | `browser.ts:203-253` vs `358-369` | `adopt` and `addUntitledProject` leave the project key behind when the index write fails (`createProject` removes it). Adoption retries on every boot, so each boot adds another copy of the legacy document and tightens the quota that caused the failure. | E |
| **X1** | `App.tsx:373-390` | Closing the tab inside the 600 ms debounce drops the last edit: there is no `pagehide` / `visibilitychange` flush. `autoSave`'s body is synchronous on this adapter, so a flush on `pagehide` would close the window. Not in `docs/follow-ups.md`. | R |
| **X2** | `storage/browser.ts` | No `storage` event listener: two tabs on one project are last-writer-wins on the whole document. The index is safe (re-read before every write, fu 160). | R |
| L7 | `document.ts:1693-1696`, `units/length.ts:116` | `units.precision` accepts any positive finite number; the formatter is right only for powers of two. `3` prints 3/4" as `2/3"`, `0.001` prints every length as `0"` and merges cut-list rows. Hand-edited or imported file only. | E |
| L8 | `document.ts`, sibling validators | Deviations between validators that should agree: `takeId` re-mints band-type and hardware-type ids although `Band.type` and `HardwareUse.type` reference them (a type id containing `/` loses every use; contradicts inv 33); a tilt past 45° drops a hole row but is kept on a mortise, even at 1e300; `headProblem`'s semantic faults drop a well-formed row (against "faulted but well-formed is KEPT"); a bore diameter of 1e300 is kept while a head of 10001 drops; a stray `material` drops a face slot whole but only the field on a miter slot; a round tenon, a rect tenon and a dovetail on one end all load; a profile whose `run` is an array refuses the whole document as "saved by a newer version". | E |
| **L9** | `units/length.ts` `parseLength`; three price parsers; `store.ts` `edit()` | Found in R4. Text too long for a double (400 typed or pasted digits) parsed to `Infinity` and reached the store from every length field (Length, Width, Position, a cut, a hole) and every price field; the next load REFUSED the whole project ("invalid length — must be a positive number"). The store accepted `NaN`/`±Infinity` from every raw-number action. **Fixed in R4** (fu 874): non-finite text is unparseable, and `edit()` refuses a document holding a non-finite number. | E |
| L10 | `document.ts` `validateCuts` | Found in R4. A rectangular cut a shrink left past the part was kept in the session but CLAMPED on load: a reload deleted a cut wholly past the end or narrowed one straddling it, so growing the part back no longer restored the joint (fu 178's ruling). The only feature that clamped; the fuzz found no other. **Fixed in R4** to the user's ruling (kept as stored). | E |

Sound under test: `migrateDocument` threw nothing but `DocumentError` across 9,000 fuzzed
documents, emitted no non-finite number, is idempotent, and is not polluted by `__proto__` keys or
cycles. The index refusal rules and write-verify-commit held apart from L1, L2 and L6.

### 3.2 Viewport and the gesture model

| ID | Where | Finding | Ev. |
|---|---|---|---|
| **V1** | `viewport/Gizmo.tsx:138-140, 224-241`; `panels/DimensionField.tsx:170-196` | three-stdlib fires the gizmo's `mouseDown` from `pointerdown`, before the browser's `mousedown` blurs the focused field. The field commits on that blur; the proxy sync is blocked by the `dragging` guard; mouse-up then commits from the stale proxy. Type Length 30 on a 24" board at x = 0 and press a handle: the part ends at x = −3 (it grew about its centre, against inv 2). A typed Position is reverted. Both writes share one undo entry. Found independently by two reviewers. Same class as fu 208, which was closed for undo/redo only. | E arithmetic, **B** event order |
| **V2** | `Gizmo.tsx:228`; `panels/Toolbar.tsx:92-93`; `store.ts:2521` | `gesturing` is one boolean with two owners. With the project-name box focused, a gizmo press runs `beginGesture`, then the box's blur runs `endGesture`, and every step of the drag pushes its own undo entry. A 4" drag is 64 entries against `HISTORY_LIMIT = 50`: all earlier history is evicted. | E store half, **B** event order |
| **V3** | `Gizmo.tsx:182, 219` | drei 10.7.7's `<TransformControls>` never calls the controls' `dispose()`, and R3F never disposes a `<primitive>`. Each time the selection empties (and on M/T, explode, Save image, a projection toggle) a whole controls instance leaks: 81 geometries, 31 materials, three DOM listeners, and a `getBoundingClientRect` on every later canvas pointermove. | R, sizes E |
| **V4** | `Gizmo.tsx:172-177` | Pressing M or T while holding a handle leaves `OrbitControls.enabled` false: no orbit, pan or zoom until a complete gizmo drag. `setTool` is not gated on `gesturing`, unlike `setExplode`, delete, undo and hide. | E mechanism |
| **V5** | `Gizmo.tsx:20-25, 184-214, 240` | `dragTarget` snaps all three coordinates of a single non-leaning part, not only the dragged axis, and `onMouseUp` always commits. A part placed exactly off-grid (snap move, typed position, 23/32" stock) is moved onto the grid by an unrelated drag, or by a still click on a handle, with an undo entry. An inv 25 question; the still-click write is the clearer defect. | E |
| **V6** | `LiveDims.tsx:27-51`, `PlacedDims.tsx:37-78` | Every document change gives each drei `<Line>` fresh `points`, so its geometry and `LineMaterial` are disposed and the shared shader program is destroyed and recompiled, on every step of a drag (Live sizes is on by default). `dimDraw.ts:5` says nothing allocated per render may reach drei. | R, cost unmeasured |
| V7 | `Viewport.tsx:673` | Save image keeps the armed stretch plane: `<StretchGuide />` is the only tool chrome not gated on `clean`. | R |
| V8 | `TapeTool.tsx:128-155, 286` | The inactive Tape tool calls `setHovered(null)` on every document change, an unconditional store write, so every selector runs twice per edit. | R |
| V9 | `MoveTool.tsx:66` | Move's hover is local state and is not dropped when the document changes under a still pointer (Delete, undo, hide): the marker stays in empty space. Cosmetic; the click re-picks. | R |
| V10 | `TapeTool.tsx:246` | With Guides off, the Tape tool still places guides that are not drawn, each an undo entry. Possibly intended. | R |

Sound: `BoardMesh` disposes all four geometry memos; inv 12, inv 3 and inv 10 hold; every
app-registered listener is removed; pure-helper boundary arithmetic is guarded.

### 3.3 Store

| ID | Where | Finding | Ev. |
|---|---|---|---|
| **S1** | `document/treeEdit.ts:440`, `shapes.ts:52`; symptom `store.ts:1193, 2060` | `lowerEdit` tests `cur.cuts !== ref.cuts`, and for a linked part `ref` is a fresh `resolveBoard` copy, so the test is always true. Any same-value write to a linked part makes a new document: an empty undo entry and a wiped redo stack. A still click on the gizmo of a linked part does it (V5). Nine patch kinds reproduce; plain parts are clean. Every no-op guard in the store assumes "nothing changed returns the same document". | E |
| **S2** | `store.ts:3667`; `shapes.ts:93` | `unlinkBoards` calls `dissolveShapes` bare; every other caller wraps `pruneShapes`. Unlinking all users of a link at once leaves a zero-user Shape until reload: its custom material stays in the project (inv 49), and autosave and export carry a document the loader will change. | E |
| **S3** | `store.ts:968-976` | `rectTenonHit` compares fault kinds, not hits. A rect tenon that already has a kept `clear` fault accepts a new collision: Add mortise into its zone writes, where on a clean tenon it refuses. `addedRectTenonFaults` keys by hit to avoid exactly this. Reaches five actions. | E for `addMortise` |
| S4 | `store.ts:2573-2592` | `updateCut` has no no-op guard; its seven siblings do. Only `DimensionField`'s own skip prevents an empty undo entry today. | E |
| S5 | `store.ts:2434`; `Toolbar.tsx:94` | `setDocumentName` stores `''` per keystroke; the loader turns `''` into `Untitled`. The project menu shows a blank row whose button reads "Delete ". | R |
| S6 | `store.ts:2079-2085` | `applyMaterials`' assign path does not filter unused upserts; the plain path does. No UI route today. | E, latent |
| S7 | `store.ts:396, 754-865` | Sibling actions disagree on what they return. Six return `null` for both success and a silent no-op, so four panels run the planner a second time to tell them apart. `boreLegSockets` returns refusal and success note as the same string, and `Holes.tsx:403` shows both as an error. | R |
| S8 | `store.ts`, many | The mid-gesture gate is on newer actions only (`addDimension` gated, `removeDimension` not; `deleteBoards` gated, `removeGuides` not). No reach today. | R |
| S9 | `store.ts` `addProfiles`, `applyMaterials`, `setUnitsDisplay` | Found in R4, latent (the UI never sends these): the store stores a thumbnail profile with `depth >= size`, a custom material whose id does not match `CUSTOM_MATERIAL_ID`, and any string as a units display; the loader drops or refuses each. The panels guard all three. If closed, reuse the loader's own row predicate (one home). | E, latent |

Sound under fuzz: `edit`, `applyHidden` and its run entry, `restore`, group/ungroup re-keying,
held-point judging, selection.

### 3.4 AI features

| ID | Where | Finding | Ev. |
|---|---|---|---|
| **G1** | `generate/joints/unjoin.ts:112-153` | `readJoints` runs its grow-joint pass before its rabbet pass and reads a rabbeted thin panel as a dado whenever the panel's end section lies inside a receiver. For a cabinet whose back is wider than tall (36 × 30), or square, **Refine refuses the output of Add joinery's own built-in defaults**: "joinery was run twice, or a joined part or cut was edited by hand", no repair offered. The standard tall bookcase fails the same way when the model picks equal rabbet and dado depths; it passes at the defaults only because they differ. 83 of 150 random valid choice sets on the bookcase were refused. Every back in the test fixtures is taller than wide. | E (re-run) |
| **G2** | `generate/run.ts:378-387` | A joined Refine cancelled or failed during its joinery stage loses the design stage's spend: one paid call then Cancel shows no cost; three paid calls then an auth failure reports a third. fu 168 closed this for the single-loop path only. | E |
| **G3** | `useJoinery.ts:56-58` | The catch hard-codes `costUsd: null`; the other two hooks call `spentOnFailure(e)`. | E |
| **G4** | `storage/browser.ts:597-611`, `SettingsDialog.tsx:32-34` | Nothing reconciles a stored `model` with `CLAUDE_MODELS`. When an id is retired, Settings shows the default as selected, every call fails with a raw 404, Add joinery quietly falls back to built-in rules, and every estimate disappears. | E display, R rest |
| G5 | `App.tsx:989-997`, `useRefine.ts:75`, `useJoinery.ts:69` | Refine and Joinery runs may outlive their dialog, but nothing outside it shows them and reopening calls `reset()`: a failure, its cost and its notes are gone. Generate keeps its rows. | R |
| G6 | `run.ts:257-261, 408` | A joined Refine whose joinery call failed silently uses built-in joints; `JoineryDialog` discloses the same event. | R |
| G7 | `SettingsDialog.tsx:48-72` | `save()` awaits the key check with no guard for the dialog having closed: the key is saved anyway and `onClose` fires a second time, closing whatever dialog was opened since. | E |
| G8 | `llm/anthropic.ts` | A refusal throws before `usage` is read, so a billed call is not counted. A stop reason other than `refusal` / `max_tokens` is parsed as text and retried three times. A mid-stream network drop lands in `other` with the browser's raw text. A response served by the fallback model is priced as the requested one. The SDK's default `maxRetries: 2` is not overridden, so one call can be three HTTP attempts. | R, SDK source read |
| G9 | `generate/concepts.ts:24`, pinned by `concepts.test.ts:50` | The batch planner is still told "no curves"; the main prompt has authored curves since fu 363. A batch run's concepts exclude what each run may draw. | R |
| G10 | `run.ts:516, 551-557` | A site offered only `butt` is still sent to the model: a project whose only sites are like that makes a paid call that can only answer "butt". The comment at 482 says such a site is never sent. | E |
| G11 | `run.ts:133` | `keepBestOnError` is passed by Add joinery only. In Generate (ruled, joinery spec) and Refine (no ruling found), a transient error in a repair round discards a usable, paid attempt. | R, decision |

Sound: no call after Cancel, close or unmount; a hard ceiling of 4 calls per loop (13 per batch of
three); no path exposes the API key. There is no token or dollar budget, and Generate, the largest
spender, is the only dialog with no estimate.

### 3.5 Miter and slot joints

| ID | Where | Finding | Ev. |
|---|---|---|---|
| **M1** | `document/dowelledMiters.ts:490-494` vs `:510` | `dowelPlan` builds its trial parts before `oneTargetPerGroup` rewrites the planned rows; Spline, Key and Biscuit build them after. On a frame with two Shape-linked members the output assertion **throws** out of the click handler (24 of 168 order × link arrangements; nothing written, no message). On a frame with mirror-linked stiles it refuses with `dowelLinkSplit` in 144 of 144 runs where Spline and Key plan. A one-line reorder fixed the 144 on a scratch copy. | E |
| **M2** | `document/biscuits.ts:349-355` | Biscuit stations are rounded in part `a`'s stored frame. On a frame miter the face run is off the grid, so equal corners get different numbers: the stock symmetric frame reads `1-13/16"` at some ends and `1-3/4"` at others, 0.05" apart. With mirror-linked stiles the action refuses in 8 of 24 part orders. The spec already replaced this rule across the slide (BI-R9) but kept it along the run. | E |
| **M3** | `document/miterSlots.ts:74-78` | `canonical` sorts miter slots by end and station only. Doubled rows put two slots at one end and station, so their order depends on which part was side 0, and `agree` compares by index: refusals rise from 8 to 12 of 24 orders. The face-slot twin sorts on every field. | E |
| **M4** | `splines.ts:489`, `dowelledMiters.ts:262`, `keyedMiters.ts:424`, `biscuits.ts:349` | The four planners round from four different references. The world-lower ones make two placements of one definition plan different stored numbers when a dimension is off the grid, and the action refuses "linked, but their corners would give them different …": a 23/32" frame placed twice with one turned 180° refuses Dowel; a 4-1/32" sleeve refuses Spline and Dowel. | E |
| M5 | `miterSlots.ts:402-411`, `biscuitSlots.ts:219-222` | `slotPlanes`' biscuit branch is unreachable in production and `faceSlotPlanes` has no production caller; their comments, and `CLAUDE.md` inv 68 ("through `slotHull`/`slotPlanes`"), describe readers that no longer exist. | R |
| M6 | `biscuitSlots.ts:66-72` | The size comparator uses `Number(x.biscuit)`, which is `NaN` for `H9` and `FF`: it returns 1 both ways, so the "ONE canonical order" depends on input order for slots tied on everything else. | R, confirmed in node |
| M7 | the five panels | Count bounds are hard-coded in every panel (`1..8`, `2..8`, `1..24`) while the planners' limits are private constants. A blank Count means "1" in Spline and "computed" in the other four, under the same `Auto` placeholder. | R |
| **M8** | `document/biscuits.ts` `buttBiscuitPlan`, reached by Biscuit again (butt) | Found in R4, **for R5**. The planner's output assertion THROWS out of the click handler ("… are not a biscuit joint"), as M1 does, when a duplicated apron sits where the original was and both share one leg's face slot. Repro document: `tmp/code-review-2026-11-22-R4-biscuit-again-throw.json` (`biscuitButtsAgain(all ids, { size: null, count: null })`). | E |
| M9 | `dowelledMiters.ts` (dowels on a miter face), `cutlist.ts` grouping | Found in R5. Two UNLINKED copies of a frame, one MIRRORED, split into separate cut-list rows (1 and 3, not 4): a dowel on the 45° face has irrational stations and the mirror round trip leaves them a few ulps apart; inv 40 groups exactly. Predates R5. | E |

Sound: the three fault deciders reported no false "clean" across 20,098 clean verdicts checked
against sampled true volume. The duplicated private helpers agree, and no caller depends on `-0`.

### 3.6 Panels and the App shell

| ID | Where | Finding | Ev. |
|---|---|---|---|
| **P3** | `panels/CutList.tsx:122-125` | Saw kerf is the one document-writing field outside any `EditLock`. While exploded, `setKerf` returns silently and the field treats that as accepted: it shows `1/4"` while the document holds `1/8"` and every layout is packed at 1/8". | E |
| **P4** | `textEntry.ts:9-17`, `App.tsx:658` | `isTextEntry` is true for every `INPUT` and `SELECT`, and selects, checkboxes and sliders keep focus after a change. Change Turn, Posture, Grain, Material or Mirrored, or drag Explode, then press Ctrl+Z: nothing happens. Delete and Escape are dead too, until a click elsewhere. | E |
| **P5** | `panels/MaterialsDialog.tsx:86-119`, `materialsDraft.ts:68-96` | By-the-piece stock sizes are shown at 1/64" and re-parsed on every Save, with no "untouched keeps its stored value" rule (both sibling modules have one). `19 mm × 140 mm × 2400 mm` is rewritten to 0.75 × 5.515625 × 94.484375 by any later Save, even one that only adds a hardware type. "Use library version" has the same loss and its "Differs from your library" note never clears. | E |
| P6 | `panels/AngleCuts.tsx:232-237` | A taper's two typed fields use a plain `max`, where miter, bevel and chamfer refuse only an edit that makes an existing overrun worse (fu 296). Reducing a kept, overrunning taper from 3" to 2.7" is refused. | E |
| P7 | `CutList.tsx:89-95` | The sheet's Escape listener has no text-entry test: Escape in the kerf field reverts the draft and also closes the sheet. | E |
| P8 | `bandTypesDraft.ts:88-89` vs `hardwareTypesDraft.ts:57-60` | Band types key names on raw text but store `cleanName(name)`; hardware keys on the cleaned name. `A>B` and `A›B` save as two band types with one name, and duplicate React keys follow. | E |
| P9 | `App.tsx:1077-1079` | The three Properties routes into Materials & prices do not record the opener: Cancel leaves focus on `<body>`. | E |
| P10 | six components | The draft-field protocol (invs 5, 9) is implemented six times. `AutoField`, `LengthField` and `TailsField` have no adopt effect, so a units switch leaves `1/8"` in a metric project until touched. `FittingsField` is the only field where Escape does not abandon the draft. `CutRow` remounts all five fields on a refusal instead of returning the sentence, discarding the typed text. | R |
| P11 | `CutList.tsx:145` | Group sections are keyed by label, but groups are keyed by material id; two custom materials with one label give duplicate keys. | R, plausible |

Sound: hooks order, selectors, listeners, list keys and label wiring across the 30 files read.

### 3.7 Bench numbers and design checks

| ID | Where | Finding | Ev. |
|---|---|---|---|
| **N1** | `document/designCheck.ts:343, 354-356` | `isHeld` clauses (a) and (c) lack the "held without me" test that only the top-face branch has. A plank resting 1/16" on a cabinet's edge with 39-15/16" overhanging passes. A hanging panel passes once a 1" block that hangs only from the panel is added. A cantilevered shelf stops being reported when a strip is put under it; only the strip is blamed. `checkDesign` gates Generate, Refine and Joinery. Changing (a) or (c) touches inv 39's PROHIBITION. | E, decision |
| **N2** | `document/cutlist.ts:608, 615`, `labels.ts:71` | The nominal tag ignores grain. A 24 × 3-1/2 part with grain across reads `1×4` on the cut list and its label while Buying says "glue up from 3 strips … no pine stock is 24" wide". A 3-1/2 × 24 part with grain across, physically a length of 1×4, gets no tag while Buying says "Buy 1 × 1×4". | E |
| N3 | `document/purchase.ts:175`, `nesting.ts:172` | Imperial stock fit is exact while the same part reads as fitting: a 96.01" part reads `96"` and Buying asks for a 10′ board without saying why. Metric got "fits when it reads no more than the stock". Partly ruled (fu 354, 359). | E, decision |
| N4 | `purchase.ts:94` | `validateShop` drops a malformed stock row and still reports `ok`, against its comment: rows of the price list vanish and the damage notice never fires. | E |
| N5 | `purchase.ts:364` vs `:393-437` | One unpriced size makes a whole material's cost `null`, leaving its priced sizes out of the estimate; tape and hardware sum what is priced. | R |
| N6 | `units/length.ts:120-134` | Imperial prints `-0"` for a tiny negative; metric deliberately prints `0 mm`. `length.test.ts:203` pins `-0"`. | E |
| N7 | `units/length.ts:12, 49` | The parser reads `″` but not `′`, which `stockLengthText` prints (`8′`). Nothing re-parses that text today. | E |
| N8 | `purchase.ts:289` | Glue-up strip sizes print to the nearest tick; every other blank rounds up. The 1/8" jointing allowance absorbs it. | R |

Sound under execution: every tick at precisions 2–64 and every mm round-trips through
format and parse; nesting lost, overlapped or misplaced no part in 1,500 random groups; Buying
lost no part and its costs summed in 600 random projects; cut-list grouping follows invs 18 and 40;
totals agree across copies, mirrors and links; no inch value under a mm label.

## 4. Hygiene

### 4.1 Dead and needlessly exported code

From `knip` (default and production mode), each surprising name checked against the source.

- **No unused source file and no unused dependency.** Every non-test file under `src/` is
  reachable from `main.tsx`.
- **An unlisted dependency:** `three-stdlib` is imported directly by `Gizmo.tsx`, `GuideLines.tsx`
  and `OriginAxes.tsx` but is not in `package.json`; it arrives through drei. A drei upgrade can
  change or remove it. V3 and V4 depend on its internals, so it should be a pinned direct
  dependency.
- **Referenced nowhere, tests included (2):** `BAND_FIELDS` (`bandModel.ts:18`; `sameBands` is
  hand-written, the one inv 40 table nothing reads), `KEY_PLACEHOLDER` (`keyText.ts:145`;
  `KeyMiters` reuses `SplineMiters`' `AutoField`, which hard-codes `SPLINE_PLACEHOLDER`).
- **Exported functions only tests call (28).** Leftovers and test seams: `APRON_CONTAINERS`,
  `apronTurnedLeg`, `faceSlotPlanes`, `curveSilhouettes`, `runoutSilhouettes`,
  `dovetailZoneRefusal`, `mirrorInPlace`, `jointOverlapNotes`, `throughRelation`, `insideMortise`,
  `judgedPath`, `profileWasteContains`, `localCapPieces`, `throughSplineSpan`,
  `sweptWasteStations`, `layoutSingle`, `gizmoWorldSize`, `legTenonPlan`, `cutLabel`, `bodyVerts`,
  `profileEdgeName` (re-export), `CLEAR_WORDS` (re-export), `bandOn` (the `bandModel.ts` one; the
  panels use `banding.ts`'s), and the two `…ForTest` hooks in `bodies.ts`.
- **Three of those 28 are names the invariants cite as the production path.** `boardEdges`
  (`bodies.ts:1349`, "the ONE name every edge drawer reads", invs 16 and 47), `holeDrawingSegments`
  (inv 47) and `weightOf` have no production caller. Production reads `partGeometry(b).edges`,
  `holeDrawingTagged` and `selectionWeight` / `coreWeight`. Each is a thin wrapper over the shared
  code, so the tests written against them still cover the real path, but the comment and the two
  invariants name functions nothing calls.
- **Over-exported:** 100 names are used only inside their own file, and 229 more are used inside
  their own file and imported only by tests. 108 exported types have no production importer.
- **The `document.ts` barrel re-exports 118 names that no production file imports through it**
  (their users import the home module directly). The barrel hides which module owns what.
- **Aliases (knip "duplicate exports"):** `biscuitAlready` under four names in `biscuitText.ts`,
  `keyAlready` / `splineAlreadyKeyed` in `keyText.ts`, `profileSilhouettes` / `runoutSilhouettes`
  in `curveDrawing.ts`.
- **Five one-off scripts under `docs/`** (`diagram-overlap-sweep.js`, `snap-hues/*.mjs`) are
  imported by nothing; they read as records of past checks, not app code.
- **Store:** `canUndo`, `canRedo`, `updateHoleRow` have no production caller.
- **Storage seam:** `capabilities`, `listRecent`, `RecentEntry`, `StorageCapabilities`.
- **Unreachable branches:** the `side === 1` half-lap branches (`recipes.ts:168, 553, 607`);
  `choose.ts:286`'s `Math.min` is always 0.25; `SplineMiters.tsx:101`'s second clause;
  `slotPlanes`' biscuit branch; the unused default parameters of `validateMiterSlots`,
  `validateMiterKeys`, `validateCurveCuts`, `dovetailCorners`, `boreLegSockets`.
- **CSS:** no unused selector. `--walnut-600` is defined and never used. `className="add-cut"` is
  on 20 buttons with no rule in any commit; 14 other class literals have no rule.
- **Repo:** `sloyd-live.png` is tracked and referenced nowhere. `tmp/` is not in `.dockerignore`.

### 4.2 Duplication

- **Vector helpers.** `dot` is defined privately in 22 files, `sub` in 15, `cross`, `unit` and
  `add` in 6 each, while `hulls.ts` exports `dot`, `cross`, `unit`, `len`, `at`. The copies agree
  today; `hulls.unit` normalises `-0` and the private ones do not.
- **Tolerances.** `EPS = 1e-9` is declared in 28 files and five more alias `HOLE_EPS`; there are
  446 inline `1e-9` literals and 56 of `1e-12`. `TOUCH` (1/32) has two same-valued twins under
  other names (`THROUGH_TOLERANCE`, `PLANE_TOLERANCE`).
- **Other repeated definitions:** `flip` ×10, `cap` ×9 (seven index `s[0]!` and throw on `''`),
  `canonical` ×6, `meets` ×6, `deepFreeze` ×4, `AXES` ×12 in three shapes, `DIMS` ×8, an axis-index
  table ×5, `COUNT_MAX = 8` ×3, `PRICE_RE` ×3, `positive` / `nonNeg` / `side` redefined inside
  seven loader validators beside an existing `isPositiveFinite`.
- **Two different constants named `TENON_FIELDS`** (`roundTenons.ts:15`, the inv 40 table, and
  `rectTenonText.ts:267`, field labels).
- **Near-copies that have already drifted:** the three AI hooks (G3), the three AI dialogs (G5,
  G6), the three `*Draft.ts` modules (P5, P8), the five miter panels (M7), the four miter planners
  (M1–M4), `cursorOf` / `rayOf` in `MoveTool` and `TapeTool`.

### 4.3 Structure

- `store.ts` is one 2,785-line closure holding about 280 actions; `App` is one 1,205-line component;
  22 functions exceed 200 lines. `document.ts` is both the loader and a barrel re-exporting most of
  the layer.
- **No ESLint.** Nothing checks hook rules or effect dependencies mechanically. The reviewers found
  no violation in what they read, but 21 panels were not read.
- **Layering:** `panels/` imports `generate/` and `llm/` directly (four dialogs), which
  `CLAUDE.md`'s layer order does not mention. Only the storage seam has a guard test.
- **Comments as history.** In `store.ts`, `App.tsx` and `document.ts`, 37–43% of lines are
  comments, many narrating the fix that produced them ("Finding 3", "fix round 1", "used to").
  The reviewers found about 40 that are now wrong, including ones that state guarantees L1 and L2
  break. `CLAUDE.md` says the narrative belongs in `docs/history.md`.

### 4.4 Stale comments and docs worth fixing on sight

- "Three sizes" of biscuit at `document.ts:849, 870, 1159` and `types.ts:362`; five since schema 44.
- `store.ts:2568, 3788` say `edit()` "unconditionally pushes"; it has returned early since `:1193`.
- `store.ts:424-429, 181-185` name the only writers of `hiddenIds` and `selectedGuideIds`; each
  has others.
- `document.ts:387-424` (`takeId`) says nothing references these ids and that it has three callers.
- `tapers.ts:235` calls the seventh refusal step "the FOURTH"; `refine.ts:100, 110` carry the same.
- `Viewport.tsx:386` says `fadeStrength={0}` turns fading off; the comment at `:426` says that
  setting is the NaN bug. `Gizmo.tsx:28` cites inv 34 for inv 43's rule.
- `length.ts:123` gives the wrong reason for its nudge.
- `docs/versioning.md`: the 15→16 row omits the 500-hole cap; 19→20's "second entry for one type
  dropped" is superseded by 35→36; 18→19 omits two drops.
- `docs/module-map.md` still says `CURRENT_VERSION 27` and `35` in `document.ts`'s entry, and does
  not name `grainTexture.ts`, `grainFaces.ts`, `grainLog.ts`, `gizmoScale.ts`, `textEntry.ts`,
  `FileMenu.tsx`, `UnitsSwitch.tsx`.
- `CLAUDE.md`: the rollback line says projects "saved" at a schema are stranded (L3: opened);
  inv 68 names `slotPlanes` as a decider's reader (M5); invs 16 and 47 name `boardEdges` and
  `holeDrawingSegments` as the drawers' source, and `bodies.ts:1345` says the same (4.1).
- **Size of the rule docs.** `docs/invariants.md` is 518 KB, `follow-ups.md` 989 KB, `history.md`
  744 KB, `module-map.md` 257 KB. `CLAUDE.md` tells every session to read an invariant's full text
  before working in its area; none of these can be read whole in one session, so in practice the
  full text is grepped, not read. That is a standing risk for rules-driven work.

### 4.5 Tests

- All 1,651 "not wrapped in act(...)" warnings in a full run come from three tests in
  `panels/Profiles.test.tsx`.
- Tests found pinning a defect or a stale fact: `App.test.tsx:560-581` (L5), `length.test.ts:203`
  (N6), `concepts.test.ts:50` (G9).
- Fixture blind spots that hid a defect: joinery backs all taller than wide (G1); unlink always one
  part at a time (S2); link tests only "four top rails" and "one definition placed twice" (M1–M4);
  `isHeld` covered on the top face only (N1).

## 5. Plan: targeted reviews

Ordered by what they protect. Each is sized for one session. "Browser" means the user's Chrome over
the tunnel to the dev server, per the deployment rule. R1 is deployed (fu 871); R2 is deployed (fu 872); R3 is deployed (fu 873); R4 is deployed (fu 874); R5a is deployed (fu 875); R5b is deployed (fu 876); R6 is deployed (fu 877); R7–R14 are deployed (fu 878–885); R15 is deployed (fu 886); R16 is deployed (fu 887); R17 is deployed (fu 888); the cleanup round is deployed (fu 889, `d09648c9`).

| # | Review | Scope | Why here | Method |
|---|---|---|---|---|
| **R1** | Persistence failure paths | `storage/`, `App.tsx` 200–650, the four AI hooks' `createProject` calls, the shop and material-library writes | L1, L2, L6 share one root: a single "last write succeeded" flag, and handlers that do not look at the result. The hooks and settings writes behind the same flag were not tested. | Extend the archived jsdom harness (real `App`, real adapter) with a `Storage` that fails on the Nth write; assert after every handler that nothing unreadable was overwritten and the banner tells the truth. Build to D1 and D2 (section 6). **DONE 2026-11-22: deployed as `5433d84c` (fu 871).** |
| **R2** | Gesture ownership and focus | `Gizmo.tsx`, `MoveTool.tsx`, `TapeTool.tsx`, `DimensionField.tsx`, `Toolbar.tsx`, `store.ts` gesture actions | V1, V2, V4, V5 and S8 are one design gap: a blur-committing field and a canvas press interleave, and `gesturing` has two owners. | Browser first: confirm the event order for V1 and V2, then walk every tool's pointerdown against a dirty field and the name box. Measure V3 and V6 with `renderer.info` and listener counts across select / deselect cycles. Fix shape: D4 and D5.  **DONE 2026-11-22: deployed as `f54b5d80` (fu 872).** |
| **R3** | No-op identity through write-back | `treeEdit.ts` (`lowerEdit`, `applyWorldEdits`, `writeBackParts`), `shapes.ts` `resolveBoard`, `links.ts` | S1: every no-op guard in the store rests on "nothing changed returns the same document", and that is false for all linked parts. `treeEdit.ts` (914 lines, 45 commits) was not reviewed. | Property test: for each patch kind × part kind (plain, linked, mirrored, in a definition, nested), a same-value patch returns the identical document. Then read the per-key reference tests. **DONE 2026-11-22: deployed as `916b131c` (fu 873).** |
| **R4** | Store against loader | `store.ts` feature actions, `document.ts` validators | S2 and S5 are "the store writes what the loader changes"; the fuzz found S2 in 80 seeds without exercising any joint, tenon, band or hardware action. Also: nothing stops a non-finite number reaching autosave, where one `NaN` becomes `null` and the loader refuses the whole project. | Extend the archived fuzz with the feature actions; properties: reload is identity, undo then redo is identity, no empty undo entry, every stored number finite. **DONE 2026-11-22: deployed as `c48b192e` (fu 874).** |
| **R5** | Linked and copied parts through every planner | `splines.ts` `oneTargetPerGroup`, the four miter planners, then `boxJoints.ts`, `dovetails.ts`, `cornerPlan.ts`, `stretchers.ts`, `aprons.ts`, `camJoint.ts`, `stretch.ts` | M1–M4 all sit where a plan meets a Shape or a second placement, and the existing tests cover two arrangements. The other planners share the pattern and were not reviewed. `buttBiscuitPlan` was read but never run. | Matrix per planner: link kind (plain, mirrored, definition copy) × part order × world orientation (0°, 180°, mirrored) × on-grid and off-grid sizes, imperial and metric. Assert: plans or refuses with the same answer as its siblings, never throws. |
| **R6** | Joinery read-back and the Refine keep path | `generate/joints/unjoin.ts`, `featureZones.ts`, `repair.ts`; `document/generated.ts`, `refineDesign.ts`, `featureCarry.ts`, `*World.ts`, `*DesignFaults.ts` | G1 shows the read-back is ambiguous for geometry the fixtures never vary. The `document/` half of Refine carries the most rules (invs 41, 56, 61) and was not read. | Property test: any `applyJoints` output over a valid choice set passes `gateUnjoin`, across back aspect ratio, top over or between the sides, insets, assemblies and twin placements. Then a line-by-line read of the keep path. |
| **R7** | Geometry core: correctness and bounds | `bodies.ts` (1,464), `holes.ts`, `holeFaults.ts`, `curves.ts`, `profiles.ts`, `profilePath.ts`, `sweep.ts`, `cuts.ts`, `angleCuts.ts`; memo keys in `viewport/grainTiling.ts` | Unreviewed, and L4 shows it has no bounds of its own. The viewport reviewer left an untraced lead: `curvedPart`'s cache is keyed on bodies shared by every part with one `geometryKey`, yet its planes read `board.bands`, so two unlinked twins that differ only in banding may share an entry. | Read with a bounds lens (what input makes each loop unbounded), fuzz `partGeometry` on valid-but-extreme parts with a time budget, chase the cache-key lead to a visible symptom or rule it out. Caps and boundary: D3. |
| **R8** | Support and overlap rules | `designCheck.ts`, `leanContacts.ts`, the joint recognisers it calls | N1: the "held without me" reasoning was applied to one face of three. Clause (d) and the leaning rests were read, not run. This check gates every AI result. | Adversarial fixtures per clause, including real pieces (the stool, the hall table). Rule change: D6. |
| **R9** | What is printed | `diagram.ts` (810), `PartDiagram.tsx`, `drawing.ts`, `plans.ts`, `planDims.ts`, `section.ts`, `sectionView.ts`, `curveDrawing.ts`, `holeDrawing.ts`, `PlanFigure.tsx`, `plan*.ts`, `PlansSheet.tsx`, `SheetLayout.tsx`, `LabelsSheet.tsx` | The numbers a person carries to the bench; about 5,000 lines nobody read. Invs 19, 47, 51 and 65 can only be checked here. Fits the Plans session already queued (fu 654). | Read for measured-string-equals-drawn-string and metric labels, then a browser pass and a real print. |
| **R10** | Tenons, mortises, legs, aprons, stretchers | `aprons.ts` (1,780), `stretchers.ts`, `legSockets.ts`, `mortises.ts`, `rectTenons.ts`, `mortiseFit.ts`, `mortiseJoints.ts`, `tenonGrow.ts`, `roundTenons.ts`, `tenonJoints.ts`, `camBolt.ts`, `camJoint.ts` | About 7,500 unreviewed lines built the same way as the miter family, where every sibling comparison found drift. `apronRefitPlan` (314 lines) and `refitPlan` (169) are parallel implementations. S3 is already in this area. | The miter review's method: line the planners and refit paths up side by side, fuzz the fault deciders against sampled true volume, run R5's matrix. |
| **R11** | Corner joints | `boxJoints.ts`, `dovetails.ts` (946), `dovetailModel.ts`, `cornerPlan.ts` (772), `resizeEnd.ts`, `jointClear.ts`, `jointOverlap.ts`, `leanKeep.ts` | Unreviewed; `cornerPlan.ts` has 10 fix commits and `planCorners` is 330 lines. | As R10. Complement and partition properties (invs 61, 62) under random parameters. |
| **R12** | Grain through the numbers | `cutlist.ts`, `labels.ts`, `nesting.ts`, `purchase.ts`, `nominal.ts` | N2 suggests `grain: 'width'` and `'thickness'` reached Buying but not naming. | For each grain value, compare row dimension order, nominal tag, label text, sheet `turned` and glue-up notes for one part. Small. |
| **R13** | Field contracts in panels | `DimensionField.tsx` and every `onCommit` caller; the six draft-field implementations; `MaterialsDialog.tsx` with its three draft modules | P3 is one case of "a void return means accepted"; `setHardware`, `setHoleHardware`, `setSection` and write-back refusals were named as likely others. P5, P8, P10. | Enumerate every store action a field can call and whether it can no-op silently; one failing test per case. Then the dialogs' round trips at display precision. |
| **R14** | Panels not read | `ActionBar`, `AlignSection`, `Apron`, `BoxJoints`, `Stretcher`, `StretchSection`, `GuidesList`, `DimensionsList`, `DimensionsFooter`, `ViewsList`, `MaterialDefinition`, `DovetailBench`, `CamJoint`, `CopyInRow`, `ViewportControls`, `curveRefusal.ts`, `bandingRefusal.ts`, `Profiles.tsx`' run geometry | Unread, and nothing checks hooks mechanically. | Hooks, drafts, listeners, keys, as section 3.6. Do D11 (ESLint, hooks rules only) first and triage its report here. |
| **R15** | The test suite | The suites for the modules in R1–R11, hardest first | Three tests pin a defect; four fixture blind spots hid one. `CLAUDE.md` already records plan-supplied tests that could not fail. No reviewer audited tests. | Mutation sampling by hand, per the working agreement: for each module, break its top refusals, orderings and bounds one at a time and record which mutations no test notices. Also list every fixture family and what it never varies. |
| **R16** | The Claude client | `llm/anthropic.ts`, `estimate.ts`, `run.ts`' constants, `SettingsDialog.tsx` | G4, G8. Model ids, prices, the beta header, effort and token ceilings are hard-coded and cannot be judged from the code. | Check against the current API documentation; decide how a retired id and an unpriced model should read. |
| **R17** | Deploy and dependencies | `Dockerfile`, `nginx.conf`, `security-headers.conf`, `package.json` | Not examined beyond a read. Base images are unpinned (`node:24-alpine`, `nginx:alpine`). | `npm audit`, `npm outdated`, pin or digest the images, confirm the CSP against what the bundle requests. Needs network. |

**A cleanup round, not a review (do after R1–R4, so fixes do not collide with it):** delete the
confirmed-dead code in 4.1; fix the stale comments in 4.4; move the vector helpers and the shared
tolerance into one leaf module each; one `cap`; export the planners' count limits to their panels.
Add `three-stdlib` to `package.json` as a pinned direct dependency, and delete the 118 unused
re-exports from the `document.ts` barrel.
The "byte for byte as before" invariants make the vector move riskier than it looks (`-0`), so it
goes in under the existing identity tests, one family at a time. Add two guard tests so it stays
clean: layer-order imports, and "no export without a production importer" with an allow-list.

## 6. Decisions

The owner delegated these on 2026-11-22 ("just use your best judgement"). They are Claude's calls,
recorded here so a later session does not re-open them or resolve them a different way silently.
Each names what to confirm before building on it; a decision whose check fails comes back to the
owner. Four of them change an invariant or a spec ruling (D5, D6, D8, D13) and must be written into
`docs/invariants.md` in full and `CLAUDE.md` condensed when they ship.

| # | Question | Decision | Why | Check first |
|---|---|---|---|---|
| **D1** | L3: is a load a save? | **No. A load writes nothing until the first edit.** Autosave arms only when the document differs from the one last loaded or written. L1 is fixed independently: `deleteProject` walks to the first loadable project as `openLibrary` does, and never returns a blank document for an unreadable one. L5: when an edit beats the restore, the scratch becomes a new project; it is never written into the stored project's slot. | It is what `CLAUDE.md`'s deployment and rollback rules already assume. It removes L1's destructive write and stops `savedAt` meaning "last opened". Migration is idempotent and reruns on every load, so nothing is lost by not persisting it. | Inv 29's full text (the matched-pair thunk and the `activeId` dependency must survive). `App.test.tsx:560-581` pins the L5 behaviour and changes with it. |
| **D2** | L2, X1, X2: failed and missed writes | **A failed flush keeps its pending write, retries, and blocks the switch** (the user stays on the project with the banner up). "Unsaved" is tracked per open project in App, not read off the adapter's last-write flag. **Flush on `pagehide` and on `visibilitychange` to hidden.** **Second tab:** on a `storage` event for the open project's key, show a banner and stop autosaving from this tab until reload; no merging. | Each is the smallest change that makes the indicator true. Blocking the switch is the only option that cannot lose the edit. A merge would be a feature; a refusal is a fix. | Inv 7 (`autoSave` never throws) and inv 32 (the switch token: "never decline a second click" is about superseding, and a blocked switch must still let a later click win). |
| **D3** | L4: bounds on a loaded file | **Cap at load, and add a root error boundary.** Sizes and positions past `MAX_MAGNITUDE` are treated exactly as a non-finite one is today. Total holes per part and total expanded parts per document get a cap that refuses the document with a plain sentence. The boundary offers the project menu and a raw export of the open project. **No schema bump.** | A hang is not catchable, so the caps are the real fix and the boundary covers what the caps miss. `CLAUDE.md`: a content-keyed refusal needs no bump, and no honest project is near the caps. | Pick the caps from measurement in R7 (the largest real project, times a wide margin), not from this document. Record them in `docs/versioning.md`. |
| **D4** | V1, V2: field blur against a canvas press | **Both.** (a) A capture-phase `pointerdown` on the canvas wrapper blurs the focused text field before three-stdlib sees the event, so the draft commits and the gizmo starts from the committed document. (b) The project-name box stops using the shared gesture flag and commits once on blur or Enter, as `NameField` does; an emptied name reverts (this also fixes S5). | (a) removes the interleaving for every tool at once. (b) removes the second owner of `gesturing`, which is the simpler way to make it single-owner than scoping it. | R2's browser pass must confirm the event order and that the capture-phase blur lands before `TransformControls`' handler. Inv 5 and inv 9 for the name box. |
| **D5** | V5: what a gizmo drag may round | **Only the axis it moved; a press with no travel writes nothing.** The dragged axis still lands on the grid as today; the other two coordinates are left exactly as they were, for a single part and for a group. | Inv 25 already says "round what a free drag produced, nothing else". An on-grid part behaves byte for byte as before. | Changes inv 25's and inv 42's wording. The leaning path (delta rounding) is unchanged. |
| **D6** | N1: support rules | **Add the "held without me" test to clause (a) and to clause (c)'s side branch.** That closes the mutual lap and the misattribution. **The sliver rest is a hypothesis, not a decision:** try "a resting part's centre must lie over what it rests on unless another clause holds it", and adopt it only if no sound fixture is flagged. | The guard is the top-face branch's own reasoning applied to the other two faces; it strengthens (a) and (c) and drops neither, so inv 39's PROHIBITION is respected. The centre test is a new rule and could flag overhanging tops. | Run every `designCheck` fixture and the stored Generate results before and after; any sound design newly flagged sends this back to the owner. Inv 39's text changes.  **Outcome (R8a, fu 879):** the guard is BUILT, (a) as "reaches the floor without me" only (a load on a hanging part is that part's fault, so the pinned crate is not blamed) and (c)'s side branch as the top-face guard; one recorded check result changed, on an unsound design. The centre rule is REJECTED in both forms: as stated it cannot catch a flat plank ((c) holds it by its underside); extended to (c)'s underside it flagged 20 checks, three on inputs the tests call sound. Do not try it again; a sliver rest needs a new rule, the owner's to ask for. |
| **D7** | N3: imperial stock fit | **Keep the exact fit; fix the sentence.** When a part reads as the stock size but does not fit, Buying says so (the part is over by an amount smaller than the display shows). | Exact is already ruled (fu 354) and is physically right: a 96.01" part does not come out of a 96" sheet. The defect is that nothing tells the user why. | fu 354 and fu 359 for the existing wording. |
| **D8** | M2, M4: where planners round from | **One rule for Auto layouts in all four planners: lay the stations out symmetrically about the run's midpoint and round the end inset, never an absolute station.** Then orientation, mirroring and which part is "a" cannot change the numbers. Typed, asymmetric values keep each planner's present reference. Independently and unconditionally: M1's reorder, and M3 (sort `canonical` on every field, as the face-slot twin does). | Every current reference (long point, world-lower end, part `a`'s frame) is asymmetric, which is why each one fails for some placement. A symmetric layout has no reference to disagree about. This is the least certain decision here. | R5's matrix must show the symmetric rule plans every arrangement the four planners plan today, and that it does not contradict BI-R9 or KM-R6. If it does, bring the conflict to the owner with the matrix. |
| **D9** | G11: a paid attempt lost to a later error | **Refine keeps its best usable attempt** when a repair round fails on a transient error, as Add joinery does, and the dialog says a later round failed. Generate stays as its spec rules. | The user has already paid for the usable answer; no ruling covers Refine. | The joinery spec, line 371, for how Add joinery words it. |
| **D10** | G1: projects already joined | **Fix `readJoints` only; no repair path.** The read-back is computed from geometry each time, so nothing stored is wrong. | A wide-backed project refines again as soon as the read-back stops mistaking its rabbets. | Run the fixed gate over the archived failing documents (`generate/gate3.test.ts`) and R6's property test. |
| **D11** | ESLint | **Adopt it, narrowly:** `eslint-plugin-react-hooks` only, `rules-of-hooks` as an error in the build gate. Run `exhaustive-deps` once as a report and triage it in R14 before deciding whether it stays on. No style rules. | Nothing checks hook order mechanically and 21 panels are unread. Many effect dependency lists here are deliberately partial and commented, so that rule needs a triage before it gates anything. | Needs a network install; adds two dev dependencies. |
| **D12** | Comments that narrate history | **No bulk rewrite.** From now on a comment states the present rule and its reason; the story goes in `docs/history.md`. The comments listed in 4.4 are fixed in the cleanup round; any other is fixed when its function is next touched. | A wholesale strip would lose load-bearing rationale along with the narrative, and nobody could review it. | None. |
| **D13** | Small calls | **N6:** imperial prints `0"`, never `-0"` (a second ruled change to inv 52's "byte for byte"). **N7:** the parser reads `′` as feet. **N2:** the nominal tag is taken from the footprint Buying uses, so the two cannot disagree. **N5:** a material's cost sums what is priced and counts what is not, as tape and hardware do. **L7:** `units.precision` loads only as a power of two from 1 to 64, else the default. **P4:** only text-like inputs, textareas and editable content count as text entry; a focused select blocks unmodified printable keys and arrows only. **V10:** placing a guide turns Guides on. **S7:** new actions return an object or a refusal sentence; existing ones are left alone. **L8:** each deviation is settled in R4 by the rule already written down (malformed dropped, faulted kept, a referenced id never re-minted). | Each follows a rule the codebase already states, or copies the sibling that got it right. | N6 and L7 change `docs/versioning.md` or inv 52; the rest change no rule. |
| **D14** | G4: a stored model that is no longer offered | **Never send it; refuse with a plain sentence until a model is saved.** One gate in App (`isOfferedModel` → `llmReady`): no run starts, no estimate shows, the dialogs' button reads `Choose a model in Settings`, Settings says the saved id is not used. A 404 from the API is the same class (`model`): a settings error, never a fallback. Not a silent swap to the default, which prices differently and was never chosen. | A paid call on a model the person did not choose is worse than one more click. | The copy review of the new sentences (fu 887). |
| **D15** | G8: what a fallback run cost | **Count every `usage.iterations` entry, each at its own model's rates; a model the table does not know at the table's dearest rates, silently.** A refusal before output is billed only in some categories, and the set may change; the estimate is labelled `≈`. | Overstating is the safe side, and saying "partial" as inv 63 does for weight would need a third state through four dialogs, where `costUsd: null` already means "nothing spent". The dearest-rate case is reachable only if Anthropic routes a refusal to a model the table lacks. | The pricing page when a model is added; the refusals page's billed categories. |
| **D16** | `MAX_TOKENS` | **64,000** (was 32,000). | Measured 2026-11-29, a design at Refine's cap of 60 distinct parts: 8,920 characters plain, 16,360 holed, 24,297 profiled; holes and profiles together pass 32,000 at ~0.9 output tokens a character, and a truncation repeats on every paid attempt. Streaming, so an unused ceiling costs nothing. | One live call accepts 64,000 (the round's browser check). |
| **D17** | The SDK's own retries | **Keep `maxRetries: 2`.** | `client.js` retries only a failed response or connection, before any body arrives, so no attempt is billed twice; a 529 or a dropped connect retried in the SDK is the cheapest retry there is. | None. |
| **D18** | Which dependency updates, and how new | **Fix the advisories and move the SDK; nothing else.** Every version resolved `--before` a date two weeks back; a runtime update (React, react-three-fiber, drei, zustand, three) waits for its own round with a browser pass. | A release days old is the usual window for a hijacked package; the viewport has no unit tests, so a renderer update is only checked by eye. | `npm audit` 0; `npm outdated` recorded in fu 888. |
| **D19** | The Claude SDK major | **1.8.0 now (API version 2026-10-21).** | 0.131 sends an API version new features will leave behind; no change 1-4 applies, and change 5 needs no edit here. | One paid call from the browser (bearer key, CORS). |
| **D20** | Base images | **Exact tag plus digest for both; nginx to 1.31.10.** | A floating tag rebuilt a different server on every deploy; nginx's last two releases carry security fixes, and the official image is the exception to D18's age rule. | nginx.org/en/CHANGES before each refresh. |
