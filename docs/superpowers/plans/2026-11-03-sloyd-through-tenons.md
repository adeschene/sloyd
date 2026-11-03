# Through and Wedged Tenons (chunk 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A mortise can be THROUGH (its depth the stock's, its exit mouth on the opposite face) and a rect tenon can carry 1–3 WEDGE KERFS, at schema 38, authored by hand and by Mortise to fit, kept by Fit the apron again.

**Architecture:** Flat optional fields on the existing `Mortise` (`through?: true`, `depth` then absent) and `RectTenon` (`wedges?`, `wedgeDepth?`, `wedgeKerf?`). `mortiseDepth(b, m)` becomes the ONE reader of a mortise's depth, so the compiler finds every reader. The faults stay in `mortiseFaults` / `rectTenonFaults`, the joint in `seatedInMortise`; kerfs are a convex split inside `buildBodies`' tenon step.

**Tech Stack:** TypeScript, Vitest, React, react-three-fiber (viewport: no unit tests by design, browser-verified).

**Spec:** `docs/superpowers/specs/2026-11-03-sloyd-through-haunched-tenons-design.md` (chunk 1 = §4.1, §4.2, §5 through, §6.1–§6.3 through/wedges, §7, §8, §9). Haunches (§4.3, chunk 2) are NOT in this plan. Read inv 67 in `docs/invariants.md` and the per-file rules for every file you touch in `docs/module-map.md` first.

## Global Constraints

- Branch `through-tenons` off master; merge locally `--no-ff` at the end (no PRs).
- `CURRENT_VERSION` 37 → **38**; 37→38 is document-level, no step.
- **A project without the new fields is byte for byte as before**: no new key ever written as `undefined`, `0`, `false` or `[]`; `rectTenonValues` / `mortiseValues` / `geometryKey` strings unchanged for such parts (append a new field only when PRESENT, by name — the `HOLE_FIELDS` head precedent, inv 40); `leanFreeChecks.test.ts` sha pins and `drawingIdentity` unchanged.
- `through` is `true` or absent. A through mortise has NO `depth` key; a blind one has a positive `depth`.
- Wedge fields all-or-none: `wedges` ∈ {1, 2, 3}, `wedgeDepth > 0`, `wedgeKerf > 0`.
- Defaults: kerf width 1/16" imperial, 2 mm metric; kerf depth 3/4 of the tenon's length rounded DOWN to the grid; 2 wedges. Through mortise: off by default.
- Kerf k (1..n) is centred at `width · k/(n+1)` across the tenon's width from its `min` width face, its planes NORMAL to the width axis, its bottom the tip plane moved `wedgeDepth` back (parallel to the shoulder).
- Every refusal decided before `edit()`; one undo entry per action; refused while exploded or gesturing (`readOnly()`).
- Lengths to text only through `units/length.ts` (inv 52). New user-facing words go in `rectTenonText.ts` and are flagged for a copy review follow-up.
- **No new decider**: every new fault is a kind in `rectTenonFaults` (`'wedges'`) or an exemption inside `mortiseFaults`; the joint stays `seatedInMortise`.
- Mutate every refusal/exemption test (drop the rule → the test fails), per CLAUDE.md.
- `npm run build` is the typecheck gate; `npm test` before each commit that touches code.

## Review Focus

1. **A thickness resize of a through-mortised post**: it must stay through (depth follows), the tenon stays seated, and Properties' relation word changes (flush → `short`). Test in Task 4.
2. **A tilted through mortise on a leaning leg**: the exit mouth lands exactly on the opposite face plane; `mortiseDepth` equals every generator line's length to 1e-9. Test in Task 2.
3. **A proud tip running into a third part**: Mortise to fit still finds the post (not `MORTISE_FIT_TWO`); the design check reports the overlap. Test in Task 6.
4. **A tenon Length shrink with kerfs**: shrinking to `length ≤ wedgeDepth` is refused (adds `wedges`), and a grow keeps `wedgeDepth` measured from the new tip. Test in Task 7.
5. **A 38 file in a 37 build / a 37 file in this build**: the 37 file loads byte for byte; a malformed through entry (through with depth, through without `true`) is dropped, a well-formed faulted one kept. Test in Task 1.

