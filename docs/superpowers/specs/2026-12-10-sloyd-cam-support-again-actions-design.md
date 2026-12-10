# Follow-ups 2026-12-10g: cam support, B's cam note, spline Across, Spline/Key again and Remove, hinge-cup link, counted cam fittings

The user picked fu 605 + 609, 600 + 665, 771 + 806, 772 (2026-12-10) and ruled four points, all the recommended options:

- R1 (fu 600): a counted cam type counts EACH DRILLED FITTING as ONE SET (cam + bolt), joined or not.
- R2 (fu 665): the Hinge cup preset links its holes to a type PICKED AT ADD TIME (an existing type, a new `Hinge` type, or none).
  The cam half of 665 is covered by R1 (a preset link on a cam row would double-count a counted type).
- R3 (fu 771, 806): add bulk `Remove splines` and `Remove keys` beside the two Again actions.
- R4 (fu 772): `Across` measures from the miter's INSIDE (heel) face to the slot; Auto keeps today's centred slot.

Order of work (each a commit, tests green at every commit): §1 to §6, then §7 (the only schema change, last, so
everything before it rolls back free). New strings are draft words for copy review fu 1014.

## 1. fu 605: a cam joint holds (inv 39 (d))

- ONE predicate for "joined": factor the planner's `CAM_JOINT_ALREADY` condition (`lockAt` finds A's whole pair at the end AND
  `existingBore` finds every bolt axis's planned B bore) into an exported `camJointed(doc, a, b)` (or a recogniser returning every
  joined `{a, b}` in a document, `camJoints(doc)`), in `camJoint.ts`. `planOnce` uses it for the ALREADY refusal; nothing else
  decides "joined". An agreement test pins planner ↔ recogniser on the fixtures (joined, stale, refused, one-missing).
- Support only for an EXACTLY joined joint, never a stale or partial one (inv 58: never by proximity). `checkDesign` adds the cam
  joints to `partners` (designCheck.ts ~:1078–1112) as each other kind is; (d) then holds A or B ONLY toward the floor, unchanged.
- Gate: no stored cam pair (`camPairRows` empty on every part/Shape/definition part) → no work (inv 50: perf guards; `checkDesign`
  runs inside joinery trials). Map world ids to the FlatDocument's indices by id; verify `flat.boards[i].id` equals the
  `worldParts` id the cam code uses before relying on it (a test).
- Keep the two tests that pin "a cam bolt bore is no dowel and no seat". Add the FIRST `checkDesign` test on a cam-joined shelf
  (held), its stale twin (hangs) and a mutation of the new partner push.
- Docs: inv 39's (d) list (full text and condensed) gains the cam joint; inv 50's cam clause names `camJointed`.

## 2. fu 609: B's own panel says its cam joint no longer lines up

- From B's side: over parts that hold cam pairs only, filter by the cheap geometric `candidatesFrom(a, B)` FIRST, then run the
  planner (`camJointPlanFit`) for those and keep the stale fits whose `b` is B. One function in `camJoint.ts`
  (`camJointStaleFrom(doc, bId)`), gated; `CamJointReadout` shows A's existing note and, below it, B's.
- Draft words: `<A>'s cam locks no longer line up with this part's bores — select both and fit the joint again.`
- Tests: B's panel shows the note when A moved; nothing when joined; nothing for a part no cam joint targets; a mutation.

## 3. fu 772: the spline `Across` field (no schema change)

- `SplineFields.across?: number | null` (null = Auto = centred, byte for byte as today). Typed: the distance from the miter's
  INSIDE (heel) face to the slot's near face, the SAME physical face on both parts, so `splineJoints` still pairs them. Written
  through `worldSlot0` (inv 44: mirrors stay flag flips); stored as today's `insetFrom`/`inset`.
- The Auto depth's wall rule (`depthLimit`) is judged PER SIDE at the slot's actual position (both edges, `rules.wall`).
- A typed Across that leaves less than the wall on either side, or runs the slot out of the shared face, refuses before `edit()`
  (draft words, fu 1014). If `splinePlan` does not already assert its output against `splineJoints`, add the assertion.
- A DimensionField in the Spline panel (inv 5; metric whole mm), labelled `Across from inside`, empty = Auto (centred).

## 4. fu 771 + 806: Spline again, Key again (no schema change)

