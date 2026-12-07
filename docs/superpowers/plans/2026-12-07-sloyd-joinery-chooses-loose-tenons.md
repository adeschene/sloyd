# Add joinery chooses loose tenons — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `loose-tenon` becomes a seventh joint Add joinery's chooser can pick at an end-into-face site, written by the Loose tenon planner.

**Architecture:** The kind is offered at end-into-face sites, then narrowed by a pre-call TRIAL of `looseTenonPlan` on the original
document. The chooser may pick it (prompt and schema gain it; no sizes). At build, the box recipes run as today (a loose choice
builds nothing there), the tree is written back, then ONE `looseTenonPlan(tree, ids, AUTO, { only })` + `applyLooseTenons` writes
the chosen pairs, with a link fallback (unlink, re-plan) and a per-site fallback for a whole-action refusal. Checks run after.

**Tech Stack:** TypeScript, Vitest, React (the dialog's summary only).

**Spec:** `docs/superpowers/specs/2026-12-07-sloyd-joinery-chooses-loose-tenons-design.md` (D1–D7; read it whole first).

## Global Constraints

- Branch `joinery-chooses-loose-tenons` off master. No PRs; never `git stash`; stage explicit paths; commit trailer
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Joinery writes a `Mortise` ONLY through `looseTenonPlan` + `applyLooseTenons` (inv 71's ONE planner); `looseTenonJoints` is THE
  recogniser and is called at most once per narrowing.
- The model supplies no size for `loose-tenon`; planner fields are all Auto: `{ thickness: null, width: null, depth: null, count: null,
  domino: null, material: null, rows: null, ends: null }`.
- `JOINTS` order: `['mortise-tenon', 'dado', 'stopped-dado', 'rabbet', 'half-lap', 'loose-tenon', 'butt']`.
- Prompt joint line, verbatim: `- loose-tenon: a separate tenon glued into a mortise in EACH part; neither part changes length. No sizes: the program sizes it.`
  (placed after the half-lap line, before butt).
- Prompt rule of thumb, appended to the existing rules paragraph, verbatim: `Choose loose-tenon only where mortise-tenon is not offered, or where the design already uses loose tenons (the message says so).`
- Site-message line, verbatim, once, when the document has any recognised loose pair: `The design already uses loose tenons.`
- Build skip note, verbatim form: `<enter> → <receive>: left as a butt — <reason>.` where `<reason>` is the planner's own skip
  `reason` (`LoosePlan.skipped[].reason`) or its refusal sentence without a trailing period.
- Repair feedback line, verbatim form: `Site <N>: the loose tenon could not be made (<reason>); choose another joint.`
- Dialog summary words: `['loose-tenon', 'loose tenon', 'loose tenons']`.
- `defaultChoice`/`defaultJoint` never return `loose-tenon`. Generate's `DESIGN_SCHEMA` byte-identical.
- A run whose choices contain no `loose-tenon` writes the same document as before, byte for byte.
- No schema bump. Inv 41, 67, 71 text updated in FULL in `docs/invariants.md` and condensed in `CLAUDE.md`.

## Review Focus

1. Generate-made tables: four LINKED legs (one Shape) where the model picks loose tenon at some apron sites and mortise and tenon
   at others — no mortise may land at an unchosen contact; legs left consistent or unlinked. (Task 3 test "mixed choices on linked legs".)
2. A part inside a definition copy (an instance) never offers loose-tenon and never refuses the whole run. (Task 2 test.)
3. One bad site must not cost every loose choice: a together-plan string falls back to per-site planning. (Task 3 test.)
4. A loose tenon chosen next to a box mortise-and-tenon in the same leg: the planner's stops avoid the pocket, 0 `mortiseFaults`.
   (Task 3 test "beside a cut tenon".)
5. A left-alone entering part (has mortises) at a site: loose-tenon survives the pre-call; the part's size and place are unchanged
   after a loose build. (Task 2 and Task 3 tests.)

---

### Task 1: The kind, the chooser and the box recipes

**Files:**
- Modify: `src/generate/joints/sites.ts` (`JointKind`, `allowedFor`)
- Modify: `src/generate/joints/choose.ts` (`JOINTS`, `JOINERY_PROMPT`, `siteMessage`, `parseChoices`, `validChoice`)
- Modify: `src/generate/joints/featureZones.ts` (the per-kind loop)
- Modify: `src/generate/joints/recipes.ts` (`applyJoints`)
- Modify: `src/panels/JoineryDialog.tsx` (`WORDS`)
- Test: `src/generate/joints/chooseLoose.test.ts` (new); fix every existing test pinning an `allowed` list or the prompt.

**Interfaces:**
- Produces: `JointKind` includes `'loose-tenon'`; `siteMessage(doc: FlatDocument, sites: Site[], usesLoose?: boolean): string`
  (absent/false: byte for byte as today); a `loose-tenon` `JointChoice` carries no size fields.

- [ ] **Step 1: Write the failing tests** in `chooseLoose.test.ts` (fixtures: round 1's `post`/`rail` from
  `alreadyJoined.test.ts`, copied, not imported):
  - `allowedFor offers loose-tenon at end-into-face only`: a rail into a post site's `allowed` equals
    `['mortise-tenon', 'dado', 'loose-tenon', 'butt']` (no stop ends in that fixture — read the real list, assert `loose-tenon`
    sits right before `butt`); a face-against-edge and a crossing site do not contain it.
  - `JOINT_SCHEMA enum` equals the Global Constraints order; `JOINERY_PROMPT` contains both verbatim lines.
  - `siteMessage(..., true)` contains `The design already uses loose tenons.` exactly once; `siteMessage(flat, sites)` equals
    `siteMessage(flat, sites, false)` and contains no such line.
  - `parseChoices` keeps `{ site, joint: 'loose-tenon', tenonLength: 1 }` as `{ site, joint: 'loose-tenon' }` (size dropped);
    `validChoice` true for it where offered, false where `allowed` lacks it.
  - `defaultChoice` never returns `loose-tenon` over every site of the round-1 frame fixture.
  - `applyJoints` with a `loose-tenon` choice: the resulting doc equals the one built with `butt` at that site (`toEqual`), and
    `applied` has no entry for it.
  - `featureAllowed` never rules `loose-tenon` out and never calls the box trial for it: a site whose receiver has a hole in the
    tenon zone keeps `loose-tenon` while losing `mortise-tenon`; a left-alone entering part (mortised) keeps `loose-tenon` and
    loses every grow/move kind.
- [ ] **Step 2: Run** `npx vitest run src/generate/joints/chooseLoose.test.ts` — expect FAIL (kind unknown).
- [ ] **Step 3: Implement.** `allowedFor`: push `'loose-tenon'` for `end-into-face` before `butt`, no threshold (D1's trial decides).
  `featureZones`: `if (kind === 'butt' || kind === 'loose-tenon') continue;` — `TrialKind` and `GROWS_OR_MOVES_E` unchanged.
  `applyJoints`: a `loose-tenon` choice is treated exactly as butt and not pushed to `applied`. `JoineryDialog` `WORDS` gains the
  row. `parseChoices`/`validChoice`: the half-lap pattern (no sizes). `siteMessage`: the line after the existing preamble,
  before the sites, when `usesLoose`.
- [ ] **Step 4: Run** the new file, then `npx vitest run src/generate src/panels` — fix existing tests whose expected `allowed`
  lists or prompt text now include the kind (update the expectation, never weaken an assertion; list each changed test in the report).
- [ ] **Step 5: Mutate:** drop `loose-tenon` from the featureZones skip → the hole test must fail; return it from
  `defaultJoint` → the default test must fail. Restore.
- [ ] **Step 6: Commit** `feat(fu 905 r2): loose-tenon joint kind offered and parsed; box recipes build it as butt`.

### Task 2: The pre-call trial (offer only what the planner makes)

**Files:**
- Modify: `src/generate/joints/alreadyJoined.ts` (`narrowSites`)
- Modify: `src/generate/run.ts` (`runJoinery`, `joineryShape`: pass `doc`; pass `usesLoose` to `siteMessage`)
- Modify: `src/App.tsx` (the dialog's narrowing call)
- Test: `src/generate/joints/looseOffered.test.ts` (new); `alreadyJoined.test.ts` updated for the new signature.

**Interfaces:**
- Consumes: Task 1's kind.
- Produces: `narrowSites(doc: SloydDocument, flat: FlatDocument, found: readonly Site[]): { sites: Site[]; ruledOut: RuledOut[];
  loose: number[]; usesLoose: boolean }` — `usesLoose` true iff `looseTenonJoints(flat)` returned any pair (computed in the call
  narrowSites already makes; with no mortised part, false without a call). Also exported for Task 3:
  `LOOSE_AUTO: LooseFields` (the all-null fields) and `chosenContact(flat: FlatDocument, site: Site): (j: ButtJoint) => boolean`
  (true exactly for the `ButtJoint` between the site's two parts, unordered by world id; when `buttJoints` finds MORE than one
  joint between that pair it returns false for all of them — spec D4's ambiguity rule).

- [ ] **Step 1: Write the failing tests** in `looseOffered.test.ts`:
  - `a plain rail into two posts keeps loose-tenon` (the trial joins both).
  - `a site the planner skips loses it, with no ruled-out line`: a rail whose cross-section is too thin for any Auto thickness
    plus walls (read the threshold off `IMPERIAL_RULES` — `thicknesses[0] + 2 × wall` — and build the fixture just under it):
    `allowed` lacks `loose-tenon`, `ruledOut` has no entry for that site and kind.
  - `planned together`: two rails entering one post from adjacent faces at the same height such that each clears alone but the
    together-plan skips one (`looseWouldMeet`): exactly the skipped site loses the kind. (Mutate: trial each site alone → this
    test must fail.)
  - `a whole-action refusal falls back per site`: a fixture where the together-trial returns a string because of one site (e.g.
    a leaning part is refused upstream — instead use a definition copy, below — or `looseLinkedDisagree` on linked posts);
    the refusing site loses the kind, the others keep it.
  - `a definition copy never offers it`: a rail inside an instance → no `loose-tenon` at its sites; the run is not refused.
  - `a left-alone part keeps it`: the rail carries a stored mortise elsewhere on its face; `loose-tenon` survives at its site
    when the trial joins it.
  - `usesLoose` true on round 1's loose-tenoned frame, false on a project with no mortise (and `looseTenonJoints` not called —
    the spy pattern of `alreadyJoined.test.ts`).
  - `no end-into-face site → identical result object fields to today` (the trial is not run: spy on `looseTenonPlan`).
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** in `narrowSites`, after round 1's loose fixing: collect sites still offering `loose-tenon` whose parts
  are not definition copies (detect with the same predicate `looseTenonPlan` uses for `looseOutsideDefinition` — find it in
  `looseTenonPlan.ts`/`biscuits.ts` and reuse, never re-derive); copies lose the kind first. One `looseTenonPlan(doc, ids,
  LOOSE_AUTO, { only })` with `ids` the world ids of those sites' parts and `only` the OR of their `chosenContact`s. A site whose
  contact is in `plan.skippedIds` (or not joined) loses the kind. On a string: trial each site alone; any that refuses or skips
  loses it; trial the survivors together once; a second string removes the kind from all of them. No `ruledOut` entries for any
  of this. With no site offering the kind, no call.
- [ ] **Step 4: Run** the new file, `alreadyJoined.test.ts`, `src/generate`, `src/App.test.tsx`.
- [ ] **Step 5: Mutate:** skip the per-site fallback (keep the kind on a string) → the refusal test fails; drop the copy exclusion
  → the copy test fails. Restore.
- [ ] **Step 6: Commit** `feat(fu 905 r2): loose-tenon offered only where the planner joins it (pre-call trial)`.

### Task 3: The build

**Files:**
- Modify: `src/generate/run.ts` (`runJoinery`'s `build` and `evaluate`)
- Create: `src/generate/joints/looseBuild.ts` — `buildLoose(tree: SloydDocument, flat: FlatDocument, sites: readonly Site[],
  choices: readonly JointChoice[]): { doc: SloydDocument; joined: number[]; skipped: { site: number; reason: string }[]; notes: string[] }`
  (`joined`/`skipped` site ids; `notes` the verbatim skip notes plus the planner's `extra` lines in the panel's words).
- Modify: `src/document/shapes.ts` — `unlinkParts(doc: SloydDocument, ids: readonly string[]): SloydDocument` (each named part
  leaves its Shape keeping its resolved fields; a Shape left with one user dissolves, inv 45), unless an equivalent already exists
  (search `store.ts` for the Unlink action first and reuse its document function).
- Modify: `src/generate/joints/choose.ts` — `jointsRepairMessage` accepts the skipped loose sites and appends the verbatim lines.
- Test: `src/generate/joints/looseBuild.test.ts` (new); `src/generate/runJoinery.test.ts` additions (mock client).

**Interfaces:**
- Consumes: Task 2's `LOOSE_AUTO`, `chosenContact`, `narrowSites(...).usesLoose`.
- Produces: `JoinResult.applied` entries `{ site, joint: 'loose-tenon' }` for joined sites (appended after the box entries, site
  order), read by the dialog summary.

- [ ] **Step 1: Write the failing tests** in `looseBuild.test.ts`:
  - `chosen loose tenons are written by the planner`: the round-1 frame without its loose pair, choices loose at both rail
    sites → `looseTenonJoints` returns exactly those 2 pairs; every mortise has 0 `mortiseFaults`; the rail's and posts' sizes and
    positions unchanged.
  - `only chosen contacts`: a second rail chosen `butt` gets no mortise.
  - `beside a cut tenon`: one site mortise-tenon, one loose into the same post → the box pocket exists, the loose pair is
    recognised, 0 faults, no mortise overlaps the pocket's box.
  - `mixed choices on linked legs`: four legs linked by `linkByRole` (a Generate-style table), loose at the front apron's two
    sites, mortise-tenon at the back's → no mortise at either back contact, no `extra`; the legs carrying loose mortises are
    unlinked from those that do not (assert via `doc.shapes` users), and every leg's box pocket from the back aprons is intact.
  - `all four linked legs loose`: the legs stay ONE Shape.
  - `a together-plan string falls back per site`: one site made to refuse (fixture of Task 2's refusal) → the other sites are
    joined; the refusing site's note matches the verbatim skip form.
  - `a skip is a note and repair feedback`: `jointsRepairMessage` output contains `Site <N>: the loose tenon could not be made (`.
  - `no loose choice → byte for byte`: `buildLoose` returns the input `doc` object unchanged and `looseTenonPlan` is not called.
  In `runJoinery.test.ts`: a mocked client answering loose at the stretcher sites of round 1's browser-check table (four legs,
  four loose aprons, two plain stretchers): the summary's `applied` counts 4 `loose-tenon`, the 8 apron lines are unchanged,
  the message contains `The design already uses loose tenons.`
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement.** In `build`: after `writeBackFlat` + `migrateDocument`, `buildLoose(tree, flat, sites, choices)`;
  `checkDesign` runs on `flatDocument(result.doc)` WITH the loose tenons; `notes` gains its notes; `applied` gains the joined
  entries. In `evaluate`, the skipped loose sites join the feedback (`jointsRepairMessage(violations, skippedLoose)`); they are
  never added to `violations` (never counted toward "fewest", inv 41). `buildLoose`: together-plan with links as they stand; if it
  returns a link refusal (`looseLinkedDisagree`, `looseLinkSplit`), reports `extra`, or re-uses a spare union mortise at an
  unchosen contact (detect: any written mortise not on a chosen site's two parts at that contact), `unlinkParts` the chosen
  sites' parts whose Shape users are not all chosen-loose at matching contacts, then plan once more; a string at this point →
  per-site planning in site order on the running result, each refusal/skip a note. Assert after: `looseTenonJoints` recognises
  every joined pair (throw on mismatch — inv 71 ASSERTED).
- [ ] **Step 4: Run** both test files, then the full `npm test` (timing guards: re-run quietly) and `npm run build`.
- [ ] **Step 5: Mutate:** remove the unlink step → the mixed-linked test fails; plan without `only` → the only-chosen test fails;
  put skips into `violations` → a test asserting `violations` is empty with a skip must fail (add it). Restore.
- [ ] **Step 6: Commit** `feat(fu 905 r2): joinery builds chosen loose tenons through the Loose tenon planner`.

### Task 4: Docs

**Files:** `docs/invariants.md` (inv 41, 71 full text), `CLAUDE.md` (inv 41, 71 condensed; Status NEXT; test count),
`docs/module-map.md` (`looseBuild.ts`, `unlinkParts`, `narrowSites`' new signature), `docs/follow-ups.md` (905 Status line:
round 2 BUILT on branch, not merged; new entry 973 "Copy review: joinery chooses loose tenons" listing every verbatim string of
the Global Constraints; new record-only entry for any residue the reviews found), `docs/browser-verification-joinery-chooses-loose-tenons.md`
(new, NOT RUN: (1) round 1's table with stretchers, Add joinery — the stretchers offered loose-tenon, the message line sent;
(2) a fresh unlinked frame, the model's choice recorded as-is; (3) storage readback: pairs recognised, 0 faults, sizes unchanged;
two paid runs at most), `docs/history.md` (narrative), `docs/rounds.md` (row: BUILT, NOT merged).

- [ ] **Step 1:** Write inv 41's addition in full: joinery writes mortises ONLY through `looseTenonPlan`/`applyLooseTenons`, after
  the box recipes, at chosen contacts only; a skip is a note and repair feedback, never an introduced problem. Inv 71: joinery is
  a second CALLER of the ONE planner, never a second planner. Condense both into `CLAUDE.md` (every PROHIBITION verbatim in both).
- [ ] **Step 2:** The rest of the files above.
- [ ] **Step 3: Commit** `docs(fu 905 r2): invariants, module map, follow-ups, browser check (not run), history, rounds`.
