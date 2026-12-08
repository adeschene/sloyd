# Joinery tolerates miter slots, key kerfs and face biscuit slots — design (fu 970)

2026-12-08. Follow-up 970, "The other whole-project joinery refusals, and round 1's own residue". The user is clearing the
backlog ("no specific piece") and handed the how to Claude, with two picks of their own: **plan A** (below) and **option 2
for residue (d)**. Every other decision is Claude's call, marked, with its reason.

## Intent

Today one spline slot, key kerf or face biscuit slot anywhere in a project closes Add joinery, Repair and a joined Refine
to the WHOLE project (`splineRefusal`, `keyRefusal`, `faceSlotRefusal` in `tapers.ts`). A user who splines a box's miters
or biscuits a carcase can no longer ask the AI to join its bottom, shelves or dividers. fu 905 round 1 lifted the same
block for rect tenons and mortises (spec `2026-12-07-sloyd-joinery-tolerates-mortises-design.md`, its D1–D6): joinery
leaves such a part's size and place alone, keeps its pockets off the feature, and joins everything else. This round does
the same for the slot family, and closes round 1's residue.

## Plan A (the user's pick) — scope

1. **In:** miter slots (spline and biscuit-in-miter, inv 68), miter key kerfs (inv 69), face biscuit slots (inv 70).
2. **In:** round 1's residue (a), (c) and (d) (below); (b) stays record-only.
3. **Out, closed as intended:** the lean refusal (inv 57: "joinery and Repair refuse") and the compound-cut refusal
   (inv 59: "every reader is correct or refuses"). Lifting either rewrites an invariant for features joinery would leave
   alone anyway; the round records them as decided, not open.
4. **Out, moved:** the round-tenon refusal (`tenonRefusal`) goes to fu 460 (per-site ruling-out of round tenons), where it
   already belongs.

## Goals

1. Add joinery runs on a project with miter slots, key kerfs or face biscuit slots, joining the other contacts.
2. A part with any of them is never resized, trimmed or moved by joinery (any recipe, any end, any axis).
3. No joinery pocket meets a stored slot or kerf.
4. A contact already joined by face biscuits is never sent to the model, and is reported truthfully.
5. Repair and a joined Refine follow; the read-back gate can SEE a moved slot, kerf or mortise (today it cannot).
6. A project with none of the three is byte for byte as before on every path (runJoinery, Repair, Refine, the estimate).
7. Residue (a): a box-jointed or dovetailed ENTERING part's grow and move kinds are ruled out BEFORE the call.
8. Residue (d), option 2: a joined Refine whose re-join only re-cuts a kept part's joinery POCKETS keeps the joints.

## Non-goals

- Joinery choosing splines, keys or biscuits. Generate's schema: unchanged, byte-identical (fu 322).
- A rebase of miter slots or key kerfs in `resizeEnd`/`resizeAt` (measured: needed only if a slotted part is trimmed
  across its width, which goal 2 forbids). Recorded, not built.
- Round 1's residue (b) (a carried rider or a trimmed third part with a tenon or mortise is a POST-call refusal): stays
  record-only; this round adds no new rider rule (rare; measured nowhere).
- No schema bump: nothing new is stored. Rollback is free.

## Anti-goals

- A spline, key or biscuit joint broken by a joinery run: a slot moved off its partner, a slotted part grown, trimmed or
  moved, a pocket cut through a slot or kerf.
- Widening `cornerJointed` (inv 56 PROHIBITION territory). The left-alone predicate stays joinery-local, as round 1's.
- A paid call spent on a contact that can only end butt.
- Weakening any existing check, gate or fault rule to let a result pass (invs 68, 70 PROHIBITIONS: no fault rule widened).
- Residue (d) loosening the guard for a BOX-JOINTED or DOVETAILED kept part (inv 61 PROHIBITION: "do not drop the (c) guard").

## What was measured (2026-12-08, a throwaway probe, the refusals bypassed)

Fixtures from the real planners (`splinePlan`, `keyPlan`, `biscuitFrame`, `buttBiscuitPlan`), each with a plain part added;
every site, every allowed kind, through `applyJoints` with the other sites butt:

- **Mitered corners make no site**, with splines, keys or biscuits (the boxes overlap at the corner).
- **featureAllowed sees none of the three**: its early gate (`featureZones.ts`, the `flat.boards.some(...)` line) and
  `watchFeatures` watch holes, mortises, rect tenons, shapes and bands only.