- `splinePlan` and `keyPlan` take a `PlanScope` (`only` corners, plus kept values), as `biscuitPlan` does.
- `splineAgainPlan(doc, ids, f)` / `keyAgainPlan(doc, ids, f)`: find the corners whose ends hold the kind; strip them per storage
  group (`stripPerGroup`); re-plan in ONE undo entry; `assertCovers`. On Auto keep: kerf, depth, material (on both halves or
  neither, inv 68), the through flag (never pair through with stopped, C3) and, for splines, the across place; the count follows
  the field (re-derived on Auto). Old slots may be FAULTED after a resize: stripping them is the point.
- Refusals before `edit()`: nothing to re-plan; linked or shared storage outside the selection (C9's `linkedOutside` /
  `sharedOutsideSelection`); any planner refusal refuses the whole action.
- Buttons `Spline again`, `Key again` in the Spline and Key sections, shown while a selected part holds that kind (as `Biscuit
  again`). Store actions with one `edit()`, `judgeHeld()`, null when read-only, mid-gesture or stale.

## 5. R3: Remove splines, Remove keys (no schema change)

- `removeSplinesPlan` / `removeKeysPlan`: every slot (not biscuit) / kerf of the kind on the selected parts, plus each one's
  recognised partner (`splineJoints` / `keyJoints`: a joint is taken whole); refuse nothing-to-remove and C9. ONE undo entry.
  A count note beside the button, as `Remove biscuits`.

## 6. R2 (fu 665): the Hinge cup link (no schema change)

- The Hinge cup preset in `Holes.tsx` gains a choice: `Link to` an existing project type, `New Hinge type` (made from the
  `HARDWARE_PRESETS` Hinge entry, `uniqueName`), or `Don't link` (default when the project has no types: New Hinge type; else the
  last type picked this session, else Don't link). The row and its link (`count: 1` per hole) and any new type land in ONE edit.
  Never parse a type's name (inv 55).

## 7. R1 (fu 600): counted cam fittings — SCHEMA 54, the last commit

- `HardwareType.cam?: true`: ONE marked type per document (a later duplicate loses the mark on load, the type kept). The derived
  line `Cam fittings` (holder) counts every fitting in a recognised cam pair on a part: Σ over every placement of every part
  (inv 55's counting; hidden parts count) of `camPairRows(board)`' cam row counts. Never stored (PROHIBITION in inv 55, the
  established form: "never store a cam fitting count; it is computed only in `hardware.ts`, from `camPairRows`").
- Wire the mark through every place the biscuit/Domino/dowel marks pass: `validateHardwareTypes`, `fromDraft`,
  `sameHardwareType`, the dialog's read-only note (`Counted from the cam locks`), the `hardwareUsedBy` +1 delete protection
  (any stored cam pair), the gated derived line in `hardwareTotals`, the hardware-free identity test, `weighsAsHardware` (a cam
  type IS weighed). Auto-create it (named `Cam fittings`, pack 100, price null) in `addCamJoint` and the Cam lock preset when
  none is marked, in the same edit, as `biscuitPlan` does.
- Weight (inv 63; Claude's call): a cam pair with NO marked type is named in the partial totals (`cam fittings (no weight)`), as
  fu 835 names an unmarked biscuit size: never a silent undercount.
- Inv 55's "Hardware is still never derived from hole geometry" sentence amended (cam fittings join dowels as counted from holes).
- Versioning 53→54: the field's own harm: a 53 build rebuilds each type field by field and drops `cam`; its next autosave erases
  it; the `Cam fittings` line silently vanishes from the cut list, Buying and the weight. So a 54 file must be refused by a 53 build.

## Amended (build)

Where the build differs from the text above (evidence governs):
- §7: the derived line's holder is `Cam locks`, not `Cam fittings` (`Cam fittings — Cam fittings: 4` repeats itself, and the line counts fittings joined or not, so not `… joints`). The auto-created type is still `Cam fittings`.
- §7: an unmarked pair is named `Cam fittings (no weight)` in the weight, after fu 835's `#20 biscuits (no weight)`, not lowercase.
- §7: `addCamJoint` adds the marked type whenever none is marked, Fit again included; `selectionHardware` leaves the `Cam locks` line out, as every derived line.
- §4: a blank Count on Spline again keeps each corner's old count (splines have no Auto count rule).
- §3: `Across from inside` is an AutoField with `parseLength` (blank means Auto), not a DimensionField.
- §6 × §7 (found by the browser check, fu 1015 (d)): once §7 auto-creates `Cam fittings`, §6's "no types → New Hinge type" default no longer fires. Open for the user.

