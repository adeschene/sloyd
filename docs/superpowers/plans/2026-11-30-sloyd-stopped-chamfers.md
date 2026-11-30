# Stopped chamfers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A 45° chamfer as a new edge-profile kind, so a chamfer can stop short of an end (with the router's run-out), follow an outline, or run All round.

**Architecture:** `ProfileKind` gains `'chamfer'`; every profile reader (stored form, recogniser, loader, words, panel, Generate) learns it. A new profile fault, `chamfer-full`, refuses the one run that duplicates an Angles chamfer (End to end on a straight side), as an authoring fault that never changes what builds. No schema change: every build back to the rollback floor refuses an unknown profile kind (`document.ts:1051`, since `9a9acd90`).

**Tech Stack:** TypeScript, React 19, Vitest, three.js (r3f).

**Spec:** `docs/superpowers/specs/2026-11-30-sloyd-stopped-chamfers-design.md` (rulings C1–C8). Read it, and `CLAUDE.md` invs 40, 45, 48, 50, 53, before starting.

## Global Constraints

- Stored form, exactly: `{ id, face, kind: 'chamfer', size, facing: 'face', run }`. **No `fillet` key, no `depth` key** (C3).
- `size` > 0, finite; 45° only; symmetric (`profileAsymmetric` false), so `facing` is always `'face'`.
- Canonical outline (frame of `profiles.ts` `canonical`): `[line(s, 0), line(0, s), line(0, 0)]`. Extents `[s, s]`. Preset size `0.25`.
- `PROFILE_KINDS` order: `['roundover', 'cove', 'ogee', 'bead', 'thumbnail', 'chamfer']`. The recogniser's `ORDER` puts `'chamfer'` LAST.
- Words: label `Chamfer`; mid-sentence `chamfer`; with an article `the chamfer`; cut-list / Plans / row text `Chamfer 1/4"` (as `Roundover 1/4"` reads). Size control label `Size`.
- `chamfer-full` refusal words (panel): `A chamfer the whole length of a straight edge is an Angles chamfer: add it under Angles, or stop it short of an end.` The note (a stored one, `curveText.ts`): `The whole length of a straight edge: an Angles chamfer is the same cut.`
- A document with no chamfer profile is byte for byte as before: every drawing, mesh, word and cut-list line.
- `npm run build` (tsc + eslint + vite) before claiming anything compiles; `npm test` does not typecheck.
- Mutate every test justified by a refusal or an ordering (CLAUDE.md working agreements, fu 155).
- Stage explicit paths; never `git stash`.

## Review Focus

1. **A stored chamfer's fault fallback.** `chamfer-full` must not reach the fallback/build-nothing paths (`profiles.ts` ~560–575 `stopMemo`/`decided`, `geometryBoard` ~631). A hand-edited End to end chamfer must build its wood. Test in Task 2.
2. **The ternary defaults.** `kind === 'thumbnail' ? … : …` and `kind === 'bead' ? …` chains silently put chamfer in the default branch, which wants a `fillet`. The loader would DROP a stored chamfer, and `profileFromFields` would write `fillet: 0`. The Task 1 loader round-trip asserts that no `fillet` key is written.
3. **A swept chamfer that falls back straight.** `chamfer-full` is judged on `isSwept(stored, p)` regardless of the `straight` option. A following End to end chamfer whose sweep faults (too-tight) must not ALSO be called `chamfer-full`. Test in Task 2.
4. **Mirrors and links.** A chamfer profile mirrors by flag flips, and two parts with the same stopped chamfer link (`sameShared`). The test is in Task 1.
5. **The Add menu.** The chamfer preset is STOPPED, so the menu offers it on a plain board and on a corner-jointed one. Test in Task 3.

---

### Task 1: The kind, end to end in the document layer

**Files:**
- Modify: `src/document/types.ts:192` (`ProfileKind`)
- Modify: `src/document/profiles.ts` (`PROFILE_KINDS`, `PROFILE_KIND_WORD`, `canonical`, `profileAsymmetric`, `ORDER`, `lift`, `profileFields`, `BASE`, `extents`, `profileFromFields`)
- Modify: `src/document/document.ts:1067-1075` (loader validation)
- Modify: every `Record<ProfileKind, …>` and kind ternary in the document layer: `ruledOutText.ts`, `holeText.ts`, `curveText.ts:90-101`, `designDiff.ts:245`, `profileDesignFaults.ts:62`
- Test: `src/document/profileChamfer.test.ts` (new)

**Interfaces:**
- Produces: `ProfileKind` includes `'chamfer'`. `profileFields(c)` returns `{ kind: 'chamfer', size, facing: 'v', … }` with no `fillet` or `depth` for a chamfer's chunk-1 curve. `profileFromFields` writes no `fillet` for a chamfer.

