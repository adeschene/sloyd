# Sloyd — box joints as a joinery choice (fu 488)

Date: 2026-12-20. Follow-up 488 (spec §7, §12 of the box-joints design). Twin: fu 501 (dovetails), deferred.
The user delegated every open question for this round ("use your best judgement"): each decision below marked
**Claude's call** carries its reason and the check that pins it.

## Intent

Add joinery (the AI "choose joints" run) can today only LEAVE a box-jointed part alone. A drawer or a box whose
corners meet end to face gets dados, loose tenons or butts — never the joint a woodworker would pick for it. This
round lets the model choose `box-joint` at a corner, and builds it through THE planner (`boxJointPlan` +
`applyBoxJoints`, inv 61), exactly as "Box joint the corners" would.

Non-goals: Generate and Refine authoring box joints (the design schema is unchanged, fu 322); dovetails (fu 501);
the model choosing a finger width or phase.

## Decisions

**D1. The model picks the kind only; no sizes (Claude's call).** Width is `defaultFingerWidth(thinner, doc.units)`
(the dialog's own default), `swap: false` (the planner's phase rule). Reason: as loose-tenon (fu 905 r2), the planner
is the ONE decider of layout; a width the model guesses is a refusal or a misfit waiting. Schema: `joint` enum gains
`box-joint`; no new property.

**D2. Offered by trial, ADDED (not narrowed) (Claude's call).** `allowedFor`/`findSites` are unchanged. In
`narrowSites`, after the loose trial, `boxTrial` adds `box-joint` (before `butt`) at an `end-into-face` site (only:
the planner would also joint a face-against-edge corner, a side standing flush on a bottom's edge) when THE planner
joints that site's pair on the original document: every candidate's parts planned TOGETHER first, a candidate offered
when its pair is one of the plan's corners; on a refusal, each candidate planned ALONE (exactly its one corner).
Together first because a linked drawer's Shapes refuse a corner planned without their mates (found by review: alone,
a linked drawer was offered nothing; pinned), and it is one planner call (~2 ms on a 20-part chest). Never
either part is one joinery leaves alone (`recipes.ts` `jointed`: box joints, dovetails, tenons, mortises, slots, kerfs;
so never at a loose-tenoned or face-biscuited site either) or a definition copy (`definitionCopy`, as the loose trial: a
write-back would follow into the other placement). The `jointed` gate was found by the joined-Refine pin (`run.test.ts`,
"the model adds a part meeting the kept drawer"): without it a kept box-jointed part was offered fingers, against inv 61's
keep (its size and place, byte for byte). No ruled-out entry (a kind not offered is not
news). Reason: offering it everywhere then narrowing would change every site list in every pinned test for nothing,
and a project with no corner stays byte for byte. `featureAllowed` never sees the kind (the planner judges features
in the corner region itself, inv 61).

**D3. Built after `applyJoints`, before the loose build (Claude's call).** `applyJoints` treats a chosen
`box-joint` like `loose-tenon` (reports nothing). Then `buildBoxes(tree, flat, sites, choices)` on the written tree:
the chosen sites' parts planned TOGETHER (one plan, linked Shapes kept whole); when that plan refuses, or joints a
corner no chosen site names (a stray: the planner has no `only`), or misses a chosen one, each site is planned ALONE in
site order on the running result. A refusal leaves its site butt with a note
`<enter> → <receive>: left as a butt — <planner sentence without its period>.` The plan's own notes (jointed lines,
"X is now 1/2\" longer.") are added to the run's notes. Measured (drawer with a bottom dadoed into its sides; and with
the box joints planned first then the dados): both orders give the same document; after keeps site ids aligned and the
loose build ("after the box joints") unchanged.

**D4. Repair feedback.** A skipped box joint is a note and a repair line (`Site N: the box joint could not be made
(<reason>); choose another joint.`), never a violation (inv 41: never counted toward "fewest"), as loose skips.

**D5. Applied and words.** A joined site reports `box-joint`, a skipped one `butt`; the dialog's summary says
"box joint(s)".

**D6. Prompt.** One joint line ("box-joint: interlocking fingers cut in both parts at a corner where two parts' ends
meet; the entering part grows to the receiving part's outside face. No sizes: the program sizes it.") and one rule of
thumb (drawer, box and chest corners take box joints where offered). The prompt/schema hash pin moves on purpose.

**D7. Refine (Claude's call, no change).** A joined Refine treats joinery-made finger sets exactly as user-made ones
(the parts are kept whole, inv 61's guards). Not widened.

**Observed (Claude's call, no code).** The planner also joints a carcase's top and bottom corners and, geometrically, a
back panel's ends flush with a top's back edge; both are offered. The prompt's rule of thumb points at drawers, boxes
and chests, and on a carcase (paid run 2) the model chose dados and stopped dados, no box joint. Narrowing the offer by
a woodworking rule would put a second decider beside the planner (inv 61); not done.

## Residue

- Three of a linked drawer's four corners chosen: the build's together plan joints the fourth too (a stray), and each
  corner alone refuses for its link, so all are left butt with the planner's sentence (no unlink fallback).
- A joined Refine of a box-jointed drawer whose sides also took the bottom's dado comes back unjoined (fu 1130; inv 61's
  (c) guard, not this round's code).
- A second Add joinery on a design whose corners are partly box-jointed offers no box joint at the parts already
  jointed (`jointed`, as every other kind): finishing a half-jointed drawer is Box joint the corners' job.

- Generate/Refine authoring box joints (fu 322's grammar cost) — unchanged.
- A linked corner whose together plan refuses is planned alone and may refuse for a link reason; no unlink fallback
  (loose's `unlinkParts` path not copied): left butt with the planner's sentence.
- Dovetails as a joinery choice: fu 501.

## Checks

TDD in `src/generate/joints/boxJoinery.test.ts`: the trial (offered at a drawer's corners, not at a mid-span shelf,
not at a definition copy, nothing changed with no corner), the build (together; a stray → per site; a refusal → note,
butt), `runJoinery` with a stubbed client (applied, notes, repair line), mutations in a worktree; build; full suite;
browser check on dev with paid runs ≤ 10 (labelled; whether the model picks box joints on a drawer is the user's eye).