- **Splined box, bottom UNDER the walls (rabbet sites):** one rabbet with the others butt trims the walls 4 → 3.5 and moves
  them up 1/2"; the slots go `off-face` and `breaks-out`; `splineJoints` 4 → 0. At 3/8" depth the pocket also `meets` both
  slots. All four rabbets together came out clean — so a model choosing a subset destroys the splines.
- **Splined frame + panel:** the panel's dado pocket in the rail `meets` both spline slots; `splineJoints` 4 → 2.
- **Splined box + bottom between walls / divider:** pockets only, harmless (slotted walls unchanged, 4 joints kept).
- **Keyed box and frame:** harmless (kerfs sit at the outside corner edge); the rabbet-under case not run with keys.
- **Biscuit-miter frame + panel:** harmless.
- **Face-biscuited carcase + shelf + divider:** 8 sites. Sites 1–4 ARE the biscuited joints: every non-butt kind grows the
  side into the bottom/top, its slots ride the end, the receiver's pocket `meets` its own slots, biscuit pairs 8 → 6.
  Sites 5–8 (shelf, divider): pocket only, harmless.
- **Read-back:** `resizeAt` re-anchors mortises and face biscuit slots (as `resizeEnd`); neither rebases miter slots or
  kerfs. **`sameJoined` compares no miter slots, kerfs, face slots or mortises**: a stored slot or kerf shifted 1/4" in the
  joined document still PASSED `gateUnjoin` in all 5 cases.

## Design

### D1. The three refusals come off (Claude's call: all three, all entries)

`splineRefusal`, `keyRefusal` and `faceSlotRefusal` leave `joineryRefusal`'s chain, Repair's chain (`repair.ts`) and
`plainForRefine` (`refine.ts`). Their texts (`SPLINE_TEXT`, `KEY_REFUSAL`, `FACE_SLOT_REFUSAL`) and the tests pinning them
go or are REWRITTEN to the new behaviour (`src/exports.test.ts` fails a dead export). The chain's order is otherwise
unchanged: lean, round tenon, compound, tapers/angles.

### D2. Left alone (recipes, and the pre-call)

