# Hand-placed mortise and tenon (fu 712) — design

Status: APPROVED 2026-11-02; built on branch `hand-tenons` (commits 789a0919..3d8dd57d, plus the records commits), merged to master 2026-11-03 (`a288ba08`), DEPLOYED 2026-11-03 as `c772d815` (`index-D1MZ1Ywc.js`) with fu 737 and 749. Builder check taken 2026-11-02 (seven questions: five settled as my calls and marked, two ruled by the user — the grow, fu 735). The user chose this round ("Hand-placed M&T (fu 712)") and asked to skip the design
questions ("skip the questions"), so every decision below is **my call** unless quoted, with what it costs if wrong (§9).
Production `8257c75a`, schema 37. **No schema change** (§6).

Read first: the apron tenons spec (`2026-11-02-sloyd-apron-tenons-design.md`, "AT" below) — its §3 (the stored `RectTenon` and
`Mortise`, their faults), §5.1 (the seated recogniser) and §6 (every reader) are reused as they are and are not restated here.
Inv 67 is the governing invariant.

## 1. What and why

Schema 37 stores a rectangular tenon on any part's end and a rectangular, optionally oblique, mortise in any part, and the checks
already hold a part by one seated tenon. But only Add apron and Fit the apron again can make them; Properties lists them
read-only with Remove (AT §2 non-goal, fu 712). So the commonest joint in furniture outside a table apron — a rail into a stile,
a stretcher into a trestle foot, a bed rail into a post, the rails of a frame-and-panel door — can still only be modelled with
joinery's rectangular-cut `mortise-tenon` or not at all.

This round makes the two features ordinary authorable features of any part, the way holes are, plus the one action that makes
hand authoring practical: **Mortise to fit**, which cuts the mortise that seats a tenon in the part its shoulder sits against.
Typing a mortise's station, inset and (on a leaning post) tilt and twist to match a tenon by hand is exactly the layout work
Sloyd exists to do for the user.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) **Tenons section, authoring.** On one selected part, `Add tenon` puts a tenon on a chosen end of its length, with typed
  size, length and place; each stored tenon's fields are editable; Remove stays. One undo entry per action.
- (G2) **Mortises section, authoring.** `Add mortise` puts a mortise square into a chosen face, with typed size, depth and place;
  each stored mortise's size, depth and place are editable; its tilt and twist (set by Add apron or Mortise to fit) are shown
  and kept, never typed. Remove stays.
