# Sloyd — the levelled ends and the socket follow their leg (fu 436 + 448)

2026-12-09. The user's pick; every decision below is **Claude's call** under the user's "use your best judgement", each with its
reason, for the user to overturn.

## Intent

Today Level the ends (splayed legs §5) and Bore leg sockets (angled holes §5) are buttons. After a later edit the leg's ends or
its socket in the seat go stale, a panel says so, and the user presses the button again. The ask: the edit itself carries the
re-level and the re-bore, in the same undo entry, so a leg that was levelled and socketed STAYS levelled and socketed.

## Goals, non-goals, anti-goals

- Goal: a lean edit (Splay, Rake, Set) on a levelled, socketed leg leaves it levelled and its socket following it, one undo.
- Goal: a SECTION edit (width or thickness) on such a leg likewise (the level cuts and the socket's line depend on the section).
- Non-goal (v1): a LENGTH edit, any MOVE, and any edit of the SEAT. See "Which edits follow".
- Non-goal: gizmo drags (a gesture). See "Gestures".
- Anti-goal: a follow that undoes what the user just did (a re-level that resets a typed length or a lift).
- Anti-goal: a hidden feature on a leg the user never levelled or socketed. Only what is levelled or socketed BEFORE the edit follows.
- Anti-goal: a follow that blocks the user's own edit.

## Approaches considered

1. **Follow inside the edit, per action (chosen).** `setLean` and `updateBoards` (section fields only) compute the user's edit,
   then the level and the socket on the result, and write all of it through ONE `edit()`. Narrow, and every other path is
   byte for byte as before.
2. **A follow pass inside `edit()` for every change.** Uniform (moves, stretch, align, drags all follow), but it puts a hidden
   derived write under every edit in the app, costs a level and socket plan on every drag frame, and meets the vertical-move
   conflict below on every path. Too wide for v1.
3. **Store "levelled"/"socketed" flags on the part and re-derive on load or render.** A schema bump for a derived fact, and a
   write the user never made. Rejected: the document stores what is cut, not what was intended.

## Which edits follow (Claude's call)

- **Lean edits** (`setLean` with a non-null lean): re-level, then re-bore. A lean turns the leg about its top's centre, so its
  ends and the socket's line change and nothing the user typed is overwritten.
- **Section edits** (`width`, `thickness` through `updateBoards`): re-level, then re-bore.
- **Not a length edit.** Levelling SETS the length (the foot reaches the floor, the top kept). A re-level after a typed length would
  put the old length back: it would undo the edit. The stale note stays, as today.
- **Not a move.** A vertical move of a levelled leg lifts its foot; a re-level would stretch it back to the floor, undoing the lift.
  A horizontal move keeps it levelled and only stales the socket; moves have six paths (drag, snap move, align, space, stretch,
  group move) and a v1 hook on all of them is approach 2. Residue (record-only): the socket following a horizontal move.
- **Not Clear.** No lean, nothing to level (`levelEnds` returns for a non-leaning part); the cuts stay, as today.
- **Not the seat's own edits.** fu 448 is about the leg. Residue (record-only).

## What follows (Claude's call)

- **Level:** a leg that `levelledOnFloor` BEFORE the edit (the Lean section's own "levelled" test; a leg already stale is left
  stale: the user has not re-levelled it, so we do not either). Re-levelled exactly as the button does (`levelEnds`' plan: every
  Shape user and placement, one shared length, the same refusals).
- **Socket:** each `(seat, leg, row)` where `isSocketOf(seat, row, leg)` held BEFORE the edit, for an edited leg or any part
  sharing its storage (world ids, every copy). After the edit (and the re-level), ONE `socketPlan` call per SEAT re-plans those
  legs at the row's own diameter (one diameter per seat: two diameters among one seat's pairs skip that seat), with an explicit
  `follow: Map<legId, rowId>`: a followed leg's row is THAT id (never `isSocketOf` or `staleSocketOf` after the edit, which is
  proximity), replaced in place, its id kept; a leg not in the map is not planned (no other leg gains a socket); a paired row that
  cannot be replaced (gone, faulted, too steep, copies disagree) skips that leg's follow. The plan never ADDS a row: the seat's
  hole ids and count are unchanged by every follow (asserted, and tested). *(Amended in the build:* a top tenon that was
  FITTED before the edit (`fittedTop`: Tenon the legs would change nothing) is RE-FITTED with its socket (`tenonLegs` on for
  that seat when every followed leg's was fitted): measured, a 10° rake left a fitted tenon 1/64" short of a fresh fit
  (1.75 → 1.765625"), so the button would have written a second entry. A hand-typed tenon, or a mix, is left alone.*)* *(Amended after the pre-done review: an edit that changes nothing follows nothing
  (inv 4): `followLegs` returns at once for the SAME document, and follows only a leg whose lean or section changed; fu 1001 (i).)*
- Order: level first (the length and top change), then the sockets on the levelled leg.
- **The top stays where it was (measured, the reason for `topAt`).** Without a height, `levelPlan` takes the top's reference
  from the OLD top cut's centre depth read along the NEW lean (`ry = pivot_y − depth · u_y`), so a lean change moves it. Measured
  on the stool's Front right, re-levelled after each change: every 12° → 20° → 12° splay cycle sinks the top 0.0023" and walks
  the pivot inward 0.008", and after seven cycles the length drops a grid step (17 → 16 15/16"). The follow therefore passes
  `topAt` = the y of the leg's level TOP face before the edit (`levelFaces`, up), so a follow keeps the top on its seat exactly;
  a test cycles the splay and asserts the top's y and the length come back. The button keeps its own reference (it has no
  "before"); its drift is a pre-existing residue, record-only (fu 1001 (a)).
