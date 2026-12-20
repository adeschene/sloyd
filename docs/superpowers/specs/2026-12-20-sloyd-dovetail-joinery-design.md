# Sloyd — dovetails as a joinery choice (fu 501)

Date: 2026-12-20. Follow-up 501 (fu 488's twin; dovetails spec §2, §7, §11). Template: `2026-12-20-sloyd-box-joinery-design.md`.
The user delegated every open question for this round ("choose a feature-sized task … use your best judgement"): each decision
below marked **Claude's call** carries its reason and the check that pins it.

## Intent

Add joinery can today only LEAVE a dovetailed part alone. A drawer's or a chest's corners get dados, loose tenons, box joints
(fu 488) or butts, never the joint a woodworker most often picks for them. This round lets the model choose `dovetail` at a
corner and builds it through THE planner (`dovetailPlan` + `applyDovetails`, inv 62), exactly as "Dovetail the corners" would
with its defaults.

Non-goals: Generate and Refine authoring dovetails (the design schema is unchanged, fu 322); half-blind and lipped corners
(residue); the model choosing a slope, count or which part takes the tails.

## Decisions

**D1. Through dovetails only, the dialog's defaults; the model picks the kind only (Claude's call).** `slope` 1:8 (the
dialog's default, moved from `panels/Dovetails.tsx` to `document/dovetails.ts` as `DEFAULT_DOVETAIL_SLOPE` so `generate` may read
it; the panel imports it), `count: null` (Auto per corner), `swap: false` (the planner's `RUN_RANK`: a drawer's sides, running
front to back along Z, take the tails; measured on the fixture, pinned), `joint: 'through'`. Reason: as box joints, the planner is
the ONE decider of layout. Half-blind (what a drawer FRONT wants) is a second enum value whose lap face depends on which part the
planner gives the pins; left as residue for its own round. Schema: `joint` enum gains `dovetail`; no new property.

**D2. Offered by trial, ADDED (Claude's call).** As fu 488 D2, `dovetailTrial` after `boxTrial` in `narrowSites`: `dovetail` is added
(before `butt`) at an `end-into-face` site where THE planner dovetails that site's pair on the original document; candidates planned
TOGETHER first, ALONE on a refusal; never where either part is `jointed` (`recipes.ts`) or a definition copy. No ruled-out entry.
A project with no corner keeps `sites` as it is.

**D3. Built after the box joints, before the loose build (Claude's call).** `applyJoints` treats `dovetail` like `box-joint`
(reports nothing). `buildDovetails(boxes.doc, flat, sites, choices)`: together when the plan's corners are exactly the chosen pairs,
else per site in site order on the running result; a refusal is a butt with a note
`<enter> → <receive>: left as a butt — <planner sentence without its period>.` Boxes first: `dovetailPlan`'s own post-condition
(`partedBoxCorner`, fu 503) keeps a box-joint corner it would part, so a drawer with box-jointed backs and dovetailed fronts is
judged by the planner that already guards that direction. Measured: both orders on such a drawer (pinned).

**D4. Repair feedback.** A skipped dovetail is a note and a repair line (`Site N: the dovetail could not be made (<reason>); choose
another joint.`), never a violation (inv 41).

**D5. Applied and words.** A joined site reports `dovetail`, a skipped one `butt`; the dialog's summary says "dovetail(s)".

**D6. Prompt (Claude's call; the user's eye owed).** One joint line ("dovetail: through dovetails at a corner where two parts'
ends meet — angled tails in one part, pins in the other, end grain showing on both outside faces. No sizes: the program sizes
it.") and the rule of thumb's drawer line split: "Drawer, box and chest corners take dovetails where dovetail is offered, or box
joints where only box-joint is." Reason: with both offered at every drawer corner the fu 488 line would always pick box joints.
Whether the model's picks are what the user wants is the user's eye (paid runs labelled, ≤ 10). The prompt/schema hash pin moves
on purpose.

**D7. Refine (no change).** A joined Refine keeps joinery-made dovetails as it keeps user-made ones (inv 62's keep).

## Residue

- Half-blind and lipped dovetails as joinery choices (a drawer front). Half-blind: its own round, `2026-12-20-sloyd-half-blind-joinery-design.md`.
- Generate/Refine authoring dovetails (fu 322's grammar cost) — unchanged.
- A drawer whose front and back are one Shape UNTURNED (both at rotation 0) is offered box joints but no dovetail: THE planner
  refuses (their pins would face opposite Shape faces). Turned 180° (a real outside-face link), all four corners are offered
  and built (both pinned).
- A joined Refine of a joinery-dovetailed drawer whose sides also took the bottom's groove is expected to come back unjoined
  (fu 1130, widened; inv 62's keep through `changedKept`; unmeasured).
- After this round, Add joinery picks dovetails (not fu 488's box joints) at a drawer's corners wherever both are offered: D6 on
  purpose; box joints remain where only they are offered (a linked, unturned front and back; browser row 6).
- A linked corner whose together plan refuses is planned alone and may refuse for a link reason: left butt with the planner's
  sentence (as fu 488).

## Checks

TDD in `src/generate/joints/dovetailJoinery.test.ts`: the trial (offered at a drawer's corners, the sides take the tails, not at a
mid-span shelf, not at a definition copy, not at a jointed part, nothing changed with no corner), the build (together; per site; a
refusal → note, butt; box backs + dovetail fronts), `runJoinery` with a stubbed client (applied, notes, repair line), mutations in a
worktree; build; full suite; browser check on dev with paid runs ≤ 10 (labelled).