- (G3) **Mortise to fit.** Beside each built tenon, one action cuts, in the one part the tenon's shoulder sits on, the mortise
  that seats it (AT §5.1's `seatedInMortise` true afterward, by test), its depth the tenon's length plus the apron clearance. One
  undo entry. The solver is AT's `mortiseFor`, so a leaning receiver is solved when the shoulder is flush with its face to 1e-9;
  **by hand that is reached only on a plumb receiver** (builder check: a typed degree miter never matches a lean's slope to 1e-9),
  so v1's walkthroughs are square frames. Fitting a rail to a raked leg is a follow-up (a helper that cuts the shoulder miter
  to the leg's face).
- (G4) The design check of a rail-and-stile frame built this way passes: each rail held by its seated tenons.

**Non-goals** (each already a follow-up)
- A Plans callout for the joint (fu 714), typed tilt or twist on a mortise, barefaced tenons (fu 717), haunched, through, wedged
  or drawbored tenons (fu 709–711), mitred tips / meeting mortises (fu 707), stretch on tenoned or mortised spanning parts (fu
  713), corner joints or the cam joint on such parts (fu 721), joinery/Repair/joined Refine on such projects (fu 722).
- A tenon on a width or thickness end. `RectTenon.end` is an end of the length (AT §3.1); unchanged.
- Fit again for a hand-fitted mortise. After moving a rail: Remove the mortise, Mortise to fit again (§9 item 4).
- Generate, Refine or Add joinery authoring either. The design schema is byte for byte the same.

**Anti-goals**
- **No new decider.** Every refusal is `rectTenonFaults`, `mortiseFaults` or `seatedInMortise`'s verdict (inv 67's ONE homes), or
  an existing store gate reused (`rectTenonHit`, the apron planner's container/mirror refusals), worded; the panels never judge
  geometry themselves.
- **Support is never granted by proximity.** Mortise to fit refuses unless the result is SEATED by the one recogniser.
- **A project that never uses these sections is byte for byte as before.** Nothing is written until an action runs.
- No silent clamping: a typed value that faults is refused with the fault's words, never adjusted (inv 5; holes' rule).

## 3. Tenons section

Replaces the read-only list in `panels/RectTenons.tsx` (same place in Properties, after Round tenons). Single selection only, and
inside `EditLock` (inv 47: exploded is read-only).

### 3.1 Add tenon
- An **End** select: `Length min` / `Length max` in the panel's existing end words (`endWord`, as Round tenons), offering only an
  end with no rect tenon. With both ends tenoned, no Add.
- Fields, each a `DimensionField` through `units/length.ts` (inv 52), defaults my call:
  - **Thickness**: the part's thickness ÷ 3, rounded to the grid (AT's `defaultTenon`, reused).
  - **Width**: the part's width minus 1/2" (12 mm), i.e. 1/4" (6 mm) shoulders each edge, rounded down to the grid.
  - **Length**: 1" (25 mm), at most a third of the part's length, rounded down to the grid.
  - **Offset across the thickness** and **Offset across the width**: 0 = centred. The UI shows a signed offset toward the
    named face; it is stored as AT's side flag plus inset (`thicknessFrom`/`thicknessInset`, `widthFrom`/`widthInset`) — the
    panel converts, `rectTenons.ts` owns the conversion (one helper, its exact inverse pinned). The face names are the ones
    Holes uses for a part's faces (`edgeName` and kin; the builder reuses, never re-words).
- The readout under the fields prints the four shoulders it leaves, in the bench line's words (`rectTenonText.ts`).
- **The part grows by the tenon** (the user's ruling, 2026-11-02: "Lengthen the part"): the shoulder lands exactly where the end
  was and the tip `length` past it, as Add apron grows its stock (AT §4.1). Exact, never rounded (inv 25). The stored `length`
  then includes the tenon (AT §3.2); the readout says so in the cut list's words. The end's miter, if any, moves out with the end
  (it becomes the tip). Every OTHER feature keeps its world place: the grow goes through `resizeEnd` (the corner planners' end
  mover, which rebases holes and keeps far features in the world — the right rule here, unlike stretch), and `resizeEnd` gains
  the mortise rebase fu 721 names (a hypothesis: the builder pins that a mortise on the part keeps its world prism to 1e-9, or
  refuses a mortised part and says why). Write-back is `writeBackParts` with `keepWorld`, its link post-condition refusing a split
  link (inv 61's form): a Shape grows for every user, each keeping its world shoulder; a definition for every copy.
- **Add** runs `rectTenonFaults` on the trial (grown) part; **any fault refuses** with its words (inv 67: authoring refuses ANY
  fault). A leaning part refuses (the lean refusal's words; `rectTenonFaults` has no lean check, store.ts' lean refusal is the
  model).
- Store: `addRectTenon(boardId, tenon)`, one undo entry, through the ordinary write-back (shared on a Shape, inv 45; in a
  definition every copy, inv 46). Refused while gesturing or exploded (`readOnly()`).

### 3.2 Edit a tenon
- Each stored tenon shows its fields (the same five) plus Remove. A commit is `updateRectTenon(boardId, id, patch)`: **refused only
  when it ADDS a fault** (a `addedRectTenonFaults(before, after, end)`, twin of round tenons' `addedTenonFaults`, keyed like it
  on kind PLUS the feature met — so `rectTenonFaults` learns to name the feature a `clear` fault meets (builder check); a fault a later
  resize caused is KEPT and noted, inv 67). The note under a faulted tenon is its fault's words ("builds nothing" — a faulted tenon
  builds nothing).
- An edit that unseats a seated tenon is allowed (the holes rule: features keep their values); the design check reports it.
  *My call; cost: one surprise in the checks, visible at once.*
- `end` is not editable (Remove and Add on the other end). Linked: shared, one write to the Shape (inv 45).
- **Editing Length moves the tip, never the shoulder**: the part grows or shrinks by the change, through §3.1's grow (my call, so
  Length always means "how far past the shoulder"). This applies to an apron's tenon too; its mortise may then unseat, and the
  check says so (Fit the apron again keeps the stored length, AT §4.3).
