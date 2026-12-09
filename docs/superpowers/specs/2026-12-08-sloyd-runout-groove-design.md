# Sloyd — Refine reads a groove that runs out past its panel (fu 493)

**Status:** short design, 2026-12-08. The user picked "use your best judgement" from the follow-up menu; fu 493 is ask-first,
so this design goes to the user before any code. Every choice below is **Claude's call**, numbered at the end. No schema change.

## Why

The common drawer order is: join the bottom into the front and back (Add joinery: grooves), then Dovetail or Box joint the
corners. After that, Refine refuses the drawer with "Refine cannot account for this design's joints". The only workaround is
to remove the bottom's joints, cut the corners, then join again. The other order works (pinned in `dovetailsRefine.test.ts`).

## Measured (probe, 2026-12-08; the dovetails round's drawer with a 1/4" bottom, default joinery)

| Corners cut after the bottom was joined | Front/Back | Their grooves | Refine |
|---|---|---|---|
| none | 12" long | through the length, exactly the bottom's 12" | reads 2 dados, works |
| through dovetails | **13"**, moved out 1/2" | unchanged: no stops, so now 13", running 1/2" past the bottom at each end | **refused** |
| half-blind dovetails | 13" (sides shortened to 16-5/8") | as through | **refused** |
| box joints | 13" (finger sets are claimed before the gate) | as through | **refused** |

