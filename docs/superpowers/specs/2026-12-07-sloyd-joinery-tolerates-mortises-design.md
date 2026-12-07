# Joinery tolerates tenons and mortises — design (fu 905, round 1)

2026-12-07. Follow-up 905, "Generate and joinery authoring loose tenons", split in two rounds (the user picked option 1):
**round 1 (this spec)**: Add joinery, Repair and a joined Refine stop refusing a project that has a rectangular tenon or a
mortise; **round 2 (its own spec, later)**: `loose tenon` as a seventh joint Add joinery can choose. The user handed the
how to Claude ("use your best judgement"); every decision below is Claude's call, with its reason.

## Intent

Today a single stored mortise or cut rectangular tenon anywhere in a project closes Add joinery, Repair and a joined
Refine to the whole project (`rectJointRefusal`, `joineryRefusal`'s third step, apron tenons spec §6):
`Add joinery can't join a part with a tenon or mortise yet: Rail.` So a user who loose-tenons an apron by hand, adds an
apron with cut or loose tenons, or uses Loose tenon the joints, can no longer ask the AI to join the rest of the piece.

Round 1 makes those parts **left alone** instead: joinery joins everything else and never resizes, trims or moves a part
with a tenon or mortise, and never cuts into a mortise. Round 2 depends on it: without round 1, a loose tenon the AI
chose would close the project to the very tools that made it.

## Goals

1. Add joinery runs on a project with rect tenons and/or mortises (any source: Loose tenon the joints, Add apron, Mortise
   to fit, Properties), joining the other contacts.
2. A part with a rect tenon or a mortise is never resized, trimmed or moved by joinery (any recipe, any end, any axis),
   exactly as a box-jointed or dovetailed part is today (`recipes.ts` `jointed`/`leftAlone`).
3. No joinery pocket meets a stored mortise (featureZones' mortise rule, written in apron tenons §6 and unreachable until
   now).
4. A contact already joined by a recognised loose tenon is never sent to the model and is reported
   truthfully, not as "mortises in the way".
5. Repair and a joined Refine follow: a joined project (joinery cuts present) that also has tenons/mortises is repaired or
   refined, joints kept; the rare project whose read-back would move a mortise is refused by the existing proofs (D5).
6. A project with no rect tenon and no mortise is byte for byte as before on every path (runJoinery, Repair, Refine,
   the estimate).

## Non-goals

- Joinery CHOOSING a loose tenon (round 2).
- Generate's design schema: unchanged, byte-identical (fu 322). Generate makes no joints today; nothing changes there.
- The other whole-project refusals stay, unchanged and in order: leaning (`leaningRefusal`), round tenons
  (`tenonRefusal`), miter slots (`splineRefusal`), key kerfs (`keyRefusal`), face biscuit slots (`faceSlotRefusal`),
  compound cuts (`compoundRefusal`), tapers/angles into joints, tilted rows in a joined Refine. Each could follow the same
  pattern later; each needs its own measurement (a slot or kerf lives on a miter joinery's recipes could move). Recorded
  as a follow-up at the round's close, not done here.
- Refine's keep rules (inv 56: `keptWhole`, `keepsExactly`): unchanged. A tenoned/mortised part is already kept exactly
  with its assembly whole.
- No schema bump: nothing new is stored. Rollback is free.

## Anti-goals (would make this a failure even if it "works")

- A loose pair or a cut tenon's joint broken by a joinery run: a mortise moved off its partner, a tenoned part grown,
  shrunk or moved, a pocket cut through a mortise.
- Widening `cornerJointed` (inv 56 PROHIBITION territory: `keptWhole` is read only at Refine's keep sites, never joining
  `cornerJointed`). The left-alone predicate is joinery-local.
- A paid call spent on a contact that can only end butt (goal 4 decides it before the call).
- Weakening any existing check, gate or fault rule to let a result pass.

## What was measured (2026-12-07, a throwaway probe, the refusal bypassed)

On a frame of two 1-1/2" posts:
- **Cut rect tenons** (a rail with two 1" tenons in two stored mortises, the `rectTenonsRefine.test.ts` stool shape): the
  tenoned rail makes **no site** (its stock overlaps the posts; `findSites` reads touching contacts). A plain lower rail
  between the same posts got its two default mortise-and-tenon joints; the gate (`gateUnjoin`) read exactly those two back.
- **Loose tenons** (the rail butting the posts, `looseTenonPlan` Auto: 2 joints): the rail's two contacts ARE sites;
  `featureAllowed` narrowed both to butt alone, ruled out by `mortises` (the rail's end mortises touch the growing end;
  pockets into the posts meet theirs), so neither would be sent. The lower rail joined as before; the gate read back
  exactly its two joints; every mortise unchanged.

So the existing machinery already does the right thing on the plain case. What it does not cover, and this spec adds:
a resize at an end a mortise does NOT touch, a move (rabbet panel, half-lap, a carried rider), a trim of a third part,
and the misleading summary line.

## Design

### D1. The refusal comes off (Claude's call: the whole step, all three entries)

`rectJointRefusal` leaves `joineryRefusal`'s chain, Repair's chain (`repair.ts`) and `plainForRefine`. The function, its
`RECT_JOINT_TEXT` and the tests pinning it go (no caller left; `src/exports.test.ts` would fail a dead export). The
chain's order is otherwise unchanged. Comments that cite "the decider's third step" are renumbered in words.

### D2. Left alone (recipes)

`recipes.ts`' local `jointed` widens to `cornerJointed(b) || hasRectTenons(b) || hasMortises(b)`; `cornerJointed` itself is
untouched. Every existing `jointed` site then covers tenoned/mortised parts with no new branch: a grow of E (mortise-tenon,
dado, stopped dado) is skipped; a rabbet unit whose panel or a carried rider would move, or a part it would trim, is refused;
a half-lap that would move E is refused. `leftAlone(b)` picks the sentence by kind, the box-joint and dovetail sentences
first (as today), then the new one:

`<part> has a tenon or mortise, so joinery leaves its size and place alone` (Claude's call: the existing refusal's
"tenon or mortise" words, the existing left-alone frame; copy review at the merge).

A pocket cut INTO a tenoned or mortised receiver stays allowed (as for box joints), subject to D3.

**Pre-call (ruling during Task 1, 2026-12-07):** `featureAllowed` decides by trial runs through `applyJoints`, and a trial
that D2 skips rules nothing out, so a grow site on a left-alone part would be sent and only skipped after the call. So
`featureAllowed` rules out, BEFORE any trial, every grow kind (mortise-tenon, dado, stopped dado) whose ENTERING part has a
rect tenon or mortise, and a rabbet or half-lap whose moved part does: part = that part, word `mortises` when it has a
mortise, else `tenons` (a new `FeatureWord`, verb `are`). Its early-return gate adds `hasRectTenons`. Box-jointed and
dovetailed parts are unchanged (they keep today's post-call skip; recorded for the follow-up). A carried rider or a
trimmed third part stays a post-call refusal (rare; recorded).

Resolution: `flatDocument` resolves a Shape's mortises onto every user, so a linked part counts. A FAULTED tenon or
mortise counts (as the old refusal did): stored is what the user has, faulted or not.

### D3. Pockets and mortises (featureZones, unchanged code)

`featureZones.ts`' mortise rule (bores' rules, by `mortiseRegion`, in the original frame by the running shift) becomes
reachable. Its code is unchanged; its doc comment's "Unreachable from the dialog and `runJoinery`" is replaced by what
now reaches it. It rules a kind out BEFORE the call where a POCKET meets a mortise (on a receiver) or a trim's slab meets
one. Its growing-end check is a backstop: since D2's pre-call (amended during Task 3, 2026-12-07, Task 1 review m1) an
ENTERING part with a rect tenon or a mortise has every kind that grows or moves it ruled out before any trial, so "a
mortise touches a growing end" can no longer fire for one. D2's `applyJoints` skip is the backstop after the call for what
featureZones does not watch (a carried rider, a trimmed third part's own move). The pre-call rule reads a table of the
kinds that grow or move the entering part (`GROWS_OR_MOVES_E`, every non-butt kind today, checked over every kind at
compile time), so a future kind that only pockets the receiver is decided there, not ruled out silently (Task 1 review m2).

A cut rect tenon's wood lies inside its partner's mortise (`seatedInMortise`), so a pocket that would meet the tenon
meets the mortise first. A tenon whose mortise is missing or faulted is not seated, and its wood overlaps the other
part's stock (a preexisting overlap problem); no new rule for it (Claude's call: no recipe pockets a part at a site that
does not exist, and the measured stool shows no site there). The plan must probe this case and record what it finds.

### D4. Already loose-tenoned (new, one helper for `runJoinery` AND the dialog)

A site whose two parts already share a recognised LOOSE PAIR across that contact (`looseTenonJoints`, THE recogniser,
inv 71) is fixed as butt, never sent to the model, never counted in the estimate, and gets its own summary line in place
of the ruled-out line:

`Rail → Post A: left as it is — already joined with a loose tenon.`

(Claude's call on the words; one line per site, at the ruled-out line's place in the notes.) "Across that contact": the
pair's two parts are the site's `enter` and `receive` (either order) and its mouths lie on the site's contact plane; a
pair between the same two parts at another contact does not fix this site. The plan decides the exact test from the
recogniser's output.

The narrowing lives in ONE helper both callers use: `runJoinery` (`run.ts`) and the dialog's own site step
(`App.tsx`'s `featureAllowed` call, whose sites feed `joineryEstimateUsd`); otherwise the estimate would count the
already-joined sites (builder check (b)).

Precedence (Claude's call): already loose-tenoned first; a site not already joined but narrowed to butt by a mortise
keeps today's ruled-out line (another joint's mortise in the way IS in the way).

**A seated CUT tenon is not built into D4** (Claude's call, builder check Q4): a cut-tenoned part's stock overlaps its
partner, so `findSites` makes no site there (measured on the stool); a "mortise and tenon" line would be unreachable. A
test pins that the stool's tenoned contacts make no site, so a future site finder that starts finding them fails loudly.

### D5. Read-back (Repair and a joined Refine): no new guard (Claude's call, builder check Q1–Q3)

The worry: a part joinery GREW, later given a tenon or mortise. Reading its joint back shrinks it, and the re-join
leaves it alone (D2).

**Amended during Task 4 (2026-12-07, measured; coordinator's ruling):** the original premise here, "`resizeEnd` does not
rebase mortises", was stale: `resizeEnd` has re-anchored mortises since fu 721 (and face biscuit slots since fu 857). The
real cause of a moved mortise was the read-back's own resize, `readJoints`' `resizeAt` (`unjoin.ts`), documented as
`resize`'s exact inverse but re-anchoring neither; `sameJoined` compares neither, so with D2's widening removed the gate
passed with the mortise 1" off. Fixed in Task 4: `resizeAt` now re-anchors both as `resizeEnd` does, and the read-back
keeps them in the wood (pinned). The refusals below stand because D2 leaves the part alone in the re-join; measured with
the widening removed, Refine's round trip is now exact, so its refusal is conservative rather than protective (Repair's
was always conservative: it never changes a size or a position).

Both paths already refuse that case through their own proofs, before any check this spec could add:
- **Refine**: `gateUnjoin` proves a read-back by re-joining it (`unjoin.ts` `proved` → `rejoin` → `applyJoints`). Under D2
  the re-join leaves the part alone, `sameJoined` fails, and the gate refuses with `GATE_REFUSAL` (reason `joints`).
  This is the same thing a dovetailed part gets today. A dedicated sentence would need the check moved ahead of the
  gate's proof, which is real change to the gate for a rare case.
- **Repair** never changes a size or a position (its output is `{ ...stored, cuts }`), and its `rejoin` and closing
  `gateUnjoin` refuse with `REPAIR_REFUSAL`.

So D5 adds no code. It adds a fixture per path that PINS those refusals: a joined-then-mortised entering part, Refine →
`GATE_REFUSAL`, Repair → `REPAIR_REFUSAL`. Each is mutated by removing D2's widening; the plan measures whether the
refusal then still fires (if it does, the pin is not about D2 and says so). The joined Refine's (c) guard (`changedBoxJointed` over `guardedKept`, which already includes
`keptWhole` parts, with the re-ground drop exempt) stays as the final backstop, unchanged.

### D6. Words and notes

New strings: the left-alone sentence (D2) and the already-loose-tenoned line (D4). Each in the text
module its family lives in (the plan picks: `boxJointText.ts`/`dovetailText.ts` sit beside theirs; `ruledOutText.ts` for
D4). A copy review before the merge.

## Invariants and docs

- Inv 41: the refusal list loses its tenon-or-mortise step; "joinery leaves alone" gains tenoned and mortised parts.
- Inv 67 / 71: a line that joinery leaves a tenoned or mortised part's size and place alone, never cuts into a mortise,
  and never sends an already-joined contact.
- `docs/invariants.md` in full, CLAUDE.md condensed; `docs/module-map.md` (tapers.ts loses `rectJointRefusal`, recipes,
  featureZones, run.ts); `docs/follow-ups.md` 905 narrowed to round 2, and a new record-only entry for the other refusals
  (non-goals).

## Testing

- Byte for byte: every existing joinery, Repair and Refine suite green unchanged except the tests that pinned the refusal
  (`tapers.test.ts`' rect-joint cases, `rectTenonsRefine.test.ts`' "a joined Refine refused up front"), which are
  REWRITTEN to the new behaviour, not deleted.
- Fixtures (each mutated, CLAUDE.md "mutate the test"): the loose frame + plain rail (joined, mortises unchanged, sites
  not sent, D4 line); the cut-tenon stool + plain rail; a mortised part as a rabbet panel / half-lap / trimmed third part
  (D2 refusals); a mortised part grown at a mortise-free end (D2 skip, not featureZones); a pocket meeting a leg's
  mortise from an adjacent face at the same height (D3); a linked (Shape) mortised pair; a joined-then-mortised entering
  part (D5: Refine `GATE_REFUSAL`, Repair `REPAIR_REFUSAL`); a Domino pair; a faulted mortise.
- Property: `unjoin.property.test.ts`' families gain a mortised member where the generator allows, proving any Add
  joinery output over such a project still reads back.
- Browser (owed, dev server, the user watching): a loose-tenoned table with plain stretchers → Add joinery (a paid run;
  within the 10 approved) joins the stretchers and leaves the loose joints alone; the notes read as D4.

## Left to the builder

The exact pair-to-site matching in D4 and the helper's name and home; where each string lives; the fixture set beyond the
list above.