- **Remove leaves the part's length as it is** (unchanged behaviour, my call: Remove has shipped that way on aprons; the end
  becomes square stock to the old tip).
  *Amended 2026-12-10 (fu 740, the user's pick):* Remove is Add tenon's inverse: a SOUND tenon's part SHORTENS by its length at
  that end, the shoulder fixed (`growForTenon`, the Length edit's route; its refusal returned). A FAULTED tenon builds nothing
  (inv 67), so it comes off and the length stays, as before.

## 4. Mortises section

### 4.1 Add mortise
- **Face** select: the part's faces in Holes' words and order (the same `face`/`from` pair a hole row stores). Default: a face
  of the part's width, `min` side (my call, a stile's edge).
- **Along** (which of the face's two dimensions the station runs on) as Holes; **Station** and **Inset** (from the named end and
  edge), defaulting to the face's centre.
- **Long**, **Short**, **Depth**: defaults 1" × 1/4" (25 × 6 mm), depth 1-1/16" (27 mm) — a default tenon's length plus the
  clearance; my call. The long edge runs along the `along` dimension (no twist).
- No tilt or twist fields (non-goal). The new mortise is square to its face.
- **Add** runs `mortiseFaults` on the trial part; any fault refuses with its words. `addMortise(boardId, m)`, one undo entry, same
  write-back and gates as §3.1.

### 4.2 Edit a mortise
- Each stored mortise shows Station, Inset, Long, Short, Depth (editable) and its tilt and twist read-only in the cut list's
  words (`mortiseLine`), plus Remove. Face/along are not editable (Remove and Add).
- `updateMortise(boardId, id, patch)`: refused only when it ADDS a fault (`addedMortiseFaults`, the same rule); a kept fault is
  noted. A tilted mortise's station and inset edit like any other (the axis keeps its slopes and twist).
- An edit that unseats a tenon is allowed, as §3.2.
- Add or edit refuses when the mortise would reach a rect tenon on the same part (`rectTenonHit`, §5.1's last bullet).

## 5. Mortise to fit

Beside each tenon in the Tenons section: **Mortise to fit**, with a one-line readout of what it will do or why it can't.

### 5.1 Finding the receiver (`mortiseToFitPlan(doc, boardId, tenonId)`, a new pure planner, my call: in `mortiseJoints.ts` beside
the recogniser, or its own `mortiseFit.ts`, the builder's call)
- Read on `worldParts` (lean composed, R1), every part counted, hidden ones too (inv 43: hidden parts are still in the checks).
- The tenon must be BUILT (`rectTenonFaults` empty), else refuse naming its fault.
- Its world tenon: shoulder centre, `into` = the direction from shoulder to tip, `up` = the world direction of the tenon's
  `width` edge, sizes, `depth = length + clearance` (the apron round's constant, 1/16" or 2 mm, reused, not a second constant).
- **The receiver** is the one OTHER part with a flat face (a face of its stock box, on kept wood: the same flatness `mortiseFaults`'
  `off-flat` judges) whose plane IS the shoulder plane within `TOUCH`, normals opposed, and whose kept wood the tenon's tip point
  lies inside. None: refuse ("`<tenon>`'s shoulder doesn't sit on another part's face"). More than one: refuse naming two.
- Already seated (some mortise on the receiver already seats it by `seatedInMortise`): refuse ("already has its mortise").
- The mortise: `mortiseFor(receiver, entry, worldTenon)` (AT's solver: station, inset, tilt, twist; null past the tilt bound
  refuses in AT's words). Then **both** `mortiseFaults(trial receiver, m)` empty AND `seatedInMortise(part, tenon, trial receiver,
  m)` true, else refuse with the fault's words (a seat failure that faults nothing is an internal error: refuse and say so).
- **Same container** (builder check; my call): the tenoned part and the receiver must sit in the same container, as the apron
  planner's legs must (stretchers.ts' container refusal, reused). So a definition's copies are each seated alike (inv 46).
- **A mirrored instance on either part's chain refuses**, as the apron planner's legs do (stretchers.ts' mirror refusal, reused):
  one check, no proof of `mortiseFor`'s twist sign through a mirror needed. A leg that leans TURNED with a non-zero twist refuses
  as there (the same refusal), since `mortiseFor` has never run on one.
- **A linked receiver** (Shape mate): the mortise is shared, so it lands in every user (a mirrored mate by flag flips). Every
  field `mortiseFaults` reads is shared, so a mate faults exactly when the receiver does: no per-mate judgement. A mate where it
  seats nothing keeps it, and the readout says `and its linked parts`. That is the door's case: two stiles linked as a mirror
  pair get each other's mortise, and the second rail end then reads "already has its mortise".
- **A rect tenon on the receiver** that the new mortise would reach refuses (the store's existing `rectTenonHit`, reused; the
  same gate applies to Add and Edit mortise, §4): `mortiseFaults` does not see rect-tenon zones, `rectTenonFaults`' `clear` does,
  so without it a mortise would silently unbuild a tenon on the same part.
- Every refusal before `edit()`; ONE undo entry; the receiver's write-back is Properties' (stored local position kept; nothing
  moves).

### 5.2 The readout
- Ready: `Cuts a <short> × <long>, <depth> deep mortise in <Receiver>` (+ `, tilted` when it has a slope or twist; + `in all N
  copies` / `and its linked parts`). Refused: the refusal sentence, and the button disabled. Wording for the copy review.
- Recomputed as the document changes (memo on `doc`; never a selector returning a fresh object).

## 6. Readers, storage, records

- **No schema change.** Every field written already exists at schema 37 and every reader of it is AT §6's. A 37 build reads a
  file made by this round byte for byte as it would a file made by Add apron. Rolling back to `8257c75a` costs nothing.
- Store actions: `addRectTenon`, `updateRectTenon`, `addMortise`, `updateMortise`, `mortiseToFit` (the two removes exist). Each:
  gates (`readOnly()`, gesturing), refusal decided first, one `edit()`, ids from `nextId` per board scope (inv 33).
- Lean: a lean on a rect-tenoned part stays refused (AT §6); Add tenon on a LEANING part refuses (`rectTenonFaults` does not
  cover it today — the builder adds the refusal at the store action, in the lean refusal's words). Add mortise on a leaning part
  is allowed (as holes).
- The Holes section's `meets-mortise` and the Mortises section's `meets` already guard each other (AT §3.4).
- fu 735 (a curve or profile edit adding a mortise fault is not refused) becomes more reachable now that mortises go anywhere;
  **in scope** (the user's ruling, 2026-11-02: "Include it") as the remedy fu 735 names (a `mortiseRefusal` beside `holeRefusal`
  in `panels/curveRefusal.ts`, judged by `mortiseFaults`, refusing only an ADDED fault).
- Records: inv 67 gains a clause (hand authoring; Mortise to fit is the ONE fitting planner and refuses unless seated); invs 41
  and 47 unchanged; `docs/module-map.md`, `docs/rounds.md`, `docs/follow-ups.md` (712 closed; 735 closed if taken; residue
  added), feature-gaps row.

## 7. Verification

- Unit: every add/edit refusal per fault kind (mutate each: drop the refusal, the test fails); the offset ↔ flag+inset helper's
  exact round trip, both signs and zero, mirrored (`chiralPart`); Mortise to fit on (a) a square rail against a plumb stile, (b)
  a rail against a leaning leg (tilt and twist), (c) a shoulder 1/16" off the face (refuses), (d) two candidate receivers
  (refuses), (e) a linked receiver whose mate would fault (refuses, names the mate), (f) a definition with two copies; after
  each success `seatedInMortise` is true and the design check of a two-rail, two-stile frame is clean. (b) is a fixture; (e) is
  replaced by: a mirror-linked stile pair, the second end reads "already has its mortise"; plus refusals for different
  containers, a mirrored instance, and a mortise reaching a rect tenon on the receiver.
- Browser (dev server, the user's Chrome): build a door frame by hand (two stiles, two rails, four tenons, four Mortise to fit),
  check passes, cut list prints the four mortises; the same into a splayed leg.

## 8. Left to the builder
- The face/end words (reused from Holes and Round tenons), field order, the planner's module, the copy beyond quoted sentences
  (copy review), how the offset helper names its sign.

## 9. What it costs if wrong (my biggest calls)
1. **Square mortises only by hand; tilt only through Mortise to fit or Add apron.** Cost: a typed-angle mortise (rare by hand)
   waits for a follow-up.
2. **Signed offsets in the UI, flag + inset in storage.** Cost: none on disk; one conversion helper.
3. **Edits that unseat are allowed.** Cost: the check reports the broken joint after the fact, as with holes.
4. **No Fit again for a hand-fitted mortise.** Cost: Remove + Mortise to fit after a move (two clicks).
5. **Receiver = the one part whose face is the shoulder plane.** Cost: a rail whose shoulder is not flush (a gap, or a square
   rail against a raked leg) refuses; the user must make the end flush first (an end miter at the leg's angle; Add apron does
   this for aprons).
6. **Editing a tenon's Length resizes the part; Remove does not.** Cost: an asymmetry; a Remove that shortens is a follow-up if
   wanted.
7. **`resizeEnd` learns mortises** (fu 721's remedy, which this round needs for the grow). Cost: if the rebase is wrong, a
   tenoned-and-mortised part's mortises drift; pinned by a world-prism test.
8. **Hand fitting into a leaning leg is out of reach by hand** (§2 G3). Cost: splayed work still goes through Add apron.

## Amended (build)

Rulings and differences from the build (2026-11-02/03, branch `hand-tenons`, commits `789a0919..3d8dd57d`; this record follows in its own
commit). **Status: APPROVED 2026-11-03 (the user: "Approve HT-R1 to HT-R20").** Each line says what was decided, why, and what it costs if wrong.

- **HT-R1 (Task 2): `resizeEnd` reuses `holeRebase.ts`' array-returning `rebaseMortises`, not a new mutating one in `mortises.ts`.** One rebase
  home beats a twin. *Cost if wrong:* its end-face rule (Level the ends) may move a mortise entering the grown end, which the tenon's `clear`
  fault refuses anyway.
- **HT-R2 (Task 3): `growForTenon` restores the end miter's stored numbers so the miter moves out with the end as the TIP** (`resizeEnd` keeps
  it in the world). Spec §3.1. *Cost if wrong:* a miter misplaced on a grown end; pinned by the miter test.
- **HT-R3 (Task 3; corrected in the final review): two brief tests replaced by reachable equivalents** (an add producing a `length` fault; an update adding `clear`). The
  shoulder is fixed in the world, so a tenon EDIT cannot add either fault (reviewer confirmed via `clearZone`/`crosses`); Add tenon CAN
  (refused and tested at `rectTenonActions.test.ts`). *Cost:* none; the two edit refusals stand as unreachable backstops.
- **HT-R4 (Task 3): a Length SHRINK is refused when the tenon has a KEPT `clear` fault.** The trimmed band lies inside the tenon zone, so
  with no `clear` fault nothing can be clipped; with one, `rebaseCuts` would clip or drop silently. *Cost if wrong:* a refusal on a rare
  kept-fault case.
- **HT-R5 (Task 3 fix round): reviewer minors 1–5 taken** (the shrink refusal, a typed `EndCutIntoError`, `faultOfKey`, two mirror tests, the
  copy's shoulder assert); cheap now, latent otherwise. *Cost:* one round.
- **HT-R6 (Task 4 fix round): `updateMortise`'s zone gate is differential** (inv 67's edit rule: a hit already there is not blamed), with zone
  refusal tests. *Cost if wrong:* a zone hit an edit CAUSES slips through at the kind level (fu 741).
- **HT-R7 (Task 5): the receiver face is matched by the shoulder plane's NORMAL, not `−into`** (a mitred shoulder on a raked leg;
  mutation-confirmed). Spec §5.1's "plane IS the shoulder plane". *Cost:* none.
- **HT-R8 (Task 5): Mortise to fit plans BOTH section pairings.** When the width edge gives a non-finite or larger-magnitude twist the
  thickness edge is `up` (long = thickness, short = width); a tie takes the width edge. `seatedInMortise` accepts either pairing, so the joint
  is the same; the spec's "up = width edge" was a convenience. *Cost if wrong:* a flat rail's mortise stored turned, printed the same
  short × long. The tie is untested (fu 742).
- **HT-R9 (Task 5): the readout and the click share ONE decision, `mortiseToFitCheck(boardId, tenonId): FitPlan | string`.** It runs the plan
  and the store gates without editing; `mortiseToFit` calls it, then edits; the panel's readout uses it. Spec §5.2 "button disabled on
  refusal". *Cost:* one more store export.
- **HT-R10 (Task 5): the receiver search uses the receiver's KEPT wood** (a face cut away does not count), and a turned-twist and a
  store-level copies test were added. *Cost:* none.
- **HT-R11 (Task 5 pre-flight): Mortise to fit reuses `legRefusal`'s stretcher-worded container sentence** and passes its own mirrored
  sentence. One refusal home beats new wording now. *Cost:* one odd sentence until the copy review (fu 737).
- **HT-R12 (Task 6): the Tenons and Mortises fields carry feature-prefixed labels** (`Tenon width`, `Mortise depth` …). The always-mounted
  Add forms collided with other sections' label queries, and the prefix reads clearer. *Cost:* copy review (fu 737).
- **HT-R13 (Task 6): `updateRectTenon` keeps the stored `from`/`inset` of any dimension whose size AND offset are exactly unchanged.** A
  tenon edit had re-placed untouched dimensions through `tenonPlace` (flipping max flags, metric ulp drift). The store seam, not the panel,
  owns it. *Cost:* none.
- **HT-R14 (Task 6 fix round): the panel's bare `catch` is narrowed to `EndCutIntoError`, and the Add mortise frame resets** after Add.
  *Cost:* none.
- **HT-R15 (Task 7): a wiring-coverage test per `mortiseRefusal` call site** (four were untested; a dropped call would pass silently).
  *Cost:* one round.
- **HT-R16 (spec §1, ruling 6): Editing a tenon's Length resizes the part; Remove does not** (fu 740). *Cost:* an asymmetry.
- **HT-R17 (spec §1, ruling 8): hand fitting into a leaning leg stays out of reach by hand** (Add tenon refuses a leaning part). Splayed work
  still goes through Add apron (fu 739).
- **HT-R18 (fu 749, after merge): Add tenon's readout and click share ONE decision, `addRectTenonCheck`** (HT-R9's rule for Add tenon). The
  browser check found the Add form reading `The part grows by 1"` on a leaning leg while the click refused. The grow note now shows the
  refusal and Add is disabled; the click runs the same decision on a trial id first, so a refusal mints no id. *Cost:* the Add form's
  memo grows a trial document per document change (fu 743's class).
- **HT-R19 (copy review fu 737): a tenon lengthened past its fitted mortise reads `MORTISE_FIT_SHALLOW`** (Mortise to fit, when a receiver
  mortise is the planned one with only a smaller depth), instead of `would meet another mortise`. Words only: deepening stays a hand edit
  (a re-fit is fu 738). *Cost if wrong:* none beyond the sentence.
- **HT-R20 (copy review fu 737): the wording.** The rest of fu 737's copy calls: the `clear` sentence names what the tenon meets and which
  thing to move; the mortise's `off-flat` sentence ends `make it smaller` (no `tilt it less`: tilt is never the user's to edit);
  Mortise to fit's container sentence is its own; every mortise field label is prefixed (`Mortise length`/`width` for long/short, the
  shop's words, matching the bench line's `<short> × <long>`); a stored tenon is titled by its end. *Cost if wrong:* wording.

Records: inv 67 (hand-authoring clause); fu 712 and 735 closed, 721 narrowed, 737–748 new (749 from the browser check).