- [ ] **Step 1: Add `'chamfer'` to `ProfileKind`, then run `npm run build`.** List every error, and every `=== 'thumbnail'` / `=== 'bead'` ternary that a grep of `src` (non-test) finds. That list is this task's and Task 3–4's checklist.
- [ ] **Step 2: Write the failing tests** in `profileChamfer.test.ts`:
  - `canonical chamfer outline`: `profileCurve({ ...DEFAULT_PROFILE_EDGE, kind: 'chamfer', facing: 'v', size: 0.25 }).segments` deep-equals `[line(0.25,0), line(0,0.25), line(0,0)]`.
  - `recognised back`: `profileFields(profileCurve(f))` deep-equals `f` (no `fillet`/`depth` keys), for both `through` values.
  - `no curve writer reads as a chamfer`: for every Curves preset placement (`curves.ts` presets: arch, notch, bow, corner, via the exported preset writers) and every `PROFILE_KINDS` kind except chamfer at its `defaultProfile`, `profileFields(c)?.kind !== 'chamfer'`.
  - `loader keeps a chamfer, no fillet`: `migrateDocument` on a v44 doc with `{ id:'p1', face:'max', kind:'chamfer', size:0.25, facing:'face', run:{start:{side:{across:'width',from:'max'},from:'min',at:3}, end:{side:{across:'width',from:'max'},from:'max',at:3}} }` keeps it with `Object.keys` exactly `id, face, kind, size, facing, run`. A chamfer carrying `fillet: 0` or a `depth` is dropped, as a thumbnail with a fillet is.
  - `asymmetric false`: a stored `facing: 'edge'` chamfer loads as `'face'`.
  - `words`: the cut-list/curve text for a 1/4" stopped chamfer reads `Chamfer 1/4"` followed by the same stop words a roundover's gets (assert against the roundover's text with `Roundover` swapped for `Chamfer`).
  - `mirror and link`: `mirrorProfile` of a stopped chamfer twice is the original. Two parts with equal stopped chamfers give `sameShared` true.
- [ ] **Step 3: Run `npx vitest run src/document/profileChamfer.test.ts`.** Expected: FAIL.
- [ ] **Step 4: Implement** the outline and `lift` (`size` = `to[0][0]`; accept only when `segs.length === 3` and all three are lines). Then `BASE.chamfer = { size: 0.25 }`, `extents` → `[s, s]`, `profileAsymmetric` false, and `profileFromFields` writing `fillet` only for kinds that have one. In the loader, a chamfer requires `fillet === undefined && depth === undefined`, with `fields = { kind, size }`. Words: `Chamfer`.
- [ ] **Step 5: Run the new test, then `npm test` in full.** Expected: PASS, and every existing test unchanged.
- [ ] **Step 6: Commit** (`feat(fu 275): chamfer profile kind in the document layer`).

### Task 2: The `chamfer-full` fault

**Files:**
- Modify: `src/document/profiles.ts:288` (`ProfileFault` gains `{ kind: 'chamfer-full' }`), `judge` (~450)
- Modify: the fault word switches `curveText.ts:30-70`, `panels/curveRefusal.ts:105-155`, and any other switch `npm run build` names
- Modify: the fallback readers (Review Focus 1) so `chamfer-full` never changes a build
- Test: `src/document/profileChamfer.test.ts`

**Interfaces:**
- Consumes: Task 1's kind.
- Produces: `profileFaults(board, p)` includes `{ kind: 'chamfer-full' }` iff `p.kind === 'chamfer' && endToEnd(p.run) && !isSwept(withCurves(board), p)`, whatever `opts.straight` is.

- [ ] **Step 1: Write the failing tests:**
  - `fires End to end on a straight side`: a 30×3×3/4 board with an End to end chamfer on the top long edge has a `chamfer-full` fault.
  - `not when stopped`: either end a station gives no fault.
  - `not All round`: `run: { loop: true }` gives no fault.
  - `not when it follows`: a board whose side has an Arch (`curves` preset) with an End to end chamfer, where `isSwept` is true, gives no `chamfer-full`. If the same run's sweep faults `too-tight` at a large size, the faults are `too-tight` only.
  - `builds its wood`: a stored End to end straight chamfer's `partGeometry(b)` bodies/mesh volume equals that of the same board with the Angles default chamfer on that edge (`defaultChamfer`, re-sided to match), to 1e-9. Mutate by making `chamfer-full` build nothing; the test fails.
  - `noted, not refused, on load`: the curve note reads the C4 note words.
  - Mutations: drop the `endToEnd` clause, then the `isSwept` clause. Each makes a test fail.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** the fault in `judge`, its words (Global Constraints), and its exclusion from every fallback/build-nothing reader.
- [ ] **Step 4: Run `npm test` and `npm run build`.** Expected: PASS.
- [ ] **Step 5: Commit** (`feat(fu 275): chamfer-full, an authoring fault that never changes a build`).

### Task 3: The Profiles panel

**Files:**
- Modify: `src/panels/Profiles.tsx` (`SIZE_LABEL` 22, `asKind` 180, the size field/fault branches ~375–400, the Add-menu `items` ~443–460), `src/panels/curveRefusal.ts:96`
- Test: `src/panels/Profiles.test.tsx` (existing; add cases)

**Interfaces:**
- Consumes: Tasks 1–2.

- [ ] **Step 1: Write the failing tests:**
  - `Add menu offers Chamfer stopped`: on a plain 30×3×3/4 board the menu has a `Chamfer` item with detail `1/4" chamfer, <where>`. Running it stores a chamfer whose run's ends are stations `min(3, L/4)` from each end, using the existing Run → Stopped seed (`Profiles.tsx` ~211/236/259; reuse it, don't restate it). Also offered on a box-jointed board (`jointed` branch).
  - `Kind → Chamfer on an End to end row is refused`: the kind select's reason for Chamfer on an End to end straight row is the C4 refusal words, and the stored row is unchanged. On a stopped row the switch to Chamfer succeeds and drops `fillet`/`depth`.
  - `Run → End to end on a chamfer row` is refused with the C4 words.
  - `no Facing control` on a chamfer row; the size field label is `Size`.
