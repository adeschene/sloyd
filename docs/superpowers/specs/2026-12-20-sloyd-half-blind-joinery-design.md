# Sloyd — half-blind dovetails as a joinery choice (fu 501, its residue)

Date: 2026-12-20. Follow-up 501's open half (half-blind; through dovetails DEPLOYED `3d4eb505`). Template:
`2026-12-20-sloyd-dovetail-joinery-design.md`. The user delegated every open question ("choose another feature-sized follow-up
and build it"): each decision below is **Claude's call**, with its reason and its check.

## Intent

A drawer's FRONT corners want half-blind dovetails: the joint must not show on the drawer's face. Add joinery can choose through
dovetails (fu 501) but not this. This round lets the model choose `half-blind-dovetail`, built through THE planner (`dovetailPlan`
with `joint: 'half-blind'`, inv 62) exactly as Dovetail the corners' Half-blind Joint with its defaults.

Non-goals: lipped corners; a typed lap; the model choosing which part takes the pins; Generate/Refine authoring (fu 322).

## Decisions

**D1. A second dovetail kind, no sizes (Claude's call).** `half-blind-dovetail` after `dovetail` in the enum. Options: 1:8,
Auto count, `swap: false`, `joint: 'half-blind'`, lap Auto (`autoLap` of the pin part: 3/16" on 1/2" stock, 1/4" on 3/4"; measured).
Reason: a separate enum value is how the model picks a kind; the planner is the one decider of layout and lap.

**D2. The site says where the lap goes (Claude's call).** Which part takes the pins (and so keeps the lap and hides the joint on its
outside face) is THE planner's (`dovetailCornerStyle`'s run rank: a drawer's sides take the tails, so the lap is in the front or
back). The model cannot guess it, so the half-blind trial records the pin part on the site (`lapIn`, a flat index, set only where
the kind is offered) and the site message prints `half-blind-dovetail (lap in <part>)`. A site without the kind is byte for byte.
Not chosen: a Swap the model sets (a size-like field the planner would second-guess; and a linked set shares one Swap).

**D3. Offered by the same corner trial (fu 488 D2, fu 501 D2)**, `cornerTrial(HALF_BLIND)` after `DOVETAIL`: added before `butt`
where `dovetailPlan` (half-blind) dovetails the pair, together first, alone on a refusal; never at a `jointed` part or a definition
copy. Where the planner refuses half-blind (a lap not inside the pin part, an uneven corner whose tails part is taller) it is simply
not offered.

**D4. Built third (Claude's call):** `buildCorners(HALF_BLIND)` after the box joints and the through dovetails, before the loose build.
Measured: a drawer with a half-blind front and a through back gives the same parts in either order (pinned). A refusal is a butt with
a note and a repair line (`Site N: the half-blind dovetail could not be made (<reason>); choose another joint.`), never a violation.

**D5. Words.** Joint line: "half-blind-dovetail: dovetails whose pin part keeps a solid lap at its outside face, so the joint does
not show on that face; the site names the part that keeps the lap. No sizes: the program sizes it." Rule of thumb appended: "A
drawer's front corners take half-blind dovetails where half-blind-dovetail is offered with the lap in the front." Dialog summary
"half-blind dovetail(s)". The prompt/schema hash pin moves on purpose. The user's eye owed on the picks and the words.

## Residue

- Lipped (overlay) fronts; a typed lap.
- A front whose run rank gives it the tails (the lap would land in the sides): offered with `lap in <side>`; the model is told
  where the lap goes and may decline. No Swap.
- Generate/Refine authoring (fu 322).

## Checks

TDD in `src/generate/joints/halfBlindJoinery.test.ts` (trial offers with `lapIn`, site message words, 3/4" front's lap, build
together and mixed with through backs both orders, refusal → note, repair line, prompt); mutations in a worktree; build; full suite
in a worktree; browser check on dev (paid runs ≤ 10).
