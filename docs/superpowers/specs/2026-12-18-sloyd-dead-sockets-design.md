# Old sockets that serve no leg (fu 1121) — short design

Status: APPROVED 2026-12-18 (the user: "Yes, go ahead"): approach 1 and every call below as written.

## Intent

A seat can carry an angled through bore that no leg stands in: a leftover socket. It is drawn, cut and listed like any
other hole, so a maker following the plans drills a hole the build does not need, through the seat's show face. Nothing
in the app says so today: the Holes panel's stale-socket note is per LEG (`staleSocketOf`, `orphanSockets`), so a row
whose leg is gone or moved away has no note at all. The goal is that the user can SEE such a row and decide; no row is
ever removed without their say.

## Measured (2026-12-18, scratch test on master `63a9e2e4`, outside the repo)

On the three-legged staked stool (`STOOL3`, bored, every leg pinned) and the four-legged stool (`pinnedStool`), each
route, then Bore leg sockets pressed. "Dead" = a row of the shape the button writes that is no leaning part's socket.

| Route | 3 legs | 4 legs |
|---|---|---|
| A. a stale turn (a save from before fu 1117, raw rotation 90° or 180°) | 3 → **6 holes, 3 dead, all pinned** | pairs by place, 0 dead |
| B. a leg deleted | **1 dead (pinned)**, kept | **1 dead (pinned)**, kept |
| C. a leg moved out from under the seat | **1 dead** | **1 dead**; the press refuses (fu 1123's "copies") |
| D. a leg moved 3" (typed) | re-bored in place, 0 dead | refused (fu 1123) |
| D2. a leg moved 3", then re-leaned | 3 → **4 holes, 1 dead** | refused (fu 1123), 2 dead |
| E. the seat set on edge | every row dead (out of scope: no legs under it) | the same |
| G/H. a seat or leg dragged (a gesture, no follow) | re-bored in place, 0 dead | refused (fu 1123) |
| I. a seat moved 5" in a stale save | **1 dead**, a leg left unsocketed | refused (fu 1123) |
| J. a leg re-leaned alone | 0 dead (the follow) | 0 dead |

So dead rows are reachable today without any stale save: delete a leg (B), or move a leg away (C, D2). The button never
removes a row, by design (its rows pair one to one, `orphanSockets`).

Side finding: on the four-legged stool (two linked leg pairs), most single-leg routes and a plain 3" seat drag (G) end in
fu 1123's refusal, "Its copies stand over different legs", so fu 1123 is far more reachable than filed.

## Approaches

1. **A note on the row (recommended).** One predicate, `deadSockets(seat, world)` in `legSockets.ts`: every row of the
   shape `socketRow` writes (a single headless tilted THROUGH bore entering where `isSocketOf` requires) that is no
   leaning part's socket in the document (`isSocketOf` false for all of them, not just `legsUnder`'s), and that no leg
   is waiting to re-bore into (`staleSocketOf`, `orphanSockets`: those already have the per-leg note and the button
   replaces them in place). The Holes panel shows a note on each such row ("No leg stands in this socket. Delete it if
   the build no longer needs it."), and the row's own delete (the existing ✕) removes it, pins and all. Bore leg sockets'
   result note adds a count when the press leaves any ("2 old sockets serve no leg: see Holes."). Follows fu 979's
   orphaned box-joint and dovetail notes: say so where the feature is edited, delete nothing.
2. **The button removes them.** Bore leg sockets deletes every dead row when it bores. Cleaner output, but it deletes
   rows the user may want (a hand-bored angled through hole for a spindle or a back post has the same shape), and a
   press would then do more than its name says. The entry marks this as the user's decision.
3. **Prevent the ways in.** fu 1120 (b) already closed the common turn path; B and C are ordinary edits (deleting or
   moving a leg) that should not edit the seat silently. Not enough alone: stale saves exist.

## Calls to confirm

- Approach 1.
- The predicate flags a user's own angled through bore too, when no leg stands in it. The note is worded as a fact and
  deletes nothing, so a deliberate hole costs one line of text. (The alternative, flagging only rows that carry a socket
  pin, misses route A's unpinned rows on other stools and every unpinned socket of B and C.)
- Not in the cut list or Plans warnings: the Holes panel is where the row is edited; fu 979's cut-list warning was for
  joints whose two halves no longer meet, a louder fault than a spare hole.
- The wording is a draft; the user's eye decides it in the browser check.

## Non-goals

- Deleting any row automatically (approach 2).
- fu 1123's message (its own entry; the measurement above is recorded there).
- A seat set upright or on edge (route E).

## Verification

Unit: the predicate on routes A, B, C, D2 (dead), D, G, H, J (none), a hand-bored angled through hole with no leg
(flagged), a blind angled hole (never), a stale or orphaned leg's row (not flagged: the per-leg note covers it). Panel
test: the note on exactly those rows; the press note's count. Mutation-test each. Browser (dev, a new duplicate of the
three-legged stool): delete a leg, read the note, delete the row with its ✕.

## Amendment after the final review (2026-12-18)

- **Copies (finding 1, a bug):** a row is dead only when it is dead in EVERY world copy of the seat's storage (its Shape's users,
  or its definition's placements; `socketPlan`'s copy rule). Before, a linked copy standing over no legs showed the note on every
  row, and its ✕ removed a live, pinned socket from the stool that uses it.
- **A seat raised clear of its legs (finding 2; Claude's call, the user may overrule):** a row is not dead when a leaning part
  with NO socket of its own in that copy runs parallel to it with its axis meeting the seat's underside, inside its outline. A
  seat dragged up 2" (a gesture, no follow) leaves every leg unsocketed, so it no longer tells the user to delete its sockets;
  the fix there is to lower it. A first cut let ANY parallel leg vouch; the advisor's check found that hid a bench's deleted
  leg's socket (its partner shares the lean) and a hand-bored hole parallel to a seated leg, so a seated leg vouches for no row.
  The trade-off: a raised bench with a deleted leg is not named (its partner, unsocketed, runs parallel). A leg moved out from
  under (route C) still counts.
- **Performance (finding 3):** an early exit when the part has no socket-shaped row, before any world walk. The signature is now
  `deadSockets(doc, seat, world?)`.
- Kept as the spec says (finding 4): an angled through bore from the top of a part that is not a seat, with no leg, is named too.