- [ ] **Step 2: Run** `npx vitest run src/panels/Profiles.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** The menu builds the chamfer preset from its chunk-1 curve (`profileOf(defaultProfile(board, 'chamfer', edge))`), then replaces the run with the stopped seed before `fits` judges it. The `fits` check judges the ProfileCut, not the curve, for this kind.
- [ ] **Step 4: Run `npm test` and `npm run build`.** Expected: PASS.
- [ ] **Step 5: Commit** (`feat(fu 275): Chamfer in the Profiles panel, stopped by default`).

### Task 4: Generate and Refine

**Files:**
- Modify: `src/document/profileWorld.ts:76-95` (the thumbnail/bead ternaries; chamfer takes `size` only, ignores `fillet`/`depth`)
- Modify: `src/generate/prompt.ts:101-103` (one line)
- Test: `src/document/profileWorld.test.ts`, `src/generate/prompt.test.ts` (if the prompt text is pinned)

**Interfaces:**
- Consumes: Tasks 1–2. `WorldProfile` is unchanged (`fillet`/`depth` arrive as 0).

- [ ] **Step 1: Write the failing tests:**
  - `a stopped chamfer converts`: `{ edge:['+y','+z'], kind:'chamfer', size:0.25, fillet:0, depth:0, facing:'face', allRound:false, start:3, end:33 }` on a 36×24×3/4 top yields a stored chamfer with no `fillet`/`depth` keys and stations 3 from each end.
  - `a full-length straight chamfer is fed back`: the same with `start:0, end:36` passes the converter, and the design check (`profileDesignFaults`) reports it with words naming `angles`.
  - `round trip`: `toWireDesign` → converter of a part with a stopped chamfer gives the same `ProfileCut` exactly (Refine's untouched-rows-exact rule).
  - The design schema's `kind` enum now ends with `"chamfer"`. Update any snapshot that pins the schema deliberately, and say so in the commit message.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Add the prompt line after line 101: `- "chamfer" is a 45° chamfer "size" wide on each face; use it only for a chamfer that stops short of an end or runs all round; a chamfer the whole length of a straight edge goes in "angles".`
- [ ] **Step 4: Run `npm test` and `npm run build`.** Expected: PASS.
- [ ] **Step 5: Commit** (`feat(fu 275): Generate and Refine write a stopped chamfer`).

### Task 5: The two-stage taper (C8), and the record

**Files:**
- Test: `src/document/taperChecks.test.ts` (add)
- Modify: `docs/follow-ups.md` (fu 275's status; new entries 892–896 for spec §5's follow-ups), `docs/module-map.md` (profiles.ts's line: the chamfer kind and `chamfer-full`), `docs/invariants.md` inv 53 (one clause: `chamfer-full` is an authoring fault that never changes a build) and its condensed line in `CLAUDE.md`

- [ ] **Step 1: Write the test `two tapers on one face build gentle-then-steep`.** A 29×1.75×1.75 leg gets taper A (from station 5, 0 → 0.25 at 29) and taper B (from station 20, 0 → 0.5 at 29) on the same face. The kept section's depth at stations 10, 20 and 29 equals `max(A, B)` there: 0.0521, 0.1563 and 0.5000, to 1e-4 (B overtakes A near station 23.46). Read it via `boardBodies`/`partBounds` as the existing taper tests do. The cut list prints both tapers.
- [ ] **Step 2: Run it.** Expected: PASS with no code change. If it fails, stop and report: C8's premise is wrong.
- [ ] **Step 3: Update the docs** as listed. In fu 275's status: the chamfer half is built (branch `stopped-chamfers`); the two-stage half is closed as expressible; the concave residue is recorded.
- [ ] **Step 4: Commit** (`test(fu 275): two tapers on one face; docs`).

### Task 6 (controller, not a subagent): browser check and the paid probe

- [ ] Write `docs/browser-verification-stopped-chamfers.md` and run it in the user's Chrome on the dev server: a stopped chamfer on a leg's corner (the conical run-out drawn, edge lines stopping at it, inv 16), All round on a top, a chamfer following an arched apron, the Plans and cut-list words, the C4 refusal, and the perf guards quiet.
- [ ] One live compile probe of the design schema (fu 322) and one paid Refine keeping a stopped chamfer, within the 10-run approval.
