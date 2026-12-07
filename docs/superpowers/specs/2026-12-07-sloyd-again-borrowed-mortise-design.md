# Sloyd: Again never keeps a joint for a contact that only borrows its mortise (fu 968)

Date: 2026-12-07. Size: a small change to Loose tenon again's closure (`looseAgain.ts`). No schema change. Inv 71 (Again).
The user picked fu 968 on 2026-12-07, chose approach 1 below and ruled on fu 957's table ("join the extra one").

## Intent

Loose tenon again makes a job of every contact holding an old mortise (`looseOldMortises`, spec §4: a lone half included by
design). On a Shape user (fu 938's union) or a definition copy, a contact the plan SKIPPED still shows a mortise: another joint's
own half, reached through shared storage (a BORROWED mortise). When that job's re-plan skips, the closure keeps every job sharing
the mortise, so the REAL joint is kept with it. On fu 955's table (front legs and both rail pairs linked, back legs plain) Again
re-makes 6 of 7 and moves mortises; on fu 951's linked-legs 2-5/16" | 5" | 7" table 4 of 6. Again over a fresh plan should
re-make it.

## Approaches

1. **(PICKED) A borrowing job holds nothing.** The job stays in Again's set (so Again may still join the contact, as on fu 953's
   table), but when it is kept, the closure's `held` map omits every mortise of it that is a recognised loose pair's half
   (`pairHalves`, by storage group) while the job has no recognised pair of its own (`ownPairs`). A lone half (no pair anywhere)
   still holds, as today.
2. Leave such contacts out of Again (the throwaway of fu 964 (a)): re-makes 7 of 7 on fu 955's table, but loses Again's gain on
   fu 953's table (4 joints after Again → 2) and breaks fu 951's and fu 957's pins. Dropped.
3. Record only. Not picked.

## Measured (throwaway, 2026-12-07)

| table | production: Again re-makes, joints after, table kept | approach 1 |
|---|---|---|
| fu 955 (4 layouts) | 6, 7, moved | 7, 7, **kept** |
| fu 951 linked legs (4) | 4, 6, moved | 6, 6, kept |
| fu 951 turned legs (4) | 4, 6, kept | 6, 6, kept |
| fu 957 reverse flow | 2, 3, kept | **4, 4**, re-laid (the user's ruling: join the extra one) |
| fu 953 no-swap | 4, 4, re-laid | 4, 4, re-laid (unchanged) |

All fault-free, no stray, on the grid.

**The scan** (`968scan`, 2026-12-07; production `f8845666` against the rule; 13 runs of fu 959's probe with a `same` flag (the
stored table unchanged by Again), 23,460 layouts: four, partial links, linked/turned/quarter legs at Rows 2, Auto and 1, definition
copies at Rows 2 and Auto, Domino 5×30, and fu 961's four two-action mixed-rows runs):

| class | layouts |
|---|---|
| equal | 18,298 |
| Again re-makes joints it kept, the table unchanged | 3,691 |
| the table production re-laid is now KEPT (Again over a fresh plan re-makes it exactly; fu 955's kind) | 678 |
| MORE joints after Again (fu 957's kind, the user's ruling) | 355 (223 of them also re-lay the table) |
| the same joints, a table production KEPT now re-laid | 438 (four 150, definitions 134, two-action mixed rows 153, quarter 1) |
| fewer joints, planned → refused, throws, faults, strays | **0** |

The 438 same-count re-lays are Again doing what it does to any joint it re-makes (C2: Width, Count and Depth Auto re-derive):
e.g. the two-action quarter-turned table (sides at Rows 1, then front/back at Rows 2, Again on Auto) deepens the legs' thickness-face
mortises 9/16" → 1-1/16"; others move stations or widths. Production kept them only because a borrowing job held the table. A second
Again leaves every one unchanged but 25 (four run, quarter legs), which CLIMB: 3 joints → re-laid at 3 → 4 or 5 → unchanged after
(iterated six times; production stays at 3 throughout). Nothing oscillates. The Domino run's grid flag is false in both trees alike
(Domino sizes are exact, not on the grid).

## Design

- `pairHalves`: the storage-group ids (`gid`) of every recognised loose pair's halves in `flat0`.
- The closure's `held` map takes a kept entry's mortise `g` only when `ownPairs.has(job.key) || !pairHalves.has(g)`.
- Nothing else changes: the fixed point, the OUTCOME guards (which already guard non-job pairs), the link post-condition, the
  words (fu 964 (a)'s `looseAgainSharesSkipped` stays for a kept job reached through a lone half's borrowed storage, if any).
- fu 957's ruling is AMENDED by the user (2026-12-07): on its reverse-flow table Again joins 4, re-laying the stored table; the
  pin is re-taken. By the same token (Claude's call, put to the user with this spec): a table Again would have kept only because a
  borrowing job held it is re-made, even at the same joint count (438 layouts), since that is what Again does to every other joint. fu 951's `re-plans master's 4` pin becomes 6 (the table unchanged on turned legs, re-made exactly on linked).

## Pass bar

As measured above, on the built code (re-run the scan on the branch tip; it must be byte-identical to the throwaway's): 0 fewer joints, 0 planned → refused, 0 faults, 0 strays, off-grid 0, every changed layout named
by class. Mutations: drop the filter (fu 955 pin fails), drop the `ownPairs` half (a real kept joint stops holding: which pin
fails is recorded), drop `pairHalves` (lone halves stop holding).

## Left to the builder

Fixture for a lone half that must still hold, if one is reachable; otherwise recorded.

## Amended (build), 2026-12-07

- **B1 (Claude's ruling, the evidence over the spec's own text):** the lone-half clause is DROPPED: only a kept joint with a
  recognised loose pair of its own holds (`ownPairs.has(job.key)`); `pairHalves` is gone. The mutation dropping it survived every
  suite; a lone-half search (7,168 layouts) found the spec's rule equal to production everywhere and the simpler rule better in 24
  (quarter-turned linked legs, linked rails, Rows Auto: deleting Front left's half leaves every half lone; production and the spec's
  rule re-make nothing and leave 4 strays, the simpler rule re-makes both joints, no stray), worse in none. On the 23,460-layout
  scan the two are byte-identical. Pinned (`fu 968: lone halves through linked legs`).
- **B2:** fu 964 (a)'s `looseAgainSharesSkipped` words (a joint kept through a pairless blamer) are unreachable once a pairless job
  holds nothing, and are REMOVED; every closure keep says `looseAgainSharesKept`, true now by construction.