`recipes.ts`' local `jointed` widens to `cornerJointed(b) || hasRectTenons(b) || hasMortises(b) || hasMiterSlots(b) ||
hasMiterKeys(b) || hasBiscuitSlots(b)`. Every existing `jointed` site then covers the slot family: a grow of the entering
part is skipped, a rabbet unit whose panel or carried rider would move (the measured A2 case), or a part it would trim, is
refused, a half-lap that would move it is refused. `leftAloneReason` gains one sentence, after the existing ones:

`<part> has <slots | key kerfs | biscuit slots>, so joinery leaves its size and place alone` (Claude's call: the round-1
frame; the word names the first kind the part has, in the order miter slots ("spline slots", or "biscuit slots" for a
biscuit-in-miter slot), key kerfs, face biscuit slots; the plan fixes the exact words in the family's text module; copy
review at the merge). **Amended (copy review fu 970, 2026-12-08, the user's picks):** by count (`a spline slot` for one) and
EVERY kind named (`a spline slot, biscuit slots and a key kerf`), miter and face biscuit slots one kind, as fu 972.

**Pre-call** (as round 1's): `featureAllowed`'s `leftAlone(s)` widens to the same three, so every kind in
`GROWS_OR_MOVES_E` is ruled out BEFORE any trial for an entering part with any of them (marked `leftAlone`). Its early
gate adds the three, so a project with only slots reaches it.

**Residue (a), Claude's call:** the same pre-call also covers `cornerJointed` entering parts (box-jointed, dovetailed),
which today are sent and priced and only skipped after the call. The plan must MEASURE first which existing box-joint and
dovetail fixtures' sites change (round 1 recorded "changes those projects' sites, not measured"); a site that today is sent
and then skipped becomes ruled out before the call, which is the intent. If a fixture shows a site that today JOINS and
would stop joining, stop and report (that would be a regression, not the residue).

### D3. Pockets and slots (featureZones)

`watchFeatures` gains a slot rule beside its mortise rule: a kind is ruled out BEFORE the call where a POCKET it cuts into
a receiver (or a trim's slab) meets a stored miter slot, key kerf or face biscuit slot of that receiver, judged in the
original frame by the running shift as the mortise rule is. Geometry through each feature's ONE reader, CONSERVATIVE:
`slotPrism` (miter slots; a biscuit slot's JUDGED lens via `biscuitLens`, never the drawn one, inv 68), `keyPrism`
(kerfs), and the face slot's own judged lens/prism reader (`biscuitSlots.ts`, inv 70). The ruled-out word is new (the plan
picks it beside `mortises`, e.g. `slots`), with its line in `ruledOutText.ts`. The measured B case (a dado through a rail's
spline slots) and E's receiver pockets are its fixtures.

**A hit rules the whole KIND out at the site, as every existing feature rule does (Claude's call, builder check Q1).**
`featureAllowed` trials a rabbet unit at its smallest and largest depth together, so the splined box with the bottom UNDER
the walls (largest depth 3/8" meets both slots) loses rabbet at all four sites before the call, and the bottom ends butt,
though a shallow all-four rabbet would have come out clean. Capping the depth range per site instead would be new machinery
(none exists for holes, mortises or bands; the model's depth choice and `validChoice` would need the cap too). Recorded as
a follow-up, not built: if it is wanted, it is wanted for every feature, not just slots. So that fixture pins D3 ("rabbet
ruled out, slots"), not D2.

**A faulted slot, kerf or face slot (Claude's call, builder check Q2):** still makes its part left alone (D2 reads
presence, as round 1 does for mortises: stored is what the user has), and D3 still keeps pockets off it by its judged
geometry. Where that geometry cannot be built (a degenerate lens or prism), every pocket kind into that receiver is ruled
out (CONSERVATIVE, inv 50's "never under-reported" spirit); the slot is never ignored.

### D4. Already biscuited (beside round 1's already-loose-tenoned)

A site whose two parts share a recognised FACE biscuit pair across that contact (`biscuitJoints`, THE recogniser, inv 70:
face pairs only; its pair's mouths on the site's contact plane, the parts the site's `enter`/`receive` either way) is
fixed as butt, never sent, never counted in the estimate, and gets its own line in place of the ruled-out line:

`<Enter> → <Receive>: left as it is — already biscuited.` (Claude's call, round 1's frame. Amended: the draft read "already
joined with biscuits"; planning settled the words per fu 972's copy-review form, `already loose-tenoned.`.)

It lives in round 1's ONE helper that both `runJoinery` and the dialog's site step use, so the estimate agrees. Precedence
as round 1: already joined (loose tenon or biscuits) first. Mitered corners make no site, so miter slots and kerfs need
no D4 line (a test pins that the splined, keyed and biscuit-miter corners make no site, so a future site finder that
starts finding them fails loudly).

### D5. Read-back sees the features (Claude's call)

`sameJoined` (`unjoin.ts`) additionally compares, per part, its stored `mortises`, `rectTenons`, `miterSlots`, `miterKeys`
and `biscuitSlots` exactly (ids included, as stored), so the gate refuses a round trip that moved any of them (measured: it
passes today with a slot shifted 1/4"). Rect tenons and mortises are included because round 1 left them out (recorded
there); a project whose read-back is exact is unaffected, so this only ever adds a refusal for a round trip that was
already wrong. A miter slot/kerf rebase in `resizeAt` is NOT built (non-goals): D2 forbids the trims that would need it;
the new comparison catches it if one slips through.

### D6. Residue (d), option 2 (the user's pick): a kept part's joinery pockets may be re-cut

The joined Refine's guard `changedBoxJointed(original, joined, guardedKept, drop)` (`fingerClaim.ts`; called in `run.ts`)
compares each kept part's finger sets, dovetails, size, world position and cuts as a set. It splits by part:

- **A box-jointed or dovetailed kept part** (`cornerJointed`): exactly as today, unchanged (inv 61).
- **Every other guarded kept part** (a kept assembly's parts; `keptWhole` parts kept for a tenon, mortise, slot, kerf or
  head): its size, world position (with the drop) and its stored `mortises`, `rectTenons`, `miterSlots`, `miterKeys`,
  `biscuitSlots`, `dovetails` and holes exactly; its cuts may differ ONLY by joinery pockets: every cut it has in the
  REFINED PLAIN design (the joinery-free form the re-join starts from) is still present exactly (as a set, ids ignored),
  and any extra cut in the joined result is one the re-join added. Since the joined result is `applyJoints` over that plain
  design, "extra" is exactly "added by the re-join", so no per-cut provenance is needed.

So the case (d) names — a part entering a kept mortised part changes its section, and the re-join re-cuts the kept part's
dado — now keeps the joints, where today the PAID Refine came back unjoined. The guard's function gains the refined plain
design as an argument (the plan names it); its existing callers' box-jointed behaviour is byte for byte unchanged.

### D7. Residue (c): words only

fu 970 (c)'s measurement stands: both refusals of a grown-then-mortised part are CONSERVATIVE. No code; the follow-up
records it closed by measurement. A sentence of its own would need a check ahead of the gate's proof (not built).

### D8. Words and notes

New strings: the slot-family left-alone sentence (D2), the ruled-out word and line (D3), the already-biscuited line (D4).
Each in its family's text module. Removed: the three refusal texts. A copy review before the merge.

## Invariants and docs

- Inv 41: the refusal list loses the three steps; "joinery leaves alone" gains slotted, kerfed and face-slotted parts; no
  pocket meets one; an already-biscuited contact is never sent.
- Invs 68, 69, 70: a line each that joinery leaves the part's size and place alone and never cuts into the feature.
- Inv 61 (c): the guard's split (D6), with its PROHIBITION verbatim and unchanged for box-jointed and dovetailed parts.
- Inv 57 and 59: unchanged (their refusals stay, now recorded as decided).
- `docs/invariants.md` in full, CLAUDE.md condensed; `docs/module-map.md` (tapers.ts loses three refusals; recipes,
  featureZones, run.ts, unjoin.ts, fingerClaim.ts); `docs/follow-ups.md`: 970 closed (lean and compound by decision,
  round tenons moved to 460, (b) record-only), a record-only entry for the miter slot/kerf rebase.

## Testing

- Byte for byte: every existing joinery, Repair and Refine suite green unchanged, except the tests that pinned the three
  refusals, which are REWRITTEN to the new behaviour, not deleted.
- Fixtures, each MUTATED (CLAUDE.md "mutate the test"), from the measurement: splined box + bottom under the walls (D3:
  rabbet ruled out before the call at all four sites, line names `slots`, `splineJoints` 4 kept); D2's trim refusal on a
  fixture whose trimmed wall carries slots or kerfs CLEAR of the pocket (the plan measures one, e.g. the keyed box with the
  bottom under the walls: kerfs sit at the outside corner edge), a subset of rabbets refused post-call; a faulted slot
  (left alone; pockets kept off it; a degenerate judged shape rules every pocket kind out); splined frame + panel (D3: the dado ruled out before the
  call, the line names it); face-biscuited carcase + shelf + divider (D4 lines for sites 1–4, sites 5–8 joined, 8 pairs
  kept); keyed box + bottom (joined, kerfs kept); a linked (Shape) slotted pair; the mitered corners make no
  site (pinned).
- D5: a joined document with one slot, kerf, face slot, mortise or rect tenon shifted 1/4" fails `gateUnjoin` (five cases;
  each passed before the change — the probe's mutation).
- D6: a joined Refine where a part entering a kept MORTISED part changes section keeps its joints (the kept part's dado
  re-cut, its mortise identical); the same with a kept BOX-JOINTED part still comes back unjoined (inv 61); a re-join that
  REMOVES a kept part's non-joinery cut still comes back unjoined.
- Residue (a): the measured list of box-joint/dovetail fixtures whose sites change, each pinned.
- Property: `unjoin.property.test.ts`' families gain a slotted member where the generator allows.
- Browser (owed, dev server, the user watching): a splined box with a plain bottom and a divider → Add joinery (a paid run,
  within the 10 approved) joins the bottom and divider and leaves the splines alone; a biscuited carcase with a plain shelf →
  the shelf joins, the biscuited corners read "already biscuited." (amended from the draft words, D4).

## Amended (implementation)

- D4's words: `already biscuited.` (above).
- D5 (controller ruling, Task 1): `sameStoredFeatures` compares numbers within `GATE_TOLERANCE`, not bit-exact (`resizeAt`
  re-anchors mortises and face slots arithmetically), and IGNORES ids (minted, inv 33), where the text above says "exactly
  (ids included)".
- D6 (Task 7): the refined plain part's cuts are checked as a MULTISET (stricter than "as a set").
- The bottom-under fixtures use a 1/2" bottom (`THIN_PANEL`, the thickest a face-against-edge site takes); the measured
  numbers reproduce exactly.

## Left to the builder

- The exact names (the widened predicate's helper if extracted, the new FeatureWord, the guard's new parameter).
- Which text module holds each string (beside its family's).
- Ordering of tasks; whether D5 lands before D2 (it should: it is the net that catches a mistake in D2/D3).