---

### Task 1: Stored fields, loader, field tables, `mortiseDepth`, schema 38

**Files:**
- Modify: `src/document/types.ts` (`RectTenon`, `Mortise`)
- Modify: `src/document/document.ts` (`CURRENT_VERSION`, `validateRectTenons`, `validateMortises`)
- Modify: `src/document/rectTenons.ts` (`RECT_TENON_FIELDS`, `rectTenonValues`)
- Modify: `src/document/mortises.ts` (`MORTISE_FIELDS`, `mortiseValues`, new `mortiseDepth`, `finite`, `mortiseShapes`, `mortiseFrame`, `insideMortise`)
- Modify: every other `m.depth` reader the compiler reports (`holeRebase.ts`, `mortiseJoints.ts`, `mortiseFit.ts`, `aprons.ts`, `rectTenonText.ts`, `store/store.ts`)
- Modify: `docs/versioning.md` (the 37→38 row, spec §8's harm argument verbatim)
- Test: `src/document/mortises.test.ts`, `src/document/rectTenons.test.ts`, `src/document/document.test.ts` (or the existing loader test file for rect tenons/mortises)

**Interfaces:**
- Produces:
  - `RectTenon` gains `wedges?: 1 | 2 | 3; wedgeDepth?: number; wedgeKerf?: number`.
  - `Mortise.depth` becomes `depth?: number`; `Mortise` gains `through?: true`.
  - `mortiseDepth(b: Pick<Board, Dimension>, m: Mortise): number` in `mortises.ts` — stored `depth` for a blind mortise; for a through one, `b[m.face] / |axis[f]|` (the axis length between the entry face plane and the opposite face plane, `axis` = `mortiseAxis(b, m)` normalised).
  - `isThrough(m: Pick<Mortise, 'through'>): boolean`.

- [ ] **Step 1: Write failing tests**
  - `mortiseDepth` on a square through mortise in a 1-1/2"-thick face equals `1.5` exactly; on `{ ...m2, through: true, depth: undefined }` (tilted, `m2` of mortises.test.ts) equals `b[m.face] / Math.abs(mortiseAxis(b, m)[ix(face)])` and equals the distance from each `mortiseFrame` mouth corner to its bottom corner to 1e-9.
  - `mortiseValues(m1)` and `rectTenonValues(t)` for a field-free entry are EQUAL to their current strings (hard-code today's strings in the test before changing code).
  - The `MORTISE_FIELDS` / `RECT_TENON_FIELDS` mutation loop (existing test at mortises.test.ts:32) also covers `through`, `wedges`, `wedgeDepth`, `wedgeKerf`.
  - Loader: a through mortise round-trips; DROPPED: `through: true` with `depth: 1`; `through: 1`; `through: false`; no `through` and no `depth`; wedges `4`, `0`, `1.5`; `wedges: 2` without `wedgeDepth`; `wedgeKerf: 0`; a partial wedge group. KEPT: a well-formed tenon whose `wedgeDepth ≥ length` (faulted, Task 5). A 37 document with tenons and mortises loads to the same JSON bytes it did before (`JSON.stringify` equal).
  - `CURRENT_VERSION === 38`; a file at 39 refuses.
  - Mirrors (inv 44, on `chiralPart`): `mirrorMortise` along every dimension keeps `through` and never adds a `depth`; `mirrorRectTenons` keeps the three wedge fields unchanged (the kerf stations are symmetric); each `lower…` is the exact inverse; `sameShared` on a Shape whose users differ only in `wedges` is false.

- [ ] **Step 2: Run** `npx vitest run src/document/mortises.test.ts src/document/rectTenons.test.ts src/document/document.test.ts` — expected: FAIL (no `mortiseDepth`, version 37).

- [ ] **Step 3: Implement.** Widen the types; tables gain the new keys; `rectTenonValues` / `mortiseValues` append a new key as `|<name>=<value>` ONLY when present (old keys keep their positional form, so old strings are unchanged). Loader per the tests. Replace EVERY `m.depth` read with `mortiseDepth(b, m)` (or, where only the stored value is meant — `storableMortise`, `shallowerTwin`, `keep.depths`, store's `MortiseInput` copy — handle `through` explicitly: `storableMortise` accepts a through mortise with station/inset ≥ 0; `shallowerTwin` never matches a through `m`; Fit again's `depths` entry becomes `number | 'through'`, Task 8 uses it). `levelEndMortises`: a through mortise whose `face === 'length'` is refused by its caller with `LEVEL_CUTS_MORTISE` (conservative; spec §8), any other through mortise shifts station/inset as today and never gains a `depth`. Bump `CURRENT_VERSION`; add the versioning row.

- [ ] **Step 4: Run** the three files, then `npm run build` — expected: PASS, no type errors.

- [ ] **Step 5: Commit** `feat(tenons): schema 38 — through mortises and wedge kerfs stored (fu 710)`.

### Task 2: Through mortise geometry and faults

**Files:**
- Modify: `src/document/mortises.ts` (`mortiseFrame`, `mortiseFaults`, `MortiseShape`, `mortiseShapes`, `mortiseLines`, `insideMortise`)
- Test: `src/document/mortises.test.ts`

**Interfaces:**
- Consumes: `mortiseDepth`, `isThrough` (Task 1).
- Produces: `MortiseShape` gains `through: boolean` (its `bottom` is then the EXIT mouth, on the opposite face plane, the face coordinate assigned exactly, `-0` made `+0`). `mortiseLines(...)` returns `{ mouth, walls, bottom, exit }` where `exit` is the exit outline for a through mortise and `[]` otherwise (`bottom` is then `[]`).

- [ ] **Step 1: Write failing tests**
  - A square through mortise in a plumb post: `mortiseFaults` is `[]` (today: `['breaks-out']`); its frame's bottom corners have `p[f] === b[face]` (from `min`) / `0` (from `max`) exactly.
  - The same mortise BLIND with `depth = b[face]` still faults `breaks-out` (zero skin unchanged).
  - Through mortise whose EXIT mouth runs past the opposite face's edge → `off-flat`; whose exit corner lies on an end miter's removed side → `off-flat`; whose prism leaves through a SIDE face → `breaks-out` (the exemption is the opposite face plane only).
  - Tilted through mortise (`m2` + `through`) on a 1-1/2" leg: fault-free when inside; `bottom` on the opposite plane exactly.
  - `insideMortise` of a point just short of the exit plane is true, of a point beyond it false.
  - Mutation: remove the exemption → the first test fails; remove the exit off-flat test → the edge test fails.

- [ ] **Step 2: Run** `npx vitest run src/document/mortises.test.ts` — expected: FAIL.

- [ ] **Step 3: Implement.** In `mortiseFrame`, the bottom of a through mortise is each mouth corner slid along the axis onto the opposite face plane (assigned exactly), never `at(p, depth, axis)`. In `mortiseFaults`: `deep` does not fire for a through mortise; the exit corners are judged by the same in-plane `outside` and angle-cut `below` tests as the mouth (pushed into `off-flat`); every other corner test stays.

- [ ] **Step 4: Run** the file — expected: PASS.

- [ ] **Step 5: Commit** `feat(tenons): a through mortise's exit and faults (spec §4.1, §7.1)`.

### Task 3: Through readers — mesh, edges, drawings, caps, snaps, probes

**Files:**
- Modify: `src/viewport/grainTiling.ts` (`mortisesMesh`: no bottom polygon for a through mortise; the faces on the exit plane are opened by the prism as the entry's are — check `mortisePrism`'s pushed-out bottom cap does this)
- Modify: `src/viewport/BoardMesh.tsx` (draw `exit` beside `mouth`)
- Modify: `src/document/holeDrawing.ts` (`mortiseDrawingSegments`: a clean through mortise's `visibleOnly` lines are mouth AND exit)
- Modify: `src/document/snapPoints.ts` (a through mortise adds its exit's four corners and centre)
- Check, change only if a test fails: `section.ts`, `lineFaces.ts`, `cuts.ts` probes (`inMortiseAir` is closed at both caps already)
- Test: `src/viewport/curvesWatertight.test.ts` (or the existing mortise watertight test), `src/document/holeDrawing.test.ts`, `src/document/snapPoints.test.ts`, `src/document/section.test.ts`

- [ ] **Step 1: Write failing tests**
  - A post with a square through mortise: its mesh (bodies + `mortisesMesh`) is WATERTIGHT and has no face on the exit plane inside the mouth outline; a tilted through mortise on a leaning leg is watertight too.
  - `mortiseDrawingSegments(post, toward = exit normal, true)` includes the four exit edges; from the entry side, the four mouth edges; a blind mortise's output is unchanged (exact array).
  - Snap points of the through-mortised post include the exit corners and centre.
  - A section cap through the post's middle has the mortise's full section removed from face to face.
- [ ] **Step 2: Run** those files — expected: FAIL.
- [ ] **Step 3: Implement** per the file list.
- [ ] **Step 4: Run** them, plus the perf guards file(s) for mortises (re-run quiet; the MINIMUM of 9, never raised) — expected: PASS.
- [ ] **Step 5: Commit** `feat(tenons): through mortises drawn, meshed, capped and snapped (spec §7.2)`.

### Task 4: The joint through a through mortise, and the flush/proud/short words

**Files:**
- Modify: `src/document/mortiseJoints.ts` (`seatedInMortise` condition 6; new `throughRelation`)
- Modify: `src/document/rectTenonText.ts` (`throughRelationText`)
- Modify: the Properties tenon line (`panels/RectTenons.tsx` `StoredTenon`) and the Plans key line for a tenon (`partFeatures` / `jointFeatures` caller of `rectTenonText`) — NOT `rectTenonLine` / the cut list (spec §7.3)
- Test: `src/document/mortiseJoints.test.ts`, `src/document/rectTenonText.test.ts`, `src/document/designCheck.test.ts`

**Interfaces:**
- Produces: `throughRelation(doc: FlatDocument, boardIndex: number, tenonId: string): { kind: 'flush' } | { kind: 'proud' | 'short'; by: number } | null` — null unless the tenon is seated (`mortiseJoints`) in a THROUGH mortise; `by = |length − mortiseDepth|` along the axis; `flush` within `TOUCH`. `throughRelationText(r, units): string` → `flush`, `proud <by>`, `<by> short of the far face`.

- [ ] **Step 1: Write failing tests**
  - Stretcher with a tenon `L` into a 1-1/2" post's through mortise: seated for `L = 1.5`, `L = 1.75`, `L = 1` (the length condition does not apply); with a BLIND mortise of depth 1, `L = 1.25` still unseated (condition 6 unchanged for blind).
  - `throughRelation`: `flush` at 1.5, `proud 1/4"` at 1.75, `1/2" short of the far face` at 1; null for a blind seat; null when unseated.
  - Thickness resize of the post to 1-3/4" with `L = 1.5` → seated, `1/4" short of the far face` (Review Focus 1).
  - Design check of a trestle (two posts, a stretcher with two flush through tenons, posts on the floor): no `unsupported`, no overlap.
  - The cut list row text for the stretcher is unchanged by the relation (`rectTenonLine` output equal for flush and proud twins).
  - `mortiseText` of a through mortise reads `Mortise 1/2 × 2-1/2, through, in <face words>, centred …` (no depth; copy review); a blind one's text is unchanged byte for byte.
  - Mutation: restore the length condition for through → the proud and short seats fail.
- [ ] **Step 2: Run** — expected: FAIL.
- [ ] **Step 3: Implement.** Condition 6 reads `isThrough(m) || t.length <= mortiseDepth(b, m) + TOUCH`. The Properties line appends `, <relation>` after the tenon text when non-null; the Plans key the same.
- [ ] **Step 4: Run** — expected: PASS.
- [ ] **Step 5: Commit** `feat(tenons): a through mortise seats flush, proud and short tenons (spec §5, §7.3)`.

### Task 5: Wedge kerfs — fault, bodies, key, text

**Files:**
- Modify: `src/document/rectTenons.ts` (`RectTenonFault` gains `'wedges'`, judged after `length`, before `clear`; new `kerfSlabs`)
- Modify: `src/document/bodies.ts` (`buildBodies`' tenon step; `geometryKey` already carries `rectTenonValues`)
- Modify: `src/document/rectTenonText.ts` (`rectTenonText` kerf words; the `wedges` fault words)
- Test: `src/document/rectTenons.test.ts`, `src/document/bodies.test.ts` (or the existing rect-tenon bodies test), `src/document/rectTenonText.test.ts`, `src/document/weight.test.ts`

**Interfaces:**
- Produces: `kerfSlabs(b: Pick<Board, 'width' | 'thickness'>, t: RectTenon): [number, number][]` — the width intervals (board-local) of wood between kerfs and at the edges, in order, `n + 1` of them; `[]` for a kerf-free tenon.

- [ ] **Step 1: Write failing tests**
  - `rectTenonFaults` gains `wedges` for: `wedgeDepth ≥ length` (equal faults), `n · kerf ≥ width`, `wedgeKerf ≤ 0` built in memory (the loader drops it on disk), count 4 in memory. A good 2-kerf tenon: `[]`.
  - `kerfSlabs` for width 3, 2 kerfs of 1/16": three intervals, kerfs centred at 1 and 2 from the tenon's min face.
  - Bodies: a 2-kerf tenon builds the root piece plus 3 slabs (4 tenon bodies), each convex (every face's plane keeps all vertices), none crossing a kerf; total tenon volume = section × length − 2 × kerf × thickness × wedgeDepth to 1e-9; a kerf-free tenon's bodies are the SAME objects as before (identity).
  - A mitred-tip tenon's kerf bottom is parallel to the tip: every slab's root face lies on the tip plane moved `wedgeDepth` back.
  - Text: `Tenon 1/2 × 3, 2" long — length includes it, 2 wedge kerfs 1-1/2" deep, 1/16" kerf — make 2 wedges` (flag the words for the copy review); metric renders whole mm.
  - Weight of the wedged apron is lower than the plain twin by exactly the kerf volume × density.
  - Mutation: drop the `wedgeDepth ≥ length` check → its test fails.
- [ ] **Step 2: Run** — expected: FAIL.
- [ ] **Step 3: Implement.** In `buildBodies`, after the section clip of a BUILT tenon with wedges, split its end body at the kerf-bottom plane (the shoulder plane's normal, offset to `length − wedgeDepth` from the shoulder): the root side kept whole, the tip side intersected with each slab's two width half-spaces. Faces carry the tenon's `rtenon` tag.
- [ ] **Step 4: Run** those files and the perf guards — expected: PASS.
- [ ] **Step 5: Commit** `feat(tenons): wedge kerfs on a rect tenon (spec §4.2, §7)`.

### Task 6: Mortise to fit — the receiver it enters, through or blind, wedged

**Files:**
- Modify: `src/document/mortiseFit.ts` (`mortiseToFitPlan`, receiver search step 2, new step 5b)
- Modify: `src/document/aprons.ts` (`WorldTenon` gains `through?: boolean`; `mortiseFor` returns a through mortise — no `depth`, `through: true` — when set)
- Modify: `src/document/rectTenonText.ts` (`mortiseFitText` through form; `MORTISE_FIT_BETWEEN`, `MORTISE_FIT_WEDGED_BLIND`)
- Test: `src/document/mortiseFit.test.ts`

**Interfaces:**
- Consumes: `mortiseDepth`, `isThrough` (Task 1), `seatedInMortise` (Task 4).
- Produces: `MORTISE_FIT_BETWEEN(part: string, receiver: string, lengthen: string, shorten: string): string` and `MORTISE_FIT_WEDGED_BLIND(part: string, lengthen: string): string` (copy review); the readout `Cuts a <short> × <long> through mortise in <Receiver>`.

- [ ] **Step 1: Write failing tests** (on a plumb post 1-1/2" thick, `c` = 1/16"):
  - Flush tenon (`L = 1.5`) → through mortise, seated, `through: true`, no `depth`.
  - Proud tenon (`L = 1.75`, tip outside the post) → through, seated (today `MORTISE_FIT_NO_FACE`).
  - Proud tip that reaches a THIRD part beyond the post → still the post (not `MORTISE_FIT_TWO`) (Review Focus 3); the design check then reports the overlap with the third part.
  - `L = 1` → blind, depth `1 + 1/16`.
  - `L = 1.45` (between `D − c` and `D − TOUCH`) → `MORTISE_FIT_BETWEEN` with lengthen `1/16"`-ish and shorten numbers exactly as the spec's formula (`D − L` and `L + c − D + grid`), through `formatLength`.
  - Wedged tenon at `L = 1` → `MORTISE_FIT_WEDGED_BLIND` with `1/2"`.
  - Raked leg (the hand-tenons fixture (b)) with a flush tenon → a tilted through mortise, seated.
  - Mutation: the old `onStock(tip)` test restored → the proud case fails; the band boundaries swapped → the between case fails.
- [ ] **Step 2: Run** — expected: FAIL.
- [ ] **Step 3: Implement.** Receiver: a part whose flat face IS the shoulder plane (unchanged) and whose kept wood holds the centre-line point `TOUCH` past the shoulder toward the tip. Then plan the mortise as through to get `D = mortiseDepth`; choose through / blind / refuse by the spec §6.2 bands; a wedged tenon refuses blind. Readout per the new text.
- [ ] **Step 4: Run** — expected: PASS.
- [ ] **Step 5: Commit** `feat(tenons): Mortise to fit plans through mortises (spec §6.2)`.

### Task 7: Store actions and the panel

**Files:**
- Modify: `src/store/store.ts` (`RectTenonInput` gains optional `wedges?`, `wedgeDepth?`, `wedgeKerf?`; `MortiseInput` / `MortiseEdit` gain `through?: true` and `depth?`; `addRectTenon`, `updateRectTenon`, `addMortise`, `updateMortise`)
- Modify: `src/panels/RectTenons.tsx` (Wedges select + Kerf depth + Kerf width; Through checkbox; Depth disabled showing `mortiseDepth`)
- Modify: `src/document/rectTenonText.ts` (labels, copy review)
- Test: `src/store/rectTenonActions.test.ts`, `src/panels/RectTenons.test.tsx`

- [ ] **Step 1: Write failing tests**
  - `addRectTenon` with wedges stores the three fields; with none stores no key (byte for byte the old stored tenon).
  - `updateRectTenon` shrinking `length` to `≤ wedgeDepth` refuses with the `wedges` words (Review Focus 4); a GROW keeps `wedgeDepth` (measured from the new tip); setting Wedges to None removes all three keys.
  - `addMortise` with `through: true` stores no `depth`; `updateMortise` toggling through on stores `through`, drops `depth`; off restores a `depth` (the panel's typed Depth); each a single undo entry; refused while exploded.
  - Panel: the Wedges select defaults to 2 / 1/16" / 3/4 of the length (metric 2 mm); choosing None hides the two fields; the Through checkbox disables Depth and shows the derived depth in the document's units.
  - Mutation: drop the shrink refusal → its test fails.
- [ ] **Step 2: Run** — expected: FAIL.
- [ ] **Step 3: Implement.** Faults through the existing `addedRectTenonFaults` / `addedMortiseFaults` (`faultOfKey` learns `wedges`).
- [ ] **Step 4: Run** — expected: PASS; `npm run build` clean.
- [ ] **Step 5: Commit** `feat(tenons): Wedges and Through in the Tenons and Mortises sections (spec §6.1)`.

### Task 8: Fit the apron again keeps through and kerfs

**Files:**
- Modify: `src/document/aprons.ts` (`TenonKeep.depths: [number | 'through', number | 'through']`; `tenonPlan` passes `through` to `mortiseFor`; the Fit caller at aprons.ts ~1537)
- Test: `src/document/aprons.test.ts` (the tenoned-apron Fit tests)

- [ ] **Step 1: Write failing tests**
  - A tenoned apron whose tenons were given 2 kerfs by hand: Fit the apron again after a leg move keeps both tenons' wedge fields exactly and stays seated.
  - A tenoned apron whose min-end mortise was made through by hand (tenon lengthened to flush, Remove + Mortise to fit): Fit again keeps it THROUGH (no `depth`), seated; the other end stays blind at its kept depth.
  - If any case cannot keep its kind, Fit refuses naming the feature (assert no silent conversion: a through mortise never comes back blind).
- [ ] **Step 2: Run** — expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` (all) and `npm run build` — expected: PASS (13040+ tests; timing guards re-run quiet).
- [ ] **Step 5: Commit** `feat(tenons): Fit the apron again keeps through mortises and kerfs (spec §6.3)`.

### Task 9: Records and the browser check

**Files:**
- Modify: `docs/invariants.md` (inv 67: a through/wedges clause, in full), `CLAUDE.md` (inv 67 condensed; `CURRENT_VERSION` 38 in Versioning; test count), `docs/module-map.md` (`mortiseDepth`, `kerfSlabs`, `throughRelation`), `docs/follow-ups.md` (710 narrowed: through + kerfs done, flare open; new entries from spec §11 for chunk 1: flare, wedges as parts, grain note, fox wedging, through round tenons, Add apron `Through`; fu 714 widened; fu 556's "schema 38 now" → "schema 39 now" or later; a copy-review entry for the new words), `docs/feature-gaps.md` (the splayed-legs row's aprons sentence), `docs/rounds.md` (Status log entry; rollback row once deployed)
- Create: `docs/browser-verification-through-tenons.md`

- [ ] **Step 1:** Write the records (every PROHIBITION verbatim in both invariants homes; none is new this chunk).
- [ ] **Step 2:** Browser check on the dev server in the user's Chrome (spec §9, chunk 1): a trestle base — two posts, a stretcher, two through-wedged tenons by hand plus Mortise to fit; flush, then proud; the check passes; Properties reads `flush` / `proud`; the cut list's words; a section view through the post shows the tunnel and the kerfs; X-ray. Record each step PASS/FAIL in the browser-verification file. Paid runs: none needed.
- [ ] **Step 3: Commit** `docs: through and wedged tenons (chunk 1) records`.
- [ ] **Step 4:** Whole-branch review, then merge `--no-ff` to master, verify the merged tree (`npm test`, `npm run build`), delete the branch. Deploy only when the user says so (`DEPLOYMENT.local.md`; schema 38: rollback to `c772d815` refuses projects saved at 38 — export first).
