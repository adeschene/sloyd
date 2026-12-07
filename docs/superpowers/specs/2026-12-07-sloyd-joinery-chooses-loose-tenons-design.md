# Add joinery chooses loose tenons — design (fu 905, round 2)

2026-12-07. Follow-up 905 round 2: `loose-tenon` becomes a seventh joint Add joinery's chooser can pick. Round 1
(`19076c3b`, deployed) made joinery tolerate tenons and mortises; this round lets it MAKE loose tenons. The user handed
both the why and the how to Claude ("use your best judgement", twice); every decision below is Claude's call, with its reason.

## Intent

Add joinery today joins an end-into-face meeting with a cut mortise and tenon by GROWING the entering part (the stretchers in
round 1's check grew 1" at each end). Two things that cannot do:

1. Join a part that must keep its length. Since round 1 a part with a tenon or mortise is left alone, so every meeting it
   enters is left butt (`<Rail> has mortises, so joinery leaves its size and place alone.`). A loose tenon changes no part's
   size or place: two mortises and a separate tenon. It is the one joint that can still join such a part.
2. Match a piece whose other joints are loose tenons (Loose tenon the joints, an apron added with `Loose tenon`). Today the
   AI would mix in cut tenons.

## Goals

1. `loose-tenon` is a joint the chooser can pick at an end-into-face site, offered only where the Loose tenon planner would
   actually make it (no offered kind that then silently comes back butt, where that can be known before the call).
2. A chosen loose tenon is written by `looseTenonPlan` + `applyLooseTenons`, the ONE planner (inv 71): Auto sizes, shop-made,
   one or two rows as Auto decides, square ends. What it writes is an ordinary recognised loose pair: the Loose tenon panel's
   Again / Remove, the cut list, the plans, weight and the checks read it exactly as a hand-made one.
3. The entering part's left-alone rule stays: a part with a tenon or mortise is still never resized, trimmed or moved; it
   may now be loose-tenoned, because that changes neither.
4. A project where the chooser picks no loose tenon builds byte for byte as before (documents; the call's system prompt
   and schema change for every run — see Constraints).

## Non-goals

- Generate's design schema (fu 322): unchanged, byte-identical.
- Dominos, typed sizes, round ends, a material, or Rows from the AI: none. The model supplies JUDGMENT only (the joinery
  prompt's own line); sizes come from the planner's Auto. The user changes them afterwards with the panel's Again.
- Loose tenons at face-against-edge or crossing sites, and miters (the planner's `buttJoints` offers end↔face and end↔edge;
  joinery's sites that are not end-into-face keep their kinds).
- A joined Refine or Repair re-choosing loose tenons. A joinery-made loose pair is not a joinery CUT, so the read-back never
  records it; it travels like a hand-made pair (round 1: its parts are left alone, kept exactly by Refine, its contact never
  sent again).
- The fallback defaults (`defaultChoice`, used when the call fails): unchanged; they never pick `loose-tenon`.

## Anti-goals

- A second loose layout or converter. Joinery never writes a `Mortise` itself.
- Loose tenons replacing cut mortise and tenon as the default. Rails into legs still take cut tenons unless the site cannot.
- An offered loose tenon that the build then skips without saying so.

## Approaches considered

- **A. Plan the chosen loose tenons through the Loose tenon planner, after the box joints (chosen).** `applyJoints` builds every
  other choice on the flat document exactly as today (a `loose-tenon` choice builds nothing there, like butt); the tree is
  written back; then ONE `looseTenonPlan(tree, ids, AUTO, { only })` over the parts of the chosen sites, `only` keeping exactly
  the chosen contacts, and `applyLooseTenons`. The planner already avoids rectangular cuts (its stops), existing mortises (fu
  922/940 shortening and staggering), and confirms every mortise by `mortiseFaults`; its result is ASSERTED by the recogniser.
- **B. A loose-tenon recipe inside `applyJoints` via `pocketFor`.** Rejected: a second loose layout (inv 71's ONE planner), and
  the box read-back (`readJoints`) would then have to unjoin mortises it did not write as cuts.
- **C. No chooser change; a "loose-tenon the butts" step after the run.** Rejected: not what round 2 is, and it would loose-tenon
  meetings the model chose butt for a reason (a top on legs).

## Decisions

**D1 — Where it is offered.** `allowedFor` adds `loose-tenon` at an `end-into-face` site when the planner's own minimum is met:
the entering part at least `2 × wall + 1/4"` thick on the contact's short side and the receiver at least `3/8" + c + wall` deep
— the builder reads the exact numbers off `looseTenonPlan`'s Rules (`looseTooThin`, `looseTooShallow`), never invents them.
Then a pre-call TRIAL, in the narrowing step (beside `featureAllowed`, after `narrowSites`): one `looseTenonPlan` over every
site still offering `loose-tenon`, `only` those contacts, on the ORIGINAL document; a site whose contact the trial skips loses
`loose-tenon` (no summary line: a kind not offered is not news, the stopped-dado end precedent). The trial plans all such sites
TOGETHER, so a skip for meeting another planned loose joint is seen — conservative in the right direction: a site that clears
alone but not with its neighbours keeps the kind only if the together-plan joins it.
*A whole-action refusal (a string) from the together-trial* (builder check Q2): each such site is trialled ALONE; a site whose
own trial refuses or skips loses the kind; the survivors are trialled together once more, and a second string withdraws
the kind from all of them (no line; a kind not offered is not news). A site whose entering or receiving part is a
DEFINITION COPY never offers the kind (the planner refuses `looseOutsideDefinition` for a joint inside a copy; joinery joins
copies per copy, the planner never does).
*The trial reads the ORIGINAL document* (builder check Q3), not the box result: the box choices are not known before the call.
So "offered, then skipped at build with a note" is a regular, reported outcome (D4), never silent.
*Why:* Goal 1; the trial is the round-1 trial-based ruling-out pattern. *Cost if wrong:* a kind offered then skipped at build
(D4 reports it), or one withheld that would have fitted.

**D2 — The left-alone rule.** featureZones never judges `loose-tenon`: it is NOT a `TrialKind`, `GROWS_OR_MOVES_E` is unchanged,
and the box-trial loop skips it explicitly, as it skips butt (builder check: an entry there would fall through to the box
`conflict`). The pre-call rule removes only grow-or-move kinds, so the kind survives at a left-alone part's sites. `recipes.ts`' `jointed`/`leftAlone` are untouched (they
judge the box recipes, which never see a loose-tenon choice). Every other feature rule (holes, curves, profiles, bands,
mortises in the way) does NOT judge loose-tenon by box: the planner's own faults and stops decide (D1's trial), because its
mortise is not the box recipe's pocket.
*Why:* Intent 1, Goal 3. *Cost if wrong:* a loose tenon offered at a site a feature rule would have closed; the trial and the
build's `mortiseFaults` still refuse a faulted mortise, so the cost is an offer the build skips (D4).

**D3 — The prompt and the schema.** `JOINTS` gains `loose-tenon` (last before `butt`, so `allowedFor`'s order stays JOINTS
order). The prompt gains one joint line and one rule of thumb, nothing else:
- `loose-tenon: a separate tenon glued into a mortise in EACH part; neither part changes length. No sizes: the program sizes it.`
- Rule of thumb, appended: `Choose loose-tenon only where mortise-tenon is not offered, or where the design already uses loose
  tenons (the message says so).`
`siteMessage` adds ONE line, `The design already uses loose tenons.`, when the document has ANY recognised loose pair, at a
site or not (builder check: `narrowSites` today returns only site ids; it is widened to return the pair count it already
computes — the recogniser runs only when some part has a mortise, and a document with none has no pair — never a second call). `parseChoices`/`validChoice` accept
`loose-tenon` with no size fields (a size given is ignored, as for half-lap).
*Why:* Anti-goal 2 (cut tenons stay the default); the model needs to know the piece's style to match it. *Cost if wrong:* the
model over- or under-uses loose tenons; the words are a copy-review item (below).

**D4 — The build.** In `runJoinery`'s `build`: `applyJoints` as today (a `loose-tenon` choice is treated as butt by every box
recipe and by `applied`'s counting until D4 relabels it); `writeBackFlat` to the tree; then, when any site chose `loose-tenon`,
`looseTenonPlan(tree, ids, AUTO_FIELDS, { only })` with `ids` the WORLD ids of the chosen sites' parts and `only(j)` true
exactly for a `ButtJoint` whose two parts are a chosen site's enter and receive (unordered) — matched by part pair; a pair
with more than one contact is matched by the contact (the builder checks whether joinery's site and `buttJoints`' joint can
disagree, and refuses to guess: an ambiguous match is skipped and reported). A string (whole-action refusal) from the planner
leaves every loose choice butt and adds its sentence as a note. `applyLooseTenons` writes the plan. The checks
(`checkDesign`, introduced problems) run on the result WITH the loose tenons, so the repair loop sees them.
*Skips:* each planner skip is reported in the planner's own words (`LoosePlan.skipped`, the panel's skip text) as a summary
note `<enter> → <receive>: left as a butt — <reason>.` and the site counts as butt. `LoosePlan.extra` (a joint completed on
an unselected part) is reported the panel's way.
*Linked parts* (builder check Q1; Generate links legs by role). The loose plan never writes a mortise to a part, or at a
contact, that no chosen site names. It is planned with the links as they stand after the box write-back first: four legs
all loose-tenoned plan as ONE union and stay linked (the planner's fu 938 rule). When that plan refuses for a link reason
(`looseLinkedDisagree`, `looseLinkSplit`), reports `extra`, or writes a re-used or spare union mortise at a contact no chosen
site names, the chosen sites' parts whose Shape is not wholly covered by matching choices are UNLINKED first (each keeps its
resolved fields: joinery's own per-copy write-back rule) and the plan is made once more; what that second plan still
refuses or skips is reported per site. The builder finds or adds the one per-part unlink helper (`shapes.ts`).
*A whole-action refusal at build* (Q2): the together-plan's string never turns every choice butt silently. The sites are
then planned one at a time, in site order, each on the running result; a site whose plan refuses or skips is left butt
with its sentence as a note.
*Repair feedback* (Q3): a chosen loose tenon the build skipped is ALSO repair feedback — `Site N: the loose tenon could not be
made (<reason>); choose another joint.` — so the model can switch it on its retry, within the existing `MAX_REPAIRS` (the
estimate already prices 1 + MAX_REPAIRS calls). It is not an introduced problem and never counts toward "fewest" (inv 41).
*Summary:* the joints line counts loose tenons as their own kind (`4 joints: 2 mortise and tenon, 2 loose tenon`).
*Why:* A; inv 71's ONE planner; inv 41's "blamed only for what it caused" holds because introduced problems are measured after.
*Cost if wrong:* the order (box joints first) means a loose mortise is planned around box pockets, never the reverse; a
recipe that would have needed to avoid a loose mortise cannot (none can meet one: the box joints are built first and the
planner's stops avoid them).

**D5 — Refine, Repair, the record.** Nothing new. The read-back (`readJoints`) reads cuts, so a loose pair is never recorded;
the next run, Refine or Repair treats it as round 1 treats any recognised pair. Inv 41's text gains the second writer: joinery
writes loose tenons ONLY through `looseTenonPlan`/`applyLooseTenons`.

**D6 — The estimate.** Unchanged per site (`JOINERY_OUTPUT_PER_SITE`); a loose-tenon answer is shorter than a sized one.

**D7 — No schema change.** Mortises exist at schema 49; rollback to `b93e5fba` is free (an older build reads the pairs as
hand-made ones).

## Constraints

- Inv 41 (one decider, blame only what it caused, every refusal before any mutation), inv 71 (THE recogniser, ONE planner;
  never paired by proximity; output ASSERTED), inv 67 (mortise faults never widened), inv 56/61 (`cornerJointed` not widened).
- Generate's schema byte-identical. The joinery system prompt and `JOINT_SCHEMA` change for every run: prompt caching
  re-warms once; the estimate's prefix length changes with them (it reads them).
- Documents: a run choosing no loose tenon is byte for byte as before; a project with no end-into-face site is unaffected.
- Paid runs for the browser check: within the 10 approved per feature.

## Owed to the user

- A copy review of the new words (D3's prompt line and rule, the site-message line, D4's skip note and the summary kind).
- The browser check: one or two paid runs (a table whose aprons carry mortises, plus plain stretchers; a piece already
  loose-tenoned with a new rail).

## Left to the builder

Exact thresholds (read off the planner), file placement of the trial (`alreadyJoined.ts` beside `narrowSites` is the
natural home), the `only` matching (D4's ambiguity rule), the exports allow-list, and the test fixtures (round 1's frame
and table fixtures are the starting point).

## Amended (implementation) — 2026-12-07

Claude's calls during the build (branch `joinery-chooses-loose-tenons`, `d9d27b2c..2d4b6843`), each recorded with its reason and
cost in the SDD ledger; where this block and the text above disagree, this block governs.

- **A1 (D1) No static threshold in `allowedFor`; the trial is the gate.** `allowedFor` offers `loose-tenon` at every
  `end-into-face` site; the pre-call trial alone decides. The planner's skips ARE its minimums (`looseTooThin`, `looseTooShallow`,
  too short), so a copied threshold could only disagree with them. Cost: one planner call (more on a refusal) per narrowing; `narrowSites` measured 10–25 ms in all on 12–20-site tables.
- **A2 (D1) The copy exclusion also covers both parts in ONE definition.** The trial withholds the kind when either part is a
  definition copy by `outsideDefinition`'s own per-part test, now exported as `splines.ts` `definitionCopy` (one predicate), so a
  frame wholly inside a definition placed twice is not offered it either; a definition placed once is no copy and is trialled.
- **A3 (D1) The trial plans links as they stand.** A link-only refusal (`looseLinkedDisagree`, `looseLinkSplit`) withholds the kind,
  though the build's unlink might have made it (conservative: not offered is never silently skipped). None reproduced; record-only
  (fu 974). A plan that does not account for every trialled site is read as a whole-action refusal (the guard).
- **A4 (D4 Q3) A loose skip ALONE earns no retry.** The shared `runRepairLoop` stops at 0 violations and is unchanged; the skip
  stays a note, and its `Site N: …` feedback line is sent only when a retry happens anyway (another violation). The trial
  pre-filters, so a build skip is rare. Cost: a rare skipped site stays butt where a retry might have picked mortise and tenon
  (the user can re-run).
- **A5 (D4, linked parts) A linked leg's union mortise on a CHOSEN part away from any contact is accepted** (the Loose tenon panel's
  fu 938 union behaviour; four linked legs all loose stay one Shape). Only a mortise written AT an unchosen contact (its mouth on
  that contact's face rectangle) or to a part no chosen site names forces the unlink. Cost: a spare mortise on a leg face no apron
  meets, on asymmetric linked tables only.
- **A6 (D4) `LoosePlan.extra` triggers the unlink instead of a note.** `extra` is a mortise at an unchosen contact, which A5's rule
  forbids; after the unlink the chosen parts are plain and `extra` cannot occur.
- **A7 (D4) A skipped loose site appears in `applied` as `butt`** ("the site counts as butt"), beside `loose-tenon` entries for the
  joined ones, in site order after the box entries. The dialog's summary words are `loose tenon` / `loose tenons` (D4's example
  `2 loose tenon` reads `2 loose tenons` as built).
- **A8 (D4) `unlinkParts` lives in `treeEdit.ts`, not `shapes.ts`** (`tree.ts` imports `shapes.ts`; the function needs `partAt`,
  `resolvedPartAt` and `updateContainer`). The store's Unlink now calls it: one home.
- **A9 (D4) An uncured linked stray is a per-site skip; a throw only when the planner provably broke `only`.** A stray still there
  after both unlink levels (the evidence's Shape users, then every chosen one) is the refusal `a linked part would get a mortise
  where no loose tenon was chosen`: per site, a skip note; together, the per-site fallback. It throws only when no written part is
  a Shape user. Clause (b) is a MOUTH test (fix round 1: a floor merely near an unchosen contact's face is no stray).
- **A10 (D4 ambiguity)** A chosen site whose two parts no longer meet at exactly one contact on the post-box tree is skipped with
  `they do not meet at one face` (unreachable today: the trial required one contact, and the box joints add none; copy review fu 973).
- **A11 (D2) `TrialKind = Exclude<JointKind, 'butt' | 'loose-tenon'>` (`featureZones.ts`): `loose-tenon` is never box-judged.**
  No box trial or feature rule in `featureZones.ts` judges the loose kind; the loose tenon planner's own faults and stops decide,
  through D1's pre-call trial (`alreadyJoined.ts`). This is D2's intent written into the type, so a box rule can never withhold or
  admit a loose tenon, and `GROWS_OR_MOVES_E` (a table over every `TrialKind`) need not decide it.
- **A12 (D1, D4) The whole-action fallbacks are tested with a MOCKED planner string.** The trial's alone-then-together and the build's
  per-site fallback are proved only against a mocked `looseTenonPlan` refusal (`Rail 2 is not joinable today.`); no real whole-action
  refusal was reproduced at a trial or build (four linked layouts probed; fu 974 (c)). The build's accounting fail safe (fix wave: a
  plan that neither joins nor skips a chosen contact is the refusal `the loose tenon plan did not account for this joint`, so the
  per-site fallback and its skip notes take over, never a throw in the ASSERT) is likewise proved on a mocked plan.
- **A13 (D4, linked parts) An unlink is said once.** A build that unlinked any chosen Shape user (an unlink that LANDED in the
  returned document) adds ONE note: `<names> unlinked: joinery gave them loose tenons their linked parts do not have.` (copy review fu 973, the user's pick: `Unlinked <names>, so each keeps its own joints.`), `<names>` the
  unlinked chosen parts' flat display names in flat order, joined `A`, `A and B`, `A, B and C` (`looseTenonText.ts` `looseUnlinked`).
  It goes in `notes` (the dialog), never in `skipped` (the model's repair turn). A partner in no chosen site whose Shape dissolved
  under it got no loose tenon and is not named. Copy review fu 973.

Owed to the user: the copy review fu 973 and the browser check (`docs/browser-verification-joinery-chooses-loose-tenons.md`).
