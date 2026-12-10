# Sloyd — editing joints through Again, and Dowel again / Remove dowels (follow-ups 2026-12-10h)

Follow-ups 792, 793, 810, 818, and 1015 (b). Short design; the user picked the set and approach 1 on 2026-12-10
("Option 1 and the dowel pair, go ahead"). No schema change.

## Intent

The miter-joint panels can make a joint, re-make it (Again) and remove it. What's still missing is changing an
existing joint's kind or wood, or doing any of this with dowels. The joint-level route is the one the entries name:
a single action that re-plans both halves in one edit, never a per-slot Properties edit that would split a pair.

## What exists (measured 2026-12-10, `miterAgain.ts`, `SplineMiters.tsx`, `KeyMiters.tsx`)

- **fu 810 (edit a kerf) is covered only with a typed Count.** Key again with a typed kerf, depth or material re-saws both
  halves of every keyed corner in the selection in ONE edit (`keyAgainPlan`: kept values apply only where the field is
  Auto). But on Auto, Key again RE-DERIVES the count (fu 806's shipped rule), so a kerf-only change can come back with a
  different number of keys at new stations: a re-plan, not an edit in place. RULED 2026-12-10 by the user (option (a)):
  keep fu 806's rule; fu 810 closes as "type the Count too", with a test pinning a typed kerf, depth and count on Key
  again (both halves, count unchanged, the joint still recognised).
- **fu 792 (a spline's material) is half covered.** Spline again with a picked wood re-cuts both halves in that
  wood. In Again, though, the Material select's empty option (`Same as the part`, `null`) is read as Auto, meaning
  keep what's there. So a picked material can't be taken off. Key again has the same gap.
- **fu 793 (stopped ↔ through) is not covered.** Spline again always keeps each corner's kind (`kept.through`,
  pinned by a test), because the Slots select has only Stopped and Through and so can't mean "keep".
- **fu 818: no Dowel again and no Remove dowels.** `dowelPlan` refuses an end with an entering bore (`dowelAlready`).

## Approaches (for 792 + 793)

1. **PICKED: an explicit `As now` option.** While Again is offered (a selected part holds the joint's kind), the
   Spline panel's Slots and Material selects, and the Key panel's Material select, get a first option, `As now`
   (draft words), which is their default. Again keeps each corner's own value only on `As now`, and any other
   choice is applied: `Same as the part` removes a picked material, and `Through`/`Stopped` converts. Every
   option means what it says.
2. Rejected: Again applies a select only if it was changed since the selection. No new option is needed, but the
   choice is invisible state: two panels that look the same would do different things.

## Design

### A. `As now` (fu 792, 793; the Key panel's Material too)

- **Fields.** `SplineAgainFields.through: boolean | null` and `material: string | null | KEEP`, and
  `KeyFields.material` widened likewise for Key again (or a `KeyAgainFields`). The `null`/`KEEP` encoding is the
  builder's call, but it must keep "the part's own wood" (`null` today, written as no `material` key) distinct
  from "keep".
- **Spline again:** `through` null keeps each corner's kind, as today. A boolean converts every re-planned corner
  to that kind: stopped → through writes one through slot (count 1, no run stored, inv 68's PROHIBITION); through →
  stopped takes the Count field, Auto being Spline the miters' 1 (splines have no Auto count rule, fu 771's call).
  Kerf, depth and Across are kept on Auto as today; a stopped corner's stops follow the fields. Material: `KEEP`
  keeps (on both halves or neither, inv 68), `null` writes none, an id writes it on both halves.
- **Key again:** Material the same three ways; nothing else changes.
- **The panels.** The `As now` option shows only while Again is offered; it is the default while shown, and the
  draft resets to it when Again stops being offered (the same render-time rule as the stale-material reset). With
  `As now` showing, Spline the miters reads `As now` as its old defaults (Stopped, Same as the part). In practice
  Spline the miters already refuses a selection with a splined corner (`splineAlready`), so it never sees
  `As now` on a corner that has one. While Slots is `As now`, Count and the stops stay visible (they apply to
  the corners that are or become stopped).
- **Refusals:** the planners' own, through the trial as today; C3 (a through slot never pairs with a stopped
  one) holds because a conversion re-plans BOTH halves.
- **Tests.** Each conversion both ways, on a frame and a case corner; material set → none → set; `As now` byte
  for byte as today's Auto. Mutation-check the keep/convert branch. The existing pin, "a kept STOPPED corner reads
  the stops even when the Slots field says Through", changes meaning: it becomes the `As now` pin, and a new pin
  shows that Through converts.

### B. Dowel again and Remove dowels (fu 818)

Built in `miterAgain.ts` (or a sibling module if the import graph says so) on the spline pattern: `stripPerGroup`,
`sharedOutsideSelection` (C9), `assertCovers`, ONE `edit()` each.

- **The rows a dowelled end holds:** its rows that are `dowelRow` (single, blind, headless, not cam) AND enter
  through that end's cut face (`face === 'length'`, `from === end`, `entryWoodDepth` defined; `hasEnteringBore`'s
  test). Any other entering bore stays, so `dowelPlan` still refuses that corner with `dowelAlready`, and the
  whole action refuses.