- **And where the axis meets it (measured in the build).** With `topAt` alone the top stayed at 16 but the point where the axis
  meets it walked 0.009" inward per 12° → 20° → 12° cycle: a lean turns about the stock's top centre, which sits above the cut
  (inside the seat). The follow also passes `meet`, that crossing before the edit, and moves the levelled leg across (x, z) to keep
  it: the socket's place in the seat and the foot's on the floor stay exactly where they were. Ruling (Claude's call): the
  round-up slack may still move between the two ends (the leg slides along its own axis by a few thousandths per cycle, the length
  within one grid step), because `levelPlan` rounds each end up from where that end IS; the wood between the floor and the seat is
  identical. Tested: six cycles, the crossings at 16 and 0 exact, the length within 1/16".

## Refusals (Claude's call)

**A follow never refuses the edit.** When the re-level or the re-bore would refuse (Level the ends' or Bore leg sockets' own
sentence; a socket that would fault; copies that disagree), THAT follow is skipped and everything else is written. The panels
already say what is stale (`Ends were levelled for a different lean — Level the ends again`; the Holes panel's socket note), and the
buttons still work, so the user sees the same thing they see today. No new copy. Reason: refusing a Splay edit because a seat's
socket would meet a pocket is a refusal about something the user is not editing.

Every decision is made before `edit()`; the user's edit, the levels and the sockets are ONE `edit()` call, ONE undo entry.
The user's edit is refused exactly as today (its own refusals come first and are unchanged).

## Gestures

A follow runs only outside a gesture (`gesturing` false). `setLean` already refuses mid-gesture; a section drag through the gizmo
(a gesture) does not follow, and its leg reads stale as today. Residue (record-only): follow at gesture end.

## Invariants touched

- Inv 4: an edit that changes nothing still writes nothing; a follow that changes nothing adds nothing.
- Inv 24: `judgeHeld()` after the edit, as both actions already do.
- Inv 46 / 45: the level and socket writes go through `mapWorld` exactly as the buttons' do (shared fields once, through one user).
- Inv 50 (`legSockets.ts` the ONE home), 57 (`lean.ts`): no new geometry; `levelPlan` and `socketPlan` stay the ONE planners.
- **Inv 57 CHANGES.** Its condensed text says "Level the ends is never automatic". New rule, in full in `docs/invariants.md` and
  condensed in CLAUDE.md: *Level the ends is automatic ONLY as a follow: after a lean or section edit, on a leg levelled on the
  floor before it, at its old top height (`topAt`), skipped (never refused) when it would refuse.* Likewise the splayed-legs and
  angled-holes specs' §5 ("a button", "no hidden derived feature") get an *Amended (fu 436 + 448)* note, and inv 50's full text
  is checked for the same claim.
- Inv 47: both actions refuse at entry while exploded, unchanged.

## Builder notes

- Extract the bodies of the store's `levelEnds` and `boreLegSockets` into pure planners over a document (returning the next document,
  a refusal sentence, or "nothing"), so the buttons and the follow share them byte for byte. The buttons' behaviour is unchanged.
- `socketPlan(doc, seatId, diameter, tenonLegs, only?)`: `only` filters `legsUnder` to the given leg ids (every copy's own legs: pass
  ids across copies). Absent, today's plan.
- Tests: a levelled, socketed splayed stool (`stoolFixture.ts`): Splay edit → `levelledOnFloor` true, `staleSocketOf` null, one undo
  restores both; a section edit likewise; a length edit and Clear leave the stale state as today; a never-levelled leg is untouched;
  a follow that would refuse is skipped and the lean still written; linked legs (one Shape) all follow. Mutate: drop the level
  follow, drop the socket follow, follow a never-levelled leg.
- Browser check on the dev server: the stool, Splay typed, the legs stay on the floor and the sockets follow; Undo once.