The default choice for a drawer bottom is a plain `dado`. **Cause:** the corner planner lengthens the pins/finger part into
the sides, and a groove stored with no stops runs out with it. The read-back (`readOnce`'s grow pass) requires the pocket to
lie INSIDE the overlap of the bottom and the front, so it finds no dado; a later pass misreads the groove as the side
rabbeted into the front, and the gate's exact re-join fails. The hand-cut run-out groove fu 493 first recorded is the same
shape (a groove running out through the receiver's end), with no corners involved.

**fu 493's named remedy ("widen `readJoints`' pocket test") falls short on its own:** re-joining a dado cuts only the overlap,
a groove stopped 1/2" short of each end, which is not the stored groove, so the gate would still refuse. The re-join must be
able to cut the run-out too.

## Approaches

- **A. Read the run-out and re-cut it (chosen).** The read-back records which ends of a dado's groove run out to the
  receiver's ends; the dado recipe extends the groove to those ends when re-joining. The gate still proves the reading
  exactly (inv 41). Fixes projects already saved in this order and the hand-cut case.
- **B. Have the corner planners stop the groove where it was.** Changes the bench geometry users get (a stopped groove in a
  through-dovetailed front), does nothing for projects already saved, nothing for the hand-cut case. Rejected.
- **C. Leave it, document the workaround.** The order is the common one. Rejected.

## Design (A)

1. **The record.** A recorded `dado` choice may carry `runOut: ('min' | 'max')[]`: the ends, along the receiver's LENGTH
   axis (world), where the groove runs past the entering part out to the receiver's own face. Absent means today's dado. It is
   produced ONLY by the read-back: never by the model (the joinery schema and parser are unchanged), never by
   `defaultChoice`. `validChoice` keeps it (it judges depth only), so Refine re-applies it as recorded.
2. **The read-back.** `gateUnjoin` first reads exactly as today. Only when that reading does NOT prove does it read again
   allowing a run-out, and keeps that reading only when the gate proves it. So **every design that proves today reads,
   and re-joins, byte for byte as before** (no regression across the rabbet, half-lap and trimmed-back readings).
   In the run-out reading, a grow candidate's pocket may extend past the overlap on ONE axis, the receiver's length axis,
   and only to the receiver's own face at that end (within `EPS`); on every other axis it must lie inside the overlap as
   today. Read as a dado only (no waste cuts on the entering part); the stopped dado and mortise are out of scope (call 4).
3. **The recipe.** `dado` with `runOut` extends the groove's world box on the receiver's length axis to the receiver's face
   at each listed end; `pocketFor` then stores it as it stores any groove. Without `runOut`, byte for byte as before.
4. **Ambiguity (added to the refine-joined spec's §3.1 list):** a dado whose groove reaches the receiver's end is read as
   running out there; a joined design cannot tell a groove cut long on purpose from one a later resize carried.

## Tests

- Through `runRefine` (the passing-order test's twin): join the bottom, then cut the corners — through, half-blind, lipped
  dovetails and box joints — Refine unchanged is not refused; `notJoined` undefined; `kept` 2; every drawer part equal but
  for cut ids; dovetails intact.
- One dovetailed corner only (one end runs out); a hand-cut run-out groove with no corners (one end and both ends).
- Still refused: a groove that runs past the panel but stops short of the receiver's end; a run-out on an axis other than
  the receiver's length.
- Mutation: drop the read side, then drop the recipe side; each turns the Refine test red.
- The existing `unjoin` property suite and every refine-joined and joinery suite pass unchanged.

## Non-goals

Stopped dados and tenons whose pockets run out (residue if ever seen); changing what the corner planners cut; Repair.

## Claude's calls (for checking)

1. Approach A over B and C (above).
2. Strict reading first, run-out reading only as a fallback, so nothing that works today changes.
3. Run-out only on the receiver's length axis, only to its own face, recorded per end.
4. Dado only; a stopped dado or tenon that runs out still refuses (the probe shows the default drawer bottom is a dado).
5. The field is internal: never on the model's wire, never chosen by `defaultChoice`.

## Amended (build), 2026-12-08

- **B1. Exact, not inside.** The run-out pocket must EQUAL the overlap on every axis but the run-out one (spec §2 said
  "inside the overlap as today"). Inside let a side's dovetailed end, which overlaps the Front, read the bottom's groove as
  its own pocket; the re-join then threw. A dado's groove is the overlap exactly, so exact loses nothing.
- **B2. The ambiguity note** lives in `unjoin.ts`' read-back comment (the code home of the refine-joined §3.1 list).
- **B3. Not test-pinned, by construction:** the fallback order (the run-out path runs only where no strict pocket exists, and
  no known design reads differently) and the length-axis rule (the recipe runs out only along the length, so any other axis
  never re-joins and the gate refuses it).
- **B4. The browser check's find (pre-existing, fixed in the round).** A Refine straight after Dovetail, with no reload, came
  back unjoined: `changedKept` compared stored dovetails as JSON strings, and the dovetail planner writes their fields in another
  order than the loader. The keys now compare by value (`fingerClaim.ts` `stableJson`, list order still counted); pinned in
  `runOutRefine.test.ts` and `changedKept.order.test.ts`, both mutation-red. Re-run PASS.

## Amended (fu 986), 2026-12-08

- **Call 4 reversed (Claude's call under the user's "use your best judgement").** A STOPPED-dado drawer bottom joined first,
  then cornered, refused Refine in every style. Two causes, the second pre-existing on master: (1) the read-back's run-out
  fallback took no waste notch; it now takes ONE (`stopOf`, the groove = the overlap less the notch's strip, never running out
  at the stop end), and the recipe passes `runOut` for `stopped-dado` (never at its stop end); (2) a corner at the STOPPED end
  leaves the panel 1/2" in from the receiver's end, so `findSites` offers no stop there and `validChoice` re-chose the kept
  joint, which changed a kept part (unjoined). Fixed on the kept path only: `choose.ts` `keptStopSite` adds the recorded stop
  end when the panel's edge lies inside the receiver's span (and a plain dado is still allowed), judged by `runOutClear` too.
  What the model is offered (`findSites`) and how fresh choices are judged (`validChoice`) are unchanged.
- **Not test-pinned, by construction:** the read-back's stop-end exclusion (a groove reaching the receiver's face over the
  notch is refused by the gate anyway, as B3), and `keptStopSite`'s feature trial (a kept stopped groove lies inside the
  dado trial's groove, and the rule asks that `dado` is still allowed). The tenon half stays out of scope: a corner planner
  grows a part at its END, so a mortise runs out only if it already reached the end.
- *(Amended, fu 421, 2026-12-09: a kept stopped dado whose stop end FEATURES dropped (the panel flush, so `keptStopSite`
  does not apply) is re-admitted by `keptFeatureSite` and judged by `keptClear` at its own size; with it, a kept dado or
  tenon whose kind the narrowing ruled out at its largest size. `keptClear` is pinned (`runOutRefine.test.ts`, fu 421 block:
  a hole the kept size also meets is re-chosen).)*