- **Dowel again:** `dowelCorners` over the selection (a finder refusal refuses, as Dowel the miters does); the
  DOWELLED corners are those where either end holds dowel rows, otherwise a new `DOWEL_AGAIN_NOTHING`. Then C9 over
  their parts; a trial without those rows (both ends); then `dowelPlan` on the trial, restricted to those corners,
  with per-corner fields. Where a field is Auto the corner keeps, from the first side holding rows, its diameter
  (`row.diameter`), its depth in the wood (`entryWoodDepth`) and its count (the number of dowel rows on that end).
  `dowelPlan` gains the scope seam it lacks: `{ only, kept }` as `SplineScope`/`KeyScope`, with `dowelLayout` reading
  the merged fields. A KEPT depth counts as typed: the decider judges it (C11), and the Auto too-thin rule does not
  apply. Its recogniser assertion (C9 there) still runs. A new diameter adds its Dowel type (`newDowelType`) as
  today.
- **Remove dowels:** no finder (Remove splines' reason: a leaning or compound corner would make it unreachable).
  It takes every dowel row in a `dowelPairings` pair with a row on a selected part (both halves, wherever the
  partner is), plus each lone dowel row on a selected part that enters through an end cut (an orphaned half). It
  never takes a face bore that isn't paired (it could be a shelf pin or a screw), a cam row or a headed row. The
  C9 refusal covers every part written. An apron's dowels (inv 66) are dowel pairs and are taken when the apron or
  its leg is selected: a dowel is a dowel (Claude's call). Hardware links on removed rows are pruned by `edit()`
  (inv 55). Dowel types stay in the project, as Remove biscuits leaves biscuit types; their count is derived, so
  they read zero.
- **Panel.** The Dowel panel gets `Dowel again` and `Remove dowels` buttons with the Remove count beside them, on
  the Spline panel's pattern, offered while a selected part holds a dowel row entering through an end cut (a
  cheap read, not the finder). Store actions `dowelMitersAgain` and `removeDowels`, each one undo entry. Notes
  and words in `dowelText.ts`, as draft copy for a copy review.
- **Invariants.** Inv 66 names `dowelPlan` the ONE planner of Dowel the miters. It gains the Again/Remove homes
  (as inv 68 names `splineAgainPlan`/`removeSplinesPlan`), in full in `docs/invariants.md` and condensed in
  `CLAUDE.md`; `docs/module-map.md` lists the new functions.
- **Copy flag.** A foreign entering bore that survives the strip refuses Dowel again with `dowelAlready` ("already
  dowelled"), which reads oddly on an Again. Flagged for the copy review; no new sentence now.
  *Amended (build, Task 3):* a HEADED bore is not an entering bore (`hasEnteringBore` is headless only), so it survives the strip
  and refuses through the hole decider ("would run into another hole": the new row meets it), not `dowelAlready`, which fires
  only on a leftover entering bore that is not a dowel row (a cam row). Flagged in the copy review, fu 1016 (d).
- **Tests.** Remove dowels on an apron, then Fit the apron: pin whatever Fit does (re-dowel, refuse or read the
  joint kind), so the "a dowel is a dowel" call leaves no state nobody has seen. Auto on an unchanged dowelled frame re-plans the same rows (values, not ids); a resized part's
  corner re-plans to the new length while keeping count, diameter and depth; typed fields apply; refusals
  (nothing dowelled, C9, a foreign entering bore); Remove takes both halves and the lone half, and leaves a shelf
  pin row and a cam pair; the counts agree with the plan. Mutation-check the kept fields and the Remove filters.

### C. Timing flakes (fu 1015 (b))

`keysPerf.test.ts`, `curvesPerf.test.ts`, `store.miterSlots.test.ts` (an `addCamJoint` case, 7.3 s against a 5 s
timeout) and `looseTenons.linkedCornerStagger.test.ts`: each passes alone and fails under full-suite load. Measure
each under load first. Inv 50 forbids raising a perf guard's budget, so a perf test is stabilised the way earlier
guards were (warm-ups, the minimum of 9, a median bound) and never by a bigger number. A plain Vitest timeout on a
functional test is not a perf guard, so a measured, stated timeout is allowed there. Record what each fix measured
in fu 1015.

## Claude's calls (the design APPROVED by the user 2026-12-10 with these in it)

1. Remove dowels also takes a lone half that enters through an end cut (an orphan left by a deleted part).
2. Remove dowels takes an apron's dowels when the apron or its leg is selected.
3. A kept dowel depth is judged as if typed (the decider only), so the Auto too-thin rule doesn't re-fire on it.
4. Through → stopped with Count on Auto gives 1 slot (Spline the miters' default).
5. Dowel types stay in the project after Remove dowels (they read zero), as biscuit types do.

## Non-goals

Editing one slot, kerf or dowel row in Properties (the pair rule); an Auto count rule for splines; pruning unused
Dowel types; Dowel again on compound, offset or past-45° miters (`dowelCorners` refuses them as today).

## Left to the builder

The `KEEP` encoding; the module split if `miterAgain.ts` would import a cycle; the exact draft words (copy review
afterwards); the browser check list.
